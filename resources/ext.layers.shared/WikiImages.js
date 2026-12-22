/** Private image pixels live outside layer objects, draft storage and revision snapshots. */
( function () {
	'use strict';

	const rendered = new WeakMap(), editor = new Map();
	const key = pin => [ pin.pageId, pin.timestamp, pin.sha1 ].join( ':' );
	const has = layers => layers?.some( layer => layer.wikiImage );
	const prime = ( pin, image ) => editor.set( key( pin ), image );
	const get = pin => rendered.has( pin ) ? rendered.get( pin ) : editor.get( key( pin ) );

	function request( bundle, surface, layer, signal, check = false ) {
		const pin = layer.wikiImage;
		const query = new URLSearchParams( {
			action: 'layerswikiimage', format: 'json', ...( check ? { check: 1, formatversion: 2 } : {} ),
			...( bundle ? { ownerid: bundle.pageId, revid: bundle.revisionId,
				surface: surface.id, layer: layer.id } : {} ),
			pageid: pin.pageId, timestamp: pin.timestamp, sha1: pin.sha1
		} );
		return fetch( mw.util.wikiScript( 'api' ) + '?' + query,
			{ mode: 'same-origin', redirect: 'error', cache: 'no-store', signal } );
	}

	async function load( bundle, surface, layer, signal, failures ) {
		const response = await request( bundle, surface, layer, signal );
		if ( bundle && response.status === 429 ) {
			failures.limited = true;
			return null;
		}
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
	async function prepare( bundle, surface, signal, editing = false, failures = {} ) {
		const pending = surface.layers.filter( layer => layer.wikiImage );
		const worker = async () => {
			while ( pending.length && !signal?.aborted ) {
				const layer = pending.shift(), pin = layer.wikiImage;
				// Only an editor's new selection can lack a stored layer. Never retry a denied read as a preview.
				const unsaved = editing && bundle.saved && !bundle.saved.some( saved =>
					saved.id === layer.id && saved.wikiImage && key( saved.wikiImage ) === key( pin ) );
				const image = await load( unsaved ? null : bundle, surface, layer, signal, failures ).catch( () => {
					failures.unavailable = true;
					return null;
				} );
				if ( signal?.aborted ) { return; }
				if ( editing ) {
					prime( pin, image );
				} else {
					rendered.set( pin, image );
					if ( !image ) {
						layer.visible = false;
						delete layer.link;
						delete layer.hoverText;
					}
				}
			}
		};
		await Promise.all( Array.from( { length: Math.min( pending.length, 4 ) }, worker ) );
		return !failures.limited && !failures.unavailable && !signal?.aborted;
	}

	// Keep all images in an editor selection on one permission read. Never send layer text or pixels.
	async function verifySelection( pins ) {
		const body = new URLSearchParams( { action: 'layerswikiimage', check: 1,
			format: 'json', formatversion: 2, pins: JSON.stringify( pins ) } );
		try {
			const response = await fetch( mw.util.wikiScript( 'api' ), {
				method: 'POST', mode: 'same-origin', redirect: 'error', cache: 'no-store', body
			} );
			const grant = response.ok && ( await response.json() ).layerswikiimage;
			if ( grant?.allowed === true && grant.count === pins.length && pins.every( get ) ) { return; }
		} catch ( error ) { /* No partial grants. */ }
		throw new Error( 'layers-wiki-image-export' );
	}

	// Check again immediately before releasing an export. New, unsaved selections use editor access.
	async function verify( viewer, layers ) {
		if ( !viewer ) {
			const pins = layers.filter( l => l.wikiImage ).map( l => l.wikiImage );
			if ( pins.length > 1 ) { return verifySelection( pins ); }
		}
		const pages = viewer ? viewer.pages : [ { surface: { layers } } ];
		for ( const { surface } of pages ) {
			for ( const layer of surface?.layers || [] ) {
				const pin = layer.wikiImage;
				if ( !pin ) { continue; }
				try {
					const response = await request( viewer, surface, layer, undefined, true );
					const allowed = response.ok && ( await response.json() ).layerswikiimage?.allowed === true;
					if ( allowed && ( viewer || get( pin ) ) ) { continue; }
				} catch ( error ) { /* Fail closed on an unavailable permission check. */ }
				throw new Error( 'layers-wiki-image-export' );
			}
		}
	}

	// Aggregate across workers. A limit must not mask a separate missing or restricted upload.
	function warning( failures, editing = false ) {
		const messages = [];
		if ( failures.limited ) {
			messages.push( editing ? mw.msg( 'layers-wiki-image-editor-limit' ) : mw.msg( 'layers-wiki-image-view-limit' ) );
		}
		if ( failures.unavailable ) { messages.push( mw.msg( 'layers-wiki-image-incomplete' ) ); }
		return messages.join( ' ' );
	}

	function notify( failures, editing = false, exporting = false ) {
		const message = exporting && !failures?.limited ? mw.msg( 'layers-wiki-image-export' ) :
			warning( failures, editing );
		// The full-screen editor makes MediaWiki's notification area inert.
		if ( editing ) { window.layersAnnouncer?.announceError( message ); }
		mw.notify( message, {
			type: exporting ? 'error' : 'warn',
			tag: editing ? 'layers-image-editor' : 'layers-image-viewer',
			classes: 'layers-wiki-image-notice'
		} );
	}

	function inline( canvas, surface, bundle, draw, failure ) {
		const controller = new AbortController(), failures = {};
		let dispose;
		prepare( bundle, surface, controller.signal, false, failures ).then( complete => {
			if ( controller.signal.aborted ) { return; }
			if ( !complete ) {
				canvas.nextElementSibling.textContent = warning( failures );
			}
			dispose = draw();
		} ).catch( failure );
		return () => {
			controller.abort();
			dispose?.();
		};
	}

	// Draft recovery, Import and history can replace layers without reopening the editor.
	// Track membership only. Moving, formatting and reordering must not fetch the file again.
	function openEditor( bridge, layers ) {
		bridge.stopWikiImages?.();
		let active = new Map(), controller;
		const refresh = next => {
			if ( !active.size && !has( next ) ) { return; }
			const refs = ( next || [] ).filter( layer => layer.wikiImage );
			const pins = new Map( refs.map( layer => [ layer.id, key( layer.wikiImage ) ] ) );
			if ( pins.size === active.size && refs.every( layer => active.get( layer.id ) === pins.get( layer.id ) ) ) { return; }
			controller?.abort();
			const retained = new Set( pins.values() );
			for ( const value of active.values() ) {
				if ( !retained.has( value ) ) { editor.delete( value ); }
			}
			active = pins;
			const missing = refs.filter( layer => !get( layer.wikiImage ) );
			if ( !missing.length ) { return; }
			controller = new AbortController();
			loadEditor( bridge, missing, controller.signal );
		};
		// An explicit page turn always checks the new member, even for an identical upload.
		editor.clear();
		refresh( layers );
		const unsubscribe = bridge.editor.stateManager.subscribe( 'layers', refresh );
		bridge.stopWikiImages = () => {
			unsubscribe();
			controller?.abort();
			editor.clear();
		};
	}

	async function loadEditor( bridge, layers, signal ) {
		const { editor: instance } = bridge, bundle = bridge.session.getWikiImageContext();
		const failures = {};
		const complete = await prepare( bundle, { id: bundle.id, layers }, signal, true, failures );
		if ( signal.aborted || instance.isDestroyed ) { return; }
		if ( !complete ) { notify( failures, true ); }
		instance.canvasManager?.redraw();
	}

	window.Layers = window.Layers || {};
	window.Layers.WikiImages = { has, prepare, prime, get, inline, verify, warning, notify, openEditor, clear: () => editor.clear() };
}() );
