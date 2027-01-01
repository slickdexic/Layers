/** Native links for authorized inline revisions only. */
( function () {
	'use strict';

	// The server resolves wiki titles, sections, missing pages, target and rel under the wiki's policy.
	// Never substitute a raw saved layer value for a missing or rejected resolution.
	function resolved( entry ) {
		if ( !entry || typeof entry.id !== 'string' || typeof entry.href !== 'string' ||
			!entry.href.trim() || /[\s\\]/u.test( entry.href ) ) {
			return false;
		}
		try {
			const url = new URL( entry.href, window.location.href );
			if ( !entry.external ) {
				return url.origin === window.location.origin && [ 'http:', 'https:' ].includes( url.protocol );
			}
			const policy = mw.config.get( 'wgUrlProtocols' );
			return typeof policy === 'string' && !!policy &&
				new RegExp( '^(?:' + policy + ')', 'i' ).test( entry.href ) &&
				![ 'javascript:', 'data:', 'blob:', 'file:', 'vbscript:' ].includes( url.protocol ) &&
				( !!url.hostname || url.protocol === 'mailto:' );
		} catch ( error ) {
			return false;
		}
	}

	function visible( layer, layers ) {
		const seen = new Set();
		while ( layer ) {
			if ( seen.has( layer.id ) || layer.visible === false || layer.visible === 0 || layer.opacity === 0 ) {
				return false;
			}
			if ( !layer.parentGroup ) {
				return true;
			}
			seen.add( layer.id );
			layer = layers.get( layer.parentGroup );
		}
		return false;
	}

	// Use the displayed text, baseline and font metrics, including mixed-format runs.
	function textBox( ctx, layer ) {
		const renderer = window.Layers.TextRenderer;
		const scale = { sx: 1, sy: 1, avg: 1 };
		const field = renderer.fieldFont( layer, scale );
		const size = field?.fontSize || Math.max( 1, Math.round( layer.fontSize || 16 ) );
		ctx.save();
		try {
			ctx.font = field?.font || size + 'px ' + ( layer.fontFamily || 'Arial' );
			const line = renderer.fieldLine( ctx, layer, scale ) || ctx.measureText( layer.text || '' );
			const align = layer.textAlign === 'right' ? 1 : ( layer.textAlign === 'center' ? 0.5 : 0 );
			const height = Math.max( size, ( line.actualBoundingBoxAscent || 0 ) + ( line.actualBoundingBoxDescent || 0 ) );
			return { x: ( layer.x || 0 ) - line.width * align, y: ( layer.y || 0 ) - size / 4 - height / 2,
				width: line.width, height };
		} finally {
			ctx.restore();
		}
	}

	// Capture the same path commands that paint the polygon. arcTo uses two tangent
	// points around the corner, whereas SVG A expects the second tangent and sweep.
	class Outline {
		beginPath() { this.d = ''; }
		moveTo( x, y ) { this.d += 'M' + x + ' ' + y; this.x = x; this.y = y; }
		lineTo( x, y ) { this.d += 'L' + x + ' ' + y; this.x = x; this.y = y; }
		closePath() { this.d += 'Z'; }
		arcTo( x, y, nextX, nextY, radius ) {
			const ax = this.x - x, ay = this.y - y, bx = nextX - x, by = nextY - y;
			const a = Math.hypot( ax, ay ), b = Math.hypot( bx, by );
			const cross = ax * by - ay * bx;
			if ( !radius || !a || !b || Math.abs( cross ) <= 1e-12 * a * b ) {
				this.lineTo( x, y );
				return;
			}
			const angle = Math.atan2( Math.abs( cross ), ax * bx + ay * by );
			const offset = radius / Math.tan( angle / 2 );
			this.lineTo( x + ax * offset / a, y + ay * offset / a );
			this.x = x + bx * offset / b;
			this.y = y + by * offset / b;
			this.d += 'A' + radius + ' ' + radius + ' 0 0 ' + ( cross < 0 ? 1 : 0 ) + ' ' + this.x + ' ' + this.y;
		}
	}

	// The two shaft edges run in opposite directions. Average their actual
	// attachment points, including the inset of chevron and double heads.
	class ArrowOutline extends Outline {
		quadraticCurveTo( cx, cy, x, y ) {
			this.d += 'Q' + cx + ' ' + cy + ' ' + x + ' ' + y;
			if ( !this.edge ) {
				this.edge = [ this.x, this.y, cx, cy, x, y ];
			} else {
				const reverse = [ x, y, cx, cy, this.x, this.y ];
				const [ ax, ay, mx, my, bx, by ] = this.edge.map( ( v, i ) => ( v + reverse[ i ] ) / 2 );
				this.axis = 'L' + ax + ' ' + ay + 'Q' + mx + ' ' + my + ' ' + bx + ' ' + by;
			}
			this.x = x;
			this.y = y;
		}
	}

	function arrowBox( layer ) {
		const trace = new ArrowOutline();
		const renderer = new window.Layers.ArrowRenderer( null );
		const Gradient = window.Layers.Renderers?.GradientRenderer;
		if ( Gradient ) { renderer.setGradientRenderer( new Gradient( null ) ); }
		const box = renderer.draw( layer, { trace } );
		if ( !box || !trace.d ) { return null; }

		// Match the canvas rotation pivot even for a very asymmetric curve.
		const cx = ( layer.x1 + layer.x2 ) / 2, cy = ( layer.y1 + layer.y2 ) / 2;
		const pad = ( box.ink || 0 ) / 2;
		const dx = Math.max( cx - box.x, box.x + box.width - cx ) + pad;
		const dy = Math.max( cy - box.y, box.y + box.height - cy ) + pad;
		const axis = 'M' + layer.x1 + ' ' + layer.y1 + ( trace.axis || '' ) + 'L' + layer.x2 + ' ' + layer.y2;
		return { x: cx - dx, y: cy - dy, width: dx * 2, height: dy * 2, ink: box.ink,
			arrow: trace.d, hollow: !box.fill, strip: box.fill ? axis : trace.d, curved: !!trace.axis };
	}

	function svgElement( tag, attrs ) {
		const node = document.createElementNS( 'http://www.w3.org/2000/svg', tag );
		for ( const [ name, value ] of Object.entries( attrs ) ) {
			node.setAttribute( name, String( value ) );
		}
		return node;
	}

	function shape( layer, box ) {
		if ( box.arrow ) { return svgElement( 'path', { d: box.arrow } ); }
		if ( box.outline ) { return svgElement( 'path', { d: box.outline, 'fill-rule': 'evenodd' } ); }
		if ( box.points ) { return svgElement( 'polyline', { points: box.points } ); }
		const { x, y, width, height } = box;
		const geometry = window.Layers.Utils.PolygonGeometry;
		const outline = new Outline();
		const radius = layer.outerRadius || layer.radius || 50;
		switch ( layer.type ) {
			case 'rectangle':
			case 'textbox':
				return svgElement( 'rect', { x, y, width, height,
					rx: Math.max( 0, Math.min( layer.cornerRadius || 0, width / 2, height / 2 ) ) } );
			case 'circle':
			case 'ellipse':
				return svgElement( 'ellipse', { cx: x + width / 2, cy: y + height / 2, rx: width / 2, ry: height / 2 } );
			case 'polygon':
				geometry.drawPolygonPath( outline, layer.x || 0, layer.y || 0, layer.radius || 50,
					layer.sides || 6, layer.cornerRadius || 0 );
				break;
			case 'star':
				geometry.drawStarPath( outline, layer.x || 0, layer.y || 0, radius, layer.innerRadius || radius / 2,
					layer.points || 5, layer.pointRadius || 0, layer.valleyRadius || 0 );
				break;
			case 'path':
				if ( !layer.freeform ) { return null; }
				window.Layers.FreeformGeometry.trace( outline, layer );
				break;
			default:
				return null;
		}
		return svgElement( 'path', { d: outline.d, 'fill-rule': layer.freeform ? 'evenodd' : 'nonzero' } );
	}

	// Keep a non-zero viewport centred on the same rotation point as ShapeRenderer,
	// even for two-point, horizontal or vertical Pen strokes.
	function strokeBox( layer ) {
		const line = layer.type === 'line';
		const points = line ? [ { x: layer.x1, y: layer.y1 }, { x: layer.x2, y: layer.y2 } ] : layer.points;
		if ( !Array.isArray( points ) || points.length < 2 ||
			!points.every( p => Number.isFinite( p?.x ) && Number.isFinite( p.y ) ) ) { return null; }
		const box = window.Layers.Utils.LayerBounds.getPointsBounds( points );
		const ink = layer.strokeWidth > 0 ? layer.strokeWidth : ( line ? 1 : 2 );
		return { x: box.x - ink / 2, y: box.y - ink / 2, width: box.width + ink, height: box.height + ink,
			ink, points: points.map( p => p.x + ',' + p.y ).join( ' ' ) };
	}

	// Only the SVG targets receive pointer events. The anchor is one keyboard stop.
	function contour( anchor, layer, box, fragments ) {
		const { x, y, width, height } = box;
		const svg = svgElement( 'svg', { viewBox: [ x, y, width, height ].join( ' ' ),
			preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' } );
		const paths = fragments ? fragments.map( rect => svgElement( 'rect', {
			x: rect.x, y: rect.y, width: rect.width, height: rect.height
		} ) ) : [ shape( layer, box ) ];
		if ( !paths[ 0 ] ) { return; }
		anchor.classList.add( 'layers-inline-area' );
		// The ink scales with the picture. The minimum target stays in CSS pixels.
		if ( box.ink ) {
			const ink = paths[ 0 ].cloneNode();
			ink.setAttribute( 'stroke-width', box.ink );
			if ( box.arrow ) {
				ink.setAttribute( 'stroke-linejoin', box.curved ? 'round' : 'miter' );
				ink.setAttribute( 'stroke-miterlimit', '10' );
			}
			ink.classList.add( 'layers-inline-ink' );
			svg.appendChild( ink );
		}
		if ( box.points || box.strip ) {
			const strip = box.points ? paths[ 0 ].cloneNode() :
				svgElement( 'path', { d: box.strip, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } );
			strip.classList.add( 'layers-inline-strip' );
			svg.appendChild( strip );
		}
		if ( box.hollow ) { anchor.classList.add( 'layers-inline-hollow' ); }
		for ( const path of paths ) {
			const contrast = path.cloneNode();
			contrast.classList.add( 'layers-inline-halo' );
			path.classList.add( 'layers-inline-hit' );
			svg.append( contrast, path );
		}
		if ( fragments ) {
			for ( const rect of fragments ) {
				const baseline = rect.baseline ?? rect.y + rect.height;
				svg.appendChild( svgElement( 'line', { x1: rect.x, x2: rect.x + rect.width, y1: baseline, y2: baseline } ) );
			}
		}
		anchor.replaceChildren( svg );
	}

	function place( anchor, canvas, layer, fragments ) {
		const bounds = window.Layers.Utils.LayerBounds;
		let box;
		if ( layer.type === 'arrow' ) {
			box = arrowBox( layer );
		} else if ( layer.type === 'line' || ( layer.type === 'path' && !layer.freeform ) ) {
			box = strokeBox( layer );
		} else {
			box = layer.type === 'text' ? textBox( canvas.getContext( '2d' ), layer ) :
				bounds.getBounds( layer, { includeRotation: false } );
		}
		if ( !box || ![ box.x, box.y, box.width, box.height ].every( Number.isFinite ) ||
			box.width <= 0 || box.height <= 0 ) {
			return false;
		}
		const rotation = layer.rotation || 0;
		const { x, y, width, height } = bounds.rotateBounds( box, rotation );
		if ( x >= canvas.width || y >= canvas.height || x + width <= 0 || y + height <= 0 ) {
			return false;
		}
		const style = anchor.style;
		style.left = 100 * box.x / canvas.width + '%';
		style.top = 100 * box.y / canvas.height + '%';
		style.width = 100 * box.width / canvas.width + '%';
		style.height = 100 * box.height / canvas.height + '%';
		if ( rotation ) {
			style.transform = 'rotate(' + rotation + 'deg)';
		}
		if ( layer.type === 'circle' || layer.type === 'ellipse' ) {
			style.borderRadius = '50%';
		}
		contour( anchor, layer, box, fragments );
		return true;
	}

	// Test a note without making it a pointer target. getScreenCTM includes responsive
	// thumb sizing, scroll offsets and the same rotation used for the native link.
	function contains( anchor, event ) {
		const path = anchor.querySelector( '.layers-inline-hit' );
		const transform = path.getScreenCTM?.();
		if ( !transform || !path.isPointInFill ) { return false; }
		const point = new DOMPoint( event.clientX, event.clientY ).matrixTransform( transform.inverse() );
		return Number.isFinite( point.x ) && Number.isFinite( point.y ) && path.isPointInFill( point );
	}

	// The hit path is independent of normal and hover opacity. Keep an
	// undecoded image out of pointer and keyboard navigation until paint.
	function imageTarget( item, interaction ) {
		const { anchor, layer } = item;
		const box = window.Layers.Utils.LayerBounds.getBounds( layer, { includeRotation: false } );
		let mask;
		try {
			mask = window.Layers.Viewer.imageContour( interaction, layer, box );
		} catch ( error ) {
			// An unreadable canvas must never turn into a rectangular link.
			item.pending = false;
			anchor.hidden = true;
			return;
		}
		anchor.hidden = !mask?.path;
		item.pending = !mask;
		if ( !anchor.hidden ) {
			contour( anchor, layer, { x: 0, y: 0, width: mask.width, height: mask.height, outline: mask.path } );
		}
	}

	// Keep the original file link and the layer links as siblings.
	function preserveFileLink( canvas, host, fileLink ) {
		fileLink.replaceWith( host );
		canvas.replaceWith( fileLink );
		fileLink.appendChild( canvas );
		return () => {
			if ( canvas.parentNode === fileLink ) {
				fileLink.replaceWith( canvas );
			}
			if ( host.parentNode ) {
				host.replaceWith( fileLink );
				fileLink.appendChild( host );
			}
		};
	}

	class PageOwnedInlineLinks {
		static forEmbed( bundle, binding, preview ) {
			const config = mw.config;
			if ( preview || !Array.isArray( bundle.links ) || !bundle.links.length ||
				binding !== 'v1:' + bundle.pageId + ':' + bundle.surface.id ||
				config.get( 'wgAction' ) !== 'view' || config.get( 'wgDiffOldId' ) || config.get( 'wgDiffNewId' ) ||
				config.get( 'wgRevisionId' ) !== bundle.revisionId || config.get( 'wgArticleId' ) !== bundle.pageId ) {
				return null;
			}
			return bundle.links;
		}

		constructor( canvas, surface, links, interaction ) {
			this.interaction = interaction;
			this.items = [];
			// Media actions can already have moved the native file link around this canvas.
			const figure = canvas.closest( '.ext-layers-historical-view' ) || canvas.parentElement;
			const host = figure.parentElement;
			const fileLink = host.closest( 'a' );
			if ( fileLink && ( fileLink !== host.parentElement || fileLink.children.length !== 1 ||
				Array.from( fileLink.childNodes ).some( n => n.nodeType === 3 && n.textContent.trim() ) ) ) {
				// Never move unrelated content into the viewer.
				return;
			}
			const metadata = new Map(), phrases = new Map();
			for ( const link of links ) {
				if ( link?.hover === true ) {
					metadata.set( link.id, link );
				} else if ( resolved( link ) ) {
					if ( typeof link.phrase === 'string' ) {
						if ( !phrases.has( link.id ) ) { phrases.set( link.id, new Map() ); }
						phrases.get( link.id ).set( link.phrase, link );
					} else {
						metadata.set( link.id, link );
					}
				}
			}
			const layers = new Map( surface.layers.map( layer => [ layer.id, layer ] ) );
			const overlay = document.createElement( 'span' );
			overlay.className = 'layers-inline-links';
			const add = ( layer, link, phrase ) => {
				const target = phrase ? phrase.link : layer.link;
				const note = !phrase && typeof layer.hoverText === 'string' ? layer.hoverText.trim() : '';
				if ( !link || ( link.hover ? !note : typeof target !== 'string' || !target.trim() ) ) { return; }
				const anchor = document.createElement( link.hover ? 'span' : 'a' );
				anchor.className = link.hover ? 'layers-inline-note' : 'layers-inline-link';
				if ( phrase && !phrase.rects.length ) {
					// A delayed font can bring a clipped phrase back into the visible lines.
					anchor.hidden = true;
				} else if ( !place( anchor, canvas, layer, phrase?.rects ) ) { return; }
				anchor.classList.toggle( 'new', !!link.missing );
				anchor.classList.toggle( 'layers-inline-hover-only', !!layer.hoverOnly );
				if ( link.hover ) {
					if ( !anchor.classList.contains( 'layers-inline-area' ) ) { return; }
					anchor.tabIndex = 0;
					anchor.setAttribute( 'role', 'img' );
				} else {
					anchor.setAttribute( 'href', link.href );
					if ( link.rel ) { anchor.rel = link.rel; }
					if ( link.target ) { anchor.target = link.target; }
				}
				const description = [ note, target ].filter( Boolean ).join( ' — ' );
				const label = phrase ? phrase.text : layer.text || layer.name;
				anchor.setAttribute( 'aria-label', label && label !== target && label !== note ?
					label + ' — ' + description : description );
				const item = { anchor, layer, note, target, phrase: phrase?.link };
				if ( layer.type === 'image' || layer.type === 'customShape' ) {
					imageTarget( item, interaction );
				}
				overlay.appendChild( anchor );
				this.items.push( item );
			};
			for ( const layer of surface.layers ) {
				if ( layer.type === 'group' || layer.type === 'blur' || !visible( layer, layers ) ) { continue; }
				// A phrase claims only its own fragments and sits above its whole textbox.
				if ( layer.type === 'textbox' && phrases.has( layer.id ) ) {
					const drawn = new Map( window.Layers.Viewer.phraseLinks( canvas, layer ).map( p => [ p.link, p ] ) );
					for ( const [ target, link ] of phrases.get( layer.id ) ) {
						add( layer, link, drawn.get( target ) || { link: target, rects: [] } );
					}
				}
				add( layer, metadata.get( layer.id ) );
			}
			if ( !this.items.length ) { return; }
			if ( fileLink ) { this.restore = preserveFileLink( canvas, host, fileLink ); }
			// Read a private user option only after the shared article reaches this reader.
			const native = ![ 1, '1', true ].includes( mw.user?.options?.get( 'layers-link-popups' ) );
			let hovered, focused, note, painted, titleOwner = null, priorTitle;
			// Notes pass clicks through. Temporarily title the element under the pointer.
			const restoreTitle = () => {
				if ( titleOwner ) {
					if ( priorTitle === null ) { titleOwner.removeAttribute( 'title' ); }
					else { titleOwner.setAttribute( 'title', priorTitle ); }
					titleOwner = null;
				}
			};
			const current = () => note || hovered || focused;
			const byAnchor = new Map( this.items.map( item => [ item.anchor, item ] ) );
			const paint = () => {
				// Keep the origin active across the gap and while reading the label.
				const next = byAnchor.get( label.anchor ) || current();
				if ( next === painted ) { return; }
				painted?.anchor.classList.remove( 'layers-inline-active' );
				painted = next;
				painted?.anchor.classList.add( 'layers-inline-active' );
				interaction?.activate( painted?.layer || null );
			};
			const label = this.label = new window.Layers.Viewer.InlineLinkLabel( figure, paint );
			const describe = event => {
				const item = current();
				if ( native && item && item !== focused ) {
					label.hide();
				} else if ( item ) {
					label.show( item.anchor, item.note, item.target,
						item === focused && item !== hovered ? null : event );
				} else {
					label.hide( event );
				}
				paint();
			};
			const notes = [];
			this.items.forEach( ( item, index ) => {
				const { anchor } = item;
				// The first layer is painted last, but Tab should still reach it first.
				anchor.style.zIndex = String( this.items.length - index );
				const title = native && anchor.hasAttribute( 'href' ) ?
					[ item.note, item.target ].filter( Boolean ).join( '\n' ) : '';
				if ( title ) { anchor.title = title; }
				if ( anchor.classList.contains( 'layers-inline-note' ) ) {
					notes.push( item );
				} else {
					anchor.addEventListener( 'mouseenter', event => { hovered = item; describe( event ); } );
					anchor.addEventListener( 'mouseleave', event => { hovered = null; describe( event ); } );
				}
				anchor.addEventListener( 'focus', () => {
					if ( title ) {
						if ( !anchor.matches( ':focus-visible' ) ) { return; }
						anchor.removeAttribute( 'title' );
					}
					restoreTitle();
					note = null;
					hovered = null;
					focused = item;
					describe();
				} );
				anchor.addEventListener( 'blur', event => {
					if ( title ) { anchor.title = title; }
					focused = null;
					describe( event );
				} );
			} );
			if ( notes.length ) {
				// An unlinked note must never take a click away from the original file or another link.
				const point = event => {
					const next = event.type !== 'pointermove' || event.target.closest( '.layers-inline-link, .layers-inline-destination' ) ? null :
						notes.find( item => contains( item.anchor, event ) );
					const owner = native && next && next !== focused && event.pointerType !== 'touch' ?
						event.target : null;
					if ( next !== note || owner !== titleOwner ) {
						restoreTitle();
						if ( owner ) {
							titleOwner = owner;
							priorTitle = owner.getAttribute( 'title' );
							owner.setAttribute( 'title', next.note );
						}
					}
					if ( next !== note ) {
						note = next;
						describe( event );
					}
				};
				figure.addEventListener( 'pointermove', point );
				figure.addEventListener( 'pointerleave', point );
				figure.addEventListener( 'pointercancel', point );
				this.unwatch = () => {
					restoreTitle();
					figure.removeEventListener( 'pointermove', point );
					figure.removeEventListener( 'pointerleave', point );
					figure.removeEventListener( 'pointercancel', point );
				};
			}
			figure.appendChild( overlay );
			this.overlay = overlay;
		}

		// Font readiness can move the linked fragments. Preserve both focus and DOM order.
		refresh( canvas ) {
			const phrases = new Map();
			for ( const item of this.items ) {
				const { anchor, layer, phrase } = item;
				if ( item.pending ) { imageTarget( item, this.interaction ); }
				if ( layer.type === 'text' ) {
					anchor.hidden = !place( anchor, canvas, layer );
				} else if ( phrase ) {
					if ( !phrases.has( layer ) ) {
						phrases.set( layer, new Map( window.Layers.Viewer.phraseLinks( canvas, layer )
							.map( p => [ p.link, p.rects ] ) ) );
					}
					const rects = phrases.get( layer ).get( phrase );
					anchor.hidden = !rects?.length || !place( anchor, canvas, layer, rects );
				}
			}
		}

		dispose() {
			this.unwatch?.();
			this.label?.dispose();
			this.overlay?.remove();
			this.restore?.();
			this.restore = null;
			this.items = [];
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.PageOwnedInlineLinks = PageOwnedInlineLinks;
}() );
