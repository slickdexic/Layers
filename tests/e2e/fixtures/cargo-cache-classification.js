/* eslint-env node */
'use strict';

const { isDeepStrictEqual } = require( 'node:util' );

const states = [ 'initial', 'changed', 'missing', 'restored' ];
const positive = value => Number.isSafeInteger( value ) && value > 0;
const timestamp = value => {
	const parts = typeof value === 'string' && /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec( value );
	if ( !parts ) { return false; }
	const date = new Date( `${parts[ 1 ]}-${parts[ 2 ]}-${parts[ 3 ]}T${parts[ 4 ]}:${parts[ 5 ]}:${parts[ 6 ]}Z` );
	return Number.isFinite( date.getTime() ) && date.toISOString().slice( 0, 19 ).replace( /\D/g, '' ) === value;
};
const values = state => ( { reading: [ state ], blank: [ 'blank' ] } );
const rows = state => state === 'missing' ? [] : [ state ];
const pinnedCores = new Map( [
	[ '1.44.3', { parser: 'legacy', cargoVersion: '3.8.5', cargoCommit: '3dc65263537bfaf2ee24f3147926876daf25b86e' } ],
	[ '1.47.2', { parser: 'parsoid', cargoVersion: '3.9.8', cargoCommit: '94f4b028c847bf500c98444a831e61a53fc6a342' } ]
] );

/** Classify only the exact stock-native shared cache boundary and Layers agreement. */
function classifyCargoCache( receipt ) {
	const unsuccessful = reason => ( { qualified: false, reason, allReadsFresh: receipt?.allReadsFresh === true } );
	const version = pinnedCores.get( receipt?.core );
	if ( !receipt || receipt.complete !== true || receipt.nativeIdentityExact !== true || receipt.cleanupExact !== true ||
		receipt.cacheEvidenceComplete !== true || !version || receipt.parser !== version.parser ||
		receipt.cargoVersion !== version.cargoVersion || receipt.cargoCommit !== version.cargoCommit ||
		!positive( receipt.ownerPageId ) || !positive( receipt.sourcePageId ) ||
		receipt.ownerPageId === receipt.sourcePageId || !/^[a-f0-9]{40}$/.test( receipt.commit || '' ) ||
		!Array.isArray( receipt.observations ) || !isDeepStrictEqual( receipt.observations.map( item => item?.state ), states ) ||
		!Object.hasOwn( receipt, 'allReadsFresh' ) || typeof receipt.allReadsFresh !== 'boolean' ) {
		return unsuccessful( 'incomplete-native-comparison' );
	}

	const initial = receipt.observations[ 0 ].first;
	const revision = initial?.article?.revision;
	if ( !positive( revision ) || !positive( initial?.native?.pages?.sourcePageId?.revision ) ) {
		return unsuccessful( 'invalid-native-identity' );
	}
	const identity = native => native?.nativeIdentityExact === true &&
		native.pages?.pageId?.revision === revision && positive( native.pages?.sourcePageId?.revision ) &&
		timestamp( native.pages.pageId.touched ) && timestamp( native.pages.sourcePageId.touched ) &&
		native.backlinks === 1 && native.backlinksIgnored === false;
	const nativeCache = ( native, stock ) => {
		const cache = native?.currentCache;
		return cache?.available === true && cache.revision === revision && timestamp( cache.cacheTime ) &&
			cache.cacheTime >= native.pages.pageId.touched && cache.stock === stock &&
			isDeepStrictEqual( cache.fields, values( stock ) );
	};
	const document = ( read, expected, actual ) => identity( read?.native ) &&
		read.article?.pageId === receipt.ownerPageId && read.article.revision === revision &&
		read.article.latest === revision && read.revisionMatches === true && read.sqlMatches === true &&
		isDeepStrictEqual( read.native.sqlRows, rows( expected ) ) && isDeepStrictEqual( read.query, rows( expected ) ) &&
		read.article.stock === actual && isDeepStrictEqual( read.article.fields, values( actual ) ) &&
		read.stockMatches === ( expected === actual ) && read.tupleMatches === ( expected === actual ) &&
		nativeCache( read.native, actual );
	if ( !document( initial, 'initial', 'initial' ) ) {
		return unsuccessful( 'invalid-initial-native-field' );
	}
	let previousSourceRevision = initial.native.pages.sourcePageId.revision;
	let previous = 'initial';
	const boundaryStates = [];
	for ( const observation of receipt.observations.slice( 1 ) ) {
		const { state, before, first, later, edited, immediatePurge, laterTime, laterPurge } = observation;
		if ( !identity( before ) || !nativeCache( before, previous ) ||
			before.pages.sourcePageId.revision !== previousSourceRevision || !isDeepStrictEqual( before.sqlRows, rows( previous ) ) ||
			!timestamp( edited ) || !timestamp( immediatePurge ) || immediatePurge < edited ||
			observation.sameEditAndPurgeSecond !== ( edited === immediatePurge ) ||
			!timestamp( laterTime ) || !timestamp( laterPurge ) || laterPurge < laterTime ||
			!document( later, state, state ) || !positive( first?.native?.pages?.sourcePageId?.revision ) ||
			first.native.pages.sourcePageId.revision <= previousSourceRevision ||
			later.native.pages.sourcePageId.revision !== first.native.pages.sourcePageId.revision ||
			later.native.pages.pageId.touched < laterPurge ) {
			return unsuccessful( 'invalid-native-transition' );
		}
		if ( document( first, state, state ) ) {
			// Fresh on the immediate native request, no stock-native exception needed.
		} else if ( document( first, state, previous ) && observation.sameEditAndPurgeSecond &&
			before.currentCache.cacheTime === edited && before.pages.pageId.touched === edited &&
			first.native.currentCache.cacheTime === edited && first.native.pages.pageId.touched === edited &&
			first.native.pages.sourcePageId.touched === edited &&
			isDeepStrictEqual( first.native.currentCache, before.currentCache ) ) {
			boundaryStates.push( state );
		} else {
			return unsuccessful( 'unexpected-first-native-field' );
		}
		if ( laterTime <= first.native.currentCache.cacheTime ||
			later.native.currentCache.cacheTime <= first.native.currentCache.cacheTime ) {
			return unsuccessful( 'no-later-native-cache-advance' );
		}
		previousSourceRevision = first.native.pages.sourcePageId.revision;
		previous = state;
	}
	const history = receipt.historical;
	if ( history?.pageId !== receipt.ownerPageId || history.revision !== revision || !positive( history.latest ) ||
		history.latest <= revision || history.exactHistoricalRevision !== true || history.literalOnly !== true ||
		!isDeepStrictEqual( history.fields, { blank: [ 'blank' ] } ) ||
		receipt.allReadsFresh !== ( boundaryStates.length === 0 ) ) {
		return unsuccessful( 'invalid-historical-or-freshness-receipt' );
	}
	return { qualified: true, allReadsFresh: receipt.allReadsFresh, boundaryStates,
		classification: boundaryStates.length ? 'stock-native-same-second-cache-boundary' : 'all-native-reads-fresh' };
}

module.exports = { classifyCargoCache };
