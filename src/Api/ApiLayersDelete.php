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
 * API module for deleting layer sets.
 *
 * This module allows users to delete named layer sets from images.
 * Only the original creator (owner) or administrators can delete a set.
 *
 * SECURITY:
 * - Requires 'editlayers' permission
 * - Requires CSRF token
 * - Rate limited via MediaWiki's rate limiter ($wgRateLimits['editlayers-delete'])
 * - Only owner (first revision creator) or sysop can delete
 * - Validates file exists before attempting delete
 *
 * USAGE:
 *   api.postWithToken('csrf', {
 *     action: 'layersdelete',
 *     filename: 'Example.jpg',
 *     setname: 'my-annotations'
 *   });
 */
class ApiLayersDelete extends ApiBase {
	use AuditTrailTrait;
	use CacheInvalidationTrait;
	use ForeignFileHelperTrait;
	use LayersApiHelperTrait;

	/** @var LoggerInterface|null */
	private ?LoggerInterface $logger = null;

	/**
	 * Execute the delete operation.
	 */
	public function execute() {
		$user = $this->getUser();
		$params = $this->extractRequestParams();
		$requestedFilename = $params['filename'] ?? null;
		$slidename = $params['slidename'] ?? null;
		$rawSetName = isset( $params['setname'] ) ? (string)$params['setname'] : '';

		// Deleting is destructive, so the caller must identify a real set literally.
		// Malformed or noncanonical identifiers fail before mutation.
		if ( !SetNameSanitizer::isCanonical( $rawSetName ) ) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
		}
		$setName = $rawSetName;

		// Require editlayers permission
		$this->checkUserRightsAny( 'editlayers' );

		// Handle slide deletes (slidename parameter)
		if ( $slidename !== null && $slidename !== '' ) {
			// Validate slidename for security and consistency
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideDelete( $user, $slidename, $setName );
			return;
		}

		// Also handle slides when filename starts with 'Slide:' (editor compatibility)
		if ( $requestedFilename !== null && strpos( $requestedFilename, LayersConstants::SLIDE_PREFIX ) === 0 ) {
			// Remove 'Slide:' prefix
			$slidename = substr( $requestedFilename, strlen( LayersConstants::SLIDE_PREFIX ) );
			// Validate extracted slidename
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideDelete( $user, $slidename, $setName );
			return;
		}

		// Require filename for non-slide requests
		if ( $requestedFilename === null || $requestedFilename === '' ) {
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
			if ( !$rateLimiter->checkRateLimit( $user, 'delete' ) ) {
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

			// Debug logging for SHA1 lookup
			$this->getLogger()->info( 'Layers delete: looking for layer set', [
				'imgName' => $imgName,
				'setName' => $setName,
				'lookupSha1' => $sha1,
				'fileSha1' => $file->getSha1() ?: '(empty)',
				'isForeign' => $this->isForeignFile( $file ) ? 'yes' : 'no',
				'fileClass' => get_class( $file )
			] );

			$layerSet = $this->getLayerSetForCurrentSource( $db, $title, $file, $sha1, $setName, $page );

			if ( !$layerSet ) {
				$this->getLogger()->warning( 'Layers delete: set not found', [
					'imgName' => $imgName,
					'setName' => $setName,
					'lookupSha1' => $sha1,
					'isForeign' => $this->isForeignFile( $file ) ? 'yes' : 'no',
					'fileSha1' => $file->getSha1() ?: '(empty)'
				] );
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// PERMISSION CHECK: Only owner or admin can delete (via LayersApiHelperTrait)
			if ( !$this->isOwnerOrAdmin( $db, $user, $imgName, $sha1, $setName, $page ) ) {
				$this->dieWithError( LayersConstants::ERROR_DELETE_PERMISSION_DENIED, 'permissiondenied' );
			}
			if ( !$this->isExactCurrentLegacySource( $title, $sha1, $page, $file ) ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// Recheck ownership of every affected page under the database locks.
			$allPages = !empty( $params['allpages'] );
			$rowsDeleted = $db->deleteNamedSet(
				$imgName, $sha1, $setName, $allPages ? null : $page,
				$user->isAllowed( 'layers-admin' ) ? null : $user->getId()
			);

			if ( $rowsDeleted === null ) {
				$this->getLogger()->error( 'Failed to delete layer set', [
					'filename' => $requestedFilename,
					'setname' => $setName,
					'user' => $user->getName()
				] );
				$this->dieWithError( LayersConstants::ERROR_DELETE_FAILED, 'deletefailed' );
			}

			if ( $rowsDeleted === 0 ) {
				$this->getLogger()->warning( 'Layer set already deleted (concurrent request)', [
					'filename' => $requestedFilename,
					'setname' => $setName,
					'user' => $user->getName()
				] );
			}

			$this->getLogger()->info( 'Layer set deleted', [
				'filename' => $requestedFilename,
				'setname' => $setName,
				'user' => $user->getName(),
				'rowsDeleted' => $rowsDeleted
			] );

			// CACHE INVALIDATION: Purge caches for the file page and pages embedding this file
			// This ensures pages using [[File:X.jpg|layerset=on]] will re-render with current layer data
			$this->invalidateCachesForFile( $title );

			// AUDIT TRAIL: Create a null edit on the File: page for RC/watchlist visibility
			$this->createAuditTrailEntry( $title, $user, 'delete', $setName );

			// Return success
			$this->getResult()->addValue( 'layersdelete', 'success', 1 );
			$this->getResult()->addValue( 'layersdelete', 'setname', $setName );
			$this->getResult()->addValue( 'layersdelete', 'revisionsDeleted', $rowsDeleted );

		} catch ( \MediaWiki\Api\ApiUsageException $e ) {
			// Re-throw API usage exceptions (permission denied, rate limited, etc.)
			// so MediaWiki returns the specific error code to the client
			throw $e;
		} catch ( \DomainException $e ) {
			$this->dieWithError( LayersConstants::ERROR_DELETE_PERMISSION_DENIED, 'permissiondenied' );
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Exception during layer set delete: {message}', [
				'message' => $e->getMessage(),
				'filename' => $requestedFilename,
				'setname' => $setName
			] );
			$this->dieWithError( LayersConstants::ERROR_DELETE_FAILED, 'deletefailed' );
			// phpcs:ignore MediaWiki.WhiteSpace.SpaceBeforeSingleLineComment.NewLineComment
			return; // @codeCoverageIgnore
		}
	}

	/**
	 * Handle slide-specific delete requests.
	 *
	 * Slides are stored with imgName='Slide:{name}' and sha1='slide'.
	 *
	 * @param \MediaWiki\User\User $user The current user
	 * @param string $slidename The slide name (without 'Slide:' prefix)
	 * @param string $setName The named set to delete
	 */
	private function executeSlideDelete( $user, string $slidename, string $setName ): void {
		try {
			$db = $this->getLayersDatabase();

			// Verify database schema exists (via LayersApiHelperTrait)
			$this->requireSchemaReady( $db );
			$this->requireSharedSetsWritable( $db );

			// Rate limiting (before DB lookups to prevent abuse)
			$rateLimiter = $this->createRateLimiter();
			if ( !$rateLimiter->checkRateLimit( $user, 'delete' ) ) {
				$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
			}

			// Slides use 'Slide:' prefix for imgName and fixed 'slide' sha1
			$imgName = LayersConstants::SLIDE_PREFIX . $slidename;
			$sha1 = LayersConstants::TYPE_SLIDE;

			// Check if the set exists
			$exists = $db->namedSetExists( $imgName, $sha1, $setName );
			if ( !$exists ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// Permission check: only owner or admin can delete (via LayersApiHelperTrait)
			if ( !$this->isOwnerOrAdmin( $db, $user, $imgName, $sha1, $setName ) ) {
				$this->dieWithError( LayersConstants::ERROR_DELETE_PERMISSION_DENIED, 'permissiondenied' );
			}

			// Perform the delete
			$rowsDeleted = $db->deleteNamedSet(
				$imgName, $sha1, $setName, 1,
				$user->isAllowed( 'layers-admin' ) ? null : $user->getId()
			);

			if ( $rowsDeleted === null ) {
				$this->getLogger()->error( 'Failed to delete slide layer set', [
					'slidename' => $slidename,
					'setname' => $setName,
					'user' => $user->getName()
				] );
				$this->dieWithError( LayersConstants::ERROR_DELETE_FAILED, 'deletefailed' );
			}

			$this->getLogger()->info( 'Slide layer set deleted', [
				'slidename' => $slidename,
				'setname' => $setName,
				'user' => $user->getName(),
				'rowsDeleted' => $rowsDeleted
			] );
			$this->reindexPagesShowingSlide( $slidename );

			// Return success
			$this->getResult()->addValue( 'layersdelete', 'success', 1 );
			$this->getResult()->addValue( 'layersdelete', 'setname', $setName );
			$this->getResult()->addValue( 'layersdelete', 'revisionsDeleted', $rowsDeleted );

		} catch ( \MediaWiki\Api\ApiUsageException $e ) {
			// Re-throw API usage exceptions (permission denied, rate limited, etc.)
			throw $e;
		} catch ( \DomainException $e ) {
			$this->dieWithError( LayersConstants::ERROR_DELETE_PERMISSION_DENIED, 'permissiondenied' );
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Exception during slide delete: {message}', [
				'message' => $e->getMessage(),
				'slidename' => $slidename,
				'setname' => $setName
			] );
			$this->dieWithError( LayersConstants::ERROR_DELETE_FAILED, 'deletefailed' );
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
			'setname' => [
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
			'action=layersdelete&filename=Example.jpg&setname=my-annotations&token=123ABC' =>
				'apihelp-layersdelete-example-1',
		];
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
