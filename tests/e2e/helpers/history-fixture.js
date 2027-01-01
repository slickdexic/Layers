/* eslint-env node */
/** Synthetic browser acceptance for HIST-1/2/4/6, DATA-1 and OPS-3/4. */
const { test, expect } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );
const { hostedMode, hostedIdentity, verifyRights } = require( './hosted-history-site' );

const active = new WeakMap();
const marker = 'Dedicated automated Layers history acceptance page.';

async function historyApiJson( response, action ) {
	const label = 'History fixture API action=' + action;
	if ( !response.ok() ) {
		throw new Error( label + ' HTTP status ' + response.status() );
	}
	if ( !/^application\/json(?:\s*;|$)/i.test( response.headers()[ 'content-type' ] || '' ) ) {
		throw new Error( label + ' expected a JSON response' );
	}
	try {
		// Retain ordinary MediaWiki JSON API error codes for refusal tests.
		return await response.json();
	} catch {
		throw new Error( label + ' returned invalid JSON' );
	}
}

async function readOwner( api, title, limit = 1 ) {
	const result = await api( {
		action: 'query', titles: title, prop: 'revisions', rvlimit: limit,
		rvslots: '*', rvprop: 'ids|timestamp|user|content'
	} );
	const record = result.query.pages[ 0 ];
	expect( record.title.replace( / /g, '_' ) ).toBe( title );
	expect( record.missing ).toBeUndefined();
	return record;
}

async function historyFixture( context, key, legacy = false ) {
	const isolated = process.env.LAYERS_E2E_DISPOSABLE === '1';
	let config;
	let seed;
	let owner = 'Layers_browser_acceptance';
	if ( isolated ) {
		const group = legacy ? 'LAYERS_HISTORY_SHARED_' : 'LAYERS_HISTORY_';
		test.skip( !process.env[ group + 'SERVER' ], 'Requires a separate seeded history fixture' );
		const batch = process.env.LAYERS_HISTORY_BATCH;
		expect( batch ).toMatch( /^[a-z0-9]+$/ );
		seed = JSON.parse( fs.readFileSync( process.env[ group + 'SEED' ], 'utf8' ) );
		owner += '_' + batch + '_' + key;
		expect( seed[ key ].title ).toBe( owner );
		expect( seed.witness.title ).toBe( 'Layers_browser_acceptance_' + batch + '_witness' );
		const roles = { tools: 'LAYERS_HISTORY_TOOLS_', move: 'LAYERS_HISTORY_MOVE_' };
		const prefix = roles[ key ] || group;
		config = {
			base: process.env[ group + 'SERVER' ],
			username: process.env[ prefix + 'USERNAME' ],
			password: process.env[ prefix + 'PASSWORD' ]
		};
		expect( Boolean( config.username && config.password ) ).toBe( true );
	} else {
		const file = process.env.LAYERS_ACCEPTANCE_CONFIG ||
			( process.env.TEMP ? path.join( process.env.TEMP, 'layers-original-session.json' ) : null );
		test.skip( !file || !fs.existsSync( file ), 'Requires an explicitly provisioned pilot owner' );
		config = JSON.parse( fs.readFileSync( file, 'utf8' ).replace( /^\uFEFF/, '' ) );
	}

	const url = new URL( config.base );
	expect( [ 'localhost', '127.0.0.1' ] ).toContain( url.hostname );
	expect( url.protocol ).toBe( 'http:' );
	expect( url.port ).toBe( '8080' );
	expect( url.search + url.hash + url.username + url.password ).toBe( '' );
	if ( isolated ) {
		expect( url.pathname ).toMatch( /^\/layers_m4_history_[a-z0-9_]+$/ );
	} else {
		expect( url.pathname ).toBe( '/' );
	}
	const base = url.origin + ( isolated ? url.pathname : '' );
	config.base = base;
	const hosted = isolated && hostedMode();
	if ( hosted ) {
		await hostedIdentity( context.request, base, legacy ? 'shared' : 'migrated', !legacy );
	}
	const api = async ( data, post = false ) => {
		const params = { ...data, format: 'json', formatversion: '2' };
		const response = post ?
			await context.request.post( base + '/api.php', { form: params, maxRedirects: 0 } ) :
			await context.request.get( base + '/api.php', { params, maxRedirects: 0 } );
		return historyApiJson( response, data.action );
	};
	const site = ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general;
	expect( site.scriptpath ).toBe( isolated ? url.pathname : '' );
	const migrated = site.layerspagehistorymigrated === true || site.layerspagehistorymigrated === '';
	if ( isolated ) {
		expect( migrated ).toBe( !legacy );
	}
	const token = await api( { action: 'query', meta: 'tokens', type: 'login' } );
	const login = await api( { action: 'login', lgname: config.username, lgpassword: config.password,
		lgtoken: token.query.tokens.logintoken }, true );
	expect( login.login.result ).toBe( 'Success' );
	if ( hosted ) {
		const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
		expect( user.name ).toBe( config.username );
		const required = [ 'read', 'edit', 'createpage', 'editlayers' ];
		if ( key === 'tools' ) {
			required.push( 'rollback' );
		} else if ( key === 'move' ) {
			required.push( 'move', 'suppressredirect' );
		}
		verifyRights( user, required, [ 'layers-admin' ] );
	}

	if ( isolated ) {
		const checkSeed = async ( row ) => {
			const record = await readOwner( api, row.title );
			expect( record.pageid ).toBe( row.pageId );
			const revision = record.revisions[ 0 ];
			expect( revision.revid ).toBe( row.revid );
			expect( Date.parse( site.time ) - Date.parse( revision.timestamp ) ).toBeGreaterThanOrEqual( 600000 );
			expect( revision.slots.main.content ).toBe( marker );
			expect( JSON.parse( revision.slots.layers.content ) ).toEqual( {
				schemaVersion: 1, surfaces: [ {
					id: 'presentation', kind: 'slide', label: 'Welcome Slide',
					canvas: { width: 800, height: 600, backgroundColor: '#ffffff',
						backgroundVisible: true, backgroundOpacity: 1 },
					layers: [ { id: 'title', type: 'text', text: 'History acceptance',
						x: 40, y: 60, fontSize: 20, color: '#000000', visible: true } ]
				} ]
			} );
			return record;
		};
		const original = await checkSeed( seed[ key ] );
		const witness = await checkSeed( seed.witness );
		active.set( context, { api, owner, original, witness, key, username: config.username } );
	}
	return { config, base, owner, api, isolated, migrated };
}

// Run after the case's own exact-base cleanup, including on assertion failure.
async function verifyHistoryFixture( { context }, testInfo ) {
	const state = active.get( context );
	if ( !state ) {
		return;
	}
	active.delete( context );
	const { api, owner, original, witness, key, username } = state;
	expect( await readOwner( api, witness.title.replace( / /g, '_' ) ) ).toEqual( witness );
	const current = await readOwner( api, owner, 25 );
	expect( current.pageid ).toBe( original.pageid );
	const baseline = original.revisions[ 0 ];
	const revisions = current.revisions;
	expect( revisions[ 0 ].slots ).toEqual( baseline.slots );
	const index = revisions.findIndex( ( item ) => item.revid === baseline.revid );
	expect( index ).toBeGreaterThanOrEqual( 0 );
	expect( revisions[ index ] ).toEqual( baseline );
	if ( key === 'draft' ) {
		expect( index ).toBe( 0 );
	}
	for ( let i = 0; i < index; i++ ) {
		expect( revisions[ i ].user ).toBe( username );
		expect( revisions[ i ].parentid ).toBe( revisions[ i + 1 ].revid );
	}
	await testInfo.attach( 'history-readback', {
		contentType: 'application/json',
		body: JSON.stringify( { key, owner, pageId: original.pageid, witness: witness.revisions[ 0 ].revid,
			exactSlots: true, revisions: revisions.slice( 0, index + 1 ).map( ( item ) => item.revid ) } )
	} );
}

module.exports = { historyFixture, verifyHistoryFixture, readOwner, historyApiJson };
