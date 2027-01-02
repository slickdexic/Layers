/* eslint-env node */
/* global BigInt */
/**
 * HIST-4/6/8, TYPES-2/3/4, DATA-1. Exercise all three adoptions on one
 * owner. A second page keeps using exactly the same shared originals.
 */
const { test, expect } = require( '@playwright/test' );
const { randomBytes } = require( 'crypto' );
const { editorJourney, verifyHistoryFixture } = require( './helpers/editor-journey' );
const { readOwner } = require( './helpers/history-fixture' );
const { diagnoseFreshness } = require( './helpers/reader-freshness-diagnostics' );
const { observeHistoryNavigation, assertConfirmedReturn, preparedSaveCloseTarget, assertConfirmedSaveClose } = require( './helpers/history-navigation-witness' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

async function publishEmbed( fixture, text ) {
	const { api, owner, pageId, csrfToken } = fixture;
	const head = await fixture.beginWrite();
	const snapshot = JSON.parse( head.slots.layers.content );
	// A multi-byte character distinguishes the required UTF-8 offset from a JS index.
	const prefix = head.slots.main.content + '\n\nLayer set — ';
	const result = await api( {
		action: 'layerspublish', owner, pageid: pageId, baserevid: head.revid,
		maintext: prefix + text, data: JSON.stringify( snapshot ),
		summary: 'Embed shared layer sets for adoption', token: csrfToken
	}, true );
	expect( result.layerspublish?.result ).toBe( 'Success' );
	await fixture.accept( result.layerspublish.revid );
	return { prefix, snapshot, revid: result.layerspublish.revid };
}

async function adopt( page, fixture, item ) {
	const { base, api, owner, pageId } = fixture;
	const { embed, file, shared, name, kind } = item;
	const { prefix, snapshot, revid } = await publishEmbed( fixture, embed );
	await page.goto( base + '/index.php?title=' + owner );
	await expect( page.locator( '.layers-page-adopt-link' ) ).toHaveCount( 0 );
	// The article links box was retired. Exercise the registered compatibility form directly.
	const selection = new URLSearchParams( {
		pageid: pageId, revid, legacyrev: shared.id,
		start: Buffer.byteLength( prefix ), expected: embed
	} );
	if ( file ) {
		selection.set( 'filets', file.timestamp.replace( /\D/g, '' ) );
	}
	await page.goto( base + '/index.php?title=Special:AdoptLayersDrawing&' + selection );
	for ( const [ key, value ] of selection ) {
		await expect( page.locator( `form input[type="hidden"][name="${ key }"]` ) ).toHaveValue( value );
	}
	const content = page.locator( '#mw-content-text' );
	await expect( content ).toContainText( name );
	if ( file ) {
		await expect( content ).toContainText( file.name );
	}
	await fixture.beginWrite();
	const summary = 'Adopt shared layer set ' + name;
	await page.locator( 'input[name="wpsummary"]' ).fill( summary );
	const history = { base, owner, pageId, key: 'journey' };
	const watcher = await observeHistoryNavigation( page, history );
	try {
		const [ navigation ] = await Promise.all( [ page.waitForNavigation(),
			page.getByRole( 'button', { name: 'Make it owned by the page', exact: true } ).click() ] );
		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		const adopted = await page.evaluate( () => mw.config.get( 'wgRevisionId' ) );
		const record = ( await api( { action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|comment|content', rvslots: '*' } ) ).query.pages[ 0 ].revisions[ 0 ];
		expect( record ).toMatchObject( { parentid: revid, comment: summary } );
		const { surfaces } = JSON.parse( record.slots.layers.content );
		expect( surfaces ).toHaveLength( snapshot.surfaces.length + 1 );
		expect( surfaces ).toEqual( expect.arrayContaining( snapshot.surfaces ) );
		const surface = surfaces.find( s => s.label === name );
		expect( surface.kind ).toBe( kind );
		expect( record.slots.main.content ).toBe( prefix + embed.replace( name, pageId + ':' + name ) );
		expect( surface.layers.map( l => l.id ) ).toEqual( [ item.layer.id ] );
		if ( file ) {
			expect( surface.source ).toMatchObject( {
				fileTitle: 'File:' + file.name, page: item.target.page,
				timestamp: selection.get( 'filets' ), sha1: BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' )
			} );
		}
		expect( [ surface.canvas.width, surface.canvas.height ] ).toEqual( item.size );
		// A confirmed exact native publication is safe to acknowledge for cleanup.
		// The first browser navigation must independently show that same revision.
		await fixture.accept( record.revid );
		try {
			await assertConfirmedReturn( page, { base, owner, pageId, revisionId: record.revid, navigation } );
			expect( record.revid ).toBe( adopted );
		} catch ( error ) {
			const proof = await watcher.finish();
			await diagnoseFreshness( page, proof.navigation || navigation, { revisionId: record.revid,
				history, network: proof.network } );
			throw error;
		}
		return { surface, adopted, surfaces, returnUrl: page.url() };
	} finally {
		await watcher.finish();
	}
}

async function edit( page, fixture, item, { surface, adopted, surfaces, returnUrl } ) {
	const { owner, api, base, pageId } = fixture;
	// Continue from the actual confirmed native return document while the independent
	// isolation page checks the shared originals. A canonical GET is a different journey.
	expect( page.url() ).toBe( returnUrl );
	await fixture.verifyCurrent();
	const document = await page.evaluate( () => [ mw.config.get( 'wgPageName' ), mw.config.get( 'wgArticleId' ),
		mw.config.get( 'wgRevisionId' ), mw.config.get( 'wgCurRevisionId' ) ] );
	expect( document ).toEqual( [ owner, pageId, adopted, adopted ] );
	await fixture.open( page, surface.id );
	if ( item.file ) {
		await page.waitForFunction( () => window.layersEditorInstance.canvasManager?.backgroundImage?.complete );
	}
	const x = () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].x );
	expect( await x() ).toBe( item.layer.x );
	await page.locator( `.layer-item[data-layer-id="${ item.layer.id }"]` ).click();
	await page.keyboard.press( 'ArrowRight' );
	await expect.poll( x ).toBe( item.layer.x + 1 );
	await fixture.beginWrite();
	const pending = page.waitForResponse( r => r.url().split( '?' )[ 0 ] === base + '/api.php' &&
		new URLSearchParams( r.request().postData() || '' ).get( 'action' ) === 'layerspublish' );
	await page.locator( '.save-button' ).click();
	const response = await pending;
	expect( new URLSearchParams( response.request().postData() ).get( 'baserevid' ) ).toBe( String( adopted ) );
	const { layerspublish } = await response.json();
	expect( layerspublish?.result ).toBe( 'Success' );
	const saved = layerspublish.revid;
	await fixture.accept( saved );
	const history = { base, owner, pageId, key: 'journey' };
	const watcher = await observeHistoryNavigation( page, history );
	try {
		const prepared = await preparedSaveCloseTarget( page );
		const [ navigation ] = await Promise.all( [ page.waitForNavigation(), fixture.close( page ) ] );
		// Use the first completed Close return itself for the current paint proof.
		const returned = await page.evaluate( () => [ mw.config.get( 'wgArticleId' ),
			mw.config.get( 'wgRevisionId' ), mw.config.get( 'wgCurRevisionId' ) ] );
		expect( returned ).toEqual( [ pageId, saved, saved ] );
		const closeProof = await assertConfirmedSaveClose( page, { base, owner, pageId, revisionId: saved, prepared, navigation } );
		await test.info().attach( 'confirmed-save-close', { contentType: 'application/json', body: JSON.stringify( closeProof ) } );
	} catch ( error ) {
		const proof = await watcher.finish();
		await diagnoseFreshness( page, proof.navigation, { revisionId: saved, history, network: proof.network } );
		throw error;
	} finally {
		await watcher.finish();
	}
	await expect.poll( async () => {
		const rows = ( await api( { action: 'query', titles: owner, prop: 'revisions',
			rvprop: 'ids|tags', rvlimit: 2 } ) ).query.pages[ 0 ].revisions;
		return rows.map( r => [ r.revid, r.tags.includes( 'layers-page-drawing' ) ] );
	} ).toEqual( [ [ saved, true ], [ adopted, true ] ] );
	const head = ( await readOwner( api, owner ) ).revisions[ 0 ];
	const current = JSON.parse( head.slots.layers.content ).surfaces;
	expect( current ).toHaveLength( surfaces.length );
	expect( current.filter( s => s.id !== surface.id ) ).toEqual( surfaces.filter( s => s.id !== surface.id ) );
	const edited = current.find( s => s.id === surface.id );
	expect( edited.layers[ 0 ] ).toMatchObject( { id: item.layer.id, x: item.layer.x + 1 } );
	expect( edited.source ).toEqual( surface.source );
	return saved;
}

async function checkHistory( page, fixture, item, { surface, adopted }, saved ) {
	const { owner, pageId, base, api } = fixture;
	const binding = `v1:${ pageId }:${ surface.id }`;
	const host = item.file ? '.layers-bound-file-view.layers-bound-controls' : '.layers-bound-slide';
	let rendition;
	for ( const revid of [ saved, adopted ] ) {
		const old = revid === adopted;
		if ( item.file ) {
			const result = await api( { action: 'layersread', owner, revid, binding } );
			const bundle = result.layersread.bindings[ binding ];
			expect( bundle.surface.source ).toEqual( surface.source );
			expect( bundle.source.url ).toContain( item.file.name.split( '.' )[ 0 ] );
			if ( item.kind === 'pdf' ) {
				expect( bundle.source.url ).toContain( 'page2-' );
			}
			if ( rendition === undefined ) {
				rendition = bundle.source.url;
			} else {
				expect( bundle.source.url ).toBe( rendition );
			}
		}
		if ( old ) {
			await page.goto( base + '/index.php?title=' + owner + '&oldid=' + adopted );
		}
		expect( await page.evaluate( () => mw.config.get( 'wgRevisionId' ) ) ).toBe( revid );
		const identity = `[data-layers-binding="${ binding }"][data-layers-revision="${ revid }"]`;
		if ( item.file ) {
			// A retained native marker may await viewport admission before its layer host is mounted.
			const occurrence = page.locator( `img.layers-bound-file${ identity }, ${ host }${ identity }` );
			await expect( occurrence ).toHaveCount( 1 );
			await occurrence.evaluate( node => node.scrollIntoView( { block: 'center', inline: 'nearest' } ) );
		}
		const canvas = page.locator( host + identity + ' canvas' );
		await expect( canvas ).toHaveCount( 1 );
		await expect( canvas ).toBeVisible();
		await canvas.scrollIntoViewIfNeeded();
		if ( item.file ) {
			// Native controls can invert the host/link nesting. The canvas still belongs to that exact link.
			const link = canvas.locator( 'xpath=ancestor::a[1]' );
			await expect( link ).toHaveCount( 1 );
			const expectedLinks = await page.evaluate( ( { name, pageNumber } ) => {
				const title = 'File:' + name, native = new URL( mw.util.getUrl( title ), location.href ).href;
				return pageNumber > 1 ? [ native + '?page=' + pageNumber,
					new URL( mw.util.getUrl( title, { page: pageNumber } ), location.href ).href ] : [ native ];
			}, { name: item.file.name, pageNumber: item.target.page || 1 } );
			expect( expectedLinks ).toContain( new URL( await link.getAttribute( 'href' ), page.url() ).href );
			expect( await canvas.evaluate( node => {
				const wrapper = node.closest( '.layers-bound-file-view' ), native = node.closest( 'a' );
				return Boolean( wrapper && native && ( wrapper.contains( native ) || native.contains( wrapper ) ) );
			} ) ).toBe( true );
		}
		expect( await canvas.evaluate( c => [ c.width, c.height ] ) ).toEqual( item.size );
		const pixel = offset => canvas.evaluate( ( c, { x, y } ) =>
			Array.from( c.getContext( '2d' ).getImageData( x, y, 1, 1 ).data ),
		{ x: item.layer.x + offset, y: item.layer.y + 5 } );
		await expect.poll( () => pixel( 1 ) ).toEqual( item.color );
		if ( old ) {
			await expect.poll( () => pixel( 0 ) ).toEqual( item.color );
		} else {
			await expect.poll( () => pixel( 0 ) ).not.toEqual( item.color );
			await test.info().attach( 'adopted-' + item.kind, {
				body: await canvas.locator( '..' ).screenshot(), contentType: 'image/png'
			} );
		}
	}
}

async function sharedItems( api ) {
	const id = randomBytes( 8 ).toString( 'hex' );
	const file = async name => {
		const result = await api( { action: 'query', titles: 'File:' + name,
			prop: 'imageinfo', iiprop: 'size|sha1|timestamp' } );
		return { name, ...result.query.pages[ 0 ].imageinfo[ 0 ] };
	};
	const image = await file( 'LegacyCanvas.png' );
	const pdf = await file( 'JourneyM4.pdf' );
	expect( [ image.width, image.height ] ).toEqual( [ 800, 600 ] );
	expect( [ pdf.width, pdf.height, pdf.pagecount ] ).toEqual( [ 416, 208, 2 ] );
	// DirectEmbeddingSelection requires lowercase legacy file selectors.
	const rectangle = { type: 'rectangle', width: 100, height: 80, stroke: 'none' };
	return [
		{ name: 'Slide' + id, kind: 'slide', target: { slidename: 'Slide' + id }, size: [ 800, 600 ],
			embed: `{{#Slide:Slide${ id }|width=400}}`, color: [ 255, 0, 0, 255 ],
			layer: { ...rectangle, id: 'slide_box', x: 50, y: 50, fill: '#ff0000' } },
		{ name: 'image' + id, kind: 'image', file: image, size: [ 800, 600 ],
			target: { filename: image.name, setname: 'image' + id, page: 1 },
			embed: `[[File:${ image.name }|300px|layerset=image${ id }|Shared photo]]`, color: [ 0, 192, 0, 255 ],
			layer: { ...rectangle, id: 'img_box', x: 20, y: 20, fill: '#00c000' } },
		{ name: 'pdf' + id, kind: 'pdf', file: pdf, size: [ 208, 416 ],
			target: { filename: pdf.name, setname: 'pdf' + id, page: 2 },
			embed: `[[File:${ pdf.name }|page=2|300px|layerset=pdf${ id }|PDF Page Two]]`, color: [ 0, 0, 255, 255 ],
			layer: { ...rectangle, id: 'pdf_p2_box', x: 40, y: 40, fill: '#0000ff' } }
	];
}

test( 'adoption-to-history journeys verify slide, image, pdf page two, and cross-page isolation', async ( { page, context } ) => {
	test.setTimeout( 360000 );
	test.skip( process.env.LAYERS_E2E_DISPOSABLE !== '1', 'Requires two seeded pre-migration owners' );
	page.setDefaultTimeout( 30000 );
	const fixture = await editorJourney( context, 'journey', true );
	const { api, base, csrfToken } = fixture;
	const items = await sharedItems( api );
	const shared = async item => {
		const target = item.file ? item.target : { filename: 'Slide:' + item.name };
		const result = await api( { action: 'layersinfo', ...target } );
		expect( result.layersinfo ).toBeDefined();
		return result.layersinfo.layerset;
	};
	const other = await context.browser().newContext();
	try {
		const isolation = await editorJourney( other, 'isolation', true );
		const isolationPage = await other.newPage();
		isolationPage.setDefaultTimeout( 30000 );
		expect( isolation.pageId ).not.toBe( fixture.pageId );
		const checkIsolation = async () => {
			await isolation.verifyCurrent();
			await isolationPage.goto( base + '/index.php?title=' + isolation.owner );
			await expect( isolationPage.locator( '.layers-slide-container' ) ).toHaveCount( 1 );
			await expect( isolationPage.locator( '#mw-content-text img[alt="Shared photo"]' ) ).toHaveCount( 1 );
			await expect( isolationPage.locator( '#mw-content-text img[alt="PDF Page Two"]' ) ).toHaveCount( 1 );
			await expect( isolationPage.locator( '.layers-bound-slide, .layers-bound-file-view, .layers-page-edit-link' ) )
				.toHaveCount( 0 );
			for ( const item of items ) {
				expect( await shared( item ) ).toEqual( item.shared );
			}
		};

		try {
			for ( const item of items ) {
				expect( await shared( item ) ).toBeFalsy();
				const data = item.file ? [ item.layer ] : {
					canvasWidth: 800, canvasHeight: 600, backgroundColor: '#ffffff', layers: [ item.layer ]
				};
				const saved = await api( { action: 'layerssave', ...item.target, token: csrfToken,
					data: JSON.stringify( data ) }, true );
				expect( saved.layerssave?.success ).toBeTruthy();
				const created = await shared( item );
				expect( Number( created.id ) ).toBeGreaterThan( 0 );
				expect( Number( created.id ) ).toBe( Number( saved.layerssave.layersetid ) );
				item.shared = created;
			}
			await publishEmbed( isolation, items.map( item => item.embed ).join( '\n\n' ) );
			await checkIsolation();
			for ( const item of items ) {
				await test.step( 'Adopt, edit and compare ' + item.kind, async () => {
					const adoption = await adopt( page, fixture, item );
					await checkIsolation();
					const saved = await edit( page, fixture, item, adoption );
					await checkHistory( page, fixture, item, adoption, saved );
					await checkIsolation();
				} );
			}
		} finally {
			// A failed restore can leave a live reference. Keep the originals in that case.
			try {
				await fixture.cleanup();
			} finally {
				await isolation.cleanup();
			}
			for ( const item of items.filter( entry => entry.shared ) ) {
				expect( await shared( item ) ).toEqual( item.shared );
				const result = await api( { action: 'layersdelete', ...item.target,
					setname: item.shared.name, token: csrfToken }, true );
				expect( result.layersdelete ).toMatchObject( { success: 1, revisionsDeleted: 1 } );
				expect( await shared( item ) ).toBeFalsy();
			}
		}
	} finally {
		try {
			await verifyHistoryFixture( { context: other }, test.info() );
		} finally {
			await other.close();
		}
	}
} );
