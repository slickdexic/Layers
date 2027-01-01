/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { pageWitness, migrationSiteInfo } = require( '../../tests/e2e/helpers/hosted-migration-witness' );

const pages = [
	{ title: 'DeleteMe006', pageid: 12, revisions: [ { revid: 14, slots: { main: { content: 'synthetic' } } } ] },
	{ title: 'Layers browser acceptance', pageid: 8, revisions: [ { revid: 9, slots: { main: { content: 'seed' } } } ] }
];
const api = result => async params => {
	assert.deepEqual( params, {
		action: 'query', titles: 'Layers_browser_acceptance|DeleteMe006', prop: 'revisions',
		formatversion: 2, rvslots: '*', rvprop: 'ids|timestamp|user|content'
	} );
	return result;
};

test( 'native multiple-title readback uses one current head per exact fixture owner', async () => {
	const result = await pageWitness( api( { query: { pages } } ), 'bare' );
	assert.deepEqual( result, pages.map( page => ( { title: page.title, pageId: page.pageid, revision: page.revisions[ 0 ] } ) ) );
} );

test( 'native readback rejects missing, substituted, duplicate, paginated or ambiguous owner heads', async () => {
	for ( const records of [
		[ pages[ 0 ] ],
		[ pages[ 0 ], { ...pages[ 1 ], title: 'Substituted page' } ],
		[ pages[ 0 ], pages[ 0 ] ],
		[ pages[ 0 ], { ...pages[ 1 ], revisions: [] } ],
		[ pages[ 0 ], { ...pages[ 1 ], revisions: [ ...pages[ 1 ].revisions, { revid: 10 } ] } ]
	] ) {
		await assert.rejects( pageWitness( api( { query: { pages: records } } ), 'bare' ) );
	}
	await assert.rejects( pageWitness( api( { query: { pages }, continue: { rvcontinue: 'synthetic' } } ), 'bare' ) );
} );

test( 'native migration identity uses one bounded closed-connection request to its exact site', async () => {
	const server = 'http://localhost:8080/layers_m4_mig100_bare1_1a2b3c4d5e6f';
	let calls = 0;
	const site = { general: { wikiid: 'synthetic' } };
	const result = await migrationSiteInfo( server, 'bare', async ( url, options ) => {
		calls++;
		assert.equal( url, server + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2' );
		assert.equal( options.redirect, 'error' );
		assert.equal( options.headers.Connection, 'close' );
		assert( options.signal instanceof AbortSignal );
		return { ok: true, headers: new Headers( { 'content-type': 'application/json', 'x-layers-e2e-identity': 'a'.repeat( 64 ) } ),
			json: async () => ( { query: site } ) };
	} );
	assert.equal( calls, 1 );
	assert.deepEqual( result, { site, identity: 'a'.repeat( 64 ) } );
	await assert.rejects( migrationSiteInfo( server, 'shown', () => assert.fail( 'Different lane' ) ) );
} );

test( 'native migration identity retains only allowlisted transport causes and never retries', async () => {
	let calls = 0;
	await assert.rejects( migrationSiteInfo( 'http://localhost:8080', 'root', async () => {
		calls++;
		throw new Error( 'Unpublished transport details', { cause: { code: 'UND_ERR_SOCKET' } } );
	} ), /Native migration root identity read failed \(UND_ERR_SOCKET\)/ );
	assert.equal( calls, 1 );
	await assert.rejects( migrationSiteInfo( 'http://localhost:8080', 'root', async () => ( {
		ok: false, status: 503
	} ) ), /Native migration root identity HTTP 503/ );
} );
