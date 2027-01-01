/* eslint-env node */
/** TYPES-2/4, HIST-8, CARGO-1/3. Seed a disposable search OR stock Cargo site. */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'fs' );
const { request } = require( 'playwright' );
const { hostedMode, hostedIdentity, verifyRights } = require( '../helpers/hosted-provider-site' );

async function seed() {
	const env = process.env;
	const kind = process.argv[ 2 ];
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert( [ 'cargo', 'search' ].includes( kind ) );
	const prefix = 'LAYERS_' + kind.toUpperCase() + '_';
	const base = env[ prefix + 'SERVER' ];
	const batch = env[ prefix + 'BATCH' ];
	const filename = env[ prefix + 'SEED' ];
	assert.match( base, new RegExp( '^http://localhost:8080/layers_m4_' + kind + '_[a-z0-9_]+$' ) );
	assert.match( batch, /^[a-z0-9]{1,12}$/ );
	assert( filename && !fs.existsSync( filename ), 'Choose a new receipt path' );
	assert( env.LAYERS_SEED_USERNAME && env.LAYERS_SEED_PASSWORD );
	const client = await request.newContext();
	const api = async ( fields, write = false ) => {
		const params = { ...fields, format: 'json', formatversion: 2 };
		const response = await client.fetch( base + '/api.php', {
			maxRedirects: 0, method: write ? 'POST' : 'GET', ...( write ? { form: params } : { params } )
		} );
		assert( response.ok() );
		const result = await response.json();
		assert( !result.error, result.error?.code );
		return result;
	};
	try {
		if ( hostedMode() ) { await hostedIdentity( client, base, kind ); }
		const site = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
		assert.equal( site.general.scriptpath, new URL( base ).pathname );
		assert.equal( site.general.layerspagehistorymigrated, true );
		assert.equal( site.extensions.some( e => e.name === 'Cargo' ), kind === 'cargo' );
		const token = type => api( { action: 'query', meta: 'tokens', type } );
		const login = await api( { action: 'login', lgname: env.LAYERS_SEED_USERNAME,
			lgpassword: env.LAYERS_SEED_PASSWORD, lgtoken: ( await token( 'login' ) ).query.tokens.logintoken }, true );
		assert.equal( login.login.result, 'Success' );
		if ( hostedMode() ) {
			const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
			assert.equal( user.name, env.LAYERS_SEED_USERNAME );
			verifyRights( user, [ 'read', 'edit', 'createpage', 'editlayers' ], [ 'noratelimit', 'layers-admin', 'deleterevision' ] );
		}
		const csrf = ( await token( 'csrf' ) ).query.tokens.csrftoken;
		const keys = kind === 'cargo' ? [ 'owner', 'isolation' ] : [ 'owner' ];
		const titleFor = key => 'Layers_browser_acceptance_' + kind + '_' + batch + '_' + key;
		const existing = ( await api( { action: 'query', titles: keys.map( titleFor ).join( '|' ) } ) ).query.pages;
		assert.equal( existing.length, keys.length );
		assert( existing.every( page => page.missing ), 'Use a fresh batch for every replay' );
		const receipt = { base, batch };
		if ( kind === 'search' ) {
			const files = ( await api( { action: 'query', prop: 'imageinfo',
				titles: 'File:Layers migration fixture B.pdf|File:B010.jpg|File:B020.jpg',
				iiprop: 'timestamp|sha1|size|mime' } ) ).query.pages;
			assert.equal( files.length, 3 );
			for ( const file of files ) {
				assert.equal( file.imagerepository, 'local' );
				assert.equal( file.imageinfo[ 0 ].width, 800 );
				assert.equal( file.imageinfo[ 0 ].height, 600 );
				if ( file.title.endsWith( '.pdf' ) ) {
					assert( file.imageinfo[ 0 ].pagecount >= 2 );
				}
			}
			receipt.files = files;
		}
		const snapshot = { schemaVersion: 1, surfaces: [ {
			id: 'presentation', kind: 'slide', label: 'Welcome Slide',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'title', type: 'text', text: 'Visual ideas — 世界',
				x: 99, y: 60, fontSize: 24, color: '#000000', visible: true } ],
			readingOrder: [ 'title' ]
		} ] };
		for ( const key of keys ) {
			const title = titleFor( key );
			const text = key === 'owner' ? 'Dedicated automated Layers history acceptance page.' : 'Dedicated Cargo isolation page.';
			const { edit } = await api( { action: 'edit', title, createonly: 1, token: csrf, text }, true );
			assert.equal( edit.result, 'Success' );
			let revid = edit.newrevid;
			if ( key === 'owner' ) {
				const { layerspublish } = await api( { action: 'layerspublish', owner: title, pageid: edit.pageid,
					baserevid: revid, token: csrf, data: JSON.stringify( snapshot ) }, true );
				assert.equal( layerspublish.result, 'Success' );
				revid = layerspublish.revid;
			}
			const page = ( await api( { action: 'query', titles: title, prop: 'revisions',
				rvslots: '*', rvprop: 'ids|content' } ) ).query.pages[ 0 ];
			const saved = page.revisions[ 0 ];
			assert.equal( page.pageid, edit.pageid );
			assert.equal( saved.revid, revid );
			assert.equal( saved.slots.main.content, text );
			if ( key === 'owner' ) {
				assert.equal( saved.parentid, edit.newrevid );
				assert.deepEqual( JSON.parse( saved.slots.layers.content ), snapshot );
			} else {
				assert.equal( saved.slots.layers, undefined );
			}
			receipt[ key ] = { title, pageId: page.pageid, revid };
		}
		fs.writeFileSync( filename, JSON.stringify( receipt, null, 2 ) + '\n', { flag: 'wx' } );
	} finally {
		await client.dispose();
	}
}

seed().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
