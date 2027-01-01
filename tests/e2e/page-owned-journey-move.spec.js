/* eslint-env node */
/** M4 · OPS-3/4, UI-3/7, HIST-4/6. Move a page with a saved layer set. */
const { test, expect } = require( '@playwright/test' );
const { editorJourney, verifyHistoryFixture } = require( './helpers/editor-journey' );

test.afterEach( verifyHistoryFixture );

test.describe.configure( { mode: 'serial' } );

test( 'page-owned drawing survives native move, editing, history restore, and move back', async ( { page, context } ) => {
	test.setTimeout( 360000 );
	page.setDefaultTimeout( 30000 );
	const journey = await editorJourney( context, 'move' );
	const { api, owner, pageId, initialMainText, initialRevId, initialSnapshot, base, csrfToken } = journey;
	const movedTitle = owner + '_moved';
	const rights = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights' } ) ).query.userinfo.rights;
	if ( process.env.LAYERS_HISTORY_HOSTED === '1' ) {
		expect( rights ).toEqual( expect.arrayContaining( [ 'move', 'suppressredirect' ] ) );
	}
	test.skip( !rights.includes( 'move' ) || !rights.includes( 'suppressredirect' ),
		'Test account requires move and suppressredirect for both moves' );
	await journey.missing( movedTitle );

	try {
		// 2. Seed one bound slide by exact-base publication, as existing specs do, and record the PageID.
		const surfaceId = 'slide_journey_move';
		const binding = `v1:${ pageId }:${ surfaceId }`;
		const embedText = `{{#Slide:WelcomePresentation|layersbinding=${ binding }|width=400}}`;
		const seedMainText = `${ initialMainText }\n\n== Move Continuity Section ==\n${ embedText }`;

		const seededSnapshot = {
			schemaVersion: 1,
			surfaces: [
				...initialSnapshot.surfaces,
				{
					id: surfaceId,
					kind: 'slide',
					label: 'Move Continuity Slide',
					canvas: {
						width: 800,
						height: 600,
						backgroundColor: '#ffffff',
						backgroundVisible: true,
						backgroundOpacity: 1
					},
					layers: [
						{
							id: 'move_rect',
							type: 'rectangle',
							x: 50,
							y: 50,
							width: 200,
							height: 100,
							fill: '#ff0000',
							stroke: 'none'
						},
						{
							id: 'move_text',
							type: 'text',
							x: 60,
							y: 80,
							text: 'Move Continuity Text',
							fontSize: 20,
							color: '#000000'
						}
					],
					readingOrder: [ 'move_rect', 'move_text' ]
				}
			]
		};

		const seedPub = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( initialRevId ),
			data: JSON.stringify( seededSnapshot ),
			maintext: seedMainText,
			summary: 'J65b: seed bound slide before move',
			token: csrfToken
		}, true );
		expect( seedPub.layerspublish?.result ).toBe( 'Success' );
		const preMoveRevId = seedPub.layerspublish.revid;

		await journey.accept( preMoveRevId );
		await journey.move( movedTitle );

		// Check the rectangle at the moved title.
		await page.goto( `${ base }/index.php?title=${ movedTitle }` );
		const movedSlideCanvas = page.locator( '.layers-bound-slide canvas' ).first();
		await expect( movedSlideCanvas ).toBeVisible();
		// At (60, 60), the rectangle is red [255, 0, 0, 255]
		await expect.poll( () => movedSlideCanvas.evaluate( ( c ) =>
			Array.from( c.getContext( '2d' ).getImageData( 60, 60, 1, 1 ).data ) ) ).toEqual( [ 255, 0, 0, 255 ] );

		await journey.open( page, surfaceId );

		const beforeEdit = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		await page.locator( '.layer-item[data-layer-id="move_rect"] .layer-grab-area' ).click();
		await page.keyboard.press( 'ArrowRight' );
		const editedLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( editedLayers.find( l => l.id === 'move_rect' ).x )
			.toBe( beforeEdit.find( l => l.id === 'move_rect' ).x + 1 );

		const savePromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const savedRes = await ( await savePromise ).json();
		expect( savedRes.layerspublish?.result ).toBe( 'Success' );
		const postEditRevId = savedRes.layerspublish.revid;
		expect( postEditRevId ).toBeGreaterThan( preMoveRevId );
		await journey.accept( postEditRevId );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );

		// Check the saved revision: tagged layers-page-drawing
		const historyAfterEdit = ( await api( {
			action: 'query',
			prop: 'revisions',
			titles: movedTitle,
			rvprop: 'ids|tags',
			rvlimit: 2
		} ) ).query.pages[ 0 ].revisions;
		expect( historyAfterEdit[ 0 ].revid ).toBe( postEditRevId );
		expect( historyAfterEdit[ 0 ].tags ).toContain( 'layers-page-drawing' );

		// Check the history link to the pre-move revision
		await page.goto( `${ base }/index.php?title=${ movedTitle }&action=history` );
		const preMoveHistoryLink = page.locator( `a.layers-history-view-link[href*="revid=${ preMoveRevId }"][href*="surface=${ surfaceId }"]` );
		await expect( preMoveHistoryLink ).toHaveCount( 1 );
		await expect( preMoveHistoryLink ).toBeVisible();

		// Check layersread with the new title
		const readMoved = await api( {
			action: 'layersread',
			owner: movedTitle,
			revid: String( postEditRevId )
		} );
		const movedSurface = readMoved.layersread?.snapshot?.surfaces.find( ( s ) => s.id === surfaceId );
		expect( movedSurface?.layers ).toEqual( editedLayers );

		// At the moved title, open the pre-edit layer set from page history
		// and use Restore this version.
		await Promise.all( [
			page.waitForNavigation(),
			preMoveHistoryLink.click()
		] );

		await expect( page.locator( '.ext-layers-historical-canvas' ) ).toBeVisible();
		await test.info().attach( 'moved-history', {
			contentType: 'image/png', body: await page.locator( '#mw-content-text' ).screenshot()
		} );

		// A Restore must retain the page text and recover the original layer set.
		const preRestoreQuery = await api( {
			action: 'query',
			prop: 'revisions',
			titles: movedTitle,
			rvprop: 'content',
			rvslots: 'main'
		} );
		const preRestoreText = preRestoreQuery.query.pages[ 0 ].revisions[ 0 ].slots.main.content;

		const restored = await journey.restore( page );
		await journey.accept( restored );

		// Check the page shows that version again (pixel check: red at (50, 55))
		const restoredCanvas = page.locator( '.layers-bound-slide canvas' ).first();
		await expect( restoredCanvas ).toBeVisible();
		await expect.poll( () => restoredCanvas.evaluate( ( c ) =>
			Array.from( c.getContext( '2d' ).getImageData( 50, 55, 1, 1 ).data ) ) ).toEqual( [ 255, 0, 0, 255 ] );

		// Check history gained exactly one tagged revision, and the page text did not change
		const historyAfterRestore = ( await api( {
			action: 'query',
			prop: 'revisions',
			titles: movedTitle,
			rvprop: 'ids|tags|comment|content',
			rvslots: 'main',
			rvlimit: 5
		} ) ).query.pages[ 0 ].revisions;
		const restoredRev = historyAfterRestore[ 0 ];
		expect( restoredRev.revid ).toBe( restored );
		expect( restoredRev.revid ).toBeGreaterThan( postEditRevId );
		expect( restoredRev.tags ).toContain( 'layers-page-drawing' );
		expect( restoredRev.slots.main.content ).toBe( preRestoreText );

		const snapshot = ( await api( { action: 'layersread', owner: movedTitle, revid: restored } ) ).layersread.snapshot;
		expect( snapshot ).toEqual( seededSnapshot );
		await journey.move( owner );

		// Check the layer set at its original title.
		await page.goto( `${ base }/index.php?title=${ owner }` );
		const originalCanvas = page.locator( '.layers-bound-slide canvas' ).first();
		await expect( originalCanvas ).toBeVisible();
		await expect.poll( () => originalCanvas.evaluate( ( c ) =>
			Array.from( c.getContext( '2d' ).getImageData( 50, 55, 1, 1 ).data ) ) ).toEqual( [ 255, 0, 0, 255 ] );

	} finally {
		await journey.cleanup();
	}
} );
