const limits = require( '../../resources/ext.layers.shared/RasterImageLimits.js' );
const ImageLayerRenderer = require( '../../resources/ext.layers.shared/ImageLayerRenderer.js' );
const CustomShapeRenderer = require( '../../resources/ext.layers.shared/CustomShapeRenderer.js' );
const Toolbar = require( '../../resources/ext.layers.editor/Toolbar.js' );
const { jpeg } = require( './fixtures/rasterImages.js' );

// The decoded fixtures are valid 2 × 2 artwork. Mutated headers are exercised only by the metadata guard.
const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGNkYPjPwMDAxAAGAAsfAQMU4wsAAAAAAElFTkSuQmCC';
const animated = {
	png: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAACAAAAAgAAAAAAAAAAAGQD6AAAAVWPHQAAABJJREFUeJxjZGD4z8DAwMQABgALHwEDFOMLAAAAABpmY1RMAAAAAQAAAAIAAAACAAAAAAAAAAAAZAPoAACaJmXJAAAAFGZkQVQAAAACeJxj/M8AAkxgkgEADR0BA+Db/38AAAAASUVORK5CYII=',
	gif: 'R0lGODlhAgACAIEAAAAA/wAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAAgACAAAIBgABCAQQEAAh+QQBCgABACwAAAAAAgACAIH/AAAAAAAAAAAAAAAIBgABCAQQEAA7',
	webp: 'UklGRsQAAABXRUJQVlA4WAoAAAACAAAAAQAAAQAAQU5JTQYAAAAAAAAAAABBTk1GRgAAAAAAAAAAAAEAAAEAAGQAAAJWUDggLgAAADABAJ0BKgIAAgABQCYloAADcAD++1Xj//9Lg//6XB//0uD/0uD/+tXlV6yroABBTk1GSgAAAAAAAAAAAAEAAAEAAGQAAABWUDggMgAAADQBAJ0BKgIAAgAAACYloAADcAD+8ut///mwP/bz/wR6Af//0uD//pcH//S4P/SkAAAA'
};
const url = ( kind, base64 ) => `data:image/${ kind };base64,${ base64 }`;
const svg = references => `<svg xmlns="http://www.w3.org/2000/svg">${ references }</svg>`;
const reference = source => `<image width="1" height="1" href="${ source }"/>`;

function pngHeader( width, height ) {
	const bytes = Buffer.from( tinyPng, 'base64' );
	bytes.writeUInt32BE( width, 16 );
	bytes.writeUInt32BE( height, 20 );
	return url( 'png', bytes.toString( 'base64' ) );
}

describe( 'embedded raster admission', () => {
	test.each( [ 'png', 'gif', 'webp' ] )( 'counts the full canvas for each small animated %s frame', kind => {
		expect( limits.imageWork( url( kind, animated[ kind ] ) ) ).toBe( 8 );
	} );

	test( 'uses native raster dimensions rather than markup or layer dimensions', () => {
		expect( limits.imageWork( url( 'png', tinyPng ) ) ).toBe( 4 );
		expect( limits.imageWork( jpeg ) ).toBe( 4 );
		expect( limits.imageWork( pngHeader( 4096, 4096 ) ) ).toBe( 16 * 1024 * 1024 );
		expect( limits.imageWork( pngHeader( 4097, 1 ) ) ).toBeNull();
		expect( limits.imageWork( url( 'gif', tinyPng ) ) ).toBeNull();
		expect( limits.imageWork( url( 'png', tinyPng.slice( 0, 42 ) ) ) ).toBeNull();
	} );

	test( 'rejects a local image before invoking the browser decoder or changing the editor', async () => {
		const context = {
			msg: jest.fn( ( key ) => key ),
			readFileAsDataURL: jest.fn().mockResolvedValue( pngHeader( 4097, 1 ) ),
			loadImage: jest.fn(),
			editor: { addLayer: jest.fn() }
		};
		const input = { current: () => true, place: jest.fn(), reportError: jest.fn() };
		await Toolbar.prototype.handleImageImport.call( context, new File( [ 'test' ], 'local.png', { type: 'image/png' } ), input );
		expect( input.reportError ).toHaveBeenCalledWith( 'layers-import-image-failed' );
		expect( context.loadImage ).not.toHaveBeenCalled();
		expect( input.place ).not.toHaveBeenCalled();
		expect( context.editor.addLayer ).not.toHaveBeenCalled();
	} );

	test( 'accounts for every embedded reference across ordinary and SVG layers', () => {
		const source = pngHeader( 4096, 4096 );
		const shape = svg( reference( source ).repeat( 3 ) );
		const layers = [ { id: 'ordinary', type: 'image', src: source },
			{ id: 'shape', type: 'customShape', svg: shape }, { id: 'extra', type: 'image', src: source } ];
		const before = JSON.stringify( layers );
		const scene = new limits.SceneBudget();
		expect( scene.setLayers( layers ) ).toBe( false );
		expect( scene.allows( layers[ 1 ], shape ) ).toBe( true );
		expect( scene.allows( { ...layers[ 2 ] }, source ) ).toBe( false );
		expect( JSON.stringify( layers ) ).toBe( before );
		expect( limits.admitsNewLayers( layers.slice( 0, 2 ), layers.slice( 2 ) ) ).toBe( false );
		expect( limits.svgWork( svg( reference( source ).repeat( 5 ) ) ) ).toBeNull();
	} );

	test( 'retains ordinary internal SVG references and rejects unmeasured raster sources', () => {
		expect( limits.svgWork( svg( '<path id="mark"/><use href="#mark"/>' ) ) ).toBe( 0 );
		expect( limits.svgWork( svg( reference( url( 'png', tinyPng ) ) ) ) ).toBe( 4 );
		expect( limits.svgWork( svg( reference( pngHeader( 4097, 1 ).replace( 'data:', 'd&#97;ta:' ) ) ) ) ).toBeNull();
		expect( limits.svgWork( svg( '<g xml:base="/other/"><use href="#mark"/></g>' ) ) ).toBeNull();
		expect( limits.svgWork( svg( '<g xml:base="/other/"/>' ) ) ).toBeNull();
		expect( limits.svgWork( svg( `<style>path { mask: url("${ url( 'png', tinyPng ) }"); }</style>` ) ) ).toBeNull();
	} );

	test( 'paints existing placeholders without starting a refused decode and accepts replacement pixels', () => {
		const OriginalImage = window.Image;
		const ctx = document.createElement( 'canvas' ).getContext( '2d' );
		ctx.setLineDash = jest.fn();
		const renderer = new ImageLayerRenderer( ctx );
		const custom = new CustomShapeRenderer();
		const unsafe = pngHeader( 4097, 1 );
		const layer = { id: 'old-image', src: unsafe, width: 10, height: 10 };
		const replacement = url( 'png', tinyPng );
		window.Image = jest.fn( () => ( { complete: true, naturalWidth: 2, naturalHeight: 2 } ) );
		try {
			renderer.draw( layer );
			custom.renderSVG( ctx, { svg: svg( reference( unsafe ) ) }, layer );
			expect( window.Image ).not.toHaveBeenCalled();
			expect( ctx.strokeRect ).toHaveBeenCalledTimes( 2 );
			expect( layer.src ).toBe( unsafe );
			renderer.draw( { ...layer, src: replacement } );
			expect( window.Image ).toHaveBeenCalledTimes( 1 );
			expect( ctx.drawImage ).toHaveBeenCalledTimes( 1 );
		} finally {
			renderer.destroy();
			custom.destroy();
			window.Image = OriginalImage;
		}
	} );
} );
