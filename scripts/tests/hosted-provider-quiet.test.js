/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { execFileSync } = require( 'node:child_process' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { test } = require( 'node:test' );
const { matchesSavedGalleryArticle } = require( '../../tests/e2e/helpers/hosted-provider-quiet' );

const helper = require.resolve( '../../tests/e2e/helpers/hosted-provider-quiet' );

test( 'native current saved gallery accepts only the exact ordinary synthetic title or its DBkey', () => {
	const base = 'http://localhost:8080/layers_m44_both_123_2_abcdef123456';
	const owner = 'LayersM44a41b727bdd87 SOP', current = base + '/index.php?title=';
	const text = current + encodeURIComponent( owner ), dbkey = current + owner.replaceAll( ' ', '_' );
	assert( matchesSavedGalleryArticle( text, base, owner ) );
	assert( matchesSavedGalleryArticle( dbkey, base, owner ) );
	for ( const invalid of [ dbkey + '&oldid=4', dbkey + '&action=view', dbkey + '&title=' + owner,
		dbkey + '&layerspostsave=' + 'a'.repeat( 32 ), dbkey + '#part', text.replace( 'localhost:8080', 'localhost:8081' ),
		text.replace( 'localhost:8080', 'user@localhost:8080' ), text.replace( 'both_', 'cargoonly_' ),
		text.replace( 'index.php', 'api.php' ), text.replace( 'a41b727bdd87', 'b41b727bdd87' ) ] ) {
		assert.equal( matchesSavedGalleryArticle( invalid, base, owner ), false );
	}
	assert.equal( matchesSavedGalleryArticle( text, base, owner + '2' ), false );
	assert.equal( matchesSavedGalleryArticle( text, 'http://localhost:8080', owner ), false );
} );

test( 'synthetic provider quiet deadline survives a failed worker and stays exact to its event and site', ( t ) => {
	const temp = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-provider-quiet-test-' ) );
	t.after( () => {
		for ( const file of fs.readdirSync( temp ) ) { fs.unlinkSync( path.join( temp, file ) ); }
		fs.rmdirSync( temp );
	} );
	const name = 'layers_m44_native_123_2_abcdef123456';
	const identity = { name, digest: 'a'.repeat( 64 ), core: 'MediaWiki 1.47.2', parser: 'parsoid' };
	const env = { ...process.env, RUNNER_TEMP: temp, GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1',
		LAYERS_PROVIDER_HOSTED: '1', LAYERS_E2E_CORE: '1.47.2', LAYERS_E2E_PARSER: 'parsoid', GITHUB_SHA: 'b'.repeat( 40 ),
		GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '2', LAYERS_FIELD_TEST_SERVER: 'http://localhost:8080/' + name,
		LAYERS_FIELD_TEST_IDENTITY: identity.digest };
	const run = ( code, changes = {}, fixture = identity ) => execFileSync( process.execPath, [ '-e',
		'const guard=require(' + JSON.stringify( helper ) + ');const fixture=' + JSON.stringify( fixture ) + ';' + code ],
	{ env: { ...env, ...changes }, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'pipe' ], timeout: 5000 } );
	const read = 'console.log(guard.remainingQuietTime(fixture,"native"));';
	const record = 'guard.recordQuietDeadline(fixture,"native");';
	assert.equal( Number( run( read ) ), 0 );
	assert.throws( () => run( record + 'process.exit(1);' ), error => error.status === 1 );
	const waiting = Number( run( read ) );
	assert( waiting > 50000 && waiting <= 61000, 'replacement worker must respect failed case allowance' );
	assert.equal( Number( run( read, { GITHUB_SHA: 'c'.repeat( 40 ) } ) ), 0 );
	const other = { ...identity, digest: 'd'.repeat( 64 ) };
	assert.equal( Number( run( read, { LAYERS_FIELD_TEST_IDENTITY: other.digest }, other ) ), 0 );
	assert.throws( () => run( read, { GITHUB_ACTIONS: 'false' } ) );
	assert.throws( () => run( read, { LAYERS_FIELD_TEST_IDENTITY: other.digest } ) );
	const files = fs.readdirSync( temp );
	assert.equal( files.length, 1 );
	assert.equal( path.extname( files[ 0 ] ), '.json' );
	const file = path.join( temp, files[ 0 ] );
	fs.writeFileSync( file, JSON.stringify( Date.now() - 1 ) );
	assert.equal( Number( run( read ) ), 0 );
	fs.writeFileSync( file, JSON.stringify( Date.now() + 120000 ) );
	assert.throws( () => run( read ), error => error.stderr.includes( 'exceeds one allowance' ) );
	const publication = 'console.log(guard.publicationQuietTime(fixture,"native",42,42,41));';
	const publicationWait = Number( run( publication ) );
	assert( publicationWait > 50000 && publicationWait <= 61000 );
	assert.throws( () => run( 'guard.publicationQuietTime(fixture,"native",42,41,40);' ) );
	assert.throws( () => run( 'guard.publicationQuietTime(fixture,"native",42,42,42);' ) );
	assert.throws( () => run( 'guard.publicationQuietTime(fixture,"rate",42,42,41);' ) );
	assert.throws( () => run( publication, { LAYERS_E2E_PARSER: 'legacy' }, { ...identity, parser: 'legacy' } ) );
	const gallery = { ...identity, name: 'layers_m44_both_123_2_abcdef123456' };
	const cargoEnv = { LAYERS_TEST_CARGO: '1', LAYERS_FIELD_TEST_SERVER: 'http://localhost:8080/' + gallery.name };
	const saved = ( stage, revision, confirmed, previous, lane = 'both', changes = {}, fixture = gallery ) => Number( run(
		`console.log(guard.savedDeliveryQuietTime(fixture,${JSON.stringify( lane )},${JSON.stringify( stage )},${revision},${confirmed},${JSON.stringify( previous )}));`,
		{ ...cargoEnv, ...changes }, fixture ) );
	const first = { stage: 'current-gallery-actions', revision: 42 };
	const second = { stage: 'reordered-gallery', revision: 43 };
	for ( const interval of [ saved( first.stage, 42, 42, null ), saved( second.stage, 43, 43, first ),
		saved( 'current-report-actions', 43, 43, second ) ] ) {
		assert( interval > 50000 && interval <= 61000 );
	}
	assert.throws( () => saved( first.stage, 42, 41, null ) );
	assert.throws( () => saved( first.stage, 42, 42, first ) );
	assert.throws( () => saved( second.stage, 42, 42, first ) );
	assert.throws( () => saved( 'current-report-actions', 43, 43, first ) );
	assert.throws( () => saved( 'current-report-actions', 44, 44, second ) );
	assert.throws( () => saved( first.stage, 42, 42, null, 'rate' ) );
	assert.throws( () => saved( first.stage, 42, 42, null, 'both', { LAYERS_TEST_CARGO: '0' } ) );
	assert.throws( () => saved( first.stage, 42, 42, null, 'both', { LAYERS_FIELD_TEST_IDENTITY: other.digest } ) );
	assert.throws( () => saved( first.stage, 42, 42, null, 'both', { LAYERS_E2E_PARSER: 'legacy' }, { ...gallery, parser: 'legacy' } ) );
	const restoredEnv = { LAYERS_PROVIDER_BOTH_SERVER: 'http://localhost:8080/' + gallery.name,
		LAYERS_PROVIDER_BOTH_IDENTITY: gallery.digest, LAYERS_PROVIDER_BOTH_CARGO: '1', LAYERS_PROVIDER_BOTH_FORMS: '1',
		LAYERS_TEST_RETAINED_REVISION: '43', LAYERS_PROVIDER_BOTH_NOT_BEFORE: String( Date.now() + 61000 ) };
	const currentOwner = { title: 'LayersM44a41b727bdd87 SOP', pageId: 7, latest: { revid: 43 }, revisions: [ 43, 42 ] };
	const receipt = { commit: env.GITHUB_SHA, base: restoredEnv.LAYERS_PROVIDER_BOTH_SERVER, site: gallery.name,
		owner: currentOwner.title, pageId: currentOwner.pageId, revision: 43, readback: { revisionChain: currentOwner.revisions },
		transitions: [ 'forms-only', 'neither', 'restore' ].map( action => ( { action, sameNativeRevisionAndMedia: true,
			after: { cargo: true, forms: true, digest: gallery.digest } } ) ) };
	const restored = ( phase, previous, changes = {}, current = currentOwner, fixture = receipt ) => Number( run(
		'console.log(guard.restoredReaderQuietTime(fixture,' + JSON.stringify( { receipt: fixture, current, phase, previous } ) + '));',
		{ ...restoredEnv, ...changes }, gallery ) );
	const completedFirst = { phase: 'first', revision: 43, completed: true };
	const completedRepeat = { phase: 'repeat', revision: 43, completed: true };
	for ( const interval of [ restored( 'first', null ), restored( 'repeat', completedFirst ), restored( 'fresh', completedRepeat ) ] ) {
		assert( interval > 50000 && interval <= 61000 );
	}
	assert.throws( () => restored( 'repeat', null ) );
	assert.throws( () => restored( 'fresh', completedFirst ) );
	assert.throws( () => restored( 'repeat', { ...completedFirst, completed: false } ) );
	assert.throws( () => restored( 'first', null, {}, { ...currentOwner, latest: { revid: 44 } } ) );
	assert.throws( () => restored( 'first', null, {}, { ...currentOwner, revisions: [ 43 ] } ) );
	assert.throws( () => restored( 'first', null, { LAYERS_PROVIDER_BOTH_IDENTITY: other.digest } ) );
	assert.throws( () => restored( 'first', null, { LAYERS_PROVIDER_BOTH_CARGO: '0' } ) );
	assert.throws( () => restored( 'first', null, { LAYERS_PROVIDER_BOTH_NOT_BEFORE: String( Date.now() + 120000 ) } ) );
	assert.throws( () => restored( 'first', null, {}, currentOwner, { ...receipt, commit: 'c'.repeat( 40 ) } ) );
} );
