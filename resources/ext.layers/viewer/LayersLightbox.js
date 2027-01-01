/**
 * Layers Lightbox - Full-screen viewer with layer overlay
 *
 * Opens a modal lightbox showing the full-size image with layers rendered on top.
 * Triggered by images with layerslink=viewer|lightbox parameter.
 *
 * @module viewer/LayersLightbox
 */
( function () {
	'use strict';

	/**
	 * Fit margins in CSS pixels. Keep in sync with LayersLightbox.css.
	 */
	const EDGE_MARGIN = 16;
	const TOOLBAR_GAP = 12;
	const PDF_ZOOM_DELAY_MS = 75;

	/**
	 * Distinguish a named set from a generic wikitext intent such as 'on'.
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
	 * How long to wait for the composited page images to decode inside the print
	 * document before opening the print dialog anyway. Bounded so one image that
	 * never settles cannot strand the user on a dead Print button.
	 *
	 * @type {number}
	 */
	const IMAGE_DECODE_TIMEOUT_MS = 5000;

	// Helper to resolve classes from namespace with global fallback
	const getClass = window.layersGetClass || function ( namespacePath, globalName ) {
		if ( window.Layers ) {
			const parts = namespacePath.split( '.' );
			let obj = window.Layers;
			for ( const part of parts ) {
				if ( obj && obj[ part ] ) {
					obj = obj[ part ];
				} else {
					break;
				}
			}
			if ( typeof obj === 'function' ) {
				return obj;
			}
		}
		return window[ globalName ];
	};

	/**
	 * LayersLightbox class - Modal viewer for full-size layered images
	 */
	class LayersLightbox {
		/**
		 * Create a LayersLightbox instance
		 *
		 * @param {Object} options Configuration options
		 * @param {boolean} [options.debug=false] Enable debug logging
		 */
		constructor( options = {} ) {
			this.debug = options.debug || false;
			this.overlay = null;
			this.container = null;
			this.viewer = null;
			this.isOpen = false;
			this.boundKeyHandler = null;
			this.boundClickHandler = null;
			this.closeTimeoutId = null; // Track animation timeout for cleanup
		}

		/**
		 * Debug logging utility
		 *
		 * @param {...any} args Arguments to log
		 * @private
		 */
		debugLog( ...args ) {
			if ( this.debug && typeof mw !== 'undefined' && mw.log ) {
				mw.log( '[LayersLightbox]', ...args );
			}
		}

		/**
		 * Get localized message
		 *
		 * @param {string} key Message key
		 * @param {string} fallback Fallback text
		 * @return {string} Localized message
		 * @private
		 */
		getMessage( key, fallback ) {
			if ( typeof mw !== 'undefined' && mw.message ) {
				const msg = mw.message( key );
				if ( msg.exists() ) {
					return msg.text();
				}
			}
			return fallback;
		}

		/**
		 * Open the lightbox with a specific image and layers
		 *
		 * @param {Object} config Configuration for what to show
		 * @param {string} config.filename The filename to load
		 * @param {string} [config.setName] Optional layer set name
		 * @param {string} [config.imageUrl] Full-size image URL (if known)
		 * @param {Object} [config.layerData] Pre-loaded layer data (if available)
		 * @param {boolean} [config.isSlide] Slides use supplied layer data
		 *   for Print and Download because they have no File: page.
		 */
		open( config ) {
			const witnessed = config.requirePrivateSource && config.layerSetId === undefined && !!config.sourceWitness;
			if ( config.requirePrivateSource && !config.layerSetId && !witnessed ) { return; }
			// A fading viewer has already released its content.
			if ( this.closeTimeoutId ) {
				clearTimeout( this.closeTimeoutId );
				this.closeTimeoutId = null;
				this.overlay?.remove();
			}
			if ( this.isOpen ) {
				this.close( true );
			}

			this.debugLog( 'Opening lightbox for:', config.filename );

			// Keep the file and layer set together across PDF turns.
			this.filename = config.filename;
			// Retained legacy rows use the same exact-viewer and strict export lifecycle.
			this.pageOwned = config.pageOwned || ( witnessed ?
				new window.Layers.Viewer.LegacyWitnessedViewerAdapter( config ) : ( config.layerSetId === undefined ? null :
					new window.Layers.Viewer.LegacyRowViewerAdapter( config ) ) );
			this._revisionUnavailable = false;
			this._pdfReady = false;
			this.explicitEmpty = config.explicitEmpty === true;
			this.opener = config.opener || document.activeElement;
			// Keep the opener accessible to Narrator across window switches.
			this._openerControls = this.opener?.closest( '.layers-viewer-overlay, .layers-slide-overlay' );
			if ( this._openerControls ) {
				this._openerControls.hidden = false;
				this._openerControls.classList.add( 'layers-returning-focus' );
			}
			this._sessionToken = ( this._sessionToken || 0 ) + 1;
			this._pageOwnedViewerData = null;
			this._pageOwnedWidth = 0;
			this._exporting = null;
			this.setName = config.setName || null;
			this.sourceWitness = config.sourceWitness || null;
			this.sourcePdfUrl = null;
			this.sourcePdfAssetUrl = null;
			this.currentPage = parseInt( config.page, 10 ) > 1 ? parseInt( config.page, 10 ) : 1;
			this.pageCount = 1;
			this.isSlide = config.isSlide === true;

			// Reuse supplied content for exports, including slides with no backing file.
			this.presetImageUrl = config.imageUrl || null;
			this.presetLayerData = config.layerData || null;

			// Only PDFs can use the client-side renderer.
			this.isPdf = !this.isSlide && /\.pdf$/i.test( String( config.filename || '' ) );
			if ( this.pageOwned ) {
				this.isPdf = this.pageOwned.bundle.surface.kind === 'pdf';
				this.isSlide = this.pageOwned.bundle.surface.kind === 'slide';
			}
			// Drop the previous document's pdf.js cache.
			this._pdfRendererResolved = false;

			this.zoom = 1;
			this.panX = 0;
			this.panY = 0;

			this.createOverlay();
			this.updateToolbar();
			this.showLoading();

			this.isOpen = true;
			this._pdfSpeechAt = this.isPdf ? performance.now() + 600 : 0;
			if ( this.pageOwned ) {
				this._loadPromise = this.loadPageOwned( null );
			} else if ( this.explicitEmpty ) {
				this.isPdf = false;
				this.isSlide = config.kind === 'slide';
				this.presetImageUrl = config.kind === 'image' ? config.imageUrl : null;
				this.presetLayerData = { layers: [], baseWidth: config.baseWidth, baseHeight: config.baseHeight,
					backgroundVisible: true, backgroundOpacity: 1 };
				if ( this.isSlide && Number.isInteger( config.baseWidth ) && Number.isInteger( config.baseHeight ) &&
					config.baseWidth > 0 && config.baseHeight > 0 ) {
					const canvas = document.createElement( 'canvas' );
					canvas.width = config.baseWidth;
					canvas.height = config.baseHeight;
					const context = canvas.getContext( '2d' );
					context.fillStyle = config.backgroundColor || '#ffffff';
					context.fillRect( 0, 0, canvas.width, canvas.height );
					this.presetImageUrl = canvas.toDataURL( 'image/png' );
				}
				if ( this.presetImageUrl ) {
					this.renderViewer( this.presetImageUrl, this.presetLayerData );
				} else {
					this.showError( this.getMessage( 'layers-page-history-render-failed', 'Failed to load layer data' ) );
				}
			} else if ( config.layerData && config.imageUrl && !this.isPdf && !this.sourceWitness ) {
				this.renderViewer( config.imageUrl, config.layerData );
			} else {
				// Fetch via API
				this._loadPromise = this.fetchAndRender( config.filename, config.setName, this.currentPage );
			}

			this.overlay.querySelector( '.layers-lightbox-close' ).focus();
		}

		loadPageOwned( page, targetWidth = 1600 ) {
			const context = this.pageOwned;
			const session = this._sessionToken;
			const token = this._fetchToken = ( this._fetchToken || 0 ) + 1;
			this._pageRenderController?.abort();
			const controller = this._pageRenderController = new AbortController();
			const current = () => this.isOpen && this.pageOwned === context &&
				this._sessionToken === session && this._fetchToken === token && !controller.signal.aborted;
			const refresh = page === null || ( context.legacyRow && !context.witnessed && targetWidth === 1600 );
			return ( refresh ? this.readRevision( context, current ) : Promise.resolve( this._pageOwnedViewerData ) )
				.then( ( viewer ) => {
					if ( !current() ) {
						return null;
					}
					// Export refusals follow the normal alert timing after a successful read.
					this._pdfSpeechAt = 0;
					this._pageOwnedViewerData = viewer;
					this.pageCount = viewer.pageCount;
					this.currentPage = page === null ? viewer.initialPage : page;
					this.updateToolbar();
					return context.loadPage( viewer, this.currentPage, targetWidth, controller.signal );
				} ).then( ( result ) => {
					if ( current() && result ) {
						if ( result.incomplete ) {
							window.Layers.WikiImages.notify( result.failures );
						}
						this._pageOwnedWidth = targetWidth;
						this.renderViewer( result.imageUrl, result.layerData );
						if ( targetWidth === 1600 ) { this.queuePdfZoom(); }
					}
				} ).catch( ( error ) => {
					if ( current() ) {
						if ( context.witnessed &&
							( error === 'layers-revision-unavailable' || error?.message === 'layers-revision-unavailable' ) ) {
							if ( !this._revisionUnavailable ) { this.refuseRevision(); }
						} else if ( this.isPdf && window.Layers.Viewer.PdfRenderer?.isSavedPdfRateLimit?.( error ) ) {
							this.showError( this.getMessage( 'layers-pdf-view-rate-limited',
								'The PDF viewing limit has been reached. Close the viewer, wait a moment, then try again.' ), true );
						} else {
							this.showError( this.getMessage( 'layers-page-history-render-failed', 'Failed to load layer data' ) );
						}
					}
				} ).finally( () => {
					if ( this._pageRenderController === controller ) { this._pageRenderController = null; }
				} );
		}

		/**
		 * Create the lightbox overlay structure
		 * @private
		 */
		createOverlay() {
			this.overlay = document.createElement( 'div' );
			this.overlay.className = 'layers-lightbox-overlay';
			this.overlay.setAttribute( 'role', 'dialog' );
			this.overlay.setAttribute( 'aria-modal', 'true' );
			this.overlay.setAttribute( 'aria-label', this.getMessage( 'layers-link-viewer-title', 'Layers Viewer' ) );

			this.container = document.createElement( 'div' );
			this.container.className = 'layers-lightbox-container';

			const closeBtn = document.createElement( 'button' );
			closeBtn.className = 'layers-lightbox-close';
			closeBtn.type = 'button';
			closeBtn.innerHTML = '&times;';
			closeBtn.setAttribute( 'aria-label', this.getMessage( 'layers-lightbox-close', 'Close' ) );
			closeBtn.title = this.getMessage( 'layers-lightbox-close-tooltip', 'Close viewer (Escape)' );

			this.imageWrapper = document.createElement( 'div' );
			this.imageWrapper.className = 'layers-lightbox-image-wrapper';

			// Create toolbar (page navigation for multi-page files + print).
			// Hidden until we know there is something to show (pageCount > 1
			// enables paging; the print button is always available once loaded).
			this.toolbar = document.createElement( 'div' );
			this.toolbar.className = 'layers-lightbox-toolbar';

			// --- Zoom controls (always available) ---
			this.zoomOutBtn = document.createElement( 'button' );
			this.zoomOutBtn.type = 'button';
			this.zoomOutBtn.className = 'layers-lightbox-zoom-out';
			this.zoomOutBtn.innerHTML = '&#8722;';
			this.zoomOutBtn.setAttribute( 'aria-label', this.getMessage( 'layers-zoom-out', 'Zoom out' ) );
			this.zoomOutBtn.title = this.getMessage( 'layers-zoom-out', 'Zoom out' );
			this.zoomOutBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.zoomBy( 1 / 1.25 );
			} );

			this.zoomIndicator = document.createElement( 'button' );
			this.zoomIndicator.type = 'button';
			this.zoomIndicator.className = 'layers-lightbox-zoom-indicator';
			this.zoomIndicator.title = this.getMessage( 'layers-zoom-reset', 'Reset zoom' );
			this.zoomIndicator.setAttribute( 'aria-live', 'polite' );
			this.zoomIndicator.setAttribute( 'aria-atomic', 'true' );
			this.zoomIndicator.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.resetZoom();
			} );

			this.zoomInBtn = document.createElement( 'button' );
			this.zoomInBtn.type = 'button';
			this.zoomInBtn.className = 'layers-lightbox-zoom-in';
			this.zoomInBtn.innerHTML = '&#43;';
			this.zoomInBtn.setAttribute( 'aria-label', this.getMessage( 'layers-zoom-in', 'Zoom in' ) );
			this.zoomInBtn.title = this.getMessage( 'layers-zoom-in', 'Zoom in' );
			this.zoomInBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.zoomBy( 1.25 );
			} );

			this.fitBtn = document.createElement( 'button' );
			this.fitBtn.type = 'button';
			this.fitBtn.className = 'layers-lightbox-zoom-fit';
			this.fitBtn.textContent = this.getMessage( 'layers-lightbox-fit', 'Fit' );
			this.fitBtn.setAttribute( 'aria-label', this.getMessage( 'layers-zoom-fit', 'Fit to Window' ) );
			this.fitBtn.title = this.getMessage( 'layers-zoom-fit', 'Fit to Window' ) + ' (F)';
			this.fitBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.fitToScreen();
			} );

			const zoomSep = document.createElement( 'span' );
			zoomSep.className = 'layers-lightbox-toolbar-sep';

			this.prevBtn = document.createElement( 'button' );
			this.prevBtn.type = 'button';
			this.prevBtn.className = 'layers-lightbox-page-prev';
			this.prevBtn.innerHTML = '&#8249;';
			this.prevBtn.setAttribute( 'aria-label', this.getMessage( 'layers-page-prev', 'Previous page' ) );
			this.prevBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.goToPage( this.currentPage - 1 );
			} );

			this.pageIndicator = document.createElement( 'span' );
			this.pageIndicator.className = 'layers-lightbox-page-indicator';
			this.pageIndicator.setAttribute( 'role', 'status' );

			this.nextBtn = document.createElement( 'button' );
			this.nextBtn.type = 'button';
			this.nextBtn.className = 'layers-lightbox-page-next';
			this.nextBtn.innerHTML = '&#8250;';
			this.nextBtn.setAttribute( 'aria-label', this.getMessage( 'layers-page-next', 'Next page' ) );
			this.nextBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.goToPage( this.currentPage + 1 );
			} );

			this.printBtn = document.createElement( 'button' );
			this.printBtn.type = 'button';
			this.printBtn.className = 'layers-lightbox-print';
			this.printBtn.textContent = this.getMessage( 'layers-lightbox-print', 'Print' );
			this.printBtn.title = this.getMessage(
				'layers-lightbox-print-tooltip', 'Print the marked-up document'
			);
			this.printBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.printDocument();
			} );

			this.downloadPngBtn = document.createElement( 'button' );
			this.downloadPngBtn.type = 'button';
			this.downloadPngBtn.className = 'layers-lightbox-download-png';
			this.downloadPngBtn.textContent = this.getMessage( 'layers-lightbox-download-png', 'Download PNG' );
			this.downloadPngBtn.title = this.getMessage(
				'layers-lightbox-download-png-tooltip', 'Download the image or slide with its layers as a PNG'
			);
			this.downloadPngBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.downloadPng();
			} );

			this.downloadBtn = document.createElement( 'button' );
			this.downloadBtn.type = 'button';
			this.downloadBtn.className = 'layers-lightbox-download';
			this.downloadBtn.textContent = this.getMessage(
				'layers-lightbox-download-pdf', 'Download PDF'
			);
			this.downloadBtn.title = this.getMessage(
				'layers-lightbox-download-tooltip',
				'Download the marked-up document as a PDF'
			);
			this.downloadBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				this.downloadPdf();
			} );

			this.toolbar.appendChild( this.zoomOutBtn );
			this.toolbar.appendChild( this.zoomIndicator );
			this.toolbar.appendChild( this.zoomInBtn );
			this.toolbar.appendChild( this.fitBtn );
			this.toolbar.appendChild( zoomSep );
			this.toolbar.appendChild( this.prevBtn );
			this.toolbar.appendChild( this.pageIndicator );
			this.toolbar.appendChild( this.nextBtn );
			this.toolbar.appendChild( this.printBtn );
			this.toolbar.appendChild( this.downloadPngBtn );
			this.toolbar.appendChild( this.downloadBtn );

			// Keep viewport controls outside the stage. CSS zoom changes
			// its painted size without moving the layout box.
			this.container.appendChild( this.imageWrapper );
			this.overlay.appendChild( this.container );
			this.overlay.appendChild( this.toolbar );
			this.overlay.appendChild( closeBtn );
			this.loadingStatus = document.createElement( 'span' );
			this.loadingStatus.className = 'layers-lightbox-status';
			this.loadingStatus.setAttribute( 'role', 'status' );
			this.overlay.appendChild( this.loadingStatus );
			document.body.appendChild( this.overlay );
			const PanController = getClass( 'Viewer.PanController', 'LayersPanController' );
			this.panController = typeof PanController === 'function' ? new PanController( this ) : null;
			const ToolbarController = getClass( 'Viewer.ToolbarController', 'LayersToolbarController' );
			this.toolbarController = typeof ToolbarController === 'function' ? new ToolbarController( this ) : null;

			// Add event listeners
			this.boundKeyHandler = ( e ) => this.handleKeyDown( e );
			this.boundClickHandler = ( e ) => this.handleClick( e );

			document.addEventListener( 'keydown', this.boundKeyHandler );
			this.overlay.addEventListener( 'click', this.boundClickHandler );
			closeBtn.addEventListener( 'click', () => this.close() );

			// Zoom + pan interaction. The wheel listens on the whole overlay, not
			// just the image: in a full-screen viewer the dark surround is part of
			// the canvas as far as the user is concerned, and a wheel that only
			// worked while the pointer happened to be over the picture felt broken.
			this.boundWheelHandler = ( e ) => this.handleWheel( e );
			this.boundPanStart = ( e ) => this.startPan( e );
			this.boundPanMove = ( e ) => this.movePan( e );
			this.boundPanEnd = () => this.endPan();
			this.overlay.addEventListener( 'wheel', this.boundWheelHandler, { passive: false } );
			this.imageWrapper.addEventListener( 'mousedown', this.boundPanStart );
			document.addEventListener( 'mousemove', this.boundPanMove );
			document.addEventListener( 'mouseup', this.boundPanEnd );

			// Retain inline overflow through a reopen during the fade.
			const bodyStyle = document.body.style;
			this.bodyOverflow = this.bodyOverflow || [ 'overflow', 'overflow-x', 'overflow-y' ].map( ( name ) =>
				[ name, bodyStyle.getPropertyValue( name ), bodyStyle.getPropertyPriority( name ) ] );
			bodyStyle.overflow = 'hidden';
			this.watchVisibleViewport();

			// Reflect the initial (unzoomed) transform + indicator.
			this.applyTransform();

			// Force reflow and add visible class for animation
			this.overlay.offsetHeight;
			this.overlay.classList.add( 'layers-lightbox-visible' );
		}

		/** Fit normal-scale viewer chrome to the visible viewport. */
		watchVisibleViewport() {
			if ( this.observedViewportOverlay === this.overlay ) {
				return;
			}
			this.unwatchVisibleViewport();
			const viewport = window.visualViewport;
			if ( typeof viewport?.addEventListener !== 'function' || typeof viewport.removeEventListener !== 'function' ) {
				return;
			}
			this.visibleViewport = viewport;
			this.observedViewportOverlay = this.overlay;
			this.visibleViewportBounds = null;
			this.viewportFrame = null;
			this.onVisibleViewportChange = () => {
				if ( this.viewportFrame !== null ) {
					return;
				}
				this.viewportFrame = window.requestAnimationFrame( () => {
					this.viewportFrame = null;
					this.updateVisibleViewport();
				} );
			};
			viewport.addEventListener( 'resize', this.onVisibleViewportChange );
			viewport.addEventListener( 'scroll', this.onVisibleViewportChange );
			window.addEventListener( 'resize', this.onVisibleViewportChange );
			this.updateVisibleViewport();
		}

		updateVisibleViewport() {
			if ( !this.visibleViewport || !this.overlay ) {
				return;
			}
			const { width, height, offsetLeft, offsetTop, scale } = this.visibleViewport;
			// Preserve native pinch geometry until normal scale returns.
			if ( Number.isFinite( scale ) && scale > 0 && scale !== 1 ) {
				return;
			}
			const valid = scale === 1 && width > 0 && height > 0 &&
				[ width, height, offsetLeft, offsetTop ].every( Number.isFinite );
			const previous = this.visibleViewportBounds;
			let bounds = null;
			if ( valid ) {
				// RTL mobile overflow can expand the fixed layout to the left without a viewport event.
				// Measure from its stable inline-start edge, accounting for the previous inset.
				const rect = this.overlay.getBoundingClientRect();
				const rtl = window.getComputedStyle( this.overlay ).direction === 'rtl';
				const inlineStart = ( rtl ? rect.right - offsetLeft - width : offsetLeft - rect.left ) +
					( previous?.[ 0 ] || 0 );
				const top = offsetTop - rect.top + ( previous?.[ 1 ] || 0 );
				if ( Math.abs( width - window.innerWidth ) > 0.5 || Math.abs( height - window.innerHeight ) > 0.5 ||
					Math.abs( inlineStart ) > 0.5 || Math.abs( top ) > 0.5 ) {
					bounds = [ inlineStart, top, width, height ];
				}
			}
			if ( ( !bounds && !previous ) || ( bounds && previous &&
				bounds.every( ( value, i ) => i < 2 ? Math.abs( value - previous[ i ] ) < 0.5 : value === previous[ i ] ) ) ) {
				return;
			}
			this.visibleViewportBounds = bounds;
			this.overlay.classList.toggle( 'layers-lightbox-overlay--visual-viewport', !!bounds );
			[ 'inline-start', 'top', 'width', 'height' ].forEach( ( name, i ) => {
				const property = '--layers-lightbox-viewport-' + name;
				if ( bounds ) {
					this.overlay.style.setProperty( property, bounds[ i ] + 'px' );
				} else {
					this.overlay.style.removeProperty( property );
				}
			} );
			// Measure only after a size change.
			if ( !previous || !bounds || bounds[ 2 ] !== previous[ 2 ] || bounds[ 3 ] !== previous[ 3 ] ) {
				if ( this.toolbarController && this.toolbar?.contains( document.activeElement ) ) {
					this.toolbarController.reveal( document.activeElement );
				} else if ( this.toolbarController ) {
					this.toolbarController.update();
				} else {
					this.panController?.update();
				}
			}
		}

		/** Stop viewport updates, retaining fade geometry. */
		unwatchVisibleViewport() {
			if ( !this.onVisibleViewportChange ) {
				return;
			}
			this.visibleViewport.removeEventListener( 'resize', this.onVisibleViewportChange );
			this.visibleViewport.removeEventListener( 'scroll', this.onVisibleViewportChange );
			window.removeEventListener( 'resize', this.onVisibleViewportChange );
			if ( this.viewportFrame !== null ) {
				window.cancelAnimationFrame( this.viewportFrame );
				this.viewportFrame = null;
			}
			this.onVisibleViewportChange = null;
			this.visibleViewport = null;
			this.observedViewportOverlay = null;
			this.visibleViewportBounds = null;
		}

		/**
		 * Show loading indicator
		 * @private
		 */
		showLoading() {
			if ( !this.imageWrapper || this.imageWrapper.querySelector( '.layers-lightbox-loading' ) ) {
				return;
			}
			if ( this.viewer && typeof this.viewer.destroy === 'function' ) {
				this.viewer.destroy();
			}
			this.viewer = null;
			this.imageWrapper.innerHTML = '';
			const loading = document.createElement( 'div' );
			loading.className = 'layers-lightbox-loading';
			loading.textContent = this.getMessage( 'layers-lightbox-loading', 'Loading layers...' );
			loading.setAttribute( 'aria-hidden', 'true' );
			this.imageWrapper.appendChild( loading );
			setTimeout( () => {
				if ( this.isOpen && loading.parentNode === this.imageWrapper ) {
					this.loadingStatus.textContent = loading.textContent;
				}
			}, 300 );
		}

		/**
		 * Fetch layer data via API and render
		 *
		 * @param {string} filename The filename to fetch
		 * @param {string} [setName] Optional layer set name
		 * @private
		 */
		fetchAndRender( filename, setName, page ) {
			if ( this.isPdf ) {
				this._pdfReady = false;
				this.clearExportWarning();
				this.updateToolbar();
			}
			this._fetchToken = ( this._fetchToken || 0 ) + 1;
			const token = this._fetchToken;
			// Invalidate PDF upgrades as soon as navigation starts.
			this._renderToken = ( this._renderToken || 0 ) + 1;
			if ( typeof mw === 'undefined' || !mw.Api ) {
				this.showError( 'API not available' );
				return;
			}

			const api = new mw.Api();
			const requestedPage = parseInt( page, 10 ) > 1 ? parseInt( page, 10 ) : 1;
			const params = {
				action: 'layersinfo',
				filename: filename,
				format: 'json'
			};

			if ( this.sourceWitness ? !!setName : isSpecificSetName( setName ) ) {
				params.setname = setName;
			}
			if ( this.sourceWitness ) { params.sourcewitness = this.sourceWitness; params.limit = 1; }
			if ( requestedPage > 1 ) {
				params.page = requestedPage;
			}

			return api.get( params ).then( ( data ) => {
				if ( token !== this._fetchToken ) {
					return undefined;
				}
				if ( !data || !data.layersinfo ) {
					if ( this.sourceWitness ) { throw new Error( 'layers-revision-unavailable' ); }
					this.showError( 'No layer data found' );
					return undefined;
				}

				const layersInfo = data.layersinfo;
				if ( this.sourceWitness ) {
					window.Layers.Viewer.LegacyDeferredReader.admittedInfo( data, { sourceWitness: this.sourceWitness, page: requestedPage } );
					if ( !layersInfo.imageUrl ) {
						throw new Error( 'layers-revision-unavailable' );
					}
					this.sourcePdfAssetUrl = this.sourcePdfAssetUrl || layersInfo.sourceAssetUrl || null;
					this.sourcePdfUrl = this.sourcePdfAssetUrl || layersInfo.sourceUrl;
					if ( !this.setName && layersInfo.layerset ) { this.setName = layersInfo.layerset.name; }
				}
				if ( this.isPdf ) {
					if ( !Number.isSafeInteger( layersInfo.pageCount ) || layersInfo.pageCount < requestedPage ||
						layersInfo.page !== requestedPage ) {
						throw new Error( 'Unknown PDF page count' );
					}
					this._pdfReady = !layersInfo.pageCountUnknown;
				}

				// Track multi-page context reported by the server so the paging
				// controls know the total page count and which page we are on.
				this.pageCount = parseInt( layersInfo.pageCount, 10 ) || 1;
				this.currentPage = parseInt( layersInfo.page, 10 ) || requestedPage;

				// Prefer the server-provided, page-aware image URL. For PDFs and
				// other non-web formats this is a rasterized page thumbnail; the
				// raw file URL cannot be shown in an <img>.
				const imageUrl = ( this.sourceWitness && !this.isPdf ? layersInfo.sourceAssetUrl : null ) ||
					layersInfo.imageUrl || this.resolveFullImageUrl( filename );

				// No layer set yet — show the page image without an overlay.
				if ( !layersInfo.layerset ) {
					return this.renderPageImage( filename, imageUrl, {
						layers: [],
						baseWidth: null,
						baseHeight: null,
						backgroundVisible: true,
						backgroundOpacity: 1.0
					} );
				}

				// Extract layer data
				const layerSet = layersInfo.layerset;
				const layerData = {
					layers: [],
					baseWidth: layerSet.baseWidth || null,
					baseHeight: layerSet.baseHeight || null,
					backgroundVisible: true,
					backgroundOpacity: 1.0
				};

				if ( layerSet.data ) {
					if ( Array.isArray( layerSet.data ) ) {
						layerData.layers = layerSet.data;
					} else if ( layerSet.data.layers ) {
						layerData.layers = layerSet.data.layers;
						layerData.backgroundVisible = layerSet.data.backgroundVisible !== false &&
							layerSet.data.backgroundVisible !== 0;
						layerData.backgroundOpacity = layerSet.data.backgroundOpacity !== undefined
							? layerSet.data.backgroundOpacity : 1.0;
					}
				}

				return this.renderPageImage( filename, imageUrl, layerData );

			} ).catch( ( error ) => {
				if ( token !== this._fetchToken ) {
					return;
				}
				this.debugLog( 'API error:', error );
				if ( this.sourceWitness ) {
					const code = typeof error === 'string' ? error : error?.code || error?.message;
					if ( [ 'setnotfound', 'filenotfound', 'permissiondenied', 'layers-revision-unavailable' ].includes( code ) ) {
						this.refuseRevision();
						return;
					}
					this.releaseContent();
					this.sourcePdfUrl = null;
					this.sourcePdfAssetUrl = null;
				}
				if ( this.isPdf ) {
					this._pdfReady = false;
					this.updateToolbar();
				}
				if ( error === 'ratelimited' && !this.isSlide ) {
					this.showError( this.getMessage( 'layers-legacy-view-rate-limited',
						'Too many requests. Close the viewer and try again in a minute.' ), true );
					return;
				}
					this.showError( 'Failed to load layer data' );
			} );
		}

		/**
		 * Render a page's background image plus its layer overlay.
		 *
		 * The server-rasterized page image is shown straight away, and for a PDF a
		 * crisper pdf.js render is started alongside it and swapped in if and when
		 * it arrives. This used to be sequential - wait for pdf.js, fall back on
		 * failure - which meant a stalled render held the reader on a spinner for
		 * the full 30-second timeout while a perfectly good image sat unused. pdf.js
		 * stalling is not hypothetical: it reproduces on an 11-page PDF here, in an
		 * isolated harness with the library loaded and workerSrc set, so it is not
		 * something this extension can fix from the outside. Showing the page first
		 * makes the outcome irrelevant to the reader.
		 *
		 * @param {string} filename The filename being viewed
		 * @param {string} fallbackUrl Server-provided page image URL
		 * @param {Object} layerData Layer data for the page
		 * @return {Promise} Resolves once the upgrade attempt has settled
		 * @private
		 */
		renderPageImage( filename, fallbackUrl, layerData ) {
			this.renderViewer( fallbackUrl, layerData );
			this.updateToolbar();

			// Identifies this render, so a slow upgrade cannot land on a page the
			// reader has since navigated away from.
			this._renderToken = ( this._renderToken || 0 ) + 1;
			const token = this._renderToken;
			const page = this.currentPage;

			return this.preparePageImageUrl( filename, page, fallbackUrl )
				.then( ( finalUrl ) => {
					const superseded = token !== this._renderToken ||
						page !== this.currentPage ||
						!this.isOpen;
					if ( superseded || !finalUrl || finalUrl === fallbackUrl ) {
						return;
					}
					this.renderViewer( finalUrl, layerData );
					this.updateToolbar();
				} );
		}

		/**
		 * Resolve the background image URL to display for a page. For PDFs this
		 * renders the page with pdf.js and returns a data URL; otherwise (or on
		 * failure) it returns the server-provided fallback URL.
		 *
		 * @param {string} filename The filename being viewed
		 * @param {number} page 1-based page number
		 * @param {string} fallbackUrl Server-provided page image URL
		 * @return {Promise<string>} Resolves to the image URL to display
		 * @private
		 */
		preparePageImageUrl( filename, page, fallbackUrl ) {
			const renderer = this._getPdfRenderer();
			if ( !this.isPdf || !renderer || !renderer.isAvailable() ) {
				return Promise.resolve( fallbackUrl );
			}
			const pdfUrl = this.resolvePdfSourceUrl( filename );
			if ( !pdfUrl ) { return Promise.resolve( fallbackUrl ); }
			const token = this._renderToken;
			return renderer.renderPage( pdfUrl, page, {} ).then( ( result ) => {
				if ( result && result.dataUrl ) {
					// pdf.js reports the authoritative page count.
					if ( token === this._renderToken && result.pageCount > this.pageCount ) {
						this.pageCount = result.pageCount;
					}
					return result.dataUrl;
				}
				return fallbackUrl;
			} ).catch( ( err ) => {
				// Warn unconditionally: the reader still gets the page, but a
				// silent downgrade to the server raster is worth surfacing.
				if ( typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
					mw.log.warn(
						'[Layers] pdf.js render failed, using server image: ' +
						( err && err.message )
					);
				}
				return fallbackUrl;
			} );
		}

		/**
		 * Resolve the URL of the raw PDF file for pdf.js to fetch.
		 *
		 * @param {string} filename The filename
		 * @return {string} URL of the PDF file
		 * @private
		 */
		resolvePdfSourceUrl( filename ) {
			if ( this.sourceWitness ) { return this.sourcePdfUrl; }
			// Special:Redirect/file resolves to the raw uploaded PDF regardless
			// of hashed-path or InstantCommons configuration; pdf.js follows the
			// redirect when fetching.
			return this.resolveFullImageUrl( filename );
		}

		/**
		 * Lazily construct the shared pdf.js renderer for this lightbox session.
		 *
		 * @return {Object|null} A PdfRenderer instance, or null if unavailable
		 * @private
		 */
		_getPdfRenderer() {
			if ( !this._pdfRendererResolved ) {
				this._pdfRendererResolved = true;
				const PdfRenderer = getClass( 'Viewer.PdfRenderer', 'LayersPdfRenderer' );
				this.pdfRenderer = ( typeof PdfRenderer === 'function' ) ?
					new PdfRenderer( { debug: this.debug } ) : null;
			}
			return this.pdfRenderer;
		}

		/**
		 * Navigate to a specific page of a multi-page file and reload its image
		 * and page-scoped layer set.
		 *
		 * @param {number} targetPage 1-based page number
		 * @private
		 */
		goToPage( targetPage ) {
			if ( this._revisionUnavailable || ( ( this.pageOwned || this.isPdf ) && this._exporting ) ) {
				return;
			}
			const p = parseInt( targetPage, 10 );
			if ( !p || p < 1 || p > this.pageCount || p === this.currentPage ) {
				return;
			}
			this.clearExportWarning();
			this.cancelPdfZoom();
			this._pageOwnedWidth = 0;
			this.currentPage = p;
			// A new page is a fresh view: reset zoom/pan.
			this.resetZoom();
			this.showLoading();
			if ( this.pageOwned ) {
				this._loadPromise = this.loadPageOwned( p );
			} else {
				this._loadPromise = this.fetchAndRender( this.filename, this.setName, p );
			}
		}

		/**
		 * Update the toolbar (page indicator + prev/next enabled state). Paging
		 * controls are only shown for multi-page files.
		 *
		 * @private
		 */
		updateToolbar() {
			if ( !this.toolbar ) {
				return;
			}
			const multiPage = this.pageCount > 1;
			this.downloadPngBtn.hidden = this.isPdf === true;
			this.prevBtn.style.display = multiPage ? '' : 'none';
			this.nextBtn.style.display = multiPage ? '' : 'none';
			this.pageIndicator.style.display = multiPage ? '' : 'none';
			if ( multiPage ) {
				const text = this.getMessage( 'layers-page-indicator', 'Page $1 / $2' )
					.replace( '$1', String( this.currentPage ) )
					.replace( '$2', String( this.pageCount ) );
				const active = document.activeElement;
				if ( this.pageIndicator.textContent !== text ) {
					this.pageIndicator.textContent = text;
				}
				this.prevBtn.disabled = this.currentPage <= 1;
				this.nextBtn.disabled = this.currentPage >= this.pageCount;
				if ( !this._exporting && active === this.prevBtn && this.prevBtn.disabled ) {
					this.nextBtn.focus();
				} else if ( !this._exporting && active === this.nextBtn && this.nextBtn.disabled ) {
					this.prevBtn.focus();
				}
			}
			if ( this.isPdf && !this.pageOwned ) {
				this.printBtn.disabled = !this._pdfReady || !!this._exporting;
				this.downloadBtn.disabled = this.printBtn.disabled;
				if ( this._exporting ) {
					this.prevBtn.disabled = true;
					this.nextBtn.disabled = true;
				}
			}
			if ( this.toolbarController ) {
				this.toolbarController.update();
			}
		}

		/**
		 * Minimum and maximum zoom factors for the full-screen viewer.
		 *
		 * @return {Object} { min, max }
		 * @private
		 */
		getZoomLimits() {
			return { min: 0.25, max: 8 };
		}

		/**
		 * Apply the current zoom + pan as a CSS transform on the image stage.
		 * Both the background image and the layer canvas live inside the wrapper,
		 * so a single transform scales them together and keeps them aligned.
		 *
		 * @private
		 */
		applyTransform() {
			if ( !this.imageWrapper ) {
				return;
			}
			const z = this.zoom || 1;
			const px = this.panX || 0;
			const py = this.panY || 0;
			this.imageWrapper.style.transformOrigin = 'center center';
			this.imageWrapper.style.transform =
				'translate(' + px + 'px, ' + py + 'px) scale(' + z + ')';
			this.imageWrapper.style.cursor = z > 1 ? 'grab' : '';
			this.updateZoomIndicator();
			if ( this.panController ) {
				this.panController.update();
			}
		}

		/**
		 * Update the zoom percentage label in the toolbar.
		 *
		 * @private
		 */
		updateZoomIndicator() {
			if ( this.zoomIndicator ) {
				const text = Math.round( ( this.zoom || 1 ) * 100 ) + '%';
				if ( this.zoomIndicator.textContent !== text ) {
					this.zoomIndicator.textContent = text;
					this.zoomIndicator.setAttribute( 'aria-label',
						this.getMessage( 'layers-lightbox-zoom-reset-value', 'Reset Zoom ($1)' ).replace( '$1', text ) );
				}
			}
		}

		/**
		 * Set an absolute zoom factor (clamped) and re-render the transform.
		 *
		 * @param {number} z Target zoom factor
		 * @private
		 */
		setZoom( z ) {
			this.endPan();
			if ( this.panController ) {
				this.panController.cancelTouch();
			}
			const limits = this.getZoomLimits();
			this.zoom = Math.min( limits.max, Math.max( limits.min, z ) );
			if ( this.zoom === 1 ) {
				this.panX = 0;
				this.panY = 0;
			}
			this.applyTransform();
			this.queuePdfZoom();
		}

		// CSS responds immediately; PDF raster quality catches up with a single
		// upgrade for the latest zoom, without competing with navigation or export.
		queuePdfZoom() {
			const width = () => Math.min( 4096, Math.ceil( 1600 * this.zoom ) );
			if ( !this.pageOwned || !this.isPdf || !this._pageOwnedViewerData || this._exporting ||
				this._zoomRaster || width() <= ( this._pageOwnedWidth || 1600 ) ) { return; }
			const state = this._zoomRaster = { page: this.currentPage, session: this._sessionToken };
			const current = () => this._zoomRaster === state && this.isOpen &&
				state.session === this._sessionToken && state.page === this.currentPage && !this._exporting;
			state.timer = setTimeout( async () => {
				let attemptedWidth = 0;
				try {
					await this._loadPromise;
					if ( !current() || width() <= ( this._pageOwnedWidth || 1600 ) ) { return; }
					attemptedWidth = width();
					this._loadPromise = this.loadPageOwned( state.page, attemptedWidth );
					await this._loadPromise;
				} catch ( error ) {
					this.debugLog( 'PDF zoom failed:', error );
				} finally {
					const retry = current() && attemptedWidth && width() > attemptedWidth;
					if ( this._zoomRaster === state ) { this._zoomRaster = null; }
					if ( retry ) { this.queuePdfZoom(); }
				}
			}, PDF_ZOOM_DELAY_MS );
		}

		cancelPdfZoom() {
			if ( this._zoomRaster ) { clearTimeout( this._zoomRaster.timer ); }
			this._zoomRaster = null;
		}

		/**
		 * Multiply the current zoom by a factor (used by +/- buttons and wheel).
		 *
		 * @param {number} factor Multiplier ( >1 zooms in, <1 zooms out )
		 * @private
		 */
		zoomBy( factor ) {
			this.setZoom( ( this.zoom || 1 ) * factor );
		}

		/**
		 * Reset zoom to 100% and clear any pan offset.
		 *
		 * @private
		 */
		resetZoom() {
			this.endPan();
			if ( this.panController ) {
				this.panController.cancelTouch();
			}
			this.zoom = 1;
			this.panX = 0;
			this.panY = 0;
			this.applyTransform();
		}

		/**
		 * Scale the image so it fills as much of the viewer as it can without
		 * being cropped, and re-centre it.
		 *
		 * This is not the same as resetting to 100%. The stage is capped by CSS at
		 * a fraction of the viewport, so a large image at zoom 1 is already
		 * letterboxed, but a small one sits at its natural size surrounded by dead
		 * space - fit scales that one up. Space taken by the fixed toolbar is
		 * measured rather than assumed, so the image never ends up underneath it.
		 *
		 * @private
		 */
		fitToScreen() {
			if ( !this.imageWrapper || !this.overlay ) {
				return;
			}
			if ( this.toolbarController ) {
				this.toolbarController.fit();
				return;
			}
			// offsetWidth/Height are layout values, so they report the unscaled box
			// regardless of the transform currently applied.
			const naturalW = this.imageWrapper.offsetWidth;
			const naturalH = this.imageWrapper.offsetHeight;
			if ( !naturalW || !naturalH ) {
				return;
			}

			const chrome = this.toolbar ? this.toolbar.offsetHeight + TOOLBAR_GAP : 0;
			const availW = this.overlay.clientWidth - EDGE_MARGIN * 2;
			const availH = this.overlay.clientHeight - chrome * 2 - EDGE_MARGIN * 2;
			if ( availW <= 0 || availH <= 0 ) {
				return;
			}

			this.panX = 0;
			this.panY = 0;
			this.setZoom( Math.min( availW / naturalW, availH / naturalH ) );
		}

		/**
		 * Handle mouse-wheel zoom over the image stage.
		 *
		 * @param {WheelEvent} e Wheel event
		 * @private
		 */
		handleWheel( e ) {
			if ( e.ctrlKey ) {
				return;
			}
			if ( this.toolbar && e.target && this.toolbar.contains( e.target ) ) {
				return;
			}
			e.preventDefault();
			this.zoomBy( e.deltaY < 0 ? 1.1 : 1 / 1.1 );
		}

		/**
		 * Begin a drag-to-pan gesture (only meaningful when zoomed in).
		 *
		 * @param {MouseEvent} e Mouse event
		 * @private
		 */
		startPan( e ) {
			if ( ( this.zoom || 1 ) <= 1 ) {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
			this.isPanning = true;
			this.panStartX = e.clientX;
			this.panStartY = e.clientY;
			this.panOriginX = this.panX || 0;
			this.panOriginY = this.panY || 0;
			if ( this.imageWrapper ) {
				this.imageWrapper.style.cursor = 'grabbing';
			}
		}

		/**
		 * Update pan offset while dragging.
		 *
		 * @param {MouseEvent} e Mouse event
		 * @private
		 */
		movePan( e ) {
			if ( !this.isPanning ) {
				return;
			}
			this.panX = this.panOriginX + ( e.clientX - this.panStartX );
			this.panY = this.panOriginY + ( e.clientY - this.panStartY );
			this.applyTransform();
		}

		/**
		 * End a drag-to-pan gesture.
		 *
		 * @private
		 */
		endPan() {
			if ( !this.isPanning ) {
				return;
			}
			this.isPanning = false;
			if ( this.imageWrapper ) {
				this.imageWrapper.style.cursor = ( this.zoom || 1 ) > 1 ? 'grab' : '';
			}
		}

		/** Print the composed pages in a separate document with zero page margins. */
		printDocument() {
			return this.exportDocument( 'print' );
		}

		/** Keep the original server fallback for non-PDF media only. */
		exportDocument( mode ) {
			if ( this._revisionUnavailable ) { return; }
			if ( this.pageOwned ) {
				return this.exportPageOwned( mode );
			}
			if ( this.explicitEmpty ) {
				return this.exportEmpty( mode );
			}
			if ( !this.filename ) {
				return;
			}
			if ( this.isPdf ) {
				return this.exportLegacyPdf( mode );
			}
			const print = mode === 'print';
			const btn = print ? this.printBtn : this.downloadBtn;
			const original = btn && btn.textContent;
			if ( btn ) {
				btn.disabled = true;
				btn.textContent = this.getMessage( 'layers-lightbox-print-preparing', 'Preparing pages…' );
			}
			const count = Math.max( 1, parseInt( this.pageCount, 10 ) || 1 );
			const pages = Array.from( { length: count }, ( _, index ) => print ?
				this.composePageDataUrl( index + 1 ) : this.composePage( index + 1, 'image/jpeg', 0.92 ) );
			const fallback = () => print ? this.printViaServer() : this.downloadViaServer();
			return Promise.all( pages ).finally( () => {
				if ( btn ) {
					btn.disabled = false;
					btn.textContent = original;
				}
			} ).then( ( results ) => {
				if ( print ) {
					const images = results.filter( Boolean );
					return images.length ? this.printImages( images ) : fallback();
				}
				const blob = this.buildPdfBlob( results );
				return blob ? this.saveBlob( blob, this.exportFileName() ) : fallback();
			} ).catch( fallback );
		}

		exportEmpty( mode ) {
			if ( this._exporting ) {
				return this._exporting;
			}
			const session = this._sessionToken;
			const imageUrl = this.presetImageUrl;
			const layerData = this.presetLayerData;
			const current = () => this.isOpen && this.explicitEmpty && this._sessionToken === session;
			const button = mode === 'print' ? this.printBtn : this.downloadBtn;
			const original = button && button.textContent;
			if ( button ) {
				button.disabled = true;
				button.textContent = this.getMessage( 'layers-lightbox-print-preparing', 'Preparing pages...' );
			}
			const failure = () => {
				if ( current() ) {
					this.showError( this.getMessage( 'layers-page-history-render-failed', 'Failed to load layer data' ) );
				}
			};
			const operation = Promise.resolve().then( () => current() && imageUrl && layerData ?
				this.flattenPage( imageUrl, layerData, 'image/jpeg', 0.92 ) : null ).then( ( image ) => {
				if ( !current() ) {
					return;
				}
				if ( !image ) {
					failure();
				} else if ( mode === 'print' ) {
					this.printImages( [ image.src ] );
				} else {
					const blob = this.buildPdfBlob( [ image ] );
					if ( blob ) {
						this.saveBlob( blob, this.exportFileName() );
					} else {
						failure();
					}
				}
			} ).catch( failure ).finally( () => {
				if ( this._exporting === operation ) {
					this._exporting = null;
				}
				if ( button ) {
					button.disabled = false;
					button.textContent = original;
				}
			} );
			this._exporting = operation;
			return operation;
		}

		/** Download an image or slide losslessly; PDF documents keep their complete PDF route. */
		downloadPng() {
			if ( this._revisionUnavailable ) { return; }
			if ( this.isPdf ) {
				return this.downloadPdf();
			}
			if ( this.pageOwned ) {
				return this.exportPageOwned( 'png' );
			}
			if ( this._exporting ) {
				return this._exporting;
			}
			const session = this._sessionToken;
			const current = () => this.isOpen && this._sessionToken === session;
			const controls = [ this.printBtn, this.downloadBtn, this.downloadPngBtn ].filter( Boolean );
			const active = document.activeElement;
			controls.forEach( ( button ) => { button.disabled = true; } );
			const operation = Promise.resolve().then( () => this.composePage( 1, 'image/png' ) )
				.then( ( image ) => this.buildPngBlob( image ) ).then( ( blob ) => {
					if ( current() ) {
						this.saveBlob( blob, this.exportFileName( 'png' ) );
					}
				} ).catch( () => {
					if ( current() ) {
						this.showPngExportError();
					}
				} ).finally( () => {
					if ( current() ) {
						this._exporting = null;
						controls.forEach( ( button ) => { button.disabled = false; } );
						if ( active && active.isConnected && this.overlay.contains( active ) ) {
							active.focus();
						}
					}
				} );
			this._exporting = operation;
			return operation;
		}

		/** Validate PNG output and retain its original lossless bytes and alpha channel. */
		async buildPngBlob( entry ) {
			if ( !entry || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test( entry.src ) ||
				!Number.isInteger( entry.width ) || entry.width < 1 ||
				!Number.isInteger( entry.height ) || entry.height < 1 ) {
				throw new Error( 'layers-export-failed' );
			}
			const bytes = Uint8Array.from( atob( entry.src.split( ',' )[ 1 ] ), ( c ) => c.charCodeAt( 0 ) );
			if ( ![ 137, 80, 78, 71, 13, 10, 26, 10 ].every( ( byte, index ) => bytes[ index ] === byte ) ) {
				throw new Error( 'layers-export-failed' );
			}
			const image = new Image();
			let timer;
			try {
				image.src = entry.src;
				await Promise.race( [ image.decode(), new Promise( ( resolve, reject ) => {
					timer = setTimeout( () => reject( new Error( 'layers-export-failed' ) ), IMAGE_DECODE_TIMEOUT_MS );
				} ) ] );
				if ( image.naturalWidth !== entry.width || image.naturalHeight !== entry.height ) {
					throw new Error( 'layers-export-failed' );
				}
			} finally {
				clearTimeout( timer );
				image.src = '';
			}
			return new Blob( [ bytes ], { type: 'image/png' } );
		}

		showPngExportError() {
			const message = this.getMessage( 'layers-export-failed', 'Failed to export image' );
			if ( typeof mw !== 'undefined' && mw.notify ) {
				mw.notify( message, { type: 'error' } );
			} else {
				this.showError( message );
			}
		}

		/** Download the full marked-up document as a PDF. */
		downloadPdf() {
			return this.exportDocument( 'download' );
		}

		/**
		 * Wrap composited pages in a PDF.
		 *
		 * @param {Array<Object|null>} composited Results from composePage
		 * @param {boolean} [strict=false] Refuse any required page's final decoding failure
		 * @return {Blob|null} PDF blob, or null if no page could be encoded
		 * @private
		 */
		buildPdfBlob( composited, strict = false ) {
			const PdfBuilder = getClass( 'Viewer.PdfBuilder', 'LayersPdfBuilder' );
			if ( typeof PdfBuilder !== 'function' ) {
				return null;
			}
			const pages = [];
			composited.forEach( ( entry ) => {
				if ( !entry ) {
					if ( strict ) {
						throw new Error( 'layers-revision-unavailable' );
					}
					return;
				}
				const data = PdfBuilder.decodeJpegDataUrl( entry.src );
				if ( data ) {
					pages.push( { data: data, width: entry.width, height: entry.height } );
				} else if ( strict ) {
					throw new Error( 'layers-revision-unavailable' );
				}
			} );
			return pages.length ? PdfBuilder.build( pages ) : null;
		}

		/** Export every page of a legacy PDF, or leave the current view intact. */
		exportLegacyPdf( mode ) {
			if ( !this._pdfReady || this._exporting ) {
				return this._exporting;
			}
			const session = this._sessionToken;
			const current = () => this.isOpen && session === this._sessionToken;
			const count = this.pageCount;
			const print = mode === 'print';
			const button = print ? this.printBtn : this.downloadBtn;
			const label = button.textContent;
			const active = document.activeElement;
			this.clearExportWarning();
			button.textContent = this.getMessage( 'layers-lightbox-print-preparing', 'Preparing pages…' );
			const prepare = async () => {
				const pages = [];
				// Bound memory to one working canvas. A legitimate blank page
				// has an image too. Never filter missing entries out of a PDF.
				for ( let page = 1; page <= count; page++ ) {
					const entry = await this.composePage( page, print ? 'image/png' : 'image/jpeg', 0.92, count );
					if ( !current() ) {
						return;
					}
					if ( !entry?.src ) {
						throw new Error( 'Missing PDF page' );
					}
					if ( !print ) {
						await this.validatePageOwnedEncoding( entry );
						if ( !current() ) {
							return;
						}
					}
					pages.push( entry );
				}
				if ( print ) {
					return this.printImages( pages.map( ( entry ) => entry.src ), current );
				}
				const blob = this.buildPdfBlob( pages, true );
				if ( !blob ) {
					throw new Error( 'Missing PDF' );
				}
				this.saveBlob( blob, this.exportFileName() );
			};
			this._exporting = prepare().catch( () => {
				if ( current() ) {
					this.showExportWarning( this.getMessage( 'layers-legacy-pdf-incomplete',
						'Couldn’t prepare all PDF pages. Try again in a minute.' ) );
				}
			} ).finally( () => {
				if ( current() ) {
					this._exporting = null;
					button.textContent = label;
					this.updateToolbar();
					if ( document.activeElement === document.body && this.overlay.contains( active ) ) {
						active.focus();
					}
				}
			} );
			this.updateToolbar();
			return this._exporting;
		}

		clearExportWarning() {
			this.overlay?.querySelector( '.layers-lightbox-pdf-warning' )?.remove();
		}

		showExportWarning( message ) {
			const warning = document.createElement( 'div' );
			warning.className = 'layers-lightbox-pdf-warning';
			const label = document.createElement( 'span' );
			label.textContent = message;
			warning.appendChild( label );
			this.overlay.appendChild( warning );
			if ( this.pageOwned ) {
				// Orca moves focus off the retry button for role=alert.
				warning.dir = 'auto';
				warning.setAttribute( 'aria-live', 'assertive' );
				warning.setAttribute( 'aria-atomic', 'true' );
				label.setAttribute( 'aria-hidden', 'true' );
				setTimeout( () => { if ( warning.isConnected ) { warning.textContent = message; } }, 300 );
			} else {
				this.announceError( warning );
			}
			setTimeout( () => warning.remove(), 10000 );
		}

		exportPageOwned( mode ) {
			if ( this._exporting ) { return this._exporting; }
			this.cancelPdfZoom();
			this.clearExportWarning();
			const context = this.pageOwned;
			const session = this._sessionToken;
			const active = document.activeElement;
			const current = () => this.isOpen && this.pageOwned === context && this._sessionToken === session;
			const controls = [ this.printBtn, this.downloadBtn, this.downloadPngBtn ].filter( Boolean );
			const labels = controls.map( ( button ) => button.textContent );
			controls.forEach( ( button ) => {
				button.disabled = true;
				button.textContent = this.getMessage( 'layers-lightbox-print-preparing', 'Preparing pages...' );
			} );
			this.prevBtn.disabled = true;
			this.nextBtn.disabled = true;
			const requireCurrent = ( valid = true ) => {
				if ( !current() || !valid ) {
					throw new Error( 'layers-revision-unavailable' );
				}
			};
			const pageAuthorizations = new Map();
			// A read started before a permission change can finish during composition.
			const readCurrent = async () => {
				requireCurrent();
				const viewer = await this.readRevision( context, current );
				const opened = this._pageOwnedViewerData;
				requireCurrent( !!opened && viewer.pageCount === opened.pageCount &&
					JSON.stringify( viewer.pages ) === JSON.stringify( opened.pages ) &&
					JSON.stringify( viewer.source ) === JSON.stringify( opened.source ) );
				if ( viewer.pages?.some( entry => window.Layers.WikiImages?.has( entry.surface?.layers ) ) ) {
					await window.Layers.WikiImages.verify( viewer );
					requireCurrent();
				}
				for ( const [ page, snapshot ] of pageAuthorizations ) {
					await context.verifyExportPage( viewer, page, snapshot );
					requireCurrent();
				}
				return viewer;
			};
			const work = async () => {
				await this._loadPromise;
				const viewer = await readCurrent();
				const png = mode === 'png';
				requireCurrent( !png || ( viewer.kind !== 'pdf' && viewer.pageCount === 1 ) );
				const pages = [];
				for ( let page = 1; page <= viewer.pageCount; page++ ) {
					requireCurrent();
					const supplied = await context.loadPage( viewer, page );
					if ( supplied.authorization !== undefined && context.verifyExportPage ) {
						pageAuthorizations.set( page, supplied.authorization );
					}
					if ( supplied.incomplete ) {
						throw Object.assign( new Error( 'layers-wiki-image-export' ), { failures: supplied.failures } );
					}
					requireCurrent();
					const entry = await this.flattenPage( supplied.imageUrl, supplied.layerData,
						png ? 'image/png' : 'image/jpeg', png ? undefined : 0.92 );
					requireCurrent( !!entry );
					if ( !png ) {
						await this.validatePageOwnedEncoding( entry );
					}
					pages.push( entry );
				}
				requireCurrent();
				if ( mode === 'print' ) {
					return this.printImages( pages.map( ( entry ) => entry.src ), current, readCurrent );
				}
				const blob = png ? await this.buildPngBlob( pages[ 0 ] ) : this.buildPdfBlob( pages, true );
				requireCurrent( !!blob );
				await readCurrent();
				requireCurrent();
				this.saveBlob( blob, png ? this.exportFileName( 'png' ) : this.exportFileName() );
			};
			this._exporting = work().catch( ( error ) => {
				if ( !current() ) { return; }
				if ( error?.message === 'layers-wiki-image-export' ) {
					this.showExportWarning( error.failures?.limited ? window.Layers.WikiImages.warning( error.failures ) :
						mw.msg( 'layers-wiki-image-export' ) );
					return;
				}
				const action = mode === 'download' ? 'pdf' : mode;
				const result = error === 'ratelimited' ? 'limited' : 'failed';
				this.showExportWarning( mw.msg( 'layers-viewer-' + action + '-' + result ) );
			} ).finally( () => {
				if ( current() ) {
					controls.forEach( ( button, index ) => {
						button.disabled = false;
						button.textContent = labels[ index ];
					} );
					this._exporting = null;
					this.updateToolbar();
					this.queuePdfZoom();
					if ( active?.isConnected && this.overlay.contains( active ) ) { active.focus(); }
				}
			} );
			return this._exporting;
		}

		async validatePageOwnedEncoding( entry ) {
			const Builder = getClass( 'Viewer.PdfBuilder', 'LayersPdfBuilder' );
			const bytes = Builder && Builder.decodeJpegDataUrl( entry.src );
			if ( !bytes || bytes.length < 4 || bytes[ 0 ] !== 255 || bytes[ 1 ] !== 216 ||
				bytes[ bytes.length - 2 ] !== 255 || bytes[ bytes.length - 1 ] !== 217 ||
				!Number.isInteger( entry.width ) || entry.width < 1 ||
				!Number.isInteger( entry.height ) || entry.height < 1 ) {
				throw new Error( 'layers-revision-unavailable' );
			}
			const image = new Image();
			try {
				image.src = entry.src;
				await image.decode();
				if ( image.naturalWidth !== entry.width || image.naturalHeight !== entry.height ) {
					throw new Error( 'layers-revision-unavailable' );
				}
			} finally {
				image.src = '';
			}
		}

		/**
		 * Save a blob to disk under a given name.
		 *
		 * @param {Blob} blob Blob to save
		 * @param {string} name Suggested file name
		 * @private
		 */
		saveBlob( blob, name ) {
			const url = URL.createObjectURL( blob );
			const link = document.createElement( 'a' );
			link.href = url;
			link.download = name;
			link.style.display = 'none';
			document.body.appendChild( link );
			link.click();
			if ( link.parentNode ) {
				link.parentNode.removeChild( link );
			}
			// Revoking immediately can cancel the download in some browsers.
			setTimeout( () => URL.revokeObjectURL( url ), 60000 );
		}

		/**
		 * Suggested name for the downloaded PDF, derived from the source file.
		 *
		 * @param {string} [format='pdf'] Requested download format
		 * @return {string} File name ending in .pdf or .png
		 * @private
		 */
		exportFileName( format = 'pdf' ) {
			const base = String( this.filename || 'export' )
				.replace( /\.[^.]+$/, '' )
				.replace( /[\\/:*?"<>|]/g, '_' );
			return ( base || 'export' ) + ( format === 'png' ? '.png' : '.pdf' );
		}

		/**
		 * Fallback download path: save the server-generated PDF. `download=1`
		 * makes Special:LayersExport send `Content-Disposition: attachment`.
		 *
		 * @return {Promise|undefined} Resolves once the export has been handled
		 * @private
		 */
		downloadViaServer() {
			if ( this.explicitEmpty ) {
				this.showError( this.getMessage( 'layers-page-history-render-failed', 'Failed to load layer data' ) );
				return Promise.resolve();
			}
			return this.requestServerPdf( this.downloadBtn, ( url ) => {
				this.triggerDownload( url );
			} );
		}

		/**
		 * Render a single page as a flattened composite image (background raster
		 * with its layer set drawn on top) and return it as a PNG data URL.
		 *
		 * @param {number} page 1-based page number
		 * @return {Promise<string|null>} Data URL, or null if the page cannot be
		 *   composited client-side.
		 * @private
		 */
		composePageDataUrl( page ) {
			return this.composePage( page ).then(
				( result ) => ( result ? result.src : null )
			);
		}

		/**
		 * Render a single page as a flattened composite image.
		 *
		 * @param {number} page 1-based page number
		 * @param {string} [type='image/png'] Canvas encoding MIME type
		 * @param {number} [quality] Encoder quality for lossy types
		 * @param {number} [expectedCount] Require this exact legacy PDF length and page number.
		 * @return {Promise<Object|null>} `{ src, width, height }`, or null if the
		 *   page cannot be composited client-side.
		 * @private
		 */
		composePage( page, type, quality, expectedCount ) {
			const session = this._sessionToken;
			if ( this.explicitEmpty && ( page > 1 || !this.presetImageUrl || !this.presetLayerData ) ) {
				return Promise.resolve( null );
			}
			// Single-page sources opened with their layer data already in hand —
			// slides above all — are composited straight from it. A slide is
			// identified by name, not by a File: title, so asking layersinfo for
			// it would return nothing and every page would come back null.
			if ( !expectedCount && page <= 1 && this.presetImageUrl && this.presetLayerData && !this.sourceWitness ) {
				return this.flattenPage(
					this.presetImageUrl, this.presetLayerData, type, quality
				);
			}
			if ( typeof mw === 'undefined' || !mw.Api ) {
				return Promise.resolve( null );
			}
			const api = new mw.Api();
			const params = {
				action: 'layersinfo',
				filename: this.filename,
				format: 'json'
			};
			if ( this.sourceWitness ? !!this.setName : isSpecificSetName( this.setName ) ) {
				params.setname = this.setName;
			}
			const sourceWitness = this.sourceWitness;
			if ( sourceWitness ) { params.sourcewitness = sourceWitness; params.limit = 1; }
			if ( page > 1 ) {
				params.page = page;
			}

			return api.get( params ).then( ( data ) => {
				const info = data && data.layersinfo;
				if ( sourceWitness ) { window.Layers.Viewer.LegacyDeferredReader.admittedInfo( data, { sourceWitness, page } ); }
				if ( !info || ( expectedCount && ( session !== this._sessionToken ||
					info.pageCountUnknown || info.page !== page || info.pageCount !== expectedCount || !info.imageUrl ) ) ||
					( sourceWitness && ( session !== this._sessionToken || info.sourceWitness !== sourceWitness ||
						info.page !== page || !info.imageUrl ) ) ) {
					return null;
				}
				const imageUrl = ( sourceWitness && !this.isPdf ? info.sourceAssetUrl : null ) ||
					info.imageUrl || this.resolveFullImageUrl( this.filename );
				const layerData = {
					layers: [],
					baseWidth: info.baseWidth || null,
					baseHeight: info.baseHeight || null,
					backgroundVisible: true,
					backgroundOpacity: 1.0
				};
				const set = info.layerset;
				if ( set && set.data ) {
					if ( Array.isArray( set.data ) ) {
						layerData.layers = set.data;
					} else if ( set.data.layers ) {
						layerData.layers = set.data.layers;
						layerData.backgroundVisible = set.data.backgroundVisible !== false &&
							set.data.backgroundVisible !== 0;
						layerData.backgroundOpacity = set.data.backgroundOpacity !== undefined ?
							set.data.backgroundOpacity : 1.0;
					}
					if ( set.baseWidth ) {
						layerData.baseWidth = set.baseWidth;
					}
					if ( set.baseHeight ) {
						layerData.baseHeight = set.baseHeight;
					}
				}
				return this.flattenPage( imageUrl, layerData, type, quality );
			} ).catch( () => null );
		}

		/**
		 * Load a page image and flatten it together with its layers onto an
		 * offscreen canvas.
		 *
		 * @param {string} imageUrl Page background image URL (same-origin thumb)
		 * @param {Object} layerData Layer data for the page
		 * @param {string} [type='image/png'] Canvas encoding MIME type
		 * @param {number} [quality] Encoder quality for lossy types
		 * @return {Promise<Object|null>} `{ src, width, height }`, or null on failure
		 * @private
		 */
		flattenPage( imageUrl, layerData, type, quality ) {
			const strict = !!this.pageOwned || this.isPdf;
			layerData = this.withPageFields( layerData );
			const LayersViewer = getClass( 'Viewer.LayersViewer', 'LayersViewer' ) ||
				( window.Layers && window.Layers.Viewer );
			if ( typeof LayersViewer !== 'function' ) {
				return Promise.resolve( null );
			}
			return new Promise( ( resolve ) => {
				const img = new Image();
				let settled = false;
				// A cross-origin image loaded without CORS taints the canvas, and a
				// tainted canvas makes toDataURL() throw — which used to send Print
				// and Download to the server exporter, and that silently omits seven
				// layer types. Ask for CORS first so the composite stays usable; if
				// the remote sends no CORS headers the load fails and we retry
				// without it, which is exactly the old behaviour.
				const crossOriginNeeded = !this.isSameOriginUrl( imageUrl );
				let corsAttempted = crossOriginNeeded;
				if ( crossOriginNeeded ) {
					img.crossOrigin = 'anonymous';
				}
				const done = ( result ) => {
					if ( settled ) {
						return;
					}
					settled = true;
					resolve( result );
				};
				img.onload = () => {
					const host = document.createElement( 'div' );
					host.style.position = 'absolute';
					host.style.left = '-99999px';
					host.style.top = '0';
					host.style.width = ( img.naturalWidth || 1 ) + 'px';
					host.style.height = ( img.naturalHeight || 1 ) + 'px';
					document.body.appendChild( host );
					let viewer = null;
					try {
						viewer = new LayersViewer( {
							container: host,
							exporting: true,
							contentDirection: this.pageOwned?.bundle?.contentDirection,
							imageElement: img,
							preserveImageAlpha: type === 'image/png' && !this.isSlide && !this.isPdf,
							layerData: layerData
						} );
						// Wait for asynchronous layer images (SVG custom shapes,
						// image layers, emoji) to load and draw before capturing,
						// otherwise the composite would be missing that markup.
						viewer.renderFlattenedAsync().then( ( canvas ) => {
							let result = null;
							try {
								if ( canvas ) {
									result = {
										src: canvas.toDataURL( type || 'image/png', quality ),
										width: canvas.width,
										height: canvas.height
									};
								}
							} catch ( e ) {
								result = null;
							}
							if ( strict && canvas ) {
								canvas.width = 0;
								canvas.height = 0;
							}
							if ( viewer && typeof viewer.destroy === 'function' ) {
								viewer.destroy();
							}
							if ( host.parentNode ) {
								host.parentNode.removeChild( host );
							}
							done( result );
						} ).catch( () => {
							if ( viewer && typeof viewer.destroy === 'function' ) {
								viewer.destroy();
							}
							host.remove();
							done( null );
						} );
					} catch ( e ) {
						if ( viewer && typeof viewer.destroy === 'function' ) {
							viewer.destroy();
						}
						if ( host.parentNode ) {
							host.parentNode.removeChild( host );
						}
						done( null );
					}
				};
				img.onerror = () => {
					if ( corsAttempted ) {
						corsAttempted = false;
						img.removeAttribute( 'crossorigin' );
						img.src = imageUrl;
						return;
					}
					done( null );
				};
				img.src = imageUrl;
			} );
		}

		/**
		 * Whether a URL resolves to this wiki's own origin.
		 *
		 * @param {string} url URL to test
		 * @return {boolean} True for same-origin or relative URLs
		 * @private
		 */
		isSameOriginUrl( url ) {
			try {
				return new URL( url, window.location.href ).origin === window.location.origin;
			} catch ( e ) {
				// Unparseable: treat as same-origin so we do not add a pointless CORS request.
				return true;
			}
		}

		/**
		 * Print the composited page images, one per printed sheet, from a hidden
		 * same-origin iframe. The iframe keeps the user in the lightbox — no new
		 * tab — and, because it is a document of our own, it can declare
		 * `@page { margin: 0 }`, which removes both the extra white border and the
		 * browser's own URL/date/"page x of y" furniture (that furniture is drawn
		 * inside the page margin box).
		 *
		 * @param {string[]} images Ordered page image data URLs
		 * @param {Function} [isCurrent] Whether the same viewer is still open
		 * @param {Function} [recheck] Verify the exact revision after image decoding
		 * @private
		 */
		printImages( images, isCurrent, recheck ) {
			this.destroyPrintFrame();

			const frame = document.createElement( 'iframe' );
			frame.className = 'layers-print-frame';
			frame.setAttribute( 'aria-hidden', 'true' );
			frame.setAttribute( 'title', 'print' );
			document.body.appendChild( frame );
			this.printFrame = frame;

			const win = frame.contentWindow;
			if ( !win ) {
				this.destroyPrintFrame();
				if ( isCurrent ) {
					throw new Error( 'Missing print frame' );
				}
				this.showExportError();
				return;
			}
			const doc = win.document;
			doc.open();
			doc.write( this.buildPrintHtml( images ) );
			doc.close();

			const triggerPrint = () => {
				if ( isCurrent && ( !isCurrent() || this.printFrame !== frame || doc.images.length !== images.length ||
					Array.from( doc.images ).some( ( image ) => !image.complete || image.naturalWidth < 1 ) ) ) {
					if ( this.printFrame === frame ) {
						this.destroyPrintFrame();
					}
					if ( isCurrent() ) {
						throw new Error( 'Incomplete print frame' );
					}
					return;
				}
				// Some browsers fire afterprint before print() returns.
				const cleanup = () => {
					if ( this.printFrame === frame ) {
						this.destroyPrintFrame();
					}
				};
				win.addEventListener?.( 'afterprint', cleanup, { once: true } );
				try {
					win.focus();
					win.print();
				} catch ( e ) {
					if ( isCurrent ) {
						this.destroyPrintFrame();
						throw e;
					}
					// Other print paths retain their best-effort behaviour.
				}
				if ( this.printFrame === frame ) {
					this.printTimer = setTimeout( cleanup, 60000 );
				}
			};

			const ready = this.whenImagesReady( doc );
			return ( recheck ? ready.then( recheck ).catch( ( error ) => {
				if ( this.printFrame === frame ) {
					this.destroyPrintFrame();
				}
				throw error;
			} ) : ready ).then( triggerPrint );
		}

		/**
		 * Resolve once every image in a document has finished decoding, so the
		 * print dialog never captures blank sheets. Bounded, so a single image
		 * that never settles cannot leave the user staring at a dead button.
		 *
		 * @param {Document} doc Document to wait on
		 * @return {Promise} Resolves when all images have settled or the wait
		 *   times out
		 * @private
		 */
		whenImagesReady( doc ) {
			const images = Array.prototype.slice.call( doc.images || [] );
			const settled = Promise.all( images.map( ( img ) => {
				if ( img.complete ) {
					return Promise.resolve();
				}
				return new Promise( ( resolve ) => {
					img.addEventListener( 'load', resolve );
					img.addEventListener( 'error', resolve );
				} );
			} ) );
			const deadline = new Promise( ( resolve ) => {
				setTimeout( resolve, IMAGE_DECODE_TIMEOUT_MS );
			} );
			return Promise.race( [ settled, deadline ] );
		}

		/**
		 * Build the standalone print document for a set of composited pages.
		 *
		 * @param {string[]} images Ordered page image data URLs
		 * @return {string} Complete HTML document
		 * @private
		 */
		buildPrintHtml( images ) {
			const title = this.getMessage( 'layers-lightbox-print', 'Print' ) +
				' – ' + this.filename;
			const parts = [
				'<!DOCTYPE html><html><head><meta charset="utf-8">',
				'<title>', this.escapeHtml( title ), '</title><style>',
				// Zero margins remove the default white border *and* the browser's
				// header/footer, which is painted in the margin box.
				'@page{size:auto;margin:0;}',
				'html,body{margin:0;padding:0;background:#fff;}',
				'.layers-print-page{width:100%;height:100vh;page-break-after:always;break-after:page;',
				'break-inside:avoid;page-break-inside:avoid;}',
				'.layers-print-page:last-child{page-break-after:auto;break-after:auto;}',
				// Fit both paper axes, keeping the complete image on one sheet.
				'.layers-print-page img{display:block;width:100%;height:100%;object-fit:contain;}',
				'</style></head><body>'
			];
			for ( let i = 0; i < images.length; i++ ) {
				parts.push(
					'<div class="layers-print-page"><img src="',
					this.escapeHtml( images[ i ] ), '" alt=""></div>'
				);
			}
			parts.push( '</body></html>' );
			return parts.join( '' );
		}

		/**
		 * Remove the hidden print iframe, if one is currently attached.
		 *
		 * @private
		 */
		destroyPrintFrame() {
			clearTimeout( this.printTimer );
			this.printTimer = null;
			if ( this.printFrame && this.printFrame.parentNode ) {
				this.printFrame.parentNode.removeChild( this.printFrame );
			}
			this.printFrame = null;
		}

		/**
		 * Escape a string for safe insertion into the generated print document.
		 *
		 * @param {string} str Input string
		 * @return {string} Escaped string
		 * @private
		 */
		escapeHtml( str ) {
			return String( str ).replace( /[&<>"']/g, ( c ) => ( {
				'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
			} )[ c ] );
		}

		/**
		 * Generate the full annotated document as a PDF on the server and hand the
		 * resulting URL to a consumer. Shared by the Download button and by the
		 * Print fallback used when client-side compositing is impossible.
		 *
		 * @param {HTMLElement|null} btn Button to show progress on, if any
		 * @param {Function} onUrl Receives the export URL on success
		 * @return {Promise|undefined} Resolves once the export has been handled
		 * @private
		 */
		requestServerPdf( btn, onUrl ) {
			if ( this.isSlide ) {
				// A slide is only layer data; there is no uploaded file for the
				// server exporter to render, so there is no fallback to take.
				// Say so rather than leaving the button looking inert.
				this.showExportError();
				return;
			}
			if ( !this.filename || typeof mw === 'undefined' || !mw.Api ) {
				this.showExportError();
				return;
			}
			const original = btn ? btn.textContent : '';
			if ( btn ) {
				btn.disabled = true;
				btn.textContent = this.getMessage(
					'layers-lightbox-export-generating', 'Generating annotated PDF…'
				);
			}
			const restore = () => {
				if ( btn ) {
					btn.disabled = false;
					btn.textContent = original;
				}
			};
			const params = {
				action: 'layerspdfexport',
				format: 'json',
				filename: this.filename
			};
			if ( this.setName ) {
				params.setname = this.setName;
			}
			if ( this.sourceWitness ) { params.sourcewitness = this.sourceWitness; }
			// POST + CSRF token: the export burns server CPU and writes a file,
			// so it must not be triggerable cross-site.
			return new mw.Api().postWithToken( 'csrf', params ).then( ( data ) => {
				restore();
				const result = data && data.layerspdfexport;
				if ( result && result.url ) {
					this.warnIfExportIncomplete( result );
					onUrl( result.url );
				} else {
					this.showExportError();
				}
			} ).catch( () => {
				restore();
				this.showExportError();
			} );
		}

		/**
		 * Tell the user when the server compositor could not draw every layer.
		 *
		 * The client-side Download path composites the same canvas the viewer
		 * shows, so it is always complete; only this server path can be lossy.
		 *
		 * @param {Object} result The layerspdfexport API result
		 * @private
		 */
		warnIfExportIncomplete( result ) {
			if ( !result.incomplete || typeof mw === 'undefined' || !mw.notify ) {
				return;
			}
			const types = Array.isArray( result.droppedtypes ) ?
				result.droppedtypes.join( ', ' ) :
				'';
			let text = 'Some annotations could not be included in the PDF: ' + types +
				'. Use Download instead for a complete copy.';
			if ( mw.message ) {
				const msg = mw.message( 'layers-export-incomplete', types );
				if ( msg.exists() ) {
					text = msg.text();
				}
			}
			mw.notify( text, { type: 'warn', autoHideSeconds: 10 } );
		}

		/**
		 * Fallback print path: open the server-generated PDF in a new tab so the
		 * user can print it from the browser's PDF viewer, which — like our own
		 * print document — adds no margins or header/footer.
		 *
		 * @return {Promise|undefined} Resolves once the export has been handled
		 * @private
		 */
		printViaServer() {
			if ( this.explicitEmpty ) {
				this.showError( this.getMessage( 'layers-page-history-render-failed', 'Failed to load layer data' ) );
				return Promise.resolve();
			}
			return this.requestServerPdf( this.printBtn, ( url ) => {
				window.open( url, '_blank', 'noopener' );
			} );
		}

		/**
		 * Save an export URL to disk. `download=1` makes Special:LayersExport send
		 * `Content-Disposition: attachment`, so the browser stores the PDF under
		 * the source file's name instead of opening a viewer tab.
		 *
		 * @param {string} url Export URL from the API
		 * @private
		 */
		triggerDownload( url ) {
			const href = url + ( url.indexOf( '?' ) === -1 ? '?' : '&' ) + 'download=1';
			const link = document.createElement( 'a' );
			link.href = href;
			link.rel = 'noopener';
			link.style.display = 'none';
			document.body.appendChild( link );
			link.click();
			if ( link.parentNode ) {
				link.parentNode.removeChild( link );
			}
		}

		/**
		 * Show a non-blocking error notification if PDF export fails.
		 *
		 * @private
		 */
		showExportError() {
			const msg = this.getMessage(
				'layers-export-pdf-failed', 'Failed to export the marked-up file as a PDF.'
			);
			if ( typeof mw !== 'undefined' && mw.notify ) {
				mw.notify( msg, { type: 'error' } );
			}
		}

		/**
		 * Resolve full-size image URL from filename
		 *
		 * @param {string} filename The filename
		 * @return {string} Full image URL
		 * @private
		 */
		resolveFullImageUrl( filename ) {
			// Use MediaWiki's Special:Redirect which always resolves correctly
			// regardless of hash path configuration or InstantCommons setup
			return mw.util.getUrl( 'Special:Redirect/file/' + encodeURIComponent( filename ) );
		}

		/**
		 * Values the page gives through {{#layers_fields:File:…}} fill {{name}} tokens, as on the page itself.
		 * Slides arrive already filled from the page's slide viewer.
		 *
		 * @param {Object} layerData Layer data object
		 * @return {Object} The data, or a copy with filled layers
		 * @private
		 */
		withPageFields( layerData ) {
			if ( this.pageOwned && !this.pageOwned.legacyRow ) {
				return layerData;
			}
			const fields = window.Layers && window.Layers.DrawingFields;
			if ( !fields || this.isSlide || !this.filename || !layerData || !Array.isArray( layerData.layers ) ) {
				return layerData;
			}
			const layers = fields.fillLayers( layerData.layers, fields.forDrawing( fields.fileKey( this.filename ) ) );
			return layers === layerData.layers ? layerData : Object.assign( {}, layerData, { layers } );
		}

		/**
		 * Render the viewer with image and layers
		 *
		 * @param {string} imageUrl Full-size image URL
		 * @param {Object} layerData Layer data object
		 * @private
		 */
		renderViewer( imageUrl, layerData ) {
			// Guard against calling after close
			if ( !this.imageWrapper ) {
				return;
			}
			layerData = this.withPageFields( layerData );

			// A page may be rendered twice - server raster first, pdf.js upgrade
			// second - so release the previous viewer rather than orphaning it with
			// its listeners and canvas still attached.
			if ( this.viewer && typeof this.viewer.destroy === 'function' ) {
				this.viewer.destroy();
			}
			this.viewer = null;

			this.loadingStatus.textContent = '';
			this.imageWrapper.innerHTML = '';

			const img = document.createElement( 'img' );
			img.className = 'layers-lightbox-image';
			img.alt = mw.message( 'layers-lightbox-alt' ).text();

			// Handle image load
			img.onload = async () => {
				// A replaced image may still finish decoding. Its detached layout
				// has no display size and would create a full-resolution overlay.
				if ( !this.imageWrapper || !this.isOpen || img.parentNode !== this.imageWrapper ) {
					return;
				}
				if ( this.pageOwned?.legacyRow && !this.isPdf ) {
					const context = this.pageOwned, opened = this._pageOwnedViewerData;
					const current = () => this.isOpen && this.pageOwned === context && img.parentNode === this.imageWrapper;
					try {
						const fresh = await this.readRevision( context, current );
						if ( !current() ) { return; }
						if ( fresh.source.url !== opened.source.url || fresh.pages[ 0 ].imageUrl !== opened.pages[ 0 ].imageUrl ) {
							throw new Error( 'layers-revision-unavailable' );
						}
					} catch ( error ) {
						if ( current() ) { this.showError( this.getMessage( 'layers-revision-unavailable', 'This Layers revision is unavailable.' ) ); }
						return;
					}
				}

				this.debugLog( 'Image loaded:', img.naturalWidth, 'x', img.naturalHeight );
				if ( this.panController ) {
					this.panController.update();
				}

				// Create viewer overlay
				const LayersViewer = getClass( 'Viewer.LayersViewer', 'LayersViewer' ) ||
					( window.Layers && window.Layers.Viewer );

				if ( typeof LayersViewer === 'function' ) {
					// Update layerData with image dimensions if not set
					if ( !layerData.baseWidth ) {
						layerData.baseWidth = img.naturalWidth;
					}
					if ( !layerData.baseHeight ) {
						layerData.baseHeight = img.naturalHeight;
					}

					this.viewer = new LayersViewer( {
						contentDirection: this.pageOwned?.bundle?.contentDirection,
						container: this.imageWrapper,
						imageElement: img,
						layerData: layerData
					} );

					this.debugLog( 'Viewer initialized with', layerData.layers.length, 'layers' );
				} else {
					this.debugLog( 'LayersViewer class not available' );
				}
			};

			img.onerror = () => {
				if ( this.isOpen && this.imageWrapper && img.parentNode === this.imageWrapper ) {
					if ( this.isPdf && !this.pageOwned ) {
						this._pdfReady = false;
						this.updateToolbar();
					}
					this.showError( this.getMessage( 'layers-lightbox-image-load-failed',
						'Could not load this image. Close the viewer, then try again.' ) );
				}
			};

			// Apply background settings
			if ( layerData.backgroundVisible === false || layerData.backgroundVisible === 0 ) {
				img.style.visibility = 'hidden';
				img.style.opacity = '0';
			} else {
				img.style.opacity = String( layerData.backgroundOpacity ?? 1 );
			}

			this.imageWrapper.appendChild( img );
			img.src = imageUrl;
		}

		/**
		 * @param {string} message Error message
		 * @param {boolean} [announce=true] Announce the error to assistive technology
		 * @private
		 */
		showError( message, announce = true ) {
			// Guard against calling after close
			if ( !this.imageWrapper || this.imageWrapper.querySelector( '.layers-lightbox-error' )?.textContent === message ) {
				return;
			}
			this.loadingStatus.textContent = '';
			this.imageWrapper.innerHTML = '';
			const error = document.createElement( 'div' );
			error.className = 'layers-lightbox-error';
			if ( announce ) {
				// Orca can merge a fast PDF refusal with the opening toolbar.
				this.announceError( error, this._pdfSpeechAt - performance.now() );
			}
			this.imageWrapper.appendChild( error );
			error.textContent = message;
		}

		announceError( error, openingDelay = 0 ) {
			// Separate speech from the returning dialog focus by one transition.
			error.dir = 'auto';
			error.setAttribute( 'role', 'alert' );
			error.setAttribute( 'aria-hidden', 'true' );
			setTimeout( () => {
				if ( this.isOpen && this.overlay?.contains( error ) ) {
					error.removeAttribute( 'aria-hidden' );
				}
			}, Math.max( 300, openingDelay ) );
		}

		/**
		 * Handle keyboard events
		 *
		 * @param {KeyboardEvent} e Keyboard event
		 * @private
		 */
		handleKeyDown( e ) {
			if ( e.ctrlKey || e.metaKey || e.altKey ) {
				return;
			}
			if ( this._revisionUnavailable && e.key !== 'Escape' && e.key !== 'Tab' ) {
				return;
			}
			if ( this.panController && this.panController.handleKeyDown( e ) ) {
				return;
			}
			if ( e.key === 'Tab' && this.overlay ) {
				const buttons = Array.from( this.overlay.querySelectorAll( 'button:not([disabled])' ) )
					.filter( ( button ) => button.style.display !== 'none' && !button.closest( '[hidden]' ) );
				const first = buttons[ 0 ];
				const last = buttons[ buttons.length - 1 ];
				if ( !this.overlay.contains( document.activeElement ) ||
					( e.shiftKey ? document.activeElement === first : document.activeElement === last ) ) {
					e.preventDefault();
					( e.shiftKey ? last : first ).focus();
				}
				return;
			}
			if ( e.shiftKey && e.key !== '+' && e.key !== '_' ) {
				return;
			}
			switch ( e.key ) {
				case 'Escape':
					e.preventDefault();
					this.close();
					break;
				case '+':
				case '=':
					e.preventDefault();
					this.zoomBy( 1.25 );
					break;
				case '-':
				case '_':
					e.preventDefault();
					this.zoomBy( 1 / 1.25 );
					break;
				case '0':
					e.preventDefault();
					this.resetZoom();
					break;
				case 'f':
				case 'F':
					e.preventDefault();
					this.fitToScreen();
					break;
				case 'ArrowLeft':
					if ( this.pageCount > 1 ) {
						e.preventDefault();
						this.goToPage( this.currentPage - 1 );
					}
					break;
				case 'ArrowRight':
					if ( this.pageCount > 1 ) {
						e.preventDefault();
						this.goToPage( this.currentPage + 1 );
					}
					break;
				default:
					break;
			}
		}

		/**
		 * Handle click events on overlay
		 *
		 * @param {MouseEvent} e Mouse event
		 * @private
		 */
		handleClick( e ) {
			// Close if clicking on the overlay background (not the container content)
			if ( e.target === this.overlay ) {
				this.close();
			}
		}

		/** Invalidate pending paints and exports before releasing the active document. */
		releaseContent() {
			this.clearExportWarning();
			this.cancelPdfZoom();
			this._pageRenderController?.abort();
			this._pageRenderController = null;
			this._sessionToken = ( this._sessionToken || 0 ) + 1;
			if ( this.pageOwned ) {
				this.pageOwned.dispose();
				this.pageOwned = null;
			}
			this._fetchToken = ( this._fetchToken || 0 ) + 1;
			this._renderToken = ( this._renderToken || 0 ) + 1;

			// Clean up viewer
			if ( this.viewer && typeof this.viewer.destroy === 'function' ) {
				this.viewer.destroy();
				this.viewer = null;
			}

			// Release pdf.js documents/resources for this session.
			if ( this.pdfRenderer && typeof this.pdfRenderer.destroy === 'function' ) {
				this.pdfRenderer.destroy();
			}
			this.pdfRenderer = null;
			this._pdfRendererResolved = false;

			// Drop any hidden print document still attached to the page.
			this.destroyPrintFrame();
			this._pageOwnedViewerData = null;
			this._exporting = null;

			// Remove zoom/pan listeners
			if ( this.toolbarController ) {
				this.toolbarController.destroy();
				this.toolbarController = null;
			}
			if ( this.panController ) {
				this.panController.destroy();
				this.panController = null;
			}
			if ( this.boundWheelHandler && this.overlay ) {
				this.overlay.removeEventListener( 'wheel', this.boundWheelHandler );
				this.boundWheelHandler = null;
			}
			if ( this.boundPanStart && this.imageWrapper ) {
				this.imageWrapper.removeEventListener( 'mousedown', this.boundPanStart );
				this.boundPanStart = null;
			}
			if ( this.boundPanMove ) {
				document.removeEventListener( 'mousemove', this.boundPanMove );
				this.boundPanMove = null;
			}
			if ( this.boundPanEnd ) {
				document.removeEventListener( 'mouseup', this.boundPanEnd );
				this.boundPanEnd = null;
			}
			this.isPanning = false;
		}

		/**
		 * Only an explicit mw.Api refusal for this read invalidates an open copy.
		 * Local validation errors can have the same message as the API code.
		 */
		async readRevision( context, current ) {
			try {
				return await context.read();
			} catch ( code ) {
				if ( code === 'layers-revision-unavailable' && current() ) {
					this.refuseRevision();
				}
				throw code;
			}
		}

		refuseRevision() {
			this._revisionUnavailable = true;
			this.releaseContent();
			this.sourcePdfUrl = null;
			this.sourcePdfAssetUrl = null;
			this.pageCount = 1;
			// Keep focus in the dialog when removing the active export button.
			this.imageWrapper.replaceChildren();
			this.overlay.querySelector( '.layers-lightbox-close' ).focus();
			this.imageWrapper.style.transform = '';
			this.imageWrapper.style.cursor = '';
			this.toolbar.remove();
			this.showError( this.getMessage( 'layers-revision-unavailable',
				'This Layers revision is unavailable.' ), true );
		}

		/**
		 * Close the lightbox
		 * @param {boolean} [immediate=false] Skip animation and remove immediately
		 */
		close( immediate ) {
			if ( !this.isOpen || !this.overlay ) {
				return;
			}

			this.debugLog( 'Closing lightbox' );
			const opener = this.opener;
			this.opener = null;
			this.unwatchVisibleViewport();
			this.releaseContent();

			if ( this.boundKeyHandler ) {
				document.removeEventListener( 'keydown', this.boundKeyHandler );
				this.boundKeyHandler = null;
			}

			if ( this.boundClickHandler && this.overlay ) {
				this.overlay.removeEventListener( 'click', this.boundClickHandler );
				this.boundClickHandler = null;
			}

			// Both close paths release the same DOM references and scroll lock.
			const finishClose = () => {
				this.closeTimeoutId = null;
				this.overlay?.remove();
				this.overlay = null;
				this.container = null;
				this.imageWrapper = null;
				this.toolbar = null;
				this.loadingStatus = null;
				for ( const [ name, value, priority ] of this.bodyOverflow || [] ) {
					document.body.style.setProperty( name, value, priority );
				}
				this.bodyOverflow = null;
			};
			if ( this.closeTimeoutId ) {
				clearTimeout( this.closeTimeoutId );
			}
			if ( immediate ) {
				finishClose();
			} else {
				// Retire the dialog before returning focus. Keep the backdrop hit-testable
				// until the fade ends so a tap cannot reach the article underneath.
				this.overlay.removeAttribute( 'aria-modal' );
				this.overlay.removeAttribute( 'aria-label' );
				this.overlay.removeAttribute( 'role' );
				for ( const child of this.overlay.children ) {
					child.setAttribute( 'inert', '' );
				}
				this.overlay.addEventListener( 'pointerdown', ( event ) => event.preventDefault() );
				this.overlay.addEventListener( 'click', ( event ) => {
					event.preventDefault();
					event.stopPropagation();
				}, true );
				this.overlay.classList.remove( 'layers-lightbox-visible' );
				this.closeTimeoutId = setTimeout( finishClose, 300 );
			}

			this.isOpen = false;
			const controls = this._openerControls;
			this._openerControls = null;
			if ( opener && opener !== document.body && opener.isConnected ) {
				// Focusing the image first can leave screen readers on its file link.
				const previous = document.activeElement;
				opener.focus();
				// Retry a missed focus only if the user has not moved elsewhere.
				if ( previous !== opener && document.activeElement === previous ) {
					const session = this._sessionToken;
					window.requestAnimationFrame( () => {
						if ( !this.isOpen && this._sessionToken === session &&
							opener.isConnected && document.activeElement === previous ) {
							opener.focus();
						}
					} );
				}
			}
			controls?.classList.remove( 'layers-returning-focus' );
		}

		/**
		 * Bind each lightbox trigger once.
		 */
		initializeTriggers() {
			const triggers = document.querySelectorAll( '.layers-lightbox-trigger' );
			this.debugLog( 'Found', triggers.length, 'lightbox triggers' );

			triggers.forEach( ( trigger ) => {
				if ( trigger.dataset.layersLightboxInit ) {
					return;
				}

				trigger.addEventListener( 'click', ( e ) => {
					const triggerImg = trigger.querySelector( 'img' );
					const adapter = window.Layers.Viewer.LegacyRowViewerAdapter;
					const requirePrivateSource = adapter?.requiresPrivateSource( triggerImg || trigger );
					let filename = requirePrivateSource ? ( triggerImg || trigger ).getAttribute( 'data-file-name' ) :
						this.extractFilenameFromTrigger( trigger );
					let setName = trigger.dataset.layersSetname || null;
					const hasDeferred = trigger.hasAttribute( 'data-layers-deferred' ) || triggerImg?.hasAttribute( 'data-layers-deferred' );
					const reader = window.Layers.Viewer.LegacyDeferredReader;
					const deferred = reader?.selection( triggerImg );
					if ( hasDeferred ) {
						e.preventDefault();
						if ( !deferred ) { mw.notify( mw.msg( 'layers-revision-unavailable' ), { type: 'error' } ); return; }
						filename = deferred.filename;
						setName = triggerImg.layersDeferredAdmission === reader.signature( triggerImg, deferred ) ?
							( triggerImg.getAttribute( 'data-layer-setname' ) || deferred.setName ) : deferred.setName;
					}
					if ( !adapter && ( trigger.hasAttribute( 'data-layer-setid' ) || triggerImg?.hasAttribute( 'data-layer-setid' ) ) ) { return; }
					const layerSetId = adapter?.idFromElement( triggerImg || trigger ) ?? adapter?.idFromElement( trigger );
					const intent = [ setName, triggerImg?.getAttribute( 'data-layers-intent' ) ].some( value => /^id:/i.test( value || '' ) );
					const href = trigger.getAttribute( 'href' ) || '';
					if ( layerSetId === 0 || ( layerSetId === undefined &&
						( ( requirePrivateSource && !deferred?.privateSource ) || intent ||
							/[?&](?:layersetid=|layers(?:et)?=id(?:%3a|:))/i.test( href ) ) ) ) { return; }
					e.preventDefault();

					const img = trigger.querySelector( 'img[data-layer-data]' );
					let layerData = null;
					if ( img && !hasDeferred ) {
						try {
							const raw = img.getAttribute( 'data-layer-data' );
							layerData = JSON.parse( raw );
						} catch ( err ) {
							this.debugLog( 'Failed to parse inline layer data' );
						}
					}

					// Multi-page (PDF) support
					const triggerPage = triggerImg
						? parseInt( triggerImg.getAttribute( 'data-page' ), 10 )
						: NaN;

					if ( filename ) {
						this.open( {
							filename: filename,
							setName: setName,
							layerSetId: layerSetId,
							...( requirePrivateSource ? { requirePrivateSource } : {} ),
							opener: trigger,
							page: deferred?.page || ( triggerPage > 1 ? triggerPage : 1 ),
							layerData: layerData,
							...( deferred ? { sourceWitness: deferred.sourceWitness } : {} )
						} );
					}
				} );

				trigger.dataset.layersLightboxInit = 'true';
			} );
		}

		/**
		 * Extract filename from a trigger element
		 *
		 * @param {HTMLElement} trigger The trigger element
		 * @return {string|null} Filename or null
		 * @private
		 */
		extractFilenameFromTrigger( trigger ) {
			// Prefer the link target: it names the file exactly, where a
			// thumbnail URL only encodes a derived name.
			const parser = this.getUrlParser();
			const href = trigger.getAttribute( 'href' ) || '';
			const fromHref = parser && parser.fileNameFromHref( href );
			if ( fromHref ) {
				return fromHref;
			}

			if ( trigger.dataset.layersFilename ) {
				return trigger.dataset.layersFilename;
			}

			const img = trigger.querySelector( 'img' );
			if ( img ) {
				const src = img.src || '';
				const srcMatch = src.match( /\/([^/]+\.[a-zA-Z]+)(?:\?|$)/ );
				if ( srcMatch ) {
					const name = decodeURIComponent( srcMatch[ 1 ] );
					return parser ? parser.stripThumbnailPrefix( name ) : name;
				}
			}

			return null;
		}

		/**
		 * Lazily obtain a UrlParser, which owns every rule for turning a link or a
		 * thumbnail URL into a file name. This class used to carry its own copies,
		 * and they were a strict subset: only a pretty `/File:` path was matched, so
		 * a layered PDF could not be opened at all.
		 *
		 * @return {Object|null} Parser instance, or null if the class is unavailable
		 * @private
		 */
		getUrlParser() {
			if ( !this._urlParser ) {
				const UrlParser = getClass( 'Viewer.UrlParser', 'LayersUrlParser' );
				this._urlParser = UrlParser ? new UrlParser( { debug: this.debug } ) : null;
			}
			return this._urlParser;
		}
	}

	const lightbox = new LayersLightbox( {
		debug: typeof mw !== 'undefined' && mw.config && mw.config.get( 'wgLayersDebug' )
	} );

	// Export to window.Layers namespace
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Viewer = window.Layers.Viewer || {};
		window.Layers.Viewer.Lightbox = LayersLightbox;
		window.Layers.lightbox = lightbox;
	}

	// Initialize on DOM ready
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', () => {
			lightbox.initializeTriggers();
		} );
	} else {
		lightbox.initializeTriggers();
	}

	// Re-initialize on content updates
	if ( typeof mw !== 'undefined' && mw.hook ) {
		mw.hook( 'wikipage.content' ).add( () => {
			lightbox.initializeTriggers();
		} );
	}

	// CommonJS export for testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = LayersLightbox;
	}

}() );
