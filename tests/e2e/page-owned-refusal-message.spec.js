/* eslint-env node */
/**
 * J79 Acceptance: A refused page-owned save names the layer (HIST-4, DATA-1)
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. When page history refuses a layer set because of an unpublishable value (strokeWidth: 150),
 *    the editor's error notification names the layer ("Warning box") and the property ("strokeWidth").
 * 2. The page's latest revision is unchanged in history.
 * 3. The editor retains unsaved changes and the value 150.
 * 4. Fixing the stroke width to 5 via the properties panel saves successfully as exactly one new tagged revision.
 * 5. Repeating the refusal with an unnamed layer (no name) names the layer's ID ("layer_rect") instead.
 * 6. Exact-base CAS cleanup restores baseline wikitext and initial snapshot.
 *
 * The editor leaves page-owned layer sets to the server's validation, so the first Save
 * reaches api.php. (J79 found the editor's own checks refusing it first, with a
 * notification that named neither the layer nor the property; fixed by the lead.)
 */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'a refused page-owned save names the layer and property, retains unsaved work, and saves once fixed', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, config, isolated, owner } = await historyFixture( context, 'refusal' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;

	// Ten-minute quiet rule check on owner
	const siteGeneral = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general' } ) ).query.general;
	const serverTime = new Date( siteGeneral.time ).getTime();

	const initialOwnerQuery = await api( {
		action: 'query',
		prop: 'info|revisions',
		titles: owner,
		rvprop: 'ids|timestamp|user|content',
		rvslots: '*'
	} );
	const initialPageData = initialOwnerQuery.query.pages[ 0 ];
	expect( initialPageData.missing ).toBeUndefined();
	const pageId = initialPageData.pageid;
	expect( typeof pageId ).toBe( 'number' );
	if ( !isolated ) {
		expect( pageId ).toBe( 228 );
	}

	const initialRev = initialPageData.revisions[ 0 ];
	const initialRevId = initialRev.revid;
	const initialMainText = initialRev.slots.main.content;
	const diffMinutes = ( serverTime - new Date( initialRev.timestamp ).getTime() ) / 60000;
	const isPrecedingTestCleanup = !isolated && initialRev.user === config.username &&
		initialMainText === 'Dedicated automated Layers history acceptance page.';
	if ( diffMinutes < 10 && !isPrecedingTestCleanup ) {
		throw new Error( `Owner ${ owner } was modified ${ diffMinutes.toFixed( 1 ) } minutes ago (within last 10 minutes); stopping per J65 wiki rules` );
	}

	// Record initial snapshot (must be restored in cleanup, never an empty one)
	const initialLayers = await api( { action: 'layersread', owner, revid: String( initialRevId ) } );
	const initialSnapshot = initialLayers.layersread.snapshot;
	expect( initialSnapshot.surfaces.length ).toBeGreaterThan( 0 );

	let lastOwnedRevision = null;
	let needsRestore = false;

	// Ensure desktop viewport so toolbar buttons remain visible and unclipped
	await page.setViewportSize( { width: 1920, height: 1080 } );

	// UI interaction helpers for the properties panel
	const selectLayerItem = async ( layerId ) => {
		const item = page.locator( `.layer-item[data-layer-id="${ layerId }"]` );
		await expect( item ).toBeVisible();
		await item.click();
		await expect( page.locator( '.layer-properties-form' ) ).toBeVisible();
	};

	const getField = ( labelPattern, sectionName = null ) => {
		const root = sectionName ?
			page.locator( '.property-section' ).filter( {
				has: page.locator( '.property-section-header', { hasText: sectionName } )
			} ) :
			page.locator( '.layer-properties-form' );
		return root.locator( '.property-field' ).filter( {
			has: page.locator( 'label', { hasText: labelPattern } )
		} ).first();
	};

	const setInput = async ( labelPattern, value, sectionName = null ) => {
		const field = getField( labelPattern, sectionName );
		await expect( field ).toBeVisible();
		const input = field.locator( 'input, textarea' ).first();
		await expect( input ).toBeVisible();
		await input.fill( String( value ) );
		await input.dispatchEvent( 'change' );
		await input.press( 'Tab' );
	};

	try {
		// =========================================================================
		// Step 1: Record owner revision & snapshot; seed one bound slide with one
		//         rectangle named "Warning box"; open Edit layers & wait for drafts ready
		// =========================================================================
		needsRestore = true;
		const surfaceId = 'slide_refusal_message';
		const binding = `v1:${ pageId }:${ surfaceId }`;

		const seedLayers = [
			{
				id: 'layer_rect',
				type: 'rectangle',
				name: 'Warning box',
				x: 50,
				y: 50,
				width: 120,
				height: 80,
				stroke: '#000000',
				strokeWidth: 2,
				fill: '#ffffff'
			}
		];

		const seededSnapshot = {
			schemaVersion: 1,
			surfaces: [
				{
					id: surfaceId,
					kind: 'slide',
					label: 'Refusal Message Probe',
					canvas: {
						width: 800,
						height: 600,
						backgroundColor: '#ffffff',
						backgroundVisible: true,
						backgroundOpacity: 1
					},
					layers: seedLayers,
					readingOrder: seedLayers.map( ( l ) => l.id )
				}
			]
		};

		const seedMainText = `${ initialMainText }\n\n== Refusal Message ==\n{{#Slide:RefusalPresentation|layersbinding=${ binding }|width=800}}`;

		const pubSeed = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( initialRevId ),
			data: JSON.stringify( seededSnapshot ),
			maintext: seedMainText,
			summary: 'J79: seed bound slide with Warning box rectangle',
			token: csrfToken
		}, true );

		expect( pubSeed.layerspublish?.result ).toBe( 'Success' );
		const seedRevId = pubSeed.layerspublish.revid;
		expect( seedRevId ).toBeGreaterThan( initialRevId );
		lastOwnedRevision = seedRevId;

		// Use the article overlay for this exact revision and surface
		await page.goto( `${ base }/index.php?${ new URLSearchParams( { title: owner } ) }` );
		const host = page.locator( `.layers-bound-controls[data-layers-binding="${ binding }"][data-layers-revision="${ seedRevId }"]` );
		const editLink = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( editLink ).toBeAttached( { timeout: 30000 } );
		await host.hover();
		await expect( editLink ).toBeVisible();

		const [ editorResponse ] = await Promise.all( [
			page.waitForNavigation(),
			editLink.click()
		] );
		expect( editorResponse.url().startsWith( base + '/' ) ).toBe( true );
		expect( editorResponse.status() ).toBe( 200 );
		expect( ( editorResponse.headers()[ 'cache-control' ] || '' ).toLowerCase() ).toContain( 'no-store' );

		await expect( page.locator( '.layers-canvas' ) ).toBeVisible();
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length === 1 );

		// Wait until apiManager.pageOwnedDrafts.ready is true and verify no recovery dialog
		await page.waitForFunction( () => window.layersEditorInstance.apiManager.pageOwnedDrafts?.ready === true,
			null, { timeout: 30000 } );
		await expect( page.locator( 'dialog.layers-page-recovery' ) ).toHaveCount( 0 );

		// =========================================================================
		// Step 2: Inject unpublishable strokeWidth: 150 on the rectangle's layer
		//         object, mark dirty, then press Save. (The only allowed state write)
		// =========================================================================
		await page.evaluate( () => {
			const editor = window.layersEditorInstance;
			const layers = editor.stateManager.get( 'layers' );
			const rect = layers.find( ( l ) => l.type === 'rectangle' );
			rect.strokeWidth = 150;
			editor.markDirty();
		} );

		// The first Save reaches the server, which refuses it
		const saveFailurePromise1 = page.waitForResponse( ( resp ) =>
			resp.url().split( '?' )[ 0 ] === base + '/api.php' && ( resp.request().postData() || '' ).includes( 'action=layerspublish' ),
			{ timeout: 30000 }
		);
		await page.locator( '.save-button' ).click();
		const failureResponse1 = await saveFailurePromise1;
		const failureData1 = await failureResponse1.json();
		expect( failureData1.error?.code ).toBe( 'layers-invalid-snapshot' );
		await expect( page.locator( '.mw-notification', { hasText: 'Layer validation failed' } ) ).toHaveCount( 0 );

		// =========================================================================
		// Step 3: Check error notification contains "Warning box" and "strokeWidth",
		//         page's latest revision is unchanged, and editor shows unsaved changes and 150
		// =========================================================================
		const serverErrorNotification1 = page.locator( '.mw-notification' ).filter( {
			hasText: 'Warning box'
		} );
		await expect( serverErrorNotification1 ).toBeVisible();
		await expect( serverErrorNotification1 ).toContainText( 'Warning box' );
		await expect( serverErrorNotification1 ).toContainText( 'strokeWidth' );

		// Check page history: latest revision remains unchanged at seedRevId
		const historyAfterRefusal1 = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids',
			rvlimit: 1
		} );
		const latestRevAfterRefusal1 = historyAfterRefusal1.query.pages[ 0 ].revisions[ 0 ].revid;
		expect( latestRevAfterRefusal1 ).toBe( seedRevId );

		// Check editor still shows unsaved changes
		await expect( page.locator( '.save-button' ) ).toHaveClass( /has-changes/ );
		const isDirty1 = await page.evaluate( () => window.layersEditorInstance.hasUnsavedChanges() );
		expect( isDirty1 ).toBe( true );

		// Check editor still holds the value 150 in state
		const strokeValueInState1 = await page.evaluate( () => {
			const layers = window.layersEditorInstance.stateManager.get( 'layers' );
			const rect = layers.find( ( l ) => l.type === 'rectangle' );
			return rect ? rect.strokeWidth : null;
		} );
		expect( strokeValueInState1 ).toBe( 150 );

		// Check properties panel displays the value 150
		await selectLayerItem( 'layer_rect' );
		const strokeInput1 = getField( 'Stroke Width', 'Appearance' ).locator( 'input' ).first();
		await expect( strokeInput1 ).toHaveValue( '150' );

		// =========================================================================
		// Step 4: Set stroke width to 5 via properties panel and save:
		//         exactly one new tagged revision, whose snapshot has strokeWidth 5
		// =========================================================================
		await setInput( 'Stroke Width', 5, 'Appearance' );
		await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )
			.find( ( l ) => l.id === 'layer_rect' )?.strokeWidth ) ).toBe( 5 );

		const saveSuccessPromise = page.waitForResponse( ( resp ) =>
			resp.url().split( '?' )[ 0 ] === base + '/api.php' && ( resp.request().postData() || '' ).includes( 'action=layerspublish' ),
			{ timeout: 30000 }
		);
		await page.locator( '.save-button' ).click();
		const successResponse = await saveSuccessPromise;
		const successData = await successResponse.json();
		const body = new URLSearchParams( successResponse.request().postData() );
		expect( body.get( 'baserevid' ) ).toBe( String( seedRevId ) );
		expect( successData.layerspublish?.result ).toBe( 'Success' );

		const rev1 = successData.layerspublish.revid;
		expect( Number.isInteger( rev1 ) ).toBe( true );
		expect( rev1 ).toBeGreaterThan( seedRevId );

		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges(), null, { timeout: 30000 } );

		// Verify exactly one new tagged revision in history
		const latest = async () => ( await api( {
			action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|user|tags', rvlimit: 2
		} ) ).query.pages[ 0 ];
		const current = await latest();
		expect( current.pageid ).toBe( pageId );
		const revisionsList = current.revisions;
		expect( revisionsList.map( revision => revision.revid ) ).toEqual( [ rev1, seedRevId ] );
		expect( revisionsList[ 0 ].parentid ).toBe( seedRevId );
		expect( revisionsList[ 0 ].user ).toBe( config.username );
		lastOwnedRevision = rev1;
		await expect.poll( async () => {
			const result = await latest();
			const revision = result.revisions[ 0 ];
			return result.pageid === pageId && revision.revid === rev1 ? revision.tags : [];
		} ).toContain( 'layers-page-drawing' );

		// Verify that the snapshot of rev1 stored strokeWidth 5
		const publishedRev1 = await api( { action: 'layersread', owner, revid: String( rev1 ) } );
		const publishedLayers1 = publishedRev1.layersread.snapshot.surfaces[ 0 ].layers;
		expect( publishedLayers1.length ).toBe( 1 );
		const publishedRect1 = publishedLayers1[ 0 ];
		expect( publishedRect1.id ).toBe( 'layer_rect' );
		expect( publishedRect1.strokeWidth ).toBe( 5 );

		// =========================================================================
		// Step 5: Repeat step 2 with an unnamed layer (remove the name) and check
		//         the notification names the layer's ID instead
		// =========================================================================
		await page.evaluate( () => {
			const editor = window.layersEditorInstance;
			const layers = editor.stateManager.get( 'layers' );
			const rect = layers.find( ( l ) => l.type === 'rectangle' );
			delete rect.name;
			rect.strokeWidth = 150;
			editor.markDirty();
		} );

		const saveFailurePromise2 = page.waitForResponse( ( resp ) =>
			resp.url().split( '?' )[ 0 ] === base + '/api.php' && ( resp.request().postData() || '' ).includes( 'action=layerspublish' ),
			{ timeout: 30000 }
		);
		await page.locator( '.save-button' ).click();
		const failureResponse2 = await saveFailurePromise2;
		const failureData2 = await failureResponse2.json();
		expect( failureData2.error?.code ).toBe( 'layers-invalid-snapshot' );

		// Check the notification names the layer ID ("layer_rect") and property ("strokeWidth"),
		// and does not use the old name ("Warning box")
		const serverErrorNotification2 = page.locator( '.mw-notification' ).filter( {
			hasText: 'layer_rect'
		} );
		await expect( serverErrorNotification2 ).toBeVisible();
		await expect( serverErrorNotification2 ).toContainText( 'layer_rect' );
		await expect( serverErrorNotification2 ).toContainText( 'strokeWidth' );
		await expect( serverErrorNotification2 ).not.toContainText( 'Warning box' );

		// Check page history is unchanged (still rev1)
		const historyAfterRefusal2 = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids',
			rvlimit: 1
		} );
		const latestRevAfterRefusal2 = historyAfterRefusal2.query.pages[ 0 ].revisions[ 0 ].revid;
		expect( latestRevAfterRefusal2 ).toBe( rev1 );

		// Check editor still shows unsaved changes and holds 150
		await expect( page.locator( '.save-button' ) ).toHaveClass( /has-changes/ );
		const isDirty2 = await page.evaluate( () => window.layersEditorInstance.hasUnsavedChanges() );
		expect( isDirty2 ).toBe( true );
		const strokeValueInState2 = await page.evaluate( () => {
			const layers = window.layersEditorInstance.stateManager.get( 'layers' );
			const rect = layers.find( ( l ) => l.type === 'rectangle' );
			return rect ? rect.strokeWidth : null;
		} );
		expect( strokeValueInState2 ).toBe( 150 );
	} finally {
		// =========================================================================
		// Step 6: Restore owner to recorded baseline text and snapshot
		// =========================================================================
		if ( needsRestore && lastOwnedRevision ) {
			const cleanupRes = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ),
				maintext: initialMainText,
				summary: 'J79: restore baseline after acceptance run',
				token: csrfToken
			}, true );
			expect( cleanupRes.layerspublish?.result ).toBe( 'Success' );

			const verifyClean = await api( {
				action: 'query', prop: 'revisions', titles: owner,
				rvprop: 'ids|content', rvslots: '*'
			} );
			const restored = verifyClean.query.pages[ 0 ];
			expect( restored.pageid ).toBe( pageId );
			expect( restored.revisions[ 0 ].revid ).toBe( cleanupRes.layerspublish.revid );
			expect( restored.revisions[ 0 ].parentid ).toBe( lastOwnedRevision );
			expect( restored.revisions[ 0 ].slots ).toEqual( initialRev.slots );
		}
	}
} );
