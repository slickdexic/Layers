// Collect only runs actually painted by the authorized viewer. Never read text from a snapshot.
( function () {
	'use strict';

	const frames = new WeakMap();
	const groups = new WeakMap();

	function begin( canvas, layers, order ) {
		frames.set( canvas, { order, layers: new Map( layers.map( l => [ l.id, l ] ) ), rows: [] } );
	}

	function select( canvas, layer ) {
		const frame = frames.get( canvas );
		if ( !frame ) { return; }
		frame.row = null;
		if ( ![ 'text', 'textbox', 'callout' ].includes( layer.type ) ) { return; }
		const seen = new Set();
		let current = layer;
		while ( current ) {
			if ( seen.has( current ) || current.hoverOnly ||
				[ false, 'false', 0, '0' ].includes( current.visible ) || Number( current.opacity ) === 0 ) {
				return;
			}
			if ( !current.parentGroup ) {
				frame.row = { layer, runs: [] };
				frame.rows.push( frame.row );
				return;
			}
			seen.add( current );
			current = frame.layers.get( current.parentGroup );
		}
	}

	function clip( canvas, x, y, width, height ) {
		const row = frames.get( canvas )?.row;
		if ( row ) { row.box = { x, y, width, height }; }
	}

	// Canvas clipping and transforms do not affect measureText. Check the ink in
	// local box coordinates first, then its transformed extent on the surface.
	// Classify an ink rectangle as outside, crossing or inside the viewport.
	function coverage( ctx, box, m, x, y ) {
		const left = Math.max( x - m.actualBoundingBoxLeft, box ? box.x : -Infinity );
		const top = Math.max( y - m.actualBoundingBoxAscent, box ? box.y : -Infinity );
		const right = Math.min( x + m.actualBoundingBoxRight, box ? box.x + box.width : Infinity );
		const bottom = Math.min( y + m.actualBoundingBoxDescent, box ? box.y + box.height : Infinity );
		if ( !( left < right && top < bottom ) ) { return 0; }
		const { a, b, c, d, e, f } = ctx.getTransform();
		const w = ctx.canvas.width / 2, h = ctx.canvas.height / 2;
		const dx = a * ( left + right ) / 2 + c * ( top + bottom ) / 2 + e - w;
		const dy = b * ( left + right ) / 2 + d * ( top + bottom ) / 2 + f - h;
		const rx = ( right - left ) / 2, ry = ( bottom - top ) / 2;
		const width = Math.abs( a ) * rx + Math.abs( c ) * ry;
		const height = Math.abs( b ) * rx + Math.abs( d ) * ry;
		// Test both rectangles' axes so a rotated corner cannot create a false hit.
		const det = Math.abs( a * d - b * c );
		if ( !det || Math.abs( dx ) >= w + width || Math.abs( dy ) >= h + height ||
			Math.abs( d * dx - c * dy ) >= Math.abs( d ) * w + Math.abs( c ) * h + det * rx ||
			Math.abs( a * dy - b * dx ) >= Math.abs( a ) * h + Math.abs( b ) * w + det * ry ) {
			return 0;
		}
		return Math.abs( dx ) + width <= w && Math.abs( dy ) + height <= h &&
			left === x - m.actualBoundingBoxLeft && right === x + m.actualBoundingBoxRight &&
			top === y - m.actualBoundingBoxAscent && bottom === y + m.actualBoundingBoxDescent ? 2 : 1;
	}

	function visibleText( ctx, box, value, x, y ) {
		const m = ctx.measureText( value );
		const visible = coverage( ctx, box, m, x, y );
		if ( !visible ) { return ''; }
		if ( visible === 2 || !/\S\s+\S/.test( value ) ) { return value; }

		// Only edge-crossing runs need per-word measurements. Keep partially visible words.
		const left = x - ( ctx.textAlign === 'center' ? m.width / 2 : ctx.textAlign === 'right' ? m.width : 0 );
		ctx.save();
		try {
			ctx.textAlign = 'left';
			const words = globalThis.Layers.TextLayout.words( ctx, value );
			return words.filter( word => !word.text.trim() ||
				coverage( ctx, box, ctx.measureText( word.text ), left + word.offset, y ) )
				.map( word => word.text ).join( '' );
		} finally {
			ctx.restore();
		}
	}

	function run( ctx, value, x, y ) {
		const row = frames.get( ctx.canvas )?.row;
		if ( !row ) { return value; }
		if ( !value || !ctx.globalAlpha || /^(transparent|rgba\(.*,\s*0\))$/.test( ctx.fillStyle ) ) {
			return '';
		}
		const text = value.trim() ? visibleText( ctx, row.box, value, x, y ) : value;
		if ( text ) { row.runs.push( { value: text, y } ); }
		return text;
	}

	function clear( canvas ) {
		frames.delete( canvas );
		groups.get( canvas )?.remove();
		groups.delete( canvas );
	}

	function finish( canvas, items ) {
		const frame = frames.get( canvas );
		if ( !frame || !canvas.parentElement ) { clear( canvas ); return; }
		frames.delete( canvas );
		const direction = canvas.dir || getComputedStyle( canvas ).direction;
		const sign = direction === 'rtl' ? -1 : 1;
		const order = new Map( ( frame.order || [] ).map( ( id, index ) => [ id, index ] ) );
		const rank = layer => order.get( layer.id ) ?? order.size;
		frame.rows.sort( ( { layer: a }, { layer: b } ) =>
			rank( a ) - rank( b ) || ( a.y || 0 ) - ( b.y || 0 ) || sign * ( ( a.x || 0 ) - ( b.x || 0 ) ) );
		const group = document.createElement( 'span' );
		group.className = 'layers-reader-text';
		group.dir = direction;
		group.setAttribute( 'role', 'group' );
		group.setAttribute( 'aria-label', mw.msg( 'layers-reader-text' ) );
		for ( const { layer, runs } of frame.rows ) {
			if ( !runs.length ) { continue; }
			const links = Array.isArray( items ) ? items.filter( item =>
				item.layer.id === layer.id && !item.anchor.hidden ) : [];
			let text = '', last;
			for ( const part of runs ) {
				// Keep the entire instruction here. A phrase link remains its own focusable action.
				text += ( last !== part.y ? ' ' : '' ) + part.value;
				last = part.y;
			}
			text = text.trim();
			if ( !text || links.some( item => !item.phrase &&
				item.anchor.getAttribute( 'aria-label' )?.split( ' — ' )[ 0 ] === text ) ) { continue; }
			const line = document.createElement( 'span' );
			line.textContent = text;
			group.appendChild( line );
		}
		if ( !group.childElementCount ) { clear( canvas ); return; }
		// Avoid moving the reading cursor on font, hover and image repaints.
		const prior = groups.get( canvas );
		if ( prior?.parentNode && prior.isEqualNode( group ) ) { return; }
		prior?.remove();
		( canvas.closest( 'a' ) || canvas ).after( group );
		groups.set( canvas, group );
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.layerText = { begin, select, clip, run, finish, clear };
}() );
