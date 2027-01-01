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

const migrationTitles = [
	'File:Layers migration fixture A.png', 'File:Layers migration fixture B.pdf', 'File:Layers migration fixture C.png',
	'Layers migration fixture/Direct', 'Layers migration fixture/Slides 1', 'Layers migration fixture/Slides 2',
	'Template:Layers migration fixture frame', 'Layers migration fixture/Template',
	'Layers migration fixture/Taken', 'Layers migration fixture/Uses C', 'Project:Layers migration fixture',
	'CC:Steps', 'CC:Direct', 'CC:Plain', 'Talk:Plain'
];
const nativeProject = { id: 4, name: 'Layers Migration Fixture migration', canonical: 'Project' };
const migrationOwners = migrationTitles.map( ( title, index ) => ( {
	title: title.replace( /^Project:/, nativeProject.name + ':' ),
	ns: title.startsWith( 'Project:' ) ? 4 : 0,
	pageid: index + 1, revisions: [ { revid: index + 10, slots: { main: { content: 'synthetic' } } } ]
} ) );
const migrationApi = ( project, records ) => async params => {
	if ( params.meta === 'siteinfo' ) {
		assert.deepEqual( params, { action: 'query', meta: 'siteinfo', siprop: 'namespaces', formatversion: 2 } );
		return { query: { namespaces: { 4: project } } };
	}
	assert.deepEqual( params, {
		action: 'query', titles: migrationTitles.join( '|' ), prop: 'revisions',
		formatversion: 2, rvslots: '*', rvprop: 'ids|timestamp|user|content'
	} );
	return { query: { pages: records } };
};

test( 'migration owner readback admits only the native namespace 4 display name for the Project alias', async () => {
	const result = await pageWitness( migrationApi( nativeProject, migrationOwners ), 'migration' );
	assert.equal( result.length, migrationTitles.length );
	const project = result.find( page => page.title === nativeProject.name + ':Layers migration fixture' );
	assert.deepEqual( project, { title: migrationOwners[ 10 ].title, pageId: 11,
		revision: migrationOwners[ 10 ].revisions[ 0 ] } );
} );

test( 'migration owner readback rejects wrong namespace metadata, display names and project namespace IDs', async () => {
	for ( const project of [ { ...nativeProject, id: 5 }, { ...nativeProject, canonical: 'Talk' },
		{ ...nativeProject, name: 'Unexpected namespace' }, { ...nativeProject, name: 'Unexpected:namespace' } ] ) {
		await assert.rejects( pageWitness( migrationApi( project, migrationOwners ), 'migration' ) );
	}
	for ( const project of [ { ...migrationOwners[ 10 ], ns: 0 },
		{ ...migrationOwners[ 10 ], title: 'Project:Layers migration fixture' } ] ) {
		const records = migrationOwners.map( ( page, index ) => index === 10 ? project : page );
		await assert.rejects( pageWitness( migrationApi( nativeProject, records ), 'migration' ) );
	}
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
