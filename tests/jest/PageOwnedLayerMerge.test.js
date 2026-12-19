'use strict';

const { context, clone } = require( './fixtures/workingCopyImportContext.js' );
const Merge = require( '../../resources/ext.layers.editor/PageOwnedLayerMerge.js' );

async function fixture( kind = 'slide' ) {
	const seed = ( await context( kind, true ) ).base;
	seed.surfaces[ 0 ].layers.push( { id: 'second', type: 'text', text: 'valve' } );
	seed.surfaces[ 0 ].readingOrder.push( 'second' );
	const ctx = await context( kind, true, seed );
	const { history, store, bridge, session, reader } = ctx;
	store.state.layers = clone( store.state.layers );
	store.state.layers[ 0 ].x = 50;
	history.saveState( 'Move text' );
	bridge.capture();
	const tip = clone( seed );
	const saved = tip.surfaces[ 0 ];
	saved.layers[ 1 ].text = 'pressure';
	tip.surfaces[ 1 ].label = 'Other';
	reader.read.mockImplementation( async ( { revisionId } ) => ( { revisionId, snapshot: clone( tip ) } ) );
	session._phase = 'conflict';
	return { ...ctx, saved, tip, compare: choices => new Merge( session, tip, 13, choices ) };
}

test.each( [ 'image', 'slide' ] )( 'independent %s edits survive Undo, Redo and an explicit Save', async kind => {
	const { session, bridge, history, store, compare, publisher } = await fixture( kind );
	const merge = compare();
	expect( merge.items ).toEqual( [] );
	expect( ( await merge.apply( bridge ) ).revisionId ).toBe( 13 );
	expect( session.getDraft().snapshot.surfaces[ 1 ].label ).toBe( 'Other' );
	expect( store.state.layers[ 0 ].x ).toBe( 50 );
	expect( history.undo() ).toBe( true );
	expect( store.state.layers[ 0 ].x ).toBeUndefined();
	expect( store.state.layers[ 1 ].text ).toBe( 'pressure' );
	expect( history.redo() ).toBe( true );
	expect( store.state.layers[ 0 ].x ).toBe( 50 );
	expect( publisher.publish ).not.toHaveBeenCalled();
	publisher.publish.mockResolvedValue( { revisionId: 14 } );
	await bridge.save( 'Inspection' );
	expect( publisher.publish ).toHaveBeenCalledWith( expect.objectContaining( { baseRevisionId: 13, summary: 'Inspection' } ) );
} );

test.each( [ 'mine', 'saved' ] )( 'applying %s preserves independent changes and never writes', async decision => {
	const { bridge, saved, compare, publisher, store, history } = await fixture();
	saved.layers[ 0 ].x = 70;
	const { items, signature } = compare();
	expect( items ).toHaveLength( 1 );
	expect( items[ 0 ].layerId ).toBe( 'old' );
	await compare( { signature, values: [ decision ] } ).apply( bridge );
	expect( store.state.layers[ 0 ].x ).toBe( decision === 'mine' ? 50 : 70 );
	expect( store.state.layers[ 1 ].text ).toBe( 'pressure' );
	history.undo();
	expect( store.state.layers[ 0 ].x ).toBe( 70 );
	expect( publisher.publish ).not.toHaveBeenCalled();
} );

test.each( [ 'mine', 'saved' ] )( 'edit versus removal with %s respects reading order', async side => {
	const { saved, compare, bridge, store, session } = await fixture();
	saved.layers.shift();
	saved.readingOrder.shift();
	const { signature } = compare();
	await compare( { signature, values: [ side ] } ).apply( bridge );
	const ids = side === 'mine' ? [ 'old', 'second' ] : [ 'second' ];
	expect( store.state.layers.map( layer => layer.id ) ).toEqual( ids );
	expect( session.getDraft().snapshot.surfaces[ 0 ].readingOrder ).toEqual( ids );
} );

test( 'a competing revision invalidates the complete choice set', async () => {
	const { session, compare, tip, saved } = await fixture();
	saved.layers[ 0 ].x = 61;
	const { signature } = compare();
	expect( () => new Merge( session, tip, 14, { signature, values: [ 'mine' ] } ) ).toThrow();
	saved.layers[ 0 ].x = 73;
	expect( () => compare( { signature, values: [ 'mine' ] } ) ).toThrow();
} );

test.each( [ 'duplicate', 'group', 'pin', 'missing', 'canvas' ] )( 'refuses %s', async reason => {
	const { compare, saved, tip } = await fixture( 'image' );
	if ( reason === 'duplicate' ) { saved.layers.push( saved.layers[ 1 ] ); }
	if ( reason === 'group' ) { saved.layers[ 1 ].parentGroup = 'group'; }
	if ( reason === 'pin' ) { saved.source.sha1 = 'other'; }
	if ( reason === 'missing' ) { tip.surfaces.shift(); }
	if ( reason === 'canvas' ) { saved.canvas.width++; }
	expect( compare ).toThrow( 'layers-conflict-unsafe' );
} );

test( 'multiple decisions must be complete and tied to the compared layer versions', async () => {
	const { session, compare, saved } = await fixture();
	session._snapshot.surfaces[ 0 ].layers[ 1 ].text = 'local';
	saved.layers[ 0 ].x = 75;
	const { signature, items } = compare();
	expect( items.map( item => item.layerId ) ).toEqual( [ 'old', 'second' ] );
	expect( () => compare( { signature, values: [ 'mine' ] } ) ).toThrow();
	expect( () => compare( { signature, values: [ 'mine', false ] } ) ).toThrow();
	const plan = compare( { signature, values: [ 'mine', 'saved' ] } );
	const result = plan.surface( session._snapshot.surfaces[ 0 ] );
	expect( result.layers[ 0 ].x ).toBe( 50 );
	expect( result.layers[ 1 ].text ).toBe( 'pressure' );
} );

test( 'a failed final revision read restores the prior base and the live edit', async () => {
	const { session, reader, bridge, store, compare } = await fixture();
	const original = session.getDraft();
	reader.read.mockRejectedValueOnce( new Error( 'denied' ) );
	await expect( compare().apply( bridge ) ).rejects.toThrow();
	expect( session.getDraft() ).toEqual( original );
	expect( session._phase ).toBe( 'conflict' );
	expect( store.state.layers[ 0 ].x ).toBe( 50 );
} );

test( 'a remote marker and an independent local text change both remain', async () => {
	const { saved, compare, session } = await fixture();
	saved.layers.unshift( { type: 'marker', id: 'marker', value: 7 } );
	saved.readingOrder.push( 'marker' );
	const result = compare().surface( session._snapshot.surfaces[ 0 ] );
	expect( result.layers[ 0 ].value ).toBe( 7 );
	expect( result.layers[ 1 ].x ).toBe( 50 );
	expect( result.readingOrder ).toEqual( [ 'old', 'second', 'marker' ] );
} );
