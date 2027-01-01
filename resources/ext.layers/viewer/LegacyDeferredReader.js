/** Ordinary legacy article reads bound to the exact current upload. */
( function () {
	'use strict';

class LegacyDeferredReader {
	constructor( manager ) {
		this.manager = manager;
		this.requests = new Map();
		this.queue = [];
		this.active = 0;
		this.generation = 0;
		this.targets = new Map();
		this.observer = undefined;
		this.listening = false;
		this.interact = event => {
			const target = event.target;
			const image = target.closest?.( 'img' );
			if ( image ) {
				this.activate( image, true );
			} else {
				target.closest?.( 'a' )?.querySelectorAll( 'img' ).forEach( img => this.activate( img, true ) );
			}
		};
		this.beforePrint = () => this.targets.forEach( ( record, img ) => this.activate( img ) );
		this.pageHide = event => {
			this.dispose();
			if ( event.persisted ) {
				window.addEventListener( 'pageshow', () => this.manager.initializeLayerViewers(), { once: true } );
			}
		};
	}

	/** Read the server's ordinary selection, keeping invalid markers distinct from old markup. */
	static selection( img ) {
		const witnessedPage = LegacyDeferredReader.filePageSelection( img );
		if ( witnessedPage !== undefined ) { return witnessedPage; }
		const anchor = img?.closest( 'a' );
		const attribute = key => img?.getAttribute( key ) ?? anchor?.getAttribute( key );
		const marker = attribute( 'data-layers-deferred' );
		if ( marker == null ) { return undefined; }
		const filename = attribute( 'data-file-name' );
		const sourceWitness = attribute( 'data-layers-source' );
		const intent = attribute( 'data-layers-intent' );
		const page = Number( attribute( 'data-page' ) ?? 1 );
		const subset = attribute( 'data-layers-subset' );
		if ( marker !== '1' || !filename || !/^[a-f0-9]{64}$/.test( sourceWitness || '' ) ||
			!Number.isSafeInteger( page ) || page < 1 ||
			!( intent === 'on' || /^name:.+/.test( intent || '' ) ) || ( subset != null && intent !== 'on' ) ) {
			return null;
		}
		return {
			filename, page, sourceWitness, setName: intent === 'on' ? null : intent.slice( 5 ),
			subset: subset == null ? null : subset.toLowerCase().split( ',' ).map( id => id.trim() ),
			...( img.hasAttribute( 'data-layers-private-source' ) ? { privateSource: true } : {} )
		};
	}

	static filePageImage() {
		return document.querySelector( '#file img, .fullMedia a > img, .mw-filepage-content img' );
	}

	/** The witness in an explicit File-page URL takes priority over thumbnail metadata. */
	static filePageSelection( img ) {
		if ( !img || typeof mw === 'undefined' || Number( mw.config?.get?.( 'wgNamespaceNumber' ) ) !== 6 ) {
			return undefined;
		}
		const params = new URL( window.location.href ).searchParams;
		const witnessKeys = Array.from( params.keys() ).filter( key => key.toLowerCase() === 'sourcewitness' );
		if ( !witnessKeys.length || img !== LegacyDeferredReader.filePageImage() ) { return undefined; }
		const sourceWitness = params.get( 'sourcewitness' );
		const intent = params.get( 'layers' );
		const sourcePage = img.getAttribute( 'data-page' ) ?? img.closest( 'a' )?.getAttribute( 'data-page' );
		const pageValue = params.get( 'page' ) ?? sourcePage ?? '1';
		const page = Number( pageValue );
		const title = mw.config.get( 'wgPageName' ) || '';
		const separator = title.indexOf( ':' );
		const filename = separator > -1 ? title.slice( separator + 1 ).replace( /_/g, ' ' ) : '';
		if ( witnessKeys.length !== 1 || witnessKeys[ 0 ] !== 'sourcewitness' || params.getAll( 'layers' ).length !== 1 || params.has( 'Layers' ) ||
			params.getAll( 'page' ).length > 1 || params.has( 'layersetid' ) || params.has( 'layerset' ) ||
			!/^[a-f0-9]{64}$/.test( sourceWitness || '' ) || !filename || !intent ||
			!/^[1-9]\d*$/.test( pageValue ) || !Number.isSafeInteger( page ) ||
			( sourcePage != null && Number( sourcePage ) !== page ) ) {
			return null;
		}
		const normalized = intent.trim().toLowerCase();
		if ( [ 'off', 'none', 'false', '0' ].includes( normalized ) || /^id:/i.test( intent ) ) { return null; }
		const generic = [ 'on', 'all', 'true', '1' ].includes( normalized );
		// Older witnessed viewer links used a raw subset or bare name. Full-size
		// viewing uses the complete selected set, including when it came from a subset.
		const subset = /^[a-z0-9,]+$/i.test( intent ) && intent.includes( ',' );
		const setName = generic || subset ? null : intent.startsWith( 'name:' ) ? intent.slice( 5 ) : intent;
		if ( setName === '' || ( setName !== null && !setName.trim() ) ) { return null; }
		return { filename, page, sourceWitness, setName, subset: null };
	}

	static params( selection ) {
		const params = { action: 'layersinfo', format: 'json', filename: selection.filename,
			page: selection.page, sourcewitness: selection.sourceWitness, limit: 1 };
		if ( selection.setName !== null ) { params.setname = selection.setName; }
		if ( selection.privateSource ) { params.exactsource = true; }
		return params;
	}

	static admittedInfo( data, selection ) {
		const info = data?.layersinfo;
		const missing = info?.layerset === null || ( info?.layerset === undefined && info?.setMissing === 1 );
		if ( info?.sourceWitness !== selection.sourceWitness || info.page !== selection.page ||
			( !missing && ( info.setMissing === 1 || typeof info.layerset?.name !== 'string' ||
				( selection.privateSource && ( !info.sourceAssetUrl || Number( info.sourceIsCurrent ) !== 1 ) ) ) ) ) {
			throw new Error( 'layers-revision-unavailable' );
		}
		for ( const value of [ info.imageUrl, info.sourceUrl, info.sourceAssetUrl ].filter( Boolean ) ) {
			const url = new URL( value, window.location.href );
			if ( ![ 'http:', 'https:' ].includes( url.protocol ) || url.username || url.password ||
				( value === info.sourceAssetUrl && url.origin !== window.location.origin ) ) {
				throw new Error( 'layers-revision-unavailable' );
			}
		}
		if ( selection.privateSource && !missing &&
			new URL( info.sourceAssetUrl, window.location.href ).searchParams.getAll( 'sourcewitness' ).join( ' ' ) !==
				selection.sourceWitness ) {
			throw new Error( 'layers-revision-unavailable' );
		}
		return missing && info.layerset === undefined ? { ...info, layerset: null } : info;
	}

	/** Include the thumbnail identity in the asynchronous admission guard. */
	static signature( img, selection ) {
		const owned = img.layersExactSource;
		const exact = owned && img.getAttribute( 'src' ) === owned.attributes.src && !img.hasAttribute( 'srcset' );
		return JSON.stringify( [ selection, exact ? owned.original.src : img.getAttribute( 'src' ),
			exact ? owned.original.srcset : img.getAttribute( 'srcset' ),
			img.getAttribute( 'data-layers-noedit' ) ?? img.closest( 'a' )?.getAttribute( 'data-layers-noedit' ) ] );
	}

	/** Reconcile the current content scan before observing new occurrences. */
	sync( images, api ) {
		for ( const img of this.targets.keys() ) {
			if ( !images.has( img ) ) { this.release( img ); }
		}
		images.forEach( img => this.schedule( img, api ) );
	}

	startObserver() {
		if ( !this.listening ) {
			this.listening = true;
			for ( const type of [ 'focusin', 'pointerdown', 'click' ] ) {
				document.addEventListener( type, this.interact, true );
			}
			window.addEventListener( 'beforeprint', this.beforePrint );
			window.addEventListener( 'pagehide', this.pageHide );
		}
		if ( this.observer !== undefined ) { return; }
		try {
			this.observer = new window.IntersectionObserver( entries => {
				entries.forEach( entry => {
					if ( entry.isIntersecting ) { this.activate( entry.target ); }
				} );
			} );
		} catch ( error ) { this.observer = null; }
	}

	/** Preserve the native image/link until an exact selection can be admitted. */
	schedule( img, api ) {
		const selection = LegacyDeferredReader.selection( img );
		if ( selection === undefined || ( this.manager.galleryOnly && !img.hasAttribute( 'data-layers-gallery' ) ) ) {
			return;
		}
		if ( !selection || this.manager.constructor.exactRowId( img, this.manager.urlParser ) !== undefined ) {
			this.release( img );
			this.manager.clearExactViewer( img );
			return;
		}
		const anchor = img.closest( 'a' );
		const signature = LegacyDeferredReader.signature( img, selection );
		const previous = this.targets.get( img );
		if ( previous?.signature === signature && previous.anchor === anchor && ( previous.api || !api ) ) { return; }
		if ( previous ) { this.release( img ); }
		// Do not leave cached layer metadata available on an unadmitted thumbnail.
		if ( !img.layersPending && img.layersDeferredAdmission !== signature ) {
			this.manager.clearExactViewer( img );
		}
		const record = { signature, anchor, api };
		this.targets.set( img, record );
		this.startObserver();
		if ( img.layersDeferredAdmission === signature || img.layersPending ) { return; }
		this.ensureTabIndex( img, record );
		if ( Number( window.mw?.config?.get( 'wgNamespaceNumber' ) ) === 6 &&
			img === LegacyDeferredReader.filePageImage() ) {
			return this.activate( img );
		}
		if ( !this.observer ) { return this.activate( img ); }
		if ( document.activeElement === img || anchor?.contains( document.activeElement ) ) {
			return this.activate( img );
		}
		try { this.observer.observe( img ); } catch ( error ) {
			this.observer.disconnect();
			this.observer = null;
			this.beforePrint();
		}
	}

	activate( img, priority = false ) {
		const record = this.targets.get( img );
		if ( !record ) { return; }
		if ( !img.isConnected ) { this.release( img ); return; }
		const selection = LegacyDeferredReader.selection( img );
		if ( !selection || this.manager.constructor.exactRowId( img, this.manager.urlParser ) !== undefined ||
			( this.manager.galleryOnly && !img.hasAttribute( 'data-layers-gallery' ) ) ) {
			this.release( img );
			return;
		}
		if ( record.signature !== LegacyDeferredReader.signature( img, selection ) || record.anchor !== img.closest( 'a' ) ) {
			this.schedule( img, record.api );
			return this.activate( img, priority );
		}
		this.observer?.unobserve( img );
		if ( priority && img.layersPending ) { this.prioritize( JSON.stringify( LegacyDeferredReader.params( selection ) ) ); }
		return this.load( img, record.api, false, priority );
	}

	ensureTabIndex( img, record ) {
		if ( ( !record.anchor || record.anchor.tabIndex < 0 ) && img.tabIndex < 0 ) {
			record.tabIndex = img.getAttribute( 'tabindex' );
			img.setAttribute( 'tabindex', '0' );
		}
	}

	restoreTabIndex( img, record ) {
		if ( record.tabIndex !== undefined && img.getAttribute( 'tabindex' ) === '0' ) {
			if ( record.tabIndex === null ) { img.removeAttribute( 'tabindex' ); }
			else { img.setAttribute( 'tabindex', record.tabIndex ); }
		}
		delete record.tabIndex;
	}

	release( img ) {
		const record = this.targets.get( img );
		if ( !record ) { return; }
		this.targets.delete( img );
		this.observer?.unobserve( img );
		this.restoreTabIndex( img, record );
		this.manager.clearExactViewer( img );
	}

	dispose() {
		this.targets.forEach( ( record, img ) => this.release( img ) );
		this.observer?.disconnect();
		this.observer = undefined;
		for ( const type of [ 'focusin', 'pointerdown', 'click' ] ) {
			document.removeEventListener( type, this.interact, true );
		}
		window.removeEventListener( 'beforeprint', this.beforePrint );
		window.removeEventListener( 'pagehide', this.pageHide );
		this.listening = false;
		this.generation++;
		this.requests.clear();
		for ( const request of this.queue.splice( 0 ) ) { request.reject( new Error( 'layers-revision-unavailable' ) ); }
	}

	/** Share only unsettled requests for the same source, page and selected set. */
	prioritize( key ) {
		const index = this.queue.findIndex( request => request.key === key );
		if ( index > 0 ) { this.queue.unshift( this.queue.splice( index, 1 )[ 0 ] ); }
	}

	requestInfo( api, selection, priority ) {
		const params = LegacyDeferredReader.params( selection );
		const key = JSON.stringify( params );
		if ( !this.requests.has( key ) ) {
			const request = new Promise( ( resolve, reject ) => {
				this.queue.push( { api, params, key, resolve, reject, generation: this.generation } );
			} );
			this.requests.set( key, request );
			if ( priority ) { this.prioritize( key ); }
			this.drainRequests();
			return request;
		}
		if ( priority ) { this.prioritize( key ); }
		return this.requests.get( key );
	}

	drainRequests() {
		while ( this.active < this.manager.constructor.MAX_CONCURRENT_REQUESTS && this.queue.length ) {
			const request = this.queue.shift();
			this.active++;
			const settle = ( callback, value ) => {
				if ( request.generation === this.generation ) { this.requests.delete( request.key ); }
				this.active--;
				this.drainRequests();
				callback( value );
			};
			Promise.resolve().then( () => request.api.get( request.params ) ).then(
				value => settle( request.resolve, value ), error => settle( request.reject, error ) );
		}
	}

	/** Hydrate current, authorized data without exposing it in shared parser HTML. */
	async load( img, api, refresh = false, priority = false ) {
		const manager = this.manager;
		const selection = LegacyDeferredReader.selection( img );
		if ( selection === undefined ) { return false; }
		if ( !selection || manager.constructor.exactRowId( img, manager.urlParser ) !== undefined ) {
			manager.clearExactViewer( img );
			return false;
		}
		const signature = LegacyDeferredReader.signature( img, selection );
		if ( !api || ( !refresh && img.layersDeferredAdmission === signature ) ) { return false; }
		if ( img.layersPending ) {
			const earlier = img.layersPending;
			if ( !refresh || !earlier.completion ) { return false; }
			const generation = this.generation;
			earlier.invalidated = true;
			await earlier.completion;
			if ( generation !== this.generation || !img.isConnected ||
				LegacyDeferredReader.signature( img, LegacyDeferredReader.selection( img ) ) !== signature ) { return false; }
			return this.load( img, api, true, priority );
		}
		if ( !refresh && ( img.layersViewer || img.layersOverlay ) ) { manager.clearExactViewer( img ); }
		const previous = img.layersViewer, connected = img.isConnected;
		const pending = {};
		pending.completion = new Promise( resolve => { pending.settle = resolve; } );
		let transferFocus = false;
		let adapter;
		const current = () => !pending.invalidated && img.layersPending === pending && ( !connected || img.isConnected ) &&
			img.layersViewer === previous &&
			LegacyDeferredReader.signature( img, LegacyDeferredReader.selection( img ) ) === signature;
		img.layersPending = pending;
		// A deferred marker must never consume cached inline payload or auto-create metadata.
		for ( const element of [ img, img.closest( 'a' ) ].filter( Boolean ) ) {
			element.removeAttribute( 'data-layer-data' );
		}
		try {
			const data = await this.requestInfo( api, selection, priority );
			if ( !current() ) { return false; }
			const info = LegacyDeferredReader.admittedInfo( data, selection );
			const row = info.layerset;
			transferFocus = this.targets.get( img )?.tabIndex !== undefined && document.activeElement === img;
			if ( row === null ) {
				manager.clearExactViewer( img );
				img.layersDeferredAdmission = signature;
				if ( selection.setName !== null && selection.subset === null ) {
					img.setAttribute( 'data-layer-setname', selection.setName );
					manager.initializeOverlayOnly( img, selection.setName );
				}
				return true;
			}
			const raw = row.data;
			const allLayers = Array.isArray( raw ) ? raw : raw?.layers;
			if ( !Array.isArray( allLayers ) ) { throw new Error( 'layers-revision-unavailable' ); }
			const selected = selection.subset === null ? allLayers : allLayers.filter( layer =>
				layer?.id != null && selection.subset.includes( String( layer.id ).slice( 0, 4 ).toLowerCase() ) );
			// Viewers normalize and render their own layer objects in place.
			const layers = typeof structuredClone === 'function' ? structuredClone( selected ) : JSON.parse( JSON.stringify( selected ) );
			if ( selection.privateSource ) {
				const Adapter = window.Layers.Viewer.LegacyRowViewerAdapter;
				adapter = new Adapter( {
					filename: selection.filename, layerSetId: Number( row.id ), page: selection.page, requirePrivateSource: true
				} );
				const viewer = await adapter.read( info );
				const width = img.clientWidth || Number( img.getAttribute( 'width' ) ) || info.baseWidth;
				const rendition = await adapter.loadPage( viewer, selection.page,
					Math.max( 1, Math.min( 4096, Math.ceil( width * ( window.devicePixelRatio || 1 ) ) ) ) );
				await manager.constructor.decodeExactImage( rendition.imageUrl );
				if ( !current() ) { return false; }
				manager.displayExactSource( img, adapter, rendition.imageUrl, info, selection.filename );
				adapter = null;
			}
			img.setAttribute( 'data-layer-setname', row.name );
			img.removeAttribute( 'data-layer-autocreate' );
			if ( row.revision != null ) { img.setAttribute( 'data-layer-revision', String( row.revision ) ); }
			if ( img.layersOverlay ) {
				if ( img.layersOverlay.autoCreate || JSON.stringify( img.layersOverlay.deferredSelection ) !== JSON.stringify( selection ) ) {
					img.layersOverlay.destroy?.(); img.layersOverlay = null;
				}
				else { img.layersOverlay.setname = row.name; img.layersOverlay.deferredSelection = selection; }
			}
			const payload = {
				layers,
				baseWidth: row.baseWidth || img.naturalWidth || img.width || null,
				baseHeight: row.baseHeight || img.naturalHeight || img.height || null,
				backgroundVisible: window.Layers.LayerDataNormalizer?.normalizeBackgroundVisible( raw.backgroundVisible ) ?? true,
				backgroundOpacity: raw.backgroundOpacity !== undefined ? parseFloat( raw.backgroundOpacity ) : 1
			};
			img.layersDeferredAdmission = signature;
			const success = refresh ? manager.reinitializeViewer( img, payload ) : manager.initializeViewer( img, payload );
			if ( !success ) { manager.clearExactViewer( img ); }
			return success;
		} catch ( error ) {
			manager.debugWarn( 'Deferred layer read failed:', error );
			if ( current() ) { manager.clearExactViewer( img ); }
			return false;
		} finally {
			adapter?.dispose();
			try {
				if ( img.layersPending === pending ) {
					if ( !current() && img.layersViewer === previous ) { manager.clearExactViewer( img ); }
					else { img.layersPending = false; }
				}
				const record = this.targets.get( img );
				if ( record?.signature === signature && img.isConnected ) {
					if ( img.layersViewer || img.layersOverlay ) {
						// Moving a focused, unlinked image into a positioned host can drop
						// focus. Continue at the host so the next Tab reaches its controls.
						if ( transferFocus && [ img, document.body ].includes( document.activeElement ) ) {
							img.layersOverlay?.container.focus( { preventScroll: true } );
						}
						this.restoreTabIndex( img, record );
					} else { this.ensureTabIndex( img, record ); }
				}
			} finally {
				pending.settle();
			}
		}
	}

}
	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.LegacyDeferredReader = LegacyDeferredReader;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = LegacyDeferredReader;
	}
}() );
