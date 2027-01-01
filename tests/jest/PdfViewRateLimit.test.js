'use strict';

const PdfRenderer = require( '../../resources/ext.layers/viewer/PdfRenderer.js' );
require( '../../resources/ext.layers/viewer/LayersLightbox.js' );

const savedUrl = '/custom-rest/layers/v0/pdf?revid=42';
const rateLimited = 'layers-pdf-view-rate-limited';
const unavailable = 'layers-page-history-render-failed';
const httpError = status => Object.assign( new Error( 'PDF response failed' ), {
	name: 'UnexpectedResponseException', status
} );

describe( 'Saved PDF viewing limit message', () => {
	let lightbox;
	let originalMessage;

	beforeEach( () => {
		originalMessage = mw.message;
		mw.message = jest.fn( key => ( {
			exists: () => true, text: () => key
		} ) );
		lightbox = new window.Layers.Viewer.Lightbox();
	} );

	afterEach( () => {
		lightbox.close( true );
		mw.message = originalMessage;
		jest.restoreAllMocks();
	} );

	function savedPdf( load ) {
		return {
			bundle: { surface: { kind: 'pdf' } },
			read: jest.fn().mockResolvedValue( { initialPage: 2, pageCount: 3 } ),
			loadPage: jest.fn( load ),
			dispose: jest.fn()
		};
	}

	function transport( url, error, exactVersion = true ) {
		const getDocument = jest.fn( () => ( { promise: Promise.reject( error ) } ) );
		const renderer = new PdfRenderer( { pdfjsLib: { getDocument } } );
		return { getDocument, pageOwned: savedPdf( () => renderer.getDocument( url, { exactVersion } ) ) };
	}

	it( 'announces the localized saved PDF 429 once and waits for the existing close action', async () => {
		const { getDocument, pageOwned } = transport( savedUrl, httpError( 429 ) );
		const opener = document.createElement( 'button' );
		document.body.append( opener );
		opener.focus();
		try {
			lightbox.open( { filename: 'Saved.pdf', pageOwned, opener } );
			await lightbox._loadPromise;
			expect( lightbox.overlay.querySelector( '[role=alert]' ).textContent ).toBe( rateLimited );
			expect( lightbox.overlay.querySelectorAll( '[role=alert]' ) ).toHaveLength( 1 );
			expect( getDocument ).toHaveBeenCalledTimes( 1 );
			expect( pageOwned.loadPage ).toHaveBeenCalledTimes( 1 );
			expect( lightbox.overlay.contains( document.activeElement ) ).toBe( true );
			lightbox.close( true );
			expect( document.activeElement ).toBe( opener );
		} finally {
			opener.remove();
		}
	} );

	it.each( [
		[ 'missing PDF', savedUrl, httpError( 404 ), true ],
		[ 'permission denied', savedUrl, httpError( 403 ), true ],
		[ 'missing status', savedUrl, httpError( undefined ), true ],
		[ 'exception text', savedUrl, new Error( 'Unexpected server response (429)' ), true ],
		[ 'creation route', '/rest.php/layers/v0/pdf/creation', httpError( 429 ), true ],
		[ 'regular PDF transport', savedUrl, httpError( 429 ), false ]
	] )( 'keeps the generic error for %s', async ( label, url, error, exactVersion ) => {
		const { pageOwned } = transport( url, error, exactVersion );
		lightbox.open( { filename: 'Saved.pdf', pageOwned } );
		await lightbox._loadPromise;
		expect( lightbox.overlay.querySelector( '.layers-lightbox-error' ).textContent ).toBe( unavailable );
		// Ordinary PDF failures are now also announced, while keeping their own message.
		expect( lightbox.overlay.querySelector( '[role=alert]' ).textContent ).toBe( unavailable );
		expect( lightbox.overlay.querySelectorAll( '[role=alert]' ) ).toHaveLength( 1 );
	} );

	it( 'keeps the generic error when the metadata request returns a 429', async () => {
		const pageOwned = savedPdf();
		pageOwned.read.mockRejectedValue( httpError( 429 ) );
		lightbox.open( { filename: 'Saved.pdf', pageOwned } );
		await lightbox._loadPromise;
		expect( pageOwned.loadPage ).not.toHaveBeenCalled();
		expect( lightbox.overlay.querySelector( '.layers-lightbox-error' ).textContent ).toBe( unavailable );
	} );

	it( 'ignores a saved PDF 429 received after another viewer opens', async () => {
		let refuse;
		const renderer = new PdfRenderer( { pdfjsLib: { getDocument: () => ( {
			promise: new Promise( ( resolve, reject ) => { refuse = reject; } )
		} ) } } );
		const first = savedPdf( () => renderer.getDocument( savedUrl, { exactVersion: true } ) );
		lightbox.open( { filename: 'First.pdf', pageOwned: first } );
		const oldLoad = lightbox._loadPromise;
		await Promise.resolve();
		await Promise.resolve();
		const next = savedPdf( () => Promise.resolve( { imageUrl: '/page.png', layerData: { layers: [] } } ) );
		const render = jest.spyOn( lightbox, 'renderViewer' ).mockImplementation( () => {} );
		lightbox.open( { filename: 'Second.pdf', pageOwned: next } );
		await lightbox._loadPromise;
		const error = httpError( 429 );
		refuse( error );
		await oldLoad;
		expect( PdfRenderer.isSavedPdfRateLimit( error ) ).toBe( true );
		expect( render ).toHaveBeenCalledTimes( 1 );
		expect( lightbox.overlay.querySelector( '.layers-lightbox-error' ) ).toBeNull();
	} );
} );
