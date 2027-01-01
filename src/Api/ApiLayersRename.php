<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Extension\Layers\Api\Traits\AuditTrailTrait;
use MediaWiki\Extension\Layers\Api\Traits\CacheInvalidationTrait;
use MediaWiki\Extension\Layers\Api\Traits\ForeignFileHelperTrait;
use MediaWiki\Extension\Layers\Api\Traits\LayersApiHelperTrait;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
use MediaWiki\MediaWikiServices;
use Psr\Log\LoggerInterface;

/**
 * API module for renaming layer sets.
 *
 * This module allows users to rename named layer sets.
 * Only the original creator (owner) or administrators can rename a set.
 *
 * SECURITY:
 * - Requires 'editlayers' permission
 * - Requires CSRF token
 * - Only owner (first revision creator) or sysop can rename
 * - Validates file exists before attempting rename
 * - Validates new name doesn't conflict with existing sets
 *
 * USAGE:
 *   api.postWithToken('csrf', {
 *     action: 'layersrename',
 *     filename: 'Example.jpg',
 *     oldname: 'my-annotations',
 *     newname: 'anatomy-labels'
 *   });
 */
class ApiLayersRename extends ApiBase {
	use AuditTrailTrait;
	use CacheInvalidationTrait;
	use ForeignFileHelperTrait;
	use LayersApiHelperTrait;

	/** @var LoggerInterface|null */
	private ?LoggerInterface $logger = null;

	/**
	 * Execute the rename operation.
	 */
	public function execute() {
		$user = $this->getUser();
		$params = $this->extractRequestParams();
		$requestedFilename = $params['filename'] ?? null;
		$slidename = $params['slidename'] ?? null;
		$rawOldName = isset( $params['oldname'] ) ? (string)$params['oldname'] : '';
		$rawNewName = isset( $params['newname'] ) ? (string)$params['newname'] : '';

		// Canonical set identifiers are literal; malformed or noncanonical identifiers fail before mutation
		if ( !SetNameSanitizer::isCanonical( $rawOldName ) ) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
		}

		if ( !SetNameSanitizer::isCanonical( $rawNewName ) ) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
		}

		$oldName = $rawOldName;
		$newName = $rawNewName;

		// Require editlayers permission
		$this->checkUserRightsAny( 'editlayers' );

		// Handle slide renames (slidename parameter)
		if ( $slidename !== null && $slidename !== '' ) {
			// Validate slidename for security and consistency
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideRename( $user, $slidename, $oldName, $newName );
			return;
		}

		// Also handle slides when filename starts with 'Slide:' (editor compatibility)
		if ( $requestedFilename !== null && strpos( $requestedFilename, LayersConstants::SLIDE_PREFIX ) === 0 ) {
			$slidename = substr( $requestedFilename, strlen( LayersConstants::SLIDE_PREFIX ) );
			// Validate extracted slidename
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideRename( $user, $slidename, $oldName, $newName );
			return;
		}

		// For file operations, filename is required
		if ( $requestedFilename === '' || $requestedFilename === null ) {
			$this->dieWithError(
				[ 'apierror-missingparam', 'filename' ],
				'missingparam'
			);
		}

		try {
			$db = $this->getLayersDatabase();

			// Verify database schema exists (via LayersApiHelperTrait)
			$this->requireSchemaReady( $db );
			$this->requireSharedSetsWritable( $db );

			// RATE LIMITING: Check early before expensive DB work
			$rateLimiter = $this->createRateLimiter();
			if ( !$rateLimiter->checkRateLimit( $user, 'rename' ) ) {
				$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
			}

			// Validate filename and get file info (via LayersApiHelperTrait)
			$fileInfo = $this->validateAndGetFile( $requestedFilename );
			$title = $fileInfo['title'];
			$file = $fileInfo['file'];
			$imgName = $fileInfo['imgName'];

			// SECURITY: 'editlayers' is a global right; also gate on the per-title
			// 'edit' permission so protection and read restrictions are honoured.
			$this->requireTitleEditPermission( $title );
			if ( !$this->matchesLegacyOpeningWitness( $file, $params['sourcewitness'] ?? null ) ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			$sha1 = $this->getFileSha1( $file, $imgName );
			$page = $this->resolvePageParam( $file, (int)( $params['page'] ?? 1 ) );

			$layerSet = $this->getLayerSetForCurrentSource( $db, $title, $file, $sha1, $oldName, $page );

			if ( !$layerSet ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// A document-wide rename must not collide on any page.
			$allPages = !empty( $params['allpages'] );
			if ( $db->namedSetExists( $imgName, $sha1, $newName, $allPages ? null : $page ) ) {
				$this->dieWithError( LayersConstants::ERROR_SETNAME_EXISTS, 'setnameexists' );
			}

			// PERMISSION CHECK: Only owner or admin can rename (via LayersApiHelperTrait)
			if ( !$this->isOwnerOrAdmin( $db, $user, $imgName, $sha1, $oldName, $page ) ) {
				$this->dieWithError( LayersConstants::ERROR_RENAME_PERMISSION_DENIED, 'permissiondenied' );
			}
			if ( !$this->isExactCurrentLegacySource( $title, $sha1, $page, $file ) ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// Recheck ownership of every affected page under the database locks.
			$success = $db->renameNamedSet(
				$imgName, $sha1, $oldName, $newName, $allPages ? null : $page,
				$user->isAllowed( 'layers-admin' ) ? null : $user->getId()
			);

			if ( !$success ) {
				$this->getLogger()->error( 'Failed to rename layer set', [
					'filename' => $requestedFilename,
					'oldname' => $oldName,
					'newname' => $newName,
					'user' => $user->getName()
				] );
				$this->dieWithError( LayersConstants::ERROR_RENAME_FAILED, 'renamefailed' );
			}

			$this->getLogger()->info( 'Layer set renamed', [
				'filename' => $requestedFilename,
				'oldname' => $oldName,
				'newname' => $newName,
				'user' => $user->getName()
			] );

			// CACHE INVALIDATION: Purge caches for the file page and pages embedding this file
			// This ensures pages using [[File:X.jpg|layerset=on]] will re-render with new set name
			$this->invalidateCachesForFile( $title );

			// AUDIT TRAIL: Create a null edit on the File: page for RC/watchlist visibility
			$this->createAuditTrailEntry( $title, $user, 'rename', $oldName, [
				'oldname' => $oldName,
				'newname' => $newName,
			] );

			// Return success
			$this->getResult()->addValue( 'layersrename', 'success', 1 );
			$this->getResult()->addValue( 'layersrename', 'oldname', $oldName );
			$this->getResult()->addValue( 'layersrename', 'newname', $newName );

		} catch ( \MediaWiki\Api\ApiUsageException $e ) {
			// Re-throw API usage exceptions (permission denied, rate limited, etc.)
			// so MediaWiki returns the specific error code to the client
			throw $e;
		} catch ( \DomainException $e ) {
			$this->dieWithError( LayersConstants::ERROR_RENAME_PERMISSION_DENIED, 'permissiondenied' );
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Exception during layer set rename: {message}', [
				'message' => $e->getMessage(),
				'filename' => $requestedFilename,
				'oldname' => $oldName,
				'newname' => $newName
			] );
			$this->dieWithError( LayersConstants::ERROR_RENAME_FAILED, 'renamefailed' );
			// phpcs:ignore MediaWiki.WhiteSpace.SpaceBeforeSingleLineComment.NewLineComment
			return; // @codeCoverageIgnore
		}
	}

	/**
	 * Define allowed parameters for this API module.
	 *
	 * @return array Parameter definitions
	 */
	public function getAllowedParams() {
		return [
			'filename' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'slidename' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'oldname' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => true,
			],
			'newname' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => true,
			],
			'page' => [
				ApiBase::PARAM_TYPE => 'integer',
				ApiBase::PARAM_REQUIRED => false,
				ApiBase::PARAM_DFLT => 1,
				ApiBase::PARAM_MIN => 1,
			],
			'allpages' => [
				ApiBase::PARAM_TYPE => 'boolean',
				ApiBase::PARAM_REQUIRED => false,
			],
			'sourcewitness' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
		];
	}

	/**
	 * Require CSRF token for this write operation.
	 *
	 * @return string Token type
	 */
	public function needsToken() {
		return 'csrf';
	}

	/**
	 * This module modifies data.
	 *
	 * @return bool True indicating this is a write operation
	 */
	public function isWriteMode() {
		return true;
	}

	/**
	 * This module must be called via HTTP POST.
	 *
	 * Defense-in-depth: While needsToken() already requires CSRF validation,
	 * explicitly requiring POST prevents potential edge cases where GET requests
	 * might bypass token validation.
	 *
	 * @return bool True to require POST method
	 */
	public function mustBePosted() {
		return true;
	}

	/**
	 * Provide example API calls.
	 *
	 * @return array Example messages
	 */
	public function getExamplesMessages() {
		return [
			'action=layersrename&filename=Example.jpg&oldname=my-annotations&newname=anatomy-labels&token=123ABC' =>
				'apihelp-layersrename-example-1',
		];
	}

	/**
	 * Execute rename operation for slides.
	 *
	 * Slides are standalone layer sets not tied to a file. They use a synthetic
	 * imgName of 'Slide:{name}' and a fixed sha1 of 'slide'.
	 *
	 * @param \MediaWiki\User\User $user The current user
	 * @param string $slidename The slide name (without 'Slide:' prefix)
	 * @param string $oldName The old set name
	 * @param string $newName The new set name
	 */
	private function executeSlideRename( $user, string $slidename, string $oldName, string $newName ): void {
		// Canonical set identifiers are literal; malformed or noncanonical identifiers fail before mutation
		if ( !SetNameSanitizer::isCanonical( $oldName ) || !SetNameSanitizer::isCanonical( $newName ) ) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
		}

		try {
			$db = $this->getLayersDatabase();

			// Verify database schema exists (via LayersApiHelperTrait)
			$this->requireSchemaReady( $db );
			$this->requireSharedSetsWritable( $db );

			// Rate limiting (before DB lookups to prevent abuse)
			$rateLimiter = $this->createRateLimiter();
			if ( !$rateLimiter->checkRateLimit( $user, 'rename' ) ) {
				$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
			}

			// Slides use 'Slide:' prefix for imgName and fixed 'slide' sha1
			$imgName = LayersConstants::SLIDE_PREFIX . $slidename;
			$sha1 = LayersConstants::TYPE_SLIDE;

			// Check if the source set exists
			$exists = $db->namedSetExists( $imgName, $sha1, $oldName );
			if ( !$exists ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// Check if new name already exists
			if ( $db->namedSetExists( $imgName, $sha1, $newName ) ) {
				$this->dieWithError( LayersConstants::ERROR_SETNAME_EXISTS, 'setnameexists' );
			}

			// Permission check: only owner or admin can rename (via LayersApiHelperTrait)
			if ( !$this->isOwnerOrAdmin( $db, $user, $imgName, $sha1, $oldName ) ) {
				$this->dieWithError( LayersConstants::ERROR_RENAME_PERMISSION_DENIED, 'permissiondenied' );
			}

			// Perform the rename
			$success = $db->renameNamedSet(
				$imgName, $sha1, $oldName, $newName, 1,
				$user->isAllowed( 'layers-admin' ) ? null : $user->getId()
			);

			if ( !$success ) {
				$this->getLogger()->error( 'Failed to rename slide layer set', [
					'slidename' => $slidename,
					'oldname' => $oldName,
					'newname' => $newName,
					'user' => $user->getName()
				] );
				$this->dieWithError( LayersConstants::ERROR_RENAME_FAILED, 'renamefailed' );
			}

			$this->getLogger()->info( 'Slide layer set renamed', [
				'slidename' => $slidename,
				'oldname' => $oldName,
				'newname' => $newName,
				'user' => $user->getName()
			] );
			$this->reindexPagesShowingSlide( $slidename );

			// Return success
			$this->getResult()->addValue( 'layersrename', 'success', 1 );
			$this->getResult()->addValue( 'layersrename', 'oldname', $oldName );
			$this->getResult()->addValue( 'layersrename', 'newname', $newName );

		} catch ( \MediaWiki\Api\ApiUsageException $e ) {
			// Re-throw API usage exceptions (permission denied, rate limited, etc.)
			throw $e;
		} catch ( \DomainException $e ) {
			$this->dieWithError( LayersConstants::ERROR_RENAME_PERMISSION_DENIED, 'permissiondenied' );
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Exception during slide rename: {message}', [
				'message' => $e->getMessage(),
				'slidename' => $slidename,
				'oldname' => $oldName,
				'newname' => $newName
			] );
			$this->dieWithError( LayersConstants::ERROR_RENAME_FAILED, 'renamefailed' );
			// phpcs:ignore MediaWiki.WhiteSpace.SpaceBeforeSingleLineComment.NewLineComment
			return; // @codeCoverageIgnore
		}
	}

	/**
	 * Lazily resolve the Layers-specific logger.
	 */
	protected function getLogger(): LoggerInterface {
		if ( $this->logger === null ) {
			$this->logger = MediaWikiServices::getInstance()->get( 'LayersLogger' );
		}
		return $this->logger;
	}

	/**
	 * Factory for RateLimiter to allow overrides in tests.
	 */
	protected function createRateLimiter(): RateLimiter {
		return new RateLimiter();
	}
}
