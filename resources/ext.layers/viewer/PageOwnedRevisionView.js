// Host an authorized exact snapshot. Never fetch, select a revision or edit content.
'use strict';

( function () {
	const ERROR_CODE = 'layers-invalid-revision-view';
	const ERROR_MESSAGE = 'Invalid revision view';
	const MAX_DIMENSION = 16384;
	const MAX_AREA = 16777216;

	// Keep internal and adapter diagnostics private.
	function createInvalidRevisionViewError() {
		const err = new Error( ERROR_MESSAGE );
		err.code = ERROR_CODE;
		return err;
	}

	// Require the server rendition for this exact source version.
	function isValidSource( source, rasterizedPdf ) {
		return typeof source === 'object' && source !== null && !Array.isArray( source ) &&
			typeof source.url === 'string' && ( /^https?:\/\//i.test( source.url ) ||
				( rasterizedPdf && source.url.startsWith( 'data:image/png;base64,' ) ) ) &&
			Number.isInteger( source.width ) && source.width > 0 && source.width <= MAX_DIMENSION &&
			Number.isInteger( source.height ) && source.height > 0 && source.height <= MAX_DIMENSION;
	}

	class PageOwnedRevisionView {
		// Accept an authorized prepareViewer bundle, adapter, synchronous renderer and localizer.
		// Inline canvases fill the host and use its label. Slides can suppress the revision caption.
		constructor( options ) {
			if ( typeof options !== 'object' || options === null || Array.isArray( options ) ) {
				throw createInvalidRevisionViewError();
			}

			const bundle = options.bundle;
			if ( typeof bundle !== 'object' || bundle === null || Array.isArray( bundle ) ) {
				throw createInvalidRevisionViewError();
			}

			const owner = bundle.owner;
			if ( typeof owner !== 'string' || owner.length === 0 ) {
				throw createInvalidRevisionViewError();
			}

			const revisionId = bundle.revisionId;
			if ( !Number.isInteger( revisionId ) || revisionId < 1 || revisionId > 2147483647 ) {
				throw createInvalidRevisionViewError();
			}

			const surface = bundle.surface;
			if ( typeof surface !== 'object' || surface === null || Array.isArray( surface ) ) {
				throw createInvalidRevisionViewError();
			}

			if ( ![ 'slide', 'image', 'pdf' ].includes( surface.kind ) ) {
				throw createInvalidRevisionViewError();
			}

			const source = surface.kind === 'slide' ? null : bundle.source;
			const rasterizedPdf = surface.kind === 'pdf' && options.rasterizedPdf === true;
			if ( surface.kind !== 'slide' && !isValidSource( source, rasterizedPdf ) ) {
				throw createInvalidRevisionViewError();
			}

			if ( typeof surface.id !== 'string' || surface.id.length === 0 ) {
				throw createInvalidRevisionViewError();
			}

			const adapter = options.adapter;
			if (
				typeof adapter !== 'object' ||
				adapter === null ||
				typeof adapter.toEditorState !== 'function' ||
				typeof adapter.withEditorState !== 'function'
			) {
				throw createInvalidRevisionViewError();
			}

			const render = options.render;
			if ( typeof render !== 'function' ) {
				throw createInvalidRevisionViewError();
			}

			const message = options.message;
			if ( typeof message !== 'function' ) {
				throw createInvalidRevisionViewError();
			}

			// Validate and deep-copy the surface using the adapter
			const wrapper = {
				schemaVersion: 1,
				surfaces: [ surface ]
			};

			let clonedDoc;
			try {
				const editorState = adapter.toEditorState( wrapper, surface.id );
				clonedDoc = adapter.withEditorState( wrapper, surface.id, editorState );
			} catch ( e ) {
				throw createInvalidRevisionViewError();
			}

			if ( !clonedDoc || !Array.isArray( clonedDoc.surfaces ) || clonedDoc.surfaces.length !== 1 ) {
				throw createInvalidRevisionViewError();
			}

			// Capture immutable owner and revision values and validated surface deep copy
			this._owner = owner;
			this._revisionId = revisionId;
			this._surface = clonedDoc.surfaces[ 0 ];
			this._direction = bundle.contentDirection;
			this._source = source ? { url: source.url, width: source.width, height: source.height,
				...( rasterizedPdf ? { rasterizedPdf } : {} ) } : null;
			this._render = render;
			this._message = message;
			this._inline = options.inline === true;
			this._caption = options.caption !== false;
			this._label = typeof options.label === 'string' ? options.label : '';

			this._mounted = false;
			this._disposed = false;
			this._figure = null;
			this._cleanupFn = null;
			this._cleanupRun = false;
			this._doCleanup = null;
		}

		// Attach the view to its parent.
		mount( parent ) {
			if ( this._mounted || this._disposed ) {
				throw createInvalidRevisionViewError();
			}

			if ( !parent || typeof parent.appendChild !== 'function' || parent.nodeType !== 1 ) {
				throw createInvalidRevisionViewError();
			}

			const canvasConfig = this._surface.canvas;
			if ( typeof canvasConfig !== 'object' || canvasConfig === null ) {
				throw createInvalidRevisionViewError();
			}

			const width = canvasConfig.width;
			const height = canvasConfig.height;

			if (
				!Number.isInteger( width ) || width <= 0 ||
				!Number.isInteger( height ) || height <= 0 ||
				width > MAX_DIMENSION || height > MAX_DIMENSION ||
				( width * height ) > MAX_AREA
			) {
				throw createInvalidRevisionViewError();
			}

			this._mounted = true;
			const inline = this._inline;

			const figure = document.createElement( inline ? 'span' : 'figure' );
			figure.className = inline ? 'ext-layers-historical-view ext-layers-historical-view--inline' :
				'ext-layers-historical-view';

			const caption = document.createElement( 'figcaption' );
			caption.className = 'ext-layers-historical-caption';

			const label = typeof this._surface.label === 'string' ?
				this._surface.label :
				this._surface.id;

			const captionText = String( this._message(
				'layers-page-history-caption',
				this._owner,
				this._revisionId,
				label
			) );
			caption.textContent = captionText;

			const canvas = document.createElement( 'canvas' );
			canvas.className = 'ext-layers-historical-canvas';
			if ( this._direction === 'rtl' || this._direction === 'ltr' ) { canvas.dir = this._direction; }
			canvas.width = width;
			canvas.height = height;
			canvas.setAttribute( 'aria-label', inline && this._label ? this._label : captionText );
			if ( inline ) {
				canvas.setAttribute( 'role', 'img' );
				canvas.style.width = '100%';
			}
			canvas.style.maxWidth = '100%';
			canvas.style.height = 'auto';

			const status = document.createElement( inline ? 'span' : 'div' );
			status.className = 'ext-layers-historical-status';
			status.setAttribute( 'role', 'status' );
			status.setAttribute( 'aria-live', 'polite' );

			if ( !inline && this._caption ) {
				figure.appendChild( caption );
			}
			figure.appendChild( canvas );
			figure.appendChild( status );
			parent.appendChild( figure );

			this._figure = figure;

			let renderFailed = false;

			const doCleanup = () => {
				if ( this._cleanupRun ) {
					return;
				}
				if ( typeof this._cleanupFn === 'function' ) {
					this._cleanupRun = true;
					try {
						this._cleanupFn();
					} catch ( e ) {
						// Cleanup exceptions must not prevent owned DOM removal or cause diagnostic leakage
					}
				}
			};
			this._doCleanup = doCleanup;

			const handleFailure = () => {
				if ( this._disposed || renderFailed ) {
					return;
				}
				renderFailed = true;
				if ( canvas.parentNode ) {
					canvas.parentNode.removeChild( canvas );
				}
				status.textContent = String( this._message( 'layers-page-history-render-failed' ) );
				doCleanup();
			};

			// Pass a separate deep copy of the surface to the renderer
			const surfaceCopy = JSON.parse( JSON.stringify( this._surface ) );

			let returnedCleanup;
			try {
				returnedCleanup = this._render( canvas, surfaceCopy, handleFailure,
					this._source ? Object.assign( {}, this._source ) : null );
			} catch ( err ) {
				handleFailure();
				return;
			}

			if ( typeof returnedCleanup !== 'function' ) {
				handleFailure();
				return;
			}

			this._cleanupFn = returnedCleanup;
			if ( renderFailed || this._disposed ) {
				doCleanup();
			}
		}

		// Safe to call more than once.
		dispose() {
			if ( this._disposed ) {
				return;
			}
			this._disposed = true;

			if ( this._figure && this._figure.parentNode ) {
				this._figure.parentNode.removeChild( this._figure );
			}

			if ( typeof this._doCleanup === 'function' ) {
				this._doCleanup();
			}
		}
	}

	// Export for ResourceLoader
	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.PageOwnedRevisionView = PageOwnedRevisionView;

	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedRevisionView;
	}
}() );
