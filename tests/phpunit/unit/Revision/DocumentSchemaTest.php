<?php

namespace MediaWiki\Extension\Layers\Tests\Unit\Revision;

use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec;
use MediaWiki\Extension\Layers\Revision\LossyLayerException;
use MediaWiki\Extension\Layers\Validation\LayerLinkValidator;

/**
 * @covers \MediaWiki\Extension\Layers\Revision\DocumentSchema
 * @covers \MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec
 */
class DocumentSchemaTest extends \MediaWikiUnitTestCase {
	private static function fixture(): \stdClass {
		return json_decode( file_get_contents( __DIR__ . '/../../../fixtures/revisions/mixed-document-v1.json' ) );
	}

	public function testHexColoursSurvivePageOwnedSaveWithoutNormalization(): void {
		$schema = new DocumentSchema();
		foreach ( [ '#DE780F', '#abc', '#AbCd', '#De780f80' ] as $hex ) {
			$doc = self::fixture();
			$layer = $doc->surfaces[0]->layers[0];
			foreach ( [ 'color', 'fill', 'stroke', 'textStrokeColor', 'textShadowColor', 'shadowColor' ] as $key ) {
				$layer->$key = $hex;
			}
			$layer->richText = [ (object)[ 'text' => $layer->text, 'style' => (object)[ 'color' => $hex ] ] ];
			$this->assertEquals( $doc, json_decode( $schema->canonicalize( json_encode( $doc ) ) ) );
		}
		foreach ( [ '#abcjkl', '#ffaab', ' #abcd', "#abc\n", '#fff ' ] as $invalid ) {
			$doc = self::fixture();
			$doc->surfaces[0]->layers[0]->fill = $invalid;
			try {
				$schema->canonicalize( json_encode( $doc ) );
				$this->fail( 'Invalid or padded hex colour must be refused' );
			} catch ( LossyLayerException $e ) {
				$this->assertSame( 'invalid-or-lossy-layer-data', $e->getMessage() );
			}
		}
	}

	public function testMixedDocumentRoundTripsAndCanonicalizes(): void {
		$schema = new DocumentSchema();
		$input = json_encode( self::fixture(), JSON_PRETTY_PRINT );
		$canonical = $schema->canonicalize( $input );
		$this->assertSame( $canonical, $schema->canonicalize( $canonical ) );
		$this->assertEquals( self::fixture(), json_decode( $canonical ) );
		$reordered = self::fixture();
		$reordered = (object)[ 'surfaces' => $reordered->surfaces, 'schemaVersion' => 1 ];
		$this->assertSame( $canonical, $schema->canonicalize( json_encode( $reordered ) ) );
		$reordered->surfaces = array_reverse( $reordered->surfaces );
		$this->assertNotSame( $canonical, $schema->canonicalize( json_encode( $reordered ) ) );
	}

	/**
	 * A later, stricter layer validator must not make stored history unreadable.
	 */
	public function testStoredDocumentsAreReadableWhenLayerRulesTighten(): void {
		$schema = new DocumentSchema();
		$doc = self::fixture();
		$doc->surfaces[0]->layers[0]->propertyRetiredByLaterRelease = 'kept';
		$json = json_encode( $doc );
		try {
			$schema->canonicalize( $json );
			$this->fail( 'Save-time validation must reject properties the current validator drops' );
		} catch ( \InvalidArgumentException $e ) {
			$this->assertSame( 'invalid-or-lossy-layer-data', $e->getMessage() );
		}
		$stored = $schema->decodeStored( $json );
		$this->assertSame( 'kept', $stored->surfaces[0]->layers[0]->propertyRetiredByLaterRelease );

		foreach ( [ '{"schemaVersion":2,"surfaces":[]}', '{"schemaVersion":1,"surfaces":[],"extra":1}',
			'{"schemaVersion":1,"surfaces":[{"id":"a","id":"b"}]}' ] as $broken ) {
			try {
				$schema->decodeStored( $broken );
				$this->fail( 'Structural read validation must still reject ' . $broken );
			} catch ( \InvalidArgumentException $e ) {
				$this->assertNotSame( '', $e->getMessage() );
			}
		}
		$untyped = self::fixture();
		unset( $untyped->surfaces[0]->layers[0]->type );
		$this->expectExceptionMessage( 'invalid-layer-type' );
		$schema->decodeStored( json_encode( $untyped ) );
	}

	public function testEmptyDocumentAndEmptySurfaceRemainValid(): void {
		$schema = new DocumentSchema();
		$this->assertSame( '{"schemaVersion":1,"surfaces":[]}',
			$schema->canonicalize( '{"schemaVersion":1,"surfaces":[]}' ) );
		$doc = self::fixture();
		$doc->surfaces[0]->layers = [];
		$doc->surfaces[0]->readingOrder = [];
		$this->assertNotEmpty( $schema->canonicalize( json_encode( $doc ) ) );
	}

	public function testSafeGradientColorsAndFullTurnAngleRoundTripExactly(): void {
		foreach ( [ '#FFF', '#abcd', 'rgba(255,0,0,0.5)', ' RED ' ] as $color ) {
			foreach ( [ 'linear', 'radial' ] as $type ) {
				$doc = self::fixture();
				$doc->surfaces[0]->layers[0]->gradient = (object)[
					'type' => $type, 'angle' => 360, 'centerX' => 0, 'radius' => 0.7,
					'colors' => [
						(object)[ 'offset' => 0, 'color' => $color ],
						(object)[ 'offset' => 1, 'color' => '#000000' ]
					]
				];
				$this->assertEquals( $doc,
					json_decode( ( new DocumentSchema() )->canonicalize( json_encode( $doc ) ) ) );
			}
		}
	}

	public function testSolidFillNullGradientRoundTripsExactly(): void {
		foreach ( [ 'arrow' => [ 'x1' => 40, 'y1' => 60, 'x2' => 200, 'y2' => 100 ],
			'text' => [], 'rectangle' => [ 'width' => 100, 'height' => 50 ] ] as $type => $geometry ) {
			$doc = self::fixture();
			$doc->surfaces[0]->layers[0]->type = $type;
			foreach ( $geometry as $key => $value ) {
				$doc->surfaces[0]->layers[0]->$key = $value;
			}
			$doc->surfaces[0]->layers[0]->fill = '#ff0000';
			$doc->surfaces[0]->layers[0]->gradient = null;
			$this->assertEquals( $doc,
				json_decode( ( new DocumentSchema() )->canonicalize( json_encode( $doc ) ) ) );
		}
	}

	public function testRadialEnvelopeRangeAndFractionalCentresRoundTripExactly(): void {
		foreach ( [ [ 0, 0, 1 ], [ 0.5, 0.5, 0.5 ], [ 2, 1, 0 ], [ 1.375, 0.125, 0.7325 ] ] as [ $radius, $x, $y ] ) {
			$doc = self::fixture();
			$doc->surfaces[0]->layers[0]->gradient = (object)[ 'type' => 'radial',
				'radius' => $radius, 'centerX' => $x, 'centerY' => $y, 'colors' => [
					(object)[ 'offset' => 0, 'color' => '#f00' ], (object)[ 'offset' => 1, 'color' => '#00f' ]
				] ];
			$this->assertEquals( $doc, json_decode( ( new DocumentSchema() )->canonicalize( json_encode( $doc ) ) ) );
		}
	}

	public function testLiteralLayerAndRichTextRoundTripWithoutChanges(): void {
		$schema = new DocumentSchema();
		foreach ( [ 'a<b>c', '<button>', '  &lt;b&gt; literal  ' ] as $text ) {
			$doc = self::fixture();
			$doc->surfaces[0]->layers[0]->text = $text;
			$doc->surfaces[0]->layers[0]->richText = [ (object)[ 'text' => $text ] ];
			$this->assertEquals( $doc, json_decode( $schema->canonicalize( json_encode( $doc ) ) ) );
		}
	}

	public function testUnsafeLiteralTextIsRefusedWithoutRewriting(): void {
		$schema = new DocumentSchema();
		foreach ( [ '<script>alert(1)</script>', '&lt;script&gt;bad&lt;/script&gt;',
			'&amp;lt;script&amp;gt;bad&amp;lt;/script&amp;gt;', '<img src=x onerror=alert(1)>',
			'javascript:alert(1)', 'javajavascript:script:alert(1)', 'file:/private',
			"hidden\u{202E}text", '@private-file' ] as $text ) {
			$doc = self::fixture();
			$doc->surfaces[0]->layers[0]->text = $text;
			try {
				$schema->canonicalize( json_encode( $doc ) );
				$this->fail( 'Unsafe literal text must be refused: ' . $text );
			} catch ( \InvalidArgumentException $e ) {
				$this->assertSame( 'invalid-or-lossy-layer-data', $e->getMessage() );
			}
		}
	}

	public function testUnsafeRichTextIsRefusedWithoutRewriting(): void {
		$doc = self::fixture();
		$doc->surfaces[0]->layers[0]->richText = [ (object)[ 'text' => '<script>bad</script>' ] ];
		$this->expectExceptionMessage( 'invalid-or-lossy-layer-data' );
		( new DocumentSchema() )->canonicalize( json_encode( $doc ) );
	}

	/**
	 * @dataProvider provideInvalidDocuments
	 * @param string $json
	 */
	public function testRejectsInvalidDocuments( string $json ): void {
		$this->expectException( \InvalidArgumentException::class );
		( new DocumentSchema() )->canonicalize( $json );
	}

	/** @return array */
	public static function provideInvalidDocuments(): array {
		$cases = [];
		foreach ( [ 'null', 'false', '1', '"text"', '[]', '{}', '{',
			'{"schemaVersion":1,"surfaces":{}}', '{"schemaVersion":1,"surfaces":null}',
			'{"schemaVersion":1,"surfaces":[],"schemaVersion":1}',
			'{"schemaVersion":1,"surfaces":[],"\\u0073urfaces":[]}' ] as $i => $json ) {
			$cases['container-' . $i] = [ $json ];
		}
		$mutations = [
			'unknown-version' => static function ( $d ) {
				$d->schemaVersion = 2;
			},
			'string-version' => static function ( $d ) {
				$d->schemaVersion = '1';
			},
			'float-version' => static function ( $d ) {
				$d->schemaVersion = 1.5;
			},
			'owner-injection' => static function ( $d ) {
				$d->owner = 1;
			},
			'unknown-surface-field' => static function ( $d ) {
				$d->surfaces[0]->unknown = true;
			},
			'array-surface' => static function ( $d ) {
				$d->surfaces[0] = [];
			},
			'duplicate-surface' => static function ( $d ) {
				$d->surfaces[] = $d->surfaces[0];
			},
			'unknown-kind' => static function ( $d ) {
				$d->surfaces[0]->kind = 'video';
			},
			'bad-id' => static function ( $d ) {
				$d->surfaces[0]->id = '../x';
			},
			'numeric-id' => static function ( $d ) {
				$d->surfaces[0]->id = 1;
			},
			'control-label' => static function ( $d ) {
				$d->surfaces[0]->label = "a\nb";
			},
			'long-label' => static function ( $d ) {
				$d->surfaces[0]->label = str_repeat( 'x', 513 );
			},
			'missing-canvas-field' => static function ( $d ) {
				unset( $d->surfaces[0]->canvas->width );
			},
			'string-width' => static function ( $d ) {
				$d->surfaces[0]->canvas->width = '800';
			},
			'zero-height' => static function ( $d ) {
				$d->surfaces[0]->canvas->height = 0;
			},
			'oversize-width' => static function ( $d ) {
				$d->surfaces[0]->canvas->width = 4097;
			},
			'string-visible' => static function ( $d ) {
				$d->surfaces[0]->canvas->backgroundVisible = 'false';
			},
			'bad-opacity' => static function ( $d ) {
				$d->surfaces[0]->canvas->backgroundOpacity = 2;
			},
			'string-opacity' => static function ( $d ) {
				$d->surfaces[0]->canvas->backgroundOpacity = '0';
			},
			'css-url' => static function ( $d ) {
				$d->surfaces[0]->canvas->backgroundColor = 'url(https://example.com)';
			},
			'slide-source' => static function ( $d ) {
				$d->surfaces[0]->source = null;
			},
			'image-without-source' => static function ( $d ) {
				unset( $d->surfaces[1]->source );
			},
			'live-source' => static function ( $d ) {
				unset( $d->surfaces[1]->source->timestamp );
			},
			'foreign-source' => static function ( $d ) {
				$d->surfaces[1]->source->repository = 'commons';
			},
			'url-source' => static function ( $d ) {
				$d->surfaces[1]->source->fileTitle = 'https://example.com/a.png';
			},
			'bad-date' => static function ( $d ) {
				$d->surfaces[1]->source->timestamp = '20260230120000';
			},
			'bad-hash' => static function ( $d ) {
				$d->surfaces[1]->source->sha1 = 'abc';
			},
			'image-page-two' => static function ( $d ) {
				$d->surfaces[1]->source->page = 2;
			},
			'pdf-page-zero' => static function ( $d ) {
				$d->surfaces[2]->source->page = 0;
			},
			'layer-map' => static function ( $d ) {
				$d->surfaces[0]->layers = (object)[];
			},
			'layer-scalar' => static function ( $d ) {
				$d->surfaces[0]->layers[0] = null;
			},
			'duplicate-layer' => static function ( $d ) {
				$d->surfaces[0]->layers[] = $d->surfaces[0]->layers[0];
			},
			'unknown-layer-field' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->onload = 'evil';
			},
			'coerced-geometry' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->x = '40';
			},
			'unsafe-text' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->text = '<script>evil</script>';
			},
			'unknown-layer-type' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->type = 'unknown';
			},
			'missing-layer-id' => static function ( $d ) {
				unset( $d->surfaces[0]->layers[0]->id );
			},
			'dangling-reading-order' => static function ( $d ) {
				$d->surfaces[0]->readingOrder = [ 'missing' ];
			},
			'duplicate-reading-order' => static function ( $d ) {
				$d->surfaces[0]->readingOrder = [ 'title', 'title' ];
			},
			'dangling-parent' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->parentGroup = 'missing';
			},
			'non-group-children' => static function ( $d ) {
				$d->surfaces[0]->layers[0]->children = [ 'title' ];
			}
		];
		foreach ( $mutations as $name => $mutate ) {
			$doc = self::fixture();
			$mutate( $doc );
			$cases[$name] = [ json_encode( $doc ) ];
		}
		$cases['bytes'] = [ str_repeat( ' ', DocumentSchema::MAX_BYTES + 1 ) ];
		$cases['depth'] = [ str_repeat( '[', 65 ) . '0' . str_repeat( ']', 65 ) ];
		return $cases;
	}

	public function testGroupsAreAcyclicAndReciprocal(): void {
		$doc = self::fixture();
		$doc->surfaces[0]->layers[] = (object)[ 'id' => 'group', 'type' => 'group', 'children' => [ 'title' ] ];
		$doc->surfaces[0]->layers[0]->parentGroup = 'group';
		$schema = new DocumentSchema();
		$this->assertNotEmpty( $schema->canonicalize( json_encode( $doc ) ) );
		$doc->surfaces[0]->layers = [
			(object)[ 'id' => 'a', 'type' => 'group', 'parentGroup' => 'b', 'children' => [ 'b' ] ],
			(object)[ 'id' => 'b', 'type' => 'group', 'parentGroup' => 'a', 'children' => [ 'a' ] ]
		];
		$doc->surfaces[0]->readingOrder = [];
		$this->expectException( \InvalidArgumentException::class );
		$this->expectExceptionMessage( 'cyclic-group' );
		$schema->canonicalize( json_encode( $doc ) );
	}

	public function testCodecPreservesStringsAndNestedDistinctKeys(): void {
		$json = '{"a":{"a":"quote \\" , braces {} []"},"b":[{"a":1},{"a":2}]}';
		json_decode( $json, false, 64, JSON_THROW_ON_ERROR );
		JsonSnapshotCodec::rejectDuplicateKeys( $json );
		$this->assertSame( '{"a":[],"b":{}}', JsonSnapshotCodec::encode( (object)[ 'b' => (object)[], 'a' => [] ] ) );
	}

	/**
	 * @dataProvider provideCountLimits
	 * @param int $surfaces
	 * @param int $layers
	 * @param bool $valid
	 */
	public function testCountLimits( int $surfaces, int $layers, bool $valid ): void {
		$surface = self::fixture()->surfaces[0];
		$surface->layers = [];
		$surface->readingOrder = [];
		for ( $i = 0; $i < $layers; $i++ ) {
			$surface->layers[] = (object)[ 'id' => 'l' . $i, 'type' => 'text', 'text' => 'Example' ];
		}
		$doc = (object)[ 'schemaVersion' => 1, 'surfaces' => [] ];
		for ( $i = 0; $i < $surfaces; $i++ ) {
			$copy = clone $surface;
			$copy->id = 's' . $i;
			$doc->surfaces[] = $copy;
		}
		if ( !$valid ) {
			$this->expectException( \InvalidArgumentException::class );
		}
		$this->assertNotEmpty( ( new DocumentSchema() )->canonicalize( json_encode( $doc ) ) );
	}

	/** @return array */
	public static function provideCountLimits(): array {
		return [
			'surfaces-at-limit' => [ 100, 0, true ],
			'surfaces-over-limit' => [ 101, 0, false ],
			'layers-at-limit' => [ 1, 100, true ],
			'layers-over-limit' => [ 1, 101, false ],
			'total-at-limit' => [ 10, 100, true ],
			'total-over-limit' => [ 11, 100, false ]
		];
	}

	public function testNestedEscapedDuplicateKeyIsRejected(): void {
		$this->expectException( \InvalidArgumentException::class );
		$this->expectExceptionMessage( 'duplicate-json-key' );
		JsonSnapshotCodec::rejectDuplicateKeys( '{"items":[{"name":1,"\\u006eame":2}]}' );
	}

	public function testOverflowingLayerNumberIsAValidationError(): void {
		$json = str_replace( '"x":40', '"x":1e999', json_encode( self::fixture() ) );
		$this->expectException( \InvalidArgumentException::class );
		$this->expectExceptionMessage( 'invalid-layer-json-number' );
		( new DocumentSchema() )->canonicalize( $json );
	}

	/**
	 * Server half of tests/jest/EditorCreatedLayers.test.js and PropertiesPanelValues.test.js, which
	 * produce these fixtures with the real drawing tools and properties panel.
	 * @dataProvider provideEditorFixtures
	 */
	public function testEditorCreatedLayersPublishUnchanged( string $fixture ): void {
		$json = file_get_contents( __DIR__ . '/../../../fixtures/revisions/' . $fixture );
		$this->assertEquals( json_decode( $json ), json_decode( ( new DocumentSchema() )->canonicalize( $json ) ) );
	}

	public static function provideEditorFixtures(): array {
		return [
			'drawing tools' => [ 'editor-created-document-v1.json' ],
			'properties panel' => [ 'properties-panel-document-v1.json' ],
		];
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Revision\LossyLayerException
	 * @dataProvider provideRefusedLayers
	 */
	public function testRefusalNamesTheLayerAndProperty( array $layer, ?string $name, ?string $property ): void {
		$doc = self::fixture();
		$doc->surfaces[0]->layers[] = (object)$layer;
		try {
			( new DocumentSchema() )->canonicalize( json_encode( $doc ) );
			$this->fail( 'Expected the layer to be refused' );
		} catch ( LossyLayerException $e ) {
			$this->assertSame( 'invalid-or-lossy-layer-data', $e->getMessage() );
			$this->assertSame( [ $name, $property ], [ $e->getLayer(), $e->getProperty() ] );
		}
	}

	public function testFreeformAndFieldPhrasesRoundTripWithoutLoss(): void {
		$schema = new DocumentSchema( new LayerLinkValidator( 'https?:\/\/',
			static fn ( string $text ) => LayerLinkValidator::fallbackTitleCheck( $text ) ) );
		$doc = self::fixture();
		$shape = [ 'type' => 'path', 'id' => 'crossed', 'freeform' => true,
			'hoverText' => str_repeat( '😀', 500 ), 'hoverOnly' => true, 'cornerRadius' => 4,
			'points' => [ [ 'x' => 0, 'y' => 0 ], [ 'x' => 12, 'y' => 12 ],
				[ 'x' => 0, 'y' => 12 ], [ 'x' => 12, 'y' => 0 ] ] ];
		$box = [ 'type' => 'textbox', 'id' => 'label', 'x' => 10, 'y' => 42, 'width' => 50, 'height' => 22,
			'text' => "Use \u{FFFC}", 'link' => 'Instructions',
			'richText' => [ [ 'text' => 'Use ' ], [ 'text' => "\u{FFFC}", 'fieldRef' => 'v1:' . str_repeat( 'a', 64 ),
				'style' => [ 'link' => 'https://example.org/guide', 'fontWeight' => 'bold' ] ] ] ];
		$doc->surfaces[0]->layers[] = $shape;
		$doc->surfaces[0]->layers[] = $box;
		$canonical = $schema->canonicalize( json_encode( $doc ) );
		$layers = json_decode( $canonical, true )['surfaces'][0]['layers'];
		$this->assertEquals( [ $shape, $box ], array_slice( $layers, -2 ) );
		$this->assertSame( $canonical, $schema->canonicalize( $canonical ) );
	}

	public function testHoverAppearanceAndLinkedNotesRoundTrip(): void {
		$schema = new DocumentSchema( new LayerLinkValidator( 'https?:\/\/',
			static fn ( string $text ) => LayerLinkValidator::fallbackTitleCheck( $text ) ) );
		$doc = self::fixture();
		$doc->surfaces[0]->layers[0]->link = 'Help';
		$doc->surfaces[0]->layers[0]->hoverText = 'Open help';
		$doc->surfaces[0]->layers[] = [ 'type' => 'customShape', 'id' => 'symbol', 'shapeId' => 'valve',
			'x' => 0, 'y' => 0, 'width' => 120, 'height' => 90, 'link' => 'Valve', 'hoverText' => 'Pressure',
			'opacity' => 0.3, 'revealOnHover' => true, 'hoverOpacity' => 0.85 ];
		$doc->surfaces[0]->layers[] = [ 'type' => 'rectangle', 'id' => 'closed', 'x' => 0, 'y' => 0,
			'width' => 40, 'height' => 50, 'hoverText' => 'Inspect',
			'hoverFillOpacity' => 0, 'hoverStrokeOpacity' => 1 ];
		$doc->surfaces[0]->layers[] = [ 'type' => 'line', 'id' => 'open', 'x1' => 0, 'y1' => 1,
			'x2' => 58, 'y2' => 67, 'link' => 'Pipe', 'hoverText' => 'Supply', 'hoverStrokeOpacity' => 0.42 ];
		$canonical = $schema->canonicalize( json_encode( $doc ) );
		$this->assertEquals( json_decode( json_encode( $doc ) ), json_decode( $canonical ) );
		$this->assertSame( $canonical, $schema->canonicalize( $canonical ) );
	}

	public function testWholeLayerHoverOpacityRoundTrips(): void {
		$schema = new DocumentSchema( new LayerLinkValidator( 'https?:\/\/',
			static fn ( string $text ) => LayerLinkValidator::fallbackTitleCheck( $text ) ) );
		$doc = self::fixture();
		$line = [ 'x1' => 0, 'y1' => 1, 'x2' => 58, 'y2' => 67 ];
		$text = [ 'x' => 4, 'y' => 6, 'text' => 'Valve', 'width' => 90, 'height' => 30 ];
		foreach ( [
			'text' => $text, 'textbox' => $text, 'callout' => $text,
			'arrow' => $line + [ 'hoverFillOpacity' => 0, 'hoverStrokeOpacity' => 1 ],
			'marker' => [ 'x' => 8, 'y' => 9 ], 'dimension' => $line,
			'angleDimension' => [ 'cx' => 20, 'cy' => 25, 'ax' => 10, 'ay' => 15, 'bx' => 12, 'by' => 30 ]
		] as $type => $geometry ) {
			$doc->surfaces[0]->layers[] = $geometry + [ 'id' => 'linked-' . $type, 'type' => $type,
				'link' => 'Guide', 'opacity' => 0.4, 'hoverOpacity' => 0.9 ];
		}
		$result = $schema->canonicalize( json_encode( $doc ) );
		$this->assertEquals( json_decode( json_encode( $doc ) ), json_decode( $result ) );
	}

	/** @dataProvider provideInvalidShapeOptions */
	public function testInvalidShapeOptionsAreRefused( array $layer ): void {
		$schema = new DocumentSchema( new LayerLinkValidator( 'https?:\/\/',
			static fn ( string $text ) => LayerLinkValidator::fallbackTitleCheck( $text ) ) );
		$doc = self::fixture();
		$doc->surfaces[0]->layers[] = $layer;
		$this->expectException( LossyLayerException::class );
		$schema->canonicalize( json_encode( $doc ) );
	}

	public static function provideInvalidShapeOptions(): array {
		$arrow = [ 'type' => 'arrow', 'id' => 'tip', 'x1' => 0, 'x2' => 50, 'y1' => 3, 'y2' => 72 ];
		$box = [ 'type' => 'rectangle', 'id' => 'shape', 'x' => 4, 'y' => 3, 'width' => 24, 'height' => 50 ];
		$path = [ 'type' => 'path', 'id' => 'shape',
			'points' => [ [ 'x' => 0, 'y' => 0 ], [ 'x' => 3, 'y' => 3 ], [ 'x' => 8, 'y' => 8 ] ] ];
		return [
			'arrow without link' => [ $arrow + [ 'hoverOpacity' => 0.5 ] ],
			'arrow out of range' => [ $arrow + [ 'link' => 'Guide', 'hoverOpacity' => 1.01 ] ],
			'arrow reveal' => [ $arrow + [ 'link' => 'Guide', 'revealOnHover' => true ] ],
			'arrow highlight' => [ $arrow + [ 'link' => 'Guide', 'hoverOnly' => true ] ],
			'line fill' => [ [ 'type' => 'line', 'link' => 'Guide', 'hoverFillOpacity' => 1 ] + $arrow ],
			'no target for paint' => [ $box + [ 'hoverFillOpacity' => 0.4 ] ],
			'out of range' => [ $box + [ 'hoverText' => 'Valve', 'hoverFillOpacity' => 1.01 ] ],
			'negative' => [ $box + [ 'hoverText' => 'Valve', 'hoverStrokeOpacity' => -0.1 ] ],
			'null opacity' => [ $box + [ 'hoverText' => 'Valve', 'hoverFillOpacity' => null ] ],
			'string opacity' => [ $box + [ 'hoverText' => 'Valve', 'hoverStrokeOpacity' => '0.5' ] ],
			'wrong shape' => [ $box + [ 'hoverText' => 'Valve', 'hoverOpacity' => 0.5 ] ],
			'reveal shape' => [ $box + [ 'hoverText' => 'Valve', 'revealOnHover' => true ] ],
			'open path' => [ $path + [ 'hoverText' => 'Open' ] ],
			'collinear' => [ $path + [ 'freeform' => true ] ],
			'overlong' => [ $box + [ 'hoverText' => str_repeat( 'A', 501 ) ] ],
			'no target' => [ $box + [ 'hoverOnly' => true ] ],
			'empty' => [ $box + [ 'hoverOnly' => true, 'hoverText' => '  ' ] ],
			'unsupported' => [ $box + [ 'freeform' => true ] ],
			'phrase outside textbox' => [ $box + [ 'text' => 'Go', 'richText' => [
				[ 'text' => 'Go', 'style' => [ 'link' => 'Station' ] ]
			] ] ],
		];
	}

	public function testDocumentWithGoodLinksCanonicalizesUnchanged(): void {
		$schema = new DocumentSchema( new LayerLinkValidator( 'https?:\/\/|ftp:\/\/|mailto:|\/\/',
			static fn ( string $text ) => LayerLinkValidator::fallbackTitleCheck( $text ) ) );
		$doc = self::fixture();
		$goodInternal = 'Operations/Intake#Procedure';
		$goodExternal = 'https://example.org/a?b=c#d';
		$doc->surfaces[0]->layers[] = (object)[
			'id' => 'internal-link-box',
			'type' => 'rectangle',
			'x' => 10,
			'y' => 10,
			'width' => 100,
			'height' => 50,
			'link' => $goodInternal
		];
		$doc->surfaces[0]->layers[] = (object)[
			'id' => 'external-link-box',
			'type' => 'rectangle',
			'x' => 20,
			'y' => 20,
			'width' => 100,
			'height' => 50,
			'link' => $goodExternal
		];
		$canonical = $schema->canonicalize( json_encode( $doc ) );
		$decoded = json_decode( $canonical, true );
		$layers = $decoded['surfaces'][0]['layers'];
		$lastTwo = array_slice( $layers, -2 );
		$this->assertSame( $goodInternal, $lastTwo[0]['link'] );
		$this->assertSame( $goodExternal, $lastTwo[1]['link'] );
	}

	public static function provideRefusedLayers(): array {
		$box = [ 'id' => 'box', 'type' => 'rectangle', 'x' => 1, 'y' => 1, 'width' => 5, 'height' => 5 ];
		return [
			'dropped property, named layer' => [ $box + [ 'name' => 'Box', 'retired' => 1 ], 'Box', 'retired' ],
			'rewritten value, unnamed layer' => [ $box + [ 'fill' => 'rgba(0,0,0,0.5)' ], 'box', 'fill' ],
			'refused layer' => [ [ 'id' => 'caption', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => '' ],
				'caption', null ],
			'invalid phrase link' => [ [ 'id' => 'words', 'type' => 'textbox', 'text' => 'Go', 'richText' => [
				[ 'text' => 'Go', 'style' => [ 'link' => '' ] ]
			] ], 'words', 'link' ],
			'refused layer with invalid link' => [ $box + [ 'name' => 'BadLinkBox', 'link' => 'javascript:alert(1)' ],
				'BadLinkBox', 'link' ],
			'refused layer with control chars in link' => [ $box + [ 'name' => 'CtrlBox', 'link' => "a\x00b" ],
				'CtrlBox', 'link' ],
		];
	}
}
