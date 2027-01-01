<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Parser\Parsoid\Config\PageConfig;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\DomSourceRange;
use Wikimedia\Parsoid\DOM\DocumentFragment;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\ParsoidExtensionAPI;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Parsoid\NodeData\TemplateInfo;
use Wikimedia\Rdbms\IDBAccessObject;

/** Ordered, saved-source proof of the invisible native gallery hint function. */
final class NativeGalleryHints {

	public const FRAGMENT_KEY = 'layers-native-gallery-hint-fragments';
	public const UNRESOLVED_KEY = 'layers-native-gallery-hint-unresolved';
	public const CONSUMED_KEY = 'layers-legacy-gallery-hint-consumed';
	public const RESOLVED_KEY = 'layers-native-gallery-hint-resolved';
	private const MAX_CONSUMPTIONS = 1000;
	private const MAX_HINTS = 100;
	private const MAX_BYTES = 65536;
	private const MAX_FILE_KEY_BYTES = 1024;
	private const MISSING_FUNCTION = 'Parser function implementation for pf_layers_hint missing in Parsoid.';
	/** @var \WeakMap<Parser,callable>|null */
	private static ?\WeakMap $captures = null;
	private array $events = [];
	/** @var \SplObjectStorage<Element,array>|null */
	private ?\SplObjectStorage $generatedGalleries = null;
	private array $uncertain = [];
	private array $opaqueStarts = [];
	private array $unprovedStarts = [];
	private array $unknownHintStarts = [];
	private int $unprovedCount = 0;
	private bool $unknown = false;
	private bool $opaqueUnknown = false;
	private array $expansions = [];
	private int $proofBytes = 0;

	private function __construct( private readonly ?string $main ) {
	}

	/** An observer failure must not turn a potentially affected native card into latest. */
	public static function unavailable(): self {
		$hints = new self( null );
		$hints->unknown = true;
		return $hints;
	}

	/** The existing string hook reports only an actually executed, normalized registration. */
	public static function noteExecuted( Parser $parser, string $filename, string $selection ): void {
		if ( isset( self::$captures[$parser] ) ) {
			( self::$captures[$parser] )( $filename, $selection );
		}
		if ( $parser->getOptions()->getUseParsoid() ) {
			// Fragment metadata is a set, not an ordered sequence. It can refuse an unproved hint.
			$selector = strlen( $selection ) <= 1024 ? $selection : null;
			$entry = self::canonicalFileKey( $filename ) ? json_encode( [ $filename, $selector ] ) : false;
			$output = $parser->getOutput();
			$entries = $output->getExtensionData( self::FRAGMENT_KEY );
			$output->appendExtensionData( self::FRAGMENT_KEY, is_string( $entry ) &&
				( !is_array( $entries ) || isset( $entries[$entry] ) || count( $entries ) < self::MAX_HINTS ) ?
				$entry : 'overflow' );
		}
	}

	/** Private actual per-card selection evidence for exact migration qualification. */
	public static function noteConsumption( ParserOutput $output, string $filename, string $selection,
		int $page, bool $native
	): void {
		$key = $native ? self::RESOLVED_KEY : self::CONSUMED_KEY;
		$entries = $output->getExtensionData( $key );
		$encoded = strlen( $selection ) <= 1024 && self::canonicalFileKey( $filename ) ?
			json_encode( [ $filename, $selection, $page ] ) : false;
		if ( !is_string( $encoded ) || ( is_array( $entries ) && !isset( $entries[$encoded] ) &&
			count( $entries ) >= self::MAX_CONSUMPTIONS )
		) {
			$output->appendExtensionData( $key, 'overflow' );
			if ( $native ) {
				$output->setExtensionData( self::UNRESOLVED_KEY, true );
			}
			return;
		}
		$output->appendExtensionData( $key, $encoded );
	}

	/** Fast reject before fetching saved source or inspecting opaque expansion context. */
	public static function hasNativeMarker( DocumentFragment|Element $root ): bool {
		foreach ( DOMCompat::querySelectorAll( $root, '[typeof~="mw:Transclusion"]' ) as $node ) {
			if ( NativeGeneratedGalleryHint::textMarker( $node, self::MISSING_FUNCTION ) &&
				$node->textContent === self::MISSING_FUNCTION ) {
				return true;
			}
			foreach ( DOMDataUtils::getDataMwIfExists( $node )?->parts ?? [] as $part ) {
				if ( $part instanceof TemplateInfo && $part->func === 'layers_hint' ) {
					return true;
				}
			}
		}
		return false;
	}

	public static function resolve( ParsoidExtensionAPI $api, DocumentFragment|Element $root, Title $owner,
		?RevisionRecord $revision, mixed $fragments
	): self {
		$main = self::savedMain( $owner, $revision );
		$hints = new self( $main );
		$markers = [];
		$proved = [];
		$provedMarkers = [];
		$aboutCounts = [];
		foreach ( DOMCompat::querySelectorAll( $root, '[typeof~="mw:Transclusion"]' ) as $node ) {
			$parts = DOMDataUtils::getDataMwIfExists( $node )?->parts ?? [];
			$functions = array_filter( $parts, static fn ( $part ): bool =>
				$part instanceof TemplateInfo && $part->func === 'layers_hint' );
			$list = !$functions ? NativeGeneratedGalleryHint::gallery( $node, self::MISSING_FUNCTION ) : null;
			$marker = !$functions && !$list && NativeGeneratedGalleryHint::textMarker( $node, self::MISSING_FUNCTION );
			if ( !$functions && !$list && !$marker ) {
				$hints->rememberOpaque( $node );
				continue;
			}
			if ( count( $markers ) >= self::MAX_HINTS ) {
				$hints->unknown = true;
				break;
			}
			$markers[] = [ $node, $parts, $functions, $list, $marker ];
			$aboutCounts[$node->getAttribute( 'about' )] = 0;
		}
		if ( $aboutCounts ) {
			foreach ( DOMCompat::querySelectorAll( $root, '[about]' ) as $member ) {
				$about = $member->getAttribute( 'about' );
				if ( isset( $aboutCounts[$about] ) ) {
					$aboutCounts[$about]++;
				}
			}
		}
		$lastEnd = 0;
		$generatedTitles = $generatedProofs = [];
		foreach ( $markers as [ $node, $parts, $functions, $list, $marker ] ) {
			$info = count( $parts ) === 1 ? reset( $parts ) : null;
			$about = $node->getAttribute( 'about' );
			$range = $hints->rootRange( $node );
			if ( $list !== null || $marker ) {
				$context = $range && $range->start >= $lastEnd && $info instanceof TemplateInfo &&
					isset( $aboutCounts[$about] ) && $aboutCounts[$about] === ( $marker || $node === $list ? 1 : 2 ) &&
					preg_match( '/\A#mwt[0-9]+\z/D', $about ) && self::directContext( $node ) &&
					( $node === $list || self::invisibleMarker( $node ) ) ?
					NativeGeneratedGalleryHint::context( $info, $range->substr() ) : null;
				$proof = $context !== null ?
					NativeGeneratedGalleryHint::prove( $context, $list,
						$list === null ? $node->textContent : '', self::MISSING_FUNCTION ) : null;
				$literal = isset( $proof['helper'] ) ? self::literalCall( $proof['helper'] ) : null;
				$templateKey = $proof !== null ? $proof['title']->getPrefixedDBkey() : null;
				// Any earlier opaque expansion may have primed this template's legacy expansion cache.
				$previousOpaque = $hints->opaqueUnknown || ( $range &&
					array_filter( $hints->opaqueStarts, static fn ( int $start ): bool => $start < $range->start ) );
				$actualOutput = $api->getMetadata();
				$nativeDependency = $context !== null && $actualOutput instanceof ParserOutput &&
					self::recordGeneratedDependency( $actualOutput, $context );
				if ( !empty( $proof['benign'] ) && $nativeDependency ) {
					// Literal authored text, including a coincidental warning, cannot register a helper.
					$generatedProofs[] = $context;
					continue;
				}
				if ( $literal === null || isset( $generatedTitles[$templateKey] ) || $previousOpaque ||
					!$nativeDependency ||
					!$hints->verifyExpansion( $api, $owner, $revision, $range->substr(), $literal, $proof ) ) {
					// A repeated template can reuse the first expansion without running its callback again.
					// Its position is known, but no new persistent registration can be inferred.
					$hints->rememberOpaque( $node );
					if ( $node !== $list && $node->textContent === self::MISSING_FUNCTION ) {
						if ( $range === null ) {
							$hints->unknown = true;
						} else {
							$files = !$nativeDependency ? null : ( $literal !== null ? [ $literal[0] ] :
								$hints->observeUnprovedHelper( $api, $owner, $revision, $range->substr(), $context ) );
							$hints->rememberUnproved( $range->start, $files );
						}
					}
					continue;
				}
				$generatedTitles[$templateKey] = true;
				$generatedProofs[] = $proof;
				if ( $list !== null ) {
					$hints->generatedGalleries ??= new \SplObjectStorage();
					$hints->generatedGalleries[$list] = [ 'end' => $range->end, 'rows' => $proof['rows'] ];
				}
				[ $filename, $selection ] = $literal;
				$lastEnd = $range->end;
				$hints->events[$filename][] = [ 'end' => $lastEnd, 'selection' => $selection ];
				$proved[json_encode( $literal )] = true;
				if ( $node !== $list ) {
					$provedMarkers[] = $node;
				}
				continue;
			}
			$literal = $info instanceof TemplateInfo && $range ? self::literal( $info, $range->substr() ) : null;
			$valid = $literal !== null && isset( $aboutCounts[$about] ) && $aboutCounts[$about] === 1 &&
				$range->start >= $lastEnd && self::invisibleMarker( $node ) && self::directContext( $node );
			if ( !$valid || !$hints->verifyExpansion( $api, $owner, $revision, $range->substr(), $literal ) ) {
				foreach ( $functions as $function ) {
					$filename = self::possibleFile( $function );
					if ( $filename === null ) {
						$hints->unknown = true;
					} else {
						$hints->uncertain[$filename] = true;
					}
				}
				continue;
			}
			[ $filename, $selection ] = $literal;
			$lastEnd = $range->end;
			$hints->events[$filename][] = [ 'end' => $range->end, 'selection' => $selection ];
			$proved[json_encode( $literal )] = true;
			$provedMarkers[] = $node;
		}
		$hints->compareFragments( $fragments, $proved );
		if ( ( $main !== null && self::savedMain( $owner, $revision ) !== $main ) ||
			array_filter( $generatedProofs, static fn ( array $proof ): bool => !self::currentTemplate( $proof ) ) ) {
			$hints->unknown = true;
		} else {
			// Explicit native expansion has no implementation of this legacy function. The exact
			// saved call and independently executed empty result warrant removing its stock warning.
			foreach ( $provedMarkers as $node ) {
				foreach ( DOMUtils::childNodes( $node ) as $child ) {
					$node->removeChild( $child );
				}
			}
		}
		return $hints;
	}

	/** False means a known possible hint cannot safely be attributed to this occurrence. */
	public function selection( GalleryOccurrence $gallery, string $filename, array $native ): string|false|null {
		if ( $this->unknown || isset( $this->uncertain[$filename] ) ) {
			return false;
		}
		$events = $this->events[$filename] ?? [];
		$unproved = array_merge( $this->unknownHintStarts, $this->unprovedStarts[$filename] ?? [] );
		if ( !$events && !$unproved ) {
			return null;
		}
		$list = $gallery->box->parentNode;
		$generated = $this->generatedGalleries[$list] ?? null;
		$range = $generated === null && $list instanceof Element ? $this->rootRange( $list ) : null;
		if ( $generated === null && ( !$range || WTUtils::fromTemplatedContent( $list ) ||
			!self::directContext( $list ) || !is_int( $range->openWidth ) || $range->openWidth <= 0 ||
			!is_int( $range->closeWidth ) || $range->closeWidth <= 0 ||
			!preg_match( '/\A<gallery\b/i', $range->substr() ) ) ) {
			return false;
		}
		// The literal generated gallery starts after its own verified helper.
		$start = $generated['end'] ?? $range->start;
		$selection = null;
		$end = 0;
		foreach ( $events as $event ) {
			if ( $event['end'] > $start ) {
				break;
			}
			$selection = $event['selection'];
			$end = $event['end'];
		}
		// An opaque or unlocated expansion between a direct helper and its card may register
		// another helper. Set-merged fragment evidence alone cannot establish its precedence.
		if ( $events && $this->opaqueUnknown ) {
			return false;
		}
		$opaqueStarts = $events ? array_merge( $this->opaqueStarts, $unproved ) : $unproved;
		foreach ( $opaqueStarts as $opaque ) {
			if ( $opaque >= $end && $opaque < $start ) {
				return false;
			}
		}
		if ( $selection !== null && ( $generated !== null ?
			empty( $generated['rows'][$gallery->box] ) :
			!GalleryCaptionSource::permitsHint( $gallery, $this->main, $native, $filename ) ) ) {
			return false;
		}
		return $selection;
	}

	private function rememberOpaque( Element $node ): void {
		$range = $this->rootRange( $node );
		if ( $range === null || count( $this->opaqueStarts ) >= self::MAX_HINTS ) {
			$this->opaqueUnknown = true;
		} else {
			$this->opaqueStarts[] = $range->start;
		}
	}

	private function rememberUnproved( int $start, ?array $files ): void {
		if ( !$files || $this->unprovedCount + count( $files ) > self::MAX_HINTS ) {
			$this->unknownHintStarts[] = $start;
			return;
		}
		$this->unprovedCount += count( $files );
		foreach ( $files as $file ) {
			$this->unprovedStarts[$file][] = $start;
		}
	}

	private function compareFragments( mixed $fragments, array $proved ): void {
		if ( $fragments === null ) {
			return;
		}
		if ( !is_array( $fragments ) || count( $fragments ) > self::MAX_HINTS ) {
			$this->unknown = true;
			return;
		}
		foreach ( $fragments as $entry => $unused ) {
			if ( isset( $proved[$entry] ) ) {
				continue;
			}
			$hint = is_string( $entry ) ? json_decode( $entry, true ) : null;
			$file = is_array( $hint ) && is_string( $hint[0] ?? null ) ? self::fileKey( $hint[0] ) : null;
			if ( $file === null ) {
				$this->unknown = true;
			} else {
				$this->uncertain[$file] = true;
			}
		}
	}

	private static function savedMain( Title $owner, ?RevisionRecord $revision ): ?string {
		if ( !$revision ) {
			return null;
		}
		$current = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionById(
			$revision->getId(), IDBAccessObject::READ_LATEST );
		$main = $current?->getContent( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC );
		return $current && $current->getPage()->isSamePageAs( $owner ) && $main instanceof WikitextContent &&
			strlen( $main->getText() ) <= DocumentSchema::MAX_BYTES ? $main->getText() : null;
	}

	private function rootRange( Element $node ): ?DomSourceRange {
		$range = DOMDataUtils::getDataParsoidIfExists( $node )?->dsr ?? null;
		return $this->main !== null && $range instanceof DomSourceRange && $range->source !== null &&
			$range->source->getSrcText() === $this->main && is_int( $range->start ) && is_int( $range->end ) &&
			$range->start >= 0 && $range->end > $range->start && $range->end <= strlen( $this->main ) ? $range : null;
	}

	private static function directContext( Element $node ): bool {
		if ( WTUtils::isLiteralHTMLNode( $node ) ) {
			return false;
		}
		for ( $parent = $node->parentNode; $parent instanceof Element; $parent = $parent->parentNode ) {
			if ( in_array( DOMUtils::nodeName( $parent ), [ 'body', 'html' ], true ) ) {
				break;
			}
			if ( DOMUtils::hasTypeOf( $parent, 'mw:Transclusion' ) ||
				( $parent->parentNode !== null && WTUtils::fromTemplatedContent( $parent ) ) ||
				DOMUtils::matchTypeOf( $parent, '#^mw:Extension(?:/|$)#' ) !== null ) {
				return false;
			}
		}
		return true;
	}

	private static function invisibleMarker( Element $node ): bool {
		if ( !in_array( DOMUtils::nodeName( $node ), [ 'span', 'p' ], true ) ||
			$node->getAttribute( 'typeof' ) !== 'mw:Transclusion' ||
			!preg_match( '/\A#mwt[0-9]+\z/D', $node->getAttribute( 'about' ) ) ||
			array_diff( array_keys( MediaAdornment::attributes( $node ) ),
				[ 'about', 'typeof', 'data-mw', 'data-parsoid', 'data-object-id' ] ) ) {
			return false;
		}
		$text = '';
		foreach ( DOMUtils::childNodes( $node ) as $child ) {
			if ( !$child instanceof Text ) {
				return false;
			}
			$text .= $child->data;
		}
		return $text === '' || $text === self::MISSING_FUNCTION;
	}

	private static function possibleFile( TemplateInfo $info ): ?string {
		$json = $info->toJsonArray();
		$target = $json['target']['wt'] ?? null;
		if ( !is_string( $target ) || !preg_match( '/\A#layers_hint\s*:(.*)\z/isD', trim( $target ), $match ) ) {
			return null;
		}
		return self::fileKey( $match[1] );
	}

	private static function fileKey( string $raw ): ?string {
		if ( !self::literalValue( $raw ) ) {
			return null;
		}
		$key = WikitextHooks::galleryHintFileKey( $raw );
		return self::canonicalFileKey( $key ) ? $key : null;
	}

	/** Only legal normalized File keys can be carried in bounded native proof metadata. */
	private static function canonicalFileKey( string $key ): bool {
		if ( $key === '' || strlen( $key ) > self::MAX_FILE_KEY_BYTES ) {
			return false;
		}
		$title = Title::makeTitleSafe( NS_FILE, $key );
		return $title && !$title->isExternal() && !$title->hasFragment() && $title->getDBkey() === $key;
	}

	private static function literalValue( string $raw ): bool {
		return trim( $raw ) !== '' && strlen( $raw ) <= 1024 &&
			preg_match( '/[{}\[\]|<>\p{Cc}\p{Zl}\p{Zp}]/u', $raw ) === 0;
	}

	private static function literal( TemplateInfo $info, string $raw ): ?array {
		$json = $info->toJsonArray();
		$target = $json['target']['wt'] ?? null;
		$params = (array)( $json['params'] ?? [] );
		$arg = (array)( $params['1'] ?? [] );
		if ( strlen( $raw ) > 4096 || !is_string( $target ) ||
			( $json['target']['function'] ?? null ) !== 'layers_hint' ||
			count( $params ) !== 1 || array_keys( $arg ) !== [ 'wt' ] || !is_string( $arg['wt'] ) ||
			!str_starts_with( $raw, '{{' ) || !str_ends_with( $raw, '}}' ) ||
			preg_match( '/[\p{Cc}\p{Zl}\p{Zp}]/u', $raw ) !== 0 || !self::literalValue( $arg['wt'] ) ) {
			return null;
		}
		$parts = explode( '|', substr( $raw, 2, -2 ) );
		if ( count( $parts ) !== 2 || trim( $parts[0] ) !== trim( $target ) ||
			trim( $parts[1] ) !== trim( $arg['wt'] )
		) {
			return null;
		}
		$file = self::possibleFile( $info );
		return $file === null ? null : [ $file, trim( $arg['wt'] ) ];
	}

	/** Literal helper call inside an independently verified saved template source. */
	private static function literalCall( string $raw ): ?array {
		if ( strlen( $raw ) > 4096 ||
			!preg_match( '/\A\{\{#layers_hint\s*:([^|]+)\|([^|]+)\}\}\z/isD', $raw, $parts ) ||
			!self::literalValue( $parts[2] ) ) {
			return null;
		}
		$file = self::fileKey( $parts[1] );
		return $file === null ? null : [ $file, trim( $parts[2] ) ];
	}

	private static function currentTemplate( array $proof ): bool {
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle(
			$proof['title'], 0, IDBAccessObject::READ_LATEST );
		return $revision && $revision->getPageId() === $proof['pageId'] &&
			$revision->getId() === $proof['revisionId'] &&
			!( $revision->getVisibility() & RevisionRecord::DELETED_TEXT );
	}

	/** Verify the exact single dependency from independent invocation expansion. */
	private static function generatedDependency( ParserOutput $output, array $proof ): bool {
		$count = 0;
		foreach ( $output->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
			$count++;
			$title = Title::newFromLinkTarget( $entry['link'] );
			if ( !$title->equals( $proof['title'] ) || ( $entry['pageid'] ?? null ) !== $proof['pageId'] ||
				( $entry['revid'] ?? null ) !== $proof['revisionId'] ) {
				return false;
			}
		}
		return $count === 1;
	}

	private static function recordGeneratedDependency( ParserOutput $output, array $proof ): bool {
		$matched = false;
		foreach ( $output->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
			if ( !Title::newFromLinkTarget( $entry['link'] )->equals( $proof['title'] ) ) {
				continue;
			}
			if ( ( $entry['pageid'] ?? null ) !== $proof['pageId'] ||
				( $entry['revid'] ?? null ) !== $proof['revisionId'] ) {
				return false;
			}
			$matched = true;
		}
		if ( $matched ) {
			return true;
		}
		// Only an existing exact native dependency or resolved-revision ID can establish origin.
		if ( $proof['nativeRevisionId'] !== $proof['revisionId'] ) {
			return false;
		}
		$output->addTemplate( $proof['title'], $proof['pageId'], $proof['revisionId'] );
		return true;
	}

	/**
	 * A native unsupported helper warning may identify a file through an exact literal template
	 * call chain. Other opaque contexts remain unknown, even if fresh parsing happens to
	 * register a plausible filename. This proof is used for refusal only.
	 *
	 * @return string[]|null The sole exact possible file, or null when its target is uncertain
	 */
	private function observeUnprovedHelper( ParsoidExtensionAPI $api, Title $owner,
		?RevisionRecord $revision, string $raw, array $context
	): ?array {
		$page = $api->getPageConfig();
		$output = $api->getMetadata();
		if ( !$revision || !$page instanceof PageConfig || !$output instanceof ParserOutput ) {
			return null;
		}
		$dependencies = [];
		$bytes = strlen( $raw );
		$literal = null;
		$lookup = MediaWikiServices::getInstance()->getRevisionLookup();
		for ( $depth = 0; $depth < 8; $depth++ ) {
			$key = $context['title']->getPrefixedDBkey();
			if ( isset( $dependencies[$key] ) ) {
				return null;
			}
			$bytes += $context['sourceBytes'];
			if ( $this->proofBytes + 2 * $bytes > self::MAX_BYTES ) {
				return null;
			}
			$dependencies[$key] = $context;
			$source = trim( $context['source'] );
			$literal = self::literalCall( $source );
			if ( $literal !== null ) {
				break;
			}
			if ( !preg_match( '/\A\{\{([^{}\[\]|<>#\p{Cc}]+)\}\}\z/uD', $source, $match ) ) {
				return null;
			}
			$title = Title::newFromText( trim( $match[1] ), NS_TEMPLATE );
			$current = $title && $title->inNamespace( NS_TEMPLATE ) && !$title->isExternal() &&
				!$title->hasFragment() ? $lookup->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST ) : null;
			$content = $current?->getContent( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC );
			if ( !$content instanceof WikitextContent ) {
				return null;
			}
			$nestedSource = $content->getText();
			$context = [ 'title' => $title, 'pageId' => $current->getPageId(), 'revisionId' => $current->getId(),
				'source' => $nestedSource, 'sourceBytes' => strlen( $nestedSource ), 'nativeRevisionId' => null ];
			// Unlike a root marker, nested dependencies have no direct resolved-revision fallback.
			if ( !self::recordGeneratedDependency( $output, $context ) ) {
				return null;
			}
		}
		if ( $literal === null ) {
			return null;
		}
		$this->proofBytes += 2 * $bytes;
		$actual = clone $page->getParserOptions();
		$actual->registerWatcher( null );
		foreach ( [ ParserOptions::newFromAnon(), $actual ] as $options ) {
			$options->setUseParsoid( false );
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$calls = [];
			self::$captures ??= new \WeakMap();
			self::$captures[$parser] = static function ( string $file, string $selection ) use ( &$calls ): void {
				if ( count( $calls ) < 2 ) {
					$calls[] = [ $file, $selection ];
				}
			};
			try {
				$text = $parser->preprocess( $raw, $owner, $options, $revision->getId() );
			} finally {
				unset( self::$captures[$parser] );
			}
			$seen = [];
			foreach ( $parser->getOutput()->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
				$key = Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey();
				$dependency = $dependencies[$key] ?? null;
				if ( $dependency === null || ( $entry['pageid'] ?? null ) !== $dependency['pageId'] ||
					( $entry['revid'] ?? null ) !== $dependency['revisionId'] ) {
					return null;
				}
				$seen[$key] = true;
			}
			if ( trim( $text ) !== '' || $calls !== [ $literal ] || count( $seen ) !== count( $dependencies ) ) {
				return null;
			}
		}
		foreach ( $dependencies as $dependency ) {
			if ( !self::currentTemplate( $dependency ) ) {
				return null;
			}
		}
		return [ $literal[0] ];
	}

	private function verifyExpansion( ParsoidExtensionAPI $api, Title $owner, ?RevisionRecord $revision,
		string $raw, array $expected, ?array $generated = null
	): bool {
		if ( array_key_exists( $raw, $this->expansions ) ) {
			return $this->expansions[$raw];
		}
		$page = $api->getPageConfig();
		$bytes = 2 * ( strlen( $raw ) + ( $generated['sourceBytes'] ?? 0 ) );
		if ( !$revision || !$page instanceof PageConfig || $this->proofBytes + $bytes > self::MAX_BYTES ) {
			return false;
		}
		$this->expansions[$raw] = false;
		$this->proofBytes += $bytes;
		$actual = clone $page->getParserOptions();
		$actual->registerWatcher( null );
		foreach ( [ ParserOptions::newFromAnon(), $actual ] as $options ) {
			$options->setUseParsoid( false );
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$calls = [];
			self::$captures ??= new \WeakMap();
			self::$captures[$parser] = static function ( string $file, string $selector ) use ( &$calls ): void {
				if ( count( $calls ) < 2 ) {
					$calls[] = [ $file, $selector ];
				}
			};
			try {
				$text = $parser->preprocess( $raw, $owner, $options, $revision->getId() );
			} finally {
				unset( self::$captures[$parser] );
			}
			$dependency = $generated === null || self::generatedDependency( $parser->getOutput(), $generated );
			if ( $calls !== [ $expected ] ||
				( $generated === null ? $text !== '' :
					trim( $text ) !== ( $generated['rows'] === null ? '' : trim( $generated['gallery'] ) ) ||
					!$dependency ) ) {
				return false;
			}
			if ( $generated !== null ) {
				$output = $api->getMetadata();
				if ( !$output instanceof ParserOutput || !self::recordGeneratedDependency( $output, $generated ) ) {
					return false;
				}
				$independent = $parser->getOutput();
				$output->updateCacheExpiry( min( $output->getCacheExpiry(), $independent->getCacheExpiry() ) );
				$output->recordOptions( $independent->getUsedOptions() );
			}
		}
		$this->expansions[$raw] = true;
		return true;
	}
}
