/* eslint-env node */
/* global BigInt */
/**
 * HIST-4, HIST-8, TYPES-4. Adopt an existing shared file layer set using
 * the pre-migration confirmation form and verify the exact pinned upload.
 */
const { test, expect } = require( '@playwright/test' );
const { randomBytes } = require( 'crypto' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );
const { diagnoseFreshness } = require( './helpers/reader-freshness-diagnostics' );
const { observeHistoryNavigation, assertConfirmedReturn } = require( './helpers/history-navigation-witness' );

test.describe.configure( { mode: 'serial' } );
test.afterEach( verifyHistoryFixture );

test( 'an editor makes a shared file drawing owned by the page, pinned to the file version shown', async ( { page, context } ) => {
	const { api, base, config, isolated, migrated, owner } = await historyFixture( context, 'fileadopt', true );
	test.skip( migrated, 'Shared sets are read-only after migration' );
	const setName = 'adopt-' + randomBytes( 8 ).toString( 'hex' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	const latest = async () => {
		const record = ( await api( { action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|content|tags|user|comment', rvslots: '*' } ) ).query.pages[ 0 ];
		const current = record.revisions[ 0 ];
		return { pageId: record.pageid, revision: current.revid, parent: current.parentid,
			user: current.user, comment: current.comment, text: current.slots.main.content,
			tags: current.tags, slots: current.slots };
	};

	// Any existing bitmap on the wiki; the test adds, then deletes, only its own named set.
	const files = ( await api( { action: 'query', list: 'allimages', aimime: 'image/jpeg|image/png', ailimit: 1,
		aiprop: 'timestamp|sha1|size' } ) ).query.allimages;
	test.skip( !isolated && !files.length, 'Requires at least one JPEG or PNG file on the wiki' );
	const file = files[ 0 ];
	if ( isolated ) {
		expect( file ).toMatchObject( { name: 'LegacyCanvas.png', width: 800, height: 600 } );
	}
	const shownName = file.name.replace( /_/g, ' ' );

	const initial = await latest();
	const initialSnapshot = ( await api( { action: 'layersread', owner, revid: String( initial.revision ) } ) )
		.layersread.snapshot;
	const sharedSet = async () => ( await api( {
		action: 'layersinfo', filename: file.name, setname: setName
	} ) ).layersinfo;
	const before = await sharedSet();
	expect( before.named_sets.map( s => s.name ) ).not.toContain( setName );
	expect( before.layerset ).toBeFalsy();
	let sharedBefore;
	let lastOwnedRevision = null;
	let publicationPending = false;
	let watcher;
	try {
		const saved = await api( { action: 'layerssave', filename: file.name, setname: setName, token: csrfToken,
			data: JSON.stringify( [ { id: 'file_adopt_rect', type: 'rectangle', x: 20, y: 20,
				width: Math.round( file.width / 2 ), height: Math.round( file.height / 2 ),
				fill: '#00c000', stroke: 'none' } ] ) }, true );
		expect( saved.layerssave && saved.layerssave.success ).toBeTruthy();
		const created = ( await sharedSet() ).layerset;
		expect( created.name ).toBe( setName );
		expect( Number( created.id ) ).toBe( Number( saved.layerssave.layersetid ) );
		sharedBefore = created;

		const embed = `[[File:${ file.name }|300px|layerset=${ setName }|Shared photo]]`;
		const withShared = `${ initial.text }\n\n${ embed }`;
		publicationPending = true;
		const seeded = await api( { action: 'layerspublish', owner, pageid: String( initial.pageId ),
			baserevid: String( initial.revision ),
			data: JSON.stringify( initialSnapshot ), maintext: withShared,
			summary: 'File adoption acceptance: embed a shared file layer set', token: csrfToken }, true );
		expect( seeded.layerspublish && seeded.layerspublish.result ).toBe( 'Success' );
		const seed = await latest();
		expect( seed ).toMatchObject( {
			pageId: initial.pageId, revision: seeded.layerspublish.revid, parent: initial.revision,
			user: config.username, text: withShared
		} );
		lastOwnedRevision = seed.revision;
		publicationPending = false;

		// The links box was retired. Check its absence, then test the retained direct form.
		await page.goto( `${ base }/index.php?title=${ owner }` );
		await expect( page.locator( '#mw-content-text img[alt="Shared photo"]' ) ).toBeAttached();
		await expect( page.locator( '.layers-page-edit-controls__notice, .layers-page-adopt-link' ) ).toHaveCount( 0 );
		const selection = new URLSearchParams( {
			pageid: initial.pageId, revid: seed.revision, legacyrev: sharedBefore.id,
			start: Buffer.byteLength( initial.text + '\n\n' ), expected: embed, filets: file.timestamp.replace( /\D/g, '' )
		} );
		const confirmation = `${ base }/index.php?title=Special:AdoptLayersDrawing&${ selection }`;
		await page.goto( confirmation );
		for ( const [ key, value ] of selection ) {
			await expect( page.locator( `form input[type="hidden"][name="${ key }"]` ) ).toHaveValue( value );
		}
		const content = page.locator( '#mw-content-text' );
		await expect( content ).toContainText( shownName );
		await expect( content ).toContainText( setName );
		await expect( content ).toContainText( owner.replace( /_/g, ' ' ) );
		await expect( content ).toContainText( 'The shared original and any other pages that use it are not changed.' );
		await expect( content ).toContainText( 'uploading a new version of the file will not change it.' );
		expect( ( await latest() ).revision ).toBe( lastOwnedRevision );

		// Confirming publishes one page revision with an image surface pinned to the version shown.
		const summary = 'Adopt test file layer set ' + setName;
		await page.locator( 'input[name="wpsummary"]' ).fill( summary );
		publicationPending = true;
		const history = { base, owner, pageId: initial.pageId, key: 'fileadopt' };
		watcher = await observeHistoryNavigation( page, history );
		const [ navigation ] = await Promise.all( [ page.waitForNavigation(),
			page.getByRole( 'button', { name: 'Make it owned by the page', exact: true } ).click() ] );
		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner );
		expect( page.url().startsWith( base + '/' ) ).toBe( true );
		const adopted = await latest();
		expect( adopted.revision ).toBeGreaterThan( lastOwnedRevision );
		expect( adopted ).toMatchObject( {
			pageId: initial.pageId, parent: lastOwnedRevision, user: config.username, comment: summary
		} );
		lastOwnedRevision = adopted.revision;
		publicationPending = false;
		await expect.poll( async () => {
			const current = await latest();
			return current.pageId === initial.pageId && current.revision === adopted.revision ? current.tags : [];
		} ).toContain( 'layers-page-drawing' );
		expect( adopted.text.slice( 0, initial.text.length + 2 ) ).toBe( initial.text + '\n\n' );
		const rewritten = adopted.text.slice( initial.text.length + 2 );
		const escaped = file.name.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
		const named = rewritten.match( new RegExp( `^\\[\\[File:${ escaped }\\|300px\\|layerset=` +
			`${ initial.pageId }:([^|\\]]+)\\|Shared photo\\]\\]$` ) );
		expect( named ).not.toBeNull();
		const snapshot = ( await api( { action: 'layersread', owner, revid: String( adopted.revision ) } ) )
			.layersread.snapshot;
		expect( snapshot.surfaces.length ).toBe( initialSnapshot.surfaces.length + 1 );
		for ( const original of initialSnapshot.surfaces ) {
			expect( snapshot.surfaces.find( item => item.id === original.id ) ).toEqual( original );
		}
		const surface = snapshot.surfaces.find( ( s ) => s.label === named[ 1 ] );
		expect( [ surface.kind, surface.source.fileTitle, surface.source.timestamp, surface.source.page ] )
			.toEqual( [ 'image', 'File:' + file.name, file.timestamp.replace( /\D/g, '' ), 1 ] );
		expect( surface.source.sha1 ).toBe( BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ) );
		expect( [ surface.canvas.width, surface.canvas.height ] ).toEqual( [ file.width, file.height ] );
		expect( surface.layers.map( ( l ) => l.id ) ).toEqual( [ 'file_adopt_rect' ] );

		// The page now draws its own copy over the pinned version and no longer offers adoption.
		await expect( page.locator( '.layers-page-adopt-link' ) ).toHaveCount( 0 );
		const binding = `v1:${ initial.pageId }:${ surface.id }`;
		const host = page.locator( `.layers-bound-file-view.layers-bound-controls[data-layers-binding="${ binding }"][data-layers-revision="${ adopted.revision }"]` );
		try {
			await assertConfirmedReturn( page, { base, owner, pageId: initial.pageId, revisionId: adopted.revision, navigation } );
			await expect( host ).toHaveCount( 1 );
		} catch ( error ) {
			const proof = await watcher.finish();
			await diagnoseFreshness( page, proof.navigation, { revisionId: adopted.revision, history, network: proof.network } );
			throw error;
		}
		await watcher.finish();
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
		await expect( canvas ).toHaveAttribute( 'height', String( file.height ) );
		await expect.poll( () => canvas.evaluate( ( element ) =>
			Array.from( element.getContext( '2d' ).getImageData( 30, 30, 1, 1 ).data ) ) ).toEqual( [ 0, 192, 0, 255 ] );
		expect( ( await sharedSet() ).layerset ).toEqual( sharedBefore );

		// Returning to the same confirmation is refused rather than adopting twice.
		await page.goto( confirmation );
		await expect( content ).toContainText( /nothing was saved/i );
		await expect( page.getByRole( 'button', { name: 'Make it owned by the page', exact: true } ) ).toHaveCount( 0 );
		expect( ( await latest() ).revision ).toBe( lastOwnedRevision );
	} finally {
		await watcher?.finish();
		const restore = async () => {
			if ( lastOwnedRevision === null ) {
				return;
			}
			if ( publicationPending ) {
				throw new Error( 'File adoption cleanup requires review: publication outcome is uncertain; no restore attempted' );
			}
			const current = await latest();
			if ( current.pageId !== initial.pageId || current.revision !== lastOwnedRevision ) {
				throw new Error( 'File adoption cleanup requires review: another edit intervened; no restore attempted' );
			}
			const restored = await api( { action: 'layerspublish', owner, pageid: String( initial.pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( initialSnapshot ), maintext: initial.text,
				summary: 'File adoption acceptance cleanup: restore automated owner state', token: csrfToken }, true );
			if ( !restored.layerspublish || restored.layerspublish.result !== 'Success' ) {
				throw new Error( 'File adoption cleanup failed; no retry or forced overwrite attempted' );
			}
			const clean = await latest();
			expect( clean ).toMatchObject( {
				pageId: initial.pageId, revision: restored.layerspublish.revid, parent: lastOwnedRevision
			} );
			expect( clean.slots ).toEqual( initial.slots );
		};
		// A failed restore can leave a live reference. Preserve the original in that case.
		await restore();
		if ( sharedBefore && !publicationPending ) {
			expect( ( await sharedSet() ).layerset ).toEqual( sharedBefore );
			const deleted = await api( { action: 'layersdelete', filename: file.name, setname: setName,
				token: csrfToken }, true );
			expect( deleted.layersdelete?.success ).toBeTruthy();
			expect( deleted.layersdelete.revisionsDeleted ).toBe( 1 );
			const remaining = await sharedSet();
			expect( remaining.layerset ).toBeFalsy();
			expect( remaining.named_sets.map( s => s.name ).sort() )
				.toEqual( before.named_sets.map( s => s.name ).sort() );
		}
	}
} );
