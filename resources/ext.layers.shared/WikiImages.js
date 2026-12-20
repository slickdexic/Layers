/** Private image pixels live outside layer objects, draft storage and revision snapshots. */
( function () {
	'use strict';

	const rendered = new WeakMap(), editor = new Map();
	const key = pin => [ pin.pageId, pin.timestamp, pin.sha1 ].join( ':' );
	const has = layers => layers?.some( layer => layer.wikiImage );
	const prime = ( pin, image ) => editor.set( key( pin ), image );
	const get = pin => rendered.has( pin ) ? rendered.get( pin ) : editor.get( key( pin ) );

	async function load( bundle, surface, layer, signal ) {
		const pin = layer.wikiImage;
		const query = new URLSearchParams( {
			action: 'layerswikiimage', format: 'json',
			...( bundle ? { ownerid: bundle.pageId, revid: bundle.revisionId,
				surface: surface.id, layer: layer.id } : {} ),
			pageid: pin.pageId, timestamp: pin.timestamp, sha1: pin.sha1
		} );
		const response = await fetch( mw.util.wikiScript( 'api' ) + '?' + query,
			{ mode: 'same-origin', redirect: 'error', cache: 'no-store', signal } );
		if ( !response.ok || !/^image\/(png|jpeg)$/.test( response.headers.get( 'content-type' )?.split( ';' )[ 0 ].trim().toLowerCase() ) ) {
			throw new Error( 'layers-wiki-image-incomplete' );
		}
		const url = URL.createObjectURL( await response.blob() );
		try {
			const image = new Image();
			image.src = url;
			await image.decode();
			return image;
		} finally {
			URL.revokeObjectURL( url );
		}
	}

	// Mutate only a private display copy. A missing image must not leave an invisible link target.
	async function prepare( bundle, surface, signal, editing = false ) {
		const pending = surface.layers.filter( layer => layer.wikiImage );
		let complete = true;
		const worker = async () => {
			while ( pending.length && !signal?.aborted ) {
				const layer = pending.shift(), pin = layer.wikiImage;
				try {
					// Only an editor's new selection can lack a stored layer. Never retry a denied read as a preview.
					const unsaved = editing && bundle.saved && !bundle.saved.some( saved =>
						saved.id === layer.id && saved.wikiImage && key( saved.wikiImage ) === key( pin ) );
					const image = await load( unsaved ? null : bundle, surface, layer, signal );
					if ( signal?.aborted ) { return; }
					if ( editing ) {
						prime( pin, image );
					} else {
						rendered.set( pin, image );
					}
				} catch ( error ) {
					if ( signal?.aborted ) { return; }
					complete = false;
					if ( editing ) {
						editor.delete( key( pin ) );
					} else {
						rendered.set( pin, null );
						layer.visible = false;
						delete layer.link;
						delete layer.hoverText;
					}
				}
			}
		};
		await Promise.all( Array.from( { length: Math.min( pending.length, 4 ) }, worker ) );
		return complete && !signal?.aborted;
	}

	// Check again immediately before releasing an export. New, unsaved selections use editor access.
	async function verify( viewer, layers ) {
		const pages = viewer ? viewer.pages : [ { surface: { layers } } ];
		for ( const { surface } of pages ) {
			for ( const layer of surface?.layers || [] ) {
				const pin = layer.wikiImage;
				if ( !pin ) { continue; }
				const target = viewer ? { ownerid: viewer.pageId, revid: viewer.revisionId,
					surface: surface.id, layer: layer.id } : {};
				try {
					const query = new URLSearchParams( { action: 'layerswikiimage', format: 'json', formatversion: 2, check: 1,
						...target, pageid: pin.pageId, timestamp: pin.timestamp, sha1: pin.sha1 } );
					const response = await fetch( mw.util.wikiScript( 'api' ) + '?' + query,
						{ mode: 'same-origin', redirect: 'error', cache: 'no-store' } );
					if ( response.ok && ( await response.json() ).layerswikiimage?.allowed === true &&
						( viewer || get( pin ) ) ) {
						continue;
					}
				} catch ( error ) { /* Fail closed on an unavailable permission check. */ }
				throw new Error( 'layers-wiki-image-export' );
			}
		}
	}

	function inline( canvas, surface, bundle, draw, failure ) {
		const controller = new AbortController();
		let dispose;
		prepare( bundle, surface, controller.signal ).then( complete => {
			if ( controller.signal.aborted ) { return; }
			if ( !complete ) {
				canvas.nextElementSibling.textContent = mw.msg( 'layers-wiki-image-incomplete' );
			}
			dispose = draw();
		} ).catch( failure );
		return () => {
			controller.abort();
			dispose?.();
		};
	}

	function openEditor( bridge, layers ) {
		bridge.wikiImageRequest?.abort();
		if ( !has( layers ) ) { return; }
		const controller = new AbortController();
		bridge.wikiImageRequest = controller;
		const { editor: instance } = bridge, bundle = bridge.session.getWikiImageContext();
		for ( const layer of layers ) {
			if ( layer.wikiImage ) { editor.delete( key( layer.wikiImage ) ); }
		}
		prepare( bundle, { id: bundle.id, layers }, controller.signal, true )
			.then( complete => {
				if ( !controller.signal.aborted && !instance.isDestroyed ) {
					if ( !complete ) {
						mw.notify( mw.msg( 'layers-wiki-image-incomplete' ), { type: 'warn' } );
					}
					instance.canvasManager?.redraw();
				}
			} );
	}

	window.Layers = window.Layers || {};
	window.Layers.WikiImages = { has, prepare, prime, get, inline, verify, openEditor, clear: () => editor.clear() };
}() );
