/**
 * Tests for LayersLightbox class
 *
 * The LayersLightbox provides a full-screen modal viewer for viewing
 * images with layer overlays. It's triggered by clicking on images
 * with the layerslink=lightbox parameter.
 */

'use strict';

// Store reference to the class and singleton
let LayersLightbox;
let lightboxSingleton;

// Mock dependencies
const mockApi = {
	get: jest.fn(),
	// layerspdfexport is a token-protected POST: it spends server CPU and writes
	// a file, so it must not be triggerable cross-site.
	postWithToken: jest.fn()
};

const mockViewer = {
	destroy: jest.fn()
};

const MockLayersViewer = jest.fn( () => mockViewer );

beforeAll( () => {
	// Set up default mock return value BEFORE loading module
	mockApi.get.mockResolvedValue( {
		layersinfo: {
			layerset: {
				data: { layers: [] },
				baseWidth: 800,
				baseHeight: 600
			}
		}
	} );

	// Mock window.Layers namespace.
	//
	// UrlParser is loaded for real rather than stubbed: it ships in the same
	// ResourceLoader module as the lightbox and owns every rule for turning a
	// link or a thumbnail URL into a file name. Stubbing it would let the
	// lightbox's delegation silently return null - which is exactly the failure
	// that made a layered PDF unopenable before v1.5.92.
	window.Layers = window.Layers || {};
	window.Layers.Viewer = {
		LayersViewer: MockLayersViewer
	};
	require( '../../resources/ext.layers/viewer/UrlParser.js' );

	// Mock MediaWiki API - return our mock API instance
	window.mw = {
		msg: ( key ) => key,
		Api: jest.fn( () => mockApi ),
		config: {
			get: jest.fn( ( key ) => {
				const configs = {
					wgUploadPath: '/w/images',
					wgLayersDebug: false
				};
				return configs[ key ];
			} )
		},
		message: jest.fn( ( key ) => ( {
			exists: () => true,
			text: () => `msg:${ key }`
		} ) ),
		log: jest.fn(),
		hook: jest.fn( () => ( {
			add: jest.fn()
		} ) ),
		util: {
			getUrl: jest.fn( ( page ) => `/wiki/${ page }` )
		}
	};

	// Mock document methods that may not exist in jsdom
	document.body.style.overflow = '';

	// Load the module
	require( '../../resources/ext.layers/viewer/LayersLightbox.js' );

	// Get references
	LayersLightbox = window.Layers.Viewer.Lightbox;
	lightboxSingleton = window.Layers.lightbox;
} );

beforeEach( () => {
	// Reset mocks
	jest.clearAllMocks();
	mockApi.get.mockReset();
	mockApi.postWithToken.mockReset();
	mockApi.postWithToken.mockResolvedValue( {} );
	mockApi.postWithToken.mockReset();
	mockApi.postWithToken.mockResolvedValue( {} );
	MockLayersViewer.mockClear();
	mockViewer.destroy.mockClear();

	// Set up default API mock to return valid data
	mockApi.get.mockResolvedValue( {
		layersinfo: {
			layerset: {
				data: { layers: [] },
				baseWidth: 800,
				baseHeight: 600
			}
		}
	} );

	// Reset singleton state
	if ( lightboxSingleton && lightboxSingleton.isOpen ) {
		lightboxSingleton.close();
	}

	// Clean up any leftover DOM elements
	document.querySelectorAll( '.layers-lightbox-overlay' ).forEach( ( el ) => {
		el.parentNode.removeChild( el );
	} );

	document.querySelectorAll( '.layers-lightbox-trigger' ).forEach( ( el ) => {
		delete el.dataset.layersLightboxInit;
	} );

	// Reset body overflow
	document.body.style.overflow = '';
} );

afterEach( () => {
	// Ensure lightbox is closed after each test
	if ( lightboxSingleton && lightboxSingleton.isOpen ) {
		lightboxSingleton.close();
	}
} );

describe( 'Legacy PDF export integrity', () => {
	let box;
	const info = ( page, pageCount = 3 ) => ( {
		layersinfo: { page, pageCount, imageUrl: 'page-' + page + '.jpg' }
	} );
	const open = async () => {
		mockApi.get.mockResolvedValueOnce( info( 2 ) );
		box.open( { filename: 'Valve.pdf', page: 2 } );
		await box._loadPromise;
	};

	beforeEach( () => {
		box = new LayersLightbox();
		jest.spyOn( box, 'preparePageImageUrl' ).mockResolvedValue( null );
		jest.spyOn( box, 'printViaServer' ).mockImplementation( () => {} );
		jest.spyOn( box, 'downloadViaServer' ).mockImplementation( () => {} );
		jest.spyOn( box, 'saveBlob' ).mockImplementation( () => {} );
		jest.spyOn( box, 'flattenPage' ).mockImplementation( async ( src ) => ( { src } ) );
		jest.spyOn( box, 'validatePageOwnedEncoding' ).mockResolvedValue();
		jest.spyOn( box, 'buildPdfBlob' ).mockReturnValue( { size: 5 } );
	} );

	afterEach( () => {
		box.close( true );
	} );

	it( 'separates fast legacy PDF speech from opening and drops a closed warning', async () => {
		jest.useFakeTimers();
		try {
			const refuse = async () => {
				mockApi.get.mockRejectedValueOnce( 'ratelimited' );
				box.open( { filename: 'Valve.pdf', page: 2 } );
				await box._loadPromise;
				return box.overlay.querySelector( '[role=alert]' );
			};
			const first = await refuse();
			expect( first.textContent ).toContain( 'layers-legacy-view-rate-limited' );
			jest.advanceTimersByTime( 300 );
			expect( first.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
			box.close( true );
			const next = await refuse();
			jest.advanceTimersByTime( 600 );
			expect( first.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
			expect( next.hasAttribute( 'aria-hidden' ) ).toBe( false );
		} finally {
			jest.useRealTimers();
		}
	} );

	it( 'disables output throughout opening and on a refused initial read', async () => {
		mockApi.get.mockRejectedValueOnce( 'ratelimited' );
		box.open( { filename: 'Valve.pdf', page: 2 } );
		expect( box.downloadBtn.disabled ).toBe( true );
		await box._loadPromise;
		expect( box.printBtn.disabled ).toBe( true );
		await box.printDocument();
		await box.downloadPdf();
		expect( mockApi.get ).toHaveBeenCalledTimes( 1 );
		expect( box.overlay.querySelector( '[role=alert]' ).textContent ).toContain( 'layers-legacy-view-rate-limited' );
	} );

	it.each( [ 'printDocument', 'downloadPdf' ] )( '%s refuses a missing page, then retries all three', async method => {
		await open();
		const print = jest.spyOn( box, 'printImages' ).mockResolvedValue();
		box.zoom = 2;
		mockApi.get.mockResolvedValueOnce( info( 1 ) ).mockRejectedValueOnce( 'ratelimited' );
		await box[ method ]();
		expect( box.currentPage ).toBe( 2 );
		expect( box.zoom ).toBe( 2 );
		expect( box.overlay.querySelectorAll( '[role=alert]' ) ).toHaveLength( 1 );
		expect( box.printBtn.disabled ).toBe( false );
		expect( box.saveBlob ).not.toHaveBeenCalled();
		expect( print ).not.toHaveBeenCalled();
		expect( box.downloadViaServer ).not.toHaveBeenCalled();
		expect( box.printViaServer ).not.toHaveBeenCalled();
		box.flattenPage.mockClear();
		mockApi.get.mockImplementation( async ( params ) => info( params.page || 1 ) );
		await box[ method ]();
		expect( box.flattenPage.mock.calls.map( ( call ) => call[ 0 ] ) )
			.toEqual( [ 'page-1.jpg', 'page-2.jpg', 'page-3.jpg' ] );
		expect( box.overlay.querySelector( '[role=alert]' ) ).toBeNull();
		if ( method === 'printDocument' ) {
			expect( print.mock.calls[ 0 ][ 0 ] ).toHaveLength( 3 );
		} else {
			expect( box.buildPdfBlob ).toHaveBeenCalledWith( expect.any( Array ), true );
			expect( box.saveBlob ).toHaveBeenCalledTimes( 1 );
		}
	} );

	it.each( [ info( 2 ), info( 1, 1 ), info( 1, 0 ), { layersinfo: {} } ] )(
		'refuses mismatched or unknown metadata on a required page %#', async response => {
			await open();
			mockApi.get.mockResolvedValueOnce( response );
			await box.downloadPdf();
			expect( box.flattenPage ).not.toHaveBeenCalled();
			expect( box.saveBlob ).not.toHaveBeenCalled();
			expect( box.downloadViaServer ).not.toHaveBeenCalled();
		}
	);

	it( 'does not mistake the navigation fallback for a real single-page PDF', async () => {
		const response = info( 1, 1 );
		response.layersinfo.pageCountUnknown = true;
		mockApi.get.mockResolvedValueOnce( response );
		box.open( { filename: 'Valve.pdf' } );
		await box._loadPromise;
		expect( box.imageWrapper.querySelector( 'img' ) ).not.toBeNull();
		expect( box.downloadBtn.disabled ).toBe( true );
		expect( box.printBtn.disabled ).toBe( true );
	} );

	it( 'disables export through a turn and a failed response', async () => {
		await open();
		expect( box.downloadBtn.disabled ).toBe( false );
		mockApi.get.mockRejectedValueOnce( 'ratelimited' );
		box.goToPage( 3 );
		expect( box.printBtn.disabled ).toBe( true );
		await box._loadPromise;
		await box.downloadPdf();
		expect( mockApi.get ).toHaveBeenCalledTimes( 2 );
		expect( box.downloadBtn.disabled ).toBe( true );
	} );

	it( 'stops if the final required JPEG fails to decode', async () => {
		await open();
		mockApi.get.mockImplementation( async ( params ) => info( params.page || 1 ) );
		box.validatePageOwnedEncoding.mockResolvedValueOnce().mockResolvedValueOnce()
			.mockRejectedValueOnce( new Error( 'bad jpeg' ) );
		await box.downloadPdf();
		expect( box.validatePageOwnedEncoding ).toHaveBeenCalledTimes( 3 );
		expect( box.buildPdfBlob ).not.toHaveBeenCalled();
		expect( box.saveBlob ).not.toHaveBeenCalled();
		expect( box.downloadViaServer ).not.toHaveBeenCalled();
		expect( box.overlay.querySelectorAll( '[role=alert]' ) ).toHaveLength( 1 );
	} );

	it( 'destroys the print frame if a composed page fails to load', async () => {
		await open();
		mockApi.get.mockImplementation( async ( params ) => info( params.page || 1 ) );
		jest.spyOn( box, 'whenImagesReady' ).mockResolvedValue();
		await box.printDocument();
		expect( box.whenImagesReady ).toHaveBeenCalledTimes( 1 );
		expect( document.querySelector( '.layers-print-frame' ) ).toBeNull();
		expect( box.overlay.querySelectorAll( '[role=alert]' ) ).toHaveLength( 1 );
		expect( box.printViaServer ).not.toHaveBeenCalled();
	} );

	it( 'ignores a previous document finishing during a new session', async () => {
		await open();
		let finish;
		mockApi.get.mockReturnValueOnce( new Promise( ( resolve ) => {
			finish = resolve;
		} ) );
		const exporting = box.downloadPdf();
		expect( box.printBtn.disabled ).toBe( true );
		box.goToPage( 1 );
		expect( box.currentPage ).toBe( 2 );
		box.open( { filename: 'Other.png', imageUrl: 'other.jpg', layerData: { layers: [] } } );
		finish( info( 1 ) );
		await exporting;
		expect( box.flattenPage ).not.toHaveBeenCalled();
		expect( box.saveBlob ).not.toHaveBeenCalled();
		expect( box.overlay.querySelector( '[role=alert]' ) ).toBeNull();
		expect( box.downloadBtn.disabled ).toBe( false );
	} );
} );

describe( 'Page-owned lightbox integration', () => {
	function supplied() {
		const viewer = { initialPage: 2, pageCount: 3, pages: [], source: { url: '/exact', exactVersion: true } };
		const context = { bundle: { surface: { kind: 'pdf' } }, read: jest.fn( () => Promise.resolve( viewer ) ),
			loadPage: jest.fn( () => Promise.resolve( { imageUrl: 'exact-page', layerData: { layers: [] } } ) ), dispose: jest.fn() };
		const lightbox = new LayersLightbox();
		jest.spyOn( lightbox, 'renderViewer' ).mockImplementation( () => {} );
		return { lightbox, context, viewer };
	}
	it.each( [ 'open', 'print', 'download', 'png' ] )( 'clears only an explicitly refused revision on %s', async mode => {
		const { lightbox, context } = supplied();
		const opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		const refuse = () => context.read.mockRejectedValueOnce( 'layers-revision-unavailable' );
		if ( mode === 'open' ) { refuse(); }
		lightbox.open( { filename: 'Set', pageOwned: context, opener } );
		await lightbox._loadPromise;
		if ( mode !== 'open' ) {
			lightbox.imageWrapper.innerHTML = '<img><canvas></canvas><span class="layers-reader-text">Old note</span>';
			lightbox.viewer = { destroy: jest.fn() };
			refuse();
			await lightbox.exportPageOwned( mode );
		}
		const close = lightbox.overlay.querySelector( '.layers-lightbox-close' );
		expect( lightbox.overlay.querySelectorAll( 'button' ) ).toHaveLength( 1 );
		expect( document.activeElement ).toBe( close );
		expect( lightbox.overlay.querySelectorAll( '[role="alert"]' ) ).toHaveLength( 1 );
		expect( lightbox.overlay.querySelector( 'img,canvas,.layers-reader-text' ) ).toBeNull();
		expect( lightbox._pageOwnedViewerData ).toBeNull();
		expect( lightbox.viewer ).toBeFalsy();
		lightbox.goToPage( 1 );
		lightbox.printDocument();
		lightbox.downloadPdf();
		lightbox.downloadPng();
		for ( const key of [ 'ArrowRight', '+', 'Tab' ] ) {
			lightbox.handleKeyDown( { key, preventDefault: jest.fn() } );
		}
		expect( context.read ).toHaveBeenCalledTimes( mode === 'open' ? 1 : 2 );
		expect( mockApi.get ).not.toHaveBeenCalled();
		expect( document.activeElement ).toBe( close );
		lightbox.close( true );
		expect( context.dispose ).toHaveBeenCalledTimes( 1 );
		expect( document.activeElement ).toBe( opener );
		opener.remove();
	} );

	it.each( [ 'ratelimited', 'http', new Error( 'layers-revision-unavailable' ) ] )(
		'preserves the open document on a temporary or local error (%s)', async error => {
			const { lightbox, context } = supplied();
			lightbox.open( { filename: 'Set', pageOwned: context } );
			await lightbox._loadPromise;
			context.read.mockRejectedValueOnce( error );
			jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
			await lightbox.exportPageOwned( 'print' );
			expect( lightbox.showExportWarning ).toHaveBeenCalledTimes( 1 );
			expect( context.dispose ).not.toHaveBeenCalled();
			lightbox.goToPage( 3 );
			await lightbox._loadPromise;
			expect( lightbox.currentPage ).toBe( 3 );
			expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 2 );
			lightbox.close( true );
		}
	);

	it.each( [ 'stay', 'close', 'reopen' ] )( 'separates a fast PDF refusal from opening (%s)', async action => {
		jest.useFakeTimers();
		const { lightbox, context } = supplied();
		try {
			context.read.mockRejectedValueOnce( 'layers-revision-unavailable' );
			lightbox.open( { filename: 'Valve.pdf', pageOwned: context } );
			await lightbox._loadPromise;
			const warning = lightbox.overlay.querySelector( '[role="alert"]' );
			expect( warning.textContent ).toBe( 'msg:layers-revision-unavailable' );
			expect( warning.hidden ).toBe( false );
			expect( lightbox.overlay.querySelector( 'img,canvas,.layers-reader-text' ) ).toBeNull();
			jest.advanceTimersByTime( 300 );
			expect( warning.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
			if ( action !== 'stay' ) {
				lightbox.close();
			}
			if ( action === 'reopen' ) {
				lightbox.open( { filename: 'Next.pdf', pageOwned: supplied().context } );
				await lightbox._loadPromise;
			}
			jest.advanceTimersByTime( 300 );
			expect( warning.hasAttribute( 'aria-hidden' ) ).toBe( action !== 'stay' );
		} finally {
			lightbox.close( true );
			jest.useRealTimers();
		}
	} );

	it.each( [ 'stay', 'close', 'reopen' ] )( 'separates the refusal alert from focus on Close (%s)', async action => {
		jest.useFakeTimers();
		const { lightbox, context } = supplied();
		try {
			lightbox.open( { filename: 'First', pageOwned: context } );
			await lightbox._loadPromise;
			lightbox.printBtn.focus();
			lightbox.imageWrapper.textContent = 'Old note';
			context.read.mockRejectedValueOnce( 'layers-revision-unavailable' );
			await lightbox.exportPageOwned( 'print' );
			const alert = lightbox.overlay.querySelector( '[role="alert"]' );
			expect( alert.textContent ).toBe( 'msg:layers-revision-unavailable' );
			expect( alert.hidden ).toBe( false );
			expect( lightbox.overlay.textContent ).not.toContain( 'Old note' );
			expect( document.activeElement ).toBe( lightbox.overlay.querySelector( '.layers-lightbox-close' ) );
			expect( alert.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
			if ( action !== 'stay' ) {
				lightbox.close();
			}
			if ( action === 'reopen' ) {
				lightbox.open( { filename: 'Second', pageOwned: supplied().context } );
				await lightbox._loadPromise;
			}
			jest.advanceTimersByTime( 300 );
			expect( alert.hasAttribute( 'aria-hidden' ) ).toBe( action !== 'stay' );
			if ( action === 'reopen' ) {
				expect( lightbox.overlay.querySelector( '[role="alert"]' ) ).toBeNull();
			}
		} finally {
			lightbox.close( true );
			jest.useRealTimers();
		}
	} );

	it( 'never repaints an image that finishes decoding after the revision is refused', async () => {
		const { lightbox, context } = supplied();
		lightbox.renderViewer.mockRestore();
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		const image = lightbox.imageWrapper.querySelector( 'img' );
		context.read.mockRejectedValueOnce( 'layers-revision-unavailable' );
		await lightbox.exportPageOwned( 'download' );
		const alert = lightbox.imageWrapper.querySelector( '[role="alert"]' );
		expect( alert ).not.toBeNull();
		image.onload();
		image.onerror();
		expect( lightbox.imageWrapper.firstChild ).toBe( alert );
		expect( lightbox.viewer ).toBeFalsy();
		expect( lightbox.imageWrapper.querySelector( 'img,canvas,.layers-reader-text' ) ).toBeNull();
		lightbox.close( true );
	} );

	it( 'ignores a delayed API refusal after a different document opens', async () => {
		const { lightbox, context } = supplied();
		let decline;
		context.read.mockReturnValueOnce( new Promise( ( resolve, reject ) => { decline = reject; } ) );
		lightbox.open( { filename: 'First', pageOwned: context } );
		const pending = lightbox._loadPromise;
		const next = supplied();
		lightbox.open( { filename: 'Second', pageOwned: next.context } );
		await lightbox._loadPromise;
		decline( 'layers-revision-unavailable' );
		await pending;
		expect( lightbox.pageOwned ).toBe( next.context );
		expect( next.context.dispose ).not.toHaveBeenCalled();
		expect( lightbox.overlay.querySelector( '[role="alert"]' ) ).toBeNull();
		lightbox.close( true );
	} );

	it( 'opens page 2, navigates exact empty pages and never calls the legacy API or redirect', async () => {
		const { lightbox, context, viewer } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		expect( context.loadPage ).toHaveBeenCalledWith( viewer, 2, 1600, expect.any( AbortSignal ) );
		lightbox.goToPage( 3 );
		await lightbox._loadPromise;
		expect( context.loadPage ).toHaveBeenLastCalledWith( viewer, 3, 1600, expect.any( AbortSignal ) );
		expect( mockApi.get ).not.toHaveBeenCalled();
		expect( mw.util.getUrl ).not.toHaveBeenCalled();
		lightbox.close( true );
	} );
	it.each( [ false, true ] )( 'ignores stale load success or failure after close/reopen (%s)', async ( fail ) => {
		const { lightbox, context } = supplied();
		let complete, reject;
		context.read.mockReturnValueOnce( new Promise( ( resolve, refusal ) => { complete = resolve; reject = refusal; } ) );
		lightbox.open( { filename: 'First', pageOwned: context } );
		const oldLoad = lightbox._loadPromise;
		const next = supplied();
		lightbox.open( { filename: 'Second', pageOwned: next.context } );
		await lightbox._loadPromise;
		if ( fail ) { reject( new Error( 'private' ) ); } else { complete( next.viewer ); }
		await oldLoad;
		expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 1 );
		expect( lightbox.imageWrapper.textContent ).not.toContain( 'private' );
		expect( context.dispose ).toHaveBeenCalledTimes( 1 );
		lightbox.close( true );
	} );
	it( 'returns Escape focus to the exact opener', async () => {
		const { lightbox, context } = supplied();
		const opener = document.createElement( 'button' ); document.body.append( opener );
		lightbox.open( { filename: 'Set', pageOwned: context, opener } );
		await lightbox._loadPromise;
		lightbox.handleKeyDown( { key: 'Escape', preventDefault: jest.fn() } );
		expect( document.activeElement ).toBe( opener );
		lightbox.close( true );
		opener.remove();
	} );
	it( 'keeps Tab focus in the supplied modal and sharpens from the exact context', async () => {
		jest.useFakeTimers();
		const { lightbox, context, viewer } = supplied();
		try {
			lightbox.open( { filename: 'Set', pageOwned: context } ); await lightbox._loadPromise;
			const buttons = Array.from( lightbox.overlay.querySelectorAll( 'button:not([disabled])' ) )
				.filter( ( button ) => button.style.display !== 'none' );
			buttons[ buttons.length - 1 ].focus();
			lightbox.handleKeyDown( { key: 'Tab', preventDefault: jest.fn() } );
			expect( document.activeElement ).toBe( buttons[ 0 ] );
			lightbox.setZoom( 2 ); await jest.advanceTimersByTimeAsync( 75 ); await lightbox._loadPromise;
			expect( context.loadPage ).toHaveBeenLastCalledWith( viewer, 2, 3200, expect.any( AbortSignal ) );
			expect( mockApi.get ).not.toHaveBeenCalled(); expect( mw.util.getUrl ).not.toHaveBeenCalled();
		} finally { lightbox.close( true ); jest.useRealTimers(); }
	} );
	it( 'coalesces rapid PDF zoom and queues only the newest width during a raster job', async () => {
		jest.useFakeTimers();
		const { lightbox, context } = supplied();
		try {
			lightbox.open( { filename: 'Set', pageOwned: context } );
			await lightbox._loadPromise;
			let finish;
			context.loadPage.mockImplementationOnce( () => new Promise( resolve => { finish = resolve; } ) );
			for ( let step = 1; step <= 5; step++ ) {
				lightbox.setZoom( 1 + step / 10 );
				await jest.advanceTimersByTimeAsync( 5 );
			}
			expect( lightbox.imageWrapper.style.transform ).toContain( 'scale(1.5)' );
			expect( context.loadPage ).toHaveBeenCalledTimes( 1 );
			await jest.advanceTimersByTimeAsync( 75 );
			expect( context.loadPage.mock.calls.map( call => call[ 2 ] ) ).toEqual( [ 1600, 2400 ] );
			for ( let step = 0; step < 11; step++ ) {
				lightbox.setZoom( 1.8 + step / 5 );
				await jest.advanceTimersByTimeAsync( 5 );
			}
			expect( context.loadPage ).toHaveBeenCalledTimes( 2 );
			finish( { imageUrl: 'high', layerData: { layers: [] } } );
			await lightbox._loadPromise;
			await jest.advanceTimersByTimeAsync( 75 );
			await lightbox._loadPromise;
			lightbox.setZoom( 8 );
			await jest.advanceTimersByTimeAsync( 150 );
			expect( context.loadPage.mock.calls.map( call => call[ 2 ] ) ).toEqual( [ 1600, 2400, 4096 ] );
		} finally { lightbox.close( true ); jest.useRealTimers(); }
	} );
	it( 'keeps PDF view raster work out of export and upgrades the current zoom afterwards', async () => {
		jest.useFakeTimers();
		const { lightbox, context } = supplied();
		try {
			lightbox.open( { filename: 'Set', pageOwned: context } ); await lightbox._loadPromise;
			let finish;
			context.loadPage.mockImplementationOnce( () => new Promise( resolve => { finish = resolve; } ) );
			jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValue( { src: 'jpeg', width: 10, height: 20 } );
			jest.spyOn( lightbox, 'validatePageOwnedEncoding' ).mockResolvedValue();
			jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( new Blob( [ 'pdf' ] ) );
			jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
			lightbox.setZoom( 2 );
			const exporting = lightbox.exportPageOwned( 'download' );
			lightbox.setZoom( 3 ); await jest.advanceTimersByTimeAsync( 300 );
			expect( context.loadPage.mock.calls.map( call => call.slice( 1, 3 ) ) ).toEqual( [ [ 2, 1600 ], [ 1 ] ] );
			finish( { imageUrl: 'exact-page', layerData: { layers: [] } } );
			await exporting;
			expect( context.loadPage.mock.calls.slice( 1 ).map( call => call.slice( 1 ) ) ).toEqual( [ [ 1 ], [ 2 ], [ 3 ] ] );
			await jest.advanceTimersByTimeAsync( 75 ); await lightbox._loadPromise;
			expect( context.loadPage.mock.calls.at( -1 ).slice( 1, 3 ) ).toEqual( [ 2, 4096 ] );
		} finally { lightbox.close( true ); jest.useRealTimers(); }
	} );
	it( 'cancels a superseded zoom on a page turn and drops queued work on close', async () => {
		jest.useFakeTimers();
		const { lightbox, context } = supplied();
		try {
			lightbox.open( { filename: 'Set', pageOwned: context } );
			await lightbox._loadPromise;
			let finish;
			context.loadPage.mockImplementationOnce( () => new Promise( resolve => { finish = resolve; } ) );
			lightbox.setZoom( 2 ); await jest.advanceTimersByTimeAsync( 75 );
			const obsolete = lightbox._loadPromise;
			const signal = context.loadPage.mock.calls[ 1 ][ 3 ];
			lightbox.setZoom( 4 );
			lightbox.goToPage( 3 ); await lightbox._loadPromise;
			expect( signal.aborted ).toBe( true );
			finish( { imageUrl: 'old-page', layerData: { layers: [] } } ); await obsolete;
			expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 2 );
			lightbox.setZoom( 3 ); lightbox.close( true );
			await jest.advanceTimersByTimeAsync( 300 );
			expect( context.loadPage.mock.calls.map( call => [ call[ 1 ], call[ 2 ] ] ) ).toEqual( [ [ 2, 1600 ], [ 2, 3200 ], [ 3, 1600 ] ] );
		} finally { lightbox.close( true ); jest.useRealTimers(); }
	} );
	it.each( [ 'layers-viewer-overlay', 'layers-slide-overlay' ] )(
		'returns directly to the button in a hidden %s', async ( className ) => {
			const { lightbox, context } = supplied();
			const host = document.createElement( 'a' );
			host.href = '#file';
			const controls = document.createElement( 'span' );
			controls.className = className;
			controls.hidden = true;
			const opener = document.createElement( 'button' );
			controls.append( opener );
			host.append( controls );
			document.body.append( host );
			const order = [];
			host.addEventListener( 'focus', () => order.push( 'host' ) );
			opener.addEventListener( 'focus', () => {
				if ( !controls.hidden && controls.classList.contains( 'layers-returning-focus' ) ) {
					order.push( 'button' );
				}
			} );
			lightbox.open( { filename: 'Set', pageOwned: context, opener } );
			await lightbox._loadPromise;
			expect( controls.hidden ).toBe( false );
			expect( controls.classList.contains( 'layers-returning-focus' ) ).toBe( true );
			expect( document.activeElement ).toBe( lightbox.overlay.querySelector( '.layers-lightbox-close' ) );
			lightbox.close( true );
			expect( order ).toEqual( [ 'button' ] );
			expect( document.activeElement ).toBe( opener );
			expect( controls.className ).toBe( className );
			host.remove();
		}
	);
	it( 'leaves a replacement button alone when the original opener is gone', async () => {
		const { lightbox, context } = supplied();
		const opener = document.createElement( 'button' );
		const controls = document.createElement( 'span' );
		controls.className = 'layers-viewer-overlay';
		controls.append( opener );
		document.body.append( controls );
		lightbox.open( { filename: 'Set', pageOwned: context, opener } );
		await lightbox._loadPromise;
		const replacement = opener.cloneNode();
		opener.replaceWith( replacement );
		lightbox.close( true );
		expect( document.activeElement ).not.toBe( replacement );
		expect( controls.className ).toBe( 'layers-viewer-overlay' );
		controls.remove();
	} );
	it.each( [ false, true ] )( 'keeps legacy viewer focus inside and returns on close (slide: %s)', ( slide ) => {
		const opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		const lightbox = new LayersLightbox();
		lightbox.fetchAndRender = jest.fn();
		lightbox.renderViewer = jest.fn();
		try {
			lightbox.open( { filename: 'Valve', opener, isSlide: slide,
				...( slide ? { imageUrl: 'slide.png', layerData: { layers: [] } } : {} ) } );
			const close = lightbox.overlay.querySelector( '.layers-lightbox-close' );
			expect( document.activeElement ).toBe( close );
			lightbox.handleKeyDown( { key: 'Tab', preventDefault: jest.fn() } );
			expect( document.activeElement ).not.toBe( close );
			expect( lightbox.overlay.contains( document.activeElement ) ).toBe( true );
			lightbox.handleKeyDown( { key: 'Tab', shiftKey: true, preventDefault: jest.fn() } );
			expect( document.activeElement ).toBe( close );
			lightbox.handleKeyDown( { key: 'Escape', preventDefault: jest.fn() } );
			expect( document.activeElement ).toBe( opener );
		} finally {
			lightbox.close( true );
			opener.remove();
		}
	} );

	it( 'does not restore focus to a removed legacy opener', () => {
		const opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		const lightbox = new LayersLightbox();
		lightbox.fetchAndRender = jest.fn();
		lightbox.open( { filename: 'Manual.pdf', opener } );
		opener.remove();
		const focus = jest.spyOn( opener, 'focus' );
		lightbox.close( true );
		expect( focus ).not.toHaveBeenCalled();
	} );

	it( 'does not retake focus from a different action after a missed return', async () => {
		const { lightbox, context } = supplied();
		const opener = document.createElement( 'button' );
		const other = document.createElement( 'button' );
		document.body.append( opener, other );
		const focus = jest.spyOn( opener, 'focus' ).mockImplementation( () => {} );
		lightbox.open( { filename: 'Set', pageOwned: context, opener } );
		await lightbox._loadPromise;
		const frame = jest.spyOn( window, 'requestAnimationFrame' ).mockImplementation( () => 1 );
		try {
			lightbox.close( true );
			other.focus();
			frame.mock.calls[ 0 ][ 0 ]();
			expect( focus ).toHaveBeenCalledTimes( 1 );
			expect( document.activeElement ).toBe( other );
		} finally {
			frame.mockRestore();
			opener.remove();
			other.remove();
		}
	} );
	it( 'does not return deferred focus to an old opener after reopening', async () => {
		const { lightbox, context } = supplied();
		const opener = document.createElement( 'button' ); document.body.append( opener );
		let callback;
		const oldFrame = window.requestAnimationFrame;
		window.requestAnimationFrame = jest.fn( ( next ) => { callback = next; } );
		const focus = jest.spyOn( opener, 'focus' ).mockImplementation( () => {} );
		lightbox.open( { filename: 'First', pageOwned: context, opener } ); await lightbox._loadPromise;
		lightbox.close( true ); expect( callback ).toBeDefined();
		const next = supplied(); lightbox.open( { filename: 'Next', pageOwned: next.context } ); await lightbox._loadPromise;
		callback(); expect( focus ).toHaveBeenCalledTimes( 1 );
		window.requestAnimationFrame = oldFrame; lightbox.close( true ); opener.remove();
	} );
	it.each( [ false, true ] )( 'cannot emit an old export after close/reopen (failure: %s)', async ( fail ) => {
		const { lightbox, context } = supplied();
		lightbox.open( { filename: 'First', pageOwned: context } ); await lightbox._loadPromise;
		let complete, reject, loading;
		const started = new Promise( ( resolve ) => { loading = resolve; } );
		context.loadPage.mockImplementationOnce( () => new Promise( ( resolve, refusal ) => {
			complete = resolve;
			reject = refusal;
			loading();
		} ) );
		jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		const exporting = lightbox.downloadPdf();
		await started;
		const next = supplied(); lightbox.open( { filename: 'Next', pageOwned: next.context } ); await lightbox._loadPromise;
		if ( fail ) { reject( new Error( 'private' ) ); } else { complete( { imageUrl: 'old', layerData: { layers: [] } } ); }
		await exporting;
		expect( lightbox.saveBlob ).not.toHaveBeenCalled(); expect( lightbox.showExportWarning ).not.toHaveBeenCalled();
		expect( lightbox.filename ).toBe( 'Next' ); expect( mockApi.postWithToken ).not.toHaveBeenCalled();
		lightbox.close( true );
	} );
	it.each( [ 'print', 'download' ] )( 'reauthorizes and serially composes every page for %s', async ( mode ) => {
		const { lightbox, context } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } ); await lightbox._loadPromise;
		const order = []; let active = 0, maximum = 0;
		jest.spyOn( lightbox, 'flattenPage' ).mockImplementation( async () => {
			maximum = Math.max( maximum, ++active ); order.push( order.length + 1 );
			await Promise.resolve(); active--; return { src: 'jpeg', width: 10, height: 20 };
		} );
		jest.spyOn( lightbox, 'validatePageOwnedEncoding' ).mockResolvedValue();
		jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( new Blob( [ 'pdf' ] ) );
		jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		jest.spyOn( lightbox, 'printImages' ).mockImplementation( ( images, current, recheck ) => recheck() );
		await lightbox.exportPageOwned( mode );
		expect( context.read ).toHaveBeenCalledTimes( 3 );
		expect( order ).toEqual( [ 1, 2, 3 ] ); expect( maximum ).toBe( 1 );
		expect( context.loadPage.mock.calls.slice( 1 ).map( ( call ) => call[ 1 ] ) ).toEqual( [ 1, 2, 3 ] );
		expect( mode === 'print' ? lightbox.printImages : lightbox.saveBlob ).toHaveBeenCalledTimes( 1 );
		expect( mockApi.get ).not.toHaveBeenCalled(); expect( mockApi.postWithToken ).not.toHaveBeenCalled();
		expect( lightbox.printBtn.disabled ).toBe( false ); expect( lightbox.downloadBtn.disabled ).toBe( false );
		lightbox.close( true );
	} );
	it( 'announces only the current export warning without moving focus off Retry', async () => {
		const { lightbox, context } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		context.read.mockRejectedValue( 'ratelimited' );
		jest.useFakeTimers();
		try {
			lightbox.printBtn.focus();
			await lightbox.printDocument();
			const first = lightbox.overlay.querySelector( '[aria-live=assertive]' );
			expect( first.querySelector( '[aria-hidden=true]' ) ).not.toBeNull();
			await lightbox.printDocument();
			const second = lightbox.overlay.querySelector( '[aria-live=assertive]' );
			expect( first.isConnected ).toBe( false );
			expect( second.hasAttribute( 'role' ) ).toBe( false );
			jest.advanceTimersByTime( 300 );
			expect( first.querySelector( '[aria-hidden=true]' ) ).not.toBeNull();
			expect( second.querySelector( '[aria-hidden=true]' ) ).toBeNull();
			expect( document.activeElement ).toBe( lightbox.printBtn );
			jest.advanceTimersByTime( 9700 );
			expect( second.isConnected ).toBe( false );
		} finally {
			jest.useRealTimers();
			lightbox.close( true );
		}
	} );
	it.each( [ true, false ] )( 'keeps the specific wiki image error in the viewer (limited %s)', async ( limited ) => {
		const { lightbox, context } = supplied();
		const previous = window.Layers.WikiImages;
		try {
			lightbox.open( { filename: 'Set', pageOwned: context } );
			await lightbox._loadPromise;
			window.Layers.WikiImages = { has: () => false, warning: () => 'Image limit' };
			context.loadPage.mockResolvedValue( { incomplete: true, failures: { limited } } );
			await lightbox.downloadPdf();
			const warning = lightbox.overlay.querySelector( '[aria-live=assertive]' );
			expect( warning.textContent ).toBe( limited ? 'Image limit' : 'layers-wiki-image-export' );
			lightbox.close( true );
			expect( warning.isConnected ).toBe( false );
		} finally {
			window.Layers.WikiImages = previous;
			lightbox.close( true );
		}
	} );
	it.each( [ 'png', 'download', 'print' ] )( 'shows one rate warning inside the viewer for %s', async ( mode ) => {
		const { lightbox, context } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		context.read.mockRejectedValue( 'ratelimited' );
		const warnings = () => lightbox.overlay.querySelectorAll( '[aria-live=assertive]' );
		await lightbox.exportPageOwned( mode );
		expect( warnings() ).toHaveLength( 1 );
		const action = mode === 'download' ? 'pdf' : mode;
		expect( warnings()[ 0 ].textContent ).toBe( 'layers-viewer-' + action + '-limited' );
		const again = lightbox.exportPageOwned( mode );
		expect( warnings() ).toHaveLength( 0 );
		await again;
		expect( warnings() ).toHaveLength( 1 );
		lightbox.goToPage( 1 );
		expect( warnings() ).toHaveLength( 0 );
		lightbox.close( true );
	} );
	it.each( [ 'png', 'download', 'print' ] )( 'withholds %s when access changes during composition', async ( mode ) => {
		const { lightbox, context, viewer } = supplied();
		if ( mode === 'png' ) {
			context.bundle.surface.kind = viewer.kind = 'slide';
			viewer.initialPage = viewer.pageCount = 1;
		}
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		const save = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		const error = jest.spyOn( lightbox, 'showExportWarning' )
			.mockImplementation( () => {} );
		jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValue( { src: 'jpeg', width: 10, height: 20 } );
		jest.spyOn( lightbox, 'validatePageOwnedEncoding' ).mockResolvedValue();
		const revoke = () => {
			context.read.mockRejectedValue( new Error( 'layers-revision-unavailable' ) );
			return new Blob( [ 'ready' ] );
		};
		jest.spyOn( lightbox, 'buildPngBlob' ).mockImplementation( revoke );
		jest.spyOn( lightbox, 'buildPdfBlob' ).mockImplementation( revoke );
		const print = jest.fn();
		jest.spyOn( lightbox, 'whenImagesReady' ).mockImplementation( async ( doc ) => {
			doc.defaultView.print = print;
			revoke();
		} );
		await lightbox.exportPageOwned( mode );
		expect( context.read ).toHaveBeenCalledTimes( 3 );
		expect( save ).not.toHaveBeenCalled();
		expect( print ).not.toHaveBeenCalled();
		expect( error ).toHaveBeenCalledTimes( 1 );
		expect( document.querySelector( '.layers-print-frame' ) ).toBeNull();
		expect( lightbox.printBtn.disabled ).toBe( false );
		expect( lightbox.downloadBtn.disabled ).toBe( false );
		lightbox.close( true );
	} );
	it( 'drops a prepared download if the last read returns different pages', async () => {
		const { lightbox, context, viewer } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } );
		await lightbox._loadPromise;
		jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValue( { src: 'jpeg', width: 10, height: 20 } );
		jest.spyOn( lightbox, 'validatePageOwnedEncoding' ).mockResolvedValue();
		jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( new Blob( [ 'pdf' ] ) );
		const save = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		const error = jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		context.read.mockResolvedValueOnce( viewer ).mockResolvedValueOnce( { ...viewer, pages: [ { page: 1 } ] } );
		await lightbox.downloadPdf();
		expect( save ).not.toHaveBeenCalled();
		expect( error ).toHaveBeenCalledTimes( 1 );
		lightbox.close( true );
	} );
	it( 'refuses a failed required export page without filtering, emission or server fallback', async () => {
		const { lightbox, context } = supplied();
		lightbox.open( { filename: 'Set', pageOwned: context } ); await lightbox._loadPromise;
		jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValue( { src: 'jpeg', width: 10, height: 20 } )
			.mockResolvedValueOnce( { src: 'jpeg', width: 10, height: 20 } ).mockResolvedValueOnce( null );
		jest.spyOn( lightbox, 'validatePageOwnedEncoding' ).mockResolvedValue();
		jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( new Blob( [ 'pdf' ] ) );
		jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		await lightbox.downloadPdf();
		expect( lightbox.saveBlob ).not.toHaveBeenCalled(); expect( lightbox.buildPdfBlob ).not.toHaveBeenCalled();
		expect( mockApi.postWithToken ).not.toHaveBeenCalled();
		expect( lightbox.showExportWarning ).toHaveBeenCalledTimes( 1 );
		expect( lightbox.downloadBtn.disabled ).toBe( false );
		lightbox.close( true );
	} );
	it( 'rejects invalid JPEG bytes before PDF construction', async () => {
		const { lightbox } = supplied();
		const Builder = require( '../../resources/ext.layers/viewer/PdfBuilder.js' );
		window.Layers.Viewer.PdfBuilder = Builder;
		await expect( lightbox.validatePageOwnedEncoding( { src: 'data:image/jpeg;base64,dGVzdA==', width: 10, height: 20 } ) )
			.rejects.toThrow( 'layers-revision-unavailable' );
	} );
	it.each( [ false, true ] )( 'final assembly preserves all three pages or refuses a required decode failure (%s)', async ( fail ) => {
		const { lightbox, context } = supplied();
		const Builder = require( '../../resources/ext.layers/viewer/PdfBuilder.js' );
		window.Layers.Viewer.PdfBuilder = Builder;
		const OriginalImage = window.Image;
		window.Image = class {
			constructor() { this.naturalWidth = 10; this.naturalHeight = 20; }
			decode() { return Promise.resolve(); }
		};
		const realDecode = Builder.decodeJpegDataUrl; let calls = 0;
		const decode = jest.spyOn( Builder, 'decodeJpegDataUrl' ).mockImplementation( ( url ) =>
			fail && ++calls === 5 ? null : realDecode( url ) );
		const build = jest.spyOn( Builder, 'build' );
		jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValue( { src: 'data:image/jpeg;base64,/9j/2Q==', width: 10, height: 20 } );
		const save = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		const print = jest.spyOn( lightbox, 'printImages' ).mockResolvedValue();
		const error = jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		try {
			lightbox.open( { filename: 'Exact', pageOwned: context } ); await lightbox._loadPromise;
			lightbox.downloadBtn.focus(); await lightbox.downloadPdf();
			if ( fail ) {
				expect( build ).not.toHaveBeenCalled(); expect( save ).not.toHaveBeenCalled(); expect( error ).toHaveBeenCalledTimes( 1 );
			} else {
				expect( build ).toHaveBeenCalledTimes( 1 ); expect( build.mock.calls[ 0 ][ 0 ] ).toHaveLength( 3 );
				expect( build.mock.calls[ 0 ][ 0 ].map( ( page ) => [ page.width, page.height ] ) ).toEqual( [ [ 10, 20 ], [ 10, 20 ], [ 10, 20 ] ] );
				expect( save ).toHaveBeenCalledTimes( 1 ); expect( error ).not.toHaveBeenCalled();
			}
			expect( context.loadPage.mock.calls.slice( 1 ).map( ( call ) => call[ 1 ] ) ).toEqual( [ 1, 2, 3 ] );
			expect( print ).not.toHaveBeenCalled();
			expect( lightbox.printBtn.disabled ).toBe( false ); expect( lightbox.downloadBtn.disabled ).toBe( false );
			expect( document.activeElement ).toBe( lightbox.downloadBtn );
			expect( mockApi.get ).not.toHaveBeenCalled(); expect( mockApi.postWithToken ).not.toHaveBeenCalled(); expect( mw.util.getUrl ).not.toHaveBeenCalled();
		} finally { window.Image = OriginalImage; decode.mockRestore(); build.mockRestore(); lightbox.close( true ); }
	} );
	it( 'recovers viewer and export controls after bounded original loads with the real renderer', async () => {
		jest.useFakeTimers();
		const Adapter = require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
		const Renderer = require( '../../resources/ext.layers/viewer/PdfRenderer.js' );
		require( '../../resources/ext.layers.shared/DrawingFields.js' );
		const { lightbox } = supplied();
		const surface = { id: 'pdf', kind: 'pdf', label: 'Exact', canvas: { width: 320, height: 240 },
			layers: [], source: { repository: 'local', fileTitle: 'File:Exact.pdf', timestamp: '20261006120000', sha1: 'exact', page: 2 } };
		const bundle = { owner: 'Owner', pageId: 10, revisionId: 42, surface };
		const viewer = { ...bundle, binding: 'v1:10:pdf', kind: 'pdf', label: 'Exact', initialPage: 2,
			pageCount: 3, pages: [ { page: 2, surface } ], source: { url: '/exact', exactVersion: true } };
		const pdfPage = { getViewport: ( { scale } ) => ( { width: 320 * scale, height: 240 * scale } ),
			render: () => ( { promise: Promise.resolve() } ), cleanup: jest.fn() };
		const doc = { numPages: 3, getPage: jest.fn( () => Promise.resolve( pdfPage ) ), destroy: jest.fn() };
		const library = { getDocument: jest.fn().mockReturnValueOnce( { promise: new Promise( () => {} ) } )
			.mockReturnValue( { promise: Promise.resolve( doc ) } ) };
		const renderer = new Renderer( { pdfjsLib: library } );
		const api = { get: jest.fn( () => Promise.resolve( { layersread: { viewer } } ) ) };
		const context = new Adapter( { api, bundle, binding: viewer.binding, pdfRenderer: renderer } );
		const error = jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		const save = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		try {
			lightbox.open( { filename: 'Exact', pageOwned: context } );
			await jest.advanceTimersByTimeAsync( 30000 ); await lightbox._loadPromise;
			expect( lightbox.imageWrapper.querySelector( '.layers-lightbox-error' ) ).not.toBeNull();
			expect( lightbox.downloadBtn.disabled ).toBe( false );
			await lightbox.loadPageOwned( 2 ); expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 1 );
			expect( doc.getPage ).toHaveBeenCalledWith( 2 );
			renderer.destroy(); library.getDocument.mockReturnValueOnce( { promise: new Promise( () => {} ) } );
			lightbox.downloadBtn.focus(); const exporting = lightbox.downloadPdf();
			expect( lightbox.downloadBtn.disabled ).toBe( true );
			await jest.advanceTimersByTimeAsync( 30000 ); await exporting;
			expect( error ).toHaveBeenCalledTimes( 1 ); expect( save ).not.toHaveBeenCalled();
			expect( lightbox.printBtn.disabled ).toBe( false ); expect( lightbox.downloadBtn.disabled ).toBe( false );
			expect( document.activeElement ).toBe( lightbox.downloadBtn );
			await context.loadPage( viewer, 2 ); expect( library.getDocument ).toHaveBeenCalledTimes( 4 );
			expect( mockApi.get ).not.toHaveBeenCalled(); expect( mockApi.postWithToken ).not.toHaveBeenCalled(); expect( mw.util.getUrl ).not.toHaveBeenCalled();
		} finally { lightbox.close( true ); jest.useRealTimers(); }
	} );
	it.each( [ 'print', 'download' ] )( 'a genuinely invalid required JPEG refuses the complete %s', async ( mode ) => {
		const { lightbox, context } = supplied();
		const Builder = require( '../../resources/ext.layers/viewer/PdfBuilder.js' ); window.Layers.Viewer.PdfBuilder = Builder;
		const OriginalImage = window.Image;
		window.Image = class {
			constructor() { this.naturalWidth = 10; this.naturalHeight = 20; }
			decode() { return Promise.resolve(); }
		};
		jest.spyOn( lightbox, 'flattenPage' ).mockResolvedValueOnce( { src: 'data:image/jpeg;base64,/9j/2Q==', width: 10, height: 20 } )
			.mockResolvedValueOnce( { src: 'data:image/jpeg;base64,dGVzdA==', width: 10, height: 20 } );
		const save = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
		const print = jest.spyOn( lightbox, 'printImages' ).mockResolvedValue();
		const error = jest.spyOn( lightbox, 'showExportWarning' ).mockImplementation( () => {} );
		try {
			lightbox.open( { filename: 'Exact', pageOwned: context } ); await lightbox._loadPromise;
			const trigger = mode === 'print' ? lightbox.printBtn : lightbox.downloadBtn;
			trigger.focus(); await lightbox.exportPageOwned( mode );
			expect( save ).not.toHaveBeenCalled(); expect( print ).not.toHaveBeenCalled(); expect( error ).toHaveBeenCalledTimes( 1 );
			expect( document.activeElement ).toBe( trigger ); expect( lightbox.printBtn.disabled ).toBe( false ); expect( lightbox.downloadBtn.disabled ).toBe( false );
			expect( mockApi.get ).not.toHaveBeenCalled(); expect( mockApi.postWithToken ).not.toHaveBeenCalled(); expect( mw.util.getUrl ).not.toHaveBeenCalled();
		} finally { window.Image = OriginalImage; lightbox.close( true ); }
	} );
} );

describe( 'LayersLightbox', () => {
	describe( 'page field values', () => {
		it( 'fills {{name}} tokens for this file, but not for slides, which arrive filled', () => {
			const DrawingFields = require( '../../resources/ext.layers.shared/DrawingFields.js' );
			const originalGet = mw.config.get;
			DrawingFields.reset();
			mw.config.get = ( key ) => key === 'wgLayersDrawingFields' ?
				{ [ JSON.stringify( [ 'File:Pump.png', 'pressure', '12 bar' ] ) ]: true } : null;
			const lightbox = new LayersLightbox();
			const data = { layers: [ { id: 't', type: 'text', text: 'P {{pressure}}' } ], backgroundOpacity: 1 };
			lightbox.filename = 'Pump.png';
			expect( lightbox.withPageFields( data ) ).toEqual( { layers: [ { id: 't', type: 'text', text: 'P 12 bar' } ],
				backgroundOpacity: 1 } );
			lightbox.isSlide = true;
			expect( lightbox.withPageFields( data ) ).toBe( data );
			mw.config.get = originalGet;
			DrawingFields.reset();
		} );
	} );

	describe( 'constructor', () => {
		it( 'should create instance with default options', () => {
			const lightbox = new LayersLightbox();

			expect( lightbox.debug ).toBe( false );
			expect( lightbox.overlay ).toBeNull();
			expect( lightbox.container ).toBeNull();
			expect( lightbox.viewer ).toBeNull();
			expect( lightbox.isOpen ).toBe( false );
		} );

		it( 'should create instance with debug enabled', () => {
			const lightbox = new LayersLightbox( { debug: true } );

			expect( lightbox.debug ).toBe( true );
		} );

		it( 'should initialize all instance properties', () => {
			const lightbox = new LayersLightbox();

			expect( lightbox ).toHaveProperty( 'boundKeyHandler' );
			expect( lightbox ).toHaveProperty( 'boundClickHandler' );
			expect( lightbox.boundKeyHandler ).toBeNull();
			expect( lightbox.boundClickHandler ).toBeNull();
		} );
	} );

	describe( 'debugLog', () => {
		it( 'should log when debug is enabled', () => {
			const lightbox = new LayersLightbox( { debug: true } );

			lightbox.debugLog( 'test message', 123 );

			expect( mw.log ).toHaveBeenCalledWith( '[LayersLightbox]', 'test message', 123 );
		} );

		it( 'should not log when debug is disabled', () => {
			const lightbox = new LayersLightbox( { debug: false } );

			lightbox.debugLog( 'test message' );

			expect( mw.log ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'getMessage', () => {
		it( 'should return localized message when exists', () => {
			const lightbox = new LayersLightbox();

			const result = lightbox.getMessage( 'layers-lightbox-close', 'Close' );

			expect( result ).toBe( 'msg:layers-lightbox-close' );
		} );

		it( 'should return fallback when message does not exist', () => {
			mw.message.mockReturnValueOnce( {
				exists: () => false,
				text: () => ''
			} );

			const lightbox = new LayersLightbox();
			const result = lightbox.getMessage( 'nonexistent-key', 'Fallback Text' );

			expect( result ).toBe( 'Fallback Text' );
		} );
	} );

	describe( 'open', () => {
		it( 'should create overlay structure', () => {
			const lightbox = new LayersLightbox();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: { layers: [] },
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			lightbox.open( { filename: 'Test.jpg' } );

			expect( lightbox.isOpen ).toBe( true );
			expect( lightbox.overlay ).not.toBeNull();
			expect( lightbox.overlay.classList.contains( 'layers-lightbox-overlay' ) ).toBe( true );
		} );

		it( 'should set ARIA attributes for accessibility', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			expect( lightbox.overlay.getAttribute( 'role' ) ).toBe( 'dialog' );
			expect( lightbox.overlay.getAttribute( 'aria-modal' ) ).toBe( 'true' );
			expect( typeof lightbox.overlay.getAttribute( 'aria-label' ) ).toBe( 'string' );
		} );

		it( 'should close existing lightbox before opening new one', () => {
			const lightbox = new LayersLightbox();
			const closeSpy = jest.spyOn( lightbox, 'close' );

			lightbox.open( { filename: 'First.jpg' } );
			lightbox.open( { filename: 'Second.jpg' } );

			expect( closeSpy ).toHaveBeenCalled();
		} );

		it( 'should show loading state', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			const loading = lightbox.imageWrapper.querySelector( '.layers-lightbox-loading' );
			expect( loading ).not.toBeNull();
		} );

		it( 'should prevent body scroll', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			expect( document.body.style.overflow ).toBe( 'hidden' );
		} );

		it( 'should use pre-loaded layer data when available', () => {
			const lightbox = new LayersLightbox();
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			const layerData = {
				layers: [ { id: 'layer1', type: 'rectangle' } ],
				baseWidth: 1024,
				baseHeight: 768
			};

			lightbox.open( {
				filename: 'Test.jpg',
				imageUrl: 'http://example.com/test.jpg',
				layerData: layerData
			} );

			expect( renderSpy ).toHaveBeenCalledWith(
				'http://example.com/test.jpg',
				layerData
			);
		} );

		it( 'should fetch layer data via API when not pre-loaded', () => {
			const lightbox = new LayersLightbox();
			const fetchSpy = jest.spyOn( lightbox, 'fetchAndRender' );

			mockApi.get.mockResolvedValue( {
				layersinfo: { layerset: { data: { layers: [] } } }
			} );

			lightbox.open( { filename: 'Test.jpg' } );

			expect( fetchSpy ).toHaveBeenCalledWith( 'Test.jpg', undefined, 1 );
		} );

		it( 'should pass setName to API fetch', () => {
			const lightbox = new LayersLightbox();
			const fetchSpy = jest.spyOn( lightbox, 'fetchAndRender' );

			mockApi.get.mockResolvedValue( {
				layersinfo: { layerset: { data: { layers: [] } } }
			} );

			lightbox.open( { filename: 'Test.jpg', setName: 'anatomy' } );

			expect( fetchSpy ).toHaveBeenCalledWith( 'Test.jpg', 'anatomy', 1 );
		} );
	} );

	describe( 'createOverlay', () => {
		it( 'should create close button with correct attributes', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			const closeBtn = lightbox.overlay.querySelector( '.layers-lightbox-close' );
			expect( closeBtn ).not.toBeNull();
			expect( closeBtn.getAttribute( 'type' ) ).toBe( 'button' );
			expect( typeof closeBtn.getAttribute( 'aria-label' ) ).toBe( 'string' );
		} );

		it( 'should keep the toolbar and close button out of the zoomed stage', () => {
			// They are viewport chrome. While they sat inside the container they
			// were positioned against the image's *unzoomed* layout box, and a
			// CSS transform does not change that box, so zooming left them
			// stranded relative to an image that had visibly grown past them.
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			expect( lightbox.toolbar.parentElement ).toBe( lightbox.overlay );
			expect( lightbox.container.querySelector( '.layers-lightbox-toolbar' ) ).toBeNull();
			expect( lightbox.container.querySelector( '.layers-lightbox-close' ) ).toBeNull();
		} );

		it( 'should offer a fit-to-screen control', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			const fitBtn = lightbox.toolbar.querySelector( '.layers-lightbox-zoom-fit' );
			expect( fitBtn ).not.toBeNull();
			expect( fitBtn.getAttribute( 'type' ) ).toBe( 'button' );
			expect( typeof fitBtn.getAttribute( 'aria-label' ) ).toBe( 'string' );
		} );

		it( 'should add event listeners', () => {
			const lightbox = new LayersLightbox();
			const addEventListenerSpy = jest.spyOn( document, 'addEventListener' );

			lightbox.open( { filename: 'Test.jpg' } );

			expect( addEventListenerSpy ).toHaveBeenCalledWith(
				'keydown',
				expect.any( Function )
			);
			expect( lightbox.boundKeyHandler ).not.toBeNull();

			addEventListenerSpy.mockRestore();
		} );

		it( 'should add visible class after reflow', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );

			expect( lightbox.overlay.classList.contains( 'layers-lightbox-visible' ) ).toBe( true );
		} );
	} );

	describe( 'fetchAndRender', () => {
		beforeEach( () => {
			jest.useFakeTimers();
		} );

		afterEach( () => {
			jest.useRealTimers();
		} );

		it( 'should call API with correct parameters', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: { layers: [] },
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( mockApi.get ).toHaveBeenCalledWith( {
				action: 'layersinfo',
				filename: 'Test.jpg',
				format: 'json'
			} );
		} );

		it( 'should include setname in API params when provided', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: { data: { layers: [] } }
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', 'anatomy' );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.objectContaining( {
					setname: 'anatomy'
				} )
			);
		} );

		it( 'should not include setname for "on" value', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: { data: { layers: [] } }
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', 'on' );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.not.objectContaining( {
					setname: expect.anything()
				} )
			);
		} );

		it( 'should show error when no layersinfo returned', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const errorSpy = jest.spyOn( lightbox, 'showError' );

			mockApi.get.mockResolvedValue( {} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( errorSpy ).toHaveBeenCalledWith( 'No layer data found' );
		} );

		it( 'should show image full-size when no layerset in response (no layers saved yet)', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const errorSpy = jest.spyOn( lightbox, 'showError' );
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			mockApi.get.mockResolvedValue( {
				layersinfo: { layerset: null }
			} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( errorSpy ).not.toHaveBeenCalled();
			expect( renderSpy ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( { layers: [], backgroundVisible: true } )
			);
		} );

		it( 'should handle API errors gracefully', async () => {
			const lightbox = new LayersLightbox( { debug: true } );
			lightbox.createOverlay();
			lightbox.showLoading();
			const errorSpy = jest.spyOn( lightbox, 'showError' );

			mockApi.get.mockRejectedValue( new Error( 'Network error' ) );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			// Wait for promise rejection to be handled
			await jest.runAllTimersAsync();

			expect( errorSpy ).toHaveBeenCalledWith( 'Failed to load layer data' );
		} );

		it( 'should extract layers from array format', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			const layers = [ { id: 'l1', type: 'rectangle' } ];

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: layers,
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( renderSpy ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( {
					layers: layers
				} )
			);
		} );

		it( 'should extract layers from object format with backgroundVisible', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [ { id: 'l1' } ],
							backgroundVisible: false,
							backgroundOpacity: 0.5
						},
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( renderSpy ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( {
					backgroundVisible: false,
					backgroundOpacity: 0.5
				} )
			);
		} );

		it( 'should handle backgroundVisible as integer 0', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: {
							layers: [],
							backgroundVisible: 0
						}
					}
				}
			} );

			await lightbox.fetchAndRender( 'Test.jpg', null );

			expect( renderSpy ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( {
					backgroundVisible: false
				} )
			);
		} );
	} );

	describe( 'multi-page (PDF) support', () => {
		it( 'should default currentPage to 1 and pageCount to 1 on open', () => {
			const lightbox = new LayersLightbox();
			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			lightbox.open( { filename: 'Doc.pdf' } );

			expect( lightbox.currentPage ).toBe( 1 );
			expect( lightbox.pageCount ).toBe( 1 );
		} );

		it( 'should store the requested page from open config', () => {
			const lightbox = new LayersLightbox();
			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			lightbox.open( { filename: 'Doc.pdf', page: 3 } );

			expect( lightbox.currentPage ).toBe( 3 );
		} );

		it( 'should include page in API params when page > 1', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 2 );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.objectContaining( { page: 2 } )
			);
		} );

		it( 'should not include page in API params for page 1', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 1 );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.not.objectContaining( { page: expect.anything() } )
			);
		} );

		it( 'should prefer server-provided imageUrl over Special:Redirect', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const renderSpy = jest.spyOn( lightbox, 'renderViewer' );

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: null,
					imageUrl: '/images/thumb/Doc.pdf/page2-2048px.jpg'
				}
			} );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 2 );

			expect( renderSpy ).toHaveBeenCalledWith(
				'/images/thumb/Doc.pdf/page2-2048px.jpg',
				expect.any( Object )
			);
		} );

		it( 'should track pageCount and page reported by the server', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: { data: { layers: [] } },
					page: 2,
					pageCount: 4
				}
			} );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 2 );

			expect( lightbox.pageCount ).toBe( 4 );
			expect( lightbox.currentPage ).toBe( 2 );
		} );

		it( 'updateToolbar should show paging controls only for multi-page files', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: { data: { layers: [] } },
					page: 1,
					pageCount: 3
				}
			} );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 1 );

			expect( lightbox.prevBtn.style.display ).toBe( '' );
			expect( lightbox.nextBtn.style.display ).toBe( '' );
			expect( lightbox.pageIndicator.style.display ).toBe( '' );
			expect( lightbox.prevBtn.disabled ).toBe( true );
			expect( lightbox.nextBtn.disabled ).toBe( false );
		} );

		it( 'updateToolbar should hide paging controls for single-page files', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: { data: { layers: [] } },
					page: 1,
					pageCount: 1
				}
			} );

			await lightbox.fetchAndRender( 'Doc.pdf', null, 1 );

			expect( lightbox.prevBtn.style.display ).toBe( 'none' );
			expect( lightbox.nextBtn.style.display ).toBe( 'none' );
			expect( lightbox.pageIndicator.style.display ).toBe( 'none' );
		} );

		it( 'goToPage should refetch with the target page', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.pageCount = 4;
			lightbox.currentPage = 1;
			lightbox.filename = 'Doc.pdf';
			lightbox.setName = null;
			const fetchSpy = jest.spyOn( lightbox, 'fetchAndRender' ).mockImplementation( () => {} );

			lightbox.goToPage( 3 );

			expect( lightbox.currentPage ).toBe( 3 );
			expect( fetchSpy ).toHaveBeenCalledWith( 'Doc.pdf', null, 3 );
		} );

		it( 'goToPage should ignore out-of-range or unchanged pages', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.pageCount = 4;
			lightbox.currentPage = 2;
			lightbox.filename = 'Doc.pdf';
			const fetchSpy = jest.spyOn( lightbox, 'fetchAndRender' ).mockImplementation( () => {} );

			lightbox.goToPage( 0 );
			lightbox.goToPage( 5 );
			lightbox.goToPage( 2 );

			expect( fetchSpy ).not.toHaveBeenCalled();
			expect( lightbox.currentPage ).toBe( 2 );
		} );

		it( 'printDocument should composite pages and print them from a hidden frame', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			lightbox.pageCount = 2;
			jest.spyOn( lightbox, 'composePageDataUrl' )
				.mockImplementation( ( p ) => Promise.resolve( 'data:img' + p ) );
			const printSpy = jest.spyOn( lightbox, 'printImages' ).mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'printViaServer' ).mockImplementation( () => {} );

			await lightbox.printDocument();

			expect( printSpy ).toHaveBeenCalledWith( [ 'data:img1', 'data:img2' ] );
			expect( serverSpy ).not.toHaveBeenCalled();
			expect( lightbox.printBtn.disabled ).toBe( false );
		} );

		it( 'printDocument should fall back to the server when compositing fails', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			lightbox.pageCount = 1;
			jest.spyOn( lightbox, 'composePageDataUrl' )
				.mockImplementation( () => Promise.resolve( null ) );
			const printSpy = jest.spyOn( lightbox, 'printImages' ).mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'printViaServer' ).mockImplementation( () => {} );

			await lightbox.printDocument();

			expect( printSpy ).not.toHaveBeenCalled();
			expect( serverSpy ).toHaveBeenCalled();
		} );

		it( 'close should tear down any hidden print frame', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			const frame = document.createElement( 'iframe' );
			document.body.appendChild( frame );
			lightbox.printFrame = frame;

			lightbox.close( true );

			expect( lightbox.printFrame ).toBeNull();
			expect( frame.parentNode ).toBeNull();
		} );
	} );

	describe( 'zoom and pan', () => {
		it( 'zoomBy should multiply the zoom factor', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 1;

			lightbox.zoomBy( 1.25 );

			expect( lightbox.zoom ).toBeCloseTo( 1.25 );
		} );

		it( 'setZoom should clamp to the max zoom limit', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.setZoom( 100 );

			expect( lightbox.zoom ).toBe( 8 );
		} );

		it( 'setZoom should clamp to the min zoom limit', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.setZoom( 0.01 );

			expect( lightbox.zoom ).toBe( 0.25 );
		} );

		it( 'setZoom to 1 should clear any pan offset', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.panX = 40;
			lightbox.panY = -20;

			lightbox.setZoom( 1 );

			expect( lightbox.panX ).toBe( 0 );
			expect( lightbox.panY ).toBe( 0 );
		} );

		it( 'resetZoom should restore 100% and clear pan', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 3;
			lightbox.panX = 50;
			lightbox.panY = 50;

			lightbox.resetZoom();

			expect( lightbox.zoom ).toBe( 1 );
			expect( lightbox.panX ).toBe( 0 );
			expect( lightbox.panY ).toBe( 0 );
		} );

		it( 'applyTransform should write a CSS transform and update the indicator', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 2;
			lightbox.panX = 10;
			lightbox.panY = 20;

			lightbox.applyTransform();

			expect( lightbox.imageWrapper.style.transform ).toContain( 'scale(2)' );
			expect( lightbox.imageWrapper.style.transform ).toContain( 'translate(10px, 20px)' );
			expect( lightbox.zoomIndicator.textContent ).toBe( '200%' );
		} );

		it( 'handleWheel should zoom in on upward scroll and prevent default', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 1;
			const preventDefault = jest.fn();

			lightbox.handleWheel( { deltaY: -100, preventDefault } );

			expect( preventDefault ).toHaveBeenCalled();
			expect( lightbox.zoom ).toBeGreaterThan( 1 );
		} );

		it( 'handleWheel should zoom out on downward scroll', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 2;

			lightbox.handleWheel( { deltaY: 100, preventDefault: jest.fn() } );

			expect( lightbox.zoom ).toBeLessThan( 2 );
		} );

		it( 'panning should be ignored when not zoomed', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 1;

			lightbox.startPan( { clientX: 0, clientY: 0, preventDefault: jest.fn(), stopPropagation: jest.fn() } );

			expect( lightbox.isPanning ).toBeFalsy();
		} );

		it( 'panning should update the pan offset when zoomed in', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.zoom = 2;

			lightbox.startPan( { clientX: 100, clientY: 100, preventDefault: jest.fn(), stopPropagation: jest.fn() } );
			lightbox.movePan( { clientX: 130, clientY: 90 } );

			expect( lightbox.isPanning ).toBe( true );
			expect( lightbox.panX ).toBe( 30 );
			expect( lightbox.panY ).toBe( -10 );

			lightbox.endPan();
			expect( lightbox.isPanning ).toBe( false );
		} );

		it( 'open should reset zoom and pan to defaults', () => {
			const lightbox = new LayersLightbox();
			mockApi.get.mockResolvedValue( { layersinfo: { layerset: null } } );

			lightbox.open( { filename: 'Doc.pdf' } );

			expect( lightbox.zoom ).toBe( 1 );
			expect( lightbox.panX ).toBe( 0 );
			expect( lightbox.panY ).toBe( 0 );
		} );

		it( 'Escape / +/- / 0 keys should control zoom and closing', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.isOpen = true;
			lightbox.zoom = 1;

			lightbox.handleKeyDown( { key: '+', preventDefault: jest.fn() } );
			expect( lightbox.zoom ).toBeGreaterThan( 1 );

			lightbox.handleKeyDown( { key: '0', preventDefault: jest.fn() } );
			expect( lightbox.zoom ).toBe( 1 );

			lightbox.handleKeyDown( { key: '-', preventDefault: jest.fn() } );
			expect( lightbox.zoom ).toBeLessThan( 1 );
		} );
	} );

	describe( 'print and download buttons', () => {
		it( 'should show both buttons for single-page files', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.pageCount = 1;
			lightbox.updateToolbar();

			expect( lightbox.printBtn.style.display ).not.toBe( 'none' );
			expect( lightbox.downloadBtn.style.display ).not.toBe( 'none' );
		} );

		it( 'should show both buttons for multi-page files', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.pageCount = 4;
			lightbox.updateToolbar();

			expect( lightbox.printBtn.style.display ).not.toBe( 'none' );
			expect( lightbox.downloadBtn.style.display ).not.toBe( 'none' );
		} );

		it( 'should do nothing when no filename is set', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = null;
			const composeSpy = jest.spyOn( lightbox, 'composePageDataUrl' );

			await lightbox.printDocument();

			expect( composeSpy ).not.toHaveBeenCalled();
		} );

		it( 'should composite every page client-side and print them', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.tif';
			lightbox.pageCount = 3;

			jest.spyOn( lightbox, 'composePageDataUrl' ).mockImplementation(
				( page ) => Promise.resolve( 'data:image/png;base64,page' + page )
			);
			const printSpy = jest.spyOn( lightbox, 'printImages' )
				.mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'printViaServer' )
				.mockImplementation( () => {} );

			await lightbox.printDocument();

			expect( lightbox.composePageDataUrl ).toHaveBeenCalledTimes( 3 );
			expect( printSpy ).toHaveBeenCalledWith( [
				'data:image/png;base64,page1',
				'data:image/png;base64,page2',
				'data:image/png;base64,page3'
			] );
			expect( serverSpy ).not.toHaveBeenCalled();
		} );

		it( 'should fall back to the server export when no page composites', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.tif';
			lightbox.pageCount = 2;

			jest.spyOn( lightbox, 'composePageDataUrl' )
				.mockImplementation( () => Promise.resolve( null ) );
			const printSpy = jest.spyOn( lightbox, 'printImages' )
				.mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'printViaServer' )
				.mockImplementation( () => {} );

			await lightbox.printDocument();

			expect( printSpy ).not.toHaveBeenCalled();
			expect( serverSpy ).toHaveBeenCalled();
		} );

		it( 'should fall back to the server export on client-side error', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.tif';
			lightbox.pageCount = 1;

			jest.spyOn( lightbox, 'composePageDataUrl' )
				.mockImplementation( () => Promise.reject( new Error( 'tainted' ) ) );
			const serverSpy = jest.spyOn( lightbox, 'printViaServer' )
				.mockImplementation( () => {} );

			await lightbox.printDocument();

			expect( serverSpy ).toHaveBeenCalled();
		} );

		it( 'downloadPdf should build the PDF from client-composited pages', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Somepdf.tif';
			lightbox.pageCount = 2;
			jest.spyOn( lightbox, 'composePage' ).mockImplementation(
				() => Promise.resolve( {
					src: 'data:image/jpeg;base64,/9j/', width: 800, height: 1000
				} )
			);
			const blob = { size: 1 };
			jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( blob );
			const saveSpy = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'downloadViaServer' )
				.mockImplementation( () => {} );

			await lightbox.downloadPdf();

			expect( lightbox.composePage ).toHaveBeenCalledTimes( 2 );
			expect( lightbox.composePage ).toHaveBeenCalledWith( 1, 'image/jpeg', 0.92 );
			expect( saveSpy ).toHaveBeenCalledWith( blob, 'Somepdf.pdf' );
			expect( serverSpy ).not.toHaveBeenCalled();
			expect( lightbox.downloadBtn.disabled ).toBe( false );
		} );

		it( 'downloadPdf should fall back to the server when nothing composites', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Somepdf.tif';
			lightbox.pageCount = 1;
			jest.spyOn( lightbox, 'composePage' ).mockResolvedValue( null );
			const serverSpy = jest.spyOn( lightbox, 'downloadViaServer' )
				.mockImplementation( () => {} );

			await lightbox.downloadPdf();

			expect( serverSpy ).toHaveBeenCalled();
		} );

		it( 'downloadViaServer should save the export as an attachment', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			mockApi.postWithToken.mockResolvedValue( {
				layerspdfexport: { url: '/index.php?title=Special:LayersExport&key=abc' }
			} );
			const clickSpy = jest.fn();
			const created = [];
			const realCreate = document.createElement.bind( document );
			jest.spyOn( document, 'createElement' ).mockImplementation( ( tag ) => {
				const el = realCreate( tag );
				if ( tag === 'a' ) {
					el.click = clickSpy;
					created.push( el );
				}
				return el;
			} );

			await lightbox.downloadViaServer();

			document.createElement.mockRestore();
			expect( clickSpy ).toHaveBeenCalled();
			expect( created[ 0 ].href ).toContain( 'download=1' );
			expect( created[ 0 ].parentNode ).toBeNull();
		} );

		it( 'exportFileName should swap the extension and strip separators', () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'My/Doc:2.pdf';

			expect( lightbox.exportFileName() ).toBe( 'My_Doc_2.pdf' );
		} );
	} );

	describe( 'composePageDataUrl', () => {
		it( 'should request layersinfo for the given page and flatten it', async () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';
			lightbox.setName = '001';

			mockApi.get.mockResolvedValue( {
				layersinfo: {
					imageUrl: '/images/thumb/Doc.pdf/page2.jpg',
					baseWidth: 1275,
					baseHeight: 1650,
					layerset: { data: { layers: [ { id: 'a', type: 'rectangle' } ] } }
				}
			} );
			const flattenSpy = jest.spyOn( lightbox, 'flattenPage' )
				.mockResolvedValue( {
					src: 'data:image/png;base64,ok', width: 100, height: 200
				} );

			const result = await lightbox.composePageDataUrl( 2 );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.objectContaining( {
					action: 'layersinfo',
					filename: 'Doc.pdf',
					setname: '001',
					page: 2
				} )
			);
			expect( flattenSpy ).toHaveBeenCalledWith(
				'/images/thumb/Doc.pdf/page2.jpg',
				expect.objectContaining( { layers: [ { id: 'a', type: 'rectangle' } ] } ),
				undefined,
				undefined
			);
			expect( result ).toBe( 'data:image/png;base64,ok' );
		} );

		it( 'should not send a page param for page 1', async () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';
			lightbox.setName = null;

			mockApi.get.mockResolvedValue( { layersinfo: { imageUrl: '/x.jpg', layerset: null } } );
			jest.spyOn( lightbox, 'flattenPage' )
				.mockResolvedValue( { src: 'data:img', width: 1, height: 1 } );

			await lightbox.composePageDataUrl( 1 );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.not.objectContaining( { page: expect.anything() } )
			);
		} );

		it( 'should resolve null when the API rejects', async () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';
			mockApi.get.mockRejectedValue( new Error( 'boom' ) );

			const result = await lightbox.composePageDataUrl( 1 );
			expect( result ).toBe( null );
		} );
	} );

	describe( 'composePage with pre-loaded layer data (slides)', () => {
		it( 'should composite from the supplied data without calling the API', async () => {
			const lightbox = new LayersLightbox();
			const layerData = { layers: [ { id: 'a', type: 'text' } ], baseWidth: 800, baseHeight: 600 };
			lightbox.open( {
				filename: 'MySlide',
				isSlide: true,
				imageUrl: 'data:image/png;base64,bg',
				layerData: layerData
			} );
			mockApi.get.mockClear();
			const flattenSpy = jest.spyOn( lightbox, 'flattenPage' )
				.mockResolvedValue( { src: 'data:image/jpeg;base64,ok', width: 800, height: 600 } );

			const result = await lightbox.composePage( 1, 'image/jpeg', 0.92 );

			expect( mockApi.get ).not.toHaveBeenCalled();
			expect( flattenSpy ).toHaveBeenCalledWith(
				'data:image/png;base64,bg', layerData, 'image/jpeg', 0.92
			);
			expect( result.src ).toBe( 'data:image/jpeg;base64,ok' );
			lightbox.close( true );
		} );

		it( 'should still use the API for later pages of a multi-page file', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( {
				filename: 'Doc.pdf',
				imageUrl: 'data:image/png;base64,bg',
				layerData: { layers: [] }
			} );
			mockApi.get.mockClear();
			mockApi.get.mockResolvedValue( { layersinfo: { imageUrl: '/p2.jpg', layerset: null } } );
			jest.spyOn( lightbox, 'flattenPage' )
				.mockResolvedValue( { src: 'data:img', width: 1, height: 1 } );

			await lightbox.composePage( 2 );

			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.objectContaining( { action: 'layersinfo', page: 2 } )
			);
			lightbox.close( true );
		} );

		it( 'downloadPdf should produce a PDF for a slide', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( {
				filename: 'MySlide',
				isSlide: true,
				imageUrl: 'data:image/png;base64,bg',
				layerData: { layers: [], baseWidth: 800, baseHeight: 600 }
			} );
			jest.spyOn( lightbox, 'composePage' ).mockResolvedValue( {
				src: 'data:image/jpeg;base64,/9j/ok', width: 800, height: 600
			} );
			jest.spyOn( lightbox, 'buildPdfBlob' ).mockReturnValue( { size: 1 } );
			const saveSpy = jest.spyOn( lightbox, 'saveBlob' ).mockImplementation( () => {} );
			const serverSpy = jest.spyOn( lightbox, 'downloadViaServer' )
				.mockImplementation( () => {} );

			await lightbox.downloadPdf();

			expect( serverSpy ).not.toHaveBeenCalled();
			expect( saveSpy ).toHaveBeenCalledWith( expect.anything(), 'MySlide.pdf' );
			lightbox.close( true );
		} );
	} );

	describe( 'printImages', () => {
		it.each( [ true, false ] )( 'cleans up afterprint fired before print returns: %s', async ( sync ) => {
			const lightbox = new LayersLightbox();
			jest.spyOn( lightbox, 'whenImagesReady' ).mockResolvedValue( [] );
			const ready = lightbox.printImages( [ 'data:img1' ] );
			const frame = lightbox.printFrame;
			const win = frame.contentWindow;
			const finish = () => win.dispatchEvent( new win.Event( 'afterprint' ) );
			win.focus = jest.fn();
			win.print = jest.fn( () => {
				if ( sync ) {
					finish();
				}
			} );
			try {
				await ready;
				expect( win.print ).toHaveBeenCalledTimes( 1 );
				if ( !sync ) {
					expect( frame.isConnected ).toBe( true );
					finish();
				}
				expect( frame.isConnected ).toBe( false );
				expect( lightbox.printFrame ).toBeNull();
			} finally {
				lightbox.destroyPrintFrame();
			}
		} );

		it( 'retires the previous timeout and keeps late completion away from a newer print', async () => {
			jest.useFakeTimers();
			const lightbox = new LayersLightbox();
			jest.spyOn( lightbox, 'whenImagesReady' ).mockResolvedValue( [] );
			const start = async () => {
				const ready = lightbox.printImages( [ 'data:img1' ] );
				const win = lightbox.printFrame.contentWindow;
				const listener = jest.spyOn( win, 'addEventListener' );
				win.focus = jest.fn();
				win.print = jest.fn();
				await ready;
				return listener.mock.calls.find( ( [ name ] ) => name === 'afterprint' )[ 1 ];
			};
			try {
				const finishFirst = await start();
				jest.advanceTimersByTime( 1000 );
				await start();
				const second = lightbox.printFrame;
				finishFirst();
				jest.advanceTimersByTime( 59000 );
				expect( lightbox.printFrame ).toBe( second );
				expect( second.isConnected ).toBe( true );
				jest.advanceTimersByTime( 1000 );
				expect( second.isConnected ).toBe( false );
				expect( lightbox.printTimer ).toBeNull();
			} finally {
				lightbox.destroyPrintFrame();
				jest.useRealTimers();
			}
		} );

		it( 'should write a hidden frame with an img tag per page and print it', async () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';
			jest.spyOn( lightbox, 'whenImagesReady' ).mockResolvedValue( [] );

			lightbox.printImages( [ 'data:img1', 'data:img2' ] );

			const frame = lightbox.printFrame;
			expect( frame ).not.toBeNull();
			expect( frame.tagName ).toBe( 'IFRAME' );
			expect( frame.parentNode ).toBe( document.body );
			const html = frame.contentWindow.document.documentElement.innerHTML;
			expect( html ).toContain( 'data:img1' );
			expect( html ).toContain( 'data:img2' );
			expect( ( html.match( /layers-print-page/g ) || [] ).length )
				.toBeGreaterThanOrEqual( 2 );

			const printSpy = jest.fn();
			frame.contentWindow.print = printSpy;
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
			expect( printSpy ).toHaveBeenCalled();

			lightbox.destroyPrintFrame();
		} );

		it( 'should replace an existing frame rather than stacking them', () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';
			jest.spyOn( lightbox, 'whenImagesReady' ).mockResolvedValue( [] );

			lightbox.printImages( [ 'data:img1' ] );
			const first = lightbox.printFrame;
			lightbox.printImages( [ 'data:img2' ] );

			expect( first.parentNode ).toBeNull();
			expect( lightbox.printFrame ).not.toBe( first );
			expect( document.querySelectorAll( '.layers-print-frame' ).length ).toBe( 1 );

			lightbox.destroyPrintFrame();
		} );

		it( 'whenImagesReady should resolve even if an image never settles', async () => {
			jest.useFakeTimers();
			const lightbox = new LayersLightbox();
			const pending = { complete: false, addEventListener: jest.fn() };
			const promise = lightbox.whenImagesReady( { images: [ pending ] } );
			jest.advanceTimersByTime( 5000 );
			await expect( promise ).resolves.toBeUndefined();
			jest.useRealTimers();
		} );

		it( 'buildPrintHtml should zero the page margins', () => {
			const lightbox = new LayersLightbox();
			lightbox.filename = 'Doc.pdf';

			// Zero margins are what suppress the browser's own header/footer.
			expect( lightbox.buildPrintHtml( [ 'data:img1' ] ) )
				.toContain( '@page{size:auto;margin:0;}' );
		} );

		it( 'destroyPrintFrame should be safe with no frame attached', () => {
			const lightbox = new LayersLightbox();
			expect( () => lightbox.destroyPrintFrame() ).not.toThrow();
			expect( lightbox.printFrame ).toBeNull();
		} );
	} );

	describe( 'escapeHtml', () => {
		it( 'should escape HTML-significant characters', () => {
			const lightbox = new LayersLightbox();
			expect( lightbox.escapeHtml( '<a href="x">&\'' ) )
				.toBe( '&lt;a href=&quot;x&quot;&gt;&amp;&#39;' );
		} );
	} );

	describe( 'requestServerPdf (fallback)', () => {
		it( 'should call the layerspdfexport API with filename and setname', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			lightbox.setName = '001';

			mockApi.postWithToken.mockResolvedValue( {
				layerspdfexport: { success: 1, url: '/images/thumb/layers/export/abc.pdf' }
			} );

			await lightbox.printViaServer();

			expect( mockApi.postWithToken ).toHaveBeenCalledWith(
				'csrf',
				expect.objectContaining( {
					action: 'layerspdfexport',
					filename: 'Doc.pdf',
					setname: '001'
				} )
			);
		} );

		it( 'should open the returned PDF URL in a new tab', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			const openSpy = jest.spyOn( window, 'open' ).mockImplementation( () => {} );

			mockApi.postWithToken.mockResolvedValue( {
				layerspdfexport: { success: 1, url: '/images/thumb/layers/export/abc.pdf' }
			} );

			await lightbox.printViaServer();

			expect( openSpy ).toHaveBeenCalledWith(
				'/images/thumb/layers/export/abc.pdf', '_blank', 'noopener'
			);
			openSpy.mockRestore();
		} );

		it( 'should notify on export failure', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			mw.notify = jest.fn();

			mockApi.postWithToken.mockRejectedValue( new Error( 'boom' ) );

			await lightbox.printViaServer();

			expect( mw.notify ).toHaveBeenCalled();
			delete mw.notify;
		} );

		it( 'should warn the user when the server dropped layer types', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			mw.notify = jest.fn();
			const openSpy = jest.spyOn( window, 'open' ).mockImplementation( () => {} );

			mockApi.postWithToken.mockResolvedValue( {
				layerspdfexport: {
					success: 1,
					url: '/x.pdf',
					incomplete: 1,
					droppedtypes: [ 'callout', 'marker' ]
				}
			} );

			await lightbox.printViaServer();

			expect( mw.notify ).toHaveBeenCalled();
			openSpy.mockRestore();
			delete mw.notify;
		} );

		it( 'should not warn when the export was complete', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'Doc.pdf';
			mw.notify = jest.fn();
			const openSpy = jest.spyOn( window, 'open' ).mockImplementation( () => {} );

			mockApi.postWithToken.mockResolvedValue( {
				layerspdfexport: { success: 1, url: '/x.pdf' }
			} );

			await lightbox.printViaServer();

			expect( mw.notify ).not.toHaveBeenCalled();
			openSpy.mockRestore();
			delete mw.notify;
		} );

		it( 'should report an error for slides instead of failing silently', async () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.filename = 'MySlide';
			lightbox.isSlide = true;
			mw.notify = jest.fn();
			mockApi.postWithToken.mockClear();

			await lightbox.printViaServer();

			expect( mockApi.postWithToken ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalled();
			delete mw.notify;
		} );
	} );

	describe( 'resolveFullImageUrl', () => {
		it( 'should use Special:Redirect for all filenames', () => {
			const lightbox = new LayersLightbox();

			lightbox.resolveFullImageUrl( 'TestImage.jpg' );

			expect( mw.util.getUrl ).toHaveBeenCalledWith(
				'Special:Redirect/file/TestImage.jpg'
			);
		} );

		it( 'should encode filename in URL', () => {
			const lightbox = new LayersLightbox();

			lightbox.resolveFullImageUrl( 'Test Image.jpg' );

			expect( mw.util.getUrl ).toHaveBeenCalledWith(
				'Special:Redirect/file/Test%20Image.jpg'
			);
		} );
	} );

	describe( 'page loading races', () => {
		let lightbox;
		let previousViewer;

		beforeEach( () => {
			lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.isOpen = true;
			previousViewer = window.Layers.Viewer.LayersViewer;
			window.Layers.Viewer.LayersViewer = MockLayersViewer;
		} );

		afterEach( () => {
			lightbox.close( true );
			window.Layers.Viewer.LayersViewer = previousViewer;
		} );

		it.each( [ true, false ] )( 'ignores detached thumbnail loads (upgrade loads first: %s)', async ( upgradeFirst ) => {
			let upgrade;
			lightbox.preparePageImageUrl = jest.fn( () => new Promise( ( resolve ) => {
				upgrade = resolve;
			} ) );
			lightbox.currentPage = 2;
			const data = { layers: [ { type: 'rectangle', x: 100 } ], baseWidth: 1275, baseHeight: 1650 };
			const pending = lightbox.renderPageImage( 'Somepdf.pdf', 'thumbnail.jpg', data );
			const thumbnail = lightbox.imageWrapper.querySelector( 'img' );
			Object.defineProperty( thumbnail, 'naturalWidth', { value: 1275 } );
			Object.defineProperty( thumbnail, 'naturalHeight', { value: 1650 } );
			upgrade( 'data:image/png;base64,upgrade' );
			await pending;
			const current = lightbox.imageWrapper.querySelector( 'img' );
			expect( thumbnail.parentNode ).toBeNull();
			if ( upgradeFirst ) {
				current.onload();
				thumbnail.onload();
			} else {
				thumbnail.onload();
				current.onload();
			}
			expect( MockLayersViewer ).toHaveBeenCalledTimes( 1 );
			expect( MockLayersViewer.mock.calls[ 0 ][ 0 ].imageElement ).toBe( current );
			expect( MockLayersViewer.mock.calls[ 0 ][ 0 ].layerData.baseWidth ).toBe( 1275 );
			thumbnail.onerror();
			expect( lightbox.imageWrapper.querySelector( 'img' ) ).toBe( current );
		} );

		it( 'releases the old viewer when navigation starts and ignores its pending image', () => {
			lightbox.renderViewer( 'old.jpg', { layers: [] } );
			const old = lightbox.imageWrapper.querySelector( 'img' );
			old.onload();
			lightbox.showLoading();
			expect( mockViewer.destroy ).toHaveBeenCalledTimes( 1 );
			expect( lightbox.viewer ).toBeNull();
			old.onload();
			old.onerror();
			expect( MockLayersViewer ).toHaveBeenCalledTimes( 1 );
			expect( lightbox.imageWrapper.querySelector( '.layers-lightbox-loading' ) ).not.toBeNull();
		} );

		it.each( [ false, true ] )( 'ignores an older API response (failure: %s)', async ( fail ) => {
			let resolveOld;
			let rejectOld;
			mockApi.get.mockReturnValueOnce( new Promise( ( resolve, reject ) => {
				resolveOld = resolve;
				rejectOld = reject;
			} ) ).mockResolvedValueOnce( { layersinfo: { page: 3, pageCount: 11, imageUrl: 'three.jpg' } } );
			lightbox.renderPageImage = jest.fn();
			const showError = jest.spyOn( lightbox, 'showError' );
			const old = lightbox.fetchAndRender( 'Somepdf.pdf', null, 2 );
			await lightbox.fetchAndRender( 'Somepdf.pdf', null, 3 );
			if ( fail ) {
				rejectOld( new Error( 'old failure' ) );
			} else {
				resolveOld( { layersinfo: { page: 2, pageCount: 11, imageUrl: 'two.jpg' } } );
			}
			await old;
			expect( lightbox.currentPage ).toBe( 3 );
			expect( lightbox.renderPageImage ).toHaveBeenCalledTimes( 1 );
			expect( showError ).not.toHaveBeenCalled();
		} );

		it( 'ignores API completion from a closed session after reopening', async () => {
			let finish;
			mockApi.get.mockReturnValueOnce( new Promise( ( resolve ) => {
				finish = resolve;
			} ) );
			const pending = lightbox.fetchAndRender( 'Old.pdf', null, 2 );
			lightbox.close( true );
			lightbox.open( { filename: 'New.png', imageUrl: 'new.png', layerData: { layers: [] } } );
			const current = lightbox.imageWrapper.querySelector( 'img' );
			finish( { layersinfo: { page: 2, pageCount: 11, imageUrl: 'old.jpg' } } );
			await pending;
			expect( lightbox.currentPage ).toBe( 1 );
			expect( lightbox.imageWrapper.querySelector( 'img' ) ).toBe( current );
		} );

		it( 'does not let an old PDF upgrade change the new session page count', async () => {
			let finish;
			lightbox.isPdf = true;
			lightbox._getPdfRenderer = () => ( {
				isAvailable: () => true,
				renderPage: () => new Promise( ( resolve ) => {
					finish = resolve;
				} )
			} );
			const pending = lightbox.preparePageImageUrl( 'Old.pdf', 2, 'old.jpg' );
			lightbox.close( true );
			lightbox.open( { filename: 'New.png', imageUrl: 'new.png', layerData: { layers: [] } } );
			finish( { dataUrl: 'data:image/png;base64,old', pageCount: 11 } );
			await pending;
			expect( lightbox.pageCount ).toBe( 1 );
		} );

		it( 'preserves a fully transparent background', () => {
			lightbox.renderViewer( 'page.jpg', { layers: [], backgroundOpacity: 0 } );
			expect( lightbox.imageWrapper.querySelector( 'img' ).style.opacity ).toBe( '0' );
		} );
	} );

	describe( 'renderViewer', () => {
		it( 'should clear loading indicator', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			lightbox.renderViewer( 'http://example.com/test.jpg', { layers: [] } );

			const loading = lightbox.imageWrapper.querySelector( '.layers-lightbox-loading' );
			expect( loading ).toBeNull();
		} );

		it( 'should create image element with correct attributes', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.renderViewer( 'http://example.com/test.jpg', { layers: [] } );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			expect( img ).not.toBeNull();
			expect( img.classList.contains( 'layers-lightbox-image' ) ).toBe( true );
			expect( img.src ).toBe( 'http://example.com/test.jpg' );
		} );

		it( 'should hide image when backgroundVisible is false', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.renderViewer( 'http://example.com/test.jpg', {
				layers: [],
				backgroundVisible: false
			} );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			expect( img.style.visibility ).toBe( 'hidden' );
			expect( img.style.opacity ).toBe( '0' );
		} );

		it( 'should apply backgroundOpacity to image', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.renderViewer( 'http://example.com/test.jpg', {
				layers: [],
				backgroundVisible: true,
				backgroundOpacity: 0.7
			} );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			expect( img.style.opacity ).toBe( '0.7' );
		} );

		it( 'should default backgroundOpacity to 1', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.renderViewer( 'http://example.com/test.jpg', {
				layers: [],
				backgroundVisible: true
			} );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			expect( img.style.opacity ).toBe( '1' );
		} );
	} );

	describe( 'showError', () => {
		it( 'should display error message', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.showError( 'Test error message' );

			const error = lightbox.imageWrapper.querySelector( '.layers-lightbox-error' );
			expect( error ).not.toBeNull();
			expect( error.textContent ).toBe( 'Test error message' );
		} );

		it( 'should clear previous content', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();

			lightbox.showError( 'Error' );

			const loading = lightbox.imageWrapper.querySelector( '.layers-lightbox-loading' );
			expect( loading ).toBeNull();
		} );

		it( 'should do nothing if imageWrapper is null', () => {
			const lightbox = new LayersLightbox();
			// Don't create overlay, so imageWrapper is null/undefined

			// Should not throw
			expect( () => {
				lightbox.showError( 'Error message' );
			} ).not.toThrow();

			// imageWrapper should still be falsy (null or undefined)
			expect( lightbox.imageWrapper ).toBeUndefined();
		} );
	} );

	describe( 'handleKeyDown', () => {
		it( 'should close on Escape key', () => {
			const lightbox = new LayersLightbox();
			const closeSpy = jest.spyOn( lightbox, 'close' );

			lightbox.open( { filename: 'Test.jpg' } );

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			Object.defineProperty( event, 'preventDefault', {
				value: jest.fn()
			} );

			lightbox.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( closeSpy ).toHaveBeenCalled();
		} );

		it( 'should not close on other keys', () => {
			const lightbox = new LayersLightbox();
			const closeSpy = jest.spyOn( lightbox, 'close' );

			lightbox.open( { filename: 'Test.jpg' } );

			const event = new KeyboardEvent( 'keydown', { key: 'Enter' } );
			lightbox.handleKeyDown( event );

			// close was called once during open (to close any existing)
			// but not again for the Enter key
			expect( closeSpy ).toHaveBeenCalledTimes( 0 );
		} );
	} );

	describe( 'handleClick', () => {
		it( 'should close when clicking overlay background', () => {
			const lightbox = new LayersLightbox();
			const closeSpy = jest.spyOn( lightbox, 'close' );

			lightbox.open( { filename: 'Test.jpg' } );

			const event = { target: lightbox.overlay };
			lightbox.handleClick( event );

			expect( closeSpy ).toHaveBeenCalled();
		} );

		it( 'should not close when clicking container content', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Test.jpg' } );

			const closeSpy = jest.spyOn( lightbox, 'close' );

			const event = { target: lightbox.container };
			lightbox.handleClick( event );

			expect( closeSpy ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'close', () => {
		it( 'should do nothing if not open', () => {
			const lightbox = new LayersLightbox();

			// Should not throw
			lightbox.close();

			expect( lightbox.isOpen ).toBe( false );
		} );

		it( 'should destroy viewer if present', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Test.jpg' } );
			lightbox.viewer = mockViewer;

			lightbox.close();

			expect( mockViewer.destroy ).toHaveBeenCalled();
		} );

		it( 'should remove keydown event listener', () => {
			const lightbox = new LayersLightbox();
			const removeEventListenerSpy = jest.spyOn( document, 'removeEventListener' );

			lightbox.open( { filename: 'Test.jpg' } );
			const handler = lightbox.boundKeyHandler;

			lightbox.close();

			expect( removeEventListenerSpy ).toHaveBeenCalledWith( 'keydown', handler );

			removeEventListenerSpy.mockRestore();
		} );

		it( 'should remove visible class for animation', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );
			lightbox.close();

			expect( lightbox.overlay.classList.contains( 'layers-lightbox-visible' ) ).toBe( false );
		} );

		it( 'should set isOpen to false', () => {
			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );
			expect( lightbox.isOpen ).toBe( true );

			lightbox.close();
			expect( lightbox.isOpen ).toBe( false );
		} );

		it.each( [ true, false ] )( 'retires the dialog but keeps its backdrop during fade (opener: %s)', ( present ) => {
			jest.useFakeTimers();
			const lightbox = new LayersLightbox();
			const opener = document.createElement( 'button' );
			document.body.appendChild( opener );
			try {
				lightbox.open( { filename: 'First.jpg', opener } );
				const overlay = lightbox.overlay;
				const close = overlay.querySelector( '.layers-lightbox-close' );
				const action = jest.fn();
				close.addEventListener( 'click', action );
				if ( !present ) {
					opener.remove();
				}
				lightbox.close();

				expect( overlay.isConnected ).toBe( true );
				expect( overlay.hasAttribute( 'role' ) ).toBe( false );
				expect( overlay.hasAttribute( 'aria-modal' ) ).toBe( false );
				expect( overlay.hasAttribute( 'aria-label' ) ).toBe( false );
				expect( overlay.hasAttribute( 'inert' ) ).toBe( false );
				for ( const child of overlay.children ) {
					expect( child.hasAttribute( 'inert' ) ).toBe( true );
				}
				if ( present ) {
					expect( document.activeElement ).toBe( opener );
				}
				expect( overlay.dispatchEvent( new Event( 'pointerdown', { cancelable: true } ) ) ).toBe( false );
				close.click();
				expect( action ).not.toHaveBeenCalled();
				jest.advanceTimersByTime( 300 );
				expect( overlay.isConnected ).toBe( false );
			} finally {
				jest.runOnlyPendingTimers();
				jest.useRealTimers();
				opener.remove();
			}
		} );

		it( 'keeps the new viewer and scroll lock when reopened during a fade', () => {
			jest.useFakeTimers();
			const lightbox = new LayersLightbox();
			try {
				lightbox.open( { filename: 'First.jpg' } );
				const first = lightbox.overlay;
				lightbox.close();
				jest.advanceTimersByTime( 150 );
				expect( first.isConnected ).toBe( true );

				lightbox.open( { filename: 'Second.jpg' } );
				const second = lightbox.overlay;
				jest.advanceTimersByTime( 300 );
				expect( first.isConnected ).toBe( false );
				expect( second.isConnected ).toBe( true );
				expect( lightbox.overlay ).toBe( second );
				expect( document.body.style.overflow ).toBe( 'hidden' );

				lightbox.close( true );
				expect( second.isConnected ).toBe( false );
				expect( lightbox.overlay ).toBeNull();
				expect( lightbox.closeTimeoutId ).toBeNull();
				expect( document.body.style.overflow ).toBe( '' );
			} finally {
				lightbox.close( true );
				jest.useRealTimers();
			}
		} );

		it( 'should restore body scroll after animation', async () => {
			jest.useFakeTimers();

			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Test.jpg' } );

			expect( document.body.style.overflow ).toBe( 'hidden' );

			lightbox.close();

			jest.advanceTimersByTime( 300 );

			expect( document.body.style.overflow ).toBe( '' );

			jest.useRealTimers();
		} );

		it.each( [ true, false ] )( 'restores existing body overflow declarations on close (immediate: %s)', ( immediate ) => {
			jest.useFakeTimers();
			const bodyStyle = document.body.style;
			const lightbox = new LayersLightbox();
			try {
				bodyStyle.setProperty( 'overflow-x', 'clip' );
				bodyStyle.setProperty( 'overflow-y', 'scroll', 'important' );
				lightbox.open( { filename: 'Test.jpg' } );
				bodyStyle.color = 'red';
				lightbox.close( immediate );
				jest.advanceTimersByTime( 300 );
				expect( bodyStyle.getPropertyValue( 'overflow-x' ) ).toBe( 'clip' );
				expect( bodyStyle.getPropertyValue( 'overflow-y' ) ).toBe( 'scroll' );
				expect( bodyStyle.getPropertyPriority( 'overflow-y' ) ).toBe( 'important' );
				expect( bodyStyle.color ).toBe( 'red' );
			} finally {
				lightbox.close( true );
				bodyStyle.removeProperty( 'overflow-x' );
				bodyStyle.removeProperty( 'overflow-y' );
				bodyStyle.removeProperty( 'color' );
				jest.useRealTimers();
			}
		} );

		it( 'keeps the original overflow through a viewer reopen during the fade', () => {
			jest.useFakeTimers();
			const bodyStyle = document.body.style;
			const lightbox = new LayersLightbox();
			try {
				bodyStyle.setProperty( 'overflow', 'scroll', 'important' );
				lightbox.open( { filename: 'First.jpg' } );
				lightbox.close();
				lightbox.open( { filename: 'Second.jpg' } );
				jest.advanceTimersByTime( 300 );
				expect( bodyStyle.overflow ).toBe( 'hidden' );
				lightbox.close( true );
				expect( bodyStyle.overflow ).toBe( 'scroll' );
				expect( bodyStyle.getPropertyPriority( 'overflow' ) ).toBe( 'important' );
			} finally {
				lightbox.close( true );
				bodyStyle.removeProperty( 'overflow' );
				jest.useRealTimers();
			}
		} );

		it( 'should remove overlay from DOM after animation', async () => {
			jest.useFakeTimers();

			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Test.jpg' } );

			const overlay = lightbox.overlay;
			expect( document.body.contains( overlay ) ).toBe( true );

			lightbox.close();
			jest.advanceTimersByTime( 300 );

			expect( document.body.contains( overlay ) ).toBe( false );

			jest.useRealTimers();
		} );
	} );

	describe( 'initializeTriggers', () => {
		beforeEach( () => {
			// Clear any existing triggers
			document.querySelectorAll( '.layers-lightbox-trigger' ).forEach( ( el ) => {
				el.parentNode.removeChild( el );
			} );

			// Mock API for trigger tests
			mockApi.get.mockResolvedValue( {
				layersinfo: {
					layerset: {
						data: { layers: [] },
						baseWidth: 800,
						baseHeight: 600
					}
				}
			} );
		} );

		it( 'should find and initialize trigger elements', () => {
			const trigger = document.createElement( 'a' );
			trigger.className = 'layers-lightbox-trigger';
			trigger.href = '/wiki/File:Test.jpg';
			document.body.appendChild( trigger );

			const lightbox = new LayersLightbox();
			lightbox.initializeTriggers();

			expect( trigger.dataset.layersLightboxInit ).toBe( 'true' );

			trigger.parentNode.removeChild( trigger );
		} );

		it( 'should not re-initialize already initialized triggers', () => {
			const trigger = document.createElement( 'a' );
			trigger.className = 'layers-lightbox-trigger';
			trigger.href = '/wiki/File:Test.jpg';
			trigger.dataset.layersLightboxInit = 'true';
			document.body.appendChild( trigger );

			const addEventListenerSpy = jest.spyOn( trigger, 'addEventListener' );

			const lightbox = new LayersLightbox();
			lightbox.initializeTriggers();

			expect( addEventListenerSpy ).not.toHaveBeenCalled();

			trigger.parentNode.removeChild( trigger );
		} );

		it( 'should open lightbox on trigger click', () => {
			const trigger = document.createElement( 'a' );
			trigger.className = 'layers-lightbox-trigger';
			trigger.href = '/wiki/File:TestImage.jpg';
			document.body.appendChild( trigger );

			const lightbox = new LayersLightbox();
			lightbox.initializeTriggers();

			// Trigger the click
			trigger.click();

			// The lightbox should be open
			expect( lightbox.isOpen ).toBe( true );
			expect( lightbox.overlay ).not.toBeNull();

			lightbox.close();
			trigger.parentNode.removeChild( trigger );
		} );

		it( 'should extract setName from data attribute', () => {
			const trigger = document.createElement( 'a' );
			trigger.className = 'layers-lightbox-trigger';
			trigger.href = '/wiki/File:Test.jpg';
			trigger.dataset.layersSetname = 'anatomy';
			document.body.appendChild( trigger );

			const lightbox = new LayersLightbox();
			lightbox.initializeTriggers();

			trigger.click();

			// Verify API was called with setname
			expect( mockApi.get ).toHaveBeenCalledWith(
				expect.objectContaining( {
					setname: 'anatomy'
				} )
			);

			lightbox.close();
			trigger.parentNode.removeChild( trigger );
		} );

		it( 'should extract inline layer data from img element', () => {
			const trigger = document.createElement( 'a' );
			trigger.className = 'layers-lightbox-trigger';
			trigger.href = '/wiki/File:Test.jpg';

			const img = document.createElement( 'img' );
			const layerData = { layers: [ { id: 'test' } ] };
			img.setAttribute( 'data-layer-data', JSON.stringify( layerData ) );
			trigger.appendChild( img );

			document.body.appendChild( trigger );

			const lightbox = new LayersLightbox();
			jest.spyOn( lightbox, 'renderViewer' );
			lightbox.initializeTriggers();

			trigger.click();

			// Should render directly without API call when layer data is provided
			// Note: needs imageUrl too to skip API, so API will still be called
			expect( lightbox.isOpen ).toBe( true );

			lightbox.close();
			trigger.parentNode.removeChild( trigger );
		} );

		it( 'should not open if no filename can be extracted', () => {
			const trigger = document.createElement( 'div' );
			trigger.className = 'layers-lightbox-trigger';
			document.body.appendChild( trigger );

			const lightbox = new LayersLightbox();
			lightbox.initializeTriggers();

			trigger.click();

			// Should not open since no filename was extracted
			expect( lightbox.isOpen ).toBe( false );

			trigger.parentNode.removeChild( trigger );
		} );
	} );

	describe( 'extractFilenameFromTrigger', () => {
		it( 'should extract filename from File: URL', () => {
			const trigger = document.createElement( 'a' );
			trigger.href = '/wiki/File:Test_Image.jpg';

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBe( 'Test Image.jpg' );
		} );

		it( 'should handle URL-encoded filenames', () => {
			const trigger = document.createElement( 'a' );
			trigger.href = '/wiki/File:Test%20Image%20With%20Spaces.jpg';

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBe( 'Test Image With Spaces.jpg' );
		} );

		it( 'should use data-layers-filename attribute', () => {
			const trigger = document.createElement( 'a' );
			trigger.dataset.layersFilename = 'DataAttributeImage.jpg';

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBe( 'DataAttributeImage.jpg' );
		} );

		it( 'should extract from child image src', () => {
			const trigger = document.createElement( 'a' );
			const img = document.createElement( 'img' );
			img.src = 'http://example.com/images/thumb/TestImage.jpg';
			trigger.appendChild( img );

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBe( 'TestImage.jpg' );
		} );

		it( 'should strip thumbnail prefix from image src', () => {
			const trigger = document.createElement( 'a' );
			const img = document.createElement( 'img' );
			img.src = 'http://example.com/images/thumb/220px-TestImage.jpg';
			trigger.appendChild( img );

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBe( 'TestImage.jpg' );
		} );

		it( 'should return null when no filename found', () => {
			const trigger = document.createElement( 'div' );

			const lightbox = new LayersLightbox();
			const filename = lightbox.extractFilenameFromTrigger( trigger );

			expect( filename ).toBeNull();
		} );

		// Regression: the href matcher only accepted a pretty path, so on a wiki
		// serving /index.php?title=… - and on every link the overlay builds for a
		// named set, which carries query parameters - extraction fell through to
		// the thumbnail name. For a raster image that coincidentally worked; for a
		// PDF it yielded "page1-500px-Doc.pdf.jpg" and the API answered
		// filenotfound, so a layered PDF could not be opened at all.
		it( 'should extract the filename from a query-style File: URL', () => {
			const trigger = document.createElement( 'a' );
			trigger.setAttribute( 'href', '/index.php?title=File:Somepdf.pdf&layerset=001' );

			const lightbox = new LayersLightbox();

			expect( lightbox.extractFilenameFromTrigger( trigger ) ).toBe( 'Somepdf.pdf' );
		} );

		it( 'should extract the filename from a localised namespace prefix', () => {
			const trigger = document.createElement( 'a' );
			trigger.setAttribute( 'href', '/index.php?title=Datei:Beispiel_Bild.jpg&layerset=on' );

			const lightbox = new LayersLightbox();

			expect( lightbox.extractFilenameFromTrigger( trigger ) ).toBe( 'Beispiel Bild.jpg' );
		} );

		it( 'should not mistake an ordinary article link for a file', () => {
			const trigger = document.createElement( 'a' );
			trigger.setAttribute( 'href', '/index.php?title=Help:Contents' );

			const lightbox = new LayersLightbox();

			expect( lightbox.extractFilenameFromTrigger( trigger ) ).toBeNull();
		} );

		it( 'should strip multi-page thumbnail prefixes from image src', () => {
			const cases = [
				[ 'page1-500px-Somepdf.pdf.jpg', 'Somepdf.pdf.jpg' ],
				[ 'lossy-page3-800px-Scan.tiff.jpg', 'Scan.tiff.jpg' ],
				[ 'lossless-page2-120px-Scan.tiff.png', 'Scan.tiff.png' ]
			];
			const lightbox = new LayersLightbox();

			for ( const [ thumb, expected ] of cases ) {
				const trigger = document.createElement( 'a' );
				const img = document.createElement( 'img' );
				img.src = 'http://example.com/images/thumb/' + thumb;
				trigger.appendChild( img );

				expect( lightbox.extractFilenameFromTrigger( trigger ) ).toBe( expected );
			}
		} );
	} );

	describe( 'singleton', () => {
		it( 'should export singleton to window.Layers.lightbox', () => {
			expect( window.Layers.lightbox ).toBeDefined();
			expect( window.Layers.lightbox ).toBeInstanceOf( LayersLightbox );
		} );

		it( 'should export class to window.Layers.Viewer.Lightbox', () => {
			expect( window.Layers.Viewer.Lightbox ).toBe( LayersLightbox );
		} );
	} );

	describe( 'image load handling', () => {
		it( 'should show error on image load failure', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.isOpen = true;

			lightbox.renderViewer( 'http://example.com/nonexistent.jpg', { layers: [] } );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			const errorSpy = jest.spyOn( lightbox, 'showError' );

			// Trigger error
			img.onerror();

			expect( errorSpy ).toHaveBeenCalledWith( 'msg:layers-lightbox-image-load-failed' );
		} );

		it( 'should create viewer on successful image load', () => {
			// Mock LayersViewer class
			const mockViewer = { render: jest.fn() };
			const MockLayersViewer = jest.fn( () => mockViewer );
			window.Layers = window.Layers || {};
			window.Layers.Viewer = window.Layers.Viewer || {};
			window.Layers.Viewer.LayersViewer = MockLayersViewer;

			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			const layerData = { layers: [ { id: 'test-layer', type: 'rectangle' } ] };
			lightbox.renderViewer( 'http://example.com/test.jpg', layerData );

			const img = lightbox.imageWrapper.querySelector( 'img' );

			// Simulate image load with dimensions
			Object.defineProperty( img, 'naturalWidth', { value: 800, configurable: true } );
			Object.defineProperty( img, 'naturalHeight', { value: 600, configurable: true } );
			lightbox.isOpen = true;
			img.onload();

			// Should have created a viewer
			expect( MockLayersViewer ).toHaveBeenCalled();
			expect( lightbox.viewer ).toBe( mockViewer );

			delete window.Layers.Viewer.LayersViewer;
		} );

		it( 'should set baseWidth/baseHeight from image if not provided', () => {
			const mockViewer = {};
			const MockLayersViewer = jest.fn( () => mockViewer );
			window.Layers = window.Layers || {};
			window.Layers.Viewer = window.Layers.Viewer || {};
			window.Layers.Viewer.LayersViewer = MockLayersViewer;

			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			// Layer data without baseWidth/baseHeight
			const layerData = { layers: [] };
			lightbox.renderViewer( 'http://example.com/test.jpg', layerData );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			Object.defineProperty( img, 'naturalWidth', { value: 1024, configurable: true } );
			Object.defineProperty( img, 'naturalHeight', { value: 768, configurable: true } );
			lightbox.isOpen = true;
			img.onload();

			// Should have been called with updated layerData
			expect( MockLayersViewer ).toHaveBeenCalled();
			const callArgs = MockLayersViewer.mock.calls[ 0 ][ 0 ];
			expect( callArgs.layerData.baseWidth ).toBe( 1024 );
			expect( callArgs.layerData.baseHeight ).toBe( 768 );

			delete window.Layers.Viewer.LayersViewer;
		} );

		it( 'should handle missing LayersViewer class gracefully', () => {
			// Remove LayersViewer
			const originalViewer = window.Layers && window.Layers.Viewer;
			if ( window.Layers ) {
				delete window.Layers.Viewer;
			}

			const lightbox = new LayersLightbox( { debug: true } );
			lightbox.createOverlay();

			const layerData = { layers: [] };
			lightbox.renderViewer( 'http://example.com/test.jpg', layerData );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			Object.defineProperty( img, 'naturalWidth', { value: 800, configurable: true } );
			Object.defineProperty( img, 'naturalHeight', { value: 600, configurable: true } );

			// Should not throw
			expect( () => {
				img.onload();
			} ).not.toThrow();

			// Viewer should not be set
			expect( lightbox.viewer ).toBeNull();

			// Restore
			if ( window.Layers && originalViewer ) {
				window.Layers.Viewer = originalViewer;
			}
		} );
	} );

	describe( 'API unavailable handling', () => {
		it( 'should show error when mw.Api is not available', () => {
			const originalApi = mw.Api;
			delete mw.Api;

			const lightbox = new LayersLightbox();
			lightbox.createOverlay();
			lightbox.showLoading();
			const errorSpy = jest.spyOn( lightbox, 'showError' );

			lightbox.fetchAndRender( 'Test.jpg', null );

			expect( errorSpy ).toHaveBeenCalledWith( 'API not available' );

			mw.Api = originalApi;
		} );
	} );
} );

describe( 'LayersLightbox edge cases', () => {
	describe( 'multiple rapid opens', () => {
		it( 'should handle rapid open/close cycles', () => {
			jest.useFakeTimers();
			const lightbox = new LayersLightbox();
			lightbox.fetchAndRender = jest.fn();
			const overlays = () => document.querySelectorAll( '.layers-lightbox-overlay' );
			try {
				for ( let i = 0; i < 5; i++ ) {
					lightbox.open( { filename: `Test${ i }.jpg` } );
					expect( overlays() ).toHaveLength( 1 );
					lightbox.close();
					jest.advanceTimersByTime( 60 );
				}
				jest.advanceTimersByTime( 400 );
				expect( lightbox.isOpen ).toBe( false );
				expect( overlays() ).toHaveLength( 0 );
			} finally {
				lightbox.close( true );
				jest.useRealTimers();
			}
		} );
	} );

	describe( 'DOM cleanup', () => {
		it( 'should not leave orphaned elements after close', async () => {
			jest.useFakeTimers();

			const lightbox = new LayersLightbox();

			lightbox.open( { filename: 'Test.jpg' } );
			lightbox.close();

			jest.advanceTimersByTime( 300 );

			const overlays = document.querySelectorAll( '.layers-lightbox-overlay' );
			expect( overlays.length ).toBe( 0 );

			jest.useRealTimers();
		} );
	} );

	describe( 'viewer cleanup', () => {
		it( 'should handle viewer without destroy method', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Test.jpg' } );
			lightbox.viewer = { someMethod: jest.fn() }; // No destroy method

			// Should not throw
			expect( () => lightbox.close() ).not.toThrow();
		} );
	} );

	describe( 'i18n alt text', () => {
		it( 'should use mw.message for image alt text instead of hardcoded string', () => {
			const lightbox = new LayersLightbox();
			lightbox.createOverlay();

			lightbox.renderViewer( 'http://example.com/test.jpg', { layers: [] } );

			const img = lightbox.imageWrapper.querySelector( 'img' );
			expect( img ).not.toBeNull();
			// mw.message returns {text: () => 'msg:key'} in our mock
			expect( img.alt ).toBe( 'msg:layers-lightbox-alt' );
			expect( mw.message ).toHaveBeenCalledWith( 'layers-lightbox-alt' );
		} );
	} );

	describe( 'PDF rendering path', () => {
		it( 'flags PDF filenames on open()', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			expect( lightbox.isPdf ).toBe( true );
		} );

		it( 'does not flag image filenames on open()', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Photo.JPG' } );
			expect( lightbox.isPdf ).toBe( false );
		} );

		it( 'preparePageImageUrl returns the fallback for non-PDF files', async () => {
			const lightbox = new LayersLightbox();
			lightbox.isPdf = false;
			const url = await lightbox.preparePageImageUrl( 'x.jpg', 1, 'server.jpg' );
			expect( url ).toBe( 'server.jpg' );
		} );

		// The reader must never wait on pdf.js. A stalled render used to hold the
		// spinner for the full 30-second timeout while the server raster - already
		// fetched, already good enough - sat unused.
		//
		// open() kicks off its own API chain and renders once; these cases care
		// only about what renderPageImage does, so let that settle before spying.
		const settled = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

		it( 'renderPageImage shows the server image before pdf.js is consulted', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			await settled();
			lightbox.renderViewer = jest.fn();
			lightbox.updateToolbar = jest.fn();
			// A render that never settles, i.e. the stall being defended against.
			lightbox.preparePageImageUrl = jest.fn( () => new Promise( () => {} ) );

			lightbox.renderPageImage( 'Doc.pdf', 'server.jpg', { layers: [] } );

			expect( lightbox.renderViewer ).toHaveBeenCalledWith(
				'server.jpg', expect.anything()
			);
		} );

		it( 'renderPageImage upgrades to the pdf.js render when it arrives', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			await settled();
			lightbox.renderViewer = jest.fn();
			lightbox.updateToolbar = jest.fn();
			lightbox.preparePageImageUrl = jest.fn(
				() => Promise.resolve( 'data:image/png;base64,CRISP' )
			);

			await lightbox.renderPageImage( 'Doc.pdf', 'server.jpg', { layers: [] } );

			expect( lightbox.renderViewer ).toHaveBeenNthCalledWith(
				1, 'server.jpg', expect.anything()
			);
			expect( lightbox.renderViewer ).toHaveBeenNthCalledWith(
				2, 'data:image/png;base64,CRISP', expect.anything()
			);
		} );

		it( 'renderPageImage does not re-render when pdf.js returns the fallback', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			await settled();
			lightbox.renderViewer = jest.fn();
			lightbox.updateToolbar = jest.fn();
			lightbox.preparePageImageUrl = jest.fn( () => Promise.resolve( 'server.jpg' ) );

			await lightbox.renderPageImage( 'Doc.pdf', 'server.jpg', { layers: [] } );

			expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'renderPageImage discards an upgrade for a page already navigated away from', async () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			await settled();
			lightbox.currentPage = 1;
			lightbox.renderViewer = jest.fn();
			lightbox.updateToolbar = jest.fn();
			lightbox.preparePageImageUrl = jest.fn( () => {
				// The reader turns the page while pdf.js is still working.
				lightbox.currentPage = 2;
				return Promise.resolve( 'data:image/png;base64,STALE' );
			} );

			await lightbox.renderPageImage( 'Doc.pdf', 'server.jpg', { layers: [] } );

			expect( lightbox.renderViewer ).toHaveBeenCalledTimes( 1 );
			expect( lightbox.renderViewer ).not.toHaveBeenCalledWith(
				'data:image/png;base64,STALE', expect.anything()
			);
		} );

		it( 'renderViewer releases the previous viewer before building a new one', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			const destroy = jest.fn();
			lightbox.viewer = { destroy };

			lightbox.renderViewer( 'server.jpg', {
				layers: [], backgroundVisible: true, backgroundOpacity: 1
			} );

			expect( destroy ).toHaveBeenCalled();
		} );

		it( 'preparePageImageUrl returns the fallback when no renderer is available', async () => {
			const lightbox = new LayersLightbox();
			lightbox.isPdf = true;
			lightbox._pdfRendererResolved = true;
			lightbox.pdfRenderer = null;
			const url = await lightbox.preparePageImageUrl( 'x.pdf', 1, 'server.jpg' );
			expect( url ).toBe( 'server.jpg' );
		} );

		it( 'preparePageImageUrl uses the pdf.js data URL and updates pageCount', async () => {
			const lightbox = new LayersLightbox();
			lightbox.isPdf = true;
			lightbox.pageCount = 1;
			lightbox._pdfRendererResolved = true;
			lightbox.pdfRenderer = {
				isAvailable: () => true,
				renderPage: jest.fn( () => Promise.resolve( {
					dataUrl: 'data:image/png;base64,pdf',
					width: 1600,
					height: 1200,
					pageCount: 5
				} ) )
			};
			const url = await lightbox.preparePageImageUrl( 'x.pdf', 2, 'server.jpg' );
			expect( url ).toBe( 'data:image/png;base64,pdf' );
			expect( lightbox.pageCount ).toBe( 5 );
			expect( lightbox.pdfRenderer.renderPage ).toHaveBeenCalled();
		} );

		it( 'preparePageImageUrl falls back to the server image on render failure', async () => {
			const lightbox = new LayersLightbox();
			lightbox.isPdf = true;
			lightbox._pdfRendererResolved = true;
			lightbox.pdfRenderer = {
				isAvailable: () => true,
				renderPage: jest.fn( () => Promise.reject( new Error( 'boom' ) ) )
			};
			const url = await lightbox.preparePageImageUrl( 'x.pdf', 1, 'server.jpg' );
			expect( url ).toBe( 'server.jpg' );
		} );

		it( 'close() destroys the pdf renderer and clears resolution state', () => {
			const lightbox = new LayersLightbox();
			lightbox.open( { filename: 'Doc.pdf' } );
			const destroy = jest.fn();
			lightbox.pdfRenderer = { destroy: destroy };
			lightbox._pdfRendererResolved = true;
			lightbox.close();
			expect( destroy ).toHaveBeenCalled();
			expect( lightbox.pdfRenderer ).toBeNull();
			expect( lightbox._pdfRendererResolved ).toBe( false );
		} );
	} );

	describe( 'isSameOriginUrl', () => {
		it( 'should treat relative URLs as same-origin', () => {
			const lightbox = new LayersLightbox();
			expect( lightbox.isSameOriginUrl( '/images/a.jpg' ) ).toBe( true );
		} );

		it( 'should treat an absolute URL on this origin as same-origin', () => {
			const lightbox = new LayersLightbox();
			expect( lightbox.isSameOriginUrl( window.location.origin + '/x.jpg' ) ).toBe( true );
		} );

		it( 'should detect a cross-origin URL', () => {
			const lightbox = new LayersLightbox();
			expect( lightbox.isSameOriginUrl( 'https://upload.wikimedia.org/x.jpg' ) ).toBe( false );
		} );

		it( 'should fall back to same-origin for an unparseable URL', () => {
			const lightbox = new LayersLightbox();
			const originalUrl = global.URL;
			global.URL = function () {
				throw new Error( 'nope' );
			};
			expect( lightbox.isSameOriginUrl( ':::' ) ).toBe( true );
			global.URL = originalUrl;
		} );
	} );

	describe( 'flattenPage cross-origin handling', () => {
		/**
		 * Capture the Image instances flattenPage creates.
		 *
		 * @return {Object[]} Created fake images
		 */
		function captureImages() {
			const created = [];
			global.Image = function () {
				const img = {
					onload: null,
					onerror: null,
					naturalWidth: 10,
					naturalHeight: 10,
					removeAttribute: jest.fn( function () {
						delete this.crossOrigin;
					} )
				};
				let src = '';
				Object.defineProperty( img, 'src', {
					get: () => src,
					set: ( v ) => {
						src = v;
						created.push( { crossOrigin: img.crossOrigin, src: v } );
					}
				} );
				created.img = img;
				return img;
			};
			return created;
		}

		let originalImage;

		beforeEach( () => {
			originalImage = global.Image;
			// flattenPage returns early unless a viewer class is resolvable.
			window.Layers.Viewer.LayersViewer = MockLayersViewer;
		} );

		afterEach( () => {
			global.Image = originalImage;
		} );

		it.each( [
			[ 'image', 'image/png', true ],
			[ 'slide', 'image/png', false ],
			[ 'pdf', 'image/png', false ],
			[ 'image', 'image/jpeg', false ],
			[ 'image', undefined, false ]
		] )( 'preserves alpha only when saving a single image (%s, %s)', async ( kind, type, expected ) => {
			const created = captureImages();
			const lightbox = new LayersLightbox();
			lightbox.isSlide = kind === 'slide';
			lightbox.isPdf = kind === 'pdf';
			MockLayersViewer.mockImplementationOnce( () => ( { renderFlattenedAsync: async () => null } ) );
			const result = lightbox.flattenPage( '/images/sample.png', { layers: [] }, type );
			created.img.onload();
			await result;
			expect( MockLayersViewer ).toHaveBeenCalledWith( expect.objectContaining( {
				preserveImageAlpha: expected
			} ) );
		} );

		it( 'should request CORS for a cross-origin image so the canvas is not tainted', () => {
			const created = captureImages();
			const lightbox = new LayersLightbox();

			lightbox.flattenPage( 'https://upload.wikimedia.org/x.jpg', { layers: [] } );

			expect( created[ 0 ].crossOrigin ).toBe( 'anonymous' );
		} );

		it( 'should not request CORS for a same-origin image', () => {
			const created = captureImages();
			const lightbox = new LayersLightbox();

			lightbox.flattenPage( '/images/x.jpg', { layers: [] } );

			expect( created[ 0 ].crossOrigin ).toBeUndefined();
		} );

		it( 'should retry without CORS when the remote sends no CORS headers', () => {
			const created = captureImages();
			const lightbox = new LayersLightbox();

			lightbox.flattenPage( 'https://upload.wikimedia.org/x.jpg', { layers: [] } );
			created.img.onerror();

			expect( created ).toHaveLength( 2 );
			expect( created[ 1 ].crossOrigin ).toBeUndefined();
		} );

		it( 'should give up after the retry also fails', () => {
			const created = captureImages();
			const lightbox = new LayersLightbox();

			const result = lightbox.flattenPage( 'https://upload.wikimedia.org/x.jpg', { layers: [] } );
			created.img.onerror();
			created.img.onerror();

			return result.then( ( value ) => {
				expect( value ).toBeNull();
			} );
		} );
	} );
} );
