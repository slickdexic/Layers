/**
 * Tests for EventManager module
 */

const { EventManager } = ( () => {
	require( '../../resources/ext.layers.editor/EventManager.js' );
	return { EventManager: window.Layers.Core.EventManager };
} )();

describe( 'EventManager', () => {
	let eventManager;
	let mockEditor;

	// Helper function for creating keyboard events
	const createKeyEvent = ( key, options = {} ) => ( {
		key,
		ctrlKey: options.ctrlKey || false,
		metaKey: options.metaKey || false,
		shiftKey: options.shiftKey || false,
		altKey: options.altKey || false,
		target: options.target || document.createElement( 'div' ),
		preventDefault: jest.fn()
	} );

	beforeEach( () => {
		// Create mock editor
		mockEditor = {
			canvasManager: {
				resizeCanvas: jest.fn()
			},
			isDirty: jest.fn( () => false ),
			save: jest.fn(),
			deleteSelected: jest.fn(),
			duplicateSelected: jest.fn(),
			cancel: jest.fn(),
			undo: jest.fn( () => true ),
			redo: jest.fn( () => true ),
			renderLayers: jest.fn(),
			markDirty: jest.fn()
		};

		eventManager = new EventManager( mockEditor );
	} );

	test.each( [ 'dialog', 'alertdialog', 'menu', 'native dialog' ] )( 'leaves %s shortcuts with the active widget', role => {
		const widget = document.createElement( role === 'native dialog' ? 'dialog' : 'div' );
		if ( role !== 'native dialog' ) widget.setAttribute( 'role', role );
		const target = document.createElement( 'button' ); widget.appendChild( target );
		for ( const [ key, options ] of [ [ 'Escape', {} ], [ 'Delete', {} ], [ 's', { ctrlKey: true } ] ] ) {
			eventManager.handleKeyDown( createKeyEvent( key, { ...options, target } ) );
		}
		expect( mockEditor.cancel ).not.toHaveBeenCalled(); expect( mockEditor.deleteSelected ).not.toHaveBeenCalled();
		expect( mockEditor.save ).not.toHaveBeenCalled();
	} );

	afterEach( () => {
		if ( eventManager ) {
			// Clear listeners manually to avoid errors with mock targets
			eventManager.listeners = [];
		}
	} );

	describe( 'constructor', () => {
		it( 'should create EventManager with editor reference', () => {
			expect( eventManager.editor ).toBe( mockEditor );
		} );

		it( 'should initialize listeners array', () => {
			expect( Array.isArray( eventManager.listeners ) ).toBe( true );
		} );

		it( 'should set up global handlers when setupGlobalHandlers is called', () => {
			// setupGlobalHandlers is called by LayersEditor.init(), not constructor
			// to support the stub fallback pattern
			eventManager.setupGlobalHandlers();
			// Should have registered resize, beforeunload, and keydown
			expect( eventManager.listeners.length ).toBeGreaterThanOrEqual( 3 );
		} );

		it( 'should prevent double-registration of global handlers', () => {
			eventManager.setupGlobalHandlers();
			const firstCount = eventManager.listeners.length;
			eventManager.setupGlobalHandlers(); // Call again
			expect( eventManager.listeners.length ).toBe( firstCount );
		} );
	} );

	describe( 'registerListener', () => {
		it( 'should add event listener to target', () => {
			const target = {
				addEventListener: jest.fn()
			};
			const handler = jest.fn();

			eventManager.registerListener( target, 'click', handler, { passive: true } );

			expect( target.addEventListener ).toHaveBeenCalledWith( 'click', handler, { passive: true } );
		} );

		it( 'should track listener for cleanup', () => {
			const target = {
				addEventListener: jest.fn()
			};
			const handler = jest.fn();
			const initialCount = eventManager.listeners.length;

			eventManager.registerListener( target, 'click', handler );

			expect( eventManager.listeners.length ).toBe( initialCount + 1 );
			expect( eventManager.listeners[ eventManager.listeners.length - 1 ] ).toEqual( {
				target,
				type: 'click',
				handler,
				options: undefined
			} );
		} );
	} );

	describe( 'handleResize', () => {
		it( 'should call canvasManager.resizeCanvas', () => {
			eventManager.handleResize();

			expect( mockEditor.canvasManager.resizeCanvas ).toHaveBeenCalled();
		} );

		it( 'should handle missing canvasManager gracefully', () => {
			eventManager.editor.canvasManager = null;

			expect( () => eventManager.handleResize() ).not.toThrow();
		} );

		it( 'should handle missing resizeCanvas method gracefully', () => {
			eventManager.editor.canvasManager = {};

			expect( () => eventManager.handleResize() ).not.toThrow();
		} );
	} );

	describe( 'handleBeforeUnload', () => {
		it( 'should prevent unload when editor is dirty', () => {
			mockEditor.isDirty.mockReturnValue( true );
			const event = {
				preventDefault: jest.fn()
			};

			eventManager.handleBeforeUnload( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( event.returnValue ).toBe( '' );
		} );

		it( 'should not prevent unload when editor is not dirty', () => {
			mockEditor.isDirty.mockReturnValue( false );
			const event = {
				preventDefault: jest.fn()
			};

			eventManager.handleBeforeUnload( event );

			expect( event.preventDefault ).not.toHaveBeenCalled();
		} );

		it( 'should handle missing isDirty method', () => {
			eventManager.editor.isDirty = undefined;
			const event = {
				preventDefault: jest.fn()
			};

			expect( () => eventManager.handleBeforeUnload( event ) ).not.toThrow();
			expect( event.preventDefault ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'isInputElement', () => {
		it( 'should return true for INPUT elements', () => {
			const input = document.createElement( 'input' );
			expect( eventManager.isInputElement( input ) ).toBe( true );
		} );

		it( 'should return true for TEXTAREA elements', () => {
			const textarea = document.createElement( 'textarea' );
			expect( eventManager.isInputElement( textarea ) ).toBe( true );
		} );

		it( 'should return true for SELECT elements', () => {
			const select = document.createElement( 'select' );
			expect( eventManager.isInputElement( select ) ).toBe( true );
		} );

		it( 'should return true for contentEditable elements', () => {
			const div = document.createElement( 'div' );
			div.contentEditable = 'true';
			expect( eventManager.isInputElement( div ) ).toBe( true );
		} );

		it( 'should return true for contentEditable plaintext-only elements', () => {
			const div = document.createElement( 'div' );
			div.contentEditable = 'plaintext-only';
			expect( eventManager.isInputElement( div ) ).toBe( true );
		} );

		it( 'should return true for elements with role=textbox', () => {
			const div = document.createElement( 'div' );
			div.setAttribute( 'role', 'textbox' );
			expect( eventManager.isInputElement( div ) ).toBe( true );
		} );

		it( 'should return true for OOUI text input widgets', () => {
			const container = document.createElement( 'div' );
			container.className = 'oo-ui-textInputWidget';
			const input = document.createElement( 'input' );
			container.appendChild( input );
			document.body.appendChild( container );

			expect( eventManager.isInputElement( input ) ).toBe( true );

			document.body.removeChild( container );
		} );

		it( 'should return false for non-input elements', () => {
			const div = document.createElement( 'div' );
			expect( eventManager.isInputElement( div ) ).toBe( false );
		} );
	} );

	describe( 'handleKeyDown', () => {
		it.each( [ 'checking', 'saving' ] )( 'explains blocked history once while %s without taking text undo', flag => {
			const drafts = { [ flag ]: true };
			mockEditor.apiManager = { pageOwnedDrafts: drafts };
			const original = global.mw;
			const notify = jest.fn();
			global.mw = { ...original, msg: key => key, notify };
			try {
				const typing = createKeyEvent( 'z', { ctrlKey: true, target: document.createElement( 'textarea' ) } );
				eventManager.handleKeyDown( typing );
				expect( typing.preventDefault ).not.toHaveBeenCalled();
				expect( notify ).not.toHaveBeenCalled();
				for ( const event of [
					createKeyEvent( 'z', { ctrlKey: true } ), createKeyEvent( 'y', { ctrlKey: true } ),
					createKeyEvent( 'z', { shiftKey: true, metaKey: true } )
				] ) {
					eventManager.handleKeyDown( event );
					expect( event.preventDefault ).toHaveBeenCalled();
				}
				expect( notify ).toHaveBeenCalledTimes( 1 );
				expect( mockEditor.undo ).not.toHaveBeenCalled();
				expect( mockEditor.redo ).not.toHaveBeenCalled();
				drafts[ flag ] = false;
				eventManager.handleKeyDown( createKeyEvent( 'z', { ctrlKey: true } ) );
				expect( mockEditor.undo ).toHaveBeenCalledTimes( 1 );
			} finally {
				global.mw = original;
			}
		} );

		it( 'should ignore shortcuts in INPUT elements', () => {
			const input = document.createElement( 'input' );
			const event = createKeyEvent( 'Delete', { target: input } );

			eventManager.handleKeyDown( event );

			expect( mockEditor.deleteSelected ).not.toHaveBeenCalled();
		} );

		it( 'should ignore shortcuts in TEXTAREA elements', () => {
			const textarea = document.createElement( 'textarea' );
			const event = createKeyEvent( 's', { ctrlKey: true, target: textarea } );

			eventManager.handleKeyDown( event );

			expect( mockEditor.save ).not.toHaveBeenCalled();
		} );

		it( 'should handle Ctrl+Z for undo', () => {
			const event = createKeyEvent( 'z', { ctrlKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.undo ).toHaveBeenCalled();
		} );

		it( 'should handle Ctrl+Y for redo', () => {
			const event = createKeyEvent( 'y', { ctrlKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.redo ).toHaveBeenCalled();
		} );

		it( 'should handle Ctrl+Shift+Z for redo', () => {
			const event = createKeyEvent( 'z', { ctrlKey: true, shiftKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.redo ).toHaveBeenCalled();
		} );

		it( 'should handle Ctrl+S for save', () => {
			const event = createKeyEvent( 's', { ctrlKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.save ).toHaveBeenCalled();
		} );

		it( 'should handle Delete key', () => {
			const event = createKeyEvent( 'Delete' );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.deleteSelected ).toHaveBeenCalled();
		} );

		it( 'should handle Backspace key', () => {
			const event = createKeyEvent( 'Backspace' );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.deleteSelected ).toHaveBeenCalled();
		} );

		it( 'should handle Ctrl+D for duplicate', () => {
			const event = createKeyEvent( 'd', { ctrlKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.duplicateSelected ).toHaveBeenCalled();
		} );

		it( 'should handle Escape key', () => {
			mockEditor.config = { pageOwned: true };
			const event = createKeyEvent( 'Escape' );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.cancel ).toHaveBeenCalledWith( true );
		} );

		it.each( [ { defaultPrevented: true }, { isComposing: true }, { keyCode: 229 } ] )(
			'leaves consumed or composing events alone (%p)', options => {
				for ( const key of [ 'Delete', 'Backspace', 'Escape' ] ) {
					eventManager.handleKeyDown( { ...createKeyEvent( key ), ...options } );
				}
				expect( mockEditor.deleteSelected ).not.toHaveBeenCalled();
				expect( mockEditor.cancel ).not.toHaveBeenCalled();
			} );

		it( 'does not act on a key from inside an editable descendant', () => {
			const child = document.createElement( 'span' );
			Object.defineProperty( child, 'isContentEditable', { value: true } );
			eventManager.handleKeyDown( createKeyEvent( 'Backspace', { target: child } ) );
			expect( mockEditor.deleteSelected ).not.toHaveBeenCalled();
		} );

		it( 'leaves AltGraph and Alt-modified non-arrow commands alone', () => {
			for ( const [ key, options ] of [ [ 's', { ctrlKey: true } ], [ 'z', { ctrlKey: true } ],
				[ 'd', { ctrlKey: true } ], [ 'Delete', {} ], [ 'Backspace', {} ] ] ) {
				eventManager.handleKeyDown( createKeyEvent( key, { ...options, altKey: true } ) );
				eventManager.handleKeyDown( { ...createKeyEvent( key, options ), getModifierState: name => name === 'AltGraph' } );
			}
			expect( mockEditor.save ).not.toHaveBeenCalled();
			expect( mockEditor.undo ).not.toHaveBeenCalled();
			expect( mockEditor.duplicateSelected ).not.toHaveBeenCalled();
			expect( mockEditor.deleteSelected ).not.toHaveBeenCalled();
		} );

		it( 'should handle metaKey (Mac Cmd) for shortcuts', () => {
			const event = createKeyEvent( 's', { metaKey: true } );

			eventManager.handleKeyDown( event );

			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockEditor.save ).toHaveBeenCalled();
		} );
	} );

	describe( 'handleUndo', () => {
		it( 'should call editor.undo (renderLayers/markDirty are called by restoreState)', () => {
			mockEditor.undo.mockReturnValue( true );

			eventManager.handleUndo();

			expect( mockEditor.undo ).toHaveBeenCalled();
			// Note: renderLayers and markDirty are NOT called here anymore
			// They are called by HistoryManager.restoreState() to avoid double-render
			expect( mockEditor.renderLayers ).not.toHaveBeenCalled();
			expect( mockEditor.markDirty ).not.toHaveBeenCalled();
		} );

		it( 'should call undo regardless of return value', () => {
			mockEditor.undo.mockReturnValue( false );

			eventManager.handleUndo();

			expect( mockEditor.undo ).toHaveBeenCalled();
		} );

		it( 'should handle missing undo method', () => {
			eventManager.editor.undo = undefined;

			expect( () => eventManager.handleUndo() ).not.toThrow();
		} );
	} );

	describe( 'handleRedo', () => {
		it( 'should call editor.redo (renderLayers/markDirty are called by restoreState)', () => {
			mockEditor.redo.mockReturnValue( true );

			eventManager.handleRedo();

			expect( mockEditor.redo ).toHaveBeenCalled();
			// Note: renderLayers and markDirty are NOT called here anymore
			// They are called by HistoryManager.restoreState() to avoid double-render
			expect( mockEditor.renderLayers ).not.toHaveBeenCalled();
			expect( mockEditor.markDirty ).not.toHaveBeenCalled();
		} );

		it( 'should call redo regardless of return value', () => {
			mockEditor.redo.mockReturnValue( false );

			eventManager.handleRedo();

			expect( mockEditor.redo ).toHaveBeenCalled();
		} );

		it( 'should handle missing redo method', () => {
			eventManager.editor.redo = undefined;

			expect( () => eventManager.handleRedo() ).not.toThrow();
		} );
	} );

	describe( 'handleArrowKeyNudge', () => {
		let mockSelectionManager;
		let mockLayer;

		beforeEach( () => {
			mockLayer = { id: 'layer1', x: 100, y: 100, locked: false };
			mockSelectionManager = {
				getSelectedLayers: jest.fn( () => [ mockLayer ] )
			};
			mockEditor.canvasManager.selectionManager = mockSelectionManager;
			mockEditor.stateManager = {};
			mockEditor.historyManager = {
				saveState: jest.fn()
			};
			mockEditor.updateStatusBar = jest.fn();
		} );

		it( 'should return false for non-arrow keys', () => {
			const event = createKeyEvent( 'a' );
			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( false );
			expect( event.preventDefault ).not.toHaveBeenCalled();
		} );

		it( 'should return false when no layers are selected', () => {
			mockSelectionManager.getSelectedLayers.mockReturnValue( [] );
			const event = createKeyEvent( 'ArrowLeft' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( false );
			expect( event.preventDefault ).not.toHaveBeenCalled();
		} );

		it( 'should nudge left by 1px with ArrowLeft', () => {
			const event = createKeyEvent( 'ArrowLeft' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( true );
			expect( event.preventDefault ).toHaveBeenCalled();
			expect( mockLayer.x ).toBe( 99 );
			expect( mockLayer.y ).toBe( 100 );
		} );

		it( 'should nudge right by 1px with ArrowRight', () => {
			const event = createKeyEvent( 'ArrowRight' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( true );
			expect( mockLayer.x ).toBe( 101 );
			expect( mockLayer.y ).toBe( 100 );
		} );

		it( 'should nudge up by 1px with ArrowUp', () => {
			const event = createKeyEvent( 'ArrowUp' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( true );
			expect( mockLayer.x ).toBe( 100 );
			expect( mockLayer.y ).toBe( 99 );
		} );

		it( 'should nudge down by 1px with ArrowDown', () => {
			const event = createKeyEvent( 'ArrowDown' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( true );
			expect( mockLayer.x ).toBe( 100 );
			expect( mockLayer.y ).toBe( 101 );
		} );

		it( 'should nudge by 10px when Shift is held', () => {
			const event = createKeyEvent( 'ArrowRight', { shiftKey: true } );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( true );
			expect( mockLayer.x ).toBe( 110 );
		} );

		it( 'should not nudge locked layers', () => {
			mockLayer.locked = true;
			const event = createKeyEvent( 'ArrowRight' );

			eventManager.handleArrowKeyNudge( event );

			expect( mockLayer.x ).toBe( 100 ); // unchanged
		} );

		it( 'should record history state after nudge', () => {
			const event = createKeyEvent( 'ArrowRight' );

			eventManager.handleArrowKeyNudge( event );

			expect( mockEditor.historyManager.saveState ).toHaveBeenCalledWith( 'nudge' );
		} );

		it( 'should mark editor as dirty and re-render', () => {
			const event = createKeyEvent( 'ArrowRight' );

			eventManager.handleArrowKeyNudge( event );

			expect( mockEditor.markDirty ).toHaveBeenCalled();
			expect( mockEditor.renderLayers ).toHaveBeenCalled();
		} );

		it( 'should update status bar for single layer selection', () => {
			const event = createKeyEvent( 'ArrowRight' );

			eventManager.handleArrowKeyNudge( event );

			expect( mockEditor.updateStatusBar ).toHaveBeenCalled();
		} );

		it( 'should return false when selectionManager is missing', () => {
			mockEditor.canvasManager.selectionManager = null;
			const event = createKeyEvent( 'ArrowLeft' );

			const result = eventManager.handleArrowKeyNudge( event );

			expect( result ).toBe( false );
		} );

		it( 'should handle layers with undefined x/y', () => {
			mockLayer.x = undefined;
			mockLayer.y = undefined;
			const event = createKeyEvent( 'ArrowRight' );

			eventManager.handleArrowKeyNudge( event );

			expect( mockLayer.x ).toBe( 1 );
			expect( mockLayer.y ).toBe( 0 );
		} );
	} );

	describe( 'nudgeSelectedLayers', () => {
		let mockSelectionManager;
		let mockLayers;

		beforeEach( () => {
			mockLayers = [
				{ id: 'layer1', x: 100, y: 100, locked: false },
				{ id: 'layer2', x: 200, y: 200, locked: false }
			];
			mockSelectionManager = {
				getSelectedLayers: jest.fn( () => mockLayers )
			};
			mockEditor.canvasManager.selectionManager = mockSelectionManager;
			mockEditor.stateManager = {};
			mockEditor.historyManager = {
				saveState: jest.fn()
			};
		} );

		it.each( [ 'text', 'rectangle', 'line', 'arrow', 'dimension' ] )(
			'refreshes only the moved %s coordinates without rebuilding Properties', type => {
				const endpoints = [ 'line', 'arrow', 'dimension' ].includes( type );
				const layer = { id: 'one', type, width: 15, rotation: 25,
					...( endpoints ? { x1: 10, y1: 20, x2: 110, y2: 120 } : { x: 10, y: 20 } ) };
				mockSelectionManager.getSelectedLayers.mockReturnValue( [ layer ] );
				mockEditor.stateManager.updateLayer = jest.fn();
				mockEditor.layerPanel = { syncPropertiesFromLayer: jest.fn(), updatePropertiesPanel: jest.fn() };

				eventManager.nudgeSelectedLayers( 10, -1 );

				const moved = endpoints ? { x1: 20, y1: 19, x2: 120, y2: 119 } : { x: 20, y: 19 };
				expect( mockEditor.stateManager.updateLayer ).toHaveBeenCalledWith( 'one', moved );
				expect( mockEditor.layerPanel.syncPropertiesFromLayer ).toHaveBeenCalledWith( moved );
				expect( mockEditor.layerPanel.updatePropertiesPanel ).not.toHaveBeenCalled();
				expect( mockEditor.historyManager.saveState ).toHaveBeenCalledTimes( 1 );
			}
		);

		it( 'does not copy a locked, missing or multiple selection into single-layer controls', () => {
			mockEditor.layerPanel = { syncPropertiesFromLayer: jest.fn() };
			eventManager.nudgeSelectedLayers( 1, 0 );
			mockSelectionManager.getSelectedLayers.mockReturnValueOnce( [] )
				.mockReturnValueOnce( [ { id: 'fixed', locked: true } ] );
			eventManager.nudgeSelectedLayers( 1, 0 );
			eventManager.nudgeSelectedLayers( 1, 0 );
			expect( mockEditor.layerPanel.syncPropertiesFromLayer ).not.toHaveBeenCalled();
		} );

		it( 'should nudge multiple layers', () => {
			eventManager.nudgeSelectedLayers( 5, -3 );

			expect( mockLayers[ 0 ].x ).toBe( 105 );
			expect( mockLayers[ 0 ].y ).toBe( 97 );
			expect( mockLayers[ 1 ].x ).toBe( 205 );
			expect( mockLayers[ 1 ].y ).toBe( 197 );
		} );

		it( 'should skip locked layers', () => {
			mockLayers[ 1 ].locked = true;

			eventManager.nudgeSelectedLayers( 10, 10 );

			expect( mockLayers[ 0 ].x ).toBe( 110 );
			expect( mockLayers[ 1 ].x ).toBe( 200 ); // unchanged
		} );

		it( 'should nudge dimension layers using x1/y1/x2/y2', () => {
			const dimLayer = { id: 'dim1', type: 'dimension', x1: 10, y1: 20, x2: 110, y2: 120, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ dimLayer ] );

			eventManager.nudgeSelectedLayers( 5, -3 );

			expect( dimLayer.x1 ).toBe( 15 );
			expect( dimLayer.y1 ).toBe( 17 );
			expect( dimLayer.x2 ).toBe( 115 );
			expect( dimLayer.y2 ).toBe( 117 );
			// x/y should NOT be modified
			expect( dimLayer.x ).toBeUndefined();
			expect( dimLayer.y ).toBeUndefined();
		} );

		it( 'should nudge line layers using x1/y1/x2/y2', () => {
			const lineLayer = { id: 'line1', type: 'line', x1: 0, y1: 0, x2: 50, y2: 50, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ lineLayer ] );

			eventManager.nudgeSelectedLayers( 10, 10 );

			expect( lineLayer.x1 ).toBe( 10 );
			expect( lineLayer.y1 ).toBe( 10 );
			expect( lineLayer.x2 ).toBe( 60 );
			expect( lineLayer.y2 ).toBe( 60 );
		} );

		it( 'should nudge arrow layers using x1/y1/x2/y2', () => {
			const arrowLayer = { id: 'arrow1', type: 'arrow', x1: 5, y1: 5, x2: 55, y2: 55, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ arrowLayer ] );

			eventManager.nudgeSelectedLayers( -5, 0 );

			expect( arrowLayer.x1 ).toBe( 0 );
			expect( arrowLayer.y1 ).toBe( 5 );
			expect( arrowLayer.x2 ).toBe( 50 );
			expect( arrowLayer.y2 ).toBe( 55 );
		} );

		it( 'should handle missing stateManager gracefully', () => {
			mockEditor.stateManager = null;

			expect( () => eventManager.nudgeSelectedLayers( 5, 5 ) ).not.toThrow();
		} );

		it( 'should handle missing historyManager gracefully', () => {
			mockEditor.historyManager = null;

			expect( () => eventManager.nudgeSelectedLayers( 5, 5 ) ).not.toThrow();
		} );
	} );

	describe( 'destroy', () => {
		it( 'should remove all registered listeners', () => {
			const mockTarget = {
				addEventListener: jest.fn(),
				removeEventListener: jest.fn()
			};

			eventManager.registerListener( mockTarget, 'click', jest.fn() );
			eventManager.registerListener( mockTarget, 'mousemove', jest.fn() );

			eventManager.destroy();

			expect( mockTarget.removeEventListener ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'should clear listeners array', () => {
			eventManager.destroy();

			expect( eventManager.listeners ).toEqual( [] );
		} );
	} );


	describe( 'keyboard transforms', () => {
		let mockSelectionManager;
		let mockLayer;
		let updates;

		beforeEach( () => {
			updates = [];
			mockLayer = { id: 'layer1', x: 100, y: 100, width: 50, height: 40, rotation: 0, locked: false };
			mockSelectionManager = {
				getSelectedLayers: jest.fn( () => [ mockLayer ] )
			};
			mockEditor.canvasManager.selectionManager = mockSelectionManager;
			mockEditor.stateManager = {
				updateLayer: jest.fn( ( id, u ) => {
					updates.push( u );
					Object.assign( mockLayer, u );
				} ),
				moveLayerUp: jest.fn(),
				moveLayerDown: jest.fn()
			};
			mockEditor.historyManager = { saveState: jest.fn() };
			mockEditor.updateStatusBar = jest.fn();
		} );

		const key = ( k, mods ) => createKeyEvent( k, mods );

		it( 'resizes width with Ctrl+arrow instead of nudging', () => {
			const e = key( 'ArrowRight', { ctrlKey: true } );
			expect( eventManager.handleArrowKeyNudge( e ) ).toBe( true );
			expect( e.preventDefault ).toHaveBeenCalled();
			expect( mockLayer.width ).toBe( 51 );
			expect( mockLayer.x ).toBe( 100 );
		} );

		it( 'resizes height with Ctrl+vertical arrow, 10px with Shift', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowDown', { ctrlKey: true, shiftKey: true } ) );
			expect( mockLayer.height ).toBe( 50 );
		} );

		it( 'never resizes below 1px', () => {
			mockLayer.width = 1;
			eventManager.handleArrowKeyNudge( key( 'ArrowLeft', { ctrlKey: true, shiftKey: true } ) );
			expect( mockLayer.width ).toBe( 1 );
		} );

		it( 'resizes an ellipse on its radii', () => {
			mockLayer = { id: 'e1', radiusX: 20, radiusY: 10, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ mockLayer ] );
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockLayer.radiusX ).toBe( 21 );
			eventManager.handleArrowKeyNudge( key( 'ArrowDown', { ctrlKey: true } ) );
			expect( mockLayer.radiusY ).toBe( 11 );
		} );

		it( 'resizes a line by moving its end point', () => {
			mockLayer = { id: 'l1', type: 'line', x1: 0, y1: 0, x2: 10, y2: 10, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ mockLayer ] );
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockLayer.x2 ).toBe( 11 );
			expect( mockLayer.x1 ).toBe( 0 );
		} );

		it( 'resizes plain text by font size', () => {
			mockLayer = { id: 't1', type: 'text', fontSize: 16, locked: false };
			mockSelectionManager.getSelectedLayers.mockReturnValue( [ mockLayer ] );
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockLayer.fontSize ).toBe( 17 );
		} );

		it( 'rotates with Alt+horizontal arrow, 15 degrees with Shift', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { altKey: true, shiftKey: true } ) );
			expect( mockLayer.rotation ).toBe( 15 );
			eventManager.handleArrowKeyNudge( key( 'ArrowLeft', { altKey: true } ) );
			expect( mockLayer.rotation ).toBe( 14 );
		} );

		it( 'wraps rotation into 0-359 rather than going negative', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowLeft', { altKey: true } ) );
			expect( mockLayer.rotation ).toBe( 359 );
		} );

		it( 'restacks with Alt+vertical arrow', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowUp', { altKey: true } ) );
			expect( mockEditor.stateManager.moveLayerUp ).toHaveBeenCalledWith( 'layer1' );
			eventManager.handleArrowKeyNudge( key( 'ArrowDown', { altKey: true } ) );
			expect( mockEditor.stateManager.moveLayerDown ).toHaveBeenCalledWith( 'layer1' );
		} );

		it( 'leaves locked layers alone', () => {
			mockLayer.locked = true;
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockLayer.width ).toBe( 50 );
			expect( mockEditor.historyManager.saveState ).not.toHaveBeenCalled();
		} );

		it( 'records one history entry per transform', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockEditor.historyManager.saveState ).toHaveBeenCalledWith( 'resize' );
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { altKey: true } ) );
			expect( mockEditor.historyManager.saveState ).toHaveBeenCalledWith( 'rotate' );
		} );

		it( 'marks the editor dirty so the change can be saved', () => {
			eventManager.handleArrowKeyNudge( key( 'ArrowRight', { ctrlKey: true } ) );
			expect( mockEditor.markDirty ).toHaveBeenCalled();
		} );
	} );

	describe( 'module exports', () => {
		it( 'should export EventManager to window.Layers.Core', () => {
			expect( window.Layers.Core.EventManager ).toBe( EventManager );
		} );
	} );
} );
