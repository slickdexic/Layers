'use strict';

require( '../../resources/ext.layers.shared/FreeformGeometry.js' );
require( '../../resources/ext.layers.editor/canvas/FreeformPolygonTool.js' );
const ShapeRenderer = require( '../../resources/ext.layers.shared/ShapeRenderer.js' );
const { FreeformPolygonTool: Tool, FreeformGeometry: geometry } = window.Layers;
const a = { x: 10, y: 10 }, b = { x: 110, y: 110 }, c = { x: 110, y: 10 }, d = { x: 10, y: 110 };
const polygon = () => ( { type: 'path', id: 'p', points: [ a, b, c, d ], freeform: true, fill: '#fc0', stroke: '#000' } );

describe( 'Freeform polygon', () => {
	let manager, editor;
	const down = ( { x, y }, type = 'pointerdown' ) => manager.freeformTool.pointer( {
		type, button: 0, pointerId: 1, clientX: x, clientY: y, pointerType: 'mouse'
	} );
	const key = name => manager.canvas.dispatchEvent( new KeyboardEvent( 'keydown', { key: name, cancelable: true, bubbles: true } ) );
	const start = layer => {
		if ( layer ) {
			editor.layers = [ layer ];
		}
		Tool.start( manager, layer );
		return manager.freeformTool;
	};

	beforeEach( () => {
		const container = document.createElement( 'div' );
		const canvas = document.createElement( 'canvas' );
		canvas.setPointerCapture = jest.fn();
		container.append( canvas );
		document.body.append( container );
		editor = {
			config: { pageOwned: {} }, layers: [], addLayer: jest.fn(), setCurrentTool: jest.fn(),
			getLayerById: id => editor.layers.find( l => l.id === id ), updateLayer: jest.fn()
		};
		manager = { editor, canvas, container, redraw: jest.fn(),
			getMousePoint: e => ( { x: e.clientX, y: e.clientY } ) };
	} );

	afterEach( () => {
		manager.freeformTool?.destroy();
		manager.container.remove();
	} );

	test( 'reserve space outside the canvas and keep the focused action across panel resizes', () => {
		const content = document.createElement( 'div' );
		const main = document.createElement( 'div' );
		const panel = document.createElement( 'div' );
		main.className = 'layers-main';
		panel.className = 'layers-panel';
		document.body.append( content );
		content.append( main );
		main.append( panel, manager.container );
		let height = 160, resize;
		Object.defineProperty( panel, 'clientHeight', { get: () => height } );
		const previous = window.ResizeObserver;
		const disconnect = jest.fn();
		window.ResizeObserver = jest.fn( callback => {
			resize = callback;
			return { observe: jest.fn(), disconnect };
		} );
		try {
			const tool = start();
			expect( panel.firstChild ).toBe( tool.bar );
			down( a );
			tool.undo.focus();
			height = 48;
			resize();
			expect( content.firstChild ).toBe( tool.bar );
			expect( document.activeElement ).toBe( tool.undo );
			height = 160;
			resize();
			expect( panel.firstChild ).toBe( tool.bar );
			expect( tool.points ).toEqual( [ a ] );
			tool.cancel();
			expect( disconnect ).toHaveBeenCalledTimes( 1 );
			expect( tool.bar.isConnected ).toBe( false );
		} finally {
			window.ResizeObserver = previous;
			content.remove();
		}
	} );

	test.each( [ 'first', 'Enter', 'dblclick', 'button' ] )( 'a bow tie closes once with %s', method => {
		const tool = start();
		down( a ); down( b ); down( c ); down( d );
		if ( method === 'button' ) { tool.done.click(); }
		if ( method === 'first' ) { down( a ); }
		if ( method === 'Enter' ) { key( method ); }
		if ( method === 'dblclick' ) { down( d ); down( d, method ); }
		expect( editor.addLayer ).toHaveBeenCalledTimes( 1 );
		expect( editor.addLayer.mock.calls[ 0 ][ 0 ] ).toMatchObject( { type: 'path', freeform: true, points: [ a, b, c, d ] } );
		expect( editor.addLayer.mock.calls[ 0 ][ 0 ] ).not.toHaveProperty( 'sides' );
		expect( manager.freeformTool ).toBeNull();
	} );

	test( 'one line cannot be closed and Cancel only removes the preview', () => {
		const tool = start();
		down( a ); down( b ); down( { x: 200, y: 200 } );
		expect( tool.done.disabled ).toBe( true );
		key( 'Enter' );
		tool.undo.click();
		expect( tool.points ).toEqual( [ a, b ] );
		key( 'Escape' );
		expect( editor.addLayer ).not.toHaveBeenCalled();
		expect( manager.container.childElementCount ).toBe( 1 );
	} );

	test( 'the 1000 point limit keeps the complete draft editable', () => {
		const tool = start();
		tool.points = Array.from( { length: 999 }, ( _, i ) => ( { x: i, y: i % 2 } ) );
		down( d ); down( b );
		expect( tool.points ).toHaveLength( 1000 );
		expect( tool.hint.textContent ).toContain( 'Point limit reached' );
		tool.undo.click();
		down( b );
		tool.done.click();
		expect( editor.addLayer.mock.calls[ 0 ][ 0 ].points.at( -1 ) ).toEqual( b );
	} );

	test.each( [ false, true ] )( 'cancelling a vertex drag preserves previous edits (%s) and skips empty history', edited => {
		const tool = start( polygon() );
		if ( edited ) {
			down( b ); down( { x: 135, y: 115 }, 'pointerup' );
		}
		const previous = tool.points.slice();
		const touch = ( type, x, y ) => tool.pointer( {
			type, button: 0, pointerId: 2, pointerType: 'touch', clientX: x, clientY: y
		} );
		touch( 'pointerdown', a.x, a.y );
		touch( 'pointermove', 25, 35 );
		expect( tool.points ).not.toEqual( previous );
		touch( 'pointercancel', 25, 35 );
		expect( tool.points ).toEqual( previous );
		tool.done.click();
		expect( editor.updateLayer ).toHaveBeenCalledTimes( edited ? 1 : 0 );
		if ( edited ) {
			expect( editor.updateLayer.mock.calls[ 0 ][ 1 ].points ).toEqual( previous );
		}
	} );

	test( 'dragging and inserting operate on a preview until Done', () => {
		const layer = polygon(), tool = start( layer );
		down( b ); down( { x: 140, y: 145 }, 'pointermove' ); down( { x: 140, y: 145 }, 'pointerup' );
		down( { x: 60, y: 60 } );
		expect( tool.add.disabled ).toBe( false );
		tool.add.click();
		expect( tool.points ).toHaveLength( 5 );
		tool.remove.click();
		expect( layer.points ).toEqual( [ a, b, c, d ] );
		expect( editor.updateLayer ).not.toHaveBeenCalled();
		tool.done.click();
		expect( editor.updateLayer ).toHaveBeenCalledWith( 'p', {
			points: [ a, { x: 140, y: 145 }, c, d ]
		}, { discrete: true } );
	} );

	test( 'Tab and arrows change one world corner while the other three remain fixed after rotation', () => {
		const layer = { ...polygon(), rotation: 37 };
		const tool = start( layer );
		const expected = tool.points.map( p => ( { ...p } ) );
		expected[ 1 ].y--;
		key( 'Tab' ); key( 'ArrowUp' );
		tool.done.click();
		const points = editor.updateLayer.mock.calls[ 0 ][ 1 ].points;
		points.forEach( ( p, i ) => {
			const actual = geometry.rotate( p, geometry.center( points ), layer.rotation );
			expect( actual.x ).toBeCloseTo( expected[ i ].x, 8 );
			expect( actual.y ).toBeCloseTo( expected[ i ].y, 8 );
		} );
	} );

	test( 'deletion leaves three vertices and escape restores the unmodified layer', () => {
		const layer = polygon(), tool = start( layer );
		key( 'Delete' ); key( 'Delete' );
		expect( tool.points ).toHaveLength( 3 );
		expect( tool.remove.disabled ).toBe( true );
		key( 'Escape' );
		expect( editor.updateLayer ).not.toHaveBeenCalled();
		expect( layer.points ).toEqual( [ a, b, c, d ] );
	} );

	test( 'an externally locked layer cannot accept stale points', () => {
		const layer = polygon(), tool = start( layer );
		key( 'ArrowRight' );
		layer.locked = true;
		tool.done.click();
		expect( editor.updateLayer ).not.toHaveBeenCalled();
	} );

	test( 'a legacy editor cannot create a freeform shape', () => {
		delete editor.config.pageOwned;
		expect( start() ).toBeUndefined();
	} );

	test( 'a quarter-edge limit keeps the middle of short edges straight', () => {
		const ctx = { beginPath: jest.fn(), moveTo: jest.fn(), closePath: jest.fn(), arcTo: jest.fn() };
		geometry.trace( ctx, { points: [ a, c, b, d ], cornerRadius: 200 } );
		for ( const args of ctx.arcTo.mock.calls ) {
			expect( args[ 4 ] ).toBeCloseTo( 25 );
		}
	} );

	test( 'resizing a rotated freeform layer anchors the opposite corner', () => {
		const Resize = require( '../../resources/ext.layers.editor/canvas/ResizeCalculator.js' );
		const original = { ...polygon(), rotation: 43 };
		const resized = Resize.calculatePathResize( original, 'se', 50, -10 );
		const anchor = points => geometry.rotate( points[ 0 ], geometry.center( points ), original.rotation );
		expect( anchor( resized.points ).x ).toBeCloseTo( anchor( original.points ).x, 8 );
		expect( anchor( resized.points ).y ).toBeCloseTo( anchor( original.points ).y, 8 );
	} );

	test( 'Save retains incomplete points, then commits a valid draft without losing a nearby corner', () => {
		const tool = start();
		down( a ); down( b );
		expect( tool.prepareSave() ).toBe( false );
		expect( manager.freeformTool.points ).toEqual( [ a, b ] );
		down( d ); down( { x: 11, y: 111 } );
		expect( tool.prepareSave() ).toBe( true );
		expect( editor.addLayer.mock.calls[ 0 ][ 0 ].points ).toHaveLength( 4 );
	} );

	test( 'a cloned layer or partial redraw keeps point edits until Save', () => {
		const tool = start( polygon() );
		key( 'ArrowRight' );
		tool.previewLayers( [] );
		editor.layers = [ JSON.parse( JSON.stringify( polygon() ) ) ];
		expect( tool.previewLayers( editor.layers )[ 0 ].points[ 0 ].x ).toBe( 11 );
		expect( tool.prepareSave() ).toBe( true );
		expect( editor.updateLayer ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'a conflicting layer retains pending points and refuses Save', () => {
		const tool = start( polygon() );
		key( 'ArrowRight' );
		editor.layers = [ { ...polygon(), points: [ b, a, c, d ] } ];
		expect( tool.prepareSave() ).toBe( false );
		expect( manager.freeformTool.points[ 0 ].x ).toBe( 11 );
		expect( editor.updateLayer ).not.toHaveBeenCalled();
	} );

	test( 'snapping uses the chosen grid, or smart guides when the grid is off', () => {
		const tool = start();
		manager.snapToGrid = true;
		manager.gridSize = 25;
		down( { x: 22, y: 34 } );
		manager.snapToGrid = false;
		manager.smartGuidesController = {
			enabled: true, calculateSnappedPosition: () => ( { x: 70, y: 71 } ), clearGuides: jest.fn()
		};
		down( b );
		expect( tool.points ).toEqual( [ { x: 25, y: 25 }, { x: 70, y: 71 } ] );
	} );

	test( 'rendering and export use closed even-odd paths with bounded rounds and unchanged pen strokes', () => {
		const ctx = document.createElement( 'canvas' ).getContext( '2d' );
		ctx.arcTo = jest.fn();
		const renderer = new ShapeRenderer( ctx );
		renderer.drawPath( { ...polygon(), cornerRadius: 100 } );
		expect( ctx.fill ).toHaveBeenCalledWith( 'evenodd' );
		expect( ctx.closePath ).toHaveBeenCalled();
		expect( ctx.arcTo ).toHaveBeenCalled();
		expect( ctx.arcTo.mock.calls[ 0 ][ 4 ] ).toBeLessThan( 50 );
		const closes = ctx.closePath.mock.calls.length;
		renderer.drawPath( { type: 'path', points: [ a, b, c ] } );
		expect( ctx.fill ).toHaveBeenCalledTimes( 1 );
		expect( ctx.closePath ).toHaveBeenCalledTimes( closes );
		expect( ctx.stroke ).toHaveBeenCalledTimes( 2 );
	} );
} );
