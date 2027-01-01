<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\Utility;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Utility\AtomicPdfCache;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use PHPUnit\Framework\TestCase;

/** @covers \MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest */
class LegacyPdfExportManifestTest extends TestCase {
	private string $dir;
	private string $pdf = "%PDF-1.4\nexample\n%%EOF\n";

	protected function setUp(): void {
		parent::setUp();
		$this->dir = sys_get_temp_dir() . '/layers-export-manifest-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->dir, 0700 );
	}

	protected function tearDown(): void {
		foreach ( glob( $this->dir . '/*' ) ?: [] as $file ) {
			unlink( $file );
		}
		rmdir( $this->dir );
		parent::tearDown();
	}

	private function row(): array {
		return [ 'id' => 82, 'imgName' => 'Example.pdf', 'imgSha1' => str_repeat( 'a', 31 ),
			'page' => 2, 'revision' => 7, 'timestamp' => '20261227010000', 'name' => 'Default' ];
	}

	private function manifest( string $wiki = 'wiki' ): LegacyPdfExportManifest {
		return LegacyPdfExportManifest::capture( $wiki, 'Example.pdf', str_repeat( 'a', 31 ),
			str_repeat( 'b', 64 ), 'Default', 800, 7, [ null, $this->row(), null ] );
	}

	public function testEveryContributingRowMustRemainExactOnThePrimary(): void {
		$manifest = $this->manifest();
		$row = $this->row();
		$rows = [ 82 => $row ];
		$db = $this->createMock( LayersDatabase::class );
		$db->expects( $this->exactly( 4 ) )->method( 'getLegacyExportIdentities' )->with( [ 82 ] )
			->willReturnCallback( static function () use ( &$rows ) {
				return $rows;
			} );
		$this->assertTrue( $manifest->rowsAreRetained( $db ) );
		$rows[82]['name'] = 'Renamed';
		$this->assertTrue( $manifest->rowsAreRetained( $db ) );
		$rows[82]['page'] = 3;
		$this->assertFalse( $manifest->rowsAreRetained( $db ) );
		$rows = [];
		$this->assertFalse( $manifest->rowsAreRetained( $db ) );
	}

	public function testWrongWikiAndSourceCannotReuseManifest(): void {
		$manifest = $this->manifest();
		$sha1 = str_repeat( 'a', 31 );
		$source = str_repeat( 'b', 64 );
		$this->assertTrue( $manifest->matchesSource( 'wiki', 'Example.pdf', $sha1, $source, 3 ) );
		$this->assertFalse( $manifest->matchesSource( 'another-wiki', 'Example.pdf', $sha1, $source, 3 ) );
		$this->assertFalse( $manifest->matchesSource( 'wiki', 'Other.pdf', $sha1, $source, 3 ) );
		$this->assertFalse( $manifest->matchesSource( 'wiki', 'Example.pdf', $sha1, str_repeat( 'c', 64 ), 3 ) );
		$this->assertNotSame( $manifest->key(), $this->manifest( 'another-wiki' )->key() );
	}

	public function testOnlyCanonicalManifestWithSameKeyAndCompletePagesCanBeRead(): void {
		$manifest = $this->manifest();
		$path = $this->dir . '/export.pdf';
		file_put_contents( $path, $this->pdf );
		$this->assertNull( LegacyPdfExportManifest::read( $path, $manifest->key(), 3 ) );
		file_put_contents( $path . '.json', $manifest->json() );
		$this->assertSame( $manifest->json(), LegacyPdfExportManifest::read( $path, $manifest->key(), 3 )->json() );
		$this->assertNull( LegacyPdfExportManifest::read( $path, str_repeat( 'f', 32 ), 3 ) );
		$this->assertNull( LegacyPdfExportManifest::read( $path, $manifest->key(), 2 ) );
		file_put_contents( $path . '.json', $manifest->json() . ' ' );
		$this->assertNull( LegacyPdfExportManifest::read( $path, $manifest->key(), 3 ) );
		file_put_contents( $path . '.json', '{bad json' );
		$this->assertNull( LegacyPdfExportManifest::read( $path, $manifest->key(), 3 ) );
	}

	public function testManifestCommitNeverFollowsIncompletePdfOrRevokedRow(): void {
		$manifest = $this->manifest();
		$path = $this->dir . '/export.pdf';
		$this->assertFalse( $manifest->publish( $path, static fn ( $temporary ) => file_put_contents( $temporary, 'incomplete' ) > 0,
			static fn () => true ) );
		$this->assertFileDoesNotExist( $path . '.json' );
		$this->assertFileDoesNotExist( $path );
		$checks = 0;
		$this->assertFalse( $manifest->publish( $path, fn ( $temporary ) => file_put_contents( $temporary, $this->pdf ) > 0,
			static function () use ( &$checks ) {
				return ++$checks === 1;
			} ) );
		$this->assertNull( LegacyPdfExportManifest::read( $path, $manifest->key(), 3 ) );
		$this->assertFileDoesNotExist( $path . '.json' );
	}

	public function testConcurrentGenerationOfTheSameManifestCommitsCompletePdf(): void {
		$manifest = $this->manifest();
		$path = $this->dir . '/export.pdf';
		$render = fn ( $temporary ) => file_put_contents( $temporary, $this->pdf ) > 0;
		$this->assertTrue( $manifest->publish( $path, function ( $temporary ) use ( $manifest, $path, $render ) {
			$this->assertTrue( $manifest->publish( $path, $render, static fn () => true ) );
			return $render( $temporary );
		}, static fn () => true ) );
		$this->assertSame( $manifest->json(), LegacyPdfExportManifest::read( $path, $manifest->key(), 3 )->json() );
		$stream = AtomicPdfCache::openComplete( $path );
		$this->assertSame( $this->pdf, stream_get_contents( $stream ) );
		fclose( $stream );
	}
}
