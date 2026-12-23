// Record the exact run positions from the canvas paint, including wrapped field values.
( function () {
	'use strict';

	const pages = new WeakMap();
	function phraseLinks( canvas, layer ) {
		return Array.from( pages.get( canvas )?.get( layer.id ) || [],
			( [ link, { rects, text } ] ) => ( { link, rects, text: text.join( '' ).replace( /\s+/g, ' ' ).trim() } ) );
	}
	phraseLinks.begin = canvas => pages.set( canvas, new Map() );
	phraseLinks.collect = ( canvas, layer, left, top ) => {
		const page = pages.get( canvas );
		if ( !page || layer.type !== 'textbox' ) {
			return;
		}
		const links = new Map();
		page.set( layer.id, links );
		return ( link, x, baseline, width, size, text, continued ) => {
			// Rotated layers paint around a local origin. Return absolute, unrotated positions.
			const x1 = Math.max( 0, x - left );
			const x2 = Math.min( layer.width, x - left + width );
			const y1 = Math.max( 0, baseline - top - size * 0.8 );
			const y2 = Math.min( layer.height, baseline - top + size * 0.2 );
			if ( x2 > x1 && y2 > y1 ) {
				if ( !links.has( link ) ) {
					links.set( link, { rects: [], text: [] } );
				}
				links.get( link ).text.push( continued ? text : ' ' + text );
				links.get( link ).rects.push( {
					x: ( layer.x || 0 ) + x1, y: ( layer.y || 0 ) + y1,
					width: x2 - x1, height: y2 - y1
				} );
			}
		};
	};
	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.phraseLinks = phraseLinks;
}() );
