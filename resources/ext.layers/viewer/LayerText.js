// Collect only runs actually painted by the authorized viewer. Never read text from a snapshot.
( function () {
	'use strict';

	const frames = new WeakMap();
	const groups = new WeakMap();

	function begin( canvas, layers ) {
		frames.set( canvas, { layers: new Map( layers.map( l => [ l.id, l ] ) ), rows: [] } );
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
	function intersects( ctx, box, value, x, y ) {
		const m = ctx.measureText( value );
		const left = Math.max( x - m.actualBoundingBoxLeft, box ? box.x : -Infinity );
		const top = Math.max( y - m.actualBoundingBoxAscent, box ? box.y : -Infinity );
		const right = Math.min( x + m.actualBoundingBoxRight, box ? box.x + box.width : Infinity );
		const bottom = Math.min( y + m.actualBoundingBoxDescent, box ? box.y + box.height : Infinity );
		if ( left >= right || top >= bottom ) { return false; }
		const { a, b, c, d, e, f } = ctx.getTransform();
		return Math.max( a * left, a * right ) + Math.max( c * top, c * bottom ) + e > 0 &&
			Math.min( a * left, a * right ) + Math.min( c * top, c * bottom ) + e < ctx.canvas.width &&
			Math.max( b * left, b * right ) + Math.max( d * top, d * bottom ) + f > 0 &&
			Math.min( b * left, b * right ) + Math.min( d * top, d * bottom ) + f < ctx.canvas.height;
	}

	function run( ctx, value, x, y, link ) {
		const row = frames.get( ctx.canvas )?.row;
		if ( !row || !value || !ctx.globalAlpha || /^(transparent|rgba\(.*,\s*0\))$/.test( ctx.fillStyle ) ) {
			return;
		}
		if ( !value.trim() || intersects( ctx, row.box, value, x, y ) ) {
			row.runs.push( { value, y, link } );
		}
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
		frame.rows.sort( ( { layer: a }, { layer: b } ) =>
			( a.y || 0 ) - ( b.y || 0 ) || sign * ( ( a.x || 0 ) - ( b.x || 0 ) ) );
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
				if ( part.link && links.some( item => item.phrase === part.link ) ) {
					text += ' ';
					continue;
				}
				text += ( last !== part.y ? ' ' : '' ) + part.value;
				last = part.y;
			}
			text = text.trim();
			if ( !text || links.some( item => !item.phrase &&
				item.anchor.getAttribute( 'aria-label' )?.includes( text ) ) ) { continue; }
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
