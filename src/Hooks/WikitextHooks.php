<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Cargo\PageOwnedCargoStore;
use MediaWiki\Extension\Layers\Hooks\Processors\ImageLinkProcessor;
use MediaWiki\Extension\Layers\Hooks\Processors\LayeredFileRenderer;
use MediaWiki\Extension\Layers\Hooks\Processors\LayerInjector;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersHtmlInjector;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersParamExtractor;
use MediaWiki\Extension\Layers\Hooks\Processors\ThumbnailProcessor;
use MediaWiki\Extension\Layers\Logging\StaticLoggerAwareTrait;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor;
use MediaWiki\Extension\Layers\Parsoid\NativeGalleryHints;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\ExpandedFileOptions;
use MediaWiki\Extension\Layers\Revision\PageOwnedBindingOptions;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Title\Title;

class WikitextHooks {
	/** RevisionOutputCache hashes every cache-varying option and has no rejection hook. */
	public const LEGACY_CACHE_EPOCH_OPTION = 'layersLegacyCacheEpoch';

	/**
	 * Keep independent reasons for loading the viewer across cached and nested parses.
	 * A direct embed or slide retains its ordinary page-wide scan in either parse order.
	 *
	 * @param Parser $parser
	 * @param bool $gallery
	 */
	public static function registerViewer( $parser, bool $gallery = false ): void {
		$output = $parser->getOutput();
		$output->addModules( [ 'ext.layers' ] );
		if ( $output instanceof \MediaWiki\Parser\ParserOutput ) {
			$output->appendJsConfigVar( 'wgLayersViewerSources', $gallery ? 'gallery' : 'embed' );
		}
	}

	/**
	 * Parser cache entries differ before and after the migration, because bare names change meaning.
	 * @param array &$defaults
	 * @param array &$inCacheKey
	 * @param array &$lazyLoad
	 */
	public static function onParserOptionsRegister( &$defaults, &$inCacheKey, &$lazyLoad ): void {
		// A request-local witness, used only on non-cacheable submitted previews.
		$defaults[PageFormsPreview::PARSER_OPTION] = null;
		$defaults[MigrationState::PARSER_OPTION] = null;
		$inCacheKey[MigrationState::PARSER_OPTION] = true;
		$lazyLoad[MigrationState::PARSER_OPTION] = [ MigrationState::class, 'parserOptionValue' ];
		// A non-canonical lazy value separates historical parse output containing private
		// exact-row data. Do not store it as the canonical default: defaults are omitted
		// from MediaWiki's parser options hash.
		$defaults[self::LEGACY_CACHE_EPOCH_OPTION] = null;
		$inCacheKey[self::LEGACY_CACHE_EPOCH_OPTION] = true;
		$lazyLoad[self::LEGACY_CACHE_EPOCH_OPTION] = static fn (): int => 2;
	}

	/**
	 * @param Parser $parser
	 * @param string $filename DB key of the embedded file
	 * @param string $value Bare layerset= value
	 * @return string|null `<pageId>:<name>` of this page's drawing, or null when the value can name none
	 */
	private static function ownDrawingReference( Parser $parser, string $filename, string $value ): ?string {
		$revision = PageFormsPreview::revision( $parser );
		$pageId = $revision ? $revision->getPageId() : 0;
		if ( $pageId <= 0 || str_starts_with( $value, 'id:' ) ) {
			return null;
		}
		if ( MigrationState::forParser( $parser ) && strtolower( trim( $value ) ) === 'on' ) {
			$name = BoundSlideHooks::drawingOfFileNamed( $parser, 'File:' . $filename, 'Default' );
		} else {
			$name = SetNameResolver::isShowIntent( $value ) ?
				BoundSlideHooks::onlyDrawingOf( $parser, 'File:' . $filename ) :
				BoundSlideHooks::drawingOfFileNamed( $parser, 'File:' . $filename,
					trim( (string)preg_replace( '/^name:/', '', $value ) ) );
		}
		return $name === null || $name === '' ? null : $pageId . ':' . $name;
	}

	use StaticLoggerAwareTrait;

	/**
	 * Singleton instance of ImageLinkProcessor
	 * @var ImageLinkProcessor|null
	 */
	private static ?ImageLinkProcessor $imageLinkProcessor = null;

	/**
	 * Singleton instance of ThumbnailProcessor
	 * @var ThumbnailProcessor|null
	 */
	private static ?ThumbnailProcessor $thumbnailProcessor = null;

	/**
	 * Singleton instance of LayersHtmlInjector
	 * @var LayersHtmlInjector|null
	 */
	private static ?LayersHtmlInjector $htmlInjector = null;

	/**
	 * Singleton instance of LayersParamExtractor
	 * @var LayersParamExtractor|null
	 */
	private static ?LayersParamExtractor $paramExtractor = null;

	/**
	 * Singleton instance of LayeredFileRenderer
	 * @var LayeredFileRenderer|null
	 */
	private static ?LayeredFileRenderer $layeredFileRenderer = null;

	/**
	 * Singleton instance of LayerInjector
	 * @var LayerInjector|null
	 */
	private static ?LayerInjector $layerInjector = null;

	/**
	 * Get HTML injector instance (lazy singleton)
	 *
	 * @return LayersHtmlInjector
	 */
	private static function getHtmlInjector(): LayersHtmlInjector {
		if ( self::$htmlInjector === null ) {
			self::$htmlInjector = new LayersHtmlInjector();
		}
		return self::$htmlInjector;
	}

	/**
	 * Get parameter extractor instance (lazy singleton)
	 *
	 * @return LayersParamExtractor
	 */
	private static function getParamExtractor(): LayersParamExtractor {
		if ( self::$paramExtractor === null ) {
			self::$paramExtractor = new LayersParamExtractor();
		}
		return self::$paramExtractor;
	}

	/**
	 * Get layered file renderer instance (lazy singleton)
	 *
	 * @return LayeredFileRenderer
	 */
	private static function getLayeredFileRenderer(): LayeredFileRenderer {
		if ( self::$layeredFileRenderer === null ) {
			self::$layeredFileRenderer = new LayeredFileRenderer(
				self::getLogger()
			);
		}
		return self::$layeredFileRenderer;
	}

	/**
	 * Get layer injector instance (lazy singleton)
	 *
	 * @return LayerInjector
	 */
	private static function getLayerInjector(): LayerInjector {
		if ( self::$layerInjector === null ) {
			self::$layerInjector = new LayerInjector(
				self::getLogger()
			);
		}
		return self::$layerInjector;
	}

	/**
	 * Get image link processor instance (lazy singleton)
	 *
	 * @return ImageLinkProcessor
	 */
	private static function getImageLinkProcessor(): ImageLinkProcessor {
		if ( self::$imageLinkProcessor === null ) {
			self::$imageLinkProcessor = new ImageLinkProcessor(
				self::getHtmlInjector(),
				self::getParamExtractor()
			);
		}
		return self::$imageLinkProcessor;
	}

	/**
	 * Get thumbnail processor instance (lazy singleton)
	 *
	 * @return ThumbnailProcessor
	 */
	private static function getThumbnailProcessor(): ThumbnailProcessor {
		if ( self::$thumbnailProcessor === null ) {
			self::$thumbnailProcessor = new ThumbnailProcessor(
				self::getParamExtractor()
			);
		}
		return self::$thumbnailProcessor;
	}

	/**
	 * Track if any image on the current page has layers enabled
	 * @var bool
	 */
	private static $pageHasLayers = false;

	/**
	 * Queue of set names per filename detected from wikitext (in order of appearance)
	 * e.g. ['ImageTest02.jpg' => ['Paul', 'default', 'anatomy']]
	 * This allows multiple instances of the same image with different layer sets
	 * @var array<string, array<string>>
	 */
	private static $fileSetNames = [];

	/**
	 * Counter tracking how many times each file has been rendered
	 * Used to match render calls to their corresponding set name in the queue
	 * @var array<string, int>
	 */
	private static $fileRenderCount = [];

	/**
	 * Per-filename pending render counter set by onParserMakeImageParams for each
	 * [[File:...]] occurrence. onThumbnailBeforeProduceHTML consumes one count per
	 * render when it fires and, if consumed, uses the queue to look up the layer set.
	 *
	 * A counter is required instead of a boolean because parse and render phases can
	 * be decoupled in some code paths; multiple onParserMakeImageParams calls may happen
	 * before one or more ThumbnailBeforeProduceHTML calls.
	 *
	 * @var array<string, int>
	 */
	private static array $pendingRender = [];

	/** @var array<string,string> Compatibility hints registered without a parser, keyed by DB key. */
	private static array $galleryHints = [];

	/** @var \WeakMap<Parser,array<string,string>>|null Explicit helpers belong to their own parse. */
	private static ?\WeakMap $parserHints = null;

	/** @var \WeakMap<Parser, \stdClass>|null Gallery state, keyed by actual parser. */
	private static ?\WeakMap $galleryStates = null;

	/** @var int Nesting depth of native and Cargo galleries */
	private static int $galleryDepth = 0;

	/** @var \WeakMap<Parser, \Closure>|null The wrapper installed on each live parser. */
	private static ?\WeakMap $wrappedParsers = null;

	/** @var \WeakMap<\Closure, callable|null>|null Previous callbacks, including inherited clone wrappers. */
	private static ?\WeakMap $galleryCallbacks = null;

	/**
	 * The parse that is fetching each file, by DB key. Core's galleries (native and Cargo's) run
	 * BeforeParserFetchFileAndTitle just before rendering each image, so a gallery thumbnail can find the page
	 * it belongs to. Renders outside a parse (category galleries, special pages) find none.
	 * @var array<string, Parser>
	 */
	private static array $fetchingParsers = [];

	/**
	 * Queue of layerslink values per filename detected from wikitext (in order of appearance)
	 * e.g. ['ImageTest02.jpg' => ['editor', null, 'viewer']]
	 * @var array<string, array<string|null>>
	 */
	private static $fileLinkTypes = [];

	/**
	 * Page-owned selectors in occurrence order: admitted identity, deferred named/parser pair,
	 * false when refused, null when absent.
	 * @var array<string, array<array|false|null>>
	 */
	private static array $fileBindings = [];

	/** @var array<string, array> Occurrence staged by core's image hook for thumbnail output */
	private static array $fileRenderParams = [];

	/**
	 * Fallback set-name queue populated by onParserMakeImageParams (indexed by render position).
	 * Used for template-embedded [[File:...|layerset=...]] references that onParserBeforeInternalParse
	 * cannot see because they exist inside templates not yet expanded when that hook fires.
	 * getFileParamsForRender falls back to this when the primary $fileSetNames queue has no entry.
	 * @var array<string, array<int, string>>
	 */
	private static array $fileParamLayerset = [];

	/**
	 * Counter tracking how many times onParserMakeImageParams has fired for each file
	 * during the current page parse. Used to correctly index into $fileParamLayerset.
	 *
	 * This is separate from $fileRenderCount because in PageForms multi-instance templates
	 * ALL onParserMakeImageParams calls happen during the parse phase, BEFORE any
	 * onThumbnailBeforeProduceHTML calls in the render phase. Using $fileRenderCount
	 * as the write index would cause all N instances to overwrite index 0.
	 * @var array<string, int>
	 */
	private static array $fileParseCount = [];

	/**
	 * Hook: ParserClearState
	 *
	 * Fires at the start of every Parser::parse(), which is the only reliable
	 * per-parse boundary. The previous REQUEST_TIME_FLOAT heuristic could not
	 * detect one: under CLI and the job queue REQUEST_TIME_FLOAT is unset, so it
	 * compared 0.0 against an initial 0.0 and never fired at all, letting one
	 * page's queued set names leak into the next page the process parsed — and
	 * that wrong overlay was then written to the parser cache.
	 *
	 * @param mixed $parser Parser starting a new parse
	 * @return bool
	 */
	public static function onParserClearState( $parser ): bool {
		// Formatting file sizes may start a different parse between gallery cards.
		if ( $parser instanceof Parser && self::$parserHints !== null ) {
			unset( self::$parserHints[$parser] );
		}
		self::resetParseState();
		return true;
	}

	/**
	 * Clear all per-parse queues and counters.
	 *
	 * Deliberately does not touch the processor singletons, which are stateless
	 * and safe to reuse across parses.
	 */
	private static function resetParseState(): void {
		self::$pageHasLayers = false;
		self::$fileSetNames = [];
		self::$fileRenderCount = [];
		self::$fileLinkTypes = [];
		self::$fileBindings = [];
		self::$fileRenderParams = [];
		self::$fileParamLayerset = [];
		self::$fileParseCount = [];
		self::$pendingRender = [];
		self::$galleryHints = [];
		if ( self::$galleryDepth === 0 ) {
			self::$galleryStates = null;
		}
		self::$fetchingParsers = [];
	}

	/**
	 * Hook: BeforeParserFetchFileAndTitle. Remembers which parse is about to render the file.
	 * @param mixed $parser
	 * @param mixed $title
	 * @param array &$options
	 * @param mixed &$descQuery
	 * @return bool
	 */
	public static function onBeforeParserFetchFileAndTitle( $parser, $title, &$options, &$descQuery ): bool {
		if ( $parser instanceof Parser && $title instanceof \MediaWiki\Linker\LinkTarget &&
			$title->getNamespace() === NS_FILE
		) {
			// A new fetch starts another occurrence, including galleries that bypass the
			// image hook. Discard staging left by an earlier failed transform.
			unset( self::$fileRenderParams[$title->getDBkey()] );
			self::$fetchingParsers[$title->getDBkey()] = $parser;

			$state = self::$galleryStates[$parser] ?? null;
			if ( $state !== null ) {
				$state->staged = null;
				unset( $state->fetchOwners[$title->getDBkey()] );
				$fragment = (string)$title->getFragment();
				if ( $title instanceof Title && isset( $state->tokens[$fragment] ) ) {
					$desc = $state->tokens[$fragment];
					if ( $desc['filename'] !== $title->getDBkey() ) {
						return true;
					}
					unset( $state->tokens[$fragment] );
					$title->setFragment( $desc['origFrag'] );
					$state->titles[$title] = $desc;
					$state->fetchOwners[$title->getDBkey()] = $desc['invocation'];
					// Native galleries fetch once while parsing the line, then again for the
					// thumbnail. Cargo adds the title directly and only fetches at render time.
					if ( empty( $desc['cargo'] ) ) {
						return true;
					}
				}
				if ( isset( $state->titles[$title] ) ) {
					$desc = $state->titles[$title];
					if ( in_array( $desc['invocation'], $state->invocations, true ) ) {
						$state->fetchOwners[$title->getDBkey()] = $desc['invocation'];
						// Match the resolved file, including aliases, before consuming a thumbnail hint.
						$file = MediaWikiServices::getInstance()->getRepoGroup()->findFile( $title, $options );
						if ( $file ) {
							$state->staged = $desc + [ 'actualFile' => $file->getName(),
								'sha1' => $file->getSha1(), 'timestamp' => $file->getTimestamp() ];
							self::$fetchingParsers[$file->getName()] = $parser;
							$state->fetchOwners[$file->getName()] = $desc['invocation'];
						}
					}
				}
			}
		}
		return true;
	}

	/**
	 * A gallery image that shows the page's own drawing: after the migration for any name, and before it
	 * for `<pageId>:<name>`. Never a shared set.
	 * @param Parser $parser
	 * @param string $filename DB key
	 * @param string|null $hint The image's layerset= value, if any
	 * @param array &$attribs
	 * @param int $sourcePage
	 * @param int|null $requestedPage Native occurrence page before current-upload clamping
	 */
	private static function markGalleryDrawing( Parser $parser, string $filename, ?string $hint,
		array &$attribs, int $sourcePage, ?int $requestedPage = null, bool $noEdit = false
	): void {
		// Without a name a gallery image showed the file's latest set, except on the file's own page.
		$value = $hint ?? ( self::isFilePageContext() ? null : 'on' );
		if ( $value === null || SetNameResolver::isHideIntent( $value ) ) {
			return;
		}
		if ( $hint === null && MigrationState::forParser( $parser ) ) {
			$revision = PageFormsPreview::revision( $parser );
			$name = BoundSlideHooks::onlyDrawingOf( $parser, 'File:' . $filename );
			$own = $revision && $revision->getPageId() > 0 && $name !== null && $name !== '' ?
				$revision->getPageId() . ':' . $name : null;
		} else {
			$own = preg_match( '/\A\s*[0-9]+:/', $value ) ? trim( $value ) :
				self::ownDrawingReference( $parser, $filename, $value );
		}
		$bound = $own === null ? false : BoundFileHooks::resolveNamed( $parser, $own, $filename, $sourcePage,
			null, $requestedPage );
		if ( $bound !== false ) {
			if ( is_array( $bound ) ) {
				$bound['noEdit'] = $noEdit;
			}
			BoundFileHooks::markImage( $attribs, $bound );
			self::$pageHasLayers = true;
		}
	}

	/**
	 * Handle file parameter parsing in wikitext
	 * Called when MediaWiki processes [[File:...]] syntax
	 *
	 * @param mixed &$dummy Kept for signature compatibility
	 * @param mixed $title Title object
	 * @param mixed $file File object
	 * @param array &$attribs Image attributes
	 * @param array &$linkAttribs Link attributes
	 * @param bool $isLinked Link flag
	 * @param mixed $thumb Thumbnail
	 * @param mixed $parser Parser
	 * @param mixed $time Timestamp or time param (core-provided)
	 * @param int|null $page Page number
	 * @param mixed ...$rest Additional parameters provided by core for forward-compat
	 * @return bool
	 */
	public static function onImageBeforeProduceHTML(
		&$dummy,
		$title,
		$file,
		array &$attribs = [],
		array &$linkAttribs = [],
		$isLinked = false,
		$thumb = null,
		$parser = null,
		$time = null,
		$page = null,
		...$rest
	) {
		// Add data attributes for full-size images (non-thumbnail) when layers are requested.
		try {
			$filename = $file ? $file->getName() : null;
			if ( $filename ) {
				unset( self::$fileRenderParams[$filename] );
			}
			if ( $filename && ( self::$pendingRender[$filename] ?? 0 ) > 0 ) {
				self::$pendingRender[$filename]--;
				if ( self::$pendingRender[$filename] <= 0 ) {
					unset( self::$pendingRender[$filename] );
				}
				self::$fileRenderParams[$filename] = self::getFileParamsForRender( $filename );
				if ( self::$fileRenderParams[$filename]['binding'] !== null ) {
					return true;
				}
			}
			if ( !$file instanceof \MediaWiki\FileRepo\File\File ) {
				return true;
			}
			if ( self::isFilePageContext() ) {
				return true;
			}
			$extractor = self::getParamExtractor();

			// Extract layers parameter from file link href
			$layersFlag = $extractor->extractFromLinkAttribs( $linkAttribs );

			// Respect explicit off/none
			if ( $extractor->isDisabled( $layersFlag ) ) {
				return true;
			}

			// Inject only when explicitly requested
			if ( $extractor->isDefaultEnabled( $layersFlag ) && $file ) {
				// Use injector for clean injection
				$setName = $extractor->getSetName( $layersFlag );
				$injector = self::getLayerInjector();
				// Core hands us the page for multi-page files; it used to be discarded,
				// so a full-size PDF link always rendered page 1's layers.
				if ( $injector->injectIntoAttributes(
					$attribs, $file, $setName, 'ImageBeforeProduceHTML', max( 1, (int)$page )
				) ) {
					self::$pageHasLayers = true;
					// Register viewer module via ParserOutput for reliable cached delivery
					if ( $parser && method_exists( $parser, 'getOutput' ) ) {
						self::registerViewer( $parser );
					}
				}
			}
		} catch ( \Throwable $e ) {
			self::logError( 'ImageBeforeProduceHTML error', [ 'exception' => $e ] );
		}

		return true;
	}

	/**
	 * Handle wikitext after parsing to find and replace layer image syntax
	 * This catches [[File:Example.jpg|layerset=on]] (or layers= for backwards compatibility)
	 *
	 * @param mixed $parser
	 * @param string &$text
	 * @param mixed $stripState
	 * @return bool
	 */
	public static function onParserAfterTidy( $parser, &$text, $stripState ) {
		// This hook can be used for post-processing if needed
		// Currently, layer processing is handled at the file level
		return true;
	}

	/**
	 * LinkerMakeMediaLinkFile hook: another path used by MW to render <img> HTML within links.
	 * Delegates to ImageLinkProcessor for consistent handling.
	 *
	 * @param mixed $title Title object
	 * @param mixed $file File object
	 * @param string &$res Resulting HTML (modified by reference)
	 * @param array &$attribs Image attributes (modified by reference)
	 * @param string $time Timestamp or time param (core-provided)
	 * @param mixed ...$rest Additional parameters provided by core for forward-compat
	 * @return bool
	 */
	public static function onLinkerMakeMediaLinkFile( $title, $file, &$res, &$attribs, $time, ...$rest ): bool {
		if ( !$file instanceof \MediaWiki\FileRepo\File\File ) {
			return true;
		}
		$processor = self::getImageLinkProcessor();
		$result = $processor->processMediaLink( $file, $res, $attribs );

		// Sync page-level flag
		if ( $processor->pageHasLayers() ) {
			self::$pageHasLayers = true;
		}

		return $result;
	}

	/**
	 * Register parser functions and hooks
	 *
	 * @param mixed $parser The parser object
	 * @return bool
	 */
	public static function onParserFirstCallInit( $parser ): bool {
		// Parser functions are currently disabled to avoid magic word conflicts
		// The extension works through the layerset= parameter in file syntax instead
		// To enable parser functions, define magic words in i18n and uncomment below:
		// $parser->setFunctionHook( 'layeredfile', [ self::class, 'renderLayeredFile' ],
		//     \MediaWiki\Parser\Parser::SFH_OBJECT_ARGS );

		// Pre-register per-image layer set hints for gallery renders.
		// {{#layers_hint:filename|setname}} is called before a gallery renders
		// (e.g. via Cargo format=template hint pass) so the correct named set
		// is used when ThumbnailBeforeProduceHTML fires for non-wikitext renders.
		$parser->setFunctionHook( 'layers_hint', [ self::class, 'parserFunctionLayersHint' ] );

		// {{#layers_fields:drawing|name=value}} fills {{name}} tokens in the text of a drawing the page shows.
		$parser->setFunctionHook( 'layers_fields', [ DrawingFields::class, 'parserFunction' ] );

		// Keep the optional store syntax and preview warning separate from Cargo inputs.
		if ( class_exists( \CargoStore::class ) ) {
			$parser->setFunctionHook( 'layers_cargo_store', [ PageOwnedCargoStore::class, 'parserFunction' ],
				Parser::SFH_OBJECT_ARGS );
		}

		if ( $parser instanceof Parser ) {
			self::wrapGalleryHook( $parser );
		}

		return true;
	}

	/**
	 * Wrap core's native <gallery> tag hook on a Parser instance if not already wrapped.
	 *
	 * Intercepts gallery blocks to cleanly associate exact Title objects with
	 * explicit occurrence descriptors across both inline and template renders.
	 *
	 * @param Parser $parser
	 */
	public static function wrapGalleryHook( Parser $parser ): void {
		self::$wrappedParsers ??= new \WeakMap();
		self::$galleryCallbacks ??= new \WeakMap();
		$oldHook = null;
		$wrapper = static function ( ?string $content, array $attributes, Parser $p, ...$rest ) use ( &$oldHook ) {
			return self::renderGalleryTag( $content, $attributes, $p, $oldHook, ...$rest );
		};
		$oldHook = $parser->setHook( 'gallery', $wrapper );
		if ( isset( self::$wrappedParsers[$parser] ) && $oldHook === self::$wrappedParsers[$parser] ) {
			$parser->setHook( 'gallery', $oldHook );
			return;
		}
		// Cloned parsers inherit callbacks. Unwrap our inherited callback once rather than
		// tagging the same body twice; preserve a different extension's callback chain.
		while ( $oldHook instanceof \Closure && isset( self::$galleryCallbacks[$oldHook] ) ) {
			$oldHook = self::$galleryCallbacks[$oldHook];
		}
		self::$galleryCallbacks[$wrapper] = $oldHook;
		self::$wrappedParsers[$parser] = $wrapper;
	}

	/**
	 * Wrapper for the native <gallery> tag hook.
	 *
	 * Intercepts the raw gallery body for both inline and template-expanded galleries.
	 * Extracts layerset= per line, strips the option from line markup so it never appears
	 * in captions or attributes, tags each line with an in-memory fragment token, and
	 * executes the previous gallery hook in a try/finally block that cleans up invocation state.
	 *
	 * @param ?string $content Raw gallery tag content
	 * @param array $attributes Tag attributes
	 * @param Parser $parser Parser instance
	 * @param ?callable $oldHook Previous gallery tag callback
	 * @param mixed ...$rest Additional parameters passed by core
	 * @return string|array Rendered HTML or the previous tag callback's flags
	 */
	public static function renderGalleryTag(
		?string $content, array $attributes, Parser $parser, ?callable $oldHook = null, ...$rest
	) {
		if ( $content === null || $content === '' ) {
			return $oldHook ? call_user_func( $oldHook, $content, $attributes, $parser, ...$rest ) : '';
		}

		$state = self::galleryState( $parser );
		// Another extension may wrap our callback. Its chain must see one tagged invocation.
		foreach ( $state->tokens as $token => $unused ) {
			if ( str_contains( $content, '#' . $token ) ) {
				return $oldHook ? call_user_func( $oldHook, $content, $attributes, $parser, ...$rest ) :
					$parser->renderImageGallery( $content, $attributes );
			}
		}
		$invocation = new \stdClass();
		$tokensCreated = [];
		$lines = explode( "\n", $content );
		$modifiedLines = [];
		$restorations = [];

		foreach ( $lines as $line ) {
			if ( trim( $line ) === '' ) {
				$modifiedLines[] = $line;
				continue;
			}

			$parts = explode( '|', $line, 2 );
			$firstPart = $parts[0];
			$restOpts = $parts[1] ?? null;

			$setName = null;
			if ( $restOpts !== null && preg_match( '/(?:^|\|)\s*layerset\s*=\s*([^|\n]+)/i',
				$restOpts, $lsMatch )
			) {
				$setName = trim( $lsMatch[1] );
				$restOpts = preg_replace( '/(?:^|\|)\s*layerset\s*=\s*[^|\n]*/i', '', $restOpts );
				$restOpts = ( $restOpts !== '' ) ? '|' . ltrim( $restOpts, '|' ) : '';
			} elseif ( $restOpts !== null ) {
				$restOpts = '|' . $restOpts;
			} else {
				$restOpts = '';
			}

			$filePartTrimmed = trim( $firstPart );
			if ( $filePartTrimmed === '' || str_starts_with( $filePartTrimmed, '<' ) ) {
				$modifiedLines[] = $line;
				continue;
			}

			// Follow core's decoding and namespace checks before changing any native title.
			$nativeTitle = Title::newFromText( rawurldecode( $firstPart ), NS_FILE );
			if ( !$nativeTitle || !$nativeTitle->inNamespace( NS_FILE ) || $nativeTitle->isExternal() ) {
				$modifiedLines[] = $line;
				continue;
			}

			$tok = 'layers-m2-' . bin2hex( random_bytes( 16 ) );
			$state->tokens[$tok] = [
				'setName' => $setName,
				'origFrag' => $nativeTitle->getFragment(),
				'filename' => $nativeTitle->getDBkey(),
				'invocation' => $invocation,
				// Compatibility callbacks without native revision context cannot bind page-owned PDFs.
				'requestedPage' => method_exists( $parser, 'getRevisionRecordObject' ) ?
					ExpandedFileOptions::requestedPage( ExpandedFileOptions::options( $line ) ) : null,
				'noEdit' => method_exists( $parser, 'getRevisionRecordObject' ) &&
					self::hasNoEditOption( array_slice( ExpandedFileOptions::options( $line ), 1 ) ),
			];
			$tokensCreated[] = $tok;
			$taggedTitle = $nativeTitle->getPrefixedDBkey() . '#' . $tok;
			$modifiedLines[] = $taggedTitle . $restOpts;
			// A previous callback may echo its input instead of fetching a native title.
			foreach ( [ $taggedTitle => $firstPart,
				htmlspecialchars( $taggedTitle ) => htmlspecialchars( $firstPart ),
				rawurlencode( $taggedTitle ) => rawurlencode( $firstPart ) ] as $from => $to ) {
				$restorations[$from] = $to;
			}
		}

		$modifiedContent = implode( "\n", $modifiedLines );
		return self::withGalleryInvocation( $parser, $state, $invocation, $tokensCreated,
			static function () use ( $oldHook, $modifiedContent, $attributes, $parser, $rest, $restorations ) {
				$result = $oldHook ? call_user_func( $oldHook, $modifiedContent, $attributes, $parser, ...$rest ) :
					$parser->renderImageGallery( $modifiedContent, $attributes );
				if ( is_array( $result ) && isset( $result[0] ) && is_string( $result[0] ) ) {
					$result[0] = strtr( $result[0], $restorations );
				} elseif ( is_string( $result ) ) {
					$result = strtr( $result, $restorations );
				}
				return $result;
			} );
	}

	private static function galleryState( Parser $parser ): \stdClass {
		self::$galleryStates ??= new \WeakMap();
		self::$galleryStates[$parser] ??= (object)[
			'tokens' => [], 'titles' => new \WeakMap(), 'staged' => null, 'invocations' => [], 'fetchOwners' => [] ];
		return self::$galleryStates[$parser];
	}

	/**
	 * Cargo passes titles directly to ImageGalleryBase. Register the same temporary
	 * title fragments as native galleries, without changing persistent helper hints.
	 */
	public static function renderCargoGallery( Parser $parser, array $entries, callable $render ): string {
		CargoHooks::markInputs( $parser->getOutput() );
		$state = self::galleryState( $parser );
		$invocation = new \stdClass();
		foreach ( $entries as $token => $entry ) {
			$state->tokens[$token] = $entry + [ 'invocation' => $invocation, 'cargo' => true ];
		}
		return self::withGalleryInvocation( $parser, $state, $invocation, array_keys( $entries ), $render );
	}

	/** @return string|array Gallery HTML or the previous tag callback's flags. */
	private static function withGalleryInvocation(
		Parser $parser, \stdClass $state, \stdClass $invocation, array $tokensCreated, callable $render
	) {
		self::$galleryDepth++;
		$state->invocations[] = $invocation;
		$previousStaged = $state->staged;
		$previousFetches = [];
		foreach ( $state->fetchOwners as $filename => $owner ) {
			if ( ( self::$fetchingParsers[$filename] ?? null ) === $parser ) {
				$previousFetches[$filename] = $owner;
			}
		}

		try {
			return $render();
		} finally {
			self::$galleryDepth--;
			foreach ( $tokensCreated as $tok ) {
				unset( $state->tokens[$tok] );
			}
			foreach ( $state->titles as $title => $desc ) {
				if ( $desc['invocation'] === $invocation ) {
					unset( $state->titles[$title] );
				}
			}
			foreach ( $state->fetchOwners as $filename => $owner ) {
				if ( $owner === $invocation ) {
					if ( ( self::$fetchingParsers[$filename] ?? null ) === $parser ) {
						unset( self::$fetchingParsers[$filename] );
					}
					unset( $state->fetchOwners[$filename] );
				}
			}
			array_pop( $state->invocations );
			foreach ( $previousFetches as $filename => $owner ) {
				if ( !isset( self::$fetchingParsers[$filename] ) && in_array( $owner, $state->invocations, true ) ) {
					self::$fetchingParsers[$filename] = $parser;
					$state->fetchOwners[$filename] = $owner;
				}
			}
			$state->staged = $previousStaged;
		}
	}

	/**
	 * Parser function: {{#layers_hint:filename|setname}}
	 *
	 * Registers a per-image layer set hint that is consumed by
	 * onThumbnailBeforeProduceHTML for non-wikitext gallery renders.
	 * Returns an empty string (no visible output).
	 *
	 * @param Parser $parser Parser that owns the hint
	 * @param string $filename File name (with or without "File:" prefix)
	 * @param string $setname Layer set name (e.g. 'default', 'anatomy')
	 * @return string Empty string
	 */
	public static function parserFunctionLayersHint( $parser, string $filename = '', string $setname = '' ): string {
		self::registerGalleryHint( $filename, $setname, $parser, true );
		return '';
	}

	/**
	 * Register a per-image layer set hint for non-wikitext gallery renders.
	 *
	 * The parser is optional for callers outside the parser function.
	 *
	 * @param string $filename File name (with or without "File:"/"Image:" prefix)
	 * @param string $setname Layer set name (e.g. 'anatomy', 'default')
	 * @param Parser|null $parser
	 * @param bool $function Whether the actual parser function registered this hint
	 */
	public static function registerGalleryHint( string $filename, string $setname, ?Parser $parser = null,
		bool $function = false
	): void {
		$filename = trim( $filename );
		$setname  = trim( $setname );
		if ( $filename === '' || $setname === '' ) {
			return;
		}
		// Key by the canonical file DB key, because the lookup side reads
		// File::getName(). Stripping an English "File:"/"Image:" prefix by hand was
		// not enough: it left the wiki-casing and the space/underscore difference
		// alone, so "somepdf.pdf" or "Some pdf.pdf" registered under a key the
		// render side never asks for, and localised prefixes were not stripped at all.
		$normalized = self::galleryHintFileKey( $filename );
		if ( $normalized === '' ) {
			return;
		}
		if ( $parser ) {
			self::$parserHints ??= new \WeakMap();
			self::$parserHints[$parser] ??= [];
			self::$parserHints[$parser][$normalized] = $setname;
			if ( $function && version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
				NativeGalleryHints::noteExecuted( $parser, $normalized, $setname );
			}
		} else {
			self::$galleryHints[$normalized] = $setname;
		}
	}

	/** Canonical file key shared by the registered helper and native source proof. */
	public static function galleryHintFileKey( string $filename ): string {
		return self::normalizeFileKey(
			preg_replace( '/^' . self::fileNsPattern() . ':\s*/i', '', trim( $filename ) ) ?? $filename
		);
	}

	/**
	 * Render a file with layers
	 * Usage: {{#layeredfile:ImageTest02.jpg|500px|layerset=on|caption}}
	 *
	 * @param mixed $parser The parser object
	 * @param mixed $frame The frame object
	 * @param array $args The arguments array
	 * @return string
	 */
	public static function renderLayeredFile( $parser, $frame, $args ) {
		return self::getLayeredFileRenderer()->render( $parser, $frame, $args );
	}

	/**
	 * Add data attributes to thumbnails for client-side rendering when available
	 *
	 * Note: In MediaWiki 1.39-1.43 LTS, $linkAttribs can be false (boolean) when
	 * the image has no link. We accept mixed type for backward compatibility.
	 *
	 * @param mixed $thumbnail
	 * @param array &$attribs
	 * @param array|bool &$linkAttribs Link attributes array, or false if no link
	 * @return bool
	 */
	public static function onThumbnailBeforeProduceHTML( $thumbnail, array &$attribs, &$linkAttribs ): bool {
		if ( !is_object( $thumbnail ) || !method_exists( $thumbnail, 'getFile' ) ||
			!$thumbnail->getFile() instanceof \MediaWiki\FileRepo\File\File ) {
			return true;
		}
		$creation = CreationOverlayControls::renderedImage( $thumbnail );
		if ( $creation !== null ) {
			BoundFileHooks::markImage( $attribs, $creation );
			return true;
		}
		// Handle case where $linkAttribs is false (no link) in older MW versions
		$linkAttribsIsArray = is_array( $linkAttribs );

		$processor = self::getThumbnailProcessor();

		// Get filename for queue lookup
		$filename = null;
		if ( method_exists( $thumbnail, 'getFile' ) && $thumbnail->getFile() ) {
			$filename = $thumbnail->getFile()->getName();
		}

		// Only consume queue entries for renders that originated from wikitext [[File:...]].
		// onParserMakeImageParams increments $pendingRender[$filename] immediately before
		// each such render. Cargo gallery (#cargo_query format=gallery), native
		// <gallery> tags, and other parser-function thumbnails do NOT go through
		// onParserMakeImageParams, so they never increment the counter.
		// Core's image hook stages the occurrence before transformation; callers that
		// render directly through this hook consume a pending count here instead.
		$staged = $filename ? ( self::$fileRenderParams[$filename] ?? null ) : null;
		$isWikitextRender = $staged !== null || ( $filename && ( self::$pendingRender[$filename] ?? 0 ) > 0 );
		$parser = $filename ? ( self::$fetchingParsers[$filename] ?? null ) : null;
		if ( $filename ) {
			unset( self::$fetchingParsers[$filename] );
			unset( self::$fileRenderParams[$filename] );
		}
		if ( $isWikitextRender && $staged === null ) {
			self::$pendingRender[$filename]--;
			if ( self::$pendingRender[$filename] <= 0 ) {
				unset( self::$pendingRender[$filename] );
			}
		}

		// Get both set name and link type from queue.
		// For wikitext renders: use the queued set name and link type.
		// For non-wikitext renders (Cargo gallery, native <gallery>, etc.): check
		// the exact occurrence first, then the persistent {{#layers_hint:filename|setname}},
		// then fall back to 'on' (latest available layer set) if no hint is present.
		if ( $isWikitextRender ) {
			$fileParams = $staged ?? self::getFileParamsForRender( $filename );
			if ( is_array( $fileParams['binding'] ) && isset( $fileParams['binding']['named'] ) ) {
				$descriptor = $fileParams['binding'];
				$bound = BoundFileHooks::resolveNamed( $descriptor['parser'], $descriptor['named'], $filename,
					self::sourcePage( $thumbnail ), null, $descriptor['requestedPage'] ?? null );
				if ( is_array( $bound ) ) {
					$bound['noEdit'] = $descriptor['noEdit'] ?? false;
				}
				$fileParams['binding'] = $bound;
			}
			if ( $fileParams['binding'] !== null ) {
				// A page-owned embed never shows a shared drawing, even when its binding was refused.
				if ( $fileParams['binding'] !== false ) {
					BoundFileHooks::markImage( $attribs, $fileParams['binding'] );
				}
				return true;
			}
		} else {
			$hint = null;
			$requestedPage = null;
			$noEdit = false;
			$galleryState = $parser ? ( self::$galleryStates[$parser] ?? null ) : null;
			$desc = $galleryState ? $galleryState->staged : null;
			$nativeGallery = false;
			$file = method_exists( $thumbnail, 'getFile' ) ? $thumbnail->getFile() : null;
			if ( $desc !== null && $file && $desc['actualFile'] === $filename &&
				$desc['sha1'] === $file->getSha1() && $desc['timestamp'] === $file->getTimestamp() &&
				in_array( $desc['invocation'], $galleryState->invocations, true )
			) {
				$galleryState->staged = null;
				$nativeGallery = empty( $desc['cargo'] );
				$requestedPage = $desc['requestedPage'] ?? null;
				$noEdit = $desc['noEdit'] ?? false;
				$hint = $desc['setName'];
			}
			if ( $hint === null && $filename !== null ) {
				$hint = $parser ? ( self::$parserHints[$parser][$filename] ?? null ) : null;
				if ( $hint !== null && $parser && $nativeGallery && version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
					NativeGalleryHints::noteConsumption( $parser->getOutput(), $filename, $hint,
						$requestedPage ?? self::sourcePage( $thumbnail ), false );
				}
				$hint ??= self::$galleryHints[$filename] ?? null;
			}
			if ( $parser && !LegacyRowSelection::isExplicit( $hint ) && ( MigrationState::forParser( $parser ) ||
				( $hint !== null && preg_match( '/\A\s*[0-9]+:/', $hint ) ) )
			) {
				self::markGalleryDrawing( $parser, $filename, $hint, $attribs,
					self::sourcePage( $thumbnail ), $requestedPage, $noEdit );
				return true;
			}
			if ( !$parser && MigrationState::isCompleteNow() ) {
				// After the migration shared sets are never shown, and outside a parse no page owns a drawing.
				return true;
			}
			$defaultFallback = self::isFilePageContext() ? null : 'on';
			$hintedSetName = $hint ?? $defaultFallback;
			$fileParams = [ 'setName' => $hintedSetName, 'linkType' => null ];
		}

		// Log queue state for troubleshooting foreign file issues
		self::logDebug(
			"onThumbnailBeforeProduceHTML: filename=$filename, linkType=" .
			( $fileParams['linkType'] ?? 'null' )
		);
		self::logDebug(
			"Queue state for $filename: " . json_encode( self::$fileLinkTypes[$filename] ?? [] )
		);

		// Convert false to empty array for processor compatibility (MW 1.39-1.43 LTS compat)
		$linkAttribsForProcessor = $linkAttribsIsArray ? $linkAttribs : [];
		if ( $parser instanceof Parser && LegacyRowSelection::isExplicit( $fileParams['setName'] ) ) {
			$parser->getOutput()->updateCacheExpiry( 0 );
		}

		$result = $processor->processThumbnail(
			$thumbnail,
			$attribs,
			$linkAttribsForProcessor,
			$fileParams['setName'],
			$fileParams['linkType']
		);

		// Write back any changes if linkAttribs was originally an array
		if ( $linkAttribsIsArray ) {
			$linkAttribs = $linkAttribsForProcessor;
		}

		if ( $processor->pageHasLayers() && ( $isWikitextRender || !$parser ||
			SetNameResolver::isSpecificName( $fileParams['setName'] ) ) ) {
			self::$pageHasLayers = true;
		}
		if ( !$isWikitextRender && $parser && $filename ) {
			if ( $hint === null ) {
				ShownLayerSets::noteGalleryFallback( $parser, $filename, self::sourcePage( $thumbnail ),
					$processor->lastSavedSetName() );
			}
			self::noteGallerySet( $parser, $filename, $fileParams['setName'], $processor->lastSavedSetName() !== null,
				$requestedPage ?? self::sourcePage( $thumbnail ), $hint === null );
			// Only the explicit occurrence or helper can opt in. Plain cards carry a
			// public latest-set selector, and the private reader decides whether a named set exists.
			if ( SetNameResolver::isSpecificName( $hint ) &&
				( isset( $attribs['data-layers-deferred'] ) || isset( $attribs['data-layers-large'] ) )
			) {
				$attribs['data-layers-gallery'] = '1';
				self::registerViewer( $parser, true );
			}
		}
		return $result;
	}

	/**
	 * Record a set a gallery image showed, as file embeds do, so that search indexes its text with the page
	 * and the migration copies it into the page.
	 * @param Parser $parser
	 * @param string $filename DB key
	 * @param string|null $setName The image's layerset= value, or 'on' for the latest set
	 * @param bool $hasSavedRow Internally admitted set, never included in shared image markup
	 * @param int $page Selected page for the migration collector
	 * @param bool $fallback No selector or helper
	 */
	private static function noteGallerySet( Parser $parser, string $filename, ?string $setName,
		bool $hasSavedRow, int $page, bool $fallback
	): void {
		$named = $setName !== null && SetNameResolver::isSpecificName( $setName );
		// A named set is noted even when missing, as for file embeds; the latest set only when there was one.
		if ( $setName === null || SetNameResolver::isHideIntent( $setName ) || str_starts_with( $setName, 'id:' ) ||
			( !$named && !$hasSavedRow )
		) {
			return;
		}
		$set = (string)preg_replace( '/^name:/', '', $setName );
		ShownLayerSets::note( $parser, ShownLayerSets::FILE, $filename,
			SetNameResolver::isSpecificName( $set ) ? $set : '', 1, $page, $fallback );
	}

	/**
	 * Normalize and interpret the layers parameter during image param assembly.
	 *
	 * @param mixed $title Title
	 * @param mixed $file File
	 * @param array &$params Parameters (modified by reference)
	 * @param mixed $parser Parser
	 * @return bool
	 */
	public static function onParserMakeImageParams( $title, $file, array &$params, $parser ): bool {
		$fileName = $file ? $file->getName() : 'null';
		self::log( "ParserMakeImageParams for: $fileName" );

		// Always track parse occurrences BEFORE any early returns, so $fileParseCount stays
		// aligned with $fileRenderCount (both increment once per image occurrence, in the same order).
		// This ensures the fallback $fileParamLayerset indices are correct even when some
		// images on the page have no layerset= param.
		$parseIndex = null;
		if ( $fileName !== 'null' ) {
			if ( !isset( self::$fileParseCount[$fileName] ) ) {
				self::$fileParseCount[$fileName] = 0;
			}
			$parseIndex = self::$fileParseCount[$fileName]++;
		}

		// Signal to onThumbnailBeforeProduceHTML that this file has one more pending
		// wikitext [[File:...]] render to consume. This is placed BEFORE any early
		// returns so ALL occurrences (with or without layerset=) are counted.
		if ( $fileName !== 'null' ) {
			self::$pendingRender[$fileName] = ( self::$pendingRender[$fileName] ?? 0 ) + 1;
		}

		// Handle layerslink parameter - queue it and remove from params to prevent caption leakage
		if ( isset( $params['layerslink'] ) ) {
			$linkValue = strtolower( trim( (string)$params['layerslink'] ) );
			$validLinkValues = [ 'viewer', 'lightbox', 'editor', 'editor-newtab', 'editor-return', 'editor-modal' ];
			if ( in_array( $linkValue, $validLinkValues, true ) && $fileName !== 'null' ) {
				if ( !isset( self::$fileLinkTypes[$fileName] ) ) {
					self::$fileLinkTypes[$fileName] = [];
				}
				self::$fileLinkTypes[$fileName][] = $linkValue;
				self::log( "Queued layerslink=$linkValue for $fileName from ParserMakeImageParams" );
			}
			// Remove from params to prevent it from becoming caption text
			unset( $params['layerslink'] );
		}

		// Normalize aliases: 'layer', 'layers' -> 'layerset' (layerset is primary)
		// 'layerset' is the preferred parameter, 'layers' and 'layer' are for backwards compatibility
		if ( !isset( $params['layerset'] ) ) {
			if ( isset( $params['layers'] ) ) {
				$params['layerset'] = $params['layers'];
				unset( $params['layers'] );
			} elseif ( isset( $params['layer'] ) ) {
				$params['layerset'] = $params['layer'];
				unset( $params['layer'] );
			}
		}

		// MediaWiki does not recognise 'layerset', 'layers', or 'layer' as image-option keywords,
		// so it treats them as caption text instead of setting $params['layerset'] directly.
		// This happens for BOTH inline and template-embedded images, but inline images already
		// work via onParserBeforeInternalParse which pre-scans raw wikitext.
		// For template-embedded images (where the pre-scan cannot see the [[File:...]] inside
		// a template body), we must extract the value from the frame caption here.
		// Example: [[File:{{{img}}}|x300px|layerset=default]] → caption = 'layerset=default'
		if ( !isset( $params['layerset'] ) ) {
			$captionText = isset( $params['frame']['caption'] )
				? trim( (string)$params['frame']['caption'] )
				: '';
			if ( $captionText !== ''
				&& preg_match( '/^(layerset|layers?)\s*=\s*(.+)$/i', $captionText, $matches )
			) {
				$params['layerset'] = trim( $matches[2] );
				// Clear the caption-derived attributes so 'layerset=default' does not
				// appear as visible alt text, tooltip, or caption on the rendered image.
				$params['frame']['caption'] = '';
				if ( isset( $params['frame']['alt'] )
					&& (string)$params['frame']['alt'] === $captionText
				) {
					unset( $params['frame']['alt'] );
				}
				if ( isset( $params['frame']['title'] )
					&& (string)$params['frame']['title'] === $captionText
				) {
					$params['frame']['title'] = '';
				}
			}
		}

		if ( !isset( $params['layerset'] ) ) {
			return true;
		}

		// Ensure we have a File object
		$file = self::ensureFileObject( $file, $title );

		// Normalize the layerset parameter value
		$layersRaw = self::normalizeLayersParam( $params['layerset'] );
		if ( $parser instanceof Parser && LegacyRowSelection::isExplicit( $layersRaw ) ) {
			// Inline explicit rows are authorized for the current request only.
			$parser->getOutput()->updateCacheExpiry( 0 );
		}

		// Handle disabled layers
		if ( $layersRaw === false || $layersRaw === 'none' || $layersRaw === 'off' ) {
			unset( $params['layerSetId'], $params['layerData'], $params['layersjson'], $params['layersetid'] );
			return true;
		}

		// Mark page has layers
		self::$pageHasLayers = true;
		if ( $parser instanceof Parser ) {
			BoundSlideHooks::noteSharedSlide( $parser );
		}
		if ( $parser && method_exists( $parser, 'getOutput' ) ) {
			$output = $parser->getOutput();
			if ( $output && method_exists( $output, 'setPageProperty' ) ) {
				$output->setPageProperty( 'layers-present', '1' );
			}
		}
		// Register viewer module via ParserOutput for reliable cached delivery
		if ( $parser && method_exists( $parser, 'getOutput' ) &&
			( !$parser instanceof Parser || !MigrationState::forParser( $parser ) ||
				LegacyRowSelection::isExplicit( $layersRaw ) )
		) {
			self::registerViewer( $parser );
		}

		// Get injector instance for layer data injection
		$injector = self::getLayerInjector();

		// Process based on parameter type
		if ( $parser instanceof Parser || $file instanceof \MediaWiki\FileRepo\File\File ) {
			// The native render queue carries the public selector. Do not pass raw
			// saved layer content to MediaWiki media transforms or parser output.
			unset( $params['layerSetId'], $params['layerData'], $params['layersjson'], $params['layersetid'] );
		} elseif ( $layersRaw === true || $layersRaw === 'on' || $layersRaw === 'all' ) {
			// Show latest/default set
			if ( $file ) {
				// Use peek to avoid consuming the queue entry (it will be consumed in MakeImageLink2)
				$setName = self::peekFileSetName( $file->getName() );
				$injector->addLatestLayersToImage( $file, $params, $setName );
			}
		} elseif (
			is_string( $layersRaw ) &&
			preg_match( '/^[0-9a-fA-F]{2,8}(\s*,\s*[0-9a-fA-F]{2,8})*$/', $layersRaw )
		) {
			// Comma-separated short IDs
			if ( $file ) {
				$injector->addSubsetLayersToImage( $file, $layersRaw, $params );
			}
		} elseif ( is_string( $layersRaw ) ) {
			// Named set or id: prefix
			if ( $file ) {
				$injector->addSpecificLayersToImage( $file, $layersRaw, $params );
			}
		}

		// Register set name for template-embedded file fallback.
		// onParserBeforeInternalParse fires before template expansion and cannot see [[File:...]]
		// patterns inside templates. We record the set name here so onThumbnailBeforeProduceHTML
		// can find it via getFileParamsForRender even when the primary $fileSetNames queue has no
		// entry for this file occurrence (i.e. render index is beyond what the pre-parse hook saw).
		//
		// Use $parseIndex (pre-computed at function entry from $fileParseCount) NOT $fileRenderCount.
		// In PageForms multi-instance templates, ALL onParserMakeImageParams calls happen during
		// the parse phase, BEFORE any onThumbnailBeforeProduceHTML calls in the render phase.
		// If we used $fileRenderCount here, every template instance would see render count = 0
		// and all N instances would overwrite $fileParamLayerset[filename][0], leaving only
		// the last occurrence's set name. The render phase would then find data at index 0 only.
		if ( $fileName !== 'null' && $parseIndex !== null ) {
			if ( !isset( self::$fileParamLayerset[$fileName] ) ) {
				self::$fileParamLayerset[$fileName] = [];
			}
			$queueVal = ( $layersRaw === true || $layersRaw === 'on' || $layersRaw === 'all' )
				? 'on'
				: (string)$layersRaw;
			self::$fileParamLayerset[$fileName][$parseIndex] = $queueVal;
			self::log( "Registered fallback set name '$queueVal' for $fileName at index $parseIndex" );
		}

		// Finalize params
		$explicitId = is_string( $layersRaw ) && LegacyRowSelection::isExplicit( $layersRaw );
		if ( $explicitId && !$file ) {
			unset( $params['layerSetId'], $params['layerData'], $params['layersjson'], $params['layersetid'] );
		}
		$params['layerset'] = $explicitId ? $layersRaw : 'on';
		if ( isset( $params['layerData'] ) && is_array( $params['layerData'] ) ) {
			$params['layersjson'] = json_encode( $params['layerData'], JSON_UNESCAPED_UNICODE );
		}
		if ( isset( $params['layerSetId'] ) ) {
			$params['layersetid'] = (string)$params['layerSetId'];
		}

		self::log( sprintf(
			'Processed layerset param: hasData=%s, hasSetId=%s',
			isset( $params['layerData'] ) ? 'yes' : 'no',
			isset( $params['layerSetId'] ) ? 'yes' : 'no'
		) );

		return true;
	}

	/**
	 * Ensure we have a File object, attempting to find it if necessary.
	 *
	 * @param mixed $file Current file (may be null)
	 * @param mixed $title Title to find file for
	 * @return mixed File object or null
	 */
	private static function ensureFileObject( $file, $title ) {
		if ( $file ) {
			return $file;
		}

		try {
			$services = MediaWikiServices::getInstance();
			$repoGroup = $services->getRepoGroup();
			if ( $repoGroup && $title ) {
				return $repoGroup->findFile( $title );
			}
		} catch ( \Throwable $e ) {
			// Ignore errors, return null
		}

		return null;
	}

	/**
	 * Normalize the layers parameter value.
	 *
	 * @param mixed $value Raw parameter value
	 * @return mixed Normalized value (bool, string, or original)
	 */
	private static function normalizeLayersParam( $value ) {
		if ( !is_string( $value ) ) {
			return $value;
		}

		$trimmed = strtolower( trim( $value ) );
		if ( $trimmed === 'true' ) {
			return true;
		}
		if ( $trimmed === 'false' ) {
			return false;
		}
		return $trimmed;
	}

	/**
	 * Check if any image on the current page has layers enabled
	 * @return bool
	 */
	public static function pageHasLayers(): bool {
		return self::$pageHasLayers;
	}

	/**
	 * Peek at the stored set name for the current occurrence without consuming it
	 * Use this when you need the value but don't want to advance the queue
	 * @param string $filename The filename (without namespace prefix)
	 * @return string|null The set name, or null if not specified
	 */
	public static function peekFileSetName( string $filename ): ?string {
		if ( !isset( self::$fileSetNames[$filename] ) || empty( self::$fileSetNames[$filename] ) ) {
			return null;
		}

		$index = self::$fileRenderCount[$filename] ?? 0;
		return self::$fileSetNames[$filename][$index] ?? null;
	}

	/**
	 * Normalize a raw filename captured from wikitext to MediaWiki's canonical
	 * file DB key, so queue keys match the name later reported by
	 * File::getName() in onParserMakeImageParams / onThumbnailBeforeProduceHTML.
	 *
	 * Without this, a lower-case first letter in wikitext (e.g. [[File:somepdf.pdf]])
	 * would be keyed as "somepdf.pdf" while the render side looks it up as the
	 * canonical "Somepdf.pdf", so the layerset queue never matches and overlays
	 * silently fail to appear. Respects $wgCapitalLinks via Title normalization.
	 *
	 * @param string $raw Raw filename captured from the [[File:...]] regex
	 * @return string Canonical file DB key (underscores, wiki-cased)
	 */
	private static function normalizeFileKey( string $raw ): string {
		$raw = trim( $raw );
		$title = Title::makeTitleSafe( NS_FILE, $raw );
		if ( $title ) {
			return $title->getDBkey();
		}
		// Fallback: mimic default MediaWiki normalization ($wgCapitalLinks = true)
		return str_replace( ' ', '_', ucfirst( $raw ) );
	}

	/**
	 * Cached regex alternation matching every prefix that opens a File link.
	 * @var string|null
	 */
	private static ?string $fileNsPattern = null;

	/**
	 * Regex fragment matching any accepted File-namespace prefix.
	 *
	 * The scan and strip regexes below must agree on this. When they did not,
	 * `[[Image:X|layerset=y]]` had its parameter stripped by the strip pass but
	 * was never seen by the scan pass, so the parameter was destroyed and no
	 * layers rendered — and every localised alias (Datei:, Fichier:, Bild:)
	 * failed the same way on non-English wikis.
	 *
	 * @return string Non-capturing alternation, e.g. "(?:File|Image|Datei)"
	 */
	private static function fileNsPattern(): string {
		if ( self::$fileNsPattern !== null ) {
			return self::$fileNsPattern;
		}

		$names = [ 'File', 'Image' ];
		try {
			$lang = MediaWikiServices::getInstance()->getContentLanguage();
			$localised = $lang->getNsText( NS_FILE );
			if ( is_string( $localised ) && $localised !== '' ) {
				$names[] = $localised;
			}
			foreach ( $lang->getNamespaceAliases() as $alias => $ns ) {
				if ( (int)$ns === NS_FILE ) {
					$names[] = (string)$alias;
				}
			}
		} catch ( \Throwable $e ) {
			// Content language unavailable (e.g. unit tests): English defaults stand.
		}

		$escaped = [];
		foreach ( array_unique( $names ) as $name ) {
			// Wikitext treats '_' and ' ' interchangeably in a namespace prefix.
			$normalized = str_replace( '_', ' ', $name );
			$escaped[$normalized] = str_replace( ' ', '[ _]', preg_quote( $normalized, '/' ) );
		}
		// Longest first so "Image" cannot win over a longer alias sharing its prefix.
		uksort( $escaped, static function ( $a, $b ) {
			return strlen( $b ) <=> strlen( $a );
		} );

		self::$fileNsPattern = '(?:' . implode( '|', $escaped ) . ')';
		return self::$fileNsPattern;
	}

	/**
	 * Get both set name and link type for the next occurrence of a file
	 * This method ensures both values come from the same queue index
	 *
	 * @param string $filename The filename (without namespace prefix)
	 * @return array Array with 'setName' and 'linkType' keys (both string|null)
	 */
	public static function getFileParamsForRender( string $filename ): array {
		// Initialize render count for this file if not set
		if ( !isset( self::$fileRenderCount[$filename] ) ) {
			self::$fileRenderCount[$filename] = 0;
		}

		$index = self::$fileRenderCount[$filename];

		// The scan in onInternalParseBeforeLinks runs after template expansion, so
		// it sees every [[File:...]] that will render - templated or hand-written -
		// and records one slot per occurrence in document order, using a null slot
		// for occurrences that carry no layerset=. Document order is render order,
		// so slot N belongs to render N.
		//
		// A present-but-null slot is meaningful: it says "this occurrence exists and
		// asked for no layers". Only a *missing* slot means the scan never saw this
		// occurrence, and only then is the parameter queue captured in
		// onParserMakeImageParams consulted instead.
		$scanQueue = self::$fileSetNames[$filename] ?? [];
		if ( array_key_exists( $index, $scanQueue ) ) {
			$setName = $scanQueue[$index];
		} else {
			$setName = self::$fileParamLayerset[$filename][$index] ?? null;
			if ( $setName !== null ) {
				self::log( "getFileParamsForRender: using fileParamLayerset fallback for $filename[$index]: $setName" );
			}
		}
		$linkType = self::$fileLinkTypes[$filename][$index] ?? null;
		$binding = self::$fileBindings[$filename][$index] ?? null;

		// Increment counter for next call
		self::$fileRenderCount[$filename]++;

		return [
			'setName' => $setName,
			'linkType' => $linkType,
			'binding' => $binding
		];
	}

	/**
	 * @param mixed $thumbnail
	 * @return int Effective page from transform params or native MediaTransformOutput's description link
	 */
	private static function sourcePage( $thumbnail ): int {
		return ThumbnailProcessor::sourcePage( $thumbnail );
	}

	/**
	 * Reset the page layers flag (useful for testing)
	 */
	public static function resetPageLayersFlag(): void {
		self::$parserHints = null;
		self::resetParseState();
		// Reset processor singletons to prevent stale state in long-running processes
		self::$imageLinkProcessor = null;
		self::$thumbnailProcessor = null;
		self::$htmlInjector = null;
		self::$paramExtractor = null;
		self::$layeredFileRenderer = null;
		self::$layerInjector = null;
	}

	/**
	 * Hook: ParserBeforeInternalParse
	 *
	 * Fires before template expansion. Mark verified direct creation occurrences and handle galleries:
	 * gallery is an extension tag, so by the time templates have been expanded its
	 * body has been replaced by a strip marker and is no longer reachable.
	 *
	 * The `[[File:...]]` scan deliberately does NOT run here - see
	 * onInternalParseBeforeLinks().
	 *
	 * @param mixed $parser Parser instance
	 * @param string &$text Wikitext being parsed (by reference)
	 * @param mixed $stripState Strip state object from core
	 * @return bool
	 */
	public static function onParserBeforeInternalParse( $parser, &$text, $stripState ): bool {
		if ( $parser instanceof Parser ) {
			$parser->getOptions()->getOption( self::LEGACY_CACHE_EPOCH_OPTION );
			$parser->getOutput()->setExtensionData( 'layers-exact-row-reference-version', 2 );
			$parser->getOutput()->setExtensionData( 'layers-viewer-module-version', 1 );
			if ( is_string( $text ) ) {
				CreationOverlayControls::seed( $parser, $text );
			}
			self::wrapGalleryHook( $parser );
		}
		return true;
	}

	/** Discard old shared markup and retry migrated pages with redundant viewer modules. */
	public static function acceptCachedExactReferences( \MediaWiki\Parser\ParserOutput $output ): bool {
		// Previously cached Parsoid articles could omit reader annotations entirely. Only
		// retry older Parsoid output with media, a Layers module or a slide error.
		// Before native first-save support, a slide error could omit its module.
		if ( defined( 'MW_VERSION' ) && version_compare( MW_VERSION, '1.47', '>=' ) &&
			$output->getExtensionData( 'core:parsoid-version' ) !== null &&
			$output->getExtensionData( MediaPostProcessor::CACHE_KEY ) !== true &&
			( $output->getLinkList( ParserOutputLinkTypes::MEDIA, NS_FILE ) ||
				array_intersect( [ 'ext.layers', 'ext.layers.history' ], $output->getModules() ) ||
				( $output->hasText() &&
					str_contains( $output->getContentHolderText(), 'class="layers-slide-error"' ) ) )
		) {
			return false;
		}
		// Restrict the performance refresh to old mixed-module current parser
		// cache entries. Other pages retain the existing security cache epoch.
		$oldMixedModules = $output->getExtensionData( 'layers-viewer-module-version' ) !== 1 &&
			in_array( 'ext.layers', $output->getModules(), true ) &&
			in_array( 'ext.layers.history', $output->getModules(), true ) &&
			MigrationState::isCompleteNow();
		$hasCurrentReferences = $output->getExtensionData( 'layers-exact-row-reference-version' ) === 2;
		if ( ( $hasCurrentReferences && !$oldMixedModules ) || !$output->hasText() ) {
			return true;
		}
		$html = $output->getContentHolderText();
		if ( $oldMixedModules && !self::hasLegacyViewerMarkup( $html ) ) {
			return false;
		}
		// Older output may also contain an intent-only refusal, which must be reparsed
		// so an authorized reader can retrieve the archived source.
		return $hasCurrentReferences || !preg_match(
			'/\bdata-layer-(?:setid|data|setname|revision)\s*=|\bdata-layers-(?:intent|large)\s*=/i', $html );
	}

	/** Older media-link hooks can request the legacy reader without registering a parser module. */
	public static function hasLegacyViewerMarkup( string $html ): bool {
		return str_contains( $html, 'data-layer-data' ) || str_contains( $html, 'data-layer-setid' ) ||
			str_contains( $html, 'data-layers-deferred' ) || str_contains( $html, 'data-layers-intent' ) ||
			str_contains( $html, 'data-layers-large' ) || str_contains( $html, 'data-layers-link' ) ||
			str_contains( $html, 'layers-thumbnail' ) || str_contains( $html, 'layers-slide-container' ) ||
			str_contains( $html, 'layers=' );
	}

	/**
	 * Hook: InternalParseBeforeLinks
	 *
	 * Scans wikitext for layerset= / layers= / layerslink= parameters and strips
	 * them so they cannot leak into captions.
	 *
	 * This runs *after* template expansion and before links and images are
	 * processed (Parser::internalParse calls replaceVariables() between
	 * ParserBeforeInternalParse and this hook). That ordering is the whole point:
	 * the scan builds a positional queue that is consumed in render order, so it
	 * has to see every [[File:...]] that will actually render. When it ran before
	 * expansion it could not see files emitted by a template, so a single
	 * templated image ahead of a hand-written one shifted every subsequent entry
	 * onto the wrong image and the wrong annotations were displayed.
	 *
	 * The strip has to move with the scan, not stay behind: stripping before
	 * expansion would remove the parameter from hand-written links before this
	 * scan could see it.
	 *
	 * @param mixed $parser Parser instance
	 * @param string &$text Wikitext being parsed (by reference)
	 * @param mixed $stripState Strip state object from core
	 * @return bool
	 */
	public static function onInternalParseBeforeLinks( $parser, &$text, $stripState ): bool {
		// Handle null or non-string text (PHP 8.1+ strict)
		if ( $text === null || !is_string( $text ) ) {
			return true;
		}

		try {
			$textLen = strlen( $text );
			$preview = substr( $text, 0, 200 );
			self::logDebug( "ParserBeforeInternalParse: text length=$textLen, preview: $preview" );
			$expanded = $parser instanceof Parser ? ExpandedFileOptions::collect( $parser, $text ) : [];
			$requestedPages = [];
			$noEdits = [];
			foreach ( $expanded as $occurrence ) {
				$requestedPages[$occurrence['start']] = ExpandedFileOptions::requestedPage( $occurrence['options'] );
				$noEdits[$occurrence['start']] = self::hasNoEditOption( $occurrence['options'] );
			}
			$defaults = [];
			$affectedFiles = [];
			$completeFileOptions = [];
			foreach ( $expanded as $occurrence ) {
				foreach ( $occurrence['options'] as $option ) {
					if ( preg_match( '/\A\s*(?:layerset|layers)\s*=\s*[0-9]+:/i', $option ) ||
						( MigrationState::forParser( $parser ) &&
							preg_match( '/\A\s*(?:layerset|layers)\s*=/i', $option ) )
					) {
						$affectedFiles[substr( $occurrence['target'], 5 )] = true;
						break;
					}
				}
			}
			if ( $parser instanceof Parser && MigrationState::forParser( $parser ) ) {
				foreach ( $expanded as $occurrence ) {
					foreach ( $occurrence['options'] as $option ) {
						if ( preg_match( '/\A\s*(?:layerset|layers)\s*=\s*on\s*\z/i', $option ) ) {
							$defaults[$occurrence['start']] = $occurrence;
							$affectedFiles[substr( $occurrence['target'], 5 )] = true;
							break;
						}
					}
				}
			}

			// First, find ALL File: usages to establish the complete render order
			// This captures [[File:name.ext...]] patterns (with or without layerset=)
			$ns = self::fileNsPattern();
			$allFilesPattern = '/\[\[' . $ns . ':([^|\]]+)(?:\|[^\]]*?)?\]\]/i';
			$allFileMatches = [];
			$fileMatchCount = preg_match_all( $allFilesPattern, $text, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
			self::log( "File pattern matched $fileMatchCount times" );
			if ( $fileMatchCount ) {
				foreach ( $matches as $match ) {
					// Normalize to MediaWiki's canonical file DB key so queue lookups
					// match the name reported by File::getName() at render time.
					// This ensures queue lookups work correctly when ThumbnailBeforeProduceHTML is called
					$filename = self::normalizeFileKey( $match[1][0] );
					// Use full match offset ($match[0][1]) not filename offset ($match[1][1])
					// This ensures consistent offset comparison with layersMap
					$offset = $match[0][1];
					$allFileMatches[] = [ 'filename' => $filename, 'offset' => $offset ];
				}
			}

			$allFileMatches = array_values( array_filter( $allFileMatches,
				static function ( array $match ) use ( $affectedFiles, $defaults ): bool {
					if ( isset( $affectedFiles[$match['filename']] ) ) {
						return false;
					}
					foreach ( $defaults as $occurrence ) {
						if ( $match['offset'] >= $occurrence['start'] &&
							$match['offset'] < $occurrence['start'] + $occurrence['length']
						) {
							return false;
						}
					}
					return true;
				} ) );
			foreach ( $expanded as $occurrence ) {
				$filename = substr( $occurrence['target'], 5 );
				if ( isset( $affectedFiles[$filename] ) ) {
					$allFileMatches[] = [ 'filename' => $filename, 'offset' => $occurrence['start'] ];
					$completeFileOptions[$occurrence['start']] = $occurrence;
				}
			}

			// Sort by offset to maintain document order
			usort( $allFileMatches, static function ( $a, $b ) {
				return $a['offset'] - $b['offset'];
			} );

				// Now extract layerset=/layers= values with their offsets
			// Matches: layerset=, layers=, layer= (backwards compatibility)
			$fileLayersPattern = '/\[\[' . $ns . ':([^|\]]+)\|[^\]]*?(?:layerset|layers?)\s*=\s*([^|\]]+)/i';
			// filename => [offset => value, ...]
			$layersMap = [];
			self::logDebug( 'Running layerset/layers regex on text: ' . substr( $text, 0, 200 ) );
			$matchCount = preg_match_all(
				$fileLayersPattern,
				$text,
				$allMatches,
				PREG_SET_ORDER | PREG_OFFSET_CAPTURE
			);
			self::log( "Layerset/layers regex matched $matchCount times" );
			if ( $matchCount > 0 && $parser && method_exists( $parser, 'getOutput' ) ) {
				$output = $parser->getOutput();
				if ( $output && method_exists( $output, 'setPageProperty' ) ) {
					$output->setPageProperty( 'layers-present', '1' );
				}
			}
			if ( $matchCount > 0 && $parser && method_exists( $parser, 'getOutput' ) &&
				( !$parser instanceof Parser || !MigrationState::forParser( $parser ) )
			) {
				self::registerViewer( $parser );
			}
			if ( $matchCount ) {
				foreach ( $allMatches as $match ) {
					// Normalize to canonical file DB key (see normalizeFileKey)
					$filename = self::normalizeFileKey( $match[1][0] );
					$offset = $match[0][1];
					$layersValue = trim( $match[2][0] );

					if ( !isset( $layersMap[$filename] ) ) {
						$layersMap[$filename] = [];
					}
					$layersMap[$filename][$offset] = $layersValue;
				}
			}

			foreach ( $expanded as $occurrence ) {
				$filename = substr( $occurrence['target'], 5 );
				if ( !isset( $affectedFiles[$filename] ) ) {
					continue;
				}
				unset( $layersMap[$filename][$occurrence['start']] );
				foreach ( $occurrence['options'] as $option ) {
					if ( preg_match( '/\A\s*(?:layerset|layers?)\s*=\s*(.+)\z/is', $option, $selector ) ) {
						$layersMap[$filename][$occurrence['start']] = trim( $selector[1] );
						break;
					}
				}
			}
			$refused = [];
			// Build queues with correct positions (null for files without layerset/layers= at that position)
			$namedMap = [];
			foreach ( $allFileMatches as $fileMatch ) {
				$filename = $fileMatch['filename'];
				$offset = $fileMatch['offset'];

				// Initialize queue for this file if not exists
				if ( !isset( self::$fileSetNames[$filename] ) ) {
					self::$fileSetNames[$filename] = [];
				}

				// Check if this occurrence has a layerset= or layers= value
				$layersValue = null;
				if ( isset( $layersMap[$filename] ) ) {
					// Find the layers value that matches this occurrence's offset exactly
					// Since both patterns use $match[0][1] (full match offset), they should be identical
					if ( isset( $layersMap[$filename][$offset] ) ) {
						$layersValue = $layersMap[$filename][$offset];
						// Remove this entry so it's not matched again
						unset( $layersMap[$filename][$offset] );
					}
				}
				if ( $parser instanceof Parser && LegacyRowSelection::isExplicit( $layersValue ) ) {
					$parser->getOutput()->updateCacheExpiry( 0 );
				}

				if ( isset( $defaults[$offset] ) ) {
					$revision = PageFormsPreview::revision( $parser );
					$owner = $revision ? $revision->getPageId() : null;
					try {
						$options = $defaults[$offset]['options'];
						PageOwnedBindingOptions::extract( $options );
						$selection = PageOwnedBindingOptions::named( $options, 'file',
							$defaults[$offset]['target'], $owner );
						if ( $selection === null || $selection['pageId'] !== $owner ||
							$selection['name'] !== 'Default'
						) {
							$refused[$filename][$offset] = true;
						} else {
							$own = self::ownDrawingReference( $parser, $filename, 'on' );
							if ( $own !== null ) {
								$namedMap[$filename][$offset] = $own;
							}
						}
					} catch ( \InvalidArgumentException $e ) {
						$refused[$filename][$offset] = true;
					}
					$layersValue = null;
					self::$pageHasLayers = true;
				} elseif ( $layersValue !== null && preg_match( '/\A\s*[0-9]+:/', $layersValue ) ) {
					// `<pageId>:<name>` names one of this page's drawings, never a shared set.
					$namedMap[$filename][$offset] = $layersValue;
					$layersValue = null;
					self::$pageHasLayers = true;
				} elseif ( $layersValue !== null && $parser instanceof Parser && MigrationState::forParser( $parser ) &&
					!LegacyRowSelection::isExplicit( $layersValue ) &&
					!SetNameResolver::isHideIntent( $layersValue )
				) {
					// After the migration a bare name is this page's drawing too; shared sets are never shown.
					$own = self::ownDrawingReference( $parser, $filename, $layersValue );
					if ( $own !== null ) {
						$namedMap[$filename][$offset] = $own;
					}
					$layersValue = null;
					self::$pageHasLayers = true;
				}

				if ( $layersValue !== null ) {
					self::$pageHasLayers = true;
					// After migration only explicit shared-row IDs use the old reader.
					// BoundFileHooks registers the owner-page history reader separately.
					if ( $parser instanceof Parser && LegacyRowSelection::isExplicit( $layersValue ) ) {
						self::registerViewer( $parser );
					}
					$normalized = strtolower( $layersValue );
					$isBoolean = in_array( $normalized, [ 'on', 'off', 'none', 'true', 'false', 'all' ], true );
					if ( !in_array( $normalized, [ 'off', 'none', 'false' ], true ) && $parser instanceof Parser ) {
						BoundSlideHooks::noteSharedSlide( $parser );
						// Search indexes the set's text with this page ('' is the file's latest set).
						if ( strpos( $layersValue, 'id:' ) !== 0 ) {
							$shownSet = preg_replace( '/^name:/', '', $layersValue );
							ShownLayerSets::note( $parser, ShownLayerSets::FILE, $filename,
								SetNameResolver::isSpecificName( $shownSet ) ? $shownSet : '', 1,
								$requestedPages[$offset] ?? null );
						}
					}
					self::$fileSetNames[$filename][] = $isBoolean ? $normalized : $layersValue;
					$queueLen = count( self::$fileSetNames[$filename] );
					self::log( "Detected layerset=$layersValue for $filename (occurrence #$queueLen)" );
				} else {
					// Add null placeholder to keep queue aligned with render order
					self::$fileSetNames[$filename][] = null;
									$queueLen = count( self::$fileSetNames[$filename] );
					self::log( "No layerset/layers param for $filename (occurrence #$queueLen, placeholder added)" );
				}
			}

			// Extract layerslink= values (editor, viewer, lightbox). They are removed
			// from the text further down, inside the file-link callback, so that a page
			// documenting the syntax inside <nowiki> keeps its example intact.
			$layerslinkPattern = '/\[\[' . $ns . ':([^|\]]+)\|[^\]]*?layerslink\s*=\s*([^|\]]+)/i';
			$layerslinkMap = [];
			$linkMatchCount = preg_match_all(
				$layerslinkPattern,
				$text,
				$linkMatches,
				PREG_SET_ORDER | PREG_OFFSET_CAPTURE
			);
			self::log( "Layerslink regex matched $linkMatchCount times" );
			if ( $linkMatchCount ) {
				foreach ( $linkMatches as $match ) {
					// Normalize to canonical file DB key (see normalizeFileKey)
					$filename = self::normalizeFileKey( $match[1][0] );
					$offset = $match[0][1];
					$linkValue = strtolower( trim( $match[2][0] ) );
					// Validate against allowed values
					$allowedLinks = [
						'editor', 'editor-newtab', 'editor-return',
						'editor-modal', 'viewer', 'lightbox'
					];
					if ( in_array( $linkValue, $allowedLinks, true ) ) {
						if ( !isset( $layerslinkMap[$filename] ) ) {
							$layerslinkMap[$filename] = [];
						}
						$layerslinkMap[$filename][$offset] = $linkValue;
						self::log( "Detected layerslink=$linkValue for $filename at offset $offset" );
					}
				}
			}

			foreach ( $completeFileOptions as $offset => $occurrence ) {
				$filename = substr( $occurrence['target'], 5 );
				unset( $layerslinkMap[$filename][$offset] );
				foreach ( $occurrence['options'] as $option ) {
					if ( preg_match( '/\A\s*layerslink\s*=\s*(.+)\z/is', $option, $link ) &&
						in_array( strtolower( trim( $link[1] ) ), [ 'editor', 'editor-newtab', 'editor-return',
							'editor-modal', 'viewer', 'lightbox' ], true )
					) {
						$layerslinkMap[$filename][$offset] = strtolower( trim( $link[1] ) );
						break;
					}
				}
			}
			// Build fileLinkTypes queues matching file render order
			foreach ( $allFileMatches as $fileMatch ) {
				$filename = $fileMatch['filename'];
				$offset = $fileMatch['offset'];

				// Initialize queue for this file if not exists
				if ( !isset( self::$fileLinkTypes[$filename] ) ) {
					self::$fileLinkTypes[$filename] = [];
				}

				// Check if this occurrence has a layerslink= value
				$linkType = null;
				if ( isset( $layerslinkMap[$filename][$offset] ) ) {
					$linkType = $layerslinkMap[$filename][$offset];
					unset( $layerslinkMap[$filename][$offset] );
				}

				self::$fileLinkTypes[$filename][] = $linkType;
				if ( $linkType !== null ) {
					self::log( "Queued layerslink=$linkType for $filename" );
				}
			}

			// Page-owned bindings use the same positional queue; admission needs this parse's revision.
			$bindingMap = [];
			if ( stripos( $text, 'layersbinding' ) !== false && preg_match_all(
				'/\[\[' . $ns . ':([^|\]]+)\|[^\]]*?layersbinding\s*=\s*([^|\]]*)/i',
				$text, $bindingMatches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE
			) ) {
				foreach ( $bindingMatches as $match ) {
					$bindingMap[self::normalizeFileKey( $match[1][0] )][$match[0][1]] = $match[2][0];
				}
			}
			foreach ( $completeFileOptions as $offset => $occurrence ) {
				$filename = substr( $occurrence['target'], 5 );
				unset( $bindingMap[$filename][$offset] );
				foreach ( $occurrence['options'] as $option ) {
					if ( preg_match( '/\A\s*layersbinding\s*=\s*(.*)\z/is', $option, $binding ) ) {
						$bindingMap[$filename][$offset] = $binding[1];
						break;
					}
				}
			}
			foreach ( $allFileMatches as $fileMatch ) {
				$raw = $bindingMap[$fileMatch['filename']][$fileMatch['offset']] ?? null;
				$named = $namedMap[$fileMatch['filename']][$fileMatch['offset']] ?? null;
				if ( isset( $refused[$fileMatch['filename']][$fileMatch['offset']] ) ) {
					$bound = false;
				} elseif ( $raw === null && $named === null ) {
					$bound = null;
				} elseif ( !$parser instanceof Parser || ( $raw !== null && $named !== null ) ) {
					$bound = false;
				} else {
					$bound = $raw !== null ? BoundFileHooks::resolve( $parser, $raw ) :
						[ 'named' => $named, 'parser' => $parser,
							'requestedPage' => $requestedPages[$fileMatch['offset']] ?? null,
							'noEdit' => $noEdits[$fileMatch['offset']] ?? false ];
				}
				self::$fileBindings[$fileMatch['filename']][] = $bound;
			}

			// Strip our parameters ONLY from within file links, so that they do not
			// leak into captions. Scoping to the link is what keeps {{#slide:...}}
			// parser functions and <nowiki>-quoted documentation intact.
			$stripLegacy = static function ( string $segment ) use ( $ns ): string {
				return preg_replace_callback( '/\[\[' . $ns . ':([^\]]+)\]\]/i',
					static function ( $match ) {
						return preg_replace(
							'/\|(?:(?:layerset|layers?|layerslink)\s*=\s*[^|\]]+|layersbinding\s*=\s*[^|\]]*)/i',
							'', $match[0] );
					}, $segment );
			};
			$remaining = $text;
			$suffix = '';
			foreach ( array_reverse( $completeFileOptions, true ) as $occurrence ) {
				$end = $occurrence['start'] + $occurrence['length'];
				$stripPattern = isset( $defaults[$occurrence['start']] ) ?
					'/\A\s*(?:layerset|layers?|layersetid|layerslink|layersbinding)\s*=/i' :
					'/\A\s*(?:(?:layerset|layers?|layerslink)\s*=\s*.+|layersbinding\s*=.*)\z/is';
				$options = array_values( array_filter( $occurrence['options'], static fn ( string $option ): bool =>
					!preg_match( $stripPattern, $option ) ) );
				$filename = substr( $occurrence['target'], 5 );
				$creationClass = CreationOverlayControls::expandedImageClass( $parser, $occurrence,
					$namedMap[$filename][$occurrence['start']] ?? null );
				if ( $creationClass !== null ) {
					$options[] = $creationClass;
				}
				$suffix = '[[' . $occurrence['head'] . ( $options ? '|' . implode( '|', $options ) : '' ) . ']]' .
					$stripLegacy( substr( $remaining, $end ) ) . $suffix;
				$remaining = substr( $remaining, 0, $occurrence['start'] );
			}
			$text = $stripLegacy( $remaining ) . $suffix;
			self::log( 'Stripped layers parameters from file links' );
		} catch ( \Throwable $e ) {
			self::logError( 'InternalParseBeforeLinks error: ' . $e->getMessage() );
		}

		return true;
	}

	/** @param string[] $options Complete ordered top-level occurrence options */
	private static function hasNoEditOption( array $options ): bool {
		foreach ( $options as $option ) {
			if ( is_string( $option ) && strtolower( trim( $option ) ) === 'noedit' ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Determine if the current request targets a File namespace page.
	 *
	 * @return bool
	 */
	private static function isFilePageContext(): bool {
		try {
			$context = RequestContext::getMain();
			$title = $context->getTitle();
			return $title && $title->inNamespace( NS_FILE );
		} catch ( \Throwable $e ) {
			return false;
		}
	}
}
