/* eslint-env node */
'use strict';

const { expect } = require( '@playwright/test' );

/**
 * Identify one exact native first-Save occurrence before scrolling or interacting.
 * A neighbouring upload, saved set or PDF page must never satisfy this check.
 *
 * @param {Object} scope Playwright page or scoped locator
 * @param {Object} expected Owner, revision, file, layer set and optional PDF page
 * @return {Promise<Object>} The uniquely matched native image locator
 */
async function mediaCreationImage( scope, { pageId, revid, file, label, pdfPage } ) {
	const kind = pdfPage ? 'pdf' : 'image';
	const identity = [ pageId, revid, kind, 'File:' + file, label.toLowerCase() ];
	if ( pdfPage ) {
		identity.push( pdfPage );
	}
	const nodes = scope.locator( 'img.layers-creation-image[data-layers-creation]' );
	const ids = await nodes.evaluateAll( images => images.map( image => {
		const raw = image.getAttribute( 'data-layers-creation' );
		const parts = JSON.parse( raw );
		parts[ 3 ] = parts[ 3 ].replace( /_/g, ' ' );
		return { parts, selector: CSS.escape( raw ) };
	} ) );
	const matches = ids.filter( candidate => JSON.stringify( candidate.parts ) === JSON.stringify( identity ) );
	expect( matches, 'unique first-Save target ' + JSON.stringify( identity ) ).toHaveLength( 1 );
	// Reidentify the exact marker, even if a private rendition replaces its native image.
	const image = scope.locator( 'img.layers-creation-image[data-layers-creation=' + matches[ 0 ].selector + ']' );
	await expect( image ).toHaveCount( 1 );
	return image;
}

/** Scroll the exact current occurrence without retaining a replaceable image handle. */
async function scrollCreationImage( image ) {
	await expect.poll( async () => {
		const count = await image.evaluateAll( nodes => {
			// A private rendition can briefly replace the already verified exact marker.
			// Resolve uniqueness and scroll the connected DOM node within this single task.
			if ( nodes.length !== 1 ) { return nodes.length; }
			if ( !nodes[ 0 ].isConnected ) { return 0; }
			nodes[ 0 ].scrollIntoView( { block: 'nearest', inline: 'nearest', behavior: 'instant' } );
			return 1;
		} );
		// Only an absent marker may be awaited. Multiple matches fail immediately.
		expect( count, 'duplicate first-Save target before scroll' ).toBeLessThanOrEqual( 1 );
		return count;
	}, { timeout: 5000, message: 'unique connected first-Save target before scroll' } ).toBe( 1 );
}

/** Reveal the Edit layers control belonging to a uniquely verified occurrence. */
async function mediaCreationControl( page, expected ) {
	const image = await mediaCreationImage( page, expected );
	// Exact private media is admitted when its native occurrence enters the viewport.
	await scrollCreationImage( image );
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

module.exports = { openMediaCreation, mediaCreationControl, mediaCreationImage, scrollCreationImage };
