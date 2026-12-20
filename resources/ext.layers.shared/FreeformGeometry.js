/**
 * Closed paths with authored vertices in layer coordinates. Reserve the middle
 * half of each edge so large radii cannot round a star into a twice-traced circle.
 */
( function () {
	'use strict';

	function bounds( points ) {
		const xs = points.map( p => p.x ), ys = points.map( p => p.y );
		const x = Math.min( ...xs ), y = Math.min( ...ys );
		return { x, y, width: Math.max( ...xs ) - x, height: Math.max( ...ys ) - y };
	}

	function center( points ) {
		const box = bounds( points );
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	}

	function rotate( point, origin, degrees ) {
		const angle = degrees * Math.PI / 180;
		const dx = point.x - origin.x, dy = point.y - origin.y;
		return {
			x: origin.x + dx * Math.cos( angle ) - dy * Math.sin( angle ),
			y: origin.y + dx * Math.sin( angle ) + dy * Math.cos( angle )
		};
	}

	function trace( ctx, layer ) {
		const points = layer.points, n = points.length;
		ctx.beginPath?.();
		ctx.moveTo( ( points[ 0 ].x + points[ n - 1 ].x ) / 2, ( points[ 0 ].y + points[ n - 1 ].y ) / 2 );
		for ( let i = 0; i < n; i++ ) {
			const p = points[ i ], prev = points[ ( i + n - 1 ) % n ], next = points[ ( i + 1 ) % n ];
			if ( layer.cornerRadius > 0 ) {
				const ax = prev.x - p.x, ay = prev.y - p.y, bx = next.x - p.x, by = next.y - p.y;
				const a = Math.hypot( ax, ay ), b = Math.hypot( bx, by );
				const cross = Math.abs( ax * by - ay * bx );
				if ( cross > 1e-10 * a * b ) {
					const angle = Math.atan2( cross, ax * bx + ay * by );
					const r = Math.min( layer.cornerRadius, Math.min( a, b ) * Math.tan( angle / 2 ) / 4 );
					ctx.arcTo( p.x, p.y, next.x, next.y, r );
					continue;
				}
			}
			ctx.lineTo( p.x, p.y );
		}
		ctx.closePath();
	}

	let scratch;
	function contains( point, layer ) {
		if ( !scratch ) {
			scratch = document.createElement( 'canvas' ).getContext( '2d' );
		}
		const p = layer.rotation ? rotate( point, center( layer.points ), -layer.rotation ) : point;
		trace( scratch, layer );
		scratch.lineJoin = 'round';
		scratch.lineWidth = layer.strokeWidth ?? 2;
		return scratch.isPointInPath( p.x, p.y, 'evenodd' ) ||
			( layer.strokeWidth !== 0 && layer.stroke !== 'none' && layer.stroke !== 'transparent' &&
				scratch.isPointInStroke( p.x, p.y ) );
	}

	// Rotation is stored about the bounds centre. After moving just one corner,
	// rebase the other points so their screen positions stay exactly where they were.
	function fromWorld( points, rotation ) {
		if ( !rotation ) {
			return points;
		}
		const origin = center( points );
		const local = points.map( p => rotate( p, origin, -rotation ) );
		const c = center( local ), target = rotate( c, origin, rotation );
		return local.map( p => ( { x: p.x + target.x - c.x, y: p.y + target.y - c.y } ) );
	}

	window.Layers = window.Layers || {};
	window.Layers.FreeformGeometry = { bounds, center, trace, rotate, contains, fromWorld };
}() );
