/** Standalone historical view startup. Never loads the editor or resolves latest content. */
( function () {
	'use strict';
	const HOSTS = '.layers-bound-slide, img.layers-bound-file:not([data-layers-pdf-preview]), .layers-bound-file-view';
	const ARCHIVE_SOURCE = 'data-layers-archive-source';
	const EXACT_SOURCE = 'data-layers-exact-binding';
	const mounted = new WeakMap();
	// Diff pages show the same drawing at two revisions; the server emits these hosts per request.
	const COMPARISON_HOSTS = '.layers-drawing-diff-view';
	const IMAGE_BOX_STYLES = [ 'vertical-align', 'background-color' ].concat(
		...[ 'top', 'right', 'bottom', 'left' ].map( ( side ) => [ 'margin-' + side, 'padding-' + side,
			'border-' + side + '-width', 'border-' + side + '-style', 'border-' + side + '-color' ] ) );
	// {{name}} in drawing text shows the value the page gives through {{#layers_fields:}}.
	const DrawingFields = () => window.Layers.DrawingFields;
	/** Prepare async slide assets for printing. Hold paint until shown, focused or printed. */
	function renderInline( canvas, surface, failure, source, defer, links, onPaint, waitForArt ) {
		if ( links ) {
			// Linked slides must participate in tab order even before scrolling them into view.
			let overlay;
			const painted = interaction => {
				onPaint?.();
				if ( overlay ) {
					overlay.refresh( canvas );
				} else {
					overlay = new window.Layers.Viewer.PageOwnedInlineLinks( canvas, surface, links, interaction );
				}
				return overlay.items;
			};
			const release = window.Layers.Viewer.renderPageOwnedRevision(
				canvas, surface, failure, window.Layers.LayerRenderer, document.fonts, source, false, painted, waitForArt );
			return () => {
				overlay?.dispose();
				release();
			};
		}
		const paint = paused => window.Layers.Viewer.renderPageOwnedRevision(
			canvas, surface, failure, window.Layers.LayerRenderer, document.fonts, source, paused, onPaint, waitForArt );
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
	/** Scope all page-owned readers to the verified preview instead of the special page. */
	function articleContext() {
		const preview = mw.config.get( 'wgLayersFormPreview' );
		return preview ? { root: document.getElementById( 'wikiPreview' ), owner: preview.owner,
			revisionId: preview.revisionId, fields: fieldsFromConfig( preview.fields ), preview: true } :
			{ root: document, owner: mw.config.get( 'wgPageName' ), revisionId: mw.config.get( 'wgRevisionId' ),
				fields: fieldsFromConfig( mw.config.get( 'wgLayersDrawingFields' ) ), preview: false };
	}
	function mount( container, bundle, options ) {
		let view;
		try {
			view = new window.Layers.Viewer.PageOwnedRevisionView( Object.assign( {
				bundle,
				adapter: new window.Layers.Editor.PageOwnedSnapshotAdapter(),
				message: ( ...args ) => mw.msg( ...args ),
				render: ( canvas, surface, failure, source ) => {
					const failed = options?.onFailure ? () => { failure(); options.onFailure(); } : failure;
					const draw = () => renderInline( canvas, surface, failed, source,
						options?.deferUntilVisible, options?.links, options?.onPaint, options?.waitForArt );
					const images = window.Layers.WikiImages;
					return images?.has( surface.layers ) ? images.inline( canvas, surface, bundle, draw, failed ) : draw();
				}
			}, options ) );
			view.mount( container );
		} catch ( error ) {
			if ( view ) {
				view.dispose();
			}
			container.textContent = mw.msg( 'layers-page-history-render-failed' );
			options?.onFailure?.();
		}
		return () => {
			if ( view ) {
				view.dispose();
			}
		};
	}
	function mountControls( container, bundle, binding, fields, api, readOnly = false, requireExactImage = false, viewerOptions ) {
		const Overlay = !container.hasAttribute( 'data-layers-no-controls' ) && window.Layers.Viewer.Overlay;
		const Adapter = window.Layers.Viewer.PageOwnedViewerAdapter;
		const Intent = window.Layers.Viewer.PageOwnedViewerIntent;
		if ( typeof Overlay !== 'function' || typeof Adapter !== 'function' || !Intent ||
			!Number.isInteger( bundle.pageId ) || binding !== 'v1:' + bundle.pageId + ':' + bundle.surface.id ) {
			return () => {};
		}
		let context, lightbox;
		container.classList.add( 'layers-bound-controls' );
		const config = mw.config;
		const bindingMarker = container.getAttribute( 'data-layers-binding' );
		const revisionMarker = container.getAttribute( 'data-layers-revision' );
		const history = container.id === 'layers-history-container';
		const canEdit = !readOnly && typeof bundle.editUrl === 'string' && bundle.editUrl.trim().length > 0 &&
			!container.hasAttribute( 'data-layers-noedit' ) && config.get( 'wgAction' ) === 'view' &&
			!new URL( window.location.href ).searchParams.has( 'oldid' ) &&
			!new URL( window.location.href ).searchParams.has( 'diff' ) &&
			!config.get( 'wgDiffOldId' ) && !config.get( 'wgDiffNewId' ) &&
			bundle.revisionId === config.get( 'wgCurRevisionId' ) &&
			bundle.revisionId === config.get( 'wgRevisionId' );
		const overlay = new Overlay( { container, canEdit,
			onEdit: () => { window.location.href = bundle.editUrl; },
			onView: opener => intent.activate( opener ) } );
		overlay.init();
		const occurrence = Intent.occurrence( overlay, container );
		const intent = Intent.create( opener => occurrence( opener ) &&
			container.classList.contains( 'layers-bound-controls' ) && !container.hasAttribute( 'data-layers-no-controls' ) &&
			container.getAttribute( 'data-layers-binding' ) === bindingMarker &&
			container.getAttribute( 'data-layers-revision' ) === revisionMarker &&
			( !history || config.get( 'wgLayersRevisionView' ) === bundle ), ( viewer, opener ) => {
			context = new Adapter( { api: api || new mw.Api(), bundle, binding, fields, requireExactImage, ...viewerOptions } );
			lightbox = viewer;
			lightbox.open( { filename: bundle.surface.label, pageOwned: context, opener } );
		} );
		return () => {
			intent.dispose();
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
		const Intent = window.Layers.Viewer.PageOwnedViewerIntent;
		const disposers = [];
		let exactMedia, exactModule;
		if ( !entries || typeof entries !== 'object' || typeof Overlay !== 'function' || !Intent ||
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
			const exact = container.getAttribute( 'data-layers-exact-creation' );
			const exactEntry = exact === '1' && entry.exactSource === true;
			const snapshot = exactEntry ? JSON.stringify( entry ) : null;
			const noEdit = container.getAttribute( 'data-layers-noedit' );
			const link = container.closest( 'a' ), href = link?.getAttribute( 'href' );
			const contextCurrent = () => config.get( 'wgLayersCreationOverlays' )?.[ identity ] === entry &&
				config.get( 'wgCurRevisionId' ) === revisionId && config.get( 'wgRevisionId' ) === revisionId &&
				config.get( 'wgArticleId' ) === parts[ 0 ] && config.get( 'wgAction' ) === 'view' &&
				!config.get( 'wgDiffOldId' ) && !config.get( 'wgDiffNewId' ) &&
				!new URL( window.location.href ).searchParams.has( 'oldid' ) &&
				!new URL( window.location.href ).searchParams.has( 'diff' ) &&
				( !exactEntry || JSON.stringify( entry ) === snapshot );
			const mountControl = node => {
				const host = isImage ? document.createElement( 'span' ) : node;
				if ( isImage ) {
					host.style.display = 'inline-block';
					host.style.maxWidth = '100%';
					node.before( host );
					host.appendChild( node );
				}
				host.classList.add( 'layers-bound-controls' );
				let session, context, lightbox;
				const preview = entry.preview;
				const sourceAttributes = isImage ? [ 'src', 'srcset', 'sizes' ] : [];
				const source = sourceAttributes.map( name => node.getAttribute( name ) );
				const overlay = new Overlay( { container: host,
					canEdit: typeof entry.editUrl === 'string' && entry.editUrl.length > 0 &&
						!node.hasAttribute( 'data-layers-noedit' ),
					onEdit: () => { if ( admitted() ) { window.location.href = entry.editUrl; } },
					onView: opener => intent.activate( opener ) } );
				try { overlay.init(); } catch ( error ) {
					try { overlay.destroy(); } finally {
						if ( isImage && host.contains( node ) ) { host.replaceWith( node ); }
					}
					throw error;
				}
				const occurrence = Intent.occurrence( overlay, host );
				const admitted = () => mounted.get( node ) === dispose && contextCurrent() &&
					host.contains( node ) && node.classList.contains( isImage ? 'layers-creation-image' : 'layers-creation-slide' ) &&
					node.getAttribute( 'data-layers-creation' ) === identity && entry.preview === preview &&
					( !exactEntry || node.getAttribute( 'data-layers-exact-creation' ) === exact &&
						node.getAttribute( 'data-layers-noedit' ) === noEdit && node.closest( 'a' ) === link &&
						link?.getAttribute( 'href' ) === href ) &&
					sourceAttributes.every( ( name, i ) => node.getAttribute( name ) === source[ i ] );
				const intent = Intent.create( opener => occurrence( opener ) && admitted(), ( viewer, opener ) => {
					lightbox = viewer;
					if ( isPdf ) {
						context = new window.Layers.Viewer.PageOwnedPdfCreationViewerAdapter( {
							api: api || new mw.Api(), viewer: preview.viewer, selection: preview.selection } );
						lightbox.open( { filename: entry.label, pageOwned: context, opener } );
					} else {
						lightbox.open( Object.assign( {}, preview, { filename: entry.label, explicitEmpty: true, opener } ) );
					}
					session = lightbox._sessionToken;
				} );
				const dispose = () => {
					if ( mounted.get( node ) !== dispose ) {
						return;
					}
					intent.dispose();
					if ( session !== undefined && lightbox._sessionToken === session &&
						( isPdf ? lightbox.pageOwned === context : lightbox.explicitEmpty ) ) {
						lightbox.close( true );
					}
					overlay.destroy();
					mounted.delete( node );
					host.classList.remove( 'layers-bound-controls' );
					if ( isImage && host.contains( node ) ) {
						host.replaceWith( node );
					}
				};
				mounted.set( node, dispose );
				return dispose;
			};
			if ( exact === null && entry.exactSource === undefined ) {
				disposers.push( mountControl( container ) );
				return;
			}
			if ( !exactEntry || !isImage ) {
				return;
			}
			const parent = container.parentNode;
			const original = [ 'src', 'srcset', 'sizes', 'resource', 'data-layers-creation',
				'data-layers-exact-creation', 'data-layers-noedit' ];
			const values = original.map( name => container.getAttribute( name ) );
			let replacement, releaseControls;
			let stop = () => {};
			const current = () => mounted.get( container ) === dispose && container.isConnected &&
				root.contains( container ) && container.parentNode === parent && container.closest( 'a' ) === link &&
				link?.getAttribute( 'href' ) === href && contextCurrent() &&
				original.every( ( name, index ) => container.getAttribute( name ) === values[ index ] );
			const dispose = () => {
				if ( mounted.get( container ) !== dispose ) { return; }
				mounted.delete( container );
				releaseControls?.();
				if ( replacement?.parentNode === parent ) { replacement.replaceWith( container ); }
				stop();
			};
			mounted.set( container, dispose );
			const start = () => {
				if ( !current() || !window.Layers.Viewer.ExactCreationMedia ) { dispose(); return; }
				exactMedia ||= window.Layers.Viewer.ExactCreationMedia.create();
				stop = exactMedia.schedule( container, entry, parts, current, node => {
					if ( current() ) {
						replacement = node;
						container.replaceWith( replacement );
						releaseControls = mountControl( replacement );
						return true;
					}
					return false;
				}, dispose );
			};
			if ( window.Layers.Viewer.ExactCreationMedia ) { start(); }
			else {
				try {
					exactModule ||= mw.loader.using( 'ext.layers.history.creation' );
					Promise.resolve( exactModule ).then( start, dispose );
				} catch ( error ) { dispose(); }
			}
			disposers.push( dispose );
		} );
		return () => disposers.forEach( ( dispose ) => dispose() );
	}
	// An old disposer must not remove a newer view on the same host.
	function trackView( host, viewDispose, controlsDispose, original = null ) {
		const dispose = () => {
			if ( mounted.get( host ) === dispose ) {
				controlsDispose();
				viewDispose();
				mounted.delete( host );
				if ( original ) { mounted.delete( original ); }
			}
		};
		mounted.set( host, dispose );
		if ( original ) { mounted.set( original, dispose ); }
		return dispose;
	}
	/** One visibility observer per batch of exact source occurrences. */
	function mountInline( root, bundles, fields, api, selected, preview = false, request = null ) {
		const disposers = [];
		const pending = new Map();
		let observer, renderer;
		const schedule = ( container, run ) => {
			const target = container.closest( 'a' ) || container;
			const stop = () => {
				observer?.unobserve( container );
				pending.delete( container );
				target.removeEventListener( 'focusin', start );
				window.removeEventListener( 'beforeprint', start );
			};
			const start = () => {
				stop();
				run();
			};
			try {
				observer ||= new IntersectionObserver( entries => {
					entries.forEach( entry => {
						if ( entry.isIntersecting ) { pending.get( entry.target )?.(); }
					} );
				} );
				pending.set( container, start );
				target.addEventListener( 'focusin', start );
				window.addEventListener( 'beforeprint', start );
				if ( target.contains( document.activeElement ) ) { start(); }
				else { observer.observe( container ); }
			} catch ( error ) { start(); }
			return stop;
		};
		root.querySelectorAll( HOSTS ).forEach( ( container ) => {
			if ( mounted.has( container ) ) {
				return;
			}
			const binding = container.getAttribute( 'data-layers-binding' );
			const archive = container.getAttribute( ARCHIVE_SOURCE );
			const exact = container.getAttribute( EXACT_SOURCE );
			if ( request && ( request.hosts.get( container ) !== binding ||
				container.getAttribute( 'data-layers-revision' ) !== String( request.revisionId ) ||
				request.archives.get( container ) !== archive || request.exact.get( container ) !== exact ) ) {
				return;
			}
			if ( selected && !selected.has( binding ) ) {
				return;
			}
			const unavailable = () => {
				if ( container.classList.contains( 'layers-bound-slide' ) &&
					container.hasAttribute( 'data-layers-unavailable' ) ) {
					container.textContent = request?.rateLimited ? mw.msg( 'layers-slide-read-limit' ) :
						container.getAttribute( 'data-layers-unavailable' );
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
			if ( archive !== null && ( archive !== '1' || container.tagName !== 'IMG' || bundle.source?.archived !== true ) ) {
				return;
			}
			const exactUrl = exact === '1' && window.Layers.Viewer.PageOwnedViewerAdapter?.exactAssetUrl( bundle.source );
			if ( exact !== null && ( !exactUrl || container.tagName !== 'IMG' || !Number.isInteger( bundle.pageId ) ||
				binding !== 'v1:' + bundle.pageId + ':' + bundle.surface.id ) ) {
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
			if ( archive === null && !exactUrl ) {
				if ( container !== host ) { container.replaceWith( host ); }
				const viewDispose = mount( host, bundle, { inline: true, label, links } );
				const controlsDispose = mountControls( host, admitted, binding, fields, api, preview );
				disposers.push( trackView( host, viewDispose, controlsDispose ) );
				return;
			}
			// Keep native media available until the verified replacement has painted.
			const parent = container.parentNode;
			const attributes = [ 'src', 'srcset', 'sizes', 'resource', 'data-layers-binding', 'data-layers-revision',
				ARCHIVE_SOURCE, EXACT_SOURCE ];
			const original = attributes.map( name => container.getAttribute( name ) );
			let controlsDispose, viewDispose, cancel, stopped = false;
			const active = () => !stopped && container.isConnected && container.parentNode === parent &&
				attributes.every( ( name, index ) => container.getAttribute( name ) === original[ index ] );
			const onPaint = () => {
				if ( active() ) {
					container.replaceWith( host );
					controlsDispose = mountControls( host, admitted, binding, fields, api, preview,
						!!exactUrl && admitted.surface.kind === 'image' );
				}
			};
			const open = ( source, rasterizedPdf = false ) => {
				if ( active() ) {
					viewDispose = mount( host, { ...bundle, source }, { inline: true, label, links, onPaint, rasterizedPdf } );
				}
			};
			if ( exactUrl ) {
				const controller = new AbortController();
				const stop = schedule( container, async () => {
					if ( !active() ) { return; }
					const source = bundle.source;
					if ( bundle.surface.kind === 'image' ) {
						open( { ...source, url: exactUrl } );
						return;
					}
					const page = bundle.surface.source?.page;
					if ( !Number.isInteger( page ) || page < 1 || !Number.isInteger( source.pageCount ) ||
						page > source.pageCount ) { return; }
					try {
						await mw.loader.using( 'ext.layers.viewer.pdf' );
						if ( !active() ) { return; }
						renderer ||= new window.Layers.Viewer.PdfRenderer();
						const width = parseFloat( host.style.width ) || source.width;
						const result = await renderer.renderPage( exactUrl, page, { exactVersion: true,
							expectedPageCount: source.pageCount, signal: controller.signal, isCurrent: active,
							targetWidth: Math.max( 1, Math.min( 4096, Math.ceil( width * ( window.devicePixelRatio || 1 ) ) ) ) } );
						if ( result?.pageCount === source.pageCount && result.dataUrl?.startsWith( 'data:image/png;base64,' ) ) {
							open( { url: result.dataUrl, width: result.width, height: result.height }, true );
						}
					} catch ( error ) { /* The native media stays available. */ }
				} );
				cancel = () => { stop(); controller.abort(); };
			} else {
				open( bundle.source );
			}
			disposers.push( trackView( host, () => viewDispose?.(), () => {
				stopped = true;
				cancel?.();
				controlsDispose?.();
				if ( host.parentNode === parent ) { host.replaceWith( container ); }
			}, container ) );
		} );
		return () => {
			disposers.forEach( dispose => dispose() );
			observer?.disconnect();
			renderer?.destroy();
		};
	}
	// The API limit applies to each request, not to the number of changed surfaces.
	function readBatches( api, owner, revid, bindings, controls, exactSource = false ) {
		const batches = [];
		for ( let i = 0; i < bindings.length; i += 50 ) {
			const selected = bindings.slice( i, i + 50 );
			const batch = { bindings: selected };
			batch.pending = Promise.resolve().then( () => api.get( { action: 'layersread', formatversion: 2,
				owner, revid, binding: selected, ...( controls ? { controls: 1 } : {} ),
				...( exactSource ? { exactsource: true } : {} ) } ) )
				.then( response => response?.layersread?.bindings || {} ).catch( code => {
					batch.rateLimited = code === 'ratelimited';
					return {};
				} );
			batches.push( batch );
		}
		return batches;
	}
	/** Load layer sets for the exact displayed revision. @return {Promise<Function>} Disposer */
	function loadInline( root, api, owner, revisionId, fields, preview = false ) {
		const creationDispose = preview ? () => {} : mountCreation( root, revisionId, api );
		const bindings = [], hosts = new Map(), archives = new Map(), exact = new Map();
		root.querySelectorAll( HOSTS ).forEach( ( host ) => {
			const binding = host.getAttribute( 'data-layers-binding' );
			if ( binding && host.getAttribute( 'data-layers-revision' ) === String( revisionId ) ) {
				hosts.set( host, binding );
				archives.set( host, host.getAttribute( ARCHIVE_SOURCE ) );
				exact.set( host, host.getAttribute( EXACT_SOURCE ) );
				if ( !bindings.includes( binding ) ) { bindings.push( binding ); }
			}
		} );
		if ( !bindings.length || typeof owner !== 'string' || !owner || !Number.isInteger( revisionId ) ) {
			mountInline( root, {}, fields, api );
			return Promise.resolve( creationDispose );
		}
		const reader = window.Layers && window.Layers.InlineRead;
		const exactSource = Array.from( exact.values() ).some( value => value === '1' );
		const early = !preview && reader?.take?.( root, owner, revisionId, bindings, hosts, exactSource );
		// A cached earlier read module returns a single promise for short articles.
		const batches = early ? early.batches || [ { bindings, pending: early } ] :
			readBatches( api, owner, revisionId, bindings, !preview, exactSource );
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
		// Each request owns its original hosts and its own failure state. A final
		// catch-all pass would overwrite a specific refusal or a newer revision.
		return Promise.all( batches.map( batch => batch.pending.then( bundles => {
			if ( !stopped && current() ) {
				const request = { hosts, archives, exact, revisionId, rateLimited: !preview && batch.rateLimited };
				disposers.push( mountInline( root, bundles, fields, api, new Set( batch.bindings ), preview, request ) );
			}
		} ) ) ).then( () => dispose );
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
							if ( mounted.has( host ) || !root.contains( host ) || !host.matches( COMPARISON_HOSTS ) ||
								host.dataset.layersBinding !== binding || Number( host.dataset.layersRevision ) !== revision ) { continue; }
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
	window.Layers.Viewer.history = { mount, mountControls, withFields, watchHistory, articleContext };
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
				const { root, owner, revisionId, fields, preview } = articleContext();
				if ( !root ) { return; }
				Promise.all( [ loadInline( root, api, owner, revisionId, fields, preview ),
					...( preview ? [] : [ loadComparison( root, api, owner ) ] ) ] ).then( ( disposers ) => {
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
