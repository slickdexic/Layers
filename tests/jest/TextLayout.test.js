'use strict';

require( '../../resources/ext.layers.shared/TextLayout.js' );
const layout = window.Layers.TextLayout;

describe( 'Canvas line layout', () => {
	const ctx = { font: '12px serif', direction: 'rtl', measureText: text => ( { width: text.length } ) };

	afterEach( () => jest.restoreAllMocks() );

	it( 'keeps linked Latin phrases and punctuation in English order on an Arabic canvas', () => {
		const parts = [ { text: 'Check  ' }, { text: 'red valve', link: 'Valve' }, { text: '.' } ];
		const line = layout.line( ctx, parts );
		expect( line.map( p => p.text ).join( '' ) ).toBe( 'Check  red valve.' );
		expect( line.every( p => p.direction === 'ltr' ) ).toBe( true );
		expect( line[ 1 ].link ).toBe( 'Valve' );
		expect( parts[ 1 ].direction ).toBeUndefined();
		expect( layout.line( ctx, [ { text: '...' } ] )[ 0 ].direction ).toBeUndefined();
	} );

	it( 'keeps numbers with units for painting without changing the reader string', () => {
		expect( layout.shape( 'ضغط 12.5 bar' ) ).toBe( 'ضغط \u200e12.5 bar' );
		expect( layout.shape( 'ضغط 25 °C' ) ).toBe( 'ضغط \u200e25 °C' );
		expect( layout.shape( 'Station 12 bar' ) ).toBe( 'Station 12 bar' );
	} );

	it.each( [ '١٢', '٢١٫٥', '۱۲', '۲۱٫۵', '٢١.٥', '۲۱,۵' ] )(
		'anchors the unit after %s without changing the reader text', number => {
			const text = 'ضغط ' + number + ' bar';
			expect( layout.quantities( text ) ).toEqual( [ { index: 4, number } ] );
			expect( layout.shape( text ) ).toBe( 'ضغط ' + number + '\u200e bar' );
			expect( layout.words( ctx, text ).map( part => part.text ).join( '' ) ).toBe( text );
		}
	);

	it( 'does not join an Arabic unit, identifier, field or hard break to a quantity', () => {
		const text = 'ضغط ١٢ بار FT٢١ bar ۳۴\nbar ۵۶\uFFFC bar';
		expect( layout.quantities( text ) ).toEqual( [] );
		expect( layout.shape( text ) ).toBe( text );
	} );

	it( 'uses measured order for offsets only, and invalidates on a changed word', () => {
		const before = document.body.childElementCount;
		const range = document.createRange();
		// Supply visual positions in jsdom, which has no layout engine.
		const left = [ 10, 9, 2, 4, 5, 0 ];
		range.getBoundingClientRect = () => ( { left: left[ range.startOffset ] ?? 0 } );
		const measure = jest.spyOn( document, 'createRange' ).mockReturnValue( range );
		const parts = [ { text: 'ضغط ' }, { text: '12 bar', link: 'Spec', font: 'bold 12px serif' }, { text: '.' } ];
		const run = () => layout.line( ctx, parts, parts, 0 );
		const line = run();
		expect( line.map( p => p.text ).join( '' ) ).toBe( 'ضغط 12 bar.' );
		expect( line.map( p => p.text ) ).toEqual( [ 'ضغط', ' ', '12', ' ', 'bar', '.' ] );
		expect( line[ 2 ].offset ).toBeLessThan( line[ 0 ].offset );
		expect( line[ 2 ].link ).toBe( 'Spec' );
		expect( line[ 2 ].direction ).toBe( 'ltr' );
		expect( run() ).toEqual( line );
		expect( measure ).toHaveBeenCalledTimes( 1 );
		parts[ 1 ].text = '20 bar';
		expect( run()[ 2 ].text ).toBe( '20' );
		expect( measure ).toHaveBeenCalledTimes( 2 );
		expect( document.body.childElementCount ).toBe( before );
		expect( ctx.font ).toBe( '12px serif' );
	} );
} );
