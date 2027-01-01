/**
 * Layers Extension - E2E Test Fixtures and Utilities
 * 
 * This file provides common fixtures, helpers, and page objects
 * for E2E tests of the Layers editor.
 */

/* eslint-env node */
const { test: base, expect } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );
const { legacyEditorDiagnostics } = require( './helpers/hosted-browser-diagnostics' );

/**
 * Get acceptance config from environment or temp file.
 * @return {Object|null}
 */
function getAcceptanceConfig() {
	const configPath = process.env.LAYERS_ACCEPTANCE_CONFIG ||
		( process.env.TEMP ? path.join( process.env.TEMP, 'layers-original-session.json' ) : null );
	if ( configPath && fs.existsSync( configPath ) ) {
		return JSON.parse( fs.readFileSync( configPath, 'utf8' ).replace( /^\uFEFF/, '' ) );
	}
	return null;
}

/**
 * Resolve MediaWiki entry points without dropping the installed script path.
 * @param {string} base Configured wiki URL
 * @return {string} Script directory without a trailing slash
 */
function wikiScriptBase( base ) {
	const url = new URL( base );
	return url.origin + url.pathname.replace( /\/(?:index\.php)?$/, '' );
}

/** Browser-serializable readiness check for the exact rendered layer projection. */
function layerPanelReady() {
	const editor = window.layersEditorInstance, manager = editor?.stateManager, panel = editor?.layerPanel;
	const layers = manager?.get( 'layers' ), visible = panel?.getVisibleLayers?.();
	if ( !Array.isArray( layers ) || !Array.isArray( visible ) || manager.get( 'isLoading' ) ||
		!panel.layerList || !panel.layerListRenderer ) { return false; }
	const validId = layer => layer && [ 'string', 'number' ].includes( typeof layer.id ) && String( layer.id ) !== '';
	if ( !layers.every( validId ) || !visible.every( validId ) ) { return false; }
	const modelIds = layers.map( layer => String( layer.id ) );
	const visibleIds = visible.map( layer => String( layer.id ) );
	const modelSet = new Set( modelIds ), visibleSet = new Set( visibleIds );
	const projected = modelIds.filter( id => visibleSet.has( id ) );
	if ( modelSet.size !== modelIds.length || visibleSet.size !== visibleIds.length ||
		projected.length !== visibleIds.length || projected.some( ( id, index ) => id !== visibleIds[ index ] ) ) { return false; }
	let expected = visibleIds;
	const virtual = panel.layerListRenderer._virtualList;
	if ( virtual?.isEnabled() ) {
		const { start, end } = virtual.getVisibleRange();
		if ( !Number.isInteger( start ) || !Number.isInteger( end ) || start < 0 || start >= end ||
			end > visibleIds.length ) { return false; }
		expected = visibleIds.slice( start, end );
	}
	const rows = Array.from( panel.layerList.querySelectorAll( '.layer-item:not(.background-layer-item)' ) );
	return rows.length === expected.length && rows.every( ( row, index ) => row.dataset.layerId === expected[ index ] );
}

/**
 * Keep a saved credential pair bound to the wiki it was issued for.
 * @param {Object|null} config Local acceptance configuration
 * @param {Object} env Explicit test environment
 * @param {Object|null} legacyWiki Separately configured compatibility wiki
 * @return {Object} Normalized destination and credentials
 */
function resolveLogin( config, env = process.env, legacyWiki = null ) {
	if ( legacyWiki && !legacyWiki.base ) {
		throw new Error( 'Compatibility wiki credentials require an explicit wiki URL' );
	}
	const pair = legacyWiki || { username: env.MW_USERNAME, password: env.MW_PASSWORD };
	if ( Boolean( pair.username ) !== Boolean( pair.password ) ) {
		throw new Error( 'Both test login credentials must be provided together' );
	}
	const base = loginBase( legacyWiki?.base || env.MW_SERVER || config?.base || 'http://localhost:8080' );
	if ( pair.username && pair.password ) {
		return { base, username: pair.username, password: pair.password };
	}
	if ( config?.username || config?.password ) {
		if ( !config.username || !config.password || !config.base || loginBase( config.base ) !== base ) {
			throw new Error( 'Saved test credentials require their configured wiki and complete pair' );
		}
		return { base, username: config.username, password: config.password };
	}
	return { base, username: null, password: null };
}

function loginBase( base ) {
	const url = new URL( base );
	if ( ![ 'http:', 'https:' ].includes( url.protocol ) || url.username || url.password || url.search || url.hash ) {
		throw new Error( 'Invalid test wiki URL' );
	}
	return wikiScriptBase( base );
}

function assertLoginPage( base, address ) {
	const url = new URL( address );
	if ( url.origin + url.pathname !== base + '/index.php' || url.username || url.password ) {
		throw new Error( 'Login left the configured wiki script' );
	}
}

/** Perform login only against the resolved test destination. */
async function loginToWiki( page, { base, username, password }, env = process.env ) {
	const req = page.context().request;
	const tokenRes = await req.get( `${ base }/api.php?action=query&meta=tokens&type=login&format=json&formatversion=2`, { maxRedirects: 0 } );
	if ( !tokenRes.ok() ) {
		throw new Error( 'Test wiki login token request failed or redirected' );
	}
	const tokenData = await tokenRes.json();
	const logintoken = tokenData?.query?.tokens?.logintoken;
	if ( logintoken ) {
		const loginRes = await req.post( `${ base }/api.php`, {
			maxRedirects: 0,
			form: { action: 'login', lgname: username, lgpassword: password,
				lgtoken: logintoken, format: 'json', formatversion: '2' }
		} );
		if ( !loginRes.ok() ) {
			throw new Error( 'Test wiki login request failed or redirected' );
		}
		if ( ( await loginRes.json() )?.login?.result === 'Success' ) {
			return;
		}
	}

	// Hosted synthetic accounts must authenticate through the API. A form failure
	// could include the filled password in a public browser report.
	if ( env.GITHUB_ACTIONS === 'true' && env.CI === 'true' && env.LAYERS_E2E_DISPOSABLE === '1' ) {
		throw new Error( 'Hosted test wiki API authentication failed' );
	}

	await page.goto( `${ base }/index.php?title=Special:UserLogin` );
	assertLoginPage( base, page.url() );
	const action = await page.locator( '#wpLoginAttempt' ).evaluate( ( button ) => button.form?.action );
	if ( !action ) {
		throw new Error( 'Test wiki login form is unavailable' );
	}
	assertLoginPage( base, action );
	await page.fill( '#wpName1', username );
	await page.fill( '#wpPassword1', password );
	const handleLoginPost = async ( route ) => {
		if ( route.request().method() !== 'POST' || !route.request().isNavigationRequest() ) {
			await route.fallback();
			return;
		}
		try {
			assertLoginPage( base, route.request().url() );
			const response = await route.fetch( { maxRedirects: 0 } );
			if ( [ 307, 308 ].includes( response.status() ) ) {
				throw new Error( 'Login form must not replay credentials through a redirect' );
			}
			const location = response.headers().location;
			if ( location && new URL( location, action ).origin !== new URL( base ).origin ) {
				throw new Error( 'Login form left the configured wiki' );
			}
			await route.fulfill( { response } );
		} catch ( e ) {
			await route.abort();
		}
	};
	await page.route( '**/*', handleLoginPost );
	try {
		await Promise.all( [
			page.waitForNavigation( { waitUntil: 'domcontentloaded' } ),
			page.click( '#wpLoginAttempt' )
		] );
	} finally {
		await page.unroute( '**/*', handleLoginPost );
	}
}

/**
 * Custom test fixtures for Layers E2E tests
 */
const test = base.extend( {
	/**
	 * Page fixture with MediaWiki login
	 */
	loggedInPage: async ( { page }, use ) => {
		const login = resolveLogin( getAcceptanceConfig() );
		if ( login.username ) {
			await loginToWiki( page, login );
		}
		await use( page );
	},

	/**
	 * Navigate to a file page with layers
	 */
	filePage: async ( { page }, use ) => {
		const filename = process.env.TEST_FILE || 'Test_image.png';
		const base = wikiScriptBase( process.env.MW_SERVER || 'http://localhost:8080' );
		await page.goto( `${ base }/index.php?title=File:${ filename }` );
		await use( page );
	}
} );

/**
 * Page Object Model for the Layers Editor
 */
class LayersEditorPage {
	constructor( page, legacyWiki = null ) {
		this.legacyWiki = legacyWiki;
		this.page = page;
		
		// Selectors for editor components
		this.selectors = {
			editor: '.layers-editor',
			canvas: '.layers-canvas',
			toolbar: '.layers-toolbar',
			layerPanel: '.layers-panel, .layer-panel',
			// Actual button classes from Toolbar.js
			saveButton: '.save-button',
			// cancelButton removed - X close button provides same functionality
			
			// Tools - all 12 layer types (callout added in v1.4.2, blur removed)
			pointerTool: '[data-tool="pointer"], .tool-pointer',
			selectTool: '[data-tool="select"], .tool-select',
			textTool: '[data-tool="text"], .tool-text',
			textboxTool: '[data-tool="textbox"], .tool-textbox',
			calloutTool: '[data-tool="callout"], .tool-callout',
			rectangleTool: '[data-tool="rectangle"], .tool-rectangle',
			circleTool: '[data-tool="circle"], .tool-circle',
			ellipseTool: '[data-tool="ellipse"], .tool-ellipse',
			arrowTool: '[data-tool="arrow"], .tool-arrow',
			lineTool: '[data-tool="line"], .tool-line',
			polygonTool: '[data-tool="polygon"], .tool-polygon',
			starTool: '[data-tool="star"], .tool-star',
			pathTool: '[data-tool="path"], .tool-path, [data-tool="pen"], .tool-pen',
			penTool: '[data-tool="pen"], .tool-pen',
			
			// Shape Library (5,116 shapes in 12 categories)
			shapeLibraryButton: '.shape-library-button',
			shapeLibraryPanel: '.layers-shape-library-panel',
			shapeLibraryOverlay: '.layers-shape-library-overlay',
			shapeLibraryClose: '.layers-shape-library-close',
			shapeLibrarySearch: '.layers-shape-library-search-input',
			shapeLibraryCategories: '.layers-shape-library-categories',
			shapeLibraryCategory: '.layers-shape-library-category',
			shapeLibraryGrid: '.layers-shape-library-grid',
			shapeLibraryItem: '.layers-shape-library-item',
			shapeLibraryPreview: '.layers-shape-library-preview',
			shapeLibraryLabel: '.layers-shape-library-label',
			
			// Layer panel items - exclude background layer from count
			layerItem: '.layer-item:not(.background-layer-item)',
			layerName: '.layer-name',
			layerVisibility: '.layer-visibility-toggle',
			layerLock: '.layer-lock-toggle',
			deleteLayerBtn: '.delete-layer-btn, [data-action="delete-layer"]',
			
			// Property panel
			propertiesForm: '.layer-properties-form',
			propertySection: '.property-section',
			propertySectionHeader: '.property-section-header',
			propertySectionBody: '.property-section-body',
			propertyField: '.property-field',
			propertyFieldColor: '.property-field--color',
			propertyFieldCheckbox: '.property-field--checkbox',
			propertyFieldCompound: '.property-field--compound',
			colorButton: '.color-display-button',
			
			// Selection state
			selectedLayerItem: '.layer-item.selected, .layer-item[aria-selected="true"]'
		};
		
		// Tool keyboard shortcuts (used by selectTool for dropdown tools)
		// Updated for v1.4.2+ toolbar with dropdown grouping
		this.toolShortcuts = {
			pointer: 'v',
			select: 'v',
			text: 't',
			textbox: 'x',
			callout: 'b',
			rectangle: 'r',
			circle: 'c',
			ellipse: 'e',
			arrow: 'a',
			line: 'l',
			polygon: 'y',
			star: 's',
			path: 'p',
			pen: 'p'
		};
		
		// Tools that are inside dropdowns (v1.4.2+)
		this.dropdownTools = new Set( [
			'text', 'textbox', 'callout',
			'rectangle', 'circle', 'ellipse', 'polygon', 'star',
			'arrow', 'line'
		] );

	}

	/**
	 * Open the current page-owned layer set by its exact owner and surface.
	 *
	 * @param {string} [owner='Layers_browser_acceptance']
	 * @param {string} [surface='presentation']
	 */
	async openEditor( owner = 'Layers_browser_acceptance', surface = 'presentation' ) {
		const config = getAcceptanceConfig();
		const base = process.env.MW_SERVER || config?.base || 'http://localhost:8080';
		// If passed a filename like 'Test.png' or 'ImageTest03.png' by legacy callers, target the owner page instead
		const targetOwner = ( typeof owner === 'string' && ( owner.endsWith( '.png' ) || owner.endsWith( '.jpg' ) || owner.endsWith( '.pdf' ) ) ) ?
			'Layers_browser_acceptance' : ( owner || 'Layers_browser_acceptance' );

		await this.page.goto( `${ base }/index.php?title=Special:EditLayersPage&owner=${ encodeURIComponent( targetOwner ) }&surface=${ encodeURIComponent( surface ) }&revid=current` );
		await this.page.waitForSelector( this.selectors.canvas, { timeout: 15000 } );
		await this.page.waitForSelector( this.selectors.saveButton, { timeout: 10000 } );

		// Wait for editor instance and bridge to finish loading
		await this.page.waitForFunction( () => {
			const inst = window.layersEditorInstance;
			if ( !inst || !inst.stateManager ) {
				return false;
			}
			const bridge = ( inst.apiManager || inst.api )?.pageOwnedBridge;
			if ( bridge ) {
				return Boolean( bridge.loaded );
			}
			return true;
		}, null, { timeout: 20000 } );

		// Collapsed and virtualized layers have a deliberately smaller DOM projection.
		await this.page.waitForFunction( layerPanelReady, null, { timeout: 10000 } );

		await this.page.waitForTimeout( 300 );
	}

	/**
	 * Open the shared-set editor on a File page. It exists only until the migration to page history.
	 * @param {string} filename
	 */
	async openLegacyEditor( filename ) {
		const base = wikiScriptBase( this.legacyWiki?.base || process.env.MW_SERVER || 'http://localhost:8080' );
		const diagnostic = legacyEditorDiagnostics( this.page, base );
		let stage = 'navigation';
		try {
			await this.page.goto( `${ base }/index.php?title=File:${ filename }&action=editlayers` );
			stage = 'canvas';
			await this.page.waitForSelector( this.selectors.canvas, { timeout: 10000 } );
			stage = 'save';
			await this.page.waitForSelector( this.selectors.saveButton, { timeout: 5000 } );
			stage = 'settle';
			await this.page.waitForTimeout( 500 );
		} catch ( error ) {
			if ( diagnostic ) {
				try {
					console.error( 'Hosted legacy editor opening: ' + JSON.stringify( await diagnostic.report( stage ) ) );
				} catch {
					console.error( 'Hosted legacy editor opening diagnostics unavailable' );
				}
			}
			throw error;
		} finally { diagnostic?.dispose(); }
	}

	/**
	 * Login to MediaWiki using acceptance config credentials (or env vars).
	 */
	async login() {
		const login = resolveLogin( this.legacyWiki || getAcceptanceConfig(), process.env, this.legacyWiki );
		if ( !login.username ) {
			throw new Error( 'MW_USERNAME and MW_PASSWORD (or LAYERS_ACCEPTANCE_CONFIG) required for login' );
		}
		await loginToWiki( this.page, login );
	}

	/**
	 * Check if editor is loaded
	 */
	async isEditorLoaded() {
		try {
			await this.page.waitForSelector( this.selectors.canvas, { timeout: 5000 } );
			return true;
		} catch ( e ) {
			return false;
		}
	}

	/**
	 * Select a tool
	 * 
	 * For tools inside dropdowns (v1.4.2+), uses keyboard shortcuts
	 * which is more reliable than trying to click hidden dropdown items.
	 * For standalone tools (pointer, pen), clicks the button directly.
	 */
	async selectTool( toolName ) {
		// First, click on canvas to ensure it has focus for keyboard shortcuts
		await this.clickCanvas( 10, 10 );
		await this.page.waitForTimeout( 100 );
		
		// Use keyboard shortcut for dropdown tools (more reliable)
		const shortcut = this.toolShortcuts[ toolName ];
		if ( shortcut ) {
			await this.page.keyboard.press( shortcut );
			// Wait for tool to be selected
			await this.page.waitForTimeout( 100 );
			return;
		}
		
		// Fallback to clicking for standalone tools
		const selector = this.selectors[ `${ toolName }Tool` ];
		if ( !selector ) {
			throw new Error( `Unknown tool: ${ toolName }` );
		}
		await this.page.click( selector );
	}

	/**
	 * Draw on the canvas
	 */
	async drawOnCanvas( startX, startY, endX, endY ) {
		const canvas = await this.page.$( this.selectors.canvas );
		const box = await canvas.boundingBox();
		
		await this.page.mouse.move( box.x + startX, box.y + startY );
		await this.page.mouse.down();
		await this.page.mouse.move( box.x + endX, box.y + endY );
		await this.page.mouse.up();
	}

	/**
	 * Click on canvas at position
	 */
	async clickCanvas( x, y ) {
		const canvas = await this.page.$( this.selectors.canvas );
		const box = await canvas.boundingBox();
		await this.page.mouse.click( box.x + x, box.y + y );
	}

	/**
	 * Get layer count
	 */
	async getLayerCount() {
		const layers = await this.page.$$( this.selectors.layerItem );
		return layers.length;
	}

	/**
	 * Save layers in the page-owned editor (waits for layerspublish and verifies success)
	 */
	async save() {
		const responsePromise = this.page.waitForResponse(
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

		await this.page.click( this.selectors.saveButton );
		const response = await responsePromise;
		expect( response.ok() ).toBe( true );
		const data = await response.json();
		expect( data.layerspublish?.result ?? ( data.layerssave?.success === 1 ? 'Success' : undefined ) ).toBe( 'Success' );
		await this.page.waitForFunction( () => {
			const manager = window.layersEditorInstance?.apiManager;
			return ( !manager?.pageOwnedDrafts || !manager.pageOwnedDrafts.saving ) &&
				( !manager?.pageOwnedBridge || !manager.pageOwnedBridge.saving );
		} );
		return response;
	}

	/**
	 * Cancel and close editor (uses X close button)
	 */
	async cancel() {
		await this.page.click( '.layers-header-close' );
	}

	/**
	 * Delete selected layer
	 */
	async deleteSelectedLayer() {
		await this.page.click( this.selectors.deleteLayerBtn );
	}

	/**
	 * Press keyboard shortcut
	 */
	async pressShortcut( key ) {
		await this.page.keyboard.press( key );
	}

	/**
	 * Undo last action
	 */
	async undo() {
		await this.page.keyboard.press( 'Control+z' );
	}

	/**
	 * Redo last undone action
	 */
	async redo() {
		await this.page.keyboard.press( 'Control+Shift+z' );
	}

	/**
	 * Get the value of a property input by its data-prop attribute
	 * @param {string} propName - The data-prop value (e.g., 'width', 'height', 'rotation')
	 * @return {Promise<string|null>} The input value or null if not found
	 */
	async getPropertyValue( propName ) {
		const input = await this.page.$( `[data-prop="${ propName }"]` );
		if ( !input ) {
			return null;
		}
		return input.inputValue();
	}

	/**
	 * Set a property input value by its data-prop attribute
	 * @param {string} propName - The data-prop value (e.g., 'width', 'height', 'rotation')
	 * @param {string|number} value - The value to set
	 */
	async setPropertyValue( propName, value ) {
		const input = await this.page.$( `[data-prop="${ propName }"]` );
		if ( !input ) {
			throw new Error( `Property input not found: ${ propName }` );
		}
		await input.fill( String( value ) );
		// Trigger change event by pressing Tab (moves focus, fires change)
		await input.press( 'Tab' );
		await this.page.waitForTimeout( 200 );
	}

	/**
	 * Check if the properties panel is visible
	 * @return {Promise<boolean>}
	 */
	async isPropertiesPanelVisible() {
		const form = await this.page.$( this.selectors.propertiesForm );
		return form !== null;
	}

	/**
	 * Get the number of property sections visible
	 * @return {Promise<number>}
	 */
	async getPropertySectionCount() {
		const sections = await this.page.$$( this.selectors.propertySection );
		return sections.length;
	}

	/**
	 * Create a layer and select it (convenience for property/transform tests)
	 * @param {string} toolName - Tool to use (e.g., 'rectangle', 'circle')
	 * @param {number} [x1=100] - Start X
	 * @param {number} [y1=100] - Start Y
	 * @param {number} [x2=250] - End X
	 * @param {number} [y2=250] - End Y
	 */
	async createAndSelectLayer( toolName, x1 = 100, y1 = 100, x2 = 250, y2 = 250 ) {
		await this.selectTool( toolName );
		await this.drawOnCanvas( x1, y1, x2, y2 );
		await this.page.waitForTimeout( 300 );
		// Switch to pointer and click on the layer to select it
		await this.selectTool( 'pointer' );
		const midX = ( x1 + x2 ) / 2;
		const midY = ( y1 + y2 ) / 2;
		await this.clickCanvas( midX, midY );
		await this.page.waitForTimeout( 300 );
	}

	/** Draw a new arrow and select its exact row for endpoint property tests. */
	async createAndSelectArrow() {
		const existing = await this.page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )
			.map( layer => layer.id ) );
		await this.selectTool( 'arrow' );
		await this.drawOnCanvas( 50, 50, 250, 200 );
		const created = () => this.page.evaluate( ids => window.layersEditorInstance.stateManager.get( 'layers' )
			.filter( layer => !ids.includes( layer.id ) ), existing );
		await expect.poll( created ).toHaveLength( 1 );
		const [ arrow ] = await created();
		expect( arrow.type ).toBe( 'arrow' );
		await this.selectTool( 'pointer' );
		await this.page.locator( '.layer-item[data-layer-id="' + arrow.id + '"] .layer-grab-area' ).click();
		await expect.poll( () => this.page.evaluate( () => window.layersEditorInstance.getSelectedLayerIds() ) ).toEqual( [ arrow.id ] );
		await expect.poll( async () => ( await created() ).map( layer => layer.id ) ).toEqual( [ arrow.id ] );
		return arrow;
	}

	/**
	 * Drag a layer from one position to another
	 * @param {number} fromX - Start X on canvas
	 * @param {number} fromY - Start Y on canvas
	 * @param {number} toX - End X on canvas
	 * @param {number} toY - End Y on canvas
	 */
	async dragOnCanvas( fromX, fromY, toX, toY ) {
		const canvas = await this.page.$( this.selectors.canvas );
		const box = await canvas.boundingBox();
		
		await this.page.mouse.move( box.x + fromX, box.y + fromY );
		await this.page.waitForTimeout( 100 );
		await this.page.mouse.down();
		// Move in steps for more reliable drag
		const steps = 5;
		for ( let i = 1; i <= steps; i++ ) {
			const x = fromX + ( toX - fromX ) * ( i / steps );
			const y = fromY + ( toY - fromY ) * ( i / steps );
			await this.page.mouse.move( box.x + x, box.y + y );
		}
		await this.page.mouse.up();
	}

	/**
	 * Get an API client using the page's request context
	 * @return {Promise<{get: Function, post: Function}>}
	 */
	async getApiClient() {
		const config = this.legacyWiki || getAcceptanceConfig();
		const base = loginBase( this.legacyWiki?.base || process.env.MW_SERVER || config?.base || 'http://localhost:8080' );
		const req = this.page.context().request;
		return {
			get: async ( params ) => {
				const res = await req.get( `${ base }/api.php`, { maxRedirects: 0, params: { ...params, format: 'json', formatversion: '2' } } );
				return res.json();
			},
			post: async ( params ) => {
				const res = await req.post( `${ base }/api.php`, { maxRedirects: 0, form: { ...params, format: 'json', formatversion: '2' } } );
				return res.json();
			}
		};
	}

	/**
	 * Read the latest snapshot for the given owner
	 * @param {string} [owner='Layers_browser_acceptance']
	 * @return {Promise<Object>}
	 */
	async readSnapshot( owner = 'Layers_browser_acceptance' ) {
		const api = await this.getApiClient();
		const history = await api.get( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
		const revid = history.query.pages[ 0 ].revisions[ 0 ].revid;
		const readRes = await api.get( { action: 'layersread', owner, revid: String( revid ) } );
		return readRes.layersread.snapshot;
	}

	/**
	 * Get the latest revision ID for the given owner
	 * @param {string} [owner='Layers_browser_acceptance']
	 * @return {Promise<number>}
	 */
	async getLatestRevisionId( owner = 'Layers_browser_acceptance' ) {
		const api = await this.getApiClient();
		const history = await api.get( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
		return history.query.pages[ 0 ].revisions[ 0 ].revid;
	}

	/** Read the disposable root's exact current two-slot state and actor. */
	async readDisposableOwner() {
		if ( process.env.CI !== 'true' || process.env.GITHUB_ACTIONS !== 'true' || process.env.LAYERS_E2E_DISPOSABLE !== '1' ||
			process.env.MW_SERVER !== 'http://localhost:8080' || this.legacyWiki ) {
			throw new Error( 'Publication requires the disposable CI fixture' );
		}
		const api = await this.getApiClient();
		const identity = await api.get( { action: 'query', meta: 'siteinfo|userinfo', siprop: 'general', uiprop: 'rights' } );
		expect( identity.query?.general?.sitename ).toBe( 'Layers Test Wiki' );
		expect( identity.query.general.wikiid ).toBe( 'mediawiki' );
		expect( identity.query.general.scriptpath ).toBe( '' );
		expect( identity.query.general.layerspagehistorymigrated ).toBe( true );
		expect( identity.query.userinfo.name ).toBe( process.env.MW_USERNAME );
		expect( identity.query.userinfo.rights ).toContain( 'editlayers' );
		const result = await api.get( { action: 'query', prop: 'revisions', titles: 'Layers_browser_acceptance',
			rvprop: 'ids|content|user', rvslots: 'main|layers', rvlimit: 1 } );
		expect( result.error ).toBeUndefined();
		const page = result.query.pages[ 0 ], revision = page.revisions[ 0 ];
		expect( page.pageid ).toBeGreaterThan( 0 );
		expect( revision.slots.main.content ).toBe( 'Dedicated automated Layers history acceptance page.\n\n{{#Slide:Welcome Slide}}' );
		return { pageId: page.pageid, revisionId: revision.revid, parentId: revision.parentid,
			user: revision.user, actor: identity.query.userinfo.name,
			main: revision.slots.main.content, layers: revision.slots.layers.content };
	}

	/**
	 * Run one identified synthetic Save and restore only its exact current head.
	 * A lost or unexpected publication response cannot authorize a cleanup write.
	 */
	async withDisposableSaveFixture( exercise ) {
		const before = await this.readDisposableOwner();
		const snapshot = JSON.parse( before.layers );
		expect( snapshot ).toEqual( { schemaVersion: 1, surfaces: [ { id: 'presentation', kind: 'slide', label: 'Welcome Slide',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 }, layers: [] } ] } );
		let publication, originalError;
		const publish = async trigger => {
			expect( publication, 'Only one Save belongs to this fixture' ).toBeUndefined();
			const responsePromise = this.page.waitForResponse( response => {
				const request = response.request();
				return new URL( response.url() ).pathname.endsWith( '/api.php' ) && request.method() === 'POST' &&
					new URLSearchParams( request.postData() || '' ).get( 'action' ) === 'layerspublish';
			}, { timeout: 30000 } );
			const [ response ] = await Promise.all( [ responsePromise, trigger() ] );
			const params = new URLSearchParams( response.request().postData() || '' );
			expect( new URL( response.url() ).origin ).toBe( process.env.MW_SERVER );
			expect( params.get( 'owner' ).replace( /_/g, ' ' ) ).toBe( 'Layers browser acceptance' );
			expect( Number( params.get( 'pageid' ) ) ).toBe( before.pageId );
			expect( Number( params.get( 'baserevid' ) ) ).toBe( before.revisionId );
			expect( response.ok() ).toBe( true );
			const data = await response.json();
			expect( data.layerspublish?.result ).toBe( 'Success' );
			const revisionId = data.layerspublish.revid;
			expect( Number.isSafeInteger( revisionId ) && revisionId > before.revisionId ).toBe( true );
			publication = revisionId;
			await this.page.waitForFunction( () => {
				const manager = window.layersEditorInstance?.apiManager, drafts = manager?.pageOwnedDrafts;
				return Boolean( drafts?.ready && !drafts.saving && !drafts.checking && !drafts.pendingDurableWrites &&
					!window.layersEditorInstance.hasUnsavedChanges() );
			} );
			const head = await this.readDisposableOwner();
			expect( head ).toMatchObject( { pageId: before.pageId, parentId: before.revisionId, revisionId, user: before.actor, main: before.main } );
			expect( JSON.parse( head.layers ).surfaces[ 0 ].layers.length ).toBeGreaterThan( 0 );
			return head;
		};
		try { await exercise( publish ); } catch ( error ) { originalError = error; }
		try {
			const head = await this.readDisposableOwner();
			if ( publication === undefined ) {
				expect( head ).toEqual( before );
			} else {
				expect( head ).toMatchObject( { pageId: before.pageId, revisionId: publication,
					parentId: before.revisionId, user: before.actor, main: before.main } );
				const restored = await this.restoreSnapshot( snapshot, publication );
				expect( restored.layerspublish?.result ).toBe( 'Success' );
				const verified = await this.readDisposableOwner();
				expect( verified ).toMatchObject( { pageId: before.pageId, parentId: publication,
					revisionId: restored.layerspublish.revid, user: before.actor, main: before.main, layers: before.layers } );
			}
		} catch ( cleanupError ) {
			if ( originalError ) { throw new global.AggregateError( [ originalError, cleanupError ], 'Editor case and exact fixture cleanup failed' ); }
			throw cleanupError;
		}
		if ( originalError ) { throw originalError; }
		if ( publication === undefined ) { throw new Error( 'Expected exactly one confirmed synthetic publication' ); }
	}

	/**
	 * Restore snapshot by exact-base publication
	 * @param {Object} snapshot
	 * @param {number} [baseRevId]
	 * @param {string} [owner='Layers_browser_acceptance']
	 * @return {Promise<Object>}
	 */
	async restoreSnapshot( snapshot, baseRevId, owner = 'Layers_browser_acceptance' ) {
		if ( process.env.CI !== 'true' || process.env.LAYERS_E2E_DISPOSABLE !== '1' ||
			process.env.MW_SERVER !== 'http://localhost:8080' || this.legacyWiki || owner !== 'Layers_browser_acceptance' ) {
			throw new Error( 'Snapshot restoration requires the disposable CI fixture' );
		}
		const api = await this.getApiClient();
		const info = await api.get( { action: 'query', meta: 'siteinfo', siprop: 'general' } );
		if ( info.query?.general?.sitename !== 'Layers Test Wiki' ) {
			throw new Error( 'Disposable CI wiki identity does not match' );
		}
		const history = await api.get( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
		const page = history.query.pages[ 0 ];
		const latestRev = page.revisions[ 0 ].revid;
		if ( baseRevId !== undefined ) { expect( latestRev, 'Cleanup must not overwrite another publication' ).toBe( baseRevId ); }
		const tokenRes = await api.get( { action: 'query', meta: 'tokens', type: 'csrf' } );
		const csrfToken = tokenRes.query.tokens.csrftoken;
		const pubRes = await api.post( {
			action: 'layerspublish',
			owner,
			...( baseRevId !== undefined ? { pageid: String( page.pageid ) } : {} ),
			baserevid: String( latestRev ),
			data: JSON.stringify( snapshot ),
			maintext: 'Dedicated automated Layers history acceptance page.\n\n{{#Slide:Welcome Slide}}',
			summary: 'Restore baseline snapshot via exact-base publication',
			token: csrfToken
		} );
		expect( pubRes.error, 'the owner page must be restored to its baseline' ).toBeUndefined();
		return pubRes;
	}
}

module.exports = {
	wikiScriptBase,
	resolveLogin,
	loginToWiki,
	layerPanelReady,
	test,
	LayersEditorPage,
	getAcceptanceConfig
};
