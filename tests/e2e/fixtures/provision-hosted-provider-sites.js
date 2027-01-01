/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { randomBytes } = require( 'node:crypto' );
const { execFileSync } = require( 'node:child_process' );
const { hostedMode, siteName, hash, origin, hostedIdentity, apiClient, verifyRights,
	mediaWitness, ownerWitness, fieldLanes, reportLanes } = require( '../helpers/hosted-provider-site' );

const env = process.env;
const providerPins = {
	'1.44.3': { Cargo: [ '3.8.5', '3dc65263537bfaf2ee24f3147926876daf25b86e' ],
		PageForms: [ '6.2.1', '3382a282e725c71b7011dbb7803dc926908a1559' ] },
	'1.47.2': { Cargo: [ '3.9.8', '94f4b028c847bf500c98444a831e61a53fc6a342' ],
		PageForms: [ '6.2.1', '3382a282e725c71b7011dbb7803dc926908a1559' ] }
};
const ordinary = [ 'read', 'edit', 'createpage', 'editlayers' ];
const forbidden = [ 'layers-admin', 'deleterevision', 'noratelimit' ];
const tableSource = '<noinclude>{{#cargo_declare:_table=M44Sop|Batch=String|Photo=File|layerset=String|Reading=String}}</noinclude>' +
	'<includeonly>{{#cargo_store:_table=M44Sop|Batch={{{Batch}}}|Photo={{{Photo}}}|layerset={{{layerset}}}|Reading={{{Reading}}}}}</includeonly>';

function maskedPassword() {
	const password = randomBytes( 24 ).toString( 'hex' );
	// eslint-disable-next-line no-console
	console.log( '::add-mask::' + password );
	return password;
}

function assertHost() {
	assert( hostedMode() );
	assert.equal( process.platform, 'linux' );
	assert.equal( env.MW_SERVER, origin );
	assert.match( env.GITHUB_SHA, /^[a-f0-9]{40}$/ );
	assert.match( env.GITHUB_RUN_ID, /^\d+$/ );
	assert.match( env.GITHUB_RUN_ATTEMPT, /^\d+$/ );
	assert.equal( env.LAYERS_E2E_PARSER, env.LAYERS_E2E_CORE === '1.47.2' ? 'parsoid' : 'legacy' );
	const core = fs.realpathSync( path.join( os.homedir(), 'mediawiki' ) );
	assert.equal( core, path.join( os.homedir(), 'mediawiki' ) );
	assert.match( core, /^\/[A-Za-z0-9_./-]+$/ );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const envFile = fs.realpathSync( env.GITHUB_ENV );
	assert( envFile.startsWith( temp + path.sep ) );
	const workspace = fs.realpathSync( env.GITHUB_WORKSPACE );
	const git = ( ...args ) => execFileSync( 'git', [ '-C', workspace, ...args ] );
	assert.equal( git( 'rev-parse', 'HEAD' ).toString().trim(), env.GITHUB_SHA );
	const layers = fs.realpathSync( path.join( core, 'extensions/Layers' ) );
	assert.equal( layers, path.join( core, 'extensions/Layers' ) );
	for ( const file of [ 'extension.json', 'tests/e2e/fixtures/provider-identity.php',
		'tests/e2e/fixtures/provision-hosted-provider-sites.js', 'tests/e2e/fixtures/seed-report-fixtures.js',
		'tests/e2e/helpers/hosted-provider-site.js', 'tests/e2e/helpers/hosted-provider-quiet.js',
		'tests/e2e/helpers/hosted-provider-rate-traffic.js',
		'tests/e2e/helpers/page-owned-fields.js', 'tests/e2e/helpers/report-fixture.js' ] ) {
		assert( fs.readFileSync( path.join( layers, file ) ).equals( git( 'show', env.GITHUB_SHA + ':' + file ) ),
			'Installed provider fixture source differs from the event tree' );
	}
	const providers = {};
	for ( const [ name, [ version, pin ] ] of Object.entries( providerPins[ env.LAYERS_E2E_CORE ] ) ) {
		const checkout = path.join( workspace, 'hosted-' + name.toLowerCase() );
		assert.equal( execFileSync( 'git', [ '-C', checkout, 'rev-parse', 'HEAD' ] ).toString().trim(), pin );
		const file = path.join( core, 'extensions', name, 'extension.json' );
		const manifest = fs.readFileSync( file );
		assert( manifest.equals( execFileSync( 'git', [ '-C', checkout, 'show', pin + ':extension.json' ] ) ) );
		assert.equal( JSON.parse( manifest ).version, version );
		providers[ name ] = { version, commit: pin, manifestSha256: hash( manifest ) };
	}
	return { core, temp, envFile, workspace, layers, providers };
}

function php( host, conf, args, input ) {
	return execFileSync( 'php', args, { cwd: host.core, env: { ...env, MW_INSTALL_PATH: host.core, MW_CONFIG_FILE: conf },
		encoding: 'utf8', input, timeout: 180000 } );
}
function run( host, conf, name, ...args ) {
	return php( host, conf, [ host.core + '/maintenance/run.php', name, '--conf', conf, ...args ] );
}
function optionalText( cargo, forms ) {
	return "<?php\n" + ( cargo ? "$wgCargoDBfilePath = __DIR__ . '/db/sop.sqlite';\nwfLoadExtension( 'Cargo' );\n" : '' ) +
		( forms ? "wfLoadExtension( 'PageForms' );\n" : '' );
}

function identity( host, site ) {
	const { name, root, conf } = site;
	const values = [ name, '/' + name, 'sqlite', name, root + '/db', root + '/uploads', conf,
		host.core, host.layers, hash( fs.readFileSync( conf ) ), hash( fs.readFileSync( root + '/optional.php' ) ) ];
	const witness = values.join( '|' );
	const output = php( host, conf, [ host.core + '/maintenance/run.php', 'eval', '--conf', conf ],
		'echo "LAYERS_E2E_PROVIDER=" . implode("|", wfLayersE2eProviderIdentity()) . PHP_EOL;\n' +
		'echo "LAYERS_E2E_LIMIT=" . json_encode($wgRateLimits["editlayers-render"]) . PHP_EOL;\n' +
		'echo "LAYERS_E2E_PARSER=" . ($wgUseParsoidParser ? "parsoid" : "legacy") . PHP_EOL;\n' +
		'$page = \\MediaWiki\\MediaWikiServices::getInstance()->getWikiPageFactory()->newFromTitle(\\MediaWiki\\Title\\Title::newFromText("Main Page"));\n' +
		'$output = $page->getParserOutput(\\MediaWiki\\Parser\\ParserOptions::newFromAnon());\n' +
		'echo "LAYERS_E2E_ACTUAL_PARSER=" . ($output->getExtensionData("core:parsoid-version") !== null ? "parsoid" : "legacy") . PHP_EOL;\n' +
		'if (\\MediaWiki\\Registration\\ExtensionRegistry::getInstance()->isLoaded("Cargo")) { $db = \\CargoUtils::getDB(); echo "LAYERS_E2E_CARGO_DB=" . $db->getType() . "|" . realpath($db->getDbFilePath()) . PHP_EOL; } else { echo "LAYERS_E2E_CARGO_DB=absent" . PHP_EOL; }\n' );
	const lines = output.split( /\r?\n/ );
	assert( lines.includes( 'LAYERS_E2E_PROVIDER=' + witness ) );
	const limit = lines.find( line => line.startsWith( 'LAYERS_E2E_LIMIT=' ) );
	const expected = JSON.parse( fs.readFileSync( host.layers + '/extension.json', 'utf8' ) ).RateLimits[ 'editlayers-render' ];
	assert.deepEqual( JSON.parse( limit.slice( 'LAYERS_E2E_LIMIT='.length ) ), expected );
	assert( lines.includes( 'LAYERS_E2E_PARSER=' + env.LAYERS_E2E_PARSER ) );
	assert( lines.includes( 'LAYERS_E2E_ACTUAL_PARSER=' + env.LAYERS_E2E_PARSER ) );
	const cargoEnabled = fs.readFileSync( root + '/optional.php', 'utf8' ).includes( "wfLoadExtension( 'Cargo' );" );
	assert( lines.includes( 'LAYERS_E2E_CARGO_DB=' + ( cargoEnabled ? 'sqlite|' + root + '/db/sop.sqlite' : 'absent' ) ) );
	return hash( witness );
}

function configure( host, lane, name, root, conf, password, cargo, forms ) {
	const admin = 'Provider Fixture Administrator';
	const passfile = path.join( host.temp, name + '-admin-password' );
	assert( !fs.existsSync( root ) && !fs.existsSync( path.join( host.core, name ) ) );
	fs.mkdirSync( root, { mode: 0o700 } );
	assert.equal( fs.realpathSync( root ), root );
	for ( const child of [ 'db', 'uploads', 'deleted', 'cache', 'tmp', 'exports' ] ) {
		fs.mkdirSync( path.join( root, child ), { mode: 0o700 } );
	}
	fs.symlinkSync( host.layers, root + '/Layers', 'dir' );
	fs.writeFileSync( passfile, password, { flag: 'wx', mode: 0o600 } );
	try {
		php( host, conf, [ host.core + '/maintenance/install.php', '--dbtype=sqlite', '--dbname=' + name,
			'--dbpath=' + root + '/db', '--confpath=' + root, '--server=' + origin, '--scriptpath=/' + name,
			'--lang=en', '--passfile=' + passfile, 'Layers Provider Fixture ' + lane, admin ] );
	} finally { fs.unlinkSync( passfile ); }
	assert.equal( fs.realpathSync( conf ), conf );
	fs.chmodSync( conf, 0o600 );
	fs.writeFileSync( root + '/optional.php', optionalText( cargo, forms ), { flag: 'wx', mode: 0o600 } );
	const settings = [
		"define( 'LAYERS_E2E_HOSTED_PROVIDER', true );",
		"$wgUploadDirectory = '" + root + "/uploads';", "$wgUploadPath = '/" + name + "/images';",
		"$wgDeletedDirectory = '" + root + "/deleted';", "$wgTmpDirectory = '" + root + "/tmp';",
		"$wgCacheDirectory = '" + root + "/cache';", "$wgLayersExportDirectory = '" + root + "/exports';",
		'$wgMainCacheType = CACHE_DB;', '$wgParserCacheType = CACHE_DB;', '$wgSessionCacheType = CACHE_DB;',
		'$wgEnableUploads = true;', '$wgEnableEmail = false;', '$wgUseInstantCommons = false;', '$wgJobRunRate = 1;',
		'$wgAutoConfirmAge = 0;', '$wgAutoConfirmCount = 0;', '$wgLayersSlidesEnable = true;',
		"$wgArticlePath = $wgScriptPath . '/index.php?title=$1';", "$wgDefaultSkin = 'vector-2022';",
		'$wgUseParsoidParser = ' + ( env.LAYERS_E2E_PARSER === 'parsoid' ? 'true;' : 'false;' ),
		"$wgGroupPermissions['*']['read'] = true;", "$wgGroupPermissions['*']['edit'] = false;",
		"$wgGroupPermissions['*']['createpage'] = false;", "$wgGroupPermissions['*']['createtalk'] = false;",
		"$wgGroupPermissions['*']['editlayers'] = false;", "$wgGroupPermissions['user']['edit'] = true;",
		"$wgGroupPermissions['user']['createpage'] = true;", "$wgGroupPermissions['user']['editlayers'] = false;",
		"$wgGroupPermissions['user']['upload'] = false;", "$wgGroupPermissions['autoconfirmed']['upload'] = false;",
		"$wgGroupPermissions['layers-provider-field']['editlayers'] = true;", "$wgGroupPermissions['layers-provider-field']['upload'] = true;",
		"$wgGroupPermissions['layers-provider-field']['runcargoqueries'] = true;",
		"$wgGroupPermissions['layers-provider-search']['editlayers'] = true;",
		"$wgGroupPermissions['layers-provider-report']['editlayers'] = true;",
		"$wgGroupPermissions['layers-provider-report']['recreatecargodata'] = true;",
		"$wgGroupPermissions['layers-provider-report']['runcargoqueries'] = true;",
		"$wgGroupPermissions['layers-provider-archive']['upload'] = true;",
		"$wgGroupPermissions['layers-provider-archive']['reupload'] = true;",
		"$wgGroupPermissions['layers-provider-archive']['deleterevision'] = true;"
	];
	if ( !/wfLoadSkin\(\s*['"]Vector['"]/.test( fs.readFileSync( conf, 'utf8' ) ) ) { settings.push( "wfLoadSkin( 'Vector' );" ); }
	if ( lane !== 'cargo' ) {
		settings.push( "$wgFileExtensions[] = 'pdf';", '$wgPdfHandlerDpi = 150;',
			"$wgThumbnailScriptPath = $wgScriptPath . '/thumb.php';", '$wgGenerateThumbnailOnParse = false;', "wfLoadExtension( 'PdfHandler' );" );
	}
	settings.push( "require '" + root + "/optional.php';", "wfLoadExtension( 'Layers' );",
		"require '" + root + "/Layers/tests/e2e/fixtures/provider-identity.php';" );
	fs.appendFileSync( conf, '\n' + settings.join( '\n' ) + '\n' );
	run( host, conf, 'update', '--quick' );
	const site = { lane, name, root, conf, base: origin + '/' + name, cargo, forms };
	site.digest = identity( host, site );
	const migration = php( host, conf, [ root + '/Layers/maintenance/migrateLayersToPageHistory.php', '--commit', '--conf', conf ] );
	assert.match( migration, /Migration recorded as complete/ );
	const web = path.join( host.core, name );
	fs.mkdirSync( web, { mode: 0o700 } );
	for ( const file of [ 'index.php', 'api.php', 'load.php', 'rest.php', 'thumb.php' ] ) {
		assert( fs.statSync( path.join( host.core, file ) ).isFile() );
		const code = "<?php\nif ( PHP_SAPI !== 'fpm-fcgi' || getenv( 'LAYERS_HOSTED_TRANSPORT' ) !== 'apache-fpm' || " +
			"!in_array( $_SERVER['REMOTE_ADDR'] ?? '', [ '127.0.0.1', '::1' ], true ) ) { http_response_code( 403 ); exit; }\n" +
			"define( 'MW_INSTALL_PATH', '" + host.core + "' );\n" + "define( 'MW_CONFIG_FILE', '" + conf + "' );\n" +
			"require '" + host.core + '/' + file + "';\n";
		fs.writeFileSync( path.join( web, file ), code, { flag: 'wx', mode: 0o600 } );
	}
	for ( const dir of [ 'resources', 'skins', 'extensions' ] ) { fs.symlinkSync( path.join( host.core, dir ), path.join( web, dir ), 'dir' ); }
	fs.symlinkSync( root + '/uploads', path.join( web, 'images' ), 'dir' );
	return { site, admin };
}

async function createRole( base, admin, name, groups, required, denied ) {
	const password = maskedPassword();
	const creation = await apiClient( base );
	try {
		verifyRights( await creation.login( admin.name, admin.password ), [ 'createaccount', 'userrights' ], [] );
		const account = await creation.api( { action: 'createaccount', username: name, password, retype: password,
			createreturnurl: base + '/index.php', createtoken: ( await creation.token( 'createaccount' ) ).createaccounttoken }, true );
		assert.equal( account.createaccount?.status, 'PASS' );
	} finally { await creation.client.dispose(); }
	const grant = await apiClient( base );
	try {
		await grant.login( admin.name, admin.password );
		const result = await grant.api( { action: 'userrights', user: name, add: groups.join( '|' ),
			token: ( await grant.token( 'userrights' ) ).userrightstoken, reason: 'Hosted synthetic provider roles' }, true );
		assert( result.userrights );
	} finally { await grant.client.dispose(); }
	const check = await apiClient( base );
	try {
		const user = await check.login( name, password );
		verifyRights( user, required, denied );
		assert( groups.every( group => user.groups.includes( group ) ) );
		return { name, password, rights: user.rights, groups: user.groups };
	} finally { await check.client.dispose(); }
}

function publishVariables( host, vars ) {
	for ( const [ key, value ] of Object.entries( vars ) ) {
		assert( /^LAYERS_[A-Z0-9_]+$/.test( key ) && !/[\r\n]/.test( value ) );
		fs.appendFileSync( host.envFile, key + '=' + value + '\n' );
	}
}

async function provision( host, lane ) {
	const cargo = [ 'both', 'cargoonly', 'cargo' ].includes( lane ), forms = lane === 'both';
	const name = ( fieldLanes.includes( lane ) ? 'layers_m44_' : 'layers_m4_' ) + lane + '_' + env.GITHUB_RUN_ID + '_' +
		env.GITHUB_RUN_ATTEMPT + '_' + randomBytes( 6 ).toString( 'hex' );
	const base = origin + '/' + name, root = '/tmp/' + siteName( base, lane ), conf = root + '/LocalSettings.php';
	const password = maskedPassword();
	const { site, admin: adminName } = configure( host, lane, name, root, conf, password, cargo, forms );
	const admin = { name: adminName, password }, expected = { cargo, forms, digest: site.digest };
	const check = await apiClient( base );
	try {
		await hostedIdentity( check.client, base, lane, expected );
		verifyRights( ( await check.api( { action: 'query', meta: 'userinfo', uiprop: 'rights' } ) ).query.userinfo,
			[ 'read' ], [ 'edit', 'upload', 'editlayers', 'deleterevision' ] );
	} finally { await check.client.dispose(); }
	const who = await createRole( base, admin, 'Provider Test Editor',
		[ fieldLanes.includes( lane ) ? 'layers-provider-field' : lane === 'cargo' ? 'layers-provider-report' : 'layers-provider-search' ],
		[ ...ordinary, ...( fieldLanes.includes( lane ) ? [ 'upload' ] : lane === 'cargo' ? [ 'recreatecargodata', 'runcargoqueries' ] : [] ) ], forbidden );
	const accounts = [ { name: who.name, groups: who.groups, rights: who.rights } ];
	const publicSite = { ...site, accounts, media: [] };
	if ( fieldLanes.includes( lane ) ) {
		const prefix = 'LAYERS_PROVIDER_' + lane.toUpperCase() + '_';
		const vars = { [ prefix + 'SERVER' ]: base, [ prefix + 'IDENTITY' ]: site.digest,
			[ prefix + 'USER' ]: who.name, [ prefix + 'PASSWORD' ]: who.password,
			[ prefix + 'CARGO' ]: cargo ? '1' : '0', [ prefix + 'FORMS' ]: forms ? '1' : '0' };
		if ( lane === 'archive' ) {
			const operator = await createRole( base, admin, 'Provider Archive Operator', [ 'layers-provider-archive' ],
				[ 'read', 'upload', 'reupload', 'deleterevision' ], [ 'editlayers', 'layers-admin', 'noratelimit' ] );
			accounts.push( { name: operator.name, rights: operator.rights, groups: operator.groups } );
			vars.LAYERS_TEST_ARCHIVE_USER = operator.name;
			vars.LAYERS_TEST_ARCHIVE_PASSWORD = operator.password;
		}
		if ( cargo ) {
			const setup = await apiClient( base );
			try {
				await setup.login( admin.name, admin.password );
				const { edit } = await setup.api( { action: 'edit', title: 'Template:M44Sop', text: tableSource, createonly: 1,
					token: ( await setup.token( 'csrf' ) ).csrftoken }, true );
				assert.equal( edit.result, 'Success' );
				publicSite.tableTemplate = await ownerWitness( setup.api, 'Template:M44Sop' );
			} finally { await setup.client.dispose(); }
			run( host, conf, 'runJobs', '--maxjobs=200' );
			run( host, conf, 'Cargo:cargoRecreateData', '--table', 'M44Sop' );
			run( host, conf, 'runJobs', '--maxjobs=200' );
			const read = await apiClient( base );
			try {
				await read.login( who.name, who.password );
				assert.deepEqual( ( await read.api( { action: 'cargoquery', tables: 'M44Sop', fields: 'Batch,Photo,layerset,Reading' } ) ).cargoquery, [] );
			} finally { await read.client.dispose(); }
		}
		publishVariables( host, vars );
	} else {
		const setup = await createRole( base, admin, 'Provider Setup Editor', [ 'layers-provider-field' ], [ ...ordinary, 'upload' ], forbidden );
		accounts.push( { name: setup.name, rights: setup.rights, groups: setup.groups } );
		const prefix = 'LAYERS_' + lane.toUpperCase() + '_';
		const batch = randomBytes( 6 ).toString( 'hex' ), receipt = path.join( host.temp, name + '-seed.json' );
		const seed = { [ prefix + 'SERVER' ]: base, [ prefix + 'BATCH' ]: batch, [ prefix + 'SEED' ]: receipt,
			[ prefix + 'IDENTITY' ]: site.digest };
		if ( lane === 'search' ) {
			const folder = path.join( host.temp, name + '-media' );
			execFileSync( process.execPath, [ path.join( host.workspace, 'tests/e2e/fixtures/generate-search-media.js' ), folder ],
				{ cwd: host.workspace, timeout: 120000, stdio: 'inherit' } );
			const session = await apiClient( base );
			try {
				await session.login( setup.name, setup.password );
				for ( const filename of [ 'Layers migration fixture B.pdf', 'B010.jpg', 'B020.jpg' ] ) {
					const bytes = fs.readFileSync( path.join( folder, filename ) );
					const { upload } = await session.api( { action: 'upload', filename,
						token: ( await session.token( 'csrf' ) ).csrftoken,
						file: { name: filename, mimeType: filename.endsWith( '.pdf' ) ? 'application/pdf' : 'image/jpeg', buffer: bytes } }, true, true );
					assert.equal( upload.result, 'Success' );
					const media = await mediaWitness( session.api, base, filename );
					assert.equal( media.versions[ 0 ].sha256, hash( bytes ) );
					publicSite.media.push( media );
				}
			} finally { await session.client.dispose(); }
		}
		execFileSync( process.execPath, [ path.join( host.workspace, 'tests/e2e/fixtures/seed-report-fixtures.js' ), lane ],
			{ cwd: host.workspace, timeout: 180000, stdio: 'inherit', env: { ...env, ...seed,
				LAYERS_SEED_USERNAME: setup.name, LAYERS_SEED_PASSWORD: setup.password } } );
		run( host, conf, 'runJobs', '--maxjobs=300' );
		const seeded = JSON.parse( fs.readFileSync( receipt, 'utf8' ) );
		const read = await apiClient( base );
		try {
			publicSite.owners = {};
			for ( const key of ( lane === 'cargo' ? [ 'owner', 'isolation' ] : [ 'owner' ] ) ) {
				const saved = await ownerWitness( read.api, seeded[ key ].title );
				assert.equal( saved.pageId, seeded[ key ].pageId );
				assert.equal( saved.latest.revid, seeded[ key ].revid );
				assert.equal( saved.latest.user, setup.name );
				publicSite.owners[ key ] = saved;
			}
		} finally { await read.client.dispose(); }
		publishVariables( host, { ...seed, [ prefix + 'ACCEPTANCE' ]: JSON.stringify( seeded ),
			[ prefix + 'ACCEPTANCE_USER' ]: who.name, [ prefix + 'ACCEPTANCE_PASSWORD' ]: who.password } );
	}
	return publicSite;
}

async function provisionAll() {
	const host = assertHost();
	const site = await apiClient( origin );
	try {
		const { general: info, extensions } = ( await site.api( { action: 'query', meta: 'siteinfo',
			siprop: 'general|extensions' } ) ).query;
		assert.equal( info.wikiid, 'mediawiki' ); assert.equal( info.scriptpath, '' );
		assert.equal( info.generator, 'MediaWiki ' + env.LAYERS_E2E_CORE );
		assert.equal( info.layerspagehistorymigrated, true, 'Provider root fixture must be migrated' );
		assert( extensions.some( extension => extension.name === 'Layers' ), 'Provider root must register Layers' );
		assert( extensions.some( extension => extension.name === 'PDF Handler' ), 'Provider root must register PDF Handler' );
	} finally { await site.client.dispose(); }
	assert.equal( env.LAYERS_PROVIDER_CARGO_VERSION, host.providers.Cargo.version );
	const sites = [];
	for ( const lane of [ ...fieldLanes, ...reportLanes ] ) {
		try { sites.push( await provision( host, lane ) ); } catch ( error ) {
			throw new Error( 'Provider fixture ' + lane + ' could not be provisioned: ' + error.message );
		}
	}
	const quietUntil = Date.now() + 600000;
	fs.writeFileSync( path.join( host.temp, 'layers-hosted-provider-fixtures.json' ), JSON.stringify( {
		commit: env.GITHUB_SHA, core: env.LAYERS_E2E_CORE, parser: env.LAYERS_E2E_PARSER, providers: host.providers, sites, quietUntil
	}, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
	const missingPilot = path.join( host.temp, 'layers-unconfigured-provider-acceptance.json' );
	assert( !fs.existsSync( missingPilot ) );
	publishVariables( host, { LAYERS_PROVIDER_HOSTED: '1', LAYERS_PROVIDER_REPORT_QUIET_UNTIL: String( quietUntil ),
		LAYERS_ACCEPTANCE_CONFIG: missingPilot } );
}

module.exports = { assertHost, identity, optionalText, run, publishVariables, providerPins };
if ( require.main === module ) {
	provisionAll().catch( error => {
		// Preserve the failed disposable fixture, with no reset of unproved state.
		// eslint-disable-next-line no-console
		console.error( error.message ); process.exitCode = 1;
	} );
}
