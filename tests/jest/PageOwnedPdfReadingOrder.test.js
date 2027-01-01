'use strict';

const { fixture } = require( './PageOwnedPdfEditorIntegration.test.js' );
const { setup, copy } = require( './fixtures/pdfCreationHost.js' );
const DialogManager = require( '../../resources/ext.layers.editor/editor/DialogManager.js' );
const Controller = require( '../../resources/ext.layers.editor/PageOwnedDraftController.js' );
const Store = require( '../../resources/ext.layers.editor/PageOwnedDraftStore.js' );
const Adapter = require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/SelectionJson.js' );
const actions = require( '../../resources/ext.layers.editor/ui/EditorActionDialogs.js' );

const textLayers = page => [ { id: 'first-' + page, type: 'text', text: 'First', x: 20, y: 10 },
	{ id: 'second-' + page, type: 'textbox', text: 'Second', x: 80, y: 30 } ];
const order = page => [ 'second-' + page, 'first-' + page ];
function members( snapshot ) {
	return snapshot.surfaces.filter( surface => surface.kind === 'pdf' && surface.source.fileTitle !== 'File:Other.pdf' );
}
function seed( surfaces ) {
	const anchor = surfaces.find( surface => surface.id === 'anchor' );
	anchor.layers = textLayers( 2 );
}
function addPage( work, page ) {
	work.editor.stateManager.set( 'layers', textLayers( page ) );
	work.editor.historyManager.saveState( 'Add text' );
}

describe( 'native PDF reading order', () => {
	beforeEach( () => { mw.msg = key => key; } );
	it( 'applies the real accessible dialog and records only the logical sequence, restores order on deletion and publishes exact fields', async () => {
		const work = await fixture( true, 12, seed ), editor = work.editor, history = editor.historyManager;
		const opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		editor.dialogManager = new DialogManager( { editor } );
		editor.apiManager.pageOwnedDrafts = { ready: true };
		try {
			const initial = copy( work.session.getPdfWorkingState() );
			expect( actions.readingAvailable( editor ) ).toBe( true );
			actions.readingOrder( editor, opener );
			const dialog = document.querySelector( '.layers-action-dialog' );
			expect( dialog ).not.toBeNull();
			expect( document.activeElement ).toBe( dialog.querySelector( 'select' ) );
			Array.from( dialog.querySelectorAll( 'button' ) ).find( button => button.textContent === mw.msg( 'layers-reading-later' ) ).click();
			dialog.querySelector( '.layers-btn-primary' ).click();
			expect( document.activeElement ).toBe( opener );
			expect( work.session.getPdfWorkingState() ).toEqual( { ...initial, readingOrder: order( 2 ) } );
			expect( history.history ).toHaveLength( 2 );
			expect( history.undo() ).toBe( true );
			expect( work.session.getPdfWorkingState() ).toEqual( initial );
			expect( history.redo() ).toBe( true );
			expect( work.session.getPdfWorkingState().readingOrder ).toEqual( order( 2 ) );
			editor.stateManager.set( 'layers', [ initial.layers[ 0 ] ] );
			history.saveState( 'Delete second' );
			expect( work.session.getPdfWorkingState().readingOrder ).toEqual( [ 'first-2' ] );
			expect( history.undo() ).toBe( true );
			expect( work.session.getPdfWorkingState() ).toEqual( { ...initial, readingOrder: order( 2 ) } );
			const result = await work.bridge.save( 'Reading order only' );
			expect( result.dirty ).toBe( false );
			expect( members( JSON.parse( work.api.postWithToken.mock.calls[ 0 ][ 1 ].data ) )[ 0 ].readingOrder ).toEqual( order( 2 ) );
			expect( history.lastSaveHistoryIndex ).toBe( 1 );
			history.recordReadingOrder( null );
			expect( Object.hasOwn( work.session.getPdfWorkingState(), 'readingOrder' ) ).toBe( false );
			expect( history.undo() ).toBe( true );
			expect( work.session.getStatus().dirty ).toBe( false );
		} finally { opener.remove(); editor.dialogManager.destroy(); work.close(); }
	} );

	it( 'retains distinct logical orders and the Redo branch of an offscreen page through durable backup and recovery', async () => {
		const storage = new Map(), backend = {
			getItem: key => storage.get( key ) ?? null, setItem: ( key, value ) => storage.set( key, value ),
			removeItem: key => storage.delete( key ), key: index => Array.from( storage.keys() )[ index ] ?? null,
			get length() { return storage.size; }
		};
		const drafts = ( work, writer ) => new Controller( work.bridge, new Store( backend, writer.repeat( 32 ) ),
			new Adapter(), { wiki: 'wiki', user: '7' } );
		const previous = await fixture( true, 12, seed );
		try {
			previous.editor.historyManager.recordReadingOrder( order( 2 ) );
			expect( await previous.bridge.pdfCoordinator.turn( 1 ) ).toBe( true );
			addPage( previous, 1 );
			previous.editor.historyManager.recordReadingOrder( order( 1 ) );
			previous.editor.historyManager.recordReadingOrder( null );
			expect( previous.editor.historyManager.undo() ).toBe( true );
			drafts( previous, 'a' ).persist();
		} finally { previous.close(); }
		const restored = await fixture( true, 12, seed );
		try {
			const controller = drafts( restored, 'b' );
			controller.selectRecovery( controller.listCandidates()[ 0 ] );
			await restored.bridge.restoreDraft( controller.inspectRecovery() );
			expect( restored.session.getPdfWorkingState().readingOrder ).toEqual( order( 2 ) );
			expect( await restored.bridge.pdfCoordinator.turn( 1 ) ).toBe( true );
			expect( restored.session.getPdfWorkingState().readingOrder ).toEqual( order( 1 ) );
			expect( restored.editor.historyManager.redo() ).toBe( true );
			expect( Object.hasOwn( restored.session.getPdfWorkingState(), 'readingOrder' ) ).toBe( false );
			expect( restored.editor.historyManager.undo() ).toBe( true );
			expect( restored.session.getPdfWorkingState().readingOrder ).toEqual( order( 1 ) );
			expect( restored.api.postWithToken ).not.toHaveBeenCalled();
		} finally { restored.close(); }
	} );

	it( 'preflights publication of a history step and restores a complete state before presentation', async () => {
		const work = await fixture( true, 12, seed ), { editor } = work, history = editor.historyManager;
		try {
			const initial = work.session.getPdfWorkingState(), timeline = history.captureTimeline();
			Object.defineProperty( history, 'history', { writable: false } );
			try { expect( () => history.recordReadingOrder( order( 2 ) ) ).toThrow(); }
			finally { Object.defineProperty( history, 'history', { writable: true } ); }
			expect( work.session.getPdfWorkingState() ).toEqual( initial );
			expect( history.captureTimeline() ).toEqual( timeline );
			expect( history.recordReadingOrder( order( 2 ) ) ).toBe( true );
			const manual = work.session.getPdfWorkingState(), recorded = history.captureTimeline();
			editor.stateManager.isLocked = true;
			try { expect( history.undo() ).toBe( false ); } finally { editor.stateManager.isLocked = false; }
			expect( work.session.getPdfWorkingState() ).toEqual( manual );
			expect( history.captureTimeline() ).toEqual( recorded );
			const render = jest.spyOn( editor.canvasManager, 'renderLayers' ).mockImplementationOnce( () => { throw new Error( 'Canvas' ); } );
			try { expect( history.undo() ).toBe( true ); } finally { render.mockRestore(); }
			expect( work.session.getPdfWorkingState() ).toEqual( initial );
			expect( editor.stateManager.get( 'layers' ) ).toEqual( initial.layers );
			expect( history.historyIndex ).toBe( 0 );
			delete history.history[ 0 ].pdfWorkingState;
			expect( history.hasPdfSurfaceHistory() ).toBe( false );
			expect( () => history.recordReadingOrder( order( 2 ) ) ).toThrow();
			expect( work.session.getPdfWorkingState() ).toEqual( initial );
		} finally { work.close(); }
	} );

	it( 'keeps invalid finite PDF background work for correction without relaxing general patch or publication admission', async () => {
		const work = await fixture( true, 12, seed ), { editor } = work, history = editor.historyManager;
		try {
			const patch = { values: { backgroundOpacity: -0.25 }, clear: [] };
			expect( () => editor.stateManager.prepareWorkingCopyPatch( patch ) ).toThrow();
			expect( () => editor.stateManager.preparePdfHistoryPatch( { values: { baseWidth: 10 }, clear: [] } ) ).toThrow();
			expect( () => editor.stateManager.preparePdfHistoryPatch( { values: { backgroundOpacity: Infinity }, clear: [] } ) ).toThrow();
			editor.stateManager.set( 'backgroundOpacity', -0.25 );
			history.saveState( 'Finite local background edit' );
			expect( history.undo() ).toBe( true );
			expect( history.redo() ).toBe( true );
			expect( editor.stateManager.get( 'backgroundOpacity' ) ).toBe( -0.25 );
			const invalid = work.session.getPdfWorkingState();
			work.api.postWithToken.mockResolvedValueOnce( { error: { code: 'layers-invalid-snapshot' } } );
			await expect( work.bridge.save( 'Invalid finite background' ) ).rejects.toMatchObject( { code: 'layers-invalid-snapshot' } );
			expect( work.session.getPdfWorkingState() ).toEqual( invalid );
			expect( work.session.getStatus().dirty ).toBe( true );
		} finally { work.close(); }
	} );

	it( 'keeps explicit and automatic order on a new PDF through working-copy recovery and first Save', async () => {
		const first = setup(); let saved;
		try {
			expect( await first.host.load() ).toBe( true );
			addPage( first, 2 );
			first.editor.historyManager.recordReadingOrder( order( 2 ) );
			expect( await first.host.turn( 1 ) ).toBe( true );
			addPage( first, 1 );
			first.editor.historyManager.recordReadingOrder( order( 1 ) );
			first.editor.historyManager.recordReadingOrder( null );
			expect( first.editor.historyManager.undo() ).toBe( true );
			saved = first.host.captureDraftEnvelope();
		} finally { first.close(); }
		const restored = setup();
		try {
			expect( await restored.host.load() ).toBe( true );
			const recovery = restored.host.prepareDraftRecovery( saved );
			await restored.host.commitDraftRecovery( recovery.handle );
			expect( restored.host.readingSurface().readingOrder ).toEqual( order( 1 ) );
			expect( restored.editor.historyManager.redo() ).toBe( true );
			expect( Object.hasOwn( restored.host.readingSurface(), 'readingOrder' ) ).toBe( false );
			expect( restored.editor.historyManager.undo() ).toBe( true );
			restored.publisher.publish.mockResolvedValue( { revisionId: 13 } );
			const result = await restored.host.save( 'Logical order', () => {} );
			expect( members( result.snapshot ).map( member => member.readingOrder ) ).toEqual( [ order( 1 ), order( 2 ) ] );
			expect( restored.editor.historyManager.lastSaveHistoryIndex ).toBe( 2 );
		} finally { restored.close(); }
	} );
} );
