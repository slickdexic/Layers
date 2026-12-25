/**
 * @jest-environment jsdom
 */

'use strict';

/**
 * Tests for SlideController
 *
 * SlideController handles all slide-related functionality including:
 * - Slide initialization and rendering
 * - Overlay management with edit/view buttons
 * - Empty slide state rendering
 * - Slide editing and URL building
 */

describe( 'SlideController', () => {
	let SlideController;
	let mockApi;
	let mockMw;

	beforeEach( () => {
		jest.resetModules();
		document.body.innerHTML = '';

		// Create mock API
		mockApi = {
			get: jest.fn( () => Promise.resolve( {} ) )
		};

		// Create mock mw object
		mockMw = {
			config: {
				get: jest.fn( ( key ) => {
					const config = {
						wgNamespaceNumber: 0,
						wgPageName: 'Main_Page',
						wgCanonicalNamespace: '',
						wgLayersCanEdit: true
					};
					return config[ key ];
				} )
			},
			log: jest.fn(),
			Api: jest.fn( () => mockApi ),
			message: jest.fn( ( key ) => {
				const messages = {
					'layers-slide-empty': 'Translated Empty Slide',
					'layers-slide-empty-hint': 'Translated Click to add',
					'layers-slide-edit': 'Edit',
					'layers-slide-view': 'View'
				};
				return {
					exists: jest.fn( () => !!messages[ key ] ),
					text: jest.fn( () => messages[ key ] || key )
				};
			} ),
			util: {
				getUrl: jest.fn( ( title ) => '/wiki/' + title )
			},
			hook: jest.fn( () => ( {
				fire: jest.fn()
			} ) )
		};
		mockMw.log.warn = jest.fn();

		// Setup global mw
		global.mw = mockMw;

		// Load SlideController module
		require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
		SlideController = require( '../../resources/ext.layers/viewer/SlideController.js' );
	} );

	afterEach( () => {
		delete global.mw;
		delete window.Layers;
		jest.clearAllMocks();
	} );

	describe( 'constructor', () => {
		it( 'should create instance with default options', () => {
			const controller = new SlideController();
			expect( controller.debug ).toBe( false );
		} );

		it( 'should enable debug mode when specified', () => {
			const controller = new SlideController( { debug: true } );
			expect( controller.debug ).toBe( true );
		} );
	} );

	describe( 'canUserEdit', () => {
		it( 'should return true when user has edit permission', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return true;
				}
				return null;
			} );

			const controller = new SlideController();
			expect( controller.canUserEdit() ).toBe( true );
		} );

		it( 'should return false when user lacks edit permission', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return false;
				}
				return null;
			} );

			const controller = new SlideController();
			expect( controller.canUserEdit() ).toBe( false );
		} );
	} );

	describe( 'getEmptyStateMessage', () => {
		it( 'should return i18n message when available', () => {
			const controller = new SlideController();
			const message = controller.getEmptyStateMessage();

			expect( global.mw.message ).toHaveBeenCalledWith( 'layers-slide-empty' );
			expect( message ).toBe( 'Translated Empty Slide' );
		} );

		it( 'should return fallback when mw.message unavailable', () => {
			delete global.mw.message;
			const controller = new SlideController();
			const message = controller.getEmptyStateMessage();

			expect( message ).toBe( 'Empty Slide' );
		} );
	} );

	describe( 'getEmptyStateHint', () => {
		it( 'should return i18n hint when available', () => {
			const controller = new SlideController();
			const hint = controller.getEmptyStateHint();

			expect( global.mw.message ).toHaveBeenCalledWith( 'layers-slide-empty-hint' );
			expect( hint ).toBe( 'Translated Click to add' );
		} );

		it( 'should return fallback when mw.message unavailable', () => {
			delete global.mw.message;
			const controller = new SlideController();
			const hint = controller.getEmptyStateHint();

			expect( hint ).toBe( 'Use the Edit button to add content' );
		} );
	} );

	describe( 'buildSlideEditorUrl', () => {
		it( 'should build URL with slide name', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				canvasWidth: 800,
				canvasHeight: 600,
				layerSetName: 'default'
			} );

			expect( url ).toContain( 'Special:EditSlide/TestSlide' );
		} );

		it( 'should include setname when not default', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				canvasWidth: 800,
				canvasHeight: 600,
				layerSetName: 'custom-set'
			} );

			expect( url ).toContain( 'setname=custom-set' );
		} );

		it( 'should use fallback URL when mw.util not available', () => {
			delete global.mw.util;
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				canvasWidth: 800,
				canvasHeight: 600,
				layerSetName: 'custom'
			} );

			expect( url ).toContain( '/wiki/Special:EditSlide/TestSlide' );
			expect( url ).toContain( 'setname=custom' );
		} );
	} );

	describe( 'renderEmptySlide', () => {
		it( 'should set canvas dimensions', () => {
			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const controller = new SlideController();
			controller.renderEmptySlide( container, 1024, 768 );

			expect( canvas.width ).toBe( 1024 );
			expect( canvas.height ).toBe( 768 );
		} );

		it( 'should fill with background color from data attribute', () => {
			const container = document.createElement( 'div' );
			container.setAttribute( 'data-background', '#ff0000' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				fillStyle: '',
				fillRect: jest.fn(),
				save: jest.fn(),
				restore: jest.fn(),
				font: '',
				textAlign: '',
				textBaseline: '',
				fillText: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			const controller = new SlideController();
			controller.renderEmptySlide( container, 800, 600 );

			expect( mockCtx.fillRect ).toHaveBeenCalledWith( 0, 0, 800, 600 );
		} );

		it( 'should use default white background when not specified', () => {
			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const fillStyleHistory = [];
			const mockCtx = {
				set fillStyle( val ) {
					fillStyleHistory.push( val );
				},
				get fillStyle() {
					return fillStyleHistory[ fillStyleHistory.length - 1 ] || '';
				},
				fillRect: jest.fn(),
				save: jest.fn(),
				restore: jest.fn(),
				font: '',
				textAlign: '',
				textBaseline: '',
				fillText: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			const controller = new SlideController();
			controller.renderEmptySlide( container, 800, 600 );

			// First fillStyle should be the background color (white as default)
			expect( fillStyleHistory[ 0 ] ).toBe( '#ffffff' );
		} );

		it( 'should handle missing canvas gracefully', () => {
			const container = document.createElement( 'div' );
			const controller = new SlideController();

			expect( () => {
				controller.renderEmptySlide( container, 800, 600 );
			} ).not.toThrow();
		} );
	} );

	describe( 'setupSlideOverlay', () => {
		it.each( [ true, false ] )( 'restores keyboard access after Escape (edit: %s)', canEdit => {
			const host = document.createElement( 'div' );
			host.className = 'layers-slide-container';
			document.body.appendChild( host );
			const controller = new SlideController();
			controller.canUserEdit = () => canEdit;
			const key = name => document.activeElement.dispatchEvent(
				new KeyboardEvent( 'keydown', { key: name, bubbles: true } )
			);
			for ( let i = 0; i < 2; i++ ) {
				controller.setupSlideOverlay( host, { layers: [] } );
				expect( host.tabIndex ).toBe( 0 );
				const bar = host.querySelector( '.layers-slide-overlay' );
				expect( bar.querySelectorAll( 'button' ) ).toHaveLength( canEdit ? 2 : 1 );
				bar.querySelector( 'button' ).focus();
				key( 'Escape' );
				expect( document.activeElement ).toBe( host );
				expect( bar.hidden ).toBe( true );
				key( 'Tab' );
				expect( bar.hidden ).toBe( false );
				key( 'Escape' );
				host.dispatchEvent( new MouseEvent( 'mouseenter' ) );
				expect( bar.hidden ).toBe( false );
				bar.remove();
			}
		} );

		it( 'should create overlay with edit and view buttons when user can edit', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return true;
				}
				return null;
			} );

			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			const controller = new SlideController();
			controller.setupSlideOverlay( container, { layers: [], isSlide: true } );

			const overlay = container.querySelector( '.layers-slide-overlay' );
			expect( overlay ).not.toBeNull();

			const editBtn = overlay.querySelector( '.layers-viewer-overlay-btn--edit' );
			const viewBtn = overlay.querySelector( '.layers-viewer-overlay-btn--view' );
			expect( editBtn ).not.toBeNull();
			expect( viewBtn ).not.toBeNull();
		} );

		it( 'should create overlay with only view button when user cannot edit', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return false;
				}
				return null;
			} );

			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			const controller = new SlideController();
			controller.setupSlideOverlay( container, { layers: [], isSlide: true } );

			const overlay = container.querySelector( '.layers-slide-overlay' );
			expect( overlay ).not.toBeNull();

			const editBtn = overlay.querySelector( '.layers-viewer-overlay-btn--edit' );
			const viewBtn = overlay.querySelector( '.layers-viewer-overlay-btn--view' );
			expect( editBtn ).toBeNull();
			expect( viewBtn ).not.toBeNull();
		} );

		it( 'should remove old edit button if present', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			const oldButton = document.createElement( 'button' );
			oldButton.className = 'layers-slide-edit-button';
			container.appendChild( oldButton );

			const controller = new SlideController();
			controller.setupSlideOverlay( container, { layers: [], isSlide: true } );

			expect( container.querySelector( '.layers-slide-edit-button' ) ).toBeNull();
		} );

		it( 'should not create duplicate overlay', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			const controller = new SlideController();
			controller.setupSlideOverlay( container, { layers: [], isSlide: true } );
			controller.setupSlideOverlay( container, { layers: [], isSlide: true } );

			const overlays = container.querySelectorAll( '.layers-slide-overlay' );
			expect( overlays.length ).toBe( 1 );
		} );
	} );

	describe( 'drawEmptyStateContent', () => {
		it( 'should draw content on canvas context', () => {
			const container = document.createElement( 'div' );
			const saveSpy = jest.fn();
			const restoreSpy = jest.fn();
			const fillTextSpy = jest.fn();
			const mockCtx = {
				save: saveSpy,
				restore: restoreSpy,
				fillRect: jest.fn(),
				fillText: fillTextSpy,
				fillStyle: '',
				font: '',
				textAlign: '',
				textBaseline: ''
			};

			const controller = new SlideController();
			controller.drawEmptyStateContent( mockCtx, 800, 600, container );

			// Should save and restore context
			expect( saveSpy ).toHaveBeenCalled();
			expect( restoreSpy ).toHaveBeenCalled();

			// Should draw text
			expect( fillTextSpy ).toHaveBeenCalled();
		} );

		it( 'should use placeholder from data attribute if present', () => {
			const container = document.createElement( 'div' );
			container.setAttribute( 'data-placeholder', 'Custom placeholder text' );

			const fillTextSpy = jest.fn();
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: fillTextSpy,
				fillStyle: '',
				font: '',
				textAlign: '',
				textBaseline: ''
			};

			const controller = new SlideController();
			controller.drawEmptyStateContent( mockCtx, 800, 600, container );

			const calls = fillTextSpy.mock.calls;
			const hasPlaceholder = calls.some( ( call ) => call[ 0 ] === 'Custom placeholder text' );
			expect( hasPlaceholder ).toBe( true );
		} );
	} );

	describe( 'initializeSlideViewer', () => {
		it( 'should initialize slide with layers and render them', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn(),
				drawImage: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 1024,
				baseHeight: 768,
				backgroundColor: '#ffffff'
			} );

			// Canvas dimensions should be set
			expect( canvas.width ).toBe( 1024 );
			expect( canvas.height ).toBe( 768 );
		} );

		it( 'should handle missing canvas gracefully', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';

			const controller = new SlideController();
			expect( () => {
				controller.initializeSlideViewer( container, {
					layers: [],
					baseWidth: 800,
					baseHeight: 600
				} );
			} ).not.toThrow();
		} );

		it( 'should scale canvas display when display dimensions differ', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.setAttribute( 'data-display-width', '512' );
			container.setAttribute( 'data-display-height', '384' );
			container.setAttribute( 'data-display-scale', '0.5' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 1024,
				baseHeight: 768,
				backgroundColor: '#ffffff'
			} );

			// Canvas internal dimensions should match payload
			expect( canvas.width ).toBe( 1024 );
			expect( canvas.height ).toBe( 768 );
			// Canvas display should be scaled via CSS
			expect( canvas.style.width ).toBe( '512px' );
			expect( canvas.style.height ).toBe( '384px' );
		} );

		it( 'should handle transparent background', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: 'transparent'
			} );

			// Should NOT fill background when transparent
			expect( mockCtx.fillRect ).not.toHaveBeenCalled();

			delete window.LayerRenderer;
		} );

		it( 'fills {{name}} tokens with the page values given for this slide', () => {
			const DrawingFields = require( '../../resources/ext.layers.shared/DrawingFields.js' );
			const originalGet = mw.config.get;
			DrawingFields.reset();
			mw.config.get = ( key ) => key === 'wgLayersDrawingFields' ?
				{ [ JSON.stringify( [ 'Slide:Line_overview', 'status', 'Running' ] ) ]: true } : null;
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'Line_overview' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( {
				save: jest.fn(), restore: jest.fn(), clearRect: jest.fn(), fillRect: jest.fn(),
				fillStyle: '', globalAlpha: 1, translate: jest.fn(), rotate: jest.fn(), scale: jest.fn()
			} );
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			const payload = { layers: [ { id: 't', type: 'text', text: 'Line {{status}}' } ],
				baseWidth: 800, baseHeight: 600 };
			controller.initializeSlideViewer( container, payload );
			expect( mockRenderer.drawLayer ).toHaveBeenCalledWith( expect.objectContaining( { text: 'Line Running' } ) );
			controller.reinitializeSlideViewer( container, payload );
			expect( mockRenderer.drawLayer ).toHaveBeenLastCalledWith( expect.objectContaining( { text: 'Line Running' } ) );
			expect( payload.layers[ 0 ].text ).toBe( 'Line {{status}}' );

			delete window.LayerRenderer;
			mw.config.get = originalGet;
			DrawingFields.reset();
		} );

		it( 'should handle background with partial opacity', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ff0000',
				backgroundOpacity: 0.5
			} );

			// Container should have transparent background when canvas has opacity
			expect( container.style.backgroundColor ).toBe( 'transparent' );

			delete window.LayerRenderer;
		} );

		it( 'should hide background when backgroundVisible is false', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ff0000',
				backgroundVisible: false
			} );

			// Should NOT fill background when not visible
			expect( mockCtx.fillRect ).not.toHaveBeenCalled();

			delete window.LayerRenderer;
		} );

		it( 'should hide background when backgroundVisible is 0 (API integer)', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ff0000',
				backgroundVisible: 0 // Integer from PHP API
			} );

			// Should NOT fill background when visible=0
			expect( mockCtx.fillRect ).not.toHaveBeenCalled();

			delete window.LayerRenderer;
		} );

		it( 'should render visible layers', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = {
				drawLayer: jest.fn()
			};
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [
					{ id: 'layer1', type: 'rectangle', visible: true },
					{ id: 'layer2', type: 'circle', visible: false },
					{ id: 'layer3', type: 'text', visible: 1 }
				],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			} );

			// Should render visible layers only (layer1 and layer3)
			expect( mockRenderer.drawLayer ).toHaveBeenCalledTimes( 2 );
			expect( mockRenderer.drawLayer ).toHaveBeenCalledWith( expect.objectContaining( { id: 'layer1' } ) );
			expect( mockRenderer.drawLayer ).toHaveBeenCalledWith( expect.objectContaining( { id: 'layer3' } ) );

			delete window.LayerRenderer;
		} );

		it( 'should hide loading placeholder after initialization', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			const placeholder = document.createElement( 'div' );
			placeholder.className = 'layers-slide-placeholder';
			container.appendChild( canvas );
			container.appendChild( placeholder );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.initializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			} );

			// Placeholder should be hidden
			expect( placeholder.style.display ).toBe( 'none' );

			delete window.LayerRenderer;
		} );

		it( 'should store payload on container for later access', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const payload = {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			};

			const controller = new SlideController();
			controller.initializeSlideViewer( container, payload );

			// Payload should be stored on container
			expect( container._layersPayload ).toBe( payload );

			delete window.LayerRenderer;
		} );

		it( 'should return early if context not available', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			jest.spyOn( canvas, 'getContext' ).mockReturnValue( null );

			const controller = new SlideController( { debug: true } );
			expect( () => {
				controller.initializeSlideViewer( container, {
					layers: [],
					baseWidth: 800,
					baseHeight: 600
				} );
			} ).not.toThrow();
		} );
	} );

	describe( 'reinitializeSlideViewer', () => {
		it( 'should return true on successful reinitialization', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				fillStyle: '',
				strokeStyle: '',
				lineWidth: 1,
				font: '',
				textAlign: '',
				textBaseline: '',
				globalAlpha: 1,
				translate: jest.fn(),
				rotate: jest.fn(),
				scale: jest.fn()
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = {
				drawLayer: jest.fn()
			};
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			const result = controller.reinitializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			} );

			expect( result ).toBe( true );

			// Clean up
			delete window.LayerRenderer;
		} );

		it( 'should update canvas dimensions from payload', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			const canvas = document.createElement( 'canvas' );
			canvas.width = 400;
			canvas.height = 300;
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = {
				drawLayer: jest.fn()
			};
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.reinitializeSlideViewer( container, {
				layers: [],
				baseWidth: 1024,
				baseHeight: 768,
				backgroundColor: '#ffffff'
			} );

			// Canvas dimensions should be updated from payload
			expect( canvas.width ).toBe( 1024 );
			expect( canvas.height ).toBe( 768 );

			// Clean up
			delete window.LayerRenderer;
		} );

		it( 'should return false when no canvas present', () => {
			const container = document.createElement( 'div' );
			const controller = new SlideController();
			const result = controller.reinitializeSlideViewer( container, {
				layers: [],
				baseWidth: 800,
				baseHeight: 600
			} );

			expect( result ).toBe( false );
		} );

		it( 'should handle constrained slide with wider aspect ratio', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-orig-display-width', '400' );
			container.setAttribute( 'data-orig-display-height', '300' );
			container.setAttribute( 'data-display-width', '400' );
			container.setAttribute( 'data-display-height', '300' );
			const canvas = document.createElement( 'canvas' );
			canvas.width = 800;
			canvas.height = 600;
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			// New payload with wider aspect ratio (1920x600 = 3.2:1 vs original 4:3)
			controller.reinitializeSlideViewer( container, {
				layers: [],
				baseWidth: 1920,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			} );

			// Canvas dimensions should match payload
			expect( canvas.width ).toBe( 1920 );
			expect( canvas.height ).toBe( 600 );
			// Display size should be recalculated (width constrained)
			expect( container.getAttribute( 'data-display-width' ) ).toBe( '400' );

			delete window.LayerRenderer;
		} );

		it( 'should handle constrained slide with taller aspect ratio', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-orig-display-width', '400' );
			container.setAttribute( 'data-orig-display-height', '300' );
			container.setAttribute( 'data-display-width', '400' );
			container.setAttribute( 'data-display-height', '300' );
			const canvas = document.createElement( 'canvas' );
			canvas.width = 400;
			canvas.height = 300;
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			// New payload with taller aspect ratio (600x1200 = 1:2 vs original 4:3)
			controller.reinitializeSlideViewer( container, {
				layers: [],
				baseWidth: 600,
				baseHeight: 1200,
				backgroundColor: '#ffffff'
			} );

			// Canvas dimensions should match payload
			expect( canvas.width ).toBe( 600 );
			expect( canvas.height ).toBe( 1200 );
			// Display size should be recalculated (height constrained)
			expect( container.getAttribute( 'data-display-height' ) ).toBe( '300' );

			delete window.LayerRenderer;
		} );

		it( 'should handle transparent background in reinitialize', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.reinitializeSlideViewer( container, {
				// Include a layer to prevent empty state rendering from calling fillRect
				layers: [ { id: 'layer1', type: 'rectangle', visible: true } ],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: 'none'
			} );

			// Should not fill background when transparent (fillRect not called for background)
			// Layer rendering calls drawLayer, not fillRect for background
			expect( mockCtx.fillRect ).not.toHaveBeenCalled();

			delete window.LayerRenderer;
		} );

		it( 'should handle backgroundVisible=0 in reinitialize', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-background', '#ff0000' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.reinitializeSlideViewer( container, {
				// Include a layer to prevent empty state rendering from calling fillRect
				layers: [ { id: 'layer1', type: 'rectangle', visible: true } ],
				baseWidth: 800,
				baseHeight: 600,
				backgroundVisible: 0 // Integer from PHP API
			} );

			// Should not fill background when visible is 0
			expect( mockCtx.fillRect ).not.toHaveBeenCalled();

			delete window.LayerRenderer;
		} );

		it( 'should render visible layers and skip hidden ones', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );

			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillStyle: '',
				globalAlpha: 1
			};
			jest.spyOn( canvas, 'getContext' ).mockReturnValue( mockCtx );

			// Mock LayerRenderer
			const mockRenderer = { drawLayer: jest.fn() };
			window.LayerRenderer = jest.fn( () => mockRenderer );

			const controller = new SlideController();
			controller.reinitializeSlideViewer( container, {
				layers: [
					{ id: 'visible1', type: 'rectangle', visible: true },
					{ id: 'hidden1', type: 'circle', visible: 0 },
					{ id: 'visible2', type: 'text' }
				],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#ffffff'
			} );

			// Should render visible1 and visible2 (no visible property = visible)
			expect( mockRenderer.drawLayer ).toHaveBeenCalledTimes( 2 );

			delete window.LayerRenderer;
		} );
	} );

	describe( 'handleSlideEditClick', () => {
		it( 'should call openSlideEditor with data from container', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'MySlide' );
			container.setAttribute( 'data-lock-mode', 'none' );
			container.setAttribute( 'data-canvas-width', '1024' );
			container.setAttribute( 'data-canvas-height', '768' );
			container.setAttribute( 'data-background', '#ff0000' );
			container.setAttribute( 'data-layerset', 'custom-set' );

			const controller = new SlideController();
			const openSpy = jest.spyOn( controller, 'openSlideEditor' );

			controller.handleSlideEditClick( container );

			expect( openSpy ).toHaveBeenCalledWith( {
				slideName: 'MySlide',
				lockMode: 'none',
				canvasWidth: 1024,
				canvasHeight: 768,
				backgroundColor: '#ff0000',
				layerSetName: 'custom-set'
			} );
		} );

		it( 'should use default values for missing attributes', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'MinimalSlide' );

			const controller = new SlideController();
			const openSpy = jest.spyOn( controller, 'openSlideEditor' );

			controller.handleSlideEditClick( container );

			expect( openSpy ).toHaveBeenCalledWith(
				expect.objectContaining( {
					slideName: 'MinimalSlide',
					canvasWidth: 800,
					canvasHeight: 600,
					layerSetName: ''
				} )
			);
		} );
	} );

	describe( 'refreshAllSlides', () => {
		it( 'should return result object with counts', async () => {
			const controller = new SlideController();
			const result = await controller.refreshAllSlides();

			expect( result ).toHaveProperty( 'total' );
			expect( result ).toHaveProperty( 'refreshed' );
			expect( result ).toHaveProperty( 'failed' );
			expect( result ).toHaveProperty( 'errors' );
		} );

		it( 'should find and process slide containers', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: null
				}
			} );

			const controller = new SlideController();
			const result = await controller.refreshAllSlides();

			expect( result.total ).toBe( 1 );
		} );
	} );

	describe( 'initializeSlides', () => {
		it( 'should do nothing when no slide containers exist', () => {
			document.body.innerHTML = '<div class="other-content"></div>';
			const controller = new SlideController( { debug: true } );

			controller.initializeSlides();

			expect( mockApi.get ).not.toHaveBeenCalled();
		} );

		it( 'should skip containers without data-slide-name', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			// No data-slide-name attribute
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			expect( mockApi.get ).not.toHaveBeenCalled();
		} );

		it( 'should skip already initialized containers', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.layersSlideInitialized = true;
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			expect( mockApi.get ).not.toHaveBeenCalled();
		} );

		it( 'should fetch slide data from API', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.setAttribute( 'data-canvas-width', '800' );
			container.setAttribute( 'data-canvas-height', '600' );
			container.innerHTML = '<canvas></canvas>';
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [ { id: '1', type: 'rectangle' } ]
						},
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			// Wait for async operations
			await new Promise( ( r ) => setTimeout( r, 10 ) );

			expect( mockApi.get ).toHaveBeenCalledWith( expect.objectContaining( {
				action: 'layersinfo',
				slidename: 'TestSlide'
			} ) );
		} );

		it( 'should render empty slide when API returns no data', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			// Create canvas with proper mock context
			const canvas = document.createElement( 'canvas' );
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				beginPath: jest.fn(),
				arc: jest.fn(),
				fill: jest.fn(),
				setTransform: jest.fn(),
				font: '',
				fillStyle: '',
				textAlign: '',
				textBaseline: '',
				measureText: jest.fn( () => ( { width: 100 } ) )
			};
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			expect( container.querySelector( 'canvas' ) ).not.toBeNull();
		} );

		it( 'should render empty slide when layerset has no layers', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			// Create canvas with proper mock context
			const canvas = document.createElement( 'canvas' );
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				beginPath: jest.fn(),
				arc: jest.fn(),
				fill: jest.fn(),
				setTransform: jest.fn(),
				font: '',
				fillStyle: '',
				textAlign: '',
				textBaseline: '',
				measureText: jest.fn( () => ( { width: 100 } ) )
			};
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: []
						}
					}
				}
			} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			// On failure (empty layers), layersSlideInitialized is reset to false to allow retry
			expect( container.layersSlideInitialized ).toBe( false );
		} );

		it( 'should handle API errors gracefully', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			// Create canvas with proper mock context
			const canvas = document.createElement( 'canvas' );
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				beginPath: jest.fn(),
				arc: jest.fn(),
				fill: jest.fn(),
				setTransform: jest.fn(),
				font: '',
				fillStyle: '',
				textAlign: '',
				textBaseline: '',
				measureText: jest.fn( () => ( { width: 100 } ) )
			};
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			mockApi.get.mockRejectedValue( new Error( 'API error' ) );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			// Should not throw - error handled gracefully
			// On API error, layersSlideInitialized is reset to false to allow retry
			expect( container.layersSlideInitialized ).toBe( false );
		} );

		it( 'should use default canvas dimensions when not specified', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			// No data-canvas-width or data-canvas-height

			// Create canvas with proper mock context
			const canvas = document.createElement( 'canvas' );
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				beginPath: jest.fn(),
				arc: jest.fn(),
				fill: jest.fn(),
				setTransform: jest.fn(),
				font: '',
				fillStyle: '',
				textAlign: '',
				textBaseline: '',
				measureText: jest.fn( () => ( { width: 100 } ) )
			};
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			// Default dimensions should be used (800x600)
			// On failure (null layerset), layersSlideInitialized is reset to false to allow retry
			expect( container.layersSlideInitialized ).toBe( false );
		} );

		it( 'should handle backgroundVisible integer values correctly', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.innerHTML = '<canvas></canvas>';
			document.body.appendChild( container );

			// API returns 0 (integer) for backgroundVisible
			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [ { id: '1', type: 'rectangle' } ],
							backgroundVisible: 0
						},
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			expect( container.layersSlideInitialized ).toBe( true );
		} );

		it( 'should mark successful initialization with layersSlideInitSuccess flag', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.innerHTML = '<canvas></canvas>';
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [ { id: '1', type: 'rectangle' } ]
						},
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			await new Promise( ( r ) => setTimeout( r, 10 ) );

			expect( container.layersSlideInitialized ).toBe( true );
			expect( container.layersSlideInitSuccess ).toBe( true );
		} );

		it( 'should schedule retry for failed slides', async () => {
			jest.useFakeTimers();

			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			const canvas = document.createElement( 'canvas' );
			const mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				beginPath: jest.fn(),
				arc: jest.fn(),
				fill: jest.fn(),
				setTransform: jest.fn(),
				font: '',
				fillStyle: '',
				textAlign: '',
				textBaseline: '',
				measureText: jest.fn( () => ( { width: 100 } ) )
			};
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			// First call fails
			mockApi.get.mockRejectedValueOnce( new Error( 'API error' ) );
			// Retry calls succeed
			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [ { id: '1', type: 'rectangle' } ]
						},
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			const controller = new SlideController( { debug: true } );
			controller.initializeSlides();

			// Process immediate promises
			await Promise.resolve();
			await Promise.resolve();

			// Retries should be scheduled
			expect( controller._retriesScheduled ).toBe( true );

			// Fast-forward through all retry timeouts (500ms, 1500ms, 3000ms)
			jest.advanceTimersByTime( 3100 );

			// Process retry promises
			await Promise.resolve();
			await Promise.resolve();

			jest.useRealTimers();
		} );
	} );

	describe( 'handleSlideViewClick', () => {
		it( 'should handle missing LightboxClass gracefully', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.innerHTML = '<canvas></canvas>';
			document.body.appendChild( container );

			// No Lightbox class available
			delete window.Layers;
			delete window.LayersLightbox;

			const controller = new SlideController( { debug: true } );
			const payload = { layers: [], baseWidth: 800, baseHeight: 600 };

			// Should not throw
			expect( () => {
				controller.handleSlideViewClick( container, payload );
			} ).not.toThrow();
		} );

		it( 'should handle missing canvas gracefully', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			// No canvas
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			const payload = { layers: [], baseWidth: 800, baseHeight: 600 };

			expect( () => {
				controller.handleSlideViewClick( container, payload );
			} ).not.toThrow();
		} );

		it( 'should open the lightbox with the slide flag and a background-only image', () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			container.innerHTML = '<canvas></canvas>';
			document.body.appendChild( container );

			const open = jest.fn();
			window.LayersLightbox = jest.fn( () => ( { open: open } ) );

			const controller = new SlideController( { debug: false } );
			const payload = {
				layers: [ { id: 'a', type: 'text' } ],
				baseWidth: 800,
				baseHeight: 600,
				backgroundColor: '#123456'
			};
			// The on-screen canvas already has layers painted into it, so passing
			// it through would draw them twice and break Print/Download.
			const composited = 'data:image/png;base64,COMPOSITED';
			container.querySelector( 'canvas' ).toDataURL = () => composited;

			controller.handleSlideViewClick( container, payload );

			expect( open ).toHaveBeenCalledTimes( 1 );
			const config = open.mock.calls[ 0 ][ 0 ];
			expect( config.filename ).toBe( 'TestSlide' );
			expect( config.isSlide ).toBe( true );
			expect( config.imageUrl ).not.toBe( composited );
			expect( config.layerData.layers ).toEqual( payload.layers );

			delete window.LayersLightbox;
		} );
	} );

	describe( 'renderSlideBackground', () => {
		it( 'should produce a canvas sized to the slide and filled with its colour', () => {
			const controller = new SlideController();
			let fillStyle = null;
			let filled = null;
			const created = [];
			const realCreate = document.createElement.bind( document );
			jest.spyOn( document, 'createElement' ).mockImplementation( ( tag ) => {
				const el = realCreate( tag );
				if ( tag === 'canvas' ) {
					created.push( el );
					el.getContext = () => ( {
						set fillStyle( v ) {
							fillStyle = v;
						},
						fillRect: ( x, y, w, h ) => {
							filled = [ x, y, w, h ];
						}
					} );
					el.toDataURL = () => 'data:image/png;base64,BG';
				}
				return el;
			} );

			const url = controller.renderSlideBackground(
				{ baseWidth: 1000, baseHeight: 800, backgroundColor: '#abcdef' },
				{ width: 10, height: 10 }
			);

			expect( url ).toBe( 'data:image/png;base64,BG' );
			expect( created[ 0 ].width ).toBe( 1000 );
			expect( created[ 0 ].height ).toBe( 800 );
			expect( fillStyle ).toBe( '#abcdef' );
			expect( filled ).toEqual( [ 0, 0, 1000, 800 ] );

			document.createElement.mockRestore();
		} );

		it( 'should fall back to the on-screen canvas size and white', () => {
			const controller = new SlideController();
			let fillStyle = null;
			const realCreate = document.createElement.bind( document );
			jest.spyOn( document, 'createElement' ).mockImplementation( ( tag ) => {
				const el = realCreate( tag );
				if ( tag === 'canvas' ) {
					el.getContext = () => ( {
						set fillStyle( v ) {
							fillStyle = v;
						},
						fillRect: () => {}
					} );
					el.toDataURL = () => 'data:image/png;base64,BG';
				}
				return el;
			} );

			controller.renderSlideBackground( {}, { width: 640, height: 480 } );

			expect( fillStyle ).toBe( '#ffffff' );
			document.createElement.mockRestore();
		} );
	} );

	describe( '_createPencilIcon', () => {
		it( 'should create SVG pencil icon', () => {
			const controller = new SlideController();
			const icon = controller._createPencilIcon();

			expect( icon.tagName.toLowerCase() ).toBe( 'svg' );
		} );

		it( 'should use ViewerIcons when available', () => {
			const mockIcon = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
			window.Layers = window.Layers || {};
			window.Layers.ViewerIcons = {
				createPencilIcon: jest.fn( () => mockIcon ),
				createExpandIcon: jest.fn()
			};

			const controller = new SlideController();
			const icon = controller._createPencilIcon();

			expect( window.Layers.ViewerIcons.createPencilIcon ).toHaveBeenCalled();
			expect( icon ).toBe( mockIcon );

			delete window.Layers.ViewerIcons;
		} );
	} );

	describe( '_createExpandIcon', () => {
		it( 'should create SVG expand icon', () => {
			const controller = new SlideController();
			const icon = controller._createExpandIcon();

			expect( icon.tagName.toLowerCase() ).toBe( 'svg' );
		} );

		it( 'should use ViewerIcons when available', () => {
			const mockIcon = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
			window.Layers = window.Layers || {};
			window.Layers.ViewerIcons = {
				createPencilIcon: jest.fn(),
				createExpandIcon: jest.fn( () => mockIcon )
			};

			const controller = new SlideController();
			const icon = controller._createExpandIcon();

			expect( window.Layers.ViewerIcons.createExpandIcon ).toHaveBeenCalled();
			expect( icon ).toBe( mockIcon );

			delete window.Layers.ViewerIcons;
		} );
	} );

	describe( 'openSlideEditor', () => {
		it( 'should open modal editor when LayersEditorModal is available', () => {
			// Mock the modal pattern with LayersEditorModal class
			const mockOpen = jest.fn().mockResolvedValue( { saved: false } );
			window.Layers = {
				Modal: {
					LayersEditorModal: class {
						open() {
							return mockOpen();
						}
					}
				}
			};

			const controller = new SlideController( { debug: true } );
			controller.openSlideEditor( {
				slideName: 'TestSlide',
				canvasWidth: 800,
				canvasHeight: 600,
				layerSetName: 'default'
			} );

			// Should use modal and call its open method
			expect( mockOpen ).toHaveBeenCalled();
		} );

		it( 'should build editor URL with slide name', () => {
			const controller = new SlideController( { debug: true } );
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				canvasWidth: 800,
				canvasHeight: 600,
				layerSetName: 'default'
			} );

			// Should contain the slide name
			expect( url ).toBeDefined();
			expect( typeof url ).toBe( 'string' );
		} );
	} );

	describe( '_shouldUseModalForSlide', () => {
		it( 'should return false when modal module not available', () => {
			delete window.Layers;
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( false );
		} );

		it( 'should return true when LayersEditorModal class is available', () => {
			// Method checks for window.Layers.Modal.LayersEditorModal
			window.Layers = {
				Modal: {
					LayersEditorModal: class MockModal {
						open() {
							return Promise.resolve();
						}
					}
				}
			};
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( true );
		} );
	} );

	describe( 'setupSlideEditButton', () => {
		it( 'should attach click handler to existing edit button', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgUserRights' ) {
					return [ 'edit', 'editlayers' ];
				}
				return null;
			} );

			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			// Create existing edit button (this method attaches to existing buttons)
			const editBtn = document.createElement( 'button' );
			editBtn.className = 'layers-slide-edit-button';
			container.appendChild( editBtn );

			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideEditButton( container );

			// Should have bound click handler
			expect( editBtn.layersClickBound ).toBe( true );
		} );

		it( 'should hide edit button when user lacks permission', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgUserRights' ) {
					return [ 'edit' ]; // No editlayers
				}
				return null;
			} );

			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );

			// Create existing edit button
			const editBtn = document.createElement( 'button' );
			editBtn.className = 'layers-slide-edit-button';
			container.appendChild( editBtn );

			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideEditButton( container );

			// Button should be hidden when user cannot edit
			expect( editBtn.style.display ).toBe( 'none' );
		} );
	} );

	describe( 'canUserEdit - edge cases', () => {
		it( 'should fall through to rights when wgLayersCanEdit is null', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return null;
				}
				if ( key === 'wgUserRights' ) {
					return [ 'editlayers', 'read' ];
				}
				return null;
			} );

			const controller = new SlideController();
			expect( controller.canUserEdit() ).toBe( true );
		} );

		it( 'should fall through to rights when wgLayersCanEdit is undefined', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return undefined;
				}
				if ( key === 'wgUserRights' ) {
					return [ 'read', 'edit' ];
				}
				return null;
			} );

			const controller = new SlideController();
			expect( controller.canUserEdit() ).toBe( false );
		} );

		it( 'should return false when wgUserRights is not an array', () => {
			mockMw.config.get.mockImplementation( ( key ) => {
				if ( key === 'wgLayersCanEdit' ) {
					return null;
				}
				if ( key === 'wgUserRights' ) {
					return 'not-an-array';
				}
				return null;
			} );

			const controller = new SlideController();
			expect( controller.canUserEdit() ).toBe( false );
		} );

		it( 'should return false when mw is undefined', () => {
			delete global.mw;
			jest.resetModules();
			const SC = require( '../../resources/ext.layers/viewer/SlideController.js' );
			global.mw = mockMw;

			const controller = new SC();
			// Temporarily remove mw during execution
			const savedMw = global.mw;
			delete global.mw;
			expect( controller.canUserEdit() ).toBe( false );
			global.mw = savedMw;
		} );
	} );

	describe( 'buildSlideEditorUrl - branches', () => {
		it( 'should use fallback URL when mw.util is unavailable', () => {
			const controller = new SlideController();

			const savedUtil = mockMw.util;
			delete mockMw.util;

			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'annotations'
			} );

			expect( url ).toContain( 'Special:EditSlide/TestSlide' );
			expect( url ).toContain( 'setname=annotations' );

			mockMw.util = savedUtil;
		} );

		it( 'should include lockMode in fallback URL when not none', () => {
			const controller = new SlideController();
			const savedUtil = mockMw.util;
			delete mockMw.util;

			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				lockMode: 'locked'
			} );

			expect( url ).toContain( 'lockmode=locked' );

			mockMw.util = savedUtil;
		} );

		it( 'should not include lockMode in fallback URL when none', () => {
			const controller = new SlideController();
			const savedUtil = mockMw.util;
			delete mockMw.util;

			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				lockMode: 'none'
			} );

			expect( url ).not.toContain( 'lockmode' );

			mockMw.util = savedUtil;
		} );

		it( 'should include canvas dimensions in fallback when non-default', () => {
			const controller = new SlideController();
			const savedUtil = mockMw.util;
			delete mockMw.util;

			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				canvasWidth: 1024,
				canvasHeight: 768
			} );

			expect( url ).toContain( 'canvaswidth=1024' );
			expect( url ).toContain( 'canvasheight=768' );

			mockMw.util = savedUtil;
		} );

		it( 'should not include canvas dimensions in fallback at default 800x600', () => {
			const controller = new SlideController();
			const savedUtil = mockMw.util;
			delete mockMw.util;

			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				canvasWidth: 800,
				canvasHeight: 600
			} );

			expect( url ).not.toContain( 'canvaswidth' );

			mockMw.util = savedUtil;
		} );

it( 'should include setname param for a set named "default" (mw.util path)', () => {
				const controller = new SlideController();
				const url = controller.buildSlideEditorUrl( {
					slideName: 'TestSlide',
					layerSetName: 'default'
				} );

				expect( url ).toContain( 'setname=default' );
		} );

		it( 'should include setname param for non-default set (mw.util path)', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'anatomy'
			} );

			expect( url ).toContain( 'setname=anatomy' );
		} );

		it( 'should include lockMode in mw.util URL when not none', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				lockMode: 'locked'
			} );

			expect( url ).toContain( 'lockmode=locked' );
		} );

		it( 'should not include lockMode in mw.util URL when none', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				lockMode: 'none'
			} );

			expect( url ).not.toContain( 'lockmode' );
		} );

		it( 'should include canvas dimensions in mw.util path when non-default', () => {
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'TestSlide',
				layerSetName: 'default',
				canvasWidth: 1920,
				canvasHeight: 1080
			} );

			expect( url ).toContain( 'canvaswidth=1920' );
			expect( url ).toContain( 'canvasheight=1080' );
		} );

		it( 'should use & separator when baseUrl already has ?', () => {
			mockMw.util.getUrl.mockReturnValue( '/w/index.php?title=Special:EditSlide/Test' );
			const controller = new SlideController();
			const url = controller.buildSlideEditorUrl( {
				slideName: 'Test',
				layerSetName: 'default'
			} );

			expect( url ).toContain( '?title=' );
			expect( url ).not.toMatch( /\?.*\?/ ); // No double question marks
		} );
	} );

	describe( '_shouldUseModalForSlide', () => {
		it( 'should return false when window.Layers is not set', () => {
			delete window.Layers;
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( false );
		} );

		it( 'should return false when window.Layers.Modal is not set', () => {
			window.Layers = {};
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( false );
		} );

		it( 'should return false when LayersEditorModal is not set', () => {
			window.Layers = { Modal: {} };
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( false );
		} );

		it( 'should return true when LayersEditorModal is available', () => {
			window.Layers = { Modal: { LayersEditorModal: function () {} } };
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( true );
		} );

		it( 'should return false when mw is undefined', () => {
			const savedMw = global.mw;
			delete global.mw;
			const controller = new SlideController();
			expect( controller._shouldUseModalForSlide() ).toBe( false );
			global.mw = savedMw;
		} );
	} );

	describe( 'reinitializeSlideViewer - branch coverage', () => {
		let mockCtx;
		let MockLayerRenderer;

		beforeEach( () => {
			mockCtx = {
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				strokeRect: jest.fn(),
				save: jest.fn(),
				restore: jest.fn(),
				fillStyle: '',
				strokeStyle: '',
				lineWidth: 1,
				globalAlpha: 1,
				font: '',
				textAlign: '',
				textBaseline: ''
			};

			MockLayerRenderer = jest.fn( () => ( {
				drawLayer: jest.fn()
			} ) );
			window.Layers = window.Layers || {};
			window.Layers.LayerRenderer = MockLayerRenderer;
		} );

		function createSlideContainer( attrs = {} ) {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			const defaults = {
				'data-slide-name': 'TestSlide',
				'data-canvas-width': '800',
				'data-canvas-height': '600',
				'data-display-width': '800',
				'data-display-height': '600'
			};
			Object.assign( defaults, attrs );
			for ( const [ key, val ] of Object.entries( defaults ) ) {
				container.setAttribute( key, val );
			}

			const canvas = document.createElement( 'canvas' );
			canvas.width = 800;
			canvas.height = 600;
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );

			document.body.appendChild( container );
			return container;
		}

		it( 'should return false when no canvas found', () => {
			const container = document.createElement( 'div' );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			expect( controller.reinitializeSlideViewer( container, {} ) ).toBe( false );
		} );

		it( 'should return false when context not available', () => {
			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			canvas.getContext = jest.fn( () => null );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			expect( controller.reinitializeSlideViewer( container, {} ) ).toBe( false );
		} );

		it( 'should handle unconstrained slide resize', () => {
			const container = createSlideContainer( {
				'data-canvas-width': '800',
				'data-canvas-height': '600',
				'data-display-width': '800',
				'data-display-height': '600'
			} );

			const controller = new SlideController( { debug: true } );
			const result = controller.reinitializeSlideViewer( container, {
				baseWidth: 1024,
				baseHeight: 768,
				layers: []
			} );

			expect( result ).toBe( true );
			expect( container.getAttribute( 'data-canvas-width' ) ).toBe( '1024' );
			expect( container.getAttribute( 'data-display-scale' ) ).toBe( '1' );
		} );

		it( 'should handle constrained slide with wider aspect', () => {
			const container = createSlideContainer( {
				'data-canvas-width': '800',
				'data-canvas-height': '600',
				'data-display-width': '400',
				'data-display-height': '300'
			} );

			// Ensure LayerRenderer is available via fallback
			window.LayerRenderer = MockLayerRenderer;

			const controller = new SlideController( { debug: true } );
			const result = controller.reinitializeSlideViewer( container, {
				baseWidth: 1920,
				baseHeight: 1080,
				layers: []
			} );

			expect( result ).toBe( true );
			// Wider aspect: width stays, height adjusts
			expect( container.getAttribute( 'data-display-width' ) ).toBe( '400' );

			delete window.LayerRenderer;
		} );

		it( 'should handle constrained slide with taller aspect', () => {
			const container = createSlideContainer( {
				'data-canvas-width': '800',
				'data-canvas-height': '600',
				'data-display-width': '400',
				'data-display-height': '300'
			} );

			// Ensure LayerRenderer is available for the reinitialize
			window.LayerRenderer = MockLayerRenderer;

			const controller = new SlideController( { debug: true } );
			const result = controller.reinitializeSlideViewer( container, {
				baseWidth: 600,
				baseHeight: 1200,
				layers: []
			} );

			expect( result ).toBe( true );
			// Taller aspect: height stays at 300, width adjusts down
			expect( container.getAttribute( 'data-display-height' ) ).toBe( '300' );

			delete window.LayerRenderer;
		} );

		it( 'should handle transparent background with checkerboard', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				backgroundColor: 'transparent',
				layers: []
			} );

			expect( container.style.backgroundImage ).toContain( 'url(' );
		} );

		it( 'should handle non-transparent background', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				backgroundColor: '#ff0000',
				layers: []
			} );

			expect( container.style.backgroundImage ).toBe( '' );
		} );

		it( 'should handle background color none as transparent', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				backgroundColor: 'none',
				layers: []
			} );

			expect( container.style.backgroundImage ).toContain( 'url(' );
		} );

		it( 'should render layers and remove empty class', () => {
			const container = createSlideContainer();
			container.classList.add( 'layers-slide-is-empty' );

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				layers: [
					{ type: 'rectangle', x: 0, y: 0, width: 100, height: 100, visible: true }
				]
			} );

			expect( container.classList.contains( 'layers-slide-is-empty' ) ).toBe( false );
		} );

		it( 'should add empty class and draw empty state when no layers', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			controller.drawEmptyStateContent = jest.fn();
			controller.reinitializeSlideViewer( container, {
				layers: []
			} );

			expect( container.classList.contains( 'layers-slide-is-empty' ) ).toBe( true );
			expect( controller.drawEmptyStateContent ).toHaveBeenCalled();
		} );

		it( 'should return false when LayerRenderer is not available', () => {
			delete window.Layers.LayerRenderer;
			delete window.LayerRenderer;

			const container = createSlideContainer();
			const controller = new SlideController( { debug: true } );
			expect( controller.reinitializeSlideViewer( container, { layers: [] } ) ).toBe( false );
		} );

		it( 'should return false on exception', () => {
			const container = createSlideContainer();
			// Make canvas.getContext throw
			const canvas = container.querySelector( 'canvas' );
			canvas.getContext = jest.fn( () => {
				throw new Error( 'Context error' );
			} );

			const controller = new SlideController( { debug: true } );
			expect( controller.reinitializeSlideViewer( container, {} ) ).toBe( false );
		} );

		it( 'should handle backgroundVisible false', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			// Track fill calls by checking fillStyle never set to bg color before fillRect
			const fillRectCalls = [];
			const origFillRect = mockCtx.fillRect;
			mockCtx.fillRect = jest.fn( ( ...args ) => {
				fillRectCalls.push( { fillStyle: mockCtx.fillStyle, args } );
			} );

			controller.reinitializeSlideViewer( container, {
				backgroundVisible: false,
				backgroundColor: '#ffffff',
				layers: []
			} );

			// Background fillRect with #ffffff should not occur
			const bgFills = fillRectCalls.filter( ( c ) => c.fillStyle === '#ffffff' );
			expect( bgFills.length ).toBe( 0 );

			mockCtx.fillRect = origFillRect;
		} );

		it( 'should handle backgroundVisible 0 (integer from API)', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			const fillRectCalls = [];
			mockCtx.fillRect = jest.fn( ( ...args ) => {
				fillRectCalls.push( { fillStyle: mockCtx.fillStyle, args } );
			} );

			controller.reinitializeSlideViewer( container, {
				backgroundVisible: 0,
				backgroundColor: '#ffffff',
				layers: []
			} );

			const bgFills = fillRectCalls.filter( ( c ) => c.fillStyle === '#ffffff' );
			expect( bgFills.length ).toBe( 0 );
		} );

		it( 'should apply backgroundOpacity', () => {
			const container = createSlideContainer();

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				backgroundVisible: true,
				backgroundOpacity: 0.5,
				backgroundColor: '#ffffff',
				layers: []
			} );

			// Check opacity was applied
			expect( mockCtx.save ).toHaveBeenCalled();
		} );

		it( 'should skip invisible layers (visible=false)', () => {
			const container = createSlideContainer();
			const mockDrawLayer = jest.fn();
			MockLayerRenderer.mockImplementation( () => ( {
				drawLayer: mockDrawLayer
			} ) );

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				layers: [
					{ type: 'rectangle', visible: false },
					{ type: 'circle', visible: true }
				]
			} );

			// Only visible layers should be drawn
			expect( mockDrawLayer ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should skip invisible layers (visible=0 from API)', () => {
			const container = createSlideContainer();
			const mockDrawLayer = jest.fn();
			MockLayerRenderer.mockImplementation( () => ( {
				drawLayer: mockDrawLayer
			} ) );

			const controller = new SlideController( { debug: true } );
			controller.reinitializeSlideViewer( container, {
				layers: [
					{ type: 'rectangle', visible: 0 },
					{ type: 'circle', visible: 1 }
				]
			} );

			expect( mockDrawLayer ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'refreshAllSlides - branch coverage', () => {
		it( 'should resolve immediately when no slides on page', async () => {
			const controller = new SlideController( { debug: true } );
			const result = await controller.refreshAllSlides();
			expect( result.total ).toBe( 0 );
			expect( result.refreshed ).toBe( 0 );
		} );

		it( 'should resolve with error when mw.Api is unavailable', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'TestSlide' );
			document.body.appendChild( container );

			const savedApi = mockMw.Api;
			delete mockMw.Api;

			const controller = new SlideController( { debug: true } );
			const result = await controller.refreshAllSlides();

			expect( result.failed ).toBe( 1 );
			expect( result.errors[ 0 ].error ).toContain( 'mw.Api not available' );

			mockMw.Api = savedApi;
		} );

		it( 'should handle API error for a slide', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'ErrorSlide' );
			document.body.appendChild( container );

			mockApi.get.mockRejectedValue( { message: 'Network error' } );

			const controller = new SlideController( { debug: true } );
			const result = await controller.refreshAllSlides();

			expect( result.failed ).toBe( 1 );
			expect( result.errors.length ).toBe( 1 );
		} );

		it( 'should handle missing layersinfo in response', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', 'MissingSlide' );
			document.body.appendChild( container );

			mockApi.get.mockResolvedValue( {} );

			const controller = new SlideController( { debug: true } );
			const result = await controller.refreshAllSlides();

			expect( result.failed ).toBe( 1 );
		} );

		it( 'should skip slides without slide-name attribute value', async () => {
			const container = document.createElement( 'div' );
			container.className = 'layers-slide-container';
			container.setAttribute( 'data-slide-name', '' );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			const result = await controller.refreshAllSlides();

			expect( result.failed ).toBe( 1 );
		} );
	} );

	describe( '_processWithConcurrency', () => {
		it( 'should process items with concurrency limit', async () => {
			const controller = new SlideController();
			const items = [ 1, 2, 3, 4, 5, 6, 7 ];
			const processed = [];

			const result = await controller._processWithConcurrency(
				items,
				( item ) => {
					processed.push( item );
					return Promise.resolve( item * 2 );
				},
				3
			);

			expect( result ).toEqual( [ 2, 4, 6, 8, 10, 12, 14 ] );
			expect( processed.length ).toBe( 7 );
		} );

		it( 'should handle empty items array', async () => {
			const controller = new SlideController();
			const result = await controller._processWithConcurrency( [], jest.fn(), 5 );
			expect( result ).toEqual( [] );
		} );

		it( 'should use default concurrency when not specified', async () => {
			const controller = new SlideController();
			const items = [ 1, 2 ];
			const result = await controller._processWithConcurrency(
				items,
				( item ) => Promise.resolve( item )
			);
			expect( result ).toEqual( [ 1, 2 ] );
		} );

		it( 'should handle items fewer than concurrency limit', async () => {
			const controller = new SlideController();
			const result = await controller._processWithConcurrency(
				[ 'a', 'b' ],
				( item ) => Promise.resolve( item.toUpperCase() ),
				10
			);
			expect( result ).toEqual( [ 'A', 'B' ] );
		} );
	} );

	describe( 'openSlideEditor - branches', () => {
		it( 'should build correct URL and attempt navigation when modal not available', () => {
			delete window.Layers;

			const controller = new SlideController( { debug: true } );
			const spy = jest.fn( () => '/wiki/Special:EditSlide/Test' );
			controller.buildSlideEditorUrl = spy;

			// Can't easily mock location.href in jsdom, so just verify URL is built
			try {
				controller.openSlideEditor( {
					slideName: 'Test',
					layerSetName: 'default'
				} );
			} catch ( e ) {
				// jsdom may throw on navigation
			}

			expect( spy ).toHaveBeenCalledWith( expect.objectContaining( {
				slideName: 'Test'
			} ) );
		} );

		it( 'should open modal when LayersEditorModal is available', async () => {
			const mockOpen = jest.fn().mockResolvedValue( { saved: true } );
			const MockModal = jest.fn( () => ( { open: mockOpen } ) );

			window.Layers = {
				Modal: {
					LayersEditorModal: MockModal
				}
			};

			const controller = new SlideController( { debug: true } );
			controller.buildSlideEditorUrl = jest.fn( () => '/wiki/Special:EditSlide/Test' );
			controller.refreshAllSlides = jest.fn().mockResolvedValue( {} );

			controller.openSlideEditor( {
				slideName: 'Test',
				layerSetName: 'my-set'
			} );

			expect( MockModal ).toHaveBeenCalled();
			expect( mockOpen ).toHaveBeenCalledWith(
				'Slide:Test',
				'my-set',
				expect.stringContaining( 'modal=1' )
			);
		} );

		it( 'should fire mw.hook when opening editor', () => {
			delete window.Layers;
			const controller = new SlideController( { debug: true } );
			controller.buildSlideEditorUrl = jest.fn( () => '/test' );
			delete window.location;
			window.location = { href: '' };

			controller.openSlideEditor( {
				slideName: 'Test',
				layerSetName: 'default'
			} );

			expect( mockMw.hook ).toHaveBeenCalledWith( 'layers.slide.edit' );
		} );
	} );

	describe( 'initializeSlideViewer - branch coverage', () => {
		let mockCtx;
		let MockLayerRenderer;

		beforeEach( () => {
			mockCtx = {
				clearRect: jest.fn(),
				fillRect: jest.fn(),
				fillText: jest.fn(),
				strokeRect: jest.fn(),
				save: jest.fn(),
				restore: jest.fn(),
				fillStyle: '',
				strokeStyle: '',
				lineWidth: 1,
				globalAlpha: 1,
				font: '',
				textAlign: '',
				textBaseline: ''
			};

			MockLayerRenderer = jest.fn( () => ( {
				drawLayer: jest.fn()
			} ) );
			window.Layers = window.Layers || {};
			window.Layers.LayerRenderer = MockLayerRenderer;
		} );

		it( 'should return early when no canvas found', () => {
			const container = document.createElement( 'div' );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, { layers: [] } );

			expect( controller.setupSlideOverlay ).not.toHaveBeenCalled();
		} );

		it( 'should return early when LayerRenderer unavailable', () => {
			delete window.Layers.LayerRenderer;
			delete window.LayerRenderer;

			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, { layers: [] } );

			expect( controller.setupSlideOverlay ).not.toHaveBeenCalled();
		} );

		it( 'should return early when canvas context is null', () => {
			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			canvas.getContext = jest.fn( () => null );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, { layers: [] } );

			expect( controller.setupSlideOverlay ).not.toHaveBeenCalled();
		} );

		it( 'should apply CSS scaling when displayScale !== 1', () => {
			const container = document.createElement( 'div' );
			container.setAttribute( 'data-display-width', '400' );
			container.setAttribute( 'data-display-height', '300' );
			container.setAttribute( 'data-display-scale', '0.5' );
			const canvas = document.createElement( 'canvas' );
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, {
				baseWidth: 800,
				baseHeight: 600,
				layers: []
			} );

			expect( canvas.style.width ).toBe( '400px' );
			expect( canvas.style.height ).toBe( '300px' );
		} );

		it( 'should set transparent background when bgOpacity < 1', () => {
			const container = document.createElement( 'div' );
			const canvas = document.createElement( 'canvas' );
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, {
				backgroundOpacity: 0.5,
				backgroundColor: '#ffffff',
				layers: []
			} );

			expect( container.style.backgroundColor ).toBe( 'transparent' );
		} );

		it( 'should hide loading placeholder', () => {
			const container = document.createElement( 'div' );
			const placeholder = document.createElement( 'div' );
			placeholder.className = 'layers-slide-placeholder';
			container.appendChild( placeholder );
			const canvas = document.createElement( 'canvas' );
			canvas.getContext = jest.fn( () => mockCtx );
			container.appendChild( canvas );
			document.body.appendChild( container );

			const controller = new SlideController( { debug: true } );
			controller.setupSlideOverlay = jest.fn();
			controller.initializeSlideViewer( container, {
				layers: []
			} );

			expect( placeholder.style.display ).toBe( 'none' );
		} );
	} );

	describe( '_scheduleRetries', () => {
		it( 'should not schedule retries twice', () => {
			jest.useFakeTimers();
			const controller = new SlideController( { debug: true } );
			controller._retriesScheduled = false;

			// Stub methods to prevent actual retry work
			controller._retryUninitialized = jest.fn();
			controller._retryTimeouts = [];

			controller._scheduleRetries();
			expect( controller._retriesScheduled ).toBe( true );

			// Second call should be no-op
			const timeoutCount = controller._retryTimeouts.length;
			controller._scheduleRetries();
			expect( controller._retryTimeouts.length ).toBe( timeoutCount );

			jest.useRealTimers();
		} );
	} );
} );
