/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { createHash, randomBytes } = require( 'node:crypto' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { spawnSync } = require( 'node:child_process' );
const { lanes, verifyAddress, authenticatedActor, namedWitness, mediaWitness, ownerWitness } =
	require( '../../tests/e2e/helpers/hosted-reader-site' );

const base = 'http://localhost:8080/';
const names = {
	named: 'layers_e2e_legacy_100_1_1a2b3c4d5e6f',
	'a11y-pre': 'layers_e2e_a11y_pre_100_1_1a2b3c4d5e6f',
	'a11y-post': 'layers_e2e_a11y_post_100_1_1a2b3c4d5e6f',
	scoped: 'layers_m4_scoped_100_1_1a2b3c4d5e6f'
};

test( 'reader fixture addresses bind the exact lane, root, port and generated name', () => {
	for ( const [ lane, name ] of Object.entries( names ) ) {
		assert.equal( verifyAddress( lane, base + name ), name );
		for ( const invalid of [
			base, base + name + '/', base + name + '?x=1', base + name + '#x',
			'http://localhost:8081/' + name, 'https://localhost:8080/' + name,
			'http://outside.example:8080/' + name, 'http://user@localhost:8080/' + name,
			...Object.entries( names ).filter( ( [ other ] ) => lane !== other ).map( ( [ , otherName ] ) => base + otherName )
		] ) {
			assert.throws( () => verifyAddress( lane, invalid ) );
		}
		assert.equal( typeof lanes[ lane ].migrated, 'boolean' );
	}
	assert.throws( () => verifyAddress( 'unknown', base + names.named ) );
} );

const actor = {
	name: 'Fixture Reader Editor', id: 2, rights: [ 'read', 'edit', 'createpage', 'upload', 'editlayers' ],
	groups: [ '*', 'user' ]
};
const loginInfo = result => async fields => {
	assert.deepEqual( fields, { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } );
	return { query: { userinfo: result } };
};

test( 'ordinary reader editor rights and identity refuse administrative or wrong actors', async () => {
	assert.deepEqual( await authenticatedActor( loginInfo( actor ), actor.name, actor.id ), {
		...actor, rights: actor.rights.slice().sort(), groups: actor.groups.slice().sort()
	} );
	for ( const changed of [
		{ name: 'Other' }, { id: 0 }, { id: 3 }, { groups: [ '*', 'user', 'sysop' ] },
		{ rights: actor.rights.filter( right => right !== 'editlayers' ) },
		... [ 'layers-admin', 'userrights', 'rollback' ].map( right => ( { rights: [ ...actor.rights, right ] } ) )
	] ) {
		await assert.rejects( authenticatedActor( loginInfo( { ...actor, ...changed } ), actor.name, actor.id ) );
	}
} );

function namedApi( changes = {} ) {
	return async fields => {
		const named = [ { name: 'Witness' }, { name: '001' } ];
		if ( changes.extra ) {
			named.push( { name: 'Unexpected' } );
		}
		const id = fields.setname === '001' ? 10 : 11;
		return { layersinfo: {
			named_sets: named,
			layerset: { name: fields.setname, id },
			set_revisions: [ { ls_id: changes.wrongRevision ? 12 : id },
				...( changes.extraRevision ? [ { ls_id: 13 } ] : [] ) ]
		} };
	};
}

test( 'legacy set cleanup evidence protects every exact seed identity and its original revision', async () => {
	const receipt = await namedWitness( namedApi() );
	assert.deepEqual( receipt.inventory.map( row => row.name ), [ '001', 'Witness' ] );
	assert.deepEqual( receipt.states.map( row => row.layerset.id ), [ 10, 11 ] );
	for ( const change of [ { extra: true }, { wrongRevision: true }, { extraRevision: true } ] ) {
		await assert.rejects( namedWitness( namedApi( change ) ) );
	}
} );

test( 'media evidence validates native local upload path, dimensions, bytes and source identity', async t => {
	const bytes = Buffer.from( 'synthetic source witness' );
	const site = base + names.named;
	const info = {
		width: 800, height: 600, mime: 'image/png', size: bytes.length,
		sha1: createHash( 'sha1' ).update( bytes ).digest( 'hex' ),
		url: site + '/images/a/ab/Test_image.png'
	};
	t.mock.method( global, 'fetch', async ( url, options ) => {
		assert.equal( url.href, info.url );
		assert.equal( options.redirect, 'error' );
		return { ok: true, arrayBuffer: async () => bytes };
	} );
	const api = ( overrides = {}, imageOverrides = {} ) => async () => ( {
		query: { pages: [ { pageid: 3, imagerepository: 'local', imageinfo: [ { ...info, ...imageOverrides } ],
			revisions: [ { revid: 7 } ], ...overrides } ] }
	} );
	const result = await mediaWitness( api(), site, 'Test_image.png' );
	assert.equal( result.sha256, createHash( 'sha256' ).update( bytes ).digest( 'hex' ) );
	for ( const overrides of [ { imagerepository: 'shared' }, { pageid: 0 },
		{ imageinfo: [ info, info ] } ] ) {
		await assert.rejects( mediaWitness( api( overrides ), site, 'Test_image.png' ) );
	}
	for ( const change of [ { url: base + 'images/other.png' }, { width: 799 },
		{ sha1: 'f'.repeat( 40 ) }, { size: bytes.length + 1 } ] ) {
		await assert.rejects( mediaWitness( api( {}, change ), site, 'Test_image.png' ) );
	}
} );

test( 'owner evidence requires the exact two native saved slots', async () => {
	const revision = { revid: 4, parentid: 3, slots: { main: { content: 'synthetic text' }, layers: { content: '{}' } } };
	const api = data => async () => ( { query: { pages: [ data ] } } );
	const page = { pageid: 2, title: 'Layers browser acceptance', revisions: [ revision ] };
	assert.deepEqual( await ownerWitness( api( page ), 'Layers_browser_acceptance' ),
		{ title: 'Layers_browser_acceptance', pageId: 2, revision } );
	await assert.rejects( ownerWitness( api( { ...page, title: 'Different' } ), 'Layers_browser_acceptance' ) );
	await assert.rejects( ownerWitness( api( { ...page, revisions: [ { ...revision, slots: { main: {} } } ] } ),
		'Layers_browser_acceptance' ) );
} );

test( 'a reporter failure exits before exposing any partially sanitized public artifact', () => {
	const directory = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-reporter-refusal-' ) );
	const log = path.join( directory, 'private-console.log' );
	try {
		const secret = randomBytes( 24 ).toString( 'hex' );
		fs.writeFileSync( log, 'Error in reporter Error: ' + secret + '\n' );
		const script = path.resolve( __dirname, '../../tests/e2e/helpers/hosted-reporting-guard.js' );
		const result = spawnSync( process.execPath, [ script, log ], {
			env: { ...process.env, MW_PASSWORD: secret }, encoding: 'utf8'
		} );
		assert.equal( result.status, 1 );
		assert.match( result.stdout, /Error in reporter Error: \[redacted credential\]/ );
		assert.match( result.stderr, /refusing public artifacts/ );
		assert( !( result.stdout + result.stderr ).includes( secret ) );
	} finally {
		fs.unlinkSync( log );
		fs.rmdirSync( directory );
	}
} );

test( 'hosted fixture diagnostics mask generated credentials, remove HTTP headers and bodies, and disable command interpretation', () => {
	const directory = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-fixture-diagnostics-' ) );
	const log = path.join( directory, 'private-console.log' );
	const server = path.join( directory, 'layers-server.log' );
	const apache = path.join( directory, 'layers-apache-error.log' );
	const fpm = path.join( directory, 'layers-fpm.log' );
	const worker = path.join( directory, 'layers-php-worker.log' );
	try {
		const generated = randomBytes( 24 ).toString( 'hex' );
		const known = randomBytes( 24 ).toString( 'hex' );
		const cookie = randomBytes( 24 ).toString( 'hex' );
		const responseOnly = randomBytes( 24 ).toString( 'hex' );
		fs.writeFileSync( log, [
			'::add-mask::' + generated,
			'Disposable CI API POST action=edit failed: socket hang up ' + known,
			'Response text:', responseOnly, 'Call log:',
			'  - → POST http://localhost:8080/api.php',
			'  - cookie: mediawiki_session=' + cookie,
			'  - content-type: application/x-www-form-urlencoded',
			'diagnostic repeats session ' + cookie + ' and generated password ' + generated,
			'Upload failed: ' + JSON.stringify( { error: { code: 'fixture-refused', info: responseOnly } } ),
			'::error::this must be plain diagnostic text'
		].join( '\n' ) );
		fs.writeFileSync( server, '[Mon Jan 1 00:00:00 2027] [500]: POST /api.php?token=' + responseOnly + '\n' +
			'[Mon Jan 1 00:00:00 2027] PHP Fatal error: synthetic failure ' + generated + '\n' );
		fs.writeFileSync( apache, 'AH01067: Failed to read FastCGI header ' + responseOnly + '\n' );
		fs.writeFileSync( fpm, 'WARNING: [pool layers-hosted] child 99 exited on signal 11 (SIGSEGV) ' + cookie + '\n' );
		fs.writeFileSync( worker, 'PHP Fatal error: Uncaught Error: Maximum call stack size exceeded ' +
			generated + ' in /home/runner/mediawiki/extensions/Layers/src/Hooks/SlideHooks.php:152\n' );
		const cli = path.resolve( __dirname, '../../tests/e2e/helpers/hosted-fixture-console.js' );
		const result = spawnSync( process.execPath, [ cli, 'publish', log, server ], {
			env: { ...process.env, RUNNER_TEMP: directory, MW_PASSWORD: known }, encoding: 'utf8'
		} );
		assert.equal( result.status, 0, result.stderr );
		const output = result.stdout.split( /\r?\n/ );
		assert.equal( output.shift(), '::add-mask::' + generated );
		const diagnostic = output.join( '\n' );
		assert.match( diagnostic, /^::stop-commands::[a-f0-9]{48}/ );
		assert.match( diagnostic, /Disposable CI API POST action=edit failed: socket hang up/ );
		assert.match( diagnostic, /API response omitted code=fixture-refused/ );
		assert.match( diagnostic, /HTTP 500 POST \/api\.php/ );
		assert.match( diagnostic, /PHP Fatal error: synthetic failure/ );
		assert.match( diagnostic, /Apache error AH01067/ );
		assert.match( diagnostic, /PHP-FPM worker exited on signal 11/ );
		assert.match( diagnostic, /Native PHP worker Fatal error/ );
		assert.match( diagnostic, /Native PHP worker stack exhaustion/ );
		assert.match( diagnostic, /Native PHP fatal class Error/ );
		assert.match( diagnostic, /Native PHP fatal source extensions\/Layers\/src\/Hooks\/SlideHooks\.php:152/ );
		assert( !diagnostic.includes( 'Maximum call stack size exceeded' ) );
		assert( !diagnostic.includes( 'Failed to read FastCGI header' ) );
		assert.match( diagnostic, /::error::this must be plain diagnostic text/ );
		for ( const value of [ generated, known, cookie, responseOnly ] ) {
			assert( !( diagnostic + result.stderr ).includes( value ) );
		}
		assert( !diagnostic.includes( 'content-type:' ) );
		fs.writeFileSync( log, '::add-mask::invalid generated mask' );
		const refused = spawnSync( process.execPath, [ cli, 'publish', log ], {
			env: { ...process.env, RUNNER_TEMP: directory }, encoding: 'utf8'
		} );
		assert.equal( refused.status, 1 );
		assert.equal( refused.stdout.length, 0 );
		assert( !refused.stderr.includes( 'invalid generated mask' ) );
	} finally {
		fs.unlinkSync( log );
		fs.unlinkSync( server );
		fs.unlinkSync( apache );
		fs.unlinkSync( fpm );
		fs.unlinkSync( worker );
		fs.rmdirSync( directory );
	}
} );
