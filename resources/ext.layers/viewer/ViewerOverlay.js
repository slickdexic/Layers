/**
 * Viewer Overlay - Hover action buttons for layered images
 *
 * Adds edit (pencil) and view (expand) icons that appear on hover
 * over images with layer annotations. Respects user permissions.
 *
 * @module viewer/ViewerOverlay
 */
( function () {
	'use strict';

	/**
	 * Whether a set reference names a specific layer set rather than a generic
	 * wikitext intent such as 'on'. Prefers the shared rules in
	 * ext.layers.shared/SetNameUtil.js and falls back to an equivalent local
	 * check. Set names are user-defined and nothing is reserved.
	 *
	 * @param {*} value Raw set reference
	 * @return {boolean}
	 */
	function isSpecificSetName( value ) {
		const util = window.Layers && window.Layers.SetNameUtil;
		if ( util && typeof util.isSpecificName === 'function' ) {
			return util.isSpecificName( value );
		}
		// Equivalent local rules, so a load-order surprise can never silently
		// drop a user-defined set name from a request.
		if ( typeof value !== 'string' ) {
			return false;
		}
		const normalized = value.trim().toLowerCase();
		return normalized !== '' && [
			'on', 'true', 'all', '1', 'off', 'none', 'false', '0'
		].indexOf( normalized ) === -1;
	}

	/**
	 * SVG namespace for creating icons inline (fallback when IconFactory not available)
	 * @constant {string}
	 */
	const SVG_NS = 'http://www.w3.org/2000/svg';
	const hostOverlays = new WeakMap();
	const actionOverlays = new WeakMap();
	const slideBars = new WeakMap();
	const positioned = new Map();
	let positionFrame = null, positionObserver;
	function reposition() {
		if ( positionFrame !== null ) { return; }
		positionFrame = window.requestAnimationFrame( () => {
			positionFrame = null;
			// Measure together before mutating styles, including a gallery of complex links.
			const updates = Array.from( positioned.values(), viewer => viewer.externalPosition() ).filter( Boolean );
			updates.forEach( ( { host, style } ) => Object.assign( host.style, style ) );
		} );
	}
	function watchPosition( viewer ) {
		if ( !positioned.size ) {
			document.addEventListener( 'scroll', reposition, true );
			window.addEventListener( 'resize', reposition );
			positionObserver = typeof ResizeObserver === 'function' ? new ResizeObserver( reposition ) : null;
		}
		positioned.set( viewer.actionHost, viewer );
		positionObserver?.observe( viewer.container );
		viewer.positionExternalHost();
	}
	function unwatchPosition( viewer ) {
		if ( !positioned.delete( viewer.actionHost ) ) { return; }
		positionObserver?.unobserve?.( viewer.container );
		if ( !positioned.size ) {
			positionObserver?.disconnect();
			positionObserver = null;
			document.removeEventListener( 'scroll', reposition, true );
			window.removeEventListener( 'resize', reposition );
			if ( positionFrame !== null ) { window.cancelAnimationFrame( positionFrame ); positionFrame = null; }
		}
	}

	/** @param {Event} event Fresh hover, focus or forward Tab on a legacy slide */
	function revealSlideActions( event ) {
		if ( event.type !== 'keydown' || ( event.key === 'Tab' && !event.shiftKey ) ) {
			slideBars.get( event.currentTarget ).hidden = false;
		}
	}

	/**
	 * One Escape handler also reaches hover-only controls when focus is elsewhere.
	 * Keep no references to disconnected hosts and leave other shortcuts alone.
	 *
	 * @param {KeyboardEvent} event Keyboard event
	 */
	function dismissActions( event ) {
		if ( event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
			document.querySelector( '.layers-lightbox-visible' ) ||
			event.target.closest?.( 'input, textarea, select, [contenteditable], dialog, ' +
				'[role="dialog"], [role="menu"], [role="textbox"], [aria-expanded="true"]' ) ) {
			return;
		}
		const selector = '.layers-viewer-overlay--visible, .layers-slide-overlay';
		const focusedBar = Array.from( document.querySelectorAll( selector ) ).find( bar =>
			bar.contains( document.activeElement ) );
		if ( focusedBar ) {
			( actionOverlays.get( focusedBar )?.focusEntry || focusedBar.parentElement ).focus( { preventScroll: true } );
		}
		for ( const bar of document.querySelectorAll( selector ) ) {
			const host = bar.parentElement;
			const viewer = actionOverlays.get( bar );
			const slide = slideBars.get( host ) === bar;
			if ( slide ? !host.contains( document.activeElement ) && !host.matches( ':hover' ) :
				viewer?.overlay !== bar ) {
				continue;
			}
			if ( !bar.contains( document.activeElement ) ) {
				if ( !slide ) {
					viewer._hideOverlay( true );
				}
				bar.hidden = true;
			}
		}
	}

	/**
	 * ViewerOverlay class - manages hover overlay for layered images
	 */
	class ViewerOverlay {
		/**
		 * Legacy slides use CSS for hover and their own edit and view actions.
		 * Reuse the Escape handler and allow toolbar replacement on repaint.
		 *
		 * @param {HTMLElement} bar Existing slide toolbar
		 */
		static bindSlideActions( bar ) {
			const host = bar.parentElement;
			slideBars.set( host, bar );
			if ( host.tabIndex < 0 ) {
				host.tabIndex = 0;
			}
			for ( const type of [ 'mouseenter', 'focusin', 'keydown' ] ) {
				host.addEventListener( type, revealSlideActions );
			}
			document.addEventListener( 'keydown', dismissActions );
		}

		/**
		 * Create a ViewerOverlay instance
		 * @param {Object} config Configuration options
		 * @param {HTMLElement} config.container The container element (positioned wrapper around image)
		 * @param {HTMLImageElement} [config.imageElement] Image element, required for legacy routes
		 * @param {string} [config.filename] File name, required for legacy routes
		 * @param {string} [config.setname] The layer set name; omit for an unnamed set
		 * @param {boolean} [config.canEdit=false] Whether user has edit permission
		 * @param {Function} [config.onEdit] Admitted edit callback, receiving the opener button
		 * @param {Function} [config.onView] View callback, receiving the opener button
		 * @param {boolean} [config.debug=false] Enable debug logging
		 */
		constructor( config ) {
			this.container = config.container;
			this.imageElement = config.imageElement;
			this.callbackMode = Object.prototype.hasOwnProperty.call( config, 'onEdit' ) ||
				Object.prototype.hasOwnProperty.call( config, 'onView' );
			this.onEdit = config.onEdit;
			this.onView = config.onView;
			this.destroyed = false;
			this.listeners = [];
			this.addedTabIndex = false;
			this.originalTabIndex = null;
			// Sanitize filename - strip any wikitext brackets that might have leaked through
			this.filename = ( config.filename || '' ).replace( /[\x5B\x5D]/g, '' );
			this.setname = config.setname || '';
			this.layerSetId = config.layerSetId;
			this.deferredSelection = config.deferredSelection;
			// Multi-page (PDF) support: which page this overlay's image represents
			this.page = parseInt( config.page, 10 );
			if ( !( this.page > 1 ) && this.imageElement ) {
				this.page = parseInt( this.imageElement.getAttribute( 'data-page' ), 10 );
			}
			if ( !( this.page > 1 ) ) {
				this.page = 1;
			}
			this.canEdit = this.callbackMode ? config.canEdit === true && typeof this.onEdit === 'function' :
				config.canEdit !== false && this._checkEditPermission();
			this.debug = config.debug || false;
			// Check if this is for a non-existent set that needs auto-creation
			this.autoCreate = config.autoCreate ||
				( this.imageElement && this.imageElement.getAttribute( 'data-layer-autocreate' ) === '1' );

			/** @type {HTMLElement|null} */
			this.overlay = null;
			/** @type {Function|null} */
			this.boundMouseEnter = null;
			/** @type {Function|null} */
			this.boundMouseLeave = null;
			/** @type {Function|null} */
			this.boundTouchStart = null;
			/** @type {number|null} */
			this.touchTimeout = null;

			this.init();
		}

		/**
		 * Log debug message if debug mode enabled
		 * @private
		 * @param {...any} args Log arguments
		 */
		debugLog( ...args ) {
			if ( this.debug && typeof mw !== 'undefined' && mw.log ) {
				mw.log( '[ViewerOverlay]', ...args );
			}
		}

		/**
		 * Check if current user has edit permission
		 * @private
		 * @return {boolean} True if user can edit layers
		 */
		_checkEditPermission() {
			if ( typeof mw === 'undefined' || !mw.config ) {
				return false;
			}
			// First check the dedicated config var exposed by Layers extension
			const canEdit = mw.config.get( 'wgLayersCanEdit' );
			if ( canEdit !== null && canEdit !== undefined ) {
				return !!canEdit;
			}
			// Fallback: check wgUserRights if available (not always exposed)
			const rights = mw.config.get( 'wgUserRights' );
			if ( rights && Array.isArray( rights ) ) {
				return rights.includes( 'editlayers' );
			}
			return false;
		}

		/**
		 * Get localized message with fallback
		 * @private
		 * @param {string} key Message key
		 * @param {string} fallback Fallback text
		 * @return {string} Message text
		 */
		_msg( key, fallback ) {
			if ( typeof mw !== 'undefined' && mw.message ) {
				const msg = mw.message( key );
				if ( msg.exists() ) {
					return msg.text();
				}
			}
			return fallback;
		}

		/**
		 * Initialize the overlay
		 */
		init() {
			if ( this.destroyed || this.overlay ) {
				return;
			}
			if ( !this.container || ( !this.callbackMode && !this.imageElement ) ) {
				this.debugLog( 'Missing container or image element' );
				return;
			}

			// Don't add overlay if no filename
			if ( !this.callbackMode && !this.filename ) {
				this.debugLog( 'No filename provided, skipping overlay' );
				return;
			}

			const previous = hostOverlays.get( this.container );
			if ( previous && previous !== this ) {
				previous.destroy();
			}
			hostOverlays.set( this.container, this );
			this.prepareActionHost();
			this.focusEntry = this.nativeLink?.hasAttribute( 'href' ) ? this.nativeLink : this.actionHost;
			if ( this.focusEntry !== this.nativeLink && this.focusEntry.tabIndex < 0 ) {
				this.originalTabIndex = this.focusEntry.getAttribute( 'tabindex' );
				this.focusEntry.setAttribute( 'tabindex', '0' );
				this.addedTabIndex = true;
			}
			this.createOverlay();
			this.attachEventListeners();
			this._attachPdfClickInterception();
			if ( this.containsFocus( document.activeElement ) ) {
				this._showOverlay();
			}

			this.debugLog( 'Overlay initialized for', this.filename, 'canEdit:', this.canEdit );
		}

		/** Keep native media links and action buttons in independent DOM branches. */
		prepareActionHost() {
			this.actionHost = this.container;
			const media = this.imageElement || this.container.querySelector( 'canvas, img' );
			const link = this.nativeLink = this.container.closest( 'a' ) || media?.closest( 'a' );
			if ( !link || ( link !== this.container && this.container.contains( link ) ) || !link.parentNode ) {
				return;
			}
			// Mirror the existing page-owned layer-link layout: keep the renderer host
			// around the native link, its media, the independent text and actions.
			const linkStyle = getComputedStyle( link );
			const single = media && this.container.parentElement === link &&
				Array.from( link.childNodes ).every( node => node === this.container ||
					node.nodeType === Node.COMMENT_NODE || ( node.nodeType === Node.TEXT_NODE && !node.textContent.trim() ) );
			if ( single && !link.hasAttribute( 'aria-label' ) && !link.hasAttribute( 'aria-labelledby' ) ) {
				// Keep the native link's original media name even when a blend or hidden
				// background removes the original image from the accessibility tree.
				const attribute = media.getAttribute( 'aria-labelledby' ) ? 'aria-labelledby' : 'aria-label';
				const name = media.getAttribute( attribute ) || media.getAttribute( 'alt' );
				if ( name ) {
					link.setAttribute( attribute, name );
					this.ownedLinkLabel = { attribute, name };
				}
			}
			if ( single && !link.getAttribute( 'style' ) &&
				( !linkStyle.position || linkStyle.position === 'static' ) &&
				( !linkStyle.display || linkStyle.display === 'inline' ) &&
				Array.from( link.classList ).every( name => name === 'mw-file-description' || name === 'image' ) ) {
				const focused = document.activeElement === link;
				link.replaceWith( this.container );
				media.replaceWith( link );
				link.appendChild( media );
				this.invertedMedia = media;
				this.invertedParent = link.parentElement;
				if ( media.tagName === 'IMG' && !link.classList.contains( 'layers-viewer-native-media-link' ) ) {
					link.classList.add( 'layers-viewer-native-media-link' );
					this.ownedLinkClass = true;
				}
				if ( focused && link.isConnected && document.activeElement === document.body ) {
					link.focus( { preventScroll: true } );
				}
				return;
			}
			// Keep a separate action host for each media occurrence, in document order,
			// without moving another image, text or an author-supplied interactive element.
			const host = this.actionHost = document.createElement( 'span' );
			host.className = 'layers-viewer-action-host--external';
			this.externalMedia = media;
			let previous = link;
			let other = positioned.get( previous.nextElementSibling );
			while ( other?.nativeLink === link &&
				( other.container.compareDocumentPosition( this.container ) & Node.DOCUMENT_POSITION_FOLLOWING ) ) {
				previous = previous.nextElementSibling;
				other = positioned.get( previous.nextElementSibling );
			}
			previous.after( host );
			watchPosition( this );
		}

		positionExternalHost() {
			const update = this.externalPosition();
			if ( update ) { Object.assign( update.host.style, update.style ); }
		}

		validExternalOccurrence() {
			const host = this.actionHost;
			const link = this.nativeLink;
			if ( !host?.isConnected || !this.container?.isConnected || !link?.isConnected ||
				( this.externalMedia && ( !this.externalMedia.isConnected || !this.container.contains( this.externalMedia ) ) ) ||
				( !link.contains( this.container ) && !this.container.contains( link ) ) ) {
				if ( this.overlay ) { this.destroy(); }
				return false;
			}
			return true;
		}

		externalPosition() {
			if ( !this.validExternalOccurrence() ) { return; }
			const host = this.actionHost;
			const media = ( this.externalMedia || this.container ).getBoundingClientRect();
			const parent = host.offsetParent;
			let left = media.left + window.scrollX, top = media.top + window.scrollY;
			if ( parent && ( parent !== document.body || getComputedStyle( parent ).position !== 'static' ) ) {
				const base = parent.getBoundingClientRect();
				const root = parent === document.scrollingElement;
				left = media.left - base.left - parent.clientLeft + ( root ? 0 : parent.scrollLeft );
				top = media.top - base.top - parent.clientTop + ( root ? 0 : parent.scrollTop );
			}
			return { host, style: {
				left: left + 'px', top: top + 'px',
				width: media.width + 'px', height: media.height + 'px'
			} };
		}

		containsFocus( target ) {
			return !!( target && ( this.actionHost?.contains( target ) || this.container?.contains( target ) ||
				target === this.nativeLink ) );
		}

		/**
		 * For PDF files, intercept clicks on the thumbnail (or its wrapping
		 * anchor) so the marked-up page opens in the in-wiki lightbox viewer
		 * instead of navigating away to the browser's PDF view, where the layer
		 * overlay would not exist.
		 * @private
		 */
		_attachPdfClickInterception() {
			if ( this.callbackMode || !/\.pdf$/i.test( this.filename ) ) {
				return;
			}
			this._pdfClickTarget = this._findClickTarget();
			if ( !this._pdfClickTarget ) {
				return;
			}
			this._boundPdfClick = ( e ) => {
				// Respect modified clicks (open in new tab, etc.) and any handler
				// that already acted on the event.
				if ( e.defaultPrevented || e.button !== 0 || e.ctrlKey ||
					e.metaKey || e.shiftKey || e.altKey ||
					( positioned.has( this.actionHost ) &&
						( !this.validExternalOccurrence() || !this.container.contains( e.target ) ) ) ) {
					return;
				}
				e.preventDefault();
				e.stopPropagation();
				this._handleViewClick( this._pdfClickTarget.tabIndex >= 0 ? this._pdfClickTarget : this.container );
			};
			this._listen( this._pdfClickTarget, 'click', this._boundPdfClick );
		}

		/**
		 * Resolve the element whose clicks should open the viewer: the anchor
		 * MediaWiki wraps around the thumbnail if present, else the image itself.
		 * @private
		 * @return {HTMLElement|null} Click target
		 */
		_findClickTarget() {
			if ( this.imageElement && typeof this.imageElement.closest === 'function' ) {
				const anchor = this.imageElement.closest( 'a' );
				if ( anchor ) {
					return anchor;
				}
			}
			return this.imageElement || null;
		}

		/**
		 * Create the overlay DOM structure
		 * @private
		 */
		createOverlay() {
			// Create overlay container
			this.overlay = document.createElement( 'div' );
			this.overlay.className = 'layers-viewer-overlay';
			this.overlay.classList.toggle( 'layers-viewer-overlay--linked', !!this.nativeLink );
			this.overlay.setAttribute( 'role', 'toolbar' );
			this.overlay.setAttribute( 'aria-label', this._msg( 'layers-viewer-overlay-label', 'Layer actions' ) );

			if ( this.canEdit ) {
				const editBtn = this._createButton(
					'edit',
					this._msg( 'layers-viewer-edit', 'Edit layers' ),
					( opener ) => this._handleEditClick( opener )
				);
				editBtn.appendChild( this._createPencilIcon() );
				this.overlay.appendChild( editBtn );
			}

			// Add view/expand button (always visible)
			const viewBtn = this._createButton(
				'view',
				this._msg( 'layers-viewer-view', 'View full size' ),
				( opener ) => this._handleViewClick( opener )
			);
			viewBtn.appendChild( this._createExpandIcon() );
			this.overlay.appendChild( viewBtn );

			// Add to container
			this.actionHost.appendChild( this.overlay );
			actionOverlays.set( this.overlay, this );
		}

		/**
		 * Create an action button
		 * @private
		 * @param {string} type Button type identifier
		 * @param {string} label Accessible label/tooltip
		 * @param {Function} onClick Click handler
		 * @return {HTMLButtonElement} Button element
		 */
		_createButton( type, label, onClick ) {
			const btn = document.createElement( 'button' );
			btn.className = 'layers-viewer-overlay-btn layers-viewer-overlay-btn--' + type;
			btn.setAttribute( 'type', 'button' );
			btn.setAttribute( 'title', label );
			btn.setAttribute( 'aria-label', label );
			this._listen( btn, 'click', ( e ) => {
				e.preventDefault();
				e.stopPropagation();
				onClick( e.currentTarget );
			} );
			// Prevent overlay from hiding when hovering over buttons
			this._listen( btn, 'mouseenter', ( e ) => {
				e.stopPropagation();
			} );
			return btn;
		}

		/**
		 * @private
		 * @param {HTMLElement} element Listener target
		 * @param {string} type Event type
		 * @param {Function} handler Listener
		 * @param {Object} [options] Listener options
		 */
		_listen( element, type, handler, options ) {
			element.addEventListener( type, handler, options );
			this.listeners.push( { element, type, handler, options } );
		}

		/**
		 * Create pencil icon SVG for edit button.
		 * Delegates to shared ViewerIcons utility.
		 * @private
		 * @return {SVGElement} Pencil icon
		 */
		_createPencilIcon() {
			if ( window.Layers && window.Layers.ViewerIcons ) {
				return window.Layers.ViewerIcons.createPencilIcon( { size: 16, color: '#fff' } );
			}
			return document.createElementNS( SVG_NS, 'svg' );
		}

		/**
		 * Create expand/fullscreen icon SVG.
		 * Delegates to shared ViewerIcons utility.
		 * @private
		 * @return {SVGElement} Expand icon
		 */
		_createExpandIcon() {
			if ( window.Layers && window.Layers.ViewerIcons ) {
				return window.Layers.ViewerIcons.createExpandIcon( { size: 16, color: '#fff' } );
			}
			return document.createElementNS( SVG_NS, 'svg' );
		}

		/**
		 * Attach mouse/touch event listeners for show/hide
		 * @private
		 */
		attachEventListeners() {
			this.boundMouseEnter = () => this._showOverlay();
			this.boundMouseLeave = ( e ) => {
				if ( !this.containsFocus( e.relatedTarget ) ) { this._hideOverlay(); }
			};
			this.boundTouchStart = ( e ) => this._handleTouchStart( e );
			this.boundFocusOut = ( e ) => {
				// Hiding the active button on window blur makes Chrome drop focus on return.
				if ( !e.relatedTarget && e.target === document.activeElement &&
					this.overlay?.contains( e.target ) && !document.hasFocus() ) {
					return;
				}
				if ( !this.containsFocus( e.relatedTarget ) ) {
					this._hideOverlay( true );
				}
			};

			const revealOnTab = ( event ) => {
				if ( event.key === 'Tab' && !event.shiftKey && this.overlay.hidden ) {
					this._showOverlay();
				}
			};
			const hosts = this.actionHost.contains( this.container ) ? [ this.actionHost ] :
				[ this.container, this.actionHost ];
			for ( const host of hosts ) {
				this._listen( host, 'mouseenter', this.boundMouseEnter );
				this._listen( host, 'mouseleave', this.boundMouseLeave );
				this._listen( host, 'touchstart', this.boundTouchStart, { passive: true } );
				this._listen( host, 'touchmove', ( e ) => this._handleTouchMove( e ), { passive: true } );
				this._listen( host, 'touchend', () => this._handleTouchEnd(), { passive: true } );
				this._listen( host, 'touchcancel', () => {
					this.touchGesture = null;
					this.pendingTouchClick = 0;
				}, { passive: true } );
				this._listen( host, 'click', ( e ) => this._handleTouchClick( e ), { capture: true } );
				this._listen( host, 'focusin', this.boundMouseEnter );
				this._listen( host, 'focusout', this.boundFocusOut );
				this._listen( host, 'keydown', revealOnTab );
			}
			if ( this.nativeLink && !hosts.some( host => host.contains( this.nativeLink ) ) ) {
				this._listen( this.nativeLink, 'focusin', event => {
					if ( event.target === this.nativeLink ) { this._showOverlay(); }
				} );
				this._listen( this.nativeLink, 'focusout', event => {
					if ( event.target === this.nativeLink ) { this.boundFocusOut( event ); }
				} );
				this._listen( this.nativeLink, 'keydown', revealOnTab );
			}
		}

		/**
		 * Show the overlay
		 * @private
		 */
		_showOverlay() {
			if ( this.overlay ) {
				if ( positioned.has( this.actionHost ) ) { this.positionExternalHost(); }
				if ( !this.overlay ) { return; }
				document.addEventListener( 'keydown', dismissActions );
				this.overlay.hidden = false;
				this.overlay.classList.add( 'layers-viewer-overlay--visible' );
			}
		}

		/**
		 * Hide the overlay
		 * @private
		 * @param {boolean} [force=false] Focus is leaving the host
		 */
		_hideOverlay( force = false ) {
			if ( !force && this.containsFocus( document.activeElement ) ) {
				return;
			}
			if ( this.overlay ) {
				this.overlay.classList.remove( 'layers-viewer-overlay--visible' );
			}
		}

		/**
		 * Handle touch start for mobile
		 * @private
		 * @param {TouchEvent} e Touch event
		 */
		_handleTouchStart( e ) {
			if ( this.destroyed || ( positioned.has( this.actionHost ) && !this.validExternalOccurrence() ) ) {
				return;
			}
			const touch = e && e.touches && e.touches.length === 1 ? e.touches[ 0 ] : null;
			this.pendingTouchClick = 0;
			this.touchGesture = touch ? {
				id: touch.identifier, x: touch.clientX, y: touch.clientY,
				reveal: this.overlay && !this.overlay.classList.contains( 'layers-viewer-overlay--visible' ) &&
					!this.overlay.contains( e.target ) &&
					!e.target?.closest?.( '.layers-inline-link' )
			} : null;
			// Show overlay on touch
			this._showOverlay();

			// Clear existing timeout
			if ( this.touchTimeout ) {
				clearTimeout( this.touchTimeout );
			}

			// Auto-hide after 3 seconds
			this.touchTimeout = setTimeout( () => {
				this._hideOverlay();
				this.touchTimeout = null;
			}, 3000 );
		}

		/** @param {TouchEvent} e Passive movement tracking; never prevents scrolling. */
		_handleTouchMove( e ) {
			if ( !this.touchGesture ) {
				return;
			}
			const touch = Array.from( e.touches ).find( ( item ) => item.identifier === this.touchGesture.id );
			if ( !touch || e.touches.length !== 1 ||
				Math.hypot( touch.clientX - this.touchGesture.x, touch.clientY - this.touchGesture.y ) > 10 ) {
				this.touchGesture = null;
			}
		}

		/** Suppress only the compatibility click from an unmoved first host tap. */
		_handleTouchEnd() {
			this.pendingTouchClick = this.touchGesture && this.touchGesture.reveal ? Date.now() + 800 : 0;
			this.touchGesture = null;
		}

		/** @param {MouseEvent} e Preserve overlay controls, keyboard and mouse/modified activation. */
		_handleTouchClick( e ) {
			if ( this.destroyed || !this.pendingTouchClick || Date.now() > this.pendingTouchClick ||
				this.overlay.contains( e.target ) || e.detail === 0 || e.button !== 0 ||
				e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.pointerType === 'mouse' ||
				( e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents === false ) ) {
				return;
			}
			this.pendingTouchClick = 0;
			e.preventDefault();
			e.stopPropagation();
		}

		/**
		 * Handle edit button click
		 * @private
		 * @param {HTMLElement} [opener] Activating control
		 */
		_handleEditClick( opener ) {
			if ( this.destroyed || ( positioned.has( this.actionHost ) && !this.validExternalOccurrence() ) ) {
				return;
			}
			if ( this.callbackMode ) {
				return this.canEdit ? this._dispatchCallback( this.onEdit, opener ) : undefined;
			}
			if ( this.layerSetId !== undefined ) {
				if ( this.checkingEdit ) { return this.checkingEdit; }
				const adapter = window.Layers.Viewer.LegacyRowViewerAdapter;
				this.checkingEdit = adapter.readInfo( this.filename, this.layerSetId, this.page ).then( info => {
					if ( this.destroyed || ( positioned.has( this.actionHost ) && !this.validExternalOccurrence() ) ) { return; }
					const name = info.layerset.name || info.layerset.setName;
					if ( !adapter.matches( info, this.layerSetId, this.page, true ) || typeof name !== 'string' || !name ) {
						throw new Error( 'layers-revision-unavailable' );
					}
					this.setname = name;
					this.autoCreate = false;
					this._openLegacyEditor();
				} ).catch( () => {
					if ( !this.destroyed ) { mw.notify( mw.msg( 'layers-revision-unavailable' ), { type: 'error' } ); }
				} ).finally( () => { this.checkingEdit = null; } );
				return this.checkingEdit;
			}
			if ( this.deferredSelection ) {
				if ( this.checkingEdit ) { return this.checkingEdit; }
				const reader = window.Layers.Viewer.LegacyDeferredReader;
				const selection = this.currentDeferredSelection();
				if ( !selection ) { mw.notify( mw.msg( 'layers-revision-unavailable' ), { type: 'error' } ); return; }
				this.checkingEdit = new mw.Api().get( reader.params( selection ) ).then( data => {
					if ( this.destroyed || ( positioned.has( this.actionHost ) && !this.validExternalOccurrence() ) ) { return; }
					if ( JSON.stringify( this.currentDeferredSelection() ) !== JSON.stringify( selection ) ) {
						throw new Error( 'layers-revision-unavailable' );
					}
					const row = reader.admittedInfo( data, selection ).layerset;
					if ( row === null && !this.autoCreate ) { throw new Error( 'layers-revision-unavailable' ); }
					if ( row ) { this.setname = row.name; this.autoCreate = false; }
					this._openLegacyEditor();
				} ).catch( () => {
					if ( !this.destroyed ) { mw.notify( mw.msg( 'layers-revision-unavailable' ), { type: 'error' } ); }
				} ).finally( () => { this.checkingEdit = null; } );
				return this.checkingEdit;
			}
			this._openLegacyEditor();
		}

		currentDeferredSelection() {
			const reader = window.Layers.Viewer.LegacyDeferredReader;
			const selection = reader?.selection( this.imageElement );
			return selection && this.imageElement.layersDeferredAdmission === reader.signature( this.imageElement, selection ) ?
				{ ...selection, setName: this.setname || selection.setName } : null;
		}

		_openLegacyEditor() {
			this.debugLog( 'Edit clicked for', this.filename, 'autoCreate:', this.autoCreate );

			// Check if modal editor is available and preferred
			const useModal = this._shouldUseModal();

			if ( useModal && typeof window !== 'undefined' && window.Layers &&
				window.Layers.Modal && window.Layers.Modal.LayersEditorModal ) {
				// Open in modal - build URL with autocreate flag included
				const modal = new window.Layers.Modal.LayersEditorModal();
				const editorUrl = this._buildEditUrl() + '&modal=1';
				modal.open( this.filename, this.setname, editorUrl ).then( ( result ) => {
					if ( result && result.saved ) {
						// Refresh viewers when modal closes after save
						if ( typeof mw !== 'undefined' && mw.layers && mw.layers.viewerManager ) {
							mw.layers.viewerManager.refreshAllViewers();
						}
					}
				} );
			} else {
				// Navigate to editor page
				const editUrl = this._buildEditUrl();
				window.location.href = editUrl;
			}
		}

		/**
		 * Check if modal editor should be used
		 * @private
		 * @return {boolean} True if modal should be used
		 */
		_shouldUseModal() {
			// Use modal if we're not already on the File: page
			// This prevents disrupting user context
			if ( typeof mw === 'undefined' || !mw.config ) {
				return false;
			}

			const canonNs = mw.config.get( 'wgCanonicalNamespace' ) || '';

			// Don't use modal on the File: page itself (user can use the tab)
			if ( canonNs === 'File' ) {
				return false;
			}

			// Check if modal module is available
			return !!( typeof window !== 'undefined' && window.Layers &&
				window.Layers.Modal && window.Layers.Modal.LayersEditorModal );
		}

		/**
		 * Build the editor URL
		 * @private
		 * @return {string} Editor URL
		 */
		_buildEditUrl() {
			// Full-page editing returns to the embedding page; File-page entry keeps its own fallback.
			const returnTitle = typeof mw !== 'undefined' && mw.config &&
				typeof mw.config.get === 'function' && mw.config.get( 'wgCanonicalNamespace' ) !== 'File' ?
				mw.config.get( 'wgPageName' ) : null;
			const hasReturnTitle = typeof returnTitle === 'string' && returnTitle.length > 0;
			if ( typeof mw === 'undefined' || !mw.util ) {
				// Fallback URL construction
				let url = '/wiki/File:' + encodeURIComponent( this.filename ) +
					'?action=editlayers&setname=' + encodeURIComponent( this.setname );
				if ( this.page > 1 ) {
					url += '&page=' + encodeURIComponent( this.page );
				}
				if ( this.layerSetId !== undefined ) { url += '&layersetid=' + encodeURIComponent( this.layerSetId ); }
				if ( this.deferredSelection ) { url += '&sourcewitness=' + encodeURIComponent( this.deferredSelection.sourceWitness ); }
				if ( this.autoCreate ) {
					url += '&autocreate=1';
				}
				if ( hasReturnTitle ) {
					url += '&returnto=' + encodeURIComponent( returnTitle );
				}
				return url;
			}

			const params = new URLSearchParams( {
				action: 'editlayers'
			} );
			if ( this.layerSetId !== undefined || this.deferredSelection || isSpecificSetName( this.setname ) ) {
				params.set( 'setname', this.setname );
			}
			if ( this.layerSetId !== undefined ) { params.set( 'layersetid', String( this.layerSetId ) ); }
			if ( this.deferredSelection ) { params.set( 'sourcewitness', this.deferredSelection.sourceWitness ); }
			if ( this.page > 1 ) {
				params.set( 'page', String( this.page ) );
			}
			// Include autocreate flag for non-existent sets
			if ( this.autoCreate ) {
				params.set( 'autocreate', '1' );
			}

			if ( hasReturnTitle ) {
				params.set( 'returnto', returnTitle );
			}

			// mw.util.getUrl may return URL with query string (e.g., index.php?title=...)
			// so we need to use & if ? already exists
			const baseUrl = mw.util.getUrl( 'File:' + this.filename );
			const separator = baseUrl.includes( '?' ) ? '&' : '?';
			return baseUrl + separator + params.toString();
		}

		/**
		 * Handle view/expand button click
		 * @private
		 * @param {HTMLElement} [opener] Activating control
		 */
		_handleViewClick( opener ) {
			if ( this.destroyed || ( positioned.has( this.actionHost ) && !this.validExternalOccurrence() ) ) {
				return;
			}
			if ( this.callbackMode ) {
				return this._dispatchCallback( this.onView, opener );
			}
			if ( this.deferredSelection && !this.currentDeferredSelection() ) {
				mw.notify( mw.msg( 'layers-revision-unavailable' ), { type: 'error' } );
				return;
			}
			this.debugLog( 'View clicked for', this.filename );
			const requirePrivateSource = this.imageElement.layersExactSource?.adapter.requirePrivateSource ||
				window.Layers?.Viewer?.LegacyRowViewerAdapter?.requiresPrivateSource( this.imageElement );

			// Use the singleton lightbox instance (avoids leaking DOM/listeners)
			if ( typeof window !== 'undefined' && window.Layers &&
				window.Layers.lightbox ) {
				window.Layers.lightbox.open( {
					opener,
					filename: this.filename,
					setName: this.setname,
					layerSetId: this.layerSetId,
					...( requirePrivateSource ? { requirePrivateSource } : {} ),
					page: this.page,
					imageUrl: this.imageElement.src,
					...( this.deferredSelection ? { sourceWitness: this.deferredSelection.sourceWitness } : {} )
				} );
				return;
			}

			// Fallback: open image in new tab/File page
			if ( requirePrivateSource ) { return; }
			if ( this.layerSetId !== undefined && typeof mw !== 'undefined' && mw.util ) {
				window.open( mw.util.getUrl( 'Special:SharedLayerHistory', { file: this.filename, view: this.layerSetId } ),
					'_blank', 'noopener,noreferrer' );
				return;
			}
			if ( typeof mw !== 'undefined' && mw.util ) {
				const fileUrl = this.deferredSelection ? mw.util.getUrl( 'File:' + this.filename, {
					layers: this.setname ? 'name:' + this.setname : 'on', sourcewitness: this.deferredSelection.sourceWitness,
					page: this.page
				} ) : mw.util.getUrl( 'File:' + this.filename ) + '?layers=on';
				window.open( fileUrl, '_blank', 'noopener,noreferrer' );
			} else {
				// Basic fallback
				window.open( this.imageElement.src, '_blank', 'noopener,noreferrer' );
			}
		}

		/**
		 * @private
		 * @param {Function} callback Caller-owned route
		 * @param {HTMLElement} opener Activating control
		 * @return {Promise|undefined} Settled callback, without legacy fallback
		 */
		_dispatchCallback( callback, opener ) {
			if ( typeof callback !== 'function' ) {
				return;
			}
			try {
				return Promise.resolve( callback( opener ) ).catch( ( error ) => {
					this.debugLog( 'Overlay callback failed', error );
				} );
			} catch ( error ) {
				this.debugLog( 'Overlay callback failed', error );
			}
		}

		/**
		 * Clean up the overlay and event listeners
		 */
		destroy() {
			const focusedLink = this.nativeLink && ( document.activeElement === this.nativeLink ||
				this.overlay?.contains( document.activeElement ) );
			this.destroyed = true;
			if ( this.touchTimeout ) {
				clearTimeout( this.touchTimeout );
				this.touchTimeout = null;
			}

			for ( const { element, type, handler, options } of this.listeners ) {
				element.removeEventListener( type, handler, options );
			}
			this.listeners = [];
			unwatchPosition( this );

			if ( this.overlay && this.overlay.parentNode ) {
				this.overlay.parentNode.removeChild( this.overlay );
			}
			actionOverlays.delete( this.overlay );

			if ( this.container ) {
				if ( this.addedTabIndex && this.focusEntry.getAttribute( 'tabindex' ) === '0' ) {
					if ( this.originalTabIndex === null ) {
						this.focusEntry.removeAttribute( 'tabindex' );
					} else {
						this.focusEntry.setAttribute( 'tabindex', this.originalTabIndex );
					}
				}
				if ( hostOverlays.get( this.container ) === this ) {
					hostOverlays.delete( this.container );
				}
			}
			if ( this.invertedMedia && this.nativeLink.parentElement === this.invertedParent &&
				this.container.contains( this.nativeLink ) && this.container.parentNode &&
				( this.invertedMedia.parentNode === this.nativeLink || !this.invertedMedia.isConnected ) ) {
				const link = this.nativeLink;
				if ( this.invertedMedia.parentNode === link ) { link.replaceWith( this.invertedMedia ); }
				this.container.replaceWith( link );
				link.appendChild( this.container );
			}
			if ( this.actionHost && this.actionHost !== this.container ) {
				this.actionHost.replaceWith( ...this.actionHost.childNodes );
			}
			if ( this.ownedLinkClass ) { this.nativeLink.classList.remove( 'layers-viewer-native-media-link' ); }
			if ( this.ownedLinkLabel &&
				this.nativeLink.getAttribute( this.ownedLinkLabel.attribute ) === this.ownedLinkLabel.name ) {
				this.nativeLink.removeAttribute( this.ownedLinkLabel.attribute );
			}
			this.ownedLinkClass = false;
			this.ownedLinkLabel = null;
			if ( focusedLink && this.nativeLink.isConnected && document.activeElement === document.body ) {
				this.nativeLink.focus( { preventScroll: true } );
			}
			this.invertedMedia = this.invertedParent = this.externalMedia = null;
			this.actionHost = this.focusEntry = this.nativeLink = null;
			this._pdfClickTarget = null;
			this._boundPdfClick = null;

			this.overlay = null;
			this.boundMouseEnter = null;
			this.boundMouseLeave = null;
			this.boundTouchStart = null;
			this.boundFocusOut = null;
			this.container = null;
			this.imageElement = null;
			this.onEdit = null;
			this.onView = null;
		}
	}

	// Export to window.Layers namespace
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Viewer = window.Layers.Viewer || {};
		window.Layers.Viewer.Overlay = ViewerOverlay;
	}

	// CommonJS export for Jest testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = ViewerOverlay;
	}

}() );
