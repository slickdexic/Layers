<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Validation;

use MediaWiki\Extension\Layers\Revision\DocumentSchema;

/** Shared authored slide canvas validation for parser and first-Save editor. */
final class SlideCanvasOptions {
	/** @return array{width:int,height:int}|null */
	public static function dimensions( string $value, int $maxWidth, int $maxHeight ): ?array {
		if ( !preg_match( '/^(\d+)\s*[xX×]\s*(\d+)$/u', trim( $value ), $matches ) ) {
			return null;
		}
		$width = (int)$matches[1];
		$height = (int)$matches[2];
		if ( $width < 50 || $height < 50 ) {
			return null;
		}
		return [ 'width' => min( $width, $maxWidth ), 'height' => min( $height, $maxHeight ) ];
	}

	/** @return array Valid page-owned values; unspecified or invalid values use caller defaults. */
	public static function fromValues( string $dimensions, string $color, int $maxWidth, int $maxHeight ): array {
		$canvas = self::dimensions( $dimensions, min( $maxWidth, DocumentSchema::MAX_DIMENSION ),
			min( $maxHeight, DocumentSchema::MAX_DIMENSION ) ) ?? [];
		if ( ColorValidator::isValidColor( $color ) ) {
			$canvas['backgroundColor'] = $color;
		}
		return $canvas;
	}

	/** Match the #Slide argument parser's last supplied canvas/background value. */
	public static function fromLiteralOptions( array $options, int $maxWidth, int $maxHeight ): array {
		$values = [];
		foreach ( $options as $option ) {
			$pair = explode( '=', trim( $option ), 2 );
			$key = strtolower( trim( $pair[0] ) );
			if ( $key === 'canvas' || $key === 'background' ) {
				$values[$key] = trim( $pair[1] ?? '' );
			}
		}
		return self::fromValues( $values['canvas'] ?? '', $values['background'] ?? '', $maxWidth, $maxHeight );
	}
}
