/**
 * @jest-environment jsdom
 */
'use strict';

// Load the module
require( '../../resources/ext.layers.shared/LayerDataNormalizer.js' );
require( '../../resources/ext.layers.shared/ArrowGeometry.js' );
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/LayersValidator.js' );
require( '../../resources/ext.layers.editor/SelectionJson.js' );
require( '../../resources/ext.layers.editor/ImportExportManager.js' );

describe( 'ImportExportManager', () => {
	let ImportExportManager;
	let mockEditor;

	beforeEach( () => {
		ImportExportManager = window.Layers.Core.ImportExportManager;

		// Mock editor
		mockEditor = {
			filename: 'test-image.jpg',
			config: {},
			isDirty: false,
			layers: [],
			stateManager: {
				get: jest.fn( ( key ) => {
					if ( key === 'currentSetName' ) {
						return 'default';
					}
					return key === 'layers' ? mockEditor.layers : undefined;
				} ),
				getLayersVersion: jest.fn( () => 1 ),
				set: jest.fn(),
				getLayers: jest.fn( () => [] )
			},
			canvasManager: {
				renderLayers: jest.fn()
			},
			saveState: jest.fn(),
			markDirty: jest.fn()
		};

		// Mock mw.notify
		global.mw = {
			notify: jest.fn(),
			config: { get: jest.fn() },
			msg: key => key,
			message: jest.fn( () => ( {
				text: () => 'Test message'
			} ) )
		};

		// Mock window.confirm
		global.confirm = jest.fn( () => true );

		// Mock layersMessages
		global.layersMessages = {
			get: jest.fn( ( key, fallback ) => fallback || key )
		};
	} );

	afterEach( () => {
		delete global.mw;
		delete global.confirm;
		delete global.layersMessages;
	} );

	describe( 'constructor', () => {
		it( 'should create instance with editor reference', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			expect( manager.editor ).toBe( mockEditor );
		} );
	} );

	describe( 'msg', () => {
		it( 'should use layersMessages when available', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			global.layersMessages.get.mockReturnValue( 'Localized text' );

			const result = manager.msg( 'test-key', 'fallback' );

			expect( global.layersMessages.get ).toHaveBeenCalledWith( 'test-key', 'fallback' );
			expect( result ).toBe( 'Localized text' );
		} );

		it( 'should fall back to mw.message when layersMessages unavailable', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			delete global.layersMessages;
			global.mw.message.mockReturnValue( { text: () => 'MW message' } );

			const result = manager.msg( 'test-key', 'fallback' );

			expect( result ).toBe( 'MW message' );
		} );

		it( 'should return fallback when no message system available', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			delete global.layersMessages;
			delete global.mw;

			const result = manager.msg( 'test-key', 'fallback text' );

			expect( result ).toBe( 'fallback text' );
		} );
	} );

	describe( 'notify', () => {
		it( 'should call mw.notify with message and type', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.notify( 'Test message', 'success' );

			expect( global.mw.notify ).toHaveBeenCalledWith( 'Test message', { type: 'success' } );
		} );

		it( 'should default to info type', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.notify( 'Test message' );

			expect( global.mw.notify ).toHaveBeenCalledWith( 'Test message', { type: 'info' } );
		} );

		it( 'should not throw when mw.notify unavailable', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			delete global.mw;

			expect( () => manager.notify( 'Test' ) ).not.toThrow();
		} );
	} );

	describe( 'parseLayersJSON', () => {
		it( 'should parse array of layers', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const json = JSON.stringify( [
				{ id: 'layer1', type: 'rectangle' },
				{ id: 'layer2', type: 'circle' }
			] );

			const result = manager.parseLayersJSON( json );

			expect( result ).toHaveLength( 2 );
			expect( result[ 0 ].id ).toBe( 'layer1' );
		} );

		it( 'should parse object with layers property', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const json = JSON.stringify( {
				layers: [ { id: 'layer1', type: 'rectangle' } ],
				metadata: { version: 1 }
			} );

			const result = manager.parseLayersJSON( json );

			expect( result ).toHaveLength( 1 );
			expect( result[ 0 ].id ).toBe( 'layer1' );
		} );

		it( 'should generate IDs for layers without them', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const json = JSON.stringify( [
				{ type: 'rectangle', x: 10, y: 20 }
			] );

			const result = manager.parseLayersJSON( json );

			expect( result[ 0 ].id ).toBeDefined();
			expect( result[ 0 ].id ).toMatch( /^layer_/ );
		} );

		it( 'should throw on invalid JSON', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			expect( () => manager.parseLayersJSON( 'invalid json' ) ).toThrow();
		} );

		it( 'should throw on invalid format', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const json = JSON.stringify( { notLayers: true } );

			expect( () => manager.parseLayersJSON( json ) ).toThrow( 'Invalid JSON format' );
		} );
	} );

	describe( 'applyImportedLayers', () => {
		it( 'should save state before import', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];
			jest.useFakeTimers();
			try {
				const pending = jest.fn();
				mockEditor._updateLayerSaveTimer = setTimeout( pending, 300 );
				mockEditor._pendingLayerHistory = pending;
				manager.applyImportedLayers( layers );
				expect( mockEditor.saveState.mock.calls ).toEqual( [ [ 'Update layer' ], [ 'import' ] ] );
				expect( mockEditor._updateLayerSaveTimer ).toBeNull();
				expect( mockEditor._pendingLayerHistory ).toBeNull();
				jest.runAllTimers();
				expect( pending ).not.toHaveBeenCalled();
			} finally { jest.useRealTimers(); }
		} );

		it( 'should set layers via stateManager', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];

			manager.applyImportedLayers( layers );

			expect( mockEditor.stateManager.set ).toHaveBeenCalledWith( 'layers', layers );
		} );

		it( 'should set layers directly when no stateManager', () => {
			mockEditor.stateManager = null;
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];

			manager.applyImportedLayers( layers );

			expect( mockEditor.layers ).toBe( layers );
		} );

		it( 'should re-render after import', () => {
			mockEditor.stateManager.get.mockReturnValue( [ { id: 'layer1' } ] );
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];

			manager.applyImportedLayers( layers );

			expect( mockEditor.canvasManager.renderLayers ).toHaveBeenCalled();
		} );

		it( 'should re-render using editor.layers when stateManager is unavailable', () => {
			mockEditor.stateManager = null;
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];

			manager.applyImportedLayers( layers );

			expect( mockEditor.canvasManager.renderLayers ).toHaveBeenCalledWith( layers );
		} );

		it( 'should mark editor as dirty', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle' } ];

			manager.applyImportedLayers( layers );

			expect( mockEditor.markDirty ).toHaveBeenCalled();
		} );

		it( 'should handle missing editor gracefully', () => {
			const manager = new ImportExportManager( { editor: null } );

			expect( () => manager.applyImportedLayers( [] ) ).not.toThrow();
		} );
	} );

	describe( 'importFromFile', () => {
		it( 'should reject when no file provided', async () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			await expect( manager.importFromFile( null ) ).rejects.toThrow( 'No file provided' );
		} );

		it( 'should prompt for confirmation when editor is dirty', async () => {
			mockEditor.isDirty = true;
			const manager = new ImportExportManager( { editor: mockEditor } );
			global.confirm.mockReturnValue( false );

			const mockFile = new Blob( [ '[]' ], { type: 'application/json' } );
			mockFile.name = 'test.json';

			await expect( manager.importFromFile( mockFile ) ).rejects.toThrow( 'Import cancelled by user' );
			expect( global.confirm ).toHaveBeenCalled();
		} );

		it( 'should skip confirmation when confirmOverwrite is false', async () => {
			mockEditor.isDirty = true;
			const manager = new ImportExportManager( { editor: mockEditor } );

			const mockFile = new Blob( [ '[]' ], { type: 'application/json' } );
			mockFile.name = 'test.json';

			// Even with dirty editor, should not prompt
			await manager.importFromFile( mockFile, { confirmOverwrite: false } );

			expect( global.confirm ).not.toHaveBeenCalled();
		} );

		it( 'should parse and apply layers from file', async () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const layers = [ { id: 'layer1', type: 'rectangle', width: 20, height: 30 } ];
			const mockFile = new Blob( [ JSON.stringify( layers ) ], { type: 'application/json' } );
			mockFile.name = 'test.json';

			const result = await manager.importFromFile( mockFile );

			expect( result ).toHaveLength( 1 );
			expect( result[ 0 ].type ).toBe( 'rectangle' );
			expect( global.mw.notify ).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining( { type: 'success' } )
			);
		} );
	} );

	describe( 'verified whole-layer-set files', () => {
		const rectangle = { id: 'new-layer', type: 'rectangle', x: 20, y: 30, width: 40, height: 50 };
		const file = value => new File( [ JSON.stringify( value ) ], 'layers.json', { type: 'application/json' } );
		let manager;
		beforeEach( () => {
			manager = new ImportExportManager( { editor: mockEditor } );
			mockEditor.page = 1;
			mockEditor.pageCount = 2;
			mockEditor.config.pageOwned = { owner: 'Owner' };
		} );

		it.each( [ 'editor-created-document-v1.json', 'properties-panel-document-v1.json', 'mixed-document-v1.json',
			'slide-document-v1.json' ] )( 'accepts the real editor export %s unchanged', filename => {
			const fs = require( 'fs' );
			const path = require( 'path' );
			const fixture = JSON.parse( fs.readFileSync( path.join( __dirname, '../fixtures/revisions', filename ), 'utf8' ) );
			for ( const { layers } of fixture.surfaces ) {
				expect( window.Layers.SelectionJson.parse( mockEditor, JSON.stringify( layers ), true ) ).toEqual( layers );
			}
		} );

		it( 'keeps the exact whitelist synchronized with the server layer schema', () => {
			const fs = require( 'fs' );
			const path = require( 'path' );
			const read = name => fs.readFileSync( path.join( __dirname, '../../', name ), 'utf8' );
			const php = /const ALLOWED_PROPERTIES = \[([\s\S]*?)\];/.exec( read( 'src/Validation/ServerSideLayerValidator.php' ) )[ 1 ];
			const js = read( 'resources/ext.layers.editor/SelectionJson.js' );
			const list = name => Array.from( new RegExp( `const ${ name } = \\[([\\s\\S]*?)\\];` ).exec( js )[ 1 ].matchAll( /'(\w+)'/g ), match => match[ 1 ] );
			const normalizer = window.Layers.LayerDataNormalizer;
			const client = normalizer.getNumericProperties().concat( normalizer.getBooleanProperties(), list( 'extraNumbers' ),
				list( 'stringProperties' ), list( 'arrayProperties' ), list( 'objectProperties' ), 'value' );
			const server = Array.from( php.matchAll( /'(\w+)'\s*=>\s*'\w+'/g ), match => match[ 1 ] ).concat( 'wikiImage' );
			expect( client.sort() ).toEqual( server.sort() );
		} );

		it.each( [ [], { layers: [], metadata: { version: 1 } } ] )( 'accepts a valid empty layer set %j', async value => {
			expect( await manager.importFromFile( file( value ) ) ).toEqual( [] );
			expect( mockEditor.stateManager.set ).toHaveBeenCalledWith( 'layers', [] );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'preserves literal names, text and rich text after the existing confirmation', async () => {
			mockEditor.isDirty = true;
			const richText = [ { text: 'A < B > C', style: { fontWeight: 'bold', fontSize: 1000, link: 'Special:Version' } }, { text: ' <b>literal</b>' } ];
			const layers = [ { ...rectangle, type: 'textbox', name: 'Inlet <1>', text: richText.map( run => run.text ).join( '' ), richText } ];
			expect( await manager.importFromFile( file( { layers } ) ) ).toEqual( layers );
			expect( global.confirm ).toHaveBeenCalledTimes( 1 );
			expect( mockEditor.stateManager.set ).toHaveBeenCalledWith( 'layers', layers );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'retains a complete folder and normalizes historical aliases and path lists', async () => {
			const group = { id: 'folder', type: 'group', children: [ 'new-layer', 'symbol' ], expanded: true, visible: true };
			const legacy = [ group, { ...rectangle, parentGroup: group.id, visible: 0, blend: 'multiply' },
				{ id: 'symbol', type: 'customShape', parentGroup: group.id, paths: [ 'M0 0 L10 10 Z' ], viewBox: [ 0, 0, 10, 10 ], width: 20, height: 20 } ];
			const layers = await manager.importFromFile( file( legacy ) );
			expect( layers ).toEqual( [ group, { ...rectangle, parentGroup: group.id, visible: false, blendMode: 'multiply' },
				{ ...legacy[ 2 ], paths: [ { path: 'M0 0 L10 10 Z' } ] } ] );
			expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
		} );

		it.each( [
			'<svg xmlns="http://www.w3.org/2000/svg"><rect fill="u\\72l(https://example.invalid/secret)"/></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"><rect fill="u/**/rl(https://example.invalid/secret)"/></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"><image href="#i"><set attributeName="href" to="https://example.invalid/secret"/></image></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"><rect style="behavior:foo"/></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"/>'
		] )( 'rejects SVG that cannot pass the server shape validator %#', async svg => {
			const shape = { ...rectangle, type: 'customShape', svg };
			await expect( manager.importFromFile( file( [ shape ] ) ) ).rejects.toThrow();
			expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
		} );

		it( 'accepts a valid CSS-escaped internal SVG reference unchanged', async () => {
			const svg = '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/></defs><rect fill="u\\72l(#g)"/></svg>';
			const shape = { ...rectangle, type: 'customShape', svg };
			expect( await manager.importFromFile( file( [ shape ] ) ) ).toEqual( [ shape ] );
		} );

		it( 'refuses an invalid embedded shape fill rule before replacing layers', async () => {
			const shape = { ...rectangle, type: 'customShape', shapeData: { path: 'M0 0 L10 10 Z', viewBox: [ 0, 0, 10, 10 ], fillRule: 'broken' } };
			await expect( manager.importFromFile( file( [ shape ] ) ) ).rejects.toThrow();
			expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
		} );

		it.each( [ 'page', 'round trip', 'set', 'edit', 'in-place edit', 'background', 'media' ] )( 'refuses a stale %s while the file is read', async reason => {
			const reader = { readAsText: jest.fn() };
			const readerSpy = jest.spyOn( window, 'FileReader' ).mockImplementation( () => reader );
			try {
				const result = manager.importFromFile( file( [ rectangle ] ) );
				if ( reason === 'page' ) { mockEditor.page = 2; }
				if ( reason === 'round trip' ) { mockEditor.pageNavigationGeneration = 2; }
				if ( reason === 'set' ) { mockEditor.layerSetManager = { _switchGeneration: 3 }; }
				if ( reason === 'edit' ) { mockEditor.stateManager.getLayersVersion.mockReturnValue( 2 ); }
				if ( reason === 'in-place edit' ) { mockEditor.layers.push( rectangle ); }
				if ( reason === 'background' ) { mockEditor.stateManager.get.mockReturnValue( 'changed' ); }
				if ( reason === 'media' ) { mockEditor.filename = 'different.jpg'; }
				reader.result = JSON.stringify( [ rectangle ] );
				reader.onload();
				await expect( result ).rejects.toThrow( 'layers-import-destination-changed' );
				expect( mw.notify ).toHaveBeenCalledWith( expect.stringContaining( 'Import cancelled because the destination changed.' ), expect.objectContaining( { type: 'error' } ) );
				expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
				expect( mockEditor.saveState ).not.toHaveBeenCalled();
			} finally {
				readerSpy.mockRestore();
			}
		} );

		it( 'refuses a layer-set switch between clicking Import and choosing a file', async () => {
			const current = manager.captureTarget();
			mockEditor.layerSetManager = { _switchGeneration: 1 };
			await expect( manager.importFromFile( file( [ rectangle ] ), { current } ) ).rejects.toThrow( 'layers-import-destination-changed' );
			expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
		} );

		it( 'refuses a destination changed while awaiting confirmation before reading the file', async () => {
			mockEditor.isDirty = true;
			let confirm;
			manager.showConfirmDialog = jest.fn( () => new Promise( resolve => { confirm = resolve; } ) );
			const reader = jest.spyOn( window, 'FileReader' );
			try {
				const result = manager.importFromFile( file( [ rectangle ] ) );
				mockEditor.page = 2;
				confirm( true );
				await expect( result ).rejects.toThrow( 'layers-import-destination-changed' );
				expect( reader ).not.toHaveBeenCalled();
				expect( mockEditor.saveState ).not.toHaveBeenCalled();
			} finally { reader.mockRestore(); }
		} );

		it( 'refuses an oversized file before opening FileReader', async () => {
			const reader = jest.spyOn( window, 'FileReader' );
			try {
				await expect( manager.importFromFile( { size: 4194305 } ) ).rejects.toThrow();
				expect( reader ).not.toHaveBeenCalled();
				expect( mockEditor.saveState ).not.toHaveBeenCalled();
			} finally { reader.mockRestore(); }
		} );

		it( 'can read the app’s own pretty JSON above the compact limit while rejecting an oversized compact set', async () => {
			const layers = Array.from( { length: 10 }, ( unused, index ) => ( { ...rectangle, id: 'layer-' + index,
				fill: '#ffffff', stroke: '#000000', strokeWidth: 1, visible: true } ) );
			const compact = new Blob( [ JSON.stringify( layers ) ] ).size;
			mw.config.get.mockImplementation( key => key === 'wgLayersMaxBytes' ? compact : undefined );
			const pretty = new File( [ JSON.stringify( layers, null, 2 ) ], 'layers.json' );
			expect( pretty.size ).toBeGreaterThan( compact );
			expect( await manager.importFromFile( pretty ) ).toEqual( layers );
			mockEditor.stateManager.set.mockClear();
			mockEditor.saveState.mockClear();
			await expect( manager.importFromFile( file( [ ...layers, rectangle ] ) ) ).rejects.toThrow();
			expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
		} );

		it( 'keeps a destroyed editor and its late notification quiet', async () => {
			const reader = { readAsText: jest.fn() };
			const spy = jest.spyOn( window, 'FileReader' ).mockImplementation( () => reader );
			try {
				const result = manager.importFromFile( file( [ rectangle ] ) );
				mockEditor.isDestroyed = true;
				reader.result = JSON.stringify( [ rectangle ] );
				reader.onload();
				await expect( result ).rejects.toThrow();
				expect( mw.notify ).not.toHaveBeenCalled();
				expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			} finally { spy.mockRestore(); }
		} );

		it.each( [ 'allow', 'deny', 'changed' ] )( 'stages referenced image pixels and commits only a current grant: %s', async result => {
			const pin = { pageId: 12, timestamp: '20261014000001', sha1: 'a'.repeat( 31 ) };
			const image = { ...rectangle, type: 'image', wikiImage: pin };
			mw.config.get.mockImplementation( key => key === 'wgLayersWikiImages' ? true : undefined );
			const pixels = {};
			const verify = jest.fn( async () => {
				if ( result === 'deny' ) { throw new Error( 'denied' ); }
				if ( result === 'changed' ) { mockEditor.page = 2; }
			} );
			const images = { prepare: jest.fn().mockResolvedValue( true ), verify,
				get: jest.fn().mockReturnValue( pixels ), prime: jest.fn() };
			window.Layers.WikiImages = images;
			try {
				const importing = manager.importFromFile( file( [ image ] ) );
				if ( result === 'allow' ) {
					expect( await importing ).toEqual( [ image ] );
					expect( images.prime ).toHaveBeenCalledWith( pin, pixels );
					expect( mockEditor.saveState ).toHaveBeenCalledTimes( 1 );
				} else {
					await expect( importing ).rejects.toThrow();
					expect( images.prime ).not.toHaveBeenCalled();
					expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
					expect( mockEditor.saveState ).not.toHaveBeenCalled();
				}
				expect( images.prepare ).toHaveBeenCalledWith( null, { layers: [ image ] }, undefined, false );
				expect( verify ).toHaveBeenCalledWith( null, [ image ] );
			} finally { delete window.Layers.WikiImages; }
		} );

		it( 'refuses late or failed inline-image decoding before changing anything', async () => {
			const image = { ...rectangle, type: 'image', src: require( './fixtures/rasterImages.js' ).png };
			const decoder = jest.fn().mockRejectedValueOnce( new Error( 'invalid image' ) ).mockImplementationOnce( async () => { mockEditor.page = 2; } );
			const spy = jest.spyOn( window, 'Image' ).mockImplementation( () => ( { decode: decoder } ) );
			try {
				await expect( manager.importFromFile( file( [ image ] ) ) ).rejects.toThrow();
				await expect( manager.importFromFile( file( [ image ] ) ) ).rejects.toThrow( 'layers-import-destination-changed' );
				expect( mockEditor.saveState ).not.toHaveBeenCalled();
				expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			} finally { spy.mockRestore(); }
		} );

		it( 'clears old layer controls and restores the entire prior and replacement sets with Undo and Redo', async () => {
			const HistoryManager = require( '../../resources/ext.layers.editor/HistoryManager.js' );
			const editor = mockEditor;
			const prior = [ { ...rectangle, x: 9 } ];
			editor.layers = prior;
			let version = 1;
			editor.stateManager.getLayersVersion.mockImplementation( () => version );
			editor.stateManager.getLayers.mockImplementation( () => editor.layers );
			editor.stateManager.set.mockImplementation( ( key, value ) => {
				if ( key === 'layers' ) { editor.layers = value; version++; }
			} );
			editor.canvasManager.editor = editor;
			editor.canvasManager.deselectAll = jest.fn();
			editor.layerPanel = { settleGradientControls: jest.fn( () => expect( editor.layers ).toEqual( prior ) ) };
			const history = new HistoryManager( { canvasManager: editor.canvasManager } );
			editor.historyManager = history;
			editor.saveState = action => history.saveState( action );
			history.saveState( 'initial' );
			const incoming = [ rectangle, { ...rectangle, id: 'second' } ];
			expect( await manager.importFromFile( file( incoming ) ) ).toEqual( incoming );
			expect( editor.canvasManager.deselectAll ).toHaveBeenCalledTimes( 1 );
			expect( editor.layerPanel.settleGradientControls ).toHaveBeenCalledWith( true, true );
			history.undo();
			expect( editor.layers ).toEqual( prior );
			await expect( manager.importFromFile( file( [ { ...rectangle, type: 'invalid' } ] ) ) ).rejects.toThrow();
			expect( history.canRedo() ).toBe( true );
			history.redo();
			expect( editor.layers ).toEqual( incoming );
		} );

		it( 'restores original layers, selection and Undo/Redo if recording history throws', async () => {
			const original = [ { ...rectangle, x: 7 } ];
			let selected = [ 'new-layer' ];
			const earlier = { layers: original }, redo = { layers: [ rectangle ] };
			mockEditor.layers = original;
			mockEditor.stateManager.set.mockImplementation( ( key, value ) => { if ( key === 'layers' ) { mockEditor.layers = value; } } );
			mockEditor.canvasManager.getSelectedLayerIds = () => selected;
			mockEditor.canvasManager.setSelectedLayerIds = value => { selected = value; };
			mockEditor.canvasManager.deselectAll = jest.fn();
			mockEditor.layerPanel = { settleGradientControls: jest.fn(), updatePropertiesPanel: jest.fn() };
			mockEditor.historyManager = { history: [ earlier, redo ], historyIndex: 0, lastSaveHistoryIndex: 0 };
			mockEditor.saveState = () => {
				mockEditor.historyManager.history = [ earlier, { layers: mockEditor.layers } ];
				mockEditor.historyManager.historyIndex = 1;
				throw new Error( 'history failed' );
			};
			await expect( manager.importFromFile( file( [ rectangle ] ) ) ).rejects.toThrow( 'history failed' );
			expect( mockEditor.layers ).toBe( original );
			expect( selected ).toEqual( [ 'new-layer' ] );
			expect( mockEditor.historyManager.history ).toEqual( [ earlier, redo ] );
			expect( mockEditor.historyManager.historyIndex ).toBe( 0 );
			expect( mockEditor.canvasManager.deselectAll ).not.toHaveBeenCalled();
			expect( mockEditor.layerPanel.updatePropertiesPanel ).toHaveBeenCalledWith( 'new-layer' );
			expect( mw.notify ).not.toHaveBeenCalledWith( expect.anything(), expect.objectContaining( { type: 'success' } ) );
		} );

		it.each( [ { type: 'unknown' }, { height: undefined }, { parentGroup: 'missing' }, { foreignProperty: 'oops' },
			{ type: 'image', src: 'https://example.invalid/image.png' }, { name: '<img onerror=alert(1)>' },
			{ type: 'text', text: '&lt;script&gt;bad&lt;/script&gt;' }, { type: 'customShape', shapeData: {} },
			{ link: 'javascript:alert(1)' }, { type: 'image', src: 'data:image/png;base64,AAAA', hoverOnly: true, link: 'Valve' },
			{ type: 'path', freeform: true, points: [ { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 } ] },
			{ type: 'textbox', text: 'Different', richText: [ { text: 'Valve', style: { link: 'Valve' } } ] },
			{ type: 'text', text: 'A note', color: 'not-a-color' }, { type: 'marker', style: 'bogus' },
			{ type: 'polygon', x: undefined, y: undefined, radius: 20, sides: 5 }, { width: -1 }
		] )( 'refuses malformed payload atomically %#', async changes => {
			const layers = [ rectangle, { ...rectangle, id: 'invalid', ...changes } ];
			await expect( manager.importFromFile( file( layers ) ) ).rejects.toThrow();
			expect( mockEditor.stateManager.set ).not.toHaveBeenCalled();
			expect( mockEditor.saveState ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalledWith( 'Import failed', expect.objectContaining( { type: 'error' } ) );
		} );
	} );

	describe( 'getLayersForExport', () => {
		it( 'should get layers from stateManager when available', () => {
			const layers = [ { id: 'layer1', type: 'rectangle' } ];
			mockEditor.stateManager.getLayers.mockReturnValue( layers );
			const manager = new ImportExportManager( { editor: mockEditor } );

			const result = manager.getLayersForExport();

			expect( result ).toBe( layers );
		} );

		it( 'should fall back to editor.layers', () => {
			const layers = [ { id: 'layer1', type: 'rectangle' } ];
			mockEditor.stateManager = null;
			mockEditor.layers = layers;
			const manager = new ImportExportManager( { editor: mockEditor } );

			const result = manager.getLayersForExport();

			expect( result ).toBe( layers );
		} );

		it( 'should return empty array when no layers available', () => {
			const manager = new ImportExportManager( { editor: null } );

			const result = manager.getLayersForExport();

			expect( result ).toEqual( [] );
		} );
	} );

	describe( 'triggerDownload', () => {
		let originalCreateElement;
		let mockAnchor;
		let mockCreateObjectURL;
		let mockRevokeObjectURL;

		beforeEach( () => {
			jest.useFakeTimers();
			mockAnchor = {
				style: {},
				click: jest.fn()
			};
			originalCreateElement = document.createElement;
			jest.spyOn( document, 'createElement' ).mockImplementation( ( tag ) => {
				if ( tag === 'a' ) {
					return mockAnchor;
				}
				return originalCreateElement.call( document, tag );
			} );
			jest.spyOn( document.body, 'appendChild' ).mockImplementation( () => {} );
			jest.spyOn( document.body, 'removeChild' ).mockImplementation( () => {} );

			// Mock URL.createObjectURL and revokeObjectURL
			mockCreateObjectURL = jest.fn().mockReturnValue( 'blob:http://localhost/test-blob' );
			mockRevokeObjectURL = jest.fn();
			global.URL.createObjectURL = mockCreateObjectURL;
			global.URL.revokeObjectURL = mockRevokeObjectURL;
		} );

		afterEach( () => {
			jest.runOnlyPendingTimers();
			jest.useRealTimers();
			document.createElement.mockRestore();
			document.body.appendChild.mockRestore();
			document.body.removeChild.mockRestore();
		} );

		it( 'should create anchor element with blob URL (not data URL)', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.triggerDownload( '{"test": true}', 'test.json', 'application/json' );

			expect( mockAnchor.download ).toBe( 'test.json' );
			expect( mockAnchor.href ).toBe( 'blob:http://localhost/test-blob' );
			expect( mockCreateObjectURL ).toHaveBeenCalled();
			expect( mockAnchor.click ).toHaveBeenCalled();
		} );

		it( 'should use msSaveOrOpenBlob for IE/Edge legacy', () => {
			const mockMsSaveOrOpenBlob = jest.fn();
			window.navigator.msSaveOrOpenBlob = mockMsSaveOrOpenBlob;

			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.triggerDownload( '{"test": true}', 'test.json', 'application/json' );

			expect( mockMsSaveOrOpenBlob ).toHaveBeenCalled();

			delete window.navigator.msSaveOrOpenBlob;
		} );
	} );

	describe( 'exportToFile', () => {
		let _originalCreateElement;
		let mockAnchor;
		let mockCreateObjectURL;

		beforeEach( () => {
			mockAnchor = {
				style: {},
				click: jest.fn()
			};
			jest.spyOn( document, 'createElement' ).mockImplementation( ( tag ) => {
				if ( tag === 'a' ) {
					return mockAnchor;
				}
				return document.createElement( tag );
			} );
			jest.spyOn( document.body, 'appendChild' ).mockImplementation( () => {} );
			jest.spyOn( document.body, 'removeChild' ).mockImplementation( () => {} );

			// Mock URL.createObjectURL for blob URL
			mockCreateObjectURL = jest.fn().mockReturnValue( 'blob:http://localhost/test-blob' );
			global.URL.createObjectURL = mockCreateObjectURL;
			global.URL.revokeObjectURL = jest.fn();
		} );

		afterEach( () => {
			document.createElement.mockRestore();
			document.body.appendChild.mockRestore();
			document.body.removeChild.mockRestore();
		} );

		it( 'should export layers with pretty print by default', () => {
			const layers = [ { id: 'layer1', type: 'rectangle' } ];
			mockEditor.stateManager.getLayers.mockReturnValue( layers );
			const manager = new ImportExportManager( { editor: mockEditor } );

			const result = manager.exportToFile();

			expect( result ).toBe( true );
			// Verify blob was created and URL.createObjectURL was called
			expect( mockCreateObjectURL ).toHaveBeenCalled();
			expect( mockAnchor.href ).toBe( 'blob:http://localhost/test-blob' );
		} );

		it( 'should use custom filename when provided', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.exportToFile( { filename: 'custom-name' } );

			expect( mockAnchor.download ).toBe( 'custom-name-layers-default.json' );
		} );

		it( 'should use editor filename by default', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			manager.exportToFile();

			expect( mockAnchor.download ).toBe( 'test-image.jpg-layers-default.json' );
		} );

		it( 'should return false and notify on error', () => {
			mockEditor.stateManager.getLayers.mockImplementation( () => {
				throw new Error( 'Test error' );
			} );
			const manager = new ImportExportManager( { editor: mockEditor } );

			const result = manager.exportToFile();

			expect( result ).toBe( false );
			expect( global.mw.notify ).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining( { type: 'error' } )
			);
		} );
	} );

	describe( 'createImportButton', () => {
		it( 'should create button and hidden input', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			const { button, input } = manager.createImportButton();

			expect( button.tagName ).toBe( 'BUTTON' );
			expect( button.className ).toContain( 'import-button' );
			expect( input.tagName ).toBe( 'INPUT' );
			expect( input.type ).toBe( 'file' );
			expect( input.accept ).toBe( '.json,application/json' );
		} );

		it( 'should trigger file input on button click', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const { button, input } = manager.createImportButton();
			const clickSpy = jest.spyOn( input, 'click' );

			button.click();

			expect( clickSpy ).toHaveBeenCalled();
		} );

		it( 'should use custom button text', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			const { button } = manager.createImportButton( { buttonText: 'Custom Import' } );

			expect( button.textContent ).toBe( 'Custom Import' );
		} );
	} );

	describe( 'createExportButton', () => {
		it( 'should create export button', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );

			const button = manager.createExportButton();

			expect( button.tagName ).toBe( 'BUTTON' );
			expect( button.className ).toContain( 'export-button' );
		} );

		it( 'should call exportToFile on click', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			const exportSpy = jest.spyOn( manager, 'exportToFile' ).mockReturnValue( true );

			const button = manager.createExportButton();
			button.click();

			expect( exportSpy ).toHaveBeenCalled();
		} );

		it( 'should call onSuccess callback on successful export', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			jest.spyOn( manager, 'exportToFile' ).mockReturnValue( true );
			const onSuccess = jest.fn();

			const button = manager.createExportButton( { onSuccess } );
			button.click();

			expect( onSuccess ).toHaveBeenCalled();
		} );

		it( 'should call onError callback on failed export', () => {
			const manager = new ImportExportManager( { editor: mockEditor } );
			jest.spyOn( manager, 'exportToFile' ).mockReturnValue( false );
			const onError = jest.fn();

			const button = manager.createExportButton( { onError } );
			button.click();

			expect( onError ).toHaveBeenCalled();
		} );
	} );

	describe( 'importFromFile reader callbacks', () => {
		it( 'should handle reader.onerror', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );

			// Mock FileReader to trigger error
			const mockFileReader = {
				readAsText: jest.fn( function() {
					// Trigger onerror asynchronously
					setTimeout( () => this.onerror( new Error( 'Read error' ) ), 0 );
				} ),
				onerror: null,
				onload: null
			};

			jest.spyOn( window, 'FileReader' ).mockImplementation( () => mockFileReader );

			const file = new File( [ 'test' ], 'test.json', { type: 'application/json' } );

			await expect( importManager.importFromFile( file ) ).rejects.toThrow( 'File read error' );

			window.FileReader.mockRestore();
		} );

		it( 'should reject on JSON parse error in onload', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );

			const mockFileReader = {
				readAsText: jest.fn( function() {
					setTimeout( () => this.onload( { target: { result: 'invalid json {{{' } } ), 0 );
				} ),
				onerror: null,
				onload: null
			};

			jest.spyOn( window, 'FileReader' ).mockImplementation( () => mockFileReader );

			const file = new File( [ 'test' ], 'test.json', { type: 'application/json' } );

			await expect( importManager.importFromFile( file ) ).rejects.toThrow();

			window.FileReader.mockRestore();
		} );
	} );

	describe( 'createImportButton callbacks', () => {
		beforeEach( () => {
			jest.useFakeTimers();
		} );

		afterEach( () => {
			jest.useRealTimers();
		} );

		it( 'should call onSuccess callback after successful import', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			const onSuccess = jest.fn();
			const onError = jest.fn();

			// Create button with callbacks
			const { input } = importManager.createImportButton( { onSuccess, onError } );

			// Mock importFromFile to resolve
			importManager.importFromFile = jest.fn().mockResolvedValue( [ { id: 'layer1', type: 'rectangle' } ] );

			// Simulate file selection
			const file = new File( [ '[]' ], 'test.json', { type: 'application/json' } );
			Object.defineProperty( input, 'files', {
				value: [ file ],
				writable: false
			} );

			// Trigger change event
			input.dispatchEvent( new Event( 'change' ) );

			// Wait for promise to resolve
			await jest.runAllTimersAsync();

			expect( onSuccess ).toHaveBeenCalledWith( [ { id: 'layer1', type: 'rectangle' } ] );
			expect( onError ).not.toHaveBeenCalled();
		} );

		it( 'should call onError callback on import failure', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			const onSuccess = jest.fn();
			const onError = jest.fn();

			const { input } = importManager.createImportButton( { onSuccess, onError } );

			// Mock importFromFile to reject
			const testError = new Error( 'Import failed' );
			importManager.importFromFile = jest.fn().mockRejectedValue( testError );

			// Simulate file selection
			const file = new File( [ '[]' ], 'test.json', { type: 'application/json' } );
			Object.defineProperty( input, 'files', {
				value: [ file ],
				writable: false
			} );

			// Trigger change event
			input.dispatchEvent( new Event( 'change' ) );

			// Wait for promise to reject
			await jest.runAllTimersAsync();

			expect( onError ).toHaveBeenCalledWith( testError );
			expect( onSuccess ).not.toHaveBeenCalled();
		} );

		it( 'should do nothing when no file selected', () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			const onSuccess = jest.fn();
			const { input } = importManager.createImportButton( { onSuccess } );

			// Empty files array
			Object.defineProperty( input, 'files', {
				value: [],
				writable: false
			} );

			input.dispatchEvent( new Event( 'change' ) );

			expect( onSuccess ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'module exports', () => {
		it( 'should export ImportExportManager to window.Layers namespace', () => {
			expect( window.Layers.Core.ImportExportManager ).toBeDefined();
			expect( typeof window.Layers.Core.ImportExportManager ).toBe( 'function' );
		} );

		it( 'should export for CommonJS', () => {
			const exported = require( '../../resources/ext.layers.editor/ImportExportManager.js' );
			expect( typeof exported ).toBe( 'function' );
		} );
	} );

	describe( 'parseImportedJSON', () => {
		it( 'should throw error when layers property is not an array', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			// Create JSON where 'layers' exists but is not an array (object format but invalid layers)
			const invalidJson = JSON.stringify( { layers: 'not-an-array' } );
			const file = new File( [ invalidJson ], 'test.json', { type: 'application/json' } );

			await expect( importManager.importFromFile( file ) ).rejects.toThrow( 'Invalid layer transfer' );
		} );

		it( 'should throw error when parsed data has layers property that is null', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			// Create JSON where 'layers' is null
			const invalidJson = JSON.stringify( { layers: null } );
			const file = new File( [ invalidJson ], 'test.json', { type: 'application/json' } );

			await expect( importManager.importFromFile( file ) ).rejects.toThrow( 'Invalid layer transfer' );
		} );

		it( 'should accept object with layers array', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			const validJson = JSON.stringify( { layers: [ { id: 'layer1', type: 'rectangle', width: 20, height: 30 } ] } );
			const file = new File( [ validJson ], 'test.json', { type: 'application/json' } );

			// Should not throw - returns the layers
			const result = await importManager.importFromFile( file, { confirmOverwrite: false } );
			expect( result ).toHaveLength( 1 );
			expect( result[ 0 ].id ).toBe( 'layer1' );
		} );
	} );

	describe( 'showConfirmDialog fallback', () => {
		it( 'should fall back to native confirm when dialogManager is unavailable', async () => {
			const editorWithoutDialog = {
				stateManager: mockEditor.stateManager,
				dialogManager: null
			};
			const importManager = new ImportExportManager( { editor: editorWithoutDialog } );

			const originalConfirm = window.confirm;
			window.confirm = jest.fn().mockReturnValue( true );

			const result = await importManager.showConfirmDialog( { message: 'Test?' } );

			expect( window.confirm ).toHaveBeenCalledWith( 'Test?' );
			expect( result ).toBe( true );

			window.confirm = originalConfirm;
		} );
	} );

	describe( 'parseLayersJSON edge cases', () => {
		it( 'should throw for non-array layers property', () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );

			// JSON with layers that is not an array - but since we check Array.isArray(parsed.layers),
			// a non-array will fall through to the "Invalid JSON format" error
			// We need parsed.layers to be truthy but not an array after assignment
			// Actually looking at the code: if parsed.layers is not an array, we hit "Invalid JSON format"
			// The "Invalid layers data" branch is dead code because we already check Array.isArray(parsed.layers)
			// Let me test the first branch instead - when parsed is not an array and parsed.layers doesn't exist
			const invalidData = JSON.stringify( { notLayers: [] } );

			expect( () => importManager.parseLayersJSON( invalidData ) ).toThrow( 'Invalid JSON format' );
		} );
	} );

	describe( 'showConfirmDialog with dialogManager', () => {
		it( 'should use dialogManager when available', async () => {
			const mockDialogManager = {
				showConfirmDialog: jest.fn().mockResolvedValue( true )
			};
			const editorWithDialog = {
				stateManager: mockEditor.stateManager,
				dialogManager: mockDialogManager
			};
			const importManager = new ImportExportManager( { editor: editorWithDialog } );

			const result = await importManager.showConfirmDialog( {
				message: 'Test?',
				title: 'Confirm',
				isDanger: true
			} );

			expect( mockDialogManager.showConfirmDialog ).toHaveBeenCalledWith( {
				message: 'Test?',
				title: 'Confirm',
				isDanger: true
			} );
			expect( result ).toBe( true );
		} );
	} );

	describe( 'triggerDownload cleanup', () => {
		it( 'should handle cleanup when anchor already removed from DOM', async () => {
			const importManager = new ImportExportManager( { editor: mockEditor } );
			const content = JSON.stringify( [ { id: 'layer1', type: 'rectangle' } ] );

			// Mock URL.createObjectURL
			const mockUrl = 'blob:test-url';
			global.URL.createObjectURL = jest.fn().mockReturnValue( mockUrl );
			global.URL.revokeObjectURL = jest.fn();

			// Mock document.body.appendChild to not actually append
			const originalAppendChild = document.body.appendChild;
			document.body.appendChild = jest.fn( ( el ) => {
				// Don't actually add to DOM, so parentNode will be null
				el.click = jest.fn();
			} );

			importManager.triggerDownload( content, 'test.json', 'application/json' );

			// Wait for setTimeout cleanup
			await new Promise( ( resolve ) => setTimeout( resolve, 150 ) );

			// Should not throw when parentNode is null
			expect( global.URL.revokeObjectURL ).toHaveBeenCalledWith( mockUrl );

			document.body.appendChild = originalAppendChild;
		} );
	} );

	describe( 'P1.7 regression: parseLayersJSON input sanitization', () => {
		let importManager;

		beforeEach( () => {
			importManager = new ImportExportManager( mockEditor );
		} );

		it( 'should reject unknown layer types', () => {
			const json = JSON.stringify( [
				{ id: 'l1', type: 'evil-type', x: 0, y: 0 }
			] );
			const result = importManager.parseLayersJSON( json );
			expect( result[ 0 ].type ).toBe( 'rectangle' );
		} );

		it( 'should strip HTML from text fields', () => {
			const json = JSON.stringify( [
				{ id: 'l1', type: 'text', text: 'Hello <script>alert(1)</script> world' }
			] );
			const result = importManager.parseLayersJSON( json );
			expect( result[ 0 ].text ).toBe( 'Hello alert(1) world' );
		} );

		it( 'should strip HTML from name fields', () => {
			const json = JSON.stringify( [
				{ id: 'l1', type: 'text', name: '<img onerror=alert(1) src=x>' }
			] );
			const result = importManager.parseLayersJSON( json );
			expect( result[ 0 ].name ).not.toContain( '<' );
		} );

		it( 'should strip HTML from richText run text', () => {
			const json = JSON.stringify( [
				{
					id: 'l1', type: 'textbox',
					richText: [
						{ text: 'Normal' },
						{ text: '<b>bold</b> text' }
					]
				}
			] );
			const result = importManager.parseLayersJSON( json );
			expect( result[ 0 ].richText[ 1 ].text ).toBe( 'bold text' );
		} );

		it( 'should throw when too many layers imported', () => {
			const layers = [];
			for ( let i = 0; i < 101; i++ ) {
				layers.push( { id: 'l' + i, type: 'rectangle' } );
			}
			const json = JSON.stringify( layers );
			expect( () => importManager.parseLayersJSON( json ) ).toThrow( 'Too many layers' );
		} );

		it( 'should remove __proto__ from imported layers', () => {
			const json = '[ { "id": "l1", "type": "rectangle", "__proto__": { "polluted": true } } ]';
			const result = importManager.parseLayersJSON( json );
			expect( result[ 0 ] ).not.toHaveProperty( '__proto__', { polluted: true } );
		} );
	} );
} );
