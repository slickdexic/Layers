/* eslint-env node */
/* global BigInt */
/**
 * J98 Acceptance: Search, PDF pages and galleries after migration
 * Advances: TYPES-2, TYPES-4 and HIST-8.
 *
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. Search: A slide's text containing a nonce word is indexed,
 *    found via Special:Search (fulltext=1&ns0=1), and displays layer text
 *    as snippet with .searchmatch. When baseline is restored, search clears.
 * 2. PDF page: On the owner page, embed [[File:Layers migration fixture B.pdf|page=2|layerset=Page two notes]].
 *    Use the editor overlay, draw a shape and save. The page paints it
 *    over the rendition of page 2 (not page 1), and layersread gives the surface
 *    a source for page 2. An earlier revision from history does not show the layer.
 *    Whole-PDF navigation opens on page 2.
 * 3. Galleries: With that layer set and one for B010.jpg named "Gallery notes",
 *    <gallery> lines: File:B010.jpg|layerset=Gallery notes|Named,
 *    File:B010.jpg|Unnamed, and File:B020.jpg|Plain image.
 *    Each painted image's canvas is checked against layer pixels, and no caption
 *    shows layerset=. Adding [[Category:Layers browser gallery]] shows a category page
 *    where galleries show plain images with no canvas mounted.
 * 4. Exact-base CAS cleanup restores baseline wikitext and initial snapshot.
 */
const { test, expect } = require( '@playwright/test' );
const { createHash } = require( 'crypto' );
const { reportFixture, verifyReportFixture } = require( './helpers/report-fixture' );
const { openMediaCreation } = require( './helpers/creation-overlay' );
const { captureNativePdf } = require( './helpers/native-pdf-response' );

test.afterEach( verifyReportFixture );
test.describe.configure( { mode: 'serial' } );

test( 'search, PDF pages and galleries after migration (TYPES-2, TYPES-4, HIST-8)', async ( { page, context } ) => {
	test.setTimeout( 240000 );

	const { api, base, csrfToken, confirm, isolated,
		owner, pageId, initialRevId, initialMainText, initialSnapshot } = await reportFixture( context, 'search' );

	const uploads = ( await api( { action: 'query', prop: 'imageinfo',
		titles: 'File:Layers migration fixture B.pdf|File:B010.jpg|File:B020.jpg',
		iiprop: 'timestamp|sha1|size|mime' } ) ).query.pages;
	const fileInfo = name => uploads.find( item => item.title === 'File:' + name ).imageinfo[ 0 ];
	const pdf = fileInfo( 'Layers migration fixture B.pdf' );
	const image = fileInfo( 'B010.jpg' );
	const control = fileInfo( 'B020.jpg' );
	expect( pdf.mime ).toBe( 'application/pdf' );
	expect( pdf.pagecount ).toBeGreaterThanOrEqual( 2 );
	expect( image.mime ).toBe( 'image/jpeg' );
	expect( control.mime ).toBe( 'image/jpeg' );
	expect( image.sha1 ).not.toBe( control.sha1 );
	if ( isolated ) {
		for ( const upload of uploads ) {
			expect( upload.imagerepository ).toBe( 'local' );
			expect( upload.imageinfo[ 0 ] ).toMatchObject( { width: 800, height: 600 } );
		}
	}
	const expectPin = ( surface, file ) => {
		expect( surface.source.timestamp ).toBe( file.timestamp.replace( /\D/g, '' ) );
		expect( surface.source.sha1 ).toBe( BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ) );
		if ( isolated ) {
			expect( [ surface.canvas.width, surface.canvas.height ] ).toEqual( [ file.width, file.height ] );
		}
	};
	expect( initialMainText ).toBe( 'Dedicated automated Layers history acceptance page.' );
	expect( initialSnapshot.surfaces.map( ( s ) => [ s.id, s.kind, s.label ] ) )
		.toEqual( [ [ 'presentation', 'slide', 'Welcome Slide' ] ] );
	const baselineTitleLayer = initialSnapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' );
	expect( baselineTitleLayer ).toBeDefined();
	expect( baselineTitleLayer.x ).toBe( 99 );
	expect( baselineTitleLayer.y ).toBe( 60 );

	let lastOwnedRevision = initialRevId;
	let needsRestore = false;

	await page.setViewportSize( { width: 1920, height: 1080 } );

	const selectToolbarTool = async ( toolId, groupId = null ) => {
		if ( groupId ) {
			const dropdown = page.locator( `.tool-dropdown[data-group-id="${ groupId }"]` );
			const menu = dropdown.locator( '.tool-dropdown-menu' );
			if ( !( await menu.isVisible() ) ) {
				await dropdown.locator( '.tool-dropdown-trigger' ).click();
				await expect( menu ).toBeVisible();
			}
			await dropdown.locator( `.tool-dropdown-item[data-tool="${ toolId }"]` ).click();
			await expect( menu ).not.toBeVisible();
		} else {
			await page.locator( `.tool-button[data-tool="${ toolId }"]` ).click();
		}
	};

	const canvasToClient = async ( x, y ) => {
		const canvas = page.locator( '.layers-canvas' );
		const box = await canvas.boundingBox();
		return {
			x: box.x + x * ( box.width / 800 ),
			y: box.y + y * ( box.height / 600 ),
		};
	};

	const drawDrag = async ( startX, startY, endX, endY ) => {
		const start = await canvasToClient( startX, startY );
		await page.mouse.move( start.x, start.y );
		await page.mouse.down();
		const end = await canvasToClient( endX, endY );
		await page.mouse.move( end.x, end.y );
		await page.waitForTimeout( 50 );
		await page.mouse.up();
		await page.waitForTimeout( 100 );
	};

	const drawRectangle = async ( startX = 60, startY = 60, endX = 220, endY = 160 ) => {
		await selectToolbarTool( 'rectangle', 'shapes' );
		await drawDrag( startX, startY, endX, endY );
		await page.waitForFunction( () => ( window.layersEditorInstance?.stateManager?.get( 'layers' ) || [] ).length > 0 );
	};

	// Generate a letters-only random nonce word of at least 14 characters
	const randomWord = ( prefix ) => {
		const chars = 'abcdefghijklmnopqrstuvwxyz';
		let res = prefix;
		while ( res.length < prefix.length + 10 ) {
			res += chars.charAt( Math.floor( Math.random() * chars.length ) );
		}
		return res;
	};

	// The bound canvas holds the image as well, so "drawn pixels" must be the layer's own stroke:
	// share of samples along the rectangle's top edge (or a control line above it) in the stroke colour.
	const strokeShare = ( canvasLocator, surface, layer, above ) => canvasLocator.evaluate( ( c, args ) => {
		const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec( args.stroke );
		const want = hex ? [ 1, 2, 3 ].map( ( i ) => parseInt( hex[ i ], 16 ) ) : [ 0, 0, 0 ];
		const scale = c.width / args.canvasWidth;
		const y = Math.round( ( args.layer.y - ( args.above ? args.layer.height * 0.15 : 0 ) ) * scale );
		const band = Math.max( 2, Math.round( ( args.layer.strokeWidth || 2 ) * scale ) );
		const data = c.getContext( '2d' ).getImageData( 0, Math.max( 0, y - band ), c.width, 2 * band + 1 ).data;
		let samples = 0;
		let hits = 0;
		for ( let x = Math.round( ( args.layer.x + args.layer.width * 0.2 ) * scale );
			x < ( args.layer.x + args.layer.width * 0.8 ) * scale; x += 4 ) {
			samples++;
			for ( let row = 0; row < 2 * band + 1; row++ ) {
				const i = ( row * c.width + x ) * 4;
				if ( Math.abs( data[ i ] - want[ 0 ] ) + Math.abs( data[ i + 1 ] - want[ 1 ] ) + Math.abs( data[ i + 2 ] - want[ 2 ] ) < 90 ) {
					hits++;
					break;
				}
			}
		}
		return samples ? hits / samples : 0;
	}, {
		stroke: layer.stroke || layer.color || '#000000',
		canvasWidth: surface.canvas.width,
		layer: { x: layer.x, y: layer.y, width: layer.width, height: layer.height, strokeWidth: layer.strokeWidth },
		above
	} );
	const expectStroke = async ( canvasLocator, surface ) => {
		const layer = surface.layers.find( ( l ) => l.type === 'rectangle' );
		expect( layer, 'the surface holds the drawn rectangle' ).toBeDefined();
		await expect.poll( () => strokeShare( canvasLocator, surface, layer, false ), { timeout: 15000 } ).toBeGreaterThanOrEqual( 0.9 );
		expect( await strokeShare( canvasLocator, surface, layer, true ) ).toBeLessThan( 0.5 );
	};

	const searchWord = randomWord( 'layersacceptance' );
	expect( /^[a-z]+$/.test( searchWord ) ).toBe( true );
	expect( searchWord.length ).toBeGreaterThanOrEqual( 14 );

	// The site queue can contain unrelated work, e.g. recent changes.
	// Require the indexed page and highlight, then its actual disappearance.
	// Poll Special:Search in Chromium until result matches expectation or clears
	const searchUntil = async ( word, targetTitle, expectFound = true, maxWaitMs = 60000 ) => {
		const startTime = Date.now();
		const searchUrl = `${ base }/index.php?title=Special:Search&search=${ encodeURIComponent( word ) }&fulltext=1&ns0=1`;
		while ( Date.now() - startTime < maxWaitMs ) {
			await page.goto( searchUrl );
			await expect( page.locator( '.searchresults' ) ).toHaveCount( 1 );
			const results = page.locator( '.mw-search-result' );
			const count = await results.count();
			let foundTarget = null;
			for ( let i = 0; i < count; i++ ) {
				const item = results.nth( i );
				const heading = await item.locator( '.mw-search-result-heading a' ).textContent();
				const cleanHeading = heading ? heading.trim().replace( /_/g, ' ' ) : '';
				if ( cleanHeading === targetTitle.replace( /_/g, ' ' ) ) {
					foundTarget = item;
					break;
				}
			}
			if ( expectFound && foundTarget ) {
				const elapsedSeconds = Number( ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 ) );
				const snippet = ( await foundTarget.locator( '.searchresult' ).allTextContents() ).join( ' ' );
				const highlighted = ( await foundTarget.locator( '.searchresult .searchmatch' ).allTextContents() ).join( ' ' );
				return { found: true, elapsedSeconds, snippet, highlighted, count, item: foundTarget };
			}
			if ( !expectFound && !foundTarget ) {
				const elapsedSeconds = Number( ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 ) );
				return { found: false, elapsedSeconds, count };
			}
			await page.waitForTimeout( 1000 );
		}
		throw new Error( `Timed out waiting for search "${ word }" (expectFound=${ expectFound }, target="${ targetTitle }") after ${ maxWaitMs / 1000 }s` );
	};

	try {
		// =========================================================================
		// Part 1: Search acceptance
		//         1. Verify searchWord is not initially found.
		//         2. Publish revision where layer text holds searchWord.
		//         3. Poll Special:Search until page is found.
		//         4. Result shows layer text as snippet with .searchmatch around word.
		// =========================================================================
		needsRestore = true;

		// Confirm searchWord initially finds 0 results
		await page.goto( `${ base }/index.php?title=Special:Search&search=${ encodeURIComponent( searchWord ) }&fulltext=1&ns0=1` );
		await expect( page.locator( '.searchresults' ) ).toHaveCount( 1 );
		const initialSearchCount = await page.locator( '.mw-search-result' ).count();
		expect( initialSearchCount ).toBe( 0 );

		// Publish revision whose layer text holds searchWord
		const searchSnapshot = JSON.parse( JSON.stringify( initialSnapshot ) );
		const titleLayer = searchSnapshot.surfaces[ 0 ].layers.find( ( l ) => l.id === 'title' );
		expect( titleLayer ).toBeDefined();
		titleLayer.text = `Visual ideas — 世界 ${ searchWord }`;

		const pubSearch = await api( {
			action: 'layerspublish',
			owner, pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( searchSnapshot ),
			maintext: initialMainText,
			summary: `J98 step 1: add search probe word ${ searchWord } to layer text`,
			token: csrfToken,
		}, true );
		expect( pubSearch.layerspublish?.result ).toBe( 'Success' );
		lastOwnedRevision = await confirm( pubSearch.layerspublish.revid );
		expect( lastOwnedRevision ).toBeGreaterThan( initialRevId );

		// Poll Special:Search
		const searchResult = await searchUntil( searchWord, owner, true, 60000 );
		expect( searchResult.found ).toBe( true );
		expect( searchResult.snippet ).toContain( searchWord );
		expect( searchResult.highlighted ).toContain( searchWord );
		// eslint-disable-next-line no-console
		console.log( `[J98] Search indexed layer text with "${ searchWord }" in ${ searchResult.elapsedSeconds }s` );

		// =========================================================================
		// Part 2: PDF page layer acceptance
		//         1. On owner page embed [[File:Layers migration fixture B.pdf|page=2|layerset=Page two notes]]
		//         2. Follow "Create layer set: Page two notes", draw rectangle and save.
		//         3. Page paints it over rendition of page 2 (not page 1).
		//         4. layersread gives surface a source for page 2.
		//         5. Earlier revision of owner page from history does not show a layer.
		//         6. The editor keeps whole-PDF navigation and starts on page 2.
		// =========================================================================
		const pdfEmbedText = `${ initialMainText }\n\n` +
			`[[File:Layers migration fixture B.pdf|page=2|layerset=Page two notes]]`;

		const pubPdfEmbed = await api( {
			action: 'layerspublish',
			owner, pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( searchSnapshot ),
			maintext: pdfEmbedText,
			summary: 'J98 step 2: embed fixture B PDF page 2 for layer creation',
			token: csrfToken,
		}, true );
		expect( pubPdfEmbed.layerspublish?.result ).toBe( 'Success' );
		const revPdfEmbed = pubPdfEmbed.layerspublish.revid;
		lastOwnedRevision = await confirm( revPdfEmbed );

		// Open this revision’s page-2 overlay.
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		await page.waitForLoadState( 'networkidle' );

		// Capture the normal, authorized exact-source transport once. Do not spend another render
		// allowance for an independent comparison of these already-admitted synthetic bytes.
		const capture = await captureNativePdf( page, { base, pageId, revid: revPdfEmbed, size: pdf.size } );
		let pdfBytes, assetUrl;
		try {
			await openMediaCreation( page, {
				pageId, revid: revPdfEmbed, file: 'Layers migration fixture B.pdf',
				label: 'Page two notes', pdfPage: 2
			} );
			await page.waitForFunction( () => {
				const cm = window.layersEditorInstance?.canvasManager;
				return cm && cm.backgroundImage && cm.backgroundImage.complete && cm.backgroundImage.naturalWidth > 0;
			} );
			assetUrl = await page.evaluate( () => {
				const context = window.layersEditorInstance.config.pageOwned.pdfCreation.context;
				return window.Layers.Editor.PageOwnedPdfBackground.exactUrl( context );
			} );
			pdfBytes = await capture.read( assetUrl );
		} finally {
			await capture.stop();
		}
		expect( pdfBytes.length ).toBe( pdf.size );
		expect( createHash( 'sha1' ).update( pdfBytes ).digest( 'hex' ) ).toBe( pdf.sha1 );
		const background = await page.evaluate( async ( { bytes, assetUrl } ) => {
			const editor = window.layersEditorInstance;
			const context = editor.config.pageOwned.pdfCreation.context;
			const checkedUrl = window.Layers.Editor.PageOwnedPdfBackground.exactUrl( context );
			if ( !checkedUrl || checkedUrl !== assetUrl || context.page !== 2 ) {
				throw new Error( 'Unexpected admitted PDF editor source' );
			}
			const renderer = new window.Layers.Viewer.PdfRenderer();
			const library = await renderer.ensureLibrary();
			const task = library.getDocument( { data: new Uint8Array( bytes ), isEvalSupported: false,
				maxImageSize: 64 * 1024 * 1024, verbosity: 0 } );
			// A separate proof renderer consumes the captured, SHA1-verified document locally.
			renderer.getDocument = () => task.promise;
			try {
				const target = Math.max( context.rendition.width, context.rendition.height );
				const options = { exactVersion: true, expectedPageCount: context.pageCount,
					targetWidth: target, maxDimension: target, timeoutMs: 20000 };
				const selected = await renderer.renderPage( checkedUrl, 2, options );
				const alternate = await renderer.renderPage( checkedUrl, 1, options );
				const image = editor.canvasManager.backgroundImage;
				return { page: editor.page, pageId: context.pageId, revisionId: context.revisionId,
					owner: context.owner, source: context.surface.source, pageCount: context.pageCount,
					matchesPageTwo: image.src === selected.dataUrl && image.naturalWidth === selected.width &&
						image.naturalHeight === selected.height,
					differsFromPageOne: Boolean( alternate.dataUrl && selected.dataUrl && alternate.dataUrl !== selected.dataUrl ) };
			} finally {
				renderer.destroy();
				await task.destroy();
			}
		}, { bytes: Array.from( pdfBytes ), assetUrl } );
		expect( background ).toMatchObject( { page: 2, pageId, revisionId: revPdfEmbed,
			owner: owner.replace( / /g, '_' ), pageCount: pdf.pagecount, matchesPageTwo: true, differsFromPageOne: true } );
		expect( background.source.fileTitle.replace( /_/g, ' ' ) ).toBe( 'File:Layers migration fixture B.pdf' );
		expect( background.source.page ).toBe( 2 );
		expect( background.source.timestamp ).toBe( pdf.timestamp.replace( /\D/g, '' ) );
		expect( background.source.sha1 ).toBe( BigInt( '0x' + pdf.sha1 ).toString( 36 ).padStart( 31, '0' ) );

		// Draw one rectangle on the PDF page
		await drawRectangle( 60, 60, 220, 160 );

		// Save PDF page layer
		const saveBtn = page.locator( '.save-button' );
		await expect( saveBtn ).toBeVisible();
		const savePdfPromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await saveBtn.click();
		const savePdfResp = await savePdfPromise;
		expect( savePdfResp.ok() ).toBe( true );
		const savePdfJson = await savePdfResp.json();
		expect( savePdfJson.layerspublish?.result ).toBe( 'Success' );
		const revPdfSaved = savePdfJson.layerspublish.revid;
		expect( revPdfSaved ).toBeGreaterThan( revPdfEmbed );
		lastOwnedRevision = await confirm( revPdfSaved );
		await page.waitForFunction( () => !window.layersEditorInstance?.hasUnsavedChanges() );

		// Verify on page view: painted over rendition of page 2 (not page 1)
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		await page.waitForLoadState( 'networkidle' );

		const pdfLink = page.locator( 'a[href*="Layers_migration_fixture_B.pdf"]' );
		await expect( pdfLink ).toHaveCount( 1 );
		await expect( pdfLink ).toBeVisible();
		await pdfLink.scrollIntoViewIfNeeded();
		const pdfHref = await pdfLink.getAttribute( 'href' );
		expect( pdfHref ).toContain( 'page=2' );
		expect( pdfHref ).not.toContain( 'page=1' );

		// layersread gives the surface a source for page 2
		const readPdfData = await api( { action: 'layersread', owner, revid: String( revPdfSaved ) } );
		expect( readPdfData.layersread.revisionId ).toBe( revPdfSaved );
		const pdfSnapshot = readPdfData.layersread.snapshot;
		const matchingPdf = pdfSnapshot.surfaces.filter( ( s ) =>
			s.label === 'Page two notes' && s.source?.page === 2 );
		expect( matchingPdf ).toHaveLength( 1 );
		const [ pdfSurface ] = matchingPdf;
		expect( pdfSurface.kind ).toBe( 'pdf' );
		expect( pdfSurface.source.repository ).toBe( 'local' );
		expect( pdfSurface.source.fileTitle.replace( /_/g, ' ' ) ).toBe( 'File:Layers migration fixture B.pdf' );
		expect( pdfSurface.source.page ).toBe( 2 );
		expectPin( pdfSurface, pdf );
		// The reader may invert a native link and layer host to keep its actions independently focusable.
		const binding = 'v1:' + pageId + ':' + pdfSurface.id;
		const pdfHost = page.locator( `.layers-bound-file-view.layers-bound-controls[data-layers-binding="${ binding }"][data-layers-revision="${ revPdfSaved }"]` );
		await expect( pdfHost ).toHaveCount( 1 );
		await expect( pdfHost ).toBeVisible();
		const pdfCanvas = pdfHost.locator( 'canvas' );
		await expect( pdfCanvas ).toHaveCount( 1 );
		await expect( pdfCanvas ).toBeVisible();
		const nativeLink = pdfCanvas.locator( 'xpath=ancestor::a[1]' );
		await expect( nativeLink ).toHaveCount( 1 );
		expect( new URL( await nativeLink.getAttribute( 'href' ), page.url() ).href ).toBe( new URL( pdfHref, page.url() ).href );
		expect( await pdfCanvas.evaluate( canvas => {
			const wrapper = canvas.closest( '.layers-bound-file-view' ), link = canvas.closest( 'a' );
			return Boolean( wrapper && link && ( wrapper.contains( link ) || link.contains( wrapper ) ) );
		} ) ).toBe( true );
		await expectStroke( pdfCanvas, pdfSurface );

		const pdfRendition = readPdfData.layersread.sourceRenditions?.[ pdfSurface.id ];
		expect( Boolean( pdfRendition && typeof pdfRendition.url === 'string' ) ).toBe( true );
		expect( new URL( pdfRendition.url, base + '/' ).origin === new URL( base ).origin ).toBe( true );
		expect( pdfRendition.width ).toBeGreaterThan( 0 );
		expect( pdfRendition.height ).toBeGreaterThan( 0 );

		// Open an earlier revision from history: does not show the layer
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }&oldid=${ revPdfEmbed }` );
		await page.waitForLoadState( 'networkidle' );
		await expect( page.locator( 'a[href*="Layers_migration_fixture_B.pdf"]' ) ).toBeVisible();
		await expect( page.locator( '.layers-bound-file-view canvas' ) ).toHaveCount( 0 );

		// =========================================================================
		// Part 3: Galleries acceptance
		//         1. Add a layer set on B010.jpg named "Gallery notes".
		//         2. Add <gallery> lines:
		//            File:B010.jpg|layerset=Gallery notes|Named
		//            File:B010.jpg|Unnamed
		//            File:B020.jpg|Plain image
		//         3. Check each image's canvas against layer pixels (J65 comparison)
		//            and that no caption shows layerset=.
		//         4. Add [[Category:Layers browser gallery]] to page, open category page,
		//            and check that its gallery shows plain images with no canvas.
		// =========================================================================
		// First embed B010.jpg to create "Gallery notes"
		const embedWithB010Text = `${ pdfEmbedText }\n\n` +
			`[[File:B010.jpg|layerset=Gallery notes]]`;

		const pubB010Embed = await api( {
			action: 'layerspublish',
			owner, pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( pdfSnapshot ),
			maintext: embedWithB010Text,
			summary: 'J98 step 3: embed B010.jpg to create Gallery notes',
			token: csrfToken,
		}, true );
		expect( pubB010Embed.layerspublish?.result ).toBe( 'Success' );
		const revB010Embed = pubB010Embed.layerspublish.revid;
		lastOwnedRevision = await confirm( revB010Embed );

		// Navigate to page view and follow "Create layer set: Gallery notes"
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		await page.waitForLoadState( 'networkidle' );

		await openMediaCreation( page, {
			pageId, revid: revB010Embed, file: 'B010.jpg', label: 'Gallery notes'
		} );

		// Wait for image background to load
		await page.waitForFunction( () => {
			const cm = window.layersEditorInstance?.canvasManager;
			return cm && cm.backgroundImage && cm.backgroundImage.complete && cm.backgroundImage.naturalWidth > 0;
		} );

		// Draw one rectangle for Gallery notes
		await drawRectangle( 60, 60, 240, 180 );

		// Save Gallery notes layer set
		const saveImgPromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const saveImgResp = await saveImgPromise;
		expect( saveImgResp.ok() ).toBe( true );
		const saveImgJson = await saveImgResp.json();
		expect( saveImgJson.layerspublish?.result ).toBe( 'Success' );
		const revImgSaved = saveImgJson.layerspublish.revid;
		expect( revImgSaved ).toBeGreaterThan( revB010Embed );
		lastOwnedRevision = await confirm( revImgSaved );
		await page.waitForFunction( () => !window.layersEditorInstance?.hasUnsavedChanges() );

		// Read current snapshot containing Welcome Slide, Page two notes, and Gallery notes
		const readFullData = await api( { action: 'layersread', owner, revid: String( revImgSaved ) } );
		const fullSnapshot = readFullData.layersread.snapshot;
		expect( fullSnapshot.surfaces.length ).toBe( 3 );
		expect( fullSnapshot.surfaces.map( ( s ) => s.label ) )
			.toEqual( [ 'Welcome Slide', 'Page two notes', 'Gallery notes' ] );

		// A magenta stroke tells the layer from the photograph, which may hold any dark colour
		const imageSurface = fullSnapshot.surfaces[ 2 ];
		expect( imageSurface.source.fileTitle ).toBe( 'File:B010.jpg' );
		expectPin( imageSurface, image );
		const galleryRect = imageSurface.layers.find( ( l ) => l.type === 'rectangle' );
		expect( galleryRect ).toBeDefined();
		galleryRect.stroke = '#ff00ff';
		galleryRect.strokeWidth = 8;

		// Now publish wikitext with <gallery> lines and [[Category:Layers browser gallery]]
		const galleryWikitext = `${ initialMainText }\n\n` +
			`[[File:Layers migration fixture B.pdf|page=2|layerset=Page two notes]]\n\n` +
			`<gallery>\n` +
			`File:B010.jpg|layerset=Gallery notes|Named\n` +
			`File:B010.jpg|Unnamed\n` +
			`File:B020.jpg|Plain image\n` +
			`</gallery>\n\n` +
			`[[Category:Layers browser gallery]]`;

		const pubGallery = await api( {
			action: 'layerspublish',
			owner, pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( fullSnapshot ),
			maintext: galleryWikitext,
			summary: 'J98 step 3: add gallery and category for gallery acceptance',
			token: csrfToken,
		}, true );
		expect( pubGallery.layerspublish?.result ).toBe( 'Success' );
		const revGallery = pubGallery.layerspublish.revid;
		expect( revGallery ).toBeGreaterThan( revImgSaved );
		lastOwnedRevision = await confirm( revGallery );

		// Check gallery on owner page view
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
		await page.waitForLoadState( 'networkidle' );

		const gallery = page.locator( '.gallery' );
		await expect( gallery ).toBeVisible();
		const boxes = gallery.locator( 'li.gallerybox' );
		await expect( boxes ).toHaveCount( 3 );

		// Box 1: File:B010.jpg|layerset=Gallery notes|Named
		const box1 = boxes.nth( 0 );
		await box1.scrollIntoViewIfNeeded();
		const host1 = box1.locator( '.layers-bound-file-view' );
		await expect( host1 ).toBeVisible();
		const canvas1 = host1.locator( 'canvas' );
		await expect( canvas1 ).toBeVisible();
		const caption1 = ( await box1.locator( '.gallerytext' ).textContent() ).trim();
		expect( caption1 ).toBe( 'Named' );
		expect( caption1 ).not.toContain( 'layerset=' );

		// Box 2: File:B010.jpg|Unnamed (paints the same layer set because B010.jpg has one set on page)
		const box2 = boxes.nth( 1 );
		await box2.scrollIntoViewIfNeeded();
		const host2 = box2.locator( '.layers-bound-file-view' );
		await expect( host2 ).toBeVisible();
		const canvas2 = host2.locator( 'canvas' );
		await expect( canvas2 ).toBeVisible();
		const caption2 = ( await box2.locator( '.gallerytext' ).textContent() ).trim();
		expect( caption2 ).toBe( 'Unnamed' );
		expect( caption2 ).not.toContain( 'layerset=' );

		// Box 3: File:B020.jpg|Plain image (plain image, no canvas)
		const box3 = boxes.nth( 2 );
		await expect( box3.locator( '.layers-bound-file-view' ) ).toHaveCount( 0 );
		await expect( box3.locator( 'canvas' ) ).toHaveCount( 0 );
		await expect( box3.locator( 'img' ) ).toBeVisible();
		const caption3 = ( await box3.locator( '.gallerytext' ).textContent() ).trim();
		expect( caption3 ).toBe( 'Plain image' );
		expect( caption3 ).not.toContain( 'layerset=' );

		// Both B010.jpg images carry the layer's own stroke, and B020.jpg has no canvas
		for ( const host of [ host1, host2 ] ) {
			await expect( host ).toHaveAttribute( 'data-layers-binding', 'v1:' + pageId + ':' + imageSurface.id );
			await expect( host ).toHaveAttribute( 'data-layers-revision', String( revGallery ) );
		}
		await expectStroke( canvas1, fullSnapshot.surfaces[ 2 ] );
		await expectStroke( canvas2, fullSnapshot.surfaces[ 2 ] );

		// Compare canvas 1 and canvas 2 pixels: both paint the exact same layer set on B010.jpg
		// Compare inside Chromium to avoid serializing millions of channel values.
		const rendered = gallery.locator( '.layers-bound-file-view canvas' );
		await expect( rendered ).toHaveCount( 2 );
		const diffRatio = await rendered.evaluateAll( ( [ first, second ] ) => {
			if ( first.width !== second.width || first.height !== second.height ) {
				throw new Error( 'Gallery canvases have different dimensions' );
			}
			const pixels = c => c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data;
			const a = pixels( first );
			const b = pixels( second );
			let changed = 0;
			for ( let i = 0; i < a.length; i += 4 ) {
				if ( Math.abs( a[ i ] - b[ i ] ) > 10 || Math.abs( a[ i + 1 ] - b[ i + 1 ] ) > 10 ||
					Math.abs( a[ i + 2 ] - b[ i + 2 ] ) > 10 || Math.abs( a[ i + 3 ] - b[ i + 3 ] ) > 10 ) {
					changed++;
				}
			}
			return changed / ( a.length / 4 );
		} );
		expect( diffRatio ).toBeLessThanOrEqual( 0.05 );

		// Category page verification: open Category:Layers browser gallery
		await page.goto( `${ base }/index.php?title=Category:Layers_browser_gallery` );
		await page.waitForLoadState( 'networkidle' );

		// Category page gallery/thumbnails must show plain images with no canvas mounted
		await expect( page.locator( 'canvas' ) ).toHaveCount( 0 );
		await expect( page.locator( '.layers-bound-file-view' ) ).toHaveCount( 0 );
		await expect( page.locator( '#mw-pages' ) ).toContainText( owner.replace( /_/g, ' ' ) );

		// A gallery rendered outside any page parse shows no annotations either
		await page.goto( `${ base }/index.php?title=Special:NewFiles&limit=100` );
		await page.waitForLoadState( 'networkidle' );
		await expect( page.locator( '.gallerybox a[href*="B010.jpg"] img' ).first() ).toBeVisible();
		await expect( page.locator( 'canvas' ) ).toHaveCount( 0 );
		await expect( page.locator( '.layers-thumbnail, [data-layer-data], [data-layers-binding]' ) ).toHaveCount( 0 );

		// =========================================================================
		// Part 4: Restore baseline and verify search clears
		// =========================================================================
		const restorePub = await api( {
			action: 'layerspublish',
			owner, pageid: String( pageId ),
			baserevid: String( lastOwnedRevision ),
			data: JSON.stringify( initialSnapshot ),
			maintext: initialMainText,
			summary: 'J98 step 4: restore baseline after search, PDF and gallery acceptance',
			token: csrfToken,
		}, true );
		expect( restorePub.layerspublish?.result ).toBe( 'Success' );
		lastOwnedRevision = await confirm( restorePub.layerspublish.revid );
		needsRestore = false;

		// Verify search index clears the probe word after baseline restoration
		const clearedSearchResult = await searchUntil( searchWord, owner, false, 60000 );
		expect( clearedSearchResult.found ).toBe( false );
		// eslint-disable-next-line no-console
		console.log( `[J98] Search cleared probe word "${ searchWord }" from index in ${ clearedSearchResult.elapsedSeconds }s` );
	} finally {
		if ( needsRestore && lastOwnedRevision !== initialRevId ) {
			const cleanup = await api( {
				action: 'layerspublish',
				owner, pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ),
				maintext: initialMainText,
				summary: 'J98 cleanup: restore baseline in finally',
				token: csrfToken
			}, true );
			expect( cleanup.layerspublish?.result ).toBe( 'Success' );
			await confirm( cleanup.layerspublish.revid );
		}
	}
} );
