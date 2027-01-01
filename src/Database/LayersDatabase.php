<?php

declare( strict_types=1 );

/**
 * Database operations for the Layers extension
 *
 * @file
 * @ingroup Extensions
 */

namespace MediaWiki\Extension\Layers\Database;

use MediaWiki\Config\Config;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Validation\ColorValidator;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use Psr\Log\LoggerInterface;
use Wikimedia\Rdbms\IConnectionProvider;
use Wikimedia\Rdbms\IDatabase;
use Wikimedia\Rdbms\IReadableDatabase;
use Wikimedia\Rdbms\SelectQueryBuilder;

class LayersDatabase {
	private const MAX_CACHE_SIZE = 100;

	/**
	 * Maximum recursion depth for json_decode operations.
	 * Prevents stack overflow on deeply nested JSON structures.
	 */
	private const JSON_DECODE_MAX_DEPTH = 512;

	/** Search reads at most this many sets per file and this many stored bytes in total. */
	private const MAX_SEARCH_SETS = 200;
	private const MAX_SEARCH_BYTES = 16777216;

	/** @var IConnectionProvider */
	private $connectionProvider;
	/** @var \Wikimedia\Rdbms\IDatabase */
	private $dbw;
	/** @var \Wikimedia\Rdbms\IDatabase */
	private $dbr;
	/** @var LoggerInterface */
	private $logger;
	/** @var Config */
	private $config;
	/** @var array */
	private $layerSetCache = [];
	/** @var LayersSchemaManager */
	private $schemaManager;

	public function __construct(
		IConnectionProvider $connectionProvider,
		Config $config,
		LoggerInterface $logger,
		LayersSchemaManager $schemaManager
	) {
		$this->connectionProvider = $connectionProvider;
		$this->config = $config;
		$this->logger = $logger;
		$this->schemaManager = $schemaManager;
	}

	/**
	 * Get write database connection (lazy initialization)
	 *
	 * @return \Wikimedia\Rdbms\IDatabase|null Database connection
	 */
	private function getWriteDb() {
		if ( !$this->dbw ) {
			$this->dbw = $this->connectionProvider->getPrimaryDatabase();
		}
		return $this->dbw;
	}

	/**
	 * Get read database connection (lazy initialization)
	 *
	 * @return \Wikimedia\Rdbms\IDatabase|null Database connection
	 */
	private function getReadDb() {
		if ( !$this->dbr ) {
			$this->dbr = $this->connectionProvider->getReplicaDatabase();
		}
		return $this->dbr;
	}

	public function saveLayerSet(
		string $imgName,
		array $imgMetadata,
		array $layersData,
		int $userId,
		?string $setName = null,
		array $backgroundSettings = []
	): ?int {
		$dbw = $this->getWriteDb();
		if ( !$dbw ) {
			return null;
		}

		$mime = $imgMetadata['mime'] ?? '';
		$sha1 = $imgMetadata['sha1'] ?? '';
		// Page number for multi-page files (PDF). 1-based; single-page files use 1.
		$page = max( 1, (int)( $imgMetadata['page'] ?? 1 ) );
		$normalizedImgName = $this->normalizeImageName( $imgName );

		// A row has to be stored under some name. Only reached when the caller
		// could not resolve one, i.e. this is the first set for the image.
		if ( $setName === null || $setName === '' ) {
			$setName = SetNameSanitizer::getDefaultName( $this->config );
		}

		// Log via injected logger (respects MediaWiki logging configuration)
		$this->logger->debug( 'saveLayerSet: imgName={imgName}, setName={setName}', [
			'imgName' => $imgName,
			'setName' => $setName
		] );

		if ( empty( $normalizedImgName ) || empty( $sha1 ) || $userId <= 0 ) {
			$this->logError( 'Invalid parameters for saveLayerSet', [
				'imgName' => $imgName, 'sha1' => $sha1, 'userId' => $userId
			] );
			return null;
		}

		// P1.1 FIX: Named set limit check moved INSIDE transaction (see below)
		// This prevents race conditions where two concurrent requests could both
		// pass the limit check before either inserts a row.

		$maxRetries = 3;
		// 5 second total timeout
		$maxTotalTimeMs = 5000;
		// Convert nanoseconds to milliseconds
		$startTime = hrtime( true ) / 1e6;

		for ( $retryCount = 0; $retryCount < $maxRetries; $retryCount++ ) {
			// Check total elapsed time to prevent indefinite blocking
			$elapsedMs = ( hrtime( true ) / 1e6 ) - $startTime;
			if ( $elapsedMs >= $maxTotalTimeMs ) {
				$this->logError( 'saveLayerSet timed out after ' . round( $elapsedMs ) . 'ms' );
				return null;
			}

			// Brief backoff to yield to other requests before retry (10ms, 20ms)
			if ( $retryCount > 0 ) {
				usleep( $retryCount * 10000 );
			}
			// ATOMIC_CANCELABLE establishes a savepoint so cancelAtomic() below can
			// actually roll back. Without it an error leaves the transaction aborted
			// on PostgreSQL, which also broke the duplicate-key retry below.
			$dbw->startAtomic( __METHOD__, IDatabase::ATOMIC_CANCELABLE );
			try {
				// P1.1 FIX: Check named set limit INSIDE transaction with FOR UPDATE lock
				// This prevents race conditions where concurrent requests bypass the limit
				$maxSets = (int)$this->config->get( 'LayersMaxNamedSets' );
				$imgNameLookup = $this->buildImageNameLookup( $normalizedImgName );

				// Both slide creation forms reserve revision 1 of the configured seed set.
				// The unique index resolves simultaneous first inserts. A retry must
				// never advance to revision 2, even under snapshot isolation.
				$createOnly = !empty( $imgMetadata['createOnly'] );
				if ( $createOnly && $dbw->selectField(
					'layer_sets', 'ls_id', [ 'ls_img_name' => $imgNameLookup, 'ls_img_sha1' => $sha1 ],
					__METHOD__, [ 'FOR UPDATE' ]
				) ) {
					$dbw->endAtomic( __METHOD__ );
					return 0;
				}

				// Check if this specific set already exists (with lock)
				$setExistsCount = $dbw->selectField(
					'layer_sets',
					'COUNT(*)',
					[
						'ls_img_name' => $imgNameLookup,
						'ls_img_sha1' => $sha1,
						'ls_name' => $setName,
						'ls_page' => $page
					],
					__METHOD__,
					[ 'FOR UPDATE' ]
				);

				// If set doesn't exist, check if we're at the limit
				if ( (int)$setExistsCount === 0 ) {
					$setCount = $dbw->selectField(
						'layer_sets',
						'COUNT(DISTINCT ls_name)',
						[
							'ls_img_name' => $imgNameLookup,
							'ls_img_sha1' => $sha1,
							'ls_page' => $page
						],
						__METHOD__,
						[ 'FOR UPDATE' ]
					);

					if ( (int)$setCount >= $maxSets ) {
						$this->logError( 'Named set limit reached', [
							'imgName' => $normalizedImgName, 'count' => $setCount, 'max' => $maxSets
						] );
						// Let the catch block handle endAtomic, then re-throw
						throw new \OverflowException( 'layers-max-sets-reached' );
					}
				}

				$revision = $createOnly ? 1 :
					$this->getNextRevisionForSet( $normalizedImgName, $sha1, $setName, $dbw, $page );
				$timestamp = $dbw->timestamp();

				$dataStructure = [
					'revision' => $revision,
					// Server-owned metadata survives pruning; never supplied by clients.
					'ownerId' => $revision === 1 ? $userId :
						( $this->getNamedSetOwner( $normalizedImgName, $sha1, $setName, $page ) ?? 0 ),
					'schema' => 1,
					'created' => $timestamp,
					'layers' => $layersData,
					'backgroundVisible' => $backgroundSettings['backgroundVisible'] ?? true,
					'backgroundOpacity' => $backgroundSettings['backgroundOpacity'] ?? 1.0
				];

				// Add slide-specific settings if present (isSlide, canvasWidth, canvasHeight, backgroundColor)
				if ( !empty( $backgroundSettings['isSlide'] ) ) {
					$dataStructure['isSlide'] = true;
					$dataStructure['canvasWidth'] = $backgroundSettings['canvasWidth'] ?? 800;
					$dataStructure['canvasHeight'] = $backgroundSettings['canvasHeight'] ?? 600;
					// This arrives from the API alongside the layer array but bypasses
					// ServerSideLayerValidator, so it is the one colour in the system that
					// would otherwise reach storage unvalidated.
					$dataStructure['backgroundColor'] = ( new ColorValidator() )->sanitizeColor(
						(string)( $backgroundSettings['backgroundColor'] ?? '#ffffff' )
					);
				}

				$jsonBlob = json_encode( $dataStructure, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR );

				$maxAllowedSize = (int)$this->config->get( 'LayersMaxBytes' );
				if ( strlen( $jsonBlob ) > $maxAllowedSize ) {
					$this->logError( "JSON blob size exceeds maximum allowed size" );
					// Let the catch block roll back, then re-throw so the API can
					// report the size limit instead of a generic save failure.
					throw new \LengthException( LayersConstants::ERROR_DATA_TOO_LARGE );
				}

				[ $majorMime, $minorMime ] = explode( '/', $mime, 2 ) + [ '', '' ];

				$row = [
					'ls_img_name' => $normalizedImgName,
					'ls_img_major_mime' => $majorMime,
					'ls_img_minor_mime' => $minorMime,
					'ls_img_sha1' => $sha1,
					'ls_json_blob' => $jsonBlob,
					'ls_user_id' => $userId,
					'ls_timestamp' => $timestamp,
					'ls_revision' => $revision,
					'ls_name' => $setName,
					'ls_page' => $page,
					'ls_size' => strlen( $jsonBlob ),
					'ls_layer_count' => count( $layersData )
				];

				$dbw->insert( 'layer_sets', $row, __METHOD__ );
				$layerSetId = $dbw->insertId();

				// Prune old revisions inside the transaction so failure
				// rolls back the entire save rather than allowing unbounded growth
				$maxRevisions = (int)$this->config->get( 'LayersMaxRevisionsPerSet' );
				$this->pruneOldRevisions( $normalizedImgName, $sha1, $setName, $maxRevisions, $page );

				$dbw->endAtomic( __METHOD__ );

				$this->clearCache( $normalizedImgName );

				return $layerSetId;
			} catch ( \Throwable $e ) {
				// cancelAtomic(), not endAtomic() — endAtomic() marks the section
				// *successfully completed* and commits whatever was already written.
				$dbw->cancelAtomic( __METHOD__ );
				// Re-throw OverflowException so ApiLayersSave can return
				// the correct 'layers-max-sets-reached' error to the client
				if ( $e instanceof \OverflowException || $e instanceof \LengthException ) {
					throw $e;
				}
				if ( $this->isDuplicateKeyError( $e ) ) {
					$this->logError( "Race condition in saveLayerSet, retrying." );
					continue;
				}
				$this->logError( 'Failed to save layer set: ' . $e->getMessage() );
				return null;
			}
		}

		$this->logError( 'Failed to save layer set after multiple retries.' );
		return null;
	}

	/**
	 * Determine whether a caught exception represents a duplicate/unique-key
	 * violation, in a database-agnostic way.
	 *
	 * MediaWiki's rdbms library does not expose a public duplicate-key helper on
	 * the connection object (an earlier `IDatabase::isDuplicateKeyError()` never
	 * existed in supported releases), so we inspect the DBQueryError error code
	 * and message. Known duplicate/unique-constraint codes: MySQL/MariaDB 1062,
	 * SQLite 19 (SQLITE_CONSTRAINT) / 2067 (SQLITE_CONSTRAINT_UNIQUE),
	 * PostgreSQL 23505.
	 *
	 * @param \Throwable $e
	 * @return bool
	 */
	private function isDuplicateKeyError( \Throwable $e ): bool {
		if ( !( $e instanceof \Wikimedia\Rdbms\DBQueryError ) ) {
			return false;
		}
		$errno = (int)( $e->errno ?? 0 );
		if ( in_array( $errno, [ 1062, 19, 2067, 23505 ], true ) ) {
			return true;
		}
		$message = strtolower( $e->getMessage() );
		return strpos( $message, 'duplicate entry' ) !== false
			|| strpos( $message, 'duplicate key' ) !== false
			|| strpos( $message, 'unique constraint' ) !== false;
	}

	/**
	 * Get a layer set by its ID
	 *
	 * @param int $layerSetId Layer set ID
	 * @param bool $includeSource Include the private source hash for authorization checks
	 * @param bool $fresh Read the primary database without reusing the in-process cache
	 * @return ?array Layer set data or null if not found
	 */
	public function getLayerSet( int $layerSetId, bool $includeSource = false, bool $fresh = false ): ?array {
		if ( $layerSetId <= 0 ) {
			return null;
		}

		$cacheKey = 'layerset_' . $layerSetId;
		if ( !$fresh && isset( $this->layerSetCache[$cacheKey] ) ) {
			// Promote to MRU position so array_shift evicts least-recently-used
			$value = $this->layerSetCache[$cacheKey];
			unset( $this->layerSetCache[$cacheKey] );
			$this->layerSetCache[$cacheKey] = $value;
			return $includeSource ? $value : array_diff_key( $value, [ 'imgSha1' => true ] );
		}

		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return null;
		}

		$row = $dbr->selectRow(
			'layer_sets',
			[
				'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_json_blob', 'ls_user_id',
				'ls_timestamp', 'ls_revision', 'ls_name', 'ls_page'
			],
			[ 'ls_id' => $layerSetId ],
			__METHOD__
		);

		if ( !$row ) {
			// Don't cache null results — isset() can't detect them, so they
			// waste cache slots and evict valid entries (LOW-v24-7)
			return null;
		}

		$maxJsonSize = (int)$this->config->get( 'LayersMaxBytes' );
		if ( strlen( $row->ls_json_blob ) > $maxJsonSize ) {
			$this->logError( "JSON blob too large for layer set ID: {$layerSetId}" );
			return null;
		}

		try {
			$jsonData = json_decode( $row->ls_json_blob, true, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
		} catch ( \JsonException $e ) {
			$this->logError( 'Invalid JSON in layer set ID: ' . $layerSetId );
			return null;
		}

		$result = [
			'id' => (int)$row->ls_id,
			'imgName' => $row->ls_img_name,
			'imgSha1' => $row->ls_img_sha1,
			'userId' => (int)$row->ls_user_id,
			'timestamp' => $row->ls_timestamp,
			'revision' => (int)$row->ls_revision,
			'name' => $row->ls_name,
			'page' => (int)$row->ls_page,
			'data' => $jsonData
		];

		$this->addToCache( $cacheKey, $result );
		return $includeSource ? $result : array_diff_key( $result, [ 'imgSha1' => true ] );
	}

	/** Source identity alone, fresh from the primary, for repeated native asset admission. */
	public function getLegacySourceIdentity( int $id ): ?array {
		$db = $this->getWriteDb();
		if ( !$db || $id < 1 ) {
			return null;
		}
		$row = $db->newSelectQueryBuilder()->select( [ 'ls_img_name', 'ls_img_sha1', 'ls_page' ] )
			->from( 'layer_sets' )->where( [ 'ls_id' => $id ] )->caller( __METHOD__ )->fetchRow();
		return $row ? [ 'imgName' => $row->ls_img_name, 'imgSha1' => $row->ls_img_sha1, 'page' => (int)$row->ls_page ] : null;
	}

	/** Select one page's retained export row on the primary, without loading its layer payload. */
	public function getLegacyExportPageIdentity( string $imgName, string $sha1, int $page, ?string $name ): ?array {
		$db = $this->getWriteDb();
		if ( !$db ) {
			throw new \RuntimeException( 'Primary layer database unavailable' );
		}
		$conditions = [ 'ls_img_name' => $this->buildImageNameLookup( $imgName ), 'ls_img_sha1' => $sha1,
			'ls_page' => $page ];
		if ( $name !== null ) {
			$conditions['ls_name'] = $name;
		}
		$row = $db->newSelectQueryBuilder()->select( [ 'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_name',
			'ls_page', 'ls_revision', 'ls_timestamp' ] )->from( 'layer_sets' )->where( $conditions )
			->orderBy( [ $name === null ? 'ls_timestamp DESC' : 'ls_revision DESC', 'ls_id DESC' ] )
			->caller( __METHOD__ )->fetchRow();
		return $row ? self::legacyExportIdentity( $row ) : null;
	}

	/** Fresh retained identities for all contributing export rows, keyed by ID. */
	public function getLegacyExportIdentities( array $ids ): array {
		if ( !$ids ) {
			return [];
		}
		$db = $this->getWriteDb();
		if ( !$db ) {
			throw new \RuntimeException( 'Primary layer database unavailable' );
		}
		$result = $db->newSelectQueryBuilder()->select( [ 'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_name',
			'ls_page', 'ls_revision', 'ls_timestamp' ] )->from( 'layer_sets' )->where( [ 'ls_id' => $ids ] )
			->caller( __METHOD__ )->fetchResultSet();
		$rows = [];
		foreach ( $result as $row ) {
			$rows[(int)$row->ls_id] = self::legacyExportIdentity( $row );
		}
		return $rows;
	}

	/**
	 * Normalize the retained primary row for exact export identity comparison.
	 *
	 * @param \stdClass $row Retained legacy layer set row
	 * @return array Exact row identity and revision metadata
	 */
	private static function legacyExportIdentity( $row ): array {
		return [ 'id' => (int)$row->ls_id, 'imgName' => (string)$row->ls_img_name,
			'imgSha1' => (string)$row->ls_img_sha1, 'name' => (string)$row->ls_name,
			'page' => (int)$row->ls_page, 'revision' => (int)$row->ls_revision, 'timestamp' => (string)$row->ls_timestamp ];
	}

	/**
	 * Read one exact legacy revision for adoption, without cache or JSON normalization.
	 *
	 * Internal data primitive: this does not authorize access. The caller MUST authorize
	 * the owner and source before using or exposing this result, and strictly validate
	 * the retained JSON before adoption. Missing revisions never fall back to latest.
	 *
	 * @param int $layerSetId Exact legacy layer set row ID
	 * @return ?array Raw revision and source metadata, or null when unavailable
	 */
	public function getLayerSetForAdoption( int $layerSetId ): ?array {
		if ( $layerSetId <= 0 ) {
			return null;
		}
		$dbw = $this->getWriteDb();
		if ( !$dbw ) {
			return null;
		}
		$row = $dbw->selectRow(
			'layer_sets',
			[
				'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_img_major_mime', 'ls_img_minor_mime',
				'ls_json_blob', 'ls_user_id', 'ls_timestamp', 'ls_revision', 'ls_name', 'ls_page'
			],
			[ 'ls_id' => $layerSetId ],
			__METHOD__
		);
		if ( !$row || !is_string( $row->ls_json_blob ) ||
			strlen( $row->ls_json_blob ) > (int)$this->config->get( 'LayersMaxBytes' )
		) {
			return null;
		}
		return [
			'id' => (int)$row->ls_id,
			'imgName' => $row->ls_img_name,
			'userId' => (int)$row->ls_user_id,
			'timestamp' => $row->ls_timestamp,
			'revision' => (int)$row->ls_revision,
			'name' => $row->ls_name,
			'page' => (int)$row->ls_page,
			'sha1' => $row->ls_img_sha1,
			'mime' => $row->ls_img_major_mime . '/' . $row->ls_img_minor_mime,
			'json' => $row->ls_json_blob
		];
	}

	/**
	 * Get the latest layer set for an image, optionally filtered by set name
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string|null $setName Optional set name to filter by (e.g., 'Paul', 'default')
	 * @param int $page Page number for multi-page files (1-based)
	 * @param bool $fresh Resolve current retained rows from the primary
	 * @return ?array Layer set data or null if not found
	 */
	public function getLatestLayerSet( string $imgName, string $sha1, ?string $setName = null, int $page = 1,
		bool $fresh = false
	): ?array {
		$this->logDebug( "getLatestLayerSet called: imgName=$imgName, setName=" . ( $setName ?? 'null' ) );

		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return null;
		}

		$conditions = [
			'ls_img_name' => $this->buildImageNameLookup( $imgName ),
			'ls_img_sha1' => $sha1,
			'ls_page' => max( 1, $page )
		];

		// If a specific set name is requested, filter by it
		if ( $setName !== null && $setName !== '' ) {
			$conditions['ls_name'] = $setName;
		}

		$row = $dbr->selectRow(
			'layer_sets',
			[ 'ls_id', 'ls_json_blob', 'ls_user_id', 'ls_timestamp', 'ls_revision', 'ls_name', 'ls_page' ],
			$conditions,
			__METHOD__,
			// Timestamp first because revision numbers restart per set, so ordering
			// by revision alone would pick the most-edited set rather than the newest
			// one when no set name narrows the query. Timestamps have one-second
			// resolution, so the row ID (insertion order) decides saves made within
			// the same second.
			[ 'ORDER BY' => 'ls_timestamp DESC, ls_id DESC' ]
		);

		if ( !$row ) {
			$setNameLog = $setName ?? 'null';
			$this->logDebug( "getLatestLayerSet: no row found for imgName=$imgName, setName=$setNameLog" );
			return null;
		}

		$blobSize = strlen( $row->ls_json_blob );
		$this->logDebug( "getLatestLayerSet: found ls_id=" . $row->ls_id . ", blob size=$blobSize bytes" );

		$maxJsonSize = (int)$this->config->get( 'LayersMaxBytes' );
		if ( $blobSize > $maxJsonSize ) {
			$this->logError( "JSON blob too large for latest layer set: $blobSize > $maxJsonSize" );
			return null;
		}

		try {
			$jsonData = json_decode( $row->ls_json_blob, true, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
		} catch ( \JsonException $e ) {
			$this->logError( 'Invalid JSON in latest layer set' );
			return null;
		}

		return [
			'id' => (int)$row->ls_id,
			'imgName' => $imgName,
			'userId' => (int)$row->ls_user_id,
			'timestamp' => $row->ls_timestamp,
			'revision' => (int)$row->ls_revision,
			'name' => $row->ls_name,
			'page' => (int)$row->ls_page,
			'data' => $jsonData
		];
	}

	/**
	 * Get the next revision number for a specific named set
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string $setName Named set name
	 * @param \Wikimedia\Rdbms\IDatabase $dbw Database connection
	 * @param int $page Page number (1-based)
	 * @return int Next revision number
	 */
	private function getNextRevisionForSet( string $imgName, string $sha1, string $setName, $dbw, int $page = 1 ): int {
		$maxRevision = $dbw->selectField(
			'layer_sets',
			'MAX(ls_revision)',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => max( 1, $page )
			],
			__METHOD__,
			[ 'FOR UPDATE' ]
		);
		return (int)$maxRevision + 1;
	}

	/**
	 * Check if a named set exists for an image
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string $setName Named set name
	 * @param int $page Page number (1-based)
	 * @return bool|null True if exists, false if not found, null on DB error
	 */
	public function namedSetExists( string $imgName, string $sha1, string $setName, ?int $page = 1 ): ?bool {
		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			$this->logError( 'namedSetExists: Database connection unavailable' );
			return null;
		}

		// A null page asks about the whole document, so a document-wide rename
		// cannot collide with the target name on some other page.
		$conds = [
			'ls_img_name' => $this->buildImageNameLookup( $imgName ),
			'ls_img_sha1' => $sha1,
			'ls_name' => $setName
		];
		if ( $page !== null ) {
			$conds['ls_page'] = max( 1, $page );
		}

		$count = $dbr->selectField(
			'layer_sets',
			'COUNT(*)',
			$conds,
			__METHOD__
		);

		return (int)$count > 0;
	}

	/**
	 * Count the number of distinct named sets for an image
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param int $page Page number (1-based)
	 * @return int Number of distinct named sets, or -1 on database error
	 */
	public function countNamedSets( string $imgName, string $sha1, int $page = 1 ): int {
		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			return -1;
		}

		$count = $dbr->selectField(
			'layer_sets',
			'COUNT(DISTINCT ls_name)',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_page' => max( 1, $page )
			],
			__METHOD__
		);

		return (int)$count;
	}

	/**
	 * List the pages of a multi-page file that have at least one layer set.
	 *
	 * Lets the editor mark annotated pages in the page navigator, so a user does
	 * not have to open all 40 pages of a PDF to find the three they annotated.
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param bool $fresh Use the primary for source-bound reads
	 * @return int[] Sorted, unique 1-based page numbers
	 */
	public function getPagesWithLayers( string $imgName, string $sha1, bool $fresh = false ): array {
		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return [];
		}

		$res = $dbr->select(
			'layer_sets',
			'DISTINCT ls_page',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1
			],
			__METHOD__,
			[ 'ORDER BY' => 'ls_page ASC' ]
		);

		$pages = [];
		foreach ( $res as $row ) {
			$pages[] = (int)$row->ls_page;
		}

		return $pages;
	}

	/**
	 * Count revisions for a specific named set
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string $setName Named set name
	 * @param int $page Page number (1-based)
	 * @return int Number of revisions, or -1 on database error
	 */
	public function countSetRevisions( string $imgName, string $sha1, string $setName, int $page = 1 ): int {
		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			return -1;
		}

		$count = $dbr->selectField(
			'layer_sets',
			'COUNT(*)',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => max( 1, $page )
			],
			__METHOD__
		);

		return (int)$count;
	}

	/**
	 * Get all named sets for an image with summary information
	 *
	 * Uses a two-query approach for clarity and maintainability:
	 * 1. Get aggregates per named set (count, max revision, max timestamp)
	 * 2. Fetch the latest revision row to get the user_id
	 *
	 * This approach is clearer than a self-join with correlated subquery,
	 * and performs well since each image typically has ≤15 named sets.
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param int $page Page number (1-based)
	 * @param bool $fresh Use the primary for source-bound reads
	 * @return array Array of named set summaries
	 */
	public function getNamedSetsForImage( string $imgName, string $sha1, int $page = 1, bool $fresh = false ): array {
		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return [];
		}

		$imgNameLookup = $this->buildImageNameLookup( $imgName );
		$page = max( 1, $page );

		// Query 1: Get aggregates per named set
		$aggregates = $dbr->select(
			'layer_sets',
			[
				'ls_name',
				'revision_count' => 'COUNT(*)',
				'latest_revision' => 'MAX(ls_revision)',
				'latest_timestamp' => 'MAX(ls_timestamp)',
			],
			[
				'ls_img_name' => $imgNameLookup,
				'ls_img_sha1' => $sha1,
				'ls_page' => $page
			],
			__METHOD__,
			[
				'GROUP BY' => 'ls_name',
				'ORDER BY' => 'MAX(ls_timestamp) DESC'
			]
		);

		// Collect set names and their latest revisions for batch lookup
		$setRevisionPairs = [];
		$aggregateData = [];
		foreach ( $aggregates as $row ) {
			$setName = $row->ls_name ?? LayersConstants::DEFAULT_SET_NAME;
			$latestRevision = (int)$row->latest_revision;
			$setRevisionPairs[] = [
				'ls_img_name' => $imgNameLookup,
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => $page,
				'ls_revision' => $latestRevision
			];
			$aggregateData[$setName] = [
				'name' => $setName,
				'revision_count' => (int)$row->revision_count,
				'latest_revision' => $latestRevision,
				'latest_timestamp' => $row->latest_timestamp,
				'latest_user_id' => 0
			];
		}

		// Query 2: Batch fetch all user IDs in a single query
		if ( count( $setRevisionPairs ) > 0 ) {
			// Build OR conditions for batch lookup
			$orConditions = [];
			foreach ( $setRevisionPairs as $pair ) {
				$orConditions[] = $dbr->makeList( $pair, IDatabase::LIST_AND );
			}

			$userRows = $dbr->select(
				'layer_sets',
				[ 'ls_name', 'ls_revision', 'ls_user_id' ],
				[ $dbr->makeList( $orConditions, IDatabase::LIST_OR ) ],
				__METHOD__
			);

			// Map user IDs back to aggregates
			foreach ( $userRows as $userRow ) {
				$setName = $userRow->ls_name ?? LayersConstants::DEFAULT_SET_NAME;
				if ( isset( $aggregateData[$setName] ) ) {
					$aggregateData[$setName]['latest_user_id'] = (int)$userRow->ls_user_id;
				}
			}
		}

		return array_values( $aggregateData );
	}

	/**
	 * Get revision history for a specific named set
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string $setName Named set name
	 * @param int $limit Maximum number of revisions to return
	 * @param int $page Page number (1-based)
	 * @param bool $fresh Use the primary for source-bound reads
	 * @return array Array of revision summaries
	 */
	public function getSetRevisions(
		string $imgName, string $sha1, string $setName, int $limit = 50, int $page = 1, bool $fresh = false
	): array {
		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return [];
		}

		$limit = max( 1, min( $limit, 200 ) );

		$result = $dbr->select(
			'layer_sets',
			[ 'ls_id', 'ls_revision', 'ls_timestamp', 'ls_user_id', 'ls_layer_count' ],
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => max( 1, $page )
			],
			__METHOD__,
			[
				'ORDER BY' => 'ls_revision DESC',
				'LIMIT' => $limit
			]
		);

		$revisions = [];
		foreach ( $result as $row ) {
			$revisions[] = [
				'ls_id' => (int)$row->ls_id,
				'ls_revision' => (int)$row->ls_revision,
				'ls_timestamp' => $row->ls_timestamp,
				'ls_user_id' => (int)$row->ls_user_id,
				'ls_layer_count' => (int)$row->ls_layer_count
			];
		}

		return $revisions;
	}

	/**
	 * Prune old revisions for a named set, keeping only the most recent ones
	 *
	 * @param string $imgName Image name
	 * @param string $sha1 Image SHA1 hash
	 * @param string $setName Named set name
	 * @param int $keepCount Number of revisions to keep
	 * @param int $page Page number (1-based)
	 * @return int Number of revisions deleted
	 */
	public function pruneOldRevisions(
		string $imgName, string $sha1, string $setName, int $keepCount, int $page = 1
	): int {
		$dbw = $this->getWriteDb();
		if ( !$dbw ) {
			return 0;
		}

		$keepCount = max( 1, $keepCount );
		$page = max( 1, $page );

		// Get IDs of revisions to keep (most recent N)
		$keepIds = $dbw->selectFieldValues(
			'layer_sets',
			'ls_id',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => $page
			],
			__METHOD__,
			[
				'ORDER BY' => 'ls_revision DESC',
				'LIMIT' => $keepCount
			]
		);

		if ( empty( $keepIds ) ) {
			return 0;
		}

		// Validate keepIds contains only integers (defensive, since they come from our own query)
		$safeKeepIds = array_map( 'intval', $keepIds );
		if ( empty( $safeKeepIds ) ) {
			return 0;
		}

		// Delete all revisions for this set that are NOT in the keep list
		// Using raw condition with makeList is safe here because:
		// 1. $safeKeepIds are integers validated above
		// 2. makeList() properly escapes values for SQL
		$dbw->delete(
			'layer_sets',
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => $page,
				'ls_id NOT IN (' . $dbw->makeList( $safeKeepIds ) . ')'
			],
			__METHOD__
		);

		$deleted = $dbw->affectedRows();
		if ( $deleted > 0 ) {
			$this->logger->info( 'Pruned old revisions', [
				'imgName' => $imgName,
				'setName' => $setName,
				'deleted' => $deleted,
				'kept' => count( $keepIds )
			] );
		}

		return $deleted;
	}

	public function getLayerSetsForImageWithOptions( string $imgName, string $sha1, array $options = [],
		bool $fresh = false
	): array {
		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			return [];
		}

		$queryOptions = $this->buildSafeQueryOptions( $options );
		$includeData = !empty( $options['includeData'] );
		$page = max( 1, (int)( $options['page'] ?? 1 ) );

		$fields = [ 'ls_id', 'ls_revision', 'ls_name', 'ls_page', 'ls_user_id', 'ls_timestamp' ];
		if ( $includeData ) {
			$fields[] = 'ls_json_blob';
		}

		$result = $dbr->select(
			'layer_sets',
			$fields,
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_page' => $page
			],
			__METHOD__,
			$queryOptions
		);

		$layerSets = [];
		foreach ( $result as $row ) {
			$layerSet = [
				'ls_id' => (int)$row->ls_id,
				'ls_revision' => (int)$row->ls_revision,
				'ls_name' => $row->ls_name,
				'ls_page' => (int)$row->ls_page,
				'ls_user_id' => (int)$row->ls_user_id,
				'ls_timestamp' => $row->ls_timestamp
			];
			if ( $includeData ) {
				$layerSet['ls_json_blob'] = $row->ls_json_blob;
			}
			$layerSets[] = $layerSet;
		}
		return $layerSets;
	}

	public function getLayerSetsForImage( string $imgName, string $sha1, int $page = 1 ): array {
		return $this->getLayerSetsForImageWithOptions( $imgName, $sha1, [
			'sort' => 'ls_revision',
			'direction' => 'DESC',
			'includeData' => true,
			'page' => max( 1, $page )
		] );
	}

	public function deleteLayerSetsForImage( string $imgName, string $sha1 ): bool {
		try {
			$dbw = $this->getWriteDb();
			if ( !$dbw ) {
				return false;
			}
			// Retained migration sources are read-only, including deletion-hook cleanup.
			// Read the primary so replica lag cannot reopen deletion after cutover.
			if ( $dbw->selectField( 'updatelog', 'ul_key',
				[ 'ul_key' => MigrationState::KEY ], __METHOD__ ) !== false
			) {
				return false;
			}
			$dbw->delete(
				'layer_sets',
				[
					'ls_img_name' => $this->buildImageNameLookup( $imgName ),
					'ls_img_sha1' => $sha1
				],
				__METHOD__
			);
			$this->logger->info( 'Layer sets deleted for image', [
				'imgName' => $imgName, 'sha1' => $sha1
			] );
			return true;
		} catch ( \Throwable $e ) {
			$this->logger->warning( 'Failed to delete layer sets: {message}', [ 'message' => $e->getMessage() ] );
			return false;
		}
	}

	/**
	 * Delete a named layer set (all revisions) for an image.
	 *
	 * @param string $imgName The image name
	 * @param string $sha1 The SHA1 hash of the image
	 * @param string $setName The name of the layer set to delete
	 * @param int|null $page Page number (1-based), or null for every page of a
	 *        multi-page document
	 * @param int|null $ownerId Required owner on every affected page; null for an authorized administrator
	 * @return int|null Number of rows deleted, or null on error
	 * @throws \DomainException When an affected page belongs to another/unknown owner
	 */
	public function deleteNamedSet(
		string $imgName, string $sha1, string $setName, ?int $page = 1, ?int $ownerId = null
	): ?int {
		try {
			$dbw = $this->getWriteDb();
			if ( !$dbw ) {
				return null;
			}

			$normalizedImgName = $this->normalizeImageName( $imgName );
			if ( empty( $normalizedImgName ) || empty( $sha1 ) || empty( $setName ) ) {
				$this->logError( 'Invalid parameters for deleteNamedSet', [
					'imgName' => $imgName, 'sha1' => $sha1, 'setName' => $setName
				] );
				return null;
			}
			// A null page means the whole document: sets are stored per page, so a
			// per-page delete left the other pages' copies behind.
			$conds = [
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName
			];
			if ( $page !== null ) {
				$conds['ls_page'] = max( 1, $page );
			}

			// Use atomic transaction to prevent race conditions with concurrent
			// rename/delete operations on the same set (mirrors renameNamedSet pattern).
			// ATOMIC_CANCELABLE establishes a savepoint so cancelAtomic() can roll back.
			$dbw->startAtomic( __METHOD__, IDatabase::ATOMIC_CANCELABLE );

			try {
				$authorizedIds = $this->requireSetOwnership( $dbw, $conds, $ownerId );
				if ( $authorizedIds !== null ) {
					// Do not include rows inserted after the ownership snapshot.
					$conds['ls_id'] = $authorizedIds;
				}
				// Lock rows before deleting to prevent race with concurrent rename
				$dbw->selectField(
					'layer_sets',
					'COUNT(*)',
					$conds,
					__METHOD__,
					[ 'FOR UPDATE' ]
				);

				$dbw->delete( 'layer_sets', $conds, __METHOD__ );

				$rowsDeleted = $dbw->affectedRows();
				$dbw->endAtomic( __METHOD__ );
			} catch ( \Throwable $e ) {
				// cancelAtomic(), not endAtomic() — endAtomic() marks the section
				// *successfully completed* and commits the partial delete.
				$dbw->cancelAtomic( __METHOD__ );
				throw $e;
			}

			$this->logger->info( 'Named layer set deleted', [
				'imgName' => $imgName,
				'sha1' => $sha1,
				'setName' => $setName,
				'rowsDeleted' => $rowsDeleted
			] );

			// Invalidate cache
			$this->layerSetCache = [];

			return $rowsDeleted;
		} catch ( \Throwable $e ) {
			if ( $e instanceof \DomainException ) {
				throw $e;
			}
			$this->logger->warning( 'Failed to delete named layer set: {message}', [
				'message' => $e->getMessage(),
				'setName' => $setName
			] );
			return null;
		}
	}

	/**
	 * Get the owner (creator) user ID of a named layer set.
	 * Reads server-owned creator metadata, falling back only to revision 1.
	 * Legacy sets whose first revision was pruned have unknown ownership.
	 *
	 * @param string $imgName The image name
	 * @param string $sha1 The SHA1 hash of the image
	 * @param string $setName The name of the layer set
	 * @param int $page Page number (1-based)
	 * @return int|null User ID of the owner, or null if not found
	 */
	public function getNamedSetOwner( string $imgName, string $sha1, string $setName, int $page = 1 ): ?int {
		// Use primary DB to avoid replication lag for permission checks
		$dbw = $this->getWriteDb();
		if ( !$dbw ) {
			return null;
		}

		$conds = [
			'ls_img_name' => $this->buildImageNameLookup( $imgName ),
			'ls_img_sha1' => $sha1,
			'ls_name' => $setName,
			'ls_page' => max( 1, $page )
		];
		// New revisions carry the original owner even after revision 1 is pruned.
		$row = $dbw->selectRow(
			'layer_sets',
			[ 'ls_user_id', 'ls_revision', 'ls_json_blob' ],
			$conds,
			__METHOD__,
			[ 'ORDER BY' => 'ls_revision DESC', 'LIMIT' => 1 ]
		);

		if ( !$row ) {
			return null;
		}
		$owner = $this->ownerFromRow( $row );
		if ( $owner !== null ) {
			return $owner;
		}
		$first = $dbw->selectRow(
			'layer_sets', [ 'ls_user_id', 'ls_revision', 'ls_json_blob' ],
			$conds + [ 'ls_revision' => 1 ], __METHOD__
		);
		return $first ? $this->ownerFromRow( $first ) : null;
	}

	/**
	 * @param \stdClass $row Stored revision; JSON metadata is written only by saveLayerSet
	 * @return int|null Original creator, never a later editor guessed from retention order
	 */
	private function ownerFromRow( $row ): ?int {
		if ( (int)$row->ls_revision === 1 ) {
			return (int)$row->ls_user_id > 0 ? (int)$row->ls_user_id : null;
		}
		$data = json_decode( (string)$row->ls_json_blob, true, self::JSON_DECODE_MAX_DEPTH );
		$owner = is_array( $data ) ? ( $data['ownerId'] ?? null ) : null;
		return is_int( $owner ) && $owner > 0 ? $owner : null;
	}

	/**
	 * Check the entire mutation scope while holding row locks in its transaction.
	 *
	 * @param IDatabase $dbw Primary connection
	 * @param array $conds Exact delete/rename source conditions
	 * @param int|null $ownerId Required owner, or null for an authorized administrator
	 * @return int[]|null Locked authorized revisions, or null for an administrator
	 * @throws \DomainException If any page has a different or unknown creator
	 */
	private function requireSetOwnership( $dbw, array $conds, ?int $ownerId ): ?array {
		if ( $ownerId === null ) {
			return null;
		}
		$rows = $dbw->select(
			'layer_sets', [ 'ls_id', 'ls_page', 'ls_revision', 'ls_user_id' ],
			$conds, __METHOD__, [ 'FOR UPDATE', 'ORDER BY' => [ 'ls_page ASC', 'ls_revision DESC' ] ]
		);
		$owners = [];
		$latest = [];
		$ids = [];
		foreach ( $rows as $row ) {
			$ids[] = (int)$row->ls_id;
			$page = (int)$row->ls_page;
			$latest[$page] = $latest[$page] ?? $row;
			if ( (int)$row->ls_revision === 1 ) {
				$owners[$page] = $this->ownerFromRow( $row );
			}
		}
		foreach ( $latest as $page => $row ) {
			if ( !array_key_exists( $page, $owners ) ) {
				// Avoid materializing every historical 2MB payload just to authorize.
				$row->ls_json_blob = $dbw->selectField(
					'layer_sets', 'ls_json_blob', [ 'ls_id' => (int)$row->ls_id ], __METHOD__
				);
				$owners[$page] = $this->ownerFromRow( $row );
				unset( $row->ls_json_blob );
			}
			$owner = $owners[$page];
			if ( $ownerId <= 0 || $owner !== $ownerId ) {
				throw new \DomainException( 'Layer set ownership denied' );
			}
		}
		return $ids;
	}

	/**
	 * Rename a named layer set (all revisions) for an image.
	 *
	 * @param string $imgName The image name
	 * @param string $sha1 The SHA1 hash of the image
	 * @param string $oldName The current name of the layer set
	 * @param string $newName The new name for the layer set
	 * @param int|null $page Page number (1-based), or null for every page of a
	 *        multi-page document
	 * @param int|null $ownerId Required owner on every affected page; null for an authorized administrator
	 * @return bool True on success, false on failure
	 * @throws \DomainException When an affected page belongs to another/unknown owner
	 */
	public function renameNamedSet(
		string $imgName, string $sha1, string $oldName, string $newName, ?int $page = 1, ?int $ownerId = null
	): bool {
		try {
			$dbw = $this->getWriteDb();
			if ( !$dbw ) {
				return false;
			}

			$normalizedImgName = $this->normalizeImageName( $imgName );
			if ( empty( $normalizedImgName ) || empty( $sha1 ) || empty( $oldName ) || empty( $newName ) ) {
				$this->logError( 'Invalid parameters for renameNamedSet', [
					'imgName' => $imgName, 'sha1' => $sha1, 'oldName' => $oldName, 'newName' => $newName
				] );
				return false;
			}
			// A null page renames across the whole document; renaming one page at a
			// time left the same set under two names depending on the page viewed.
			$pageCond = $page === null ? [] : [ 'ls_page' => max( 1, $page ) ];

			// Use atomic transaction to prevent race conditions.
			// Two concurrent renames could otherwise both pass the existence check.
			// ATOMIC_CANCELABLE establishes a savepoint so cancelAtomic() can roll back.
			$dbw->startAtomic( __METHOD__, IDatabase::ATOMIC_CANCELABLE );

			try {
				$sourceConds = [
					'ls_img_name' => $this->buildImageNameLookup( $imgName ),
					'ls_img_sha1' => $sha1,
					'ls_name' => $oldName
				] + $pageCond;
				$authorizedIds = $this->requireSetOwnership( $dbw, $sourceConds, $ownerId );
				if ( $authorizedIds !== null ) {
					$sourceConds['ls_id'] = $authorizedIds;
				}
				// Check if target name already exists (within transaction for consistency)
				$existsCount = $dbw->selectField(
					'layer_sets',
					'COUNT(*)',
					[
						'ls_img_name' => $this->buildImageNameLookup( $imgName ),
						'ls_img_sha1' => $sha1,
						'ls_name' => $newName
					] + $pageCond,
					__METHOD__,
					[ 'FOR UPDATE' ]
				);

				if ( (int)$existsCount > 0 ) {
					$dbw->endAtomic( __METHOD__ );
					$this->logError( 'Cannot rename: target name already exists', [
						'newName' => $newName
					] );
					return false;
				}

				$dbw->update(
					'layer_sets',
					[ 'ls_name' => $newName ],
					$sourceConds,
					__METHOD__
				);

				$rowsUpdated = $dbw->affectedRows();
				$dbw->endAtomic( __METHOD__ );
			} catch ( \Throwable $e ) {
				// cancelAtomic(), not endAtomic() — endAtomic() marks the section
				// *successfully completed* and commits the partial rename.
				$dbw->cancelAtomic( __METHOD__ );
				throw $e;
			}

			if ( $rowsUpdated === 0 ) {
				$this->logError( 'No rows updated during rename', [
					'oldName' => $oldName, 'newName' => $newName
				] );
				return false;
			}

			$this->logger->info( 'Named layer set renamed', [
				'imgName' => $imgName,
				'sha1' => $sha1,
				'oldName' => $oldName,
				'newName' => $newName,
				'rowsUpdated' => $rowsUpdated
			] );

			// Invalidate cache
			$this->layerSetCache = [];

			return true;
		} catch ( \Throwable $e ) {
			if ( $e instanceof \DomainException ) {
				throw $e;
			}
			$this->logger->warning( 'Failed to rename named layer set: {message}', [
				'message' => $e->getMessage(),
				'oldName' => $oldName,
				'newName' => $newName
			] );
			return false;
		}
	}

	public function getLayerSetByName( string $imgName, string $sha1, string $setName, int $page = 1,
		bool $fresh = false
	): ?array {
		$this->logDebug( "getLayerSetByName called: imgName=$imgName, sha1=$sha1, setName=$setName" );

		$dbr = $fresh ? $this->getWriteDb() : $this->getReadDb();
		if ( !$dbr ) {
			$this->logError( "getLayerSetByName: no database connection" );
			return null;
		}
		$row = $dbr->selectRow(
			'layer_sets',
			[ 'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_img_major_mime', 'ls_img_minor_mime',
				'ls_revision', 'ls_json_blob', 'ls_timestamp', 'ls_user_id', 'ls_name', 'ls_page' ],
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_img_sha1' => $sha1,
				'ls_name' => $setName,
				'ls_page' => max( 1, $page )
			],
			__METHOD__,
			[ 'ORDER BY' => 'ls_revision DESC' ]
		);

		if ( !$row ) {
					$this->logDebug( "getLayerSetByName: no row found for setName=$setName" );
			return null;
		}

		$blobSize = strlen( $row->ls_json_blob );
		$this->logDebug( "getLayerSetByName: found row with ls_id={$row->ls_id}, blob size=$blobSize" );

		$maxJsonSize = (int)$this->config->get( 'LayersMaxBytes' );
		if ( $blobSize > $maxJsonSize ) {
			$this->logError( "JSON blob too large for layer set by name: $blobSize > $maxJsonSize" );
			return null;
		}

		try {
			$jsonData = json_decode( $row->ls_json_blob, true, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
		} catch ( \JsonException $e ) {
			$this->logError( "Invalid JSON data for layer set by name" );
			return null;
		}

		return [
			'id' => (int)$row->ls_id,
			'imgName' => $row->ls_img_name,
			'imgSha1' => $row->ls_img_sha1,
			'majorMime' => $row->ls_img_major_mime,
			'minorMime' => $row->ls_img_minor_mime,
			'revision' => (int)$row->ls_revision,
			'data' => $jsonData,
			'timestamp' => $row->ls_timestamp,
			'userId' => (int)$row->ls_user_id,
			'setName' => $row->ls_name,
			'page' => (int)$row->ls_page
		];
	}

	/**
	 * Add a value to the internal cache
	 *
	 * @param string $key Cache key
	 * @param mixed $value Value to cache
	 */
	private function addToCache( string $key, $value ): void {
		if ( count( $this->layerSetCache ) >= self::MAX_CACHE_SIZE ) {
			array_shift( $this->layerSetCache );
		}
		$this->layerSetCache[$key] = $value;
	}

	/**
	 * Log an error message
	 *
	 * @param string $message Error message
	 * @param array $context Additional context
	 */
	private function logError( string $message, array $context = [] ): void {
		$this->logger->error( $message, $context );
	}

	/**
	 * Log a debug message
	 *
	 * @param string $message Debug message
	 * @param array $context Additional context
	 */
	private function logDebug( string $message, array $context = [] ): void {
		$this->logger->debug( $message, $context );
	}

	/**
	 * Clear the internal cache
	 *
	 * @param string|null $pattern Optional pattern to match cache keys
	 */
	private function clearCache( ?string $pattern = null ): void {
		if ( $pattern === null ) {
			$this->layerSetCache = [];
			return;
		}
		foreach ( array_keys( $this->layerSetCache ) as $key ) {
			if ( strpos( $key, $pattern ) !== false ) {
				unset( $this->layerSetCache[$key] );
			}
		}
	}

	public function isSchemaReady(): bool {
		return $this->schemaManager->isSchemaReady();
	}

	private function buildSafeQueryOptions( array $options = [] ): array {
		$queryOptions = [];
		$sortColumn = $this->validateSortColumn( $options['sort'] ?? 'ls_timestamp' );
		$sortDirection = $this->validateSortDirection( $options['direction'] ?? 'DESC' );
		$queryOptions['ORDER BY'] = "$sortColumn $sortDirection";

		if ( isset( $options['limit'] ) && is_numeric( $options['limit'] ) ) {
			$limit = (int)$options['limit'];
			if ( $limit > 0 && $limit <= 1000 ) {
				$queryOptions['LIMIT'] = $limit;
			}
		}

		if ( isset( $options['offset'] ) && is_numeric( $options['offset'] ) ) {
			$offset = (int)$options['offset'];
			if ( $offset >= 0 ) {
				$queryOptions['OFFSET'] = $offset;
			}
		}
		return $queryOptions;
	}

	private function validateSortColumn( string $sortColumn ): string {
		$validSortColumns = [
			'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_img_major_mime', 'ls_img_minor_mime',
			'ls_revision', 'ls_timestamp', 'ls_user_id', 'ls_name', 'ls_size', 'ls_layer_count'
		];
		if ( in_array( $sortColumn, $validSortColumns, true ) ) {
			return $sortColumn;
		}
		$this->logError( 'Invalid sort column rejected: ' . $sortColumn );
		return 'ls_timestamp';
	}

	private function validateSortDirection( string $sortDirection ): string {
		if ( strtoupper( trim( $sortDirection ) ) === 'DESC' ) {
			return 'DESC';
		}
		return 'ASC';
	}

	private function normalizeImageName( string $imgName ): string {
		$trimmed = trim( $imgName );
		if ( $trimmed === '' ) {
			return '';
		}
		return str_replace( ' ', '_', $trimmed );
	}

	private function buildImageNameLookup( string $imgName ): string {
		$normalized = $this->normalizeImageName( $imgName );
		if ( $normalized === '' ) {
			$this->logger->warning( 'buildImageNameLookup called with empty image name' );
			return '';
		}
		return $normalized;
	}

	/**
	 * Find the SHA1 hash used for a layer set by image name and set name.
	 * This is useful for SHA1 mismatch issues with foreign files.
	 *
	 * @param string $imgName Image name
	 * @param string $setName Named set name
	 * @param int $page Page number (1-based)
	 * @return string|null The SHA1 hash used in the database, or null if not found
	 */
	public function findSetSha1( string $imgName, string $setName, int $page = 1 ): ?string {
		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			return null;
		}

		$row = $dbr->selectRow(
			'layer_sets',
			[ 'ls_img_sha1' ],
			[
				'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				'ls_name' => $setName,
				'ls_page' => max( 1, $page )
			],
			__METHOD__,
			[ 'LIMIT' => 1 ]
		);

		return $row ? $row->ls_img_sha1 : null;
	}

	/**
	 * Layer data of the latest revision of each named set of a file, for the file page's search text.
	 *
	 * One entry per set name and PDF page, whichever file version it was saved on, because an embed
	 * that names a set shows it after the file is reuploaded too. Slides are not files and are excluded.
	 *
	 * @param string $imgName File name
	 * @param bool $fromPrimary Read the primary database, to include a change made in this request
	 * @return array[] Decoded set data, whose `layers` holds the layers; unreadable sets are skipped
	 */
	public function getFileSetsForSearch( string $imgName, bool $fromPrimary = false ): array {
		return $this->fileSetsForSearch( $imgName, $fromPrimary, false );
	}

	/**
	 * Return the same selected file sets with their stored source identity for visibility checks.
	 * @param string $imgName
	 * @param bool $fromPrimary
	 * @return array[] Entries contain data, sha1 and page
	 */
	public function getFileSetsForSearchWithSources( string $imgName, bool $fromPrimary = false ): array {
		return $this->fileSetsForSearch( $imgName, $fromPrimary, true );
	}

	/** Whether a file has retained legacy rows, without loading their layer payloads. */
	public function hasFileSetsForSearch( string $imgName ): bool {
		$db = $this->getWriteDb();
		$name = $this->normalizeImageName( $imgName );
		if ( !$db || $name === '' ) {
			return false;
		}
		return $db->newSelectQueryBuilder()->select( 'ls_id' )->from( 'layer_sets' )
			->where( [ 'ls_img_name' => $name, $db->expr( 'ls_img_sha1', '!=', LayersConstants::TYPE_SLIDE ) ] )
			->limit( 1 )->caller( __METHOD__ )->fetchField() !== false;
	}

	/** @return array[] */
	private function fileSetsForSearch( string $imgName, bool $fromPrimary, bool $withSources ): array {
		$db = $fromPrimary ? $this->getWriteDb() : $this->getReadDb();
		$name = $this->normalizeImageName( $imgName );
		if ( !$db || $name === '' ) {
			return [];
		}
		$ids = $db->newSelectQueryBuilder()->select( 'MAX(ls_id)' )->from( 'layer_sets' )
			->where( [ 'ls_img_name' => $name, $db->expr( 'ls_img_sha1', '!=', LayersConstants::TYPE_SLIDE ) ] )
			->groupBy( [ 'ls_name', 'ls_page' ] )->limit( self::MAX_SEARCH_SETS )
			->caller( __METHOD__ )->fetchFieldValues();
		return $this->decodeSetsForSearch( $db, $ids, $withSources );
	}

	/**
	 * Layer data of the latest revision of one named set of a file or slide, for the search text of a page
	 * that shows it. Every PDF page of the set is included.
	 *
	 * @param string $imgName File name, or the slide name with its Slide: prefix
	 * @param string $setName Set name; '' for whichever set was saved most recently
	 * @param bool $slide Whether this is a slide
	 * @param bool $fromPrimary Read the primary database, to include a change made in this request
	 * @return array[] Decoded set data, whose `layers` holds the layers
	 */
	public function getSetForSearch( string $imgName, string $setName, bool $slide, bool $fromPrimary = false ): array {
		return $this->setForSearch( $imgName, $setName, $slide, $fromPrimary, false );
	}

	/**
	 * Return the same selected set members with their stored source identity.
	 * @param string $imgName
	 * @param string $setName
	 * @param bool $slide
	 * @param bool $fromPrimary
	 * @return array[] Entries contain data, sha1 and page
	 */
	public function getSetForSearchWithSources( string $imgName, string $setName, bool $slide,
		bool $fromPrimary = false
	): array {
		return $this->setForSearch( $imgName, $setName, $slide, $fromPrimary, true );
	}

	/** @return array[] */
	private function setForSearch( string $imgName, string $setName, bool $slide, bool $fromPrimary,
		bool $withSources
	): array {
		$db = $fromPrimary ? $this->getWriteDb() : $this->getReadDb();
		$name = $this->normalizeImageName( $imgName );
		if ( !$db || $name === '' ) {
			return [];
		}
		$where = [ 'ls_img_name' => $name, $slide ? $db->expr( 'ls_img_sha1', '=', LayersConstants::TYPE_SLIDE ) :
			$db->expr( 'ls_img_sha1', '!=', LayersConstants::TYPE_SLIDE ) ];
		if ( $setName === '' ) {
			$setName = $db->newSelectQueryBuilder()->select( 'ls_name' )->from( 'layer_sets' )->where( $where )
				->orderBy( 'ls_id', SelectQueryBuilder::SORT_DESC )->limit( 1 )->caller( __METHOD__ )->fetchField();
			if ( !is_string( $setName ) ) {
				return [];
			}
		}
		$ids = $db->newSelectQueryBuilder()->select( 'MAX(ls_id)' )->from( 'layer_sets' )
			->where( $where + [ 'ls_name' => $setName ] )->groupBy( 'ls_page' )->limit( self::MAX_SEARCH_SETS )
			->caller( __METHOD__ )->fetchFieldValues();
		return $this->decodeSetsForSearch( $db, $ids, $withSources );
	}

	/**
	 * @param IReadableDatabase $db
	 * @param array $ids Layer set row IDs
	 * @param bool $withSources Return the stored source hash and page alongside each decoded set
	 * @return array[] Decoded data in ID order, within the search size budget
	 */
	private function decodeSetsForSearch( IReadableDatabase $db, array $ids, bool $withSources ): array {
		$ids = array_map( 'intval', $ids );
		sort( $ids );
		$maxBytes = min( (int)$this->config->get( 'LayersMaxBytes' ), self::MAX_SEARCH_BYTES );
		$budget = self::MAX_SEARCH_BYTES;
		$sets = [];
		foreach ( array_chunk( $ids, 20 ) as $chunk ) {
			$query = $db->newSelectQueryBuilder()
				->select( $withSources ? [ 'ls_json_blob', 'ls_img_sha1', 'ls_page' ] : [ 'ls_json_blob' ] )
				->from( 'layer_sets' )->where( [ 'ls_id' => $chunk ] )->orderBy( 'ls_id' )->caller( __METHOD__ );
			$rows = $withSources ? $query->fetchResultSet() : $query->fetchFieldValues();
			foreach ( $rows as $row ) {
				$blob = $withSources ? $row->ls_json_blob : $row;
				$budget -= strlen( $blob );
				if ( $budget < 0 ) {
					return $sets;
				}
				if ( strlen( $blob ) > $maxBytes ) {
					continue;
				}
				try {
					$data = json_decode( $blob, true, self::JSON_DECODE_MAX_DEPTH, JSON_THROW_ON_ERROR );
				} catch ( \JsonException $e ) {
					continue;
				}
				if ( is_array( $data ) ) {
					$sets[] = $withSources ? [ 'data' => $data, 'sha1' => (string)$row->ls_img_sha1,
						'page' => (int)$row->ls_page ] : $data;
				}
			}
		}
		return $sets;
	}

	/**
	 * @param string $after List names sorting after this one
	 * @param int $limit
	 * @return string[] Names of files that have layer sets, in order
	 */
	public function listFilesWithSets( string $after, int $limit ): array {
		$db = $this->getReadDb();
		if ( !$db ) {
			return [];
		}
		return $db->newSelectQueryBuilder()->select( 'ls_img_name' )->distinct()->from( 'layer_sets' )
			->where( [ $db->expr( 'ls_img_sha1', '!=', LayersConstants::TYPE_SLIDE ),
				$db->expr( 'ls_img_name', '>', $after ) ] )
			->orderBy( 'ls_img_name' )->limit( $limit )->caller( __METHOD__ )->fetchFieldValues();
	}

	/**
	 * @param string $after List slide image names sorting after this one
	 * @param int $limit
	 * @return string[] Image names (`Slide:<name>`) of slides that have sets, in order
	 */
	public function listSlidesWithSets( string $after, int $limit ): array {
		$db = $this->getReadDb();
		if ( !$db ) {
			return [];
		}
		return $db->newSelectQueryBuilder()->select( 'ls_img_name' )->distinct()->from( 'layer_sets' )
			->where( [ 'ls_img_sha1' => LayersConstants::TYPE_SLIDE, $db->expr( 'ls_img_name', '>', $after ) ] )
			->orderBy( 'ls_img_name' )->limit( $limit )->caller( __METHOD__ )->fetchFieldValues();
	}

	/**
	 * @return bool Whether the migration has moved shared sets into page history, which makes them read-only
	 */
	public function isPageHistoryMigrationComplete(): bool {
		$db = $this->getReadDb();
		return $db ? MigrationState::isComplete( $db ) : false;
	}

	/**
	 * The latest revision of each set name and page saved for one file version, or for one slide.
	 * @param string $imgName File name, or slide image name
	 * @param string $sha1 File version, or LayersConstants::TYPE_SLIDE
	 * @return array[] id, name and page of each, ordered by name and page
	 */
	public function listLatestSetRows( string $imgName, string $sha1 ): array {
		$db = $this->getReadDb();
		if ( !$db ) {
			return [];
		}
		$res = $db->newSelectQueryBuilder()->select( [ 'ls_id', 'ls_name', 'ls_page' ] )->from( 'layer_sets' )
			->where( [ 'ls_img_name' => $this->buildImageNameLookup( $imgName ), 'ls_img_sha1' => $sha1 ] )
			->orderBy( [ 'ls_name', 'ls_page', 'ls_revision DESC', 'ls_id DESC' ] )
			->caller( __METHOD__ )->fetchResultSet();
		$rows = [];
		foreach ( $res as $row ) {
			$key = $row->ls_name . "\n" . $row->ls_page;
			$rows[$key] ??= [ 'id' => (int)$row->ls_id, 'name' => (string)$row->ls_name, 'page' => (int)$row->ls_page ];
		}
		return array_values( $rows );
	}

	/**
	 * Retained file-set metadata for migration provenance, including earlier source versions and saves.
	 * This internal query does not authorize access and never loads layer payloads.
	 * @param string $imgName Canonical file name, accepting the existing space/underscore lookup
	 * @return array[] id, name, page, sha1, imgName, mime and revision, ordered by row ID
	 */
	public function listRetainedFileSetRows( string $imgName ): array {
		$db = $this->getReadDb();
		if ( !$db ) {
			return [];
		}
		$res = $db->newSelectQueryBuilder()->select( [ 'ls_id', 'ls_name', 'ls_page', 'ls_img_sha1',
			'ls_img_name', 'ls_img_major_mime', 'ls_img_minor_mime', 'ls_revision' ] )->from( 'layer_sets' )
			->where( [ 'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				$db->expr( 'ls_img_sha1', '!=', LayersConstants::TYPE_SLIDE ) ] )
			->orderBy( 'ls_id' )->caller( __METHOD__ )->fetchResultSet();
		$rows = [];
		foreach ( $res as $row ) {
			$rows[] = [ 'id' => (int)$row->ls_id, 'name' => (string)$row->ls_name, 'page' => (int)$row->ls_page,
				'sha1' => (string)$row->ls_img_sha1, 'imgName' => (string)$row->ls_img_name,
				'mime' => $row->ls_img_major_mime . '/' . $row->ls_img_minor_mime,
				'revision' => (int)$row->ls_revision ];
		}
		return $rows;
	}

	/**
	 * Sets saved for versions of a file other than the given one.
	 * @param string $imgName
	 * @param string $sha1 Version to leave out
	 * @return array[] name and page of each, once, ordered
	 */
	public function listSetsOnOtherVersions( string $imgName, string $sha1 ): array {
		$db = $this->getReadDb();
		if ( !$db ) {
			return [];
		}
		$res = $db->newSelectQueryBuilder()->select( [ 'ls_name', 'ls_page' ] )->distinct()->from( 'layer_sets' )
			->where( [ 'ls_img_name' => $this->buildImageNameLookup( $imgName ),
				$db->expr( 'ls_img_sha1', '!=', $sha1 ) ] )
			->orderBy( [ 'ls_name', 'ls_page' ] )->caller( __METHOD__ )->fetchResultSet();
		$sets = [];
		foreach ( $res as $row ) {
			$sets[] = [ 'name' => (string)$row->ls_name, 'page' => (int)$row->ls_page ];
		}
		return $sets;
	}

	/**
	 * Count the number of unique slides (layer sets with ls_img_sha1 = 'slide').
	 *
	 * Slides are identified by a special SHA1 value of 'slide' to distinguish
	 * them from regular image layer sets.
	 *
	 * @param string $prefix Optional prefix filter for slide names
	 * @return int Number of unique slides
	 */
	public function countSlides( string $prefix = '' ): int {
		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			return 0;
		}

		$conditions = [
			'ls_img_sha1' => LayersConstants::TYPE_SLIDE
		];

		// Add prefix filter if provided
		// Use buildLike for proper LIKE wildcard escaping (consistency with listSlides)
		if ( $prefix !== '' ) {
			$conditions[] = 'ls_img_name ' . $dbr->buildLike(
				LayersConstants::SLIDE_PREFIX . $prefix,
				$dbr->anyString()
			);
		}

		$count = $dbr->selectField(
			'layer_sets',
			'COUNT(DISTINCT ls_img_name)',
			$conditions,
			__METHOD__
		);

		return (int)$count;
	}

	/**
	 * List slides with metadata for the Special:Slides page.
	 *
	 * Returns an array of slide data including canvas dimensions, layer count,
	 * revision history, and creator/modifier information.
	 *
	 * @param string $prefix Optional prefix filter for slide names
	 * @param int $limit Maximum number of slides to return (default 50)
	 * @param int $offset Pagination offset (default 0)
	 * @param string $sort Sort order: 'name', 'created', or 'modified' (default 'name')
	 * @return array Array of slide data
	 */
	public function listSlides(
		string $prefix = '',
		int $limit = 50,
		int $offset = 0,
		string $sort = 'name'
	): array {
		// P3.8: Limit prefix length to prevent performance issues with very long strings
		// 200 characters is more than sufficient for any reasonable slide name prefix
		if ( strlen( $prefix ) > 200 ) {
			$prefix = substr( $prefix, 0, 200 );
		}

		$dbr = $this->getReadDb();
		if ( !$dbr ) {
			return [];
		}

		// Build conditions
		$conditions = [
			'ls_img_sha1' => LayersConstants::TYPE_SLIDE
		];

		if ( $prefix !== '' ) {
			// Use buildLike() to properly escape LIKE wildcards (%, _)
			$conditions[] = 'ls_img_name ' . $dbr->buildLike(
				LayersConstants::SLIDE_PREFIX . $prefix,
				$dbr->anyString()
			);
		}

		// Determine sort order
		$orderBy = 'slide_name ASC';
		if ( $sort === 'created' ) {
			$orderBy = 'first_timestamp DESC';
		} elseif ( $sort === 'modified' ) {
			$orderBy = 'latest_timestamp DESC';
		}

		// Build subquery to get latest revision for each slide
		$latestRevisionSubquery = $dbr->buildSelectSubquery(
			'layer_sets',
			[ 'ls_img_name', 'max_rev' => 'MAX(ls_revision)' ],
			$conditions,
			__METHOD__,
			[ 'GROUP BY' => 'ls_img_name' ]
		);

		// Main query with join to get slide data (no correlated subqueries)
		$result = $dbr->select(
			[
				'ls' => 'layer_sets',
				'latest' => $latestRevisionSubquery
			],
			[
				'slide_name' => 'ls.ls_img_name',
				'latest_timestamp' => 'ls.ls_timestamp',
				'ls_json_blob' => 'ls.ls_json_blob',
				'ls_user_id' => 'ls.ls_user_id',
				'ls_layer_count' => 'ls.ls_layer_count',
				'ls_revision' => 'ls.ls_revision',
				'ls_name' => 'ls.ls_name'
			],
			[
				'ls.ls_img_sha1' => LayersConstants::TYPE_SLIDE,
				'ls.ls_revision = latest.max_rev'
			],
			__METHOD__,
			[
				'ORDER BY' => $orderBy,
				'LIMIT' => $limit,
				'OFFSET' => $offset
			],
			[
				'latest' => [ 'JOIN', 'ls.ls_img_name = latest.ls_img_name' ]
			]
		);

		// First pass: collect slide data and slide names for batch lookups
		$slideData = [];
		$slideNames = [];
		foreach ( $result as $row ) {
			$slideNames[] = $row->slide_name;
			$slideData[$row->slide_name] = $row;
		}

		// Early return if no slides found
		if ( count( $slideNames ) === 0 ) {
			return [];
		}

		// Batch query 1: Get revision counts for all slides in ONE query
		$revisionCountMap = [];
		$revisionCountResult = $dbr->select(
			'layer_sets',
			[ 'ls_img_name', 'revision_count' => 'COUNT(*)' ],
			[
				'ls_img_name' => $slideNames,
				'ls_img_sha1' => LayersConstants::TYPE_SLIDE
			],
			__METHOD__,
			[ 'GROUP BY' => 'ls_img_name' ]
		);
		foreach ( $revisionCountResult as $revRow ) {
			$revisionCountMap[$revRow->ls_img_name] = (int)$revRow->revision_count;
		}

		// Batch query 2: Get first timestamps for all slides in ONE query
		$firstTimestampMap = [];
		$firstTimestampResult = $dbr->select(
			'layer_sets',
			[ 'ls_img_name', 'first_timestamp' => 'MIN(ls_timestamp)' ],
			[
				'ls_img_name' => $slideNames,
				'ls_img_sha1' => LayersConstants::TYPE_SLIDE
			],
			__METHOD__,
			[ 'GROUP BY' => 'ls_img_name' ]
		);
		foreach ( $firstTimestampResult as $tsRow ) {
			$firstTimestampMap[$tsRow->ls_img_name] = $tsRow->first_timestamp;
		}

		// Batch query 3: Get first revision creators for all slides in ONE query
		$creatorMap = [];
		$firstRevisionResult = $dbr->select(
			'layer_sets',
			[ 'ls_img_name', 'ls_user_id' ],
			[
				'ls_img_name' => $slideNames,
				'ls_img_sha1' => LayersConstants::TYPE_SLIDE,
				'ls_revision' => 1
			],
			__METHOD__
		);
		foreach ( $firstRevisionResult as $firstRow ) {
			$creatorMap[$firstRow->ls_img_name] = (int)$firstRow->ls_user_id;
		}

		// Final pass: build slide array with all batch query data
		$slides = [];
		foreach ( $slideData as $slideName => $row ) {
			// Parse JSON data to extract canvas settings
			$jsonData = json_decode( $row->ls_json_blob, true, self::JSON_DECODE_MAX_DEPTH );

			// Look up values from batch results, with sensible defaults
			$createdById = $creatorMap[$slideName] ?? (int)$row->ls_user_id;
			$revisionCount = $revisionCountMap[$slideName] ?? 1;
			$firstTimestamp = $firstTimestampMap[$slideName] ?? $row->latest_timestamp;

			// Extract slide name from full name (remove 'Slide:' prefix)
			$displayName = $slideName;
			if ( str_starts_with( $displayName, LayersConstants::SLIDE_PREFIX ) ) {
				$displayName = substr( $displayName, strlen( LayersConstants::SLIDE_PREFIX ) );
			}

			$slides[] = [
				'name' => $displayName,
				// Actual stored set name, so callers can act on a slide without
				// assuming any particular set name exists
				'setName' => (string)( $row->ls_name ?? '' ),
				'canvasWidth' => $jsonData['canvasWidth'] ?? 800,
				'canvasHeight' => $jsonData['canvasHeight'] ?? 600,
				'backgroundColor' => $jsonData['backgroundColor'] ?? '#ffffff',
				'layerCount' => (int)$row->ls_layer_count,
				'revisionCount' => $revisionCount,
				'created' => wfTimestamp( TS_ISO_8601, $firstTimestamp ),
				'modified' => wfTimestamp( TS_ISO_8601, $row->latest_timestamp ),
				'createdById' => $createdById,
				'modifiedById' => (int)$row->ls_user_id
			];
		}

		return $slides;
	}
}
