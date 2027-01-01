'use strict';
const { fixture } = require( './PageOwnedPdfEditorIntegration.test.js' );
const ValidationManager = require( '../../resources/ext.layers.editor/ValidationManager.js' );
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

	it( 'settles a pending local property edit before crossing paired PDF transfer history', async () => {
		expect( await host.turn( 1, action ) ).toBe( true );
		editor.validationManager = new ValidationManager( editor );
		const before = editor.layers;
		editor.updateLayer( 'fresh', { text: 'Local property edit' } );
		expect( editor._updateLayerSaveTimer ).not.toBeNull();
		expect( await editor.historyManager.undo() ).toBe( true );
		expect( editor.page ).toBe( 1 );
		expect( editor.layers ).toEqual( before );
		expect( editor._updateLayerSaveTimer ).toBe( null );
		expect( await editor.historyManager.redo() ).toBe( true );
		expect( editor.layers[ 0 ].text ).toBe( 'Local property edit' );
		expect( await editor.historyManager.undo() ).toBe( true );
		expect( await editor.historyManager.undo() ).toBe( true );
		expect( editor.page ).toBe( 2 );
		expect( editor.layers ).toEqual( action.layers );
		expect( await editor.historyManager.redo() ).toBe( true );
		expect( editor.page ).toBe( 1 );
		expect( editor.layers ).toEqual( before );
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

	describe( 'recovered PDF timelines', () => {
		const clone = value => JSON.parse( JSON.stringify( value ) );
		const history = layers => ( { historyIndex: 0, history: [ { layers } ], maxHistorySteps: 10 } );
		let here, peer, local, other, command;
		const plan = () => transfer.plan( editor, command, here, peer, local, other );

		beforeEach( () => {
			const line = { id: 'path', type: 'path', link: 'Station', points: [ { x: 1, y: 2 }, { x: 3, y: 4 } ] };
			here = { layers: [ line, { id: 'keep', type: 'text', text: 'Stay' } ], canvas: action.canvas };
			peer = { layers: [ { id: 'there', type: 'text', text: 'Other' } ], canvas: action.canvas };
			local = history( clone( here.layers ) );
			other = history( clone( peer.layers ) );
			command = { ...action, ids: [ line.id ], layers: clone( here.layers ) };
		} );

		it.each( [ true, false ] )( 'accepts reordered properties on both pages and in the dialog (move %s)', async move => {
			command.move = move;
			command.layers[ 0 ].points[ 1 ] = { y: 4, x: 3 };
			local.history[ 0 ].layers[ 0 ].points[ 0 ] = { y: 2, x: 1 };
			other.history[ 0 ].layers[ 0 ] = { text: 'Other', type: 'text', id: 'there' };
			const before = JSON.stringify( [ command, here, peer ] );
			const pair = await plan();
			expect( pair.next ).toEqual( move ? here.layers.slice( 1 ) : here.layers );
			expect( pair.nextPeer ).toEqual( [ { ...here.layers[ 0 ], id: 'fresh' }, ...peer.layers ] );
			expect( JSON.stringify( [ command, here, peer ] ) ).toBe( before );
		} );

		it( 'refuses a full destination without consuming either history', async () => {
			peer.layers = Array.from( { length: 100 }, ( _, i ) => ( { id: 'note-' + i, type: 'text' } ) );
			other = history( clone( peer.layers ) );
			const before = clone( [ local, other ] );
			await expect( plan() ).rejects.toMatchObject( { transferRefused: true } );
			expect( [ local, other ] ).toEqual( before );
		} );

		it.each( [ 'link', 'position', 'type', 'points', 'layers', 'peer', 'property', 'array' ] )(
			'refuses a real difference in %s before changing either history', async change => {
				const layers = local.history[ 0 ].layers;
				const point = layers[ 0 ].points[ 0 ];
				if ( change === 'link' ) { command.layers[ 0 ].link = 'Other'; }
				if ( change === 'position' ) { point.x++; }
				if ( change === 'type' ) { point.x = '1'; }
				if ( change === 'points' ) { layers[ 0 ].points.reverse(); }
				if ( change === 'layers' ) { layers.reverse(); }
				if ( change === 'peer' ) { other.history[ 0 ].layers[ 0 ].text = 'New'; }
				if ( change === 'property' ) { delete point.x; point.z = 1; }
				if ( change === 'array' ) { layers[ 0 ].points = { ...layers[ 0 ].points }; }
				const before = clone( [ local, other ] );
				await expect( plan() ).rejects.toMatchObject( { transferRefused: true } );
				expect( [ local, other ] ).toEqual( before );
			}
		);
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
