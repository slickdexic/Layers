/** Start the existing authorized read independently of renderer initialization. */
( function () {
	'use strict';
	const HOSTS = '.layers-bound-slide, img.layers-bound-file:not([data-layers-pdf-preview]), .layers-bound-file-view';
	let record = null, closed = false;
	function prepare() {
		if ( closed || typeof mw === 'undefined' || typeof mw.Api !== 'function' ||
			mw.config.get( 'wgAction' ) !== 'view' || mw.config.get( 'wgLayersFormPreview' ) ||
			document.getElementById( 'layers-history-container' ) ||
			document.querySelector( '.layers-drawing-diff-view' ) ) {
			return;
		}
		const owner = mw.config.get( 'wgPageName' ), revisionId = mw.config.get( 'wgRevisionId' );
		if ( typeof owner !== 'string' || !owner || !Number.isInteger( revisionId ) || revisionId <= 0 ) {
			return;
		}
		const bindings = [], hosts = new Map();
		let exactSource = false;
		document.querySelectorAll( HOSTS ).forEach( host => {
			const binding = host.getAttribute( 'data-layers-binding' );
			if ( binding && host.getAttribute( 'data-layers-revision' ) === String( revisionId ) ) {
				hosts.set( host, binding );
				exactSource ||= host.hasAttribute( 'data-layers-exact-binding' );
				if ( !bindings.includes( binding ) ) { bindings.push( binding ); }
			}
		} );
		if ( !bindings.length ) { return; }
		try {
			const api = new mw.Api(), batches = [];
			for ( let i = 0; i < bindings.length; i += 50 ) {
				const selected = bindings.slice( i, i + 50 );
				const batch = { bindings: selected };
				try {
					batch.pending = Promise.resolve( api.get( { action: 'layersread', formatversion: 2, owner,
						revid: revisionId, binding: selected, controls: 1, ...( exactSource ? { exactsource: true } : {} ) } ) )
						.then( response => response?.layersread?.bindings || {} )
						.catch( code => {
							batch.rateLimited = code === 'ratelimited';
							return {};
						} );
				} catch ( error ) { batch.pending = Promise.resolve( {} ); }
				batches.push( batch );
			}
			record = { root: document, owner, revisionId, bindings, hosts, batches, exactSource };
		} catch ( error ) { /* The existing bootstrap remains the fallback if preparation is unavailable. */ }
	}
	const reader = {
		take( root, owner, revisionId, bindings, hosts, exactSource = false ) {
			if ( !record || record.root !== root ) { return null; }
			const captured = record; record = null;
			// Older renderer modules pass only the binding list and accept a batches object.
			const sameHosts = !hosts || ( captured.hosts.size === hosts.size &&
				Array.from( hosts ).every( ( [ node, id ] ) => captured.hosts.get( node ) === id ) );
			return !closed && sameHosts && exactSource === captured.exactSource &&
				captured.owner === owner && captured.revisionId === revisionId &&
				captured.bindings.length === bindings.length &&
				bindings.every( ( binding, index ) => captured.bindings[ index ] === binding ) ?
				{ batches: captured.batches } : null;
		}
	};
	window.Layers = window.Layers || {};
	window.Layers.InlineRead = reader;
	window.addEventListener( 'pagehide', () => { closed = true; record = null; }, { once: true } );
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', prepare, { once: true } );
	} else {
		prepare();
	}
}() );
