/** Local files only. Keep copied layer data inside this editor. */
( function () {
	'use strict';

	const errorOptions = { type: 'error', classes: 'layers-local-image-error' };

	class LocalImageInput {
		constructor( cm ) {
			this.cm = cm;
			this.drag = ( e ) => {
				const types = Array.from( e.dataTransfer?.types || [] );
				// Do not let a dropped web link navigate away from unsaved edits.
				if ( types.some( t => [ 'Files', 'text/uri-list', 'text/html' ].includes( t ) ) ) {
					e.preventDefault();
				}
			};
			this.drop = ( e ) => {
				this.drag( e );
				if ( e.dataTransfer?.files.length ) {
					e.preventDefault();
					this.insert( e.dataTransfer.files, cm.getMousePoint( e ) );
				}
			};
			this.clipboard = this.handleClipboard.bind( this );
			cm.canvas.addEventListener( 'dragover', this.drag );
			cm.canvas.addEventListener( 'drop', this.drop );
			for ( const type of [ 'copy', 'cut', 'paste' ] ) {
				document.addEventListener( type, this.clipboard );
			}
		}

		destroy() {
			this.cm.canvas.removeEventListener( 'dragover', this.drag );
			this.cm.canvas.removeEventListener( 'drop', this.drop );
			for ( const type of [ 'copy', 'cut', 'paste' ] ) {
				document.removeEventListener( type, this.clipboard );
			}
			this.marker = null;
			this.closed = true;
		}

		onCanvas( target ) {
			return target === this.cm.canvas || target === this.cm.container;
		}

		// Let the browser deliver the current clipboard synchronously with the gesture.
		nativeShortcut( e ) {
			const key = e.key.toLowerCase();
			if ( !window.ClipboardEvent ) {
				return false;
			}
			const copying = ( key === 'c' || key === 'x' ) && this.cm.getSelectedLayerIds().length;
			if ( key === 'v' || copying ) {
				this.shortcutTarget = e.target;
				setTimeout( () => { this.shortcutTarget = null; }, 0 );
				return true;
			}
			return false;
		}

		handleClipboard( e ) {
			const { cm } = this;
			const data = e.clipboardData;
			if ( e.defaultPrevented || !data || e.target.isContentEditable ||
				e.target.closest?.( 'input, textarea, select, [contenteditable], dialog, [role="dialog"], [role="alertdialog"], [role="menu"]' ) ) {
				return;
			}
			if ( e.type === 'paste' ) {
				const canvas = this.onCanvas( e.target );
				if ( !canvas && this.shortcutTarget !== e.target ) {
					return;
				}
				e.preventDefault();
				if ( !this.ready() ) { return; }
				if ( data.files.length ) {
					if ( canvas ) { this.insert( data.files ); }
				} else if ( this.marker && data.getData( 'text/html' ).includes( this.marker ) ) {
					// Compare a string only. Clipboard HTML is never parsed or rendered.
					cm.pasteFromClipboard();
				} else {
					mw.notify( mw.msg( 'layers-local-image-empty' ), errorOptions );
				}
			} else if ( ( this.onCanvas( e.target ) || this.shortcutTarget === e.target ) &&
				cm.getSelectedLayerIds().length && this.ready() ) {
				// Supersede an older screenshot without publishing layer contents.
				e.preventDefault();
				const id = Array.from( crypto.getRandomValues( new Uint8Array( 16 ) ),
					n => n.toString( 16 ).padStart( 2, '0' ) ).join( '' );
				const marker = 'data-layers-clipboard="' + id + '"';
				data.setData( 'text/plain', '' );
				data.setData( 'text/html', '<span ' + marker + '></span>' );
				this.marker = marker;
				if ( e.type === 'cut' ) {
					cm.cutSelected();
				} else {
					cm.copySelected();
				}
			}
		}

		ready() {
			const { editor, interactionController } = this.cm;
			if ( this.closed || !editor || editor.isDestroyed ) { return false; }
			const status = editor.apiManager?.pageOwnedBridge?.session.getStatus();
			return !editor.layerSetManager?._activeSwitch && !editor.config?.pageOwned?.readOnly &&
				!editor.pendingPdfPage && !editor._savePromise && !interactionController?.shouldBlockInteraction() &&
				( !status || ( status.phase === 'ready' && !status.readOnly ) );
		}

		insert( files, point ) {
			if ( !this.ready() ) {
				return;
			}
			if ( files.length !== 1 ) {
				mw.notify( mw.msg( 'layers-local-image-single' ), errorOptions );
				return;
			}
			const { editor, canvas, container } = this.cm;
			const { page, pageNavigationGeneration, stateManager } = editor;
			const switchId = editor.layerSetManager?._switchGeneration;
			const set = stateManager.get( 'currentSetName' );
			const bridge = editor.apiManager?.pageOwnedBridge;
			const box = canvas.getBoundingClientRect(), view = container.getBoundingClientRect();
			const start = this.cm.getMousePointFromClient( Math.max( box.left, view.left, 0 ), Math.max( box.top, view.top, 0 ) );
			const end = this.cm.getMousePointFromClient( Math.min( box.right, view.right, window.innerWidth ),
				Math.min( box.bottom, view.bottom, window.innerHeight ) );
			if ( end.x <= start.x || end.y <= start.y ) {
				return;
			}
			const current = () => {
				if ( this.closed || editor.isDestroyed ) {
					return false;
				}
				if ( !this.ready() || editor.canvasManager !== this.cm || editor.page !== page ||
					editor.pageNavigationGeneration !== pageNavigationGeneration ||
					editor.layerSetManager?._switchGeneration !== switchId ||
					editor.apiManager?.pageOwnedBridge !== bridge || editor.stateManager !== stateManager ||
					stateManager.get( 'currentSetName' ) !== set ) {
					mw.notify( mw.msg( 'layers-local-image-changed' ), errorOptions );
					return false;
				}
				return true;
			};
			editor.toolbar.handleImageImport( files[ 0 ], {
				current, errorOptions,
				place( layer ) {
					const { originalWidth, originalHeight } = layer;
					const w = end.x - start.x, h = end.y - start.y;
					const scale = Math.min( 1, w / originalWidth, h / originalHeight );
					layer.width = originalWidth * scale;
					layer.height = originalHeight * scale;
					const centre = point || { x: start.x + w / 2, y: start.y + h / 2 };
					layer.x = Math.max( start.x, Math.min( end.x - layer.width, centre.x - layer.width / 2 ) );
					layer.y = Math.max( start.y, Math.min( end.y - layer.height, centre.y - layer.height / 2 ) );
					if ( !layer.name.trim() || ( !point && layer.name.toLowerCase() === 'image' ) ) {
						layer.name = mw.msg( 'layers-local-image-name' );
					}
				}
			} );
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Canvas = window.Layers.Canvas || {};
	window.Layers.Canvas.LocalImageInput = LocalImageInput;
}() );
