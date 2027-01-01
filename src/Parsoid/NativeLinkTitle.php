<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\MediaWikiServices;
use MediaWiki\Title\Title;

/** Decode only titles emitted under this site's native Parsoid relative link prefix. */
final class NativeLinkTitle {

	public static function fromNative( ?string $resource ): ?Title {
		$services = MediaWikiServices::getInstance();
		$prefix = $services->getParsoidSiteConfig()->relativeLinkPrefix();
		if ( $resource === null || !str_starts_with( $prefix, './' ) ||
			!str_starts_with( $resource, $prefix ) ) {
			return null;
		}
		$encoded = substr( $resource, strlen( $prefix ) );
		$encodedTitle = explode( '#', $encoded, 2 )[0];
		if ( $encodedTitle === '' || preg_match( '/%(?![0-9a-f]{2})/i', $encoded ) ||
			str_contains( $encodedTitle, '?' ) ||
			( str_contains( $prefix, '?' ) && strpbrk( $encodedTitle, '&;' ) !== false ) ) {
			return null;
		}
		$title = $services->getTitleFactory()->newFromText( rawurldecode( $encoded ) );
		return $title && !$title->isExternal() ? $title : null;
	}
}
