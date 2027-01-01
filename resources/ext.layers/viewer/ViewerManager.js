/**
 * Viewer initialization and management for Layers.
 *
 * Handles finding images with layer data and initializing LayersViewer instances.
 *
 * @module viewer/ViewerManager
 */
( function () {
	'use strict';

	// Classic ResourceLoader scripts receive module.exports too, but only CommonJS
	// provides module.require for relative files. ResourceLoader registers the reader first.
	const LegacyDeferredReader = typeof module !== 'undefined' && typeof module.require === 'function' ?
		module.require( './LegacyDeferredReader.js' ) : window.Layers.Viewer.LegacyDeferredReader;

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
	 * ViewerManager class
	 */
class ViewerManager {
	/** Server-issued row markers are the only admissible exact article selection. */
	static exactRowId( img, urlParser, pageIntent ) {
		if ( img.hasAttribute( 'data-layers-pdf-preview' ) ) { return 0; }
		const anchor = img.closest( 'a' );
		const marker = img.getAttribute( 'data-layer-setid' ) ?? anchor?.getAttribute( 'data-layer-setid' );
		const adapter = window.Layers?.Viewer?.LegacyRowViewerAdapter;
		if ( marker != null ) { return adapter?.idFromElement( img ) || 0; }
		if ( adapter?.requiresPrivateSource( img ) && !LegacyDeferredReader.selection( img )?.privateSource ) { return 0; }
		const explicit = value => typeof value === 'string' && /^id:/i.test( value.trim().replace( /^['"]|['"]$/g, '' ) );
		if ( [ img.getAttribute( 'data-layers-intent' ), img.getAttribute( 'data-layer-setname' ),
			anchor?.getAttribute( 'data-layers-intent' ), anchor?.getAttribute( 'data-layer-setname' ), pageIntent ].some( explicit ) ) { return 0; }
		if ( anchor?.getAttribute( 'href' ) ) {
			try {
				const url = new URL( anchor.getAttribute( 'href' ), window.location.href );
				for ( const [ key, value ] of [ ...url.searchParams, ...new URLSearchParams( url.hash.slice( 1 ) ) ] ) {
					if ( key.toLowerCase() === 'layersetid' || ( [ 'layers', 'layerset' ].includes( key.toLowerCase() ) && explicit( value ) ) ) { return 0; }
				}
			} catch ( e ) { /* An invalid href supplies no admitted selection. */ }
		}
		// A server-marked ordinary per-image intent takes priority over surrounding template metadata.
		if ( img.hasAttribute( 'data-layers-intent' ) || anchor?.hasAttribute( 'data-layers-intent' ) ) { return undefined; }
		const metadata = img.closest( '[data-mw]' );
		if ( metadata ) {
			const raw = metadata.getAttribute( 'data-mw' );
			const decoded = urlParser?.decodeHtmlEntities?.( raw ) || raw;
			if ( explicit( urlParser?.detectLayersFromDataMw?.( img ) ) ||
				/(?:\blayerset\s*=\s*['"]?id:|"layerset"\s*:\s*"id:)/i.test( decoded ) ) { return 0; }
		}
		return undefined;
	}

	static rowPage( img ) {
		return Math.max( 1, parseInt( img.getAttribute( 'data-page' ) ?? img.closest( 'a' )?.getAttribute( 'data-page' ), 10 ) || 1 );
	}

	/**
	 * Creates a new ViewerManager instance
	 *
	 * @param {Object} [options] Configuration options
	 * @param {boolean} [options.debug=false] Enable debug logging
	 * @param {boolean} [options.galleryOnly=false] Initialize only explicitly selected gallery cards
	 * @param {LayersUrlParser} [options.urlParser] URL parser instance
	 * @param {FreshnessChecker} [options.freshnessChecker] Freshness checker instance
	 */
	constructor( options ) {
		this.debug = options && options.debug;
		this.galleryOnly = !!( options && options.galleryOnly );
		const LayersUrlParser = getClass( 'Utils.UrlParser', 'LayersUrlParser' );
		this.urlParser = ( options && options.urlParser ) || new LayersUrlParser( { debug: this.debug } );

		// Create freshness checker for FR-10: Live Preview Without Page Edit/Save
		if ( options && options.freshnessChecker ) {
			this.freshnessChecker = options.freshnessChecker;
		} else {
			const FreshnessChecker = getClass( 'Viewer.FreshnessChecker', 'FreshnessChecker' );
			this.freshnessChecker = FreshnessChecker ? new FreshnessChecker( { debug: this.debug } ) : null;
		}

		// Create SlideController for slide-related operations
		const SlideController = getClass( 'Viewer.SlideController', 'SlideController' );
		this._slideController = SlideController ? new SlideController( { debug: this.debug } ) : null;

		// Track created wrappers for cleanup
		this._createdWrappers = new WeakMap();

		/** @type {Object|null} Cached mw.Api instance for reuse */
		this._api = null;
		this.deferredReader = new LegacyDeferredReader( this );
	}

	/**
	 * Log a debug message if debug mode is enabled.
	 *
	 * @private
	 * @param {...any} args Arguments to log
	 */
	debugLog( ...args ) {
		if ( this.debug && typeof mw !== 'undefined' && mw.log ) {
			mw.log( '[Layers:ViewerManager]', ...args );
		}
	}

	/**
	 * Log a warning message if debug mode is enabled.
	 *
	 * @private
	 * @param {...any} args Arguments to log
	 */
	debugWarn ( ...args ) {
		if ( this.debug && typeof mw !== 'undefined' && mw.log ) {
			mw.log.warn( '[Layers:ViewerManager]', ...args );
		}
	}

	/**
	 * Get or create a cached mw.Api instance.
	 *
	 * @private
	 * @return {Object|null} mw.Api instance or null if unavailable
	 */
	_getApi() {
		if ( typeof mw === 'undefined' || !mw.Api ) {
			return null;
		}
		if ( !this._api ) {
			this._api = new mw.Api();
		}
		return this._api;
	}

	/**
	 * Ensure an element has a positioned container for the viewer overlay.
	 *
	 * @private
	 * @param {HTMLImageElement} img Image element
	 * @return {HTMLElement} Positioned container
	 */
	ensurePositionedContainer ( img ) {
		let container = img.parentNode || img;
		const style = window.getComputedStyle( container );
		// A positioned native link may contain more than one image or other content.
		if ( !style || style.position === 'static' || container.tagName === 'A' ) {
			const wrapper = document.createElement( 'span' );
			wrapper.style.position = 'relative';
			wrapper.style.display = 'inline-block';
			container.insertBefore( wrapper, img );
			wrapper.appendChild( img );
			container = wrapper;

			// Track the wrapper we created for this image (for cleanup)
			if ( this._createdWrappers ) {
				this._createdWrappers.set( img, wrapper );
			}
		}
		return container;
	}

	/**
	 * Initialize a viewer for an image element with layer data.
	 *
	 * @param {HTMLImageElement} img Image element
	 * @param {Object|Array} layerData Layer data (object with layers array or array directly)
	 * @return {boolean} True if viewer was initialized
	 */
	initializeViewer ( img, layerData ) {
		const exact = ViewerManager.exactRowId( img, this.urlParser );
		if ( exact !== undefined && ( !exact || !img.layersExactSource ) ) { this.clearExactViewer( img ); return false; }
		const deferred = LegacyDeferredReader.selection( img );
		if ( deferred !== undefined && ( !deferred || img.layersDeferredAdmission !== LegacyDeferredReader.signature( img, deferred ) ) ) {
			this.clearExactViewer( img );
			return false;
		}
		if ( img.layersViewer ) {
			this.debugLog( 'initializeViewer: skipping, viewer already exists' );
			return false;
		}

		try {
			// Normalize payload to { layers: [...], baseWidth, baseHeight }
			let data = layerData;
			if ( Array.isArray( data ) ) {
				data = { layers: data };
			}
			// Values the page gives through {{#layers_fields:File:…}} fill {{name}} tokens of this file's drawing.
			const fields = window.Layers && window.Layers.DrawingFields;
			const filename = fields && ( deferred?.filename || this.extractFilenameFromImg( img ) );
			if ( filename && data && Array.isArray( data.layers ) ) {
				const layers = fields.fillLayers( data.layers, fields.forDrawing( fields.fileKey( filename ) ) );
				if ( layers !== data.layers ) {
					data = Object.assign( {}, data, { layers } );
				}
			}

			this.debugLog( 'initializeViewer: creating viewer with data:', {
				layerCount: data.layers ? data.layers.length : 0,
				backgroundVisible: data.backgroundVisible,
				baseWidth: data.baseWidth,
				baseHeight: data.baseHeight
			} );

			const container = this.ensurePositionedContainer( img );
			const LayersViewer = getClass( 'Viewer.LayersViewer', 'LayersViewer' );

			img.layersViewer = new LayersViewer( {
				container: container,
				imageElement: img,
				layerData: data
			} );

			// Initialize hover overlay with edit/view buttons
			this._initializeOverlay( img, container );

			let count = 0;
			if ( data.layers && data.layers.length ) {
				count = data.layers.length;
			}
			this.debugLog( 'Viewer initialized with', count, 'layers' );
			this.debugLog( 'baseWidth=', data.baseWidth, 'baseHeight=', data.baseHeight );
			return true;
		} catch ( e ) {
			this.debugWarn( 'Viewer init error:', e );
			return false;
		}
	}

	/**
	 * Initialize the hover overlay for an image with layers.
	 *
	 * @private
	 * @param {HTMLImageElement} img Image element
	 * @param {HTMLElement} container Positioned container
	 */
	_initializeOverlay( img, container ) {
		// Skip if overlay already exists
		if ( img.layersOverlay ) {
			return;
		}

		// Extract filename from image
		const deferred = LegacyDeferredReader.selection( img );
		const filename = deferred?.filename || this.extractFilenameFromImg( img );
		if ( !filename ) {
			this.debugLog( 'No filename for overlay, skipping' );
			return;
		}

		// Get set name from data attribute
		// data-layer-setname is explicit set name from existing layer data
		// data-layers-intent may be 'on', 'true', or a specific set name
		const layerSetId = ViewerManager.exactRowId( img, this.urlParser );
		if ( layerSetId === 0 ) { return; }
		let setname = img.getAttribute( 'data-layer-setname' ) || img.closest( 'a' )?.getAttribute( 'data-layer-setname' ) || '';
		if ( !setname && !layerSetId ) {
			const intent = img.getAttribute( 'data-layers-intent' ) || '';
			// Generic enable values name no set; leave it empty so the server
			// resolves whichever set this image actually has. Set names are
			// user-defined, so no name can be assumed to exist.
			const genericValues = [ 'on', 'true', 'all', '1' ];
			setname = genericValues.includes( intent.toLowerCase() ) ? '' : intent;
		}

		// Get ViewerOverlay class
		const ViewerOverlay = getClass( 'Viewer.Overlay', 'ViewerOverlay' );
		if ( !ViewerOverlay ) {
			this.debugLog( 'ViewerOverlay class not available' );
			return;
		}

		try {
			img.layersOverlay = new ViewerOverlay( {
				container: container,
				imageElement: img,
				filename: filename,
				setname: setname,
				page: deferred?.page || ViewerManager.rowPage( img ),
				...( layerSetId ? { layerSetId } : {} ),
				...( deferred ? { deferredSelection: deferred, canEdit: !img.hasAttribute( 'data-layers-noedit' ) &&
					!img.closest( 'a' )?.hasAttribute( 'data-layers-noedit' ) } : {} ),
				debug: this.debug
			} );
			this.debugLog( 'Overlay initialized for', filename );
		} catch ( e ) {
			this.debugWarn( 'Overlay init error:', e );
		}
	}

	/**
	 * Reinitialize a viewer with fresh layer data (FR-10: Live Preview).
	 *
	 * This is called when the inline data is stale (outdated) and fresh data
	 * has been fetched from the API. It destroys the existing viewer and
	 * creates a new one with the updated data.
	 *
	 * @param {HTMLImageElement} img Image element with existing viewer
	 * @param {Object} layerData Fresh layer data from API
	 * @return {boolean} True if viewer was reinitialized
	 */
	reinitializeViewer ( img, layerData ) {
		try {
			// Destroy existing viewer if present
			if ( img.layersViewer ) {
				if ( typeof img.layersViewer.destroy === 'function' ) {
					img.layersViewer.destroy();
				}
				img.layersViewer = null;
			}

			// Note: We don't destroy the overlay on reinitialize since
			// the overlay is reused (same buttons, just viewer data changes)

			// Clear any pending flags
			img.layersPending = false;

			// Initialize with fresh data
			const success = this.initializeViewer( img, layerData );
			if ( success ) {
				this.debugLog( 'Viewer reinitialized with fresh data' );
			}
			return success;
		} catch ( e ) {
			this.debugWarn( 'Viewer reinit error:', e );
			return false;
		}
	}

	/**
	 * Reinitialize a slide viewer with fresh layer data.
	 * Delegates to SlideController.
	 *
	 * @param {HTMLElement} container Slide container element
	 * @param {Object} payload Fresh layer data payload
	 * @return {boolean} True if slide viewer was reinitialized
	 */
	reinitializeSlideViewer( container, payload ) {
		if ( this._slideController ) {
			return this._slideController.reinitializeSlideViewer( container, payload );
		}
		this.debugWarn( 'reinitializeSlideViewer: SlideController not available' );
		return false;
	}

	/**
	 * Initialize only the edit/view overlay for an image, without a viewer.
	 *
	 * This is used when a layer set is referenced but doesn't exist yet,
	 * allowing users to click the edit button to create the new set.
	 *
	 * @param {HTMLImageElement} img Image element
	 * @param {string} [setname] The layer set name; omit for an unnamed set
	 * @return {boolean} True if overlay was initialized
	 */
	initializeOverlayOnly( img, setname ) {
		if ( !img ) {
			return false;
		}
		if ( ViewerManager.exactRowId( img, this.urlParser, setname ) !== undefined ) { return false; }

		// Skip if overlay already exists
		if ( img.layersOverlay ) {
			this.debugLog( 'initializeOverlayOnly: overlay already exists' );
			return false;
		}

		try {
			const container = this.ensurePositionedContainer( img );

			// Store the intended setname for overlay use
			if ( isSpecificSetName( setname ) ) {
				img.setAttribute( 'data-layer-setname', setname );
			}

			// Mark that this set needs to be auto-created when editing
			img.setAttribute( 'data-layer-autocreate', '1' );

			this._initializeOverlay( img, container );
			this.debugLog( 'Overlay-only initialized for non-existent set:', setname || '(unnamed)' );
			return true;
		} catch ( e ) {
			this.debugWarn( 'Overlay-only init error:', e );
			return false;
		}
	}

	/**
	 * Completely destroy a viewer and clean up all created DOM elements.
	 *
	 * This should be called when permanently removing a viewer from an image,
	 * such as during page teardown or when layers are removed from an image.
	 *
	 * @param {HTMLImageElement} img Image element with viewer to destroy
	 */
	destroyViewer( img ) {
		if ( !img ) {
			return;
		}

		// Destroy the viewer instance
		if ( img.layersViewer ) {
			if ( typeof img.layersViewer.destroy === 'function' ) {
				img.layersViewer.destroy();
			}
			img.layersViewer = null;
		}

		// Destroy the overlay
		if ( img.layersOverlay ) {
			if ( typeof img.layersOverlay.destroy === 'function' ) {
				img.layersOverlay.destroy();
			}
			img.layersOverlay = null;
		}

		// Clean up wrapper element if we created one
		if ( this._createdWrappers ) {
			const wrapper = this._createdWrappers.get( img );
			if ( wrapper && wrapper.parentNode ) {
				// Content replacement may have removed or moved the image already.
				if ( img.parentNode === wrapper ) { wrapper.parentNode.insertBefore( img, wrapper ); }
				if ( !wrapper.hasChildNodes() ) { wrapper.remove(); }
			}
			this._createdWrappers.delete( img );
		}

		// Clear flags
		img.layersPending = false;
		delete img.layersDeferredAdmission;
		if ( img.layersExactSource ) {
			const { adapter, original, attributes } = img.layersExactSource;
			// Only restore an element whose presentation we still own. Other extensions
			// may replace the image while a request is pending.
			if ( img.getAttribute( 'src' ) === attributes.src ) {
				for ( const [ key, value ] of Object.entries( original ) ) {
					if ( img.getAttribute( key ) !== attributes[ key ] ) { continue; }
					if ( value === null ) { img.removeAttribute( key ); }
					else { img.setAttribute( key, value ); }
				}
			}
			adapter.dispose();
			delete img.layersExactSource;
		}

		this.debugLog( 'Viewer destroyed and cleaned up' );
	}

	clearExactViewer( img ) {
		const anchor = img.closest( 'a' );
		this.destroyViewer( img );
		for ( const el of [ img, anchor ].filter( Boolean ) ) {
			for ( const key of [ 'data-layer-data', 'data-layer-setname', 'data-layer-revision', 'data-layer-autocreate' ] ) { el.removeAttribute( key ); }
		}
	}

	/** Verify decoding before the ordinary media gives way to exact pixels. */
	static decodeExactImage( url ) {
		return new Promise( ( resolve, reject ) => {
			const preview = new Image();
			preview.onload = resolve;
			preview.onerror = () => reject( 'layers-revision-unavailable' );
			preview.src = url;
		} );
	}

	displayExactSource( img, adapter, url, info, filename ) {
		const previous = img.layersExactSource;
		const original = previous?.original || Object.fromEntries(
			[ 'src', 'srcset', 'width', 'height', 'data-page', 'data-file-name' ].map( key => [ key, img.getAttribute( key ) ] ) );
		img.removeAttribute( 'srcset' );
		img.setAttribute( 'src', url );
		if ( Number( original.width ) > 0 ) {
			img.setAttribute( 'height',
				String( Math.max( 1, Math.round( Number( original.width ) * info.baseHeight / info.baseWidth ) ) ) );
		}
		img.setAttribute( 'data-page', String( info.page ) );
		img.setAttribute( 'data-file-name', filename );
		const attributes = Object.fromEntries( Object.keys( original ).map( key => [ key, img.getAttribute( key ) ] ) );
		img.layersExactSource = { adapter, original, attributes };
		previous?.adapter.dispose();
	}

	loadDeferredImage( img, api, refresh = false ) {
		return this.deferredReader.load( img, api, refresh );
	}

	scheduleDeferredImage( img, api ) {
		return this.deferredReader.schedule( img, api );
	}

	/** Load the authorized exact upload and saved page before drawing the row's layers. */
	async loadExactRow( img, api, filename, refresh = false ) {
		const id = ViewerManager.exactRowId( img, this.urlParser ), page = ViewerManager.rowPage( img );
		const adapter = window.Layers?.Viewer?.LegacyRowViewerAdapter;
		if ( !id || !adapter || !filename || img.layersPending ) { return false; }
		const requirePrivateSource = adapter.requiresPrivateSource( img );
		const previous = img.layersViewer, connected = img.isConnected;
		const source = img.getAttribute( 'src' ), srcset = img.getAttribute( 'srcset' ), declared = img.getAttribute( 'data-file-name' ), pending = {};
		img.layersPending = pending;
		let context;
		const current = () => img.layersPending === pending && ( !connected || img.isConnected ) && img.layersViewer === previous &&
			img.getAttribute( 'src' ) === source && img.getAttribute( 'srcset' ) === srcset && img.getAttribute( 'data-file-name' ) === declared &&
			adapter.requiresPrivateSource( img ) === requirePrivateSource &&
			ViewerManager.exactRowId( img, this.urlParser ) === id && ViewerManager.rowPage( img ) === page;
		try {
			const data = await api.get( { action: 'layersinfo', format: 'json', filename, layersetid: id, page } );
			if ( !current() ) { return false; }
			const info = data?.layersinfo, row = info?.layerset, raw = row?.data;
			const name = row?.name ?? row?.setName;
			if ( !adapter.matches( info, id, null ) || typeof name !== 'string' ) {
				this.clearExactViewer( img );
				return false;
			}
			context = new adapter( { filename, layerSetId: id, page, requirePrivateSource } );
			const exact = await context.read( info );
			const displayWidth = img.clientWidth || Number( img.getAttribute( 'width' ) ) || info.baseWidth;
			const rendition = await context.loadPage( exact, exact.initialPage,
				Math.max( 1, Math.min( 4096, Math.ceil( displayWidth * ( window.devicePixelRatio || 1 ) ) ) ) );
			if ( !current() ) { return false; }
			await ViewerManager.decodeExactImage( rendition.imageUrl );
			if ( !current() ) { return false; }
			this.displayExactSource( img, context, rendition.imageUrl, info, filename );
			context = null;
			img.setAttribute( 'data-layer-setname', name );
			img.removeAttribute( 'data-layer-autocreate' );
			if ( img.layersOverlay ) {
				if ( img.layersOverlay.layerSetId === id ) {
					img.layersOverlay.setname = name;
					img.layersOverlay.page = exact.initialPage;
				}
				else { img.layersOverlay.destroy?.(); img.layersOverlay = null; }
			}
			const payload = { ...rendition.layerData,
				backgroundVisible: window.Layers.LayerDataNormalizer?.normalizeBackgroundVisible( raw.backgroundVisible ) ?? true,
				backgroundOpacity: raw.backgroundOpacity !== undefined ? parseFloat( raw.backgroundOpacity ) : 1 };
			const success = refresh ? this.reinitializeViewer( img, payload ) : this.initializeViewer( img, payload );
			if ( !success ) { this.clearExactViewer( img ); }
			return success;
		} catch ( error ) {
			const code = typeof error === 'string' ? error : error?.code || error?.error?.code;
			if ( current() && [ 'setnotfound', 'filenotfound', 'permissiondenied', 'layers-revision-unavailable' ].includes( code ) ) { this.clearExactViewer( img ); }
			return false;
		} finally {
			context?.dispose();
			if ( img.layersPending === pending ) { img.layersPending = false; }
		}
	}

	/**
	 * Maximum concurrent API requests for batch operations.
	 * Limits server load during refreshAllViewers.
	 * @type {number}
	 */
	static MAX_CONCURRENT_REQUESTS = 5;

	/**
	 * Process an array of items with limited concurrency.
	 * Prevents overwhelming the server with parallel API requests.
	 *
	 * @private
	 * @param {Array} items Array of items to process
	 * @param {Function} processor Async function to process each item
	 * @param {number} [concurrency=5] Maximum concurrent operations
	 * @return {Promise<Array>} Promise resolving to array of results
	 */
	_processWithConcurrency( items, processor, concurrency ) {
		const limit = concurrency || ViewerManager.MAX_CONCURRENT_REQUESTS;
		const results = [];
		let index = 0;

		const processNext = () => {
			if ( index >= items.length ) {
				return Promise.resolve();
			}
			const currentIndex = index++;
			return processor( items[ currentIndex ], currentIndex ).then( ( result ) => {
				results[ currentIndex ] = result;
				return processNext();
			} );
		};

		// Start 'limit' number of parallel chains
		const chains = [];
		for ( let i = 0; i < Math.min( limit, items.length ); i++ ) {
			chains.push( processNext() );
		}

		return Promise.all( chains ).then( () => results );
	}

	/**
	 * Refresh all viewers on the page by fetching fresh data from the API.
	 *
	 * This is called when the modal editor closes after saving to ensure
	 * all viewers display the latest layer data without requiring a page refresh.
	 *
	 * @return {Promise<Object>} Promise resolving to result object:
	 *   - refreshed: number of viewers successfully refreshed
	 *   - failed: number of viewers that failed to refresh
	 *   - total: total number of viewers attempted
	 *   - errors: array of {filename, error} objects for failed refreshes
	 */
	refreshAllViewers() {
		this.debugLog( 'refreshAllViewers: starting' );

		// Prevent concurrent invocations from stacking API requests
		if ( this._refreshInProgress ) {
			this.debugLog( 'refreshAllViewers: already in progress, skipping' );
			return Promise.resolve( {
				refreshed: 0, failed: 0, total: 0, errors: [],
				skipped: true
			} );
		}
		this._refreshInProgress = true;

		// Find all images with layer viewers
		const viewerImages = Array.from(
			document.querySelectorAll( 'img' )
		).filter( img => img.layersViewer || ( LegacyDeferredReader.selection( img ) !== undefined &&
			( img.layersOverlay || img.layersDeferredAdmission || img.layersPending?.completion ) &&
			( !this.galleryOnly || img.hasAttribute( 'data-layers-gallery' ) ) ) );
		// Replies started before the editor closed cannot establish the fresh state.
		// Invalidate the full affected set before processing the bounded refresh queue.
		viewerImages.forEach( img => {
			if ( img.layersPending?.completion ) { img.layersPending.invalidated = true; }
		} );

		if ( viewerImages.length === 0 ) {
			this.debugLog( 'refreshAllViewers: no image viewers found, checking for slides' );
			// Even if no images, still refresh slides
			return this.refreshAllSlides().finally( () => {
				this._refreshInProgress = false;
			} );
		}

		this.debugLog( 'refreshAllViewers: found', viewerImages.length, 'viewers' );

		// Clear freshness cache for all images to force API fetch
		if ( this.freshnessChecker ) {
			viewerImages.forEach( ( img ) => {
				if ( ViewerManager.exactRowId( img, this.urlParser ) !== undefined || LegacyDeferredReader.selection( img ) !== undefined ) { return; }
				const filename = img.getAttribute( 'data-file-name' );
				const setName = img.getAttribute( 'data-layer-setname' ) || '';
				if ( filename ) {
					this.freshnessChecker.clearCache( filename, setName );
				}
			} );
		}

		// Fetch fresh data for each viewer via API
		const api = this._getApi();
		if ( !api ) {
			this.debugWarn( 'refreshAllViewers: mw.Api not available' );
			this._refreshInProgress = false;
			return Promise.resolve( {
				refreshed: 0,
				failed: viewerImages.length,
				total: viewerImages.length,
				errors: [ { filename: null, error: 'mw.Api not available' } ]
			} );
		}
		let refreshCount = 0;
		const errors = [];

		// Process each image with concurrency limiting to avoid overwhelming the server
		// P3.5 FIX: Limit to 5 concurrent requests
		const processViewer = ( img ) => {
			const filename = this.extractFilenameFromImg( img );
			if ( LegacyDeferredReader.selection( img ) !== undefined ) {
				return this.loadDeferredImage( img, api, true ).then( success => {
					if ( success ) { refreshCount++; }
					return { success, filename };
				} );
			}
			const exact = ViewerManager.exactRowId( img, this.urlParser );
			if ( exact !== undefined ) {
				if ( !exact ) { this.clearExactViewer( img ); return Promise.resolve( { success: false, filename } ); }
				return this.loadExactRow( img, api, filename, true ).then( success => {
					if ( success ) { refreshCount++; }
					return { success, filename };
				} );
			}
			const setName = img.getAttribute( 'data-layer-setname' ) || img.getAttribute( 'data-layers-intent' ) || '';

			if ( !filename ) {
				return Promise.resolve( { success: false, filename: null } );
			}

			const params = {
				action: 'layersinfo',
				format: 'json',
				filename: filename,
				// Cache buster to ensure fresh data after save
				_: Date.now()
			};
			if ( isSpecificSetName( setName ) ) {
				params.setname = setName;
			}
			const refreshPage = parseInt( img.getAttribute( 'data-page' ), 10 );
			if ( refreshPage > 1 ) {
				params.page = refreshPage;
			}

			return api.get( params ).then( ( data ) => {
				try {
					if ( !data || !data.layersinfo || !data.layersinfo.layerset ) {
						this.debugLog( 'refreshAllViewers: no layerset for', filename );
						return false;
					}

					const layerset = data.layersinfo.layerset;
					let layersArr = null;

					if ( layerset && layerset.data ) {
						const arrTag = Object.prototype.toString.call( layerset.data.layers );
						if ( layerset.data.layers && arrTag === '[object Array]' ) {
							layersArr = layerset.data.layers;
						} else if ( Array.isArray( layerset.data ) ) {
							layersArr = layerset.data;
						}
					}

					if ( !layersArr ) {
						layersArr = [];
					}

					// Normalize backgroundVisible: API returns 0/1 integers, convert to boolean
					const bgVisible = ( window.Layers && window.Layers.LayerDataNormalizer )
						? window.Layers.LayerDataNormalizer.normalizeBackgroundVisible(
							layerset.data && layerset.data.backgroundVisible )
						: true;

					const payload = {
						layers: layersArr,
						baseWidth: layerset.baseWidth || img.naturalWidth || img.width || null,
						baseHeight: layerset.baseHeight || img.naturalHeight || img.height || null,
						backgroundVisible: bgVisible,
						backgroundOpacity: layerset.data && layerset.data.backgroundOpacity !== undefined
							? parseFloat( layerset.data.backgroundOpacity ) : 1.0
					};

					const success = this.reinitializeViewer( img, payload );
					if ( success ) {
						refreshCount++;
						this.debugLog( 'refreshAllViewers: refreshed viewer for', filename );
					}
					return { success: success, filename: filename };
				} catch ( e ) {
					this.debugWarn( 'refreshAllViewers: error processing', filename, e );
					errors.push( { filename: filename, error: e.message || String( e ) } );
					return { success: false, filename: filename };
				}
			} ).catch( ( apiErr ) => {
				this.debugWarn( 'refreshAllViewers: API error for', filename, apiErr );
				const errMsg = apiErr && apiErr.message ? apiErr.message :
					( apiErr && apiErr.error && apiErr.error.info ? apiErr.error.info : String( apiErr ) );
				errors.push( { filename: filename, error: errMsg } );
				return { success: false, filename: filename };
			} );
		};

		// Use concurrency limiter to avoid overwhelming server (P3.5)
		return this._processWithConcurrency( viewerImages, processViewer ).then( ( results ) => {
			const failed = results.filter( ( r ) => !r.success ).length;
			this.debugLog( 'refreshAllViewers: completed, refreshed', refreshCount, 'of', viewerImages.length, 'image viewers' );
			if ( errors.length > 0 ) {
				this.debugWarn( 'refreshAllViewers:', errors.length, 'errors occurred:', errors );
			}

			// Also refresh all slide viewers
			return this.refreshAllSlides().then( ( slideResults ) => {
				return {
					refreshed: refreshCount + slideResults.refreshed,
					failed: failed + slideResults.failed,
					total: viewerImages.length + slideResults.total,
					errors: errors.concat( slideResults.errors )
				};
			} );
		} ).finally( () => {
			this._refreshInProgress = false;
		} );
	}

	/**
	 * Refresh all slide viewers on the page by fetching fresh data from the API.
	 *
	 * This is called by refreshAllViewers() to ensure slides are also updated
	 * when the modal editor closes after saving.
	 *
	 * @return {Promise<Object>} Promise resolving to result object
	 */
	refreshAllSlides() {
		if ( this._slideController ) {
			return this._slideController.refreshAllSlides();
		}
		this.debugWarn( 'refreshAllSlides: SlideController not available' );
		return Promise.resolve( { refreshed: 0, failed: 0, total: 0, errors: [] } );
	}

	/**
	 * Check freshness of initialized viewers and update stale ones (FR-10).
	 *
	 * After viewers are initialized with inline data, this method checks
	 * if the data is stale by comparing revision numbers with the API.
	 * If stale data is detected, the viewer is reinitialized with fresh data.
	 *
	 * @param {HTMLImageElement[]} images Array of images with initialized viewers
	 */
	checkAndRefreshStaleViewers ( images ) {
		if ( !this.freshnessChecker || !images || images.length === 0 ) {
			return;
		}

		// Filter to images that have revision info for freshness checking
		const checkableImages = images.filter( ( img ) =>
			ViewerManager.exactRowId( img, this.urlParser ) === undefined &&
			LegacyDeferredReader.selection( img ) === undefined &&
			img.hasAttribute( 'data-layer-revision' ) &&
			img.hasAttribute( 'data-file-name' )
		);

		if ( checkableImages.length === 0 ) {
			this.debugLog( 'No images with revision info to check' );
			return;
		}

		this.debugLog( 'Checking freshness for', checkableImages.length, 'images' );

		// Check freshness for all images
		this.freshnessChecker.checkMultipleFreshness( checkableImages )
			.then( ( resultMap ) => {
				resultMap.forEach( ( result, img ) => {
					if ( LegacyDeferredReader.selection( img ) !== undefined ) { return; }
					if ( !result.isFresh && result.layerData ) {
						this.debugLog(
							'Stale data detected for image, reinitializing',
							'(inline rev=', result.inlineRevision,
							', latest rev=', result.latestRevision, ')'
						);
						this.reinitializeViewer( img, result.layerData );
					}
				} );
			} )
			.catch( ( err ) => {
				this.debugWarn( 'Freshness check failed:', err );
			} );
	}

	/**
	 * Initialize inline, linked and API-backed thumbnails. A page-wide scan also starts slides.
	 */
	initializeLayerViewers () {
		// A gallery may be the only reason the module is present. Do not adopt
		// unrelated latest-set thumbnails during startup or a content rescan.
		const selector = this.galleryOnly ? 'img[data-layers-gallery]' : 'img';
		const deferred = new Set( Array.from( document.querySelectorAll( selector + '[data-layers-deferred], a[data-layers-deferred] ' + selector ) )
			.filter( img => LegacyDeferredReader.selection( img ) !== undefined ) );
		const filePageImage = LegacyDeferredReader.filePageImage();
		if ( !this.galleryOnly && LegacyDeferredReader.filePageSelection( filePageImage ) !== undefined ) { deferred.add( filePageImage ); }
		const api = deferred.size ? this._getApi() : null;
		this.deferredReader.sync( deferred, api );
		const images = Array.from( document.querySelectorAll( selector + '[data-layer-data]' ) ).filter( img => !deferred.has( img ) );

		const largeImages = Array.from( document.querySelectorAll( selector + '[data-layers-large]' ) ).filter( img => !deferred.has( img ) );
		this.initializeLargeImages( largeImages );

		if ( !this.galleryOnly ) {
			this.initializeSlides();
		}

		// Ensure the marker class exists for any img we found
		images.forEach( ( img ) => {
			const cls = img.getAttribute( 'class' ) || '';
			if ( !cls.includes( 'layers-thumbnail' ) ) {
				img.setAttribute( 'class', ( cls + ' layers-thumbnail' ).trim() );
			}
		} );

		this.debugLog( 'Found', images.length, 'candidate <img> elements with data-layer-data' );

		// Fallback: attributes on wrapping <a>, move them to img for viewer
		const anchors = Array.from( document.querySelectorAll( 'a[data-layer-data] > ' + selector ) );

		anchors.forEach( ( img ) => {
			if ( img.hasAttribute( 'data-layer-data' ) || deferred.has( img ) ) {
				return;
			}
			const a = img.parentNode && img.parentNode.nodeType === 1 ? img.parentNode : null;
			if ( a && a.hasAttribute( 'data-layer-data' ) ) {
				img.setAttribute( 'data-layer-data', a.getAttribute( 'data-layer-data' ) );
				const cls = img.getAttribute( 'class' ) || '';
				if ( !cls.includes( 'layers-thumbnail' ) ) {
					img.setAttribute( 'class', ( cls + ' layers-thumbnail' ).trim() );
				}
				images.push( img );
				this.debugLog( 'Moved data-layer-data from <a> to <img>' );
			}
		} );

		const initializedImages = [];
		images.forEach( ( img ) => {
			if ( img.layersViewer || img.layersPending ) {
				return;
			}
			const exact = ViewerManager.exactRowId( img, this.urlParser );
			if ( exact !== undefined ) {
				this.clearExactViewer( img );
				if ( exact ) { this.loadExactRow( img, new mw.Api(), this.extractFilenameFromImg( img ) ); }
				return;
			}
			try {
				const raw = img.getAttribute( 'data-layer-data' );
				if ( !raw ) {
					return;
				}
				
				let layerData = null;
				try {
					const decoded = this.urlParser.decodeHtmlEntities( raw );
					layerData = JSON.parse( decoded );
				} catch ( eParse ) {
					this.debugWarn( 'JSON parse error:', eParse.message );
					layerData = null;
				}
				if ( !layerData ) {
					return;
				}
				this.initializeViewer( img, layerData );
				initializedImages.push( img );
			} catch ( e ) {
				if ( typeof mw !== 'undefined' && mw.log && mw.log.error ) {
					mw.log.error( '[ViewerManager] Error processing image:', e );
				}
			}
		} );

		// FR-10: Refresh stale viewers without requiring a page edit.
		this.checkAndRefreshStaleViewers( initializedImages );
	}

	/**
	 * Initialize images with large layer data that requires API fetch.
	 *
	 * @param {HTMLImageElement[]} images Array of images with data-layers-large attribute
	 */
	initializeLargeImages( images ) {
		if ( !images || images.length === 0 ) {
			return;
		}

		const api = this._getApi();
		if ( !api ) {
			this.debugWarn( 'mw.Api not available for large image fetch' );
			return;
		}

		images.forEach( ( img ) => {
			// Skip if already initialized or pending
			if ( img.layersViewer || img.layersPending ) {
				return;
			}
			if ( LegacyDeferredReader.selection( img ) !== undefined ) {
				this.scheduleDeferredImage( img, api );
				return;
			}
			const exact = ViewerManager.exactRowId( img, this.urlParser );
			if ( exact !== undefined ) {
				if ( exact ) { this.loadExactRow( img, api, this.extractFilenameFromImg( img ) ); }
				return;
			}

			// Mark as pending to prevent duplicate fetches
			img.layersPending = true;

			// Get the layer set name from intent attribute
			const setName = img.getAttribute( 'data-layers-intent' ) || '';

			// Get filename from the image source
			const filename = this.extractFilenameFromImg( img );
			if ( !filename ) {
				this.debugWarn( 'Could not extract filename from image for large data fetch' );
				img.layersPending = false;
				return;
			}

			this.debugLog( 'Fetching large layer data for:', filename, 'set:', setName );

			const params = {
				action: 'layersinfo',
				format: 'json',
				filename: filename
			};
			if ( isSpecificSetName( setName ) ) {
				params.setname = setName;
			}
			const largePage = parseInt( img.getAttribute( 'data-page' ), 10 );
			if ( largePage > 1 ) {
				params.page = largePage;
			}

			api.get( params ).then( ( data ) => {
				try {
					if ( !data || !data.layersinfo || !data.layersinfo.layerset ) {
						this.debugLog( 'No layerset returned for large image' );
						return;
					}

					const layerset = data.layersinfo.layerset;
					let layersArr = null;

					if ( layerset && layerset.data ) {
						const arrTag = Object.prototype.toString.call( layerset.data.layers );
						if ( layerset.data.layers && arrTag === '[object Array]' ) {
							layersArr = layerset.data.layers;
						} else if ( Array.isArray( layerset.data ) ) {
							layersArr = layerset.data;
						}
					}

					if ( !layersArr || !layersArr.length ) {
						this.debugLog( 'No layers in fetched data for large image' );
						return;
					}

					// Normalize backgroundVisible: API returns 0/1 integers, convert to boolean
					const bgVisible = ( window.Layers && window.Layers.LayerDataNormalizer )
						? window.Layers.LayerDataNormalizer.normalizeBackgroundVisible(
							layerset.data.backgroundVisible )
						: true;

					const payload = {
						layers: layersArr,
						baseWidth: layerset.baseWidth || img.naturalWidth || img.width || null,
						baseHeight: layerset.baseHeight || img.naturalHeight || img.height || null,
						backgroundVisible: bgVisible,
						backgroundOpacity: layerset.data.backgroundOpacity !== undefined
							? parseFloat( layerset.data.backgroundOpacity ) : 1.0
					};

						this.initializeViewer( img, payload );
					// Always clear pending flag (P3-208: was only cleared on failure,
					// blocking re-initialization after viewer destruction)
					img.layersPending = false;
				} catch ( e2 ) {
					this.debugWarn( 'Error processing fetched large image data:', e2 );
					img.layersPending = false;
				}
			} ).catch( ( apiErr ) => {
				this.debugWarn( 'API request failed for large image:', apiErr );
				img.layersPending = false;
			} );
		} );
	}

	/**
	 * Initialize slides (canvas-based layers without parent images).
	 * Delegates to SlideController.
	 */
	initializeSlides() {
		if ( this._slideController ) {
			this._slideController.initializeSlides();
		} else {
			this.debugWarn( 'initializeSlides: SlideController not available' );
		}
	}

	/**
	 * Initialize a slide viewer for a container element.
	 * Delegates to SlideController.
	 *
	 * @param {HTMLElement} container Slide container element
	 * @param {Object} payload Layer data payload
	 */
	initializeSlideViewer( container, payload ) {
		if ( this._slideController ) {
			this._slideController.initializeSlideViewer( container, payload );
		} else {
			this.debugWarn( 'initializeSlideViewer: SlideController not available' );
		}
	}

	/**
	 * Check if current user has edit permission for layers.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @return {boolean} True if user can edit layers
	 */
	canUserEdit() {
		if ( this._slideController ) {
			return this._slideController.canUserEdit();
		}
		return false;
	}

	/**
	 * Set up click handler for slide edit button.
	 * Delegates to SlideController.
	 *
	 * @param {HTMLElement} container Slide container element
	 */
	setupSlideEditButton( container ) {
		if ( this._slideController ) {
			this._slideController.setupSlideEditButton( container );
		}
	}

	/**
	 * Set up the slide overlay with edit and view buttons.
	 * Delegates to SlideController.
	 *
	 * @param {HTMLElement} container Slide container element
	 * @param {Object} payload Layer data payload
	 */
	setupSlideOverlay( container, payload ) {
		if ( this._slideController ) {
			this._slideController.setupSlideOverlay( container, payload );
		}
	}

	/**
	 * Handle click on slide edit button.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @param {HTMLElement} container Slide container element
	 */
	handleSlideEditClick( container ) {
		if ( this._slideController ) {
			this._slideController.handleSlideEditClick( container );
		}
	}

	/**
	 * Handle click on slide view (full size) button.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @param {HTMLElement} container Slide container element
	 * @param {Object} payload Layer data payload
	 */
	handleSlideViewClick( container, payload ) {
		if ( this._slideController ) {
			this._slideController.handleSlideViewClick( container, payload );
		}
	}

	/**
	 * Get localized message with fallback.
	 *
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
	 * Create pencil icon SVG for edit button.
	 * Kept in ViewerManager as it's also used by ViewerOverlay.
	 *
	 * @private
	 * @return {SVGElement} Pencil icon
	 */
	/**
	 * Create pencil icon SVG for edit button.
	 * Delegates to shared ViewerIcons utility.
	 *
	 * @private
	 * @return {SVGElement} Pencil icon
	 */
	_createPencilIcon() {
		if ( window.Layers && window.Layers.ViewerIcons ) {
			return window.Layers.ViewerIcons.createPencilIcon( { size: 16, color: '#fff' } );
		}
		// Should not happen — ViewerIcons is in ext.layers.shared dependency
		return document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
	}

	/**
	 * Create expand icon SVG for view button.
	 * Delegates to shared ViewerIcons utility.
	 *
	 * @private
	 * @return {SVGElement} Expand icon
	 */
	_createExpandIcon() {
		if ( window.Layers && window.Layers.ViewerIcons ) {
			return window.Layers.ViewerIcons.createExpandIcon( { size: 16, color: '#fff' } );
		}
		return document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
	}

	/**
	 * Open the slide editor.
	 * Delegates to SlideController.
	 *
	 * @param {Object} slideData Slide configuration data
	 */
	openSlideEditor( slideData ) {
		if ( this._slideController ) {
			this._slideController.openSlideEditor( slideData );
		} else {
			this.debugWarn( 'openSlideEditor: SlideController not available' );
		}
	}

	/**
	 * Check if modal editor should be used for slides.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @return {boolean} True if modal should be used
	 */
	_shouldUseModalForSlide() {
		if ( this._slideController ) {
			return this._slideController._shouldUseModalForSlide();
		}
		return false;
	}

	/**
	 * Build the URL for the slide editor.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @param {Object} slideData Slide data
	 * @return {string} Editor URL
	 */
	buildSlideEditorUrl( slideData ) {
		if ( this._slideController ) {
			return this._slideController.buildSlideEditorUrl( slideData );
		}
		return '';
	}

	/**
	 * Render an empty slide (placeholder for slides with no content).
	 * Delegates to SlideController.
	 *
	 * @param {HTMLElement} container Slide container element
	 * @param {number} width Canvas width
	 * @param {number} height Canvas height
	 */
	renderEmptySlide( container, width, height ) {
		if ( this._slideController ) {
			this._slideController.renderEmptySlide( container, width, height );
		}
	}

	/**
	 * Draw empty state content on canvas.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @param {CanvasRenderingContext2D} ctx Canvas context
	 * @param {number} width Canvas width
	 * @param {number} height Canvas height
	 * @param {HTMLElement} container Slide container
	 */
	drawEmptyStateContent( ctx, width, height, container ) {
		if ( this._slideController ) {
			this._slideController.drawEmptyStateContent( ctx, width, height, container );
		}
	}

	/**
	 * Get the empty state main message.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @return {string} Message text
	 */
	getEmptyStateMessage() {
		if ( this._slideController ) {
			return this._slideController.getEmptyStateMessage();
		}
		return 'Empty Slide';
	}

	/**
	 * Get the empty state hint text.
	 * Delegates to SlideController.
	 *
	 * @private
	 * @return {string} Hint text
	 */
	getEmptyStateHint() {
		if ( this._slideController ) {
			return this._slideController.getEmptyStateHint();
		}
		return 'Use the Edit button to add content';
	}

	/**
	 * Regex patterns for filename extraction
	 *
	 * @private
	 * @type {Object}
	 */
	static FILENAME_PATTERNS = {
		// Matches: /images/a/ab/Filename.ext or /Filename.ext at end of URL
		// Captures the filename including extension
		SRC_URL: /\/(?:images\/.*?\/)?([^/]+\.[a-zA-Z]+)(?:[?]|$)/,

		// Matches: Wikitext bracket characters that should be stripped
		WIKITEXT_BRACKETS: /[\x5B\x5D]/g
	};

	/**
	 * Extract filename from an image element.
	 *
	 * @param {HTMLImageElement} img Image element
	 * @return {string|null} Filename or null if not found
	 */
	extractFilenameFromImg( img ) {
		let filename = null;
		const patterns = ViewerManager.FILENAME_PATTERNS;

		// Try data-file-name attribute first
		const fileNameAttr = img.getAttribute( 'data-file-name' );
		if ( fileNameAttr ) {
			filename = fileNameAttr;
		} else {
			// Try extracting from src URL
			const src = img.src || '';
			const srcMatch = src.match( patterns.SRC_URL );
			if ( srcMatch && srcMatch[ 1 ] ) {
				filename = this.urlParser.stripThumbnailPrefix(
					decodeURIComponent( srcMatch[ 1 ] )
				);
			} else {
				// Try extracting from parent link href. Delegated so the query-string
				// form and localised namespaces are handled the same way everywhere;
				// the local pattern here used to accept only /File: with an English
				// prefix.
				const parent = img.parentNode;
				if ( parent && parent.tagName === 'A' ) {
					filename = this.urlParser.fileNameFromHref(
						parent.getAttribute( 'href' ) || ''
					);
				}
			}
		}

		// Sanitize: strip any wikitext brackets that might have leaked through
		if ( filename ) {
			filename = filename.replace( patterns.WIKITEXT_BRACKETS, '' );
		}

		return filename;
	}

	/**
	 * On File pages, initialize the main image by fetching layer data via API
	 * if server-side attributes are missing.
	 *
	 * @return {Promise|undefined} API promise or undefined if not applicable
	 */
	initializeFilePageFallback () {
		try {
			if ( typeof mw === 'undefined' ) {
				return;
			}

			const ns = this.urlParser.getNamespaceNumber();
			if ( ns !== 6 ) {
				return; // NS_FILE only
			}

			// A witnessed File-page link must never retry through an unpinned legacy read.
			const img = LegacyDeferredReader.filePageImage();
			if ( !img ) { return; }
			if ( LegacyDeferredReader.filePageSelection( img ) !== undefined ) {
				return this.loadDeferredImage( img, this._getApi() );
			}
			// Require explicit layers= in URL
			const pageLayersVal = this.urlParser.getPageLayersParam();
			if ( !pageLayersVal ) {
				this.debugLog( 'Skipping file page fallback: no layers= in URL' );
				return;
			}

			// Find the main file image
			if ( img.layersViewer || img.layersPending ) {
				return;
			}
			if ( LegacyDeferredReader.selection( img ) !== undefined ) {
				return this.loadDeferredImage( img, this._getApi() );
			}
			if ( img.getAttribute( 'data-layer-data' ) ) {
				return;
			}
			const exact = ViewerManager.exactRowId( img, this.urlParser, pageLayersVal );
			if ( exact === 0 ) { return; }

			// Get filename from page
			const pageName = mw.config.get( 'wgPageName' ) || '';
			const canonNs = mw.config.get( 'wgCanonicalNamespace' ) || 'File';
			const prefix = canonNs + ':';
			let filename;
			if ( pageName.startsWith( prefix ) ) {
				filename = pageName.slice( prefix.length );
			} else {
				filename = pageName;
			}
			try {
				filename = decodeURIComponent( filename );
			} catch ( decodeError ) {
				this.debugWarn( 'Failed to decode filename URI:', decodeError.message );
			}
			filename = filename.replace( /_/g, ' ' );

			// Fetch layer data via API
			const api = this._getApi();
			if ( !api ) {
				this.debugWarn( 'mw.Api not available for layer data fetch' );
				return Promise.resolve();
			}
			if ( exact ) { return this.loadExactRow( img, api, filename ); }
			return api.get( ( () => {
				const fileParams = {
					action: 'layersinfo',
					format: 'json',
					filename: filename
				};
				let filePage = parseInt( img.getAttribute( 'data-page' ), 10 );
				if ( !( filePage > 1 ) ) {
					try {
						filePage = parseInt(
							new URL( window.location.href ).searchParams.get( 'page' ), 10
						);
					} catch ( e ) {
						filePage = NaN;
					}
				}
				if ( filePage > 1 ) {
					fileParams.page = filePage;
				}
				return fileParams;
			} )() ).then( ( data ) => {
				try {
					if ( !data || !data.layersinfo || !data.layersinfo.layerset ) {
						return;
					}

					const layerset = data.layersinfo.layerset;
					let layersArr = null;

					if ( layerset && layerset.data ) {
						const arrTag = Object.prototype.toString.call( layerset.data.layers );
						if ( layerset.data.layers && arrTag === '[object Array]' ) {
							layersArr = layerset.data.layers;
						} else if ( Array.isArray( layerset.data ) ) {
							layersArr = layerset.data;
						}
					}

					if ( !layersArr || !layersArr.length ) {
						return;
					}

				// Normalize backgroundVisible: API returns 0/1 integers, convert to boolean
				const bgVisible = ( window.Layers && window.Layers.LayerDataNormalizer )
					? window.Layers.LayerDataNormalizer.normalizeBackgroundVisible(
						layerset.data.backgroundVisible )
					: true;

				const payload = {
					layers: layersArr,
					baseWidth: layerset.baseWidth || img.naturalWidth || img.width || null,
					baseHeight: layerset.baseHeight || img.naturalHeight || img.height || null,
					backgroundVisible: bgVisible,
					backgroundOpacity: layerset.data.backgroundOpacity !== undefined
						? parseFloat( layerset.data.backgroundOpacity ) : 1.0
					};

					this.initializeViewer( img, payload );
					this.debugLog( 'File page fallback initialized with', layersArr.length, 'layers' );
				} catch ( e2 ) {
					this.debugWarn( 'File page fallback error:', e2 );
				}
			} ).catch( ( apiErr ) => {
				this.debugWarn( 'File page API request failed:', apiErr );
			} );
		} catch ( e ) {
			this.debugWarn( 'File page fallback outer error:', e );
		}
	}
}

	// Export to window.Layers namespace (preferred)
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Viewer = window.Layers.Viewer || {};
		window.Layers.Viewer.Manager = ViewerManager;
	}

	// CommonJS export for Jest testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = ViewerManager;
	}

}() );
