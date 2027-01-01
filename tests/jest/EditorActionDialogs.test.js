const DialogManager = require( '../../resources/ext.layers.editor/editor/DialogManager.js' );
require( '../../resources/ext.layers.editor/GroupHierarchyHelper.js' );
const GroupManager = require( '../../resources/ext.layers.editor/GroupManager.js' );
const transfer = require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
const actions = require( '../../resources/ext.layers.editor/ui/EditorActionDialogs.js' );

describe( 'editor action dialogs', () => {
	let editor, opener, layers, current, store, draft;
	const dialog = () => document.querySelector( '.layers-action-dialog' );
	const confirm = () => dialog().querySelector( '.layers-btn-primary' );
	const select = () => dialog().querySelector( 'select' );
	const findButton = text => Array.from( dialog().querySelectorAll( 'button' ) ).find( item => item.textContent === text );

	beforeEach( () => {
		document.body.replaceChildren();
		window.mw.msg = ( key, ...values ) => [ key, ...values ].join( ' ' );
		window.Layers.SelectionTransfer = transfer;
		current = jest.fn();
		window.Layers.SelectionJson = { target: () => ( { current } ) };
		opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		layers = [ { id: 'outside', type: 'text', text: 'first', x: 10, y: 10 },
			{ id: 'parent', type: 'group', name: 'Parent', children: [ 'nested' ] },
			{ id: 'nested', type: 'group', name: 'Nested', parentGroup: 'parent', children: [ 'inside' ] },
			{ id: 'inside', type: 'textbox', text: 'second', x: 10, y: 30, parentGroup: 'nested' },
			{ id: 'locked', type: 'group', locked: true, children: [] } ];
		store = { layers, baseWidth: 4000, baseHeight: 2000 };
		draft = { surfaceId: 'surface', snapshot: { surfaces: [ { id: 'surface', kind: 'slide', layers } ] } };
		editor = { stateManager: { get: key => store[ key ], set: ( key, value ) => { store[ key ] = value; } },
			canvasManager: { canvas: document.createElement( 'canvas' ), renderLayers: jest.fn() },
			saveState: jest.fn(), markDirty: jest.fn(), layerPanel: { announceToScreenReader: jest.fn() },
			historyManager: { hasWorkingCopyHistory: () => true, recordReadingOrder: jest.fn() },
			apiManager: { downloadAsImage: jest.fn(), pageOwnedDrafts: { ready: true }, pageOwnedBridge: {
				loaded: true, session: { getStatus: () => ( { phase: 'ready' } ), getDraft: () => draft }
			} } };
		editor.dialogManager = new DialogManager( { editor } );
		editor.groupManager = new GroupManager( { editor } );
	} );

	afterEach( () => editor.dialogManager.destroy() );

	function menu( id ) {
		const items = new Map();
		actions.folderMenu( editor, [ id ], ( label, icon, action, disabled ) => items.set( label, { action, disabled } ), opener );
		return items;
	}

	test( 'moves a layer through a named folder selector and preserves geometry and other layers’ order', () => {
		menu( 'outside' ).get( 'layers-move-folder-dialog' ).action();
		expect( document.activeElement ).toBe( select() );
		expect( Array.from( select().options ).map( option => option.textContent ) ).toEqual( [ 'Parent', 'Parent / Nested' ] );
		select().value = 'nested'; confirm().click();
		expect( store.layers.map( layer => layer.id ) ).toEqual( [ 'parent', 'nested', 'inside', 'outside', 'locked' ] );
		expect( store.layers[ 3 ] ).toEqual( { ...layers[ 0 ], parentGroup: 'nested' } );
		expect( store.layers[ 1 ].children ).toEqual( [ 'inside', 'outside' ] );
		expect( editor.saveState ).toHaveBeenCalledTimes( 1 );
		expect( document.activeElement ).toBe( opener );
		menu( 'outside' ).get( 'layers-remove-from-folder' ).action();
		expect( store.layers ).toEqual( [ layers[ 1 ], layers[ 2 ], layers[ 3 ], layers[ 0 ], layers[ 4 ] ] );
		expect( editor.saveState ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'locked, current-parent and descendant destinations are excluded', () => {
		expect( actions.folderState( editor, 'nested' ) ).toEqual( { removable: true, choices: [] } );
		expect( actions.folderState( editor, 'parent' ).choices ).toEqual( [] );
		expect( actions.folderState( editor, 'locked' ).removable ).toBe( false );
		expect( menu( 'nested' ).get( 'layers-move-folder-dialog' ).disabled ).toBe( true );
	} );

	test( 'cancels or refuses changed destinations without altering layers', () => {
		menu( 'outside' ).get( 'layers-move-folder-dialog' ).action();
		select().dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } ) );
		expect( dialog() ).toBeNull();
		expect( document.activeElement ).toBe( opener );
		menu( 'outside' ).get( 'layers-move-folder-dialog' ).action();
		current.mockImplementation( () => { throw new Error( 'changed' ); } );
		confirm().click();
		expect( store.layers ).toBe( layers );
		expect( editor.saveState ).not.toHaveBeenCalled();
	} );

	test( 'JPEG dialog displays allowed dimensions and forwards size and quality to the existing download', () => {
		actions.jpeg( editor, opener );
		const quality = dialog().querySelector( 'input' );
		expect( quality.value ).toBe( '92' );
		expect( select().value ).toBe( '1' );
		expect( select().options[ 2 ].disabled ).toBe( true );
		expect( dialog().querySelector( '[role=status]' ).textContent ).toBe( 'layers-jpeg-dimensions 4000 2000' );
		quality.value = '0'; quality.dispatchEvent( new Event( 'input' ) );
		expect( confirm().disabled ).toBe( true );
		quality.value = '80'; quality.dispatchEvent( new Event( 'input' ) );
		select().value = '0.5'; select().dispatchEvent( new Event( 'change' ) );
		confirm().click();
		expect( editor.apiManager.downloadAsImage ).toHaveBeenCalledWith( { format: 'jpeg', scale: 0.5, quality: 0.8 } );
		expect( editor.saveState ).not.toHaveBeenCalled();
	} );

	test( 'JPEG refuses unsupported sizes and retains the prior focus', () => {
		store.baseWidth = store.baseHeight = 100000;
		actions.jpeg( editor, opener );
		expect( confirm().disabled ).toBe( true );
		findButton( 'layers-cancel' ).click();
		expect( document.activeElement ).toBe( opener );
		expect( editor.apiManager.downloadAsImage ).not.toHaveBeenCalled();
	} );

	test( 'offers native reading order and changes only the logical sequence', () => {
		expect( actions.readingAvailable( editor ) ).toBe( true );
		actions.readingOrder( editor, opener );
		expect( Array.from( select().options ).map( option => option.value ) ).toEqual( [ 'outside', 'inside' ] );
		expect( dialog().querySelector( '.layers-reading-preview' ).textContent ).toBe( 'first' );
		expect( confirm().disabled ).toBe( true );
		findButton( 'layers-reading-later' ).click();
		confirm().click();
		expect( editor.historyManager.recordReadingOrder ).toHaveBeenCalledWith( [ 'inside', 'outside' ] );
		expect( store.layers ).toBe( layers );
		draft.snapshot.surfaces[ 0 ].readingOrder = [ 'inside', 'outside' ];
		actions.readingOrder( editor, opener );
		findButton( 'layers-reading-automatic' ).click(); confirm().click();
		expect( editor.historyManager.recordReadingOrder ).toHaveBeenLastCalledWith( null );
		draft.snapshot.surfaces[ 0 ].readingOrder = [ 'parent', 'outside' ];
		actions.readingOrder( editor, opener );
		expect( confirm().disabled ).toBe( true );
		findButton( 'layers-reading-later' ).click(); confirm().click();
		expect( editor.historyManager.recordReadingOrder ).toHaveBeenLastCalledWith( [ 'inside', 'outside', 'parent' ] );
		editor.apiManager.pageOwnedBridge.pdfCoordinator = {};
		expect( actions.readingAvailable( editor ) ).toBe( false );
	} );
} );
