/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const vm = require( 'node:vm' );
const { installFinalCanvasText } = require( '../../tests/e2e/helpers/final-canvas-text' );
const { verifyRestoredProviderPaint } = require( '../../tests/e2e/helpers/restored-provider-paint' );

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
		goto: async url => { calls.push( [ 'goto', url ] ); }, evaluate,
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
		assert.deepEqual( await verifyRestoredProviderPaint( page, input ), { phase, paints: zones } );
		assert.deepEqual( calls, [ [ 'goto', input.article ] ] );
	}
} );

test( 'restored provider refuses stale identity, ambiguous inline paint, wrong exact words and wrong next PDF page', async () => {
	for ( const [ options, failure ] of [
		[ { stale: true }, /first \/ native current document/ ],
		[ { ambiguous: 'pump-in' }, /first \/ inline pump-in: timed out[\s\S]*"pump-in":\{"canvases":2/ ],
		[ { wrong: 'manual' }, /first \/ exact inline and full-size page 1 words[\s\S]*"other":1/ ],
		[ { wrongNext: true }, /first \/ full-size PDF next page: timed out/ ]
	] ) {
		const { page, input } = restoredProviderPage( options );
		await assert.rejects( verifyRestoredProviderPaint( page, input ), failure );
	}
} );
