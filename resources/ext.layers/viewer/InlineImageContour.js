/** Build native SVG link contours once from isolated, authorized artwork. */
( function () {
	'use strict';

	// Follow each pixel boundary with ink on the right. Every closed loop,
	// including the inside of a ring, contains an eastbound top edge.
	function trace( pixels, width, height ) {
		const stride = width + 2;
		const mask = new Uint8Array( stride * ( height + 2 ) );
		for ( let y = 0, offset = 3; y < height; y++ ) {
			for ( let x = 0; x < width; x++, offset += 4 ) {
				if ( pixels[ offset ] ) { mask[ ( y + 1 ) * stride + x + 1 ] = 1; }
			}
		}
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
						if ( path.length > 131072 ) { return null; }
						dir = next;
					}
				} while ( x !== col || y !== row || dir !== 0 );
				path += 'Z';
			}
		}
		return path;
	}

	function imageContour( interaction, layer, box ) {
		// Bound temporary memory and path complexity even on very large originals.
		let scale = Math.min( 1, 2048 / Math.max( box.width, box.height ),
			Math.sqrt( 1048576 / ( box.width * box.height ) ) );
		for ( ;; ) {
			const width = Math.max( 1, Math.ceil( box.width * scale ) );
			const height = Math.max( 1, Math.ceil( box.height * scale ) );
			const artwork = interaction?.artwork( layer, width, height );
			if ( !artwork ) { return null; }
			const data = artwork.getContext( '2d' ).getImageData( 0, 0, width, height ).data;
			const path = trace( data, width, height );
			if ( path !== null ) { return { width, height, path }; }
			scale /= 2;
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.imageContour = imageContour;
}() );
