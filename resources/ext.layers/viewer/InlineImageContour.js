/** Build native SVG link contours once from isolated, authorized artwork. */
( function () {
	'use strict';

	const limit = 131072;

	function raster( pixels, width, height ) {
		const stride = width + 2;
		const mask = new Uint8Array( stride * ( height + 2 ) );
		for ( let y = 0, offset = 3; y < height; y++ ) {
			for ( let x = 0; x < width; x++, offset += 4 ) {
				if ( pixels[ offset ] ) { mask[ ( y + 1 ) * stride + x + 1 ] = 1; }
			}
		}
		return { mask, width, height, stride };
	}

	// Follow each pixel boundary with ink on the right. Every closed loop,
	// including the inside of a ring, contains an eastbound top edge.
	function trace( { mask, width, height, stride }, budget ) {
		const dx = [ 1, 0, -1, 0 ], dy = [ 0, 1, 0, -1 ];
		// Pixel touching the start vertex on the right of each outgoing edge.
		const right = [ 0, -1, -stride - 1, -stride ];
		let path = '';
		for ( let row = 0; row < height; row++ ) {
			for ( let col = 0; col < width; col++ ) {
				const start = ( row + 1 ) * stride + col + 1;
				if ( mask[ start ] !== 1 || mask[ start - stride ] ) { continue; }
				let x = col, y = row, dir = 0;
				path += 'M' + x + ' ' + y;
				do {
					if ( dir === 0 ) { mask[ ( y + 1 ) * stride + x + 1 ] = 2; }
					x += dx[ dir ];
					y += dy[ dir ];
					const vertex = ( y + 1 ) * stride + x + 1;
					const left = ( dir + 3 ) % 4;
					// Turn right at a diagonal contact to keep the two islands separate.
					const next = !mask[ vertex + right[ dir ] ] ? ( dir + 1 ) % 4 :
						( mask[ vertex + right[ left ] ] ? left : dir );
					if ( next !== dir ) {
						path += dx[ dir ] ? 'H' + x : 'V' + y;
						if ( path.length >= budget ) { return null; }
						dir = next;
					}
				} while ( x !== col || y !== row || dir !== 0 );
				path += 'Z';
			}
		}
		return path;
	}

	// Only simplify enclosed one- or two-pixel rectangles the fallback already covers.
	// A clear coarse pixel vetoes the entire hole. Never trim thin ink or join a crack.
	function recover( full, small, budget ) {
		const { mask, width, height, stride } = full;
		const scale = width / small.width;
		if ( !Number.isInteger( scale ) || height !== small.height * scale ) { return null; }
		// Reset the previous trace's visited edges in place.
		for ( let k = 0; k < mask.length; k++ ) {
			if ( mask[ k ] === 2 ) { mask[ k ] = 1; }
		}
		let changed = false;
		for ( let y = 1; y < height - 1; y++ ) {
			for ( let x = 1, i = ( y + 1 ) * stride + 2; x < width - 1; x++, i++ ) {
				if ( mask[ i ] || !mask[ i - 1 ] || !mask[ i - stride ] ) { continue; }
				const dx = mask[ i + 1 ] ? 0 : 1;
				const dy = mask[ i + stride ] ? 0 : 1;
				const last = i + dy * stride;
				if ( mask[ last + dx ] || !mask[ i + dx + 1 ] || !mask[ last + dx + 1 ] || !mask[ last - 1 ] ) {
					continue;
				}
				// Test both border rows including diagonal neighbours and the padded exterior.
				let sealed = true;
				for ( let j = -1; j <= dx + 1; j++ ) {
					if ( !mask[ i - stride + j ] || !mask[ last + stride + j ] ) { sealed = false; break; }
				}
				if ( !sealed ) { continue; }
				const left = 1 + Math.floor( x / scale ), right = 1 + Math.floor( ( x + dx ) / scale );
				const top = ( 1 + Math.floor( y / scale ) ) * small.stride;
				const bottom = ( 1 + Math.floor( ( y + dy ) / scale ) ) * small.stride;
				if ( small.mask[ top + left ] && small.mask[ top + right ] &&
					small.mask[ bottom + left ] && small.mask[ bottom + right ] ) {
					mask[ i ] = mask[ i + dx ] = mask[ last ] = mask[ last + dx ] = 1;
					changed = true;
				}
			}
		}
		return changed ? trace( full, budget ) : null;
	}

	function imageContour( interaction, layer, box ) {
		// Bound temporary memory and path complexity even on very large originals.
		let scale = Math.min( 1, 2048 / Math.max( box.width, box.height ),
			Math.sqrt( 1048576 / ( box.width * box.height ) ) );
		let full;
		for ( ;; ) {
			const width = Math.max( 1, Math.ceil( box.width * scale ) );
			const height = Math.max( 1, Math.ceil( box.height * scale ) );
			const artwork = interaction?.artwork( layer, width, height );
			if ( !artwork ) { return null; }
			const data = artwork.getContext( '2d' ).getImageData( 0, 0, width, height ).data;
			const grid = raster( data, width, height );
			const path = trace( grid, limit );
			if ( path !== null ) {
				// One retry using existing pixels and only the unused path budget.
				const better = full && recover( full, grid, limit - path.length );
				return better ? { width: full.width, height: full.height, path: better } : { width, height, path };
			}
			full = full || grid;
			scale /= 2;
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.imageContour = imageContour;
}() );
