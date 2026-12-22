/**
 * @jest-environment jsdom
 */

const HistoryManager = require( '../../resources/ext.layers.editor/HistoryManager.js' );
const ClipboardController = require( '../../resources/ext.layers.editor/canvas/ClipboardController.js' );
const ImportExportManager = require( '../../resources/ext.layers.editor/ImportExportManager.js' );

describe.each( [ 'direct', 'StateManager' ] )( 'Transfer history with %s layers', ( mode ) => {
	let editor, canvas, history, clipboard, importer;
	const original = [ { id: 'one', type: 'rectangle', x: 20, y: 20, link: 'Valve' } ];

	beforeEach( () => {
		let id = 0;
		editor = {
			layers: JSON.parse( JSON.stringify( original ) ),
			getLayerById: key => editor.layers.find( layer => layer.id === key ),
			generateLayerId: () => 'copy' + ++id,
			saveState: action => history.saveState( action ),
			markDirty: jest.fn()
		};
		if ( mode === 'StateManager' ) {
			editor.stateManager = {
				get: key => editor[ key ],
				getLayers: () => editor.layers,
				set: ( key, value ) => {
					editor[ key ] = value;
				}
			};
		}
		canvas = {
			editor, selectedLayerIds: [ 'one' ],
			renderLayers: jest.fn(), deselectAll: jest.fn()
		};
		history = new HistoryManager( { canvasManager: canvas } );
		clipboard = new ClipboardController( canvas );
		importer = new ImportExportManager( { editor } );
		history.saveState( 'initial' );
	} );

	test( 'each paste has its own exact snapshot and a new edit replaces redo', () => {
		clipboard.copySelected();
		clipboard.paste();
		const first = editor.layers;
		clipboard.paste();
		const second = editor.layers;
		expect( second ).toHaveLength( 3 );
		history.undo();
		expect( editor.layers ).toEqual( first );
		history.redo();
		expect( editor.layers ).toEqual( second );
		history.undo();
		history.undo();
		expect( editor.layers ).toEqual( original );
		clipboard.paste();
		expect( history.canRedo() ).toBe( false );
		expect( editor.layers ).toHaveLength( 2 );
	} );

	test( 'copy, empty paste and stale cut preserve redo of a cut to empty', () => {
		expect( clipboard.cutSelected() ).toBe( 1 );
		expect( editor.layers ).toEqual( [] );
		history.undo();
		expect( editor.layers ).toEqual( original );
		editor.markDirty.mockClear();
		canvas.selectedLayerIds = [ 'one' ];
		expect( clipboard.copySelected() ).toBe( 1 );
		clipboard.clear();
		expect( clipboard.paste() ).toEqual( [] );
		canvas.selectedLayerIds = [ 'missing' ];
		expect( clipboard.cutSelected() ).toBe( 0 );
		expect( editor.markDirty ).not.toHaveBeenCalled();
		expect( history.canRedo() ).toBe( true );
		history.redo();
		expect( editor.layers ).toEqual( [] );
	} );

	test( 'import restores the entire replacement over an earlier edit', () => {
		editor.layers[ 0 ].x = 70;
		history.saveState( 'move' );
		const moved = editor.layers;
		const imported = [
			{ id: 'group', type: 'group', children: [ 'note' ] },
			{ id: 'note', type: 'text', parentGroup: 'group', richText: [ { fieldRef: 'pressure' } ] }
		];
		importer.applyImportedLayers( imported );
		history.undo();
		expect( editor.layers ).toEqual( moved );
		history.redo();
		expect( editor.layers ).toEqual( imported );
		history.undo();
		history.undo();
		expect( editor.layers ).toEqual( original );
	} );
} );
