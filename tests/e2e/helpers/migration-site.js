/* eslint-env node */
/** HIST-4/8, SEARCH. Never use the general browser server for a migration. */
const { test, expect } = require( '@playwright/test' );
const { execFileSync } = require( 'child_process' );
const { createHash } = require( 'crypto' );
const fs = require( 'fs' );
const path = require( 'path' );
const os = require( 'os' );

// The hosted mode is opt-in and uses the existing event wiki's core and exact
// Layers package. Historical fixture calls retain their verified Docker path.
function hostedSettings( root, conf ) {
	if ( process.env.LAYERS_M4_MIGRATION_HOSTED !== '1' ) {
		return null;
	}
	expect( process.env.GITHUB_ACTIONS ).toBe( 'true' );
	expect( process.env.CI ).toBe( 'true' );
	expect( process.env.LAYERS_E2E_DISPOSABLE ).toBe( '1' );
	const core = fs.realpathSync( path.join( os.homedir(), 'mediawiki' ) );
	expect( core ).toBe( path.join( os.homedir(), 'mediawiki' ) );
	expect( fs.realpathSync( root ) ).toBe( root );
	expect( fs.realpathSync( conf ) ).toBe( conf );
	expect( fs.realpathSync( root + '/db' ) ).toBe( root + '/db' );
	expect( fs.realpathSync( root + '/uploads' ) ).toBe( root + '/uploads' );
	const layers = fs.realpathSync( root + '/Layers' );
	expect( layers ).toBe( fs.realpathSync( core + '/extensions/Layers' ) );
	expect( fs.lstatSync( conf ).isFile() ).toBe( true );
	const confHash = createHash( 'sha256' ).update( fs.readFileSync( conf ) ).digest( 'hex' );
	const env = { ...process.env, MW_INSTALL_PATH: core, MW_CONFIG_FILE: conf };
	return {
		core, layers, confHash,
		run: ( command, options ) => execFileSync( 'php', command, { ...options, cwd: core, env } )
	};
}

const hostedScopes = new Set( [
	'--file=Layers_migration_fixture_A.png',
	'--file=Layers_migration_fixture_B.pdf',
	'--file=Layers_migration_fixture_C.png',
	'--page=Layers migration fixture/Direct',
	'--page=Layers migration fixture/Slides 1',
	'--page=Layers migration fixture/Slides 2',
	'--page=Template:Layers migration fixture frame',
	'--page=Layers migration fixture/Template',
	'--page=Layers migration fixture/Taken',
	'--page=Layers migration fixture/Uses C',
	'--page=Project:Layers migration fixture',
	'--slide=Layers_migration_fixture_slide_two'
] );

// Only disposable SQLite installations can use either route. Verify the
// actual CLI identity before every maintenance action, including the marker.
function maintenance( name, header ) {
	expect( name ).toMatch( /^layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/ );
	const root = '/tmp/' + name;
	const conf = root + '/LocalSettings.php';
	const hosted = hostedSettings( root, conf );
	const fields = [ name, '/' + name, 'sqlite', name, root + '/db', root + '/uploads', conf ];
	if ( hosted ) {
		fields.push( hosted.core, hosted.layers, hosted.confHash );
	}
	const identity = fields.join( '|' );
	expect( header ).toBe( createHash( 'sha256' ).update( identity ).digest( 'hex' ) );
	const local = [ 'exec', '-i', 'mediawiki-145', 'runuser', '-u', 'www-data', '--', 'env',
		'MW_INSTALL_PATH=/var/www/html', 'MW_CONFIG_FILE=' + conf, 'php' ];
	const verify = () => {
		if ( hosted ) {
			const result = hosted.run( [ hosted.core + '/maintenance/run.php', 'eval', '--conf', conf ], {
				encoding: 'utf8', input: 'echo "LAYERS_E2E_IDENTITY=" . implode("|", wfLayersE2eMigrationIdentity()) . PHP_EOL;\n'
			} );
			expect( result.split( /\r?\n/ ) ).toContain( 'LAYERS_E2E_IDENTITY=' + identity );
			return;
		}
		const input = 'echo implode("|", [MediaWiki\\WikiMap\\WikiMap::getCurrentWikiId(), $wgScriptPath, ' +
			'$wgDBtype, $wgDBname, realpath($wgSQLiteDataDir), realpath($wgUploadDirectory), realpath(MW_CONFIG_FILE)]);\n';
		const check = execFileSync( 'docker', [ ...local, 'maintenance/run.php', 'eval', '--conf', conf ],
			{ encoding: 'utf8', input } );
		expect( check ).toContain( identity );
	};
	verify();
	const migrate = ( option, commit = false ) => {
		expect( name ).toMatch( /_(bare|migration)[0-9]+_[a-z0-9]+$/ );
		expect( typeof commit ).toBe( 'boolean' );
		if ( option ) {
			expect( option ).toMatch( /^--(file|page|slide)=/ );
			if ( hosted ) {
				expect( hostedScopes.has( option ) && /_migration[0-9]+_/.test( name ) ).toBe( true );
			}
		}
		verify();
		const command = [ root + '/Layers/maintenance/migrateLayersToPageHistory.php', '--conf', conf ];
		if ( option ) {
			command.push( option );
		}
		if ( commit ) {
			command.push( '--commit' );
		}
		const options = { encoding: 'utf8', stdio: 'pipe' };
		return hosted ? hosted.run( command, { ...options, timeout: 120000 } ) :
			execFileSync( 'docker', [ ...local, ...command ], options );
	};
	migrate.enableOwnerNamespaces = () => {
		expect( name ).toMatch( /_migration[0-9]+_[a-z0-9]+$/ );
		verify();
		const marker = root + '/enable-owner-namespaces';
		if ( hosted ) {
			fs.writeFileSync( marker, '', { flag: 'wx', mode: 0o600 } );
		} else {
			execFileSync( 'docker', [ 'exec', 'mediawiki-145', 'touch', marker ] );
		}
	};
	return migrate;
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
	const header = response.headers()[ 'x-layers-e2e-identity' ];
	let hostedRun;
	if ( process.env.LAYERS_M4_MIGRATION_HOSTED === '1' ) {
		expect( config.identity ).toBe( header );
		hostedRun = maintenance( name, header );
	}
	const token = async type => ( await api( { action: 'query', meta: 'tokens', type } ) ).query.tokens;
	const login = await api( { action: 'login', lgname: username, lgpassword: password,
		lgtoken: ( await token( 'login' ) ).logintoken }, true );
	expect( login.login.result ).toBe( 'Success' );

	if ( lane === 'migration' ) {
		const runMigration = hostedRun || maintenance( name, header );
		// Simulate the administrator's settings change only after both identity checks.
		const enableOwnerNamespaces = () => runMigration.enableOwnerNamespaces();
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
