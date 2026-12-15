<?php

declare( strict_types=1 );

/**
 * Pre-deployment inventory. Run this file alone against the OLD installation.
 * @file
 * @ingroup Maintenance
 * @license GPL-2.0-or-later
 */

$IP = getenv( 'MW_INSTALL_PATH' );
if ( $IP === false ) {
	$IP = __DIR__ . '/../../..';
}
require_once "$IP/maintenance/Maintenance.php";

use MediaWiki\Maintenance\Maintenance;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use Wikimedia\Rdbms\IDatabase;
use Wikimedia\Rdbms\IDBAccessObject;

/** Self-contained so that the installed extension can remain on its original version. */
class CheckLayersSharedReports extends Maintenance {
	private const HOLD = 'This wiki uses shared Layers reports. ' .
		'Review existing tables and cached reports before upgrading.';

	// Cargo accepts any subset, including just one field and an implicit table.
	private const FIELDS = [
		'surface_id', 'surface_label', 'surface_kind', 'source_file', 'source_page', 'drawing_text',
		'page', 'revision', 'layer_set', 'kind', 'layer', 'type', 'text', 'link_target'
	];

	private array $reasons = [];
	private array $stores = [];
	private array $queries = [];
	private array $tables = [];
	private array $physical = [];
	private int $checked = 0;

	public function __construct() {
		parent::__construct();
		$this->addDescription( 'Inventory optional Layers reporting before changing the installed files.' );
		$this->addOption( 'confirm-no-prior-reports',
			'Confirm independent review found no prior shared Layers reports, including external and cached copies.' );
	}

	/** @inheritDoc */
	public function execute() {
		$report = $this->inventory( $this->hasOption( 'confirm-no-prior-reports' ) );
		$this->output( json_encode( $report, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR ) . "\n" );
		if ( $report['storePageIds'] ) {
			$this->fatalError( self::HOLD );
		}
		// Unknown history also stops the upgrade. Do not assert use on an ordinary SOP wiki.
		return !$report['reasons'];
	}

	/** A manual check of historical copies can never override a finding. */
	public function inventory( bool $reviewed ): array {
		$this->reasons = $this->stores = $this->queries = $this->tables = $this->physical = [];
		$this->checked = 0;
		$cargo = class_exists( 'CargoUtils' );
		try {
			$db = $this->getServiceContainer()->getConnectionProvider()->getPrimaryDatabase();
			$this->inspectPages( $db );
			$this->inspectTables( $db, $cargo );
		} catch ( Throwable $e ) {
			// An incomplete scan must never produce a clean result. Do not print DB or page contents.
			$this->reasons[] = 'inventory-incomplete';
		}
		if ( !$reviewed ) {
			$this->reasons[] = 'prior-publication-and-cache-review-required';
		}
		return [
			'status' => $this->reasons ? 'hold' : 'no-report-use-identified',
			'cargoLoaded' => $cargo,
			'pagesChecked' => $this->checked,
			'storePageIds' => $this->stores,
			'possibleQueryPageIds' => $this->queries,
			'declarations' => $this->tables,
			'physicalTables' => $this->physical,
			'reasons' => array_values( array_unique( $this->reasons ) ),
		];
	}

	/** Read main slots in bounded batches without executing templates or store callbacks. */
	private function inspectPages( IDatabase $db ): void {
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$last = 0;
		do {
			$pages = $db->newSelectQueryBuilder()->select( [ 'page_id', 'page_latest' ] )
				->from( 'page' )->where( $db->expr( 'page_id', '>', $last ) )->orderBy( 'page_id' )
				->limit( 100 )->caller( __METHOD__ )->fetchResultSet();
			foreach ( $pages as $page ) {
				$last = (int)$page->page_id;
				$rev = $lookup->getRevisionById( (int)$page->page_latest, IDBAccessObject::READ_LATEST );
				if ( !$rev || $rev->getPageId() !== $last || $rev->isDeleted( RevisionRecord::DELETED_TEXT ) ) {
					$this->reasons[] = 'unavailable-revision';
					continue;
				}
				$content = $rev->getContent( SlotRecord::MAIN );
				if ( !$content ) {
					$this->reasons[] = 'unavailable-content';
					continue;
				}
				$this->checked++;
				$text = $content->serialize();
				if ( preg_match( '/#\s*layers[ _]+cargo[ _]+store\b/i', $text ) ) {
					$this->stores[] = $last;
					$this->reasons[] = 'store-reference';
				}
				if ( preg_match( '/#\s*cargo[ _]+(?:query|compound[ _]+query)\b/i', $text ) ) {
					$this->queries[] = $last;
				}
			}
		} while ( $pages->numRows() === 100 );
	}

	/** Cargo keeps declaration metadata on the wiki and may store data on a different connection. */
	private function inspectTables( IDatabase $db, bool $cargo ): void {
		$metadata = $db->tableExists( 'cargo_tables', __METHOD__ );
		$owners = $db->tableExists( 'cargo_pages', __METHOD__ );
		if ( !$cargo && !$metadata && !$owners ) {
			$props = $db->newSelectQueryBuilder()->select( 'pp_page' )->from( 'page_props' )
				->where( [ 'pp_propname' => [ 'CargoTableName', 'CargoFields', 'CargoAttachedTable' ] ] )
				->caller( __METHOD__ )->fetchField();
			if ( $props !== false ) {
				$this->reasons[] = 'retained-cargo-declarations';
			}
			return;
		}
		if ( !$metadata || !$owners || !$cargo ) {
			$this->reasons[] = 'cargo-inventory-unavailable';
		}
		$known = [];
		if ( $metadata ) {
			$rows = $db->newSelectQueryBuilder()->from( 'cargo_tables' )
				->select( [ 'template_id', 'main_table', 'field_tables', 'field_helper_tables', 'table_schema' ] )
				->caller( __METHOD__ )->fetchResultSet();
			foreach ( $rows as $row ) {
				$name = $row->main_table;
				$fields = array_keys( $this->decode( $row->table_schema ) );
				$helpers = array_merge( $this->decode( $row->field_tables ),
					$this->decode( $row->field_helper_tables ) );
				$this->tables[$name] = [
					'templateId' => (int)$row->template_id, 'fields' => $fields, 'helpers' => $helpers
				];
				if ( !$fields || array_intersect( self::FIELDS, array_map( 'strtolower', $fields ) ) ) {
					$this->reasons[] = 'possible-report-schema';
				}
				foreach ( array_merge( [ $name ], $helpers ) as $table ) {
					$known[$table] = true;
				}
			}
		}
		if ( $owners ) {
			$names = $db->newSelectQueryBuilder()->select( 'table_name' )->distinct()->from( 'cargo_pages' )
				->caller( __METHOD__ )->fetchFieldValues();
			if ( array_diff( $names, array_keys( $this->tables ) ) ) {
				$this->reasons[] = 'unmapped-cargo-rows';
			}
		}
		if ( !$cargo ) {
			return;
		}
		// Opening a missing SQLite database could create a file.
		$file = $GLOBALS['wgCargoDBfilePath'] ?? '';
		if ( $file !== '' && !is_file( $file ) ) {
			$this->reasons[] = 'missing-cargo-database';
			return;
		}
		$cdb = CargoUtils::getDB();
		$prefix = (string)$cdb->tablePrefix();
		if ( $prefix === '' ) {
			$this->reasons[] = 'unknown-table-prefix';
			return;
		}
		foreach ( $cdb->listTables( $prefix, __METHOD__ ) as $physical ) {
			if ( !str_starts_with( $physical, $prefix ) ) {
				$this->reasons[] = 'unknown-table-prefix';
				continue;
			}
			$name = substr( $physical, strlen( $prefix ) );
			$this->physical[] = $name;
			if ( str_ends_with( $name, '___files' ) && isset( $this->tables[substr( $name, 0, -8 )] ) ) {
				continue;
			}
			if ( !isset( $known[$name] ) ) {
				$this->reasons[] = 'unmapped-physical-table';
			}
		}
		if ( array_diff( array_keys( $known ), $this->physical ) ) {
			$this->reasons[] = 'missing-physical-table';
		}
	}

	/** Decode only Cargo's array metadata, never PHP objects. */
	private function decode( string $encoded ): array {
		$value = unserialize( $encoded, [ 'allowed_classes' => false ] );
		if ( !is_array( $value ) ) {
			throw new UnexpectedValueException();
		}
		return $value;
	}
}

$maintClass = CheckLayersSharedReports::class;
require_once RUN_MAINTENANCE_IF_MAIN;
