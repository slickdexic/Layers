/* eslint-env node */
'use strict';

const MAX_NATIVE_HTML = 4 * 1024 * 1024;
const DIAGNOSTIC_TIMEOUT_MS = 6000;
const numeric = value => Number.isInteger( value ) && value >= 0 ? value : null;

/** Read the core JSON object without evaluating any returned HTML or script. */
function nativeConfig( html ) {
	const start = /\bRLCONF\s*=\s*\{/.exec( html );
	if ( !start ) { return null; }
	const first = start.index + start[ 0 ].length - 1;
	let depth = 0, quoted = false, escaped = false;
	for ( let i = first; i < html.length; i++ ) {
		const character = html[ i ];
		if ( quoted ) {
			if ( escaped ) { escaped = false; }
			else if ( character === '\\' ) { escaped = true; }
			else if ( character === '"' ) { quoted = false; }
		} else if ( character === '"' ) { quoted = true; }
		else if ( character === '{' ) { depth++; }
		else if ( character === '}' && --depth === 0 ) {
			try { return JSON.parse( html.slice( first, i + 1 ) ); } catch { return null; }
		}
	}
	return null;
}

function configSummary( config, fields ) {
	if ( !config ) { return { configAvailable: false }; }
	const entries = Object.keys( config.wgLayersDrawingFields || {} ).flatMap( key => {
		try {
			const entry = JSON.parse( key );
			return Array.isArray( entry ) && entry.length === 3 ? [ entry ] : [];
		} catch { return []; }
	} );
	return { configAvailable: true, displayed: numeric( config.wgRevisionId ), latest: numeric( config.wgCurRevisionId ),
		fields: Object.fromEntries( fields.map( field => {
			const found = entries.filter( entry => entry[ 0 ] === field.drawing && entry[ 1 ] === field.name );
			return [ field.name, field.value === null ? found.length === 0 :
				found.length === 1 && found[ 0 ][ 2 ] === field.value ];
		} ) ) };
}

function responseSummary( response ) {
	if ( !response ) { return { responseAvailable: false }; }
	const headers = response.headers();
	const directives = ( headers[ 'cache-control' ] || '' ).toLowerCase().split( ',' ).map( value => value.trim() );
	const categories = [ 'private', 'public', 'no-cache', 'no-store', 'must-revalidate', 'max-age=0', 's-maxage=0' ]
		.filter( value => directives.includes( value ) );
	return { responseAvailable: true, status: response.status(), cacheCategories: categories,
		positiveMaxAge: directives.some( value => /^(?:s-)?max-age=[1-9][0-9]*$/.test( value ) ),
		etagPresent: Boolean( headers.etag ), lastModifiedPresent: Boolean( headers[ 'last-modified' ] ) };
}

/** Permit independent reads only on the two disposable history owners under investigation. */
function historyAdmission( url, history, expected ) {
	const env = process.env;
	const lanes = { inline: [ 'migrated', 'LAYERS_HISTORY_' ], journey: [ 'shared', 'LAYERS_HISTORY_SHARED_' ] };
	const target = Object.hasOwn( lanes, history.key ) ? lanes[ history.key ] : null;
	if ( !target || env.GITHUB_ACTIONS !== 'true' || env.CI !== 'true' || env.LAYERS_HISTORY_HOSTED !== '1' ||
		!expected.displayed || expected.displayed !== expected.latest || !Number.isInteger( history.pageId ) || history.pageId < 1 ) {
		throw new Error( 'Native history freshness source refused' );
	}
	const [ lane, prefix ] = target;
	const base = new URL( history.base );
	const digest = env[ prefix + 'IDENTITY' ];
	if ( history.base !== env[ prefix + 'SERVER' ] || history.base !== base.origin + base.pathname ||
		base.origin !== 'http://localhost:8080' || !new RegExp( '^/layers_m4_history_' + lane + '_[0-9]+_[0-9]+_[a-f0-9]{12}$' ).test( base.pathname ) ||
		!/^[a-f0-9]{64}$/.test( digest || '' ) || !/^[a-z0-9]+$/.test( env.LAYERS_HISTORY_BATCH || '' ) ||
		history.owner !== 'Layers_browser_acceptance_' + env.LAYERS_HISTORY_BATCH + '_' + history.key ||
		url.origin !== base.origin || url.pathname !== base.pathname + '/index.php' || url.username || url.password || url.hash ||
		[ ...url.searchParams.keys() ].length !== 1 || url.searchParams.get( 'title' )?.replaceAll( ' ', '_' ) !== history.owner ) {
		throw new Error( 'Native history freshness owner refused' );
	}
	return digest;
}

/** Only after a failure, distinguish our first browser document from an independent native read. */
async function diagnoseFreshness( page, navigation, { revisionId, latestRevisionId = revisionId, fields = [], history = null } ) {
	const expected = { displayed: numeric( revisionId ), latest: numeric( latestRevisionId ) };
	const diagnostic = history ? 'history-freshness' : 'provider-freshness';
	try {
		const url = new URL( page.url() );
		if ( process.env.LAYERS_E2E_DISPOSABLE !== '1' || url.origin !== 'http://localhost:8080' ||
			( !history && !/^\/layers_m44_[a-z0-9_]+\/index\.php$/.test( url.pathname ) ) || !url.searchParams.get( 'title' ) ) {
			throw new Error( 'Native freshness source refused' );
		}
		const historyIdentity = history ? historyAdmission( url, history, expected ) : null;
		const browser = await page.evaluate( () => ( {
			wgArticleId: window.mw?.config?.get( 'wgArticleId' ),
			wgRevisionId: window.mw?.config?.get( 'wgRevisionId' ),
			wgCurRevisionId: window.mw?.config?.get( 'wgCurRevisionId' ),
			wgLayersDrawingFields: window.mw?.config?.get( 'wgLayersDrawingFields' )
		} ) );
		const requestHeaders = navigation?.request().headers() || {};
		const fresh = await page.request.get( url.href, { maxRedirects: 0, timeout: DIAGNOSTIC_TIMEOUT_MS,
			headers: { 'Cache-Control': 'no-cache' } } );
		if ( historyIdentity && fresh.headers()[ 'x-layers-e2e-history-identity' ] !== historyIdentity ) {
			throw new Error( 'Native history freshness document refused' );
		}
		const independent = responseSummary( fresh );
		let server = null;
		if ( fresh.ok() && fresh.url() === url.href ) {
			try {
				const body = await fresh.body();
				if ( body.length <= MAX_NATIVE_HTML ) { server = nativeConfig( body.toString( 'utf8' ) ); }
			} catch { /* Keep the native response status and cache categories. */ }
		}
		let latest = null;
		let nativePageId = null;
		let nativeIdentityExact = false;
		try {
			const query = await page.request.get( new URL( './api.php', url ).href, { maxRedirects: 0,
				timeout: DIAGNOSTIC_TIMEOUT_MS, params: { action: 'query', titles: url.searchParams.get( 'title' ), prop: 'revisions', rvprop: 'ids',
					format: 'json', formatversion: 2 } } );
			if ( query.ok() && ( !historyIdentity || ( query.headers()[ 'x-layers-e2e-history-identity' ] === historyIdentity &&
				/^application\/json(?:\s*;|$)/i.test( query.headers()[ 'content-type' ] || '' ) ) ) ) {
				const pages = ( await query.json() ).query?.pages;
				const record = pages?.[ 0 ];
				if ( !historyIdentity || ( pages?.length === 1 && record.pageid === history.pageId &&
					record.title?.replaceAll( ' ', '_' ) === history.owner ) ) {
					latest = numeric( record?.revisions?.[ 0 ]?.revid );
					nativePageId = numeric( record?.pageid );
					nativeIdentityExact = true;
				}
			}
		} catch { /* Keep the independent native document identity. */ }
		// Report only fixed cache categories, numeric identities and expected synthetic field matches.
		// eslint-disable-next-line no-console
		console.log( JSON.stringify( { diagnostic, expected, browser: configSummary( browser, fields ),
			firstResponse: { ...responseSummary( navigation ), conditionalRequest: Boolean( requestHeaders[ 'if-none-match' ] ||
				requestHeaders[ 'if-modified-since' ] ), serviceWorker: navigation?.fromServiceWorker() === true },
			independentResponse: independent, independentConfig: configSummary( server, fields ), apiLatestRevision: latest,
			...( history ? { nativeIdentityExact, expectedPageId: history.pageId, browserPageId: numeric( browser.wgArticleId ),
				independentPageId: numeric( server?.wgArticleId ), apiPageId: nativePageId } : {} ) } ) );
	} catch {
		// Keep the primary browser assertion even if best-effort diagnostics are unavailable.
		// eslint-disable-next-line no-console
		console.log( JSON.stringify( { diagnostic, expected, unavailable: true } ) );
	}
}

module.exports = { diagnoseFreshness, nativeConfig, configSummary, responseSummary };
