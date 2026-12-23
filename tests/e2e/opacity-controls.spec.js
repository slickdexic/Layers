/* eslint-env node */
/** UI-2/3/5. Exercise the real editor controls and stylesheet without a wiki account. */
const { test, expect } = require( '@playwright/test' );
const path = require( 'path' );

test.beforeEach( async ( { page } ) => {
	const editor = path.resolve( __dirname, '../../resources/ext.layers.editor' );
	// Match the standards-mode document and reset that Vector supplies.
	await page.setContent( '<!doctype html><style>input { margin: 0; }</style>' +
		'<form class="layer-properties-form"></form><div class="background-layer-item"></div>' );
	await page.addStyleTag( { path: path.join( editor, 'editor-fixed.css' ) } );
	for ( const script of [ 'PropertiesForm.js', 'BackgroundLayerController.js' ] ) {
		await page.addScriptTag( { path: path.join( editor, 'ui', script ) } );
	}
	await page.evaluate( () => {
		const { PropertiesForm, BackgroundLayerController } = window.Layers.UI;
		const background = new BackgroundLayerController();
		document.querySelector( '.background-layer-item' ).appendChild( background.createOpacityControl( background.msg ) );
		PropertiesForm.addSliderInput( {
			label: 'Layer Opacity', value: 100, onChange: () => {}
		}, 'sample', document.querySelector( 'form' ) );
	} );
} );

for ( const dir of [ 'ltr', 'rtl' ] ) {
	test( 'Opacity number owns both edges in ' + dir, async ( { page } ) => {
		await page.evaluate( direction => {
			document.documentElement.dir = direction;
		}, dir );
		const number = page.locator( '.compact-number' );
		const range = page.locator( '.compact-range' );
		const n = await number.boundingBox();
		const r = await range.boundingBox();
		const y = n.y + n.height / 2;
		const right = Math.max( n.x, r.x );
		const left = Math.min( n.x + n.width, r.x + r.width );
		expect( right - left ).toBeCloseTo( 8 );
		for ( const x of [ n.x + 3, n.x + n.width - 3 ] ) {
			await range.focus();
			await page.mouse.click( x, y );
			await expect( number ).toBeFocused();
			await expect( number ).toHaveValue( '100' );
		}
		await page.mouse.click( ( left + right ) / 2, y );
		await expect( range ).toHaveValue( '100' );
		await range.press( 'Home' );
		await expect( number ).toHaveValue( '0' );
		await range.press( 'End' );
		await expect( number ).toHaveValue( '100' );
	} );
}

test( 'Background percentage follows explicit and automatic dark themes', async ( { page } ) => {
	const label = page.locator( '.background-opacity-label' );
	await expect( label ).toHaveText( '100%' );
	await expect( label ).toHaveCSS( 'color', 'rgb(102, 102, 102)' );
	await page.emulateMedia( { colorScheme: 'dark' } );
	for ( const theme of [ 'night', 'os' ] ) {
		await page.evaluate( mode => {
			document.documentElement.className = 'skin-theme-clientpref-' + mode;
		}, theme );
		await expect( label ).toHaveCSS( 'color', 'rgb(234, 236, 240)' );
	}
	await page.emulateMedia( { colorScheme: 'light' } );
	await expect( label ).toHaveCSS( 'color', 'rgb(102, 102, 102)' );
} );
