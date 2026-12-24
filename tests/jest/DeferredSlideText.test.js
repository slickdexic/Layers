'use strict';

require( '../../resources/ext.layers/viewer/ReaderInk.js' );
require( '../../resources/ext.layers/viewer/LayerText.js' );
require( '../../resources/ext.layers/viewer/DeferredSlideText.js' );

const { readerInk, slideText } = window.Layers.Viewer;

describe( 'Proof of complete coverage in paint order', () => {
	let canvas, painter, row, frame, ctx;
	const art = { layer: { type: 'rectangle' }, options: { zoom: 2 } };

	beforeEach( () => {
		canvas = document.createElement( 'canvas' );
		canvas.dir = 'ltr';
		ctx = { save: jest.fn(), restore: jest.fn(), beginPath: jest.fn(), rect: jest.fn(),
			clip: jest.fn(), clearRect: jest.fn(), getImageData: jest.fn( () => ( { data: [ 0, 0, 0, 255 ] } ) ) };
		jest.spyOn( HTMLCanvasElement.prototype, 'getContext' ).mockReturnValue( ctx );
		painter = { ctx: 'original', setContext( value ) { this.ctx = value; }, drawLayer: jest.fn() };
		row = { runs: [ { value: 'Stop', bounds: [ 10, 5, 12, 10 ], y: 9 } ] };
		frame = { painter, rows: [ row ], stack: [ { layer: { type: 'text' }, row }, art ] };
	} );

	afterEach( () => jest.restoreAllMocks() );

	it( 'uses the rendered mask with viewer options and restores the original context', () => {
		readerInk.filter( canvas, frame );
		expect( painter.drawLayer ).toHaveBeenCalledWith( { type: 'rectangle', shadow: false }, art.options );
		expect( ctx.getImageData ).toHaveBeenCalledWith( 10, 5, 12, 10 );
		expect( readerInk.line( row.runs ) ).toBe( '' );
		expect( painter.ctx ).toBe( 'original' );
	} );

	it( 'ignores background artwork, translucent fills and nonstandard blending', () => {
		frame.stack.reverse();
		frame.stack.push( { layer: { type: 'rectangle', opacity: 0.8 } },
			{ layer: { type: 'rectangle', blendMode: 'multiply' } } );
		readerInk.filter( canvas, frame );
		expect( painter.drawLayer ).not.toHaveBeenCalled();
		expect( readerInk.line( row.runs ) ).toBe( 'Stop' );
	} );

	it( 'skips distant artwork but checks negative sizes, rotation and stroke reach', () => {
		const rectangle = { type: 'rectangle', x: 40, y: 0, width: 10, height: 80 };
		frame.stack[ 1 ] = { layer: rectangle };
		readerInk.filter( canvas, frame );
		expect( painter.drawLayer ).not.toHaveBeenCalled();
		ctx.getImageData.mockReturnValue( { data: [ 0, 0, 0, 0 ] } );
		for ( const change of [ { width: -50 }, { rotation: 40 }, { strokeWidth: 50 } ] ) {
			frame.stack[ 1 ] = { layer: { ...rectangle, ...change } };
			readerInk.filter( canvas, frame );
		}
		expect( painter.drawLayer ).toHaveBeenCalledTimes( 3 );
		expect( readerInk.line( row.runs ) ).toBe( 'Stop' );
	} );

	it.each( [ 0, 254 ] )( 'keeps words visible through an image with one alpha %i pixel', alpha => {
		frame.stack[ 1 ] = { layer: { type: 'image' } };
		painter.artworkPainter = () => true;
		ctx.getImageData.mockReturnValue( { data: [ 0, 0, 0, 255, 0, 0, 0, alpha ] } );
		readerInk.filter( canvas, frame );
		expect( readerInk.line( row.runs ) ).toBe( 'Stop' );
	} );

	it( 'waits for unknown artwork off screen and does not invent coverage on read failure', () => {
		frame.deferred = true;
		frame.stack[ 1 ] = { layer: { type: 'image' } };
		expect( readerInk.filter( canvas, frame ) ).toBe( false );
		frame.deferred = false;
		painter.artworkPainter = () => true;
		ctx.getImageData.mockImplementation( () => { throw new Error( 'unavailable' ); } );
		expect( readerInk.filter( canvas, frame ) ).toBe( false );
		expect( painter.ctx ).toBe( 'original' );
		expect( ctx.restore ).toHaveBeenCalled();
		expect( readerInk.line( row.runs ) ).toBe( 'Stop' );
	} );

	it( 'retains the complete styled word when only one run is obscured', () => {
		expect( readerInk.line( [ { value: 'Out', covered: true }, { value: 'let' },
			{ value: ' ' }, { value: 'old', covered: true }, { value: ' ' }, { value: 'valve' } ] ) )
			.toBe( 'Outlet valve' );
	} );
} );

describe( 'Reader work between frames', () => {
	let host, frames, hidden, calls, stops;

	beforeEach( () => {
		host = document.createElement( 'div' );
		document.body.appendChild( host );
		frames = [];
		calls = [];
		stops = [];
		hidden = jest.spyOn( document, 'hidden', 'get' ).mockReturnValue( false );
		jest.spyOn( window, 'requestAnimationFrame' ).mockImplementation( fn => frames.push( fn ) );
		jest.spyOn( window, 'cancelAnimationFrame' ).mockImplementation( () => {} );
		jest.spyOn( performance, 'now' ).mockReturnValue( 0 );
	} );

	function add( id, prepare = () => calls.push( id ) ) {
		const canvas = document.createElement( 'canvas' );
		host.appendChild( canvas );
		stops.push( slideText.defer( canvas, host, prepare ) );
		return canvas;
	}

	afterEach( () => {
		stops.forEach( stop => stop() );
		host.remove();
		jest.restoreAllMocks();
	} );

	it( 'honours document order, yields after two and pauses while hidden', () => {
		add( 2 );
		add( 3 );
		host.prepend( add( 1 ) );
		hidden.mockReturnValue( true );
		frames.shift()();
		expect( calls ).toEqual( [] );
		expect( frames ).toHaveLength( 0 );
		hidden.mockReturnValue( false );
		document.dispatchEvent( new Event( 'visibilitychange' ) );
		frames.shift()();
		expect( calls ).toEqual( [ 1, 2 ] );
		frames.shift()();
		expect( calls ).toEqual( [ 1, 2, 3 ] );
	} );

	it.each( [ 'layersRevision', 'layersBinding' ] )( 'discards work after a change in %s', key => {
		add( 1 );
		host.dataset[ key ] = 'different';
		frames.shift()();
		expect( calls ).toEqual( [] );
	} );

	it( 'skips disconnected or cancelled work and isolates a failed measurement', () => {
		add( 1 ).remove();
		add( 2 );
		add( 3, () => { throw new Error( 'layout' ); } );
		add( 4 );
		stops[ 1 ]();
		frames.shift()();
		frames.shift()();
		expect( calls ).toEqual( [ 4 ] );
	} );

	it( 'yields after one expensive measurement', () => {
		add( 1 );
		add( 2 );
		performance.now.mockReturnValueOnce( 0 ).mockReturnValue( 6 );
		frames.shift()();
		expect( calls ).toEqual( [ 1 ] );
		frames.shift()();
		expect( calls ).toEqual( [ 1, 2 ] );
	} );
} );
