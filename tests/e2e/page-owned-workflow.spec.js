/* eslint-env node */
/** HIST-4/6, DATA-1. Publish only on a provisioned browser owner. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture, readOwner } = require( './helpers/history-fixture' );

test.describe.configure( { mode: process.env.LAYERS_E2E_DISPOSABLE === '1' ? 'default' : 'serial' } );
let restoreBaselineSnapshot = null;
test.afterEach( async () => {
	if ( restoreBaselineSnapshot ) {
		const restore = restoreBaselineSnapshot;
		restoreBaselineSnapshot = null;
		await restore();
	}
} );
test.afterEach( verifyHistoryFixture );

// Cleanup can only advance from an acknowledged Save with the expected parent.
// If the response was lost and we cannot prove the commit, leave the owner untouched.
function trackSaves( api, owner, pageId, username, baseline, initialSnapshot ) {
	let last = baseline;
	restoreBaselineSnapshot = async () => {
		const record = await readOwner( api, owner );
		expect( record.pageid ).toBe( pageId );
		const current = record.revisions[ 0 ];
		expect( current.revid, 'Refuse cleanup over an unconfirmed revision' ).toBe( last );
		if ( last === baseline ) {
			return;
		}
		const token = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
		const restored = await api( { action: 'layerspublish', owner, pageid: String( pageId ),
			baserevid: String( last ), data: JSON.stringify( initialSnapshot ),
			summary: 'Restore the original history test layer set', token }, true );
		expect( restored.layerspublish?.result ).toBe( 'Success' );
		const latest = ( await readOwner( api, owner ) ).revisions[ 0 ];
		expect( latest.revid ).toBe( restored.layerspublish.revid );
		expect( latest.parentid ).toBe( last );
		expect( JSON.parse( latest.slots.layers.content ) ).toEqual( initialSnapshot );
	};
	return async ( revision ) => {
		const record = await readOwner( api, owner );
		expect( record.pageid ).toBe( pageId );
		expect( record.revisions[ 0 ] ).toMatchObject( { revid: revision, parentid: last, user: username } );
		last = revision;
	};
}

async function ready( page ) {
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
}

test( 'reload recovers an unsaved local drawing only after confirmation without publishing', async ( { page, context } ) => {
	const { api, config, owner } = await historyFixture( context, 'draft' );
	const history = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	const pageRecord = history.query.pages[ 0 ];
	const pageId = pageRecord.pageid;
	expect( typeof pageId ).toBe( 'number' );
	expect( pageId ).toBeGreaterThanOrEqual( 1 );
	const revision = pageRecord.revisions[ 0 ].revid;
	const before = await api( { action: 'layersread', owner, revid: String( revision ) } );
	await page.goto( config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( revision ), surface: 'presentation'
	} ) );
	await expect( page.locator( '.layers-page-revision-check-button' ) ).toBeVisible();
	const bootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( bootstrapPageId ).toBe( pageId );
	let publications = 0;
	page.on( 'request', ( request ) => {
		if ( ( request.postData() || '' ).includes( 'action=layerspublish' ) ) {
			publications++;
		}
	} );
	await ready( page );
	await page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).first().click();
	// Up and Down navigate the focused layer list. Left and Right move the selection.
	await page.keyboard.press( 'ArrowLeft' );
	const local = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	// Wait for the actual debounced backup; never manufacture or inject a draft.
	expect( local[ 0 ].x ).toBe( before.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x - 1 );
	await expect.poll( () => page.evaluate( () => {
		const controller = window.layersEditorInstance.apiManager.pageOwnedDrafts.controller;
		const draft = controller.bridge.session.getDraft();
		const raw = controller.store.read( { wiki: controller.wiki, user: controller.user,
			owner: draft.owner, baseRevisionId: draft.baseRevisionId, surfaceId: draft.surfaceId } );
		return raw && JSON.parse( raw ).editorState.layers;
	} ) ).toEqual( local );
	const dismissed = new Promise( ( resolve ) => {
		page.once( 'dialog', async ( prompt ) => {
			expect( prompt.type() ).toBe( 'beforeunload' );
			await prompt.dismiss();
			resolve();
		} );
	} );
	// Do not wait for a navigation to complete: the user deliberately cancels it.
	await page.evaluate( () => { window.setTimeout( () => window.location.reload(), 0 ); } );
	await dismissed;
	await expect( page.locator( '.layers-canvas' ) ).toBeVisible();
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( local );
	page.on( 'dialog', ( prompt ) => prompt.accept() );
	await page.reload();
	const dialog = page.locator( 'dialog.layers-page-recovery' );
	await expect( dialog ).toBeVisible();
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual(
		before.layersread.snapshot.surfaces[ 0 ].layers );
	await expect( dialog.getByRole( 'heading', { name: 'Recover unsaved changes?', exact: true } ) ).toBeVisible();
	await dialog.getByRole( 'button', { name: 'Recover changes', exact: true } ).click( { timeout: 10000 } );
	await ready( page );
	await expect( dialog ).toHaveCount( 0 );
	await expect( page.locator( '.layers-page-revision-check-button' ) ).toBeVisible();
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( local );
	const reloadedBootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( reloadedBootstrapPageId ).toBe( pageId );
	expect( publications ).toBe( 0 );
	const after = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	expect( after ).toEqual( history );
	expect( await api( { action: 'layersread', owner, revid: String( revision ) } ) ).toEqual( before );
} );

test( 'two editors reject conflicting saves and retain the unsaved drawing during reconciliation', async ( { page, context } ) => {
	const { api, config, owner } = await historyFixture( context, 'conflict' );
	const history = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	const pageRecord = history.query.pages[ 0 ];
	const pageId = pageRecord.pageid;
	expect( typeof pageId ).toBe( 'number' );
	expect( pageId ).toBeGreaterThanOrEqual( 1 );
	const revision = pageRecord.revisions[ 0 ].revid;
	const before = await api( { action: 'layersread', owner, revid: String( revision ) } );
	const initialSnapshot = JSON.parse( JSON.stringify( before.layersread.snapshot ) );
	const acknowledge = trackSaves( api, owner, pageId, config.username, revision, initialSnapshot );
	const editorUrl = config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( revision ), surface: 'presentation'
	} );
	const other = await context.newPage();
	for ( const tab of [ page, other ] ) {
		await tab.goto( editorUrl );
		await expect( tab.locator( '.layers-page-revision-check-button' ) ).toBeVisible();
		const tabInitPageId = await tab.evaluate( () => {
			const init = window.wgLayersEditorInit ||
				( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
			return init?.pageOwned?.pageId;
		} );
		expect( tabInitPageId ).toBe( pageId );
	}
	for ( const [ tab, key ] of [ [ page, 'ArrowRight' ], [ other, 'ArrowLeft' ] ] ) {
		await ready( tab );
		await tab.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).first().click();
		await tab.keyboard.press( key );
	}
	const save = async ( tab ) => {
		let capturedRequest = null;
		const pending = tab.waitForResponse( ( response ) => {
			if ( response.url().includes( 'api.php' ) &&
				( response.request().postData() || '' ).includes( 'action=layerspublish' ) ) {
				capturedRequest = response.request();
				return true;
			}
			return false;
		} );
		await tab.locator( '.save-button' ).click();
		const response = await pending;
		const postParams = new URLSearchParams( capturedRequest.postData() );
		expect( postParams.get( 'pageid' ) ).toBe( String( pageId ) );
		expect( postParams.get( 'baserevid' ) ).toBe( String( revision ) );
		return response.json();
	};
	const winner = await save( page );
	expect( winner.error ).toBeUndefined();
	const savedRevision = winner.layerspublish.revid;
	await acknowledge( savedRevision );
	const rejected = await save( other );
	expect( rejected.error.code ).toBe( 'layers-edit-conflict' );
	const status = () => other.evaluate( () => window.layersEditorInstance.apiManager.pageOwnedBridge.session.getStatus() );
	await expect.poll( async () => ( await status() ).phase ).toBe( 'conflict' );
	const local = await other.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	expect( local[ 0 ].x ).toBe( before.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x - 1 );
	expect( local[ 0 ].y ).toBe( before.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].y );
	let posts = 0;
	other.on( 'request', ( request ) => {
		if ( ( request.postData() || '' ).includes( 'action=layerspublish' ) ) {
			posts++;
		}
	} );
	// The automatic comparison presents the current conflict review while both
	// background actions are locked. Reviewing and canceling must retain the draft.
	const conflict = other.getByRole( 'dialog', { name: 'Editing conflict', exact: true } );
	const revisionCheck = other.locator( '.layers-page-revision-check-button' );
	await expect( conflict ).toBeVisible();
	await expect( revisionCheck ).toBeDisabled();
	await expect( other.locator( '.save-button' ) ).toBeDisabled();
	await conflict.getByRole( 'button', { name: 'Review changes', exact: true } ).click();
	await expect( conflict.getByRole( 'radio' ) ).toHaveCount( 2 );
	await expect( conflict.getByRole( 'radio', { name: /Use mine/ } ) ).not.toBeChecked();
	await expect( conflict.getByRole( 'radio', { name: /Use saved/ } ) ).not.toBeChecked();
	await expect( conflict.getByRole( 'button', { name: 'Apply choices', exact: true } ) ).toBeDisabled();
	await conflict.getByRole( 'button', { name: 'Cancel', exact: true } ).click();
	await expect( conflict ).toHaveCount( 0 );
	await expect( revisionCheck ).toBeEnabled();
	await expect( other.locator( '.save-button' ) ).toBeDisabled();
	await expect( other.locator( '.layers-page-revision-check-status' ) ).toContainText(
		await other.evaluate( () => mw.msg( 'layers-conflict-notice' ) ) );
	expect( ( await status() ).phase ).toBe( 'conflict' );
	expect( await other.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( local );
	expect( posts ).toBe( 0 );
	const after = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	expect( after.query.pages[ 0 ].revisions[ 0 ].revid ).toBe( savedRevision );
	expect( await api( { action: 'layersread', owner, revid: String( revision ) } ) ).toEqual( before );
} );

test( 'native editor save preserves the old revision and opens it from page history', async ( { page, context } ) => {
	const { api, config, owner } = await historyFixture( context, 'old' );
	const history = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	const pageRecord = history.query.pages[ 0 ];
	const pageId = pageRecord.pageid;
	expect( typeof pageId ).toBe( 'number' );
	expect( pageId ).toBeGreaterThanOrEqual( 1 );
	const revision = pageRecord.revisions[ 0 ].revid;
	const before = await api( { action: 'layersread', owner, revid: String( revision ) } );
	const initialSnapshot = JSON.parse( JSON.stringify( before.layersread.snapshot ) );
	const acknowledge = trackSaves( api, owner, pageId, config.username, revision, initialSnapshot );
	expect( before.layersread.snapshot.surfaces[ 0 ].canvas.backgroundVisible ).toBe( true );
	const editorUrl = config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( revision ), surface: 'presentation'
	} );
	const readRequestPromise = page.waitForRequest( ( request ) => {
		const u = new URL( request.url() );
		return u.searchParams.get( 'action' ) === 'layersread';
	} );
	await page.goto( editorUrl );
	const readRequest = await readRequestPromise;
	expect( new URL( readRequest.url() ).searchParams.get( 'formatversion' ) ).toBe( '2' );
	await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 );
	const bootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( bootstrapPageId ).toBe( pageId );
	// The real mw.Api client must preserve JSON booleans before any user changes.
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'backgroundVisible' ) ) ).toBe( true );
	await ready( page );
	await page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).first().click();
	await page.keyboard.press( 'ArrowRight' );
	let saveRequests = 0;
	page.on( 'request', ( request ) => {
		if ( new URLSearchParams( request.postData() || '' ).get( 'action' ) === 'layerspublish' ) {
			saveRequests++;
		}
	} );
	let capturedPostData = null;
	const responsePromise = page.waitForResponse( ( response ) => {
		if ( response.url().includes( 'api.php' ) &&
			( response.request().postData() || '' ).includes( 'action=layerspublish' ) ) {
			capturedPostData = response.request().postData();
			return true;
		}
		return false;
	} );
	await page.locator( '.save-button' ).click();
	const savedResponse = await responsePromise;
	const saved = await savedResponse.json();
	expect( saveRequests ).toBe( 1 );
	const postParams = new URLSearchParams( capturedPostData );
	expect( postParams.get( 'pageid' ) ).toBe( String( pageId ) );
	expect( postParams.get( 'baserevid' ) ).toBe( String( revision ) );
	expect( saved.error ).toBeUndefined();
	const newRevision = saved.layerspublish.revid;
	expect( newRevision ).toBeGreaterThan( revision );
	await acknowledge( newRevision );
	const old = await api( { action: 'layersread', owner, revid: String( revision ) } );
	expect( old ).toEqual( before );
	const current = await api( { action: 'layersread', owner, revid: String( newRevision ) } );
	expect( current.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x ).toBe(
		before.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x + 1 );
	const viewer = await context.newPage();
	await viewer.goto( config.base + '/index.php?' + new URLSearchParams( { title: owner, action: 'history' } ) );
	await viewer.locator( '.layers-history-view-link[href*="revid=' + revision + '&"][href*="surface=presentation"]' ).click();
	await expect( viewer.locator( '.ext-layers-historical-canvas' ) ).toBeVisible();
	expect( await viewer.evaluate( () => mw.config.get( 'wgLayersRevisionView' ).surface ) ).toEqual(
		before.layersread.snapshot.surfaces[ 0 ] );
	expect( await viewer.evaluate( () => mw.config.get( 'wgLayersRevisionView' ).revisionId ) ).toBe( revision );
	await expect( viewer.locator( '.save-button' ) ).toHaveCount( 0 );
	expect( saveRequests ).toBe( 1 );
} );

test( 'native editor preserves and round-trips false boolean values across save, reopen and historical viewing', async ( { page, context } ) => {
	const { api, config, owner } = await historyFixture( context, 'flags' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	const history = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
	const pageRecord = history.query.pages[ 0 ];
	const pageId = pageRecord.pageid;
	expect( typeof pageId ).toBe( 'number' );
	expect( pageId ).toBeGreaterThanOrEqual( 1 );
	const currentRev = pageRecord.revisions[ 0 ].revid;
	const currentRead = await api( { action: 'layersread', owner, revid: String( currentRev ) } );

	const initialSnapshot = JSON.parse( JSON.stringify( currentRead.layersread.snapshot ) );
	// 1. Seed only the dedicated automation owner using the authenticated native publication API,
	// preserving all unrelated snapshot fields while ensuring visible starting state.
	const seedSnapshot = JSON.parse( JSON.stringify( currentRead.layersread.snapshot ) );
	seedSnapshot.surfaces[ 0 ].canvas.backgroundVisible = true;
	seedSnapshot.surfaces[ 0 ].layers[ 0 ].visible = true;
	let baseRevision = currentRev;
	if ( JSON.stringify( initialSnapshot ) !== JSON.stringify( seedSnapshot ) ) {
		const seedResult = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( currentRev ),
			data: JSON.stringify( seedSnapshot ),
			summary: 'Seed baseline with visible background and layer',
			token: csrfToken
		}, true );
		expect( seedResult.error ).toBeUndefined();
		baseRevision = seedResult.layerspublish.revid;
	}
	let lastOwnedRevision = baseRevision;
	let publicationPending = false;

	restoreBaselineSnapshot = async () => {
		// Also restore baseline snapshot if a UI assertion or navigation fails after Save.
		// Never modify a newer editor's state or guess after an uncertain publication.
		expect( publicationPending, 'Cleanup blocked by unconfirmed publication' ).toBe( false );
		const latestHistory = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } );
		const latestRevision = latestHistory.query.pages[ 0 ].revisions[ 0 ].revid;
		expect( latestHistory.query.pages[ 0 ].pageid ).toBe( pageId );
		expect( latestRevision, 'Cleanup must not overwrite an intervening edit' ).toBe( lastOwnedRevision );
		const latestRead = await api( { action: 'layersread', owner, revid: String( latestRevision ) } );
		const latest = latestRead.layersread.snapshot;
		if ( JSON.stringify( latest ) !== JSON.stringify( initialSnapshot ) ) {
			const restored = await api( { action: 'layerspublish', owner, pageid: String( pageId ), baserevid: String( latestRevision ),
				data: JSON.stringify( initialSnapshot ), summary: 'Restore browser test baseline snapshot after failure', token: csrfToken }, true );
			expect( restored.error ).toBeUndefined();
		}
	};
	// Open the editor at the seeded base revision and assert layersread request sends formatversion=2
	const editorUrl = config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( baseRevision ), surface: 'presentation'
	} );
	const initialReadPromise = page.waitForRequest( ( request ) => {
		const u = new URL( request.url() );
		return u.searchParams.get( 'action' ) === 'layersread' && u.searchParams.get( 'revid' ) === String( baseRevision );
	} );
	await page.goto( editorUrl );
	const initialRead = await initialReadPromise;
	expect( new URL( initialRead.url() ).searchParams.get( 'formatversion' ) ).toBe( '2' );
	await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 );
	const bootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( bootstrapPageId ).toBe( pageId );

	// Confirm initial true state
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'backgroundVisible' ) ) ).toBe( true );
	expect( await page.evaluate( () => {
		const l = window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ];
		return l.visible !== false && l.visible !== 0;
	} ) ).toBe( true );

	// Toggle background visibility (true -> false) and layer visibility (true -> false) through actual editor UI
	await page.locator( '.background-layer-item .background-visibility-btn' ).click();
	await page.locator( '.layer-item:not(.background-layer-item) .layer-visibility' ).first().click();

	// Verify editor state before saving
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'backgroundVisible' ) ) ).toBe( false );
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].visible ) ).toBe( false );

	// Save through actual editor
	let editorSaveRequests = 0;
	page.on( 'request', ( request ) => {
		if ( new URLSearchParams( request.postData() || '' ).get( 'action' ) === 'layerspublish' ) {
			editorSaveRequests++;
		}
	} );
	let editorPostData = null;
	const savePromise = page.waitForResponse( ( response ) => {
		if ( response.url().includes( 'api.php' ) &&
			( response.request().postData() || '' ).includes( 'action=layerspublish' ) ) {
			editorPostData = response.request().postData();
			return true;
		}
		return false;
	} );
	publicationPending = true;
	await page.locator( '.save-button' ).click();
	const saved = await ( await savePromise ).json();
	expect( editorSaveRequests ).toBe( 1 );
	const editorPostParams = new URLSearchParams( editorPostData );
	expect( editorPostParams.get( 'pageid' ) ).toBe( String( pageId ) );
	expect( editorPostParams.get( 'baserevid' ) ).toBe( String( baseRevision ) );
	expect( saved.error ).toBeUndefined();
	const hiddenRevision = saved.layerspublish.revid;
	expect( hiddenRevision ).toBeGreaterThan( baseRevision );
	lastOwnedRevision = hiddenRevision;
	publicationPending = false;
	// A received HTTP response precedes completion of the editor save lifecycle.
	await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
	expect( hiddenRevision ).toBeGreaterThan( baseRevision );

	await page.getByRole( 'button', { name: 'Close', exact: true } ).click();
	await page.waitForFunction( title => window.mw?.config?.get( 'wgPageName' ) === title, owner );
	// Reopen the exact newly saved revision and assert both properties still exist with boolean false
	const reopenUrl = config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( hiddenRevision ), surface: 'presentation'
	} );
	const reopenReadPromise = page.waitForRequest( ( request ) => {
		const u = new URL( request.url() );
		return u.searchParams.get( 'action' ) === 'layersread' && u.searchParams.get( 'revid' ) === String( hiddenRevision );
	} );
	await page.goto( reopenUrl );
	const reopenRead = await reopenReadPromise;
	expect( new URL( reopenRead.url() ).searchParams.get( 'formatversion' ) ).toBe( '2' );
	await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 );
	const reopenBootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( reopenBootstrapPageId ).toBe( pageId );
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'backgroundVisible' ) ) ).toBe( false );
	expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].visible ) ).toBe( false );

	// 2 & 3. Restore the dedicated automation owner's initial canvas/layer visibility with another ordinary publication
	// in cleanup, preserving its history. This creates a later publication after hiddenRevision.
	const readHidden = await api( { action: 'layersread', owner, revid: String( hiddenRevision ) } );
	expect( readHidden.layersread.snapshot.surfaces[ 0 ].canvas.backgroundVisible ).toBe( false );
	expect( readHidden.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].visible ).toBe( false );

	const restoreSnapshot = JSON.parse( JSON.stringify( initialSnapshot ) );

	publicationPending = true;
	const cleanupResult = await api( {
		action: 'layerspublish',
		owner,
		pageid: String( pageId ),
		baserevid: String( hiddenRevision ),
		data: JSON.stringify( restoreSnapshot ),
		summary: 'Restore initial canvas/layer visibility in cleanup',
		token: csrfToken
	}, true );
	expect( cleanupResult.error ).toBeUndefined();
	const laterRevision = cleanupResult.layerspublish.revid;
	expect( laterRevision ).toBeGreaterThan( hiddenRevision );
	lastOwnedRevision = laterRevision;
	publicationPending = false;

	// Verify the historical viewer uses that explicit revision (hiddenRevision) after later publication
	const viewer = await context.newPage();
	await viewer.goto( config.base + '/index.php?' + new URLSearchParams( { title: owner, action: 'history' } ) );
	await viewer.locator( '.layers-history-view-link[href*="revid=' + hiddenRevision + '&"][href*="surface=presentation"]' ).click();
	await expect( viewer.locator( '.ext-layers-historical-canvas' ) ).toBeVisible();
	expect( await viewer.evaluate( () => mw.config.get( 'wgLayersRevisionView' ).revisionId ) ).toBe( hiddenRevision );
	expect( await viewer.evaluate( () => mw.config.get( 'wgLayersRevisionView' ).surface.canvas.backgroundVisible ) ).toBe( false );
	expect( await viewer.evaluate( () => mw.config.get( 'wgLayersRevisionView' ).surface.layers[ 0 ].visible ) ).toBe( false );
	await expect( viewer.locator( '.save-button' ) ).toHaveCount( 0 );

	// Assert native read returns exact false values
	const verifiedOld = await api( { action: 'layersread', owner, revid: String( hiddenRevision ) } );
	expect( verifiedOld.layersread.snapshot.surfaces[ 0 ].canvas.backgroundVisible ).toBe( false );
	expect( verifiedOld.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].visible ).toBe( false );

	// Verify cleanup publication restored true values on the latest revision
	const verifiedLatest = await api( { action: 'layersread', owner, revid: String( laterRevision ) } );
	expect( verifiedLatest.layersread.snapshot.surfaces[ 0 ].canvas.backgroundVisible ).toBe( true );
	expect( verifiedLatest.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].visible ).toBe( true );
	expect( editorSaveRequests ).toBe( 1 );
	restoreBaselineSnapshot = null;

} );

test( 'lost publication response enters uncertain phase and continues editing after deliberate reconciliation', async ( { page, context } ) => {
	const { api, config, owner } = await historyFixture( context, 'lost' );
	const history = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids', rvlimit: 5 } );
	const pageRecord = history.query.pages[ 0 ];
	const pageId = pageRecord.pageid;
	expect( typeof pageId ).toBe( 'number' );
	expect( pageId ).toBeGreaterThanOrEqual( 1 );
	const revision = pageRecord.revisions[ 0 ].revid;
	const before = await api( { action: 'layersread', owner, revid: String( revision ) } );
	const initialSnapshot = JSON.parse( JSON.stringify( before.layersread.snapshot ) );
	const acknowledge = trackSaves( api, owner, pageId, config.username, revision, initialSnapshot );

	const editorUrl = config.base + '/index.php?' + new URLSearchParams( {
		title: 'Special:EditLayersPage', owner, revid: String( revision ), surface: 'presentation'
	} );
	const initialReadPromise = page.waitForRequest( ( request ) => {
		const u = new URL( request.url() );
		return u.searchParams.get( 'action' ) === 'layersread' && u.searchParams.get( 'revid' ) === String( revision );
	} );
	await page.goto( editorUrl );
	const initialRead = await initialReadPromise;
	expect( new URL( initialRead.url() ).searchParams.get( 'formatversion' ) ).toBe( '2' );
	await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 );
	await expect( page.locator( '.layers-page-revision-check-button' ) ).toBeVisible();
	const bootstrapPageId = await page.evaluate( () => {
		const init = window.wgLayersEditorInit ||
			( typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersEditorInit' ) );
		return init?.pageOwned?.pageId;
	} );
	expect( bootstrapPageId ).toBe( pageId );

	await ready( page );
	await page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).first().click();
	await page.keyboard.press( 'ArrowRight' );
	const editedLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	expect( editedLayers[ 0 ].x ).toBe( before.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x + 1 );
	expect( await page.evaluate( () => window.layersEditorInstance.hasUnsavedChanges() ) ).toBe( true );

	let publicationCount = 0;
	page.on( 'request', ( request ) => {
		if ( ( request.postData() || '' ).includes( 'action=layerspublish' ) ) {
			publicationCount++;
		}
	} );

	// Intercept only that editor's next layerspublish request, forward once to the real native API,
	// verify the response confirms a new revision, then abort delivery to the editor.
	let interceptedPublish = false;
	let committedRevision = null;
	let firstPublishPostData = null;
	const routePattern = config.base + '/api.php*';

	await page.route( routePattern, async ( route ) => {
		const postData = route.request().postData() || '';
		if ( !interceptedPublish && postData.includes( 'action=layerspublish' ) ) {
			interceptedPublish = true;
			firstPublishPostData = postData;
			const response = await route.fetch();
			const json = await response.json();
			expect( json.error ).toBeUndefined();
			expect( json.layerspublish?.result ).toBe( 'Success' );
			expect( typeof json.layerspublish?.revid ).toBe( 'number' );
			expect( json.layerspublish.revid ).toBeGreaterThan( revision );
			committedRevision = json.layerspublish.revid;
			await route.abort( 'failed' );
			return;
		}
		await route.continue();
	} );

	try {
		const status = () => page.evaluate( () => window.layersEditorInstance.apiManager.pageOwnedBridge.session.getStatus() );

		// Save through UI with intercepted and aborted response
		await page.locator( '.save-button' ).click();
		await expect.poll( () => committedRevision ).not.toBeNull();
		expect( firstPublishPostData ).not.toBeNull();
		const firstPostParams = new URLSearchParams( firstPublishPostData );
		expect( firstPostParams.get( 'pageid' ) ).toBe( String( pageId ) );
		expect( firstPostParams.get( 'baserevid' ) ).toBe( String( revision ) );
		await acknowledge( committedRevision );

		// 2. Verify the browser enters uncertain, preserves its local drawing/base, and does not retry
		await expect.poll( async () => ( await status() ).phase ).toBe( 'uncertain' );
		expect( ( await status() ).revisionId ).toBe( revision );
		expect( ( await status() ).dirty ).toBe( true );
		expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( editedLayers );
		expect( publicationCount ).toBe( 1 );

		// Uncertain publication disables Save and exposes the deliberate check.
		await expect( page.locator( '.save-button' ) ).toBeDisabled();
		await expect( page.locator( '.layers-page-revision-check-button' ) ).toBeEnabled();
		await expect( page.locator( '.layers-page-revision-check-status' ) ).toHaveText(
			await page.evaluate( () => mw.msg( 'layers-publication-failed' ) ) );
		await page.waitForFunction( () => !window.layersEditorInstance.apiManager.pageOwnedBridge.saving );
		await expect( page.locator( '.layers-spinner' ) ).toHaveCount( 0 );
		expect( ( await status() ).phase ).toBe( 'uncertain' );
		expect( publicationCount ).toBe( 1 );
		expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( editedLayers );

		// Inspect native history to verify exactly one new revision and unchanged old snapshot
		const historyAfterBlocked = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids', rvlimit: 5 } );
		expect( historyAfterBlocked.query.pages[ 0 ].revisions[ 0 ].revid ).toBe( committedRevision );
		expect( historyAfterBlocked.query.pages[ 0 ].revisions[ 1 ].revid ).toBe( revision );
		const oldSnapshot = await api( { action: 'layersread', owner, revid: String( revision ) } );
		expect( oldSnapshot ).toEqual( before );

		// Release route interception before reconciliation
		await page.unroute( routePattern );

		// 3. Click Check saved page and observe exact read using formatversion=2
		const reconcileReadPromise = page.waitForRequest( ( request ) => {
			const u = new URL( request.url() );
			return u.searchParams.get( 'action' ) === 'layersread' &&
				u.searchParams.get( 'revid' ) === String( committedRevision );
		} );
		await page.locator( '.layers-page-revision-check-button' ).click();
		const reconcileRead = await reconcileReadPromise;
		expect( new URL( reconcileRead.url() ).searchParams.get( 'formatversion' ) ).toBe( '2' );

		// Reconciliation recognizes committed drawing, adopts its explicit revision, becomes ready/clean
		await expect( page.locator( '.layers-page-revision-check-status' ) ).toHaveText(
			await page.evaluate( () => mw.msg( 'layers-page-revision-check-matched' ) )
		);
		await expect.poll( async () => ( await status() ).phase ).toBe( 'ready' );
		expect( ( await status() ).revisionId ).toBe( committedRevision );
		expect( ( await status() ).dirty ).toBe( false );
		expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'isDirty' ) ) ).toBe( false );
		expect( await page.evaluate( () => window.layersEditorInstance.hasUnsavedChanges() ) ).toBe( false );
		expect( publicationCount ).toBe( 1 );
		expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) ) ).toEqual( editedLayers );

		// 4. Make a second distinct UI edit and save normally
		await page.locator( '.layer-item:not(.background-layer-item) .layer-grab-area' ).first().click();
		await page.keyboard.press( 'ArrowRight' );
		const secondEditedLayers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( secondEditedLayers[ 0 ].x ).toBe( editedLayers[ 0 ].x + 1 );
		expect( await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'isDirty' ) ) ).toBe( true );

		let secondSavePostData = null;
		const secondSavePromise = page.waitForResponse( ( response ) => {
			if ( response.url().includes( 'api.php' ) &&
				( response.request().postData() || '' ).includes( 'action=layerspublish' ) ) {
				secondSavePostData = response.request().postData();
				return true;
			}
			return false;
		} );
		await page.locator( '.save-button' ).click();
		const secondSaveResponse = await secondSavePromise;
		const secondSaved = await secondSaveResponse.json();
		expect( secondSaved.error ).toBeUndefined();
		expect( secondSaved.layerspublish?.result ).toBe( 'Success' );
		const secondRevision = secondSaved.layerspublish.revid;
		expect( secondRevision ).toBeGreaterThan( committedRevision );
		expect( secondSavePostData ).not.toBeNull();
		const secondPostParams = new URLSearchParams( secondSavePostData );
		expect( secondPostParams.get( 'pageid' ) ).toBe( String( pageId ) );
		expect( secondPostParams.get( 'baserevid' ) ).toBe( String( committedRevision ) );
		await acknowledge( secondRevision );

		// Verify editor continues cleanly after reconciliation
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
		expect( ( await status() ).phase ).toBe( 'ready' );
		expect( ( await status() ).revisionId ).toBe( secondRevision );
		expect( ( await status() ).dirty ).toBe( false );

		const secondRead = await api( { action: 'layersread', owner, revid: String( secondRevision ) } );
		expect( publicationCount ).toBe( 2 );
		expect( secondRead.layersread.snapshot.surfaces[ 0 ].layers[ 0 ].x ).toBe( secondEditedLayers[ 0 ].x );

		const finalHistory = await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids', rvlimit: 5 } );
		const revisionIds = finalHistory.query.pages[ 0 ].revisions.map( ( r ) => r.revid );
		expect( revisionIds[ 0 ] ).toBe( secondRevision );
		expect( revisionIds[ 1 ] ).toBe( committedRevision );
		expect( revisionIds ).toContain( revision );
	} finally {
		await page.unroute( routePattern ).catch( () => {} );
	}
} );
