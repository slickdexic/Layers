<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Revision\DirectEmbeddingRewriter;
use MediaWiki\MediaWikiServices;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\DomSourceRange;
use Wikimedia\Parsoid\Core\MediaStructure;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Parsoid\NodeData\TemplateInfo;
use Wikimedia\Rdbms\IDBAccessObject;

/** Locate native gallery captions within independently admitted, exact authored rows. */
final class GalleryCaptionSource {

	public static function range( GalleryOccurrence $gallery, string $main, array $native, int $index,
		string $target
	): ?DomSourceRange {
		$list = $gallery->box->parentNode;
		if ( !$list instanceof Element || WTUtils::fromTemplatedContent( $list ) ||
			DOMUtils::hasTypeOf( $list, 'mw:Transclusion' ) || WTUtils::isLiteralHTMLNode( $list ) ) {
			return null;
		}
		$outer = DOMDataUtils::getDataParsoidIfExists( $list )?->dsr;
		if ( !self::hasRootRange( $outer, $main ) || !is_int( $outer->openWidth ) || $outer->openWidth <= 0 ||
			!is_int( $outer->closeWidth ) || $outer->closeWidth <= 0 ) {
			return null;
		}
		$row = self::rowWithinBody( $gallery, $main, $outer->innerStart(), $outer->innerEnd() );
		return $row === null ? null : self::lineCaptionRange( $row, $native, $index, $target );
	}

	/**
	 * Admit a whole literal gallery template with native source witnesses for every row.
	 * Its root invocation must be a complete, literal target with independently checked parameters.
	 * The opaque extension body is proved by native row source pointers, never rendered row order.
	 * @return array|null
	 */
	public static function templateProof( GalleryOccurrence $gallery, Element $container, string $ownerMain ): ?array {
		$list = $gallery->box->parentNode;
		if ( !$list instanceof Element || WTUtils::isLiteralHTMLNode( $list ) ||
			!DOMUtils::hasTypeOf( $list, 'mw:Transclusion' ) ) {
			return null;
		}
		$parts = DOMDataUtils::getDataMwIfExists( $list )?->parts ?? [];
		$info = count( $parts ) === 1 ? reset( $parts ) : null;
		$invocation = NativeTemplateMediaOccurrence::fromNative( $container, $ownerMain, false );
		if ( !$info instanceof TemplateInfo || $info->func !== null ||
			!$invocation || !is_string( $info->targetWt ) ||
			strlen( $invocation->source ) > 8192 ||
			preg_match( '/[{}\[\]|<>#\p{Cc}]/u', $info->targetWt ) !== 0 ||
			preg_match( '/\p{Cc}/u', $invocation->source ) !== 0 ) {
			return null;
		}
		$params = self::parameterWitnesses( $info );
		if ( $params === null || ( $params === [] &&
			trim( substr( $invocation->source, 2, -2 ) ) !== trim( $info->targetWt ) ) ) {
			return null;
		}
		$invocationRange = null;
		if ( in_array( true, array_column( $params, 'dynamic' ), true ) ) {
			// Native argument offsets are discarded by encapsulation. Reconstruct them only
			// inside the actual root invocation range of this native transclusion.
			$invocationRange = DOMDataUtils::getDataParsoidIfExists( $list )?->dsr;
			if ( !self::hasRootRange( $invocationRange, $ownerMain ) ||
				$invocationRange->substr() !== $invocation->source ) {
				return null;
			}
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle(
			$invocation->template, 0, IDBAccessObject::READ_LATEST );
		if ( !$revision || ( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ||
			( $invocation->revisionId !== null && $invocation->revisionId !== $revision->getId() ) ) {
			return null;
		}
		$content = $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		if ( !$content instanceof WikitextContent || strlen( $content->getText() ) > 65536 ) {
			return null;
		}
		$source = $content->getText();
		$pattern = '/\A\s*(<gallery\b(?:[^<>"\']|"[^"]*"|\'[^\']*\')*>)(.*?)<\/gallery>\s*\z/isD';
		if ( !preg_match( $pattern, $source, $parts, PREG_OFFSET_CAPTURE ) ||
			strpbrk( $parts[1][0], '{}' ) !== false || preg_match( '/<\/?gallery\b/i', $parts[2][0] ) ) {
			return null;
		}
		$bodyStart = $parts[2][1];
		$bodyEnd = $bodyStart + strlen( $parts[2][0] );
		$rows = new \WeakMap();
		$last = $bodyStart;
		foreach ( $invocation->hosts as $host ) {
			$card = GalleryOccurrence::fromMedia( $host );
			$row = $card ? self::rowWithinBody( $card, $source, $bodyStart, $bodyEnd ) : null;
			if ( !$row || $card->box->parentNode !== $list || isset( $rows[$card->box] ) || $row->start < $last ) {
				return null;
			}
			$rows[$card->box] = $row;
			$last = $row->end;
		}
		if ( !isset( $rows[$gallery->box] ) ) {
			return null;
		}
		return [ 'title' => $invocation->template, 'pageId' => $revision->getPageId(),
			'revisionId' => $revision->getId(), 'invocation' => $invocation->source,
			'target' => trim( $info->targetWt ), 'params' => $params, 'rows' => $rows,
			'invocationRange' => $invocationRange ];
	}

	/** Native raw parameter metadata is a witness; the actual invocation is still parsed independently. */
	private static function parameterWitnesses( TemplateInfo $info ): ?array {
		if ( count( $info->paramInfos ) > 32 ) {
			return null;
		}
		$params = $seen = [];
		foreach ( $info->paramInfos as $param ) {
			if ( isset( $seen[$param->k] ) || $param->keyWt !== null ||
				!preg_match( '/\A[\p{L}\p{N}_][\p{L}\p{N} _-]{0,63}\z/uD', $param->k ) ||
				!is_string( $param->valueWt ) ) {
				return null;
			}
			$dynamic = !self::literalArgumentValue( $param->valueWt );
			$value = trim( $param->valueWt );
			if ( $dynamic && ( !str_starts_with( $value, '{{' ) || str_starts_with( $value, '{{{' ) ||
				!str_ends_with( $value, '}}' ) || preg_match( '/[<>\[\]\p{Cc}]/u', $value ) !== 0 ) ) {
				return null;
			}
			$seen[$param->k] = true;
			$params[] = [ 'key' => $param->k, 'named' => $param->named, 'value' => $param->valueWt,
				'dynamic' => $dynamic ];
		}
		return $params;
	}

	/** Only literal Unicode text may be inserted into the independently verified gallery argument frame. */
	public static function literalArgumentValue( string $value ): bool {
		return (bool)preg_match( '/\A[\p{L}\p{M}\p{N}\p{Zs}.,:;!?_+%°×\/()-]*\z/uD', $value );
	}

	public static function templateRange( GalleryOccurrence $gallery, array $proof, array $native,
		int $index, string $target
	): ?DomSourceRange {
		$row = $proof['rows'][$gallery->box] ?? null;
		if ( $proof['params'] !== [] ) {
			foreach ( $native as $position => $option ) {
				// A caption parameter must not infer a hidden, potentially different media option.
				if ( $position !== $index && ( !is_string( $option['ak'] ?? null ) ||
					strpbrk( $option['ak'], '{}' ) !== false ) ) {
					return null;
				}
			}
		}
		return $row === null ? null : self::lineCaptionRange( $row, $native, $index, $target );
	}

	/** Prove the otherwise implicit direct row against the complete native option list. */
	public static function permitsHint( GalleryOccurrence $gallery, string $main, array $native,
		string $filename
	): bool {
		$list = $gallery->box->parentNode;
		$outer = $list instanceof Element ? DOMDataUtils::getDataParsoidIfExists( $list )?->dsr : null;
		if ( !self::hasRootRange( $outer, $main ) || !is_int( $outer->openWidth ) || $outer->openWidth <= 0 ||
			!is_int( $outer->closeWidth ) || $outer->closeWidth <= 0 ) {
			return false;
		}
		$row = self::rowWithinBody( $gallery, $main, $outer->innerStart(), $outer->innerEnd() );
		$options = $row === null ? null : self::lineOptions( $row, $native, 'File:' . $filename );
		return $options !== null && self::legacySelectionIsImplicit( $options );
	}

	/**
	 * Verify every row of an isolated literal template gallery. Integrated Parsoid can retain
	 * source ranges relative to the copied gallery, while native expansion retains the full
	 * template source. Both ranges must point to the exact saved gallery bytes.
	 *
	 * @return \SplObjectStorage<Element,bool>|null Whether the legacy occurrence is otherwise implicit
	 */
	public static function hintTemplateRows( Element $list, string $source, int $galleryStart,
		string $gallery, int $openLength, int $bodyLength
	): ?\SplObjectStorage {
		$rows = new \SplObjectStorage();
		$start = $galleryStart + $openLength;
		$end = $start + $bodyLength;
		$last = $start;
		foreach ( DOMUtils::childNodes( $list ) as $box ) {
			if ( $box instanceof Text && trim( $box->data ) === '' ) {
				continue;
			}
			if ( !$box instanceof Element || !DOMUtils::hasClass( $box, 'gallerybox' ) ||
				count( $rows ) >= 100 ) {
				return null;
			}
			$hosts = DOMCompat::querySelectorAll( $box, '.thumb > [typeof]' );
			$hosts = is_array( $hosts ) ? $hosts : iterator_to_array( $hosts, false );
			$container = count( $hosts ) === 1 ? $hosts[0] : null;
			$card = $container instanceof Element ? GalleryOccurrence::fromMedia( $container ) : null;
			$media = $container instanceof Element ? MediaStructure::parse( $container ) : null;
			$resource = $media?->getResource();
			$title = $resource === null ? null : MediaSourceLookup::title( $resource );
			$native = $container instanceof Element ?
				DOMDataUtils::getDataParsoidIfExists( $container )?->optList : null;
			if ( !$card || $card->box !== $box || !$title || !is_array( $native ) ) {
				return null;
			}
			$row = self::rowWithinBody( $card, $source, $start, $end );
			$offset = 0;
			if ( $row === null ) {
				$row = self::rowWithinBody( $card, $gallery, $openLength, $openLength + $bodyLength );
				$offset = $galleryStart;
			}
			if ( !$row || $row->start + $offset < $last ||
				trim( substr( $source, $last, $row->start + $offset - $last ) ) !== '' ) {
				return null;
			}
			$options = self::lineOptions( $row, $native, 'File:' . $title->getDBkey() );
			if ( $options === null ) {
				return null;
			}
			$rows[$box] = self::legacySelectionIsImplicit( $options );
			$last = $row->end + $offset;
		}
		return count( $rows ) > 0 && trim( substr( $source, $last, $end - $last ) ) === '' ? $rows : null;
	}

	/** The legacy gallery hook consumes its raw option string, including nested delimiters. */
	private static function legacySelectionIsImplicit( array $options ): bool {
		$raw = implode( '|', array_column( $options, 'raw' ) );
		return !preg_match( '/(?:^|\|)\s*layerset\s*=\s*([^|\n]+)/i', $raw );
	}

	private static function rowWithinBody( GalleryOccurrence $gallery, string $source, int $start, int $end
	): ?DomSourceRange {
		$row = DOMDataUtils::getDataParsoidIfExists( $gallery->box )?->dsr;
		if ( $end < $start || !self::hasRootRange( $row, $source ) ||
			$row->start < $start || $row->end > $end ||
			( $row->start !== $start && $source[$row->start - 1] !== "\n" ) ||
			( $row->end !== $end && $source[$row->end] !== "\n" ) ) {
			return null;
		}
		return $row;
	}

	private static function lineCaptionRange( DomSourceRange $row, array $native, int $index,
		string $target
	): ?DomSourceRange {
		$parts = self::lineOptions( $row, $native, $target );
		if ( !isset( $parts[$index] ) ) {
			return null;
		}
		$part = $parts[$index];
		$start = $row->start + $part['start'] - 2;
		return new DomSourceRange( $start, $start + strlen( $part['raw'] ), null, null, source: $row->source );
	}

	private static function lineOptions( DomSourceRange $row, array $native, string $target ): ?array {
		$line = $row->substr();
		if ( strpbrk( $line, "\r\n" ) !== false || !array_is_list( $native ) ) {
			return null;
		}
		// Core uses a synthetic native file wrapper for each line. Its exact source range
		// is on the gallery card. The wrapper adds a width option after all authored options.
		$tags = MediaWikiServices::getInstance()->getParserFactory()->getMainInstance()->getTags();
		try {
			$parts = ( new DirectEmbeddingRewriter( $tags ) )->fileOptionRanges( '[[' . $line . ']]' );
		} catch ( \InvalidArgumentException $error ) {
			return null;
		}
		$actual = $native;
		$dimensions = array_pop( $actual );
		if ( count( $actual ) !== count( $parts ) ||
			array_column( $parts, 'raw' ) !== array_column( $actual, 'ak' ) ||
			( $dimensions['ck'] ?? null ) !== 'width' || !is_string( $dimensions['ak'] ?? null ) ||
			!preg_match( '/\A[0-9]+x[0-9]+px\z/D', $dimensions['ak'] ) ) {
			return null;
		}
		// Two artificial opening brackets preceded the scanner's offsets, not the actual row.
		$head = $parts === [] ? $line : substr( $line, 0, $parts[0]['start'] - 3 );
		$title = Title::newFromText( $head, NS_FILE );
		return $title && $title->inNamespace( NS_FILE ) && !$title->isExternal() && !$title->hasFragment() &&
			'File:' . $title->getDBkey() === $target ? $parts : null;
	}

	private static function hasRootRange( ?DomSourceRange $range, string $main ): bool {
		return $range !== null && $range->source !== null && $range->source->getSrcText() === $main &&
			is_int( $range->start ) && is_int( $range->end ) && $range->start >= 0 &&
			$range->end > $range->start && $range->end <= strlen( $main );
	}
}
