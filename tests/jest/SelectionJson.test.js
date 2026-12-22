/** @jest-environment jsdom */
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/LayersValidator.js' );
require( '../../resources/ext.layers.editor/SelectionJson.js' );

const { add, exportSelection } = window.Layers.SelectionJson;

describe( 'Selected JSON transfers', () => {
	let editor, manager, clipboard, layer, input, originalMw;
	const file = value => ( { size: 250, text: async () => JSON.stringify( value ) } );

	beforeEach( () => {
		originalMw = window.mw;
		window.mw = {
			msg: ( key, ...args ) => [ key, ...args ].join( ' ' ),
			config: { get: key => key === 'wgLayersWikiImages' ? true : undefined },
			notify: jest.fn()
		};
		manager = { triggerDownload: jest.fn(), showConfirmDialog: jest.fn().mockResolvedValue( true ) };
		clipboard = { generateLayerId: () => 'fresh', commit: jest.fn() };
		layer = { id: 'saved', type: 'rectangle', width: 10, height: 10, x: 3, y: 4 };
		input = { ...layer, id: 'incoming', x: 24 };
		editor = {
			layers: [ layer ], page: 1, pageCount: 2,
			stateManager: { getLayersVersion: () => 1, get: () => 'Valve' },
			config: { pageOwned: { owner: 'Alpha' } },
			canvasManager: { clipboardController: clipboard, getSelectedLayerIds: () => [ 'saved' ] },
			toolbar: { importExportManager: manager }
		};
	} );

	afterEach( () => {
		window.mw = originalMw;
		delete window.Layers.WikiImages;
	} );

	test( 'selection export omits the sibling, import adds one fresh ID without translating', async () => {
		editor.layers.push( input );
		await exportSelection( editor );
		expect( JSON.parse( manager.triggerDownload.mock.calls[ 0 ][ 0 ] ) ).toEqual( [ layer ] );
		await add( editor, file( [ input ] ) );
		expect( manager.showConfirmDialog.mock.calls[ 0 ][ 0 ].message ).toContain( '1 Alpha — Valve' );
		expect( clipboard.commit ).toHaveBeenCalledTimes( 1 );
		expect( clipboard.commit ).toHaveBeenCalledWith( [ { ...input, id: 'fresh' }, layer, input ], [ 'fresh' ] );
	} );

	test( 'cancel keeps the set intact and does not issue an error', async () => {
		manager.showConfirmDialog.mockResolvedValue( false );
		await add( editor, file( [ input ] ) );
		expect( manager.showConfirmDialog ).toHaveBeenCalledTimes( 1 );
		expect( clipboard.commit ).not.toHaveBeenCalled();
		expect( mw.notify ).not.toHaveBeenCalled();
	} );

	test.each( [ 'turn', 'edit', 'closed', 'permission' ] )( 'refuses after %s during confirmation', async reason => {
		manager.showConfirmDialog.mockImplementation( () => {
			if ( reason === 'turn' ) {
				editor.page = 2;
			} else if ( reason === 'edit' ) {
				editor.stateManager.getLayersVersion = () => 2;
			} else if ( reason === 'closed' ) {
				editor.isDestroyed = true;
			} else {
				editor.config.pageOwned.readOnly = true;
			}
			return true;
		} );
		await add( editor, file( [ input ] ) );
		expect( manager.showConfirmDialog ).toHaveBeenCalledTimes( 1 );
		expect( clipboard.commit ).not.toHaveBeenCalled();
	} );

	test.each( [
		{ type: 'unknown' }, { parentGroup: 'absent' }, { type: 'group', children: [ 'absent' ] },
		{ type: 'image', src: 'https://example.invalid/test' }, { type: 'image', wikiImage: {} },
		{ type: 'rectangle', height: undefined }, { type: 'group', children: 'bad' },
		{ richText: [ { fieldRef: 'wrong', text: 'stored value' } ] }
	] )( 'invalid selection rejected in full %#', async props => {
		await add( editor, file( [ { ...input, ...props } ] ) );
		expect( clipboard.commit ).not.toHaveBeenCalled();
		expect( manager.showConfirmDialog ).not.toHaveBeenCalled();
		expect( editor.layers ).toEqual( [ layer ] );
		expect( mw.notify ).toHaveBeenCalled();
	} );

	test( 'refuses an oversized file without reading it', async () => {
		const text = jest.fn();
		await add( editor, { size: 2097153, text } );
		expect( text ).not.toHaveBeenCalled();
		expect( clipboard.commit ).not.toHaveBeenCalled();
	} );

	test( 'a denied upload prevents import and export even after earlier preparation', async () => {
		const pin = { pageId: 12, timestamp: '20261014000001', sha1: 'a'.repeat( 31 ) };
		Object.assign( layer, { type: 'image', wikiImage: pin } );
		const verify = jest.fn().mockRejectedValue( new Error() );
		window.Layers.WikiImages = { prepare: jest.fn().mockResolvedValue( true ), verify };
		await add( editor, file( [ layer ] ) );
		await exportSelection( editor );
		expect( verify ).toHaveBeenCalledTimes( 2 );
		expect( manager.triggerDownload ).not.toHaveBeenCalled();
		expect( clipboard.commit ).not.toHaveBeenCalled();
	} );

	test.each( [
		{ link: 'Valve' },
		{ type: 'textbox', text: 'Valve', richText: [ { text: 'Valve', style: { link: 'Valve' } } ] }
	] )( 'keep valid links on page-owned sets and refuse the whole legacy import before confirmation %j', async link => {
		const list = [ input, { ...input, id: 'linked', ...link } ];
		expect( window.Layers.SelectionJson.parse( editor, JSON.stringify( list ) ) ).toEqual( list );
		delete editor.config.pageOwned;
		await add( editor, file( list ) );
		expect( manager.showConfirmDialog ).not.toHaveBeenCalled();
		expect( clipboard.commit ).not.toHaveBeenCalled();
		expect( window.Layers.SelectionJson.parse( editor, JSON.stringify( [ input ] ) ) ).toEqual( [ input ] );
	} );
} );
