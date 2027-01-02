/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { target, outcome } = require( '../../tests/e2e/fixtures/diagnose-hosted-native-validator' );

const name = 'layers_m4_history_migrated_12345_1_abcdef123456';
const base = 'http://localhost:8080/' + name;
const env = { CI: 'true', GITHUB_ACTIONS: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_HISTORY_HOSTED: '1',
	LAYERS_HISTORY_SERVER: base, GITHUB_RUN_ID: '12345', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: 'a'.repeat( 40 ),
	LAYERS_HISTORY_BATCH: 'abcdef012345', LAYERS_HISTORY_IDENTITY: 'b'.repeat( 64 ), LAYERS_HISTORY_USERNAME: 'History Editor' };

test( 'the stock diagnostic only admits the existing exact disposable migrated history fixture', () => {
	assert.deepEqual( target( env ), { base, name, digest: env.LAYERS_HISTORY_IDENTITY,
		owner: 'Layers_native_validator_abcdef012345' } );
	for ( const changes of [ { LAYERS_HISTORY_SERVER: 'http://localhost:8080/' }, { GITHUB_RUN_ID: '54321' },
		{ LAYERS_HISTORY_SERVER: base + '?title=Probe' }, { LAYERS_HISTORY_SERVER: base.replace( 'localhost', 'example.org' ) },
		{ LAYERS_HISTORY_SERVER: base.replace( 'migrated', 'shared' ) }, { LAYERS_HISTORY_BATCH: '../../probe' },
		{ LAYERS_E2E_DISPOSABLE: '0' }, { LAYERS_HISTORY_USERNAME: 'Other User' }, { LAYERS_HISTORY_IDENTITY: 'invalid' } ] ) {
		assert.throws( () => target( { ...env, ...changes } ), /fixture refused/ );
	}
} );

const initial = { status: 304, prior: 74, updated: 75, conditional: null, independent: 75,
	validator: 'Fri, 01 Jan 2027 12:00:01 GMT', touched: '2027-01-01T12:00:01Z' };

test( '304 after a real newer revision and the exact independent current document is recorded as stale', () => {
	assert.deepEqual( outcome( initial ), { sameValidatorSecond: true, status: 304,
		displayedRevision: null, outcome: 'not-modified-for-newer-revision' } );
} );

test( 'actual same-second and later-second fresh conditional results remain distinct', () => {
	const passing = { ...initial, status: 200, conditional: 75 };
	assert.equal( outcome( passing ).outcome, 'fresh-same-second' );
	assert.deepEqual( outcome( { ...passing, touched: '2027-01-01T12:00:02Z' } ), {
		sameValidatorSecond: false, status: 200, displayedRevision: 75, outcome: 'fresh-different-second' } );
} );

test( 'an HTTP 200 response can also have a stale revision', () => {
	assert.deepEqual( outcome( { ...initial, status: 200, conditional: 74 } ), { sameValidatorSecond: true,
		status: 200, displayedRevision: 74, outcome: 'stale-conditional-document' } );
} );

test( 'no diagnostic outcome without actual newer and exact independent native revisions', () => {
	for ( const changes of [ { independent: 74 }, { updated: 74 }, { prior: 0 }, { validator: 'invalid' },
		{ status: 429 }, { status: 304, conditional: 75 }, { status: 200, conditional: null } ] ) {
		assert.throws( () => outcome( { ...initial, ...changes } ) );
	}
} );
