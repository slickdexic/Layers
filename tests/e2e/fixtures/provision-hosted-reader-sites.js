/* eslint-env node */
'use strict';

/** Host-only synthetic named sets, before/after axe, and scoped PDF owners. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { randomBytes, createHash } = require( 'node:crypto' );
const { execFileSync } = require( 'node:child_process' );
const { MigrationFixtureSeeder, makePng } = require( './seed-migration-fixtures' );
const { lanes, requireHosted, verifyAddress, webIdentity, authenticatedActor, ownerWitness,
	mediaWitness, namedWitness, emptySlideInventory } = require( '../helpers/hosted-reader-site' );
const env = process.env;
const base = 'http://localhost:8080';

function maskedPassword() {
	const value = randomBytes( 24 ).toString( 'hex' );
	// eslint-disable-next-line no-console
	console.log( '::add-mask::' + value );
	return value;
}

async function hostIdentity() {
	requireHosted();
	assert.equal( env.MW_SERVER, base );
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
	for ( const file of [ 'extension.json', 'tests/e2e/fixtures/reader-qualification-identity.php',
		'tests/e2e/fixtures/provision-hosted-reader-sites.js', 'tests/e2e/fixtures/verify-hosted-reader-sites.js',
		'tests/e2e/helpers/hosted-reader-site.js', 'tests/e2e/fixtures/seed-migration-fixtures.js',
		'tests/e2e/fixtures/generate-search-media.js', 'tests/e2e/named-sets.spec.js',
		'tests/e2e/accessibility.spec.js', 'tests/e2e/page-owned-scoped-identity.spec.js' ] ) {
		assert( fs.readFileSync( path.join( layers, file ) ).equals( git( [ 'show', env.GITHUB_SHA + ':' + file ] ) ) );
	}
	const response = await fetch( base + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2',
		{ redirect: 'error' } );
	assert( response.ok );
	const { general, extensions } = ( await response.json() ).query;
	assert.equal( general.wikiid, 'mediawiki' );
	assert.equal( general.scriptpath, '' );
	assert.equal( general.generator, 'MediaWiki 1.44.3' );
	assert.equal( general.layerspagehistorymigrated, true );
	assert( extensions.some( item => item.name === 'Layers' ) && extensions.some( item => item.name === 'PDF Handler' ) );
	return { core, layers, temp, workspace, envFile };
}

function php( host, conf, args, input ) {
	return execFileSync( 'php', args, { cwd: host.core, env: { ...env, MW_INSTALL_PATH: host.core, MW_CONFIG_FILE: conf },
		input, encoding: 'utf8', timeout: 180000 } );
}

function entryPoints( host, name, root, conf ) {
	const web = path.join( host.core, name );
	fs.mkdirSync( web, { mode: 0o700 } );
	assert.equal( fs.realpathSync( web ), web );
	for ( const entry of [ 'index.php', 'api.php', 'load.php', 'rest.php', 'thumb.php' ] ) {
		assert( fs.statSync( path.join( host.core, entry ) ).isFile() );
		const wrapper = '<?php\n' +
			"if ( PHP_SAPI !== 'fpm-fcgi' || getenv( 'LAYERS_HOSTED_TRANSPORT' ) !== 'apache-fpm' || " +
			"!in_array( $_SERVER['REMOTE_ADDR'] ?? '', [ '127.0.0.1', '::1' ], true ) ) { http_response_code( 403 ); exit; }\n" +
			"define( 'MW_INSTALL_PATH', '" + host.core + "' );\n" +
			"define( 'MW_CONFIG_FILE', '" + conf + "' );\n" +
			"require '" + host.core + '/' + entry + "';\n";
		fs.writeFileSync( path.join( web, entry ), wrapper, { flag: 'wx', mode: 0o600 } );
	}
	for ( const dir of [ 'resources', 'skins', 'extensions' ] ) {
		assert( fs.statSync( path.join( host.core, dir ) ).isDirectory() );
		fs.symlinkSync( path.join( host.core, dir ), path.join( web, dir ), 'dir' );
	}
	fs.symlinkSync( path.join( root, 'uploads' ), path.join( web, 'images' ), 'dir' );
}

function configure( host, lane, name, root, conf, adminPassword ) {
	const adminName = 'Fixture Administrator';
	const passfile = path.join( host.temp, name + '-admin-password' );
	assert( !fs.existsSync( root ) && !fs.existsSync( path.join( host.core, name ) ) );
	fs.mkdirSync( root, { mode: 0o700 } );
	assert.equal( fs.realpathSync( root ), root );
	for ( const child of [ 'db', 'uploads', 'deleted', 'cache', 'tmp', 'exports' ] ) {
		fs.mkdirSync( path.join( root, child ), { mode: 0o700 } );
	}
	fs.symlinkSync( host.layers, path.join( root, 'Layers' ), 'dir' );
	fs.writeFileSync( passfile, adminPassword, { flag: 'wx', mode: 0o600 } );
	try {
		php( host, conf, [ host.core + '/maintenance/install.php', '--dbtype=sqlite', '--dbname=' + name,
			'--dbpath=' + root + '/db', '--confpath=' + root, '--server=' + base, '--scriptpath=/' + name,
			'--lang=en', '--passfile=' + passfile, 'Layers Reader Fixture ' + lane, adminName ] );
	} finally {
		fs.unlinkSync( passfile );
	}
	assert.equal( fs.realpathSync( conf ), conf );
	assert( fs.lstatSync( conf ).isFile() );
	fs.chmodSync( conf, 0o600 );
	const settings = [
		"define( 'LAYERS_E2E_HOSTED_READER', true );",
		"$wgUploadDirectory = '" + root + "/uploads';",
		"$wgUploadPath = '/" + name + "/images';",
		"$wgDeletedDirectory = '" + root + "/deleted';",
		"$wgTmpDirectory = '" + root + "/tmp';",
		"$wgCacheDirectory = '" + root + "/cache';",
		"$wgLayersExportDirectory = '" + root + "/exports';",
		'$wgMainCacheType = CACHE_NONE;',
		'$wgParserCacheType = CACHE_NONE;',
		'$wgEnableUploads = true;',
		'$wgUseParsoidParser = false;',
		"$wgDefaultSkin = 'vector-2022';",
		"$wgFileExtensions[] = 'pdf';",
		'$wgPdfHandlerDpi = 150;',
		"$wgGroupPermissions['*']['read'] = true;",
		"$wgGroupPermissions['*']['edit'] = false;",
		"$wgGroupPermissions['*']['createpage'] = false;",
		"$wgGroupPermissions['*']['editlayers'] = false;",
		"$wgGroupPermissions['user']['edit'] = true;",
		"$wgGroupPermissions['user']['createpage'] = true;",
		"$wgGroupPermissions['user']['upload'] = true;",
		"$wgGroupPermissions['user']['editlayers'] = true;",
		"wfLoadExtension( 'PdfHandler' );",
		"wfLoadExtension( 'Layers' );",
		"require '" + root + "/Layers/tests/e2e/fixtures/reader-qualification-identity.php';"
	];
	if ( !/wfLoadSkin\(\s*['"]Vector['"]/.test( fs.readFileSync( conf, 'utf8' ) ) ) {
		settings.push( "wfLoadSkin( 'Vector' );" );
	}
	fs.appendFileSync( conf, '\n' + settings.join( '\n' ) + '\n' );
	php( host, conf, [ host.core + '/maintenance/run.php', 'update', '--quick', '--conf', conf ] );
	if ( lanes[ lane ].migrated ) {
		const migrated = php( host, conf, [ root + '/Layers/maintenance/migrateLayersToPageHistory.php', '--commit', '--conf', conf ] );
		assert.match( migrated, /Migration recorded as complete/ );
	}
	const identity = [ name, '/' + name, 'sqlite', name, root + '/db', root + '/uploads', conf,
		host.core, host.layers, createHash( 'sha256' ).update( fs.readFileSync( conf ) ).digest( 'hex' ) ].join( '|' );
	const actual = php( host, conf, [ host.core + '/maintenance/run.php', 'eval', '--conf', conf ],
		'echo "LAYERS_READER_IDENTITY=" . implode("|", wfLayersE2eReaderIdentity()) . PHP_EOL;\n' );
	assert( actual.split( /\r?\n/ ).includes( 'LAYERS_READER_IDENTITY=' + identity ) );
	entryPoints( host, name, root, conf );
	return { adminName, digest: createHash( 'sha256' ).update( identity ).digest( 'hex' ) };
}

async function createActor( server, adminName, adminPassword, username, password ) {
	const admin = new MigrationFixtureSeeder( server, adminName, adminPassword );
	await admin.login();
	const { query } = await admin.api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } );
	assert( query.userinfo.rights.includes( 'createaccount' ) && query.userinfo.groups.includes( 'sysop' ) );
	const token = ( await admin.api( { action: 'query', meta: 'tokens', type: 'createaccount' } ) ).query.tokens.createaccounttoken;
	const result = await admin.api( { action: 'createaccount', username, password, retype: password,
		createreturnurl: server + '/index.php', createtoken: token }, 'POST' );
	assert.equal( result.createaccount?.status, 'PASS' );
	const actor = new MigrationFixtureSeeder( server, username, password );
	await actor.login();
	return actor;
}

async function seedOwner( actor, title, main, snapshot ) {
	const before = ( await actor.api( { action: 'query', titles: title, formatversion: 2 } ) ).query.pages[ 0 ];
	assert( before.missing );
	const result = await actor.api( { action: 'edit', title, text: main, createonly: 1,
		token: actor.csrfToken, summary: 'Seed fresh hosted reader owner' }, 'POST' );
	assert.equal( result.edit.result, 'Success' );
	const revision = await actor.publishDrawing( title, result.edit.pageid, result.edit.newrevid, snapshot,
		'Seed exact hosted reader layer set' );
	const saved = await ownerWitness( fields => actor.api( fields ), title );
	assert.equal( saved.pageId, result.edit.pageid );
	assert.equal( saved.revision.revid, revision );
	assert.equal( saved.revision.parentid, result.edit.newrevid );
	assert.equal( saved.revision.slots.main.content, main );
	assert.deepEqual( JSON.parse( saved.revision.slots.layers.content ), snapshot );
	return saved;
}

async function upload( actor, server, filename, bytes, mime ) {
	const existing = ( await actor.api( { action: 'query', titles: 'File:' + filename, formatversion: 2 } ) ).query.pages[ 0 ];
	assert( existing.missing, 'Require fresh synthetic source' );
	await actor.uploadFile( filename, bytes, mime, 'Hosted synthetic reader qualification' );
	const media = await mediaWitness( fields => actor.api( fields ), server, filename );
	assert.equal( media.sha256, createHash( 'sha256' ).update( bytes ).digest( 'hex' ) );
	return media;
}

const baseline = {
	schemaVersion: 1, surfaces: [ {
		id: 'presentation', kind: 'slide', label: 'Welcome Slide',
		canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
		layers: [ { id: 'title', type: 'text', text: 'Reader acceptance', x: 40, y: 60,
			fontSize: 20, color: '#000000', visible: true } ]
	} ]
};

async function seed( host, lane ) {
	assert( Object.hasOwn( lanes, lane ) );
	const prefix = lane === 'named' ? 'layers_e2e_legacy_' :
		( lane === 'scoped' ? 'layers_m4_scoped_' : 'layers_e2e_' + lane.replace( '-', '_' ) + '_' );
	const name = prefix + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_' + randomBytes( 6 ).toString( 'hex' );
	const root = '/tmp/' + name;
	const conf = root + '/LocalSettings.php';
	const server = base + '/' + name;
	assert.equal( verifyAddress( lane, server ), name );
	const adminPassword = maskedPassword();
	const password = maskedPassword();
	const username = 'Fixture Reader Editor';
	const { adminName, digest } = configure( host, lane, name, root, conf, adminPassword );
	assert.equal( await webIdentity( lane, server ), digest );
	const actor = await createActor( server, adminName, adminPassword, username, password );
	const api = data => actor.api( data );
	const receipt = { commit: env.GITHUB_SHA, lane, base: server, identity: digest,
		actor: await authenticatedActor( api, username ), owners: [], media: [] };
	if ( lane === 'named' ) {
		const bytes = makePng( 800, 600, 200, 200, 200 );
		receipt.media.push( await upload( actor, server, 'Test_image.png', bytes, 'image/png' ) );
		for ( const [ setname, fill ] of [ [ 'Witness', '#2255aa' ], [ '001', '#aa5522' ] ] ) {
			await actor.saveLayerSet( 'Test_image.png', setname, 1, [ { id: 'seed-shape',
				type: 'rectangle', x: 80, y: 80, width: 130, height: 80, fill, visible: true } ] );
		}
		receipt.named = await namedWitness( api );
	} else {
		if ( lane === 'scoped' ) {
			const mediaRoot = path.join( host.temp, name + '-media' );
			execFileSync( process.execPath, [ path.join( host.workspace, 'tests/e2e/fixtures/generate-search-media.js' ),
				mediaRoot ], { cwd: host.workspace, timeout: 120000 } );
			for ( const [ filename, mime ] of [ [ 'Layers migration fixture B.pdf', 'application/pdf' ], [ 'B010.jpg', 'image/jpeg' ] ] ) {
				receipt.media.push( await upload( actor, server, filename, fs.readFileSync( path.join( mediaRoot, filename ) ), mime ) );
			}
			receipt.owners.push( await seedOwner( actor, 'Layers_browser_scoped_source',
				'Dedicated automated Layers scoped source acceptance page.', { schemaVersion: 1, surfaces: [] } ) );
			receipt.owners.push( await seedOwner( actor, 'Layers_browser_acceptance_isolation',
				'Dedicated anonymous isolation witness.', baseline ) );
		} else {
			receipt.media.push( await upload( actor, server, 'Reader_A11y.png',
				makePng( 800, 600, 205, 210, 220 ), 'image/png' ) );
		}
		receipt.owners.push( await seedOwner( actor, 'Layers_browser_acceptance',
			'Dedicated automated Layers history acceptance page.', baseline ) );
	}
	receipt.actor = await authenticatedActor( api, username, receipt.actor.id );
	receipt.slides = await emptySlideInventory( api );
	receipt.quietUntil = Date.now() + 600000;
	const receiptPath = path.join( host.temp, name + '-reader-seed.json' );
	fs.writeFileSync( receiptPath, JSON.stringify( receipt, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
	const envPrefix = lanes[ lane ].prefix;
	fs.appendFileSync( host.envFile, envPrefix + 'SERVER=' + server + '\n' +
		envPrefix + 'USERNAME=' + username + '\n' + envPrefix + 'PASSWORD=' + password + '\n' +
		envPrefix + 'SEED=' + receiptPath + '\n' + envPrefix + 'QUIET_UNTIL=' + receipt.quietUntil + '\n' );
}

( async () => {
	const lane = process.argv[ 2 ];
	assert( Object.hasOwn( lanes, lane ), 'Choose one exact hosted reader lane' );
	await seed( await hostIdentity(), lane );
} )().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
