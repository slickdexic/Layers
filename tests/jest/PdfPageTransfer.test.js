'use strict';
const { fixture } = require( './PageOwnedPdfEditorIntegration.test.js' );
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/PdfPageTransfer.js' );
const transfer = window.Layers.Editor.PdfPageTransfer;

describe( 'Page-owned PDF selection transfers', () => {
	let work, editor, host, action;
	beforeEach( async () => {
		mw.msg = key => key;
		work = await fixture( false, 12, surfaces => {
			surfaces[ 0 ].layers[ 0 ].id = 'layer-2';
		} );
		editor = work.editor;
		Object.defineProperty( editor, 'layers', { get: () => editor.stateManager.get( 'layers' ) } );
		host = work.bridge.pdfCoordinator;
		editor.apiManager.generateLayerId = () => 'fresh';
		editor.canvasManager.getLayerBounds = () => ( { left: 20, right: 40, top: 0, bottom: 10 } );
		action = { peer: 1, display: 1, move: true, ids: [ 'layer-2' ], layers: editor.layers,
			canvas: { width: 208, height: 416 }, count: 1 };
	} );
	afterEach( () => work.close() );

	it.each( [ true, false ] )( 'pairs Undo and Redo with equal input IDs (move %s)', async move => {
		expect( await host.turn( 1, { ...action, move } ) ).toBe( true );
		const next = editor.layers;
		expect( next.map( l => l.id ) ).toEqual( [ 'fresh', 'layer-2' ] );
		expect( next.map( l => l.text ) ).toEqual( [ 'Page 2', 'Page 1' ] );
		expect( await host.turn( 2 ) ).toBe( true );
		expect( editor.layers ).toEqual( move ? [] : action.layers );
		expect( await editor.historyManager.undo() ).toBe( true );
		expect( editor.page ).toBe( 2 );
		expect( editor.layers ).toEqual( action.layers );
		expect( work.session.getStatus().dirty ).toBe( false );
		expect( await editor.historyManager.redo() ).toBe( true );
		expect( editor.page ).toBe( 1 );
		expect( editor.layers ).toEqual( next );
	} );

	it( 'cannot cross a later edit on the other page', async () => {
		expect( await host.turn( 1, action ) ).toBe( true );
		work.edit( 'Later' );
		expect( await host.turn( 2 ) ).toBe( true );
		expect( editor.historyManager.canUndo() ).toBe( false );
		expect( await editor.historyManager.undo() ).toBe( false );
		expect( await host.turn( 1 ) ).toBe( true );
		expect( editor.layers[ 0 ].text ).toBe( 'Later' );
	} );

	it.each( [ 'access', 'size', 'selection', 'collision' ] )( 'preserves both pages and Redo on %s failure', async reason => {
		work.edit( 'Later' );
		expect( await editor.historyManager.undo() ).toBe( true );
		const draft = work.session.getDraft();
		if ( reason === 'access' ) { work.api.get.mockRejectedValueOnce( new Error( 'Denied' ) ); }
		if ( reason === 'size' ) { editor.canvasManager.getLayerBounds = () => ( { left: 0, right: 209, top: 0, bottom: 1 } ); }
		if ( reason === 'selection' ) { action.ids = [ 'gone' ]; }
		if ( reason === 'collision' ) { editor.apiManager.generateLayerId = () => 'layer-2'; }
		expect( await host.turn( 1, action ) ).toBe( false );
		expect( work.session.getDraft() ).toEqual( draft );
		expect( editor.page ).toBe( 2 );
		expect( editor.historyManager.canRedo() ).toBe( true );
	} );

	it.each( [ true, false ] )( 'remaps a selected folder or detaches its child (whole %s)', async whole => {
		const layers = [
			{ type: 'group', id: 'outer', children: [ 'inner' ] },
			{ type: 'group', id: 'inner', parentGroup: 'outer', children: [ 'leaf' ] },
			{ type: 'text', id: 'leaf', parentGroup: 'inner', rotation: 30, text: '{{step}}', x: 20, y: 25, link: 'Valve' }
		];
		const here = { layers, canvas: action.canvas }, peer = { layers: [], canvas: action.canvas };
		const history = value => ( { historyIndex: 0, history: [ { layers: value } ], maxHistorySteps: 10 } );
		const plan = () => transfer.plan( editor, { ...action, ids: [ whole ? 'outer' : 'leaf' ], layers },
			here, peer, history( layers ), history( [] ) );
		let id = 0;
		editor.apiManager.generateLayerId = () => 'new-' + ++id;
		layers[ 0 ].locked = true;
		await expect( plan() ).rejects.toMatchObject( { transferRefused: true } );
		delete layers[ 0 ].locked;
		const pair = await plan();
		expect( pair.nextPeer.at( -1 ) ).toMatchObject( { rotation: 30, text: '{{step}}', x: 20, y: 25, link: 'Valve' } );
		expect( pair.selected ).toEqual( [ 'new-1' ] );
		if ( whole ) {
			expect( pair.next ).toEqual( [] );
			expect( pair.nextPeer[ 0 ].children ).toEqual( [ 'new-2' ] );
			expect( pair.nextPeer[ 1 ].children ).toEqual( [ 'new-3' ] );
			expect( pair.nextPeer[ 2 ].parentGroup ).toBe( 'new-2' );
		} else {
			expect( pair.next[ 1 ].children ).toEqual( [] );
			expect( pair.nextPeer[ 0 ].parentGroup ).toBeUndefined();
		}
		expect( layers[ 1 ].children ).toEqual( [ 'leaf' ] );
	} );

	it( 'does not offer commands on legacy, ordinary media or a single page', () => {
		const add = jest.fn();
		for ( const apiManager of [ {}, { pageOwnedBridge: {} }, { pageOwnedCreation: { transferred: true } } ] ) {
			transfer.menu( { apiManager, pageCount: 2 }, action.ids, add );
		}
		transfer.menu( { apiManager: editor.apiManager, pageCount: 1 }, action.ids, add );
		expect( add ).not.toHaveBeenCalled();
		transfer.menu( editor, action.ids, add );
		expect( add ).toHaveBeenCalledTimes( 2 );
	} );
} );
