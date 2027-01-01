<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Api\Traits\AuditTrailTrait;
use MediaWiki\Extension\Layers\Api\Traits\CacheInvalidationTrait;
use MediaWiki\Extension\Layers\Api\Traits\ForeignFileHelperTrait;
use MediaWiki\Extension\Layers\Api\Traits\LayersApiHelperTrait;
use MediaWiki\Extension\Layers\Api\Traits\LayerSaveGuardsTrait;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Revision\LayerLinkTargets;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\Extension\Layers\Validation\ColorValidator;
use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
use MediaWiki\MediaWikiServices;
use MediaWiki\Title\Title;
use Psr\Log\LoggerInterface;

/**
 * API module for saving layer data to a MediaWiki file.
 *
 * This module provides a secure endpoint for persisting non-destructive image annotations.
 * It implements a defense-in-depth security model with multiple validation layers:
 *
 * SECURITY ARCHITECTURE:
 * 1. Authentication & Authorization: Requires 'editlayers' right and CSRF token
 * 2. Input Validation: Multi-stage validation of filename, data size, JSON structure
 * 3. Rate Limiting: Prevents abuse via MediaWiki's rate limiter system
 * 4. Data Sanitization: ServerSideLayerValidator enforces strict property whitelists
 * 5. Database Safety: Transaction retry logic with exponential backoff
 * 6. Error Handling: Generic error messages to prevent information disclosure
 *
 * WORKFLOW:
 * 1. Check user permissions ('editlayers' right)
 * 2. Verify database schema is ready
 * 3. Sanitize and validate setname (prevents path traversal, XSS)
 * 4. Validate filename exists in MediaWiki file namespace
 * 5. Check payload size against configured limit
 * 6. Parse and validate JSON structure
 * 7. Run comprehensive layer data validation (40+ field types)
 * 8. Check rate limits to prevent abuse
 * 9. Verify target file exists and extract metadata
 * 10. Save to database with automatic revision incrementing
 * 11. Return success response with new layer set ID
 *
 * DATA MODEL:
 * Client sends: JSON array of layer objects (see data model in copilot-instructions.md)
 * Server stores: Wrapped structure { revision, schema: 1, created, layers: [] }
 *
 * CONFIGURATION:
 * - $wgLayersMaxBytes: Maximum JSON payload size (default 2MB)
 * - $wgLayersMaxLayerCount: Maximum layers per set (default 100)
 * - $wgRateLimits['editlayers-save']: Rate limit configuration
 *
 * ERROR HANDLING:
 * All errors return i18n message keys for consistent client-side display.
 * Internal error details are logged but never exposed to clients (security).
 *
 * @see https://www.mediawiki.org/wiki/Extension:Layers
 * @see ServerSideLayerValidator for validation rules
 * @see LayersDatabase::saveLayerSet() for persistence logic
 */
class ApiLayersSave extends ApiBase {
	use AuditTrailTrait;
	use CacheInvalidationTrait;
	use ForeignFileHelperTrait;
	use LayersApiHelperTrait;
	use LayerSaveGuardsTrait;

	/**
	 * Maximum recursion depth for JSON decoding to prevent stack overflow
	 */
	private const JSON_DECODE_MAX_DEPTH = 512;

	/** @var LoggerInterface|null */
	private ?LoggerInterface $logger = null;

	/**
	 * Decode only supported save containers; malformed input must never clear a set.
	 *
	 * Keep JSON objects distinct from arrays until the container has been checked.
	 * Associative decoding alone collapses both {} and [] to an empty PHP array.
	 *
	 * @param string $data Size-checked JSON request data
	 * @return array Legacy layer list or envelope with a layers list
	 */
	private function parseSavePayload( string $data ): array {
		try {
			$decoded = json_decode( $data, false, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
		} catch ( \JsonException $e ) {
			$this->dieWithError( LayersConstants::ERROR_JSON_PARSE, 'invalidjson' );
		}

		$layers = $decoded instanceof \stdClass ? ( $decoded->layers ?? null ) : $decoded;
		if ( !is_array( $layers ) ) {
			$this->dieWithError(
				[ LayersConstants::ERROR_VALIDATION_FAILED,
					'Expected a JSON array of layer objects or an object containing a layers array.' ],
				'validationfailed'
			);
		}
		foreach ( $layers as $layer ) {
			if ( !$layer instanceof \stdClass ) {
				$this->dieWithError(
					[ LayersConstants::ERROR_VALIDATION_FAILED, 'Each layer must be a JSON object.' ],
					'validationfailed'
				);
			}
		}

		// Existing validators expect associative arrays, including nested properties.
		// Release the typed tree before decoding into that established representation.
		unset( $decoded, $layers, $layer );
		return json_decode( $data, true, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
	}

	/**
	 * Shared validation pipeline for save operations.
	 *
	 * Both execute() and executeSlideSave() share the same validation steps:
	 * schema check, size limit, JSON parse, layer validation, rate limiting.
	 * This method extracts that shared logic to ensure consistency.
	 *
	 * @param \MediaWiki\User\User $user Current authenticated user
	 * @param array $params Extracted API request parameters
	 * @return array{
	 *     db: \MediaWiki\Extension\Layers\Database\LayersDatabase,
	 *     sanitizedData: array,
	 *     layerCount: int,
	 *     backgroundSettings: array,
	 *     rawData: array,
	 *     setName: string
	 * }
	 * @throws ApiUsageException On any validation failure
	 */
	private function validateAndParseLayers( $user, array $params ): array {
		$db = $this->getLayersDatabase();

		if ( !$db->isSchemaReady() ) {
			$this->dieWithError(
				[ LayersConstants::ERROR_DB, 'Layer tables missing. Please run maintenance/update.php' ],
				'dbschema-missing'
			);
		}
		$this->requireSharedSetsWritable( $db );

		$data = $params['data'];
		// Only an omitted/empty name requests recency resolution. Never redirect
		// a malformed explicit identifier to a different, sanitized or latest set.
		$rawSetName = isset( $params['setname'] ) ? (string)$params['setname'] : null;
		if ( SetNameResolver::hasExplicitName( $rawSetName ) &&
			!SetNameSanitizer::isCanonical( $rawSetName )
		) {
			$this->dieWithError( LayersConstants::ERROR_INVALID_SETNAME, 'invalidsetname' );
		}
		$setName = $rawSetName ?? '';

		// Size limit check
		$maxBytes = (int)$this->getConfig()->get( 'LayersMaxBytes' );
		if ( strlen( $data ) > $maxBytes ) {
			$this->dieWithError( LayersConstants::ERROR_DATA_TOO_LARGE, 'datatoolarge' );
		}

		$rawData = $this->parseSavePayload( $data );

		// Handle both old and new data formats
		$layersData = [];
		$backgroundSettings = [];

		if ( isset( $rawData['layers'] ) && is_array( $rawData['layers'] ) ) {
			$layersData = $rawData['layers'];
			$backgroundSettings = [
				'backgroundVisible' => isset( $rawData['backgroundVisible'] )
					? (bool)$rawData['backgroundVisible'] : true,
				'backgroundOpacity' => isset( $rawData['backgroundOpacity'] )
					? max( 0.0, min( 1.0, (float)$rawData['backgroundOpacity'] ) ) : 1.0
			];
		} elseif ( is_array( $rawData ) && !isset( $rawData['layers'] ) ) {
			$layersData = $rawData;
		}

		// Legacy layer sets must refuse any layer carrying link (links are for page-owned drawings only)
		foreach ( $layersData as $layer ) {
			if ( is_array( $layer ) &&
				( array_key_exists( 'link', $layer ) || LayerLinkTargets::rawPhrases( $layer )->valid() )
			) {
				$this->dieWithError( 'layers-link-page-drawings-only', 'link-page-drawings-only' );
			}
		}

		// Validate layers
		$validator = new ServerSideLayerValidator();
		$validationResult = $validator->validateLayers( $layersData );

		if ( !$validationResult->isValid() ) {
			$errors = implode( '; ', $validationResult->getErrors() );
			$this->dieWithError( [ LayersConstants::ERROR_VALIDATION_FAILED, $errors ], 'validationfailed' );
		}

		$sanitizedData = $validationResult->getData();
		$layerCount = count( $sanitizedData );

		if ( $validationResult->hasWarnings() ) {
			$warnings = implode( '; ', $validationResult->getWarnings() );
			$this->getLogger()->warning(
				'Layers validation warnings: {warnings}',
				[ 'warnings' => $warnings ]
			);
		}

		// Rate limiting
		$rateLimiter = $this->createRateLimiter();
		$this->enforceLayerLimits( $rateLimiter, $sanitizedData, $layerCount );
		if ( !$rateLimiter->checkRateLimit( $user, 'save' ) ) {
			$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
		}

		return [
			'db' => $db,
			'sanitizedData' => $sanitizedData,
			'layerCount' => $layerCount,
			'backgroundSettings' => $backgroundSettings,
			'rawData' => $rawData,
			'setName' => $setName,
			'rateLimiter' => $rateLimiter,
		];
	}

	/**
	 * Main execution function for the layerssave API endpoint.
	 *
	 * Implements a comprehensive validation pipeline with defense-in-depth security:
	 * - Permission checks (editlayers right + CSRF token via needsToken())
	 * - Input sanitization (setname, filename, data)
	 * - Size limits (payload bytes, layer count)
	 * - Rate limiting (prevent abuse)
	 * - Schema validation (strict property whitelists)
	 * - Database integrity (retry logic for conflicts)
	 *
	 * SECURITY NOTES:
	 * - All validation errors use i18n keys (never expose internal details)
	 * - Exceptions are caught and logged server-side with full context
	 * - Clients receive generic 'layers-save-failed' on unexpected errors
	 * - This prevents information disclosure attacks
	 *
	 * @throws \MediaWiki\Api\ApiUsageException When user lacks permission or data is invalid
	 */
	public function execute() {
		// Get authenticated user and request parameters
		// MediaWiki guarantees $user is valid (anonymous or logged in)
		$user = $this->getUser();
		$params = $this->extractRequestParams();
		$requestedFilename = $params['filename'] ?? null;
		$slidename = $params['slidename'] ?? null;

		// SECURITY: Verify user has editlayers permission
		// This throws ApiUsageException if user lacks the right
		// CSRF token is automatically checked by needsToken() return value
		$this->checkUserRightsAny( 'editlayers' );

		if ( !empty( $params['createonly'] ) && ( $slidename === null || $slidename === '' ) ) {
			$this->dieWithError( [ 'apierror-missingparam', 'slidename' ], 'missingparam' );
		}

		// Handle slide saves (slidename parameter)
		if ( $slidename !== null && $slidename !== '' ) {
			// Validate slidename for security and consistency
			$validator = new SlideNameValidator();
			if ( !$validator->isValid( $slidename ) ) {
				$this->dieWithError( 'layers-invalid-slidename', 'invalidslidename' );
			}
			$this->executeSlideSave( $user, $params, $slidename );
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
			$this->executeSlideSave( $user, $params, $slidename );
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
			// VALIDATION: Ensure filename resolves to a valid File namespace title
			// Title::newFromText normalizes and validates the format, but does not require
			// the file page to exist locally. This allows saving layers on files served
			// from shared repositories (e.g., Wikimedia Commons remotes).
			$fileName = $requestedFilename;
			$title = Title::newFromText( $fileName, NS_FILE );
			if ( !$title || $title->getNamespace() !== NS_FILE ) {
				$this->dieWithError( LayersConstants::ERROR_INVALID_FILENAME, 'invalidfilename' );
			}

			// Use DB key form for database operations
			// This ensures consistency (spaces -> underscores) across save/load paths
			$fileDbKey = $title->getDBkey();
			if ( $fileDbKey === '' ) {
				$this->dieWithError( LayersConstants::ERROR_INVALID_FILENAME, 'invalidfilename' );
			}

			// SECURITY: 'editlayers' is a global right; also gate on the per-title
			// 'edit' permission so protection and read restrictions are honoured.
			$this->requireTitleEditPermission( $title );

			// Shared validation: schema check, size limit, JSON parse, layer validation, rate limiting
			$validated = $this->validateAndParseLayers( $user, $params );
			$db = $validated['db'];
			$sanitizedData = $validated['sanitizedData'];
			$backgroundSettings = $validated['backgroundSettings'];
			$setName = $validated['setName'];
			$rateLimiter = $validated['rateLimiter'];

			$this->getLogger()->debug(
				'ApiLayersSave: sanitized setName={setName}, filename={fileName}',
				[ 'setName' => $setName, 'fileName' => $fileName ]
			);

			// FILE VERIFICATION: Ensure target file exists and is accessible
			// RepoGroup handles both local and foreign (wikimedia commons) files
			// This is a secondary check after Title validation
			$repoGroup = $this->getRepoGroup();
			$file = $repoGroup->findFile( $title );
			if ( !$file || !$file->exists() ) {
				$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
			}

			// Resolve the target page (1-based). For multi-page files (e.g. PDFs)
			// each page has its own layer sets and its own canvas dimensions.
			// For images and single-page files this is always 1.
			$page = $this->resolvePageParam( $file, (int)( $params['page'] ?? 1 ) );
			$sha1 = $this->getFileSha1( $file, $fileDbKey );
			$openingHash = $params['sourcesha1'] ?? null;
			$openingWitness = $params['sourcewitness'] ?? null;
			if ( ( $openingHash !== null && ( !preg_match( '/\A(?:[0-9a-z]{31}|[0-9a-f]{40})\z/', $openingHash ) ||
				!hash_equals( $sha1, $openingHash ) ) ) ||
				!$this->matchesLegacyOpeningWitness( $file, $openingWitness ) ||
				!$this->isExactCurrentLegacySource( $title, $sha1, $page, $file ) ) {
				$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
			}

			$imgWidth = (int)$file->getWidth( $page );
			$imgHeight = (int)$file->getHeight( $page );
			$this->enforceImageSizeLimit( $rateLimiter, $imgWidth, $imgHeight );

			// Extract file metadata for database association
			// SHA1: Ensures layers are associated with specific file version
			// MIME: Allows future filtering (e.g., only allow layers on images)
			// If file is replaced, SHA1 changes, creating logical separation
			// Uses ForeignFileHelperTrait::getFileSha1() for consistent foreign file handling
			$mimeType = $file->getMimeType();

			// Log file metadata for debugging (especially for foreign files)
			$isForeign = $this->isForeignFile( $file );
			$this->getLogger()->info( 'Layers: File metadata', [
				'filename' => $fileDbKey,
				'sha1' => $sha1 ?: '(empty)',
				'sha1Length' => strlen( $sha1 ),
				'mime' => $mimeType,
				'isForeign' => $isForeign ? 'yes' : 'no',
				'fileClass' => get_class( $file )
			] );

			$imgMetadata = [
				'mime' => $mimeType,
				'sha1' => $sha1,
				'page' => $page,
			];

			// An unnamed save targets whatever set this page currently has, so a file
			// whose only set is called "001" keeps saving into "001" instead of
			// silently sprouting a second set under the configured seed name.
			if ( $setName === '' ) {
				$setName = SetNameResolver::latestName( $db, $fileDbKey, $sha1, $page )
					?? SetNameSanitizer::getDefaultName( $this->getConfig() );
			}

					// Creating a set is a different cost from updating one: each new set is
					// a new revision series counting against $wgLayersMaxNamedSets, so it
					// gets its own bucket rather than sharing the much looser save budget.
			if ( !$db->namedSetExists( $fileDbKey, $sha1, $setName, $page )
						&& !$rateLimiter->checkRateLimit( $user, 'create' )
					) {
				$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
			}
			// Validation and row selection have finished. Refuse if the upload changed before saving.
			if ( !$this->isExactCurrentLegacySource( $title, $sha1, $page, $file ) ) {
				$this->dieWithError( LayersConstants::ERROR_FILE_NOT_FOUND, 'filenotfound' );
			}
			// - Calculates and stores size for monitoring/limits
			// Returns: new layer set ID (ls_id) or null on failure
			$layerSetId = $db->saveLayerSet(
				$fileDbKey,
				$imgMetadata,
				$sanitizedData,
				$user->getId(),
				$setName,
				$backgroundSettings
			);

			// Build success response
			if ( $layerSetId ) {
				// CACHE INVALIDATION: Purge caches for the file page and pages embedding this file
				// This ensures pages using [[File:X.jpg|layers=on]] will re-render with new layer data
				// instead of showing stale cached content.
				$this->invalidateCachesForFile( $title );

				// AUDIT TRAIL: Create a null edit on the File: page for RC/watchlist visibility
				$this->createAuditTrailEntry( $title, $user, 'save', $setName );

				// Response format matches MediaWiki API conventions
				// Client can use layersetid to fetch this specific revision later
				$resultData = [
					'success' => 1,
					'layersetid' => $layerSetId,
					'result' => 'Success'
				];
				// Add to result under module name ('layerssave')
				// Client access: response.layerssave.layersetid
				$this->getResult()->addValue( null, $this->getModuleName(), $resultData );
			} else {
				// Database operation failed (unlikely after all validation)
				// Possible causes: disk full, connection loss, constraint violation
				$this->dieWithError( LayersConstants::ERROR_SAVE_FAILED, 'savefailed' );
			}
		} catch ( ApiUsageException $e ) {
			throw $e;
		} catch ( \ConfigException $e ) {
			throw $e;
		} catch ( \OverflowException $e ) {
			// Named set limit reached - return specific error for user feedback
			// The exception message contains the i18n key
			$this->dieWithError( $e->getMessage(), 'maxsetsreached' );
		} catch ( \LengthException $e ) {
			// Serialized payload exceeded $wgLayersMaxBytes once wrapped
			$this->dieWithError( $e->getMessage(), 'datatoolarge' );
		} catch ( \Throwable $e ) {
			// GLOBAL EXCEPTION HANDLER: Catch any unexpected errors
			// This catch block is the last line of defense for:
			// - Database exceptions (connection failures, constraint violations)
			// - PHP errors (out of memory, type errors)
			// - Service initialization failures
			// - Any other unexpected conditions

			// SECURITY CRITICAL: Log full details server-side for debugging
			// Uses MediaWiki's PSR-3 logger which:
			// - Routes to configured log handlers (file, syslog, etc.)
			// - Prevents disk exhaustion (respects log rotation policies)
			// - Includes structured context for monitoring/alerting
			// - Never exposed to clients (prevents information disclosure)
			$this->getLogger()->error(
				'Layer save failed: {message}',
				[
					'message' => $e->getMessage(),
					// Full stack trace for debugging
					'exception' => $e,
					'user_id' => $user->getId(),
					'filename' => $fileName
				]
			);

			// SECURITY CRITICAL: Return generic error message to client
			// NEVER expose:
			// - Database schema details (table names, column names)
			// - File paths (reveals server structure)
			// - Stack traces (reveals code structure, library versions)
			// - Configuration values
			// Generic message prevents attackers from learning about system internals
			$this->dieWithError( LayersConstants::ERROR_SAVE_FAILED, 'savefailed' );
		}
	}

	/**
	 * Handle slide-specific save requests.
	 *
	 * Slides are stored with imgName='Slide:{name}' and sha1='slide'.
	 *
	 * @param \MediaWiki\User\User $user The current user
	 * @param array $params API request parameters
	 * @param string $slidename The slide name (without 'Slide:' prefix)
	 */
	private function executeSlideSave( $user, array $params, string $slidename ): void {
		try {
			// Shared validation: schema check, size limit, JSON parse, layer validation, rate limiting
			$validated = $this->validateAndParseLayers( $user, $params );
			$db = $validated['db'];
			$sanitizedData = $validated['sanitizedData'];
			$backgroundSettings = $validated['backgroundSettings'];
			$rawData = $validated['rawData'];
			$setName = $validated['setName'];
			$rateLimiter = $validated['rateLimiter'];

			// Extract slide-specific settings from raw data
			$slideSettings = [];
			if ( is_array( $rawData ) && isset( $rawData['layers'] ) ) {
				$slideSettings = [
					'isSlide' => true,
					'canvasWidth' => isset( $rawData['canvasWidth'] )
						? max( 1, min( 7680, (int)$rawData['canvasWidth'] ) ) : 800,
					'canvasHeight' => isset( $rawData['canvasHeight'] )
						? max( 1, min( 4320, (int)$rawData['canvasHeight'] ) ) : 600,
					'backgroundColor' => '#ffffff'
				];
				// Validate and sanitize backgroundColor
				if ( isset( $rawData['backgroundColor'] ) && is_string( $rawData['backgroundColor'] ) ) {
					$bgColor = $rawData['backgroundColor'];
					if ( ColorValidator::isValidColor( $bgColor ) ) {
						$slideSettings['backgroundColor'] = $bgColor;
					}
				}
			}

			// Slides use 'Slide:' prefix for imgName and fixed 'slide' sha1
			$normalizedName = LayersConstants::SLIDE_PREFIX . $slidename;
			$imgMetadata = [
				'mime' => 'application/x-layers-slide',
				'createOnly' => !empty( $params['createonly'] ),
				'sha1' => LayersConstants::TYPE_SLIDE,
			];

			if ( $imgMetadata['createOnly'] ) {
				// Competing creations must use the same initial revision key.
				$setName = SetNameSanitizer::getDefaultName( $this->getConfig() );
			} elseif ( $setName === '' ) {
				$setName = SetNameResolver::latestName(
					$db, $normalizedName, LayersConstants::TYPE_SLIDE
				) ?? SetNameSanitizer::getDefaultName( $this->getConfig() );
			}

			// Creating a slide or a new named slide set is a different cost from
			// updating an existing set: each new slide or new named set is a new
			// revision series, so it gets its own creation bucket rather than
			// sharing the looser save budget.
			if ( !$db->namedSetExists( $normalizedName, LayersConstants::TYPE_SLIDE, $setName )
				&& !$rateLimiter->checkRateLimit( $user, 'create' )
			) {
				$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
			}

			// Merge slide settings into background settings for storage
			$backgroundSettings = array_merge( $backgroundSettings, $slideSettings );

			// Save to database
			$layerSetId = $db->saveLayerSet(
				$normalizedName,
				$imgMetadata,
				$sanitizedData,
				$user->getId(),
				$setName,
				$backgroundSettings
			);

			if ( $layerSetId === 0 && $imgMetadata['createOnly'] ) {
				$this->dieWithError( 'special-slides-name-taken', 'slideexists' );
			}
			if ( $layerSetId ) {
				$this->reindexPagesShowingSlide( $slidename );
				$resultData = [
					'success' => 1,
					'layersetid' => $layerSetId,
					'result' => 'Success'
				];
				$this->getResult()->addValue( null, $this->getModuleName(), $resultData );
			} else {
				$this->dieWithError( LayersConstants::ERROR_SAVE_FAILED, 'savefailed' );
			}
		} catch ( ApiUsageException $e ) {
			throw $e;
		} catch ( \ConfigException $e ) {
			throw $e;
		} catch ( \OverflowException $e ) {
			$this->dieWithError( $e->getMessage(), 'maxsetsreached' );
		} catch ( \LengthException $e ) {
			$this->dieWithError( $e->getMessage(), 'datatoolarge' );
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Slide save failed: {message}', [
				'message' => $e->getMessage(),
				'exception' => $e,
				'user_id' => $user->getId(),
				'slidename' => $slidename
			] );
			$this->dieWithError( LayersConstants::ERROR_SAVE_FAILED, 'savefailed' );
		}
	}

	/**
	 * Factory for RateLimiter to allow overrides in tests.
	 */
	protected function createRateLimiter(): RateLimiter {
		return new RateLimiter();
	}

	/**
	 * Define allowed API parameters with validation rules.
	 *
	 * MediaWiki automatically validates types and required status before execute() runs.
	 *
	 * API CONTRACT:
	 * - filename: Name of file in File: namespace (e.g., "Example.jpg", not "File:Example.jpg")
	 *             MediaWiki normalizes namespace prefixes automatically
	 * - data:     JSON string containing array of layer objects
	 *             Format: '[{"id":"01","type":"text","x":100,"y":50,...}, ...]'
	 *             Server wraps this in structure with revision, schema, created timestamp
	 * - setname:  Optional human-readable label for this layer set revision
	 *             Set names are user-defined; nothing is reserved. When omitted,
	 *             the image's most recently saved set is reused, or a first set
	 *             is seeded from $wgLayersDefaultSetName
	 *             Sanitized to prevent XSS and path traversal
	 * - token:    CSRF token (automatically validated by needsToken())
	 *             Client obtains via mw.Api().postWithToken('csrf', ...)
	 *
	 * SECURITY NOTES:
	 * - MediaWiki validates parameter types
	 * - Additional validation in execute() for each parameter
	 * - Token validation prevents CSRF attacks
	 *
	 * @return array Parameter definitions for MediaWiki API framework
	 */
	public function getAllowedParams() {
		return [
			'filename' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'createonly' => [ ApiBase::PARAM_TYPE => 'boolean' ],
			'slidename' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'data' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => true,
			],
			'setname' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'sourcesha1' => [
				ApiBase::PARAM_TYPE => 'string',
				ApiBase::PARAM_REQUIRED => false,
			],
			'sourcewitness' => [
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
	 * Specify token requirement for CSRF protection.
	 *
	 * Returning 'csrf' tells MediaWiki to:
	 * 1. Require a valid CSRF token in the 'token' parameter
	 * 2. Automatically validate the token before calling execute()
	 * 3. Reject requests with missing, invalid, or expired tokens
	 *
	 * SECURITY: This prevents Cross-Site Request Forgery attacks where
	 * malicious sites try to make requests on behalf of logged-in users.
	 *
	 * CLIENT USAGE:
	 *   var api = new mw.Api();
	 *   api.postWithToken('csrf', {
	 *     action: 'layerssave',
	 *     filename: 'Example.jpg',
	 *     data: JSON.stringify(layersArray)
	 *   });
	 *
	 * The token is automatically fetched and included by mw.Api().
	 *
	 * @return string Type of token required ('csrf' for write operations)
	 */
	public function needsToken() {
		return 'csrf';
	}

	/**
	 * Indicate this module performs write operations.
	 *
	 * Returning true tells MediaWiki that this module:
	 * 1. Modifies server-side data (database writes)
	 * 2. Must be called via POST (not GET) for HTTP semantics
	 * 3. Requires authentication (anonymous users see permission error)
	 * 4. Should not be cached by proxies or browsers
	 * 5. Counts against rate limits
	 *
	 * MediaWiki enforces these restrictions automatically.
	 *
	 * READ-ONLY vs WRITE MODE:
	 * - ApiLayersInfo: isWriteMode() = false (just reads data)
	 * - ApiLayersSave:  isWriteMode() = true (writes to database)
	 *
	 * @return bool True since this module modifies data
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
	 * Provide example API calls for documentation and testing.
	 *
	 * These examples appear on Special:ApiHelp/layerssave and in API docs.
	 * Each example shows:
	 * - Complete API call syntax
	 * - Required parameters
	 * - Data format
	 *
	 * The example shows a minimal layer set with one text layer.
	 * Real-world usage would include more layer properties:
	 * - fontSize, fontFamily, color for text
	 * - stroke, fill, strokeWidth for shapes
	 * - opacity, blendMode for effects
	 * See ServerSideLayerValidator::ALLOWED_PROPERTIES for full field list.
	 *
	 * MESSAGE KEY:
	 * The value 'apihelp-layerssave-example-1' maps to i18n/en.json
	 * for localized example descriptions.
	 *
	 * @return array Array of example API calls with descriptions
	 */
	public function getExamplesMessages() {
		return [
			'action=layerssave&filename=Example.jpg&data=' .
				'[{"id":"1","type":"text","text":"Hello","x":100,"y":50}]&token=123ABC' =>
				'apihelp-layerssave-example-1',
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
	 * Get the repo group service.
	 *
	 * @return mixed
	 */
	protected function getRepoGroup() {
		return MediaWikiServices::getInstance()->getRepoGroup();
	}
}
