<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Utility;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Title\Title;

/** Public media identity. Ordinary legacy layers are delivered only by a private, fresh API read. */
final class LegacyEmbedSelection {
	/**
	 * Preserve the public wikitext selector independently of the saved set name.
	 * @return array{intent:string,name:?string,subset:?string}|null
	 */
	public static function parse( ?string $selection ): ?array {
		if ( $selection === null || trim( $selection ) === '' || SetNameResolver::isHideIntent( $selection ) ||
			LegacyRowSelection::isExplicit( $selection ) ) {
			return null;
		}
		$selection = trim( $selection );
		if ( SetNameResolver::isShowIntent( $selection ) ) {
			return [ 'intent' => 'on', 'name' => null, 'subset' => null ];
		}
		if ( preg_match( '/\A[a-z0-9]{2,8}(\s*,\s*[a-z0-9]{2,8})+\z/i', $selection ) ) {
			$subset = implode( ',', array_map( 'trim', explode( ',', strtolower( $selection ) ) ) );
			return [ 'intent' => 'on', 'name' => null, 'subset' => $subset ];
		}
		$name = str_starts_with( $selection, 'name:' ) ? substr( $selection, 5 ) : $selection;
		return SetNameSanitizer::isCanonical( $name ) ? [ 'intent' => 'name:' . $name, 'name' => $name, 'subset' => null ] : null;
	}

	/** @return array{attributes:array<string,string>,setName:?string}|null */
	public static function build( File $file, ?string $selection, int $page, ?LayersDatabase $db ): ?array {
		$selector = self::parse( $selection );
		$witness = LegacyRowSelection::sourceWitness( $file );
		if ( $selector === null || $witness === null ) {
			return null;
		}
		$attrs = [
			'data-layers-deferred' => '1',
			'data-layers-large' => '1',
			'data-layers-intent' => $selector['intent'],
			'data-file-name' => $file->getName(),
			'data-layers-source' => $witness,
		];
		if ( $page > 1 ) {
			$attrs['data-page'] = (string)$page;
		}
		if ( $selector['subset'] !== null ) {
			$attrs['data-layers-subset'] = $selector['subset'];
		}
		// The parser can be shared across readers. It may retain the saved name for
		// internal gallery migration bookkeeping, never the saved name or payload in HTML.
		$name = null;
		try {
			$title = Title::makeTitleSafe( NS_FILE, $file->getName() );
			if ( $db && $title && LegacyRowSelection::isCurrentFile( $title, $file->getSha1(), $page,
				RequestContext::getMain()->getAuthority(), $file ) ) {
				$row = $db->getLegacyExportPageIdentity( $file->getName(), $file->getSha1(), $page, $selector['name'] );
				$name = $row['name'] ?? null;
			}
		} catch ( \Throwable $e ) {
			// A failed lookup still leaves a public selector for a subsequent private read.
		}
		return [ 'attributes' => $attrs, 'setName' => $name ];
	}
}
