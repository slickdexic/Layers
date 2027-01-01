/** Three-way comparison of immutable saved, local and current layer sets. */
( function () {
	'use strict';
	const active = new WeakMap();
	function same( a, b ) {
		if ( a === b ) { return true; }
		return Boolean( a && b && typeof a === 'object' && typeof b === 'object' &&
			Array.isArray( a ) === Array.isArray( b ) && Object.keys( a ).length === Object.keys( b ).length &&
			Object.keys( a ).every( key => Object.hasOwn( b, key ) && same( a[ key ], b[ key ] ) ) );
	}
	function requireSafe( ok ) {
		if ( !ok ) { throw new Error( 'layers-conflict-unsafe' ); }
	}
	function indexed( layers ) {
		const result = new Map();
		for ( const layer of layers ) {
			requireSafe( typeof layer.id === 'string' && layer.id && !result.has( layer.id ) );
			result.set( layer.id, layer );
		}
		return result;
	}
	function fixed( surface ) {
		const { layers: _layers, readingOrder: _order, ...rest } = surface;
		return rest;
	}
	// Deletions can shorten an order. Only one side may introduce a new order.
	function order( base, mine, saved, present ) {
		const kept = ids => ids.filter( id => present.has( id ) );
		const a = kept( base ), b = kept( mine ), c = kept( saved );
		const result = b.length !== present.size ? c : c.length !== present.size ? b : same( a, b ) ? c : b;
		requireSafe( ( same( a, b ) || same( a, c ) || same( b, c ) ) &&
			result.length === present.size && new Set( result ).size === present.size );
		return result;
	}

	// PDF author order is a distinct optional field, including a meaningful empty list.
	function pdfOrder( base, mine, saved, layers ) {
		const present = new Set( layers.map( layer => layer.id ) );
		const sequence = surface => Object.hasOwn( surface, 'readingOrder' ) ?
			surface.readingOrder.filter( id => present.has( id ) ) : null;
		const a = sequence( base ), b = sequence( mine ), c = sequence( saved );
		requireSafe( same( a, b ) || same( a, c ) || same( b, c ) );
		return same( a, b ) ? c : b;
	}

	class PageOwnedLayerMerge {
		static current( session ) { return active.get( session ); }

		constructor( session, remote, revisionId, decisions ) {
			this.session = session;
			this.base = JSON.parse( session._savedJson );
			this.mine = session._snapshot;
			this.remote = remote;
			this.revisionId = revisionId;
			this.items = [];
			this.rows = new Map();
			const anchor = session._selected( this.base );
			const targets = session._pdf ? session._pdfGroup( this.base, anchor, session._pdf.pageCount ) : [ anchor ];
			for ( const before of targets ) {
				const local = this.mine.surfaces.find( s => s.id === before.id );
				const saved = remote.surfaces.find( s => s.id === before.id );
				requireSafe( local && saved && same( before.source, saved.source ) && before.kind === saved.kind );
				if ( same( before, saved ) ) { continue; }
				requireSafe( same( fixed( before ), fixed( saved ) ) && same( fixed( before ), fixed( local ) ) );
				const row = { before, local, saved, choices: new Map() };
				this.rows.set( before.id, row );
				const initial = indexed( before.layers ), left = indexed( local.layers ), right = indexed( saved.layers );
				let previews;
				for ( const id of new Set( [ ...left.keys(), ...right.keys() ] ) ) {
					const old = initial.get( id ), a = left.get( id ), b = right.get( id );
					if ( same( old, b ) || same( a, b ) ) { continue; }
					// A change to a group may affect other items. Never split a dependency across versions.
					requireSafe( ![ old, a, b ].some( l => l && ( l.parentGroup || l.children || l.type === 'group' ) ) );
					if ( same( old, a ) ) { continue; }
					requireSafe( old && !old.locked && !b?.locked );
					const layer = a || b;
					row.choices.set( id, this.items.length );
					previews = previews || { mine: session._adapter.toEditorState( this.mine, before.id ),
						saved: session._adapter.toEditorState( remote, before.id ) };
					this.items.push( { name: layer.name || layer.text || layer.type, layerId: id,
						page: before.kind === 'pdf' ? before.source.page : null, ...previews } );
				}
			}
			this.signature = JSON.stringify( [ revisionId, session._revisionId, this.mine, remote ] );
			if ( decisions ) {
				requireSafe( decisions.signature === this.signature && decisions.values.length === this.items.length &&
					decisions.values.every( v => v === 'mine' || v === 'saved' ) );
				this.values = decisions.values;
			}
		}

		// Rebase Undo and Redo as well as the canvas. A step before a local edit retains the colleague's edit.
		layers( id, layers ) {
			const row = this.rows.get( id );
			if ( !row ) { return layers; }
			const initial = indexed( row.before.layers ), mine = indexed( layers ), saved = indexed( row.saved.layers );
			const result = new Map();
			for ( const key of new Set( [ ...mine.keys(), ...saved.keys() ] ) ) {
				const a = mine.get( key ), b = saved.get( key ), old = initial.get( key );
				let value = a;
				if ( same( old, a ) ) { value = b; }
				else if ( !same( b, old ) && !same( b, a ) ) {
					// A historic-only overlap cannot grant an overwrite through Undo.
					value = row.choices.has( key ) && this.values?.[ row.choices.get( key ) ] === 'mine' ? a : b;
				}
				if ( value ) { result.set( key, value ); }
			}
			const ids = order( [ ...initial.keys() ], [ ...mine.keys() ], [ ...saved.keys() ], result );
			return ids.map( key => result.get( key ) );
		}

		surface( local ) {
			const row = this.rows.get( local.id );
			if ( !row ) { return local; }
			const layers = this.layers( local.id, local.layers );
			const next = { ...local, layers };
			if ( local.kind === 'pdf' ) {
				const selected = pdfOrder( row.before, local, row.saved, layers );
				if ( selected === null ) { delete next.readingOrder; } else { next.readingOrder = selected; }
				return next;
			}
			if ( row.before.readingOrder || local.readingOrder || row.saved.readingOrder ) {
				const ids = indexed( layers );
				const sequence = s => s.readingOrder || s.layers.map( layer => layer.id );
				const listed = new Set( [ ...sequence( row.before ), ...sequence( local ), ...sequence( row.saved ) ] );
				next.readingOrder = order( sequence( row.before ), sequence( local ), sequence( row.saved ),
					new Set( [ ...listed ].filter( id => ids.has( id ) ) ) );
			}
			return next;
		}

		async apply( bridge ) {
			requireSafe( !this.items.length || this.values );
			const session = this.session;
			if ( session._pdf ) {
				active.set( session, this );
				try { return await bridge.reconcile( this.revisionId ); }
				finally { active.delete( session ); }
			}
			const draft = bridge.captureWorkingCopyDraft().workingCopyDraft;
			const id = session._surfaceId, row = this.rows.get( id );
			const transform = state => {
				const next = this.surface( { ...row.before, ...state, id } );
				state.layers = next.layers;
				if ( next.readingOrder ) { state.readingOrder = next.readingOrder; }
			};
			transform( draft.workingState );
			for ( const entry of draft.timeline.history ) {
				transform( entry.workingState );
				entry.layers = entry.workingState.layers;
			}
			draft.identity.revisionId = this.revisionId;
			draft.timeline.lastSaveHistoryIndex = -1;
			const previous = { _savedJson: session._savedJson, _snapshot: session._snapshot,
				_revisionId: session._revisionId, _phase: session._phase };
			try {
				// The existing recovery transaction validates the timeline, display, selection and source as one unit.
				session._snapshot = this.remote;
				session._savedJson = JSON.stringify( this.remote );
				session._revisionId = this.revisionId;
				session._phase = 'ready';
				const { canvas, layers } = draft.workingState;
				const handle = bridge.prepareWorkingCopyDraftRecovery( { workingCopyDraft: draft,
					editorState: { canvas, layers }, label: row.saved.label, publicationBlocked: false } );
				await bridge.commitWorkingCopyDraftRecovery( handle );
			} catch ( error ) {
				if ( !bridge.disposed ) { Object.assign( session, previous ); }
				throw error;
			}
			return { ...session.getStatus(), editorStateValid: true };
		}
	}
	window.Layers.Editor.PageOwnedLayerMerge = PageOwnedLayerMerge;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedLayerMerge; }
}() );
