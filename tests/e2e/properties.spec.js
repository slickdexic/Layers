/* eslint-env node */
/**
 * Layers Editor - Property Panel E2E Tests
 *
 * Tests the property panel for layer inspection and manipulation.
 * Verifies that selecting a layer shows the correct properties panel,
 * and that editing property values updates the layer.
 *
 * Requires a running MediaWiki instance with the Layers extension installed.
 *
 * Usage:
 *   MW_SERVER=http://localhost:8080 MW_USERNAME=Admin MW_PASSWORD=admin123 \
 *     npx playwright test tests/e2e/properties.spec.js
 */

const { test, expect } = require( '@playwright/test' );
const { LayersEditorPage, getAcceptanceConfig } = require( './fixtures' );

const config = getAcceptanceConfig();
const hasServer = Boolean( process.env.MW_SERVER || config?.base );
const describeEditor = hasServer ? test.describe : test.describe.skip;

describeEditor( 'Property Panel', () => {
	let editorPage;

	test.beforeEach( async ( { page } ) => {
		editorPage = new LayersEditorPage( page );
		await editorPage.login();
		await editorPage.openEditor();
	} );

	describeEditor( 'Panel Visibility', () => {
		test( 'no properties panel when nothing selected', async ( { page } ) => {
			// Click empty area to deselect
			await editorPage.clickCanvas( 10, 10 );
			await page.waitForTimeout( 300 );

			const form = await page.$( editorPage.selectors.propertiesForm );
			expect( form ).toBeNull();
		} );

		test( 'properties panel appears when rectangle selected', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle' );

			const form = await page.$( editorPage.selectors.propertiesForm );
			expect( form ).not.toBeNull();
		} );

		test( 'properties panel appears when circle selected', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'circle' );

			const form = await page.$( editorPage.selectors.propertiesForm );
			expect( form ).not.toBeNull();
		} );

		test( 'properties panel disappears on deselect', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle' );

			// Verify panel is shown
			let form = await page.$( editorPage.selectors.propertiesForm );
			expect( form ).not.toBeNull();

			// The known empty canvas corner is outside the newly created rectangle.
			await editorPage.clickCanvas( 10, 10 );
			await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'selectedLayerIds' ) ) ).toEqual( [] );
			await page.waitForTimeout( 300 );

			form = await page.$( editorPage.selectors.propertiesForm );
			expect( form ).toBeNull();
		} );
	} );

	describeEditor( 'Rectangle Properties', () => {
		test.beforeEach( async () => {
			await editorPage.createAndSelectLayer( 'rectangle' );
		} );

		test( 'has Transform section with position and dimensions', async ( { page } ) => {
			// Check for Transform section header
			const transformHeader = await page.$( '.property-section-header--transform' );
			expect( transformHeader ).not.toBeNull();

			// Width and height inputs should exist
			const width = await page.$( '[data-prop="width"]' );
			const height = await page.$( '[data-prop="height"]' );
			expect( width ).not.toBeNull();
			expect( height ).not.toBeNull();
		} );

		test( 'has position inputs', async ( { page } ) => {
			const xInput = await page.$( '[data-prop="x"]' );
			const yInput = await page.$( '[data-prop="y"]' );
			expect( xInput ).not.toBeNull();
			expect( yInput ).not.toBeNull();
		} );

		test( 'has rotation input', async ( { page } ) => {
			const rotation = await page.$( '[data-prop="rotation"]' );
			expect( rotation ).not.toBeNull();
		} );

		test( 'has Appearance section', async ( { page } ) => {
			const appearanceHeader = await page.$( '.property-section-header--appearance' );
			expect( appearanceHeader ).not.toBeNull();
		} );

		test( 'has Effects section with opacity', async ( { page } ) => {
			const effectsHeader = await page.$( '.property-section-header--effects' );
			expect( effectsHeader ).not.toBeNull();
		} );

		test( 'can change width value', async ( { page } ) => {
			const widthInput = await page.$( '[data-prop="width"]' );
			expect( widthInput ).not.toBeNull();

			// Clear and set new width
			await widthInput.fill( '300' );
			await widthInput.press( 'Tab' );
			await page.waitForTimeout( 300 );

			await expect( page.locator( '[data-prop="width"]' ) ).toHaveValue( '300' );
			await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].width ) ).toBe( 300 );
		} );

		test( 'can change height value', async ( { page } ) => {
			const heightInput = await page.$( '[data-prop="height"]' );
			expect( heightInput ).not.toBeNull();

			await heightInput.fill( '200' );
			await heightInput.press( 'Tab' );
			await page.waitForTimeout( 300 );

			await expect( page.locator( '[data-prop="height"]' ) ).toHaveValue( '200' );
			await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].height ) ).toBe( 200 );
		} );

		test( 'has corner radius for rectangles', async ( { page } ) => {
			const cornerRadius = await page.$( '[data-prop="cornerRadius"]' );
			expect( cornerRadius ).not.toBeNull();
		} );
	} );

	describeEditor( 'Circle Properties', () => {
		test( 'has radius input instead of width/height', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'circle' );

			const radius = await page.$( '[data-prop="radius"]' );
			expect( radius ).not.toBeNull();
		} );
	} );

	describeEditor( 'Ellipse Properties', () => {
		test( 'has width and height inputs', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'ellipse' );

			const width = await page.$( '[data-prop="width"]' );
			const height = await page.$( '[data-prop="height"]' );
			expect( width ).not.toBeNull();
			expect( height ).not.toBeNull();
		} );
	} );

	describeEditor( 'Arrow Properties', () => {
		test( 'has endpoint inputs instead of position', async ( { page } ) => {
			await editorPage.selectTool( 'arrow' );
			await editorPage.drawOnCanvas( 50, 50, 250, 200 );
			await page.waitForTimeout( 300 );
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 125 );
			await page.waitForTimeout( 300 );

			const x1 = await page.$( '[data-prop="x1"]' );
			const y1 = await page.$( '[data-prop="y1"]' );
			const x2 = await page.$( '[data-prop="x2"]' );
			const y2 = await page.$( '[data-prop="y2"]' );
			expect( x1 ).not.toBeNull();
			expect( y1 ).not.toBeNull();
			expect( x2 ).not.toBeNull();
			expect( y2 ).not.toBeNull();
		} );
	} );

	describeEditor( 'Polygon Properties', () => {
		test( 'has sides input', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'polygon' );

			const sides = await page.$( '[data-prop="sides"]' );
			expect( sides ).not.toBeNull();
		} );
	} );

	describeEditor( 'Star Properties', () => {
		test( 'has points input', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'star' );

			const points = await page.$( '[data-prop="points"]' );
			expect( points ).not.toBeNull();
		} );
	} );

	describeEditor( 'Property Value Changes', () => {
		test( 'changing position X updates layer', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle' );

			const xInput = await page.$( '[data-prop="x"]' );
			expect( xInput ).not.toBeNull();

			// Set a specific position
			await xInput.fill( '50' );
			await xInput.press( 'Tab' );
			await page.waitForTimeout( 300 );

			await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].x ) ).toBe( 50 );
			await editorPage.clickCanvas( 10, 10 );
			await expect( page.locator( editorPage.selectors.propertiesForm ) ).toHaveCount( 0 );
			await page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).click();
			await expect( page.locator( '[data-prop="x"]' ) ).toHaveValue( '50' );
		} );

		test( 'changing rotation updates layer', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle' );

			const rotInput = await page.$( '[data-prop="rotation"]' );
			expect( rotInput ).not.toBeNull();

			await rotInput.fill( '45' );
			await rotInput.press( 'Tab' );
			await page.waitForTimeout( 300 );

			const val = await rotInput.inputValue();
			expect( parseFloat( val ) ).toBe( 45 );
		} );

		test( 'property changes are undoable', async ( { page } ) => {
			await editorPage.createAndSelectLayer( 'rectangle' );

			const widthInput = page.locator( '[data-prop="width"]' );
			const grab = page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' );
			const snapshot = () => page.evaluate( () => {
				const editor = window.layersEditorInstance;
				const layers = editor.stateManager.get( 'layers' );
				return { layer: layers.length === 1 ? layers[ 0 ] : null, index: editor.historyManager.historyIndex,
					steps: editor.historyManager.history.length, pending: Boolean( editor._updateLayerSaveTimer ) };
			} );
			const initial = await snapshot();
			expect( initial.layer ).not.toBeNull();

			// Undo through the editor immediately after committing the property field.
			await widthInput.fill( '400' );
			await widthInput.press( 'Tab' );
			await expect.poll( async () => ( await snapshot() ).layer?.width ).toBe( 400 );
			await grab.click();
			await editorPage.undo();
			await expect.poll( snapshot ).toMatchObject( { layer: initial.layer, index: initial.index,
				steps: initial.steps + 1, pending: false } );
			// Neither the field debounce nor the editor debounce may recreate the undone edit.
			await page.waitForTimeout( 550 );
			expect( await snapshot() ).toMatchObject( { layer: initial.layer, index: initial.index,
				steps: initial.steps + 1, pending: false } );
			await editorPage.redo();
			await expect.poll( snapshot ).toMatchObject( { layer: { ...initial.layer, width: 400 },
				index: initial.index + 1, steps: initial.steps + 1, pending: false } );

			// Exercise a settled checkpoint as well, observing history instead of sleeping.
			await grab.click();
			await expect.poll( async () => parseFloat( await editorPage.getPropertyValue( 'width' ) ) ).toBe( 400 );
			await widthInput.fill( '350' );
			await widthInput.press( 'Tab' );
			await expect.poll( snapshot ).toMatchObject( { layer: { ...initial.layer, width: 350 },
				index: initial.index + 2, steps: initial.steps + 2, pending: false } );
			await grab.click();
			await editorPage.undo();
			await expect.poll( snapshot ).toMatchObject( { layer: { ...initial.layer, width: 400 },
				index: initial.index + 1, steps: initial.steps + 2, pending: false } );
			await editorPage.redo();
			await expect.poll( snapshot ).toMatchObject( { layer: { ...initial.layer, width: 350 },
				index: initial.index + 2, steps: initial.steps + 2, pending: false } );
		} );
	} );

	describeEditor( 'Effects Section', () => {
		test.beforeEach( async () => {
			await editorPage.createAndSelectLayer( 'rectangle' );
		} );

		test( 'has blend mode select', async ( { page } ) => {
			// Blend mode is a <select> element in the Effects section
			const blendSelect = await page.$( '.layer-properties-form select' );
			expect( blendSelect ).not.toBeNull();
		} );

		test( 'has drop shadow checkbox', async ( { page } ) => {
			await expect( page.getByRole( 'checkbox', { name: 'Shadow', exact: true } ) ).toBeVisible();
		} );

		test( 'enabling shadow shows shadow controls', async ( { page } ) => {
			const shadowCheckbox = page.getByRole( 'checkbox', { name: 'Shadow', exact: true } );
			await expect( shadowCheckbox ).not.toBeChecked();
			await shadowCheckbox.check();
			await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].shadow ) ).toBe( true );
			await expect( page.getByRole( 'spinbutton', { name: 'Shadow Blur', exact: true } ) ).toBeVisible();
			await expect( page.getByRole( 'spinbutton', { name: 'Shadow Offset X', exact: true } ) ).toBeVisible();
			await expect( page.getByRole( 'spinbutton', { name: 'Shadow Offset Y', exact: true } ) ).toBeVisible();
		} );
	} );

	describeEditor( 'Multiple Layer Types', () => {
		test( 'switching selection updates properties panel', async ( { page } ) => {
			// Create rectangle
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 50, 150, 150, 250 );
			await page.waitForTimeout( 300 );

			// Create circle
			await editorPage.selectTool( 'circle' );
			await editorPage.drawOnCanvas( 200, 200, 300, 300 );
			await page.waitForTimeout( 300 );

			// Select rectangle via layer panel
			const rectItem = page.locator( '.layer-item:has-text("Rectangle") .layer-grab-area' );
			await expect( rectItem ).toHaveCount( 1 );
			await rectItem.click();
			await page.waitForTimeout( 300 );

			// Rectangle has width input
			const widthInput = await page.$( '[data-prop="width"]' );
			expect( widthInput ).not.toBeNull();

			// Select circle via layer panel
			const circleItem = page.locator( '.layer-item:has-text("Circle") .layer-grab-area' );
			await expect( circleItem ).toHaveCount( 1 );
			await circleItem.click();
			await page.waitForTimeout( 300 );

			// Circle has radius input
			const radiusInput = await page.$( '[data-prop="radius"]' );
			expect( radiusInput ).not.toBeNull();
		} );
	} );
} );
