/* eslint-env node */
'use strict';

const { test } = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { createHash, randomBytes } = require( 'node:crypto' );
const { beginSaveJourney, publicationParams, isWikiApi, saveFixtureDefinitions } = require( '../../tests/e2e/helpers/hosted-editor-save-fixtures' );

const base = 'http://localhost:8080';
const origin = base + '/api.php';
const title = 'can save layers';
const hash = ( value, algorithm ) => createHash( algorithm ).update( value ).digest( 'hex' );

function request( url, data, method = 'POST' ) {
	return { url: () => url, method: () => method, postData: () => data };
}
function verifyEnv( overrides = {} ) {
	const actual = Object.assign( {}, process.env );
	Object.assign( process.env, { CI: 'true', LAYERS_E2E_DISPOSABLE: '1', MW_SERVER: base, GITHUB_ACTIONS: 'false', ...overrides } );
	return () => {
		for ( const key of Object.keys( process.env ) ) { if ( !Object.hasOwn( actual, key ) ) { delete process.env[ key ]; } }
		Object.assign( process.env, actual );
	};
}
function fixture( owner = 'Layers_browser_acceptance' ) {
	const baseline = { schemaVersion: 1, surfaces: [ { id: 'presentation', kind: 'slide', label: 'Welcome Slide',
		canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 }, layers: [] } ] };
	const next = JSON.parse( JSON.stringify( baseline ) );
	next.surfaces[ 0 ].layers.push( { id: 'a', type: 'rectangle', x: 1, y: 1, width: 10, height: 10 } );
	const main = saveFixtureDefinitions[ 0 ].main, actor = { id: 1, name: 'Admin' };
	let revision = 10, parent = 9, snapshot = baseline, cleanupPosts = 0;
	const slots = () => Object.fromEntries( [ [ 'main', main ], [ 'layers', JSON.stringify( snapshot ) ] ].map( ( [ key, content ] ) => [ key, { content, sha1: hash( content, 'sha1' ) } ] ) );
	const info = { general: { sitename: 'Layers Test Wiki', wikiid: 'mediawiki', scriptpath: '', server: base,
		generator: 'MediaWiki 1.47.2', layerspagehistorymigrated: true }, userinfo: { ...actor, rights: [ 'editlayers' ] } };
	const api = {
		get: async params => {
			if ( params.meta === 'siteinfo|userinfo' ) { return { query: info }; }
			if ( params.meta === 'tokens' ) { return { query: { tokens: { csrftoken: randomBytes( 12 ).toString( 'hex' ) } } }; }
			if ( params.action === 'layersread' ) { assert.equal( params.revid, revision ); return { layersread: { revisionId: revision, snapshot } }; }
			assert.equal( params.titles, owner );
			return { query: { pages: [ { pageid: 7, title: owner, revisions: [ { revid: revision, parentid: parent, user: actor.name,
				userid: actor.id, slots: slots() } ] } ] } };
		},
		post: async params => {
			assert.equal( params.owner, owner ); assert.equal( params.pageid, 7 );
			assert.equal( params.baserevid, revision ); assert.equal( params.maintext, main );
			cleanupPosts++;
			parent = revision; revision++; snapshot = JSON.parse( params.data );
			return { layerspublish: { result: 'Success', revid: revision } };
		}
	};
	let handler, matcher;
	const page = {
		route: async ( accept, callback ) => { matcher = accept; handler = callback; },
		unrouteAll: async () => {}
	};
	const editor = { page, getApiClient: async () => api };
	const params = () => new URLSearchParams( { action: 'layerspublish', owner, pageid: '7', baserevid: String( revision ), data: JSON.stringify( next ) } );
	const commit = () => { parent = revision; revision++; snapshot = next; return { ok: () => true, json: async () => ( { layerspublish: { result: 'Success', revid: revision } } ) }; };
	return { page, editor, api, actor, baseline, next, info, slots, params, commit,
		get handler() { return handler; }, get matcher() { return matcher; }, get cleanupPosts() { return cleanupPosts; }, get revision() { return revision; } };
}

test( 'exact URL admission supports MW 1.44 and 1.47 native POST action forms', () => {
	const body = 'action=layerspublish&owner=Synthetic';
	assert.equal( publicationParams( request( origin, body ) ).get( 'owner' ), 'Synthetic' );
	assert.equal( publicationParams( request( origin + '?action=layerspublish', body ) ).get( 'owner' ), 'Synthetic' );
	assert.equal( publicationParams( request( origin + '?action=query', 'action=query' ) ), null );
	assert.equal( publicationParams( request( origin + '?action=layerspublish', body, 'GET' ) ), null );
	assert.equal( publicationParams( request( 'http://example.test/api.php?action=layerspublish', body ) ), null );
	assert.equal( publicationParams( request( base + '/other/api.php?action=layerspublish', body ) ), null );
	assert.throws( () => publicationParams( request( origin + '?action=query', body ) ) );
	assert.throws( () => publicationParams( request( origin + '?action=layerspublish', 'action=query' ) ) );
	assert.throws( () => publicationParams( request( origin, 'action=layerspublish&action=layerspublish' ) ) );
	assert.equal( isWikiApi( new URL( origin + '?action=layerspublish' ) ), true );
} );

test( 'exact known publication is restored against its proved current head', async () => {
	const reset = verifyEnv();
	try {
		const f = fixture();
		const journey = await beginSaveJourney( f.editor, title );
		const params = f.params(), response = f.commit();
		await journey.confirmPublication( params, response );
		await journey.finish( true );
		assert.equal( f.cleanupPosts, 1 );
		assert.equal( f.revision, 12 );
	} finally { reset(); }
} );

test( 'unknown intervening head refuses cleanup and leaves the disposable owner intact', async () => {
	const reset = verifyEnv();
	try {
		const f = fixture(), journey = await beginSaveJourney( f.editor, title );
		const params = f.params(), response = f.commit();
		await journey.confirmPublication( params, response );
		f.commit();
		await assert.rejects( journey.finish(), /Refusing to restore an unknown publication/ );
		assert.equal( f.cleanupPosts, 0 );
	} finally { reset(); }
} );

test( 'native held Save fetches once, verifies revision before release, and refuses duplicate', async () => {
	const reset = verifyEnv();
	try {
		const f = fixture(), journey = await beginSaveJourney( f.editor, title );
		const hold = await journey.holdNextPublication();
		const data = f.params().toString();
		let fetched = 0, fulfilled = 0, aborted = 0;
		assert( f.matcher( new URL( origin + '?action=layerspublish' ) ) );
		const route = { request: () => request( origin + '?action=layerspublish', data ),
			fetch: async options => { assert.equal( options.maxRetries, 0 ); fetched++; return f.commit(); },
			fulfill: async () => { fulfilled++; }, abort: async () => { aborted++; } };
		const active = f.handler( route );
		const proof = await hold.waitForCommit();
		assert.equal( proof.revisionId, 11 );
		assert.equal( fetched, 1 ); assert.equal( fulfilled, 0 );
		await f.handler( route );
		assert.equal( hold.count(), 2 ); assert.equal( fetched, 1 ); assert.equal( aborted, 1 );
		hold.release(); await active;
		assert.equal( fulfilled, 1 );
		await hold.close(); await journey.finish( true );
		assert.equal( f.cleanupPosts, 1 );
	} finally { reset(); }
} );

test( 'hosted journey requires its own exact seed receipt and never falls back to shared owner', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-editor-save-test-' ) );
	const commit = '1'.repeat( 40 );
	const reset = verifyEnv( { GITHUB_ACTIONS: 'true', RUNNER_TEMP: dir, GITHUB_SHA: commit, GITHUB_RUN_ID: '7',
		GITHUB_RUN_ATTEMPT: '1', LAYERS_E2E_CORE: '1.47.2', LAYERS_E2E_PARSER: 'parsoid', MW_USERNAME: 'Admin' } );
	try {
		const f = fixture( 'Layers_editor_ci_save' );
		await assert.rejects( beginSaveJourney( f.editor, title ) );
		const slots = Object.fromEntries( Object.entries( f.slots() ).map( ( [ key, slot ] ) => [ key, { sha1: slot.sha1, sha256: hash( slot.content, 'sha256' ) } ] ) );
		const identity = { commit, run: '7', attempt: '1', wikiid: 'mediawiki', core: 'MediaWiki 1.47.2',
			server: base, scriptpath: '', migrated: true, parser: 'parsoid' };
		const owner = { owner: 'Layers_editor_ci_save', pageId: 7, revision: 10, slots };
		const filename = path.join( dir, 'layers-e2e-fixtures.json' );
		fs.writeFileSync( filename, JSON.stringify( { identity, actor: f.actor, owners: [ owner ] } ) );
		const journey = await beginSaveJourney( f.editor, title );
		assert.equal( journey.owner, owner.owner );
		await journey.finish(); assert.equal( f.cleanupPosts, 0 );
		fs.writeFileSync( filename, JSON.stringify( { identity, actor: f.actor, owners: [ { ...owner, revision: 9 } ] } ) );
		await assert.rejects( beginSaveJourney( f.editor, title ) );
	} finally { reset(); fs.rmSync( dir, { recursive: true } ); }
} );
