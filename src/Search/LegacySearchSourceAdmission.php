<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Search;

use MediaWiki\Extension\Layers\Utility\ForeignFileHelper;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\LocalRepo;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;

/** Source admission for legacy rows that have a hash but no saved upload timestamp. */
final class LegacySearchSourceAdmission {
	public function __construct( private LocalRepo $repo ) {
	}

	/**
	 * Admit a visible, unambiguous exact-hash local source; never substitute another upload.
	 * Legacy rows lack an upload timestamp, so repeated versions with the same hash fail closed.
	 * @param Title $title Canonical file title
	 * @param string $sha1 Stored source hash
	 * @param int $page Stored PDF page, or 1 for an image
	 * @param Authority $authority Intended reader or index authority
	 * @return bool
	 */
	public function allows( Title $title, string $sha1, int $page, Authority $authority ): bool {
		return $this->timestamp( $title, $sha1, $page, $authority ) !== null;
	}

	/** Exact authorized timestamp for retained media without a page-owned pin. */
	public function timestamp( Title $title, string $sha1, int $page, Authority $authority ): ?string {
		return $this->resolve( $title, $sha1, $page, $authority )?->getTimestamp();
	}

	/** Return the actual visible file version, never a replacement at the same title. */
	public function resolve( Title $title, string $sha1, int $page, Authority $authority ): ?File {
		if ( $title->getNamespace() !== NS_FILE || !$title->canExist() || $title->hasFragment() ||
			$sha1 === '' || $page < 1 || !$authority->authorizeRead( 'read', $title ) ) {
			return null;
		}
		$current = $this->repo->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
		$db = $this->repo->getPrimaryDB();
		$oldTimes = $db->newSelectQueryBuilder()->select( 'oi_timestamp' )->from( 'oldimage' )
			->where( [ 'oi_name' => $title->getDBkey(), 'oi_sha1' => $sha1 ] )
			->limit( 2 )->caller( __METHOD__ )->fetchFieldValues();
		$currentMatches = $current && $current->getSha1() === $sha1;
		$deleted = $db->newSelectQueryBuilder()->select( 'fa_id' )->from( 'filearchive' )
			->where( [ 'fa_name' => $title->getDBkey(), 'fa_sha1' => $sha1 ] )
			->limit( 1 )->caller( __METHOD__ )->fetchField() !== false;
		if ( $deleted || count( $oldTimes ) + ( $currentMatches ? 1 : 0 ) !== 1 ) {
			return null;
		}
		$file = $currentMatches ? $current : $this->repo->findFile( $title, [
			'time' => $oldTimes[0], 'ignoreRedirect' => true, 'latest' => true
		] );
		if ( !$file || $file->getRepo() !== $this->repo || !$file->isVisible() ||
			$file->isDeleted( File::DELETED_FILE ) || $file->getName() !== $title->getDBkey() ||
			$file->getSha1() !== $sha1 || ( !$currentMatches && $file->getTimestamp() !== $oldTimes[0] ) ) {
			return null;
		}
		$path = $file->getPath();
		if ( !$path || !$this->repo->fileExists( $path ) ) {
			return null;
		}
		if ( $file->getMimeType() === 'application/pdf' ) {
			$pages = $file->pageCount();
			return is_int( $pages ) && $page <= $pages ? $file : null;
		}
		return $page === 1 && in_array( $file->getMediaType(), [ 'BITMAP', 'DRAWING' ], true ) ?
			$file : null;
	}

	/** Admit an exact local or current foreign version, never an ambiguous replacement. */
	public function resolveIncludingForeign( Title $title, string $sha1, int $page, Authority $authority,
		?File $current
	): ?File {
		$local = $this->resolve( $title, $sha1, $page, $authority );
		if ( $local ) {
			return $local;
		}
		// Foreign historical hashes cannot be resolved through the local archive. Admit
		// only an exact currently visible foreign source with a real hash and no denied
		// local match. The filename-derived legacy fallback cannot identify an upload.
		if ( !$current || !ForeignFileHelper::isForeignFile( $current ) || !$current->isVisible() ||
			$current->isDeleted( File::DELETED_FILE ) || !$current->exists() ||
			$current->getName() !== $title->getDBkey() || !$authority->authorizeRead( 'read', $title ) ||
			!preg_match( '/\A(?:[0-9a-z]{31}|[0-9a-f]{40})\z/', $sha1 ) || $sha1 !== $current->getSha1() ||
			$page < 1 || $page > ForeignFileHelper::getPageCount( $current ) || $this->hasLocalVersion( $title, $sha1 )
		) {
			return null;
		}
		return $current;
	}

	/** Compare the authorized source to the exact media object selected by the caller. */
	public function matchesFile( Title $title, string $sha1, int $page, Authority $authority, File $file ): bool {
		$source = $this->resolveIncludingForeign( $title, $sha1, $page, $authority, $file );
		return $source && $source->getTimestamp() === $file->getTimestamp() && $source->getRepo() === $file->getRepo();
	}

	/** A replacement foreign file must not bypass a local version's visibility checks. */
	private function hasLocalVersion( Title $title, string $sha1 ): bool {
		$db = $this->repo->getPrimaryDB();
		foreach ( [ 'image' => 'img', 'oldimage' => 'oi', 'filearchive' => 'fa' ] as $table => $prefix ) {
			if ( $db->newSelectQueryBuilder()->select( $prefix . '_name' )->from( $table )
				->where( [ $prefix . '_name' => $title->getDBkey(), $prefix . '_sha1' => $sha1 ] )
				->limit( 1 )->caller( __METHOD__ )->fetchField() !== false ) {
				return true;
			}
		}
		return false;
	}
}
