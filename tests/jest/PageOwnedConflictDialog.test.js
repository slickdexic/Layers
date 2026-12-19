'use strict';
const Dialog = require( '../../resources/ext.layers.editor/PageOwnedConflictDialog.js' );

describe( 'PageOwnedConflictDialog', () => {
	const canvas = { width: 640, height: 480 };
	const note = { id: 'a', type: 'text', text: '<button>unsafe</button>', x: 125, y: 190 };
	const pin = { id: 'b', type: 'marker', x: 340, y: 80 };
	const mine = { canvas, layers: [ note, pin ] };
	const saved = { canvas, layers: [ { ...note, x: 156, fontSize: 28 } ] };
	const changes = [ { name: 'Note', mine, saved, page: 1, layerId: 'a' },
		{ name: 'Pin', mine, saved, page: 2, layerId: 'b' } ];
	const original = JSON.stringify( changes );
	const get = selector => document.querySelector( 'dialog ' + selector );
	const buttons = () => document.querySelectorAll( 'dialog button' );
	const radios = () => Array.from( document.querySelectorAll( 'dialog input' ) );
	const { msg } = mw;
	const { LayerRenderer } = window.Layers;
	const { IntersectionObserver } = window;
	let view, editor, paint, release, context, load;
	beforeEach( () => {
		HTMLDialogElement.prototype.showModal = jest.fn( function () { this.open = true; } );
		HTMLDialogElement.prototype.close = jest.fn( function () { this.open = false; } );
		mw.msg = ( ...args ) => args.join( ' ' );
		paint = jest.fn();
		release = jest.fn();
		window.IntersectionObserver = undefined;
		window.Layers.LayerRenderer = jest.fn( ( ctx, config ) => {
			load = config.onImageLoad;
			return { drawLayer: paint, destroy: release };
		} );
		context = Object.fromEntries( [ 'clearRect', 'save', 'scale', 'translate', 'drawImage',
			'fillRect', 'restore', 'beginPath', 'rect', 'stroke' ].map( key => [ key, jest.fn() ] ) );
		jest.spyOn( HTMLCanvasElement.prototype, 'getContext' ).mockReturnValue( context );
		editor = {
			apiManager: { pageOwnedBridge: { session: { _pdf: { page: 1 } } } },
			canvasManager: {
				backgroundImage: {},
				getLayerBounds: layer => ( { left: layer.x, top: layer.y, right: layer.x + 70, bottom: layer.y + 20 } )
			},
			save: jest.fn()
		};
		view = new Dialog( editor );
	} );
	afterEach( () => {
		view.dispose();
		expect( JSON.stringify( changes ) ).toBe( original );
		expect( editor.save ).not.toHaveBeenCalled();
		mw.msg = msg;
		window.Layers.LayerRenderer = LayerRenderer;
		window.IntersectionObserver = IntersectionObserver;
		jest.restoreAllMocks();
	} );

	it( 'asks first, then requires a deliberate choice for every difference', async () => {
		const result = view.choose( changes );
		const [ apply ] = buttons();
		expect( document.activeElement ).toBe( apply );
		expect( apply.textContent ).toBe( 'layers-conflict-review' );
		expect( paint ).not.toHaveBeenCalled();
		apply.click();
		expect( buttons() ).toHaveLength( 2 );
		expect( apply.textContent ).toBe( 'layers-conflict-apply' );
		expect( get( 'legend' ).textContent ).toContain( '1 Note' );
		expect( get( 'fieldset' ).textContent ).toContain( note.text );
		expect( get( 'fieldset:last-child' ).textContent ).toContain( 'layers-conflict-removed' );
		expect( get( 'fieldset' ).textContent ).toContain( 'layers-prop-font-size 28' );
		expect( get( 'fieldset:last-child' ).textContent ).toContain( 'layers-prop-marker-value 1' );
		const options = radios();
		expect( document.activeElement ).toBe( options[ 0 ] );
		expect( options.map( opt => opt.checked ) ).toEqual( [ false, false, false, false ] );
		options[ 1 ].click();
		expect( apply.disabled ).toBe( true );
		options[ 0 ].click();
		options[ 3 ].click();
		expect( apply.disabled ).toBe( false );
		apply.click();
		expect( await result ).toEqual( [ 'mine', 'saved' ] );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
		expect( release ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'uses matched crops, outlines edited layers, and never borrows another PDF page background', async () => {
		const result = view.choose( changes, false );
		expect( context.translate.mock.calls[ 0 ] ).toEqual( context.translate.mock.calls[ 1 ] );
		expect( context.rect ).toHaveBeenCalledTimes( 3 );
		expect( context.drawImage ).toHaveBeenCalledTimes( 2 );
		expect( context.fillRect ).toHaveBeenCalledTimes( 2 );
		expect( paint ).toHaveBeenNthCalledWith( 1, pin );
		expect( paint ).toHaveBeenNthCalledWith( 2, note );
		expect( paint ).toHaveBeenNthCalledWith( 3, saved.layers[ 0 ] );
		paint.mockClear();
		load();
		expect( paint ).toHaveBeenCalledTimes( 1 );
		document.querySelector( 'dialog' ).dispatchEvent( new Event( 'cancel' ) );
		expect( await result ).toBeNull();
		load();
		expect( paint ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'releases offscreen canvases and ignores callbacks after cancellation', async () => {
		let visible;
		const disconnect = jest.fn();
		window.IntersectionObserver = jest.fn( fn => {
			visible = isIntersecting => fn( [ { isIntersecting, target: get( 'canvas' ) } ] );
			return { observe: jest.fn(), disconnect };
		} );
		const result = view.choose( changes, false );
		expect( paint ).not.toHaveBeenCalled();
		visible( true );
		visible( true );
		expect( paint ).toHaveBeenCalledTimes( 2 );
		visible( false );
		expect( release ).toHaveBeenCalledTimes( 1 );
		visible( true );
		radios()[ 0 ].click();
		buttons()[ 1 ].click();
		expect( await result ).toBeNull();
		expect( disconnect ).toHaveBeenCalled();
		expect( release ).toHaveBeenCalledTimes( 2 );
		visible( true );
		expect( paint ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'blocks selection after a failed preview without exposing internal errors', async () => {
		paint.mockImplementationOnce( () => { throw new Error( 'secret' ); } );
		const result = view.choose( changes.slice( 0, 1 ), false );
		expect( get( '[role=alert]' ).textContent ).toBe( 'layers-conflict-unsafe' );
		radios()[ 0 ].click();
		expect( buttons()[ 0 ].disabled ).toBe( true );
		view.dispose();
		expect( await result ).toBeNull();
	} );

	it( 'revalidates before revealing either snapshot and rejects if access changed', async () => {
		const denied = new Error( 'denied' );
		const validate = jest.fn().mockRejectedValue( denied );
		const result = view.choose( changes, true, validate );
		expect( validate ).not.toHaveBeenCalled();
		expect( get( 'fieldset' ) ).toBeNull();
		buttons()[ 0 ].click();
		expect( buttons()[ 0 ].disabled ).toBe( true );
		await expect( result ).rejects.toBe( denied );
		expect( paint ).not.toHaveBeenCalled();
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );

	it( 'cancels a pending permission check without exposing a late preview', async () => {
		let allow;
		const result = view.choose( changes, false, () => new Promise( resolve => { allow = resolve; } ) );
		buttons()[ 1 ].click();
		allow();
		expect( await result ).toBeNull();
		expect( paint ).not.toHaveBeenCalled();
	} );

	it( 'cancels outstanding choices on disposal or replacement', async () => {
		const result = view.choose( changes );
		expect( await view.choose( [] ) ).toBeNull();
		expect( await result ).toBeNull();
		HTMLDialogElement.prototype.showModal.mockImplementation( () => { throw new Error(); } );
		expect( await view.choose( changes ) ).toBeNull();
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );
} );
