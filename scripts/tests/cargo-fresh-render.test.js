/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { freshCargoRender } = require( '../../tests/e2e/helpers/cargo-fresh-render' );

const owner = 'LayersM44abcdef123456 SOP';
const revision = 81;
const prior = '2027-01-01T16:58:45Z';
const later = '2027-01-01T16:58:46Z';

function fixture( { purgeTime = later, finalTouch = later, finalRevision = revision } = {} ) {
	const calls = [];
	let queries = 0;
	const api = async ( params, post ) => {
		assert.equal( params.titles, owner );
		assert.equal( params.curtimestamp, 1 );
		calls.push( params.action );
		if ( params.action === 'purge' ) {
			assert.equal( queries, 3, 'the same native second cannot trigger purge' );
			assert.equal( post, true );
			return { curtimestamp: purgeTime, purge: [ { title: owner, purged: true } ] };
		}
		assert.equal( params.prop, 'info|revisions' );
		queries++;
		return { curtimestamp: queries < 3 ? prior : later, query: { pages: [ { title: owner,
			touched: queries < 4 ? prior : finalTouch, revisions: [ { revid: queries < 4 ? revision : finalRevision } ] } ] } };
	};
	return { api, calls };
}

test( 'fresh Cargo render waits for an actual native second then validates exact later purge and touched timestamp', async () => {
	const { api, calls } = fixture();
	await freshCargoRender( api, owner, revision );
	assert.deepEqual( calls, [ 'query', 'query', 'query', 'purge', 'query' ] );
} );

test( 'same-second purge or unchanged native timestamp cannot qualify freshness', async () => {
	await assert.rejects( freshCargoRender( fixture( { purgeTime: prior } ).api, owner, revision ), /purge acknowledged/ );
	await assert.rejects( freshCargoRender( fixture( { finalTouch: prior } ).api, owner, revision ), /touch must advance/ );
} );

test( 'fresh Cargo render refuses a different owner or revision', async () => {
	const wrong = fixture();
	await assert.rejects( freshCargoRender( wrong.api, 'Unrelated owner', revision ) );
	assert.equal( wrong.calls.length, 0 );
	await assert.rejects( freshCargoRender( fixture().api, owner, revision + 1 ), /Current exact native Cargo query owner/ );
	await assert.rejects( freshCargoRender( fixture( { finalRevision: revision + 1 } ).api, owner, revision ), /Current exact native Cargo query owner/ );
} );
