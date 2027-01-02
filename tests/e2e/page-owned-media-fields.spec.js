/* eslint-env node */
/** FEAT-9, UI-3, TYPES-2/4, HIST-6. Use only a disposable local test wiki. */
'use strict';

const { test, expect } = require( '@playwright/test' );
const { setup, base, verifyFieldFixture } = require( './helpers/page-owned-fields' );
const { diagnoseFreshness } = require( './helpers/reader-freshness-diagnostics' );
const { installFinalCanvasText } = require( './helpers/final-canvas-text' );
const { beforeNativeSourceMutation } = require( './helpers/native-source-second' );

test.afterEach( verifyFieldFixture );

test.skip( !base || process.env.LAYERS_E2E_DISPOSABLE !== '1', 'Requires an isolated M4 field fixture' );
test.use( { hasTouch: true, viewport: { width: 1540, height: 1024 } } );

async function observeArticle( page ) {
	// Check actual article paint, including a fresh historical request after the edit.
	await page.addInitScript( installFinalCanvasText );
	return async ( url, left, right, revisionId, latestRevisionId = revisionId, pdf = true ) => {
		const response = await page.goto( url );
		expect( response?.ok(), 'Native article navigation' ).toBe( true );
		try {
			await expect.poll( () => page.evaluate( () => ( {
				displayed: window.mw?.config?.get( 'wgRevisionId' ) ?? null,
				latest: window.mw?.config?.get( 'wgCurRevisionId' ) ?? null
			} ) ), { message: 'Native article revision identity' } ).toEqual( {
				displayed: revisionId, latest: latestRevisionId
			} );
		} catch ( error ) {
			await diagnoseFreshness( page, response, { revisionId, latestRevisionId } );
			throw error;
		}
		await expect.poll( () => page.evaluate( () => {
			const entries = [];
			for ( const id of [ 'pump-in', 'pump-out', 'manual' ] ) {
				const words = window.layersFinalCanvasText( '#' + id + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' )
					.filter( text => / (bar|kilopascals)$/.test( text ) );
				if ( words.length ) { entries.push( [ id, words.length === 1 ? words[ 0 ] : words ] ); }
			}
			return Object.fromEntries( entries );
		} ) ).toEqual( {
			'pump-in': left, 'pump-out': right, ...( pdf ? { manual: left } : {} )
		} );
		await expect( page.locator( '#backup .layers-bound-controls, #preview .layers-viewer-overlay-btn--edit' ) ).toHaveCount( 0 );
		return response;
	};
}

async function confirmNativeSourceMutation( witness, revision ) {
	if ( witness ) {
		await test.info().attach( 'native-source-second', { contentType: 'application/json', body: JSON.stringify( await witness.confirm( revision ) ) } );
	}
}

test( 'equal pressures in separate SOP steps stay distinct after a reorder', async ( { page } ) => {
	const { api, token, owner, pageId, source, inlet, outlet, article, current, errors, open, place, publish } =
		await setup( page, { equal: true } );
	await open( 'A' );
	const a = await place( '12 bar', true, 0.35, 'Inlet' );
	await expect( page.locator( '.layers-field-info' ) ).toContainText( 'Inlet' );
	await publish();
	await open( 'B' );
	const b = await place( '12 bar', true, 0.35, 'Outlet' );
	await expect( page.locator( '.layers-field-info' ) ).toContainText( 'Outlet' );
	expect( b ).not.toBe( a );
	const surfaces = await publish();
	expect( surfaces ).toHaveLength( 2 );
	for ( const [ label, ref ] of [ [ 'A', a ], [ 'B', b ] ] ) {
		const surface = surfaces.find( s => s.label === label );
		expect( surface.layers[ 0 ].richText ).toEqual( [ { text: '\uFFFC', fieldRef: ref } ] );
	}
	const verifyArticle = await observeArticle( page );
	const previousResponse = await verifyArticle( article, '12 bar', '12 bar', current(), current(), false );
	const text = source.replace( inlet + outlet,
		outlet.replace( '12 bar', '8 bar' ) + inlet.replace( '12 bar', '137 kilopascals' ) );
	const witness = await beforeNativeSourceMutation( page, { base, owner, pageId, revisionId: current(), previousResponse } );
	const update = await api( { action: 'edit', baserevid: current(), title: owner, text, token }, true );
	expect( update.edit.result ).toBe( 'Success' );
	await confirmNativeSourceMutation( witness, update.edit.newrevid );
	const after = await api( { action: 'layersread', owner, revid: update.edit.newrevid } );
	expect( after.layersread.snapshot.surfaces ).toEqual( surfaces );
	const latest = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) ).query.pages[ 0 ];
	expect( latest.revisions[ 0 ].revid, 'Native latest source revision' ).toBe( update.edit.newrevid );
	await verifyArticle( article, '137 kilopascals', '8 bar', update.edit.newrevid, update.edit.newrevid, false );
	await verifyArticle( article + '&oldid=' + current(), '12 bar', '12 bar', current(), update.edit.newrevid, false );
	expect( errors ).toEqual( [] );
} );

test( 'the same photo and two PDF pages retain independent page fields', async ( { page } ) => {
	const { api, token, owner, pageId, source, inlet, outlet, article, current,
		button, picker, search, errors, open, place, publish, turn, allowanceWindow } = await setup( page );
	await open( 'A' );
	const a = await place( '12 bar' );
	expect( await publish() ).toHaveLength( 1 );
	await open( 'B' );
	const b = await place( '8 bar', true );
	expect( a ).not.toBe( b );
	await button( 'Change Field' ).click();
	await expect( picker.locator( 'select' ) ).toHaveValue( b );
	await search.fill( 'Station' );
	await expect( picker.locator( 'optgroup' ).first() ).toHaveAttribute( 'label', /Outlet/ );
	await search.press( 'Escape' );
	await expect( picker ).toHaveCount( 0 );
	const lock = page.locator( '.layer-item .layer-lock' ).first();
	await lock.click();
	await expect( page.locator( '.layers-field-info' ) ).toContainText( '8 bar' );
	await expect( page.locator( '.layers-field-info button' ) ).toHaveCount( 0 );
	await expect( button( 'Edit text' ) ).toHaveCount( 0 );
	await lock.click();
	await expect( button( 'Change Field' ) ).toBeVisible();
	expect( await publish() ).toHaveLength( 2 );
	await allowanceWindow();

	await open( 'Guide', 1 );
	expect( await place( '12 bar' ) ).toBe( a );
	await turn( 2, [] );
	expect( await place( '8 bar', true ) ).toBe( b );
	await turn( 1, [ a ] );
	await turn( 2, [ b ] );
	const surfaces = await publish();
	const revid = current();
	expect( surfaces ).toHaveLength( 4 );
	for ( const [ label, number, ref ] of [ [ 'A', 1, a ], [ 'B', 1, b ], [ 'Guide', 1, a ], [ 'Guide', 2, b ] ] ) {
		const surface = surfaces.find( ( s ) => s.label === label && s.source.page === number );
		expect( surface.layers ).toHaveLength( 1 );
		const layer = surface.layers[ 0 ];
		expect( layer.richText ).toEqual( [ { text: '\uFFFC', fieldRef: ref } ] );
		expect( layer.text ).toBe( '\uFFFC' );
		expect( Math.abs( layer.x / surface.canvas.width - 0.3 ) ).toBeLessThan( 0.02 );
		expect( Math.abs( layer.y / surface.canvas.height - 0.35 ) ).toBeLessThan( 0.02 );
	}
	expect( JSON.stringify( surfaces ) ).not.toContain( ' bar' );

	const verifyArticle = await observeArticle( page );
	const previousResponse = await verifyArticle( article, '12 bar', '8 bar', revid );
	const reordered = source.replace( inlet + outlet,
		outlet.replace( '8 bar', '42 bar' ) + inlet.replace( '12 bar', '15 bar' ) );
	const witness = await beforeNativeSourceMutation( page, { base, owner, pageId, revisionId: revid, previousResponse } );
	const update = await api( { action: 'edit', baserevid: revid, title: owner, text: reordered, token }, true );
	expect( update.edit.result ).toBe( 'Success' );
	await confirmNativeSourceMutation( witness, update.edit.newrevid );
	const after = await api( { action: 'layersread', owner, revid: update.edit.newrevid } );
	expect( after.layersread.snapshot.surfaces ).toEqual( surfaces );
	const latest = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) ).query.pages[ 0 ];
	expect( latest.revisions[ 0 ].revid, 'Native latest source revision' ).toBe( update.edit.newrevid );
	await verifyArticle( article, '15 bar', '42 bar', update.edit.newrevid );
	await verifyArticle( article + '&oldid=' + revid, '12 bar', '8 bar', revid, update.edit.newrevid );
	expect( errors ).toEqual( [] );
} );

test( 'recover an open PDF textbox and independently change or convert each field', async ( { page } ) => {
	const { open, turn, picker, search, publish, errors } = await setup( page );
	page.on( 'dialog', prompt => prompt.accept() );
	await open( 'Guide', 1 );
	await turn( 2, [] );
	const tools = page.locator( '.tool-dropdown[data-group-id="text"]' );
	await tools.locator( '.tool-dropdown-trigger' ).click();
	await tools.locator( '.tool-dropdown-item[data-tool="textbox"]' ).click();
	const canvas = page.locator( '.layers-canvas' );
	const box = await canvas.boundingBox();
	const move = ( x, y ) => page.mouse.move( box.x + box.width * x, box.y + box.height * y, { steps: 4 } );
	await move( 0.25, 0.30 );
	await page.mouse.down();
	await move( 0.70, 0.44 );
	await page.mouse.up();
	await page.locator( '.tool-button[data-tool="pointer"]' ).click();
	await canvas.dblclick( { position: { x: box.width * 0.47, y: box.height * 0.37 } } );
	const input = page.locator( '.layers-inline-text-editor' );
	await expect( input ).toBeVisible();
	const toolbar = page.locator( '.layers-text-toolbar:visible' );
	const insert = async ( value ) => {
		await toolbar.getByRole( 'button', { name: 'Insert Field' } ).click();
		await search.fill( value );
		await expect( picker.locator( 'option' ) ).toHaveCount( 1 );
		const ref = await picker.locator( 'select' ).inputValue();
		await search.press( 'Enter' );
		await expect( picker ).toHaveCount( 0 );
		return ref;
	};
	await page.keyboard.type( 'Pressure ' );
	const a = await insert( '12 bar' );
	await page.keyboard.type( ' to ' );
	const b = await insert( '8 bar' );
	await page.keyboard.type( ' here' );
	const spans = input.locator( '[data-layers-field]' );
	await spans.first().dblclick();
	await toolbar.locator( 'button[data-format="bold"]' ).click();
	await spans.nth( 1 ).dblclick();
	await toolbar.locator( 'button[data-format="italic"]' ).click();
	const original = [
		{ text: 'Pressure ' }, { text: '\uFFFC', fieldRef: a, style: { fontWeight: 'bold' } },
		{ text: ' to ' }, { text: '\uFFFC', fieldRef: b, style: { fontStyle: 'italic' } }, { text: ' here' }
	];
	await expect( input ).toContainText( 'Pressure 12 bar to 8 bar here' );
	// Reload without blurring the input or finishing the edit. The pagehide backup must be sufficient.
	await page.reload( { waitUntil: 'domcontentloaded' } );
	const dialog = page.locator( 'dialog.layers-page-recovery' );
	await expect( dialog ).toBeVisible();
	// An earlier autosave and the pagehide copy may both be offered in either order.
	const draft = dialog.locator( 'select' );
	const preview = dialog.locator( 'pre' );
	const sentence = 'Pressure 12 bar to 8 bar here';
	for ( let index = 0; index < await draft.locator( 'option' ).count(); index++ ) {
		if ( await preview.textContent() === sentence ) {
			break;
		}
		await draft.selectOption( { index } );
	}
	await expect( preview ).toHaveText( sentence );
	const review = dialog.getByRole( 'button', { name: 'Review this draft' } );
	if ( await review.count() ) {
		await review.click();
	}
	await dialog.getByRole( 'button', { name: 'Continue draft', exact: true } ).click();
	await expect( dialog ).toHaveCount( 0 );
	const layers = () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	const runs = async () => ( await layers() )[ 0 ]?.richText;
	await expect.poll( runs ).toEqual( original );
	await page.keyboard.press( 'Control+z' );
	await expect.poll( runs ).toBeUndefined();
	await page.keyboard.press( 'Control+y' );
	await expect.poll( runs ).toEqual( original );
	await page.locator( '.layer-item[data-layer-id]' ).first().click();
	const properties = page.locator( '.layers-field-info' );
	await properties.first().getByRole( 'button', { name: 'Change Field' } ).click();
	await search.fill( 'Outlet' );
	const select = picker.locator( 'select' );
	await select.selectOption( { label: 'Station · Outlet' } );
	const station = await select.inputValue();
	expect( [ a, b ] ).not.toContain( station );
	await search.press( 'Enter' );
	const changed = original.slice();
	changed[ 1 ] = { ...changed[ 1 ], fieldRef: station };
	await expect.poll( runs ).toEqual( changed );
	await properties.nth( 1 ).getByRole( 'button', { name: 'Convert to Plain Text' } ).click();
	const plain = changed.slice();
	plain[ 3 ] = { text: '8 bar', style: { fontStyle: 'italic' } };
	await expect.poll( runs ).toEqual( plain );
	for ( const [ key, expected ] of [ [ 'z', changed ], [ 'z', original ], [ 'y', changed ], [ 'y', plain ] ] ) {
		await page.keyboard.press( 'Control+' + key );
		await expect.poll( runs ).toEqual( expected );
	}
	const surfaces = await publish();
	expect( surfaces.find( s => s.source.page === 1 ).layers ).toEqual( [] );
	const saved = surfaces.find( s => s.source.page === 2 ).layers[ 0 ];
	expect( saved.richText ).toEqual( plain );
	expect( saved.text ).toBe( 'Pressure \uFFFC to 8 bar here' );
	expect( JSON.stringify( saved ) ).not.toMatch( /12 bar|Outlet/ );
	expect( errors ).toEqual( [] );
} );

test( 'a changed SOP row cannot silently redirect a saved slide field', async ( { page } ) => {
	const { api, token, owner, pageId, source, inlet, outlet, article, current, place, publish, errors } = await setup( page, { slide: true } );
	await page.goto( article );
	const slide = page.locator( '#panel .layers-creation-slide' );
	await slide.hover();
	await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
	const a = await place( '12 bar' );
	await place( '8 bar', false, 0.65 );
	const surfaces = await publish();
	const original = current();
	let revision = original;
	await page.addInitScript( () => {
		window.slidePaints = [];
		const draw = CanvasRenderingContext2D.prototype.fillText;
		CanvasRenderingContext2D.prototype.fillText = function ( text, ...args ) {
			if ( this.canvas.closest?.( '#panel' ) ) {
				window.slidePaints.push( text );
			}
			return draw.call( this, text, ...args );
		};
	} );
	const readTwice = async ( expected, old = false ) => {
		let response;
		for ( let i = 0; i < 2; i++ ) {
			response = await page.goto( old ? article + '&oldid=' + original : article );
			await page.locator( '#panel canvas' ).first().scrollIntoViewIfNeeded();
			await expect.poll( () => page.evaluate( () => window.slidePaints ) ).toContain( '8 bar' );
			expect( await page.evaluate( () => mw.config.get( 'wgRevisionId' ) ) ).toBe( old ? original : revision );
			const values = await page.evaluate( () => Array.from( new Set( window.slidePaints.filter( Boolean ) ) ) );
			expect( values.sort() ).toEqual( [ '8 bar', expected ].filter( Boolean ).sort() );
		}
		return response;
	};
	let previousResponse = await readTwice( '12 bar' );
	const duplicate = inlet.replace( '12 bar', 'ambiguous A' ) + inlet.replace( '12 bar', 'ambiguous B' ) + outlet;
	for ( const [ text, reading, indicator ] of [
		[ source.replace( '|Pressure=12 bar', '' ), '—', 'Field missing' ],
		[ source.replace( inlet + outlet, duplicate ), '—', 'Choose a source' ],
		[ source.replace( '12 bar', '' ), '', 'Empty field' ],
		[ source.replace( '12 bar', '0' ), '0', '0' ]
	] ) {
		const witness = await beforeNativeSourceMutation( page, { base, owner, pageId, revisionId: revision, previousResponse } );
		const update = await api( { action: 'edit', baserevid: revision, title: owner, text, token }, true );
		expect( update.edit.result ).toBe( 'Success' );
		await confirmNativeSourceMutation( witness, update.edit.newrevid );
		revision = update.edit.newrevid;
		const after = await api( { action: 'layersread', owner, revid: revision } );
		expect( after.layersread.snapshot.surfaces ).toEqual( surfaces );
		previousResponse = await readTwice( reading );
		await page.locator( '#panel canvas' ).first().hover();
		await page.locator( '#panel .layers-viewer-overlay-btn--edit' ).click();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
		const target = await page.evaluate( ref => window.layersEditorInstance.stateManager.get( 'layers' )
			.find( layer => layer.richText?.[ 0 ]?.fieldRef === ref )?.id, a );
		expect( target ).toBeTruthy();
		await page.locator( '.layer-item[data-layer-id="' + target + '"]' ).click();
		const info = page.locator( '.layers-field-info' );
		await expect( info.getByText( indicator, { exact: true } ) ).toBeVisible();
		await expect( info ).not.toContainText( /ambiguous [AB]|12 bar/ );
		await expect( info.getByRole( 'button', { name: 'Convert to Plain Text' } ) ).toHaveCount( reading === '0' ? 1 : 0 );
	}
	await readTwice( '12 bar', true );
	expect( errors ).toEqual( [] );
} );

// Run separately on a fresh account. This intentionally reaches the default one-minute limit.
test( 'PDF creation limit preserves both unsaved pages and allows a same-tab retry', async ( { page }, testInfo ) => {
	test.skip( process.env.LAYERS_TEST_PDF_TURN_LIMIT !== '1', 'Only for the disposable PDF rate-limit run' );
	const { api, current, owner, open, place, publish, turn, errors } = await setup( page );
	test.setTimeout( 155000 );
	await open( 'Guide', 1 );
	const refs = [ null, await place( '12 bar' ) ];
	await turn( 2, [] );
	refs.push( await place( '8 bar' ) );
	const state = () => page.evaluate( () => {
		const editor = window.layersEditorInstance;
		return {
			page: editor.page, layers: editor.stateManager.get( 'layers' ),
			selection: editor.stateManager.get( 'selectedLayerIds' ),
			timeline: editor.historyManager.captureTimeline(), image: editor.config.imageUrl
		};
	} );
	const revision = async () => ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) )
		.query.pages[ 0 ].revisions[ 0 ].revid;
	let refused;
	for ( let i = 0; i < 15; i++ ) {
		const before = await state();
		const target = 3 - before.page;
		const response = page.waitForResponse( r => r.request().postData()?.includes( 'layerspdfcreationread' ) );
		await page.locator( target === 2 ? '.page-next-button' : '.page-prev-button' ).click();
		const result = await ( await response ).json();
		if ( result.error ) {
			expect( result.error.code ).toBe( 'ratelimited' );
			refused = { before, target };
			break;
		}
		await page.waitForFunction( n => window.layersEditorInstance.page === n && !window.layersEditorInstance.pendingPdfPage, target );
	}
	expect( refused ).toBeTruthy();
	const { before, target } = refused;
	const message = 'Could not open page ' + target + '. You are still on page ' + before.page +
		', and your unsaved work is safe. The PDF editing limit has been reached. Wait a moment, then try again.';
	const notice = page.locator( '.mw-notification.layers-pdf-turn-error' );
	await expect( notice ).toHaveCount( 1 );
	await expect( notice ).toBeVisible();
	await expect( notice ).toContainText( message );
	// Modern core announces from its dedicated region instead of the visual toast.
	const nativeLive = page.locator( '#mw-aria-live-region[aria-live]' );
	if ( await nativeLive.count() ) {
		await expect( nativeLive ).toHaveCount( 1 );
		await expect( nativeLive ).toHaveText( message );
	} else {
		await expect( notice ).toHaveRole( 'status' );
	}
	await expect( notice ).toBeInViewport();
	// MediaWiki's notification area passes pointer events through to the toolbar.
	await expect( notice ).toHaveClass( /mw-notification-visible/ );
	const live = page.locator( '#layers-announcer-assertive' );
	await expect( live ).toHaveAttribute( 'aria-live', 'assertive' );
	await expect.poll( () => live.ariaSnapshot() ).toContain( message );
	const aboveEditor = node => {
		const overlay = node.closest( '.mw-notification-area-overlay' ) || node.closest( '.mw-notification-area' );
		return Number( getComputedStyle( overlay ).zIndex ) > Number( getComputedStyle( document.querySelector( '.layers-editor' ) ).zIndex );
	};
	expect( await notice.evaluate( aboveEditor ) ).toBe( true );
	await page.screenshot( { path: testInfo.outputPath( 'turn-limit.png' ) } );
	await notice.screenshot( { path: testInfo.outputPath( 'notice.png' ) } );
	expect( await state() ).toEqual( before );
	expect( await revision() ).toBe( current() );
	// The same editing allowance also protects each required read before Save.
	// Save checks both pages in sequence. The allowance can admit the first and refuse the second.
	const reads = [];
	let publications = 0;
	page.on( 'request', request => {
		const body = request.postData();
		if ( body?.includes( 'layerspublish' ) ) {
			publications++;
		} else if ( body?.includes( 'layerspdfcreationread' ) ) {
			reads.push( request );
		}
	} );
	await page.getByRole( 'button', { name: 'Save', exact: true } ).click();
	const saveMessage = 'Your changes haven’t been saved. The PDF editing limit has been reached. Keep this tab open, wait a moment, then try Save again.';
	const saveNotice = page.locator( '.mw-notification.layers-save-error' );
	await expect( saveNotice ).toBeVisible();
	await expect( saveNotice ).toBeInViewport();
	await expect( saveNotice ).toContainText( saveMessage );
	const attempts = reads.length;
	expect( [ 1, 2 ] ).toContain( attempts );
	for ( const [ index, request ] of reads.entries() ) {
		const result = await ( await request.response() ).json();
		if ( index === attempts - 1 ) {
			expect( result.error?.code ).toBe( 'ratelimited' );
		} else {
			expect( result.error ).toBeUndefined();
			expect( result.layerspdfcreationread ).toBeDefined();
		}
	}
	await expect( saveNotice ).toHaveClass( /mw-notification-visible/ );
	expect( await saveNotice.evaluate( aboveEditor ) ).toBe( true );
	await expect.poll( () => live.ariaSnapshot() ).toContain( saveMessage );
	await page.screenshot( { path: testInfo.outputPath( 'save-limit.png' ) } );
	expect( publications ).toBe( 0 );
	expect( await state() ).toEqual( before );
	expect( await revision() ).toBe( current() );
	// Allow the real counter to expire. No configuration changes or automatic client retries.
	await page.waitForTimeout( 61000 );
	expect( reads ).toHaveLength( attempts );
	expect( await state() ).toEqual( before );
	expect( publications ).toBe( 0 );
	expect( await revision() ).toBe( current() );
	await turn( target, [ refs[ target ] ] );
	const saved = await publish();
	expect( publications ).toBe( 1 );
	for ( const number of [ 1, 2 ] ) {
		const member = saved.find( s => s.source.page === number );
		expect( member.layers.map( layer => layer.richText ) ).toEqual( [ [ { text: '\uFFFC', fieldRef: refs[ number ] } ] ] );
	}
	expect( errors ).toEqual( [] );
} );

test( 'visual history resolves each revision and Restore keeps the newer source', async ( { page }, testInfo ) => {
	const { api, token, owner, source, article, current, place, publish, button, picker, search, errors } = await setup( page, { slide: true } );
	await page.addInitScript( () => {
		window.revisionPaints = {};
		const draw = CanvasRenderingContext2D.prototype.fillText;
		CanvasRenderingContext2D.prototype.fillText = function ( text, ...args ) {
			const host = this.canvas.closest?.( '.layers-drawing-diff-view, #panel, #layers-history-container' );
			if ( host && text ) {
				const key = host.dataset.layersRevision || host.id;
				( window.revisionPaints[ key ] ||= [] ).push( text );
			}
			return draw.call( this, text, ...args );
		};
	} );
	const paint = async ( id, value ) => {
		await expect.poll( () => page.evaluate( key => [ ...new Set( window.revisionPaints[ key ] ) ], id ) ).toEqual( [ value ] );
	};
	await page.goto( article );
	const slide = page.locator( '#panel .layers-creation-slide' );
	await slide.hover();
	await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
	const inlet = await place( '12 bar' );
	const initial = await publish();
	const a = current();
	const surface = initial[ 0 ].id;
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	await page.goto( article );
	await page.locator( '#panel canvas' ).first().hover();
	await page.locator( '#panel .layers-viewer-overlay-btn--edit' ).click();
	const recovery = page.locator( 'dialog.layers-page-recovery' );
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready ||
		document.querySelector( 'dialog.layers-page-recovery[open]' ) );
	if ( await recovery.isVisible() ) {
		await expect( recovery.getByRole( 'heading', { name: 'Restore editing history?', exact: true } ) ).toBeVisible();
		await expect( recovery.locator( 'pre' ) ).toHaveText( '12 bar' );
		await recovery.getByRole( 'button', { name: 'Restore history', exact: true } ).click();
	}
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
	await page.locator( '.layer-item[data-layer-id]' ).first().click();
	await button( 'Change Field' ).click();
	await search.fill( '8 bar' );
	const outlet = await picker.locator( 'select' ).inputValue();
	expect( outlet ).not.toBe( inlet );
	await search.press( 'Enter' );
	await expect( page.locator( '.layers-field-info' ) ).toContainText( '8 bar' );
	const changed = await publish();
	const b = current();
	expect( JSON.stringify( changed ) ).toBe( JSON.stringify( initial ).replace( inlet, outlet ) );
	const newer = source.replace( '12 bar', '137 kilopascals' );
	const edit = await api( { action: 'edit', baserevid: b, title: owner, text: newer, token }, true );
	const c = edit.edit.newrevid;
	await page.goto( article + '&oldid=' + b + '&diff=' + c );
	await expect( page.locator( '.diff-addedline' ).filter( { hasText: '137 kilopascals' } ).first() ).toBeVisible();
	await expect( page.locator( '.layers-drawing-diff' ) ).toHaveCount( 0 );
	await page.goto( article + '&oldid=' + a + '&diff=' + c );
	const pair = page.locator( '.layers-drawing-diff__pair' );
	await expect( pair ).toHaveCount( 1 );
	await pair.scrollIntoViewIfNeeded();
	await paint( a, '12 bar' );
	await paint( c, '8 bar' );
	await pair.screenshot( { path: testInfo.outputPath( 'visual-history.png' ) } );
	await page.goto( article + '&action=history' );
	const link = page.locator( 'a.layers-history-view-link[href*="revid=' + a + '&"][href*="surface=' + surface + '"]' );
	await link.click();
	await page.locator( '#layers-history-container canvas' ).first().scrollIntoViewIfNeeded();
	await paint( 'layers-history-container', '12 bar' );
	await Promise.all( [ page.waitForNavigation(), button( 'Restore this version' ).click() ] );
	const latest = async () => ( await api( { action: 'query', titles: owner, prop: 'revisions',
		rvprop: 'ids|content|tags', rvslots: 'main' } ) ).query.pages[ 0 ].revisions[ 0 ];
	const d = await latest();
	expect( d.parentid ).toBe( c );
	expect( d.slots.main.content ).toBe( newer );
	await expect.poll( async () => ( await latest() ).tags ).toContain( 'layers-page-drawing' );
	const restored = ( await api( { action: 'layersread', owner, revid: d.revid } ) ).layersread.snapshot.surfaces;
	expect( restored ).toEqual( initial );
	for ( const [ url, value ] of [ [ article, '137 kilopascals' ], [ article + '&oldid=' + a, '12 bar' ] ] ) {
		await page.goto( url );
		await page.locator( '#panel canvas' ).first().scrollIntoViewIfNeeded();
		await paint( 'panel', value );
	}
	console.log( 'Field revisions', { owner, surface, a, b, c, d: d.revid } );
	expect( errors ).toEqual( [] );
} );

test( 'whole-page source preview uses the draft and refuses a stale layer-only base', async ( { page }, testInfo ) => {
	const { api, token, owner, source, inlet, outlet, article, current, errors, open, place, publish, turn, allowanceWindow } =
		await setup( page, { slide: true } );
	test.setTimeout( 220000 );
	page.on( 'dialog', dialog => dialog.accept() );
	await open( 'A' );
	const a = await place( '12 bar' );
	await publish();
	await open( 'B' );
	const b = await place( '8 bar' );
	await publish();
	await allowanceWindow();
	await open( 'Guide', 1 );
	expect( await place( '12 bar' ) ).toBe( a );
	await turn( 2, [] );
	expect( await place( '8 bar' ) ).toBe( b );
	await publish();
	await allowanceWindow();
	await page.goto( article );
	const slide = page.locator( '#panel .layers-creation-slide' );
	await slide.hover();
	await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
	expect( await place( '12 bar' ) ).toBe( a );
	const original = await publish();
	const baseId = current();
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	await page.addInitScript( installFinalCanvasText );
	await page.addInitScript( () => {
		const draw = CanvasRenderingContext2D.prototype.fillText;
		window.paints = {};
		CanvasRenderingContext2D.prototype.fillText = function ( text, ...args ) {
			const zone = this.canvas.closest( '#panel,#manual,#pump-in,#pump-out,.layers-lightbox-overlay' );
			if ( zone && text.endsWith( ' bar' ) ) {
				window.paints[ zone.id || 'large' ] = text;
			}
			return draw.call( this, text, ...args );
		};
	} );
	const edit = async ( revid ) => {
		await page.goto( article + '&action=edit' );
		await expect( page.locator( '[name="editRevId"]' ) ).toHaveValue( String( revid ) );
	};
	const check = async ( left, right ) => {
		for ( const id of [ 'pump-in', 'pump-out', 'manual', 'panel' ] ) {
			await page.locator( '#' + id ).scrollIntoViewIfNeeded();
			if ( id === 'panel' ) {
				await expect.poll( () => page.evaluate( key => window.paints[ key ], id ) ).toBe( left );
			} else {
				await expect.poll( () => page.evaluate( key => window.layersFinalCanvasText(
					'#' + key + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' )
					.filter( word => word.endsWith( ' bar' ) ), id ) ).toEqual( [ id === 'pump-out' ? right : left ] );
			}
		}
	};
	const preview = async ( text ) => {
		await page.locator( '#wpTextbox1' ).fill( text );
		await Promise.all( [ page.waitForNavigation( { waitUntil: 'domcontentloaded' } ),
			page.locator( '#wpPreview' ).click() ] );
		await expect( page.locator( '#wikiPreview' ) ).toBeVisible();
		await expect( page.locator( '#wikiPreview .layers-slide-error, #wikiPreview .layers-viewer-overlay-btn--edit, #wikiPreview #backup canvas' ) ).toHaveCount( 0 );
	};
	const draft = source.replace( inlet + outlet,
		outlet.replace( '8 bar', '23 bar' ) + inlet.replace( '12 bar', '19 bar' ) );
	await edit( baseId );
	await preview( draft );
	await check( '19 bar', '23 bar' );
	await page.locator( '#panel canvas' ).first().hover();
	await page.locator( '#panel .layers-viewer-overlay-btn--view' ).click();
	await expect.poll( () => page.evaluate( () => window.paints.large ) ).toBe( '19 bar' );
	await page.locator( '.layers-lightbox-close' ).click();
	await expect( page.locator( '.layers-lightbox-overlay' ) ).toBeHidden();
	await page.locator( '#manual canvas' ).first().hover();
	await page.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
	await expect( page.locator( '.layers-lightbox-page-next' ) ).toBeEnabled();
	await page.locator( '.layers-lightbox-page-next' ).click();
	await expect.poll( () => page.evaluate( () => window.paints.large ) ).toBe( '23 bar' );
	await page.locator( '.layers-lightbox-page-prev' ).click();
	await expect.poll( () => page.evaluate( () => window.paints.large ) ).toBe( '19 bar' );
	await page.locator( '.layers-lightbox-close' ).click();
	await expect( page.locator( '.layers-lightbox-overlay' ) ).toBeHidden();
	await page.mouse.move( 0, 0 );
	await page.locator( '#wikiPreview' ).screenshot( { path: testInfo.outputPath( 'source-preview.png' ) } );
	await page.locator( '#panel' ).screenshot( { path: testInfo.outputPath( 'slide.png' ) } );
	await preview( draft.replace( '19 bar', '27 bar' ) );
	await check( '27 bar', '23 bar' );
	await page.locator( '.cancelLink a, a.cancelLink, .mw-edit-cancel a' ).first().click();
	await page.waitForURL( url => !url.searchParams.has( 'action' ) );
	await check( '12 bar', '8 bar' );
	const read = async () => ( await api( { action: 'query', titles: owner, prop: 'revisions', rvslots: 'main',
		rvprop: 'ids|content' } ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( await read() ).toMatchObject( { revid: baseId, slots: { main: { content: source } } } );
	await edit( baseId );
	const data = ( await api( { action: 'layersread', owner, revid: baseId } ) ).layersread.snapshot;
	expect( data.surfaces ).toEqual( original );
	data.surfaces.find( s => s.kind === 'slide' ).layers[ 0 ].x += 10;
	const newer = ( await api( { action: 'layerspublish', owner, baserevid: baseId,
		data: JSON.stringify( data ), token }, true ) ).layerspublish.revid;
	expect( newer ).toBeGreaterThan( baseId );
	await preview( draft );
	await expect( page.locator( '#wikiPreview [data-layers-binding], #wikiPreview .layers-viewer-overlay-btn' ) ).toHaveCount( 0 );
	expect( await page.evaluate( () => window.mw.config.get( 'wgLayersFormPreview' ) ) ).toBeFalsy();
	expect( await read() ).toMatchObject( { revid: newer, slots: { main: { content: source } } } );
	await page.locator( '#wikiPreview' ).screenshot( { path: testInfo.outputPath( 'stale-base.png' ) } );
	await edit( newer );
	await preview( draft );
	await check( '19 bar', '23 bar' );
	await page.locator( '#wpSave' ).click();
	await page.waitForURL( url => !url.searchParams.has( 'action' ) );
	await check( '19 bar', '23 bar' );
	const saved = await read();
	expect( saved.parentid ).toBe( newer );
	expect( saved.slots.main.content ).toBe( draft );
	expect( ( await api( { action: 'layersread', owner, revid: saved.revid } ) ).layersread.snapshot.surfaces )
		.toEqual( data.surfaces );
	await page.goto( article + '&oldid=' + baseId );
	await check( '12 bar', '8 bar' );
	expect( errors ).toEqual( [] );
} );

for ( const [ medium, target ] of [ [ 'slide', '#panel' ], [ 'image', '#pump-in' ], [ 'PDF', '#manual' ] ] ) {
	test( medium + ' rotated sentences keep two field links through zoom and editing', async ( { page }, testInfo ) => {
		await editRotatedFields( page, testInfo, target );
	} );
}

async function editRotatedFields( page, testInfo, target ) {
	const { api, token, owner, source, article, current, open, place, publish, errors } = await setup( page, { slide: true } );
	const slide = page.locator( '#panel .layers-creation-slide' );
	const ready = () => page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
	if ( target === '#panel' ) {
		await page.goto( article );
		await slide.hover();
		await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
		await ready();
	} else if ( target === '#manual' ) {
		await open( 'Guide', 1 );
	} else {
		await open( 'A' );
	}
	const a = await place( '12 bar' );
	const b = await place( '8 bar', true, 0.52 );
	await place( '12 bar', false, 0.72 );
	await publish();
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	const data = ( await api( { action: 'layersread', owner, revid: current() } ) ).layersread.snapshot;
	const runs = [
		{ text: 'From ' }, { text: '\uFFFC', fieldRef: a, style: { fontWeight: 'bold' } },
		{ text: ' to ' }, { text: '\uFFFC', fieldRef: b, style: { fontStyle: 'italic' } }, { text: ' here' }
	];
	const layers = data.surfaces[ 0 ].layers;
	for ( const [ i, type ] of [ 'text', 'textbox', 'callout' ].entries() ) {
		Object.assign( layers[ i ], { type, x: 220, y: 169 + 122 * i, fontSize: 18,
			rotation: [ -14, 12, -10 ][ i ], text: runs.map( run => run.text ).join( '' ), richText: runs,
			...( i ? { width: 225, height: 84, fill: '#ffffff', stroke: '#336699', strokeWidth: 2 } : {} ) } );
	}
	const saved = ( await api( { action: 'layerspublish', owner, baserevid: current(), data: JSON.stringify( data ), token }, true ) ).layerspublish;
	const text = source.replace( '12 bar', '137 kilopascals' );
	const revision = ( await api( { action: 'edit', title: owner, text, baserevid: saved.revid, token }, true ) ).edit.newrevid;
	await page.goto( article );
	await page.locator( target + ' canvas' ).first().hover();
	await page.locator( target + ' .layers-viewer-overlay-btn--edit' ).click();
	await ready();
	const canvas = page.locator( '.layers-canvas' );
	const input = page.locator( '.layers-inline-text-editor' );
	const spans = input.locator( '[data-layers-field]' );
	const zoom = async level => {
		await page.evaluate( value => window.layersEditorInstance.canvasManager.setZoom( value ), level );
		await expect.poll( () => canvas.evaluate( () => Math.round( 100 * window.layersEditorInstance.canvasManager.zoom ) ) ).toBe( level * 100 );
	};
	const point = ( i, u = 0.5 ) => canvas.evaluate( ( el, [ index, fraction ] ) => {
		const editor = window.layersEditorInstance;
		const layer = editor.stateManager.get( 'layers' )[ index ];
		const bounds = editor.canvasManager.getLayerBounds( layer );
		const rect = el.getBoundingClientRect();
		const dx = ( fraction - 0.5 ) * bounds.width, angle = layer.rotation * Math.PI / 180;
		return {
			x: rect.left + ( bounds.x + bounds.width / 2 + dx * Math.cos( angle ) ) * rect.width / el.width,
			y: rect.top + ( bounds.y + bounds.height / 2 + dx * Math.sin( angle ) ) * rect.height / el.height
		};
	}, [ i, u ] );
	const press = key => page.keyboard.press( key );
	const currentRuns = index => page.evaluate( i => window.layersEditorInstance.stateManager.get( 'layers' )[ i ].richText, index );
	// Scripted clipboard events share only this synthetic payload. Never access the OS clipboard.
	const editable = input.locator( '.layers-inline-content-wrapper' );
	const paste = payload => editable.evaluate( ( el, entries ) => {
		const clipboardData = new DataTransfer();
		for ( const [ key, value ] of entries ) {
			clipboardData.setData( key, value );
		}
		return el.dispatchEvent( new ClipboardEvent( 'paste', { bubbles: true, cancelable: true, clipboardData } ) );
	}, payload );
	const editText = page.getByRole( 'button', { name: 'Edit text', exact: true } );
	const start = await point( 0 );
	await page.touchscreen.tap( start.x, start.y );
	await expect( editText ).toBeVisible();
	await editText.focus();
	await press( 'Enter' );
	await spans.first().dblclick();
	const payload = await editable.evaluate( el => {
		const clipboardData = new DataTransfer();
		el.dispatchEvent( new ClipboardEvent( 'copy', { bubbles: true, cancelable: true, clipboardData } ) );
		return clipboardData.types.map( key => [ key, clipboardData.getData( key ) ] );
	} );
	expect( Object.fromEntries( payload ) ).toHaveProperty( 'application/x-layers-field' );
	await press( 'Control+End' );
	expect( await paste( payload ) ).toBe( false );
	await expect( spans ).toHaveText( [ '137 kilopascals', '8 bar', '137 kilopascals' ] );
	await expect( spans.last() ).toHaveAttribute( 'data-layers-field', a );
	await expect( spans.last() ).toHaveCSS( 'font-weight', '700' );
	await press( 'Escape' );
	await expect( input ).toBeHidden();
	await expect.poll( () => currentRuns( 0 ) ).toEqual( runs );
	const alter = async ( i, level ) => {
		const p = await point( i, level < 1 ? 0.06 : 0.94 );
		await page.touchscreen.tap( p.x, p.y );
		await expect( page.locator( '.layers-field-info' ).first() ).toContainText( '137 kilopascals' );
		if ( level < 1 ) {
			await page.mouse.dblclick( p.x, p.y );
		} else {
			await editText.tap();
			expect( await page.evaluate( () => window.getSelection().isCollapsed ) ).toBe( true );
		}
		await expect( input ).toBeVisible();
		await expect( spans ).toHaveText( [ '137 kilopascals', '8 bar' ] );
		await expect( spans.first() ).toHaveAttribute( 'data-layers-field', a );
		await expect( spans.last() ).toHaveAttribute( 'data-layers-field', b );
		await expect( spans.first() ).toHaveCSS( 'font-weight', '700' );
		await expect( spans.last() ).toHaveCSS( 'font-style', 'italic' );
		const bar = await page.locator( '.layers-text-toolbar:visible' ).boundingBox();
		const frame = await input.boundingBox();
		expect( bar.y + bar.height <= frame.y || bar.y >= frame.y + frame.height ).toBe( true );
		await spans.first().dblclick();
		expect( await page.evaluate( () => window.getSelection().toString() ) ).toBe( '137 kilopascals' );
		await press( 'ArrowLeft' );
		await press( 'Shift+ArrowRight' );
		expect( await page.evaluate( () => window.getSelection().toString() ) ).toBe( '137 kilopascals' );
		await press( 'ArrowLeft' );
		await page.keyboard.type( '>' );
		await spans.last().tap();
		await spans.last().dblclick();
		await press( 'ArrowRight' );
		await press( 'Shift+ArrowLeft' );
		expect( await page.evaluate( () => window.getSelection().toString() ) ).toBe( '8 bar' );
		await press( 'ArrowRight' );
		await page.keyboard.type( '<' );
		await expect( input ).toHaveText( 'From >137 kilopascals to 8 bar< here' );
		const lines = await editable.evaluate( el => el.offsetHeight / parseFloat( getComputedStyle( el ).fontSize ) );
		expect( lines > 2 ).toBe( i !== 0 );
		expect( await page.evaluate( () => window.layersEditorInstance.canvasManager.zoom ) ).toBe( level );
		await page.screenshot( { path: testInfo.outputPath( 'edited-' + i + '-' + level + '.png' ) } );
	};
	const edited = [ { text: 'From >' }, ...runs.slice( 1, 4 ), { text: '< here' } ];
	for ( const level of [ 0.85, 1.25 ] ) {
		await zoom( level );
		for ( const i of [ 0, 1, 2 ] ) {
			await alter( i, level );
			if ( level > 1 && i === 2 ) {
				break;
			}
			await press( 'Control+Enter' );
			await expect( input ).toBeHidden();
			await expect.poll( () => currentRuns( i ) ).toEqual( edited );
			await press( 'Control+z' );
			await expect.poll( () => currentRuns( i ) ).toEqual( runs );
			if ( level > 1 ) {
				await press( 'Control+y' );
				await expect.poll( () => currentRuns( i ) ).toEqual( edited );
			}
		}
	}
	// The last callout is still being edited when the page unloads.
	await page.reload( { waitUntil: 'domcontentloaded' } );
	const recovery = page.locator( 'dialog.layers-page-recovery' );
	await expect( recovery ).toBeVisible();
	const preview = recovery.locator( 'pre' );
	const choices = recovery.locator( 'select' );
	const complete = async () => ( await preview.textContent() ).split( 'From >137 kilopascals to 8 bar< here' ).length === 4;
	for ( let i = 0; i < await choices.locator( 'option' ).count() && !await complete(); i++ ) {
		await choices.selectOption( { index: i } );
	}
	expect( await complete() ).toBe( true );
	const review = recovery.getByRole( 'button', { name: 'Review this draft' } );
	if ( await review.count() ) {
		await review.click();
	}
	await expect( recovery.getByRole( 'heading', { name: 'Recover unsaved changes?', exact: true } ) ).toBeVisible();
	await recovery.getByRole( 'button', { name: 'Recover changes', exact: true } ).click( { timeout: 10000 } );
	await expect( recovery ).toHaveCount( 0 );
	for ( const i of [ 0, 1, 2 ] ) {
		await expect.poll( () => currentRuns( i ) ).toEqual( edited );
	}
	const response = page.waitForResponse( r => r.request().postData()?.includes( 'layerspublish' ) );
	await page.getByRole( 'button', { name: 'Save', exact: true } ).first().click();
	const result = ( await ( await response ).json() ).layerspublish;
	expect( result.result ).toBe( 'Success' );
	const record = ( await api( { action: 'query', titles: owner, prop: 'revisions',
		rvprop: 'ids|content', rvslots: 'main' } ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( record ).toMatchObject( { parentid: revision, revid: result.revid, slots: { main: { content: text } } } );
	const final = ( await api( { action: 'layersread', owner, revid: result.revid } ) ).layersread.snapshot;
	expect( final.surfaces[ 0 ].layers ).toEqual( layers.map( layer => ( {
		...layer, richText: edited, text: 'From >\uFFFC to \uFFFC< here'
	} ) ) );
	// Only the slide supports all three export formats in this fixture.
	if ( target !== '#panel' ) {
		expect( errors ).toEqual( [] );
		return;
	}
	await page.addInitScript( () => {
		window.paints = [];
		const paint = CanvasRenderingContext2D.prototype.fillText;
		CanvasRenderingContext2D.prototype.fillText = function ( value, ...args ) {
			window.paints.push( [ value, this.font, Math.round( Math.atan2( this.getTransform().b, this.getTransform().a ) * 180 / Math.PI ) ] );
			return paint.call( this, value, ...args );
		};
		const append = Node.prototype.appendChild;
		Node.prototype.appendChild = function ( node ) {
			const result = append.call( this, node );
			if ( node.classList?.contains( 'layers-print-frame' ) ) {
				node.contentWindow.print = () => {
					window.printed = Array.from( node.contentDocument.images, image => image.naturalWidth );
				};
			}
			return result;
		};
	} );
	await page.goto( article );
	await page.locator( '#panel canvas' ).first().hover();
	await page.locator( '#panel .layers-viewer-overlay-btn--view' ).click();
	await expect( page.locator( '.layers-lightbox-download' ) ).toBeEnabled();
	for ( const mode of [ 'download-png', 'download', 'print' ] ) {
		await page.evaluate( () => { window.paints = []; } );
		const download = mode === 'print' ? null : page.waitForEvent( 'download' );
		await page.locator( '.layers-lightbox-' + mode ).click();
		if ( download ) {
			const file = await download;
			await file.saveAs( testInfo.outputPath( mode === 'download' ? 'slide.pdf' : 'slide.png' ) );
		} else {
			await page.waitForFunction( () => window.printed?.length );
			expect( await page.evaluate( () => window.printed ) ).toEqual( [ 800 ] );
		}
		const paints = await page.evaluate( () => window.paints );
		for ( const angle of [ -14, 12, -10 ] ) {
			const words = paints.filter( row => row[ 2 ] === angle );
			expect( words ).toContainEqual( [ '137 kilopascals', expect.stringContaining( 'bold' ), angle ] );
			expect( words ).toContainEqual( [ '8 bar', expect.stringContaining( 'italic' ), angle ] );
			const sentence = words.map( row => row[ 0 ] ).join( '' );
			expect( sentence ).toContain( 'From >137 kilopascals to 8 bar< here' );
			expect( sentence ).not.toContain( 'From >8 bar to 137 kilopascals< here' );
		}
	}
	const other = owner + ' control';
	const control = ( await api( { action: 'edit', title: other, token, text, createonly: 1 }, true ) ).edit;
	await page.goto( base + '/index.php?title=' + encodeURIComponent( other ) );
	await slide.hover();
	await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
	await ready();
	const controlRef = await place( '8 bar' );
	await editText.tap();
	await expect( spans ).toHaveText( [ '8 bar' ] );
	// A copied reference from another owner may paste only its captured ordinary text.
	await press( 'Control+End' );
	expect( await paste( payload ) ).toBe( false );
	await expect( input ).toHaveText( '8 bar137 kilopascals' );
	await expect( spans ).toHaveText( [ '8 bar' ] );
	await expect( spans ).toHaveAttribute( 'data-layers-field', controlRef );
	await expect( editable.locator( '[data-layers-field="' + a + '"]' ) ).toHaveCount( 0 );
	// Untrusted field HTML without a plain-text clipboard representation cannot insert anything.
	expect( await paste( [ [ 'text/html', '<span data-layers-field="' + a + '">137 kilopascals</span>' ] ] ) ).toBe( false );
	await expect( input ).toHaveText( '8 bar137 kilopascals' );
	await expect( spans ).toHaveCount( 1 );
	await press( 'Escape' );
	expect( ( await api( { action: 'query', titles: other, prop: 'revisions' } ) ).query.pages[ 0 ].revisions[ 0 ].revid ).toBe( control.newrevid );
	expect( errors ).toEqual( [] );
}

test( 'history identifies equally named sets on an image, PDF and template slides', async ( { page }, testInfo ) => {
	const { open, turn, place, publish, current, article, errors, api, owner, pageId, img, otherImg, pdf, allowanceWindow } = await setup( page, { slide: true, history: true } );
	const revisions = [];
	const added = 'Added layer set “A”';
	const edited = 'Edited layer set “A” on PDF pages 1–2';
	await open( 'A' );
	const first = await place( '12 bar' );
	await publish();
	revisions.push( [ current(), '(image “' + img + '”)' ] );
	await open( 'A', undefined, otherImg );
	await place( '8 bar' );
	await publish();
	revisions.push( [ current(), '(image “' + otherImg + '”)' ] );
	await allowanceWindow();
	await open( 'A', 1 );
	expect( await place( '12 bar' ) ).toBe( first );
	await turn( 2, [] );
	await place( '8 bar', true );
	const pdfSaved = await publish();
	const pdfPageOne = pdfSaved.filter( s => s.kind === 'pdf' && s.label === 'A' &&
		s.source.fileTitle === 'File:' + pdf && s.source.page === 1 );
	expect( pdfPageOne ).toHaveLength( 1 );
	const pdfRevision = current();
	const pdfParent = '(PDF “' + pdf + '”)';
	revisions.push( [ pdfRevision, pdfParent ] );
	await allowanceWindow();

	// Edit both saved pages in one Save. Undo targets the earlier PDF revision.
	await page.goto( article );
	await page.locator( '#manual canvas' ).first().hover();
	await page.locator( '#manual .layers-viewer-overlay-btn--edit' ).click();
	const ready = n => page.waitForFunction( number => {
		const editor = window.layersEditorInstance;
		return editor?.apiManager?.pageOwnedDrafts?.ready && editor.page === number &&
			!editor.pendingPdfPage && !editor.stateManager.get( 'isLoading' );
	}, n );
	const recovery = page.locator( 'dialog.layers-page-recovery' );
	await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready ||
		document.querySelector( 'dialog.layers-page-recovery[open]' ) );
	const exactPageOne = () => page.evaluate( () => {
		const editor = window.layersEditorInstance;
		const session = editor.apiManager.pageOwnedBridge.session;
		const draft = session.getDraft();
		return { owner: draft.owner, revision: draft.baseRevisionId, surface: draft.surfaceId,
			pageId: draft.pdf.pageId, initialPage: draft.pdf.initialPage, page: editor.page,
			baseSurfaces: draft.pdf.baseSnapshot.surfaces };
	} );
	const savedPageOne = { owner: owner.replaceAll( ' ', '_' ), revision: pdfRevision, surface: pdfPageOne[ 0 ].id, pageId,
		initialPage: 1, page: 1, baseSurfaces: pdfSaved };
	await expect.poll( exactPageOne ).toEqual( savedPageOne );
	if ( await recovery.isVisible() ) {
		await expect( recovery.getByRole( 'heading', { name: 'Restore editing history?', exact: true } ) ).toBeVisible();
		await expect( recovery.getByText( /Your changes to “A” are saved/ ) ).toBeVisible();
		await expect( recovery.locator( 'pre' ) ).toHaveText( '8 bar' );
		await recovery.getByRole( 'button', { name: 'Restore history', exact: true } ).click( { timeout: 10000 } );
		await expect( recovery ).toHaveCount( 0 );
	}
	await ready( 1 );
	await expect.poll( exactPageOne ).toEqual( savedPageOne );
	const stillSaved = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) ).query.pages[ 0 ];
	expect( stillSaved.pageid ).toBe( pageId );
	expect( stillSaved.revisions[ 0 ].revid ).toBe( pdfRevision );
	await place( '8 bar', false, 0.65 );
	await page.locator( '.page-next-button' ).click();
	await ready( 2 );
	expect( await place( '12 bar', false, 0.65 ) ).toBe( first );
	const saved = await publish();
	for ( const number of [ 1, 2 ] ) {
		const member = saved.find( s => s.kind === 'pdf' && s.source.page === number );
		expect( member.layers ).toHaveLength( 2 );
	}
	revisions.push( [ current(), pdfParent, edited, pdfRevision ] );
	await allowanceWindow();
	for ( const station of [ 'Inlet', 'Outlet' ] ) {
		await page.goto( article );
		const slide = page.locator( '#panel-' + station + ' .layers-creation-slide' );
		await slide.hover();
		await slide.locator( '.layers-viewer-overlay-btn--edit' ).click();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
		await place( station === 'Inlet' ? '12 bar' : '8 bar' );
		await publish();
		revisions.push( [ current(), '(slide “' + station + '”)' ] );
	}
	await page.goto( article + '&action=history' );
	for ( const [ id, parent, summary = added, previous ] of revisions ) {
		const row = page.locator( 'li[data-mw-revid="' + id + '"]' );
		const view = row.locator( '.layers-history-view-link' );
		const undo = row.locator( '.layers-history-undo-link' );
		await expect( view ).toHaveCount( 1 );
		await expect( undo ).toHaveCount( 1 );
		await expect( row ).toContainText( 'View Layers: A ' + parent );
		await expect( row ).toContainText( 'undo layer set: A ' + parent );
		const link = async anchor => new URL( await anchor.getAttribute( 'href' ), base ).searchParams;
		const selected = await link( view );
		expect( selected.get( 'revid' ) ).toBe( String( id ) );
		expect( selected.get( 'surface' ) ).toBeTruthy();
		expect( ( await row.innerText() ).split( summary ) ).toHaveLength( 2 );
		const target = await link( undo );
		expect( target.get( 'surface' ) ).toBe( selected.get( 'surface' ) );
		expect( target.get( 'revid' ) ).toBe( String( previous || id ) );
		expect( target.get( 'undoFirst' ) ).toBe( previous ? null : '1' );
	}
	const comments = ( await api( { action: 'query', titles: owner, prop: 'revisions',
		rvprop: 'ids|comment', rvlimit: revisions.length } ) ).query.pages[ 0 ].revisions;
	expect( comments.map( r => [ r.revid, r.comment ] ) ).toEqual(
		revisions.map( ( [ id, , summary = added ] ) => [ id, summary ] ).reverse()
	);
	const pageChange = page.locator( '#pagehistory li' ).last();
	await expect( pageChange.locator( '.layers-history-view-link, .layers-history-undo-link' ) ).toHaveCount( 0 );
	await page.locator( '#pagehistory' ).screenshot( { path: testInfo.outputPath( 'history.png' ) } );
	expect( errors ).toEqual( [] );
} );
