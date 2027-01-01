/* eslint-env node */
/* global BigInt */
/** HIST-5, TYPES-3 and S4. One writable destination and a read-only, revision-pinned source. */
const { expect, test } = require( '@playwright/test' );
const fs = require( 'fs' );
const { hostedMode, hostedIdentity, verifyRights } = require( './hosted-history-site' );
const { historyFixture, readOwner, historyApiJson } = require( './history-fixture' );
const { assertConfirmedReturn } = require( './history-navigation-witness' );

async function fixture( context, key ) {
	if ( process.env.LAYERS_E2E_DISPOSABLE !== '1' ) {
		// Preserve the separately provisioned root-only pilot. Never fall back from a disposable run.
		const root = await historyFixture( context, key );
		test.skip( key === 'picker' && !root.migrated, 'The picker requires a migrated wiki' );
		return { ...root, source: key === 'copy' ? 'Layers_history_test' : 'Layers_migration_fixture/Direct' };
	}
	const { LAYERS_COPY_SERVER: base, LAYERS_COPY_USERNAME: username, LAYERS_COPY_PASSWORD: password,
		LAYERS_COPY_BATCH: batch, LAYERS_COPY_SEED: seed } = process.env;
	test.skip( !base, 'Requires a separate seeded Copy wiki' );
	expect( base ).toMatch( /^http:\/\/localhost:8080\/layers_m4_history_copy_[a-z0-9_]+$/ );
	expect( batch ).toMatch( /^[a-z0-9]+$/ );
	expect( Boolean( username && password ) ).toBe( true );
	const receipt = JSON.parse( fs.readFileSync( seed, 'utf8' ) );
	const sourceKey = key === 'copy' ? 'slide' : 'image';
	for ( const name of [ key, sourceKey, 'witness' ] ) {
		expect( receipt[ name ].title ).toBe( `Layers_browser_acceptance_${ batch }_${ name }` );
	}
	const hosted = hostedMode();
	if ( hosted ) {
		await hostedIdentity( context.request, base, 'copy', true );
	}
	const api = async ( fields, post = false ) => {
		const params = { ...fields, format: 'json', formatversion: '2' };
		const response = await context.request.fetch( base + '/api.php', {
			maxRedirects: 0, method: post ? 'POST' : 'GET', ...( post ? { form: params } : { params } )
		} );
		const data = await historyApiJson( response, fields.action );
		expect( data.error?.code ).toBeUndefined();
		return data;
	};
	const site = ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general;
	expect( site.scriptpath ).toBe( new URL( base ).pathname );
	expect( site.layerspagehistorymigrated ).toBe( true );
	const token = ( await api( { action: 'query', meta: 'tokens', type: 'login' } ) ).query.tokens;
	const login = await api( { action: 'login', lgname: username, lgpassword: password, lgtoken: token.logintoken }, true );
	expect( login.login.result ).toBe( 'Success' );
	if ( hosted ) {
		const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
		expect( user.name ).toBe( username );
		verifyRights( user, [ 'read', 'edit', 'createpage', 'editlayers' ], [ 'layers-admin', 'rollback', 'suppressredirect' ] );
	}
	return { api, base, migrated: true, config: { username }, owner: receipt[ key ].title, source: receipt[ sourceKey ].title,
		receipt, sourceKey };
}

async function copyFixture( context, page, key ) {
	const { api, base, config, owner, source, receipt, sourceKey, migrated } = await fixture( context, key );
	const now = Date.parse( ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general.time );
	const marker = 'Dedicated automated Layers history acceptance page.';
	const readSeed = async ( title, row ) => {
		const record = await readOwner( api, title );
		const revision = record.revisions[ 0 ];
		expect( Object.keys( revision.slots ).sort() ).toEqual( [ 'layers', 'main' ] );
		expect( revision.slots.layers.contentmodel ).toBe( 'layers-document' );
		expect( revision.slots.main.contentmodel ).toBe( 'wikitext' );
		if ( row ) {
			expect( record.pageid ).toBe( row.pageId );
			expect( revision.revid ).toBe( row.revid );
			expect( revision.slots.main.content ).toBe( marker );
		}
		expect( now - Date.parse( revision.timestamp ) ).toBeGreaterThanOrEqual( 600000 );
		const snapshot = JSON.parse( revision.slots.layers.content );
		const read = await api( { action: 'layersread', owner: title, revid: revision.revid } );
		expect( read.layersread.snapshot ).toEqual( snapshot );
		return { record, revision, snapshot };
	};
	const destination = await readSeed( owner, receipt?.[ key ] );
	const origin = await readSeed( source, receipt?.[ sourceKey ] );
	const { pageid: pageId } = destination.record;
	const { pageid: sourcePage } = origin.record;
	const witness = receipt && await readSeed( receipt.witness.title, receipt.witness );
	expect( sourcePage ).not.toBe( pageId );
	const initial = destination.snapshot;
	const first = destination.revision;
	expect( first.slots.main.content ).toBe( marker );
	expect( initial.surfaces ).toMatchObject( [ { id: 'presentation', kind: 'slide', label: 'Welcome Slide' } ] );
	const label = key === 'copy' ? 'Welcome Slide' : 'anatomy';
	const surface = origin.snapshot.surfaces.find( item => item.label === label );
	expect( surface.kind ).toBe( key === 'copy' ? 'slide' : 'image' );
	const fileInfo = async () => ( await api( { action: 'query', titles: 'File:LegacyCanvas.png',
		prop: 'imageinfo', iiprop: 'sha1|timestamp|size' } ) ).query.pages[ 0 ].imageinfo[ 0 ];
	if ( receipt ) {
		const baseline = {
			id: 'presentation', kind: 'slide', label: 'Welcome Slide',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'title', type: 'text', text: 'History acceptance',
				x: 40, y: 60, fontSize: 20, color: '#000000', visible: true } ]
		};
		expect( initial ).toEqual( { schemaVersion: 1, surfaces: [ baseline ] } );
		expect( witness.snapshot ).toEqual( initial );
		const expected = { ...baseline, layers: [ { ...baseline.layers[ 0 ],
			text: key === 'copy' ? 'Welcome to the source slide' : 'Fixture A anatomy' } ] };
		if ( key === 'picker' ) {
			const file = await fileInfo();
			expect( file ).toEqual( receipt.file );
			expect( now - Date.parse( file.timestamp ) ).toBeGreaterThanOrEqual( 600000 );
			Object.assign( expected, { id: 'image_source', kind: 'image', label: 'anatomy',
				source: { repository: 'local', fileTitle: 'File:LegacyCanvas.png',
					timestamp: file.timestamp.replace( /\D/g, '' ),
					sha1: BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ), page: 1 } } );
		}
		expect( origin.snapshot ).toEqual( { schemaVersion: 1, surfaces: [ expected ] } );
	}
	const token = ( await api( { action: 'query', meta: 'tokens' } ) ).query.tokens.csrftoken;
	const sourceRevision = origin.revision.revid;
	const revisions = [ first.revid ];
	let current = first;
	const latest = async () => {
		const record = await readOwner( api, owner );
		expect( record.pageid ).toBe( pageId );
		return record.revisions[ 0 ];
	};
	const unchanged = async () => {
		expect( await latest() ).toEqual( current );
		expect( await readOwner( api, source ) ).toEqual( origin.record );
	};
	const accept = async ( id, text, expected ) => {
		const child = await latest();
		expect( child ).toMatchObject( { revid: id, user: config.username, parentid: current.revid } );
		expect( child.slots.main.content ).toBe( text );
		const snapshot = JSON.parse( child.slots.layers.content );
		expect( snapshot ).toEqual( expected );
		current = child;
		revisions.push( id );
		const read = await api( { action: 'layersread', owner, revid: id } );
		expect( read.layersread.snapshot ).toEqual( snapshot );
		await unchanged();
		return snapshot;
	};
	const publish = async ( snapshot, maintext, summary ) => {
		// The browser can revalidate a page by Last-Modified with only second precision.
		// Keep a scripted article edit distinct from the immediately preceding redirect.
		if ( current !== first && maintext !== marker ) {
			await expect.poll( async () => Date.parse( ( await api( {
				action: 'query', meta: 'siteinfo'
			} ) ).query.general.time ) ).toBeGreaterThan( Date.parse( current.timestamp ) );
		}
		const result = await api( { action: 'layerspublish', owner, pageid: pageId, baserevid: current.revid,
			data: JSON.stringify( snapshot ), maintext, summary, token }, true );
		expect( result.layerspublish?.result ).toBe( 'Success' );
		return accept( result.layerspublish.revid, maintext, snapshot );
	};
	const finish = async () => {
		try {
			// Refuse cleanup if even one unacknowledged revision is present.
			await unchanged();
			if ( current !== first ) {
				await publish( initial, marker, 'Restore the automated Copy baseline' );
			}
			expect( current.slots ).toEqual( first.slots );
			if ( receipt ) {
				expect( await readOwner( api, receipt.witness.title ) ).toEqual( witness.record );
				if ( key === 'picker' ) {
					expect( await fileInfo() ).toEqual( receipt.file );
				}
			}
			const chain = ( await readOwner( api, owner, revisions.length ) ).revisions;
			expect( chain.map( rev => rev.revid ) ).toEqual( [ ...revisions ].reverse() );
			expect( chain.at( -1 ) ).toEqual( first );
			await test.info().attach( 'copy-readback', { contentType: 'application/json',
				body: JSON.stringify( { owner, pageId, revisions, source, sourcePage, sourceRevision,
					witness: witness?.revision.revid, exactSlots: true } ) } );
		} catch ( error ) {
			await test.info().attach( 'copy-cleanup-unverified', { body: JSON.stringify( { owner, pageId, revisions } ),
				contentType: 'application/json' } );
			throw error;
		}
	};

	const prettySource = source.replace( /_/g, ' ' );
	const prettyOwner = owner.replace( /_/g, ' ' );
	const article = base + '/index.php?title=' + encodeURIComponent( owner );
	const submit = page.getByRole( 'button', { name: 'Copy to this page', exact: true } );
	const preview = async ( fields, name ) => {
		await expect( page.locator( '#firstHeading' ) ).toHaveText( 'Copy a layer set from another page' );
		const url = new URL( page.url() );
		expect( url.origin + url.pathname ).toBe( base + '/index.php' );
		expect( url.searchParams.get( 'title' ) ).toBe( 'Special:CopyLayersDrawing' );
		const form = page.locator( '.mw-htmlform' );
		for ( const [ field, value ] of Object.entries( fields ) ) {
			await expect( form.locator( `input[name="${ field }"]` ) ).toHaveValue( String( value ) );
		}
		const destination = `from ${ prettySource } (revision ${ sourceRevision }) into ${ prettyOwner }`;
		const content = page.locator( '#mw-content-text' );
		if ( key === 'picker' ) {
			const sourceFile = surface.source.fileTitle.replace( /^File:/, '' ).replaceAll( '_', ' ' );
			await expect( content ).toContainText(
				`“${ surface.label }” (image “${ sourceFile }”) ${ destination }. The new layer set will be named “${ name }”.` );
		} else {
			await expect( content ).toContainText( `“${ name }” ${ destination }` );
		}
		await expect( submit ).toBeVisible();
		await unchanged();
	};
	const confirm = async ( fields, name, note, text ) => {
		await page.getByLabel( 'Note (optional):' ).fill( note );
		const pending = page.waitForResponse( r => r.request().method() === 'POST' &&
			r.url().startsWith( base + '/index.php' ) && ( r.request().postData() || '' ).includes( 'sourcerev=' ) );
		await submit.click();
		const response = await pending;
		const sent = new URLSearchParams( response.request().postData() );
		for ( const [ field, value ] of Object.entries( fields ) ) {
			expect( sent.get( field ) ).toBe( String( value ) );
		}
		expect( response.status() ).toBe( 302 );
		await expect( page.locator( '#firstHeading' ) ).toHaveText( prettyOwner );
		const info = ( await api( { action: 'query', titles: owner, prop: 'revisions',
			rvprop: 'ids|tags|comment' } ) ).query.pages[ 0 ];
		expect( info.pageid ).toBe( pageId );
		const revision = info.revisions[ 0 ];
		expect( revision.comment ).toBe(
			`Copied the layer set “${ name }” from [[:${ prettySource }]] (revision ${ sourceRevision }): ${ note }` );
		const previous = JSON.parse( current.slots.layers.content );
		const snapshot = await accept( revision.revid, text, { ...previous, surfaces: [
			...previous.surfaces, { ...surface, id: expect.any( String ), label: name }
		] } );
		const copy = snapshot.surfaces.at( -1 );
		expect( [ surface.id, ...previous.surfaces.map( s => s.id ) ] ).not.toContain( copy.id );
		await assertConfirmedReturn( page, { base, owner, pageId, revisionId: current.revid, redirect: response } );
		await expect.poll( async () => ( await api( { action: 'query', revids: current.revid,
			prop: 'revisions', rvprop: 'tags' } ) ).query.pages[ 0 ].revisions[ 0 ].tags ).toContain( 'layers-page-drawing' );
		return snapshot;
	};
	return { base, pageId, initial, owner, article, migrated, sourcePage, sourceRevision, prettySource, prettyOwner,
		surface, marker, publish, accept, unchanged, finish, preview, submit, confirm, revision: () => current.revid };
}

module.exports = { copyFixture };
