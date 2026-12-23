/* eslint-env node */
/** FEAT-8, UI-8/10. Exercise real browser hit testing without editing a wiki page. */
const { test, expect } = require( '@playwright/test' );
const { wikiScriptBase } = require( './fixtures' );

test( 'a linked diagram keeps the original file action inside a polygon notch (#69)', async ( { page, baseURL } ) => {
	await page.goto( wikiScriptBase( baseURL ) + '/index.php?title=Special:Version' );
	await page.waitForFunction( () => !!window.mw?.loader?.using );
	await page.evaluate( async () => {
		await mw.loader.using( 'ext.layers.history' );
		const host = document.createElement( 'div' );
		host.id = 'diagram-test';
		host.style.cssText = 'position:fixed;top:30px;left:20px;width:600px;z-index:9999;background:white';
		host.innerHTML = '<a href="#file"><div><figure style="position:relative;margin:0">' +
			'<canvas width="600" height="300" style="width:100%;display:block"></canvas></figure></div></a>';
		document.body.appendChild( host );
		const canvas = host.querySelector( 'canvas' );
		const points = [ [ 60, 50 ], [ 270, 50 ], [ 270, 250 ], [ 60, 250 ], [ 160, 150 ] ]
			.map( ( [ x, y ] ) => ( { x, y } ) );
		const layers = [
			{ id: 'valve', type: 'path', freeform: true, closed: true, points,
				hoverText: 'Inspect', link: '#valve' },
			{ id: 'tank', type: 'rectangle', x: 400, y: 50, width: 100, height: 200, link: '#tank' }
		];
		const context = canvas.getContext( '2d' );
		for ( const { x, y } of points ) {
			context.lineTo( x, y );
		}
		context.fill();
		context.fillRect( 400, 50, 100, 200 );
		const targets = layers.map( ( { id, link } ) => ( { id, href: link } ) );
		window.diagramLinks = new window.Layers.Viewer.PageOwnedInlineLinks( canvas, { layers }, targets );
	} );

	const diagram = page.locator( '#diagram-test' );
	const valve = diagram.locator( 'a[href="#valve"]' );
	await expect( valve ).toHaveAttribute( 'title', 'Inspect\n#valve' );
	for ( const width of [ 600, 300 ] ) {
		await diagram.evaluate( ( node, pixels ) => {
			node.style.width = pixels + 'px';
		}, width );
		const box = await diagram.locator( 'canvas' ).boundingBox();
		for ( const [ x, hash ] of [ [ 210, '#valve' ], [ 110, '#file' ], [ 450, '#tank' ] ] ) {
			await page.mouse.click( box.x + x * box.width / 600, box.y + box.height / 2 );
			await expect.poll( () => new URL( page.url() ).hash ).toBe( hash );
		}
	}

	await page.mouse.move( 1, 1 );
	await diagram.locator( 'a[href="#file"]' ).focus();
	await page.keyboard.press( 'Tab' );
	await expect( valve ).toBeFocused();
	await expect( diagram.locator( '.layers-inline-destination' ) ).toContainText( '#valve' );
	await page.keyboard.press( 'Enter' );
	await expect( page ).toHaveURL( /#valve$/ );
	await page.evaluate( () => window.diagramLinks.dispose() );
	await expect( diagram.locator( 'a' ) ).toHaveCount( 1 );
	await expect( diagram.locator( 'a[href="#file"] canvas' ) ).toBeVisible();
} );
