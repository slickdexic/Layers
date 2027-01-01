/* eslint-env node */
/* global axe */
/** HIST-5, TYPES-3. The retained confirmation route for an old foreign slide reference. */
const { test, expect } = require( '@playwright/test' );
const { copyFixture } = require( './helpers/copy-fixture' );
const { diagnoseFreshness } = require( './helpers/reader-freshness-diagnostics' );
const { observeHistoryNavigation } = require( './helpers/history-navigation-witness' );

test( 'copy another page’s drawing into a page from its embed (HIST-5, TYPES-3)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const fixture = await copyFixture( context, page, 'copy' );
	const { owner, pageId, article, base, initial, marker, migrated, sourcePage, sourceRevision, surface,
		prettyOwner, publish, accept, unchanged, preview, confirm, revision } = fixture;
	let watcher;
	try {
		// Historical syntax only. A migrated wiki must write a bare name when copying it.
		const prefix = marker + '\n\n== Copy probe — slide ==\n';
		const expected = `{{#Slide:${ sourcePage }:Welcome Slide}}`;
		const baseline = { ...initial.surfaces[ 0 ], label: 'Copy probe baseline' };
		await publish( { ...initial, surfaces: [ baseline ] }, prefix + expected, 'J91 foreign slide reference' );
		await page.goto( article );
		await page.waitForLoadState( 'networkidle' );
		await expect( page.locator( '.layers-bound-slide canvas, .layers-viewer-overlay-btn--edit' ) ).toHaveCount( 0 );
		await expect( page.locator( '.layers-page-copy-link' ) ).toHaveCount( 0 );

		// This compatibility route is independent of the current editor picker (J100).
		const fields = { pageid: pageId, revid: revision(), start: Buffer.byteLength( prefix ),
			expected, sourcerev: sourceRevision };
		const url = base + '/index.php?' + new URLSearchParams( { title: 'Special:CopyLayersDrawing', ...fields } );
		await page.goto( url );
		await preview( fields, surface.label );
		// Wait for MediaWiki's Codex form CSS before measuring the controls.
		await page.waitForLoadState( 'networkidle' );
		await page.addScriptTag( { path: require.resolve( 'axe-core' ) } );
		const violations = await page.evaluate( async () => {
			const report = await axe.run( '.mw-htmlform', {
				runOnly: { type: 'tag', values: [ 'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa' ] }
			} );
			return report.violations.filter( v => [ 'critical', 'serious' ].includes( v.impact ) ).map( v => v.id );
		} );
		expect( violations ).toEqual( [] );
		const cancel = page.getByRole( 'button', { name: 'Cancel', exact: true } );
		await expect( cancel ).toBeVisible();
		await cancel.click();
		await expect( page.locator( '#firstHeading' ) ).toHaveText( prettyOwner );
		await unchanged();

		await page.goto( url );
		await preview( fields, surface.label );
		const localText = prefix + ( migrated ? '{{#Slide:Welcome Slide}}' : `{{#Slide:${ pageId }:Welcome Slide}}` );
		const history = { base, owner, pageId, key: 'copy' };
		watcher = await observeHistoryNavigation( page, history );
		const copied = await confirm( fields, surface.label, 'J91 copy', localText );
		const copy = copied.surfaces[ 1 ];
		const binding = `v1:${ pageId }:${ copy.id }`;
		const host = page.locator( `.layers-bound-slide[data-layers-binding="${ binding }"][data-layers-revision="${ revision() }"]` );
		const canvas = host.locator( 'canvas' );
		try {
			await expect( canvas ).toBeVisible();
		} catch ( error ) {
			const proof = await watcher.finish();
			await diagnoseFreshness( page, proof.navigation, { revisionId: revision(), history, network: proof.network } );
			throw error;
		}
		await watcher.finish();
		if ( process.env.LAYERS_E2E_DISPOSABLE === '1' ) {
			// A visible but blank canvas must not qualify the copied text.
			await expect.poll( () => canvas.evaluate( node => {
				const pixels = node.getContext( '2d' ).getImageData( 20, 20, 380, 100 ).data;
				return pixels.some( ( v, i ) => i % 4 === 0 && v < 50 && pixels[ i + 3 ] > 128 );
			} ) ).toBe( true );
		}
		await expect( page.locator( '.layers-page-copy-link' ) ).toHaveCount( 0 );
		const edit = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( edit ).toBeAttached();
		await host.hover();
		await expect( edit ).toBeVisible();
		await edit.click();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		expect( page.url().startsWith( base + '/index.php?' ) ).toBe( true );
		expect( await page.evaluate( () => mw.config.get( 'wgLayersEditorInit' ).pageOwned ) ).toMatchObject( {
			owner, pageId, revisionId: revision(), surfaceId: copy.id, readOnly: false
		} );
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: Welcome Slide' );
		const original = copy.layers[ 0 ];
		await page.locator( `.layer-item[data-layer-id="${ original.id }"] .layer-grab-area` ).click();
		await page.evaluate( () => document.activeElement.blur() );
		await page.keyboard.press( 'ArrowDown' );
		await page.waitForFunction( y => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].y === y,
			original.y + 1 );
		const pending = page.waitForResponse( response => response.url().startsWith( base + '/api.php' ) &&
			( response.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const { layerspublish } = await ( await pending ).json();
		expect( layerspublish?.result ).toBe( 'Success' );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
		const moved = await accept( layerspublish.revid, localText, {
			...copied, surfaces: [ baseline, expect.objectContaining( {
				id: copy.id, kind: 'slide', label: copy.label,
				layers: [ expect.objectContaining( { id: original.id, text: original.text, y: original.y + 1 } ),
					...copy.layers.slice( 1 ) ]
			} ) ]
		} );
		expect( moved.surfaces[ 1 ].layers ).not.toEqual( surface.layers );
	} finally {
		await watcher?.finish();
		await fixture.finish();
	}
} );
