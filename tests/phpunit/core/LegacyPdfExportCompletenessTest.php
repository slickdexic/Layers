<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Api\ApiLayersExport;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Shell\Shell;
use MediaWiki\Title\Title;

/**
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersExport
 * @group Database
 * @group API
 */
class LegacyPdfExportCompletenessTest extends \MediaWiki\Tests\Api\ApiTestCase {
	private string $dir;
	private string $image;
	private string $privateDir;
	private int $failPage = 0;
	private ?int $refuseSourceCheck = null;
	private array $selectedRows = [];
	private array $retainedRows = [];

	protected function setUp(): void {
		parent::setUp();
		$convert = $this->getServiceContainer()->getMainConfig()->get( 'ImageMagickConvertCommand' );
		if ( !$convert ) {
			$this->markTestSkipped( 'ImageMagick is not configured' );
		}
		$this->dir = sys_get_temp_dir() . '/layers-export-api-' . bin2hex( random_bytes( 8 ) );
		mkdir( $this->dir, 0700 );
		$this->privateDir = $this->dir . '/private-v1';
		mkdir( $this->privateDir, 0700 );
		$this->image = $this->dir . '/page.png';
		$this->assertSame( 0, Shell::command( $convert, '-size', '8x8', 'xc:white', $this->image )
			->includeStderr()->execute()->getExitCode() );
		$this->overrideConfigValue( 'LayersExportDirectory', $this->dir );
		$s = $this->getServiceContainer();
		$db = $this->createMock( LayersDatabase::class );
		$db->method( 'isSchemaReady' )->willReturn( true );
		$db->method( 'getLegacyExportPageIdentity' )->willReturnCallback( function ( $filename, $sha1, $page, $name ) {
			$row = $this->selectedRows[$page] ?? null;
			return $row && ( $name === null || $row['name'] === $name ) ? $row : null;
		} );
		$db->method( 'getLegacyExportIdentities' )->willReturnCallback( function ( $ids ) {
			return array_intersect_key( $this->retainedRows, array_flip( $ids ) );
		} );
		$title = $s->getTitleFactory()->newFromText( 'File:LayersExportSynthetic.pdf' );
		$test = $this;
		$this->overrideConfigValue( 'APIModules', array_replace( $s->getMainConfig()->get( 'APIModules' ), [
			'layerspdfexport' => [ 'class' => ApiLayersExport::class, 'factory' => static function ( $main, $name )
				use ( $db, $title, $test ) {
				return new class( $main, $name, $db, $title, $test->image, $test->failPage,
					$test->refuseSourceCheck ) extends ApiLayersExport {
					private $testDb;
					private $testTitle;
					private string $image;
					private int $failPage;
					private ?int $refuseSourceCheck;
					private int $sourceChecks = 0;

					public function __construct( $main, $name, $db, $title, $image, $failPage, $refuseSourceCheck ) {
						parent::__construct( $main, $name );
						$this->testDb = $db;
						$this->testTitle = $title;
						$this->image = $image;
						$this->failPage = $failPage;
						$this->refuseSourceCheck = $refuseSourceCheck;
					}

					protected function getLayersDatabase() {
						return $this->testDb;
					}

					protected function validateAndGetFile( string $filename ): array {
						return [ 'title' => $this->testTitle, 'file' => new \stdClass(), 'imgName' => $filename ];
					}

					protected function getFileSha1( $file, string $imgName ): string {
						return str_repeat( 'a', 31 );
					}

					protected function getSourceWitness( $file ): ?string {
						return str_repeat( 'b', 64 );
					}

					protected function getPageCount( $file ): int {
						return 3;
					}

					protected function isExactCurrentLegacySource( Title $title, string $sha1, int $page,
						$file
					): bool {
						return ++$this->sourceChecks !== $this->refuseSourceCheck;
					}

					protected function renderPageImage(
						$file, $db, LegacyPdfExportManifest $manifest, int $page, int $width
					): ?string {
						return $page === $this->failPage ? null : $this->image;
					}
				};
			} ]
		] ) );
	}

	protected function tearDown(): void {
		if ( isset( $this->dir ) && is_dir( $this->dir ) ) {
			foreach ( glob( $this->privateDir . '/*' ) ?: [] as $file ) {
				unlink( $file );
			}
			rmdir( $this->privateDir );
			foreach ( glob( $this->dir . '/*' ) ?: [] as $file ) {
				unlink( $file );
			}
			rmdir( $this->dir );
		}
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	private function request(): array {
		return [ 'action' => 'layerspdfexport', 'filename' => 'LayersExportSynthetic.pdf', 'setname' => 'Default' ];
	}

	private function selectRow( int $page, int $id, int $revision = 1 ): void {
		$row = [ 'id' => $id, 'imgName' => 'LayersExportSynthetic.pdf', 'imgSha1' => str_repeat( 'a', 31 ),
			'name' => 'Default', 'page' => $page, 'timestamp' => '20261227010000', 'revision' => $revision ];
		$this->selectedRows[$page] = $row;
		$this->retainedRows[$id] = $row;
	}

	public function testFailedMiddlePageProducesNoCachedPdf(): void {
		$this->failPage = 2;
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		try {
			$this->doApiRequestWithToken( $this->request(), null, $user );
			$this->fail( 'An incomplete PDF must be refused' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'exportfailed' ) );
		}
		$this->assertSame( [], glob( $this->privateDir . '/*.pdf' ) );
	}

	public function testCompleteExportCanBeReused(): void {
		$this->selectRow( 2, 42 );
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$first = $this->doApiRequestWithToken( $this->request(), null, $user )[0]['layerspdfexport'];
		$this->assertSame( 3, $first['pageCount'] );
		$this->assertSame( 0, $first['cached'] );
		$files = glob( $this->privateDir . '/*.pdf' );
		$this->assertCount( 1, $files );
		$manifest = json_decode( file_get_contents( $files[0] . '.json' ), true, 16, JSON_THROW_ON_ERROR );
		$this->assertSame( [ null, [ 'id' => 42, 'revision' => 1, 'timestamp' => '20261227010000' ], null ],
			$manifest['pages'] );
		$info = Shell::command( 'pdfinfo', $files[0] )->includeStderr()->execute();
		$this->assertSame( 0, $info->getExitCode() );
		$this->assertMatchesRegularExpression( '/^Pages:\s+3$/m', $info->getStdout() );
		$second = $this->doApiRequestWithToken( $this->request(), null, $user )[0]['layerspdfexport'];
		$this->assertSame( 1, $second['cached'] );
		$this->assertSame( $first['url'], $second['url'] );
	}

	public function testMissingManifestRegeneratesRatherThanReusingThePdf(): void {
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$this->doApiRequestWithToken( $this->request(), null, $user );
		$files = glob( $this->privateDir . '/*.pdf' );
		$this->assertCount( 1, $files );
		unlink( $files[0] . '.json' );
		$regenerated = $this->doApiRequestWithToken( $this->request(), null, $user )[0]['layerspdfexport'];
		$this->assertSame( 0, $regenerated['cached'] );
		$this->assertFileExists( $files[0] . '.json' );
	}

	public function testRetiredRowNeverPublishesOrReturnsAnExport(): void {
		$this->selectRow( 2, 42 );
		$this->retainedRows = [];
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		try {
			$this->doApiRequestWithToken( $this->request(), null, $user );
			$this->fail( 'A deleted source row must be refused' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'exportfailed' ) );
		}
		$this->assertSame( [], glob( $this->privateDir . '/*.pdf' ) );
		$this->assertSame( [], glob( $this->privateDir . '/*.json' ) );
	}

	public function testUnavailableOpeningSourceWitnessRefusesExport(): void {
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		try {
			$this->doApiRequestWithToken( $this->request() + [ 'sourcewitness' => str_repeat( 'c', 64 ) ], null, $user );
			$this->fail( 'A replaced opening upload must be refused' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'exportfailed' ) );
		}
		$this->assertSame( [], glob( $this->privateDir . '/*.pdf' ) );
	}

	/** @dataProvider provideRefusedSourceCheck */
	public function testUnavailableSourceNeverPublishesAnExport( int $check ): void {
		$this->refuseSourceCheck = $check;
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		try {
			$this->doApiRequestWithToken( $this->request(), null, $user );
			$this->fail( 'An unavailable source must be refused' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'exportfailed' ) );
		}
		$this->assertSame( [], glob( $this->privateDir . '/*.pdf' ) );
	}

	public static function provideRefusedSourceCheck(): array {
		return [ 'before render' => [ 1 ], 'before publish' => [ 2 ], 'after stitch' => [ 3 ] ];
	}

	public function testCachedExportIsNotReturnedAfterSourceBecomesUnavailable(): void {
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$this->doApiRequestWithToken( $this->request(), null, $user );
		$files = glob( $this->privateDir . '/*.pdf' );
		$this->assertCount( 1, $files );
		$this->refuseSourceCheck = 2;
		try {
			$this->doApiRequestWithToken( $this->request(), null, $user );
			$this->fail( 'An unavailable source must not return its cached export' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'exportfailed' ) );
		}
		$this->assertSame( $files, glob( $this->privateDir . '/*.pdf' ) );
	}
}
