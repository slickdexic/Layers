/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { hostedMode, siteName } = require( './hosted-provider-site' );

const positive = value => Number.isSafeInteger( value ) && value > 0;
const nowSecond = value => {
	assert( typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test( value ),
		'Expected native UTC second' );
	const time = Date.parse( value );
	assert( Number.isFinite( time ) && new Date( time ).toISOString() === value.replace( /Z$/, '.000Z' ),
		'Invalid native UTC second' );
	return time;
};

function previousArticleValidator( response, site, owner, digest ) {
	const url = new URL( response.url() );
	assert( url.origin === site.origin && url.pathname === site.pathname + '/index.php' &&
		!url.username && !url.password && !url.hash && [ ...url.searchParams.keys() ].length === 1 &&
		url.searchParams.get( 'title' )?.replaceAll( '_', ' ' ) === owner &&
		response.request().method() === 'GET' && response.ok() &&
		response.headers()[ 'x-layers-e2e-provider-identity' ] === digest, 'Previous native current article refused' );
	const lastModified = response.headers()[ 'last-modified' ];
	if ( !lastModified ) { return null; }
	const time = Date.parse( lastModified );
	assert( Number.isFinite( time ) && time % 1000 === 0, 'Invalid native article validator' );
	return time;
}

/**
 * Isolate field-value semantics from MediaWiki's whole-second current-article validator.
 * Only before the original hosted synthetic direct source edit, without touching the article or its cache.
 */
async function beforeNativeSourceMutation( page, { base, owner, pageId, revisionId, previousResponse } ) {
	if ( !hostedMode() ) { return null; }
	const env = process.env, lane = 'native';
	assert( env.LAYERS_FIELD_TEST_LANE === lane && base === env.LAYERS_FIELD_TEST_SERVER &&
		/^LayersM44[a-f0-9]{12} SOP$/.test( owner ) && positive( pageId ) && positive( revisionId ),
		'Exact native field fixture refused' );
	const site = new URL( base ), name = siteName( base, lane ), digest = env.LAYERS_FIELD_TEST_IDENTITY;
	assert( /^\d+$/.test( env.GITHUB_RUN_ID || '' ) && /^\d+$/.test( env.GITHUB_RUN_ATTEMPT || '' ) &&
		new RegExp( '^layers_m44_native_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_[a-f0-9]{12}$' ).test( name ) &&
		/^[a-f0-9]{64}$/.test( digest || '' ) && env.LAYERS_FIELD_TEST_USER === 'Provider Test Editor' &&
		previousResponse, 'Exact hosted event and previous article required' );
	const validator = previousArticleValidator( previousResponse, site, owner, digest );
	const state = async ( expectedRevision, timeout ) => {
		const response = await page.request.get( base + '/api.php', {
			maxRedirects: 0, timeout, params: {
				action: 'query', titles: owner, prop: 'info|revisions', rvprop: 'ids|timestamp', rvlimit: 1,
				meta: 'siteinfo|userinfo', siprop: 'general', uiprop: 'rights', curtimestamp: 1,
				format: 'json', formatversion: 2
			}
		} );
		const headers = response.headers();
		assert( response.ok() && /^application\/json(?:\s*;|$)/i.test( headers[ 'content-type' ] || '' ) &&
			headers[ 'x-layers-e2e-provider-identity' ] === digest, 'Native timestamp response identity refused' );
		const body = await response.json(), query = body.query, general = query?.general, user = query?.userinfo;
		assert( !body.error && general?.wikiid === name && general.scriptpath === site.pathname &&
			general.generator === 'MediaWiki ' + env.LAYERS_E2E_CORE && general.layerspagehistorymigrated === true &&
			user?.name === env.LAYERS_FIELD_TEST_USER && positive( user.id ) &&
			[ 'read', 'edit', 'editlayers' ].every( right => user.rights?.includes( right ) ) &&
			[ 'noratelimit', 'layers-admin', 'deleterevision' ].every( right => !user.rights?.includes( right ) ),
		'Native timestamp actor or wiki refused' );
		const pages = query.pages, native = pages?.[ 0 ], revision = native?.revisions?.[ 0 ];
		assert( pages?.length === 1 && native?.pageid === pageId && native.title === owner &&
			native.revisions?.length === 1 && revision.revid === expectedRevision, 'Native owner head changed' );
		return { now: nowSecond( body.curtimestamp ), touched: nowSecond( native.touched ),
			timestamp: nowSecond( revision.timestamp ), parent: revision.parentid };
	};
	const initial = await state( revisionId, 4000 );
	let boundary = Math.max( initial.now, initial.touched, initial.timestamp, validator ?? 0 );
	let latestTouched = initial.touched;
	const deadline = Date.now() + 5000;
	let advanced;
	while ( Date.now() < deadline ) {
		await new Promise( resolve => setTimeout( resolve, 100 ) );
		const remaining = deadline - Date.now();
		if ( remaining < 1 ) { break; }
		advanced = await state( revisionId, Math.min( 2000, remaining ) );
		assert( advanced.touched >= latestTouched && advanced.timestamp === initial.timestamp,
			'Native owner timestamp changed unexpectedly before source edit' );
		latestTouched = advanced.touched;
		// Deferred native touches on the same exact head are safe only after another later second.
		boundary = Math.max( boundary, latestTouched );
		if ( advanced.now > boundary ) { break; }
	}
	assert( advanced?.now > boundary, 'Native second did not advance before source edit' );

	return {
		async confirm( acknowledgedRevision ) {
			assert( positive( acknowledgedRevision ) && acknowledgedRevision > revisionId, 'Expected one new native source revision' );
			const after = await state( acknowledgedRevision, 4000 );
			assert( after.parent === revisionId && after.timestamp > boundary && after.touched > boundary &&
				after.timestamp <= after.now && after.touched <= after.now,
				'Native source mutation did not advance beyond the preceding article validator' );
			return { nativeIdentityExact: true, pageId, previousRevision: revisionId, revision: acknowledgedRevision,
				previousValidatorPresent: validator !== null, boundary: new Date( boundary ).toISOString(),
				advanced: new Date( advanced.now ).toISOString(), revisionTimestamp: new Date( after.timestamp ).toISOString(),
				touched: new Date( after.touched ).toISOString() };
		}
	};
}

module.exports = { beforeNativeSourceMutation };
