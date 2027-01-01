/**
 * Folder Operations Controller
 * Handles folder/group layer operations: creation, deletion, visibility cascading
 *
 * Extracted from LayerPanel.js for better separation of concerns
 * @since 1.2.15
 */
( function () {
	'use strict';
	let folderDeleteMessageId = 0;

	/**
	 * FolderOperationsController class
	 * Manages folder-specific operations in the layer panel
	 */
	class FolderOperationsController {
		/**
		 * Create a FolderOperationsController instance
		 *
		 * @param {Object} config Configuration object
		 * @param {Object} config.editor Reference to the LayersEditor instance
		 * @param {Function} config.msg Message getter function for i18n
		 * @param {Function} config.getSelectedLayerIds Function to get selected layer IDs
		 * @param {Function} config.renderLayerList Function to re-render the layer list
		 * @param {Function} config.updateCodePanel Function to update code panel
		 * @param {Function} config.updatePropertiesPanel Function to update properties panel
		 * @param {Function} config.registerDialogCleanup Function to register dialog cleanup
		 */
		constructor( config ) {
			this.editor = config.editor;
			this.msg = config.msg || ( ( key, fallback ) => fallback || key );
			this.getSelectedLayerIds = config.getSelectedLayerIds || ( () => [] );
			this.renderLayerList = config.renderLayerList || ( () => {} );
			this.updateCodePanel = config.updateCodePanel || ( () => {} );
			this.updatePropertiesPanel = config.updatePropertiesPanel || ( () => {} );
			this.registerDialogCleanup = config.registerDialogCleanup || ( () => {} );
		}

		/**
		 * Create a folder (group) - can be empty or include selected layers
		 *
		 * @return {Object|null} The created folder layer or null on failure
		 */
		createFolder() {
			const selectedIds = this.getSelectedLayerIds();

			// Use GroupManager if available
			if ( this.editor && this.editor.groupManager ) {
				const createdFolder = this.editor.groupManager.createFolder( selectedIds );
				if ( createdFolder ) {
					// Select the new folder
					if ( this.editor.stateManager ) {
						this.editor.stateManager.set( 'selectedLayerIds', [ createdFolder.id ] );
					}
					// Notify success
					if ( typeof mw !== 'undefined' && mw.notify ) {
						const msg = selectedIds.length > 0 ?
							this.msg( 'layers-folder-created-with-layers', 'Folder created with ' + selectedIds.length + ' layer(s)' ) :
							this.msg( 'layers-folder-created', 'Folder created' );
						mw.notify( msg, { type: 'success', tag: 'layers-folder' } );
					}
					// Refresh the layer list
					this.renderLayerList();
					return createdFolder;
				}
				// Folder creation failed
				if ( typeof mw !== 'undefined' && mw.notify ) {
					mw.notify(
						this.msg( 'layers-folder-failed', 'Failed to create folder' ),
						{ type: 'error', tag: 'layers-folder' }
					);
				}
			} else {
				// Fallback: notify that folders are not available
				if ( typeof mw !== 'undefined' && mw.notify ) {
					mw.notify(
						this.msg( 'layers-folder-unavailable', 'Folders are not available' ),
						{ type: 'error', tag: 'layers-folder' }
					);
				}
			}
			return null;
		}

		/** Delete through the layer row, retaining its ordinary confirmation. */
		deleteLayer( layerId, createConfirmDialog ) {
			if ( this.editor.getLayerById( layerId ) ) {
				this.deleteSelection( [ layerId ], false, createConfirmDialog );
			}
		}

		notifyLockedDelete() {
			mw.notify?.( this.msg( 'layers-layer-locked-warning', 'Cannot modify a locked layer' ), { type: 'warn' } );
		}

		refuseDelete() {
			mw.notify?.( this.msg( 'layers-delete-refused',
				'Could not delete the selected layers because the folder structure has changed or is invalid. No layers were removed.' ), { type: 'warn' } );
		}

		/** Collect every folder decision before publishing one graph change. */
		deleteSelection( ids, clearSelection = true, confirm ) {
			if ( !ids.length || this.pendingDelete ) { return; }
			const transfer = window.Layers.SelectionTransfer;
			const editor = this.editor, store = editor.stateManager;
			const opener = document.activeElement;
			const invokingRow = opener?.closest( '.layer-item' )?.dataset.layerId;
			const restoreFocus = () => {
				if ( editor.isDestroyed ) { return; }
				if ( opener?.isConnected && opener !== document.body && !opener.matches( ':disabled' ) ) {
					opener.focus();
				} else {
					const panel = editor.layerPanel;
					const row = invokingRow ? panel?.layerListRenderer?.findLayerRow( invokingRow ) : null;
					( row?.querySelector( '.layer-grab-area' ) || panel?.container || editor.uiManager?.layerPanelContainer )?.focus();
				}
			};
			try {
				const admission = window.Layers.SelectionJson.target;
				let { current: targetCurrent } = admission( editor, true );
				let layers = store.get( 'layers' );
				const eligibleRoots = () => {
					const byId = transfer.index( layers );
					return transfer.deletionRoots( layers, ids ).filter( layer => !transfer.deletionLocked( byId, layer ) );
				};
				let roots = eligibleRoots();
				if ( !roots.length ) { this.notifyLockedDelete(); return; }
				// Preserve a genuine earlier property checkpoint as its own history action.
				if ( editor._updateLayerSaveTimer ) {
					clearTimeout( editor._updateLayerSaveTimer );
					editor._updateLayerSaveTimer = null;
				editor._pendingLayerHistory = null;
					editor.saveState( 'Update layer' );
					( { current: targetCurrent } = admission( editor, true ) );
					layers = store.get( 'layers' );
					roots = eligibleRoots();
					if ( !roots.length ) { this.notifyLockedDelete(); return; }
				}
				const selected = ( store.get( 'selectedLayerIds' ) || [] ).slice();
				const current = () => {
					targetCurrent();
					transfer.check( transfer.equal( store.get( 'selectedLayerIds' ) || [], selected ) );
				};
				const folders = roots.filter( layer => layer.type === 'group' && layer.children.length );
				const decisions = new Map( roots.filter( layer => !folders.includes( layer ) ).map( layer => [ layer.id, 'all' ] ) );
				const cancel = () => { this.pendingDelete = false; restoreFocus(); };
				const refused = () => { cancel(); this.refuseDelete(); };
				const apply = () => {
					try {
						current();
						this.applyDeletion( decisions, selected, clearSelection );
					} catch ( error ) { refused(); return; }
					cancel();
				};
				const nextFolder = ( index ) => {
					if ( index >= folders.length ) { apply(); return; }
					const folder = folders[ index ];
					this.showFolderDeleteDialog( folder, folders.length > 1, mode => {
						try { current(); } catch ( error ) { return refused; }
						if ( mode === 'all' ) {
							try {
								transfer.deleteGraph( layers, new Map( [ [ folder.id, 'all' ] ] ) );
							} catch ( error ) { this.notifyLockedDelete(); return 'locked'; }
						}
						decisions.set( folder.id, mode );
						return () => nextFolder( index + 1 );
					}, cancel );
				};
				if ( folders.length ) {
					this.pendingDelete = true;
					nextFolder( 0 );
				} else if ( confirm ) {
					confirm( this.msg( 'layers-delete-confirm', 'Are you sure you want to delete this layer?' ), apply );
				} else { apply(); }
			} catch ( error ) { this.pendingDelete = false; restoreFocus(); this.refuseDelete(); }
		}

		/** Publish the complete reciprocal hierarchy and record one history step. */
		applyDeletion( decisions, selected, clearSelection ) {
			const editor = this.editor, store = editor.stateManager;
			const previous = store.get( 'layers' );
			const { next, removed } = window.Layers.SelectionTransfer.deleteGraph( previous, decisions );
			if ( !removed.size ) { return; }
			const selection = clearSelection ? [] : selected.filter( id => !removed.has( id ) );
			const first = previous.find( layer => layer.id === decisions.keys().next().value );
			const folder = decisions.size === 1 && first.type === 'group' && first.children.length;
			const description = folder ? ( decisions.get( first.id ) === 'keep' ?
				'Delete Folder (Keep Layers)' : 'Delete Folder and Contents' ) : 'Remove layer';
			try {
				store.update( { layers: next, selectedLayerIds: selection } );
				editor.saveState( description );
			} catch ( error ) {
				store.update( { layers: previous, selectedLayerIds: selected } );
				throw error;
			}
			// The graph and history are committed. A view refresh failure cannot
			// truthfully be reported as a refused deletion.
			try {
				editor.markDirty();
				if ( !selection.length && editor.canvasManager?.deselectAll ) {
					editor.canvasManager.deselectAll();
				} else { editor.canvasManager?.redraw(); }
				editor.updateUIState();
				this.renderLayerList();
				this.updateCodePanel();
				this.updatePropertiesPanel( null );
			} catch ( error ) { mw.log?.warn?.( 'Layers deletion view refresh failed', error ); }
		}

		/**
		 * Show delete dialog for a folder with options
		 *
		 * @param {Object} folder Folder layer object
		 * @param {boolean} showName Include the folder name for multiple decisions
		 * @param {Function} choose Validate the choice and return the next action
		 * @param {Function} cancel Cancel the whole pending selection
		 */
		showFolderDeleteDialog( folder, showName, choose, cancel ) {
			const t = this.msg;
			const childCount = folder.children.length;

			// Create custom dialog with two options
			let overlay = document.createElement( 'div' );
			overlay.className = 'layers-modal-overlay';
			overlay.setAttribute( 'role', 'presentation' );

			let dialog = document.createElement( 'div' );
			dialog.className = 'layers-modal-dialog';
			dialog.setAttribute( 'role', 'alertdialog' );
			dialog.setAttribute( 'aria-modal', 'true' );
			dialog.setAttribute( 'aria-label', t( 'layers-delete-folder-title', 'Delete Folder' ) );

			const title = document.createElement( 'h3' );
			title.textContent = t( 'layers-delete-folder-title', 'Delete Folder' );
			title.style.margin = '0 0 12px 0';
			dialog.appendChild( title );

			const text = document.createElement( 'p' );
			text.id = 'layers-folder-delete-message-' + ++folderDeleteMessageId;
			text.textContent = ( showName ? ( folder.name || t( 'layers-type-folder', 'Folder' ) ) + ' — ' : '' ) + t(
				'layers-delete-folder-message',
				'This folder contains ' + childCount + ' layer(s). What would you like to do?'
			).replace( '$1', childCount );
			dialog.setAttribute( 'aria-describedby', text.id );
			dialog.appendChild( text );

			const buttons = document.createElement( 'div' );
			buttons.className = 'layers-modal-buttons';
			buttons.style.flexDirection = 'column';
			buttons.style.gap = '8px';

			// Option 1: Delete folder only (keep children)
			const keepChildrenBtn = document.createElement( 'button' );
			keepChildrenBtn.textContent = t( 'layers-delete-folder-keep-children', 'Delete folder only (keep layers)' );
			keepChildrenBtn.className = 'layers-btn layers-btn-secondary';
			keepChildrenBtn.style.width = '100%';

			// Option 2: Delete folder and all contents
			const deleteAllBtn = document.createElement( 'button' );
			deleteAllBtn.textContent = t( 'layers-delete-folder-delete-all', 'Delete folder and all layers inside' );
			deleteAllBtn.className = 'layers-btn layers-btn-danger';
			deleteAllBtn.style.width = '100%';

			// Cancel button
			const cancelBtn = document.createElement( 'button' );
			cancelBtn.textContent = t( 'layers-cancel', 'Cancel' );
			cancelBtn.className = 'layers-btn';
			cancelBtn.style.width = '100%';

			buttons.appendChild( keepChildrenBtn );
			buttons.appendChild( deleteAllBtn );
			buttons.appendChild( cancelBtn );
			dialog.appendChild( buttons );

			document.body.appendChild( overlay );
			document.body.appendChild( dialog );

			let open = true;
			const cleanup = ( dismiss = true ) => {
				if ( !open ) { return; }
				open = false;
				overlay.remove();
				dialog.remove();
				overlay = null;
				dialog = null;
				if ( dismiss ) { cancel(); }
				// Registered cleanup callbacks must not retain the previous working graph.
				choose = null;
				cancel = null;
			};
			this.registerDialogCleanup( cleanup );
			const decide = mode => {
				if ( !open ) { return; }
				const result = choose( mode );
				if ( result === 'locked' ) { return; }
				cleanup( false );
				if ( typeof result === 'function' ) { result(); }
			};
			keepChildrenBtn.addEventListener( 'click', () => decide( 'keep' ) );
			deleteAllBtn.addEventListener( 'click', () => decide( 'all' ) );
			cancelBtn.addEventListener( 'click', () => cleanup() );
			overlay.addEventListener( 'click', () => cleanup() );
			dialog.addEventListener( 'keydown', ( event ) => {
				if ( event.key === 'Escape' && !event.isComposing && event.keyCode !== 229 ) {
					event.preventDefault();
					event.stopPropagation();
					cleanup();
				}
			} );

			// Focus the cancel button for accessibility
			cancelBtn.focus();
		}

		/**
		 * Recursively set visibility on child layers
		 *
		 * @param {Array} childIds Array of child layer IDs
		 * @param {boolean} visible Visibility state to set
		 */
		setChildrenVisibility( childIds, visible ) {
			for ( const childId of childIds ) {
				const child = this.editor.getLayerById( childId );
				if ( child ) {
					child.visible = visible;
					// Recurse if child is also a group
					if ( child.type === 'group' && Array.isArray( child.children ) ) {
						this.setChildrenVisibility( child.children, visible );
					}
				}
			}
		}

		/**
		 * Toggle visibility for a layer, with cascading for groups
		 *
		 * @param {string} layerId Layer ID to toggle
		 */
		toggleLayerVisibility( layerId ) {
			const layer = this.editor.getLayerById( layerId );
			if ( layer ) {
				const newVisibility = !( layer.visible !== false && layer.visible !== 0 );
				layer.visible = newVisibility;

				// If this is a group, cascade visibility to all children
				if ( layer.type === 'group' && Array.isArray( layer.children ) ) {
					this.setChildrenVisibility( layer.children, newVisibility );
				}

				const state = this.editor.stateManager;
				const layers = state ? state.get( 'layers' ) || [] : [];
				// Notify draft subscribers once, after the entire group has changed.
				if ( state ) {
					state.set( 'layers', layers );
				}
				if ( this.editor.canvasManager ) {
					this.editor.canvasManager.renderLayers( layers );
				}
				this.renderLayerList();
				this.updateCodePanel();
				this.editor.saveState( layer.visible ? 'Show Layer' : 'Hide Layer' );
			}
		}

		/**
		 * Ungroup a group layer
		 *
		 * @param {string} groupId Group layer ID
		 */
		ungroupLayer( groupId ) {
			if ( !groupId ) {
				return;
			}
			if ( this.editor && this.editor.groupManager ) {
				const success = this.editor.groupManager.ungroup( groupId );
				if ( success ) {
					// Show success notification
					if ( typeof mw !== 'undefined' && mw.notify ) {
						mw.notify(
							this.msg( 'layers-ungrouped', 'Group removed' ),
							{ type: 'success', tag: 'layers-group' }
						);
					}
					this.renderLayerList();
					this.updateCodePanel();
					this.editor.saveState( 'Ungroup' );
				}
			}
		}
	}

	// Export to namespace
	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.FolderOperationsController = FolderOperationsController;

	// Legacy global export for compatibility
	window.FolderOperationsController = FolderOperationsController;

	// CommonJS export for Jest
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = FolderOperationsController;
	}

} )();
