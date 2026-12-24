/** Standalone historical view startup. Never loads the editor or resolves latest content. */
( function () {
	'use strict';
	const HOSTS = '.layers-bound-slide, img.layers-bound-file, .layers-bound-file-view';
	const mounted = new WeakMap();
	// Diff pages show the same drawing at two revisions; the server emits these hosts per request.
	const COMPARISON_HOSTS = '.layers-drawing-diff-view';
	const IMAGE_BOX_STYLES = [ 'vertical-align', 'background-color' ].concat(
		...[ 'top', 'right', 'bottom', 'left' ].map( ( side ) => [ 'margin-' + side, 'padding-' + side,
			'border-' + side + '-width', 'border-' + side + '-style', 'border-' + side + '-color' ] ) );
	// {{name}} in drawing text shows the value the page gives through {{#layers_fields:}}.
	const DrawingFields = () => window.Layers.DrawingFields;
	/** Prepare async slide assets for printing. Hold paint until shown, focused or printed. */
	function renderInline( canvas, surface, failure, source, defer, links ) {
		if ( links ) {
			// Linked slides must participate in tab order even before scrolling them into view.
			let overlay;
			const painted = interaction => {
				if ( overlay ) {
					overlay.refresh( canvas );
				} else {
					overlay = new window.Layers.Viewer.PageOwnedInlineLinks( canvas, surface, links, interaction );
				}
				return overlay.items;
			};
			const release = window.Layers.Viewer.renderPageOwnedRevision(
				canvas, surface, failure, window.Layers.LayerRenderer, document.fonts, source, false, painted );
			return () => {
				overlay?.dispose();
				release();
			};
		}
		const paint = paused => window.Layers.Viewer.renderPageOwnedRevision(
			canvas, surface, failure, window.Layers.LayerRenderer, document.fonts, source, paused );
		if ( !defer || surface.kind !== 'slide' || typeof window.IntersectionObserver !== 'function' ) {
			return paint();
		}
		let observer = null, started = false, stopped = false;
		let cleanup = surface.layers.some( l => l.type === 'image' || ( l.type === 'customShape' && l.svg ) ) ?
			paint( true ) : null;
		const host = canvas.closest( '.layers-bound-slide' ) || canvas.parentElement;
		let cancelText;
		const clearHooks = () => {
			cancelText?.();
			if ( observer ) {
				try { observer.disconnect(); } catch ( error ) { /* A failed observer must not block painting. */ }
				observer = null;
			}
			window.removeEventListener( 'beforeprint', start );
			host.removeEventListener( 'focusin', start );
		};
		const dispose = () => {
			if ( stopped ) { return; }
			stopped = true; clearHooks();
			if ( cleanup ) { const release = cleanup; cleanup = null; release(); }
		};
		const start = event => {
			if ( stopped || started ) { return; }
			started = true; clearHooks();
			try {
				const printing = event?.type === 'beforeprint';
				if ( printing && !cleanup ) { cleanup = paint( true ); }
				if ( cleanup?.activate ) {
					cleanup.activate( printing );
					return;
				}
				const release = cleanup || paint();
				if ( typeof release !== 'function' ) { failure(); return; }
				if ( stopped ) { release(); } else { cleanup = release; }
			} catch ( error ) { failure(); }
		};
		window.addEventListener( 'beforeprint', start );
		host.addEventListener( 'focusin', start );
		try {
			observer = new window.IntersectionObserver( entries => {
				if ( entries.some( entry => entry.target === canvas && entry.isIntersecting ) ) { start(); }
			}, { rootMargin: '0px' } );
			if ( started || stopped ) { clearHooks(); } else { observer.observe( canvas ); }
		} catch ( error ) { start(); }
		if ( !started && !stopped && window.requestAnimationFrame && window.Layers.Viewer.layerText &&
			surface.layers.some( layer => [ 'text', 'textbox', 'callout' ].includes( layer.type ) ) ) {
			cancelText = window.Layers.Viewer.slideText?.defer( canvas, host, request => {
				cleanup = cleanup || paint( true );
				cleanup?.prepareText?.( request );
			} );
		}
		return dispose;
	}
	/**
	 * @param {Object} bundle Bound drawing
	 * @param {Object|undefined} fields Plain-text values by name for this drawing
	 * @return {Object} The bundle, or a copy whose text layers show the values; unknown names stay as written
	 */
	function withFields( bundle, fields ) {
		const layers = DrawingFields().fillLayers( bundle.surface.layers, fields );
		return layers === bundle.surface.layers ? bundle :
			Object.assign( {}, bundle, { surface: Object.assign( {}, bundle.surface, { layers } ) } );
	}
	/**
	 * @param {Object|null} config wgLayersDrawingFields
	 * @return {Object} Values by drawing ID and name
	 */
	function fieldsFromConfig( config ) {
		return DrawingFields().fromConfig( config );
	}
	function mount( container, bundle, options ) {
		let view;
		try {
			view = new window.Layers.Viewer.PageOwnedRevisionView( Object.assign( {
				bundle,
				adapter: new window.Layers.Editor.PageOwnedSnapshotAdapter(),
				message: ( ...args ) => mw.msg( ...args ),
				render: ( canvas, surface, failure, source ) => {
					const draw = () => renderInline( canvas, surface, failure, source,
						options?.deferUntilVisible, options?.links );
					const images = window.Layers.WikiImages;
					return images?.has( surface.layers ) ? images.inline( canvas, surface, bundle, draw, failure ) : draw();
				}
			}, options ) );
			view.mount( container );
		} catch ( error ) {
			if ( view ) {
				view.dispose();
			}
			container.textContent = mw.msg( 'layers-page-history-render-failed' );
		}
		return () => {
			if ( view ) {
				view.dispose();
			}
		};
	}
	function mountControls( container, bundle, binding, fields, api, readOnly = false ) {
		const Overlay = !container.hasAttribute( 'data-layers-no-controls' ) && window.Layers.Viewer.Overlay;
		const Adapter = window.Layers.Viewer.PageOwnedViewerAdapter;
		const lightbox = window.Layers.lightbox;
		if ( typeof Overlay !== 'function' || typeof Adapter !== 'function' || !lightbox ||
			!Number.isInteger( bundle.pageId ) || binding !== 'v1:' + bundle.pageId + ':' + bundle.surface.id ) {
			return () => {};
		}
		let context;
		let disposed = false;
		container.classList.add( 'layers-bound-controls' );
		const config = mw.config;
		const canEdit = !readOnly && typeof bundle.editUrl === 'string' && bundle.editUrl.trim().length > 0 &&
			!container.hasAttribute( 'data-layers-noedit' ) && config.get( 'wgAction' ) === 'view' &&
			!new URL( window.location.href ).searchParams.has( 'oldid' ) &&
			!new URL( window.location.href ).searchParams.has( 'diff' ) &&
			!config.get( 'wgDiffOldId' ) && !config.get( 'wgDiffNewId' ) &&
			bundle.revisionId === config.get( 'wgCurRevisionId' ) &&
			bundle.revisionId === config.get( 'wgRevisionId' );
		const overlay = new Overlay( { container, canEdit,
			onEdit: () => { window.location.href = bundle.editUrl; },
			onView: ( opener ) => {
				if ( disposed ) {
					return;
				}
				context = new Adapter( { api: api || new mw.Api(), bundle, binding, fields } );
				lightbox.open( { filename: bundle.surface.label, pageOwned: context, opener } );
			} } );
		overlay.init();
		return () => {
			disposed = true;
			overlay.destroy();
			container.classList.remove( 'layers-bound-controls' );
			if ( context && lightbox.pageOwned === context ) {
				lightbox.close( true );
			}
		};
	}
	function mountCreation( root, revisionId, api ) {
		const config = typeof mw !== 'undefined' && mw.config;
		const entries = config && config.get( 'wgLayersCreationOverlays' );
		const Overlay = window.Layers.Viewer.Overlay;
		const lightbox = window.Layers.lightbox;
		const disposers = [];
		if ( !entries || typeof entries !== 'object' || typeof Overlay !== 'function' || !lightbox ||
			config.get( 'wgAction' ) !== 'view' || config.get( 'wgRevisionId' ) !== revisionId ||
			config.get( 'wgCurRevisionId' ) !== revisionId || config.get( 'wgDiffOldId' ) ||
			config.get( 'wgDiffNewId' ) || new URL( window.location.href ).searchParams.has( 'oldid' ) ||
			new URL( window.location.href ).searchParams.has( 'diff' ) ) {
			return () => {};
		}
		root.querySelectorAll( 'img.layers-creation-image, .layers-creation-slide' ).forEach( ( container ) => {
			if ( mounted.has( container ) ) {
				return;
			}
			const identity = container.getAttribute( 'data-layers-creation' );
			const entry = Object.prototype.hasOwnProperty.call( entries, identity ) && entries[ identity ];
			let parts;
			try {
				parts = JSON.parse( identity );
			} catch ( error ) {
				return;
			}
			const isImage = container.tagName === 'IMG';
			const isPdf = isImage && Array.isArray( parts ) && parts[ 2 ] === 'pdf';
			if ( !Array.isArray( parts ) || parts.length !== ( isPdf ? 6 : 5 ) ||
				parts[ 0 ] !== config.get( 'wgArticleId' ) || parts[ 1 ] !== revisionId ||
				parts[ 2 ] !== ( isPdf ? 'pdf' : isImage ? 'image' : 'slide' ) ||
				!entry || entry.identity !== identity || entry.kind !== parts[ 2 ] || !entry.preview ||
				entry.preview.kind !== entry.kind || !Array.isArray( entry.preview.layers ) || entry.preview.layers.length ||
				( isPdf && ( !Number.isInteger( parts[ 5 ] ) || parts[ 5 ] < 1 ||
					!entry.preview.viewer || entry.preview.viewer.initialPage !== parts[ 5 ] ||
					entry.preview.viewer.pageId !== parts[ 0 ] || entry.preview.viewer.revisionId !== parts[ 1 ] ||
					!entry.preview.viewer.pages || !entry.preview.viewer.pages[ 0 ] ||
					!entry.preview.viewer.pages[ 0 ].surface || !entry.preview.viewer.pages[ 0 ].surface.source ||
					entry.preview.viewer.pages[ 0 ].surface.source.fileTitle !== parts[ 3 ] ||
					typeof entry.preview.viewer.label !== 'string' ||
					entry.preview.viewer.label.replace( /[\s_]+/gu, ' ' ).trim().toLowerCase() !== parts[ 4 ] ||
					typeof window.Layers.Viewer.PageOwnedPdfCreationViewerAdapter !== 'function' ) ) ) {
				return;
			}
			const host = isImage ? document.createElement( 'span' ) : container;
			if ( isImage ) {
				host.style.display = 'inline-block';
				host.style.maxWidth = '100%';
				container.before( host );
				host.appendChild( container );
			}
			host.classList.add( 'layers-bound-controls' );
			let disposed = false;
			let session;
			let context;
			const overlay = new Overlay( { container: host,
				canEdit: typeof entry.editUrl === 'string' && entry.editUrl.length > 0 &&
					!container.hasAttribute( 'data-layers-noedit' ),
				onEdit: () => { window.location.href = entry.editUrl; },
				onView: ( opener ) => {
					if ( !disposed ) {
						if ( isPdf ) {
							context = new window.Layers.Viewer.PageOwnedPdfCreationViewerAdapter( {
								api: api || new mw.Api(), viewer: entry.preview.viewer, selection: entry.preview.selection } );
							lightbox.open( { filename: entry.label, pageOwned: context, opener } );
						} else {
							lightbox.open( Object.assign( {}, entry.preview, { filename: entry.label,
								explicitEmpty: true, opener } ) );
						}
						session = lightbox._sessionToken;
					}
				} } );
			overlay.init();
			const dispose = () => {
				if ( mounted.get( container ) !== dispose ) {
					return;
				}
				disposed = true;
				if ( session !== undefined && lightbox._sessionToken === session &&
					( isPdf ? lightbox.pageOwned === context : lightbox.explicitEmpty ) ) {
					lightbox.close( true );
				}
				overlay.destroy();
				mounted.delete( container );
				host.classList.remove( 'layers-bound-controls' );
				if ( isImage && host.contains( container ) ) {
					host.replaceWith( container );
				}
			};
			mounted.set( container, dispose );
			disposers.push( dispose );
		} );
		return () => disposers.forEach( ( dispose ) => dispose() );
	}
	// An old disposer must not remove a newer view on the same host.
	function trackView( host, viewDispose, controlsDispose ) {
		const dispose = () => {
			if ( mounted.get( host ) === dispose ) {
				controlsDispose();
				viewDispose();
				mounted.delete( host );
			}
		};
		mounted.set( host, dispose );
		return dispose;
	}
	function mountInline( root, bundles, fields, api, selected, preview = false ) {
		const disposers = [];
		root.querySelectorAll( HOSTS ).forEach( ( container ) => {
			if ( mounted.has( container ) ) {
				return;
			}
			const binding = container.getAttribute( 'data-layers-binding' );
			if ( selected && !selected.has( binding ) ) {
				return;
			}
			const unavailable = () => {
				if ( container.classList.contains( 'layers-bound-slide' ) &&
					container.hasAttribute( 'data-layers-unavailable' ) ) {
					container.textContent = container.getAttribute( 'data-layers-unavailable' );
				}
			};
			if ( !bundles || !Object.prototype.hasOwnProperty.call( bundles, binding ) ) {
				unavailable();
				return;
			}
			let bundle = bundles[ binding ];
			if ( !bundle || !bundle.surface ||
				String( bundle.revisionId ) !== container.getAttribute( 'data-layers-revision' ) ) {
				unavailable();
				return;
			}
			const admitted = bundle;
			if ( fields && typeof fields === 'object' &&
				Object.prototype.hasOwnProperty.call( fields, bundle.surface.id ) ) {
				bundle = withFields( bundle, fields[ bundle.surface.id ] );
			}
			const links = window.Layers.Viewer.PageOwnedInlineLinks?.forEmbed( bundle, binding, preview );
			const isFile = container.tagName === 'IMG' || container.classList.contains( 'layers-bound-file-view' );
			if ( isFile !== ( bundle.surface.kind === 'image' || bundle.surface.kind === 'pdf' ) ) {
				unavailable();
				return;
			}
			if ( !isFile ) {
				container.textContent = '';
				const viewDispose = mount( container, bundle, { caption: false, deferUntilVisible: true, links } );
				const controlsDispose = mountControls( container, admitted, binding, fields, api, preview );
				disposers.push( trackView( container, viewDispose, controlsDispose ) );
				return;
			}
			// Keep core's layout box and link; the canvas replaces the (possibly newer) image version.
			const host = container.tagName === 'IMG' ? document.createElement( 'span' ) : container;
			host.className = 'layers-bound-file-view';
			host.setAttribute( 'data-layers-binding', binding );
			host.setAttribute( 'data-layers-revision', String( bundle.revisionId ) );
			if ( container.hasAttribute( 'data-layers-noedit' ) ) {
				host.setAttribute( 'data-layers-noedit', '1' );
			}
			// The skin styles the image by element and class; the host must take the same box or the page moves.
			const computed = window.getComputedStyle( container );
			IMAGE_BOX_STYLES.forEach( ( name ) => {
				host.style.setProperty( name, computed.getPropertyValue( name ) );
			} );
			host.style.display = 'inline-block';
			host.style.maxWidth = '100%';
			host.style.width = ( parseInt( container.getAttribute( 'width' ), 10 ) || container.width ||
				parseFloat( container.style.width ) ) + 'px';
			const label = container.getAttribute( 'alt' ) || container.getAttribute( 'data-layers-label' ) || '';
			host.setAttribute( 'data-layers-label', label );
			if ( container !== host ) {
				container.replaceWith( host );
			}
			const viewDispose = mount( host, bundle, { inline: true, label, links } );
			const controlsDispose = mountControls( host, admitted, binding, fields, api, preview );
			disposers.push( trackView( host, viewDispose, controlsDispose ) );
		} );
		return () => disposers.forEach( ( dispose ) => dispose() );
	}
	// The API limit applies to each request, not to the number of changed surfaces.
	function readBatches( api, owner, revid, bindings, controls ) {
		const batches = [];
		for ( let i = 0; i < bindings.length; i += 50 ) {
			const selected = bindings.slice( i, i + 50 );
			const pending = Promise.resolve().then( () => api.get( { action: 'layersread', formatversion: 2,
				owner, revid, binding: selected, ...( controls ? { controls: 1 } : {} ) } ) )
				.then( response => response?.layersread?.bindings || {} ).catch( () => ( {} ) );
			batches.push( { bindings: selected, pending } );
		}
		return batches;
	}
	/** Load layer sets for the exact displayed revision. @return {Promise<Function>} Disposer */
	function loadInline( root, api, owner, revisionId, fields, preview = false ) {
		const creationDispose = preview ? () => {} : mountCreation( root, revisionId, api );
		const bindings = [];
		root.querySelectorAll( HOSTS ).forEach( ( host ) => {
			const binding = host.getAttribute( 'data-layers-binding' );
			if ( binding && host.getAttribute( 'data-layers-revision' ) === String( revisionId ) &&
				!bindings.includes( binding ) ) {
				bindings.push( binding );
			}
		} );
		if ( !bindings.length || typeof owner !== 'string' || !owner || !Number.isInteger( revisionId ) ) {
			mountInline( root, {}, fields, api );
			return Promise.resolve( creationDispose );
		}
		const reader = window.Layers && window.Layers.InlineRead;
		const early = !preview && reader && typeof reader.take === 'function' ? reader.take( root, owner, revisionId, bindings ) : null;
		let batches;
		if ( early ) {
			batches = early.batches || [ { pending: Promise.resolve( early ).catch( () => ( {} ) ) } ];
		} else {
			batches = readBatches( api, owner, revisionId, bindings, !preview );
		}
		if ( batches.length === 1 ) {
			return batches[ 0 ].pending.then( bundles => {
				const release = mountInline( root, bundles, fields, api, null, preview );
				return () => { creationDispose(); release(); };
			} );
		}
		let stopped = false;
		const disposers = [ creationDispose ];
		const dispose = () => {
			if ( stopped ) { return; }
			stopped = true;
			window.removeEventListener( 'pagehide', dispose );
			disposers.forEach( release => release() );
		};
		window.addEventListener( 'pagehide', dispose, { once: true } );
		const current = () => root !== document || ( mw.config.get( 'wgPageName' ) === owner &&
			mw.config.get( 'wgRevisionId' ) === revisionId );
		return Promise.all( batches.map( batch => Promise.resolve( batch.pending ).catch( () => ( {} ) )
			.then( bundles => {
				if ( !stopped && current() ) {
					disposers.push( mountInline( root, bundles, fields, api, new Set( batch.bindings ), preview ) );
				}
			} ) ) ).then( () => {
				if ( !stopped && current() ) { mountInline( root, {}, fields, api ); }
				return dispose;
			} );
	}
	/**
	 * Fetch and mount each comparison host's layer set at its own revision.
	 * @param {Document|Element} root
	 * @param {Object} api mw.Api-compatible client
	 * @param {string} owner Displayed page name
	 * @return {Promise<Function>} Disposer
	 */
	function loadComparison( root, api, owner, fieldsByRevision = {} ) {
		const byRevision = new Map();
		const unavailable = host => host.querySelector( '.layers-drawing-diff__loading' )?.remove();
		root.querySelectorAll( COMPARISON_HOSTS ).forEach( host => {
			const revision = Number( host.dataset.layersRevision );
			const binding = host.dataset.layersBinding;
			if ( !binding || !Number.isInteger( revision ) || revision <= 0 || typeof owner !== 'string' || !owner ) {
				unavailable( host );
				return;
			}
			if ( !byRevision.has( revision ) ) { byRevision.set( revision, new Map() ); }
			const groups = byRevision.get( revision );
			if ( !groups.has( binding ) ) { groups.set( binding, [] ); }
			groups.get( binding ).push( host );
		} );
		const requests = [], disposers = [];
		let stopped = false;
		const dispose = () => {
			if ( stopped ) { return; }
			stopped = true;
			window.removeEventListener( 'pagehide', dispose );
			disposers.forEach( release => release() );
		};
		if ( byRevision.size ) { window.addEventListener( 'pagehide', dispose, { once: true } ); }
		byRevision.forEach( ( groups, revision ) => {
			const fields = fieldsByRevision[ revision ] || {};
			for ( const batch of readBatches( api, owner, revision, Array.from( groups.keys() ), false ) ) {
				requests.push( batch.pending.then( bundles => {
					if ( stopped ) { return; }
					for ( const binding of batch.bindings ) {
						const bundle = Object.prototype.hasOwnProperty.call( bundles, binding ) ? bundles[ binding ] : null;
						for ( const host of groups.get( binding ) ) {
							if ( mounted.has( host ) ) { continue; }
							if ( bundle?.revisionId !== revision || !bundle.surface ||
								binding !== 'v1:' + bundle.pageId + ':' + bundle.surface.id ) {
								unavailable( host );
								continue;
							}
							host.textContent = '';
							const release = mount( host, withFields( bundle, fields[ bundle.surface.id ] ) );
							const controls = mountControls( host, bundle, binding, fields, api, true );
							disposers.push( trackView( host, release, controls ) );
						}
					}
				} ) );
			}
		} );
		return Promise.all( requests ).then( () => dispose );
	}
	function watchHistory( dispose ) {
		window.addEventListener( 'pagehide', dispose, { once: true } );
		window.addEventListener( 'pageshow', ( event ) => {
			if ( event.persisted ) {
				// Reauthorize the exact URL after back/forward cache restoration.
				window.location.reload();
			}
		} );
	}
	window.Layers.Viewer.history = { mount, watchHistory };
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = mount;
		module.exports.mountInline = mountInline;
		module.exports.loadInline = loadInline;
		module.exports.loadComparison = loadComparison;
		module.exports.withFields = withFields;
		module.exports.fieldsFromConfig = fieldsFromConfig;
		module.exports.mountControls = mountControls;
	}
	if ( typeof $ === 'function' && typeof mw !== 'undefined' ) {
		$( () => {
			const container = document.getElementById( 'layers-history-container' );
			if ( !container && !document.querySelector( HOSTS ) && !document.querySelector( COMPARISON_HOSTS ) &&
				!document.querySelector( 'img.layers-creation-image, .layers-creation-slide' ) ) {
				return;
			}
			let dispose = () => {};
			let disposed = false;
			if ( container ) {
				const bundle = mw.config.get( 'wgLayersRevisionView' );
				const fields = fieldsFromConfig( mw.config.get( 'wgLayersDrawingFields' ) );
				const viewDispose = mount( container, bundle && withFields( bundle, fields[ bundle.surface.id ] ) );
				const controlsDispose = bundle ? mountControls( container, bundle,
					'v1:' + bundle.pageId + ':' + bundle.surface.id, fields, new mw.Api(), true ) : () => {};
				dispose = () => { controlsDispose(); viewDispose(); };
			} else {
				const api = new mw.Api();
				const preview = mw.config.get( 'wgLayersFormPreview' );
				const root = preview && document.getElementById( 'wikiPreview' );
				if ( preview && !root ) {
					return;
				}
				Promise.all( preview ? [
					loadInline( root, api, preview.owner, preview.revisionId, fieldsFromConfig( preview.fields ), true )
				] : [
					loadInline( document, api, mw.config.get( 'wgPageName' ), mw.config.get( 'wgRevisionId' ),
						fieldsFromConfig( mw.config.get( 'wgLayersDrawingFields' ) ) ),
					loadComparison( document, api, mw.config.get( 'wgPageName' ) )
				] ).then( ( disposers ) => {
					const inlineDispose = () => disposers.forEach( ( part ) => part() );
					if ( disposed ) {
						inlineDispose();
					} else {
						dispose = inlineDispose;
					}
				} );
			}
			watchHistory( () => {
				disposed = true;
				dispose();
			} );
		} );
	}
}() );
