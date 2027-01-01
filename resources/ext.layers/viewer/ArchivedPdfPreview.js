/** Restore an authorized PDF page inside a native Parsoid preview error. */
( function () {
	'use strict';
	const MARKER = 'span.mw-broken-media[data-layers-pdf-preview="1"], img[data-layers-pdf-preview="1"]';
	const BINDING = /^v1:([1-9][0-9]*):([a-zA-Z0-9_-]{1,64})$/;
	const mounted = new WeakSet();
	const unavailable = () => new Error( 'layers-revision-unavailable' );
	const positive = value => Number.isSafeInteger( value ) && value > 0 && value <= 2147483647;
	const fromAttribute = ( node, name ) => {
		const value = node.getAttribute( name );
		return /^[1-9][0-9]*$/.test( value || '' ) ? Number( value ) : 0;
	};
	const normalizedTitle = value => typeof value === 'string' ? value.replace( /_/g, ' ' ) : '';

	function selection( node, revision ) {
		const binding = node.getAttribute( 'data-layers-binding' );
		const anchor = node.getAttribute( 'data-layers-pdf-anchor' );
		const id = fromAttribute( node, 'data-layer-setid' );
		if ( binding || anchor ) {
			if ( ( binding && anchor ) || id || node.getAttribute( 'data-layers-archive-source' ) !== '1' ||
				node.getAttribute( binding ? 'data-layers-revision' : 'data-layers-pdf-revision' ) !== String( revision ) ) {
				return null;
			}
			const match = BINDING.exec( binding || anchor );
			const targetPage = anchor ? fromAttribute( node, 'data-layers-pdf-page' ) : undefined;
			return match && positive( Number( match[ 1 ] ) ) && ( !anchor || positive( targetPage ) ) ?
				{ binding: binding || anchor, pageId: Number( match[ 1 ] ), surfaceId: match[ 2 ], targetPage } : null;
		}
		const filename = node.getAttribute( 'data-file-name' );
		return positive( id ) && /\.pdf$/i.test( filename || '' ) &&
			node.getAttribute( 'data-layers-private-source' ) === '1' ?
			{ filename, id, page: fromAttribute( node, 'data-page' ) || 1 } : null;
	}

	// Capture every reader marker and the native media semantics before the first private request.
	function fingerprint( node ) {
		return JSON.stringify( [ node.textContent, Array.from( node.attributes )
			.filter( attribute => attribute.name.startsWith( 'data-layer' ) ||
				[ 'class', 'resource', 'alt', 'src', 'srcset', 'sizes', 'width', 'height', 'data-width' ].includes( attribute.name ) )
			.map( attribute => [ attribute.name, attribute.value ] ) ] );
	}

	async function ownerPage( api, owner, revision, entry, fields, options ) {
		const viewer = window.Layers.Viewer;
		const response = await api.get( { action: 'layersread', formatversion: 2, owner,
			revid: revision, binding: entry.binding, exactsource: true, ...( options.preview ? {} : { controls: 1 } ) } );
		const bundles = response?.layersread?.bindings;
		const bundle = bundles && Object.hasOwn( bundles, entry.binding ) ? bundles[ entry.binding ] : null;
		const surface = bundle?.surface;
		const source = bundle?.source;
		const url = viewer.PageOwnedViewerAdapter.archivedPdfUrl( source );
		if ( !options.current() || !url || bundle.pageId !== entry.pageId ||
			bundle.revisionId !== revision || normalizedTitle( bundle.owner ) !== normalizedTitle( owner ) ||
			surface?.id !== entry.surfaceId || surface.kind !== 'pdf' || !positive( surface.source?.page ) ||
			!positive( source.pageCount ) || surface.source.page > source.pageCount ) {
			throw unavailable();
		}
		const viewerOptions = { requireArchivedPdf: true, targetPage: entry.targetPage };
		let displaySurface = viewer.history.withFields( bundle, fields[ surface.id ] ).surface;
		let page = surface.source.page;
		let editUrl = bundle.editUrl;
		if ( entry.targetPage !== undefined ) {
			const adapter = new viewer.PageOwnedViewerAdapter( { api, bundle, binding: entry.binding, ...viewerOptions } );
			try {
				const view = await adapter.read();
				if ( !options.current() || view.pageCount !== source.pageCount || view.initialPage !== entry.targetPage ||
					!view.display || view.pages.some( item => item.page === entry.targetPage ) ||
					viewer.PageOwnedViewerAdapter.archivedPdfUrl( view.source ) !== url ) {
					throw unavailable();
				}
				page = entry.targetPage;
				displaySurface = { ...surface, canvas: view.display.canvas, source: view.display.source,
					layers: [], readingOrder: [] };
				editUrl = viewer.pdfPageEditUrl( editUrl, page );
			} finally {
				adapter.dispose();
			}
		}
		return { bundle: { ...bundle, surface: displaySurface }, original: { ...bundle, editUrl },
			url, page, pageCount: source.pageCount, viewerOptions };
	}

	async function legacyPage( owner, revision, entry, options ) {
		await mw.loader.using( 'ext.layers' );
		if ( !options.current() ) { throw unavailable(); }
		const config = { filename: entry.filename, layerSetId: entry.id, page: entry.page, archivePreview: true };
		const adapter = new window.Layers.Viewer.LegacyRowViewerAdapter( config );
		try {
			const source = await adapter.read();
			const page = source.initialPage;
			if ( !options.current() || source.kind !== 'pdf' ) { throw unavailable(); }
			const result = await adapter.loadPage( source, page, options.targetWidth, options.signal );
			const { layers, baseWidth, baseHeight, backgroundVisible, backgroundOpacity } = result.layerData;
			const drawingFields = window.Layers.DrawingFields;
			const normalized = window.Layers.LayerDataNormalizer.normalizeLayerData( { layers } ).layers;
			const surface = { id: String( entry.id ), kind: 'pdf', label: entry.filename,
				canvas: { width: baseWidth, height: baseHeight, backgroundVisible, backgroundOpacity },
				layers: drawingFields.fillLayers( normalized, drawingFields.forDrawing( drawingFields.fileKey( entry.filename ) ) ) };
			return { bundle: { owner, revisionId: revision, surface }, config: { ...config, page },
				result: { dataUrl: result.imageUrl, width: baseWidth, height: baseHeight, pageCount: source.pageCount },
				pageCount: source.pageCount };
		} finally {
			adapter.dispose();
		}
	}

	function legacyControls( host, config ) {
		const { Overlay, PageOwnedViewerIntent: Intent } = window.Layers.Viewer;
		let lightbox, session;
		const overlay = new Overlay( { container: host, canEdit: false, onView: opener => intent.activate( opener ) } );
		const valid = Intent.occurrence( overlay, host );
		const intent = Intent.create( valid, ( viewer, opener ) => {
			viewer.open( { ...config, requirePrivateSource: true, opener } );
			lightbox = viewer;
			session = viewer._sessionToken;
		} );
		return () => {
			intent.dispose();
			overlay.destroy();
			if ( lightbox && lightbox._sessionToken === session ) { lightbox.close( true ); }
		};
	}

	/** Keep native content in place during exact-source admission and the detached paint. */
	function load( root, api, owner, revision, fields, preview = false ) {
		const viewer = window.Layers.Viewer;
		const records = new Map(), queued = [];
		let observer, renderer, active = 0, stopped = false;
		const present = record => !stopped && records.get( record.node ) === record && record.node.isConnected &&
			record.node.parentNode === record.parent && fingerprint( record.node ) === record.signature &&
			record.node.closest( 'a' ) === record.link &&
			( !record.link || record.link.parentNode === record.linkParent &&
				record.link.getAttribute( 'href' ) === record.href ) &&
			root.contains( record.node ) && ( root !== document || mw.config.get( 'wgPageName' ) === owner && mw.config.get( 'wgRevisionId' ) === revision );

		function unwatch( record ) {
			observer?.unobserve( record.node );
			record.focusTarget.removeEventListener( 'focusin', record.start );
		}
		function finish( record ) {
			clearTimeout( record.timeout );
			if ( record.running ) {
				record.running = false;
				active--;
				drain();
			}
		}
		function remove( record ) {
			if ( !records.delete( record.node ) ) { return; }
			mounted.delete( record.node );
			unwatch( record );
			record.controller.abort();
			record.controls?.();
			record.view?.();
			if ( record.host?.parentNode === record.parent ) { record.host.replaceWith( record.node ); }
			finish( record );
		}
		async function prepare( record ) {
			const { node, entry, controller } = record;
			const width = fromAttribute( node, 'width' ) || fromAttribute( node, 'data-width' );
			const options = { preview, signal: controller.signal, current: () => present( record ),
				targetWidth: Math.min( 4096, Math.ceil( ( width || 220 ) * ( window.devicePixelRatio || 1 ) ) ) };
			try {
				const admitted = entry.id ?
					await legacyPage( owner, revision, entry, options ) : await ownerPage( api, owner, revision, entry, fields, options );
				if ( !options.current() ) { remove( record ); return; }
				let result = admitted.result;
				if ( !result ) {
					renderer ||= new viewer.PdfRenderer();
					result = await renderer.renderPage( admitted.url, admitted.page, {
						signal: options.signal, targetWidth: options.targetWidth, exactVersion: true,
						expectedPageCount: admitted.pageCount, isCurrent: options.current
					} );
				}
				if ( !options.current() || result?.pageCount !== admitted.pageCount ||
					!positive( result.width ) || !positive( result.height ) || !result.dataUrl?.startsWith( 'data:image/png;base64,' ) ) {
					remove( record );
					return;
				}
				const host = record.host = document.createElement( 'span' );
				host.className = 'layers-bound-file-view';
				host.style.cssText = 'display:inline-block;max-width:100%';
				host.style.width = ( width || result.width ) + 'px';
				const label = node.getAttribute( 'alt' ) || node.textContent.trim() || admitted.bundle.surface.label;
				const bundle = { ...admitted.bundle, source: { url: result.dataUrl, width: result.width, height: result.height } };
				if ( node.hasAttribute( 'data-layers-noedit' ) ) { host.setAttribute( 'data-layers-noedit', '1' ); }
				if ( entry.binding ) {
					host.setAttribute( 'data-layers-binding', entry.binding );
					host.setAttribute( 'data-layers-revision', String( revision ) );
				}
				const links = entry.binding && entry.targetPage === undefined ?
					viewer.PageOwnedInlineLinks?.forEmbed( bundle, entry.binding, preview ) : null;
				const release = viewer.history.mount( host, bundle, { inline: true, label, links,
					rasterizedPdf: true, waitForArt: true, onFailure: () => remove( record ), onPaint: () => {
						if ( host.isConnected ) { return; }
						if ( !options.current() ) { remove( record ); return; }
						node.replaceWith( host );
						record.controls = entry.id ? legacyControls( host, admitted.config ) :
							viewer.history.mountControls( host, admitted.original, entry.binding, fields, api,
								preview, false, admitted.viewerOptions );
						finish( record );
					} } );
				if ( records.has( node ) ) { record.view = release; } else { release(); }
			} catch ( error ) { remove( record ); }
		}
		function drain() {
			while ( !stopped && active < 3 && queued.length ) {
				const record = queued.shift();
				if ( !present( record ) ) { remove( record ); continue; }
				record.running = true;
				active++;
				record.timeout = setTimeout( () => remove( record ), 45000 );
				prepare( record );
			}
		}
		function beforePrint() { records.forEach( record => record.start() ); }
		try {
			observer = new IntersectionObserver( entries => {
				entries.forEach( entry => { if ( entry.isIntersecting ) { records.get( entry.target )?.start(); } } );
			} );
		} catch ( error ) { /* Older browsers admit the marked media immediately. */ }
		root.querySelectorAll( MARKER ).forEach( node => {
			const entry = selection( node, revision );
			if ( !entry || ( preview && entry.id ) || mounted.has( node ) ) { return; }
			const link = node.closest( 'a' ), focusTarget = link || node;
			const record = { node, parent: node.parentNode, entry, focusTarget, link, linkParent: link?.parentNode,
				href: link?.getAttribute( 'href' ), signature: fingerprint( node ), controller: new AbortController() };
			record.start = () => {
				if ( stopped || record.started ) { return; }
				record.started = true;
				unwatch( record );
				queued.push( record );
				drain();
			};
			records.set( node, record );
			mounted.add( node );
			focusTarget.addEventListener( 'focusin', record.start );
			if ( !observer || focusTarget.contains( document.activeElement ) ) { record.start(); }
			else { observer.observe( node ); }
		} );
		window.addEventListener( 'beforeprint', beforePrint );
		return () => {
			stopped = true;
			window.removeEventListener( 'beforeprint', beforePrint );
			records.forEach( remove );
			observer?.disconnect();
			renderer?.destroy();
		};
	}

	if ( typeof module !== 'undefined' && module.exports ) { module.exports = { load, selection }; }
	if ( typeof $ === 'function' && typeof mw !== 'undefined' ) {
		$( () => {
			if ( !document.querySelector( MARKER ) ) { return; }
			const history = window.Layers.Viewer.history;
			const { root, owner, revisionId, fields, preview } = history.articleContext();
			if ( root && owner && positive( revisionId ) ) {
				history.watchHistory( load( root, new mw.Api(), owner, revisionId, fields, preview ) );
			}
		} );
	}
}() );
