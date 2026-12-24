// Only omit a word if every pixel in its visible ink bounds is behind
// opaque artwork. Never infer coverage from a shape or image's bounds.
( function () {
	'use strict';

	let scratch;
	function context( canvas ) {
		scratch = scratch || document.createElement( 'canvas' );
		if ( scratch.width !== canvas.width ) { scratch.width = canvas.width; }
		if ( scratch.height !== canvas.height ) { scratch.height = canvas.height; }
		scratch.dir = canvas.dir || getComputedStyle( canvas ).direction;
		return scratch.getContext( '2d', { willReadFrequently: true } );
	}

	function opaque( ctx, box ) {
		const [ x, y, width, height ] = box;
		// Bound each read, even for very large type.
		const step = Math.max( 1, Math.floor( 65536 / width ) );
		for ( let i = 0; i < height; i += step ) {
			const pixels = ctx.getImageData( x, y + i, width, Math.min( step, height - i ) ).data;
			for ( let j = 3; j < pixels.length; j += 4 ) {
				if ( pixels[ j ] !== 255 ) { return false; }
			}
		}
		return true;
	}

	// Skip disjoint artwork before drawing or reading any pixels. Only
	// reject using known canvas coordinates. Never infer opacity here.
	function nearby( parts, layer, options ) {
		const { type, x, y, width, height, rotation, strokeWidth = 1 } = layer;
		if ( ( type !== 'rectangle' && !( type === 'image' && !options ) ) ||
			![ x, y, width, height, strokeWidth ].every( Number.isFinite ) || !width || !height ) {
			return parts;
		}
		const margin = Math.abs( strokeWidth ) + 2;
		const radius = Math.hypot( width, height ) / 2;
		const dx = ( rotation ? radius : Math.abs( width ) / 2 ) + margin;
		const dy = ( rotation ? radius : Math.abs( height ) / 2 ) + margin;
		const cx = x + width / 2, cy = y + height / 2;
		return parts.filter( ( { bounds: [ left, top, w, h ] } ) => left < cx + dx &&
			left + w > cx - dx && top < cy + dy && top + h > cy - dy );
	}

	function filter( canvas, frame ) {
		const painter = frame.painter;
		if ( !painter?.setContext || !frame.rows.length ) { return; }
		let parts = [];
		let ctx;
		// Recorded in actual paint order, including hover state and viewer scaling.
		for ( const { layer, options, row } of frame.stack ) {
			const blend = layer.blendMode || layer.blend;
			const targets = parts.length && !( layer.opacity < 1 ) && layer.type !== 'text' &&
				( !blend || blend === 'normal' || blend === 'source-over' ) ? nearby( parts, layer, options ) : [];
			if ( targets.length ) {
				if ( ( layer.type === 'image' || ( layer.type === 'customShape' && layer.svg ) ) &&
					!painter.artworkPainter?.( layer ) ) {
					if ( frame.deferred ) { return false; }
				} else {
					ctx = ctx || context( canvas );
					if ( !ctx ) { return false; }
					const prior = painter.ctx;
					ctx.save();
					try {
						ctx.beginPath();
						for ( const part of targets ) { ctx.rect( ...part.bounds ); }
						ctx.clip();
						ctx.clearRect( 0, 0, canvas.width, canvas.height );
						painter.setContext( ctx );
						// Separate masks prevent stacked translucent fills rounding up to opaque.
						painter.drawLayer( { ...layer, shadow: false }, options );
						for ( const part of targets ) {
							if ( opaque( ctx, part.bounds ) ) { part.covered = true; }
						}
						parts = parts.filter( part => !part.covered );
					} catch ( error ) {
						// Unreadable pixels cannot prove coverage.
						scratch = null;
						return false;
					} finally {
						painter.setContext( prior );
						ctx.restore();
					}
				}
			}
			if ( row ) {
				for ( const part of row.runs ) {
					if ( part.bounds ) { parts.push( part ); }
				}
			}
		}
		return true;
	}

	// Formatting can split a word into several runs. Keep the whole word
	// if any fragment is still visible.
	function line( runs ) {
		let word = '', visible = false, last, result = '', gap = '';
		function flush() {
			if ( visible ) { result += gap + word; }
			word = ''; visible = false; gap = '';
		}
		for ( const part of runs ) {
			if ( part.y !== last || !part.value.trim() ) {
				if ( word ) { flush(); }
				if ( part.y !== last ) { gap = ' '; }
				last = part.y;
			}
			if ( part.value.trim() ) {
				word += part.value;
				visible = visible || !part.covered;
			} else {
				gap += part.value;
			}
		}
		flush();
		return result.trim();
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.readerInk = { context, filter, line };
}() );
