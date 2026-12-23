/** Transient hover and focus styles for one authorized article canvas. */
( function () {
	'use strict';

	const styled = layer => layer && !layer.hoverOnly && ( layer.revealOnHover ||
		layer.hoverOpacity !== undefined || layer.hoverFillOpacity !== undefined ||
		layer.hoverStrokeOpacity !== undefined );

	class InlineAppearance {
		constructor( painter, draw, layers ) {
			this.painter = painter;
			this.draw = draw;
			this.active = null;
			if ( layers.some( styled ) ) {
				this.printing = !!window.matchMedia?.( 'print' ).matches;
				this.print = event => {
					this.printing = event.type === 'beforeprint';
					this.draw();
				};
				window.addEventListener( 'beforeprint', this.print );
				window.addEventListener( 'afterprint', this.print );
			}
		}

		// The link controller supplies only eligible targets. Never alter a saved layer.
		activate( layer ) {
			const next = styled( layer ) ? layer : null;
			if ( this.painter && this.active !== next ) {
				this.active = next;
				if ( !this.printing ) { this.draw(); }
			}
		}

		appearance( layer ) {
			if ( this.printing ) { return layer; }
			if ( layer !== this.active ) {
				if ( layer.revealOnHover && layer.link ) {
					this.painter.prepareLayer( layer );
					return null;
				}
				return layer;
			}
			return { ...layer, opacity: layer.hoverOpacity ?? layer.opacity,
				fillOpacity: layer.hoverFillOpacity ?? layer.fillOpacity,
				strokeOpacity: layer.hoverStrokeOpacity ?? layer.strokeOpacity };
		}

		// The anchor supplies rotation. Paint just the local artwork, never read the page canvas.
		artwork( layer, width, height ) {
			if ( !this.painter || !layer.width || !layer.height || !width || !height ) { return null; }
			// A redraw retries every pending link. Allocate pixels only after its own decode.
			const paint = this.painter.artworkPainter( layer );
			if ( !paint ) { return null; }
			const canvas = document.createElement( 'canvas' );
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext( '2d' );
			if ( !ctx ) { return null; }
			ctx.scale( width / layer.width, height / layer.height );
			paint( ctx );
			return canvas;
		}

		dispose() {
			if ( this.print ) {
				window.removeEventListener( 'beforeprint', this.print );
				window.removeEventListener( 'afterprint', this.print );
			}
			this.active = this.painter = this.draw = null;
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.InlineAppearance = InlineAppearance;
}() );
