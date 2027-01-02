/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { beforeNativeHistoryToolPublication } = require( '../../tests/e2e/helpers/native-history-tools-second' );

const name = 'layers_m4_history_migrated_12345_1_abcdef123456';
const base = 'http://localhost:8080/' + name;
const digest = 'a'.repeat( 64 );
const owner = 'Layers_browser_acceptance_abcdef_tools';
const actor = 'History Tools';
const pageId = 18, revisionId = 74;
const date = second => '2027-01-01T12:00:' + String( second ).padStart( 2, '0' ) + 'Z';
const url = base + '/index.php?title=' + encodeURIComponent( owner ) + '&action=history';
const env = {
	CI: 'true', GITHUB_ACTIONS: 'true', LAYERS_HISTORY_HOSTED: '1', LAYERS_E2E_DISPOSABLE: '1',
	GITHUB_RUN_ID: '12345', GITHUB_RUN_ATTEMPT: '1', LAYERS_HISTORY_BATCH: 'abcdef',
	LAYERS_HISTORY_SERVER: base, LAYERS_HISTORY_TOOLS_USERNAME: actor, LAYERS_HISTORY_IDENTITY: digest
};

function configure( t, changes = {} ) {
	const values = { ...env, ...changes };
	const prior = Object.fromEntries( Object.keys( values ).map( key => [ key, process.env[ key ] ] ) );
	Object.assign( process.env, values );
	t.after( () => {
		for ( const [ key, value ] of Object.entries( prior ) ) {
			if ( value === undefined ) { delete process.env[ key ]; } else { process.env[ key ] = value; }
		}
	} );
}

function history( address = url, validator = 'Fri, 01 Jan 2027 12:00:01 GMT', identity = digest ) {
	return {
		url: () => address, ok: () => true, request: () => ( { method: () => 'GET' } ),
		headers: () => ( { 'x-layers-e2e-history-identity': identity, ...( validator ? { 'last-modified': validator } : {} ) } )
	};
}

function native( { head = revisionId, parent = 73, touched = 0, timestamp = touched, now = 1, user = actor,
	identity = digest, id = pageId, rights = [ 'read', 'edit', 'createpage', 'editlayers', 'rollback' ] } = {} ) {
	return { ok: () => true, headers: () => ( { 'content-type': 'application/json; charset=utf-8',
		'x-layers-e2e-history-identity': identity } ), json: async () => ( { curtimestamp: date( now ),
		query: { general: { wikiid: name, scriptpath: '/' + name, generator: 'MediaWiki 1.44.3',
			layerspagehistorymigrated: true }, userinfo: { id: 9, name: user, rights },
		pages: [ { pageid: id, title: owner.replaceAll( '_', ' ' ), touched: date( touched ), revisions: [ {
			revid: head, parentid: parent, timestamp: date( timestamp )
		} ] } ] } } ) };
}

function fixture( responses, previousResponse = history() ) {
	const calls = [];
	const page = { request: { get: async ( address, options ) => {
		calls.push( { address, options } );
		assert( responses.length, 'Unexpected native request' );
		return responses.shift();
	}, post: async () => { throw new Error( 'The history witness must not mutate native state' ); } } };
	return { page, calls, input: { base, owner, pageId, revisionId, previousResponse } };
}

test( 'real native history second precedes one acknowledged publication with exact owner and parent', async t => {
	configure( t );
	const { page, input, calls } = fixture( [ native(), native( { now: 2 } ),
		native( { head: 75, parent: revisionId, touched: 2, now: 2 } ) ] );
	const witness = await beforeNativeHistoryToolPublication( page, input );
	assert.deepEqual( await witness.confirm( 75 ), { nativeIdentityExact: true, pageId, previousRevision: 74, revision: 75,
		previousValidatorPresent: true, boundary: '2027-01-01T12:00:01.000Z', advanced: '2027-01-01T12:00:02.000Z',
		revisionTimestamp: '2027-01-01T12:00:02.000Z', touched: '2027-01-01T12:00:02.000Z' } );
	assert.equal( calls.length, 3 );
	for ( const call of calls ) {
		assert.equal( call.address, base + '/api.php' );
		assert.equal( call.options.maxRedirects, 0 );
		assert.ok( call.options.timeout > 0 && call.options.timeout <= 4000 );
		assert.equal( call.options.params.action, 'query' );
		assert.equal( call.options.params.titles, owner );
		assert.equal( call.options.params.rvlimit, 1 );
	}
} );

test( 'absent history validator still requires a distinct real native second', async t => {
	configure( t );
	const { page, input } = fixture( [ native(), native( { now: 2 } ),
		native( { head: 75, parent: revisionId, touched: 2, now: 2 } ) ], history( url, null ) );
	const witness = await beforeNativeHistoryToolPublication( page, input );
	assert.equal( ( await witness.confirm( 75 ) ).previousValidatorPresent, false );
} );

test( 'later touched timestamp on the exact same head requires a further native second', async t => {
	configure( t );
	const { page, input, calls } = fixture( [ native(), native( { touched: 2, timestamp: 0, now: 2 } ),
		native( { touched: 2, timestamp: 0, now: 3 } ), native( { head: 75, parent: revisionId, touched: 3, now: 3 } ) ] );
	const proof = await ( await beforeNativeHistoryToolPublication( page, input ) ).confirm( 75 );
	assert.equal( proof.boundary, '2027-01-01T12:00:02.000Z' );
	assert.equal( proof.advanced, '2027-01-01T12:00:03.000Z' );
	assert.equal( calls.length, 4 );
} );

test( 'refuses changed, historical, foreign or malformed history sources and actors', async t => {
	configure( t );
	const { page, input, calls } = fixture( [] );
	for ( const change of [ { owner: 'Another page' }, { pageId: 0 }, { previousResponse: null },
		{ previousResponse: history( url + '&oldid=74' ) }, { previousResponse: history( url.replace( '&action=history', '' ) ) },
		{ previousResponse: history( url, 'invalid' ) }, { previousResponse: history( url, undefined, 'b'.repeat( 64 ) ) } ] ) {
		await assert.rejects( beforeNativeHistoryToolPublication( page, { ...input, ...change } ) );
	}
	assert.equal( calls.length, 0 );
	for ( const unexpected of [ native( { id: 20 } ), native( { head: 75 } ), native( { user: 'Other User' } ),
		native( { rights: [ 'read' ] } ), native( { identity: 'b'.repeat( 64 ) } ) ] ) {
		const mismatch = fixture( [ unexpected ] );
		await assert.rejects( beforeNativeHistoryToolPublication( mismatch.page, mismatch.input ) );
		assert.equal( mismatch.calls.length, 1 );
	}
	const changed = fixture( [ native(), native( { now: 2, head: 75 } ) ] );
	await assert.rejects( beforeNativeHistoryToolPublication( changed.page, changed.input ), /head changed/ );
	assert.equal( changed.calls.length, 2 );
} );

test( 'refuses an acknowledged native publication without a strictly later timestamp or exact parent', async t => {
	configure( t );
	for ( const result of [ native( { head: 75, parent: revisionId, touched: 1, now: 2 } ),
		native( { head: 75, parent: revisionId - 1, touched: 2, now: 2 } ) ] ) {
		const { page, input, calls } = fixture( [ native(), native( { now: 2 } ), result ] );
		const witness = await beforeNativeHistoryToolPublication( page, input );
		await assert.rejects( witness.confirm( 75 ), /did not advance/ );
		assert.equal( calls.length, 3 );
	}
} );

test( 'nonhosted history files keep their prior workflow without a timestamp request', async t => {
	configure( t, { LAYERS_HISTORY_HOSTED: '0' } );
	const { page, input, calls } = fixture( [] );
	assert.equal( await beforeNativeHistoryToolPublication( page, input ), null );
	assert.equal( calls.length, 0 );
} );
