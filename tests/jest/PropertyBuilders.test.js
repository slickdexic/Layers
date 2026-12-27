/**
 * Tests for PropertyBuilders module
 *
 * PropertyBuilders provides reusable property group builders
 * for the Layers editor properties panel.
 */

'use strict';

// Mock context factory
function createMockContext( layerOverrides ) {
	const layer = {
		id: 'test-layer-1',
		type: 'rectangle',
		x: 100,
		y: 100,
		width: 200,
		height: 100,
		...layerOverrides
	};

	const mockEditor = {
		updateLayer: jest.fn()
	};

	// Create a mock select element for addSelect to return
	// Populates options from the addSelect call
	const createMockSelect = ( opts ) => {
		const select = document.createElement( 'select' );
		const wrapper = document.createElement( 'div' );
		const container = document.createElement( 'div' );
		wrapper.appendChild( select );
		container.appendChild( wrapper );

		// Populate options from the call
		if ( opts && opts.options ) {
			opts.options.forEach( ( opt ) => {
				const option = document.createElement( 'option' );
				option.value = opt.value;
				option.textContent = opt.text;
				if ( opt.value === opts.value ) {
					option.selected = true;
				}
				select.appendChild( option );
			} );
		}

		return select;
	};

	return {
		layer,
		editor: mockEditor,
		addInput: jest.fn(),
		addColorPicker: jest.fn(),
		addSection: jest.fn(),
		addCheckbox: jest.fn(),
		addSelect: jest.fn( ( opts ) => createMockSelect( opts ) )
	};
}

// Set up globals before loading module
beforeAll( () => {
	window.Layers = window.Layers || {};
	window.Layers.Constants = {
		LAYER_TYPES: {},
		DEFAULTS: {},
		LIMITS: {}
	};
	window.layersMessages = {
		get: ( key, fallback ) => fallback
	};

	// Load the module
	require( '../../resources/ext.layers.editor/ui/PropertyBuilders.js' );
} );

beforeEach( () => {
	jest.clearAllMocks();
} );

describe( 'PropertyBuilders', () => {
	describe( 'module loading', () => {
		test( 'should be available on window.Layers.UI namespace', () => {
			expect( window.Layers.UI.PropertyBuilders ).toBeDefined();
		} );

		test( 'should have all expected builder methods', () => {
			const Builders = window.Layers.UI.PropertyBuilders;
			expect( typeof Builders.addDimensions ).toBe( 'function' );
			expect( typeof Builders.addTextProperties ).toBe( 'function' );
			expect( typeof Builders.addTextEffects ).toBe( 'function' );
			expect( typeof Builders.addTextShadowSection ).toBe( 'function' );
			expect( typeof Builders.addRichTextFormatting ).toBe( 'function' );
			expect( typeof Builders.addAlignmentSection ).toBe( 'function' );
			expect( typeof Builders.addEndpoints ).toBe( 'function' );
			expect( typeof Builders.addArrowProperties ).toBe( 'function' );
			expect( typeof Builders.addPosition ).toBe( 'function' );
			expect( typeof Builders.addCircleRadius ).toBe( 'function' );
			expect( typeof Builders.addEllipseProperties ).toBe( 'function' );
			expect( typeof Builders.addPolygonProperties ).toBe( 'function' );
			expect( typeof Builders.addStarProperties ).toBe( 'function' );
			expect( typeof Builders.addBlurProperties ).toBe( 'function' );
			expect( typeof Builders.addCalloutTailSection ).toBe( 'function' );
			expect( typeof Builders.addSimpleTextProperties ).toBe( 'function' );
		} );
	} );

	describe( 'addDimensions', () => {
		test( 'should add width and height inputs', () => {
			const ctx = createMockContext( { width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			expect( ctx.addInput ).toHaveBeenCalledTimes( 2 );
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Width',
					type: 'number',
					value: 200
				} )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Height',
					type: 'number',
					value: 100
				} )
			);
		} );

		test( 'should add corner radius when option enabled', () => {
			const ctx = createMockContext( { width: 200, height: 100, cornerRadius: 10 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx, { cornerRadius: true } );

			expect( ctx.addInput ).toHaveBeenCalledTimes( 3 );
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Corner Radius',
					value: 10
				} )
			);
		} );

		test( 'width onChange should update layer', () => {
			const ctx = createMockContext( { width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			// Get the width input's onChange handler
			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Width'
			);
			const onChange = widthCall[ 0 ].onChange;

			onChange( '300' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ width: 300 }
			);
		} );

		test( 'height onChange should update layer', () => {
			const ctx = createMockContext( { width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			const heightCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Height'
			);
			const onChange = heightCall[ 0 ].onChange;

			onChange( '150' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ height: 150 }
			);
		} );

		test( 'image width change preserves height when aspect lock is enabled', () => {
			const ctx = createMockContext( { type: 'image', width: 200, height: 100, preserveAspectRatio: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Width'
			);
			const onChange = widthCall[ 0 ].onChange;

			onChange( '300' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ width: 300, height: 150 }
			);
		} );

		test( 'image height change preserves width when aspect lock is enabled', () => {
			const ctx = createMockContext( { type: 'image', width: 200, height: 100, preserveAspectRatio: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			const heightCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Height'
			);
			const onChange = heightCall[ 0 ].onChange;

			onChange( '150' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ height: 150, width: 300 }
			);
		} );

		test( 'should add preserve aspect ratio checkbox for image layers', () => {
			const ctx = createMockContext( { type: 'image', width: 200, height: 100, preserveAspectRatio: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			expect( ctx.addCheckbox ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Maintain Aspect Ratio',
					value: true
				} )
			);
		} );

		test( 'preserve aspect ratio checkbox onChange should update layer', () => {
			const ctx = createMockContext( { type: 'image', width: 200, height: 100, preserveAspectRatio: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx );

			const checkboxCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Maintain Aspect Ratio'
			);
			const onChange = checkboxCall[ 0 ].onChange;

			onChange( false );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ preserveAspectRatio: false }
			);
		} );

		test( 'corner radius onChange should clamp to min zero', () => {
			const ctx = createMockContext( { width: 200, height: 100, cornerRadius: 10 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensions( ctx, { cornerRadius: true, maxCornerRadius: 50 } );

			const radiusCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Corner Radius'
			);
			const onChange = radiusCall[ 0 ].onChange;

			// Test clamping to min (0) - implementation uses Math.max(0, ...)
			onChange( '-10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ cornerRadius: 0 }
			);
		} );
	} );

	describe( 'addTextEffects', () => {
		test( 'should add text stroke width and colour controls', () => {
			const ctx = createMockContext( { type: 'textbox', textStrokeWidth: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextEffects( ctx );

			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { prop: 'textStrokeWidth' } )
			);
			expect( ctx.addColorPicker ).toHaveBeenCalledWith(
				expect.objectContaining( { property: 'textStrokeColor' } )
			);
		} );

		test( 'should not add any per-character controls', () => {
			const ctx = createMockContext( { type: 'textbox' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextEffects( ctx );

			// No font size, bold or italic — those live on the floating toolbar.
			const fontSizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'fontSize'
			);
			expect( fontSizeCall ).toBeUndefined();
			expect( ctx.addCheckbox ).not.toHaveBeenCalled();
			expect( ctx.addSelect ).not.toHaveBeenCalled();
		} );

		test( 'stroke width onChange should clamp and update layer', () => {
			const ctx = createMockContext( { type: 'textbox', textStrokeWidth: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextEffects( ctx );
			const call = ctx.addInput.mock.calls.find(
				( c ) => c[ 0 ].prop === 'textStrokeWidth'
			);
			call[ 0 ].onChange( '50' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textStrokeWidth: 20 }
			);
		} );
	} );

	describe( 'addTextProperties', () => {
		test( 'should add text content and styling inputs', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello World',
				fontFamily: 'Arial',
				fontSize: 16,
				color: '#333333'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			expect( ctx.addInput ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalled();
			expect( ctx.addColorPicker ).toHaveBeenCalled();
		} );

		test( 'text onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const textCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text'
			);
			const onChange = textCall[ 0 ].onChange;

			onChange( 'New Text' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ text: 'New Text' }
			);
		} );

		test( 'font size onChange should also update all richText runs', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				fontSize: 16,
				richText: [
					{ text: 'a', style: { fontSize: 16, fontWeight: 'bold' } },
					{ text: 'b', style: { fontSize: 16 } }
				]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const fsCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Font Size'
			);
			fsCall[ 0 ].onChange( '32' );

			const change = ctx.editor.updateLayer.mock.calls[ 0 ][ 1 ];
			expect( change.fontSize ).toBe( 32 );
			// Per-run sizes must be updated too, otherwise the base change has no
			// visible effect for richText layers and the size appears to revert.
			expect( change.richText ).toHaveLength( 2 );
			expect( change.richText[ 0 ].style.fontSize ).toBe( 32 );
			expect( change.richText[ 1 ].style.fontSize ).toBe( 32 );
			// Other run styles must be preserved.
			expect( change.richText[ 0 ].style.fontWeight ).toBe( 'bold' );
		} );

		test( 'bold onChange should apply to all richText runs', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [
					{ text: 'a', style: { fontSize: 20 } },
					{ text: 'b', style: {} }
				]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const boldCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Bold'
			);
			boldCall[ 0 ].onChange( true );

			const change = ctx.editor.updateLayer.mock.calls[ 0 ][ 1 ];
			expect( change.fontWeight ).toBe( 'bold' );
			expect( change.richText[ 0 ].style.fontWeight ).toBe( 'bold' );
			expect( change.richText[ 1 ].style.fontWeight ).toBe( 'bold' );
			// Existing per-run styling preserved.
			expect( change.richText[ 0 ].style.fontSize ).toBe( 20 );
		} );

		test( 'format control commits an active inline edit before applying', () => {
			const ctx = createMockContext( { type: 'textbox', fontSize: 16 } );
			const finishEditing = jest.fn();
			const liveLayer = { id: 'test-layer-1', type: 'textbox', fontSize: 16 };
			ctx.editor.getLayerById = jest.fn( () => liveLayer );
			ctx.editor.canvasManager = {
				inlineTextEditor: {
					isActive: () => true,
					editingLayer: { id: 'test-layer-1' },
					finishEditing: finishEditing
				}
			};
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );
			const boldCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Bold'
			);
			boldCall[ 0 ].onChange( true );

			// The inline edit must be committed first so the typed text / toolbar
			// resize is not lost, then the change applies to the live layer.
			expect( finishEditing ).toHaveBeenCalledWith( true );
			expect( ctx.editor.getLayerById ).toHaveBeenCalledWith( 'test-layer-1' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( { fontWeight: 'bold' } )
			);
		} );

		test( 'text stroke width onChange should clamp value', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello', textStrokeWidth: 2 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const strokeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text Stroke Width'
			);
			const onChange = strokeCall[ 0 ].onChange;

			// Test clamping to max (20)
			onChange( '50' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textStrokeWidth: 20 }
			);
		} );

		test( 'color picker onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello', color: '#000000' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text Color'
			);
			const onChange = colorCall[ 0 ].onChange;

			onChange( '#ff0000' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ color: '#ff0000' }
			);
		} );

		test( 'text stroke color onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello', textStrokeColor: '#000000' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text Stroke Color'
			);
			const onChange = colorCall[ 0 ].onChange;

			onChange( '#0000ff' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textStrokeColor: '#0000ff' }
			);
		} );
	} );

	describe( 'addTextShadowSection', () => {
		test( 'should add text shadow controls', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: true,
				textShadowColor: 'rgba(0,0,0,0.5)',
				textShadowBlur: 4,
				textShadowOffsetX: 2,
				textShadowOffsetY: 2
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addCheckbox ).toHaveBeenCalled();
			expect( ctx.addColorPicker ).toHaveBeenCalled();
			expect( ctx.addInput ).toHaveBeenCalled();
		} );

		test( 'should hide text shadow controls when disabled', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: false
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addCheckbox ).toHaveBeenCalled();
			// Color picker and inputs should NOT be called when textShadow is false
			expect( ctx.addColorPicker ).not.toHaveBeenCalled();
			expect( ctx.addInput ).not.toHaveBeenCalled();
		} );

		test( 'text shadow checkbox onChange should update layer with defaults', () => {
			const ctx = createMockContext( { type: 'textbox', textShadow: false } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const checkboxCall = ctx.addCheckbox.mock.calls[ 0 ];
			const onChange = checkboxCall[ 0 ].onChange;

			onChange( true );

			// Now passes defaults when enabling text shadow
			const call = ctx.editor.updateLayer.mock.calls.find( ( c ) => c[ 1 ].textShadow === true );
			expect( call ).toBeDefined();
			expect( call[ 1 ].textShadowColor ).toBe( 'rgba(0, 0, 0, 0.5)' );
			expect( call[ 1 ].textShadowBlur ).toBe( 4 );
			expect( call[ 1 ].textShadowOffsetX ).toBe( 2 );
			expect( call[ 1 ].textShadowOffsetY ).toBe( 2 );
		} );

		test( 'text shadow color onChange should update layer', () => {
			// Must have textShadow: true for color picker to be shown
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: true,
				textShadowColor: '#000000'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const colorCall = ctx.addColorPicker.mock.calls[ 0 ];
			const onChange = colorCall[ 0 ].onChange;

			onChange( 'rgba(255,0,0,0.5)' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textShadowColor: 'rgba(255,0,0,0.5)' }
			);
		} );

		test( 'text shadow blur onChange should clamp value', () => {
			// Must have textShadow: true for blur input to be shown
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: true,
				textShadowBlur: 4
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const blurCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Shadow Blur'
			);
			const onChange = blurCall[ 0 ].onChange;

			// Test clamping to max (50)
			onChange( '100' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textShadowBlur: 50 }
			);
		} );

		test( 'text shadow offset X onChange should clamp value', () => {
			// Must have textShadow: true for offset input to be shown
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: true,
				textShadowOffsetX: 2
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const offsetCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Shadow Offset X'
			);
			const onChange = offsetCall[ 0 ].onChange;

			// Test clamping to range [-100, 100]
			onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textShadowOffsetX: 100 }
			);
		} );

		test( 'text shadow offset Y onChange should clamp value', () => {
			// Must have textShadow: true for offset input to be shown
			const ctx = createMockContext( {
				type: 'textbox',
				textShadow: true,
				textShadowOffsetY: 2
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const offsetCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Shadow Offset Y'
			);
			const onChange = offsetCall[ 0 ].onChange;

			// Test clamping to range [-100, 100]
			onChange( '-200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textShadowOffsetY: -100 }
			);
		} );
	} );

	describe( 'addRichTextFormatting', () => {
		test( 'should add section and three checkboxes', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello world' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			expect( ctx.addSection ).toHaveBeenCalledWith( 'Rich Text Formatting', 'rich-text' );
			expect( ctx.addCheckbox ).toHaveBeenCalledTimes( 3 );
		} );

		test( 'should add underline checkbox with correct default', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			expect( underlineCall ).toBeDefined();
			expect( underlineCall[ 0 ].value ).toBe( false );
		} );

		test( 'should detect underline from richText', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello',
				richText: [ { text: 'Hello', style: { textDecoration: 'underline' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			expect( underlineCall[ 0 ].value ).toBe( true );
		} );

		test( 'underline onChange should create richText when none exists', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{
					richText: [ { text: 'Hello', style: { textDecoration: 'underline' } } ]
				}
			);
		} );

		test( 'strikethrough onChange should update richText', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello',
				richText: [ { text: 'Hello', style: {} } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const strikeCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Strikethrough'
			);
			strikeCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{
					richText: [ { text: 'Hello', style: { textDecoration: 'line-through' } } ]
				}
			);
		} );

		test( 'highlight checkbox should show color picker when enabled', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello',
				richText: [ { text: 'Hello', style: { backgroundColor: 'rgba(255, 255, 0, 0.5)' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Should have 3 checkboxes plus 1 color picker
			expect( ctx.addColorPicker ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Highlight Color'
				} )
			);
		} );

		test( 'highlight onChange should apply default yellow', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello'
			} );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Highlight'
			);
			highlightCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{
					richText: [ { text: 'Hello', style: { backgroundColor: 'rgba(255, 255, 0, 0.5)' } } ]
				}
			);
		} );

		test( 'should not create richText for empty text', () => {
			const ctx = createMockContext( { type: 'textbox', text: '' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( true );

			// Should not call updateLayer since there's no text
			expect( ctx.editor.updateLayer ).not.toHaveBeenCalled();
		} );

		test( 'should preserve existing styles when adding new ones', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Hello',
				richText: [ { text: 'Hello', style: { fontWeight: 'bold' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{
					richText: [ { text: 'Hello', style: { fontWeight: 'bold', textDecoration: 'underline' } } ]
				}
			);
		} );
	} );

	describe( 'addAlignmentSection', () => {
		test( 'should add alignment controls', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				textAlign: 'left',
				verticalAlign: 'top'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAlignmentSection( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalledTimes( 2 );
		} );

		test( 'horizontal align onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', textAlign: 'left' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAlignmentSection( ctx );

			const alignCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Horizontal Align'
			);
			const onChange = alignCall[ 0 ].onChange;

			onChange( 'center' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textAlign: 'center' }
			);
		} );

		test( 'vertical align onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', verticalAlign: 'top' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAlignmentSection( ctx );

			const alignCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Vertical Align'
			);
			const onChange = alignCall[ 0 ].onChange;

			onChange( 'middle' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ verticalAlign: 'middle' }
			);
		} );
	} );

	describe( 'addEndpoints', () => {
		test( 'should add start and end point inputs for arrows', () => {
			const ctx = createMockContext( {
				type: 'arrow',
				x1: 0,
				y1: 0,
				x2: 100,
				y2: 100
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEndpoints( ctx );

			// Should add 4 inputs: x1, y1, x2, y2
			expect( ctx.addInput ).toHaveBeenCalledTimes( 4 );
		} );

		test( 'endpoint onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEndpoints( ctx );

			// Find x1 input
			const x1Call = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'x1'
			);
			const onChange = x1Call[ 0 ].onChange;

			onChange( '50' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ x1: 50 }
			);
		} );
	} );

	describe( 'addArrowProperties', () => {
		test( 'should add arrow style controls', () => {
			const ctx = createMockContext( {
				type: 'arrow',
				arrowhead: 'arrow',
				arrowStyle: 'solid'
			} );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			expect( ctx.addSelect ).toHaveBeenCalled();
			expect( ctx.addInput ).toHaveBeenCalled();
		} );

		test( 'arrow size onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', arrowSize: 15 } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Head Size'
			);
			const onChange = sizeCall[ 0 ].onChange;

			onChange( '25' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ arrowSize: 25 }
			);
		} );

		test( 'tail width onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', tailWidth: 0, arrowStyle: 'single' } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Tail Width (%)'
			);
			const onChange = widthCall[ 0 ].onChange;

			onChange( '10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ tailWidthPercent: 10 }
			);
		} );

		test( 'tail width should be hidden when arrowStyle is double', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'double', tailWidth: 0 } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Tail Width (%)'
			);
			// Tail width control should not be rendered when arrowStyle is double
			expect( widthCall ).toBeUndefined();
		} );

		test( 'tail width should be shown when arrowStyle is single', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'single', tailWidth: 5 } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Tail Width (%)'
			);
			expect( widthCall ).toBeDefined();
			expect( widthCall[ 0 ].value ).toBe( 183.3 );
		} );

		test( 'tail width should be shown when arrowStyle is none', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'none', tailWidth: 10 } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Tail Width (%)'
			);
			expect( widthCall ).toBeDefined();
			expect( widthCall[ 0 ].value ).toBe( 266.7 );
		} );

		test( 'arrow ends onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'single' } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const endsCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Arrow Ends'
			);
			const onChange = endsCall[ 0 ].onChange;

			onChange( 'double' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ arrowStyle: 'double', tailWidthPercent: 100 }
			);
		} );

		test( 'arrow ends onChange to single should not affect tailWidth', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'double' } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const endsCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Arrow Ends'
			);
			const onChange = endsCall[ 0 ].onChange;

			onChange( 'single' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ arrowStyle: 'single' }
			);
		} );

		test( 'head scale onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', headScale: 1 } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const scaleCall = ctx.addSliderInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Head Scale'
			);
			const onChange = scaleCall[ 0 ].onChange;

			onChange( 150 );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ headScale: 1.5 }
			);
		} );
	} );

	describe( 'addPosition', () => {
		test( 'should add x, y, and rotation inputs', () => {
			const ctx = createMockContext( { x: 100, y: 200, rotation: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPosition( ctx );

			// Adds x, y, rotation = 3 inputs
			expect( ctx.addInput ).toHaveBeenCalledTimes( 3 );
		} );

		test( 'x position onChange should update layer', () => {
			const ctx = createMockContext( { x: 100, y: 200 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPosition( ctx );

			const xCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'x'
			);
			const onChange = xCall[ 0 ].onChange;

			onChange( '150' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ x: 150 }
			);
		} );
	} );

	describe( 'addCircleRadius', () => {
		test( 'should add radius input', () => {
			const ctx = createMockContext( { type: 'circle', radius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addCircleRadius( ctx );

			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Radius',
					value: 50
				} )
			);
		} );

		test( 'radius onChange should round value', () => {
			const ctx = createMockContext( { type: 'circle', radius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addCircleRadius( ctx );

			const radiusCall = ctx.addInput.mock.calls[ 0 ];
			const onChange = radiusCall[ 0 ].onChange;

			onChange( '75.7' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ radius: 76 }
			);
		} );
	} );

	describe( 'addEllipseProperties', () => {
		test( 'should add width and height inputs for ellipse', () => {
			const ctx = createMockContext( { type: 'ellipse', width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEllipseProperties( ctx );

			// Ellipse uses Width/Height labels, not RadiusX/RadiusY
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Width' } )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Height' } )
			);
		} );

		test( 'width onChange should update both width and radiusX', () => {
			const ctx = createMockContext( { type: 'ellipse', width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEllipseProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Width'
			);
			const onChange = widthCall[ 0 ].onChange;

			onChange( '300' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ width: 300, radiusX: 150 }
			);
		} );
	} );

	describe( 'addPolygonProperties', () => {
		test( 'should add sides and radius inputs', () => {
			const ctx = createMockContext( { type: 'polygon', sides: 6, radius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPolygonProperties( ctx );

			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Sides'
				} )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Radius'
				} )
			);
		} );

		test( 'sides onChange should clamp to min', () => {
			const ctx = createMockContext( { type: 'polygon', sides: 6 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPolygonProperties( ctx );

			const sidesCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Sides'
			);
			const onChange = sidesCall[ 0 ].onChange;

			// Test clamping to min (3)
			onChange( '1' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ sides: 3 }
			);
		} );

		test( 'radius onChange should round value', () => {
			const ctx = createMockContext( { type: 'polygon', radius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPolygonProperties( ctx );

			const radiusCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Radius'
			);
			const onChange = radiusCall[ 0 ].onChange;

			onChange( '75.7' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ radius: 76 }
			);
		} );
	} );

	describe( 'addStarProperties', () => {
		test( 'should add points and radius inputs', () => {
			const ctx = createMockContext( { type: 'star', points: 5, innerRadius: 25, outerRadius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Points' } )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Inner Radius' } )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Outer Radius' } )
			);
		} );

		test( 'points onChange should clamp to min', () => {
			const ctx = createMockContext( { type: 'star', points: 5 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			const pointsCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Points'
			);
			const onChange = pointsCall[ 0 ].onChange;

			// Test clamping to min (3)
			onChange( '1' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ points: 3 }
			);
		} );

		test( 'inner radius onChange should round value', () => {
			const ctx = createMockContext( { type: 'star', innerRadius: 25 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			const radiusCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Inner Radius'
			);
			const onChange = radiusCall[ 0 ].onChange;

			onChange( '30.7' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ innerRadius: 31 }
			);
		} );
	} );

	describe( 'addBlurProperties', () => {
		test( 'should add blur radius input', () => {
			const ctx = createMockContext( { type: 'blur', blurRadius: 12, width: 100, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addBlurProperties( ctx );

			// Should add dimensions (width, height) plus blur radius
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( {
					label: 'Blur Radius'
				} )
			);
		} );

		test( 'blur radius onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'blur', blurRadius: 12, width: 100, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addBlurProperties( ctx );

			const blurCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Blur Radius'
			);
			const onChange = blurCall[ 0 ].onChange;

			// Test clamping to max (64)
			onChange( '100' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ blurRadius: 64 }
			);
		} );

		test( 'blur radius should default to 12 for invalid input', () => {
			const ctx = createMockContext( { type: 'blur', blurRadius: 12, width: 100, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addBlurProperties( ctx );

			const blurCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Blur Radius'
			);
			const onChange = blurCall[ 0 ].onChange;

			// 0 is falsy so it defaults to 12, then Math.max(1, 12) = 12
			onChange( '0' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ blurRadius: 12 }
			);
		} );
	} );

	describe( 'addCalloutTailSection', () => {
		test( 'should add tail style for callout layers', () => {
			const ctx = createMockContext( {
				type: 'callout',
				tailStyle: 'triangle'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addCalloutTailSection( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalled();
		} );

		test( 'tail style onChange should update layer', () => {
			const ctx = createMockContext( { type: 'callout', tailStyle: 'triangle' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addCalloutTailSection( ctx );

			const styleCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Tail Style'
			);
			const onChange = styleCall[ 0 ].onChange;

			onChange( 'curved' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ tailStyle: 'curved' }
			);
		} );
	} );

	describe( 'addSimpleTextProperties', () => {
		test( 'should add text input and font size for simple text layers', () => {
			const ctx = createMockContext( {
				type: 'text',
				text: 'Hello',
				fontSize: 24
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addSimpleTextProperties( ctx );

			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Text' } )
			);
			expect( ctx.addInput ).toHaveBeenCalledWith(
				expect.objectContaining( { label: 'Font Size' } )
			);
		} );

		test( 'font size onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'text', fontSize: 16 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addSimpleTextProperties( ctx );

			const fsCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Font Size'
			);
			const onChange = fsCall[ 0 ].onChange;

			// Test clamping to min (6)
			onChange( '2' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontSize: 6 }
			);
		} );

		test( 'text stroke width onChange should update layer', () => {
			const ctx = createMockContext( { type: 'text', textStrokeWidth: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addSimpleTextProperties( ctx );

			const strokeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text Stroke Width'
			);
			const onChange = strokeCall[ 0 ].onChange;

			onChange( '3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textStrokeWidth: 3 }
			);
		} );

		test( 'text stroke color onChange should update layer', () => {
			const ctx = createMockContext( { type: 'text', textStrokeColor: '#000000' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addSimpleTextProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text Stroke Color'
			);
			const onChange = colorCall[ 0 ].onChange;

			onChange( '#ff0000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textStrokeColor: '#ff0000' }
			);
		} );
	} );

	describe( 'addMarkerProperties', () => {
		test( 'should have addMarkerProperties method', () => {
			const Builders = window.Layers.UI.PropertyBuilders;
			expect( typeof Builders.addMarkerProperties ).toBe( 'function' );
		} );

		test( 'should add marker controls with section', () => {
			const ctx = createMockContext( {
				type: 'marker',
				value: 1,
				style: 'circled',
				size: 24
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addInput ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalled();
			expect( ctx.addCheckbox ).toHaveBeenCalled();
			expect( ctx.addColorPicker ).toHaveBeenCalled();
		} );

		test( 'value input should update layer and name', () => {
			const ctx = createMockContext( {
				type: 'marker',
				value: 1,
				name: 'Marker 1'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const valueCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'value'
			);
			const onChange = valueCall[ 0 ].onChange;

			onChange( '5' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( { value: '5' } )
			);
		} );

		test( 'value input should not change name if custom name set', () => {
			const ctx = createMockContext( {
				type: 'marker',
				value: 1,
				name: 'Custom Name'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const valueCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'value'
			);
			const onChange = valueCall[ 0 ].onChange;

			onChange( '5' );

			// Should only have value, not name in the update
			const callArgs = ctx.editor.updateLayer.mock.calls[ 0 ][ 1 ];
			expect( callArgs.value ).toBe( '5' );
			expect( callArgs.name ).toBeUndefined();
		} );

		test( 'empty value should default to 1', () => {
			const ctx = createMockContext( {
				type: 'marker',
				value: 1,
				name: 'Marker 1'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const valueCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'value'
			);
			const onChange = valueCall[ 0 ].onChange;

			onChange( '  ' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( { value: '1' } )
			);
		} );

		test( 'style select should update layer', () => {
			const ctx = createMockContext( {
				type: 'marker',
				style: 'circled'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const styleCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].value === 'circled'
			);
			const onChange = styleCall[ 0 ].onChange;

			onChange( 'letter' );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ style: 'letter' }
			);
		} );

		test( 'size input should clamp to valid range', () => {
			const ctx = createMockContext( {
				type: 'marker',
				size: 24
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'size'
			);
			const onChange = sizeCall[ 0 ].onChange;

			// Test clamping to max (200)
			onChange( '500' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ size: 200 }
			);
		} );

		test( 'size input should clamp to min (10)', () => {
			const ctx = createMockContext( {
				type: 'marker',
				size: 24
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'size'
			);
			const onChange = sizeCall[ 0 ].onChange;

			onChange( '5' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ size: 10 }
			);
		} );

		test( 'fontSizeAdjust input should clamp to valid range', () => {
			const ctx = createMockContext( {
				type: 'marker',
				fontSizeAdjust: 0
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const adjustCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'fontSizeAdjust'
			);
			const onChange = adjustCall[ 0 ].onChange;

			// Test clamping to max (20)
			onChange( '50' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontSizeAdjust: 20 }
			);
		} );

		test( 'strokeWidth input should round to 0.5 increments', () => {
			const ctx = createMockContext( {
				type: 'marker',
				strokeWidth: 2
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const strokeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'strokeWidth'
			);
			const onChange = strokeCall[ 0 ].onChange;

			onChange( '3.3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ strokeWidth: 3.5 }
			);
		} );

		test( 'hasArrow checkbox should enable arrow with default position', () => {
			const ctx = createMockContext( {
				type: 'marker',
				hasArrow: false,
				x: 100,
				y: 100
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const arrowCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].prop === 'hasArrow'
			);
			const onChange = arrowCall[ 0 ].onChange;

			onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( {
					hasArrow: true,
					arrowX: 100,
					arrowY: 150
				} )
			);
		} );

		test( 'hasArrow checkbox should not set default position if already set', () => {
			const ctx = createMockContext( {
				type: 'marker',
				hasArrow: false,
				x: 100,
				y: 100,
				arrowX: 200,
				arrowY: 200
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			const arrowCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].prop === 'hasArrow'
			);
			const onChange = arrowCall[ 0 ].onChange;

			onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ hasArrow: true }
			);
		} );

		test( 'color pickers should update layer', () => {
			const ctx = createMockContext( {
				type: 'marker',
				color: '#000000',
				fill: '#ffffff',
				stroke: '#000000'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addMarkerProperties( ctx );

			// Text color
			const textColorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'color'
			);
			textColorCall[ 0 ].onChange( '#ff0000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ color: '#ff0000' }
			);

			// Fill color
			const fillCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'fill'
			);
			fillCall[ 0 ].onChange( '#00ff00' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fill: '#00ff00' }
			);

			// Stroke color
			const strokeCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'stroke'
			);
			strokeCall[ 0 ].onChange( '#0000ff' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ stroke: '#0000ff' }
			);
		} );
	} );

	describe( 'addDimensionProperties', () => {
		test( 'should have addDimensionProperties method', () => {
			const Builders = window.Layers.UI.PropertyBuilders;
			expect( typeof Builders.addDimensionProperties ).toBe( 'function' );
		} );

		test( 'should add dimension controls with section', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				text: '25.4 mm',
				fontSize: 12
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addInput ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalled();
			expect( ctx.addCheckbox ).toHaveBeenCalled();
			expect( ctx.addColorPicker ).toHaveBeenCalled();
		} );

		test( 'dimension value input should update text property', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				text: '25 mm'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const textCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'text'
			);
			const onChange = textCall[ 0 ].onChange;

			onChange( '50 mm' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ text: '50 mm' }
			);
		} );

		test( 'empty dimension value should set undefined', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				text: '25 mm'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const textCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'text'
			);
			const onChange = textCall[ 0 ].onChange;

			onChange( '' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ text: undefined }
			);
		} );

		test( 'fontSize input should clamp to valid range', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				fontSize: 12
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const fontCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'fontSize'
			);
			const onChange = fontCall[ 0 ].onChange;

			// Test clamping to min (6)
			onChange( '3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontSize: 6 }
			);
		} );

		test( 'strokeWidth input should round to 0.5 increments', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				strokeWidth: 1
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const strokeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'strokeWidth'
			);
			const onChange = strokeCall[ 0 ].onChange;

			onChange( '2.3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ strokeWidth: 2.5 }
			);
		} );

		test( 'orientation change to horizontal should align y2 to y1', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				orientation: 'free',
				x1: 100,
				y1: 100,
				x2: 200,
				y2: 150
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const orientCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].value === 'free'
			);
			const onChange = orientCall[ 0 ].onChange;

			onChange( 'horizontal' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ orientation: 'horizontal', y2: 100 }
			);
		} );

		test( 'orientation change to vertical should align x2 to x1', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				orientation: 'free',
				x1: 100,
				y1: 100,
				x2: 200,
				y2: 150
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const orientCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].value === 'free'
			);
			const onChange = orientCall[ 0 ].onChange;

			onChange( 'vertical' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ orientation: 'vertical', x2: 100 }
			);
		} );

		test( 'orientation change to vertical should ensure minimum span', () => {
			// When switching a horizontal line to vertical, y span is too small
			const ctx = createMockContext( {
				type: 'dimension',
				orientation: 'free',
				x1: 100,
				y1: 200,
				x2: 300,
				y2: 200
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const orientCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].value === 'free'
			);
			const onChange = orientCall[ 0 ].onChange;

			onChange( 'vertical' );
			// y2-y1=0 which is <20, so y2 should be extended using old x span (200)
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ orientation: 'vertical', x2: 100, y2: 400 }
			);
		} );

		test( 'orientation snap should use current layer state, not stale closure', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				orientation: 'free',
				x1: 100,
				y1: 100,
				x2: 200,
				y2: 200
			} );
			// Simulate a moved layer: getLayerById returns different coords
			ctx.editor.getLayerById = jest.fn().mockReturnValue( {
				id: 'test-layer-1',
				x1: 150, y1: 150, x2: 250, y2: 250
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const orientCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].value === 'free'
			);
			const onChange = orientCall[ 0 ].onChange;

			onChange( 'vertical' );
			// Should use current x1=150, not stale x1=100
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ orientation: 'vertical', x2: 150 }
			);
		} );

		test( 'endStyle select should update layer', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				endStyle: 'arrow'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const endCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'tick' )
			);
			const onChange = endCall[ 0 ].onChange;

			onChange( 'tick' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ endStyle: 'tick' }
			);
		} );

		test( 'textPosition select should update layer', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				textPosition: 'above'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const posCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'below' )
			);
			const onChange = posCall[ 0 ].onChange;

			onChange( 'below' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textPosition: 'below' }
			);
		} );

		test( 'textDirection select should update layer', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				textDirection: 'auto'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			// Find the textDirection select by looking for the one with 'auto-reversed' option
			const dirCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'auto-reversed' )
			);
			const onChange = dirCall[ 0 ].onChange;

			onChange( 'horizontal' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ textDirection: 'horizontal' }
			);
		} );

		test( 'extensionLength input should clamp to valid range', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				extensionLength: 10
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const extCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'extensionLength'
			);
			const onChange = extCall[ 0 ].onChange;

			// Test clamping to max (100)
			onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ extensionLength: 100 }
			);
		} );

		test( 'showBackground checkbox should update layer', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				showBackground: true
			} );
			ctx.editor.layerPanel = {
				updatePropertiesPanel: jest.fn()
			};
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const bgCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].prop === 'showBackground'
			);
			const onChange = bgCall[ 0 ].onChange;

			onChange( false );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ showBackground: false }
			);
		} );

		test( 'backgroundColor color picker should update layer when showBackground is true', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				showBackground: true,
				backgroundColor: '#ffffff'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const bgColorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'backgroundColor'
			);
			expect( bgColorCall ).toBeDefined();

			bgColorCall[ 0 ].onChange( '#f0f0f0' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ backgroundColor: '#f0f0f0' }
			);
		} );

		test( 'backgroundColor color picker should not appear when showBackground is false', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				showBackground: false
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const bgColorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'backgroundColor'
			);
			expect( bgColorCall ).toBeUndefined();
		} );

		test( 'toleranceType select should update layer and refresh panel', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				toleranceType: 'none'
			} );
			ctx.editor.layerPanel = {
				updatePropertiesPanel: jest.fn()
			};
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const tolCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'symmetric' )
			);
			const onChange = tolCall[ 0 ].onChange;

			onChange( 'symmetric' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ toleranceType: 'symmetric' }
			);
		} );

		test( 'toleranceValue input should appear for symmetric type', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				toleranceType: 'symmetric',
				toleranceValue: '0.1'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const tolValCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceValue'
			);
			expect( tolValCall ).toBeDefined();

			tolValCall[ 0 ].onChange( '0.2' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ toleranceValue: '0.2' }
			);
		} );

		test( 'toleranceUpper and toleranceLower should appear for deviation type', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				toleranceType: 'deviation',
				toleranceUpper: '+0.1',
				toleranceLower: '-0.1'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const upperCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceUpper'
			);
			const lowerCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceLower'
			);

			expect( upperCall ).toBeDefined();
			expect( lowerCall ).toBeDefined();

			upperCall[ 0 ].onChange( '+0.2' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ toleranceUpper: '+0.2' }
			);

			lowerCall[ 0 ].onChange( '-0.2' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ toleranceLower: '-0.2' }
			);
		} );

		test( 'toleranceUpper and toleranceLower should appear for limits type', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				toleranceType: 'limits',
				toleranceUpper: '25.5',
				toleranceLower: '25.3'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const upperCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceUpper'
			);
			const lowerCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceLower'
			);

			expect( upperCall ).toBeDefined();
			expect( lowerCall ).toBeDefined();
		} );

		test( 'tolerance inputs should not appear for none type', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				toleranceType: 'none'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const tolValCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceValue'
			);
			const upperCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceUpper'
			);
			const lowerCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'toleranceLower'
			);

			expect( tolValCall ).toBeUndefined();
			expect( upperCall ).toBeUndefined();
			expect( lowerCall ).toBeUndefined();
		} );

		test( 'marker size should appear for arrow end style', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				endStyle: 'arrow',
				arrowSize: 8
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'arrowSize'
			);
			expect( sizeCall ).toBeDefined();

			sizeCall[ 0 ].onChange( '12' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ arrowSize: 12 }
			);
		} );

		test( 'tick size should appear for tick end style', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				endStyle: 'tick',
				tickSize: 6
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'tickSize'
			);
			expect( sizeCall ).toBeDefined();

			sizeCall[ 0 ].onChange( '10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ tickSize: 10 }
			);
		} );

		test( 'marker size should not appear for none end style', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				endStyle: 'none'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			const arrowSizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'arrowSize'
			);
			const tickSizeCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'tickSize'
			);

			expect( arrowSizeCall ).toBeUndefined();
			expect( tickSizeCall ).toBeUndefined();
		} );

		test( 'color pickers should update layer', () => {
			const ctx = createMockContext( {
				type: 'dimension',
				color: '#000000',
				stroke: '#000000'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addDimensionProperties( ctx );

			// Text color
			const textColorCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'color'
			);
			textColorCall[ 0 ].onChange( '#ff0000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ color: '#ff0000' }
			);

			// Stroke color
			const strokeCall = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].prop === 'stroke'
			);
			strokeCall[ 0 ].onChange( '#0000ff' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ stroke: '#0000ff' }
			);
		} );
	} );

	describe( 'addAngleDimensionProperties', () => {
		test( 'should have addAngleDimensionProperties method', () => {
			const Builders = window.Layers.UI.PropertyBuilders;
			expect( typeof Builders.addAngleDimensionProperties ).toBe( 'function' );
		} );

		test( 'should add angle dimension controls', () => {
			const ctx = createMockContext( {
				type: 'angleDimension',
				text: '45°',
				fontSize: 12,
				arcRadius: 40
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			expect( ctx.addSection ).toHaveBeenCalled();
			expect( ctx.addInput ).toHaveBeenCalled();
			expect( ctx.addColorPicker ).toHaveBeenCalled();
			expect( ctx.addCheckbox ).toHaveBeenCalled();
			expect( ctx.addSelect ).toHaveBeenCalled();
		} );

		test( 'dimension value input should update text property', () => {
			const ctx = createMockContext( { type: 'angleDimension', text: '45°' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const textCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'text' );
			textCall[ 0 ].onChange( '90°' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { text: '90°' } );
		} );

		test( 'empty dimension value should set undefined', () => {
			const ctx = createMockContext( { type: 'angleDimension', text: '45°' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const textCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'text' );
			textCall[ 0 ].onChange( '' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { text: undefined } );
		} );

		test( 'fontSize should clamp to max and call updateWithDefaults', () => {
			const ctx = createMockContext( { type: 'angleDimension', fontSize: 12 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'fontSize' );
			sizeCall[ 0 ].onChange( '2000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { fontSize: 1000 } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { fontSize: 1000 } );
		} );

		test( 'fontSize should clamp to min', () => {
			const ctx = createMockContext( { type: 'angleDimension', fontSize: 12 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const sizeCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'fontSize' );
			sizeCall[ 0 ].onChange( '1' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { fontSize: 6 } );
		} );

		test( 'text color should use updateWithDefaults', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'color' );
			colorCall[ 0 ].onChange( '#ff0000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { color: '#ff0000' } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { color: '#ff0000' } );
		} );

		test( 'stroke color should use updateWithDefaults', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const strokeCall = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'stroke' );
			strokeCall[ 0 ].onChange( '#0000ff' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { stroke: '#0000ff' } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { stroke: '#0000ff' } );
		} );

		test( 'strokeWidth should clamp to max and round to 0.5', () => {
			const ctx = createMockContext( { type: 'angleDimension', strokeWidth: 1 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'strokeWidth' );
			widthCall[ 0 ].onChange( '20' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { strokeWidth: 10 } );
		} );

		test( 'strokeWidth should round to nearest 0.5', () => {
			const ctx = createMockContext( { type: 'angleDimension', strokeWidth: 1 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const widthCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'strokeWidth' );
			widthCall[ 0 ].onChange( '3.3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { strokeWidth: 3.5 } );
		} );

		test( 'arcRadius should clamp to max', () => {
			const ctx = createMockContext( { type: 'angleDimension', arcRadius: 40 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arcCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'arcRadius' );
			arcCall[ 0 ].onChange( '1000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { arcRadius: 500 } );
		} );

		test( 'arcRadius should clamp to min', () => {
			const ctx = createMockContext( { type: 'angleDimension', arcRadius: 40 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arcCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'arcRadius' );
			arcCall[ 0 ].onChange( '1' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { arcRadius: 10 } );
		} );

		test( 'reflexAngle checkbox should toggle', () => {
			const ctx = createMockContext( { type: 'angleDimension', reflexAngle: false } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const reflexCall = ctx.addCheckbox.mock.calls.find( ( call ) => call[ 0 ].prop === 'reflexAngle' );
			reflexCall[ 0 ].onChange( true );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { reflexAngle: true } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { reflexAngle: true } );
		} );

		test( 'reflexAngle integer 1 should show as checked', () => {
			const ctx = createMockContext( { type: 'angleDimension', reflexAngle: 1 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const reflexCall = ctx.addCheckbox.mock.calls.find( ( call ) => call[ 0 ].prop === 'reflexAngle' );
			expect( reflexCall[ 0 ].checked ).toBe( true );
		} );

		test( 'precision should clamp to max', () => {
			const ctx = createMockContext( { type: 'angleDimension', precision: 1 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const precCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'precision' );
			precCall[ 0 ].onChange( '10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { precision: 6 } );
		} );

		test( 'precision should clamp to min', () => {
			const ctx = createMockContext( { type: 'angleDimension', precision: 1 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const precCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'precision' );
			precCall[ 0 ].onChange( '-5' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { precision: 0 } );
		} );

		test( 'endStyle select should update via updateWithDefaults', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const endStyleCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'tick' )
			);
			endStyleCall[ 0 ].onChange( 'tick' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { endStyle: 'tick' } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { endStyle: 'tick' } );
		} );

		test( 'should show tickSize for tick endStyle', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'tick', tickSize: 6 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tickCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'tickSize' );
			expect( tickCall ).toBeDefined();
			tickCall[ 0 ].onChange( '20' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { tickSize: 20 } );
		} );

		test( 'should show arrowSize for arrow endStyle', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow', arrowSize: 8 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowSizeCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'arrowSize' );
			expect( arrowSizeCall ).toBeDefined();
		} );

		test( 'should show arrowSize for dot endStyle', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'dot' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowSizeCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'arrowSize' );
			expect( arrowSizeCall ).toBeDefined();
		} );

		test( 'should NOT show marker size for none endStyle', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'none' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tickCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'tickSize' );
			const arrowCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'arrowSize' );
			expect( tickCall ).toBeUndefined();
			expect( arrowCall ).toBeUndefined();
		} );

		test( 'marker size onChange should clamp and use correct prop', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'tick', tickSize: 6 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tickCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'tickSize' );
			tickCall[ 0 ].onChange( '100' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { tickSize: 40 } );
		} );

		test( 'arrow position should show inside when arrowsInside is default', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'inside' )
			);
			expect( arrowPosCall[ 0 ].value ).toBe( 'inside' );
		} );

		test( 'arrow position should show outside when arrowsInside is false', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow', arrowsInside: false } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'inside' )
			);
			expect( arrowPosCall[ 0 ].value ).toBe( 'outside' );
		} );

		test( 'arrow position should show outside when arrowsInside is integer 0', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow', arrowsInside: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'inside' )
			);
			expect( arrowPosCall[ 0 ].value ).toBe( 'outside' );
		} );

		test( 'arrow position onChange should set arrowsInside boolean', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'arrow' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'inside' )
			);
			arrowPosCall[ 0 ].onChange( 'outside' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { arrowsInside: false } );
			arrowPosCall[ 0 ].onChange( 'inside' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { arrowsInside: true } );
		} );

		test( 'should NOT show arrow position for non-arrow endStyle', () => {
			const ctx = createMockContext( { type: 'angleDimension', endStyle: 'tick' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const arrowPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'inside' )
			);
			expect( arrowPosCall ).toBeUndefined();
		} );

		test( 'textPosition select should update', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const textPosCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'above' )
			);
			textPosCall[ 0 ].onChange( 'above' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { textPosition: 'above' } );
		} );

		test( 'textDirection select should update', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const textDirCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'auto-reversed' )
			);
			textDirCall[ 0 ].onChange( 'horizontal' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { textDirection: 'horizontal' } );
		} );

		test( 'extensionLength should clamp to range', () => {
			const ctx = createMockContext( { type: 'angleDimension', extensionLength: 10 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const extCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'extensionLength' );
			extCall[ 0 ].onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { extensionLength: 100 } );

			extCall[ 0 ].onChange( '-5' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { extensionLength: 0 } );
		} );

		test( 'textOffset should clamp to range', () => {
			const ctx = createMockContext( { type: 'angleDimension', textOffset: 0 } );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const offsetCall = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'textOffset' );
			offsetCall[ 0 ].onChange( '-3000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { textOffset: -2000 } );

			offsetCall[ 0 ].onChange( '5000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { textOffset: 2000 } );
		} );

		test( 'showBackground true should show background color picker', () => {
			const ctx = createMockContext( {
				type: 'angleDimension',
				showBackground: true,
				backgroundColor: '#ffffff'
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const bgColor = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'backgroundColor' );
			expect( bgColor ).toBeDefined();
		} );

		test( 'showBackground false should NOT show background color picker', () => {
			const ctx = createMockContext( { type: 'angleDimension', showBackground: false } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const bgColor = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'backgroundColor' );
			expect( bgColor ).toBeUndefined();
		} );

		test( 'showBackground toggle should refresh panel', () => {
			jest.useFakeTimers();
			const ctx = createMockContext( { type: 'angleDimension', showBackground: true } );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const bgCheck = ctx.addCheckbox.mock.calls.find( ( call ) => call[ 0 ].prop === 'showBackground' );
			bgCheck[ 0 ].onChange( false );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { showBackground: false } );

			jest.runAllTimers();
			expect( ctx.editor.layerPanel.updatePropertiesPanel ).toHaveBeenCalledWith( 'test-layer-1' );
			jest.useRealTimers();
		} );

		test( 'toleranceType none should not show tolerance inputs', () => {
			const ctx = createMockContext( { type: 'angleDimension', toleranceType: 'none' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tolValue = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceValue' );
			const tolUpper = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceUpper' );
			expect( tolValue ).toBeUndefined();
			expect( tolUpper ).toBeUndefined();
		} );

		test( 'toleranceType symmetric should show toleranceValue input', () => {
			const ctx = createMockContext( { type: 'angleDimension', toleranceType: 'symmetric' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tolValue = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceValue' );
			expect( tolValue ).toBeDefined();
			tolValue[ 0 ].onChange( '0.5' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { toleranceValue: '0.5' } );
		} );

		test( 'toleranceType deviation should show upper and lower inputs', () => {
			const ctx = createMockContext( { type: 'angleDimension', toleranceType: 'deviation' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tolUpper = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceUpper' );
			const tolLower = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceLower' );
			expect( tolUpper ).toBeDefined();
			expect( tolLower ).toBeDefined();

			tolUpper[ 0 ].onChange( '+0.5' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { toleranceUpper: '+0.5' } );
			tolLower[ 0 ].onChange( '-0.3' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { toleranceLower: '-0.3' } );
		} );

		test( 'toleranceType limits should show upper and lower inputs', () => {
			const ctx = createMockContext( { type: 'angleDimension', toleranceType: 'limits' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tolUpper = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceUpper' );
			const tolLower = ctx.addInput.mock.calls.find( ( call ) => call[ 0 ].prop === 'toleranceLower' );
			expect( tolUpper ).toBeDefined();
			expect( tolLower ).toBeDefined();
		} );

		test( 'toleranceType onChange should update and refresh panel', () => {
			jest.useFakeTimers();
			const ctx = createMockContext( { type: 'angleDimension', toleranceType: 'none' } );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const tolTypeCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].options && call[ 0 ].options.some( ( o ) => o.value === 'symmetric' )
			);
			tolTypeCall[ 0 ].onChange( 'symmetric' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { toleranceType: 'symmetric' } );

			jest.runAllTimers();
			expect( ctx.editor.layerPanel.updatePropertiesPanel ).toHaveBeenCalledWith( 'test-layer-1' );
			jest.useRealTimers();
		} );

		test( 'updateWithDefaults should not throw when canvasManager is missing', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			// No canvasManager set
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'color' );
			expect( () => colorCall[ 0 ].onChange( '#ff0000' ) ).not.toThrow();
		} );

		test( 'updateWithDefaults should not throw when updateAngleDimensionDefaults is missing', () => {
			const ctx = createMockContext( { type: 'angleDimension' } );
			ctx.editor.canvasManager = {};
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const colorCall = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'color' );
			expect( () => colorCall[ 0 ].onChange( '#ff0000' ) ).not.toThrow();
		} );

		test( 'backgroundColor onChange should call updateWithDefaults', () => {
			const ctx = createMockContext( {
				type: 'angleDimension',
				showBackground: true,
				backgroundColor: '#ffffff'
			} );
			ctx.editor.canvasManager = { updateAngleDimensionDefaults: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAngleDimensionProperties( ctx );

			const bgColor = ctx.addColorPicker.mock.calls.find( ( call ) => call[ 0 ].prop === 'backgroundColor' );
			bgColor[ 0 ].onChange( '#000000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { backgroundColor: '#000000' } );
			expect( ctx.editor.canvasManager.updateAngleDimensionDefaults ).toHaveBeenCalledWith( { backgroundColor: '#000000' } );
		} );
	} );

	describe( 'addTextShadowSection - shadow default values', () => {
		test( 'should set default shadow values when enabling and properties are undefined', () => {
			const ctx = createMockContext( { type: 'text', textShadow: false } );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const shadowCheck = ctx.addCheckbox.mock.calls[ 0 ];
			shadowCheck[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( {
					textShadow: true,
					textShadowColor: 'rgba(0, 0, 0, 0.5)',
					textShadowBlur: 4,
					textShadowOffsetX: 2,
					textShadowOffsetY: 2
				} )
			);
		} );

		test( 'should NOT override existing shadow values when enabling', () => {
			const ctx = createMockContext( {
				type: 'text',
				textShadow: false,
				textShadowColor: '#ff0000',
				textShadowBlur: 10,
				textShadowOffsetX: 5,
				textShadowOffsetY: 5
			} );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const shadowCheck = ctx.addCheckbox.mock.calls[ 0 ];
			shadowCheck[ 0 ].onChange( true );

			const updateCall = ctx.editor.updateLayer.mock.calls[ 0 ];
			expect( updateCall[ 1 ].textShadow ).toBe( true );
			// Existing values should NOT be overridden
			expect( updateCall[ 1 ].textShadowColor ).toBeUndefined();
			expect( updateCall[ 1 ].textShadowBlur ).toBeUndefined();
		} );

		test( 'should set partial defaults when some shadow values undefined', () => {
			const ctx = createMockContext( {
				type: 'text',
				textShadow: false,
				textShadowColor: '#ff0000'
				// textShadowBlur, textShadowOffsetX, textShadowOffsetY intentionally omitted
			} );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const shadowCheck = ctx.addCheckbox.mock.calls[ 0 ];
			shadowCheck[ 0 ].onChange( true );

			const updateCall = ctx.editor.updateLayer.mock.calls[ 0 ];
			expect( updateCall[ 1 ].textShadow ).toBe( true );
			// Existing color should NOT be overridden
			expect( updateCall[ 1 ].textShadowColor ).toBeUndefined();
			// Missing values SHOULD get defaults
			expect( updateCall[ 1 ].textShadowBlur ).toBe( 4 );
			expect( updateCall[ 1 ].textShadowOffsetX ).toBe( 2 );
			expect( updateCall[ 1 ].textShadowOffsetY ).toBe( 2 );
		} );
	} );

	describe( 'addRichTextFormatting - highlight and decoration edge cases', () => {
		test( 'highlight enable should apply default yellow background', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: {} } ]
			} );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Highlight'
			);
			expect( highlightCheck ).toBeDefined();
			highlightCheck[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( {
					richText: [ expect.objectContaining( {
						style: expect.objectContaining( { backgroundColor: 'rgba(255, 255, 0, 0.5)' } )
					} ) ]
				} )
			);
		} );

		test( 'highlight disable should set backgroundColor to null', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { backgroundColor: 'rgba(255, 255, 0, 0.5)' } } ]
			} );
			ctx.editor.layerPanel = { updatePropertiesPanel: jest.fn() };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Highlight'
			);
			highlightCheck[ 0 ].onChange( false );

			const lastCallArgs = ctx.editor.updateLayer.mock.calls[ ctx.editor.updateLayer.mock.calls.length - 1 ];
			expect( lastCallArgs[ 1 ].richText[ 0 ].style.backgroundColor ).toBeNull();
		} );

		test( 'should show highlight color picker when highlight exists', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { backgroundColor: 'rgba(255,0,0,0.5)' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightColor = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].property === 'highlightColor'
			);
			expect( highlightColor ).toBeDefined();
		} );

		test( 'should NOT show highlight color picker when no highlight', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: {} } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightColor = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].property === 'highlightColor'
			);
			expect( highlightColor ).toBeUndefined();
		} );

		test( 'applyStyleToAllRuns should create richText from text when none exists', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Some text' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCheck[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( {
					richText: [ expect.objectContaining( { text: 'Some text' } ) ]
				} )
			);
		} );

		test( 'applyStyleToAllRuns should not update when no text and no richText', () => {
			const ctx = createMockContext( { type: 'textbox', text: '' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCheck[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).not.toHaveBeenCalled();
		} );

		test( 'toggleDecoration should add keyword to existing decoration', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { textDecoration: 'underline' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Toggle strikethrough ON (while underline is already present)
			const strikeCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Strikethrough'
			);
			strikeCheck[ 0 ].onChange( true );

			const lastCallArgs = ctx.editor.updateLayer.mock.calls[ ctx.editor.updateLayer.mock.calls.length - 1 ];
			expect( lastCallArgs[ 1 ].richText[ 0 ].style.textDecoration ).toBe( 'underline line-through' );
		} );

		test( 'toggleDecoration should remove keyword preserving others', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { textDecoration: 'underline line-through' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Toggle underline OFF (should preserve line-through)
			const underlineCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCheck[ 0 ].onChange( false );

			const lastCallArgs = ctx.editor.updateLayer.mock.calls[ ctx.editor.updateLayer.mock.calls.length - 1 ];
			expect( lastCallArgs[ 1 ].richText[ 0 ].style.textDecoration ).toBe( 'line-through' );
		} );

		test( 'allRunsHaveStyle should handle combined textDecoration values', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { textDecoration: 'underline line-through' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Both underline and strikethrough checkboxes should be checked
			const underlineCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			const strikeCheck = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Strikethrough'
			);
			expect( underlineCheck[ 0 ].value ).toBe( true );
			expect( strikeCheck[ 0 ].value ).toBe( true );
		} );

		test( 'highlight color picker onChange should update all runs', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'hello', style: { backgroundColor: 'rgba(255,255,0,0.5)' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightColor = ctx.addColorPicker.mock.calls.find(
				( call ) => call[ 0 ].property === 'highlightColor'
			);
			highlightColor[ 0 ].onChange( '#ff0000' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				expect.objectContaining( {
					richText: [ expect.objectContaining( {
						style: expect.objectContaining( { backgroundColor: '#ff0000' } )
					} ) ]
				} )
			);
		} );
	} );

	describe( 'addTextProperties edge cases', () => {
		test( 'should use single-line input when useTextarea is false', () => {
			const ctx = createMockContext( { type: 'text', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx, { useTextarea: false } );

			const textCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Text'
			);
			expect( textCall[ 0 ].type ).toBe( 'text' );
			expect( textCall[ 0 ].maxLength ).toBe( 1000 );
		} );

		test( 'font size onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'textbox', fontSize: 16 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx, { maxFontSize: 100 } );

			const fontCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'fontSize'
			);
			const onChange = fontCall[ 0 ].onChange;

			// Test clamping to max
			onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontSize: 100 }
			);

			// Test clamping to min
			onChange( '2' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontSize: 6 }
			);
		} );

		test( 'bold checkbox onChange should toggle fontWeight', () => {
			const ctx = createMockContext( { type: 'textbox', fontWeight: 'normal' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const boldCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Bold'
			);
			const onChange = boldCall[ 0 ].onChange;

			onChange( true );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontWeight: 'bold' }
			);

			onChange( false );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontWeight: 'normal' }
			);
		} );

		test( 'italic checkbox onChange should toggle fontStyle', () => {
			const ctx = createMockContext( { type: 'textbox', fontStyle: 'normal' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const italicCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Italic'
			);
			const onChange = italicCall[ 0 ].onChange;

			onChange( true );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontStyle: 'italic' }
			);

			onChange( false );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontStyle: 'normal' }
			);
		} );

		test( 'font family onChange should update layer', () => {
			const ctx = createMockContext( { type: 'textbox', fontFamily: 'Arial' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			const fontCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Font'
			);
			const onChange = fontCall[ 0 ].onChange;

			onChange( 'Times New Roman' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ fontFamily: 'Times New Roman' }
			);
		} );
	} );

	describe( 'addAlignmentSection edge cases', () => {
		test( 'padding onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'textbox', padding: 8 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addAlignmentSection( ctx );

			const paddingCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'padding'
			);
			const onChange = paddingCall[ 0 ].onChange;

			// Test clamping to max (100)
			onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ padding: 100 }
			);

			// Test clamping to min (0)
			onChange( '-10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ padding: 0 }
			);
		} );
	} );

	describe( 'addPosition edge cases', () => {
		test( 'y position onChange should update layer', () => {
			const ctx = createMockContext( { x: 100, y: 200 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPosition( ctx );

			const yCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'y'
			);
			const onChange = yCall[ 0 ].onChange;

			onChange( '250' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ y: 250 }
			);
		} );

		test( 'rotation onChange should update layer and round value', () => {
			const ctx = createMockContext( { rotation: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPosition( ctx );

			const rotCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'rotation'
			);
			const onChange = rotCall[ 0 ].onChange;

			onChange( '45.7' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ rotation: 46 }
			);
		} );
	} );

	describe( 'addEndpoints edge cases', () => {
		test( 'y1 onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEndpoints( ctx );

			const y1Call = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'y1'
			);
			const onChange = y1Call[ 0 ].onChange;

			onChange( '25' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ y1: 25 }
			);
		} );

		test( 'x2 onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEndpoints( ctx );

			const x2Call = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'x2'
			);
			const onChange = x2Call[ 0 ].onChange;

			onChange( '150' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ x2: 150 }
			);
		} );

		test( 'y2 onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEndpoints( ctx );

			const y2Call = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'y2'
			);
			const onChange = y2Call[ 0 ].onChange;

			onChange( '150' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ y2: 150 }
			);
		} );
	} );

	describe( 'addArrowProperties edge cases', () => {
		test( 'head type onChange should update layer', () => {
			const ctx = createMockContext( { type: 'arrow', arrowHeadType: 'pointed' } );
			ctx.addSliderInput = jest.fn();
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const typeCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Head Type'
			);
			const onChange = typeCall[ 0 ].onChange;

			onChange( 'chevron' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ arrowHeadType: 'chevron' }
			);
		} );

		test( 'arrow ends onChange should refresh properties panel', () => {
			const ctx = createMockContext( { type: 'arrow', arrowStyle: 'single' } );
			ctx.addSliderInput = jest.fn();
			ctx.editor.layerPanel = {
				updatePropertiesPanel: jest.fn()
			};
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addArrowProperties( ctx );

			const endsCall = ctx.addSelect.mock.calls.find(
				( call ) => call[ 0 ].label === 'Arrow Ends'
			);
			const onChange = endsCall[ 0 ].onChange;

			// Use fake timers to test setTimeout
			jest.useFakeTimers();
			onChange( 'double' );
			jest.runAllTimers();
			jest.useRealTimers();

			expect( ctx.editor.layerPanel.updatePropertiesPanel ).toHaveBeenCalled();
		} );
	} );

	describe( 'addEllipseProperties edge cases', () => {
		test( 'height onChange should update both height and radiusY', () => {
			const ctx = createMockContext( { type: 'ellipse', width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addEllipseProperties( ctx );

			const heightCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Height'
			);
			const onChange = heightCall[ 0 ].onChange;

			onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ height: 200, radiusY: 100 }
			);
		} );
	} );

	describe( 'addStarProperties edge cases', () => {
		test( 'outer radius onChange should round value', () => {
			const ctx = createMockContext( { type: 'star', outerRadius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			const outerCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Outer Radius'
			);
			const onChange = outerCall[ 0 ].onChange;

			onChange( '75.7' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ outerRadius: 76 }
			);
		} );

		test( 'point radius onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'star', pointRadius: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			const pointCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Point Radius'
			);
			const onChange = pointCall[ 0 ].onChange;

			// Test clamping to min (0)
			onChange( '-10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ pointRadius: 0 }
			);
		} );

		test( 'valley radius onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'star', valleyRadius: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addStarProperties( ctx );

			const valleyCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Valley Radius'
			);
			const onChange = valleyCall[ 0 ].onChange;

			// Test clamping to min (0)
			onChange( '-10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ valleyRadius: 0 }
			);
		} );
	} );

	describe( 'addPolygonProperties edge cases', () => {
		test( 'corner radius onChange should clamp to valid range', () => {
			const ctx = createMockContext( { type: 'polygon', cornerRadius: 0 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addPolygonProperties( ctx );

			const cornerCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].label === 'Corner Radius'
			);
			const onChange = cornerCall[ 0 ].onChange;

			// Test clamping to min (0)
			onChange( '-10' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith(
				'test-layer-1',
				{ cornerRadius: 0 }
			);
		} );
	} );

	describe( 'message helper fallback', () => {
		test( 'should use fallback when layersMessages not available', () => {
			// Temporarily remove layersMessages
			const original = window.layersMessages;
			delete window.layersMessages;

			const ctx = createMockContext( { width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// Should not throw
			expect( () => Builders.addDimensions( ctx ) ).not.toThrow();

			// Restore
			window.layersMessages = original;
		} );

		test( 'should use fallback when layersMessages.get is not a function', () => {
			const original = window.layersMessages;
			window.layersMessages = {};

			const ctx = createMockContext( { width: 200, height: 100 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// Should not throw
			expect( () => Builders.addDimensions( ctx ) ).not.toThrow();

			// Restore
			window.layersMessages = original;
		} );
	} );

	describe( 'getConstants edge cases', () => {
		test( 'should handle missing Layers.Constants gracefully', () => {
			const original = window.Layers.Constants;
			delete window.Layers.Constants;

			const ctx = createMockContext( { type: 'circle', radius: 50 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// Should not throw and use fallback values
			expect( () => Builders.addCircleRadius( ctx ) ).not.toThrow();

			// Restore
			window.Layers.Constants = original;
		} );

		test( 'should handle missing DEFAULTS gracefully in polygon', () => {
			const original = window.Layers.Constants;
			window.Layers.Constants = { LAYER_TYPES: {}, LIMITS: {} };

			const ctx = createMockContext( { type: 'polygon', sides: 6 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// Should not throw and use fallback values
			expect( () => Builders.addPolygonProperties( ctx ) ).not.toThrow();

			// Restore
			window.Layers.Constants = original;
		} );

		test( 'should handle missing LIMITS gracefully in star', () => {
			const original = window.Layers.Constants;
			window.Layers.Constants = { LAYER_TYPES: {}, DEFAULTS: {} };

			const ctx = createMockContext( { type: 'star', points: 5 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// Should not throw and use fallback values
			expect( () => Builders.addStarProperties( ctx ) ).not.toThrow();

			// Restore
			window.Layers.Constants = original;
		} );
	} );

	// ========================================================================
	// Branch coverage gap tests
	// ========================================================================

	describe( 'msg() fallback - branch coverage', () => {
		test( 'should use fallback text when layersMessages is null', () => {
			const origMessages = window.layersMessages;
			window.layersMessages = null;

			const ctx = createMockContext( { type: 'rectangle' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// addDimensionProperties calls msg() internally; should not throw
			expect( () => Builders.addDimensionProperties( ctx ) ).not.toThrow();
			// Labels should use fallback text
			expect( ctx.addInput ).toHaveBeenCalled();

			window.layersMessages = origMessages;
		} );

		test( 'should use fallback when layersMessages.get is not a function', () => {
			const origMessages = window.layersMessages;
			window.layersMessages = { get: 'not-a-function' };

			const ctx = createMockContext( { type: 'rectangle' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			expect( () => Builders.addDimensionProperties( ctx ) ).not.toThrow();

			window.layersMessages = origMessages;
		} );
	} );

	describe( 'getConstants() fallback branches', () => {
		test( 'should use fallback defaults when Constants is null', () => {
			const original = window.Layers.Constants;
			window.Layers.Constants = null;

			const ctx = createMockContext( { type: 'rectangle', fill: 'blur', blurRadius: 12 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			// addBlurProperties uses getConstants() for BLUR_RADIUS defaults
			expect( () => Builders.addBlurProperties( ctx ) ).not.toThrow();

			window.Layers.Constants = original;
		} );

		test( 'should use fallback when EFFECTS is missing from DEFAULTS', () => {
			const original = window.Layers.Constants;
			window.Layers.Constants = { LAYER_TYPES: {}, DEFAULTS: {}, LIMITS: {} };

			const ctx = createMockContext( { type: 'rectangle', fill: 'blur', blurRadius: 12 } );
			const Builders = window.Layers.UI.PropertyBuilders;

			expect( () => Builders.addBlurProperties( ctx ) ).not.toThrow();

			window.Layers.Constants = original;
		} );
	} );

	describe( 'addTextProperties - branch coverage', () => {
		test( 'should skip textarea when skipTextarea option is true', () => {
			const ctx = createMockContext( { type: 'textbox', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx, { skipTextarea: true } );

			// Should NOT have a textarea/text input as first call
			// But should still have font, size, bold, italic, color inputs
			const textInputCalls = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].label === 'Text'
			);
			expect( textInputCalls ).toHaveLength( 0 );
			// Font size should still be present
			const fontSizeCalls = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].label === 'Font Size'
			);
			expect( fontSizeCalls ).toHaveLength( 1 );
		} );

		test( 'should use single-line input when useTextarea is false', () => {
			const ctx = createMockContext( { type: 'text', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx, { useTextarea: false } );

			const textInputCalls = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].label === 'Text'
			);
			expect( textInputCalls ).toHaveLength( 1 );
			expect( textInputCalls[ 0 ][ 0 ].type ).toBe( 'text' );
			// Max length should use single-line default (1000)
			expect( textInputCalls[ 0 ][ 0 ].maxLength ).toBe( 1000 );
		} );

		test( 'should use fallback font options when FontConfig is missing', () => {
			const originalFontConfig = window.Layers.FontConfig;
			delete window.Layers.FontConfig;

			const ctx = createMockContext( { type: 'text', fontFamily: 'Times New Roman' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			// addSelect should have been called with fallback fonts
			expect( ctx.addSelect ).toHaveBeenCalled();
			const selectCall = ctx.addSelect.mock.calls[ 0 ][ 0 ];
			const fontValues = selectCall.options.map( ( o ) => o.value );
			expect( fontValues ).toContain( 'Arial' );
			expect( fontValues ).toContain( 'Times New Roman' );

			window.Layers.FontConfig = originalFontConfig;
		} );

		test( 'should use FontConfig.findMatchingFont when available', () => {
			window.Layers.FontConfig = {
				getFontOptions: jest.fn().mockReturnValue( [
					{ value: 'Custom Font', text: 'Custom Font' }
				] ),
				findMatchingFont: jest.fn().mockReturnValue( 'Custom Font' )
			};

			const ctx = createMockContext( { type: 'text', fontFamily: 'Some Font' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			expect( window.Layers.FontConfig.findMatchingFont ).toHaveBeenCalledWith( 'Some Font' );

			delete window.Layers.FontConfig;
		} );

		test( 'should default fontFamily to Arial when layer has no fontFamily', () => {
			const originalFontConfig = window.Layers.FontConfig;
			delete window.Layers.FontConfig;

			const ctx = createMockContext( { type: 'text' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx );

			// The select value should be 'Arial' (default)
			expect( ctx.addSelect ).toHaveBeenCalled();
			const selectCall = ctx.addSelect.mock.calls[ 0 ][ 0 ];
			expect( selectCall.value ).toBe( 'Arial' );

			window.Layers.FontConfig = originalFontConfig;
		} );

		test( 'should handle custom maxLength and maxFontSize options', () => {
			const ctx = createMockContext( { type: 'text', text: 'Hello' } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextProperties( ctx, { maxLength: 200, maxFontSize: 500 } );

			const textInputCalls = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].label === 'Text'
			);
			expect( textInputCalls[ 0 ][ 0 ].maxLength ).toBe( 200 );

			const fontSizeCalls = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].label === 'Font Size'
			);
			expect( fontSizeCalls[ 0 ][ 0 ].max ).toBe( 500 );
		} );
	} );

	describe( 'addTextShadowSection - branch coverage', () => {
		test( 'should not show shadow controls when textShadow is false', () => {
			const ctx = createMockContext( { type: 'text', textShadow: false } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			// Should have checkbox only, no color picker or blur/offset inputs
			expect( ctx.addCheckbox ).toHaveBeenCalledTimes( 1 );
			expect( ctx.addColorPicker ).not.toHaveBeenCalled();
		} );

		test( 'should set default values when enabling shadow without existing values', () => {
			const ctx = createMockContext( { type: 'text', textShadow: false } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			// Trigger the checkbox onChange with checked=true
			const checkboxCall = ctx.addCheckbox.mock.calls[ 0 ][ 0 ];
			checkboxCall.onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', expect.objectContaining( {
				textShadow: true,
				textShadowColor: 'rgba(0, 0, 0, 0.5)',
				textShadowBlur: 4,
				textShadowOffsetX: 2,
				textShadowOffsetY: 2
			} ) );
		} );

		test( 'should preserve existing shadow values when enabling', () => {
			const ctx = createMockContext( {
				type: 'text',
				textShadow: false,
				textShadowColor: '#ff0000',
				textShadowBlur: 8,
				textShadowOffsetX: 5,
				textShadowOffsetY: 3
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const checkboxCall = ctx.addCheckbox.mock.calls[ 0 ][ 0 ];
			checkboxCall.onChange( true );

			// Should only set textShadow: true, not override existing values
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', { textShadow: true } );
		} );

		test( 'should show shadow controls when textShadow is true', () => {
			const ctx = createMockContext( { type: 'text', textShadow: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			// Should have color picker and blur/offset inputs when shadow enabled
			expect( ctx.addColorPicker ).toHaveBeenCalled();
			// Blur and two offset inputs
			const numberInputs = ctx.addInput.mock.calls.filter(
				( call ) => call[ 0 ].type === 'number'
			);
			expect( numberInputs.length ).toBe( 3 ); // blur, offsetX, offsetY
		} );

		test( 'should clamp shadow offset values', () => {
			const ctx = createMockContext( { type: 'text', textShadow: true } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			// Find offset X and Y input onChange handlers
			const offsetXCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'textShadowOffsetX'
			);
			const offsetYCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'textShadowOffsetY'
			);

			// Test clamping to -100
			offsetXCall[ 0 ].onChange( '-200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				textShadowOffsetX: -100
			} );

			ctx.editor.updateLayer.mockClear();

			// Test clamping to 100
			offsetYCall[ 0 ].onChange( '200' );
			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				textShadowOffsetY: 100
			} );
		} );

		test( 'should use numeric value for offsetX when defined', () => {
			const ctx = createMockContext( {
				type: 'text',
				textShadow: true,
				textShadowOffsetX: -5,
				textShadowOffsetY: 7
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const offsetXCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'textShadowOffsetX'
			);
			const offsetYCall = ctx.addInput.mock.calls.find(
				( call ) => call[ 0 ].prop === 'textShadowOffsetY'
			);

			expect( offsetXCall[ 0 ].value ).toBe( -5 );
			expect( offsetYCall[ 0 ].value ).toBe( 7 );
		} );
	} );

	describe( 'addRichTextFormatting - branch coverage', () => {
		test( 'should handle empty richText array', () => {
			const ctx = createMockContext( { type: 'textbox', richText: [] } );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Underline should be unchecked when richText is empty
			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			expect( underlineCall[ 0 ].value ).toBe( false );
		} );

		test( 'should handle richText run without style property', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hello' } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			expect( underlineCall[ 0 ].value ).toBe( false );
		} );

		test( 'should detect space-separated decoration values', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: { textDecoration: 'underline line-through' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			const strikeCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Strikethrough'
			);
			expect( underlineCall[ 0 ].value ).toBe( true );
			expect( strikeCall[ 0 ].value ).toBe( true );
		} );

		test( 'should not create richText when text property is empty', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: '',
				richText: undefined
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Trigger underline onChange
			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( true );

			// Should not call updateLayer since there's no text to format
			expect( ctx.editor.updateLayer ).not.toHaveBeenCalled();
		} );

		test( 'should remove decoration and set to none when last keyword removed', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: { textDecoration: 'underline' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Toggle underline OFF
			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( false );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				richText: [ { text: 'Hi', style: { textDecoration: 'none' } } ]
			} );
		} );

		test( 'should preserve other decoration when removing one', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: { textDecoration: 'underline line-through' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Toggle underline OFF but keep strikethrough
			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( false );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				richText: [ { text: 'Hi', style: { textDecoration: 'line-through' } } ]
			} );
		} );

		test( 'should create richText from text property when richText missing', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				text: 'Some text',
				richText: undefined
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Trigger underline onChange
			const underlineCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Underline'
			);
			underlineCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				richText: [ { text: 'Some text', style: { textDecoration: 'underline' } } ]
			} );
		} );

		test( 'should show highlight color picker when highlight is active', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: { backgroundColor: 'rgba(255,255,0,0.5)' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Color picker should be present for highlight color
			expect( ctx.addColorPicker ).toHaveBeenCalled();
		} );

		test( 'should not show highlight color picker when no highlight', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: {} } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// No color picker for highlight
			expect( ctx.addColorPicker ).not.toHaveBeenCalled();
		} );

		test( 'should toggle highlight on with default color', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: {} } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			// Find highlight checkbox
			const highlightCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Highlight'
			);
			highlightCall[ 0 ].onChange( true );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				richText: [ { text: 'Hi', style: { backgroundColor: 'rgba(255, 255, 0, 0.5)' } } ]
			} );
		} );

		test( 'should remove highlight on toggle off', () => {
			const ctx = createMockContext( {
				type: 'textbox',
				richText: [ { text: 'Hi', style: { backgroundColor: 'yellow' } } ]
			} );
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addRichTextFormatting( ctx );

			const highlightCall = ctx.addCheckbox.mock.calls.find(
				( call ) => call[ 0 ].label === 'Highlight'
			);
			highlightCall[ 0 ].onChange( false );

			expect( ctx.editor.updateLayer ).toHaveBeenCalledWith( 'test-layer-1', {
				richText: [ { text: 'Hi', style: { backgroundColor: null } } ]
			} );
		} );
	} );

	describe( 'deferPanelRefresh - branch coverage', () => {
		test( 'should not throw when editor has no layerPanel', () => {
			jest.useFakeTimers();
			const ctx = createMockContext( { type: 'text', textShadow: false } );
			// Remove layerPanel from editor
			ctx.editor.layerPanel = null;
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			// Trigger checkbox onChange to invoke deferPanelRefresh
			const checkboxCall = ctx.addCheckbox.mock.calls[ 0 ][ 0 ];
			expect( () => {
				checkboxCall.onChange( true );
				jest.runAllTimers();
			} ).not.toThrow();

			jest.useRealTimers();
		} );

		test( 'should call updatePropertiesPanel when layerPanel is available', () => {
			jest.useFakeTimers();
			const ctx = createMockContext( { type: 'text', textShadow: false } );
			const mockUpdatePanel = jest.fn();
			ctx.editor.layerPanel = { updatePropertiesPanel: mockUpdatePanel };
			const Builders = window.Layers.UI.PropertyBuilders;

			Builders.addTextShadowSection( ctx );

			const checkboxCall = ctx.addCheckbox.mock.calls[ 0 ][ 0 ];
			checkboxCall.onChange( true );
			jest.runAllTimers();

			expect( mockUpdatePanel ).toHaveBeenCalledWith( 'test-layer-1' );

			jest.useRealTimers();
		} );
	} );
} );
