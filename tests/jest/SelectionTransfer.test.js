/** @jest-environment jsdom */
const transfer = require( '../../resources/ext.layers.editor/SelectionTransfer.js' );

describe( 'Selection transfer', () => {
	let layers, allocate;
	beforeEach( () => {
		let n = 0;
		allocate = () => 'new' + ++n;
		layers = [
			{ id: 'outer', type: 'group', children: [ 'inner', 'line' ], expanded: false },
			{ id: 'inner', type: 'group', parentGroup: 'outer', children: [ 'text' ] },
			{ id: 'text', type: 'textbox', parentGroup: 'inner', x: 12, y: 3, visible: false,
				richText: [ { text: 'Test', style: { link: 'Page' } } ] },
			{ id: 'line', type: 'path', parentGroup: 'outer', points: [ { x: 5, y: 7 } ] },
			{ id: 'other', type: 'rectangle', x: 4, y: 5 }
		];
	} );

	test( 'collapse and overlapping selections keep one independent copy in source order', () => {
		const selected = transfer.select( layers, [ 'line', 'outer', 'inner' ], 'copy' );
		const { next, roots, copies } = transfer.insert( layers, selected, allocate, 'paste' );
		expect( next ).toHaveLength( 9 );
		expect( roots ).toEqual( [ 'new1' ] );
		expect( copies[ 0 ].children ).toEqual( [ 'new2', 'new4' ] );
		expect( copies[ 1 ].children ).toEqual( [ 'new3' ] );
		expect( copies[ 2 ] ).toMatchObject( { parentGroup: 'new2', x: 32, y: 23, visible: false } );
		expect( copies[ 3 ].points ).toEqual( [ { x: 25, y: 27 } ] );
		copies[ 2 ].richText[ 0 ].style.link = 'Changed';
		expect( layers[ 2 ].richText[ 0 ].style.link ).toBe( 'Page' );
		expect( selected[ 2 ].richText[ 0 ].style.link ).toBe( 'Page' );
	} );

	test( 'cut detaches only the chosen branch, duplicate retains its parent, import keeps coordinates', () => {
		const ids = [ 'inner' ];
		const branch = transfer.select( layers, ids, 'cut' );
		const left = transfer.remove( layers, branch );
		expect( left.map( l => l.id ) ).toEqual( [ 'outer', 'line', 'other' ] );
		expect( left[ 0 ].children ).toEqual( [ 'line' ] );
		expect( branch[ 0 ].parentGroup ).toBeUndefined();
		const added = transfer.insert( left, branch, allocate, 'import' );
		expect( added.copies[ 1 ].x ).toBe( 12 );
		const dup = transfer.insert( layers, transfer.select( layers, ids, 'duplicate' ), allocate, 'duplicate' );
		expect( dup.copies[ 0 ].parentGroup ).toBe( 'outer' );
		expect( dup.next.find( l => l.id === 'outer' ).children ).toEqual( [ 'inner', 'line', 'new3' ] );
		expect( layers[ 0 ].children ).toEqual( [ 'inner', 'line' ] );
	} );

	test( 'locked descendants prevent cutting, locked parents prevent modifying membership', () => {
		layers[ 1 ].locked = true;
		expect( () => transfer.select( layers, [ 'outer' ], 'cut' ) ).toThrow();
		expect( () => transfer.select( layers, [ 'text' ], 'duplicate' ) ).toThrow();
		expect( transfer.select( layers, [ 'outer' ], 'copy' )[ 1 ].locked ).toBe( true );
	} );

	test.each( [
		l => l[ 1 ].children.push( 'gone' ),
		l => l[ 1 ].children.push( 'line' ),
		l => { l[ 0 ].parentGroup = 'outer'; l[ 0 ].children.push( 'outer' ); },
		l => { l[ 1 ].children = []; },
		l => { l[ 4 ].id = 'text'; }
	] )( 'broken graph is refused before mutation %#', damage => {
		damage( layers );
		const before = JSON.stringify( layers );
		expect( () => transfer.select( layers, [ 'outer' ], 'copy' ) ).toThrow();
		expect( JSON.stringify( layers ) ).toBe( before );
	} );

	test( 'ID conflicts and excess layer counts reject the entire operation', () => {
		const selected = transfer.select( layers, [ 'outer' ], 'copy' );
		expect( () => transfer.insert( layers, selected, () => 'other', 'paste' ) ).toThrow();
		const full = Array.from( { length: 100 }, ( _, i ) => ( { id: 'id' + i } ) );
		expect( () => transfer.insert( full, selected, allocate, 'paste' ) ).toThrow();
		expect( full ).toHaveLength( 100 );
	} );
} );
