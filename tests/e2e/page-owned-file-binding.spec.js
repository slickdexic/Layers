/* eslint-env node */
/* global BigInt */
/**
 * HIST-4, TYPES-4. Bind a wiki image to a dedicated test page, check its overlay,
 * and restore the original slots with an exact-base publication.
 */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, readOwner, verifyHistoryFixture } = require( './helpers/history-fixture' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'a bound file embed shows the page-owned drawing over its exact file version', async ( { page, context } ) => {
	const { api, base, config, isolated, owner } = await historyFixture( context, 'file' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	const latest = async () => {
		const record = await readOwner( api, owner );
		const current = record.revisions[ 0 ];
		return { pageId: record.pageid, revision: current.revid, parent: current.parentid,
			user: current.user, text: current.slots.main.content, slots: current.slots };
	};

	// Any existing bitmap on the wiki; the test only reads it.
	const files = ( await api( { action: 'query', list: 'allimages', aimime: 'image/jpeg|image/png', ailimit: 1,
		aiprop: 'timestamp|sha1|size' } ) ).query.allimages;
	test.skip( !isolated && !files.length, 'Requires at least one JPEG or PNG file on the wiki' );
	const file = files[ 0 ];
	if ( isolated ) {
		expect( file ).toMatchObject( { name: 'LegacyCanvas.png', width: 800, height: 600 } );
	}
	expect( file.width ).toBeLessThanOrEqual( 4096 );
	expect( file.height ).toBeLessThanOrEqual( 4096 );

	const initial = await latest();
	const initialSnapshot = ( await api( { action: 'layersread', owner, revid: String( initial.revision ) } ) )
		.layersread.snapshot;
	const surfaceId = 'bound_file_acceptance';
	const binding = `v1:${ initial.pageId }:${ surfaceId }`;
	const snapshot = JSON.parse( JSON.stringify( initialSnapshot ) );
	snapshot.surfaces.push( {
		id: surfaceId, kind: 'image', label: 'Bound file acceptance',
		canvas: { width: file.width, height: file.height, backgroundColor: '#ffffff', backgroundVisible: true,
			backgroundOpacity: 1 },
		layers: [ { id: 'mark', type: 'rectangle', x: 20, y: 20, width: Math.round( file.width / 2 ),
			height: Math.round( file.height / 2 ), fill: '#ff0000', stroke: 'none' } ],
		readingOrder: [ 'mark' ],
		source: { repository: 'local', fileTitle: 'File:' + file.name,
			timestamp: file.timestamp.replace( /\D/g, '' ),
			sha1: BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ), page: 1 }
	} );

	let lastOwnedRevision = null;
	const acknowledge = async ( revision ) => {
		const current = await latest();
		expect( current.pageId ).toBe( initial.pageId );
		expect( current.revision ).toBe( revision );
		expect( current.parent ).toBe( lastOwnedRevision || initial.revision );
		expect( current.user ).toBe( config.username );
		lastOwnedRevision = revision;
	};
	let publicationPending = false;
	try {
		publicationPending = true;
		const published = await api( { action: 'layerspublish', owner, pageid: String( initial.pageId ),
			baserevid: String( initial.revision ),
			data: JSON.stringify( snapshot ),
			maintext: `${ initial.text }\n\n[[File:${ file.name }|300px|layersbinding=${ binding }|Bound photo]]`,
			summary: 'Bound file acceptance: bind an image', token: csrfToken }, true );
		expect( published.layerspublish && published.layerspublish.result ).toBe( 'Success' );
		await acknowledge( published.layerspublish.revid );
		publicationPending = false;

		const read = page.waitForResponse( ( r ) => {
			const request = new URL( r.url() );
			const params = request.searchParams;
			return request.origin + request.pathname === base + '/api.php' &&
				params.get( 'action' ) === 'layersread' && params.get( 'binding' ) === binding &&
				params.get( 'owner' ) === owner && params.get( 'revid' ) === String( lastOwnedRevision );
		} );
		const response = await page.goto( `${ base }/index.php?title=${ owner }` );
		// The option never leaks into caption, alt or title text (the edit link's query may carry it).
		expect( await response.text() ).not.toMatch( /(?:alt|title)="[^"]*layersbinding/ );
		expect( await page.locator( '#mw-content-text' ).innerText() ).not.toContain( 'layersbinding' );
		const bundle = ( await ( await read ).json() ).layersread.bindings[ binding ];
		expect( bundle ).toMatchObject( {
			pageId: initial.pageId, revisionId: lastOwnedRevision, surface: { id: surfaceId }
		} );
		expect( bundle.source.url ).toContain( encodeURIComponent( file.name ).replace( /%20/g, '_' ).split( '.' )[ 0 ] );

		// The canvas keeps core's exact file link and its original display width.
		const host = page.locator( `.layers-bound-file-view.layers-bound-controls[data-layers-binding="${ binding }"][data-layers-revision="${ lastOwnedRevision }"]` );
		await expect( host ).toHaveCount( 1 );
		await expect( page.locator( 'img.layers-bound-file' ) ).toHaveCount( 0 );
		expect( await host.evaluate( ( el ) => el.style.width ) ).toBe( '300px' );
		const canvas = host.locator( 'canvas' );
		await expect( canvas ).toHaveCount( 1 );
		const nativeLink = canvas.locator( 'xpath=ancestor::a[1]' );
		await expect( nativeLink ).toHaveCount( 1 );
		const expectedLink = await page.evaluate( title => new URL( mw.util.getUrl( title ), location.href ).href,
			'File:' + file.name );
		expect( new URL( await nativeLink.getAttribute( 'href' ), page.url() ).href ).toBe( expectedLink );
		expect( await canvas.evaluate( node => {
			const link = node.closest( 'a' );
			const wrapper = node.closest( '.layers-bound-file-view' );
			return ( wrapper.contains( link ) || link.contains( wrapper ) ) && wrapper.closest( 'figure' ) === link.closest( 'figure' );
		} ) ).toBe( true );
		await expect( canvas ).toHaveAttribute( 'width', String( file.width ) );
		await expect( canvas ).toHaveAttribute( 'role', 'img' );
		await expect.poll( () => canvas.evaluate( ( element ) =>
			Array.from( element.getContext( '2d' ).getImageData( 30, 30, 1, 1 ).data ) ) ).toEqual( [ 255, 0, 0, 255 ] );
		// Outside the layer the pixels come from the file version itself.
		const photo = await canvas.evaluate( ( element ) => Array.from( element.getContext( '2d' )
			.getImageData( element.width - 5, element.height - 5, 1, 1 ).data ) );
		expect( photo[ 3 ] ).toBe( 255 );
		expect( photo.slice( 0, 3 ) ).not.toEqual( [ 255, 0, 0 ] );
		// Without thumb, core uses the caption as the image's alt text; the canvas keeps it as its name.
		await expect( canvas ).toHaveAttribute( 'aria-label', 'Bound photo' );

		// The overlay must open this exact owner revision and pinned upload.
		const editLink = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( editLink ).toBeAttached( { timeout: 30000 } );
		await host.hover();
		await expect( editLink ).toBeVisible();
		await editLink.click();
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		const init = await page.evaluate( () => window.wgLayersEditorInit || mw.config.get( 'wgLayersEditorInit' ) );
		expect( init.pageOwned ).toMatchObject( {
			owner, pageId: initial.pageId, revisionId: lastOwnedRevision, surfaceId, readOnly: false
		} );
		expect( [ init.isSlide, init.baseWidth, init.baseHeight, init.imageUrl, init.pageOwned.surfaceId ] )
			.toEqual( [ false, file.width, file.height, bundle.source.url, surfaceId ] );
		await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 &&
			window.layersEditorInstance.canvasManager?.backgroundImage?.complete );
		const editor = await page.evaluate( () => {
			const instance = window.layersEditorInstance;
			return { isSlide: instance.stateManager.get( 'isSlide' ), width: instance.canvasManager.canvas.width,
				height: instance.canvasManager.canvas.height, background: instance.canvasManager.backgroundImage.src };
		} );
		expect( editor ).toEqual( { isSlide: false, width: file.width, height: file.height,
			background: bundle.source.url } );
		await page.locator( '.layer-item[data-layer-id="mark"] .layer-grab-area' ).click();
		await page.keyboard.press( 'ArrowRight' );
		const edited = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
		expect( edited[ 0 ].x ).toBe( 21 );
		const saving = page.waitForResponse( ( r ) => r.url().split( '?' )[ 0 ] === base + '/api.php' &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		publicationPending = true;
		await page.locator( '.save-button' ).click();
		const responseSave = await saving;
		const form = new URLSearchParams( responseSave.request().postData() );
		expect( form.get( 'baserevid' ) ).toBe( String( lastOwnedRevision ) );
		const saved = await responseSave.json();
		expect( saved.layerspublish && saved.layerspublish.result ).toBe( 'Success' );
		await acknowledge( saved.layerspublish.revid );
		publicationPending = false;
		const after = ( await api( { action: 'layersread', owner, revid: String( lastOwnedRevision ) } ) )
			.layersread.snapshot.surfaces.find( ( item ) => item.id === surfaceId );
		const before = snapshot.surfaces.find( ( item ) => item.id === surfaceId );
		expect( after.layers[ 0 ].x ).toBe( 21 );
		expect( [ after.canvas, after.source ] ).toEqual( [ before.canvas, before.source ] );
		expect( ( await latest() ).text ).toContain( `layersbinding=${ binding }` );
	} finally {
		const restore = async () => {
			if ( lastOwnedRevision === null ) {
				return;
			}
			if ( publicationPending ) {
				throw new Error( 'Bound file cleanup requires review: publication outcome is uncertain; no restore attempted' );
			}
			const current = await latest();
			if ( current.pageId !== initial.pageId || current.revision !== lastOwnedRevision ) {
				throw new Error( 'Bound file cleanup requires review: another edit intervened; no restore attempted' );
			}
			const restored = await api( { action: 'layerspublish', owner, pageid: String( initial.pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initial.text,
				summary: 'Bound file acceptance cleanup: restore automated owner state', token: csrfToken }, true );
			if ( !restored.layerspublish || restored.layerspublish.result !== 'Success' ) {
				throw new Error( 'Bound file cleanup failed; no retry or forced overwrite attempted' );
			}
			const verified = await latest();
			expect( verified.pageId ).toBe( initial.pageId );
			expect( verified.revision ).toBe( restored.layerspublish.revid );
			expect( verified.parent ).toBe( lastOwnedRevision );
			expect( verified.slots ).toEqual( initial.slots );
		};
		await restore();
	}
} );
