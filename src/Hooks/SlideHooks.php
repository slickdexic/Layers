<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Logging\StaticLoggerAwareTrait;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\LayerSetIdentity;
use MediaWiki\Extension\Layers\Revision\PageOwnedBinding;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\Extension\Layers\Validation\ColorValidator;
use MediaWiki\Extension\Layers\Validation\SlideCanvasOptions;
use MediaWiki\Extension\Layers\Validation\SlideNameValidator;
use MediaWiki\Html\Html;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\PPFrame;
use MediaWiki\Revision\RevisionRecord;

/**
 * Parser hooks for Slide Mode functionality.
 *
 * This class implements the {{#Slide:}} parser function which allows creating
 * canvas-based visual content without requiring a parent image.
 *
 * USAGE:
 * {{#Slide: SlideName
 *  | canvas = WIDTHxHEIGHT
 *  | noedit
 *  | background = COLOR
 *  | class = CSS_CLASSES
 *  | placeholder = MESSAGE
 *  | layerset = SETNAME
 * }}
 *
 * PARAMETERS:
 * - SlideName: Unique identifier (required)
 * - canvas: Canvas dimensions in pixels, e.g., "800x600" (default: 800x600)
 * - noedit: Hide the edit button (boolean flag, no value needed)
 * - background: Background color, e.g., "#ffffff" or "transparent" (default: #ffffff)
 * - class: Additional CSS classes for the container
 * - placeholder: Text shown when slide is empty
 * - editable: Whether edit button appears - "yes" or "no" (default: yes)
 * - layerset: Named layer set to display (default: "default")
 *
 * @see docs/SLIDE_MODE.md for full specification
 */
class SlideHooks {
	use StaticLoggerAwareTrait;

	/**
	 * Per-parse cache for slide dimension lookups (P2-047).
	 * Prevents unbounded DB queries when a page has many {{#Slide:}} calls.
	 * @var array<string, array|null>
	 */
	private static $slideDimensionCache = [];

	/**
	 * Counter for slide DB queries in the current parse (P2-047).
	 * @var int
	 */
	private static $slideQueryCount = 0;

	/**
	 * Maximum number of DB queries per parse for slide dimensions.
	 * Beyond this limit, getSavedSlideDimensions() returns null.
	 */
	private const MAX_SLIDE_QUERIES_PER_PARSE = 50;

	/**
	 * Whether the query-limit warning has already been emitted this parse.
	 * @var bool
	 */
	private static $slideQueryLimitWarned = false;

	/**
	 * Reset per-parse static state.
	 *
	 * Called via ParserClearState hook to ensure static caches and counters
	 * are cleared between page parses. Essential for long-running processes
	 * like job queues where the same process handles multiple pages.
	 *
	 * @param Parser $parser The parser instance (unused but required by hook signature)
	 * @return bool
	 */
	public static function onParserClearState( Parser $parser ): bool {
		self::$slideDimensionCache = [];
		self::$slideQueryCount = 0;
		self::$slideQueryLimitWarned = false;
		return true;
	}

	/**
	 * Register the #Slide parser function.
	 *
	 * @param Parser $parser The parser instance
	 * @return bool
	 */
	public static function onParserFirstCallInit( Parser $parser ): bool {
		// Check if slides feature is enabled
		$config = MediaWikiServices::getInstance()->getMainConfig();
		if ( !$config->get( 'LayersSlidesEnable' ) ) {
			return true;
		}

		$parser->setFunctionHook(
			LayersConstants::PARSER_FUNCTION_SLIDE,
			[ self::class, 'renderSlide' ],
			Parser::SFH_OBJECT_ARGS
		);

		return true;
	}

	/**
	 * Render a slide canvas.
	 *
	 * @param Parser $parser The parser instance
	 * @param PPFrame $frame The parser frame
	 * @param array $args The function arguments
	 * @return array|string HTML output
	 */
	public static function renderSlide( Parser $parser, PPFrame $frame, array $args ) {
		try {
			return self::doRenderSlide( $parser, $frame, $args );
		} catch ( \Throwable $e ) {
			// Catch all exceptions/errors to prevent breaking page parsing
			self::logError( 'renderSlide fatal error: ' . $e->getMessage() );
			$message = wfMessage( 'layers-slide-error-generic' )->text();
			$html = sprintf(
				'<div class="layers-slide-error">%s</div>',
				htmlspecialchars( $message, ENT_QUOTES, 'UTF-8' )
			);
			return [ $html, 'noparse' => true, 'isHTML' => true ];
		}
	}

	/**
	 * Internal implementation of slide rendering.
	 *
	 * @param Parser $parser The parser instance
	 * @param PPFrame $frame The parser frame
	 * @param array $args The function arguments
	 * @return array|string HTML output
	 */
	private static function doRenderSlide( Parser $parser, PPFrame $frame, array $args ) {
		self::log( 'renderSlide called with ' . count( $args ) . ' args' );

		$config = MediaWikiServices::getInstance()->getMainConfig();

		// Check if slides are enabled
		if ( !$config->get( 'LayersSlidesEnable' ) ) {
			self::log( 'Slides feature is disabled' );
			return self::errorHtml( 'layers-slide-disabled' );
		}

		// Parse arguments
		$orderedOptions = [];
		$params = self::parseArguments( $frame, $args, $orderedOptions );
		$binding = \MediaWiki\Extension\Layers\Revision\PageOwnedBindingOptions::extract( $orderedOptions );
		$target = (string)( $params['name'] ?? '' );
		$named = PageOwnedBinding::parseNamed( $target );
		if ( PageFormsPreview::active( $parser ) ) {
			$label = $named['name'] ?? DrawingName::normalize( $target );
			if ( $label !== null ) {
				$revision = PageFormsPreview::revision( $parser );
				if ( !$revision ) {
					return self::emptyCanvas( $params, $label );
				}
				if ( $binding !== null && !self::hasPreviewSlide( $revision, $binding ) ) {
					return self::emptyCanvas( $params, $label );
				}
			}
		}
		if ( $binding === null ) {
			if ( $named === null && MigrationState::forParser( $parser ) ) {
				// After the migration a bare slide name is this page's drawing; shared slides are never shown.
				$revision = PageFormsPreview::revision( $parser );
				$named = \MediaWiki\Extension\Layers\Revision\PageOwnedBinding::parseNamed(
					( $revision ? $revision->getPageId() : 0 ) . ':' . trim( (string)( $params['name'] ?? '' ) ) );
			}
			if ( $named !== null ) {
				if ( is_string( $params['layerset'] ?? null ) && $frame->isTemplate() &&
					MigrationState::forParser( $parser ) &&
					!str_contains( $params['name'], ':' ) ) {
					return self::templateSlide( $parser, $params, $orderedOptions, $named );
				}
				try {
					$binding = BoundSlideHooks::named( $parser, $named, 'slide', null );
				} catch ( \DomainException $error ) {
					if ( PageFormsPreview::active( $parser ) ) {
						return self::emptyCanvas( $params, $named['name'] );
					}
					if ( CreationOverlayControls::isNativeFragment( $parser ) ) {
						$missing = CreationOverlayControls::missingNativeSlide(
							$parser, $named, $target, $orderedOptions );
					} else {
						$token = isset( $params['layerscreation'] ) ? (string)$params['layerscreation'] : null;
						$missing = CreationOverlayControls::missing( $parser, $named, 'slide', null, $token );
					}
					if ( $missing === false ) {
						throw $error;
					}
					return self::emptySlide( $params, $named['name'], $missing, self::canvasOptions( $params ) );
				}
			}
		}
		if ( $binding !== null ) {
			return self::boundSlide( $parser, $binding, $params, (string)( $params['name'] ?? '' ) );
		}
		BoundSlideHooks::noteSharedSlide( $parser );
		self::log( 'Parsed params: ' . json_encode( array_keys( $params ) ) );

		// Validate slide name (first positional argument)
		$slideName = $params['name'] ?? '';
		if ( $slideName === '' ) {
			return self::errorHtml( 'layers-slide-name-required' );
		}

		$validator = new SlideNameValidator();
		if ( !$validator->isValid( $slideName ) ) {
			return self::errorHtml( 'layers-slide-invalid-name' );
		}

		// Determine layer set name early (needed for fetching saved dimensions).
		// Empty means "whichever set this slide saved most recently"; slide set
		// names are user-defined and no particular name is assumed to exist.
		$layerSetName = SetNameResolver::isSpecificName( $params['layerset'] ?? null )
			? (string)$params['layerset']
			: '';
		ShownLayerSets::note( $parser, ShownLayerSets::SLIDE, $slideName, $layerSetName );

		// Parse canvas dimensions
		// Priority: explicit canvas= param > saved dimensions from DB > config defaults
		$canvasWidth = (int)$config->get( 'LayersSlideDefaultWidth' );
		$canvasHeight = (int)$config->get( 'LayersSlideDefaultHeight' );

		// Ensure minimum dimensions (fallback if config is missing/invalid)
		if ( $canvasWidth <= 0 ) {
			$canvasWidth = 800;
		}
		if ( $canvasHeight <= 0 ) {
			$canvasHeight = 600;
		}

		if ( !empty( $params['canvas'] ) ) {
			// Explicit canvas= param takes priority
			$dimensions = self::parseCanvasDimensions( $params['canvas'], $config );
			if ( $dimensions ) {
				$canvasWidth = $dimensions['width'];
				$canvasHeight = $dimensions['height'];
			}
		} else {
			// No explicit canvas param - try to get saved dimensions from database
			$savedDimensions = self::getSavedSlideDimensions( $slideName, $layerSetName );
			if ( $savedDimensions ) {
				$canvasWidth = $savedDimensions['width'];
				$canvasHeight = $savedDimensions['height'];
				self::log( 'Using saved canvas dimensions from DB: ' .
					$canvasWidth . 'x' . $canvasHeight );
			}
		}

		// Parse display size (how the slide appears on the page)
		// If not specified, display at canvas size
		// If specified, scale to fit within bounds while preserving aspect ratio
		$displayWidth = $canvasWidth;
		$displayHeight = $canvasHeight;

		if ( !empty( $params['size'] ) ) {
			$sizeConstraints = self::parseCanvasDimensions( $params['size'], $config );
			if ( $sizeConstraints ) {
				// Calculate scaled dimensions that fit within constraints while preserving aspect ratio
				$scaled = self::calculateScaledDimensions(
					$canvasWidth,
					$canvasHeight,
					$sizeConstraints['width'],
					$sizeConstraints['height']
				);
				$displayWidth = $scaled['width'];
				$displayHeight = $scaled['height'];
			}
		}

		// Parse noedit flag (hides edit button in overlay)
		$noEdit = isset( $params['noedit'] );

		// Parse background color
		$backgroundColor = $config->get( 'LayersSlideDefaultBackground' );
		if ( !empty( $params['background'] ) ) {
			$bgValue = trim( $params['background'] );
			if ( self::isValidColor( $bgValue ) ) {
				$backgroundColor = $bgValue;
			}
		}

		// Parse other options
		$cssClasses = [];
		if ( !empty( $params['class'] ) ) {
			// Sanitize CSS class names
			$cssClasses = self::sanitizeCssClasses( $params['class'] );
		}

		$placeholder = $params['placeholder'] ?? '';

		// $layerSetName was already set above (needed for fetching saved dimensions)

		// NOTE: We cannot reliably check user permissions during parsing because
		// MediaWiki's parser cache means parsing often runs as anonymous user.
		// Instead, we always render the edit button container and let the
		// JavaScript/viewer check permissions client-side using mw.config.
		// The 'noedit' flag from wikitext controls whether the edit button appears.
		$canEdit = !$noEdit;

		self::log( 'Rendering slide: ' . $slideName . ', noedit=' . ( $noEdit ? 'true' : 'false' ) .
			', layerset=' . $layerSetName . ', canvas=' . $canvasWidth . 'x' . $canvasHeight .
			', display=' . $displayWidth . 'x' . $displayHeight );

		// Build the HTML output
		$html = self::buildSlideHtml(
			$slideName,
			$canvasWidth,
			$canvasHeight,
			$displayWidth,
			$displayHeight,
			$backgroundColor,
			$cssClasses,
			$placeholder,
			$canEdit,
			$layerSetName
		);

		// Add ResourceLoader modules
		WikitextHooks::registerViewer( $parser );

		self::log( 'Slide HTML generated, length=' . strlen( $html ) );

		// Return raw HTML (no further parsing)
		return [ $html, 'noparse' => true, 'isHTML' => true ];
	}

	/** Render an unpainted canvas, optionally with the existing creation controls. */
	private static function emptySlide( array $params, string $label, ?array $missing, array $canvas = [] ): array {
		$config = MediaWikiServices::getInstance()->getMainConfig();
		$width = max( 1, min( DocumentSchema::MAX_DIMENSION,
			(int)$config->get( 'LayersSlideDefaultWidth' ) ) );
		$height = max( 1, min( DocumentSchema::MAX_DIMENSION,
			(int)$config->get( 'LayersSlideDefaultHeight' ) ) );
		$width = $canvas['width'] ?? $width;
		$height = $canvas['height'] ?? $height;
		if ( !empty( $params['size'] ) ) {
			$size = self::parseCanvasDimensions( $params['size'], $config );
			if ( $size ) {
				$display = self::calculateScaledDimensions(
					$width, $height, $size['width'], $size['height'] );
				$width = $display['width'];
				$height = $display['height'];
			}
		}
		$background = $canvas['backgroundColor'] ?? (string)$config->get( 'LayersSlideDefaultBackground' );
		$background = ColorValidator::isValidColor( $background ) ? $background : '#ffffff';
		$html = Html::element( 'div', [ 'class' => $missing ? 'layers-creation-slide' : null,
			'data-layers-creation' => $missing['creation'] ?? null,
			'data-layers-noedit' => ( $missing['noEdit'] ?? false ) ? '1' : null,
			'role' => 'img', 'aria-label' => $label,
			'style' => "width:{$width}px;max-width:100%;aspect-ratio:{$width}/{$height};" .
				"background:$background" ] );
		return [ $html, 'noparse' => true, 'isHTML' => true ];
	}

	/** Select a saved template slide by its stable slide/set identity, retaining old title-based slides. */
	private static function templateSlide( Parser $parser, array $params, array $options, array $named ): array {
		$title = $named['name'];
		$value = trim( (string)$params['layerset'] );
		$plain = $value === '' || SetNameResolver::isHideIntent( $value );
		$label = $plain || SetNameResolver::isShowIntent( $value ) ? $title : DrawingName::normalize( $value );
		if ( $label === null ) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		$surfaces = BoundSlideHooks::pageDrawings( $parser );
		$id = LayerSetIdentity::templateSlideId( $title, $label, PageFormsPreview::revision( $parser )->getId() );
		$saved = PageOwnedBinding::resolveNamed( $named, $surfaces, 'slide', null ) ??
			PageOwnedBinding::resolveNamed( [ 'name' => $label,
				'slideScope' => LayerSetIdentity::templateSlideScope( $id ) ], $surfaces, 'slide', null );
		if ( $saved !== null ) {
			return self::boundSlide( $parser, [ 'pageId' => $named['pageId'], 'surfaceId' => $saved ],
				$params, $label, $plain );
		}
		if ( PageFormsPreview::active( $parser ) ) {
			return self::emptyCanvas( $params, $label );
		}
		$canvas = self::canvasOptions( $params );
		$missing = null;
		if ( !$plain ) {
			$create = [ 'pageId' => $named['pageId'], 'name' => $label ];
			if ( CreationOverlayControls::isNativeFragment( $parser ) ) {
				$missing = CreationOverlayControls::missingNativeSlide(
					$parser, $create, $title, $options, $id, $canvas ) ?: null;
			} else {
				$token = CreationOverlayControls::slideToken( $parser, $title, $id, $options, $canvas );
				$missing = CreationOverlayControls::missing( $parser, $create, 'slide', null, $token ) ?: null;
			}
		}
		return self::emptySlide( $params, $label, $missing, $canvas );
	}

	/** An opaque preview binding must identify a slide in the verified base. */
	private static function hasPreviewSlide( RevisionRecord $revision, array $binding ): bool {
		if ( $revision->getPageId() !== $binding['pageId'] ) {
			return false;
		}
		try {
			$surfaces = BoundSlideHooks::pageDrawingsForRevision( $revision );
		} catch ( \DomainException $e ) {
			return false;
		}
		return ( array_column( $surfaces, 'kind', 'id' )[$binding['surfaceId']] ?? null ) === 'slide';
	}

	private static function boundSlide( Parser $parser, array $binding, array $params, string $label,
		bool $plain = false
	): array {
		$preview = PageFormsPreview::active( $parser );
		if ( $preview ) {
			$label = PageOwnedBinding::parseNamed( $label )['name'] ?? $label;
		}
		return BoundSlideHooks::placeholder( $parser, $binding, $preview || isset( $params['noedit'] ), $plain,
			$preview ? self::emptyCanvas( $params, $label )[0] : null );
	}

	private static function emptyCanvas( array $params, string $label ): array {
		return self::emptySlide( $params, $label, null, self::canvasOptions( $params ) );
	}

	private static function canvasOptions( array $params ): array {
		$config = MediaWikiServices::getInstance()->getMainConfig();
		return SlideCanvasOptions::fromValues( (string)( $params['canvas'] ?? '' ),
			(string)( $params['background'] ?? '' ), (int)$config->get( 'LayersSlideMaxWidth' ),
			(int)$config->get( 'LayersSlideMaxHeight' ) );
	}

	/**
	 * Parse function arguments into a key-value array.
	 *
	 * @param PPFrame $frame The parser frame
	 * @param array $args Raw arguments
	 * @return array Parsed parameters
	 */
	private static function parseArguments( PPFrame $frame, array $args, array &$orderedOptions = [] ): array {
		$params = [];

		foreach ( $args as $i => $arg ) {
			$expanded = trim( $frame->expand( $arg ) );

			if ( $i === 0 ) {
				// First argument is the slide name
				$params['name'] = $expanded;
				continue;
			}

			// Parse key=value pairs
			$orderedOptions[] = $expanded;
			$equalsPos = strpos( $expanded, '=' );
			if ( $equalsPos !== false ) {
				$key = strtolower( trim( substr( $expanded, 0, $equalsPos ) ) );
				$value = trim( substr( $expanded, $equalsPos + 1 ) );
				$params[$key] = $value;
			} else {
				// Bare flag (no value) — e.g., "noedit"
				$flag = strtolower( $expanded );
				if ( $flag !== '' ) {
					$params[$flag] = true;
				}
			}
		}

		return $params;
	}

	/**
	 * Parse canvas dimension string into width and height.
	 *
	 * @param string $dimensionStr Dimension string (e.g., "800x600")
	 * @param \MediaWiki\Config\Config $config MediaWiki config
	 * @return array|null Array with 'width' and 'height', or null if invalid
	 */
	private static function parseCanvasDimensions( string $dimensionStr, $config ): ?array {
		return SlideCanvasOptions::dimensions( $dimensionStr, (int)$config->get( 'LayersSlideMaxWidth' ),
			(int)$config->get( 'LayersSlideMaxHeight' ) );
	}

	/**
	 * Validate a color value.
	 *
	 * @param string $color Color string
	 * @return bool True if valid
	 */
	private static function isValidColor( string $color ): bool {
		return ColorValidator::isValidColor( $color );
	}

	/**
	 * Get saved canvas dimensions for a slide from the database.
	 *
	 * @param string $slideName The slide name
	 * @param string $layerSetName The layer set name, or '' for the most recent set
	 * @return array|null Array with 'width' and 'height' keys, or null if not found
	 */
	private static function getSavedSlideDimensions( string $slideName, string $layerSetName ): ?array {
		// Check per-parse cache first (P2-047)
		$cacheKey = $slideName . '|' . $layerSetName;
		if ( array_key_exists( $cacheKey, self::$slideDimensionCache ) ) {
			return self::$slideDimensionCache[$cacheKey];
		}

		// Enforce per-parse query limit to prevent DoS via many {{#Slide:}} calls.
		// Past the cap slides render at config defaults instead of their saved size,
		// so this warns rather than logging at info: it is a visible correctness
		// degradation, and at info level nobody could tell why the page looked wrong.
		if ( self::$slideQueryCount >= self::MAX_SLIDE_QUERIES_PER_PARSE ) {
			if ( !self::$slideQueryLimitWarned ) {
				self::$slideQueryLimitWarned = true;
				self::logWarning(
					'Slide dimension query limit reached; further slides on this page ' .
						'will render at configured default dimensions',
					[ 'limit' => self::MAX_SLIDE_QUERIES_PER_PARSE, 'slide' => $slideName ]
				);
			}
			return null;
		}

		try {
			self::$slideQueryCount++;
			$db = MediaWikiServices::getInstance()->getService( 'LayersDatabase' );
			$imgName = LayersConstants::SLIDE_PREFIX . $slideName;

			// Use TYPE_SLIDE as sha1 for slides (consistent with save logic)
			$layerSet = $layerSetName !== ''
				? $db->getLayerSetByName( $imgName, LayersConstants::TYPE_SLIDE, $layerSetName )
				: $db->getLatestLayerSet( $imgName, LayersConstants::TYPE_SLIDE );

			if ( $layerSet && isset( $layerSet['data'] ) ) {
				$data = $layerSet['data'];
				// Canvas dimensions are stored inside the data object
				// Check for valid positive dimensions (must be > 0 to prevent division by zero)
				$width = isset( $data['canvasWidth'] ) ? (int)$data['canvasWidth'] : 0;
				$height = isset( $data['canvasHeight'] ) ? (int)$data['canvasHeight'] : 0;
				if ( $width > 0 && $height > 0 ) {
					$result = [
						'width' => $width,
						'height' => $height
					];
					self::$slideDimensionCache[$cacheKey] = $result;
					return $result;
				}
			}
		} catch ( \Throwable $e ) {
			// Catch all throwables (Error and Exception) to prevent parser breakage
			self::log( 'Error fetching slide dimensions: ' . $e->getMessage() );
		}

		self::$slideDimensionCache[$cacheKey] = null;
		return null;
	}

	/**
	 * Sanitize CSS class names.
	 *
	 * @param string $classStr Space-separated class names
	 * @return array Valid CSS class names
	 */
	private static function sanitizeCssClasses( string $classStr ): array {
		$classes = preg_split( '/\s+/', $classStr, -1, PREG_SPLIT_NO_EMPTY );
		$valid = [];

		foreach ( $classes as $class ) {
			// Allow alphanumeric, hyphens, and underscores
			if ( preg_match( '/^[a-zA-Z][a-zA-Z0-9_-]*$/', $class ) ) {
				$valid[] = htmlspecialchars( $class, ENT_QUOTES, 'UTF-8' );
			}
		}

		return $valid;
	}

	/**
	 * Build the HTML for a slide container.
	 *
	 * @param string $slideName Slide identifier
	 * @param int $canvasWidth Canvas width in pixels (editor working size)
	 * @param int $canvasHeight Canvas height in pixels (editor working size)
	 * @param int $displayWidth Display width in pixels (how it appears on page)
	 * @param int $displayHeight Display height in pixels (how it appears on page)
	 * @param string $backgroundColor Background color
	 * @param array $cssClasses Additional CSS classes
	 * @param string $placeholder Placeholder text
	 * @param bool $canEdit Whether user can edit (noedit flag not set)
	 * @param string $layerSetName Named layer set
	 * @return string HTML output
	 */
	private static function buildSlideHtml(
		string $slideName,
		int $canvasWidth,
		int $canvasHeight,
		int $displayWidth,
		int $displayHeight,
		string $backgroundColor,
		array $cssClasses,
		string $placeholder,
		bool $canEdit,
		string $layerSetName
	): string {
		// Build CSS classes
		$allClasses = array_merge(
			[ 'layers-slide-container' ],
			$cssClasses
		);

		$classAttr = htmlspecialchars( implode( ' ', $allClasses ), ENT_QUOTES, 'UTF-8' );
		$slideNameAttr = htmlspecialchars( $slideName, ENT_QUOTES, 'UTF-8' );
		$bgColorAttr = htmlspecialchars( $backgroundColor, ENT_QUOTES, 'UTF-8' );
		$placeholderAttr = htmlspecialchars( $placeholder, ENT_QUOTES, 'UTF-8' );
		$layerSetAttr = htmlspecialchars( $layerSetName, ENT_QUOTES, 'UTF-8' );

		// Inline style for DISPLAY dimensions (how slide appears on page) and background
		$bgStyle = $backgroundColor === 'transparent'
			? 'background: transparent; background-image: url(data:image/svg+xml,' .
			  'base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiI+' .
			  'PHJlY3Qgd2lkdGg9IjgiIGhlaWdodD0iOCIgZmlsbD0iI2NjYyIvPjxyZWN0IHg9IjgiIHk9IjgiIHdpZHRoPSI4' .
			  'IiBoZWlnaHQ9IjgiIGZpbGw9IiNjY2MiLz48L3N2Zz4=);'
			: "background-color: {$backgroundColor};";

		// Use DISPLAY dimensions for the visible container size
		$style = "width: {$displayWidth}px; height: {$displayHeight}px; {$bgStyle}";

		// Build data attributes
		// Calculate the scale factor for the renderer
		// This is the ratio between display size and canvas size
		// Guard against division by zero (defensive - should not happen with valid data)
		$scale = ( $canvasWidth > 0 ) ? ( $displayWidth / $canvasWidth ) : 1.0;

		$dataAttrs = sprintf(
			'data-slide-name="%s" data-canvas-width="%d" data-canvas-height="%d" ' .
			'data-display-width="%d" data-display-height="%d" data-display-scale="%s" ' .
			'data-background="%s" data-layerset="%s" data-editable="%s"',
			$slideNameAttr,
			$canvasWidth,
			$canvasHeight,
			$displayWidth,
			$displayHeight,
			number_format( $scale, 4, '.', '' ),
			$bgColorAttr,
			$layerSetAttr,
			$canEdit ? 'true' : 'false'
		);

		// Build inner content (canvas placeholder)
		$innerContent = '<canvas class="layers-slide-canvas"></canvas>';

		// Add placeholder if set
		if ( $placeholder !== '' ) {
			$innerContent .= sprintf(
				'<div class="layers-slide-placeholder">%s</div>',
				$placeholderAttr
			);
		}

		// Note: Edit/view overlay buttons are created by JavaScript (ViewerManager.setupSlideOverlay)
		// This ensures consistent behavior and permission checking client-side.
		// We only need to pass data-editable attribute for JS to know if editing is allowed.

		// Assemble final HTML
		return sprintf(
			'<div class="%s" style="%s" %s>%s</div>',
			$classAttr,
			htmlspecialchars( $style, ENT_QUOTES, 'UTF-8' ),
			$dataAttrs,
			$innerContent
		);
	}

	/**
	 * Calculate scaled dimensions that fit within a bounding box while preserving aspect ratio.
	 *
	 * Similar to how MediaWiki thumbnail sizing works - fits within the constraint box
	 * without exceeding either dimension, preserving the original aspect ratio.
	 *
	 * @param int $sourceWidth Original width (canvas width)
	 * @param int $sourceHeight Original height (canvas height)
	 * @param int $maxWidth Maximum allowed width
	 * @param int $maxHeight Maximum allowed height
	 * @return array Array with 'width' and 'height'
	 */
	private static function calculateScaledDimensions(
		int $sourceWidth,
		int $sourceHeight,
		int $maxWidth,
		int $maxHeight
	): array {
		// Handle edge cases
		if ( $sourceWidth <= 0 || $sourceHeight <= 0 ) {
			return [ 'width' => $maxWidth, 'height' => $maxHeight ];
		}

		$aspectRatio = $sourceWidth / $sourceHeight;

		// Calculate dimensions that fit within the bounding box
		// Try fitting by width first
		$scaledWidth = $maxWidth;
		$scaledHeight = (int)round( $maxWidth / $aspectRatio );

		// If height exceeds max, fit by height instead
		if ( $scaledHeight > $maxHeight ) {
			$scaledHeight = $maxHeight;
			$scaledWidth = (int)round( $maxHeight * $aspectRatio );
		}

		return [ 'width' => $scaledWidth, 'height' => $scaledHeight ];
	}

	/**
	 * Generate error HTML output.
	 *
	 * @param string $messageKey i18n message key
	 * @return array Parser function return value
	 */
	private static function errorHtml( string $messageKey ): array {
		$message = wfMessage( $messageKey )->text();
		$html = sprintf(
			'<div class="layers-slide-error">%s</div>',
			htmlspecialchars( $message, ENT_QUOTES, 'UTF-8' )
		);
		return [ $html, 'noparse' => true, 'isHTML' => true ];
	}
}
