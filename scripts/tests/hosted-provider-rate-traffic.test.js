/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { EventEmitter } = require( 'node:events' );
const { test } = require( 'node:test' );
const { providerRateTraffic } = require( '../../tests/e2e/helpers/hosted-provider-rate-traffic' );

test( 'passive provider rate evidence counts exact synthetic routes and API refusal without private payloads', async ( t ) => {
	const name = 'layers_m44_native_123_1_abcdef123456', owner = 'LayersM44abcdef123456 SOP';
	const base = 'http://localhost:8080/' + name, digest = 'a'.repeat( 64 );
	const environment = { LAYERS_PROVIDER_HOSTED: '1', GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1',
		LAYERS_E2E_CORE: '1.47.2', LAYERS_FIELD_TEST_IDENTITY: digest };
	const original = Object.fromEntries( Object.keys( environment ).map( key => [ key, process.env[ key ] ] ) );
	Object.assign( process.env, environment );
	t.after( () => { for ( const [ key, value ] of Object.entries( original ) ) {
		if ( value === undefined ) { delete process.env[ key ]; } else { process.env[ key ] = value; }
	} } );
	const page = new EventEmitter();
	page.url = () => base + '/index.php?title=' + encodeURIComponent( owner );
	const traffic = providerRateTraffic( page, base, { name, digest }, 'native', owner );
	const secret = 'private-source-token';
	const request = ( url, method = 'GET', body = null ) => ( { url: () => url, method: () => method, postData: () => body } );
	const observe = ( item, status, result = null ) => {
		page.emit( 'request', item );
		page.emit( 'response', { request: () => item, status: () => status, json: async () => result } );
		page.emit( 'requestfinished', item );
	};
	const source = base + '/rest.php/layers/v0/image/creation?sourcekey=' + secret;
	observe( request( source ), 200 );
	observe( request( source ), 429 );
	const saved = request( base + '/rest.php/layers/v0/pdf' );
	page.emit( 'request', saved );
	assert.deepEqual( traffic.savedDeliveryState(), { issued: 1, pending: 1, refused: 0, dropped: 0 } );
	page.emit( 'response', { request: () => saved, status: () => 200 } );
	assert.equal( traffic.savedDeliveryState().pending, 1, 'Response headers do not complete the native capture' );
	page.emit( 'requestfinished', saved );
	assert.deepEqual( traffic.savedDeliveryState(), { issued: 1, pending: 0, refused: 0, dropped: 0 } );
	page.url = () => base + '/index.php?title=Special:EditLayersPage';
	observe( request( base + '/api.php?action=layerspdfcreationread', 'POST', 'action=layerspdfcreationread&sourcekey=' + secret ), 200,
		{ error: { code: 'ratelimited', detail: secret } } );
	observe( request( base + '/api.php', 'POST', 'action=layerspublish&token=' + secret ), 200,
		{ layerspublish: { private: secret } } );
	observe( request( base + '/api.php?action=layersread', 'POST', 'action=layerspublish' ), 200 );
	observe( request( 'http://example.invalid/rest.php/layers/v0/image/creation?sourcekey=' + secret ), 200 );
	observe( request( base + '/rest.php/layers/v0/not-allowed' ), 200 );
	const refused = request( base + '/rest.php/layers/v0/image?binding=' + secret );
	observe( refused, 429 );
	const aborted = request( base + '/rest.php/layers/v0/legacy-source', 'HEAD' );
	page.emit( 'request', aborted );
	page.emit( 'requestfailed', aborted );
	assert.deepEqual( traffic.savedDeliveryState(), { issued: 3, pending: 0, refused: 1, dropped: 0 } );
	const evidence = await traffic.finish();
	assert.equal( evidence.dropped, 0 );
	assert.equal( evidence.observations.length, 7 );
	assert.equal( evidence.observations[ 0 ].target, evidence.observations[ 1 ].target );
	assert.equal( evidence.counts[ 'article|GET|image/creation|429|none' ], 1 );
	assert.equal( evidence.counts[ 'editor|POST|layerspdfcreationread|200|ratelimited' ], 1 );
	assert.equal( evidence.counts[ 'editor|POST|layerspublish|200|module-result' ], 1 );
	assert( !JSON.stringify( evidence ).includes( secret ) && !JSON.stringify( evidence ).includes( base ) );
	assert.equal( page.listenerCount( 'request' ), 0 );
	assert.equal( page.listenerCount( 'requestfinished' ), 0 );
} );

test( 'restored provider passive reader traffic uses only the exact restored event/site and counts real refusals', async ( t ) => {
	const name = 'layers_m44_both_123_1_abcdef123456', owner = 'LayersM44abcdef123456 SOP';
	const base = 'http://localhost:8080/' + name, digest = 'a'.repeat( 64 );
	const identity = { name, digest, core: 'MediaWiki 1.47.2', parser: 'parsoid' };
	const environment = { LAYERS_PROVIDER_HOSTED: '1', GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1',
		GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', LAYERS_E2E_CORE: '1.47.2', LAYERS_E2E_PARSER: 'parsoid',
		LAYERS_PROVIDER_BOTH_SERVER: base, LAYERS_PROVIDER_BOTH_IDENTITY: digest, LAYERS_PROVIDER_BOTH_CARGO: '1',
		LAYERS_PROVIDER_BOTH_FORMS: '1', LAYERS_FIELD_TEST_IDENTITY: 'b'.repeat( 64 ) };
	const original = Object.fromEntries( Object.keys( environment ).map( key => [ key, process.env[ key ] ] ) );
	Object.assign( process.env, environment );
	t.after( () => { for ( const [ key, value ] of Object.entries( original ) ) {
		if ( value === undefined ) { delete process.env[ key ]; } else { process.env[ key ] = value; }
	} } );
	const page = new EventEmitter();
	page.url = () => base + '/index.php?title=' + encodeURIComponent( owner );
	assert.throws( () => providerRateTraffic( page, base, identity, 'both', owner ) );
	assert.throws( () => providerRateTraffic( page, base, { ...identity, digest: 'b'.repeat( 64 ) }, 'both', owner, 'restored' ) );
	assert.throws( () => providerRateTraffic( page, base.replace( '_123_', '_124_' ), identity, 'both', owner, 'restored' ) );
	const traffic = providerRateTraffic( page, base, identity, 'both', owner, 'restored' );
	const denied = { url: () => base + '/rest.php/layers/v0/pdf', method: () => 'GET' };
	page.emit( 'request', denied );
	page.emit( 'response', { request: () => denied, status: () => 429 } );
	page.emit( 'requestfinished', denied );
	assert.deepEqual( traffic.savedDeliveryState(), { issued: 1, pending: 0, refused: 1, dropped: 0 } );
	assert.deepEqual( traffic.savedDeliveryResults(), [ { route: 'pdf', method: 'GET', status: 429, failed: false } ] );
	const evidence = await traffic.finish();
	assert.equal( evidence.counts['article|GET|pdf|429|none'], 1 );
	assert( !JSON.stringify( evidence ).includes( base ) );
} );
