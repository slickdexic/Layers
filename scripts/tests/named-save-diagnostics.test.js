/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { randomBytes } = require( 'node:crypto' );
const { EventEmitter } = require( 'node:events' );
const { namedPost, namedResponse, observeNamedSave } = require( '../../tests/e2e/helpers/named-save-diagnostics' );

const base = 'http://localhost:8080/layers_e2e_legacy_123_1_abcdef123456';
const target = { base, filename: 'Test_image.png', setname: 'j21_abc_123_persist', prefix: 'j21_abc_123' };
function request( { url = base + '/api.php', method = 'POST', contentType = 'application/x-www-form-urlencoded', body = '' } ) {
	return { url: () => url, method: () => method, headers: () => ( { 'content-type': contentType } ), postData: () => body };
}

test( 'named Save failure evidence exposes action and exact scope only, never draft, token or source data', () => {
	const secret = randomBytes( 24 ).toString( 'hex' );
	const body = new URLSearchParams( { action: 'layerssave', filename: 'Test image.png', setname: target.setname,
		data: secret, token: secret, sourcewitness: secret } ).toString();
	const evidence = namedPost( request( { body } ), target );
	assert.deepEqual( evidence, { encoding: 'form', actionInBody: true, actionInQuery: false,
		fileExact: true, setExact: true, status: null, outcome: 'requested' } );
	assert.ok( !JSON.stringify( evidence ).includes( secret ) );
	assert.ok( !JSON.stringify( evidence ).includes( target.setname ) );
	assert.deepEqual( namedResponse( { error: { code: 'ratelimited', info: secret }, data: secret } ), { success: false, error: 'ratelimited' } );
	assert.deepEqual( namedResponse( { error: { code: secret } } ), { success: false, error: 'other' } );
	assert.deepEqual( namedResponse( { layerssave: { success: 1, data: secret } } ), { success: true, error: null } );
} );

test( 'wrong site or method is ignored and unrecognized or unprovable POST scope cannot be mistaken for exact Save', async () => {
	assert.equal( namedPost( request( { url: base.replace( 'localhost', 'other.invalid' ) + '/api.php' } ), target ), null );
	assert.equal( namedPost( request( { method: 'GET' } ), target ), null );
	assert.deepEqual( namedPost( request( { body: 'action=query' } ), target ), { encoding: 'form', other: true } );
	const unproven = namedPost( request( { url: base + '/api.php?action=layerssave', contentType: 'multipart/form-data; boundary=synthetic' } ), target );
	assert.deepEqual( unproven, { encoding: 'multipart', actionInBody: false, actionInQuery: true,
		fileExact: false, setExact: false, status: null, outcome: 'requested' } );
	assert.equal( await observeNamedSave( null, { ...target, base: 'http://foreign.invalid' } ), null );
} );

test( 'only the admitted native reader identity can expose decoded Save and readback evidence', async t => {
	const env = { GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_E2E_READER_HOSTED: '1', LAYERS_LEGACY_SERVER: base };
	const previous = Object.fromEntries( Object.keys( env ).map( key => [ key, process.env[ key ] ] ) );
	Object.assign( process.env, env );
	t.after( () => {
		for ( const [ key, value ] of Object.entries( previous ) ) {
			if ( value === undefined ) { delete process.env[ key ]; } else { process.env[ key ] = value; }
		}
	} );
	const identity = randomBytes( 32 ).toString( 'hex' ), foreign = randomBytes( 32 ).toString( 'hex' );
	for ( const matches of [ false, true ] ) {
		const page = new EventEmitter();
		page.evaluate = async () => ( { available: false } );
		let bodyReads = 0;
		const response = data => ( { headers: () => ( { 'x-layers-e2e-reader-identity': matches ? identity : foreign } ),
			status: () => 200, json: async () => { bodyReads++; return data; } } );
		page.request = { get: async ( url, options ) => {
			assert.equal( url, base + '/api.php' );
			assert.equal( options.maxRedirects, 0 );
			assert.equal( options.params.setname, target.setname );
			return response( { layersinfo: { layerset: { name: target.setname }, named_sets: [ { name: target.setname } ],
				page: 1, sourceIsCurrent: 1, set_revisions: [ {} ] } } );
		} };
		const capture = await observeNamedSave( page, { ...target, identity } );
		const post = request( { body: new URLSearchParams( { action: 'layerssave', filename: target.filename, setname: target.setname } ).toString() } );
		page.emit( 'request', post );
		page.emit( 'response', { ...response( { layerssave: { success: 1 } } ), request: () => post } );
		const receipt = await capture.failure();
		assert.equal( bodyReads, matches ? 2 : 0 );
		assert.equal( receipt.observations[ 0 ].identityExact, matches );
		assert.equal( receipt.observations[ 0 ].outcome, matches ? 'response' : 'identity-refused' );
		assert.equal( receipt.native.identityExact, matches );
		if ( matches ) {
			assert.equal( receipt.native.exactSet, true );
			assert.equal( receipt.native.currentSource, true );
			assert.equal( receipt.native.pageExact, true );
		} else {
			assert.deepEqual( receipt.native, { available: false, identityExact: false, outcome: 'identity-refused' } );
		}
		assert.ok( !JSON.stringify( receipt ).includes( identity ) && !JSON.stringify( receipt ).includes( foreign ) );
		assert.equal( page.listenerCount( 'response' ), 0 );
	}
} );
