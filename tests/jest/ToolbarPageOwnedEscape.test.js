'use strict';

const { ToolbarKeyboard } = require( '../../resources/ext.layers.editor/ToolbarKeyboard.js' );
const EventManager = require( '../../resources/ext.layers.editor/EventManager.js' );

function setup( config ) {
	let tool = 'pointer';
	const editor = { config, cancel: jest.fn(), layers: [], stateManager: { get: () => tool } };
	editor.setCurrentTool = jest.fn( value => { tool = value; } );
	const toolbar = { editor, selectTool: jest.fn() };
	const keyboard = new ToolbarKeyboard( toolbar );
	const eventManager = new EventManager( editor );
	editor.eventManager = eventManager;
	const target = document.createElement( 'button' );
	const escape = () => {
		const event = { key: 'Escape', target, preventDefault: jest.fn(), ctrlKey: false, metaKey: false };
		// Toolbar is registered before EventManager in the actual editor.
		keyboard.handleKeyboardShortcuts( event );
		eventManager.handleKeyDown( event );
	};
	return { editor, escape, target };
}

describe( 'Editor Escape command ownership', () => {
	it( 'requests the same owning-page return as header Close', () => {
		const { editor, escape } = setup( { pageOwned: true } );
		escape();
		expect( editor.cancel ).toHaveBeenCalledTimes( 1 );
		expect( editor.cancel ).toHaveBeenCalledWith( true );
	} );

	it.each( [ undefined, {}, { pageOwned: false } ] )( 'preserves the legacy no-argument cancellation for %p', config => {
		const { editor, escape } = setup( config );
		escape();
		expect( editor.cancel ).toHaveBeenCalledTimes( 1 );
		expect( editor.cancel.mock.calls[ 0 ] ).toEqual( [] );
	} );

	it( 'keeps unfinished angle-dimension cancellation ahead of closing the page', () => {
		const { editor, escape } = setup( { pageOwned: true } );
		editor.canvasManager = { tempLayer: {}, renderLayers: jest.fn(), drawingController: {
			isAngleDimensionInProgress: jest.fn( () => true ), cancelAngleDimension: jest.fn()
		} };
		escape();
		expect( editor.cancel ).not.toHaveBeenCalled();
		expect( editor.canvasManager.drawingController.cancelAngleDimension ).toHaveBeenCalledTimes( 1 );
		expect( editor.canvasManager.tempLayer ).toBeNull();
		expect( editor.canvasManager.renderLayers ).toHaveBeenCalledWith( [] );
		expect( editor.setCurrentTool ).toHaveBeenCalledWith( 'pointer' );
	} );

	it( 'returns an active tool to Pointer on the first Escape and closes on the second', () => {
		const { editor, escape } = setup( { pageOwned: true } );
		editor.setCurrentTool( 'circle' );
		escape();
		expect( editor.setCurrentTool ).toHaveBeenLastCalledWith( 'pointer' );
		expect( editor.cancel ).not.toHaveBeenCalled();
		escape();
		expect( editor.cancel ).toHaveBeenCalledTimes( 1 );
		expect( editor.cancel ).toHaveBeenCalledWith( true );
	} );

	it( 'continues to ignore toolbar shortcuts while typing', () => {
		const { editor, target, escape } = setup( { pageOwned: true } );
		target.setAttribute( 'role', 'textbox' );
		escape();
		expect( editor.cancel ).not.toHaveBeenCalled();
	} );
} );
