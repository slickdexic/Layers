( function () {
	'use strict';
	const sha256 = typeof module !== 'undefined' && module.require ?
		module.require( './Sha256.js' ) : window.Layers.Editor.sha256;
	class PageOwnedPdfWorkingSet {
		/** Detached working fields of one PDF member, excluding its immutable identity. */
		static state( surface ) {
			return { canvas: surface.canvas, layers: surface.layers,
				...( Object.hasOwn( surface, 'readingOrder' ) ? { readingOrder: surface.readingOrder } : {} ) };
		}

		/** Ordinary layer edits retain explicit order, pruning deleted members only. */
		static edit( surface, state, order ) {
			const result = { canvas: state.canvas, layers: state.layers };
			if ( order === undefined && Object.hasOwn( surface, 'readingOrder' ) ) {
				const ids = new Set( state.layers.map( layer => layer?.id ) );
				result.readingOrder = surface.readingOrder.filter( id => ids.has( id ) );
			} else if ( order !== undefined && order !== null ) {
				result.readingOrder = order;
			}
			return result;
		}

		/** Complete page state in a timeline, without storing the layer array twice. */
		static entry( surface, description, timestamp = Date.now() ) {
			if ( !surface.canvas ) { return { layers: surface.layers, description, timestamp }; }
			const { layers, ...pdfWorkingState } = PageOwnedPdfWorkingSet.state( surface );
			return { layers, pdfWorkingState, description, timestamp };
		}

		static entryState( entry, surface ) {
			if ( !Object.hasOwn( entry, 'pdfWorkingState' ) ) {
				// Earlier draft timelines held only layers. Keep their existing order policy.
				return PageOwnedPdfWorkingSet.edit( surface, { canvas: surface.canvas, layers: entry.layers } );
			}
			const working = entry.pdfWorkingState;
			if ( !working || typeof working !== 'object' || Array.isArray( working ) ||
				!Object.hasOwn( working, 'canvas' ) || Object.keys( working ).some( key => ![ 'canvas', 'readingOrder' ].includes( key ) ) ||
				( Object.hasOwn( working, 'readingOrder' ) && !Array.isArray( working.readingOrder ) ) ) {
				throw new Error( 'layers-editor-session-unavailable' );
			}
			return { ...working, layers: entry.layers };
		}

		static matches( entry, surface, equal ) {
			return !!entry && equal( entry.layers, surface.layers ) &&
				( !Object.hasOwn( entry, 'pdfWorkingState' ) ||
					equal( PageOwnedPdfWorkingSet.entryState( entry, surface ), PageOwnedPdfWorkingSet.state( surface ) ) );
		}

		/** Older ordinary timelines can adopt their verified current state without inventing earlier steps. */
		static promoteCurrent( timeline, surface, equal ) {
			const entry = timeline.history[ timeline.historyIndex ];
			if ( entry && !Object.hasOwn( entry, 'pdfWorkingState' ) && !entry.pdfImportGroup && !entry.pdfTransfer &&
				PageOwnedPdfWorkingSet.matches( entry, surface, equal ) ) {
				entry.pdfWorkingState = PageOwnedPdfWorkingSet.entry( surface, entry.description, entry.timestamp ).pdfWorkingState;
			}
			return timeline;
		}

		/** Earlier layer-only history remains readable. New checkpoints must be internally complete. */
		static validateTimeline( timeline, surface ) {
			for ( const entry of timeline.history ) {
				if ( !Object.hasOwn( entry, 'pdfWorkingState' ) ) { continue; }
				const state = PageOwnedPdfWorkingSet.entryState( entry, surface );
				const canvas = state.canvas;
				if ( !canvas || typeof canvas !== 'object' || Array.isArray( canvas ) ) {
					throw new Error( 'layers-invalid-page-owned-draft' );
				}
				if ( Object.hasOwn( state, 'readingOrder' ) ) {
					const counts = new Map();
					for ( const layer of entry.layers ) { counts.set( layer?.id, ( counts.get( layer?.id ) || 0 ) + 1 ); }
					if ( new Set( state.readingOrder ).size !== state.readingOrder.length ||
						state.readingOrder.some( id => typeof id !== 'string' || !id || counts.get( id ) !== 1 ) ) {
						throw new Error( 'layers-invalid-page-owned-draft' );
					}
				}
			}
			return timeline;
		}

		static owner( editor ) {
			const api = editor?.apiManager;
			return api?.pageOwnedBridge?.pdfCoordinator ||
				( api?.pageOwnedCreation && !api.pageOwnedCreation.transferred ? api.pageOwnedCreation.host : null );
		}

		/** Prepare the store's complete display before changing the authoritative PDF model. */
		static prepareDisplay( editor, state, clearSelection = true ) {
			const store = editor.stateManager;
			const values = { layers: state.layers, ...( clearSelection ? { selectedLayerIds: [] } : {} ) }, clear = [];
			for ( const key of [ 'backgroundVisible', 'backgroundOpacity' ] ) {
				if ( Object.hasOwn( state.canvas, key ) ) { values[ key ] = state.canvas[ key ]; } else { clear.push( key ); }
			}
			const patch = store.preparePdfHistoryPatch( { values, clear } );
			try {
				const commit = store.prepareWorkingCopyPatchCommit( patch );
				commit.preflight();
				return { commit: () => commit.commit(), notify: () => store.notifyWorkingCopyPatch( patch ),
					release: () => store.releaseWorkingCopyPatch( patch ) };
			} catch ( error ) { store.releaseWorkingCopyPatch( patch ); throw error; }
		}

		/** Once committed, refresh failures must leave the authoritative state and history intact. */
		static refreshDisplay( display, render ) {
			try { display.notify(); render(); } catch ( error ) {
				try { mw.log.error( '[Layers] PDF history display refresh failed', error ); } catch ( ignored ) {}
			}
		}

		static surfaceId( pageId, revisionId, fileTitle, label, page ) {
			const key = label.replace( /[\s_]+/gu, ' ' ).trim().toLowerCase();
			const ascii = JSON.stringify( [ pageId, revisionId, fileTitle, key, page ] )
				.replace( /\//g, '\\/' ).replace( /[\u0080-\uffff]/g, character =>
					'\\u' + character.charCodeAt( 0 ).toString( 16 ).padStart( 4, '0' ) );
			return 'd' + sha256( Uint8Array.from( ascii, character => character.charCodeAt( 0 ) ) ).slice( 0, 24 );
		}
	}
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedPdfWorkingSet = PageOwnedPdfWorkingSet;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedPdfWorkingSet;
	}
}() );
