<?php

namespace MediaWiki\Extension\Layers\Tests\Unit\Database;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Database\LayersSchemaManager;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;
use Wikimedia\Rdbms\IDatabase;
use Wikimedia\Rdbms\IResultWrapper;
use Wikimedia\Rdbms\LoadBalancer;

/**
 * @coversDefaultClass \MediaWiki\Extension\Layers\Database\LayersDatabase
 * @group Layers
 */
class LayersDatabaseTest extends \MediaWikiUnitTestCase {

	/** @var LoadBalancer|MockObject */
	private $loadBalancer;

	/** @var IDatabase|MockObject */
	private $dbw;

	/** @var IDatabase|MockObject */
	private $dbr;

	/** @var LoggerInterface|MockObject */
	private $logger;

	/** @var \HashConfig */
	private $config;

	/** @var LayersSchemaManager|MockObject */
	private $schemaManager;

	protected function setUp(): void {
		parent::setUp();

		$this->dbw = $this->createMock( IDatabase::class );
		$this->dbr = $this->createMock( IDatabase::class );
		$this->loadBalancer = $this->createMock( LoadBalancer::class );
		$this->logger = $this->createMock( LoggerInterface::class );
		$this->schemaManager = $this->createMock( LayersSchemaManager::class );

		$this->config = new \HashConfig( [
			'LayersDefaultSetName' => 'default',
			// 2MB max JSON size
			'LayersMaxBytes' => 2097152,
			'LayersMaxLayerCount' => 100,
			'LayersMaxNamedSets' => 15,
			'LayersMaxRevisionsPerSet' => 25,
		] );

		$this->loadBalancer->method( 'getPrimaryDatabase' )
			->willReturn( $this->dbw );
		$this->loadBalancer->method( 'getReplicaDatabase' )
			->willReturn( $this->dbr );
	}

	/**
	 * Create a LayersDatabase instance for testing
	 *
	 * @return LayersDatabase
	 */
	private function createLayersDatabase(): LayersDatabase {
		return new LayersDatabase(
			$this->loadBalancer,
			$this->config,
			$this->logger,
			$this->schemaManager
		);
	}

	/** @covers ::saveLayerSet @covers ::getNamedSetOwner @covers ::pruneOldRevisions */
	public function testCreatorSurvivesPruningByAnotherEditor(): void {
		$this->config = new \HashConfig( [
			'LayersMaxBytes' => 2097152, 'LayersMaxNamedSets' => 15, 'LayersMaxRevisionsPerSet' => 1
		] );
		$latest = null;
		$this->dbw->method( 'selectField' )->willReturnCallback(
			static function ( $table, $field ) use ( &$latest ) {
				return $field === 'MAX(ls_revision)' ? ( $latest->ls_revision ?? 0 ) : ( $latest ? 1 : 0 );
			}
		);
		$this->dbw->method( 'selectRow' )->willReturnCallback(
			static function ( $table, $fields, $conds ) use ( &$latest ) {
				return isset( $conds['ls_revision'] ) && ( $latest->ls_revision ?? 0 ) !== $conds['ls_revision']
					? false : $latest;
			}
		);
		$this->dbw->method( 'insert' )->willReturnCallback(
			static function ( $table, $row ) use ( &$latest ) {
				// Model retention=1: only the newest saved row remains readable.
				$latest = (object)$row;
			}
		);
		$this->dbw->method( 'insertId' )->willReturn( 1 );
		$this->dbw->method( 'timestamp' )->willReturn( '20260906120000' );
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 1 ] );
		$this->dbw->method( 'makeList' )->willReturn( '1' );
		$this->dbw->method( 'affectedRows' )->willReturn( 1 );
		$db = $this->createLayersDatabase();
		foreach ( [ 10, 20, 30 ] as $userId ) {
			$this->assertNotNull( $db->saveLayerSet(
				'Test.pdf', [ 'sha1' => 'abc123', 'mime' => 'application/pdf' ], [], $userId, 'notes',
				[ 'ownerId' => 99 ]
			) );
			$this->assertSame( 10, $db->getNamedSetOwner( 'Test.pdf', 'abc123', 'notes' ) );
		}
		$this->assertSame( 3, $latest->ls_revision );
		$this->assertSame( 30, $latest->ls_user_id );
	}

	/** @covers ::getNamedSetOwner */
	public function testPrunedLegacyCreatorIsUnknown(): void {
		$this->dbw->method( 'selectRow' )->willReturnOnConsecutiveCalls(
			(object)[ 'ls_revision' => 51, 'ls_user_id' => 20, 'ls_json_blob' => '{"layers":[]}' ], false
		);
		$this->assertNull( $this->createLayersDatabase()->getNamedSetOwner( 'Test.pdf', 'abc123', 'notes' ) );
	}

	/** @covers ::getNamedSetOwner */
	public function testLegacyCreatorUsesRevisionOneRatherThanLatestEditor(): void {
		$this->dbw->method( 'selectRow' )->willReturnOnConsecutiveCalls(
			(object)[ 'ls_revision' => 2, 'ls_user_id' => 20, 'ls_json_blob' => '{}' ],
			(object)[ 'ls_revision' => 1, 'ls_user_id' => 10, 'ls_json_blob' => '{}' ]
		);
		$this->assertSame( 10, $this->createLayersDatabase()->getNamedSetOwner( 'Test.pdf', 'abc123', 'notes' ) );
	}

	/**
	 * @covers ::deleteNamedSet
	 * @covers ::renameNamedSet
	 * @dataProvider provideOwnershipMutations
	 */
	public function testMutationChecksEveryPageUnderLock( string $operation, bool $sameOwner ): void {
		$rows = [
			(object)[ 'ls_id' => 11, 'ls_page' => 1, 'ls_revision' => 1, 'ls_user_id' => 10, 'ls_json_blob' => '{}' ],
			(object)[ 'ls_id' => 22, 'ls_page' => 2, 'ls_revision' => 3, 'ls_user_id' => 30,
				'ls_json_blob' => json_encode( [ 'ownerId' => $sameOwner ? 10 : 20 ] ) ]
		];
		$this->dbw->expects( $this->once() )->method( 'startAtomic' );
		$this->dbw->expects( $this->once() )->method( 'select' )->with(
			'layer_sets', $this->anything(),
			$this->callback( static function ( $conds ) {
				return !isset( $conds['ls_page'] );
			} ),
			$this->anything(), $this->callback( static function ( $options ) {
				return in_array( 'FOR UPDATE', $options );
			} )
		)->willReturn( $this->createResultWrapper( $rows ) );
		$this->dbw->method( 'selectField' )->willReturnCallback(
			static function ( $table, $field ) use ( $sameOwner ) {
				return $field === 'ls_json_blob' ? json_encode( [ 'ownerId' => $sameOwner ? 10 : 20 ] ) : 0;
			}
		);
		$this->dbw->method( 'affectedRows' )->willReturn( 2 );
		$mutation = $this->dbw->expects( $sameOwner ? $this->once() : $this->never() )
			->method( $operation === 'delete' ? 'delete' : 'update' );
		$authorized = $this->callback( static function ( $conds ) {
			// A concurrent new revision must not expand the authorized scope.
			return $conds['ls_id'] === [ 11, 22 ];
		} );
		if ( $operation === 'delete' ) {
			$mutation->with( 'layer_sets', $authorized );
		} else {
			$mutation->with( 'layer_sets', [ 'ls_name' => 'renamed' ], $authorized );
		}
		$this->dbw->expects( $sameOwner ? $this->never() : $this->once() )->method( 'cancelAtomic' );
		if ( !$sameOwner ) {
			$this->expectException( \DomainException::class );
		}
		$db = $this->createLayersDatabase();
		$result = $operation === 'delete'
			? $db->deleteNamedSet( 'Test.pdf', 'abc123', 'notes', null, 10 )
			: $db->renameNamedSet( 'Test.pdf', 'abc123', 'notes', 'renamed', null, 10 );
		$this->assertEquals( $operation === 'delete' ? 2 : true, $result );
	}

	/** @return array */
	public static function provideOwnershipMutations(): array {
		return [ [ 'delete', true ], [ 'delete', false ], [ 'rename', true ], [ 'rename', false ] ];
	}

	/**
	 * Create a LayersDatabase instance with a LoadBalancer that returns null connections
	 * Used for testing error paths when database is unavailable
	 *
	 * @return LayersDatabase
	 */
	private function createLayersDatabaseWithNoDb(): LayersDatabase {
		$nullLoadBalancer = $this->createMock( LoadBalancer::class );
		$nullLoadBalancer->method( 'getPrimaryDatabase' )->willReturn( null );
		$nullLoadBalancer->method( 'getReplicaDatabase' )->willReturn( null );

		return new LayersDatabase(
			$nullLoadBalancer,
			$this->config,
			$this->logger,
			$this->schemaManager
		);
	}

	/**
	 * Helper to create mock result wrapper
	 *
	 * @param array $rows Array of stdClass objects
	 * @return IResultWrapper|MockObject
	 */
	private function createResultWrapper( array $rows ): MockObject {
		$result = $this->createMock( IResultWrapper::class );
		$iterator = new \ArrayIterator( $rows );
		$result->method( 'rewind' )->willReturnCallback( static function () use ( $iterator ) {
			$iterator->rewind();
		} );
		$result->method( 'valid' )->willReturnCallback( static function () use ( $iterator ) {
			return $iterator->valid();
		} );
		$result->method( 'current' )->willReturnCallback( static function () use ( $iterator ) {
			return $iterator->current();
		} );
		$result->method( 'next' )->willReturnCallback( static function () use ( $iterator ) {
			$iterator->next();
		} );
		$result->method( 'key' )->willReturnCallback( static function () use ( $iterator ) {
			return $iterator->key();
		} );
		$result->method( 'getIterator' )->willReturn( $iterator );

		return $result;
	}

	/**
	 * Helper to create a layer set row object
	 *
	 * @param array $data Layer set data
	 * @return \stdClass
	 */
	private function createLayerSetRow( array $data ): \stdClass {
		$row = new \stdClass();
		$row->ls_id = $data['id'] ?? 1;
		$row->ls_img_name = $data['imgName'] ?? 'Test_image.jpg';
		$row->ls_img_sha1 = $data['sha1'] ?? 'abc123';
		$row->ls_img_major_mime = $data['majorMime'] ?? 'image';
		$row->ls_img_minor_mime = $data['minorMime'] ?? 'jpeg';
		$row->ls_json_blob = $data['json'] ?? json_encode( [
			'revision' => 1,
			'schema' => 1,
			'created' => '20231209120000',
			'layers' => $data['layers'] ?? []
		] );
		$row->ls_user_id = $data['userId'] ?? 1;
		$row->ls_timestamp = $data['timestamp'] ?? '20231209120000';
		$row->ls_revision = $data['revision'] ?? 1;
		$row->ls_name = $data['name'] ?? 'default';
		$row->ls_page = $data['page'] ?? 1;
		$row->ls_size = $data['size'] ?? strlen( $row->ls_json_blob );
		$row->ls_layer_count = $data['layerCount'] ?? 0;
		return $row;
	}

	// =========================================================================
	// Constructor and Schema Tests
	// =========================================================================

	/**
	 * @covers ::__construct
	 */
	public function testConstruction(): void {
		$db = $this->createLayersDatabase();
		$this->assertInstanceOf( LayersDatabase::class, $db );
	}

	/**
	 * @covers ::isSchemaReady
	 */
	public function testIsSchemaReadyReturnsTrue(): void {
		$this->schemaManager->method( 'isSchemaReady' )->willReturn( true );

		$db = $this->createLayersDatabase();
		$this->assertTrue( $db->isSchemaReady() );
	}

	/**
	 * @covers ::isSchemaReady
	 */
	public function testIsSchemaReadyReturnsFalse(): void {
		$this->schemaManager->method( 'isSchemaReady' )->willReturn( false );

		$db = $this->createLayersDatabase();
		$this->assertFalse( $db->isSchemaReady() );
	}

	// =========================================================================
	// getLayerSet Tests
	// =========================================================================

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetSuccess(): void {
		$layersData = [
			[ 'id' => 'layer_1', 'type' => 'text', 'text' => 'Hello' ]
		];
		$row = $this->createLayerSetRow( [
			'id' => 42,
			'imgName' => 'Test.jpg',
			'userId' => 123,
			'revision' => 5,
			'name' => 'default',
			'layers' => $layersData
		] );

		$this->dbr->method( 'selectRow' )->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSet( 42 );

		$this->assertIsArray( $result );
		$this->assertEquals( 42, $result['id'] );
		$this->assertEquals( 'Test.jpg', $result['imgName'] );
		$this->assertEquals( 123, $result['userId'] );
		$this->assertEquals( 5, $result['revision'] );
		$this->assertEquals( 'default', $result['name'] );
		$this->assertIsArray( $result['data'] );
		$this->assertArrayNotHasKey( 'imgSha1', $result );
	}

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetNotFound(): void {
		$this->dbr->method( 'selectRow' )->willReturn( false );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSet( 999 );

		$this->assertNull( $result );
	}

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetInvalidId(): void {
		$db = $this->createLayersDatabase();

		$this->assertNull( $db->getLayerSet( 0 ) );
		$this->assertNull( $db->getLayerSet( -1 ) );
	}

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetCachesResult(): void {
		$row = $this->createLayerSetRow( [ 'id' => 42 ] );

		// Should only be called once due to caching
		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->willReturn( $row );

		$db = $this->createLayersDatabase();

		// First call - hits database
		$result1 = $db->getLayerSet( 42 );
		// Second call - should use cache
		$result2 = $db->getLayerSet( 42 );

		$this->assertEquals( $result1, $result2 );
		$withSource = $db->getLayerSet( 42, true );
		$this->assertSame( $row->ls_img_sha1, $withSource['imgSha1'] );
		$this->assertSame( $result2, $db->getLayerSet( 42 ) );
	}

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetRejectsOversizedJson(): void {
		$row = $this->createLayerSetRow( [ 'id' => 42 ] );
		// Create JSON larger than 2MB limit
		$row->ls_json_blob = str_repeat( 'x', 3 * 1024 * 1024 );

		$this->dbr->method( 'selectRow' )->willReturn( $row );
		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with( $this->stringContains( 'JSON blob too large' ) );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSet( 42 );

		$this->assertNull( $result );
	}

	/**
	 * @covers ::getLayerSet
	 */
	public function testGetLayerSetHandlesInvalidJson(): void {
		$row = $this->createLayerSetRow( [ 'id' => 42 ] );
		$row->ls_json_blob = 'not valid json {{{';

		$this->dbr->method( 'selectRow' )->willReturn( $row );
		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with( $this->stringContains( 'Invalid JSON' ) );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSet( 42 );

		$this->assertNull( $result );
	}

	// =========================================================================
	// Exact adoption read tests
	// =========================================================================

	/** @covers ::getLayerSetForAdoption */
	public function testAdoptionReadsExactPrimaryRevisionWithoutNormalizationOrCache(): void {
		$json = " {\n\"layers\":[],\"layers\":[{\"text\":\"é\"}],\"visible\":false} ";
		$row = $this->createLayerSetRow( [
			'id' => '42', 'imgName' => 'Test.pdf', 'sha1' => 'source-sha1',
			'majorMime' => 'application', 'minorMime' => 'pdf', 'json' => $json,
			'userId' => '123', 'revision' => '5', 'name' => 'Drawing_A', 'page' => '2'
		] );
		$changed = clone $row;
		$changed->ls_json_blob = '{"changed":true}';
		$this->loadBalancer->expects( $this->never() )->method( 'getReplicaDatabase' );
		$this->dbr->expects( $this->never() )->method( 'selectRow' );
		$this->dbw->expects( $this->exactly( 2 ) )->method( 'selectRow' )->with(
			'layer_sets',
			[
				'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_img_major_mime', 'ls_img_minor_mime',
				'ls_json_blob', 'ls_user_id', 'ls_timestamp', 'ls_revision', 'ls_name', 'ls_page'
			],
			[ 'ls_id' => 42 ],
			LayersDatabase::class . '::getLayerSetForAdoption'
		)->willReturnOnConsecutiveCalls( $row, $changed );
		$db = $this->createLayersDatabase();
		$this->assertSame( [
			'id' => 42, 'imgName' => 'Test.pdf', 'userId' => 123, 'timestamp' => '20231209120000',
			'revision' => 5, 'name' => 'Drawing_A', 'page' => 2, 'sha1' => 'source-sha1',
			'mime' => 'application/pdf', 'json' => $json
		], $db->getLayerSetForAdoption( 42 ) );
		$this->assertSame( $changed->ls_json_blob, $db->getLayerSetForAdoption( 42 )['json'] );
	}

	/** @covers ::getLayerSetForAdoption */
	public function testAdoptionMissingRevisionDoesNotFallBack(): void {
		$this->loadBalancer->expects( $this->never() )->method( 'getReplicaDatabase' );
		$this->dbw->expects( $this->once() )->method( 'selectRow' )
			->with( 'layer_sets', $this->anything(), [ 'ls_id' => 999 ], $this->anything() )
			->willReturn( false );
		$this->assertNull( $this->createLayersDatabase()->getLayerSetForAdoption( 999 ) );
	}

	/** @covers ::getLayerSetForAdoption */
	public function testAdoptionInvalidIdsNeverAcquireConnection(): void {
		$this->loadBalancer->expects( $this->never() )->method( 'getPrimaryDatabase' );
		$this->loadBalancer->expects( $this->never() )->method( 'getReplicaDatabase' );
		$db = $this->createLayersDatabase();
		$this->assertNull( $db->getLayerSetForAdoption( 0 ) );
		$this->assertNull( $db->getLayerSetForAdoption( -1 ) );
	}

	/** @covers ::getLayerSetForAdoption */
	public function testAdoptionUnavailablePrimaryReturnsNull(): void {
		$provider = $this->createMock( LoadBalancer::class );
		$provider->expects( $this->once() )->method( 'getPrimaryDatabase' )->willReturn( null );
		$provider->expects( $this->never() )->method( 'getReplicaDatabase' );
		$db = new LayersDatabase( $provider, $this->config, $this->logger, $this->schemaManager );
		$this->assertNull( $db->getLayerSetForAdoption( 42 ) );
	}

	/** @covers ::getLayerSetForAdoption */
	public function testAdoptionEnforcesByteLimitAndStringWithoutDecoding(): void {
		$this->config = new \HashConfig( [ 'LayersMaxBytes' => 4 ] );
		$row = $this->createLayerSetRow( [ 'id' => 42, 'json' => 'éé' ] );
		$this->dbw->expects( $this->exactly( 7 ) )->method( 'selectRow' )->willReturn( $row );
		$db = $this->createLayersDatabase();
		$this->assertSame( 'éé', $db->getLayerSetForAdoption( 42 )['json'] );
		foreach ( [ 'ééx', null, false, 123, [] ] as $invalid ) {
			$row->ls_json_blob = $invalid;
			$this->assertNull( $db->getLayerSetForAdoption( 42 ) );
		}
		$row->ls_json_blob = '';
		$this->assertSame( '', $db->getLayerSetForAdoption( 42 )['json'] );
	}

	// =========================================================================
	// getLatestLayerSet Tests
	// =========================================================================

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testGetLatestLayerSetSuccess(): void {
		$row = $this->createLayerSetRow( [
			'id' => 10,
			'imgName' => 'Latest.jpg',
			'revision' => 3
		] );

		$this->dbr->method( 'selectRow' )->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLatestLayerSet( 'Latest.jpg', 'sha1hash' );

		$this->assertIsArray( $result );
		$this->assertEquals( 10, $result['id'] );
		$this->assertEquals( 3, $result['revision'] );
	}

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testGetLatestLayerSetWithSetName(): void {
		$row = $this->createLayerSetRow( [
			'id' => 15,
			'name' => 'custom-set'
		] );

		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->with(
				'layer_sets',
				$this->anything(),
				$this->callback( static function ( $conditions ) {
					return isset( $conditions['ls_name'] ) && $conditions['ls_name'] === 'custom-set';
				} ),
				$this->anything(),
				$this->anything()
			)
			->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLatestLayerSet( 'Test.jpg', 'sha1', 'custom-set' );

		$this->assertEquals( 'custom-set', $result['name'] );
	}

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testGetLatestLayerSetWithPage(): void {
		$row = $this->createLayerSetRow( [
			'id' => 21,
			'imgName' => 'Doc.pdf',
			'revision' => 2,
			'page' => 3
		] );

		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->with(
				'layer_sets',
				$this->anything(),
				$this->callback( static function ( $conditions ) {
					return isset( $conditions['ls_page'] ) && (int)$conditions['ls_page'] === 3;
				} ),
				$this->anything(),
				$this->anything()
			)
			->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLatestLayerSet( 'Doc.pdf', 'sha1', null, 3 );

		$this->assertIsArray( $result );
		$this->assertEquals( 21, $result['id'] );
	}

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testGetLatestLayerSetDefaultsToPageOne(): void {
		$row = $this->createLayerSetRow( [ 'id' => 22, 'imgName' => 'Photo.jpg' ] );

		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->with(
				'layer_sets',
				$this->anything(),
				$this->callback( static function ( $conditions ) {
					return isset( $conditions['ls_page'] ) && (int)$conditions['ls_page'] === 1;
				} ),
				$this->anything(),
				$this->anything()
			)
			->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLatestLayerSet( 'Photo.jpg', 'sha1' );

		$this->assertEquals( 22, $result['id'] );
	}

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testGetLatestLayerSetNotFound(): void {
		$this->dbr->method( 'selectRow' )->willReturn( false );

		$db = $this->createLayersDatabase();
		$result = $db->getLatestLayerSet( 'Missing.jpg', 'sha1' );

		$this->assertNull( $result );
	}

	// =========================================================================
	// namedSetExists Tests
	// =========================================================================

	/**
	 * @covers ::namedSetExists
	 */
	public function testNamedSetExistsReturnsTrue(): void {
		$this->dbr->method( 'selectField' )->willReturn( 1 );

		$db = $this->createLayersDatabase();
		$result = $db->namedSetExists( 'Test.jpg', 'sha1', 'default' );

		$this->assertTrue( $result );
	}

	/**
	 * @covers ::namedSetExists
	 */
	public function testNamedSetExistsReturnsFalse(): void {
		$this->dbr->method( 'selectField' )->willReturn( 0 );

		$db = $this->createLayersDatabase();
		$result = $db->namedSetExists( 'Test.jpg', 'sha1', 'nonexistent' );

		$this->assertFalse( $result );
	}

	// =========================================================================
	// countNamedSets Tests
	// =========================================================================

	/**
	 * @covers ::countNamedSets
	 */
	public function testCountNamedSetsSuccess(): void {
		$this->dbr->method( 'selectField' )->willReturn( 5 );

		$db = $this->createLayersDatabase();
		$count = $db->countNamedSets( 'Test.jpg', 'sha1' );

		$this->assertEquals( 5, $count );
	}

	/**
	 * @covers ::countNamedSets
	 */
	public function testCountNamedSetsReturnsZero(): void {
		$this->dbr->method( 'selectField' )->willReturn( 0 );

		$db = $this->createLayersDatabase();
		$count = $db->countNamedSets( 'New.jpg', 'sha1' );

		$this->assertSame( 0, $count );
	}

	/**
	 * @covers ::countNamedSets
	 */
	public function testCountNamedSetsReturnsNegativeOnDbError(): void {
		$db = $this->createLayersDatabaseWithNoDb();
		$count = $db->countNamedSets( 'Test.jpg', 'sha1' );

		$this->assertSame( -1, $count );
	}

	// =========================================================================
	// countSetRevisions Tests
	// =========================================================================

	/**
	 * @covers ::countSetRevisions
	 */
	public function testCountSetRevisionsSuccess(): void {
		$this->dbr->method( 'selectField' )->willReturn( 12 );

		$db = $this->createLayersDatabase();
		$count = $db->countSetRevisions( 'Test.jpg', 'sha1', 'default' );

		$this->assertEquals( 12, $count );
	}

	/**
	 * @covers ::countSetRevisions
	 */
	public function testCountSetRevisionsReturnsNegativeOnDbError(): void {
		$db = $this->createLayersDatabaseWithNoDb();
		$count = $db->countSetRevisions( 'Test.jpg', 'sha1', 'default' );

		$this->assertSame( -1, $count );
	}

	// =========================================================================
	// saveLayerSet Tests
	// =========================================================================

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSlideCreationChecksAllSetsOnPrimaryBeforeInsert(): void {
		$this->dbw->expects( $this->once() )->method( 'selectField' )
			->with( 'layer_sets', 'ls_id', $this->callback( static function ( array $conditions ): bool {
				return isset( $conditions['ls_img_name'] ) && $conditions['ls_img_sha1'] === 'slide'
					&& !isset( $conditions['ls_name'] );
			} ), $this->anything(), [ 'FOR UPDATE' ] )->willReturn( 42 );
		$this->dbw->expects( $this->never() )->method( 'insert' );
		$this->assertSame( 0, $this->createLayersDatabase()->saveLayerSet(
			'Slide:Example', [ 'sha1' => 'slide', 'createOnly' => true ], [], 1, 'default'
		) );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetSuccess(): void {
		// Mock namedSetExists to return false (new set)
		$this->dbr->method( 'selectField' )
			->willReturnOnConsecutiveCalls(
				// namedSetExists returns false
				0,
				// countNamedSets returns 0
				0,
				// getNextRevisionForSet returns 0
				0
			);

		// First revision
		$this->dbw->method( 'selectField' )->willReturn( 0 );
		$this->dbw->method( 'timestamp' )->willReturn( '20231209120000' );
		$this->dbw->method( 'insert' )->willReturn( true );
		$this->dbw->method( 'insertId' )->willReturn( 42 );
		$this->dbw->method( 'startAtomic' )->willReturn( true );
		$this->dbw->method( 'endAtomic' )->willReturn( true );
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 42 ] );
		$this->dbw->method( 'affectedRows' )->willReturn( 0 );

		$db = $this->createLayersDatabase();
		$result = $db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[ [ 'id' => 'layer_1', 'type' => 'text', 'text' => 'Hello' ] ],
			1
		);

		$this->assertEquals( 42, $result );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetWithCustomSetName(): void {
		$this->dbr->method( 'selectField' )
			->willReturnOnConsecutiveCalls( 0, 0, 0 );

		$this->dbw->method( 'selectField' )->willReturn( 0 );
		$this->dbw->method( 'timestamp' )->willReturn( '20231209120000' );
		$this->dbw->method( 'insert' )->willReturn( true );
		$this->dbw->method( 'insertId' )->willReturn( 55 );
		$this->dbw->method( 'startAtomic' )->willReturn( true );
		$this->dbw->method( 'endAtomic' )->willReturn( true );
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 55 ] );
		$this->dbw->method( 'affectedRows' )->willReturn( 0 );

		$db = $this->createLayersDatabase();
		$result = $db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
			1,
			'my-custom-set'
		);

		$this->assertEquals( 55, $result );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetWithEmptySetNameUsesConfiguredDefaultSetName(): void {
		$this->config = new \HashConfig( [
			'LayersDefaultSetName' => 'annotations',
			'LayersMaxBytes' => 2097152,
			'LayersMaxLayerCount' => 100,
			'LayersMaxNamedSets' => 15,
			'LayersMaxRevisionsPerSet' => 25,
		] );

		$this->dbr->method( 'selectField' )
			->willReturnOnConsecutiveCalls( 0, 0, 0 );

		$this->dbw->method( 'selectField' )->willReturn( 0 );
		$this->dbw->method( 'timestamp' )->willReturn( '20231209120000' );
		$this->dbw->method( 'startAtomic' )->willReturn( true );
		$this->dbw->method( 'endAtomic' )->willReturn( true );
		$this->dbw->method( 'insertId' )->willReturn( 77 );
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 77 ] );
		$this->dbw->method( 'affectedRows' )->willReturn( 0 );

		$insertedSetName = null;
		$this->dbw->expects( $this->once() )
			->method( 'insert' )
			->willReturnCallback( static function ( $table, $row ) use ( &$insertedSetName ) {
				$insertedSetName = $row['ls_name'] ?? null;
				return true;
			} );

		$db = $this->createLayersDatabase();
		$result = $db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
			1,
			''
		);

		$this->assertEquals( 77, $result );
		$this->assertEquals( 'annotations', $insertedSetName );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetWithInvalidConfiguredDefaultSetNameThrowsConfigException(): void {
		$this->config = new \HashConfig( [
			'LayersDefaultSetName' => 'invalid/slash',
			'LayersMaxBytes' => 2097152,
			'LayersMaxLayerCount' => 100,
			'LayersMaxNamedSets' => 15,
			'LayersMaxRevisionsPerSet' => 25,
		] );

		$db = $this->createLayersDatabase();
		$this->expectException( \ConfigException::class );
		$db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
			1,
			''
		);
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetInvalidParameters(): void {
		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with(
				$this->stringContains( 'Invalid parameters' ),
				$this->anything()
			);

		$db = $this->createLayersDatabase();

		// Empty image name
		$result = $db->saveLayerSet(
			'',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
			1
		);

		$this->assertNull( $result );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetInvalidUserId(): void {
		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with(
				$this->stringContains( 'Invalid parameters' ),
				$this->anything()
			);

		$db = $this->createLayersDatabase();

		// Invalid user ID
		$result = $db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
			0
		);

			$this->assertNull( $result );
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetMaxSetsReached(): void {
		$this->dbw->method( 'selectField' )
			->willReturnOnConsecutiveCalls(
				// namedSetExists returns false (new set)
				0,
				// countNamedSets returns max
				15
			);
		$this->dbw->method( 'startAtomic' )->willReturn( true );
		$this->dbw->method( 'endAtomic' )->willReturn( true );

		$db = $this->createLayersDatabase();

		$this->expectException( \OverflowException::class );
		$this->expectExceptionMessage( 'layers-max-sets-reached' );

		$db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			[],
					1,
			'new-set-exceeds-limit'
		);
	}

	/**
	 * @covers ::saveLayerSet
	 */
	public function testSaveLayerSetDataTooLarge(): void {
		// Existing set
		$this->dbr->method( 'selectField' )
			->willReturnOnConsecutiveCalls( 1, 1, 0 );

		$this->dbw->method( 'selectField' )->willReturn( 5 );
		$this->dbw->method( 'timestamp' )->willReturn( '20231209120000' );
		$this->dbw->method( 'startAtomic' )->willReturn( true );
		$this->dbw->method( 'endAtomic' )->willReturn( true );

		// The oversized blob must roll the atomic section back, not commit it.
		$this->dbw->expects( $this->once() )->method( 'cancelAtomic' );

		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with( $this->stringContains( 'JSON blob size exceeds' ) );

		$db = $this->createLayersDatabase();

		// Create data that will exceed 2MB when serialized
		$largeLayers = [];
		for ( $i = 0; $i < 1000; $i++ ) {
			$largeLayers[] = [
				'id' => "layer_$i",
				'type' => 'text',
				'text' => str_repeat( 'x', 3000 )
			];
		}

		// Surfaced as LengthException so ApiLayersSave can report
		// 'layers-data-too-large' instead of a generic save failure.
		$this->expectException( \LengthException::class );
		$this->expectExceptionMessage( 'layers-data-too-large' );

		$db->saveLayerSet(
			'Test.jpg',
			[ 'mime' => 'image/jpeg', 'sha1' => 'abc123' ],
			$largeLayers,
			1
		);
	}

	// =========================================================================
	// getLayerSetsForImage Tests
	// =========================================================================

	/**
	 * @covers ::getLayerSetsForImage
	 * @covers ::getLayerSetsForImageWithOptions
	 */
	public function testGetLayerSetsForImageSuccess(): void {
		$rows = [
			$this->createLayerSetRow( [ 'id' => 1, 'revision' => 3 ] ),
			$this->createLayerSetRow( [ 'id' => 2, 'revision' => 2 ] ),
			$this->createLayerSetRow( [ 'id' => 3, 'revision' => 1 ] ),
		];

		$result = $this->createResultWrapper( $rows );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		$layerSets = $db->getLayerSetsForImage( 'Test.jpg', 'sha1' );

		$this->assertCount( 3, $layerSets );
		$this->assertSame( 1, $layerSets[0]['ls_id'] );
	}

	/**
	 * @covers ::getLayerSetsForImageWithOptions
	 */
	public function testGetLayerSetsForImageWithOptions(): void {
		$rows = [
			$this->createLayerSetRow( [ 'id' => 1 ] ),
		];

		$result = $this->createResultWrapper( $rows );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		$layerSets = $db->getLayerSetsForImageWithOptions( 'Test.jpg', 'sha1', [
			'sort' => 'ls_timestamp',
			'direction' => 'ASC',
			'limit' => 10,
			'offset' => 5
		] );

		$this->assertCount( 1, $layerSets );
	}

	/**
	 * @covers ::getLayerSetsForImageWithOptions
	 */
	public function testGetLayerSetsForImageWithoutData(): void {
		$rows = [
			$this->createLayerSetRow( [ 'id' => 1 ] ),
		];

		$result = $this->createResultWrapper( $rows );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		$layerSets = $db->getLayerSetsForImageWithOptions( 'Test.jpg', 'sha1', [
			'includeData' => false
		] );

		$this->assertCount( 1, $layerSets );
		$this->assertArrayNotHasKey( 'ls_json_blob', $layerSets[0] );
	}

	// =========================================================================
	// getNamedSetsForImage Tests
	// =========================================================================

	/**
	 * @covers ::getNamedSetsForImage
	 */
	public function testGetNamedSetsForImageSuccess(): void {
		// Aggregates from first query
		$aggregateRows = [
			(object)[
				'ls_name' => 'default',
				'revision_count' => 5,
				'latest_revision' => 5,
				'latest_timestamp' => '20231209120000',
			],
			(object)[
				'ls_name' => 'annotations',
				'revision_count' => 3,
				'latest_revision' => 3,
				'latest_timestamp' => '20231208100000',
			]
		];

		$userRows = [
			(object)[ 'ls_name' => 'default', 'ls_revision' => 5, 'ls_user_id' => 1 ],
			(object)[ 'ls_name' => 'annotations', 'ls_revision' => 3, 'ls_user_id' => 2 ]
		];

		$aggregateResult = $this->createResultWrapper( $aggregateRows );
		$userResult = $this->createResultWrapper( $userRows );
		$this->dbr->method( 'select' )
			->willReturnOnConsecutiveCalls( $aggregateResult, $userResult );
		$this->dbr->method( 'makeList' )
			->willReturnCallback( static function ( $values, $mode = null ) {
				if ( is_array( $values ) ) {
					return implode( ' ' . (string)( $mode ?? '' ) . ' ', array_map( static function ( $value ) {
						return is_array( $value ) ? json_encode( $value ) : (string)$value;
					}, $values ) );
				}
				return (string)$values;
			} );

		$db = $this->createLayersDatabase();
		$namedSets = $db->getNamedSetsForImage( 'Test.jpg', 'sha1' );

		$this->assertCount( 2, $namedSets );
		$this->assertEquals( 'default', $namedSets[0]['name'] );
		$this->assertSame( 5, $namedSets[0]['revision_count'] );
		$this->assertSame( 1, $namedSets[0]['latest_user_id'] );
		$this->assertEquals( 'annotations', $namedSets[1]['name'] );
		$this->assertSame( 2, $namedSets[1]['latest_user_id'] );
	}

	/**
	 * @covers ::getNamedSetsForImage
	 */
	public function testGetNamedSetsForImageEmpty(): void {
		$result = $this->createResultWrapper( [] );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		$namedSets = $db->getNamedSetsForImage( 'NoSets.jpg', 'sha1' );

		$this->assertIsArray( $namedSets );
		$this->assertCount( 0, $namedSets );
	}

	/** Source-authorized file history must never read deleted metadata from a lagging replica. */
	public function testFreshLegacyMetadataReadersUseOnlyPrimary(): void {
		$this->loadBalancer->expects( $this->never() )->method( 'getReplicaDatabase' );
		$this->dbr->expects( $this->never() )->method( 'select' );
		$this->dbw->expects( $this->exactly( 4 ) )->method( 'select' )
			->willReturnCallback( fn () => $this->createResultWrapper( [] ) );
		$db = $this->createLayersDatabase();
		$this->assertSame( [], $db->getNamedSetsForImage( 'Former.pdf', 'sha1', 2, true ) );
		$this->assertSame( [], $db->getSetRevisions( 'Former.pdf', 'sha1', 'old', 50, 2, true ) );
		$this->assertSame( [], $db->getLayerSetsForImageWithOptions( 'Former.pdf', 'sha1', [ 'page' => 2 ], true ) );
		$this->assertSame( [], $db->getPagesWithLayers( 'Former.pdf', 'sha1', true ) );
	}

	// =========================================================================
	// getSetRevisions Tests
	// =========================================================================

	/**
	 * @covers ::getSetRevisions
	 */
	public function testGetSetRevisionsSuccess(): void {
		$rows = [
			(object)[
				'ls_id' => 5, 'ls_revision' => 5, 'ls_timestamp' => '20231209',
				'ls_user_id' => 1, 'ls_layer_count' => 10
			],
			(object)[
				'ls_id' => 4, 'ls_revision' => 4, 'ls_timestamp' => '20231208',
				'ls_user_id' => 1, 'ls_layer_count' => 8
			],
			(object)[
				'ls_id' => 3, 'ls_revision' => 3, 'ls_timestamp' => '20231207',
				'ls_user_id' => 2, 'ls_layer_count' => 5
			],
		];

		$result = $this->createResultWrapper( $rows );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		$revisions = $db->getSetRevisions( 'Test.jpg', 'sha1', 'default' );

		$this->assertCount( 3, $revisions );
		$this->assertEquals( 5, $revisions[0]['ls_revision'] );
		$this->assertEquals( 10, $revisions[0]['ls_layer_count'] );
	}

	/**
	 * @covers ::getSetRevisions
	 */
	public function testGetSetRevisionsLimitEnforced(): void {
		$rows = [];
		for ( $i = 50; $i > 0; $i-- ) {
			$rows[] = (object)[
				'ls_id' => $i,
				'ls_revision' => $i,
				'ls_timestamp' => '20231209',
				'ls_user_id' => 1,
				'ls_layer_count' => 5
			];
		}

		$result = $this->createResultWrapper( $rows );
		$this->dbr->method( 'select' )->willReturn( $result );

		$db = $this->createLayersDatabase();
		// Request more than max (200) - should be capped
		$revisions = $db->getSetRevisions( 'Test.jpg', 'sha1', 'default', 500 );

		// The method caps to 200, but the mock returns 50
		$this->assertCount( 50, $revisions );
	}

	// =========================================================================
	// getLayerSetByName Tests
	// =========================================================================

	/**
	 * @covers ::getLayerSetByName
	 */
	public function testGetLayerSetByNameSuccess(): void {
		$row = $this->createLayerSetRow( [
			'id' => 25,
			'name' => 'annotations',
			'revision' => 7
		] );

		$this->dbr->method( 'selectRow' )->willReturn( $row );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSetByName( 'Test.jpg', 'sha1', 'annotations' );

		$this->assertIsArray( $result );
		$this->assertEquals( 25, $result['id'] );
		$this->assertEquals( 'annotations', $result['setName'] );
		$this->assertEquals( 7, $result['revision'] );
	}

	/**
	 * @covers ::getLayerSetByName
	 */
	public function testGetLayerSetByNameNotFound(): void {
		$this->dbr->method( 'selectRow' )->willReturn( false );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSetByName( 'Test.jpg', 'sha1', 'nonexistent' );

		$this->assertNull( $result );
	}

	/**
	 * @covers ::getLayerSetByName
	 */
	public function testGetLayerSetByNameHandlesInvalidJson(): void {
		$row = $this->createLayerSetRow( [ 'id' => 25 ] );
		$row->ls_json_blob = 'invalid json {{{';

		$this->dbr->method( 'selectRow' )->willReturn( $row );
		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with( $this->stringContains( 'Invalid JSON' ) );

		$db = $this->createLayersDatabase();
		$result = $db->getLayerSetByName( 'Test.jpg', 'sha1', 'default' );

		$this->assertNull( $result );
	}

	// =========================================================================
	// deleteLayerSetsForImage Tests
	// =========================================================================

	/**
	 * @covers ::deleteLayerSetsForImage
	 */
	public function testDeleteLayerSetsForImageSuccess(): void {
		$this->dbw->method( 'selectField' )->willReturn( false );
		$this->dbw->method( 'delete' )->willReturn( true );
		$this->logger->expects( $this->once() )
			->method( 'info' )
			->with(
				'Layer sets deleted for image',
				$this->callback( static function ( $context ) {
					return $context['imgName'] === 'Delete.jpg';
				} )
			);

		$db = $this->createLayersDatabase();
		$result = $db->deleteLayerSetsForImage( 'Delete.jpg', 'sha1' );

		$this->assertTrue( $result );
	}

	/**
	 * @covers ::deleteLayerSetsForImage
	 */
	public function testDeleteLayerSetsForImageFailure(): void {
		$this->dbw->method( 'selectField' )->willReturn( false );
		$this->dbw->method( 'delete' )->willThrowException( new \RuntimeException( 'DB error' ) );
		$this->logger->expects( $this->once() )
			->method( 'warning' )
			->with(
				$this->stringContains( 'Failed to delete' ),
				$this->anything()
			);

		$db = $this->createLayersDatabase();
		$result = $db->deleteLayerSetsForImage( 'Error.jpg', 'sha1' );

		$this->assertFalse( $result );
	}

	/** @covers ::deleteLayerSetsForImage */
	public function testFileCleanupKeepsRetainedRowsAfterMigrationUsingPrimaryState(): void {
		$this->dbw->expects( $this->once() )->method( 'selectField' )
			->with( 'updatelog', 'ul_key', [ 'ul_key' => 'layers-page-history-migration' ], $this->anything() )
			->willReturn( 'layers-page-history-migration' );
		$this->dbr->expects( $this->never() )->method( 'selectField' );
		$this->dbw->expects( $this->never() )->method( 'delete' );
		$this->assertFalse( $this->createLayersDatabase()->deleteLayerSetsForImage( 'Retained.pdf', 'sha1' ) );
	}

	/** @covers ::deleteLayerSetsForImage */
	public function testFileCleanupRefusesWhenMigrationStateCannotBeRead(): void {
		$this->dbw->method( 'selectField' )->willThrowException( new \RuntimeException( 'State unavailable' ) );
		$this->dbw->expects( $this->never() )->method( 'delete' );
		$this->logger->expects( $this->once() )->method( 'warning' );
		$this->assertFalse( $this->createLayersDatabase()->deleteLayerSetsForImage( 'Retained.pdf', 'sha1' ) );
	}

	// =========================================================================
	// pruneOldRevisions Tests
	// =========================================================================

	/**
	 * @covers ::pruneOldRevisions
	 */
	public function testPruneOldRevisionsSuccess(): void {
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 10, 9, 8, 7, 6 ] );
		$this->dbw->method( 'delete' )->willReturn( true );
		$this->dbw->method( 'affectedRows' )->willReturn( 5 );
		$this->dbw->method( 'makeList' )->willReturn( '10, 9, 8, 7, 6' );

		$this->logger->expects( $this->once() )
			->method( 'info' )
			->with(
				'Pruned old revisions',
				$this->callback( static function ( $context ) {
					return $context['deleted'] === 5 && $context['kept'] === 5;
				} )
			);

		$db = $this->createLayersDatabase();
		$deleted = $db->pruneOldRevisions( 'Test.jpg', 'sha1', 'default', 5 );

		$this->assertEquals( 5, $deleted );
	}

	/**
	 * @covers ::pruneOldRevisions
	 */
	public function testPruneOldRevisionsNothingToDelete(): void {
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 1, 2, 3 ] );
		$this->dbw->method( 'delete' )->willReturn( true );
		$this->dbw->method( 'affectedRows' )->willReturn( 0 );
		$this->dbw->method( 'makeList' )->willReturn( '1, 2, 3' );

		// Logger info should NOT be called when nothing deleted
		$this->logger->expects( $this->never() )->method( 'info' );

		$db = $this->createLayersDatabase();
		$deleted = $db->pruneOldRevisions( 'Test.jpg', 'sha1', 'default', 10 );

		$this->assertSame( 0, $deleted );
	}

	/**
	 * @covers ::pruneOldRevisions
	 */
	public function testPruneOldRevisionsEmptyKeepList(): void {
		$this->dbw->method( 'selectFieldValues' )->willReturn( [] );

		$db = $this->createLayersDatabase();
		$deleted = $db->pruneOldRevisions( 'Empty.jpg', 'sha1', 'default', 5 );

		$this->assertSame( 0, $deleted );
	}

	/**
	 * @covers ::pruneOldRevisions
	 */
	public function testPruneOldRevisionsMinimumKeepCount(): void {
		// keepCount of 0 or negative should be normalized to 1
		$this->dbw->method( 'selectFieldValues' )->willReturn( [ 1 ] );
		$this->dbw->method( 'delete' )->willReturn( true );
		$this->dbw->method( 'affectedRows' )->willReturn( 0 );
		$this->dbw->method( 'makeList' )->willReturn( '1' );

		$db = $this->createLayersDatabase();
		$deleted = $db->pruneOldRevisions( 'Test.jpg', 'sha1', 'default', 0 );

		$this->assertSame( 0, $deleted );
	}

	// =========================================================================
	// Sort Column/Direction Validation Tests
	// =========================================================================

	/**
	 * @covers ::getLayerSetsForImageWithOptions
	 */
	public function testInvalidSortColumnDefaultsToTimestamp(): void {
		$rows = [ $this->createLayerSetRow( [ 'id' => 1 ] ) ];
		$result = $this->createResultWrapper( $rows );

		$this->dbr->expects( $this->once() )
			->method( 'select' )
			->with(
				$this->anything(),
				$this->anything(),
				$this->anything(),
				$this->anything(),
				$this->callback( static function ( $options ) {
					// Invalid sort column should default to ls_timestamp
					return strpos( $options['ORDER BY'], 'ls_timestamp' ) !== false;
				} )
			)
			->willReturn( $result );

		$this->logger->expects( $this->once() )
			->method( 'error' )
			->with( $this->stringContains( 'Invalid sort column' ) );

		$db = $this->createLayersDatabase();
		$db->getLayerSetsForImageWithOptions( 'Test.jpg', 'sha1', [
			'sort' => 'DROP TABLE layer_sets; --'
		] );
	}

	/**
	 * @covers ::getLayerSetsForImageWithOptions
	 */
	public function testSortDirectionNormalization(): void {
		$rows = [ $this->createLayerSetRow( [ 'id' => 1 ] ) ];
		$result = $this->createResultWrapper( $rows );

		$this->dbr->expects( $this->once() )
			->method( 'select' )
			->with(
				$this->anything(),
				$this->anything(),
				$this->anything(),
				$this->anything(),
				$this->callback( static function ( $options ) {
					// Direction should be normalized to ASC (not the injection attempt)
					return strpos( $options['ORDER BY'], 'ASC' ) !== false;
				} )
			)
			->willReturn( $result );

		$db = $this->createLayersDatabase();
		$db->getLayerSetsForImageWithOptions( 'Test.jpg', 'sha1', [
			'direction' => 'ASC; DROP TABLE users; --'
		] );
	}

	// =========================================================================
	// Image Name Normalization Tests
	// =========================================================================

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testImageNameNormalizationWithSpaces(): void {
		$row = $this->createLayerSetRow( [ 'id' => 1 ] );

		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->with(
				'layer_sets',
				$this->anything(),
				$this->callback( static function ( $conditions ) {
					$lookup = $conditions['ls_img_name'];
					return $lookup === 'Test_Image.jpg';
				} ),
				$this->anything(),
				$this->anything()
			)
			->willReturn( $row );

		$db = $this->createLayersDatabase();
		$db->getLatestLayerSet( 'Test Image.jpg', 'sha1' );
	}

	/**
	 * @covers ::getLatestLayerSet
	 */
	public function testImageNameNormalizationWithUnderscores(): void {
		$row = $this->createLayerSetRow( [ 'id' => 1 ] );

		$this->dbr->expects( $this->once() )
			->method( 'selectRow' )
			->with(
				'layer_sets',
				$this->anything(),
				$this->callback( static function ( $conditions ) {
					$lookup = $conditions['ls_img_name'];
					return $lookup === 'Test_Image.jpg';
				} ),
				$this->anything(),
				$this->anything()
			)
			->willReturn( $row );

		$db = $this->createLayersDatabase();
		$db->getLatestLayerSet( 'Test_Image.jpg', 'sha1' );
	}
}
