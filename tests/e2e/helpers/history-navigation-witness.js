/* eslint-env node */
'use strict';

const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );

const lanes = {
	inline: [ 'migrated', 'LAYERS_HISTORY_', 'LAYERS_HISTORY_BATCH' ],
	journey: [ 'shared', 'LAYERS_HISTORY_SHARED_', 'LAYERS_HISTORY_BATCH' ],
	fileadopt: [ 'shared', 'LAYERS_HISTORY_SHARED_', 'LAYERS_HISTORY_BATCH' ],
	copy: [ 'copy', 'LAYERS_COPY_', 'LAYERS_COPY_BATCH' ]
};

/** The four exact hosted synthetic current-document owners under investigation. */
function historyTarget( history ) {
	const env = process.env;
	const selected = Object.hasOwn( lanes, history.key ) ? lanes[ history.key ] : null;
	if ( !selected || env.GITHUB_ACTIONS !== 'true' || env.CI !== 'true' || env.LAYERS_E2E_DISPOSABLE !== '1' ||
		env.LAYERS_HISTORY_HOSTED !== '1' || !Number.isInteger( history.pageId ) || history.pageId < 1 ) {
		throw new Error( 'Native history witness source refused' );
	}
	const [ lane, prefix, batchKey ] = selected;
	const base = new URL( history.base );
	const digest = env[ prefix + 'IDENTITY' ];
	const batch = env[ batchKey ];
	if ( history.base !== env[ prefix + 'SERVER' ] || history.base !== base.origin + base.pathname || base.origin !== 'http://localhost:8080' ||
		!new RegExp( '^/layers_m4_history_' + lane + '_[0-9]+_[0-9]+_[a-f0-9]{12}$' ).test( base.pathname ) ||
		!/^[a-f0-9]{64}$/.test( digest || '' ) || !/^[a-z0-9]+$/.test( batch || '' ) ||
		history.owner !== 'Layers_browser_acceptance_' + batch + '_' + history.key ) {
		throw new Error( 'Native history witness owner refused' );
	}
	return { base, digest, owner: history.owner, pageId: history.pageId };
}

function matchesHistoryArticle( url, target ) {
	try {
		const article = new URL( url );
		return article.origin === target.base.origin && article.pathname === target.base.pathname + '/index.php' &&
			!article.username && !article.password && !article.hash && [ ...article.searchParams.keys() ].length === 1 &&
			article.searchParams.get( 'title' )?.replaceAll( ' ', '_' ) === target.owner;
	} catch { return false; }
}

const flag = value => typeof value === 'boolean' ? value : null;
const number = value => Number.isFinite( value ) && value >= 0 ? value : null;

/** Passive observation of the genuine top-frame Chromium article navigation. No cache overrides or body reads. */
async function observeHistoryNavigation( page, history ) {
	const unavailable = { navigation: null, network: { available: false } };
	let session, target, listener;
	const records = new Map();
	let navigation = null;
	let newest = null;
	let finished = null;
	try {
		target = historyTarget( history );
		session = await page.context().newCDPSession( page );
		const frameId = ( await session.send( 'Page.getFrameTree' ) ).frameTree.frame.id;
		listener = response => {
			try {
				if ( response.request().isNavigationRequest() && response.request().frame() === page.mainFrame() &&
					matchesHistoryArticle( response.url(), target ) ) {
					navigation = response;
				}
			} catch { /* Some navigation requests have no attached browser frame. */ }
		};
		page.on( 'response', listener );
		session.on( 'Network.requestWillBeSent', event => {
			if ( event.type === 'Document' && event.frameId === frameId && matchesHistoryArticle( event.request.url, target ) &&
				/^[A-Za-z0-9.-]{1,80}$/.test( event.requestId ) ) {
				const record = { requestId: event.requestId, redirectStatus: number( event.redirectResponse?.status ),
					servedFromCache: false, response: null, extraStatuses: [], finished: false };
				records.set( event.requestId, record );
				newest = record;
			}
		} );
		session.on( 'Network.requestServedFromCache', event => {
			const record = records.get( event.requestId );
			if ( record ) { record.servedFromCache = true; }
		} );
		session.on( 'Network.responseReceived', event => {
			const record = records.get( event.requestId );
			if ( record && event.type === 'Document' && matchesHistoryArticle( event.response.url, target ) ) {
				const response = event.response;
				record.response = { status: number( response.status ), fromDiskCache: flag( response.fromDiskCache ),
					fromPrefetchCache: flag( response.fromPrefetchCache ), fromServiceWorker: flag( response.fromServiceWorker ),
					connectionReused: flag( response.connectionReused ), connectionId: number( response.connectionId ),
					hasExtraInfo: flag( event.hasExtraInfo ) };
			}
		} );
		session.on( 'Network.responseReceivedExtraInfo', event => {
			const record = records.get( event.requestId );
			if ( record && Number.isInteger( event.statusCode ) && event.statusCode >= 100 && event.statusCode <= 599 && record.extraStatuses.length < 12 ) {
				record.extraStatuses.push( event.statusCode );
			}
		} );
		session.on( 'Network.loadingFinished', event => {
			const record = records.get( event.requestId );
			if ( record ) { record.finished = true; record.encodedDataLength = number( event.encodedDataLength ); }
		} );
		await session.send( 'Network.enable' );
	} catch {
		if ( listener ) { page.off( 'response', listener ); }
		if ( session ) { await session.detach().catch( () => {} ); }
		return { finish: async () => unavailable };
	}
	return { finish: async () => {
		if ( finished ) { return finished; }
		page.off( 'response', listener );
		await session.detach().catch( () => {} );
		if ( !newest || !newest.response ) {
			finished = { navigation, network: { available: false } };
			return finished;
		}
		// Redirects can reuse the request ID. Only a single non-redirect wire status is conclusive.
		const candidates = [ ...new Set( newest.extraStatuses.filter( status => status !== newest.redirectStatus ) ) ];
		const networkStatus = candidates.length === 1 && newest.response.hasExtraInfo ? candidates[ 0 ] : null;
		finished = { navigation, network: { available: true, ...newest, networkStatus } };
		return finished;
	} };
}

/** Read the actual private native fixture only after the ordinary navigation assertion failed. */
function upstreamHistoryCacheState( history ) {
	try {
		const target = historyTarget( history );
		if ( process.platform !== 'linux' ) { throw new Error( 'Hosted Linux native cache witness only' ); }
		const core = fs.realpathSync( path.join( os.homedir(), 'mediawiki' ) );
		const workspace = fs.realpathSync( process.env.GITHUB_WORKSPACE );
		const commit = process.env.GITHUB_SHA;
		const root = '/tmp' + target.base.pathname;
		const conf = root + '/LocalSettings.php';
		const relative = 'tests/e2e/fixtures/HostedHistoryCacheState.php';
		const file = path.join( core, 'extensions/Layers', relative );
		if ( !/^[a-f0-9]{40}$/.test( commit || '' ) || !/^\/[A-Za-z0-9_./-]+$/.test( file ) ||
			fs.realpathSync( root ) !== root || fs.realpathSync( conf ) !== conf ||
			execFileSync( 'git', [ '-C', workspace, 'rev-parse', 'HEAD' ], { encoding: 'utf8', timeout: 3000 } ).trim() !== commit ||
			!fs.readFileSync( file ).equals( execFileSync( 'git', [ '-C', workspace, 'show', commit + ':' + relative ], { timeout: 3000 } ) ) ) {
			throw new Error( 'Hosted history cache witness source refused' );
		}
		const output = execFileSync( 'php', [ core + '/maintenance/run.php', 'eval', '--conf', conf ], {
			cwd: core, env: { ...process.env, MW_INSTALL_PATH: core, MW_CONFIG_FILE: conf,
				LAYERS_E2E_HISTORY_CACHE_STATE: JSON.stringify( { site: target.base.pathname.slice( 1 ), owner: target.owner,
					pageId: target.pageId, digest: target.digest } ) }, encoding: 'utf8', timeout: 6000,
			input: 'require ' + JSON.stringify( file ) + '; \\MediaWiki\\Extension\\Layers\\Tests\\E2E\\HostedHistoryCacheState::printWitness();\n'
		} );
		const marker = 'LAYERS_E2E_HISTORY_CACHE_STATE=';
		const lines = output.split( /\r?\n/ ).filter( line => line.startsWith( marker ) );
		if ( lines.length !== 1 ) { throw new Error( 'Exact native history cache witness refused' ); }
		return JSON.parse( lines[ 0 ].slice( marker.length ) );
	} catch { return { available: false }; }
}

module.exports = { historyTarget, matchesHistoryArticle, observeHistoryNavigation, upstreamHistoryCacheState };
