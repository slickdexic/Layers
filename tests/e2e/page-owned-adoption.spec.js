/* eslint-env node */
/**
 * HIST-4/8, DATA-1, UI-3. Pre-migration adoption through the registered form.
 * The article links box was retired. This does not test discovery of a link.
 */
const { test, expect } = require( '@playwright/test' );
const { assertConfirmedReturn } = require( './helpers/history-navigation-witness' );
const { randomBytes } = require( 'crypto' );
const { historyFixture, verifyHistoryFixture } = require( './helpers/history-fixture' );
const hosted = process.env.CI === 'true' && process.env.GITHUB_ACTIONS === 'true' &&
	process.env.LAYERS_E2E_DISPOSABLE === '1' && process.env.LAYERS_HISTORY_HOSTED === '1';
test.describe.configure( { mode: hosted ? 'default' : 'serial' } );
test.afterEach( verifyHistoryFixture );

async function adoptionFixture( context, key ) {
	const { owner, config, base, api, migrated } = await historyFixture( context, key, true );
	test.skip( migrated, 'Shared slides are read-only after migration' );
	test.info().annotations.push( { type: 'scope',
		description: 'Direct compatibility form only. The retired article box and link cannot be used for discovery.' } );
	const token = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	const latest = async () => {
		const result = await api( { action: 'query', prop: 'revisions', titles: owner,
			rvprop: 'ids|user|content|tags|comment', rvslots: '*' } );
		const record = result.query.pages[ 0 ];
		return { pageId: record.pageid, ...record.revisions[ 0 ] };
	};
	const initial = await latest();
	const prefix = initial.slots.main.content + '\n\n';
	const snapshot = async ( revid ) => ( await api( { action: 'layersread', owner, revid } ) ).layersread.snapshot;
	const baseline = await snapshot( initial.revid );
	const shared = async ( name ) => {
		const result = await api( { action: 'layersinfo', filename: 'Slide:' + name } );
		expect( result.layersinfo ).toBeDefined();
		return result.layersinfo.layerset;
	};
	const temporary = new Map();
	const create = async ( layers ) => {
		const name = 'Adoption' + randomBytes( 8 ).toString( 'hex' );
		expect( await shared( name ) ).toBeFalsy();
		const response = await api( { action: 'layerssave', slidename: name, token,
			data: JSON.stringify( { canvasWidth: 800, canvasHeight: 600, backgroundColor: '#ffffff', layers } ) }, true );
		expect( response.layerssave?.success ).toBeTruthy();
		temporary.set( name, response.layerssave.layersetid );
		const set = await shared( name );
		expect( Number( set.id ) ).toBe( Number( response.layerssave.layersetid ) );
		return { name, set, embed: '{{#Slide:' + name + '|width=400}}' };
	};

	let last = initial.revid;
	const acknowledge = async ( id, summary ) => {
		const current = await latest();
		expect( current.pageId ).toBe( initial.pageId );
		expect( current.parentid ).toBe( last );
		expect( current.user ).toBe( config.username );
		expect( current.comment ).toBe( summary );
		if ( id !== null ) {
			expect( current.revid ).toBe( id );
		}
		last = current.revid;
		return current;
	};
	const publish = async ( text, summary ) => {
		const result = await api( {
			action: 'layerspublish', owner, pageid: initial.pageId, baserevid: last,
			data: JSON.stringify( baseline ), maintext: text, summary, token
		}, true );
		expect( result.layerspublish?.result ).toBe( 'Success' );
		return acknowledge( result.layerspublish.revid, summary );
	};
	const seed = async ( slide ) => {
		const text = prefix + slide.embed;
		const seeded = await publish( text, 'Test shared slide ' + slide.name );
		expect( seeded.slots.main.content ).toBe( text );
		const selection = new URLSearchParams( {
			pageid: initial.pageId, revid: last, start: Buffer.byteLength( prefix ),
			expected: slide.embed, legacyrev: slide.set.id, useskin: 'vector-2022'
		} );
		return base + '/index.php?title=Special:AdoptLayersDrawing&' + selection;
	};
	const intervene = async ( slide ) => {
		const summary = 'Intervening edit on the slide owner';
		const text = prefix + slide.embed + '\n\nIntervening text';
		const result = await api( { action: 'edit', title: owner, baserevid: last, text, summary, token }, true );
		expect( result.edit?.result ).toBe( 'Success' );
		return acknowledge( result.edit.newrevid, summary );
	};
	const unchanged = async () => {
		const current = await latest();
		expect( current.pageId ).toBe( initial.pageId );
		expect( current.revid ).toBe( last );
	};
	const cleanup = async () => {
		// Never replace an intervening edit or delete a shared set it could still reference.
		await unchanged();
		if ( last !== initial.revid ) {
			const restored = await publish( initial.slots.main.content, 'Restore pre-migration slide fixture' );
			expect( restored.slots ).toEqual( initial.slots );
			expect( await snapshot( last ) ).toEqual( baseline );
		}
		for ( const [ name, id ] of temporary ) {
			const set = await shared( name );
			expect( Number( set.id ) ).toBe( Number( id ) );
			const deleted = await api( { action: 'layersdelete', slidename: name, setname: set.name, token }, true );
			expect( deleted.layersdelete?.success ).toBeTruthy();
			expect( deleted.layersdelete.revisionsDeleted ).toBe( 1 );
			expect( await shared( name ) ).toBeFalsy();
		}
	};
	return { owner, base, prefix, baseline, latest, snapshot, shared, create, seed,
		acknowledge, unchanged, intervene, cleanup };
}

test( 'an editor makes a shared slide owned by the page only after confirming it', async ( { page, context } ) => {
	const fixture = await adoptionFixture( context, 'adopt' );
	const { owner, base } = fixture;
	try {
		const slide = await fixture.create( [
			{ id: 'adopt_rect', type: 'rectangle', x: 100, y: 100, width: 300, height: 200,
				fill: '#00c000', stroke: 'none' },
			{ id: 'adopt_text', type: 'text', x: 120, y: 340, text: 'Adoption acceptance note',
				fontSize: 20, color: '#000000' }
		] );
		const confirmation = await fixture.seed( slide );
		await page.goto( base + '/index.php?title=' + owner );
		await expect( page.locator( '.layers-slide-container' ) ).toBeVisible();
		await expect( page.locator( '.layers-page-adopt-link' ) ).toHaveCount( 0 );
		await page.goto( confirmation );
		await expect( page.locator( '#mw-content-text' ) ).toContainText( slide.name );
		await expect( page.locator( '#mw-content-text' ) ).toContainText( slide.set.name );
		await fixture.unchanged();

		const [ navigation ] = await Promise.all( [
			page.waitForNavigation(),
			page.waitForURL( target => target.searchParams.get( 'title' ) === owner ||
				target.pathname.endsWith( '/' + owner ) ),
			page.getByRole( 'button', { name: 'Make it owned by the page', exact: true } ).click()
		] );
		const adopted = await fixture.acknowledge( null, 'Made the layer set “' + slide.name + '” owned by this page' );
		await assertConfirmedReturn( page, { base, owner, pageId: adopted.pageId, revisionId: adopted.revid, navigation } );
		await expect.poll( async () => {
			const current = await fixture.latest();
			expect( current.revid ).toBe( adopted.revid );
			return current.tags;
		} ).toContain( 'layers-page-drawing' );
		expect( adopted.slots.main.content ).toBe(
			fixture.prefix + '{{#Slide:' + adopted.pageId + ':' + slide.name + '|width=400}}' );
		const { surfaces } = await fixture.snapshot( adopted.revid );
		expect( surfaces ).toHaveLength( fixture.baseline.surfaces.length + 1 );
		expect( surfaces ).toEqual( expect.arrayContaining( fixture.baseline.surfaces ) );
		const surface = surfaces.find( s => s.label === slide.name );
		expect( surface.layers.map( l => l.id ) ).toEqual( [ 'adopt_rect', 'adopt_text' ] );
		const binding = 'v1:' + adopted.pageId + ':' + surface.id;
		const canvas = page.locator( '.layers-bound-slide[data-layers-binding="' + binding +
			'"][data-layers-revision="' + adopted.revid + '"] canvas' );
		await expect( canvas ).toBeVisible();
		await canvas.scrollIntoViewIfNeeded();
		await expect.poll( () => canvas.evaluate( c =>
			Array.from( c.getContext( '2d' ).getImageData( 200, 200, 1, 1 ).data ) ) ).toEqual( [ 0, 192, 0, 255 ] );
		expect( await fixture.shared( slide.name ) ).toEqual( slide.set );

		// Returning to the old selection cannot confirm a second time.
		await page.goto( confirmation );
		await expect( page.locator( 'form.mw-htmlform' ) ).toHaveCount( 0 );
		await expect( page.locator( '#mw-content-text' ) ).toContainText( 'nothing was saved', { ignoreCase: true } );
		await fixture.unchanged();
	} finally {
		await fixture.cleanup();
	}
} );

test( 'shared-slide adoption presentation verifies notices, confirmation page, refusal states, keyboard navigation and dark mode', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const fixture = await adoptionFixture( context, 'confirm' );
	const { owner, base } = fixture;
	const display = owner.replace( /_/g, ' ' );
	const content = page.locator( '#mw-content-text' );
	const form = content.locator( 'form.mw-htmlform' );
	const submit = form.locator( 'button[type="submit"]' );
	try {
		const slide = await fixture.create( [
			{ id: 'j64_rect', type: 'rectangle', x: 50, y: 50, width: 200, height: 150,
				fill: '#0088cc', stroke: 'none' },
			{ id: 'j64_text', type: 'text', x: 60, y: 220, text: 'J64 presentation test',
				fontSize: 18, color: '#111111' }
		] );
		const confirmation = await fixture.seed( slide );
		await page.goto( base + '/index.php?title=' + owner );
		await expect( page.locator( '.layers-page-edit-controls' ) ).toHaveCount( 0 );
		await page.goto( confirmation );
		await expect( page.locator( '#firstHeading' ) ).toHaveText( 'Make a shared layer set owned by a page' );
		await expect( page.locator( 'meta[name="robots"]' ) ).toHaveAttribute( 'content', /noindex,nofollow/ );
		const intro = content.locator( 'p' ).filter( { hasText: slide.name } );
		await expect( intro ).toContainText( 'saved set “' + slide.set.name + '”' );
		await expect( intro.locator( 'a' ) ).toHaveText( display );
		await expect( content ).toContainText( 'The shared original and any other pages that use it are not changed.' );
		await expect( form ).toHaveCount( 1 );
		const summary = form.locator( 'input[name="wpsummary"]' );
		await expect( summary ).toHaveAccessibleName( 'Summary:' );
		await expect( summary ).toHaveValue( 'Made the layer set “' + slide.name + '” owned by this page' );
		await expect( summary ).toHaveAttribute( 'maxlength', '500' );
		await expect( submit ).toHaveText( 'Make it owned by the page' );
		const cancel = form.locator( '.mw-htmlform-submit-buttons a[role="button"]' );
		await expect( cancel ).toHaveText( 'Cancel' );
		const target = new URL( await cancel.getAttribute( 'href' ), base );
		expect( target.origin + target.pathname ).toBe( base + '/index.php' );
		expect( target.searchParams.get( 'title' ) ).toBe( owner );

		await summary.focus();
		await expect( summary ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( submit ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( cancel ).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await page.waitForURL( target.href );
		await fixture.unchanged();

		// The retired box had its own contrast check. Measure the live form and notice instead.
		await page.goto( confirmation );
		await page.addStyleTag( { content: '*, *::before, *::after { transition: none !important; }' } );
		const colours = async ( theme ) => {
			await page.evaluate( mode => {
				const classes = document.documentElement.classList;
				classes.remove( 'skin-theme-clientpref-day', 'skin-theme-clientpref-night', 'skin-theme-clientpref-os' );
				classes.add( 'skin-theme-clientpref-' + mode );
			}, theme );
			const contrast = el => {
				const colour = getComputedStyle( el ).color;
				let background = getComputedStyle( el ).backgroundColor;
				while ( background === 'rgba(0, 0, 0, 0)' && el.parentElement ) {
					el = el.parentElement;
					background = getComputedStyle( el ).backgroundColor;
				}
				const luminance = value => {
					const [ r, g, b ] = value.match( /[\d.]+/g ).slice( 0, 3 ).map( c => {
						const s = Number( c ) / 255;
						return s <= 0.04045 ? s / 12.92 : Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
					} );
					return 0.2126 * r + 0.7152 * g + 0.0722 * b;
				};
				const [ hi, lo ] = [ luminance( colour ), luminance( background ) ].sort( ( a, b ) => b - a );
				return { colour, background, ratio: ( hi + 0.05 ) / ( lo + 0.05 ) };
			};
			return Promise.all( [ intro, intro.locator( 'a' ), summary ].map( node => node.evaluate( contrast ) ) );
		};
		const day = await colours( 'day' );
		const night = await colours( 'night' );
		expect( night[ 2 ].background ).not.toBe( day[ 2 ].background );
		for ( const result of [ ...day, ...night ] ) {
			expect( result.ratio ).toBeGreaterThanOrEqual( 4.5 );
		}

		await page.goto( base + '/index.php?title=Special:AdoptLayersDrawing&pageid=invalid' );
		await expect( content ).toContainText( 'This layer set cannot be made owned by its page right now. Nothing was saved.' );
		await expect( form ).toHaveCount( 0 );
		await fixture.unchanged();

		const marker = await fixture.create( [ { id: 'marker', type: 'marker', x: 10, y: 10, text: 'M1' } ] );
		await page.goto( await fixture.seed( marker ) );
		await expect( form ).toHaveCount( 1 );
		await expect( content ).not.toContainText( 'cannot display' );
		await expect( submit ).toHaveText( 'Make it owned by the page' );

		await page.goto( await fixture.seed( slide ) );
		await expect( submit ).toBeVisible();
		const intervening = await fixture.intervene( slide );
		await submit.click();
		await expect( content ).toContainText( 'has changed since this confirmation was opened, so nothing was saved.' );
		await expect( content ).toContainText( 'Return to ' + display + '.' );
		await expect( form ).toHaveCount( 0 );
		await fixture.unchanged();
		expect( ( await fixture.latest() ).slots ).toEqual( intervening.slots );
	} finally {
		await fixture.cleanup();
	}
} );
