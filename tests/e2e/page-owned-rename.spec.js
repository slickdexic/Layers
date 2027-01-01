/* eslint-env node */
/** HIST-7, DATA-1. Rename one slide and its embed in the same revision. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'renaming a drawing updates this page embeds in the same revision (HIST-7)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, config, owner, isolated, migrated } = await historyFixture( context, 'rename' );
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

	// Record initial snapshot (must be restored in cleanup)
	const initialLayers = await api( { action: 'layersread', owner, revid: String( initialRevId ) } );
	const initialSnapshot = initialLayers.layersread.snapshot;
	// Start only from the known baseline, so the cleanup restores it rather than whatever was found.
	expect( initialMainText ).toBe( 'Dedicated automated Layers history acceptance page.' );
	expect( initialSnapshot.surfaces.map( ( s ) => [ s.id, s.kind, s.label ] ) )
		.toEqual( [ [ 'presentation', 'slide', 'Welcome Slide' ] ] );

	let lastOwnedRevision = initialRevId;
	const latest = async () => {
		const result = await api( {
			action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids|user|comment|tags|content', rvslots: '*'
		} );
		const record = result.query.pages[ 0 ];
		expect( record.pageid ).toBe( pageId );
		return record.revisions[ 0 ];
	};
	const acknowledge = async ( publication ) => {
		expect( publication?.result ).toBe( 'Success' );
		const revision = await latest();
		expect( revision.revid ).toBe( publication.revid );
		expect( revision.revid ).toBeGreaterThan( lastOwnedRevision );
		expect( revision.parentid ).toBe( lastOwnedRevision );
		expect( revision.user ).toBe( config.username );
		lastOwnedRevision = revision.revid;
		return revision;
	};

	const nameText = page.locator( '.layers-page-drawing-name-text' );
	const openSlide = async ( revision, label ) => {
		const host = page.locator(
			`.layers-bound-controls[data-layers-binding="v1:${ pageId }:presentation"][data-layers-revision="${ revision }"]`
		);
		const edit = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( edit ).toBeAttached( { timeout: 30000 } );
		await host.hover();
		await expect( edit ).toBeVisible();
		await edit.click();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true,
			null, { timeout: 30000 } );
		expect( page.url().startsWith( base + '/index.php?' ) ).toBe( true );
		expect( await page.evaluate( () => {
			const bridge = window.layersEditorInstance.apiManager.pageOwnedBridge;
			const draft = bridge.session.getDraft();
			return [ mw.config.get( 'wgLayersEditorInit' ).pageOwned.pageId, draft.baseRevisionId, draft.surfaceId ];
		} ) ).toEqual( [ pageId, revision, 'presentation' ] );
		await expect( nameText ).toHaveText( 'Layer set: ' + label );
	};

	await page.setViewportSize( { width: 1920, height: 1080 } );

	const renameLayerSet = async ( newName ) => {
		const renameBtn = page.getByRole( 'button', { name: 'Rename layer set', exact: true } );
		await expect( renameBtn ).toBeVisible();
		await renameBtn.click();
		const promptInput = page.locator( 'input.layers-modal-input' );
		await expect( promptInput ).toBeVisible();
		await promptInput.fill( newName );
		await page.locator( '.layers-modal-buttons button.layers-btn-primary' ).click();
	};

	try {
		const welcomeSlideSurface = {
			id: 'presentation',
			kind: 'slide',
			label: 'Welcome Slide',
			canvas: {
				width: 800,
				height: 600,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'title',
					type: 'text',
					text: 'Visual ideas — 世界',
					x: 99,
					y: 60,
					fontSize: 24,
					color: '#000000',
					visible: true
				}
			],
			readingOrder: [ 'title' ]
		};

		const secondProbeSurface = {
			id: 'second_probe',
			kind: 'slide',
			label: 'Second probe',
			canvas: {
				width: 800,
				height: 600,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'sec_txt',
					type: 'text',
					text: 'Second probe layer',
					x: 50,
					y: 50,
					fontSize: 20,
					color: '#0000ff',
					visible: true
				}
			],
			readingOrder: [ 'sec_txt' ]
		};

		const seedSnapshot = {
			schemaVersion: 1,
			surfaces: [
				welcomeSlideSurface,
				secondProbeSurface
			]
		};

		// A migrated wiki uses the bare names that an author types.
		const prefix = migrated ? '' : pageId + ':';
		const mainText = ( label ) => `${ initialMainText }\n\n== Slides ==\n{{#Slide:${ prefix }${ label }}}` +
			`\n\n{{#Slide:${ prefix }Second probe}}`;
		const seedMainText = mainText( 'Welcome Slide' );

		const pub1 = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( initialRevId ),
			data: JSON.stringify( seedSnapshot ),
			maintext: seedMainText,
			summary: 'J87 baseline: Welcome Slide and Second probe',
			token: csrfToken
		}, true );
		const seed = await acknowledge( pub1.layerspublish );
		const rev1 = seed.revid;
		expect( seed.slots.main.content ).toBe( seedMainText );
		expect( JSON.parse( seed.slots.layers.content ) ).toEqual( seedSnapshot );

		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		await openSlide( rev1, 'Welcome Slide' );

		// Invalid and duplicate names leave the editor and saved revision unchanged.
		await renameLayerSet( 'a|b' );
		const errorNotif1 = page.locator( '.mw-notification.mw-notification-type-error' );
		await expect( errorNotif1.last() ).toContainText(
			'"a|b" cannot be used as a layer set name. A name needs 1 to 255 characters and none of these: | [ ] { } < > :'
		);
		await expect( nameText ).toHaveText( 'Layer set: Welcome Slide' );

		expect( ( await latest() ).revid ).toBe( rev1 );

		await renameLayerSet( 'second_PROBE' );
		const errorNotif2 = page.locator( '.mw-notification.mw-notification-type-error' );
		await expect( errorNotif2.last() ).toContainText(
			'The name "second_PROBE" is already used for this file or slide on this page. Names that differ only in case, spaces or underscores count as the same name.'
		);
		await expect( nameText ).toHaveText( 'Layer set: Welcome Slide' );

		expect( ( await latest() ).revid ).toBe( rev1 );

		await renameLayerSet( 'Renamed probe' );
		const infoNotif = page.locator( '.mw-notification' ).filter( {
			hasText: 'The layer set will be called "Renamed probe" when you save.'
		} );
		await expect( infoNotif.last() ).toBeVisible();
		await expect( nameText ).toHaveText( 'Layer set: Renamed probe' );

		expect( ( await latest() ).revid ).toBe( rev1 );

		const saveSummary = 'Rename Welcome Slide to Renamed probe';
		const summaryInput = page.getByLabel( 'Summary:' );
		await summaryInput.fill( saveSummary );
		const savePromise = page.waitForResponse( ( r ) => r.url().split( '?' )[ 0 ] === base + '/api.php' &&
			new URLSearchParams( r.request().postData() || '' ).get( 'action' ) === 'layerspublish' );
		await page.locator( '.save-button' ).click();
		const response = await savePromise;
		const request = new URLSearchParams( response.request().postData() );
		expect( request.get( 'pageid' ) ).toBe( String( pageId ) );
		expect( request.get( 'baserevid' ) ).toBe( String( rev1 ) );
		const saved = await acknowledge( ( await response.json() ).layerspublish );
		const rev2 = saved.revid;
		expect( saved.comment ).toBe( saveSummary );
		await expect.poll( async () => {
			const current = await latest();
			expect( current.revid ).toBe( rev2 );
			return current.tags;
		} ).toContain( 'layers-page-drawing' );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
		await expect( summaryInput ).toHaveValue( '' );

		// The rename is atomic. The other slide and the prior revision remain unchanged.
		expect( saved.slots.main.content ).toBe( mainText( 'Renamed probe' ) );
		const { surfaces } = JSON.parse( saved.slots.layers.content );
		expect( surfaces.map( ( item ) => [ item.id, item.label ] ) ).toEqual( [
			[ 'presentation', 'Renamed probe' ], [ 'second_probe', 'Second probe' ]
		] );
		expect( surfaces[ 1 ] ).toEqual( secondProbeSurface );
		const read = await api( { action: 'layersread', owner, revid: String( rev2 ) } );
		expect( read.layersread.snapshot.surfaces ).toEqual( surfaces );
		const previous = await api( { action: 'layersread', owner, revid: String( rev1 ) } );
		expect( previous.layersread.snapshot ).toEqual( seedSnapshot );

		// Use normal Close to retire the saved editor's backup before opening the next draft.
		await page.getByRole( 'button', { name: 'Close', exact: true } ).click();
		await page.waitForFunction( title => window.mw?.config?.get( 'wgPageName' ) === title, owner );
		const slideCanvases = page.locator( '.layers-bound-slide canvas' );
		await expect( slideCanvases ).toHaveCount( 2 );
		await expect( slideCanvases.first() ).toBeVisible();
		await expect( slideCanvases.last() ).toBeVisible();

		// Both slides painted (non-white pixels on each slide canvas)
		for ( const index of [ 0, 1 ] ) {
			await expect.poll( () => slideCanvases.nth( index ).evaluate( ( c ) => {
				const data = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data;
				for ( let i = 0; i < data.length; i += 4 ) {
					if ( data[ i + 3 ] > 0 && ( data[ i ] !== 255 || data[ i + 1 ] !== 255 || data[ i + 2 ] !== 255 ) ) {
						return true;
					}
				}
				return false;
			} ) ).toBe( true );
		}

		await openSlide( rev2, 'Renamed probe' );
		await renameLayerSet( 'Draft name' );
		await expect( nameText ).toHaveText( 'Layer set: Draft name' );
		await expect.poll( () => page.evaluate( () => {
			const controller = window.layersEditorInstance.apiManager.pageOwnedDrafts.controller;
			const draft = controller.bridge.session.getDraft();
			const raw = controller.store.read( { wiki: controller.wiki, user: controller.user,
				owner: draft.owner, baseRevisionId: draft.baseRevisionId, surfaceId: draft.surfaceId } );
			return raw && JSON.parse( raw ).label;
		} ) ).toBe( 'Draft name' );

		page.on( 'dialog', ( prompt ) => prompt.accept() );
		await page.reload();
		const dialog = page.locator( 'dialog.layers-page-recovery' );
		await expect( dialog ).toBeVisible();
		await expect( dialog.getByRole( 'button', { name: 'Review this draft' } ) ).toHaveCount( 0 );
		await expect( dialog.getByRole( 'heading', { name: 'Recover unsaved changes?', exact: true } ) ).toBeVisible();
		await dialog.getByRole( 'button', { name: 'Recover changes', exact: true } ).click( { timeout: 10000 } );
		await expect( dialog ).toHaveCount( 0 );
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		await expect( nameText ).toHaveText( 'Layer set: Draft name' );
		expect( await page.evaluate( () => window.layersEditorInstance.hasUnsavedChanges() ) ).toBe( true );
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		expect( ( await latest() ).revid ).toBe( rev2 );
	} finally {
		if ( lastOwnedRevision !== initialRevId ) {
			// Never adopt an intervening edit, even on failure.
			expect( ( await latest() ).revid ).toBe( lastOwnedRevision );
			const restored = await api( {
				action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
				summary: 'J87 cleanup: restore original slide and page text', token: csrfToken
			}, true );
			const clean = await acknowledge( restored.layerspublish );
			expect( clean.slots ).toEqual( initialRev.slots );
		}
	}
} );
