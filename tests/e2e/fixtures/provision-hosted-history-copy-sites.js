/* eslint-env node */
'use strict';

/* Runner-only event-package history and Copy fixture provisioning. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { randomBytes, createHash } = require( 'node:crypto' );
const { execFileSync } = require( 'node:child_process' );
const { makePng } = require( './seed-migration-fixtures' );
const { hostedMode, rolePrefix, hostedIdentity, apiClient, verifyRights, historyOwnerEntries,
	fileWitness, ownerWitness, sharedInventory } = require( '../helpers/hosted-history-site' );

const env = process.env;
const base = 'http://localhost:8080';
const normal = [ 'read', 'edit', 'createpage', 'editlayers' ];
const ordinary = [ 'layers-fixture-editor' ];
const roleProfiles = {
	migrated: [
		{ prefix: 'LAYERS_HISTORY_', name: 'History Editor', groups: ordinary, rights: normal, denied: [ 'rollback', 'suppressredirect', 'layers-admin' ] },
		{ prefix: 'LAYERS_HISTORY_TOOLS_', name: 'History Tools', groups: [ ...ordinary, 'layers-fixture-rollback' ],
			rights: [ ...normal, 'rollback' ], denied: [ 'suppressredirect', 'layers-admin' ] },
		{ prefix: 'LAYERS_HISTORY_LIMITED_', name: 'History Limited', groups: [ 'layers-fixture-limited' ],
			rights: [ 'read', 'edit' ], denied: [ 'editlayers', 'rollback', 'suppressredirect', 'layers-admin' ] },
		{ prefix: 'LAYERS_HISTORY_MOVE_', name: 'History Move', groups: [ ...ordinary, 'layers-fixture-move' ],
			rights: [ ...normal, 'move', 'suppressredirect' ], denied: [ 'rollback', 'layers-admin' ] }
	],
	shared: [
		{ prefix: 'LAYERS_HISTORY_SHARED_', name: 'Shared History Editor', groups: ordinary,
			rights: normal, denied: [ 'rollback', 'suppressredirect', 'layers-admin' ] }
	],
	copy: [
		{ prefix: 'LAYERS_COPY_', name: 'Copy Editor', groups: ordinary,
			rights: normal, denied: [ 'rollback', 'suppressredirect', 'layers-admin' ] }
	]
};

function maskedPassword() {
	const password = randomBytes( 24 ).toString( 'hex' );
	// eslint-disable-next-line no-console
	console.log( '::add-mask::' + password );
	return password;
}

function checkHost() {
	assert( hostedMode() );
	assert.equal( env.MW_SERVER, base );
	assert.match( env.GITHUB_SHA, /^[a-f0-9]{40}$/ );
	assert.match( env.GITHUB_RUN_ID, /^\d+$/ );
	assert.match( env.GITHUB_RUN_ATTEMPT, /^\d+$/ );
	const core = fs.realpathSync( path.join( os.homedir(), 'mediawiki' ) );
	assert.equal( core, path.join( os.homedir(), 'mediawiki' ) );
	assert.match( core, /^\/[A-Za-z0-9_./-]+$/ );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const envFile = fs.realpathSync( env.GITHUB_ENV );
	assert( envFile.startsWith( temp + path.sep ) );
	const workspace = fs.realpathSync( env.GITHUB_WORKSPACE );
	const git = args => execFileSync( 'git', [ '-C', workspace, ...args ] );
	assert.equal( git( [ 'rev-parse', 'HEAD' ] ).toString().trim(), env.GITHUB_SHA );
	const layers = fs.realpathSync( path.join( core, 'extensions/Layers' ) );
	assert.equal( layers, path.join( core, 'extensions/Layers' ) );
	for ( const file of [
		'extension.json', 'tests/e2e/fixtures/history-identity.php', 'tests/e2e/fixtures/seed-history-fixtures.js',
		'tests/e2e/fixtures/seed-copy-fixtures.js', 'tests/e2e/helpers/hosted-history-site.js',
		'tests/e2e/fixtures/provision-hosted-history-copy-sites.js',
		'tests/e2e/fixtures/verify-hosted-history-copy-sites.js',
		'tests/fixtures/assets/test-multipage.pdf'
	] ) {
		assert( fs.readFileSync( path.join( layers, file ) ).equals( git( [ 'show', env.GITHUB_SHA + ':' + file ] ) ),
			'Installed history fixture source differs from event tree' );
	}
	return { core, temp, envFile, workspace, layers };
}

function php( host, conf, args, input ) {
	return execFileSync( 'php', args, { cwd: host.core, env: { ...env, MW_INSTALL_PATH: host.core, MW_CONFIG_FILE: conf },
		encoding: 'utf8', input, timeout: 180000 } );
}

function entryPoints( host, name, root, conf ) {
	const web = path.join( host.core, name );
	fs.mkdirSync( web, { mode: 0o700 } );
	assert.equal( fs.realpathSync( web ), web );
	for ( const file of [ 'index.php', 'api.php', 'load.php', 'rest.php', 'thumb.php' ] ) {
		assert( fs.statSync( path.join( host.core, file ) ).isFile() );
		const code = '<?php\n' +
			"if ( PHP_SAPI !== 'fpm-fcgi' || getenv( 'LAYERS_HOSTED_TRANSPORT' ) !== 'apache-fpm' || " +
			"!in_array( $_SERVER['REMOTE_ADDR'] ?? '', [ '127.0.0.1', '::1' ], true ) ) { http_response_code( 403 ); exit; }\n" +
			"define( 'MW_INSTALL_PATH', '" + host.core + "' );\n" +
			"define( 'MW_CONFIG_FILE', '" + conf + "' );\n" +
			"require '" + host.core + '/' + file + "';\n";
		fs.writeFileSync( path.join( web, file ), code, { flag: 'wx', mode: 0o600 } );
	}
	for ( const dir of [ 'resources', 'skins', 'extensions' ] ) {
		assert( fs.statSync( path.join( host.core, dir ) ).isDirectory() );
		fs.symlinkSync( path.join( host.core, dir ), path.join( web, dir ), 'dir' );
	}
	fs.symlinkSync( path.join( root, 'uploads' ), path.join( web, 'images' ), 'dir' );
}

function verifyCli( host, name, root, conf ) {
	const values = [ name, '/' + name, 'sqlite', name, root + '/db', root + '/uploads', conf,
		host.core, host.layers, createHash( 'sha256' ).update( fs.readFileSync( conf ) ).digest( 'hex' ) ];
	const identity = values.join( '|' );
	const actual = php( host, conf, [ host.core + '/maintenance/run.php', 'eval', '--conf', conf ],
		'echo "LAYERS_E2E_HISTORY=" . implode("|", wfLayersE2eHistoryIdentity()) . PHP_EOL;\n' );
	assert( actual.split( /\r?\n/ ).includes( 'LAYERS_E2E_HISTORY=' + identity ) );
	return createHash( 'sha256' ).update( identity ).digest( 'hex' );
}

function configureSite( host, lane, name, root, conf, adminPassword ) {
	const admin = 'Fixture Administrator';
	const passfile = path.join( host.temp, name + '-admin-password' );
	assert( !fs.existsSync( root ) && !fs.existsSync( path.join( host.core, name ) ) );
	fs.mkdirSync( root, { mode: 0o700 } );
	assert.equal( fs.realpathSync( root ), root );
	for ( const child of [ 'db', 'uploads', 'deleted', 'cache', 'tmp', 'exports' ] ) {
		fs.mkdirSync( path.join( root, child ), { mode: 0o700 } );
	}
	fs.symlinkSync( host.layers, root + '/Layers', 'dir' );
	fs.writeFileSync( passfile, adminPassword, { flag: 'wx', mode: 0o600 } );
	try {
		php( host, conf, [ host.core + '/maintenance/install.php', '--dbtype=sqlite', '--dbname=' + name,
			'--dbpath=' + root + '/db', '--confpath=' + root, '--server=' + base, '--scriptpath=/' + name,
			'--lang=en', '--passfile=' + passfile, 'Layers History Fixture ' + lane, admin ] );
	} finally {
		fs.unlinkSync( passfile );
	}
	assert.equal( fs.realpathSync( conf ), conf );
	assert( fs.lstatSync( conf ).isFile() );
	fs.chmodSync( conf, 0o600 );
	const configuration = [
		"define( 'LAYERS_E2E_HOSTED_HISTORY', true );",
		"$wgUploadDirectory = '" + root + "/uploads';",
		"$wgUploadPath = '/" + name + "/images';",
		"$wgDeletedDirectory = '" + root + "/deleted';",
		"$wgTmpDirectory = '" + root + "/tmp';",
		"$wgCacheDirectory = '" + root + "/cache';",
		"$wgLayersExportDirectory = '" + root + "/exports';",
		'$wgMainCacheType = CACHE_NONE;',
		'$wgParserCacheType = CACHE_NONE;',
		'$wgEnableUploads = true;',
		'$wgJobRunRate = 1;',
		"$wgDefaultSkin = 'vector-2022';",
		"$wgGroupPermissions['*']['read'] = true;",
		"$wgGroupPermissions['*']['edit'] = false;",
		"$wgGroupPermissions['*']['createpage'] = false;",
		"$wgGroupPermissions['*']['createtalk'] = false;",
		"$wgGroupPermissions['*']['editlayers'] = false;",
		"$wgGroupPermissions['user']['edit'] = true;",
		"$wgGroupPermissions['user']['createpage'] = true;",
		"$wgGroupPermissions['user']['editlayers'] = false;",
		"$wgGroupPermissions['layers-fixture-editor']['editlayers'] = true;",
		"$wgGroupPermissions['layers-fixture-limited']['edit'] = true;",
		"$wgGroupPermissions['layers-fixture-rollback']['rollback'] = true;",
		"$wgGroupPermissions['layers-fixture-move']['move'] = true;",
		"$wgGroupPermissions['layers-fixture-move']['suppressredirect'] = true;",
		"$wgGroupPermissions['layers-fixture-setup']['upload'] = true;"
	];
	if ( !/wfLoadSkin\(\s*['"]Vector['"]/.test( fs.readFileSync( conf, 'utf8' ) ) ) {
		configuration.push( "wfLoadSkin( 'Vector' );" );
	}
	if ( lane === 'shared' ) {
		configuration.push( "$wgFileExtensions[] = 'pdf';", '$wgPdfHandlerDpi = 150;', "wfLoadExtension( 'PdfHandler' );" );
	}
	configuration.push( "wfLoadExtension( 'Layers' );", "require '" + root + "/Layers/tests/e2e/fixtures/history-identity.php';" );
	fs.appendFileSync( conf, '\n' + configuration.join( '\n' ) + '\n' );
	php( host, conf, [ host.core + '/maintenance/run.php', 'update', '--quick', '--conf', conf ] );
	const identity = verifyCli( host, name, root, conf );
	if ( lane !== 'shared' ) {
		const out = php( host, conf, [ root + '/Layers/maintenance/migrateLayersToPageHistory.php', '--commit', '--conf', conf ] );
		assert.match( out, /Migration recorded as complete/ );
	}
	entryPoints( host, name, root, conf );
	return { admin, identity };
}

async function createRole( baseUrl, admin, profile ) {
	const password = maskedPassword();
	const session = await apiClient( baseUrl );
	try {
		const user = await session.login( admin.username, admin.password );
		verifyRights( user, [ 'createaccount', 'userrights' ], [] );
		const account = await session.api( { action: 'createaccount', username: profile.name, password,
			retype: password, createreturnurl: baseUrl + '/index.php',
			createtoken: ( await session.token( 'createaccount' ) ).createaccounttoken }, true );
		assert.equal( account.createaccount?.status, 'PASS' );
	} finally {
		await session.client.dispose();
	}
	// Account creation may replace an authentication session. Grant groups
	// from a separately authenticated administrator context.
	const grant = await apiClient( baseUrl );
	try {
		const user = await grant.login( admin.username, admin.password );
		verifyRights( user, [ 'userrights' ], [] );
		const rights = await grant.api( { action: 'userrights', user: profile.name, add: profile.groups.join( '|' ),
			token: ( await grant.token( 'userrights' ) ).userrightstoken, reason: 'Disposable synthetic fixture roles' }, true );
		assert( rights.userrights );
	} finally {
		await grant.client.dispose();
	}
	const check = await apiClient( baseUrl );
	try {
		const user = await check.login( profile.name, password );
		verifyRights( user, profile.rights, profile.denied );
		assert( profile.groups.every( group => user.groups.includes( group ) ) );
		return { username: profile.name, password, rights: user.rights, groups: user.groups };
	} finally {
		await check.client.dispose();
	}
}

async function upload( session, server, filename, bytes, mime ) {
	const before = ( await session.api( { action: 'query', titles: 'File:' + filename } ) ).query.pages[ 0 ];
	assert( before.missing, 'Require fresh synthetic media' );
	const { upload: result } = await session.api( { action: 'upload', filename, ignorewarnings: 1,
		token: ( await session.token( 'csrf' ) ).csrftoken, comment: 'Hosted synthetic fixture source',
		file: { name: filename, mimeType: mime, buffer: bytes } }, true, true );
	assert.equal( result.result, 'Success' );
	const evidence = await fileWitness( session.api, server, filename );
	assert.equal( evidence.sha256, createHash( 'sha256' ).update( bytes ).digest( 'hex' ) );
	return evidence;
}

async function provision( host, lane, historyBatch, copyBatch ) {
	const name = 'layers_m4_history_' + lane + '_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_' +
		randomBytes( 6 ).toString( 'hex' );
	assert.match( name, /^layers_m4_history_(migrated|shared|copy)_[a-z0-9_]+$/ );
	const root = '/tmp/' + name;
	const conf = root + '/LocalSettings.php';
	const server = base + '/' + name;
	const adminPassword = maskedPassword();
	const installed = configureSite( host, lane, name, root, conf, adminPassword );
	const prefix = rolePrefix( lane );
	const receipt = path.join( host.temp, name + '-seed.json' );
	const batch = lane === 'copy' ? copyBatch : historyBatch;
	const variables = { [ prefix + 'SERVER' ]: server, [ prefix + 'SEED' ]: receipt,
		[ prefix + 'IDENTITY' ]: installed.identity, [ lane === 'copy' ? 'LAYERS_COPY_BATCH' : 'LAYERS_HISTORY_BATCH' ]: batch };
	Object.assign( env, variables );
	const check = await apiClient( server );
	try {
		await hostedIdentity( check.client, server, lane, lane !== 'shared' );
		const anonymous = ( await check.api( { action: 'query', meta: 'userinfo', uiprop: 'rights' } ) ).query.userinfo;
		verifyRights( anonymous, [ 'read' ], [ 'edit', 'editlayers', 'rollback', 'suppressredirect' ] );
	} finally {
		await check.client.dispose();
	}
	const admin = { username: installed.admin, password: adminPassword };
	const setup = await createRole( server, admin, { name: 'Fixture Setup Editor',
		groups: [ ...ordinary, 'layers-fixture-setup' ], rights: [ ...normal, 'upload' ],
		denied: [ 'rollback', 'suppressredirect', 'layers-admin' ] } );
	const accounts = [];
	for ( const profile of roleProfiles[ lane ] ) {
		const account = await createRole( server, admin, profile );
		variables[ profile.prefix + 'USERNAME' ] = account.username;
		variables[ profile.prefix + 'PASSWORD' ] = account.password;
		accounts.push( { name: account.username, rights: account.rights, groups: account.groups,
			required: profile.rights, denied: profile.denied, requestedGroups: profile.groups } );
	}
	const media = [];
	const session = await apiClient( server );
	try {
		await session.login( setup.username, setup.password );
		media.push( await upload( session, server, 'LegacyCanvas.png', makePng( 800, 600, 220, 230, 240 ), 'image/png' ) );
		if ( lane === 'shared' ) {
			media.push( await upload( session, server, 'JourneyM4.pdf',
				fs.readFileSync( path.join( host.layers, 'tests/fixtures/assets/test-multipage.pdf' ) ), 'application/pdf' ) );
		}
	} finally {
		await session.client.dispose();
	}
	const script = path.join( host.workspace, 'tests/e2e/fixtures',
		lane === 'copy' ? 'seed-copy-fixtures.js' : 'seed-history-fixtures.js' );
	const seedArgs = lane === 'copy' ? [ script ] : [ script, lane ];
	execFileSync( process.execPath, seedArgs, { cwd: host.workspace, stdio: 'inherit', timeout: 360000,
		env: { ...env, ...variables, LAYERS_SEED_USERNAME: setup.username, LAYERS_SEED_PASSWORD: setup.password } } );
	const seeded = JSON.parse( fs.readFileSync( receipt, 'utf8' ) );
	const entries = historyOwnerEntries( lane, seeded );
	const readback = await apiClient( server );
	const owners = {};
	let shared = null;
	try {
		await hostedIdentity( readback.client, server, lane, lane !== 'shared' );
		for ( const [ key, row ] of entries ) {
			const saved = await ownerWitness( readback.api, row.title );
			assert.equal( saved.pageId, row.pageId );
			assert.equal( saved.revision.revid, row.revid );
			assert.equal( saved.revision.user, setup.username );
			owners[ key ] = saved;
		}
		if ( lane === 'shared' ) {
			shared = await sharedInventory( readback.api );
		}
	} finally {
		await readback.client.dispose();
	}
	for ( const [ key, value ] of Object.entries( variables ) ) {
		assert( !/[\r\n]/.test( value ) );
		fs.appendFileSync( host.envFile, key + '=' + value + '\n' );
	}
	return { lane, name, server, nativeIdentity: installed.identity, receipt, batch, media, owners, shared,
		setupActor: setup.username, accounts };
}

( async () => {
	const host = checkHost();
	const root = await apiClient( base );
	try {
		const site = ( await root.api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
		assert.equal( site.general.wikiid, 'mediawiki' );
		assert.equal( site.general.scriptpath, '' );
		assert.equal( site.general.generator, 'MediaWiki 1.44.3' );
		assert.equal( site.general.layerspagehistorymigrated, true );
		assert( site.extensions.some( extension => extension.name === 'PDF Handler' ),
			'Native root requires the registered PDF Handler extension' );
	} finally {
		await root.client.dispose();
	}
	const historyBatch = randomBytes( 6 ).toString( 'hex' ), copyBatch = randomBytes( 6 ).toString( 'hex' );
	const fixtures = [];
	for ( const lane of [ 'migrated', 'shared', 'copy' ] ) {
		fixtures.push( await provision( host, lane, historyBatch, copyBatch ) );
	}
	const quietUntil = Date.now() + 600000;
	fs.writeFileSync( path.join( host.temp, 'layers-hosted-history-copy-fixtures.json' ),
		JSON.stringify( { commit: env.GITHUB_SHA, quietUntil, fixtures }, null, 2 ) + '\n',
		{ flag: 'wx', mode: 0o600 } );
	fs.appendFileSync( host.envFile, 'LAYERS_HISTORY_HOSTED=1\nLAYERS_HISTORY_COPY_QUIET_UNTIL=' + quietUntil + '\n' );
} )().catch( error => {
	// Preserve failed disposable fixtures for diagnosis, with no automatic reset.
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
