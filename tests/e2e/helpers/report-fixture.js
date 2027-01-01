/* eslint-env node */
'use strict';

// HIST-8, TYPES-2/4, CARGO-1/3. A separate migrated site per integration.
const { test, expect } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );
const { readOwner } = require( './history-fixture' );
const { hostedMode, hostedIdentity, verifyRights, mediaWitness } = require( './hosted-provider-site' );

const active = new WeakMap();
const marker = 'Dedicated automated Layers history acceptance page.';

async function reportFixture( context, kind ) {
	const isolated = process.env.LAYERS_E2E_DISPOSABLE === '1';
	let config;
	if ( isolated ) {
		const key = 'LAYERS_' + kind.toUpperCase() + '_ACCEPTANCE';
		test.skip( !process.env[ key ], 'Requires a separate seeded ' + kind + ' site' );
		config = JSON.parse( process.env[ key ] );
		config.username = process.env[ key + '_USER' ];
		config.password = process.env[ key + '_PASSWORD' ];
		expect( Boolean( config.username && config.password ) ).toBe( true );
		expect( config.batch ).toMatch( /^[a-z0-9]{1,12}$/ );
		expect( config.base ).toMatch( new RegExp( '^http://localhost:8080/layers_m4_' + kind + '_[a-z0-9_]+$' ) );
	} else {
		const file = process.env.LAYERS_ACCEPTANCE_CONFIG ||
			( process.env.TEMP ? path.join( process.env.TEMP, 'layers-original-session.json' ) : null );
		test.skip( !file || !fs.existsSync( file ), 'Requires an explicitly provisioned pilot owner' );
		config = JSON.parse( fs.readFileSync( file, 'utf8' ).replace( /^\uFEFF/, '' ) );
		expect( config.base ).toMatch( /^http:\/\/(?:localhost|127\.0\.0\.1):8080(?:\/(?:index\.php)?)?$/ );
		config.base = new URL( config.base ).origin;
	}
	const { base, username, password, batch } = config;
	const hosted = hostedMode();
	const identity = hosted ? await hostedIdentity( context.request, base, kind ) : null;
	const api = async ( data, post = false ) => {
		const params = { ...data, format: 'json', formatversion: '2' };
		const response = post ?
			await context.request.post( base + '/api.php', { form: params, maxRedirects: 0 } ) :
			await context.request.get( base + '/api.php', { params, maxRedirects: 0 } );
		const result = await response.json();
		if ( result.error ) {
			throw new Error( data.action + ': ' + result.error.code );
		}
		return result;
	};
	const site = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
	expect( site.general.scriptpath ).toBe( isolated ? new URL( base ).pathname : '' );
	if ( isolated ) {
		expect( site.extensions.some( e => e.name === 'Cargo' ) ).toBe( kind === 'cargo' );
		expect( site.general.layerspagehistorymigrated ).toBe( true );
	} else if ( kind === 'search' ) {
		test.skip( !site.general.layerspagehistorymigrated, 'Requires a migrated site' );
	}
	const token = await api( { action: 'query', meta: 'tokens', type: 'login' } );
	const login = await api( { action: 'login', lgname: username, lgpassword: password,
		lgtoken: token.query.tokens.logintoken }, true );
	expect( login.login.result ).toBe( 'Success' );
	if ( hosted ) {
		const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
		expect( user.name ).toBe( username );
		verifyRights( user, [ 'read', 'edit', 'createpage', 'editlayers',
			...( kind === 'cargo' ? [ 'recreatecargodata', 'runcargoqueries' ] : [] ) ], [ 'layers-admin', 'deleterevision', 'noratelimit' ] );
	}
	const csrfToken = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
	const owner = 'Layers_browser_acceptance' + ( isolated ? '_' + kind + '_' + batch + '_owner' : '' );
	const isolationPageTitle = isolated ? owner.replace( /_owner$/, '_isolation' ) : owner + '_isolation';
	const records = {};
	const checkPage = async ( key, title ) => {
		const page = await readOwner( api, title );
		const original = page.revisions[ 0 ];
		const { revid, timestamp, slots } = original;
		if ( isolated ) {
			expect( { title, pageId: page.pageid, revid } ).toEqual( config[ key ] );
			expect( Date.parse( site.general.time ) - Date.parse( timestamp ) ).toBeGreaterThanOrEqual( 600000 );
			expect( slots.main.content ).toBe( key === 'owner' ? marker : 'Dedicated Cargo isolation page.' );
			if ( key === 'isolation' ) {
				expect( slots.layers ).toBeUndefined();
			}
		} else {
			if ( kind === 'cargo' ) {
				expect( page.pageid ).toBe( key === 'owner' ? 228 : 230 );
			}
			if ( key === 'owner' && !( original.user === username && slots.main.content === marker ) ) {
				expect( Date.parse( site.general.time ) - Date.parse( timestamp ) ).toBeGreaterThanOrEqual( 600000 );
			}
		}
		records[ title ] = { original, pageId: page.pageid, revisions: [ revid ] };
		return page;
	};
	const initialPageData = await checkPage( 'owner', owner );
	const initialIsoPage = kind === 'cargo' ? await checkPage( 'isolation', isolationPageTitle ) : null;
	const pageId = initialPageData.pageid;
	const initialRevId = initialPageData.revisions[ 0 ].revid;
	const initialMainText = initialPageData.revisions[ 0 ].slots.main.content;
	const initialSnapshot = ( await api( { action: 'layersread', owner, revid: initialRevId } ) ).layersread.snapshot;
	if ( isolated ) {
		expect( initialSnapshot ).toEqual( JSON.parse( initialPageData.revisions[ 0 ].slots.layers.content ) );
		expect( initialSnapshot.surfaces ).toHaveLength( 1 );
		expect( initialSnapshot.surfaces[ 0 ] ).toMatchObject( {
			id: 'presentation', kind: 'slide', label: 'Welcome Slide', readingOrder: [ 'title' ],
			layers: [ { id: 'title', type: 'text', text: 'Visual ideas — 世界', x: 99, y: 60, visible: true } ]
		} );
		const media = hosted && kind === 'search' ? await Promise.all( [ 'Layers migration fixture B.pdf', 'B010.jpg', 'B020.jpg' ]
			.map( filename => mediaWitness( api, base, filename ) ) ) : [];
		active.set( context, { api, records, kind, identity, base, media } );
	}
	// A revision from a later read alone is not a safe cleanup base.
	const confirm = async ( revid, title = owner ) => {
		const { pageId: id, revisions } = records[ title ];
		const page = await readOwner( api, title );
		expect( page.pageid ).toBe( id );
		expect( page.revisions[ 0 ] ).toMatchObject( {
			revid, parentid: revisions[ revisions.length - 1 ], user: username
		} );
		revisions.push( revid );
		return revid;
	};
	return { api, base, username, isolated, batch: isolated ? batch : '', csrfToken, confirm,
		owner, pageId, initialRevId, initialMainText, initialSnapshot, isolationPageTitle, initialIsoPage };
}

async function verifyReportFixture( { context }, testInfo ) {
	const state = active.get( context );
	if ( !state ) {
		return;
	}
	active.delete( context );
	const { api, records, kind, identity, base, media } = state;
	if ( identity ) {
		expect( await hostedIdentity( context.request, base, kind ) ).toEqual( identity );
		for ( const file of media ) { expect( await mediaWitness( api, base, file.filename ) ).toEqual( file ); }
	}
	for ( const [ title, { pageId, original, revisions } ] of Object.entries( records ) ) {
		const final = await readOwner( api, title );
		expect( final.pageid ).toBe( pageId );
		expect( final.revisions[ 0 ].revid ).toBe( revisions[ revisions.length - 1 ] );
		expect( final.revisions[ 0 ].slots ).toEqual( original.slots );
		await testInfo.attach( kind + '-readback', { contentType: 'application/json',
			body: JSON.stringify( { title, pageId, revisions, exactSlots: true } ) } );
	}
}

module.exports = { reportFixture, verifyReportFixture };
