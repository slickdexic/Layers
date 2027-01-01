<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Title\Title;

/** Gallery intent affects viewer activation and which public selectors reach search. */
final class GallerySelection {

	public static function select( ?string $selector, bool $migrated, Title $owner ): ?string {
		if ( $selector === null && !$migrated && !$owner->inNamespace( NS_FILE ) ) {
			return 'on';
		}
		return $selector;
	}

	public static function activatesViewer( ?string $authoredSelection ): bool {
		return SetNameResolver::isSpecificName( $authoredSelection );
	}

	/** Note the authored selector or generic fallback, without publishing the resolved stored name. */
	public static function note( ParserOutput $output, string $fileName, ?string $selection,
		bool $hasSavedRow
	): void {
		if ( $selection === null || SetNameResolver::isHideIntent( $selection ) ||
			LegacyRowSelection::isExplicit( $selection ) ||
			( !SetNameResolver::isSpecificName( $selection ) && !$hasSavedRow )
		) {
			return;
		}
		$name = (string)preg_replace( '/^name:/', '', $selection );
		// Legacy gallery search uses the file-level selector even when a card shows a PDF subpage.
		ShownLayerSets::noteOutput( $output, ShownLayerSets::FILE, $fileName,
			SetNameResolver::isSpecificName( $name ) ? $name : '' );
	}
}
