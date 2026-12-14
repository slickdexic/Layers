/* eslint-env node */
/* global BigInt */
/**
 * J82 Acceptance: Named embeds in Chromium
 * Advances: HIST-4, TYPES-4.
 *
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. A page shows its own slide and image layer sets through embeds that name them (<pageId>:<name>).
 * 2. The page HTML contains no layer data, only data-layers-binding identities.
 * 3. Each layer set’s overlay opens the editor, properties panel edits save as set,
 *    and each save creates exactly one new tagged revision.
 * 4. Refused embed forms (another page ID, unknown name, 0: page ID, file embed naming slide)
 *    draw nothing, show no shared layers, and the page still renders.
 * 5. Exact-base CAS cleanup restores baseline wikitext and initial snapshot.
 */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, readOwner, verifyHistoryFixture } = require( './helpers/history-fixture' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'named embeds show drawings, edit links save tagged revisions, and refused forms draw nothing', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, config, isolated, owner } = await historyFixture( context, 'named' );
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

	// Discover first JPEG or PNG fixture
	const files = ( await api( {
		action: 'query',
		list: 'allimages',
		aimime: 'image/jpeg|image/png',
		ailimit: 1,
		aiprop: 'timestamp|sha1|size'
	} ) ).query.allimages;
	test.skip( !isolated && !files.length, 'Requires at least one JPEG or PNG file on the wiki' );
	const file = files[ 0 ];
	if ( isolated ) {
		expect( file ).toMatchObject( { name: 'LegacyCanvas.png', width: 800, height: 600 } );
	}

	let lastOwnedRevision = null;
	const acknowledge = async ( revision ) => {
		const current = await readOwner( api, owner );
		expect( current.pageid ).toBe( pageId );
		expect( current.revisions[ 0 ] ).toMatchObject( {
			revid: revision, parentid: lastOwnedRevision || initialRevId, user: config.username
		} );
		lastOwnedRevision = revision;
	};

	// Desktop viewport for properties panel controls
	await page.setViewportSize( { width: 1920, height: 1080 } );

	const getField = ( labelPattern, sectionName = null ) => {
		const root = sectionName ?
			page.locator( '.property-section' ).filter( {
				has: page.locator( '.property-section-header', { hasText: sectionName } )
			} ) :
			page.locator( '.layer-properties-form' );
		return root.locator( '.property-field' ).filter( {
			has: page.locator( 'label', { hasText: labelPattern } )
		} ).first();
	};

	const setInput = async ( labelPattern, value, sectionName = null ) => {
		const field = getField( labelPattern, sectionName );
		await expect( field ).toBeVisible();
		const input = field.locator( 'input, textarea' ).first();
		await expect( input ).toBeVisible();
		await input.fill( String( value ) );
		await input.dispatchEvent( 'change' );
		await input.press( 'Tab' );
	};

	try {
		// =========================================================================
		// Step 1: Add slide "Named probe slide" (rectangle) and image "Named probe photo"
		//         on first JPEG/PNG file (text layer). Embeds:
		//         {{#Slide:<pageId>:named_probe_SLIDE}}
		//         [[File:<file>|200px|layerset=<pageId>:Named probe photo]]
		// =========================================================================

		const slideSurfaceId = 'slide_named_probe';
		const fileSurfaceId = 'photo_named_probe';
		const slideBinding = `v1:${ pageId }:${ slideSurfaceId }`;
		const fileBinding = `v1:${ pageId }:${ fileSurfaceId }`;

		const slideSurface = {
			id: slideSurfaceId,
			kind: 'slide',
			label: 'Named probe slide',
			canvas: {
				width: 800,
				height: 600,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'rect_named',
					type: 'rectangle',
					x: 40,
					y: 40,
					width: 200,
					height: 150,
					fill: '#ff0000',
					stroke: 'none'
				}
			],
			readingOrder: [ 'rect_named' ]
		};

		const fileSurface = {
			id: fileSurfaceId,
			kind: 'image',
			label: 'Named probe photo',
			canvas: {
				width: file.width,
				height: file.height,
				backgroundColor: '#ffffff',
				backgroundVisible: true,
				backgroundOpacity: 1
			},
			layers: [
				{
					id: 'text_named_photo',
					type: 'text',
					x: 30,
					y: 30,
					fontSize: 24,
					fontFamily: 'Arial',
					color: '#000000',
					text: 'Probe Photo Text',
					visible: true
				}
			],
			readingOrder: [ 'text_named_photo' ],
			source: {
				repository: 'local',
				fileTitle: 'File:' + file.name,
				timestamp: file.timestamp.replace( /\D/g, '' ),
				sha1: BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ),
				page: 1
			}
		};

		const snapshot1 = {
			schemaVersion: 1,
			surfaces: [
				...( initialSnapshot.surfaces || [] ),
				slideSurface,
				fileSurface
			]
		};

		// Case and underscore differences are deliberate per contract
		const mainText1 = `${ initialMainText }\n\n== Named Embeds ==\n{{#Slide:${ pageId }:named_probe_SLIDE}}\n\n[[File:${ file.name }|200px|layerset=${ pageId }:Named probe photo]]\n\n` +
			`<div id="plain-image">[[File:${ file.name }|120px|Plain image]]</div>`;

		const pub1 = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( initialRevId ),
			data: JSON.stringify( snapshot1 ),
			maintext: mainText1,
			summary: 'J82 step 1: seed named slide and file embeds',
			token: csrfToken
		}, true );
		expect( pub1.layerspublish?.result ).toBe( 'Success' );
		const rev1 = pub1.layerspublish.revid;
		expect( rev1 ).toBeGreaterThan( initialRevId );
		await acknowledge( rev1 );

		// =========================================================================
		// Step 2: View page: both layer sets appear (slide rectangle, photo text),
		//         and page HTML contains no layer data, only data-layers-binding identities.
		// =========================================================================
		const response = await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		const pageHtml = await response.text();

		// HTML contains no layer data, only identities
		expect( pageHtml ).not.toContain( 'Probe Photo Text' );
		expect( pageHtml ).not.toContain( 'rect_named' );
		expect( pageHtml ).not.toContain( 'data-layer-data' );
		expect( pageHtml ).toContain( `data-layers-binding="${ slideBinding }"` );
		expect( pageHtml ).toContain( `data-layers-binding="${ fileBinding }"` );

		// Both layer sets appear
		const slideHost = page.locator( `.layers-bound-slide[data-layers-binding="${ slideBinding }"]` );
		await expect( slideHost ).toBeVisible();
		const slideCanvas = slideHost.locator( 'canvas' );
		await expect( slideCanvas ).toBeVisible();

		// Sample pixel on slide canvas (at 50, 50 rectangle is red [255, 0, 0, 255])
		await expect.poll( () => slideCanvas.evaluate( ( c ) => {
			const ctx = c.getContext( '2d' );
			return Array.from( ctx.getImageData( 50, 50, 1, 1 ).data );
		} ) ).toEqual( [ 255, 0, 0, 255 ] );

		const fileHost = page.locator( `.layers-bound-file-view[data-layers-binding="${ fileBinding }"]` );
		await expect( fileHost ).toBeVisible();
		const fileCanvas = fileHost.locator( 'canvas' );
		await expect( fileCanvas ).toBeVisible();

		// =========================================================================
		// Step 3. Use the exact owner and revision overlays. Verify the unmarked
		// instance of this file stays plain while the named image has controls.
		const plain = page.locator( '#plain-image' );
		await expect( plain.locator( 'img' ) ).toBeVisible();
		await plain.hover();
		await expect( plain.locator( 'canvas, .layers-bound-controls, .layers-viewer-overlay-btn--edit' ) ).toHaveCount( 0 );

		const edit = async ( host, surface, field, value, section, property ) => {
			const binding = `v1:${ pageId }:${ surface.id }`;
			await expect( host ).toHaveAttribute( 'data-layers-binding', binding );
			await expect( host ).toHaveAttribute( 'data-layers-revision', String( lastOwnedRevision ) );
			const action = host.locator( '.layers-viewer-overlay-btn--edit' );
			await expect( action ).toBeAttached( { timeout: 30000 } );
			await host.hover();
			await expect( action ).toBeVisible();
			await action.click();
			await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
			expect( page.url().startsWith( base + '/' ) ).toBe( true );
			const init = await page.evaluate( () => window.wgLayersEditorInit || mw.config.get( 'wgLayersEditorInit' ) );
			expect( init.pageOwned ).toMatchObject( {
				owner, pageId, revisionId: lastOwnedRevision, surfaceId: surface.id, readOnly: false
			} );
			expect( init.isSlide ).toBe( surface.kind === 'slide' );

			const layerId = surface.layers[ 0 ].id;
			await page.locator( `.layer-item[data-layer-id="${ layerId }"]` ).click();
			await setInput( field, value, section );
			await expect.poll( () => page.evaluate( ( { id, key } ) =>
				window.layersEditorInstance.stateManager.get( 'layers' ).find( layer => layer.id === id )?.[ key ],
			{ id: layerId, key: property } ) ).toBe( value );

			const pending = page.waitForResponse( ( r ) => r.url().split( '?' )[ 0 ] === base + '/api.php' &&
				new URLSearchParams( r.request().postData() || '' ).get( 'action' ) === 'layerspublish' );
			await page.locator( '.save-button' ).click();
			const saved = await pending;
			const form = new URLSearchParams( saved.request().postData() );
			expect( form.get( 'baserevid' ) ).toBe( String( lastOwnedRevision ) );
			const publication = ( await saved.json() ).layerspublish;
			expect( publication?.result ).toBe( 'Success' );
			const revision = publication.revid;
			expect( revision ).toBeGreaterThan( lastOwnedRevision );
			await acknowledge( revision );
			await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );
			await expect.poll( async () => {
				const record = ( await api( {
					action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids|tags', rvlimit: 1
				} ) ).query.pages[ 0 ];
				const current = record.revisions[ 0 ];
				return record.pageid === pageId && current.revid === revision ? current.tags : [];
			} ).toContain( 'layers-page-drawing' );
			const read = await api( { action: 'layersread', owner, revid: String( revision ) } );
			const surfaces = read.layersread.snapshot.surfaces;
			const changed = surfaces.find( item => item.id === surface.id );
			expect( changed.layers[ 0 ].id ).toBe( layerId );
			expect( changed.layers[ 0 ][ property ] ).toBe( value );
			return read.layersread.snapshot;
		};

		const afterSlide = await edit( slideHost, slideSurface, 'Stroke Width', 6, 'Appearance', 'strokeWidth' );
		expect( afterSlide.surfaces.find( s => s.id === fileSurfaceId ) ).toEqual( fileSurface );

		await page.getByRole( 'button', { name: 'Close', exact: true } ).click();
		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner );
		const afterFile = await edit( fileHost, fileSurface, 'X Position', 45, 'Transform', 'x' );
		expect( afterFile.surfaces.find( s => s.id === slideSurfaceId ) )
			.toEqual( afterSlide.surfaces.find( s => s.id === slideSurfaceId ) );
		expect( afterFile.surfaces.find( s => s.id === fileSurfaceId ).source ).toEqual( fileSurface.source );

		// =========================================================================
		// Step 4: Publish main text (layer sets unchanged) with these embeds:
		//   - another page ID with the same names
		//   - an unknown name
		//   - 0: as the page ID
		//   - a file embed naming the slide
		// None draws anything, none shows shared layers, and page still renders.
		// =========================================================================
		const otherPageId = pageId + 9999;
		const refusedMainText = `${ initialMainText }\n\n== Refused Embeds ==\n` +
			`{{#Slide:${ otherPageId }:named_probe_SLIDE}}\n` +
			`[[File:${ file.name }|200px|layerset=${ otherPageId }:Named probe photo]]\n` +
			`{{#Slide:${ pageId }:unknown_probe_slide}}\n` +
			`[[File:${ file.name }|200px|layerset=${ pageId }:unknown_probe_photo]]\n` +
			`{{#Slide:0:named_probe_SLIDE}}\n` +
			`[[File:${ file.name }|200px|layerset=0:Named probe photo]]\n` +
			`[[File:${ file.name }|200px|layerset=${ pageId }:Named probe slide]]\n` +
			`{{#Slide:${ pageId }:Named probe photo}}`;

		const pubRefused = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( afterFile ),
			maintext: refusedMainText,
			summary: 'J82 step 4: publish refused embed forms',
			token: csrfToken
		}, true );
		expect( pubRefused.layerspublish?.result ).toBe( 'Success' );
		const rev4 = pubRefused.layerspublish.revid;
		expect( rev4 ).toBeGreaterThan( lastOwnedRevision );
		await acknowledge( rev4 );

		// Navigate to page in Chromium and verify
		const refusedResponse = await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		expect( refusedResponse.status() ).toBe( 200 );

		// None draws anything: no bound slide containers and no bound file views
		expect( await page.locator( '.layers-bound-slide' ).count() ).toBe( 0 );
		expect( await page.locator( '.layers-bound-file-view' ).count() ).toBe( 0 );
		expect( await page.locator( 'img.layers-bound-file' ).count() ).toBe( 0 );

		// None shows shared layers: no legacy slide container or legacy overlay
		expect( await page.locator( '.layers-slide-container' ).count() ).toBe( 0 );
		expect( await page.locator( '.layers-container' ).count() ).toBe( 0 );
		expect( await page.locator( '.layers-overlay' ).count() ).toBe( 0 );

		// The page still renders: content area is visible and images render normally
		const contentArea = page.locator( '#mw-content-text' );
		await expect( contentArea ).toBeVisible();
		expect( await contentArea.locator( 'img' ).count() ).toBeGreaterThan( 0 );

		// =========================================================================
		// Step 5. Restore both slots only from the exact revision this case owns.
	} finally {
		if ( lastOwnedRevision ) {
			const current = await readOwner( api, owner );
			expect( current.pageid ).toBe( pageId );
			expect( current.revisions[ 0 ].revid ).toBe( lastOwnedRevision );
			const restorePub = await api( {
				action: 'layerspublish', owner, pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initialMainText,
				summary: 'J82 cleanup: restore automated owner baseline state',
				token: csrfToken
			}, true );
			expect( restorePub.layerspublish?.result ).toBe( 'Success' );
			const clean = await readOwner( api, owner );
			expect( clean.pageid ).toBe( pageId );
			expect( clean.revisions[ 0 ].revid ).toBe( restorePub.layerspublish.revid );
			expect( clean.revisions[ 0 ].parentid ).toBe( lastOwnedRevision );
			expect( clean.revisions[ 0 ].slots ).toEqual( initialRev.slots );
		}
	}
} );
