'use strict';

const Background = require( '../../resources/ext.layers.editor/PageOwnedPdfBackground.js' );
const Canvas = require( '../../resources/ext.layers.editor/CanvasManager.js' );
const CreationReader = require( '../../resources/ext.layers.editor/PageOwnedPdfCreationReadClient.js' );
const SavedReader = require( '../../resources/ext.layers.editor/PageOwnedPdfEditorReadClient.js' );
const Read = require( '../../resources/ext.layers.editor/PageOwnedReadClient.js' );
const Ids = require( '../../resources/ext.layers.editor/PageOwnedPdfWorkingSet.js' );
const { setup, preparation, witness, wait, tickUntil, copy } = require( './fixtures/pdfCreationHost.js' );

const rasterUrl = page => page === 1 ? 'data:image/png;base64,cGFnZTE=' : 'data:image/png;base64,cGFnZTI=';
const raster = page => ( { dataUrl: rasterUrl( page ), width: page === 1 ? 416 : 208,
	height: page === 1 ? 208 : 416, pageCount: 2 } );
function savedContext( snapshot, page, revision = 13 ) {
	const result = preparation( true, 2, page ).context;
	const members = snapshot.surfaces.filter( item => item.kind === 'pdf' && item.source.fileTitle === result.surface.source.fileTitle );
	const member = members.find( item => item.source.page === page );
	result.revisionId = revision;
	result.stored = !!member;
	result.members = members.map( item => ( { page: item.source.page, surfaceId: item.id } ) );
	result.surface = member ? copy( member ) : { ...result.surface, id: Ids.surfaceId( 7, revision, 'File:Source.pdf', 'ABC', page ) };
	const url = '/rest.php/layers/v0/pdf?owner=Owner&revid=' + revision + '&binding=' + encodeURIComponent( result.binding );
	result.exactSource = { url, exactVersion: true, pageCount: result.pageCount };
	result.rendition = { url, ...Background.targetDimensions( result.surface, result.sourceGeometry ) };
	return result;
}

describe( 'Authorized exact missing-PDF editor background', () => {
	let viewer, loader, renderPage, destroy, previousViewer, previousLoader;

	beforeEach( () => {
		previousViewer = window.Layers.Viewer;
		previousLoader = mw.loader;
		renderPage = jest.fn( async ( url, page ) => raster( page ) );
		destroy = jest.fn();
		viewer = { PdfRenderer: jest.fn( () => ( { renderPage, destroy } ) ) };
		window.Layers.Viewer = viewer;
		loader = mw.loader = { using: jest.fn().mockResolvedValue() };
	} );

	afterEach( () => {
		window.Layers.Viewer = previousViewer;
		mw.loader = previousLoader;
		jest.restoreAllMocks();
	} );

	test( 'never starts a native thumbnail and commits only the verified selected page raster', async () => {
		const nativeLoad = jest.spyOn( Canvas.prototype, 'loadBackgroundImage' );
		const stage = jest.spyOn( Canvas.prototype, 'stageExactBackground' );
		const work = setup( true, 2, 2, 2, true );
		try {
			expect( nativeLoad ).not.toHaveBeenCalled();
			const pending = wait(), initial = witness( work );
			renderPage.mockReturnValueOnce( pending.promise );
			const loading = work.host.load();
			await tickUntil( () => renderPage.mock.calls.length === 1 );
			expect( witness( work ) ).toEqual( initial );
			expect( stage ).not.toHaveBeenCalled();
			const source = work.native.context.exactSource;
			expect( work.reader.read ).toHaveBeenCalledWith( expect.objectContaining( { sourceKey: source.sourceKey, page: 2 } ) );
			expect( loader.using ).toHaveBeenCalledWith( 'ext.layers.viewer.pdf' );
			expect( renderPage ).toHaveBeenCalledWith( new URL( source.url, window.location.href ).href, 2,
				expect.objectContaining( { exactVersion: true, expectedPageCount: 2, targetWidth: 416, maxDimension: 416 } ) );
			pending.resolve( raster( 2 ) );
			expect( await loading ).toBe( true );
			expect( stage ).toHaveBeenCalledWith( rasterUrl( 2 ) );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 2 ) );
			expect( work.editor.imageUrl ).toBe( rasterUrl( 2 ) );
			expect( work.editor.canvasManager.config.backgroundImageUrl ).toBe( rasterUrl( 2 ) );
			expect( nativeLoad ).not.toHaveBeenCalled();
			expect( work.editor.page ).toBe( 2 );
			work.edit( 'Keep second page' );
			expect( await work.host.turn( 1 ) ).toBe( true );
			expect( viewer.PdfRenderer ).toHaveBeenCalledTimes( 1 );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 1 ) );
			expect( await work.host.turn( 2 ) ).toBe( true );
			expect( work.editor.layers[ 0 ].text ).toBe( 'Keep second page' );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 2 ) );
		} finally { work.close(); }
		expect( destroy ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'count', 'aspect', 'decode', 'source' ] )( 'keeps previous background, geometry, selection and draft on %s refusal', async reason => {
		const work = setup( true, 2, 2, 2, true );
		try {
			expect( await work.host.load() ).toBe( true );
			work.edit( 'Retain existing page' );
			work.editor.canvasManager.selectionManager.selectLayer( 'text-2' );
			const before = witness( work ), draft = work.host.captureDraftEnvelope();
			if ( reason === 'count' ) { renderPage.mockResolvedValueOnce( { ...raster( 1 ), pageCount: 3 } ); }
			if ( reason === 'aspect' ) { renderPage.mockResolvedValueOnce( { ...raster( 1 ), height: 300 } ); }
			if ( reason === 'decode' ) { renderPage.mockRejectedValueOnce( new Error( 'private render failure' ) ); }
			if ( reason === 'source' ) {
				const changed = preparation( true, 2, 1, 2, true );
				changed.context.exactSource.sourceKey = 'b'.repeat( 64 );
				work.reader.read.mockResolvedValueOnce( changed );
			}
			expect( await work.host.turn( 1 ) ).toBe( false );
			expect( witness( work ) ).toEqual( before );
			expect( work.host.captureDraftEnvelope() ).toEqual( draft );
			expect( await work.host.turn( 1 ) ).toBe( true );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 1 ) );
		} finally { work.close(); }
	} );

	test( 'cancels and ignores a late private render when a newer page turn wins', async () => {
		const work = setup( true, 2, 2, 2, true );
		try {
			expect( await work.host.load() ).toBe( true );
			work.edit( 'Keep active page' );
			const pending = wait();
			renderPage.mockReturnValueOnce( pending.promise );
			const old = work.host.turn( 1 );
			await tickUntil( () => renderPage.mock.calls.length === 2 );
			const signal = renderPage.mock.calls[ 1 ][ 2 ].signal;
			expect( await work.host.turn( 2 ) ).toBe( true );
			expect( signal.aborted ).toBe( true );
			const before = witness( work );
			pending.resolve( raster( 1 ) );
			expect( await old ).toBe( false );
			expect( witness( work ) ).toEqual( before );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 2 ) );
			expect( work.editor.layers[ 0 ].text ).toBe( 'Keep active page' );
		} finally { work.close(); }
	} );

	test( 'restores the exact original page and its Undo timeline from a creation backup', async () => {
		const original = setup( true, 2, 2, 2, true );
		let backup;
		try {
			expect( await original.host.load() ).toBe( true );
			original.edit( 'Second' );
			expect( await original.host.turn( 1 ) ).toBe( true );
			original.edit( 'First' );
			backup = original.host.captureDraftEnvelope();
		} finally { original.close(); }
		const current = setup( true, 2, 2, 2, true );
		try {
			expect( await current.host.load() ).toBe( true );
			const prepared = current.host.prepareDraftRecovery( backup );
			expect( await current.host.commitDraftRecovery( prepared.handle ) ).toBe( true );
			expect( current.editor.config.imageUrl ).toBe( rasterUrl( 1 ) );
			expect( current.editor.layers[ 0 ].text ).toBe( 'First' );
			expect( current.editor.historyManager.undo() ).toBe( true );
			expect( current.editor.layers ).toEqual( [] );
			expect( await current.host.turn( 2 ) ).toBe( true );
			expect( current.editor.layers[ 0 ].text ).toBe( 'Second' );
		} finally { current.close(); }
	} );

	test.each( [ 'url', 'geometry', 'image', 'decoded source', 'ownership' ] )(
		'refuses exact raster %s altered after asynchronous recovery authorization', async field => {
			const stageSpy = jest.spyOn( Canvas.prototype, 'stageExactBackground' );
			const work = setup( true, 2, 2, 2, true );
			try {
				expect( await work.host.load() ).toBe( true );
				work.edit( 'Keep second' );
				expect( await work.host.turn( 1 ) ).toBe( true );
				work.edit( 'Keep first' );
				const backup = work.host.captureDraftEnvelope();
				expect( await work.host.turn( 2 ) ).toBe( true );
				const before = witness( work ), current = work.host.captureDraftEnvelope();
				const prepared = work.host.prepareDraftRecovery( backup );
				await expect( work.host.commitDraftRecovery( prepared.handle, undefined, async () => {
					const stage = stageSpy.mock.results.at( -1 ).value;
					expect( stage.ready ).toBe( true );
					if ( field === 'url' ) { stage.url = '/wrong-raster.png'; }
					if ( field === 'geometry' ) { stage.info.width++; }
					if ( field === 'image' ) { stage.image = { ...stage.image }; }
					if ( field === 'decoded source' ) { stage.image.src = '/wrong-raster.png'; }
					if ( field === 'ownership' ) { work.editor.canvasManager.exactStages.delete( stage ); }
				} ) ).rejects.toThrow();
				expect( witness( work ) ).toEqual( before );
				expect( work.host.captureDraftEnvelope() ).toEqual( current );
				expect( work.editor.canvasManager.exactStages.size ).toBe( 0 );
				expect( work.publisher.publish ).not.toHaveBeenCalled();
			} finally { work.close(); }
		} );

	test( 'confirmed first Save changes to a stored pinned PDF route and releases the missing document', async () => {
		const work = setup( true, 2, 2, 2, true );
		let result;
		try {
			expect( await work.host.load() ).toBe( true );
			work.edit( 'Saved anchor' );
			work.publisher.publish.mockResolvedValue( { revisionId: 13 } );
			await work.host.save( '', async () => {} );
			const sent = work.host.captureDraftEnvelope().confirmation.snapshot;
			const context = page => savedContext( sent, page );
			const dependencies = { reader: { read: jest.fn( async () => ( { revisionId: 13, snapshot: copy( sent ) } ) ) },
				pdfReader: { read: jest.fn( async request => context( request.page ) ) }, publisher: work.publisher };
			const before = witness( work ), original = dependencies.pdfReader.read.getMockImplementation();
			dependencies.pdfReader.read.mockImplementation( async request => {
				const value = context( request.page );
				delete value.exactSource;
				value.rendition.url = '/unverified-thumb.png';
				return value;
			} );
			await expect( work.host.handoffSavedSession( dependencies ) ).rejects.toThrow();
			expect( witness( work ) ).toEqual( before );
			dependencies.pdfReader.read.mockImplementation( original );
			result = await work.host.handoffSavedSession( dependencies );
			expect( result.needsRefresh ).toBe( false );
			expect( destroy ).toHaveBeenCalledTimes( 2 );
			expect( renderPage.mock.calls.at( -1 )[ 0 ] ).toBe( new URL( context( 2 ).exactSource.url, window.location.href ).href );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 2 ) );
			expect( await result.coordinator.turn( 1 ) ).toBe( true );
			expect( renderPage.mock.calls.at( -1 )[ 0 ] ).toBe( new URL( context( 1 ).exactSource.url, window.location.href ).href );
			expect( work.editor.config.imageUrl ).toBe( rasterUrl( 1 ) );
		} finally { result?.bridge.dispose(); work.close(); }
	} );

	test( 'checks native aspect while preserving independently authored saved canvas size and authorized old revision alias', async () => {
		const current = preparation( true, 2, 2, 2 ).context;
		current.revisionId = 13; current.stored = true;
		current.surface.canvas = { ...current.surface.canvas, width: 333, height: 111 };
		const url = '/rest.php/layers/v0/pdf?owner=Owner&revid=13&binding=' + encodeURIComponent( current.binding );
		current.exactSource = { url, exactVersion: true, pageCount: 2 };
		current.rendition = { url, ...Background.targetDimensions( current.surface, current.sourceGeometry ) };
		expect( current.rendition ).toMatchObject( { width: 333, height: 666 } );
		const original = copy( current.surface );
		original.canvas.width = 111;
		const review = Background.reviewedContext( current, 12, original );
		expect( Background.exactUrl( review ) ).toBe( new URL( url, window.location.href ).href );
		expect( () => Background.exactUrl( { ...review } ) ).toThrow();
		const wrong = copy( current );
		wrong.exactSource.url = wrong.rendition.url = url.replace( 'revid=13', 'revid=12' );
		expect( () => Background.exactUrl( wrong ) ).toThrow();
		const background = new Background();
		const rounded = { ...raster( 2 ), width: 333, height: 665 };
		renderPage.mockResolvedValueOnce( rounded );
		const stage = { url: rounded.dataUrl, ready: true, image: { src: rounded.dataUrl },
			info: { width: 333, height: 665 }, promise: Promise.resolve(), dispose: jest.fn() };
		const canvas = { stageExactBackground: jest.fn( () => stage ) };
		const request = background.prepare( canvas, review, () => {} );
		expect( await request.promise ).toBe( stage );
		expect( renderPage ).toHaveBeenCalledWith( new URL( url, window.location.href ).href, 2,
			expect.objectContaining( { targetWidth: 666, maxDimension: 666 } ) );
		expect( review.surface.canvas ).toMatchObject( { width: 111, height: 111 } );
		request.dispose(); background.destroy();
	} );

	test.each( [ 'source', 'naturalWidth', 'naturalHeight' ] )( 'refuses an already mismatched decoded %s before certifying the stage', async field => {
		const context = preparation( true, 2, 2, 2, true ).context;
		const result = raster( 2 );
		const stage = { url: result.dataUrl, ready: true, info: { width: result.width, height: result.height },
			image: { src: result.dataUrl, naturalWidth: result.width, naturalHeight: result.height },
			promise: Promise.resolve(), dispose: jest.fn() };
		if ( field === 'source' ) { stage.image.src = '/different.png'; } else { stage.image[ field ]++; }
		const background = new Background();
		try {
			const request = background.prepare( { stageExactBackground: () => stage }, context, () => {} );
			await expect( request.promise ).rejects.toThrow();
			expect( stage.dispose ).toHaveBeenCalledTimes( 1 );
		} finally { background.destroy(); }
	} );

	test( 'requires the original key on every opted-in creation read and private mode on saved reads', async () => {
		const native = preparation( true, 2, 1, 2, true ), key = native.context.exactSource.sourceKey;
		const response = { layerspdfcreationread: { version: 1, data: JSON.stringify( native ) } };
		const api = { post: jest.fn().mockResolvedValue( response ) };
		const reader = new CreationReader( api, key );
		expect( await reader.read( { ...native.target, selection: native.selection, page: 1 } ) ).toEqual( native );
		expect( api.post.mock.calls[ 0 ][ 0 ].sourcekey ).toBe( key );
		await expect( reader.read( { ...native.target, selection: native.selection, page: 1, sourceKey: 'b'.repeat( 64 ) } ) ).rejects.toThrow();
		expect( api.post ).toHaveBeenCalledTimes( 1 );
		const unkeyed = preparation( true, 2, 1 );
		api.post.mockResolvedValueOnce( { layerspdfcreationread: { version: 1, data: JSON.stringify( unkeyed ) } } );
		await expect( reader.read( { ...native.target, selection: native.selection, page: 1 } ) ).rejects.toThrow();
		const saved = savedContext( { surfaces: [ native.anchorSurface ] }, 2 );
		const transport = { get: jest.fn().mockResolvedValue( { layersread: { editor: saved } } ) };
		const savedReader = new SavedReader( transport, true );
		const query = { owner: 'Owner', revisionId: 13, binding: saved.binding, page: 2 };
		expect( await savedReader.read( query ) ).toEqual( saved );
		expect( transport.get.mock.calls[ 0 ][ 0 ].exactsource ).toBe( true );
		const refused = { ...saved }; delete refused.exactSource;
		transport.get.mockResolvedValueOnce( { layersread: { editor: refused } } );
		await expect( savedReader.read( query ) ).rejects.toThrow();
		const snapshot = { schemaVersion: 1, surfaces: [ native.anchorSurface ] };
		transport.get.mockResolvedValueOnce( { layersread: { revisionId: 13, snapshot, sourceGeometry: {} } } );
		await new Read( transport, true ).read( { owner: 'Owner', revisionId: 13 } );
		expect( transport.get.mock.calls.at( -1 )[ 0 ].snapshotonly ).toBe( true );
	} );
} );
