/* eslint-env node */
'use strict';

// Seed and verify only the freshly installed, disposable hosted fixture wiki.
const { request } = require( '@playwright/test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const crypto = require( 'node:crypto' );
const manifest = require( '../../extension.json' );
const { saveFixtureDefinitions } = require( './helpers/hosted-editor-save-fixtures' );

const fixtureDefinitions = [
	{
		owner: 'Layers_browser_acceptance', surface: 'presentation', name: 'Welcome Slide',
		main: 'Dedicated automated Layers history acceptance page.\n\n{{#Slide:Welcome Slide}}',
		width: 800, height: 600, layers: [], mutableHead: true
	},
	{
		owner: 'Layers_accessibility_ci', surface: 'pc-accessibility', name: 'Keyboard checks',
		main: 'Dedicated automated accessibility fixture.\n\n{{#Slide:Keyboard checks}}',
		width: 400, height: 200, layers: [ { id: 'ci-text', type: 'text', text: 'Keyboard layer name test', x: 20, y: 40, fontSize: 20, fill: '#000000' } ]
	},
	{
		owner: 'Layers_viewport_ci', surface: 'viewport-ci-slide', name: 'Viewport checks',
		main: 'Dedicated automated viewport fixture.\n\n{{#Slide:Viewport checks}}',
		width: 800, height: 600, layers: [ { id: 'ci-viewport-rectangle', type: 'rectangle', x: 300, y: 220,
			width: 180, height: 120, fill: '#0088cc', stroke: '#003366', strokeWidth: 2 } ]
	},
	...saveFixtureDefinitions
];

function snapshotFor( fixture ) {
	return { schemaVersion: 1, surfaces: [ { id: fixture.surface, kind: 'slide', label: fixture.name,
		canvas: { width: fixture.width, height: fixture.height, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
		layers: fixture.layers } ] };
}

function guard( env, args ) {
	const base = env.MW_SERVER, core = env.LAYERS_E2E_CORE, parser = env.LAYERS_E2E_PARSER;
	if ( env.CI !== 'true' || env.GITHUB_ACTIONS !== 'true' || env.LAYERS_E2E_DISPOSABLE !== '1' ||
		base !== 'http://localhost:8080' || env.MW_USERNAME !== 'Admin' || !env.MW_PASSWORD ||
		!env.RUNNER_TEMP || !/^\d+$/.test( env.GITHUB_RUN_ID || '' ) || !/^\d+$/.test( env.GITHUB_RUN_ATTEMPT || '' ) ||
		!/^[a-f0-9]{40}$/.test( env.GITHUB_SHA || '' ) ||
		!( ( core === '1.44.3' && parser === 'legacy' ) || ( core === '1.47.2' && parser === 'parsoid' ) ) ) {
		throw new Error( 'Fresh hosted disposable CI wiki, exact source identity and explicit test credentials required' );
	}
	const phase = args.length === 2 && args[ 0 ] === '--verify' ? args[ 1 ] : null;
	if ( args.length && ( !phase || !/^[a-z0-9-]+$/.test( phase ) ) ) {
		throw new Error( 'Use seed with no arguments or --verify <selected-phase>' );
	}
	return { base, core, parser, phase, run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT, commit: env.GITHUB_SHA,
		receiptPath: path.join( env.RUNNER_TEMP, 'layers-e2e-fixtures.json' ), temp: env.RUNNER_TEMP };
}

function hash( value ) {
	assert.equal( typeof value, 'string' );
	return crypto.createHash( 'sha256' ).update( value ).digest( 'hex' );
}

async function readonlyParserDiagnostic( get, config, identity ) {
	const runtime = fs.readFileSync( path.join( config.temp, 'layers-e2e-runtime.txt' ), 'utf8' ).split( /\r?\n/ );
	assert( runtime.includes( 'event_commit=' + config.commit ) );
	const version = runtime.find( line => /^hosted_fpm_version=8\.3\.\d+$/.test( line ) );
	assert( version, 'Exact PHP 8.3 FPM admission required for the 1.44 parser diagnostic' );
	const title = 'Layers_hosted_parser_diagnostic_' + config.run + '_' + config.attempt;
	const receipt = path.join( config.temp, 'layers-e2e-parser-diagnostic.json' );
	assert( !fs.existsSync( receipt ), 'Use a fresh parser diagnostic receipt' );
	const missing = async () => {
		const response = await get( { action: 'query', titles: title, prop: 'info' } );
		const page = response.query?.pages?.[ 0 ];
		assert( page?.missing && page.title.replaceAll( ' ', '_' ) === title, 'Read-only parser probe title must not exist' );
	};
	await missing();
	let parsed;
	let parseTransportFailed = false;
	try {
		parsed = await get( { action: 'parse', title, text: fixtureDefinitions[ 0 ].main,
			contentmodel: 'wikitext', prop: 'text|modules' } );
	} catch {
		parseTransportFailed = true;
	}
	let probeMissingAfter = false;
	try {
		await missing();
		probeMissingAfter = true;
	} catch {
		// A failed read after the diagnostic cannot establish preservation.
	}
	const text = parsed?.parse?.text;
	const errorCode = /^[a-z0-9_-]{1,80}$/i.test( parsed?.error?.code || '' ) ? parsed.error.code : null;
	const parseSucceeded = !parseTransportFailed && !parsed?.error && typeof text === 'string' && text.length > 0;
	const evidence = {
		identity, phpVersion: version.split( '=' )[ 1 ], title, probeMissingBefore: true,
		probeMissingAfter, parseTransportFailed, parseSucceeded, errorCode,
		htmlSha256: parseSucceeded ? hash( text ) : null
	};
	fs.writeFileSync( receipt, JSON.stringify( evidence, null, 2 ) + '\n', { mode: 0o600, flag: 'wx' } );
	assert( probeMissingAfter && parseSucceeded, 'Native read-only 1.44/PHP 8.3 parser diagnostic did not pass' );
}

const restoreSummary = 'Restore baseline snapshot via exact-base publication';

function verifyGenericChain( revisions, before, after, actor ) {
	assert.equal( revisions.length, 5, 'Expected exactly four new generic Save/restore revisions and the previous head' );
	assert.equal( revisions[ 0 ].revid, after.revision, 'Generic head changed during chain read' );
	assert.equal( revisions[ 4 ].revid, before.revision, 'Generic chain did not reach its independently witnessed parent' );
	const seen = new Set();
	const result = [];
	for ( let index = 0; index < revisions.length; index++ ) {
		const revision = revisions[ index ];
		assert.ok( Number.isSafeInteger( revision.revid ) && revision.revid > 0 && !seen.has( revision.revid ), 'Invalid or duplicate revision identity' );
		seen.add( revision.revid );
		const slots = {};
		for ( const name of [ 'main', 'layers' ] ) {
			const slot = revision.slots?.[ name ];
			assert.ok( slot?.sha1 && typeof slot.content === 'string', 'Generic revision lacks exact saved slot content' );
			slots[ name ] = { sha1: slot.sha1, sha256: hash( slot.content ) };
		}
		assert.deepStrictEqual( slots.main, before.slots.main, 'Generic action changed the owning page text' );
		if ( index === revisions.length - 1 ) {
			assert.deepStrictEqual( slots, before.slots, 'Generic chain started from a different saved baseline' );
			break;
		}
		assert.equal( revision.parentid, revisions[ index + 1 ].revid, 'Generic revision parent chain is incomplete' );
		assert.equal( revision.userid, actor.id, 'Generic action was written by another actor' );
		assert.equal( revision.user, actor.name, 'Generic action was written by another actor' );
		assert.equal( revision.comment === restoreSummary, index % 2 === 0, 'Expected each generic Save to be followed by its exact baseline restore' );
		if ( index % 2 === 0 ) {
			assert.deepStrictEqual( slots, before.slots, 'Generic restoration did not return every saved slot to the exact baseline' );
		} else {
			assert.notDeepStrictEqual( slots.layers, before.slots.layers, 'Generic Save did not publish a changed layer set' );
		}
		result.push( { revision: revision.revid, parent: revision.parentid, actorId: revision.userid, actor: revision.user,
			summary: revision.comment, slots } );
	}
	return result;
}

async function run( env = process.env, args = process.argv.slice( 2 ) ) {
	const config = guard( env, args );
	// Each request uses independent native HTTP admission on the hosted server.
	// Never retry an uncertain mutation; an interrupted seed remains invalid.
	const api = await request.newContext( { extraHTTPHeaders: { Connection: 'close' } } );
	const call = async ( method, params ) => {
		const label = 'Disposable CI API ' + method + ' action=' + params.action;
		const fields = { ...params, format: 'json', formatversion: 2 };
		try {
			const response = await api.fetch( config.base + '/api.php', {
				method, maxRedirects: 0, ...( method === 'GET' ? { params: fields } : { form: fields } )
			} );
			if ( !response.ok() ) {
				throw new Error( 'HTTP status ' + response.status() );
			}
			return await response.json();
		} catch ( error ) {
			throw new Error( label + ' failed: ' + error.message );
		}
	};
	const get = params => call( 'GET', params );
	const post = params => call( 'POST', params );
	try {
		const info = await get( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } );
		const general = info.query?.general, layers = info.query?.extensions?.find( extension => extension.name === 'Layers' );
		if ( general?.sitename !== 'Layers Test Wiki' || general.wikiid !== 'mediawiki' ||
			general.generator !== 'MediaWiki ' + config.core || general.scriptpath !== '' || general.server !== config.base ||
			layers?.version !== manifest.version || general.layerspagehistorymigrated !== true ) {
			throw new Error( 'Disposable CI wiki, core, migration or Layers package identity does not match' );
		}
		const identity = { run: config.run, attempt: config.attempt, commit: config.commit, wikiid: general.wikiid,
			core: general.generator, server: general.server, scriptpath: general.scriptpath, layersVersion: layers.version, migrated: true, parser: config.parser };
		const imageResult = await get( { action: 'query', titles: 'File:Test_image.png', prop: 'imageinfo', iiprop: 'sha1|size|mime' } );
		const imagePage = imageResult.query?.pages?.[ 0 ], image = imagePage?.imageinfo?.[ 0 ];
		assert.ok( imagePage?.pageid > 0 && imagePage.title.replaceAll( ' ', '_' ) === 'File:Test_image.png' &&
			image?.sha1 && image.width === 800 && image.height === 600 && image.mime === 'image/png',
			'Disposable synthetic image is missing or has a different source identity' );
		const imageWitness = { title: imagePage.title, pageId: imagePage.pageid, sha1: image.sha1, width: image.width, height: image.height, size: image.size, mime: image.mime };

		const readOwner = async fixture => {
			const queried = await get( { action: 'query', titles: fixture.owner, prop: 'revisions', rvprop: 'ids|slotsha1|content', rvslots: '*' } );
			const page = queried.query?.pages?.[ 0 ], revision = page?.revisions?.[ 0 ];
			assert.ok( page?.pageid > 0 && revision?.revid > 0, 'Missing expected disposable owner or revision' );
			assert.equal( page.title.replaceAll( ' ', '_' ), fixture.owner );
			assert.equal( revision.slots?.main?.content, fixture.main );
			const slots = {};
			for ( const name of [ 'main', 'layers' ] ) {
				const slot = revision.slots?.[ name ];
				assert.ok( slot?.sha1 && typeof slot.content === 'string', 'Expected exact slot content and SHA1' );
				slots[ name ] = { sha1: slot.sha1, sha256: hash( slot.content ) };
			}
			const read = await get( { action: 'layersread', owner: fixture.owner, revid: revision.revid } );
			assert.equal( read.layersread?.revisionId, revision.revid, 'Read did not confirm the exact owner revision' );
			assert.deepStrictEqual( read.layersread?.snapshot, snapshotFor( fixture ), 'Disposable layer-set baseline differs' );
			return { owner: fixture.owner, surface: fixture.surface, pageId: page.pageid, revision: revision.revid, slots };
		};
		const verifyParser = async () => {
			const response = await api.get( config.base + '/index.php', { maxRedirects: 0, params: { title: fixtureDefinitions[ 0 ].owner } } );
			if ( !response.ok() ) { throw new Error( 'Reader article parser preflight failed' ); }
			const html = await response.text();
			const native = /data-mw-parsoid-version=["']/.test( html );
			assert.equal( native, config.parser === 'parsoid', 'Actual reader article parser did not match the selected hosted lane' );
		};
		if ( config.phase ) {
			const baseline = JSON.parse( fs.readFileSync( config.receiptPath, 'utf8' ) );
			assert.deepStrictEqual( baseline.identity, identity );
			assert.deepStrictEqual( baseline.image, imageWitness );
			assert.ok( Number.isSafeInteger( baseline.actor?.id ) && baseline.actor.id > 0 && baseline.actor.name === env.MW_USERNAME,
				'Missing exact registered seed actor' );
			const owners = [];
			for ( const fixture of fixtureDefinitions ) {
				const actual = await readOwner( fixture );
				const initial = baseline.owners.find( item => item.owner === fixture.owner );
				assert.ok( initial, 'Missing seed fixture receipt' );
				assert.equal( actual.pageId, initial.pageId );
				assert.equal( actual.surface, initial.surface );
				assert.deepStrictEqual( actual.slots, initial.slots, 'Saved slot content drifted from seed' );
				if ( fixture.mutableHead ) {
					assert.ok( actual.revision >= initial.revision, 'Owned fixture head predates seed' );
				} else {
					assert.equal( actual.revision, initial.revision, 'Read-only fixture head changed' );
				}
				owners.push( actual );
			}
			const editorSaveChains = [];
			if ( config.phase === 'after-editor' ) {
				const standard = owners.find( owner => owner.owner === fixtureDefinitions[ 0 ].owner );
				assert.equal( standard.revision, baseline.owners.find( owner => owner.owner === standard.owner ).revision,
					'The independent editor journeys must leave the ordinary generic owner untouched' );
				for ( const fixture of saveFixtureDefinitions ) {
					const before = baseline.owners.find( owner => owner.owner === fixture.owner );
					const after = owners.find( owner => owner.owner === fixture.owner );
					const chain = await get( { action: 'query', pageids: after.pageId, prop: 'revisions',
						rvprop: 'ids|user|userid|comment|slotsha1|content', rvslots: '*', rvstartid: after.revision,
						rvendid: before.revision, rvdir: 'older', rvlimit: fixture.publications + 3 } );
					assert.ok( !chain.error && !chain.continue && chain.query?.pages?.length === 1 );
					const saved = chain.query.pages[ 0 ];
					assert.equal( saved.pageid, after.pageId );
					assert.equal( saved.title.replaceAll( ' ', '_' ), fixture.owner );
					assert.equal( saved.revisions.length, fixture.publications + 2, 'Expected actual Save revisions and one restoration' );
					assert.equal( saved.revisions[ 0 ].revid, after.revision );
					assert.equal( saved.revisions.at( -1 ).revid, before.revision );
					const revisions = saved.revisions.map( ( revision, index ) => {
						const slots = {};
						for ( const name of [ 'main', 'layers' ] ) {
							const slot = revision.slots?.[ name ];
							assert.ok( slot?.sha1 && typeof slot.content === 'string' );
							slots[ name ] = { sha1: slot.sha1, sha256: hash( slot.content ) };
						}
						assert.deepStrictEqual( slots.main, before.slots.main );
						if ( index < saved.revisions.length - 1 ) {
							assert.equal( revision.parentid, saved.revisions[ index + 1 ].revid );
							assert.equal( revision.userid, baseline.actor.id );
							assert.equal( revision.user, baseline.actor.name );
							assert.equal( revision.comment === restoreSummary, index === 0 );
						}
						if ( index === 0 || index === saved.revisions.length - 1 ) { assert.deepStrictEqual( slots, before.slots ); }
						else { assert.notDeepStrictEqual( slots.layers, before.slots.layers ); }
						return { revision: revision.revid, parent: revision.parentid, actorId: revision.userid, actor: revision.user, slots };
					} );
					editorSaveChains.push( { owner: fixture.owner, pageId: after.pageId, revisions } );
				}
				assert.equal( editorSaveChains.length, saveFixtureDefinitions.length );
			}
			let genericChain;
			if ( config.phase === 'after-generic' ) {
				const previous = JSON.parse( fs.readFileSync( path.join( config.temp, 'layers-e2e-witness-before-generic.json' ), 'utf8' ) );
				assert.equal( previous.phase, 'before-generic' );
				assert.deepStrictEqual( previous.identity, identity );
				assert.deepStrictEqual( previous.image, imageWitness );
				assert.deepStrictEqual( previous.actor, baseline.actor );
				assert.equal( previous.owners.length, owners.length );
				for ( const owner of owners ) {
					const before = previous.owners.find( item => item.owner === owner.owner );
					assert.ok( before, 'Missing prior generic phase fixture witness' );
					assert.equal( owner.pageId, before.pageId );
					assert.equal( owner.surface, before.surface );
					assert.deepStrictEqual( owner.slots, before.slots );
					if ( owner.owner === fixtureDefinitions[ 0 ].owner ) {
						const chain = await get( { action: 'query', pageids: owner.pageId, prop: 'revisions',
							rvprop: 'ids|user|userid|comment|slotsha1|content', rvslots: '*',
							rvstartid: owner.revision, rvendid: before.revision, rvdir: 'older', rvlimit: 6 } );
						assert.ok( !chain.error && !chain.continue && chain.query?.pages?.length === 1, 'Generic history read was incomplete' );
						const page = chain.query.pages[ 0 ];
						assert.equal( page.pageid, owner.pageId );
						assert.equal( page.title.replaceAll( ' ', '_' ), owner.owner );
						genericChain = verifyGenericChain( page.revisions, before, owner, baseline.actor );
					} else {
						assert.equal( owner.revision, before.revision, 'Independent fixture head changed during generic phase' );
					}
				}
				assert.equal( genericChain?.length, 4 );
			}
			await verifyParser();
			fs.writeFileSync( path.join( config.temp, 'layers-e2e-witness-' + config.phase + '.json' ),
				JSON.stringify( { identity, image: imageWitness, actor: baseline.actor, owners, phase: config.phase, genericChain, editorSaveChains }, null, 2 ) + '\n', { mode: 0o600, flag: 'wx' } );
			console.log( 'Verified exact saved slots and runtime for selected phase: ' + config.phase );
			return;
		}
		assert.equal( fs.existsSync( config.receiptPath ), false, 'Disposable seed must be fresh' );
		const loginToken = ( await get( { action: 'query', meta: 'tokens', type: 'login' } ) ).query.tokens.logintoken;
		const login = await post( { action: 'login', lgname: env.MW_USERNAME, lgpassword: env.MW_PASSWORD, lgtoken: loginToken } );
		if ( login.login?.result !== 'Success' ) { throw new Error( 'Disposable CI login failed' ); }
		const actor = ( await get( { action: 'query', meta: 'userinfo', uiprop: 'groups' } ) ).query?.userinfo;
		assert.ok( actor?.id > 0 && actor.name === 'Admin' && actor.groups.includes( 'sysop' ), 'Expected registered disposable actor' );
		if ( config.core === '1.44.3' && env.LAYERS_E2E_PHP_SERIES === '8.3' ) {
			await readonlyParserDiagnostic( get, config, identity );
		}
		const csrf = ( await get( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
		const owners = [];
		for ( const fixture of fixtureDefinitions ) {
			const created = await post( { action: 'edit', title: fixture.owner, createonly: 1, text: fixture.main,
				summary: 'Create disposable browser fixture', token: csrf } );
			if ( created.error || created.edit?.result !== 'Success' || !created.edit.newrevid ) { throw new Error( 'Could not create disposable owner: ' + fixture.owner ); }
			const published = await post( { action: 'layerspublish', owner: fixture.owner, baserevid: created.edit.newrevid,
				data: JSON.stringify( snapshotFor( fixture ) ), summary: 'Seed disposable layer set', token: csrf } );
			if ( published.error || published.layerspublish?.result !== 'Success' || !published.layerspublish.revid ) {
				throw new Error( 'Could not publish disposable layer set: ' + ( published.error?.code || fixture.owner ) );
			}
			const verified = await readOwner( fixture );
			assert.equal( verified.revision, published.layerspublish.revid, 'Seed publication is not the verified head' );
			owners.push( verified );
		}
		await verifyParser();
		fs.writeFileSync( config.receiptPath, JSON.stringify( { identity, image: imageWitness, actor: { id: actor.id, name: actor.name }, owners }, null, 2 ) + '\n', { mode: 0o600, flag: 'wx' } );
		console.log( 'Created and verified independent disposable editor, accessibility and viewport layer sets.' );
	} finally { await api.dispose(); }
}

if ( require.main === module ) {
	run().catch( error => { console.error( error.message ); process.exitCode = 1; } );
}
module.exports = { guard, snapshotFor, verifyGenericChain, readonlyParserDiagnostic };
