'use strict';
require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
const mount = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
const fixture = require( '../fixtures/revisions/slide-document-v1.json' );

describe( 'Page-owned callback overlays', () => {
	let root, bundle, oldConfig, oldLoader, api;
	beforeEach( () => {
		require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
		root = document.createElement( 'div' ); document.body.append( root );
		bundle = { owner: 'Owner', pageId: 10, revisionId: 42, surface: fixture.surfaces[ 0 ], editUrl: '/edit-exact' };
		api = { get: jest.fn() };
		window.Layers.Viewer.renderPageOwnedRevision = jest.fn( () => jest.fn() );
		window.Layers.lightbox = { open: jest.fn(), close: jest.fn() };
		oldConfig = mw.config.get;
		oldLoader = mw.loader;
		mw.config.get = jest.fn( ( key ) => ( { wgAction: 'view', wgRevisionId: 42, wgCurRevisionId: 42 } )[ key ] );
		mw.msg = jest.fn( ( key ) => key );
	} );
	afterEach( () => { mw.config.get = oldConfig; mw.loader = oldLoader; root.remove(); } );
	function host() {
		const node = document.createElement( 'div' ); node.className = 'layers-bound-slide';
		node.dataset.layersBinding = 'v1:10:presentation'; node.dataset.layersRevision = '42';
		root.append( node ); return node;
	}
	function coldCore() {
		const lightbox = window.Layers.lightbox;
		delete window.Layers.lightbox;
		let resolve;
		const pending = new Promise( done => { resolve = done; } );
		mw.loader = { using: jest.fn( () => pending ), getState: () => 'loading' };
		return { lightbox, async finish() {
			window.Layers.lightbox = lightbox;
			mw.loader.getState = () => 'ready';
			resolve();
			for ( let i = 0; i < 8; i++ ) { await Promise.resolve(); }
		} };
	}
	it( 'keeps both controls available without full-size code and creates only the latest admitted adapter', async () => {
		const cold = coldCore(), first = host(), second = host();
		const Adapter = window.Layers.Viewer.PageOwnedViewerAdapter;
		const construct = jest.fn( function ( options ) { return new Adapter( options ); } );
		window.Layers.Viewer.PageOwnedViewerAdapter = construct;
		const dispose = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		try {
			expect( root.querySelectorAll( '.layers-viewer-overlay-btn--edit' ) ).toHaveLength( 2 );
			const a = first.querySelector( '.layers-viewer-overlay-btn--view' );
			const b = second.querySelector( '.layers-viewer-overlay-btn--view' );
			expect( mw.loader.using ).not.toHaveBeenCalled();
			a.click(); a.click(); b.focus(); b.click();
			await Promise.resolve();
			expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
			expect( construct ).not.toHaveBeenCalled();
			expect( a.hasAttribute( 'aria-busy' ) ).toBe( false );
			expect( b.getAttribute( 'aria-busy' ) ).toBe( 'true' );
			expect( document.activeElement ).toBe( b );
			await cold.finish();
			expect( construct ).toHaveBeenCalledTimes( 1 );
			expect( cold.lightbox.open ).toHaveBeenCalledWith( expect.objectContaining( { opener: b,
				pageOwned: expect.objectContaining( { bundle, binding: 'v1:10:presentation' } ) } ) );
			expect( b.hasAttribute( 'aria-busy' ) ).toBe( false );
			a.click();
			expect( cold.lightbox.open ).toHaveBeenCalledTimes( 2 );
			expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
		} finally {
			dispose();
			window.Layers.Viewer.PageOwnedViewerAdapter = Adapter;
		}
	} );
	it.each( [ 'binding', 'revision', 'host', 'base', 'dispose' ] )( 'retires the old cold View after %s changes', async change => {
		const cold = coldCore(), node = host();
		const dispose = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		const opener = node.querySelector( '.layers-viewer-overlay-btn--view' );
		const base = document.createElement( 'base' );
		try {
			opener.click();
			if ( change === 'binding' ) { node.dataset.layersBinding = 'v1:10:other'; }
			if ( change === 'revision' ) { node.dataset.layersRevision = '43'; }
			if ( change === 'host' ) { node.replaceWith( node.cloneNode( true ) ); }
			if ( change === 'base' ) { base.href = '/different/'; document.head.append( base ); }
			if ( change === 'dispose' ) { dispose(); }
			await cold.finish();
			expect( cold.lightbox.open ).not.toHaveBeenCalled();
			expect( opener.hasAttribute( 'aria-busy' ) ).toBe( false );
		} finally { base.remove(); dispose(); }
	} );
	it( 'reads the saved base without editor controls and retains the preview canvas on refusal', async () => {
		const slide = host();
		slide.innerHTML = '<div role="img" aria-label="Inlet"></div>';
		api.get.mockResolvedValueOnce( { layersread: { bindings: {} } } );
		const empty = await mount.loadInline( root, api, 'Owner', 42, {}, true );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2,
			owner: 'Owner', revid: 42, binding: [ 'v1:10:presentation' ] } );
		expect( slide.querySelector( '[aria-label="Inlet"]' ) ).not.toBeNull();
		empty();
		api.get.mockResolvedValueOnce( { layersread: { bindings: { 'v1:10:presentation': bundle } } } );
		const dispose = await mount.loadInline( root, api, 'Owner', 42, {}, true );
		expect( slide.querySelector( '.layers-viewer-overlay-btn--view' ) ).not.toBeNull();
		expect( slide.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
		dispose();
	} );
	it( 'mounts both controls on duplicate embeds without duplicate mounts and opens the exact context', () => {
		const first = host(); host();
		const dispose = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		expect( root.querySelectorAll( '.layers-viewer-overlay' ) ).toHaveLength( 2 );
		expect( root.querySelectorAll( '.layers-viewer-overlay-btn--edit' ) ).toHaveLength( 2 );
		const button = first.querySelector( '.layers-viewer-overlay-btn--view' ); button.click();
		const config = window.Layers.lightbox.open.mock.calls[ 0 ][ 0 ];
		expect( config.opener ).toBe( button ); expect( config.pageOwned.bundle ).toBe( bundle );
		expect( config.pageOwned.binding ).toBe( 'v1:10:presentation' ); expect( config.pageOwned.api ).toBe( api );
		dispose(); dispose(); expect( root.querySelectorAll( '.layers-viewer-overlay' ) ).toHaveLength( 0 );
	} );
	it.each( [ 'denied', 'anonymous', 'historical', 'noedit', 'diff' ] )( 'keeps View but never grants Edit for %s', ( constraint ) => {
		const node = host();
		if ( constraint === 'denied' || constraint === 'anonymous' ) { bundle.editUrl = null; }
		if ( constraint === 'historical' ) { mw.config.get = ( key ) => ( { wgAction: 'view', wgRevisionId: 42, wgCurRevisionId: 43 } )[ key ]; }
		if ( constraint === 'noedit' ) { node.dataset.layersNoedit = '1'; }
		const dispose = mount.mountControls( node, bundle, 'v1:10:presentation', {}, api, constraint === 'diff' );
		expect( node.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
		expect( node.querySelector( '.layers-viewer-overlay-btn--view' ) ).not.toBeNull();
		dispose();
	} );
	it( 'reveals the existing overlay on keyboard focus and tap and releases it on disposal', () => {
		const node = host(); const dispose = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		node.focus(); expect( node.querySelector( '.layers-viewer-overlay--visible' ) ).not.toBeNull();
		node.dispatchEvent( new Event( 'touchstart' ) ); expect( node.querySelector( '.layers-viewer-overlay--visible' ) ).not.toBeNull();
		dispose(); expect( node.hasAttribute( 'tabindex' ) ).toBe( false );
	} );
	it( 'can dispose/remount without an old disposer removing the new controls', () => {
		host(); const first = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		first(); const second = mount.mountInline( root, { 'v1:10:presentation': bundle }, {}, api );
		first(); expect( root.querySelectorAll( '.layers-viewer-overlay' ) ).toHaveLength( 1 );
		second(); expect( root.querySelectorAll( '.layers-viewer-overlay' ) ).toHaveLength( 0 );
	} );
	it( 'treats an explicit oldid at the current revision as historical, not as Edit admission', () => {
		const node = host(); window.history.replaceState( {}, '', '?oldid=42' );
		const dispose = mount.mountControls( node, bundle, 'v1:10:presentation', {}, api );
		expect( node.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
		dispose(); window.history.replaceState( {}, '', '/' );
	} );
	it( 'opens the exact historical Special page bundle through its read-only full-size overlay', () => {
		const container = document.createElement( 'div' );
		container.id = 'layers-history-container'; root.append( container );
		// This is prepareViewer's read-only shape, without an Edit admission.
		const historical = { owner: 'Owner', pageId: 10, revisionId: 41,
			surface: fixture.surfaces[ 0 ] };
		mw.config.get = ( key ) => ( { wgLayersRevisionView: historical,
			wgAction: 'view', wgRevisionId: 41, wgCurRevisionId: 42 } )[ key ];
		const oldReady = global.$;
		const oldApi = mw.Api;
		mw.Api = jest.fn( () => api );
		let ready;
		global.$ = ( callback ) => { ready = callback; };
		try {
			jest.isolateModules( () => {
				require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
			} );
			ready();
			const button = container.querySelector( '.layers-viewer-overlay-btn--view' );
			expect( button ).not.toBeNull();
			expect( container.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
			button.click();
			const config = window.Layers.lightbox.open.mock.calls[ 0 ][ 0 ];
			expect( config.pageOwned.bundle ).toBe( historical );
			expect( config.pageOwned.binding ).toBe( 'v1:10:presentation' );
			expect( config.opener ).toBe( button );
			window.dispatchEvent( new Event( 'pagehide' ) );
			expect( container.querySelector( '.layers-viewer-overlay-btn--view' ) ).toBeNull();
		} finally {
			global.$ = oldReady;
			mw.Api = oldApi;
		}
	} );
} );

describe( 'Historical viewer bootstrap', () => {
	let container, cleanup, bundle;
	beforeEach( () => {
		container = document.createElement( 'div' );
		bundle = { owner: 'Owner', revisionId: 42, surface: fixture.surfaces[ 0 ] };
		cleanup = jest.fn();
		window.Layers.Viewer.renderPageOwnedRevision = jest.fn( () => cleanup );
		mw.msg = jest.fn( ( key ) => key );
	} );
	it( 'mounts only the supplied revision and disposes the renderer', () => {
		const dispose = mount( container, bundle );
		expect( mw.msg ).toHaveBeenCalledWith( 'layers-page-history-caption', 'Owner', 42, 'Welcome Slide' );
		expect( window.Layers.Viewer.renderPageOwnedRevision ).toHaveBeenCalledTimes( 1 );
		expect( container.querySelector( 'canvas' ).width ).toBe( 800 );
		dispose();
		dispose();
		expect( cleanup ).toHaveBeenCalledTimes( 1 );
		expect( container.children ).toHaveLength( 0 );
	} );
	it( 'mounts repeated inline bindings independently and leaves mismatched revisions unavailable', () => {
		const node = () => {
			const el = document.createElement( 'div' );
			el.className = 'layers-bound-slide';
			el.dataset.layersBinding = 'v1:10:a';
			el.dataset.layersRevision = '42';
			el.textContent = 'Unavailable';
			return el;
		};
		container.textContent = '';
		container.append( node(), node(), node(), node() );
		container.children[ 2 ].dataset.layersRevision = '43';
		container.children[ 3 ].dataset.layersBinding = 'v1:10:missing';
		const dispose = mount.mountInline( container, { 'v1:10:a': bundle } );
		expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 2 );
		expect( container.children[ 2 ].textContent ).toBe( 'Unavailable' );
		expect( container.children[ 3 ].textContent ).toBe( 'Unavailable' );
		dispose();
		dispose();
		expect( cleanup ).toHaveBeenCalledTimes( 2 );
	} );
	it( 'keeps slide placeholders quiet while loading, then reports only failed reads', async () => {
		const slide = ( binding ) => {
			const el = document.createElement( 'div' );
			el.className = 'layers-bound-slide';
			el.dataset.layersBinding = binding;
			el.dataset.layersRevision = '42';
			el.dataset.layersUnavailable = 'This Layers revision is unavailable.';
			container.append( el );
			return el;
		};
		const successful = slide( 'v1:10:ok' );
		const failed = slide( 'v1:10:missing' );
		let resolve;
		const api = { get: jest.fn( () => new Promise( done => { resolve = done; } ) ) };
		const pending = mount.loadInline( container, api, 'Owner', 42 );
		await Promise.resolve();
		expect( successful.textContent ).toBe( '' );
		expect( failed.textContent ).toBe( '' );
		resolve( { layersread: { bindings: { 'v1:10:ok': bundle } } } );
		const dispose = await pending;
		expect( successful.querySelector( 'canvas' ) ).not.toBeNull();
		expect( successful.textContent ).not.toContain( 'unavailable' );
		expect( failed.textContent ).toBe( 'This Layers revision is unavailable.' );
		dispose();
	} );
	it( 'reports synchronous read failures without exposing their details', async () => {
		const slide = document.createElement( 'div' );
		slide.className = 'layers-bound-slide';
		slide.dataset.layersBinding = 'v1:10:a';
		slide.dataset.layersRevision = '42';
		slide.dataset.layersUnavailable = 'Unavailable';
		container.append( slide );
		await mount.loadInline( container, { get: () => { throw new Error( 'private' ); } }, 'Owner', 42 );
		expect( slide.textContent ).toBe( 'Unavailable' );
	} );
	it( 'fills {{name}} tokens from the page fields of that drawing only, leaving the bundle untouched', () => {
		const surface = Object.assign( {}, fixture.surfaces[ 0 ], { layers: [
			Object.assign( {}, fixture.surfaces[ 0 ].layers[ 0 ], { text: 'Pressure {{ pressure }}, {{unknown}}' } ),
			{ id: 'rich', type: 'textbox', x: 1, y: 1, width: 50, height: 20, text: '',
				richText: [ { text: 'Status: ' }, { text: '{{status}}', style: { fontWeight: 'bold' } } ] }
		] } );
		const fielded = { owner: 'Owner', revisionId: 42, surface };
		const el = document.createElement( 'div' );
		el.className = 'layers-bound-slide';
		el.dataset.layersBinding = 'v1:10:a';
		el.dataset.layersRevision = '42';
		container.append( el );
		mount.mountInline( container, { 'v1:10:a': fielded },
			{ presentation: { pressure: '12 bar', status: 'OK', number: 5 }, other: { unknown: 'no' } } );
		const drawn = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ][ 1 ];
		expect( drawn.layers[ 0 ].text ).toBe( 'Pressure 12 bar, {{unknown}}' );
		expect( drawn.layers[ 1 ].richText ).toEqual( [ { text: 'Status: ' },
			{ text: 'OK', style: { fontWeight: 'bold' } } ] );
		expect( surface.layers[ 0 ].text ).toBe( 'Pressure {{ pressure }}, {{unknown}}' );
		// A value that is not text is ignored.
		expect( mount.withFields( fielded, { pressure: 5 } ).surface.layers[ 0 ].text )
			.toBe( 'Pressure {{ pressure }}, {{unknown}}' );
		expect( mount.withFields( fielded, undefined ) ).toBe( fielded );
	} );
	it( 'builds field values from the page entries, leaving out conflicting and malformed ones', () => {
		const entry = ( ...parts ) => JSON.stringify( parts );
		expect( mount.fieldsFromConfig( {
			[ entry( 'presentation', 'pressure', '12 bar' ) ]: true,
			[ entry( 'presentation', 'status', 'OK' ) ]: true,
			[ entry( 'presentation', 'status', 'Stopped' ) ]: true,
			[ entry( 'other', 'a', '' ) ]: true,
			[ entry( 'bad', 5, 'x' ) ]: true,
			'not json': true
		} ) ).toEqual( { presentation: { pressure: '12 bar' }, other: { a: '' } } );
		expect( mount.fieldsFromConfig( null ) ).toEqual( {} );
	} );
	it( 'shows a fixed failure without attempting a fallback for invalid bootstrap data', () => {
		mount( container, null )();
		expect( container.textContent ).toBe( 'layers-page-history-render-failed' );
		expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
	} );
	it( 'removes failed canvas output without displaying renderer diagnostics', () => {
		window.Layers.Viewer.renderPageOwnedRevision.mockImplementation( () => { throw new Error( 'private' ); } );
		const dispose = mount( container, bundle );
		expect( container.querySelector( 'canvas' ) ).toBeNull();
		expect( container.textContent ).toContain( 'layers-page-history-render-failed' );
		expect( container.textContent ).not.toContain( 'private' );
		dispose();
	} );

	describe( 'bound file embeds', () => {
		const pdfBundle = {
			owner: 'Owner', revisionId: 42,
			surface: Object.assign( {}, fixture.surfaces[ 0 ], { id: 'plan', kind: 'pdf', source: {
				repository: 'local', fileTitle: 'File:Plan.pdf', timestamp: '20260906120000',
				sha1: 'abcdefghijklmnopqrstuvwxyz01234', page: 2 } } ),
			source: { url: 'https://wiki.test/thumb/archive/page2-800px-Plan.pdf.jpg', width: 800, height: 600 }
		};
		function image( binding, revision ) {
			const link = document.createElement( 'a' );
			link.href = '/wiki/File:Plan.pdf';
			const img = document.createElement( 'img' );
			img.className = 'mw-file-element layers-bound-file';
			img.setAttribute( 'width', '240' );
			img.setAttribute( 'alt', 'Site plan' );
			img.dataset.layersBinding = binding;
			img.dataset.layersRevision = revision;
			link.append( img );
			container.append( link );
			return link;
		}

		it( 'replaces the image inside its link with a labelled canvas of the exact rendition', async () => {
			const link = image( 'v1:10:plan', '42' );
			const api = { get: jest.fn( () => Promise.resolve( { layersread: { bindings: { 'v1:10:plan': pdfBundle } } } ) ) };
			const dispose = await mount.loadInline( container, api, 'Owner', 42 );
			expect( api.get.mock.calls[ 0 ][ 0 ].binding ).toEqual( [ 'v1:10:plan' ] );
			expect( link.querySelector( 'img' ) ).toBeNull();
			const host = link.querySelector( '.layers-bound-file-view' );
			expect( host.style.width ).toBe( '240px' );
			const canvas = host.querySelector( 'canvas' );
			expect( canvas.getAttribute( 'role' ) ).toBe( 'img' );
			expect( canvas.getAttribute( 'aria-label' ) ).toBe( 'Site plan' );
			expect( host.querySelector( 'figcaption' ) ).toBeNull();
			const call = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ];
			expect( call[ 5 ] ).toEqual( pdfBundle.source );
			dispose();
		} );

		it.each( [ undefined, false, 'true' ] )( 'retains the native image without strict archive proof (%s)', archived => {
			const link = image( 'v1:10:plan', '42' );
			const native = link.querySelector( 'img' );
			native.setAttribute( 'data-layers-archive-source', '1' );
			mount.mountInline( container, { 'v1:10:plan': { ...pdfBundle, source: { ...pdfBundle.source, archived } } } );
			expect( link.querySelector( 'img' ) ).toBe( native );
			expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
		} );

		it.each( [ 'paint', 'failure', 'changed' ] )( 'waits for an archived rendition to paint (%s)', result => {
			require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
			require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
			require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
			document.body.append( container );
			const link = image( 'v1:10:plan', '42' );
			const native = link.querySelector( 'img' );
			native.setAttribute( 'data-layers-archive-source', '1' );
			native.setAttribute( 'src', '/current-thumbnail.jpg' );
			const admitted = { ...pdfBundle, pageId: 10, source: { ...pdfBundle.source, archived: true } };
			const dispose = mount.mountInline( container, { 'v1:10:plan': admitted } );
			const [ canvas, , failed, , , source, , painted ] = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ];
			try {
				expect( link.querySelector( 'img' ) ).toBe( native );
				expect( canvas.isConnected ).toBe( false );
				expect( source.url ).toBe( pdfBundle.source.url );
				if ( result === 'paint' ) {
					painted();
					expect( link.querySelector( 'canvas' ) ).toBe( canvas );
					expect( container.querySelector( '.layers-viewer-overlay-btn--view' ) ).not.toBeNull();
				} else {
					if ( result === 'changed' ) {
						native.setAttribute( 'src', '/another-thumbnail.jpg' );
						painted();
					} else { failed(); }
					expect( link.querySelector( 'img' ) ).toBe( native );
					expect( link.querySelector( 'canvas' ) ).toBeNull();
					expect( link.querySelector( '[role="status"]' ) ).toBeNull();
				}
			} finally {
				dispose();
				container.remove();
			}
			expect( link.querySelector( 'img' ) ).toBe( native );
		} );

		it( 'discards an inline response when the original archive marker is removed', async () => {
			const link = image( 'v1:10:plan', '42' );
			const native = link.querySelector( 'img' );
			native.setAttribute( 'data-layers-archive-source', '1' );
			const admitted = { ...pdfBundle, source: { ...pdfBundle.source, archived: true } };
			const api = { get: jest.fn( async () => ( { layersread: { bindings: { 'v1:10:plan': admitted } } } ) ) };
			const pending = mount.loadInline( container, api, 'Owner', 42 );
			native.removeAttribute( 'data-layers-archive-source' );
			const dispose = await pending;
			expect( link.querySelector( 'img' ) ).toBe( native );
			expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
			dispose();
		} );

		describe( 'current embeds with exact source proof', () => {
			const binding = 'v1:10:plan';
			const marker = 'data-layers-exact-binding';
			let previousObserver, previousRenderer, previousLoader, observe, unobserve, disconnect, intersect;

			beforeEach( () => {
				require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
				require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
				require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
				previousObserver = window.IntersectionObserver;
				previousRenderer = window.Layers.Viewer.PdfRenderer;
				previousLoader = mw.loader;
				observe = jest.fn();
				unobserve = jest.fn();
				disconnect = jest.fn();
				window.IntersectionObserver = jest.fn( function ( callback ) {
					intersect = target => callback( [ { target, isIntersecting: true } ] );
					Object.assign( this, { observe, unobserve, disconnect } );
				} );
				document.body.append( container );
			} );

			afterEach( () => {
				window.IntersectionObserver = previousObserver;
				window.Layers.Viewer.PdfRenderer = previousRenderer;
				mw.loader = previousLoader;
				container.remove();
			} );

			function occurrence() {
				const link = image( binding, '42' );
				link.setAttribute( 'href', '/wiki/Original_target' );
				const native = link.querySelector( 'img' );
				native.setAttribute( 'src', '/current-thumbnail.jpg' );
				native.setAttribute( marker, '1' );
				return { link, native };
			}

			function admitted( kind, source = {} ) {
				const pin = { ...pdfBundle.surface.source };
				if ( kind === 'image' ) {
					pin.fileTitle = 'File:Plan.png';
					pin.page = 1;
				}
				return { ...pdfBundle, pageId: 10, surface: { ...pdfBundle.surface, kind, source: pin },
					source: { ...pdfBundle.source, assetUrl: '/rest.php/layers/v0/' + kind, exactVersion: true,
						...( kind === 'pdf' ? { pageCount: 3 } : {} ), ...source } };
			}

			it.each( [
				[ 'the asset is missing', undefined, true, '1' ],
				[ 'the asset is foreign', 'https://foreign.test/asset', true, '1' ],
				[ 'the flag is a string', '/asset', 'true', '1' ],
				[ 'the marker is malformed', '/asset', true, '2' ]
			] )( 'keeps the native picture when %s', ( name, assetUrl, exactVersion, value ) => {
				const { link, native } = occurrence();
				native.setAttribute( marker, value );
				const bundle = admitted( 'image', { assetUrl, exactVersion } );
				const dispose = mount.mountInline( container, { [ binding ]: bundle } );
				try {
					expect( link.querySelector( 'img' ) ).toBe( native );
					expect( native.getAttribute( 'src' ) ).toBe( '/current-thumbnail.jpg' );
					expect( observe ).not.toHaveBeenCalled();
					expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
				} finally { dispose(); }
			} );

			it( 'keeps each repeated native link until its exact focused or visible image paints', () => {
				const first = occurrence(), second = occurrence();
				const bundle = admitted( 'image' );
				const dispose = mount.mountInline( container, { [ binding ]: bundle } );
				try {
					expect( window.IntersectionObserver ).toHaveBeenCalledTimes( 1 );
					expect( observe.mock.calls ).toEqual( [ [ first.native ], [ second.native ] ] );
					expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();

					first.link.focus();
					const [ canvas, , , , , source, , painted ] = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ];
					expect( source.url ).toBe( new URL( bundle.source.assetUrl, location.href ).href );
					expect( first.link.querySelector( 'img' ) ).toBe( first.native );
					expect( canvas.isConnected ).toBe( false );
					painted();
					expect( first.link.querySelector( 'canvas' ) ).toBe( canvas );
					expect( first.link.getAttribute( 'href' ) ).toBe( '/wiki/Original_target' );
					expect( first.link.querySelector( 'button' ) ).toBeNull();
					expect( document.activeElement ).toBe( first.link );
					expect( container.querySelectorAll( '.layers-viewer-overlay-btn--view' ) ).toHaveLength( 1 );
					expect( second.link.querySelector( 'img' ) ).toBe( second.native );

					intersect( second.native );
					const failed = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 1 ][ 2 ];
					failed();
					expect( second.link.querySelector( 'img' ) ).toBe( second.native );
					expect( second.link.querySelector( 'canvas' ) ).toBeNull();
				} finally { dispose(); }
				expect( first.link.querySelector( 'img' ) ).toBe( first.native );
				expect( disconnect ).toHaveBeenCalledTimes( 1 );
			} );

			it( 'discards an exact-source response when its original marker is removed', async () => {
				const { link, native } = occurrence();
				const api = { get: jest.fn( async () => ( { layersread: { bindings: { [ binding ]: admitted( 'image' ) } } } ) ) };
				const pending = mount.loadInline( container, api, 'Owner', 42 );
				native.removeAttribute( marker );
				const dispose = await pending;
				try {
					expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { exactsource: true } ) );
					expect( link.querySelector( 'img' ) ).toBe( native );
					expect( observe ).not.toHaveBeenCalled();
					expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
				} finally { dispose(); }
			} );

			it.each( [ 'paint', 'changed marker', 'dispose', 'wrong page count' ] )(
				'renders a repeated PDF inline without loading the full-size viewer (%s)', async result => {
					const { link, native } = occurrence();
					const bundle = admitted( 'pdf' );
					let finish;
					const rendering = new Promise( resolve => { finish = resolve; } );
					const renderer = { renderPage: jest.fn( () => rendering ), destroy: jest.fn() };
					window.Layers.Viewer.PdfRenderer = jest.fn( function () { return renderer; } );
					mw.loader = { using: jest.fn( async () => {} ) };
					const dispose = mount.mountInline( container, { [ binding ]: bundle } );
					try {
						expect( mw.loader.using ).not.toHaveBeenCalled();
						intersect( native );
						await Promise.resolve();
						expect( mw.loader.using.mock.calls ).toEqual( [ [ 'ext.layers.viewer.pdf' ] ] );
						expect( renderer.renderPage ).toHaveBeenCalledWith(
							new URL( bundle.source.assetUrl, location.href ).href, 2,
							expect.objectContaining( { exactVersion: true, expectedPageCount: 3, signal: expect.any( AbortSignal ) } )
						);
						const [ , , options ] = renderer.renderPage.mock.calls[ 0 ];
						const dataUrl = 'data:image/png;base64,preview';
						expect( options.isCurrent() ).toBe( true );
						if ( result === 'changed marker' ) {
							native.removeAttribute( marker );
							expect( options.isCurrent() ).toBe( false );
						}
						if ( result === 'dispose' ) {
							dispose();
							expect( options.signal.aborted ).toBe( true );
						}
						finish( { dataUrl, pageCount: result === 'wrong page count' ? 4 : 3, width: 240, height: 180 } );
						await rendering;
						expect( link.querySelector( 'img' ) ).toBe( native );
						if ( result === 'paint' ) {
							const [ canvas, , , , , source, , painted ] = window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ];
							expect( source ).toEqual( { url: dataUrl, width: 240, height: 180, rasterizedPdf: true } );
							expect( canvas.isConnected ).toBe( false );
							painted();
							expect( link.querySelector( 'canvas' ) ).toBe( canvas );
						} else {
							expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
						}
					} finally { if ( result !== 'dispose' ) { dispose(); } }
					expect( renderer.destroy ).toHaveBeenCalledTimes( 1 );
					expect( link.querySelector( 'img' ) ).toBe( native );
				}
			);
		} );

		it( 'gives the canvas host the image\'s own box, so the page layout does not move', () => {
			const link = image( 'v1:10:plan', '42' );
			const img = link.querySelector( 'img' );
			img.style.verticalAlign = 'middle';
			img.style.border = '1px solid rgb(200, 204, 209)';
			img.style.padding = '0px';
			img.style.margin = '3px';
			mount.mountInline( container, { 'v1:10:plan': pdfBundle } );
			const host = link.querySelector( '.layers-bound-file-view' );
			expect( host.style.verticalAlign ).toBe( 'middle' );
			expect( host.style.borderTopWidth ).toBe( '1px' );
			expect( host.style.borderLeftStyle ).toBe( 'solid' );
			expect( host.style.borderBottomColor ).toBe( 'rgb(200, 204, 209)' );
			expect( host.style.marginRight ).toBe( '3px' );
			expect( host.style.display ).toBe( 'inline-block' );
		} );

		it( 'never puts an image surface in a slide host or a slide in an image host', () => {
			const link = image( 'v1:10:a', '42' );
			const slide = document.createElement( 'div' );
			slide.className = 'layers-bound-slide';
			slide.dataset.layersBinding = 'v1:10:plan';
			slide.dataset.layersRevision = '42';
			slide.textContent = 'Unavailable';
			container.append( slide );
			mount.mountInline( container, { 'v1:10:a': bundle, 'v1:10:plan': pdfBundle } );
			expect( link.querySelector( 'img' ) ).not.toBeNull();
			expect( slide.textContent ).toBe( 'Unavailable' );
			expect( window.Layers.Viewer.renderPageOwnedRevision ).not.toHaveBeenCalled();
		} );

		it( 'leaves the plain image when its drawing is unavailable or from another revision', () => {
			const current = image( 'v1:10:plan', '42' );
			const stale = image( 'v1:10:plan', '41' );
			mount.mountInline( container, {} );
			expect( container.querySelectorAll( 'img' ) ).toHaveLength( 2 );
			mount.mountInline( container, { 'v1:10:plan': pdfBundle } );
			expect( current.querySelector( 'img' ) ).toBeNull();
			expect( stale.querySelector( 'img' ) ).not.toBeNull();
		} );
	} );

	describe( 'inline loading through the read API', () => {
		function host( binding, revision ) {
			const el = document.createElement( 'div' );
			el.className = 'layers-bound-slide';
			el.dataset.layersBinding = binding;
			el.dataset.layersRevision = revision;
			el.textContent = 'Unavailable';
			container.append( el );
			return el;
		}

		it( 'requests only bindings of the displayed revision, once each, and mounts the reply', async () => {
			host( 'v1:10:a', '42' );
			host( 'v1:10:a', '42' );
			host( 'v1:10:b', '41' );
			const api = { get: jest.fn( () => Promise.resolve( { layersread: { bindings: { 'v1:10:a': bundle } } } ) ) };
			const dispose = await mount.loadInline( container, api, 'Owner', 42 );
			expect( api.get ).toHaveBeenCalledTimes( 1 );
			expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2, owner: 'Owner',
				revid: 42, binding: [ 'v1:10:a' ], controls: 1 } );
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 2 );
			expect( container.children[ 2 ].textContent ).toBe( 'Unavailable' );
			dispose();
		} );

		it( 'splits large pages into API-sized requests', async () => {
			for ( let i = 0; i < 51; i++ ) {
				host( 'v1:10:s' + i, '42' );
			}
			const api = { get: jest.fn( () => Promise.resolve( { layersread: { bindings: [] } } ) ) };
			await mount.loadInline( container, api, 'Owner', 42 );
			expect( api.get.mock.calls.map( ( call ) => call[ 0 ].binding.length ) ).toEqual( [ 50, 1 ] );
		} );

		it( 'leaves placeholders unavailable when the read fails or nothing is bound', async () => {
			host( 'v1:10:a', '42' );
			const failing = { get: jest.fn( () => Promise.reject( new Error( 'private' ) ) ) };
			( await mount.loadInline( container, failing, 'Owner', 42 ) )();
			expect( container.textContent ).toBe( 'Unavailable' );
			const unused = { get: jest.fn() };
			await mount.loadInline( container, unused, 'Owner', 7 );
			expect( unused.get ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'diff comparison', () => {
		function side( binding, revision ) {
			const el = document.createElement( 'div' );
			el.className = 'layers-drawing-diff-view';
			el.dataset.layersBinding = binding;
			el.dataset.layersRevision = revision;
			el.innerHTML = '<span class="layers-drawing-diff__loading">Loading layers...</span><span>Unavailable</span>';
			container.append( el );
			return el;
		}

		function reply( revision, bindings ) {
			return { layersread: { bindings: Object.fromEntries( bindings.map( key => [ key, {
				...bundle, pageId: 10, revisionId: revision, surface: { ...bundle.surface, id: key.split( ':' )[ 2 ] }
			} ] ) ) } };
		}

		it.each( [ 1, 50, 51, 100 ] )( 'fetches all %i changes on each side in bounded batches', async count => {
			const keys = Array.from( { length: count }, ( _, i ) => 'v1:10:cell' + i );
			for ( const key of keys ) { side( key, '41' ); side( key, '42' ); }
			side( keys[ 0 ], '42' );
			const get = jest.fn( ( { binding, revid } ) => reply( revid, binding ) );
			const dispose = await mount.loadComparison( container, { get }, 'Owner' );
			expect( get ).toHaveBeenCalledTimes( Math.ceil( count / 50 ) * 2 );
			for ( const id of [ 41, 42 ] ) {
				const calls = get.mock.calls.map( ( [ arg ] ) => arg ).filter( arg => arg.revid === id );
				expect( calls.every( arg => arg.binding.length <= 50 && !arg.controls ) ).toBe( true );
				expect( calls.flatMap( arg => arg.binding ) ).toEqual( keys );
			}
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 2 * count + 1 );
			dispose();
			expect( cleanup ).toHaveBeenCalledTimes( 2 * count + 1 );
		} );

		it( 'keeps the successful batch while a later comparison waits and fails', async () => {
			const hosts = Array.from( { length: 51 }, ( _, i ) => side( 'v1:10:cell' + i, '41' ) );
			let refuse;
			const pending = new Promise( ( resolve, reject ) => { refuse = reject; } );
			const get = jest.fn( ( { binding } ) => binding.length === 50 ? reply( 41, binding ) : pending );
			const loading = mount.loadComparison( container, { get }, 'Owner' );
			await new Promise( resolve => setTimeout( resolve, 0 ) );
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 50 );
			expect( hosts[ 50 ].querySelector( '.layers-drawing-diff__loading' ) ).not.toBeNull();
			expect( get ).toHaveBeenCalledTimes( 2 );
			refuse( new Error( 'private' ) );
			const dispose = await loading;
			expect( hosts[ 50 ].textContent ).toBe( 'Unavailable' );
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 50 );
			dispose();
		} );

		it( 'disposes completed sides on pagehide and ignores a later response', async () => {
			side( 'v1:10:old', '41' );
			side( 'v1:10:new', '42' );
			let finish;
			const later = new Promise( resolve => { finish = resolve; } );
			const get = ( { binding, revid } ) => revid === 41 ? reply( 41, binding ) : later;
			const loading = mount.loadComparison( container, { get }, 'Owner' );
			await new Promise( resolve => setTimeout( resolve, 0 ) );
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 1 );
			window.dispatchEvent( new Event( 'pagehide' ) );
			expect( cleanup ).toHaveBeenCalledTimes( 1 );
			finish( reply( 42, [ 'v1:10:new' ] ) );
			const dispose = await loading;
			expect( container.querySelector( 'canvas' ) ).toBeNull();
			dispose();
			expect( cleanup ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'mounts a late comparison reply only in its original unchanged occurrence', async () => {
			const hosts = Array.from( { length: 5 }, () => side( 'v1:10:a', '41' ) );
			let finish;
			const response = new Promise( resolve => { finish = resolve; } );
			const loading = mount.loadComparison( container, { get: () => response }, 'Owner' );
			hosts[ 0 ].dataset.layersBinding = 'v1:10:changed';
			hosts[ 1 ].dataset.layersRevision = '42';
			hosts[ 2 ].classList.remove( 'layers-drawing-diff-view' );
			hosts[ 3 ].replaceWith( hosts[ 3 ].cloneNode( true ) );
			finish( reply( 41, [ 'v1:10:a' ] ) );
			const dispose = await loading;
			for ( const host of hosts.slice( 0, 4 ) ) {
				expect( host.querySelector( 'canvas' ) ).toBeNull();
				expect( host.querySelector( '.layers-drawing-diff__loading' ) ).not.toBeNull();
			}
			expect( container.querySelectorAll( 'canvas' ) ).toHaveLength( 1 );
			expect( hosts[ 4 ].querySelector( 'canvas' ) ).not.toBeNull();
			dispose();
			expect( cleanup ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'removes pending text for invalid owners and synchronous request errors', async () => {
			side( 'v1:10:a', '41' );
			const get = jest.fn( () => { throw new Error( 'private' ); } );
			( await mount.loadComparison( container, { get }, '' ) )();
			expect( get ).not.toHaveBeenCalled();
			expect( container.textContent ).toBe( 'Unavailable' );
			container.replaceChildren();
			side( 'v1:10:b', '42' );
			( await mount.loadComparison( container, { get }, 'Owner' ) )();
			expect( container.textContent ).toBe( 'Unavailable' );
		} );

		it( 'isolates missing and mismatched bindings without mounting a different layer set', async () => {
			const hosts = [ 'a', 'b', 'c', 'd' ].map( id => side( 'v1:10:' + id, '41' ) );
			const result = reply( 41, [ 'v1:10:a', 'v1:10:b', 'v1:10:d' ] );
			result.layersread.bindings[ 'v1:10:a' ].pageId = 999;
			result.layersread.bindings[ 'v1:10:b' ].surface.id = 'wrong';
			const dispose = await mount.loadComparison( container, { get: () => result }, 'Owner' );
			expect( hosts.slice( 0, 3 ).map( host => host.textContent ) ).toEqual( Array( 3 ).fill( 'Unavailable' ) );
			expect( hosts[ 3 ].querySelector( 'canvas' ) ).not.toBeNull();
			dispose();
		} );

		it( 'reads each side at its own revision and mounts only matching replies', async () => {
			const before = side( 'v1:10:a', '41' );
			const after = side( 'v1:10:a', '42' );
			const api = { get: jest.fn( ( params ) => Promise.resolve( reply( params.revid === 41 ? 41 : 99, params.binding ) ) ) };
			const dispose = await mount.loadComparison( container, api, 'Owner' );
			expect( api.get.mock.calls.map( ( call ) => [ call[ 0 ].revid, call[ 0 ].binding ] ) )
				.toEqual( [ [ 41, [ 'v1:10:a' ] ], [ 42, [ 'v1:10:a' ] ] ] );
			expect( before.querySelector( 'canvas' ) ).not.toBeNull();
			// A reply for a different revision never fills a side.
			expect( after.textContent ).toBe( 'Unavailable' );
			dispose();
			expect( cleanup ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'leaves sides unavailable when a read fails and ignores malformed hosts', async () => {
			side( 'v1:10:a', '41' );
			side( 'v1:10:b', 'latest' );
			const api = { get: jest.fn( () => Promise.reject( new Error( 'private' ) ) ) };
			( await mount.loadComparison( container, api, 'Owner' ) )();
			expect( api.get ).toHaveBeenCalledTimes( 1 );
			expect( container.textContent ).toBe( 'UnavailableUnavailable' );
		} );
	} );
} );
