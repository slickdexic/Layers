/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { chromium } = require( 'playwright' );
const { assertHost } = require( './provision-hosted-provider-sites' );
const { apiClient, hostedIdentity, ownerWitness, mediaWitness } = require( '../helpers/hosted-provider-site' );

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
		await page.addInitScript( () => {
			window.values = {};
			const paint = CanvasRenderingContext2D.prototype.fillText;
			CanvasRenderingContext2D.prototype.fillText = function ( text, ...args ) {
				const zone = this.canvas.closest( '#pump-in,#pump-out,#manual,.layers-lightbox-overlay' );
				if ( zone ) { ( window.values[ zone.id || 'large' ] ??= [] ).push( text ); }
				return paint.call( this, text, ...args );
			};
		} );
		const readbacks = [];
		for ( const phase of [ 'first', 'repeat', 'fresh' ] ) {
			if ( phase === 'fresh' ) {
				const result = await native.api( { action: 'purge', titles: receipt.owner }, true );
				assert( Object.hasOwn( result.purge[ 0 ], 'purged' ) );
			}
			await page.goto( site + '/index.php?title=' + encodeURIComponent( receipt.owner ) );
			assert.equal( await page.evaluate( () => mw.config.get( 'wgRevisionId' ) ), receipt.revision );
			for ( const id of [ 'pump-in', 'pump-out', 'manual' ] ) {
				await page.locator( '#' + id ).scrollIntoViewIfNeeded();
				await page.waitForFunction( key => window.values[ key ]?.length >= 2, id );
			}
			await page.locator( '#manual canvas' ).first().hover();
			await page.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
			await page.waitForFunction( () => window.values.large?.length >= 2 );
			const paints = await page.evaluate( () => Object.fromEntries( Object.entries( window.values )
				.map( ( [ key, words ] ) => [ key, [ ...new Set( words ) ].sort() ] ) ) );
			assert.deepEqual( paints, { 'pump-in': [ '12 bar', '51 psi' ], 'pump-out': [ '26 psi', '8 bar' ],
				manual: [ '12 bar', '34 psi' ], large: [ '12 bar', '34 psi' ] } );
			await page.locator( '.layers-lightbox-page-next' ).click();
			await page.waitForFunction( () => window.values.large.includes( '8 bar' ) );
			readbacks.push( { phase, paints } );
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
