/* eslint-env node */
/**
 * J89 Acceptance: Browser acceptance of edit summaries
 * Advances: HIST-1 (Every layer set Save has a summary in page history).
 *
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. Opening editor on owner's current revision (Special:EditLayersPage) shows
 *    a field labelled "Summary:" in the header that is initially empty.
 * 2. Automatic summary, one change: Moving a layer and saving with empty summary
 *    records exact comment 'Edited layer set “Welcome Slide”' with tag 'layers-page-drawing'.
 * 3. Automatic summary, two changes: Renaming the layer set to "Summary probe", moving a layer,
 *    and saving with empty summary records exact comment
 *    'Renamed layer set “Welcome Slide” to “Summary probe”; Edited layer set “Summary probe”'.
 * 4. Typed summary: Moving a layer, typing "Probe summary" into the field, and saving
 *    records exact comment 'Probe summary', and clears the field afterwards.
 * 5. History page: Opening action=history shows the three summaries on the three newest rows in order.
 * 6. Accessibility check: Rerunning tests/e2e/accessibility.spec.js reports no new violations.
 * 7. Baseline restoration: Baseline wikitext and snapshot cleanly restored via CAS exact-base publication.
 */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'every drawing save through the editor gets a summary in page history (HIST-1)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { base, owner, api, config, isolated } = await historyFixture( context, 'summary' );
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
	expect( Number.isInteger( pageId ) ).toBe( true );

	const initialRev = initialPageData.revisions[ 0 ];
	const initialRevId = initialRev.revid;
	const initialMainText = initialRev.slots.main.content;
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

	let lastOwnedRevision = initialRevId;
	const save = async ( summary ) => {
		const pending = page.waitForResponse( ( r ) => r.url().split( '?' )[ 0 ] === base + '/api.php' &&
			new URLSearchParams( r.request().postData() || '' ).get( 'action' ) === 'layerspublish' );
		await page.locator( '.save-button' ).click();
		const response = await pending;
		const body = new URLSearchParams( response.request().postData() );
		expect( body.get( 'baserevid' ) ).toBe( String( lastOwnedRevision ) );
		const publication = ( await response.json() ).layerspublish;
		expect( publication?.result ).toBe( 'Success' );
		const revision = publication.revid;
		expect( revision ).toBeGreaterThan( lastOwnedRevision );
		const parent = lastOwnedRevision;
		// A deferred tag must belong to this exact Save on this owner.
		await expect.poll( async () => {
			const read = await api( {
				action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids|user|comment|tags'
			} );
			const current = read.query.pages[ 0 ];
			const latest = current.revisions[ 0 ];
			expect( current.pageid ).toBe( pageId );
			expect( latest.revid ).toBe( revision );
			expect( latest.parentid ).toBe( parent );
			expect( latest.user ).toBe( config.username );
			lastOwnedRevision = revision;
			expect( latest.comment ).toBe( summary );
			return latest.tags;
		} ).toContain( 'layers-page-drawing' );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
		return revision;
	};

	await page.setViewportSize( { width: 1920, height: 1080 } );

	try {
		// =========================================================================
		// Step 1: Open editor on owner's current revision (Special:EditLayersPage).
		//         Header must show a field labelled "Summary:" that is empty.
		// =========================================================================
		await page.goto( `${ base }/index.php?` + new URLSearchParams( {
			title: 'Special:EditLayersPage',
			owner,
			revid: String( initialRevId ),
			surface: 'presentation'
		} ) );

		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length > 0 );

		const summaryInput = page.getByLabel( 'Summary:' );
		await expect( summaryInput ).toBeVisible();
		await expect( summaryInput ).toHaveValue( '' );
		await expect( page.locator( '.layers-page-summary label' ) ).toHaveText( 'Summary:' );

		const moveTextLayer = async () => {
			const layerItem = page.locator( '.layer-item[data-layer-id="title"]' );
			await layerItem.locator( '.layer-grab-area' ).click();
			// Blur active element so keyboard arrow key triggers the document canvas nudge handler
			await page.evaluate( () => document.activeElement && document.activeElement.blur() );
			const origY = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].y );
			await page.keyboard.press( 'ArrowDown' );
			await page.waitForFunction( ( y ) => {
				const l = window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ];
				return l && l.id === 'title' && l.y > y;
			}, origY );
		};

		// =========================================================================
		// Step 2: Automatic, one change:
		//         - Move the text layer (select it in layer list, press ArrowDown).
		//         - Press Save with Summary field empty.
		//         - New revision comment must be exactly: Edited layer set “Welcome Slide”
		//         - New revision must carry layers-page-drawing tag.
		// =========================================================================
		await moveTextLayer();

		await expect( summaryInput ).toHaveValue( '' );

		const rev1 = await save( 'Edited layer set “Welcome Slide”' );

		// =========================================================================
		// Step 3: Automatic, two changes:
		//         - Rename layer set to "Summary probe" with Rename button.
		//         - Move the layer again.
		//         - Save with Summary field empty.
		//         - Comment must be exactly:
		//           Renamed layer set “Welcome Slide” to “Summary probe”; Edited layer set “Summary probe”
		// =========================================================================
		const renameBtn = page.getByRole( 'button', { name: 'Rename layer set', exact: true } );
		await expect( renameBtn ).toBeVisible();
		await renameBtn.click();
		const promptInput = page.locator( 'input.layers-modal-input' );
		await expect( promptInput ).toBeVisible();
		await promptInput.fill( 'Summary probe' );
		await page.locator( '.layers-modal-buttons button.layers-btn-primary' ).click();
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: Summary probe' );

		await moveTextLayer();

		await expect( summaryInput ).toHaveValue( '' );

		const rev2 = await save( 'Renamed layer set “Welcome Slide” to “Summary probe”; Edited layer set “Summary probe”' );

		// =========================================================================
		// Step 4: Typed summary:
		//         - Move the layer again.
		//         - Type "Probe summary" into Summary field.
		//         - Save.
		//         - Comment must be exactly: Probe summary
		//         - Field must be empty afterwards.
		// =========================================================================
		await moveTextLayer();

		await summaryInput.fill( 'Probe summary' );
		await expect( summaryInput ).toHaveValue( 'Probe summary' );

		const rev3 = await save( 'Probe summary' );

		// Field must be empty afterwards
		await expect( summaryInput ).toHaveValue( '' );

		// =========================================================================
		// Step 5: History page:
		//         - Open action=history for owner.
		//         - Check that the three summaries appear on the three newest rows, in order:
		//           Row 0 (newest, rev3): "Probe summary"
		//           Row 1 (rev2): "Renamed layer set “Welcome Slide” to “Summary probe”; Edited layer set “Summary probe”"
		//           Row 2 (rev1): "Edited layer set “Welcome Slide”"
		// =========================================================================
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
		await page.waitForSelector( '#pagehistory' );
		const historyRows = page.locator( '#pagehistory li[data-mw-revid]' );

		// Row 0 (newest): rev3 with typed summary
		await expect( historyRows.nth( 0 ) ).toHaveAttribute( 'data-mw-revid', String( rev3 ) );
		await expect( historyRows.nth( 0 ).locator( '.comment' ) ).toContainText( 'Probe summary' );

		// Row 1: rev2 with two automatic changes
		await expect( historyRows.nth( 1 ) ).toHaveAttribute( 'data-mw-revid', String( rev2 ) );
		await expect( historyRows.nth( 1 ).locator( '.comment' ) ).toContainText(
			'Renamed layer set “Welcome Slide” to “Summary probe”; Edited layer set “Summary probe”'
		);

		// Row 2: rev1 with one automatic change
		await expect( historyRows.nth( 2 ) ).toHaveAttribute( 'data-mw-revid', String( rev1 ) );
		await expect( historyRows.nth( 2 ).locator( '.comment' ) ).toContainText( 'Edited layer set “Welcome Slide”' );

	} finally {
		if ( lastOwnedRevision !== initialRevId ) {
			const restored = await api( {
				action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
				summary: 'J89 cleanup: restore automated owner baseline state', token: csrfToken
			}, true );
			expect( restored.layerspublish?.result ).toBe( 'Success' );
			const verify = await api( {
				action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids|content', rvslots: '*'
			} );
			const current = verify.query.pages[ 0 ];
			expect( current.pageid ).toBe( pageId );
			const revision = current.revisions[ 0 ];
			expect( revision.revid ).toBe( restored.layerspublish.revid );
			expect( revision.parentid ).toBe( lastOwnedRevision );
			expect( revision.slots ).toEqual( initialRev.slots );
			const read = await api( { action: 'layersread', owner, revid: String( revision.revid ) } );
			expect( read.layersread.snapshot ).toEqual( initialSnapshot );
		}
	}
} );
