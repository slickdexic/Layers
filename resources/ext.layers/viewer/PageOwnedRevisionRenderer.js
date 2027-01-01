/** Exact-surface painter for the historical viewer. No editor, storage or data requests. */
( function () {
	'use strict';
	// Mirrors PageOwnedRenderCapability::LAYER_TYPES, which publication enforces (check-parallel-lists.js).
	const RENDERABLE_LAYER_TYPES = [ 'text', 'textbox', 'callout', 'rectangle', 'circle',
		'ellipse', 'polygon', 'star', 'line', 'arrow', 'path', 'dimension', 'angleDimension',
		'image', 'customShape', 'marker', 'group' ];
	const supported = new Set( RENDERABLE_LAYER_TYPES );

	// Paint a validated surface at native resolution over the exact image or PDF rendition.
	// Redraw only this snapshot when fonts load. Update links after paint.
	// Return an idempotent disposer with activate() for paused inline slides.
	function render( canvas, surface, onFailure, Renderer, fonts, source, paused = false, onPaint, waitForArt = false ) {
		let painter = null, interaction = null;
		let stopped = false, refresh = null, print = null;
		let image = null;
		const dispose = () => {
			if ( stopped ) {
				return;
			}
			stopped = true;
			refresh = null;
			interaction?.dispose();
			window.Layers?.Viewer?.layerText?.clear( canvas );
			if ( image ) {
				image.onload = null;
				image.onerror = null;
			}
			if ( painter ) {
				try {
					painter.destroy();
				} catch ( error ) {
					// Teardown must not expose diagnostics or revive a failed view.
				}
			}
		};
		const fail = () => {
			if ( stopped ) {
				return;
			}
			try {
				dispose();
			} finally {
				onFailure();
			}
		};
		try {
			const hasSource = surface.kind === 'image' || surface.kind === 'pdf';
			if ( ( !hasSource && surface.kind !== 'slide' ) || surface.layers.some( ( layer ) =>
				!layer || !supported.has( layer.type ) ) ) {
				throw new Error( 'Unsupported historical surface' );
			}
			if ( hasSource && ( !source || typeof source.url !== 'string' ||
				!( [ 'http:', 'https:' ].includes( new URL( source.url, window.location.href ).protocol ) ||
					( surface.kind === 'pdf' && source.rasterizedPdf === true && source.url.startsWith( 'data:image/png;base64,' ) ) ) ) ) {
				throw new Error( 'Unavailable historical source' );
			}
			const context = canvas.getContext( '2d' );
			if ( !context ) {
				throw new Error( 'Canvas unavailable' );
			}
			// As in the ordinary viewer: blend modes apply at context level, and groups draw nothing themselves.
			const drawLayer = ( layer ) => {
				const blend = layer.blendMode || layer.blend;
				if ( typeof blend !== 'string' || blend === 'normal' || blend === 'blur' ) {
					painter.drawLayer( layer );
					return;
				}
				context.save();
				try {
					context.globalCompositeOperation = blend;
					painter.drawLayer( layer );
				} finally {
					context.restore();
				}
			};
			// Decoding a rendition can delay the first use of a typeface until
			// the original fonts.ready has already resolved. Watch each new cycle once.
			let watched;
			const watchFonts = () => {
				const ready = fonts?.ready;
				if ( ready && ready !== watched ) {
					watched = ready;
					Promise.resolve( ready ).then( draw, fail );
				}
			};
			const draw = () => {
				if ( paused || stopped || ( hasSource && !( image.complete && image.naturalWidth > 0 ) ) ) {
					return;
				}
				try {
					window.Layers?.Viewer?.phraseLinks?.begin( canvas );
					const reader = window.Layers?.Viewer?.layerText;
					reader?.begin( canvas, surface.layers, surface.readingOrder, painter, false, print );
					context.clearRect( 0, 0, canvas.width, canvas.height );
					const background = surface.canvas;
					const visible = background.backgroundVisible !== false && background.backgroundVisible !== 0;
					const color = background.backgroundColor ?? '#ffffff';
					if ( visible && ( hasSource ||
						( color !== '' && color !== 'transparent' && color !== 'none' ) ) ) {
						context.save();
						try {
							context.globalAlpha = background.backgroundOpacity ?? 1;
							if ( hasSource ) {
								// The rendition may be smaller than the canvas; layer coordinates use the canvas.
								context.drawImage( image, 0, 0, canvas.width, canvas.height );
							} else {
								context.fillStyle = color;
								context.fillRect( 0, 0, canvas.width, canvas.height );
							}
						} finally {
							context.restore();
						}
					}
					let complete = !waitForArt || fonts?.status !== 'loading';
					for ( let index = surface.layers.length - 1; index >= 0; index-- ) {
						const layer = surface.layers[ index ];
						if ( !layer.hoverOnly && layer.visible !== false && layer.visible !== 0 && layer.type !== 'group' ) {
							const displayed = interaction ? interaction.appearance( layer ) : layer;
							if ( displayed ) {
								reader?.select( canvas, displayed );
								drawLayer( displayed );
								if ( complete && waitForArt && ( displayed.type === 'image' ||
									( displayed.type === 'customShape' && displayed.svg ) ) && !painter.artworkPainter( displayed ) ) {
									complete = false;
								}
							}
						}
					}
					const items = complete && ( !waitForArt || fonts?.status !== 'loading' ) && onPaint ?
						onPaint( interaction ) : undefined;
					reader?.finish( canvas, items );
					if ( fonts?.status === 'loading' ) { watchFonts(); }
				} catch ( error ) {
					fail();
				}
			};
			// Image layers and SVG shapes (emoji included) decode asynchronously; each decode redraws.
			painter = new Renderer( context, { canvas, zoom: 1, onImageLoad: () => paused ? refresh?.() : draw(),
				baseWidth: surface.canvas.width, baseHeight: surface.canvas.height } );
			painter.setActiveLayers?.( surface.layers );
			if ( onPaint ) {
				interaction = new window.Layers.InlineAppearance( painter, draw, surface.layers );
			}
			if ( hasSource ) {
				image = new window.Image();
				image.onload = draw;
				image.onerror = fail;
				image.src = source.url;
			} else if ( paused ) {
				dispose.activate = printing => {
					if ( stopped || !paused ) { return; }
					if ( printing && window.Layers.Viewer.slideText && window.Layers.Viewer.layerText ) {
						print = { omit: [] };
						try {
							print.omit = window.Layers.Viewer.slideText.measure(
								canvas, surface, painter, fonts, null, true ) || [];
						} catch ( error ) {
							// Uncertain coverage must never prevent the actual print.
						}
					}
					paused = false;
					refresh = null;
					try { draw(); } finally { print = null; }
				};
				dispose.prepareText = request => {
					if ( !paused || stopped ) { return; }
					refresh = request;
					window.Layers.Viewer.slideText.measure( canvas, surface, painter, fonts, request );
				};
				for ( const layer of surface.layers ) {
					if ( !layer.hoverOnly && layer.visible !== false && layer.visible !== 0 ) {
						painter.prepareLayer( layer );
					}
				}
			} else {
				draw();
			}
			if ( !stopped ) { watchFonts(); }
		} catch ( error ) {
			fail();
		}
		return dispose;
	}
	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.renderPageOwnedRevision = render;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = render;
	}
}() );
