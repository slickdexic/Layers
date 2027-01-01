/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { EventEmitter } = require( 'node:events' );
const { randomBytes } = require( 'node:crypto' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { legacyEditorDiagnostics, startNativePhase, failedNativePhase } = require( '../../tests/e2e/helpers/hosted-browser-diagnostics' );

const env = { CI: 'true', GITHUB_ACTIONS: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_E2E_READER_HOSTED: '1' };
const base = 'http://localhost:8080/layers_e2e_legacy_100_1_1a2b3c4d5e6f';

test( 'named editor failure reports only its verified native requests and fixed categories', async () => {
	const page = new EventEmitter();
	page.evaluate = async () => ( { mediaWiki: true, editor: false, canvas: false, modules: { 'ext.layers.editor': 'error' } } );
	const secret = randomBytes( 24 ).toString( 'hex' );
	assert.equal( legacyEditorDiagnostics( page, base, {} ), null );
	assert.throws( () => legacyEditorDiagnostics( page, 'http://localhost:8080/other-site', env ) );
	const capture = legacyEditorDiagnostics( page, base, env );
	const request = ( url, method = 'GET', errorText = '' ) => ( {
		url: () => url, method: () => method, failure: () => ( { errorText } ),
		headers: () => { throw new Error( 'headers must not be read' ); },
		postData: () => { throw new Error( 'request body must not be read' ); }
	} );
	for ( const url of [ base + '/load.php?modules=startup&token=' + secret,
		base + '/load.php?modules=ext.layers.editor&session=' + secret ] ) {
		page.emit( 'response', { request: () => request( url ), status: () => 503 } );
	}
	page.emit( 'requestfailed', request( base + '/api.php?token=' + secret, 'POST', 'net::ERR_CONNECTION_RESET' ) );
	page.emit( 'requestfailed', request( base + '/api.php', 'POST', secret ) );
	page.emit( 'response', { request: () => request( 'http://elsewhere.example/load.php?' + secret ), status: () => 500 } );
	page.emit( 'response', { request: () => request( base + '/unexpected-' + secret ), status: () => 500 } );
	page.emit( 'pageerror', new TypeError( secret ) );
	const result = await capture.report( 'canvas' );
	assert.equal( result.fixture, base );
	assert.equal( result.stage, 'canvas' );
	assert.equal( result.loader.modules[ 'ext.layers.editor' ], 'error' );
	assert.deepEqual( result.requests, [ { category: 'GET /layers_e2e_legacy_100_1_1a2b3c4d5e6f/load.php HTTP 503', occurrences: 2 } ] );
	assert.deepEqual( result.failures.map( item => item.category ), [
		'POST /layers_e2e_legacy_100_1_1a2b3c4d5e6f/api.php net::ERR_CONNECTION_RESET',
		'POST /layers_e2e_legacy_100_1_1a2b3c4d5e6f/api.php other network failure'
	] );
	assert.deepEqual( result.javaScriptErrors, [ { category: 'TypeError', occurrences: 1 } ] );
	for ( const term of [ secret, 'token=', 'session=', 'modules=startup', 'elsewhere.example' ] ) {
		assert( !JSON.stringify( result ).includes( term ) );
	}
	capture.dispose();
	for ( const event of [ 'response', 'requestfailed', 'pageerror' ] ) { assert.equal( page.listenerCount( event ), 0 ); }
} );

test( 'failed native phase counts only its own allowlisted entry failures and worker diagnostics', () => {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-browser-diagnostics-' ) );
	const privateEnv = { ...env, RUNNER_TEMP: root };
	const file = path.join( root, 'phase.json' );
	const secret = randomBytes( 24 ).toString( 'hex' );
	const server = path.join( root, 'layers-server.log' );
	const apache = path.join( root, 'layers-apache-error.log' );
	const fpm = path.join( root, 'layers-fpm.log' );
	const php = path.join( root, 'layers-php-worker.log' );
	try {
		fs.writeFileSync( server, '[500]: GET /api.php\n' );
		fs.writeFileSync( fpm, 'WARNING: child 10 exited on signal 9 (SIGKILL)\n' );
		assert.throws( () => startNativePhase( file, 'named', { ...privateEnv, LAYERS_E2E_DISPOSABLE: '' } ) );
		startNativePhase( file, 'named', privateEnv );
		fs.appendFileSync( server, [
			'[503]: GET /layers_e2e_legacy_100_1_1a2b3c4d5e6f/load.php?token=' + secret,
			'[200]: POST /layers_e2e_legacy_100_1_1a2b3c4d5e6f/api.php?session=' + secret,
			'[500]: GET /layers_' + secret + '/load.php',
			'[403]: GET /unrecognized-php-path-' + secret
		].join( '\n' ) + '\n' );
		fs.writeFileSync( apache, 'AH01067: ' + secret + '\nAH01075: ' + secret + '\n' );
		fs.appendFileSync( fpm, 'WARNING: child 11 exited on signal 11 (SIGSEGV) ' + secret + '\n' );
		fs.writeFileSync( php, 'PHP Fatal error: ' + secret + '\n' );
		assert.throws( () => failedNativePhase( file, 'other', privateEnv ) );
		const summary = failedNativePhase( file, 'named', privateEnv );
		assert.equal( summary.phase, 'named' );
		assert.deepEqual( summary.failedAccess, [ { category: 'HTTP 503 GET /layers_e2e_legacy_100_1_1a2b3c4d5e6f/load.php', occurrences: 1 } ] );
		assert.deepEqual( summary.access, [ { category: 'HTTP 200 POST /layers_e2e_legacy_100_1_1a2b3c4d5e6f/api.php', occurrences: 1 } ] );
		assert.deepEqual( summary.nativeCategories, [
			{ category: 'Apache error AH01067', occurrences: 1 },
			{ category: 'Apache error AH01075', occurrences: 1 },
			{ category: 'PHP-FPM worker exited on signal 11', occurrences: 1 },
			{ category: 'Native PHP worker Fatal error', occurrences: 1 }
		] );
		assert.deepEqual( summary.incompleteLogs, [] );
		assert( !JSON.stringify( summary ).includes( secret ) );
		assert( !JSON.stringify( summary ).includes( 'signal 9' ) );
		assert( !JSON.stringify( summary ).includes( 'HTTP 500' ) );
	} finally {
		for ( const target of [ file, server, apache, fpm, php ] ) { if ( fs.existsSync( target ) ) { fs.unlinkSync( target ); } }
		fs.rmdirSync( root );
	}
} );
