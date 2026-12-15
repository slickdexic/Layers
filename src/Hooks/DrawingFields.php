<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\PageOwnedBinding;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
use MediaWiki\Html\Html;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutputFlags;
use MediaWiki\Parser\PPFrame;
use MediaWiki\Parser\PPNode;
use MediaWiki\Parser\Sanitizer;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/**
 * {{#layers_fields:drawing|name=value|…}} supplies values that a drawing the page shows (its own, a file's
 * shared set or a slide) shows in place of
 * {{name}} tokens in its text. Values are ordinary page output: Cargo queries, templates and other parser
 * functions can compute them on the current article. Historical articles require revision-bound values. The layer set,
 * its history and its search text keep the tokens.
 */
final class DrawingFields {
	/** mw.config key: a set whose keys are JSON [ drawing, name, value ] entries */
	public const CONFIG_VAR = 'wgLayersDrawingFields';
	private const FILE_SELECTOR = 'file=';
	private const NAME = '/^[A-Za-z0-9_][A-Za-z0-9_ .-]{0,63}$/D';
	private const MAX_DRAWINGS = 50;
	private const MAX_FIELDS = 100;
	private const MAX_VALUE_LENGTH = 1000;

	/**
	 * @param Parser $parser
	 * @param string $drawing A layer-set target, including file= for a page-owned image
	 * @param string ...$args Expanded name=value pairs, starting with layerset= for a file= target
	 * @return string|array Nothing, or an error shown in place
	 */
	public static function parserFunction( Parser $parser, string $drawing = '', string ...$args ) {
		$id = (int)$parser->getRevisionId();
		$allowed = null;
		if ( $id ) {
			// Compute once per historical parse, without retaining parser output between requests.
			static $verifiedByOutput;
			$verifiedByOutput ??= new \WeakMap();
			$output = $parser->getOutput();
			if ( ( $verifiedByOutput[$output][0] ?? null ) !== $id ) {
				$title = $parser->getTitle();
				if ( $id !== $title->getLatestRevID( IDBAccessObject::READ_LATEST ) ) {
					$revision = $parser->getRevisionRecordObject();
					$allowed = $revision && (int)$revision->getId() === $id &&
						$revision->getPage()->isSamePageAs( $title )
						? self::revisionFields( $title, $revision, null ) : [];
				}
				$verifiedByOutput[$output] = [ $id, $allowed ];
			}
			$allowed = $verifiedByOutput[$output][1];
		}
		return self::writeFields( $parser, $drawing, $args, $allowed );
	}

	/**
	 * @param Parser $parser
	 * @param string $drawing Surface key or name
	 * @param string[] $args Expanded name=value pairs
	 * @param array|null $allowed Verified values for historical output, or null for current output
	 * @return string|array Empty output or a parser error
	 */
	private static function writeFields( Parser $parser, string $drawing, array $args, ?array $allowed ) {
		$drawing = trim( $drawing );
		if ( str_starts_with( $drawing, self::FILE_SELECTOR ) ) {
			$file = Title::newFromText( trim( substr( $drawing, strlen( self::FILE_SELECTOR ) ) ) );
			$selector = explode( '=', array_shift( $args ) ?? '', 2 );
			$name = trim( $selector[0] ) === 'layerset' ? DrawingName::normalize( $selector[1] ?? '' ) : null;
			if ( !$file || $file->getNamespace() !== NS_FILE || $file->isExternal() || $file->hasFragment() ||
				$name === null
			) {
				return self::error( $parser, 'layers-fields-invalid-image-target' );
			}
			$drawing = self::imageSurfaceId( $parser, 'File:' . $file->getDBkey(), $name );
			if ( $drawing === null ) {
				return '';
			}
		} else {
			try {
				$named = PageOwnedBinding::parseNamed( $drawing );
				$drawing = $named === null ? self::drawingKey( $drawing ) :
					BoundSlideHooks::named( $parser, $named, null, null )['surfaceId'];
			} catch ( \DomainException | \InvalidArgumentException $e ) {
				$drawing = null;
			}
			if ( $drawing === null ) {
				return self::error( $parser, 'layers-fields-invalid-drawing' );
			}
		}
		$output = $parser->getOutput();
		// Each value is one [ drawing, name, value ] entry in an order-independent set; the viewer builds the map.
		$drawings = [];
		$names = [];
		foreach ( array_keys( $output->getJsConfigVars()[self::CONFIG_VAR] ?? [] ) as $entry ) {
			[ $otherDrawing, $otherName ] = json_decode( (string)$entry, true );
			$drawings[$otherDrawing] = true;
			if ( $otherDrawing === $drawing ) {
				$names[$otherName] = true;
			}
		}
		$cargo = CargoHooks::markInputs( $output );
		$entries = [];
		foreach ( $args as $arg ) {
			$pair = explode( '=', $arg, 2 );
			$name = trim( $pair[0] );
			if ( count( $pair ) !== 2 || !preg_match( self::NAME, $name ) ) {
				return self::error( $parser, 'layers-fields-invalid-field' );
			}
			// With Cargo unloaded MediaWiki leaves the entire query in the argument.
			// Keep the token as a conflict witness if another call supplies the same field.
			$text = !$cargo && preg_match( '/\{\{\s*#cargo(?:_query|查询)\s*:/iu', $pair[1] )
				? '{{' . $name . '}}'
				: Sanitizer::stripAllTags( $parser->recursiveTagParseFully( trim( $pair[1] ) ) );
			$entries[] = json_encode( [ $drawing, $name, mb_substr( trim( $text ), 0, self::MAX_VALUE_LENGTH ) ],
				JSON_UNESCAPED_UNICODE );
			$names[$name] = true;
		}
		if ( count( $names ) > self::MAX_FIELDS ||
			( !isset( $drawings[$drawing] ) && count( $drawings ) >= self::MAX_DRAWINGS )
		) {
			return self::error( $parser, 'layers-fields-too-many' );
		}
		foreach ( self::selectEntries( $entries, $allowed ) as $entry ) {
			$output->appendJsConfigVar( self::CONFIG_VAR, $entry );
		}
		return '';
	}

	/** Use the same file and name selection as an embed, within the parsed owner's saved image sets. */
	private static function imageSurfaceId( Parser $parser, string $fileTitle, string $name ): ?string {
		$parser->getOutput()->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$revision = PageFormsPreview::revision( $parser );
		if ( !$revision || !$revision->getPage()->isSamePageAs( $parser->getTitle() ) ||
			$revision->isDeleted( RevisionRecord::DELETED_TEXT )
		) {
			return null;
		}
		try {
			$surfaces = BoundSlideHooks::pageDrawings( $parser );
		} catch ( \DomainException $e ) {
			return null;
		}
		$selected = PageOwnedBinding::fileSetName( $surfaces, $fileTitle, $name );
		$id = PageOwnedBinding::resolveNamed( [ 'pageId' => $revision->getPageId(), 'name' => $selected ],
			$surfaces, 'file', $fileTitle );
		return $id !== null && ( array_column( $surfaces, 'kind', 'id' )[$id] ?? null ) === 'image' ? $id : null;
	}

	/** ParserOutput from a current revision can later be served as historical. */
	public static function filterHistoricalOutput( OutputPage $out, int $latest ): void {
		$fields = $out->getJsConfigVars()[self::CONFIG_VAR] ?? [];
		$id = (int)$out->getRevisionId();
		if ( !$fields || !$id || $id === $latest ) {
			return;
		}
		// Clear first, including for pre-upgrade cached output or an unreadable revision.
		$out->addJsConfigVars( self::CONFIG_VAR, [] );
		$title = $out->getTitle();
		$services = MediaWikiServices::getInstance();
		$revision = $services->getRevisionLookup()->getRevisionById( $id );
		if ( !$revision || !$revision->getPage()->isSamePageAs( $title ) ||
			!$out->getAuthority()->authorizeRead( 'read', $title ) ) {
			return;
		}
		$verified = self::revisionFields( $title, $revision, $out->getAuthority() );
		$out->addJsConfigVars(
			self::CONFIG_VAR,
			array_fill_keys( self::selectEntries( array_keys( $fields ), $verified ), true )
		);
	}

	/**
	 * Reconstruct direct literal declarations from the exact main slot. Walk the
	 * native preprocessor tree so transclusions, parser functions, ignored regions
	 * and declarations generated by another template cannot provide evidence.
	 */
	private static function revisionFields( Title $title, RevisionRecord $revision, ?Authority $reader ): array {
		$content = $revision->getContent( SlotRecord::MAIN,
			$reader ? RevisionRecord::FOR_THIS_USER : RevisionRecord::FOR_PUBLIC, $reader );
		if ( !$content instanceof WikitextContent ) {
			return [];
		}
		$proof = MediaWikiServices::getInstance()->getParserFactory()->create();
		$proof->startExternalParse( $title, ParserOptions::newFromAnon(), Parser::OT_HTML, true, $revision->getId() );
		$frame = $proof->getPreprocessor()->newFrame();
		$calls = $proof->preprocessToDom( $content->getText() )->getChildrenOfType( 'template' );
		for ( $i = 0; $i < $calls->getLength(); $i++ ) {
			$call = $calls->item( $i );
			$target = self::literal( $frame, $call->getChildrenOfType( 'title' )->item( 0 ) );
			if ( $target === null || !preg_match( '/^\s*#layers_fields\s*:(.*)$/isD', $target, $match ) ) {
				continue;
			}
			$parts = $call->getChildrenOfType( 'part' );
			$pairs = [];
			$firstField = 0;
			if ( str_starts_with( trim( $match[1] ), self::FILE_SELECTOR ) ) {
				if ( $parts->getLength() === 0 ) {
					continue;
				}
				$selector = $parts->item( 0 )->splitArg();
				$name = self::literal( $frame, $selector['name'] );
				$value = self::literal( $frame, $selector['value'] );
				if ( $name === null || trim( $name ) !== 'layerset' || $value === null ) {
					continue;
				}
				$pairs[] = 'layerset=' . $value;
				$firstField = 1;
			}
			for ( $j = $firstField; $j < $parts->getLength(); $j++ ) {
				$part = $parts->item( $j )->splitArg();
				$name = self::literal( $frame, $part['name'] );
				$value = self::literal( $frame, $part['value'] );
				if ( $name === null || $value === null || !preg_match( self::NAME, trim( $name ) ) ) {
					continue;
				}
				// Plain text, emphasis and simple links have stable display text. Other
				// link/extension syntax may depend on files, messages or live data.
				$value = preg_replace( '/\[\[[^:\[\]|<>{}#]+\|([^\[\]|<>{}]+)\]\]/u', '$1', $value );
				$value = preg_replace( '/\[\[([^:\[\]|<>{}#_]+)\]\]/u', '$1', $value );
				$value = preg_replace( '~</?(?:b|strong|em|i)>~i', '', $value );
				if ( preg_match( '~\[\[|\[(?:[a-z][a-z0-9+.-]*:|//)|<[a-z!/?]|\{\{|\}\}|-\{|__[A-Z][A-Z_]*__|\x7f~i',
					$value ) ) {
					continue;
				}
				$pairs[] = $name . '=' . $value;
			}
			if ( $pairs ) {
				self::writeFields( $proof, $match[1], $pairs, null );
			}
		}
		$verified = [];
		foreach ( array_keys( $proof->getOutput()->getJsConfigVars()[self::CONFIG_VAR] ?? [] ) as $entry ) {
			[ $drawing, $name, $value ] = json_decode( $entry, true );
			$verified[$drawing][$name][$value] = true;
		}
		return $verified;
	}

	/** Keep the viewer's conflicting-declarations behaviour even when one value is unverified. */
	private static function selectEntries( array $entries, ?array $verified ): array {
		if ( $verified === null ) {
			return $entries;
		}
		$selected = [];
		foreach ( $entries as $entry ) {
			[ $drawing, $name, $value ] = json_decode( $entry, true );
			$values = $verified[$drawing][$name] ?? [];
			if ( isset( $values[$value] ) ) {
				$selected[] = $entry;
			} elseif ( $values ) {
				// Another declaration for this field is literal. Express the conflict
				// using the saved token, without sending the unverified value.
				$selected[] = json_encode( [ $drawing, $name, '{{' . $name . '}}' ], JSON_UNESCAPED_UNICODE );
			}
		}
		return $selected;
	}

	private static function literal( PPFrame $frame, PPNode $node ): ?string {
		$text = '';
		for ( $child = $node->getFirstChild(); $child; $child = $child->getNextSibling() ) {
			if ( $child->getName() !== '#text' ) {
				return null;
			}
			$text .= $frame->expand( $child );
		}
		return $text;
	}

	/**
	 * @param string $drawing A page-owned drawing ID, a File: name for the shared sets shown of that file, or a
	 *  Slide: name
	 * @return string|null The key the viewers look up: the ID, File:<DB key> or Slide:<name>
	 */
	private static function drawingKey( string $drawing ): ?string {
		if ( preg_match( '/^[A-Za-z0-9_-]{1,64}$/D', $drawing ) ) {
			return $drawing;
		}
		if ( str_starts_with( $drawing, LayersConstants::SLIDE_PREFIX ) ) {
			$slide = trim( substr( $drawing, strlen( LayersConstants::SLIDE_PREFIX ) ) );
			return ( new SlideNameValidator() )->isValid( $slide ) ?
				LayersConstants::SLIDE_PREFIX . $slide : null;
		}
		$title = Title::newFromText( $drawing );
		return $title && $title->getNamespace() === NS_FILE && !$title->hasFragment() ?
			'File:' . $title->getDBkey() : null;
	}

	/**
	 * @param Parser $parser
	 * @param string $key
	 * @return array
	 */
	private static function error( Parser $parser, string $key ): array {
		return [ Html::element( 'strong', [ 'class' => 'error' ], $parser->msg( $key )->text() ),
			'noparse' => true, 'isHTML' => true ];
	}
}
