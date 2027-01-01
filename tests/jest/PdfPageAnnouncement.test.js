'use strict';

require( '../../resources/ext.layers.editor/LayerPanel.js' );

function panel( count = 2 ) {
	const listeners = {}, coordinator = {}, state = { layers: Array.from( { length: count }, () => ( {} ) ) };
	const editor = { page: 1, apiManager: { pageOwnedBridge: { pdfCoordinator: coordinator } },
		stateManager: { get: key => state[ key ], subscribe: ( key, listener ) => {
			listeners[ key ] = listener;
		} } };
	const say = jest.fn(), view = Object.create( window.Layers.UI.LayerPanel.prototype );
	Object.assign( view, { editor, stateSubscriptions: [], announceToScreenReader: say,
		renderLayerList: jest.fn(), updateCodePanel: jest.fn(), msg: key => key } );
	view.subscribeToState();
	const install = ( layers, initial = false ) => {
		if ( initial ) { view.markInitialSavedLayers( layers ); }
		state.layers = layers;
		listeners.layers( layers );
	};
	return { editor, coordinator, say, install, change: ( n, initial ) =>
		install( Array.from( { length: n }, () => ( {} ) ), initial ) };
}

describe( 'PDF navigation announcements', () => {
	const previous = window.mw;
	beforeEach( () => {
		window.mw = { msg: jest.fn( ( key, page, count ) => [ key, page, count ].join( '/' ) ) };
	} );
	afterEach( () => { window.mw = previous; } );

	it( 'announces the settled destination, then reports real edits on that page', async () => {
		const { editor, coordinator, say, change } = panel();
		coordinator.turnPending = true;
		change( 0 );
		editor.page = 2;
		coordinator.turnPending = false;
		await Promise.resolve();
		editor.page = 1;
		change( 2 );
		editor.page = 3;
		change( 2 );
		change( 1 );
		change( 2 );
		expect( say.mock.calls.flat() ).toEqual( [ 'layers-aria-pdf-page-count/2/0', 'layers-aria-pdf-page-count/1/2',
			'layers-aria-layer-removedlayers-aria-layer-count', 'layers-aria-layer-addedlayers-aria-layer-count' ] );
	} );

	it( 'ignores an interim legacy reset and a rolled back turn', async () => {
		const { editor, say, change } = panel();
		editor.pendingPdfPage = 2;
		change( 0 );
		change( 2 );
		await Promise.resolve();
		expect( say ).not.toHaveBeenCalled();
		change( 0 );
		change( 1 );
		editor.page = 2;
		await Promise.resolve();
		expect( say.mock.calls ).toEqual( [ [ 'layers-aria-pdf-page-count/2/1' ] ] );
	} );

	it( 'announces only the admitted initial layer total, then reports real changes and Undo', () => {
		const { say, install } = panel( 0 );
		const saved = Array.from( { length: 100 }, () => ( {} ) );
		install( saved, true );
		install( saved.concat( {} ) );
		install( saved );
		expect( say.mock.calls.flat() ).toEqual( [ 'layers-aria-layer-count',
			'layers-aria-layer-addedlayers-aria-layer-count', 'layers-aria-layer-removedlayers-aria-layer-count' ] );
	} );

	it( 'keeps an empty initial set quiet and reports the genuine first addition and removal', () => {
		const { say, change } = panel( 0 );
		change( 0, true );
		expect( say ).not.toHaveBeenCalled();
		change( 1 );
		change( 0 );
		expect( say.mock.calls.flat() ).toEqual( [ 'layers-aria-layer-addedlayers-aria-layer-count',
			'layers-aria-layer-removedlayers-aria-layer-count' ] );
	} );

	it.each( [ 1, 2 ] )( 'gives the actual page transition priority over initial hydration on page %i', async page => {
		const { editor, coordinator, say, change } = panel( 0 );
		coordinator.turnPending = true;
		change( 100, true );
		editor.page = page;
		coordinator.turnPending = false;
		await Promise.resolve();
		expect( say.mock.calls.flat() ).toEqual( [ page === 1 ? 'layers-aria-layer-count' : 'layers-aria-pdf-page-count/2/100' ] );
	} );

	it( 'does not classify a different settled layer array as initial hydration', async () => {
		const { coordinator, say, change } = panel( 0 );
		coordinator.turnPending = true;
		change( 100, true );
		change( 101 );
		await Promise.resolve();
		expect( say.mock.calls.flat() ).toEqual( [ 'layers-aria-layer-addedlayers-aria-layer-count' ] );
	} );
} );
