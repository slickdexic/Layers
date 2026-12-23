/** Local files and plain text. Share copied layers only through live editors. */
( function () {
	'use strict';

	const report = key => window.Layers.SelectionTransfer.refuse( key );

	// Mirror the literal-text checks on Save without modifying the pasted string.
	function safeLiteral( text ) {
		if ( /^@|[\u200B\u200E\u200F\u202A-\u202E\uFEFF\uFFFC]/.test( text ) ) { return false; }
		const tags = /<\s*\/?\s*(?:script|style|iframe|object|embed|form|input|textarea|select|link|meta|base|img|svg|math)\b/i;
		const protocols = /(?:javascript|vbscript|data|about|chrome(?:-extension)?|ms-its|mhtml|file)\s*:/i;
		for ( let i = 0; i < 8; i++ ) {
			if ( tags.test( text ) || protocols.test( text ) || /\bon\w+\s*=/i.test( text ) ) { return false; }
			// Decode only an individual entity, never markup or the HTML clipboard format.
			const decoded = text.replace( /&(?:#(?:x[\da-f]+|\d+)|[a-z]\w*);/gi, entity => {
				const field = document.createElement( 'textarea' );
				field.innerHTML = entity;
				return field.value;
			} );
			if ( decoded === text ) { return true; }
			text = decoded;
		}
		return false;
	}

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
			window.Layers.EditorClipboard?.stop( this );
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
				this.imagePaste = key === 'v' && ( e.ctrlKey || e.metaKey ) && e.isTrusted && this.onCanvas( e.target ) &&
					this.focusedCanvas() && this.ready() && this.destinationGuard( 'layers-local-image-changed' );
				setTimeout( () => {
					this.shortcutTarget = null;
					this.imagePaste = null;
				}, 0 );
				return true;
			}
			return false;
		}

		focusedCanvas() {
			return this.onCanvas( document.activeElement ) && window.getSelection()?.isCollapsed !== false;
		}

		handleClipboard( e ) {
			const { cm } = this;
			const data = e.clipboardData;
			const guard = this.imagePaste;
			this.imagePaste = null;
			if ( e.defaultPrevented || !data || e.target.isContentEditable ||
				e.target.closest?.( 'input, textarea, select, [contenteditable], dialog, [role="dialog"], [role="alertdialog"], [role="menu"]' ) ) {
				return;
			}
			if ( e.type === 'paste' ) {
				// Firefox can direct Paste to a stale caret even after the canvas took focus.
				const canvas = this.onCanvas( e.target ) || ( guard && e.isTrusted &&
					data.files?.[ 0 ]?.type?.startsWith( 'image/' ) && this.focusedCanvas() &&
					( e.target === document.body || cm.editor?.toolbar?.container?.contains( e.target ) ) && guard() );
				if ( !canvas && this.shortcutTarget !== e.target ) {
					return;
				}
				e.preventDefault();
				this.cancelPaste?.();
				if ( !this.ready() ) { return; }
				const html = data.getData( 'text/html' ) || '';
				const marker = html.match( /data-layers-clipboard="[a-f0-9]{32}"/g );
				if ( data.files.length ) {
					if ( canvas ) { this.insert( data.files ); }
				} else if ( this.marker && html.includes( this.marker ) ) {
					// Compare a string only. Clipboard HTML is never parsed or rendered.
					cm.pasteFromClipboard();
				} else if ( e.isTrusted && canvas && marker?.length === 1 && !data.getData( 'text/plain' )?.trim() ) {
					window.Layers.EditorClipboard.paste( this, marker[ 0 ].split( '"' )[ 1 ] );
				} else if ( canvas && data.getData( 'text/plain' )?.trim() ) {
					this.pasteText( data.getData( 'text/plain' ).replace( /\r\n?/g, '\n' ) );
				} else {
					report( 'layers-local-image-empty' );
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
				window.Layers.EditorClipboard?.stop( this );
				this.marker = marker;
				if ( e.type === 'cut' ) {
					cm.cutSelected();
				} else {
					cm.copySelected();
				}
				if ( e.isTrusted ) {
					window.Layers.EditorClipboard?.offer( this, id );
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

		visibleArea() {
			const { canvas, container } = this.cm;
			const box = canvas.getBoundingClientRect(), view = container.getBoundingClientRect();
			const start = this.cm.getMousePointFromClient( Math.max( box.left, view.left, 0 ), Math.max( box.top, view.top, 0 ) );
			const end = this.cm.getMousePointFromClient( Math.min( box.right, view.right, window.innerWidth ),
				Math.min( box.bottom, view.bottom, window.innerHeight ) );
			if ( end.x <= start.x || end.y <= start.y ) {
				return;
			}
			return { start, end };
		}

		pasteText( text ) {
			const cm = this.cm, editor = cm.editor;
			const { pageOwnedBridge: bridge, pageOwnedDrafts: drafts } = editor.apiManager;
			if ( bridge?.pdfCoordinator?.turnPending || bridge?.pdfCoordinator?.recovering || drafts?.checking || drafts?.saving ) { return; }
			const refuse = () => report( 'layers-paste-text-refused' );
			const validator = new window.Layers.Validation.LayersValidator();
			if ( text.length > validator.validationRules.maxTextLength || !safeLiteral( text ) ) {
				refuse();
				return;
			}
			if ( window.Layers.DrawingFields.hasToken( text ) ) {
				report( 'layers-paste-text-field' );
				return;
			}

			const { fontFamily = 'Arial', fontSize = 24, color = '#000000' } = cm.currentStyle || {};
			const layer = { type: 'text', text, fontFamily, fontSize, color, x: 0, y: 0,
				visible: true, id: editor.apiManager.generateLayerId() };
			// Text uses a single baseline. Use the existing borderless text box for multiple lines.
			const lines = text.split( '\n' );
			if ( lines.length > 1 ) {
				const width = Math.max( ...lines.map( line => cm.getLayerBounds( { ...layer, text: line } ).width ) );
				Object.assign( layer, { type: 'textbox', name: mw.msg( 'layers-tool-text' ), stroke: 'transparent', strokeWidth: 0,
					fill: 'transparent', lineHeight: 1.2, padding: 4, width: Math.ceil( width ) + 12,
					height: Math.ceil( lines.length * fontSize * 1.2 ) + 12 } );
			}
			const bounds = cm.getLayerBounds( layer );
			const area = this.visibleArea();
			if ( !area || !bounds || bounds.width > cm.canvas.width || bounds.height > cm.canvas.height ) {
				refuse();
				return;
			}
			const { start, end } = area;
			const position = ( a, b, size, extent ) => Math.max( 0, Math.min( extent - size, ( a + b - size ) / 2 ) );
			layer.x = position( start.x, end.x, bounds.width, cm.canvas.width ) - bounds.x;
			layer.y = position( start.y, end.y, bounds.height, cm.canvas.height ) - bounds.y;
			const next = [ layer, ...editor.layers ];
			try {
				window.Layers.SelectionTransfer.fit( next );
				if ( !validator.validateLayer( layer ).isValid ) { refuse(); return; }
			} catch ( error ) {
				refuse();
				return;
			}
			cm.clipboardController.commit( next, [ layer.id ] );
			editor.layerPanel.announceToScreenReader( mw.msg( 'layers-paste-text-done' ) );
		}

		// Capture before reading the file. Generations catch a trip away and back.
		destinationGuard( message ) {
			const { editor } = this.cm;
			const { page, pageNavigationGeneration, stateManager } = editor;
			const switchId = editor.layerSetManager?._switchGeneration;
			const set = stateManager.get( 'currentSetName' );
			const bridge = editor.apiManager?.pageOwnedBridge;
			return () => {
				if ( this.closed || editor.isDestroyed ) { return false; }
				if ( !this.ready() || editor.canvasManager !== this.cm || editor.page !== page ||
					editor.pageNavigationGeneration !== pageNavigationGeneration ||
					editor.layerSetManager?._switchGeneration !== switchId ||
					editor.apiManager?.pageOwnedBridge !== bridge || editor.stateManager !== stateManager ||
					stateManager.get( 'currentSetName' ) !== set ) {
					report( message );
					return false;
				}
				return true;
			};
		}

		insert( files, point ) {
			if ( !this.ready() ) { return; }
			if ( files.length !== 1 ) {
				report( 'layers-local-image-single' );
				return;
			}
			const area = this.visibleArea();
			if ( !area ) { return; }
			const { start, end } = area;
			this.cm.editor.toolbar.handleImageImport( files[ 0 ], {
				current: this.destinationGuard( 'layers-local-image-changed' ),
				reportError: window.Layers.SelectionTransfer.reportError,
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
