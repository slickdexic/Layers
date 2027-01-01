/** @jest-environment jsdom */
'use strict';

describe( 'Exact legacy row article viewers', () => {
	let manager, fallback, api, parser, viewer, overlay, freshness, previousImage, render;
	const layer = { id: 'rect', type: 'rectangle', x: 10, y: 20, width: 40, height: 30 };
	const info = overrides => ( { layersinfo: { page: 2, pageCount: 3, sourceIsCurrent: 1, baseWidth: 900, baseHeight: 1200,
		sourceUrl: '/original.pdf', imageUrl: '/old-page.png', sourceAssetUrl: '/rest.php/layers/v0/legacy-source', sourceSha1: 'a'.repeat( 31 ),
		layerset: { id: 42, name: 'Retained set', data: { layers: [ layer ], backgroundVisible: 0, backgroundOpacity: 0.5 } }, ...overrides } } );
	const image = ( attributes = {} ) => {
		const container = document.createElement( 'div' );
		container.style.position = 'relative';
		const img = document.createElement( 'img' );
		img.setAttribute( 'src', '/thumb/Doc.pdf/page2-200px-Doc.pdf.png' );
		img.setAttribute( 'data-file-name', 'Doc.pdf' );
		img.setAttribute( 'data-page', '2' );
		for ( const [ key, val ] of Object.entries( attributes ) ) { img.setAttribute( key, val ); }
		container.appendChild( img );
		document.body.appendChild( container );
		return img;
	};
	const flush = async () => { for ( let i = 0; i < 20; i++ ) { await Promise.resolve(); } };

	beforeEach( () => {
		jest.resetModules();
		document.body.textContent = '';
		delete window.layersGetClass;
		window.Layers = { Viewer: {} };
		require( '../../resources/ext.layers.shared/LayerDataNormalizer.js' );
		const Adapter = require( '../../resources/ext.layers/viewer/LegacyRowViewerAdapter.js' );
		render = jest.spyOn( Adapter.prototype, 'loadPage' ).mockImplementation( async ( selected, page ) => ( {
			imageUrl: '/authorized/page' + page + '.png', layerData: selected.pages[ 0 ].surface
		} ) );
		previousImage = window.Image;
		window.Image = class {
			set src( url ) { this.onload(); }
		};
		const ViewerManager = require( '../../resources/ext.layers/viewer/ViewerManager.js' );
		const ApiFallback = require( '../../resources/ext.layers/viewer/ApiFallback.js' );
		api = { get: jest.fn().mockResolvedValue( info() ) };
		window.mw = { Api: jest.fn( () => api ), config: { get: key => ( { wgPageName: 'File:Doc.pdf', wgCanonicalNamespace: 'File' } )[ key ] } };
		parser = { inferFilename: img => img.getAttribute( 'data-file-name' ), decodeHtmlEntities: value => value,
			getPageLayersParam: jest.fn(), getNamespaceNumber: jest.fn( () => 0 ), getFileNamespace: () => 'File',
			fileNameFromHref: jest.fn( () => 'Doc.pdf' ), isAllowedLayersValue: () => true, isFileLinkAnchor: () => true,
			detectLayersFromDataMw: jest.fn() };
		viewer = jest.fn( function ( options ) { this.options = options; this.destroy = jest.fn(); } );
		overlay = jest.fn( function ( options ) { Object.assign( this, options ); this.destroy = jest.fn(); } );
		window.Layers.Viewer.LayersViewer = viewer;
		window.Layers.Viewer.Overlay = overlay;
		freshness = { checkMultipleFreshness: jest.fn(), clearCache: jest.fn() };
		manager = new ViewerManager( { urlParser: parser, freshnessChecker: freshness } );
		fallback = new ApiFallback( { urlParser: parser, viewerManager: manager } );
	} );

	afterEach( () => {
		window.Image = previousImage;
		delete window.mw;
		delete window.Layers;
	} );

	it( 'discards cached row data and privately retrieves its identity and pixels, without latest-set freshness', async () => {
		const img = image( { 'data-layer-setid': '42', 'data-layer-setname': 'Retained set',
			'data-layer-revision': '7', 'data-layer-data': JSON.stringify( { layers: [ layer ] } ) } );
		manager.initializeLayerViewers();
		expect( img.hasAttribute( 'data-layer-data' ) ).toBe( false );
		await flush();
		expect( viewer ).toHaveBeenCalledTimes( 1 );
		expect( overlay ).toHaveBeenCalledWith( expect.objectContaining( { imageElement: img, layerSetId: 42, setname: 'Retained set', page: 2 } ) );
		expect( freshness.checkMultipleFreshness ).not.toHaveBeenCalled();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'uses the server-issued row on a wrapping anchor', async () => {
		const img = image();
		img.removeAttribute( 'data-page' );
		const a = document.createElement( 'a' );
		a.setAttribute( 'data-layer-setid', '42' );
		a.setAttribute( 'data-layer-setname', 'Retained set' );
		a.setAttribute( 'data-page', '2' );
		a.setAttribute( 'data-layer-data', JSON.stringify( { layers: [ layer ] } ) );
		img.parentNode.appendChild( a );
		a.appendChild( img );
		manager.initializeLayerViewers();
		await flush();
		expect( overlay ).toHaveBeenCalledWith( expect.objectContaining( { layerSetId: 42, page: 2, setname: 'Retained set' } ) );
	} );

	it.each( [ undefined, ' ', 'https://other.example/asset' ] )( 'keeps the native image when a required private source is unavailable (%s)', async sourceAssetUrl => {
		api.get.mockResolvedValue( info( { sourceAssetUrl } ) );
		const img = image( { 'data-layer-setid': '42', 'data-layers-private-source': '1' } );
		const original = img.getAttribute( 'src' );
		expect( await fallback.processCandidate( img, api, true, 0, 'File' ) ).toBe( false );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( render ).not.toHaveBeenCalled();
		expect( viewer ).not.toHaveBeenCalled();
		expect( img.getAttribute( 'src' ) ).toBe( original );
	} );

	it( 'loads one exact row even when large-data and generic fallback both scan it', async () => {
		let resolve;
		api.get.mockImplementation( () => new Promise( done => { resolve = done; } ) );
		const img = image( { 'data-layer-setid': '42', 'data-layers-large': '1', 'data-layers-intent': 'id:42' } );
		manager.initializeLayerViewers();
		fallback.processCandidate( img, api, true, 0, 'File' );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Doc.pdf', layersetid: 42, page: 2 } );
		resolve( info() );
		await flush();
		expect( img.layersPending ).toBe( false );
		expect( viewer ).toHaveBeenCalledWith( expect.objectContaining( { layerData: { layers: [ layer ], baseWidth: 900, baseHeight: 1200,
			backgroundVisible: false, backgroundOpacity: 0.5 } } ) );
		expect( img.getAttribute( 'data-layer-setname' ) ).toBe( 'Retained set' );
		expect( img.layersOverlay.layerSetId ).toBe( 42 );
	} );

	it.each( [ { page: 0 }, { page: 4 }, { layerset: { id: 55, data: { layers: [ layer ] } } } ] )( 'does not paint an inconsistent exact row response %#', async overrides => {
		api.get.mockResolvedValue( info( overrides ) );
		const img = image( { 'data-layer-setid': '42', 'data-layers-intent': 'id:42' } );
		await fallback.processCandidate( img, api, true, 0, 'File' );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( img.layersViewer ).toBeFalsy();
		expect( img.layersOverlay ).toBeFalsy();
		expect( img.layersPending ).toBe( false );
	} );

	it( 'replaces newer pixels and clamped page geometry with the authorized archived saved page', async () => {
		api.get.mockResolvedValue( info( { sourceIsCurrent: 0, page: 1 } ) );
		const img = image( { 'data-layer-setid': '42', 'data-layers-intent': 'id:42',
			width: '200', height: '100', srcset: '/current-double.png 2x' } );
		expect( await fallback.processCandidate( img, api, true, 0, 'File' ) ).toBe( true );
		expect( render ).toHaveBeenCalledWith( expect.objectContaining( { initialPage: 1, sourceIsCurrent: false } ), 1, 200 );
		expect( img.getAttribute( 'src' ) ).toBe( '/authorized/page1.png' );
		expect( img.hasAttribute( 'srcset' ) ).toBe( false );
		expect( img.getAttribute( 'height' ) ).toBe( '267' );
		expect( img.layersOverlay.page ).toBe( 1 );
		api.get.mockRejectedValue( 'setnotfound' );
		await manager.refreshAllViewers();
		expect( img.getAttribute( 'src' ) ).toBe( '/thumb/Doc.pdf/page2-200px-Doc.pdf.png' );
		expect( img.getAttribute( 'srcset' ) ).toBe( '/current-double.png 2x' );
		expect( img.getAttribute( 'height' ) ).toBe( '100' );
		expect( img.layersViewer ).toBeNull();
	} );

	it.each( [ 'intent', 'href layers', 'href layerset', 'href layersetid', 'invalid marker', 'data-mw', 'data-mw layerset',
		'page intent' ] )( 'never replaces an unadmitted exact selection with ordinary fallback: %s', source => {
		const img = image();
		if ( source === 'intent' ) { img.setAttribute( 'data-layers-intent', 'id:42' ); }
		if ( source === 'invalid marker' ) { img.setAttribute( 'data-layer-setid', 'invalid' ); }
		if ( source === 'data-mw' ) { img.setAttribute( 'data-mw', '{}' ); parser.detectLayersFromDataMw.mockReturnValue( 'id:42' ); }
		if ( source === 'data-mw layerset' ) { img.setAttribute( 'data-mw', JSON.stringify( { layerset: 'id:42' } ) ); }
		if ( source === 'page intent' ) { parser.getPageLayersParam.mockReturnValue( 'id:42' ); }
		if ( source.startsWith( 'href' ) ) {
			const a = document.createElement( 'a' );
			const key = source.slice( 5 );
			a.href = '/wiki/File:Doc.pdf?' + key + '=' + ( key === 'layersetid' ? '42' : 'id%3A42' );
			img.parentNode.appendChild( a );
			a.appendChild( img );
		}
		fallback.processCandidate( img, api, true, 0, 'File' );
		expect( api.get ).not.toHaveBeenCalled();
		expect( overlay ).not.toHaveBeenCalled();
	} );

	it( 'refuses overlay-only creation for an exact row and an unadmitted explicit intent', () => {
		const img = image();
		expect( manager.initializeOverlayOnly( img, 'id:42' ) ).toBe( false );
		img.setAttribute( 'data-layer-setid', '42' );
		expect( manager.initializeOverlayOnly( img, 'Retained set' ) ).toBe( false );
		expect( overlay ).not.toHaveBeenCalled();
	} );

	it.each( [ 'denied', 'wrong row', 'temporary failure', 'same row' ] )( 'explicit refresh keeps row identity and safe failure behavior: %s', async outcome => {
		const img = image( { 'data-layer-setid': '42', 'data-layer-data': JSON.stringify( { layers: [ layer ] } ),
			'data-layer-setname': 'Retained set', 'data-layer-revision': '7' } );
		manager.initializeLayerViewers();
		await flush();
		const original = img.layersViewer, oldOverlay = img.layersOverlay, src = img.getAttribute( 'src' );
		if ( outcome === 'denied' ) { api.get.mockRejectedValue( 'setnotfound' ); }
		if ( outcome === 'wrong row' ) { api.get.mockResolvedValue( info( { layerset: { id: 43, name: 'Other', data: { layers: [ layer ] } } } ) ); }
		if ( outcome === 'temporary failure' ) { api.get.mockRejectedValue( 'timeout' ); }
		const result = await manager.refreshAllViewers();
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Doc.pdf', layersetid: 42, page: 2 } );
		expect( freshness.clearCache ).not.toHaveBeenCalled();
		expect( img.getAttribute( 'src' ) ).toBe( [ 'same row', 'temporary failure' ].includes( outcome ) ? src : '/thumb/Doc.pdf/page2-200px-Doc.pdf.png' );
		expect( img.isConnected ).toBe( true );
		if ( outcome === 'same row' ) {
			expect( result.refreshed ).toBe( 1 );
			expect( img.layersViewer ).not.toBe( original );
			expect( img.layersOverlay ).toBe( oldOverlay );
		} else if ( outcome === 'temporary failure' ) {
			expect( result.failed ).toBe( 1 );
			expect( img.layersViewer ).toBe( original );
			expect( img.layersOverlay ).toBe( oldOverlay );
		} else {
			expect( result.failed ).toBe( 1 );
			expect( original.destroy ).toHaveBeenCalledTimes( 1 );
			expect( oldOverlay.destroy ).toHaveBeenCalledTimes( 1 );
			expect( img.layersViewer ).toBeNull();
			expect( img.layersOverlay ).toBeNull();
			expect( img.hasAttribute( 'data-layer-data' ) ).toBe( false );
			expect( img.hasAttribute( 'data-layer-setname' ) ).toBe( false );
			expect( img.getAttribute( 'data-layer-setid' ) ).toBe( '42' );
		}
	} );

	it.each( [ 'src', 'data-layers-private-source' ] )( 'drops a stale reply after %s changes', async attribute => {
		let resolve;
		api.get.mockImplementation( () => new Promise( done => { resolve = done; } ) );
		const img = image( { 'data-layer-setid': '42', 'data-layers-intent': 'id:42' } );
		const loading = fallback.processCandidate( img, api, true, 0, 'File' );
		img.setAttribute( attribute, attribute === 'src' ? '/different.png' : '1' );
		resolve( info() );
		expect( await loading ).toBe( false );
		expect( viewer ).not.toHaveBeenCalled();
		expect( img.layersPending ).toBe( false );
	} );

	it.each( [ false, true ] )( 'file page exact URL requires the admitted marker: %s', async admitted => {
		const img = image( admitted ? { 'data-layer-setid': '42' } : {} );
		img.parentNode.id = 'file';
		parser.getNamespaceNumber.mockReturnValue( 6 );
		parser.getPageLayersParam.mockReturnValue( 'id:42' );
		await manager.initializeFilePageFallback();
		if ( admitted ) {
			expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Doc.pdf', layersetid: 42, page: 2 } );
			expect( viewer ).toHaveBeenCalledTimes( 1 );
		} else {
			expect( api.get ).not.toHaveBeenCalled();
			expect( viewer ).not.toHaveBeenCalled();
		}
	} );
} );
