/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { hostedMode, siteName } = require( './hosted-provider-site' );

const restRoutes = new Set( [ 'image/creation', 'pdf/creation', 'image', 'pdf', 'legacy-source' ] );
const actions = new Set( [ 'layersread', 'layerspdfcreationread', 'layerspublish' ] );
const quotaActions = new Set( [ 'layerspdfcreationread', 'layerspublish' ] );
const savedRoutes = new Set( [ 'image', 'pdf', 'legacy-source' ] );
const maxRequests = 256;

/** Match only native browser requests to this exact synthetic site's allowlisted routes. */
function classify( request, base ) {
	const url = new URL( request.url() ), site = new URL( base );
	if ( url.origin !== site.origin || url.username || url.password || url.hash ) { return null; }
	const method = request.method();
	const prefix = site.pathname + '/rest.php/layers/v0/';
	const rest = url.pathname.startsWith( prefix ) && url.pathname.slice( prefix.length );
	if ( [ 'GET', 'HEAD' ].includes( method ) && restRoutes.has( rest ) ) {
		return { route: rest, method, key: url.href, api: false };
	}
	if ( url.pathname !== site.pathname + '/api.php' || ![ 'GET', 'POST' ].includes( method ) ) { return null; }
	const body = new URLSearchParams( method === 'POST' ? request.postData() || '' : '' );
	const action = [ ...url.searchParams.getAll( 'action' ), ...body.getAll( 'action' ) ];
	if ( action.length === 0 || !action.every( value => value === action[ 0 ] ) || !actions.has( action[ 0 ] ) ) { return null; }
	return { route: action[ 0 ], method, key: null, api: quotaActions.has( action[ 0 ] ) };
}

function documentKind( page, base, owner ) {
	const url = new URL( page.url() );
	if ( url.origin + url.pathname !== base + '/index.php' || !url.searchParams.has( 'title' ) ) { return 'other'; }
	const title = url.searchParams.get( 'title' ).replaceAll( '_', ' ' );
	return title === owner ? 'article' : title === 'Special:EditLayersPage' ? 'editor' : 'other';
}

/** Passive, bounded fixture evidence. No request, source token or response text enters the receipt. */
function providerRateTraffic( page, base, identity, lane, owner, scope = 'field' ) {
	const env = process.env;
	assert( scope === 'field' || ( scope === 'restored' && lane === 'both' && base === env.LAYERS_PROVIDER_BOTH_SERVER &&
		env.LAYERS_PROVIDER_BOTH_CARGO === '1' && env.LAYERS_PROVIDER_BOTH_FORMS === '1' &&
		/^\d+$/.test( env.GITHUB_RUN_ID || '' ) && /^\d+$/.test( env.GITHUB_RUN_ATTEMPT || '' ) &&
		new RegExp( '^layers_m44_both_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_[a-f0-9]{12}$' )
			.test( identity.name ) && identity.core === 'MediaWiki ' + env.LAYERS_E2E_CORE &&
		identity.parser === env.LAYERS_E2E_PARSER ) );
	const digest = scope === 'restored' ? env.LAYERS_PROVIDER_BOTH_IDENTITY : env.LAYERS_FIELD_TEST_IDENTITY;
	assert( hostedMode() && lane !== 'rate' && siteName( base, lane ) === identity.name &&
		identity.digest === digest && /^[a-f0-9]{64}$/.test( identity.digest ) &&
		/^LayersM44[a-f0-9]{12} SOP$/.test( owner ) );
	const records = [], requests = new WeakMap(), targets = new Map(), pending = new Set(), pendingSaved = new Set();
	let dropped = 0;
	const onRequest = request => {
		try {
			const match = classify( request, base );
			if ( !match ) { return; }
			if ( records.length >= maxRequests ) { dropped++; return; }
			// Distinct opaque URLs receive case-local numbers, never hashes or URL text.
			if ( match.key && !targets.has( match.key ) ) { targets.set( match.key, targets.size + 1 ); }
			const record = { route: match.route, method: match.method, document: documentKind( page, base, owner ),
				target: match.key ? targets.get( match.key ) : null, status: null, failed: false, apiOutcome: null };
			requests.set( request, { record, api: match.api } ); records.push( record );
			if ( savedRoutes.has( record.route ) ) { pendingSaved.add( request ); }
		} catch { /* Unsupported browser requests cannot change the selected test. */ }
	};
	const onResponse = response => {
		const selected = requests.get( response.request() );
		if ( !selected ) { return; }
		const { record, api } = selected;
		record.status = response.status();
		if ( !api ) { return; }
		record.apiOutcome = 'unavailable';
		// Begin body capture while the response is live, without initiating any network traffic.
		const capture = response.json().then( result => {
			if ( result?.error ) { record.apiOutcome = result.error.code === 'ratelimited' ? 'ratelimited' : 'other-error'; }
			else if ( result && Object.hasOwn( result, record.route ) ) { record.apiOutcome = 'module-result'; }
		} ).catch( () => {} ).finally( () => pending.delete( capture ) );
		pending.add( capture );
	};
	const onFinished = request => pendingSaved.delete( request );
	const onFailure = request => {
		const item = requests.get( request );
		if ( item ) { item.record.failed = true; }
		onFinished( request );
	};
	page.on( 'request', onRequest ); page.on( 'response', onResponse );
	page.on( 'requestfinished', onFinished ); page.on( 'requestfailed', onFailure );
	const savedDeliveryState = () => {
		const saved = records.filter( record => savedRoutes.has( record.route ) );
		return { issued: saved.length, pending: pendingSaved.size, refused: saved.filter( record => record.status === 429 ).length, dropped };
	};
	const savedDeliveryResults = () => records.filter( record => savedRoutes.has( record.route ) )
		.map( ( { route, method, status, failed } ) => ( { route, method, status, failed } ) );
	const finish = async () => {
		page.off( 'request', onRequest ); page.off( 'response', onResponse );
		page.off( 'requestfinished', onFinished ); page.off( 'requestfailed', onFailure );
		let timer;
		try {
			await Promise.race( [ Promise.allSettled( Array.from( pending ) ), new Promise( resolve => { timer = setTimeout( resolve, 1000 ); } ) ] );
		} finally { clearTimeout( timer ); targets.clear(); }
		const observations = records.map( record => ( { ...record } ) ), counts = {};
		for ( const record of observations ) {
			const key = [ record.document, record.method, record.route, record.status ?? 'no-response', record.apiOutcome ?? 'none' ].join( '|' );
			counts[ key ] = ( counts[ key ] || 0 ) + 1;
		}
		return { scope: 'hosted provider browser requests', dropped, counts, observations };
	};
	return { finish, savedDeliveryState, savedDeliveryResults };
}

module.exports = { providerRateTraffic };
