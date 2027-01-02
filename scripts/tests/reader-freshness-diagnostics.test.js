/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { nativeConfig, configSummary, responseSummary, diagnoseFreshness } = require( '../../tests/e2e/helpers/reader-freshness-diagnostics' );

const fieldValue = 'right } \\"';
const fieldKey = JSON.stringify( [ 'surfaceA', 'reading', fieldValue ] );
const fields = [ { drawing: 'surfaceA', name: 'reading', value: fieldValue } ];
const native = { wgRevisionId: 9, wgCurRevisionId: 9, wgLayersDrawingFields: { [ fieldKey ]: true } };
const html = '<html><script>\nRLCONF = ' + JSON.stringify( native ) + ';\nRLSTATE = {"ext.layers":"ready"};\n</script></html>';

test( 'reads the native configuration without interpreting scripts or quoted braces', () => {
	assert.deepEqual( nativeConfig( html ), native );
	assert.deepEqual( nativeConfig( 'RLCONF=' + JSON.stringify( native ) + ';RLSTATE={};' ), native );
} );

test( 'rejects incomplete or malformed native configuration', () => {
	assert.equal( nativeConfig( 'RLCONF={unclosed' ), null );
	assert.equal( nativeConfig( 'RLCONF={"key":undefined};' ), null );
	assert.equal( nativeConfig( '<script>someOtherVariable={};</script>' ), null );
} );

test( 'reports numeric identities and exact expected field matches without exposing content', () => {
	assert.deepEqual( configSummary( native, fields ), {
		configAvailable: true, displayed: 9, latest: 9, fields: { reading: true }
	} );
	assert.deepEqual( configSummary( native, [ { ...fields[ 0 ], value: null } ] ).fields, { reading: false } );
	assert.deepEqual( configSummary( native, [ { ...fields[ 0 ], name: 'absent', value: null } ] ).fields, { absent: true } );
} );

test( 'only includes fixed HTTP cache categories and validator presence', () => {
	const summary = responseSummary( {
		status: () => 304,
		headers: () => ( { 'cache-control': 'private, max-age=0, secret-unknown=redacted', etag: 'private validator' } )
	} );
	assert.deepEqual( summary, { responseAvailable: true, status: 304, cacheCategories: [ 'private', 'max-age=0' ],
		positiveMaxAge: false, etagPresent: true, lastModifiedPresent: false } );
} );

test( 'compares a failed first browser read with only two bounded independent native GETs', async t => {
	const url = 'http://localhost:8080/layers_m44_native_synthetic/index.php?title=Probe';
	const calls = [];
	const initial = { status: () => 200,
		headers: () => ( { 'cache-control': 'private, max-age=0', 'last-modified': 'private time' } ),
		request: () => ( { headers: () => ( { 'if-modified-since': 'private time' } ) } ), fromServiceWorker: () => false };
	const page = { url: () => url, evaluate: async () => ( { ...native, wgRevisionId: 8, wgCurRevisionId: 8 } ), request: {
		get: async ( target, options ) => {
			calls.push( { target, options } );
			return target === url ? { ok: () => true, url: () => url, status: () => 200,
				headers: () => ( { 'cache-control': 'private, no-cache' } ), body: async () => Buffer.from( html ) } :
				{ ok: () => true, json: async () => ( { query: { pages: [ { revisions: [ { revid: 9 } ] } ] } } ) };
		}
	} };
	const previous = process.env.LAYERS_E2E_DISPOSABLE;
	process.env.LAYERS_E2E_DISPOSABLE = '1';
	t.after( () => {
		if ( previous === undefined ) { delete process.env.LAYERS_E2E_DISPOSABLE; }
		else { process.env.LAYERS_E2E_DISPOSABLE = previous; }
	} );
	const logs = [];
	t.mock.method( console, 'log', value => logs.push( value ) );
	await diagnoseFreshness( page, initial, { revisionId: 9, fields } );
	assert.equal( calls.length, 2 );
	assert( calls.every( call => call.options.timeout === 6000 && call.options.maxRedirects === 0 ) );
	assert.equal( calls[ 0 ].target, url );
	assert.deepEqual( calls[ 0 ].options.headers, { 'Cache-Control': 'no-cache' } );
	assert.equal( calls[ 1 ].target, new URL( './api.php', url ).href );
	assert.equal( calls[ 1 ].options.params.action, 'query' );
	assert.equal( logs.length, 1 );
	const proof = JSON.parse( logs[ 0 ] );
	assert.equal( proof.browser.displayed, 8 );
	assert.equal( proof.independentConfig.displayed, 9 );
	assert.equal( proof.apiLatestRevision, 9 );
	assert.equal( proof.firstResponse.conditionalRequest, true );
	for ( const value of [ 'private time', fieldKey, url, 'Probe' ] ) {
		assert( !logs[ 0 ].includes( value ) );
	}

	page.url = () => 'http://localhost:8080/other-wiki/index.php?title=Probe';
	await diagnoseFreshness( page, initial, { revisionId: 9, fields } );
	assert.equal( calls.length, 2 );
	assert.deepEqual( JSON.parse( logs[ 1 ] ), { diagnostic: 'provider-freshness', expected: { displayed: 9, latest: 9 },
		unavailable: true } );
} );

for ( const [ key, lane, prefix ] of [ [ 'inline', 'migrated', 'LAYERS_HISTORY_' ], [ 'journey', 'shared', 'LAYERS_HISTORY_SHARED_' ] ] ) {
	test( 'history freshness independently identifies only the exact ' + key + ' fixture and native revision', async t => {
		const batch = 'abcdef123456';
		const base = 'http://localhost:8080/layers_m4_history_' + lane + '_123456_1_abcdef123456';
		const owner = 'Layers_browser_acceptance_' + batch + '_' + key;
		const url = base + '/index.php?title=' + owner + ( key === 'journey' ? '&layerspostsave=' + 'f'.repeat( 32 ) : '' );
		const history = { key, base, owner, pageId: 12 };
		const digest = 'a'.repeat( 64 );
		const env = { GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_HISTORY_HOSTED: '1',
			LAYERS_HISTORY_BATCH: batch, [ prefix + 'SERVER' ]: base, [ prefix + 'IDENTITY' ]: digest };
		const previous = Object.fromEntries( Object.keys( env ).map( name => [ name, process.env[ name ] ] ) );
		Object.assign( process.env, env );
		t.after( () => {
			for ( const [ name, value ] of Object.entries( previous ) ) {
				if ( value === undefined ) { delete process.env[ name ]; } else { process.env[ name ] = value; }
			}
		} );
		const calls = [];
		const logs = [];
		t.mock.method( console, 'log', value => logs.push( value ) );
		let documentIdentity = digest;
		let queryPageId = 12;
		const page = { url: () => url, evaluate: async () => ( { wgArticleId: 12, wgRevisionId: 48, wgCurRevisionId: 48 } ), request: {
			get: async ( target, options ) => {
				calls.push( { target, options } );
				if ( target === url ) {
					return { ok: () => true, status: () => 200, url: () => url,
						headers: () => ( { 'x-layers-e2e-history-identity': documentIdentity } ),
						body: async () => Buffer.from( 'RLCONF={"wgArticleId":12,"wgRevisionId":49,"wgCurRevisionId":49};' ) };
				}
				return { ok: () => true, headers: () => ( { 'x-layers-e2e-history-identity': digest, 'content-type': 'application/json' } ),
					json: async () => ( { query: { pages: [ { title: owner.replaceAll( '_', ' ' ), pageid: queryPageId,
						revisions: [ { revid: 49 } ] } ] } } ) };
			}
		} };
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 2 );
		assert( calls.every( call => call.options.timeout === 6000 && call.options.maxRedirects === 0 ) );
		const proof = JSON.parse( logs.at( -1 ) );
		assert.equal( proof.diagnostic, 'history-freshness' );
		assert.equal( proof.browser.displayed, 48 );
		assert.equal( proof.independentConfig.displayed, 49 );
		assert.equal( proof.apiLatestRevision, 49 );
		assert.equal( proof.nativeIdentityExact, true );
		assert.deepEqual( [ proof.expectedPageId, proof.browserPageId, proof.independentPageId, proof.apiPageId ], [ 12, 12, 12, 12 ] );
		for ( const sensitive of [ digest, base, owner ] ) { assert( !logs.at( -1 ).includes( sensitive ) ); }

		await diagnoseFreshness( page, null, { revisionId: 49, history: { ...history, owner: owner + '_other' } } );
		assert.equal( calls.length, 2 );
		assert.equal( JSON.parse( logs.at( -1 ) ).unavailable, true );

		documentIdentity = 'b'.repeat( 64 );
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 3 );
		assert.equal( JSON.parse( logs.at( -1 ) ).unavailable, true );

		documentIdentity = digest;
		queryPageId = 99;
		await diagnoseFreshness( page, null, { revisionId: 49, history } );
		assert.equal( calls.length, 5 );
		assert.equal( JSON.parse( logs.at( -1 ) ).nativeIdentityExact, false );
		assert.equal( JSON.parse( logs.at( -1 ) ).apiLatestRevision, null );
	} );
}

const { EventEmitter } = require( 'node:events' );
const { observeHistoryNavigation, historyTarget, matchesHistoryArticle, confirmedReturnMarker, assertConfirmedReturn, assertConfirmedSaveClose } =
	require( '../../tests/e2e/helpers/history-navigation-witness' );

test( 'confirmed success admits one exact current article marker and no historical or foreign address', () => {
	const base = 'http://localhost:8080/layers_m4_history_copy_123456_1_abcdef123456';
	const owner = 'Layers_browser_acceptance_abcdef123456_copy', marker = 'a1'.repeat( 16 );
	const current = base + '/index.php?title=' + owner;
	const marked = current + '&layerspostsave=' + marker;
	assert.equal( confirmedReturnMarker( marked, current ), marker );
	const pretty = base + '/index.php/' + owner;
	assert.equal( confirmedReturnMarker( pretty + '?layerspostsave=' + marker, pretty ), marker );
	for ( const invalid of [ current, marked + '&oldid=3', marked + '&action=edit', marked + '&title=' + owner,
		marked + '&layerspostsave=' + marker, marked.replace( marker, marker.toUpperCase() ),
		marked.replace( marker, 'abc' ), marked.replace( owner, 'Wrong_owner' ),
		marked.replace( 'localhost:8080', 'localhost:8081' ) ] ) {
		assert.equal( confirmedReturnMarker( invalid, current ), null );
	}
	const target = { base: new URL( base ), owner, successReturn: true };
	assert.equal( matchesHistoryArticle( marked, target ), true );
	assert.equal( matchesHistoryArticle( current, target ), true );
	assert.equal( matchesHistoryArticle( marked, { ...target, successReturn: false } ), false );
	assert.equal( matchesHistoryArticle( marked + '&oldid=4', target ), false );
} );

test( 'confirmed native browser revision and redirect prove each distinct successful marker', async () => {
	const base = 'http://localhost:8080/wiki', owner = 'Synthetic_owner';
	const currentUrl = base + '/index.php?title=' + owner;
	let actual = currentUrl + '&layerspostsave=' + 'a'.repeat( 32 );
	let revision = 8, location = actual, canonical = [ currentUrl.replace( 'http://localhost:8080', 'https://canonical.invalid' ) ];
	const page = { waitForFunction: async () => {}, url: () => actual, evaluate: async () => ( {
		currentUrl, owner, pageId: 7, revisionId: revision, currentRevisionId: revision, canonical
	} ) };
	const response = { request: () => ( { method: () => 'POST' } ), status: () => 302,
		headers: () => ( { location } ), url: () => base + '/index.php?title=Special:CopyLayersDrawing' };
	const info = { base, owner, pageId: 7, revisionId: 8, redirect: response };
	assert.deepEqual( await assertConfirmedReturn( page, info ), { pageId: 7, revisionId: 8,
		nativeCurrentExact: true, markerUnique: true, formRedirect: 302 } );
	await assert.rejects( assertConfirmedReturn( page, info ), /marker was reused/ );
	actual = currentUrl + '&layerspostsave=' + 'b'.repeat( 32 );
	await assert.rejects( assertConfirmedReturn( page, info ), /redirect and returned marker differ/ );
	location = actual;
	revision = 9;
	await assert.rejects( assertConfirmedReturn( page, info ) );
	canonical = [ actual ];
	await assert.rejects( assertConfirmedReturn( page, { ...info, revisionId: 9 } ), /canonical link/ );
	canonical = [];
	await assertConfirmedReturn( page, { ...info, revisionId: 9 } );
} );

test( 'confirmed Save then Close uses the prepared exact marked current article as one direct native GET', async () => {
	const base = 'http://localhost:8080/wiki', owner = 'Synthetic_owner';
	const currentUrl = base + '/index.php?title=' + owner;
	let actual = currentUrl + '&layerspostsave=' + 'c'.repeat( 32 );
	let status = 200, method = 'GET', redirect = null, navigationRequest = true, revision = 8;
	const main = {}, sibling = {};
	let frame = main;
	const page = { waitForFunction: async () => {}, url: () => actual, mainFrame: () => main, evaluate: async () => ( {
		currentUrl, owner, pageId: 7, revisionId: revision, currentRevisionId: revision, canonical: [ currentUrl ]
	} ) };
	const navigation = { status: () => status, url: () => actual, request: () => ( {
		method: () => method, redirectedFrom: () => redirect, isNavigationRequest: () => navigationRequest, frame: () => frame
	} ) };
	const witness = prepared => assertConfirmedSaveClose( page, { base, owner, pageId: 7, revisionId: 8, prepared, navigation } );
	await assert.rejects( witness( currentUrl ), /prepared direct native current article request/ );
	status = 304;
	await assert.rejects( witness( actual ) );
	status = 200; method = 'POST';
	await assert.rejects( witness( actual ) );
	method = 'GET'; redirect = {};
	await assert.rejects( witness( actual ) );
	redirect = null; navigationRequest = false;
	await assert.rejects( witness( actual ) );
	navigationRequest = true; frame = sibling;
	await assert.rejects( witness( actual ) );
	frame = main; revision = 7;
	await assert.rejects( witness( actual ) );
	revision = 8;
	actual = currentUrl + '&layerspostsave=' + 'c'.repeat( 32 ) + '&oldid=7';
	await assert.rejects( witness( actual ), /confirmed-success current article marker/ );
	actual = currentUrl + '&layerspostsave=' + 'c'.repeat( 32 );
	assert.deepEqual( await witness( actual ), { pageId: 7, revisionId: 8, nativeCurrentExact: true, markerUnique: true,
		directNativeGet: 200, preparedTargetExact: true } );
	await assert.rejects( witness( actual ), /marker was reused/ );
} );

test( 'passively records only the exact top-frame document and distinguishes revalidation', async t => {
	const batch = 'abcdef123456';
	const base = 'http://localhost:8080/layers_m4_history_copy_123456_1_abcdef123456';
	const owner = 'Layers_browser_acceptance_' + batch + '_copy';
	const history = { base, owner, pageId: 17, key: 'copy' };
	const env = { GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_HISTORY_HOSTED: '1',
		LAYERS_COPY_BATCH: batch, LAYERS_COPY_SERVER: base, LAYERS_COPY_IDENTITY: 'a'.repeat( 64 ) };
	const previous = Object.fromEntries( Object.keys( env ).map( name => [ name, process.env[ name ] ] ) );
	Object.assign( process.env, env );
	t.after( () => {
		for ( const [ name, value ] of Object.entries( previous ) ) {
			if ( value === undefined ) { delete process.env[ name ]; } else { process.env[ name ] = value; }
		}
	} );
	const current = base + '/index.php?title=' + owner;
	const commands = [];
	const main = {};
	let sessions = 0;
	const page = new EventEmitter();
	page.mainFrame = () => main;
	page.context = () => ( {
		newCDPSession: async () => {
			sessions++;
			const connection = new EventEmitter();
			connection.send = async command => {
				commands.push( command );
				if ( command === 'Page.getFrameTree' ) { return { frameTree: { frame: { id: 'main' } } }; }
			};
			connection.detach = async () => {};
			page.session = connection;
			return connection;
		}
	} );
	assert.throws( () => historyTarget( { ...history, owner: owner + '_wrong' } ), /owner refused/ );
	const refused = await observeHistoryNavigation( page, { ...history, owner: owner + '_wrong' } );
	assert.deepEqual( await refused.finish(), { navigation: null, network: { available: false } } );
	assert.equal( sessions, 0 );

	for ( const revalidated of [ true, false ] ) {
		const url = current + ( revalidated ? '' : '&layerspostsave=' + 'c'.repeat( 32 ) );
		const watcher = await observeHistoryNavigation( page, history );
		const session = page.session;
		const frame = { frameId: 'main', type: 'Document', request: { url } };
		session.emit( 'Network.requestWillBeSent', { ...frame, frameId: 'child', requestId: 'wrong' } );
		session.emit( 'Network.requestWillBeSent', { ...frame, request: { url: url + '_other' }, requestId: 'wrong' } );
		session.emit( 'Network.requestWillBeSent', { ...frame, requestId: '1978.1', redirectResponse: { status: 302 } } );
		session.emit( 'Network.responseReceivedExtraInfo', { requestId: '1978.1', statusCode: 302 } );
		if ( revalidated ) { session.emit( 'Network.requestServedFromCache', { requestId: '1978.1' } ); }
		session.emit( 'Network.responseReceived', {
			requestId: '1978.1', type: 'Document', hasExtraInfo: true,
			response: { url, status: 200, fromDiskCache: revalidated, fromPrefetchCache: false, fromServiceWorker: false,
				connectionId: 7, connectionReused: true, headers: { 'set-cookie': 'private cookie' } }
		} );
		session.emit( 'Network.responseReceivedExtraInfo', { requestId: '1978.1', statusCode: revalidated ? 304 : 200 } );
		session.emit( 'Network.loadingFinished', { requestId: '1978.1', encodedDataLength: 492 } );
		const navigation = { url: () => url, request: () => ( { isNavigationRequest: () => true, frame: () => main } ) };
		page.emit( 'response', navigation );
		page.emit( 'response', { ...navigation, url: () => url + '_other' } );
		const proof = await watcher.finish();
		assert.equal( proof.navigation, navigation );
		assert.deepEqual( proof.network, { available: true, requestId: '1978.1', redirectStatus: 302,
			servedFromCache: revalidated, response: { status: 200, fromDiskCache: revalidated, fromPrefetchCache: false,
				fromServiceWorker: false, connectionReused: true, connectionId: 7, hasExtraInfo: true },
			extraStatuses: [ 302, revalidated ? 304 : 200 ], finished: true, encodedDataLength: 492,
			networkStatus: revalidated ? 304 : 200 } );
		assert.equal( await watcher.finish(), proof );
		assert.equal( page.listenerCount( 'response' ), 0 );
		assert( !JSON.stringify( proof.network ).includes( url ) );
		assert( !JSON.stringify( proof.network ).includes( 'private cookie' ) );
	}
	assert.deepEqual( commands, [ 'Page.getFrameTree', 'Network.enable', 'Page.getFrameTree', 'Network.enable' ] );
} );
