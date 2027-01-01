/* eslint-env node */
/** OPS-3/4, HIST-1/2/4/6/7. Create fresh synthetic history owners. Never overwrite or reset a page. */
const assert = require( 'node:assert/strict' );
const fs = require( 'fs' );
const { request } = require( 'playwright' );
const { hostedMode, hostedIdentity, verifyRights } = require( '../helpers/hosted-history-site' );

const keys = [
	'draft', 'conflict', 'old', 'flags', 'lost', 'summary', 'diff', 'tools', 'refusal',
	'inline', 'bound', 'file', 'named', 'rename', 'fields', 'create', 'default',
	'formats', 'types', 'properties', 'move'
];

async function seed() {
	const env = process.env;
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	const legacy = process.argv[ 2 ] === 'shared';
	assert( legacy || process.argv[ 2 ] === 'migrated' );
	const prefix = legacy ? 'LAYERS_HISTORY_SHARED_' : 'LAYERS_HISTORY_';
	const base = env[ prefix + 'SERVER' ];
	const batch = env.LAYERS_HISTORY_BATCH;
	const filename = env[ prefix + 'SEED' ];
	assert.match( base, /^http:\/\/localhost:8080\/layers_m4_history_[a-z0-9_]+$/ );
	assert.match( batch, /^[a-z0-9]+$/ );
	assert( filename && !fs.existsSync( filename ), 'Choose a new receipt path' );
	assert( env.LAYERS_SEED_USERNAME && env.LAYERS_SEED_PASSWORD );
	const client = await request.newContext();
	const hosted = hostedMode();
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
		const site = ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general;
		if ( hosted ) {
			await hostedIdentity( client, base, legacy ? 'shared' : 'migrated', !legacy );
		}
		assert.equal( site.scriptpath, new URL( base ).pathname );
		assert.equal( site.layerspagehistorymigrated, !legacy );
		const token = ( type ) => api( { action: 'query', meta: 'tokens', type } );
		const login = await api( { action: 'login', lgname: env.LAYERS_SEED_USERNAME,
			lgpassword: env.LAYERS_SEED_PASSWORD, lgtoken: ( await token( 'login' ) ).query.tokens.logintoken }, true );
		assert.equal( login.login.result, 'Success' );
		if ( hosted ) {
			const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
			assert.equal( user.name, env.LAYERS_SEED_USERNAME );
			verifyRights( user, [ 'edit', 'createpage', 'editlayers', 'upload' ], [ 'layers-admin', 'rollback', 'suppressredirect' ] );
		}
		const csrf = ( await token( 'csrf' ) ).query.tokens.csrftoken;
		const entries = [ ...( legacy ? [ 'shared', 'adopt', 'confirm', 'fileadopt', 'journey', 'isolation' ] : keys ), 'witness' ];
		const titleFor = ( key ) => 'Layers_browser_acceptance_' + batch + '_' + key;
		const existing = ( await api( { action: 'query', titles: entries.map( titleFor ).join( '|' ) } ) ).query.pages;
		assert.equal( existing.length, entries.length );
		assert( existing.every( page => page.missing ), 'Use a fresh batch for every replay' );
		const receipt = {};
		const snapshot = { schemaVersion: 1, surfaces: [ {
			id: 'presentation', kind: 'slide', label: 'Welcome Slide',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'title', type: 'text', text: 'History acceptance',
				x: 40, y: 60, fontSize: 20, color: '#000000', visible: true } ]
		} ] };
		for ( const [ index, key ] of entries.entries() ) {
			const title = titleFor( key );
			const { edit } = await api( { action: 'edit', title, createonly: 1, token: csrf,
				text: 'Dedicated automated Layers history acceptance page.' }, true );
			assert.equal( edit.result, 'Success' );
			const { layerspublish } = await api( { action: 'layerspublish', owner: title, pageid: edit.pageid,
				baserevid: edit.newrevid, token: csrf, data: JSON.stringify( snapshot ) }, true );
			assert.equal( layerspublish.result, 'Success' );
			const page = ( await api( { action: 'query', titles: title, prop: 'revisions',
				rvslots: '*', rvprop: 'ids|content' } ) ).query.pages[ 0 ];
			const saved = page.revisions[ 0 ];
			assert.equal( page.pageid, edit.pageid );
			assert.equal( saved.revid, layerspublish.revid );
			assert.equal( saved.parentid, edit.newrevid );
			assert.equal( saved.slots.main.content, 'Dedicated automated Layers history acceptance page.' );
			assert.deepEqual( JSON.parse( saved.slots.layers.content ), snapshot );
			receipt[ key ] = { title, pageId: page.pageid, revid: saved.revid };
			// Protect the ordinary synthetic editor from native new-user Save
			// quotas. Only wait after fully acknowledged publications.
			if ( hosted && ( index + 1 ) % 10 === 0 && index + 1 < entries.length ) {
				await new Promise( resolve => setTimeout( resolve, 61000 ) );
			}
		}
		fs.writeFileSync( filename, JSON.stringify( receipt, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
	} finally {
		await client.dispose();
	}
}

seed().catch( ( error ) => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
