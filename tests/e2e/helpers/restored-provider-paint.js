/* eslint-env node, browser */
'use strict';

const assert = require( 'node:assert/strict' );

const inline = [ 'pump-in', 'pump-out', 'manual' ];
const selectors = Object.fromEntries( inline.map( id => [ id,
	'#' + id + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' ] ) );
selectors.large = '.layers-lightbox-overlay.layers-lightbox-visible canvas.layers-viewer-canvas';
const expected = { 'pump-in': [ '12 bar', '51 psi' ], 'pump-out': [ '26 psi', '8 bar' ],
	manual: [ '12 bar', '34 psi' ], large: [ '12 bar', '34 psi' ] };

/** Fixed synthetic-stage diagnostics. Report only approved test words and other word counts. */
async function observeFailure( page ) {
	try {
		return await page.evaluate( ( { selectors: targets, knownWords } ) => ( {
			pageId: window.mw?.config?.get( 'wgArticleId' ), revision: window.mw?.config?.get( 'wgRevisionId' ),
			currentRevision: window.mw?.config?.get( 'wgCurRevisionId' ),
			paints: Object.fromEntries( Object.entries( targets ).map( ( [ id, selector ] ) => {
				const words = window.layersFinalCanvasText?.( selector ) || [];
				const known = words.filter( word => knownWords.includes( word ) ).sort();
				return [ id, { canvases: document.querySelectorAll( selector ).length,
					known, other: words.length - known.length } ];
			} ) )
		} ), { selectors, knownWords: [ ...new Set( Object.values( expected ).flat() ) ] } );
	} catch { return { available: false }; }
}

/** Observe the exact final connected reader canvases on each genuine current native visit. */
async function verifyRestoredProviderPaint( page, { article, phase, owner, pageId, revision } ) {
	let stage = 'ordinary current navigation';
	try {
		const navigation = await page.goto( article );
		const nativeDocumentStatus = navigation?.status();
		assert( nativeDocumentStatus === 200 || ( phase !== 'first' && nativeDocumentStatus === 304 ),
			'Expected the ordinary native article response' );
		stage = 'native current document';
		assert.deepEqual( await page.evaluate( () => ( { owner: mw.config.get( 'wgPageName' ),
			pageId: mw.config.get( 'wgArticleId' ), revision: mw.config.get( 'wgRevisionId' ),
			currentRevision: mw.config.get( 'wgCurRevisionId' ), action: mw.config.get( 'wgAction' ) } ) ),
		{ owner: owner.replaceAll( ' ', '_' ), pageId, revision, currentRevision: revision, action: 'view' } );
		for ( const id of inline ) {
			stage = 'inline ' + id;
			await page.locator( '#' + id ).scrollIntoViewIfNeeded();
			await page.waitForFunction( selector => window.layersFinalCanvasText( selector ).length >= 2, selectors[ id ] );
		}
		stage = 'open full-size PDF';
		await page.locator( '#manual canvas' ).first().hover();
		await page.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
		stage = 'full-size PDF page 1 paint';
		await page.waitForFunction( selector => window.layersFinalCanvasText( selector ).length >= 2, selectors.large );
		stage = 'exact inline and full-size page 1 words';
		const paints = await page.evaluate( targets => Object.fromEntries( Object.entries( targets )
			.map( ( [ id, selector ] ) => [ id, window.layersFinalCanvasText( selector ).sort() ] ) ), selectors );
		assert.deepEqual( paints, expected );
		stage = 'full-size PDF next page';
		await page.locator( '.layers-lightbox-page-next' ).click();
		await page.waitForFunction( selector => window.layersFinalCanvasText( selector ).includes( '8 bar' ), selectors.large );
		return { phase, paints, nativeDocumentStatus };
	} catch ( error ) {
		const proof = await observeFailure( page );
		const category = error instanceof assert.AssertionError ? 'assertion failed' :
			error.name === 'TimeoutError' ? 'timed out' : 'operation failed';
		throw new Error( 'Restored provider ' + phase + ' / ' + stage + ': ' + category +
			'\nCurrent final-canvas witness: ' + JSON.stringify( proof ), { cause: error } );
	}
}

function assertSavedRestoredDelivery( stage ) {
	// The exact pinned private GET/HEAD handlers intentionally deliver full-body HTTP200 only.
	// A browser may subsequently cancel already painted response work; retain that flag as evidence.
	assert( stage.every( record => [ 'GET', 'HEAD' ].includes( record.method ) && record.status === 200 && typeof record.failed === 'boolean' ),
		'Incomplete native saved-source delivery' );
	// Legacy current images and PDF previews may use verified native renditions instead of REST.
	// At least one actual saved-source GET proves this visit exercised the allowance being paced.
	assert( stage.some( record => record.method === 'GET' ), 'Expected actual saved-source delivery' );
}

/** Reconcile the retained successful visits and their actual saved-source allowance receipts. */
function assertRestoredReadback( restored, retained ) {
	assert.equal( restored.pageId, retained.pageId );
	assert.equal( restored.revision, retained.revision );
	assert.equal( restored.owner, retained.owner );
	assert.deepEqual( restored.readbacks.map( item => item.phase ), [ 'first', 'repeat', 'fresh' ] );
	let issued = 0;
	const ranges = [];
	const checkState = state => assert( Number.isSafeInteger( state.issued ) && state.issued >= 0 &&
		state.pending === 0 && state.refused === 0 && state.dropped === 0 );
	for ( const item of restored.readbacks ) {
		assert( item.nativeDocumentStatus === 200 || ( item.phase !== 'first' && item.nativeDocumentStatus === 304 ) );
		assert.deepEqual( item.paints, expected );
		const window = item.rateWindow;
		assert( window.nativeHeadExact === true && window.pageId === retained.pageId && window.revision === retained.revision &&
			Number.isSafeInteger( window.waiting ) && window.waiting >= 60000 && window.waiting <= 61000 &&
			Number.isSafeInteger( window.elapsed ) && window.elapsed >= window.waiting );
		checkState( window.beforeWindow ); checkState( window.afterWindow ); checkState( window.afterRead );
		assert.equal( window.beforeWindow.issued, issued );
		assert.deepEqual( window.beforeWindow, window.afterWindow );
		assert( window.afterRead.issued > issued );
		ranges.push( [ issued, window.afterRead.issued ] );
		issued = window.afterRead.issued;
	}
	const traffic = restored.rateTraffic;
	assert.equal( traffic.scope, 'hosted provider browser requests' );
	assert.equal( traffic.dropped, 0 );
	assert( Array.isArray( traffic.observations ) && traffic.observations.length <= 256 );
	const saved = traffic.observations.filter( record => [ 'image', 'pdf', 'legacy-source' ].includes( record.route ) );
	assert.equal( saved.length, issued );
	for ( const [ start, end ] of ranges ) {
		assertSavedRestoredDelivery( saved.slice( start, end ) );
	}
	const counts = {};
	for ( const record of traffic.observations ) {
		const key = [ record.document, record.method, record.route, record.status ?? 'no-response', record.apiOutcome ?? 'none' ].join( '|' );
		counts[ key ] = ( counts[ key ] || 0 ) + 1;
	}
	assert.deepEqual( traffic.counts, counts );
}

module.exports = { verifyRestoredProviderPaint, assertRestoredReadback, assertSavedRestoredDelivery };
