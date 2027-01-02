/* eslint-env node */
/** FEAT-9, UI-3, TYPES-2/4, HIST-6. Use only a disposable local test wiki. */
'use strict';

const { test, expect } = require( '@playwright/test' );
const { randomBytes } = require( 'crypto' );
const { performance } = require( 'node:perf_hooks' );
const { makePng, generateMultipagePdf } = require( '../fixtures/seed-migration-fixtures' );
const { openMediaCreation, mediaCreationImage, scrollCreationImage } = require( './creation-overlay' );
const { diagnoseNativeMediaAdmission } = require( './native-media-admission-diagnostics' );
const { hostedMode, hostedIdentity, verifyRights, mediaWitness, ownerWitness, hash } = require( './hosted-provider-site' );
const { remainingQuietTime, recordQuietDeadline, publicationQuietTime,
	savedDeliveryQuietTime, matchesSavedGalleryArticle } = require( './hosted-provider-quiet' );
const { providerRateTraffic } = require( './hosted-provider-rate-traffic' );
const activeHosted = new WeakMap();

const base = process.env.LAYERS_FIELD_TEST_SERVER;
function fixtureJson( response, method, action ) {
	const requestLabel = `Fixture API ${method} ${action}, HTTP ${response.status()}`;
	const contentType = ( response.headers()[ 'content-type' ] || '' ).split( ';' )[ 0 ].trim().toLowerCase();
	expect( response.ok(), requestLabel ).toBe( true );
	expect( contentType === 'application/json', requestLabel + ' returned JSON' ).toBe( true );
	return response.json();
}

async function setup( page, { slide = false, equal = false, history = false, secondPdf = false, cargo = false } = {} ) {
	test.setTimeout( 120000 );
	page.setDefaultTimeout( 20000 );
	expect( process.env.LAYERS_E2E_DISPOSABLE ).toBe( '1' );
	expect( base ).toMatch( /^http:\/\/localhost:8080\/layers_m44_[a-z0-9_]+$/ );
	const hosted = hostedMode();
	const lane = process.env.LAYERS_FIELD_TEST_LANE;
	const identity = hosted ? await hostedIdentity( page.request, base, lane ) : null;
	if ( hosted && lane !== 'rate' ) {
		// The real one-minute render allowance is per-user and per-address.
		// Do not let a preceding independent synthetic case consume this case's allowance.
		const waiting = remainingQuietTime( identity, lane );
		if ( waiting ) {
			test.setTimeout( 120000 + waiting );
			await page.waitForTimeout( waiting );
		}
	}
	const api = async ( args, post = false ) => {
		const params = { ...args, format: 'json', formatversion: '2' };
		const response = post ?
			await page.request.post( base + '/api.php', { form: params, maxRedirects: 0 } ) :
			await page.request.get( base + '/api.php', { params, maxRedirects: 0 } );
		const result = await fixtureJson( response, post ? 'POST' : 'GET', args.action );
		expect( result.error ).toBeUndefined();
		return result;
	};
	const site = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
	expect( site.general.scriptpath ).toBe( new URL( base ).pathname );
	expect( site.extensions.map( ( ext ) => ext.name ) ).toContain( 'Layers' );
	const login = await api( { action: 'query', meta: 'tokens', type: 'login' } );
	const signedIn = await api( { action: 'login', lgtoken: login.query.tokens.logintoken,
		lgname: process.env.LAYERS_FIELD_TEST_USER, lgpassword: process.env.LAYERS_FIELD_TEST_PASSWORD }, true );
	expect( signedIn.login.result ).toBe( 'Success' );
	if ( hosted ) {
		const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
		expect( user.name ).toBe( process.env.LAYERS_FIELD_TEST_USER );
		verifyRights( user, [ 'read', 'edit', 'createpage', 'upload', 'editlayers' ], [ 'noratelimit', 'layers-admin', 'deleterevision' ] );
	}
	const token = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
	const seed = 'LayersM44' + randomBytes( 6 ).toString( 'hex' );
	const owner = seed + ' SOP';
	const img = seed + '.png';
	const pdf = seed + 'Guide.pdf';
	const otherImg = seed + 'Outlet.png';
	const row = seed + ' step';
	const media = [];
	const upload = async ( filename, mimeType, buffer ) => {
		if ( hosted ) {
			expect( ( await api( { action: 'query', titles: 'File:' + filename } ) ).query.pages[ 0 ].missing ).toBe( true );
		}
		const response = await page.request.post( base + '/api.php', {
			multipart: { action: 'upload', format: 'json', filename, token, file: { name: filename, mimeType, buffer } },
			maxRedirects: 0
		} );
		const result = await fixtureJson( response, 'POST', 'upload' );
		expect( result.upload?.result, JSON.stringify( result.upload?.warnings || result.error ) ).toBe( 'Success' );
		if ( hosted ) {
			const witness = await mediaWitness( api, base, filename );
			expect( witness.versions ).toHaveLength( 1 );
			expect( witness.versions[ 0 ].sha256 ).toBe( hash( buffer ) );
			expect( witness.versions[ 0 ].info.mime ).toBe( mimeType );
			media.push( witness );
		}
	};
	// Generate unique upload bytes on retries without suppressing MediaWiki warnings.
	const rgb = Array.from( randomBytes( 3 ), ( n ) => 160 + ( n % 96 ) );
	await upload( img, 'image/png', makePng( 800, 600, ...rgb ) );
	await upload( pdf, 'application/pdf', generateMultipagePdf( [
		{ width: 800, height: 600, label: 'Inlet ' + seed }, { width: 600, height: 800, label: 'Outlet ' + seed }
	] ) );
	const create = ( title, text ) => api( { action: 'edit', token, title, text, createonly: 1 }, true );
	await create( 'Template:' + row, '<div id="pump-{{{StepKey}}}">{{{Station}}} ' +
		'[[File:{{{StepImage}}}|320px|link=|layerset={{{set}}}]]</div>' +
		( cargo ? '<includeonly>{{M44Sop|Batch=' + seed + '|Photo={{{StepImage}}}|layerset={{{set}}}|Reading={{{Pressure}}}}}</includeonly>' : '' ) );
	await create( 'Template:' + seed, '{{{Instances|}}}' );
	const step = '{{' + row + '|StepImage=' + img;
	const inlet = step + '|StepKey=in|set=A|Station=Inlet|Pressure=12 bar}}';
	const outlet = step + '|StepKey=out|set=B|Station=Outlet|Pressure=' + ( equal ? '12 bar' : '8 bar' ) + '}}';
	if ( history ) {
		await upload( otherImg, 'image/png', makePng( 800, 600, rgb[ 0 ] - 128, rgb[ 1 ], rgb[ 2 ] ) );
		await create( 'Template:' + seed + ' panel', '<div id="panel-{{{Station}}}">{{#Slide:{{{Station}}}|layerset=A}}</div>' );
	}
	const source = ( secondPdf ? '[[File:' + pdf + '|200px|page=1|layerset=Manual]]\n' : '' ) +
		'{{' + seed + '|Instances=' + inlet +
		( history ? outlet.replace( img, otherImg ).replace( 'set=B', 'set=A' ) : outlet ) + '}}\n' +
		'<div id="manual">[[File:' + pdf + '|320px|page=1|layerset=' + ( history ? 'A' : 'Guide' ) + ']]</div>\n' +
		'<div id="backup">[[File:' + pdf + '|100px|page=2|link=]]</div>\n' +
		'<div id="preview">[[File:' + img + '|130px|layerset=Preview|noedit]]</div>' +
		( history ? '\n{{' + seed + ' panel|Station=Inlet}}\n{{' + seed + ' panel|Station=Outlet}}' :
			( slide ? '\n<div id="panel">{{#Slide:Station}}</div>' : '' ) );
	const initial = ( await create( owner, source ) ).edit;
	const pageId = initial.pageid;
	let revid = initial.newrevid;
	let rateTraffic = null;
	if ( hosted ) {
		const original = await ownerWitness( api, owner );
		expect( original.pageId ).toBe( pageId );
		expect( original.revisions ).toHaveLength( 1 );
		expect( original.latest.revid ).toBe( revid );
		expect( original.latest.slots.main.content ).toBe( source );
		rateTraffic = lane === 'rate' ? null : providerRateTraffic( page, base, identity, lane, owner );
		activeHosted.set( page, { api, identity, lane, original, media, owner, pdf, rateTraffic } );
	}
	const article = base + '/index.php?title=' + encodeURIComponent( owner );
	const button = ( name ) => page.getByRole( 'button', { name, exact: true } ).first();
	const picker = page.locator( '.layers-field-picker' );
	const search = picker.getByRole( 'searchbox' );
	const errors = [];
	let confirmedPublication = null, previousWindowRevision = 0;
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	const open = async ( label, pdfPage, image = img ) => {
		const navigation = await page.goto( article );
		try {
			const preview = await mediaCreationImage( page.locator( '#preview' ),
				{ pageId, revid, file: img, label: 'Preview' } );
			await expect( preview ).toHaveAttribute( 'data-layers-noedit', '1' );
			await scrollCreationImage( preview );
			await expect( page.locator( '#preview .layers-viewer-overlay-btn--view' ) ).toBeAttached();
		} catch ( error ) {
			if ( hosted && identity.parser === 'parsoid' ) {
				await diagnoseNativeMediaAdmission( page, navigation, { identity, lane, owner, pageId, revision: revid, media,
					targets: [ { id: 'pump-in', file: img, page: 1, label: 'A' },
						{ id: 'pump-out', file: history ? otherImg : img, page: 1, label: history ? 'A' : 'B' },
						{ id: 'manual', file: pdf, page: 1, label: history ? 'A' : 'Guide' },
						{ id: 'backup', file: pdf, page: 2, label: null },
						{ id: 'preview', file: img, page: 1, label: 'Preview' } ] } );
			}
			throw error;
		}
		await expect( page.locator( '#preview .layers-viewer-overlay-btn--edit, #backup .layers-bound-controls' ) ).toHaveCount( 0 );
		await openMediaCreation( page, { pageId, revid, file: pdfPage ? pdf : image, label, pdfPage } );
		await page.waitForFunction( () => {
			const editor = window.layersEditorInstance;
			return editor?.canvasManager?.canvas && !editor.stateManager.get( 'isLoading' ) && !editor.pendingPdfPage;
		} );
	};
	const place = async ( value, touch = false, top = 0.35, station ) => {
		const use = ( control, options ) => touch ? control.tap( options ) : control.click( options );
		await use( button( 'Insert Field' ) );
		await expect( search ).toBeFocused();
		await search.fill( value );
		await expect( picker.locator( 'option' ) ).toHaveCount( station ? 2 : 1 );
		if ( station ) {
			const group = picker.getByRole( 'group', { name: new RegExp( station ) } );
			const option = group.locator( 'option' );
			await expect( option ).toHaveCount( 1 );
			await picker.locator( 'select' ).selectOption( await option.getAttribute( 'value' ) );
		}
		const ref = await picker.locator( 'select' ).inputValue();
		await use( picker.getByRole( 'button', { name: 'Insert', exact: true } ) );
		const target = page.locator( '.layers-field-place' );
		await expect( target ).toBeVisible();
		const rect = await target.boundingBox();
		await use( target, { position: { x: Math.floor( rect.width * 0.3 ), y: Math.floor( rect.height * top ) } } );
		await expect( page.locator( '.layers-field-info' ).getByText( value, { exact: true } ) ).toBeVisible();
		return ref;
	};
	const publish = async () => {
		// A refused PDF check stops Save before a publication request exists.
		const response = page.waitForResponse( async r => {
			const data = r.request().postData();
			return data?.includes( 'layerspublish' ) ||
				( data?.includes( 'layerspdfcreationread' ) && Boolean( ( await r.json() ).error ) );
		} );
		await button( 'Save' ).click();
		const body = await ( await response ).json();
		expect( body.error, 'Save or prerequisite refused' ).toBeUndefined();
		const result = body.layerspublish;
		expect( result.result ).toBe( 'Success' );
		const record = ( await api( { action: 'query', titles: owner, prop: 'revisions',
			rvprop: 'ids|content', rvslots: 'main' } ) ).query.pages[ 0 ].revisions[ 0 ];
		expect( record.parentid ).toBe( revid );
		expect( record.revid ).toBe( result.revid );
		expect( record.slots.main.content ).toBe( source );
		revid = record.revid;
		const surfaces = ( await api( { action: 'layersread', owner, revid } ) ).layersread.snapshot.surfaces;
		confirmedPublication = revid;
		return surfaces;
	};
	const allowanceWindow = async () => {
		if ( !hosted || identity.parser !== 'parsoid' || lane === 'rate' ) { return; }
		// Finish the previous independent authoring session before starting a new allowance.
		await page.waitForFunction( revision => {
			try {
				const manager = window.layersEditorInstance?.apiManager, bridge = manager?.pageOwnedBridge;
				return manager?.pageOwnedDrafts?.ready === true && !manager.pageOwnedDrafts.saving &&
					!manager.pageOwnedCreation?.operation && !bridge?.saving && bridge?.session.getDraft().baseRevisionId === revision;
			} catch { return false; }
		}, revid );
		const waiting = publicationQuietTime( identity, lane, revid, confirmedPublication, previousWindowRevision );
		previousWindowRevision = revid;
		test.setTimeout( test.info().timeout + waiting + 1000 );
		await page.waitForTimeout( waiting + 100 );
		expect( remainingQuietTime( identity, lane ), 'Real native allowance window expired' ).toBe( 0 );
	};
	let previousSavedReadStage = null;
	const savedReadState = async () => {
		await expect.poll( () => rateTraffic.savedDeliveryState().pending, { timeout: 20000 } ).toBe( 0 );
		const state = rateTraffic.savedDeliveryState();
		expect( state.refused, 'An actual saved-source rate refusal must fail this ordinary gallery stage' ).toBe( 0 );
		expect( state.dropped, 'Complete passive saved-source request evidence' ).toBe( 0 );
		expect( state.pending ).toBe( 0 );
		return state;
	};
	const savedReadHead = async revision => {
		expect( matchesSavedGalleryArticle( page.url(), base, owner ), 'Exact native current gallery article' ).toBe( true );
		await expect( page.locator( '.layers-lightbox-overlay, .layers-print-frame' ) ).toHaveCount( 0 );
		await expect.poll( () => page.evaluate( () => ( {
			owner: window.mw?.config?.get( 'wgPageName' ), pageId: window.mw?.config?.get( 'wgArticleId' ),
			revision: window.mw?.config?.get( 'wgRevisionId' ), latest: window.mw?.config?.get( 'wgCurRevisionId' ),
			action: window.mw?.config?.get( 'wgAction' )
		} ) ) ).toEqual( { owner: owner.replaceAll( ' ', '_' ), pageId, revision, latest: revision, action: 'view' } );
		expect( await hostedIdentity( page.request, base, lane ) ).toEqual( identity );
		const native = ( await api( { action: 'query', titles: owner, prop: 'revisions', rvprop: 'ids' } ) ).query.pages[ 0 ];
		expect( native.pageid ).toBe( pageId );
		expect( native.title.replaceAll( ' ', '_' ) ).toBe( owner.replaceAll( ' ', '_' ) );
		expect( native.revisions[ 0 ].revid ).toBe( revision );
		return native.revisions[ 0 ].revid;
	};
	const savedReadAllowanceWindow = async ( stage, revision ) => {
		if ( !hosted || identity.parser !== 'parsoid' ) { return; }
		expect( secondPdf && [ 'both', 'cargoonly' ].includes( lane ) && Boolean( rateTraffic ) ).toBe( true );
		const confirmedRevision = await savedReadHead( revision );
		const before = await savedReadState();
		expect( before.issued ).toBeGreaterThan( previousSavedReadStage?.issued || 0 );
		const waiting = savedDeliveryQuietTime( identity, lane, stage, revision, confirmedRevision, previousSavedReadStage );
		expect( waiting ).toBeGreaterThanOrEqual( 60000 );
		test.setTimeout( test.info().timeout + waiting + 1000 );
		const started = performance.now();
		await page.waitForTimeout( waiting + 100 );
		const elapsed = Math.floor( performance.now() - started );
		expect( elapsed ).toBeGreaterThanOrEqual( waiting );
		expect( remainingQuietTime( identity, lane ), 'Real native saved-delivery allowance window expired' ).toBe( 0 );
		await savedReadHead( revision );
		const after = await savedReadState();
		expect( after ).toEqual( before );
		previousSavedReadStage = { stage, revision, issued: after.issued };
		await test.info().attach( 'hosted-provider-saved-read-window', { contentType: 'application/json', body: JSON.stringify( {
			stage, pageId, revision, nativeHeadExact: true, waiting, elapsed, before, after
		} ) } );
	};
	const verifySavedReadCompletion = async () => {
		if ( !hosted || identity.parser !== 'parsoid' ) { return; }
		expect( previousSavedReadStage?.stage ).toBe( 'current-report-actions' );
		const state = await savedReadState();
		expect( state.issued ).toBeGreaterThan( previousSavedReadStage.issued );
	};
	const turn = async ( number, expected ) => {
		const button = page.locator( number === 2 ? '.page-next-button' : '.page-prev-button' );
		await expect( button ).toBeEnabled();
		// Creation revalidates the requested page. Report a refused read directly.
		const response = page.waitForResponse( r => r.url().includes( '/api.php' ) &&
			new URLSearchParams( r.request().postData() || '' ).get( 'action' ) === 'layerspdfcreationread' );
		await button.click();
		const result = await ( await response ).json();
		expect( result.error?.code, 'PDF creation read on turn to page ' + number ).toBeUndefined();
		await page.waitForFunction( ( n ) => {
			const e = window.layersEditorInstance;
			return e.page === n && !e.pendingPdfPage && !e.stateManager.get( 'isLoading' );
		}, number );
		await expect( page.locator( '.layers-field-info' ) ).toHaveCount( 0 );
		const fields = await page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' )
			.map( ( layer ) => layer.richText[ 0 ].fieldRef ) );
		expect( fields ).toEqual( expected );
	};

	return { api, token, owner, pageId, img, otherImg, pdf, source, inlet, outlet, article, current: () => revid,
		button, picker, search, errors, open, place, publish, turn, allowanceWindow, savedReadAllowanceWindow, verifySavedReadCompletion };
}

// Every successful synthetic field case has an independent server readback. Do
// not run cleanup against an unconfirmed result or obscure a primary failure.
async function verifyFieldFixture( { page }, testInfo ) {
	const record = activeHosted.get( page );
	if ( !record ) { return; }
	activeHosted.delete( page );
	const { api, identity, lane, original, media, owner, pdf, rateTraffic } = record;
	try {
		if ( rateTraffic ) {
			try {
				await testInfo.attach( 'hosted-provider-rate-traffic', { contentType: 'application/json',
					body: JSON.stringify( await rateTraffic.finish() ) } );
			} catch { /* The passive witness must not obscure the selected test result. */ }
		}
		if ( testInfo.status !== 'passed' ) { return; }
		expect( await hostedIdentity( page.request, base, lane ) ).toEqual( identity );
		const final = await ownerWitness( api, owner );
		expect( final.pageId ).toBe( original.pageId );
		expect( final.revisions[ final.revisions.length - 1 ] ).toEqual( original.revisions[ 0 ] );
		expect( final.revisions.every( revision => revision.user === process.env.LAYERS_FIELD_TEST_USER ) ).toBe( true );
		const saved = ( await api( { action: 'layersread', owner, revid: final.latest.revid } ) ).layersread;
		expect( saved.snapshot ).toEqual( JSON.parse( final.latest.slots.layers.content ) );
		const finalMedia = [];
		for ( const originalFile of media ) {
			const current = await mediaWitness( api, base, originalFile.filename );
			expect( current.pageId ).toBe( originalFile.pageId );
			if ( lane === 'archive' && originalFile.filename === pdf ) {
				expect( current.versions ).toHaveLength( 2 );
				expect( current.versions[ 1 ].sha256 ).toBe( originalFile.versions[ 0 ].sha256 );
				expect( current.versions[ 1 ].info.timestamp ).toBe( originalFile.versions[ 0 ].info.timestamp );
				expect( current.versions[ 0 ].sha256 ).not.toBe( current.versions[ 1 ].sha256 );
			} else { expect( current ).toEqual( originalFile ); }
			finalMedia.push( current );
		}
		await testInfo.attach( 'hosted-field-readback', { contentType: 'application/json', body: JSON.stringify( {
			identity, owner, pageId: final.pageId, initialRevision: original.latest.revid, finalRevision: final.latest.revid,
			revisionChain: final.revisions, media: finalMedia, exactNativeSlots: true
		} ) } );
	} finally {
		// A failed journey may consume the allowance and restart its Playwright worker.
		if ( lane !== 'rate' ) { recordQuietDeadline( identity, lane ); }
	}
}

module.exports = { setup, base, verifyFieldFixture };
