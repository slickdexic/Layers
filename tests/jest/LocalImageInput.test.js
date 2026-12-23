'use strict';

require( '../../resources/ext.layers.editor/canvas/LocalImageInput.js' );
require( '../../resources/ext.layers.editor/LayersValidator.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
const Toolbar = require( '../../resources/ext.layers.editor/Toolbar.js' );

describe( 'Local images on the editable canvas', () => {
	let cm, editor, input, file, originalMw;
	const layer = () => ( { name: '', originalWidth: 80, originalHeight: 40 } );
	const transfer = ( type, target, files = [], html = '', text = '' ) => {
		const e = new Event( type, { bubbles: true, cancelable: true } );
		const data = { files, types: files.length ? [ 'Files' ] : [ 'text/uri-list' ], setData: jest.fn(),
			getData: mime => mime === 'text/html' ? html : text };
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

	describe( 'native image Paste addressed to a stale toolbar caret', () => {
		const original = window.ClipboardEvent;
		let bar, button;
		const shortcut = ( target = cm.container, isTrusted = true ) =>
			input.nativeShortcut( { key: 'v', target, isTrusted, ctrlKey: true } );
		const paste = ( target = button, isTrusted = true, files = [ file ] ) => {
			const preventDefault = jest.fn();
			input.handleClipboard( { type: 'paste', target, isTrusted, preventDefault,
				clipboardData: { files, getData: () => '' } } );
			return preventDefault;
		};
		beforeEach( () => {
			window.ClipboardEvent = Event;
			bar = editor.toolbar.container = document.createElement( 'div' );
			bar.innerHTML = '<button>Import Image</button>';
			button = bar.firstChild;
			document.body.appendChild( bar );
			cm.container.focus();
		} );
		afterEach( () => {
			window.ClipboardEvent = original;
			window.getSelection().removeAllRanges();
		} );

		it.each( [ 'body', 'toolbar' ] )( 'accepts one PNG from the focused canvas via the %s', location => {
			const target = location === 'body' ? document.body : button;
			shortcut();
			expect( paste( target ) ).toHaveBeenCalledTimes( 1 );
			expect( paste( target ) ).not.toHaveBeenCalled();
			expect( editor.toolbar.handleImageImport ).toHaveBeenCalledTimes( 1 );
			expect( editor.toolbar.handleImageImport.mock.calls[ 0 ][ 0 ] ).toBe( file );
		} );

		it( 'still refuses a page turn during image decoding', () => {
			shortcut();
			paste();
			const options = editor.toolbar.handleImageImport.mock.calls[ 0 ][ 1 ];
			expect( options.current() ).toBe( true );
			editor.pageNavigationGeneration++;
			expect( options.current() ).toBe( false );
		} );

		it( 'leaves text, dialogs, menus, controls and other editors alone', () => {
			bar.insertAdjacentHTML( 'beforeend', '<div role="menu"><b></b></div><div role="dialog"><em></em></div>' +
				'<span contenteditable="true"><strong></strong></span><input><textarea></textarea><select></select>' );
			const elsewhere = document.createElement( 'button' );
			document.body.appendChild( elsewhere );
			for ( const target of [ elsewhere, ...bar.querySelectorAll( 'b, em, strong, input, textarea, select' ) ] ) {
				shortcut();
				expect( paste( target ) ).not.toHaveBeenCalled();
			}
			window.getSelection().selectAllChildren( button );
			shortcut();
			expect( paste() ).not.toHaveBeenCalled();
			expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
		} );

		it( 'requires a live, trusted shortcut and unchanged destination and focus', async () => {
			expect( paste() ).not.toHaveBeenCalled();
			shortcut( cm.container, false );
			paste();
			shortcut();
			paste( button, false );
			shortcut();
			paste( button, true, [] );
			shortcut();
			paste( button, true, [ new File( [ 'x' ], 'note.txt', { type: 'text/plain' } ) ] );
			shortcut();
			editor.pageNavigationGeneration++;
			paste();
			shortcut();
			editor.layerSetManager._switchGeneration = 1;
			paste();
			shortcut();
			button.focus();
			paste();
			shortcut( button );
			cm.container.focus();
			paste( document.body );
			shortcut();
			await new Promise( resolve => setTimeout( resolve, 5 ) );
			paste();
			expect( editor.toolbar.handleImageImport ).not.toHaveBeenCalled();
			expect( cm.pasteFromClipboard ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'plain text on the focused canvas', () => {
		const paste = text => transfer( 'paste', cm.canvas, [], '<b>Ignored formatting</b>', text );
		beforeEach( () => {
			mw.config = { get: jest.fn() };
			cm.canvas.width = 800;
			cm.canvas.height = 600;
			cm.currentStyle = { fontFamily: 'Arial', fontSize: 18, color: '#123456' };
			cm.clipboardController = { commit: jest.fn(), clipboard: [ { id: 'other' } ] };
			editor.layers = [ { id: 'box' } ];
			editor.apiManager = { generateLayerId: () => 'new' };
			editor.layerPanel = { announceToScreenReader: jest.fn() };
			cm.getLayerBounds = layer => ( { x: 0, y: layer.type === 'text' ? -15 : 0,
				width: layer.width || 120, height: layer.height || 18 } );
		} );

		it( 'adds a literal centred layer without replacing the prior selection or clipboard', () => {
			const text = 'Valve 2 – 25 °C 🔧';
			paste( text );
			expect( cm.clipboardController.commit ).toHaveBeenCalledTimes( 1 );
			expect( cm.clipboardController.commit ).toHaveBeenCalledWith( [
				{ ...cm.currentStyle, type: 'text', id: 'new', visible: true, text, x: 240, y: 256 },
				{ id: 'box' }
			], [ 'new' ] );
			expect( cm.clipboardController.clipboard ).toEqual( [ { id: 'other' } ] );
			expect( editor.layerPanel.announceToScreenReader ).toHaveBeenCalledWith( 'layers-paste-text-done' );
		} );

		it( 'keeps line breaks in one borderless editable text box', () => {
			paste( 'Step 1\r\n\r\nStep 2' );
			expect( cm.clipboardController.commit ).toHaveBeenCalledWith( [
				expect.objectContaining( { type: 'textbox', text: 'Step 1\n\nStep 2', strokeWidth: 0, fill: 'transparent' } ),
				{ id: 'box' }
			], [ 'new' ] );
		} );

		it.each( [ ' ', '{{pressure}}', 'Next {{ Station 1 }}', 'A'.repeat( 1001 ), '@valve',
			'\uFFFC', 'A\u202EB', '&amp;lt;iframe&amp;gt;', 'javascript:example', '<img src=x>' ] )(
			'refuses invalid, empty or automatically bound text %# without a history entry', text => {
				paste( text );
				expect( cm.clipboardController.commit ).not.toHaveBeenCalled();
				expect( mw.notify ).toHaveBeenCalledTimes( 1 );
				if ( text.includes( '{{' ) ) {
					expect( mw.notify ).toHaveBeenCalledWith( 'layers-paste-text-field', expect.any( Object ) );
				}
			} );

		it( 'preserves native input, file and layer paste priorities', () => {
			const marker = transfer( 'copy', cm.canvas ).clipboardData.setData.mock.calls[ 1 ][ 1 ];
			transfer( 'paste', cm.canvas, [], marker, 'fallback' );
			expect( cm.pasteFromClipboard ).toHaveBeenCalledTimes( 1 );
			transfer( 'paste', cm.canvas, [ file ], '', 'fallback' );
			expect( editor.toolbar.handleImageImport ).toHaveBeenCalledTimes( 1 );
			for ( const el of document.querySelectorAll( 'input, textarea, b, button' ) ) {
				expect( transfer( 'paste', el, [], '', 'typing' ).defaultPrevented ).toBe( false );
			}
			expect( cm.clipboardController.commit ).not.toHaveBeenCalled();
		} );

		it( 'refuses on loading, limit and geometry failures', () => {
			editor.pendingPdfPage = 2;
			paste( 'Legacy' );
			editor.pendingPdfPage = null;
			editor.apiManager.pageOwnedBridge = { session: { getStatus: () => ( { phase: 'ready' } ) },
				pdfCoordinator: { turnPending: true } };
			paste( 'Reading destination' );
			editor.apiManager.pageOwnedBridge = null;
			mw.config.get.mockReturnValueOnce( 1 );
			paste( 'No more room' );
			cm.canvas.width = 80;
			paste( 'Cannot fit' );
			expect( cm.clipboardController.commit ).not.toHaveBeenCalled();
		} );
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

	it( 'refuses empty and HTML-only paste, another editor and an obsolete copy', () => {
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

	const changes = [
		[ 'another PDF page', () => { editor.page = 2; } ],
		[ 'page round trip', () => { editor.pageNavigationGeneration++; } ],
		[ 'set round trip', () => { editor.layerSetManager._switchGeneration = 3; } ],
		[ 'new set', () => { editor.stateManager.get.mockReturnValue( 'New set' ); } ],
		[ 'read only', () => { editor.config = { pageOwned: { readOnly: true } }; } ],
		[ 'new session', () => { editor.apiManager = { pageOwnedBridge: { session: { getStatus: () => null } } }; } ]
	];

	it.each( changes )( 'rejects a late file after %s', async ( reason, change ) => {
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

	it.each( changes )( 'refuses a late picker result after %s', async ( reason, change ) => {
		const toolbar = Object.create( Toolbar.prototype );
		toolbar.editor = editor;
		cm.events = { localImages: input };
		editor.stateManager.addLayer = jest.fn();
		editor.saveState = jest.fn();
		toolbar.readFileAsDataURL = async () => 'data:image/png;base64,AAAA';
		toolbar.loadImage = async () => ( { naturalWidth: 80, naturalHeight: 40 } );
		const pending = toolbar.handleImageImport( file );
		change();
		await pending;
		expect( editor.stateManager.addLayer ).not.toHaveBeenCalled();
		expect( editor.saveState ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledTimes( 1 );
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-import-image-changed', { type: 'error', classes: 'layers-local-image-error' } );
	} );

	it.each( [ 'decode', 'failure', 'closed' ] )( 'guards picker completion during %s', async step => {
		const toolbar = Object.create( Toolbar.prototype );
		toolbar.editor = editor;
		cm.events = { localImages: input };
		editor.stateManager.addLayer = jest.fn();
		toolbar.readFileAsDataURL = async () => 'data:image/png;base64,AAAA';
		toolbar.loadImage = async () => {
			if ( step === 'closed' ) {
				input.destroy();
			} else {
				editor.pageNavigationGeneration++;
			}
			if ( step === 'failure' ) {
				throw new Error( 'late failure' );
			}
			return { naturalWidth: 80, naturalHeight: 40 };
		};
		await toolbar.handleImageImport( file );
		expect( editor.stateManager.addLayer ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledTimes( step === 'closed' ? 0 : 1 );
		if ( step !== 'closed' ) {
			expect( mw.notify.mock.calls[ 0 ][ 0 ] ).toBe( 'layers-import-image-changed' );
		}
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
