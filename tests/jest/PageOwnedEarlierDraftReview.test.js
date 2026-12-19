'use strict';

const { context, clone } = require( './fixtures/workingCopyImportContext.js' );
const Controller = require( '../../resources/ext.layers.editor/PageOwnedDraftController.js' );
const Lifecycle = require( '../../resources/ext.layers.editor/PageOwnedDraftLifecycle.js' );
const Review = require( '../../resources/ext.layers.editor/PageOwnedEarlierDraftReview.js' );
const Store = require( '../../resources/ext.layers.editor/PageOwnedFallbackDraftStore.js' );
const Database = require( '../../resources/ext.layers.editor/PageOwnedIndexedDBDraftStore.js' );
const database = require( './helpers/draftIndexedDB.js' );

const scope = { wiki: 'synthetic', user: '1' };
let records, storage, db, get, lifecycle;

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
		key: i => Array.from( records.keys() )[ i ],
		get length() { return records.size; },
		setItem( key, value ) {
			if ( this.fail ) { throw new Error(); }
			if ( this.full ) { throw Object.assign( new Error(), { name: 'QuotaExceededError' } ); }
			records.set( key, value );
		}
	};
	window.Layers.Editor.PageOwnedEarlierDraftReview = Review;
	mw.msg = key => key;
	get = mw.config.get;
	mw.config.get = key => ( { wgUserName: 'Editor', wgUserId: 1 } )[ key ];
} );

afterEach( () => {
	if ( lifecycle ) { lifecycle.dispose(); lifecycle = null; }
	mw.config.get = get;
} );

async function setup( { identity = scope, next = 'independent', fallback = false } = {} ) {
	const source = await context( 'image', true );
	const writer = controller( source, 'a' );
	source.store.state.layers = [ { ...source.store.state.layers[ 0 ], x: 139 } ];
	source.history.saveState( 'Move text' );
	storage.full = fallback;
	await writer.persistDurably();
	const tip = clone( source.base );
	tip.surfaces[ next === 'independent' ? 1 : 0 ].layers[ 0 ].x = 162;
	const current = await context( 'image', true, tip, 13 );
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
	return { dialog, authority, reader, session, publisher, target, source, ui, tip };
}

test.each( [ false, true ] )( 'recovers independently with verified fallback %s and preserves Undo', async fallback => {
	const { dialog, reader, session, publisher, target } = await setup( { fallback } );
	await lifecycle.initialize();
	expect( dialog.choose ).toHaveBeenCalledTimes( 1 );
	expect( reader.api.get ).toHaveBeenCalledWith( expect.objectContaining( {
		binding: 'v1:7:target', revid: 13, assertuser: 'Editor', controls: 1
	} ) );
	expect( session.getStatus().phase ).toBe( 'conflict' );
	expect( session.getDraft().baseRevisionId ).toBe( 12 );
	await expect( lifecycle.save() ).rejects.toThrow();
	const result = await lifecycle.reconcile( async () => 13 );
	expect( result.draftPersisted ).toBe( true );
	expect( session.getDraft().snapshot.surfaces.map( s => s.layers[ 0 ].x ) ).toEqual( [ 139, 162 ] );
	expect( target.bridge.editor.historyManager.undo() ).toBe( true );
	expect( target.bridge.editor.historyManager.redo() ).toBe( true );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'page', 'pin', 'rights', 'hidden', 'user', 'wiki', 'malformed', 'invalid time' ] )(
	'withholds ineligible earlier work for %s', async reason => {
		const identity = { ...scope };
		if ( [ 'user', 'wiki' ].includes( reason ) ) { identity[ reason ] = 'different'; }
		const { dialog, authority, reader, session, publisher } = await setup( { identity } );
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

test( 'review choices do not switch ownership, discard or publish', async () => {
	const { dialog, source, session, publisher } = await setup();
	source.store.state.layers[ 0 ].x = 140;
	controller( source, 'c' ).persist();
	const original = Array.from( records );
	dialog.choose.mockResolvedValue( null );
	await lifecycle.initialize();
	expect( dialog.choose.mock.calls[ 0 ][ 0 ].map( item => item.base ) ).toEqual( [ 12, 12 ] );
	expect( session.getDraft().baseRevisionId ).toBe( 13 );
	expect( Array.from( records ) ).toEqual( original );
	expect( publisher.publish ).not.toHaveBeenCalled();
	expect( Review.forPage( source.reader.api, 12 ) ).toBeNull();
} );

test.each( [ false, true ] )( 'a backup changed during selection cannot be opened (IndexedDB %s)', async fallback => {
	const { dialog, session, publisher, ui } = await setup( { fallback } );
	const table = fallback ? db.records : records;
	dialog.choose.mockImplementation( () => {
		const [ key ] = table.keys();
		table.set( key, 'changed' );
		return 0;
	} );
	await lifecycle.initialize();
	expect( ui.notifyEarlierFailure ).toHaveBeenCalledTimes( 1 );
	expect( session.getDraft().baseRevisionId ).toBe( 13 );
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
