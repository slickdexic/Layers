'use strict';

const fixture = require( '../fixtures/revisions/slide-document-v1.json' );

describe( 'Page-owned inline read scheduling', () => {
	let oldReady, oldApi, oldConfig, oldMsg, oldState, oldLayers, api, config, ready, bundle;
	beforeEach( () => {
		jest.resetModules();
		oldReady = global.$; oldApi = mw.Api; oldConfig = mw.config.get;
		oldMsg = mw.msg; mw.msg = jest.fn( key => key );
		oldState = Object.getOwnPropertyDescriptor( document, 'readyState' );
		oldLayers = window.Layers;
		Object.defineProperty( document, 'readyState', { configurable: true, value: 'complete' } );
		document.body.innerHTML = '';
		require( '../../resources/ext.layers.shared/DrawingFields.js' );
		require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
		require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
		require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
		window.Layers.Viewer.renderPageOwnedRevision = jest.fn( () => jest.fn() );
		window.Layers.lightbox = { open: jest.fn(), close: jest.fn() };
		bundle = { owner: 'Owner', pageId: 10, revisionId: 42, surface: fixture.surfaces[ 0 ], editUrl: '/edit-exact' };
		api = { get: jest.fn( () => Promise.resolve( { layersread: { bindings: { 'v1:10:presentation': bundle } } } ) ) };
		config = { wgAction: 'view', wgPageName: 'Owner', wgRevisionId: 42, wgCurRevisionId: 42 };
		mw.config.get = key => config[ key ]; mw.Api = jest.fn( () => api );
		global.$ = callback => { ready = callback; };
	} );
	afterEach( () => {
		window.dispatchEvent( new Event( 'pagehide' ) );
		document.body.innerHTML = '';
		global.$ = oldReady; mw.Api = oldApi; mw.config.get = oldConfig; mw.msg = oldMsg; window.Layers = oldLayers;
		if ( oldState ) { Object.defineProperty( document, 'readyState', oldState ); }
		else { delete document.readyState; }
	} );
	function host( id = 'presentation', revision = 42 ) {
		const node = document.createElement( 'div' ); node.className = 'layers-bound-slide';
		node.dataset.layersBinding = 'v1:10:' + id; node.dataset.layersRevision = String( revision );
		node.textContent = 'Unavailable'; document.body.append( node ); return node;
	}
	function install() {
		let result;
		jest.isolateModules( () => {
			require( '../../resources/ext.layers/viewer/PageOwnedInlineRead.js' );
			result = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
		} );
		return result;
	}
	async function settle() { for ( let i = 0; i < 12; i++ ) { await Promise.resolve(); } }

	it( 'reads only the saved base within the submitted preview with draft fields and no edit controls', async () => {
		const outside = host();
		const preview = document.createElement( 'div' );
		preview.id = 'wikiPreview';
		document.body.append( preview );
		const inside = host();
		preview.append( inside );
		config.wgPageName = 'Special:FormEdit';
		config.wgRevisionId = 0;
		config.wgLayersFormPreview = { owner: 'Owner', revisionId: 42,
			fields: { '["presentation","Pressure","19 bar"]': true } };
		bundle.surface = { ...bundle.surface, layers: [ { ...bundle.surface.layers[ 0 ], text: '{{Pressure}}' } ] };
		install();
		expect( api.get ).not.toHaveBeenCalled();
		ready(); await settle();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2,
			owner: 'Owner', revid: 42, binding: [ 'v1:10:presentation' ] } );
		expect( outside.querySelector( 'canvas' ) ).toBeNull();
		expect( inside.querySelector( 'canvas' ) ).not.toBeNull();
		expect( inside.querySelector( '.layers-viewer-overlay-btn--edit' ) ).toBeNull();
		expect( inside.querySelector( '.layers-viewer-overlay-btn--view' ) ).not.toBeNull();
		expect( window.Layers.Viewer.renderPageOwnedRevision.mock.calls[ 0 ][ 1 ].layers[ 0 ].text ).toBe( '19 bar' );
	} );
	it( 'does not read stale render markers after final preview admission is refused', async () => {
		const preview = document.createElement( 'div' ); preview.id = 'wikiPreview';
		document.body.append( preview ); preview.append( host() );
		config.wgLayersFormPreview = { unavailable: true };
		install(); ready(); await settle();
		expect( api.get ).not.toHaveBeenCalled();
		expect( preview.querySelector( 'canvas, .layers-viewer-overlay' ) ).toBeNull();
	} );
	it( 'does not fall back to a document-wide read if the preview root is absent', async () => {
		host();
		config.wgLayersFormPreview = { owner: 'Owner', revisionId: 42, fields: {} };
		install(); ready(); await settle();
		expect( api.get ).not.toHaveBeenCalled();
	} );

	it( 'starts one exact authorized read before ready but leaves mounting at ready', async () => {
		host(); install();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2, owner: 'Owner',
			revid: 42, binding: [ 'v1:10:presentation' ], controls: 1 } );
		await settle(); expect( document.querySelector( 'canvas' ) ).toBeNull();
		ready(); await settle();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( document.querySelectorAll( '.layers-viewer-overlay-btn--view' ) ).toHaveLength( 1 );
	} );
	it( 'reuses a pending response once and preserves duplicate embed mounts', async () => {
		let resolve; api.get.mockReturnValue( new Promise( done => { resolve = done; } ) );
		host(); host(); install(); expect( api.get ).toHaveBeenCalledTimes( 1 );
		ready(); await settle(); expect( document.querySelector( 'canvas' ) ).toBeNull();
		resolve( { layersread: { bindings: { 'v1:10:presentation': bundle } } } ); await settle();
		expect( document.querySelectorAll( 'canvas' ) ).toHaveLength( 2 );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );
	it.each( [ 'owner', 'revision', 'bindings' ] )( 'reads afresh when %s changes before ready', async change => {
		const node = host(); api.get.mockResolvedValueOnce( { layersread: { bindings: { 'v1:10:presentation': bundle } } } );
		install(); expect( api.get ).toHaveBeenCalledTimes( 1 ); await settle();
		if ( change === 'owner' ) { config.wgPageName = 'Other owner'; }
		if ( change === 'revision' ) { config.wgRevisionId = 43; node.dataset.layersRevision = '43'; }
		if ( change === 'bindings' ) { node.dataset.layersBinding = 'v1:10:other'; }
		api.get.mockResolvedValue( { layersread: { bindings: {} } } );
		ready(); await settle(); expect( api.get ).toHaveBeenCalledTimes( 2 );
		expect( api.get.mock.calls[ 1 ][ 0 ] ).toMatchObject( { owner: config.wgPageName, revid: config.wgRevisionId,
			binding: [ node.dataset.layersBinding ] } );
		expect( document.querySelector( 'canvas' ) ).toBeNull();
	} );
	it( 'drops the early read after pagehide instead of reusing it later', async () => {
		host(); install(); expect( api.get ).toHaveBeenCalledTimes( 1 ); await settle();
		window.dispatchEvent( new Event( 'pagehide' ) ); api.get.mockResolvedValue( { layersread: { bindings: {} } } );
		ready(); await settle(); expect( api.get ).toHaveBeenCalledTimes( 2 );
		expect( document.querySelector( 'canvas' ) ).toBeNull();
	} );
	it.each( [ 'rejection', 'throw' ] )( 'does not retry or expose a transport %s', async failure => {
		host(); api.get.mockImplementation( () => {
			if ( failure === 'throw' ) { throw new Error( 'private refusal' ); }
			return Promise.reject( new Error( 'private refusal' ) );
		} );
		install(); expect( api.get ).toHaveBeenCalledTimes( 1 ); ready(); await settle();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( document.body.textContent ).not.toContain( 'private refusal' );
		expect( document.querySelector( 'canvas' ) ).toBeNull();
	} );
	it( 'keeps existing deferred startup while the document is still parsing', async () => {
		Object.defineProperty( document, 'readyState', { configurable: true, value: 'loading' } );
		host(); install(); expect( api.get ).not.toHaveBeenCalled(); ready(); await settle();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'registers the read module without renderer dependencies', () => {
		const modules = require( '../../extension.json' ).ResourceModules;
		expect( modules[ 'ext.layers.history' ].dependencies ).toContain( 'ext.layers.history.read' );
		expect( modules[ 'ext.layers.history.read' ].dependencies ).toEqual( [ 'jquery', 'mediawiki.api' ] );
		expect( modules[ 'ext.layers.history.read' ].scripts ).toEqual( [ 'ext.layers/viewer/PageOwnedInlineRead.js' ] );
	} );
	it.each( [ 'empty', 'history', 'comparison', 'other action' ] )( 'does not start an early read for %s', reason => {
		if ( reason !== 'empty' ) { host(); }
		if ( reason === 'history' ) { const node = document.createElement( 'div' ); node.id = 'layers-history-container'; document.body.append( node ); }
		if ( reason === 'comparison' ) { const node = document.createElement( 'div' ); node.className = 'layers-drawing-diff-view'; document.body.append( node ); }
		if ( reason === 'other action' ) { config.wgAction = 'edit'; }
		install(); expect( api.get ).not.toHaveBeenCalled();
	} );
	describe.each( [ true, false ] )( 'article reads with early startup %s', early => {
		function start( count ) {
			const nodes = Array.from( { length: count }, ( _, i ) => host( 'surface-' + i ) );
			for ( const node of nodes ) {
				node.dataset.layersUnavailable = 'Unavailable';
				node.textContent = 'Waiting';
			}
			const requests = [];
			api.get.mockImplementation( () => new Promise( ( resolve, reject ) => {
				requests.push( { resolve, reject } );
			} ) );
			if ( early ) {
				install();
			} else {
				require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
			}
			ready();
			return { nodes, requests };
		}

		it.each( [ 1, 2, 50, 51, 100 ] )( 'limits the retry hint to the refused group of %i slides', async count => {
			const { nodes, requests } = start( count );
			await settle();
			const blocked = count === 51 ? 1 : 0;
			requests[ blocked ].reject( 'ratelimited' );
			await settle();
			const denied = nodes[ blocked * 50 ];
			expect( denied.textContent ).toBe( 'layers-slide-read-limit' );
			expect( denied.querySelector( 'canvas, button, a, [role="alert"]' ) ).toBeNull();
			if ( count > 50 ) {
				const other = 1 - blocked;
				const node = nodes[ other * 50 ];
				const binding = node.dataset.layersBinding;
				expect( node.textContent ).toBe( 'Waiting' );
				requests[ other ].resolve( { layersread: { bindings: { [ binding ]: bundle } } } );
				await settle();
				expect( node.querySelector( 'canvas' ) ).not.toBeNull();
				expect( nodes[ other * 50 + 1 ].textContent ).toBe( 'Unavailable' );
				expect( denied.textContent ).toBe( 'layers-slide-read-limit' );
			}
			expect( api.get ).toHaveBeenCalledTimes( Math.ceil( count / 50 ) );
		} );

		it( 'keeps permission denials separate from rate limits', async () => {
			const { nodes, requests } = start( 1 );
			await settle();
			requests[ 0 ].reject( 'permissiondenied' );
			await settle();
			expect( nodes[ 0 ].textContent ).toBe( 'Unavailable' );
		} );

		it.each( [ 'owner', 'revision', 'element', 'binding', 'host revision', 'pagehide' ] )(
			'ignores a late result after a change to %s', async change => {
				const { nodes, requests } = start( 1 );
				await settle();
				const node = nodes[ 0 ];
				const binding = node.dataset.layersBinding;
				if ( change === 'owner' ) { config.wgPageName = 'Other'; }
				if ( change === 'revision' ) { config.wgRevisionId++; }
				if ( change === 'element' ) { node.replaceWith( node.cloneNode( true ) ); }
				if ( change === 'binding' ) { node.dataset.layersBinding = 'v1:10:other'; }
				if ( change === 'host revision' ) { node.dataset.layersRevision = '43'; }
				if ( change === 'pagehide' ) { window.dispatchEvent( new Event( 'pagehide' ) ); }
				if ( change === 'owner' || change === 'element' ) {
					requests[ 0 ].resolve( { layersread: { bindings: { [ binding ]: bundle } } } );
				} else {
					requests[ 0 ].reject( 'ratelimited' );
				}
				await settle();
				expect( document.querySelector( '.layers-bound-slide' ).textContent ).toBe( 'Waiting' );
				expect( document.querySelector( 'canvas' ) ).toBeNull();
			}
		);
	} );

	it( 'can consume one pending request from an earlier reader without a second read', async () => {
		const node = host();
		window.Layers.InlineRead = { take: () => Promise.resolve( { 'v1:10:presentation': bundle } ) };
		const mount = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
		const dispose = await mount.loadInline( document, api, 'Owner', 42 );
		expect( node.querySelector( 'canvas' ) ).not.toBeNull();
		expect( api.get ).not.toHaveBeenCalled();
		dispose();
	} );

	it( 'accepts the binding list from an earlier renderer', async () => {
		host();
		install();
		const read = window.Layers.InlineRead.take( document, 'Owner', 42, [ 'v1:10:presentation' ] );
		expect( await read.batches[ 0 ].pending ).toEqual( { 'v1:10:presentation': bundle } );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the existing fifty-binding batches and ignores duplicate or other-revision hosts', () => {
		for ( let i = 0; i < 55; i++ ) { host( 'surface-' + i ); }
		host( 'surface-0' ); host( 'not-current', 41 ); install();
		expect( api.get ).toHaveBeenCalledTimes( 2 );
		expect( api.get.mock.calls[ 0 ][ 0 ].binding ).toHaveLength( 50 );
		expect( api.get.mock.calls[ 1 ][ 0 ].binding ).toHaveLength( 5 );
	} );
	it.each( [ 0, 1 ] )( 'mounts completed early batch %i while another batch is pending', async first => {
		const nodes = [];
		for ( let i = 0; i < 51; i++ ) {
			const node = host( 'surface-' + i ); node.textContent = '';
			node.dataset.layersUnavailable = 'Unavailable'; nodes.push( node );
		}
		const duplicate = host( 'surface-0' );
		const resolve = [];
		api.get.mockImplementation( () => new Promise( done => resolve.push( done ) ) );
		install(); ready(); await settle();
		const response = index => {
			const id = index === 0 ? 'surface-0' : 'surface-50';
			return { layersread: { bindings: { [ 'v1:10:' + id ]: Object.assign( {}, bundle,
				{ surface: Object.assign( {}, bundle.surface, { id } ) } ) } } };
		};
		resolve[ first ]( response( first ) ); await settle();
		expect( nodes[ first === 0 ? 0 : 50 ].querySelector( 'canvas' ) ).not.toBeNull();
		expect( nodes[ first === 0 ? 50 : 0 ].textContent ).toBe( '' );
		resolve[ 1 - first ]( response( 1 - first ) ); await settle();
		expect( nodes[ 0 ].querySelector( 'canvas' ) ).not.toBeNull();
		expect( nodes[ 50 ].querySelector( 'canvas' ) ).not.toBeNull();
		expect( duplicate.querySelector( 'canvas' ) ).not.toBeNull();
	} );
	it( 'does not mount a late batch after navigation', async () => {
		const nodes = [];
		for ( let i = 0; i < 51; i++ ) { nodes.push( host( 'surface-' + i ) ); }
		const resolve = [];
		api.get.mockImplementation( () => new Promise( done => resolve.push( done ) ) );
		install(); ready(); await settle();
		const part = id => ( { layersread: { bindings: { [ 'v1:10:' + id ]: Object.assign( {}, bundle,
			{ surface: Object.assign( {}, bundle.surface, { id } ) } ) } } } );
		resolve[ 0 ]( part( 'surface-0' ) ); await settle();
		expect( nodes[ 0 ].querySelector( 'canvas' ) ).not.toBeNull();
		window.dispatchEvent( new Event( 'pagehide' ) );
		resolve[ 1 ]( part( 'surface-50' ) ); await settle();
		expect( nodes[ 50 ].querySelector( 'canvas' ) ).toBeNull();
	} );
	it( 'mounts fallback batches independently and ignores responses for another batch', async () => {
		const nodes = [];
		for ( let i = 0; i < 51; i++ ) {
			const node = host( 'surface-' + i ); node.textContent = '';
			node.dataset.layersUnavailable = 'Unavailable'; nodes.push( node );
		}
		const resolve = [];
		api.get.mockImplementation( () => new Promise( done => resolve.push( done ) ) );
		let bootstrap;
		jest.isolateModules( () => { bootstrap = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' ); } );
		const pending = bootstrap.loadInline( document, api, 'Owner', 42 ); await settle();
		const part = id => ( { layersread: { bindings: { [ 'v1:10:' + id ]: Object.assign( {}, bundle,
			{ surface: Object.assign( {}, bundle.surface, { id } ) } ) } } } );
		resolve[ 0 ]( part( 'surface-50' ) ); await settle();
		expect( nodes[ 50 ].textContent ).toBe( '' );
		expect( nodes[ 0 ].textContent ).toBe( 'Unavailable' );
		resolve[ 1 ]( part( 'surface-50' ) );
		const dispose = await pending;
		expect( nodes[ 50 ].querySelector( 'canvas' ) ).not.toBeNull();
		dispose();
	} );
	it( 'isolates a failed batch across 101 bindings while other batches continue', async () => {
		const nodes = [];
		for ( let i = 0; i < 101; i++ ) {
			const node = host( 'surface-' + i ); node.textContent = '';
			node.dataset.layersUnavailable = 'Unavailable'; nodes.push( node );
		}
		const requests = [];
		api.get.mockImplementation( () => new Promise( ( resolve, reject ) => requests.push( { resolve, reject } ) ) );
		let bootstrap;
		jest.isolateModules( () => { bootstrap = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' ); } );
		const pending = bootstrap.loadInline( document, api, 'Owner', 42 ); await settle();
		const part = id => ( { layersread: { bindings: { [ 'v1:10:' + id ]: Object.assign( {}, bundle,
			{ surface: Object.assign( {}, bundle.surface, { id } ) } ) } } } );
		requests[ 0 ].reject( new Error( 'private failure' ) );
		requests[ 2 ].resolve( part( 'surface-100' ) ); await settle();
		expect( nodes[ 0 ].textContent ).toBe( 'Unavailable' );
		expect( nodes[ 50 ].textContent ).toBe( '' );
		expect( nodes[ 100 ].querySelector( 'canvas' ) ).not.toBeNull();
		expect( document.body.textContent ).not.toContain( 'private failure' );
		requests[ 1 ].resolve( part( 'surface-50' ) );
		const dispose = await pending;
		expect( nodes[ 50 ].querySelector( 'canvas' ) ).not.toBeNull();
		dispose();
	} );
	it( 'does not mount a batch after the displayed revision changes', async () => {
		const nodes = [];
		for ( let i = 0; i < 51; i++ ) { nodes.push( host( 'surface-' + i ) ); }
		const resolve = [];
		api.get.mockImplementation( () => new Promise( done => resolve.push( done ) ) );
		install(); ready(); await settle(); config.wgRevisionId = 43;
		const part = id => ( { layersread: { bindings: { [ 'v1:10:' + id ]: Object.assign( {}, bundle,
			{ surface: Object.assign( {}, bundle.surface, { id } ) } ) } } } );
		resolve[ 0 ]( part( 'surface-0' ) ); resolve[ 1 ]( part( 'surface-50' ) ); await settle();
		expect( nodes[ 0 ].querySelector( 'canvas' ) ).toBeNull();
		expect( nodes[ 50 ].querySelector( 'canvas' ) ).toBeNull();
	} );
} );
