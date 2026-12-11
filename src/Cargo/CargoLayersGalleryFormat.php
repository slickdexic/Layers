<?php

namespace MediaWiki\Extension\Layers\Cargo;

use CargoGalleryFormat;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Title\Title;

/**
 * Keep Cargo's stock renderer and give each selected row its own temporary
 * title fragment. Layers removes it at file fetch, before creating any links.
 */
class CargoLayersGalleryFormat extends CargoGalleryFormat {

	/** @inheritDoc */
	public function display( $valuesTable, $formattedValuesTable, $fieldDescriptions, $displayParams ) {
		$setField = trim( $displayParams['layerset field'] ?? 'layerset' );
		$fileField = null;
		foreach ( $fieldDescriptions as $field => $description ) {
			if ( $description->mType === 'File' ) {
				$fileField = $field;
				break;
			}
		}

		// Mirror Cargo's File and _pageName validation. Its getFileTitles() is
		// called with self::, so an override cannot attach data to the output titles.
		$key = $fileField ?? '_pageName';
		// Cargo can also use the file column for presentation. Keep its original
		// values available to the caption parser and to the alt and link fields.
		$original = null;
		$options = $displayParams;
		foreach ( [ 'caption field', 'alt field', 'link field' ] as $option ) {
			$field = str_replace( '_', ' ', $displayParams[$option] ?? '' );
			if ( str_starts_with( $field, ' ' ) ) {
				$field[0] = '_';
			}
			if ( $field === $key ) {
				$original ??= 'layersOriginal' . bin2hex( random_bytes( 8 ) );
				$options[$option] = $original;
			}
		}

		$entries = [];
		$rows = $valuesTable;
		foreach ( $valuesTable as $i => $row ) {
			if ( $original !== null && array_key_exists( $key, $row ) ) {
				$rows[$i][$original] = $row[$key];
			}
			$name = trim( (string)( $row[$setField] ?? '' ) );
			if ( $name === '' || !isset( $row[$key] ) ) {
				continue;
			}
			$value = htmlspecialchars_decode( $row[$key], ENT_QUOTES );
			$title = $fileField === null ? Title::newFromText( $value ) : Title::makeTitleSafe( NS_FILE, $value );
			if ( !$title || !$title->inNamespace( NS_FILE ) || $title->isExternal() ) {
				continue;
			}

			$token = 'layers-m2-' . bin2hex( random_bytes( 16 ) );
			$entries[$token] = [
				'filename' => $title->getDBkey(),
				'origFrag' => $title->getFragment(),
				'setName' => $name,
			];
			$tagged = ( $fileField === null ? $title->getPrefixedDBkey() : $title->getDBkey() ) . '#' . $token;
			$rows[$i][$key] = htmlspecialchars( $tagged, ENT_QUOTES );
		}

		if ( !$entries ) {
			return parent::display( $valuesTable, $formattedValuesTable, $fieldDescriptions, $displayParams );
		}

		return WikitextHooks::renderCargoGallery( $this->getParser(), $entries,
			fn () => parent::display( $rows, $formattedValuesTable, $fieldDescriptions, $options ) );
	}
}
