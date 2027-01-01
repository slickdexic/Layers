/* eslint-env node */
'use strict';

const { expect } = require( '@playwright/test' );

/**
 * Reveal the first-Save control belonging to one exact file occurrence.
 * A neighbouring upload, saved set or PDF page must never satisfy this check.
 *
 * @param {Object} page Playwright page
 * @param {Object} expected Owner, revision, file, layer set and optional PDF page
 * @return {Promise<Object>} The mounted Edit layers button
 */
async function mediaCreationControl( page, { pageId, revid, file, label, pdfPage } ) {
	const kind = pdfPage ? 'pdf' : 'image';
	const identity = [ pageId, revid, kind, 'File:' + file, label.toLowerCase() ];
	if ( pdfPage ) {
		identity.push( pdfPage );
	}
	const nodes = page.locator( 'img.layers-creation-image[data-layers-creation]' );
	const ids = await nodes.evaluateAll( ( images ) => images.map( ( image ) => {
		const parts = JSON.parse( image.dataset.layersCreation );
		parts[ 3 ] = parts[ 3 ].replace( /_/g, ' ' );
		return parts;
	} ) );
	const matches = ids.flatMap( ( parts, index ) =>
		JSON.stringify( parts ) === JSON.stringify( identity ) ? [ index ] : [] );
	expect( matches, 'unique first-Save target ' + JSON.stringify( identity ) ).toHaveLength( 1 );
	const image = nodes.nth( matches[ 0 ] );
	// Native linked thumbnails keep their link and layer actions in separate DOM branches.
	// Locate the exact mounted media wrapper, not the image's immediate parent link.
	const host = image.locator( 'xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " layers-bound-controls ")][1]' );
	const edit = host.locator( ':scope > .layers-viewer-overlay > .layers-viewer-overlay-btn--edit' );
	// Hovering before the viewer mounts misses its mouseenter listener.
	await expect( edit ).toBeAttached();
	await page.mouse.move( 0, 0 );
	await image.hover();
	await expect( edit ).toBeVisible();
	return edit;
}

/** Open the editor for the exact creation occurrence and verify its initial state. */
async function openMediaCreation( page, expected ) {
	const { label, pdfPage } = expected;
	const edit = await mediaCreationControl( page, expected );
	await edit.click();
	await expect( page.locator( '.layers-canvas' ) ).toBeVisible();
	if ( pdfPage ) {
		const nav = page.locator( '.page-nav-group' );
		await expect( nav ).toBeVisible();
		await expect( nav.locator( '.toolbar-page-display' ) ).toContainText( 'Page ' + pdfPage + ' / ' );
		if ( pdfPage > 1 ) {
			await expect( nav.locator( '.page-prev-button' ) ).toBeEnabled();
		}
	} else {
		// A visible canvas can precede the owner session and its layer set label.
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: ' + label );
	}
}

module.exports = { openMediaCreation, mediaCreationControl };
