<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Database;

use MediaWiki\Installer\DatabaseUpdater;
use Psr\Log\LoggerInterface;
use Wikimedia\Rdbms\IConnectionProvider;
use Wikimedia\Rdbms\IDatabase;

/**
 * Schema management for the Layers extension
 *
 * This class provides proper schema versioning and validation without
 * runtime column detection, which is an anti-pattern that can cause
 * performance issues and complex fallback logic.
 */
class LayersSchemaManager {

	/**
	 * Implements the LoadExtensionSchemaUpdates hook.
	 *
	 * All patches are SQLite-compatible. Patches that use MySQL-only syntax
	 * (MODIFY COLUMN, DROP FOREIGN KEY, ADD CONSTRAINT) are implemented as
	 * PHP methods with $dbType branching instead of raw SQL files.
	 *
	 * @param DatabaseUpdater $updater
	 */
	public static function onLoadExtensionSchemaUpdates( DatabaseUpdater $updater ) {
		$dbType = $updater->getDB()->getType();
		$base = __DIR__ . '/../../sql';

		// Prefer per-table files to avoid re-running a monolithic schema multiple times
		$tablesDir = "$base/tables";
		if ( $dbType === 'sqlite' ) {
			$updater->addExtensionTable( 'layer_sets', "$tablesDir/sqlite/layer_sets.sql" );
		} elseif ( is_dir( $tablesDir ) && file_exists( "$tablesDir/layer_sets.sql" ) ) {
			$updater->addExtensionTable( 'layer_sets', "$tablesDir/layer_sets.sql" );
		} else {
			// Fallback: run the monolithic schema once, anchored on layer_sets
			$updater->addExtensionTable( 'layer_sets', "$base/layers_tables.sql" );
		}

		// Patches for existing installations.
		// Note: The 'field' argument to addExtensionField is used to check if the patch is already applied.
		// It should be the column (or index) that the patch adds.
		if ( $dbType === 'mysql' || $dbType === 'sqlite' ) {
			// --- Column additions (compatible SQL: ALTER TABLE ADD COLUMN) ---

			// Add ls_size column for existing installations
			$updater->addExtensionField(
				'layer_sets',
				'ls_size',
				"$base/patches/patch-layer_sets-add-ls_size.sql"
			);

			// Add ls_layer_count column for existing installations
			$updater->addExtensionField(
				'layer_sets',
				'ls_layer_count',
				"$base/patches/patch-layer_sets-add-ls_layer_count.sql"
			);

			// Add ls_name column for named layer sets (for upgrades from older versions)
			$updater->addExtensionField(
				'layer_sets',
				'ls_name',
				"$base/patches/patch-add-ls-name.sql"
			);

			// Add ls_page column for multi-page file (PDF) support
			$updater->addExtensionField(
				'layer_sets',
				'ls_page',
				"$base/patches/patch-layer_sets-add-ls_page.sql"
			);

			// --- Index additions (compatible SQL: CREATE INDEX) ---

			$updater->addExtensionIndex(
				'layer_sets',
				'idx_layer_sets_named',
				"$base/patches/patch-idx-layer-sets-named.sql"
			);
			$updater->addExtensionIndex(
				'layer_sets',
				'idx_layer_sets_setname_revision',
				"$base/patches/patch-idx-layer-sets-setname-revision.sql"
			);

			// --- Data migrations (compatible SQL: UPDATE) ---

			// Named layer sets migration: set default name for existing rows
			// Must run after ls_name column is added
			$updater->addExtensionUpdate( [
				'applyPatch',
				"$base/patches/patch-named-sets-migration.sql",
				true
			] );

			// --- PHP methods for SQLite-incompatible operations ---

			// CHECK constraints (uses ALTER TABLE ADD CONSTRAINT — MySQL only)
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::runCheckConstraintsPatch'
			] );

			// Unique key update for named sets (uses ALTER TABLE DROP INDEX/ADD UNIQUE KEY — MySQL syntax)
			// Must run after ls_name column is added
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::updateUniqueKeyForNamedSets'
			] );

			// Unique key update for multi-page files: fold ls_page into the unique key
			// Must run after both ls_name and ls_page columns are added
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::updateUniqueKeyForPages'
			] );

			// Widen ls_layer_count from TINYINT to SMALLINT (uses MODIFY COLUMN — MySQL only)
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::applyLayerCountTypePatch'
			] );

			// Preserve the complete deterministic foreign-file fallback identifier.
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::widenFileIdentifier'
			] );

			// P1-012: Make ls_name NOT NULL DEFAULT 'default' (uses MODIFY COLUMN — MySQL only)
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::applyLsNameNotNullPatch'
			] );

			// P3-147: normalize legacy image names stored with spaces before
			// read paths switch to a single canonical DB key lookup.
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::normalizeLegacyLayerSetImageNames'
			] );

			// P1-011: Change ON DELETE CASCADE to ON DELETE SET NULL for user FKs
			// (uses MODIFY COLUMN, DROP FOREIGN KEY, ADD CONSTRAINT — MySQL only)
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::applyFkCascadeToSetNullPatch'
			] );

			// P2-022: Drop FK constraints to comply with MW schema conventions
			// (uses DROP FOREIGN KEY — MySQL only)
			$updater->addExtensionUpdate( [
				'MediaWiki\Extension\Layers\Database\LayersSchemaManager::applyDropForeignKeysPatch'
			] );

			// P3-146: Drop the dead layer_set_usage table (zero reads/writes since creation)
			$updater->addExtensionUpdate( [
				'applyPatch',
				"$base/patches/patch-drop-layer_set_usage.sql",
				true
			] );

			// R1.25: Drop the dead layer_assets table (zero reads/writes since creation).
			// Must stay last: it supersedes every layer_assets patch above.
			$updater->addExtensionUpdate( [
				'applyPatch',
				"$base/patches/patch-drop-layer_assets.sql",
				true
			] );
		}
	}

	/**
	 * Apply CHECK constraints idempotently.
	 *
	 * SQLite does not support ALTER TABLE ADD CONSTRAINT. CHECK constraints
	 * are a safety net; PHP validation is the primary defense.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function runCheckConstraintsPatch( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();

		if ( $dbw->getType() === 'sqlite' ) {
			$updater->output( "  ...skipping CHECK constraints (SQLite: not supported via ALTER TABLE).\n" );
			return true;
		}
		$isMariaDB = stripos( $dbw->getServerInfo(), 'MariaDB' ) !== false;
		if ( !$isMariaDB && version_compare( $dbw->getServerVersion(), '8.0.16', '<' ) ) {
			$updater->output( "  ...skipping CHECK constraints (this MySQL version does not enforce them).\n" );
			return true;
		}

		$tableName = $dbw->tableName( 'layer_sets' );
		$rawTableName = $dbw->tableName( 'layer_sets', 'raw' );
		$existing = self::getLayerSetChecks( $dbw, $rawTableName, $isMariaDB );
		// MySQL requires CHECK names to be unique within a database, not just a table.
		// A bounded deterministic suffix distinguishes every MediaWiki table prefix.
		$suffix = '_' . substr( hash( 'sha256', $rawTableName ), 0, 20 );
		$constraints = [
			'chk_ls_size_positive' => 'ls_size >= 0',
			// Hard safety ceiling (50MB) - actual limits enforced by PHP config ($wgLayersMaxBytes)
			'chk_ls_size_reasonable' => 'ls_size <= 52428800',
			'chk_ls_layer_count_positive' => 'ls_layer_count >= 0',
			// Hard safety ceiling (1000) - actual limits enforced by PHP config ($wgLayersMaxLayerCount)
			'chk_ls_layer_count_reasonable' => 'ls_layer_count <= 1000',
			'chk_ls_revision_positive' => 'ls_revision >= 1',
			'chk_ls_img_name_not_empty' => "ls_img_name != ''",
		];
		$changes = [];
		foreach ( $constraints as $legacyName => $clause ) {
			$name = $legacyName . $suffix;
			// Retain established constraints on this exact table, including earlier
			// limits and site-specific checks. A name on a sibling table is irrelevant.
			if ( !isset( $existing[$legacyName] ) && !isset( $existing[$name] ) ) {
				$changes[] = 'ADD CONSTRAINT ' . $dbw->addIdentifierQuotes( $name ) . " CHECK ($clause)";
			}
		}

		// The released constraint admitted at most 40 bytes, although the stored
		// foreign-file identifier is "foreign_" plus 40 hexadecimal characters.
		// Replace only that specific old expression, never an unrelated site check.
		$legacyIdentifier = 'chk_ls_img_sha1_format';
		$identifierName = $legacyIdentifier . $suffix;
		$widened = false;
		foreach ( [ $legacyIdentifier, $identifierName ] as $name ) {
			if ( isset( $existing[$name] ) && self::isObsoleteFileIdentifierCheck( $existing[$name] ) ) {
				$drop = $isMariaDB ? 'DROP CONSTRAINT ' : 'DROP CHECK ';
				$changes[] = $drop . $dbw->addIdentifierQuotes( $name );
				unset( $existing[$name] );
				$widened = true;
			}
		}
		if ( !isset( $existing[$legacyIdentifier] ) && !isset( $existing[$identifierName] ) ) {
			$limit = $widened ? 48 : self::getMissingIdentifierCheckLimit( $dbw, $rawTableName );
			$changes[] = 'ADD CONSTRAINT ' . $dbw->addIdentifierQuotes( $identifierName ) .
				" CHECK (ls_img_sha1 IS NULL OR LENGTH(ls_img_sha1) <= $limit)";
		}

		if ( !$changes ) {
			$updater->output( "  ...layer set CHECK constraints already present.\n" );
			return true;
		}
		// Replace obsolete checks and add missing checks in one ALTER. A duplicate
		// name elsewhere in the database may not be treated as success.
		$dbw->query( "ALTER TABLE {$tableName} " . implode( ', ', $changes ), __METHOD__ );
		$updater->output( "  ...updated CHECK constraints for {$tableName}.\n" );
		return true;
	}

	/** Return check clauses belonging to this exact physical table. */
	private static function getLayerSetChecks( IDatabase $dbw, string $table, bool $isMariaDB ): array {
		// MariaDB exposes TABLE_NAME in CHECK_CONSTRAINTS. MySQL does not,
		// but MySQL CHECK names cannot be repeated within a schema.
		$tableJoin = $isMariaDB ? ' AND cc.TABLE_NAME = tc.TABLE_NAME' : '';
		$result = $dbw->query(
			'SELECT tc.CONSTRAINT_NAME AS constraint_name, cc.CHECK_CLAUSE AS check_clause' .
			' FROM information_schema.TABLE_CONSTRAINTS AS tc' .
			' JOIN information_schema.CHECK_CONSTRAINTS AS cc' .
			' ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME' .
			$tableJoin . ' WHERE tc.TABLE_SCHEMA = DATABASE() AND tc.TABLE_NAME = ' . $dbw->addQuotes( $table ) .
			" AND tc.CONSTRAINT_TYPE = 'CHECK'",
			__METHOD__
		);
		$checks = [];
		foreach ( $result as $row ) {
			$checks[$row->constraint_name] = $row->check_clause;
		}
		return $checks;
	}

	private static function isObsoleteFileIdentifierCheck( string $clause ): bool {
		$normalized = strtolower( preg_replace( '/[\s`()]+/', '', $clause ) );
		return in_array( $normalized, [
			'ls_img_sha1isnullorlengthls_img_sha1<=40',
			'ls_img_sha1isnulloroctet_lengthls_img_sha1<=40'
		], true );
	}

	/** Avoid narrowing a deliberately wider custom column when adding a missing check. */
	private static function getMissingIdentifierCheckLimit( IDatabase $dbw, string $table ): int {
		$row = $dbw->query(
			'SELECT CHARACTER_MAXIMUM_LENGTH AS character_limit, CHARACTER_OCTET_LENGTH AS byte_limit' .
			' FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ' .
			$dbw->addQuotes( $table ) . " AND COLUMN_NAME = 'ls_img_sha1'",
			__METHOD__
		)->fetchObject();
		if ( !$row || !is_numeric( $row->character_limit ) || !is_numeric( $row->byte_limit ) ) {
			throw new \RuntimeException( 'Cannot determine layer set identifier check limit' );
		}
		return (int)$row->character_limit > 48 ? max( 48, (int)$row->byte_limit ) : 48;
	}

	/**
	 * Update the unique key to include ls_name for named layer sets.
	 *
	 * Uses ALTER TABLE on MySQL, standalone CREATE/DROP INDEX on SQLite.
	 *
	 * Old key: ls_img_name_revision (ls_img_name, ls_img_sha1, ls_revision)
	 * New key: ls_img_name_set_revision (ls_img_name, ls_img_sha1, ls_name, ls_revision)
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function updateUniqueKeyForNamedSets( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();
		$tableName = $dbw->tableName( 'layer_sets' );
		$isSQLite = ( $dbw->getType() === 'sqlite' );

		// The page-inclusive unique key (ls_img_name_set_page_revision) supersedes
		// this named-sets-only key. Once it exists we must never (re)create the
		// page-less key, or it would wrongly reject independent per-page revisions.
		$pageIndexInfo = $dbw->indexInfo( 'layer_sets', 'ls_img_name_set_page_revision', __METHOD__ );
		if ( $pageIndexInfo ) {
			$updater->output(
				"   ...unique key superseded by ls_img_name_set_page_revision; skipping.\n"
			);
			return true;
		}

		// Check if the new key already exists
		$indexInfo = $dbw->indexInfo( 'layer_sets', 'ls_img_name_set_revision', __METHOD__ );
		if ( $indexInfo ) {
			$updater->output( "   ...unique key ls_img_name_set_revision already exists.\n" );
			return true;
		}

		// Check if the old key exists (it should, from initial schema)
		$oldIndexInfo = $dbw->indexInfo( 'layer_sets', 'ls_img_name_revision', __METHOD__ );

		$updater->output( "Updating unique key for named layer sets...\n" );

		try {
			if ( $oldIndexInfo ) {
				if ( $isSQLite ) {
					$dbw->query( "DROP INDEX IF EXISTS ls_img_name_revision", __METHOD__ );
				} else {
					$dbw->query(
						"ALTER TABLE {$tableName} DROP INDEX ls_img_name_revision",
						__METHOD__
					);
				}
				$updater->output( "   Dropped old unique key ls_img_name_revision.\n" );
			}

			// Create the new unique key that includes ls_name
			if ( $isSQLite ) {
				$dbw->query(
					"CREATE UNIQUE INDEX ls_img_name_set_revision ON {$tableName}" .
					" (ls_img_name, ls_img_sha1, ls_name, ls_revision)",
					__METHOD__
				);
			} else {
				$dbw->query(
					"ALTER TABLE {$tableName} ADD UNIQUE KEY ls_img_name_set_revision" .
					" (ls_img_name, ls_img_sha1, ls_name, ls_revision)",
					__METHOD__
				);
			}
			$updater->output( "   Created new unique key ls_img_name_set_revision.\n" );
		} catch ( \Wikimedia\Rdbms\DBQueryError $e ) {
			// Handle duplicate key name error (already exists)
			$message = $e->getMessage();
			if ( strpos( $message, 'Duplicate key name' ) !== false ||
				 strpos( $message, 'already exists' ) !== false ) {
				$updater->output( "   ...unique key already exists.\n" );
			} else {
				$updater->output( "   Warning: Failed to update unique key: {$message}\n" );
			}
		}

		return true;
	}

	/**
	 * Fold ls_page into the unique key so the same file can hold independent
	 * layer sets per page (multi-page PDF support).
	 *
	 * Replaces UNIQUE KEY ls_img_name_set_revision (ls_img_name, ls_img_sha1,
	 * ls_name, ls_revision) with ls_img_name_set_page_revision that also
	 * includes ls_page. Idempotent and SQLite-compatible.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function updateUniqueKeyForPages( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();
		$tableName = $dbw->tableName( 'layer_sets' );
		$isSQLite = ( $dbw->getType() === 'sqlite' );

		// The ls_page column must exist before we can index it
		if ( !$dbw->fieldExists( 'layer_sets', 'ls_page', __METHOD__ ) ) {
			$updater->output( "   ...skipping page unique key: ls_page column not present yet.\n" );
			return true;
		}

		$newIndexInfo = $dbw->indexInfo( 'layer_sets', 'ls_img_name_set_page_revision', __METHOD__ );
		$oldIndexInfo = $dbw->indexInfo( 'layer_sets', 'ls_img_name_set_revision', __METHOD__ );

		// Nothing to do only when the new key exists AND the stale key is gone.
		// The stale key (which omits ls_page) must always be dropped even if the
		// new key already exists, otherwise it wrongly rejects independent
		// per-page revisions (e.g. page 2 of a PDF sharing a set name/revision
		// with page 1) and every such save fails with a duplicate-key error.
		if ( $newIndexInfo && !$oldIndexInfo ) {
			$updater->output( "   ...unique key ls_img_name_set_page_revision already exists.\n" );
			return true;
		}

		$updater->output( "Updating unique key for multi-page layer sets...\n" );

		try {
			// Drop the previous named-sets unique key if present.
			if ( $oldIndexInfo ) {
				if ( $isSQLite ) {
					$dbw->query( "DROP INDEX IF EXISTS ls_img_name_set_revision", __METHOD__ );
				} else {
					$dbw->query(
						"ALTER TABLE {$tableName} DROP INDEX ls_img_name_set_revision",
						__METHOD__
					);
				}
				$updater->output( "   Dropped old unique key ls_img_name_set_revision.\n" );
			}

			// Create the new unique key that includes ls_page (only if missing).
			if ( !$newIndexInfo ) {
				if ( $isSQLite ) {
					$dbw->query(
						"CREATE UNIQUE INDEX ls_img_name_set_page_revision ON {$tableName}" .
						" (ls_img_name, ls_img_sha1, ls_name, ls_page, ls_revision)",
						__METHOD__
					);
				} else {
					$dbw->query(
						"ALTER TABLE {$tableName} ADD UNIQUE KEY ls_img_name_set_page_revision" .
						" (ls_img_name, ls_img_sha1, ls_name, ls_page, ls_revision)",
						__METHOD__
					);
				}
				$updater->output( "   Created new unique key ls_img_name_set_page_revision.\n" );
			}
		} catch ( \Wikimedia\Rdbms\DBQueryError $e ) {
			$message = $e->getMessage();
			if ( strpos( $message, 'Duplicate key name' ) !== false ||
				 strpos( $message, 'already exists' ) !== false ) {
				$updater->output( "   ...unique key already exists.\n" );
			} else {
				$updater->output( "   Warning: Failed to update page unique key: {$message}\n" );
			}
		}

		return true;
	}

	/**
	 * Widen ls_layer_count from TINYINT (max 255) to SMALLINT (max 65535).
	 *
	 * SQLite uses dynamic typing, so column type changes are meaningless.
	 * The base schema already defines SMALLINT for fresh installs.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function applyLayerCountTypePatch( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();

		if ( $dbw->getType() === 'sqlite' ) {
			$updater->output( "  ...skipping column type change (SQLite uses dynamic typing).\n" );
			return true;
		}

		$tableName = $dbw->tableName( 'layer_sets' );
		$dbw->query(
			"ALTER TABLE {$tableName} MODIFY COLUMN ls_layer_count smallint unsigned NOT NULL DEFAULT 0",
			__METHOD__
		);
		$updater->output( "   Widened ls_layer_count to SMALLINT.\n" );

		return true;
	}

	/**
	 * Widen older MySQL columns without altering stored identifiers or shrinking custom schemas.
	 * SQLite stores identifiers as unrestricted TEXT.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function widenFileIdentifier( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();
		if ( $dbw->getType() === 'sqlite' ) {
			return true;
		}
		$tableName = $dbw->tableName( 'layer_sets' );
		$result = $dbw->query( "SHOW COLUMNS FROM {$tableName} WHERE Field = 'ls_img_sha1'", __METHOD__ );
		$field = $result->fetchObject();
		if ( $field && preg_match( '/^(?:tiny|medium|long)?text$/i', $field->Type ) ) {
			return true;
		}
		if ( !$field || !preg_match( '/^(varchar|varbinary)\((\d+)\)$/i', $field->Type, $matches ) ) {
			throw new \RuntimeException( 'Cannot determine layer set file identifier column width' );
		}
		if ( (int)$matches[2] < 48 ) {
			$type = strtolower( $matches[1] );
			$dbw->query( "ALTER TABLE {$tableName} MODIFY COLUMN ls_img_sha1 {$type}(48) NOT NULL", __METHOD__ );
			$updater->output( "   Widened ls_img_sha1 to " . strtoupper( $type ) . "(48).\n" );
		}
		return true;
	}

	/**
	 * P1-012: Make ls_name NOT NULL DEFAULT 'default'.
	 *
	 * SQLite does not support MODIFY COLUMN. The UPDATE to fix NULL values
	 * still runs on both platforms. For SQLite, the base schema already
	 * defines ls_name as NOT NULL DEFAULT 'default' for fresh installs.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function applyLsNameNotNullPatch( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();
		$tableName = $dbw->tableName( 'layer_sets' );

		// Ensure no NULLs remain (runs on both MySQL and SQLite)
		$dbw->query(
			"UPDATE {$tableName} SET ls_name = 'default' WHERE ls_name IS NULL OR ls_name = ''",
			__METHOD__
		);
		$updater->output( "   Ensured all ls_name values are non-empty.\n" );

		if ( $dbw->getType() === 'sqlite' ) {
			$updater->output( "  ...skipping MODIFY COLUMN (SQLite: not supported; base schema is correct).\n" );
			return true;
		}

		$dbw->query(
			"ALTER TABLE {$tableName} MODIFY COLUMN ls_name varchar(255) NOT NULL DEFAULT 'default'",
			__METHOD__
		);
		$updater->output( "   Changed ls_name to NOT NULL DEFAULT 'default'.\n" );

		return true;
	}

	/**
	 * P3-147: Normalize legacy ls_img_name values stored with spaces.
	 *
	 * Historical rows could store both "My Image.jpg" and "My_Image.jpg"
	 * for the same logical file. New writes already use DB keys, so the
	 * migration only touches rows that still contain spaces. If merging those
	 * histories would create duplicate revisions, the group is renumbered in
	 * timestamp order to preserve a single consistent revision chain.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function normalizeLegacyLayerSetImageNames( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();
		$legacyGroups = self::findLegacyImageNameGroups( $dbw );

		if ( $legacyGroups === [] ) {
			$updater->output( "  ...ls_img_name values already normalized.\n" );
			return true;
		}

		$updatedGroups = 0;
		$renumberedGroups = 0;
		$updatedRows = 0;

		foreach ( $legacyGroups as $group ) {
			$result = self::normalizeLegacyImageNameGroup( $dbw, $group );
			if ( $result['updatedRows'] === 0 ) {
				continue;
			}

			$updatedGroups++;
			$updatedRows += $result['updatedRows'];
			if ( $result['renumbered'] ) {
				$renumberedGroups++;
			}
		}

		$summary = "   Normalized {$updatedRows} layer_set rows across {$updatedGroups} image groups";
		if ( $renumberedGroups > 0 ) {
			$summary .= " ({$renumberedGroups} renumbered).";
		} else {
			$summary .= '.';
		}
		$updater->output( $summary . "\n" );

		return true;
	}

	/**
	 * @param IDatabase $dbw
	 * @return array<int,array{normalizedName:string,sha1:string,setName:string,legacyNames:array<int,string>}>
	 */
	private static function findLegacyImageNameGroups( IDatabase $dbw ): array {
		$legacyRows = $dbw->select(
			'layer_sets',
			[ 'ls_img_name', 'ls_img_sha1', 'ls_name' ],
			[
				'ls_img_name ' . $dbw->buildLike(
					$dbw->anyString(),
					' ',
					$dbw->anyString()
				)
			],
			__METHOD__
		);

		$groups = [];
		foreach ( $legacyRows as $row ) {
			// Legacy rows predate named sets and have no name of their own. They
			// are backfilled under a placeholder so they remain addressable; no
			// name is reserved, and lookups never assume this one exists.
			$setName = $row->ls_name ?? 'default';
			if ( $setName === '' ) {
				$setName = 'default';
			}

			$normalizedName = self::normalizeStoredImageName( (string)$row->ls_img_name );
			$key = implode( "\n", [ $normalizedName, (string)$row->ls_img_sha1, $setName ] );

			if ( !isset( $groups[$key] ) ) {
				$groups[$key] = [
					'normalizedName' => $normalizedName,
					'sha1' => (string)$row->ls_img_sha1,
					'setName' => $setName,
					'legacyNames' => []
				];
			}

			$groups[$key]['legacyNames'][(string)$row->ls_img_name] = true;
		}

		foreach ( $groups as &$group ) {
			$group['legacyNames'] = array_keys( $group['legacyNames'] );
		}
		unset( $group );

		return array_values( $groups );
	}

	/**
	 * @param IDatabase $dbw
	 * @param array{normalizedName:string,sha1:string,setName:string,legacyNames:array<int,string>} $group
	 * @return array{updatedRows:int,renumbered:bool}
	 */
	private static function normalizeLegacyImageNameGroup( IDatabase $dbw, array $group ): array {
		$nameCandidates = array_values(
			array_unique( array_merge( [ $group['normalizedName'] ], $group['legacyNames'] ) )
		);

		$result = $dbw->select(
			'layer_sets',
			[ 'ls_id', 'ls_img_name', 'ls_revision', 'ls_timestamp' ],
			[
				'ls_img_name' => $nameCandidates,
				'ls_img_sha1' => $group['sha1'],
				'ls_name' => $group['setName']
			],
			__METHOD__,
			[ 'ORDER BY' => 'ls_timestamp ASC, ls_revision ASC, ls_id ASC' ]
		);

		$rows = [];
		foreach ( $result as $row ) {
			$rows[] = $row;
		}

		if ( $rows === [] ) {
			return [ 'updatedRows' => 0, 'renumbered' => false ];
		}

		$seenRevisions = [];
		$hasRevisionConflict = false;
		foreach ( $rows as $row ) {
			$revision = (int)$row->ls_revision;
			if ( isset( $seenRevisions[$revision] ) ) {
				$hasRevisionConflict = true;
				break;
			}
			$seenRevisions[$revision] = true;
		}

		$dbw->startAtomic( __METHOD__, IDatabase::ATOMIC_CANCELABLE );
		try {
			if ( !$hasRevisionConflict ) {
				$updatedRows = 0;
				foreach ( $rows as $row ) {
					if ( $row->ls_img_name === $group['normalizedName'] ) {
						continue;
					}

					$dbw->update(
						'layer_sets',
						[ 'ls_img_name' => $group['normalizedName'] ],
						[ 'ls_id' => (int)$row->ls_id ],
						__METHOD__
					);
					$updatedRows++;
				}

				$dbw->endAtomic( __METHOD__ );
				return [ 'updatedRows' => $updatedRows, 'renumbered' => false ];
			}

			$maxRevision = 0;
			foreach ( $rows as $row ) {
				$maxRevision = max( $maxRevision, (int)$row->ls_revision );
			}

			foreach ( $rows as $index => $row ) {
				$dbw->update(
					'layer_sets',
					[
						'ls_img_name' => $group['normalizedName'],
						'ls_revision' => $maxRevision + $index + 1
					],
					[ 'ls_id' => (int)$row->ls_id ],
					__METHOD__
				);
			}

			foreach ( $rows as $index => $row ) {
				$dbw->update(
					'layer_sets',
					[ 'ls_revision' => $index + 1 ],
					[ 'ls_id' => (int)$row->ls_id ],
					__METHOD__
				);
			}

			$dbw->endAtomic( __METHOD__ );
			return [ 'updatedRows' => count( $rows ), 'renumbered' => true ];
		} catch ( \Throwable $e ) {
			// cancelAtomic(), not endAtomic(): this method renumbers revisions in
			// two passes, so committing a partial run leaves duplicate ls_revision
			// values behind and the migration cannot be re-run cleanly.
			$dbw->cancelAtomic( __METHOD__ );
			throw $e;
		}
	}

	private static function normalizeStoredImageName( string $imgName ): string {
		return str_replace( ' ', '_', trim( $imgName ) );
	}

	/**
	 * P1-011: Change ON DELETE CASCADE to ON DELETE SET NULL for user FKs.
	 *
	 * SQLite does not support MODIFY COLUMN, DROP FOREIGN KEY, or ADD CONSTRAINT FK.
	 * SQLite also does not enforce FKs by default (PRAGMA foreign_keys = OFF).
	 * The base schema already defines columns as nullable with no FKs for fresh installs.
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function applyFkCascadeToSetNullPatch( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();

		if ( $dbw->getType() === 'sqlite' ) {
			$updater->output( "  ...skipping FK changes (SQLite: FKs not enforced by default).\n" );
			return true;
		}

		$layerSets = $dbw->tableName( 'layer_sets' );

		// layer_sets: make ls_user_id nullable, then change FK action
		try {
			$dbw->query(
				"ALTER TABLE {$layerSets} MODIFY COLUMN ls_user_id int unsigned DEFAULT NULL",
				__METHOD__
			);
			$dbw->query(
				"ALTER TABLE {$layerSets} DROP FOREIGN KEY fk_layer_sets_user_id",
				__METHOD__
			);
			$dbw->query(
				"ALTER TABLE {$layerSets} ADD CONSTRAINT fk_layer_sets_user_id" .
				" FOREIGN KEY (ls_user_id) REFERENCES {$dbw->tableName( 'user' )} (user_id)" .
				" ON DELETE SET NULL",
				__METHOD__
			);
			$updater->output( "   Changed layer_sets FK to SET NULL.\n" );
		} catch ( \Wikimedia\Rdbms\DBQueryError $e ) {
			$message = $e->getMessage();
			if ( strpos( $message, 'check that it exists' ) !== false ||
				 strpos( $message, 'FOREIGN KEY' ) !== false ) {
				$updater->output( "   ...layer_sets FK already dropped or changed.\n" );
			} else {
				throw $e;
			}
		}

		return true;
	}

	/**
	 * P2-022: Drop all FK constraints to comply with MW schema conventions.
	 *
	 * MediaWiki core does not use FK constraints; they cause issues with
	 * maintenance scripts, schema migrations, and SQLite compatibility.
	 * Application-level enforcement is used instead.
	 *
	 * SQLite: No-op because SQLite doesn't support DROP FOREIGN KEY and
	 * doesn't enforce FKs by default (PRAGMA foreign_keys = OFF).
	 *
	 * @param DatabaseUpdater $updater
	 * @return bool
	 */
	public static function applyDropForeignKeysPatch( DatabaseUpdater $updater ): bool {
		$dbw = $updater->getDB();

		if ( $dbw->getType() === 'sqlite' ) {
			$updater->output( "  ...skipping FK drop (SQLite: FKs not supported/enforced).\n" );
			return true;
		}

		$fksToDrop = [
			'layer_sets' => [ 'fk_layer_sets_user_id' ],
		];

		foreach ( $fksToDrop as $table => $fks ) {
			$tableName = $dbw->tableName( $table );
			foreach ( $fks as $fkName ) {
				try {
					$dbw->query(
						"ALTER TABLE {$tableName} DROP FOREIGN KEY {$fkName}",
						__METHOD__
					);
					$updater->output( "   Dropped FK {$fkName} from {$table}.\n" );
				} catch ( \Wikimedia\Rdbms\DBQueryError $e ) {
					$message = $e->getMessage();
					if ( strpos( $message, 'check that it exists' ) !== false ||
						 strpos( $message, "Can't DROP" ) !== false ) {
						$updater->output( "   ...FK {$fkName} already dropped.\n" );
					} else {
						throw $e;
					}
				}
			}
		}

		return true;
	}

	/** @var LoggerInterface|null */
	private ?LoggerInterface $logger;

	/** @var IConnectionProvider|null */
	private ?IConnectionProvider $connectionProvider;

	/** @var array Schema version requirements */
	private const SCHEMA_REQUIREMENTS = [
		'layer_sets' => [
			'required_columns' => [
				'ls_id', 'ls_img_name', 'ls_img_major_mime', 'ls_img_minor_mime',
				'ls_img_sha1', 'ls_json_blob', 'ls_user_id', 'ls_timestamp',
				'ls_revision', 'ls_name', 'ls_page', 'ls_size', 'ls_layer_count'
			],
			'optional_columns' => [
				// All columns are now required in current schema
			]
		]
	];

	/** @var string Current extension version */
	private const CURRENT_VERSION = '1.5.58';

	/** @var array Cached schema validation results */
	private $schemaCache = [];

	/** @var bool|null Cached result of isSchemaReady() */
	private $schemaReadyResult = null;

	/**
	 * @param LoggerInterface|null $logger Logger instance (injected via DI)
	 * @param IConnectionProvider|null $connectionProvider DB connection provider (injected via DI)
	 */
	public function __construct( ?LoggerInterface $logger = null, ?IConnectionProvider $connectionProvider = null ) {
		$this->logger = $logger;
		$this->connectionProvider = $connectionProvider;
	}

	/**
	 * Check if the database schema is properly installed and up to date
	 *
	 * @return bool True if schema is available and current
	 */
	public function isSchemaReady(): bool {
		// Cache the result to avoid repeated DB queries within the same request
		if ( $this->schemaReadyResult !== null ) {
			return $this->schemaReadyResult;
		}

		try {
			foreach ( self::SCHEMA_REQUIREMENTS as $table => $requirements ) {
				if ( !$this->validateTableSchema( $table ) ) {
					$this->schemaReadyResult = false;
					return false;
				}
			}
			$this->schemaReadyResult = true;
			return true;
		} catch ( \Throwable $e ) {
			if ( $this->logger ) {
				$this->logger->error( 'Schema validation failed', [
					'error' => $e->getMessage(),
					'table' => $table ?? 'unknown'
				] );
			}
			return false;
		}
	}

	/**
	 * Get the current schema version for a table
	 *
	 * @param string $table Table name
	 * @return string Schema version or 'unknown'
	 */
	public function getTableVersion( string $table ): string {
		if ( !isset( self::SCHEMA_REQUIREMENTS[$table] ) ) {
			return 'unknown';
		}

		$requirements = self::SCHEMA_REQUIREMENTS[$table];
		// Base version before optional columns
		$version = '0.7.0';

		// Check which optional columns exist to determine version
		foreach ( $requirements['optional_columns'] as $column => $addedInVersion ) {
			if ( $this->columnExists( $table, $column ) ) {
				if ( version_compare( $addedInVersion, $version, '>' ) ) {
					$version = $addedInVersion;
				}
			}
		}

		return $version;
	}

	/**
	 * Check if a specific table feature is available
	 *
	 * @param string $table Table name
	 * @param string $feature Feature name (column name)
	 * @return bool True if feature is available
	 */
	public function hasFeature( string $table, string $feature ): bool {
		$cacheKey = "{$table}.{$feature}";

		if ( isset( $this->schemaCache[$cacheKey] ) ) {
			return $this->schemaCache[$cacheKey];
		}

		$available = false;

		if ( isset( self::SCHEMA_REQUIREMENTS[$table] ) ) {
			$requirements = self::SCHEMA_REQUIREMENTS[$table];

			// Check if it's a required column (always available)
			if ( in_array( $feature, $requirements['required_columns'], true ) ) {
				$available = true;
			} elseif ( isset( $requirements['optional_columns'][$feature] ) ) {
				// Check if it's an optional column that exists
				$available = $this->columnExists( $table, $feature );
			}
		}

		$this->schemaCache[$cacheKey] = $available;
		return $available;
	}

	/**
	 * Get list of missing schema features
	 *
	 * @return array List of missing features with recommendations
	 */
	public function getMissingFeatures(): array {
		$missing = [];

		foreach ( self::SCHEMA_REQUIREMENTS as $table => $requirements ) {
			// Check required columns
			foreach ( $requirements['required_columns'] as $column ) {
				if ( !$this->columnExists( $table, $column ) ) {
					$missing[] = [
						'type' => 'required_column',
						'table' => $table,
						'column' => $column,
						'severity' => 'critical',
						'action' => 'Run maintenance/update.php to create missing tables'
					];
				}
			}

			// Check optional columns
			foreach ( $requirements['optional_columns'] as $column => $version ) {
				if ( !$this->columnExists( $table, $column ) ) {
					$missing[] = [
						'type' => 'optional_column',
						'table' => $table,
						'column' => $column,
						'version' => $version,
						'severity' => 'warning',
						'action' => 'Run maintenance/update.php to add performance columns'
					];
				}
			}
		}

		return $missing;
	}

	/**
	 * Validate that a table has the expected schema
	 *
	 * @param string $table Table name
	 * @return bool True if table schema is valid
	 */
	private function validateTableSchema( string $table ): bool {
		if ( !isset( self::SCHEMA_REQUIREMENTS[$table] ) ) {
			return false;
		}

		$requirements = self::SCHEMA_REQUIREMENTS[$table];

		// Check that all required columns exist
		foreach ( $requirements['required_columns'] as $column ) {
			if ( !$this->columnExists( $table, $column ) ) {
				if ( $this->logger ) {
					$this->logger->error( "Missing required column in {$table}: {$column}" );
				}
				return false;
			}
		}

		return true;
	}

	/**
	 * Check if a column exists in a table
	 *
	 * This method uses MediaWiki's proper database abstraction
	 * and caches results to avoid repeated database queries.
	 *
	 * @param string $table Table name
	 * @param string $column Column name
	 * @return bool True if column exists
	 */
	private function columnExists( string $table, string $column ): bool {
		try {
			if ( !$this->connectionProvider ) {
				return false;
			}
			$dbr = $this->connectionProvider->getReplicaDatabase();

			// Use MediaWiki's fieldExists method which is designed for this purpose
			return $dbr->fieldExists( $table, $column, __METHOD__ );
		} catch ( \Throwable $e ) {
			if ( $this->logger ) {
				$this->logger->warning( "Failed to check column existence", [
					'table' => $table,
					'column' => $column,
					'error' => $e->getMessage()
				] );
			}
			// Default to false for safety
			return false;
		}
	}

	/**
	 * Clear the schema cache
	 *
	 * This should be called after schema updates to ensure
	 * fresh validation results.
	 */
	public function clearCache(): void {
		$this->schemaCache = [];
		$this->schemaReadyResult = null;
	}

	/**
	 * Get schema information for debugging
	 *
	 * @return array Schema status information
	 */
	public function getSchemaInfo(): array {
		$info = [
			'extension_version' => self::CURRENT_VERSION,
			'schema_ready' => $this->isSchemaReady(),
			'tables' => []
		];

		foreach ( self::SCHEMA_REQUIREMENTS as $table => $requirements ) {
			$tableInfo = [
				'version' => $this->getTableVersion( $table ),
				'required_columns' => [],
				'optional_columns' => []
			];

			foreach ( $requirements['required_columns'] as $column ) {
				$tableInfo['required_columns'][$column] = $this->columnExists( $table, $column );
			}

			foreach ( $requirements['optional_columns'] as $column => $version ) {
				$tableInfo['optional_columns'][$column] = [
					'exists' => $this->columnExists( $table, $column ),
					'added_in_version' => $version
				];
			}

			$info['tables'][$table] = $tableInfo;
		}

		$info['missing_features'] = $this->getMissingFeatures();

		return $info;
	}
}
