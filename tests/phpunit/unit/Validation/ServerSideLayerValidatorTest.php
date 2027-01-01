<?php

namespace MediaWiki\Extension\Layers\Tests\Unit\Validation;

use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;
use MediaWiki\Extension\Layers\Validation\ValidationResult;

/**
 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator
 */
class ServerSideLayerValidatorTest extends \MediaWikiUnitTestCase {

	private function createValidator(): ServerSideLayerValidator {
		return new ServerSideLayerValidator();
	}

	public function testArrowTailRepresentations(): void {
		$v = $this->createValidator();
		$a = [ 'id' => 'arrow', 'type' => 'arrow', 'x1' => 1, 'y1' => 1, 'x2' => 99, 'y2' => 99 ];
		foreach ( [ 0, 0.1, 37.5, 100, 499.9, 500, 500.1, 999.9, 1000 ] as $value ) {
			$r = $v->validateLayer( $a + [ 'tailWidthPercent' => $value ] );
			$this->assertTrue( $r->isValid() );
			$this->assertSame( (float)$value, $r->getData()['tailWidthPercent'] );
		}
		foreach ( [ 100, 100 + 100 / 3, 600, 10100 ] as $value ) {
			$r = $v->validateLayer( $a + [ 'inheritedTailPercent' => $value ] );
			$this->assertTrue( $r->isValid() );
			$this->assertSame( (float)$value, $r->getData()['inheritedTailPercent'] );
		}
		$this->assertSame( 7.5, $v->validateLayer( $a + [ 'tailWidth' => 7.5 ] )->getData()['tailWidth'] );
		foreach ( [ -1, 0.01, 1000.1, '40%', true, null, INF, NAN ] as $bad ) {
			$this->assertFalse( $v->validateLayer( $a + [ 'tailWidthPercent' => $bad ] )->isValid() );
		}
		foreach ( [
			[ 'inheritedTailPercent' => 99 ],
			[ 'inheritedTailPercent' => 10101 ],
			[ 'tailWidthPercent' => 50, 'tailWidth' => 0 ],
			[ 'tailWidthPercent' => 0, 'inheritedTailPercent' => 600 ],
			[ 'tailWidth' => 0, 'inheritedTailPercent' => 600 ]
		] as $bad ) {
			$this->assertFalse( $v->validateLayer( $a + $bad )->isValid() );
		}
		$rectangle = $this->getValidRectangleLayer() + [ 'tailWidthPercent' => 0 ];
		$this->assertFalse( $v->validateLayer( $rectangle )->isValid() );
	}

	private function getValidTextLayer(): array {
		return [
			'id' => 'layer_1',
			'type' => 'text',
			'x' => 100,
			'y' => 50,
			'text' => 'Hello World',
			'fontSize' => 16,
			'color' => '#000000'
		];
	}

	private function getValidRectangleLayer(): array {
		return [
			'id' => 'layer_2',
			'type' => 'rectangle',
			'x' => 0,
			'y' => 0,
			'width' => 200,
			'height' => 100,
			'stroke' => '#ff0000',
			'fill' => '#00ff00'
		];
	}

	public function testInvalidTextCannotBeDroppedFromTextBearingLayers(): void {
		$validator = $this->createValidator();
		foreach ( [ 'textbox', 'callout' ] as $type ) {
			$layer = [ 'id' => 'one', 'type' => $type, 'x' => 0, 'y' => 0,
				'width' => 100, 'height' => 100, 'text' => '<script>bad</script>' ];
			$this->assertFalse( $validator->validateLayer( $layer )->isValid(), $type );
		}
	}

	public function testOrdinaryInternationalLiteralTextIsPreserved(): void {
		$validator = $this->createValidator();
		foreach ( [ 'condition=true', "👩‍💻", str_repeat( '中', 400 ) ] as $text ) {
			$layer = $this->getValidTextLayer();
			$layer['text'] = $text;
			$result = $validator->validateLayer( $layer );
			$this->assertTrue( $result->isValid(), $text );
			$this->assertSame( $text, $result->getData()['text'] );
		}
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayers
	 */
	public function testValidateLayersSuccess() {
		$validator = $this->createValidator();

		$layers = [
			$this->getValidTextLayer(),
			$this->getValidRectangleLayer()
		];

		$result = $validator->validateLayers( $layers );

		$this->assertInstanceOf( ValidationResult::class, $result );
		$this->assertTrue( $result->isValid() );
		$this->assertCount( 2, $result->getData() );
		$this->assertFalse( $result->hasErrors() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayers
	 */
	public function testValidateLayersEmpty() {
		$validator = $this->createValidator();

		$result = $validator->validateLayers( [] );

		$this->assertTrue( $result->isValid() );
		$this->assertSame( [], $result->getData() );
		$this->assertTrue( $result->hasWarnings() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayers
	 */
	public function testValidateLayersTooMany() {
		$validator = $this->createValidator();

		// Create more layers than the limit
		$layers = array_fill( 0, 101, $this->getValidTextLayer() );

		$result = $validator->validateLayers( $layers );

		$this->assertFalse( $result->isValid() );
		$this->assertTrue( $result->hasErrors() );
		$this->assertStringContainsString( 'Too many layers', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerSuccess() {
		$validator = $this->createValidator();

		$layer = $this->getValidTextLayer();
		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$this->assertArrayHasKey( 'type', $result->getData() );
		$this->assertEquals( 'text', $result->getData()['type'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerMissingType() {
		$validator = $this->createValidator();

		$layer = [
			'x' => 100,
			'y' => 50,
			'text' => 'Hello'
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertTrue( $result->hasErrors() );
		$this->assertStringContainsString( 'Missing or invalid layer type', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerUnsupportedType() {
		$validator = $this->createValidator();

		$layer = [
			'type' => 'unsupported_type',
			'x' => 100,
			'y' => 50
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertTrue( $result->hasErrors() );
		$this->assertStringContainsString( 'Unsupported layer type', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testMarkerValueKeepsNumbersAndShortLabels() {
		$validator = $this->createValidator();
		$marker = [ 'type' => 'marker', 'id' => 'm1', 'x' => 1, 'y' => 1 ];
		$stored = static function ( $value ) use ( $validator, $marker ) {
			return $validator->validateLayer( $marker + [ 'value' => $value ] )->getData();
		};
		foreach ( [ '1A', '2.1', '7', 'B' ] as $label ) {
			$this->assertSame( $label, $stored( $label )['value'] );
		}
		$this->assertSame( 12.0, $stored( 12 )['value'] );
		foreach ( [ 0, 1000, '', str_repeat( 'x', 17 ) ] as $refused ) {
			$this->assertArrayNotHasKey( 'value', $stored( $refused ) );
		}
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerTextSpecific() {
		$validator = $this->createValidator();

		// Text layer without text should fail
		$layer = [
			'type' => 'text',
			'x' => 100,
			'y' => 50
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertStringContainsString( 'Text layer must have text content', $result->getErrors()[0] );

		// Empty text fails, while literal markup-looking characters are content.
		$this->assertFalse( $validator->validateLayer( $layer + [ 'text' => '' ] )->isValid() );
		$literal = $validator->validateLayer( $layer + [ 'text' => '<b></b>' ] );
		$this->assertTrue( $literal->isValid() );
		$this->assertSame( '<b></b>', $literal->getData()['text'] );
		$textbox = $validator->validateLayer(
			[ 'type' => 'textbox', 'x' => 1, 'y' => 1, 'width' => 9, 'height' => 9, 'text' => '' ]
		);
		$this->assertTrue( $textbox->isValid() );
		$this->assertSame( '', $textbox->getData()['text'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerRectangleSpecific() {
		$validator = $this->createValidator();

		// Rectangle layer without dimensions should fail
		$layer = [
			'type' => 'rectangle',
			'x' => 100,
			'y' => 50
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertStringContainsString( 'rectangle layer must have width and height', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerCircleSpecific() {
		$validator = $this->createValidator();

		// Circle layer without radius should fail
		$layer = [
			'type' => 'circle',
			'x' => 100,
			'y' => 50
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertStringContainsString( 'Circle layer must have radius', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerBlendModeAlias() {
		$validator = $this->createValidator();

		$layer = [
			'type' => 'text',
			'x' => 100,
			'y' => 50,
			'text' => 'Hello',
			'blend' => 'multiply'
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$this->assertArrayHasKey( 'blendMode', $data );
		$this->assertEquals( 'multiply', $data['blendMode'] );
		$this->assertArrayNotHasKey( 'blend', $data );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::getMaxLayerCount
	 */
	public function testGetMaxLayerCount() {
		$validator = $this->createValidator();

		$maxCount = $validator->getMaxLayerCount();
		$this->assertIsInt( $maxCount );
		$this->assertGreaterThan( 0, $maxCount );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::getSupportedLayerTypes
	 */
	public function testGetSupportedLayerTypes() {
		$validator = $this->createValidator();

		$types = $validator->getSupportedLayerTypes();
		$this->assertIsArray( $types );
		$this->assertContains( 'text', $types );
		$this->assertContains( 'rectangle', $types );
		$this->assertContains( 'circle', $types );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::isLayerTypeSupported
	 */
	public function testIsLayerTypeSupported() {
		$validator = $this->createValidator();

		$this->assertTrue( $validator->isLayerTypeSupported( 'text' ) );
		$this->assertTrue( $validator->isLayerTypeSupported( 'rectangle' ) );
		$this->assertTrue( $validator->isLayerTypeSupported( 'circle' ) );
		$this->assertFalse( $validator->isLayerTypeSupported( 'unsupported' ) );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerNumericConstraints() {
		$validator = $this->createValidator();

		// Test opacity constraints
		$layer = [
			'type' => 'text',
			'text' => 'Hello',
			// Invalid opacity > 1
			'opacity' => 1.5
		];

		$result = $validator->validateLayer( $layer );
		// Should generate warning for invalid opacity
		$this->assertTrue( $result->hasWarnings() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerArrayProperties() {
		$validator = $this->createValidator();

		$layer = [
			'type' => 'polygon',
			'points' => [
				[ 'x' => 10, 'y' => 10 ],
				[ 'x' => 50, 'y' => 10 ],
				[ 'x' => 30, 'y' => 50 ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$this->assertArrayHasKey( 'points', $data );
		$this->assertCount( 3, $data['points'] );
	}

	/**
	 * Malformed points used to be silently skipped, so a polygon could lose
	 * vertices while the save still reported success.
	 *
	 * @dataProvider provideMalformedPoints
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 * @param array $points
	 */
	public function testMalformedPointsAreRejectedNotDropped( array $points ) {
		$validator = $this->createValidator();

		$result = $validator->validateLayer( [ 'type' => 'polygon', 'points' => $points ] );

		$this->assertFalse( $result->isValid() );
	}

	public static function provideMalformedPoints(): array {
		return [
			'missing y' => [ [ [ 'x' => 1, 'y' => 1 ], [ 'x' => 2 ] ] ],
			'non numeric' => [ [ [ 'x' => 1, 'y' => 1 ], [ 'x' => 'a', 'y' => 'b' ] ] ],
			'not an object' => [ [ [ 'x' => 1, 'y' => 1 ], 'nope' ] ],
			'out of range' => [ [ [ 'x' => 1, 'y' => 1 ], [ 'x' => 1e12, 'y' => 0 ] ] ],
			'negative out of range' => [ [ [ 'x' => -1e12, 'y' => 0 ] ] ],
		];
	}

	/**
	 * A gradient with malformed stops used to be silently degraded to whatever
	 * stops happened to parse, and the API still returned success.
	 *
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testMalformedGradientStopIsRejectedNotDropped() {
		$validator = $this->createValidator();

		$result = $validator->validateLayer( [
			'type' => 'rectangle',
			'width' => 10,
			'height' => 10,
			'gradient' => [
				'type' => 'linear',
				'colors' => [
					[ 'offset' => 0, 'color' => '#ff0000' ],
					[ 'offset' => 0.5 ],
					[ 'offset' => 1, 'color' => '#0000ff' ],
				],
			],
		] );

		$this->assertFalse( $result->isValid() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testWellFormedGradientStillValidates() {
		$validator = $this->createValidator();

		$result = $validator->validateLayer( [
			'type' => 'rectangle',
			'width' => 10,
			'height' => 10,
			'gradient' => [
				'type' => 'linear',
				'colors' => [
					[ 'offset' => 0, 'color' => '#ff0000' ],
					[ 'offset' => 1, 'color' => '#0000ff' ],
				],
			],
		] );

		$this->assertTrue( $result->isValid() );
		$this->assertCount( 2, $result->getData()['gradient']['colors'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testOnlyExplicitNullDisablesGradientWithoutLosingItsMarker(): void {
		$validator = $this->createValidator();
		$layer = [ 'type' => 'rectangle', 'width' => 10, 'height' => 10,
			'fill' => '#ff0000', 'gradient' => null ];
		$result = $validator->validateLayer( $layer );
		$this->assertTrue( $result->isValid() );
		$this->assertArrayHasKey( 'gradient', $result->getData() );
		$this->assertNull( $result->getData()['gradient'] );
		$this->assertSame( '#ff0000', $result->getData()['fill'] );
		foreach ( [ false, 0, '', [], [ 'type' => 'linear', 'colors' => [] ] ] as $invalid ) {
			$layer['gradient'] = $invalid;
			$this->assertFalse( $validator->validateLayer( $layer )->isValid() );
		}
	}

	/**
	 * A run without text used to vanish, deleting a span of the user's text
	 * without any error.
	 *
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testRichTextRunWithoutTextIsRejectedNotDropped() {
		$validator = $this->createValidator();

		$result = $validator->validateLayer( [
			'type' => 'textbox',
			'width' => 100,
			'height' => 50,
			'richText' => [
				[ 'text' => 'kept' ],
				[ 'style' => [ 'fontWeight' => 'bold' ] ],
			],
		] );

		$this->assertFalse( $result->isValid() );
	}

	/**
	 * Image intrinsic dimensions used to fall under the generic +/-100000
	 * numeric range, so a negative "original size" was accepted.
	 *
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testNegativeOriginalImageDimensionsAreRejected() {
		$validator = $this->createValidator();

		$result = $validator->validateLayer( [
			'type' => 'rectangle',
			'width' => 10,
			'height' => 10,
			'originalWidth' => -500,
			'originalHeight' => -500,
		] );

		$this->assertFalse( $result->isValid() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerPolygonParametricDefinition() {
		$validator = $this->createValidator();

		$layer = [
			'type' => 'polygon',
			'x' => 100,
			'y' => 120,
			'radius' => 45,
			'sides' => 6,
			'stroke' => '#000000'
		];

		$result = $validator->validateLayer( $layer );
		$this->assertTrue( $result->isValid(), 'Polygon defined via radius/sides should validate' );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerPolygonMissingGeometry() {
		$validator = $this->createValidator();

		$layer = [ 'type' => 'polygon' ];
		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertStringContainsString( 'Polygon layer must', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerEllipseWithRadii() {
		$validator = $this->createValidator();

		// Ellipse defined with radiusX/radiusY (client-side format)
		$layer = [
			'type' => 'ellipse',
			'x' => 100,
			'y' => 100,
			'radiusX' => 50,
			'radiusY' => 30,
			'stroke' => '#ff0000',
			'fill' => '#00ff00'
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'Ellipse with radiusX/radiusY should validate' );
		$data = $result->getData();
		$this->assertEquals( 'ellipse', $data['type'] );
		$this->assertEquals( 50, $data['radiusX'] );
		$this->assertEquals( 30, $data['radiusY'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerEllipseWithWidthHeight() {
		$validator = $this->createValidator();

		// Ellipse defined with width/height (legacy format)
		$layer = [
			'type' => 'ellipse',
			'x' => 100,
			'y' => 100,
			'width' => 100,
			'height' => 60,
			'stroke' => '#ff0000'
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'Ellipse with width/height should validate' );
		$data = $result->getData();
		$this->assertEquals( 'ellipse', $data['type'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerEllipseMissingDimensions() {
		$validator = $this->createValidator();

		// Ellipse without any dimensions should fail
		$layer = [
			'type' => 'ellipse',
			'x' => 100,
			'y' => 100
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertStringContainsString( 'ellipse layer must have', $result->getErrors()[0] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerGroupType() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'group_1',
			'type' => 'group',
			'name' => 'My Group',
			'children' => [ 'layer_1', 'layer_2' ],
			'expanded' => true
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'Group layer should validate successfully' );
		$data = $result->getData();
		$this->assertEquals( 'group', $data['type'] );
		$this->assertEquals( 'My Group', $data['name'] );
		$this->assertEquals( [ 'layer_1', 'layer_2' ], $data['children'] );
		$this->assertTrue( $data['expanded'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerGroupWithParentGroup() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'nested_group',
			'type' => 'group',
			'name' => 'Nested Group',
			'children' => [ 'layer_3' ],
			'parentGroup' => 'group_1',
			'expanded' => false
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'Nested group with parentGroup should validate' );
		$data = $result->getData();
		$this->assertEquals( 'group_1', $data['parentGroup'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateLayerGroupEmptyChildren() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'empty_group',
			'type' => 'group',
			'name' => 'Empty Group',
			'children' => []
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'Group with empty children array should validate' );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::isLayerTypeSupported
	 */
	public function testGroupTypeIsSupported() {
		$validator = $this->createValidator();

		$this->assertTrue( $validator->isLayerTypeSupported( 'group' ) );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::getSupportedLayerTypes
	 */
	public function testGetSupportedLayerTypesIncludesGroup() {
		$validator = $this->createValidator();

		$types = $validator->getSupportedLayerTypes();
		$this->assertContains( 'group', $types );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateCustomShapeWithSvg() {
		$validator = $this->createValidator();

		// This mimics what the JavaScript client sends for a shape library SVG symbol
		$layer = [
			'id' => 'layer_1',
			'type' => 'customShape',
			'shapeId' => 'iso7010-w/iso_7010_w001',
			'viewBox' => [ 0, 0, 600, 524 ],
			'x' => 100,
			'y' => 100,
			'width' => 200,
			'height' => 175,
			'name' => 'W001',
			'svg' => '<svg viewBox="0 0 600 524" xmlns="http://www.w3.org/2000/svg">' .
				'<path d="m300 16 284 492h-568z" fill="#F9A800" stroke-linejoin="round" ' .
				'stroke="#000" stroke-width="32"/>' .
				'<path d="m337 192a37 37 0 0 0-74 0l11 143a26 26 0 0 0 52 0m12 85a38 38 0 1 1 0-1"/>' .
				'</svg>',
			'stroke' => '#000000',
			'fill' => 'none'
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'customShape with SVG should validate: ' .
			implode( '; ', $result->getErrors() ) );
		$data = $result->getData();
		$this->assertEquals( 'customShape', $data['type'] );
		$this->assertEquals( 'iso7010-w/iso_7010_w001', $data['shapeId'] );
		$this->assertEquals( [ 0, 0, 600, 524 ], $data['viewBox'] );
		$this->assertStringContainsString( '<svg', $data['svg'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateCustomShapeWithIsMultiPath() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_2',
			'type' => 'customShape',
			'shapeId' => 'safety/warning',
			'viewBox' => [ 0, 0, 100, 100 ],
			'x' => 50,
			'y' => 50,
			'width' => 100,
			'height' => 100,
			'name' => 'Warning Sign',
			'paths' => [
				[ 'path' => 'M0,0 L50,100 L100,0 Z', 'fill' => '#ff0000' ],
				[ 'path' => 'M25,25 L50,75 L75,25 Z', 'fill' => '#ffffff' ]
			],
			'isMultiPath' => true
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'customShape with paths and isMultiPath should validate: ' .
			implode( '; ', $result->getErrors() ) );
		$data = $result->getData();
		$this->assertTrue( $data['isMultiPath'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateCustomShapeWithStrokeOnly() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_3',
			'type' => 'customShape',
			'shapeId' => 'icons/arrow',
			'viewBox' => [ 0, 0, 24, 24 ],
			'x' => 10,
			'y' => 10,
			'width' => 48,
			'height' => 48,
			'name' => 'Arrow Icon',
			'path' => 'M12,4 L20,12 L12,20 M4,12 L20,12',
			'stroke' => '#000000',
			'fill' => 'transparent',
			'strokeOnly' => true
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'customShape with strokeOnly should validate: ' .
			implode( '; ', $result->getErrors() ) );
		$data = $result->getData();
		$this->assertTrue( $data['strokeOnly'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::getSupportedLayerTypes
	 */
	public function testGetSupportedLayerTypesIncludesCustomShape() {
		$validator = $this->createValidator();

		$types = $validator->getSupportedLayerTypes();
		$this->assertContains( 'customShape', $types );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateTextboxWithRichText() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich1',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'text' => 'Hello',
			'richText' => [
				[ 'text' => 'Hello ', 'style' => [ 'fontWeight' => 'bold' ] ],
				[ 'text' => 'World', 'style' => [ 'fontStyle' => 'italic' ] ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid(), 'textbox with richText should validate: ' .
			implode( '; ', $result->getErrors() ) );
		$data = $result->getData();
		$this->assertArrayHasKey( 'richText', $data );
		$this->assertCount( 2, $data['richText'] );
		$this->assertSame( 'Hello ', $data['richText'][0]['text'] );
		$this->assertSame( 'bold', $data['richText'][0]['style']['fontWeight'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextWithUnderline() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich2',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => [
				[ 'text' => 'Underlined', 'style' => [ 'textDecoration' => 'underline' ] ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$this->assertSame( 'underline', $data['richText'][0]['style']['textDecoration'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextWithStrikethrough() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich3',
			'type' => 'callout',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => [
				[ 'text' => 'Crossed out', 'style' => [ 'textDecoration' => 'line-through' ] ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$this->assertSame( 'line-through', $data['richText'][0]['style']['textDecoration'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextWithHighlight() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich4',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => [
				[ 'text' => 'Highlighted', 'style' => [ 'backgroundColor' => 'rgba(255, 255, 0, 0.5)' ] ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$this->assertArrayHasKey( 'backgroundColor', $data['richText'][0]['style'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextTooManyRuns() {
		$validator = $this->createValidator();

		// Create 101 runs (exceeds limit of 100)
		$runs = [];
		for ( $i = 0; $i < 101; $i++ ) {
			$runs[] = [ 'text' => 'Run ' . $i ];
		}

		$layer = [
			'id' => 'layer_rich5',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => $runs
		];

		$result = $validator->validateLayer( $layer );

		$this->assertFalse( $result->isValid() );
		$this->assertTrue( $result->hasErrors() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextInvalidTextDecoration() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich6',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => [
				[ 'text' => 'Test', 'style' => [ 'textDecoration' => 'invalid-value' ] ]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		// Invalid textDecoration should be stripped
		$this->assertArrayNotHasKey( 'textDecoration', $data['richText'][0]['style'] ?? [] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 */
	public function testValidateRichTextPreservesMultipleStyles() {
		$validator = $this->createValidator();

		$layer = [
			'id' => 'layer_rich7',
			'type' => 'textbox',
			'x' => 10,
			'y' => 10,
			'width' => 200,
			'height' => 100,
			'richText' => [
				[
					'text' => 'Multi-styled',
					'style' => [
						'fontWeight' => 'bold',
						'fontStyle' => 'italic',
						'textDecoration' => 'underline',
						'backgroundColor' => '#ffff00',
						'color' => '#ff0000'
					]
				]
			]
		];

		$result = $validator->validateLayer( $layer );

		$this->assertTrue( $result->isValid() );
		$data = $result->getData();
		$style = $data['richText'][0]['style'];
		$this->assertSame( 'bold', $style['fontWeight'] );
		$this->assertSame( 'italic', $style['fontStyle'] );
		$this->assertSame( 'underline', $style['textDecoration'] );
		$this->assertArrayHasKey( 'backgroundColor', $style );
		$this->assertArrayHasKey( 'color', $style );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateSvgString
	 * Tests that entity-encoded script bypass is blocked.
	 */
	public function testValidateSvgBlocksEntityEncodedScript() {
		$validator = $this->createValidator();
		$method = new \ReflectionMethod( $validator, 'validateSvgString' );
		$method->setAccessible( true );

		// Entity-encoded <script> tag: &lt;script&gt;
		$svg = '<svg xmlns="http://www.w3.org/2000/svg">&lt;script&gt;alert(1)&lt;/script&gt;</svg>';
		$result = $method->invoke( $validator, $svg );

		$this->assertFalse( $result['valid'], 'Entity-encoded script should be blocked' );
		$this->assertStringContainsString( 'script', $result['error'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateSvgString
	 * Tests that entity-encoded javascript: URL bypass is blocked.
	 */
	public function testValidateSvgBlocksEntityEncodedJavascriptUrl() {
		$validator = $this->createValidator();
		$method = new \ReflectionMethod( $validator, 'validateSvgString' );
		$method->setAccessible( true );

		// Entity-encoded javascript: (java&#115;cript:)
		$svg = '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#115;cript:alert(1)">click</a></svg>';
		$result = $method->invoke( $validator, $svg );

		$this->assertFalse( $result['valid'], 'Entity-encoded javascript: URL should be blocked' );
		$this->assertStringContainsString( 'javascript', $result['error'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateSvgString
	 * Tests that entity-encoded event handler bypass is blocked.
	 */
	public function testValidateSvgBlocksEntityEncodedEventHandler() {
		$validator = $this->createValidator();
		$method = new \ReflectionMethod( $validator, 'validateSvgString' );
		$method->setAccessible( true );

		// Entity-encoded onload (&#111;nload)
		$svg = '<svg xmlns="http://www.w3.org/2000/svg" &#111;nload="alert(1)"></svg>';
		$result = $method->invoke( $validator, $svg );

		$this->assertFalse( $result['valid'], 'Entity-encoded event handler should be blocked' );
		$this->assertStringContainsString( 'event handler', $result['error'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateSvgString
	 * Tests that valid SVG still passes validation.
	 */
	public function testValidateSvgAcceptsValidSvg() {
		$validator = $this->createValidator();
		$method = new \ReflectionMethod( $validator, 'validateSvgString' );
		$method->setAccessible( true );

		$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>';
		$result = $method->invoke( $validator, $svg );

		$this->assertTrue( $result['valid'], 'Valid SVG should pass validation' );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateSvgString
	 * Tests that vbscript: URLs are blocked.
	 */
	public function testValidateSvgBlocksVbscriptUrl() {
		$validator = $this->createValidator();
		$method = new \ReflectionMethod( $validator, 'validateSvgString' );
		$method->setAccessible( true );

		$svg = '<svg xmlns="http://www.w3.org/2000/svg"><a href="vbscript:msgbox(1)">click</a></svg>';
		$result = $method->invoke( $validator, $svg );

		$this->assertFalse( $result['valid'], 'vbscript: URLs should be blocked' );
		$this->assertStringContainsString( 'vbscript', $result['error'] );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator::validateLayer
	 * Tests that paths array is limited to prevent DoS.
	 */
	public function testValidateCustomShapePathsLimit() {
		$validator = $this->createValidator();

		// Create a layer with exactly 100 paths (at the limit)
		$paths = [];
		for ( $i = 0; $i < 100; $i++ ) {
			$paths[] = [ 'path' => 'M0,0 L10,10 Z', 'fill' => '#ff0000' ];
		}

		$layer = [
			'id' => 'layer_limit',
			'type' => 'customShape',
			'shapeId' => 'test/many-paths',
			'viewBox' => [ 0, 0, 100, 100 ],
			'x' => 0,
			'y' => 0,
			'width' => 100,
			'height' => 100,
			'paths' => $paths,
			'isMultiPath' => true
		];

		$result = $validator->validateLayer( $layer );
		$this->assertTrue( $result->isValid(), '100 paths should be at the limit: ' .
			implode( '; ', $result->getErrors() ) );

		// Now add one more path (101 total) - should fail
		$paths[] = [ 'path' => 'M0,0 L10,10 Z', 'fill' => '#ff0000' ];
		$layer['paths'] = $paths;

		$result = $validator->validateLayer( $layer );
		$this->assertFalse( $result->isValid(), '101 paths should exceed limit' );
		$this->assertNotEmpty( $result->getErrors() );
	}

	/**
	 * A data URL's declared media type is attacker-controlled. Only the decoded
	 * bytes identify the raster and its dimensions before publication.
	 *
	 * @dataProvider provideImageSrc
	 * @covers \\MediaWiki\\Extension\\Layers\\Validation\\ServerSideLayerValidator::validateImageSrc
	 * @param string $src
	 * @param bool $expectedKept
	 */
	public function testImageSrcRequiresBoundedRasterMetadata( string $src, bool $expectedKept ) {
		$validator = $this->createValidator();

		$result = $validator->validateLayers( [ [
			'id' => 'img_1',
			'type' => 'image',
			'x' => 0,
			'y' => 0,
			'src' => $src,
		] ] );

		$data = $result->getData();
		$this->assertSame( $expectedKept, $result->isValid() );
		$this->assertSame( $expectedKept, isset( $data[0]['src'] ) );
	}

	public static function provideImageSrc(): array {
		$pad = str_repeat( 'x', 24 );
		$png = base64_encode( file_get_contents( __DIR__ . '/../../../fixtures/assets/test-image.png' ) );
		$gif = 'R0lGODlhAQABAIAAAIABLP///ywAAAAAAQABAAACAUQAIf4DDAiAADs=';
		return [
			'png' => [ 'data:image/png;base64,' . $png, true ],
			'missing png dimensions' => [
				'data:image/png;base64,' . base64_encode( "\x89PNG\r\n\x1a\n" . $pad ), false,
			],
			'missing jpeg dimensions' => [
				'data:image/jpeg;base64,' . base64_encode( "\xFF\xD8\xFF\xE0" . $pad ), false,
			],
			'gif87a' => [
				'data:image/gif;base64,' . base64_encode( 'GIF87a' . substr( base64_decode( $gif ), 6 ) ), true,
			],
			'gif89a' => [ 'data:image/gif;base64,' . $gif, true ],
			'webp' => [
				'data:image/webp;base64,UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoCAAMAAUAmJaACdLoB+AADsAD+8ut//' .
				'NgVzXPv9//S4P0uD9Lg/9KQAAA=',
				true,
			],
			'svg smuggled as png' => [
				'data:image/png;base64,' . base64_encode( '<svg xmlns="x"><script>alert(1)</script></svg>' ),
				false,
			],
			'html smuggled as gif' => [
				'data:image/gif;base64,' . base64_encode( '<html><script>alert(1)</script></html>' ),
				false,
			],
			'jpeg bytes declared png' => [
				'data:image/png;base64,' . base64_encode( "\xFF\xD8\xFF\xE0" . $pad ),
				false,
			],
			'riff that is not webp' => [
				'data:image/webp;base64,' . base64_encode( 'RIFF' . "\x00\x00\x00\x00" . 'WAVE' . $pad ),
				false,
			],
			'truncated webp header' => [ 'data:image/webp;base64,' . base64_encode( 'RIFF' ), false ],
			'svg media type' => [ 'data:image/svg+xml;base64,' . base64_encode( '<svg/>' ), false ],
			'percent encoded payload' => [ 'data:image/png,%89PNG%0D%0A', false ],
			'empty payload' => [ 'data:image/png;base64,', false ],
			'not base64' => [ 'data:image/png;base64,!!!!not base64!!!!', false ],
			'not a data url' => [ 'https://example.com/evil.png', false ],
		];
	}
}
