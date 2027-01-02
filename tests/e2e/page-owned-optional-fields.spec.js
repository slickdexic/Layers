/* eslint-env node */
/** FEAT-9, CARGO-2/4, HIST-6. See docs/M4_BROWSER_QUALIFICATION.md for the disposable fixture. */
'use strict';

const { test, expect } = require( '@playwright/test' );
const { setup, base, verifyFieldFixture } = require( './helpers/page-owned-fields' );
const { diagnoseFreshness } = require( './helpers/reader-freshness-diagnostics' );
const { hostedMode, hostedIdentity } = require( './helpers/hosted-provider-site' );
const { freshCargoRender } = require( './helpers/cargo-fresh-render' );
const { installFinalCanvasText } = require( './helpers/final-canvas-text' );

test.afterEach( verifyFieldFixture );

test.skip( !base || process.env.LAYERS_E2E_DISPOSABLE !== '1', 'Requires an isolated M4 field fixture' );
test.use( { viewport: { width: 1540, height: 1024 } } );

function observePrintFrame() {
	const append = Node.prototype.appendChild;
	Node.prototype.appendChild = function ( node ) {
		const result = append.call( this, node );
		if ( node.classList?.contains( 'layers-print-frame' ) ) {
			node.contentWindow.print = () => {
				window.printed = node.contentDocument.images.length;
			};
		}
		return result;
	};
}

test( 'Cargo gallery choices follow each row and keep live and revision fields separate', async ( { page }, testInfo ) => {
	test.skip( process.env.LAYERS_TEST_CARGO !== '1', 'Requires the M44Sop Cargo fixture' );
	const { api, token, owner, img, pdf, source, inlet, outlet, article, current, errors, open, place, publish, turn,
		allowanceWindow, savedReadAllowanceWindow, verifySavedReadCompletion } =
		await setup( page, { secondPdf: true } );
	test.setTimeout( 240000 );
	const batch = img.slice( 0, -4 );
	const readings = owner + ' readings';
	const store = ( file, set, value ) =>
		'{{M44Sop|Batch=' + batch + '|Photo=' + file + '|layerset=' + set + '|Reading=' + value + '}}';
	const rows = value => store( img, 'A', value ) + store( img, 'B', '26 psi' ) + store( pdf, 'Guide', '34 psi' ) + store( pdf, 'Manual', '45 psi' );
	const initial = ( await api( { action: 'edit', title: readings, createonly: 1, text: rows( '17 psi' ), token }, true ) ).edit;
	const where = "Batch='" + batch + "'";
	const cargo = async () => ( await api( { action: 'cargoquery', tables: 'M44Sop',
		fields: 'Photo,layerset,Reading', where, order_by: 'layerset' } ) ).cargoquery.map( row => row.title );
	const checkRows = async value => expect( await cargo() ).toEqual( [
		{ Photo: img, layerset: 'A', Reading: value }, { Photo: img, layerset: 'B', Reading: '26 psi' },
		{ Photo: pdf, layerset: 'Guide', Reading: '34 psi' }, { Photo: pdf, layerset: 'Manual', Reading: '45 psi' }
	] );
	await checkRows( '17 psi' );
	await open( 'A' );
	const a = await place( '12 bar' );
	await publish();
	await open( 'B' );
	const b = await place( '8 bar' );
	await publish();
	await allowanceWindow();
	await open( 'Guide', 1 );
	await place( '12 bar' );
	await turn( 2, [] );
	await place( '8 bar' );
	await publish();
	await allowanceWindow();
	await open( 'Manual', 1 );
	await place( '8 bar' );
	await turn( 2, [] );
	await place( '12 bar' );
	await publish();
	await allowanceWindow();
	await checkRows( '17 psi' );
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	const data = ( await api( { action: 'layersread', owner, revid: current() } ) ).layersread.snapshot;
	const mapping = batch + ' mapping';
	await api( { action: 'edit', title: 'Template:' + mapping, createonly: 1, token,
		text: '{{#layers_fields:{{{Target}}}|reading={{{Reading}}}}}' }, true );
	const query = '{{#cargo_query:tables=M44Sop|where=' + where;
	let maps = '';
	for ( const s of data.surfaces ) {
		maps += '{{' + mapping + '|Target=' + s.id + '|Reading=' + query +
			" AND layerset='" + s.label + "'|fields=Reading|no html}}}}\n";
		const { width, height } = s.canvas;
		const fontSize = Math.round( width / 13 );
		Object.assign( s.layers[ 0 ], { x: width * 0.24, y: height * 0.3, fontSize } );
		s.layers.push( { type: 'text', id: 'label' + s.id, x: width * 0.24, y: height * 0.65, fontSize, text: '{{reading}}' } );
	}
	const saved = ( await api( { action: 'layerspublish', owner, baserevid: current(),
		data: JSON.stringify( data ), token }, true ) ).layerspublish;
	const gallery = dir => '<div id="cards">' + query + '|fields=Photo,layerset|order by=layerset ' + dir +
		'|format=gallery|caption field=layerset|image width=240|image height=180}}</div>\n';
	const stock = '<span id="stock-reading">' + query + " AND layerset='A'|fields=Reading|no html}}</span>\n";
	const text = gallery( 'ASC' ) + stock + maps + source;
	const rev = ( await api( { action: 'edit', title: owner, text, baserevid: saved.revid, token }, true ) ).edit;
	await page.addInitScript( observePrintFrame );
	await page.addInitScript( installFinalCanvasText );
	await page.addInitScript( () => {
		const draw = CanvasRenderingContext2D.prototype.fillText;
		window.paints = [];
		CanvasRenderingContext2D.prototype.fillText = function ( value, ...args ) {
			const card = this.canvas.closest( '.gallerybox' );
			const zone = this.canvas.closest( '.layers-lightbox-overlay, #manual, #pump-in, #pump-out' );
			window.paints.push( [ ( card && 'card' + Array.from( document.querySelectorAll( '#cards .gallerybox' ) ).indexOf( card ) ) ||
				( zone ? zone.id || 'large' : 'other' ), value, this.canvas.width > this.canvas.height ] );
			return draw.call( this, value, ...args );
		};
	} );
	const labels = [ 'A', 'B', 'Guide', 'Manual' ];
	const verify = async ( url, order, value, id, actions = false ) => {
		const history = url.includes( 'oldid=' );
		const values = label => history ? '{{reading}}' :
			{ A: value, B: '26 psi', Guide: '34 psi', Manual: '45 psi' }[ label ];
		const pressure = ( label, second = false ) => [ 'A', 'Guide' ].includes( label ) !== second ? '12 bar' : '8 bar';
		const painted = async ( zone, label, second = false ) => {
			const expected = [ pressure( label, second ), values( label ) ].sort();
			await expect.poll( () => page.evaluate( name => {
				if ( name === 'large' ) {
					return [ ...new Set( window.paints.filter( pair => pair[ 0 ] === name ).map( pair => pair[ 1 ] ) ) ].sort();
				}
				const scope = name.startsWith( 'card' ) ?
					document.querySelectorAll( '#cards .gallerybox' )[ Number( name.slice( 4 ) ) ] : document.getElementById( name );
				return scope ? window.layersFinalCanvasText(
					'.layers-bound-file-view canvas.ext-layers-historical-canvas', scope ).sort() : [];
			}, zone ), { message: zone + ' ' + label + ' on ' + url } ).toEqual( expected );
		};
		const cards = page.locator( '#cards .gallerybox' );
		const read = async () => {
			const response = await page.goto( url );
			try {
				await expect( page.locator( '#stock-reading' ) ).toHaveText( history ? '51 psi' : value );
				await expect( cards ).toHaveCount( 4 );
				for ( const [ index, label ] of order.entries() ) {
					await cards.nth( index ).scrollIntoViewIfNeeded();
					await painted( 'card' + index, label );
				}
				for ( const [ name, label ] of [ [ 'pump-in', 'A' ], [ 'pump-out', 'B' ], [ 'manual', 'Guide' ] ] ) {
					await page.locator( '#' + name ).scrollIntoViewIfNeeded();
					await painted( name, label );
				}
				await expect( page.locator( '#backup .layers-bound-controls, #backup canvas' ) ).toHaveCount( 0 );
			} catch ( error ) {
				const target = data.surfaces.find( surface => surface.label === 'A' && surface.source.page === 1 );
				await diagnoseFreshness( page, response, { revisionId: history ? rev.newrevid : id,
					fields: [ { drawing: target.id, name: 'reading', value: history ? null : value } ] } );
				throw error;
			}
		};
		await read();
		if ( !actions ) {
			return;
		}
		await page.locator( '#cards' ).screenshot( { path: testInfo.outputPath( id + '-cards.png' ) } );
		for ( const [ index, label ] of order.entries() ) {
			const card = cards.nth( index );
			await card.locator( 'canvas' ).first().hover();
			await page.evaluate( () => { window.paints = []; } );
			await card.locator( '.layers-viewer-overlay-btn--view' ).click();
			await painted( 'large', label );
			if ( label.length > 1 ) {
				for ( const direction of [ 'next', 'prev' ] ) {
					const next = page.locator( '.layers-lightbox-page-' + direction );
					await expect( next ).toBeEnabled();
					// The current page can repaint while Playwright waits for the button to settle.
					await next.evaluate( button => {
						button.addEventListener( 'click', () => {
							window.paints = [];
						}, { once: true, capture: true } );
					} );
					await next.click();
					await painted( 'large', label, direction === 'next' );
				}
			}
			if ( label === 'A' || label === 'Guide' ) {
				for ( const mode of [ 'download', 'print' ] ) {
					await page.evaluate( () => { window.paints = []; window.printed = 0; } );
					const download = mode === 'download' ? page.waitForEvent( 'download' ) : null;
					await page.locator( '.layers-lightbox-' + mode ).click();
					const count = label === 'Guide' ? 2 : 1;
					if ( download ) {
						await ( await download ).saveAs( testInfo.outputPath( id + '-' + label + '.pdf' ) );
					} else {
						await page.waitForFunction( n => window.printed === n, count );
					}
					// Export may paint several passes. Page one is landscape and page two is portrait.
					const exported = await page.evaluate( () => window.paints.filter( row =>
						// PDF.js also draws individual glyphs from the original page.
						row[ 0 ] === 'other' && row[ 1 ].length > 1 ) );
					for ( const landscape of [ true, false ] ) {
						const words = exported.filter( row => row[ 2 ] === landscape ).map( row => row[ 1 ] );
						expect( [ ...new Set( words ) ].sort() ).toEqual( landscape || count === 2 ?
							[ landscape ? '12 bar' : '8 bar', values( label ) ].sort() : [] );
					}
				}
			}
			await page.locator( '.layers-lightbox-close' ).click();
			await expect( page.locator( '.layers-lightbox-overlay' ) ).toBeHidden();
			if ( !history ) {
				await card.locator( 'canvas' ).first().hover();
				await card.locator( '.layers-viewer-overlay-btn--edit' ).click();
				await page.waitForFunction( () => window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.ready );
				const params = new URL( page.url() ).searchParams;
				const target = data.surfaces.find( s => s.label === label && s.source.page === 1 );
				expect( params.get( 'surface' ) ).toBe( target.id );
				expect( params.get( 'revid' ) ).toBe( String( id ) );
				expect( params.get( 'owner' ) ).toBe( owner.replaceAll( ' ', '_' ) );
				const layers = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
				expect( layers[ 0 ].richText[ 0 ].fieldRef ).toBe( pressure( label ) === '12 bar' ? a : b );
				expect( layers[ 1 ].text ).toBe( '{{reading}}' );
				await read();
			}
		}
	};
	await freshCargoRender( api, owner, rev.newrevid );
	await verify( article, labels, '17 psi', rev.newrevid, true );
	await savedReadAllowanceWindow( 'current-gallery-actions', rev.newrevid );
	const desc = [ ...labels ].reverse();
	const update = ( await api( { action: 'edit', title: owner, token, baserevid: rev.newrevid,
		text: gallery( 'DESC' ) + stock + maps + source.replace( inlet + outlet, outlet + inlet ) }, true ) ).edit;
	await freshCargoRender( api, owner, update.newrevid );
	await verify( article, desc, '17 psi', update.newrevid );
	await savedReadAllowanceWindow( 'reordered-gallery', update.newrevid );
	await api( { action: 'edit', title: readings, token, baserevid: initial.newrevid, text: rows( '51 psi' ) }, true );
	await checkRows( '51 psi' );
	// The separate stock/native cache diagnostic retains the immediate stale response.
	// Qualify the fresh gallery explicitly after the native timestamp advances.
	await freshCargoRender( api, owner, update.newrevid );
	await verify( article, desc, '51 psi', update.newrevid, true );
	await testInfo.attach( 'retained-revision', { body: String( update.newrevid ), contentType: 'text/plain' } );
	await savedReadAllowanceWindow( 'current-report-actions', update.newrevid );
	await verify( article + '&oldid=' + rev.newrevid, labels, '', 'history', true );
	await verifySavedReadCompletion();
	await checkRows( '51 psi' );
	const final = ( await api( { action: 'layersread', owner, revid: update.newrevid } ) ).layersread.snapshot;
	expect( final.surfaces ).toEqual( data.surfaces );
	expect( errors ).toEqual( [] );
} );

test( 'Page Forms reorders live image and PDF fields without publishing draft values', async ( { page, browser }, testInfo ) => {
	test.skip( process.env.LAYERS_TEST_FORMS !== '1', 'Requires Page Forms on the disposable site' );
	const cargo = process.env.LAYERS_TEST_CARGO === '1';
	const { api, token, owner, img, source, article, current, errors, open, place, publish, turn, allowanceWindow } =
		await setup( page, { cargo } );
	test.setTimeout( 210000 );
	const seed = owner.split( ' ' )[ 0 ];
	const list = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'extensions' } ) ).query.extensions;
	expect( list.some( e => e.name === 'Cargo' ) ).toBe( cargo );
	expect( list.some( e => e.name === 'PageForms' || e.name === 'Page Forms' ) ).toBe( true );
	const checkRows = async ( left, right ) => {
		if ( cargo ) {
			const rows = ( await api( { action: 'cargoquery', tables: 'M44Sop', fields: 'Photo,layerset,Reading',
				where: "Batch='" + seed + "'", order_by: 'layerset' } ) ).cargoquery;
			expect( rows.map( row => row.title ) ).toEqual( [
				{ Photo: img, layerset: 'A', Reading: left }, { Photo: img, layerset: 'B', Reading: right }
			] );
		}
	};
	const fields = [ 'StepImage', 'StepKey', 'Station', 'set', 'Pressure' ];
	await api( { action: 'edit', title: 'Form:' + seed, createonly: 1, token,
		text: '<includeonly>{{{for template|' + seed + '}}}\n{{{field|Instances|holds template}}}\n{{{end template}}}\n' +
			'{{{for template|' + seed + ' step|multiple|embed in field=' + seed + '[Instances]}}}\n' +
			fields.map( f => f + ' {{{field|' + f + '|size=30}}}' ).join( '\n\n' ) +
			'\n{{{end template}}}\n{{{standard input|free text}}}\n{{{standard input|save}}} ' +
			'{{{standard input|preview}}} {{{standard input|cancel}}}</includeonly>' }, true );
	await checkRows( '12 bar', '8 bar' );
	await open( 'A' );
	await place( '12 bar' );
	await publish();
	await open( 'B' );
	await place( '8 bar' );
	await publish();
	await allowanceWindow();
	await open( 'Guide', 1 );
	await place( '12 bar' );
	await turn( 2, [] );
	await place( '8 bar' );
	const surfaces = await publish();
	await allowanceWindow();
	const rev = current();
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	const unchanged = async () => {
		const now = ( await api( { action: 'query', titles: owner, prop: 'revisions',
			rvprop: 'ids|content', rvslots: 'main' } ) ).query.pages[ 0 ].revisions[ 0 ];
		expect( now ).toMatchObject( { revid: rev, slots: { main: { content: source } } } );
		await checkRows( '12 bar', '8 bar' );
	};
	const paint = async p => {
		await p.addInitScript( installFinalCanvasText );
		await p.addInitScript( () => {
			const draw = CanvasRenderingContext2D.prototype.fillText;
			window.texts = {};
			CanvasRenderingContext2D.prototype.fillText = function ( word, ...args ) {
				const zone = this.canvas.closest( '#pump-in, #pump-out, #manual, .layers-lightbox-overlay' );
				if ( zone && ( word.endsWith( ' bar' ) || word === '—' ) ) {
					window.texts[ zone.id || 'large' ] = word;
				}
				return draw.call( this, word, ...args );
			};
		} );
	};
	const inlineValues = ( p, id ) => p.evaluate( key => window.layersFinalCanvasText(
		'#' + key + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' )
		.filter( word => word.endsWith( ' bar' ) || word === '—' ), id );
	const check = async ( p, left, right ) => {
		for ( const id of [ 'pump-in', 'pump-out', 'manual' ] ) {
			await p.locator( '#' + id ).scrollIntoViewIfNeeded();
			await expect.poll( () => inlineValues( p, id ) ).toEqual( [ id === 'pump-out' ? right : left ] );
		}
		await expect( p.locator( '#backup canvas, #backup .layers-bound-controls' ) ).toHaveCount( 0 );
	};
	const form = base + '/index.php?title=' + encodeURIComponent( 'Special:FormEdit/' + seed + '/' + owner );
	const edit = async () => {
		await page.goto( form );
		await page.waitForFunction( () => window.mw?.loader?.getState( 'ext.pageforms.main' ) === 'ready' );
		await expect( page.locator( '#pfForm [name="wpLayersPreviewBase"]' ) ).toHaveValue( String( rev ) );
		const rows = page.locator( '.multipleTemplateList > .multipleTemplateInstance:visible' );
		const pressure = rows.locator( 'input[name$="[Pressure]"]' );
		await expect( pressure.first() ).toHaveValue( '12 bar' );
		await pressure.first().fill( '19 bar' );
		await pressure.last().fill( '23 bar' );
		const first = await rows.first().boundingBox();
		await rows.last().locator( '.instanceRearranger' ).hover();
		await page.mouse.down();
		await page.mouse.move( first.x + 38, first.y + first.height * 0.75, { steps: 18 } );
		await page.mouse.move( first.x + 38, first.y + 40, { steps: 10 } );
		await page.mouse.up();
		await expect( pressure.first() ).toHaveValue( '23 bar' );
	};
	const submit = async control => Promise.all( [ page.waitForNavigation( { waitUntil: 'domcontentloaded' } ), control.click() ] );
	const preview = async () => submit( page.locator( '[name=wpPreview]:visible' ).first() );
	await paint( page );
	await edit();
	await preview();
	await expect( page.locator( '#wikiPreview' ) ).toBeVisible();
	await expect( page.locator( '#wikiPreview .layers-viewer-overlay-btn--edit' ) ).toHaveCount( 0 );
	await check( page, '19 bar', '23 bar' );
	await page.locator( '#wikiPreview' ).screenshot( { path: testInfo.outputPath( 'form.png' ) } );
	await page.locator( '#manual canvas' ).first().hover();
	await page.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
	await expect.poll( () => page.evaluate( () => window.texts.large ) ).toBe( '19 bar' );
	await page.locator( '.layers-lightbox-page-next' ).click();
	await expect.poll( () => page.evaluate( () => window.texts.large ) ).toBe( '23 bar' );
	await page.locator( '.layers-lightbox-close' ).click();
	await unchanged();
	const reader = await browser.newPage();
	try {
		await paint( reader );
		await reader.goto( article );
		await check( reader, '12 bar', '8 bar' );
		page.on( 'dialog', dialog => dialog.accept() );
		await submit( page.locator( '#pfForm' ).getByText( 'Cancel', { exact: true } ).first() );
		await unchanged();
		// An earlier form with no usable base cannot guess from the current revision.
		const plainPreview = async () => {
			await preview();
			await expect( page.locator( '#wikiPreview #manual img' ) ).toBeAttached();
			await expect( page.locator( '#wikiPreview canvas, #wikiPreview [data-layers-binding], ' +
				'#wikiPreview .layers-viewer-overlay-btn' ) ).toHaveCount( 0 );
			expect( await page.evaluate( () => !!window.mw.config.get( 'wgLayersFormPreview' ) ) ).toBe( false );
		};
		await edit();
		await page.locator( '#pfForm [name="wpLayersPreviewBase"]' ).evaluate( node => node.remove() );
		await plainPreview();
		await unchanged();
		// Removing Inlet in the draft must not bind the first PDF page to Outlet.
		await edit();
		const remove = page.locator( '.multipleTemplateList > .multipleTemplateInstance:visible' ).last();
		const removed = await remove.elementHandle();
		await remove.locator( '.instanceRemove a.removeButton' ).click();
		// Page Forms removes inputs only after its closing animation.
		await page.waitForFunction( node => !node.isConnected, removed );
		await preview();
		await expect( page.locator( '#wikiPreview #pump-in' ) ).toHaveCount( 0 );
		await page.locator( '#manual' ).scrollIntoViewIfNeeded();
		await expect.poll( () => inlineValues( page, 'manual' ) ).toEqual( [ '—' ] );
		await expect.poll( () => inlineValues( page, 'pump-out' ) ).toEqual( [ '23 bar' ] );
		await unchanged();
		await edit();
		await submit( page.locator( '[name=wpSave]:visible' ).first() );
		await check( page, '19 bar', '23 bar' );
		await checkRows( '19 bar', '23 bar' );
		const now = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) ).query.pages[ 0 ].revisions[ 0 ];
		expect( now.parentid ).toBe( rev );
		expect( ( await api( { action: 'layersread', owner, revid: now.revid } ) ).layersread.snapshot.surfaces ).toEqual( surfaces );
		await reader.goto( article );
		await check( reader, '19 bar', '23 bar' );
		await reader.goto( article + '&oldid=' + rev );
		await check( reader, '12 bar', '8 bar' );
		// Keep a real form open while another edit publishes a newer layer slot.
		await page.goto( form );
		await expect( page.locator( '#pfForm [name="wpLayersPreviewBase"]' ) ).toHaveValue( String( now.revid ) );
		const data = ( await api( { action: 'layersread', owner, revid: now.revid } ) ).layersread.snapshot;
		data.surfaces[ 0 ].layers[ 0 ].x += 15;
		const later = ( await api( { action: 'layerspublish', owner, baserevid: now.revid,
			data: JSON.stringify( data ), token }, true ) ).layerspublish;
		expect( later.revid ).toBeGreaterThan( now.revid );
		await plainPreview();
		await checkRows( '19 bar', '23 bar' );
		expect( ( await api( { action: 'layersread', owner, revid: later.revid } ) ).layersread.snapshot.surfaces ).toEqual( data.surfaces );
		expect( errors ).toEqual( [] );
	} finally {
		await reader.close();
	}
} );

test( 'retained gallery owner after Cargo removal keeps only native fields and unresolved tokens', async ( { page }, testInfo ) => {
	test.setTimeout( 120000 );
	const revision = process.env.LAYERS_TEST_RETAINED_REVISION;
	test.skip( !revision, 'Requires the retained synthetic SOP from the gallery case' );
	expect( base ).toMatch( /^http:\/\/localhost:8080\/layers_m44_[a-z0-9_]+$/ );
	expect( revision ).toMatch( /^[1-9][0-9]*$/ );
	if ( hostedMode() ) {
		await hostedIdentity( page.request, base, process.env.LAYERS_FIELD_TEST_LANE );
		expect( process.env.LAYERS_FIELD_TEST_LANE ).toBe( 'both' );
	}
	const response = await page.request.get( base + '/api.php', {
		params: { action: 'query', format: 'json', formatversion: 2, meta: 'siteinfo', siprop: 'extensions',
			revids: revision, prop: 'revisions|info', rvprop: 'ids' }, maxRedirects: 0
	} );
	const { query } = await response.json();
	expect( query.extensions.map( entry => entry.name ) ).not.toContain( 'Cargo' );
	const owner = query.pages[ 0 ];
	expect( owner.title ).toMatch( /^LayersM44[a-f0-9]{12} SOP$/ );
	expect( owner.lastrevid ).toBe( Number( revision ) );
	const article = base + '/index.php?title=' + encodeURIComponent( owner.title );
	await page.addInitScript( observePrintFrame );
	await page.addInitScript( installFinalCanvasText );
	await page.addInitScript( () => {
		window.values = {};
		window.outputs = [];
		const paint = CanvasRenderingContext2D.prototype.fillText;
		CanvasRenderingContext2D.prototype.fillText = function ( text, ...args ) {
			const zone = this.canvas.closest( '#pump-in,#pump-out,#manual,.layers-lightbox-overlay' );
			if ( zone ) {
				( window.values[ zone.id || 'large' ] ??= [] ).push( text );
			}
			if ( !zone && text.length > 1 ) {
				window.outputs.push( [ this.canvas.width > this.canvas.height, text ] );
			}
			return paint.call( this, text, ...args );
		};
	} );
	// Keep going after a stale hit so the fresh and historical cases can diagnose it independently.
	for ( const phase of [ 'first', 'repeat', 'fresh', 'history' ] ) {
		if ( phase === 'fresh' ) {
			const purge = await page.request.post( base + '/api.php', { maxRedirects: 0,
				form: { action: 'purge', titles: owner.title, format: 'json' } } );
			expect( ( await purge.json() ).purge[ 0 ] ).toHaveProperty( 'purged' );
		}
		await page.goto( article + ( phase === 'history' ? '&oldid=' + owner.revisions[ 0 ].parentid : '' ) );
		for ( const id of [ 'pump-in', 'pump-out', 'manual' ] ) {
			await page.locator( '#' + id ).scrollIntoViewIfNeeded();
			await page.waitForFunction( key => window.layersFinalCanvasText(
				'#' + key + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' ).length >= 2, id );
		}
		await page.locator( '#manual canvas' ).first().hover();
		await page.locator( '#manual .layers-viewer-overlay-btn--view' ).click();
		await page.waitForFunction( () => window.values.large?.length >= 2 );
		const paints = await page.evaluate( () => {
			const entries = [ 'pump-in', 'pump-out', 'manual' ].map( id => [ id, window.layersFinalCanvasText(
				'#' + id + ' .layers-bound-file-view canvas.ext-layers-historical-canvas' ).sort() ] );
			entries.push( [ 'large', [ ...new Set( window.values.large ) ].sort() ] );
			return Object.fromEntries( entries );
		} );
		const inlet = [ '12 bar', '{{reading}}' ];
		expect.soft( paints, phase ).toEqual( {
			'pump-in': inlet, 'pump-out': [ '8 bar', '{{reading}}' ], manual: inlet, large: inlet
		} );
		const map = await page.evaluate( () => JSON.stringify( window.mw.config.get( 'wgLayersDrawingFields' ) || {} ) );
		expect( map ).not.toMatch( /cargo_query|M44Sop| psi/i );
		if ( phase === 'first' || phase === 'history' ) {
			await page.locator( '.layers-lightbox-page-next' ).click();
			await expect.poll( () => page.evaluate( () => window.values.large ) ).toContain( '8 bar' );
			for ( const mode of [ 'download', 'print' ] ) {
				await page.evaluate( () => { window.outputs = []; window.printed = 0; } );
				const download = mode === 'download' ? page.waitForEvent( 'download' ) : null;
				await page.locator( '.layers-lightbox-' + mode ).click();
				if ( download ) {
					await ( await download ).saveAs( testInfo.outputPath( phase + '-disabled.pdf' ) );
				} else {
					await page.waitForFunction( () => window.printed === 2 );
				}
				const exports = await page.evaluate( () => window.outputs );
				for ( const landscape of [ true, false ] ) {
					const words = exports.filter( row => row[ 0 ] === landscape ).map( row => row[ 1 ] );
					expect( [ ...new Set( words ) ].sort(), phase + ' ' + mode + JSON.stringify( exports ) ).toEqual( [ landscape ? '12 bar' : '8 bar', '{{reading}}' ] );
				}
			}
		}
	}
} );

test( 'a removed Cargo row, explicit blank and unknown token remain distinct on a fresh render', async ( { page } ) => {
	test.skip( process.env.LAYERS_TEST_CARGO !== '1', 'Requires the M44Sop Cargo fixture' );
	const { api, owner, current, article, token, img, source, open, place, publish } = await setup( page );
	const title = owner + ' input';
	const batch = img.slice( 0, -4 );
	const row = value => '{{M44Sop|Batch=' + batch + '|Photo=' + img + '|layerset=A|Reading=' + value + '}}';
	const original = ( await api( { action: 'edit', title, token, createonly: 1, text: row( '17 psi' ) }, true ) ).edit;
	await open( 'A' );
	await place( '12 bar' );
	await publish();
	await page.waitForFunction( () => !window.layersEditorInstance?.apiManager?.pageOwnedDrafts?.saving );
	const data = ( await api( { action: 'layersread', owner, revid: current() } ) ).layersread.snapshot;
	const surface = data.surfaces[ 0 ];
	surface.layers.push( { id: 'reading', type: 'text', x: 40, y: 320, fontSize: 21,
		text: 'Meter [{{reading}}] blank [{{blank}}] unknown [{{unknown}}]' } );
	const saved = ( await api( { action: 'layerspublish', owner, token, baserevid: current(),
		data: JSON.stringify( data ) }, true ) ).layerspublish;
	// The template author supplies a default for an empty result. A literal blank is deliberate.
	const where = "Batch='" + batch + "'";
	const stock = '{{#cargo_query:tables=M44Sop|where=' + where + '|fields=Reading|no html|default=No row}}';
	const text = source + '\n<span id="stock-reading">' + stock + '</span>\n{{#layers_fields:' + surface.id +
		'|reading=' + stock + '|blank=}}';
	const layerRevision = ( await api( { action: 'edit', title: owner, token, baserevid: saved.revid, text }, true ) ).edit;
	await page.addInitScript( installFinalCanvasText );
	const check = async value => {
		const result = await api( { action: 'cargoquery', tables: 'M44Sop', where, fields: 'Reading' } );
		expect( result.cargoquery.map( entry => entry.title.Reading ) ).toEqual( value ? [ value ] : [] );
		const expected = 'Meter [' + ( value || 'No row' ) + '] blank [] unknown [{{unknown}}]';
		// A fresh native parse must cross the actual second-resolution cache boundary.
		await freshCargoRender( api, owner, layerRevision.newrevid );
		const response = await page.goto( article );
		expect( response?.ok(), 'Fresh native reader navigation' ).toBe( true );
		// Distinguish the server-generated native field tuple from the actual reader paint.
		try {
			await expect( page.locator( '#stock-reading' ) ).toHaveText( value || 'No row' );
			await expect.poll( () => page.evaluate( ( { id, revision, value, painted } ) => {
				const entries = Object.keys( window.mw?.config?.get( 'wgLayersDrawingFields' ) || {} ).flatMap( key => {
					try {
						const parts = JSON.parse( key );
						return Array.isArray( parts ) && parts[ 0 ] === id ? [ parts ] : [];
					} catch { return []; }
				} );
				const reading = entries.filter( entry => entry[ 1 ] === 'reading' );
				const blank = entries.filter( entry => entry[ 1 ] === 'blank' );
				const words = window.layersFinalCanvasText( '#pump-in .layers-bound-file-view canvas.ext-layers-historical-canvas' ).sort();
				return { currentRevision: window.mw?.config?.get( 'wgRevisionId' ) === revision,
					reading: reading.length === 1 && reading[ 0 ][ 2 ] === value,
					blank: blank.length === 1 && blank[ 0 ][ 2 ] === '',
					unknownAbsent: !entries.some( entry => entry[ 1 ] === 'unknown' ),
					paint: words.length === 2 && words[ 0 ] === '12 bar' && words[ 1 ] === painted };
			}, { id: surface.id, revision: layerRevision.newrevid, value: value || 'No row', painted: expected } ),
			{ message: 'Native field configuration and actual reader paint' } ).toEqual( {
				currentRevision: true, reading: true, blank: true, unknownAbsent: true, paint: true
			} );
		} catch ( error ) {
			await diagnoseFreshness( page, response, { revisionId: layerRevision.newrevid,
				fields: [ { drawing: surface.id, name: 'reading', value: value || 'No row' },
					{ drawing: surface.id, name: 'blank', value: '' }, { drawing: surface.id, name: 'unknown', value: null } ] } );
			throw error;
		}
	};
	await check( '17 psi' );
	const removed = ( await api( { action: 'edit', title, token, baserevid: original.newrevid, text: 'No stored row' }, true ) ).edit;
	await check( null );
	await api( { action: 'edit', title, token, baserevid: removed.newrevid, text: row( '51 psi' ) }, true );
	await check( '51 psi' );
	const final = ( await api( { action: 'layersread', owner, revid: layerRevision.newrevid } ) ).layersread.snapshot;
	expect( final.surfaces ).toEqual( data.surfaces );
} );
