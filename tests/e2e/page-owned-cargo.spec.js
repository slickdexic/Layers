/* eslint-env node */
/**
 * CARGO-1/3. Exercise both shipped row modes on a separate stock Cargo site.
 * Preserve publication, visibility, Restore, isolation and cleanup checks.
 */
const { test, expect } = require( '@playwright/test' );
const { reportFixture, verifyReportFixture } = require( './helpers/report-fixture' );

test.afterEach( verifyReportFixture );
test.describe.configure( { mode: 'serial' } );

test( 'page-owned layer-set data projects to both Cargo row modes and stays current', async ( { page, context } ) => {
	test.setTimeout( 360000 );
	const { api, base, username, isolated, batch, csrfToken, confirm, owner, pageId,
		initialRevId, initialMainText, initialSnapshot, isolationPageTitle, initialIsoPage
	} = await reportFixture( context, 'cargo' );
	const suffix = isolated ? '_' + batch : '';
	const cargoTable = 'Layers_cargo_acceptance' + suffix;
	const layerRowsTable = 'Layers_cargo_layer_rows_acceptance' + suffix;
	const templateTitle = 'Template:' + cargoTable;
	const layerRowsTemplateTitle = 'Template:' + layerRowsTable;
	const templates = '{{' + cargoTable + '}}\n{{' + layerRowsTable + '}}';
	const userinfo = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights' } ) ).query.userinfo;
	const required = [ 'recreatecargodata', 'runcargoqueries' ];
	if ( isolated ) {
		expect( userinfo.rights ).toEqual( expect.arrayContaining( required ) );
		const { cargotables } = await api( { action: 'cargotables' } );
		expect( Array.isArray( cargotables ) ).toBe( true );
		for ( const table of [ cargoTable, layerRowsTable ] ) {
			expect( cargotables ).not.toContain( table );
			expect( cargotables ).not.toContain( table + '__NEXT' );
		}
	} else {
		test.skip( required.some( right => !userinfo.rights.includes( right ) ), 'Requires Cargo setup rights' );
	}
	expect( initialSnapshot.surfaces ).toHaveLength( 1 );
	expect( initialSnapshot.surfaces[ 0 ].id ).toBe( 'presentation' );
	let lastOwnedRevision = initialRevId;
	let ownerWithTemplateText = initialMainText;
	const isolationPageId = initialIsoPage.pageid;
	const initialIsoText = initialIsoPage.revisions[ 0 ].slots.main.content;
	let lastIsolationRevision = initialIsoPage.revisions[ 0 ].revid;
	let isolationWithTemplatesText = initialIsoText;

	const queryCargo = async ( where ) => {
		const res = await api( {
			action: 'cargoquery',
			tables: cargoTable,
			fields: '_pageID=pageID,surface_id=surface_id,surface_label=surface_label,surface_kind=surface_kind,' +
				'source_file=source_file,source_page=source_page,drawing_text=drawing_text',
			where
		} );
		expect( Array.isArray( res.cargoquery ) ).toBe( true );
		return res.cargoquery.map( ( item ) => ( {
			_pageID: item.title.pageID,
			surface_id: item.title.surface_id,
			surface_label: item.title.surface_label,
			surface_kind: item.title.surface_kind,
			source_file: item.title.source_file,
			source_page: item.title.source_page,
			drawing_text: item.title.drawing_text
		} ) );
	};
	const queryLayerRows = async ( where ) => {
		const res = await api( {
			action: 'cargoquery',
			tables: layerRowsTable,
			fields: 'page=page,revision=revision,layer_set=layer_set,kind=kind,layer=layer,type=type,text=text,link_target=link_target',
			where
		} );
		expect( Array.isArray( res.cargoquery ) ).toBe( true );
		return res.cargoquery.map( ( item ) => ( {
			page: item.title.page,
			revision: item.title.revision,
			layer_set: item.title.layer_set,
			kind: item.title.kind,
			layer: item.title.layer,
			type: item.title.type,
			text: item.title.text,
			link_target: item.title.link_target
		} ) );
	};
	const recreateCargoTable = async ( title ) => {
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( title ) }` );
		const recreateTab = page.locator( 'a[href*="action=recreatedata"]:visible' );
		if ( await recreateTab.isVisible() ) {
			await Promise.all( [
				page.waitForNavigation(),
				recreateTab.click()
			] );
		} else {
			await page.goto( `${ base }/index.php?title=${ encodeURIComponent( title ) }&action=recreatedata` );
		}

		await expect( page.locator( '#recreateDataCanvas' ) ).toBeVisible();
		const replacementCheckbox = page.locator( 'input[name="createReplacement"]' );
		if ( await replacementCheckbox.count() > 0 && await replacementCheckbox.isChecked() ) {
			await replacementCheckbox.uncheck();
		}
		const submitBtn = page.locator( '#cargoSubmit button, #cargoSubmit input, #cargoSubmit' ).first();
		await expect( submitBtn ).toBeVisible();
		await submitBtn.click();
		await expect( page.locator( '#recreateDataProgress' ) ).toContainText( 'View table', { timeout: 30000 } );
	};

	let templateAddedToOwner = false;
	let templateAddedToIsolation = false;

	try {
		// =========================================================================
		// Step 1: Keep the existing layer-set table and declare a separate opt-in
		//         layer-row table, then recreate both from their own templates.
		// =========================================================================
		const templateWikitext = '<noinclude>{{#cargo_declare:_table=' + cargoTable + '\n' +
			' |surface_id=String\n' +
			' |surface_label=String\n' +
			' |surface_kind=String\n' +
			' |source_file=Page\n' +
			' |source_page=Integer\n' +
			' |drawing_text=Text}}</noinclude><includeonly>{{#layers_cargo_store:}}</includeonly>';

		const layerRowsTemplateWikitext = '<noinclude>{{#cargo_declare:_table=' + layerRowsTable + '\n' +
			' |page=String\n' +
			' |revision=Integer\n' +
			' |layer_set=String\n' +
			' |kind=String\n' +
			' |layer=String\n' +
			' |type=String\n' +
			' |text=Text\n' +
			' |link_target=Text}}</noinclude><includeonly>{{#layers_cargo_store:_table=' + layerRowsTable + '|_rows=layers}}</includeonly>';
		const declare = async ( title, text ) => {
			const template = ( await api( { action: 'query', prop: 'revisions', titles: title,
				rvprop: 'ids|content', rvslots: 'main' } ) ).query.pages[ 0 ];
			if ( isolated ) {
				expect( template.missing ).toBe( true );
			} else if ( template.revisions?.[ 0 ]?.slots.main.content === text ) {
				return;
			}
			const result = await api( {
				action: 'edit', title, text, token: csrfToken,
				...( template.missing ? { createonly: 1 } : { baserevid: template.revisions[ 0 ].revid } ),
				summary: 'Declare a Layers Cargo acceptance table'
			}, true );
			expect( result.edit?.result ).toBe( 'Success' );
		};
		await declare( templateTitle, templateWikitext );
		await declare( layerRowsTemplateTitle, layerRowsTemplateWikitext );

		await recreateCargoTable( templateTitle );
		await recreateCargoTable( layerRowsTemplateTitle );

		// Confirm table exists by querying cargo (should be empty for now)
		const initialCargoCheck = await queryCargo( `_pageID=${ pageId }` );
		expect( initialCargoCheck ).toEqual( [] );
		expect( await queryLayerRows( `_pageID=${ pageId }` ) ).toEqual( [] );
		// Seed a link-only layer with an exact-base page-owned publication. The
		// original snapshot is retained for exact CAS cleanup below.
		const seededSnapshot = JSON.parse( JSON.stringify( initialSnapshot ) );
		const linkLayer = {
			id: 'cargo-link-only',
			type: 'rectangle',
			x: 320,
			y: 100,
			width: 120,
			height: 48,
			stroke: '#000000',
			strokeWidth: 1,
			fill: 'transparent',
			link: 'Operations/Intake#Procedure'
		};
		seededSnapshot.surfaces[ 0 ].layers.push( linkLayer );
		seededSnapshot.surfaces[ 0 ].readingOrder.push( linkLayer.id );
		// Arm cleanup before the write: the server could commit even if delivery or
		// the following assertion fails.
		templateAddedToOwner = true;
		const seedRes = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( initialRevId ),
			data: JSON.stringify( seededSnapshot ),
			summary: 'J109: seed a linked layer for Cargo acceptance',
			token: csrfToken
		}, true );
		expect( seedRes.layerspublish?.result ).toBe( 'Success' );
		lastOwnedRevision = await confirm( seedRes.layerspublish.revid );
		templateAddedToOwner = true;

		// =========================================================================
		// Step 2: Add template to owner by an ordinary edit; verify Cargo row
		// =========================================================================
		ownerWithTemplateText = `${ templates }\n${ initialMainText }`;
		const addTemplateRes = await api( {
			action: 'edit',
			title: owner,
			baserevid: String( lastOwnedRevision ),
			text: ownerWithTemplateText,
			summary: 'J75: add cargo template to owner',
			token: csrfToken
		}, true );
		expect( addTemplateRes.edit?.result ).toBe( 'Success' );
		templateAddedToOwner = true;
		const postTemplateRevId = addTemplateRes.edit.newrevid;
		lastOwnedRevision = await confirm( postTemplateRevId );

		// Verify one unchanged row per layer set and one row per text/link layer.
		const expectSurface = async text => {
			await expect.poll( () => queryCargo( '_pageID=' + pageId ) ).toEqual( [ {
				_pageID: String( pageId ), surface_id: 'presentation',
				surface_label: 'Welcome Slide', surface_kind: 'slide',
				source_file: '', source_page: '', drawing_text: text
			} ] );
		};
		await expectSurface( 'Visual ideas — 世界' );
		const initialTextLayer = initialSnapshot.surfaces[ 0 ].layers.find( ( layer ) =>
			layer.text === 'Visual ideas — 世界' );
		expect( initialTextLayer ).toBeTruthy();
		const expectedLayerRow = {
			page: owner,
			revision: String( postTemplateRevId ),
			layer_set: 'Welcome Slide',
			kind: 'slide',
			layer: initialTextLayer.id,
			type: initialTextLayer.type,
			text: 'Visual ideas — 世界',
			link_target: ''
		};
		const expectedLinkRow = {
			page: owner,
			revision: String( postTemplateRevId ),
			layer_set: 'Welcome Slide',
			kind: 'slide',
			layer: linkLayer.id,
			type: linkLayer.type,
			text: '',
			link_target: linkLayer.link
		};
		const sortedRows = ( rows ) => rows.sort( ( a, b ) => a.layer.localeCompare( b.layer ) );
		await expect.poll( async () => sortedRows( await queryLayerRows( `_pageID=${ pageId }` ) ) )
			.toEqual( sortedRows( [ expectedLayerRow, expectedLinkRow ] ) );

		// =========================================================================
		// Step 3: Change one text layer through the page-owned editor (layer-only save)
		// =========================================================================
		await page.goto( `${ base }/index.php?${ new URLSearchParams( {
			title: 'Special:EditLayersPage',
			owner,
			revid: String( postTemplateRevId ),
			surface: 'presentation'
		} ) }` );

		await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length > 0 );

		// Use the actual text property and the same layer's eye button. The new
		// link-only rectangle can be first in the visual stacking order.
		const titleItem = page.locator( '.layer-item[data-layer-id="' + initialTextLayer.id + '"]' );
		await titleItem.locator( '.layer-grab-area' ).click();
		const updatedText = 'Cargo acceptance updated text';
		const textInput = page.locator( '.property-field' ).filter( {
			has: page.locator( 'label', { hasText: /^Text$/ } )
		} ).locator( 'input, textarea' );
		await expect( textInput ).toHaveValue( initialTextLayer.text );
		await textInput.fill( updatedText );
		await textInput.press( 'Tab' );
		await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].text ) )
			.toBe( updatedText );

		// Save via editor
		const step3SavePromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const step3SaveRes = await ( await step3SavePromise ).json();
		expect( step3SaveRes.layerspublish?.result ).toBe( 'Success' );
		const postEditTextRevId = step3SaveRes.layerspublish.revid;
		expect( postEditTextRevId ).toBeGreaterThan( postTemplateRevId );
		lastOwnedRevision = await confirm( postEditTextRevId );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );

		// Cargo row must update to new text and omit old text
		await expectSurface( updatedText );
		await expect.poll( async () => sortedRows( await queryLayerRows( `_pageID=${ pageId }` ) ) )
			.toEqual( sortedRows( [ {
				...expectedLayerRow,
				revision: String( postEditTextRevId ),
				text: updatedText
			}, {
				...expectedLinkRow,
				revision: String( postEditTextRevId )
			} ] ) );

		// =========================================================================
		// Step 4: Hide that layer and save: text must disappear from row
		// =========================================================================
		await titleItem.locator( '.layer-visibility' ).click();
		await expect.poll( () => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )[ 0 ].visible ) )
			.toBe( false );

		const step4SavePromise = page.waitForResponse( ( r ) => r.url().includes( 'api.php' ) &&
			( r.request().postData() || '' ).includes( 'action=layerspublish' ) );
		await page.locator( '.save-button' ).click();
		const step4SaveRes = await ( await step4SavePromise ).json();
		expect( step4SaveRes.layerspublish?.result ).toBe( 'Success' );
		const postHideRevId = step4SaveRes.layerspublish.revid;
		expect( postHideRevId ).toBeGreaterThan( postEditTextRevId );
		lastOwnedRevision = await confirm( postHideRevId );
		await page.waitForFunction( () => !window.layersEditorInstance.hasUnsavedChanges() );

		// Cargo row text must disappear
		await expectSurface( '' );
		await expect.poll( async () => queryLayerRows( `_pageID=${ pageId }` ) ).toEqual( [ {
			...expectedLinkRow,
			revision: String( postHideRevId )
		} ] );

		// =========================================================================
		// Step 5: Restore the previous layer-set version: Cargo rows must follow
		// =========================================================================
		await page.goto( `${ base }/index.php?${ new URLSearchParams( {
			title: 'Special:ViewLayersPage',
			owner,
			revid: String( postEditTextRevId ),
			surface: 'presentation'
		} ) }` );

		await expect( page.locator( '.ext-layers-historical-canvas' ) ).toBeVisible();
		const restoreBtn = page.getByRole( 'button', { name: 'Restore this version', exact: true } );
		await expect( restoreBtn ).toBeVisible();
		await expect( restoreBtn ).toContainText( 'Restore this version' );

		await Promise.all( [
			page.waitForNavigation(),
			restoreBtn.click()
		] );

		await page.waitForFunction( expected => window.mw?.config?.get( 'wgPageName' ) === expected, owner );
		const shownRevision = await page.evaluate( () => mw.config.get( 'wgRevisionId' ) );
		const restoredOwner = ( await api( { action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|comment|content', rvslots: '*' } ) ).query.pages[ 0 ].revisions[ 0 ];
		expect( restoredOwner.comment ).toContain( 'Welcome Slide' );
		expect( restoredOwner.comment.replace( /,/g, '' ) ).toContain( String( postEditTextRevId ) );
		expect( restoredOwner.slots.main.content ).toBe( ownerWithTemplateText );
		const beforeHide = ( await api( { action: 'layersread', owner, revid: postEditTextRevId } ) ).layersread;
		expect( JSON.parse( restoredOwner.slots.layers.content ) ).toEqual( beforeHide.snapshot );
		const restoredRevisionId = await confirm( shownRevision );
		lastOwnedRevision = restoredRevisionId;

		// Cargo rows must follow the restored layer set.
		await expectSurface( updatedText );
		await expect.poll( async () => sortedRows( await queryLayerRows( `_pageID=${ pageId }` ) ) )
			.toEqual( sortedRows( [ {
				...expectedLayerRow,
				revision: String( restoredRevisionId ),
				text: updatedText
			}, {
				...expectedLinkRow,
				revision: String( restoredRevisionId )
			} ] ) );

		// =========================================================================
		// Step 6: Put both templates on the isolation page (owns no layer sets): stores no rows
		// =========================================================================
		isolationWithTemplatesText = `${ initialIsoText }\n${ templates }`;
		// Arm cleanup before the write so an uncertain response is never ignored.
		templateAddedToIsolation = true;
		const isoAddRes = await api( {
			action: 'edit',
			title: isolationPageTitle,
			baserevid: String( lastIsolationRevision ),
			text: isolationWithTemplatesText,
			summary: 'J75: add cargo template to isolation page',
			token: csrfToken
		}, true );
		expect( isoAddRes.edit?.result ).toBe( 'Success' );
		templateAddedToIsolation = true;
		lastIsolationRevision = await confirm( isoAddRes.edit.newrevid, isolationPageTitle );

		// The isolation page owns no layer sets, so Cargo must store no rows for it.
		await expect.poll( async () => ( await queryCargo( `_pageID=${ isolationPageId }` ) ).length ).toBe( 0 );
		const step6Rows = await queryCargo( `_pageID=${ isolationPageId }` );
		expect( step6Rows ).toEqual( [] );
		expect( await queryLayerRows( `_pageID=${ isolationPageId }` ) ).toEqual( [] );

		// =========================================================================
		// Step 7: Remove template from both pages: both pages' rows must be gone.
		//         Restore owner with exact-base CAS cleanup; leave template & table.
		// =========================================================================
		// 7a. Remove from isolation page
		const isoCleanRes = await api( {
			action: 'edit',
			title: isolationPageTitle,
			baserevid: String( lastIsolationRevision ),
			text: initialIsoText,
			summary: 'J75 cleanup: restore isolation page',
			token: csrfToken
		}, true );
		expect( isoCleanRes.edit?.result ).toBe( 'Success' );
		templateAddedToIsolation = false;
		lastIsolationRevision = await confirm( isoCleanRes.edit.newrevid, isolationPageTitle );

		await expect.poll( async () => ( await queryCargo( `_pageID=${ isolationPageId }` ) ).length ).toBe( 0 );
		expect( await queryCargo( `_pageID=${ isolationPageId }` ) ).toEqual( [] );
		expect( await queryLayerRows( `_pageID=${ isolationPageId }` ) ).toEqual( [] );

		// 7b. Restore owner via exact-base CAS publication with baseline snapshot and text
		const latestOwnerQuery = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids'
		} );
		const latestOwnerRevId = latestOwnerQuery.query.pages[ 0 ].revisions[ 0 ].revid;
		expect( latestOwnerRevId ).toBe( lastOwnedRevision );

		const ownerCleanRes = await api( {
			action: 'layerspublish',
			owner,
			pageid: String( pageId ),
			baserevid: String( latestOwnerRevId ),
			data: JSON.stringify( initialSnapshot ),
			maintext: initialMainText,
			summary: 'J75 cleanup: restore automated owner state',
			token: csrfToken
		}, true );
		expect( ownerCleanRes.layerspublish?.result ).toBe( 'Success' );
		lastOwnedRevision = await confirm( ownerCleanRes.layerspublish.revid );

		// Both Cargo tables must be empty and the owner must exactly match its baseline.
		await expect.poll( async () => ( await queryCargo( `_pageID=${ pageId }` ) ).length ).toBe( 0 );
		expect( await queryCargo( `_pageID=${ pageId }` ) ).toEqual( [] );
		expect( await queryLayerRows( `_pageID=${ pageId }` ) ).toEqual( [] );
		const finalOwnerQuery = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids|content',
			rvslots: 'main'
		} );
		const finalOwnerRevision = finalOwnerQuery.query.pages[ 0 ].revisions[ 0 ];
		expect( finalOwnerRevision.revid ).toBe( lastOwnedRevision );
		expect( finalOwnerRevision.slots.main.content ).toBe( initialMainText );
		const finalOwnerLayers = await api( {
			action: 'layersread',
			owner,
			revid: String( finalOwnerRevision.revid )
		} );
		expect( finalOwnerLayers.layersread.snapshot ).toEqual( initialSnapshot );
		templateAddedToOwner = false;
	} finally {
		// Guaranteed cleanup if test aborted prematurely
		if ( templateAddedToIsolation ) {
			const isolationState = ( await api( {
				action: 'query',
				prop: 'revisions',
				titles: isolationPageTitle,
				rvprop: 'ids|content|user',
				rvslots: 'main'
			} ) ).query.pages[ 0 ];
			expect( Boolean( isolationState && isolationState.revisions ),
				'Isolation page became unavailable during Cargo acceptance cleanup' ).toBe( true );
			const currentIsolation = isolationState.revisions[ 0 ];
			const isolationIsUnchanged = Number( currentIsolation.revid ) === Number( initialIsoPage.revisions[ 0 ].revid ) &&
				currentIsolation.slots.main.content === initialIsoText;
			if ( !isolationIsUnchanged ) {
				expect( currentIsolation.revid === lastIsolationRevision && currentIsolation.user === username &&
					currentIsolation.slots.main.content === isolationWithTemplatesText,
				'Isolation page changed during Cargo acceptance; cleanup stopped to preserve intervening edits' )
					.toBe( true );
				const restoreIsolation = await api( {
					action: 'edit',
					title: isolationPageTitle,
					baserevid: String( currentIsolation.revid ),
					text: initialIsoText,
					summary: 'J75 cleanup: restore isolation page in finally',
					token: csrfToken
				}, true );
				expect( restoreIsolation.edit?.result, 'Cargo acceptance could not restore the isolation page' ).toBe( 'Success' );
				await confirm( restoreIsolation.edit.newrevid, isolationPageTitle );
			}
		}
		if ( templateAddedToOwner ) {
			const ownerState = ( await api( {
				action: 'query',
				prop: 'revisions',
				titles: owner,
				rvprop: 'ids|content|user',
				rvslots: 'main'
			} ) ).query.pages[ 0 ];
			expect( Boolean( ownerState && !ownerState.missing && ownerState.revisions ),
				'Owner page became unavailable during Cargo acceptance cleanup' ).toBe( true );
			const curRev = ownerState.revisions[ 0 ];
			const currentLayers = await api( {
				action: 'layersread',
				owner,
				revid: String( curRev.revid )
			} );
			const ownerIsUnchanged = Number( curRev.revid ) === Number( initialRevId ) &&
				curRev.slots.main.content === initialMainText &&
				JSON.stringify( currentLayers.layersread.snapshot ) === JSON.stringify( initialSnapshot );
			if ( !ownerIsUnchanged ) {
				expect( Number( curRev.revid ) === Number( lastOwnedRevision ) &&
					curRev.user === username &&
					( curRev.slots.main.content === initialMainText ||
						curRev.slots.main.content === ownerWithTemplateText ),
				'Owner page changed during Cargo acceptance; cleanup stopped to preserve intervening edits' )
					.toBe( true );
				const restoreOwner = await api( {
					action: 'layerspublish',
					owner,
					pageid: String( pageId ),
					baserevid: String( lastOwnedRevision ),
					data: JSON.stringify( initialSnapshot ),
					maintext: initialMainText,
					summary: 'J75 cleanup: restore automated owner state in finally',
					token: csrfToken
				}, true );
				expect( restoreOwner.layerspublish?.result, 'Cargo acceptance could not restore the original owner state' )
					.toBe( 'Success' );
				await confirm( restoreOwner.layerspublish.revid );
			}
			const restoredOwnerState = ( await api( {
				action: 'query',
				prop: 'revisions',
				titles: owner,
				rvprop: 'ids|content',
				rvslots: 'main'
			} ) ).query.pages[ 0 ].revisions[ 0 ];
			expect( restoredOwnerState.slots.main.content ).toBe( initialMainText );
			const restoredSnapshot = await api( {
				action: 'layersread',
				owner,
				revid: String( restoredOwnerState.revid )
			} );
			expect( restoredSnapshot.layersread.snapshot ).toEqual( initialSnapshot );
		}
	}
} );
