/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { classifyCargoCache } = require( '../../tests/e2e/fixtures/cargo-cache-classification' );

const owner = 17, revision = 33;
const timestamp = second => `202701020100${String( second ).padStart( 2, '0' )}`;
const fields = stock => ( { reading: [ stock ], blank: [ 'blank' ] } );
const rows = state => state === 'missing' ? [] : [ state ];

function native( second, sourceRevision, sourceSecond, stock, queried ) {
	return {
		nativeIdentityExact: true, backlinks: 1, backlinksIgnored: false,
		pages: { pageId: { revision, touched: timestamp( second ) },
			sourcePageId: { revision: sourceRevision, touched: timestamp( sourceSecond ) } },
		sqlRows: rows( queried ),
		currentCache: { available: true, revision, cacheTime: timestamp( second ), stock, fields: fields( stock ) }
	};
}

function read( second, sourceRevision, sourceSecond, stock, queried ) {
	return {
		article: { pageId: owner, revision, latest: revision, stock, fields: fields( stock ) },
		native: native( second, sourceRevision, sourceSecond, stock, queried ), query: rows( queried ),
		sqlMatches: true, stockMatches: stock === queried, tupleMatches: stock === queried, revisionMatches: true
	};
}

function fixture( allFresh = false ) {
	const observations = [ { state: 'initial', first: read( 1, 32, 1, 'initial', 'initial' ) } ];
	let last = observations[ 0 ].first, sourceRevision = 32, previous = 'initial';
	for ( const [ index, state ] of [ 'changed', 'missing', 'restored' ].entries() ) {
		const second = 1 + index * 2, edited = second + ( allFresh || index === 0 ? 1 : 0 );
		const before = structuredClone( last.native );
		sourceRevision++;
		const first = read( edited, sourceRevision, edited, allFresh || index === 0 ? state : previous, state );
		const later = read( second + 2, sourceRevision, edited, state, state );
		observations.push( { state, before, edited: timestamp( edited ), immediatePurge: timestamp( edited ),
			sameEditAndPurgeSecond: true, first, later, laterTime: timestamp( second + 2 ), laterPurge: timestamp( second + 2 ) } );
		last = later;
		previous = state;
	}
	return {
		commit: 'a'.repeat( 40 ), core: '1.47.2', parser: 'parsoid', complete: true,
		cargoVersion: '3.9.8', cargoCommit: '94f4b028c847bf500c98444a831e61a53fc6a342',
		nativeIdentityExact: true, cleanupExact: true, cacheEvidenceComplete: true, allReadsFresh: allFresh,
		ownerPageId: owner, sourcePageId: 16, observations,
		historical: { pageId: owner, revision, latest: 37, exactHistoricalRevision: true, literalOnly: true,
			fields: { blank: [ 'blank' ] } }
	};
}

test( 'distinguishes truly fresh reads and proved stock-native one-second staleness without claiming freshness', () => {
	assert.deepEqual( classifyCargoCache( fixture() ), {
		qualified: true, allReadsFresh: false, boundaryStates: [ 'missing', 'restored' ],
		classification: 'stock-native-same-second-cache-boundary'
	} );
	assert.deepEqual( classifyCargoCache( fixture( true ) ), {
		qualified: true, allReadsFresh: true, boundaryStates: [], classification: 'all-native-reads-fresh'
	} );
} );

test( 'refuses missing cleanup, provenance, actual cache, and complete state sequence', () => {
	for ( const mutate of [
		proof => { proof.cleanupExact = false; },
		proof => { proof.nativeIdentityExact = 'true'; },
		proof => { proof.core = '1.47.3'; },
		proof => { proof.cargoVersion = '3.9.9'; },
		proof => { proof.cargoCommit = 'b'.repeat( 40 ); },
		proof => { proof.parser = 'legacy'; },
		proof => { proof.commit = ''; },
		proof => { proof.observations.pop(); },
		proof => { proof.observations[ 2 ].first.native.currentCache.available = false; },
		proof => { proof.observations[ 2 ].first.article.latest++; }
	] ) {
		const proof = fixture(); mutate( proof );
		assert.equal( classifyCargoCache( proof ).qualified, false );
	}
} );

test( 'refuses Layers disagreement, wrong source row, wrong timestamp, lost backlink and failure to recover', () => {
	for ( const mutate of [
		proof => { proof.observations[ 2 ].first.article.fields.reading = [ 'missing' ]; },
		proof => { proof.observations[ 2 ].first.native.sqlRows = [ 'changed' ]; },
		proof => { proof.observations[ 2 ].first.native.pages.sourcePageId.touched = timestamp( 2 ); },
		proof => { proof.observations[ 2 ].first.native.pages.sourcePageId.touched = '20270230010003'; },
		proof => { proof.observations[ 2 ].first.native.currentCache.cacheTime = timestamp( 4 ); },
		proof => { proof.observations[ 2 ].first.native.backlinks = 0; },
		proof => { proof.observations[ 3 ].later.article.stock = 'missing'; },
		proof => { proof.observations[ 3 ].later.native.pages.sourcePageId.revision++; },
		proof => { proof.historical.fields.reading = [ 'restored' ]; },
		proof => { proof.allReadsFresh = true; }
	] ) {
		const proof = fixture(); mutate( proof );
		assert.equal( classifyCargoCache( proof ).qualified, false );
	}
} );
