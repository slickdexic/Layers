/** Plan whole selections before publishing any change to the editor. */
( function () {
	'use strict';
	const rasterLimits = window.Layers?.RasterImageLimits ||
		( typeof module !== 'undefined' && module.exports ? require( '../ext.layers.shared/RasterImageLimits.js' ) : null );

	const limit = ( name, fallback ) => Number( window.mw?.config?.get?.( name ) ) || fallback;
	const clone = layer => JSON.parse( JSON.stringify( layer ) );

	// The server and browser can write the same JSON properties in different orders.
	// Compare keys in place. Array indices still determine layer and point order.
	function equal( a, b ) {
		if ( a === b ) { return true; }
		if ( !a || !b || typeof a !== 'object' || typeof b !== 'object' ) { return false; }
		if ( Array.isArray( a ) !== Array.isArray( b ) || ( Array.isArray( a ) && a.length !== b.length ) ) {
			return false;
		}
		const keys = Object.keys( a );
		return keys.length === Object.keys( b ).length && keys.every( key =>
			Object.prototype.hasOwnProperty.call( b, key ) && equal( a[ key ], b[ key ] ) );
	}

	function check( condition ) {
		if ( !condition ) {
			throw new Error( 'Invalid layer transfer' );
		}
	}

	// Mirror the literal-text checks on Save without modifying the text.
	function safeLiteral( text, allowFields = false ) {
		if ( /^@|[\u200B\u200E\u200F\u202A-\u202E\uFEFF]/.test( text ) ||
			( !allowFields && text.includes( '\uFFFC' ) ) ) { return false; }
		const tags = /<\s*\/?\s*(?:script|style|iframe|object|embed|form|input|textarea|select|link|meta|base|img|svg|math)\b/i;
		const protocols = /(?:javascript|vbscript|data|about|chrome(?:-extension)?|ms-its|mhtml|file)\s*:/i;
		for ( let i = 0; i < 8; i++ ) {
			if ( tags.test( text ) || protocols.test( text ) || /\bon\w+\s*=/i.test( text ) ) { return false; }
			const decoded = text.replace( /&(?:#(?:x[\da-f]+|\d+)|[a-z]\w*);/gi, entity => {
				const field = document.createElement( 'textarea' );
				field.innerHTML = entity;
				return field.value;
			} );
			if ( decoded === text ) { return true; }
			text = decoded;
		}
		return false;
	}

	function reportError( message ) {
		// Only mirror notices hidden by the editor focus boundary.
		mw.notify?.( message, { type: 'error', classes: 'layers-local-image-error' } )?.then( () => {
			if ( document.querySelector( '[inert] #mw-notification-area' ) ) {
				window.layersAnnouncer?.announceError( message );
			}
		} );
	}

	function refuse( key = 'layers-transfer-refused' ) {
		if ( window.mw?.msg ) { reportError( mw.msg( key ) ); }
	}

	// Both directions must agree. Do not silently drop a missing or multiply owned member.
	function index( layers ) {
		const byId = new Map(), parents = new Map();
		for ( const layer of layers ) {
			check( layer && typeof layer.id === 'string' && layer.id && !byId.has( layer.id ) );
			byId.set( layer.id, layer );
			if ( layer.type === 'group' ) {
				check( Array.isArray( layer.children ) );
				for ( const id of layer.children ) {
					check( !parents.has( id ) );
					parents.set( id, layer.id );
				}
			}
		}
		for ( const [ id, owner ] of parents ) {
			check( byId.get( id )?.parentGroup === owner );
		}
		for ( const layer of layers ) {
			check( ( layer.parentGroup || undefined ) === parents.get( layer.id ) );
			let depth = 0;
			for ( let id = layer.id; parents.has( id ); id = parents.get( id ) ) {
				depth++;
				check( depth <= 3 );
			}
		}
		return byId;
	}

	function fit( layers ) {
		check( layers.length <= limit( 'wgLayersMaxLayerCount', 100 ) );
		check( new Blob( [ JSON.stringify( layers ) ] ).size <= limit( 'wgLayersMaxBytes', 2097152 ) );
	}

	function select( layers, ids, operation ) {
		const byId = index( layers );
		const included = new Set();
		function include( layer ) {
			if ( included.has( layer.id ) ) {
				return;
			}
			check( operation !== 'cut' || !layer.locked );
			included.add( layer.id );
			if ( layer.type === 'group' ) {
				layer.children.forEach( id => include( byId.get( id ) ) );
			}
		}
		for ( const id of ids ) {
			if ( byId.has( id ) ) {
				include( byId.get( id ) );
			}
		}
		for ( const id of included ) {
			let layer = byId.get( id );
			while ( layer.parentGroup ) {
				layer = byId.get( layer.parentGroup );
				check( !layer.locked || ( operation === 'copy' && included.has( layer.id ) ) );
			}
		}
		const selected = layers.filter( layer => included.has( layer.id ) ).map( clone );
		for ( const layer of selected ) {
			if ( !included.has( layer.parentGroup ) && operation !== 'duplicate' ) {
				delete layer.parentGroup;
			}
		}
		return selected;
	}

	function remove( layers, selected ) {
		const ids = new Set( selected.map( layer => layer.id ) );
		return layers.filter( layer => !ids.has( layer.id ) ).map( layer =>
			layer.type === 'group' ? { ...layer, children: layer.children.filter( id => !ids.has( id ) ) } : layer
		);
	}

	// A selected folder represents its hierarchy, even when the canvas also
	// reports effective descendant selection. Independent roots follow list order.
	function deletionRoots( layers, ids ) {
		const byId = index( layers );
		const selected = new Set( ids );
		check( ids.every( id => byId.has( id ) ) );
		return layers.filter( layer => {
			if ( !selected.has( layer.id ) ) { return false; }
			for ( let parent = byId.get( layer.parentGroup ); parent; parent = byId.get( parent.parentGroup ) ) {
				if ( selected.has( parent.id ) ) { return false; }
			}
			return true;
		} );
	}

	function deletionLocked( byId, layer ) {
		for ( let member = layer; member; member = byId.get( member.parentGroup ) ) {
			if ( [ true, 1, '1', 'true' ].includes( member.locked ) ) { return true; }
		}
		return false;
	}

	// Apply only the authorized independent roots. Keeping a nested folder's
	// children promotes them at its existing membership position without changing
	// canvas stacking or any non-structural properties.
	function deleteGraph( layers, decisions ) {
		const byId = index( layers ), removed = new Set(), promoted = new Map();
		function include( layer ) {
			check( !deletionLocked( byId, layer ) );
			removed.add( layer.id );
			if ( layer.type === 'group' ) {
				layer.children.forEach( id => include( byId.get( id ) ) );
			}
		}
		for ( const layer of deletionRoots( layers, [ ...decisions.keys() ] ) ) {
			check( !deletionLocked( byId, layer ) );
			if ( decisions.get( layer.id ) === 'keep' ) {
				check( layer.type === 'group' );
				removed.add( layer.id );
				promoted.set( layer.id, layer.children );
			} else {
				check( decisions.get( layer.id ) === 'all' );
				include( layer );
			}
		}
		const next = layers.filter( layer => !removed.has( layer.id ) ).map( layer => {
			let updated = layer;
			if ( promoted.has( layer.parentGroup ) ) {
				updated = { ...updated };
				const parent = byId.get( layer.parentGroup ).parentGroup;
				if ( parent ) { updated.parentGroup = parent; } else { delete updated.parentGroup; }
			}
			if ( layer.type === 'group' && layer.children.some( id => removed.has( id ) ) ) {
				updated = { ...updated, children: layer.children.flatMap( id =>
					removed.has( id ) ? promoted.get( id ) || [] : [ id ] ) };
			}
			return updated;
		} );
		index( next );
		return { next, removed };
	}

	function offset( layer, dx = 20, dy = 20 ) {
		// Tail tips are local to their callout. Only translate world coordinates.
		for ( const key of [ 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'controlX', 'controlY',
			'arrowX', 'arrowY', 'ax', 'ay', 'bx', 'by', 'cx', 'cy' ] ) {
			if ( layer[ key ] !== undefined ) {
				layer[ key ] = ( layer[ key ] || 0 ) + ( key.toLowerCase().endsWith( 'x' ) || key.startsWith( 'x' ) ? dx : dy );
			}
		}
		if ( Array.isArray( layer.points ) ) {
			layer.points = layer.points.map( p => ( { ...p, x: p.x + dx, y: p.y + dy } ) );
		}
	}

	// Duplicate retains external parents. Paste and JSON insertion use detached roots.
	function insert( layers, selected, allocate, operation, append = false ) {
		const duplicate = operation === 'duplicate';
		check( selected.length );
		if ( !duplicate ) {
			index( selected );
		}
		const ids = new Map(), roots = [], attached = new Map();
		const reserved = new Set( layers.concat( selected ).map( layer => layer.id ) );
		for ( const layer of selected ) {
			const id = allocate();
			check( typeof id === 'string' && id && !reserved.has( id ) );
			ids.set( layer.id, id );
			reserved.add( id );
		}
		const copies = selected.map( original => {
			const layer = clone( original );
			layer.id = ids.get( original.id );
			if ( layer.type === 'group' ) {
				layer.children = layer.children.map( id => ids.get( id ) );
			}
			if ( ids.has( layer.parentGroup ) ) {
				layer.parentGroup = ids.get( layer.parentGroup );
			} else {
				roots.push( layer.id );
				if ( layer.parentGroup ) {
					attached.set( original.id, layer.id );
				}
			}
			if ( operation !== 'import' ) {
				offset( layer );
			}
			return layer;
		} );
		const updated = attached.size ? layers.map( layer => {
			if ( layer.type !== 'group' ) {
				return layer;
			}
			const children = layer.children.filter( id => attached.has( id ) ).map( id => attached.get( id ) );
			return children.length ? { ...layer, children: layer.children.concat( children ) } : layer;
		} ) : layers;
		const next = append ? updated.concat( copies ) : copies.concat( updated );
		index( next );
		fit( next );
		check( rasterLimits.admitsNewLayers( updated, copies ) );
		return { next, roots, copies };
	}

	const transfer = { select, remove, deletionRoots, deletionLocked, deleteGraph, insert, fit, index, offset, refuse, reportError, check, equal, safeLiteral };
	window.Layers = window.Layers || {};
	window.Layers.SelectionTransfer = transfer;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = transfer;
	}
}() );
