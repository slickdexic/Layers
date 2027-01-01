<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\MediaWikiServices;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\NodeData\TemplateInfo;
use Wikimedia\Rdbms\IDBAccessObject;

/** Source witness for a root template containing one literal helper followed by one literal gallery. */
final class NativeGeneratedGalleryHint {

	private const MAX_TEMPLATE_BYTES = 65536;
	private const MAX_INVOCATION_BYTES = 4096;

	/** Native template expansion emits a warning in a separate member of the same about group. */
	public static function gallery( Element $root, string $warning ): ?Element {
		if ( self::isGallery( $root ) && DOMUtils::hasTypeOf( $root, 'mw:Transclusion' ) ) {
			return $root;
		}
		if ( !self::textMarker( $root, $warning ) || $root->textContent !== $warning ) {
			return null;
		}
		$next = $root->nextSibling;
		while ( $next instanceof Text && trim( $next->data ) === '' ) {
			$next = $next->nextSibling;
		}
		return $next instanceof Element && $next->getAttribute( 'about' ) === $root->getAttribute( 'about' ) &&
			self::isGallery( $next ) ? $next : null;
	}

	/** A singleton helper can be empty or carry the core's native missing-function warning. */
	public static function textMarker( Element $root, string $warning ): bool {
		if ( !in_array( DOMUtils::nodeName( $root ), [ 'p', 'span' ], true ) ||
			$root->getAttribute( 'typeof' ) !== 'mw:Transclusion' ) {
			return false;
		}
		$text = '';
		foreach ( DOMUtils::childNodes( $root ) as $child ) {
			if ( !$child instanceof Text || strlen( $text ) + strlen( $child->data ) > strlen( $warning ) ) {
				return false;
			}
			$text .= $child->data;
		}
		return $text === '' || $text === $warning;
	}

	private static function isGallery( Element $node ): bool {
		return DOMUtils::nodeName( $node ) === 'ul' && DOMUtils::hasClass( $node, 'gallery' ) &&
			DOMUtils::hasTypeOf( $node, 'mw:Extension/gallery' ) &&
			( DOMDataUtils::getDataMwIfExists( $node )?->name ?? null ) === 'gallery';
	}

	/** Establish an exact parameterless root invocation and the public native template revision. */
	public static function context( TemplateInfo $info, string $invocation ): ?array {
		if ( $info->func !== null || !is_string( $info->href ) || !str_starts_with( $info->href, './' ) ||
			!is_string( $info->targetWt ) || $info->paramInfos !== [] ||
			strlen( $invocation ) > self::MAX_INVOCATION_BYTES ||
			!str_starts_with( $invocation, '{{' ) || !str_ends_with( $invocation, '}}' ) ||
			trim( substr( $invocation, 2, -2 ) ) !== trim( $info->targetWt ) ||
			preg_match( '/[{}\[\]|<>#\p{Cc}]/u', $info->targetWt ) !== 0 ) {
			return null;
		}
		$title = Title::newFromText( rawurldecode( substr( $info->href, 2 ) ) );
		$target = Title::newFromText( $info->targetWt, NS_TEMPLATE );
		if ( !$title || !$target || !$title->inNamespace( NS_TEMPLATE ) || $title->isExternal() ||
			$title->hasFragment() || !$title->equals( $target ) ) {
			return null;
		}
		$resolved = $info->resolvedTitle;
		if ( is_string( $resolved ) ) {
			$resolvedTitle = str_starts_with( $resolved, './' ) ?
				Title::newFromText( rawurldecode( substr( $resolved, 2 ) ) ) : null;
			if ( !$resolvedTitle || !$resolvedTitle->equals( $title ) ) {
				return null;
			}
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle(
			$title, 0, IDBAccessObject::READ_LATEST );
		$content = $revision?->getContent( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC );
		if ( !$content instanceof WikitextContent || strlen( $content->getText() ) > self::MAX_TEMPLATE_BYTES ||
			( $info->resolvedRevId !== null && $info->resolvedRevId !== $revision->getId() ) ) {
			return null;
		}
		$source = $content->getText();
		return [
			'title' => $title, 'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
			'nativeRevisionId' => $info->resolvedRevId, 'sourceBytes' => strlen( $source ), 'source' => $source,
		];
	}

	/** Verify a literal helper-only marker or the complete literal gallery which follows the helper. */
	public static function prove( array $context, ?Element $list, string $visible, string $warning ): ?array {
		$source = $context['source'];
		$helper = '\{\{#layers_hint\s*:[^{}\[\]|<>\p{Cc}\p{Zl}\p{Zp}]+\|[^{}\[\]|<>\p{Cc}\p{Zl}\p{Zp}]+\}\}';
		if ( $list === null ) {
			// The exact authored text may coincide with the core diagnostic without invoking a helper.
			if ( ( $source === $warning && $visible === $warning ) ||
				( trim( $source ) === '' && $visible === '' ) ) {
				return $context + [ 'benign' => true, 'rows' => null, 'helper' => null ];
			}
			if ( preg_match( '/\A[ \t\r\n]*(' . $helper . ')[ \t\r\n]*\z/isuD', $source, $parts ) ) {
				return $context + [ 'benign' => false, 'rows' => null, 'helper' => $parts[1] ];
			}
			return null;
		}
		$gallery = '(<gallery\b(?:[^<>"\']|"[^"]*"|\'[^\']*\')*>)(.*?)<\/gallery>';
		$pattern = '/\A[ \t\r\n]*(' . $helper . ')[ \t\r\n]*(' . $gallery . ')[ \t\r\n]*\z/isuD';
		if ( !preg_match( $pattern, $source, $parts, PREG_OFFSET_CAPTURE ) ||
			strpbrk( $parts[3][0] . $parts[4][0], '{}' ) !== false ||
			preg_match( '/<\/?gallery\b/i', $parts[4][0] ) ) {
			return null;
		}
		$rows = GalleryCaptionSource::hintTemplateRows( $list, $source, $parts[2][1],
			$parts[2][0], strlen( $parts[3][0] ), strlen( $parts[4][0] ) );
		return $rows === null ? null : $context + [
			'benign' => false, 'helper' => $parts[1][0], 'gallery' => $parts[2][0], 'rows' => $rows,
		];
	}
}
