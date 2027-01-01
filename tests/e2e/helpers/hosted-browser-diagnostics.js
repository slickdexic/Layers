/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { verifyAddress } = require( './hosted-reader-site' );

const fixtureName = '(?:(?:layers_e2e_(?:legacy|a11y_pre|a11y_post)|layers_m4_(?:history_(?:migrated|shared|copy)|scoped|cargo|search)|' +
	'layers_m44_(?:native|rate|archive|both|cargoonly))_\\d+_\\d+_[a-f0-9]{12}|layers_m4_mig\\d+_(?:shown|bare|migration)\\d+_[a-f0-9]{12})';
const entryPattern = new RegExp( '^/(?:' + fixtureName + '/)?(?:index|api|load|rest|thumb|img_auth|opensearch_desc)\\.php(?=/|$)' );
const logNames = { access: 'layers-server.log', apache: 'layers-apache-error.log',
	fpm: 'layers-fpm.log', php: 'layers-php-worker.log' };
const networkErrors = [ 'net::ERR_ABORTED', 'net::ERR_CONNECTION_RESET', 'net::ERR_CONNECTION_REFUSED',
	'net::ERR_CONNECTION_CLOSED', 'net::ERR_EMPTY_RESPONSE', 'net::ERR_HTTP_RESPONSE_CODE_FAILURE', 'net::ERR_TIMED_OUT' ];
const hosted = env => env.CI === 'true' && env.GITHUB_ACTIONS === 'true' && env.LAYERS_E2E_DISPOSABLE === '1';
const count = ( records, key ) => records.set( key, ( records.get( key ) || 0 ) + 1 );
const counts = records => Array.from( records, ( [ category, occurrences ] ) => ( { category, occurrences } ) )
	.sort( ( first, second ) => second.occurrences - first.occurrences ).slice( 0, 40 );

/** Capture only native entry-point categories at the already verified named fixture. */
function legacyEditorDiagnostics( page, base, env = process.env ) {
	if ( !hosted( env ) || env.LAYERS_E2E_READER_HOSTED !== '1' ) { return null; }
	const name = verifyAddress( 'named', base );
	const site = new URL( base ), requests = new Map(), failures = new Map(), errors = new Map();
	const requestCategory = request => {
		let url;
		try { url = new URL( request.url() ); } catch { return null; }
		if ( url.origin !== site.origin || url.username || url.password ||
			!url.pathname.startsWith( '/' + name + '/' ) || ![ 'GET', 'POST', 'HEAD' ].includes( request.method() ) ) {
			return null;
		}
		const entry = entryPattern.exec( url.pathname );
		return entry ? request.method() + ' ' + entry[ 0 ] : null;
	};
	const response = event => {
		const category = requestCategory( event.request() );
		const status = event.status();
		if ( category && Number.isInteger( status ) && status >= 100 && status <= 599 ) {
			count( requests, category + ' HTTP ' + status );
		}
	};
	const requestFailed = event => {
		const category = requestCategory( event );
		if ( category ) {
			const error = event.failure()?.errorText;
			count( failures, category + ' ' + ( networkErrors.includes( error ) ? error : 'other network failure' ) );
		}
	};
	const pageError = event => count( errors, [ 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'Error' ].includes( event.name ) ?
		event.name : 'other JavaScript error' );
	const listeners = { response, requestfailed: requestFailed, pageerror: pageError };
	for ( const [ event, listener ] of Object.entries( listeners ) ) { page.on( event, listener ); }
	return {
		async report( stage ) {
			assert( [ 'navigation', 'canvas', 'save', 'settle' ].includes( stage ) );
			let loader;
			try {
				loader = await page.evaluate( () => {
					const states = [ 'registered', 'loading', 'loaded', 'executing', 'ready', 'error', 'missing' ];
					const modules = [ 'startup', 'mediawiki.base', 'mediawiki.api', 'ext.layers.shared', 'ext.layers.editor' ];
					const state = name => {
						const value = window.mw?.loader?.getState?.( name );
						return states.includes( value ) ? value : 'unavailable';
					};
					return { readyState: document.readyState, mediaWiki: Boolean( window.mw ),
						editor: Boolean( window.layersEditorInstance ), canvas: Boolean( document.querySelector( '.layers-canvas' ) ),
						modules: Object.fromEntries( modules.map( module => [ module, state( module ) ] ) ) };
				} );
			} catch { loader = { unavailable: true }; }
			return { fixture: site.origin + '/' + name, stage, loader, requests: counts( requests ),
				failures: counts( failures ), javaScriptErrors: counts( errors ) };
		},
		dispose() {
			for ( const [ event, listener ] of Object.entries( listeners ) ) { page.off( event, listener ); }
		}
	};
}

function privateLocation( filename, env ) {
	assert( hosted( env ), 'Native diagnostics require a disposable hosted browser run' );
	const root = fs.realpathSync( env.RUNNER_TEMP );
	const target = path.resolve( filename );
	const relative = path.relative( root, target );
	assert( relative && !relative.startsWith( '..' ) && !path.isAbsolute( relative ) );
	assert.equal( fs.realpathSync( path.dirname( target ) ), path.dirname( target ) );
	return { root, target };
}

function logSize( filename ) {
	if ( !fs.existsSync( filename ) ) { return 0; }
	const stat = fs.lstatSync( filename );
	assert( stat.isFile() );
	return stat.size;
}

/** Record private byte offsets, so a later failure reports only this selected phase. */
function startNativePhase( filename, phase, env = process.env ) {
	assert.match( phase, /^[a-z0-9-]+$/ );
	const { root, target } = privateLocation( filename, env );
	const offsets = Object.fromEntries( Object.entries( logNames ).map( ( [ name, file ] ) => [ name, logSize( path.join( root, file ) ) ] ) );
	fs.writeFileSync( target, JSON.stringify( { phase, offsets } ), { flag: 'wx', mode: 0o600 } );
}

function logDelta( filename, start ) {
	assert( Number.isSafeInteger( start ) && start >= 0 );
	const end = logSize( filename );
	const initial = start <= end ? start : 0;
	const offset = Math.max( initial, end - 262144 );
	const incomplete = start > end || offset > initial;
	if ( offset === end ) { return { text: '', incomplete }; }
	const file = fs.openSync( filename, 'r' );
	try {
		const buffer = Buffer.alloc( end - offset );
		return { text: buffer.toString( 'utf8', 0, fs.readSync( file, buffer, 0, buffer.length, offset ) ), incomplete };
	} finally { fs.closeSync( file ); }
}

/** Retain fixed native diagnostic categories only, never a raw server log line. */
function failedNativePhase( filename, phase, env = process.env ) {
	assert.match( phase, /^[a-z0-9-]+$/ );
	const { root, target } = privateLocation( filename, env );
	assert( fs.lstatSync( target ).isFile() );
	const witness = JSON.parse( fs.readFileSync( target, 'utf8' ) );
	assert.equal( witness.phase, phase );
	const records = new Map(), accessCounts = new Map(), failedAccess = new Map(), incompleteLogs = [];
	for ( const [ name, file ] of Object.entries( logNames ) ) {
		const delta = logDelta( path.join( root, file ), witness.offsets[ name ] );
		if ( delta.incomplete ) { incompleteLogs.push( name ); }
		for ( const line of delta.text.split( /\r?\n/ ) ) {
			if ( name === 'access' ) {
				const access = /\[(\d{3})\]:\s+(GET|POST|HEAD)\s+([^?\s]+)/.exec( line );
				const entry = access && entryPattern.exec( access[ 3 ] );
				if ( entry ) {
					const category = 'HTTP ' + access[ 1 ] + ' ' + access[ 2 ] + ' ' + entry[ 0 ];
					count( Number( access[ 1 ] ) >= 400 ? failedAccess : accessCounts, category );
				}
			} else if ( name === 'apache' ) {
				const error = /\b(AH\d{5}):/.exec( line );
				if ( error ) { count( records, 'Apache error ' + error[ 1 ] ); }
			} else if ( name === 'fpm' ) {
				const signal = /\bchild \d+ exited on signal (\d+)(?:\s|$)/i.exec( line );
				if ( signal && [ 4, 6, 7, 9, 11, 15, 24, 25, 31 ].includes( Number( signal[ 1 ] ) ) ) {
					count( records, 'PHP-FPM worker exited on signal ' + signal[ 1 ] );
				}
			} else {
				const error = /\bPHP (Fatal error|Parse error|Warning|Notice):/.exec( line );
				if ( error ) { count( records, 'Native PHP worker ' + error[ 1 ] ); }
			}
		}
	}
	return { phase, failedAccess: counts( failedAccess ), access: counts( accessCounts ),
		nativeCategories: counts( records ), incompleteLogs };
}

if ( require.main === module ) {
	try {
		const [ command, filename, phase ] = process.argv.slice( 2 );
		assert.equal( process.argv.length, 5 );
		if ( command === 'start' ) { startNativePhase( filename, phase ); }
		else if ( command === 'failure' ) { console.log( JSON.stringify( failedNativePhase( filename, phase ) ) ); }
		else { throw new Error( 'Invalid native browser diagnostics command' ); }
	} catch {
		console.error( 'Hosted selected-phase native diagnostics unavailable' );
		process.exitCode = 1;
	}
}

module.exports = { legacyEditorDiagnostics, startNativePhase, failedNativePhase };
