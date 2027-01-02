/* eslint-env node */
/** HIST-2, HIST-4, DATA-1: native Undo, first Save, feed tags and exact restoration. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );
const { beforeNativeHistoryToolPublication } = require( './helpers/native-history-tools-second' );
const { assertConfirmedReturn } = require( './helpers/history-navigation-witness' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'page history undo links, feeds and permissions for drawing edits (HIST-2)', async ( { page, context } ) => {
	test.setTimeout( 240000 );

	const { base, owner, api, config, isolated, migrated } = await historyFixture( context, 'tools' );
	test.skip( !migrated, 'History tools require a migrated owner' );
	const tokens = ( await api( { action: 'query', meta: 'tokens', type: 'csrf|watch' } ) ).query.tokens;
	const csrfToken = tokens.csrftoken;
	const watchToken = tokens.watchtoken;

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
	expect( initialSnapshot.surfaces.map( ( s ) => s.label ) ).toEqual( [ 'Welcome Slide' ] );
	const initialTitleLayer = initialSnapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' );
	expect( initialTitleLayer ).toBeDefined();
	const initialX = initialTitleLayer.x;

	let lastOwnedRevision = initialRevId;
	const watchState = async () => {
		const read = await api( { action: 'query', prop: 'info', inprop: 'watched', titles: owner } );
		return !!read.query.pages[ 0 ].watched;
	};
	const watchedOriginally = await watchState();
	const latest = async () => {
		const read = await api( {
			action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|user|comment|tags|content', rvslots: '*'
		} );
		const current = read.query.pages[ 0 ];
		expect( current.pageid ).toBe( pageId );
		return current.revisions[ 0 ];
	};
	const acknowledge = async ( comment, revision = null ) => {
		const saved = await latest();
		expect( saved.parentid ).toBe( lastOwnedRevision );
		if ( revision !== null ) {
			expect( saved.revid ).toBe( revision );
		}
		expect( saved.user ).toBe( config.username );
		expect( saved.comment ).toBe( comment );
		lastOwnedRevision = saved.revid;
		return saved;
	};
	const expectTag = async ( revision ) => {
		await expect.poll( async () => {
			const current = await latest();
			expect( current.revid ).toBe( revision );
			return current.tags;
		} ).toContain( 'layers-page-drawing' );
	};
	const confirmHistoryPublication = async ( witness, revision ) => {
		if ( witness ) {
			await test.info().attach( 'native-history-second', { contentType: 'application/json',
				body: JSON.stringify( await witness.confirm( revision ) ) } );
		}
	};
	const checkTarget = async ( link, revision, surface, first ) => {
		const url = new URL( await link.getAttribute( 'href' ), base );
		expect( url.origin + url.pathname ).toBe( base + '/index.php' );
		expect( url.searchParams.get( 'title' ) ).toBe( 'Special:ViewLayersPage' );
		expect( url.searchParams.get( 'owner' ) ).toBe( owner );
		expect( url.searchParams.get( 'revid' ) ).toBe( String( revision ) );
		expect( url.searchParams.get( 'surface' ) ).toBe( surface );
		expect( url.searchParams.get( 'undoFirst' ) ).toBe( first ? '1' : null );
	};

	try {
		if ( !watchedOriginally ) {
			await api( { action: 'watch', titles: owner, token: watchToken }, true );
			expect( await watchState() ).toBe( true );
		}

		// =========================================================================
		// Part 1: A modified layer set gets its own Undo link
		// =========================================================================
		// Modify layer 'x' on 'Welcome Slide' from initialX to initialX + 50
		const modifiedSnapshot = JSON.parse( JSON.stringify( initialSnapshot ) );
		const modTitleLayer = modifiedSnapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' );
		modTitleLayer.x = initialX + 50;

		const editDrawingSummary = 'J101 test: edit Welcome Slide';
		const pubModifiedDrawing = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( modifiedSnapshot ),
			maintext: initialMainText,
			summary: editDrawingSummary,
			token: csrfToken
		}, true );
		expect( pubModifiedDrawing.layerspublish?.result ).toBe( 'Success' );
		const revModifiedDrawing = pubModifiedDrawing.layerspublish.revid;
		const revBeforeModified = lastOwnedRevision;
		await acknowledge( editDrawingSummary, revModifiedDrawing );
		await expectTag( revModifiedDrawing );

		// Check the watched edit while it is still the newest revision.
		const ownerTitle = owner.replace( /_/g, ' ' );

		// Contributions uses diff=prev. Match the actual revision ID in all feeds.
		for ( const [ title, selector ] of [
			[ 'RecentChanges&enhanced=0', '.mw-changeslist-line' ],
			[ 'Watchlist&enhanced=0', '.mw-changeslist-line' ],
			[ 'Contributions/' + encodeURIComponent( config.username ), 'ul.mw-contributions-list > li' ]
		] ) {
			await page.goto( `${ base }/index.php?title=Special:${ title }` );
			await page.waitForLoadState( 'networkidle' );
			const row = page.locator( `${ selector }[data-mw-revid="${ revModifiedDrawing }"]` )
				.filter( { hasText: ownerTitle } );
			await expect( row ).toBeVisible();
			await expect( row.locator( '.comment' ) ).toContainText( editDrawingSummary );
			await expect( row.locator( '.mw-tag-marker-layers-page-drawing' ) ).toBeVisible();
		}

		// Open action=history in the browser
		let previousHistoryResponse = await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
		await page.waitForLoadState( 'networkidle' );

		// Find the history line for revModifiedDrawing
		const topHistoryLine = page.locator( `li[data-mw-revid="${ revModifiedDrawing }"]` );
		const topTools = topHistoryLine.locator( '.mw-pager-tools' );
		await expect( topTools ).toBeVisible();

		// Core's undo link is replaced
		const coreUndoLink = topTools.locator( 'a[href*="undo="]' );
		await expect( coreUndoLink ).toHaveCount( 0 );

		// Layer set Undo link is present with exact attributes
		const drawingUndoLink = topTools.locator( '.layers-history-undo-link' );
		await expect( drawingUndoLink ).toBeVisible();
		await expect( drawingUndoLink ).toHaveText( 'undo layer set: Welcome Slide' );

		await checkTarget( drawingUndoLink, revBeforeModified, 'presentation', false );

		// Core's rollback remains available
		const rollbackLink = topTools.locator( '.mw-rollback-link a' );
		await expect( rollbackLink ).toBeVisible();

		// =========================================================================
		// Part 2: Restore the preceding version
		// =========================================================================
		await drawingUndoLink.click();
		await page.waitForLoadState( 'networkidle' );

		expect( page.url() ).toContain( 'Special:ViewLayersPage' );

		// Prior canvas is rendered
		const historyCanvas = page.locator( '#layers-history-container canvas' );
		await expect( historyCanvas ).toBeVisible( { timeout: 15000 } );

		// "Restore this version" button is present
		const restoreButton = page.locator( 'button[type="submit"]:has-text("Restore this version")' );
		await expect( restoreButton ).toBeVisible();

		// Read latest layers slot BEFORE restore
		const readBeforeRestore = await api( { action: 'layersread', owner, revid: String( lastOwnedRevision ) } );
		const titleXBefore = readBeforeRestore.layersread.snapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' ).x;
		expect( titleXBefore ).toBe( initialX + 50 );

		// Submit the restore form
		const [ restoredNavigation ] = await Promise.all( [ page.waitForNavigation(),
			page.waitForURL( url => url.searchParams.get( 'title' ) === owner ), restoreButton.click() ] );
		await page.waitForLoadState( 'networkidle' );

		// Redirected back to owner page
		expect( page.url() ).toContain( owner );

		const revRestored = await acknowledge(
			`Restored the layer set “Welcome Slide” from revision ${ revBeforeModified.toLocaleString( 'en-US' ) }`
		);
		const restoreProof = await assertConfirmedReturn( page, { base, owner, pageId, revisionId: revRestored.revid, navigation: restoredNavigation } );
		await test.info().attach( 'confirmed-restore-return', { contentType: 'application/json', body: JSON.stringify( restoreProof ) } );
		await expectTag( revRestored.revid );
		expect( revRestored.slots.main.content ).toBe( initialMainText );

		// PROVE RESTORE BY VALUE: read latest layers slot through API
		const readAfterRestore = await api( { action: 'layersread', owner, revid: String( lastOwnedRevision ) } );
		const restoredSnapshot = readAfterRestore.layersread.snapshot;
		const restoredTitleLayer = restoredSnapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' );
		expect( restoredTitleLayer.x ).toBe( initialX );
		expect( restoredSnapshot ).toEqual( initialSnapshot );

		// =========================================================================
		// Part 3: Text-only edit keeps core undo
		// =========================================================================
		const textOnlyContent = `${ initialMainText }\n\nText only edit for J101.`;
		const textOnlySummary = 'J101 test: wikitext edit only';
		const textOnlyWitness = await beforeNativeHistoryToolPublication( page, { base, owner, pageId,
			revisionId: lastOwnedRevision, previousResponse: previousHistoryResponse } );
		const pubTextOnly = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( restoredSnapshot ),
			maintext: textOnlyContent,
			summary: textOnlySummary,
			token: csrfToken
		}, true );
		expect( pubTextOnly.layerspublish?.result ).toBe( 'Success' );
		const revTextOnly = pubTextOnly.layerspublish.revid;
		await acknowledge( textOnlySummary, revTextOnly );
		await confirmHistoryPublication( textOnlyWitness, revTextOnly );

		previousHistoryResponse = await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
		await page.waitForLoadState( 'networkidle' );

		const textOnlyTools = page.locator( `li[data-mw-revid="${ revTextOnly }"]` ).locator( '.mw-pager-tools' );
		await expect( textOnlyTools ).toBeVisible();

		// Keeps core's standard undo link
		const coreUndoText = textOnlyTools.locator( 'a[href*="action=edit"][href*="undo="]' );
		await expect( coreUndoText ).toBeVisible();
		await expect( coreUndoText ).toHaveText( 'undo' );

		// No layer set Undo for a text-only edit
		await expect( textOnlyTools.locator( '.layers-history-undo-link' ) ).toHaveCount( 0 );

		// =========================================================================
		// Part 4: First Save offers a confirmed Undo
		// =========================================================================
		const addedSnapshot = JSON.parse( JSON.stringify( restoredSnapshot ) );
		addedSnapshot.surfaces.push( {
			id: 'surface_j101_new',
			kind: 'slide',
			label: 'New Slide',
			canvas: {
				width: 800,
				height: 600,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'l1',
					type: 'text',
					text: 'First slide note',
					x: 30,
					y: 30,
					fontSize: 18,
					color: '#000000'
				}
			]
		} );

		const addDrawingSummary = 'J101 test: add New Slide';
		const addDrawingWitness = await beforeNativeHistoryToolPublication( page, { base, owner, pageId,
			revisionId: lastOwnedRevision, previousResponse: previousHistoryResponse } );
		const pubAddedDrawing = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( addedSnapshot ),
			maintext: textOnlyContent,
			summary: addDrawingSummary,
			token: csrfToken
		}, true );
		expect( pubAddedDrawing.layerspublish?.result ).toBe( 'Success' );
		const revAddedDrawing = pubAddedDrawing.layerspublish.revid;
		await acknowledge( addDrawingSummary, revAddedDrawing );
		await confirmHistoryPublication( addDrawingWitness, revAddedDrawing );

		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
		await page.waitForLoadState( 'networkidle' );

		const addedDrawingTools = page.locator( `li[data-mw-revid="${ revAddedDrawing }"]` ).locator( '.mw-pager-tools' );
		await expect( addedDrawingTools ).toBeVisible();

		const firstUndo = addedDrawingTools.locator( '.layers-history-undo-link' );
		await expect( firstUndo ).toHaveCount( 1 );
		await expect( firstUndo ).toHaveText( 'undo layer set: New Slide' );
		await checkTarget( firstUndo, revAddedDrawing, 'surface_j101_new', true );

		// Shows no core undo link either
		await expect( addedDrawingTools.locator( 'a[href*="undo="]' ) ).toHaveCount( 0 );

		// =========================================================================
		// Part 5: Permission check
		// =========================================================================
		const anonContext = await page.context().browser().newContext();
		try {
			const anon = await anonContext.newPage();
			await anon.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
			await expect( anon.locator( `#pagehistory li[data-mw-revid="${ revAddedDrawing }"]` ) ).toBeVisible();
			await expect( anon.locator( '#pagehistory .layers-history-undo-link' ) ).toHaveCount( 0 );
			if ( isolated ) {
				await expect( anon.locator( '#pagehistory a[href*="undo="]' ) ).toHaveCount( 0 );
			}
			for ( const id of [ revAddedDrawing, revModifiedDrawing ] ) {
				await expect( anon.locator( `#pagehistory li[data-mw-revid="${ id }"] a[href*="undo="]` ) )
					.toHaveCount( 0 );
			}
		} finally {
			await anonContext.close();
		}
		if ( isolated ) {
			// Prove this is an editor of the same page, with no Layers editing right.
			const username = process.env.LAYERS_HISTORY_LIMITED_USERNAME;
			const password = process.env.LAYERS_HISTORY_LIMITED_PASSWORD;
			expect( Boolean( username && password ), 'Dedicated text editor required' ).toBe( true );
			expect( username ).not.toBe( config.username );
			const limited = await context.browser().newContext();
			try {
				const login = await limited.request.get( base + '/api.php', {
					params: { action: 'query', meta: 'tokens', type: 'login', format: 'json' }
				} );
				const signedIn = await limited.request.post( base + '/api.php', {
					form: { action: 'login', lgname: username, lgpassword: password,
						lgtoken: ( await login.json() ).query.tokens.logintoken, format: 'json' }
				} );
				expect( ( await signedIn.json() ).login.result ).toBe( 'Success' );
				const permissions = await limited.request.get( base + '/api.php', {
					params: { action: 'query', meta: 'userinfo', uiprop: 'rights', prop: 'info',
						titles: owner, intestactions: 'edit', format: 'json', formatversion: '2' }
				} );
				const { userinfo, pages } = ( await permissions.json() ).query;
				expect( userinfo.name ).toBe( username );
				expect( userinfo.rights ).toContain( 'edit' );
				expect( userinfo.rights ).not.toContain( 'editlayers' );
				expect( pages[ 0 ].pageid ).toBe( pageId );
				expect( pages[ 0 ].actions.edit ).toBe( true );

				const limitedPage = await limited.newPage();
				await limitedPage.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&action=history` );
				const row = id => limitedPage.locator( `#pagehistory li[data-mw-revid="${ id }"]` );
				await expect( row( revTextOnly ).locator( 'a[href*="action=edit"][href*="undo="]' ) ).toBeVisible();
				await expect( limitedPage.locator( '#pagehistory .layers-history-undo-link' ) ).toHaveCount( 0 );
				for ( const id of [ revModifiedDrawing, revAddedDrawing ] ) {
					await expect( row( id ) ).toBeVisible();
					await expect( row( id ).locator( 'a[href*="undo="]' ) ).toHaveCount( 0 );
				}
			} finally {
				await limited.close();
			}
		} else {
			// eslint-disable-next-line no-console
			console.log( 'J101: signed-in editor without editlayers was not tested.' );
		}

		await firstUndo.click();
		const confirm = page.getByRole( 'button', { name: 'Undo first save', exact: true } );
		await expect( confirm ).toBeVisible();
		expect( ( await latest() ).revid ).toBe( revAddedDrawing );
		const [ removedNavigation ] = await Promise.all( [ page.waitForNavigation(),
			page.waitForURL( url => url.searchParams.get( 'title' ) === owner ), confirm.click() ] );
		const removed = await acknowledge(
			`Undid the first save of layer set “New Slide” from revision ${ revAddedDrawing.toLocaleString( 'en-US' ) }`
		);
		const undoProof = await assertConfirmedReturn( page, { base, owner, pageId, revisionId: removed.revid, navigation: removedNavigation } );
		await test.info().attach( 'confirmed-first-undo-return', { contentType: 'application/json', body: JSON.stringify( undoProof ) } );
		await expectTag( removed.revid );
		expect( removed.slots.main.content ).toBe( textOnlyContent );
		const read = await api( { action: 'layersread', owner, revid: String( removed.revid ) } );
		expect( read.layersread.snapshot ).toEqual( restoredSnapshot );
		const earlier = await api( { action: 'layersread', owner, revid: String( revAddedDrawing ) } );
		expect( earlier.layersread.snapshot.surfaces.map( s => s.id ) ).toEqual( [ 'presentation', 'surface_j101_new' ] );
	} finally {
		try {
			// Never use an unacknowledged revision as the cleanup base.
			const current = await latest();
			expect( current.revid ).toBe( lastOwnedRevision );
			if ( current.slots.main.content !== initialMainText ||
				current.slots.layers.content !== initialRev.slots.layers.content ) {
				const restored = await api( {
					action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
					data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
					summary: 'J101 cleanup: restore baseline', token: csrfToken
				}, true );
				expect( restored.layerspublish?.result ).toBe( 'Success' );
				const verified = await acknowledge( 'J101 cleanup: restore baseline', restored.layerspublish.revid );
				expect( verified.slots ).toEqual( initialRev.slots );
			}
		} finally {
			if ( !watchedOriginally ) {
				await api( { action: 'watch', titles: owner, unwatch: '1', token: watchToken }, true );
			}
			expect( await watchState() ).toBe( watchedOriginally );
		}
	}
} );
