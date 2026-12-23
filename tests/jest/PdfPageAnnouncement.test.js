'use strict';

require( '../../resources/ext.layers.editor/LayerPanel.js' );

function panel() {
	const listeners = {}, coordinator = {}, state = { layers: [ {}, {} ] };
	const editor = { page: 1, apiManager: { pageOwnedBridge: { pdfCoordinator: coordinator } },
		stateManager: { get: key => state[ key ], subscribe: ( key, listener ) => {
			listeners[ key ] = listener;
		} } };
	const say = jest.fn(), view = Object.create( window.Layers.UI.LayerPanel.prototype );
	Object.assign( view, { editor, stateSubscriptions: [], announceToScreenReader: say,
		renderLayerList: jest.fn(), updateCodePanel: jest.fn(), msg: key => key } );
	view.subscribeToState();
	return { editor, coordinator, say, change: n => {
		state.layers = Array.from( { length: n }, () => ( {} ) );
		listeners.layers( state.layers );
	} };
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
} );
