'use strict';
window.Layers = window.Layers || {};
window.Layers.Editor = window.Layers.Editor || {};
const Flow = require( '../../resources/ext.layers.editor/PageOwnedConflictFlow.js' );
const Review = require( '../../resources/ext.layers.editor/PageOwnedEarlierDraftReview.js' );

let manager, flow, session, save, check, choose, live;
const ready = { phase: 'ready', revisionId: 16, dirty: true, draftPersisted: true, editorStateValid: true };
const refused = async () => {
	session._phase = 'conflict';
	throw Object.assign( new Error(), { code: 'layers-edit-conflict' } );
};
beforeEach( () => {
	session = { _phase: 'ready' };
	live = { layers: [ { x: 1 } ] };
	save = jest.fn();
	check = jest.fn().mockResolvedValue( ready );
	choose = jest.fn();
	mw.notify = jest.fn();
	mw.msg = key => key;
	window.Layers.Editor.PageOwnedConflictDialog = jest.fn( () => ( { choose, dispose: jest.fn() } ) );
	manager = {
		disableSaveButton: jest.fn(), enableSaveButton: jest.fn(), hideSpinner: jest.fn(),
		pageOwnedBridge: { session, getLiveState: () => live, getName: () => 'Manual' },
		pageOwnedDrafts: { save }, checkPageOwnedRevision: check,
		pageOwnedRevisionControl: { status: document.createElement( 'span' ), button: {}, _scheduleLayout: jest.fn() }
	};
	flow = new Flow( manager );
} );

test.each( [ 'ready', 'refused', 'conflict' ] )( 'releases pending history at the %s handoff', async result => {
	const dialog = {};
	const finish = dialog.finishHistory = jest.fn( () => { dialog.finishHistory = null; } );
	manager.pageOwnedRecoveryActions = { dialog, setPdfBusy: jest.fn() };
	let complete;
	check.mockImplementationOnce( () => new Promise( ( resolve, reject ) => {
		complete = () => result === 'ready' ? resolve( ready ) :
			reject( result === 'conflict' ? { plan: { items: [] } } : new Error() );
	} ) );
	choose.mockResolvedValueOnce( null );
	const pending = flow.check( 'recover' );
	expect( flow.busy ).toBe( true );
	expect( finish ).not.toHaveBeenCalled();
	complete();
	await pending;
	expect( finish ).toHaveBeenCalledTimes( 1 );
	expect( flow.busy ).toBe( false );
	expect( flow.blocked ).toBe( result !== 'ready' );
	if ( result === 'conflict' ) {
		expect( finish.mock.invocationCallOrder[ 0 ] ).toBeLessThan( choose.mock.invocationCallOrder[ 0 ] );
	}
	expect( save ).not.toHaveBeenCalled();
} );

test( 'automatic PDF verification holds navigation only through the read and retry', async () => {
	const Actions = require( '../../resources/ext.layers.editor/PageOwnedDraftRecoveryActions.js' );
	manager.editor = { refreshPageControls: jest.fn() };
	manager.pageOwnedBridge.pdfCoordinator = {};
	const actions = manager.pageOwnedRecoveryActions = new Actions( manager );
	actions.setPdfBusy( true );
	let fail;
	check.mockImplementationOnce( () => new Promise( ( resolve, reject ) => { fail = reject; } ) );
	const pending = flow.check( 'recover' );
	expect( actions.pdfBusy ).toBe( true );
	expect( manager.editor.refreshPageControls ).toHaveBeenCalledTimes( 1 );
	fail( new Error( 'read failed' ) );
	await pending;
	expect( actions.pdfBusy ).toBe( false );
	expect( flow.blocked ).toBe( true );
	const retry = flow.check();
	expect( actions.pdfBusy ).toBe( true );
	await retry;
	expect( actions.pdfBusy ).toBe( false );
	expect( flow.blocked ).toBe( false );
	await flow.check();
	expect( manager.editor.refreshPageControls ).toHaveBeenCalledTimes( 4 );
	expect( save ).not.toHaveBeenCalled();
} );

test( 'PDF recovery keeps Save disabled until a successful retry, then requires an explicit Save', async () => {
	const Actions = require( '../../resources/ext.layers.editor/PageOwnedDraftRecoveryActions.js' );
	const button = document.createElement( 'button' );
	manager.editor = { refreshPageControls: jest.fn() };
	manager.pageOwnedBridge.pdfCoordinator = {};
	manager.pageOwnedDrafts.ready = true;
	manager.pageOwnedConflictFlow = flow;
	manager.disableSaveButton = () => { button.disabled = true; };
	manager.enableSaveButton = () => { button.disabled = false; };
	const actions = manager.pageOwnedRecoveryActions = new Actions( manager );
	actions.setPdfBusy( true );
	expect( button.disabled ).toBe( true );
	check.mockRejectedValueOnce( new Error( 'read failed' ) );
	await flow.check( 'recover' );
	expect( actions.pdfBusy ).toBe( false );
	expect( actions.pdfSaveBlocked ).toBe( true );
	expect( button.disabled ).toBe( true );
	const retry = flow.check();
	expect( button.disabled ).toBe( true );
	expect( actions.pdfSaveBlocked ).toBe( true );
	await retry;
	expect( actions.pdfSaveBlocked ).toBe( false );
	expect( button.disabled ).toBe( false );
	expect( save ).not.toHaveBeenCalled();
	save.mockResolvedValueOnce( ready );
	await flow.save( 'Now' );
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test.each( [ false, true ] )( 'an earlier PDF draft refused before application respects session readiness %s', isReady => {
	Object.assign( session, { _pageId: 9, _reader: { api: {} } } );
	manager.pageOwnedDrafts.ready = isReady;
	manager.pageOwnedRecoveryActions = { pdfBusy: true };
	Flow.mount( manager );
	expect( manager.enableSaveButton ).toHaveBeenCalledTimes( isReady ? 1 : 0 );
	expect( save ).not.toHaveBeenCalled();
	expect( check ).not.toHaveBeenCalled();
} );

test( 'one deliberate retry retains the summary', async () => {
	save.mockImplementationOnce( refused ).mockResolvedValueOnce( { ...ready, dirty: false } );
	await flow.save( 'valve' );
	expect( save.mock.calls ).toEqual( [ [ 'valve' ], [ 'valve' ] ] );
	expect( check ).toHaveBeenCalledTimes( 1 );
	expect( mw.notify ).toHaveBeenCalledTimes( 1 );
} );

test( 'two stale refusals stop even after refreshing the second comparison', async () => {
	save.mockImplementation( refused );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( save ).toHaveBeenCalledTimes( 2 );
	expect( check ).toHaveBeenCalledTimes( 2 );
} );

test( 'a late edit prevents a retry of different content', async () => {
	save.mockImplementationOnce( () => { live.layers[ 0 ].x++; return refused(); } );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test( 'unknown outcome needs an explicit read and cannot send another write', async () => {
	save.mockImplementationOnce( async () => { session._phase = 'uncertain'; throw new Error(); } );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( flow.control.status.textContent ).toBe( 'layers-publication-failed' );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( check ).not.toHaveBeenCalled();
	await flow.check();
	expect( check ).toHaveBeenCalledTimes( 1 );
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test( 'already present results do not create a duplicate', async () => {
	save.mockImplementationOnce( refused );
	check.mockResolvedValueOnce( { ...ready, dirty: false } );
	await expect( flow.save() ).resolves.toMatchObject( { dirty: false } );
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test.each( [ 'recover', 'save' ] )( 'Apply after %s never publishes', async reason => {
	const plan = { signature: 'one', items: [ {} ] };
	check.mockRejectedValueOnce( { plan } );
	choose.mockResolvedValueOnce( [ 'mine' ] );
	if ( reason === 'recover' ) {
		await flow.check( reason );
	} else {
		save.mockImplementationOnce( refused );
		await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	}
	expect( check ).toHaveBeenCalledTimes( 2 );
	expect( flow.decisions ).toBeNull();
	expect( save ).toHaveBeenCalledTimes( reason === 'recover' ? 0 : 1 );
} );

test( 'Cancel keeps Save blocked and offers review', async () => {
	check.mockRejectedValueOnce( { plan: { items: [] } } );
	choose.mockResolvedValueOnce( null );
	await flow.check();
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( save ).not.toHaveBeenCalled();
	expect( flow.control.status.textContent ).toContain( 'layers-conflict-review' );
} );

test.each( [ { draftPersisted: false }, { editorStateValid: false } ] )( 'failed validation %j blocks retry', async state => {
	save.mockImplementationOnce( refused );
	check.mockResolvedValueOnce( { ...ready, ...state } );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( save ).toHaveBeenCalledTimes( 1 );
	expect( flow.blocked ).toBe( true );
} );

test( 'confirmed history alone offers no extra recovery, but separate new work still does', () => {
	const saved = { id: 's', label: 'A', canvas: {}, layers: [ { id: 'x', x: 1 } ] };
	session._savedJson = JSON.stringify( { surfaces: [ saved ] } );
	session._selected = obj => obj.surfaces[ 0 ];
	const controller = { bridge: { session }, reviewRecord: () => ( { confirmed: true } ) };
	const copy = { label: 'A', workingCopyDraft: { workingState: JSON.parse( JSON.stringify( saved ) ) } };
	expect( Review.pending( controller, copy ) ).toBe( false );
	copy.workingCopyDraft.workingState.layers[ 0 ].x++;
	expect( Review.pending( controller, copy ) ).toBe( true );
	const pdf = { wholePdfImportDraft: { session: { snapshot: JSON.parse( session._savedJson ) } } };
	expect( Review.pending( controller, pdf ) ).toBe( false );
	pdf.wholePdfImportDraft.session.snapshot.surfaces[ 0 ].layers.pop();
	expect( Review.pending( controller, pdf ) ).toBe( true );
} );

test( 'a keystroke while the comparison is pending stays local', async () => {
	save.mockImplementationOnce( refused );
	check.mockImplementationOnce( async () => {
		live.layers[ 0 ].x++;
		return ready;
	} );
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test( 'repeated clicks cannot trigger a second request during Save', async () => {
	let finish;
	save.mockImplementation( () => new Promise( resolve => { finish = resolve; } ) );
	const first = flow.save();
	await expect( flow.save() ).rejects.toMatchObject( { reported: true } );
	await flow.check();
	expect( check ).not.toHaveBeenCalled();
	finish( ready );
	await first;
	expect( save ).toHaveBeenCalledTimes( 1 );
} );

test( 'read failure and retry remain read only and leave no obsolete notice', async () => {
	check.mockRejectedValueOnce( new Error( 'private server error' ) );
	await flow.check();
	expect( flow.blocked ).toBe( true );
	expect( flow.control.status.textContent ).toContain( 'layers-conflict-failed' );
	expect( flow.control.status.textContent ).not.toContain( 'private' );
	flow.control.status.querySelector( 'button' ).click();
	await new Promise( resolve => setTimeout( resolve, 0 ) );
	expect( check ).toHaveBeenCalledTimes( 2 );
	expect( flow.blocked ).toBe( false );
	expect( flow.control.status.textContent ).toBe( 'layers-page-revision-check-ready' );
	expect( save ).not.toHaveBeenCalled();
} );

test( 'another layer changing cannot resurrect a previously saved local edit', () => {
	const before = { layers: [ { id: 'one', x: 1 }, { id: 'two', x: 1 } ] };
	const local = { layers: [ { id: 'one', x: 2 }, { id: 'two', x: 1 } ] };
	const saved = { layers: [ { id: 'one', x: 2 }, { id: 'two', x: 3 } ] };
	expect( Review.represented( before, local, saved ) ).toBe( true );
	expect( Review.represented( before, local, before ) ).toBe( false );
	local.layers[ 1 ].x = 4;
	expect( Review.represented( before, local, saved ) ).toBe( false );
	local.layers[ 1 ].x = 1;
	local.layers.reverse();
	expect( Review.represented( before, local, saved ) ).toBe( false );
	local.layers.shift();
	expect( Review.represented( before, local, saved ) ).toBe( false );
	expect( Review.represented( before, local, local ) ).toBe( true );
} );
