'use strict';

const TextRenderer = require( '../../resources/ext.layers.shared/TextRenderer.js' );
const TextUtils = require( '../../resources/ext.layers.editor/TextUtils.js' );
const Geometry = require( '../../resources/ext.layers.editor/canvas/GroupTransformGeometry.js' );
const HitTestController = require( '../../resources/ext.layers.editor/canvas/HitTestController.js' );
const CanvasEvents = require( '../../resources/ext.layers.editor/CanvasEvents.js' );

describe( 'Standalone page field text on canvas', () => {
	const marker = '\uFFFC';
	const value = '137 kilopascals';
	const style = { fontWeight: 'bold', fontStyle: 'italic', fontSize: 24, fontFamily: 'Arial', color: '#123456' };
	const field = { text: marker, fieldRef: 'v1:' + 'a'.repeat( 64 ), style };
	const layer = { type: 'text', text: marker, x: 12, y: 42, richText: [ field ] };
	const preview = { ...layer, text: value, richText: [ { ...field, text: value } ] };
	const ctx = {
		save: jest.fn(), restore: jest.fn(), fillText: jest.fn(),
		measureText: jest.fn( ( text ) => ( { width: text.length * 10, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 4 } ) )
	};
	const original = window.Layers.Editor?.PageFields;
	beforeEach( () => {
		window.Layers.Editor = window.Layers.Editor || {};
		window.Layers.Editor.PageFields = { preview: jest.fn( () => preview ) };
	} );
	afterEach( () => {
		window.Layers.Editor.PageFields = original;
	} );

	it( 'measures, paints and hit-tests the displayed value, keeping the reference intact', () => {
		const metrics = TextUtils.measureTextLayer( layer, ctx );
		expect( metrics.lines ).toEqual( [ value ] );
		expect( metrics.width ).toBe( 150 );
		expect( ctx.font ).toBe( 'italic bold 24px Arial' );
		const measuredFont = ctx.font;
		ctx.font = '';
		new TextRenderer( ctx ).draw( preview );
		expect( ctx.font ).toBe( measuredFont );
		expect( ctx.fillStyle ).toBe( style.color );
		expect( ctx.fillText ).toHaveBeenCalledWith( value, 12, 42 );
		const cm = {
			ctx,
			getLayerBounds: () => ( { x: metrics.originX, y: metrics.originY, width: metrics.width, height: metrics.height } )
		};
		cm.hitTestController = new HitTestController( cm );
		const events = Object.assign( Object.create( CanvasEvents.prototype ), { cm } );
		expect( events.findTextLayerAtPoint( { x: 160, y: 28 }, [ layer ] ) ).toBe( layer );
		expect( events.findTextLayerAtPoint( { x: 163, y: 28 }, [ layer ] ) ).toBeNull();
		expect( Geometry.geometry( layer, cm ).pivot ).toEqual( { x: 87, y: 36 } );
		expect( layer.text ).toBe( marker );
		expect( field.text ).toBe( marker );
	} );

	it( 'opens ordinary text at the visible letters before inserting the first field', () => {
		const caption = { type: 'text', x: 416, y: 312, text: 'Pressure', fontSize: 16 };
		const cm = {
			ctx, editor: { config: { pageOwned: {} } },
			getLayerBounds: () => ( { x: 416, y: 300, width: 65, height: 14 } )
		};
		cm.hitTestController = new HitTestController( cm );
		const events = Object.assign( Object.create( CanvasEvents.prototype ), { cm } );
		const letters = { x: 441, y: 305 };
		expect( events.findTextLayerAtPoint( letters, [ caption ] ) ).toBe( caption );
		expect( events.findTextLayerAtPoint( { x: 441, y: 325 }, [ caption ] ) ).toBe( caption );
		expect( events.findTextLayerAtPoint( letters, [ { ...caption, locked: true } ] ) ).toBeNull();
		expect( events.findTextLayerAtPoint( { x: 700, y: 305 }, [ caption ] ) ).toBeNull();
	} );

	it( 'keeps unstyled field references intact when resizing a group', () => {
		const plain = { text: marker, fieldRef: field.fieldRef };
		const source = { ...layer, richText: [ plain ] };
		const manager = { ctx, getLayerBounds: () => ( { x: 12, y: 22, width: 150, height: 24 } ) };
		const scaled = Geometry.transform( source, { anchor: { x: 0, y: 0 }, scale: 2 }, manager );
		expect( scaled.richText ).toStrictEqual( [ plain ] );
		expect( scaled.text ).toBe( marker );
		expect( scaled.richText[ 0 ] ).not.toBe( plain );
	} );

	it( 'paints styled reader copies without a reference and preserves existing unbound text', () => {
		const reader = { ...layer, text: value, richText: [ { text: value, style } ], pageFieldText: true };
		new TextRenderer( ctx ).draw( reader, { scale: { avg: 2 } } );
		expect( ctx.font ).toBe( 'italic bold 48px Arial' );
		expect( ctx.fillStyle ).toBe( style.color );
		delete reader.pageFieldText;
		new TextRenderer( ctx ).draw( reader );
		expect( ctx.font ).toBe( '16px Arial' );
		expect( ctx.fillStyle ).toBe( '#000000' );
		expect( TextUtils.measureTextLayer( reader, ctx ).lines ).toEqual( [ value ] );
		expect( window.Layers.Editor.PageFields.preview ).not.toHaveBeenCalled();
	} );

	it( 'finds the displayed end of a rotated pressure and ignores the empty horizontal area', () => {
		const rotated = { ...layer, rotation: 90 };
		window.Layers.Editor.PageFields.preview.mockReturnValue( { ...preview, rotation: 90 } );
		const metrics = TextUtils.measureTextLayer( rotated, ctx );
		const bounds = { x: metrics.originX, y: metrics.originY, width: metrics.width, height: metrics.height, rotation: 90 };
		const cm = { ctx, getLayerBounds: () => bounds };
		cm.hitTestController = new HitTestController( cm );
		const events = Object.assign( Object.create( CanvasEvents.prototype ), { cm } );
		const x = bounds.x + bounds.width / 2;
		const y = bounds.y + bounds.height / 2;
		expect( metrics.width ).toBe( 150 );
		expect( events.findTextLayerAtPoint( { x, y: y + 65 }, [ rotated ] ) ).toBe( rotated );
		expect( events.findTextLayerAtPoint( { x: x + 65, y }, [ rotated ] ) ).toBeNull();
		expect( events.findTextLayerAtPoint( { x, y: y + 65 }, [ { ...rotated, locked: true } ] ) ).toBeNull();
	} );
} );
