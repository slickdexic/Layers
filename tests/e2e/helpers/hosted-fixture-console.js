/* eslint-env node */
'use strict';

/** Public console boundary for fixed hosted fixture commands. */
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const readline = require( 'node:readline' );
const { randomBytes } = require( 'node:crypto' );
const { stripVTControlCharacters } = require( 'node:util' );
const { redact } = require( './hosted-reporting-guard' );

function maskValue( line ) {
	if ( !line.startsWith( '::add-mask::' ) ) {
		return null;
	}
	const match = /^::add-mask::([a-f0-9]{48})$/.exec( line );
	if ( !match ) {
		throw new Error( 'Unexpected hosted fixture mask registration' );
	}
	return match[ 1 ];
}

function register( value ) {
	process.stdout.write( '::add-mask::' + value + '\n' );
}

async function registerMasks() {
	const lines = readline.createInterface( { input: process.stdin, crlfDelay: Infinity } );
	for await ( const line of lines ) {
		const value = maskValue( stripVTControlCharacters( line ) );
		if ( value ) {
			register( value );
		}
	}
}

function privateFile( filename ) {
	const root = fs.realpathSync( process.env.RUNNER_TEMP );
	const actual = fs.realpathSync( filename );
	const relative = path.relative( root, actual );
	if ( !relative || relative === '..' || relative.startsWith( '..' + path.sep ) ||
			path.isAbsolute( relative ) || !fs.lstatSync( filename ).isFile() ) {
		throw new Error( 'Hosted diagnostic must be a private runner file' );
	}
	return actual;
}

function fixtureDiagnostics( text, generated ) {
	// A session value can recur in the same failure outside its HTTP header.
	// Collect long cookie/authentication values before removing header lines.
	const session = [];
	for ( const line of stripVTControlCharacters( text ).split( /\r?\n/ ) ) {
		const cookie = /^\s*(?:-\s*)?(?:cookie|set-cookie)\s*:(.*)$/i.exec( line );
		if ( cookie ) {
			for ( const match of cookie[ 1 ].matchAll( /[a-z0-9_.-]+=([^;\s]+)/gi ) ) {
				const value = match[ 1 ].replace( /^"|"$/g, '' );
				if ( value.length >= 12 ) {
					session.push( value );
				}
			}
		}
		const header = /^\s*(?:-\s*)?(?:authorization|proxy-authorization|x-csrf-token|x-auth-token|x-access-token)\s*:\s*(?:Bearer\s+|Basic\s+)?(\S+)/i.exec( line );
		if ( header && header[ 1 ].length >= 12 ) {
			session.push( header[ 1 ] );
		}
	}

	let body = false;
	const result = [];
	for ( const line of redact( text, [ ...generated, ...session ] ).split( /\r?\n/ ) ) {
		if ( /^\s*(?:Response|Request) (?:body|text)\s*:/i.test( line ) ) {
			body = true;
			result.push( '  [HTTP message body omitted]' );
			continue;
		}
		if ( body ) {
			if ( !/^\s*Call log:/i.test( line ) ) {
				continue;
			}
			body = false;
		}
		// Keep Playwright method/status diagnostics without raw HTTP headers.
		if ( /^\s*-\s*[A-Za-z0-9_-]+\s*:/.test( line ) ) {
			continue;
		}
		const bodyAt = line.search( /\{\s*"(?:error|warnings|query|upload|login|edit|layers[a-z]+)"/i );
		if ( bodyAt >= 0 ) {
			let suffix = '';
			try {
				const data = JSON.parse( line.slice( bodyAt ) );
				if ( /^[a-z0-9_-]{1,80}$/i.test( data.error?.code || '' ) ) {
					suffix = ' code=' + data.error.code;
				}
			} catch ( error ) {
				// Malformed or multi-line response still must not be published.
				body = true;
			}
			result.push( line.slice( 0, bodyAt ) + '[API response omitted' + suffix + ']' );
		} else {
			result.push( line );
		}
	}
	return result.join( '\n' );
}

function serverDiagnostics( filename, generated ) {
	if ( !filename || !fs.existsSync( filename ) ) {
		return '';
	}
	const result = [];
	const text = fs.readFileSync( privateFile( filename ), 'utf8' );
	for ( const line of text.split( /\r?\n/ ) ) {
		const access = /\[(\d{3})\]:\s+(GET|POST|HEAD)\s+([^?\s]+)/.exec( line );
		if ( access ) {
			result.push( 'HTTP ' + access[ 1 ] + ' ' + access[ 2 ] + ' ' + access[ 3 ] );
			continue;
		}
		const error = /\bPHP (?:Fatal error|Parse error|Warning|Notice):\s*.*$/.exec( line );
		if ( error ) {
			result.push( fixtureDiagnostics( error[ 0 ], generated ).slice( 0, 350 ) );
		}
	}
	// Apache access logging omits query strings. Other log files remain
	// private, and only fixed error categories or worker signal numbers
	// leave the disposable runner.
	for ( const log of [ 'layers-apache-error.log', 'layers-fpm.log', 'layers-php-worker.log' ] ) {
		const file = path.join( path.dirname( filename ), log );
		if ( !fs.existsSync( file ) ) {
			continue;
		}
		const categories = [];
		for ( const line of fs.readFileSync( privateFile( file ), 'utf8' ).split( /\r?\n/ ) ) {
			const apache = /\b(AH\d{5}):/.exec( line );
			const signal = /\bchild \d+ exited on signal (\d+)(?:\s+\(SIG[A-Z]+\))?/i.exec( line );
			const error = /\bPHP (Fatal error|Parse error|Warning|Notice):/.exec( line );
			if ( apache ) {
				categories.push( 'Apache error ' + apache[ 1 ] );
			}
			if ( signal ) {
				categories.push( 'PHP-FPM worker exited on signal ' + signal[ 1 ] );
			}
			if ( error ) {
				categories.push( 'Native PHP worker ' + error[ 1 ] );
				if ( /maximum call stack size|stack overflow|maximum native stack size/i.test( line ) ) {
					categories.push( 'Native PHP worker stack exhaustion' );
				}
				const fatalClass = /\bUncaught (Error|TypeError|ValueError|ErrorException|RuntimeException|LogicException|DomainException|ArgumentCountError|ParseError|CompileError|AssertionError):/.exec( line );
				if ( fatalClass ) {
					categories.push( 'Native PHP fatal class ' + fatalClass[ 1 ] );
				}
				const source = /\bin [^\s]+\/mediawiki\/((?:extensions\/Layers\/src|includes|vendor)\/[A-Za-z0-9_./-]+\.php)(?::| on line )(\d+)\b/.exec( line );
				if ( source && path.posix.normalize( source[ 1 ] ) === source[ 1 ] ) {
					categories.push( 'Native PHP fatal source ' + source[ 1 ] + ':' + source[ 2 ] );
				}
			}
		}
		result.push( ...categories.slice( -10 ) );
	}
	return result.length ? '\nNative PHP diagnostic categories (last 20):\n' +
		redact( result.slice( -20 ).join( '\n' ), generated ) + '\n' : '';
}

function publish( filename, serverLog ) {
	const raw = stripVTControlCharacters( fs.readFileSync( privateFile( filename ), 'utf8' ) );
	const generated = [];
	const lines = [];
	for ( const line of raw.split( /\r?\n/ ) ) {
		const value = maskValue( line );
		if ( value ) {
			generated.push( value );
		} else {
			lines.push( line );
		}
	}
	// Register every generated mask before any public diagnostic. The streaming
	// mask-only pass also registers them immediately during fixture provisioning.
	for ( const value of new Set( generated ) ) {
		register( value );
	}
	const diagnostic = fixtureDiagnostics( lines.join( '\n' ), generated ) +
		serverDiagnostics( serverLog, generated );
	// Child output must never be interpreted as GitHub workflow commands.
	const marker = randomBytes( 24 ).toString( 'hex' );
	process.stdout.write( '::stop-commands::' + marker + '\n' );
	process.stdout.write( diagnostic + '\n' );
	process.stdout.write( '::' + marker + '::\n' );
}

( async () => {
	if ( process.argv[ 2 ] === 'register-masks' && process.argv.length === 3 ) {
		await registerMasks();
	} else if ( process.argv[ 2 ] === 'publish' && [ 4, 5 ].includes( process.argv.length ) ) {
		publish( process.argv[ 3 ], process.argv[ 4 ] );
	} else {
		throw new Error( 'Unexpected hosted fixture diagnostic command' );
	}
} )().catch( () => {
	process.stderr.write( 'Hosted fixture diagnostics could not be safely emitted\n' );
	process.exitCode = 1;
} );
