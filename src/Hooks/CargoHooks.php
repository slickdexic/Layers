<?php

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Extension\Layers\Cargo\CargoLayersGalleryFormat;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Registration\ExtensionRegistry;

/**
 * Hook handlers for Cargo integration.
 *
 * Registers an enhanced gallery format that pre-registers per-image layer
 * set hints before Cargo's standard gallery renderer fires.
 */
class CargoHooks {
	private const INPUT_STATE = 'layers-cargo-input-state';

	/** Record availability, never the input or a connection to Cargo. */
	public static function markInputs( ParserOutput $output ): bool {
		$loaded = ExtensionRegistry::getInstance()->isLoaded( 'Cargo' );
		$output->setExtensionData( self::INPUT_STATE, $loaded ? 'enabled' : 'disabled' );
		return $loaded;
	}

	/** RejectParserCacheValue returns false to request one fresh parse. */
	public static function acceptCachedInputs( ParserOutput $output ): bool {
		$state = $output->getExtensionData( self::INPUT_STATE );
		if ( $state === null ) {
			// Earlier Layers builds did not record which parser expanded these fields.
			return empty( $output->getJsConfigVars()[DrawingFields::CONFIG_VAR] );
		}
		return $state === ( ExtensionRegistry::getInstance()->isLoaded( 'Cargo' ) ? 'enabled' : 'disabled' );
	}

	/**
	 * CargoSetFormatClasses hook.
	 *
	 * Replaces Cargo's built-in 'gallery' format class with
	 * CargoLayersGalleryFormat. The replacement class is a transparent
	 * subclass that pre-registers layer set hints from any 'layerset' field
	 * in the query result before delegating to the standard gallery renderer.
	 *
	 * Only registered when CargoGalleryFormat is available (i.e. Cargo is
	 * installed), so this is a no-op on wikis without Cargo.
	 *
	 * @param array &$formatClasses Map of format name => class name
	 */
	public static function onCargoSetFormatClasses( array &$formatClasses ): void {
		if ( class_exists( 'CargoGalleryFormat' ) ) {
			$formatClasses['gallery'] = CargoLayersGalleryFormat::class;
		}
	}
}
