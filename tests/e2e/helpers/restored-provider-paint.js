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
		await page.goto( article );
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
		return { phase, paints };
	} catch ( error ) {
		const proof = await observeFailure( page );
		const category = error instanceof assert.AssertionError ? 'assertion failed' :
			error.name === 'TimeoutError' ? 'timed out' : 'operation failed';
		throw new Error( 'Restored provider ' + phase + ' / ' + stage + ': ' + category +
			'\nCurrent final-canvas witness: ' + JSON.stringify( proof ), { cause: error } );
	}
}

module.exports = { verifyRestoredProviderPaint };
