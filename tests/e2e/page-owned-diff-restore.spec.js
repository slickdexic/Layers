/* eslint-env node */
/**
 * J81 Acceptance: Diff pages and the viewer's restore in Chromium
 * Advances: HIST-2, TYPES-4.
 *
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. A diff shows each changed layer set at both revisions and omits unchanged sets.
 * 2. The left side reads layersread at revision A and the right at B; centre pixel of left canvas is red and right blue.
 * 3. A text-only edit shows no .layers-drawing-diff section.
 * 4. "Restore this version" on Special:ViewLayersPage makes exactly one new revision D tagged layers-page-drawing
 *    whose summary names the layer set and revision A, main text equals revision C, and snapshot has red fill.
 * 5. Going back to the form and pressing Restore again saves nothing and informs the user.
 * 6. Restore button is not offered for revision D (current version) or for anonymous readers.
 * 7. Exact-base CAS cleanup restores baseline wikitext and initial snapshot.
 */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );
const { assertConfirmedReturn } = require( './helpers/history-navigation-witness' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'diff pages show drawing changes, text-only diffs omit them, and viewer restore creates revision D', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, config, isolated, owner } = await historyFixture( context, 'diff' );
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

	const surfaceId = 'slide_diff_probe';
	const binding = `v1:${ pageId }:${ surfaceId }`;

	try {
		// =========================================================================
		// Step 1: Make three revisions by exact-base publication:
		//   A: recorded snapshot + bound slide "Diff probe" (fill #ff0000) + embed
		//   B: same, with fill #0000ff
		//   C: B's layer sets unchanged; main text + one extra sentence
		// =========================================================================
		needsRestore = true;

		// Revision A: red rectangle
		const surfaceA = {
			id: surfaceId,
			kind: 'slide',
			label: 'Diff probe',
			canvas: {
				width: 800,
				height: 600,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'rect_diff',
					type: 'rectangle',
					x: 0,
					y: 0,
					width: 800,
					height: 600,
					fill: '#ff0000'
				}
			],
			readingOrder: [ 'rect_diff' ]
		};

		const snapshotA = {
			schemaVersion: 1,
			surfaces: [
				...( initialSnapshot.surfaces || [] ),
				surfaceA
			]
		};

		const mainTextA = `${ initialMainText }\n\n== Diff Probe ==\n{{#Slide:DiffProbe|layersbinding=${ binding }|width=800}}`;

		const pubA = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( initialRevId ),
			data: JSON.stringify( snapshotA ),
			maintext: mainTextA,
			summary: 'J81 revision A: add Diff probe slide with red rectangle',
			token: csrfToken
		}, true );
		expect( pubA.layerspublish?.result ).toBe( 'Success' );
		const revA = pubA.layerspublish.revid;
		expect( revA ).toBeGreaterThan( initialRevId );
		lastOwnedRevision = revA;

		// Revision B: blue rectangle
		const surfaceB = {
			...surfaceA,
			layers: [
				{
					...surfaceA.layers[ 0 ],
					fill: '#0000ff'
				}
			]
		};

		const snapshotB = {
			schemaVersion: 1,
			surfaces: [
				...( initialSnapshot.surfaces || [] ),
				surfaceB
			]
		};

		const mainTextB = mainTextA;

		const pubB = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( revA ),
			data: JSON.stringify( snapshotB ),
			maintext: mainTextB,
			summary: 'J81 revision B: update Diff probe fill to blue',
			token: csrfToken
		}, true );
		expect( pubB.layerspublish?.result ).toBe( 'Success' );
		const revB = pubB.layerspublish.revid;
		expect( revB ).toBeGreaterThan( revA );
		lastOwnedRevision = revB;

		// Revision C: B's drawings unchanged; main text plus one extra sentence
		const mainTextC = `${ mainTextB }\n\nThis is an extra sentence for revision C.`;

		const pubC = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( revB ),
			data: JSON.stringify( snapshotB ),
			maintext: mainTextC,
			summary: 'J81 revision C: text-only change with extra sentence',
			token: csrfToken
		}, true );
		expect( pubC.layerspublish?.result ).toBe( 'Success' );
		const revC = pubC.layerspublish.revid;
		expect( revC ).toBeGreaterThan( revB );
		lastOwnedRevision = revC;

		// =========================================================================
		// Step 2: Open diff B against A:
		//   - One "Layer set changes" section (.layers-drawing-diff)
		//   - One pair, for "Diff probe" only (baseline layer set did not change)
		//   - Left reads A, right reads B
		//   - Centre pixel of left canvas is red and right blue
		// =========================================================================
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&diff=${ revB }&oldid=${ revA }` );

		const diffSection = page.locator( '.layers-drawing-diff' );
		await expect( diffSection ).toBeVisible();
		expect( await diffSection.count() ).toBe( 1 );

		const pairs = diffSection.locator( '.layers-drawing-diff__pair' );
		expect( await pairs.count() ).toBe( 1 );

		const leftView = pairs.locator( `.layers-drawing-diff-view[data-layers-revision="${ revA }"]` );
		const rightView = pairs.locator( `.layers-drawing-diff-view[data-layers-revision="${ revB }"]` );
		await expect( leftView ).toBeVisible();
		await expect( rightView ).toBeVisible();
		expect( await leftView.getAttribute( 'data-layers-binding' ) ).toBe( binding );
		expect( await rightView.getAttribute( 'data-layers-binding' ) ).toBe( binding );

		const leftCanvas = leftView.locator( 'canvas' );
		const rightCanvas = rightView.locator( 'canvas' );
		await expect( leftCanvas ).toBeVisible();
		await expect( rightCanvas ).toBeVisible();

		// An attached canvas can still be waiting for its revision to paint.
		const centre = ( canvas ) => canvas.evaluate( ( c ) => Array.from( c.getContext( '2d' )
			.getImageData( Math.floor( c.width / 2 ), Math.floor( c.height / 2 ), 1, 1 ).data ) );
		await expect.poll( () => centre( leftCanvas ) ).toEqual( [ 255, 0, 0, 255 ] );
		await expect.poll( () => centre( rightCanvas ) ).toEqual( [ 0, 0, 255, 255 ] );

		// =========================================================================
		// Step 3: Open diff C against B: no .layers-drawing-diff section
		// =========================================================================
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&diff=${ revC }&oldid=${ revB }` );
		await expect( page.locator( '.diff-addedline' ).filter( {
			hasText: 'This is an extra sentence for revision C.'
		} ) ).toBeVisible();
		await expect( page.locator( '.layers-drawing-diff' ) ).toHaveCount( 0 );

		// =========================================================================
		// Step 4: On page history, follow revision A's "Diff probe" viewer link:
		//   - Intro names "Diff probe"
		//   - "Restore this version" button is shown
		//   - Press it -> exactly one new revision D tagged layers-page-drawing
		//   - Summary names "Diff probe" and revision A
		//   - D's main text equals C's
		//   - D's snapshot: slide fill is #ff0000, baseline equals recorded one
		//   - Record where browser lands
		// =========================================================================
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );

		const historyLink = page.locator( `a.layers-history-view-link[href*="revid=${ revA }&"][href*="surface=${ surfaceId }"]` );
		await expect( historyLink ).toBeVisible();
		expect( await historyLink.textContent() ).toContain( 'Diff probe' );

		await Promise.all( [
			page.waitForNavigation(),
			historyLink.click()
		] );

		// Verify on Special:ViewLayersPage
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		expect( decodeURIComponent( page.url() ) ).toContain( 'Special:ViewLayersPage' );
		expect( page.url() ).toContain( `revid=${ revA }` );
		expect( page.url() ).toContain( `surface=${ surfaceId }` );

		const introText = await page.locator( '#mw-content-text' ).textContent();
		expect( introText ).toContain( 'Diff probe' );

		const restoreButton = page.getByRole( 'button', { name: /Restore this version/i } );
		await expect( restoreButton ).toBeVisible();

		// Keep a second page on the exact same form to test submitting the stale form
		// after the first page has successfully restored revision A to revision D
		const staleFormPage = await context.newPage();
		await staleFormPage.goto( page.url() );
		const staleRestoreButton = staleFormPage.getByRole( 'button', { name: /Restore this version/i } );
		await expect( staleRestoreButton ).toBeVisible();

		// Press Restore this version on the primary page
		const [ restoredNavigation ] = await Promise.all( [
			page.waitForNavigation(),
			restoreButton.click()
		] );

		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );

		// Only adopt this form's exact child of C for cleanup. An unrelated edit must survive.
		const latest = async () => ( await api( {
			action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids|tags|user|comment|content',
			rvslots: 'main', rvlimit: 1
		} ) ).query.pages[ 0 ];
		const current = await latest();
		expect( current.pageid ).toBe( pageId );
		const latestRevData = current.revisions[ 0 ];
		const revD = latestRevData.revid;
		expect( revD ).toBeGreaterThan( revC );
		expect( latestRevData.parentid ).toBe( revC );
		expect( latestRevData.user ).toBe( config.username );
		expect( latestRevData.comment ).toContain( 'Diff probe' );
		expect( latestRevData.comment.replace( /,/g, '' ) ).toContain( String( revA ) );
		expect( latestRevData.slots.main.content ).toBe( mainTextC );
		lastOwnedRevision = revD;
		const restoreProof = await assertConfirmedReturn( page, { base, owner, pageId, revisionId: revD, navigation: restoredNavigation } );
		await test.info().attach( 'confirmed-diff-restore-return', { contentType: 'application/json', body: JSON.stringify( restoreProof ) } );
		await expect.poll( async () => {
			const result = await latest();
			const revision = result.revisions[ 0 ];
			return result.pageid === pageId && revision.revid === revD ? revision.tags : [];
		} ).toContain( 'layers-page-drawing' );

		// Verify snapshot in revision D
		const dLayers = await api( { action: 'layersread', owner, revid: String( revD ) } );
		const dSnapshot = dLayers.layersread.snapshot;
		const dProbe = dSnapshot.surfaces.find( ( s ) => s.id === surfaceId );
		expect( dProbe ).toBeDefined();
		expect( dProbe.layers[ 0 ].fill ).toBe( '#ff0000' );

		// Every layer set recorded in step 1 is unchanged in D
		for ( const recorded of initialSnapshot.surfaces ) {
			expect( dSnapshot.surfaces.find( ( s ) => s.id === recorded.id ) ).toEqual( recorded );
		}

		// =========================================================================
		// Step 5: Go back to form from step 4 and press button again:
		//   - In browser history (page.goBack()), the re-requested page no longer offers
		//     the button because revision A is now identical to current revision D.
		//   - Submitting the stale form (staleFormPage) with base=revC posts to the server.
		//   - Nothing is saved (latest revision is still D).
		//   - Observe message displayed on the page.
		// =========================================================================
		// Going back re-requests the viewer, which no longer offers revision A: it is now the current version
		await page.goBack();
		await expect( page.locator( '#layers-history-container' ) ).toHaveCount( 1 );
		expect( await page.getByRole( 'button', { name: /Restore this version/i } ).count() ).toBe( 0 );

		// Submit the stale form
		await Promise.all( [
			staleFormPage.waitForNavigation(),
			staleRestoreButton.click()
		] );

		// Verify latest revision is still D
		const revCheckAfterRepeat = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids'
		} );
		expect( revCheckAfterRepeat.query.pages[ 0 ].revisions[ 0 ].revid ).toBe( revD );
		expect( new URL( staleFormPage.url() ).searchParams.has( 'layerspostsave' ) ).toBe( false );

		// Check the notice displayed on the stale form page
		const stalePageContent = await staleFormPage.locator( '#mw-content-text' ).textContent();
		// eslint-disable-next-line no-console
		console.log( '[J81] Notice on stale form repeat submit:', stalePageContent );

		// Check what error message appears
		const matchesConflict = stalePageContent.includes( 'has changed since this version was opened' );
		const matchesUnavailable = stalePageContent.includes( 'cannot be restored' );
		// eslint-disable-next-line no-console
		console.log( `[J81] matchesConflict: ${ matchesConflict }, matchesUnavailable: ${ matchesUnavailable }` );
		expect( matchesConflict ).toBe( true );
		expect( matchesUnavailable ).toBe( false );

		await staleFormPage.close();

		// =========================================================================
		// Step 6: Check button is not offered:
		//   - for revision D (current version)
		//   - for revision A in a fresh unauthenticated browser context
		// =========================================================================
		await page.goto( `${ base }/index.php?title=Special:ViewLayersPage&owner=${ encodeURIComponent( owner ) }&revid=${ revD }&surface=${ surfaceId }` );
		await expect( page.locator( '#layers-history-container canvas' ) ).toBeVisible();
		await expect( page.getByRole( 'button', { name: /Restore this version/i } ) ).toHaveCount( 0 );

		// Anonymous context check
		const anonContext = await page.context().browser().newContext();
		const anonPage = await anonContext.newPage();
		await anonPage.goto( `${ base }/index.php?title=Special:ViewLayersPage&owner=${ encodeURIComponent( owner ) }&revid=${ revA }&surface=${ surfaceId }` );
		await expect( anonPage.locator( '#layers-history-container canvas' ) ).toBeVisible();
		await expect( anonPage.getByRole( 'button', { name: /Restore this version/i } ) ).toHaveCount( 0 );
		await anonContext.close();

	} finally {
		if ( needsRestore && lastOwnedRevision ) {
			const cleanupRes = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ),
				maintext: initialMainText,
				summary: 'J81 cleanup: restore automated owner state',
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
