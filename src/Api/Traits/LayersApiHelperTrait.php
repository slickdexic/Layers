<?php

declare( strict_types=1 );
/**
 * Trait providing common API helper methods for Layers API modules.
 *
 * This trait consolidates repeated patterns across Delete, Rename, and other
 * API modules including schema checks, file validation, and permission checks.
 *
 * @file
 * @ingroup Extensions
 * @license GPL-2.0-or-later
 */

namespace MediaWiki\Extension\Layers\Api\Traits;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\PermissionStatus;
use MediaWiki\Title\Title;

/**
 * Provides common helper methods for Layers API modules.
 *
 * This trait reduces code duplication across Api modules by providing:
 * - Database schema validation
 * - File title/existence validation
 * - Owner or admin permission checks
 * - Exact-current source lookups
 * - Rate limiter creation
 *
 * Requires: ApiBase (for error methods) and ForeignFileHelperTrait (for getFileSha1).
 */
trait LayersApiHelperTrait {
	/** @return LayersDatabase */
	protected function getLayersDatabase(): LayersDatabase {
		return MediaWikiServices::getInstance()->get( 'LayersDatabase' );
	}

	/**
	 * Shared sets and slides are read-only once the migration has moved them into page history.
	 * @param LayersDatabase $db
	 * @throws \MediaWiki\Api\ApiUsageException
	 */
	protected function requireSharedSetsWritable( LayersDatabase $db ): void {
		if ( $db->isPageHistoryMigrationComplete() ) {
			$this->dieWithError( 'layers-shared-sets-migrated', 'migrated' );
		}
	}

	/**
	 * Ensure the database schema is ready, or die with error.
	 *
	 * @param LayersDatabase $db The LayersDatabase instance
	 */
	protected function requireSchemaReady( LayersDatabase $db ): void {
		if ( !$db->isSchemaReady() ) {
			// @phan-suppress-next-line PhanUndeclaredMethod - dieWithError from ApiBase
			$this->dieWithError(
				[ LayersConstants::ERROR_DB, 'Layer tables missing. Please run maintenance/update.php' ],
				'dbschema-missing'
			);
		}
	}

	/**
	 * Require that the current user may edit the given title, or die.
	 *
	 * Layer data materially changes the rendered output of a File page, so every
	 * write endpoint must gate on the per-title 'edit' permission and not only on
	 * the global 'editlayers' right. This covers read restrictions (Lockdown,
	 * private namespaces), page protection, cascading protection and blocks.
	 *
	 * Uses definitelyCan() rather than authorizeWrite() so the core 'edit' rate
	 * limit bucket is not consumed — Layers applies its own per-action limits.
	 *
	 * @param Title $title Title being written to
	 */
	protected function requireTitleEditPermission( Title $title ): void {
		$status = PermissionStatus::newEmpty();
		// @phan-suppress-next-line PhanUndeclaredMethod - getAuthority from ApiBase
		if ( !$this->getAuthority()->definitelyCan( 'edit', $title, $status ) ) {
			// @phan-suppress-next-line PhanUndeclaredMethod - dieStatus from ApiBase
			$this->dieStatus( $status );
		}
	}

	/**
	 * Validate a filename and return the Title and File objects.
	 *
	 * Dies with appropriate error if validation fails.
	 *
	 * @param string $filename The requested filename
	 * @return array{title Title, file: \File, imgName: string} Validated file data
	 */
	protected function validateAndGetFile( string $filename ): array {
		// Validate filename - Title must be valid and in File namespace
		// Note: We do NOT check $title->exists() because foreign files
		// (from InstantCommons) don't have local wiki pages
		$title = Title::newFromText( $filename, NS_FILE );
		if ( !$title || $title->getNamespace() !== NS_FILE ) {
			// @phan-suppress-next-line PhanUndeclaredMethod - dieWithError from ApiBase
			$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
		}

		// Get file metadata (use getRepoGroup() to support foreign repos like Commons)
		$file = MediaWikiServices::getInstance()->getRepoGroup()->findFile( $title );
		if ( !$file || !$file->exists() ) {
			// @phan-suppress-next-line PhanUndeclaredMethod - dieWithError from ApiBase
			$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
		}

		// Use DB key form for consistency across all API modules
		$imgName = $title->getDBkey();

		return [
			'title' => $title,
			'file' => $file,
			'imgName' => $imgName
		];
	}

	/**
	 * Check if user is owner or admin for a named set.
	 *
	 * @param LayersDatabase $db The LayersDatabase instance
	 * @param \MediaWiki\User\User $user The user to check
	 * @param string $imgName Image name (DB key form)
	 * @param string $sha1 File SHA1 hash
	 * @param string $setName Name of the layer set
	 * @param int $page 1-based page number for multi-page (PDF) files
	 * @return bool True if user has permission (is owner or admin)
	 */
	protected function isOwnerOrAdmin(
		LayersDatabase $db,
		$user,
		string $imgName,
		string $sha1,
		string $setName,
		int $page = 1
	): bool {
		$ownerId = $db->getNamedSetOwner( $imgName, $sha1, $setName, $page );
		$userId = $user->getId();
		// S-003: All anonymous users share userId 0 — never treat them as owners
		// to prevent one anon from deleting/renaming another anon's sets.
		$isOwner = ( $ownerId !== null && $ownerId === $userId && $userId !== 0 );
		$isAdmin = $user->isAllowed( 'layers-admin' );

		return $isOwner || $isAdmin;
	}

	/**
	 * Get a named layer set for the exact current upload and internal page.
	 *
	 * @param LayersDatabase $db The LayersDatabase instance
	 * @param Title $title Current file title
	 * @param File $file Current file version selected by the request
	 * @param string $sha1 Exact source file hash
	 * @param string $setName Name of the layer set
	 * @param int $page Internal page number
	 * @return array|null The layer set data, or null if not found
	 */
	protected function getLayerSetForCurrentSource(
		LayersDatabase $db,
		Title $title,
		$file,
		string $sha1,
		string $setName,
		int $page = 1
	): ?array {
		return $this->isExactCurrentLegacySource( $title, $sha1, $page, $file ) ?
			$db->getLayerSetByName( $title->getDBkey(), $sha1, $setName, $page ) : null;
	}

	/**
	 * @param Title $title
	 * @param string $sha1
	 * @param int $page
	 * @param File $file
	 */
	protected function isExactCurrentLegacySource( Title $title, string $sha1, int $page, $file ): bool {
		return LegacyRowSelection::isCurrentFile( $title, $sha1, $page, $this->getAuthority(), $file );
	}

	/**
	 * Verify the exact opening upload when a legacy editor supplies its witness.
	 *
	 * @param mixed $file Candidate native file
	 * @param string|null $witness Opening upload witness
	 * @return bool Whether the witness is absent or matches the file
	 */
	protected function matchesLegacyOpeningWitness( $file, ?string $witness ): bool {
		return $witness === null || ( $file instanceof File && LegacyRowSelection::sourceWitness( $file ) === $witness );
	}

	/**
	 * Create a new rate limiter instance.
	 *
	 * @return RateLimiter A configured rate limiter
	 */
	protected function createRateLimiter(): RateLimiter {
		return new RateLimiter();
	}
}
