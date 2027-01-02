/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { chromium } = require( 'playwright' );
const { assertHost } = require( './provision-hosted-provider-sites' );
const { apiClient, hostedIdentity, ownerWitness, mediaWitness } = require( '../helpers/hosted-provider-site' );
const { installFinalCanvasText } = require( '../helpers/final-canvas-text' );
const { verifyRestoredProviderPaint } = require( '../helpers/restored-provider-paint' );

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
		await hostedIdentity( native.client, site, 'both', expectedIdentity );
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
		for ( const phase of [ 'first', 'repeat', 'fresh' ] ) {
			if ( phase === 'fresh' ) {
				const result = await native.api( { action: 'purge', titles: receipt.owner }, true );
				assert( Object.hasOwn( result.purge[ 0 ], 'purged' ), 'Restored provider fresh / native purge refused' );
			}
			readbacks.push( await verifyRestoredProviderPaint( page, { article, phase, owner: receipt.owner,
				pageId: receipt.pageId, revision: receipt.revision } ) );
		}
		assert.deepEqual( errors, [] );
		assert.deepEqual( await ownerWitness( native.api, receipt.owner ), before );
		for ( const file of receipt.readback.media ) { assert.deepEqual( await mediaWitness( native.api, site, file.filename ), file ); }
		fs.writeFileSync( path.join( host.temp, 'layers-provider-restored-readback.json' ), JSON.stringify( {
			commit: process.env.GITHUB_SHA, owner: receipt.owner, revision: receipt.revision, identity: expectedIdentity,
			readbacks, exactSameOwnerAndMedia: true
		}, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
	} finally { await browser.close(); await native.client.dispose(); }
}

verify().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message ); process.exitCode = 1;
} );
