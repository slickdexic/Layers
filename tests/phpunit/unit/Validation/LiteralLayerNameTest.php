<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\Validation;

use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;

/** @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator */
class LiteralLayerNameTest extends \MediaWikiUnitTestCase {
	public function testPageOwnedSafeLiteralNamesRoundTrip(): void {
		$schema = new DocumentSchema();
		foreach ( [ 'Angle <deg>', '  &lt;b&gt; pressure  ', 'A & B', 'Pressure — 世界' ] as $name ) {
			$document = json_decode( file_get_contents(
				__DIR__ . '/../../../fixtures/revisions/slide-document-v1.json' ) );
			$document->surfaces[0]->layers[0]->name = $name;
			$saved = json_decode( $schema->canonicalize( json_encode( $document ) ) );
			$this->assertSame( $name, $saved->surfaces[0]->layers[0]->name );
		}
	}

	public function testPageOwnedUnsafeLiteralNameIsRefused(): void {
		$document = json_decode( file_get_contents( __DIR__ . '/../../../fixtures/revisions/slide-document-v1.json' ) );
		$document->surfaces[0]->layers[0]->name = '<img src=x onerror=alert(1)>';
		$this->expectException( \InvalidArgumentException::class );
		( new DocumentSchema() )->canonicalize( json_encode( $document ) );
	}

	public function testLegacyNameSanitizationRemainsCompatible(): void {
		$layer = [ 'type' => 'text', 'id' => 'text', 'x' => 10, 'y' => 10, 'text' => 'Example',
			'name' => '<b>Legacy</b>' ];
		$result = ( new ServerSideLayerValidator() )->validateLayer( $layer );
		$this->assertTrue( $result->isValid() );
		$this->assertSame( 'Legacy', $result->getData()['name'] );
	}
}
