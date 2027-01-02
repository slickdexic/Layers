/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { setTimeout: delay } = require( 'node:timers/promises' );
const { chromium } = require( 'playwright' );
const { assertHost } = require( './provision-hosted-provider-sites' );
const { apiClient, hostedIdentity, ownerWitness, mediaWitness } = require( '../helpers/hosted-provider-site' );
const { installFinalCanvasText } = require( '../helpers/final-canvas-text' );
const { verifyRestoredProviderPaint, assertRestoredReadback, assertSavedRestoredDelivery } = require( '../helpers/restored-provider-paint' );
const { providerRateTraffic } = require( '../helpers/hosted-provider-rate-traffic' );
const { restoredReaderQuietTime, remainingQuietTime } = require( '../helpers/hosted-provider-quiet' );

async function completeSavedReads( traffic, phase ) {
	const deadline = performance.now() + 20000;
	while ( traffic.savedDeliveryState().pending && performance.now() < deadline ) { await delay( 100 ); }
	const state = traffic.savedDeliveryState();
	assert( state.pending === 0 && state.refused === 0 && state.dropped === 0,
		'Restored provider ' + phase + ' / native saved-source requests: ' + JSON.stringify( state ) );
	return state;
}

async function verify() {
	const host = assertHost();
	const receipt = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-provider-retained.json' ), 'utf8' ) );
	assert.equal( receipt.commit, process.env.GITHUB_SHA );
	assert.deepEqual( receipt.transitions.map( step => step.action ), [ 'forms-only', 'neither', 'restore' ] );
	const expectedIdentity = receipt.transitions[ 2 ].after;
	const site = receipt.base;
	assert.equal( site, process.env.LAYERS_PROVIDER_BOTH_SERVER );
	assert.equal( expectedIdentity.digest, process.env.LAYERS_PROVIDER_BOTH_IDENTITY );
	const native = await apiClient( site );
	const browser = await chromium.launch();
	try {
		const identity = await hostedIdentity( native.client, site, 'both', expectedIdentity );
		const before = await ownerWitness( native.api, receipt.owner );
		assert.equal( before.latest.revid, receipt.revision );
		assert.deepEqual( before.revisions, receipt.readback.revisionChain );
		for ( const file of receipt.readback.media ) { assert.deepEqual( await mediaWitness( native.api, site, file.filename ), file ); }
		const page = await browser.newPage( { viewport: { width: 1540, height: 1024 } } );
		const errors = [];
		page.on( 'pageerror', error => errors.push( error.message ) );
		await page.addInitScript( installFinalCanvasText );
		const article = site + '/index.php?title=' + encodeURIComponent( receipt.owner );
		const readbacks = [];
		const traffic = providerRateTraffic( page, site, identity, 'both', receipt.owner, 'restored' );
		let rateTraffic, previous = null;
		try {
			for ( const phase of [ 'first', 'repeat', 'fresh' ] ) {
				assert.deepEqual( await hostedIdentity( native.client, site, 'both', expectedIdentity ), identity );
				const current = await ownerWitness( native.api, receipt.owner );
				assert.deepEqual( current, before );
				const beforeWindow = await completeSavedReads( traffic, phase );
				assert.equal( beforeWindow.issued, previous?.issued || 0, 'Unexpected saved-source work between restored visits' );
				const waiting = restoredReaderQuietTime( identity, { receipt, current, phase, previous } );
				assert( waiting >= 60000 && waiting <= 61000 );
				const started = performance.now();
				await delay( waiting + 100 );
				const elapsed = Math.floor( performance.now() - started );
				assert( elapsed >= waiting && remainingQuietTime( identity, 'both', 'restored' ) === 0 );
				const afterWindow = await completeSavedReads( traffic, phase );
				assert.deepEqual( afterWindow, beforeWindow );
				assert.deepEqual( await hostedIdentity( native.client, site, 'both', expectedIdentity ), identity );
				assert.deepEqual( await ownerWitness( native.api, receipt.owner ), current );
				if ( phase === 'fresh' ) {
					const result = await native.api( { action: 'purge', titles: receipt.owner }, true );
					assert( Object.hasOwn( result.purge[ 0 ], 'purged' ), 'Restored provider fresh / native purge refused' );
				}
				const paint = await verifyRestoredProviderPaint( page, { article, phase, owner: receipt.owner,
					pageId: receipt.pageId, revision: receipt.revision } );
				const afterRead = await completeSavedReads( traffic, phase );
				assert( afterRead.issued > beforeWindow.issued, 'Expected actual saved-source reader delivery' );
				assertSavedRestoredDelivery( traffic.savedDeliveryResults().slice( beforeWindow.issued, afterRead.issued ) );
				readbacks.push( { ...paint, rateWindow: {
					waiting, elapsed, beforeWindow, afterWindow, afterRead, nativeHeadExact: true,
					pageId: receipt.pageId, revision: receipt.revision
				} } );
				previous = { phase, revision: receipt.revision, completed: true, issued: afterRead.issued };
			}
		} finally {
			const saved = traffic.savedDeliveryState();
			const failures = traffic.savedDeliveryResults().filter( record => record.failed );
			rateTraffic = await traffic.finish();
			// Fixed route/status counts only, including refusals from a failed real first visit.
			// eslint-disable-next-line no-console
			console.log( 'Restored provider saved-source traffic: ' + JSON.stringify( { saved,
				counts: rateTraffic.counts, failedAfterResponse: failures.filter( record => record.status !== null ).length,
				failedWithoutResponse: failures.filter( record => record.status === null ).length,
				completedPhases: readbacks.map( item => item.phase ) } ) );
		}
		assert.deepEqual( errors, [] );
		assert.deepEqual( await ownerWitness( native.api, receipt.owner ), before );
		for ( const file of receipt.readback.media ) { assert.deepEqual( await mediaWitness( native.api, site, file.filename ), file ); }
		const restored = {
			commit: process.env.GITHUB_SHA, owner: receipt.owner, pageId: receipt.pageId, revision: receipt.revision, identity: expectedIdentity,
			readbacks, rateTraffic, exactSameOwnerAndMedia: true
		};
		assertRestoredReadback( restored, receipt );
		fs.writeFileSync( path.join( host.temp, 'layers-provider-restored-readback.json' ), JSON.stringify( restored, null, 2 ) + '\n',
			{ flag: 'wx', mode: 0o600 } );
	} finally { await browser.close(); await native.client.dispose(); }
}

verify().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message ); process.exitCode = 1;
} );
