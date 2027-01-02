/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const vm = require( 'node:vm' );
const { installFinalCanvasText } = require( '../../tests/e2e/helpers/final-canvas-text' );
const { verifyRestoredProviderPaint, assertRestoredReadback } = require( '../../tests/e2e/helpers/restored-provider-paint' );

test( 'detached exact canvas paint is recognized only on the connected final canvas and cleared generations are discarded', () => {
	class Context {
		constructor( canvas ) { this.canvas = canvas; }
		fillText( value ) { if ( value === 'failed' ) { throw new Error( 'draw failed' ); } }
		clearRect() {}
	}
	const canvas = { width: 800, height: 600, isConnected: false };
	const other = { ...canvas };
	const context = new Context( canvas ), unrelated = new Context( other );
	let matching = [];
	const sandbox = { CanvasRenderingContext2D: Context, window: {}, document: { querySelectorAll: () => matching } };
	vm.runInNewContext( '(' + installFinalCanvasText.toString() + ')()', sandbox );
	const words = () => Array.from( sandbox.window.layersFinalCanvasText( '#exact canvas' ) );
	context.fillText( '12 bar' );
	unrelated.fillText( 'unrelated' );
	assert.deepEqual( words(), [] );
	canvas.isConnected = true; matching = [ canvas ];
	assert.deepEqual( words(), [ '12 bar' ] );
	const scope = { isConnected: true, querySelectorAll: () => [ canvas ] };
	assert.deepEqual( Array.from( sandbox.window.layersFinalCanvasText( 'canvas', scope ) ), [ '12 bar' ] );
	scope.isConnected = false;
	assert.deepEqual( Array.from( sandbox.window.layersFinalCanvasText( 'canvas', scope ) ), [] );
	matching = [ canvas, other ]; assert.deepEqual( words(), [] );
	matching = [ canvas ];
	assert.throws( () => context.fillText( 'failed' ) );
	context.fillText( '12 bar' ); context.clearRect( 0, 0, 10, 10 );
	assert.deepEqual( words(), [ '12 bar' ] );
	context.clearRect( 0, 0, 800, 600 ); context.fillText( '8 bar' );
	assert.deepEqual( words(), [ '8 bar' ] );
	canvas.isConnected = false; assert.deepEqual( words(), [] );
} );

function restoredProviderPage( options = {} ) {
	const zones = { 'pump-in': [ '12 bar', '51 psi' ], 'pump-out': [ '26 psi', '8 bar' ],
		manual: [ '12 bar', '34 psi' ], large: [ '12 bar', '34 psi' ] };
	const canvases = Object.fromEntries( Object.keys( zones ).map( id => [ id,
		{ width: 800, height: 600, isConnected: false } ] ) );
	class Context {
		constructor( canvas ) { this.canvas = canvas; }
		fillText() {}
		clearRect() {}
	}
	const config = { wgArticleId: 7, wgPageName: 'Synthetic_SOP', wgRevisionId: options.stale ? 15 : 16,
		wgCurRevisionId: 16, wgAction: 'view' };
	const mw = { config: { get: key => config[ key ] } };
	const document = { querySelectorAll: selector => {
		const key = selector.match( /^#(pump-in|pump-out|manual) \.layers-bound-file-view canvas\.ext-layers-historical-canvas$/ )?.[ 1 ] ||
			( selector === '.layers-lightbox-overlay.layers-lightbox-visible canvas.layers-viewer-canvas' ? 'large' : null );
		const canvas = canvases[ key ];
		if ( !canvas?.isConnected ) { return []; }
		return options.ambiguous === key ? [ canvas, { ...canvas } ] : [ canvas ];
	} };
	const sandbox = { CanvasRenderingContext2D: Context, window: { mw }, mw, document };
	vm.runInNewContext( '(' + installFinalCanvasText.toString() + ')()', sandbox );
	const contexts = Object.fromEntries( Object.entries( canvases ).map( ( [ id, canvas ] ) => [ id, new Context( canvas ) ] ) );
	// Native staging renders before any of the final canvases become connected.
	for ( const [ id, values ] of Object.entries( zones ) ) {
		for ( const word of options.wrong === id ? [ '12 bar', 'wrong' ] : values ) { contexts[ id ].fillText( word ); }
	}
	const calls = [];
	const evaluate = ( callback, input ) => {
		sandbox.input = input;
		return JSON.parse( JSON.stringify( vm.runInNewContext( '(' + callback.toString() + ')(input)', sandbox ) ) );
	};
	const page = {
		goto: async url => { calls.push( [ 'goto', url ] ); return { status: () => options.httpStatus || 200 }; }, evaluate,
		waitForFunction: async ( callback, input ) => {
			if ( !evaluate( callback, input ) ) { throw Object.assign( new Error(), { name: 'TimeoutError' } ); }
		},
		locator: selector => ( {
			scrollIntoViewIfNeeded: async () => { canvases[ selector.slice( 1 ) ].isConnected = true; },
			first: () => ( { hover: async () => {} } ),
			click: async () => {
				if ( selector === '#manual .layers-viewer-overlay-btn--view' ) {
					canvases.large.isConnected = true;
				} else if ( selector === '.layers-lightbox-page-next' ) {
					contexts.large.clearRect( 0, 0, 800, 600 );
					contexts.large.fillText( options.wrongNext ? '12 bar' : '8 bar' );
				} else { throw new Error( 'Unexpected synthetic control' ); }
			}
		} )
	};
	return { page, calls, zones, input: { article: 'test-native-current', phase: 'first',
		owner: 'Synthetic SOP', pageId: 7, revision: 16 } };
}

test( 'restored provider records staged final inline and large PDF canvases on every ordinary native visit', async () => {
	for ( const phase of [ 'first', 'repeat', 'fresh' ] ) {
		const { page, calls, zones, input } = restoredProviderPage();
		input.phase = phase;
		assert.deepEqual( await verifyRestoredProviderPaint( page, input ), { phase, paints: zones, nativeDocumentStatus: 200 } );
		assert.deepEqual( calls, [ [ 'goto', input.article ] ] );
	}
	const { page, input } = restoredProviderPage( { httpStatus: 304 } );
	input.phase = 'repeat';
	assert.equal( ( await verifyRestoredProviderPaint( page, input ) ).nativeDocumentStatus, 304 );
} );

test( 'restored provider refuses stale identity, ambiguous inline paint, wrong exact words and wrong next PDF page', async () => {
	for ( const [ options, failure ] of [
		[ { httpStatus: 429 }, /first \/ ordinary current navigation/ ],
		[ { httpStatus: 304 }, /first \/ ordinary current navigation/ ],
		[ { stale: true }, /first \/ native current document/ ],
		[ { ambiguous: 'pump-in' }, /first \/ inline pump-in: timed out[\s\S]*"pump-in":\{"canvases":2/ ],
		[ { wrong: 'manual' }, /first \/ exact inline and full-size page 1 words[\s\S]*"other":1/ ],
		[ { wrongNext: true }, /first \/ full-size PDF next page: timed out/ ]
	] ) {
		const { page, input } = restoredProviderPage( options );
		await assert.rejects( verifyRestoredProviderPaint( page, input ), failure );
	}
} );

test( 'aggregate restored readback requires exact three ordinary visits and complete independent saved-source allowance evidence', () => {
	const state = issued => ( { issued, pending: 0, refused: 0, dropped: 0 } );
	const retained = { owner: 'Synthetic SOP', revision: 16, pageId: 7 };
	const { zones } = restoredProviderPage();
	const restored = { ...retained, readbacks: [ 'first', 'repeat', 'fresh' ].map( ( phase, i ) => ( {
		phase, paints: zones, nativeDocumentStatus: 200, rateWindow: {
			waiting: 60999, elapsed: 61100, nativeHeadExact: true, pageId: 7, revision: 16,
			beforeWindow: state( i * 2 ), afterWindow: state( i * 2 ), afterRead: state( ( i + 1 ) * 2 )
		}
	} ) ), rateTraffic: { scope: 'hosted provider browser requests', dropped: 0,
		observations: Array.from( { length: 6 }, ( _, i ) => ( { document: 'article', method: 'GET',
			route: i % 2 ? 'pdf' : 'image', status: 200, failed: false } ) ),
		counts: { 'article|GET|image|200|none': 3, 'article|GET|pdf|200|none': 3 }
	} };
	assertRestoredReadback( restored, retained );
	// A legacy native rendition can paint exact image/preview bytes without a pinned image REST GET.
	const legacy = structuredClone( restored );
	legacy.readbacks.forEach( ( item, i ) => {
		item.rateWindow.beforeWindow = state( i );
		item.rateWindow.afterWindow = state( i );
		item.rateWindow.afterRead = state( i + 1 );
	} );
	legacy.rateTraffic.observations = legacy.rateTraffic.observations.filter( record => record.route === 'pdf' );
	legacy.rateTraffic.counts = { 'article|GET|pdf|200|none': 3 };
	assertRestoredReadback( legacy, retained );
	const completedPaint = structuredClone( restored );
	completedPaint.rateTraffic.observations[ 2 ].failed = true;
	assertRestoredReadback( completedPaint, retained );
	for ( const corrupt of [
		value => { value.pageId++; },
		value => { value.readbacks[ 1 ].rateWindow.elapsed = 1000; },
		value => { value.readbacks[ 1 ].rateWindow.afterWindow.issued++; },
		value => { value.readbacks[ 2 ].rateWindow.afterRead.refused++; },
		value => { value.readbacks[ 0 ].nativeDocumentStatus = 304; },
		value => { value.rateTraffic.observations[ 2 ].status = 429; },
		value => { value.rateTraffic.observations[ 2 ].status = 206; },
		value => { value.rateTraffic.observations[ 2 ].status = null; },
		value => { value.rateTraffic.counts[ 'article|GET|image|200|none' ]--; },
		value => { value.rateTraffic.dropped++; }
	] ) {
		const wrong = structuredClone( restored );
		corrupt( wrong );
		assert.throws( () => assertRestoredReadback( wrong, retained ) );
	}
} );
