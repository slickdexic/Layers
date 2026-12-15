<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Fields;

use MediaWiki\Logger\LoggerFactory;

/** Version-one page field runs. Never replace editable source data with a reader's rendering. */
final class PageFieldText {
	public static function isField( array $run ): bool {
		return ( $run['text'] ?? null ) === "\u{FFFC}" && is_string( $run['fieldRef'] ?? null ) &&
			preg_match( '/\Av1:[a-f0-9]{64}\z/', $run['fieldRef'] ) === 1;
	}

	/**
	 * Inline bindings and full-size viewer pages both contain a surface.
	 * Load one catalogue per response only if a field is actually present.
	 *
	 * @param array $entries Already admitted for one owner, revision and authority
	 * @param callable $discover Returns the reader's PageFieldCatalog or null
	 * @return array
	 */
	public static function forViewer( array $entries, callable $discover ): array {
		$loaded = false;
		$catalog = null;
		foreach ( $entries as $key => $entry ) {
			foreach ( $entry['surface']['layers'] ?? [] as $index => $layer ) {
				if ( !is_array( $layer['richText'] ?? null ) || !array_column( $layer['richText'], 'fieldRef' ) ) {
					continue;
				}
				if ( !$loaded ) {
					$loaded = true;
					try {
						$catalog = $discover();
					} catch ( \Throwable $e ) {
						LoggerFactory::getInstance( 'Layers' )->warning( 'Viewer fields unavailable.',
							[ 'type' => get_class( $e ) ] );
					}
				}
				foreach ( $layer['richText'] as $i => $run ) {
					if ( !is_array( $run ) || !array_key_exists( 'fieldRef', $run ) ) {
						continue;
					}
					$result = $catalog && self::isField( $run ) ? $catalog->resolve( $run['fieldRef'] ) : null;
					unset( $layer['richText'][$i]['fieldRef'] );
					$layer['richText'][$i]['text'] = $result['value'] ?? '—';
				}
				if ( $layer['type'] === 'text' ) {
					$layer['pageFieldText'] = true;
				}
				$layer['text'] = implode( '', array_column( $layer['richText'], 'text' ) );
				$entries[$key]['surface']['layers'][$index] = $layer;
			}
		}
		return $entries;
	}
}
