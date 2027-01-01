/**
 * Tests for LayerListRenderer
 */

const mockIconFactory = {
	createEyeIcon: jest.fn( ( visible ) => {
		const span = document.createElement( 'span' );
		span.className = visible ? 'eye-open' : 'eye-closed';
		return span;
	} ),
	createLockIcon: jest.fn( ( locked ) => {
		const span = document.createElement( 'span' );
		span.className = locked ? 'locked' : 'unlocked';
		return span;
	} ),
	createDeleteIcon: jest.fn( () => {
		const span = document.createElement( 'span' );
		span.className = 'delete-icon';
		return span;
	} )
};

// Set up window.Layers namespace before requiring the module
window.Layers = window.Layers || {};
window.Layers.UI = window.Layers.UI || {};
window.Layers.UI.IconFactory = mockIconFactory;
window.Layers.UI.updateLayerItemAccessibility = require('../../resources/ext.layers.editor/ui/LayerItemAccessibility.js');
window.IconFactory = mockIconFactory;
window.LayersConstants = {
	LAYER_TYPES: {
		TEXT: 'text',
		RECTANGLE: 'rectangle',
		CIRCLE: 'circle',
		ELLIPSE: 'ellipse',
		POLYGON: 'polygon',
		STAR: 'star',
		ARROW: 'arrow',
		LINE: 'line',
		PATH: 'path'
	}
};

// Load via require() so Jest instruments the code for coverage tracking
const LayerListRenderer = require( '../../resources/ext.layers.editor/ui/LayerListRenderer.js' );

describe( 'LayerListRenderer', () => {
	let renderer;
	let mockLayerList;
	let mockMsg;
	let mockGetSelectedLayerId;
	let mockGetSelectedLayerIds;
	let mockGetLayers;
	let mockOnMoveLayer;

	beforeEach( () => {
		// Create a real DOM element for the layer list
		mockLayerList = document.createElement( 'div' );
		mockLayerList.className = 'layers-list';

		mockMsg = jest.fn( ( key, fallback ) => fallback || key );
		mockGetSelectedLayerId = jest.fn( () => null );
		mockGetSelectedLayerIds = jest.fn( () => [] );
		mockGetLayers = jest.fn( () => [] );
		mockOnMoveLayer = jest.fn();

		// Reset IconFactory mocks
		mockIconFactory.createEyeIcon.mockClear();
		mockIconFactory.createLockIcon.mockClear();
		mockIconFactory.createDeleteIcon.mockClear();
	} );

	describe( 'constructor', () => {
		test( 'should initialize with config', () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg,
				getSelectedLayerId: mockGetSelectedLayerId,
				getSelectedLayerIds: mockGetSelectedLayerIds,
				getLayers: mockGetLayers,
				onMoveLayer: mockOnMoveLayer
			} );

			expect( renderer.layerList ).toBe( mockLayerList );
			expect( renderer.msg ).toBe( mockMsg );
		} );

		test( 'should use default functions when not provided', () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList
			} );

			expect( typeof renderer.msg ).toBe( 'function' );
			expect( typeof renderer.getSelectedLayerId ).toBe( 'function' );
			expect( typeof renderer.getLayers ).toBe( 'function' );
			expect( renderer.getSelectedLayerId() ).toBeNull();
			expect( renderer.getLayers() ).toEqual( [] );
		} );
	} );

	describe( 'scroll container for virtual keyboard navigation', () => {
		const VirtualLayerList = require( '../../resources/ext.layers.editor/ui/VirtualLayerList.js' );
		const LayerItemEvents = require( '../../resources/ext.layers.editor/panel/LayerItemEvents.js' );
		let panel, items, previousVirtualList;

		beforeEach( () => {
			previousVirtualList = window.Layers.UI.VirtualLayerList;
			window.Layers.UI.VirtualLayerList = VirtualLayerList;
			// editor-fixed.css gives both the panel and the inner, bounded list
			// vertical overflow. Only the inner list scrolls through the rows.
			panel = document.createElement( 'div' );
			panel.style.overflowY = 'auto';
			const inner = document.createElement( 'div' );
			mockLayerList.style.overflowY = 'auto';
			mockLayerList.style.maxHeight = '200px';
			Object.defineProperty( panel, 'clientHeight', { value: 620 } );
			Object.defineProperty( mockLayerList, 'clientHeight', { value: 200 } );
			inner.appendChild( mockLayerList );
			panel.appendChild( inner );
			document.body.appendChild( panel );
		} );

		afterEach( () => {
			items?.destroy(); items = null;
			renderer?._virtualList?.destroy();
			panel.remove();
			window.Layers.UI.VirtualLayerList = previousVirtualList;
		} );

		test( 'finds the inner list and reveals 100-layer keyboard End/Home targets', () => {
			mockGetLayers.mockReturnValue( Array.from( { length: 100 }, ( _, index ) => ( {
				id: 'layer-' + index, type: 'rectangle'
			} ) ) );
			renderer = new LayerListRenderer( { layerList: mockLayerList, getLayers: mockGetLayers } );
			expect( renderer._virtualList.container ).toBe( mockLayerList );
			renderer.render();
			items = new LayerItemEvents( { layerList: mockLayerList, getLayers: mockGetLayers,
				revealLayerRow: id => renderer.findLayerRow( id, true ) } );
			const first = mockLayerList.querySelector( '[data-layer-id="layer-0"] .layer-name' );
			first.focus();
			first.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'End', bubbles: true, cancelable: true } ) );
			expect( document.activeElement.closest( '.layer-item' ).dataset.layerId ).toBe( 'layer-99' );
			expect( mockLayerList.scrollTop ).toBeGreaterThan( 0 );
			expect( panel.scrollTop ).toBe( 0 );
			expect( mockLayerList.querySelectorAll( '.layer-item' ).length ).toBeLessThan( 100 );
			document.activeElement.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Home', bubbles: true, cancelable: true } ) );
			expect( document.activeElement.closest( '.layer-item' ).dataset.layerId ).toBe( 'layer-0' );
			expect( mockLayerList.scrollTop ).toBe( 0 );
			expect( mockLayerList.querySelectorAll( '.layer-item' ).length ).toBeLessThan( 100 );
		} );

		test( 'keeps a supplied scroll container and still finds an overflow ancestor for a non-scrolling list', () => {
			renderer = new LayerListRenderer( { layerList: mockLayerList, scrollContainer: panel } );
			expect( renderer._virtualList.container ).toBe( panel );
			renderer._virtualList.destroy();
			mockLayerList.style.overflowY = 'visible';
			renderer = new LayerListRenderer( { layerList: mockLayerList } );
			expect( renderer._virtualList.container ).toBe( panel );
		} );
	} );

	describe( 'reused folder disclosure', () => {
		test.each( [
			[ 'normal list', false, false ],
			[ 'virtualized list', true, false ],
			[ 'filter match', false, true ]
		] )( 'synchronizes controls and icons in a %s', ( _description, virtual, filtered ) => {
			const previousFactory = window.Layers.UI.IconFactory;
			const previousLegacyFactory = window.IconFactory;
			const previousVirtualList = window.Layers.UI.VirtualLayerList;
			const actualIcons = require( '../../resources/ext.layers.editor/ui/IconFactory.js' );
			window.Layers.UI.IconFactory = previousFactory;
			window.IconFactory = previousLegacyFactory;
			mockIconFactory.createExpandIcon = actualIcons.createExpandIcon;
			mockIconFactory.createFolderIcon = actualIcons.createFolderIcon;
			const GroupManager = require( '../../resources/ext.layers.editor/GroupManager.js' );
			const LayerItemEvents = require( '../../resources/ext.layers.editor/panel/LayerItemEvents.js' );
			let model = [
				{ id: 'folder', type: 'group', name: 'Folder', children: [ 'child' ], expanded: true },
				{ id: 'child', type: 'rectangle', parentGroup: 'folder' }
			];
			if ( virtual ) {
				window.Layers.UI.VirtualLayerList = require( '../../resources/ext.layers.editor/ui/VirtualLayerList.js' );
				mockLayerList.style.overflowY = 'auto';
				Object.defineProperty( mockLayerList, 'clientHeight', { value: 240 } );
				model = model.concat( Array.from( { length: 40 }, ( _, index ) => ( { id: 'other-' + index, type: 'rectangle' } ) ) );
			}
			document.body.appendChild( mockLayerList );
			let events;
			const groupManager = new GroupManager( { editor: { stateManager: {
				get: () => model,
				set: ( key, value ) => {
					model = value;
					renderer.render();
				}
			} } } );
			mockGetLayers.mockImplementation( () => model[ 0 ].expanded === false && !filtered ?
				model.filter( layer => layer.id !== 'child' ) : model );
			try {
				renderer = new LayerListRenderer( {
					layerList: mockLayerList, msg: mockMsg, getLayers: mockGetLayers,
					getSelectedLayerIds: () => [ 'folder' ]
				} );
				events = new LayerItemEvents( {
					layerList: mockLayerList, getLayers: () => model, getVisibleLayers: mockGetLayers,
					callbacks: { onToggleGroupExpand: id => groupManager.toggleExpanded( id ) }
				} );
				renderer.render();
				const row = renderer.findLayerRow( 'folder' );
				const toggle = row.querySelector( '.layer-expand-toggle' );
				const grabArea = row.querySelector( '.layer-grab-area' );
				const expandedTriangle = actualIcons.createExpandIcon( true ).querySelector( 'path' ).getAttribute( 'd' );
				const collapsedTriangle = actualIcons.createExpandIcon( false ).querySelector( 'path' ).getAttribute( 'd' );
				toggle.focus();
				expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
				expect( toggle.title ).toBe( 'Collapse folder' );
				expect( toggle.querySelector( 'path' ).getAttribute( 'd' ) ).toBe( expandedTriangle );
				expect( grabArea.querySelectorAll( 'path' ) ).toHaveLength( 2 );
				toggle.click();
				expect( model[ 0 ].expanded ).toBe( false );
				expect( !!renderer.findLayerRow( 'child' ) ).toBe( filtered );
				expect( renderer.findLayerRow( 'folder' ) ).toBe( row );
				expect( row.querySelector( '.layer-expand-toggle' ) ).toBe( toggle );
				expect( row.querySelector( '.layer-grab-area' ) ).toBe( grabArea );
				expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'false' );
				expect( toggle.getAttribute( 'aria-label' ) ).toBe( 'Expand group - Folder' );
				expect( toggle.title ).toBe( 'Expand folder' );
				expect( toggle.querySelector( 'path' ).getAttribute( 'd' ) ).toBe( collapsedTriangle );
				expect( grabArea.querySelectorAll( 'path' ) ).toHaveLength( 1 );
				expect( document.activeElement ).toBe( toggle );
				expect( row.classList.contains( 'selected' ) ).toBe( true );
				const unchangedTriangle = toggle.firstChild;
				const unchangedFolder = grabArea.firstChild;
				renderer.render();
				expect( toggle.firstChild ).toBe( unchangedTriangle );
				expect( grabArea.firstChild ).toBe( unchangedFolder );
				toggle.click();
				expect( model[ 0 ].expanded ).toBe( true );
				expect( renderer.findLayerRow( 'child' ) ).toBeTruthy();
				expect( renderer.findLayerRow( 'folder' ) ).toBe( row );
				expect( row.querySelector( '.layer-expand-toggle' ) ).toBe( toggle );
				expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
				expect( toggle.getAttribute( 'aria-label' ) ).toBe( 'Collapse group - Folder' );
				expect( toggle.title ).toBe( 'Collapse folder' );
				expect( toggle.querySelector( 'path' ).getAttribute( 'd' ) ).toBe( expandedTriangle );
				expect( grabArea.querySelectorAll( 'path' ) ).toHaveLength( 2 );
				expect( document.activeElement ).toBe( toggle );
			} finally {
				events?.destroy();
				renderer?._virtualList?.destroy();
				groupManager.destroy();
				mockLayerList.remove();
				delete mockIconFactory.createExpandIcon;
				delete mockIconFactory.createFolderIcon;
				window.Layers.UI.VirtualLayerList = previousVirtualList;
			}
		} );
	} );

	describe( 'render', () => {
		beforeEach( () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg,
				getSelectedLayerId: mockGetSelectedLayerId,
				getSelectedLayerIds: mockGetSelectedLayerIds,
				getLayers: mockGetLayers,
				onMoveLayer: mockOnMoveLayer
			} );
		} );

		test( 'should render empty message when no layers', () => {
			mockGetLayers.mockReturnValue( [] );
			renderer.render();

			const emptyMsg = mockLayerList.querySelector( '.layers-empty' );
			expect( emptyMsg ).not.toBeNull();
			expect( emptyMsg.textContent ).toBe( 'No layers yet. Choose a tool to begin.' );
		} );

		test( 'should render layer items for each layer', () => {
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text', text: 'Hello' },
				{ id: 'layer_2', type: 'rectangle' }
			] );
			renderer.render();

			const items = mockLayerList.querySelectorAll( '.layer-item' );
			expect( items.length ).toBe( 2 );
			expect( items[ 0 ].dataset.layerId ).toBe( 'layer_1' );
			expect( items[ 1 ].dataset.layerId ).toBe( 'layer_2' );
		} );

		test( 'should remove empty message when layers are added', () => {
			// First render with no layers
			mockGetLayers.mockReturnValue( [] );
			renderer.render();

			// Then render with layers
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text', text: 'Hello' }
			] );
			renderer.render();

			const emptyMsg = mockLayerList.querySelector( '.layers-empty' );
			expect( emptyMsg ).toBeNull();
		} );

		test( 'should handle null layerList gracefully', () => {
			renderer = new LayerListRenderer( {
				layerList: null,
				getLayers: mockGetLayers
			} );
			mockGetLayers.mockReturnValue( [ { id: 'layer_1', type: 'text' } ] );

			// Should not throw
			expect( () => renderer.render() ).not.toThrow();
		} );

		test( 'should mark selected layer', () => {
			mockGetSelectedLayerId.mockReturnValue( 'layer_2' );
			mockGetSelectedLayerIds.mockReturnValue( [ 'layer_2' ] );
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text' },
				{ id: 'layer_2', type: 'rectangle' }
			] );
			renderer.render();

			const item1 = mockLayerList.querySelector( '[data-layer-id="layer_1"]' );
			const item2 = mockLayerList.querySelector( '[data-layer-id="layer_2"]' );

			expect( item1.classList.contains( 'selected' ) ).toBe( false );
			expect( item2.classList.contains( 'selected' ) ).toBe( true );
		} );

		test( 'should mark multiple selected layers', () => {
			mockGetSelectedLayerId.mockReturnValue( 'layer_3' );
			mockGetSelectedLayerIds.mockReturnValue( [ 'layer_1', 'layer_3' ] );
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text' },
				{ id: 'layer_2', type: 'rectangle' },
				{ id: 'layer_3', type: 'circle' }
			] );
			renderer.render();

			const item1 = mockLayerList.querySelector( '[data-layer-id="layer_1"]' );
			const item2 = mockLayerList.querySelector( '[data-layer-id="layer_2"]' );
			const item3 = mockLayerList.querySelector( '[data-layer-id="layer_3"]' );

			expect( item1.classList.contains( 'selected' ) ).toBe( true );
			expect( item2.classList.contains( 'selected' ) ).toBe( false );
			expect( item3.classList.contains( 'selected' ) ).toBe( true );
		} );

		test( 'should remove items no longer in layer list', () => {
			// First render with two layers
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text' },
				{ id: 'layer_2', type: 'rectangle' }
			] );
			renderer.render();

			// Then render with only one layer
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text' }
			] );
			renderer.render();

			const items = mockLayerList.querySelectorAll( '.layer-item' );
			expect( items.length ).toBe( 1 );
			expect( items[ 0 ].dataset.layerId ).toBe( 'layer_1' );
		} );

		test( 'should maintain layer order', () => {
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_1', type: 'text' },
				{ id: 'layer_2', type: 'rectangle' },
				{ id: 'layer_3', type: 'circle' }
			] );
			renderer.render();

			// Change order
			mockGetLayers.mockReturnValue( [
				{ id: 'layer_3', type: 'circle' },
				{ id: 'layer_1', type: 'text' },
				{ id: 'layer_2', type: 'rectangle' }
			] );
			renderer.render();

			const items = mockLayerList.querySelectorAll( '.layer-item' );
			expect( items[ 0 ].dataset.layerId ).toBe( 'layer_3' );
			expect( items[ 1 ].dataset.layerId ).toBe( 'layer_1' );
			expect( items[ 2 ].dataset.layerId ).toBe( 'layer_2' );
		} );
	} );

	describe( 'createLayerItem', () => {
		beforeEach( () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg,
				getSelectedLayerId: mockGetSelectedLayerId,
				getSelectedLayerIds: mockGetSelectedLayerIds,
				getLayers: mockGetLayers,
				onMoveLayer: mockOnMoveLayer
			} );
		} );

		test( 'should create layer item with all required elements', () => {
			const layer = { id: 'layer_1', type: 'text', text: 'Hello' };
			const item = renderer.createLayerItem( layer, 0 );

			expect( item.className ).toBe( 'layer-item' );
			expect( item.dataset.layerId ).toBe( 'layer_1' );
			expect( item.dataset.index ).toBe( '0' );
			expect( item.draggable ).toBe( true );

			expect( item.querySelector( '.layer-grab-area' ) ).not.toBeNull();
			expect( item.querySelector( '.layer-visibility' ) ).not.toBeNull();
			expect( item.querySelector( '.layer-name' ) ).not.toBeNull();
			expect( item.querySelector( '.layer-lock' ) ).not.toBeNull();
			expect( item.querySelector( '.layer-delete' ) ).not.toBeNull();
		} );

		test( 'should set ARIA attributes', () => {
			const layer = { id: 'layer_1', type: 'text', text: 'Hello', name: 'My Layer' };
			const item = renderer.createLayerItem( layer, 0 );

			expect( item.getAttribute( 'role' ) ).toBe( 'listitem' );
			expect( item.getAttribute( 'aria-label' ) ).toBe( 'My Layer' );
		} );

		test( 'should mark selected item', () => {
			mockGetSelectedLayerId.mockReturnValue( 'layer_1' );
			mockGetSelectedLayerIds.mockReturnValue( [ 'layer_1' ] );
			const layer = { id: 'layer_1', type: 'text' };
			const item = renderer.createLayerItem( layer, 0 );

			expect( item.classList.contains( 'selected' ) ).toBe( true );
			expect( item.querySelector( '.layer-grab-area' ).getAttribute( 'aria-pressed' ) ).toBe( 'true' );
		} );

		test( 'should use layer name when provided', () => {
			const layer = { id: 'layer_1', type: 'text', name: 'Custom Name' };
			const item = renderer.createLayerItem( layer, 0 );

			const nameEl = item.querySelector( '.layer-name' );
			expect( nameEl.textContent ).toBe( 'Custom Name' );
		} );

		// NOTE: Keyboard layer reordering is now handled via event delegation in LayerItemEvents.
		// Arrow key events on .layer-grab-area elements trigger onMoveLayer callback via delegation.
		// These tests verify the grab area structure - event handling tests are in LayerItemEvents.test.js.

		test( 'should create grab area with correct class for event delegation', () => {
			const layer = { id: 'layer_1', type: 'text' };
			const item = renderer.createLayerItem( layer, 0 );
			const grabArea = item.querySelector( '.layer-grab-area' );

			expect( grabArea ).not.toBeNull();
			expect( grabArea.className ).toBe( 'layer-grab-area' );
			expect( grabArea.getAttribute( 'tabindex' ) ).toBe( '0' );
		} );

		test( 'should create grab area with ARIA attributes for accessibility', () => {
			const layer = { id: 'layer_1', type: 'text', name: 'Test Layer' };
			const item = renderer.createLayerItem( layer, 0 );
			const grabArea = item.querySelector( '.layer-grab-area' );

			expect( grabArea.getAttribute( 'role' ) ).toBe( 'button' );
			expect( grabArea.getAttribute( 'aria-label' ) ).toContain( 'Test Layer' );
		} );
	} );

	describe( 'updateLayerItem', () => {
		beforeEach( () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg,
				getSelectedLayerId: mockGetSelectedLayerId,
				getSelectedLayerIds: mockGetSelectedLayerIds,
				getLayers: mockGetLayers
			} );
		} );

		test( 'should update layer attributes', () => {
			const layer = { id: 'layer_1', type: 'text' };
			const item = renderer.createLayerItem( layer, 0 );

			const updatedLayer = { id: 'layer_1', type: 'text', name: 'Updated Name' };
			renderer.updateLayerItem( item, updatedLayer, 1 );

			expect( item.dataset.index ).toBe( '1' );
			expect( item.getAttribute( 'aria-label' ) ).toBe( 'Updated Name' );
		} );

		test( 'should update selection state', () => {
			const layer = { id: 'layer_1', type: 'text' };
			const item = renderer.createLayerItem( layer, 0 );

			expect( item.classList.contains( 'selected' ) ).toBe( false );

			// Simulate selection change
			mockGetSelectedLayerId.mockReturnValue( 'layer_1' );
			mockGetSelectedLayerIds.mockReturnValue( [ 'layer_1' ] );
			renderer.updateLayerItem( item, layer, 0 );

			expect( item.classList.contains( 'selected' ) ).toBe( true );
		} );

		test( 'should update visibility icon', () => {
			const layer = { id: 'layer_1', type: 'text', visible: true };
			const item = renderer.createLayerItem( layer, 0 );

			mockIconFactory.createEyeIcon.mockClear();

			const updatedLayer = { id: 'layer_1', type: 'text', visible: false };
			renderer.updateLayerItem( item, updatedLayer, 0 );

			expect( mockIconFactory.createEyeIcon ).toHaveBeenCalledWith( false );
		} );

		test( 'should update lock icon', () => {
			const layer = { id: 'layer_1', type: 'text', locked: false };
			const item = renderer.createLayerItem( layer, 0 );

			mockIconFactory.createLockIcon.mockClear();

			const updatedLayer = { id: 'layer_1', type: 'text', locked: true };
			renderer.updateLayerItem( item, updatedLayer, 0 );

			expect( mockIconFactory.createLockIcon ).toHaveBeenCalledWith( true );
		} );

		test( 'should check activeElement before updating name', () => {
			// This tests the code path exists - JSDOM doesn't fully support contentEditable focus
			const layer = { id: 'layer_1', type: 'text', name: 'Original' };
			const item = renderer.createLayerItem( layer, 0 );
			const nameEl = item.querySelector( '.layer-name' );

			// When element doesn't have focus, name should update
			const updatedLayer = { id: 'layer_1', type: 'text', name: 'New Name' };
			renderer.updateLayerItem( item, updatedLayer, 0 );

			expect( nameEl.textContent ).toBe( 'New Name' );
		} );
	} );

	describe( 'getDefaultLayerName', () => {
		beforeEach( () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg
			} );
		} );

		test( 'should return type-based name for rectangle', () => {
			const result = renderer.getDefaultLayerName( { type: 'rectangle' } );
			expect( result ).toBe( 'Rectangle' );
		} );

		test( 'should return type-based name for circle', () => {
			const result = renderer.getDefaultLayerName( { type: 'circle' } );
			expect( result ).toBe( 'Circle' );
		} );

		test( 'should return type-based name for ellipse', () => {
			const result = renderer.getDefaultLayerName( { type: 'ellipse' } );
			expect( result ).toBe( 'Ellipse' );
		} );

		test( 'should return text preview for text layers', () => {
			const result = renderer.getDefaultLayerName( { type: 'text', text: 'Hello World' } );
			expect( result ).toBe( 'Text: Hello World' );
		} );

		test( 'should truncate long text to 20 characters', () => {
			const result = renderer.getDefaultLayerName( { type: 'text', text: 'This is a very long text that should be truncated' } );
			// slice(0, 20) gives exactly 20 characters from the text
			expect( result ).toBe( 'Text: This is a very long ' );
		} );

		test( 'should handle text layer without text', () => {
			const result = renderer.getDefaultLayerName( { type: 'text' } );
			expect( result ).toBe( 'Text: Empty' );
		} );

		test( 'should return Layer for unknown types', () => {
			const result = renderer.getDefaultLayerName( { type: 'unknown' } );
			expect( result ).toBe( 'Layer' );
		} );

		test( 'should handle all standard layer types', () => {
			const types = {
				rectangle: 'Rectangle',
				circle: 'Circle',
				ellipse: 'Ellipse',
				polygon: 'Polygon',
				star: 'Star',
				arrow: 'Arrow',
				line: 'Line',
				path: 'Freehand layer'
			};

			for ( const [ type, expected ] of Object.entries( types ) ) {
				const result = renderer.getDefaultLayerName( { type } );
				expect( result ).toBe( expected );
			}
		} );
	} );

	describe( 'icon creation methods', () => {
		beforeEach( () => {
			renderer = new LayerListRenderer( {
				layerList: mockLayerList,
				msg: mockMsg
			} );
		} );

		test( '_createEyeIcon should delegate to IconFactory', () => {
			renderer._createEyeIcon( true );
			expect( mockIconFactory.createEyeIcon ).toHaveBeenCalledWith( true );
		} );

		test( '_createLockIcon should delegate to IconFactory', () => {
			renderer._createLockIcon( true );
			expect( mockIconFactory.createLockIcon ).toHaveBeenCalledWith( true );
		} );

		test( '_createDeleteIcon should delegate to IconFactory', () => {
			renderer._createDeleteIcon();
			expect( mockIconFactory.createDeleteIcon ).toHaveBeenCalled();
		} );
	} );
} );
