#!/usr/bin/env node
/* eslint-env node */
'use strict';

// Check maintained documentation; historical records intentionally retain old paths.
const fs = require( 'fs' );
const path = require( 'path' );
const { execFileSync } = require( 'child_process' );
const root = path.resolve( __dirname, '..' );
const read = ( file ) => fs.readFileSync( path.join( root, file ), 'utf8' ).replace( /\r/g, '' );
const files = [ ...new Set( execFileSync( 'git', [
	'ls-files', '--cached', '--others', '--exclude-standard'
], { cwd: root, encoding: 'utf8' } ).trim().split( '\n' ) ) ];
const errors = [];
const docs = files.filter( ( file ) => /\.(md|mediawiki)$/.test( file ) &&
	!file.startsWith( 'node_modules/' ) && !file.startsWith( 'vendor/' ) );
let currentCount = 0;
let historicalCount = 0;
for ( const file of docs ) {
	const text = read( file );
	if ( file.startsWith( 'docs/archive/' ) || text.includes( '**Historical record:**' ) ||
		[ 'codebase_review.md', 'CHANGELOG.md', 'wiki/Changelog.md',
			'docs/DOCUMENTATION_REVIEW_REPORT.md', 'improvement_plan.md' ].includes( file ) ) {
		historicalCount++;
		continue;
	}
	currentCount++;
	// Examples can contain intentional placeholder paths. Anchor-only links are not checked.
	const prose = text.replace( /```[\s\S]*?```/g, '' )
		.replace( /<syntaxhighlight\b[^>]*>[\s\S]*?<\/syntaxhighlight>/g, '' )
		.replace( /`[^`\n]*`/g, '' );
	for ( const match of prose.matchAll( /!?\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g ) ) {
		const target = match[ 1 ].replace( /^<|>$/g, '' );
		if ( /^(?:[a-z]+:|#|\/)/i.test( target ) ) {
			continue;
		}
		if ( file.startsWith( 'wiki/' ) && target.startsWith( '../' ) ) {
			errors.push( `${ file }: use a full repository URL outside the separate wiki: ${ target }` );
		}
		const clean = decodeURIComponent( target.split( /[?#]/ )[ 0 ] );
		if ( clean && !fs.existsSync( path.resolve( root, path.dirname( file ), clean ) ) ) {
			errors.push( `${ file }: missing local target ${ target }` );
		}
	}
	if ( file.startsWith( 'wiki/' ) ) {
		for ( const match of prose.matchAll( /\[\[([^\]\n]+)\]\]/g ) ) {
			if ( match[ 1 ].includes( ':' ) ) {
				continue;
			}
			const target = match[ 1 ].split( '|' ).pop().split( '#' )[ 0 ].trim().replace( / /g, '-' );
			// File/Slide markup examples are not GitHub wiki page links.
			if ( target.includes( ':' ) ) {
				continue;
			}
			if ( !fs.existsSync( path.join( root, 'wiki', target + '.md' ) ) ) {
				errors.push( `${ file }: missing wiki page ${ target }` );
			}
		}
	}
}
for ( const [ source, mirror ] of [
	[ 'CHANGELOG.md', 'wiki/Changelog.md' ],
	[ 'docs/CURRENT_STATUS.md', 'wiki/Current-Status.md' ]
] ) {
	if ( read( source ) !== read( mirror ) ) {
		errors.push( `${ mirror } differs from ${ source }` );
	}
}
const manifest = JSON.parse( read( 'extension.json' ) );
// OPS-2. Verify the documented values, not just mentions in surrounding prose.
const config = read( 'wiki/Configuration-Reference.md' );
const settings = new Map();
for ( const [ , key, value ] of config.matchAll( /^\| `\$wg(Layers\w+)` \| `([^`]+)` \|/gm ) ) {
	if ( settings.has( key ) ) {
		errors.push( `Duplicate configuration row for ${ key }` );
	}
	settings.set( key, value );
}
for ( const [ name, { value } ] of Object.entries( manifest.config ) ) {
	const expected = name === 'LayersDefaultFonts' ?
		`${ value.length } font names, listed below` : JSON.stringify( value );
	if ( settings.get( name ) !== expected ) {
		errors.push( `Configuration reference: expected $wg${ name } default ${ expected }` );
	}
	settings.delete( name );
}
for ( const key of settings.keys() ) {
	errors.push( `Unknown configuration row for ${ key }` );
}
const fonts = config.match( /^## Fonts\n\n([\s\S]*?)\.\n\n/m );
if ( !fonts || fonts[ 1 ].replace( /\s+/g, ' ' ) !== manifest.config.LayersDefaultFonts.value.join( ', ' ) ) {
	errors.push( 'Default font list differs from the manifest' );
}
const groups = [ 'anon', 'ip', 'subnet', 'newbie', 'user' ];
if ( !config.includes( `| Action | ${ groups.join( ' | ' ) } | Examples |` ) ) {
	errors.push( 'Check quota table column order against the documented groups' );
}
const quotaRows = config.split( '\n' ).filter( ( line ) => line.startsWith( '| `editlayers-' ) );
if ( quotaRows.length !== Object.keys( manifest.RateLimits ).length ) {
	errors.push( 'Unexpected number of quota rows' );
}
for ( const [ key, limits ] of Object.entries( manifest.RateLimits ) ) {
	// Some actions intentionally have no wiki-wide anonymous pool.
	const values = groups.map( ( group ) => limits[ group ]?.[ 0 ] ?? '—' );
	const keys = Object.keys( limits );
	if ( !keys.length || keys.some( ( group ) => !groups.includes( group ) ||
		!Number.isInteger( limits[ group ]?.[ 0 ] ) || limits[ group ][ 1 ] !== 60 ) ||
		!quotaRows.some( ( row ) => row.startsWith( `| \`${ key }\` | ${ values.join( ' | ' ) } | ` ) ) ) {
		errors.push( `Check quota table for ${ key } against extension.json` );
	}
}
// Compare in both directions so retiring a method also requires a documentation update.
const routes = read( 'docs/ACTION_API_INDEX.md' ).split( '\n' )
	.filter( ( line ) => line.startsWith( '| `/' ) )
	.flatMap( ( line ) => {
		const [ , route, methods ] = line.split( '|' );
		return methods.trim().split( ', ' ).map( ( method ) => method + ' ' + route.trim().slice( 1, -1 ) );
	} ).sort();
const expectedRoutes = manifest.RestRoutes.map( ( route ) => route.method + ' ' + route.path ).sort();
if ( routes.join( '\n' ) !== expectedRoutes.join( '\n' ) ) {
	errors.push( `Expected these API index routes: ${ expectedRoutes.join( ', ' ) }` );
}
for ( const name of Object.keys( manifest.APIModules ) ) {
	if ( !read( 'wiki/API-Reference.md' ).includes( '### ' + name + ' ' ) ) {
		errors.push( `API reference omits ${ name }` );
	}
}
for ( const file of docs.filter( ( name ) => name.endsWith( '.mediawiki' ) ) ) {
	const text = read( file );
	for ( const tag of [ 'syntaxhighlight', 'nowiki' ] ) {
		const opening = ( text.match( new RegExp( '<' + tag + '(?:\\s[^>]*)?>', 'g' ) ) || [] ).length;
		const closing = ( text.match( new RegExp( '</' + tag + '>', 'g' ) ) || [] ).length;
		if ( opening !== closing ) {
			errors.push( `${ file }: unbalanced ${ tag } tags` );
		}
	}
}
for ( const column of read( 'sql/tables/layer_sets.sql' ).matchAll( /^\s+(ls_\w+)\s+\w+/gm ) ) {
	if ( !read( 'Mediawiki-layer_sets-table.mediawiki' ).includes( '<code>' + column[ 1 ] + '</code>' ) ) {
		errors.push( `MediaWiki schema reference omits ${ column[ 1 ] }` );
	}
}
if ( errors.length ) {
	console.error( errors.join( '\n' ) );
	process.exitCode = 1;
} else {
	console.log( `Documentation checks passed: ${ currentCount } maintained/policy documents, ${ historicalCount } historical records; mirrors, references and MediaWiki source checks agree.` );
}
