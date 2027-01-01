'use strict';

const StateManager = require( '../../resources/ext.layers.editor/StateManager.js' );
const fixture = require( '../fixtures/revisions/slide-document-v1.json' );
require( '../../resources/ext.layers.editor/PageOwnedReadClient.js' );
require( '../../resources/ext.layers.editor/PageOwnedPublishClient.js' );
require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers.editor/PageOwnedEditorSession.js' );
require( '../../resources/ext.layers.editor/PageOwnedEditorBridge.js' );
require( '../../resources/ext.layers.editor/PageOwnedDraftStore.js' );
require( '../../resources/ext.layers.editor/PageOwnedDraftController.js' );
require( '../../resources/ext.layers.editor/PageOwnedDraftLifecycle.js' );
require( '../../resources/ext.layers.editor/PageOwnedRecoveryDialog.js' );
require( '../../resources/ext.layers.editor/PageOwnedDraftRecoveryActions.js' );
require( '../../resources/ext.layers.editor/PageOwnedRevisionControl.js' );
require( '../../resources/ext.layers.editor/PageOwnedNameControl.js' );
require( '../../resources/ext.layers.editor/PageOwnedSummaryField.js' );

describe( 'APIManager page-owned routing', () => {
	let APIManager, manager, editor, api;
	beforeAll( () => {
		window.Layers.Editor.APIErrorHandler = class {
			setEnableSaveButtonCallback() {}
			destroy() {}
		};
		window.Layers.Editor.ExportController = class {};
		require( '../../resources/ext.layers.editor/APIManager.js' );
		APIManager = window.Layers.Core.APIManager;
		require( '../../resources/ext.layers.editor/LayersEditor.js' );
	} );
	beforeEach( () => {
		const records = new Map();
		window.localStorage = {
			getItem: ( key ) => records.get( key ) ?? null,
			setItem: ( key, value ) => records.set( key, value ),
			key: ( index ) => Array.from( records.keys() )[ index ] ?? null,
			get length() { return records.size; }
		};
		mw.msg = jest.fn( ( key ) => key );
		mw.notify = jest.fn();
		api = {
			get: jest.fn().mockResolvedValue( { layersread: {
				revisionId: 12, snapshot: fixture, sourceGeometry: {}
			} } ),
			postWithToken: jest.fn().mockResolvedValue( { layerspublish: { result: 'Success', revid: 13 } } )
		};
		mw.Api = jest.fn( () => api );
		editor = {
			config: { pageOwned: { owner: 'Owner', revisionId: 12, surfaceId: 'presentation', draftScope: { wiki: 'test', user: '1' } } },
			filename: 'Slide:Legacy-name-must-not-be-used',
			stateManager: new StateManager(),
			uiManager: { hideSpinner: jest.fn(), container: document.createElement( 'div' ) }
		};
		manager = new APIManager( editor );
	} );
	afterEach( () => {
		manager.destroy();
		editor.stateManager.destroy();
	} );

	function countPanel() {
		const messages = require( '../../i18n/en.json' );
		require( '../../resources/ext.layers.editor/LayerPanel.js' );
		const view = Object.assign( Object.create( window.Layers.UI.LayerPanel.prototype ), {
			editor, stateSubscriptions: [], renderLayerList: jest.fn(), updateLayers: jest.fn(),
			updateCodePanel: jest.fn(), updatePropertiesPanel: jest.fn(), ariaLiveRegion: document.createElement( 'div' ),
			msg: ( key, fallback, count ) => ( messages[ key ] || fallback ).replace( '$1', count )
		} );
		view.subscribeToState();
		editor.layerPanel = view;
		return view;
	}

	it( 'announces real admitted saved startup layers and preserves accepted draft feedback', async () => {
		const view = countPanel(), say = jest.spyOn( view, 'announceToScreenReader' );
		await manager.loadLayers( true );
		await new Promise( resolve => setTimeout( resolve, 60 ) );
		expect( editor.stateManager.get( 'layers' ) ).toHaveLength( 1 );
		expect( view.ariaLiveRegion.textContent ).toBe( '1 layers total.' );
		expect( say.mock.calls.flat() ).toEqual( [ '1 layers total.' ] );
		const live = manager.pageOwnedBridge.getLiveState();
		manager.pageOwnedBridge.restoreDraft( { editorState: { ...live,
			layers: live.layers.concat( { ...live.layers[ 0 ], id: 'from-draft' } ) }, publicationBlocked: false } );
		await new Promise( resolve => setTimeout( resolve, 60 ) );
		expect( view.ariaLiveRegion.textContent ).toBe( 'Layer added.2 layers total.' );
		expect( say.mock.calls.flat() ).toEqual( [ '1 layers total.', 'Layer added.2 layers total.' ] );
	} );

	it.each( [ false, true ] )( 'keeps empty or refused page-owned startup quiet, refused=%s', async refused => {
		const view = countPanel(), say = jest.spyOn( view, 'announceToScreenReader' );
		if ( refused ) {
			api.get.mockRejectedValue( { code: 'layers-revision-unavailable' } );
			await expect( manager.loadLayers( true ) ).rejects.toBeDefined();
		} else {
			const empty = { ...fixture, surfaces: [ { ...fixture.surfaces[ 0 ], layers: [], readingOrder: [] } ] };
			api.get.mockResolvedValue( { layersread: { revisionId: 12, snapshot: empty, sourceGeometry: {} } } );
			await manager.loadLayers( true );
		}
		expect( say ).not.toHaveBeenCalled();
		// A later actual layer mutation is never consumed as the initial admission.
		editor.stateManager.set( 'layers', [ fixture.surfaces[ 0 ].layers[ 0 ] ] );
		editor.stateManager.set( 'layers', [] );
		expect( say.mock.calls.flat() ).toEqual( [ 'Layer added.1 layers total.', 'Layer removed.0 layers total.' ] );
		await new Promise( resolve => setTimeout( resolve, 60 ) );
		expect( view.ariaLiveRegion.textContent ).toBe( 'Layer removed.0 layers total.' );
	} );

	it.each( [ true, false ] )( 'backs up while PDF history is live, editor-driven close = %s', async normal => {
		await manager.loadLayers();
		const order = [];
		manager.pageOwnedImport = { dispose: () => order.push( 'import' ) };
		manager.pageOwnedDrafts.controller.persist = () => order.push( editor.isDestroyed ? 'late' : 'draft' );
		if ( normal ) {
			expect( manager.prepareDestroy() ).toBe( true );
			editor.isDestroyed = true;
		}
		manager.destroy();
		expect( order ).toEqual( [ 'draft', 'import' ] );
	} );

	it( 'retains server PageID through the real session and publisher despite config mutation', async () => {
		manager.destroy();
		editor.config.pageOwned.pageId = 228;
		manager = new APIManager( editor );
		editor.config.pageOwned.pageId = 999;
		await manager.loadLayers();
		editor.stateManager.set( 'slideCanvasWidth', 901 );
		await manager.saveLayers();
		expect( api.postWithToken ).toHaveBeenCalledTimes( 1 );
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).toMatchObject( { pageid: 228, baserevid: 12 } );
	} );

	it.each( [ 'text', 'textbox', 'callout' ] )( 'preserves a styled field across %s Save and reload', async ( type ) => {
		await manager.loadLayers();
		const layer = {
			id: 'title', type, x: 20, y: 40, width: 300, height: 80, text: 'Pressure: \uFFFC.',
			richText: [ { text: 'Pressure: ' }, {
				text: '\uFFFC', fieldRef: 'v1:' + 'a'.repeat( 64 ), style: { fontWeight: 'bold' }
			}, { text: '.' } ]
		};
		const original = JSON.parse( JSON.stringify( layer ) );
		editor.stateManager.set( 'layers', [ layer ] );
		await manager.saveLayers();
		const snapshot = JSON.parse( api.postWithToken.mock.calls[ 0 ][ 1 ].data );
		expect( snapshot.surfaces[ 0 ].layers ).toEqual( [ original ] );
		manager.destroy();
		editor.config.pageOwned.revisionId = 13;
		editor.stateManager.set( 'layers', [] );
		api.get.mockResolvedValue( { layersread: { revisionId: 13, snapshot, sourceGeometry: {} } } );
		manager = new APIManager( editor );
		await manager.loadLayers();
		expect( editor.stateManager.get( 'layers' ) ).toEqual( [ original ] );
	} );

	it( 'uses exact read and page publication through the existing load/save entry points', async () => {
		await manager.loadLayers();
		expect( api.get ).toHaveBeenCalledWith( { action: 'layersread', formatversion: 2, owner: 'Owner', revid: 12 } );
		editor.stateManager.set( 'slideCanvasWidth', 901 );
		const result = await manager.saveLayers();
		expect( result ).toMatchObject( { revisionId: 13, dirty: false } );
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).toMatchObject( {
			action: 'layerspublish', owner: 'Owner', baserevid: 12
		} );
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).not.toHaveProperty( 'filename' );
		expect( editor.stateManager.get( 'currentLayerSetId' ) ).not.toBe( 13 );
	} );

	it( 'mounts the revision check only after load and removes it on disposal', async () => {
		expect( editor.uiManager.container.children ).toHaveLength( 0 );
		await manager.loadLayers();
		const button = editor.uiManager.container.querySelector( '.layers-page-revision-check-button' );
		expect( button.textContent ).toBe( 'layers-page-revision-check-button' );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		const check = jest.spyOn( manager, 'checkPageOwnedRevision' ).mockResolvedValue( {
			phase: 'ready', revisionId: 12, dirty: false, editorStateValid: true, draftPersisted: true
		} );
		button.click();
		await Promise.resolve();
		expect( check ).toHaveBeenCalledTimes( 1 );
		expect( editor.uiManager.container.textContent ).toContain( 'layers-page-revision-check-matched' );
		manager.destroy();
		expect( editor.uiManager.container.children ).toHaveLength( 0 );
	} );

	it( 'marks a backup failure during Save for visibility without changing other draft notices', async () => {
		await manager.loadLayers();
		mw.notify.mockClear();
		manager.pageOwnedDrafts.ui.notifyFailure( true );
		expect( mw.notify ).toHaveBeenLastCalledWith( 'layers-page-draft-failed',
			{ type: 'error', classes: 'layers-save-error' } );
		manager.pageOwnedDrafts.ui.notifyFailure();
		expect( mw.notify ).toHaveBeenLastCalledWith( 'layers-page-draft-failed', { type: 'error' } );
	} );

	it( 'shows the drawing name in the header, and publishes a rename with the next save', async () => {
		const header = document.createElement( 'div' );
		header.className = 'layers-header';
		const right = document.createElement( 'div' );
		right.className = 'layers-header-right';
		header.appendChild( right );
		editor.uiManager.container.appendChild( header );
		editor.uiManager.showPromptDialog = jest.fn().mockResolvedValue( 'Title slide' );
		mw.msg = jest.fn( ( key, ...args ) => [ key, ...args ].join( '|' ) );
		await manager.loadLayers();
		const control = header.querySelector( '.layers-page-drawing-name' );
		expect( control.nextSibling.className ).toBe( 'layers-page-summary' );
		expect( control.nextSibling.nextSibling ).toBe( right );
		expect( control.textContent ).toContain( 'layers-page-drawing-name|Welcome Slide' );
		control.querySelector( 'button' ).click();
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( control.textContent ).toContain( 'layers-page-drawing-name|Title slide' );
		expect( editor.stateManager.get( 'isDirty' ) ).toBe( true );
		expect( api.postWithToken ).not.toHaveBeenCalled();
		await manager.saveLayers();
		expect( JSON.parse( api.postWithToken.mock.calls[ 0 ][ 1 ].data ).surfaces[ 0 ].label ).toBe( 'Title slide' );
		manager.destroy();
		expect( header.querySelector( '.layers-page-drawing-name' ) ).toBeNull();
	} );

	it( 'publishes the header summary, clears it after the save, and keeps it when the save fails', async () => {
		const header = document.createElement( 'div' );
		header.className = 'layers-header';
		const right = document.createElement( 'div' );
		right.className = 'layers-header-right';
		header.appendChild( right );
		editor.uiManager.container.appendChild( header );
		await manager.loadLayers();
		const input = header.querySelector( '.layers-page-summary input' );
		expect( input.parentNode.nextSibling ).toBe( right );
		editor.stateManager.set( 'slideCanvasWidth', 901 );
		input.value = 'Wider slide';
		api.postWithToken.mockRejectedValueOnce( { error: { code: 'layers-edit-filtered' } } );
		await expect( manager.saveLayers() ).rejects.toBeTruthy();
		expect( input.value ).toBe( 'Wider slide' );
		input.value = ' Wider slide ';
		await manager.saveLayers();
		expect( api.postWithToken.mock.calls[ 1 ][ 1 ].summary ).toBe( 'Wider slide' );
		expect( input.value ).toBe( '' );
		manager.destroy();
		expect( header.querySelector( '.layers-page-summary' ) ).toBeNull();
	} );

	it( 'never mounts revision controls for a historical read-only session', async () => {
		manager.destroy();
		editor.config.pageOwned.readOnly = true;
		manager = new APIManager( editor );
		await manager.loadLayers();
		expect( manager.pageOwnedDrafts ).toBeNull();
		expect( editor.uiManager.container.children ).toHaveLength( 0 );
	} );

	it( 'discovers the current owner revision, then authorizes an exact read without publishing', async () => {
		await manager.loadLayers();
		editor.stateManager.set( 'slideCanvasWidth', 901 );
		manager.pageOwnedBridge.session.blockPublication();
		api.get.mockResolvedValueOnce( { query: { pages: [ { revisions: [ { revid: 14 } ] } ] } } )
			.mockResolvedValueOnce( { layersread: { revisionId: 14, snapshot: fixture, sourceGeometry: {} } } );
		expect( await manager.checkPageOwnedRevision() ).toMatchObject( { revisionId: 14, dirty: true, draftPersisted: true } );
		expect( api.get.mock.calls[ 1 ][ 0 ] ).toEqual( {
			action: 'query', prop: 'revisions', titles: 'Owner', rvprop: 'ids', rvlimit: 1, formatversion: 2
		} );
		expect( api.get.mock.calls[ 2 ][ 0 ] ).toEqual( { action: 'layersread', formatversion: 2, owner: 'Owner', revid: 14 } );
		expect( editor.stateManager.get( 'slideCanvasWidth' ) ).toBe( 901 );
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	it( 'retains edits made on the canvas while the exact reconciliation read is pending', async () => {
		await manager.loadLayers();
		let resolveRead, signalRead;
		const started = new Promise( ( done ) => { signalRead = done; } );
		api.get.mockResolvedValueOnce( { query: { pages: [ { revisions: [ { revid: 14 } ] } ] } } )
			.mockImplementationOnce( () => {
				signalRead();
				return new Promise( ( done ) => { resolveRead = done; } );
			} );
		const checking = manager.checkPageOwnedRevision();
		await started;
		editor.stateManager.set( 'slideCanvasWidth', 999 );
		resolveRead( { layersread: { revisionId: 14, snapshot: fixture, sourceGeometry: {} } } );
		expect( await checking ).toMatchObject( { dirty: true, revisionId: 14 } );
		expect( manager.pageOwnedBridge.session.getEditorState().canvas.width ).toBe( 999 );
		expect( editor.stateManager.get( 'isDirty' ) ).toBe( true );
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	it.each( [ {}, { query: { pages: [] } }, { query: { pages: [ { missing: true } ] } },
		{ query: { pages: [ { revisions: [ { revid: '14' } ] } ] } } ] )(
		'rejects malformed or unavailable current-revision discovery without an exact read', async ( response ) => {
			await manager.loadLayers();
			api.get.mockResolvedValueOnce( response );
			await expect( manager.checkPageOwnedRevision() ).rejects.toThrow( 'layers-revision-unavailable' );
			expect( api.get ).toHaveBeenCalledTimes( 2 );
			expect( api.postWithToken ).not.toHaveBeenCalled();
			expect( manager.pageOwnedBridge.session.getStatus().revisionId ).toBe( 12 );
		} );

	it( 'blocks legacy set/revision/buffered operations before any transport', async () => {
		await expect( manager.loadRevisionById( 5 ) ).rejects.toThrow( 'layers-editor-legacy-operation-denied' );
		await expect( manager.loadLayersBySetName( 'other' ) ).rejects.toThrow( 'layers-editor-legacy-operation-denied' );
		await expect( manager.savePageLayers( {} ) ).rejects.toThrow( 'layers-editor-legacy-operation-denied' );
		await expect( manager.deleteLayerSet( 'other' ) ).rejects.toThrow( 'layers-editor-legacy-operation-denied' );
		await expect( manager.renameLayerSet( 'a', 'b' ) ).rejects.toThrow( 'layers-editor-legacy-operation-denied' );
		expect( () => manager.buildSavePayload() ).toThrow( 'layers-editor-legacy-operation-denied' );
		manager.reloadRevisions();
		const rejected = jest.fn();
		manager.performSaveWithRetry( {}, 0, jest.fn(), rejected );
		expect( rejected ).toHaveBeenCalledTimes( 1 );
		expect( api.get ).not.toHaveBeenCalled();
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	it( 'does not fall back to a legacy read when the revision is unavailable', async () => {
		api.get.mockRejectedValue( { code: 'layers-revision-unavailable' } );
		await expect( manager.loadLayers() ).rejects.toMatchObject( { code: 'layers-revision-unavailable' } );
		expect( api.get ).toHaveBeenCalledTimes( 1 );
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	it.each( [ true, false ] )( 'does not overwrite legacy IDs and allows leaving only a clean confirmed save (dirty=%s)', async ( dirty ) => {
		editor.apiManager = { saveLayers: jest.fn().mockResolvedValue( {
			revisionId: 13, dirty, editorStateValid: true
		} ) };
		editor.validationManager = { validateLayers: () => ( { isValid: true } ) };
		editor.uiManager.showSpinner = jest.fn();
		editor.stateManager.set( 'currentLayerSetId', 55 );
		const saved = await window.Layers.Core.Editor.prototype.saveCurrentPage.call( editor );
		expect( saved ).toBe( !dirty );
		expect( editor.stateManager.get( 'currentLayerSetId' ) ).toBe( 55 );
	} );

	it( 'does not clear editor data or auto-create a legacy set on failed page-owned initialization', async () => {
		editor.config.initialSetName = 'legacy';
		editor.config.autoCreate = true;
		editor.debugLog = jest.fn();
		editor.autoCreateLayerSet = jest.fn();
		editor.stateManager.set( 'layers', [ { id: 'retain' } ] );
		editor.apiManager = manager;
		api.get.mockRejectedValue( { code: 'layers-revision-unavailable' } );
		window.Layers.Core.Editor.prototype.loadInitialLayers.call( editor );
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
		expect( editor.stateManager.get( 'layers' ) ).toEqual( [ { id: 'retain' } ] );
		expect( editor.autoCreateLayerSet ).not.toHaveBeenCalled();
		expect( api.get ).toHaveBeenCalledTimes( 1 );
	} );
} );
