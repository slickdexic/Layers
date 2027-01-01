'use strict';

const EventManager = require( '../../resources/ext.layers.editor/EventManager.js' );
const { ToolbarKeyboard } = require( '../../resources/ext.layers.editor/ToolbarKeyboard.js' );
const LayerItemEvents = require( '../../resources/ext.layers.editor/panel/LayerItemEvents.js' );
const CanvasEvents = require( '../../resources/ext.layers.editor/CanvasEvents.js' );
require( '../../resources/ext.layers.editor/LayerPanel.js' );
const LayerPanel = window.Layers.UI.LayerPanel;

describe( 'editor keyboard command ownership', () => {
	let root, rowTarget, canvas, editor, eventManager, items, toolbar, toolbarKeydown, canvasKeydown, callbacks;
	const dispatch = ( target, key, options = {} ) => target.dispatchEvent( new KeyboardEvent( 'keydown', {
		key, bubbles: true, cancelable: true, ...options
	} ) );

	beforeEach( () => {
		root = document.createElement( 'div' );
		const list = document.createElement( 'div' );
		const row = document.createElement( 'div' );
		row.className = 'layer-item';
		row.dataset.layerId = 'focused';
		rowTarget = document.createElement( 'button' );
		row.appendChild( rowTarget );
		list.appendChild( row );
		canvas = document.createElement( 'canvas' );
		root.append( list, canvas );
		document.body.appendChild( root );
		editor = { deleteSelected: jest.fn(), canvasManager: { canvas } };
		callbacks = { onDelete: jest.fn(), onToggleVisibility: jest.fn(), onToggleLock: jest.fn() };
		items = new LayerItemEvents( { layerList: list, getLayers: () => [ { id: 'selected' }, { id: 'focused' } ], callbacks } );
		eventManager = new EventManager( editor );
		editor.eventManager = eventManager;
		toolbar = { editor, selectTool: jest.fn() };
		const keyboard = new ToolbarKeyboard( toolbar );
		toolbarKeydown = keyboard.handleKeyboardShortcuts.bind( keyboard );
		canvasKeydown = CanvasEvents.prototype.handleKeyDown.bind( { cm: editor.canvasManager } );
		// Match LayersEditor's real document listener registration order.
		document.addEventListener( 'keydown', toolbarKeydown );
		document.addEventListener( 'keydown', canvasKeydown );
		eventManager.setupGlobalHandlers();
	} );

	afterEach( () => {
		eventManager.destroy();
		items.destroy();
		document.removeEventListener( 'keydown', toolbarKeydown );
		document.removeEventListener( 'keydown', canvasKeydown );
		root.remove();
	} );

	it.each( [ 'Delete', 'Backspace' ] )( '%s on the focused row only requests confirmation for that row', key => {
		rowTarget.focus();
		dispatch( rowTarget, key );
		expect( callbacks.onDelete ).toHaveBeenCalledTimes( 1 );
		expect( callbacks.onDelete ).toHaveBeenCalledWith( 'focused' );
		expect( editor.deleteSelected ).not.toHaveBeenCalled();
	} );

	it.each( [ 'Delete', 'Backspace' ] )( 'leaves Alt+%s on a row to the browser or input method', key => {
		rowTarget.focus();
		expect( dispatch( rowTarget, key, { altKey: true } ) ).toBe( true );
		expect( callbacks.onDelete ).not.toHaveBeenCalled();
		expect( editor.deleteSelected ).not.toHaveBeenCalled();
	} );

	it.each( [ [ 'v', 'onToggleVisibility' ], [ 'l', 'onToggleLock' ] ] )(
		'%s on a focused row does not switch drawing tools', ( key, callback ) => {
			rowTarget.focus();
			dispatch( rowTarget, key );
			expect( callbacks[ callback ] ).toHaveBeenCalledWith( 'focused' );
			expect( toolbar.selectTool ).not.toHaveBeenCalled();
			expect( document.activeElement ).toBe( rowTarget );
		} );

	it.each( [ 'Delete', 'Backspace' ] )( 'global %s deletes the selection once', key => {
		dispatch( canvas, key );
		expect( callbacks.onDelete ).not.toHaveBeenCalled();
		expect( editor.deleteSelected ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'still handles the Line tool shortcut outside the row', () => {
		dispatch( canvas, 'l' );
		expect( toolbar.selectTool ).toHaveBeenCalledWith( 'line' );
		expect( callbacks.onToggleLock ).not.toHaveBeenCalled();
	} );

	it( 'fallback panel navigates visible order and keeps grab arrows as actual stack moves', () => {
		const panel = { getVisibleLayers: () => [ { id: 'focused' }, { id: 'next-visible' } ],
			focusLayerAtIndex: jest.fn(), moveLayer: jest.fn() };
		const event = { target: rowTarget, key: 'ArrowDown', preventDefault: jest.fn() };
		LayerPanel.prototype.handleLayerListKeydown.call( panel, event );
		expect( panel.focusLayerAtIndex ).toHaveBeenCalledWith( 1 );
		rowTarget.className = 'layer-grab-area';
		LayerPanel.prototype.handleLayerListKeydown.call( panel, event );
		expect( panel.moveLayer ).toHaveBeenCalledWith( 'focused', 1 );
		expect( panel.focusLayerAtIndex ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'fallback virtual focus reveals the selected visible-list index by ID', () => {
		rowTarget.className = 'layer-grab-area';
		const renderer = { findLayerRow: jest.fn( () => rowTarget.parentElement ) };
		const panel = { getVisibleLayers: () => [ { id: 'focused' } ], layerList: root, layerListRenderer: renderer };
		LayerPanel.prototype.focusLayerAtIndex.call( panel, 0 );
		expect( renderer.findLayerRow ).toHaveBeenCalledWith( 'focused', true );
		expect( document.activeElement ).toBe( rowTarget );
	} );
} );
