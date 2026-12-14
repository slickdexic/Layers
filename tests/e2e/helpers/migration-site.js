/* eslint-env node */
/** HIST-4/8, SEARCH. Never use the general browser server for a migration. */
const { test, expect } = require( '@playwright/test' );
const { execFileSync } = require( 'child_process' );
const { createHash } = require( 'crypto' );
const fs = require( 'fs' );

// Only the disposable SQLite installation can use this route. The fixture exposes
// a digest of the same ordered fields during web startup. Check both processes.
function maintenance( name, header ) {
	expect( name ).toMatch( /^layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/ );
	const root = '/tmp/' + name;
	const conf = root + '/LocalSettings.php';
	const identity = [ name, '/' + name, 'sqlite', name, root + '/db', root + '/uploads', conf ].join( '|' );
	expect( header ).toBe( createHash( 'sha256' ).update( identity ).digest( 'hex' ) );
	const args = [ 'exec', '-i', 'mediawiki-145', 'runuser', '-u', 'www-data', '--', 'env',
		'MW_INSTALL_PATH=/var/www/html', 'MW_CONFIG_FILE=' + conf, 'php' ];
	const input = 'echo implode("|", [MediaWiki\\WikiMap\\WikiMap::getCurrentWikiId(), $wgScriptPath, ' +
		'$wgDBtype, $wgDBname, realpath($wgSQLiteDataDir), realpath($wgUploadDirectory), realpath(MW_CONFIG_FILE)]);\n';
	const check = execFileSync( 'docker', [ ...args, 'maintenance/run.php', 'eval', '--conf', conf ],
		{ encoding: 'utf8', input } );
	expect( check ).toContain( identity );
	return ( option, commit = false ) => {
		expect( name ).toMatch( /_(bare|migration)[0-9]+_[a-z0-9]+$/ );
		const command = [ ...args, root + '/Layers/maintenance/migrateLayersToPageHistory.php', '--conf', conf ];
		if ( option ) {
			expect( option ).toMatch( /^--(file|page|slide)=/ );
			command.push( option );
		}
		if ( commit ) {
			command.push( '--commit' );
		}
		return execFileSync( 'docker', command, { encoding: 'utf8', stdio: 'pipe' } );
	};
}

function siteName( base, lane ) {
	expect( base ).toMatch( /^http:\/\/localhost:8080\/layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/ );
	const name = new URL( base ).pathname.slice( 1 );
	expect( name.split( '_' )[ 3 ].replace( /[0-9]+$/, '' ) ).toBe( lane );
	return name;
}

async function migrationSite( context, lane ) {
	const prefix = 'LAYERS_M4_' + lane.toUpperCase() + '_';
	const receipt = process.env[ prefix + 'SEED' ];
	test.skip( !receipt, 'Requires a separate synthetic ' + lane + ' fixture' );
	expect( process.env.LAYERS_E2E_DISPOSABLE ).toBe( '1' );
	const config = JSON.parse( fs.readFileSync( receipt, 'utf8' ) );
	const { base } = config;
	const username = process.env[ prefix + 'USERNAME' ];
	const password = process.env[ prefix + 'PASSWORD' ];
	expect( Boolean( username && password ) ).toBe( true );
	const name = siteName( base, lane );
	const api = async ( data, post = false ) => {
		const params = { ...data, format: 'json', formatversion: '2' };
		const response = post ?
			await context.request.post( base + '/api.php', { form: params, maxRedirects: 0 } ) :
			await context.request.get( base + '/api.php', { params, maxRedirects: 0 } );
		expect( response.ok() ).toBe( true );
		return response.json();
	};
	const response = await context.request.get( base + '/api.php', {
		params: { action: 'query', meta: 'siteinfo', siprop: 'general|extensions', format: 'json', formatversion: 2 },
		maxRedirects: 0
	} );
	expect( response.ok() ).toBe( true );
	const { general, extensions } = ( await response.json() ).query;
	expect( general.wikiid ).toBe( name );
	expect( general.scriptpath ).toBe( '/' + name );
	expect( general.layerspagehistorymigrated ).toBe( lane === 'bare' );
	expect( extensions.map( item => item.name ) ).toContain( 'Layers' );
	expect( extensions.map( item => item.name ) ).not.toContain( 'Cargo' );
	const token = async type => ( await api( { action: 'query', meta: 'tokens', type } ) ).query.tokens;
	const login = await api( { action: 'login', lgname: username, lgpassword: password,
		lgtoken: ( await token( 'login' ) ).logintoken }, true );
	expect( login.login.result ).toBe( 'Success' );

	if ( lane === 'migration' ) {
		const runMigration = maintenance( name, response.headers()[ 'x-layers-e2e-identity' ] );
		// Simulate the administrator's settings change only after both identity checks.
		const enableOwnerNamespaces = () => {
			execFileSync( 'docker', [ 'exec', 'mediawiki-145', 'touch', '/tmp/' + name + '/enable-owner-namespaces' ] );
		};
		return { api, base, runMigration, username, enableOwnerNamespaces };
	}
	const owner = 'Layers_browser_acceptance';
	expect( config.owner ).toBe( owner );
	const latest = async () => {
		const record = ( await api( { action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|timestamp|user|content|tags|comment', rvslots: '*' } ) ).query.pages[ 0 ];
		expect( record.pageid ).toBe( config.pageId );
		return record.revisions[ 0 ];
	};
	const initial = await latest();
	expect( initial.revid ).toBe( config.revision );
	expect( initial.user ).toBe( username );
	expect( Date.parse( general.time ) - Date.parse( initial.timestamp ) ).toBeGreaterThanOrEqual( 600000 );
	const initialMainText = 'Dedicated automated Layers history acceptance page.';
	expect( initial.slots.main.content ).toBe( initialMainText );
	const initialSnapshot = JSON.parse( initial.slots.layers.content );
	expect( initialSnapshot ).toEqual( config.snapshot );
	expect( initialSnapshot.surfaces.map( item => item.id ) ).toEqual( [ 'presentation' ] );
	const read = await api( { action: 'layersread', owner, revid: initial.revid } );
	expect( read.layersread.snapshot ).toEqual( initialSnapshot );
	const csrfToken = ( await token( 'csrf' ) ).csrftoken;
	let head = initial.revid;
	const acknowledge = async publication => {
		expect( publication?.result ).toBe( 'Success' );
		const current = await latest();
		expect( current.revid ).toBe( publication.revid );
		expect( current.revid ).toBeGreaterThan( head );
		expect( current.parentid ).toBe( head );
		expect( current.user ).toBe( username );
		head = current.revid;
		return current;
	};
	const restore = async () => {
		if ( head !== initial.revid ) {
			expect( ( await latest() ).revid, 'Refusing to overwrite a newer edit' ).toBe( head );
			const restored = await api( { action: 'layerspublish', owner, baserevid: head,
				data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
				summary: 'Restore synthetic migration acceptance page', token: csrfToken }, true );
			const after = await acknowledge( restored.layerspublish );
			expect( after.slots.main.content ).toBe( initialMainText );
			expect( JSON.parse( after.slots.layers.content ) ).toEqual( initialSnapshot );
			head = initial.revid;
		}
	};
	return { api, base, owner, pageId: config.pageId, initialRevId: initial.revid, initialMainText,
		initialSnapshot, csrfToken, acknowledge, restore };
}

module.exports = { migrationSite, maintenance, siteName };
