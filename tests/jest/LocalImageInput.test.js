'use strict';

require( '../../resources/ext.layers.editor/canvas/LocalImageInput.js' );
const Toolbar = require( '../../resources/ext.layers.editor/Toolbar.js' );

describe( 'Local images on the editable canvas', () => {
	let cm, editor, input, file, originalMw;
	const layer = () => ( { name: '', originalWidth: 80, originalHeight: 40 } );
	const transfer = ( type, target, files = [], html = '' ) => {
		const e = new Event( type, { bubbles: true, cancelable: true } );
		const data = { files, types: files.length ? [ 'Files' ] : [ 'text/uri-list' ], setData: jest.fn(),
			getData: mime => mime === 'text/html' ? html : '' };
		Object.assign( e, { clipboardData: data, dataTransfer: data } );
		target.dispatchEvent( e );
		return e;
	};

	beforeEach( () => {
		originalMw = global.mw;
		global.mw = { msg: k => k, notify: jest.fn() };
		document.body.innerHTML = '<div tabindex="-1"><canvas></canvas><input><textarea></textarea>' +
			'<div contenteditable="true"><b></b></div><dialog><button></button></dialog></div>';
		const container = document.body.firstChild;
		const canvas = container.firstChild;
		canvas.getBoundingClientRect = () => ( { left: -300, right: 700, top: -200, bottom: 600 } );
		container.getBoundingClientRect = () => ( { left: 100, right: 500, top: 100, bottom: 500 } );
		editor = {
			page: 1, pageNavigationGeneration: 2, layerSetManager: {}, addLayer: jest.fn(),
			stateManager: { get: jest.fn( () => 'Station' ) }, toolbar: { handleImageImport: jest.fn() }
		};
		cm = {
			editor, canvas, container, getMousePoint: () => ( { x: 201, y: 349 } ),
			getMousePointFromClient: ( x, y ) => ( { x: ( x + 300 ) / 2, y: ( y + 200 ) / 2 } ),
			pasteFromClipboard: jest.fn(), copySelected: jest.fn(), cutSelected: jest.fn(),
			getSelectedLayerIds: () => [ 'box' ], redraw: jest.fn()
		};
		editor.canvasManager = cm;
		file = new File( [ 'x' ], 'image.png', { type: 'image/png' } );
		input = new window.Layers.Canvas.LocalImageInput( cm );
	} );

	afterEach( () => {
		input.destroy();
		document.body.replaceChildren();
		global.mw = originalMw;
	} );

	it( 'centres a screenshot on the visible portion and clamps a drop at an edge', () => {
		transfer( 'paste', cm.container, [ file ] );
		transfer( 'drop', cm.canvas, [ file ] );
		const pasted = layer(), dropped = layer();
		const calls = editor.toolbar.handleImageImport.mock.calls;
		calls[ 0 ][ 1 ].place( pasted );
		calls[ 1 ][ 1 ].place( dropped );
		expect( pasted ).toMatchObject( { x: 260, y: 230, name: 'layers-local-image-name' } );
		expect( dropped ).toMatchObject( { x: 200, y: 310 } );
		const large = { ...layer(), originalWidth: 800, originalHeight: 400 };
		calls[ 0 ][ 1 ].place( large );
		expect( large ).toMatchObject( { x: 200, y: 200, width: 200, height: 100 } );
	} );

	it( 'keeps layer contents local and gives a newer image precedence without custom formats', () => {
		for ( const type of [ 'copy', 'cut' ] ) {
			const event = transfer( type, cm.container );
			expect( event.clipboardData.setData ).toHaveBeenCalledWith( 'text/plain', '' );
			expect( event.clipboardData.setData ).toHaveBeenCalledTimes( 2 );
			const [ format, marker ] = event.clipboardData.setData.mock.calls[ 1 ];
			expect( format ).toBe( 'text/html' );
			expect( marker ).toMatch( /^<span data-layers-clipboard="[a-f0-9]{32}"><\/span>$/ );
			transfer( 'paste', cm.container, [], '<html>' + marker + '</html>' );
			transfer( 'paste', cm.container, [ file ], marker );
		}
		expect( cm.copySelected ).toHaveBeenCalledTimes( 1 );
		expect( cm.cutSelected ).toHaveBeenCalledTimes( 1 );
		expect( cm.pasteFromClipboard ).toHaveBeenCalledTimes( 2 );
		expect( editor.toolbar.handleImageImport ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'refuses an empty paste, ordinary text, another editor and an obsolete copy', () => {
		const old = transfer( 'copy', cm.canvas ).clipboardData.setData.mock.calls[ 1 ][ 1 ];
		const current = transfer( 'cut', cm.canvas ).clipboardData.setData.mock.calls[ 1 ][ 1 ];
		expect( current ).not.toBe( old );
		for ( const html of [ '', '<b>Station</b>', old ] ) {
			transfer( 'paste', cm.canvas, [], html );
		}
		input.destroy();
		input = new window.Layers.Canvas.LocalImageInput( cm );
		transfer( 'paste', cm.canvas, [], current );
		expect( cm.pasteFromClipboard ).not.toHaveBeenCalled();
		expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledTimes( 4 );
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-local-image-empty',
			{ type: 'error', classes: 'layers-local-image-error' } );
	} );

	it( 'requires a matching marker for keyboard paste with focus in the layer list', () => {
		const target = document.createElement( 'button' );
		document.body.appendChild( target );
		const original = window.ClipboardEvent;
		try {
			window.ClipboardEvent = undefined;
			expect( input.nativeShortcut( { target, key: 'v' } ) ).toBe( false );
			window.ClipboardEvent = Event;
			expect( input.nativeShortcut( { target, key: 'v' } ) ).toBe( true );
		} finally {
			window.ClipboardEvent = original;
		}
		transfer( 'paste', target );
		expect( cm.pasteFromClipboard ).not.toHaveBeenCalled();
		transfer( 'paste', target, [ file ] );
		expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
	} );

	it( 'leaves form, linked text, dialog and other drop targets alone', () => {
		for ( const node of document.querySelectorAll( 'input, textarea, b, button' ) ) {
			for ( const type of [ 'copy', 'cut', 'paste', 'drop' ] ) {
				expect( transfer( type, node, [ file ] ).defaultPrevented ).toBe( false );
			}
		}
		expect( cm.cutSelected ).not.toHaveBeenCalled();
		expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
	} );

	it( 'prevents navigation and refuses multiple images without falling back to layer paste', () => {
		expect( transfer( 'drop', cm.canvas ).defaultPrevented ).toBe( true );
		transfer( 'paste', cm.canvas, [ file, file ] );
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-local-image-single', { type: 'error', classes: 'layers-local-image-error' } );
		expect( cm.pasteFromClipboard ).not.toHaveBeenCalled();
		expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'another PDF page', () => { editor.page = 2; } ],
		[ 'page round trip', () => { editor.pageNavigationGeneration++; } ],
		[ 'set round trip', () => { editor.layerSetManager._switchGeneration = 3; } ],
		[ 'new set', () => { editor.stateManager.get.mockReturnValue( 'New set' ); } ],
		[ 'read only', () => { editor.config = { pageOwned: { readOnly: true } }; } ],
		[ 'new session', () => { editor.apiManager = { pageOwnedBridge: { session: { getStatus: () => null } } }; } ]
	] )( 'rejects a late file after %s', async ( reason, change ) => {
		const toolbar = Object.create( Toolbar.prototype );
		editor.toolbar = toolbar;
		toolbar.editor = editor;
		toolbar.readFileAsDataURL = async () => 'data:image/png;base64,AAAA';
		toolbar.loadImage = async () => ( { naturalWidth: 80, naturalHeight: 40 } );
		const handler = jest.spyOn( toolbar, 'handleImageImport' );
		transfer( 'drop', cm.canvas, [ file ] );
		change();
		await handler.mock.results[ 0 ].value;
		expect( editor.addLayer ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-local-image-changed', { type: 'error', classes: 'layers-local-image-error' } );
	} );

	it( 'stops without a notice on close and detaches listeners', () => {
		transfer( 'paste', cm.canvas, [ file ] );
		const request = editor.toolbar.handleImageImport.mock.calls[ 0 ][ 1 ];
		expect( request.current() ).toBe( true );
		input.destroy();
		expect( request.current() ).toBe( false );
		transfer( 'paste', cm.canvas, [ file ] );
		expect( editor.toolbar.handleImageImport ).toHaveBeenCalledTimes( 1 );
		expect( mw.notify ).not.toHaveBeenCalled();
	} );
} );
