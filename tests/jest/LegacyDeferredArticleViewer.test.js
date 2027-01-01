/** @jest-environment jsdom */
'use strict';

describe( 'Authorized ordinary legacy article hydration', () => {
	const witness = 'a'.repeat( 64 );
	const layers = [ { id: 'ABCD-1', type: 'text', text: 'First' }, { id: 'ef12-2', type: 'text', text: 'Second' } ];
	const row = { name: 'Current layer set', revision: 3, baseWidth: 900, baseHeight: 1200,
		data: { layers, backgroundVisible: 0, backgroundOpacity: 0.4 } };
	const info = ( overrides = {} ) => ( { layersinfo: { page: 2, pageCount: 3, imageUrl: '/thumb/page2.png',
		sourceWitness: witness, sourceAssetUrl: '/rest.php/exact-source', sourceUrl: '/Doc.pdf', layerset: row, ...overrides } } );
	let Manager, manager, fallback, api, parser, viewer, overlay, freshness;
	const image = ( attributes = {}, anchor = false ) => {
		const container = document.createElement( anchor ? 'a' : 'div' );
		container.style.position = 'relative';
		const img = document.createElement( 'img' );
		img.setAttribute( 'src', '/thumb/Doc.pdf/page2-200px-Doc.pdf.png' );
		const target = anchor ? container : img;
		const marker = { 'data-layers-deferred': '1', 'data-layers-large': '1', 'data-file-name': 'Doc.pdf',
			'data-layers-intent': 'on', 'data-layers-source': witness, 'data-page': '2', ...attributes };
		for ( const [ key, value ] of Object.entries( marker ) ) { if ( value !== null ) { target.setAttribute( key, value ); } }
		container.appendChild( img );
		document.body.appendChild( container );
		return img;
	};
	const flush = async () => { for ( let i = 0; i < 20; i++ ) { await Promise.resolve(); } };
	const filePage = ( query, attributes = {} ) => {
		window.history.replaceState( {}, '', '/wiki/File:Doc.pdf?' + query );
		window.mw.config.get.mockImplementation( key => ( { wgNamespaceNumber: 6, wgPageName: 'File:Doc.pdf' } )[ key ] );
		parser.getNamespaceNumber = () => 6;
		parser.getPageLayersParam.mockReturnValue( new URL( window.location.href ).searchParams.get( 'layers' ) );
		const container = document.createElement( 'div' ); container.id = 'file';
		const img = document.createElement( 'img' ); img.src = '/thumb/Doc.pdf';
		for ( const [ key, value ] of Object.entries( { 'data-page': '2', ...attributes } ) ) { img.setAttribute( key, value ); }
		container.appendChild( img ); document.body.appendChild( container );
		return img;
	};
	beforeEach( () => {
		jest.resetModules();
		document.body.textContent = '';
		window.history.replaceState( {}, '', '/' );
		delete window.layersGetClass;
		window.Layers = { Viewer: {} };
		require( '../../resources/ext.layers.shared/LayerDataNormalizer.js' );
		Manager = require( '../../resources/ext.layers/viewer/ViewerManager.js' );
		const ApiFallback = require( '../../resources/ext.layers/viewer/ApiFallback.js' );
		api = { get: jest.fn().mockResolvedValue( info() ) };
		window.mw = { Api: jest.fn( () => api ), config: { get: jest.fn() }, notify: jest.fn(), msg: key => key,
			util: { getUrl: () => '/wiki/File:Doc.pdf' } };
		parser = { inferFilename: img => img.getAttribute( 'data-file-name' ), getPageLayersParam: jest.fn(),
			getNamespaceNumber: () => 0, getFileNamespace: () => 'File', decodeHtmlEntities: value => value };
		viewer = jest.fn( function ( options ) { this.options = options; this.destroy = jest.fn(); } );
		overlay = jest.fn( function ( options ) { Object.assign( this, options ); this.destroy = jest.fn(); } );
		window.Layers.Viewer.LayersViewer = viewer;
		window.Layers.Viewer.Overlay = overlay;
		freshness = { checkMultipleFreshness: jest.fn(), clearCache: jest.fn() };
		manager = new Manager( { urlParser: parser, freshnessChecker: freshness } );
		fallback = new ApiFallback( { urlParser: parser, viewerManager: manager } );
	} );
	afterEach( () => {
		manager.deferredReader.dispose();
		delete window.IntersectionObserver;
		window.history.replaceState( {}, '', '/' ); delete window.mw; delete window.Layers;
	} );

	const observe = () => {
		const state = { elements: new Set() };
		window.IntersectionObserver = jest.fn( function ( callback ) {
			state.visible = ( ...images ) => callback( images.map( target => ( { target, isIntersecting: true } ) ) );
			this.observe = img => state.elements.add( img );
			this.unobserve = img => state.elements.delete( img );
			this.disconnect = () => state.elements.clear();
		} );
		return state;
	};

	it( 'defers ordinary thumbnails through rescans, API fallback and large-image entry while admitting keyboard and print', async () => {
		const visibility = observe();
		const visible = image( { 'data-file-name': 'Visible.pdf', 'data-layer-data': 'stale' } );
		const linked = image( { 'data-file-name': 'Linked.pdf' }, true );
		linked.closest( 'a' ).href = '/wiki/File:Linked.pdf';
		const picture = document.createElement( 'picture' );
		linked.before( picture ); picture.appendChild( linked );
		const offscreen = image( { 'data-file-name': 'Offscreen.pdf' } );
		manager.initializeLayerViewers();
		manager.initializeLayerViewers();
		manager.initializeLargeImages( [ offscreen ] );
		fallback.processCandidate( offscreen, api, false, 0, 'File' );
		await flush();
		expect( window.IntersectionObserver ).toHaveBeenCalledTimes( 1 );
		expect( visibility.elements ).toEqual( new Set( [ visible, linked, offscreen ] ) );
		expect( api.get ).not.toHaveBeenCalled();
		expect( visible.hasAttribute( 'data-layer-data' ) ).toBe( false );
		expect( offscreen.tabIndex ).toBe( 0 );
		visibility.visible( visible );
		manager.initializeLayerViewers();
		visible.focus();
		fallback.processCandidate( visible, api, false, 0, 'File' );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( visible.layersViewer.options.layerData.layers ).toEqual( layers );
		expect( visible.hasAttribute( 'tabindex' ) ).toBe( false );
		linked.closest( 'a' ).focus();
		await flush();
		expect( linked.layersViewer ).toBeDefined();
		expect( api.get ).toHaveBeenCalledTimes( 2 );
		expect( offscreen.layersViewer ).toBeUndefined();
		window.dispatchEvent( new Event( 'beforeprint' ) );
		await flush();
		expect( offscreen.layersViewer ).toBeDefined();
		expect( api.get ).toHaveBeenCalledTimes( 3 );
		expect( visibility.elements.size ).toBe( 0 );
	} );

	it( 'decodes the verified named and default sources before touching the repeated native thumbnails', async () => {
		const Adapter = require( '../../resources/ext.layers/viewer/LegacyRowViewerAdapter.js' );
		const source = '/rest.php/exact-source?sourcewitness=' + witness;
		const paint = jest.spyOn( Adapter.prototype, 'loadPage' ).mockImplementation( async viewerData => ( {
			imageUrl: '/approved/' + viewerData.pages[ 0 ].surface.layers[ 0 ].id + '.png'
		} ) );
		const completions = [];
		const decode = jest.spyOn( Manager, 'decodeExactImage' ).mockImplementation( () =>
			new Promise( resolve => completions.push( resolve ) ) );
		const marker = { 'data-layers-private-source': '1' };
		const general = image( marker );
		const named = image( { ...marker, 'data-layers-intent': 'name:Named set', 'data-layers-noedit': '1' } );
		const native = general.getAttribute( 'src' );
		general.setAttribute( 'srcset', native + ' 2x' );
		api.get.mockImplementation( async ( params ) => {
			const saved = { ...row, id: params.setname ? 72 : 71, name: params.setname || row.name,
				data: { layers: [ params.setname ? layers[ 1 ] : layers[ 0 ] ] } };
			return info( { sourceIsCurrent: 1, sourceAssetUrl: source, sourceSha1: 'a'.repeat( 31 ),
				baseWidth: 900, baseHeight: 1200, layerset: saved } );
		} );
		const pending = [ general, named ].map( img => manager.loadDeferredImage( img, api ) );
		await flush();
		expect( api.get.mock.calls.map( ( [ params ] ) => [ params.exactsource, params.setname ] ) )
			.toEqual( [ [ true, undefined ], [ true, 'Named set' ] ] );
		expect( paint ).toHaveBeenCalledTimes( 2 );
		expect( general.getAttribute( 'src' ) ).toBe( native );
		expect( named.getAttribute( 'src' ) ).toBe( native );
		expect( viewer ).not.toHaveBeenCalled();
		completions.forEach( resolve => resolve() );
		await expect( Promise.all( pending ) ).resolves.toEqual( [ true, true ] );
		expect( general.getAttribute( 'src' ) ).toBe( '/approved/ABCD-1.png' );
		expect( named.getAttribute( 'src' ) ).toBe( '/approved/ef12-2.png' );
		expect( named.layersOverlay.canEdit ).toBe( false );
		expect( named.getAttribute( 'data-layer-setid' ) ).toBeNull();
		manager.clearExactViewer( general );
		expect( general.getAttribute( 'src' ) ).toBe( native );
		expect( general.getAttribute( 'srcset' ) ).toBe( native + ' 2x' );
		decode.mockRestore();
		paint.mockRestore();
	} );

	it.each( [ undefined, '/rest.php/exact-source', 'https://outside.example/rest?sourcewitness=' + witness ] )(
		'keeps native pixels when a required repeat source is unproved (%s)', async sourceAssetUrl => {
			const img = image( { 'data-layers-private-source': '1' } );
			const native = img.getAttribute( 'src' );
			api.get.mockResolvedValue( info( { sourceIsCurrent: 1, sourceAssetUrl } ) );
			await expect( manager.loadDeferredImage( img, api ) ).resolves.toBe( false );
			expect( img.getAttribute( 'src' ) ).toBe( native );
			expect( img.layersOverlay ).toBeFalsy();
			expect( viewer ).not.toHaveBeenCalled();
		} );

	it( 'refreshes admitted thumbnails and allows a keyboard retry after a refusal without touching another offscreen card', async () => {
		const visibility = observe();
		const visible = image( { 'data-layers-noedit': '1', 'data-layers-intent': 'name:Retained' } );
		const offscreen = image( { 'data-file-name': 'Other.pdf' } );
		manager.initializeLayerViewers();
		visibility.visible( visible );
		await flush();
		expect( visible.layersOverlay.canEdit ).toBe( false );
		api.get.mockRejectedValueOnce( 'permissiondenied' );
		await manager.refreshAllViewers();
		expect( api.get ).toHaveBeenCalledTimes( 2 );
		expect( visible.layersViewer ).toBeNull();
		expect( visible.layersOverlay ).toBeNull();
		expect( visible.tabIndex ).toBe( 0 );
		expect( visibility.elements.has( offscreen ) ).toBe( true );
		visible.focus();
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 3 );
		expect( visible.layersOverlay.canEdit ).toBe( false );
		expect( offscreen.layersViewer ).toBeUndefined();
	} );

	it( 'releases disconnected hosts and refuses late responses for changed witnessed selections', async () => {
		const visibility = observe();
		const changed = image();
		const removed = image( { 'data-file-name': 'Removed.pdf' } );
		const finish = [];
		api.get.mockImplementation( () => new Promise( resolve => finish.push( resolve ) ) );
		manager.initializeLayerViewers();
		visibility.visible( changed, removed );
		await flush();
		changed.setAttribute( 'data-layers-source', 'b'.repeat( 64 ) );
		removed.remove();
		manager.initializeLayerViewers();
		visibility.visible( changed );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 3 );
		expect( manager.deferredReader.targets.has( removed ) ).toBe( false );
		finish[ 0 ]( info() ); finish[ 1 ]( info() );
		await flush();
		expect( viewer ).not.toHaveBeenCalled();
		finish[ 2 ]( info( { sourceWitness: 'b'.repeat( 64 ) } ) );
		await flush();
		expect( changed.layersViewer ).toBeDefined();
		expect( removed.isConnected ).toBe( false );
		expect( removed.layersViewer ).toBeFalsy();
	} );

	it( 'keeps replacement content when a previously hydrated image is removed from its wrapper', async () => {
		const visibility = observe();
		const old = image(); old.parentElement.style.position = 'static';
		manager.initializeLayerViewers(); visibility.visible( old ); await flush();
		const host = old.parentElement;
		const replacement = document.createElement( 'img' );
		old.replaceWith( replacement );
		manager.initializeLayerViewers();
		expect( old.isConnected ).toBe( false );
		expect( replacement.isConnected ).toBe( true );
		expect( replacement.parentElement ).toBe( host );
		expect( old.layersViewer ).toBeNull();
	} );

	it( 'admits selected gallery cards only and preserves immediate File-page opening with an observer', async () => {
		const visibility = observe();
		manager.galleryOnly = true;
		const selected = image( { 'data-layers-gallery': '1' } );
		const plain = image( { 'data-file-name': 'Plain.pdf' } );
		manager.initializeLayerViewers();
		plain.dispatchEvent( new Event( 'click', { bubbles: true } ) );
		expect( visibility.elements ).toEqual( new Set( [ selected ] ) );
		visibility.visible( selected ); await flush();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		manager.galleryOnly = false;
		const img = filePage( 'layers=on&page=2&sourcewitness=' + witness );
		manager.initializeLayerViewers(); await flush();
		expect( img.layersViewer ).toBeDefined();
		expect( visibility.elements.has( img ) ).toBe( false );
		expect( visibility.elements.has( plain ) ).toBe( true );
	} );

	it( 'prioritizes deliberate interaction in a bulk print queue and releases that queue on pagehide', async () => {
		const visibility = observe();
		const all = Array.from( { length: 8 }, ( _, index ) => image( { 'data-file-name': 'Card' + index + '.pdf' } ) );
		const finish = [];
		api.get.mockImplementation( () => new Promise( resolve => finish.push( resolve ) ) );
		manager.initializeLayerViewers();
		window.dispatchEvent( new Event( 'beforeprint' ) );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 5 );
		all[ 7 ].focus();
		finish[ 0 ]( info() ); await flush();
		expect( api.get.mock.calls[ 5 ][ 0 ].filename ).toBe( 'Card7.pdf' );
		window.dispatchEvent( new Event( 'pagehide' ) );
		finish.slice( 1 ).forEach( resolve => resolve( info() ) ); await flush();
		expect( visibility.elements.size ).toBe( 0 );
		expect( manager.deferredReader.targets.size ).toBe( 0 );
		expect( api.get ).toHaveBeenCalledTimes( 6 );
		expect( all.every( img => !img.layersViewer && !img.layersOverlay ) ).toBe( true );
	} );

	it( 'requires a new authorized reply when the editor closes during initial visible admission', async () => {
		const visibility = observe();
		const visible = image();
		const offscreen = image( { 'data-file-name': 'Untouched.pdf' } );
		const finish = [];
		api.get.mockImplementation( () => new Promise( resolve => finish.push( resolve ) ) );
		manager.initializeLayerViewers(); visibility.visible( visible ); await flush();
		const refreshed = manager.refreshAllViewers(); await flush();
		finish[ 0 ]( info() ); await flush();
		expect( viewer ).not.toHaveBeenCalled();
		expect( api.get ).toHaveBeenCalledTimes( 2 );
		finish[ 1 ]( info( { layerset: { ...row, data: { ...row.data, layers: [ layers[ 1 ] ] } } } ) );
		await refreshed;
		expect( visible.layersViewer.options.layerData.layers ).toEqual( [ layers[ 1 ] ] );
		expect( offscreen.layersViewer ).toBeUndefined();
		expect( visibility.elements.has( offscreen ) ).toBe( true );
	} );

	it( 'reauthorizes restored page content without reusing requests from its previous page lifetime', async () => {
		const visibility = observe();
		const img = image();
		const finish = [];
		api.get.mockImplementation( () => new Promise( resolve => finish.push( resolve ) ) );
		manager.initializeLayerViewers(); visibility.visible( img ); await flush();
		const hide = new Event( 'pagehide' ); Object.defineProperty( hide, 'persisted', { value: true } );
		window.dispatchEvent( hide );
		window.dispatchEvent( new Event( 'pageshow' ) );
		visibility.visible( img ); await flush();
		expect( api.get ).toHaveBeenCalledTimes( 2 );
		finish[ 0 ]( info() ); await flush();
		expect( viewer ).not.toHaveBeenCalled();
		finish[ 1 ]( info( { layerset: { ...row, data: { ...row.data, layers: [ layers[ 1 ] ] } } } ) );
		await flush();
		expect( img.layersViewer.options.layerData.layers ).toEqual( [ layers[ 1 ] ] );
	} );

	it( 'loads an ordinary marker privately with source witness and deduplicates a request for two subsets', async () => {
		const first = image( { 'data-layers-subset': 'abcd', 'data-layer-data': JSON.stringify( { layers: [ { id: 'stale' } ] } ) } );
		const second = image( { 'data-layers-subset': 'EF12' }, true );
		manager.initializeLayerViewers();
		fallback.processCandidate( first, api, false, 0, 'File' );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Doc.pdf', page: 2,
			sourcewitness: witness, limit: 1 } );
		expect( first.hasAttribute( 'data-layer-data' ) ).toBe( false );
		expect( first.layersViewer.options.layerData ).toEqual( { layers: [ layers[ 0 ] ], baseWidth: 900, baseHeight: 1200,
			backgroundVisible: false, backgroundOpacity: 0.4 } );
		expect( second.layersViewer.options.layerData.layers ).toEqual( [ layers[ 1 ] ] );
		expect( overlay ).toHaveBeenCalledWith( expect.objectContaining( { imageElement: second, filename: 'Doc.pdf',
			setname: row.name, page: 2, deferredSelection: expect.objectContaining( { sourceWitness: witness } ) } ) );
		expect( freshness.checkMultipleFreshness ).not.toHaveBeenCalled();
	} );

	it( 'recognizes a submitted literal name even when it resembles a generic intent and retains a saved empty background', async () => {
		const img = image( { 'data-layers-intent': 'name:on' } );
		api.get.mockResolvedValueOnce( info( { layerset: { ...row, name: 'on', data: { ...row.data, layers: [] } } } ) );
		expect( await manager.loadDeferredImage( img, api ) ).toBe( true );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { setname: 'on', sourcewitness: witness } ) );
		expect( img.layersViewer.options.layerData ).toEqual( { layers: [], baseWidth: 900, baseHeight: 1200,
			backgroundVisible: false, backgroundOpacity: 0.4 } );
		expect( img.getAttribute( 'data-layer-autocreate' ) ).toBeNull();
	} );

	it( 'isolates each view from mutations to another coalesced response', async () => {
		const first = image();
		const second = image();
		await Promise.all( [ first, second ].map( img => manager.loadDeferredImage( img, api ) ) );
		first.layersViewer.options.layerData.layers[ 0 ].text = 'Changed locally';
		expect( second.layersViewer.options.layerData.layers[ 0 ].text ).toBe( 'First' );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers creation only for an authorized missing named set and refreshes the same identity when saved', async () => {
		const named = image( { 'data-layers-intent': 'name:Missing' } );
		const implicit = image();
		api.get.mockResolvedValue( info( { layerset: null } ) );
		await Promise.all( [ named, implicit ].map( img => manager.loadDeferredImage( img, api ) ) );
		expect( named.layersOverlay.setname ).toBe( 'Missing' );
		expect( named.getAttribute( 'data-layer-autocreate' ) ).toBe( '1' );
		expect( implicit.layersOverlay ).toBeUndefined();
		api.get.mockResolvedValue( info( { layerset: { ...row, name: 'Missing' } } ) );
		await manager.refreshAllViewers();
		expect( named.layersViewer.options.layerData.layers ).toEqual( layers );
		expect( named.hasAttribute( 'data-layer-autocreate' ) ).toBe( false );
		expect( api.get ).toHaveBeenCalledTimes( 4 );
	} );

	it.each( [ 'permissiondenied', 'wrong witness', 'wrong page', 'missing row field', 'external private asset' ] )(
		'retires a previously shown viewer when refresh returns %s, without creating a replacement', async fault => {
			const img = image();
			await manager.loadDeferredImage( img, api );
			const previous = img.layersViewer;
			if ( fault === 'permissiondenied' ) { api.get.mockRejectedValueOnce( fault ); }
			else if ( fault === 'wrong witness' ) { api.get.mockResolvedValueOnce( info( { sourceWitness: 'b'.repeat( 64 ) } ) ); }
			else if ( fault === 'wrong page' ) { api.get.mockResolvedValueOnce( info( { page: 3 } ) ); }
			else if ( fault === 'external private asset' ) { api.get.mockResolvedValueOnce( info( { sourceAssetUrl: 'https://elsewhere.example/private' } ) ); }
			else { api.get.mockResolvedValueOnce( info( { layerset: undefined } ) ); }
			expect( await manager.loadDeferredImage( img, api, true ) ).toBe( false );
			expect( previous.destroy ).toHaveBeenCalled();
			expect( img.layersViewer ).toBeNull();
			expect( img.layersOverlay ).toBeNull();
			expect( img.getAttribute( 'data-layer-setname' ) ).toBeNull();
		}
	);

	it( 'refuses malformed new markers without falling back to an unpinned read', async () => {
		const img = image( { 'data-layers-source': 'bad' } );
		manager.initializeLayerViewers();
		await fallback.processCandidate( img, api, true, 0, 'File' );
		expect( api.get ).not.toHaveBeenCalled();
		expect( viewer ).not.toHaveBeenCalled();
		expect( overlay ).not.toHaveBeenCalled();
	} );

	it( 'accepts explicitly authorized missing-row metadata if the serializer omits null', async () => {
		const img = image( { 'data-layers-intent': 'name:Missing' } );
		api.get.mockResolvedValueOnce( info( { layerset: undefined, setMissing: 1 } ) );
		expect( await manager.loadDeferredImage( img, api ) ).toBe( true );
		expect( img.layersOverlay.setname ).toBe( 'Missing' );
	} );

	it( 'discards a late response when the image source or selection changed in flight', async () => {
		let resolve;
		api.get.mockReturnValueOnce( new Promise( r => { resolve = r; } ) );
		const img = image();
		const pending = manager.loadDeferredImage( img, api );
		img.setAttribute( 'src', '/different.png' );
		img.setAttribute( 'data-page', '3' );
		resolve( info() );
		expect( await pending ).toBe( false );
		expect( viewer ).not.toHaveBeenCalled();
		expect( img.layersPending ).toBe( false );
	} );

	it( 'bounds parallel admission requests and does not persist authorization results', async () => {
		const completions = [];
		api.get.mockImplementation( () => new Promise( resolve => { completions.push( resolve ); } ) );
		const all = Array.from( { length: 7 }, ( _, index ) => image( { 'data-file-name': 'File' + index + '.pdf' } ) );
		const requests = all.map( img => manager.loadDeferredImage( img, api ) );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 5 );
		completions[ 0 ]( info() );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 6 );
		completions.slice( 1 ).forEach( resolve => resolve( info() ) );
		await flush();
		completions[ 6 ]( info() );
		await Promise.all( requests );
		api.get.mockResolvedValue( info() );
		await manager.loadDeferredImage( all[ 0 ], api, true );
		expect( api.get ).toHaveBeenCalledTimes( 8 );
	} );

	it( 'restricts gallery-only scans to the selected gallery cards', async () => {
		const selected = image( { 'data-layers-gallery': '1' } );
		const unrelated = image( { 'data-file-name': 'Neighbor.pdf' } );
		manager.galleryOnly = true;
		manager.initializeLayerViewers();
		await flush();
		expect( selected.layersViewer ).toBeDefined();
		expect( unrelated.layersViewer ).toBeUndefined();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'authenticates a named File-page witness without relying on thumbnail markers', async () => {
		const img = filePage( 'layers=name%3Aon&page=2&sourcewitness=' + witness );
		api.get.mockResolvedValueOnce( info( { layerset: { ...row, name: 'on' } } ) );
		manager.initializeLayerViewers();
		await manager.initializeFilePageFallback();
		await fallback.processCandidate( img, api, true, 6, 'File' );
		await flush();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { filename: 'Doc.pdf', setname: 'on', page: 2,
			sourcewitness: witness } ) );
		expect( img.layersOverlay ).toEqual( expect.objectContaining( { setname: 'on', page: 2,
			deferredSelection: expect.objectContaining( { sourceWitness: witness } ) } ) );
	} );

	it( 'refuses a stale File-page witness even when the current thumbnail supplies a newer marker', async () => {
		const img = filePage( 'layers=on&page=2&sourcewitness=' + witness, { 'data-layers-deferred': '1',
			'data-file-name': 'Doc.pdf', 'data-layers-intent': 'on', 'data-layers-source': 'b'.repeat( 64 ) } );
		api.get.mockRejectedValue( 'setnotfound' );
		await manager.initializeFilePageFallback();
		await fallback.processCandidate( img, api, true, 6, 'File' );
		expect( api.get ).toHaveBeenCalled();
		expect( api.get.mock.calls.every( ( [ request ] ) => request.sourcewitness === witness ) ).toBe( true );
		expect( viewer ).not.toHaveBeenCalled();
		expect( overlay ).not.toHaveBeenCalled();
	} );

	it.each( [
		'layers=on&page=2&sourcewitness=', 'layers=on&page=2&sourcewitness=malformed',
		'layers=on&page=2&sourcewitness=' + witness + '&sourcewitness=' + witness,
		'layers=on&page=2&SourceWitness=' + witness,
		'layers=on&page=2e0&sourcewitness=' + witness,
		'layers=on&page=1&sourcewitness=' + witness,
		'layers=id%3A42&page=2&sourcewitness=' + witness,
		'page=2&sourcewitness=' + witness
	] )( 'blocks invalid File-page witness URLs, removing stale inline data (%s)', async query => {
		const img = filePage( query, { 'data-layer-data': JSON.stringify( { layers } ) } );
		manager.initializeLayerViewers();
		await manager.initializeFilePageFallback();
		await fallback.processCandidate( img, api, true, 6, 'File' );
		expect( api.get ).not.toHaveBeenCalled();
		expect( viewer ).not.toHaveBeenCalled();
		expect( img.hasAttribute( 'data-layer-data' ) ).toBe( false );
	} );

	it( 'preserves a legacy File-page URL without a source witness', async () => {
		const img = filePage( 'layers=on&page=2' );
		await manager.initializeFilePageFallback();
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Doc.pdf', page: 2 } );
		expect( img.layersViewer ).toBeDefined();
	} );

	it( 'passes a fresh witness to overlay editing and to the full-size viewer', async () => {
		const Overlay = require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
		const img = image( { 'data-layers-intent': 'name:Current layer set' } );
		const reader = window.Layers.Viewer.LegacyDeferredReader;
		const selection = reader.selection( img );
		img.layersDeferredAdmission = reader.signature( img, selection );
		const context = { deferredSelection: selection, setname: row.name,
			currentDeferredSelection: Overlay.prototype.currentDeferredSelection,
			filename: 'Doc.pdf', page: 2, imageElement: img, _openLegacyEditor: jest.fn(), _dispatchCallback: jest.fn() };
		await Overlay.prototype._handleEditClick.call( context );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { sourcewitness: witness, setname: row.name } ) );
		expect( context._openLegacyEditor ).toHaveBeenCalledTimes( 1 );
		expect( Overlay.prototype._buildEditUrl.call( context ) ).toContain( 'sourcewitness=' + witness );
		window.Layers.lightbox = { open: jest.fn() };
		context.debugLog = jest.fn();
		Overlay.prototype._handleViewClick.call( context );
		expect( window.Layers.lightbox.open ).toHaveBeenCalledWith( expect.objectContaining( { sourceWitness: witness, page: 2 } ) );
		img.setAttribute( 'data-layers-source', 'b'.repeat( 64 ) );
		await Overlay.prototype._handleEditClick.call( context );
		Overlay.prototype._handleViewClick.call( context );
		expect( context._openLegacyEditor ).toHaveBeenCalledTimes( 1 );
		expect( window.Layers.lightbox.open ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'opens a direct viewer link from its identity marker even before private hydration', () => {
		const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );
		const img = image( { 'data-layers-intent': 'name:Requested' }, true );
		img.setAttribute( 'data-layer-setname', 'Stale cached name' );
		const anchor = img.closest( 'a' );
		anchor.classList.add( 'layers-lightbox-trigger' );
		const box = new Lightbox();
		box.extractFilenameFromTrigger = jest.fn( () => 'not-the-marked-file.pdf' );
		box.open = jest.fn();
		box.initializeTriggers();
		anchor.click();
		expect( box.open ).toHaveBeenCalledWith( expect.objectContaining( { filename: 'Doc.pdf', setName: 'Requested',
			page: 2, layerData: null, sourceWitness: witness } ) );
	} );

	it( 'binds full-size, composed PDF page and server export requests to the same admitted source', async () => {
		const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );
		const box = new Lightbox();
		box.sourceWitness = witness;
		box.filename = 'Doc.pdf';
		box.setName = 'on';
		box.isPdf = true;
		box.renderPageImage = jest.fn();
		box.updateToolbar = jest.fn();
		box.clearExportWarning = jest.fn();
		box.flattenPage = jest.fn();
		box.showError = jest.fn();
		await box.fetchAndRender( 'Doc.pdf', 'on', 2 );
		expect( api.get ).toHaveBeenCalledWith( expect.objectContaining( { sourcewitness: witness, setname: 'on', page: 2 } ) );
		expect( box.resolvePdfSourceUrl( 'Doc.pdf' ) ).toBe( '/rest.php/exact-source' );
		api.get.mockResolvedValueOnce( info( { page: 3, sourceAssetUrl: '/rest.php/another-row' } ) );
		await box.fetchAndRender( 'Doc.pdf', 'on', 3 );
		expect( box.resolvePdfSourceUrl( 'Doc.pdf' ) ).toBe( '/rest.php/exact-source' );
		await box.composePage( 2, 'image/png', 1, 3 );
		expect( box.flattenPage ).toHaveBeenCalledTimes( 1 );
		api.get.mockResolvedValueOnce( info( { sourceWitness: 'b'.repeat( 64 ) } ) );
		expect( await box.composePage( 2, 'image/png', 1, 3 ) ).toBeNull();
		expect( box.flattenPage ).toHaveBeenCalledTimes( 1 );
		api.postWithToken = jest.fn().mockResolvedValue( { layerspdfexport: { url: '/export' } } );
		await box.requestServerPdf( null, jest.fn() );
		expect( api.postWithToken ).toHaveBeenCalledWith( 'csrf', expect.objectContaining( { sourcewitness: witness } ) );
	} );

	it( 'refuses a mismatched full-size response and never renders its data', async () => {
		const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );
		const box = new Lightbox();
		box.sourceWitness = witness;
		box.renderPageImage = jest.fn();
		box.refuseRevision = jest.fn();
		api.get.mockResolvedValueOnce( info( { sourceWitness: 'b'.repeat( 64 ) } ) );
		await box.fetchAndRender( 'Doc.pdf', 'Current layer set', 2 );
		expect( box.refuseRevision ).toHaveBeenCalled();
		expect( box.renderPageImage ).not.toHaveBeenCalled();
	} );
} );
