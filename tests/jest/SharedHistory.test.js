'use strict';

require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
const slide = require( '../fixtures/revisions/slide-document-v1.json' ).surfaces[ 0 ];

describe( 'Earlier shared layer history', () => {
	let root, ready, render, cleanup, previous, listeners;
	beforeEach( () => {
		previous = { ready: global.$, api: mw.Api, get: mw.config.get, msg: mw.msg,
			render: window.Layers.Viewer.renderPageOwnedRevision };
		root = document.createElement( 'section' );
		root.className = 'layers-shared-history';
		document.body.append( root );
		cleanup = jest.fn();
		render = jest.fn( () => cleanup );
		window.Layers.Viewer.renderPageOwnedRevision = render;
		mw.Api = jest.fn();
		mw.msg = jest.fn( key => key );
		ready = [];
		global.$ = callback => { ready.push( callback ); };
		listeners = jest.spyOn( window, 'addEventListener' );
	} );
	afterEach( () => {
		window.dispatchEvent( new Event( 'pagehide' ) );
		for ( const [ type, listener ] of listeners.mock.calls ) {
			if ( type === 'pageshow' ) {
				window.removeEventListener( type, listener );
			}
		}
		listeners.mockRestore();
		root.remove();
		global.$ = previous.ready;
		mw.Api = previous.api;
		mw.msg = previous.msg;
		mw.config.get = previous.get;
		window.Layers.Viewer.renderPageOwnedRevision = previous.render;
	} );
	function start( views ) {
		mw.config.get = jest.fn( key => key === 'wgLayersSharedHistoryViews' ? views : undefined );
		jest.isolateModules( () => {
			require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
			require( '../../resources/ext.layers/viewer/SharedHistory.js' );
		} );
		ready.forEach( callback => callback() );
	}
	function slot( caption ) {
		const figure = document.createElement( 'figure' );
		const label = document.createElement( 'figcaption' );
		label.textContent = caption;
		const host = document.createElement( 'div' );
		host.className = 'layers-shared-canvas';
		figure.append( label, host );
		root.append( figure );
		return host;
	}
	function saved( revisionId, kind = 'slide' ) {
		const layer = { ...slide.layers[ 0 ], text: 'Pressure {{reading}}' };
		return {
			owner: 'Legacy source', revisionId, surface: { ...slide, kind, layers: [ layer ] },
			source: kind === 'slide' ? undefined :
				{ url: 'https://example.org/archive/' + revisionId, width: 800, height: 600 }
		};
	}
	it( 'renders a retained slide with literal tokens and no page lookup or editor entry', () => {
		const host = slot( 'Version 13' );
		start( [ saved( 13 ) ] );
		expect( render ).toHaveBeenCalledTimes( 1 );
		expect( render.mock.calls[ 0 ][ 1 ].layers[ 0 ].text ).toBe( 'Pressure {{reading}}' );
		expect( host.querySelector( 'canvas' ).getAttribute( 'aria-label' ) ).toBe( 'Version 13' );
		expect( root.textContent ).toBe( 'Version 13' );
		expect( root.querySelector( 'button, a, .layers-viewer-overlay' ) ).toBeNull();
		expect( mw.config.get ).not.toHaveBeenCalledWith( 'wgLayersDrawingFields' );
		expect( mw.Api ).not.toHaveBeenCalled();
	} );
	it.each( [ 'image', 'pdf' ] )( 'keeps each %s with its caption and exact source', kind => {
		const hosts = [ slot( 'Earlier' ), slot( 'Later' ) ];
		hosts[ 1 ].setAttribute( 'aria-label', 'Later, page 2' );
		const pair = [ saved( 75, kind ), saved( 8, kind ) ];
		start( pair );
		expect( render ).toHaveBeenCalledTimes( 2 );
		for ( const [ index, host ] of hosts.entries() ) {
			const canvas = host.querySelector( 'canvas' );
			expect( render.mock.calls[ index ][ 0 ] ).toBe( canvas );
			expect( render.mock.calls[ index ][ 5 ] ).toEqual( pair[ index ].source );
			expect( canvas.getAttribute( 'aria-label' ) ).toBe( index ? 'Later, page 2' : 'Earlier' );
		}
		expect( mw.Api ).not.toHaveBeenCalled();
		window.dispatchEvent( new Event( 'pagehide' ) );
		expect( cleanup ).toHaveBeenCalledTimes( 2 );
		expect( root.querySelector( 'canvas' ) ).toBeNull();
		expect( root.textContent ).toBe( 'EarlierLater' );
		expect( listeners ).toHaveBeenCalledWith( 'pageshow', expect.any( Function ) );
	} );
	it( 'refuses a partial comparison instead of shifting the later version to the earlier host', () => {
		slot( 'Earlier' );
		slot( 'Later' );
		start( [ saved( 13 ) ] );
		expect( render ).not.toHaveBeenCalled();
		expect( root.querySelectorAll( 'canvas' ) ).toHaveLength( 0 );
		expect( root.textContent ).toContain( 'layers-page-history-render-failed' );
		expect( mw.Api ).not.toHaveBeenCalled();
	} );
	it( 'keeps the original position of an unavailable PDF without using a replacement', () => {
		const first = slot( 'Earlier' );
		const second = slot( 'Later' );
		start( [ { ...saved( 13, 'pdf' ), source: null }, saved( 14, 'pdf' ) ] );
		expect( first.textContent ).toBe( 'layers-page-history-render-failed' );
		expect( render ).toHaveBeenCalledTimes( 1 );
		expect( render.mock.calls[ 0 ][ 0 ] ).toBe( second.querySelector( 'canvas' ) );
		expect( mw.Api ).not.toHaveBeenCalled();
	} );
} );
