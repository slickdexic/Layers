/* eslint-env node */
/**
 * Public hosted CI reports must retain failures without publishing credentials
 * from Playwright input arguments or API request/response diagnostics.
 */
const fs = require( 'fs' );
const path = require( 'path' );
const { stripVTControlCharacters } = require( 'util' );

const secrets = Object.entries( process.env )
	.filter( ( [ name, value ] ) => /^(?:MW_PASSWORD|LAYERS_[A-Z0-9_]*PASSWORD)$/.test( name ) && value )
	.map( ( [ , value ] ) => value );

function redact( text, additionalSecrets = [] ) {
	text = stripVTControlCharacters( text );
	for ( const value of [ ...secrets, ...additionalSecrets ] ) {
		text = text.split( value ).join( '[redacted credential]' );
	}
	return text
		.replace( /((?:^|\n)\s*(?:-\s*)?(?:cookie|set-cookie|authorization|proxy-authorization|x-csrf-token|x-auth-token|x-access-token)\s*:)[^\r\n]*/gi,
			'$1 [redacted header]' )
		.replace( /((?:[?&]|&amp;)(?:token|lgtoken|csrftoken|wpEditToken|session|lgpassword|password)=)[^&#\s"'<>]+/gi,
			'$1[redacted token]' )
		.replace( /(["'](?:token|lgtoken|csrftoken|wpEditToken|session|cookie|set-cookie|authorization|lgpassword|password)["']\s*:\s*)(["'])(?:\\.|(?!\2)[^\\\r\n])*\2/gi,
			'$1$2[redacted session value]$2' )
		.replace( /\b[a-f0-9]{32,64}\+(?:\\\\|\\)/gi, '[redacted MediaWiki token]' );
}

function errorText( error ) {
	if ( !error ) {
		return;
	}
	for ( const key of [ 'message', 'stack', 'value', 'snippet' ] ) {
		if ( typeof error[ key ] === 'string' ) {
			error[ key ] = redact( error[ key ] );
		}
	}
	errorText( error.cause );
}

function stepText( step ) {
	step.title = redact( step.title );
	errorText( step.error );
	for ( const child of step.steps ) {
		stepText( child );
	}
}

function attachmentText( attachment ) {
	if ( !/^(?:text\/|application\/json(?:;|$))/.test( attachment.contentType ) ) {
		return;
	}
	const original = attachment.body || ( attachment.path && fs.readFileSync( attachment.path ) );
	if ( original ) {
		const text = original.toString( 'utf8' );
		const sanitized = redact( text );
		if ( sanitized !== text ) {
			attachment.body = Buffer.from( sanitized, 'utf8' );
			// Test result directories are independently uploaded. Redact the
			// attached diagnostic there as well as in the report.
			if ( attachment.path ) {
				const realPath = fs.realpathSync( attachment.path );
				const resultRoot = fs.realpathSync( process.env.LAYERS_HOSTED_RESULTS_DIR );
				const relative = path.relative( resultRoot, realPath );
				if ( relative && relative !== '..' && !relative.startsWith( '..' + path.sep ) &&
						!path.isAbsolute( relative ) ) {
					fs.writeFileSync( realPath, attachment.body );
				}
				delete attachment.path;
			}
		}
	}
}

class HostedReportingGuard {
	onError( error ) {
		errorText( error );
	}

	onStepEnd( test, result, step ) {
		stepText( step );
	}

	onTestEnd( test, result ) {
		for ( const error of result.errors ) {
			errorText( error );
		}
		for ( const step of result.steps ) {
			stepText( step );
		}
		for ( const output of [ result.stdout, result.stderr ] ) {
			if ( output.length ) {
				output.splice( 0, output.length, redact( output.join( '' ) ) );
			}
		}
		for ( const attachment of result.attachments ) {
			attachmentText( attachment );
		}
	}

	printsToStdio() {
		return false;
	}
}

module.exports = HostedReportingGuard;
module.exports.redact = redact;

function redactResultFiles( directory ) {
	if ( !fs.existsSync( directory ) ) {
		return;
	}
	for ( const entry of fs.readdirSync( directory, { withFileTypes: true } ) ) {
		const filename = path.join( directory, entry.name );
		if ( entry.isSymbolicLink() ) {
			throw new Error( 'Unexpected symbolic link in hosted test evidence' );
		}
		if ( entry.isDirectory() ) {
			redactResultFiles( filename );
		} else if ( entry.isFile() && /\.(?:json|txt|log|md)$/i.test( entry.name ) ) {
			const text = fs.readFileSync( filename, 'utf8' );
			const sanitized = redact( text );
			if ( sanitized !== text ) {
				fs.writeFileSync( filename, sanitized );
			}
		}
	}
}

if ( require.main === module ) {
	// Reporter output and worker console messages can bypass report callbacks.
	// This console is private until sanitized, including GitHub annotations.
	const consoleText = fs.readFileSync( process.argv[ 2 ], 'utf8' );
	process.stdout.write( redact( consoleText ) );
	// Playwright catches reporter callback errors and continues writing reports.
	// Never publish a report after any reporter may have skipped sanitization.
	if ( /^Error in reporter(?:\s|$)/m.test( stripVTControlCharacters( consoleText ) ) ) {
		process.stderr.write( 'Hosted reporter callback failed; refusing public artifacts\n' );
		process.exitCode = 1;
	} else {
		// Playwright copies attachments. Sanitize the attached copy and original.
		redactResultFiles( process.env.LAYERS_HOSTED_RESULTS_DIR );
		redactResultFiles( path.join( process.env.PLAYWRIGHT_HTML_OUTPUT_DIR, 'data' ) );
	}
}
