/** Legacy draft recovery must be reversible without publishing or losing its backup. */
'use strict';
const HistoryManager = require( '../../resources/ext.layers.editor/HistoryManager.js' );
require( '../../resources/ext.layers.editor/DraftManager.js' );

describe( 'legacy draft recovery history', () => {
	let editor, draft, history, state, originalStorage;
	beforeEach( () => {
		originalStorage = global.localStorage;
		const stored = new Map();
		global.localStorage = { getItem: key => stored.get( key ) ?? null,
			setItem: ( key, value ) => stored.set( key, value ), removeItem: key => stored.delete( key ),
			get length() { return stored.size; }, key: index => Array.from( stored.keys() )[ index ] ?? null };
		const log = Object.assign( jest.fn(), { error: jest.fn(), warn: jest.fn() } );
		global.mw = { config: { get: () => false }, log, notify: jest.fn(), message: () => ( {
			exists: () => true, text: () => 'Recovered'
		} ) };
		state = { layers: [ { id: 'before', type: 'rectangle' } ], backgroundVisible: true,
			backgroundOpacity: 1, currentSetName: 'default' };
		editor = { filename: 'Example.png', page: 1, config: { sourceWitness: 'a'.repeat( 64 ), sourceSha1: 'b'.repeat( 31 ) },
			stateManager: { get: key => state[ key ], getLayers: () => state.layers, set: ( key, value ) => { state[ key ] = value; },
				update: values => Object.assign( state, values ), subscribe: () => () => {} },
			canvasManager: { renderLayers: jest.fn() }, layerPanel: { updateLayers: jest.fn() },
			markDirty: jest.fn(), isDirty: () => true };
		history = editor.historyManager = new HistoryManager( { editor } );
		history.saveState( 'initial' );
		draft = new window.Layers.Editor.DraftManager( editor );
	} );
	afterEach( () => { draft.destroy(); history.destroy(); global.localStorage = originalStorage; } );

	function backup( content ) {
		const backupEditor = { ...editor, stateManager: { get: key => ( { currentSetName: 'default',
			backgroundVisible: true, backgroundOpacity: 1, ...content } )[ key ] } };
		const writer = new window.Layers.Editor.DraftManager( backupEditor );
		expect( writer.saveDraft() ).toBe( true );
		const record = writer.captureOwnedDraft();
		writer.destroy();
		return record;
	}

	test.each( [ { layers: [] }, { layers: [ { id: 'image', type: 'image', src: 'data:image/png;base64,QUJD' } ] } ] )(
		'restores and undoes a recovered draft with layers %j', async ( { layers } ) => {
			const record = backup( { layers, backgroundVisible: false, backgroundOpacity: 0.4 } );
			draft.showRecoveryDialog = jest.fn().mockResolvedValue( true );
			expect( await draft.checkAndRecoverDraft() ).toBe( true );
			expect( localStorage.getItem( record.key ) ).toBe( record.raw );
			expect( state.layers ).toEqual( layers );
			expect( history.undo() ).toBe( true );
			expect( state.layers ).toEqual( [ { id: 'before', type: 'rectangle' } ] );
			expect( [ state.backgroundVisible, state.backgroundOpacity ] ).toEqual( [ true, 1 ] );
			expect( history.redo() ).toBe( true );
			expect( state.layers ).toEqual( layers );
			expect( [ state.backgroundVisible, state.backgroundOpacity ] ).toEqual( [ false, 0.4 ] );
			state.layers = [ ...layers, { id: 'later', type: 'circle' } ];
			history.saveState( 'Later edit' );
			expect( history.undo() ).toBe( true );
			expect( state.layers ).toEqual( layers );
			expect( [ state.backgroundVisible, state.backgroundOpacity ] ).toEqual( [ false, 0.4 ] );
		}
	);

	test( 'dismissal leaves the backup and history untouched', async () => {
		const record = backup( { layers: [] } );
		draft.showRecoveryDialog = jest.fn().mockResolvedValue( null );
		expect( await draft.checkAndRecoverDraft() ).toBe( false );
		expect( localStorage.getItem( record.key ) ).toBe( record.raw );
		expect( history.history ).toHaveLength( 1 );
		expect( history.canUndo() ).toBe( false );
	} );

	test( 'preserves a pre-recovery edit that was not in the last history entry', async () => {
		state.layers = [ { id: 'newer', type: 'circle' } ];
		state.backgroundVisible = false;
		backup( { layers: [], backgroundVisible: true, backgroundOpacity: 0.2 } );
		draft.showRecoveryDialog = jest.fn().mockResolvedValue( true );
		expect( await draft.checkAndRecoverDraft() ).toBe( true );
		expect( history.undo() ).toBe( true );
		expect( state.layers ).toEqual( [ { id: 'newer', type: 'circle' } ] );
		expect( state.backgroundVisible ).toBe( false );
		expect( history.redo() ).toBe( true );
		expect( state.layers ).toEqual( [] );
		expect( state.backgroundOpacity ).toBe( 0.2 );
	} );

	test.each( [ 'canvas', 'panel' ] )( 'commits recovery with Undo before a failing %s refresh', async view => {
		const recovered = [ { id: 'recovered', type: 'circle' } ];
		const record = backup( { layers: recovered, backgroundVisible: false, backgroundOpacity: 0.4 } );
		const refresh = view === 'canvas' ? editor.canvasManager.renderLayers : editor.layerPanel.updateLayers;
		let duringRefresh;
		refresh.mockImplementationOnce( () => {
			duringRefresh = { canUndo: history.canUndo(), description: history.history[ history.historyIndex ]?.description };
			throw new Error( 'View refresh failed' );
		} );
		draft.showRecoveryDialog = jest.fn().mockResolvedValue( true );
		expect( await draft.checkAndRecoverDraft() ).toBe( true );
		expect( duringRefresh ).toEqual( { canUndo: true, description: 'Recover draft' } );
		expect( state.layers ).toEqual( recovered );
		expect( editor.canvasManager.renderLayers ).toHaveBeenCalledWith( recovered );
		expect( editor.layerPanel.updateLayers ).toHaveBeenCalledWith( recovered );
		expect( draft.captureOwnedDraft() ).toEqual( record );
		expect( localStorage.getItem( record.key ) ).toBe( record.raw );
		expect( history.undo() ).toBe( true );
		expect( state.layers ).toEqual( [ { id: 'before', type: 'rectangle' } ] );
		expect( [ state.backgroundVisible, state.backgroundOpacity ] ).toEqual( [ true, 1 ] );
		expect( history.redo() ).toBe( true );
		expect( state.layers ).toEqual( recovered );
		expect( [ state.backgroundVisible, state.backgroundOpacity ] ).toEqual( [ false, 0.4 ] );
	} );

	test( 'restores prior layers and timeline if the history commit fails after branching', async () => {
		state.layers = [ { id: 'later', type: 'circle' } ];
		history.saveState( 'Later edit' );
		expect( history.undo() ).toBe( true );
		const previous = { ...state };
		const entries = JSON.parse( JSON.stringify( history.history ) );
		const index = history.historyIndex;
		const lastSave = history.lastSaveHistoryIndex;
		const record = backup( { layers: [], backgroundVisible: false, backgroundOpacity: 0.4 } );
		const commit = history.recordLegacyDraftRecovery.bind( history );
		jest.spyOn( history, 'recordLegacyDraftRecovery' ).mockImplementationOnce( before => {
			commit( before );
			throw new Error( 'History commit failed' );
		} );
		draft.showRecoveryDialog = jest.fn().mockResolvedValue( true );
		expect( await draft.checkAndRecoverDraft() ).toBe( false );
		expect( state ).toEqual( previous );
		expect( history.history ).toEqual( entries );
		expect( history.historyIndex ).toBe( index );
		expect( history.lastSaveHistoryIndex ).toBe( lastSave );
		expect( history.canRedo() ).toBe( true );
		expect( draft.captureOwnedDraft() ).toBeNull();
		expect( localStorage.getItem( record.key ) ).toBe( record.raw );
	} );

	test( 'restores state if the state update fails after changing live layers', async () => {
		const previous = { ...state };
		const record = backup( { layers: [], backgroundVisible: false, backgroundOpacity: 0.4 } );
		const update = editor.stateManager.update;
		editor.stateManager.update = jest.fn( update ).mockImplementationOnce( values => {
			update( values );
			throw new Error( 'State commit failed' );
		} );
		draft.showRecoveryDialog = jest.fn().mockResolvedValue( true );
		expect( await draft.checkAndRecoverDraft() ).toBe( false );
		expect( state ).toEqual( previous );
		expect( history.history ).toHaveLength( 1 );
		expect( history.canUndo() ).toBe( false );
		expect( draft.captureOwnedDraft() ).toBeNull();
		expect( localStorage.getItem( record.key ) ).toBe( record.raw );
	} );
} );
