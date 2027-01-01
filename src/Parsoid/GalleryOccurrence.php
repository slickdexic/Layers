<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Node;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;

/** Identify the primary native rendition of one Parsoid gallery row. */
final class GalleryOccurrence {

	private function __construct(
		public readonly Element $box,
		public readonly ?Element $caption
	) {
	}

	public static function fromMedia( Element $container ): ?self {
		$thumb = $container->parentNode;
		$box = $thumb?->parentNode;
		$gallery = $box?->parentNode;
		if ( !self::hasStructure( $thumb, 'div', 'thumb' ) ||
			!self::hasStructure( $box, 'li', 'gallerybox' ) ||
			!self::hasStructure( $gallery, 'ul', 'gallery' ) ||
			!DOMUtils::hasTypeOf( $gallery, 'mw:Extension/gallery' ) ||
			( DOMDataUtils::getDataMwIfExists( $gallery )?->name ?? null ) !== 'gallery'
		) {
			return null;
		}

		// Stock packed modes may put the caption in a wrapper to position it over the thumbnail.
		foreach ( $box->childNodes as $child ) {
			if ( self::hasStructure( $child, 'div', 'gallerytext' ) ) {
				return new self( $box, $child );
			}
			if ( self::hasStructure( $child, 'div', 'gallerytextwrapper' ) ) {
				foreach ( $child->childNodes as $caption ) {
					if ( self::hasStructure( $caption, 'div', 'gallerytext' ) ) {
						return new self( $box, $caption );
					}
				}
			}
		}
		return new self( $box, null );
	}

	private static function hasStructure( ?Node $node, string $name, string $class ): bool {
		return $node instanceof Element && DOMUtils::nodeName( $node ) === $name &&
			DOMUtils::hasClass( $node, $class );
	}
}
