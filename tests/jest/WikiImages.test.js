'use strict';

describe( 'private wiki image presentation', () => {
	const pin = { pageId: 7, timestamp: '20261220000000', sha1: 'a'.repeat( 31 ) };
	const bundle = { pageId: 12, revisionId: 98 };
	const surface = () => ( { id: 'card', layers: [
		{ id: 'picture', type: 'image', wikiImage: { ...pin }, link: 'Valve', hoverText: 'Photo' },
		{ id: 'note', type: 'text', text: 'Independent' }
	] } );
	const original = [ window.fetch, window.Image, URL.createObjectURL, URL.revokeObjectURL, mw.util ];
	let images, img;
	beforeAll( () => {
		require( '../../resources/ext.layers.shared/WikiImages.js' );
		images = window.Layers.WikiImages;
	} );
	beforeEach( () => {
		img = { decode: jest.fn().mockResolvedValue() };
		window.Image = jest.fn( () => img );
		URL.createObjectURL = jest.fn( () => 'blob:private' );
		URL.revokeObjectURL = jest.fn();
		mw.util = { wikiScript: () => '/api.php' };
		window.fetch = jest.fn().mockResolvedValue( { ok: true, blob: async () => ( {} ),
			headers: { get: () => 'image/png; charset=utf-8' } } );
	} );
	afterEach( () => {
		images.clear();
		[ window.fetch, window.Image, URL.createObjectURL, URL.revokeObjectURL, mw.util ] = original;
	} );
	test( 'requests the exact owner, revision, set, layer and upload, then frees its temporary URL', async () => {
		const set = surface();
		expect( await images.prepare( bundle, set ) ).toBe( true );
		const [ url, options ] = window.fetch.mock.calls[ 0 ];
		expect( Object.fromEntries( new URL( url, 'https://test.invalid' ).searchParams ) ).toMatchObject( {
			ownerid: '12', revid: '98', surface: 'card', layer: 'picture',
			pageid: '7', timestamp: pin.timestamp, sha1: pin.sha1
		} );
		expect( options ).toMatchObject( { mode: 'same-origin', redirect: 'error', cache: 'no-store' } );
		expect( images.get( set.layers[ 0 ].wikiImage ) ).toBe( img );
		expect( images.get( pin ) ).toBeUndefined();
		expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:private' );
		expect( set ).toEqual( surface() );
	} );
	test.each( [ '403', 'wrong MIME', 'decode' ] )( 'removes only the inaccessible display copy on %s', async reason => {
		const set = surface();
		images.prime( pin, img );
		if ( reason === '403' ) {
			window.fetch.mockResolvedValueOnce( { ok: false } );
		} else if ( reason === 'wrong MIME' ) {
			window.fetch.mockResolvedValueOnce( { ok: true, headers: { get: () => 'image/svg+xml' } } );
		} else {
			img.decode.mockRejectedValueOnce( new Error() );
		}
		expect( await images.prepare( bundle, set ) ).toBe( false );
		expect( images.get( set.layers[ 0 ].wikiImage ) ).toBeNull();
		expect( set.layers[ 0 ].visible ).toBe( false );
		expect( set.layers[ 0 ].link ).toBeUndefined();
		expect( set.layers[ 0 ].hoverText ).toBeUndefined();
		expect( set.layers[ 1 ] ).toEqual( surface().layers[ 1 ] );
	} );
	test( 'a denied edit keeps the reference intact and blocks exporting old pixels', async () => {
		const set = surface();
		images.prime( pin, img );
		window.fetch.mockResolvedValueOnce( { ok: false } );
		expect( await images.prepare( bundle, set, undefined, true ) ).toBe( false );
		expect( set ).toEqual( surface() );
		window.fetch.mockResolvedValueOnce( { ok: true, json: async () => ( { layerswikiimage: { allowed: true } } ) } );
		await expect( images.verify( null, set.layers ) ).rejects.toThrow( 'layers-wiki-image-export' );
	} );
	test( 'a viewer export needs an explicit grant even after a successful previous read', async () => {
		const viewer = { ...bundle, pages: [ { surface: surface() } ] };
		window.fetch.mockResolvedValueOnce( { ok: true, json: async () => ( { layerswikiimage: { allowed: true } } ) } );
		await expect( images.verify( viewer ) ).resolves.toBeUndefined();
		expect( window.fetch.mock.calls[ 0 ][ 0 ] ).toContain( 'formatversion=2' );
		window.fetch.mockRejectedValueOnce( new Error() );
		await expect( images.verify( viewer ) ).rejects.toThrow( 'layers-wiki-image-export' );
	} );
	test( 'a turn uses the active member and separately rechecks only the unsaved selection', async () => {
		const saved = surface().layers, added = { ...saved[ 0 ], id: 'new', wikiImage: { ...pin, pageId: 9 } };
		const request = { ...bundle, id: 'page2', saved };
		await images.prepare( request, { id: request.id, layers: [ ...saved, added ] }, undefined, true );
		const calls = window.fetch.mock.calls.map( args => new URL( args[ 0 ], 'https://test.invalid' ).searchParams );
		expect( calls[ 0 ].get( 'surface' ) ).toBe( 'page2' );
		expect( calls[ 0 ].get( 'revid' ) ).toBe( '98' );
		expect( calls[ 1 ].has( 'ownerid' ) ).toBe( false );
		expect( calls[ 1 ].get( 'pageid' ) ).toBe( '9' );
		expect( images.get( added.wikiImage ) ).toBe( img );
	} );
	test( 'never downgrades an unavailable saved member to an editor preview', async () => {
		const set = surface();
		window.fetch.mockResolvedValueOnce( { ok: false } );
		expect( await images.prepare( { ...bundle, saved: set.layers }, set, undefined, true ) ).toBe( false );
		expect( window.fetch ).toHaveBeenCalledTimes( 1 );
		expect( window.fetch.mock.calls[ 0 ][ 0 ] ).toContain( 'ownerid=12' );
	} );
	function editorFixture( saved = [] ) {
		let update;
		const unsubscribe = jest.fn(), redraw = jest.fn();
		const bridge = {
			editor: {
				stateManager: { subscribe: ( name, fn ) => {
					expect( name ).toBe( 'layers' );
					update = fn;
					return unsubscribe;
				} },
				canvasManager: { redraw }
			},
			session: { getWikiImageContext: () => ( { ...bundle, id: 'card', saved } ) }
		};
		images.openEditor( bridge, saved );
		return { bridge, update, unsubscribe, redraw };
	}
	const settled = () => new Promise( resolve => setTimeout( resolve, 0 ) );

	test( 'recovers an unsaved image, skips geometry edits and checks again on Redo', async () => {
		const { bridge, update, unsubscribe } = editorFixture();
		const layers = surface().layers;
		update( layers );
		await settled();
		expect( images.get( pin ) ).toBe( img );
		expect( window.fetch.mock.calls[ 0 ][ 0 ] ).not.toContain( 'ownerid=' );
		update( [ layers[ 1 ], { ...layers[ 0 ], rotation: 90 } ] );
		expect( window.fetch ).toHaveBeenCalledTimes( 1 );
		update( [] );
		expect( images.get( pin ) ).toBeUndefined();
		update( layers );
		await settled();
		expect( window.fetch ).toHaveBeenCalledTimes( 2 );
		bridge.stopWikiImages();
		expect( unsubscribe ).toHaveBeenCalledTimes( 1 );
		expect( images.get( pin ) ).toBeUndefined();
	} );

	test( 'an already decoded picker selection needs no second request', () => {
		const { bridge, update } = editorFixture();
		images.prime( pin, img );
		update( surface().layers );
		expect( window.fetch ).not.toHaveBeenCalled();
		bridge.stopWikiImages();
	} );

	test( 'a cross-page import with the same layer ID resolves its own upload and Undo checks the saved owner', async () => {
		const layers = surface().layers, { bridge, update } = editorFixture( layers );
		await settled();
		const other = { ...pin, pageId: 8 };
		update( [ { ...layers[ 0 ], wikiImage: other } ] );
		await settled();
		expect( images.get( other ) ).toBe( img );
		expect( images.get( pin ) ).toBeUndefined();
		update( layers );
		await settled();
		const urls = window.fetch.mock.calls.map( args => new URL( args[ 0 ], 'https://example.invalid' ).searchParams );
		expect( urls.map( query => query.get( 'pageid' ) ) ).toEqual( [ '7', '8', '7' ] );
		expect( urls.map( query => query.get( 'ownerid' ) ) ).toEqual( [ '12', null, '12' ] );
		bridge.stopWikiImages();
	} );

	test.each( [ 'undo', 'close' ] )( 'ignores a pending recovery after %s', async action => {
		const { bridge, update, redraw } = editorFixture();
		update( surface().layers );
		if ( action === 'undo' ) { update( [] ); } else { bridge.stopWikiImages(); }
		await settled();
		expect( window.fetch.mock.calls[ 0 ][ 1 ].signal.aborted ).toBe( true );
		expect( images.get( pin ) ).toBeUndefined();
		expect( redraw ).not.toHaveBeenCalled();
	} );
	test( 'a disposed view never paints a late response', async () => {
		const draw = jest.fn(), fail = jest.fn();
		const dispose = images.inline( document.createElement( 'canvas' ), surface(), bundle, draw, fail );
		dispose();
		await new Promise( resolve => setTimeout( resolve, 0 ) );
		expect( draw ).not.toHaveBeenCalled();
		expect( fail ).not.toHaveBeenCalled();
	} );
} );
