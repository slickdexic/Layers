<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\SpecialPages;

use MediaWiki\Extension\Layers\SpecialPages\SpecialLayersExport;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use MediaWiki\Extension\Layers\Utility\RenderCache;
use PHPUnit\Framework\TestCase;

/**
 * Tests for Special:LayersExport.
 *
 * @coversDefaultClass \MediaWiki\Extension\Layers\SpecialPages\SpecialLayersExport
 * @group Layers
 */
class SpecialLayersExportTest extends TestCase {

	/** @covers ::openAuthorizedExport @covers ::reauthorize */
	public function testDuplicateContentCannotAuthorizeAnotherTitlesExport(): void {
		$dir = sys_get_temp_dir() . '/layers-export-test-' . bin2hex( random_bytes( 6 ) );
		mkdir( $dir );
		mkdir( $dir . '/private-v1', 0700 );
		$sha1 = str_repeat( 'a', 31 );
		$witness = str_repeat( 'b', 64 );
		$row = [ 'id' => 42, 'imgName' => 'Public.pdf', 'imgSha1' => $sha1, 'name' => 'Default',
			'page' => 1, 'revision' => 2, 'timestamp' => '20261227010000' ];
		$private = LegacyPdfExportManifest::capture( 'wiki', 'Private.pdf', $sha1, $witness, 'Default', 800, 7, [ null ] );
		$public = LegacyPdfExportManifest::capture( 'wiki', 'Public.pdf', $sha1, $witness, 'Default', 800, 7, [ $row ] );
		$privatePath = $dir . '/private-v1/' . RenderCache::exportFilename( $sha1, 'Private.pdf', $private->key() );
		$publicPath = $dir . '/private-v1/' . RenderCache::exportFilename( $sha1, 'Public.pdf', $public->key() );
		$legacyPath = $dir . '/' . $sha1 . '_' . $private->key() . '.pdf';
		$pdf = "%PDF-1.4\npublic annotations\n%%EOF\n";
		file_put_contents( $privatePath, "%PDF-1.4\nprivate annotations\n%%EOF\n" );
		file_put_contents( $privatePath . '.json', $private->json() );
		file_put_contents( $legacyPath, "%PDF-1.4\nlegacy unbound export\n%%EOF\n" );
		try {
			$services = new class( $sha1 ) {
				public function __construct( private string $sha1 ) {
				}

				public function getPermissionManager() {
					return new class {
						public function userCan( $right, $user, $title ) {
							return $title->getDBkey() === 'Public.pdf';
						}
					};
				}

				public function getRepoGroup() {
					return new class( $this->sha1 ) {
						public function __construct( private string $sha1 ) {
						}

						public function findFile( $title ) {
							return new class( $this->sha1 ) {
								public function __construct( private string $sha1 ) {
								}

								public function exists() {
									return true;
								}

								public function getSha1() {
									return $this->sha1;
								}
							};
						}
					};
				}
			};
			$special = $this->getMockBuilder( SpecialLayersExport::class )
				->onlyMethods( [ 'getServices', 'getConfig', 'canReadCurrentSource', 'getLayersDatabase',
					'getSourceWitness', 'getExportWikiId' ] )->getMock();
			$special->method( 'getServices' )->willReturn( $services );
			$special->method( 'getConfig' )->willReturn( new \HashConfig( [ 'LayersExportDirectory' => $dir ] ) );
			$special->method( 'getExportWikiId' )->willReturn( 'wiki' );
			$special->method( 'getSourceWitness' )->willReturn( $witness );
			$rows = [ 42 => $row ];
			$db = $this->createMock( LayersDatabase::class );
			$db->method( 'getLegacyExportIdentities' )->willReturnCallback( static function () use ( &$rows ) {
				return $rows;
			} );
			$special->method( 'getLayersDatabase' )->willReturn( $db );
			$available = true;
			$special->method( 'canReadCurrentSource' )->willReturnCallback( static function () use ( &$available ) {
				return $available;
			} );
			$method = new \ReflectionMethod( SpecialLayersExport::class, 'openAuthorizedExport' );
			$method->setAccessible( true );
			$this->assertNull( $method->invoke( $special, 'Private.pdf', $private->key() ) );
			$this->assertNull( $method->invoke( $special, 'Public.pdf', $private->key() ) );
			file_put_contents( $publicPath, $pdf );
			// A valid-looking old PDF still requires its own canonical manifest.
			$this->assertNull( $method->invoke( $special, 'Public.pdf', $public->key() ) );
			file_put_contents( $publicPath . '.json', $private->json() );
			$this->assertNull( $method->invoke( $special, 'Public.pdf', $public->key() ) );
			file_put_contents( $publicPath . '.json', $public->json() );
			$opened = $method->invoke( $special, 'Public.pdf', $public->key() );
			$this->assertNotNull( $opened );
			$this->assertSame( $pdf, stream_get_contents( $opened['stream'] ) );
			$reauthorize = new \ReflectionMethod( SpecialLayersExport::class, 'reauthorize' );
			$reauthorize->setAccessible( true );
			$this->assertTrue( $reauthorize->invoke( $special, $opened['manifest'], $opened['title'], $sha1, $opened['file'] ) );
			$rows = [];
			$this->assertFalse( $reauthorize->invoke( $special, $opened['manifest'], $opened['title'], $sha1, $opened['file'] ) );
			fclose( $opened['stream'] );
			$this->assertNull( $method->invoke( $special, 'Public.pdf', $public->key() ) );
			$rows = [ 42 => $row ];
			$available = false;
			$this->assertNull( $method->invoke( $special, 'Public.pdf', $public->key() ) );
			$this->assertFileExists( $publicPath );
		} finally {
			foreach ( [ $privatePath, $privatePath . '.json', $publicPath, $publicPath . '.json', $legacyPath ] as $path ) {
				if ( is_file( $path ) ) {
					unlink( $path );
				}
			}
			rmdir( $dir . '/private-v1' );
			rmdir( $dir );
		}
	}

	/**
	 * @param string $method
	 * @param array $args
	 * @return mixed
	 */
	private function invoke( string $method, array $args = [] ) {
		$special = new SpecialLayersExport();
		$reflection = new \ReflectionClass( $special );
		$m = $reflection->getMethod( $method );
		$m->setAccessible( true );
		return $m->invokeArgs( $special, $args );
	}

	/**
	 * @covers ::__construct
	 */
	public function testConstructorSetsCorrectName(): void {
		$special = new SpecialLayersExport();

		$reflection = new \ReflectionClass( $special );
		$property = $reflection->getProperty( 'mName' );
		$property->setAccessible( true );

		$this->assertSame( 'LayersExport', $property->getValue( $special ) );
	}

	/**
	 * @covers ::isListed
	 */
	public function testPageIsUnlisted(): void {
		$this->assertFalse( ( new SpecialLayersExport() )->isListed() );
	}

	/**
	 * @covers ::getGroupName
	 */
	public function testGroupNameIsLayers(): void {
		$this->assertSame( 'layers', $this->invoke( 'getGroupName' ) );
	}

	/**
	 * A malformed or hostile key must never reach the filesystem lookup.
	 *
	 * @dataProvider provideRejectedInput
	 * @covers ::openAuthorizedExport
	 * @param string $filename
	 * @param string $key
	 */
	public function testResolveExportPathRejectsBadInput( string $filename, string $key ): void {
		$this->assertNull( $this->invoke( 'openAuthorizedExport', [ $filename, $key ] ) );
	}

	public static function provideRejectedInput(): array {
		$valid = str_repeat( 'a', 32 );
		return [
			'empty filename' => [ '', $valid ],
			'empty key' => [ 'Example.jpg', '' ],
			'short key' => [ 'Example.jpg', 'abc' ],
			'long key' => [ 'Example.jpg', str_repeat( 'a', 33 ) ],
			'uppercase key' => [ 'Example.jpg', strtoupper( $valid ) ],
			'path traversal in key' => [ 'Example.jpg', '../../../etc/passwd' ],
			'null byte in key' => [ 'Example.jpg', $valid . "\0" ],
			'glob in key' => [ 'Example.jpg', '*' ],
			'separator in key' => [ 'Example.jpg', str_repeat( 'a', 16 ) . '/' . str_repeat( 'b', 15 ) ],
		];
	}

	/**
	 * The Content-Disposition value must not be attacker-controllable.
	 *
	 * @dataProvider provideDownloadNames
	 * @covers ::downloadName
	 * @param string $input
	 * @param string $expected
	 */
	public function testDownloadNameIsSanitised( string $input, string $expected ): void {
		$this->assertSame( $expected, $this->invoke( 'downloadName', [ $input ] ) );
	}

	public static function provideDownloadNames(): array {
		return [
			'plain' => [ 'Example.jpg', 'Example.pdf' ],
			'spaces' => [ 'My Holiday Photo.jpg', 'My_Holiday_Photo.pdf' ],
			'quote injection' => [ 'a";attachment;b.jpg', 'a__attachment_b.pdf' ],
			'crlf injection' => [ "a\r\nX-Evil: 1.jpg", 'a__X-Evil__1.pdf' ],
			'path traversal' => [ '../../etc/passwd', 'export.pdf' ],
			'unicode is reduced to ascii' => [ 'Ünïcødé.jpg', 'n__c__d.pdf' ],
			'empty' => [ '', 'export.pdf' ],
			'only punctuation' => [ '___.jpg', 'export.pdf' ],
		];
	}

	/**
	 * @covers ::downloadName
	 */
	public function testDownloadNameIsLengthCapped(): void {
		$name = $this->invoke( 'downloadName', [ str_repeat( 'a', 500 ) . '.jpg' ] );

		$this->assertLessThanOrEqual( 104, strlen( $name ) );
		$this->assertStringEndsWith( '.pdf', $name );
	}

	/**
	 * The Download button relies on an attachment disposition, while the Print
	 * fallback relies on an inline one, so streamPdf must offer both.
	 *
	 * @covers ::streamPdf
	 */
	public function testStreamPdfSupportsAnAttachmentDisposition(): void {
		$method = new \ReflectionMethod( SpecialLayersExport::class, 'streamPdf' );
		$params = $method->getParameters();

		$this->assertCount( 3, $params );
		$this->assertSame( 'asAttachment', $params[2]->getName() );
		$this->assertTrue( $params[2]->isDefaultValueAvailable() );
		$this->assertFalse( $params[2]->getDefaultValue() );
	}
}
