<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\Validation;

use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;

/**
 * @covers \MediaWiki\Extension\Layers\Validation\WikiImageReference
 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator
 * @covers \MediaWiki\Extension\Layers\Revision\DocumentSchema
 */
class WikiImageReferenceTest extends \MediaWikiUnitTestCase {
	private const PIN = [
		'pageId' => 72,
		'timestamp' => '20240229010203',
		'sha1' => '01abc23456789abc23456789abc2345'
	];
	private const IMAGE = [ 'id' => 'valve', 'type' => 'image', 'width' => 200, 'height' => 150 ];
	private const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwC' .
		'AAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

	private static function snapshot( array $layer ): string {
		$doc = json_decode( file_get_contents( __DIR__ . '/../../../fixtures/revisions/mixed-document-v1.json' ) );
		$doc->surfaces[0]->layers[] = $layer;
		$doc->surfaces[0]->readingOrder[] = $layer['id'];
		return json_encode( $doc, JSON_THROW_ON_ERROR );
	}

	public function testPageOwnedReferenceRoundTripsWithoutAnImageSource(): void {
		$layer = self::IMAGE + [ 'wikiImage' => self::PIN ];
		$schema = new DocumentSchema();
		$json = $schema->canonicalize( self::snapshot( $layer ) );
		$this->assertSame( $json, $schema->canonicalize( $json ) );
		$image = $schema->decodeStored( $json )->surfaces[0]->layers[1];
		$this->assertEquals( (object)self::PIN, $image->wikiImage );
		$this->assertFalse( property_exists( $image, 'src' ) );

		// A legacy writer cannot recover a reference after silently dropping it.
		$legacy = new ServerSideLayerValidator();
		$this->assertFalse( $legacy->validateLayer( $layer )->isValid() );
		$this->assertFalse( $legacy->validateLayers( [ self::IMAGE, $layer ] )->isValid() );
	}

	public function testExistingLocalImportsRemainInlineInBothModes(): void {
		$layer = self::IMAGE + [ 'src' => self::PNG ];
		$schema = new DocumentSchema();
		$json = $schema->canonicalize( self::snapshot( $layer ) );
		$image = $schema->decodeStored( $json )->surfaces[0]->layers[1];
		$this->assertSame( self::PNG, $image->src );
		$this->assertFalse( property_exists( $image, 'wikiImage' ) );
		$legacy = ( new ServerSideLayerValidator() )->validateLayer( $layer );
		$this->assertTrue( $legacy->isValid() );
		$this->assertSame( self::PNG, $legacy->getData()['src'] );
	}

	/** @dataProvider provideInvalidReferences */
	public function testRefusedOnSaveAndStoredRead( array $changes ): void {
		$layer = $changes + self::IMAGE + [ 'wikiImage' => self::PIN ];
		$validator = new ServerSideLayerValidator( 100, 1048576, null, true );
		$this->assertFalse( $validator->validateLayer( $layer )->isValid() );
		$schema = new DocumentSchema();
		$json = self::snapshot( $layer );
		foreach ( [ 'canonicalize', 'decodeStored' ] as $method ) {
			try {
				$schema->$method( $json );
				$this->fail( "$method accepted a malformed wiki image" );
			} catch ( \InvalidArgumentException $e ) {
				$this->assertSame( 'invalid-wiki-image', $e->getMessage() );
			}
		}
	}

	public static function provideInvalidReferences(): iterable {
		yield 'non-image layer' => [ [ 'type' => 'text' ] ];
		yield 'data URL alongside reference' => [ [ 'src' => self::PNG ] ];
		yield 'null source alongside reference' => [ [ 'src' => null ] ];
		yield 'null reference' => [ [ 'wikiImage' => null ] ];
		yield 'list reference' => [ [ 'wikiImage' => array_values( self::PIN ) ] ];
		yield 'missing identity' => [ [ 'wikiImage' => [ 'pageId' => 72 ] ] ];
		foreach ( [
			'additional repository' => [ 'repository' => 'local' ],
			'file name' => [ 'fileTitle' => 'File:Valve.png' ],
			'delivery URL' => [ 'url' => 'https://example.org/Valve.png' ],
			'numeric string' => [ 'pageId' => '72' ],
			'zero page' => [ 'pageId' => 0 ],
			'oversized page' => [ 'pageId' => 2147483648 ],
			'integer date' => [ 'timestamp' => 20240229010203 ],
			'non-leap day' => [ 'timestamp' => '20230229010203' ],
			'bad hour' => [ 'timestamp' => '20240229240203' ],
			'trailing newline' => [ 'timestamp' => "20240229010203\n" ],
			'short hash' => [ 'sha1' => str_repeat( 'a', 30 ) ],
			'uppercase hash' => [ 'sha1' => str_repeat( 'A', 31 ) ],
			'hash newline' => [ 'sha1' => self::PIN['sha1'] . "\n" ]
		] as $label => $change ) {
			yield $label => [ [ 'wikiImage' => $change + self::PIN ] ];
		}
	}
}
