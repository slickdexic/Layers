'use strict';

const messages = require( '../../i18n/en.json' );
const PanController = require( '../../resources/ext.layers/viewer/ViewerPanController.js' );
const ToolbarController = require( '../../resources/ext.layers/viewer/ViewerToolbarController.js' );
const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );

describe( 'Full-size viewer keyboard and status', () => {
	let box;
	let localized;
	const source = {
		imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
		layerData: { layers: [], baseWidth: 1, baseHeight: 1 }
	};

	beforeEach( () => {
		jest.useFakeTimers();
		localized = { ...messages };
		window.mw = {
			config: { get: () => false },
			message: key => ( { exists: () => key in localized, text: () => localized[ key ] } )
		};
		window.Layers.Viewer.PanController = PanController;
		window.Layers.Viewer.ToolbarController = ToolbarController;
		box = new Lightbox();
	} );

	afterEach( () => {
		box.close( true );
		jest.runOnlyPendingTimers();
		jest.useRealTimers();
		document.documentElement.dir = '';
	} );

	function openImage() {
		box.open( { filename: 'Test.png', ...source } );
	}

	function openPdf( pageCount = 3, initialPage = 2, read ) {
		box.open( {
			filename: 'Test.pdf',
			pageOwned: {
				bundle: { surface: { kind: 'pdf' } },
				read: read || ( () => Promise.resolve( { pageCount, initialPage } ) ),
				loadPage: () => Promise.resolve( source ),
				dispose: () => {}
			}
		} );
		return box._loadPromise;
	}

	function key( value, modifiers = {} ) {
		const event = new KeyboardEvent( 'keydown', { key: value, bubbles: true, cancelable: true, ...modifiers } );
		document.activeElement.dispatchEvent( event );
		return event.defaultPrevented;
	}

	it.each( [ [ '=', 'ctrlKey' ], [ '-', 'metaKey' ], [ '0', 'ctrlKey' ], [ 'f', 'ctrlKey' ],
		[ 'ArrowRight', 'altKey' ], [ 'Tab', 'ctrlKey' ], [ 'Escape', 'shiftKey' ], [ '0', 'shiftKey' ] ] )(
		'leaves modified keyboard shortcuts to the browser (%s, %s)', ( value, modifier ) => {
			openImage();
			box.setZoom( 2 );
			expect( key( value, { [ modifier ]: true } ) ).toBe( false );
			expect( box.zoom ).toBe( 2 );
			expect( box.isOpen ).toBe( true );
		}
	);

	it( 'preserves unmodified shortcuts, Shift+Arrow and Shift+Tab', async () => {
		await openPdf();
		expect( key( '+', { shiftKey: true } ) ).toBe( true );
		expect( box.zoom ).toBe( 1.25 );
		await box._loadPromise;
		const pan = jest.spyOn( box.panController, 'pan' );
		expect( key( 'ArrowLeft', { shiftKey: true } ) ).toBe( true );
		expect( pan ).toHaveBeenCalledWith( 'left' );
		expect( box.currentPage ).toBe( 2 );
		expect( key( 'ArrowRight' ) ).toBe( true );
		await box._loadPromise;
		expect( box.currentPage ).toBe( 3 );
		box.zoomOutBtn.focus();
		expect( key( 'Tab', { shiftKey: true } ) ).toBe( true );
		expect( document.activeElement ).toBe( box.overlay.querySelector( '.layers-lightbox-close' ) );
		expect( key( 'Escape' ) ).toBe( true );
		expect( box.isOpen ).toBe( false );
	} );

	it( 'keeps focus on the available page action and announces each localized counter once', async () => {
		document.documentElement.dir = 'rtl';
		localized[ 'layers-page-indicator' ] = 'الصفحة $1 / $2';
		await openPdf();
		expect( box.pageIndicator.getAttribute( 'role' ) ).toBe( 'status' );
		box.nextBtn.focus();
		box.nextBtn.click();
		await box._loadPromise;
		expect( box.nextBtn.disabled ).toBe( true );
		expect( document.activeElement ).toBe( box.prevBtn );
		expect( box.pageIndicator.textContent ).toBe( 'الصفحة 3 / 3' );
		const counterText = box.pageIndicator.firstChild;
		box.updateToolbar();
		expect( box.pageIndicator.firstChild ).toBe( counterText );
		box.prevBtn.click();
		await box._loadPromise;
		expect( document.activeElement ).toBe( box.prevBtn );
		box.prevBtn.click();
		await box._loadPromise;
		expect( box.prevBtn.disabled ).toBe( true );
		expect( document.activeElement ).toBe( box.nextBtn );
		expect( box.pageIndicator.textContent ).toBe( 'الصفحة 1 / 3' );
	} );

	it( 'keeps paging hidden for a one-page document', async () => {
		await openPdf( 1, 1 );
		expect( box.toolbarController.pages.hidden ).toBe( true );
		expect( document.activeElement ).toBe( box.overlay.querySelector( '.layers-lightbox-close' ) );
	} );

	it( 'exposes the current zoom in its localized reset name without replacing unchanged text', () => {
		localized[ 'layers-lightbox-zoom-reset-value' ] = 'تكبير $1 (إعادة ضبط)';
		openImage();
		expect( box.zoomIndicator.getAttribute( 'aria-label' ) ).toBe( 'تكبير 100% (إعادة ضبط)' );
		expect( box.zoomIndicator.getAttribute( 'aria-live' ) ).toBe( 'polite' );
		box.zoomBy( 1.25 );
		expect( box.zoomIndicator.textContent ).toBe( '125%' );
		expect( box.zoomIndicator.getAttribute( 'aria-label' ) ).toBe( 'تكبير 125% (إعادة ضبط)' );
		const zoomText = box.zoomIndicator.firstChild;
		box.applyTransform();
		expect( box.zoomIndicator.firstChild ).toBe( zoomText );
		box.zoomIndicator.click();
		expect( box.zoomIndicator.textContent ).toBe( '100%' );
	} );

	it( 'announces one sustained loading status and clears it when the page appears', async () => {
		let finish;
		const ready = openPdf( 3, 2, () => new Promise( resolve => { finish = resolve; } ) );
		expect( box.loadingStatus.getAttribute( 'role' ) ).toBe( 'status' );
		const loading = box.imageWrapper.querySelector( '.layers-lightbox-loading' );
		expect( loading.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
		box.showLoading();
		expect( box.imageWrapper.firstChild ).toBe( loading );
		jest.advanceTimersByTime( 300 );
		expect( box.loadingStatus.textContent ).toBe( messages[ 'layers-lightbox-loading' ] );
		const statusText = box.loadingStatus.firstChild;
		box.showLoading();
		jest.advanceTimersByTime( 300 );
		expect( box.loadingStatus.firstChild ).toBe( statusText );
		finish( { pageCount: 3, initialPage: 2 } );
		await ready;
		expect( box.loadingStatus.textContent ).toBe( '' );
	} );

	it( 'announces the localized image failure once and ignores the obsolete loading announcement', () => {
		openImage();
		box.imageWrapper.querySelector( 'img' ).onerror();
		const error = box.imageWrapper.querySelector( '.layers-lightbox-error' );
		expect( error.textContent ).toBe( 'Could not load this image. Close the viewer, then try again.' );
		expect( error.getAttribute( 'role' ) ).toBe( 'alert' );
		box.showError( error.textContent );
		expect( box.imageWrapper.firstChild ).toBe( error );
		jest.advanceTimersByTime( 300 );
		expect( error.hasAttribute( 'aria-hidden' ) ).toBe( false );
		expect( box.loadingStatus.textContent ).toBe( '' );
		box.close();
		openImage();
		jest.advanceTimersByTime( 300 );
		expect( box.overlay.querySelector( '[role=alert]' ) ).toBeNull();
	} );
} );
