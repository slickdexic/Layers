/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { pageWitness } = require( '../../tests/e2e/helpers/hosted-migration-witness' );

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
