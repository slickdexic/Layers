/* eslint-env node */
'use strict';

/** Independent stock MediaWiki conditional-request diagnostic on the disposable existing history fixture. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );
const { hostedMode, hostedIdentity, apiClient, verifyRights } = require( '../helpers/hosted-history-site' );
const { nativeConfig } = require( '../helpers/reader-freshness-diagnostics' );

const MAX_HTML = 1024 * 1024;
const TIMEOUT = 6000;
const INITIAL = 'Native conditional validation probe alpha';
const UPDATED = 'Native conditional validation probe beta';
const positive = value => Number.isSafeInteger( value ) && value > 0;

function target( env ) {
	const base = new URL( env.LAYERS_HISTORY_SERVER );
	const batch = env.LAYERS_HISTORY_BATCH || '';
	const digest = env.LAYERS_HISTORY_IDENTITY || '';
	assert( env.CI === 'true' && env.GITHUB_ACTIONS === 'true' && env.LAYERS_E2E_DISPOSABLE === '1' &&
		env.LAYERS_HISTORY_HOSTED === '1' && /^\d+$/.test( env.GITHUB_RUN_ID || '' ) &&
		/^\d+$/.test( env.GITHUB_RUN_ATTEMPT || '' ) && /^[a-f0-9]{40}$/.test( env.GITHUB_SHA || '' ) &&
		base.origin === 'http://localhost:8080' && env.LAYERS_HISTORY_SERVER === base.origin + base.pathname &&
		new RegExp( '^/layers_m4_history_migrated_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_[a-f0-9]{12}$' ).test( base.pathname ) &&
		/^[a-f0-9]{64}$/.test( digest ) && /^[a-f0-9]{12}$/.test( batch ) &&
		env.LAYERS_HISTORY_USERNAME === 'History Editor', 'Native conditional diagnostic fixture refused' );
	return { base: base.href, name: base.pathname.slice( 1 ), digest, owner: 'Layers_native_validator_' + batch };
}

function outcome( { status, prior, updated, conditional, independent, validator, touched } ) {
	assert( positive( prior ) && positive( updated ) && updated > prior && independent === updated &&
		Number.isFinite( Date.parse( validator ) ) && Number.isFinite( Date.parse( touched ) ),
	'Exact current independent native document is required' );
	assert( status === 304 || status === 200, 'Unexpected native conditional response' );
	assert( status === 304 ? conditional === null : positive( conditional ), 'Native conditional response identity refused' );
	const collision = Date.parse( validator ) === Date.parse( touched );
	return { sameValidatorSecond: collision, status, displayedRevision: conditional,
		outcome: status === 304 ? 'not-modified-for-newer-revision' :
			conditional !== updated ? 'stale-conditional-document' : collision ? 'fresh-same-second' : 'fresh-different-second' };
}

function admitEvent( env, source ) {
	assert( hostedMode() );
	const workspace = fs.realpathSync( env.GITHUB_WORKSPACE );
	const relative = 'tests/e2e/fixtures/diagnose-hosted-native-validator.js';
	const git = args => execFileSync( 'git', [ '-C', workspace, ...args ], { timeout: 3000 } );
	assert.equal( git( [ 'rev-parse', 'HEAD' ] ).toString().trim(), env.GITHUB_SHA );
	assert( fs.readFileSync( __filename ).equals( git( [ 'show', env.GITHUB_SHA + ':' + relative ] ) ),
		'Native conditional diagnostic source differs from event tree' );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const fixture = JSON.parse( fs.readFileSync( path.join( temp, 'layers-hosted-history-copy-fixtures.json' ), 'utf8' ) );
	assert.equal( fixture.commit, env.GITHUB_SHA );
	assert( Date.now() >= fixture.quietUntil );
	const matches = fixture.fixtures.filter( entry => entry.lane === 'migrated' );
	assert( matches.length === 1 && matches[ 0 ].server === source.base && matches[ 0 ].name === source.name &&
		matches[ 0 ].nativeIdentity === source.digest, 'Native conditional diagnostic requires the existing admitted fixture' );
	return temp;
}

async function run() {
	const env = process.env;
	const source = target( env ), temp = admitEvent( env, source );
	const session = await apiClient( source.base );
	const { client } = session;
	const api = async ( fields, post = false ) => {
		const params = { ...fields, format: 'json', formatversion: 2 };
		const response = await ( post ? client.post( source.base + '/api.php', { form: params, maxRedirects: 0, timeout: TIMEOUT } ) :
			client.get( source.base + '/api.php', { params, maxRedirects: 0, timeout: TIMEOUT } ) );
		assert( response.ok() && response.headers()[ 'x-layers-e2e-history-identity' ] === source.digest &&
			/^application\/json(?:\s*;|$)/i.test( response.headers()[ 'content-type' ] || '' ), 'Native conditional API response refused' );
		const data = await response.json();
		assert( !data.error, 'Native stock edit or read refused' );
		return data;
	};
	const pageRecord = async expectedRevision => {
		const query = { action: 'query', prop: 'info|revisions', rvslots: '*', rvprop: 'ids|timestamp|user|content|contentmodel' };
		const pages = ( await api( expectedRevision ? { ...query, revids: expectedRevision } :
			{ ...query, titles: source.owner, rvlimit: 1 } ) ).query.pages;
		assert( pages?.length === 1 && pages[ 0 ].title?.replaceAll( ' ', '_' ) === source.owner && !pages[ 0 ].missing &&
			pages[ 0 ].revisions?.length === 1, 'Native plain probe owner unavailable' );
		const page = pages[ 0 ], revision = page.revisions[ 0 ];
		assert( positive( page.pageid ) && positive( revision.revid ) &&
			( !expectedRevision || revision.revid === expectedRevision ) && revision.user === env.LAYERS_HISTORY_USERNAME &&
			Object.keys( revision.slots ).length === 1 && revision.slots.main?.contentmodel === 'wikitext', 'Native probe must have only its ordinary wikitext slot' );
		return { pageId: page.pageid, revisionId: revision.revid, parent: revision.parentid,
			timestamp: revision.timestamp, touched: page.touched, text: revision.slots.main.content };
	};
	const address = source.base + '/index.php?title=' + encodeURIComponent( source.owner );
	const getDocument = async headers => {
		const response = await client.get( address, { headers, maxRedirects: 0, timeout: TIMEOUT } );
		assert( response.url() === address && response.headers()[ 'x-layers-e2e-history-identity' ] === source.digest,
			'Native conditional document identity refused' );
		if ( response.status() === 304 ) { return { status: 304, displayed: null }; }
		assert( response.status() === 200 && /^text\/html(?:\s*;|$)/i.test( response.headers()[ 'content-type' ] || '' ),
			'Unexpected native document response' );
		const body = await response.body();
		assert( body.length <= MAX_HTML, 'Native synthetic document exceeds bounded receipt' );
		const text = body.toString( 'utf8' ), config = nativeConfig( text );
		assert( config && config.wgPageName?.replaceAll( ' ', '_' ) === source.owner && positive( config.wgArticleId ) &&
			positive( config.wgRevisionId ) && config.wgRevisionId === config.wgCurRevisionId, 'Native plain document configuration refused' );
		return { status: 200, pageId: config.wgArticleId, displayed: config.wgRevisionId,
			initial: text.includes( INITIAL ), updated: text.includes( UPDATED ), validator: response.headers()[ 'last-modified' ] };
	};
	let created, updated, receipt, cleanup;
	let csrf;
	try {
		await hostedIdentity( client, source.base, 'migrated', true );
		assert( env.LAYERS_HISTORY_PASSWORD, 'Native synthetic role credential is unavailable' );
		const user = await session.login( env.LAYERS_HISTORY_USERNAME, env.LAYERS_HISTORY_PASSWORD );
		verifyRights( user, [ 'read', 'edit', 'createpage' ], [ 'layers-admin', 'rollback', 'suppressredirect' ] );
		const missing = ( await api( { action: 'query', titles: source.owner, prop: 'info' } ) ).query.pages;
		assert( missing?.length === 1 && missing[ 0 ].missing && missing[ 0 ].title?.replaceAll( ' ', '_' ) === source.owner,
			'Native conditional diagnostic requires an unused synthetic title' );
		csrf = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
		const edit = async fields => ( await api( { action: 'edit', title: source.owner, token: csrf,
			summary: 'Native synthetic conditional validation probe', ...fields }, true ) ).edit;
		created = await edit( { text: INITIAL, createonly: 1 } );
		assert( created?.result === 'Success' && positive( created.pageid ) && positive( created.newrevid ), 'Native initial edit refused' );
		const prior = await getDocument();
		assert( prior.status === 200 && prior.pageId === created.pageid && prior.displayed === created.newrevid &&
			prior.initial && !prior.updated && typeof prior.validator === 'string' &&
			Number.isFinite( Date.parse( prior.validator ) ), 'Native initial document or exact HTTP validator unavailable' );
		// One genuine stock Action API edit immediately after the ordinary current article response.
		updated = await edit( { text: UPDATED, baserevid: created.newrevid, nocreate: 1 } );
		assert( updated?.result === 'Success' && updated.pageid === created.pageid && positive( updated.newrevid ) && updated.newrevid > created.newrevid,
			'Native next edit refused' );
		const conditional = await getDocument( { 'If-Modified-Since': prior.validator } );
		const independent = await getDocument();
		const old = await pageRecord( created.newrevid );
		const latest = await pageRecord();
		assert( old.pageId === latest.pageId && latest.pageId === created.pageid && latest.revisionId === updated.newrevid &&
			old.parent === 0 && latest.parent === old.revisionId && old.text === INITIAL && latest.text === UPDATED &&
			independent.pageId === latest.pageId && independent.displayed === latest.revisionId && independent.updated && !independent.initial,
		'Native current independent document, slot and revision proof refused' );
		if ( conditional.status === 200 ) {
			assert( conditional.pageId === latest.pageId &&
				( conditional.displayed === old.revisionId ? conditional.initial && !conditional.updated :
					conditional.displayed === latest.revisionId && conditional.updated && !conditional.initial ),
			'Native conditional document content does not agree with its own revision' );
		}
		receipt = { nativeIdentityExact: true, stockOnly: true, pageId: latest.pageId, priorRevision: old.revisionId,
			updatedRevision: latest.revisionId, priorTimestamp: old.timestamp, updatedTimestamp: latest.timestamp,
			touched: latest.touched, previousLastModified: prior.validator, independentRevision: independent.displayed,
			...outcome( { status: conditional.status, prior: old.revisionId, updated: latest.revisionId,
				conditional: conditional.displayed, independent: independent.displayed, validator: prior.validator, touched: latest.touched } ) };
	} finally {
		try {
			// Only the new synthetic probe is restored; never overwrite an unacknowledged or intervening edit.
			if ( updated?.result === 'Success' && updated.pageid === created?.pageid ) {
				const head = await pageRecord();
				assert( head.pageId === updated.pageid && head.revisionId === updated.newrevid && head.text === UPDATED,
					'Native diagnostic cleanup head changed' );
				const restored = ( await api( { action: 'edit', title: source.owner, token: csrf,
					summary: 'Restore native synthetic conditional validation probe', text: INITIAL,
					baserevid: updated.newrevid, nocreate: 1 }, true ) ).edit;
				assert( restored?.result === 'Success' && restored.pageid === head.pageId && restored.newrevid > head.revisionId,
					'Native probe restore refused' );
				const final = await pageRecord();
				assert( final.pageId === head.pageId && final.revisionId === restored.newrevid && final.parent === head.revisionId &&
					final.text === INITIAL, 'Native restored probe readback refused' );
				cleanup = { restoredRevision: final.revisionId, exactMainSlot: true };
			}
		} finally { await client.dispose(); }
	}
	assert( receipt && cleanup, 'Complete native conditional diagnostic receipt required' );
	fs.writeFileSync( path.join( temp, 'layers-hosted-stock-native-validator.json' ),
		JSON.stringify( { commit: env.GITHUB_SHA, ...receipt, cleanup }, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
}

module.exports = { target, outcome };
if ( require.main === module ) {
	run().catch( () => {
		// eslint-disable-next-line no-console
		console.error( 'Independent stock native validator diagnostic incomplete.' );
		process.exitCode = 1;
	} );
}
