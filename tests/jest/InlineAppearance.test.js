'use strict';

const { png } = require( './fixtures/rasterImages.js' );

require( '../../resources/ext.layers.shared/InlineAppearance.js' );
const render = require( '../../resources/ext.layers/viewer/PageOwnedRevisionRenderer.js' );
const LayerRenderer = require( '../../resources/ext.layers.shared/LayerRenderer.js' );
const CustomShapeRenderer = require( '../../resources/ext.layers.shared/CustomShapeRenderer.js' );

describe( 'Authorized inline appearance', () => {
	const photo = Object.freeze( { type: 'image', id: 'photo', width: 90, height: 45, x: 20, y: 10,
		link: 'Pump', src: png, opacity: 0.25, hoverOpacity: 1,
		rotation: 33, shadow: true, revealOnHover: true } );
	let canvas, context, painter, interaction, dispose;
	const mount = ( layers, inline = true ) => {
		const onPaint = inline ? control => {
			interaction = control;
		} : null;
		const surface = { kind: 'slide', canvas: { width: 800, height: 600 }, layers };
		dispose = render( canvas, surface, () => { throw new Error( 'paint failed' ); },
			jest.fn( () => painter ), null, null, false, onPaint );
	};
	beforeEach( () => {
		context = { save: jest.fn(), restore: jest.fn(), clearRect: jest.fn(), fillRect: jest.fn() };
		canvas = { width: 800, height: 600, getContext: () => context };
		painter = { drawLayer: jest.fn(), prepareLayer: jest.fn(), destroy: jest.fn() };
		interaction = null;
	} );
	afterEach( () => {
		dispose?.();
		jest.restoreAllMocks();
	} );

	it( 'replays the saved order only when a visual override changes and preserves zero', () => {
		const shape = Object.freeze( { type: 'rectangle', fillOpacity: 0.2, strokeOpacity: 0.5,
			opacity: 0.7, hoverFillOpacity: 0, hoverStrokeOpacity: 1 } );
		const line = Object.freeze( { type: 'line', strokeOpacity: 0.6, hoverStrokeOpacity: 0 } );
		const plain = { type: 'text' };
		mount( [ shape, line, plain ] );
		interaction.activate( plain );
		interaction.activate( shape );
		interaction.activate( shape );
		expect( context.clearRect ).toHaveBeenCalledTimes( 2 );
		expect( painter.drawLayer.mock.calls.slice( -3 ).map( calls => calls[ 0 ] ) ).toEqual( [
			plain, line, { ...shape, fillOpacity: 0, strokeOpacity: 1 }
		] );
		interaction.activate( line );
		expect( painter.drawLayer.mock.calls.slice( -2 )[ 0 ][ 0 ].strokeOpacity ).toBe( 0 );
		expect( painter.drawLayer ).toHaveBeenLastCalledWith( shape );
		interaction.activate( null );
		expect( painter.drawLayer.mock.calls.slice( -2 )[ 0 ][ 0 ] ).toBe( line );
	} );

	it( 'keeps highlight-only shapes, invisible layers and folders out of the paint', () => {
		const shape = { type: 'rectangle', hoverOnly: true, hoverFillOpacity: 0.6 };
		mount( [ shape, { ...photo, visible: false }, { type: 'group' } ] );
		interaction.activate( shape );
		expect( painter.drawLayer ).not.toHaveBeenCalled();
		expect( painter.prepareLayer ).not.toHaveBeenCalled();
	} );

	it( 'prepares a reveal once per paint, shows normal art in print, and releases print handlers', () => {
		mount( [ photo ] );
		expect( painter.prepareLayer ).toHaveBeenCalledWith( photo );
		expect( painter.drawLayer ).not.toHaveBeenCalled();
		interaction.activate( photo );
		expect( painter.drawLayer.mock.calls[ 0 ][ 0 ].opacity ).toBe( 1 );
		window.dispatchEvent( new Event( 'beforeprint' ) );
		expect( painter.drawLayer.mock.calls[ 1 ][ 0 ] ).toBe( photo );
		window.dispatchEvent( new Event( 'afterprint' ) );
		expect( painter.drawLayer.mock.calls[ 2 ][ 0 ].opacity ).toBe( 1 );
		interaction.activate( null );
		expect( painter.drawLayer ).toHaveBeenCalledTimes( 3 );
		dispose();
		window.dispatchEvent( new Event( 'beforeprint' ) );
		interaction.activate( photo );
		expect( painter.drawLayer ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'keeps noninteractive views on their normal artwork', () => {
		mount( [ photo ], false );
		expect( painter.drawLayer.mock.calls[ 0 ][ 0 ] ).toBe( photo );
		expect( painter.prepareLayer ).not.toHaveBeenCalled();
	} );

	describe( 'isolated hit artwork', () => {
		let mask, renderer, originalWiki;
		beforeEach( () => {
			mask = { drawImage: jest.fn(), scale: jest.fn() };
			jest.spyOn( HTMLCanvasElement.prototype, 'getContext' ).mockClear().mockReturnValue( mask );
			originalWiki = window.Layers.WikiImages;
			renderer = new LayerRenderer( context, { canvas } );
			interaction = new window.Layers.InlineAppearance( renderer, jest.fn(), [] );
		} );
		afterEach( () => {
			window.Layers.WikiImages = originalWiki;
			interaction.dispose();
			renderer.destroy();
		} );

		it( 'never starts another decode or samples a placeholder, shadow or background', () => {
			expect( interaction.artwork( photo, 60, 30 ) ).toBeNull();
			expect( renderer.imageLayerRenderer._imageCache.size ).toBe( 0 );
			renderer.prepareLayer( photo );
			expect( interaction.artwork( photo, 60, 30 ) ).toBeNull();
			expect( HTMLCanvasElement.prototype.getContext ).not.toHaveBeenCalled();
			const image = renderer.imageLayerRenderer._getImageElement( photo );
			Object.defineProperties( image, { complete: { value: true }, naturalWidth: { value: 200 } } );
			const canvasMask = interaction.artwork( photo, 60, 30 );
			expect( canvasMask.width ).toBe( 60 );
			expect( canvasMask.height ).toBe( 30 );
			expect( mask.drawImage ).toHaveBeenCalledWith( image, 0, 0, photo.width, photo.height );
			expect( context.clearRect ).not.toHaveBeenCalled();
			interaction.dispose();
			expect( interaction.artwork( photo, 60, 30 ) ).toBeNull();
		} );

		it( 'reads only the permitted private pin and never substitutes embedded data', () => {
			const image = { complete: true, naturalWidth: 20 };
			window.Layers.WikiImages = { get: jest.fn().mockReturnValueOnce( image ) };
			const pin = { ...photo, wikiImage: {} };
			expect( interaction.artwork( pin, 90, 45 ) ).not.toBeNull();
			expect( window.Layers.WikiImages.get ).toHaveBeenCalledWith( pin.wikiImage );
			expect( interaction.artwork( pin, 90, 45 ) ).toBeNull();
			expect( mask.drawImage ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'accepts only the existing colour-matched SVG decode, without its shadow and rotation', () => {
			const symbol = { ...photo, type: 'customShape', svg: '<svg/>', shapeId: 'icon', fill: '#00f' };
			renderer._customShapeRenderer = new CustomShapeRenderer();
			expect( interaction.artwork( symbol, 90, 45 ) ).toBeNull();
			expect( HTMLCanvasElement.prototype.getContext ).not.toHaveBeenCalled();
			const image = {};
			const cache = renderer._customShapeRenderer;
			cache.svgImageCache.set( cache.svgKey( symbol.svg, symbol ), image );
			expect( interaction.artwork( symbol, 90, 45 ) ).not.toBeNull();
			expect( mask.drawImage ).toHaveBeenCalledWith( image, 0, 0, 90, 45 );
			expect( interaction.artwork( { ...symbol, fill: 'red' }, 90, 45 ) ).toBeNull();
			expect( interaction.artwork( { ...symbol, svg: '<svg><rect/></svg>' }, 90, 45 ) ).toBeNull();
			expect( mask.scale ).toHaveBeenCalledWith( 1, 1 );
			expect( mask.shadowColor ).toBeUndefined();
		} );

		it( 'paints independent fill and stroke opacity, including zero stroke on a shape and line', () => {
			const calls = [];
			Object.assign( context, {
				beginPath: jest.fn(), rect: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(),
				fill: () => calls.push( [ 'fill', context.globalAlpha ] ),
				stroke: () => calls.push( [ 'stroke', context.globalAlpha ] )
			} );
			const shape = { type: 'rectangle', width: 40, height: 30, fill: 'red', stroke: 'blue',
				opacity: 0.5, fillOpacity: 0.2, strokeOpacity: 0.6, hoverFillOpacity: 0.7, hoverStrokeOpacity: 0 };
			const line = { type: 'line', x1: 0, y1: 0, x2: 20, y2: 0, opacity: 0.5,
				strokeOpacity: 0.8, hoverStrokeOpacity: 0 };
			const paint = layer => renderer.drawLayer( interaction.appearance( layer ) );
			paint( shape );
			interaction.activate( shape );
			paint( shape );
			interaction.activate( line );
			paint( line );
			interaction.activate( null );
			paint( line );
			expect( calls ).toEqual( [ [ 'fill', 0.1 ], [ 'stroke', 0.3 ], [ 'fill', 0.35 ],
				[ 'stroke', 0 ], [ 'stroke', 0.4 ] ] );
		} );

		it( 'draws legacy path masks with the same view box and no rotation, offset, shadow or layer fade', () => {
			const rendererShape = new CustomShapeRenderer();
			renderer._customShapeRenderer = rendererShape;
			const geometry = {};
			rendererShape.getPath2D = jest.fn( () => geometry );
			Object.assign( mask, { save: jest.fn(), restore: jest.fn(), translate: jest.fn(), fill: jest.fn() } );
			const layer = { ...photo, type: 'customShape', viewBox: [ 1, 2, 5, 5 ],
				path: 'M0 0L5 0L0 5Z', fill: 'green', fillRule: 'evenodd' };
			expect( interaction.artwork( layer, 30, 15 ) ).not.toBeNull();
			expect( mask.scale.mock.calls ).toEqual( [ [ 1 / 3, 1 / 3 ], [ 18, 9 ] ] );
			expect( mask.translate.mock.calls ).toEqual( [ [ 0, 0 ], [ -1, -2 ] ] );
			expect( mask.fill ).toHaveBeenCalledWith( geometry, 'evenodd' );
			expect( mask.globalAlpha ).toBe( 1 );
			expect( mask.shadowColor ).toBeUndefined();
		} );
	} );
} );
