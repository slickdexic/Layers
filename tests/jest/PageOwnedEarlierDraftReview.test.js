'use strict';

const { context, clone } = require( './fixtures/workingCopyImportContext.js' );
const Actions = require( '../../resources/ext.layers.editor/PageOwnedDraftRecoveryActions.js' );
const Controller = require( '../../resources/ext.layers.editor/PageOwnedDraftController.js' );
const Lifecycle = require( '../../resources/ext.layers.editor/PageOwnedDraftLifecycle.js' );
const Review = require( '../../resources/ext.layers.editor/PageOwnedEarlierDraftReview.js' );
const Store = require( '../../resources/ext.layers.editor/PageOwnedFallbackDraftStore.js' );
const Database = require( '../../resources/ext.layers.editor/PageOwnedIndexedDBDraftStore.js' );
const database = require( './helpers/draftIndexedDB.js' );

const scope = { wiki: 'synthetic', user: '1' };
let records, storage, db, get, lifecycle, notify;

function controller( ctx, writer, identity = scope ) {
	const store = new Store( storage, writer.repeat( 32 ), false, new Database( db.factory ) );
	const result = new Controller( ctx.bridge, store, ctx.adapter, identity );
	result.enableWorkingCopyDrafts();
	return result;
}

beforeEach( () => {
	records = new Map();
	db = database();
	storage = {
		getItem: key => records.get( key ) ?? null,
		removeItem: key => records.delete( key ),
		key: i => Array.from( records.keys() )[ i ],
		get length() { return records.size; },
		setItem( key, value ) {
			if ( this.fail ) { throw new Error(); }
			if ( this.full && ( this.full !== 'packed' || !value.startsWith( 'layers-packed-draft-v1:' ) ) ) {
				throw Object.assign( new Error(), { name: 'QuotaExceededError' } );
			}
			records.set( key, value );
		}
	};
	window.Layers.Editor.PageOwnedEarlierDraftReview = Review;
	mw.msg = key => key;
	notify = mw.notify;
	mw.notify = jest.fn();
	get = mw.config.get;
	mw.config.get = key => ( { wgUserName: 'Editor', wgUserId: 1 } )[ key ];
} );

afterEach( () => {
	if ( lifecycle ) { lifecycle.dispose(); lifecycle = null; }
	mw.config.get = get;
	mw.notify = notify;
} );

async function setup( { identity = scope, kind = 'image', next = 'independent', fallback = false } = {} ) {
	const source = await context( kind, true );
	const writer = controller( source, 'a' );
	source.store.state.layers = [ { ...source.store.state.layers[ 0 ], x: 139 } ];
	if ( fallback === 'packed' ) { source.store.state.layers[ 0 ].text = 'long text '.repeat( 450 ); }
	source.history.saveState( 'Move text' );
	storage.full = fallback;
	await writer.persistDurably();
	const tip = clone( source.base );
	tip.surfaces[ next === 'independent' ? 1 : 0 ].layers[ 0 ].x = next === 'represented' ? 139 : 162;
	if ( fallback === 'packed' && next === 'represented' ) { tip.surfaces[ 0 ].layers[ 0 ].text = source.store.state.layers[ 0 ].text; }
	const current = await context( kind, true, tip, 13 );
	const { reader, editor, bridge, session, publisher } = current;
	const authority = { pageId: 7, revisionId: 13, editUrl: '/edit', surface: tip.surfaces[ 0 ] };
	reader.api = { get: jest.fn( async ( { binding } ) => ( { layersread: { bindings: { [ binding ]: authority } } } ) ) };
	reader.read.mockImplementation( async ( { revisionId } ) => ( {
		revisionId, snapshot: clone( revisionId === 12 ? source.base : tip )
	} ) );
	const dialog = { choose: jest.fn().mockResolvedValue( 0 ) };
	editor.apiManager = { pageOwnedRecoveryDialog: dialog };
	const target = controller( current, 'b', identity );
	const ui = { notifyFailure: jest.fn(), notifyEarlierFailure: jest.fn(), notifyBlocked: jest.fn() };
	lifecycle = new Lifecycle( bridge, target, ui );
	const manager = editor.apiManager;
	Object.assign( manager, { editor, pageOwnedDrafts: lifecycle, pageOwnedBridge: bridge } );
	const actions = manager.pageOwnedRecoveryActions = new Actions( manager, target, dialog );
	actions.cancel = jest.fn( () => { actions.departing = true; } );
	return { dialog, authority, reader, session, publisher, target, source, ui, tip, actions };
}

function readSelection( store ) {
	return [ store._readWriterId, store.selectedFallback, store.fallback._readWriterId ];
}

function expectSelection( store, previous ) {
	readSelection( store ).forEach( ( value, index ) => expect( value ).toBe( previous[ index ] ) );
}

test.each( [ false, true, 'packed' ] )( 'recovers independently with verified fallback %s and preserves Undo', async fallback => {
	const { dialog, reader, session, publisher, target } = await setup( { fallback } );
	const store = target.store, previous = readSelection( store );
	dialog.choose.mockImplementation( () => {
		expectSelection( store, previous );
		return 0;
	} );
	await lifecycle.initialize();
	expect( dialog.choose ).toHaveBeenCalledTimes( 1 );
	expect( reader.api.get ).toHaveBeenCalledWith( expect.objectContaining( {
		binding: 'v1:7:target', revid: 13, assertuser: 'Editor', controls: 1
	} ) );
	expect( session.getStatus().phase ).toBe( 'conflict' );
	expect( session.getDraft().baseRevisionId ).toBe( 12 );
	expect( store._writerId ).toBe( 'b'.repeat( 32 ) );
	if ( fallback === true ) {
		expect( store.selectedFallback.writer ).toBe( 'a'.repeat( 32 ) );
	} else {
		expect( store._readWriterId ).toBe( 'a'.repeat( 32 ) );
	}
	await expect( lifecycle.save() ).rejects.toThrow();
	const result = await lifecycle.reconcile( async () => 13 );
	expect( result.draftPersisted ).toBe( true );
	expect( session.getDraft().snapshot.surfaces.map( s => s.layers[ 0 ].x ) ).toEqual( [ 139, 162 ] );
	expect( target.bridge.editor.historyManager.undo() ).toBe( true );
	expect( target.bridge.editor.historyManager.redo() ).toBe( true );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ false, true, 'packed' ] )( 'reads fresh exact own backup after an already represented earlier review (%s)', async fallback => {
	const { dialog, session, publisher, target } = await setup( { next: 'represented', fallback } );
	const prior = [ ...records, ...db.records ];
	expect( prior ).toHaveLength( 1 );
	if ( fallback === 'packed' ) { expect( prior[ 0 ][ 1 ] ).toMatch( /^layers-packed-draft-v1:/ ); }
	const store = target.store, previous = readSelection( store );
	await lifecycle.initialize();
	expect( lifecycle.ready ).toBe( true );
	expect( dialog.choose ).not.toHaveBeenCalled();
	const currentScope = target.getRecoveryScope();
	expect( session.getStatus().phase ).toBe( 'ready' );
	expect( currentScope.baseRevisionId ).toBe( 13 );
	expectSelection( store, previous );

	const editor = target.bridge.editor, layers = editor.stateManager.get( 'layers' );
	editor.stateManager.set( 'layers', [ { ...layers[ 0 ], x: 174 } ] );
	editor.historyManager.saveState( 'Current edit' );
	expect( await lifecycle.flushDurably() ).toBe( true );
	const key = store._recordKey( store._validateAndBuildKey( currentScope ), store._writerId );
	expect( store.currentFallback.has( key ) ).toBe( fallback === true );
	const durable = store.readReviewedCopy( key, fallback !== true );
	if ( fallback === true ) { expect( await store.database.read( key ) ).toBe( durable ); }
	if ( fallback === 'packed' ) { expect( durable ).toMatch( /^layers-packed-draft-v1:/ ); }
	const own = JSON.parse( Store.unpack( durable ) );
	expect( store.read( currentScope ) ).toBe( JSON.stringify( own ) );
	expect( own.scope ).toEqual( currentScope );
	expect( own.editorState.layers[ 0 ].x ).toBe( 174 );
	expectSelection( store, previous );
	for ( const [ key, raw ] of prior ) {
		expect( records.get( key ) ?? db.records.get( key ) ).toBe( raw );
	}
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'preview', 'no match', 'enumeration failure', 'plan refusal', 'release failure', 'commit refusal' ] )(
	'restores an existing opaque IndexedDB selection after %s', async outcome => {
		const { source, target, session, publisher } = await setup( { fallback: true } );
		source.store.state.layers = [ { ...source.store.state.layers[ 0 ], x: 141 } ];
		source.history.saveState( 'Second earlier edit' );
		await controller( source, 'c' ).persistDurably();
		const store = target.store, scopeNow = target.getRecoveryScope();
		const earlier = { ...scopeNow, baseRevisionId: 12 };
		await store.initialize( scopeNow );
		store.selectRecovery( store.listCandidates( earlier )[ 0 ] );
		expect( store.selectedFallback.writer ).toBe( 'a'.repeat( 32 ) );
		const previous = readSelection( store );
		const duplicateKey = store._recordKey( store._validateAndBuildKey( earlier ), 'c'.repeat( 32 ) );
		// Duplicate discovery really changes the inner reader before it returns or throws.
		records.set( duplicateKey, db.records.get( duplicateKey ) );
		const handle = store.listEarlierCreationCandidates( scopeNow, false, true ).find( item =>
			store.inspectEarlierCreationCandidate( item ).writerId === 'c'.repeat( 32 ) );
		const review = new Review( lifecycle );
		review.live = JSON.stringify( target.bridge.getLiveState() );
		const list = store.listCandidates.bind( store );
		let enumerated;
		if ( [ 'no match', 'enumeration failure' ].includes( outcome ) ) {
			jest.spyOn( store, 'listCandidates' ).mockImplementationOnce( scopeToList => {
				list( scopeToList );
				enumerated = store.fallback._readWriterId;
				if ( outcome === 'enumeration failure' ) { throw new Error( 'Enumeration failed' ); }
				return [ 'd'.repeat( 32 ) ];
			} );
		} else if ( outcome === 'plan refusal' ) {
			jest.spyOn( target.bridge, 'prepareWorkingCopyDraftRecovery' ).mockImplementationOnce( () => {
				throw new Error( 'Invalid preview plan' );
			} );
		} else if ( outcome === 'release failure' ) {
			const release = target.bridge.releaseWorkingCopyDraftRecovery.bind( target.bridge );
			jest.spyOn( target.bridge, 'releaseWorkingCopyDraftRecovery' ).mockImplementationOnce( plan => {
				release( plan );
				throw new Error( 'Preview release failed' );
			} );
		} else if ( outcome === 'commit refusal' ) {
			jest.spyOn( target.bridge, 'commitWorkingCopyDraftRecovery' ).mockImplementationOnce( () => {
				throw new Error( 'Recovery commit refused' );
			} );
		}
		const before = [ ...records, ...db.records ];
		if ( outcome === 'preview' ) {
			const preview = await review.open( handle, false );
			expect( preview.editorState.layers[ 0 ].x ).toBe( 141 );
		} else {
			await expect( review.open( handle, outcome === 'commit refusal' ) ).rejects.toThrow();
		}
		if ( [ 'no match', 'enumeration failure' ].includes( outcome ) ) { expect( enumerated ).toBe( 'c'.repeat( 32 ) ); }
		expectSelection( store, previous );
		expect( JSON.parse( store.read( earlier ) ).editorState.layers[ 0 ].x ).toBe( 139 );
		expect( session.getDraft().baseRevisionId ).toBe( 13 );
		expect( JSON.stringify( target.bridge.getLiveState() ) ).toBe( review.live );
		expect( [ ...records, ...db.records ] ).toEqual( before );
		expect( publisher.publish ).not.toHaveBeenCalled();
	}
);

test.each( [ 'page', 'pin', 'rights', 'hidden', 'user', 'wiki', 'malformed', 'invalid time' ] )(
	'withholds ineligible earlier work for %s', async reason => {
		const identity = { ...scope };
		if ( [ 'user', 'wiki' ].includes( reason ) ) { identity[ reason ] = 'different'; }
		const { dialog, authority, reader, session, publisher, target } = await setup( { identity } );
		const previous = readSelection( target.store );
		if ( reason === 'page' ) { authority.pageId++; }
		if ( reason === 'pin' ) { authority.surface.source.sha1 = 'replacement'; }
		if ( reason === 'rights' ) { authority.editUrl = null; }
		if ( reason === 'hidden' ) { reader.read.mockRejectedValue( new Error() ); }
		if ( [ 'malformed', 'invalid time' ].includes( reason ) ) {
			const [ key, raw ] = Array.from( records )[ 0 ], data = JSON.parse( raw );
			if ( reason === 'malformed' ) { data.workingCopyDraft.timeline.historyIndex = 500; }
			else { data.savedAt = -1; }
			records.set( key, JSON.stringify( data ) );
		}
		const before = Array.from( records );
		await lifecycle.initialize();
		expect( dialog.choose ).not.toHaveBeenCalled();
		expect( session.getDraft().baseRevisionId ).toBe( 13 );
		expectSelection( target.store, previous );
		expect( Array.from( records ) ).toEqual( before );
		expect( publisher.publish ).not.toHaveBeenCalled();
	}
);

test( 'an overlapping edit never becomes publishable on reopening', async () => {
	const { session, publisher } = await setup( { next: 'overlap' } );
	await lifecycle.initialize();
	await expect( lifecycle.reconcile( async () => 13 ) ).rejects.toThrow( 'layers-editor-reconciliation-required' );
	await expect( lifecycle.save() ).rejects.toThrow();
	expect( session.getDraft().baseRevisionId ).toBe( 12 );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'opening', 'checking', 'publishing' ] )( 'fresh access required before %s', async stage => {
	const { authority, dialog, session, publisher } = await setup();
	if ( stage === 'opening' ) { dialog.choose.mockImplementation( () => { authority.editUrl = null; return 0; } ); }
	await lifecycle.initialize();
	if ( stage === 'opening' ) {
		expect( session.getDraft().baseRevisionId ).toBe( 13 );
	} else {
		if ( stage === 'checking' ) {
			authority.editUrl = null;
			await expect( lifecycle.reconcile( async () => 13 ) ).rejects.toThrow();
		} else {
			await lifecycle.reconcile( async () => 13 );
			authority.editUrl = null;
		}
		await expect( lifecycle.save() ).rejects.toThrow();
	}
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test( 'a failed replacement backup preserves the source and publication hold', async () => {
	const { session, publisher } = await setup();
	const original = Array.from( records )[ 0 ];
	await lifecycle.initialize();
	const result = await lifecycle.reconcile( async () => {
		storage.fail = true;
		return 13;
	} );
	expect( result.draftPersisted ).toBe( false );
	expect( records.get( original[ 0 ] ) ).toBe( original[ 1 ] );
	expect( session.getStatus().phase ).not.toBe( 'ready' );
	await expect( lifecycle.save() ).rejects.toThrow();
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'saved', null ] )( 'keeping the earlier draft with %s never publishes', async choice => {
	const { dialog, source, session, publisher, actions, target } = await setup();
	const previous = readSelection( target.store );
	source.store.state.layers[ 0 ].x = 140;
	controller( source, 'c' ).persist();
	const original = Array.from( records );
	dialog.choose.mockResolvedValue( choice );
	await lifecycle.initialize();
	expect( actions.cancel ).toHaveBeenCalledTimes( choice === null ? 1 : 0 );
	expect( dialog.choose.mock.calls[ 0 ][ 0 ].map( item => item.base ) ).toEqual( [ 12, 12 ] );
	expect( session.getDraft().baseRevisionId ).toBe( 13 );
	expectSelection( target.store, previous );
	expect( Array.from( records ) ).toEqual( original );
	expect( publisher.publish ).not.toHaveBeenCalled();
	expect( Review.forPage( source.reader.api, 12 ) ).toBeNull();
} );

test.each( [ false, true ] )( 'a backup changed during selection cannot be opened (IndexedDB %s)', async fallback => {
	const { dialog, session, publisher, ui, target } = await setup( { fallback } );
	const previous = readSelection( target.store );
	const table = fallback ? db.records : records;
	dialog.choose.mockImplementation( () => {
		const [ key ] = table.keys();
		table.set( key, 'changed' );
		return 0;
	} );
	await lifecycle.initialize();
	expect( ui.notifyEarlierFailure ).toHaveBeenCalledTimes( 1 );
	expect( session.getDraft().baseRevisionId ).toBe( 13 );
	expectSelection( target.store, previous );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test( 'a current-revision draft takes priority over the older one', async () => {
	const { dialog, tip, reader } = await setup();
	const recent = await context( 'image', true, tip, 13 );
	recent.store.state.layers = [ { ...recent.store.state.layers[ 0 ], x: 141 } ];
	recent.history.saveState( 'Move again' );
	controller( recent, 'd' ).persist();
	lifecycle.ui.confirmRecovery = jest.fn().mockResolvedValue( true );
	await lifecycle.initialize();
	expect( lifecycle.ui.confirmRecovery ).toHaveBeenCalledTimes( 1 );
	expect( dialog.choose ).not.toHaveBeenCalled();
	expect( reader.api.get ).not.toHaveBeenCalled();
	expect( lifecycle.bridge.getLiveState().layers[ 0 ].x ).toBe( 141 );
} );

test( 'a new competing edit before Check is compared against the original base', async () => {
	const { authority, reader, tip, session, publisher } = await setup();
	await lifecycle.initialize();
	const next = clone( tip );
	next.surfaces[ 0 ].layers[ 0 ].x = 174;
	authority.revisionId = 14;
	reader.read.mockResolvedValueOnce( { revisionId: 12, snapshot: clone( lifecycle.review.original ) } )
		.mockResolvedValueOnce( { revisionId: 14, snapshot: next } );
	await expect( lifecycle.reconcile( async () => 14 ) ).rejects.toThrow( 'layers-editor-reconciliation-required' );
	expect( session.getDraft().baseRevisionId ).toBe( 12 );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ false, true ] )( 'discard only the confirmed earlier draft after destination opens (IndexedDB %s)', async fallback => {
	const { dialog, target, source, actions, publisher } = await setup( { fallback } );
	source.store.state.layers[ 0 ].x = 141;
	await controller( source, 'c' ).persistDurably();
	const table = fallback ? db.records : records;
	const original = Array.from( table );
	dialog.choose.mockResolvedValue( { discard: 1 } );
	let receipt;
	actions.discardAndOpen = jest.fn( async plan => {
		await plan.preflight();
		receipt = await plan.receipt();
		actions.departing = true;
	} );
	await lifecycle.initialize();
	expect( actions.discardAndOpen ).toHaveBeenCalledTimes( 1 );
	expect( Array.from( table ) ).toEqual( original );
	await target.store.finishRecoveryDiscard( receipt, () => {} );
	expect( Array.from( table ) ).toEqual( original.filter( ( [ key ] ) => !key.endsWith( receipt.writer ) ) );
	expect( table.size ).toBe( 1 );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'base', 'rights', 'storage' ] )( 'discard rechecks %s after selection', async reason => {
	const { dialog, actions, reader, authority, ui } = await setup();
	actions.discardAndOpen = jest.fn();
	dialog.choose.mockImplementation( () => {
		if ( reason === 'rights' ) { authority.editUrl = null; }
		if ( reason === 'base' ) { reader.read.mockRejectedValue( new Error() ); }
		if ( reason === 'storage' ) { records.set( records.keys().next().value, 'replaced' ); }
		return { discard: 0 };
	} );
	await lifecycle.initialize();
	expect( actions.discardAndOpen ).not.toHaveBeenCalled();
	expect( ui.notifyEarlierFailure ).toHaveBeenCalled();
	expect( records.size ).toBe( 1 );
} );

test.each( [ 1, 2 ] )( 'a single decision restores the selected current copy from %i draft(s)', async count => {
	const { actions, tip, dialog, publisher } = await setup();
	for ( let index = 0; index < count; index++ ) {
		const current = await context( 'image', true, tip, 13 );
		current.store.state.layers = [ { ...current.store.state.layers[ 0 ], x: 133 + index } ];
		current.history.saveState( 'Move' );
		await controller( current, index ? 'c' : 'd' ).persistDurably();
	}
	dialog.choose.mockResolvedValue( count - 1 );
	lifecycle.ui.confirmRecovery = candidate => actions.confirm( candidate );
	lifecycle.ui.chooseDraft = candidates => actions.choose( candidates );
	await lifecycle.initialize();
	expect( dialog.choose ).toHaveBeenCalledTimes( 1 );
	const selected = dialog.choose.mock.calls[ 0 ][ 0 ][ count - 1 ];
	expect( selected.current ).toBe( 13 );
	expect( selected.savedAt ).toBeGreaterThan( 0 );
	expect( lifecycle.bridge.getLiveState().layers[ 0 ].x ).toEqual( selected.editorState.layers[ 0 ].x );
	expect( actions.recovered ).toBe( true );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'replace', 'revoke', 'cancel', 'discard' ] )( 'current draft decision rechecks storage and authority during %s', async reason => {
	const { actions, authority, dialog, tip, publisher, target } = await setup();
	const current = await context( 'image', true, tip, 13 );
	current.store.state.layers = [ { ...current.store.state.layers[ 0 ], x: 165 } ];
	current.history.saveState( 'Move current' );
	await controller( current, 'd' ).persistDurably();
	const [ prior, recent ] = Array.from( records );
	dialog.choose.mockImplementation( () => {
		if ( reason === 'replace' ) { records.set( recent[ 0 ], 'replacement' ); }
		if ( reason === 'revoke' ) { authority.editUrl = null; }
		return reason === 'cancel' ? null : { discard: 0 };
	} );
	let receipt;
	actions.discardAndOpen = jest.fn( async plan => {
		receipt = await plan.receipt();
		actions.departing = true;
	} );
	lifecycle.ui.confirmRecovery = candidate => actions.confirm( candidate );
	await lifecycle.initialize();
	expect( actions.discardAndOpen ).toHaveBeenCalledTimes( reason === 'discard' ? 1 : 0 );
	expect( mw.notify ).toHaveBeenCalledTimes( [ 'revoke', 'replace' ].includes( reason ) ? 1 : 0 );
	expect( records.get( prior[ 0 ] ) ).toBe( prior[ 1 ] );
	expect( records.get( recent[ 0 ] ) ).toBe( reason === 'replace' ? 'replacement' : recent[ 1 ] );
	if ( receipt ) {
		await target.store.finishRecoveryDiscard( receipt, () => {} );
		expect( Array.from( records ) ).toEqual( [ prior ] );
	}
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'slide', 'image' ] )( 'saved %s checks the full current checkpoint and leaves Redo intact', async kind => {
	const source = await context( kind, true ), writer = controller( source, 'a' );
	source.store.state.layers = [ { ...source.store.state.layers[ 0 ], text: 'changed' } ];
	source.history.saveState( 'Edit text' );
	source.history.undo();
	await writer.persistDurably();
	const current = await context( kind, true ), target = controller( current, 'b' );
	const review = new Review( { controller: target, bridge: current.bridge } );
	const [ item ] = target.describeCandidates( target.listCandidates() );
	const check = () => review.savedHistory( item );
	const before = current.bridge.captureWorkingCopyDraft();
	expect( check() ).toBe( 'redo' );
	expect( current.bridge.captureWorkingCopyDraft() ).toEqual( before );
	const draft = item.workingCopyDraft;
	for ( const change of [
		copy => { copy.workingState.layers[ 0 ].text = 'changed'; },
		copy => { copy.workingState.canvas.width++; },
		copy => { copy.workingState.readingOrder = []; },
		copy => { copy.timeline.historyIndex = 200; },
		copy => { copy.timeline.history.length = 1; },
		copy => { copy.identity.revisionId--; },
		copy => { copy.timeline.history[ 1 ].layers = []; }
	] ) {
		item.workingCopyDraft = clone( draft );
		change( item.workingCopyDraft );
		expect( check() ).toBeUndefined();
	}
	item.workingCopyDraft = draft;
	item.publicationBlocked = true;
	expect( check() ).toBeUndefined();
	item.publicationBlocked = false;
	await controller( source, 'c' ).persistDurably();
	expect( check() ).toBeUndefined();
} );

test( 'a saved PDF must match on every page before offering editing history', () => {
	const saved = { surfaces: [ 1, 2 ].map( page => ( {
		id: 'p' + page, kind: 'pdf', label: 'A', canvas: { width: 200 }, source: { page, sha1: 'pin' },
		layers: [ { text: '{{pressure}}', fontSize: 12 }, { x: 23 } ]
	} ) ) };
	const editorState = { layers: saved.surfaces[ 0 ].layers }, identity = { baseRevisionId: 8, surfaceId: 'p1' };
	const session = { _reader: {}, _savedJson: JSON.stringify( saved ), _selected: data => data.surfaces[ 0 ],
		getStatus: () => ( { phase: 'ready', revisionId: 8, dirty: false, readOnly: false } ) };
	const review = new Review( { bridge: { session, getLiveState: () => editorState },
		controller: { getRecoveryScope: () => identity, listCandidates: () => [ 'a' ],
			adapter: { toEditorState: ( data, id ) => ( { layers: data.surfaces.find( page => page.id === id ).layers } ) },
			reviewRecord: () => ( { raw: JSON.stringify( { scope: identity } ) } ) } } );
	const history = [ { layers: [] }, editorState, { layers: [] } ];
	const pdf = { session: { temporary: [], admissions: [], sources: [], snapshot: clone( saved ) },
		history: { groups: [], timelines: [ { timeline: { history, historyIndex: 1 } } ] } };
	const check = () => review.savedHistory( { publicationBlocked: false, label: 'A', editorState, wholePdfImportDraft: pdf } );
	expect( check() ).toBe( 'both' );
	history.pop();
	expect( check() ).toBe( 'undo' );
	// The active page at Save can differ from the reopening anchor.
	pdf.session.pdf = { activeSurfaceId: 'p2' };
	expect( review.savedHistory( { publicationBlocked: false, label: 'A', editorState: { layers: [] },
		wholePdfImportDraft: pdf } ) ).toBe( 'undo' );
	history[ 0 ] = clone( editorState );
	expect( check() ).toBeUndefined();
	history[ 0 ] = { layers: [] };
	for ( const change of [
		page => { page.layers[ 0 ].fontSize++; },
		page => { page.layers[ 1 ].x++; },
		page => { page.layers.reverse(); },
		page => { page.canvas.backgroundVisible = false; },
		page => { page.source.sha1 = 'different'; },
		page => { page.layers[ 0 ].text = '{{station}}'; }
	] ) {
		pdf.session.snapshot = clone( saved );
		change( pdf.session.snapshot.surfaces[ 1 ] );
		expect( check() ).toBeUndefined();
	}
} );

// Reproduce local storage retaining the outgoing Save while another store has its receipt.
async function savedSlides() {
	const state = await setup( { kind: 'slide', next: 'overlap' } );
	const { tip, reader, source, actions, ui } = state;
	ui.confirmRecovery = item => actions.confirm( item );
	const initial = clone( source.base );
	const [ key, raw ] = Array.from( records )[ 0 ], receipt = JSON.parse( raw );
	const old = await context( 'slide', true, initial, 11 );
	await controller( old, 'a' ).persistDurably();
	const pendingKey = Array.from( records.keys() )[ 1 ];
	const pending = clone( receipt );
	pending.phase = 'saving';
	pending.scope.baseRevisionId = pending.workingCopyDraft.identity.revisionId = 11;
	records.set( pendingKey, JSON.stringify( pending ) );
	receipt.confirmed = true;
	receipt.workingCopyDraft.timeline.lastSaveHistoryIndex = receipt.workingCopyDraft.timeline.historyIndex;
	source.base.surfaces[ 0 ].layers = clone( receipt.editorState.layers );
	records.set( key, JSON.stringify( receipt ) );
	reader.read.mockImplementation( async ( { revisionId } ) => ( {
		revisionId, snapshot: clone( revisionId === 11 ? initial : source.base )
	} ) );
	const current = await context( 'slide', true, tip, 13 ), writer = controller( current, 'c' );
	current.store.state.layers = clone( receipt.editorState.layers );
	current.history.saveState( 'Previous position' );
	current.history.undo();
	writer.confirmedAt = 13;
	await writer.persistDurably();
	return { ...state, key, pendingKey, pending, receipt };
}

test.each( [ false, true ] )( 'an aborted history read respects navigation, unload prevented = %s', async prevented => {
	const { dialog, reader, actions, publisher } = await savedSlides();
	const before = Array.from( records );
	dialog.choose.mockImplementation( () => {
		dialog.navigation = { defaultPrevented: prevented, returnValue: '' };
		reader.api.get.mockRejectedValueOnce( new Error( 'aborted' ) );
		return 0;
	} );
	await lifecycle.initialize();
	expect( actions.cancel ).toHaveBeenCalledTimes( prevented ? 1 : 0 );
	expect( lifecycle.disposed ).toBe( !prevented );
	expect( publisher.publish ).not.toHaveBeenCalled();
	expect( Array.from( records ) ).toEqual( before );
} );

test.each( [ 0, 'saved', null ] )( 'verified slide receipt keeps the saved choice %s and all backups', async choice => {
	const { dialog, publisher, actions, target } = await savedSlides();
	dialog.choose.mockResolvedValue( choice );
	const before = Array.from( records );
	await lifecycle.initialize();
	expect( dialog.choose ).toHaveBeenCalledTimes( 1 );
	expect( dialog.choose.mock.calls[ 0 ][ 0 ] ).toEqual( [ expect.objectContaining( {
		historyKind: 'redo', current: 13, allowSaved: true
	} ) ] );
	expect( Array.from( records ) ).toEqual( before );
	expect( publisher.publish ).not.toHaveBeenCalled();
	expect( actions.cancel ).toHaveBeenCalledTimes( choice === null ? 1 : 0 );
	expect( target.bridge.editor.historyManager.canRedo() ).toBe( choice === 0 );
} );

test.each( [ 'unconfirmed', 'missing', 'hidden', 'later', 'timeline', 'name', 'user' ] )(
	'an earlier Save stays available with a missing or different receipt (%s)', async change => {
		const { dialog, reader, key, receipt, pending, pendingKey } = await savedSlides();
		if ( change === 'unconfirmed' ) { receipt.confirmed = false; }
		if ( change === 'later' ) { pending.savedAt++; }
		if ( change === 'timeline' ) { pending.workingCopyDraft.timeline.history[ 0 ].timestamp++; }
		if ( change === 'name' ) { receipt.label = 'Other'; }
		if ( change === 'user' ) { receipt.scope.user = '2'; }
		if ( change === 'hidden' ) {
			const original = reader.read.getMockImplementation();
			reader.read.mockImplementation( args => args.revisionId === 12 ? Promise.reject( new Error() ) : original( args ) );
		}
		records.set( key, JSON.stringify( receipt ) );
		records.set( pendingKey, JSON.stringify( pending ) );
		if ( change === 'missing' ) { records.delete( key ); }
		const before = Array.from( records );
		dialog.choose.mockResolvedValue( 'saved' );
		await lifecycle.initialize();
		expect( dialog.choose.mock.calls[ 0 ][ 0 ] ).toContainEqual( expect.objectContaining( { base: 11 } ) );
		expect( Array.from( records ) ).toEqual( before );
	}
);
