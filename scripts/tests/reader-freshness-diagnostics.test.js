/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { nativeConfig, configSummary, responseSummary, diagnoseFreshness } = require( '../../tests/e2e/helpers/reader-freshness-diagnostics' );

const fieldValue = 'right } \\"';
const fieldKey = JSON.stringify( [ 'surfaceA', 'reading', fieldValue ] );
const fields = [ { drawing: 'surfaceA', name: 'reading', value: fieldValue } ];
const native = { wgRevisionId: 9, wgCurRevisionId: 9, wgLayersDrawingFields: { [ fieldKey ]: true } };
const html = '<html><script>\nRLCONF = ' + JSON.stringify( native ) + ';\nRLSTATE = {"ext.layers":"ready"};\n</script></html>';

test( 'reads the native configuration without interpreting scripts or quoted braces', () => {
	assert.deepEqual( nativeConfig( html ), native );
	assert.deepEqual( nativeConfig( 'RLCONF=' + JSON.stringify( native ) + ';RLSTATE={};' ), native );
} );

test( 'rejects incomplete or malformed native configuration', () => {
	assert.equal( nativeConfig( 'RLCONF={unclosed' ), null );
	assert.equal( nativeConfig( 'RLCONF={"key":undefined};' ), null );
	assert.equal( nativeConfig( '<script>someOtherVariable={};</script>' ), null );
} );

test( 'reports numeric identities and exact expected field matches without exposing content', () => {
	assert.deepEqual( configSummary( native, fields ), {
		configAvailable: true, displayed: 9, latest: 9, fields: { reading: true }
	} );
	assert.deepEqual( configSummary( native, [ { ...fields[ 0 ], value: null } ] ).fields, { reading: false } );
	assert.deepEqual( configSummary( native, [ { ...fields[ 0 ], name: 'absent', value: null } ] ).fields, { absent: true } );
} );

test( 'only includes fixed HTTP cache categories and validator presence', () => {
	const summary = responseSummary( {
		status: () => 304,
		headers: () => ( { 'cache-control': 'private, max-age=0, secret-unknown=redacted', etag: 'private validator' } )
	} );
	assert.deepEqual( summary, { responseAvailable: true, status: 304, cacheCategories: [ 'private', 'max-age=0' ],
		positiveMaxAge: false, etagPresent: true, lastModifiedPresent: false } );
} );

test( 'compares a failed first browser read with only two bounded independent native GETs', async t => {
	const url = 'http://localhost:8080/layers_m44_native_synthetic/index.php?title=Probe';
	const calls = [];
	const initial = { status: () => 200,
		headers: () => ( { 'cache-control': 'private, max-age=0', 'last-modified': 'private time' } ),
		request: () => ( { headers: () => ( { 'if-modified-since': 'private time' } ) } ), fromServiceWorker: () => false };
	const page = { url: () => url, evaluate: async () => ( { ...native, wgRevisionId: 8, wgCurRevisionId: 8 } ), request: {
		get: async ( target, options ) => {
			calls.push( { target, options } );
			return target === url ? { ok: () => true, url: () => url, status: () => 200,
				headers: () => ( { 'cache-control': 'private, no-cache' } ), body: async () => Buffer.from( html ) } :
				{ ok: () => true, json: async () => ( { query: { pages: [ { revisions: [ { revid: 9 } ] } ] } } ) };
		}
	} };
	const previous = process.env.LAYERS_E2E_DISPOSABLE;
	process.env.LAYERS_E2E_DISPOSABLE = '1';
	t.after( () => {
		if ( previous === undefined ) { delete process.env.LAYERS_E2E_DISPOSABLE; }
		else { process.env.LAYERS_E2E_DISPOSABLE = previous; }
	} );
	const logs = [];
	t.mock.method( console, 'log', value => logs.push( value ) );
	await diagnoseFreshness( page, initial, { revisionId: 9, fields } );
	assert.equal( calls.length, 2 );
	assert( calls.every( call => call.options.timeout === 6000 && call.options.maxRedirects === 0 ) );
	assert.equal( calls[ 0 ].target, url );
	assert.deepEqual( calls[ 0 ].options.headers, { 'Cache-Control': 'no-cache' } );
	assert.equal( calls[ 1 ].target, new URL( './api.php', url ).href );
	assert.equal( calls[ 1 ].options.params.action, 'query' );
	assert.equal( logs.length, 1 );
	const proof = JSON.parse( logs[ 0 ] );
	assert.equal( proof.browser.displayed, 8 );
	assert.equal( proof.independentConfig.displayed, 9 );
	assert.equal( proof.apiLatestRevision, 9 );
	assert.equal( proof.firstResponse.conditionalRequest, true );
	for ( const value of [ 'private time', fieldKey, url, 'Probe' ] ) {
		assert( !logs[ 0 ].includes( value ) );
	}

	page.url = () => 'http://localhost:8080/other-wiki/index.php?title=Probe';
	await diagnoseFreshness( page, initial, { revisionId: 9, fields } );
	assert.equal( calls.length, 2 );
	assert.deepEqual( JSON.parse( logs[ 1 ] ), { diagnostic: 'provider-freshness', expected: { displayed: 9, latest: 9 },
		unavailable: true } );
} );

for ( const [ key, lane, prefix ] of [ [ 'inline', 'migrated', 'LAYERS_HISTORY_' ], [ 'journey', 'shared', 'LAYERS_HISTORY_SHARED_' ] ] ) {
	test( 'history freshness independently identifies only the exact ' + key + ' fixture and native revision', async t => {
		const batch = 'abcdef123456';
		const base = 'http://localhost:8080/layers_m4_history_' + lane + '_123456_1_abcdef123456';
		const owner = 'Layers_browser_acceptance_' + batch + '_' + key;
		const url = base + '/index.php?title=' + owner;
		const history = { key, base, owner, pageId: 12 };
		const digest = 'a'.repeat( 64 );
		const env = { GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_HISTORY_HOSTED: '1',
			LAYERS_HISTORY_BATCH: batch, [ prefix + 'SERVER' ]: base, [ prefix + 'IDENTITY' ]: digest };
		const previous = Object.fromEntries( Object.keys( env ).map( name => [ name, process.env[ name ] ] ) );
		Object.assign( process.env, env );
		t.after( () => {
			for ( const [ name, value ] of Object.entries( previous ) ) {
				if ( value === undefined ) { delete process.env[ name ]; } else { process.env[ name ] = value; }
			}
		} );
		const calls = [];
		const logs = [];
		t.mock.method( console, 'log', value => logs.push( value ) );
		let documentIdentity = digest;
		let queryPageId = 12;
		const page = { url: () => url, evaluate: async () => ( { wgArticleId: 12, wgRevisionId: 48, wgCurRevisionId: 48 } ), request: {
			get: async ( target, options ) => {
				calls.push( { target, options } );
				if ( target === url ) {
					return { ok: () => true, status: () => 200, url: () => url,
						headers: () => ( { 'x-layers-e2e-history-identity': documentIdentity } ),
						body: async () => Buffer.from( 'RLCONF={"wgArticleId":12,"wgRevisionId":49,"wgCurRevisionId":49};' ) };
				}
				return { ok: () => true, headers: () => ( { 'x-layers-e2e-history-identity': digest, 'content-type': 'application/json' } ),
					json: async () => ( { query: { pages: [ { title: owner.replaceAll( '_', ' ' ), pageid: queryPageId,
						revisions: [ { revid: 49 } ] } ] } } ) };
			}
		} };
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 2 );
		assert( calls.every( call => call.options.timeout === 6000 && call.options.maxRedirects === 0 ) );
		const proof = JSON.parse( logs.at( -1 ) );
		assert.equal( proof.diagnostic, 'history-freshness' );
		assert.equal( proof.browser.displayed, 48 );
		assert.equal( proof.independentConfig.displayed, 49 );
		assert.equal( proof.apiLatestRevision, 49 );
		assert.equal( proof.nativeIdentityExact, true );
		assert.deepEqual( [ proof.expectedPageId, proof.browserPageId, proof.independentPageId, proof.apiPageId ], [ 12, 12, 12, 12 ] );
		for ( const sensitive of [ digest, base, owner ] ) { assert( !logs.at( -1 ).includes( sensitive ) ); }

		await diagnoseFreshness( page, null, { revisionId: 49, history: { ...history, owner: owner + '_other' } } );
		assert.equal( calls.length, 2 );
		assert.equal( JSON.parse( logs.at( -1 ) ).unavailable, true );

		documentIdentity = 'b'.repeat( 64 );
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 3 );
		assert.equal( JSON.parse( logs.at( -1 ) ).unavailable, true );

		documentIdentity = digest;
		queryPageId = 99;
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 5 );
		assert.equal( JSON.parse( logs.at( -1 ) ).nativeIdentityExact, false );
		assert.equal( JSON.parse( logs.at( -1 ) ).apiLatestRevision, null );
	} );
}
