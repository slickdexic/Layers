/**
 * Main Layers Editor - manages the overall editing interface and coordinates between components
 *
 * This is the orchestrator class that coordinates UI managers, canvas, toolbar, and layer panel.
 * Extracted modules handle specific concerns:
 * - EditorBootstrap: Initialization, hook handling, global error handlers
 * - RevisionManager: Revision and named layer set management
 * - DialogManager: Modal dialogs
 */
( function () {
	'use strict';

	// Use shared namespace helper (loaded via utils/NamespaceHelper.js)
	const getClass = ( window.Layers && window.Layers.Utils && window.Layers.Utils.getClass ) ||
		window.layersGetClass ||
		function ( namespacePath, globalName ) {
			// Minimal fallback - check namespace first, then global
			if ( namespacePath && typeof window !== 'undefined' && window.Layers ) {
				const parts = namespacePath.split( '.' );
				let obj = window.Layers;
				for ( const part of parts ) {
					obj = obj && obj[ part ];
				}
				if ( obj ) {
					return obj;
				}
			}
			return window[ globalName ] || null;
		};

	function insertLayer( editor, layerData ) {
		layerData = editor.validationManager.sanitizeLayerData( layerData );
		layerData.id = editor.apiManager.generateLayerId();
		layerData.visible = layerData.visible !== false && layerData.visible !== 0;

		const layers = [ layerData, ...( editor.stateManager.get( 'layers' ) || [] ) ];
		editor.stateManager.set( 'layers', layers );
		if ( editor.canvasManager ) { editor.canvasManager.renderLayers( layers ); }
		return { layerData, layers };
	}

	function pageUrl( editor, page ) {
		const url = new URL( window.location.href );
		url.searchParams.set( 'page', String( page ) );
		const name = editor.stateManager && editor.stateManager.get( 'currentSetName' );
		if ( name ) {
			url.searchParams.set( 'setname', name );
		}
		return url;
	}

	function pdfNavigator( api ) {
		const creation = api && api.pageOwnedCreation;
		return creation && !creation.transferred ? creation : api && api.pageOwnedBridge && api.pageOwnedBridge.pdfCoordinator;
	}
	const confirmedPageOwnedPublications = new WeakSet();

	// Resolve commonly used classes
	const EventTracker = getClass( 'Utils.EventTracker', 'EventTracker' );
	const EditorBootstrap = window.Layers && window.Layers.Core && window.Layers.Core.EditorBootstrap || window.EditorBootstrap;

	/**
	 * LayersEditor class - Main editor for MediaWiki Layers extension
	 */
class LayersEditor {
	/**
	 * Creates a new LayersEditor instance
	 *
	 * @param {Object} config - Configuration object
	 * @param {string} config.filename - Name of the file being edited
	 * @param {string} config.imageUrl - URL of the base image
	 * @param {HTMLElement} config.container - Container element for the editor
	 */
	constructor( config ) {
		// Validate dependencies using EditorBootstrap
		if ( EditorBootstrap && EditorBootstrap.validateDependencies ) {
			EditorBootstrap.validateDependencies();
		}

		this.config = config || {};
		this.filename = this.config.filename;
		this.containerElement = this.config.container;
		// Multi-page (PDF) context. Single-page files and images use page 1.
		this.page = Math.max( 1, parseInt( this.config.page, 10 ) || 1 );
		this.pageCount = Math.max( 1, parseInt( this.config.pageCount, 10 ) || 1 );
		// Carries unsaved work across page turns so navigation need not ask.
		const PageBufferClass = getClass( 'Editor.PageBuffer', 'PageBuffer' );
		this.pageBuffer = PageBufferClass ? new PageBufferClass() : null;
		this.canvasManager = null;
		this.layerPanel = null;
		this.toolbar = null;

		// Initialize EventTracker for memory-safe event listener management
		this.eventTracker = EventTracker ? new EventTracker() : null;
		this.isDestroyed = false;

		// Debug mode - check MediaWiki config first, then fallback to config
		this.debug = mw.config.get( 'wgLayersDebug' ) || this.config.debug || false;

		this.debugLog( '[LayersEditor] Constructor called with config:', this.config );

		// Set image URL from config
		this.imageUrl = this.config.imageUrl;

		// Initialize module registry
		this.initializeRegistry();

		// Initialize managers through registry
		this.initializeManagers();

		// Initialize state through StateManager
		this.initializeState();

		// BRIDGE: Provide backward-compatible editor.layers property
		this.defineLegacyLayersProperty();

		// Initialize HistoryManager (must be after layers property is defined)
		this.historyManager = this.registry.get( 'HistoryManager' );

		// Initialize extracted managers
		this.initializeExtractedManagers();

		this.init();
	}

	/**
	 * Initialize the module registry
	 *
	 * @private
	 */
	initializeRegistry() {
		// Resolve manager classes (prefer namespaced)
		const UIManager = getClass( 'UI.Manager', 'UIManager' );
		const EventManager = getClass( 'Core.EventManager', 'EventManager' );
		const APIManager = getClass( 'Core.APIManager', 'APIManager' );
		const ValidationManager = getClass( 'Validation.Manager', 'ValidationManager' );
		const StateManager = getClass( 'Core.StateManager', 'StateManager' );
		const HistoryManager = getClass( 'Core.HistoryManager', 'HistoryManager' );

		// Prefer layersRegistry; layersModuleRegistry is deprecated
		this.registry = window.layersRegistry;
		if ( !this.registry && window.layersModuleRegistry ) {
			if ( this.debug && typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
				mw.log.warn( '[LayersEditor] window.layersModuleRegistry is deprecated. Use window.layersRegistry instead.' );
			}
			this.registry = window.layersModuleRegistry;
		}
		if ( !this.registry ) {
			this.registry = this.createFallbackRegistry();
		}

		// Register manager factories with context
		if ( this.registry.register ) {
			this.registry.register( 'UIManager', () => new UIManager( this ), [] );
			this.registry.register( 'EventManager', () => new EventManager( this ), [] );
			this.registry.register( 'APIManager', () => new APIManager( this ), [] );
			this.registry.register( 'ValidationManager', () => new ValidationManager( this ), [] );
			this.registry.register( 'StateManager', () => new StateManager( this ), [] );
			this.registry.register( 'HistoryManager', () => new HistoryManager( { editor: this } ), [] );
		}
	}

	/**
	 * Create a fallback registry when none is available
	 * @return {Object} Fallback registry
	 * @private
	 */
	createFallbackRegistry () {
		// Resolve classes using namespace-first approach
		const UIManager = getClass( 'UI.Manager', 'UIManager' );
		const EventManager = getClass( 'Core.EventManager', 'EventManager' );
		const APIManager = getClass( 'Core.APIManager', 'APIManager' );
		const ValidationManager = getClass( 'Validation.Manager', 'ValidationManager' );
		const StateManager = getClass( 'Core.StateManager', 'StateManager' );
		const HistoryManager = getClass( 'Core.HistoryManager', 'HistoryManager' );
		const Toolbar = getClass( 'UI.Toolbar', 'Toolbar' );
		const LayerPanel = getClass( 'UI.LayerPanel', 'LayerPanel' );
		const CanvasManager = getClass( 'Canvas.Manager', 'CanvasManager' );

		// Cache instances so repeated get() calls return the same object
		const instances = {};

		return {
			get: ( name ) => {
				if ( instances[ name ] ) {
					return instances[ name ];
				}
				const constructors = {
					UIManager: () => ( typeof UIManager === 'function' ) ? new UIManager( this ) : this.createStubUIManager(),
					EventManager: () => ( typeof EventManager === 'function' ) ? new EventManager( this ) : { setupGlobalHandlers: function () {}, destroy: function () {}, handleKeyDown: function () {} },
					APIManager: () => ( typeof APIManager === 'function' ) ? new APIManager( this ) : { loadLayers: function () { return Promise.resolve( {} ); }, saveLayers: function () { return Promise.resolve( {} ); }, destroy: function () {} },
					ValidationManager: () => ( typeof ValidationManager === 'function' ) ? new ValidationManager( this ) : { checkBrowserCompatibility: function () { return true; }, sanitizeLayerData: function ( d ) { return d; }, validateLayers: function () { return true; }, destroy: function () {} },
					StateManager: () => ( typeof StateManager === 'function' ) ? new StateManager( this ) : this.createStubStateManager(),
					HistoryManager: () => ( typeof HistoryManager === 'function' ) ? new HistoryManager( { editor: this } ) : { saveState: function () {}, updateUndoRedoButtons: function () {}, undo: function () { return true; }, redo: function () { return true; }, canUndo: function () { return false; }, canRedo: function () { return false; }, destroy: function () {} },
					Toolbar: () => ( typeof Toolbar === 'function' ) ? new Toolbar( { container: ( this.uiManager && this.uiManager.toolbarContainer ) || document.createElement( 'div' ), editor: this } ) : { destroy: function () {}, setActiveTool: function () {}, updateUndoRedoState: function () {}, updateDeleteState: function () {}, updateAlignmentButtons: function () {} },
					LayerPanel: () => ( typeof LayerPanel === 'function' ) ? new LayerPanel( { container: ( this.uiManager && this.uiManager.layerPanelContainer ) || document.createElement( 'div' ), editor: this } ) : { destroy: function () {}, selectLayer: function () {}, updateLayerList: function () {} },
					CanvasManager: () => ( typeof CanvasManager === 'function' ) ? new CanvasManager( { container: ( this.uiManager && this.uiManager.canvasContainer ) || document.createElement( 'div' ), editor: this, backgroundImageUrl: this.imageUrl, baseWidth: this.config.baseWidth || null, baseHeight: this.config.baseHeight || null, exactBackground: Boolean( this.config.pageOwned ), isSlide: this.stateManager && this.stateManager.get( 'isSlide' ) || false } ) : { destroy: function () {}, renderLayers: function () {}, events: { destroy: function () {} } }
				};
				if ( constructors[ name ] ) {
					instances[ name ] = constructors[ name ]();
					return instances[ name ];
				}
				throw new Error( `Module ${name} not found` );
			}
		};
	}

	/**
	 * Create a stub UI manager
	 * @return {Object} Stub UI manager
	 * @private
	 */
	createStubUIManager () {
		const stub = {};
		stub.container = document.createElement( 'div' );
		stub.toolbarContainer = document.createElement( 'div' );
		stub.layerPanelContainer = document.createElement( 'div' );
		stub.canvasContainer = document.createElement( 'div' );
		stub.createInterface = function () {};
		stub.destroy = function () {};
		stub.showSpinner = function () {};
		stub.hideSpinner = function () {};
		stub.showBrowserCompatibilityWarning = function () {};
		return stub;
	}

	/**
	 * Create a stub state manager
	 * @return {Object} Stub state manager
	 * @private
	 */
	createStubStateManager () {
		const store = {};
		return {
			set: function ( k, v ) { store[ k ] = v; },
			get: function ( k ) { return store[ k ]; },
			subscribe: function () {},
			setDirty: function () {},
			isDirty: function () { return false; },
			getLayers: function () { return store.layers || []; },
			destroy: function () {}
		};
	}

	/**
	 * Initialize managers through registry
	 * @private
	 */
	initializeManagers () {
		this.uiManager = this.registry.get( 'UIManager' );
		this.eventManager = this.registry.get( 'EventManager' );
		this.apiManager = this.registry.get( 'APIManager' );
		this.validationManager = this.registry.get( 'ValidationManager' );
		this.stateManager = this.registry.get( 'StateManager' );

		// Ensure state manager is valid
		if ( !this.stateManager || typeof this.stateManager.set !== 'function' ) {
			this.stateManager = this.createStubStateManager();
		}

		// Initialize draft manager for auto-save and recovery
		const DraftManager = ( window.Layers && window.Layers.Editor &&
			window.Layers.Editor.DraftManager ) || window.DraftManager;
		if ( DraftManager && !this.config.pageOwned ) {
			this.draftManager = new DraftManager( this );
		}
	}

	/**
	 * Initialize state through StateManager
	 * @private
	 */
	initializeState () {
		if ( this.stateManager && typeof this.stateManager.set === 'function' ) {
			this.stateManager.set( 'layers', [] );
			this.stateManager.set( 'selectedLayerIds', [] );
			this.stateManager.set( 'isDirty', false );
			this.stateManager.set( 'currentTool', 'pointer' );
			this.stateManager.set( 'baseWidth', null );
			this.stateManager.set( 'baseHeight', null );
			this.stateManager.set( 'allLayerSets', [] );
			this.stateManager.set( 'currentLayerSetId', null );
			// Named Layer Sets state - use initialSetName from config if provided.
			// Empty means the server resolves the image's current set on load/save.
			this.stateManager.set( 'namedSets', [] );
			this.stateManager.set( 'currentSetName', this.config.initialSetName || '' );

			// Slide mode state - initialized from config
			this.stateManager.set( 'isSlide', this.config.isSlide || false );
			this.stateManager.set( 'slideName', this.config.slideName || null );
			if ( this.config.isSlide ) {
				// For slides, use config dimensions as base dimensions
				this.stateManager.set( 'slideCanvasWidth', this.config.canvasWidth || 800 );
				this.stateManager.set( 'slideCanvasHeight', this.config.canvasHeight || 600 );
				// Default to white background if not specified (matches server config LayersSlideDefaultBackground)
				this.stateManager.set( 'slideBackgroundColor', this.config.backgroundColor || '#ffffff' );
				this.stateManager.set( 'baseWidth', this.config.canvasWidth || 800 );
				this.stateManager.set( 'baseHeight', this.config.canvasHeight || 600 );
			}
		}
	}

	/**
	 * Define legacy layers property for backward compatibility
	 * @private
	 */
	defineLegacyLayersProperty () {
		Object.defineProperty( this, 'layers', {
			get: () => this.stateManager.getLayers(),
			set: ( layers ) => {
				if ( Array.isArray( layers ) ) {
					this.stateManager.set( 'layers', layers );
				}
			},
			enumerable: true,
			configurable: true
		} );

		// Alias 'container' to 'containerElement' for backward compatibility
		// Some components reference editor.container instead of editor.containerElement
		Object.defineProperty( this, 'container', {
			get: () => this.containerElement,
			enumerable: true,
			configurable: true
		} );
	}

	/**
	 * Subscribe to selection changes to update toolbar alignment buttons
	 * @private
	 */
	subscribeToSelectionChanges () {
		if ( !this.stateManager || typeof this.stateManager.subscribe !== 'function' ) {
			return;
		}
		// Subscribe to selection changes to update UI (alignment buttons, delete button)
		this.selectionUnsubscribe = this.stateManager.subscribe( 'selectedLayerIds', () => {
			this.updateUIState();
		} );
		let pending;
		this.dirtyUnsubscribe = this.stateManager.subscribe( 'isDirty', () => {
			this.updateSaveButtonState();
			const creation = this.apiManager?.pageOwnedCreation;
			// A new PDF can only snapshot a completed edit, after queued writes and gestures.
			if ( !creation?.host || creation.transferred ) {
				return this.refreshPageControls();
			}
			if ( pending === creation ) { return; }
			pending = creation;
			queueMicrotask( () => {
				if ( pending !== creation ) { return; }
				pending = null;
				if ( !this.isDestroyed && !creation.closed && !creation.disposed && !creation.transferred &&
					this.apiManager?.pageOwnedCreation === creation && !creation.host.gestureActive ) {
					this.refreshPageControls();
				}
			} );
		} );
	}

	/**
	 * Initialize extracted managers (RevisionManager, DialogManager, GroupManager)
	 * @private
	 */
	initializeExtractedManagers () {
		// Initialize RevisionManager
		const RevisionManager = getClass( 'Core.RevisionManager', 'RevisionManager' );
		if ( typeof RevisionManager === 'function' ) {
			this.revisionManager = new RevisionManager( { editor: this } );
		}

		// Initialize DialogManager
		const DialogManager = getClass( 'UI.DialogManager', 'DialogManager' );
		if ( typeof DialogManager === 'function' ) {
			this.dialogManager = new DialogManager( { editor: this } );
		}

		// Initialize GroupManager for layer grouping
		const GroupManager = getClass( 'Core.GroupManager', 'GroupManager' );
		if ( typeof GroupManager === 'function' ) {
			this.groupManager = new GroupManager( { editor: this } );
		}
	}

	/**
	 * Debug logging utility
	 * @param {...*} args Arguments to log
	 */
	debugLog ( ...rawArgs ) {
		if ( this.debug && mw.log ) {
			const sanitizedArgs = rawArgs
				.map( ( arg ) => this.sanitizeLogMessage( arg ) );
			mw.log( ...sanitizedArgs );
		}
	}

	/**
	 * Error logging utility
	 * @param {...*} args Arguments to log
	 */
	errorLog ( ...rawArgs ) {
		const sanitizedArgs = rawArgs
			.map( ( arg ) => this.sanitizeLogMessage( arg ) );
		if ( mw.log ) {
			mw.log.error( ...sanitizedArgs );
		}
	}

	/**
	 * Sanitize log messages to prevent sensitive information disclosure.
	 * Delegates to shared LogSanitizer utility.
	 * @param {*} message The message to sanitize
	 * @return {*} Sanitized message
	 */
	sanitizeLogMessage ( message ) {
		const sanitizer = window.Layers && window.Layers.Utils && window.Layers.Utils.sanitizeLogMessage;
		return sanitizer ? sanitizer( message ) : message;
	}

	/**
	 * Render layers on canvas (bridge method)
	 * @param {Array} layers Optional array of layers to render
	 */
	renderLayers ( layers ) {
		if ( this.canvasManager && typeof this.canvasManager.renderLayers === 'function' ) {
			this.canvasManager.renderLayers( layers || this.stateManager.getLayers() );
		}
	}

	/**
	 * Check if editor has unsaved changes
	 * @return {boolean} True if there are unsaved changes
	 */
	isDirty () {
		return this.stateManager.isDirty();
	}

	/**
	 * Mark editor as having unsaved changes
	 */
	markDirty () {
		this.stateManager.setDirty( true );
	}

	/**
	 * Mark editor as clean (no unsaved changes)
	 */
	markClean () {
		this.stateManager.setDirty( false );
	}

	/**
	 * Undo last action
	 * @return {boolean|Promise<boolean>} Whether the change was undone
	 */
	undo () {
		return this._stepEditorHistory( 'undo' );
	}

	/**
	 * Redo last undone action
	 * @return {boolean|Promise<boolean>} Whether the change was redone
	 */
	redo () {
		return this._stepEditorHistory( 'redo' );
	}

	/** Announce only completed user actions. A PDF page transfer can finish asynchronously. */
	_stepEditorHistory ( direction ) {
		const history = this.historyManager;
		if ( typeof history?.[ direction ] !== 'function' ) {
			return false;
		}
		const finish = ( changed ) => {
			if ( changed === true && !this.isDestroyed && this.historyManager === history ) {
				this.layerPanel?.announceToScreenReader?.( direction === 'undo' ?
					this.getMessage( 'layers-history-undone', 'Change undone.' ) :
					this.getMessage( 'layers-history-redone', 'Change redone.' ) );
			}
			return changed;
		};
		const result = history[ direction ]();
		return result?.then ? result.then( finish ) : finish( result );
	}

	/**
	 * Initialize the editor
	 */
	init () {
		document.title = '🔄 Layers Editor Loading...';
		this.debugLog( '[LayersEditor] init() method called' );

		// Check browser compatibility first
		if ( !this.validationManager.checkBrowserCompatibility() ) {
			this.uiManager.showBrowserCompatibilityWarning();
			return;
		}

		// Create the main editor interface
		this.uiManager.createInterface();
		this.debugLog( '[LayersEditor] UI Manager created interface' );

		// Register and initialize UI components
		this.initializeUIComponents();

		// Initialize LayerSetManager if available
		const LayerSetManagerClass = getClass( 'Core.LayerSetManager', 'LayerSetManager' );
		if ( typeof LayerSetManagerClass === 'function' ) {
			this.layerSetManager = new LayerSetManagerClass( {
				editor: this,
				stateManager: this.stateManager,
				apiManager: this.apiManager,
				uiManager: this.uiManager,
				debug: this.debug
			} );
		}

		// Load existing layers
		this.loadInitialLayers();

		// Set up event handlers
		this.eventManager.setupGlobalHandlers();
		this.setupCloseButton();
		this.setupModalCloseListener();

		document.title = '🎨 Layers Editor - ' + ( this.filename || 'Unknown File' );
	}

	/**
	 * Initialize UI components (toolbar, layer panel, canvas)
	 * @private
	 */
	initializeUIComponents () {
		// Register UI component factories using namespaced classes
		const ToolbarClass = getClass( 'UI.Toolbar', 'Toolbar' );
		const LayerPanelClass = getClass( 'UI.LayerPanel', 'LayerPanel' );
		const CanvasManagerClass = getClass( 'Canvas.Manager', 'CanvasManager' );

		if ( this.registry.register ) {
			this.registry.register( 'Toolbar', () => new ToolbarClass( {
				container: this.uiManager.toolbarContainer,
				editor: this
			} ), [] );
			this.registry.register( 'LayerPanel', () => new LayerPanelClass( {
				container: this.uiManager.layerPanelContainer,
				editor: this
			} ), [] );
			this.registry.register( 'CanvasManager', () => new CanvasManagerClass( {
				container: this.uiManager.canvasContainer,
				editor: this,
				backgroundImageUrl: this.imageUrl,
				baseWidth: this.config.baseWidth || null,
				baseHeight: this.config.baseHeight || null,
				exactBackground: Boolean( this.config.pageOwned ),
				isSlide: this.stateManager.get( 'isSlide' ) || false
			} ), [] );
		}

		// Initialize components
		this.toolbar = this.registry.get( 'Toolbar' );
		this.layerPanel = this.registry.get( 'LayerPanel' );
		this.canvasManager = this.registry.get( 'CanvasManager' );

		// Configure slide mode if applicable
		if ( this.stateManager.get( 'isSlide' ) && this.canvasManager ) {
			const slideWidth = this.stateManager.get( 'slideCanvasWidth' ) || 800;
			const slideHeight = this.stateManager.get( 'slideCanvasHeight' ) || 600;
			const slideBackgroundColor = this.stateManager.get( 'slideBackgroundColor' ) || 'transparent';

			// Set canvas dimensions for slide
			this.canvasManager.setBaseDimensions( slideWidth, slideHeight );
			// Enable slide mode (no background image)
			this.canvasManager.setSlideMode( true );
			// Set slide background color
			this.canvasManager.setBackgroundColor( slideBackgroundColor );

			this.debugLog( '[LayersEditor] Slide mode configured: ' +
				slideWidth + 'x' + slideHeight + ', bg=' + slideBackgroundColor );
		}

		// Subscribe to selection changes to update toolbar alignment buttons
		this.subscribeToSelectionChanges();

		this.debugLog( '[LayersEditor] UI components initialized' );
	}

	/**
	 * Load initial layers from API
	 * If config.initialSetName is provided (deep link), load that specific set
	 * If config.autoCreate is true and the set doesn't exist, auto-create it
	 * @private
	 */
	loadInitialLayers () {
		// Check for deep link: load specific set if initialSetName is provided
		const initialSetName = this.config.initialSetName;
		const autoCreate = this.config.autoCreate || false;
		const loadPromise = !this.config.pageOwned && initialSetName
			? this.apiManager.loadLayersBySetName( initialSetName, { initial: true } )
			: this.apiManager.loadLayers( true );

		if ( initialSetName ) {
			this.debugLog( '[LayersEditor] Loading initial set via deep link:', initialSetName,
				autoCreate ? '(autoCreate enabled)' : '' );
		}

		loadPromise.then( ( data ) => {
			if ( this.isDestroyed ) {
				return;
			}

			if ( this.config.pageOwned ) {
				return; // The page-owned bridge initializes exact state, rendering and undo.
			}

			this.debugLog( '[LayersEditor] API loadLayers completed' );

			// Check if we need to auto-create the set
			// This happens when autoCreate is true and no layerset was returned
			const needsAutoCreate = autoCreate && initialSetName &&
				( !data || !data.currentLayerSetId );

			if ( needsAutoCreate ) {
				this.debugLog( '[LayersEditor] Set does not exist, auto-creating:', initialSetName );
				this.autoCreateLayerSet( initialSetName );
				return; // autoCreateLayerSet will handle the rest
			}

			if ( data && data.layers ) {
				const normalizedLayers = this.normalizeLayers( data.layers );
				this.layerPanel?.markInitialSavedLayers?.( normalizedLayers );
				this.stateManager.set( 'layers', normalizedLayers );
			} else {
				this.stateManager.set( 'layers', [] );
			}

			if ( data && data.baseWidth ) {
				this.stateManager.set( 'baseWidth', data.baseWidth );
				if ( this.canvasManager && this.canvasManager.setBaseDimensions ) {
					this.canvasManager.setBaseDimensions( data.baseWidth, data.baseHeight );
				}
			}
			if ( data && data.baseHeight ) {
				this.stateManager.set( 'baseHeight', data.baseHeight );
			}
			if ( data && data.allLayerSets ) {
				this.stateManager.set( 'allLayerSets', data.allLayerSets );
			}
			if ( data && data.currentLayerSetId ) {
				this.stateManager.set( 'currentLayerSetId', data.currentLayerSetId );
			}

			const layers = this.stateManager.get( 'layers' ) || [];
			if ( this.canvasManager ) {
				this.canvasManager.renderLayers( layers );
			}

			// Check for unsaved draft recovery (async, doesn't block UI)
			if ( this.draftManager && typeof this.draftManager.checkAndRecoverDraft === 'function' ) {
				this.draftManager.checkAndRecoverDraft().catch( ( err ) => {
					if ( typeof mw !== 'undefined' && mw.log ) {
						mw.log.warn( '[LayersEditor] Draft recovery check failed:', err );
					}
				} );
			}

			// Use saveInitialState to clear any premature history entries
			// and establish correct baseline for undo/redo
			if ( this.historyManager && typeof this.historyManager.saveInitialState === 'function' ) {
				this.historyManager.saveInitialState();
			} else {
				this.saveState( 'initial' );
			}
		} ).catch( ( error ) => {
			if ( this.isDestroyed ) {
				return;
			}
			this.debugLog( '[LayersEditor] API loadLayers failed:', error );
			if ( this.config.pageOwned ) {
				if ( this.uiManager ) {
					this.uiManager.hideSpinner();
				}
				return; // Never replace unavailable historical data with a blank editable document.
			}

			// If autoCreate is enabled and we failed to load, try to auto-create
			if ( !this.config.pageOwned && autoCreate && initialSetName ) {
				this.debugLog( '[LayersEditor] Load failed, attempting auto-create:', initialSetName );
				this.autoCreateLayerSet( initialSetName );
				return;
			}

			this.stateManager.set( 'layers', [] );
			if ( this.canvasManager ) {
				this.canvasManager.renderLayers( [] );
			}
			// Use saveInitialState to clear any premature history entries
			if ( this.historyManager && typeof this.historyManager.saveInitialState === 'function' ) {
				this.historyManager.saveInitialState();
			} else {
				this.saveState( 'initial' );
			}
		} );
	}

	/**
	 * Auto-create a new layer set when opened via deep link
	 * This is called when config.autoCreate is true and the requested set doesn't exist
	 * @param {string} setName - Name of the set to create
	 * @private
	 */
	autoCreateLayerSet ( setName ) {
		this.debugLog( '[LayersEditor] Auto-creating layer set:', setName );

		// Use the LayerSetManager if available (preferred)
		if ( this.layerSetManager && typeof this.layerSetManager.createNewLayerSet === 'function' ) {
			this.layerSetManager.createNewLayerSet( setName ).then( ( success ) => {
				if ( success ) {
					this.showAutoCreateNotification( setName );
				}
				this.finalizeInitialState();
			} ).catch( ( err ) => {
				// Log error but continue - show empty editor
				this.debugWarn( '[LayersEditor] Auto-create failed:', err );
				this.finalizeInitialState();
			} );
			return;
		}

		// Fallback: manually create the set state
		this.stateManager.set( 'layers', [] );
		this.stateManager.set( 'currentSetName', setName );
		this.stateManager.set( 'currentLayerSetId', null );
		this.stateManager.set( 'isDirty', true );

		// Add to named sets list (use immutable pattern for state tracking)
		const existingNamedSets = this.stateManager.get( 'namedSets' ) || [];
		const userName = mw.config.get( 'wgUserName' ) || 'Anonymous';
		const updatedNamedSets = [ ...existingNamedSets, {
			name: setName,
			revision_count: 0,
			latest_revision: null,
			latest_timestamp: null,
			latest_user_name: userName
		} ];
		this.stateManager.set( 'namedSets', updatedNamedSets );

		// Update UI
		if ( this.canvasManager ) {
			this.canvasManager.renderLayers( [] );
		}

		// Update selectors
		this.buildSetSelector();
		this.buildRevisionSelector();

		// Show notification
		this.showAutoCreateNotification( setName );

		// Finalize initial state
		this.finalizeInitialState();
	}

	/**
	 * Show notification that a layer set was auto-created
	 * @param {string} setName - Name of the created set
	 * @private
	 */
	showAutoCreateNotification ( setName ) {
		if ( typeof mw !== 'undefined' && mw.notify ) {
			const message = mw.message( 'layers-set-auto-created', setName ).text();
			mw.notify( message, { type: 'info', autoHide: true, autoHideSeconds: 5 } );
		}
	}

	/**
	 * Finalize the initial state after loading or creating a set
	 * @private
	 */
	finalizeInitialState () {
		if ( this.historyManager && typeof this.historyManager.saveInitialState === 'function' ) {
			this.historyManager.saveInitialState();
		} else {
			this.saveState( 'initial' );
		}
		this.updateSaveButtonState();
	}

	/**
	 * Set up close button handler
	 * @private
	 */
	setupCloseButton () {
		const closeBtn = this.uiManager.container.querySelector( '.layers-header-close' );
		if ( closeBtn ) {
			const closeHandler = () => {
				this.cancel( true );
			};
			this.trackEventListener( closeBtn, 'click', closeHandler );
		}
	}

	/**
	 * Set up postMessage listener for modal close requests.
	 * When the editor runs inside an iframe modal, the parent page sends
	 * 'layers-editor-request-close' when the user presses Escape. This
	 * triggers the editor's own cancel flow which checks for unsaved changes.
	 * @private
	 */
	setupModalCloseListener () {
		const isModalMode = typeof mw !== 'undefined' && mw.config &&
			mw.config.get( 'wgLayersIsModalMode' );
		if ( !isModalMode || window.parent === window ) {
			return;
		}

		this._modalCloseHandler = ( event ) => {
			if ( event.origin !== window.location.origin ) {
				return;
			}
			if ( event.data && event.data.type === 'layers-editor-request-close' ) {
				if ( this.stateManager && this.stateManager.get( 'currentTool' ) !== 'pointer' ) {
					this.setCurrentTool( 'pointer' );
				} else {
					this.cancel( true );
				}
			}
		};
		window.addEventListener( 'message', this._modalCloseHandler );
	}

	/**
	 * Add a new layer to the editor
	 * @param {Object} layerData - Layer data object
	 */
	addLayer ( layerData ) {
		const { layerData: inserted } = insertLayer( this, layerData );
		this.markDirty();
		this.selectLayer( inserted.id );
		this.saveState( 'Add layer' );
	}

	/**
	 * Add a new layer without selecting it
	 * Used for marker auto-number mode where the tool should stay active
	 * @param {Object} layerData - Layer data object
	 */
	addLayerWithoutSelection ( layerData ) {
		const { layers } = insertLayer( this, layerData );
		// Update layer panel without selecting the new layer
		if ( this.layerPanel ) {
			this.layerPanel.updateLayerList( layers );
		}
		this.markDirty();
		this.saveState( 'Add layer' );
	}

	/**
	 * Create a custom shape layer from shape library data
	 *
	 * Supports both single-path shapes (legacy) and multi-path compound shapes.
	 * Multi-path shapes (like safety signs) have colors baked into the path data.
	 *
	 * @param {Object} shapeData - Shape data from the shape library
	 * @param {string} shapeData.id - Shape ID (e.g., 'arrows/right')
	 * @param {string} [shapeData.svg] - Complete SVG markup string (new format)
	 * @param {string} [shapeData.path] - SVG path data (single-path shapes)
	 * @param {Array} [shapeData.paths] - Multi-path array [{path, fill, stroke}]
	 * @param {number[]} shapeData.viewBox - ViewBox [x, y, width, height]
	 * @param {string} [shapeData.nameKey] - i18n key for shape name
	 */
	createCustomShapeLayer ( shapeData ) {
		// Validate: need svg, path, or paths array
		const hasSvg = shapeData && shapeData.svg;
		const hasPath = shapeData && shapeData.path;
		const hasPaths = shapeData && shapeData.paths && Array.isArray( shapeData.paths );

		if ( !shapeData || !shapeData.viewBox || ( !hasSvg && !hasPath && !hasPaths ) ) {
			if ( this.debug ) {
				this.errorLog( 'createCustomShapeLayer: Invalid shape data', shapeData );
			}
			return;
		}

		const viewBox = shapeData.viewBox;
		const viewBoxWidth = viewBox[ 2 ];
		const viewBoxHeight = viewBox[ 3 ];

		// Get canvas center for placement
		const canvasEl = this.canvasManager ? this.canvasManager.canvas : null;
		const canvasWidth = canvasEl ? canvasEl.width : 800;
		const canvasHeight = canvasEl ? canvasEl.height : 600;

		// Calculate position accounting for zoom/pan
		let centerX = canvasWidth / 2;
		let centerY = canvasHeight / 2;

		if ( this.canvasManager ) {
			// zoom, panX, panY are stored directly on canvasManager, not on zoomPanController
			const zoom = this.canvasManager.zoom || 1;
			const panX = this.canvasManager.panX || 0;
			const panY = this.canvasManager.panY || 0;
			// Convert canvas center to world coordinates
			centerX = ( centerX - panX ) / zoom;
			centerY = ( centerY - panY ) / zoom;
		}

		// Default size (scale to ~100px while preserving aspect ratio)
		const targetSize = 100;
		const aspectRatio = viewBoxWidth / viewBoxHeight;
		let width, height;

		if ( aspectRatio >= 1 ) {
			width = targetSize;
			height = targetSize / aspectRatio;
		} else {
			height = targetSize;
			width = targetSize * aspectRatio;
		}

		// Create the layer data
		const layerData = {
			type: 'customShape',
			shapeId: shapeData.id,
			viewBox: shapeData.viewBox,
			x: centerX - width / 2,
			y: centerY - height / 2,
			width: width,
			height: height,
			name: shapeData.nameKey ?
				this.getMessage( shapeData.nameKey, shapeData.id.split( '/' ).pop() ) :
				shapeData.id.split( '/' ).pop()
		};

		// Handle multi-path vs single-path vs SVG shapes
		if ( hasSvg ) {
			// New SVG format - store the complete SVG markup
			layerData.svg = shapeData.svg;

			// Get current style settings from toolbar for stroke color only
			let toolbarStroke = '#000000';

			if ( this.toolbar && this.toolbar.styleControls ) {
				const styleOpts = this.toolbar.styleControls.getStyleOptions();
				toolbarStroke = styleOpts.stroke || styleOpts.color || toolbarStroke;
			}

			// Use shape's default colors or toolbar settings
			// NOTE: We do NOT set strokeWidth for SVG shapes - the stroke widths are
			// baked into the SVG and scale correctly with the viewBox.
			layerData.stroke = shapeData.defaultStroke || toolbarStroke;
			layerData.fill = shapeData.defaultFill || 'none';
		} else if ( hasPaths ) {
			// Multi-path compound shapes (e.g., safety signs)
			// Colors are baked into the paths array - don't override with toolbar
			layerData.paths = shapeData.paths;
			layerData.isMultiPath = true;
		} else {
			// Single-path shapes (legacy format)
			layerData.path = shapeData.path;
			layerData.strokeOnly = shapeData.strokeOnly || false;
			layerData.fillRule = shapeData.fillRule || 'nonzero';

			// Get current style settings from toolbar as fallbacks
			let toolbarStroke = '#000000';
			let toolbarFill = 'transparent';
			let toolbarStrokeWidth = 2;

			if ( this.toolbar && this.toolbar.styleControls ) {
				const styleOpts = this.toolbar.styleControls.getStyleOptions();
				toolbarStroke = styleOpts.stroke || styleOpts.color || toolbarStroke;
				toolbarFill = styleOpts.fill || toolbarFill;
				toolbarStrokeWidth = styleOpts.strokeWidth || toolbarStrokeWidth;
			}

			// Determine fill and stroke based on shape type
			// Priority: shape defaults > toolbar settings > hardcoded defaults
			let stroke, fill, strokeWidth;

			if ( shapeData.strokeOnly ) {
				// Stroke-only icons: no fill, use shape's stroke color or toolbar
				fill = 'transparent';
				stroke = shapeData.defaultStroke || toolbarStroke;
				strokeWidth = shapeData.strokeWidth || toolbarStrokeWidth;
			} else {
				// Filled shapes: use shape's default colors if provided
				fill = shapeData.defaultFill || toolbarFill;
				stroke = shapeData.defaultStroke || toolbarStroke;
				strokeWidth = toolbarStrokeWidth;
			}

			layerData.stroke = stroke;
			layerData.fill = fill;
			layerData.strokeWidth = strokeWidth;
		}

		this.addLayer( layerData );

		// Switch to pointer tool after adding shape so user can interact with it
		this.setCurrentTool( 'pointer' );
	}

	/** Apply a property edit, coalescing history unless marked discrete. */
	updateLayer ( layerId, changes, options = {} ) {
		try {
			if ( Object.prototype.hasOwnProperty.call( changes, 'outerRadius' ) &&
				!Object.prototype.hasOwnProperty.call( changes, 'radius' ) ) {
				changes.radius = changes.outerRadius;
			}

			// Keep targets literal for validation. Text cleanup could silently change the destination.
			const literal = this.config?.pageOwned ? changes : {};
			changes = this.validationManager.sanitizeLayerData( changes );

			const layers = this.stateManager.get( 'layers' ) || [];
			const layerIndex = layers.findIndex( ( l ) => l.id === layerId );
			if ( layerIndex !== -1 ) {
				const updatedLayer = { ...layers[ layerIndex ] };
				if ( updatedLayer.type === 'arrow' ) {
					window.ArrowGeometry.prepareTail( updatedLayer, changes );
				}
				Object.assign( updatedLayer, changes );
				if ( options.resetHover || [ 'link', 'hoverText', 'hoverOnly', 'revealOnHover' ].some( key => Object.hasOwn( literal, key ) ) ) {
					window.Layers.UI.updateLayerLink( updatedLayer, literal, options.resetHover );
				}
				if ( options.plainText ) {
					delete updatedLayer.richText;
				}
				const bridge = this.apiManager && this.apiManager.pageOwnedBridge;
				const namedDiscrete = options.discrete && options.historyDescription;
				// Preserve an earlier pending property edit before a distinct named action.
				if ( namedDiscrete && this._updateLayerSaveTimer && !this._savePromise &&
					( !bridge || ( !bridge.disposed && bridge.session.getStatus().phase === 'ready' ) ) ) {
					clearTimeout( this._updateLayerSaveTimer );
					this._updateLayerSaveTimer = null;
					this._pendingLayerHistory = null;
					this.saveState( 'Update layer' );
				}
				const updatedLayers = layers.slice();
				updatedLayers[ layerIndex ] = updatedLayer;
				this.stateManager.set( 'layers', updatedLayers );

				// Throttle redraw to prevent canvas crashes during rapid property changes
				if ( !this._updateLayerRenderScheduled ) {
					this._updateLayerRenderScheduled = true;
					window.requestAnimationFrame( () => {
						this._updateLayerRenderScheduled = false;
						if ( this.canvasManager ) {
							this.canvasManager.redraw();
						}
					} );
				}
				this.markDirty();

				// Debounce history save to prevent undo flooding during rapid
				// property changes (e.g., slider drags). Coalesces rapid updates
				// into a single undo entry after 300ms of inactivity.
				if ( this._updateLayerSaveTimer ) {
					clearTimeout( this._updateLayerSaveTimer );
				}
				const description = namedDiscrete || 'Update layer';
				if ( options.discrete && ( !namedDiscrete || !this._savePromise ) ) {
					this._updateLayerSaveTimer = null;
					this._pendingLayerHistory = null;
					this.saveState( description );
					return;
				}
				const record = ( immediate = false ) => {
					if ( this._updateLayerSaveTimer !== timer ) { return false; }
					const available = !this.isDestroyed && !this._closeCompleted && !( bridge && ( bridge.disposed ||
						bridge !== ( this.apiManager && this.apiManager.pageOwnedBridge ) ||
						bridge.session.getStatus().phase !== 'ready' ) );
					if ( immediate && ( !available || this._savePromise || this.historyManager?.batchMode ) ) {
						return false;
					}
					let settled = !immediate;
					try {
						if ( !available ) { return false; }
						if ( namedDiscrete || this.historyManager?.hasLayerHistoryChanges?.() !== false ) {
							this.saveState( description );
						}
						settled = true;
						return true;
					} catch ( error ) {
						if ( !immediate ) { throw error; }
						return false;
					} finally {
						if ( settled && this._updateLayerSaveTimer === timer ) {
							clearTimeout( timer );
							this._updateLayerSaveTimer = null;
							this._pendingLayerHistory = null;
						}
					}
				};
				const recordLater = () => record();
				const timer = setTimeout( () => {
					// Publication freezes its history checkpoint; record newer edits once it settles.
					if ( this._savePromise ) { this._savePromise.then( recordLater, recordLater ); }
					else { record(); }
				}, 300 );
				this._updateLayerSaveTimer = timer;
				this._pendingLayerHistory = record;
				// A named discrete action must become undoable as soon as publication settles.
				if ( namedDiscrete && this._savePromise ) { this._savePromise.then( recordLater, recordLater ); }
			}
		} catch ( error ) {
			if ( this.debug ) {
				this.errorLog( 'Error in updateLayer:', error );
			}
			if ( window.mw && window.mw.notify ) {
				mw.notify( 'Error updating layer', { type: 'error' } );
			}
		}
	}

	/** Complete the exact pending property checkpoint before stepping editor history. */
	settlePendingLayerHistory () {
		return !this._updateLayerSaveTimer || this._pendingLayerHistory?.( true ) === true;
	}

	/**
	 * Remove a layer from the editor
	 * @param {string} layerId - ID of the layer to remove
	 */
	removeLayer ( layerId ) {
		if ( this.getLayerById( layerId ) ) {
			this.layerPanel?.folderController?.deleteSelection( [ layerId ], false );
		}
	}

	/**
	 * Get a layer by its ID
	 * @param {string} layerId - ID of the layer
	 * @return {Object|undefined} The layer object or undefined
	 */
	getLayerById ( layerId ) {
		const layers = this.stateManager.get( 'layers' ) || [];
		return layers.find( ( layer ) => layer.id === layerId );
	}

	// Revision Management - Delegate to RevisionManager

	/**
	 * Parse MediaWiki binary(14) timestamp format
	 * @param {string} mwTimestamp MediaWiki timestamp string
	 * @return {Date} Parsed date object
	 */
	parseMWTimestamp ( mwTimestamp ) {
		if ( this.revisionManager ) {
			return this.revisionManager.parseMWTimestamp( mwTimestamp );
		}
		// Fallback
		if ( !mwTimestamp || typeof mwTimestamp !== 'string' ) {
			return new Date();
		}
		const year = parseInt( mwTimestamp.substring( 0, 4 ), 10 );
		const month = parseInt( mwTimestamp.substring( 4, 6 ), 10 ) - 1;
		const day = parseInt( mwTimestamp.substring( 6, 8 ), 10 );
		const hour = parseInt( mwTimestamp.substring( 8, 10 ), 10 );
		const minute = parseInt( mwTimestamp.substring( 10, 12 ), 10 );
		const second = parseInt( mwTimestamp.substring( 12, 14 ), 10 );
		return new Date( Date.UTC( year, month, day, hour, minute, second ) );
	}

	buildRevisionSelector () {
		if ( this.revisionManager ) {
			this.revisionManager.buildRevisionSelector();
		}
	}

	updateRevisionLoadButton () {
		if ( this.revisionManager ) {
			this.revisionManager.updateRevisionLoadButton();
		}
	}

	buildSetSelector () {
		if ( this.revisionManager ) {
			this.revisionManager.buildSetSelector();
		}
	}

	updateNewSetButtonState () {
		if ( this.revisionManager ) {
			this.revisionManager.updateNewSetButtonState();
		}
	}

	/**
	 * Load a layer set by its name (authoritative switch operation)
	 *
	 * @param {string} setName The name of the set to load
	 * @param {Object} [options] Switch options
	 * @return {Promise<Object>}
	 */
	async loadLayerSetByName( setName, options ) {
		if ( this.layerSetManager && typeof this.layerSetManager.loadLayerSetByName === 'function' ) {
			return this.layerSetManager.loadLayerSetByName( setName, options );
		}
		if ( this.revisionManager && typeof this.revisionManager.loadLayerSetByName === 'function' ) {
			return this.revisionManager.loadLayerSetByName( setName, options );
		}
		return {
			status: 'failed',
			success: false,
			failed: true,
			reason: 'no_manager',
			setName: setName || ''
		};
	}

	/**
	 * Switch layer set (alias for loadLayerSetByName)
	 *
	 * @param {string} setName The name of the set to load
	 * @param {Object} [options] Switch options
	 * @return {Promise<Object>}
	 */
	async switchLayerSet( setName, options ) {
		return this.loadLayerSetByName( setName, options );
	}

	/**
	 * Create a new named layer set
	 *
	 * @param {string} setName The name for the new set
	 * @return {Promise<boolean>}
	 */
	async createNewLayerSet( setName ) {
		if ( this.revisionManager ) {
			return this.revisionManager.createNewLayerSet( setName );
		}
		return false;
	}

	/**
	 * Load a specific revision by ID
	 *
	 * @param {number} revisionId The revision ID to load
	 */
	loadRevisionById( revisionId ) {
		if ( this.revisionManager ) {
			this.revisionManager.loadRevisionById( revisionId );
		}
	}

	/**
	 * Show the keyboard shortcuts help dialog
	 */
	showKeyboardShortcutsDialog() {
		if ( this.dialogManager ) {
			this.dialogManager.showKeyboardShortcutsDialog();
		}
	}

	/**
	 * Show the built-in help dialog
	 */
	showHelpDialog() {
		const HelpDialog = window.Layers && window.Layers.UI && window.Layers.UI.HelpDialog;
		if ( HelpDialog ) {
			if ( !this.helpDialog ) {
				this.helpDialog = new HelpDialog();
			}
			this.helpDialog.show();
		} else if ( this.dialogManager ) {
			// Fallback to shortcuts dialog if HelpDialog not loaded
			this.debugLog( '[Layers] HelpDialog not found, falling back to shortcuts dialog' );
			this.dialogManager.showKeyboardShortcutsDialog();
		} else {
			this.debugLog( '[Layers] Neither HelpDialog nor dialogManager available' );
		}
	}

	/**
	 * Check if there are unsaved changes anywhere in the document.
	 *
	 * Document-level, not page-level: pages the reader edited and then turned
	 * away from are still unsaved, and the guards that call this - leaving the
	 * editor, closing the tab - are asking about the whole document.
	 *
	 * `isDirty` is the single source of truth for the page on screen. This used
	 * to read a separate `hasUnsavedChanges` key that StateManager never declared
	 * and markDirty() never wrote, so every guard built on it was inert.
	 *
	 * @return {boolean}
	 */
	hasUnsavedChanges () {
		if ( this.stateManager && this.stateManager.get( 'isDirty' ) ) {
			return true;
		}
		return !!( this.pageBuffer && !this.pageBuffer.isEmpty() );
	}

	/**
	 * Pages carrying unsaved work, in reading order, including this one.
	 *
	 * @return {number[]}
	 */
	unsavedPages () {
		if ( this.apiManager && this.apiManager.pageOwnedCreation && !this.apiManager.pageOwnedCreation.transferred ) {
			return this.apiManager.pageOwnedCreation.unsavedPages();
		}
		const pages = this.pageBuffer ? this.pageBuffer.dirtyPages() : [];
		if ( this.stateManager && this.stateManager.get( 'isDirty' ) &&
			pages.indexOf( this.page ) === -1
		) {
			pages.push( this.page );
		}
		return pages.sort( ( a, b ) => a - b );
	}

	/**
	 * @param {string} message Text to show
	 * @param {string} [type] mw.notify type
	 * @param {string} [classes] Notification classes
	 * @private
	 */
	notifyUser ( message, type, classes ) {
		try {
			if ( typeof mw !== 'undefined' && mw.notify ) {
				mw.notify( message, { type: type || 'info', ...( classes && { classes } ) } );
			}
		} catch ( e ) {
			this.debugLog( '[LayersEditor] notify failed:', e );
		}
	}

	/**
	 * Update the save button state
	 */
	updateSaveButtonState () {
		try {
			// Toolbar exposes this as `saveButton`; the old `saveBtnEl` name matched
			// nothing, so the indicator never appeared.
			const btn = this.toolbar && ( this.toolbar.saveButton || this.toolbar.saveBtnEl );
			if ( btn && btn.classList ) {
				btn.classList.toggle( 'has-changes', this.hasUnsavedChanges() );
			}
		} catch ( error ) {
			this.errorLog( 'Error updating save button state:', error );
		}
	}

	/**
	 * Get a localized message
	 * @param {string} key Message key
	 * @param {string} fallback Fallback text
	 * @return {string} Localized message
	 */
	getMessage ( key, fallback = '' ) {
		if ( window.layersMessages && typeof window.layersMessages.get === 'function' ) {
			return window.layersMessages.get( key, fallback );
		}
		return fallback;
	}

	/**
	 * Set the current tool
	 * @param {string} tool Tool name
	 * @param {Object} options Options
	 */
	setCurrentTool ( tool, options ) {
		const opts = options || {};
		this.stateManager.set( 'currentTool', tool );
		if ( this.canvasManager ) {
			this.canvasManager.setTool( tool );
		}
		if ( this.toolbar && !opts.skipToolbarSync ) {
			this.toolbar.setActiveTool( tool );
		}
	}

	/**
	 * Save state for undo/redo
	 * @param {string} action Action description
	 */
	saveState ( action ) {
		if ( this.historyManager ) {
			this.historyManager.saveState( action );
		}
	}

	/**
	 * Select a layer by ID
	 * @param {string} layerId Layer ID to select
	 */
	selectLayer ( layerId ) {
		try {
			// Delegate to CanvasManager which manages selection via StateManager
			if ( this.canvasManager ) {
				this.canvasManager.selectLayer( layerId );
			} else if ( this.stateManager ) {
				// Fallback: set directly in StateManager using plural form
				this.stateManager.set( 'selectedLayerIds', layerId ? [ layerId ] : [] );
			}
			if ( this.layerPanel ) {
				this.layerPanel.selectLayer( layerId );
			}
			this.updateUIState();
		} catch ( error ) {
			if ( this.debug ) {
				this.errorLog( 'Error in selectLayer:', error );
			}
		}
	}

	/**
	 * Delete the selected layer
	 */
	deleteSelected () {
		this.layerPanel?.folderController?.deleteSelection( this.getSelectedLayerIds() );
	}

	/**
	 * Check if a layer is effectively locked (directly or via parent folder)
	 *
	 * @param {Object} layer - Layer to check
	 * @return {boolean} True if layer is locked or in a locked folder
	 */
	isLayerEffectivelyLocked ( layer ) {
		if ( !layer ) {
			return false;
		}

		// Check if layer is directly locked
		if ( layer.locked === true ) {
			return true;
		}

		// Check if any parent folder is locked
		let parentId = layer.parentGroup;
		const layers = this.layers || [];
		const visited = new Set();

		while ( parentId && !visited.has( parentId ) ) {
			visited.add( parentId );
			const parent = layers.find( l => l.id === parentId );
			if ( !parent ) {
				break;
			}
			if ( parent.locked === true ) {
				return true;
			}
			parentId = parent.parentGroup;
		}

		return false;
	}

	/**
	 * Duplicate the selected layer(s).
	 * Delegates to SelectionManager if available.
	 */
	duplicateSelected () {
		// Prefer SelectionManager's implementation to avoid duplication
		if ( this.canvasManager && this.canvasManager.selectionManager &&
			typeof this.canvasManager.selectionManager.duplicateSelected === 'function' ) {
			this.canvasManager.selectionManager.duplicateSelected();
			return;
		}

		// Fallback for cases where canvasManager isn't ready
		const selectedIds = this.getSelectedLayerIds();
		if ( selectedIds.length > 0 ) {
			const newIds = [];
			for ( const layerId of selectedIds ) {
				const layer = this.getLayerById( layerId );
				if ( layer ) {
					const duplicate = JSON.parse( JSON.stringify( layer ) );
					const offset = 20;
					duplicate.x = ( duplicate.x || 0 ) + offset;
					duplicate.y = ( duplicate.y || 0 ) + offset;
					// Line/arrow endpoints
					if ( duplicate.x1 !== undefined ) {
						duplicate.x1 += offset;
					}
					if ( duplicate.y1 !== undefined ) {
						duplicate.y1 += offset;
					}
					if ( duplicate.x2 !== undefined ) {
						duplicate.x2 += offset;
					}
					if ( duplicate.y2 !== undefined ) {
						duplicate.y2 += offset;
					}
					// Curved arrow control points
					if ( duplicate.controlX !== undefined ) {
						duplicate.controlX += offset;
					}
					if ( duplicate.controlY !== undefined ) {
						duplicate.controlY += offset;
					}
					// Marker/callout arrow tip (world coordinates)
					if ( duplicate.arrowX !== undefined ) {
						duplicate.arrowX += offset;
					}
					if ( duplicate.arrowY !== undefined ) {
						duplicate.arrowY += offset;
					}
					// Polygon/path points
					if ( Array.isArray( duplicate.points ) ) {
						duplicate.points = duplicate.points.map( ( p ) => ( {
							x: p.x + offset, y: p.y + offset
						} ) );
					}
					// Angle dimension anchors
					if ( duplicate.ax !== undefined ) {
						duplicate.ax += offset;
						duplicate.ay += offset;
					}
					if ( duplicate.cx !== undefined ) {
						duplicate.cx += offset;
						duplicate.cy += offset;
					}
					if ( duplicate.bx !== undefined ) {
						duplicate.bx += offset;
						duplicate.by += offset;
					}
					delete duplicate.id;
					this.addLayer( duplicate );
					if ( duplicate.id ) {
						newIds.push( duplicate.id );
					}
				}
			}
			if ( newIds.length > 0 && this.canvasManager &&
				typeof this.canvasManager.setSelectedLayerIds === 'function' ) {
				this.canvasManager.setSelectedLayerIds( newIds );
			}
		}
	}

	/**
	 * Update UI state (toolbar buttons, etc.)
	 */
	updateUIState () {
		try {
			if ( this.toolbar ) {
				const canUndo = this.historyManager ? this.historyManager.canUndo() : false;
				const canRedo = this.historyManager ? this.historyManager.canRedo() : false;
				const selectedIds = this.getSelectedLayerIds();
				const hasSelection = selectedIds.length > 0;
				this.toolbar.updateUndoRedoState( canUndo, canRedo );
				this.toolbar.updateDeleteState( hasSelection );
				// Update alignment buttons based on selection count
				if ( typeof this.toolbar.updateAlignmentButtons === 'function' ) {
					this.toolbar.updateAlignmentButtons( selectedIds.length );
				}
			}
		} catch ( error ) {
			if ( this.debug ) {
				this.errorLog( 'Error in updateUIState:', error );
			}
		}
	}

	/**
	 * Apply a mutator function to all selected layers
	 * @param {Function} mutator Function to apply to each layer
	 */
	applyToSelection ( mutator ) {
		if ( typeof mutator !== 'function' ) {
			return;
		}
		const ids = this.getSelectedLayerIds();
		if ( !ids.length ) {
			return;
		}
		// Shallow-clone selected layers to avoid mutating state in-place
		const layers = ( this.stateManager.get( 'layers' ) || [] ).map(
			( l ) => ids.includes( l.id ) ? { ...l } : l
		);
		for ( let i = 0; i < ids.length; i++ ) {
			const layer = layers.find( ( l ) => l.id === ids[ i ] );
			if ( layer ) {
				mutator( layer );
			}
		}
		this.stateManager.set( 'layers', layers );
		if ( this.canvasManager ) {
			this.canvasManager.renderLayers( layers );
		}
		this.markDirty();
		this.saveState( 'Update selection' );
	}

	/**
	 * Get selected layer IDs
	 * @return {string[]} Array of selected layer IDs
	 */
	getSelectedLayerIds () {
		// Delegate to CanvasManager if available (preferred path)
		if ( this.canvasManager && typeof this.canvasManager.getSelectedLayerIds === 'function' ) {
			// Return a copy to prevent accidental mutation
			return this.canvasManager.getSelectedLayerIds().slice();
		}
		// Fallback to StateManager directly (uses plural key 'selectedLayerIds')
		if ( this.stateManager ) {
			const ids = this.stateManager.get( 'selectedLayerIds' );
			return ids ? ids.slice() : [];
		}
		return [];
	}

	/**
	 * Navigate back to file page
	 */
	navigateBackToFile () {
		this.navigateBackToFileWithName( this.filename );
	}

	/**
	 * Turn the page without publishing. Unsaved work stays in the editor.
	 * @param {number} targetPage 1-based page number to navigate to
	 * @return {Promise<boolean>} Resolves true when navigation was started
	 */
	navigateToPage ( targetPage ) {
		if ( this.apiManager?.pageOwnedRecoveryActions?.pdfBusy ) { return Promise.resolve( false ); }
		const pageCount = this.pageCount || 1;
		const page = Math.max( 1, Math.min( parseInt( targetPage, 10 ) || 1, pageCount ) );
		if ( page === this.page && !this.pendingPdfPage ) {
			return Promise.resolve( false );
		}
		if ( this.canvasManager?.freeformTool && !this.canvasManager.freeformTool.prepareSave() ) {
			return Promise.resolve( false );
		}
		return this.performPageNavigation( page );
	}

	/** Drop both the in-memory page and its crash-recovery draft. */
	discardPageChanges () {
		if ( this.draftManager ) {
			const currentSetName = this.stateManager ?
				this.stateManager.get( 'currentSetName' ) :
				'';
			this.draftManager.clearOwnedDraft( {
				filename: this.filename,
				setName: currentSetName,
				page: this.page
			} );
		}
		if ( this.pageBuffer ) {
			this.pageBuffer.forget( this.page );
		}
		if ( this.stateManager ) {
			this.stateManager.set( 'isDirty', false );
		}
	}

	/**
	 * Buffer the page for navigation and write a draft for crash recovery.
	 * @private
	 */
	stashCurrentPage () {
		if ( !this.pageBuffer || !this.stateManager?.get( 'isDirty' ) ) {
			return;
		}
		if ( this.draftManager && typeof this.draftManager.saveDraft === 'function' ) {
			// Still on the old page, so this writes under the old page's key.
			try {
				this.draftManager.saveDraft();
			} catch ( e ) {
				this.debugLog( '[LayersEditor] Could not draft page before leaving it:', e );
			}
		}

		this.pageBuffer.stash( this.page, {
			page: this.page,
			layers: this.stateManager.get( 'layers' ) || [],
			setName: this.stateManager.get( 'currentSetName' ) || '',
			currentLayerSetId: this.stateManager.get( 'currentLayerSetId' ),
			namedSets: this.stateManager.get( 'namedSets' ),
			allLayerSets: this.stateManager.get( 'allLayerSets' ),
			setRevisions: this.stateManager.get( 'setRevisions' ),
			backgroundVisible: this.stateManager.get( 'backgroundVisible' ),
			backgroundOpacity: this.stateManager.get( 'backgroundOpacity' ),
			imageUrl: this.imageUrl,
			baseWidth: this.stateManager.get( 'baseWidth' ),
			baseHeight: this.stateManager.get( 'baseHeight' )
		} );
	}

	restoreBufferedPage ( entry, stage ) {
		if ( !entry ) {
			return;
		}
		this.applyPageData( entry, entry, stage );
		if ( this.stateManager ) {
			// It was dirty when it was set aside, and nothing has saved it since.
			this.stateManager.set( 'isDirty', true );
		}
		this.refreshPageControls();
	}

	/**
	 * Report a failed page turn without losing the current page.
	 */
	notifyPdfPageNavigationFailure ( page, code ) {
		const limited = code === 'ratelimited';
		const fallback = 'Could not open page $1. You are still on page $2, and your unsaved work is safe.';
		const message = limited ? this.getMessage( 'layers-pdf-page-turn-rate-limited',
			fallback + ' The PDF editing limit has been reached. Wait a moment, then try again.' ) :
			this.getMessage( 'layers-page-load-failed', fallback );
		const text = message.replace( '$1', String( page ) ).replace( '$2', String( this.page ) );
		if ( limited ) {
			// The editor focus boundary makes MediaWiki's notification area inert.
			window.layersAnnouncer?.announceError( text );
			this.notifyUser( text, 'error', 'layers-pdf-turn-error' );
		} else {
			this.notifyUser( text, 'error' );
		}
	}

	getOtherPageMarkerValue () {
		const api = this.apiManager, navigator = pdfNavigator( api );
		if ( navigator ) {
			const model = navigator === api.pageOwnedCreation ? navigator.host : api.pageOwnedBridge.session;
			return model.getOtherPageMarkerValue();
		}
		return this.pageBuffer && this.stateManager && /\.pdf$/i.test( this.filename ) ?
			this.pageBuffer.getOtherPageMarkerValue( this.page, this.stateManager.get( 'currentSetName' ) ) : 1;
	}

	async performPageNavigation ( page ) {
		const generation = ( this.pageNavigationGeneration || 0 ) + 1;
		this.pageNavigationGeneration = generation;
		const api = this.apiManager, navigator = pdfNavigator( api );
		if ( navigator ) {
			return navigator.turn( page );
		}
		if ( !api || typeof api.loadLayers !== 'function' ) {
			return this.reloadAtPage( page );
		}
		const isCurrent = () => !this.isDestroyed && this.pageNavigationGeneration === generation;
		const previousPage = this.page, buffered = this.pageBuffer?.get( page );
		const pdf = this.pageBuffer && /\.pdf$/i.test( this.filename ) && this.stateManager;
		const stagePdf = pdf && this.canvasManager?.stageExactBackground && api.requestLayersInfo;
		let data, stage;
		try {
			if ( stagePdf ) {
				this.pendingPdfStage?.dispose();
				this.pendingPdfStage = null;
				if ( page === previousPage ) {
					return false;
				}
				// Keep the active page, drafts and history intact until both reads succeed.
				this.pendingPdfPage = page;
				api.setPageLoading( true );
				this.refreshPageControls();
				try {
					data = buffered ? null : await api.requestLayersInfo( page );
					if ( !isCurrent() ) {
						return false;
					}
					const info = buffered || data?.layersinfo;
					if ( !info?.imageUrl || ( info.page && Number( info.page ) !== page ) ) {
						throw new Error( 'layers-page-load-failed' );
					}
					stage = this.canvasManager.stageExactBackground( info.imageUrl );
					this.pendingPdfStage = stage;
					await stage.promise;
					if ( !isCurrent() ) {
						stage.dispose();
						return false;
					}
					this.canvasManager.preflightStagedBackground( stage );
				} catch ( error ) {
					stage?.dispose();
					if ( isCurrent() ) {
						this.notifyPdfPageNavigationFailure( page );
					}
					return false;
				}
			}
			if ( pdf ) {
				this.pageBuffer.rememberMarkers( this.page, this.stateManager.get( 'currentSetName' ), this.layers );
			}
			this.stashCurrentPage();
			this.page = page;
			this.syncPageInUrl( page );
			this.resetPerPageState();
			if ( buffered ) {
				// A held page becomes the editable copy. Never include it twice in Save.
				this.pageBuffer.forget( page );
				this.restoreBufferedPage( buffered, stage );
			} else if ( stage ) {
				this.applyPageData( api.acceptLayersInfo( data ), null, stage );
			} else {
				try {
					data = await api.loadLayers();
					if ( isCurrent() ) {
						this.applyPageData( data );
					}
				} catch ( error ) {
					if ( isCurrent() ) {
						this.recoverFromFailedNavigation( previousPage, page );
					}
					return false;
				}
			}
		} finally {
			if ( stagePdf && isCurrent() ) {
				this.pendingPdfPage = this.pendingPdfStage = null;
				api.setPageLoading( false );
				this.refreshPageControls();
			}
		}
		return isCurrent();
	}

	/**
	 * Reload only when the in-memory buffer has no edits to lose.
	 *
	 * @param {number} previousPage Page the reader was on
	 * @param {number} attemptedPage Page that failed to load
	 * @private
	 */
	recoverFromFailedNavigation ( previousPage, attemptedPage ) {
		this.page = previousPage;

		if ( !this.pageBuffer || this.pageBuffer.isEmpty() ) {
			this.reloadAtPage( attemptedPage );
			return;
		}

		this.syncPageInUrl( previousPage );

		const held = this.pageBuffer.get( previousPage );
		if ( held ) {
			this.pageBuffer.forget( previousPage );
			this.restoreBufferedPage( held );
		} else if ( this.apiManager ) {
			const generation = this.pageNavigationGeneration;
			this.apiManager.loadLayers()
				.then( ( data ) => {
					if ( !this.isDestroyed && this.pageNavigationGeneration === generation ) {
						this.applyPageData( data );
					}
				} )
				.catch( () => {} );
		}

		this.notifyUser(
			this.getMessage(
				'layers-page-load-failed',
				'Could not open page $1. You are still on page $2, and your unsaved work is safe.'
			).replace( '$1', String( attemptedPage ) ).replace( '$2', String( previousPage ) ),
			'error'
		);
		this.refreshPageControls();
	}

	/**
	 * Apply a freshly loaded page's layer set and background raster.
	 *
	 * @param {Object} data Result of APIManager.loadLayers()
	 * @param {Object} [buffered] Buffered page state, when restoring from memory
	 * @param {Object} [stage] Decoded PDF page ready to install
	 * @private
	 */
	applyPageData ( data, buffered, stage ) {
		if ( data && data.pageCount ) {
			this.pageCount = data.pageCount;
		}

		if ( data && data.imageUrl ) {
			this.imageUrl = data.imageUrl;
			this.config.imageUrl = data.imageUrl;
			if ( stage ) {
				this.canvasManager.commitStagedBackground( stage );
			} else if ( this.canvasManager?.setBackgroundImageUrl ) {
				this.canvasManager.setBackgroundImageUrl( data.imageUrl );
			}
		}

		if ( data && data.baseWidth && data.baseHeight &&
			this.canvasManager && this.canvasManager.setBaseDimensions
		) {
			this.canvasManager.setBaseDimensions( data.baseWidth, data.baseHeight );
		}

		if ( buffered && this.stateManager ) {
			this.stateManager.set( 'currentSetName', buffered.setName || '' );
			this.stateManager.set( 'currentLayerSetId', buffered.currentLayerSetId || null );
			this.stateManager.set( 'namedSets', buffered.namedSets || [] );
			this.stateManager.set( 'allLayerSets', buffered.allLayerSets || [] );
			this.stateManager.set( 'setRevisions', buffered.setRevisions || [] );
			this.stateManager.set( 'backgroundVisible', buffered.backgroundVisible !== false && buffered.backgroundVisible !== 0 );
			this.stateManager.set( 'backgroundOpacity', buffered.backgroundOpacity ?? 1 );
			this.stateManager.set( 'layers', buffered.layers || [] );
			this.stateManager.set( 'baseWidth', buffered.baseWidth );
			this.stateManager.set( 'baseHeight', buffered.baseHeight );
			this.stateManager.set( 'isLoading', false );
			if ( typeof this.buildSetSelector === 'function' ) {
				this.buildSetSelector();
			}
			if ( typeof this.buildRevisionSelector === 'function' ) {
				this.buildRevisionSelector();
			}
		}

		const layers = this.stateManager ? ( this.stateManager.get( 'layers' ) || [] ) : [];
		if ( this.canvasManager ) {
			this.canvasManager.renderLayers( layers );
		}

		// A page restored from the buffer already carries the newest work; the
		// draft it was written from would only offer the reader the same thing.
		if ( !buffered && this.draftManager &&
			typeof this.draftManager.checkAndRecoverDraft === 'function'
		) {
			this.draftManager.checkAndRecoverDraft().catch( () => {} );
		}

		// The new page starts a fresh undo timeline. Its predecessor's history
		// describes layers that are no longer on the canvas.
		if ( this.historyManager &&
			typeof this.historyManager.saveInitialState === 'function'
		) {
			this.historyManager.saveInitialState();
		}

		this.refreshPageControls();
	}

	/**
	 * Clear editing state that belongs to the page being left.
	 *
	 * @private
	 */
	resetPerPageState () {
		if ( this.selectionManager && typeof this.selectionManager.clearSelection === 'function' ) {
			this.selectionManager.clearSelection();
		}
		if ( this.stateManager ) {
			this.stateManager.set( 'selectedLayerIds', [] );
			this.stateManager.set( 'layers', [] );
			this.stateManager.set( 'isDirty', false );
		}
		if ( this.historyManager && typeof this.historyManager.clearHistory === 'function' ) {
			this.historyManager.clearHistory();
		}
	}

	/**
	 * Re-render the toolbar's page indicator and paging buttons.
	 *
	 * @private
	 */
	refreshPageControls () {
		if ( this.toolbar && typeof this.toolbar.updatePageNavState === 'function' ) {
			this.toolbar.updatePageNavState();
		}
	}

	/**
	 * Replace the current address so Back leaves the editor in one step.
	 * @private
	 */
	syncPageInUrl ( page ) {
		try {
			const url = pageUrl( this, page );
			if ( window.history && typeof window.history.replaceState === 'function' ) {
				window.history.replaceState( null, '', url.toString() );
			}
		} catch ( e ) {
			// A URL the browser will not parse is not worth failing navigation for.
		}
	}

	/**
	 * Fall back to reloading the editor if in-place navigation fails.
	 * @private
	 */
	reloadAtPage ( page ) {
		try {
			window.location.href = pageUrl( this, page ).toString();
		} catch ( e ) {
			// Fallback: simple query rewrite
			window.location.href = window.location.pathname + '?action=editlayers&page=' + page;
		}
	}

	/**
	 * Remember a newer actual native Save after its durable result is confirmed.
	 * Reconciliation alone must never call this method. Later uncommitted edits
	 * do not invalidate an earlier acknowledged publication.
	 * @param {number} baseRevisionId The exact base of the actual Save
	 * @param {Object} result Confirmed publication and local draft status
	 */
	noteConfirmedPageOwnedPublication ( baseRevisionId, result ) {
		if ( this.config?.pageOwned && !this.isDestroyed && Number.isInteger( baseRevisionId ) && baseRevisionId > 0 &&
			Number.isInteger( result?.revisionId ) && result.revisionId > baseRevisionId && result.revisionId <= 2147483647 &&
			result.phase === 'ready' && result.editorStateValid === true && result.draftPersisted === true ) {
			confirmedPageOwnedPublications.add( this );
		}
	}

	/**
	 * Navigate back to file page with specific filename
	 * @param {string} filename The filename to navigate to
	 * @private
	 */
	navigateBackToFileWithName ( filename ) {
		try {
			// Check if we're in modal mode - use postMessage to close
			const isModalMode = mw && mw.config && mw.config.get( 'wgLayersIsModalMode' );
			if ( isModalMode && window.parent !== window ) {
				const hasSaved = !this.hasUnsavedChanges();
				window.parent.postMessage( {
					type: 'layers-editor-close',
					saved: hasSaved,
					filename: filename
				}, window.location.origin );
				return;
			}

			// Check for returnto URL (editor-return mode)
			const returnToUrl = mw && mw.config && mw.config.get( 'wgLayersReturnToUrl' );
			if ( returnToUrl ) {
				const postSaveReturn = !isModalMode && this._closeCompleted && confirmedPageOwnedPublications.has( this ) &&
					mw.config.get( 'wgLayersPostSaveReturnToUrl' );
				window.location.href = postSaveReturn || returnToUrl;
				return;
			}

			// For slides, navigate back to the referring page or Special:Slides
			// Slides don't have a File: page, so we use history.back() by default
			const isSlide = this.stateManager && this.stateManager.get( 'isSlide' );
			if ( isSlide ) {
				// IMPORTANT: In modal mode, the postMessage above already handled closing.
				// This code only runs in non-modal mode (direct URL navigation).
				
				// Use history.back() to return to the page that opened the editor
				// This handles: embedded slides, Special:Slides, and any other context
				if ( window.history && window.history.length > 1 ) {
					window.history.back();
					return;
				}
				// Fallback: go to Special:Slides if no history
				if ( mw && mw.util && typeof mw.util.getUrl === 'function' ) {
					window.location.href = mw.util.getUrl( 'Special:Slides' );
					return;
				}
				window.location.reload();
				return;
			}

			// Default: navigate to File: page with layers=on to trigger layer viewer
			if ( filename && mw && mw.util && typeof mw.util.getUrl === 'function' ) {
				// Include layers=on so initializeFilePageFallback() fetches and displays layers
				const url = mw.util.getUrl( 'File:' + filename, { layers: 'on' } );
				window.location.href = url;
				return;
			}
			if ( window.history && window.history.length > 1 ) {
				window.history.back();
			} else {
				window.location.reload();
			}
		} catch ( e ) {
			window.location.reload();
		}
	}

	/**
	 * Save every page that has unsaved work, not only the one on screen.
	 *
	 * Buffered pages are written sequentially before the current page. A failed
	 * write retains that page's work; the current page uses its normal Save path.
	 */
	save () {
		if ( this.apiManager?.pageOwnedRecoveryActions?.pdfSaveBlocked ) { return Promise.resolve( false ); }
		// Toolbar, keyboard and Close share one publication through final backup cleanup.
		if ( this._savePromise ) { return this._savePromise; }
		const buffered = this.pageBuffer ? this.pageBuffer.dirtyPages() : [];
		const saving = !buffered.length ? this.saveCurrentPage() : this.saveBufferedPages( buffered ).then( ( bufferedSaved ) =>
			this.saveCurrentPage().then( ( currentSaved ) => bufferedSaved && currentSaved )
		);
		const pending = Promise.resolve( saving ).finally( () => {
			if ( this._savePromise === pending ) { this._savePromise = null; }
		} );
		this._savePromise = pending;
		return pending;
	}

	/**
	 * Write the pages held in the buffer, keeping any that fail.
	 *
	 * @param {number[]} pages Page numbers to write, in reading order
	 * @return {Promise} Resolves once every page has been attempted
	 * @private
	 */
	saveBufferedPages ( pages ) {
		const failed = [];

		const writeNext = ( index ) => {
			if ( index >= pages.length ) {
				return Promise.resolve();
			}
			const page = pages[ index ];
			const entry = this.pageBuffer.get( page );
			if ( !entry ) {
				return writeNext( index + 1 );
			}
			const draftTarget = { filename: this.filename, setName: entry.setName, page: page };
			const expectedDraft = this.draftManager?.captureOwnedDraft( draftTarget );
			return this.apiManager.savePageLayers( entry )
				.then( () => {
					// Navigation may have stashed newer work under the same page
					// while the saved snapshot was in flight. Release only that snapshot.
					if ( this.pageBuffer.get( page ) === entry ) {
						this.pageBuffer.forget( page );
					} else if ( this.pageBuffer.get( page ) ) {
						failed.push( page );
						return;
					}
					if ( expectedDraft && this.draftManager ) {
						this.draftManager.clearOwnedDraft( draftTarget, expectedDraft );
					}
				} )
				.catch( ( error ) => {
					// Left in the buffer deliberately: the work still exists
					// nowhere else, so dropping it would be the worse failure.
					this.errorLog( 'Could not save page ' + page + ':', error );
					failed.push( page );
				} )
				.then( () => writeNext( index + 1 ) );
		};

		return writeNext( 0 ).then( () => {
			const saved = pages.length - failed.length;
			if ( failed.length ) {
				this.notifyUser(
					this.getMessage(
						'layers-save-pages-failed',
						'Could not save page(s) $1. Their changes are still open in this editor.'
					).replace( '$1', failed.join( ', ' ) ),
					'error'
				);
			} else if ( saved > 0 ) {
				this.notifyUser(
					this.getMessage( 'layers-save-pages-success', 'Saved $1 other page(s).' )
						.replace( '$1', String( saved ) ),
					'success'
				);
			}
			this.refreshPageControls();
			return failed.length === 0;
		} );
	}

	/**
	 * Save the page currently on the canvas.
	 *
	 * @private
	 */
	saveCurrentPage () {
		if ( this.apiManager?.pageOwnedRecoveryActions?.pdfSaveBlocked ) { return Promise.resolve( false ); }
		try {
			if ( this.canvasManager?.freeformTool && !this.canvasManager.freeformTool.prepareSave() ) {
				return Promise.resolve( false );
			}
			return LayersEditor.prototype._saveCurrentPage.call( this );
		} catch ( error ) {
			return Promise.resolve( LayersEditor.prototype._handleSaveError.call( this, error, true ) );
		}
	}

	/** @private */
	_saveCurrentPage () {
		const gradientPanel = this.layerPanel;
		const gradientOwner = this.config;
		if ( this.layerPanel && typeof this.layerPanel.settleGradientControls === 'function' ) {
			this.layerPanel.settleGradientControls( true );
		}
		// Debug logging (controlled by extension config)
		const debug = typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersDebug' );
		let inlineChanged = false;

		// If inline text editing is active, finish it first to capture the current content
		// Otherwise the layer would be saved with empty text (editing state)
		if ( this.canvasManager &&
			this.canvasManager.inlineTextEditor &&
			this.canvasManager.inlineTextEditor.isActive() ) {
			if ( debug && mw.log ) {
				mw.log( '[LayersEditor] Finishing inline editing before save' );
			}
			inlineChanged = this.canvasManager.inlineTextEditor.finishEditing( true );
		}

		// Settle property edits before publication checks the live Undo checkpoint.
		if ( this._updateLayerSaveTimer ) {
			clearTimeout( this._updateLayerSaveTimer );
			this._updateLayerSaveTimer = null;
			this._pendingLayerHistory = null;
			if ( !inlineChanged ) {
				this.saveState( 'Update layer' );
			}
		}

		const layers = this.stateManager.get( 'layers' ) || [];

		// Debug: log textbox layers to verify text was captured
		if ( debug && mw.log ) {
			const textboxLayers = layers.filter( l => l.type === 'textbox' || l.type === 'callout' );
			mw.log( '[LayersEditor] Saving layers', {
				totalLayers: layers.length,
				textboxCount: textboxLayers.length,
				textboxDetails: textboxLayers.map( l => ( {
					id: l.id,
					text: l.text,
					hasRichText: !!l.richText,
					richTextLength: l.richText ? l.richText.length : 0
				} ) )
			} );
		}

		// Page history validates strictly on the server, whose refusal names the layer and property.
		const validationResult = this.config && this.config.pageOwned ? null :
			this.validationManager.validateLayers( layers );
		
		if ( validationResult && !validationResult.isValid ) {
			const validationMsg = window.layersMessages ?
				window.layersMessages.get( 'layers-save-validation-error', 'Layer validation failed' ) :
				'Layer validation failed';
			mw.notify( validationMsg + ': ' + ( validationResult.errors || [] ).join( '; ' ),
				{ type: 'error', classes: 'layers-save-error' } );
			return Promise.resolve( false );
		}

		const savingMsg = window.layersMessages ?
			window.layersMessages.get( 'layers-saving', 'Saving…' ) :
			'Saving…';
		if ( this.uiManager ) {
			this.uiManager.showSpinner( savingMsg );
		}

		// Callers use false to keep the editor open after a refused Save.
		return this.apiManager.saveLayers()
			.then( ( result ) => {
				const newerGradient = this.layerPanel === gradientPanel && this.config === gradientOwner &&
					gradientPanel && typeof gradientPanel.settleGradientControls === 'function' &&
					gradientPanel.settleGradientControls( true );
				if ( this.config.pageOwned ) {
					return !newerGradient && !result.dirty && result.editorStateValid && result.draftPersisted !== false;
				}
				this.stateManager.set( 'currentLayerSetId', result.layersetid );
				return !newerGradient;
			} )
			.catch( ( error ) => LayersEditor.prototype._handleSaveError.call( this, error ) );
	}

	/** @private */
	_handleSaveError ( error, synchronous = false ) {
		if ( this.uiManager && typeof this.uiManager.hideSpinner === 'function' ) {
			this.uiManager.hideSpinner();
		}
		if ( error && error.reported ) { return false; }
		let errorMsg = !synchronous && error && ( error.info || error.message ) ||
			( window.layersMessages ? window.layersMessages.get( 'layers-save-error', 'Failed to save layers' ) : 'Failed to save layers' );
		if ( !synchronous && error && typeof mw !== 'undefined' && mw.msg ) {
			if ( [ 'layers-content-not-renderable', 'layers-edit-filtered' ].includes( error.code ) ) {
				errorMsg = mw.msg( error.code );
			} else if ( error.code === 'layers-edit-conflict' ) {
				errorMsg = mw.msg( 'layers-edit-conflict' );
			} else if ( this.config && this.config.pageOwned &&
				( error.code === 'permissiondenied' || error.code === 'layers-owner-edit-denied' ) ) {
				errorMsg = mw.msg( 'layers-owner-edit-denied' );
			}
		}
		const draftCode = error && ( error.code || error.message );
		if ( this.config?.pageOwned && /^layers-[a-z0-9-]+$/.test( errorMsg ) && typeof mw !== 'undefined' && mw.msg ) {
			errorMsg = mw.msg( 'layers-save-error' );
		}
		if ( [ 'layers-draft-storage-failed', 'layers-draft-storage-quota' ].includes( draftCode ) ) {
			const quota = draftCode === 'layers-draft-storage-quota';
			const fallback = quota ? 'Your browser has no room for this local draft. Keep this editor open to preserve your changes. If storage becomes available, try Save again. Clearing this site’s data removes its local drafts.' :
				'Your local draft could not be saved. Keep this editor open to avoid losing changes.';
			errorMsg = window.layersMessages ? window.layersMessages.get( quota ? 'layers-page-draft-quota' : 'layers-page-draft-failed', fallback ) : fallback;
		}
		if ( typeof mw !== 'undefined' && mw.notify ) {
			mw.notify( errorMsg, { type: 'error', classes: 'layers-save-error' } );
		}
		if ( typeof mw !== 'undefined' && mw.log ) {
			mw.log.error( '[LayersEditor] saveLayers rejected:', synchronous ? 'synchronous error' : error );
		}
		return false;
	}

	/**
	 * Reload the revision selector after saving
	 */
	reloadRevisions () {
		try {
			if ( this.apiManager && this.apiManager.reloadRevisions ) {
				this.apiManager.reloadRevisions();
			}
		} catch ( error ) {
			this.errorLog( 'Error in reloadRevisions:', error );
		}
	}

	/**
	 * Normalize layer visibility on load
	 * @param {Array} layers Array of layer objects
	 * @return {Array} Normalized layers
	 */
	normalizeLayers ( layers ) {
		if ( !layers || !Array.isArray( layers ) ) {
			return layers;
		}
		return layers.map( ( layer ) => {
			if ( layer.visible === undefined ) {
				return { ...layer, visible: true };
			}
			return layer;
		} );
	}

	/**
	 * Cancel editing and return to the file page
	 *
	 * The guard is document-level. It used to read `isDirty`, which describes
	 * only the page on screen: after page turns began carrying unsaved work,
	 * that would have let someone who edited pages 2 and 5, then turned to a
	 * clean page 7, close the editor without being asked anything at all.
	 *
	 * @param {boolean} navigateBack Whether to navigate back
	 */
	cancel ( navigateBack ) {
		if ( this._closeCompleted || this._closePending ) {
			return;
		}
		if ( this._savePromise ) {
			this._closePending = true;
			this._savePromise.then( ( ok ) => {
				this._closePending = false;
				if ( ok === true && !this.isDestroyed ) { this.cancel( navigateBack ); }
			}, () => { this._closePending = false; } );
			return;
		}
		if ( this.layerPanel && typeof this.layerPanel.settleGradientControls === 'function' ) {
			this.layerPanel.settleGradientControls( true );
		}
		const savedFilename = this.filename;
		const finalize = ( discard, complete ) => {
			if ( this._closeCompleted || this._closePending ) { return; }
			const creation = this.apiManager && this.apiManager.pageOwnedCreation;
			const drafts = this.apiManager && this.apiManager.pageOwnedDrafts;
			const target = creation && !creation.transferred ? creation : drafts;
			const finish = ( ok ) => { this._closePending = false; if ( ok && !this._closeCompleted ) { complete(); } };
			const failed = ( error ) => { this._closePending = false; LayersEditor.prototype._handleSaveError.call( this, error ); };
			this._closePending = true;
			try {
				const result = target ? ( target.finalizeCloseAsync || target.finalizeClose ).call( target, discard ) : true;
				if ( result && typeof result.then === 'function' ) { result.then( finish, failed ); }
				else { finish( result ); }
			} catch ( error ) { failed( error ); }
		};

		const completeClose = () => {
			this._closeCompleted = true;
			if ( this.layerPanel && typeof this.layerPanel.settleGradientControls === 'function' ) {
				this.layerPanel.settleGradientControls( false, true );
			}
			this.uiManager.destroy();
			if ( navigateBack ) {
				this.navigateBackToFileWithName( savedFilename );
			}
		};
		const close = () => finalize( false, completeClose );

		const discardAndClose = ( discard = true ) => finalize( discard, () => {
			if ( this.stateManager ) {
				this.stateManager.set( 'isDirty', false );
			}
			if ( this.pageBuffer ) {
				const dirtyPages = this.pageBuffer.dirtyPages ? this.pageBuffer.dirtyPages() : [];
				dirtyPages.forEach( ( p ) => {
					const entry = this.pageBuffer.get( p );
					if ( this.draftManager ) {
						this.draftManager.clearOwnedDraft( {
							filename: this.filename,
							setName: entry ? entry.setName : undefined,
							page: p
						} );
					}
				} );
				this.pageBuffer.clear();
			}
			if ( this.draftManager ) {
				this.draftManager.clearOwnedDraft();
			}
			if ( this.eventManager && typeof this.eventManager.destroy === 'function' ) {
				this.eventManager.destroy();
			}
			completeClose();
		} );

		if ( !this.hasUnsavedChanges() ) {
			// A clean editor may still have a preserved, unreviewed backup.
			close();
			return;
		}

		const message = this.unsavedChangesMessage();

		// Offer Save as well as Discard: with several pages of work behind the
		// reader, "lose it or stay here" is not an adequate pair of choices.
		if ( this.dialogManager &&
			typeof this.dialogManager.showSaveDiscardDialog === 'function'
		) {
			this.dialogManager.showSaveDiscardDialog( { message: message } )
				.then( ( choice ) => {
					if ( this._closeCompleted ) {
						return;
					}
					if ( choice === 'discard' ) {
						discardAndClose();
						return;
					}
					if ( choice === 'save' ) {
						Promise.resolve( this.save() ).then( ( ok ) => {
							if ( ok === true && !this.hasUnsavedChanges() ) {
								discardAndClose( false );
							}
						} );
					}
				} );
			return;
		}

		if ( this.dialogManager &&
			typeof this.dialogManager.showCancelConfirmDialog === 'function'
		) {
			this.dialogManager.showCancelConfirmDialog( discardAndClose );
			return;
		}

		// eslint-disable-next-line no-alert
		if ( window.confirm( message ) ) {
			discardAndClose();
		}
	}

	/**
	 * Describe the unsaved work, naming the pages when there is more than one.
	 *
	 * @return {string}
	 * @private
	 */
	unsavedChangesMessage () {
		const pages = this.unsavedPages();
		if ( pages.length > 1 ) {
			return this.getMessage(
				'layers-unsaved-pages-confirm',
				'You have unsaved changes on pages $1. Save them before leaving?'
			).replace( '$1', pages.join( ', ' ) );
		}
		return this.getMessage(
			'layers-cancel-confirm',
			'You have unsaved changes. Are you sure you want to leave?'
		);
	}

	/**
	 * Handle keyboard shortcuts
	 * @param {KeyboardEvent} e Keyboard event
	 * @private
	 */
	handleKeyDown ( e ) {
		this.eventManager.handleKeyDown( e );
	}

	/**
	 * Destroy the editor and clean up resources
	 */
	destroy () {
		if ( this.isDestroyed ) {
			return;
		}
		// Creation exit preservation must run while all editor participants are still alive.
		if ( this.apiManager && typeof this.apiManager.prepareDestroy === 'function' && !this.apiManager.prepareDestroy() ) return;
		this.isDestroyed = true;

		// Clean up selection subscription
		if ( this.selectionUnsubscribe && typeof this.selectionUnsubscribe === 'function' ) {
			this.selectionUnsubscribe();
			this.selectionUnsubscribe = null;
		}

		if ( this.dirtyUnsubscribe && typeof this.dirtyUnsubscribe === 'function' ) {
			this.dirtyUnsubscribe();
			this.dirtyUnsubscribe = null;
		}

		// Clean up event listeners
		this.cleanupGlobalEventListeners();

		// Clean up modal close listener
		if ( this._modalCloseHandler ) {
			window.removeEventListener( 'message', this._modalCloseHandler );
			this._modalCloseHandler = null;
		}

		// Clean up managers
		const managers = [
			'uiManager', 'eventManager', 'apiManager', 'validationManager',
			'stateManager', 'historyManager', 'layerSetManager',
			'revisionManager', 'dialogManager', 'draftManager'
		];

		managers.forEach( ( name ) => {
			if ( this[ name ] && typeof this[ name ].destroy === 'function' ) {
				try {
					this[ name ].destroy();
				} catch ( e ) {
					mw.log.error( '[LayersEditor] Error destroying ' + name + ':', e );
				}
			}
		} );

		// Clean up canvas manager
		if ( this.canvasManager ) {
			try {
				if ( this.canvasManager.events && typeof this.canvasManager.events.destroy === 'function' ) {
					this.canvasManager.events.destroy();
				}
				if ( this.canvasManager.selectionSystem && typeof this.canvasManager.selectionSystem.destroy === 'function' ) {
					this.canvasManager.selectionSystem.destroy();
				}
				if ( typeof this.canvasManager.destroy === 'function' ) {
					this.canvasManager.destroy();
				}
			} catch ( e ) {
				mw.log.error( '[LayersEditor] Error destroying canvasManager:', e );
			}
		}

		// Clean up toolbar and layer panel
		try {
			if ( this.toolbar && typeof this.toolbar.destroy === 'function' ) {
				this.toolbar.destroy();
			}
			if ( this.layerPanel && typeof this.layerPanel.destroy === 'function' ) {
				this.layerPanel.destroy();
			}
		} catch ( e ) {
			mw.log.error( '[LayersEditor] Error destroying toolbar/layerPanel:', e );
		}

		// Clean up help dialog
		if ( this.helpDialog && typeof this.helpDialog.close === 'function' ) {
			this.helpDialog.close();
		}
		this.helpDialog = null;

		// Clean up DOM event listeners
		this.cleanupDOMEventListeners();

		// Clear pending debounce timers
		if ( this._updateLayerSaveTimer ) {
			clearTimeout( this._updateLayerSaveTimer );
			this._updateLayerSaveTimer = null;
		}
		this._pendingLayerHistory = null;

		// Clear all object references
		this.uiManager = null;
		this.eventManager = null;
		this.apiManager = null;
		this.validationManager = null;
		this.stateManager = null;
		this.historyManager = null;
		this.canvasManager = null;
		this.toolbar = null;
		this.layerPanel = null;
		this.layerSetManager = null;
		this.revisionManager = null;
		this.dialogManager = null;
		this.config = null;
		this.filename = null;
		this.containerElement = null;
		this.imageUrl = null;
		this.layers = null;
		this.clipboard = null;
	}

	/**
	 * Clean up global event listeners
	 * @private
	 */
	cleanupGlobalEventListeners () {
		if ( this.eventTracker ) {
			this.eventTracker.removeAllForElement( window );
			this.eventTracker.removeAllForElement( document );
		}
	}

	/**
	 * Clean up DOM event listeners
	 * @private
	 */
	cleanupDOMEventListeners () {
		if ( this.eventTracker ) {
			this.eventTracker.destroy();
			this.eventTracker = EventTracker ? new EventTracker() : null;
		}
	}

	/**
	 * Track event listeners for cleanup
	 * @param {Element} element DOM element
	 * @param {string} event Event name
	 * @param {Function} handler Event handler
	 * @param {Object} options Event listener options
	 */
	trackEventListener ( element, event, handler, options ) {
		if ( this.eventTracker ) {
			this.eventTracker.add( element, event, handler, options );
		} else {
			element.addEventListener( event, handler, options );
		}
	}

	/**
	 * Track window event listeners
	 * @param {string} event Event name
	 * @param {Function} handler Event handler
	 * @param {Object} options Event listener options
	 */
	trackWindowListener ( event, handler, options ) {
		if ( this.eventTracker ) {
			this.eventTracker.add( window, event, handler, options );
		} else {
			window.addEventListener( event, handler, options );
		}
	}

	/**
	 * Track document event listeners
	 *
	 * @param {string} event Event name
	 * @param {Function} handler Event handler
	 * @param {Object} options Event listener options
	 */
	trackDocumentListener( event, handler, options ) {
		if ( this.eventTracker ) {
			this.eventTracker.add( document, event, handler, options );
		} else {
			document.addEventListener( event, handler, options );
		}
	}
}

	// Export to window.Layers namespace (preferred)
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Core = window.Layers.Core || {};
		window.Layers.Core.Editor = LayersEditor;
	}

}() );
