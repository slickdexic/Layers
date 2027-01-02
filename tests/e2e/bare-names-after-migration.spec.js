/* eslint-env node */
/* global BigInt */
/** HIST-4/8, SEARCH. Exercise bare names with the ordinary post-migration editor. */
const { test, expect } = require( '@playwright/test' );
const { migrationSite } = require( './helpers/migration-site' );
const { openMediaCreation, mediaCreationControl } = require( './helpers/creation-overlay' );
const { LayersEditorPage } = require( './fixtures' );
const { preparedSaveCloseTarget, assertConfirmedSaveClose } = require( './helpers/history-navigation-witness' );

test( 'bare names mean page-owned drawings after migration (HIST-4, HIST-8)', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, owner, pageId, initialRevId, initialMainText, initialSnapshot,
		csrfToken, acknowledge, restore } = await migrationSite( context, 'bare' );
	const editor = new LayersEditorPage( page );
	const label = 'Bare probe';
	const renamed = 'Bare probe renamed';
	const notes = 'Bare notes';
	const file = 'B010.jpg';
	const word = 'baresearchwitness';
	const text = name => initialMainText + '\n\n{{#Slide:' + name + '}}\n\n[[File:' + file + '|layerset=' + notes + ']]';
	const article = base + '/index.php?title=' + owner;
	const witness = 'DeleteMe006';
	const readWitness = async () => {
		const record = ( await api( { action: 'query', titles: witness, prop: 'revisions',
			rvprop: 'ids|content', rvslots: '*' } ) ).query.pages[ 0 ];
		expect( record.title ).toBe( witness );
		expect( record.pageid ).toBeGreaterThan( 0 );
		return { pageId: record.pageid, revision: record.revisions[ 0 ] };
	};
	const independent = await readWitness();
	const witnessFileTitles = [ 1, 2, 3 ].map( n => 'File:FT-Image-149-00000' + n + '.jpg' );
	const readWitnessFiles = async () => {
		const pages = ( await api( { action: 'query', titles: witnessFileTitles.join( '|' ), prop: 'imageinfo',
			iiprop: 'timestamp|sha1|size|mime' } ) ).query.pages;
		expect( pages.map( record => record.title ).sort() ).toEqual( witnessFileTitles );
		return witnessFileTitles.map( title => {
			const record = pages.find( entry => entry.title === title );
			expect( record.imagerepository ).toBe( 'local' );
			expect( record.imageinfo ).toHaveLength( 1 );
			return record;
		} );
	};
	const independentMedia = await readWitnessFiles();
	const imageInfo = ( await api( { action: 'query', titles: 'File:' + file, prop: 'imageinfo',
		iiprop: 'timestamp|sha1' } ) ).query.pages[ 0 ].imageinfo[ 0 ];

	const assertEditor = async ( name, revision, id ) => {
		await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready === true );
		expect( page.url().startsWith( base + '/index.php?' ) ).toBe( true );
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: ' + name );
		const target = await page.evaluate( () => {
			const instance = window.layersEditorInstance;
			const draft = instance.apiManager.pageOwnedBridge.session.getDraft();
			return [ instance.config.pageOwned.pageId, draft.baseRevisionId, draft.surfaceId,
				instance.stateManager.get( 'layers' ).map( layer => layer.type ) ];
		} );
		expect( target.slice( 0, 2 ) ).toEqual( [ pageId, revision ] );
		if ( id ) {
			expect( target[ 2 ] ).toBe( id );
		} else {
			expect( target[ 3 ] ).toEqual( [] );
		}
	};
	const save = async ( parent, name ) => {
		const response = await editor.save();
		expect( response.url().split( '?' )[ 0 ] ).toBe( base + '/api.php' );
		const sent = new URLSearchParams( response.request().postData() );
		expect( sent.get( 'baserevid' ) ).toBe( String( parent ) );
		expect( sent.get( 'pageid' ) ).toBe( String( pageId ) );
		const rev = await acknowledge( ( await response.json() ).layerspublish );
		expect( rev.slots.main.content ).toBe( text( name ) );
		const saved = JSON.parse( rev.slots.layers.content ).surfaces;
		expect( saved[ 0 ] ).toEqual( initialSnapshot.surfaces[ 0 ] );
		const prepared = await preparedSaveCloseTarget( page );
		const [ navigation ] = await Promise.all( [ page.waitForNavigation(),
			page.getByRole( 'button', { name: 'Close', exact: true } ).click() ] );
		await page.waitForFunction( title => window.mw?.config?.get( 'wgPageName' ) === title, owner );
		const closeProof = await assertConfirmedSaveClose( page, { base, owner, pageId, revisionId: rev.revid, prepared, navigation } );
		await test.info().attach( 'confirmed-save-close', { contentType: 'application/json', body: JSON.stringify( closeProof ) } );
		return { rev, saved };
	};
	const bound = async ( revision, id ) => {
		const host = page.locator( '.layers-bound-controls[data-layers-binding="v1:' + pageId + ':' + id +
			'"][data-layers-revision="' + revision + '"]' );
		await expect( host.locator( 'canvas' ) ).toBeVisible();
		return host;
	};
	const hover = async host => {
		const button = host.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( button ).toBeAttached();
		await page.mouse.move( 0, 0 );
		await host.hover();
		await expect( button ).toBeVisible();
		return button;
	};
	const search = async found => {
		await expect.poll( async () => {
			await page.goto( base + '/index.php?title=Special:Search&fulltext=1&ns0=1&search=' + word );
			await expect( page.locator( '.searchresults' ) ).toHaveCount( 1 );
			const result = page.locator( '.mw-search-result' ).filter( {
				has: page.getByRole( 'link', { name: owner.replace( /_/g, ' ' ), exact: true } )
			} );
			if ( found && await result.count() ) {
				await expect( result.locator( '.searchresult .searchmatch' ).first() ).toHaveText( word );
			}
			return result.count();
		}, { timeout: 60000 } ).toBe( found ? 1 : 0 );
	};
	const rectangle = async () => {
		await editor.selectTool( 'rectangle' );
		await editor.drawOnCanvas( 50, 50, 200, 150 );
		await page.waitForFunction( () => window.layersEditorInstance.stateManager.get( 'layers' ).length === 1 );
	};

	await search( false );
	try {
		const inserted = await api( { action: 'layerspublish', owner, baserevid: initialRevId,
			data: JSON.stringify( initialSnapshot ), maintext: text( label ),
			summary: 'Exercise bare image and slide names', token: csrfToken }, true );
		const seed = await acknowledge( inserted.layerspublish );
		await page.goto( article );
		const slide = page.locator( '.layers-creation-slide' );
		await expect( slide ).toHaveAttribute( 'data-layers-creation',
			JSON.stringify( [ pageId, seed.revid, 'slide', null, label.toLowerCase() ] ) );
		const image = page.locator( 'img.layers-creation-image' );
		await expect( image ).toHaveAttribute( 'data-layers-creation',
			JSON.stringify( [ pageId, seed.revid, 'image', 'File:' + file, notes.toLowerCase() ] ) );
		await mediaCreationControl( page, { pageId, revid: seed.revid, file, label: notes } );
		await ( await hover( slide ) ).click();
		await assertEditor( label, seed.revid );
		await rectangle();
		const first = await save( seed.revid, label );
		expect( first.saved ).toHaveLength( 2 );
		const created = first.saved[ 1 ];
		expect( [ created.kind, created.label, created.layers.map( layer => layer.type ) ] )
			.toEqual( [ 'slide', label, [ 'rectangle' ] ] );
		await ( await hover( await bound( first.rev.revid, created.id ) ) ).click();
		await assertEditor( label, first.rev.revid, created.id );
		await page.getByRole( 'button', { name: 'Rename layer set', exact: true } ).click();
		await page.locator( 'input.layers-modal-input' ).fill( renamed );
		await page.locator( '.layers-modal-buttons button.layers-btn-primary' ).click();
		await expect( page.locator( '.layers-page-drawing-name-text' ) ).toHaveText( 'Layer set: ' + renamed );
		const second = await save( first.rev.revid, renamed );
		expect( second.saved[ 1 ] ).toEqual( { ...created, label: renamed } );

		await openMediaCreation( page, { pageId, revid: second.rev.revid, file, label: notes } );
		await assertEditor( notes, second.rev.revid );
		await page.waitForFunction( () => window.layersEditorInstance.canvasManager.backgroundImage?.naturalWidth > 0 );
		await rectangle();
		await editor.selectTool( 'textbox' );
		await editor.drawOnCanvas( 80, 210, 400, 290 );
		await page.waitForFunction( () => window.layersEditorInstance.stateManager.get( 'layers' ).length === 2 );
		await page.keyboard.press( 'v' );
		const box = await page.locator( '.layers-canvas' ).boundingBox();
		await page.mouse.dblclick( box.x + 220, box.y + 250 );
		await expect( page.locator( '.layers-inline-content-wrapper' ) ).toBeVisible();
		await page.keyboard.type( word );
		await page.keyboard.press( 'Control+Enter' );
		await expect( page.locator( '.layers-inline-text-editor' ) ).toHaveCount( 0 );
		const third = await save( second.rev.revid, renamed );
		expect( third.saved.slice( 0, 2 ) ).toEqual( second.saved );
		expect( third.saved ).toHaveLength( 3 );
		const added = third.saved[ 2 ];
		expect( [ added.kind, added.label, added.source.fileTitle, added.source.timestamp ] )
			.toEqual( [ 'image', notes, 'File:' + file, imageInfo.timestamp.replace( /\D/g, '' ) ] );
		expect( added.layers.map( layer => layer.type ) ).toEqual( [ 'textbox', 'rectangle' ] );
		expect( added.layers[ 0 ].text ).toBe( word );
		await bound( third.rev.revid, created.id );
		await bound( third.rev.revid, added.id );

		const history = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvlimit: 3,
			rvprop: 'ids|tags|content', rvslots: '*' } ) ).query.pages[ 0 ].revisions;
		for ( const [ index, { rev } ] of [ third, second, first ].entries() ) {
			expect( history[ index ].revid ).toBe( rev.revid );
			expect( history[ index ].tags ).toContain( 'layers-page-drawing' );
			expect( history[ index ].slots ).toEqual( rev.slots );
		}
		await page.goto( article + '&oldid=' + first.rev.revid );
		await expect( page.locator( '[data-layers-binding="v1:' + pageId + ':' + created.id +
			'"][data-layers-revision="' + first.rev.revid + '"] canvas' ) ).toBeVisible();
		await search( true );
		const legacy = await api( { action: 'layerssave', filename: file, token: csrfToken,
			data: JSON.stringify( { canvasWidth: 800, canvasHeight: 600, layers: [] } ) }, true );
		expect( legacy.error?.code ).toBe( 'migrated' );
	} finally {
		await restore();
	}
	await search( false );
	await page.goto( base + '/index.php?title=' + witness );
	expect( await page.evaluate( () => [ mw.config.get( 'wgArticleId' ), mw.config.get( 'wgRevisionId' ) ] ) )
		.toEqual( [ independent.pageId, independent.revision.revid ] );
	const witnessSnapshot = JSON.parse( independent.revision.slots.layers.content );
	for ( const [ index, fileTitle ] of witnessFileTitles.entries() ) {
		const link = page.locator( 'a[href*="' + fileTitle.slice( 'File:'.length ) + '"]' );
		await expect( link ).toHaveCount( 1 );
		await expect( link ).toBeVisible();
		const expectedHref = await page.evaluate( title => new URL( mw.util.getUrl( title ), location.href ).href, fileTitle );
		expect( new URL( await link.getAttribute( 'href' ), page.url() ).href ).toBe( expectedHref );
		const surfaces = witnessSnapshot.surfaces.filter( surface => surface.source?.fileTitle === fileTitle );
		if ( index === 2 ) {
			expect( surfaces ).toHaveLength( 0 );
			const image = link.locator( 'img' );
			await expect( image ).toBeVisible();
			await expect( link.locator( '.layers-bound-file-view, canvas, [data-layers-creation], .layers-viewer-overlay-btn--edit' ) )
				.toHaveCount( 0 );
			expect( await image.evaluate( node => !node.closest( '.layers-bound-controls, .layers-bound-file-view' ) &&
				!node.closest( 'a' ).nextElementSibling?.matches( '.layers-viewer-action-host--external' ) ) ).toBe( true );
		} else {
			expect( surfaces ).toHaveLength( 1 );
			const surface = surfaces[ 0 ];
			const fileInfo = independentMedia[ index ].imageinfo[ 0 ];
			expect( surface.source ).toEqual( { repository: 'local', fileTitle, page: 1,
				timestamp: fileInfo.timestamp.replace( /\D/g, '' ), sha1: BigInt( '0x' + fileInfo.sha1 ).toString( 36 ).padStart( 31, '0' ) } );
			expect( [ surface.canvas.width, surface.canvas.height ] ).toEqual( [ fileInfo.width, fileInfo.height ] );
			expect( surface.layers[ 0 ].text ).toBe( 'Legacy witness ' + ( index + 1 ) );
			const host = page.locator( '.layers-bound-file-view.layers-bound-controls[data-layers-binding="v1:' + independent.pageId + ':' +
				surface.id + '"][data-layers-revision="' + independent.revision.revid + '"]' );
			await expect( host ).toHaveCount( 1 );
			const canvas = host.locator( 'canvas' );
			await expect( canvas ).toHaveCount( 1 );
			await expect( canvas ).toBeVisible();
			const nativeLink = canvas.locator( 'xpath=ancestor::a[1]' );
			await expect( nativeLink ).toHaveCount( 1 );
			expect( new URL( await nativeLink.getAttribute( 'href' ), page.url() ).href ).toBe( expectedHref );
			await expect( canvas ).toHaveAttribute( 'width', String( surface.canvas.width ) );
			await expect( canvas ).toHaveAttribute( 'height', String( surface.canvas.height ) );
			await expect.poll( () => canvas.evaluate( c => {
				const data = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data;
				return data.some( ( value, i ) => i % 4 === 3 && value > 0 && data[ i - 3 ] < 100 );
			} ) ).toBe( true );
		}
	}
	expect( await readWitness() ).toEqual( independent );
	expect( await readWitnessFiles() ).toEqual( independentMedia );
} );
