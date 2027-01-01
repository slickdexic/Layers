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

	function paint( entries, links, order ) {
		reader.begin( canvas, entries.map( pair => pair[ 0 ] ), order );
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

	it( 'positions slide search targets at transformed ink without moving the reading cursor', () => {
		host.className = 'layers-bound-slide';
		ctx.getTransform = () => ( { a: 1, b: 0, c: 0, d: 1, e: 0, f: 22 } );
		paint( [ [ first, 'Step' ] ] );
		const group = host.querySelector( '.layers-reader-text--slide' );
		expect( group.firstChild.style.top ).toBe( '25%' );
		paint( [ [ first, 'Step' ] ] );
		expect( host.querySelector( '.layers-reader-text' ) ).toBe( group );
		expect( values() ).toEqual( [ 'Step' ] );
	} );

	describe( 'Native Find on wrapped slide instructions', () => {
		const valuesAt = ( ys, multi = false ) => {
			host.className = 'layers-bound-slide';
			reader.begin( canvas, multi ? [ first, second ] : [ first ], null, { setContext() {} } );
			reader.select( canvas, first );
			for ( const [ i, y ] of ys.entries() ) {
				reader.run( ctx, 'Word' + i, 25, y );
			}
			reader.finish( canvas );
			return host.querySelector( '.layers-reader-text > span' );
		};

		it.each( [ false, true ] )( 'keeps a searchable space at each wrap, overlap checks %s', multi => {
			const line = valuesAt( [ 27, 57, 102 ], multi );
			expect( values() ).toEqual( [ 'Word0 Word1 Word2' ] );
			expect( line.className ).toBe( 'layers-reader-wrapped' );
			expect( line.style.top ).toBe( '15%' );
			expect( line.childNodes[ 1 ].textContent ).toBe( ' ' );
			expect( line.children[ 1 ].style.getPropertyValue( '--layers-line-gap' ) ).toBe( '20cqh' );
			expect( line.children[ 2 ].style.getPropertyValue( '--layers-line-gap' ) ).toBe( '30cqh' );
			expect( valuesAt( [ 27, 57, 102 ], multi ) ).toBe( line );
		} );

		it( 'keeps the first anchor when a rotation reverses the vertical order', () => {
			const line = valuesAt( [ 102, 57, 27 ] );
			expect( line.childElementCount ).toBe( 0 );
			expect( line.style.top ).toBe( '65%' );
			expect( values() ).toEqual( [ 'Word0 Word1 Word2' ] );
		} );

		it( 'omits a covered middle line and preserves the distance to the next visible line', () => {
			const ink = window.Layers.Viewer.readerInk;
			const filter = jest.spyOn( ink, 'filter' ).mockImplementation( ( _, frame ) => {
				frame.rows[ 0 ].runs[ 1 ].covered = true;
			} );
			try {
				const line = valuesAt( [ 27, 57, 102 ], true );
				expect( values() ).toEqual( [ 'Word0 Word2' ] );
				expect( line.children[ 1 ].style.getPropertyValue( '--layers-line-gap' ) ).toBe( '50cqh' );
			} finally {
				filter.mockRestore();
			}
		} );

		it( 'leaves adjacent styled text on one line intact', () => {
			const line = valuesAt( [ 27, 27 ] );
			expect( line.childElementCount ).toBe( 0 );
			expect( values() ).toEqual( [ 'Word0Word1' ] );
		} );
	} );

	it( 'leaves non-slide search targets in their normal position', () => {
		paint( [ [ first, 'Step' ] ] );
		expect( host.querySelector( '.layers-reader-text--slide' ) ).toBeNull();
		expect( host.querySelector( '.layers-reader-text > span' ).style.top ).toBe( '' );
	} );

	it( 'preserves a complete explicit text order alongside an independent native link', () => {
		const start = { ...first, id: 'start', y: 100 };
		const linked = { ...first, id: 'linked', y: 60 };
		const end = { ...second, id: 'end', y: 20 };
		const hidden = { ...first, id: 'hidden', visible: false };
		const offscreen = { ...first, id: 'offscreen', x: 400 };
		const anchor = document.createElement( 'a' );
		anchor.href = '/wiki/Help';
		anchor.setAttribute( 'aria-label', 'Second step — Help' );
		host.appendChild( anchor );
		const entries = [ [ end, 'Third step' ], [ linked, 'Second step' ], [ start, 'First step' ],
			[ hidden, 'Hidden' ], [ offscreen, 'Offscreen' ] ];
		const links = [ { layer: linked, anchor } ];
		const order = [ 'start', 'hidden', 'linked', 'offscreen', 'end' ];
		paint( entries, links, order );
		expect( values() ).toEqual( [ 'First step', 'Second step', 'Third step' ] );
		const group = host.querySelector( '.layers-reader-text' );
		expect( group.querySelector( 'a, button, [tabindex]' ) ).toBeNull();
		expect( host.querySelectorAll( 'a' ) ).toHaveLength( 1 );
		expect( anchor.getAttribute( 'href' ) ).toBe( '/wiki/Help' );
		expect( anchor.getAttribute( 'aria-label' ) ).toBe( 'Second step — Help' );
		expect( anchor.hidden ).toBe( false );
		paint( entries, links, order );
		expect( host.querySelector( '.layers-reader-text' ) ).toBe( group );
		expect( host.querySelector( 'a' ) ).toBe( anchor );
	} );

	it( 'keeps complete text for whole-layer links and linked phrases in context', () => {
		const layer = { ...first, type: 'textbox' };
		const anchor = document.createElement( 'a' );
		anchor.setAttribute( 'aria-label', '12 bar — Help' );
		paint( [ [ first, '12 bar' ], [ second, 'Next step' ] ], [ { layer: first, anchor } ] );
		expect( values() ).toEqual( [ '12 bar', 'Next step' ] );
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

	describe( 'Covered destinations and article print', () => {
		const front = { id: 'front', type: 'rectangle' };
		const painter = { setContext() {} };
		const ink = window.Layers.Viewer.readerInk;
		beforeEach( () => {
			// Emulate a solid band on the first line only. Pixel proofs are
			// tested separately with real masks and with transparent gaps.
			jest.spyOn( ink, 'filter' ).mockImplementation( ( _, frame ) => {
				for ( const row of frame.rows ) {
					for ( const run of row.runs ) { run.covered = run.y === 30; }
				}
				return true;
			} );
		} );
		afterEach( () => jest.restoreAllMocks() );

		it( 'positions a deferred slide at the first uncovered instruction using the scratch height', () => {
			const output = document.createElement( 'canvas' );
			output.height = 600;
			host.className = 'layers-bound-slide';
			host.appendChild( output );
			reader.begin( canvas, [ first, front ], null, painter, true );
			reader.select( canvas, first );
			reader.run( ctx, 'Retired', 20, 30 );
			reader.run( ctx, 'Active', 20, 72 );
			reader.finish( canvas, null, output );
			expect( values() ).toEqual( [ 'Active' ] );
			expect( host.querySelector( '.layers-reader-text > span' ).style.top ).toBe( '45%' );
		} );

		function check( layer, phrase, repeat = false ) {
			const anchor = document.createElement( 'a' );
			reader.begin( canvas, [ layer, front ], null, painter );
			reader.select( canvas, layer );
			reader.run( ctx, 'Retired', 20, 30, phrase );
			if ( repeat ) { reader.run( ctx, 'Active', 20, 70, phrase ); }
			reader.finish( canvas, [ { layer, anchor, phrase } ] );
			return anchor.hidden;
		}

		it( 'hides covered whole text and covered phrases only when no occurrence remains', () => {
			const box = { ...first, type: 'textbox' };
			expect( check( first ) ).toBe( true );
			expect( values() ).toEqual( [] );
			expect( check( first, null, true ) ).toBe( false );
			expect( check( box, 'Help' ) ).toBe( true );
			expect( check( box, 'Help', true ) ).toBe( false );
			expect( values() ).toEqual( [ 'Active' ] );
		} );

		it( 'preserves intentional hotspots and links to whole boxes and callouts', () => {
			expect( check( { ...first, hoverOnly: true } ) ).toBe( false );
			expect( check( { ...first, revealOnHover: true } ) ).toBe( false );
			expect( check( { ...first, type: 'textbox' } ) ).toBe( false );
			expect( check( second ) ).toBe( false );
		} );

		it( 'limits a print decision to an exact run on the measured layer and frame', () => {
			const layers = [ first, front ];
			reader.begin( canvas, layers, null, painter, true, { collect: [] } );
			reader.select( canvas, first );
			reader.run( ctx, 'Label', 20, 30 );
			reader.run( ctx, 'Label', 20, 70 );
			const omit = reader.printPlan( canvas );
			expect( omit ).toHaveLength( 1 );
			reader.begin( canvas, layers, null, painter, false, { omit } );
			reader.select( canvas, first );
			expect( reader.skipPrint( ctx, 'Label', 20, 30 ) ).toBe( true );
			expect( reader.skipPrint( ctx, 'Label', 20, 70 ) ).toBe( false );
			expect( reader.skipPrint( ctx, 'Other', 20, 30 ) ).toBe( false );
			ctx.font = '20px Arial';
			expect( reader.skipPrint( ctx, 'Label', 20, 30 ) ).toBe( false );
			delete ctx.font;
			reader.select( canvas, second );
			expect( reader.skipPrint( ctx, 'Label', 20, 30 ) ).toBe( false );
			reader.clear( canvas );
			expect( reader.skipPrint( ctx, 'Label', 20, 30 ) ).toBe( false );
		} );

		it( 'only omits invisible strokes and fills in the actual print pass', () => {
			reader.begin( canvas, [ first ], null, painter, false, { omit: [] } );
			ctx.globalAlpha = 0;
			expect( reader.skipPrint( ctx, 'A', 20, 30 ) ).toBe( true );
			expect( reader.skipPrint( ctx, 'A', 20, 30, true ) ).toBe( true );
			ctx.globalAlpha = 0.01;
			expect( reader.skipPrint( ctx, 'A', 20, 30 ) ).toBe( false );
			ctx.strokeStyle = 'rgba(0, 0, 0, 0)';
			expect( reader.skipPrint( ctx, 'A', 20, 30, true ) ).toBe( true );
			reader.clear( canvas );
			expect( reader.skipPrint( ctx, 'A', 20, 30, true ) ).toBe( false );
		} );

		it( 'retains text without a reliable mask', () => {
			reader.begin( canvas, [ first, front ], null, painter, true, { collect: [] } );
			reader.select( canvas, first );
			reader.run( ctx, 'Label', 20, 30 );
			ink.filter.mockReturnValueOnce( false );
			expect( reader.printPlan( canvas ) ).toEqual( [] );
		} );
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
