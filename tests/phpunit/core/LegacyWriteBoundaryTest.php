<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Request\FauxRequest;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @coversNothing
 * @group Database
 * @group API
 */
class LegacyWriteBoundaryTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	private function expectRefusal( array $params, string $code ): void {
		try {
			$this->doApiRequestWithToken( $params, null, $this->actor );
			$this->fail( $params['action'] . ' unexpectedly succeeded' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, $code ), $e->getMessage() );
		}
	}

	private function sharedRows( string $name ): array {
		$rows = [];
		foreach ( $this->getDb()->select(
			'layer_sets', '*', [ 'ls_img_name' => $name ], __METHOD__, [ 'ORDER BY' => 'ls_id' ]
		) as $row ) {
			$rows[] = (array)$row;
		}
		return $rows;
	}

	public function testRetainedSetsRejectLegacyWritesAfterMigration(): void {
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideUserPermissions( $this->actor, [ 'read', 'edit', 'editlayers', 'upload' ] );
		$file = $this->upload( 'Retained_set.png' );
		$this->saveSet( $file, 'annotations', 1, 'Existing note' );
		$name = $file->getName();
		$before = $this->sharedRows( $name );
		$this->assertCount( 1, $before );
		$delete = [ 'action' => 'layersdelete', 'filename' => $name ];
		$this->expectRefusal( $delete, 'missingparam' );
		$this->assertSame( $before, $this->sharedRows( $name ) );

		try {
			MigrationState::markComplete( $this->getDb() );
			$this->expectRefusal( [
				'action' => 'layerssave', 'filename' => $name, 'setname' => 'annotations', 'data' => '[]'
			], 'migrated' );
			$this->expectRefusal( [
				'action' => 'layersrename', 'filename' => $name, 'oldname' => 'annotations', 'newname' => 'other'
			], 'migrated' );
			$this->expectRefusal( $delete + [ 'setname' => 'annotations' ], 'migrated' );
			$this->assertSame( $before, $this->sharedRows( $name ) );
		} finally {
			MigrationState::clear( $this->getDb() );
		}
	}
}
