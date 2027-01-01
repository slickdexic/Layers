/** Measure embedded raster work without asking the browser to decode pixels. */
( function () {
	'use strict';

	const maxEdge = 4096;
	const maxImagePixels = 16 * 1024 * 1024;
	const maxSetPixels = 64 * 1024 * 1024;
	const pngSignature = '\x89PNG\r\n\x1a\n';
	const jpegFrameMarker = /[\xc0-\xc3\xc5-\xc7\xc9-\xcb\xcd-\xcf]/;
	const svgCssAttributes = new Set( [ 'style', 'fill', 'stroke', 'filter', 'clip-path', 'mask', 'cursor', 'marker',
		'marker-start', 'marker-mid', 'marker-end', 'color-profile' ] );
	const byte = ( bytes, offset ) => bytes.charCodeAt( offset );
	const be16 = ( bytes, offset ) => byte( bytes, offset ) * 256 + byte( bytes, offset + 1 );
	const be32 = ( bytes, offset ) => be16( bytes, offset ) * 65536 + be16( bytes, offset + 2 );
	const le16 = ( bytes, offset ) => byte( bytes, offset ) + byte( bytes, offset + 1 ) * 256;
	const le24 = ( bytes, offset ) => le16( bytes, offset ) + byte( bytes, offset + 2 ) * 65536;
	const le32 = ( bytes, offset ) => le24( bytes, offset ) + byte( bytes, offset + 3 ) * 16777216;

	function canvasWork( width, height, frames = 1 ) {
		const pixels = width * height * frames;
		return width > 0 && width <= maxEdge && height > 0 && height <= maxEdge &&
			frames > 0 && pixels <= maxImagePixels ? pixels : null;
	}

	function fits( x, y, width, height, canvasWidth, canvasHeight ) {
		return width > 0 && height > 0 && x + width <= canvasWidth && y + height <= canvasHeight;
	}

	function pngWork( bytes ) {
		if ( bytes.length < 33 || !bytes.startsWith( pngSignature ) ||
			be32( bytes, 8 ) !== 13 || bytes.slice( 12, 16 ) !== 'IHDR' ) { return null; }
		const width = be32( bytes, 16 );
		const height = be32( bytes, 20 );
		if ( canvasWork( width, height ) === null ) { return null; }
		let declared = 0;
		let frames = 0;
		let hasData = false;
		let separateDefault = false;
		for ( let offset = 33; offset + 12 <= bytes.length; ) {
			const length = be32( bytes, offset );
			const type = bytes.slice( offset + 4, offset + 8 );
			const start = offset + 8;
			offset += 12 + length;
			if ( offset > bytes.length || type === 'IHDR' ) { return null; }
			if ( type === 'acTL' ) {
				if ( hasData || declared || length !== 8 ) { return null; }
				declared = be32( bytes, start );
				if ( canvasWork( width, height, declared ) === null ) { return null; }
			} else if ( type === 'fcTL' ) {
				if ( !declared || length !== 26 || ++frames > declared ||
					!fits( be32( bytes, start + 12 ), be32( bytes, start + 16 ),
						be32( bytes, start + 4 ), be32( bytes, start + 8 ), width, height ) ) { return null; }
			} else if ( type === 'IDAT' && !hasData ) {
				hasData = true;
				separateDefault = frames === 0;
			} else if ( type === 'IEND' ) {
				return hasData && length === 0 && frames === declared ?
					canvasWork( width, height, declared ? frames + Number( separateDefault ) : 1 ) : null;
			}
		}
		return null;
	}

	function jpegWork( bytes ) {
		if ( !bytes.startsWith( '\xff\xd8' ) ) { return null; }
		for ( let offset = 2; offset + 4 <= bytes.length; ) {
			if ( byte( bytes, offset++ ) !== 255 ) { return null; }
			while ( byte( bytes, offset ) === 255 ) { offset++; }
			const marker = bytes[ offset++ ];
			const length = be16( bytes, offset );
			if ( !( length >= 2 && offset + length <= bytes.length ) ||
				marker === '\xda' || marker === '\xd9' ) { return null; }
			if ( jpegFrameMarker.test( marker ) ) {
				return length >= 8 ? canvasWork( be16( bytes, offset + 5 ), be16( bytes, offset + 3 ) ) : null;
			}
			offset += length;
		}
		return null;
	}

	function gifTableSize( flags ) {
		return ( flags & 128 ) ? 3 * ( 2 ** ( ( flags & 7 ) + 1 ) ) : 0;
	}

	function gifWork( bytes ) {
		if ( bytes.length < 13 || !/^GIF8[79]a/.test( bytes ) ) { return null; }
		const width = le16( bytes, 6 );
		const height = le16( bytes, 8 );
		if ( canvasWork( width, height ) === null ) { return null; }
		let frames = 0;
		let offset = 13 + gifTableSize( byte( bytes, 10 ) );
		while ( offset < bytes.length ) {
			const block = byte( bytes, offset++ );
			if ( block === 59 ) { return canvasWork( width, height, frames ); }
			if ( block === 44 ) {
				if ( !fits( le16( bytes, offset ), le16( bytes, offset + 2 ),
					le16( bytes, offset + 4 ), le16( bytes, offset + 6 ), width, height ) ||
					canvasWork( width, height, ++frames ) === null ) { return null; }
				offset += 10 + gifTableSize( byte( bytes, offset + 8 ) );
			} else if ( block === 33 ) {
				offset++; // Extension label, followed by the same sub-block framing.
			} else {
				return null;
			}
			while ( offset < bytes.length ) {
				const size = byte( bytes, offset++ );
				if ( size === 0 ) { break; }
				offset += size;
			}
		}
		return null;
	}

	function webpCodedSize( bytes, type, start, length ) {
		if ( type === 'VP8 ' && length >= 10 && bytes.slice( start + 3, start + 6 ) === '\x9d\x01\x2a' ) {
			return [ le16( bytes, start + 6 ) & 16383, le16( bytes, start + 8 ) & 16383 ];
		}
		if ( type === 'VP8L' && length >= 5 && byte( bytes, start ) === 47 ) {
			const info = le32( bytes, start + 1 );
			return [ ( info & 16383 ) + 1, ( ( info >>> 14 ) & 16383 ) + 1 ];
		}
		return [];
	}

	function webpFrameMatches( bytes, start, end, width, height ) {
		for ( let offset = start; offset + 8 <= end; ) {
			const type = bytes.slice( offset, offset + 4 );
			const length = le32( bytes, offset + 4 );
			const data = offset + 8;
			offset = data + length + ( length % 2 );
			if ( offset > end ) { return false; }
			if ( type === 'VP8 ' || type === 'VP8L' ) {
				const [ codedWidth, codedHeight ] = webpCodedSize( bytes, type, data, length );
				return codedWidth === width && codedHeight === height && offset === end;
			}
			if ( type !== 'ALPH' ) { return false; }
		}
		return false;
	}

	function webpWork( bytes ) {
		if ( !bytes.startsWith( 'RIFF' ) || bytes.slice( 8, 12 ) !== 'WEBP' ) { return null; }
		const end = 8 + le32( bytes, 4 );
		if ( end > bytes.length ) { return null; }
		let width;
		let height;
		let animated = false;
		let frames = 0;
		for ( let offset = 12; offset + 8 <= end; ) {
			const type = bytes.slice( offset, offset + 4 );
			const length = le32( bytes, offset + 4 );
			const start = offset + 8;
			offset = start + length + ( length % 2 );
			if ( offset > end ) { return null; }
			if ( type === 'VP8X' ) {
				if ( start !== 20 || length !== 10 ) { return null; }
				width = le24( bytes, start + 4 ) + 1;
				height = le24( bytes, start + 7 ) + 1;
				animated = !!( byte( bytes, start ) & 2 );
				if ( canvasWork( width, height ) === null ) { return null; }
			} else if ( type === 'ANMF' ) {
				const fw = le24( bytes, start + 6 ) + 1;
				const fh = le24( bytes, start + 9 ) + 1;
				if ( !animated || length < 16 ||
					!fits( 2 * le24( bytes, start ), 2 * le24( bytes, start + 3 ), fw, fh, width, height ) ||
					canvasWork( width, height, ++frames ) === null ||
					!webpFrameMatches( bytes, start + 16, start + length, fw, fh ) ) { return null; }
			} else if ( type === 'VP8 ' || type === 'VP8L' ) {
				const [ codedWidth, codedHeight ] = webpCodedSize( bytes, type, start, length );
				return !animated && ( !width || ( width === codedWidth && height === codedHeight ) ) ?
					canvasWork( codedWidth, codedHeight ) : null;
			}
		}
		return animated ? canvasWork( width, height, frames ) : null;
	}

	const formats = { png: pngWork, jpeg: jpegWork, gif: gifWork, webp: webpWork };

	function imageWork( source ) {
		const header = typeof source === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/i.exec( source );
		if ( !header ) { return null; }
		try {
			return formats[ header[ 1 ].toLowerCase() ]( atob( source.slice( header[ 0 ].length ) ) );
		} catch ( error ) {
			return null;
		}
	}

	function decodeCss( value ) {
		return value.replace( /\/\*[\s\S]*?\*\//g, '' ).replace( /\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?|([\s\S]))/gi,
			( match, hex, char ) => {
				if ( !hex ) { return /[\r\n\f]/.test( char ) ? '' : char; }
				const point = parseInt( hex, 16 );
				return point > 0 && point <= 0x10ffff && ( point < 0xd800 || point > 0xdfff ) ? String.fromCodePoint( point ) : '\uFFFD';
			} );
	}

	function safeSvgCss( value, decode = true ) {
		const css = decode ? decodeCss( value ) : value;
		return !/url\s*\(|@import\b/i.test( css.replace( /url\(\s*(?:"#[^"\r\n]*"|'#[^'\r\n]*'|#[^\s)]+)\s*\)/gi, '' ) );
	}

	function svgWork( markup ) {
		if ( /<!DOCTYPE|<!ENTITY|<\?/i.test( markup ) ) { return null; }
		// Ordinary vector shapes need no XML parse when there is no resource syntax to inspect.
		if ( !/\b(?:href|src|xml:base)\s*=|<[^>]*\b(?:style|animate|set)\b|[&\\]|\/\*|url\s*\(|@import/i.test( markup ) ) { return 0; }
		const document = new DOMParser().parseFromString( markup, 'image/svg+xml' );
		if ( document.documentElement.localName !== 'svg' || document.querySelector( 'parsererror' ) ) { return null; }
		let work = 0;
		for ( const element of document.querySelectorAll( '*' ) ) {
			const type = element.localName.toLowerCase();
			if ( type === 'style' && !safeSvgCss( element.textContent ) ) { return null; }
			for ( const attribute of element.attributes ) {
				const name = attribute.localName.toLowerCase();
				const value = attribute.value.trim();
				if ( name === 'base' && attribute.namespaceURI === 'http://www.w3.org/XML/1998/namespace' ) {
					return null;
				} else if ( name === 'href' || name === 'src' ) {
					if ( !value || value.startsWith( '#' ) ) { continue; }
					const pixels = imageWork( value );
					if ( pixels === null || ( work += pixels ) > maxSetPixels ) { return null; }
				} else if ( svgCssAttributes.has( name ) && !safeSvgCss( value ) ) {
					return null;
				} else if ( name === 'attributename' && ( type === 'animate' || type === 'set' ) ) {
					const property = value.split( ':' ).pop().toLowerCase();
					if ( svgCssAttributes.has( property ) || [ 'href', 'src', 'base' ].includes( property ) ) { return null; }
				}
			}
		}
		return work;
	}

	/** Reuse metadata for repeated local sources, charging each layer occurrence. */
	class SceneBudget {
		constructor() {
			this.images = new Map();
			this.shapes = new Map();
			this.refused = new Map();
		}

		setLayers( layers ) {
			const previous = { images: this.images, shapes: this.shapes };
			this.images = new Map();
			this.shapes = new Map();
			this.refused.clear();
			let pixels = 0;
			for ( const layer of layers ) {
				const image = layer?.type === 'image' && !layer.wikiImage;
				const source = image ? layer.src : layer?.type === 'customShape' && layer.svg;
				if ( !source ) { continue; }
				const kind = image ? 'images' : 'shapes';
				const cache = this[ kind ];
				if ( !cache.has( source ) ) {
					cache.set( source, previous[ kind ].has( source ) ? previous[ kind ].get( source ) :
						( image ? imageWork( source ) : svgWork( source ) ) );
				}
				const work = cache.get( source );
				if ( work === null || pixels + work > maxSetPixels ) {
					const key = layer.id ?? layer;
					if ( !this.refused.has( key ) ) { this.refused.set( key, new Set() ); }
					this.refused.get( key ).add( source );
				} else {
					pixels += work;
				}
			}
			return this.refused.size === 0;
		}

		allows( layer, source ) {
			return !this.refused.get( layer.id ?? layer )?.has( source );
		}

		image( source ) {
			return this.images.has( source ) ? this.images.get( source ) : imageWork( source );
		}

		shape( source ) {
			return this.shapes.has( source ) ? this.shapes.get( source ) : svgWork( source );
		}
	}

	function admitsNewLayers( saved, added ) {
		const budget = new SceneBudget();
		budget.setLayers( [ ...saved, ...added ] );
		return added.every( layer => {
			const source = layer.type === 'image' ? layer.src : layer.svg;
			return !source || budget.allows( layer, source );
		} );
	}

	const limits = { imageWork, svgWork, safeSvgCss, svgCssAttributes, SceneBudget, admitsNewLayers };
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.RasterImageLimits = limits;
	}
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = limits;
	}
}() );
