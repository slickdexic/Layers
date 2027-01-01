<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\MediaStructure;
use Wikimedia\Parsoid\DOM\DocumentFragment;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Parsoid\Html2Wt\WTSUtils;
use Wikimedia\Parsoid\NodeData\TemplateInfo;

/** Preserve literal Layers options on the same media when the native editor changes it. */
final class MediaEditOptions {

	private const MAX_OPTIONS = 32;
	private const MAX_OPTION_BYTES = 1100;

	public static function remember( MediaStructure $media, ?GalleryOccurrence $gallery, array $native,
		?string $readerHref
	): void {
		$options = self::authored( $native, $gallery !== null );
		if ( !$options ) {
			return;
		}
		$resource = self::resource( $media );
		if ( $resource === null ) {
			return;
		}
		// VisualEditor copies data-mw even when it rebuilds media and gallery card nodes.
		$parts = array_map( static fn ( string $option ): array => explode( '=', $option, 2 ), $options );
		$carrier = [ $resource, $parts, self::state( $media, $gallery ) ];
		$nativeHref = $media->getMediaUrl();
		if ( $nativeHref !== null && $readerHref !== null && $nativeHref !== $readerHref ) {
			$carrier[] = [ $nativeHref, $readerHref ];
		}
		DOMDataUtils::getDataMw( $media->containerElt )->layersMediaOptions = $carrier;
	}

	/** Return whether the edit prepared its own caption or discarded options for replaced media. */
	public static function prepare( MediaStructure $media, ?GalleryOccurrence $gallery ): bool {
		$container = $media->containerElt;
		$mw = DOMDataUtils::getDataMwIfExists( $container );
		$carrier = $mw?->layersMediaOptions ?? null;
		if ( !is_array( $carrier ) || !array_is_list( $carrier ) || count( $carrier ) > 4 ||
			!is_string( $carrier[0] ?? null ) || !is_string( $carrier[2] ?? null ) ) {
			return false;
		}
		$options = self::decodeOptions( $carrier[1] ?? null, $gallery !== null );
		if ( !$options ) {
			return false;
		}
		$resource = self::resource( $media );
		$sameFile = $resource === $carrier[0];
		if ( !$sameFile ) {
			// An image replacement must not inherit the previous file's options.
			self::removeNativeOptions( $container, $gallery !== null );
			return true;
		}
		$native = DOMDataUtils::getDataParsoidIfExists( $container )?->optList ?? [];
		$rootDefault = count( $options ) === 1 && StandaloneDefaultSelection::expanded( $options[0] ) !== null;
		if ( !$rootDefault && is_array( $native ) && $options === self::authored( $native, $gallery !== null ) &&
			$carrier[2] === self::state( $media, $gallery ) ) {
			// Let selective serialization reuse the original source for an untouched occurrence.
			return false;
		}

		$caption = self::caption( $media, $gallery );
		if ( $caption === null ) {
			$caption = $mw->caption = $container->ownerDocument->createDocumentFragment();
		}
		self::removeNativeOptions( $container, $gallery !== null );
		// Native media and Gallery share this caption serializer. Only a server-created
		// placeholder carries the validated option tokens. The caption still uses native escaping.
		$placeholder = $container->ownerDocument->createElement( 'span' );
		$placeholder->setAttribute( 'typeof', 'mw:Placeholder' );
		$hasCaption = MediaCaption::hasContent( $caption, $gallery !== null );
		if ( $rootDefault ) {
			// Keep the proved default directive terminal, including after a caption or size edit.
			DOMDataUtils::getDataParsoid( $placeholder )->src = ( $hasCaption ? '|' : '' ) . $options[0];
			$caption->appendChild( $placeholder );
		} else {
			DOMDataUtils::getDataParsoid( $placeholder )->src = implode( '|', $options ) . ( $hasCaption ? '|' : '' );
			$caption->insertBefore( $placeholder, $caption->firstChild );
		}
		return true;
	}

	/** @return list<string> */
	private static function authored( array $native, bool $gallery ): array {
		$options = [];
		foreach ( $native as $option ) {
			if ( self::isLayersOption( $option, $gallery ) ) {
				$options[] = $option['ak'];
			}
		}
		return self::validOptions( $options, $gallery ) ? $options : [];
	}

	/** @return list<string> */
	private static function decodeOptions( mixed $parts, bool $gallery ): array {
		if ( !is_array( $parts ) || !array_is_list( $parts ) || count( $parts ) > self::MAX_OPTIONS ) {
			return [];
		}
		$options = [];
		foreach ( $parts as $option ) {
			if ( !is_array( $option ) || !array_is_list( $option ) || count( $option ) > 2 ||
				!is_string( $option[0] ?? null ) || ( count( $option ) === 2 && !is_string( $option[1] ) ) ) {
				return [];
			}
			$options[] = implode( '=', $option );
		}
		return self::validOptions( $options, $gallery ) ? $options : [];
	}

	public static function linkChanges( MediaStructure $media, array $fallback ): array {
		$carrier = DOMDataUtils::getDataMwIfExists( $media->containerElt )?->layersMediaOptions ?? null;
		$link = is_array( $carrier ) ? ( $carrier[3] ?? null ) : null;
		if ( !is_array( $link ) || !array_is_list( $link ) || count( $link ) !== 2 ||
			!is_string( $link[0] ) || !is_string( $link[1] ) || !is_string( $carrier[0] ?? null ) ) {
			return $fallback;
		}
		$resource = self::resource( $media );
		if ( $resource !== null ) {
			// The normal restoration only acts when the reader link survived verbatim.
			$fallback['href'] = [ $resource === $carrier[0] ? $link[0] : $media->getResource(), $link[1] ];
		}
		return $fallback;
	}

	private static function validOptions( array $options, bool $gallery ): bool {
		if ( !$options || !array_is_list( $options ) || count( $options ) > self::MAX_OPTIONS ) {
			return false;
		}
		if ( !$gallery && count( $options ) === 1 && StandaloneDefaultSelection::expanded( $options[0] ) !== null ) {
			// One balanced, literal parameter fallback can be kept in its native terminal position.
			return true;
		}
		foreach ( $options as $option ) {
			// Raw placeholders must never introduce wiki delimiters, tag syntax or a gallery line break.
			if ( !is_string( $option ) || strlen( $option ) > self::MAX_OPTION_BYTES ||
				preg_match( '/[\p{Cc}\p{Zl}\p{Zp}|\[\]{}<>]/u', $option ) !== 0 ||
				MediaOptions::extensionOption( $option, $gallery ) === null ) {
				return false;
			}
		}
		return true;
	}

	private static function isLayersOption( mixed $option, bool $gallery ): bool {
		return is_array( $option ) && in_array( $option['ck'] ?? null, [ 'caption', 'bogus' ], true ) &&
			is_string( $option['ak'] ?? null ) && MediaOptions::extensionOption( $option['ak'], $gallery ) !== null;
	}

	private static function removeNativeOptions( Element $container, bool $gallery ): void {
		$data = DOMDataUtils::getDataParsoidIfExists( $container );
		if ( is_array( $data->optList ?? null ) ) {
			$data->optList = array_values( array_filter( $data->optList,
				static fn ( mixed $option ): bool => !self::isLayersOption( $option, $gallery ) ) );
		}
	}

	private static function resource( MediaStructure $media ): ?string {
		$container = $media->containerElt;
		$resource = $media->getResource();
		if ( $resource === null || DOMUtils::hasTypeOf( $container, 'mw:ExpandedAttrs' ) ||
			WTUtils::fromTemplatedContent( $container ) ) {
			return null;
		}
		$title = MediaSourceLookup::title( $resource );
		if ( $title === null ) {
			return null;
		}
		if ( DOMUtils::nodeName( $media->mediaElt ) === 'img' ) {
			return $title->getPrefixedDBkey();
		}
		// A failed PDF transform uses a native error span in place of the image.
		$errors = DOMDataUtils::getDataMwIfExists( $container )?->errors;
		return str_ends_with( strtolower( $title->getDBkey() ), '.pdf' ) && $media->isRedLink() &&
			!WTUtils::isLiteralHTMLNode( $container ) && DOMUtils::hasTypeOf( $container, 'mw:Error' ) &&
			DOMUtils::hasClass( $media->mediaElt, 'mw-file-element' ) &&
			DOMUtils::hasClass( $media->mediaElt, 'mw-broken-media' ) &&
			is_array( $errors ) && count( $errors ) === 1 && ( $errors[0]->key ?? null ) === 'apierror-unknownerror' ?
			$title->getPrefixedDBkey() : null;
	}

	private static function caption( MediaStructure $media, ?GalleryOccurrence $gallery
	): Element|DocumentFragment|null {
		$caption = $gallery?->caption ?? $media->captionElt ??
			DOMDataUtils::getDataMwIfExists( $media->containerElt )?->caption ?? null;
		return $caption instanceof Element || $caption instanceof DocumentFragment ? $caption : null;
	}

	private static function state( MediaStructure $media, ?GalleryOccurrence $gallery ): string {
		$container = $media->containerElt;
		$caption = self::caption( $media, $gallery );
		$image = $media->mediaElt;
		$mw = DOMDataUtils::getDataMwIfExists( $container );
		$state = [
			DOMUtils::matchTypeOf( $container, '#^mw:File(?:/|$)#' ),
			$container->getAttribute( 'class' ),
			$media->getMediaUrl(),
			$mw ? ( WTSUtils::getAttrFromDataMw( $mw, 'link', true )->value['txt'] ?? null ) : null,
			$mw ? ( WTSUtils::getAttrFromDataMw( $mw, 'page', true )->value['txt'] ?? null ) : null,
			$image->getAttribute( 'width' ),
			$image->getAttribute( 'height' ),
			$image->getAttribute( 'alt' ),
			$image->getAttribute( 'lang' ),
			$caption ? MediaCaption::signature( $caption, $gallery !== null ) : null,
		];
		// Template dialogs edit data-mw without necessarily changing the visible caption.
		// Compare native serialized template parts, excluding transient parser source offsets.
		if ( $caption !== null ) {
			$templateState = self::templateState( $caption );
			if ( $templateState ) {
				$state[] = $templateState;
			}
		}
		return hash( 'sha256', serialize( $state ) );
	}

	private static function templateState( Element|DocumentFragment $caption ): array {
		$transclusions = $caption instanceof Element && DOMUtils::hasTypeOf( $caption, 'mw:Transclusion' ) ?
			[ $caption ] : [];
		foreach ( DOMCompat::querySelectorAll( $caption, '[typeof~="mw:Transclusion"]' ) as $transclusion ) {
			$transclusions[] = $transclusion;
		}
		$state = [];
		foreach ( $transclusions as $transclusion ) {
			$parts = DOMDataUtils::getDataMwIfExists( $transclusion )?->parts ?? [];
			$state[] = array_map( static fn ( $part ) => $part instanceof TemplateInfo ? $part->toJsonArray() : $part,
				$parts );
		}
		return $state;
	}
}
