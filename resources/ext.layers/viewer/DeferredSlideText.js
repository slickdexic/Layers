// A single queue for an article. Foreground painting remains the authority.
( function () {
	'use strict';

	const jobs = new Map();
	let frame = null;

	function schedule() {
		if ( frame === null && jobs.size && !document.hidden ) {
			frame = window.requestAnimationFrame( drain );
		}
	}
	function cancel( canvas ) {
		jobs.delete( canvas );
		if ( !jobs.size ) {
			document.removeEventListener( 'visibilitychange', schedule );
			if ( frame !== null ) { window.cancelAnimationFrame( frame ); frame = null; }
		}
	}
	function drain() {
		frame = null;
		if ( document.hidden ) { return; }
		const start = performance.now();
		const pending = Array.from( jobs.keys() ).sort( ( a, b ) =>
			a.compareDocumentPosition( b ) & 4 ? -1 : 1 );
		for ( const canvas of pending.slice( 0, 2 ) ) {
			const run = jobs.get( canvas );
			cancel( canvas );
			run?.();
			if ( performance.now() - start >= 4 ) { break; }
		}
		schedule();
	}

	function defer( canvas, host, prepare ) {
		const revision = host.dataset.layersRevision;
		const binding = host.dataset.layersBinding;
		let stopped = false;
		const request = () => {
			if ( stopped || jobs.has( canvas ) ) { return; }
			jobs.set( canvas, () => {
				if ( !stopped && canvas.isConnected && host.contains( canvas ) &&
					host.dataset.layersRevision === revision && host.dataset.layersBinding === binding ) {
					try {
						prepare( request );
					} catch ( error ) {
						// Leave the normal viewport, focus and print path available.
						window.Layers.Viewer.layerText.clear( canvas );
					}
				}
			} );
			document.addEventListener( 'visibilitychange', schedule );
			schedule();
		};
		request();
		return () => { stopped = true; cancel( canvas ); };
	}

	// Use the admitted renderer and its existing asset cache. No second read
	// or per-slide bitmap. The same ink and clipping tests run at full paint.
	function measure( canvas, surface, painter, fonts, refresh, printing = false ) {
		const { layerText, readerInk } = window.Layers.Viewer;
		const ctx = readerInk.context( canvas );
		if ( !ctx ) { return; }
		const scratch = ctx.canvas;
		const prior = painter.ctx;
		ctx.save();
		try {
			ctx.clearRect( 0, 0, scratch.width, scratch.height );
			ctx.direction = scratch.dir;
			painter.setContext( ctx );
			layerText.begin( scratch, surface.layers, surface.readingOrder, painter, true,
				printing ? { collect: [] } : null );
			for ( let i = surface.layers.length - 1; i >= 0; i-- ) {
				const layer = surface.layers[ i ];
				if ( !layer.hoverOnly && layer.visible !== false && layer.visible !== 0 && layer.type !== 'group' ) {
					layerText.select( scratch, layer );
					if ( [ 'text', 'textbox', 'callout' ].includes( layer.type ) ) {
						painter.drawLayer( layer );
					}
				}
			}
			if ( printing ) {
				return fonts?.status === 'loading' ? [] : layerText.printPlan( scratch );
			}
			if ( fonts?.status === 'loading' ) {
				layerText.clear( canvas );
				fonts.ready.then( refresh, refresh );
			} else {
				layerText.finish( scratch, null, canvas );
			}
		} finally {
			layerText.clear( scratch );
			painter.setContext( prior );
			ctx.restore();
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.slideText = { defer, measure };
}() );
