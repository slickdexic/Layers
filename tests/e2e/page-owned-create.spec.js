/* eslint-env node */
/* global BigInt */
/** HIST-4, DATA-1. First Save from page-owned slide and image overlays. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );
const { openMediaCreation } = require( './helpers/creation-overlay' );
const { LayersEditorPage } = require( './fixtures' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'an embed can start a new drawing: Create link, empty editor, first save adds it (HIST-4)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, config, owner, isolated, migrated } = await historyFixture( context, 'create' );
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

	const file = isolated ? 'LegacyCanvas.png' : 'B010.jpg';
	const fileTitle = 'File:' + file;
	const fileInfoQuery = await api( {
		action: 'query',
		titles: fileTitle,
		prop: 'imageinfo',
		iiprop: 'timestamp|sha1|size|mime'
	} );
	const testImageFile = fileInfoQuery.query.pages[ 0 ];
	expect( testImageFile.missing ).toBeUndefined();
	const testImageInfo = testImageFile.imageinfo[ 0 ];
	expect( testImageInfo.mime ).toMatch( /^image\// );

	let lastOwnedRevision = initialRevId;
	const latest = async () => {
		const read = await api( {
			action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids|user|comment|tags|content', rvslots: '*'
		} );
		const record = read.query.pages[ 0 ];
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

	await page.setViewportSize( { width: 1920, height: 1080 } );
	const editor = new LayersEditorPage( page );
	const nameText = page.locator( '.layers-page-drawing-name-text' );
	const slide = page.locator( '#create-slide' );
	const image = page.locator( '#create-notes' );
	const other = page.locator( '#foreign-slide' );
	const edit = '.layers-viewer-overlay-btn--edit';
	const checkForeign = async () => {
		await expect( other ).toHaveCount( 1 );
		await expect( other.locator( '.layers-bound-controls, [data-layers-creation], canvas, ' + edit ) ).toHaveCount( 0 );
	};
	const showEdit = async ( host, hover = host ) => {
		const button = host.locator( edit );
		await expect( button ).toBeAttached( { timeout: 30000 } );
		await page.mouse.move( 0, 0 );
		await hover.hover();
		await expect( button ).toBeVisible();
		return button;
	};
	const checkEditor = async ( label, revision, id = null ) => {
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true,
			null, { timeout: 30000 } );
		expect( page.url().startsWith( base + '/index.php?' ) ).toBe( true );
		await expect( nameText ).toHaveText( 'Layer set: ' + label );
		const target = await page.evaluate( () => {
			const instance = window.layersEditorInstance;
			const draft = instance.apiManager.pageOwnedBridge.session.getDraft();
			return { pageId: instance.config.pageOwned.pageId, revision: draft.baseRevisionId,
				id: draft.surfaceId, types: instance.stateManager.get( 'layers' ).map( layer => layer.type ) };
		} );
		expect( [ target.pageId, target.revision ] ).toEqual( [ pageId, revision ] );
		expect( target.types ).toEqual( id ? [ 'rectangle' ] : [] );
		if ( id ) {
			expect( target.id ).toBe( id );
		}
	};
	const close = async () => {
		await page.getByRole( 'button', { name: 'Close', exact: true } ).click();
		await page.waitForFunction( title => window.mw?.config?.get( 'wgPageName' ) === title, owner );
	};
	const drawRectangle = async () => {
		await editor.selectTool( 'rectangle' );
		await editor.drawOnCanvas( 50, 50, 200, 150 );
		await page.waitForFunction( () => window.layersEditorInstance.stateManager.get( 'layers' ).length === 1 );
	};
	const firstSave = async ( name ) => {
		await expect( page.getByLabel( 'Summary:' ) ).toHaveValue( '' );
		const response = await editor.save();
		expect( response.url().split( '?' )[ 0 ] ).toBe( base + '/api.php' );
		const sent = new URLSearchParams( response.request().postData() );
		expect( sent.get( 'pageid' ) ).toBe( String( pageId ) );
		expect( sent.get( 'baserevid' ) ).toBe( String( lastOwnedRevision ) );
		const revision = await acknowledge( ( await response.json() ).layerspublish );
		expect( revision.comment ).toBe( `Added layer set “${ name }”` );
		await expect.poll( async () => {
			const current = await latest();
			expect( current.revid ).toBe( revision.revid );
			return current.tags;
		} ).toContain( 'layers-page-drawing' );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
		return revision.revid;
	};

	try {
		// Use the confirmed independent page for the cross-owner control.
		let otherPageId = pageId + 1;
		if ( isolated ) {
			const witness = await api( {
				action: 'query', titles: owner.replace( /_create$/, '_witness' ), prop: 'info'
			} );
			otherPageId = witness.query.pages[ 0 ].pageid;
			expect( otherPageId ).toBeGreaterThan( 0 );
			expect( otherPageId ).not.toBe( pageId );
		}
		const prefix = migrated ? '' : pageId + ':';
		const embedsText = `<div id="create-slide">{{#Slide:${ prefix }Created slide}}</div>\n` +
			`<div id="create-notes">[[${ fileTitle }|layerset=${ prefix }Created notes]]</div>\n` +
			`<div id="foreign-slide">{{#Slide:${ otherPageId }:Other page}}</div>`;

		const pub1 = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( initialRevId ),
			data: JSON.stringify( initialSnapshot ),
			maintext: embedsText,
			summary: 'J90 step 1: seed three embeds for create acceptance',
			token: csrfToken
		}, true );
		const rev1 = ( await acknowledge( pub1.layerspublish ) ).revid;
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		const slideHost = slide.locator( '.layers-creation-slide' );
		const imageHost = image.locator( 'img.layers-creation-image' );
		await expect( slideHost ).toHaveAttribute( 'data-layers-creation',
			JSON.stringify( [ pageId, rev1, 'slide', null, 'created slide' ] ) );
		await expect( imageHost ).toHaveAttribute( 'data-layers-creation',
			JSON.stringify( [ pageId, rev1, 'image', fileTitle, 'created notes' ] ) );
		const imageControls = imageHost.locator( 'xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " layers-bound-controls ")][1]' );
		await expect( imageControls ).toHaveCount( 1 );
		await showEdit( imageControls, imageHost );
		const createSlide = await showEdit( slideHost );
		await checkForeign();
		await expect( page.locator( '#create-slide canvas, #create-notes canvas' ) ).toHaveCount( 0 );
		await createSlide.click();
		await checkEditor( 'Created slide', rev1 );

		// The embed supplies the initial name. Rename is refused before the first Save.
		const renameBtn = page.getByRole( 'button', { name: 'Rename layer set', exact: true } );
		await expect( renameBtn ).toBeVisible();
		await renameBtn.click();
		const promptInput = page.locator( 'input.layers-modal-input' );
		await expect( promptInput ).toBeVisible();
		await promptInput.fill( 'New name' );
		await page.locator( '.layers-modal-buttons button.layers-btn-primary' ).click();

		// Refusal notification with exact text
		const errorNotif = page.locator( '.mw-notification.mw-notification-type-error' );
		await expect( errorNotif.last() ).toContainText(
			"Save this new layer set before renaming it: the page's embed names it, and would no longer find it."
		);
		await expect( nameText ).toHaveText( 'Layer set: Created slide' );
		await close();
		expect( ( await latest() ).revid ).toBe( rev1 );

		// Recover a real local draft before saving the first slide.
		page.on( 'dialog', ( prompt ) => prompt.accept() );
		await ( await showEdit( slideHost ) ).click();
		await checkEditor( 'Created slide', rev1 );
		await drawRectangle();
		const localLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( localLayers.length ).toBe( 1 );
		expect( localLayers[ 0 ].type ).toBe( 'rectangle' );

		await expect.poll( () => page.evaluate( () => {
			const controller = window.layersEditorInstance.apiManager.pageOwnedDrafts.controller;
			const draft = controller.bridge.session.getDraft();
			const raw = controller.store.read( { wiki: controller.wiki, user: controller.user,
				owner: draft.owner, baseRevisionId: draft.baseRevisionId, surfaceId: draft.surfaceId } );
			return raw && JSON.parse( raw ).editorState.layers;
		} ) ).toEqual( localLayers );
		await page.reload();

		const recoveryDialog = page.locator( 'dialog.layers-page-recovery' );
		await expect( recoveryDialog ).toBeVisible();
		// One draft for this revision, so no chooser: the dialog offers it directly.
		await expect( recoveryDialog.getByRole( 'button', { name: 'Review this draft' } ) ).toHaveCount( 0 );

		const restoreBtn = recoveryDialog.getByRole( 'button', { name: 'Continue draft', exact: true } );
		await expect( restoreBtn ).toBeVisible();
		await restoreBtn.click();
		await expect( recoveryDialog ).toHaveCount( 0 );

		// Check rectangle is restored
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length === 1 );
		const restoredLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( restoredLayers ).toEqual( localLayers );
		expect( ( await latest() ).revid ).toBe( rev1 );
		const rev2 = await firstSave( 'Created slide' );
		const read2 = await api( { action: 'layersread', owner, revid: String( rev2 ) } );
		const snapshot2 = read2.layersread.snapshot;
		expect( snapshot2.surfaces.length ).toBe( 2 );
		expect( snapshot2.surfaces[ 0 ] ).toEqual( initialSnapshot.surfaces[ 0 ] );
		expect( snapshot2.surfaces[ 1 ].kind ).toBe( 'slide' );
		expect( snapshot2.surfaces[ 1 ].label ).toBe( 'Created slide' );
		expect( snapshot2.surfaces[ 1 ].layers.length ).toBe( 1 );
		expect( snapshot2.surfaces[ 1 ].layers[ 0 ].type ).toBe( 'rectangle' );
		await close();
		await openMediaCreation( page, { pageId, revid: rev2, file, label: 'Created notes' } );
		await checkEditor( 'Created notes', rev2 );
		// Editor must show the uploaded image
		await page.waitForFunction( () => {
			const cm = window.layersEditorInstance?.canvasManager;
			return cm && cm.backgroundImage && cm.backgroundImage.complete && cm.backgroundImage.naturalWidth > 0;
		} );

		// Draw one shape
		await drawRectangle();
		const imageLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( imageLayers.length ).toBe( 1 );
		expect( imageLayers[ 0 ].type ).toBe( 'rectangle' );

		const rev3 = await firstSave( 'Created notes' );
		const read3 = await api( { action: 'layersread', owner, revid: String( rev3 ) } );
		const snapshot3 = read3.layersread.snapshot;
		expect( snapshot3.surfaces.length ).toBe( 3 );
		const notesSurface = snapshot3.surfaces.find( ( s ) => s.label === 'Created notes' );
		expect( notesSurface ).toBeDefined();
		expect( notesSurface.kind ).toBe( 'image' );
		expect( notesSurface.source.repository ).toBe( 'local' );
		expect( notesSurface.source.fileTitle ).toBe( fileTitle );
		expect( notesSurface.source.timestamp ).toBe( testImageInfo.timestamp.replace( /\D/g, '' ) );
		const expectedSha1 = BigInt( '0x' + testImageInfo.sha1 ).toString( 36 ).padStart( 31, '0' );
		expect( notesSurface.source.sha1 ).toBe( expectedSha1 );
		expect( snapshot3.surfaces.slice( 0, 2 ) ).toEqual( snapshot2.surfaces );
		expect( notesSurface.layers.map( layer => layer.type ) ).toEqual( [ 'rectangle' ] );
		await close();

		// Both saved overlays must open their original surfaces at the new revision.
		const openSaved = async ( host, surface ) => {
			await expect( host.locator( '[data-layers-creation]' ) ).toHaveCount( 0 );
			const bound = host.locator(
				`.layers-bound-controls[data-layers-binding="v1:${ pageId }:${ surface.id }"][data-layers-revision="${ rev3 }"]`
			);
			const button = await showEdit( bound );
			const canvas = bound.locator( 'canvas' );
			await expect( canvas ).toBeVisible();
			await expect.poll( () => canvas.evaluate( c => {
				const pixels = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data;
				// A blank slide and the synthetic upload each have a flat background.
				for ( let i = 4; i < pixels.length; i += 4 ) {
					if ( pixels[ i + 3 ] && ( pixels[ i ] !== pixels[ 0 ] ||
						pixels[ i + 1 ] !== pixels[ 1 ] || pixels[ i + 2 ] !== pixels[ 2 ] ||
						pixels[ i + 3 ] !== pixels[ 3 ] ) ) {
						return true;
					}
				}
				return false;
			} ) ).toBe( true );
			await button.click();
			await checkEditor( surface.label, rev3, surface.id );
			await close();
		};
		await checkForeign();
		await openSaved( slide, snapshot2.surfaces[ 1 ] );
		await openSaved( image, notesSurface );
		await checkForeign();
		expect( ( await latest() ).revid ).toBe( rev3 );
	} finally {
		if ( lastOwnedRevision !== initialRevId ) {
			expect( ( await latest() ).revid ).toBe( lastOwnedRevision );
			const restored = await api( {
				action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
				summary: 'J90 cleanup: restore automated owner baseline state', token: csrfToken
			}, true );
			const clean = await acknowledge( restored.layerspublish );
			expect( clean.slots ).toEqual( initialRev.slots );
			const read = await api( { action: 'layersread', owner, revid: String( clean.revid ) } );
			expect( read.layersread.snapshot ).toEqual( initialSnapshot );
		}
	}
} );
