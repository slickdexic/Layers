/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const vm = require( 'node:vm' );
const { installFinalCanvasText } = require( '../../tests/e2e/helpers/final-canvas-text' );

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
