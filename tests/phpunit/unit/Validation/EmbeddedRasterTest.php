<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\Validation;

use MediaWiki\Config\Config;
use MediaWiki\Extension\Layers\ThumbnailRenderer;
use MediaWiki\Extension\Layers\Validation\EmbeddedRaster;
use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;
use MediaWiki\Extension\Layers\Validation\SvgResourceGuard;
use MediaWiki\Extension\Layers\Validation\ValidationResult;
use Psr\Log\NullLogger;

/** @covers \MediaWiki\Extension\Layers\Validation\EmbeddedRaster */
class EmbeddedRasterTest extends \MediaWikiUnitTestCase {

	/**
	 * @dataProvider provideTinyImages
	 * @param string $mime Declared raster type
	 * @param string $base64 Encoded 2×3 raster
	 * @param int $frames Number of decoded canvases
	 */
	public function testHandlesOrdinaryAndAnimatedImages( string $mime, string $base64, int $frames ): void {
		$this->assertSame( 6 * $frames, EmbeddedRaster::pixels( base64_decode( $base64 ), $mime ) );
		$source = 'data:' . $mime . ';base64,' . $base64;
		$svg = '<svg><image href="' . $source . '"/><image href="' . $source . '"/></svg>';
		$this->assertSame( 12 * $frames, SvgResourceGuard::rasterPixels( $svg ) );
		$result = ( new ServerSideLayerValidator() )->validateLayer( [
			'id' => 'tiny', 'type' => 'image', 'src' => $source,
		] );
		$this->assertTrue( $result->isValid() );
		$this->assertSame( $source, $result->getData()['src'] );
	}

	public function testCanvasAndFrameCapacityAtTheBoundaries(): void {
		$capacity = new \ReflectionMethod( EmbeddedRaster::class, 'frameCapacity' );
		$this->assertSame( 1, $capacity->invoke( null, 4096, 4096 ) );
		$this->assertSame( 4, $capacity->invoke( null, 2048, 2048 ) );
		$this->assertSame( 0, $capacity->invoke( null, 1, 4097 ) );
		$this->assertSame( 0, $capacity->invoke( null, 0, 100 ) );
	}

	/** @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator */
	public function testPublicationChargesEveryOccurrenceAcrossTheLayerSet(): void {
		$validator = $this->getMockBuilder( ServerSideLayerValidator::class )
			->setConstructorArgs( [ 10, 1048576 ] )
			->onlyMethods( [ 'validateLayer' ] )->getMock();
		$layer = [ 'type' => 'image', 'id' => 'image' ];
		$validator->method( 'validateLayer' )->willReturn( ValidationResult::success(
			$layer, [], [ 'rasterPixels' => EmbeddedRaster::MAX_PIXELS ]
		) );
		$this->assertTrue( $validator->validateLayers( array_fill( 0, 4, $layer ) )->isValid() );
		$result = $validator->validateLayers( array_fill( 0, 5, $layer ) );
		$this->assertFalse( $result->isValid() );
		$this->assertSame( [], $result->getData() );
	}

	/** @return array Each sample was authored as a 2×3 raster with one or two color frames. */
	public static function provideTinyImages(): array {
		return [
			'JPEG' => [ 'image/jpeg',
				'/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIs' .
				'IxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIy' .
				'MjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAA' .
				'AAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAA' .
				'AAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCLAGVxf//Z', 1 ],
			'animated GIF' => [ 'image/gif',
				'R0lGODlhAgADAIEAAP8AAAAAAAAAAAAAACH5BAAKAAAALAAAAAACAAMAAAgGAAEIHBgQACH5BAEKAAEALAAAAAACAAMA' .
				'gQAA/wAAAAAAAAAAAAgGAAEIHBgQADs=', 2 ],
			'animated PNG' => [ 'image/png',
				'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAA' .
				'AACAAAAAwAAAAAAAAAAAGQD6AAAuK5U9QAAABFJREFUeJxj/M8AAkxgEkYBABRAAQVQ1S44AAAAGmZjVEwAAAAB' .
				'AAAAAgAAAAMAAAAAAAAAAABkA+gAACPdviEAAAAYZmRBVAAAAAJ4nGNkYPjPwMDAxAAGUAoAEkIBBVsNz4sAAAA' .
				'ASUVORK5CYII=', 2 ],
			'animated WebP' => [ 'image/webp',
				'UklGRsQAAABXRUJQVlA4WAoAAAACAAAAAQAAAgAAQU5JTQYAAAAAAAAAAABBTk1GSgAAAAAAAAAAAAEAAAIAAGQAAA' .
				'JWUDggMgAAADABAJ0BKgIAAwABQCYloAADcAD+8ut///mwP/bz/wR6Af//0uD//pcH//S4P/SkAAAAQU5NRkYAAAAA' .
				'AAAAAAABAAACAABkAAAAVlA4IC4AAAA0AQCdASoCAAMAAAAmJaAAA3AA/vtV4///S4P/+lwf/9Lg/9Lg//rV5Vesq6AA', 2 ],
		];
	}

	/** @covers \MediaWiki\Extension\Layers\ThumbnailRenderer */
	public function testRetainedImageAndShapeUseOneRenderBudget(): void {
		$bytes = file_get_contents( __DIR__ . '/../../../fixtures/assets/test-image.png' );
		$source = 'data:image/png;base64,' . base64_encode( $bytes );
		$svg = '<svg><image href="' . $source . '"/></svg>';
		$config = $this->createMock( Config::class );
		$config->method( 'get' )->with( 'LayersMaxImageBytes' )->willReturn( 1048576 );
		$config->expects( $this->never() )->method( 'has' );
		$renderer = new ThumbnailRenderer( $config, new NullLogger() );
		$cost = EmbeddedRaster::pixels( $bytes, 'image/png' );
		$remaining = new \ReflectionProperty( ThumbnailRenderer::class, 'embeddedRasterPixels' );
		$remaining->setValue( $renderer, EmbeddedRaster::MAX_LAYER_SET_PIXELS - $cost );
		$image = new \ReflectionMethod( ThumbnailRenderer::class, 'materializeImageLayer' );
		$shape = new \ReflectionMethod( ThumbnailRenderer::class, 'rasterizeShapeSvg' );
		try {
			$this->assertIsString( $image->invoke( $renderer, $source ) );
			$this->assertNull( $image->invoke( $renderer, $source ) );
			$this->assertNull( $shape->invoke( $renderer, $svg, 16, 16 ) );
		} finally {
			( new \ReflectionMethod( ThumbnailRenderer::class, 'cleanupTempFiles' ) )->invoke( $renderer );
		}
	}
}
