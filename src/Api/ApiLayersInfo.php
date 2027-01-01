<?php

declare( strict_types=1 );

/**
 * API module for retrieving layer information
 *
 * @file
 * @ingroup Extensions
 */

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiResult;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Api\Traits\ForeignFileHelperTrait;
use MediaWiki\Extension\Layers\Api\Traits\LayersContinuationTrait;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Revision\LegacySourceCapture;
use MediaWiki\Extension\Layers\Revision\SourceRenditions;
use MediaWiki\Extension\Layers\Search\LegacySearchSourceAdmission;
use MediaWiki\Extension\Layers\Security\LegacyAuthorMetadata;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\PermissionManager;
use MediaWiki\Title\Title;

class ApiLayersInfo extends ApiBase {
	use ForeignFileHelperTrait;
	use LayersContinuationTrait;

	/**
	 * Constructor
	 *
	 * @param ApiMain $main The main API instance
	 * @param string $action The action name for this module
	 */
	public function __construct( ApiMain $main, $action ) {
		parent::__construct( $main, $action );
	}

	/**
	 * Execute the API request
	 *
	 * SECURITY ARCHITECTURE:
	 * 1. Rate Limiting: Prevents abuse via excessive API calls
	 * 2. Permission Checks: Requires 'read' permission on the file
	 * 3. Input Validation: Validates filename and parameters
	 * 4. Error Handling: Generic errors to prevent information disclosure
	 *
	 * @throws \MediaWiki\Api\ApiUsageException When file is not found or other errors occur
	 */
	public function execute() {
		$this->protectResponse();
		try {
			$this->executeInternal();
		} catch ( ApiUsageException $e ) {
			// Re-throw API usage exceptions (validation errors, permission denied, etc.)
			throw $e;
		} catch ( \Throwable $e ) {
			// GLOBAL EXCEPTION HANDLER: Catch any unexpected errors
			// Log full details server-side for debugging (never exposed to clients)
			$this->getLogger()->error(
				'Layer info failed: {message}',
				[
					'message' => $e->getMessage(),
					'exception' => $e,
				]
			);
			// Return generic error message to prevent information disclosure
			$this->dieWithError( LayersConstants::ERROR_INFO_FAILED, 'infofailed' );
		}
	}

	/**
	 * Internal execution logic for the API request.
	 *
	 * @throws \MediaWiki\Api\ApiUsageException When file is not found or other errors occur
	 */
	private function executeInternal(): void {
		// RATE LIMITING: Prevent abuse via excessive API calls
		// Uses 'info' action key for read-specific rate limits
		$user = $this->getUser();
		$rateLimiter = $this->createRateLimiter();
		if ( !$rateLimiter->checkRateLimit( $user, 'info' ) ) {
			$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
		}

		// Get parameters
		$params = $this->extractRequestParams();
		$filename = $params['filename'] ?? null;
		$slidename = $params['slidename'] ?? null;
		$layerSetId = $params['layersetid'] ?? null;
		$sourceWitness = $params['sourcewitness'] ?? null;
		$includeHistory = $params['includehistory'] ?? false;
		$exactSource = $params['exactsource'] ?? false;
		$archivePreview = $params['archivepreview'] ?? false;
		if ( $archivePreview && ( !$layerSetId || $sourceWitness !== null || $includeHistory || $exactSource ||
			$slidename !== null || isset( $params['setname'] ) || !is_string( $filename ) ||
			str_starts_with( $filename, LayersConstants::SLIDE_PREFIX ) )
		) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		if ( $exactSource && ( $sourceWitness === null || $includeHistory || $layerSetId !== null ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		if ( $sourceWitness !== null && ( !preg_match( '/\A[0-9a-f]{64}\z/', $sourceWitness ) || $slidename ||
			( $filename !== null && str_starts_with( $filename, LayersConstants::SLIDE_PREFIX ) ) ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$rawSetName = isset( $params['setname'] ) ? (string)$params['setname'] : null;
		$setName = null;
		if ( $rawSetName !== null && $rawSetName !== '' ) {
			// Explicit set query must be a canonical identifier. Noncanonical input must fail
			// rather than silently selecting a sanitized name or falling back to latest by recency.
			if ( !SetNameSanitizer::isCanonical( $rawSetName ) ) {
				$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
			}
			$setName = $rawSetName;
		}
		$limit = isset( $params['limit'] ) ? (int)$params['limit'] : 50;
		$limit = max( 1, min( $limit, 200 ) );
		$offset = isset( $params['offset'] ) ? (int)$params['offset'] : 0;
		$offset = max( 0, $offset );
		$requestedPage = isset( $params['page'] ) ? (int)$params['page'] : 1;
		if ( isset( $params['continue'] ) && $params['continue'] !== '' ) {
			$offset = max( $offset, $this->parseContinueParameter( (string)$params['continue'] ) );
		}

		// Handle slide requests (slidename parameter)
		if ( $slidename !== null && $slidename !== '' ) {
			// Validate slidename for security and consistency
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideRequest( $slidename, $setName, $limit, $layerSetId );
			return;
		}

		// Also handle slides when filename starts with 'Slide:' (editor compatibility)
		if ( $filename !== null && strpos( $filename, LayersConstants::SLIDE_PREFIX ) === 0 ) {
			// Remove 'Slide:' prefix
			$slidename = substr( $filename, strlen( LayersConstants::SLIDE_PREFIX ) );
			// Validate extracted slidename
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideRequest( $slidename, $setName, $limit, $layerSetId );
			return;
		}

		// Require filename for non-slide requests
		if ( $filename === null || $filename === '' ) {
			$this->dieWithError(
				[ 'apierror-missingparam', 'filename' ],
				'missingparam'
			);
		}

		$title = $this->getTitleFromFilename( $filename );
		if ( !$title ) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_FILENAME, 'invalidfilename' );
		}

		$user = $this->getUser();
		$permissionManager = $this->getPermissionManager();
		if ( !$permissionManager->userCan( 'read', $user, $title ) ) {
			$this->dieWithError( 'badaccess-group0', 'permissiondenied' );
		}

		// Get file information
		$repoGroup = $this->getRepoGroup();
		$file = $repoGroup->findFile( $title );
		if ( !$layerSetId && ( !$file || !$file->exists() ) ) {
			$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
		}

		// Use DB key form for consistency with ApiLayersSave
		// This ensures layers saved on foreign files can be loaded correctly
		$normalizedName = $title->getDBkey();

		$db = $this->getLayersDatabase();

		// Verify database schema exists
		if ( !$db->isSchemaReady() ) {
			$this->dieWithError(
				[ LayersConstants::ERROR_DB, 'Layer tables missing. Please run maintenance/update.php' ],
				'dbschema-missing'
			);
		}
		if ( $layerSetId ) {
			$layerSet = $db->getLayerSet( $layerSetId, true, true );
			if ( !$layerSet || str_replace( ' ', '_', (string)( $layerSet['imgName'] ?? '' ) ) !== $normalizedName ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}
			// An explicit row identifies its original upload and internal page. A
			// replacement at this title cannot authorize it or supply its geometry.
			$page = (int)( $layerSet['page'] ?? 0 );
			$file = $this->resolveLegacySource( $title, (string)( $layerSet['imgSha1'] ?? '' ), $page, $file );
			if ( !$file ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}
			unset( $layerSet['imgSha1'] );
		} else {
			$page = $this->resolvePageParam( $file, $requestedPage );
		}

		if ( $archivePreview ) {
			$this->readArchivedPdfPreview( $db, $title, $file, $layerSetId, $layerSet, $page );
			return;
		}

		// Capture the selected source's page-specific dimensions for client-side scaling.
		$pageCount = $this->getPageCount( $file );
		$origWidth = (int)$file->getWidth( $page );
		$origHeight = (int)$file->getHeight( $page );

		$fileSha1 = $this->getFileSha1( $file, $normalizedName );

		if ( !$layerSetId && !$this->isExactCurrentLegacySource( $title, $fileSha1, $page, $file ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		if ( $sourceWitness !== null ) {
			if ( $page !== $requestedPage || !$file instanceof File ||
				LegacyRowSelection::sourceWitness( $file ) !== $sourceWitness ||
				!$this->isExactCurrentLegacySource( $title, $fileSha1, $page, $file ) ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}
			if ( !$includeHistory && !$layerSetId ) {
				$this->readDeferredEmbed( $db, $title, $file, $fileSha1, $sourceWitness, $setName, $page,
					$pageCount, $origWidth, $origHeight, $exactSource );
				return;
			}
		}

		if ( $layerSetId ) {
			$layerSet['baseWidth'] = $origWidth;
			$layerSet['baseHeight'] = $origHeight;

			$result = [
				'layerset' => $layerSet
			];

			// Include the revision history for the set this revision belongs to so
			// the client's revision selector reflects the loaded revision's set
			// rather than a stale list from a previously-viewed set.
			$loadedSetName = (string)( $layerSet['name'] ?? '' );
			$loadedPage = (int)( $layerSet['page'] ?? $page );
			$setRevisions = $db->getSetRevisions(
				$normalizedName, $fileSha1, $loadedSetName, $limit, $loadedPage, true
			);
			$result['all_layersets'] = $setRevisions;
		} elseif ( $setName !== null && $setName !== '' ) {
			// Get specific named set
			$layerSet = $db->getLayerSetByName( $normalizedName, $fileSha1, $setName, $page, true );

			if ( !$layerSet ) {
				$result = [
					'layerset' => null,
					'message' => $this->msg( 'layers-no-layers' )->text()
				];
			} else {
				// Normalize response format
				$layerSet = [
					'id' => $layerSet['id'],
					'imgName' => $layerSet['imgName'],
					'userId' => $layerSet['userId'],
					'timestamp' => $layerSet['timestamp'],
					'revision' => $layerSet['revision'],
					'name' => $layerSet['setName'],
					'data' => $layerSet['data'],
					'baseWidth' => $origWidth,
					'baseHeight' => $origHeight
				];
				$result = [
					'layerset' => $layerSet
				];
			}

			// Get revision history for this specific named set
			$setRevisions = $db->getSetRevisions( $normalizedName, $fileSha1, $setName, $limit, $page, true );
			$result['set_revisions'] = $setRevisions;
		} else {
			// No set requested: use whatever this image's most recent set is called.
			// No particular name is assumed to exist.
			$layerSet = $db->getLatestLayerSet( $normalizedName, $fileSha1, null, $page, true );

			if ( !$layerSet ) {
				$result = [
					'layerset' => null,
					'message' => $this->msg( 'layers-no-layers' )->text()
				];
				// Get all revisions (no specific set context)
				$fetchLimit = min( $limit + 1, 201 );
				$allLayerSets = $db->getLayerSetsForImageWithOptions(
					$normalizedName,
					$fileSha1,
					[
						'sort' => 'ls_revision',
						'direction' => 'DESC',
						'limit' => $fetchLimit,
						'offset' => $offset,
						'includeData' => false,
						'page' => $page
					], true
				);
				if ( count( $allLayerSets ) > $limit ) {
					$allLayerSets = array_slice( $allLayerSets, 0, $limit );
				}
			} else {
				// Normalize response format for getLayerSetByName result
				if ( isset( $layerSet['setName'] ) ) {
					$layerSet = [
						'id' => $layerSet['id'],
						'imgName' => $layerSet['imgName'],
						'userId' => $layerSet['userId'],
						'timestamp' => $layerSet['timestamp'],
						'revision' => $layerSet['revision'],
						'name' => $layerSet['setName'],
						'data' => $layerSet['data'],
						'baseWidth' => $origWidth,
						'baseHeight' => $origHeight
					];
				} else {
					// Enrich with base dimensions
					$layerSet['baseWidth'] = $origWidth;
					$layerSet['baseHeight'] = $origHeight;
				}
				$result = [
					'layerset' => $layerSet
				];

				// Get all revisions for the CURRENT set only (not all sets)
				// This ensures the revision selector shows only relevant history
				$currentSetName = null;
				if ( $layerSet ) {
					$currentSetName = $layerSet['name'] ?? $layerSet['setName'] ?? null;
				}
				if ( $currentSetName ) {
					// Use set-specific revisions
					$allLayerSets = $db->getSetRevisions( $normalizedName, $fileSha1, $currentSetName, $limit, $page, true );
				} else {
					// Fallback for backwards compatibility - get all revisions
					$fetchLimit = min( $limit + 1, 201 );
					$allLayerSets = $db->getLayerSetsForImageWithOptions(
						$normalizedName,
						$fileSha1,
						[
							'sort' => 'ls_revision',
							'direction' => 'DESC',
							'limit' => $fetchLimit,
							'offset' => $offset,
							'includeData' => false,
							'page' => $page
						], true
					);
					if ( count( $allLayerSets ) > $limit ) {
						$allLayerSets = array_slice( $allLayerSets, 0, $limit );
					}
				}
			}
			$result['all_layersets'] = $allLayerSets;
		}

		// Always include named_sets summary (except for specific layersetid lookup)
		if ( !$layerSetId ) {
			$namedSets = $db->getNamedSetsForImage( $normalizedName, $fileSha1, $page, true );
			$result['named_sets'] = $namedSets;
		}

		// Expose page context so multi-page (PDF) clients can render a navigator.
		$result['page'] = $page;
		$result['pageCount'] = $pageCount;
		// The navigation helper defaults to one for missing metadata.
		// Preserve navigation but never certify that as a complete PDF.
		if ( $pageCount === 1 && strtolower( pathinfo( $normalizedName, PATHINFO_EXTENSION ) ) === 'pdf' &&
			( !method_exists( $file, 'pageCount' ) || (int)$file->pageCount() !== 1 )
		) {
			$result['pageCountUnknown'] = true;
		}

		// Which pages of the document already carry annotations. Without this the
		// navigator can only say "page 3 of 40" and the user has to open all 40 to
		// find their work.
		if ( $pageCount > 1 ) {
			$result['pagesWithLayers'] = $db->getPagesWithLayers( $normalizedName, $fileSha1, true );
		}

		// Always expose the native page dimensions as the canonical base
		// coordinate space. Clients (editor, viewer, lightbox) scale overlays to
		// these dimensions so a layer keeps the same scale on every load,
		// regardless of the rasterized background thumbnail's pixel size. These
		// are provided even when there is no layer set yet, so a freshly drawn
		// layer is created in the same space it will later be reloaded in.
		$result['baseWidth'] = $origWidth;
		$result['baseHeight'] = $origHeight;

		// Provide a browser-renderable, page-aware image URL for the full-screen
		// viewer/lightbox. For PDFs and other non-web formats this is a rasterized
		// thumbnail of the requested page; a raw .pdf URL cannot be shown in <img>.
		$result['imageUrl'] = $this->getPageImageUrl( $file, $page, $pageCount );
		if ( $layerSetId ) {
			// Transform hooks can run after the first admission. If access or the
			// exact upload changes, never return the old row or a replacement URL.
			$current = $repoGroup->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
			$fresh = $this->resolveLegacySource( $title, $fileSha1, $page, $current );
			$sourceUrl = $fresh ? $fresh->getUrl() : null;
			if ( !$fresh || $fresh->getTimestamp() !== $file->getTimestamp() ||
				$fresh->getRepo() !== $file->getRepo() || $result['imageUrl'] === '' || !$sourceUrl ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}
			$result['sourceUrl'] = $sourceUrl;
			$result['sourceSha1'] = $fresh->getSha1();
			if ( $fresh instanceof File && $fresh->getRepo() === $repoGroup->getLocalRepo() &&
				LegacySourceCapture::supportsMime( $fresh ) ) {
				$result['sourceAssetUrl'] = $this->legacySourceUrl(
					$normalizedName, $layerSetId, $result['sourceSha1']
				);
			}
			// An exact row can still be readable after replacement. The inline current
			// safeguard must not paint it over the newer ordinary article image.
			$result['sourceIsCurrent'] = (int)( $current && $current->getTimestamp() === $fresh->getTimestamp() &&
				$current->getRepo() === $fresh->getRepo() && $current->getSha1() === $fresh->getSha1() );
		} elseif ( !$this->isExactCurrentLegacySource( $title, $fileSha1, $page, $file ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		if ( $sourceWitness !== null ) {
			$current = $repoGroup->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
			if ( !$current instanceof File || LegacyRowSelection::sourceWitness( $current ) !== $sourceWitness ||
				!$this->isExactCurrentLegacySource( $title, $fileSha1, $page, $current ) ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}
			$result['sourceWitness'] = $sourceWitness;
			if ( $result['layerset'] === null ) {
				$this->requireMissingEmbedRow( $db, $normalizedName, $fileSha1, $setName, $page );
				$result['setMissing'] = 1;
			}
		}
		$this->requireRetainedFileRow( $db, $result['layerset'], $normalizedName, $fileSha1, $page );

		// Preserve boolean values in layer data (MediaWiki API drops false values)
		$result = $this->protectAuthorMetadata( $this->preserveLayerBooleans( $result ) );

		// Use NO_SIZE_CHECK flag to allow large layer sets (e.g., with embedded base64 images)
		// Without this, MediaWiki API may reject responses > 8KB
		$this->getResult()->addValue( null, $this->getModuleName(), $result, ApiResult::NO_SIZE_CHECK );
	}

	/** The ordinary article needs one fresh authorized row, without loading its revision history. */
	private function readDeferredEmbed( LayersDatabase $db, Title $title, File $file, string $sha1,
		string $witness, ?string $setName, int $page, int $pageCount, int $origWidth, int $origHeight, bool $exactSource
	): void {
		if ( $exactSource && ( $file->getRepo() !== $this->getRepoGroup()->getLocalRepo() ||
			!LegacySourceCapture::supportsMime( $file ) ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$imageUrl = $this->getPageImageUrl( $file, $page, $pageCount );
		$filename = $title->getDBkey();
		// Read the primary after the transform, since rendering may run other hooks or
		// take significant time. A deleted row must not reappear from a lagging replica.
		$row = $setName !== null ? $db->getLayerSetByName( $filename, $sha1, $setName, $page, true ) :
			$db->getLatestLayerSet( $filename, $sha1, null, $page, true );
		$current = $this->getRepoGroup()->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
		if ( !$current instanceof File || LegacyRowSelection::sourceWitness( $current ) !== $witness ||
			!$this->isExactCurrentLegacySource( $title, $sha1, $page, $current ) ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$this->requireRetainedFileRow( $db, $row, $filename, $sha1, $page );
		if ( $row !== null ) {
			$row['name'] = $row['name'] ?? $row['setName'];
			$row['page'] = $page;
			$row['baseWidth'] = $origWidth;
			$row['baseHeight'] = $origHeight;
			unset( $row['imgSha1'], $row['setName'] );
		}
		$result = [
			'layerset' => $row,
			'page' => $page,
			'pageCount' => $pageCount,
			'baseWidth' => $origWidth,
			'baseHeight' => $origHeight,
			'imageUrl' => $imageUrl,
			'sourceWitness' => $witness,
			'sourceSha1' => $sha1,
			'sourceUrl' => $current->getUrl(),
			'sourceIsCurrent' => 1,
		];
		if ( $row === null ) {
			$this->requireMissingEmbedRow( $db, $filename, $sha1, $setName, $page );
			$result['setMissing'] = 1;
		}
		if ( $pageCount === 1 && strtolower( pathinfo( $filename, PATHINFO_EXTENSION ) ) === 'pdf' &&
			(int)$file->pageCount() !== 1 ) {
			$result['pageCountUnknown'] = true;
		}
		if ( $row !== null && $current->getRepo() === $this->getRepoGroup()->getLocalRepo() &&
			LegacySourceCapture::supportsMime( $current ) ) {
			$result['sourceAssetUrl'] = $this->legacySourceUrl( $filename, (int)$row['id'], $sha1,
				$exactSource ? $witness : null );
		}
		$result = $this->protectAuthorMetadata( $this->preserveLayerBooleans( $result ) );
		$this->getResult()->addValue( null, $this->getModuleName(), $result,
			ApiResult::NO_SIZE_CHECK );
	}

	/** Privately return an explicit ID's saved page and original without transforming a thumbnail. */
	private function readArchivedPdfPreview( LayersDatabase $db, Title $title, File $file, int $id,
		array $row, int $page
	): void {
		$count = SourceRenditions::archivedPdfPageCount( $file );
		if ( $count === null || $page < 1 || $page > $count ||
			$file->getRepo() !== $this->getRepoGroup()->getLocalRepo() ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$location = SourceRenditions::location( $file );
		$width = $file->getWidth( $page );
		$height = $file->getHeight( $page );
		$sha1 = $file->getSha1();
		$filename = $title->getDBkey();
		if ( !is_int( $width ) || $width < 1 || !is_int( $height ) || $height < 1 ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$fresh = $this->resolveLegacySource( $title, $sha1, $page, null );
		try {
			SourceRenditions::assertLocation( $location, $fresh );
		} catch ( \DomainException $e ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
		$this->requireRetainedFileRow( $db, $row, $filename, $sha1, $page );
		$row['baseWidth'] = $width;
		$row['baseHeight'] = $height;
		$result = [ 'layerset' => $row, 'page' => $page, 'pageCount' => $count,
			'baseWidth' => $width, 'baseHeight' => $height, 'imageUrl' => '', 'sourceUrl' => $location[2],
			'sourceSha1' => $sha1, 'sourceIsCurrent' => 0, 'sourceArchived' => true,
			'sourceAssetUrl' => $this->legacySourceUrl( $filename, $id, $sha1, null, true ) ];
		$result = $this->protectAuthorMetadata( $this->preserveLayerBooleans( $result ) );
		$this->getResult()->addValue( null, $this->getModuleName(), $result, ApiResult::NO_SIZE_CHECK );
	}

	private function legacySourceUrl( string $filename, int $id, string $sha1, ?string $witness = null,
		bool $archivePreview = false
	): string {
		$restPath = MediaWikiServices::getInstance()->getMainConfig()->get( 'RestPath' ) ?: wfScript( 'rest' );
		$query = [ 'filename' => $filename, 'id' => $id, 'sha1' => $sha1 ];
		if ( $witness !== null ) {
			$query['sourcewitness'] = $witness;
		} elseif ( $archivePreview ) {
			$query['archivepreview'] = '1';
		}
		return wfAppendQuery( rtrim( $restPath, '/' ) . '/layers/v0/legacy-source', $query );
	}

	/** Refuse a row deleted while the request rendered its image or obtained editor history. */
	private function requireRetainedFileRow( LayersDatabase $db, ?array $row, string $filename,
		string $sha1, int $page
	): void {
		if ( $row === null ) {
			return;
		}
		$identity = $db->getLegacySourceIdentity( (int)$row['id'] );
		if ( $identity === null || str_replace( ' ', '_', $identity['imgName'] ) !== $filename ||
			$identity['imgSha1'] !== $sha1 || $identity['page'] !== $page ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
	}

	/** Do not authorize creation over an unreadable/corrupt retained row masquerading as absence. */
	private function requireMissingEmbedRow( LayersDatabase $db, string $filename, string $sha1,
		?string $setName, int $page
	): void {
		if ( $db->getLegacyExportPageIdentity( $filename, $sha1, $page, $setName ) !== null ) {
			$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
		}
	}

	/**
	 * Handle slide-specific requests.
	 *
	 * Slides are stored with imgName='Slide:{name}' and sha1='slide'.
	 *
	 * @param string $slidename The slide name (without 'Slide:' prefix)
	 * @param string|null $setName The named set (default: 'default')
	 * @param int $limit Maximum revisions to return
	 */
	private function executeSlideRequest(
		string $slidename,
		?string $setName,
		int $limit,
		?int $layerSetId = null
	): void {
		// Slides use 'Slide:' prefix for imgName and fixed 'slide' sha1
		$normalizedName = LayersConstants::SLIDE_PREFIX . $slidename;
		$fileSha1 = LayersConstants::TYPE_SLIDE;

		$db = $this->getLayersDatabase();

		// Verify database schema exists
		if ( !$db->isSchemaReady() ) {
			$this->dieWithError(
				[ LayersConstants::ERROR_DB, 'Layer tables missing. Please run maintenance/update.php' ],
				'dbschema-missing'
			);
		}

		// Get the slide layer set - either by specific ID or by name
		if ( $layerSetId !== null ) {
			// Fetch specific revision by ID
			$layerSet = $db->getLayerSet( $layerSetId );
			// Verify it belongs to this slide (security check)
			if ( $layerSet && $layerSet['imgName'] !== $normalizedName ) {
				$layerSet = null;
			}
			// Update setName from the loaded layer set for correct revision history
			if ( $layerSet ) {
				$setName = $layerSet['setName'] ?? $layerSet['name'] ?? $setName;
			}
		} else {
			// Fetch by name, or by recency when the caller named no set. Slide set
			// names are user-defined, so no particular name is assumed to exist.
			$layerSet = ( $setName !== null && $setName !== '' )
				? $db->getLayerSetByName( $normalizedName, $fileSha1, (string)$setName )
				: $db->getLatestLayerSet( $normalizedName, $fileSha1 );
			if ( $layerSet ) {
				$setName = (string)( $layerSet['setName'] ?? $layerSet['name'] ?? $setName );
			}
		}

		if ( !$layerSet ) {
			$result = [
				'layerset' => null,
				'message' => $this->msg( 'layers-no-layers' )->text()
			];
		} else {
			// Extract canvas dimensions from data for baseWidth/baseHeight
			$data = $layerSet['data'] ?? [];
			$canvasWidth = $data['canvasWidth'] ?? 800;
			$canvasHeight = $data['canvasHeight'] ?? 600;

			// Normalize response format
			$layerSet = [
				'id' => $layerSet['id'],
				'imgName' => $layerSet['imgName'],
				'userId' => $layerSet['userId'],
				'timestamp' => $layerSet['timestamp'],
				'revision' => $layerSet['revision'],
				// getLayerSetByName() returns setName; getLatestLayerSet() and getLayerSet() return name.
				'name' => $layerSet['setName'] ?? $layerSet['name'] ?? null,
				'data' => $data,
				'baseWidth' => $canvasWidth,
				'baseHeight' => $canvasHeight
			];
			$result = [
				'layerset' => $layerSet
			];
		}

		// A new or deleted slide has no set name to look up and no revision history.
		$result['all_layersets'] = $layerSet && $setName !== null ?
			$db->getSetRevisions( $normalizedName, $fileSha1, $setName, $limit ) :
			[];

		// Get named sets for this slide
		$namedSets = $db->getNamedSetsForImage( $normalizedName, $fileSha1 );
		$result['named_sets'] = $namedSets;

		// Preserve boolean values
		$result = $this->protectAuthorMetadata( $this->preserveLayerBooleans( $result ) );

		$this->getResult()->addValue( null, $this->getModuleName(), $result, ApiResult::NO_SIZE_CHECK );
	}

	/**
	 * Preserve boolean values in layer data by converting to integers.
	 * MediaWiki's API result system can drop boolean false values during serialization.
	 * This converts booleans to 0/1 integers which serialize correctly.
	 *
	 * @param array $result The API result array
	 * @return array Result with booleans preserved as integers
	 */
	private function preserveLayerBooleans( array $result ): array {
		if ( isset( $result['layerset']['data'] ) && is_array( $result['layerset']['data'] ) ) {
			// Preserve top-level background settings
			if ( array_key_exists( 'backgroundVisible', $result['layerset']['data'] ) ) {
				$result['layerset']['data']['backgroundVisible'] =
					$result['layerset']['data']['backgroundVisible'] ? 1 : 0;
			}

			// Preserve layer-level boolean properties
			if ( isset( $result['layerset']['data']['layers'] )
				&& is_array( $result['layerset']['data']['layers'] )
			) {
				foreach ( $result['layerset']['data']['layers'] as &$layer ) {
					// Convert boolean properties to integers for proper serialization
					// All boolean properties must be listed here to prevent loss during JSON serialization
					// See docs/POSTMORTEM_BACKGROUND_VISIBILITY_BUG.md for why this is critical.
					// Must match every `=> 'boolean'` entry in
					// ServerSideLayerValidator::ALLOWED_PROPERTIES and
					// LayerDataNormalizer.BOOLEAN_PROPERTIES; enforced by
					// scripts/check-parallel-lists.js.
					$booleanProps = [
						'freeform', 'hoverOnly', 'revealOnHover',
						'visible', 'locked', 'shadow', 'glow', 'textShadow', 'preserveAspectRatio', 'hasArrow',
						'expanded', 'isMultiPath', 'strokeOnly', 'showUnit', 'showBackground',
						'arrowsInside', 'reflexAngle'
					];
					foreach ( $booleanProps as $prop ) {
						if ( array_key_exists( $prop, $layer ) ) {
							$layer[$prop] = $layer[$prop] ? 1 : 0;
						}
					}
				}
				unset( $layer );
			}
		}
		return $result;
	}

	/**
	 * Build a browser-renderable, page-aware image URL for the full-screen viewer.
	 *
	 * For normal web-native images this returns the full-size original URL. For
	 * PDFs and other non-web-native formats (which browsers cannot display in an
	 * <img> element) it returns a rasterized thumbnail of the requested page via
	 * the media handler (e.g. PdfHandler). Returns an empty string if no URL can
	 * be resolved, letting the client fall back to Special:Redirect/file.
	 *
	 * @param mixed $file File object
	 * @param int $page 1-based page number
	 * @param int $pageCount Total pages (1 for single-page files/images)
	 * @return string Image URL, or empty string on failure
	 */
	private function getPageImageUrl( $file, int $page, int $pageCount ): string {
		if ( !$file ) {
			return '';
		}
		$name = method_exists( $file, 'getName' ) ? (string)$file->getName() : '';
		$ext = strtolower( pathinfo( $name, PATHINFO_EXTENSION ) );
		$nonWebFormats = [ 'tif', 'tiff', 'xcf', 'psd', 'ai', 'eps', 'pdf' ];
		$needsRaster = in_array( $ext, $nonWebFormats, true ) || $pageCount > 1;

		// Web-native single-page images: the full-size original renders directly.
		if ( !$needsRaster ) {
			try {
				$url = method_exists( $file, 'getUrl' ) ? (string)$file->getUrl() : '';
				if ( $url !== '' ) {
					return $url;
				}
			} catch ( \Throwable $e ) {
				// fall through to transform
			}
		}

		// Rasterize the requested page to a large thumbnail the browser can show.
		try {
			if ( method_exists( $file, 'transform' ) ) {
				$thumb = $file->transform( [ 'width' => 2048, 'page' => max( 1, $page ) ] );
				if ( $thumb && method_exists( $thumb, 'isError' ) && !$thumb->isError()
					&& method_exists( $thumb, 'getUrl' )
				) {
					$url = (string)$thumb->getUrl();
					if ( $url !== '' ) {
						return $url;
					}
				}
			}
		} catch ( \Throwable $e ) {
			$this->getLogger()->debug( 'getPageImageUrl transform failed: {msg}', [ 'msg' => $e->getMessage() ] );
		}

		return '';
	}

	/** Apply current native author visibility only to response metadata, after rendering. */
	private function protectAuthorMetadata( array $result ): array {
		$groups = [];
		if ( isset( $result['layerset'] ) ) {
			$groups['layerset'] = [ $result['layerset'] ];
		}
		$hasAuthorNames = false;
		foreach ( [ 'all_layersets', 'set_revisions', 'named_sets' ] as $key ) {
			if ( isset( $result[$key] ) ) {
				$groups[$key] = $result[$key];
				$hasAuthorNames = $hasAuthorNames || (bool)$result[$key];
			}
		}
		$fallback = $hasAuthorNames ? $this->msg( 'layers-unknown-user' )->inContentLanguage()->text() : '';
		$groups = LegacyAuthorMetadata::protect( $groups, [
			'userId' => null, 'ls_user_id' => 'ls_user_name', 'latest_user_id' => 'latest_user_name'
		], $fallback );
		foreach ( $groups as $key => $rows ) {
			$result[$key] = $key === 'layerset' ? $rows[0] : $rows;
		}
		return $result;
	}

	/**
	 * Get allowed parameters for this API module
	 *
	 * @return array Array of parameter definitions for filename and layersetid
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
			'layersetid' => [
				ApiBase::PARAM_TYPE => 'integer',
				ApiBase::PARAM_REQUIRED => false,
			],
			'setname' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'sourcewitness' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'exactsource' => [
				ApiBase::PARAM_TYPE => 'boolean',
				ApiBase::PARAM_DFLT => false,
			],
			'archivepreview' => [
				ApiBase::PARAM_TYPE => 'boolean',
				ApiBase::PARAM_DFLT => false,
			],
			'includehistory' => [
				ApiBase::PARAM_TYPE => 'boolean',
				ApiBase::PARAM_DFLT => false,
			],
			'limit' => [
				ApiBase::PARAM_TYPE => 'integer',
				ApiBase::PARAM_REQUIRED => false,
				ApiBase::PARAM_MIN => 1,
				ApiBase::PARAM_MAX => 200,
			],
			'offset' => [
				ApiBase::PARAM_TYPE => 'integer',
				ApiBase::PARAM_REQUIRED => false,
				ApiBase::PARAM_MIN => 0,
			],
			'continue' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'page' => [
				ApiBase::PARAM_TYPE => 'integer',
				ApiBase::PARAM_REQUIRED => false,
				ApiBase::PARAM_DFLT => 1,
				ApiBase::PARAM_MIN => 1,
			],
		];
	}

	/**
	 * Get example messages for this API module
	 *
	 * @return array Array of example API calls with message keys
	 */
	public function getExamplesMessages() {
		return [
			'action=layersinfo&filename=Example.jpg'
				=> 'apihelp-layersinfo-example-1',
			'action=layersinfo&filename=Example.jpg&layersetid=123'
				=> 'apihelp-layersinfo-example-2',
		];
	}

	/**
	 * Resolve the RepoGroup service. Extracted for easier testing/mocking.
	 *
	 * @return mixed RepoGroup instance
	 */
	protected function getRepoGroup() {
		return MediaWikiServices::getInstance()->getRepoGroup();
	}

	/** Read access and media visibility can change, even while a page remains open. */
	protected function protectResponse(): void {
		$this->getMain()->setCacheMode( 'private' );
		$this->getMain()->setCacheMaxAge( 0 );
	}

	/**
	 * @param Title $title Canonical source file title
	 * @param string $sha1 Saved source hash
	 * @param int $page Saved internal page
	 * @param File|null $current Current title lookup, if available
	 * @return File|null The authorized exact source version, including a visible local archive.
	 */
	protected function resolveLegacySource( Title $title, string $sha1, int $page, $current ) {
		$admission = new LegacySearchSourceAdmission( $this->getRepoGroup()->getLocalRepo() );
		return $admission->resolveIncludingForeign( $title, $sha1, $page, $this->getAuthority(), $current );
	}

	/**
	 * @param Title $title
	 * @param string $sha1
	 * @param int $page
	 * @param File $file Requested current file version
	 */
	protected function isExactCurrentLegacySource( Title $title, string $sha1, int $page, $file ): bool {
		return LegacyRowSelection::isCurrentFile( $title, $sha1, $page, $this->getAuthority(), $file );
	}

	/**
	 * Resolve the permission manager service.
	 *
	 * @return PermissionManager
	 */
	protected function getPermissionManager(): PermissionManager {
		return MediaWikiServices::getInstance()->getPermissionManager();
	}

	/**
	 * Resolve the LayersDatabase service. Extracted for easier testing/mocking.
	 *
	 * @return mixed LayersDatabase service instance
	 */
	protected function getLayersDatabase() {
		return MediaWikiServices::getInstance()->get( 'LayersDatabase' );
	}

	/**
	 * Resolve the Layers-specific logger.
	 *
	 * @return \Psr\Log\LoggerInterface Logger instance
	 */
	protected function getLogger(): \Psr\Log\LoggerInterface {
		return MediaWikiServices::getInstance()->get( 'LayersLogger' );
	}

	/**
	 * Get a read database connection.
	 *
	 * @return \Wikimedia\Rdbms\IDatabase Database connection
	 */
	protected function getDB(): \Wikimedia\Rdbms\IDatabase {
		return MediaWikiServices::getInstance()->getConnectionProvider()->getReplicaDatabase();
	}

	/**
	 * Build a Title object for the provided filename. Extracted for easier testing.
	 *
	 * @param string $filename
	 * @return Title|null
	 */
	protected function getTitleFromFilename( string $filename ) {
		return Title::makeTitleSafe( NS_FILE, $filename );
	}

	/**
	 * Create a RateLimiter instance.
	 *
	 * Factory method extracted for easier testing/mocking.
	 *
	 * @return RateLimiter
	 */
	protected function createRateLimiter(): RateLimiter {
		return new RateLimiter();
	}
}
