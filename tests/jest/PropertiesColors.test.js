/**
 * @jest-environment jsdom
 */

require( '../../resources/ext.layers.editor/ui/ColorPickerDialog.js' );
require( '../../resources/ext.layers.editor/ui/PropertyBuilders.js' );
require( '../../resources/ext.layers.editor/ui/GradientEditor.js' );
const PropertiesForm = require( '../../resources/ext.layers.editor/ui/PropertiesForm.js' );

describe( 'Properties colours and keyboard navigation', () => {
	let layer, panel, editor, render;
	const find = ( selector ) => document.querySelector( selector );
	const input = ( selector, value, event = 'input' ) => {
		const control = find( selector );
		control.value = value;
		control.dispatchEvent( new Event( event, { bubbles: true } ) );
	};
	const preview = ( value ) => input( '.color-picker-hex-input', value );
	const apply = () => find( '.color-picker-btn--primary' ).click();

	beforeEach( () => {
		jest.useFakeTimers();
		panel = document.createElement( 'div' );
		document.body.appendChild( panel );
		layer = { id: 'rect', type: 'rectangle', stroke: '#ABCDEF', fill: '#225588', width: 50, height: 30 };
		render = () => panel.replaceChildren( PropertiesForm.create( layer, editor, () => {} ) );
		editor = {
			stateManager: { get: () => [ layer ] },
			layerPanel: { propertiesPanel: panel, updatePropertiesPanel: render },
			canvasManager: { redraw: jest.fn() },
			updateLayer: jest.fn( ( id, edit ) => Object.assign( layer, edit ) )
		};
		render();
	} );

	afterEach( () => {
		find( '.color-picker-btn--secondary' )?.click();
		panel.remove();
		jest.useRealTimers();
	} );

	test( 'previews only the rendered copy and cancels without an edit', () => {
		find( '.color-display-button' ).click();
		preview( '#ff8800' );
		const copy = editor.canvasManager.redraw.mock.calls[ 0 ][ 0 ][ 0 ];
		expect( copy ).toEqual( { ...layer, stroke: '#ff8800' } );
		expect( layer.stroke ).toBe( '#ABCDEF' );
		document.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) );
		expect( editor.canvasManager.redraw ).toHaveBeenLastCalledWith();
		expect( editor.updateLayer ).not.toHaveBeenCalled();
	} );

	test( 'commits once after repeated previews and ignores unchanged Apply', () => {
		const button = find( '.color-display-button' );
		button.click();
		preview( '#abcdef' );
		apply();
		expect( editor.updateLayer ).not.toHaveBeenCalled();
		button.click();
		preview( '#cc0000' );
		preview( '#225566' );
		apply();
		expect( editor.updateLayer ).toHaveBeenCalledTimes( 1 );
		expect( editor.updateLayer ).toHaveBeenCalledWith( 'rect', { stroke: '#225566' } );
	} );

	test( 'keeps the already focused dialog action visible on resize and stops on close', () => {
		find( '.color-display-button' ).click();
		const action = find( '.color-picker-btn--primary' );
		action.scrollIntoView = jest.fn();
		action.focus();
		window.dispatchEvent( new Event( 'resize' ) );
		expect( action.scrollIntoView ).toHaveBeenCalledWith( { block: 'nearest', inline: 'nearest' } );
		apply();
		window.dispatchEvent( new Event( 'resize' ) );
		expect( action.scrollIntoView ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'config', 'form' ] )( 'ignores a stale colour after a change of %s', ( key ) => {
		find( '.color-display-button' ).click();
		if ( key === 'config' ) {
			editor.config = {};
		} else {
			render();
		}
		preview( '#cc0000' );
		apply();
		expect( editor.updateLayer ).not.toHaveBeenCalled();
		expect( editor.canvasManager.redraw ).not.toHaveBeenCalled();
	} );

	test( 'keeps focus through both gradient refreshes and names each stop', () => {
		const selector = '.gradient-type-select';
		find( selector ).focus();
		for ( const type of [ 'linear', 'radial', 'solid' ] ) {
			input( selector, type, 'change' );
			jest.runOnlyPendingTimers();
			expect( document.activeElement ).toBe( find( selector ) );
			if ( type === 'solid' ) {
				continue;
			}
			const stops = panel.querySelectorAll( '.gradient-stop-row' );
			expect( stops ).toHaveLength( 2 );
			stops.forEach( ( row, i ) => {
				for ( const control of row.querySelectorAll( 'input, button' ) ) {
					expect( control.getAttribute( 'aria-label' ) ).toContain( String( i + 1 ) );
				}
			} );
			input( '.gradient-stop-offset', '27' );
			expect( find( '.gradient-stop-offset' ).getAttribute( 'aria-valuetext' ) ).toBe( '27%' );
		}
	} );
} );
