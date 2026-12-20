/** @jest-environment jsdom */

require( '../../resources/ext.layers.editor/LayersEditor.js' );
require( '../../resources/ext.layers.editor/PageBuffer.js' );
const { APIManager } = require( '../../resources/ext.layers.editor/APIManager.js' );
const Editor = window.Layers.Core.Editor;
const PageBuffer = window.Layers.Editor.PageBuffer;

function deferred() {
	let resolve, reject;
	const promise = new Promise( ( yes, no ) => { resolve = yes; reject = no; } );
	return { promise, resolve, reject };
}

function editor() {
	const inst = Object.create( Editor.prototype );
	const state = { layers: [], isDirty: false, currentSetName: 'A' };
	Object.assign( inst, {
		page: 1, pageCount: 5, filename: 'Test.pdf', config: {},
		pageBuffer: new PageBuffer(),
		stateManager: {
			get: key => state[ key ],
			set: ( key, value ) => { state[ key ] = value; }
		},
		uiManager: { destroy: jest.fn() },
		canvasManager: { renderLayers: jest.fn(), setBackgroundImageUrl: jest.fn(), setBaseDimensions: jest.fn() },
		buildSetSelector: jest.fn(), buildRevisionSelector: jest.fn(),
		refreshPageControls: jest.fn(), syncPageInUrl: jest.fn(),
		notifyUser: jest.fn(), errorLog: jest.fn(), debugLog: jest.fn(),
		getMessage: ( key, fallback ) => fallback,
		apiManager: { savePageLayers: jest.fn().mockResolvedValue( {} ) },
		saveCurrentPage: jest.fn( () => { state.isDirty = false; return Promise.resolve( true ); } )
	} );
	return inst;
}

function attachLoader( inst ) {
	const manager = Object.create( APIManager.prototype );
	const requests = [];
	Object.assign( manager, {
		editor: inst,
		api: { get: jest.fn( params => {
			const pending = deferred();
			requests.push( { ...pending, page: params.page } );
			return pending.promise;
		} ) },
		showSpinner: jest.fn(), hideSpinner: jest.fn(), getMessage: key => key,
		handleLoadError: jest.fn(),
		processLayersData: jest.fn( data => {
			inst.stateManager.set( 'layers', data.layersinfo.layers );
		} )
	} );
	inst.apiManager = manager;
	return requests;
}

test( 'early PDF Save cannot finish a tool, start a write, clear a summary or run later', async () => {
	const Actions = require( '../../resources/ext.layers.editor/PageOwnedDraftRecoveryActions.js' );
	const inst = editor(), manager = inst.apiManager = Object.create( APIManager.prototype );
	const save = jest.fn().mockResolvedValue( { revisionId: 42 } );
	inst.toolbar = { saveButton: document.createElement( 'button' ) };
	inst.canvasManager.freeformTool = { prepareSave: jest.fn() };
	const summary = { getValue: () => 'Keep this', clear: jest.fn() };
	Object.assign( manager, {
		editor: inst, pageOwnedBridge: { pdfCoordinator: {} }, pageOwnedSummaryField: summary,
		pageOwnedDrafts: { ready: false, save }, hideSpinner: jest.fn()
	} );
	const recovery = manager.pageOwnedRecoveryActions = new Actions( manager );
	const buffered = jest.spyOn( inst.pageBuffer, 'dirtyPages' );
	recovery.setPdfBusy( true );
	expect( inst.toolbar.saveButton.disabled ).toBe( true );
	await expect( inst.save() ).resolves.toBe( false );
	await expect( Editor.prototype.saveCurrentPage.call( inst ) ).resolves.toBe( false );
	await expect( manager.saveLayers() ).rejects.toThrow( 'layers-editor-session-unavailable' );
	expect( inst._savePromise ).toBeUndefined();
	expect( buffered ).not.toHaveBeenCalled();
	expect( inst.saveCurrentPage ).not.toHaveBeenCalled();
	expect( inst.canvasManager.freeformTool.prepareSave ).not.toHaveBeenCalled();
	expect( inst.notifyUser ).not.toHaveBeenCalled();
	expect( manager.hideSpinner ).not.toHaveBeenCalled();
	recovery.setPdfBusy( false );
	expect( inst.toolbar.saveButton.disabled ).toBe( true );
	await expect( inst.save() ).resolves.toBe( false );
	await expect( manager.saveLayers() ).rejects.toThrow( 'layers-editor-session-unavailable' );
	expect( summary.clear ).not.toHaveBeenCalled();
	expect( save ).not.toHaveBeenCalled();
} );

test( 'PDF recovery rejects direct and editor turns before staging, committing a tool or invalidating work', async () => {
	const Coordinator = require( '../../resources/ext.layers.editor/PageOwnedPdfEditorCoordinator.js' );
	const inst = editor(), prepareSave = jest.fn();
	inst.canvasManager.freeformTool = { prepareSave };
	const turn = Object.create( Coordinator.prototype );
	turn.bridge = inst.apiManager.pageOwnedBridge = { editor: inst, pdfCoordinator: turn };
	turn.invalidate = jest.fn();
	inst.apiManager.pageOwnedRecoveryActions = { pdfBusy: true };
	await expect( inst.navigateToPage( 2 ) ).resolves.toBe( false );
	await expect( inst.performPageNavigation( 2 ) ).resolves.toBe( false );
	turn.bridge.disposed = true;
	turn.bridge.editor = null;
	await expect( turn.turn( 2 ) ).resolves.toBe( false );
	expect( prepareSave ).not.toHaveBeenCalled();
	expect( turn.invalidate ).not.toHaveBeenCalled();
	expect( inst.syncPageInUrl ).not.toHaveBeenCalled();
	expect( inst.page ).toBe( 1 );
} );

describe( 'Legacy PDF turns', () => {
	function pdf() {
		const inst = editor(), images = [], requests = attachLoader( inst );
		inst.imageUrl = '/1.png';
		inst.stateManager.set( 'layers', [ { id: 'page1' } ] );
		inst.stateManager.set( 'isDirty', true );
		inst.historyManager = { clearHistory: jest.fn(), saveInitialState: jest.fn() };
		Object.assign( inst.canvasManager, {
			stageExactBackground: jest.fn( url => {
				const stage = { url, ...deferred(), dispose: jest.fn() };
				images.push( stage );
				return stage;
			} ),
			preflightStagedBackground: jest.fn(),
			commitStagedBackground: jest.fn( () => {
				expect( inst.stateManager.get( 'isLoading' ) ).toBe( true );
			} )
		} );
		return { inst, images, requests };
	}

	const page = n => ( { layersinfo: { page: n, imageUrl: '/' + n + '.png', layers: [ { id: 'page' + n } ] } } );

	it( 'waits for both reads before switching and stages a buffered return without fetching its data', async () => {
		const { inst, requests, images } = pdf();
		const turn = inst.navigateToPage( 2 );
		expect( inst.pendingPdfPage ).toBe( 2 );
		expect( inst.stateManager.get( 'isLoading' ) ).toBe( true );
		expect( requests[ 0 ].page ).toBe( 2 );
		requests[ 0 ].resolve( page( 2 ) );
		await Promise.resolve();
		expect( images[ 0 ].url ).toBe( '/2.png' );
		expect( inst.page ).toBe( 1 );
		expect( inst.apiManager.hideSpinner ).not.toHaveBeenCalled();
		expect( inst.historyManager.clearHistory ).not.toHaveBeenCalled();
		expect( inst.apiManager.processLayersData ).not.toHaveBeenCalled();
		images[ 0 ].resolve();
		await expect( turn ).resolves.toBe( true );
		expect( inst.page ).toBe( 2 );
		expect( inst.stateManager.get( 'layers' ) ).toEqual( [ { id: 'page2' } ] );
		expect( inst.pendingPdfPage ).toBeNull();
		const back = inst.navigateToPage( 1 );
		expect( requests ).toHaveLength( 1 );
		expect( images[ 1 ].url ).toBe( '/1.png' );
		expect( inst.pageBuffer.has( 1 ) ).toBe( true );
		expect( inst.pendingPdfPage ).toBe( 1 );
		images[ 1 ].resolve();
		await expect( back ).resolves.toBe( true );
		expect( inst.apiManager.hideSpinner ).toHaveBeenCalledTimes( 2 );
		expect( inst.stateManager.get( 'isLoading' ) ).toBe( false );
		expect( inst.stateManager.get( 'layers' ) ).toEqual( [ { id: 'page1' } ] );
		expect( inst.stateManager.get( 'isDirty' ) ).toBe( true );
		expect( inst.pageBuffer.isEmpty() ).toBe( true );
		expect( inst.canvasManager.commitStagedBackground ).toHaveBeenCalledTimes( 2 );
		expect( inst.canvasManager.setBackgroundImageUrl ).not.toHaveBeenCalled();
	} );

	it.each( [ 'data', 'wrong page', 'missing URL', 'image', 'preflight' ] )(
		'keeps the active edits and history when %s fails', async reason => {
			const { inst, requests, images } = pdf();
			const turn = inst.navigateToPage( 2 );
			if ( reason === 'data' ) {
				requests[ 0 ].reject( new Error() );
			} else {
				requests[ 0 ].resolve( reason === 'missing URL' ? { layersinfo: {} } : page( reason === 'wrong page' ? 3 : 2 ) );
				await Promise.resolve();
				if ( reason === 'image' ) {
					images[ 0 ].reject( new Error() );
				} else if ( reason === 'preflight' ) {
					inst.canvasManager.preflightStagedBackground.mockImplementation( () => { throw new Error(); } );
					images[ 0 ].resolve();
				}
			}
			await expect( turn ).resolves.toBe( false );
			expect( inst.page ).toBe( 1 );
			expect( inst.stateManager.get( 'layers' ) ).toEqual( [ { id: 'page1' } ] );
			expect( inst.stateManager.get( 'isDirty' ) ).toBe( true );
			expect( inst.historyManager.clearHistory ).not.toHaveBeenCalled();
			expect( inst.pendingPdfPage ).toBeNull();
			expect( inst.stateManager.get( 'isLoading' ) ).toBe( false );
			expect( inst.notifyUser ).toHaveBeenCalledTimes( 1 );
		} );

	it( 'cancels a pending turn immediately and ignores a late response', async () => {
		const { inst, requests, images } = pdf();
		const first = inst.navigateToPage( 2 );
		await expect( inst.navigateToPage( 1 ) ).resolves.toBe( false );
		expect( inst.pendingPdfPage ).toBeNull();
		expect( inst.stateManager.get( 'isLoading' ) ).toBe( false );
		requests[ 0 ].resolve( page( 2 ) );
		await expect( first ).resolves.toBe( false );
		expect( images ).toHaveLength( 0 );
		expect( inst.notifyUser ).not.toHaveBeenCalled();
	} );

	it( 'a superseded image cannot clear loading on a newer page or replace it', async () => {
		const { inst, requests, images } = pdf();
		const second = inst.navigateToPage( 2 );
		requests[ 0 ].resolve( page( 2 ) );
		await Promise.resolve();
		const third = inst.navigateToPage( 3 );
		expect( images[ 0 ].dispose ).toHaveBeenCalled();
		images[ 0 ].resolve();
		await expect( second ).resolves.toBe( false );
		expect( inst.pendingPdfPage ).toBe( 3 );
		expect( inst.apiManager.hideSpinner ).not.toHaveBeenCalled();
		requests[ 1 ].resolve( page( 3 ) );
		await Promise.resolve();
		images[ 1 ].resolve();
		await expect( third ).resolves.toBe( true );
		expect( inst.page ).toBe( 3 );
		expect( inst.imageUrl ).toBe( '/3.png' );
		expect( inst.apiManager.hideSpinner ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'Document save and page isolation', () => {
	test( 'Save on close keeps failed pages open, then closes after a successful retry', async () => {
		const inst = editor();
		const held = { page: 2, setName: 'A', layers: [ { id: 'unsaved' } ] };
		inst.pageBuffer.stash( 2, held );
		inst.apiManager.savePageLayers.mockRejectedValueOnce( new Error( 'offline' ) );
		inst.dialogManager = { showSaveDiscardDialog: jest.fn().mockResolvedValue( 'save' ) };
		inst.cancel( false );
		await new Promise( resolve => setTimeout( resolve, 0 ) );
		expect( inst.uiManager.destroy ).not.toHaveBeenCalled();
		expect( inst.pageBuffer.get( 2 ) ).toBe( held );
		expect( inst.hasUnsavedChanges() ).toBe( true );
		inst.cancel( false );
		await new Promise( resolve => setTimeout( resolve, 0 ) );
		expect( inst.uiManager.destroy ).toHaveBeenCalledTimes( 1 );
		expect( inst.hasUnsavedChanges() ).toBe( false );
	} );

	test( 'save returns false for a partial document failure even if the current page succeeds', async () => {
		const inst = editor();
		inst.pageBuffer.stash( 2, { page: 2, layers: [] } );
		inst.apiManager.savePageLayers.mockRejectedValueOnce( new Error( 'denied' ) );
		await expect( inst.save() ).resolves.toBe( false );
		expect( inst.saveCurrentPage ).toHaveBeenCalled();
	} );

	test( 'a buffered round trip restores the exact set and background in the next save payload', async () => {
		const inst = editor();
		Object.entries( { isDirty: true, currentSetName: 'A', backgroundVisible: false,
			backgroundOpacity: 0, currentLayerSetId: 17, layers: [ { id: 'page1' } ] }
		).forEach( ( [ key, value ] ) => inst.stateManager.set( key, value ) );
		inst.apiManager.loadLayers = jest.fn().mockResolvedValue( {} );
		await inst.performPageNavigation( 2 );
		inst.stateManager.set( 'currentSetName', 'B' );
		inst.stateManager.set( 'backgroundVisible', true );
		inst.stateManager.set( 'backgroundOpacity', 1 );
		await inst.performPageNavigation( 1 );
		const payload = APIManager.prototype.buildSavePayload.call( { editor: inst } );
		expect( payload ).toMatchObject( { page: 1, setname: 'A' } );
		expect( JSON.parse( payload.data ) ).toMatchObject( {
			layers: [ { id: 'page1' } ], backgroundVisible: false, backgroundOpacity: 0
		} );
		expect( inst.stateManager.get( 'currentLayerSetId' ) ).toBe( 17 );
	} );

	test( 'a slow previous page cannot change layer state or the displayed raster', async () => {
		const inst = editor();
		const pending = attachLoader( inst );
		const second = inst.performPageNavigation( 2 );
		const third = inst.performPageNavigation( 3 );
		pending[ 1 ].resolve( { layersinfo: { layers: [ { id: 'page3' } ], imageUrl: '/3.png' } } );
		await third;
		pending[ 0 ].resolve( { layersinfo: { layers: [ { id: 'page2' } ], imageUrl: '/2.png' } } );
		await second;
		expect( inst.page ).toBe( 3 );
		expect( inst.imageUrl ).toBe( '/3.png' );
		expect( inst.stateManager.get( 'layers' ) ).toEqual( [ { id: 'page3' } ] );
		expect( inst.apiManager.processLayersData ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'resolve', 'reject' ] )( 'returning to a buffered page ignores an old request %s', async outcome => {
		const inst = editor();
		inst.stateManager.set( 'isDirty', true );
		inst.stateManager.set( 'layers', [ { id: 'kept' } ] );
		const pending = attachLoader( inst );
		const second = inst.performPageNavigation( 2 );
		await inst.performPageNavigation( 1 );
		pending[ 0 ][ outcome ]( { layersinfo: { layers: [] } } );
		await second;
		expect( inst.page ).toBe( 1 );
		expect( inst.stateManager.get( 'layers' ) ).toEqual( [ { id: 'kept' } ] );
		expect( inst.stateManager.get( 'isDirty' ) ).toBe( true );
		expect( inst.stateManager.get( 'isLoading' ) ).toBe( false );
		expect( inst.apiManager.processLayersData ).not.toHaveBeenCalled();
		expect( inst.apiManager.handleLoadError ).not.toHaveBeenCalled();
	} );
} );
