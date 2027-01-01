'use strict';

const { load } = require( '../../resources/ext.layers/viewer/ArchivedPdfPreview.js' );
const PageOwnedViewerAdapter = require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
const LegacyRowViewerAdapter = require( '../../resources/ext.layers/viewer/LegacyRowViewerAdapter.js' );
const Overlay = require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
const PageOwnedViewerIntent = require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
const { editUrlForPage } = require( '../../resources/ext.layers/viewer/PageOwnedPdfPageBootstrap.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers.shared/LayerDataNormalizer.js' );

const owner = 'Synthetic page';
const revisionId = 42;
const binding = 'v1:10:review';
const fileTitle = 'File:Example.pdf';
const pdfPath = '/rest.php/layers/v0/pdf?owner=Synthetic_page&revid=42&binding=v1%3A10%3Areview&archivepreview=1';
const legacyPath = '/rest.php/layers/v0/legacy-source?filename=Example.pdf&id=37&archivepreview=1';
const sha1 = 'a'.repeat( 31 );
const annotation = { id: 'arrow', type: 'arrow', x1: 1, y1: 2, x2: 20, y2: 30 };
const raster = { dataUrl: 'data:image/png;base64,VEVTVA==', width: 160, height: 200, pageCount: 3 };

function deferred() {
	let resolve;
	const promise = new Promise( finish => { resolve = finish; } );
	return { promise, resolve };
}

async function flush() {
	for ( let i = 0; i < 14; i++ ) {
		await Promise.resolve();
	}
}

function ownedBundle( page = 2 ) {
	return {
		owner: 'Synthetic_page', pageId: 10, revisionId,
		surface: {
			id: 'review', kind: 'pdf', label: 'Review',
			canvas: { width: 320, height: 400 },
			source: { fileTitle, repository: 'local', timestamp: '20260403040506', sha1, page },
			layers: [ { ...annotation } ], readingOrder: [ annotation.id ]
		},
		source: { assetUrl: pdfPath, exactVersion: true, archived: true, pageCount: 3 },
		editUrl: '/edit?mode=owner'
	};
}

function viewerForEmptyPage( bundle ) {
	return {
		owner: bundle.owner, pageId: bundle.pageId, revisionId, binding, kind: 'pdf',
		label: bundle.surface.label, initialPage: 1, targetPage: 2, pageCount: 3,
		pages: [ { page: 1, surface: bundle.surface } ],
		source: { ...bundle.source, url: pdfPath },
		display: {
			page: 2, canvas: { width: 340, height: 440 },
			source: { ...bundle.surface.source, page: 2 }
		}
	};
}

function retainedLegacy() {
	return { layersinfo: {
		layerset: { id: 37, data: { layers: [ { ...annotation } ] } },
		page: 2, pageCount: 3, baseWidth: 320, baseHeight: 400,
		sourceUrl: '/archive/exact-original.pdf', sourceAssetUrl: legacyPath, sourceSha1: sha1,
		sourceArchived: true, sourceIsCurrent: 0
	} };
}

describe( 'Archived PDF preview recovery', () => {
	let root, api, renderPage, destroy, history, releasePaint, disposeControls, observe, unobserve, disconnect;
	let visible, cleanups, previous;

	beforeEach( () => {
		previous = {
			viewer: window.Layers.Viewer, lightbox: window.Layers.lightbox,
			fetch: window.fetch, observer: window.IntersectionObserver,
			newUrl: URL.createObjectURL, revokeUrl: URL.revokeObjectURL, loader: mw.loader, api: mw.Api,
			configGet: mw.config.get
		};
		root = document.createElement( 'main' );
		document.body.append( root );
		cleanups = [];
		api = { get: jest.fn() };
		mw.Api = function () { return api; };
		mw.loader = { using: jest.fn().mockResolvedValue(), getState: () => 'ready' };
		mw.config.get = key => ( { wgPageName: owner, wgRevisionId: revisionId } )[ key ];
		window.Layers.lightbox = { open: jest.fn(), close: jest.fn(), _sessionToken: 8 };
		window.fetch = jest.fn();
		URL.createObjectURL = jest.fn( () => 'blob:test-pdf' );
		URL.revokeObjectURL = jest.fn();
		renderPage = jest.fn().mockResolvedValue( raster );
		destroy = jest.fn();
		releasePaint = jest.fn();
		disposeControls = jest.fn();
		history = {
			mount: jest.fn( () => releasePaint ),
			mountControls: jest.fn( () => disposeControls ),
			withFields: jest.fn( bundle => bundle )
		};
		window.Layers.Viewer = {
			PageOwnedViewerAdapter, LegacyRowViewerAdapter, Overlay, PageOwnedViewerIntent,
			history, pdfPageEditUrl: editUrlForPage, PageOwnedInlineLinks: { forEmbed: jest.fn() },
			PdfRenderer: function () { this.renderPage = renderPage; this.destroy = destroy; }
		};
		observe = jest.fn();
		unobserve = jest.fn();
		disconnect = jest.fn();
		window.IntersectionObserver = function ( callback ) {
			this.observe = observe;
			this.unobserve = unobserve;
			this.disconnect = disconnect;
			visible = ( target, isIntersecting = true ) => callback( [ { target, isIntersecting } ] );
		};
	} );

	afterEach( () => {
		cleanups.forEach( dispose => dispose() );
		root.remove();
		window.Layers.Viewer = previous.viewer;
		window.Layers.lightbox = previous.lightbox;
		window.fetch = previous.fetch;
		window.IntersectionObserver = previous.observer;
		URL.createObjectURL = previous.newUrl;
		URL.revokeObjectURL = previous.revokeUrl;
		mw.loader = previous.loader;
		mw.Api = previous.api;
		mw.config.get = previous.configGet;
	} );

	function markup( type = 'owned', nativeImage = false ) {
		const figure = document.createElement( 'figure' );
		figure.innerHTML = '<a href="./File:Example.pdf"></a><figcaption>Native caption</figcaption>';
		root.append( figure );
		const link = figure.querySelector( 'a' );
		const node = document.createElement( nativeImage ? 'img' : 'span' );
		node.className = 'mw-file-element';
		node.setAttribute( 'resource', './File:Example.pdf' );
		node.setAttribute( 'width', '160' );
		node.dataset.width = '800';
		node.dataset.layersPdfPreview = '1';
		if ( nativeImage ) {
			node.setAttribute( 'src', '/images/thumb/Example.pdf/current-preview.jpg' );
			node.setAttribute( 'srcset', '/images/thumb/Example.pdf/current-preview-2x.jpg 2x' );
			node.setAttribute( 'alt', 'Authored alternative' );
		} else {
			node.classList.add( 'mw-broken-media' );
			node.textContent = 'Native unavailable preview';
		}
		link.append( node );
		if ( type === 'legacy' ) {
			node.setAttribute( 'data-layer-setid', '37' );
			node.dataset.fileName = 'Example.pdf';
			node.dataset.layersPrivateSource = '1';
			node.dataset.page = '9';
		} else {
			node.dataset.layersArchiveSource = '1';
			node.dataset.layersExactBinding = '1';
			if ( type === 'empty' ) {
				node.dataset.layersPdfAnchor = binding;
				node.dataset.layersPdfRevision = revisionId;
				node.dataset.layersPdfPage = '2';
			} else {
				node.dataset.layersBinding = binding;
				node.dataset.layersRevision = revisionId;
			}
		}
		return { figure, link, node };
	}

	function start( fields = {}, preview = false ) {
		const dispose = load( root, api, owner, revisionId, fields, preview );
		cleanups.push( dispose );
		return dispose;
	}

	function respondWith( bundle = ownedBundle() ) {
		api.get.mockResolvedValueOnce( { layersread: { bindings: { [ binding ]: bundle } } } );
	}

	it( 'reads on native link focus and preserves the original occurrence until verified art paints', async () => {
		const { figure, link, node } = markup();
		const source = deferred(), decoded = deferred();
		const fields = { review: { torque: '35 Nm' } };
		api.get.mockReturnValueOnce( source.promise );
		renderPage.mockReturnValueOnce( decoded.promise );
		const dispose = start( fields );
		expect( observe ).toHaveBeenCalledWith( node );
		visible( node, false );
		expect( api.get ).not.toHaveBeenCalled();
		link.focus();
		expect( api.get ).toHaveBeenCalledWith( {
			action: 'layersread', formatversion: 2, owner, revid: revisionId, binding, controls: 1, exactsource: true
		} );
		expect( unobserve ).toHaveBeenCalledWith( node );
		expect( link.firstElementChild ).toBe( node );
		source.resolve( { layersread: { bindings: { [ binding ]: ownedBundle() } } } );
		await flush();
		expect( renderPage ).toHaveBeenCalledWith( new URL( pdfPath, window.location.href ).href, 2,
			expect.objectContaining( { exactVersion: true, expectedPageCount: 3, targetWidth: 160 } ) );
		expect( link.firstElementChild ).toBe( node );
		decoded.resolve( raster );
		await flush();
		const [ host, bundle, options ] = history.mount.mock.calls[ 0 ];
		expect( host.isConnected ).toBe( false );
		expect( host.style.width ).toBe( '160px' );
		expect( bundle.surface.layers ).toEqual( [ annotation ] );
		expect( bundle.source.url ).toBe( raster.dataUrl );
		expect( options ).toMatchObject( { label: 'Native unavailable preview', rasterizedPdf: true, waitForArt: true } );
		expect( history.withFields ).toHaveBeenCalledWith( expect.any( Object ), fields.review );
		expect( history.mountControls ).not.toHaveBeenCalled();
		options.onPaint();
		expect( link.firstElementChild ).toBe( host );
		expect( link.getAttribute( 'href' ) ).toBe( './File:Example.pdf' );
		expect( document.activeElement ).toBe( link );
		expect( figure.querySelector( 'figcaption' ).textContent ).toBe( 'Native caption' );
		expect( history.mountControls ).toHaveBeenCalledWith( host, expect.objectContaining( { source: ownedBundle().source } ),
			binding, fields, api, false, false, { requireArchivedPdf: true, targetPage: undefined } );
		dispose();
		expect( link.firstElementChild ).toBe( node );
		expect( disposeControls ).toHaveBeenCalledTimes( 1 );
		expect( releasePaint ).toHaveBeenCalledTimes( 1 );
		expect( destroy ).toHaveBeenCalledTimes( 1 );
		expect( disconnect ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [
		[ 'missing original', { assetUrl: undefined } ],
		[ 'missing archive admission', { archived: false } ],
		[ 'missing exact-version admission', { exactVersion: false } ],
		[ 'foreign original', { assetUrl: 'https://elsewhere.example/file.pdf?archivepreview=1' } ],
		[ 'ordinary route', { assetUrl: pdfPath.replace( '&archivepreview=1', '' ) } ],
		[ 'wrong count', { pageCount: 1 } ]
	] )( 'leaves the original error visible after %s', async ( _reason, change ) => {
		const { link, node } = markup();
		const bundle = ownedBundle();
		respondWith( { ...bundle, source: { ...bundle.source, ...change } } );
		start();
		visible( node );
		await flush();
		expect( renderPage ).not.toHaveBeenCalled();
		expect( history.mount ).not.toHaveBeenCalled();
		expect( link.firstElementChild ).toBe( node );
	} );

	it.each( [ 'link', 'marker', 'node', 'disposal' ] )( 'discards a prepared preview after %s changes', async change => {
		const { link, node } = markup();
		respondWith();
		const dispose = start();
		visible( node );
		await flush();
		const [ host, , options ] = history.mount.mock.calls[ 0 ];
		let visibleError = node;
		if ( change === 'link' ) { link.setAttribute( 'href', './File:Other.pdf' ); }
		if ( change === 'marker' ) { node.dataset.layersBinding = 'v1:11:different'; }
		if ( change === 'node' ) {
			visibleError = node.cloneNode( true );
			node.replaceWith( visibleError );
		}
		if ( change === 'disposal' ) { dispose(); }
		options.onPaint();
		expect( link.firstElementChild ).toBe( visibleError );
		expect( host.isConnected ).toBe( false );
		expect( releasePaint ).toHaveBeenCalledTimes( 1 );
		expect( history.mountControls ).not.toHaveBeenCalled();
	} );

	it( 'discards a prepared preview when an originally unlinked occurrence gains a link', async () => {
		const { link, node } = markup();
		const nativeWrapper = document.createElement( 'span' );
		nativeWrapper.append( node );
		link.replaceWith( nativeWrapper );
		respondWith();
		start();
		visible( node );
		await flush();
		const [ host, , options ] = history.mount.mock.calls[ 0 ];

		const newLink = document.createElement( 'a' );
		newLink.setAttribute( 'href', './File:Other.pdf' );
		nativeWrapper.before( newLink );
		newLink.append( nativeWrapper );
		options.onPaint();

		expect( nativeWrapper.firstElementChild ).toBe( node );
		expect( newLink.getAttribute( 'href' ) ).toBe( './File:Other.pdf' );
		expect( host.isConnected ).toBe( false );
		expect( releasePaint ).toHaveBeenCalledTimes( 1 );
		expect( history.mountControls ).not.toHaveBeenCalled();
	} );

	it.each( [ false, true ] )( 'keeps native image fallback and requires an unchanged srcset before paint (changed: %s)',
		async changed => {
			const { figure, link, node } = markup( 'owned', true );
			const src = node.getAttribute( 'src' );
			const srcset = node.getAttribute( 'srcset' );
			const href = link.getAttribute( 'href' );
			respondWith();
			const dispose = start();
			visible( node );
			await flush();
			const [ host, , options ] = history.mount.mock.calls[ 0 ];
			expect( options.label ).toBe( 'Authored alternative' );
			expect( link.firstElementChild ).toBe( node );
			expect( node.getAttribute( 'src' ) ).toBe( src );
			expect( node.getAttribute( 'srcset' ) ).toBe( srcset );

			if ( changed ) { node.setAttribute( 'srcset', '/images/other-preview.jpg 2x' ); }
			options.onPaint();
			expect( link.firstElementChild ).toBe( changed ? node : host );
			expect( link.getAttribute( 'href' ) ).toBe( href );
			expect( figure.querySelector( 'figcaption' ).textContent ).toBe( 'Native caption' );
			dispose();
			expect( link.firstElementChild ).toBe( node );
			expect( node.getAttribute( 'src' ) ).toBe( src );
			expect( node.getAttribute( 'srcset' ) ).toBe( changed ? '/images/other-preview.jpg 2x' : srcset );
			expect( releasePaint ).toHaveBeenCalledTimes( 1 );
		} );

	it( 'paints an exact empty archived target with its own geometry and no borrowed layers', async () => {
		const { link, node } = markup( 'empty' );
		const bundle = ownedBundle( 1 );
		respondWith( bundle );
		api.get.mockResolvedValueOnce( { layersread: { viewer: viewerForEmptyPage( bundle ) } } );
		start();
		visible( node );
		await flush();
		expect( api.get ).toHaveBeenLastCalledWith( {
			action: 'layersread', formatversion: 2, owner: bundle.owner, revid: revisionId, binding,
			viewer: 1, exactsource: true, archivepreview: true, viewpage: 2
		} );
		expect( renderPage ).toHaveBeenCalledWith( new URL( pdfPath, window.location.href ).href, 2, expect.any( Object ) );
		const [ host, display, options ] = history.mount.mock.calls[ 0 ];
		expect( display.surface ).toMatchObject( {
			source: { page: 2 }, canvas: { width: 340, height: 440 }, layers: [], readingOrder: []
		} );
		expect( link.firstElementChild ).toBe( node );
		options.onPaint();
		expect( history.mountControls ).toHaveBeenCalledWith( host,
			expect.objectContaining( { surface: bundle.surface, editUrl: new URL( '/edit?mode=owner&pdfpage=2', window.location.href ).href } ),
			binding, {}, api, false, false, { requireArchivedPdf: true, targetPage: 2 } );
	} );

	it( 'refuses an empty page whose archived source pin differs from the admitted set', async () => {
		const { link, node } = markup( 'empty' );
		const bundle = ownedBundle( 1 );
		const reply = viewerForEmptyPage( bundle );
		reply.display.source = { ...reply.display.source, sha1: 'b'.repeat( 31 ) };
		respondWith( bundle );
		api.get.mockResolvedValueOnce( { layersread: { viewer: reply } } );
		start();
		visible( node );
		await flush();
		expect( renderPage ).not.toHaveBeenCalled();
		expect( history.mount ).not.toHaveBeenCalled();
		expect( link.firstElementChild ).toBe( node );
	} );

	it( 'recovers the saved archive in form preview without requesting edit controls', async () => {
		const { node } = markup();
		const legacy = markup( 'legacy' );
		const fields = { review: { Pressure: '19 bar' } };
		respondWith();
		start( fields, true );
		expect( observe ).not.toHaveBeenCalledWith( legacy.node );
		visible( node );
		await flush();
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2,
			owner, revid: revisionId, binding, exactsource: true } );
		const [ host, , options ] = history.mount.mock.calls[ 0 ];
		options.onPaint();
		expect( history.withFields ).toHaveBeenCalledWith( expect.any( Object ), fields.review );
		expect( history.mountControls ).toHaveBeenCalledWith( host, expect.any( Object ), binding, fields,
			api, true, false, { requireArchivedPdf: true, targetPage: undefined } );
		expect( legacy.link.firstElementChild ).toBe( legacy.node );
	} );

	it( 'leaves legacy filenames without a PDF extension on native media', () => {
		const { link, node } = markup( 'legacy' );
		node.dataset.fileName = 'ExampleXpdf';
		start();
		link.focus();
		expect( observe ).not.toHaveBeenCalled();
		expect( mw.loader.using ).not.toHaveBeenCalled();
		expect( link.firstElementChild ).toBe( node );
	} );

	it( 'renders a legacy ID at its stored page and opens the original through the existing View action', async () => {
		const { figure, link, node } = markup( 'legacy' );
		api.get.mockResolvedValueOnce( retainedLegacy() );
		window.fetch.mockResolvedValueOnce( { ok: true, arrayBuffer: async () => new ArrayBuffer( 8 ) } );
		const dispose = start();
		visible( node );
		await flush();
		expect( mw.loader.using ).toHaveBeenCalledWith( 'ext.layers' );
		expect( api.get ).toHaveBeenCalledWith( {
			action: 'layersinfo', format: 'json', formatversion: 2, filename: 'Example.pdf',
			layersetid: 37, page: 9, archivepreview: true
		} );
		expect( window.fetch ).toHaveBeenCalledWith( legacyPath,
			expect.objectContaining( { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } ) );
		expect( renderPage ).toHaveBeenCalledWith( 'blob:test-pdf', 2,
			expect.objectContaining( { exactVersion: true, expectedPageCount: 3 } ) );
		const [ , display, options ] = history.mount.mock.calls[ 0 ];
		expect( display.surface.layers ).toEqual( [ annotation ] );
		expect( link.firstElementChild ).toBe( node );
		options.onPaint();
		const view = figure.querySelector( '.layers-viewer-overlay-btn--view' );
		expect( figure.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
		expect( link.contains( view ) ).toBe( false );
		view.click();
		expect( window.Layers.lightbox.open ).toHaveBeenCalledWith( {
			filename: 'Example.pdf', layerSetId: 37, page: 2, archivePreview: true, requirePrivateSource: true, opener: view
		} );
		dispose();
		expect( window.Layers.lightbox.close ).toHaveBeenCalledWith( true );
		expect( link.firstElementChild ).toBe( node );
		expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:test-pdf' );
	} );

	it( 'keeps the native error when the private legacy original returns 404', async () => {
		const { link, node } = markup( 'legacy' );
		api.get.mockResolvedValueOnce( retainedLegacy() );
		window.fetch.mockResolvedValueOnce( { ok: false, status: 404 } );
		start();
		visible( node );
		await flush();
		expect( window.fetch ).toHaveBeenCalledTimes( 1 );
		expect( URL.createObjectURL ).not.toHaveBeenCalled();
		expect( renderPage ).not.toHaveBeenCalled();
		expect( history.mount ).not.toHaveBeenCalled();
		expect( link.firstElementChild ).toBe( node );
	} );

	it( 'starts on print and leaves the native error and its link when detached paint fails', async () => {
		const { link, node } = markup();
		respondWith();
		start();
		expect( api.get ).not.toHaveBeenCalled();
		window.dispatchEvent( new Event( 'beforeprint' ) );
		await flush();
		const [ host, , options ] = history.mount.mock.calls[ 0 ];
		options.onFailure();
		expect( host.isConnected ).toBe( false );
		expect( link.firstElementChild ).toBe( node );
		expect( history.mountControls ).not.toHaveBeenCalled();
		expect( releasePaint ).toHaveBeenCalledTimes( 1 );
		expect( renderPage.mock.calls[ 0 ][ 2 ].signal.aborted ).toBe( true );
	} );
} );
