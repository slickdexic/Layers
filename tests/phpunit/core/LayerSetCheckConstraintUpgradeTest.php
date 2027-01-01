<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Database\LayersSchemaManager;
use MediaWiki\Installer\DatabaseUpdater;
use Wikimedia\Rdbms\IDatabase;

/**
 * @covers \MediaWiki\Extension\Layers\Database\LayersSchemaManager::runCheckConstraintsPatch
 * @group Database
 */
class LayerSetCheckConstraintUpgradeTest extends \MediaWikiIntegrationTestCase {
	public function testChecksAreOwnedByEachPhysicalTableAndObsoleteIdentifierLimitIsReplaced(): void {
		$db = $this->getDb();
		if ( $db->getType() !== 'mysql' || ( stripos( $db->getServerInfo(), 'MariaDB' ) === false &&
			version_compare( $db->getServerVersion(), '8.0.16', '<' ) ) ) {
			$this->markTestSkipped( 'Requires enforced MySQL/MariaDB CHECK constraints' );
		}
		$this->assertSame( self::dbPrefix(), $db->tablePrefix() );
		$suffix = bin2hex( random_bytes( 5 ) );
		$logicalA = 'layers_check_upgrade_' . $suffix . '_a';
		$logicalB = 'layers_check_upgrade_' . $suffix . '_b';
		$tableA = $db->tableName( $logicalA );
		$dropCheck = stripos( $db->getServerInfo(), 'MariaDB' ) !== false ? 'DROP CONSTRAINT ' : 'DROP CHECK ';
		$created = [];
		try {
			foreach ( [ $logicalA, $logicalB ] as $logical ) {
				$this->assertFalse( $db->tableExists( $logical, __METHOD__ ) );
				$table = $db->tableName( $logical );
				// Native ordinary tables are required: MySQL does not list temporary
				// table CHECK constraints in information_schema.
				$db->query( "CREATE TABLE {$table} (ls_size int unsigned NOT NULL,
					ls_layer_count smallint unsigned NOT NULL, ls_revision int unsigned NOT NULL,
					ls_img_name varbinary(255) NOT NULL, ls_img_sha1 varbinary(48) NOT NULL)", __METHOD__ );
				$created[] = $logical;
				$this->runUpdateOn( $db, $logical );
			}
			$checksA = $this->checks( $db, $logicalA );
			$checksB = $this->checks( $db, $logicalB );
			$this->assertCount( 7, $checksA );
			$this->assertCount( 7, $checksB );
			$this->assertSame( [], array_intersect_key( $checksA, $checksB ) );
			$identifierNames = array_keys( array_filter( $checksA, static fn ( string $name ): bool =>
				str_starts_with( $name, 'chk_ls_img_sha1_format_' ), ARRAY_FILTER_USE_KEY ) );
			$this->assertCount( 1, $identifierNames );
			$identifierName = $identifierNames[0];
			$quotedIdentifier = $db->addIdentifierQuotes( $identifierName );
			$this->assertStringContainsString( '<=48', str_replace( ' ', '', $checksA[$identifierName] ) );

			// Reproduce the exact obsolete expression under this table's unique
			// name, without borrowing the global legacy name from another wiki.
			$db->query( "ALTER TABLE {$tableA} {$dropCheck}{$quotedIdentifier}", __METHOD__ );
			$db->query( "ALTER TABLE {$tableA} ADD CONSTRAINT {$quotedIdentifier}
				CHECK (ls_img_sha1 IS NULL OR LENGTH(ls_img_sha1) <= 40)", __METHOD__ );
			$customName = 'layers_upgrade_custom_' . $suffix;
			$quotedCustom = $db->addIdentifierQuotes( $customName );
			$db->query( "ALTER TABLE {$tableA} ADD CONSTRAINT {$quotedCustom} CHECK (ls_revision <= 123)", __METHOD__ );
			$row = [ 'ls_size' => 1, 'ls_layer_count' => 1, 'ls_revision' => 1, 'ls_img_name' => 'Synthetic' ];
			$original = str_repeat( 'a', 31 );
			$db->newInsertQueryBuilder()->insertInto( $logicalA )->row( $row + [ 'ls_img_sha1' => $original ] )
				->caller( __METHOD__ )->execute();
			$oldChecks = $this->checks( $db, $logicalA );
			$this->assertStringContainsString( '<=40', str_replace( ' ', '', $oldChecks[$identifierName] ) );
			$this->runUpdateOn( $db, $logicalA );
			$updated = $this->checks( $db, $logicalA );
			$this->assertCount( 8, $updated );
			$this->assertStringContainsString( '<=48', str_replace( ' ', '', $updated[$identifierName] ) );
			unset( $oldChecks[$identifierName] );
			$this->assertSame( $oldChecks, array_intersect_key( $updated, $oldChecks ) );
			$this->assertSame( $checksB, $this->checks( $db, $logicalB ), 'Other table checks are preserved' );
			$foreign = 'foreign_' . sha1( 'Example.jpg' );
			$db->newInsertQueryBuilder()->insertInto( $logicalA )->row( $row + [ 'ls_img_sha1' => $foreign ] )
				->caller( __METHOD__ )->execute();
			$values = $db->newSelectQueryBuilder()->select( 'ls_img_sha1' )->from( $logicalA )
				->orderBy( 'ls_img_sha1' )->caller( __METHOD__ )->fetchFieldValues();
			$this->assertSame( [ $original, $foreign ], $values );
			$this->runUpdateOn( $db, $logicalA );
			$this->runUpdateOn( $db, $logicalB );
			$this->assertSame( $updated, $this->checks( $db, $logicalA ) );
			$this->assertSame( $checksB, $this->checks( $db, $logicalB ) );
		} finally {
			foreach ( $created as $logical ) {
				$db->dropTable( $logical, __METHOD__ );
			}
		}
	}

	/** Execute the real updater against one explicit test table, never the wiki's table. */
	private function runUpdateOn( IDatabase $db, string $logical ): void {
		$proxy = $this->createMock( IDatabase::class );
		$proxy->method( 'getType' )->willReturn( $db->getType() );
		$proxy->method( 'getServerInfo' )->willReturn( $db->getServerInfo() );
		$proxy->method( 'getServerVersion' )->willReturn( $db->getServerVersion() );
		$proxy->method( 'tableName' )->willReturnCallback(
			static fn ( string $name, string $format = 'quoted' ) => $db->tableName( $logical, $format )
		);
		$proxy->method( 'addQuotes' )->willReturnCallback( static fn ( $value ) => $db->addQuotes( $value ) );
		$proxy->method( 'addIdentifierQuotes' )->willReturnCallback( static fn ( $value ) =>
			$db->addIdentifierQuotes( $value ) );
		$proxy->method( 'query' )->willReturnCallback( static fn ( $sql, $method ) => $db->query( $sql, $method ) );
		$updater = $this->createMock( DatabaseUpdater::class );
		$updater->method( 'getDB' )->willReturn( $proxy );
		$this->assertTrue( LayersSchemaManager::runCheckConstraintsPatch( $updater ) );
	}

	private function checks( IDatabase $db, string $logical ): array {
		$raw = $db->tableName( $logical, 'raw' );
		$join = stripos( $db->getServerInfo(), 'MariaDB' ) !== false ? ' AND cc.TABLE_NAME = tc.TABLE_NAME' : '';
		$rows = $db->query( 'SELECT tc.CONSTRAINT_NAME AS n, cc.CHECK_CLAUSE AS c' .
			' FROM information_schema.TABLE_CONSTRAINTS AS tc JOIN information_schema.CHECK_CONSTRAINTS AS cc' .
			' ON tc.CONSTRAINT_SCHEMA = cc.CONSTRAINT_SCHEMA AND tc.CONSTRAINT_NAME = cc.CONSTRAINT_NAME' . $join .
			' WHERE tc.TABLE_SCHEMA=DATABASE() AND tc.TABLE_NAME=' . $db->addQuotes( $raw ) .
			" AND tc.CONSTRAINT_TYPE='CHECK'", __METHOD__ );
		$result = [];
		foreach ( $rows as $row ) {
			// MySQL/MariaDB presentation of the SQL may add parentheses.
			$result[$row->n] = preg_replace( '/\s+/', ' ', $row->c );
		}
		ksort( $result );
		return $result;
	}
}
