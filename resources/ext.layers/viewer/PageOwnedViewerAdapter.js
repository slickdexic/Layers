( function () {
	'use strict';

	class PageOwnedViewerAdapter {
		constructor( options ) {
			this.api = options.api;
			this.bundle = options.bundle;
			this.binding = options.binding;
			if ( options.targetPage !== undefined && ( !Number.isInteger( options.targetPage ) || options.targetPage < 1 ) ) {
				throw new Error( 'layers-revision-unavailable' );
			}
			this.targetPage = options.targetPage;
			this.fields = JSON.parse( JSON.stringify( options.fields || {} ) );
			this.requireExactImage = options.requireExactImage === true;
			this.requireArchivedPdf = options.requireArchivedPdf === true;
			this.pdfRenderer = options.pdfRenderer || null;
			this.disposed = false;
		}

		static exactAssetUrl( source ) {
			if ( typeof source?.assetUrl !== 'string' || !source.assetUrl.trim() || source.exactVersion !== true ) {
				return null;
			}
			try {
				const url = new URL( source.assetUrl, window.location.href );
				return url.origin === window.location.origin && !url.username && !url.password &&
					[ 'http:', 'https:' ].includes( url.protocol ) ? url.href : null;
			} catch ( error ) {
				return null;
			}
		}

		static archivedPdfUrl( source ) {
			const url = source?.archived === true && this.exactAssetUrl( source );
			return url && new URL( url ).searchParams.getAll( 'archivepreview' ).join( ' ' ) === '1' ? url : null;
		}

		unavailable() {
			return new Error( 'layers-revision-unavailable' );
		}

		read() {
			const bundle = this.bundle;
			const parameters = {
				action: 'layersread', formatversion: 2, owner: bundle.owner,
				revid: bundle.revisionId, binding: this.binding, viewer: 1
			};
			if ( this.targetPage !== undefined ) {
				parameters.viewpage = this.targetPage;
			}
			if ( this.requireExactImage || this.requireArchivedPdf ) {
				parameters.exactsource = true;
			}
			if ( this.requireArchivedPdf ) {
				parameters.archivepreview = true;
			}
			return Promise.resolve().then( () => this.api.get( parameters ) ).then( ( response ) => {
				if ( this.disposed ) {
					throw this.unavailable();
				}
				return this.validate( response && response.layersread && response.layersread.viewer );
			} );
		}

		validate( viewer ) {
			const bundle = this.bundle;
			const anchor = bundle.surface;
			if ( !viewer || viewer.owner !== bundle.owner || viewer.pageId !== bundle.pageId ||
				viewer.revisionId !== bundle.revisionId || viewer.binding !== this.binding ||
				viewer.kind !== anchor.kind || viewer.label !== anchor.label ||
				!Number.isInteger( viewer.pageCount ) || viewer.pageCount < 1 ||
				viewer.initialPage !== ( anchor.kind === 'pdf' ? anchor.source.page : 1 ) ||
				viewer.initialPage > viewer.pageCount || !Array.isArray( viewer.pages ) || !viewer.pages.length ) {
				throw this.unavailable();
			}
			if ( this.requireArchivedPdf && ( anchor.kind !== 'pdf' ||
				!PageOwnedViewerAdapter.archivedPdfUrl( viewer.source ) || viewer.source.url !== viewer.source.assetUrl ) ) {
				throw this.unavailable();
			}
			if ( anchor.kind === 'pdf' ) {
				if ( !viewer.source || viewer.source.exactVersion !== true ||
					typeof viewer.source.url !== 'string' || !/^\/(?!\/)/.test( viewer.source.url ) ||
					new URL( viewer.source.url, window.location.href ).origin !== window.location.origin ) {
					throw this.unavailable();
				}
			} else if ( viewer.pageCount !== 1 || viewer.pages.length !== 1 ||
				( anchor.kind === 'slide' ? viewer.source !== null :
					!viewer.source || typeof viewer.source.url !== 'string' ||
					!( viewer.source.width > 0 && viewer.source.height > 0 ) ||
					( bundle.source?.archived === true && viewer.source.archived !== true ) ||
					( this.requireExactImage && !PageOwnedViewerAdapter.exactAssetUrl( viewer.source ) ) ) ) {
				throw this.unavailable();
			}
			let previous = 0;
			const nameKey = ( name ) => name.replace( /[\s_]+/gu, ' ' ).trim().toLowerCase();
			const ids = new Set();
			let selected = false;
			for ( const entry of viewer.pages ) {
				const surface = entry && entry.surface;
				if ( !entry || !Number.isInteger( entry.page ) || entry.page <= previous ||
					entry.page > viewer.pageCount || !surface || surface.kind !== anchor.kind ||
					!surface.canvas || !Number.isFinite( surface.canvas.width ) || !Number.isFinite( surface.canvas.height ) ||
					!( surface.canvas.width > 0 && surface.canvas.height > 0 ) || typeof surface.label !== 'string' ||
					!Array.isArray( surface.layers ) || typeof surface.id !== 'string' || ids.has( surface.id ) ) {
					throw this.unavailable();
				}
				if ( anchor.kind === 'pdf' && ( !surface.source || surface.source.page !== entry.page ||
					[ 'fileTitle', 'repository', 'timestamp', 'sha1' ].some( ( key ) =>
						surface.source[ key ] !== anchor.source[ key ] ) ||
					nameKey( surface.label ) !== nameKey( anchor.label ) ) ) {
					throw this.unavailable();
				}
				if ( surface.id === anchor.id ) {
					if ( entry.page !== viewer.initialPage || JSON.stringify( surface ) !== JSON.stringify( anchor ) ) {
						throw this.unavailable();
					}
					selected = true;
				}
				previous = entry.page;
				ids.add( surface.id );
			}
			if ( !selected ) {
				throw this.unavailable();
			}
			if ( this.targetPage === undefined ) {
				return viewer;
			}
			const targetPage = this.targetPage;
			if ( anchor.kind !== 'pdf' || viewer.targetPage !== targetPage || targetPage > viewer.pageCount ) {
				throw this.unavailable();
			}
			const targetEntry = viewer.pages.find( ( entry ) => entry.page === targetPage );
			let display;
			if ( targetEntry ) {
				if ( viewer.display !== undefined ) {
					throw this.unavailable();
				}
			} else {
				display = viewer.display;
				const pin = anchor.source;
				if ( !display || display.page !== targetPage ||
					!display.canvas || !Number.isFinite( display.canvas.width ) ||
					!Number.isFinite( display.canvas.height ) || !( display.canvas.width > 0 && display.canvas.height > 0 ) ||
					!display.source || display.source.page !== targetPage ||
					[ 'repository', 'fileTitle', 'timestamp', 'sha1' ].some( ( key ) => display.source[ key ] !== pin[ key ] ) ) {
					throw this.unavailable();
				}
				if ( this.requireArchivedPdf ) {
					return Object.assign( {}, viewer, { initialPage: targetPage } );
				}
				if ( !display.rendition || typeof display.rendition.url !== 'string' ||
					( !/^https?:\/\//i.test( display.rendition.url ) && !/^\/(?!\/)/.test( display.rendition.url ) ) ||
					!Number.isFinite( display.rendition.width ) || !Number.isFinite( display.rendition.height ) ||
					!( display.rendition.width > 0 && display.rendition.height > 0 ) ) {
					throw this.unavailable();
				}
				try {
					const url = new URL( display.rendition.url, window.location.href );
					if ( ![ 'http:', 'https:' ].includes( url.protocol ) || url.username || url.password ) {
						throw this.unavailable();
					}
				} catch ( error ) {
					throw this.unavailable();
				}
			}
			return Object.assign( {}, viewer, { initialPage: targetPage } );
		}

		async loadPage( viewer, page, targetWidth = 1600, signal ) {
			const current = () => !this.disposed && !signal?.aborted;
			if ( !current() || !Number.isInteger( page ) || page < 1 || page > viewer.pageCount ) {
				throw this.unavailable();
			}
			const entry = viewer.pages.find( ( member ) => member.page === page );
			const surface = entry && entry.surface;
			let imageUrl;
			let dimensions;
			if ( viewer.kind === 'pdf' ) {
				if ( !this.pdfRenderer ) {
					const Renderer = window.Layers.Viewer.PdfRenderer;
					if ( typeof Renderer !== 'function' ) {
						throw this.unavailable();
					}
					this.pdfRenderer = new Renderer();
				}
				const result = await this.pdfRenderer.renderPage( viewer.source.url, page,
					{ exactVersion: true, targetWidth, expectedPageCount: viewer.pageCount,
						isCurrent: current, ...( signal ? { signal } : {} ) } );
				if ( !result || result.pageCount !== viewer.pageCount ||
					!( result.width > 0 && result.height > 0 ) ||
					typeof result.dataUrl !== 'string' || !result.dataUrl.startsWith( 'data:image/png;base64,' ) ) {
					throw this.unavailable();
				}
				imageUrl = result.dataUrl;
				dimensions = { width: result.width, height: result.height };
			} else if ( viewer.kind === 'image' ) {
				imageUrl = this.requireExactImage ? PageOwnedViewerAdapter.exactAssetUrl( viewer.source ) : viewer.source.url;
				if ( !imageUrl ) { throw this.unavailable(); }
				dimensions = viewer.source;
			} else {
				const canvas = document.createElement( 'canvas' );
				canvas.width = surface.canvas.width;
				canvas.height = surface.canvas.height;
				try {
					const context = canvas.getContext( '2d' );
					context.fillStyle = surface.canvas.backgroundColor || '#ffffff';
					context.fillRect( 0, 0, canvas.width, canvas.height );
					imageUrl = canvas.toDataURL( 'image/png' );
				} finally {
					canvas.width = 0;
					canvas.height = 0;
				}
				dimensions = surface.canvas;
			}
			if ( !current() ) {
				throw this.unavailable();
			}
			const canvas = surface ? surface.canvas : dimensions;
			const layers = surface ? window.Layers.DrawingFields.fillLayers(
				JSON.parse( JSON.stringify( surface.layers ) ), this.fields[ surface.id ] ) : [];
			const images = window.Layers.WikiImages, failures = {};
			const incomplete = images?.has( layers ) &&
				!await images.prepare( viewer, { id: surface.id, layers }, undefined, false, failures );
			if ( !current() ) { throw this.unavailable(); }
			return { imageUrl, ...( incomplete ? { incomplete: true, failures } : {} ), layerData: Object.assign( {}, canvas, {
				baseWidth: canvas.width, baseHeight: canvas.height, layers,
				...( surface?.readingOrder ? { readingOrder: surface.readingOrder.slice() } : {} )
			} ) };
		}

		dispose() {
			this.disposed = true;
			if ( this.pdfRenderer ) {
				this.pdfRenderer.destroy();
				this.pdfRenderer = null;
			}
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.PageOwnedViewerAdapter = PageOwnedViewerAdapter;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedViewerAdapter;
	}
}() );
