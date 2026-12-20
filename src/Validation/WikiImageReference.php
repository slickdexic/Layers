<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Validation;

/** A local file page and one exact upload. Never accept a URL or a client-selected repository. */
final class WikiImageReference {
	public static function valid( array $layer ): bool {
		$pin = $layer['wikiImage'] ?? null;
		if ( ( $layer['type'] ?? null ) !== 'image' || array_key_exists( 'src', $layer ) ||
			!is_array( $pin ) || count( $pin ) !== 3 ||
			!is_int( $pin['pageId'] ?? null ) || $pin['pageId'] < 1 || $pin['pageId'] > 2147483647 ||
			!is_string( $pin['sha1'] ?? null ) || !preg_match( '/^[0-9a-z]{31}$/D', $pin['sha1'] ) ||
			!is_string( $pin['timestamp'] ?? null ) || !preg_match( '/^[0-9]{14}$/D', $pin['timestamp'] )
		) {
			return false;
		}
		$date = \DateTimeImmutable::createFromFormat( '!YmdHis', $pin['timestamp'], new \DateTimeZone( 'UTC' ) );
		return $date && $date->format( 'YmdHis' ) === $pin['timestamp'];
	}
}
