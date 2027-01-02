/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { hostedMode } = require( './hosted-history-site' );

const positive = value => Number.isSafeInteger( value ) && value > 0;
const nowSecond = value => {
	assert( typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test( value ),
		'Expected native UTC second' );
	const time = Date.parse( value );
	assert( Number.isFinite( time ) && new Date( time ).toISOString() === value.replace( /Z$/, '.000Z' ),
		'Invalid native UTC second' );
	return time;
};

function previousHistoryValidator( response, site, owner, digest ) {
	const url = new URL( response.url() );
	assert( url.origin === site.origin && url.pathname === site.pathname + '/index.php' &&
		!url.username && !url.password && !url.hash && [ ...url.searchParams.keys() ].length === 2 &&
		url.searchParams.getAll( 'title' ).length === 1 && url.searchParams.get( 'title' )?.replaceAll( ' ', '_' ) === owner &&
		url.searchParams.getAll( 'action' ).length === 1 && url.searchParams.get( 'action' ) === 'history' &&
		response.request().method() === 'GET' && response.ok() &&
		response.headers()[ 'x-layers-e2e-history-identity' ] === digest, 'Previous native history document refused' );
	const lastModified = response.headers()[ 'last-modified' ];
	if ( !lastModified ) { return null; }
	const time = Date.parse( lastModified );
	assert( Number.isFinite( time ) && time % 1000 === 0, 'Invalid native history validator' );
	return time;
}

/** Preserve the genuine first history navigation after an independently completed test stage.
 *  Prove the real native clock advanced before the original one synthetic publication.
 */
async function beforeNativeHistoryToolPublication( page, { base, owner, pageId, revisionId, previousResponse } ) {
	if ( !hostedMode() ) { return null; }
	const env = process.env;
	const site = new URL( base ), name = site.pathname.slice( 1 ), digest = env.LAYERS_HISTORY_IDENTITY;
	const batch = env.LAYERS_HISTORY_BATCH || '';
	assert( base === env.LAYERS_HISTORY_SERVER && base === site.origin + site.pathname && site.origin === 'http://localhost:8080' &&
		/^\d+$/.test( env.GITHUB_RUN_ID || '' ) && /^\d+$/.test( env.GITHUB_RUN_ATTEMPT || '' ) &&
		new RegExp( '^layers_m4_history_migrated_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_[a-f0-9]{12}$' ).test( name ) &&
		/^[a-z0-9]+$/.test( batch ) && owner === 'Layers_browser_acceptance_' + batch + '_tools' &&
		positive( pageId ) && positive( revisionId ) && /^[a-f0-9]{64}$/.test( digest || '' ) &&
		env.LAYERS_HISTORY_TOOLS_USERNAME === 'History Tools' && previousResponse,
	'Exact hosted history tools source and previous history document required' );
	const validator = previousHistoryValidator( previousResponse, site, owner, digest );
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
			headers[ 'x-layers-e2e-history-identity' ] === digest, 'Native history timestamp response identity refused' );
		const body = await response.json(), query = body.query, general = query?.general, user = query?.userinfo;
		assert( !body.error && general?.wikiid === name && general.scriptpath === site.pathname &&
			general.generator === 'MediaWiki 1.44.3' && general.layerspagehistorymigrated === true &&
			user?.name === env.LAYERS_HISTORY_TOOLS_USERNAME && positive( user.id ) &&
			[ 'read', 'edit', 'createpage', 'editlayers', 'rollback' ].every( right => user.rights?.includes( right ) ) &&
			[ 'layers-admin', 'suppressredirect' ].every( right => !user.rights?.includes( right ) ),
		'Native history timestamp actor or wiki refused' );
		const pages = query.pages, native = pages?.[ 0 ], revision = native?.revisions?.[ 0 ];
		assert( pages?.length === 1 && native?.pageid === pageId && native.title?.replaceAll( ' ', '_' ) === owner &&
			native.revisions?.length === 1 && revision.revid === expectedRevision, 'Native history owner head changed' );
		return { now: nowSecond( body.curtimestamp ), touched: nowSecond( native.touched ),
			timestamp: nowSecond( revision.timestamp ), parent: revision.parentid };
	};

	const initial = await state( revisionId, 4000 );
	let boundary = Math.max( initial.now, initial.touched, initial.timestamp, validator ?? 0 );
	let touched = initial.touched;
	const deadline = Date.now() + 5000;
	let advanced;
	while ( Date.now() < deadline ) {
		await new Promise( resolve => setTimeout( resolve, 100 ) );
		const remaining = deadline - Date.now();
		if ( remaining < 1 ) { break; }
		advanced = await state( revisionId, Math.min( 2000, remaining ) );
		assert( advanced.touched >= touched && advanced.timestamp === initial.timestamp,
			'Native history timestamp changed unexpectedly before publication' );
		touched = advanced.touched;
		boundary = Math.max( boundary, touched );
		if ( advanced.now > boundary ) { break; }
	}
	assert( advanced?.now > boundary, 'Native history second did not advance before publication' );

	return {
		async confirm( acknowledgedRevision ) {
			assert( positive( acknowledgedRevision ) && acknowledgedRevision > revisionId, 'Expected one new native history revision' );
			const after = await state( acknowledgedRevision, 4000 );
			assert( after.parent === revisionId && after.timestamp > boundary && after.touched > boundary &&
				after.timestamp <= after.now && after.touched <= after.now,
			'Native history publication did not advance beyond the preceding history validator' );
			return { nativeIdentityExact: true, pageId, previousRevision: revisionId, revision: acknowledgedRevision,
				previousValidatorPresent: validator !== null, boundary: new Date( boundary ).toISOString(),
				advanced: new Date( advanced.now ).toISOString(), revisionTimestamp: new Date( after.timestamp ).toISOString(),
				touched: new Date( after.touched ).toISOString() };
		}
	};
}

module.exports = { beforeNativeHistoryToolPublication };
