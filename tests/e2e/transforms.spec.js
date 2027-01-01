/* eslint-env node */
/**
 * Layers Editor - Transform Operations E2E Tests
 *
 * Tests layer transform operations: drag-move, resize, rotation,
 * multi-select transforms, and alignment.
 *
 * Requires a running MediaWiki instance with the Layers extension installed.
 *
 * Usage:
 *   MW_SERVER=http://localhost:8080 MW_USERNAME=Admin MW_PASSWORD=admin123 \
 *     npx playwright test tests/e2e/transforms.spec.js
 */

const { test, expect } = require( '@playwright/test' );
const { LayersEditorPage, getAcceptanceConfig } = require( './fixtures' );

const config = getAcceptanceConfig();
const hasServer = Boolean( process.env.MW_SERVER || config?.base );
const describeEditor = hasServer ? test.describe : test.describe.skip;

describeEditor( 'Transform Operations', () => {
	let editorPage;

	test.beforeEach( async ( { page } ) => {
		editorPage = new LayersEditorPage( page );
		await editorPage.login();
		await editorPage.openEditor();
	} );

	describeEditor( 'Layer Drag-Move', () => {
		test( 'can drag a layer to a new position', async ( { page } ) => {
			// Create rectangle at known position
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			// Read original position from property panel
			const xBefore = await editorPage.getPropertyValue( 'x' );
			const yBefore = await editorPage.getPropertyValue( 'y' );
			expect( xBefore ).not.toBeNull();
			expect( yBefore ).not.toBeNull();

			// Drag the layer 100px right and 50px down
			await editorPage.dragOnCanvas( 150, 150, 250, 200 );
			await page.waitForTimeout( 300 );

			// Re-select to refresh properties
			await editorPage.clickCanvas( 250, 200 );
			await page.waitForTimeout( 300 );

			const xAfter = await editorPage.getPropertyValue( 'x' );
			const yAfter = await editorPage.getPropertyValue( 'y' );

			expect( xAfter ).not.toBeNull();
			expect( yAfter ).not.toBeNull();
			expect( Number( xAfter ) ).toBeGreaterThan( Number( xBefore ) );
			expect( Number( yAfter ) ).toBeGreaterThan( Number( yBefore ) );
		} );

		test( 'drag-move is undoable', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			const xBefore = await editorPage.getPropertyValue( 'x' );
			expect( xBefore ).not.toBeNull();
			const sourceId = await page.locator( '.layer-item:not(.background-layer-item)' ).getAttribute( 'data-layer-id' );

			// Drag layer
			await editorPage.dragOnCanvas( 150, 150, 300, 150 );
			await page.waitForTimeout( 300 );

			await expect.poll( async () => Number( await editorPage.getPropertyValue( 'x' ) ) ).toBeGreaterThan( Number( xBefore ) );
			// Undo
			await editorPage.undo();
			await page.waitForTimeout( 500 );

			await page.locator( `.layer-item[data-layer-id="${ sourceId }"] .layer-grab-area` ).click();
			await expect.poll( async () => parseFloat( await editorPage.getPropertyValue( 'x' ) ) ).toBeCloseTo( parseFloat( xBefore ), 0 );
		} );
	} );

	describeEditor( 'Property-Based Transforms', () => {
		test( 'can set exact position via property inputs', async () => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			// Set exact X position
			await editorPage.setPropertyValue( 'x', '50' );
			await editorPage.setPropertyValue( 'y', '75' );

			// Re-read values
			const xVal = await editorPage.getPropertyValue( 'x' );
			const yVal = await editorPage.getPropertyValue( 'y' );
			expect( parseFloat( xVal ) ).toBeCloseTo( 50, 0 );
			expect( parseFloat( yVal ) ).toBeCloseTo( 75, 0 );
		} );

		test( 'can set exact dimensions via property inputs', async () => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			await editorPage.setPropertyValue( 'width', '300' );
			await editorPage.setPropertyValue( 'height', '150' );

			const wVal = await editorPage.getPropertyValue( 'width' );
			const hVal = await editorPage.getPropertyValue( 'height' );
			expect( parseFloat( wVal ) ).toBeCloseTo( 300, 0 );
			expect( parseFloat( hVal ) ).toBeCloseTo( 150, 0 );
		} );

		test( 'can set rotation via property input', async () => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			await editorPage.setPropertyValue( 'rotation', '90' );

			const rotVal = await editorPage.getPropertyValue( 'rotation' );
			expect( parseFloat( rotVal ) ).toBe( 90 );
		} );

		test( 'can set circle radius via property input', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'circle', 150, 150, 250, 250 );

			const radiusInput = await page.$( '[data-prop="radius"]' );
			expect( radiusInput ).not.toBeNull();

			await radiusInput.fill( '80' );
			await radiusInput.press( 'Tab' );
			await page.waitForTimeout( 300 );

			const val = await radiusInput.inputValue();
			expect( parseFloat( val ) ).toBeCloseTo( 80, 0 );
		} );
	} );

	describeEditor( 'Arrow Endpoint Transforms', () => {
		test( 'can move arrow endpoints via properties', async ( { page } ) => {
			const arrow = await editorPage.createAndSelectArrow();
			const current = () => page.evaluate( id => window.layersEditorInstance.stateManager.get( 'layers' )
				.find( item => item.id === id ), arrow.id );

			const endpoints = { x1: Math.round( arrow.x1 ) + 11, y1: Math.round( arrow.y1 ) + 17,
				x2: Math.round( arrow.x2 ) + 29, y2: Math.round( arrow.y2 ) + 31 };
			for ( const [ property, value ] of Object.entries( endpoints ) ) {
				expect( arrow[ property ] ).not.toBe( value );
				const input = page.locator( '[data-prop="' + property + '"]' );
				await expect( input ).toBeVisible();
				await input.fill( String( value ) );
				await input.press( 'Tab' );
				await expect( input ).toHaveValue( String( value ) );
				await expect.poll( async () => ( await current() )?.[ property ] ).toBe( value );
			}
			await expect.poll( current ).toMatchObject( { id: arrow.id, ...endpoints } );
		} );
	} );

	describeEditor( 'Multi-Layer Selection', () => {
		test( 'Ctrl+A selects all layers', async ( { page } ) => {
			// Create two layers
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 50, 50, 150, 150 );
			await page.waitForTimeout( 200 );

			await editorPage.selectTool( 'circle' );
			await editorPage.drawOnCanvas( 200, 200, 300, 300 );
			await page.waitForTimeout( 200 );

			// Focus canvas
			await editorPage.clickCanvas( 10, 10 );
			await page.waitForTimeout( 100 );

			// Select all
			await page.keyboard.press( 'Control+a' );
			await page.waitForTimeout( 300 );

			// Both layers should be selected in the layer panel
			const selectedLayers = await page.$$( '.layer-item.selected, .layer-item[aria-selected="true"]' );
			expect( selectedLayers.length ).toBeGreaterThanOrEqual( 2 );
		} );

		test( 'Ctrl+click adds to selection', async ( { page } ) => {
			// Create two layers
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 50, 50, 150, 150 );
			await page.waitForTimeout( 200 );

			await editorPage.selectTool( 'circle' );
			await editorPage.drawOnCanvas( 250, 250, 350, 350 );
			await page.waitForTimeout( 200 );

			// Select first layer
			const rectItem = page.locator( '.layer-item:has-text("Rectangle")' ).first();
			await rectItem.click();
			await page.waitForTimeout( 200 );

			// Ctrl+click second layer
			const circleItem = page.locator( '.layer-item:has-text("Circle")' ).first();
			await circleItem.click( { modifiers: [ 'Control' ] } );
			await page.waitForTimeout( 300 );

			// Both should be selected
			const selectedLayers = await page.$$( '.layer-item.selected, .layer-item[aria-selected="true"]' );
			expect( selectedLayers.length ).toBeGreaterThanOrEqual( 2 );
		} );
	} );

	describeEditor( 'Keyboard Nudge', () => {
		test( 'arrow keys nudge selected layer', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle', 200, 200, 300, 300 );

			const xBefore = await editorPage.getPropertyValue( 'x' );

			// Focus canvas for keyboard input
			await editorPage.clickCanvas( 250, 250 );
			await page.waitForTimeout( 200 );

			// Nudge right
			await page.keyboard.press( 'ArrowRight' );
			await page.waitForTimeout( 300 );

			// Re-select to refresh
			await editorPage.clickCanvas( 251, 250 );
			await page.waitForTimeout( 300 );

			expect( xBefore ).not.toBeNull();
			await expect.poll( async () => parseFloat( await editorPage.getPropertyValue( 'x' ) ) ).toBeCloseTo( parseFloat( xBefore ) + 1, 0 );
		} );
	} );

	describeEditor( 'Layer Duplication Transform', () => {
		test( 'duplicated layer has offset position', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			const xBefore = await editorPage.getPropertyValue( 'x' );
			const countBefore = await editorPage.getLayerCount();

			// Duplicate
			await page.keyboard.press( 'Control+d' );
			await page.waitForTimeout( 500 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore + 1 );

			// The duplicated layer should be auto-selected
			expect( xBefore ).not.toBeNull();
			await expect.poll( async () => parseFloat( await editorPage.getPropertyValue( 'x' ) ) ).toBeGreaterThan( parseFloat( xBefore ) );
		} );
	} );

	describeEditor( 'Copy-Paste Transform', () => {
		test( 'pasted layer appears at offset position', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle', 100, 100, 200, 200 );

			const countBefore = await editorPage.getLayerCount();
			const before = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ] );
			expect( before.type ).toBe( 'rectangle' );

			// Copy
			await page.keyboard.press( 'Control+c' );
			await page.waitForTimeout( 200 );

			// Paste
			await page.keyboard.press( 'Control+v' );
			await page.waitForTimeout( 500 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore + 1 );
			const pasted = await page.evaluate( id => window.layersEditorInstance.stateManager.get( 'layers' ).find( item => item.id !== id ), before.id );
			expect( pasted ).toMatchObject( { type: before.type, width: before.width, height: before.height } );
			expect( pasted.x ).toBeGreaterThan( before.x );
		} );
	} );

	describeEditor( 'Z-Order Transforms', () => {
		test( 'Alt+ArrowUp moves a rectangle above an overlapping circle', async ( { page } ) => {
			const rows = page.locator( '.layer-item:not(.background-layer-item)' );
			const order = () => rows.evaluateAll( items => items.map( item => item.dataset.layerId ) );
			const initial = await order();
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 100, 100, 200, 200 );
			await expect( rows ).toHaveCount( initial.length + 1 );
			const [ rectangle ] = await order();
			await editorPage.selectTool( 'circle' );
			await editorPage.drawOnCanvas( 190, 190, 235, 235 );
			await expect( rows ).toHaveCount( initial.length + 2 );
			const [ circle ] = await order();
			expect( await order() ).toEqual( [ circle, rectangle, ...initial ] );

			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 120, 120 );
			await page.keyboard.press( 'Alt+ArrowUp' );
			await expect.poll( order ).toEqual( [ rectangle, circle, ...initial ] );
		} );
	} );
} );
