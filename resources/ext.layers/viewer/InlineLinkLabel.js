/**
 * One article label. The native link already provides its full accessible name.
 * The manual popover escapes cropped thumbnails while staying in their DOM subtree.
 */
( function () {
	'use strict';

	let active;
	const gap = 8;

	class InlineLinkLabel {
		constructor( figure, changed ) {
			this.changed = changed;
			const label = this.element = document.createElement( 'span' );
			label.className = 'layers-inline-destination';
			label.setAttribute( 'aria-hidden', 'true' );
			label.setAttribute( 'popover', 'manual' );
			label.hidden = true;
			figure.appendChild( label );
			this.escape = e => {
				if ( e.key === 'Escape' ) {
					this.dismissed = this.inside && new WeakSet( [ label, ...label.children ] );
					this.hide();
				}
			};
			this.reposition = e => {
				if ( !e.target.closest?.( '.layers-inline-destination' ) ) { this.position(); }
			};
			label.addEventListener( 'mouseenter', () => {
				this.inside = true;
				clearTimeout( this.timer );
			} );
			label.addEventListener( 'mouseleave', event => {
				this.inside = false;
				if ( this.anchor !== document.activeElement ) { this.hide( event ); }
			} );
		}

		show( anchor, note, target, event ) {
			// Escape can uncover a second link before the pointer moves. Chromium
			// reports the removed row, Firefox the popover, as its related target.
			if ( this.dismissed && this.dismissed.has( event?.relatedTarget ) ) { return; }
			this.dismissed = false;
			clearTimeout( this.timer );
			if ( active === this && this.anchor !== anchor && event?.type === 'mouseenter' ) {
				// A thin target can have a second link between it and the label.
				// Defer only the text change while crossing this gap. Clicks go
				// immediately to the real native link under the pointer.
				const box = this.element.getBoundingClientRect();
				if ( box.width > 0 && event.clientX >= box.left && event.clientX <= box.right &&
					event.clientY >= box.top - gap && event.clientY <= box.bottom + gap ) {
					this.timer = setTimeout( () => this.show( anchor, note, target,
						{ clientX: event.clientX, clientY: event.clientY } ), 150 );
					return;
				}
			}
			if ( active && active !== this ) { active.hide(); }
			const label = this.element;
			if ( anchor === this.anchor ) { return; }
			this.anchor = anchor;
			this.changed?.();
			const box = anchor.getBoundingClientRect();
			this.point = Number.isFinite( event?.clientX ) ?
				{ x: event.clientX - box.left, y: event.clientY - box.top } : null;
			// Keep the destination visible even when a long note must scroll.
			const lines = [ note, target ].filter( Boolean ).map( text => {
				const row = document.createElement( 'span' );
				row.tabIndex = -1;
				row.textContent = text;
				return row;
			} );
			if ( lines.length === 2 ) { lines.splice( 1, 0, '\n' ); }
			label.replaceChildren( ...lines );
			label.classList.toggle( 'new', anchor.classList.contains( 'new' ) );
			label.scrollTop = 0;
			if ( label.hidden ) {
				active = this;
				label.hidden = false;
				if ( label.isConnected ) { label.showPopover?.(); }
				document.addEventListener( 'keydown', this.escape, true );
				window.addEventListener( 'scroll', this.reposition, true );
				window.addEventListener( 'resize', this.reposition );
			}
			this.position();
		}

		position() {
			const label = this.element;
			const box = this.anchor.getBoundingClientRect();
			if ( box.right < 0 || box.bottom < 0 || box.left > window.innerWidth || box.top > window.innerHeight ) {
				this.hide();
				return;
			}
			const { width, height } = label.getBoundingClientRect();
			const right = window.innerWidth - width - gap, bottom = window.innerHeight - height - gap;
			const x = box.left + ( this.point ? this.point.x - 16 : 0 );
			const y = this.point ? box.top + this.point.y : box.bottom;
			const above = ( this.point ? y : box.top ) - height - gap;
			const below = y + gap;
			const clamp = ( value, max ) => Math.max( gap, Math.min( max, value ) );
			const left = clamp( x, right );
			const controls = label.closest( '.layers-bound-controls' )?.querySelector( '.layers-viewer-overlay' )
				?.getBoundingClientRect();
			const top = [ below, above, controls?.bottom + gap, controls?.top - height - gap ]
				.find( t => t >= gap && t <= bottom && ( !controls || left >= controls.right ||
					left + width <= controls.left || t >= controls.bottom || t + height <= controls.top ) );
			label.style.left = left + 'px';
			label.style.top = ( top ?? clamp( below, bottom ) ) + 'px';
		}

		hide( event ) {
			if ( active !== this ) { return; }
			clearTimeout( this.timer );
			if ( event && event.type !== 'blur' ) {
				// Give the pointer time to cross the gap without putting a transparent
				// click blocker over another link.
				if ( !this.inside ) { this.timer = setTimeout( () => this.hide(), 200 ); }
				return;
			}
			document.removeEventListener( 'keydown', this.escape, true );
			window.removeEventListener( 'scroll', this.reposition, true );
			window.removeEventListener( 'resize', this.reposition );
			active = this.anchor = null;
			this.changed?.();
			this.inside = false;
			this.element.hidePopover?.();
			this.element.hidden = true;
			this.element.textContent = '';
		}

		dispose() {
			this.hide();
			this.element.remove();
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.InlineLinkLabel = InlineLinkLabel;
}() );
