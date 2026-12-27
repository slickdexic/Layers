<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Validation;

use MediaWiki\Extension\Layers\Fields\PageFieldText;
use MediaWiki\MediaWikiServices;

/**
 * Server-side layer validator implementation
 *
 * This class provides comprehensive validation and sanitization
 * of layer data with security-focused validation rules.
 */
class ServerSideLayerValidator {

	/** @var TextSanitizer */
	private $textSanitizer;

	/** @var ColorValidator */
	private $colorValidator;

	/** @var LayerLinkValidator */
	private $linkValidator;

	/** @var array Configuration cache */
	private $config;

	/** @var array Supported layer types */
	private const SUPPORTED_LAYER_TYPES = [
		'text', 'textbox', 'callout', 'arrow', 'rectangle', 'circle', 'ellipse',
		'polygon', 'star', 'line', 'path', 'image', 'group', 'customShape', 'marker',
		'dimension', 'angleDimension'
	];

	/** @var array Allowed properties and their types */
	private const ALLOWED_PROPERTIES = [
		'type' => 'string',
		'id' => 'string',
		'name' => 'string',
		'x' => 'numeric',
		'y' => 'numeric',
		'width' => 'numeric',
		'height' => 'numeric',
		'radius' => 'numeric',
		'radiusX' => 'numeric',
		'radiusY' => 'numeric',
		'x1' => 'numeric',
		'y1' => 'numeric',
		'x2' => 'numeric',
		'y2' => 'numeric',
		'rotation' => 'numeric',
		'text' => 'string',
		'link' => 'string',
		'hoverText' => 'string',
		'hoverOnly' => 'boolean',
		'revealOnHover' => 'boolean',
		'hoverOpacity' => 'numeric',
		'hoverFillOpacity' => 'numeric',
		'hoverStrokeOpacity' => 'numeric',
		'freeform' => 'boolean',
		'fontSize' => 'numeric',
		'fontFamily' => 'string',
		'color' => 'string',
		'stroke' => 'string',
		'fill' => 'string',
		// Gradient fill (object with type, colors, angle, etc.)
		'gradient' => 'array',
		'strokeWidth' => 'numeric',
		'opacity' => 'numeric',
		'fillOpacity' => 'numeric',
		'strokeOpacity' => 'numeric',
		'blendMode' => 'string',
		// blend is alias for blendMode
		'blend' => 'string',
		'visible' => 'boolean',
		'locked' => 'boolean',
		'textStrokeColor' => 'string',
		'textStrokeWidth' => 'numeric',
		'textShadow' => 'boolean',
		'textShadowColor' => 'string',
		'textShadowBlur' => 'numeric',
		'textShadowOffsetX' => 'numeric',
		'textShadowOffsetY' => 'numeric',
		'fontWeight' => 'string',
		'fontStyle' => 'string',
		'shadow' => 'boolean',
		'shadowColor' => 'string',
		'shadowBlur' => 'numeric',
		'shadowOffsetX' => 'numeric',
		'shadowOffsetY' => 'numeric',
		'shadowSpread' => 'numeric',
		'cornerRadius' => 'numeric',
		'glow' => 'boolean',
		'arrowhead' => 'string',
		'arrowStyle' => 'string',
		'arrowHeadType' => 'string',
		'arrowSize' => 'numeric',
		'headScale' => 'numeric',
		'tailWidth' => 'numeric',
		'tailWidthPercent' => 'numeric',
		'inheritedTailPercent' => 'numeric',
		// Curved arrow control point
		'controlX' => 'numeric',
		'controlY' => 'numeric',
		'blurRadius' => 'numeric',
		'points' => 'array',
		'sides' => 'numeric',
		'startAngle' => 'numeric',
		'endAngle' => 'numeric',
		'innerRadius' => 'numeric',
		'outerRadius' => 'numeric',
		'pointRadius' => 'numeric',
		'valleyRadius' => 'numeric',
		// Image layer properties
		'src' => 'string',
		'originalWidth' => 'numeric',
		'originalHeight' => 'numeric',
		'preserveAspectRatio' => 'boolean',
		// Text box properties
		'textAlign' => 'string',
		'verticalAlign' => 'string',
		'padding' => 'numeric',
		'lineHeight' => 'numeric',
		// Callout/chat bubble properties
		'tailDirection' => 'string',
		'tailPosition' => 'numeric',
		'tailSize' => 'numeric',
		'tailStyle' => 'string',
		'tailTipX' => 'numeric',
		'tailTipY' => 'numeric',
		// Blur fill state preservation
		'_previousFill' => 'string',
		// Group layer properties
		'children' => 'array',
		'expanded' => 'boolean',
		'parentGroup' => 'string',
		// Custom shape properties
		'shapeId' => 'string',
		'shapeData' => 'array',
		'path' => 'string',
		'paths' => 'array',
		'svg' => 'string',
		'viewBox' => 'array',
		'fillRule' => 'string',
		'isMultiPath' => 'boolean',
		'strokeOnly' => 'boolean',
		// Marker properties
		'value' => 'markerValue',
		'style' => 'string',
		'size' => 'numeric',
		'fontSizeAdjust' => 'numeric',
		'hasArrow' => 'boolean',
		'arrowX' => 'numeric',
		'arrowY' => 'numeric',
		// Dimension properties
		'endStyle' => 'string',
		'arrowsInside' => 'boolean',
		'textPosition' => 'string',
		'extensionLength' => 'numeric',
		'extensionGap' => 'numeric',
		'dimensionOffset' => 'numeric',
		'textOffset' => 'numeric',
		'tickSize' => 'numeric',
		'unit' => 'string',
		'scale' => 'numeric',
		'showUnit' => 'boolean',
		'showBackground' => 'boolean',
		'backgroundColor' => 'color',
		'precision' => 'numeric',
		'orientation' => 'string',
		'textDirection' => 'string',
		// Dimension tolerance properties (stored as strings for user-entered values like "+0.2")
		'toleranceType' => 'string',
		'toleranceValue' => 'string',
		'toleranceUpper' => 'string',
		'toleranceLower' => 'string',
		// Angle dimension properties
		'cx' => 'numeric',
		'cy' => 'numeric',
		'ax' => 'numeric',
		'ay' => 'numeric',
		'bx' => 'numeric',
		'by' => 'numeric',
		'arcRadius' => 'numeric',
		'reflexAngle' => 'boolean',
		// Rich text formatting (array of styled text runs)
		'richText' => 'array'
	];

	/** @var array Value constraints for enum-like properties */
	private const VALUE_CONSTRAINTS = [
		// Canvas 2D globalCompositeOperation values (complete list)
		// 'blur' is NOT a valid blend mode - it's handled as fill='blur' instead
		'blendMode' => [
			'source-over', 'source-in', 'source-out', 'source-atop',
			'destination-over', 'destination-in', 'destination-out', 'destination-atop',
			'lighter', 'copy', 'xor', 'multiply', 'screen', 'overlay',
					'darken', 'lighten', 'color-dodge', 'color-burn',
			'hard-light', 'soft-light', 'difference', 'exclusion',
			'hue', 'saturation', 'color', 'luminosity',
			// Alias for source-over
			'normal'
		],
		'arrowhead' => [ 'none', 'arrow', 'circle', 'diamond', 'triangle' ],
		'arrowStyle' => [ 'single', 'double', 'none', 'arrow', 'dot' ],
		'arrowHeadType' => [ 'pointed', 'chevron', 'standard' ],
		'textAlign' => [ 'left', 'center', 'right' ],
		'verticalAlign' => [ 'top', 'middle', 'bottom' ],
		'fontWeight' => [ 'normal', 'bold' ],
		'fontStyle' => [ 'normal', 'italic' ],
		'fillRule' => [ 'nonzero', 'evenodd' ],
		'tailDirection' => [ 'bottom', 'top', 'left', 'right', 'bottom-left', 'bottom-right', 'top-left', 'top-right' ],
		'tailStyle' => [ 'triangle', 'curved', 'line' ],
		// Marker styles
		'style' => [ 'circled', 'parentheses', 'plain', 'letter', 'letter-circled' ],
		// Dimension end styles and text positions
		'endStyle' => [ 'arrow', 'tick', 'dot', 'none' ],
		'textPosition' => [ 'above', 'below', 'center' ],
		'orientation' => [ 'free', 'horizontal', 'vertical' ],
		'textDirection' => [ 'auto', 'auto-reversed', 'horizontal' ],
		// Dimension tolerance types
		'toleranceType' => [ 'none', 'symmetric', 'deviation', 'limits', 'basic' ]
	];

	/** @var array Numeric constraints */
	private const NUMERIC_CONSTRAINTS = [
		'opacity' => [ 'min' => 0, 'max' => 1 ],
		'fillOpacity' => [ 'min' => 0, 'max' => 1 ],
		'strokeOpacity' => [ 'min' => 0, 'max' => 1 ],
		// FIX 2025-11-14: Increased max from 200 to 1000 for large display use cases (posters, billboards)
		'fontSize' => [ 'min' => 1, 'max' => 1000 ],
		'strokeWidth' => [ 'min' => 0, 'max' => 100 ],
		'width' => [ 'min' => 0, 'max' => 10000 ],
		'height' => [ 'min' => 0, 'max' => 10000 ],
		'radius' => [ 'min' => 0, 'max' => 5000 ],
		'radiusX' => [ 'min' => 0, 'max' => 5000 ],
		'radiusY' => [ 'min' => 0, 'max' => 5000 ],
		'arrowSize' => [ 'min' => 1, 'max' => 100 ],
		'headScale' => [ 'min' => 0.1, 'max' => 5 ],
		'tailWidth' => [ 'min' => 0, 'max' => 100 ],
		'tailWidthPercent' => [ 'min' => 0, 'max' => 1000 ],
		// Legacy extra width <= 100 and minimum shaft width 1.
		'inheritedTailPercent' => [ 'min' => 100, 'max' => 10100 ],
		'blurRadius' => [ 'min' => 0, 'max' => 100 ],
		'padding' => [ 'min' => 0, 'max' => 100 ],
		// Text stroke (P2-070 fix)
		'textStrokeWidth' => [ 'min' => 0, 'max' => 50 ],
		// Text shadow effects
		'textShadowBlur' => [ 'min' => 0, 'max' => 50 ],
		'textShadowOffsetX' => [ 'min' => -100, 'max' => 100 ],
		'textShadowOffsetY' => [ 'min' => -100, 'max' => 100 ],
		// Layer shadow effects (P2-070 fix - consistent with text shadow limits)
		'shadowBlur' => [ 'min' => 0, 'max' => 100 ],
		'shadowOffsetX' => [ 'min' => -200, 'max' => 200 ],
		'shadowOffsetY' => [ 'min' => -200, 'max' => 200 ],
		'shadowSpread' => [ 'min' => 0, 'max' => 100 ],
		'lineHeight' => [ 'min' => 0.5, 'max' => 5 ],
		'cornerRadius' => [ 'min' => 0, 'max' => 500 ],
		'tailPosition' => [ 'min' => 0, 'max' => 1 ],
		'tailSize' => [ 'min' => 5, 'max' => 100 ],
		// Marker constraints
		'value' => [ 'min' => 1, 'max' => 999 ],
		'size' => [ 'min' => 10, 'max' => 200 ],
		'fontSizeAdjust' => [ 'min' => -10, 'max' => 20 ],
		// Dimension constraints
		'extensionLength' => [ 'min' => 0, 'max' => 100 ],
		'extensionGap' => [ 'min' => 0, 'max' => 50 ],
		'dimensionOffset' => [ 'min' => -500, 'max' => 500 ],
		'textOffset' => [ 'min' => -2000, 'max' => 2000 ],
		'tickSize' => [ 'min' => 2, 'max' => 50 ],
		'scale' => [ 'min' => 0.001, 'max' => 1000 ],
		'precision' => [ 'min' => 0, 'max' => 6 ],
		// Angle dimension constraints
		'arcRadius' => [ 'min' => 1, 'max' => 2000 ],
		// Imported image intrinsic size. Without these these fell under the
		// generic +/-100000 numeric range, so a negative "original size" was
		// accepted and stored.
		'originalWidth' => [ 'min' => 1, 'max' => 16384 ],
		'originalHeight' => [ 'min' => 1, 'max' => 16384 ]
	];

	/** @var int Maximum points in a path/polygon */
	private const MAX_POINTS = 1000;

	/** Matches the properties panel's marker value field. */
	private const MAX_MARKER_LABEL_LENGTH = 16;

	/** Bound applied to every coordinate, matching the generic numeric range. */
	private const MAX_COORDINATE = 100000;

	/** @var int Maximum total points across ALL layers in a set (defense in depth) */
	private const MAX_TOTAL_POINTS = 10000;

	/** @var int Minimum/maximum star points allowed */
	private const MIN_STAR_POINTS = 3;
	private const MAX_STAR_POINTS = 20;

	/** @var int Fallback for $wgLayersMaxImageBytes when config is unavailable */
	private const DEFAULT_MAX_IMAGE_BYTES = 1048576;

	/**
	 * @param int|null $maxLayers Fixed profile limit, or null for wiki configuration
	 * @param int|null $maxImageBytes Fixed profile limit, or null for wiki configuration
	 * @param LayerLinkValidator|null $linkValidator Injected link validator
	 * @param bool $pageFields Only page-owned snapshots have an exact source revision
	 */
	public function __construct(
		?int $maxLayers = null,
		?int $maxImageBytes = null,
		?LayerLinkValidator $linkValidator = null,
		private bool $pageFields = false
	) {
		$this->textSanitizer = new TextSanitizer();
		$this->colorValidator = new ColorValidator();
		$this->linkValidator = $linkValidator ?? new LayerLinkValidator();
		$this->loadConfig();
		foreach ( [ 'maxLayers' => $maxLayers, 'maxImageBytes' => $maxImageBytes ] as $key => $limit ) {
			if ( $limit !== null ) {
				if ( $limit < 1 ) {
					throw new \InvalidArgumentException( 'Validation limits must be positive.' );
				}
				$this->config[$key] = $limit;
			}
		}
	}

	/**
	 * Load configuration values
	 */
	private function loadConfig(): void {
		try {
			if ( class_exists( MediaWikiServices::class ) ) {
				$config = MediaWikiServices::getInstance()->getMainConfig();
				$this->config = [
					// Explicit (int) cast required for strict_types compatibility
					// Config values may be strings in some MediaWiki configurations
					'maxLayers' => (int)( $config->get( 'LayersMaxLayerCount' ) ?? 100 ),
					'maxImageBytes' => (int)( $config->get( 'LayersMaxImageBytes' ) ?? self::DEFAULT_MAX_IMAGE_BYTES ),
					'defaultFonts' => $config->get( 'LayersDefaultFonts' ) ?? [ 'Arial', 'sans-serif' ]
				];
			} else {
				$this->config = [
					'maxLayers' => 100,
					'maxImageBytes' => self::DEFAULT_MAX_IMAGE_BYTES,
					'defaultFonts' => [ 'Arial', 'sans-serif' ]
				];
			}
		} catch ( \Throwable $e ) {
			// Fallback configuration
			$this->config = [
				'maxLayers' => 100,
				'maxImageBytes' => self::DEFAULT_MAX_IMAGE_BYTES,
				'defaultFonts' => [ 'Arial', 'sans-serif' ]
			];
		}
	}

	/**
	 * Validate and sanitize an array of layers
	 *
	 * @param array $layersData Raw layer data from client
	 * @return ValidationResult Result containing validated data and any issues
	 */
	public function validateLayers( array $layersData ): ValidationResult {
		$result = new ValidationResult();

		// Check layer count
		if ( count( $layersData ) > $this->getMaxLayerCount() ) {
			$result->addError(
				"Too many layers: " . count( $layersData ) .
				" (max: " . $this->getMaxLayerCount() . ")"
			);
			return $result;
		}

		if ( empty( $layersData ) ) {
			$result->addWarning( "No layers provided" );
			return ValidationResult::success( [], $result->getWarnings(), $result->getMetadata() );
		}

		$validatedLayers = [];
		$layerIndex = 0;

		foreach ( $layersData as $layer ) {
			$layerResult = $this->validateLayer( $layer );

			if ( $layerResult->isValid() ) {
				$validatedLayers[] = $layerResult->getData();
			} else {
				foreach ( $layerResult->getErrors() as $error ) {
					$result->addError( "Layer $layerIndex: $error" );
				}
			}

			foreach ( $layerResult->getWarnings() as $warning ) {
				$result->addWarning( "Layer $layerIndex: $warning" );
			}

			$layerIndex++;
		}

		if ( $result->hasErrors() ) {
			return $result;
		}

		// Check total points across all layers (defense in depth)
		$totalPoints = 0;
		foreach ( $validatedLayers as $layer ) {
			if ( isset( $layer['points'] ) && is_array( $layer['points'] ) ) {
				$totalPoints += count( $layer['points'] );
			}
		}
		if ( $totalPoints > self::MAX_TOTAL_POINTS ) {
			$result->addError(
				"Too many total points across all layers: $totalPoints (max: " .
				self::MAX_TOTAL_POINTS . ")"
			);
			return $result;
		}

		$result->setMetadata( 'originalLayerCount', count( $layersData ) );
		$result->setMetadata( 'validatedLayerCount', count( $validatedLayers ) );
		$result->setMetadata( 'totalPoints', $totalPoints );

		return ValidationResult::success( $validatedLayers, $result->getWarnings(), $result->getMetadata() );
	}

	/**
	 * Validate a single layer
	 *
	 * @param array $layer Raw layer data
	 * @return ValidationResult Result for the single layer
	 */
	public function validateLayer( array $layer ): ValidationResult {
		$result = new ValidationResult();

		// Check if layer has required type
		if ( !isset( $layer['type'] ) || !is_string( $layer['type'] ) ) {
			$result->addError( "Missing or invalid layer type" );
			return $result;
		}

		$type = $layer['type'];
		if ( !$this->isLayerTypeSupported( $type ) ) {
			$result->addError( "Unsupported layer type: $type" );
			return $result;
		}

		$cleanLayer = [ 'type' => $type ];
		$tailKeys = array_intersect( [ 'tailWidthPercent', 'inheritedTailPercent' ], array_keys( $layer ) );
		if ( $tailKeys ) {
			$key = reset( $tailKeys );
			$value = $layer[$key];
			if ( $type !== 'arrow' || array_key_exists( 'tailWidth', $layer ) || count( $tailKeys ) > 1 ||
				!( is_int( $value ) || is_float( $value ) ) ||
				( $key === 'tailWidthPercent' && round( $value, 1 ) !== (float)$value )
			) {
				$result->addError( 'Invalid arrow tail width' );
				return $result;
			}
		}
		if ( array_key_exists( 'wikiImage', $layer ) ) {
			if ( !$this->pageFields || !WikiImageReference::valid( $layer ) ) {
				$result->addError( 'Invalid wiki image reference' );
				return $result;
			}
			$cleanLayer['wikiImage'] = $layer['wikiImage'];
		}

		// Validate each property
		foreach ( self::ALLOWED_PROPERTIES as $property => $expectedType ) {
			if ( !isset( $layer[$property] ) ) {
				if ( in_array( $property, [
					'link', 'gradient', 'freeform', 'hoverOnly', 'hoverText', 'revealOnHover',
					'hoverOpacity', 'hoverFillOpacity', 'hoverStrokeOpacity',
				], true ) &&
					array_key_exists( $property, $layer )
				) {
					$value = null;
				} else {
					continue;
				}
			} else {
				$value = $layer[$property];
			}

			// Allow star layers to persist numeric point counts without forcing array structures
			if ( $property === 'points' && $type === 'star' && !is_array( $value ) && is_numeric( $value ) ) {
				$cleanLayer[$property] = (int)floor( $value );
				continue;
			}
			$validationResult = $this->validateProperty( $property, $value, $expectedType );

			if ( $validationResult['valid'] ) {
				$cleanLayer[$property] = $validationResult['value'];
			} else {
				if ( $this->isStrictProperty( $property, $type ) ) {
					$result->addError( "Invalid property '$property': " . $validationResult['error'] );
				} else {
					$result->addWarning( "Invalid property '$property': " . $validationResult['error'] );
				}
			}
		}

		if ( $result->hasErrors() ) {
			return $result;
		}

		// Handle blend mode alias (LOW-4: deprecated in favor of blendMode)
		if ( isset( $cleanLayer['blend'] ) && !isset( $cleanLayer['blendMode'] ) ) {
			$cleanLayer['blendMode'] = $cleanLayer['blend'];
			// Add deprecation warning - this will be tracked in result metadata
			$result->addWarning( "Property 'blend' is deprecated. Use 'blendMode' instead. Will be removed in v2.0." );
		}
		unset( $cleanLayer['blend'] );

		// Layer-specific validation
		$layerValidation = $this->validateLayerSpecific( $cleanLayer );
		if ( !$layerValidation['valid'] ) {
			$result->addError( $layerValidation['error'] );
			return $result;
		}

		return ValidationResult::success( $cleanLayer, $result->getWarnings(), $result->getMetadata() );
	}

	/**
	 * Validate a specific property
	 *
	 * @param string $property Property name
	 * @param mixed $value Property value
	 * @param string $expectedType Expected type
	 * @return array Validation result with 'valid', 'value', and optionally 'error'
	 */
	private function validateProperty( string $property, $value, string $expectedType ): array {
		if ( $property === 'hoverText' ) {
			if ( !$this->pageFields || !is_string( $value ) || mb_strlen( $value, 'UTF-8' ) > 500 ||
				!$this->textSanitizer->isSafeLiteralLayerText( $value ) ||
				!preg_match( '/\S/u', $value ) || preg_match( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $value )
			) {
				return [ 'valid' => false, 'error' => 'Invalid hover text' ];
			}
			return [ 'valid' => true, 'value' => $value ];
		}
		if ( in_array( $property, [ 'hoverOpacity', 'hoverFillOpacity', 'hoverStrokeOpacity' ], true ) ) {
			// Preserve a deliberate zero. Clamping would change the saved appearance.
			if ( !$this->pageFields || !( is_float( $value ) || is_int( $value ) ) ||
				!is_finite( $value ) || $value < 0 || $value > 1
			) {
				return [ 'valid' => false, 'error' => 'Invalid hover opacity' ];
			}
			return [ 'valid' => true, 'value' => $value ];
		}
		if ( $property === 'freeform' || $property === 'hoverOnly' || $property === 'revealOnHover' ) {
			return $this->pageFields && $value === true ?
				[ 'valid' => true, 'value' => true ] : [ 'valid' => false, 'error' => 'Invalid shape option' ];
		}
		if ( $property === 'link' ) {
			return $this->linkValidator->validate( $value );
		}
		// Solid Color explicitly clears the gradient; retain that JSON marker through strict Save.
		if ( $property === 'gradient' && $value === null ) {
			return [ 'valid' => true, 'value' => null ];
		}

		switch ( $expectedType ) {
			case 'string':
				return $this->validateStringProperty( $property, $value );
			case 'numeric':
				return $this->validateNumericProperty( $property, $value );
			case 'boolean':
				return $this->validateBooleanProperty( $value );
			case 'array':
				return $this->validateArrayProperty( $property, $value );
			case 'color':
				return $this->validateColorProperty( $value );
			case 'markerValue':
				return $this->validateMarkerValue( $value );
			default:
				return [ 'valid' => false, 'error' => "Unknown property type: $expectedType" ];
		}
	}

	/**
	 * Marker values are sequence numbers or short labels such as "1A" or "2.1".
	 *
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateMarkerValue( $value ): array {
		if ( !is_string( $value ) ) {
			return $this->validateNumericProperty( 'value', $value );
		}
		$label = $this->textSanitizer->sanitizeText( $value );
		if ( $label === '' || mb_strlen( $label ) > self::MAX_MARKER_LABEL_LENGTH ) {
			return [ 'valid' => false, 'error' => 'Marker value must be a number or a short label' ];
		}
		return [ 'valid' => true, 'value' => $label ];
	}

	/** Keep exact hex spelling for lossless page-owned snapshots. */
	private function storedColor( string $color ): string {
		if ( $this->pageFields && trim( $color ) === $color && $this->colorValidator->isValidHexColor( $color ) ) {
			return $color;
		}
		return $this->colorValidator->sanitizeColor( $color );
	}

	/**
	 * Validate color property
	 *
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateColorProperty( $value ): array {
		if ( !is_string( $value ) ) {
			return [ 'valid' => false, 'error' => 'Color must be a string' ];
		}
		if ( !$this->colorValidator->isSafeColor( $value ) ) {
			return [ 'valid' => false, 'error' => 'Unsafe color value' ];
		}
		$sanitized = $this->storedColor( $value );
		return [ 'valid' => true, 'value' => $sanitized ];
	}

	/**
	 * Validate string property
	 *
	 * @param string $property Property name
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateStringProperty( string $property, $value ): array {
		if ( !is_string( $value ) ) {
			return [ 'valid' => false, 'error' => 'Must be a string' ];
		}

		// Special handling for image src (base64 data URL)
		if ( $property === 'src' ) {
			return $this->validateImageSrc( $value );
		}

		// Special handling for SVG strings (can be up to 100KB)
		// Must be checked BEFORE the generic length limit
		if ( $property === 'svg' ) {
			return $this->validateSvgString( $value );
		}

		// SVG path data validation (for custom shapes)
		// Must be checked BEFORE the generic length limit
		if ( $property === 'path' ) {
			return $this->validateSvgPath( $value );
		}

		if ( $property === 'text' ) {
			return $this->textSanitizer->isSafeLiteralLayerText( $value ) ?
				[ 'valid' => true, 'value' => $value ] :
				[ 'valid' => false, 'error' => 'Unsafe or invalid literal text' ];
		}

		// Non-text string properties keep their existing byte limit.
		if ( strlen( $value ) > 1000 ) {
			return [ 'valid' => false, 'error' => 'String too long' ];
		}

		// Handle different string types
		if ( $property === 'name' ) {
			return [ 'valid' => true, 'value' => $this->textSanitizer->sanitizeText( $value ) ];
		}

		if ( in_array( $property, [ 'id', 'type' ], true ) ) {
			// Identifiers - sanitize (no spaces allowed)
			$sanitized = $this->textSanitizer->sanitizeIdentifier( $value );
			return [ 'valid' => true, 'value' => $sanitized ];
		}

		if ( $property === 'fontFamily' ) {
			// Font names need spaces preserved (e.g. "Times New Roman")
			$sanitized = $this->textSanitizer->sanitizeFontFamily( $value );
			return [ 'valid' => true, 'value' => $sanitized ];
		}

		if ( $property === 'shapeId' ) {
			// Shape IDs use category/shape format and need special handling to preserve '/'
			$sanitized = $this->textSanitizer->sanitizeShapeId( $value );
			return [ 'valid' => true, 'value' => $sanitized ];
		}

		// P1.3 FIX: All enum-like properties defined in VALUE_CONSTRAINTS must be validated
		// Previously only 9 of 15 constrained properties were checked here
		// 'blend' is the deprecated alias for 'blendMode' — validate against the same enum
		if ( in_array( $property, [
			'blendMode', 'blend', 'arrowhead', 'arrowStyle', 'arrowHeadType',
			'textAlign', 'verticalAlign', 'fontWeight', 'fontStyle', 'fillRule',
			// Added missing constrained properties (callout, marker, dimension):
			'tailDirection', 'tailStyle', 'style', 'endStyle',
			'textPosition', 'orientation', 'textDirection', 'toleranceType'
		], true ) ) {
			// 'blend' shares the same allowed values as 'blendMode'
			$constraintKey = ( $property === 'blend' ) ? 'blendMode' : $property;
			// Constrained values
			if ( isset( self::VALUE_CONSTRAINTS[$constraintKey] ) ) {
				if ( !in_array( $value, self::VALUE_CONSTRAINTS[$constraintKey], true ) ) {
					return [ 'valid' => false, 'error' => 'Invalid value for ' . $property ];
				}
			}
			return [ 'valid' => true, 'value' => $value ];
		}

		// Colors
		$colorProps = [
			'color', 'stroke', 'fill', 'textStrokeColor', 'textShadowColor', 'shadowColor', '_previousFill'
		];
		if ( in_array( $property, $colorProps, true ) ) {
			// Special case: 'blur' is a valid fill value (blur fill effect)
			if ( $property === 'fill' && $value === 'blur' ) {
				return [ 'valid' => true, 'value' => 'blur' ];
			}
			// Special case: 'none' is valid for fill and stroke (SVG standard)
			if ( ( $property === 'fill' || $property === 'stroke' ) && $value === 'none' ) {
				return [ 'valid' => true, 'value' => 'none' ];
			}
			if ( !$this->colorValidator->isSafeColor( $value ) ) {
				return [ 'valid' => false, 'error' => 'Unsafe color value' ];
			}
			$sanitized = $this->storedColor( $value );
			return [ 'valid' => true, 'value' => $sanitized ];
		}

		return [ 'valid' => true, 'value' => $value ];
	}

	/**
	 * Validate image src property (base64 data URL)
	 *
	 * @param string $value The src value (expected to be a data URL)
	 * @return array Validation result
	 */
	private function validateImageSrc( string $value ): array {
		// Max size configurable via $wgLayersMaxImageBytes (default 1MB)
		$maxSize = (int)( $this->config['maxImageBytes'] ?? self::DEFAULT_MAX_IMAGE_BYTES );
		if ( strlen( $value ) > $maxSize ) {
			$maxSizeKB = round( $maxSize / 1024 );
			return [ 'valid' => false, 'error' => "Image data too large (max {$maxSizeKB}KB)" ];
		}

		// Must be a valid data URL with allowed image types
		// NOTE: SVG intentionally excluded - can contain embedded JavaScript (XSS risk)
		$allowedMimeTypes = [
			'image/png',
			'image/jpeg',
			'image/gif',
			'image/webp'
		];

		// Parse data URL format: data:[<mediatype>][;base64],<data>
		if ( !preg_match( '/^data:([^;,]+)(;base64)?,/', $value, $matches ) ) {
			return [ 'valid' => false, 'error' => 'Invalid image data format' ];
		}

		$mimeType = $matches[1];
		if ( !in_array( $mimeType, $allowedMimeTypes, true ) ) {
			return [ 'valid' => false, 'error' => 'Unsupported image type: ' . $mimeType ];
		}

		// SECURITY: the declared media type is attacker-controlled, so it proves
		// nothing on its own. Require base64 (percent-encoded payloads cannot be
		// checked cheaply and no client produces them) and verify that the decoded
		// bytes actually start with the signature of the declared format. Without
		// this, an SVG or HTML document labelled "data:image/png;base64," would be
		// stored and later re-served to a browser that sniffs it as active content.
		if ( !isset( $matches[2] ) ) {
			return [ 'valid' => false, 'error' => 'Image data must be base64-encoded' ];
		}
		$commaPos = strpos( $value, ',' );
		$payload = $commaPos === false ? '' : substr( $value, $commaPos + 1 );
		if ( $payload === '' ) {
			return [ 'valid' => false, 'error' => 'Invalid base64 image data' ];
		}
		$decoded = base64_decode( $payload, true );
		if ( $decoded === false ) {
			return [ 'valid' => false, 'error' => 'Invalid base64 image data' ];
		}
		if ( !$this->matchesImageSignature( $mimeType, $decoded ) ) {
			return [ 'valid' => false, 'error' => 'Image content does not match declared type: ' . $mimeType ];
		}

		return [ 'valid' => true, 'value' => $value ];
	}

	/**
	 * Check that decoded image bytes carry the magic number of the declared type.
	 *
	 * @param string $mimeType One of the allowed image MIME types
	 * @param string $bytes Decoded image payload
	 * @return bool
	 */
	private function matchesImageSignature( string $mimeType, string $bytes ): bool {
		switch ( $mimeType ) {
			case 'image/png':
				return strncmp( $bytes, "\x89PNG\r\n\x1a\n", 8 ) === 0;
			case 'image/jpeg':
				return strncmp( $bytes, "\xFF\xD8\xFF", 3 ) === 0;
			case 'image/gif':
				return strncmp( $bytes, 'GIF87a', 6 ) === 0 || strncmp( $bytes, 'GIF89a', 6 ) === 0;
			case 'image/webp':
				// RIFF container: "RIFF" <uint32 size> "WEBP"
				return strlen( $bytes ) >= 12
					&& strncmp( $bytes, 'RIFF', 4 ) === 0
					&& strncmp( substr( $bytes, 8, 4 ), 'WEBP', 4 ) === 0;
			default:
				return false;
		}
	}

	/**
	 * Validate SVG path data for custom shapes
	 *
	 * Security-critical: Only allow safe SVG path commands and numeric values.
	 * This prevents XSS attacks through path data.
	 *
	 * @param string $value The SVG path data string
	 * @return array Validation result
	 */
	private function validateSvgPath( string $value ): array {
		// Maximum path length (paths can be large for complex shapes)
		$maxLength = 10000;
		if ( strlen( $value ) > $maxLength ) {
			return [ 'valid' => false, 'error' => "Path data too long (max {$maxLength} characters)" ];
		}

		// Security: Strict whitelist of allowed characters
		// Only SVG path commands (M,L,H,V,C,S,Q,T,A,Z) and numeric values
		// This MUST reject: < > & " ' ; : ( ) javascript script on* etc.
		if ( !preg_match( '/^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]+$/', $value ) ) {
			return [ 'valid' => false, 'error' => 'Invalid characters in path data' ];
		}

		// Path must start with a move command
		if ( !preg_match( '/^\s*[Mm]/', $value ) ) {
			return [ 'valid' => false, 'error' => 'Path must start with M or m command' ];
		}

		// Limit number of commands to prevent DoS
		$commandCount = preg_match_all( '/[MmLlHhVvCcSsQqTtAaZz]/', $value );
		$maxCommands = 1000;
		if ( $commandCount > $maxCommands ) {
			return [ 'valid' => false, 'error' => "Too many path commands (max {$maxCommands})" ];
		}

		return [ 'valid' => true, 'value' => $value ];
	}

	/**
	 * Validate numeric property
	 *
	 * @param string $property Property name
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateNumericProperty( string $property, $value ): array {
		// Strip common CSS unit suffixes (e.g., "12px", "1.5em", "100%")
		if ( is_string( $value ) ) {
			$value = preg_replace( '/\s*(px|em|rem|pt|%)\s*$/i', '', $value );
		}

		if ( !is_numeric( $value ) ) {
			return [ 'valid' => false, 'error' => 'Must be numeric' ];
		}

		$numValue = (float)$value;

		// Check for NaN and infinite values
		if ( !is_finite( $numValue ) ) {
			return [ 'valid' => false, 'error' => 'Invalid numeric value' ];
		}

		// Apply constraints
		if ( isset( self::NUMERIC_CONSTRAINTS[$property] ) ) {
			$constraints = self::NUMERIC_CONSTRAINTS[$property];
			if ( isset( $constraints['min'] ) && $numValue < $constraints['min'] ) {
				return [ 'valid' => false, 'error' => "Value too small (min: {$constraints['min']})" ];
			}
			if ( isset( $constraints['max'] ) && $numValue > $constraints['max'] ) {
				return [ 'valid' => false, 'error' => "Value too large (max: {$constraints['max']})" ];
			}
		} else {
			// General numeric limits
			if ( $numValue < -100000 || $numValue > 100000 ) {
				return [ 'valid' => false, 'error' => 'Value out of allowed range' ];
			}
		}

		return [ 'valid' => true, 'value' => $numValue ];
	}

	/**
	 * Validate boolean property
	 *
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateBooleanProperty( $value ): array {
		if ( is_bool( $value ) ) {
			return [ 'valid' => true, 'value' => $value ];
		}

		if ( $value === 1 || $value === 0 ) {
			return [ 'valid' => true, 'value' => (bool)$value ];
		}

		if ( $value === '1' || $value === 'true' ) {
			return [ 'valid' => true, 'value' => true ];
		}

		if ( $value === '0' || $value === 'false' || $value === '' ) {
			return [ 'valid' => true, 'value' => false ];
		}

		return [ 'valid' => false, 'error' => 'Must be boolean' ];
	}

	/**
	 * Validate array property (like points or children)
	 *
	 * @param string $property Property name
	 * @param mixed $value Property value
	 * @return array Validation result
	 */
	private function validateArrayProperty( string $property, $value ): array {
		if ( !is_array( $value ) ) {
			return [ 'valid' => false, 'error' => 'Must be an array' ];
		}

		if ( $property === 'points' ) {
			if ( count( $value ) > self::MAX_POINTS ) {
				return [ 'valid' => false, 'error' => 'Too many points' ];
			}

			$validPoints = [];
			foreach ( $value as $point ) {
				if ( !is_array( $point ) || !isset( $point['x'] ) || !isset( $point['y'] ) ) {
					return [ 'valid' => false, 'error' => 'Each point must have numeric x and y' ];
				}
				if ( !is_numeric( $point['x'] ) || !is_numeric( $point['y'] ) ) {
					return [ 'valid' => false, 'error' => 'Each point must have numeric x and y' ];
				}
				$x = (float)$point['x'];
				$y = (float)$point['y'];
				// Same bound every other geometry property gets. Without it 1e308 was
				// stored verbatim and shipped to every renderer.
				if ( !is_finite( $x ) || !is_finite( $y ) ||
					abs( $x ) > self::MAX_COORDINATE || abs( $y ) > self::MAX_COORDINATE
				) {
					return [ 'valid' => false, 'error' => 'Point coordinate out of range' ];
				}
				$validPoints[] = [ 'x' => $x, 'y' => $y ];
			}

			return [ 'valid' => true, 'value' => $validPoints ];
		}

		if ( $property === 'children' ) {
			// Children array contains layer IDs (strings)
			// Limit to prevent deeply nested structures
			if ( count( $value ) > 100 ) {
				return [ 'valid' => false, 'error' => 'Too many children in group' ];
			}

			$validChildren = [];
			foreach ( $value as $childId ) {
				if ( is_string( $childId ) && strlen( $childId ) <= 100 ) {
					$validChildren[] = $childId;
				}
			}

			return [ 'valid' => true, 'value' => $validChildren ];
		}

		if ( $property === 'viewBox' ) {
			// ViewBox must be array of 4 numeric values: [x, y, width, height]
			if ( count( $value ) !== 4 ) {
				return [ 'valid' => false, 'error' => 'ViewBox must have exactly 4 values' ];
			}

			$validViewBox = [];
			foreach ( $value as $i => $num ) {
				if ( !is_numeric( $num ) ) {
					return [ 'valid' => false, 'error' => 'ViewBox values must be numeric' ];
				}
				$numValue = (float)$num;
				if ( !is_finite( $numValue ) ) {
					return [ 'valid' => false, 'error' => 'Invalid viewBox value' ];
				}
				// Width and height (indices 2 and 3) must be positive
				if ( $i >= 2 && $numValue <= 0 ) {
					return [ 'valid' => false, 'error' => 'ViewBox width/height must be positive' ];
				}
				$validViewBox[] = $numValue;
			}

			return [ 'valid' => true, 'value' => $validViewBox ];
		}

		if ( $property === 'paths' ) {
			return $this->validateCustomShapePaths( $value );
		}

		if ( $property === 'gradient' ) {
			return $this->validateGradient( $value );
		}

		if ( $property === 'richText' ) {
			return $this->validateRichText( $value );
		}

		return [ 'valid' => true, 'value' => $value ];
	}

	/**
	 * Properties whose failure must fail the whole layer rather than be dropped.
	 *
	 * The default behaviour for an invalid property is to drop it and record a
	 * warning, which is right for cosmetic hints but wrong for anything that
	 * carries the user's actual content or geometry: dropping those loses work
	 * while the API still reports `success: 1`.
	 */
	private const STRICT_PROPERTIES = [
		'tailWidthPercent', 'inheritedTailPercent',
		'freeform', 'hoverOnly', 'hoverText', 'revealOnHover',
		'hoverOpacity', 'hoverFillOpacity', 'hoverStrokeOpacity',
		'link',
		'text',
		'richText',
		'gradient',
		'points',
		'originalWidth',
		'originalHeight',
	];

	/**
	 * Determine whether an invalid property should fail validation instead of being dropped.
	 *
	 * @param string $property Property name
	 * @param string $layerType Layer type
	 * @return bool
	 */
	private function isStrictProperty( string $property, string $layerType ): bool {
		if ( in_array( $property, self::STRICT_PROPERTIES, true ) ) {
			return true;
		}

		if ( $layerType === 'customShape' ) {
			return in_array( $property, [ 'path', 'paths', 'svg', 'shapeData', 'viewBox' ], true );
		}

		return false;
	}

	/**
	 * Validate and sanitize multi-path custom shape definitions.
	 *
	 * The canonical format is an array of path definition objects:
	 * [ { path, fill?, stroke?, strokeWidth?, fillRule? } ]
	 * Older string-only arrays are still accepted and normalized.
	 *
	 * @param array $paths Raw paths array
	 * @return array Validation result
	 */
	private function validateCustomShapePaths( array $paths ): array {
		if ( count( $paths ) > 100 ) {
			return [ 'valid' => false, 'error' => 'customShape paths array exceeds maximum of 100 paths' ];
		}

		$validPaths = [];

		foreach ( $paths as $pathIndex => $pathData ) {
			if ( is_string( $pathData ) ) {
				$pathValidation = $this->validateSvgPath( $pathData );
				if ( !$pathValidation['valid'] ) {
					return [ 'valid' => false, 'error' => "paths[$pathIndex]: " . $pathValidation['error'] ];
				}

				$validPaths[] = [ 'path' => $pathValidation['value'] ];
				continue;
			}

			if ( !is_array( $pathData ) || !isset( $pathData['path'] ) || !is_string( $pathData['path'] ) ) {
				return [ 'valid' => false, 'error' => "paths[$pathIndex] must be a path object or string" ];
			}

			$pathValidation = $this->validateSvgPath( $pathData['path'] );
			if ( !$pathValidation['valid'] ) {
				return [ 'valid' => false, 'error' => "paths[$pathIndex]: " . $pathValidation['error'] ];
			}

			$validPath = [ 'path' => $pathValidation['value'] ];

			if ( isset( $pathData['fill'] ) ) {
				if ( !is_string( $pathData['fill'] ) || !$this->colorValidator->isSafeColor( $pathData['fill'] ) ) {
					return [ 'valid' => false, 'error' => "paths[$pathIndex].fill must be a safe color" ];
				}
				$validPath['fill'] = $this->storedColor( $pathData['fill'] );
			}

			if ( isset( $pathData['stroke'] ) ) {
				if ( !is_string( $pathData['stroke'] ) || !$this->colorValidator->isSafeColor( $pathData['stroke'] ) ) {
					return [ 'valid' => false, 'error' => "paths[$pathIndex].stroke must be a safe color" ];
				}
				$validPath['stroke'] = $this->storedColor( $pathData['stroke'] );
			}

			if ( isset( $pathData['strokeWidth'] ) ) {
				$strokeWidthValidation = $this->validateNumericProperty( 'strokeWidth', $pathData['strokeWidth'] );
				if ( !$strokeWidthValidation['valid'] ) {
					return [
						'valid' => false,
						'error' => "paths[$pathIndex].strokeWidth: " . $strokeWidthValidation['error']
					];
				}
				$validPath['strokeWidth'] = $strokeWidthValidation['value'];
			}

			if ( isset( $pathData['fillRule'] ) ) {
				if (
					!is_string( $pathData['fillRule'] ) ||
					!in_array( $pathData['fillRule'], [ 'nonzero', 'evenodd' ], true )
				) {
					return [ 'valid' => false, 'error' => "paths[$pathIndex].fillRule must be nonzero or evenodd" ];
				}
				$validPath['fillRule'] = $pathData['fillRule'];
			}

			$validPaths[] = $validPath;
		}

		return [ 'valid' => true, 'value' => $validPaths ];
	}

	/**
	 * Validate a gradient definition
	 *
	 * @param array $gradient Gradient data to validate
	 * @return array Validation result with 'valid', 'value' or 'error' keys
	 */
	private function validateGradient( array $gradient ): array {
		$validGradient = [];

		// Validate type (required, must be 'linear' or 'radial')
		if ( !isset( $gradient['type'] ) || !in_array( $gradient['type'], [ 'linear', 'radial' ], true ) ) {
			return [ 'valid' => false, 'error' => 'Gradient type must be "linear" or "radial"' ];
		}
		$validGradient['type'] = $gradient['type'];

		// Validate colors array (required, at least 2 color stops)
		if ( !isset( $gradient['colors'] ) || !is_array( $gradient['colors'] ) || count( $gradient['colors'] ) < 2 ) {
			return [ 'valid' => false, 'error' => 'Gradient must have at least 2 color stops' ];
		}

		// Cap at reasonable max (10 color stops should be plenty)
		if ( count( $gradient['colors'] ) > 10 ) {
			return [ 'valid' => false, 'error' => 'Too many gradient color stops' ];
		}

		$validColors = [];
		foreach ( $gradient['colors'] as $stop ) {
			// Reject rather than skip. Silently dropping malformed stops turned a
			// 10-stop gradient with typos into a 2-stop one and still reported
			// success, so the user lost their gradient with no error anywhere.
			if ( !is_array( $stop ) ||
				!isset( $stop['offset'] ) ||
				!isset( $stop['color'] ) ||
				!is_numeric( $stop['offset'] ) ||
				!is_string( $stop['color'] )
			) {
				return [
					'valid' => false,
					'error' => 'Each gradient stop must have a numeric offset and a colour string'
				];
			}

			$offset = (float)$stop['offset'];
			// Clamp to 0-1 range
			$offset = max( 0, min( 1, $offset ) );

			// Use ColorValidator for proper color validation and sanitization
			if ( !$this->colorValidator->isSafeColor( $stop['color'] ) ) {
				return [ 'valid' => false, 'error' => 'Gradient stop colour is not a valid colour' ];
			}
			// Safe CSS spellings must survive strict page-owned publication unchanged.
			$color = ColorValidator::isValidColor( $stop['color'] ) ?
				$stop['color'] : $this->colorValidator->sanitizeColor( $stop['color'] );

			$validColors[] = [
				'offset' => $offset,
				'color' => $color
			];
		}

		$validGradient['colors'] = $validColors;

		// Validate angle for linear gradients (optional, 0-360)
		if ( isset( $gradient['angle'] ) && is_numeric( $gradient['angle'] ) ) {
			$angle = (float)$gradient['angle'];
			// Normalize to 0-360 range
			$angle = $angle >= 0 && $angle <= 360 ? $angle : fmod( $angle, 360 );
			if ( $angle < 0 ) {
				$angle += 360;
			}
			$validGradient['angle'] = $angle;
		}

		// Validate radial gradient center (optional, 0-1 for normalized coords)
		if ( isset( $gradient['centerX'] ) && is_numeric( $gradient['centerX'] ) ) {
			$validGradient['centerX'] = max( 0, min( 1, (float)$gradient['centerX'] ) );
		}
		if ( isset( $gradient['centerY'] ) && is_numeric( $gradient['centerY'] ) ) {
			$validGradient['centerY'] = max( 0, min( 1, (float)$gradient['centerY'] ) );
		}
		if ( isset( $gradient['radius'] ) && is_numeric( $gradient['radius'] ) ) {
			// Radius can be 0-1 (normalized) or larger for edge-to-edge
			$validGradient['radius'] = max( 0, min( 2, (float)$gradient['radius'] ) );
		}

		return [ 'valid' => true, 'value' => $validGradient ];
	}

	/**
	 * Validate rich text formatting array
	 *
	 * Rich text is an array of "runs" where each run contains text and optional style overrides.
	 * This enables mixed formatting within a single text layer (e.g., bold and normal text).
	 *
	 * @param array $richText Rich text runs to validate
	 * @return array Validation result with 'valid', 'value' or 'error' keys
	 */
	private function validateRichText( array $richText ): array {
		// Limit number of runs to prevent abuse (100 should be plenty)
		if ( count( $richText ) > 100 ) {
			return [ 'valid' => false, 'error' => 'Too many rich text runs (max 100)' ];
		}

		// Empty array is valid (no rich text)
		if ( count( $richText ) === 0 ) {
			return [ 'valid' => true, 'value' => [] ];
		}

		$validRuns = [];
		$totalLength = 0;
		// Max total text length across all runs
		$maxTotalLength = 50000;

		// Allowed style properties in a run
		$allowedStyles = [
			'fontWeight' => 'string',
			'fontStyle' => 'string',
			'fontSize' => 'numeric',
			'fontFamily' => 'string',
			'color' => 'color',
			'textDecoration' => 'string',
			'backgroundColor' => 'color',
			'textStrokeColor' => 'color',
			'textStrokeWidth' => 'numeric'
		];

		// Allowed values for enum-like style properties
		$styleConstraints = [
			'fontWeight' => [ 'normal', 'bold', 'lighter', 'bolder' ],
			'fontStyle' => [ 'normal', 'italic', 'oblique' ],
			'textDecoration' => [ 'none', 'underline', 'line-through', 'overline' ]
		];

		foreach ( $richText as $run ) {
			// Reject rather than skip: dropping a malformed run silently deletes a
			// span of the user's text while still reporting the save as successful.
			if ( !is_array( $run ) ) {
				return [ 'valid' => false, 'error' => 'Each rich text run must be an object' ];
			}

			// Each run must have a 'text' property
			if ( !isset( $run['text'] ) || !is_string( $run['text'] ) ) {
				return [ 'valid' => false, 'error' => 'Each rich text run must have text' ];
			}

			$text = $run['text'];
			$totalLength += strlen( $text );

			if ( $totalLength > $maxTotalLength ) {
				return [ 'valid' => false, 'error' => 'Total rich text length exceeds limit' ];
			}

			if ( !$this->textSanitizer->isSafeLiteralLayerText( $text ) ) {
				return [ 'valid' => false, 'error' => 'Unsafe or invalid literal text' ];
			}
			$validRun = [ 'text' => $text ];
			if ( array_key_exists( 'fieldRef', $run ) ) {
				if ( !$this->pageFields || !PageFieldText::isField( $run ) ) {
					return [ 'valid' => false, 'error' => 'Invalid page field run' ];
				}
				$validRun['fieldRef'] = $run['fieldRef'];
			}

			// Validate optional style overrides
			if ( isset( $run['style'] ) && is_array( $run['style'] ) ) {
				$validStyle = [];

				foreach ( $run['style'] as $styleProp => $styleValue ) {
					if ( $styleProp === 'link' ) {
						if ( !$this->pageFields || $text === '' ||
							!$this->linkValidator->validate( $styleValue )['valid']
						) {
							return [ 'valid' => false, 'error' => 'Invalid textbox link' ];
						}
						$validStyle['link'] = $styleValue;
						continue;
					}
					if ( !isset( $allowedStyles[$styleProp] ) ) {
						// Skip unknown style properties
						continue;
					}

					$expectedType = $allowedStyles[$styleProp];

					// Validate type
					if ( $expectedType === 'string' && !is_string( $styleValue ) ) {
						continue;
					}
					if ( $expectedType === 'numeric' && !is_numeric( $styleValue ) ) {
						continue;
					}
					if ( $expectedType === 'color' ) {
						if ( !is_string( $styleValue ) ) {
							continue;
						}
						$styleValue = $this->storedColor( $styleValue );
					}

					// Check enum constraints
					if ( isset( $styleConstraints[$styleProp] ) ) {
						if ( !in_array( $styleValue, $styleConstraints[$styleProp], true ) ) {
							continue;
						}
					}

					// Validate numeric ranges
					if ( $styleProp === 'fontSize' ) {
						$styleValue = (float)$styleValue;
						if ( $styleValue < 1 || $styleValue > 1000 ) {
							continue;
						}
					}
					if ( $styleProp === 'textStrokeWidth' ) {
						$styleValue = (float)$styleValue;
						if ( $styleValue < 0 || $styleValue > 20 ) {
							continue;
						}
					}

					$validStyle[$styleProp] = $styleValue;
				}

				// Only include style if it has valid properties
				if ( count( $validStyle ) > 0 ) {
					// Sanitize fontFamily preserving spaces (e.g. "Times New Roman")
					if ( isset( $validStyle['fontFamily'] ) ) {
						$validStyle['fontFamily'] = $this->textSanitizer->sanitizeFontFamily(
							$validStyle['fontFamily']
						);
					}
					$validRun['style'] = $validStyle;
				}
			}

			$validRuns[] = $validRun;
		}

		return [ 'valid' => true, 'value' => $validRuns ];
	}

	/**
	 * A crossed polygon can have zero signed area. Test for a non-collinear
	 * triple instead of summing edge areas. Repeated points remain intact.
	 * @param array $points Validated finite coordinates
	 * @return bool
	 */
	private function hasNonCollinearPoints( array $points ): bool {
		if ( count( $points ) < 3 ) {
			return false;
		}
		$first = $points[0];
		$dx = $dy = 0.0;
		foreach ( $points as $point ) {
			$x = $point['x'] - $first['x'];
			$y = $point['y'] - $first['y'];
			if ( $dx === 0.0 && $dy === 0.0 ) {
				$dx = $x;
				$dy = $y;
			} elseif ( $x * $dy !== $y * $dx ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Perform layer-specific validation
	 *
	 * @param array $layer Validated layer data
	 * @return array Validation result
	 */
	private function validateLayerSpecific( array $layer ): array {
		$type = $layer['type'];

		if ( isset( $layer['freeform'] ) &&
			( $type !== 'path' || !$this->hasNonCollinearPoints( $layer['points'] ?? [] ) )
		) {
			return [ 'valid' => false, 'error' => 'Freeform polygons need three non-collinear points' ];
		}
		$closed = isset( $layer['freeform'] ) ||
			in_array( $type, [ 'rectangle', 'circle', 'ellipse', 'polygon', 'star' ], true );
		$picture = $type === 'image' || $type === 'customShape';
		if ( isset( $layer['hoverOnly'] ) && !$closed ) {
			return [ 'valid' => false, 'error' => 'This hover option requires a closed shape' ];
		}
		$fillable = $closed || $type === 'arrow';
		if ( isset( $layer['hoverFillOpacity'] ) && !$fillable ) {
			return [ 'valid' => false, 'error' => 'Hover fill requires a closed shape or arrow' ];
		}
		if ( isset( $layer['hoverStrokeOpacity'] ) && !$fillable && $type !== 'path' && $type !== 'line' ) {
			return [ 'valid' => false, 'error' => 'Hover stroke requires a shape or line' ];
		}
		if ( isset( $layer['hoverOpacity'] ) && !$picture && !in_array( $type, [
			'text', 'textbox', 'callout', 'arrow', 'marker', 'dimension', 'angleDimension'
		], true ) ) {
			return [ 'valid' => false, 'error' => 'Unsupported layer type for hover opacity' ];
		}
		if ( isset( $layer['revealOnHover'] ) && !$picture ) {
			return [ 'valid' => false, 'error' => 'This hover option requires an image or symbol' ];
		}
		if ( !isset( $layer['link'] ) && !( $closed && isset( $layer['hoverText'] ) ) &&
			( isset( $layer['hoverText'] ) || isset( $layer['hoverOnly'] ) || isset( $layer['revealOnHover'] ) ||
				isset( $layer['hoverOpacity'] ) || isset( $layer['hoverFillOpacity'] ) ||
				isset( $layer['hoverStrokeOpacity'] ) )
		) {
			return [ 'valid' => false, 'error' => 'Hover settings need a link or a closed shape with hover text' ];
		}
		foreach ( $layer['richText'] ?? [] as $run ) {
			if ( isset( $run['style']['link'] ) ) {
				$text = implode( '', array_column( $layer['richText'], 'text' ) );
				if ( $type !== 'textbox' || ( $layer['text'] ?? null ) !== $text ) {
					return [ 'valid' => false, 'error' => 'Linked words require a textbox with matching runs' ];
				}
				break;
			}
		}

		if ( isset( $layer['richText'] ) && array_column( $layer['richText'], 'fieldRef' ) ) {
			if ( !in_array( $type, [ 'text', 'textbox', 'callout' ], true ) ||
				( $layer['text'] ?? null ) !== implode( '', array_column( $layer['richText'], 'text' ) )
			) {
				return [ 'valid' => false, 'error' => 'Page fields require matching text and runs' ];
			}
		}

		switch ( $type ) {
			case 'text':
				if ( !isset( $layer['text'] ) || empty( trim( $layer['text'] ) ) ) {
					return [ 'valid' => false, 'error' => 'Text layer must have text content' ];
				}
				break;

			case 'rectangle':
				if ( !isset( $layer['width'] ) || !isset( $layer['height'] ) ) {
					return [ 'valid' => false, 'error' => "$type layer must have width and height" ];
				}
				break;

			case 'ellipse':
				// Ellipse can be defined with width/height OR radiusX/radiusY
				$hasWidthHeight = isset( $layer['width'] ) && isset( $layer['height'] );
				$hasRadii = isset( $layer['radiusX'] ) && isset( $layer['radiusY'] );
				if ( !$hasWidthHeight && !$hasRadii ) {
					return [
						'valid' => false,
						'error' => 'ellipse layer must have width and height, or radiusX and radiusY'
					];
				}
				break;

			case 'circle':
				if ( !isset( $layer['radius'] ) ) {
					return [ 'valid' => false, 'error' => 'Circle layer must have radius' ];
				}
				break;

			case 'line':
			case 'arrow':
			case 'dimension':
				if ( !isset( $layer['x1'] ) || !isset( $layer['y1'] ) ||
					 !isset( $layer['x2'] ) || !isset( $layer['y2'] ) ) {
					return [ 'valid' => false, 'error' => "$type layer must have x1, y1, x2, y2" ];
				}
				break;

			case 'angleDimension':
				if ( !isset( $layer['cx'] ) || !isset( $layer['cy'] ) ||
					 !isset( $layer['ax'] ) || !isset( $layer['ay'] ) ||
					 !isset( $layer['bx'] ) || !isset( $layer['by'] ) ) {
					return [ 'valid' => false, 'error' => 'angleDimension layer must have cx, cy, ax, ay, bx, by' ];
				}
				break;

			case 'polygon':
				$hasPoints = $this->hasValidPointArray( $layer, 3 );
				$hasParametricDefinition = $this->hasParametricPolygonDefinition( $layer );
				if ( !$hasPoints && !$hasParametricDefinition ) {
					return [
						'valid' => false,
						'error' => 'Polygon layer must include points array or radius/sides definition'
					];
				}
				break;

			case 'star':
				$starPoints = $layer['points'] ?? null;
				if ( !is_numeric( $starPoints ) ) {
					return [ 'valid' => false, 'error' => 'Star layer must define an integer point count' ];
				}

				$starPoints = (int)floor( $starPoints );
				if ( $starPoints < self::MIN_STAR_POINTS || $starPoints > self::MAX_STAR_POINTS ) {
					return [
						'valid' => false,
						'error' => 'Star layer point count must be between ' .
							self::MIN_STAR_POINTS . ' and ' . self::MAX_STAR_POINTS
					];
				}

				$outerRadius = $layer['outerRadius'] ?? $layer['radius'] ?? null;
				if ( $outerRadius === null || $outerRadius <= 0 ) {
					return [ 'valid' => false, 'error' => 'Star layer must define a positive radius or outerRadius' ];
				}
				break;

			case 'path':
				if ( !$this->hasValidPointArray( $layer, 2 ) ) {
					return [ 'valid' => false, 'error' => 'path layer must have points' ];
				}
				break;

			case 'group':
				// Group layers must have a children array (can be empty)
				if ( !isset( $layer['children'] ) ) {
					return [ 'valid' => false, 'error' => 'Group layer must have children array' ];
				}
				if ( !is_array( $layer['children'] ) ) {
					return [ 'valid' => false, 'error' => 'Group children must be an array' ];
				}
				if ( array_key_exists( 'link', $layer ) ) {
					return [ 'valid' => false, 'error' => 'Group layers cannot have a link' ];
				}
				break;

			case 'customShape':
				// Custom shapes require one of: shapeId, shapeData, svg, path, or paths
				$hasShapeId = isset( $layer['shapeId'] ) && !empty( $layer['shapeId'] );
				$hasShapeData = isset( $layer['shapeData'] ) && is_array( $layer['shapeData'] );
				$hasSvg = isset( $layer['svg'] ) && is_string( $layer['svg'] ) && !empty( $layer['svg'] );
				$hasPath = isset( $layer['path'] ) && is_string( $layer['path'] ) && !empty( $layer['path'] );
				$hasPaths = isset( $layer['paths'] ) && is_array( $layer['paths'] );

				if ( !$hasShapeId && !$hasShapeData && !$hasSvg && !$hasPath && !$hasPaths ) {
					return [
						'valid' => false,
						'error' => 'customShape layer must have shapeId, shapeData, svg, path, or paths'
					];
				}
				// Validate embedded shapeData if present
				if ( $hasShapeData ) {
					$shapeDataValidation = $this->validateShapeData( $layer['shapeData'] );
					if ( !$shapeDataValidation['valid'] ) {
						return $shapeDataValidation;
					}
				}
				// Validate SVG string if present (basic XSS prevention)
				if ( $hasSvg ) {
					$svgValidation = $this->validateSvgString( $layer['svg'] );
					if ( !$svgValidation['valid'] ) {
						return $svgValidation;
					}
				}
				// Paths are already structurally validated and normalized in validateArrayProperty().
				break;
		}

		return [ 'valid' => true ];
	}

	/**
	 * Determine if a layer has a usable points array.
	 */
	private function hasValidPointArray( array $layer, int $minPoints ): bool {
		return isset( $layer['points'] )
			&& is_array( $layer['points'] )
			&& count( $layer['points'] ) >= $minPoints;
	}

	/**
	 * Check for parametric polygon definitions (center + radius + sides).
	 */
	private function hasParametricPolygonDefinition( array $layer ): bool {
		if ( !isset( $layer['x'] ) || !isset( $layer['y'] ) ||
			 !isset( $layer['radius'] ) || !isset( $layer['sides'] ) ) {
			return false;
		}

		$radius = (float)$layer['radius'];
		$sides = (int)floor( $layer['sides'] );

		return $radius > 0 && $sides >= 3;
	}

	/**
	 * Get the maximum number of layers allowed
	 *
	 * @return int Maximum layer count
	 */
	public function getMaxLayerCount(): int {
		return $this->config['maxLayers'];
	}

	/**
	 * Get the list of supported layer types
	 *
	 * @return array Supported layer types
	 */
	public function getSupportedLayerTypes(): array {
		return self::SUPPORTED_LAYER_TYPES;
	}

	/**
	 * Check if a layer type is supported
	 *
	 * @param string $type Layer type to check
	 * @return bool True if supported
	 */
	public function isLayerTypeSupported( string $type ): bool {
		return in_array( $type, self::SUPPORTED_LAYER_TYPES, true );
	}

	/**
	 * Validate embedded shape data for customShape layers
	 *
	 * This provides server-side validation of SVG path data to ensure
	 * only safe drawing commands are allowed.
	 *
	 * @param array $shapeData The embedded shape data
	 * @return array Validation result with 'valid' and optionally 'error'
	 */
	private function validateShapeData( array $shapeData ): array {
		// Required: path data
		if ( !isset( $shapeData['path'] ) || !is_string( $shapeData['path'] ) ) {
			return [ 'valid' => false, 'error' => 'shapeData must have a path string' ];
		}

		$path = $shapeData['path'];

		// Path length limit
		if ( strlen( $path ) > 10000 ) {
			return [ 'valid' => false, 'error' => 'Shape path data too long (max 10KB)' ];
		}

		// SECURITY: Strict whitelist of allowed characters in SVG path data
		// Only path commands (M, L, H, V, C, S, Q, T, A, Z) and numbers allowed
		// This makes script injection impossible
		$validPathPattern = '/^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]+$/';
		if ( !preg_match( $validPathPattern, $path ) ) {
			return [ 'valid' => false, 'error' => 'Shape path contains invalid characters' ];
		}

		// Path must start with a move command
		$trimmedPath = ltrim( $path );
		if ( strlen( $trimmedPath ) === 0 || ( $trimmedPath[0] !== 'M' && $trimmedPath[0] !== 'm' ) ) {
			return [ 'valid' => false, 'error' => 'Shape path must start with moveto command' ];
		}

		// Command count limit (prevent DoS via extremely complex paths)
		$commandCount = preg_match_all( '/[MmLlHhVvCcSsQqTtAaZz]/', $path );
		if ( $commandCount > 2000 ) {
			return [ 'valid' => false, 'error' => 'Shape path has too many commands (max 2000)' ];
		}

		// Required: viewBox array
		if ( !isset( $shapeData['viewBox'] ) || !is_array( $shapeData['viewBox'] ) ) {
			return [ 'valid' => false, 'error' => 'shapeData must have a viewBox array' ];
		}

		$viewBox = $shapeData['viewBox'];
		if ( count( $viewBox ) !== 4 ) {
			return [ 'valid' => false, 'error' => 'viewBox must have exactly 4 values' ];
		}

		foreach ( $viewBox as $val ) {
			if ( !is_numeric( $val ) ) {
				return [ 'valid' => false, 'error' => 'viewBox values must be numeric' ];
			}
		}

		// viewBox width and height must be positive
		if ( (float)$viewBox[2] <= 0 || (float)$viewBox[3] <= 0 ) {
			return [ 'valid' => false, 'error' => 'viewBox width and height must be positive' ];
		}

		// Optional: fillRule validation
		if ( isset( $shapeData['fillRule'] ) ) {
			$validFillRules = [ 'nonzero', 'evenodd' ];
			if ( !in_array( $shapeData['fillRule'], $validFillRules, true ) ) {
				return [ 'valid' => false, 'error' => 'Invalid fillRule value' ];
			}
		}

		return [ 'valid' => true ];
	}

	/**
	 * Validate an SVG string for security
	 *
	 * This prevents XSS attacks by rejecting SVGs with:
	 * - Script elements
	 * - Event handlers (onclick, onload, etc.)
	 * - External references (xlink:href to external URLs)
	 * - Data URIs with script content
	 *
	 * @param string $svg The SVG string to validate
	 * @return array Validation result with 'valid' and optionally 'error'
	 */
	private function validateSvgString( string $svg ): array {
		// Length limit (max 100KB for SVG strings)
		if ( strlen( $svg ) > 102400 ) {
			return [ 'valid' => false, 'error' => 'SVG string too long (max 100KB)' ];
		}

		// Must start with <svg and contain closing tag
		$lowerSvg = strtolower( $svg );
		if ( strpos( $lowerSvg, '<svg' ) !== 0 ) {
			return [ 'valid' => false, 'error' => 'SVG must start with <svg element' ];
		}
		if ( strpos( $lowerSvg, '</svg>' ) === false ) {
			return [ 'valid' => false, 'error' => 'SVG must have closing </svg> tag' ];
		}

		// SECURITY: Decode HTML entities to catch bypass attempts like &lt;script&gt; or java&#115;cript:
		$decodedSvg = html_entity_decode( $svg, ENT_QUOTES | ENT_HTML5, 'UTF-8' );

		// SECURITY: Block script elements (check both raw and decoded)
		if ( preg_match( '/<\s*script/i', $svg ) || preg_match( '/<\s*script/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain script elements' ];
		}

		// SECURITY: Block event handlers (on* attributes) - check both versions
		if ( preg_match( '/\s+on\w+\s*=/i', $svg ) || preg_match( '/\s+on\w+\s*=/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain event handlers' ];
		}

		// SECURITY: Block javascript:, vbscript:, and data: URLs (except safe data:image/)
		if ( preg_match( '/javascript\s*:/i', $svg ) || preg_match( '/javascript\s*:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain javascript: URLs' ];
		}
		if ( preg_match( '/vbscript\s*:/i', $svg ) || preg_match( '/vbscript\s*:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain vbscript: URLs' ];
		}

		// SECURITY: Block external references that could leak data - check both versions
		// SVG2 uses plain 'href' (xlink:href is deprecated), so check both forms
		if ( preg_match( '/(?:xlink:)?href\s*=\s*["\']https?:/i', $svg ) ||
			 preg_match( '/(?:xlink:)?href\s*=\s*["\']https?:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain external URLs' ];
		}

		// SECURITY: Block foreignObject which can embed HTML - check both versions
		if ( preg_match( '/<\s*foreignObject/i', $svg ) || preg_match( '/<\s*foreignObject/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain foreignObject elements' ];
		}

		// SECURITY: Block embed, object, iframe, applet (P2-071 fix)
		// These elements can load external resources or execute code
		if ( preg_match( '/<\s*embed/i', $svg ) || preg_match( '/<\s*embed/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain embed elements' ];
		}
		if ( preg_match( '/<\s*object/i', $svg ) || preg_match( '/<\s*object/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain object elements' ];
		}
		if ( preg_match( '/<\s*iframe/i', $svg ) || preg_match( '/<\s*iframe/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain iframe elements' ];
		}
		if ( preg_match( '/<\s*applet/i', $svg ) || preg_match( '/<\s*applet/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain applet elements' ];
		}

		// SECURITY: Block use elements with external references - check both versions
		// SVG2 uses plain 'href' (xlink:href is deprecated), so check both forms
		if ( preg_match( '/<\s*use[^>]+(?:xlink:)?href\s*=\s*["\']https?:/i', $svg ) ||
			 preg_match( '/<\s*use[^>]+(?:xlink:)?href\s*=\s*["\']https?:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG use elements must not reference external URLs' ];
		}

		// SECURITY: Block <style> elements that can contain CSS-based attack vectors
		// CSS expressions, XBL bindings, behaviors, and @import can execute code or exfiltrate data
		if ( preg_match( '/<\s*style/i', $svg ) || preg_match( '/<\s*style/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain style elements' ];
		}

		// SECURITY: Block CSS expression/binding vectors in inline style attributes
		// These can appear in style="..." on any SVG element
		if ( preg_match( '/expression\s*\(/i', $svg ) || preg_match( '/expression\s*\(/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain CSS expressions' ];
		}
		if ( preg_match( '/-moz-binding\s*:/i', $svg ) || preg_match( '/-moz-binding\s*:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain XBL bindings' ];
		}
		if ( preg_match( '/behavior\s*:/i', $svg ) || preg_match( '/behavior\s*:/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain CSS behaviors' ];
		}
		if ( preg_match( '/@import\b/i', $svg ) || preg_match( '/@import\b/i', $decodedSvg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must not contain CSS @import' ];
		}
		if ( !SvgResourceGuard::isSelfContained( $svg ) ) {
			return [ 'valid' => false, 'error' => 'SVG must be self-contained without external resources' ];
		}

		return [ 'valid' => true, 'value' => $svg ];
	}
}
