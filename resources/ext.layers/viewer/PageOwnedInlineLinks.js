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

	function place( anchor, canvas, layer ) {
		const bounds = window.Layers.Utils.LayerBounds;
		const box = layer.type === 'text' ? textBox( canvas.getContext( '2d' ), layer ) :
			bounds.getBounds( layer, { includeRotation: false } );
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
		return true;
	}

	// Keep the file link around the canvas, with layer links and controls as siblings.
	function preserveFileLink( canvas, host, fileLink ) {
		fileLink.replaceWith( host );
		canvas.replaceWith( fileLink );
		fileLink.appendChild( canvas );
		return () => {
			if ( canvas.parentNode === fileLink ) {
				canvas.remove();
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

		constructor( canvas, surface, links ) {
			this.items = [];
			const figure = canvas.parentElement;
			const host = figure.parentElement;
			const fileLink = host.closest( 'a' );
			if ( fileLink && ( fileLink !== host.parentElement || fileLink.children.length !== 1 ||
				Array.from( fileLink.childNodes ).some( n => n.nodeType === 3 && n.textContent.trim() ) ) ) {
				// Never move unrelated content into the viewer.
				return;
			}
			const metadata = new Map( links.filter( resolved ).map( link => [ link.id, link ] ) );
			const layers = new Map( surface.layers.map( layer => [ layer.id, layer ] ) );
			const overlay = document.createElement( 'span' );
			overlay.className = 'layers-inline-links';
			const destination = document.createElement( 'span' );
			destination.className = 'layers-inline-destination';
			destination.setAttribute( 'aria-hidden', 'true' );
			destination.hidden = true;

			for ( const layer of surface.layers ) {
				const link = metadata.get( layer.id );
				if ( !link || layer.type === 'group' || layer.type === 'blur' ||
					typeof layer.link !== 'string' || !layer.link.trim() || !visible( layer, layers ) ) {
					continue;
				}
				const anchor = document.createElement( 'a' );
				if ( !place( anchor, canvas, layer ) ) {
					continue;
				}
				anchor.className = 'layers-inline-link';
				anchor.classList.toggle( 'new', !!link.missing );
				anchor.setAttribute( 'href', link.href );
				if ( link.rel ) { anchor.rel = link.rel; }
				if ( link.target ) { anchor.target = link.target; }
				anchor.title = layer.link;
				const label = layer.text || layer.name;
				anchor.setAttribute( 'aria-label', label && label !== layer.link ? label + ' — ' + layer.link : layer.link );
				// The first layer is painted last, but Tab should still reach it first.
				anchor.style.zIndex = String( surface.layers.length - this.items.length );
				overlay.appendChild( anchor );
				this.items.push( { anchor, layer } );
			}
			if ( !this.items.length ) { return; }
			if ( fileLink ) { this.restore = preserveFileLink( canvas, host, fileLink ); }
			let hovered, focused;
			const describe = () => {
				const current = hovered || focused;
				destination.textContent = current ? current.title : '';
				destination.classList.toggle( 'new', !!current && current.classList.contains( 'new' ) );
				destination.classList.toggle( 'layers-inline-destination--top', !!current && parseFloat( current.style.top ) >= 50 );
				destination.hidden = !current;
			};
			for ( const { anchor } of this.items ) {
				anchor.addEventListener( 'mouseenter', () => { hovered = anchor; describe(); } );
				anchor.addEventListener( 'mouseleave', () => { hovered = null; describe(); } );
				anchor.addEventListener( 'focus', () => { hovered = null; focused = anchor; describe(); } );
				anchor.addEventListener( 'blur', () => { focused = null; describe(); } );
			}
			destination.style.zIndex = String( surface.layers.length + 1 );
			overlay.appendChild( destination );
			figure.appendChild( overlay );
			this.overlay = overlay;
		}

		// Font readiness can change the width of a linked field. Keep keyboard focus and DOM order.
		refresh( canvas ) {
			for ( const { anchor, layer } of this.items ) {
				if ( layer.type === 'text' ) {
					anchor.hidden = !place( anchor, canvas, layer );
				}
			}
		}

		dispose() {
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
