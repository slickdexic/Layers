/**
 * ImportExportManager - Handles layer import/export functionality
 *
 * This module provides JSON import and export capabilities for layer data,
 * supporting both modern and legacy browsers.
 *
 * @class ImportExportManager
 * @since 0.9.0
 */
( function () {
	'use strict';
	const destinationChanged = 'layers-import-destination-changed';

	/**
	 * ImportExportManager class
	 *
	 * Handles import/export of layer data as JSON files.
	 */
	class ImportExportManager {
		/**
		 * Create an ImportExportManager
		 *
		 * @param {Object} config Configuration object
		 * @param {Object} config.editor Reference to the LayersEditor instance
		 */
		constructor( config ) {
			this.editor = config.editor;
		}

		/**
		 * Get a localized message with fallback
		 * Delegates to centralized MessageHelper for consistent i18n handling.
		 *
		 * @private
		 * @param {string} key Message key
		 * @param {string} fallback Fallback text
		 * @return {string} The localized message or fallback
		 */
		msg( key, fallback ) {
			// Try centralized MessageHelper first
			if ( window.layersMessages && typeof window.layersMessages.get === 'function' ) {
				return window.layersMessages.get( key, fallback );
			}
			// Fall back to direct mw.message if MessageHelper unavailable
			if ( window.mw && window.mw.message ) {
				try {
					return mw.message( key ).text();
				} catch ( e ) {
					// Fall through to return fallback
				}
			}
			return fallback || '';
		}

		/**
		 * Notify the user with a message
		 *
		 * @private
		 * @param {string} message The message to display
		 * @param {string} type Message type ('success', 'error', 'info')
		 */
		notify( message, type ) {
			if ( window.mw && window.mw.notify ) {
				mw.notify( message, { type: type || 'info' } );
			}
		}

		/**
		 * Show a confirmation dialog
		 *
		 * @private
		 * @param {Object} options Dialog options
		 * @param {string} options.message The message to display
		 * @param {string} [options.title] Dialog title
		 * @param {string} [options.confirmText] Text for confirm button
		 * @param {boolean} [options.isDanger] Whether this is a destructive action
		 * @return {Promise<boolean>} Resolves to true if confirmed
		 */
		async showConfirmDialog( options ) {
			if ( this.editor && this.editor.dialogManager ) {
				return this.editor.dialogManager.showConfirmDialog( options );
			}
			// Fallback to native confirm
			// eslint-disable-next-line no-alert
			return window.confirm( options.message );
		}

		captureTarget() {
			let current;
			try { current = window.Layers.SelectionJson.target( this.editor, true ).current; } catch ( error ) { /* Refuse if no destination is ready. */ }
			return ( checkContent = true ) => {
				try { if ( current ) { current( checkContent ); return; } } catch ( error ) { /* The captured destination changed. */ }
				throw new Error( destinationChanged );
			};
		}

		/**
		 * Import layers from a JSON file
		 *
		 * @param {File} file The JSON file to import
		 * @param {Object} [options] Import options
		 * @param {boolean} [options.confirmOverwrite=true] Prompt for confirmation if unsaved changes
		 * @return {Promise<Array>} Resolves with imported layers or rejects on error
		 */
		async importFromFile( file, options ) {
			options = options || {};
			const confirmOverwrite = options.confirmOverwrite !== false;

			if ( !file ) {
				throw new Error( 'No file provided' );
			}

			const current = options.current || this.captureTarget();
			const selection = window.Layers.SelectionJson;
			let replacing = false;
			try {
				current();
				if ( confirmOverwrite && this.editor && this.editor.isDirty ) {
					const confirmed = await this.showConfirmDialog( {
						message: this.msg( 'layers-import-unsaved-confirm', 'You have unsaved changes. Import anyway?' ),
						title: this.msg( 'layers-unsaved-changes-title', 'Unsaved Changes' ),
						confirmText: this.msg( 'layers-import-anyway', 'Import Anyway' ),
						isDanger: true
					} );
					if ( !confirmed ) { throw new Error( 'Import cancelled by user' ); }
				}
				current();
				// The ordinary Export includes indentation. Bound raw input, then check the compact layer payload.
				window.Layers.SelectionTransfer.check( file.size <= 2 * ( mw.config.get( 'wgLayersMaxBytes' ) || 2097152 ) );
				const text = await new Promise( ( resolve, reject ) => {
					const reader = new FileReader();
					reader.onload = () => resolve( String( reader.result || '' ) );
					reader.onerror = reader.onabort = () => reject( new Error( 'File read error' ) );
					reader.readAsText( file );
				} );
				current();
				const layers = selection.parse( this.editor, text, true );
				const images = await selection.loadImages( layers, current, true );
				if ( images ) { await images.verify( null, layers ); }
				current();
				replacing = true;
				this.applyImportedLayers( layers );
				if ( images ) {
					for ( const { wikiImage } of layers ) { if ( wikiImage ) { images.prime( wikiImage, images.get( wikiImage ) ); } }
					this.editor.canvasManager?.redraw?.();
				}
				this.notify( this.msg( 'layers-import-success', 'Import complete' ), 'success' );
				return layers;
			} catch ( error ) {
				let failure = error;
				if ( error.message !== 'Import cancelled by user' && !this.editor?.isDestroyed && !this.editor?._closeCompleted ) {
					if ( !replacing ) { try { current(); } catch ( changed ) { failure = changed; } }
					const message = failure.message === destinationChanged ? this.msg( destinationChanged,
						'Import cancelled because the destination changed. Select the intended layer set or PDF page and try Import again.' ) :
						this.msg( 'layers-import-error', 'Import failed' );
					window.Layers.SelectionTransfer.reportError( message );
				}
				throw failure;
			}
		}

		/**
		 * Parse historical shared-set drafts without changing their recovery flow.
		 *
		 * @param {string} text JSON text to parse
		 * @return {Array} Array of layer objects
		 * @throws {Error} If JSON is invalid or format is unrecognized
		 */
		parseLayersJSON( text ) {
			const parsed = JSON.parse( text );
			let layers;

			if ( Array.isArray( parsed ) ) {
				layers = parsed;
			} else if ( parsed && Array.isArray( parsed.layers ) ) {
				layers = parsed.layers;
			} else {
				throw new Error( 'Invalid JSON format' );
			}

			if ( !Array.isArray( layers ) ) {
				throw new Error( 'Invalid layers data' );
			}

			// Enforce max layer count
			const maxLayers = ( typeof mw !== 'undefined' && mw.config )
				? ( mw.config.get( 'wgLayersMaxLayerCount' ) || 100 )
				: 100;
			if ( layers.length > maxLayers ) {
				throw new Error( 'Too many layers (max ' + maxLayers + ')' );
			}

			// Valid layer types (must match server-side validation whitelist)
			const validTypes = [
				'text', 'textbox', 'callout', 'arrow', 'rectangle', 'circle', 'ellipse',
				'polygon', 'star', 'line', 'path', 'blur', 'image', 'group', 'customShape',
				'marker', 'dimension', 'angleDimension'
			];

			// Sanitize each imported layer
			return layers.map( ( layer ) => {
				const obj = layer || {};
				if ( !obj.id ) {
					obj.id = 'layer_' + Date.now() + '_' + Math.random().toString( 36 ).slice( 2, 9 );
				}

				// Validate type — reject unknown types
				if ( obj.type && !validTypes.includes( obj.type ) ) {
					obj.type = 'rectangle';
				}

				// Strip HTML tags from text fields to prevent XSS in DOM contexts
				if ( typeof obj.text === 'string' ) {
					obj.text = obj.text.replace( /<[^>]*>/g, '' );
				}
				if ( typeof obj.name === 'string' ) {
					obj.name = obj.name.replace( /<[^>]*>/g, '' );
				}

				// Sanitize richText runs if present
				if ( Array.isArray( obj.richText ) ) {
					for ( let i = 0; i < obj.richText.length; i++ ) {
						const run = obj.richText[ i ];
						if ( run && typeof run.text === 'string' ) {
							run.text = run.text.replace( /<[^>]*>/g, '' );
						}
					}
				}

				// Remove __proto__ and constructor properties to prevent prototype pollution
				delete obj.__proto__;
				delete obj.constructor;

				return obj;
			} );
		}

		/**
		 * Apply imported layers to the editor
		 *
		 * @private
		 * @param {Array} layers Array of layer objects
		 */
		applyImportedLayers( layers ) {
			const editor = this.editor;

			if ( !editor ) {
				return;
			}
			// Finish controls belonging to the old layer set before any reused IDs become active.
			editor.layerPanel?.settleGradientControls?.( true, true );
			// Settle an existing debounced property edit before recording Import.
			if ( editor._updateLayerSaveTimer ) {
				clearTimeout( editor._updateLayerSaveTimer );
				editor._updateLayerSaveTimer = null;
				editor._pendingLayerHistory = null;
				editor.saveState( 'Update layer' );
			}
			const store = editor.stateManager, previous = store?.get( 'layers' ) || editor.layers;
			const selection = editor.canvasManager?.getSelectedLayerIds?.().slice();
			const history = editor.historyManager;
			// Entries are immutable snapshots. Keep their references so a failed
			// record can retain the exact Undo/Redo branch without copying image bytes.
			const timeline = Array.isArray( history?.history ) ? { history: history.history.slice(),
				historyIndex: history.historyIndex, lastSaveHistoryIndex: history.lastSaveHistoryIndex } : null;
			const set = next => { if ( store ) { store.set( 'layers', next ); } else { editor.layers = next; } };
			try {
				set( layers );
				editor.saveState?.( 'import' );
			} catch ( error ) {
				set( previous );
				if ( timeline && ( history.historyIndex !== timeline.historyIndex || history.lastSaveHistoryIndex !== timeline.lastSaveHistoryIndex ||
					history.history.length !== timeline.history.length || history.history.some( ( entry, index ) => entry !== timeline.history[ index ] ) ) ) {
					Object.assign( history, timeline );
				}
				if ( selection ) { editor.canvasManager.setSelectedLayerIds( selection ); }
				editor.layerPanel?.updatePropertiesPanel?.( selection?.[ selection.length - 1 ] || null );
				throw error;
			}
			editor.canvasManager?.deselectAll?.();

			// Re-render
			if ( editor.canvasManager && typeof editor.canvasManager.renderLayers === 'function' ) {
				const currentLayers = editor.stateManager ?
					( editor.stateManager.get( 'layers' ) || [] ) :
					( Array.isArray( editor.layers ) ? editor.layers : [] );
				editor.canvasManager.renderLayers( currentLayers );
			}

			// Mark as dirty
			if ( typeof editor.markDirty === 'function' ) {
				editor.markDirty();
			}
		}

		/**
		 * Export layers to a JSON file
		 *
		 * @param {Object} [options] Export options
		 * @param {string} [options.filename] Base filename (without extension)
		 * @param {boolean} [options.pretty=true] Pretty-print the JSON
		 * @return {boolean} True if export was initiated successfully
		 */
		exportToFile( options ) {
			options = options || {};

			try {
				const layers = this.getLayersForExport();
				const pretty = options.pretty !== false;
				const json = JSON.stringify( layers, null, pretty ? 2 : 0 );

				// Generate filename: [imagename]-layers-[setname].json
				let baseName = options.filename;
				if ( !baseName && this.editor ) {
					baseName = this.editor.filename || 'layers';
				}
				baseName = baseName || 'layers';

				// Get the current layer set name
				let setName = '';
				if ( this.editor && this.editor.stateManager ) {
					setName = this.editor.stateManager.get( 'currentSetName' ) || '';
				}

				// Format: imagename-layers-setname.json
				const filename = baseName + '-layers' + ( setName ? '-' + setName : '' ) + '.json';

				// Create and trigger download
				this.triggerDownload( json, filename, 'application/json' );
				return true;
			} catch ( e ) {
				this.notify(
					this.msg( 'layers-export-error', 'Export failed' ),
					'error'
				);
				return false;
			}
		}

		/**
		 * Get layers data for export
		 *
		 * @return {Array} Array of layer objects
		 */
		getLayersForExport() {
			const editor = this.editor;

			if ( editor && editor.stateManager && typeof editor.stateManager.getLayers === 'function' ) {
				return editor.stateManager.getLayers();
			}

			if ( editor && Array.isArray( editor.layers ) ) {
				return editor.layers;
			}

			return [];
		}

		/**
		 * Trigger a file download in the browser
		 *
		 * @private
		 * @param {string} content File content
		 * @param {string} filename Filename for the download
		 * @param {string} mimeType MIME type of the file
		 */
		triggerDownload( content, filename, mimeType ) {
			const blob = new Blob( [ content ], { type: mimeType } );

			// IE 11 and old Edge
			if ( window.navigator && window.navigator.msSaveOrOpenBlob ) {
				window.navigator.msSaveOrOpenBlob( blob, filename );
				return;
			}

			// Modern browsers - use Blob URL (safer than data: URL)
			const url = URL.createObjectURL( blob );
			const a = document.createElement( 'a' );
			a.style.display = 'none';
			a.download = filename;
			a.href = url;

			document.body.appendChild( a );
			a.click();

			// Clean up: remove element and revoke Blob URL
			setTimeout( () => {
				// Check parentNode to avoid errors in test environments
				if ( a.parentNode ) {
					a.parentNode.removeChild( a );
				}
				URL.revokeObjectURL( url );
			}, 100 );
		}

		/**
		 * Create an import button with file input
		 *
		 * @param {Object} [options] Button options
		 * @param {string} [options.buttonText] Text for the import button
		 * @param {Function} [options.onSuccess] Callback on successful import
		 * @param {Function} [options.onError] Callback on import error
		 * @return {Object} Object with { button, input } elements
		 */
		createImportButton( options ) {
			options = options || {};

			const button = document.createElement( 'button' );
			button.className = 'toolbar-button import-button';
			button.textContent = options.buttonText || this.msg( 'layers-import-layers', 'Import Layers' );
			button.title = button.textContent;
			button.type = 'button';

			const input = document.createElement( 'input' );
			input.type = 'file';
			input.accept = '.json,application/json';
			input.style.display = 'none';

			let current;
			button.addEventListener( 'click', () => {
				current = this.captureTarget();
				input.click();
			} );

			input.addEventListener( 'change', () => {
				const file = input.files && input.files[ 0 ];
				if ( !file ) {
					return;
				}

				const guard = current;
				current = null;
				this.importFromFile( file, { current: guard } )
					.then( ( layers ) => {
						if ( options.onSuccess ) {
							options.onSuccess( layers );
						}
					} )
					.catch( ( err ) => {
						if ( options.onError ) {
							options.onError( err );
						}
					} )
					.finally( () => {
						// Reset input so same file can be selected again
						input.value = '';
					} );
			} );

			return { button: button, input: input };
		}

		/**
		 * Create an export button
		 *
		 * @param {Object} [options] Button options
		 * @param {string} [options.buttonText] Text for the export button
		 * @param {Function} [options.onSuccess] Callback on successful export
		 * @param {Function} [options.onError] Callback on export error
		 * @return {HTMLButtonElement} The export button element
		 */
		createExportButton( options ) {
			options = options || {};

			const button = document.createElement( 'button' );
			button.className = 'toolbar-button export-button';
			button.textContent = options.buttonText || this.msg( 'layers-export-layers', 'Export Layers' );
			button.title = button.textContent;
			button.type = 'button';

			button.addEventListener( 'click', () => {
				const success = this.exportToFile();
				if ( success && options.onSuccess ) {
					options.onSuccess();
				} else if ( !success && options.onError ) {
					options.onError( new Error( 'Export failed' ) );
				}
			} );

			return button;
		}
	}

	// Export to window.Layers namespace (preferred)
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Core = window.Layers.Core || {};
		window.Layers.Core.ImportExportManager = ImportExportManager;
	}

	// CommonJS export for testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = ImportExportManager;
	}
}() );
