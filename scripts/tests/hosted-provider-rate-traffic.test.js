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
	const stop = providerRateTraffic( page, base, { name, digest }, 'native', owner );
	const secret = 'private-source-token';
	const request = ( url, method = 'GET', body = null ) => ( { url: () => url, method: () => method, postData: () => body } );
	const observe = ( item, status, result = null ) => {
		page.emit( 'request', item );
		page.emit( 'response', { request: () => item, status: () => status, json: async () => result } );
	};
	const source = base + '/rest.php/layers/v0/image/creation?sourcekey=' + secret;
	observe( request( source ), 200 );
	observe( request( source ), 429 );
	observe( request( base + '/rest.php/layers/v0/pdf' ), 200 );
	page.url = () => base + '/index.php?title=Special:EditLayersPage';
	observe( request( base + '/api.php?action=layerspdfcreationread', 'POST', 'action=layerspdfcreationread&sourcekey=' + secret ), 200,
		{ error: { code: 'ratelimited', detail: secret } } );
	observe( request( base + '/api.php', 'POST', 'action=layerspublish&token=' + secret ), 200,
		{ layerspublish: { private: secret } } );
	observe( request( base + '/api.php?action=layersread', 'POST', 'action=layerspublish' ), 200 );
	observe( request( 'http://example.invalid/rest.php/layers/v0/image/creation?sourcekey=' + secret ), 200 );
	observe( request( base + '/rest.php/layers/v0/not-allowed' ), 200 );
	const evidence = await stop();
	assert.equal( evidence.dropped, 0 );
	assert.equal( evidence.observations.length, 5 );
	assert.equal( evidence.observations[ 0 ].target, evidence.observations[ 1 ].target );
	assert.equal( evidence.counts[ 'article|GET|image/creation|429|none' ], 1 );
	assert.equal( evidence.counts[ 'editor|POST|layerspdfcreationread|200|ratelimited' ], 1 );
	assert.equal( evidence.counts[ 'editor|POST|layerspublish|200|module-result' ], 1 );
	assert( !JSON.stringify( evidence ).includes( secret ) && !JSON.stringify( evidence ).includes( base ) );
	assert.equal( page.listenerCount( 'request' ), 0 );
} );
