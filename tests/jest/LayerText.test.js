'use strict';

require( '../../resources/ext.layers.shared/TextLayout.js' );
require( '../../resources/ext.layers/viewer/ReaderInk.js' );
require( '../../resources/ext.layers/viewer/LayerText.js' );
const reader = window.Layers.Viewer.layerText;
const render = require( '../../resources/ext.layers/viewer/PageOwnedRevisionRenderer.js' );

describe( 'Reader text for one painted surface', () => {
	let canvas, ctx, host;
	const first = { type: 'text', id: 'first', text: 'Unresolved {{reading}}', x: 80, y: 20 };
	const second = { type: 'callout', id: 'second', x: 40, y: 60 };
	const values = () => Array.from( host.querySelectorAll( '.layers-reader-text > span' ), el => el.textContent );

	beforeEach( () => {
		mw.msg = key => key === 'layers-reader-text' ? 'Layer text' : key;
		host = document.createElement( 'div' );
		canvas = document.createElement( 'canvas' );
		canvas.dir = 'ltr';
		host.appendChild( canvas );
		ctx = {
			canvas, clearRect: jest.fn(), globalAlpha: 1, fillStyle: '#333333',
			measureText: () => ( { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 20,
				actualBoundingBoxAscent: 12, actualBoundingBoxDescent: 3 } ),
			getTransform: () => ( { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } )
		};
		canvas.getContext = () => ctx;
	} );

	function paint( entries, links ) {
		reader.begin( canvas, entries.map( pair => pair[ 0 ] ) );
		for ( const [ layer, text ] of entries ) {
			reader.select( canvas, layer );
			reader.run( ctx, text, layer.x, layer.y );
		}
		reader.finish( canvas, links );
	}

	it.each( [ 'ltr', 'rtl' ] )( 'orders rows, columns and stable ties in %s', direction => {
		canvas.dir = direction;
		const entries = [ [ second, 'Bottom' ], [ first, '<b>12 bar</b>' ],
			[ { ...first, x: 45 }, 'Left' ], [ { ...first, x: 45 }, 'Left' ] ];
		paint( entries );
		expect( values() ).toEqual( direction === 'ltr' ?
			[ 'Left', 'Left', '<b>12 bar</b>', 'Bottom' ] : [ '<b>12 bar</b>', 'Left', 'Left', 'Bottom' ] );
		expect( host.querySelector( 'b' ) ).toBeNull();
		const group = host.querySelector( '[role="group"]' );
		expect( group.getAttribute( 'aria-label' ) ).toBe( 'Layer text' );
		expect( group.dir ).toBe( direction );
		paint( entries );
		expect( host.querySelector( '[role="group"]' ) ).toBe( group );
		paint( [] );
		expect( values() ).toEqual( [] );
	} );

	it( 'excludes hidden folders, dangling parents, cycles, invisible ink, blanks and clipping', () => {
		const group = { id: 'g', type: 'group', visible: false };
		paint( [ [ group ], [ { ...first, parentGroup: 'g' }, 'Hidden' ],
			[ { ...first, parentGroup: 'missing' }, 'Missing' ], [ { ...second, parentGroup: 'second' }, 'Cycle' ],
			[ { ...first, opacity: 0 }, 'Invisible' ], [ { ...first, visible: false }, 'Hidden' ],
			[ first, '  ' ], [ { ...first, y: -30 }, 'Above' ], [ { ...first, x: 400 }, 'Beyond' ] ] );
		expect( host.children ).toHaveLength( 1 );
		reader.begin( canvas, [ first ] );
		reader.select( canvas, first );
		reader.clip( canvas, 20, 20, 100, 20 );
		reader.run( ctx, 'Clipped', 30, 10 );
		ctx.globalAlpha = 0;
		reader.run( ctx, 'Zero', 30, 32 );
		ctx.globalAlpha = 1;
		ctx.fillStyle = 'rgba(0, 0, 0, 0)';
		reader.run( ctx, 'Transparent', 30, 32 );
		reader.finish( canvas );
		expect( values() ).toEqual( [] );
	} );

	it( 'keeps a linked phrase in context without duplicating whole-layer labels', () => {
		const layer = { ...first, type: 'textbox' };
		const anchor = document.createElement( 'a' );
		anchor.setAttribute( 'aria-label', '12 bar — Help' );
		paint( [ [ first, '12 bar' ], [ second, '12 bar' ] ], [ { layer: first, anchor } ] );
		expect( values() ).toEqual( [ '12 bar' ] );
		for ( const hidden of [ true, false ] ) {
			anchor.hidden = hidden;
			reader.begin( canvas, [ layer ] );
			reader.select( canvas, layer );
			reader.run( ctx, 'Pressure', 10, 20 );
			reader.run( ctx, '12 bar', 10, 40, 'Help' );
			reader.finish( canvas, [ { anchor, layer, phrase: 'Help' } ] );
			expect( values() ).toEqual( [ 'Pressure 12 bar' ] );
		}
	} );

	it( 'honours listed visible rows before unlisted rows and ignores retired ids', () => {
		const hidden = { ...first, visible: false, id: 'hidden' };
		const layers = [ first, hidden, second ];
		reader.begin( canvas, layers, [ 'missing', hidden.id, second.id ] );
		for ( const layer of layers ) {
			reader.select( canvas, layer );
			reader.run( ctx, layer.id, layer.x, layer.y );
		}
		reader.finish( canvas );
		expect( values() ).toEqual( [ 'second', 'first' ] );
	} );

	it( 'drops off-edge words, retains a partially visible word and rejects a rotated corner', () => {
		ctx.measureText = text => ( { width: text.length * 10, actualBoundingBoxLeft: 0,
			actualBoundingBoxRight: text.length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 } );
		ctx.save = jest.fn();
		ctx.restore = jest.fn();
		paint( [ [ { ...first, x: 230 }, 'OK test hidden' ], [ { ...second, x: -45 }, 'left shown' ] ] );
		expect( values() ).toEqual( [ 'OK test', 'shown' ] );
		reader.begin( canvas, [ first ] );
		reader.select( canvas, first );
		reader.clip( canvas, 80, 0, 54, 80 );
		reader.run( ctx, 'partly hidden', 80, 20 );
		reader.finish( canvas );
		expect( values() ).toEqual( [ 'partly' ] );
		ctx.getTransform = () => ( { a: 1, b: -1, c: 1, d: 1, e: -20, f: 2 } );
		paint( [ [ { ...first, x: 0, y: 0 }, 'test' ] ] );
		expect( values() ).toEqual( [] );
	} );

	it( 'clears on a failed redraw and ignores late render callbacks after disposal', () => {
		let refresh, failed = false;
		class Painter {
			constructor( context, options ) { refresh = options.onImageLoad; }
			drawLayer() {
				reader.run( ctx, 'Current page', 10, 30 );
				if ( failed ) { throw new Error( 'unavailable' ); }
			}
			destroy() {}
		}
		const failure = jest.fn();
		const dispose = render( canvas, { layers: [ first ], kind: 'slide',
			canvas: { width: 300, height: 150, backgroundVisible: false } }, failure, Painter );
		expect( values() ).toEqual( [ 'Current page' ] );
		failed = true;
		refresh();
		expect( failure ).toHaveBeenCalledTimes( 1 );
		failed = false;
		dispose();
		refresh();
		expect( values() ).toEqual( [] );
	} );
} );
