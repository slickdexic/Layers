/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { beforeNativeSourceMutation } = require( '../../tests/e2e/helpers/native-source-second' );

const name = 'layers_m44_native_12345_1_abcdef123456';
const base = 'http://localhost:8080/' + name;
const digest = 'a'.repeat( 64 );
const owner = 'LayersM44abcdef123456 SOP';
const actor = 'Provider Test Editor';
const pageId = 12, revisionId = 31;
const date = second => '2027-01-01T12:00:' + String( second ).padStart( 2, '0' ) + 'Z';
const url = base + '/index.php?title=' + encodeURIComponent( owner );
const env = {
	CI: 'true', GITHUB_ACTIONS: 'true', LAYERS_PROVIDER_HOSTED: '1', LAYERS_E2E_DISPOSABLE: '1',
	LAYERS_E2E_CORE: '1.47.2', LAYERS_E2E_PARSER: 'parsoid', GITHUB_RUN_ID: '12345', GITHUB_RUN_ATTEMPT: '1',
	LAYERS_FIELD_TEST_SERVER: base, LAYERS_FIELD_TEST_LANE: 'native',
	LAYERS_FIELD_TEST_USER: actor, LAYERS_FIELD_TEST_IDENTITY: digest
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

function article( path = url, validator = 'Fri, 01 Jan 2027 12:00:01 GMT', identity = digest ) {
	return {
		url: () => path, ok: () => true, request: () => ( { method: () => 'GET' } ),
		headers: () => ( { 'x-layers-e2e-provider-identity': identity, ...( validator ? { 'last-modified': validator } : {} ) } )
	};
}

function native( { head = revisionId, parent = 30, touched = 0, timestamp = touched, now = 1, user = actor,
	identity = digest, id = pageId } = {} ) {
	return { ok: () => true, headers: () => ( { 'content-type': 'application/json; charset=utf-8',
		'x-layers-e2e-provider-identity': identity } ),
	json: async () => ( { curtimestamp: date( now ), continue: { rvcontinue: 'older revision' },
		query: { general: { wikiid: name, scriptpath: '/' + name, generator: 'MediaWiki 1.47.2',
			layerspagehistorymigrated: true }, userinfo: { id: 9, name: user, rights: [ 'read', 'edit', 'editlayers' ] },
		pages: [ { pageid: id, title: owner, touched: date( touched ), revisions: [ {
			revid: head, parentid: parent, timestamp: date( timestamp )
		} ] } ] } } ) };
}

function fixture( responses, previousResponse = article() ) {
	const calls = [];
	const page = { request: { get: async ( target, options ) => {
		calls.push( { target, options } );
		assert( responses.length, 'Unexpected native request' );
		return responses.shift();
	}, post: async () => { throw new Error( 'The witness must not mutate native state' ); } } };
	return { page, calls, input: { base, owner, pageId, revisionId, previousResponse } };
}

test( 'a distinct native second precedes the single acknowledged source edit, with exact owner and head', async t => {
	configure( t );
	const { page, input, calls } = fixture( [ native(), native( { now: 2 } ),
		native( { head: 32, parent: revisionId, touched: 2, now: 2 } ) ] );
	const witness = await beforeNativeSourceMutation( page, input );
	assert.deepEqual( await witness.confirm( 32 ), { nativeIdentityExact: true, pageId, previousRevision: 31, revision: 32,
		previousValidatorPresent: true, boundary: '2027-01-01T12:00:01.000Z', advanced: '2027-01-01T12:00:02.000Z',
		revisionTimestamp: '2027-01-01T12:00:02.000Z', touched: '2027-01-01T12:00:02.000Z' } );
	assert.equal( calls.length, 3 );
	for ( const call of calls ) {
		assert.equal( call.target, base + '/api.php' );
		assert.equal( call.options.maxRedirects, 0 );
		assert.ok( call.options.timeout > 0 && call.options.timeout <= 4000 );
		assert.equal( call.options.params.action, 'query' );
		assert.equal( call.options.params.titles, owner );
		assert.equal( call.options.params.rvlimit, 1 );
	}
} );

test( 'previous native article validator may be absent, but the exact native timestamps remain required', async t => {
	configure( t );
	const { page, input } = fixture( [ native(), native( { now: 2 } ),
		native( { head: 32, parent: revisionId, touched: 2, now: 2 } ) ], article( url, null ) );
	const witness = await beforeNativeSourceMutation( page, input );
	assert.equal( ( await witness.confirm( 32 ) ).previousValidatorPresent, false );
} );

test( 'a deferred owner touch on the same head requires a further later native second', async t => {
	configure( t );
	const { page, input, calls } = fixture( [ native(), native( { touched: 2, timestamp: 0, now: 2 } ),
		native( { touched: 2, timestamp: 0, now: 3 } ), native( { head: 32, parent: revisionId, touched: 3, now: 3 } ) ] );
	const proof = await ( await beforeNativeSourceMutation( page, input ) ).confirm( 32 );
	assert.equal( proof.boundary, '2027-01-01T12:00:02.000Z' );
	assert.equal( proof.advanced, '2027-01-01T12:00:03.000Z' );
	assert.equal( calls.length, 4 );
} );

test( 'refuses foreign, historical, invalid or changed fixtures without retry or native mutation', async t => {
	configure( t );
	const { page, input, calls } = fixture( [] );
	for ( const change of [ { owner: 'Another page' }, { pageId: 0 }, { previousResponse: null },
		{ previousResponse: article( url + '&oldid=31' ) }, { previousResponse: article( url, 'invalid' ) },
		{ previousResponse: article( url, undefined, 'b'.repeat( 64 ) ) } ] ) {
		await assert.rejects( beforeNativeSourceMutation( page, { ...input, ...change } ) );
	}
	assert.equal( calls.length, 0 );
	for ( const unexpected of [ native( { id: 20 } ), native( { head: 32 } ), native( { user: 'Other User' } ),
		native( { identity: 'b'.repeat( 64 ) } ) ] ) {
		const mismatch = fixture( [ unexpected ] );
		await assert.rejects( beforeNativeSourceMutation( mismatch.page, mismatch.input ) );
		assert.equal( mismatch.calls.length, 1 );
	}
	const changed = fixture( [ native(), native( { now: 2, head: 32 } ) ] );
	await assert.rejects( beforeNativeSourceMutation( changed.page, changed.input ), /head changed/ );
	assert.equal( changed.calls.length, 2 );
} );

test( 'refuses an acknowledged mutation whose revision or touched timestamp did not advance', async t => {
	configure( t );
	const { page, input, calls } = fixture( [ native(), native( { now: 2 } ),
		native( { head: 32, parent: revisionId, touched: 1, now: 2 } ) ] );
	const witness = await beforeNativeSourceMutation( page, input );
	await assert.rejects( witness.confirm( 32 ), /did not advance/ );
	assert.equal( calls.length, 3 );
} );

test( 'nonhosted fixtures keep their existing workflow without any diagnostic request', async t => {
	configure( t, { LAYERS_PROVIDER_HOSTED: '0' } );
	const { page, input, calls } = fixture( [] );
	assert.equal( await beforeNativeSourceMutation( page, input ), null );
	assert.equal( calls.length, 0 );
} );
