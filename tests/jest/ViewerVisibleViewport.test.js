/** The full-size viewer uses the visible unmagnified rectangle on mobile. */
'use strict';

const prefix = '--layers-lightbox-viewport-';
const viewportClass = 'layers-lightbox-overlay--visual-viewport';
let box, viewport, widthDescriptor, heightDescriptor, viewportDescriptor, direction;
let frames, nextFrame;
let fixedLeft, fixedTop, fixedRight;

function define( name, value ) {
	Object.defineProperty( window, name, { configurable: true, writable: true, value } );
}

function restore( name, descriptor ) {
	if ( descriptor ) {
		Object.defineProperty( window, name, descriptor );
	} else {
		delete window[ name ];
	}
}

function createViewer() {
	const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );
	box = new Lightbox();
	box.zoom = 1;
	box.panX = box.panY = 0;
	box.pageCount = box.currentPage = 1;
	box.createOverlay();
	box.isOpen = true;
}

function dispatch( type ) {
	viewport.dispatchEvent( new Event( type ) );
}

function paint() {
	const pending = [ ...frames.values() ];
	frames.clear();
	pending.forEach( ( callback ) => callback( 0 ) );
}

function bounds( overlay = box.overlay ) {
	return [ 'inline-start', 'top', 'width', 'height' ].map( ( name ) =>
		overlay.style.getPropertyValue( prefix + name ) );
}

beforeEach( () => {
	jest.resetModules();
	jest.useFakeTimers();
	window.Layers = { Viewer: {} };
	window.mw = { message: () => ( { exists: () => false } ) };
	require( '../../resources/ext.layers/viewer/ViewerPanController.js' );
	require( '../../resources/ext.layers/viewer/ViewerToolbarController.js' );
	widthDescriptor = Object.getOwnPropertyDescriptor( window, 'innerWidth' );
	heightDescriptor = Object.getOwnPropertyDescriptor( window, 'innerHeight' );
	viewportDescriptor = Object.getOwnPropertyDescriptor( window, 'visualViewport' );
	direction = document.documentElement.dir;
	define( 'innerWidth', 512 );
	define( 'innerHeight', 909 );
	viewport = Object.assign( new EventTarget(), {
		width: 320, height: 568, offsetLeft: 52, offsetTop: 17, scale: 1
	} );
	define( 'visualViewport', viewport );
	fixedLeft = fixedTop = 0;
	fixedRight = window.innerWidth;
	const nativeRect = HTMLElement.prototype.getBoundingClientRect;
	jest.spyOn( HTMLElement.prototype, 'getBoundingClientRect' ).mockImplementation( function () {
		if ( !this.classList.contains( 'layers-lightbox-overlay' ) ) {
			return nativeRect.call( this );
		}
		const [ inset, blockInset, w, h ] = bounds( this ).map( parseFloat );
		const width = w || fixedRight - fixedLeft;
		const height = h || window.innerHeight;
		const left = document.documentElement.dir === 'rtl' ?
			fixedRight - ( inset || 0 ) - width : fixedLeft + ( inset || 0 );
		const top = fixedTop + ( blockInset || 0 );
		return new DOMRect( left, top, width, height );
	} );
	const nativeStyle = window.getComputedStyle;
	jest.spyOn( window, 'getComputedStyle' ).mockImplementation( ( el, pseudo ) => {
		const style = nativeStyle( el, pseudo );
		if ( el.classList.contains( 'layers-lightbox-overlay' ) ) {
			style.direction = document.documentElement.dir || 'ltr';
		}
		return style;
	} );
	frames = new Map();
	nextFrame = 0;
	jest.spyOn( window, 'requestAnimationFrame' ).mockImplementation( ( callback ) => {
		frames.set( ++nextFrame, callback );
		return nextFrame;
	} );
	jest.spyOn( window, 'cancelAnimationFrame' ).mockImplementation( ( id ) => frames.delete( id ) );
} );

afterEach( () => {
	box?.close( true );
	jest.runOnlyPendingTimers();
	jest.restoreAllMocks();
	jest.useRealTimers();
	box = null;
	document.body.innerHTML = '';
	document.documentElement.dir = direction;
	restore( 'innerWidth', widthDescriptor );
	restore( 'innerHeight', heightDescriptor );
	restore( 'visualViewport', viewportDescriptor );
} );

test( 'places existing controls in exact visible CSS-pixel bounds at normal scale', () => {
	createViewer();
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( true );
	expect( bounds() ).toEqual( [ '52px', '17px', '320px', '568px' ] );
	expect( box.toolbar.parentElement ).toBe( box.overlay );
	expect( box.panController.strip.parentElement ).toBe( box.overlay );
	expect( box.overlay.querySelector( '.layers-lightbox-close' ).parentElement ).toBe( box.overlay );
} );

test( 'anchors RTL to its fixed right edge even as article overflow expands to the left', () => {
	document.documentElement.dir = 'rtl';
	fixedRight = 320;
	fixedLeft = -29;
	define( 'innerWidth', 349 );
	Object.assign( viewport, { offsetLeft: 12, offsetTop: 52 } );
	createViewer();
	expect( bounds() ).toEqual( [ '-12px', '52px', '320px', '568px' ] );
	expect( box.overlay.getBoundingClientRect().left ).toBe( 12 );
	expect( box.overlay.getBoundingClientRect().right ).toBe( 332 );
	// VisualViewport fires no event if the visible rectangle has not changed.
	fixedLeft = -192;
	define( 'innerWidth', 512 );
	expect( box.overlay.getBoundingClientRect().left ).toBe( 12 );
	viewport.offsetLeft = 20;
	dispatch( 'scroll' );
	paint();
	expect( bounds()[ 0 ] ).toBe( '-20px' );
	expect( box.overlay.getBoundingClientRect().left ).toBe( 20 );
	// The fixed origin can move when the actual viewport changes.
	fixedRight = 360;
	viewport.width = 344;
	dispatch( 'resize' );
	paint();
	expect( bounds()[ 0 ] ).toBe( '-4px' );
	expect( box.overlay.getBoundingClientRect().left ).toBe( 20 );
	fixedLeft = 0;
	define( 'innerWidth', 360 );
	Object.assign( viewport, { width: 360, height: 909, offsetLeft: 0, offsetTop: 0 } );
	dispatch( 'resize' );
	paint();
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
	expect( bounds() ).toEqual( [ '', '', '', '' ] );
} );

test( 'calibrates from the actual fixed top and inline-start coordinates', () => {
	fixedLeft = 5;
	fixedTop = 10;
	createViewer();
	expect( bounds() ).toEqual( [ '47px', '7px', '320px', '568px' ] );
	let rect = box.overlay.getBoundingClientRect();
	expect( [ rect.left, rect.top ] ).toEqual( [ 52, 17 ] );
	viewport.offsetLeft = 21;
	dispatch( 'scroll' );
	paint();
	expect( bounds()[ 0 ] ).toBe( '16px' );
	rect = box.overlay.getBoundingClientRect();
	expect( [ rect.left, rect.top ] ).toEqual( [ 21, 17 ] );
} );

test( 'coalesces viewport changes and keeps native magnification independent', () => {
	createViewer();
	const measure = jest.spyOn( box.overlay, 'getBoundingClientRect' );
	measure.mockClear();
	box.zoom = 2;
	box.panX = 14;
	box.panY = -9;
	Object.assign( viewport, { width: 160, height: 284, offsetLeft: 80, offsetTop: 64, scale: 2 } );
	dispatch( 'resize' );
	dispatch( 'scroll' );
	expect( frames.size ).toBe( 1 );
	paint();
	expect( bounds() ).toEqual( [ '52px', '17px', '320px', '568px' ] );
	expect( measure ).not.toHaveBeenCalled();
	expect( [ box.zoom, box.panX, box.panY ] ).toEqual( [ 2, 14, -9 ] );
	Object.assign( viewport, { width: 360, height: 640, offsetLeft: 11, offsetTop: 0, scale: 1 } );
	dispatch( 'resize' );
	paint();
	expect( bounds() ).toEqual( [ '11px', '0px', '360px', '640px' ] );
	expect( measure ).toHaveBeenCalled();
	expect( [ box.zoom, box.panX, box.panY ] ).toEqual( [ 2, 14, -9 ] );
} );

test( 'opening while browser-magnified keeps its native rectangle until normal scale returns', () => {
	viewport.scale = 2;
	createViewer();
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
	viewport.scale = 1;
	dispatch( 'resize' );
	paint();
	expect( bounds() ).toEqual( [ '52px', '17px', '320px', '568px' ] );
} );

test( 'matches normal fixed layout again and clears scoped properties', () => {
	createViewer();
	Object.assign( viewport, { width: 512, height: 909, offsetLeft: 0, offsetTop: 0 } );
	dispatch( 'resize' );
	paint();
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
	expect( bounds() ).toEqual( [ '', '', '', '' ] );
} );

test.each( [ { width: 0 }, { height: Infinity }, { offsetLeft: NaN }, { scale: NaN }, { scale: 0 }, { scale: -1 } ] )(
	'falls back to fixed layout when viewport geometry becomes invalid (%p)', ( invalid ) => {
		createViewer();
		Object.assign( viewport, invalid );
		dispatch( 'resize' );
		paint();
		expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
		expect( bounds() ).toEqual( [ '', '', '', '' ] );
	}
);

test( 'unsupported visual viewport retains the default browser geometry', () => {
	define( 'visualViewport', undefined );
	createViewer();
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
	expect( bounds() ).toEqual( [ '', '', '', '' ] );
} );

test( 'offset-only movement does not force toolbar geometry and a resized focused action is revealed', () => {
	createViewer();
	const update = jest.spyOn( box.toolbarController, 'update' );
	viewport.offsetLeft = 100;
	dispatch( 'scroll' );
	paint();
	expect( bounds()[ 0 ] ).toBe( '100px' );
	expect( update ).not.toHaveBeenCalled();
	box.zoomInBtn.focus();
	const reveal = jest.spyOn( box.toolbarController, 'reveal' );
	viewport.width = 300;
	dispatch( 'resize' );
	paint();
	expect( bounds()[ 2 ] ).toBe( '300px' );
	expect( reveal ).toHaveBeenCalledWith( box.zoomInBtn );
	expect( document.activeElement ).toBe( box.zoomInBtn );
} );

test( 'a refused revision keeps the visible Close rectangle while the toolbar is released', () => {
	createViewer();
	box.refuseRevision();
	expect( box.toolbarController ).toBeNull();
	expect( box.panController ).toBeNull();
	expect( document.activeElement ).toBe( box.overlay.querySelector( '.layers-lightbox-close' ) );
	viewport.offsetLeft = 0;
	viewport.width = 300;
	dispatch( 'scroll' );
	paint();
	expect( bounds() ).toEqual( [ '0px', '17px', '300px', '568px' ] );
} );

test( 'close cancels the pending frame, detaches the exact listeners and protects the fade', () => {
	const added = jest.spyOn( viewport, 'addEventListener' );
	const removed = jest.spyOn( viewport, 'removeEventListener' );
	createViewer();
	const oldOverlay = box.overlay;
	viewport.width = 308;
	dispatch( 'resize' );
	expect( frames.size ).toBe( 1 );
	box.close();
	expect( frames.size ).toBe( 0 );
	expect( removed ).toHaveBeenCalledWith( 'resize', added.mock.calls[ 0 ][ 1 ] );
	expect( removed ).toHaveBeenCalledWith( 'scroll', added.mock.calls[ 1 ][ 1 ] );
	expect( oldOverlay.isConnected ).toBe( true );
	expect( oldOverlay.getAttribute( 'role' ) ).toBeNull();
	expect( oldOverlay.classList.contains( viewportClass ) ).toBe( true );
	expect( bounds( oldOverlay ) ).toEqual( [ '52px', '17px', '320px', '568px' ] );
	dispatch( 'resize' );
	window.dispatchEvent( new Event( 'resize' ) );
	expect( frames.size ).toBe( 0 );
	jest.advanceTimersByTime( 300 );
	expect( oldOverlay.isConnected ).toBe( false );
} );

test( 'reopen on the same viewer instance does not reuse the prior viewport bounds', () => {
	createViewer();
	box.close( true );
	Object.assign( viewport, { width: 512, height: 909, offsetLeft: 0, offsetTop: 0 } );
	box.createOverlay();
	box.isOpen = true;
	expect( box.overlay.classList.contains( viewportClass ) ).toBe( false );
	expect( bounds() ).toEqual( [ '', '', '', '' ] );
} );

test( 'watching the same overlay twice does not duplicate viewport subscriptions', () => {
	const added = jest.spyOn( viewport, 'addEventListener' );
	createViewer();
	box.watchVisibleViewport();
	expect( added ).toHaveBeenCalledTimes( 2 );
	dispatch( 'resize' );
	expect( frames.size ).toBe( 1 );
} );
