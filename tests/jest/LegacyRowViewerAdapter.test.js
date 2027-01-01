'use strict';

const { createHash } = require( 'node:crypto' );
const Adapter = require( '../../resources/ext.layers/viewer/LegacyRowViewerAdapter.js' );
require( '../../resources/ext.layers/viewer/LegacyDeferredReader.js' );
const WitnessedAdapter = window.Layers.Viewer.LegacyWitnessedViewerAdapter;
const Lightbox = require( '../../resources/ext.layers/viewer/LayersLightbox.js' );
const ViewerOverlay = require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );

describe( 'Explicit legacy row viewer', () => {
	const bytes = new Uint8Array( [ 37, 80, 68, 70, 45, 49, 46, 55 ] );
	const digest = createHash( 'sha1' ).update( bytes ).digest();
	const sha1 = window.BigInt( '0x' + digest.toString( 'hex' ) ).toString( 36 ).padStart( 31, '0' );
	let info, api, render, box, originalFetch, originalCreateObjectUrl, originalRevokeObjectUrl, originalSubtle;

	beforeEach( () => {
		info = { page: 2, pageCount: 3, sourceSha1: sha1, sourceIsCurrent: 1, sourceUrl: '/exact.pdf', imageUrl: '/exact-page.png',
			baseWidth: 800, baseHeight: 600, layerset: { id: 42, name: 'Named', data: { layers: [ { id: 'saved', type: 'text', text: 'Pinned' } ] } } };
		api = { get: jest.fn( async () => ( { layersinfo: JSON.parse( JSON.stringify( info ) ) } ) ) };
		window.mw = { Api: jest.fn( () => api ), config: { get: () => false }, msg: key => key,
			message: key => ( { exists: () => true, text: () => key } ), notify: jest.fn(), hook: () => ( { add: () => {} } ) };
		originalFetch = window.fetch;
		originalCreateObjectUrl = URL.createObjectURL;
		originalRevokeObjectUrl = URL.revokeObjectURL;
		originalSubtle = window.crypto.subtle;
		Object.defineProperty( window.crypto, 'subtle', { configurable: true, value: { digest: jest.fn( async () => digest ) } } );
		window.fetch = jest.fn( async () => ( { ok: true, arrayBuffer: async () => bytes.buffer,
			headers: { get: () => 'image/png' } } ) );
		URL.createObjectURL = jest.fn( () => 'blob:exact' );
		URL.revokeObjectURL = jest.fn();
		render = jest.fn( async ( url, page ) => ( { dataUrl: 'data:image/png;base64,page' + page, width: 800, height: 600, pageCount: 3 } ) );
		window.Layers.Viewer.PdfRenderer = jest.fn( () => ( { renderPage: render, destroy: jest.fn() } ) );
		box = null;
	} );

	it( 'uses same-origin server-verified bytes without requiring browser crypto', async () => {
		info.sourceAssetUrl = '/rest.php/layers/v0/legacy-source?filename=Test.pdf&id=42';
		Object.defineProperty( window.crypto, 'subtle', { configurable: true, value: undefined } );
		const adapter = new Adapter( { filename: 'Test.pdf', layerSetId: 42, page: 1, requirePrivateSource: true } );
		const viewer = await adapter.read();
		expect( viewer.initialPage ).toBe( 2 );
		await adapter.loadPage( viewer, viewer.initialPage );
		expect( window.fetch ).toHaveBeenCalledWith( info.sourceAssetUrl, expect.objectContaining( { cache: 'no-store', redirect: 'error' } ) );
		expect( render ).toHaveBeenCalledWith( 'blob:exact', 2, expect.anything() );
		adapter.dispose();
	} );

	it.each( [
		[ 'native link', false ], [ 'native link', true ], [ 'View control', false ], [ 'View control', true ]
	] )( '%s displays the native exact viewer only with its private source (%s)', async ( route, hasAsset ) => {
		if ( hasAsset ) { info.sourceAssetUrl = '/rest.php/layers/v0/legacy-source'; }
		box = new Lightbox();
		jest.spyOn( box, 'renderViewer' ).mockImplementation( () => {} );
		const host = document.createElement( 'div' );
		const image = document.createElement( 'img' );
		image.setAttribute( 'data-file-name', 'Test.pdf' );
		image.setAttribute( 'data-layer-setid', '42' );
		image.setAttribute( 'data-layers-private-source', '1' );
		image.setAttribute( 'data-page', '2' );
		host.appendChild( image );
		document.body.appendChild( host );
		let overlay;
		if ( route === 'native link' ) {
			const anchor = document.createElement( 'a' );
			anchor.className = 'layers-lightbox-trigger';
			anchor.dataset.layersFilename = 'Test.pdf';
			host.appendChild( anchor );
			anchor.appendChild( image );
			box.initializeTriggers();
			anchor.click();
		} else {
			window.Layers.lightbox = box;
			overlay = new ViewerOverlay( { container: host, imageElement: image, filename: 'Test.pdf', layerSetId: 42, page: 2 } );
			overlay._handleViewClick();
		}
		await box._loadPromise;
		if ( hasAsset ) {
			expect( window.fetch ).toHaveBeenCalledWith( info.sourceAssetUrl, expect.objectContaining( { redirect: 'error' } ) );
			expect( box.renderViewer ).toHaveBeenCalledTimes( 1 );
		} else {
			expect( window.fetch ).not.toHaveBeenCalled();
			expect( render ).not.toHaveBeenCalled();
			expect( box.renderViewer ).not.toHaveBeenCalled();
		}
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		overlay?.destroy();
		host.remove();
		delete window.Layers.lightbox;
	} );

	it( 'captures one admitted image original and only permits inert bitmap MIME types', async () => {
		info.page = info.pageCount = 1;
		info.sourceUrl = info.imageUrl = '/ordinary.png';
		info.sourceAssetUrl = '/rest.php/layers/v0/legacy-source?filename=Test.png&id=42';
		const adapter = new Adapter( { filename: 'Test.png', layerSetId: 42, page: 1 } );
		const viewer = await adapter.read();
		expect( ( await adapter.loadPage( viewer, 1 ) ).imageUrl ).toBe( 'blob:exact' );
		expect( window.fetch ).toHaveBeenCalledWith( info.sourceAssetUrl, expect.objectContaining( { redirect: 'error' } ) );
		adapter.dispose();
		const refused = new Adapter( { filename: 'Test.png', layerSetId: 42, page: 1 } );
		window.fetch.mockResolvedValue( { ok: true, arrayBuffer: async () => bytes.buffer, headers: { get: () => 'image/svg+xml' } } );
		await expect( refused.loadPage( await refused.read(), 1 ) ).rejects.toBe( 'layers-revision-unavailable' );
		refused.dispose();
	} );

	afterEach( () => {
		if ( box ) { box.close( true ); }
		window.fetch = originalFetch;
		URL.createObjectURL = originalCreateObjectUrl;
		URL.revokeObjectURL = originalRevokeObjectUrl;
		Object.defineProperty( window.crypto, 'subtle', { configurable: true, value: originalSubtle } );
	} );

	it( 'renders only the pinned page with its layers and all pages from one verified PDF byte copy', async () => {
		const adapter = new Adapter( { filename: 'Test.pdf', layerSetId: 42, page: 2 } );
		const viewer = await adapter.read();
		const first = await adapter.loadPage( viewer, 1 );
		const pinned = await adapter.loadPage( viewer, 2 );
		const last = await adapter.loadPage( viewer, 3 );
		expect( first.layerData.layers ).toEqual( [] );
		expect( pinned.layerData.layers ).toEqual( info.layerset.data.layers );
		pinned.layerData.layers[ 0 ].text = 'Local rendering copy';
		expect( viewer.pages[ 0 ].surface.layers ).toEqual( info.layerset.data.layers );
		expect( last.layerData.layers ).toEqual( [] );
		expect( render.mock.calls.map( call => call.slice( 0, 2 ) ) ).toEqual( [ [ 'blob:exact', 1 ], [ 'blob:exact', 2 ], [ 'blob:exact', 3 ] ] );
		expect( render.mock.calls.every( call => call[ 2 ].exactVersion && call[ 2 ].expectedPageCount === 3 ) ).toBe( true );
		expect( window.fetch ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersinfo', format: 'json', filename: 'Test.pdf', layersetid: 42, page: 2 } );
		adapter.dispose();
		expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:exact' );
	} );

	it.each( [ 'mismatch', 'unavailable digest' ] )( 'refuses unverifiable PDF bytes (%s) before rendering', async failure => {
		const adapter = new Adapter( { filename: 'Test.pdf', layerSetId: 42, page: 2 } );
		if ( failure === 'mismatch' ) {
			info.sourceSha1 = '0'.repeat( 31 );
		} else {
			Object.defineProperty( window.crypto, 'subtle', { configurable: true, value: undefined } );
		}
		const viewer = await adapter.read();
		await expect( adapter.loadPage( viewer, 2 ) ).rejects.toBe( 'layers-revision-unavailable' );
		expect( render ).not.toHaveBeenCalled();
		adapter.dispose();
	} );

	it( 'rejects changed source identity on reauthorization', async () => {
		const adapter = new Adapter( { filename: 'Test.pdf', layerSetId: 42, page: 2 } );
		await adapter.read();
		info.sourceSha1 = '0'.repeat( 31 );
		await expect( adapter.read() ).rejects.toBe( 'layers-revision-unavailable' );
		adapter.dispose();
	} );

	it( 'never uses another row or the current source as fallback after an explicit refusal', async () => {
		const adapter = new Adapter( { filename: 'Test.pdf', layerSetId: 42, page: 2 } );
		info.layerset.id = 99;
		await expect( adapter.read() ).rejects.toBe( 'layers-revision-unavailable' );
		api.get.mockRejectedValueOnce( 'setnotfound' );
		await expect( adapter.read() ).rejects.toBe( 'layers-revision-unavailable' );
		expect( window.fetch ).not.toHaveBeenCalled();
		adapter.dispose();
	} );

	it( 'integrates exact PDF navigation and both whole-document exports without any named lookup', async () => {
		box = new Lightbox();
		jest.spyOn( box, 'renderViewer' ).mockImplementation( () => {} );
		box.open( { filename: 'Test.pdf', layerSetId: 42, page: 2, setName: 'Unrelated' } );
		await box._loadPromise;
		expect( box.renderViewer ).toHaveBeenLastCalledWith( 'data:image/png;base64,page2', expect.objectContaining( { layers: info.layerset.data.layers } ) );
		box.goToPage( 3 );
		await box._loadPromise;
		expect( box.renderViewer ).toHaveBeenLastCalledWith( 'data:image/png;base64,page3', expect.objectContaining( { layers: [] } ) );
		jest.spyOn( box, 'flattenPage' ).mockImplementation( async () => ( { src: 'jpeg', width: 1, height: 1 } ) );
		jest.spyOn( box, 'validatePageOwnedEncoding' ).mockResolvedValue( undefined );
		jest.spyOn( box, 'buildPdfBlob' ).mockReturnValue( {} );
		jest.spyOn( box, 'saveBlob' ).mockImplementation( () => {} );
		jest.spyOn( box, 'printImages' ).mockImplementation( async ( images, current, recheck ) => { await recheck(); } );
		await box.downloadPdf();
		await box.printDocument();
		expect( box.saveBlob ).toHaveBeenCalledTimes( 1 );
		expect( box.printImages ).toHaveBeenCalledTimes( 1 );
		expect( box.flattenPage.mock.calls.map( call => call[ 1 ].layers.length ) ).toEqual( [ 0, 1, 0, 0, 1, 0 ] );
		expect( api.get.mock.calls.every( ( [ params ] ) => params.layersetid === 42 && !params.setname ) ).toBe( true );
	} );

	it( 'refuses a late image source change before creating the layer viewer', async () => {
		info.page = info.pageCount = 1;
		info.imageUrl = '/current.png';
		info.sourceUrl = '/current.png';
		window.Layers.Viewer.LayersViewer = jest.fn();
		box = new Lightbox();
		box.open( { filename: 'Test.png', layerSetId: 42, page: 1 } );
		await box._loadPromise;
		info.imageUrl = info.sourceUrl = '/archive.png';
		await box.imageWrapper.querySelector( 'img' ).onload();
		expect( window.Layers.Viewer.LayersViewer ).not.toHaveBeenCalled();
		expect( box.imageWrapper.querySelector( '.layers-lightbox-error' ) ).not.toBeNull();
		delete window.Layers.Viewer.LayersViewer;
	} );

	describe( 'Witnessed named and default views', () => {
		const witness = 'a'.repeat( 64 );
		const asset = id => '/rest.php/layers/v0/legacy-source?id=' + id + '&sourcewitness=' + witness;
		let adapter;

		beforeEach( () => {
			info.sourceWitness = witness;
			info.sourceAssetUrl = asset( 42 );
		} );

		afterEach( () => adapter?.dispose() );

		it( 'freshly admits a named raster and displays the private original', async () => {
			info.page = info.pageCount = 1;
			info.imageUrl = info.sourceUrl = '/mutable.png';
			adapter = new WitnessedAdapter( { filename: 'Test.png', setName: 'Named', page: 1, sourceWitness: witness } );
			const result = await adapter.loadPage( await adapter.read(), 1 );
			expect( result ).toMatchObject( { imageUrl: 'blob:exact', layerData: { layers: info.layerset.data.layers } } );
			expect( api.get ).toHaveBeenCalledWith( {
				action: 'layersinfo', format: 'json', filename: 'Test.png', page: 1,
				setname: 'Named', sourcewitness: witness, limit: 1, exactsource: true
			} );
			expect( window.fetch ).toHaveBeenCalledTimes( 1 );
			expect( window.fetch ).toHaveBeenCalledWith( asset( 42 ), expect.objectContaining( { redirect: 'error' } ) );
		} );

		it( 'keeps a default PDF on its admitted name, renders empty pages and rechecks changed layer rows', async () => {
			adapter = new WitnessedAdapter( { filename: 'Test.pdf', page: 2, sourceWitness: witness } );
			const viewer = await adapter.read();
			expect( api.get.mock.calls[ 0 ][ 0 ] ).not.toHaveProperty( 'setname' );
			expect( ( await adapter.loadPage( viewer, 2 ) ).layerData.layers ).toEqual( info.layerset.data.layers );
			expect( api.get ).toHaveBeenCalledTimes( 1 );

			const openingInfo = { ...info };
			const firstPageLayer = { id: 'first-page', type: 'text', text: 'Other saved page' };
			info = { ...openingInfo, page: 1, sourceAssetUrl: asset( 54 ),
				layerset: { ...openingInfo.layerset, id: 54, data: { layers: [ firstPageLayer ] } } };
			const first = await adapter.loadPage( viewer, 1 );
			expect( first ).toMatchObject( { layerData: { layers: [ firstPageLayer ] }, authorization: 54 } );
			await expect( adapter.verifyExportPage( viewer, 1, first.authorization ) ).resolves.toBeUndefined();
			info.layerset = { ...info.layerset, id: 72 };
			await expect( adapter.verifyExportPage( viewer, 1, first.authorization ) ).rejects.toBe( 'layers-revision-unavailable' );

			info = { ...openingInfo, page: 3, layerset: null, setMissing: 1 };
			delete info.sourceAssetUrl;
			const empty = await adapter.loadPage( viewer, 3 );
			expect( empty ).toMatchObject( { layerData: { layers: [] }, authorization: null } );
			await expect( adapter.verifyExportPage( viewer, 3, empty.authorization ) ).resolves.toBeUndefined();
			info = openingInfo;
			await adapter.loadPage( viewer, 2 );
			expect( api.get ).toHaveBeenLastCalledWith( expect.objectContaining( { page: 2, setname: 'Named' } ) );
			expect( api.get.mock.calls.slice( 1 ).every( ( [ params ] ) =>
				params.setname === 'Named' && params.sourcewitness === witness && params.exactsource ) ).toBe( true );
			expect( render.mock.calls.map( call => call.slice( 0, 2 ) ) )
				.toEqual( [ [ 'blob:exact', 2 ], [ 'blob:exact', 1 ], [ 'blob:exact', 3 ], [ 'blob:exact', 2 ] ] );
			expect( window.fetch ).toHaveBeenCalledTimes( 1 );
		} );

		it.each( [
			[ 'missing asset', { sourceAssetUrl: undefined } ],
			[ 'off-origin asset', { sourceAssetUrl: 'https://other.example.invalid/file' } ],
			[ 'incorrect witness', { sourceWitness: 'b'.repeat( 64 ) } ],
			[ 'other upload', { sourceIsCurrent: 0 } ],
			[ 'missing opening row', { layerset: null, setMissing: 1 } ]
		] )( 'refuses an unproved first source (%s)', async ( reason, failure ) => {
			info = { ...info, ...failure };
			adapter = new WitnessedAdapter( { filename: 'Test.pdf', page: 2, sourceWitness: witness } );
			await expect( adapter.read() ).rejects.toBeDefined();
			expect( window.fetch ).not.toHaveBeenCalled();
			expect( render ).not.toHaveBeenCalled();
		} );

		it.each( [
			[ 'different bytes', { sourceSha1: '0'.repeat( 31 ) } ],
			[ 'different length', { pageCount: 4 } ],
			[ 'an unrelated name', { layerset: { id: 50, name: 'Another set', data: { layers: [] } } } ]
		] )( 'refuses %s on a subsequent PDF page before decoding', async ( reason, failure ) => {
			adapter = new WitnessedAdapter( { filename: 'Test.pdf', page: 2, setName: 'Named', sourceWitness: witness } );
			const viewer = await adapter.read();
			info = { ...info, page: 3, ...failure };
			await expect( adapter.loadPage( viewer, 3 ) ).rejects.toBe( 'layers-revision-unavailable' );
			expect( window.fetch ).not.toHaveBeenCalled();
			expect( render ).not.toHaveBeenCalled();
		} );

		it( 'keeps zoom on the admitted page and reauthorizes deliberate navigation', async () => {
			adapter = new WitnessedAdapter( { filename: 'Test.pdf', page: 2, sourceWitness: witness } );
			const viewer = await adapter.read();
			await adapter.loadPage( viewer, 2 );
			await adapter.loadPage( viewer, 2, 2200 );
			expect( api.get ).toHaveBeenCalledTimes( 1 );
			api.get.mockRejectedValueOnce( 'setnotfound' );
			await expect( adapter.loadPage( viewer, 3 ) ).rejects.toBe( 'layers-revision-unavailable' );
			expect( render ).toHaveBeenCalledTimes( 2 );
		} );
	} );

	it( 'binds the Edit action to the admitted named set and refuses an archived source', async () => {
		const host = document.createElement( 'div' );
		const image = document.createElement( 'img' ); host.appendChild( image ); document.body.appendChild( host );
		const overlay = new ViewerOverlay( { container: host, imageElement: image, filename: 'Test.pdf',
			layerSetId: 42, page: 2, setname: 'Unrelated' } );
		jest.spyOn( overlay, '_openLegacyEditor' ).mockImplementation( () => {} );
		await overlay._handleEditClick();
		expect( overlay.setname ).toBe( 'Named' );
		expect( overlay._buildEditUrl() ).toContain( 'layersetid=42' );
		expect( overlay._openLegacyEditor ).toHaveBeenCalledTimes( 1 );
		info.sourceIsCurrent = 0;
		await overlay._handleEditClick();
		expect( overlay._openLegacyEditor ).toHaveBeenCalledTimes( 1 );
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-revision-unavailable', { type: 'error' } );
		overlay.destroy(); host.remove();
	} );
} );
