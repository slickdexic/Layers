<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Config\HashConfig;
use MediaWiki\Extension\Layers\SpecialPages\SpecialLayersExport;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\RenderCache;
use MediaWiki\WikiMap\WikiMap;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialLayersExport
 * @covers \MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest
 * @covers \MediaWiki\Extension\Layers\Database\LayersDatabase
 * @group Database
 */
class LegacyPdfExportAuthorizationTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		$exportDir = $this->getNewTempDirectory();
		if ( DIRECTORY_SEPARATOR !== '\\' ) {
			chmod( $exportDir, 0700 );
		}
		$this->overrideConfigValue( 'LayersExportDirectory', $exportDir );
	}

	/** Use real retained rows, primary database and MediaWiki file visibility with a synthetic private PDF. */
	private function setupExport(): array {
		$name = 'ExportAuth-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->upload( $name, 'test-multipage.pdf' );
		$this->saveSet( $file, 'Selected', 1, 'Older row', 2 );
		$id = $this->saveSet( $file, 'Selected', 2, 'Admitted row', 2 );
		$this->saveSet( $file, 'Other set', 1, 'Wrong set', 2 );
		$database = $this->getServiceContainer()->get( 'LayersDatabase' );
		$row = $database->getLegacyExportPageIdentity( $name, $file->getSha1(), 2, 'Selected' );
		$this->assertSame( $id, $row['id'] );
		$manifest = LegacyPdfExportManifest::capture( WikiMap::getCurrentWikiId(), $name, $file->getSha1(),
			LegacyRowSelection::sourceWitness( $file ), 'Selected', 800, 7, [ null, $row ] );
		$directory = RenderCache::getPrivateExportDir( $this->getServiceContainer()->getMainConfig(), true );
		$this->assertNotNull( $directory );
		$path = $directory . '/' . RenderCache::exportFilename( $file->getSha1(), $name, $manifest->key() );
		$pdf = "%PDF-1.4\nAuthorization fixture\n%%EOF\n";
		$this->assertTrue( $manifest->publish( $path, static fn ( $temporary ) => file_put_contents( $temporary, $pdf ) > 0,
			static fn () => true ) );
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$context = new RequestContext();
		$context->setUser( $user );
		$special = new SpecialLayersExport();
		$special->setContext( $context );
		$open = new \ReflectionMethod( SpecialLayersExport::class, 'openAuthorizedExport' );
		$open->setAccessible( true );
		return [ $name, $id, $manifest, $path, fn () => $open->invoke( $special, $name, $manifest->key() ), $pdf ];
	}

	public function testDeletedRetainedPageRevokesGeneratedExportWhileFileRemainsReadable(): void {
		[ $name, $id, $manifest, $path, $open, $pdf ] = $this->setupExport();
		$authorized = $open();
		$this->assertNotNull( $authorized );
		$this->assertSame( $pdf, stream_get_contents( $authorized['stream'] ) );
		fclose( $authorized['stream'] );
		$this->getDb()->newUpdateQueryBuilder()->update( 'layer_sets' )->set( [ 'ls_name' => 'Renamed' ] )
			->where( [ 'ls_id' => $id ] )->caller( __METHOD__ )->execute();
		$renamed = $open();
		$this->assertNotNull( $renamed );
		fclose( $renamed['stream'] );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'layer_sets' )->where( [ 'ls_id' => $id ] )
			->caller( __METHOD__ )->execute();
		$this->assertNull( $open() );
		$this->assertFileExists( $path );
		$this->assertFileExists( $path . '.json' );
	}

	public function testSourceReplacementRevokesGeneratedExportEvenWithRetainedRows(): void {
		[ $name, $id, $manifest, $path, $open ] = $this->setupExport();
		$authorized = $open();
		$this->assertNotNull( $authorized );
		fclose( $authorized['stream'] );
		$this->upload( $name, 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertNull( $open() );
		$this->assertFileExists( $path );
		$this->assertTrue( $manifest->rowsAreRetained( $this->getServiceContainer()->get( 'LayersDatabase' ) ) );
	}

	public function testGroupOrOtherWritableExportBaseCannotAuthorizePrivateChild(): void {
		if ( DIRECTORY_SEPARATOR === '\\' ) {
			$this->markTestSkipped( 'POSIX directory modes required' );
		}
		$base = $this->getNewTempDirectory();
		chmod( $base, 0755 );
		$config = new HashConfig( [ 'LayersExportDirectory' => $base ] );
		$private = RenderCache::getPrivateExportDir( $config, true );
		$this->assertNotNull( $private );
		$path = $private . '/retained.pdf';
		file_put_contents( $path, 'Synthetic export fixture' );
		try {
			foreach ( [ 0770, 0777 ] as $mode ) {
				chmod( $base, $mode );
				$this->assertNull( RenderCache::getPrivateExportDir( $config ) );
				$this->assertNull( RenderCache::getPrivateExportDir( $config, true ) );
				$this->assertSame( $mode, fileperms( $base ) & 0777 );
				$this->assertSame( 'Synthetic export fixture', file_get_contents( $path ) );
			}
		} finally {
			chmod( $base, 0755 );
		}
		$this->assertSame( $private, RenderCache::getPrivateExportDir( $config ) );
	}
}
