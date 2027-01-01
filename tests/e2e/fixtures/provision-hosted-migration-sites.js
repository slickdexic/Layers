/* eslint-env node */
'use strict';

/**
 * HIST-4/8, SEARCH, OPS-1/4. Three fresh hosted SQLite fixtures on the existing
 * runner loopback PHP server. Never run this against a maintained wiki.
 */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { randomBytes } = require( 'node:crypto' );
const { execFileSync } = require( 'node:child_process' );

const env = process.env;
const lanes = [ 'shown', 'bare', 'migration' ];
const base = 'http://localhost:8080';

function verifyHosted() {
	assert.equal( env.GITHUB_ACTIONS, 'true' );
	assert.equal( env.CI, 'true' );
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert.equal( env.LAYERS_M4_MIGRATION_HOSTED, '1' );
	assert.equal( env.MW_SERVER, base );
	assert.match( env.GITHUB_SHA, /^[a-f0-9]{40}$/ );
	assert.match( env.GITHUB_RUN_ID, /^\d+$/ );
	assert.match( env.GITHUB_RUN_ATTEMPT, /^\d+$/ );
	assert( env.RUNNER_TEMP && env.GITHUB_ENV && env.GITHUB_WORKSPACE );
	const core = fs.realpathSync( path.join( os.homedir(), 'mediawiki' ) );
	assert.equal( core, path.join( os.homedir(), 'mediawiki' ) );
	assert.match( core, /^\/[A-Za-z0-9_./-]+$/ );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const envFile = fs.realpathSync( env.GITHUB_ENV );
	assert( envFile.startsWith( temp + path.sep ) );
	const workspace = fs.realpathSync( env.GITHUB_WORKSPACE );
	const git = ( args ) => execFileSync( 'git', [ '-C', workspace, ...args ] );
	assert.equal( git( [ 'rev-parse', 'HEAD' ] ).toString().trim(), env.GITHUB_SHA );
	const layers = fs.realpathSync( path.join( core, 'extensions/Layers' ) );
	assert.equal( layers, path.join( core, 'extensions/Layers' ) );
	for ( const relative of [ 'extension.json', 'tests/e2e/fixtures/migration-identity.php',
		'tests/e2e/fixtures/seed-migration-sites.js', 'tests/e2e/helpers/migration-site.js',
		'tests/e2e/helpers/hosted-migration-witness.js', 'tests/e2e/fixtures/verify-hosted-migration-sites.js' ] ) {
		assert( fs.readFileSync( path.join( layers, relative ) ).equals(
			git( [ 'show', env.GITHUB_SHA + ':' + relative ] ) ), 'Installed migration source differs from the event commit' );
	}
	return { core, layers, temp, envFile };
}

function runPhp( core, conf, args ) {
	return execFileSync( 'php', args, { cwd: core, env: { ...env, MW_INSTALL_PATH: core, MW_CONFIG_FILE: conf },
		stdio: [ 'ignore', 'pipe', 'pipe' ], encoding: 'utf8', timeout: 180000 } );
}

function prepareEntryPoints( core, name, root, conf ) {
	const web = path.join( core, name );
	fs.mkdirSync( web, { mode: 0o700 } );
	assert.equal( fs.realpathSync( web ), web );
	// Fixed front controllers only. Do not expose the private settings or database.
	for ( const entry of [ 'index.php', 'api.php', 'load.php', 'rest.php', 'thumb.php' ] ) {
		assert( fs.statSync( path.join( core, entry ) ).isFile() );
		const wrapper = '<?php\n' +
			"if ( PHP_SAPI !== 'fpm-fcgi' || getenv( 'LAYERS_HOSTED_TRANSPORT' ) !== 'apache-fpm' || " +
			"!in_array( $_SERVER['REMOTE_ADDR'] ?? '', [ '127.0.0.1', '::1' ], true ) ) { http_response_code( 403 ); exit; }\n" +
			"define( 'MW_INSTALL_PATH', '" + core + "' );\n" +
			"define( 'MW_CONFIG_FILE', '" + conf + "' );\n" +
			"require '" + core + '/' + entry + "';\n";
		fs.writeFileSync( path.join( web, entry ), wrapper, { flag: 'wx', mode: 0o600 } );
	}
	for ( const dir of [ 'resources', 'skins', 'extensions' ] ) {
		assert( fs.statSync( path.join( core, dir ) ).isDirectory() );
		fs.symlinkSync( path.join( core, dir ), path.join( web, dir ), 'dir' );
	}
	fs.symlinkSync( path.join( root, 'uploads' ), path.join( web, 'images' ), 'dir' );
}

async function seedLane( host, lane ) {
	const suffix = randomBytes( 6 ).toString( 'hex' );
	const name = 'layers_m4_mig' + env.GITHUB_RUN_ID + '_' + lane + env.GITHUB_RUN_ATTEMPT + '_' + suffix;
	assert.match( name, /^layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/ );
	const root = '/tmp/' + name;
	const conf = root + '/LocalSettings.php';
	const server = base + '/' + name;
	const username = 'Layers ' + lane.charAt( 0 ).toUpperCase() + lane.slice( 1 ) + ' Seed';
	const password = randomBytes( 24 ).toString( 'hex' );
	const receipt = path.join( host.temp, name + '-seed.json' );
	const passfile = path.join( host.temp, name + '-password' );
	const prefix = 'LAYERS_M4_' + lane.toUpperCase() + '_';
	// eslint-disable-next-line no-console
	console.log( '::add-mask::' + password );
	assert( !fs.existsSync( root ) && !fs.existsSync( path.join( host.core, name ) ) );
	fs.mkdirSync( root, { mode: 0o700 } );
	assert.equal( fs.realpathSync( root ), root );
	for ( const child of [ 'db', 'uploads', 'deleted', 'cache', 'tmp', 'exports' ] ) {
		fs.mkdirSync( path.join( root, child ), { mode: 0o700 } );
	}
	fs.symlinkSync( host.layers, path.join( root, 'Layers' ), 'dir' );
	fs.writeFileSync( passfile, password, { mode: 0o600, flag: 'wx' } );
	try {
		runPhp( host.core, conf, [ host.core + '/maintenance/install.php', '--dbtype=sqlite',
			'--dbname=' + name, '--dbpath=' + root + '/db', '--confpath=' + root,
			'--server=' + base, '--scriptpath=/' + name, '--lang=en', '--passfile=' + passfile,
			'Layers Migration Fixture ' + lane, username ] );
	} finally {
		fs.unlinkSync( passfile );
	}
	assert.equal( fs.realpathSync( conf ), conf );
	assert( fs.lstatSync( conf ).isFile() );
	fs.chmodSync( conf, 0o600 );
	fs.appendFileSync( conf, '\n' +
		"define( 'LAYERS_E2E_HOSTED_MIGRATION', true );\n" +
		"$wgUploadDirectory = '" + root + "/uploads';\n" +
		"$wgUploadPath = '/" + name + "/images';\n" +
		"$wgDeletedDirectory = '" + root + "/deleted';\n" +
		"$wgTmpDirectory = '" + root + "/tmp';\n" +
		"$wgCacheDirectory = '" + root + "/cache';\n" +
		"$wgLayersExportDirectory = '" + root + "/exports';\n" +
		"$wgMainCacheType = CACHE_NONE;\n" +
		"$wgParserCacheType = CACHE_NONE;\n" +
		"$wgEnableUploads = true;\n" +
		"$wgFileExtensions[] = 'pdf';\n" +
		"$wgPdfHandlerDpi = 150;\n" +
		"$wgJobRunRate = 1;\n" +
		"$wgGroupPermissions['user']['editlayers'] = true;\n" +
		"$wgGroupPermissions['user']['createlayers'] = true;\n" +
		"$wgGroupPermissions['*']['editlayers'] = false;\n" +
		"$wgGroupPermissions['*']['read'] = true;\n" +
		"$wgLayersPageDrawingNamespaces = [ NS_MAIN, NS_FILE ];\n" +
		"wfLoadExtension( 'PdfHandler' );\n" +
		"wfLoadExtension( 'Layers' );\n" +
		"require '" + root + "/Layers/tests/e2e/fixtures/migration-identity.php';\n" );
	assert( !fs.existsSync( root + '/enable-owner-namespaces' ) );
	runPhp( host.core, conf, [ host.core + '/maintenance/run.php', 'update', '--quick', '--conf', conf ] );
	prepareEntryPoints( host.core, name, root, conf );
	const result = await fetch( server + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2',
		{ redirect: 'error' } );
	assert( result.ok );
	const site = ( await result.json() ).query;
	assert.equal( site.general.wikiid, name );
	assert.equal( site.general.scriptpath, '/' + name );
	assert.equal( site.general.generator, 'MediaWiki 1.44.3' );
	assert.equal( site.general.layerspagehistorymigrated, false );
	assert( site.extensions.some( extension => extension.name === 'PDF Handler' ),
		'Native migration fixture requires the registered PDF Handler extension' );
	assert( !site.extensions.some( extension => extension.name === 'Cargo' ) );
	const headers = result.headers.get( 'x-layers-e2e-identity' );
	assert.match( headers, /^[a-f0-9]{64}$/ );
	// Use the existing native seeder, exact fixture identities and guarded
	// maintenance path; no browser operation receives a command string.
	execFileSync( process.execPath, [ path.join( env.GITHUB_WORKSPACE, 'tests/e2e/fixtures/seed-migration-sites.js' ), lane, server ], {
		cwd: env.GITHUB_WORKSPACE, env: { ...env, LAYERS_SEED_USERNAME: username, LAYERS_SEED_PASSWORD: password,
			[ prefix + 'SEED' ]: receipt }, stdio: 'inherit', timeout: 300000
	} );
	const seeded = JSON.parse( fs.readFileSync( receipt, 'utf8' ) );
	assert.equal( seeded.base, server );
	fs.appendFileSync( host.envFile, prefix + 'SEED=' + receipt + '\n' +
		prefix + 'USERNAME=' + username + '\n' + prefix + 'PASSWORD=' + password + '\n' );
	return { lane, wikiId: name, scriptpath: '/' + name, receipt, nativeIdentity: headers };
}

( async () => {
	const host = verifyHosted();
	const root = await fetch( base + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2',
		{ redirect: 'error' } );
	assert( root.ok );
	const rootSite = ( await root.json() ).query;
	assert.equal( rootSite.general.wikiid, 'mediawiki' );
	assert.equal( rootSite.general.scriptpath, '' );
	assert.equal( rootSite.general.generator, 'MediaWiki 1.44.3' );
	assert.equal( rootSite.general.layerspagehistorymigrated, true );
	assert( rootSite.extensions.some( extension => extension.name === 'PDF Handler' ),
		'Native root requires the registered PDF Handler extension' );
	const receipts = [];
	for ( const lane of lanes ) {
		receipts.push( await seedLane( host, lane ) );
	}
	const complete = Date.now();
	fs.writeFileSync( path.join( host.temp, 'layers-hosted-migration-fixtures.json' ),
		JSON.stringify( { commit: env.GITHUB_SHA, receipts, quietUntil: complete + 600000 }, null, 2 ) + '\n',
		{ mode: 0o600, flag: 'wx' } );
	fs.appendFileSync( host.envFile, 'LAYERS_M4_MIGRATION_HOSTED=1\n' +
		'LAYERS_M4_MIGRATION_QUIET_UNTIL=' + ( complete + 600000 ) + '\n' );
} )().catch( error => {
	// Retain the failed runner-local fixture for diagnosis. A fresh attempt
	// uses a new disposable runner; do not reset a partially written fixture.
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
