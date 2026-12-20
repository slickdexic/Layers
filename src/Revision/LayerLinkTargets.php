<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

/** One destination list for the article, native tracking, search and publication checks. */
final class LayerLinkTargets {
	/**
	 * Include invalid values so the legacy guard and refusal message can identify them.
	 * @param array $layer
	 * @return \Generator
	 */
	public static function rawPhrases( array $layer ): \Generator {
		if ( is_array( $layer['richText'] ?? null ) ) {
			foreach ( $layer['richText'] as $run ) {
				$style = (array)( ( (array)$run )['style'] ?? [] );
				if ( array_key_exists( 'link', $style ) ) {
					yield $style['link'];
				}
			}
		}
	}

	/**
	 * A phrase can span several formatting runs. Preserve numeric page names as strings.
	 * @param array $layer
	 * @return string[]
	 */
	public static function phrases( array $layer ): array {
		$links = [];
		if ( ( $layer['type'] ?? null ) === 'textbox' ) {
			foreach ( self::rawPhrases( $layer ) as $target ) {
				if ( is_string( $target ) && $target !== '' ) {
					$links[$target] = $target;
				}
			}
		}
		return array_values( $links );
	}

	/**
	 * @param array $layer
	 * @return string[]
	 */
	public static function all( array $layer ): array {
		$links = self::phrases( $layer );
		if ( is_string( $layer['link'] ?? null ) && $layer['link'] !== '' ) {
			array_unshift( $links, $layer['link'] );
		}
		return $links;
	}
}
