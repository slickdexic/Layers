/* eslint-env node */
'use strict';

// Separate post-provider-readback diagnostic. It never changes an existing selected case or wiki configuration.
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { randomBytes } = require( 'node:crypto' );
const { execFileSync } = require( 'node:child_process' );
const { isDeepStrictEqual } = require( 'node:util' );
const { JSDOM } = require( 'jsdom' );
const { assertHost, identity } = require( './provision-hosted-provider-sites' );
const { hostedIdentity, apiClient, verifyRights, ownerWitness } = require( '../helpers/hosted-provider-site' );
const { nativeConfig } = require( '../helpers/reader-freshness-diagnostics' );
const { cargoCacheSite, cargoCacheFailure, cargoCacheNativeResponse } = require( './hosted-cargo-cache-guard' );
const { classifyCargoCache } = require( './cargo-cache-classification' );

const env = process.env;
const scope = 'cargo_cache_probe';
const categories = new Map( [ [ '17 psi', 'initial' ], [ '29 psi', 'changed' ], [ '51 psi', 'restored' ],
	[ 'No row', 'missing' ], [ '', 'blank' ] ] );
const category = value => typeof value === 'string' ? categories.get( value.trim() ) || 'other' : null;
const timestamp = value => String( value || '' ).replace( /\D/g, '' );
const pause = ms => new Promise( resolve => setTimeout( resolve, ms ) );

function nativeProbe( host, site, parameters ) {
	const probe = 'tests/e2e/fixtures/HostedCargoCacheProbe.php';
	const file = path.join( host.layers, probe );
	assert.match( file, /^\/[A-Za-z0-9_./-]+$/ );
	assert( fs.readFileSync( file ).equals( execFileSync( 'git', [ '-C', host.workspace, 'show', env.GITHUB_SHA + ':' + probe ] ) ) );
	const result = execFileSync( 'php', [ host.core + '/maintenance/run.php', 'eval', '--conf', site.conf ], {
		cwd: host.core, env: { ...env, MW_INSTALL_PATH: host.core, MW_CONFIG_FILE: site.conf,
			LAYERS_E2E_CARGO_CACHE_PROBE: JSON.stringify( parameters ) }, encoding: 'utf8', timeout: 15000,
		input: 'require ' + JSON.stringify( file ) + '; \\MediaWiki\\Extension\\Layers\\Tests\\E2E\\HostedCargoCacheProbe::printWitness();\n'
	} );
	const marker = 'LAYERS_E2E_CARGO_CACHE=';
	const lines = result.split( /\r?\n/ ).filter( line => line.startsWith( marker ) );
	assert.equal( lines.length, 1 );
	const proof = JSON.parse( lines[ 0 ].slice( marker.length ) );
	assert.equal( proof.nativeIdentityExact, true );
	return proof;
}

function fieldWitness( config ) {
	const fields = {};
	for ( const key of Object.keys( config?.wgLayersDrawingFields || {} ) ) {
		const entry = JSON.parse( key );
		if ( Array.isArray( entry ) && entry[ 0 ] === scope && [ 'reading', 'blank', 'unknown' ].includes( entry[ 1 ] ) ) {
			( fields[ entry[ 1 ] ] ||= [] ).push( category( entry[ 2 ] ) );
		}
	}
	return fields;
}

async function articleWitness( session, site, owner, oldid = null ) {
	const query = new URLSearchParams( { title: owner.replaceAll( ' ', '_' ) } );
	if ( oldid !== null ) { query.set( 'oldid', oldid ); }
	const url = site.base + '/index.php?' + query;
	const response = await session.client.get( url, { maxRedirects: 0, timeout: 10000 } );
	assert( response.ok() && response.url() === url );
	assert.equal( response.headers()[ 'x-layers-e2e-provider-identity' ], site.digest );
	assert.match( response.headers()[ 'content-type' ] || '', /^text\/html(?:\s*;|$)/i );
	const body = await response.body();
	assert( body.length > 0 && body.length < 4 * 1024 * 1024 );
	const html = body.toString( 'utf8' );
	const config = nativeConfig( html );
	assert( config );
	const dom = new JSDOM( html );
	try {
		const nodes = dom.window.document.querySelectorAll( '#layers-cargo-cache-stock' );
		assert.equal( nodes.length, 1 );
		return { pageId: config.wgArticleId, revision: config.wgRevisionId, latest: config.wgCurRevisionId,
			stock: category( nodes[ 0 ].textContent ), fields: fieldWitness( config ) };
	} finally { dom.window.close(); }
}

async function waitAfter( api, proof ) {
	const boundary = [ proof.pages.pageId.touched, proof.currentCache.cacheTime, proof.outdatedCache.cacheTime ]
		.map( timestamp ).filter( value => /^\d{14}$/.test( value ) ).sort().at( -1 );
	assert( boundary );
	const deadline = Date.now() + 5000;
	while ( Date.now() < deadline ) {
		const response = await api( { action: 'query', meta: 'siteinfo', siprop: 'general', curtimestamp: 1 } );
		const now = timestamp( response.curtimestamp );
		assert.match( now, /^\d{14}$/ );
		if ( now > boundary ) { return now; }
		await pause( 100 );
	}
	throw new Error( 'No verified later native timestamp' );
}

async function run() {
	const host = assertHost();
	const fixture = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-hosted-provider-fixtures.json' ), 'utf8' ) );
	const site = cargoCacheSite( env, fixture );
	for ( const file of [ 'tests/e2e/fixtures/qualify-hosted-cargo-cache.js', 'tests/e2e/fixtures/hosted-cargo-cache-guard.js',
		'tests/e2e/fixtures/cargo-cache-classification.js' ] ) {
		assert( fs.readFileSync( path.join( host.layers, file ) ).equals( execFileSync( 'git', [ '-C', host.workspace, 'show', env.GITHUB_SHA + ':' + file ] ) ) );
	}
	assert.equal( identity( host, site ), site.digest );
	const receiptPath = path.join( host.temp, 'layers-hosted-cargo-cache-diagnostic.json' );
	assert( !fs.existsSync( receiptPath ) );
	const receipt = { commit: env.GITHUB_SHA, core: fixture.core, parser: fixture.parser, lane: 'cargoonly',
		cargoVersion: fixture.providers.Cargo.version, cargoCommit: fixture.providers.Cargo.commit,
		selectedOutcome: env.LAYERS_CARGO_CACHE_SELECTED_OUTCOME, readbackOutcome: env.LAYERS_CARGO_CACHE_READBACK_OUTCOME,
		nativeIdentityExact: true, observations: [], complete: false, cleanupExact: false };
	let stage = 'identity';
	const session = await apiClient( site.base, ( action, response ) => {
		const proof = cargoCacheNativeResponse( action, response, site.digest );
		receipt.lastNative = { stage, ...proof };
		if ( response?.ok() ) {
			assert( proof.json && proof.nativeIdentityExact, 'Cargo diagnostic API response identity refused' );
		}
	} );
	const api = session.api;
	try {
		await hostedIdentity( session.client, site.base, 'cargoonly', { cargo: true, forms: false, digest: site.digest } );
		const actor = env.LAYERS_PROVIDER_CARGOONLY_USER;
		verifyRights( await session.login( actor, env.LAYERS_PROVIDER_CARGOONLY_PASSWORD ),
			[ 'read', 'edit', 'createpage', 'editlayers', 'runcargoqueries' ], [ 'layers-admin', 'noratelimit', 'deleterevision' ] );
		assert.deepEqual( await ownerWitness( api, 'Template:M44Sop' ), site.tableTemplate );
		stage = 'authenticated native CSRF token read';
		const { csrftoken: token } = await session.token( 'csrf' );
		assert( typeof token === 'string' && token.length > 2, 'Native authenticated CSRF token unavailable' );
		const batch = 'LayersM44' + randomBytes( 6 ).toString( 'hex' );
		const owner = batch + ' Cargo cache owner';
		const source = batch + ' Cargo cache source';
		const sourceText = value => value ? '{{M44Sop|Batch=' + batch + '|Photo=|layerset=Cache|Reading=' + value + '}}' : 'No stored row';
		const initialMain = 'Dedicated automated Cargo cache comparison fixture.';
		const stockQuery = "{{#cargo_query:tables=M44Sop|where=Batch='" + batch + "'|fields=Reading|no html|default=No row}}";
		const missing = ( await api( { action: 'query', titles: owner + '|' + source } ) ).query.pages;
		assert.equal( missing.length, 2 );
		assert( missing.every( record => record.missing ) );
		assert.deepEqual( ( await api( { action: 'cargoquery', tables: 'M44Sop', fields: 'Reading', where: "Batch='" + batch + "'" } ) ).cargoquery, [] );
		stage = 'source create';
		const sourceCreated = ( await api( { action: 'edit', title: source, createonly: 1, text: sourceText( null ), token }, true ) ).edit;
		assert.equal( sourceCreated.result, 'Success' );
		assert( Number.isInteger( sourceCreated.pageid ) && sourceCreated.pageid > 0 &&
			Number.isInteger( sourceCreated.newrevid ) && sourceCreated.newrevid > 0 );
		receipt.knownSource = { pageId: sourceCreated.pageid, revision: sourceCreated.newrevid };
		stage = 'owner create';
		const ownerCreated = ( await api( { action: 'edit', title: owner, createonly: 1, text: initialMain, token }, true ) ).edit;
		assert.equal( ownerCreated.result, 'Success' );
		assert( Number.isInteger( ownerCreated.pageid ) && ownerCreated.pageid > 0 &&
			Number.isInteger( ownerCreated.newrevid ) && ownerCreated.newrevid > 0 && sourceCreated.pageid !== ownerCreated.pageid );
		receipt.knownOwner = { pageId: ownerCreated.pageid, revision: ownerCreated.newrevid };
		stage = 'source baseline readback';
		const sourceBaseline = await ownerWitness( api, source );
		assert.equal( sourceBaseline.latest.revid, sourceCreated.newrevid );
		assert.equal( sourceBaseline.latest.user, actor );
		const baselineDocument = { schemaVersion: 1, surfaces: [ { id: 'baseline', kind: 'slide', label: 'Cache diagnostic baseline',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'baseline_text', type: 'text', x: 30, y: 40, fontSize: 20, text: 'Synthetic cache diagnostic baseline' } ] } ] };
		stage = 'owner baseline publish';
		const baselineSaved = ( await api( { action: 'layerspublish', owner, pageid: ownerCreated.pageid, baserevid: ownerCreated.newrevid,
			data: JSON.stringify( baselineDocument ), maintext: initialMain, summary: 'Seed synthetic Cargo cache baseline', token }, true ) ).layerspublish;
		assert.equal( baselineSaved.result, 'Success' );
		stage = 'owner baseline readback';
		const initial = await ownerWitness( api, owner );
		assert.equal( initial.latest.revid, baselineSaved.revid );
		assert.equal( initial.latest.parentid, ownerCreated.newrevid );
		assert.equal( initial.latest.user, actor );
		receipt.knownOwner.revision = initial.latest.revid;
		stage = 'owner baseline snapshot';
		const initialSnapshot = ( await api( { action: 'layersread', owner, revid: initial.latest.revid } ) ).layersread.snapshot;
		assert.deepEqual( initialSnapshot, baselineDocument );
		stage = 'source initial row edit';
		const initialSource = ( await api( { action: 'edit', title: source, baserevid: sourceCreated.newrevid,
			text: sourceText( '17 psi' ), token }, true ) ).edit;
		assert.equal( initialSource.result, 'Success' );
		assert.equal( initialSource.oldrevid, sourceCreated.newrevid );
		receipt.knownSource.revision = initialSource.newrevid;
		const document = { schemaVersion: 1, surfaces: [ ...initialSnapshot.surfaces, { id: scope, kind: 'slide', label: 'Cargo cache probe',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'reading', type: 'text', x: 30, y: 40, fontSize: 20, text: '{{reading}}' } ] } ] };
		const main = '<span id="layers-cargo-cache-stock">' + stockQuery + '</span>\n{{#layers_fields:' + scope +
			'|reading=' + stockQuery + '|blank=}}\n{{#Slide:Cargo cache probe|layersbinding=v1:' + ownerCreated.pageid + ':' + scope + '}}';
		stage = 'owner field publication';
		const published = ( await api( { action: 'layerspublish', owner, baserevid: initial.latest.revid, pageid: initial.pageId,
			data: JSON.stringify( document ), maintext: main, summary: 'Synthetic stock Cargo and Layers field comparison', token }, true ) ).layerspublish;
		assert.equal( published.result, 'Success' );
		let revision = published.revid;
		let sourceRevision = initialSource.newrevid;
		receipt.ownerPageId = initial.pageId;
		receipt.sourcePageId = sourceCreated.pageid;
		const parameters = () => ( { site: site.name, identity: site.digest, actor, owner, source, batch,
			pageId: initial.pageId, sourcePageId: sourceCreated.pageid, revision, sourceRevision } );
		const wanted = value => ( { reading: [ category( value || 'No row' ) ], blank: [ 'blank' ] } );
		const exactCurrent = async () => {
			const current = await ownerWitness( api, owner );
			const row = await ownerWitness( api, source );
			assert.equal( current.pageId, initial.pageId );
			assert.equal( current.latest.revid, revision );
			assert.equal( current.latest.user, actor );
			assert.equal( row.pageId, sourceCreated.pageid );
			assert.equal( row.latest.revid, sourceRevision );
			assert.equal( row.latest.user, actor );
			return { current, row };
		};
		const compare = async value => {
			// These are independent stock HTTP reads of the exact same authored native page.
			const article = await articleWitness( session, site, owner );
			const native = nativeProbe( host, site, parameters() );
			const query = ( await api( { action: 'cargoquery', tables: 'M44Sop', fields: 'Reading',
				where: "Batch='" + batch + "'" } ) ).cargoquery.map( row => category( row.title.Reading ) );
			const expectedRows = value ? [ category( value ) ] : [];
			const expectedField = category( value || 'No row' );
			return { article, native, query, sqlMatches: isDeepStrictEqual( native.sqlRows, expectedRows ) &&
				isDeepStrictEqual( query, expectedRows ), stockMatches: article.stock === expectedField,
				tupleMatches: isDeepStrictEqual( article.fields, wanted( value ) ),
				revisionMatches: article.pageId === initial.pageId && article.revision === revision && article.latest === revision };
		};
		const purge = async () => {
			const result = await api( { action: 'purge', titles: owner, curtimestamp: 1 }, true );
			assert.equal( result.purge.length, 1 );
			assert.equal( result.purge[ 0 ].title, owner );
			assert.equal( result.purge[ 0 ].purged, true );
			const time = timestamp( result.curtimestamp );
			assert.match( time, /^\d{14}$/ );
			return time;
		};
		stage = 'initial exact owner and source readback';
		const started = await exactCurrent();
		assert.equal( started.current.latest.parentid, initial.latest.revid );
		assert.equal( started.current.latest.slots.main.content, main );
		receipt.knownOwner.revision = started.current.latest.revid;
		stage = 'initial owner snapshot readback';
		assert.deepEqual( ( await api( { action: 'layersread', owner, revid: revision } ) ).layersread.snapshot, document );
		assert.equal( started.row.latest.slots.main.content, sourceText( '17 psi' ) );
		stage = 'initial stock field comparison';
		receipt.observations.push( { state: 'initial', first: await compare( '17 psi' ) } );
		for ( const value of [ '29 psi', null, '51 psi' ] ) {
			stage = 'pre-transition native cache read';
			const before = nativeProbe( host, site, parameters() );
			stage = 'source transition edit';
			const changed = await api( { action: 'edit', title: source, baserevid: sourceRevision, text: sourceText( value ),
				token, curtimestamp: 1 }, true );
			assert.equal( changed.edit.result, 'Success' );
			assert.equal( changed.edit.oldrevid, sourceRevision );
			assert( changed.edit.newrevid > sourceRevision );
			sourceRevision = changed.edit.newrevid;
			receipt.knownSource.revision = sourceRevision;
			stage = 'immediate native purge';
			const immediatePurge = await purge();
			const edited = timestamp( changed.curtimestamp );
			assert.match( edited, /^\d{14}$/ );
			assert( immediatePurge >= edited );
			stage = 'first native stock and Layers comparison';
			const first = await compare( value );
			stage = 'verified later native second';
			const laterTime = await waitAfter( api, first.native );
			stage = 'later native purge';
			const laterPurge = await purge();
			assert( laterPurge >= laterTime );
			stage = 'later native stock and Layers comparison';
			const later = await compare( value );
			await exactCurrent();
			receipt.observations.push( { state: category( value || 'No row' ), before, edited,
				immediatePurge, sameEditAndPurgeSecond: immediatePurge === edited, first, laterTime, laterPurge, later } );
		}
		stage = 'historical native field distinction';
		const historicalRevision = revision;
		stage = 'historical owner edit';
		const changedOwner = ( await api( { action: 'edit', title: owner, baserevid: revision,
			text: main + '\n<!-- current synthetic cache revision -->', token }, true ) ).edit;
		assert.equal( changedOwner.result, 'Success' );
		assert.equal( changedOwner.oldrevid, revision );
		revision = changedOwner.newrevid;
		receipt.knownOwner.revision = revision;
		await exactCurrent();
		stage = 'historical article read';
		const historical = await articleWitness( session, site, owner, historicalRevision );
		receipt.historical = { ...historical, exactHistoricalRevision: historical.revision === historicalRevision && historical.latest === revision,
			literalOnly: !historical.fields.reading && isDeepStrictEqual( historical.fields.blank, [ 'blank' ] ) && !historical.fields.unknown };
		stage = 'exact synthetic owner and source cleanup';
		await exactCurrent();
		stage = 'known-head owner restore';
		const restored = ( await api( { action: 'layerspublish', owner, baserevid: revision, pageid: initial.pageId,
			data: JSON.stringify( initialSnapshot ), maintext: initialMain, summary: 'Restore synthetic Cargo cache owner', token }, true ) ).layerspublish;
		assert.equal( restored.result, 'Success' );
		revision = restored.revid;
		receipt.knownOwner.revision = revision;
		stage = 'known-head source restore';
		const removed = ( await api( { action: 'edit', title: source, baserevid: sourceRevision, text: sourceText( null ), token }, true ) ).edit;
		assert.equal( removed.result, 'Success' );
		assert.equal( removed.oldrevid, sourceRevision );
		sourceRevision = removed.newrevid;
		receipt.knownSource.revision = sourceRevision;
		stage = 'final exact cleanup readback';
		const final = await exactCurrent();
		assert.deepEqual( final.current.latest.slots, initial.latest.slots );
		assert.deepEqual( ( await api( { action: 'layersread', owner, revid: revision } ) ).layersread.snapshot, initialSnapshot );
		assert.deepEqual( final.row.latest.slots, sourceBaseline.latest.slots );
		assert.deepEqual( nativeProbe( host, site, parameters() ).sqlRows, [] );
		assert.deepEqual( await ownerWitness( api, 'Template:M44Sop' ), site.tableTemplate );
		receipt.cleanupExact = true;
		receipt.complete = true;
		const reads = receipt.observations.flatMap( observation => [ observation.first, observation.later ].filter( Boolean ) );
		receipt.cacheEvidenceComplete = reads.every( read => read.native.currentCache.available || read.native.outdatedCache.available );
		receipt.allReadsFresh = reads.every( read => read.sqlMatches && read.stockMatches && read.tupleMatches && read.revisionMatches ) &&
			receipt.historical.exactHistoricalRevision && receipt.historical.literalOnly;
		receipt.layersCompatibility = classifyCargoCache( receipt );
	} catch ( error ) {
		// Preserve uncertain synthetic data, never retry or overwrite a write with unknown outcome.
		receipt.refusedStage = stage;
		receipt.failure = cargoCacheFailure( error );
	} finally {
		await session.client.dispose();
		fs.writeFileSync( receiptPath, JSON.stringify( receipt, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
	}
	// eslint-disable-next-line no-console
	console.log( JSON.stringify( { diagnostic: 'native-cargo-cache', complete: receipt.complete,
		cleanupExact: receipt.cleanupExact, cacheEvidenceComplete: Boolean( receipt.cacheEvidenceComplete ),
		allReadsFresh: Boolean( receipt.allReadsFresh ), layersCompatibility: receipt.layersCompatibility || null,
		observations: receipt.observations.length } ) );
	return receipt.complete && receipt.cleanupExact && receipt.cacheEvidenceComplete && receipt.layersCompatibility?.qualified === true;
}

run().then( complete => { if ( !complete ) { process.exitCode = 1; } } ).catch( () => {
	// eslint-disable-next-line no-console
	console.error( 'Native Cargo cache diagnostic admission refused' );
	process.exitCode = 1;
} );
