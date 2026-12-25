// Collect only runs actually painted by the authorized viewer. Never read text from a snapshot.
( function () {
	'use strict';

	const frames = new WeakMap();
	const groups = new WeakMap();

	function begin( canvas, layers, order, painter, deferred = false, print = null ) {
		frames.set( canvas, { order, painter, deferred, print, stack: [], layers: new Map( layers.map( l => [ l.id, l ] ) ), rows: [] } );
	}

	function select( canvas, layer, options ) {
		const frame = frames.get( canvas );
		if ( !frame ) { return; }
		frame.row = null;
		const seen = new Set();
		let current = layer;
		while ( current ) {
			if ( seen.has( current ) || current.hoverOnly ||
				[ false, 'false', 0, '0' ].includes( current.visible ) || Number( current.opacity ) === 0 ) {
				return;
			}
			if ( !current.parentGroup ) {
				const entry = { layer, options };
				frame.stack.push( entry );
				if ( ![ 'text', 'textbox', 'callout' ].includes( layer.type ) ) { return; }
				frame.row = { layer, runs: [] };
				entry.row = frame.row;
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
	function coverage( ctx, box, m, x, y, part ) {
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
		if ( part ) {
			const x0 = Math.max( 0, Math.floor( dx + w - width ) );
			const y0 = Math.max( 0, Math.floor( dy + h - height ) );
			const x1 = Math.min( w * 2, Math.ceil( dx + w + width ) );
			const y1 = Math.min( h * 2, Math.ceil( dy + h + height ) );
			if ( x1 > x0 && y1 > y0 ) { part.bounds = [ x0, y0, x1 - x0, y1 - y0 ]; }
		}
		return Math.abs( dx ) + width <= w && Math.abs( dy ) + height <= h &&
			left === x - m.actualBoundingBoxLeft && right === x + m.actualBoundingBoxRight &&
			top === y - m.actualBoundingBoxAscent && bottom === y + m.actualBoundingBoxDescent ? 2 : 1;
	}

	function visibleText( ctx, box, value, x, y, parts, anchor ) {
		const m = ctx.measureText( value );
		const visible = coverage( ctx, box, m, x, y, anchor );
		if ( !visible ) { return ''; }
		if ( !parts && ( visible === 2 || !/\S\s+\S/.test( value ) ) ) { return value; }
		if ( !/\s/.test( value ) ) {
			const part = { value, y };
			coverage( ctx, box, m, x, y, part );
			parts.push( part );
			return value;
		}
		const left = x - ( ctx.textAlign === 'center' ? m.width / 2 : ctx.textAlign === 'right' ? m.width : 0 );
		ctx.save();
		try {
			ctx.textAlign = 'left';
			const words = globalThis.Layers.TextLayout.words( ctx, value );
			return words.filter( word => {
				const part = { value: word.text, y };
				if ( word.text.trim() && !coverage( ctx, box, ctx.measureText( word.text ),
					left + word.offset, y, part ) ) { return false; }
				parts?.push( part );
				return true;
			} ).map( word => word.text ).join( '' );
		} finally {
			ctx.restore();
		}
	}

	function run( ctx, value, x, y, link ) {
		const frame = frames.get( ctx.canvas );
		const row = frame?.row;
		if ( !row ) { return value; }
		if ( !value || !ctx.globalAlpha || /^(transparent|rgba\(.*,\s*0\))$/.test( ctx.fillStyle ) ) {
			return '';
		}
		if ( frame.painter?.setContext && frame.layers.size > 1 && value.trim() ) {
			const start = row.runs.length;
			const text = visibleText( ctx, row.box, value, x, y, row.runs );
			if ( link || frame.print?.collect ) {
				const words = row.runs.slice( start ).filter( part => part.value.trim() );
				if ( link ) {
					for ( const word of words ) { word.link = link; }
				}
				if ( frame.print?.collect && words.length ) {
					frame.print.collect.push( { layer: row.layer, value, x, y, font: ctx.font, words } );
				}
			}
			return text;
		}
		const part = { value, y };
		if ( value.trim() ) { part.value = visibleText( ctx, row.box, value, x, y, null, part ); }
		if ( part.value ) { row.runs.push( part ); }
		return part.value;
	}

	// A browser can record even an invisible fillText in its print PDF.
	// Match only this synchronous print pass, with the exact layout from the probe.
	function skipPrint( ctx, value, x, y, stroke = false ) {
		const frame = frames.get( ctx.canvas );
		if ( !frame?.print?.omit ) { return false; }
		const color = stroke ? ctx.strokeStyle : ctx.fillStyle;
		if ( ctx.globalAlpha === 0 || /^(transparent|rgba\(.*,\s*0\))$/.test( color ) ) { return true; }
		if ( stroke ) { return false; }
		const layer = frame.row?.layer;
		return !!layer && !layer.shadow && !layer.textShadow && !layer.textStrokeWidth &&
			frame.print.omit.some( call => call.layer === layer && call.value === value &&
				call.x === x && call.y === y && call.font === ctx.font );
	}

	function printPlan( canvas ) {
		const frame = frames.get( canvas );
		frames.delete( canvas );
		if ( window.Layers.Viewer.readerInk.filter( canvas, frame ) !== true ) { return []; }
		return frame.print.collect.filter( call => call.words.every( word => word.covered ) );
	}

	function clear( canvas ) {
		frames.delete( canvas );
		groups.get( canvas )?.remove();
		groups.delete( canvas );
	}

	// Keep a real space at each wrap so Find can match across lines.
	// A block per line would split the search phrase in Chromium.
	function positionText( line, runs, height, ink ) {
		const visible = part => part.bounds && !part.covered;
		const center = box => ( box[ 1 ] + box[ 3 ] / 2 ) * 100 / height;
		const first = runs.find( visible );
		if ( !first ) { return; }
		let previous = center( first.bounds );
		line.style.top = previous + '%';
		if ( !runs.some( part => part.y !== first.y ) ) { return; }

		const wrap = document.createDocumentFragment();
		let start = 0;
		for ( let i = 1; i <= runs.length; i++ ) {
			if ( i < runs.length && runs[ i ].y === runs[ start ].y ) { continue; }
			const row = runs.slice( start, i );
			start = i;
			const anchor = row.find( visible );
			if ( !anchor ) { continue; }
			const next = center( anchor.bounds );
			const span = document.createElement( 'span' );
			if ( wrap.firstChild ) {
				if ( next <= previous ) { return; }
				span.style.setProperty( '--layers-line-gap', ( next - previous ) + 'cqh' );
				wrap.append( ' ' );
			}
			span.textContent = ink.line( row );
			wrap.appendChild( span );
			previous = next;
		}
		// Use the original text if spacing or coverage differs at a wrap.
		if ( wrap.childElementCount > 1 && wrap.textContent === line.textContent ) {
			line.className = 'layers-reader-wrapped';
			line.replaceChildren( wrap );
		}
	}

	function finish( source, items, canvas = source ) {
		const frame = frames.get( source );
		frames.delete( source );
		if ( !frame || !canvas.parentElement ) { clear( canvas ); return; }
		const ink = window.Layers.Viewer.readerInk;
		if ( ink?.filter( canvas, frame ) === false && frame.deferred ) { clear( canvas ); return; }
		const direction = canvas.dir || getComputedStyle( canvas ).direction;
		const sign = direction === 'rtl' ? -1 : 1;
		const order = new Map( ( frame.order || [] ).map( ( id, index ) => [ id, index ] ) );
		const rank = layer => order.get( layer.id ) ?? order.size;
		frame.rows.sort( ( { layer: a }, { layer: b } ) =>
			rank( a ) - rank( b ) || ( a.y || 0 ) - ( b.y || 0 ) || sign * ( ( a.x || 0 ) - ( b.x || 0 ) ) );
		const group = document.createElement( 'span' );
		group.className = 'layers-reader-text';
		const slide = canvas.closest( '.layers-bound-slide' );
		if ( slide ) { group.classList.add( 'layers-reader-text--slide' ); }
		group.dir = direction;
		group.setAttribute( 'role', 'group' );
		group.setAttribute( 'aria-label', mw.msg( 'layers-reader-text' ) );
		for ( const { layer, runs } of frame.rows ) {
			if ( !runs.length ) { continue; }
			const links = Array.isArray( items ) ? items.filter( item =>
				item.layer.id === layer.id && !item.anchor.hidden ) : [];
			// Link placement is refreshed before each paint. Suppress only
			// links whose complete text is proven behind opaque artwork.
			for ( const item of links ) {
				if ( item.layer.hoverOnly || item.layer.revealOnHover ||
					( !item.phrase && layer.type !== 'text' ) ) { continue; }
				const words = runs.filter( part => part.value.trim() &&
					( !item.phrase || item.phrase === part.link ) );
				if ( words.length && words.every( word => word.covered ) ) {
					item.anchor.hidden = true;
				}
			}
			const text = ink.line( runs );
			if ( !text || links.some( item => !item.phrase &&
				item.anchor.getAttribute( 'aria-label' )?.split( ' — ' )[ 0 ] === text ) ) { continue; }
			const line = document.createElement( 'span' );
			line.textContent = text;
			if ( slide && source.height ) {
				positionText( line, runs, source.height, ink );
			}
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
	window.Layers.Viewer.layerText = { begin, select, clip, run, finish, clear, printPlan, skipPrint };
}() );
