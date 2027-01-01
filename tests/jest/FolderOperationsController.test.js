/**
 * @jest-environment jsdom
 */

/**
 * Unit Tests for FolderOperationsController
 *
 * Tests folder operations: create, delete, toggle visibility, ungroup
 */

'use strict';

describe( 'FolderOperationsController', () => {
	let FolderOperationsController;
	let controller;
	let mockEditor;
	let mockCallbacks;
	let mockLayers;
	let selected;
	let version;

	beforeEach( () => {
		// Set up mock layers
		mockLayers = [
			{ id: 'layer1', type: 'rectangle', name: 'Layer 1', visible: true },
			{ id: 'layer2', type: 'circle', name: 'Layer 2', visible: true },
			{ id: 'folder1', type: 'group', name: 'Folder 1', visible: true, children: [ 'layer3', 'layer4' ] },
			{ id: 'layer3', type: 'text', name: 'Layer 3', visible: true, parentGroup: 'folder1' },
			{ id: 'layer4', type: 'arrow', name: 'Layer 4', visible: false, parentGroup: 'folder1' }
		];

		selected = [];
		version = 0;
		document.body.innerHTML = '';
		// Setup window globals
		window.Layers = window.Layers || {};
		window.Layers.UI = window.Layers.UI || {};

		// Mock mw object
		global.mw = {
			log: Object.assign( jest.fn(), {
				error: jest.fn(),
				warn: jest.fn()
			} ),
			config: {
				get: jest.fn( () => false )
			},
			notify: jest.fn()
		};

		// Create mock editor
		mockEditor = {
			stateManager: {
				get: jest.fn( ( key ) => {
					if ( key === 'layers' ) {
						return mockLayers;
					}
					if ( key === 'selectedLayerIds' ) {
						return selected;
					}
					return null;
				} ),
				getLayersVersion: () => version,
				set: jest.fn( ( key, value ) => {
					if ( key === 'layers' ) { mockLayers = value; version++; }
					if ( key === 'selectedLayerIds' ) { selected = value; }
				} ),
				update: jest.fn( ( updates ) => {
					mockLayers = updates.layers; selected = updates.selectedLayerIds; version++;
				} )
			},
			historyManager: {
				startBatch: jest.fn(),
				endBatch: jest.fn()
			},
			canvasManager: {
				renderLayers: jest.fn(),
				redraw: jest.fn(),
				setSelectedLayerIds: jest.fn()
			},
			groupManager: {
				createFolder: jest.fn( () => ( { id: 'new-folder', type: 'group', children: [] } ) ),
				ungroup: jest.fn( () => true ),
				getLayerDepth: jest.fn( () => 0 )
			},
			getLayerById: jest.fn( ( id ) => mockLayers.find( ( l ) => l.id === id ) ),
			markDirty: jest.fn(),
			updateUIState: jest.fn(),
			saveState: jest.fn(),
			config: {},
			get layers() { return mockLayers; },
			set layers( layers ) { mockLayers = layers; version++; }
		};

		// Create mock callbacks
		mockCallbacks = {
			msg: jest.fn( ( key, fallback ) => fallback ),
			getSelectedLayerIds: jest.fn( () => [] ),
			renderLayerList: jest.fn(),
			updateCodePanel: jest.fn(),
			updatePropertiesPanel: jest.fn(),
			registerDialogCleanup: jest.fn()
		};

		// Reset module cache and load
		jest.resetModules();

		require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
		require( '../../resources/ext.layers.editor/SelectionJson.js' );
		FolderOperationsController = require( '../../resources/ext.layers.editor/ui/FolderOperationsController.js' );

		controller = new FolderOperationsController( {
			editor: mockEditor,
			msg: mockCallbacks.msg,
			getSelectedLayerIds: mockCallbacks.getSelectedLayerIds,
			renderLayerList: mockCallbacks.renderLayerList,
			updateCodePanel: mockCallbacks.updateCodePanel,
			updatePropertiesPanel: mockCallbacks.updatePropertiesPanel,
			registerDialogCleanup: mockCallbacks.registerDialogCleanup
		} );
	} );

	afterEach( () => {
		jest.restoreAllMocks();
		delete global.mw;
	} );

	describe( 'constructor', () => {
		it( 'should store editor reference', () => {
			expect( controller.editor ).toBe( mockEditor );
		} );

		it( 'should store callback functions', () => {
			expect( typeof controller.msg ).toBe( 'function' );
			expect( typeof controller.getSelectedLayerIds ).toBe( 'function' );
			expect( typeof controller.renderLayerList ).toBe( 'function' );
		} );

		it( 'should use default fallbacks when config callbacks are missing', () => {
			const minimalController = new FolderOperationsController( {
				editor: mockEditor
			} );

			// Default msg should return key or fallback
			expect( minimalController.msg( 'test-key', 'fallback' ) ).toBe( 'fallback' );
			expect( minimalController.msg( 'test-key' ) ).toBe( 'test-key' );

			// Default getSelectedLayerIds returns empty array
			expect( minimalController.getSelectedLayerIds() ).toEqual( [] );

			// Default callbacks should not throw
			expect( () => minimalController.renderLayerList() ).not.toThrow();
			expect( () => minimalController.updateCodePanel() ).not.toThrow();
			expect( () => minimalController.updatePropertiesPanel() ).not.toThrow();
			expect( () => minimalController.registerDialogCleanup() ).not.toThrow();
		} );
	} );

	describe( 'createFolder', () => {
		it( 'should call groupManager.createFolder with selected layers', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [ 'layer1', 'layer2' ] );

			controller.createFolder();

			expect( mockEditor.groupManager.createFolder ).toHaveBeenCalledWith( [ 'layer1', 'layer2' ] );
		} );

		it( 'should call createFolder with empty array when no layers selected', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );

			controller.createFolder();

			expect( mockEditor.groupManager.createFolder ).toHaveBeenCalledWith( [] );
		} );

		it( 'should show success notification after creating folder', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [ 'layer1' ] );

			controller.createFolder();

			expect( mw.notify ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( { type: 'success' } )
			);
		} );

		it( 'should call renderLayerList after creating folder', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );

			controller.createFolder();

			expect( mockCallbacks.renderLayerList ).toHaveBeenCalled();
		} );

		it( 'should not throw when groupManager is not available', () => {
			mockEditor.groupManager = null;

			expect( () => controller.createFolder() ).not.toThrow();
		} );

		it( 'should show error notification when folder creation fails', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );
			// Mock createFolder returning null/undefined to simulate failure
			mockEditor.groupManager.createFolder.mockReturnValue( null );

			controller.createFolder();

			expect( mw.notify ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( { type: 'error' } )
			);
		} );

		it( 'should return null when folder creation fails', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );
			mockEditor.groupManager.createFolder.mockReturnValue( null );

			const result = controller.createFolder();

			expect( result ).toBeNull();
		} );

		it( 'should work when mw.notify is not available', () => {
			delete global.mw.notify;
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );

			// Should not throw when mw.notify is undefined
			expect( () => controller.createFolder() ).not.toThrow();
		} );

		it( 'should select the new folder after creation', () => {
			mockCallbacks.getSelectedLayerIds.mockReturnValue( [] );
			mockEditor.groupManager.createFolder.mockReturnValue( { id: 'new-folder', type: 'group', children: [] } );

			controller.createFolder();

			expect( mockEditor.stateManager.set ).toHaveBeenCalledWith( 'selectedLayerIds', [ 'new-folder' ] );
		} );
	} );

	describe( 'toggleLayerVisibility', () => {
		it( 'should toggle layer visibility from true to false', () => {
			const layer = mockLayers[ 0 ]; // visible: true
			mockEditor.getLayerById.mockReturnValue( layer );

			controller.toggleLayerVisibility( 'layer1' );

			expect( layer.visible ).toBe( false );
		} );

		it( 'should toggle layer visibility from false to true', () => {
			const layer = { ...mockLayers[ 4 ], visible: false }; // layer4
			mockEditor.getLayerById.mockReturnValue( layer );

			controller.toggleLayerVisibility( 'layer4' );

			expect( layer.visible ).toBe( true );
		} );

		it( 'should cascade visibility to children when toggling a group', () => {
			const folder = mockLayers[ 2 ]; // folder1 with children
			const child1 = mockLayers[ 3 ];
			const child2 = mockLayers[ 4 ];

			mockEditor.getLayerById
				.mockReturnValueOnce( folder )
				.mockReturnValueOnce( child1 )
				.mockReturnValueOnce( child2 );

			controller.toggleLayerVisibility( 'folder1' );

			expect( folder.visible ).toBe( false );
			expect( child1.visible ).toBe( false );
			expect( child2.visible ).toBe( false );
			expect( mockEditor.stateManager.set ).toHaveBeenCalledTimes( 1 );
			expect( mockEditor.stateManager.set ).toHaveBeenCalledWith( 'layers', mockLayers );
		} );

		it( 'should call renderLayerList after toggling', () => {
			mockEditor.getLayerById.mockReturnValue( mockLayers[ 0 ] );

			controller.toggleLayerVisibility( 'layer1' );

			expect( mockCallbacks.renderLayerList ).toHaveBeenCalled();
		} );

		it( 'should call updateCodePanel after toggling', () => {
			mockEditor.getLayerById.mockReturnValue( mockLayers[ 0 ] );

			controller.toggleLayerVisibility( 'layer1' );

			expect( mockCallbacks.updateCodePanel ).toHaveBeenCalled();
		} );

		it( 'should call editor.saveState with correct message', () => {
			const layer = { ...mockLayers[ 0 ], visible: true };
			mockEditor.getLayerById.mockReturnValue( layer );

			controller.toggleLayerVisibility( 'layer1' );

			expect( mockEditor.saveState ).toHaveBeenCalledWith( 'Hide Layer' );
		} );

		it( 'should do nothing when layer not found', () => {
			mockEditor.getLayerById.mockReturnValue( null );

			controller.toggleLayerVisibility( 'nonexistent' );

			expect( mockCallbacks.renderLayerList ).not.toHaveBeenCalled();
		} );

		it( 'should work when canvasManager is not available', () => {
			mockEditor.canvasManager = null;
			const layer = { ...mockLayers[ 0 ], visible: true };
			mockEditor.getLayerById.mockReturnValue( layer );

			expect( () => controller.toggleLayerVisibility( 'layer1' ) ).not.toThrow();
			expect( layer.visible ).toBe( false );
		} );

		it( 'should work when stateManager is not available for layer retrieval', () => {
			mockEditor.stateManager = null;
			const layer = { ...mockLayers[ 0 ], visible: true };
			mockEditor.getLayerById.mockReturnValue( layer );

			expect( () => controller.toggleLayerVisibility( 'layer1' ) ).not.toThrow();
		} );
	} );

	describe( 'deleteLayer', () => {
		it( 'retains ordinary row confirmation and publishes once after acceptance', () => {
			const confirm = jest.fn();
			controller.deleteLayer( 'layer1', confirm );
			expect( confirm ).toHaveBeenCalledWith( 'Are you sure you want to delete this layer?', expect.any( Function ) );
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
			confirm.mock.calls[ 0 ][ 1 ]();
			expect( mockLayers.map( layer => layer.id ) ).toEqual( [ 'layer2', 'folder1', 'layer3', 'layer4' ] );
			expect( mockEditor.stateManager.update ).toHaveBeenCalledTimes( 1 );
			expect( mockEditor.saveState ).toHaveBeenCalledWith( 'Remove layer' );
			expect( mockCallbacks.renderLayerList ).toHaveBeenCalled();
			expect( mockCallbacks.updateCodePanel ).toHaveBeenCalled();
		} );

		it( 'retains row confirmation and immediate global deletion for empty folders', () => {
			mockLayers.push( { id: 'empty', type: 'group', children: [] } );
			const confirm = jest.fn();
			controller.deleteLayer( 'empty', confirm );
			expect( confirm ).toHaveBeenCalled();
			controller.deleteSelection( [ 'empty' ] );
			expect( mockLayers.some( layer => layer.id === 'empty' ) ).toBe( false );
			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );

		it( 'does nothing for a missing row', () => {
			const confirm = jest.fn();
			controller.deleteLayer( 'nonexistent', confirm );
			expect( confirm ).not.toHaveBeenCalled();
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'global and row graph transactions', () => {
		it( 'removes an ordinary child from both directions and preserves unrelated selection', () => {
			selected = [ 'layer1' ];
			controller.deleteLayer( 'layer3', ( message, confirm ) => confirm() );
			expect( mockLayers.find( layer => layer.id === 'folder1' ).children ).toEqual( [ 'layer4' ] );
			expect( mockLayers.some( layer => layer.id === 'layer3' ) ).toBe( false );
			expect( selected ).toEqual( [ 'layer1' ] );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'promotes a nested folder at the existing parent position, preserving flat stacking and nested geometry', () => {
			mockLayers = [
				{ id: 'outer', type: 'group', children: [ 'before', 'nested', 'after' ] },
				{ id: 'before', type: 'text', parentGroup: 'outer' },
				{ id: 'nested', type: 'group', parentGroup: 'outer', children: [ 'deep', 'child' ] },
				{ id: 'child', type: 'rectangle', parentGroup: 'nested', x: 42, locked: true },
				{ id: 'deep', type: 'group', parentGroup: 'nested', children: [ 'text' ] },
				{ id: 'text', type: 'text', parentGroup: 'deep', x: 9, text: 'Preserve me' },
				{ id: 'after', type: 'circle', parentGroup: 'outer' }
			];
			const previous = JSON.parse( JSON.stringify( mockLayers ) );
			selected = [ 'nested', 'deep', 'child', 'text' ];
			controller.deleteSelection( selected );
			expect( mockLayers ).toEqual( previous );
			document.querySelector( '.layers-btn-secondary' ).click();
			expect( mockLayers ).toEqual( [
				{ ...previous[ 0 ], children: [ 'before', 'deep', 'child', 'after' ] },
				previous[ 1 ], { ...previous[ 3 ], parentGroup: 'outer' }, { ...previous[ 4 ], parentGroup: 'outer' },
				previous[ 5 ], previous[ 6 ]
			] );
			expect( selected ).toEqual( [] );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
			expect( mockEditor.saveState ).toHaveBeenCalledWith( 'Delete Folder (Keep Layers)' );
			expect( window.Layers.SelectionTransfer.index( mockLayers ).size ).toBe( 6 );
		} );

		it( 'collects mixed independent folder decisions in layer order and cancels atomically', () => {
			mockLayers.push( { id: 'folder2', type: 'group', name: 'Folder two', children: [ 'child2' ] },
				{ id: 'child2', type: 'text', parentGroup: 'folder2' } );
			selected = [ 'child2', 'folder2', 'layer1', 'folder1', 'layer3' ];
			const previous = JSON.parse( JSON.stringify( mockLayers ) ), selection = selected.slice();
			controller.deleteSelection( selected );
			expect( document.querySelector( '.layers-modal-dialog p' ).textContent ).toContain( 'Folder 1' );
			document.querySelector( '.layers-btn-secondary' ).click();
			expect( document.querySelector( '.layers-modal-dialog p' ).textContent ).toContain( 'Folder two' );
			expect( mockLayers ).toEqual( previous );
			document.querySelector( '.layers-modal-dialog button:last-child' ).click();
			expect( mockLayers ).toEqual( previous );
			expect( selected ).toEqual( selection );
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
			controller.deleteSelection( selected );
			document.querySelector( '.layers-btn-secondary' ).click();
			document.querySelector( '.layers-btn-danger' ).click();
			expect( mockLayers ).toEqual( [ previous[ 1 ], { id: 'layer3', type: 'text', name: 'Layer 3', visible: true },
				{ id: 'layer4', type: 'arrow', name: 'Layer 4', visible: false } ] );
			expect( selected ).toEqual( [] );
			expect( mockEditor.stateManager.update ).toHaveBeenCalledTimes( 1 );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'removes a nested subtree and its enclosing membership', () => {
			mockLayers.push( { id: 'outer', type: 'group', children: [ 'folder1' ] } );
			mockLayers[ 2 ].parentGroup = 'outer';
			controller.deleteSelection( [ 'folder1', 'layer3' ] );
			document.querySelector( '.layers-btn-danger' ).click();
			expect( mockLayers.map( layer => layer.id ) ).toEqual( [ 'layer1', 'layer2', 'outer' ] );
			expect( mockLayers[ 2 ].children ).toEqual( [] );
			expect( mockEditor.saveState ).toHaveBeenCalledWith( 'Delete Folder and Contents' );
		} );

		it( 'refuses a locked descendant All choice while keeping the other options available', () => {
			mockLayers[ 4 ].locked = true;
			const previous = JSON.parse( JSON.stringify( mockLayers ) );
			controller.deleteSelection( [ 'folder1' ] );
			document.querySelector( '.layers-btn-danger' ).click();
			expect( mockLayers ).toEqual( previous );
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalledWith( 'Cannot modify a locked layer', { type: 'warn' } );
			document.querySelector( '.layers-btn-secondary' ).click();
			expect( mockLayers.find( layer => layer.id === 'layer4' ) ).toEqual( {
				id: 'layer4', type: 'arrow', name: 'Layer 4', visible: false, locked: true
			} );
		} );

		it( 'refuses invalid, changed and selection-stale graphs without removing anything', () => {
			controller.deleteSelection( [ 'folder1' ] );
			mockLayers[ 3 ].name = 'Later edit';
			document.querySelector( '.layers-btn-secondary' ).click();
			expect( mockLayers ).toHaveLength( 5 );
			expect( mockLayers[ 3 ].name ).toBe( 'Later edit' );
			expect( mw.notify ).toHaveBeenCalledWith( expect.stringContaining( 'No layers were removed' ), { type: 'warn' } );
			controller.deleteSelection( [ 'folder1' ] );
			selected = [ 'layer2' ];
			document.querySelector( '.layers-btn-secondary' ).click();
			mockLayers[ 2 ].children.push( 'missing' );
			controller.deleteSelection( [ 'folder1' ] );
			expect( mockLayers ).toHaveLength( 5 );
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
		} );

		it( 'preserves an earlier pending property checkpoint before one deletion history entry', () => {
			jest.useFakeTimers();
			try {
				const earlier = jest.fn();
				mockEditor._updateLayerSaveTimer = setTimeout( earlier, 300 );
				mockEditor._pendingLayerHistory = earlier;
				controller.deleteSelection( [ 'folder1' ] );
				expect( mockEditor.saveState.mock.calls ).toEqual( [ [ 'Update layer' ] ] );
				expect( mockEditor._updateLayerSaveTimer ).toBeNull();
				expect( mockEditor._pendingLayerHistory ).toBeNull();
				document.querySelector( '.layers-btn-secondary' ).click();
				jest.runAllTimers();
				expect( earlier ).not.toHaveBeenCalled();
				expect( mockEditor.saveState.mock.calls ).toEqual( [ [ 'Update layer' ], [ 'Delete Folder (Keep Layers)' ] ] );
			} finally { jest.useRealTimers(); }
		} );
	} );

	describe( 'ungroupLayer', () => {
		it( 'should call groupManager.ungroup', () => {
			controller.ungroupLayer( 'folder1' );

			expect( mockEditor.groupManager.ungroup ).toHaveBeenCalledWith( 'folder1' );
		} );

		it( 'should show success notification after ungrouping', () => {
			controller.ungroupLayer( 'folder1' );

			expect( mw.notify ).toHaveBeenCalledWith(
				expect.any( String ),
				expect.objectContaining( { type: 'success' } )
			);
		} );

		it( 'should call renderLayerList after ungrouping', () => {
			controller.ungroupLayer( 'folder1' );

			expect( mockCallbacks.renderLayerList ).toHaveBeenCalled();
		} );

		it( 'should call saveState after ungrouping', () => {
			controller.ungroupLayer( 'folder1' );

			expect( mockEditor.saveState ).toHaveBeenCalledWith( 'Ungroup' );
		} );

		it( 'should do nothing when groupId is null', () => {
			controller.ungroupLayer( null );

			expect( mockEditor.groupManager.ungroup ).not.toHaveBeenCalled();
		} );

		it( 'should do nothing when groupId is undefined', () => {
			controller.ungroupLayer( undefined );

			expect( mockEditor.groupManager.ungroup ).not.toHaveBeenCalled();
		} );

		it( 'should do nothing when groupManager is not available', () => {
			mockEditor.groupManager = null;

			expect( () => controller.ungroupLayer( 'folder1' ) ).not.toThrow();
		} );

		it( 'should not show notification or call callbacks when ungroup returns false', () => {
			mockEditor.groupManager.ungroup.mockReturnValue( false );

			controller.ungroupLayer( 'folder1' );

			expect( mw.notify ).not.toHaveBeenCalled();
			expect( mockCallbacks.renderLayerList ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'setChildrenVisibility', () => {
		it( 'should set visibility on all child layers', () => {
			const child1 = mockLayers[ 3 ];
			const child2 = mockLayers[ 4 ];
			mockEditor.getLayerById
				.mockReturnValueOnce( child1 )
				.mockReturnValueOnce( child2 );

			controller.setChildrenVisibility( [ 'layer3', 'layer4' ], false );

			expect( child1.visible ).toBe( false );
			expect( child2.visible ).toBe( false );
		} );

		it( 'should recursively set visibility for nested groups', () => {
			const nestedFolder = {
				id: 'nested',
				type: 'group',
				children: [ 'deep-layer' ],
				visible: true
			};
			const deepLayer = { id: 'deep-layer', type: 'text', visible: true };

			mockEditor.getLayerById
				.mockReturnValueOnce( nestedFolder )
				.mockReturnValueOnce( deepLayer );

			controller.setChildrenVisibility( [ 'nested' ], false );

			expect( nestedFolder.visible ).toBe( false );
			expect( deepLayer.visible ).toBe( false );
		} );

		it( 'should skip non-existent children', () => {
			mockEditor.getLayerById.mockReturnValue( null );

			expect( () => controller.setChildrenVisibility( [ 'nonexistent' ], false ) ).not.toThrow();
		} );
	} );

	describe( 'folder delete dialog', () => {
		beforeEach( () => {
			document.body.innerHTML = '';
		} );

		it( 'should create dialog with three buttons', () => {
			const folder = mockLayers[ 2 ];
			mockEditor.getLayerById.mockReturnValue( folder );

			controller.deleteLayer( 'folder1', jest.fn() );

			const buttons = document.querySelectorAll( '.layers-modal-dialog button' );
			expect( buttons.length ).toBe( 3 );
		} );

		it( 'should close dialog when cancel button clicked', () => {
			const folder = mockLayers[ 2 ];
			mockEditor.getLayerById.mockReturnValue( folder );

			controller.deleteLayer( 'folder1', jest.fn() );

			const cancelBtn = document.querySelector( '.layers-btn:not(.layers-btn-secondary):not(.layers-btn-danger)' );
			cancelBtn.click();

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );

		it( 'should have accessible attributes', () => {
			const folder = mockLayers[ 2 ];
			mockEditor.getLayerById.mockReturnValue( folder );

			controller.deleteLayer( 'folder1', jest.fn() );

			const dialog = document.querySelector( '.layers-modal-dialog' );
			expect( dialog.getAttribute( 'role' ) ).toBe( 'alertdialog' );
			expect( dialog.getAttribute( 'aria-modal' ) ).toBe( 'true' );
			expect( dialog.getAttribute( 'aria-label' ) ).toBe( 'Delete Folder' );
			const description = document.getElementById( dialog.getAttribute( 'aria-describedby' ) );
			expect( description ).toBe( dialog.querySelector( 'p' ) );
			expect( description.textContent ).toBe( 'This folder contains 2 layer(s). What would you like to do?' );
		} );

		it.each( [ 0, 1, 2 ] )( 'cancels safely from option %i and restores the opener', async ( index ) => {
			const Boundary = require( '../../resources/ext.layers.editor/ui/EditorFocusBoundary.js' );
			const editorRoot = document.createElement( 'main' );
			editorRoot.className = 'layers-editor';
			const opener = document.createElement( 'button' );
			editorRoot.appendChild( opener );
			document.body.appendChild( editorRoot );
			jest.spyOn( HTMLElement.prototype, 'getClientRects' ).mockReturnValue( [ {} ] );
			const boundary = new Boundary( editorRoot );
			const globalKey = jest.fn();
			document.addEventListener( 'keydown', globalKey );
			try {
				opener.focus();
				controller.deleteLayer( 'folder1', jest.fn() );
				const buttons = document.querySelectorAll( '.layers-modal-dialog button' );
				expect( document.activeElement ).toBe( buttons[ 2 ] );
				buttons[ index ].focus();
				const escape = new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true, cancelable: true } );
				buttons[ index ].dispatchEvent( escape );
				await Promise.resolve();
				expect( escape.defaultPrevented ).toBe( true );
				expect( globalKey ).not.toHaveBeenCalled();
				expect( document.querySelector( '.layers-modal-dialog, .layers-modal-overlay' ) ).toBeNull();
				expect( document.activeElement ).toBe( opener );
				expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
				expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
				expect( mockEditor.saveState ).not.toHaveBeenCalled();
			} finally {
				document.removeEventListener( 'keydown', globalKey );
				boundary.destroy();
			}
		} );

		it.each( [ { isComposing: true }, { keyCode: 229 } ] )( 'does not cancel during IME composition', options => {
			controller.deleteLayer( 'folder1', jest.fn() );
			const dialog = document.querySelector( '.layers-modal-dialog' );
			const escape = new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true, cancelable: true, ...options } );
			dialog.querySelector( '.layers-btn-danger' ).dispatchEvent( escape );
			expect( escape.defaultPrevented ).toBe( false );
			expect( document.querySelector( '.layers-modal-dialog' ) ).toBe( dialog );
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
			dialog.querySelector( '.layers-btn:not(.layers-btn-secondary):not(.layers-btn-danger)' ).click();
		} );

		it( 'should close dialog when clicking overlay', () => {
			const folder = mockLayers[ 2 ];
			mockEditor.getLayerById.mockReturnValue( folder );

			controller.deleteLayer( 'folder1', jest.fn() );

			const overlay = document.querySelector( '.layers-modal-overlay' );
			overlay.click();

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );
	} );

	describe( 'deleteLayer with locked layer', () => {
		it( 'should show warning and return when deleting a locked layer', () => {
			const lockedLayer = { id: 'locked-layer', type: 'rectangle', locked: true };
			mockEditor.getLayerById.mockReturnValue( lockedLayer );
			mockEditor.layers = [ lockedLayer ];

			controller.deleteLayer( 'locked-layer', jest.fn() );

			expect( mw.notify ).toHaveBeenCalledWith(
				'Cannot modify a locked layer',
				{ type: 'warn' }
			);
			expect( mockEditor.stateManager.update ).not.toHaveBeenCalled();
		} );

		it( 'preserves a child inside a locked folder in mixed selection', () => {
			mockLayers[ 2 ].locked = true;
			selected = [ 'layer1', 'layer3' ];
			controller.deleteSelection( selected );
			expect( mockLayers.map( layer => layer.id ) ).toEqual( [ 'layer2', 'folder1', 'layer3', 'layer4' ] );
			expect( mockLayers[ 1 ].children ).toEqual( [ 'layer3', 'layer4' ] );
		} );

		it( 'permits deletion during healthy draft backup, but refuses an explicit publication or reconciliation', () => {
			const drafts = { pendingDurableWrites: 1, saving: false, checking: false };
			mockEditor.apiManager = { pageOwnedDrafts: drafts };
			controller.deleteSelection( [ 'layer1' ] );
			expect( mockLayers.map( layer => layer.id ) ).toEqual( [ 'layer2', 'folder1', 'layer3', 'layer4' ] );
			drafts.saving = true;
			controller.deleteSelection( [ 'layer2' ] );
			drafts.saving = false;
			drafts.checking = true;
			controller.deleteSelection( [ 'layer2' ] );
			expect( mockLayers.map( layer => layer.id ) ).toEqual( [ 'layer2', 'folder1', 'layer3', 'layer4' ] );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'does not report that nothing was removed if post-commit refresh fails', () => {
			mockEditor.canvasManager.redraw.mockImplementation( () => { throw new Error( 'display' ); } );
			controller.deleteSelection( [ 'layer1' ] );
			expect( mockLayers.some( layer => layer.id === 'layer1' ) ).toBe( false );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
			expect( mw.notify ).not.toHaveBeenCalled();
			expect( mw.log.warn ).toHaveBeenCalled();
		} );

	} );
} );
