/**
 * Tests for ImageLayerRenderer module
 *
 * @jest-environment jsdom
 */

'use strict';

const { png, gif } = require( '../fixtures/rasterImages.js' );

// Mock DOM globals
global.Image = class {
	constructor() {
		this.onload = null;
		this.onerror = null;
		this._src = '';
		this.complete = false;
		this.naturalWidth = 100;
		this.naturalHeight = 100;
	}

	set src( value ) {
		this._src = value;
		// Simulate async load
		setTimeout( () => {
			this.complete = true;
			if ( this.onload ) {
				this.onload();
			}
		}, 0 );
	}

	get src() {
		return this._src;
	}
};

// Mock mw for MediaWiki compatibility
global.mw = {
	log: {
		warn: jest.fn()
	}
};

// Set up window.Layers namespace
global.window = global.window || {};
global.window.Layers = {};

// Import the module
const ImageLayerRenderer = require( '../../../resources/ext.layers.shared/ImageLayerRenderer.js' );

describe( 'ImageLayerRenderer', () => {
	let mockCtx;
	let renderer;

	beforeEach( () => {
		// Create mock canvas context
		mockCtx = {
			save: jest.fn(),
			restore: jest.fn(),
			drawImage: jest.fn(),
			strokeRect: jest.fn(),
			beginPath: jest.fn(),
			moveTo: jest.fn(),
			lineTo: jest.fn(),
			stroke: jest.fn(),
			translate: jest.fn(),
			rotate: jest.fn(),
			setLineDash: jest.fn(),
			globalAlpha: 1,
			strokeStyle: '',
			lineWidth: 1
		};

		// Reset the mock Image class state
		global.Image = class {
			constructor() {
				this.onload = null;
				this.onerror = null;
				this._src = '';
				this.complete = false;
				this.naturalWidth = 100;
				this.naturalHeight = 100;
			}

			set src( value ) {
				this._src = value;
			}

			get src() {
				return this._src;
			}
		};

		renderer = new ImageLayerRenderer( mockCtx );
	} );

	afterEach( () => {
		if ( renderer ) {
			renderer.destroy();
		}
	} );

	describe( 'constructor', () => {
		it( 'should create instance with default config', () => {
			expect( renderer ).toBeDefined();
			expect( renderer.ctx ).toBe( mockCtx );
			expect( renderer.shadowRenderer ).toBeNull();
			expect( renderer.onImageLoad ).toBeNull();
		} );

		it( 'should accept custom config', () => {
			const mockShadowRenderer = { apply: jest.fn() };
			const mockCallback = jest.fn();

			const customRenderer = new ImageLayerRenderer( mockCtx, {
				shadowRenderer: mockShadowRenderer,
				onImageLoad: mockCallback
			} );

			expect( customRenderer.shadowRenderer ).toBe( mockShadowRenderer );
			expect( customRenderer.onImageLoad ).toBe( mockCallback );

			customRenderer.destroy();
		} );
	} );

	describe( 'setContext', () => {
		it( 'should update the canvas context', () => {
			const newCtx = { draw: jest.fn() };
			renderer.setContext( newCtx );
			expect( renderer.ctx ).toBe( newCtx );
		} );
	} );

	describe( 'setShadowRenderer', () => {
		it( 'should update the shadow renderer', () => {
			const mockShadowRenderer = { apply: jest.fn() };
			renderer.setShadowRenderer( mockShadowRenderer );
			expect( renderer.shadowRenderer ).toBe( mockShadowRenderer );
		} );
	} );

	describe( 'setOnImageLoad', () => {
		it( 'should update the image load callback', () => {
			const callback = jest.fn();
			renderer.setOnImageLoad( callback );
			expect( renderer.onImageLoad ).toBe( callback );
		} );
	} );

	describe( 'draw', () => {
		it( 'should draw placeholder when image is not loaded', () => {
			const layer = {
				id: 'test-image-1',
				src: png,
				x: 10,
				y: 20,
				width: 100,
				height: 80
			};

			renderer.draw( layer );

			// Should draw placeholder (strokeRect and diagonal lines)
			expect( mockCtx.save ).toHaveBeenCalled();
			expect( mockCtx.setLineDash ).toHaveBeenCalledWith( [ 5, 5 ] );
			expect( mockCtx.strokeRect ).toHaveBeenCalled();
			expect( mockCtx.restore ).toHaveBeenCalled();
		} );

		it( 'should draw image when loaded', () => {
			// Override Image to be immediately complete
			global.Image = class {
				constructor() {
					this.complete = true;
					this.naturalWidth = 200;
					this.naturalHeight = 150;
				}

				set src( value ) {
					this._src = value;
				}

				get src() {
					return this._src;
				}
			};

			// Create a fresh renderer to use the new Image mock
			const newRenderer = new ImageLayerRenderer( mockCtx );

			const layer = {
				id: 'test-image-2',
				src: png,
				x: 10,
				y: 20,
				width: 100,
				height: 80
			};

			newRenderer.draw( layer );

			expect( mockCtx.save ).toHaveBeenCalled();
			expect( mockCtx.drawImage ).toHaveBeenCalled();
			expect( mockCtx.restore ).toHaveBeenCalled();

			newRenderer.destroy();
		} );

		it( 'should apply opacity when specified', () => {
			global.Image = class {
				constructor() {
					this.complete = true;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
				}

				get src() {
					return this._src;
				}
			};

			const newRenderer = new ImageLayerRenderer( mockCtx );

			const layer = {
				id: 'opacity-test',
				src: png,
				x: 0,
				y: 0,
				width: 50,
				height: 50,
				opacity: 0.5
			};

			newRenderer.draw( layer );

			expect( mockCtx.globalAlpha ).toBe( 0.5 );

			newRenderer.destroy();
		} );

		it( 'should apply rotation when specified', () => {
			global.Image = class {
				constructor() {
					this.complete = true;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
				}

				get src() {
					return this._src;
				}
			};

			const newRenderer = new ImageLayerRenderer( mockCtx );

			const layer = {
				id: 'rotation-test',
				src: png,
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				rotation: 45
			};

			newRenderer.draw( layer );

			expect( mockCtx.translate ).toHaveBeenCalled();
			expect( mockCtx.rotate ).toHaveBeenCalled();

			newRenderer.destroy();
		} );

		it( 'should apply scaling from options', () => {
			global.Image = class {
				constructor() {
					this.complete = true;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
				}

				get src() {
					return this._src;
				}
			};

			const newRenderer = new ImageLayerRenderer( mockCtx );

			const layer = {
				id: 'scale-test',
				src: png,
				x: 10,
				y: 20,
				width: 50,
				height: 40
			};

			newRenderer.draw( layer, { scale: { sx: 2, sy: 2 } } );

			// Check drawImage was called with scaled values
			expect( mockCtx.drawImage ).toHaveBeenCalledWith(
				expect.anything(),
				20, // x * 2
				40, // y * 2
				100, // width * 2
				80 // height * 2
			);

			newRenderer.destroy();
		} );
	} );

	describe( 'caching', () => {
		it( 'should cache loaded images', () => {
			const layer = {
				id: 'cache-test',
				src: png
			};

			// Draw twice
			renderer.draw( layer );
			renderer.draw( layer );

			// Should have 1 cached entry
			expect( renderer.getCacheSize() ).toBe( 1 );
		} );

		it( 'should evict oldest entry when cache is full', () => {
			// Fill cache beyond MAX_CACHE_SIZE
			for ( let i = 0; i < ImageLayerRenderer.MAX_CACHE_SIZE + 5; i++ ) {
				const layer = {
					id: `layer-${ i }`,
					src: gif( String( i ) )
				};
				renderer.draw( layer );
			}

			// Cache should be at max size
			expect( renderer.getCacheSize() ).toBe( ImageLayerRenderer.MAX_CACHE_SIZE );
		} );

		it( 'retains the active working set across redraws and releases surplus on scene changes', () => {
			const layers = Array.from( { length: 60 }, ( _, i ) => ( {
				type: 'image', id: String( i ), src: gif( String( i ) )
			} ) );
			const redraw = jest.fn();
			renderer.setOnImageLoad( redraw );
			renderer.setActiveLayers( layers );
			const first = layers.map( layer => renderer._getImageElement( layer ) );
			for ( let pass = 0; pass < 3; pass++ ) {
				renderer.setActiveLayers( layers );
				layers.forEach( ( layer, i ) => expect( renderer._getImageElement( layer ) ).toBe( first[ i ] ) );
			}
			expect( renderer.getCacheSize() ).toBe( 60 );
			const preview = { src: gif( 'Preview' ) };
			const superseded = renderer._getImageElement( preview );
			expect( renderer.getCacheSize() ).toBe( 61 );
			renderer._getImageElement( { src: gif( 'Other' ) } );
			expect( renderer.getCacheSize() ).toBe( 61 );
			superseded.onload();
			expect( redraw ).not.toHaveBeenCalled();
			renderer.setActiveLayers( layers.slice( 0, 3 ) );
			expect( renderer.getCacheSize() ).toBe( 50 );
			expect( layers.slice( 0, 3 ).map( layer => renderer._getImageElement( layer ) ) ).toEqual( first.slice( 0, 3 ) );
		} );

		it( 'should check if image is cached', () => {
			const layer = {
				id: 'check-cache-test',
				src: png
			};

			expect( renderer.getCacheSize() ).toBe( 0 );
			renderer.draw( layer );
			expect( renderer.getCacheSize() ).toBe( 1 );
		} );

		it( 'should clear cache', () => {
			const layer = {
				id: 'clear-test',
				src: png
			};

			renderer.draw( layer );
			expect( renderer.getCacheSize() ).toBe( 1 );

			renderer.clearCache();
			expect( renderer.getCacheSize() ).toBe( 0 );
		} );

		it( 'should distinguish complete sources for layers without id', () => {
			// Two layers with same base64 prefix but different content
			const layer1 = {
				src: gif( 'Same prefix, first image' )
			};
			const layer2 = {
				src: gif( 'Same prefix, other image' )
			};

			// Different contents with identical prefixes must remain separate.
			renderer.draw( layer1 );
			renderer.draw( layer2 );

			// Should have 2 entries (not colliding)
			expect( renderer.getCacheSize() ).toBe( 2 );
		} );

		it( 'should reuse a decode for identical sources across copied layers', () => {
			const src = png;
			const first = renderer._getImageElement( { id: 'first', src } );
			const second = renderer._getImageElement( { id: 'second', src } );
			expect( second ).toBe( first );
			expect( renderer.getCacheSize() ).toBe( 1 );
		} );

		it( 'should distinguish two valid GIF sources with the same former 32-bit hash', () => {
			// Both GIFs decode to one pixel, with different colours. The old source
			// hashes were both img_1lzi4w3, even when the layer ID stayed the same.
			const first = 'data:image/gif;base64,R0lGODlhAQABAIAAAIABLP///ywAAAAAAQABAAACAUQAIf4DDAiAADs=';
			const second = 'data:image/gif;base64,R0lGODlhAQABAIAAAEi6LP///ywAAAAAAQABAAACAUQAIf4D0hVIADs=';
			const original = renderer._getImageElement( { id: 'image', src: first } );
			const replacement = renderer._getImageElement( { id: 'image', src: second } );
			expect( replacement ).not.toBe( original );
			expect( replacement.src ).toBe( second );
			expect( renderer.getCacheSize() ).toBe( 2 );
		} );

		it( 'should ignore older load and error events after the same source was loaded again', () => {
			const layer = { id: 'image', src: png };
			const notify = jest.fn();
			renderer.setOnImageLoad( notify );
			const old = renderer._getImageElement( layer );
			renderer.clearCache();
			const current = renderer._getImageElement( layer );
			old.onload();
			old.onerror();
			expect( notify ).not.toHaveBeenCalled();
			expect( renderer._getImageElement( layer ) ).toBe( current );
			current.onload();
			expect( notify ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should invalidate cache when layer.src changes (P3-035)', () => {
			const layer = {
				id: 'img-1',
				src: png
			};

			renderer.draw( layer );
			expect( renderer.getCacheSize() ).toBe( 1 );

			// Change the src on the same layer id (user replaced image)
			const updatedLayer = {
				id: 'img-1',
				src: gif( 'Replacement' )
			};

			renderer.draw( updatedLayer );
			// Should have 2 entries — old and new src produce different cache keys
			expect( renderer.getCacheSize() ).toBe( 2 );
		} );
	} );

	describe( 'MAX_CACHE_SIZE', () => {
		it( 'should return 50 as the max cache size', () => {
			expect( ImageLayerRenderer.MAX_CACHE_SIZE ).toBe( 50 );
		} );
	} );

	describe( 'destroy', () => {
		it( 'should clean up resources', () => {
			// Add some cached images
			renderer.draw( { id: 'destroy-test', src: png } );

			renderer.destroy();

			expect( renderer.ctx ).toBeNull();
			expect( renderer._imageCache ).toBeNull();
			expect( renderer.shadowRenderer ).toBeNull();
			expect( renderer.onImageLoad ).toBeNull();
		} );
	} );

	describe( 'integration with shadow renderer', () => {
		it( 'should apply shadow when shadow renderer is present', () => {
			global.Image = class {
				constructor() {
					this.complete = true;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
				}

				get src() {
					return this._src;
				}
			};

			const mockShadowRenderer = {
				hasShadowEnabled: jest.fn().mockReturnValue( true ),
				applyShadow: jest.fn(),
				clearShadow: jest.fn()
			};

			const shadowRenderer = new ImageLayerRenderer( mockCtx, {
				shadowRenderer: mockShadowRenderer
			} );

			const layer = {
				id: 'shadow-test',
				src: png,
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				shadow: true,
				shadowColor: '#000000',
				shadowBlur: 10
			};

			shadowRenderer.draw( layer );

			expect( mockShadowRenderer.hasShadowEnabled ).toHaveBeenCalledWith( layer );
			expect( mockShadowRenderer.applyShadow ).toHaveBeenCalled();
			expect( mockShadowRenderer.clearShadow ).toHaveBeenCalled();

			shadowRenderer.destroy();
		} );
	} );

	describe( 'image load callbacks', () => {
		it( 'should use onImageLoad callback when set', () => {
			const onImageLoadCallback = jest.fn();
			const testRenderer = new ImageLayerRenderer( mockCtx, {
				onImageLoad: onImageLoadCallback
			} );

			let _capturedOnload;
			global.Image = class {
				constructor() {
					this.complete = false;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
					// Trigger onload immediately for testing
					if ( this.onload ) {
						_capturedOnload = this.onload;
						this.onload();
					}
				}

				get src() {
					return this._src;
				}
			};

			const layer = {
				id: 'callback-test',
				src: png
			};

			testRenderer._getImageElement( layer );

			expect( onImageLoadCallback ).toHaveBeenCalled();
			testRenderer.destroy();
		} );

		it( 'should fallback to window.Layers.requestRedraw when no callback set', () => {
			const requestRedrawSpy = jest.fn();
			global.window.Layers = { requestRedraw: requestRedrawSpy };

			const testRenderer = new ImageLayerRenderer( mockCtx, {} );

			global.Image = class {
				constructor() {
					this.complete = false;
					this.naturalWidth = 100;
					this.naturalHeight = 100;
				}

				set src( value ) {
					this._src = value;
					// Trigger onload immediately for testing
					if ( this.onload ) {
						this.onload();
					}
				}

				get src() {
					return this._src;
				}
			};

			const layer = {
				id: 'fallback-test',
				src: png
			};

			testRenderer._getImageElement( layer );

			expect( requestRedrawSpy ).toHaveBeenCalled();
			testRenderer.destroy();
		} );

		it( 'should log warning on image load error', () => {
			const testRenderer = new ImageLayerRenderer( mockCtx, {} );

			global.Image = class {
				constructor() {
					this.complete = false;
					this.naturalWidth = 0;
					this.naturalHeight = 0;
				}

				set src( value ) {
					this._src = value;
					// Trigger onerror for testing
					if ( this.onerror ) {
						this.onerror();
					}
				}

				get src() {
					return this._src;
				}
			};

			const layer = {
				id: 'error-test',
				src: png
			};

			testRenderer._getImageElement( layer );

			expect( mw.log.warn ).toHaveBeenCalledWith(
				'[ImageLayerRenderer] Failed to load image layer:',
				expect.stringContaining( 'error-test' )
			);
			testRenderer.destroy();
		} );

		it( 'should remove failed image from cache on error (P2-086 fix)', () => {
			const testRenderer = new ImageLayerRenderer( mockCtx, {} );

			global.Image = class {
				constructor() {
					this.complete = false;
					this.naturalWidth = 0;
					this.naturalHeight = 0;
				}

				set src( value ) {
					this._src = value;
					// Trigger onerror for testing
					if ( this.onerror ) {
						this.onerror();
					}
				}

				get src() {
					return this._src;
				}
			};

			const layer = {
				id: 'cache-evict-test',
				src: png
			};

			testRenderer._getImageElement( layer );

			// After error, the failed image should NOT be in cache
			// so that the next call creates a fresh Image (retry)
			expect( testRenderer._imageCache.size ).toBe( 0 );
			testRenderer.destroy();
		} );
	} );
} );
