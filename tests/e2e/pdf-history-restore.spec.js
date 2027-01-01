/* eslint-env node */
'use strict';
const fs = require( 'fs' );
const { expect } = require( '@playwright/test' );
const { test, getAcceptanceConfig, wikiScriptBase } = require( './fixtures' );

test( 'historical Restore recovers the complete PDF after a page member was removed',
	async ( { loggedInPage: page, context }, testInfo ) => {
		test.setTimeout( 240000 );
		const config = getAcceptanceConfig(), owner = process.env.LAYERS_PDF_RESTORE_OWNER;
		const hosted = process.env.GITHUB_ACTIONS === 'true' && process.env.LAYERS_E2E_DISPOSABLE === '1';
		const receiptPath = process.env.LAYERS_PDF_RESTORE_SEED;
		if ( hosted ) {
			test.skip( !owner && !receiptPath, 'Requires the provisioned hosted PDF restore fixture' );
			expect( Boolean( owner && receiptPath ) ).toBe( true );
			expect( config, 'Hosted fixtures must not read local acceptance credentials' ).toBeNull();
		}
		const receipt = hosted ? JSON.parse( fs.readFileSync( receiptPath, 'utf8' ) ) : null;
		const server = config?.base ||
			( process.env.LAYERS_E2E_DISPOSABLE === '1' && process.env.MW_SERVER );
		test.skip( !server || !owner, 'Requires an explicitly provisioned isolated PDF restore fixture' );
		const base = wikiScriptBase( server );
		expect( [ 'localhost', '127.0.0.1' ] ).toContain( new URL( base ).hostname );
		expect( owner ).toMatch( /^Layers_pdf_restore_acceptance_/ );
		const api = async ( fields, post = false ) => {
			const data = { ...fields, format: 'json', formatversion: 2 };
			const response = post ? await context.request.post( base + '/api.php', { form: data, maxRedirects: 0, timeout: 15000 } ) :
				await context.request.get( base + '/api.php', { params: data, maxRedirects: 0, timeout: 15000 } );
			expect( response.ok() ).toBe( true );
			const result = await response.json(); expect( result.error ).toBeUndefined(); return result;
		};
		let pageId;
		const latest = async () => {
			const record = ( await api( { action: 'query', titles: owner, prop: 'revisions',
				rvprop: 'ids|content|user', rvslots: 'main|layers', rvlimit: 1 } ) ).query.pages[ 0 ];
			pageId ??= record.pageid;
			expect( record.pageid ).toBe( pageId );
			return record.revisions[ 0 ];
		};
		const baseline = await latest(), main = baseline.slots.main.content;
		const actor = ( await api( { action: 'query', meta: 'userinfo' } ) ).query.userinfo;
		expect( actor.id ).toBeGreaterThan( 0 );
		expect( main ).toContain( 'Dedicated PDF history restore acceptance fixture.' );
		const original = JSON.parse( baseline.slots.layers.content );
		const first = original.surfaces.find( s => s.kind === 'pdf' );
		expect( first.source.page ).toBe( 1 );
		expect( original.surfaces.filter( s => s.kind === 'pdf' ) ).toHaveLength( 1 );
		if ( receipt ) {
			expect( receipt.base ).toBe( base );
			expect( receipt.owner ).toBe( owner );
			expect( receipt.actor ).toBe( actor.name );
			expect( baseline.user ).toBe( actor.name );
			expect( receipt.pageId ).toBe( pageId );
			expect( receipt.revision ).toBe( baseline.revid );
			expect( receipt.main ).toBe( main );
			expect( receipt.snapshot ).toEqual( original );
			expect( receipt.media.pin ).toEqual( first.source );
			const site = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
			expect( site.general.wikiid ).toBe( receipt.wikiId );
			expect( site.general.layerspagehistorymigrated ).toBe( true );
			expect( site.extensions.map( extension => extension.name ),
				'Hosted PDF restore requires the registered PDF Handler extension' ).toContain( 'PDF Handler' );
			const media = ( await api( { action: 'query', titles: receipt.media.title, prop: 'imageinfo',
				iiprop: 'timestamp|sha1|size|mime', iilimit: 2 } ) ).query.pages[ 0 ];
			expect( media.pageid ).toBe( receipt.media.pageId );
			expect( media.imagerepository ).toBe( 'local' );
			expect( media.imageinfo ).toEqual( [ receipt.media.info ] );
		}
		const token = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
		let owned = baseline.revid;
		const errors = [];
		page.on( 'pageerror', error => errors.push( error.message ) );
		const publish = async ( doc, summary ) => {
			const parent = owned;
			expect( ( await latest() ).revid, 'Refusing to publish over an unknown revision' ).toBe( parent );
			const result = await api( { action: 'layerspublish', owner, pageid: pageId, baserevid: parent,
				data: JSON.stringify( doc ), summary, token }, true );
			expect( result.layerspublish?.result ).toBe( 'Success' );
			const current = await latest();
			expect( current.revid ).toBe( result.layerspublish.revid );
			expect( current.revid ).toBeGreaterThan( parent );
			expect( current.parentid ).toBe( parent );
			expect( current.user ).toBe( actor.name );
			expect( current.slots.main.content ).toBe( main );
			expect( JSON.parse( current.slots.layers.content ) ).toEqual( doc );
			owned = current.revid; return owned;
		};
		let stage = 'initial saved PDF';
		const mark = value => {
			stage = value;
			if ( hosted ) {
				console.log( 'PDF restore fixture stage: ' + value );
			}
		};
		const download = async name => {
			mark( name + ' navigate to exact owner' );
			await page.goto( base + '/index.php?title=' + encodeURIComponent( owner ), { timeout: 30000 } );
			const binding = 'v1:' + pageId + ':' + first.id;
			const host = page.locator( '.layers-bound-file-view.layers-bound-controls[data-layers-binding="' + binding +
				'"][data-layers-revision="' + owned + '"]' );
			await expect( host ).toHaveCount( 1 );
			mark( name + ' exact linked PDF occurrence' );
			const nativeMedia = host.getByRole( 'img' );
			await expect( nativeMedia ).toHaveCount( 1 );
			const nativeLink = nativeMedia.locator( 'xpath=ancestor::a[1]' );
			await expect( nativeLink ).toHaveCount( 1 );
			const href = new URL( await nativeLink.getAttribute( 'href', { timeout: 15000 } ), base + '/' );
			expect( href.origin ).toBe( new URL( base ).origin );
			const pathname = decodeURIComponent( href.pathname );
			const fileStart = pathname.indexOf( '/File:' );
			const linkTitle = href.searchParams.get( 'title' ) || ( fileStart >= 0 ? pathname.slice( fileStart + 1 ) : '' );
			expect( linkTitle.replaceAll( '_', ' ' ) ).toBe( first.source.fileTitle.replaceAll( '_', ' ' ) );
			// Native media links and action controls may be separate DOM branches.
			// Resolve the single exact figure containing this binding and revision.
			const figure = host.locator( 'xpath=ancestor::figure[1]' );
			await expect( figure ).toHaveCount( 1 );
			const toolbar = figure.getByRole( 'toolbar', { name: 'Layer actions', exact: true } );
			await expect( toolbar ).toHaveCount( 1 );
			mark( name + ' independently scoped View full size control' );
			await page.mouse.move( 0, 0 );
			await nativeMedia.hover( { timeout: 15000 } );
			const view = toolbar.getByRole( 'button', { name: 'View full size', exact: true } );
			await expect( view ).toBeVisible();
			await view.click( { timeout: 15000 } );
			mark( name + ' download control ready' );
			const button = page.getByRole( 'button', { name: 'Download PDF', exact: true } );
			await expect( button ).toBeEnabled();
			mark( name + ' native download event' );
			const [ pending ] = await Promise.all( [
				page.waitForEvent( 'download', { timeout: 30000 } ), button.click( { timeout: 15000 } )
			] );
			const output = testInfo.outputPath( name ); await pending.saveAs( output );
			const bytes = fs.readFileSync( output ); expect( bytes.subarray( 0, 5 ).toString() ).toBe( '%PDF-' );
			mark( name + ' downloaded exact PDF bytes' );
			await page.getByRole( 'button', { name: 'Close', exact: true } ).click( { timeout: 15000 } );
			return bytes;
		};
		let primaryFailure;
		try {
			mark( 'publish two annotated PDF pages' );
			const saved = structuredClone( original ), second = structuredClone( first );
			second.id = 'restore-pdf-second'; second.source.page = 2;
			second.canvas.width = 208; second.canvas.height = 416;
			second.layers = [ { id: 'restored-blue', type: 'rectangle', x: 20, y: 20,
				width: 120, height: 90, fill: '#0000ff' } ]; second.readingOrder = [ 'restored-blue' ];
			saved.surfaces.push( second );
			const historical = await publish( saved, 'PDF restore acceptance: saved two pages' );
			const reference = await download( 'historical-annotated.pdf' );
			mark( 'remove second PDF member' );
			const rolledBack = structuredClone( original );
			rolledBack.surfaces.find( s => s.kind === 'slide' ).layers[ 0 ].text = 'Keep later unrelated work';
			const reverted = await publish( rolledBack, 'PDF restore acceptance: remove second page layers' );
			mark( 'open historical PDF layers and restore' );
			await page.goto( base + '/index.php?title=' + encodeURIComponent( owner ) + '&action=history', { timeout: 30000 } );
			const link = page.locator( `.layers-history-view-link[href*="revid=${ historical }&"]` )
				.filter( { hasText: first.label } );
			await expect( link ).toHaveCount( 1 ); const href = await link.getAttribute( 'href' ); await link.click( { timeout: 15000 } );
			await expect( page.locator( '#layers-history-container canvas' ) ).toBeVisible();
			const restore = page.getByRole( 'button', { name: 'Restore this version', exact: true } );
			await expect( restore ).toBeVisible(); await restore.scrollIntoViewIfNeeded( { timeout: 15000 } );
			await page.screenshot( { path: testInfo.outputPath( 'pdf-restore-offer.png' ) } );
			await expect( page.locator( 'input[name="wpbase"]' ) ).toHaveValue( String( reverted ) );
			await Promise.all( [
				page.waitForURL( url => url.origin === new URL( base ).origin && !url.searchParams.has( 'revid' ) &&
					( url.searchParams.get( 'title' )?.replace( / /g, '_' ) === owner ||
					decodeURIComponent( url.pathname ).replace( / /g, '_' ).endsWith( '/' + owner ) ), { timeout: 30000 } ),
				restore.click( { timeout: 15000 } )
			] );
			await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner, { timeout: 30000 } );
			const current = await latest();
			expect( current.revid ).toBeGreaterThan( reverted );
			expect( current.parentid ).toBe( reverted );
			expect( current.user ).toBe( actor.name );
			expect( current.slots.main.content ).toBe( main );
			const actual = JSON.parse( current.slots.layers.content );
			const keyed = surfaces => Object.fromEntries( surfaces.map( surface => [ surface.id, surface ] ) );
			expect( keyed( actual.surfaces.filter( s => s.kind === 'pdf' ) ) )
				.toEqual( keyed( saved.surfaces.filter( s => s.kind === 'pdf' ) ) );
			expect( actual.surfaces.filter( s => s.kind !== 'pdf' ) )
				.toEqual( rolledBack.surfaces.filter( s => s.kind !== 'pdf' ) );
			owned = current.revid;
			const history = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids',
				rvstartid: owned, rvendid: reverted, rvlimit: 10 } ) ).query.pages[ 0 ].revisions;
			expect( history.map( r => r.revid ) ).toEqual( [ owned, reverted ] );
			const restoredPdf = await download( 'restored-annotated.pdf' );
			expect( restoredPdf.equals( reference ) ).toBe( true );
			mark( 'historical and anonymous Restore refusal' );
			await page.goto( new URL( href, base + '/' ).href, { timeout: 30000 } );
			await expect( restore ).toHaveCount( 0 );
			expect( ( await latest() ).revid ).toBe( owned );
			const anonymous = await context.browser().newContext(), reader = await anonymous.newPage();
			try {
				await reader.goto( new URL( href, base + '/' ).href, { timeout: 30000 } );
				await expect( reader.getByRole( 'button', { name: 'Restore this version', exact: true } ) ).toHaveCount( 0 );
			} finally { await anonymous.close(); }
			expect( errors ).toEqual( [] );
		} catch ( error ) {
			primaryFailure = error;
			if ( hosted ) {
				console.log( 'PDF restore primary failure at ' + stage );
			}
		}
		let cleanupHeadVerified = false, cleanupRestoreAttempted = false;
		try {
			mark( 'independent exact-head cleanup' );
			const current = await latest(); expect( current.revid, 'Do not overwrite a newer or unconfirmed revision' ).toBe( owned );
			cleanupHeadVerified = true;
			if ( owned !== baseline.revid ) {
				cleanupRestoreAttempted = true;
				await publish( original, 'PDF restore acceptance: restore exact baseline' );
			}
			const restored = await latest();
			expect( restored.slots.main.content ).toBe( main );
			expect( JSON.parse( restored.slots.layers.content ) ).toEqual( original );
			if ( receipt ) {
				// Independent browser context proves saved slots and exact public media after cleanup.
				const independent = await context.browser().newContext();
				try {
					const request = await independent.request.get( base + '/api.php', {
						maxRedirects: 0, timeout: 15000, params: { action: 'query', titles: owner, prop: 'revisions',
							rvslots: '*', rvprop: 'ids|content', format: 'json', formatversion: 2 }
					} );
					expect( request.ok() ).toBe( true );
					const record = ( await request.json() ).query.pages[ 0 ];
					expect( record.pageid ).toBe( pageId );
					expect( record.revisions[ 0 ].revid ).toBe( restored.revid );
					expect( record.revisions[ 0 ].slots.main.content ).toBe( main );
					expect( JSON.parse( record.revisions[ 0 ].slots.layers.content ) ).toEqual( original );
					const source = await independent.request.get( base + '/api.php', {
						maxRedirects: 0, timeout: 15000, params: { action: 'query', titles: receipt.media.title, prop: 'imageinfo',
							iiprop: 'timestamp|sha1|size|mime', iilimit: 2, format: 'json', formatversion: 2 }
					} );
					expect( source.ok() ).toBe( true );
					const media = ( await source.json() ).query.pages[ 0 ];
					expect( media.pageid ).toBe( receipt.media.pageId );
					expect( media.imageinfo ).toEqual( [ receipt.media.info ] );
					const historical = await independent.request.get( base + '/api.php', {
						maxRedirects: 0, timeout: 15000, params: { action: 'query', revids: baseline.revid, prop: 'revisions',
							rvslots: '*', rvprop: 'ids|content', format: 'json', formatversion: 2 }
					} );
					expect( historical.ok() ).toBe( true );
					const originalRecord = ( await historical.json() ).query.pages[ 0 ];
					expect( originalRecord.pageid ).toBe( pageId );
					expect( originalRecord.revisions[ 0 ].revid ).toBe( baseline.revid );
					expect( originalRecord.revisions[ 0 ].slots.main.content ).toBe( main );
					expect( JSON.parse( originalRecord.revisions[ 0 ].slots.layers.content ) ).toEqual( original );
					await testInfo.attach( 'pdf-restore-readback', {
						contentType: 'application/json', body: JSON.stringify( { owner, pageId,
							originalRevision: baseline.revid, restoredRevision: restored.revid,
							savedSlotsExact: true, originalRevisionExact: true, sourceMetadataExact: true } )
					} );
				} finally { await independent.close(); }
			}
			mark( 'independent exact cleanup proved' );
		} catch ( cleanupFailure ) {
			if ( hosted ) {
				console.log( 'PDF restore exact cleanup proof failed: ' + JSON.stringify( {
					headVerified: cleanupHeadVerified, restoreAttempted: cleanupRestoreAttempted, savedSlotsExact: false
				} ) );
			}
			if ( !primaryFailure ) {
				throw cleanupFailure;
			}
		}
		if ( primaryFailure ) {
			throw primaryFailure;
		}
	} );
