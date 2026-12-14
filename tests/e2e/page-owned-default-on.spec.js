/* eslint-env node */
/** HIST-3. A new content page can start a layer set. A Project page cannot. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture, readOwner } = require( './helpers/history-fixture' );

test.afterEach( verifyHistoryFixture );

test( 'drawings on by default for content pages and disabled for Project: pages (HIST-3)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { owner, api, base, config, isolated, migrated } = await historyFixture( context, 'default' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
	const initialPageData = await readOwner( api, owner );
	const ownerPageId = initialPageData.pageid;
	expect( Number.isInteger( ownerPageId ) ).toBe( true );

	const initialRev = initialPageData.revisions[ 0 ];
	const initialRevId = initialRev.revid;
	const initialMainText = initialRev.slots.main.content;
	const serverTime = Date.parse( ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general.time );
	const diffMinutes = ( serverTime - new Date( initialRev.timestamp ).getTime() ) / 60000;
	const isPrecedingTestCleanup = !isolated && initialRev.user === config.username &&
		initialMainText === 'Dedicated automated Layers history acceptance page.';
	if ( diffMinutes < 10 && !isPrecedingTestCleanup ) {
		throw new Error( `Owner ${ owner } was modified ${ diffMinutes.toFixed( 1 ) } minutes ago (within last 10 minutes); stopping per J65 wiki rules` );
	}

	// Verify owner starts in known baseline state
	const initialLayers = await api( { action: 'layersread', owner, revid: String( initialRevId ) } );
	const initialSnapshot = initialLayers.layersread.snapshot;
	expect( initialMainText ).toBe( 'Dedicated automated Layers history acceptance page.' );
	expect( initialSnapshot.surfaces.map( ( s ) => [ s.id, s.kind, s.label ] ) )
		.toEqual( [ [ 'presentation', 'slide', 'Welcome Slide' ] ] );
	const probeTitle = isolated ? owner + '_content' : 'Layers D2 probe';
	const projectProbeTitle = 'Project:' + probeTitle;
	const read = async ( title ) => {
		const query = await api( { action: 'query', titles: title, prop: 'revisions',
			rvprop: 'ids|user|comment|tags|content', rvslots: '*' } );
		return query.query.pages[ 0 ];
	};
	// The disposable probes persist for readback. Never reset an unrelated page.
	const create = async ( title ) => {
		const result = await api( { action: 'edit', title, createonly: 1, text: '{{#Slide:D2 slide}}',
			token: csrfToken }, true );
		expect( result.edit?.result ).toBe( 'Success' );
		if ( migrated ) {
			return result.edit;
		}
		const bound = await api( { action: 'edit', title, baserevid: result.edit.newrevid,
			text: `{{#Slide:${ result.edit.pageid }:D2 slide}}`, token: csrfToken }, true );
		expect( bound.edit?.result ).toBe( 'Success' );
		return bound.edit;
	};
	for ( const title of [ probeTitle, projectProbeTitle ] ) {
		expect( ( await read( title ) ).missing, 'Use a fresh pair of synthetic probes' ).toBe( true );
	}
	// Helper to select tools from the toolbar
	const selectToolbarTool = async ( toolId, groupId = null ) => {
		if ( groupId ) {
			const dropdown = page.locator( `.tool-dropdown[data-group-id="${ groupId }"]` );
			const menu = dropdown.locator( '.tool-dropdown-menu' );
			if ( !( await menu.isVisible() ) ) {
				await dropdown.locator( '.tool-dropdown-trigger' ).click();
				await expect( menu ).toBeVisible();
			}
			await dropdown.locator( `.tool-dropdown-item[data-tool="${ toolId }"]` ).click();
			await expect( menu ).not.toBeVisible();
		} else {
			await page.locator( `.tool-button[data-tool="${ toolId }"]` ).click();
		}
	};

	// Helper to map canvas logical coordinates to screen client coordinates
	const canvasToClient = async ( x, y ) => {
		const canvas = page.locator( '.layers-canvas' );
		const box = await canvas.boundingBox();
		return {
			x: box.x + x * ( box.width / 800 ),
			y: box.y + y * ( box.height / 600 )
		};
	};

	// Helper to draw a rectangle on canvas
	const drawRectangle = async () => {
		await selectToolbarTool( 'rectangle', 'shapes' );
		const start = await canvasToClient( 50, 50 );
		await page.mouse.move( start.x, start.y );
		await page.mouse.down();
		const end = await canvasToClient( 200, 150 );
		await page.mouse.move( end.x, end.y );
		await page.mouse.up();
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length > 0 );
	};
	const action = '.layers-viewer-overlay-btn--edit';
	const probe = await create( probeTitle );
	const url = ( title ) => base + '/index.php?title=' + encodeURIComponent( title );
	await page.goto( url( probeTitle ) );
	const first = page.locator( '.layers-creation-slide' );
	await expect( first.locator( action ) ).toBeAttached();
	expect( JSON.parse( await first.getAttribute( 'data-layers-creation' ) ).slice( 0, 3 ) )
		.toEqual( [ probe.pageid, probe.newrevid, 'slide' ] );
	await first.hover();
	await first.locator( action ).click();
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
	await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: D2 slide' );

	// Draw a rectangle
	await drawRectangle();
	const d2Layers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	expect( d2Layers.length ).toBe( 1 );
	expect( d2Layers[ 0 ].type ).toBe( 'rectangle' );

	// Save with empty summary
	const summaryInput = page.getByLabel( 'Summary:' );
	await expect( summaryInput ).toHaveValue( '' );

	const saveD2Promise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
		( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
	await page.locator( '.save-button' ).click();
	const saveD2Res = await ( await saveD2Promise ).json();
	expect( saveD2Res.layerspublish?.result ).toBe( 'Success' );
	const d2Rev = saveD2Res.layerspublish.revid;
	expect( d2Rev ).toBeGreaterThan( probe.newrevid );
	await expect.poll( async () => {
		const revision = ( await read( probeTitle ) ).revisions[ 0 ];
		expect( revision ).toMatchObject( { revid: d2Rev, parentid: probe.newrevid,
			user: config.username, comment: 'Added layer set “D2 slide”' } );
		return revision.tags;
	} ).toContain( 'layers-page-drawing' );
	const saved = ( await api( { action: 'layersread', owner: probeTitle, revid: d2Rev } ) ).layersread.snapshot;
	expect( saved.surfaces[ 0 ].layers[ 0 ].type ).toBe( 'rectangle' );
	await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
	await page.goto( url( probeTitle ) );
	const host = page.locator( `.layers-bound-slide[data-layers-revision="${ d2Rev }"]` );
	await expect( host.locator( 'canvas' ) ).toBeVisible();
	await host.hover();
	await expect( host.locator( action ) ).toBeVisible();
	const project = await create( projectProbeTitle );
	await page.goto( url( projectProbeTitle ) );
	await page.waitForLoadState( 'networkidle' );
	await expect( page.locator( action ) ).toHaveCount( 0 );
	const refused = await api( { action: 'layerspublish', owner: projectProbeTitle, baserevid: project.newrevid,
		data: JSON.stringify( saved ), token: csrfToken }, true );
	expect( refused.error?.code ).toBe( 'layers-publication-disabled' );
	expect( ( await read( projectProbeTitle ) ).revisions[ 0 ].revid ).toBe( project.newrevid );

	let lastOwnedRevision;
	try {
		await page.goto( `${ base }/index.php?` + new URLSearchParams( {
			title: 'Special:EditLayersPage',
			owner,
			revid: String( initialRevId ),
			surface: 'presentation'
		} ) );

		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length > 0 );
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: Welcome Slide' );

		// Move a layer
		const ownerLayerItem = page.locator( '.layer-item:not(.background-layer-item)' ).first();
		await ownerLayerItem.locator( '.layer-grab-area' ).click();
		await page.evaluate( () => document.activeElement && document.activeElement.blur() );
		const origOwnerY = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].y );
		await page.keyboard.press( 'ArrowDown' );
		await page.waitForFunction( ( y ) => {
			const l = window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ];
			return l && l.y !== y;
		}, origOwnerY );

		// Save
		const saveOwnerPromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const saveOwnerRes = await ( await saveOwnerPromise ).json();
		expect( saveOwnerRes.layerspublish?.result ).toBe( 'Success' );
		const revOwner = saveOwnerRes.layerspublish.revid;
		expect( revOwner ).toBeGreaterThan( initialRevId );
		const current = ( await readOwner( api, owner ) ).revisions[ 0 ];
		expect( current ).toMatchObject( { revid: revOwner, parentid: initialRevId, user: config.username } );
		lastOwnedRevision = revOwner;
		expect( JSON.parse( current.slots.layers.content ).surfaces[ 0 ].layers[ 0 ].y ).toBe( origOwnerY + 1 );
	} finally {
		if ( lastOwnedRevision ) {
			const restored = await api( { action: 'layerspublish', owner, baserevid: lastOwnedRevision,
				data: JSON.stringify( initialSnapshot ), token: csrfToken }, true );
			expect( restored.layerspublish?.result ).toBe( 'Success' );
			const latest = ( await readOwner( api, owner ) ).revisions[ 0 ];
			expect( latest.revid ).toBe( restored.layerspublish.revid );
			expect( latest.parentid ).toBe( lastOwnedRevision );
			expect( latest.slots ).toEqual( initialRev.slots );
		}
	}
} );
