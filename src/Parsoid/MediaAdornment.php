<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\Ext\DOMDataUtils;

/** Keep reader attributes out of editable native media when it round-trips. */
final class MediaAdornment {

	/** @return array<string,string> Native HTML attributes on this element */
	public static function attributes( Element $element ): array {
		$attrs = [];
		foreach ( $element->attributes as $attribute ) {
			$attrs[$attribute->name] = $attribute->value;
		}
		return $attrs;
	}

	/** @return array<string,array{?string,?string}> Previous and decorated values */
	public static function apply( Element $element, array $attributes ): array {
		$previous = self::attributes( $element );
		$changes = [];
		foreach ( array_unique( array_merge( array_keys( $previous ), array_keys( $attributes ) ) ) as $name ) {
			$before = $previous[$name] ?? null;
			$after = $attributes[$name] ?? null;
			if ( $after === $before ) {
				continue;
			}
			$changes[$name] = [ $before, $after ];
			self::write( $element, $name, $after );
		}
		return $changes;
	}

	public static function remember( Element $container, array $image, array $link ): void {
		if ( $image || $link ) {
			DOMDataUtils::getDataParsoid( $container )->layersReader = [ 'image' => $image, 'link' => $link ];
		}
	}

	/** Do not undo attributes that an editor has independently changed. */
	public static function restore( Element $element, array $changes ): void {
		$allowed = '/\A(?:alt|href|class|title|target|rel|data-(?:layers?-[a-z-]+|file-name|page))\z/D';
		foreach ( $changes as $name => $change ) {
			if ( !is_string( $name ) || !preg_match( $allowed, $name ) ||
				!is_array( $change ) || !array_is_list( $change ) || count( $change ) !== 2
			) {
				continue;
			}
			[ $before, $after ] = $change;
			$current = $element->hasAttribute( $name ) ? $element->getAttribute( $name ) : null;
			if ( $current === $after && ( $before === null || is_string( $before ) ) ) {
				self::write( $element, $name, $before );
			}
		}
	}

	private static function write( Element $element, string $name, ?string $value ): void {
		if ( $value === null ) {
			$element->removeAttribute( $name );
		} else {
			$element->setAttribute( $name, $value );
		}
	}
}
