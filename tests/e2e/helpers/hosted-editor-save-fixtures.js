/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { createHash } = require( 'node:crypto' );

const main = 'Dedicated automated Layers history acceptance page.\n\n{{#Slide:Welcome Slide}}';
const saveFixtureDefinitions = [
	[ 'radial diagonal radius and exact centres survive history, recovery and Save', 'radial', 4 ],
	[ 'gradient to Solid Color survives Undo, recovery and native Save', 'solid', 4 ],
	[ 'Discard recovery then immediate Save and Close publishes once', 'discard', 1 ],
	[ 'arrow and text gradients survive recovery choices and exact Save/reopen', 'gradients', 3 ],
	[ 'can save layers', 'save', 1 ],
	[ 'saved layers persist on reload', 'reload', 1 ]
].map( ( [ title, key, publications ] ) => ( {
	title, publications, owner: 'Layers_editor_ci_' + key, surface: 'presentation', name: 'Welcome Slide',
	main, width: 800, height: 600, layers: [], mutableHead: true
} ) );

const endpoint = new URL( 'http://localhost:8080/api.php' );
const hash = value => createHash( 'sha256' ).update( value ).digest( 'hex' );

function isWikiApi( url ) {
	return url.origin === endpoint.origin && url.pathname === endpoint.pathname && !url.username && !url.password;
}

/** The 1.47 mw.Api adds action to POST URLs (T421288); 1.44 uses only the body. */
function publicationParams( request ) {
	const url = new URL( request.url() );
	if ( !isWikiApi( url ) || request.method() !== 'POST' ) { return null; }
	const params = new URLSearchParams( request.postData() || '' );
	const actions = params.getAll( 'action' ), urlActions = url.searchParams.getAll( 'action' );
	if ( !actions.includes( 'layerspublish' ) && !urlActions.includes( 'layerspublish' ) ) { return null; }
	assert.deepEqual( actions, [ 'layerspublish' ], 'Layer publication must contain exactly one native body action' );
	assert( urlActions.length === 0 || ( urlActions.length === 1 && urlActions[ 0 ] === 'layerspublish' ),
		'Layer publication URL and native body actions must agree' );
	return params;
}

function snapshot( fixture ) {
	return { schemaVersion: 1, surfaces: [ { id: fixture.surface, kind: 'slide', label: fixture.name,
		canvas: { width: fixture.width, height: fixture.height, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
		layers: fixture.layers } ] };
}

async function readNativeOwner( api, fixture, identity, actor ) {
	const info = ( await api.get( { action: 'query', meta: 'siteinfo|userinfo', siprop: 'general', uiprop: 'rights' } ) ).query;
	assert.equal( info.general.wikiid, identity.wikiid );
	assert.equal( info.general.generator, identity.core );
	assert.equal( info.general.scriptpath, identity.scriptpath );
	assert.equal( info.general.server, identity.server );
	assert.equal( info.general.layerspagehistorymigrated, true );
	assert.equal( info.userinfo.id, actor.id );
	assert.equal( info.userinfo.name, actor.name );
	assert( info.userinfo.rights.includes( 'editlayers' ) );
	const result = await api.get( { action: 'query', titles: fixture.owner, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|user|userid|slotsha1|content', rvlimit: 1 } );
	assert( !result.error && result.query?.pages?.length === 1, 'Synthetic editor owner must resolve exactly' );
	const page = result.query.pages[ 0 ], revision = page.revisions[ 0 ];
	assert.equal( page.title.replaceAll( ' ', '_' ), fixture.owner );
	assert( page.pageid > 0 && revision.revid > 0 );
	assert.equal( revision.slots.main.content, fixture.main );
	const slots = {};
	for ( const key of [ 'main', 'layers' ] ) {
		const slot = revision.slots[ key ];
		assert( slot?.sha1 && typeof slot.content === 'string' );
		slots[ key ] = { sha1: slot.sha1, sha256: hash( slot.content ) };
	}
	const read = ( await api.get( { action: 'layersread', owner: fixture.owner, revid: revision.revid } ) ).layersread;
	assert.equal( read.revisionId, revision.revid );
	assert.deepEqual( read.snapshot, JSON.parse( revision.slots.layers.content ) );
	return { pageId: page.pageid, revisionId: revision.revid, parentId: revision.parentid,
		user: revision.user, userId: revision.userid, slots, snapshot: read.snapshot };
}

class SaveJourney {
	constructor( editorPage, fixture, identity, actor, initial ) {
		this.editorPage = editorPage;
		this.page = editorPage.page;
		this.fixture = fixture;
		this.identity = identity;
		this.actor = actor;
		this.initial = initial;
		this.head = initial;
		this.confirmed = new Map();
		this.held = null;
	}

	get owner() { return this.fixture.owner; }
	open() { return this.editorPage.openEditor( this.owner, this.fixture.surface ); }
	readSnapshot() { return this.editorPage.readSnapshot( this.owner ); }
	getLatestRevisionId() { return this.editorPage.getLatestRevisionId( this.owner ); }
	async waitForOwnerPage() {
		await this.page.waitForFunction( owner => window.mw?.config?.get( 'wgPageName' ) === owner,
			this.owner, { timeout: 15000 } );
	}
	async readExactHead() {
		return readNativeOwner( await this.editorPage.getApiClient(), this.fixture, this.identity, this.actor );
	}

	requestScope( params, expectedRevision ) {
		assert( params, 'Expected a native layerspublish request' );
		assert.equal( params.get( 'owner' ).replaceAll( ' ', '_' ), this.owner );
		assert.equal( Number( params.get( 'pageid' ) ), this.initial.pageId );
		assert.equal( Number( params.get( 'baserevid' ) ), expectedRevision );
		assert( !params.has( 'maintext' ), 'Layer-only Save must leave its owner text alone' );
		assert( typeof params.get( 'data' ) === 'string' );
	}

	async confirmPublication( params, response ) {
		assert.equal( response.ok(), true, 'Native publication HTTP failure' );
		const payload = await response.json();
		assert.equal( payload.layerspublish?.result, 'Success', 'Native publication was refused' );
		const revision = payload.layerspublish.revid;
		assert( Number.isSafeInteger( revision ) && revision > this.initial.revisionId, 'Expected a changed native revision' );
		const previous = this.confirmed.get( revision );
		if ( previous ) {
			// The held transport and the eventual browser response observe the same
			// single native commit. No second action is authorized by this observation.
			this.requestScope( params, previous.parentId );
			assert.equal( revision, this.head.revisionId );
			assert.equal( hash( params.get( 'data' ) ), previous.payloadHash );
			return previous;
		}
		this.requestScope( params, this.head.revisionId );
		assert( revision > this.head.revisionId );
		const actual = await this.readExactHead();
		assert.equal( actual.pageId, this.initial.pageId );
		assert.equal( actual.revisionId, revision );
		assert.equal( actual.parentId, this.head.revisionId );
		assert.equal( actual.user, this.actor.name );
		assert.equal( actual.userId, this.actor.id );
		assert.deepEqual( actual.slots.main, this.initial.slots.main );
		assert.deepEqual( actual.snapshot, JSON.parse( params.get( 'data' ) ) );
		this.head = actual;
		const record = { parentId: actual.parentId, revisionId: revision, payloadHash: hash( params.get( 'data' ) ) };
		this.confirmed.set( revision, record );
		return record;
	}

	async save() {
		const responsePromise = this.page.waitForResponse( response => Boolean( publicationParams( response.request() ) ),
			{ timeout: 30000 } );
		const [ response ] = await Promise.all( [ responsePromise, this.page.locator( '.save-button' ).click( { timeout: 10000 } ) ] );
		await this.confirmPublication( publicationParams( response.request() ), response );
		await this.page.waitForFunction( () => {
			const manager = window.layersEditorInstance?.apiManager;
			return ( !manager?.pageOwnedDrafts || !manager.pageOwnedDrafts.saving ) &&
				( !manager?.pageOwnedBridge || !manager.pageOwnedBridge.saving );
		}, null, { timeout: 15000 } );
		return response;
	}

	async holdNextPublication() {
		assert.equal( this.held, null );
		let release, settled, count = 0;
		const held = new Promise( resolve => { release = resolve; } );
		const outcome = new Promise( resolve => { settled = resolve; } );
		const matcher = url => isWikiApi( url );
		const handler = async route => {
			try {
				const params = publicationParams( route.request() );
				if ( !params ) { await route.continue(); return; }
				count++;
				assert.equal( count, 1, 'Exactly one held publication is allowed' );
				this.requestScope( params, this.head.revisionId );
				const response = await route.fetch( { timeout: 20000, maxRetries: 0 } );
				const proof = await this.confirmPublication( params, response );
				settled( { proof } );
				await held;
				await route.fulfill( { response } );
			} catch ( error ) {
				// Report a specific failed admission/transport instead of hanging until
				// the enclosing test timeout. Do not retry a possibly committed write.
				settled( { error } );
				await route.abort().catch( () => {} );
			}
		};
		await this.page.route( matcher, handler );
		const controller = {
			release,
			count: () => count,
			waitForCommit: async () => {
				let timer;
				try {
					const result = await Promise.race( [ outcome, new Promise( resolve => {
						timer = setTimeout( () => resolve( { error: new Error( 'No proved held native publication within 25 seconds' ) } ), 25000 );
					} ) ] );
					if ( result.error ) { throw result.error; }
					return result.proof;
				} finally { clearTimeout( timer ); }
			},
			close: async () => {
				release();
				await this.page.unrouteAll( { behavior: 'wait' } );
				this.held = null;
			}
		};
		this.held = controller;
		return controller;
	}

	/** Separate Playwright teardown budget. Never restore an unwitnessed head. */
	async finish( bodyPassed = false ) {
		if ( this.held ) { await this.held.close(); }
		const actual = await this.readExactHead();
		assert.deepEqual( actual, this.head, 'Refusing to restore an unknown publication or changed synthetic owner' );
		if ( !this.confirmed.size ) {
			assert( !bodyPassed, 'A passing Save journey must have actually published' );
			return;
		}
		const api = await this.editorPage.getApiClient();
		const token = ( await api.get( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
		const restored = ( await api.post( { action: 'layerspublish', owner: this.owner, pageid: this.initial.pageId,
			baserevid: this.head.revisionId, data: JSON.stringify( this.initial.snapshot ), maintext: this.fixture.main,
			summary: 'Restore baseline snapshot via exact-base publication', token } ) ).layerspublish;
		assert.equal( restored?.result, 'Success', 'Exact witnessed owner restoration refused' );
		const verified = await this.readExactHead();
		assert.equal( verified.pageId, this.initial.pageId );
		assert.equal( verified.parentId, this.head.revisionId );
		assert.equal( verified.revisionId, restored.revid );
		assert.equal( verified.user, this.actor.name );
		assert.equal( verified.userId, this.actor.id );
		assert.deepEqual( verified.slots, this.initial.slots );
		assert.deepEqual( verified.snapshot, this.initial.snapshot );
		if ( bodyPassed ) { assert.equal( this.confirmed.size, this.fixture.publications, 'Expected exact native Save revision count' ); }
	}
}

async function beginSaveJourney( editorPage, title ) {
	const env = process.env;
	assert( env.CI === 'true' && env.LAYERS_E2E_DISPOSABLE === '1' && env.MW_SERVER === endpoint.origin && !editorPage.legacyWiki );
	const definition = saveFixtureDefinitions.find( entry => entry.title === title );
	assert( definition, 'Unrecognized disposable editor save journey' );
	const api = await editorPage.getApiClient();
	if ( env.GITHUB_ACTIONS !== 'true' ) {
		// Retain the historical explicitly configured local disposable fixture.
		// A hosted session never uses this path or accepts an unwitnessed owner.
		const info = ( await api.get( { action: 'query', meta: 'siteinfo|userinfo', siprop: 'general', uiprop: 'rights' } ) ).query;
		assert.equal( info.general.sitename, 'Layers Test Wiki' );
		assert.equal( info.general.server, endpoint.origin );
		assert.equal( info.general.scriptpath, '' );
		assert.equal( info.general.layerspagehistorymigrated, true );
		assert( info.userinfo.id > 0 && info.userinfo.rights.includes( 'editlayers' ) );
		const actor = { id: info.userinfo.id, name: info.userinfo.name };
		const identity = { wikiid: info.general.wikiid, core: info.general.generator,
			server: info.general.server, scriptpath: info.general.scriptpath };
		const fixture = { ...definition, owner: 'Layers_browser_acceptance' };
		const initial = await readNativeOwner( api, fixture, identity, actor );
		return new SaveJourney( editorPage, fixture, identity, actor, initial );
	}
	assert( env.RUNNER_TEMP, 'Hosted Save journeys require the independent seed receipt' );
	const fixture = definition;
	const receipt = JSON.parse( fs.readFileSync( path.join( env.RUNNER_TEMP, 'layers-e2e-fixtures.json' ), 'utf8' ) );
	const { identity, actor } = receipt;
	assert.equal( identity.commit, env.GITHUB_SHA );
	assert.equal( identity.run, env.GITHUB_RUN_ID );
	assert.equal( identity.attempt, env.GITHUB_RUN_ATTEMPT );
	assert.equal( identity.wikiid, 'mediawiki' );
	assert.equal( identity.core, 'MediaWiki ' + env.LAYERS_E2E_CORE );
	assert.equal( identity.parser, env.LAYERS_E2E_PARSER );
	assert.equal( identity.server, endpoint.origin );
	assert.equal( identity.scriptpath, '' );
	assert.equal( identity.migrated, true );
	assert.equal( actor.name, env.MW_USERNAME );
	const baseline = receipt.owners.find( item => item.owner === fixture.owner );
	assert( baseline, 'Missing independent Save journey seed receipt' );
	const initial = await readNativeOwner( api, fixture, identity, actor );
	assert.equal( initial.pageId, baseline.pageId );
	assert.equal( initial.revisionId, baseline.revision );
	assert.deepEqual( initial.slots, baseline.slots );
	assert.deepEqual( initial.snapshot, snapshot( fixture ) );
	return new SaveJourney( editorPage, fixture, identity, actor, initial );
}

module.exports = { saveFixtureDefinitions, beginSaveJourney, publicationParams, isWikiApi };
