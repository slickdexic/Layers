<?php

namespace MediaWiki\Extension\Layers\Tests\Unit\Api;

use MediaWiki\Extension\Layers\Api\ApiLayersExport;
use MediaWiki\Extension\Layers\ThumbnailRenderer;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use PHPUnit\Framework\TestCase;
use ReflectionClass;

/**
 * Unit tests for ApiLayersExport pure helper logic.
 *
 * The module as a whole depends on MediaWiki services, the filesystem and
 * ImageMagick, so we exercise its dependency-free helpers directly via
 * reflection on an instance created without invoking the constructor.
 *
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersExport
 */
class ApiLayersExportTest extends TestCase {

	/**
	 * Create an ApiLayersExport instance without running its constructor.
	 *
	 * @return ApiLayersExport
	 */
	private function newModule(): ApiLayersExport {
		$ref = new ReflectionClass( ApiLayersExport::class );
		return $ref->newInstanceWithoutConstructor();
	}

	/**
	 * Invoke a private/protected method on the module.
	 *
	 * @param ApiLayersExport $module Module instance
	 * @param string $method Method name
	 * @param array $args Arguments
	 * @return mixed
	 */
	private function invoke( ApiLayersExport $module, string $method, array $args ) {
		$ref = new ReflectionClass( ApiLayersExport::class );
		$m = $ref->getMethod( $method );
		$m->setAccessible( true );
		return $m->invokeArgs( $module, $args );
	}

	private function row( int $page = 1 ): array {
		return [ 'id' => 40 + $page, 'imgName' => 'file.pdf', 'imgSha1' => str_repeat( 'a', 31 ),
			'name' => 'Default', 'page' => $page, 'revision' => 2, 'timestamp' => '20261227010000' ];
	}

	private function manifest( array $rows ): LegacyPdfExportManifest {
		return LegacyPdfExportManifest::capture( 'wiki', 'file.pdf', str_repeat( 'a', 31 ), str_repeat( 'b', 64 ),
			'Default', 800, ThumbnailRenderer::CACHE_VERSION, $rows );
	}

	public function testExtractLayersReturnsEmptyForNullSet(): void {
		$module = $this->newModule();
		$this->assertSame( [], $this->invoke( $module, 'extractLayers', [ null ] ) );
	}

	public function testExtractLayersReturnsEmptyWhenNoData(): void {
		$module = $this->newModule();
		$this->assertSame( [], $this->invoke( $module, 'extractLayers', [ [ 'id' => 5 ] ] ) );
	}

	public function testExtractLayersHandlesWrappedLayers(): void {
		$module = $this->newModule();
		$layers = [ [ 'type' => 'rectangle' ], [ 'type' => 'text' ] ];
		$set = [ 'id' => 1, 'data' => [ 'revision' => 3, 'layers' => $layers ] ];
		$this->assertSame( $layers, $this->invoke( $module, 'extractLayers', [ $set ] ) );
	}

	public function testExtractLayersHandlesBareLayersArray(): void {
		$module = $this->newModule();
		$layers = [ [ 'type' => 'arrow' ] ];
		$set = [ 'id' => 1, 'data' => $layers ];
		$this->assertSame( $layers, $this->invoke( $module, 'extractLayers', [ $set ] ) );
	}

	public function testExtractLayersReturnsEmptyForNonArrayData(): void {
		$module = $this->newModule();
		$set = [ 'id' => 1, 'data' => 'not-an-array' ];
		$this->assertSame( [], $this->invoke( $module, 'extractLayers', [ $set ] ) );
	}

	public function testExtractLayersReturnsEmptyForAssocNonLayerData(): void {
		$module = $this->newModule();
		// Assoc array with no 'layers' key and no numeric index 0.
		$set = [ 'id' => 1, 'data' => [ 'revision' => 2, 'schema' => 1 ] ];
		$this->assertSame( [], $this->invoke( $module, 'extractLayers', [ $set ] ) );
	}

	public function testFailedLayerCompositeDoesNotFallBackToPlainPage(): void {
		$renderer = $this->createMock( ThumbnailRenderer::class );
		$renderer->method( 'generateLayeredThumbnail' )->willReturn( null );
		$renderer->method( 'getDroppedLayerTypes' )->willReturn( [] );
		$module = $this->getMockBuilder( ApiLayersExport::class )->disableOriginalConstructor()
			->onlyMethods( [ 'createThumbnailRenderer' ] )->getMock();
		$module->method( 'createThumbnailRenderer' )->willReturn( $renderer );
		$row = $this->row();
		$db = $this->createMock( \MediaWiki\Extension\Layers\Database\LayersDatabase::class );
		$db->expects( $this->once() )->method( 'getLayerSet' )->with( $row['id'], true, true )
			->willReturn( $row + [ 'data' => [ 'layers' => [ [ 'type' => 'text', 'text' => 'hello' ] ] ] ] );
		$file = new class {
			public bool $transformed = false;

			public function transform() {
				$this->transformed = true;
				return null;
			}
		};
		$this->assertNull( $this->invoke( $module, 'renderPageImage',
			[ $file, $db, $this->manifest( [ $row ] ), 1, 800 ] ) );
		$this->assertFalse( $file->transformed );
	}

	public function testMissingSavedLayerSetDoesNotFallBackToPlainPage(): void {
		$module = $this->newModule();
		$row = $this->row();
		$db = $this->createMock( \MediaWiki\Extension\Layers\Database\LayersDatabase::class );
		$db->expects( $this->once() )->method( 'getLayerSet' )->with( $row['id'], true, true )->willReturn( null );
		$file = new class {
			public bool $transformed = false;

			public function transform() {
				$this->transformed = true;
				return null;
			}
		};
		$this->assertNull( $this->invoke( $module, 'renderPageImage',
			[ $file, $db, $this->manifest( [ $row ] ), 1, 800 ] ) );
		$this->assertFalse( $file->transformed );
	}

	public function testChangedRetainedRevisionCannotRenderAsTheAdmittedRow(): void {
		$row = $this->row();
		$db = $this->createMock( \MediaWiki\Extension\Layers\Database\LayersDatabase::class );
		$db->expects( $this->once() )->method( 'getLayerSet' )->with( $row['id'], true, true )
			->willReturn( array_replace( $row, [ 'revision' => 3, 'data' => [] ] ) );
		$this->assertNull( $this->invoke( $this->newModule(), 'renderPageImage',
			[ null, $db, $this->manifest( [ $row ] ), 1, 800 ] ) );
	}

	public function testPageWithoutLayersUsesItsPlainPage(): void {
		$path = tempnam( sys_get_temp_dir(), 'layers-plain-page-' );
		try {
			$file = new class( $path ) {
				private string $path;

				public function __construct( string $path ) {
					$this->path = $path;
				}

				public function transform() {
					return new class( $this->path ) {
						private string $path;

						public function __construct( string $path ) {
							$this->path = $path;
						}

						public function getLocalCopyPath(): string {
							return $this->path;
						}
					};
				}
			};
			$this->assertSame( $path, $this->invoke( $this->newModule(), 'renderPageImage',
				[ $file, null, $this->manifest( [ null ] ), 1, 800 ] ) );
		} finally {
			unlink( $path );
		}
	}

	public function testFailedMiddlePageRefusesTheWholeExport(): void {
		$module = $this->getMockBuilder( ApiLayersExport::class )->disableOriginalConstructor()
			->onlyMethods( [ 'renderPageImage' ] )->getMock();
		$module->expects( $this->exactly( 2 ) )->method( 'renderPageImage' )
			->willReturnOnConsecutiveCalls( '/page-one.png', null );
		$this->assertNull( $this->invoke( $module, 'renderAllPages',
			[ null, null, $this->manifest( [ null, $this->row( 2 ), null ] ), 800 ] ) );
	}

	public function testCompletePagesKeepTheirOrder(): void {
		$module = $this->getMockBuilder( ApiLayersExport::class )->disableOriginalConstructor()
			->onlyMethods( [ 'renderPageImage' ] )->getMock();
		$module->expects( $this->exactly( 3 ) )->method( 'renderPageImage' )
			->willReturnOnConsecutiveCalls( '/one.png', '/two.png', '/three.png' );
		$this->assertSame( [ '/one.png', '/two.png', '/three.png' ], $this->invoke( $module, 'renderAllPages',
			[ null, null, $this->manifest( [ null, $this->row( 2 ), null ] ), 800 ] ) );
	}

	public function testDroppedLayersRefuseEveryFreshRender(): void {
		$root = sys_get_temp_dir() . '/layers-export-test-' . bin2hex( random_bytes( 8 ) );
		mkdir( $root . '/private-export/private-v1', 0700, true );
		$path = $root . '/private-export/private-v1/composite.png';
		file_put_contents( $path, 'test' );
		try {
			$config = $this->createMock( \MediaWiki\Config\Config::class );
			$config->method( 'has' )->willReturnCallback( static fn ( $key ) => $key === 'LayersExportDirectory' );
			$config->method( 'get' )->with( 'LayersExportDirectory' )->willReturn( $root . '/private-export' );
			$renderer = $this->createMock( ThumbnailRenderer::class );
			$nonces = [];
			$renderer->method( 'generateLayeredThumbnail' )->willReturnCallback(
				static function ( $file, $params ) use ( &$nonces, $path ) {
					$nonces[] = $params['layersExportNonce'];
					return $path;
				}
			);
			$renderer->method( 'getDroppedLayerTypes' )->willReturn( [ 'image' ] );
			$module = $this->getMockBuilder( ApiLayersExport::class )->disableOriginalConstructor()
				->onlyMethods( [ 'createThumbnailRenderer', 'getConfig' ] )->getMock();
			$module->method( 'createThumbnailRenderer' )->willReturn( $renderer );
			$module->method( 'getConfig' )->willReturn( $config );
			$row = $this->row();
			$db = $this->createMock( \MediaWiki\Extension\Layers\Database\LayersDatabase::class );
			$db->expects( $this->exactly( 2 ) )->method( 'getLayerSet' )->with( $row['id'], true, true )
				->willReturn( $row + [ 'data' => [ 'layers' => [ [ 'type' => 'image' ] ] ] ] );
			foreach ( [ 1, 2 ] as $attempt ) {
				$this->assertNull( $this->invoke( $module, 'renderPageImage',
					[ null, $db, $this->manifest( [ $row ] ), 1, 800 ] ), (string)$attempt );
			}
			$this->assertCount( 2, array_unique( $nonces ) );
		} finally {
			unlink( $path );
			rmdir( $root . '/private-export/private-v1' );
			rmdir( $root . '/private-export' );
			rmdir( $root );
		}
	}

	public function testIsReadModeTrueAndWriteModeFalse(): void {
		$module = $this->newModule();
		$this->assertTrue( $module->isReadMode() );
		// No layer data is mutated...
		$this->assertFalse( $module->isWriteMode() );
	}

	/**
	 * ...but the export spends unbounded server CPU and writes a PDF to disk, so
	 * it must not be reachable as a token-less GET from a third-party page.
	 */
	public function testExportRequiresPostAndCsrfToken(): void {
		$module = $this->newModule();
		$this->assertSame( 'csrf', $module->needsToken() );
		$this->assertTrue( $module->mustBePosted() );
	}
}
