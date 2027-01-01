<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;

/** A single literal parameter fallback in an authored standalone Layers selector. */
final class StandaloneDefaultSelection {

	public static function expanded( mixed $raw ): ?string {
		if ( !is_string( $raw ) || strlen( $raw ) > 1024 || !preg_match(
			'/\Alayerset=\{\{\{([\p{L}\p{M}\p{N}_-][\p{L}\p{M}\p{N} _-]{0,79})\|' .
			'([\p{L}\p{M}\p{N} .,_()+%\-]+)\}\}\}\z/uD',
			$raw, $matches
		) ) {
			return null;
		}
		$name = $matches[2];
		return DrawingName::normalize( $name ) === $name && !LegacyRowSelection::isExplicit( $name ) ?
			'layerset=' . $name : null;
	}
}
