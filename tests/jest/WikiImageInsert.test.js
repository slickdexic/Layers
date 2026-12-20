'use strict';

const Toolbar = require( '../../resources/ext.layers.editor/Toolbar.js' );
require( '../../resources/ext.layers.editor/ui/WikiImagePicker.js' );
require( '../../resources/ext.layers.editor/ui/WikiImageInsert.js' );

describe( 'Insert wiki image from the page-owned toolbar', () => {
	const { showModal, close } = HTMLDialogElement.prototype;
	const { createObjectURL, revokeObjectURL } = URL;
	const { fetch, mw: mediaWiki } = window;
	const { WikiImages } = window.Layers;
	const pin = { pageId: 51, timestamp: '20261201040506', sha1: '1'.repeat( 31 ) };
	const result = { ...pin, name: 'Valve.png', url: 'https://example.org/never-fetch' };
	const image = { naturalWidth: 1600, naturalHeight: 800 };
	const source = '/w/api.php?action=layerswikiimage&format=json&pageid=51&timestamp=' + pin.timestamp + '&sha1=' + pin.sha1;
	const target = () => document.querySelector( '.layers-insert-wiki-image' );
	const submit = () => document.querySelector( 'dialog button:last-child' );
	const find = async () => {
		toolbar.createActionGroup();
		target().click();
		const input = document.querySelector( 'dialog [type="search"]' );
		input.value = 'Val';
		input.dispatchEvent( new Event( 'input' ) );
		await jest.advanceTimersByTimeAsync( 250 );
	};
	const choose = async () => {
		await find();
		document.querySelector( 'dialog [type="radio"]' ).click();
		submit().click();
		await jest.advanceTimersByTimeAsync( 0 );
	};
	let editor, toolbar, get, prime, status;

	beforeEach( () => {
		jest.useFakeTimers();
		window.mw = {
			config: { get: jest.fn( key => key === 'wgLayersWikiImages' ) },
			msg: key => key,
			util: { wikiScript: () => '/w/api.php' }
		};
		HTMLDialogElement.prototype.showModal = function () { this.open = true; };
		HTMLDialogElement.prototype.close = function () { this.open = false; };
		window.fetch = jest.fn().mockResolvedValue( { status: 200, blob: async () => ( { type: 'image/png; charset=utf-8' } ) } );
		URL.createObjectURL = jest.fn( () => 'blob:temporary' );
		URL.revokeObjectURL = jest.fn();
		get = jest.fn().mockResolvedValue( { layerswikiimage: { items: [ result ] } } );
		prime = jest.fn();
		window.Layers.WikiImages = { prime };
		status = { phase: 'ready', readOnly: false };
		editor = {
			config: { pageOwned: {} }, page: 2,
			apiManager: { api: { get }, pageOwnedBridge: { session: { getStatus: () => status } } },
			canvasManager: {
				canvas: { getBoundingClientRect: () => ( { left: -100, right: 700, top: -50, bottom: 550 } ) },
				container: { getBoundingClientRect: () => ( { left: 0, right: 400, top: 0, bottom: 300 } ) },
				getMousePointFromClient: ( x, y ) => ( { x: ( x + 100 ) / 2, y: ( y + 50 ) / 2 } ),
				redraw: jest.fn()
			},
			addLayer: jest.fn()
		};
		toolbar = Object.assign( Object.create( Toolbar.prototype ), {
			editor, container: document.createElement( 'div' ), dialogCleanups: [],
			loadImage: jest.fn().mockResolvedValue( image )
		} );
		document.body.append( toolbar.container );
	} );

	afterEach( () => {
		toolbar.destroy();
		toolbar.container.remove();
		window.mw = mediaWiki;
		window.fetch = fetch;
		window.Layers.WikiImages = WikiImages;
		HTMLDialogElement.prototype.showModal = showModal;
		HTMLDialogElement.prototype.close = close;
		URL.createObjectURL = createObjectURL;
		URL.revokeObjectURL = revokeObjectURL;
		jest.useRealTimers();
	} );

	it.each( [ 'disabled', 'legacy', 'readOnly' ] )( 'keeps Import Image alone for %s', reason => {
		if ( reason === 'disabled' ) { mw.config.get.mockReturnValue( 'true' ); }
		if ( reason === 'legacy' ) { delete editor.config.pageOwned; }
		if ( reason === 'readOnly' ) { editor.config.pageOwned.readOnly = true; }
		toolbar.createActionGroup();
		expect( toolbar.importImageButton.isConnected ).toBe( true );
		expect( target() ).toBeNull();
	} );

	it( 'searches for lazy previews beside Import Image and rechecks the upload before adding one selected layer', async () => {
		await find();
		expect( target() ).toBe( toolbar.importImageButton.nextElementSibling );
		expect( target().textContent ).toBe( 'layers-wiki-image-title' );
		expect( target().getAttribute( 'aria-haspopup' ) ).toBe( 'dialog' );
		expect( get ).toHaveBeenCalledWith( { action: 'layerswikiimage', search: 'Val', formatversion: 2 } );
		const preview = document.querySelector( 'dialog img' );
		expect( preview.loading ).toBe( 'lazy' );
		expect( preview.src ).toBe( location.origin + source + '&thumb=1' );
		document.querySelector( 'dialog [type="radio"]' ).click();
		submit().click();
		await jest.advanceTimersByTimeAsync( 0 );
		expect( window.fetch ).toHaveBeenCalledWith( source, expect.objectContaining( {
			cache: 'no-store', mode: 'same-origin', redirect: 'error'
		} ) );
		expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:temporary' );
		expect( prime ).toHaveBeenCalledWith( pin, image );
		expect( prime.mock.invocationCallOrder[ 0 ] ).toBeLessThan( editor.addLayer.mock.invocationCallOrder[ 0 ] );
		expect( editor.addLayer ).toHaveBeenCalledTimes( 1 );
		expect( editor.addLayer.mock.calls[ 0 ][ 0 ] ).toEqual( {
			type: 'image', wikiImage: pin, originalWidth: 1600, originalHeight: 800,
			x: 70, y: 60, width: 160, height: 80, opacity: 1, rotation: 0, visible: true, locked: false,
			preserveAspectRatio: true
		} );
		expect( editor.canvasManager.redraw ).toHaveBeenCalledTimes( 1 );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );

	it( 'does not display malformed file identities', async () => {
		get.mockResolvedValue( { layerswikiimage: { items: [
			{ ...result, pageId: -1 }, { ...result, timestamp: 'bad' }, { ...result, sha1: 'bad' }
		] } } );
		await find();
		expect( document.querySelector( 'dialog img' ) ).toBeNull();
		expect( submit().disabled ).toBe( true );
	} );

	it.each( [ 'hidden', 'active format', 'decode error', 'no pixels', 'outside canvas' ] )(
		'adds no blank layer when image unavailable (%s)', async reason => {
			if ( reason === 'hidden' ) { window.fetch.mockResolvedValue( { status: 403 } ); }
			if ( reason === 'active format' ) {
				window.fetch.mockResolvedValue( { status: 200, blob: async () => ( { type: 'image/svg+xml' } ) } );
			}
			if ( reason === 'decode error' ) { toolbar.loadImage.mockRejectedValue( Error( 'private' ) ); }
			if ( reason === 'no pixels' ) { toolbar.loadImage.mockResolvedValue( { naturalWidth: 0 } ); }
			if ( reason === 'outside canvas' ) {
				editor.canvasManager.container.getBoundingClientRect = () => ( { left: 800, right: 900, top: 0, bottom: 300 } );
			}
			await choose();
			expect( document.querySelector( 'dialog [role="status"]' ).textContent ).toBe( 'layers-wiki-image-unavailable' );
			expect( prime ).not.toHaveBeenCalled();
			expect( editor.addLayer ).not.toHaveBeenCalled();
			expect( URL.createObjectURL.mock.calls.length ).toBe( URL.revokeObjectURL.mock.calls.length );
		}
	);

	it.each( [ 'destroy', 'page turn', 'permission change', 'save' ] )(
		'ignores a delayed image after %s', async change => {
			let finish;
			toolbar.loadImage.mockReturnValue( new Promise( done => { finish = done; } ) );
			await choose();
			if ( change === 'destroy' ) { toolbar.destroy(); }
			if ( change === 'page turn' ) { editor.page++; }
			if ( change === 'permission change' ) { status.readOnly = true; }
			if ( change === 'save' ) { editor._savePromise = Promise.resolve(); }
			finish( image );
			await jest.advanceTimersByTimeAsync( 0 );
			expect( URL.revokeObjectURL ).toHaveBeenCalledWith( 'blob:temporary' );
			expect( prime ).not.toHaveBeenCalled();
			expect( editor.addLayer ).not.toHaveBeenCalled();
		}
	);

	it( 'aborts the pending MediaWiki search when the editor closes', async () => {
		const request = new Promise( () => {} );
		request.abort = jest.fn();
		get.mockReturnValue( request );
		await find();
		toolbar.destroy();
		expect( request.abort ).toHaveBeenCalledTimes( 1 );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );
} );
