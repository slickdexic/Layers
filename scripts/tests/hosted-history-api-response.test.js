/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { test } = require( 'node:test' );
const { historyApiJson } = require( '../../tests/e2e/helpers/history-fixture' );

function response( ok, status, contentType, json ) {
	return { ok: () => ok, status: () => status, headers: () => ( { 'content-type': contentType } ), json };
}

test( 'native HTTP failure and non-JSON response stop before parsing a message body', async () => {
	let calls = 0;
	const parse = () => { calls++; };
	await assert.rejects( historyApiJson( response( false, 503, 'text/html', parse ), 'layerspublish' ),
		/action=layerspublish HTTP status 503/ );
	await assert.rejects( historyApiJson( response( true, 200, 'text/html', parse ), 'query' ),
		/action=query expected a JSON response/ );
	assert.equal( calls, 0 );
} );

test( 'ordinary structured MediaWiki refusals remain available and invalid JSON gives a safe error', async () => {
	const refusal = { error: { code: 'layers-revision-conflict' } };
	assert.deepEqual( await historyApiJson( response( true, 200, 'application/json; charset=utf-8', () => refusal ), 'layerspublish' ),
		refusal );
	await assert.rejects( historyApiJson( response( true, 200, 'application/json', () => {
		throw new Error( 'Private response body' );
	} ), 'query' ), /action=query returned invalid JSON/ );
} );

test( 'only hosted history uses default sequence for the independent serial-owner cases', () => {
	const directory = path.resolve( __dirname, '../../tests/e2e' );
	const adoption = fs.readFileSync( path.join( directory, 'page-owned-adoption.spec.js' ), 'utf8' );
	const binding = fs.readFileSync( path.join( directory, 'page-owned-binding.spec.js' ), 'utf8' );
	for ( const source of [ adoption, binding ] ) {
		assert( source.includes( "test.describe.configure( { mode: hosted ? 'default' : 'serial' } )" ) );
		for ( const guard of [ "CI === 'true'", "GITHUB_ACTIONS === 'true'",
			"LAYERS_E2E_DISPOSABLE === '1'", "LAYERS_HISTORY_HOSTED === '1'" ] ) {
			assert( source.includes( guard ) );
		}
	}
	assert( adoption.includes( "adoptionFixture( context, 'adopt' )" ) );
	assert( adoption.includes( "adoptionFixture( context, 'confirm' )" ) );
	assert( binding.includes( "historyFixture( context, 'inline' )" ) );
	assert( binding.includes( "historyFixture( context, 'bound' )" ) );
} );
