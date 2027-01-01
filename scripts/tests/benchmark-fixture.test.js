/* eslint-env node */
/* global AggregateError */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const containsResourceLoaderModule = require( '../../tests/perf/benchmark-resource-modules.js' );
const {
	benchmarkBase, verifyBenchmarkSite, scoreBenchmark,
	verifyBenchmarkFixture, restoreBenchmarkFixture, saveBenchmarkEditor, runBenchmarkWithCleanup
} = require( '../../tests/perf/benchmark-fixture' );

test( 'finds the actual packed reader module without misclassifying read or styles', () => {
	const modules = 'ext.layers.bounds,history,render|ext.layers.history.read,styles|jquery,site';
	for ( const name of [ 'ext.layers.bounds', 'ext.layers.history', 'ext.layers.render',
		'ext.layers.history.read', 'ext.layers.history.styles', 'jquery', 'site' ] ) {
		assert.equal( containsResourceLoaderModule( modules, name ), true, name );
	}
	assert.equal( containsResourceLoaderModule( 'ext.layers.history.read,styles', 'ext.layers.history' ), false );
	assert.equal( containsResourceLoaderModule( modules, 'history' ), false );
	assert.equal( containsResourceLoaderModule( modules, 'ext.layers.editor' ), false );
} );

test( 'supports a single module, packed siblings and URLSearchParams decoding', () => {
	assert.equal( containsResourceLoaderModule( 'ext.layers.history', 'ext.layers.history' ), true );
	assert.equal( containsResourceLoaderModule( 'ext.layers.history,render', 'ext.layers.history' ), true );
	const packed = new URL( 'http://localhost:8083/load.php?modules=ext.layers.bounds%2Chistory%7Cjquery' )
		.searchParams.get( 'modules' );
	assert.equal( containsResourceLoaderModule( packed, 'ext.layers.history' ), true );
	assert.equal( containsResourceLoaderModule( 'ext.layers.historyExtra|ext.layers.history.styles', 'ext.layers.history' ), false );
	assert.equal( containsResourceLoaderModule( ' ext.layers.history', 'ext.layers.history' ), false );
	assert.equal( containsResourceLoaderModule( 'ext.layers.history%2Crender', 'ext.layers.history' ), false );
	assert.equal( containsResourceLoaderModule( 'ext.layers.history.render,styles', 'ext.layers.history' ), false );
} );

const owner = 'Synthetic benchmark owner';
const original = {
	pageId: 10,
	revisionId: 20,
	mainText: 'Original main text',
	snapshot: {
		schemaVersion: 1,
		surfaces: [ {
			id: 'guide', kind: 'slide', label: 'Benchmark slide', layers: [ { id: 'heading', text: 'Original heading' } ]
		} ]
	}
};

function fixtureReply( fixture, revisionId = fixture.revisionId ) {
	return { query: { pages: [ { pageid: fixture.pageId, revisions: [ {
		revid: revisionId,
		slots: { main: { content: fixture.mainText }, layers: { content: JSON.stringify( fixture.snapshot ) } }
	} ] } ] } };
}

function changedLayerText() {
	const edited = structuredClone( original );
	edited.snapshot.surfaces[ 0 ].layers[ 0 ].text = 'Someone else edited this heading';
	return edited;
}

function cleanupApi( { publish, readback } ) {
	const calls = [];
	const api = async ( params, post = false ) => {
		calls.push( params.action );
		if ( post ) {
			assert.equal( params.action, 'layerspublish' );
			assert.equal( params.pageid, '10' );
			assert.equal( params.baserevid, '21' );
			assert.equal( params.maintext, original.mainText );
			assert.deepEqual( JSON.parse( params.data ), original.snapshot );
			return publish;
		}
		assert.equal( params.titles, owner );
		assert.equal( params.rvslots, 'main|layers' );
		return readback;
	};
	return { api, calls };
}

test( 'starting snapshot with the same ID and label but different layer text refuses before writing', async () => {
	let reads = 0;
	const api = async ( params, post ) => {
		assert.equal( post, undefined );
		assert.equal( params.action, 'query' );
		reads++;
		return fixtureReply( changedLayerText() );
	};
	await assert.rejects( verifyBenchmarkFixture( api, owner, original ), /complete Layers snapshot/ );
	assert.equal( reads, 1 );
} );

for ( const fallback of [ false, true ] ) {
	test( `${ fallback ? 'fallback' : 'normal' } cleanup verifies the current revision and both complete slots`, async () => {
		const { api, calls } = cleanupApi( {
			publish: { layerspublish: { result: 'Success', revid: 22 } }, readback: fixtureReply( original, 22 )
		} );
		const failure = new Error( 'synthetic measurement failed' );
		const run = runBenchmarkWithCleanup( async () => {
			if ( fallback ) {
				throw failure;
			}
			return 'measurements';
		}, async ( isFallback ) => {
			assert.equal( isFallback, fallback );
			const restored = await restoreBenchmarkFixture( api, owner, original, 21, 'synthetic-token' );
			assert.equal( restored.revisionId, 22 );
			assert.equal( restored.mainText, original.mainText );
			assert.deepEqual( restored.snapshot, original.snapshot );
		} );
		if ( fallback ) {
			await assert.rejects( run, ( error ) => error === failure );
		} else {
			assert.equal( await run, 'measurements' );
		}
		assert.deepEqual( calls, [ 'layerspublish', 'query' ] );
	} );
}

test( 'fallback cleanup reports a JSON edit conflict and retains the measurement failure', async () => {
	const { api, calls } = cleanupApi( { publish: { error: { code: 'layers-edit-conflict' } } } );
	const failure = new Error( 'synthetic measurement failed' );
	await assert.rejects( runBenchmarkWithCleanup( async () => {
		throw failure;
	}, () => restoreBenchmarkFixture( api, owner, original, 21, 'synthetic-token' ) ), ( error ) => {
		assert( error instanceof AggregateError );
		assert.equal( error.errors[ 0 ], failure );
		assert.match( error.message, /Fallback cleanup failed.*expected base 21.*layers-edit-conflict/ );
		return true;
	} );
	assert.deepEqual( calls, [ 'layerspublish' ] );
} );

test( 'acknowledged cleanup with a newer current revision refuses without a second write', async () => {
	const { api, calls } = cleanupApi( {
		publish: { layerspublish: { result: 'Success', revid: 22 } }, readback: fixtureReply( original, 23 )
	} );
	await assert.rejects( restoreBenchmarkFixture( api, owner, original, 21, 'synthetic-token' ),
		/page or revision could not be verified/ );
	assert.deepEqual( calls, [ 'layerspublish', 'query' ] );
} );

test( 'acknowledged cleanup with changed layer text fails even when identity and main text match', async () => {
	const { api, calls } = cleanupApi( {
		publish: { layerspublish: { result: 'Success', revid: 22 } }, readback: fixtureReply( changedLayerText(), 22 )
	} );
	await assert.rejects( restoreBenchmarkFixture( api, owner, original, 21, 'synthetic-token' ), /complete Layers snapshot/ );
	assert.deepEqual( calls, [ 'layerspublish', 'query' ] );
} );

const apiUrl = 'http://localhost:8080/api.php';
const seed = { owner, pageId: original.pageId, revisionId: 21 };
const seeded = {
	...structuredClone( original ),
	revisionId: seed.revisionId,
	snapshot: {
		schemaVersion: 1,
		surfaces: [ ...original.snapshot.surfaces, {
			id: 'perf4_hundred', kind: 'slide', label: 'Benchmark slide',
			layers: Array.from( { length: 100 }, ( _, index ) => ( { id: 'test-' + index, type: 'rectangle' } ) )
		} ]
	}
};

function browserSave( send, fields = {}, unexpectedWrite = false ) {
	const requests = [];
	const requestHeaders = [];
	let unexpectedAborted = false;
	let handler;
	let predicate;
	let sawRequest;
	let intercepts;
	const page = {
		async route( matches, callback ) {
			assert( matches( new URL( apiUrl ) ) );
			handler = callback;
		},
		async unroute( matches, callback ) {
			assert( matches( new URL( apiUrl ) ) );
			assert.equal( callback, handler );
			handler = undefined;
		},
		waitForRequest( matches ) {
			predicate = matches;
			return new Promise( ( resolve ) => { sawRequest = resolve; } );
		}
	};
	const clickSave = async () => {
		if ( unexpectedWrite ) {
			const unrelated = { method: () => 'POST', url: () => apiUrl, postData: () => 'action=edit' };
			assert.equal( predicate( unrelated ), false );
			await handler( { abort: async () => { unexpectedAborted = true; } }, unrelated );
		}
		const body = new URLSearchParams( {
			action: 'layerspublish', owner: owner.replaceAll( ' ', '_' ),
			pageid: String( seed.pageId ), baserevid: String( seed.revisionId ), ...fields
		} );
		const request = {
			method: () => 'POST',
			url: () => apiUrl,
			postData: () => body.toString(),
			headers: () => ( { 'content-type': 'application/x-www-form-urlencoded' } ),
			response: async () => intercepts
		};
		assert( predicate( request ), 'The Save must match the actual browser request listener' );
		const route = {
			async continue( options ) {
				requests.push( Object.fromEntries( body ) );
				requestHeaders.push( options?.headers );
				const result = await send( body );
				return { json: async () => result };
			},
			async abort() {
				return null;
			}
		};
		intercepts = handler( route, request );
		sawRequest( request );
		await intercepts;
	};
	return { page, clickSave, requests, requestHeaders, unexpectedAborted: () => unexpectedAborted,
		guardInstalled: () => handler !== undefined };
}

function saveAndRestore( { current, requestFields, publishedParent, publishedPage, beforeSend } = {} ) {
	const calls = [];
	const intervening = { ...structuredClone( seeded ), revisionId: 22, mainText: 'The later editor changed the main text' };
	let latest = current === 'intervening' ? intervening : structuredClone( seeded );
	let parent;
	let lastOwnedRevision = seed.revisionId;
	const browser = browserSave( async ( body ) => {
		if ( beforeSend ) {
			latest = intervening;
		}
		if ( Number( body.get( 'baserevid' ) ) !== latest.revisionId ) {
			return { error: { code: 'layers-edit-conflict' } };
		}
		const base = latest.revisionId;
		parent = publishedParent ?? base;
		if ( publishedParent || publishedPage ) {
			// An unverified response could name another writer's revision.
			latest = intervening;
		} else {
			latest = { ...latest, revisionId: base + 1 };
		}
		return { layerspublish: { result: 'Success', revid: latest.revisionId } };
	}, requestFields );
	const api = async ( params, post ) => {
		if ( post ) {
			calls.push( [ 'cleanup', Number( params.baserevid ) ] );
			assert.equal( Number( params.pageid ), seed.pageId );
			if ( Number( params.baserevid ) !== latest.revisionId ) {
				return { error: { code: 'layers-edit-conflict' } };
			}
			latest = { pageId: seed.pageId, revisionId: latest.revisionId + 1,
				mainText: params.maintext, snapshot: JSON.parse( params.data ) };
			return { layerspublish: { result: 'Success', revid: latest.revisionId } };
		}
		if ( params.revids ) {
			calls.push( [ 'native revision', params.revids ] );
			assert.equal( params.rvprop, 'ids' );
			return { query: { pages: [ { pageid: publishedPage ?? seed.pageId,
				revisions: [ { revid: latest.revisionId, parentid: parent } ] } ] } };
		}
		calls.push( [ 'readback', latest.revisionId ] );
		return fixtureReply( latest );
	};
	const run = runBenchmarkWithCleanup( async () => {
		const saved = await saveBenchmarkEditor( browser.page, api, apiUrl, seed, browser.clickSave );
		lastOwnedRevision = saved.revisionId;
		return saved;
	}, () => restoreBenchmarkFixture( api, owner, original, lastOwnedRevision, 'synthetic-token' ) );
	return { run, calls, browser, intervening, latest: () => latest, ownedRevision: () => lastOwnedRevision };
}

test( 'editor Save advances the cleanup base only after the native read proves its owner and parent', async () => {
	const { run, calls, browser, latest, ownedRevision } = saveAndRestore();
	const { pageId, revisionId, parentId } = await run;
	assert.deepEqual( { pageId, revisionId, parentId }, { pageId: 10, revisionId: 22, parentId: 21 } );
	assert.equal( browser.requests.length, 1 );
	assert.equal( browser.requests[ 0 ].baserevid, '21' );
	assert.equal( browser.guardInstalled(), false );
	assert.deepEqual( calls, [ [ 'native revision', 22 ], [ 'cleanup', 22 ], [ 'readback', 23 ] ] );
	assert.equal( ownedRevision(), 22 );
	assert.deepEqual( latest(), { ...original, revisionId: 23 } );
} );

test( 'reference Save refuses any unexpected write and blocks a subsequent publication', async () => {
	const browser = browserSave( async () => { throw new Error( 'Unexpected forward' ); }, {}, true );
	await assert.rejects( saveBenchmarkEditor( browser.page, async () => {
		throw new Error( 'Unexpected verification' );
	}, apiUrl, { ...seed, reference: true }, browser.clickSave ), /blocked/ );
	assert.equal( browser.unexpectedAborted(), true );
	assert.equal( browser.requests.length, 0 );
	assert.equal( browser.guardInstalled(), true );
} );

test( 'reference timing marker only augments the exact verified Save request', async () => {
	const browser = browserSave( async () => ( { layerspublish: { result: 'Success', revid: 22 } } ) );
	const api = async () => ( { query: { pages: [ { pageid: seed.pageId, revisions: [ { revid: 22, parentid: seed.revisionId } ] } ] } } );
	await saveBenchmarkEditor( browser.page, api, apiUrl, {
		...seed, reference: true, referenceTag: 'save-21-abcdefabcdef'
	}, browser.clickSave );
	assert.deepEqual( browser.requestHeaders, [ {
		'content-type': 'application/x-www-form-urlencoded', 'x-layers-perf5': 'save-21-abcdefabcdef'
	} ] );
} );

for ( const [ description, options, forwarded, nativeRead, failure ] of [
	[ 'editor loaded the intervening revision with the same 100 layers', {
		current: 'intervening', requestFields: { baserevid: '22' }
	}, 0, false, /blocked/ ],
	[ 'editor targeted a different owner', {
		current: 'intervening', requestFields: { owner: 'Different_owner' }
	}, 0, false, /blocked/ ],
	[ 'editor targeted a different page ID', {
		current: 'intervening', requestFields: { pageid: '11' }
	}, 0, false, /blocked/ ],
	[ 'another edit arrived after the request matched the guard', { beforeSend: true }, 1, false, /layers-edit-conflict/ ],
	[ 'Save returned a revision with an unexpected parent', { publishedParent: 19 }, 1, true, /does not descend/ ],
	[ 'Save returned a revision on a different page', { publishedPage: 11 }, 1, true, /does not descend/ ]
] ) {
	test( description + ' and the intervening edit survives cleanup', async () => {
		const { run, calls, browser, latest, intervening, ownedRevision } = saveAndRestore( options );
		await assert.rejects( run, ( error ) => {
			assert( error instanceof AggregateError );
			assert.match( error.errors[ 0 ].message, failure );
			assert.match( error.errors[ 1 ].message, /expected base 21.*layers-edit-conflict/ );
			return true;
		} );
		assert.equal( browser.requests.length, forwarded );
		assert.equal( browser.guardInstalled(), true );
		assert.deepEqual( calls, nativeRead ? [ [ 'native revision', 22 ], [ 'cleanup', 21 ] ] : [ [ 'cleanup', 21 ] ] );
		assert.equal( ownedRevision(), 21 );
		assert.deepEqual( latest(), intervening );
		assert.deepEqual( latest().snapshot, seeded.snapshot );
	} );
}

test( 'benchmark keeps a disposable wiki distinct from the shared root', () => {
	const root = 'http://localhost:8080';
	const fixture = root + '/layers_m4_bench_f01';
	for ( const path of [ '', '/', '/index.php' ] ) {
		assert.equal( benchmarkBase( root + path, false ), root );
		assert.throws( () => benchmarkBase( root + path, true ) );
	}
	assert.equal( benchmarkBase( fixture, true ), fixture );
	assert.throws( () => benchmarkBase( fixture, false ) );
	for ( const base of [ root + '/other', fixture + '/..', fixture + '?x', fixture + '#x',
		'http://example.org:8080', 'http://localhost:8081', 'http://other@localhost:8080' ] ) {
		for ( const disposable of [ true, false ] ) {
			assert.throws( () => benchmarkBase( base, disposable ) );
		}
	}
} );

test( 'benchmark checks the actual script path before login', async () => {
	const root = 'http://localhost:8080';
	const path = '/layers_m4_bench_f01';
	const site = scriptpath => async params => {
		assert.deepEqual( params, { action: 'query', meta: 'siteinfo', siprop: 'general' } );
		return { query: { general: { scriptpath } } };
	};
	await verifyBenchmarkSite( site( '' ), root );
	await verifyBenchmarkSite( site( path ), root + path );
	await assert.rejects( verifyBenchmarkSite( site( '' ), root + path ), /different script path/ );
	await assert.rejects( verifyBenchmarkSite( site( path ), root ), /different script path/ );
	await assert.rejects( verifyBenchmarkSite( site( undefined ), root ), /different script path/ );
} );

const reference = {
	reference8083: true, wikiId: 'layers_reference_8083', owner: 'Layers browser acceptance',
	pageId: 4, revisionId: 6, commit: 'a'.repeat( 40 ), packageSha256: 'b'.repeat( 64 ),
	layersVersion: '2.0.0-alpha.1'
};

test( 'reference benchmark admits only the explicitly verified synthetic owner', () => {
	const root = 'http://localhost:8083';
	assert.equal( benchmarkBase( root, false, reference ), root );
	assert.throws( () => benchmarkBase( root, false ) );
	assert.throws( () => benchmarkBase( root, true, reference ) );
	for ( const base of [ 'http://localhost:8080', 'http://localhost:8082', root + '/other', root + '?x' ] ) {
		assert.throws( () => benchmarkBase( base, false, reference ) );
	}
	for ( const change of [ { reference8083: false }, { wikiId: 'wrong' }, { owner: 'Main Page' },
		{ pageId: 3 }, { pageId: '4' }, { revisionId: 0 }, { commit: 'latest' },
		{ packageSha256: '' }, { layersVersion: '' } ] ) {
		assert.throws( () => benchmarkBase( root, false, { ...reference, ...change } ) );
	}
} );

test( 'native Windows reference admits only the explicitly verified 8084 fixture', () => {
	const root = 'http://localhost:8084';
	const native = { ...reference, reference8083: false, reference8084: true, wikiId: 'layers_reference_8084' };
	assert.equal( benchmarkBase( root, false, native ), root );
	assert.throws( () => benchmarkBase( root, false ) );
	assert.throws( () => benchmarkBase( root, true, native ) );
	assert.throws( () => benchmarkBase( root, false, reference ) );
	assert.throws( () => benchmarkBase( root, false, { ...native, reference8083: true } ) );
	assert.throws( () => benchmarkBase( 'http://localhost:8083', false, native ) );
	assert.throws( () => benchmarkBase( 'http://localhost:8080', false, native ) );
	assert.throws( () => benchmarkBase( root, false, { ...native, wikiId: reference.wikiId } ) );
	assert.throws( () => benchmarkBase( root + '/other', false, native ) );
} );

test( 'maintained native reader admits 8084 only as a supported explicit read-only lane', () => {
	const admitNativeReaderTarget = require( '../../tests/perf/native-reader-target.js' );
	const root = 'http://localhost:8084/';
	assert.equal( admitNativeReaderTarget( { base: root, readOnlyMaintainedWiki: true } ).href, root );
	assert.throws( () => admitNativeReaderTarget( { base: root, disposable: true } ) );
	assert.throws( () => admitNativeReaderTarget( { base: root, readOnlyMaintainedWiki: true, disposable: true } ) );
	assert.throws( () => admitNativeReaderTarget( { base: root } ) );
	assert.throws( () => admitNativeReaderTarget( { base: root + 'other', readOnlyMaintainedWiki: true } ) );
} );

test( 'reference benchmark checks native wiki identity and migration before login', async () => {
	const root = 'http://localhost:8083';
	const general = {
		scriptpath: '', wikiid: reference.wikiId, generator: 'MediaWiki 1.45.3',
		server: root, layerspagehistorymigrated: true
	};
	const site = ( overrides = {}, version = reference.layersVersion ) => async params => {
		assert.deepEqual( params, { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } );
		return { query: { general: { ...general, ...overrides }, extensions: [ { name: 'Layers', version } ] } };
	};
	await verifyBenchmarkSite( site(), root, reference );
	for ( const mismatch of [ { wikiid: 'different' }, { generator: 'MediaWiki 1.44.6' },
		{ server: 'http://localhost:8080' }, { layerspagehistorymigrated: false } ] ) {
		await assert.rejects( verifyBenchmarkSite( site( mismatch ), root, reference ), /different site/ );
	}
	await assert.rejects( verifyBenchmarkSite( site( {}, 'wrong' ), root, reference ), /unverified Layers version/ );
} );

function samples() {
	return Array.from( { length: 5 }, () => ( {
		perf1: { ownerPageLayersGzipBytes: 150 * 1024, mainPageLayersGzipBytes: 0,
			layersModuleLoadedOnMainPage: false },
		perf2: { imageLoadToPaintedMs: 300 },
		perf3: { editLinkToEditorReadyMs: 3000 },
		perf4: { dragFramesPerSecond: 50, resizeFramesPerSecond: 50,
			panFramesPerSecond: 50, typingDelayWorstMs: 50 },
		perf6: { maxLongTaskDurationMs: 200, deferredSlides: 1 },
		perf7: { duplicatedImageBytes: 0 }
	} ) );
}

test( 'benchmark distinguishes measured thresholds from unverified claims', () => {
	const runs = samples();
	assert.throws( () => scoreBenchmark( runs.slice( 1 ) ), /four repeat visits/ );
	runs[ 0 ].perf3.editLinkToEditorReadyMs = 4000;
	assert.deepEqual( scoreBenchmark( runs ), {
		'PERF-1': null, 'PERF-2': true, 'PERF-3': true, 'PERF-4': true,
		'PERF-5': null, 'PERF-6': true, 'PERF-7': null
	} );
} );

test( 'no missed deadline or repeated image can be concealed by the median', () => {
	for ( const [ number, key, value ] of [
		[ 1, 'ownerPageLayersGzipBytes', 0 ],
		[ 1, 'ownerPageLayersGzipBytes', 150 * 1024 + 1 ],
		[ 1, 'layersModuleLoadedOnMainPage', true ],
		[ 1, 'mainPageLayersGzipBytes', 1 ],
		[ 2, 'imageLoadToPaintedMs', 720.1 ],
		[ 2, 'imageLoadToPaintedMs', null ],
		[ 3, 'editLinkToEditorReadyMs', 3001 ],
		[ 4, 'panFramesPerSecond', 49 ],
		[ 4, 'resizeFramesPerSecond', 49 ],
		[ 4, 'dragFramesPerSecond', 49 ],
		[ 4, 'typingDelayWorstMs', 51 ],
		[ 6, 'maxLongTaskDurationMs', 201 ],
		[ 6, 'deferredSlides', 0 ],
		[ 7, 'duplicatedImageBytes', 200034 ]
	] ) {
		for ( const index of number === 3 ? [ 1, 4 ] : [ 0, 4 ] ) {
			const runs = samples();
			runs[ index ][ 'perf' + number ][ key ] = value;
			assert.equal( scoreBenchmark( runs )[ 'PERF-' + number ], false, key );
		}
	}
} );

test( 'render blocking must be observed on every visit and the plain page must stay free of Layers', () => {
	const runs = samples();
	for ( const { perf1 } of runs ) {
		perf1.ownerRequests = [ 'non-blocking' ];
		perf1.plainRequests = [];
	}
	const score = () => scoreBenchmark( runs )[ 'PERF-1' ];
	assert.equal( score(), true );
	runs[ 4 ].perf1.ownerRequests = [];
	assert.equal( score(), null );
	runs[ 4 ].perf1.ownerRequests = [ 'non-blocking', 'unknown' ];
	assert.equal( score(), null );
	runs[ 0 ].perf1.ownerRequests.push( 'blocking' );
	assert.equal( score(), false );
	runs[ 0 ].perf1.ownerRequests.pop();
	runs[ 2 ].perf1.plainRequests.push( 'non-blocking' );
	assert.equal( score(), false );
} );
