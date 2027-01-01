/** @jest-environment jsdom */
require( '../../resources/ext.layers.editor/SelectionTransfer.js' );
require( '../../resources/ext.layers.editor/LayersValidator.js' );
require( '../../resources/ext.layers.editor/SelectionJson.js' );
require( '../../resources/ext.layers.editor/EditorClipboard.js' );

const { offer, stop, paste } = window.Layers.EditorClipboard;
const handle = '3'.repeat( 32 );
const layer = { id: 'same', type: 'rectangle', x: 10, y: 12, width: 40, height: 20, fill: '#DE780F' };

class Channel {
	constructor( name ) {
		this.name = name;
		Channel.open.add( this );
	}
	postMessage( data ) {
		for ( const other of Channel.open ) {
			if ( other !== this && other.name === this.name ) {
				Promise.resolve().then( () => other.onmessage( { data } ) );
			}
		}
	}
	close() { Channel.open.delete( this ); }
}

function tab( pageId ) {
	const session = { _owner: 'Page ' + pageId, _surfaceId: 'panel', _pageId: pageId,
		_revisionId: 11, getStatus: () => ( { phase: 'ready' } ) };
	const get = jest.fn( async ( { binding } ) => ( { layersread: {
		bindings: { [ binding ]: { pageId, surface: { id: 'panel' }, editUrl: '/edit', revisionId: 11 } }
	} } ) );
	const clipboardController = { clipboard: [ { ...layer } ], generateLayerId: () => 'new', commit: jest.fn() };
	const cm = { clipboardController, getSelectedLayerIds: () => [ 'same' ], canvas: { width: 500, height: 500 },
		getLayerBounds: l => ( { left: l.x, top: l.y, right: l.x + l.width, bottom: l.y + l.height } ) };
	cm.editor = { canvasManager: cm, page: 1, layers: [ layer ], config: { pageOwned: { owner: session._owner } },
		stateManager: { get: () => 'Station', getLayersVersion: () => 1, subscribe: jest.fn() },
		apiManager: { api: { get }, pageOwnedBridge: { session } } };
	return { cm, ready: () => true, get, commit: clipboardController.commit };
}

describe( 'Open editor clipboard', () => {
	const original = window.BroadcastChannel, oldMw = window.mw;
	let a, b, config;
	beforeEach( () => {
		window.BroadcastChannel = Channel;
		Channel.open = new Set();
		config = { wgUserName: 'Editor', wgUserId: 12, wgWikiID: 'local', wgLayersWikiImages: true };
		window.mw = { config: { get: k => config[ k ] }, msg: k => k, notify: jest.fn() };
		a = tab( 2 );
		b = tab( 5 );
	} );
	afterEach( () => {
		stop( a );
		stop( b );
		expect( Channel.open.size ).toBe( 0 );
		window.BroadcastChannel = original;
		window.mw = oldMw;
		delete window.Layers.WikiImages;
		jest.useRealTimers();
	} );

	test( 'immutable selection, matching original IDs, live access on both sides and one commit', async () => {
		offer( a, handle );
		a.cm.clipboardController.clipboard[ 0 ].fill = '#000';
		await paste( b, handle );
		expect( a.get ).toHaveBeenCalledTimes( 2 );
		expect( b.get ).toHaveBeenCalledWith( expect.objectContaining( { assertuser: 'Editor', binding: 'v1:5:panel' } ) );
		expect( b.commit ).toHaveBeenCalledTimes( 1 );
		expect( b.commit ).toHaveBeenCalledWith( [ { ...layer, id: 'new', x: 30, y: 32 }, layer ], [ 'new' ] );
		expect( a.commit ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'source access', () => a.get.mockResolvedValue( {} ) ],
		[ 'destination access', () => b.get.mockRejectedValue( new Error() ) ],
		[ 'source closes during authorization', () => b.get.mockImplementation( async () => stop( a ) ) ],
		[ 'page turn', () => { b.cm.editor.page++; } ],
		[ 'selection changes', () => { b.cm.getSelectedLayerIds = () => []; } ],
		[ 'destination changes', () => { b.cm.editor.stateManager.getLayersVersion = () => 2; } ],
		[ 'another shortcut', () => stop( b ) ],
		[ 'off page', () => { b.cm.canvas.width = 10; } ],
		[ 'set switch', () => { a.cm.editor.stateManager.get = () => 'Changed'; } ],
		[ 'read only', () => { b.cm.editor.config.pageOwned.readOnly = true; } ],
		[ 'combined limit', () => { config.wgLayersMaxLayerCount = 1; } ]
	] )( 'no edit on %s', async ( label, change ) => {
		offer( a, handle );
		const pending = paste( b, handle );
		change();
		await pending;
		expect( b.commit ).not.toHaveBeenCalled();
	} );

	test.each( [ 'wgUserId', 'wgWikiID', 'wgScriptPath', 'closed', 'new offer' ] )( 'isolate %s', async key => {
		jest.useFakeTimers();
		offer( a, handle );
		if ( key === 'closed' || key === 'new offer' ) {
			stop( a );
			if ( key === 'new offer' ) { offer( a, 'a'.repeat( 32 ) ); }
		} else {
			config[ key ] = 85;
		}
		const pending = paste( b, handle );
		jest.advanceTimersByTime( 8100 );
		await pending;
		expect( a.get ).not.toHaveBeenCalled();
		expect( b.commit ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-unavailable', expect.anything() );
	} );

	test( 'never copy rendered field values, retain only the reference', async () => {
		const field = { id: 'field', type: 'text', x: 4, y: 5, width: 40, height: 20, text: '\uFFFC',
			richText: [ { text: '\uFFFC', fieldRef: 'v1:' + 'a'.repeat( 64 ) } ] };
		a.cm.clipboardController.clipboard = [ field ];
		offer( a, handle );
		await paste( b, handle );
		expect( b.commit ).toHaveBeenCalledWith( [ { ...field, id: 'new', x: 24, y: 25 }, layer ], [ 'new' ] );
		stop( a );
		field.pageFieldText = 'private';
		offer( a, handle );
		await paste( b, handle );
		expect( b.commit ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'source', 'destination', 'confirmation' ] )( 'PDF limit at %s allows only manual retry', async role => {
		const editor = ( role === 'destination' ? b : a ).cm.editor;
		const checkClipboardAccess = jest.fn().mockResolvedValue( undefined );
		editor.config.pageOwned.pdfCreation = {};
		editor.apiManager.pageOwnedBridge = null;
		editor.apiManager.pageOwnedCreation = { checkClipboardAccess };
		if ( role === 'confirmation' ) { checkClipboardAccess.mockResolvedValueOnce( undefined ); }
		checkClipboardAccess.mockRejectedValueOnce( { code: 'ratelimited', info: 'private' } );
		const sent = jest.spyOn( Channel.prototype, 'postMessage' );
		try {
			offer( a, handle );
			await paste( b, handle );
			expect( b.commit ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalledTimes( 1 );
			expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-pdf-rate-limited', expect.anything() );
			expect( JSON.stringify( sent.mock.calls ) ).not.toContain( 'private' );
			expect( checkClipboardAccess ).toHaveBeenCalledTimes( role === 'confirmation' ? 2 : 1 );
			stop( a );
			const retry = '4'.repeat( 32 );
			offer( a, retry );
			await paste( b, retry );
			expect( b.commit ).toHaveBeenCalledTimes( 1 );
		} finally {
			sent.mockRestore();
		}
	} );

	test( 'a truthy refusal cannot confirm a transfer', async () => {
		const send = Channel.prototype.postMessage;
		const spy = jest.spyOn( Channel.prototype, 'postMessage' ).mockImplementation( function ( data ) {
			send.call( this, data === true ? { allowed: false } : data );
		} );
		try {
			offer( a, handle );
			await paste( b, handle );
			expect( b.commit ).not.toHaveBeenCalled();
			expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-unavailable', expect.anything() );
		} finally {
			spy.mockRestore();
		}
	} );

	test( 'other limits do not give PDF editing advice', async () => {
		b.get.mockRejectedValue( { code: 'ratelimited' } );
		offer( a, handle );
		await paste( b, handle );
		expect( b.commit ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-unavailable', expect.anything() );
	} );

	test.each( [ 'source', 'destination' ] )( 'an unsaved PDF %s needs current admission', async role => {
		const editor = ( role === 'source' ? a : b ).cm.editor;
		const checkClipboardAccess = jest.fn().mockResolvedValue( undefined );
		editor.config.pageOwned.pdfCreation = {};
		editor.apiManager.pageOwnedBridge = null;
		editor.apiManager.pageOwnedCreation = { checkClipboardAccess };
		offer( a, handle );
		await paste( b, handle );
		expect( checkClipboardAccess ).toHaveBeenCalledWith( 'Editor' );
		expect( checkClipboardAccess ).toHaveBeenCalledTimes( role === 'source' ? 2 : 1 );
		expect( b.commit ).toHaveBeenCalledTimes( 1 );
		checkClipboardAccess.mockRejectedValue( { code: 'permissiondenied' } );
		await paste( b, handle );
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-unavailable', expect.anything() );
		expect( b.commit ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'unchanged', 'exact', 'replaced', 'busy', 'turn', 'denied' ] )( 'PDF admission when %s', async mode => {
		const Integration = require( '../../resources/ext.layers.editor/PageOwnedPdfCreationIntegration.js' );
		const first = { source: { timestamp: '20260101010101' } };
		const controller = Object.create( Integration.prototype );
		let page = 1;
		const sourceKey = mode === 'exact' ? 'a'.repeat( 64 ) : undefined;
		controller.preparation = { target: { owner: 'Plant' }, selection: { start: 30 }, anchorSurface: first,
			context: sourceKey ? { exactSource: { sourceKey } } : {} };
		controller.canImport = () => mode !== 'busy';
		controller.host = { getStatus: () => ( { page } ) };
		controller.api = { post: jest.fn( async () => {
			if ( mode === 'denied' ) { throw new Error(); }
			if ( mode === 'turn' ) { page = 2; }
			return { anchorSurface: mode === 'replaced' ? { source: {} } : first };
		} ) };
		const reader = jest.fn( ( api, key ) => ( { read: opts => api.post( { ...opts,
			...( key === undefined ? {} : { sourcekey: key } ) } ) } ) );
		controller.classes = { PageOwnedPdfCreationReadClient: reader };
		const proof = controller.checkClipboardAccess( 'Editor' );
		if ( mode === 'unchanged' || mode === 'exact' ) {
			await expect( proof ).resolves.toBeUndefined();
			expect( reader ).toHaveBeenCalledWith( expect.any( Object ), sourceKey );
			expect( controller.api.post ).toHaveBeenCalledWith( {
				owner: 'Plant', selection: { start: 30 }, page: 1, assertuser: 'Editor',
				...( mode === 'exact' ? { sourcekey: sourceKey } : {} )
			} );
		} else {
			await expect( proof ).rejects.toThrow();
		}
	} );

	test.each( [ 'hidden', 'changed selection', 'allowed' ] )( 'final wiki image check after both reads: %s', async mode => {
		window.Layers.WikiImages = { prepare: async () => true, verify: jest.fn( async () => {
			if ( mode === 'hidden' && b.get.mock.calls.length ) { throw new Error(); }
			if ( mode === 'changed selection' ) { b.cm.getSelectedLayerIds = () => []; }
		} ) };
		a.cm.clipboardController.clipboard.push( { ...layer, type: 'image', id: 'photo',
			wikiImage: { pageId: 7, timestamp: '20260903145600', sha1: 'a'.repeat( 31 ) } } );
		let id = 0;
		b.cm.clipboardController.generateLayerId = () => 'new' + ++id;
		offer( a, handle );
		await paste( b, handle );
		const verify = window.Layers.WikiImages.verify;
		expect( verify ).toHaveBeenCalledTimes( 1 );
		expect( verify.mock.invocationCallOrder[ 0 ] ).toBeGreaterThan( b.get.mock.invocationCallOrder[ 0 ] );
		expect( verify.mock.invocationCallOrder[ 0 ] ).toBeGreaterThan( a.get.mock.invocationCallOrder[ 1 ] );
		expect( b.commit ).toHaveBeenCalledTimes( mode === 'allowed' ? 1 : 0 );
	} );

	test.each( [ 'close', 'switch' ] )( 'source %s during the final image check refuses all layers', async change => {
		jest.useFakeTimers();
		window.Layers.WikiImages = { prepare: async () => true, verify: jest.fn( async () => {
			if ( change === 'close' ) { stop( a ); }
			else { a.cm.editor.stateManager.get = () => 'Elsewhere'; }
		} ) };
		a.cm.clipboardController.clipboard = [ { ...layer, type: 'image',
			wikiImage: { pageId: 7, timestamp: '20260903145600', sha1: 'a'.repeat( 31 ) } } ];
		offer( a, handle );
		const pending = paste( b, handle );
		await jest.advanceTimersByTimeAsync( 8100 );
		await pending;
		expect( window.Layers.WikiImages.verify ).toHaveBeenCalledTimes( 1 );
		expect( a.get ).toHaveBeenCalledTimes( 2 );
		expect( b.commit ).not.toHaveBeenCalled();
		expect( mw.notify ).toHaveBeenCalledWith( 'layers-clipboard-unavailable', expect.anything() );
	} );
} );
