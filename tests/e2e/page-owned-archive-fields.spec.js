/* eslint-env node */
/* global BigInt */
/** M4.4 · SEC-2, HIST-6, FEAT-9. Only use synthetic accounts on a disposable localhost wiki. */
'use strict';

const { test, expect } = require( '@playwright/test' );
const { setup, base, verifyFieldFixture } = require( './helpers/page-owned-fields' );
const { installFinalCanvasText } = require( './helpers/final-canvas-text' );
const { generateMultipagePdf } = require( './fixtures/seed-migration-fixtures' );
const { hostedMode, hostedIdentity, verifyRights } = require( './helpers/hosted-provider-site' );

test.afterEach( verifyFieldFixture );

test.skip( !base || process.env.LAYERS_E2E_DISPOSABLE !== '1' ||
	!process.env.LAYERS_TEST_ARCHIVE_USER || !process.env.LAYERS_TEST_ARCHIVE_PASSWORD,
	'Requires a separate archive operator on a disposable M4 field site' );
test.use( { viewport: { width: 1540, height: 1024 } } );

async function archiveOperator( context ) {
	if ( hostedMode() ) { await hostedIdentity( context.request, base, 'archive' ); }
	const request = async ( args, post = false ) => {
		const params = { format: 'json', formatversion: 2, ...args };
		const response = post ?
			await context.request.post( base + '/api.php', { form: params, maxRedirects: 0 } ) :
			await context.request.get( base + '/api.php', { params, maxRedirects: 0 } );
		const result = await response.json();
		expect( result.error?.code ).toBeUndefined();
		return result;
	};
	const login = await request( { action: 'query', meta: 'tokens', type: 'login' } );
	const signed = await request( { action: 'login', lgtoken: login.query.tokens.logintoken,
		lgname: process.env.LAYERS_TEST_ARCHIVE_USER, lgpassword: process.env.LAYERS_TEST_ARCHIVE_PASSWORD }, true );
	expect( signed.login.result ).toBe( 'Success' );
	const info = ( await request( { action: 'query', meta: 'userinfo|tokens', uiprop: 'rights' } ) ).query;
	expect( info.userinfo.rights ).toEqual( expect.arrayContaining( [ 'deleterevision', 'reupload' ] ) );
	if ( hostedMode() ) {
		expect( info.userinfo.name ).toBe( process.env.LAYERS_TEST_ARCHIVE_USER );
		expect( info.userinfo.name ).not.toBe( process.env.LAYERS_FIELD_TEST_USER );
		verifyRights( info.userinfo, [ 'read', 'upload', 'deleterevision', 'reupload' ], [ 'editlayers', 'layers-admin', 'noratelimit' ] );
	}
	return { request, token: info.tokens.csrftoken };
}

// Replace only the unique PDF just uploaded by setup. The archive ID is the time of
// replacement, which can differ from the timestamp stored in the original pin.
async function replacePdf( operator, pdf, pin ) {
	expect( pdf ).toMatch( /^LayersM44[a-f0-9]{12}Guide\.pdf$/ );
	const { request, token } = await archiveOperator( operator );
	const file = 'File:' + pdf;
	const versions = async () => ( await request( { action: 'query', titles: file, prop: 'imageinfo',
		iiprop: 'timestamp|sha1|archivename', iilimit: 3 } ) ).query.pages[ 0 ].imageinfo;
	const initial = await versions();
	expect( initial ).toHaveLength( 1 );
	expect( pin.fileTitle ).toBe( file );
	expect( pin.timestamp ).toBe( initial[ 0 ].timestamp.replace( /\D/g, '' ) );
	expect( pin.sha1 ).toBe( BigInt( '0x' + initial[ 0 ].sha1 ).toString( 36 ).padStart( 31, '0' ) );
	const pages = [ 'Replacement ', 'Replacement page two ' ].map( prefix =>
		( { width: 800, height: 600, label: prefix + pdf } ) );
	const upload = await operator.request.post( base + '/api.php', {
		multipart: { action: 'upload', filename: pdf, token, format: 'json', ignorewarnings: 1,
			file: { name: pdf, mimeType: 'application/pdf', buffer: generateMultipagePdf( pages ) } },
		maxRedirects: 0
	} );
	expect( ( await upload.json() ).upload?.result ).toBe( 'Success' );
	const after = await versions();
	expect( after ).toHaveLength( 2 );
	expect( after[ 1 ] ).toMatchObject( initial[ 0 ] );
	expect( after[ 0 ].sha1 ).not.toBe( initial[ 0 ].sha1 );
	const [ id, name ] = after[ 1 ].archivename.split( '!' );
	expect( name ).toBe( pdf );
	expect( id ).toMatch( /^\d{14}$/ );
	return async hidden => {
		const result = await request( { action: 'revisiondelete', type: 'oldimage', target: file,
			ids: id, token, [ hidden ? 'hide' : 'show' ]: 'content', reason: 'Synthetic Layers visibility test' }, true );
		expect( result.revisiondelete.items[ 0 ].status ).toBe( 'Success' );
		const now = await versions();
		expect( !!now[ 1 ].filehidden ).toBe( hidden );
		expect( now[ 0 ].sha1 ).toBe( after[ 0 ].sha1 );
		if ( !hidden ) {
			expect( now[ 1 ] ).toEqual( after[ 1 ] );
		}
	};
}

test( 'archived PDF visibility changes during Print preserve native fields and sibling media', async ( { page, browser }, testInfo ) => {
	const { api, owner, article, current, pdf, open, turn, place, publish } = await setup( page );
	test.setTimeout( 140000 );
	await open( 'A' );
	await place( '12 bar' );
	await publish();
	await open( 'Guide', 1 );
	await place( '12 bar' );
	await turn( 2, [] );
	await place( '8 bar' );
	const surfaces = await publish();
	const revid = current();
	const slots = async () => ( await api( { action: 'query', titles: owner, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|content' } ) ).query.pages[ 0 ].revisions[ 0 ];
	const before = await slots();
	expect( before.revid ).toBe( revid );
	const operator = await browser.newContext();
	const reader = await browser.newPage( { viewport: { width: 1540, height: 1024 } } );
	reader.setDefaultTimeout( 15000 );
	try {
		const setHidden = await replacePdf( operator, pdf, surfaces.find( s => s.kind === 'pdf' ).source );
		await reader.addInitScript( installFinalCanvasText );
		await reader.addInitScript( () => {
			window.words = {};
			window.prints = [];
			const draw = CanvasRenderingContext2D.prototype.fillText;
			CanvasRenderingContext2D.prototype.fillText = function ( value, ...args ) {
				const zone = this.canvas.closest( '#pump-in, #manual, .layers-lightbox-overlay' );
				if ( zone && value.endsWith( ' bar' ) ) {
					window.words[ zone.id || 'large' ] = value;
				}
				return draw.call( this, value, ...args );
			};
			const append = Node.prototype.appendChild;
			Node.prototype.appendChild = function ( node ) {
				const result = append.call( this, node );
				if ( node.classList?.contains( 'layers-print-frame' ) ) {
					node.contentWindow.print = () => {
						window.prints.push( node.contentDocument.images.length );
					};
				}
				return result;
			};
		} );
		await reader.goto( article );
		await reader.locator( '#manual canvas' ).first().hover();
		await reader.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
		await reader.waitForFunction( () => window.words.large === '12 bar' );
		await reader.locator( '.layers-lightbox-page-next' ).click();
		await reader.waitForFunction( () => window.words.large === '8 bar' );
		const reads = [];
		let changed = false;
		const readDuringPrint = async route => {
			if ( new URL( route.request().url() ).searchParams.get( 'action' ) !== 'layersread' ) {
				return route.continue();
			}
			const response = await route.fetch();
			reads.push( ( await response.json() ).error?.code || 'allowed' );
			if ( reads.length === 1 ) {
				changed = true;
				await setHidden( true );
			}
			await route.fulfill( { response } );
		};
		await reader.route( '**/api.php?*', readDuringPrint );
		try {
			const print = reader.locator( '.layers-lightbox-print' );
			await print.click();
			await expect.poll( () => reads, { timeout: 20000 } ).toEqual( [ 'allowed', 'layers-revision-unavailable' ] );
			await expect( reader.locator( '.layers-lightbox-error' ) ).toHaveText( 'This Layers revision is unavailable.' );
			await expect( print ).toHaveCount( 0 );
			await expect( reader.locator( '.layers-lightbox-image-wrapper img, .layers-lightbox-image-wrapper canvas' ) ).toHaveCount( 0 );
			const close = reader.getByRole( 'button', { name: 'Close', exact: true } );
			await expect( close ).toBeFocused();
			expect( await reader.evaluate( () => window.prints ) ).toEqual( [] );
			await expect( reader.locator( '.layers-print-frame' ) ).toHaveCount( 0 );
			await reader.unroute( '**/api.php?*', readDuringPrint );
			await close.click();
			await expect( reader.locator( '.layers-lightbox-overlay' ) ).toHaveCount( 0 );
			await page.goto( article );
			await expect( page.locator( '#pump-in .layers-viewer-overlay-btn--edit' ) ).toBeAttached();
			await expect( page.locator( '#manual canvas, #manual .layers-viewer-overlay-btn' ) ).toHaveCount( 0 );
			// Reparse the same owner after core has purged the archived thumbnails.
			// Ordinary current-version embeds can still render, with no Layers actions on the hidden pin.
			await api( { action: 'purge', titles: owner }, true );
			await page.reload();
			await page.locator( '#backup img' ).first().scrollIntoViewIfNeeded();
			await expect( page.locator( '#pump-in .layers-viewer-overlay-btn--edit' ) ).toBeAttached();
			await expect( page.locator( '#manual canvas, #manual .layers-viewer-overlay-btn' ) ).toHaveCount( 0 );
			await expect.poll( () => page.locator( '#manual img, #backup img' )
				.evaluateAll( images => images.filter( image => image.naturalWidth > 0 ).length ) ).toBe( 2 );
			await page.screenshot( { path: testInfo.outputPath( 'hidden.png' ), fullPage: true } );
		} finally {
			if ( changed ) {
				await setHidden( false );
			}
		}
		// A static upload directory may have lost the ordinary thumbnails on restore.
		// Require recovery on the first reload, without purging the restored article.
		const thumbnails = [];
		reader.on( 'response', response => {
			if ( response.url().includes( pdf ) && response.request().resourceType() === 'image' ) {
				thumbnails.push( [ response.status(), response.url() ] );
			}
		} );
		await reader.reload();
		await reader.locator( '#backup img' ).first().scrollIntoViewIfNeeded();
		const measure = () => reader.locator( '#manual img, #backup img' ).evaluateAll( images =>
			images.map( image => ( { width: image.naturalWidth, complete: image.complete } ) ) );
		// Once the pinned PDF loads, Layers may replace the first image with a canvas.
		await expect.poll( async () => ( await measure() ).every( image => image.complete ) ).toBe( true );
		const warm = await measure();
		expect( warm.some( image => !image.width ) ).toBe( false );
		for ( const id of [ 'pump-in', 'manual' ] ) {
			await reader.locator( '#' + id ).scrollIntoViewIfNeeded();
			await expect.poll( () => reader.evaluate( key => window.layersFinalCanvasText(
				'#' + key + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' )
				.filter( word => word.endsWith( ' bar' ) ), id ) ).toEqual( [ '12 bar' ] );
		}
		await reader.locator( '#backup img' ).first().scrollIntoViewIfNeeded();
		await expect( reader.locator( '#manual canvas' ) ).toBeVisible();
		await expect.poll( () => reader.locator( '#backup img' ).evaluate( image => image.naturalWidth ) ).toBeGreaterThan( 0 );
		// The revoked viewer has no reusable source or export session. Open the freshly authorized reader.
		await reader.locator( '#manual canvas' ).first().hover();
		await reader.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
		await reader.waitForFunction( () => window.words.large === '12 bar' );
		await reader.locator( '.layers-lightbox-page-next' ).click();
		await reader.waitForFunction( () => window.words.large === '8 bar' );
		const print = reader.locator( '.layers-lightbox-print' );
		await expect( print ).toBeEnabled();
		await print.click();
		await expect.poll( () => reader.evaluate( () => window.prints ) ).toEqual( [ 2 ] );
		await reader.getByRole( 'button', { name: 'Close', exact: true } ).click();
		await expect( reader.locator( '.layers-lightbox-overlay' ) ).toHaveCount( 0 );
		const record = testInfo.outputPath( 'restored-thumbnails.json' );
		require( 'fs' ).writeFileSync( record, JSON.stringify( { warm, final: await measure(), thumbnails } ) );
		await reader.screenshot( { path: testInfo.outputPath( 'restored.png' ), fullPage: true } );
		expect( await slots() ).toEqual( before );
		expect( ( await api( { action: 'layersread', owner, revid } ) ).layersread.snapshot.surfaces ).toEqual( surfaces );
	} finally {
		await reader.close();
		await operator.close();
	}
} );
