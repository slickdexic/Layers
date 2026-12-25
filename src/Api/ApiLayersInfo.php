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
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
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
		if ( !$file || !$file->exists() ) {
			$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
		}

		// Use DB key form for consistency with ApiLayersSave
		// This ensures layers saved on foreign files can be loaded correctly
		$normalizedName = $title->getDBkey();

		// Capture original image dimensions for client-side scaling.
		// For multi-page files (PDF) each page can have distinct dimensions,
		// so resolve the requested page and read page-specific dimensions.
		$page = $this->resolvePageParam( $file, $requestedPage );
		$pageCount = $this->getPageCount( $file );
		$origWidth = (int)$file->getWidth( $page );
		$origHeight = (int)$file->getHeight( $page );

		$db = $this->getLayersDatabase();

		// Verify database schema exists
		if ( !$db->isSchemaReady() ) {
			$this->dieWithError(
				[ LayersConstants::ERROR_DB, 'Layer tables missing. Please run maintenance/update.php' ],
				'dbschema-missing'
			);
		}

		$fileSha1 = $this->getFileSha1( $file, $normalizedName );

		// SHA1 mismatch fallback: for foreign files, the SHA1 may have been
		// saved before InstantCommons support was added. Try to find the
		// actual SHA1 used in the database.
		if ( $setName && $this->isForeignFile( $file ) ) {
			$storedSha1 = $db->findSetSha1( $normalizedName, $setName, $page );
			if ( $storedSha1 !== null && $storedSha1 !== $fileSha1 ) {
				$this->getLogger()->info( 'Layers info: SHA1 mismatch, using stored value', [
					'imgName' => $normalizedName,
					'setName' => $setName,
					'expectedSha1' => $fileSha1,
					'storedSha1' => $storedSha1
				] );
				$fileSha1 = $storedSha1;
			}
		}

		if ( $layerSetId ) {
			// Get specific layer set by ID
			$layerSet = $db->getLayerSet( $layerSetId );
			if ( !$layerSet ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			if ( str_replace( ' ', '_', (string)( $layerSet['imgName'] ?? '' ) ) !== $normalizedName ) {
				$this->dieWithError( LayersConstants::ERROR_LAYERSET_NOT_FOUND, 'setnotfound' );
			}

			// Enrich with base dimensions to allow correct scaling by clients
			if ( is_array( $layerSet ) ) {
				$layerSet['baseWidth'] = $origWidth;
				$layerSet['baseHeight'] = $origHeight;
			}

			$result = [
				'layerset' => $layerSet
			];

			// Include the revision history for the set this revision belongs to so
			// the client's revision selector reflects the loaded revision's set
			// rather than a stale list from a previously-viewed set.
			$loadedSetName = (string)( $layerSet['name'] ?? '' );
			$loadedPage = (int)( $layerSet['page'] ?? $page );
			$setRevisions = $db->getSetRevisions(
				$normalizedName, $fileSha1, $loadedSetName, $limit, $loadedPage
			);
			$result['all_layersets'] = $this->enrichWithUserNames( $setRevisions );
		} elseif ( $setName !== null && $setName !== '' ) {
			// Get specific named set
			$layerSet = $db->getLayerSetByName( $normalizedName, $fileSha1, $setName, $page );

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
			$setRevisions = $db->getSetRevisions( $normalizedName, $fileSha1, $setName, $limit, $page );
			$setRevisions = $this->enrichWithUserNames( $setRevisions );
			$result['set_revisions'] = $setRevisions;
		} else {
			// No set requested: use whatever this image's most recent set is called.
			// No particular name is assumed to exist.
			$layerSet = $db->getLatestLayerSet( $normalizedName, $fileSha1, null, $page );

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
					]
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
					$allLayerSets = $db->getSetRevisions( $normalizedName, $fileSha1, $currentSetName, $limit, $page );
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
						]
					);
					if ( count( $allLayerSets ) > $limit ) {
						$allLayerSets = array_slice( $allLayerSets, 0, $limit );
					}
				}
			}
			$allLayerSets = $this->enrichWithUserNames( $allLayerSets );
			$result['all_layersets'] = $allLayerSets;
		}

		// Always include named_sets summary (except for specific layersetid lookup)
		if ( !$layerSetId ) {
			$namedSets = $db->getNamedSetsForImage( $normalizedName, $fileSha1, $page );
			$namedSets = $this->enrichNamedSetsWithUserNames( $namedSets );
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
			$result['pagesWithLayers'] = $db->getPagesWithLayers( $normalizedName, $fileSha1 );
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

		// Preserve boolean values in layer data (MediaWiki API drops false values)
		$result = $this->preserveLayerBooleans( $result );

		// Use NO_SIZE_CHECK flag to allow large layer sets (e.g., with embedded base64 images)
		// Without this, MediaWiki API may reject responses > 8KB
		$this->getResult()->addValue( null, $this->getModuleName(), $result, ApiResult::NO_SIZE_CHECK );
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
			$this->enrichWithUserNames( $db->getSetRevisions( $normalizedName, $fileSha1, $setName, $limit ) ) :
			[];

		// Get named sets for this slide
		$namedSets = $db->getNamedSetsForImage( $normalizedName, $fileSha1 );
		$namedSets = $this->enrichNamedSetsWithUserNames( $namedSets );
		$result['named_sets'] = $namedSets;

		// Preserve boolean values
		$result = $this->preserveLayerBooleans( $result );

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

	/**
	 * Enrich layer set rows with user names (delegates to generic helper)
	 *
	 * @param array $rows Array of layer set rows
	 * @return array Enriched rows
	 */
	private function enrichWithUserNames( array $rows ): array {
		return $this->enrichRowsWithUserNames( $rows, 'ls_user_id', 'ls_user_name' );
	}

	/**
	 * Enrich named sets summary with user names (delegates to generic helper)
	 *
	 * @param array $namedSets Array of named set summaries
	 * @return array Enriched named sets
	 */
	private function enrichNamedSetsWithUserNames( array $namedSets ): array {
		return $this->enrichRowsWithUserNames( $namedSets, 'latest_user_id', 'latest_user_name' );
	}

	/**
	 * Generic helper to enrich rows with user names by batch-loading from UserFactory
	 *
	 * @param array $rows Array of associative arrays containing user IDs
	 * @param string $userIdField Key name for the user ID field in each row
	 * @param string $userNameField Key name for the user name field to populate
	 * @return array Enriched rows with user names added
	 */
	private function enrichRowsWithUserNames(
		array $rows,
		string $userIdField,
		string $userNameField
	): array {
		if ( empty( $rows ) ) {
			return $rows;
		}

		try {
			// Collect all unique user IDs
			$userIds = [];
			foreach ( $rows as $row ) {
				$userId = (int)( $row[$userIdField] ?? 0 );
				if ( $userId > 0 ) {
					$userIds[] = $userId;
				}
			}

			// Batch load user names via UserFactory (not raw user table)
			$users = [];
			if ( !empty( $userIds ) ) {
				$userIds = array_unique( $userIds );
				$userFactory = MediaWikiServices::getInstance()->getUserFactory();
				foreach ( $userIds as $uid ) {
					$user = $userFactory->newFromId( $uid );
					$user->load();
					if ( $user->isRegistered() ) {
						$users[$uid] = $user->getName();
					}
				}
			}

			// Apply user names; use i18n fallback for unknown users
			$fallback = $this->msg( 'layers-unknown-user' )->inContentLanguage()->text();
			foreach ( $rows as &$row ) {
				$userId = (int)( $row[$userIdField] ?? 0 );
				$row[$userNameField] = $users[$userId] ?? $fallback;
			}
			unset( $row );
		} catch ( \Throwable $e ) {
			$this->getLogger()->warning(
				'Failed to batch load user names: ' . $e->getMessage()
			);
		}

		return $rows;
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
