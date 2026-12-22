'use strict';
global.TextEncoder = require( 'util' ).TextEncoder;
const { build, copy } = require( './fixtures/pdfCreationSavedImport.js' );
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/PdfPageTransfer.js' );

describe( 'Selection transfer after whole-PDF Import', () => {
	it.each( [
		[ true, true ], [ true, false ], [ false, true ], [ false, false ]
	] )( 'keeps one transfer distinct from Import (move %s, transfer before Save %s)', async ( move, before ) => {
		const value = await build();
		const { editor, host } = value.work;
		const history = editor.historyManager;
		let saved;
		try {
			mw.msg = key => key;
			editor.apiManager = { pageOwnedCreation: host, generateLayerId: () => 'independent' };
			editor.canvasManager.getLayerBounds = () => ( { left: 5, top: 5, right: 50, bottom: 25 } );
			const layers = copy( editor.layers ), source = editor.page;
			const peer = source === 1 ? 2 : 1;
			const publish = async () => {
				const publication = await value.save();
				saved = await host.handoffSavedSession( publication.dependencies );
				expect( saved.needsRefresh ).toBe( false );
				editor.apiManager.pageOwnedCreation = null;
				editor.apiManager.pageOwnedBridge = saved.bridge;
			};
			if ( !before ) { await publish(); }
			const active = before ? host : saved.coordinator;
			const { canvas } = await active.inspectTransferPage( peer );
			expect( await active.turn( peer, { peer, display: peer, move, layers, canvas, ids: [ layers[ 0 ].id ] } ) ).toBe( true );
			const moved = copy( editor.layers );
			expect( moved[ 0 ].id ).toBe( 'independent' );
			if ( before ) { await publish(); }
			const transferred = copy( saved.bridge.session.getDraft().snapshot );
			expect( saved.bridge.session.getStatus().dirty ).toBe( !before );
			expect( await history.undo() ).toBe( true );
			expect( editor.page ).toBe( source );
			expect( editor.layers ).toEqual( layers );
			expect( saved.importApplication.captureDraft().session.sources ).toHaveLength( 1 );
			expect( await history.undo() ).toBe( true );
			expect( saved.importApplication.captureDraft().session.sources ).toEqual( [] );
			expect( await history.redo() ).toBe( true );
			expect( editor.layers ).toEqual( layers );
			expect( await history.redo() ).toBe( true );
			expect( editor.page ).toBe( peer );
			expect( editor.layers ).toEqual( moved );
			expect( saved.bridge.session.getDraft().snapshot ).toEqual( transferred );
		} finally {
			saved?.importApplication?.dispose();
			saved?.importBinding?.dispose();
			saved?.bridge?.dispose();
			value.work.close();
		}
	} );
} );
