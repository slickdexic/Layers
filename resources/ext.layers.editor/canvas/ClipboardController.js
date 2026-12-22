/**
 * Clipboard Controller - Handles copy/paste/cut operations for the Layers extension
 *
 * This module extracts clipboard logic from CanvasManager.js to provide a focused,
 * maintainable controller for all clipboard operations.
 *
 * Responsibilities:
 * - Copy selected layers to clipboard
 * - Paste layers from clipboard (with offset)
 * - Cut selected layers
 * - Generate unique IDs for pasted layers
 *
 * @class ClipboardController
 */
( function () {
	'use strict';

	const transfer = window.Layers?.SelectionTransfer ||
		( typeof module !== 'undefined' && module.exports ? require( '../SelectionTransfer.js' ) : null );

	/**
	 * ClipboardController - Handles copy/paste/cut operations
	 *
	 * @class
	 */
	class ClipboardController {
		/**
		 * Create a new ClipboardController instance
		 *
		 * @param {Object} canvasManager - Reference to the parent CanvasManager
		 */
		constructor( canvasManager ) {
			this.canvasManager = canvasManager;
			this.clipboard = [];
		}

		/** Copy complete folders. A selected child alone has no external parent. */
		copySelected( cutting = false ) {
			const cm = this.canvasManager;
			const ids = cm.getSelectedLayerIds?.() || cm.selectedLayerIds || [];
			this.clipboard = [];
			if ( ids.length ) {
				try {
					const selected = transfer.select( cm.editor.layers, ids, cutting ? 'cut' : 'copy' );
					transfer.fit( selected );
					this.clipboard = selected;
				} catch ( error ) {
					transfer.refuse();
				}
			}
			return this.clipboard.length;
		}

		paste() {
			if ( !this.clipboard?.length ) {
				return [];
			}
			const cm = this.canvasManager;
			const editor = cm.editor;
			let plan;
			try {
				plan = transfer.insert( editor.layers, this.clipboard, () => this.generateLayerId( editor ), 'paste' );
			} catch ( error ) {
				transfer.refuse();
				return [];
			}
			this.commit( plan.next, plan.roots );
			return plan.roots;
		}

		cutSelected() {
			const count = this.copySelected( true );
			if ( count ) {
				this.commit( transfer.remove( this.canvasManager.editor.layers, this.clipboard ), [] );
			}
			return count;
		}

		/** Record one completed edit, including all membership changes. */
		commit( layers, selected ) {
			const cm = this.canvasManager;
			const editor = cm.editor;
			if ( editor.stateManager ) {
				editor.stateManager.set( 'layers', layers );
			} else {
				editor.layers = layers;
			}
			editor.saveState();
			if ( !selected.length ) {
				cm.deselectAll();
			} else {
				const last = selected[ selected.length - 1 ];
				if ( cm.setSelectedLayerIds ) {
					cm.setSelectedLayerIds( selected );
				} else {
					cm.selectedLayerId = last;
					cm.selectedLayerIds = selected;
				}
				if ( cm.selectionManager ) {
					cm.selectionManager.lastSelectedId = last;
				}
			}
			cm.renderLayers( layers );
			editor.markDirty();
		}

		/**
		 * Check if clipboard has content
		 *
		 * @return {boolean} True if clipboard has layers
		 */
		hasContent() {
			return this.clipboard && this.clipboard.length > 0;
		}

		/**
		 * Get the number of items in the clipboard
		 *
		 * @return {number} Number of layers in clipboard
		 */
		getCount() {
			return this.clipboard ? this.clipboard.length : 0;
		}

		/**
		 * Clear the clipboard
		 */
		clear() {
			this.clipboard = [];
		}

		/**
		 * Apply paste offset to a layer's position properties
		 *
		 * @private
		 * @param {Object} layer - Layer to offset
		 */
		applyPasteOffset( layer ) {
			transfer.offset( layer );
		}

		/**
		 * Generate a unique layer ID
		 *
		 * @private
		 * @param {Object} editor - Editor instance
		 * @return {string} Unique layer ID
		 */
		generateLayerId( editor ) {
			if ( editor && typeof editor.generateLayerId === 'function' ) {
				return editor.generateLayerId();
			}
			// Fallback ID generation
			return 'layer_' + Date.now() + '_' + Math.random().toString( 36 ).slice( 2, 11 );
		}

		/**
		 * Clean up resources
		 */
		destroy() {
			this.clipboard = [];
			this.canvasManager = null;
		}
	}

	// Export to window.Layers namespace (preferred)
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Canvas = window.Layers.Canvas || {};
		window.Layers.Canvas.ClipboardController = ClipboardController;
	}

	// Export for Node.js/Jest testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = ClipboardController;
	}
}() );
