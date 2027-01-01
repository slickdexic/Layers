/* eslint-env node, browser */
'use strict';

/** Capture successful text paints by canvas identity, including detached native staging. */
function installFinalCanvasText() {
	const records = new WeakMap(), prototype = CanvasRenderingContext2D.prototype;
	const fill = prototype.fillText, clear = prototype.clearRect;
	prototype.fillText = function ( text, ...args ) {
		const result = fill.call( this, text, ...args );
		if ( typeof text === 'string' && text ) {
			if ( !records.has( this.canvas ) ) { records.set( this.canvas, new Set() ); }
			records.get( this.canvas ).add( text );
		}
		return result;
	};
	prototype.clearRect = function ( x, y, width, height ) {
		const result = clear.call( this, x, y, width, height );
		if ( x === 0 && y === 0 && width === this.canvas.width && height === this.canvas.height ) {
			records.delete( this.canvas );
		}
		return result;
	};
	// Credit only the uniquely identified, currently connected native view canvas.
	window.layersFinalCanvasText = ( selector, scope = document ) => {
		if ( scope !== document && !scope?.isConnected ) { return []; }
		const canvases = scope.querySelectorAll( selector );
		if ( canvases.length !== 1 || !canvases[ 0 ].isConnected ) { return []; }
		return Array.from( records.get( canvases[ 0 ] ) || [] );
	};
}

module.exports = { installFinalCanvasText };
