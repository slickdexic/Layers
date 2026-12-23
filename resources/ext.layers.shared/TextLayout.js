// Canvas treats each fillText as a new bidi paragraph. Resolve the line first,
// then reuse the same physical positions for ink, decorations and link hits.
( function () {
	'use strict';

	const rtl = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
	const latin = /[A-Za-z\u00c0-\u02af]/;

	const quantity = /\b[0-9]+(?:[.,][0-9]+)?(?=\s+°?[A-Za-z])/g;

	// Anchor a number followed by a Latin unit as a left-to-right sequence
	// even immediately after Arabic. The mark is for shaping only.
	function shape( text ) {
		return rtl.test( text ) ? text.replace( quantity, '\u200e$&' ) : text;
	}

	const positions = new WeakMap();

	function direction( ctx ) {
		const dir = ctx.direction;
		return dir === 'inherit' ? ctx.canvas.dir || getComputedStyle( ctx.canvas ).direction : dir;
	}

	// Use the browser's Unicode bidi layout for visual order only. The canvas
	// remains authoritative for font metrics, scale and wrapping. Never
	// modify the saved text or mount an accessible copy of an unfinished paint.
	function visualOrder( pieces, text, dir, source, start ) {
		if ( !rtl.test( text ) || !globalThis.document?.body ) { return pieces; }
		// Cache only permutations for unchanged rich lines, scoped to the
		// source runs. Font metrics and hit rectangles are always fresh.
		const cache = source && positions.get( source );
		const prior = cache?.get( start );
		if ( prior && prior.dir === dir && prior.words.length === pieces.length &&
			pieces.every( ( piece, i ) => piece.text === prior.words[ i ] ) ) {
			return prior.order.map( i => pieces[ i ] );
		}
		const range = document.createRange();
		if ( !range.getBoundingClientRect ) { return pieces; }
		const host = document.createElement( 'span' );
		host.setAttribute( 'aria-hidden', 'true' );
		host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;contain:strict';
		const line = document.createElement( 'span' );
		line.style.cssText = 'all:initial;display:block;white-space:pre;font:16px monospace;visibility:hidden';
		line.style.direction = dir;
		const shaped = shape( text );
		const node = document.createTextNode( shaped );
		line.appendChild( node );
		host.attachShadow( { mode: 'closed' } ).appendChild( line );
		document.body.appendChild( host );
		try {
			const edges = [];
			let index = 0;
			for ( const piece of pieces ) {
				range.setStart( node, index );
				for ( let i = 0; i < piece.text.length; i++ ) {
					if ( shaped[ index ] === '\u200e' && piece.text[ i ] !== '\u200e' ) { index++; }
					index++;
				}
				range.setEnd( node, index );
				edges.push( range.getBoundingClientRect().left );
			}
			const order = pieces.map( ( piece, i ) => i ).sort( ( a, b ) => edges[ a ] - edges[ b ] );
			if ( source ) {
				const lines = cache || new Map();
				if ( lines.size >= 128 ) { lines.clear(); }
				lines.set( start, { dir, words: pieces.map( piece => piece.text ), order } );
				positions.set( source, lines );
			}
			return order.map( i => pieces[ i ] );
		} finally {
			host.remove();
		}
	}

	function line( ctx, parts, source, start, split = false ) {
		const text = parts.map( p => p.text ).join( '' );
		const bidi = rtl.test( text );
		const dir = direction( ctx );
		if ( !split && !bidi ) {
			return dir === 'rtl' && latin.test( text ) ?
				parts.map( p => ( { ...p, direction: 'ltr' } ) ) : parts;
		}
		const pieces = [];
		const font = ctx.font;
		for ( const part of parts ) {
			if ( part.font ) { ctx.font = part.font; }
			// Keep shaping within each word and keep all whitespace, including
			// the space on either side of a styled field or linked phrase.
			// Terminal punctuation can belong to a different directional run.
			const words = bidi ? part.text.match( /\s+|[.,!?;:…]+|[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]+|[^\s.,!?;:…\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]+/g ) :
				part.text.match( /\s+|\S+/g );
			for ( const [ i, word ] of ( words || [] ).entries() ) {
				pieces.push( { ...part, continued: i > 0, text: word, width: ctx.measureText( word ).width,
					direction: rtl.test( word ) ? 'rtl' : /[0-9]/.test( word ) || latin.test( word ) ? 'ltr' : dir } );
			}
		}
		ctx.font = font;
		let offset = 0;
		for ( const piece of visualOrder( pieces, text, dir, source, start ) ) {
			piece.offset = offset;
			offset += piece.width;
		}
		// Retain logical order for the reader, including repeats.
		return pieces;
	}

	globalThis.Layers = globalThis.Layers || {};
	globalThis.Layers.TextLayout = {
		line,
		words: ( ctx, text ) => line( ctx, [ { text } ], null, 0, true ),
		shape,
		quantities: text => rtl.test( text ) ? Array.from( text.matchAll( quantity ) ) : [],
		latinOnly: text => latin.test( text ) && !rtl.test( text )
	};
}() );
