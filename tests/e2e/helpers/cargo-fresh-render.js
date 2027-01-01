/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const nativeTimestamp = value => {
	assert( typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test( value ),
		'Expected native UTC second' );
	return value;
};

/** Request a genuine fresh native parse of a verified disposable Cargo query page. */
async function freshCargoRender( api, owner, revisionId ) {
	assert( /^LayersM44[a-f0-9]{12} SOP$/.test( owner ) && Number.isSafeInteger( revisionId ) && revisionId > 0 );
	const state = async () => {
		const result = await api( { action: 'query', titles: owner, prop: 'info|revisions', rvprop: 'ids', curtimestamp: 1 } );
		const pages = result.query.pages;
		assert( pages.length === 1 && pages[ 0 ].title === owner && pages[ 0 ].revisions[ 0 ].revid === revisionId,
			'Current exact native Cargo query owner' );
		return { now: nativeTimestamp( result.curtimestamp ), touched: nativeTimestamp( pages[ 0 ].touched ) };
	};
	// The stock Cargo dependency and parser cache may use timestamps at second precision.
	// Sample the server after the previous document and the source mutation, not the client clock.
	const initial = await state();
	const boundary = [ initial.now, initial.touched ].sort().at( -1 );
	const limit = Date.now() + 5000;
	let later;
	do {
		await new Promise( resolve => setTimeout( resolve, 100 ) );
		later = await state();
	} while ( later.now <= boundary && Date.now() < limit );
	assert( later.now > boundary, 'Native timestamp did not advance after the prior Cargo render' );
	const purged = await api( { action: 'purge', titles: owner, curtimestamp: 1 }, true );
	assert( purged.purge.length === 1 && purged.purge[ 0 ].title === owner && purged.purge[ 0 ].purged === true &&
		nativeTimestamp( purged.curtimestamp ) >= later.now, 'Exact later-second native owner purge acknowledged' );
	const final = await state();
	assert( final.touched > boundary, 'Native owner touch must advance beyond the earlier render' );
}

module.exports = { freshCargoRender };
