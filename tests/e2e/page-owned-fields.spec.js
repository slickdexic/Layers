/* eslint-env node */
/** Opt-in: a page-owned drawing shows values the page gives through {{#layers_fields:}}. */
const { test, expect } = require( '@playwright/test' );
const { historyFixture, verifyHistoryFixture, readOwner } = require( './helpers/history-fixture' );
const { randomBytes } = require( 'crypto' );
test.afterEach( verifyHistoryFixture );

test( 'a bound drawing shows the page\'s layers_fields values in place of its {{name}} tokens', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { base, owner, api, config } = await historyFixture( context, 'fields' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;

	// Ten-minute rule, unless the last change is another run's cleanup by the QA actor.
	const serverTime = new Date( ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general' } ) )
		.query.general.time ).getTime();
	const record = ( await api( { action: 'query', prop: 'revisions', titles: owner,
		rvprop: 'ids|timestamp|user|content', rvslots: 'main' } ) ).query.pages[ 0 ];
	const initial = record.revisions[ 0 ];
	const initialText = initial.slots.main.content;
	if ( ( serverTime - new Date( initial.timestamp ).getTime() ) / 60000 < 10 &&
		!( initial.user === config.username && initialText === 'Dedicated automated Layers history acceptance page.' )
	) {
		throw new Error( `Owner ${ owner } changed within the last 10 minutes; stopping per J65 wiki rules` );
	}
	const initialSnapshot = ( await api( { action: 'layersread', owner, revid: String( initial.revid ) } ) )
		.layersread.snapshot;

	const surfaceId = 'slide_fields_probe';
	const text = ( id, y, value ) => ( { id, type: 'text', x: 40, y, text: value, fontSize: 48,
		fontFamily: 'Arial', color: '#000000' } );
	const snapshot = { schemaVersion: 1, surfaces: initialSnapshot.surfaces.concat( [ {
		id: surfaceId, kind: 'slide', label: 'Fields probe',
		canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
		// The literal row and the token row must look identical once the page fills the token.
		layers: [ text( 'literal', 150, 'Pressure 12 bar' ), text( 'token', 400, 'Pressure {{pressure}}' ) ]
	} ] ) };
	const mainText = `${ initialText }\n\n{{#Slide:FieldsProbe|layersbinding=v1:${ record.pageid }:${ surfaceId }}}\n` +
		`{{#layers_fields:${ surfaceId }|pressure = 12 [[bar]]}}`;

	let lastOwnedRevision = null;
	let publicationPending = false;
	try {
		publicationPending = true;
		const seeded = await api( { action: 'layerspublish', owner, baserevid: String( initial.revid ),
			data: JSON.stringify( snapshot ), maintext: mainText, summary: 'Fields acceptance: seed a slide with a token',
			token: csrfToken }, true );
		expect( seeded.layerspublish && seeded.layerspublish.result ).toBe( 'Success' );
		const published = await readOwner( api, owner );
		expect( published.pageid ).toBe( record.pageid );
		expect( published.revisions[ 0 ] ).toMatchObject( {
			revid: seeded.layerspublish.revid, parentid: initial.revid, user: config.username
		} );
		lastOwnedRevision = seeded.layerspublish.revid;
		publicationPending = false;

		// Horizontal extent of dark pixels in a band of rows.
		const inkExtent = ( selector, top, bottom ) => page.locator( selector ).first().evaluate( ( canvas, band ) => {
			const data = canvas.getContext( '2d' ).getImageData( 0, band[ 0 ], canvas.width, band[ 1 ] - band[ 0 ] ).data;
			let min = Infinity;
			let max = -1;
			for ( let i = 0; i < data.length; i += 4 ) {
				if ( data[ i + 3 ] > 0 && data[ i ] < 128 ) {
					const x = ( i / 4 ) % canvas.width;
					min = Math.min( min, x );
					max = Math.max( max, x );
				}
			}
			return [ min, max ];
		}, [ top, bottom ] );

		await page.goto( `${ base }/index.php?title=${ owner }` );
		expect( await page.evaluate( () => Object.keys( mw.config.get( 'wgLayersDrawingFields' ) ).map( JSON.parse ) ) )
			.toEqual( [ [ surfaceId, 'pressure', '12 bar' ] ] );
		await expect( page.locator( `.layers-bound-slide[data-layers-binding$=":${ surfaceId }"] canvas` ) ).toBeVisible();
		const onPage = `.layers-bound-slide[data-layers-binding$=":${ surfaceId }"] canvas`;
		await expect.poll( () => inkExtent( onPage, 90, 260 ) ).not.toEqual( [ Infinity, -1 ] );
		const literal = await inkExtent( onPage, 90, 260 );
		await expect.poll( () => inkExtent( onPage, 340, 510 ) ).toEqual( literal );

		// The history viewer shows the slide as saved, token included, so the token row is wider there.
		await page.goto( `${ base }/index.php?title=Special:ViewLayersPage&owner=${ owner }&revid=${ lastOwnedRevision }` +
			`&surface=${ surfaceId }` );
		const viewer = '#layers-history-container canvas';
		await expect( page.locator( viewer ) ).toBeVisible();
		await expect.poll( () => inkExtent( viewer, 90, 260 ) ).toEqual( literal );
		const saved = await inkExtent( viewer, 340, 510 );
		expect( saved[ 1 ] ).toBeGreaterThan( literal[ 1 ] + 20 );
	} finally {
		const restore = async () => {
			if ( publicationPending ) {
				throw new Error( 'Fields cleanup requires review: publication outcome is uncertain; no restore attempted' );
			}
			if ( lastOwnedRevision ) {
				const latest = ( await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } ) )
					.query.pages[ 0 ].revisions[ 0 ].revid;
				if ( latest !== lastOwnedRevision ) {
					throw new Error( 'Fields cleanup requires review: another edit intervened; no restore attempted' );
				}
				const restored = await api( { action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
					data: JSON.stringify( initialSnapshot ), maintext: initialText,
					summary: 'Fields acceptance cleanup: restore automated owner state', token: csrfToken }, true );
				expect( restored.layerspublish && restored.layerspublish.result ).toBe( 'Success' );
				const check = await api( { action: 'layersread', owner, revid: String( restored.layerspublish.revid ) } );
				expect( check.layersread.snapshot ).toEqual( initialSnapshot );
			}
		};
		await restore();
	}
} );

test( 'shared file sets and slides show the page\'s layers_fields values in place of their {{name}} tokens', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { base, owner, api, config, migrated } = await historyFixture( context, 'shared', true );
	test.skip( migrated, 'Shared sets are read-only after migration' );
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	const serverTime = new Date( ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general' } ) )
		.query.general.time ).getTime();
	const record = ( await api( { action: 'query', prop: 'revisions', titles: owner,
		rvprop: 'ids|timestamp|user|content', rvslots: 'main' } ) ).query.pages[ 0 ];
	const initial = record.revisions[ 0 ];
	const initialText = initial.slots.main.content;
	if ( ( serverTime - new Date( initial.timestamp ).getTime() ) / 60000 < 10 &&
		!( initial.user === config.username && initialText === 'Dedicated automated Layers history acceptance page.' )
	) {
		throw new Error( `Owner ${ owner } changed within the last 10 minutes; stopping per J65 wiki rules` );
	}
	const initialSnapshot = ( await api( { action: 'layersread', owner, revid: String( initial.revid ) } ) )
		.layersread.snapshot;
	const files = ( await api( { action: 'query', list: 'allimages', aimime: 'image/jpeg|image/png', ailimit: 1,
		aiprop: 'size' } ) ).query.allimages;
	test.skip( !files.length, 'Requires at least one JPEG or PNG file on the wiki' );
	const file = files[ 0 ];
	const suffix = randomBytes( 6 ).toString( 'hex' );
	const slide = 'FieldsProbeSlide' + suffix;
	const setName = 'fields-probe-' + suffix;
	// A literal row and a token row that must look identical once the page fills the token.
	const rows = ( width, height ) => [ 0.25, 0.7 ].map( ( at, i ) => ( { id: `row${ i }`, type: 'text',
		x: Math.round( width * 0.05 ), y: Math.round( height * at ), fontSize: Math.max( 12, Math.round( height / 10 ) ),
		fontFamily: 'Arial', color: '#000000', text: i ? 'Pressure {{pressure}}' : 'Pressure 12 bar' } ) );

	let fileSaved = false;
	let slideSaved = false;
	let lastOwnedRevision = null;
	let publicationPending = false;
	try {
		const savedFile = await api( { action: 'layerssave', filename: file.name, setname: setName, token: csrfToken,
			data: JSON.stringify( rows( file.width, file.height ) ) }, true );
		expect( savedFile.layerssave && savedFile.layerssave.success ).toBeTruthy();
		fileSaved = true;
		const savedSlide = await api( { action: 'layerssave', slidename: slide, token: csrfToken,
			data: JSON.stringify( { canvasWidth: 800, canvasHeight: 600, layers: rows( 800, 600 ) } ) }, true );
		expect( savedSlide.layerssave && savedSlide.layerssave.success ).toBeTruthy();
		slideSaved = true;

		const mainText = `${ initialText }\n\n[[File:${ file.name }|300px|layerset=${ setName }]]\n\n{{#Slide:${ slide }}}\n` +
			`{{#layers_fields:File:${ file.name }|pressure = 12 bar}}{{#layers_fields:Slide:${ slide }|pressure = 12 bar}}`;
		publicationPending = true;
		const seeded = await api( { action: 'layerspublish', owner, baserevid: String( initial.revid ),
			data: JSON.stringify( initialSnapshot ), maintext: mainText,
			summary: 'Fields acceptance: embed a shared file set and slide with tokens', token: csrfToken }, true );
		expect( seeded.layerspublish && seeded.layerspublish.result ).toBe( 'Success' );
		const published = await readOwner( api, owner );
		expect( published.pageid ).toBe( record.pageid );
		expect( published.revisions[ 0 ] ).toMatchObject( {
			revid: seeded.layerspublish.revid, parentid: initial.revid, user: config.username
		} );
		lastOwnedRevision = seeded.layerspublish.revid;
		publicationPending = false;

		// Horizontal extent of dark pixels between two fractions of the canvas height.
		const inkExtent = ( selector, from, to ) => page.locator( selector ).first().evaluate( ( canvas, band ) => {
			const top = Math.floor( canvas.height * band[ 0 ] );
			const data = canvas.getContext( '2d' ).getImageData( 0, top, canvas.width,
				Math.floor( canvas.height * band[ 1 ] ) - top ).data;
			let min = Infinity;
			let max = -1;
			for ( let i = 0; i < data.length; i += 4 ) {
				if ( data[ i + 3 ] > 128 && data[ i ] < 100 && data[ i + 1 ] < 100 && data[ i + 2 ] < 100 ) {
					const x = ( i / 4 ) % canvas.width;
					min = Math.min( min, x );
					max = Math.max( max, x );
				}
			}
			return [ min, max ];
		}, [ from, to ] );

		await page.goto( `${ base }/index.php?title=${ owner }` );
		for ( const selector of [ '.layers-viewer-canvas', `.layers-slide-container[data-slide-name="${ slide }"] canvas` ] ) {
			await expect( page.locator( selector ).first() ).toBeVisible();
			await expect.poll( () => inkExtent( selector, 0.1, 0.45 ) ).not.toEqual( [ Infinity, -1 ] );
			const literal = await inkExtent( selector, 0.1, 0.45 );
			await expect.poll( () => inkExtent( selector, 0.5, 0.9 ) ).toEqual( literal );
		}
	} finally {
		const restore = async () => {
			if ( publicationPending ) {
				throw new Error( 'Fields cleanup requires review: publication outcome is uncertain; no restore attempted' );
			}
			if ( lastOwnedRevision ) {
				const latest = ( await api( { action: 'query', prop: 'revisions', titles: owner, rvprop: 'ids' } ) )
					.query.pages[ 0 ].revisions[ 0 ].revid;
				if ( latest !== lastOwnedRevision ) {
					throw new Error( 'Fields cleanup requires review: another edit intervened; no restore attempted' );
				}
				const restored = await api( { action: 'layerspublish', owner, baserevid: String( lastOwnedRevision ),
					data: JSON.stringify( initialSnapshot ), maintext: initialText,
					summary: 'Fields acceptance cleanup: restore automated owner state', token: csrfToken }, true );
				expect( restored.layerspublish && restored.layerspublish.result ).toBe( 'Success' );
			}
			if ( fileSaved ) {
				const deleted = await api( { action: 'layersdelete', filename: file.name, setname: setName, token: csrfToken }, true );
				expect( deleted.layersdelete?.success ).toBeTruthy();
			}
			if ( slideSaved ) {
				const saved = ( await api( { action: 'layersinfo', filename: 'Slide:' + slide } ) ).layersinfo.layerset;
				const deleted = await api( { action: 'layersdelete', slidename: slide, setname: saved.name,
					token: csrfToken }, true );
				expect( deleted.layersdelete?.success ).toBeTruthy();
			}
		};
		await restore();
	}
} );
