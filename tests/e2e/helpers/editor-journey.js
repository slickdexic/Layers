/* eslint-env node */
/** OPS-3/4, HIST-4/6, UI-3/7. Keep each journey on its own owner and exact revision. */
const { expect } = require( '@playwright/test' );
const { historyFixture, readOwner, verifyHistoryFixture } = require( './history-fixture' );

async function editorJourney( context, key, legacy = false ) {
	const { owner, api, base, config, isolated } = await historyFixture( context, key, legacy );
	const original = await readOwner( api, owner );
	const pageId = original.pageid;
	if ( !isolated && key !== 'move' ) {
		expect( pageId ).toBe( 228 );
	}
	const first = original.revisions[ 0 ];
	const initialMainText = first.slots.main.content;
	expect( initialMainText ).toBe( 'Dedicated automated Layers history acceptance page.' );
	const site = ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general;
	if ( isolated || first.user !== config.username ) {
		expect( Date.parse( site.time ) - Date.parse( first.timestamp ) ).toBeGreaterThanOrEqual( 600000 );
	}
	const initialSnapshot = ( await api( {
		action: 'layersread', owner, revid: String( first.revid )
	} ) ).layersread.snapshot;
	const csrfToken = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
	let current = first;
	let title = owner;
	let returning = false;
	let pending = false;

	const verifyCurrent = async () => {
		const record = await readOwner( api, title );
		expect( record.pageid ).toBe( pageId );
		expect( record.revisions[ 0 ] ).toEqual( current );
		return current;
	};

	const beginWrite = async () => {
		expect( pending ).toBe( false );
		const baseRevision = await verifyCurrent();
		pending = true;
		return baseRevision;
	};

	// An unacknowledged write, unexpected author or intervening edit must stop cleanup.
	const accept = async ( revid, moved = false ) => {
		const record = await readOwner( api, title );
		expect( record.pageid ).toBe( pageId );
		const head = record.revisions[ 0 ];
		expect( head ).toMatchObject( { revid, user: config.username, parentid: current.revid } );
		if ( moved ) {
			expect( head.slots ).toEqual( current.slots );
		}
		current = head;
		pending = false;
	};

	const missing = async ( target ) => {
		const record = ( await api( { action: 'query', titles: target } ) ).query.pages[ 0 ];
		expect( record.missing, 'Move requires an unused destination and must leave no redirect' ).toBe( true );
	};
	const move = async ( target ) => {
		const from = title;
		await verifyCurrent();
		await missing( target );
		if ( target === owner ) {
			expect( returning ).toBe( false );
			returning = true;
		}
		const result = await api( {
			action: 'move', fromid: pageId, to: target, noredirect: 1,
			reason: 'Layers test move', token: csrfToken
		}, true );
		expect( result.move?.to ).toBe( target.replace( /_/g, ' ' ) );
		title = target;
		await missing( from );
		// A native move may append a null revision. Its author, parent and both slots must match.
		const revision = ( await readOwner( api, title ) ).revisions[ 0 ];
		if ( revision.revid !== current.revid ) {
			await accept( revision.revid, true );
		}
		await verifyCurrent();
		return current.revid;
	};

	const cleanup = async () => {
		expect( pending, 'Unconfirmed publication. Preserve the owner and shared layer sets for review.' ).toBe( false );
		if ( title !== owner ) {
			await move( owner );
		}
		await verifyCurrent();
		if ( current.revid !== first.revid ) {
			const result = await api( {
				action: 'layerspublish', owner, pageid: pageId, baserevid: current.revid,
				maintext: initialMainText, data: JSON.stringify( initialSnapshot ),
				summary: 'Restore the editor test fixture', token: csrfToken
			}, true );
			expect( result.layerspublish?.result ).toBe( 'Success' );
			await accept( result.layerspublish.revid );
			expect( current.slots ).toEqual( first.slots );
		}
	};

	const open = async ( page, surfaceId ) => {
		const revisionId = current.revid;
		const binding = `v1:${ pageId }:${ surfaceId }`;
		const host = page.locator( `.layers-bound-controls[data-layers-binding="${ binding }"][data-layers-revision="${ revisionId }"]` );
		const edit = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( edit ).toBeAttached( { timeout: 30000 } );
		await host.hover();
		await expect( edit ).toBeVisible();
		const [ response ] = await Promise.all( [ page.waitForNavigation(), edit.click() ] );
		expect( response.status() ).toBe( 200 );
		expect( response.headers()[ 'cache-control' ].toLowerCase() ).toContain( 'no-store' );
		const url = new URL( response.url() );
		expect( url.origin + url.pathname ).toBe( base + '/index.php' );
		expect( Object.fromEntries( url.searchParams ) ).toMatchObject( {
			title: 'Special:EditLayersPage', owner: title, surface: surfaceId, revid: String( revisionId )
		} );
		await expect( page.locator( '.layers-canvas' ) ).toBeVisible();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready &&
			window.layersEditorInstance.stateManager.get( 'layers' )?.length > 0 );
		const init = await page.evaluate( () => mw.config.get( 'wgLayersEditorInit' ) );
		expect( init.pageOwned ).toMatchObject( { pageId, revisionId, surfaceId } );
		await expect( page.locator( 'dialog.layers-page-recovery' ) ).toHaveCount( 0 );
	};

	// An explicit Close retires the local Undo history. Direct navigation preserves it.
	const close = async ( page ) => {
		await page.waitForFunction( () => !window.layersEditorInstance.apiManager.pageOwnedDrafts.saving &&
			!window.layersEditorInstance.hasUnsavedChanges() );
		await page.getByRole( 'button', { name: 'Close', exact: true } ).click();
		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, title );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		await verifyCurrent();
	};

	const restore = async ( page ) => {
		const button = page.getByRole( 'button', { name: 'Restore this version', exact: true } );
		await expect( button ).toBeVisible();
		await Promise.all( [ page.waitForNavigation(), button.click() ] );
		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, title );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		return page.evaluate( () => mw.config.get( 'wgRevisionId' ) );
	};

	return { owner, api, base, pageId, initialRevId: first.revid, initialMainText,
		initialSnapshot, csrfToken, beginWrite, accept, open, close, restore, move, missing, cleanup, verifyCurrent };
}

module.exports = { editorJourney, verifyHistoryFixture };
