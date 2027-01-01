/* eslint-env node */
/** HIST-5, TYPES-3 and S4. Copying a named image layer set from the editor's picker. */
const { test, expect } = require( '@playwright/test' );
const { copyFixture } = require( './helpers/copy-fixture' );

test( 'copy drawing from editor list of other pages (HIST-5, TYPES-3, S4)', async ( { page, context, browser } ) => {
	test.setTimeout( 240000 );
	const fixture = await copyFixture( context, page, 'picker' );
	const { owner, pageId, article, base, marker, sourcePage, sourceRevision, surface, prettySource,
		prettyOwner, publish, unchanged, preview, submit, confirm, revision } = fixture;
	const button = page.getByRole( 'button', { name: 'Copy from another page', exact: true } );
	const dialog = page.locator( '.layers-page-copy-dialog' );
	const search = dialog.locator( '.layers-page-copy-search' );
	const results = dialog.locator( '.layers-page-copy-results li' );
	const openPicker = async () => {
		await page.goto( base + '/index.php?' + new URLSearchParams( {
			title: 'Special:EditLayersPage', owner, revid: revision(), surface: 'presentation'
		} ) );
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
		expect( await page.evaluate( () => mw.config.get( 'wgLayersEditorInit' ).pageOwned ) ).toMatchObject( {
			owner, pageId, revisionId: revision(), surfaceId: 'presentation'
		} );
		await button.click();
		await expect( dialog ).toBeVisible();
		await expect( search ).toBeFocused();
		await expect( results.first() ).toBeVisible();
	};
	const select = async ( name ) => {
		await search.fill( prettySource );
		const sourceFile = surface.source.fileTitle.replace( /^File:/, '' ).replaceAll( '_', ' ' );
		const link = dialog.getByRole( 'link', {
			name: `anatomy (image “${ sourceFile }”) (from ${ prettySource })`, exact: true
		} );
		await expect( link ).toBeVisible();
		const url = new URL( await link.getAttribute( 'href' ), base );
		const fields = { pageid: pageId, sourcepage: sourcePage, sourcesurface: surface.id, sourcerev: sourceRevision };
		expect( url.origin + url.pathname ).toBe( base + '/index.php' );
		expect( url.searchParams.get( 'title' ) ).toBe( 'Special:CopyLayersDrawing' );
		for ( const [ field, value ] of Object.entries( fields ) ) {
			expect( url.searchParams.get( field ) ).toBe( String( value ) );
		}
		const selection = { ...fields, revid: revision() };
		await link.click();
		await preview( selection, name );
		return { selection, url };
	};

	try {
		await openPicker();
		for ( const text of await results.allInnerTexts() ) {
			expect( text ).not.toContain( prettyOwner );
		}
		const count = await dialog.locator( 'input, a[href], button' ).count();
		expect( count ).toBeGreaterThan( 2 );
		for ( let i = 0; i < count + 2; i++ ) {
			await page.keyboard.press( 'Tab' );
			expect( await dialog.evaluate( node => node.contains( document.activeElement ) ) ).toBe( true );
		}
		const prefix = prettySource.slice( 0, -2 );
		await search.fill( prefix );
		await expect.poll( async () => {
			const items = await results.allInnerTexts();
			return items.length > 0 && items.every( text => text.includes( prefix ) );
		} ).toBe( true );
		// An exact query for this page must also be empty, even if it fell outside the default ten.
		for ( const query of [ prettyOwner, 'NonexistentQueryXYZ999' ] ) {
			const pending = page.waitForResponse( response => {
				const url = new URL( response.url() );
				return url.origin + url.pathname === base + '/api.php' &&
					url.searchParams.get( 'action' ) === 'layersdrawings' && url.searchParams.get( 'search' ) === query;
			} );
			await search.fill( query );
			expect( ( await ( await pending ).json() ).layersdrawings.pages ).toEqual( [] );
			await expect( results ).toHaveCount( 0 );
			await expect( dialog.locator( '.layers-page-copy-status' ) ).toContainText( 'No layer sets found.' );
		}
		await page.keyboard.press( 'Escape' );
		await expect( dialog ).toHaveCount( 0 );
		await expect( button ).toBeFocused();
		await button.click();
		await expect( search ).toBeFocused();
		const first = await select( 'anatomy' );
		const copied = await confirm( first.selection, 'anatomy', 'J100', marker );
		expect( copied.surfaces[ 1 ].layers[ 0 ].text ).toBe( 'Fixture A anatomy' );
		await openPicker();
		const second = await select( 'anatomy 2' );
		const both = await confirm( second.selection, 'anatomy 2', 'J100 second', marker );
		expect( both.surfaces.map( s => s.label ) ).toEqual( [ 'Welcome Slide', 'anatomy', 'anatomy 2' ] );

		const embed = marker + '\n\n[[' + surface.source.fileTitle + '|layerset=anatomy]]';
		await publish( both, embed, 'J100 embed the first image copy' );
		await page.goto( article );
		expect( await page.evaluate( () => mw.config.get( 'wgRevisionId' ) ) ).toBe( revision() );
		const binding = `v1:${ pageId }:${ copied.surfaces[ 1 ].id }`;
		const canvas = page.locator( `.layers-bound-file-view[data-layers-binding="${ binding }"][data-layers-revision="${ revision() }"] canvas` );
		await expect( canvas ).toBeVisible();
		const ink = async ( top, height ) => canvas.evaluate( ( node, bounds ) => {
			const pixels = node.getContext( '2d' ).getImageData( 50, bounds.top, 100, bounds.height ).data;
			let black = 0;
			for ( let i = 0; i < pixels.length; i += 4 ) {
				if ( pixels[ i ] < 50 && pixels[ i + 1 ] < 50 && pixels[ i + 2 ] < 50 && pixels[ i + 3 ] > 128 ) {
					black++;
				}
			}
			return black;
		}, { top, height } );
		await expect.poll( () => ink( 35, 55 ) ).toBeGreaterThan( 50 );
		expect( await ink( 10, 21 ) ).toBe( 0 );

		// The picker URL pins the source. GET pins the then-current destination for the POST.
		await page.goto( first.url.href );
		await preview( { ...first.selection, revid: revision() }, 'anatomy 3' );
		await publish( both, embed + '\n<!-- concurrent edit -->', 'J100 edit after preview' );
		await submit.click();
		await expect( page.locator( '.cdx-message--error, .mw-message-box-error' ) )
			.toContainText( 'has changed since this confirmation was opened' );
		await unchanged();
		const anonymous = await browser.newContext();
		try {
			const result = await anonymous.request.get( base + '/api.php', { maxRedirects: 0, params: {
				action: 'layersdrawings', search: 'Layers', exclude: pageId, format: 'json', formatversion: '2'
			} } );
			expect( ( await result.json() ).error?.code ).toBe( 'permissiondenied' );
		} finally {
			await anonymous.close();
		}
	} finally {
		await fixture.finish();
	}
} );
