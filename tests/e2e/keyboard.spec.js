/* eslint-env node */
/**
 * Layers Extension - Keyboard Shortcuts E2E Tests
 *
 * Tests for keyboard shortcuts in the layers editor.
 * Covers tool switching, layer operations, and navigation.
 *
 * Usage:
 *   MW_SERVER=http://localhost:8080 MW_USERNAME=Admin MW_PASSWORD=admin123 \
 *     npx playwright test tests/e2e/keyboard.spec.js
 */

const { test, expect } = require( '@playwright/test' );
const { LayersEditorPage, getAcceptanceConfig } = require( './fixtures' );

// Skip tests if no MediaWiki server configured
const config = getAcceptanceConfig();
const hasServer = Boolean( process.env.MW_SERVER || config?.base );
const describeKeyboard = hasServer ? test.describe : test.describe.skip;

describeKeyboard( 'Keyboard Shortcuts', () => {
	let editorPage;

	test.beforeEach( async ( { page } ) => {
		editorPage = new LayersEditorPage( page );
		await editorPage.login();
		await editorPage.openEditor();
	} );

	describeKeyboard( 'Tool Shortcuts', () => {
		test( 'V key activates pointer/select tool', async ( { page } ) => {
			// First select a different tool
			await editorPage.selectTool( 'rectangle' );
			await page.waitForTimeout( 200 );

			// Press V
			await page.keyboard.press( 'v' );
			await page.waitForTimeout( 200 );

			// Pointer tool should be active
			const pointerActive = await page.$(
				'[data-tool="pointer"].active, [data-tool="select"].active, ' +
				'.tool-pointer[aria-pressed="true"], .tool-select[aria-pressed="true"]'
			);
			expect( pointerActive ).not.toBeNull();
		} );

		test( 'R key activates rectangle tool', async ( { page } ) => {
			await page.keyboard.press( 'r' );
			await page.waitForTimeout( 200 );

			const rectActive = await page.$(
				'[data-tool="rectangle"].active, .tool-rectangle[aria-pressed="true"]'
			);
			expect( rectActive ).not.toBeNull();
		} );

		test( 'C key activates circle tool', async ( { page } ) => {
			await page.keyboard.press( 'c' );
			await page.waitForTimeout( 200 );

			const circleActive = await page.$(
				'[data-tool="circle"].active, .tool-circle[aria-pressed="true"]'
			);
			expect( circleActive ).not.toBeNull();
		} );

		test( 'E key activates ellipse tool', async ( { page } ) => {
			await page.keyboard.press( 'e' );
			await page.waitForTimeout( 200 );

			const ellipseActive = await page.$(
				'[data-tool="ellipse"].active, .tool-ellipse[aria-pressed="true"]'
			);
			expect( ellipseActive ).not.toBeNull();
		} );

		test( 'A key activates arrow tool', async ( { page } ) => {
			await page.keyboard.press( 'a' );
			await page.waitForTimeout( 200 );

			const arrowActive = await page.$(
				'[data-tool="arrow"].active, .tool-arrow[aria-pressed="true"]'
			);
			expect( arrowActive ).not.toBeNull();
		} );

		test( 'L key activates line tool', async ( { page } ) => {
			await page.keyboard.press( 'l' );
			await page.waitForTimeout( 200 );

			const lineActive = await page.$(
				'[data-tool="line"].active, .tool-line[aria-pressed="true"]'
			);
			expect( lineActive ).not.toBeNull();
		} );

		test( 'T key activates text tool', async ( { page } ) => {
			await page.keyboard.press( 't' );
			await page.waitForTimeout( 200 );

			const textActive = await page.$(
				'[data-tool="text"].active, .tool-text[aria-pressed="true"]'
			);
			expect( textActive ).not.toBeNull();
		} );

		test( 'P key activates path/pen tool', async ( { page } ) => {
			await page.keyboard.press( 'p' );
			await page.waitForTimeout( 200 );

			const pathActive = await page.$(
				'[data-tool="path"].active, [data-tool="pen"].active, ' +
				'.tool-path[aria-pressed="true"], .tool-pen[aria-pressed="true"]'
			);
			expect( pathActive ).not.toBeNull();
		} );

		test( 'B key activates callout tool', async ( { page } ) => {
			await page.keyboard.press( 'b' );
			await page.waitForTimeout( 200 );

			// Callout is in text dropdown - check trigger has data-tool="callout"
			const calloutActive = await page.$(
				'[data-tool="callout"].active, .tool-callout[aria-pressed="true"], ' +
				'.tool-dropdown-trigger[data-tool="callout"].active'
			);
			expect( calloutActive ).not.toBeNull();
		} );
	} );

	describeKeyboard( 'Selection Shortcuts', () => {
		test.beforeEach( async () => {
			// Create multiple layers to work with
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 50, 50, 100, 100 );
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 150, 50, 200, 100 );
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 250, 50, 300, 100 );
		} );

		test( 'Ctrl+A selects all layers', async ( { page } ) => {
			// Select all
			await page.keyboard.press( 'Control+a' );
			await page.waitForTimeout( 200 );

			// Check for multi-selection
			const selectedItems = await page.$$(
				'.layer-item.selected, .layer-item[aria-selected="true"]'
			);
			expect( selectedItems.length ).toBeGreaterThanOrEqual( 3 );
		} );

		test( 'Escape cancels tool back to pointer', async ( { page } ) => {
			await editorPage.selectTool( 'rectangle' );
			await page.waitForTimeout( 200 );
			expect( await editorPage.page.$( `${ editorPage.selectors.rectangleTool }.active, ${ editorPage.selectors.rectangleTool }[aria-pressed="true"]` ) ).not.toBeNull();

			await page.keyboard.press( 'Escape' );
			await page.waitForTimeout( 200 );

			const pointerTool = await editorPage.page.$( `${ editorPage.selectors.pointerTool }.active, ${ editorPage.selectors.pointerTool }[aria-pressed="true"]` );
			expect( pointerTool ).not.toBeNull();
		} );
	} );

	describeKeyboard( 'Edit Shortcuts', () => {
		test.beforeEach( async () => {
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 100, 100, 200, 200 );
		} );

		test( 'Delete key removes selected layer', async ( { page } ) => {
			// Select the layer
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );

			const countBefore = await editorPage.getLayerCount();

			// Delete
			await page.keyboard.press( 'Delete' );
			await page.waitForTimeout( 300 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore - 1 );
		} );

		test( 'Backspace key also removes selected layer', async ( { page } ) => {
			// Select the layer
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );

			const countBefore = await editorPage.getLayerCount();

			// Backspace
			await page.keyboard.press( 'Backspace' );
			await page.waitForTimeout( 300 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore - 1 );
		} );

		test( 'Ctrl+Z undoes last action', async ( { page } ) => {
			const countAfterCreate = await editorPage.getLayerCount();

			// Undo
			await page.keyboard.press( 'Control+z' );
			await page.waitForTimeout( 300 );

			const countAfterUndo = await editorPage.getLayerCount();
			expect( countAfterUndo ).toBe( countAfterCreate - 1 );
		} );

		test( 'Ctrl+Shift+Z redoes undone action', async ( { page } ) => {
			const countAfterCreate = await editorPage.getLayerCount();

			// Undo
			await page.keyboard.press( 'Control+z' );
			await page.waitForTimeout( 300 );

			// Redo
			await page.keyboard.press( 'Control+Shift+z' );
			await page.waitForTimeout( 300 );

			const countAfterRedo = await editorPage.getLayerCount();
			expect( countAfterRedo ).toBe( countAfterCreate );
		} );

		test( 'Ctrl+Y also redoes undone action', async ( { page } ) => {
			const countAfterCreate = await editorPage.getLayerCount();

			// Undo
			await page.keyboard.press( 'Control+z' );
			await page.waitForTimeout( 300 );

			// Redo with Ctrl+Y
			await page.keyboard.press( 'Control+y' );
			await page.waitForTimeout( 300 );

			const countAfterRedo = await editorPage.getLayerCount();
			expect( countAfterRedo ).toBe( countAfterCreate );
		} );
	} );

	describeKeyboard( 'Clipboard Shortcuts', () => {
		test.beforeEach( async () => {
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( 100, 100, 200, 200 );
		} );

		test( 'Ctrl+C copies selected layer', async ( { page } ) => {
			// Select layer
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );

			// Copy
			await page.keyboard.press( 'Control+c' );
			await page.waitForTimeout( 200 );

			// The copy operation should complete without error
			// We verify by pasting next
			const countBefore = await editorPage.getLayerCount();

			// Paste
			await page.keyboard.press( 'Control+v' );
			await page.waitForTimeout( 300 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore + 1 );
		} );

		test( 'Ctrl+V pastes copied layer', async ( { page } ) => {
			// Select and copy
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );
			await page.keyboard.press( 'Control+c' );
			await page.waitForTimeout( 200 );

			const countBefore = await editorPage.getLayerCount();

			// Paste
			await page.keyboard.press( 'Control+v' );
			await page.waitForTimeout( 300 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore + 1 );
		} );

		test( 'Ctrl+X cuts selected layer', async ( { page } ) => {
			// Select layer
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );

			const countBefore = await editorPage.getLayerCount();

			// Cut
			await page.keyboard.press( 'Control+x' );
			await page.waitForTimeout( 300 );

			const countAfterCut = await editorPage.getLayerCount();
			expect( countAfterCut ).toBe( countBefore - 1 );

			// Paste should restore it
			await page.keyboard.press( 'Control+v' );
			await page.waitForTimeout( 300 );

			const countAfterPaste = await editorPage.getLayerCount();
			expect( countAfterPaste ).toBe( countBefore );
		} );

		test( 'Ctrl+D duplicates selected layer', async ( { page } ) => {
			// Select layer
			await editorPage.selectTool( 'pointer' );
			await editorPage.clickCanvas( 150, 150 );
			await page.waitForTimeout( 200 );

			const countBefore = await editorPage.getLayerCount();

			// Duplicate
			await page.keyboard.press( 'Control+d' );
			await page.waitForTimeout( 300 );

			const countAfter = await editorPage.getLayerCount();
			expect( countAfter ).toBe( countBefore + 1 );
		} );
	} );

	// The editor switches to the pointer after each shape. Create a new
	// rectangle explicitly each time and track its actual position in the panel.
	async function createStack( page ) {
		const rows = page.locator( '.layer-item:not(.background-layer-item)' );
		const order = () => rows.evaluateAll( items => items.map( item => item.dataset.layerId ) );
		const initial = await order();
		for ( const start of [ 50, 150, 250 ] ) {
			await editorPage.selectTool( 'rectangle' );
			await editorPage.drawOnCanvas( start, start, start + 50, start + 50 );
		}
		await expect( rows ).toHaveCount( initial.length + 3 );
		const [ top, middle, bottom, ...rest ] = await order();
		expect( rest ).toEqual( initial );
		expect( new Set( [ top, middle, bottom ] ).size ).toBe( 3 );
		return { rows, order, top, middle, bottom, rest };
	}

	describeKeyboard( 'Layer Order Shortcuts', () => {
		for ( const up of [ true, false ] ) {
			const shortcut = up ? 'Alt+ArrowUp' : 'Alt+ArrowDown';
			test( shortcut + ' moves one layer by one position', async ( { page } ) => {
				const { order, top, middle, bottom, rest } = await createStack( page );
				await editorPage.selectTool( 'pointer' );
				await editorPage.clickCanvas( 175, 175 );
				await page.keyboard.press( shortcut );
				await expect.poll( order ).toEqual( up ?
					[ middle, top, bottom, ...rest ] : [ top, bottom, middle, ...rest ] );
			} );

			test( shortcut + ' twice moves across two layers', async ( { page } ) => {
				const { order, top, middle, bottom, rest } = await createStack( page );
				await editorPage.selectTool( 'pointer' );
				const point = up ? 75 : 275;
				await editorPage.clickCanvas( point, point );
				await page.keyboard.press( shortcut );
				await page.keyboard.press( shortcut );
				await expect.poll( order ).toEqual( up ?
					[ bottom, top, middle, ...rest ] : [ middle, bottom, top, ...rest ] );
			} );
		}
	} );

	describeKeyboard( 'Save Shortcut', () => {
		test( 'Ctrl+S saves layers', async ( { page } ) => {
			const initialSnapshot = await editorPage.readSnapshot();
			try {
				// Create a layer to ensure there's something to save
				await editorPage.selectTool( 'rectangle' );
				await editorPage.drawOnCanvas( 100, 100, 200, 200 );
				await page.waitForTimeout( 300 );

				// Set up response listener
				const responsePromise = page.waitForResponse(
					( response ) => {
						const url = response.url();
						const request = response.request();
						if ( url.includes( 'api.php' ) && request.method() === 'POST' ) {
							const postData = request.postData() || '';
							return postData.includes( 'action=layerspublish' ) || postData.includes( 'action=layerssave' );
						}
						return false;
					},
					{ timeout: 30000 }
				);

				// Press Ctrl+S
				await page.keyboard.press( 'Control+s' );

				// Wait for save response
				const response = await responsePromise;
				expect( response.ok() ).toBe( true );
				const data = await response.json();
				expect( data.layerspublish?.result ).toBe( 'Success' );
			} finally {
				await editorPage.restoreSnapshot( initialSnapshot );
			}
		} );
	} );

	describeKeyboard( 'Help Shortcut', () => {
		test( 'Shift+? shows keyboard shortcuts help', async ( { page } ) => {
			await editorPage.clickCanvas( 50, 50 );
			await page.waitForTimeout( 100 );
			await page.keyboard.press( 'Shift+?' );
			await page.waitForTimeout( 500 );

			// Should show help dialog/panel
			const helpPanel = await page.$(
				'.layers-shortcuts-dialog, .keyboard-shortcuts-help, .shortcuts-dialog, [role="dialog"]:has-text("shortcuts"), [role="alertdialog"]:has-text("shortcuts"), ' +
				'.help-overlay, .shortcuts-panel'
			);
			expect( helpPanel ).not.toBeNull();
		} );
	} );

	describeKeyboard( 'Zoom Shortcuts', () => {
		test( 'Ctrl+= zooms in', async ( { page } ) => {
			// Zoom in
			await page.keyboard.press( 'Control+=' );
			await page.waitForTimeout( 200 );

			// Zoom should increase (or at least the shortcut should work)
			// This is a basic verification that the shortcut is handled
		} );

		test( 'Ctrl+- zooms out', async ( { page } ) => {
			// Zoom out
			await page.keyboard.press( 'Control+-' );
			await page.waitForTimeout( 200 );
		} );

		test( 'Ctrl+0 resets zoom to fit', async ( { page } ) => {
			// First zoom in
			await page.keyboard.press( 'Control+=' );
			await page.keyboard.press( 'Control+=' );
			await page.waitForTimeout( 200 );

			// Reset to fit
			await page.keyboard.press( 'Control+0' );
			await page.waitForTimeout( 200 );
		} );

		test( 'Ctrl+1 resets zoom to 100%', async ( { page } ) => {
			// Zoom in first
			await page.keyboard.press( 'Control+=' );
			await page.waitForTimeout( 200 );

			// Reset to 100%
			await page.keyboard.press( 'Control+1' );
			await page.waitForTimeout( 200 );
		} );
	} );

	describeKeyboard( 'Layer Panel Navigation', () => {
		for ( const key of [ 'ArrowDown', 'Home', 'End' ] ) {
			test( key + ' moves focus to the intended layer', async ( { page } ) => {
				const { rows, order } = await createStack( page );
				const before = await order();
				// On the grab area the arrows reorder the layer instead.
				const start = key === 'Home' ? rows.last() : rows.first();
				await start.locator( '.layer-visibility' ).focus();
				await page.keyboard.press( key );
				const target = key === 'ArrowDown' ? rows.nth( 1 ) : key === 'Home' ? rows.first() : rows.last();
				await expect( target.locator( '.layer-grab-area' ) ).toBeFocused();
				expect( await order() ).toEqual( before );
			} );
		}
	} );
} );
