'use strict';

const { png, pngWithComment } = require( './fixtures/rasterImages.js' );
require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
const mount = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
const fixture = require( '../fixtures/revisions/slide-document-v1.json' );

describe( 'Native inline slide viewport deferral', () => {
	let root, observers, render, cleanups, oldObserver, oldConfig, dispose;
	beforeEach( () => {
		root = document.createElement( 'div' ); document.body.append( root );
		observers = []; cleanups = []; dispose = null;
		oldObserver = window.IntersectionObserver;
		window.IntersectionObserver = jest.fn( function ( callback ) {
			this.callback = callback; this.observe = jest.fn( element => { this.element = element; } );
			this.disconnect = jest.fn(); observers.push( this );
		} );
		render = jest.fn( () => { const cleanup = jest.fn(); cleanups.push( cleanup ); return cleanup; } );
		window.Layers.Viewer.renderPageOwnedRevision = render;
		window.Layers.lightbox = { open: jest.fn(), close: jest.fn() };
		oldConfig = mw.config.get;
		mw.config.get = key => ( { wgAction: 'view', wgRevisionId: 42, wgCurRevisionId: 42 } )[ key ];
		mw.msg = key => key;
	} );
	afterEach( () => { if ( dispose ) { dispose(); } root.remove(); window.IntersectionObserver = oldObserver; mw.config.get = oldConfig; } );
	function create( count = 1, alter = () => {} ) {
		const bundles = {};
		for ( let n = 0; n < count; n++ ) {
			const surface = JSON.parse( JSON.stringify( fixture.surfaces[ 0 ] ) );
			surface.id = 'slide_' + n; alter( surface );
			const binding = 'v1:10:' + surface.id;
			const host = document.createElement( 'div' ); host.className = 'layers-bound-slide';
			host.dataset.layersBinding = binding; host.dataset.layersRevision = '42'; root.append( host );
			bundles[ binding ] = { owner: 'Owner', pageId: 10, revisionId: 42, surface, editUrl: '/edit-exact' };
		}
		dispose = mount.mountInline( root, bundles, {}, { get: jest.fn() } ); return bundles;
	}
	function enter( observer = observers[ 0 ] ) {
		observer.callback( [ { target: observer.element, isIntersecting: true } ] );
	}
	it( 'leaves twenty offscreen slide canvases unpainted while keeping all forty buttons and canvas dimensions', () => {
		create( 20 ); expect( render ).not.toHaveBeenCalled(); expect( observers ).toHaveLength( 20 );
		expect( root.querySelectorAll( 'canvas' ) ).toHaveLength( 20 );
		expect( root.querySelectorAll( '.layers-viewer-overlay-btn' ) ).toHaveLength( 40 );
		for ( const canvas of root.querySelectorAll( 'canvas' ) ) { expect( canvas.width ).toBe( fixture.surfaces[ 0 ].canvas.width ); }
	} );
	it( 'renders only the intersecting exact snapshot once', () => {
		const bundles = create( 20 ); enter( observers[ 4 ] ); enter( observers[ 4 ] );
		expect( render ).toHaveBeenCalledTimes( 1 );
		expect( render.mock.calls[ 0 ][ 1 ] ).toEqual( bundles[ 'v1:10:slide_4' ].surface );
		expect( observers[ 4 ].disconnect ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'ignores nonintersecting entries and callbacks for another canvas', () => {
		create(); observers[ 0 ].callback( [ { target: observers[ 0 ].element, isIntersecting: false } ] );
		observers[ 0 ].callback( [ { target: document.createElement( 'canvas' ), isIntersecting: true } ] );
		expect( render ).not.toHaveBeenCalled();
	} );
	it( 'prepares all pending vector slides synchronously before page printing', () => {
		create( 20 ); window.dispatchEvent( new Event( 'beforeprint' ) );
		expect( render ).toHaveBeenCalledTimes( 20 ); window.dispatchEvent( new Event( 'beforeprint' ) );
		expect( render ).toHaveBeenCalledTimes( 20 );
	} );
	it( 'renders on keyboard focus without waiting for the observer and retains full-size viewing', () => {
		const bundles = create(); const button = root.querySelector( '.layers-viewer-overlay-btn--view' );
		root.firstChild.focus(); expect( document.activeElement ).toBe( root.firstChild );
		expect( render ).toHaveBeenCalledTimes( 1 );
		button.click(); expect( window.Layers.lightbox.open.mock.calls[ 0 ][ 0 ].pageOwned.bundle ).toBe( bundles[ 'v1:10:slide_0' ] );
	} );
	it( 'cancels pending work, printing and focus callbacks on disposal', () => {
		create(); const observer = observers[ 0 ], host = root.firstChild; dispose();
		enter( observer ); window.dispatchEvent( new Event( 'beforeprint' ) ); host.dispatchEvent( new Event( 'focusin' ) );
		expect( render ).not.toHaveBeenCalled(); expect( observer.disconnect ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'cleans up an activated renderer exactly once', () => {
		create(); enter(); dispose(); dispose(); expect( cleanups[ 0 ] ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'keeps rendering eager when observers are unavailable', () => {
		window.IntersectionObserver = undefined; create(); expect( render ).toHaveBeenCalledTimes( 1 );
	} );
	it.each( [ 'construct', 'observe' ] )( 'falls back to immediate rendering if observer %s fails', phase => {
		if ( phase === 'construct' ) { window.IntersectionObserver = () => { throw new Error( 'observer failure' ); }; }
		else { window.IntersectionObserver = function () { this.disconnect = jest.fn(); this.observe = () => { throw new Error( 'observe failure' ); }; }; }
		create(); expect( render ).toHaveBeenCalledTimes( 1 );
	} );
	it.each( [ 'throw', 'invalid cleanup' ] )( 'shows the fixed failure state when a deferred renderer returns %s', mode => {
		render.mockImplementation( () => { if ( mode === 'throw' ) { throw new Error( 'private diagnostics' ); } return null; } );
		create(); enter(); expect( root.querySelector( 'canvas' ) ).toBeNull();
		expect( root.textContent ).toContain( 'layers-page-history-render-failed' ); expect( root.textContent ).not.toContain( 'private diagnostics' );
	} );
	describe( 'asset-backed slides with the real painter', () => {
		let oldImage, oldRenderer, oldCreate, oldRevoke, originalContext, images, context;
		beforeEach( () => {
			oldImage = window.Image;
			oldRenderer = window.Layers.LayerRenderer;
			oldCreate = URL.createObjectURL;
			oldRevoke = URL.revokeObjectURL;
			originalContext = HTMLCanvasElement.prototype.getContext;
			context = document.createElement( 'canvas' ).getContext( '2d' );
			context.setLineDash = jest.fn();
			context.canvas = { width: 800, height: 600 };
			HTMLCanvasElement.prototype.getContext = () => context;
			images = [];
			window.Image = function () { images.push( this ); };
			URL.createObjectURL = jest.fn( () => 'blob:synthetic' );
			URL.revokeObjectURL = jest.fn();
			require( '../../resources/ext.layers.shared/CustomShapeRenderer.js' );
			window.Layers.LayerRenderer = require( '../../resources/ext.layers.shared/LayerRenderer.js' );
			window.Layers.Viewer.renderPageOwnedRevision =
				require( '../../resources/ext.layers/viewer/PageOwnedRevisionRenderer.js' );
		} );
		afterEach( () => {
			window.Image = oldImage;
			window.Layers.LayerRenderer = oldRenderer;
			URL.createObjectURL = oldCreate;
			URL.revokeObjectURL = oldRevoke;
			HTMLCanvasElement.prototype.getContext = originalContext;
		} );
		function mixed( surface ) {
			const box = { x: 0, y: 0, width: 10, height: 10 };
			surface.layers = [
				{ ...box, id: 'photo', type: 'image', src: png },
				{ ...box, id: 'shape', type: 'customShape', svg: '<svg></svg>' },
				{ ...box, id: 'hidden', type: 'image', src: pngWithComment, visible: false }
			];
			surface.readingOrder = surface.layers.map( layer => layer.id );
		}
		function decode( callbacks = images.map( image => image.onload ) ) {
			expect( images ).toHaveLength( 2 );
			for ( const [ index, image ] of images.entries() ) {
				Object.assign( image, { complete: true, naturalWidth: 10, naturalHeight: 10 } );
				callbacks[ index ].call( image );
			}
			expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:synthetic' );
		}
		it.each( [ 'viewport', 'focus', 'beforeprint' ] )(
			'warms both assets without canvas writes and paints from cache synchronously on %s', async reason => {
				create( 1, mixed );
				decode();
				await Promise.resolve();
				expect( context.clearRect ).not.toHaveBeenCalled();
				expect( context.fillRect ).not.toHaveBeenCalled();
				expect( context.strokeRect ).not.toHaveBeenCalled();
				expect( context.drawImage ).not.toHaveBeenCalled();
				if ( reason === 'beforeprint' ) {
					window.dispatchEvent( new Event( 'beforeprint' ) );
				} else if ( reason === 'focus' ) {
					root.firstChild.focus();
				} else {
					enter();
				}
				enter();
				expect( context.clearRect ).toHaveBeenCalledTimes( 1 );
				expect( context.drawImage.mock.calls.map( call => call[ 0 ].src ) ).toEqual(
					[ 'blob:synthetic', png ]
				);
				expect( images ).toHaveLength( 2 );
				expect( root.querySelectorAll( '.layers-viewer-overlay-btn' ) ).toHaveLength( 2 );
			}
		);
		it( 'allows pending image and SVG loads to redraw only once active', () => {
			create( 1, mixed );
			enter();
			expect( context.clearRect ).toHaveBeenCalledTimes( 1 );
			decode();
			expect( context.clearRect ).toHaveBeenCalledTimes( 3 );
			expect( context.drawImage.mock.calls.slice( -2 ).map( call => call[ 0 ].src ) ).toEqual(
				[ 'blob:synthetic', png ]
			);
		} );
		it( 'releases a pending SVG URL and ignores late decodes after disposal', () => {
			create( 1, mixed );
			const queued = images.map( image => image.onload );
			dispose();
			decode( queued );
			enter();
			window.dispatchEvent( new Event( 'beforeprint' ) );
			expect( context.clearRect ).not.toHaveBeenCalled();
			expect( context.drawImage ).not.toHaveBeenCalled();
		} );
	} );
	it( 'keeps standalone historical rendering eager', () => {
		const bundle = { owner: 'Owner', pageId: 10, revisionId: 42, surface: fixture.surfaces[ 0 ] };
		dispose = mount( root, bundle ); expect( render ).toHaveBeenCalledTimes( 1 ); expect( observers ).toHaveLength( 0 );
	} );
} );
