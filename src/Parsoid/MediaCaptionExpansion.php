<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Hooks\PageFormsPreview;
use MediaWiki\Extension\Layers\Revision\DirectEmbeddingRewriter;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\ExpandedFileOptions;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Parser\Parsoid\Config\PageConfig;
use MediaWiki\Parser\PPFrame;
use MediaWiki\Parser\PPNode;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Core\DomSourceRange;
use Wikimedia\Parsoid\Core\MediaStructure;
use Wikimedia\Parsoid\DOM\DocumentFragment;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\ParsoidExtensionAPI;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Rdbms\IDBAccessObject;

/** Recover only a displaced caption whose expanded text and actual native frame can be proved. */
final class MediaCaptionExpansion {

	private const MAX_CAPTION_BYTES = 8192;
	private const MAX_GROUP_BYTES = 65536;
	private const MAX_CAPTION_EXPANSIONS = 100;
	private const INLINE_TAGS = [ 'a', 'b', 'i', 'em', 'strong', 'small', 'sup', 'sub', 'span', 'br' ];
	private ?array $expanded = null;
	private bool $ownerChecked = false;
	private ?string $main = null;
	private bool $sourceChecked = false;
	private ?string $sourceMain = null;
	private array $captionExpansions = [];
	private array $localExpansions = [];
	private array $rootDefaultExpansions = [];
	private array $galleryExpansions = [];
	private array $galleryArgumentProofs = [];
	/** @var \WeakMap<Element,array|false>|null */
	private ?\WeakMap $galleryProofs = null;
	/** @var \WeakMap<Element,array|false>|null */
	private ?\WeakMap $groupProofs = null;
	private int $expandedCaptionBytes = 0;
	private int $groupProofAttempts = 0;

	public function __construct(
		private readonly Title $owner,
		private readonly RevisionRecord $revision,
		// Supplied only after PageFormsPreview verifies the submitted native render context.
		private readonly ?string $previewMain = null
	) {
	}

	public function recover( ParsoidExtensionAPI $api, Element $container, string $resource,
		MediaOptions $options, array $native, ?GalleryOccurrence $gallery = null
	): ?DocumentFragment {
		$index = $options->previousCaption;
		$prior = $native[$index]['ak'] ?? null;
		if ( $index === null || !is_string( $prior ) || strlen( $prior ) > self::MAX_CAPTION_BYTES ||
			WTUtils::isLiteralHTMLNode( $container ) || DOMUtils::hasTypeOf( $container, 'mw:Placeholder' ) ||
			( $gallery === null && DOMUtils::hasTypeOf( $container, 'mw:Error' ) ) ) {
			return null;
		}
		$title = MediaSourceLookup::title( $resource );
		if ( $title === null ) {
			return null;
		}
		$target = 'File:' . $title->getDBkey();
		if ( $gallery === null && WTUtils::fromTemplatedContent( $container ) ) {
			// A generated inline caption may already carry the expanded markup in optList.
			// The enclosing template's argument frame is no longer available.
			if ( !self::safeExpanded( $prior ) ) {
				return null;
			}
			$expanded = $this->match( $target, $native, $index );
			if ( $expanded === null && $this->previewMain === null ) {
				$invocation = $this->invocation( $container, false );
				$proof = $invocation === null ? null : $this->expandLocal( $api, $invocation );
				$actual = array_map( 'trim', array_column( $native, 'ak' ) );
				$rows = array_filter( $proof['files'] ?? [], static fn ( array $row ): bool =>
					$row['target'] === $target && array_map( 'trim', $row['options'] ) === $actual );
				if ( count( $rows ) === 1 && $this->currentDependencies( $proof['dependencies'] ) ) {
					$expanded = trim( $prior );
				}
			}
			if ( $expanded === null || trim( $prior ) !== $expanded ) {
				return null;
			}
			$replacement = $this->fragment( $api, $prior );
			return self::semantics( $replacement ) !== null ? $replacement : null;
		}
		if ( $gallery !== null ) {
			// The native synthetic file wrapper is not the gallery line's actual source range.
			$main = $this->sourceMain();
			$range = $main === null ? null : GalleryCaptionSource::range( $gallery, $main, $native, $index, $target );
			if ( $range === null ) {
				return $this->recoverGeneratedGallery( $api, $gallery, $container, $native, $index, $target, $prior );
			}
		} else {
			$range = $this->rootCaptionRange( $container, $native, $index, $target );
		}
		if ( $range === null ) {
			return null;
		}
		// The exact root source and same-frame native reconstruction prove this occurrence.
		// Reuse a unique page-wide expansion; resolve a conflict from this authored caption alone.
		$expanded = ( $gallery === null ? $this->match( $target, $native, $index ) : null ) ??
			$this->expandRootCaption( $prior );
		if ( $expanded === null || !self::safeExpanded( $expanded ) ) {
			return null;
		}
		$expected = self::semantics( $this->fragment( $api, $expanded ) );
		$replacement = $api->wikitextToDOM( $prior, [
			'srcOffsets' => $range,
			'parseOpts' => [ 'context' => 'inline', 'expandTemplates' => true ],
		], false );
		return $expected !== null && self::semantics( $replacement ) === $expected ? $replacement : null;
	}

	/** A literal gallery transclusion can retain its exact template row and argument source. */
	private function recoverGeneratedGallery( ParsoidExtensionAPI $api, GalleryOccurrence $gallery,
		Element $container, array $native, int $index, string $target, string $prior
	): ?DocumentFragment {
		$list = $gallery->box->parentNode;
		if ( $this->previewMain !== null || !$list instanceof Element ||
			!DOMUtils::hasTypeOf( $list, 'mw:Transclusion' ) ) {
			return null;
		}
		$this->galleryProofs ??= new \WeakMap();
		if ( !isset( $this->galleryProofs[$list] ) ) {
			$this->galleryProofs[$list] = false;
			$main = $this->currentMain();
			if ( $main === null || $this->groupProofAttempts >= self::MAX_CAPTION_EXPANSIONS ) {
				return null;
			}
			$this->groupProofAttempts++;
			$this->galleryProofs[$list] = GalleryCaptionSource::templateProof( $gallery, $container, $main ) ?? false;
		}
		$proof = $this->galleryProofs[$list];
		if ( $proof === false || !GalleryCaptionSource::templateRange( $gallery, $proof, $native, $index, $target ) ) {
			return null;
		}
		$expanded = $this->expandGalleryCaption( $api, $proof, $prior );
		if ( $expanded === null || !self::safeExpanded( $expanded['text'] ) ) {
			return null;
		}
		$replacement = $this->fragment( $api, $expanded['text'] );
		if ( self::semantics( $replacement ) === null || !$this->currentDependencies( $expanded['dependencies'] ) ||
			!$this->recordGalleryMetadata( $api, $expanded ) ) {
			return null;
		}
		return $replacement;
	}

	/** Expand the caption in its exact proved child frame using both anonymous and actual options. */
	private function expandGalleryCaption( ParsoidExtensionAPI $api, array $proof, string $prior ): ?array {
		$key = $proof['revisionId'] . ':' . ( $proof['invocationRange']?->start ?? '' ) . ':' .
			$proof['invocation'] . "\0" . $prior;
		if ( array_key_exists( $key, $this->galleryExpansions ) ) {
			return $this->galleryExpansions[$key];
		}
		$page = $api->getPageConfig();
		if ( !$page instanceof PageConfig || !$this->canExpandCaption() ) {
			return null;
		}
		$this->galleryExpansions[$key] = null;
		$actualOptions = clone $page->getParserOptions();
		$actualOptions->registerWatcher( null );
		$results = [];
		$cacheExpiry = PHP_INT_MAX;
		$usedOptions = [];
		$inputBytes = strlen( $prior ) + ( $proof['params'] === [] ? 0 : strlen( $proof['invocation'] ) );
		foreach ( [ ParserOptions::newFromAnon(), $actualOptions ] as $options ) {
			if ( $this->expandedCaptionBytes + $inputBytes > DocumentSchema::MAX_BYTES ) {
				return null;
			}
			$this->expandedCaptionBytes += $inputBytes;
			self::legacyParser( $options );
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$parser->startExternalParse( $this->owner, $options, Parser::OT_PREPROCESS, true,
				$this->revision->getId() );
			$dynamic = [];
			$frame = self::galleryFrame( $parser, $proof, $dynamic );
			if ( $frame === null ) {
				return null;
			}
			foreach ( $dynamic as $argument ) {
				$this->expandedCaptionBytes += strlen( $argument['value'] );
			}
			if ( $this->expandedCaptionBytes > DocumentSchema::MAX_BYTES ) {
				return null;
			}
			$text = $parser->recursivePreprocess( $prior, $frame );
			$length = strlen( $text );
			$this->expandedCaptionBytes += min( $length, DocumentSchema::MAX_BYTES );
			$output = $parser->getOutput();
			$dependencies = self::dependencies( $output );
			$cacheExpiry = min( $cacheExpiry, $output->getCacheExpiry() );
			foreach ( $output->getUsedOptions() as $option ) {
				$usedOptions[$option] = true;
			}
			$name = $proof['title']->getPrefixedDBkey();
			$outer = [ $proof['pageId'], $proof['revisionId'] ];
			if ( $length > self::MAX_CAPTION_BYTES || $this->expandedCaptionBytes > DocumentSchema::MAX_BYTES ||
				$dependencies === null || ( isset( $dependencies[$name] ) && $dependencies[$name] !== $outer ) ) {
				return null;
			}
			$dependencies[$name] = $outer;
			ksort( $dependencies );
			$results[] = [ 'text' => $text, 'dependencies' => $dependencies, 'dynamic' => $dynamic ];
		}
		if ( $results[0] !== $results[1] || !$this->currentDependencies( $results[0]['dependencies'] ) ||
			!$this->verifyGalleryArguments( $api, $proof, $results[0]['dynamic'] ) ) {
			return null;
		}
		unset( $results[0]['dynamic'] );
		$this->galleryExpansions[$key] = $results[0] + [ 'cacheExpiry' => $cacheExpiry,
			'usedOptions' => array_keys( $usedOptions ) ];
		return $this->galleryExpansions[$key];
	}

	/** Split the complete saved root invocation with the native preprocessor. */
	private static function galleryFrame( Parser $parser, array $proof, array &$dynamic ): ?PPFrame {
		$preprocessor = $parser->getPreprocessor();
		$root = $preprocessor->newFrame();
		if ( $proof['params'] === [] ) {
			return $root->newChild( [], $proof['title'] );
		}
		$invocation = $preprocessor->preprocessToObj( $proof['invocation'] )->getFirstChild();
		if ( !$invocation || $invocation->getName() !== 'template' || $invocation->getNextSibling() ||
			$root->expand( $invocation, PPFrame::RECOVER_ORIG ) !== $proof['invocation'] ) {
			return null;
		}
		$titles = $invocation->getChildrenOfType( 'title' );
		$parts = $invocation->getChildrenOfType( 'part' );
		if ( !$titles || $titles->getLength() !== 1 || !$parts ||
			$parts->getLength() !== count( $proof['params'] ) ) {
			return null;
		}
		$rawTitle = $root->expand( $titles->item( 0 ), PPFrame::RECOVER_ORIG );
		if ( trim( $rawTitle ) !== $proof['target'] ) {
			return null;
		}
		$arguments = [];
		$reconstructed = '{{' . $rawTitle;
		$nodes = 0;
		foreach ( $proof['params'] as $i => $native ) {
			$part = $parts->item( $i );
			if ( !$part ) {
				return null;
			}
			$bits = $part->splitArg();
			$named = $bits['index'] === '';
			$rawKey = $named ? $root->expand( $bits['name'], PPFrame::RECOVER_ORIG ) : '';
			$key = $named ? trim( $rawKey ) : (string)$bits['index'];
			$value = $root->expand( $bits['value'], PPFrame::RECOVER_ORIG );
			if ( $named !== $native['named'] || $key !== $native['key'] ||
				( $named ? trim( $value ) : $value ) !== $native['value'] ) {
				return null;
			}
			$prefix = '|' . ( $named ? $rawKey . '=' : '' );
			if ( $native['dynamic'] ) {
				if ( !$proof['invocationRange'] ||
					!self::dynamicArgumentSyntax( $root, $bits['value'], 0, $nodes ) ) {
					return null;
				}
				// Native argument source offsets were discarded. Recover exact byte ranges
				// by rebuilding the entire PP invocation including separators and whitespace.
				$start = $proof['invocationRange']->start + strlen( $reconstructed ) + strlen( $prefix ) +
					( $named ? strlen( $value ) - strlen( ltrim( $value ) ) : 0 );
				$dynamic[$i] = [ 'start' => $start, 'end' => $start + strlen( $native['value'] ),
					'raw' => $native['value'], 'named' => $named ];
			}
			$reconstructed .= $prefix . $value;
			$arguments[] = $part;
		}
		if ( $dynamic && $reconstructed . '}}' !== $proof['invocation'] ) {
			return null;
		}
		$frame = $root->newChild( $arguments, $proof['title'] );
		foreach ( $proof['params'] as $i => $native ) {
			$value = $frame->getArgument( $native['key'] );
			if ( $native['dynamic'] ) {
				if ( !is_string( $value ) || strlen( $value ) > self::MAX_CAPTION_BYTES ||
					!GalleryCaptionSource::literalArgumentValue( $value ) ) {
					return null;
				}
				$dynamic[$i]['value'] = $value;
			} elseif ( $value !== $native['value'] ) {
				return null;
			}
		}
		return $frame;
	}

	/** Only one complete literal-target template expression and bounded nested arguments are eligible. */
	private static function dynamicArgumentSyntax( PPFrame $root, PPNode $value, int $depth, int &$nodes ): bool {
		if ( $depth >= 8 || ++$nodes > 64 ) {
			return false;
		}
		$template = null;
		for ( $child = $value->getFirstChild(); $child; $child = $child->getNextSibling() ) {
			if ( $child->getName() === '#text' &&
				trim( $root->expand( $child, PPFrame::RECOVER_ORIG ) ) === '' ) {
				continue;
			}
			if ( $template !== null || $child->getName() !== 'template' ) {
				return false;
			}
			$template = $child;
		}
		if ( !$template ) {
			return false;
		}
		$titles = $template->getChildrenOfType( 'title' );
		$parts = $template->getChildrenOfType( 'part' );
		if ( !$titles || $titles->getLength() !== 1 || !$parts || $parts->getLength() > 32 ) {
			return false;
		}
		$target = trim( $root->expand( $titles->item( 0 ), PPFrame::RECOVER_ORIG ) );
		$title = Title::newFromText( $target, str_contains( $target, ':' ) ? NS_MAIN : NS_TEMPLATE );
		if ( !$title || !$title->inNamespace( NS_TEMPLATE ) || $title->isExternal() || $title->hasFragment() ||
			preg_match( '/[{}\[\]|<>#\p{Cc}]/u', $target ) !== 0 ) {
			return false;
		}
		$seen = [];
		for ( $i = 0; $i < $parts->getLength(); $i++ ) {
			$bits = $parts->item( $i )->splitArg();
			$named = $bits['index'] === '';
			$key = $named ? trim( $root->expand( $bits['name'], PPFrame::RECOVER_ORIG ) ) :
				(string)$bits['index'];
			if ( isset( $seen[$key] ) ||
				!preg_match( '/\A[\p{L}\p{N}_][\p{L}\p{N} _-]{0,63}\z/uD', $key ) ) {
				return false;
			}
			$seen[$key] = true;
			$raw = $root->expand( $bits['value'], PPFrame::RECOVER_ORIG );
			if ( !GalleryCaptionSource::literalArgumentValue( $raw ) &&
				!self::dynamicArgumentSyntax( $root, $bits['value'], $depth + 1, $nodes ) ) {
				return false;
			}
		}
		return true;
	}

	/** Compare each dynamic argument with a native parse in its exact root caller source range. */
	private function verifyGalleryArguments( ParsoidExtensionAPI $api, array $proof, array $arguments ): bool {
		foreach ( $arguments as $argument ) {
			$key = $argument['start'] . ':' . $argument['end'] . ':' . $argument['value'];
			if ( array_key_exists( $key, $this->galleryArgumentProofs ) ) {
				if ( !$this->galleryArgumentProofs[$key] ) {
					return false;
				}
				continue;
			}
			$raw = $argument['raw'];
			if ( !$this->canExpandCaption() ||
				$this->expandedCaptionBytes + strlen( $raw ) > DocumentSchema::MAX_BYTES ) {
				return false;
			}
			$this->galleryArgumentProofs[$key] = false;
			$this->expandedCaptionBytes += strlen( $raw );
			$range = new DomSourceRange( $argument['start'], $argument['end'], null, null,
				source: $proof['invocationRange']->source );
			if ( $range->substr() !== $raw ) {
				return false;
			}
			$fragment = $api->wikitextToDOM( $raw, [
				'srcOffsets' => $range,
				'parseOpts' => [ 'context' => 'inline', 'expandTemplates' => true ],
			], false );
			$content = self::semantics( $fragment );
			if ( $content === null || array_filter( $content, static fn ( $part ) => !is_string( $part ) ) ) {
				return false;
			}
			$value = implode( '', $content );
			$this->expandedCaptionBytes += min( strlen( $value ), DocumentSchema::MAX_BYTES );
			if ( strlen( $value ) > self::MAX_CAPTION_BYTES ||
				$this->expandedCaptionBytes > DocumentSchema::MAX_BYTES ||
				( $argument['named'] ? trim( $value ) : $value ) !== $argument['value'] ) {
				return false;
			}
			$this->galleryArgumentProofs[$key] = true;
		}
		return true;
	}

	/** Preserve proved caption tracking, including the expiry and options used by independent expansion. */
	private function recordGalleryMetadata( ParsoidExtensionAPI $api, array $proof ): bool {
		$output = $api->getMetadata();
		if ( !$output instanceof ParserOutput ) {
			return false;
		}
		$dependencies = $proof['dependencies'];
		$missing = $dependencies;
		foreach ( $output->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
			$title = Title::newFromLinkTarget( $entry['link'] );
			$name = $title->getPrefixedDBkey();
			if ( !isset( $dependencies[$name] ) ) {
				continue;
			}
			if ( [ $entry['pageid'] ?? null, $entry['revid'] ?? null ] !== $dependencies[$name] ) {
				return false;
			}
			unset( $missing[$name] );
		}
		foreach ( $missing as $name => [ $pageId, $revisionId ] ) {
			$output->addTemplate( Title::newFromText( $name ), $pageId, $revisionId );
		}
		// Explicit native template expansion may omit legacy magic-variable expiry tracking.
		if ( $proof['cacheExpiry'] < $output->getCacheExpiry() ) {
			$output->updateCacheExpiry( $proof['cacheExpiry'], 'Layers gallery caption' );
		}
		$output->recordOptions( $proof['usedOptions'] );
		return true;
	}

	private function canExpandCaption(): bool {
		return count( $this->localExpansions ) + count( $this->captionExpansions ) +
			count( $this->rootDefaultExpansions ) +
			count( $this->galleryExpansions ) + count( $this->galleryArgumentProofs ) < self::MAX_CAPTION_EXPANSIONS;
	}

	/** An unresolved direct selector must not enter ordinary literal option repair. */
	public static function needsRootDefaultProof( Element $container, array $native ): bool {
		if ( WTUtils::fromTemplatedContent( $container ) && !DOMUtils::hasTypeOf( $container, 'mw:ExpandedAttrs' ) ) {
			return false;
		}
		foreach ( $native as $option ) {
			$raw = $option['ak'] ?? null;
			if ( !is_string( $raw ) || !in_array( $option['ck'] ?? null, [ 'caption', 'bogus' ], true ) ) {
				continue;
			}
			$selection = MediaOptions::extensionOption( $raw, false );
			if ( ( $selection[0] ?? null ) === 'layerset' && str_contains( $selection[1], '{{' ) ) {
				return true;
			}
		}
		return false;
	}

	/** Resolve only a completely witnessed standalone, literal-default selector. */
	public function recoverRootDefault( ParsoidExtensionAPI $api, Element $container, MediaStructure $media,
		array $native, callable $isNativeOption
	): ?array {
		if ( $this->groupProofAttempts >= self::MAX_CAPTION_EXPANSIONS || !$this->owner->inNamespace( NS_TEMPLATE ) ||
			$this->sourceMain() === null ||
			!array_is_list( $native ) || count( $native ) > 100 || WTUtils::fromTemplatedContent( $container ) ||
			WTUtils::isLiteralHTMLNode( $container ) || DOMUtils::hasTypeOf( $container, 'mw:ExpandedAttrs' ) ||
			DOMUtils::hasTypeOf( $container, 'mw:Error' )
		) {
			return null;
		}
		$this->groupProofAttempts++;
		$terminal = null;
		$effective = $native;
		$expanded = null;
		foreach ( $native as $index => $option ) {
			$raw = $option['ak'] ?? null;
			if ( !is_string( $raw ) ) {
				return null;
			}
			$resolved = StandaloneDefaultSelection::expanded( $raw );
			if ( $terminal === null && ( $option['ck'] ?? null ) === 'caption' && $resolved !== null ) {
				$terminal = $index;
				$expanded = $resolved;
				$effective[$index]['ak'] = $resolved;
			} elseif ( strpbrk( $raw, '{}' ) !== false || MediaOptions::extensionOption( $raw, false ) !== null ) {
				// No other dynamic option, hidden selection, or binding may be inferred.
				return null;
			}
		}
		$resource = $media->getResource();
		$file = $resource === null ? null : MediaSourceLookup::title( $resource );
		if ( $terminal === null || $expanded === null || $file === null ) {
			return null;
		}
		$options = MediaOptions::fromNative( $effective, false, $isNativeOption );
		if ( $options->optionCaption !== $terminal || $options->hasManualThumbnail ) {
			return null;
		}
		$range = $this->rootCaptionRange( $container, $native, $terminal, 'File:' . $file->getDBkey(), true );
		if ( $range === null || !$this->verifyRootDefaultExpansion( $api, $range->substr(), $expanded ) ) {
			return null;
		}
		$prior = $options->previousCaption === null ? '' : $native[$options->previousCaption]['ak'];
		$nativeBytes = strlen( $range->substr() ) + strlen( $expanded ) + strlen( $prior );
		if ( !self::safeExpanded( $prior ) || $this->expandedCaptionBytes + $nativeBytes > DocumentSchema::MAX_BYTES ) {
			return null;
		}
		$this->expandedCaptionBytes += $nativeBytes;
		$caption = $media->captionElt ?? DOMDataUtils::getDataMwIfExists( $container )?->caption ?? null;
		$proof = $api->wikitextToDOM( $range->substr(), [
			'srcOffsets' => $range,
			'parseOpts' => [ 'context' => 'inline', 'expandTemplates' => true ],
		], false );
		if ( self::rootDefaultText( $proof ) !== $expanded ) {
			return null;
		}
		if ( $caption instanceof Element || $caption instanceof DocumentFragment ) {
			if ( self::rootDefaultText( $caption ) !== $expanded ) {
				return null;
			}
		} elseif ( DOMUtils::nodeName( $container ) !== 'span' ||
			in_array( 'alt', array_column( $native, 'ck' ), true ) ||
			$media->mediaElt?->getAttribute( 'alt' ) !== $expanded ||
			$media->linkElt?->getAttribute( 'title' ) !== $expanded
		) {
			// Native inline media may retain only the inferred alt and tooltip.
			return null;
		}
		$replacement = $this->fragment( $api, $prior );
		if ( self::semantics( $replacement ) === null || !$this->rootDefaultSourceUnchanged() ) {
			return null;
		}
		return [ 'native' => $effective, 'options' => $options, 'replacement' => $replacement ];
	}

	/** The literal terminal default may have a native parameter span carrying only plain text. */
	private static function rootDefaultText( Element|DocumentFragment $caption ): ?string {
		$text = '';
		foreach ( DOMUtils::childNodes( $caption ) as $child ) {
			if ( $child instanceof Text ) {
				$text .= $child->data;
				continue;
			}
			if ( !$child instanceof Element || DOMUtils::nodeName( $child ) !== 'span' ||
				$child->getAttribute( 'typeof' ) !== 'mw:Param' ||
				array_diff( array_keys( MediaAdornment::attributes( $child ) ),
					[ 'about', 'typeof', 'data-mw', 'data-parsoid', 'data-object-id' ] )
			) {
				return null;
			}
			foreach ( DOMUtils::childNodes( $child ) as $value ) {
				if ( !$value instanceof Text ) {
					return null;
				}
				$text .= $value->data;
			}
		}
		return trim( $text );
	}

	/** Recheck the same public saved source, or the current base of a verified submitted preview. */
	private function rootDefaultSourceUnchanged(): bool {
		if ( $this->previewMain !== null || $this->currentMain() !== null ) {
			return $this->currentDependencies( [] );
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionById(
			$this->revision->getId(), IDBAccessObject::READ_LATEST );
		$main = $revision?->getContent( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC );
		return $revision && $revision->getPage()->isSamePageAs( $this->owner ) &&
			$main instanceof WikitextContent && $main->getText() === $this->sourceMain();
	}

	/** A literal root fallback cannot depend on a changing template or on reader options. */
	private function verifyRootDefaultExpansion( ParsoidExtensionAPI $api, string $raw, string $expected ): bool {
		if ( array_key_exists( $raw, $this->rootDefaultExpansions ) ) {
			return $this->rootDefaultExpansions[$raw] === true;
		}
		$page = $api->getPageConfig();
		if ( !$page instanceof PageConfig || !$this->canExpandCaption() ) {
			return false;
		}
		$this->rootDefaultExpansions[$raw] = false;
		$actual = clone $page->getParserOptions();
		$actual->registerWatcher( null );
		// An independent proof must never consume the request-local submitted preview witness.
		$actual->setOption( PageFormsPreview::PARSER_OPTION, null );
		foreach ( [ ParserOptions::newFromAnon(), $actual ] as $options ) {
			if ( $this->expandedCaptionBytes + strlen( $raw ) > DocumentSchema::MAX_BYTES ) {
				return false;
			}
			$this->expandedCaptionBytes += strlen( $raw );
			self::legacyParser( $options );
			$options->setIsPreview( $this->previewMain !== null );
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$text = $parser->preprocess( $raw, $this->owner, $options,
				$this->previewMain === null ? $this->revision->getId() : null );
			$this->expandedCaptionBytes += min( strlen( $text ), DocumentSchema::MAX_BYTES );
			if ( $text !== $expected || $this->expandedCaptionBytes > DocumentSchema::MAX_BYTES ||
				self::dependencies( $parser->getOutput() ) !== [] ) {
				return false;
			}
		}
		$this->rootDefaultExpansions[$raw] = true;
		return true;
	}

	/** A native template-local parameter is unresolved in optList, even if its rendered caption survives. */
	public static function needsLocalProof( Element $container, array $native ): bool {
		if ( !WTUtils::fromTemplatedContent( $container ) ) {
			return false;
		}
		foreach ( $native as $option ) {
			if ( in_array( $option['ck'] ?? null, [ 'caption', 'bogus' ], true ) &&
				self::localParameter( $option['ak'] ?? null ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Resolve a native group's lost caption/terminal option only with reciprocal occurrence proof.
	 * @return array{native:array,options:MediaOptions,replacement:DocumentFragment}|null
	 */
	public function recoverLocal( ParsoidExtensionAPI $api, Element $container, MediaStructure $media,
		array $native, callable $isNativeOption
	): ?array {
		if ( !array_is_list( $native ) || count( $native ) > 100 || WTUtils::isLiteralHTMLNode( $container ) ||
			DOMUtils::hasTypeOf( $container, 'mw:Error' ) ) {
			return null;
		}
		$visible = self::visibleDirective( $media );
		if ( $visible === null ) {
			return null;
		}
		$this->groupProofs ??= new \WeakMap();
		if ( !isset( $this->groupProofs[$container] ) ) {
			$invocation = $this->invocation( $container, true );
			if ( !$invocation ) {
				$this->groupProofs[$container] = false;
				return null;
			}
			$this->verifyGroup( $api, $invocation );
		}
		$proof = $this->groupProofs[$container];
		if ( $proof === false ) {
			return null;
		}
		$actual = array_column( $native, 'ak' );
		$expanded = $proof['file']['options'];
		$effective = $native;
		foreach ( $expanded as $index => $value ) {
			$effective[$index]['ak'] = $value;
		}
		$options = MediaOptions::fromNative( $effective, false, $isNativeOption );
		$terminal = $options->optionCaption;
		if ( $terminal === null || trim( $expanded[$terminal] ) !== $visible || $options->hasManualThumbnail ) {
			return null;
		}
		foreach ( $actual as $index => $raw ) {
			if ( $index === $terminal || $index === $options->previousCaption ) {
				if ( trim( $raw ) !== trim( $expanded[$index] ) && !self::localParameter( $raw ) ) {
					return null;
				}
			} elseif ( trim( $raw ) !== trim( $expanded[$index] ) || self::localParameter( $raw ) ) {
				// No hidden selector, noedit, link, page or other option is inferred.
				return null;
			}
		}
		$prior = $options->previousCaption === null ? '' : $expanded[$options->previousCaption];
		if ( !self::safeExpanded( $prior ) ) {
			return null;
		}
		$replacement = $this->fragment( $api, $prior );
		if ( self::semantics( $replacement ) === null || !$this->currentDependencies( $proof['dependencies'] ) ) {
			return null;
		}
		return [ 'native' => $effective, 'options' => $options, 'replacement' => $replacement ];
	}

	/** Bound new group inspection even when the proof cannot admit any group members. */
	private function invocation( Element $container, bool $requireResolved ): ?NativeTemplateMediaOccurrence {
		if ( $this->groupProofAttempts >= self::MAX_CAPTION_EXPANSIONS ) {
			return null;
		}
		$main = $this->currentMain();
		if ( $main === null ) {
			return null;
		}
		$this->groupProofAttempts++;
		return NativeTemplateMediaOccurrence::fromNative( $container, $main, $requireResolved );
	}

	private static function visibleDirective( MediaStructure $media ): ?string {
		if ( $media->containerElt === null ) {
			return null;
		}
		$caption = $media->captionElt ?? DOMDataUtils::getDataMwIfExists( $media->containerElt )?->caption ?? null;
		if ( !( $caption instanceof Element || $caption instanceof DocumentFragment ) ) {
			return null;
		}
		$visible = trim( WTUtils::textContentFromCaption( $caption ) );
		$content = self::semantics( $caption );
		return MediaOptions::extensionOption( $visible, false ) !== null && $content !== null &&
			!array_filter( $content, static fn ( $part ) => !is_string( $part ) ) &&
			trim( implode( '', $content ) ) === $visible ? $visible : null;
	}

	/** Account for every host and every expanded row before admitting a reciprocal singleton. */
	private function verifyGroup( ParsoidExtensionAPI $api, NativeTemplateMediaOccurrence $invocation ): void {
		foreach ( $invocation->hosts as $host ) {
			$this->groupProofs[$host] = false;
		}
		$proof = $this->expandLocal( $api, $invocation );
		if ( $proof === null ) {
			return;
		}
		$classes = $rowClasses = [];
		foreach ( $invocation->hosts as $host ) {
			$media = MediaStructure::parse( $host );
			$native = DOMDataUtils::getDataParsoidIfExists( $host )?->optList ?? null;
			$resource = $media?->getResource();
			$file = $resource === null ? null : MediaSourceLookup::title( $resource );
			if ( !$file || !is_array( $native ) || !array_is_list( $native ) || count( $native ) > 100 ||
				DOMUtils::hasTypeOf( $host, 'mw:Error' ) ) {
				return;
			}
			$matches = [];
			$visible = self::visibleDirective( $media );
			foreach ( $proof['files'] as $index => $row ) {
				if ( $row['target'] === 'File:' . $file->getDBkey() &&
					self::possibleRow( $native, $row['options'], $visible ) ) {
					$matches[] = $index;
				}
			}
			if ( !$matches ) {
				return;
			}
			$key = implode( ',', $matches );
			foreach ( $matches as $index ) {
				if ( isset( $rowClasses[$index] ) && $rowClasses[$index] !== $key ) {
					// Overlapping candidate classes cannot prove independent occurrence identity.
					return;
				}
				$rowClasses[$index] = $key;
			}
			$classes[$key]['hosts'][] = $host;
			$classes[$key]['rows'] = $matches;
		}
		if ( count( $rowClasses ) !== count( $proof['files'] ) ) {
			return;
		}
		foreach ( $classes as $class ) {
			if ( count( $class['hosts'] ) !== count( $class['rows'] ) ) {
				return;
			}
		}
		foreach ( $classes as $class ) {
			if ( count( $class['rows'] ) === 1 ) {
				$this->groupProofs[$class['hosts'][0]] = [ 'file' => $proof['files'][$class['rows'][0]],
					'dependencies' => $proof['dependencies'] ];
			}
		}
	}

	/**
	 * Preserve every possible candidate, even a candidate whose hidden option cannot be recovered.
	 * Only a plainly rendered terminal directive provides a safe additional discriminant.
	 */
	private static function possibleRow( array $native, array $expanded, ?string $visible ): bool {
		if ( count( $native ) !== count( $expanded ) ) {
			return false;
		}
		foreach ( $native as $index => $option ) {
			$raw = $option['ak'] ?? null;
			if ( !is_string( $raw ) ) {
				return false;
			}
			$value = trim( $expanded[$index] );
			if ( self::localParameter( $raw ) ) {
				if ( ( $option['ck'] ?? null ) === 'caption' && $visible !== null &&
					preg_match( '/\A[A-Za-z0-9_:-]+(?:=[A-Za-z0-9_:-]+(?: [A-Za-z0-9_:-]+)*)?\z/D', $value ) &&
					MediaOptions::extensionOption( $value, false ) !== null && $value !== $visible ) {
					return false;
				}
			} elseif ( trim( $raw ) !== $value ) {
				return false;
			}
		}
		return true;
	}

	private static function localParameter( mixed $raw ): bool {
		// A single literal default can be witnessed by the same complete invocation proof.
		// It may still replace only the proved visible caption or terminal directive.
		return is_string( $raw ) && preg_match(
			'/\A\s*\{\{\{[^{}|\x00-\x1f]+(?:\|[\p{L}\p{M}\p{N} .,;:!?()_=+%°×\/\-]*)?\}\}\}\s*\z/uD', $raw
		);
	}

	/** Independently expand the exact outer invocation with both reader and anonymous parser options. */
	private function expandLocal( ParsoidExtensionAPI $api, NativeTemplateMediaOccurrence $invocation ): ?array {
		$source = $invocation->source;
		$key = $invocation->revisionId . ':' . $source;
		if ( array_key_exists( $key, $this->localExpansions ) ) {
			$proof = $this->localExpansions[$key];
			return $proof !== null && count( $proof['files'] ) === count( $invocation->hosts ) &&
				( $proof['prose'] === null || $proof['prose'] === $invocation->plainProseGaps() ) &&
				( $proof['panels'] === null || $proof['panels'] === $invocation->literalPanelShape() ) ? $proof : null;
		}
		if ( !$this->canExpandCaption() ) {
			return null;
		}
		$this->localExpansions[$key] = null;
		$page = $api->getPageConfig();
		if ( !$page instanceof PageConfig || strlen( $source ) > self::MAX_CAPTION_BYTES ) {
			return null;
		}
		$actualOptions = clone $page->getParserOptions();
		$actualOptions->registerWatcher( null );
		$results = [];
		foreach ( [ ParserOptions::newFromAnon(), $actualOptions ] as $options ) {
			if ( $this->expandedCaptionBytes + strlen( $source ) > DocumentSchema::MAX_BYTES ) {
				return null;
			}
			$this->expandedCaptionBytes += strlen( $source );
			self::legacyParser( $options );
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$text = $parser->preprocess( $source, $this->owner, $options, $this->revision->getId() );
			$length = strlen( $text );
			$this->expandedCaptionBytes += min( $length, DocumentSchema::MAX_BYTES );
			if ( $length > self::MAX_GROUP_BYTES || $this->expandedCaptionBytes > DocumentSchema::MAX_BYTES ) {
				return null;
			}
			$rows = ExpandedFileOptions::collect( $parser, $text );
			$prose = $panels = null;
			if ( !self::completeMediaRows( $text, $rows ) ) {
				$prose = NativeTemplateMediaOccurrence::expandedProseGaps( $text, $rows );
				if ( $prose === null || $prose !== $invocation->plainProseGaps() ) {
					$prose = null;
					$panels = NativeTemplateMediaOccurrence::expandedPanelShape( $text, $rows );
					if ( $panels === null || $panels !== $invocation->literalPanelShape() ) {
						return null;
					}
				}
			}
			$dependencies = self::dependencies( $parser->getOutput() );
			$outerRevision = $dependencies[$invocation->template->getPrefixedDBkey()][1] ?? null;
			if ( count( $rows ) !== count( $invocation->hosts ) || !$dependencies || $outerRevision === null ||
				( $invocation->revisionId !== null && $outerRevision !== $invocation->revisionId ) ) {
				return null;
			}
			$results[] = [ 'files' => array_map( static fn ( $row ) =>
				array_intersect_key( $row, [ 'target' => true, 'options' => true ] ), $rows ),
				'dependencies' => $dependencies, 'prose' => $prose, 'panels' => $panels ];
		}
		if ( $results[0] !== $results[1] || !$this->currentDependencies( $results[0]['dependencies'] ) ) {
			return null;
		}
		$this->localExpansions[$key] = $results[0];
		return $this->localExpansions[$key];
	}

	/** No unrelated text, opaque fragments or partial media rows may be reordered into this proof. */
	private static function completeMediaRows( string $text, array $rows ): bool {
		$position = 0;
		foreach ( $rows as $row ) {
			if ( $row['start'] < $position ||
				preg_match( '/[^ \t\r\n]/', substr( $text, $position, $row['start'] - $position ) ) ) {
				return false;
			}
			$position = $row['start'] + $row['length'];
		}
		return $position <= strlen( $text ) && !preg_match( '/[^ \t\r\n]/', substr( $text, $position ) );
	}

	private static function dependencies( ParserOutput $output ): ?array {
		$deps = [];
		foreach ( $output->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
			$title = Title::newFromLinkTarget( $entry['link'] );
			if ( $title->isExternal() || $title->hasFragment() || !is_int( $entry['pageid'] ?? null ) ||
				$entry['pageid'] < 1 || !is_int( $entry['revid'] ?? null ) || $entry['revid'] < 1 ) {
				return null;
			}
			$deps[$title->getPrefixedDBkey()] = [ $entry['pageid'], $entry['revid'] ];
		}
		ksort( $deps );
		return count( $deps ) <= 100 ? $deps : null;
	}

	private function currentDependencies( array $deps ): bool {
		$services = MediaWikiServices::getInstance();
		$lookup = $services->getRevisionLookup();
		$current = $lookup->getRevisionByTitle( $this->owner, 0, IDBAccessObject::READ_LATEST );
		if ( !$current || $current->getId() !== $this->revision->getId() ||
			( $current->getVisibility() & RevisionRecord::DELETED_TEXT ) ) {
			return false;
		}
		foreach ( $deps as $name => [ $pageId, $revId ] ) {
			$title = $services->getTitleFactory()->newFromText( $name );
			$revision = $title ? $lookup->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST ) : null;
			if ( !$revision || $revision->getPageId() !== $pageId || $revision->getId() !== $revId ||
				( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ) {
				return false;
			}
		}
		return true;
	}

	private function fragment( ParsoidExtensionAPI $api, string $text ): DocumentFragment {
		return $api->wikitextToDOM( $text, [
			'clearDSROffsets' => true,
			'parseOpts' => [ 'context' => 'inline', 'expandTemplates' => false ],
		], false );
	}

	private function rootCaptionRange( Element $container, array $native, int $index,
		string $target, bool $literalTargetOnly = false
	): ?DomSourceRange {
		$range = DOMDataUtils::getDataParsoidIfExists( $container )?->dsr;
		$main = $this->sourceMain();
		if ( $main === null || !$range instanceof DomSourceRange || $range->source === null ||
			!is_int( $range->start ) || !is_int( $range->end ) || $range->start < 0 || $range->end <= $range->start ||
			$range->source->getSrcText() !== $main || $range->end > strlen( $main ) ) {
			return null;
		}
		$tags = MediaWikiServices::getInstance()->getParserFactory()->getMainInstance()->getTags();
		try {
			$parts = ( new DirectEmbeddingRewriter( $tags ) )->fileOptionRanges( $range->substr() );
		} catch ( \InvalidArgumentException $error ) {
			return null;
		}
		if ( array_column( $parts, 'raw' ) !== array_column( $native, 'ak' ) ||
			!isset( $parts[$index] ) || !array_is_list( $native ) ) {
			return null;
		}
		$head = trim( substr( $range->substr(), 2, $parts[0]['start'] - 3 ) );
		if ( str_contains( $head, '{{' ) ) {
			if ( $literalTargetOnly ) {
				return null;
			}
			$head = $this->expandRootCaption( $head ) ?? '';
		}
		$title = Title::newFromText( $head );
		if ( !$title || !$title->inNamespace( NS_FILE ) || $title->isExternal() || $title->hasFragment() ||
			'File:' . $title->getDBkey() !== $target ) {
			return null;
		}
		$part = $parts[$index];
		$start = $range->start + $part['start'];
		return new DomSourceRange( $start, $start + strlen( $part['raw'] ), null, null, source: $range->source );
	}

	/** Admit a single exact current publicly visible owner once for all expansion proofs. */
	private function currentMain(): ?string {
		if ( !$this->ownerChecked ) {
			$this->ownerChecked = true;
			$current = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle( $this->owner, 0,
				IDBAccessObject::READ_LATEST );
			$main = $this->revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
			if ( $current && $current->getId() === $this->revision->getId() &&
				!( $current->getVisibility() & RevisionRecord::DELETED_TEXT ) && $main instanceof WikitextContent &&
				strlen( $main->getText() ) <= DocumentSchema::MAX_BYTES ) {
				$this->main = $main->getText();
			}
		}
		return $this->main;
	}

	/** The exact publicly visible saved source, or a verified current-owner submitted preview. */
	private function sourceMain(): ?string {
		if ( !$this->sourceChecked ) {
			$this->sourceChecked = true;
			$current = $this->currentMain();
			if ( $this->previewMain !== null ) {
				if ( $current !== null && strlen( $this->previewMain ) <= DocumentSchema::MAX_BYTES ) {
					$this->sourceMain = $this->previewMain;
				}
			} elseif ( $current !== null ) {
				$this->sourceMain = $current;
			} else {
				$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionById(
					$this->revision->getId(), IDBAccessObject::READ_LATEST );
				$main = $revision?->getContent( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC );
				if ( $revision && $revision->getPage()->isSamePageAs( $this->owner ) &&
					$main instanceof WikitextContent && strlen( $main->getText() ) <= DocumentSchema::MAX_BYTES ) {
					$this->sourceMain = $main->getText();
				}
			}
		}
		return $this->sourceMain;
	}

	/** A unique authored caption is expanded at most once, with a request-wide work and byte bound. */
	private function expandRootCaption( string $prior ): ?string {
		if ( array_key_exists( $prior, $this->captionExpansions ) ) {
			return $this->captionExpansions[$prior];
		}
		if ( !$this->canExpandCaption() ||
			$this->expandedCaptionBytes + strlen( $prior ) > DocumentSchema::MAX_BYTES ||
			$this->sourceMain() === null ) {
			return null;
		}
		$this->captionExpansions[$prior] = null;
		$this->expandedCaptionBytes += strlen( $prior );
		try {
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$options = ParserOptions::newFromAnon();
			self::legacyParser( $options );
			$options->setIsPreview( $this->previewMain !== null );
			$expanded = $parser->preprocess( $prior, $this->owner, $options,
				$this->previewMain === null ? $this->revision->getId() : null );
			$length = strlen( $expanded );
			$this->expandedCaptionBytes += min( $length, DocumentSchema::MAX_BYTES );
			if ( $length <= self::MAX_CAPTION_BYTES && $this->expandedCaptionBytes <= DocumentSchema::MAX_BYTES ) {
				$this->captionExpansions[$prior] = $expanded;
			}
		} catch ( \Throwable $error ) {
			LoggerFactory::getInstance( 'Layers' )->warning( 'Native displaced caption proof unavailable.' );
		}
		return $this->captionExpansions[$prior];
	}

	private static function legacyParser( ParserOptions $options ): void {
		if ( version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
			$options->setUseParsoid( false );
		}
	}

	/** Match every other option. Conflicting expanded captions for equivalent options are ambiguous. */
	private function match( string $target, array $native, int $index ): ?string {
		if ( !array_is_list( $native ) || count( $native ) > 100 ) {
			return null;
		}
		$actual = array_column( $native, 'ak' );
		if ( count( $actual ) !== count( $native ) || array_filter( $actual, static fn ( $v ) => !is_string( $v ) ) ) {
			return null;
		}
		$actual = array_map( 'trim', $actual );
		unset( $actual[$index] );
		$caption = null;
		foreach ( $this->expanded()[$target] ?? [] as $row ) {
			if ( !isset( $row[$index] ) || count( $row ) !== count( $native ) ) {
				continue;
			}
			$value = $row[$index];
			unset( $row[$index] );
			if ( $row !== $actual ) {
				continue;
			}
			if ( $caption !== null && $caption !== $value ) {
				return null;
			}
			$caption = $value;
		}
		return $caption;
	}

	/** One bounded native legacy preprocessing pass of the exact saved or verified draft source. */
	private function expanded(): array {
		if ( $this->expanded !== null ) {
			return $this->expanded;
		}
		$this->expanded = [];
		try {
			$services = MediaWikiServices::getInstance();
			$main = $this->sourceMain();
			if ( $main === null ) {
				return $this->expanded;
			}
			$parser = $services->getParserFactory()->create();
			$options = ParserOptions::newFromAnon();
			self::legacyParser( $options );
			$options->setIsPreview( $this->previewMain !== null );
			$text = $parser->preprocess( $main, $this->owner, $options,
				$this->previewMain === null ? $this->revision->getId() : null );
			if ( strlen( $text ) > DocumentSchema::MAX_BYTES ) {
				return $this->expanded;
			}
			foreach ( ExpandedFileOptions::collect( $parser, $text ) as $row ) {
				$this->expanded[$row['target']][] = array_map( 'trim', $row['options'] );
			}
		} catch ( \Throwable $error ) {
			$this->expanded = [];
			LoggerFactory::getInstance( 'Layers' )->warning( 'Native displaced caption proof unavailable.' );
		}
		return $this->expanded;
	}

	/** No unresolved expansion, extension tags, language conversion or nested media/categories. */
	private static function safeExpanded( string $text ): bool {
		if ( strlen( $text ) > self::MAX_CAPTION_BYTES || preg_match( '/[\x00-\x1f\x7f]/', $text ) ||
			str_contains( $text, '{{' ) || str_contains( $text, '}}' ) || str_contains( $text, '-{' ) ||
			preg_match( '/__[A-Z]+__/i', $text ) ) {
			return false;
		}
		$formatting = '/<\/?(?:b|i|em|strong|small|sup|sub|span)' .
			'(?:\s+class="[A-Za-z0-9_ -]{1,128}")?\s*>|<br\s*\/?>/i';
		$withoutTags = preg_replace( $formatting, '', $text );
		if ( $withoutTags === null || strpbrk( $withoutTags, '<>' ) !== false ) {
			return false;
		}
		preg_match_all( '/\[\[\s*([^|\]\r\n]+)/', $text, $links );
		foreach ( $links[1] as $target ) {
			$title = Title::newFromText( trim( $target ) );
			if ( !str_starts_with( ltrim( $target ), ':' ) && $title &&
				$title->inNamespaces( NS_FILE, NS_CATEGORY ) ) {
				return false;
			}
		}
		return true;
	}

	/** Compare visible inline structure and links, ignoring neutral wrappers in a proved transclusion group. */
	private static function semantics( Element|DocumentFragment $node ): ?array {
		$result = [];
		$group = null;
		foreach ( DOMUtils::childNodes( $node ) as $child ) {
			if ( $child instanceof Text ) {
				$group = null;
				$result[] = $child->data;
				continue;
			}
			if ( !$child instanceof Element || !in_array( DOMUtils::nodeName( $child ), self::INLINE_TAGS, true ) ||
				DOMUtils::matchTypeOf( $child, '#^mw:(?:Extension|File|Error|Placeholder)(?:/|$)#' ) !== null ) {
				return null;
			}
			$content = self::semantics( $child );
			if ( $content === null ) {
				return null;
			}
			$tag = DOMUtils::nodeName( $child );
			$about = $child->getAttribute( 'about' ) ?? '';
			if ( DOMUtils::hasTypeOf( $child, 'mw:Transclusion' ) && preg_match( '/\A#mwt[0-9]+\z/D', $about ) &&
				!empty( DOMDataUtils::getDataMwIfExists( $child )?->parts ) ) {
				$group = $about;
			} elseif ( $group !== $about ) {
				$group = null;
			}
			$attributes = array_map( static fn ( string $name ): string => $child->getAttribute( $name ) ?? '',
				[ 'href', 'class', 'style', 'id', 'dir', 'lang', 'title' ] );
			if ( $tag === 'span' && $group !== null && $about === $group && !array_filter( $attributes ) &&
				in_array( $child->getAttribute( 'typeof' ) ?? '', [ '', 'mw:Transclusion' ], true ) ) {
				array_push( $result, ...$content );
			} else {
				$result[] = [ $tag, $attributes, $content ];
			}
		}
		return $result;
	}
}
