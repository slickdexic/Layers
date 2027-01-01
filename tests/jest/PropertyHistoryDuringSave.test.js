'use strict';
const { context, History, State } = require( './fixtures/workingCopyImportContext.js' );
const ValidationManager = require( '../../resources/ext.layers.editor/ValidationManager.js' );
const PropertiesForm = require( '../../resources/ext.layers.editor/ui/PropertiesForm.js' );
require( '../../resources/ext.layers.editor/ui/PropertyBuilders.js' );
require( '../../resources/ext.layers.editor/LayersEditor.js' );
const Editor = window.Layers.Core.Editor;

describe( 'native property history while Save is pending', () => {
	let c;
	beforeEach( async () => {
		jest.useFakeTimers(); c = await context( 'slide', true );
		c.editor.validationManager = new ValidationManager( c.editor );
		c.editor.markDirty = Editor.prototype.markDirty;
		c.editor.updateLayer = Editor.prototype.updateLayer;
		c.editor.settlePendingLayerHistory = Editor.prototype.settlePendingLayerHistory;
		c.editor.saveState = description => c.history.saveState( description );
		c.editor.apiManager = { pageOwnedBridge: c.bridge };
	} );
	afterEach( () => { c.bridge.dispose(); jest.clearAllTimers(); jest.useRealTimers(); } );

	test.each( [ 0, 150, 400 ] )( 'committing a real numeric control cannot recreate an undone property (%sms input age)', delay => {
		const added = { id: 'rectangle', type: 'rectangle', x: 10, y: 20, width: 100, height: 50 };
		c.store.set( 'layers', [ ...c.store.state.layers, added ] );
		c.history.saveState( 'Add layer' );
		const initial = c.history.history.length;
		const panel = document.body.appendChild( document.createElement( 'div' ) );
		c.editor.layerPanel.propertiesPanel = panel;
		try {
			const form = PropertiesForm.create( added, c.editor, jest.fn() );
			panel.appendChild( form );
			const width = form.querySelector( '[data-prop="width"]' );
			width.value = '400';
			width.dispatchEvent( new Event( 'input' ) );
			jest.advanceTimersByTime( delay );
			width.dispatchEvent( new Event( 'change' ) );
			width.dispatchEvent( new Event( 'blur' ) );
			expect( c.store.state.layers[ 1 ].width ).toBe( 400 );
			expect( c.history.undo() ).toBe( true );
			expect( c.store.state.layers[ 1 ] ).toMatchObject( added );
			expect( c.editor._updateLayerSaveTimer ).toBeNull();
			jest.advanceTimersByTime( 550 );
			expect( c.store.state.layers[ 1 ] ).toMatchObject( added );
			expect( c.history.history ).toHaveLength( initial + 1 );
			expect( c.history.redo() ).toBe( true );
			expect( c.store.state.layers[ 1 ] ).toMatchObject( { ...added, width: 400 } );
		} finally { panel.remove(); }
	} );

	test.each( [ 0, 400 ] )( 'undoes only a coalesced property edit before or after its checkpoint (%sms)', delay => {
		const initial = c.history.history.length;
		const added = { id: 'rectangle', type: 'rectangle', x: 10, y: 20, width: 100, height: 50 };
		c.store.set( 'layers', [ ...c.store.state.layers, added ] );
		c.history.saveState( 'Add layer' );
		c.editor.updateLayer( added.id, { width: 200 } );
		c.editor.updateLayer( added.id, { width: 400 } );
		jest.advanceTimersByTime( delay );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 1 ] ).toMatchObject( added );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
		expect( c.history.history.slice( -2 ).map( entry => entry.description ) ).toEqual( [ 'Add layer', 'Update layer' ] );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 2 );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 1 ] ).toMatchObject( { ...added, width: 400 } );
		expect( c.history.undo() ).toBe( true );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers.map( layer => layer.id ) ).toEqual( [ 'old' ] );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 1 ] ).toMatchObject( added );
	} );

	test( 'settles a new edit before Redo without replacing it with a stale history branch', () => {
		c.editor.updateLayer( 'old', { text: 'Initial property change' } );
		expect( c.history.undo() ).toBe( true );
		c.editor.updateLayer( 'old', { text: 'New property branch' } );
		expect( c.history.redo() ).toBe( false );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'New property branch' );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
		expect( c.history.undo() ).toBe( true );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'New property branch' );
	} );

	test.each( [ 0, 400 ] )( 'coalesced values returning to the current checkpoint retain Redo (%sms)', delay => {
		c.editor.updateLayer( 'old', { text: 'Saved redo branch' } );
		expect( c.history.undo() ).toBe( true );
		const count = c.history.history.length;
		const originalText = c.store.state.layers[ 0 ].text;
		c.editor.updateLayer( 'old', { text: 'Temporary value' } );
		c.editor.updateLayer( 'old', { text: originalText } );
		jest.advanceTimersByTime( delay );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Saved redo branch' );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( count );
	} );

	test( 'draft-busy or polygon-exclusive history leaves the exact pending checkpoint intact', () => {
		c.editor.updateLayer( 'old', { text: 'Pending value' } );
		const timer = c.editor._updateLayerSaveTimer;
		c.editor.apiManager.pageOwnedDrafts = { saving: true };
		expect( c.history.undo() ).toBe( false );
		expect( c.history.redo() ).toBe( false );
		expect( c.editor._updateLayerSaveTimer ).toBe( timer );
		c.editor.apiManager.pageOwnedDrafts.saving = false;
		c.editor.canvasManager.freeformTool = { layer: {}, undoEdit: jest.fn( () => true ), redoEdit: jest.fn( () => true ) };
		expect( c.history.undo() ).toBe( true );
		expect( c.history.redo() ).toBe( true );
		expect( c.editor._updateLayerSaveTimer ).toBe( timer );
		delete c.editor.canvasManager.freeformTool;
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'old' );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
	} );

	test( 'a temporarily blocked working-copy history refuses immediate Undo without consuming the timer', () => {
		c.editor.updateLayer( 'old', { text: 'Pending value' } );
		const timer = c.editor._updateLayerSaveTimer;
		c.bridge.saving = true;
		expect( c.history.undo() ).toBe( false );
		expect( c.editor._updateLayerSaveTimer ).toBe( timer );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Pending value' );
		c.bridge.saving = false;
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'old' );
	} );

	test.each( [ 0, 400 ] )( 'records one named rename and preserves immediate or delayed Undo/Redo (%sms)', delay => {
		const initial = c.history.history.length, originalName = c.store.state.layers[ 0 ].name;
		c.editor.updateLayer( 'old', { name: 'Renamed layer' }, { discrete: true, historyDescription: 'Rename Layer' } );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.history.at( -1 ).description ).toBe( 'Rename Layer' );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
		jest.advanceTimersByTime( delay );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( originalName );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( 'Renamed layer' );
	} );

	test( 'settles an earlier valid property edit before the named rename', () => {
		const initial = c.history.history.length, originalName = c.store.state.layers[ 0 ].name,
			originalText = c.store.state.layers[ 0 ].text;
		c.editor.updateLayer( 'old', { text: 'Earlier property edit' } );
		expect( c.history.history ).toHaveLength( initial );
		c.editor.updateLayer( 'old', { name: 'Renamed layer' }, { discrete: true, historyDescription: 'Rename Layer' } );
		expect( c.history.history ).toHaveLength( initial + 2 );
		expect( c.history.history.slice( -2 ).map( change => change.description ) ).toEqual( [ 'Update layer', 'Rename Layer' ] );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( originalName );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Earlier property edit' );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( originalText );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 2 );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Earlier property edit' );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( 'Renamed layer' );
	} );

	test( 'retains the default history label for an ordinary discrete property edit', () => {
		const initial = c.history.history.length;
		c.editor.updateLayer( 'old', { text: 'Discrete update' }, { discrete: true } );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.history.at( -1 ).description ).toBe( 'Update layer' );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 1 );
	} );

	test.each( [ 0, 400 ] )( 'records the retained rename immediately after pending Save settles (%sms)', async delay => {
		c.editor.updateLayer( 'old', { text: 'Before publication' } );
		jest.advanceTimersByTime( 300 );
		const initial = c.history.history.length, originalName = c.store.state.layers[ 0 ].name;
		let confirm; c.publisher.publish.mockImplementation( () => new Promise( resolve => { confirm = resolve; } ) );
		const saving = c.bridge.save().finally( () => { c.editor._savePromise = null; } ); c.editor._savePromise = saving;
		c.editor.updateLayer( 'old', { name: 'Name edited during Save' }, { discrete: true, historyDescription: 'Rename Layer' } );
		expect( c.store.state.layers[ 0 ].name ).toBe( 'Name edited during Save' );
		const timer = c.editor._updateLayerSaveTimer;
		expect( c.history.undo() ).toBe( false );
		expect( c.history.redo() ).toBe( false );
		expect( c.editor._updateLayerSaveTimer ).toBe( timer );
		jest.advanceTimersByTime( delay );
		expect( c.history.history ).toHaveLength( initial );
		confirm( { revisionId: 13 } ); expect( ( await saving ).dirty ).toBe( true );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.history.at( -1 ).description ).toBe( 'Rename Layer' );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( originalName );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].name ).toBe( 'Name edited during Save' );
	} );

	test( 'retains the edited name without recording history against an uncertain publication', async () => {
		let refuse; c.publisher.publish.mockImplementation( () => new Promise( ( resolve, reject ) => { refuse = reject; } ) );
		const saving = c.bridge.save().catch( () => false ).finally( () => { c.editor._savePromise = null; } );
		c.editor._savePromise = saving;
		const initial = c.history.history.length;
		c.editor.updateLayer( 'old', { name: 'Keep this name' }, { discrete: true, historyDescription: 'Rename Layer' } );
		refuse( Object.assign( new Error( 'unknown' ), { code: 'layers-publication-outcome-unknown' } ) );
		await saving;
		jest.advanceTimersByTime( 400 );
		expect( c.store.state.layers[ 0 ].name ).toBe( 'Keep this name' );
		expect( c.session.getStatus().phase ).toBe( 'uncertain' );
		expect( c.history.history ).toHaveLength( initial );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
	} );

	test( 'coalesces later property edits, keeps them dirty and makes them undoable after confirmation', async () => {
		c.editor.updateLayer( 'old', { gradient: { type: 'radial', radius: 0.5, colors: [ { offset: 0, color: '#f00' }, { offset: 1, color: '#00f' } ] } } );
		jest.advanceTimersByTime( 300 ); const initialSteps = c.history.history.length;
		let confirm; c.publisher.publish.mockImplementation( () => new Promise( resolve => { confirm = resolve; } ) );
		const saving = c.bridge.save().finally( () => { c.editor._savePromise = null; } ); c.editor._savePromise = saving;
		c.editor.updateLayer( 'old', { gradient: { ...c.store.state.layers[ 0 ].gradient, radius: 0 } } );
		expect( () => jest.advanceTimersByTime( 300 ) ).not.toThrow();
		c.editor.updateLayer( 'old', { gradient: { ...c.store.state.layers[ 0 ].gradient, centerX: 0.125 } } );
		expect( () => jest.advanceTimersByTime( 300 ) ).not.toThrow();
		expect( c.history.history ).toHaveLength( initialSteps );
		confirm( { revisionId: 13 } ); expect( ( await saving ).dirty ).toBe( true );
		for ( let turn = 0; turn < 5; turn++ ) await Promise.resolve();
		expect( c.history.history ).toHaveLength( initialSteps + 1 );
		expect( c.history.undo() ).toBe( true ); expect( c.store.state.layers[ 0 ].gradient.radius ).toBe( 0.5 );
		expect( c.history.redo() ).toBe( true ); expect( c.store.state.layers[ 0 ].gradient ).toMatchObject( { radius: 0, centerX: 0.125 } );
	} );

	test( 'an ordinary checkpoint awaiting Save remains pending until an immediately admitted Undo', async () => {
		const initial = c.history.history.length;
		let confirm;
		c.publisher.publish.mockImplementation( () => new Promise( resolve => { confirm = resolve; } ) );
		const saving = c.bridge.save().finally( () => { c.editor._savePromise = null; } );
		c.editor._savePromise = saving;
		c.editor.updateLayer( 'old', { text: 'Retained property' } );
		const timer = c.editor._updateLayerSaveTimer;
		expect( c.history.undo() ).toBe( false );
		expect( c.history.redo() ).toBe( false );
		expect( c.editor._updateLayerSaveTimer ).toBe( timer );
		confirm( { revisionId: 13 } );
		expect( ( await saving ).dirty ).toBe( true );
		expect( c.history.undo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'old' );
		expect( c.editor._updateLayerSaveTimer ).toBe( null );
		jest.advanceTimersByTime( 400 );
		expect( c.history.history ).toHaveLength( initial + 1 );
		expect( c.history.redo() ).toBe( true );
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Retained property' );
	} );

	test( 'an uncertain Save preserves later live edits without recording against an unconfirmed base', async () => {
		let refuse; c.publisher.publish.mockImplementation( () => new Promise( ( resolve, reject ) => { refuse = reject; } ) );
		const saving = c.bridge.save().catch( () => false ).finally( () => { c.editor._savePromise = null; } );
		c.editor._savePromise = saving; const before = c.history.history.length;
		c.editor.updateLayer( 'old', { text: 'Keep these later edits' } );
		expect( () => jest.advanceTimersByTime( 300 ) ).not.toThrow();
		refuse( Object.assign( new Error( 'unknown' ), { code: 'layers-publication-outcome-unknown' } ) );
		await saving; for ( let turn = 0; turn < 5; turn++ ) await Promise.resolve();
		expect( c.store.state.layers[ 0 ].text ).toBe( 'Keep these later edits' );
		expect( c.session.getStatus().phase ).toBe( 'uncertain' );
		expect( c.history.history ).toHaveLength( before ); expect( c.editor._updateLayerSaveTimer ).toBe( null );
	} );
} );

describe( 'legacy layer property checkpoint', () => {
	test.each( [ 0, 400 ] )( 'preserves the previously added rectangle and exact Redo (%sms)', delay => {
		jest.useFakeTimers();
		const editor = Object.create( Editor.prototype );
		editor.stateManager = new State( editor );
		editor.historyManager = new History( { editor } );
		editor.validationManager = new ValidationManager( editor );
		editor.markDirty = jest.fn();
		const added = { id: 'rectangle', type: 'rectangle', x: 10, y: 20, width: 100, height: 50 };
		try {
			editor.saveState( 'Initial state' );
			editor.stateManager.set( 'layers', [ added ] );
			editor.saveState( 'Add layer' );
			editor.updateLayer( added.id, { width: 400 } );
			jest.advanceTimersByTime( delay );
			expect( editor.historyManager.undo() ).toBe( true );
			expect( editor.stateManager.get( 'layers' ) ).toEqual( [ added ] );
			jest.advanceTimersByTime( 400 );
			expect( editor.historyManager.history ).toHaveLength( 3 );
			expect( editor.historyManager.redo() ).toBe( true );
			expect( editor.stateManager.get( 'layers' ) ).toEqual( [ { ...added, width: 400 } ] );
			expect( editor._updateLayerSaveTimer ).toBe( null );
		} finally {
			jest.clearAllTimers();
			jest.useRealTimers();
		}
	} );
} );
