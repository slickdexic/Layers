'use strict';

const sourceKey = 'a'.repeat( 64 );
const exactPath = kind => '/rest.php/layers/v0/' + kind + '/creation?pageid=4&revid=12&start=42&sourcekey=' + sourceKey;
const imageBody = new Blob( [ 'synthetic raster' ], { type: 'image/png' } );
const raster = { dataUrl: 'data:image/png;base64,VEVTVA==', width: 80, height: 40, pageCount: 2 };

function deferred() {
	let resolve;
	const promise = new Promise( finish => { resolve = finish; } );
	return { promise, resolve };
}

async function flush() {
	for ( let i = 0; i < 20; i++ ) {
		await Promise.resolve();
	}
}

function response( blob = imageBody, length = blob.size ) {
	return { ok: true, headers: { get: () => String( length ) }, blob: jest.fn().mockResolvedValue( blob ) };
}

describe( 'Exact private native creation media', () => {
	let bootstrap, api, root, config, Overlay, decode, renderPage, destroy, observers, cleanup, previous;

	beforeEach( () => {
		jest.resetModules();
		document.body.innerHTML = '';
		window.history.replaceState( {}, '', '/' );
		previous = {
			layers: window.Layers, mw: global.mw, fetch: window.fetch,
			observer: window.IntersectionObserver, decode: Object.getOwnPropertyDescriptor( HTMLImageElement.prototype, 'decode' ),
			createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL
		};
		root = document.createElement( 'main' );
		document.body.append( root );
		config = { wgAction: 'view', wgPageName: 'Owner', wgArticleId: 4, wgRevisionId: 12,
			wgCurRevisionId: 12, wgLayersCreationOverlays: {} };
		global.mw = { config: { get: key => config[ key ] }, msg: key => key,
			loader: { using: jest.fn().mockResolvedValue(), getState: () => 'ready' } };
		window.Layers = { Viewer: {}, lightbox: { open: jest.fn(), close: jest.fn(), _sessionToken: 1 } };
		const RealOverlay = require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
		Overlay = jest.fn( options => new RealOverlay( options ) );
		window.Layers.Viewer.Overlay = Overlay;
		renderPage = jest.fn().mockResolvedValue( raster );
		destroy = jest.fn();
		window.Layers.Viewer.PdfRenderer = function () {
			this.renderPage = renderPage;
			this.destroy = destroy;
		};
		require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedPdfCreationViewerAdapter.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
		require( '../../resources/ext.layers/viewer/ExactCreationMedia.js' );
		bootstrap = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
		api = { get: jest.fn(), post: jest.fn(), postWithToken: jest.fn() };
		window.fetch = jest.fn().mockResolvedValue( response() );
		URL.createObjectURL = jest.fn( () => 'blob:synthetic-exact-raster' );
		URL.revokeObjectURL = jest.fn();
		decode = jest.fn().mockResolvedValue();
		Object.defineProperty( HTMLImageElement.prototype, 'decode', { value: decode, writable: true, configurable: true } );
		jest.spyOn( HTMLImageElement.prototype, 'naturalWidth', 'get' ).mockReturnValue( 80 );
		jest.spyOn( HTMLImageElement.prototype, 'naturalHeight', 'get' ).mockReturnValue( 40 );
		observers = [];
		window.IntersectionObserver = function ( callback ) {
			this.observe = jest.fn();
			this.unobserve = jest.fn();
			this.disconnect = jest.fn();
			this.callback = callback;
			observers.push( this );
		};
		cleanup = [];
	} );

	afterEach( () => {
		cleanup.forEach( dispose => dispose() );
		root.remove();
		jest.restoreAllMocks();
		if ( previous.decode ) {
			Object.defineProperty( HTMLImageElement.prototype, 'decode', previous.decode );
		} else {
			delete HTMLImageElement.prototype.decode;
		}
		window.fetch = previous.fetch;
		window.IntersectionObserver = previous.observer;
		URL.createObjectURL = previous.createObjectURL;
		URL.revokeObjectURL = previous.revokeObjectURL;
		window.Layers = previous.layers;
		global.mw = previous.mw;
	} );

	function markup( options = {} ) {
		const kind = options.kind || 'image', exact = options.exact !== false;
		const fileTitle = kind === 'pdf' ? 'File:Plan.pdf' : 'File:A.png';
		const label = options.label || 'ABC', parts = [ 4, 12, kind, fileTitle, label.toLowerCase() ];
		if ( kind === 'pdf' ) { parts.push( 2 ); }
		const identity = JSON.stringify( parts );
		const preview = { kind, layers: [], baseWidth: 80, baseHeight: 40, imageUrl: exactPath( 'image' ) };
		if ( kind === 'pdf' ) {
			const surface = { id: 'd123', kind, label, canvas: { width: 80, height: 40,
				backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [], source: { fileTitle, repository: 'local', timestamp: '20261001120000', sha1: 'a'.repeat( 31 ), page: 2 } };
			preview.viewer = { owner: 'Owner', pageId: 4, revisionId: 12, binding: 'v1:4:d123',
				kind, label, initialPage: 2, pageCount: 2, pages: [ { page: 2, surface } ],
				sourceKey, source: { exactVersion: true, url: exactPath( 'pdf' ) } };
			preview.selection = { pageId: 4, revisionId: 12, start: 42, expected: '[[File:Plan.pdf|page=2|layerset=' + label + ']]' };
		}
		const entry = { identity, kind, label, editUrl: '#verified-edit', preview };
		if ( exact ) { entry.exactSource = true; } else { preview.imageUrl = '/test-files/A.png'; }
		config.wgLayersCreationOverlays[ identity ] = entry;
		const figure = document.createElement( 'figure' );
		figure.innerHTML = '<a href="./File:Example"><img class="mw-file-element layers-creation-image" ' +
			'src="/ordinary-thumbnail.png" srcset="/ordinary-thumb-2x.png 2x" sizes="80px" loading="lazy" ' +
			'alt="Authored alternative" width="80" height="40"></a><figcaption>Native caption</figcaption>';
		root.append( figure );
		const link = figure.querySelector( 'a' ), node = link.querySelector( 'img' );
		node.setAttribute( 'resource', './' + fileTitle );
		node.setAttribute( 'data-layers-creation', identity );
		if ( exact ) { node.setAttribute( 'data-layers-exact-creation', '1' ); }
		if ( options.noEdit ) { node.setAttribute( 'data-layers-noedit', '1' ); }
		if ( options.reader ) { delete entry.editUrl; }
		return { identity, entry, node, link, figure };
	}

	async function mount() {
		const dispose = await bootstrap.loadInline( root, api, 'Owner', 12 );
		cleanup.push( dispose );
		return dispose;
	}

	function visible( node, isIntersecting = true ) {
		observers.forEach( observer => observer.callback( [ { target: node, isIntersecting } ] ) );
	}

	function assertNoOverlay( work ) {
		expect( Overlay ).not.toHaveBeenCalled();
		expect( work.figure.querySelector( 'img' ) ).toBe( work.node );
		expect( work.figure.querySelector( '.layers-viewer-overlay-btn--view' ) ).toBeNull();
		expect( api.get ).not.toHaveBeenCalled();
		expect( api.post ).not.toHaveBeenCalled();
	}

	test( 'defers work until visible and preserves native markup until the private response decodes', async () => {
		const work = markup(), fetched = deferred(), decoded = deferred();
		window.fetch.mockReturnValueOnce( fetched.promise );
		decode.mockReturnValueOnce( decoded.promise );
		const dispose = await mount();
		expect( observers[ 0 ].observe ).toHaveBeenCalledWith( work.node );
		visible( work.node, false );
		assertNoOverlay( work );
		expect( window.fetch ).not.toHaveBeenCalled();
		work.link.focus();
		expect( window.fetch ).toHaveBeenCalledWith( new URL( exactPath( 'image' ), window.location.href ).href,
			expect.objectContaining( { credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
				cache: 'no-store', signal: expect.any( AbortSignal ) } ) );
		assertNoOverlay( work );
		fetched.resolve( response() );
		await flush();
		expect( decode ).toHaveBeenCalledTimes( 1 );
		assertNoOverlay( work );
		decoded.resolve();
		await flush();
		const replaced = work.link.querySelector( 'img' );
		expect( replaced ).not.toBe( work.node );
		expect( replaced.getAttribute( 'src' ) ).toBe( 'blob:synthetic-exact-raster' );
		expect( replaced.hasAttribute( 'srcset' ) ).toBe( false );
		expect( replaced.hasAttribute( 'sizes' ) ).toBe( false );
		expect( replaced.alt ).toBe( 'Authored alternative' );
		expect( replaced.getAttribute( 'resource' ) ).toBe( './File:A.png' );
		expect( work.figure.querySelector( 'figcaption' ).textContent ).toBe( 'Native caption' );
		expect( work.link.getAttribute( 'href' ) ).toBe( './File:Example' );
		expect( document.activeElement ).toBe( work.link );
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		expect( Overlay.mock.calls[ 0 ][ 0 ].canEdit ).toBe( true );
		const view = work.figure.querySelector( '.layers-viewer-overlay-btn--view' );
		expect( view.closest( 'a' ) ).toBeNull();
		view.focus();
		view.click();
		expect( window.Layers.lightbox.open ).toHaveBeenCalledWith( expect.objectContaining( {
			imageUrl: exactPath( 'image' ), explicitEmpty: true, layers: [], opener: view
		} ) );
		dispose();
		expect( work.link.querySelector( 'img' ) ).toBe( work.node );
		expect( work.node.getAttribute( 'srcset' ) ).toBe( '/ordinary-thumb-2x.png 2x' );
		expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:synthetic-exact-raster' );
		expect( work.figure.querySelector( '.layers-viewer-overlay-btn--view' ) ).toBeNull();
		expect( api.get ).not.toHaveBeenCalled();
		expect( api.post ).not.toHaveBeenCalled();
	} );

	test.each( [ 'marker', 'flag', 'owner', 'revision', 'foreign-origin', 'wrong-path', 'key', 'duplicate-key' ] )(
		'refuses invalid %s before fetching or mounting', async reason => {
			const work = markup();
			if ( reason === 'marker' ) { work.node.removeAttribute( 'data-layers-exact-creation' ); }
			if ( reason === 'flag' ) { delete work.entry.exactSource; }
			if ( reason === 'owner' ) { work.entry.preview.imageUrl = exactPath( 'image' ).replace( 'pageid=4', 'pageid=9' ); }
			if ( reason === 'revision' ) { work.entry.preview.imageUrl = exactPath( 'image' ).replace( 'revid=12', 'revid=13' ); }
			if ( reason === 'foreign-origin' ) { work.entry.preview.imageUrl = 'https://other.example' + exactPath( 'image' ); }
			if ( reason === 'wrong-path' ) { work.entry.preview.imageUrl = exactPath( 'pdf' ); }
			if ( reason === 'key' ) { work.entry.preview.imageUrl = exactPath( 'image' ).replace( sourceKey, 'bad' ); }
			if ( reason === 'duplicate-key' ) { work.entry.preview.imageUrl += '&sourcekey=' + sourceKey; }
			await mount();
			visible( work.node );
			await flush();
			assertNoOverlay( work );
			expect( window.fetch ).not.toHaveBeenCalled();
		} );

	test.each( [ 'source', 'marker', 'config', 'nested-source', 'link', 'noedit', 'revision', 'removed', 'disposed' ] )(
		'refuses stale %s after the raster is fetched but before the verified paint', async reason => {
			const work = markup(), decoded = deferred();
			decode.mockReturnValueOnce( decoded.promise );
			const dispose = await mount();
			visible( work.node );
			await flush();
			expect( decode ).toHaveBeenCalledTimes( 1 );
			if ( reason === 'source' ) { work.node.src = '/changed-thumbnail.png'; }
			if ( reason === 'marker' ) { work.node.setAttribute( 'data-layers-creation', 'changed' ); }
			if ( reason === 'config' ) { config.wgLayersCreationOverlays[ work.identity ] = { ...work.entry }; }
			if ( reason === 'nested-source' ) { work.entry.preview.imageUrl = exactPath( 'image' ).replace( sourceKey, 'b'.repeat( 64 ) ); }
			if ( reason === 'link' ) { work.link.href = './File:Different.png'; }
			if ( reason === 'noedit' ) { work.node.setAttribute( 'data-layers-noedit', '1' ); }
			if ( reason === 'revision' ) { config.wgCurRevisionId++; }
			if ( reason === 'removed' ) { work.node.remove(); }
			if ( reason === 'disposed' ) { dispose(); }
			decoded.resolve();
			await flush();
			expect( Overlay ).not.toHaveBeenCalled();
			expect( work.figure.querySelector( 'img' ) ).toBe( reason === 'removed' ? null : work.node );
			expect( URL.revokeObjectURL ).toHaveBeenCalledTimes( 1 );
			expect( api.get ).not.toHaveBeenCalled();
		} );

	test( 'aborts in-flight reads on disposal and ignores their late replies', async () => {
		const work = markup(), fetched = deferred();
		window.fetch.mockReturnValueOnce( fetched.promise );
		const dispose = await mount();
		visible( work.node );
		const signal = window.fetch.mock.calls[ 0 ][ 1 ].signal;
		expect( signal.aborted ).toBe( false );
		dispose();
		expect( signal.aborted ).toBe( true );
		fetched.resolve( response() );
		await flush();
		assertNoOverlay( work );
		expect( URL.createObjectURL ).not.toHaveBeenCalled();
		expect( decode ).not.toHaveBeenCalled();
	} );

	test.each( [ 'too-large', 'mime', 'decode' ] )( 'keeps the ordinary source and permits a fresh mount after %s failure', async reason => {
		const work = markup();
		if ( reason === 'too-large' ) { window.fetch.mockResolvedValueOnce( response( imageBody, 64 * 1024 * 1024 + 1 ) ); }
		if ( reason === 'mime' ) { window.fetch.mockResolvedValueOnce( response( new Blob( [ 'html' ], { type: 'text/html' } ) ) ); }
		if ( reason === 'decode' ) { decode.mockRejectedValueOnce( new Error( 'unavailable raster' ) ); }
		await mount();
		visible( work.node );
		await flush();
		assertNoOverlay( work );
		if ( reason === 'decode' ) { expect( URL.revokeObjectURL ).toHaveBeenCalledTimes( 1 ); }
		await mount();
		visible( work.node );
		await flush();
		expect( window.fetch ).toHaveBeenCalledTimes( 2 );
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'noedit', 'reader' ] )( 'mounts only View after paint for %s', async reason => {
		const work = markup( { noEdit: reason === 'noedit', reader: reason === 'reader' } );
		await mount();
		visible( work.node );
		await flush();
		expect( Overlay.mock.calls[ 0 ][ 0 ].canEdit ).toBe( false );
		expect( work.figure.querySelector( '.layers-viewer-overlay-btn--view' ) ).not.toBeNull();
		expect( work.figure.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
	} );

	test.each( [ 'source', 'link', 'noedit', 'revision' ] )( 'retires exact controls after mounted %s changes', async change => {
		const work = markup();
		await mount();
		visible( work.node );
		await flush();
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		const replaced = work.link.querySelector( 'img' );
		if ( change === 'source' ) { work.entry.preview.imageUrl = exactPath( 'image' ).replace( sourceKey, 'b'.repeat( 64 ) ); }
		if ( change === 'link' ) { work.link.href = './File:Different.png'; }
		if ( change === 'noedit' ) { replaced.setAttribute( 'data-layers-noedit', '1' ); }
		if ( change === 'revision' ) { config.wgCurRevisionId++; }
		const view = work.figure.querySelector( '.layers-viewer-overlay-btn--view' );
		const entry = Overlay.mock.calls[ 0 ][ 0 ];
		entry.onEdit();
		entry.onView( view );
		expect( window.location.hash ).toBe( '' );
		expect( window.Layers.lightbox.open ).not.toHaveBeenCalled();
	} );

	test.each( [ 'valid', 'count', 'key' ] )( 'requires exact PDF bytes and matching page count for %s', async reason => {
		const work = markup( { kind: 'pdf' } ), rendered = deferred();
		renderPage.mockReturnValueOnce( rendered.promise );
		if ( reason === 'key' ) { work.entry.preview.viewer.sourceKey = 'b'.repeat( 64 ); }
		const dispose = await mount();
		visible( work.node );
		await flush();
		if ( reason === 'key' ) {
			assertNoOverlay( work );
			expect( renderPage ).not.toHaveBeenCalled();
			return;
		}
		expect( mw.loader.using ).toHaveBeenCalledWith( 'ext.layers.viewer.pdf' );
		expect( renderPage ).toHaveBeenCalledWith( new URL( exactPath( 'pdf' ), window.location.href ).href, 2,
			expect.objectContaining( { exactVersion: true, expectedPageCount: 2, targetWidth: 80 } ) );
		assertNoOverlay( work );
		rendered.resolve( reason === 'count' ? { ...raster, pageCount: 3 } : raster );
		await flush();
		if ( reason === 'count' ) {
			assertNoOverlay( work );
			return;
		}
		expect( work.link.querySelector( 'img' ).getAttribute( 'src' ) ).toBe( raster.dataUrl );
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		expect( window.fetch ).not.toHaveBeenCalled();
		dispose();
		expect( work.link.querySelector( 'img' ) ).toBe( work.node );
		expect( destroy ).toHaveBeenCalledTimes( 1 );
	} );


	test( 'ordinary creation works without loading the exact-source ResourceLoader module', async () => {
		delete window.Layers.Viewer.ExactCreationMedia;
		const work = markup( { exact: false } );
		await mount();
		expect( work.link.querySelector( 'img' ) ).toBe( work.node );
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		expect( mw.loader.using ).not.toHaveBeenCalled();
		expect( window.fetch ).not.toHaveBeenCalled();
	} );

	test.each( [ 'valid', 'disposed', 'stale' ] )( 'guards lazy exact-source module activation for %s occurrences', async reason => {
		const module = window.Layers.Viewer.ExactCreationMedia, loading = deferred();
		delete window.Layers.Viewer.ExactCreationMedia;
		mw.loader.using.mockReturnValueOnce( loading.promise );
		const first = markup(), second = markup( { label: 'Second' } );
		const dispose = await mount();
		expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
		expect( mw.loader.using ).toHaveBeenCalledWith( 'ext.layers.history.creation' );
		expect( observers ).toHaveLength( 0 );
		assertNoOverlay( first );
		expect( window.fetch ).not.toHaveBeenCalled();
		if ( reason === 'disposed' ) { dispose(); }
		if ( reason === 'stale' ) { config.wgCurRevisionId++; }
		window.Layers.Viewer.ExactCreationMedia = module;
		loading.resolve();
		await flush();
		expect( window.fetch ).not.toHaveBeenCalled();
		visible( first.node );
		visible( second.node );
		await flush();
		if ( reason === 'valid' ) {
			expect( window.fetch ).toHaveBeenCalledTimes( 2 );
			expect( Overlay ).toHaveBeenCalledTimes( 2 );
		} else {
			assertNoOverlay( first );
			expect( window.fetch ).not.toHaveBeenCalled();
			expect( observers ).toHaveLength( 0 );
		}
	} );

	test( 'bounds simultaneous private reads and leaves ordinary creation behavior unchanged', async () => {
		const ordinary = markup( { exact: false, label: 'Ordinary' } );
		const exact = Array.from( { length: 5 }, ( _, i ) => markup( { label: 'Set ' + i } ) );
		const pending = deferred();
		window.fetch.mockReturnValue( pending.promise );
		const dispose = await mount();
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		expect( ordinary.link.querySelector( 'img' ) ).toBe( ordinary.node );
		expect( window.fetch ).not.toHaveBeenCalled();
		exact.forEach( work => visible( work.node ) );
		expect( window.fetch ).toHaveBeenCalledTimes( 3 );
		dispose();
		expect( window.fetch.mock.calls.every( ( [ , options ] ) => options.signal.aborted ) ).toBe( true );
		pending.resolve( response() );
		await flush();
		expect( Overlay ).toHaveBeenCalledTimes( 1 );
		expect( window.fetch ).toHaveBeenCalledTimes( 3 );
		expect( URL.createObjectURL ).not.toHaveBeenCalled();
	} );
} );
