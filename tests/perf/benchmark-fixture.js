/* eslint-env node */
/* global AggregateError */
'use strict';

const { isDeepStrictEqual } = require( 'node:util' );

// Never drop a disposable wiki's script path and accidentally write to the host wiki.
// The maintained reference admits only its independently verified synthetic owner.
function benchmarkBase( base, disposable, reference ) {
	if ( reference !== undefined ) {
		const expected = reference && (
			( reference.reference8083 === true && reference.reference8084 !== true &&
				base === 'http://localhost:8083' && reference.wikiId === 'layers_reference_8083' ) ||
			( reference.reference8084 === true && reference.reference8083 !== true &&
				base === 'http://localhost:8084' && reference.wikiId === 'layers_reference_8084' )
		);
		if ( !expected || disposable ||
			!/^[a-f0-9]{40}$/.test( reference.commit ) || !/^[a-f0-9]{64}$/.test( reference.packageSha256 ) ||
			typeof reference.layersVersion !== 'string' || !reference.layersVersion ||
			reference.owner !== 'Layers browser acceptance' ||
			!Number.isSafeInteger( reference.pageId ) || reference.pageId <= 3 ||
			!Number.isSafeInteger( reference.revisionId ) || reference.revisionId < 1 ) {
			throw new Error( 'Explicitly verified synthetic reference fixture required' );
		}
		return base;
	}
	const target = disposable ?
		/^http:\/\/localhost:8080\/layers_m4_bench_[a-z0-9_]+$/ :
		/^http:\/\/(?:localhost|127\.0\.0\.1):8080(?:\/(?:index\.php)?)?$/;
	if ( typeof base !== 'string' || !target.test( base ) ) {
		throw new Error( 'Expected the dedicated local benchmark wiki on port 8080' );
	}
	return disposable ? base : new URL( base ).origin;
}

async function verifyBenchmarkSite( api, base, reference ) {
	const info = await api( { action: 'query', meta: 'siteinfo', siprop: reference ? 'general|extensions' : 'general' } );
	const url = new URL( base );
	if ( info.query?.general?.scriptpath !== url.pathname.replace( /\/$/, '' ) ) {
		throw new Error( 'The benchmark wiki returned a different script path' );
	}
	if ( reference && ( info.query.general.wikiid !== reference.wikiId ||
		info.query.general.generator !== 'MediaWiki 1.45.3' || info.query.general.server !== base ||
		info.query.general.layerspagehistorymigrated !== true ||
		!info.query.extensions?.some( extension => extension.name === 'Layers' && extension.version === reference.layersVersion ) ) ) {
		throw new Error( 'The reference wiki returned a different site or unverified Layers version' );
	}
}

async function verifyBenchmarkFixture( api, owner, expected ) {
	const result = await api( {
		action: 'query',
		prop: 'revisions',
		titles: owner,
		rvprop: 'ids|timestamp|user|content',
		rvslots: 'main|layers'
	} );
	const page = result.query?.pages?.[ 0 ];
	const revision = page?.revisions?.[ 0 ];
	if ( !Number.isInteger( page?.pageid ) || page.pageid < 1 ||
		!Number.isInteger( revision?.revid ) || revision.revid < 1 ||
		( expected.pageId !== undefined && page.pageid !== expected.pageId ) ||
		( expected.revisionId !== undefined && revision.revid !== expected.revisionId ) ) {
		throw new Error( 'Benchmark fixture page or revision could not be verified' );
	}
	const mainText = revision.slots?.main?.content;
	const layersText = revision.slots?.layers?.content;
	let snapshot;
	if ( typeof layersText === 'string' ) {
		try {
			snapshot = JSON.parse( layersText );
		} catch ( error ) {
			throw new Error( 'Benchmark fixture has an unreadable Layers slot', { cause: error } );
		}
	}
	if ( mainText !== expected.mainText || !isDeepStrictEqual( snapshot, expected.snapshot ) ) {
		throw new Error( 'Benchmark fixture differs from the expected main text or complete Layers snapshot' );
	}
	return { pageId: page.pageid, revisionId: revision.revid, mainText, snapshot,
		timestamp: revision.timestamp, user: revision.user };
}

async function restoreBenchmarkFixture( api, owner, original, expectedBase, token ) {
	if ( !Number.isInteger( expectedBase ) || expectedBase < 1 ) {
		throw new Error( 'Benchmark cleanup requires the exact expected base revision' );
	}
	const result = await api( {
		action: 'layerspublish',
		owner,
		pageid: String( original.pageId ),
		baserevid: String( expectedBase ),
		data: JSON.stringify( original.snapshot ),
		maintext: original.mainText,
		summary: 'Benchmark cleanup: restore verified fixture snapshot',
		token
	}, true );
	const published = result.layerspublish;
	if ( published?.result !== 'Success' || !Number.isInteger( published.revid ) || published.revid < 1 ) {
		throw new Error( `Benchmark cleanup refused for expected base ${ expectedBase } (${ result.error?.code || 'invalid publish response' })` );
	}
	return verifyBenchmarkFixture( api, owner, { ...original, revisionId: published.revid } );
}

async function saveBenchmarkEditor( page, api, apiUrl, seed, clickSave ) {
	const endpoint = new URL( apiUrl );
	const matchesEndpoint = ( url ) => url.origin === endpoint.origin && url.pathname === endpoint.pathname;
	const isPublish = ( request ) => request.method() === 'POST' &&
		matchesEndpoint( new URL( request.url() ) ) &&
		( new URLSearchParams( request.postData() ).getAll( 'action' ).includes( 'layerspublish' ) ||
			new URL( request.url() ).searchParams.getAll( 'action' ).includes( 'layerspublish' ) );
	const expectedFields = {
		action: 'layerspublish',
		owner: seed.owner.replace( / /g, '_' ),
		pageid: String( seed.pageId ),
		baserevid: String( seed.revisionId )
	};
	let attempted = false;
	let refused = false;
	const guard = ( route, request ) => {
		if ( !isPublish( request ) ) {
			if ( seed.reference === true && request.method() !== 'GET' ) {
				attempted = true;
				refused = true;
				return route.abort();
			}
			return route.fallback();
		}
		const body = new URLSearchParams( request.postData() );
		const query = new URL( request.url() ).searchParams;
		const fieldsMatch = Object.entries( expectedFields ).every( ( [ key, expected ] ) => {
			const [ value, duplicate ] = body.getAll( key );
			return duplicate === undefined && !query.has( key ) &&
				( key === 'owner' ? value?.replace( / /g, '_' ) : value ) === expected;
		} );
		if ( attempted || !fieldsMatch ) {
			attempted = true;
			refused = true;
			return route.abort();
		}
		attempted = true;
		return seed.referenceTag ? route.continue( {
			headers: { ...request.headers(), 'x-layers-perf5': seed.referenceTag }
		} ) : route.continue();
	};
	await page.route( matchesEndpoint, guard );
	try {
		const startedAt = performance.now();
		const [ request ] = await Promise.all( [
			page.waitForRequest( isPublish, { timeout: 60000 } ),
			clickSave()
		] );
		const response = await request.response();
		if ( refused || !response ) {
			throw new Error( 'Benchmark editor Save was blocked or had no response for the seeded owner and base' );
		}
		const result = await response.json();
		const durationMs = Number( ( performance.now() - startedAt ).toFixed( 2 ) );
		const published = result.layerspublish;
		if ( published?.result !== 'Success' || !Number.isInteger( published.revid ) ||
			published.revid <= seed.revisionId ) {
			throw new Error( `Benchmark editor Save failed (${ result.error?.code || 'invalid publish response' })` );
		}
		const read = await api( { action: 'query', prop: 'revisions', revids: published.revid, rvprop: 'ids' } );
		const owner = read.query?.pages?.[ 0 ];
		const revision = owner?.revisions?.[ 0 ];
		if ( owner?.pageid !== seed.pageId || revision?.revid !== published.revid ||
			revision.parentid !== seed.revisionId ) {
			throw new Error( 'Benchmark editor Save revision does not descend directly from the seeded owner revision' );
		}
		await page.unroute( matchesEndpoint, guard );
		return { pageId: owner.pageid, revisionId: revision.revid, parentId: revision.parentid, durationMs };
	} catch ( error ) {
		// Block a late submission if the click or response failed. Direct API cleanup is independent of page routing.
		attempted = true;
		throw error;
	}
}

async function runBenchmarkWithCleanup( run, cleanup ) {
	let runError;
	try {
		return await run();
	} catch ( error ) {
		runError = error;
		throw error;
	} finally {
		try {
			await cleanup( runError !== undefined );
		} catch ( cleanupError ) {
			if ( runError ) {
				// Report both failures to the runner, preserving the original error object.
				// eslint-disable-next-line no-unsafe-finally
				throw new AggregateError( [ runError, cleanupError ],
					`Benchmark failed: ${ runError.message }. Fallback cleanup failed: ${ cleanupError.message }` );
			}
			// A completed measurement with unverified cleanup must still fail.
			// eslint-disable-next-line no-unsafe-finally
			throw cleanupError;
		}
	}
}

// Medians describe typical runs but can hide a single missed deadline.
// null means this browser probe cannot establish the full criterion.
function scoreBenchmark( runs ) {
	if ( runs.length !== 5 ) {
		throw new Error( 'Expected one first visit and four repeat visits' );
	}
	const within = ( value, limit ) => Number.isFinite( value ) && value >= 0 && value <= limit;
	const fps = ( value ) => Number.isFinite( value ) && value >= 50;
	const payload = runs.every( ( { perf1 } ) =>
		within( perf1.ownerPageLayersGzipBytes, 150 * 1024 ) && perf1.ownerPageLayersGzipBytes > 0 &&
		perf1.mainPageLayersGzipBytes === 0 && perf1.layersModuleLoadedOnMainPage === false );
	const blocked = runs.some( ( { perf1 } ) =>
		perf1.ownerRequests?.includes( 'blocking' ) || perf1.plainRequests?.length > 0 );
	const observed = runs.every( ( { perf1 } ) => perf1.plainRequests?.length === 0 &&
		perf1.ownerRequests?.length > 0 && perf1.ownerRequests.every( status => status === 'non-blocking' ) );
	return {
		'PERF-1': !payload || blocked ? false : ( observed ? true : null ),
		'PERF-2': runs.every( ( { perf2 } ) => within( perf2.imageLoadToPaintedMs, 300 ) ),
		'PERF-3': runs.slice( 1 ).every( ( { perf3 } ) => within( perf3.editLinkToEditorReadyMs, 3000 ) ),
		'PERF-4': runs.every( ( { perf4 } ) => fps( perf4.dragFramesPerSecond ) &&
			fps( perf4.resizeFramesPerSecond ) && fps( perf4.panFramesPerSecond ) &&
			within( perf4.typingDelayWorstMs, 50 ) ),
		'PERF-5': null, // Server timing is collected separately.
		'PERF-6': runs.every( ( { perf6 } ) => within( perf6.maxLongTaskDurationMs, 200 ) &&
			perf6.deferredSlides > 0 ),
		'PERF-7': runs.some( ( { perf7 } ) => perf7.duplicatedImageBytes > 0 ) ? false : null
	};
}

module.exports = {
	scoreBenchmark,
	benchmarkBase, verifyBenchmarkSite,
	verifyBenchmarkFixture, restoreBenchmarkFixture, saveBenchmarkEditor, runBenchmarkWithCleanup
};
