/** Review a prior revision's existing set without treating its local backup as publication authority. */
( function () {
	'use strict';
	const reviews = new WeakMap();
	const same = ( a, b ) => a === b || Boolean( a && b && typeof a === 'object' && typeof b === 'object' &&
		Array.isArray( a ) === Array.isArray( b ) && Object.keys( a ).length === Object.keys( b ).length &&
		Object.keys( a ).every( key => Object.hasOwn( b, key ) && same( a[ key ], b[ key ] ) ) );
	function requireProof( condition ) {
		if ( !condition ) { throw new Error( 'layers-editor-session-unavailable' ); }
	}

	class PageOwnedEarlierDraftReview {
		constructor( lifecycle ) {
			this.lifecycle = lifecycle;
			this.session = lifecycle.bridge.session;
			this.api = this.session._reader.api;
			this.scope = lifecycle.controller.getRecoveryScope();
			this.binding = 'v1:' + this.session._pageId + ':' + this.scope.surfaceId;
			this.checked = false;
		}

		// Bound reads check the page ID, pin and current edit rights. Only raw snapshots supply layer data.
		async checkBinding( tip ) {
			const { owner, user, surfaceId } = this.scope;
			const binding = this.binding, session = this.session;
			const assertuser = mw.config.get( 'wgUserName' );
			requireProof( assertuser && String( mw.config.get( 'wgUserId' ) ) === user );
			const response = await this.api.get( { action: 'layersread', owner, revid: tip, binding,
				formatversion: 2, controls: 1, assertuser } );
			const bound = response.layersread.bindings[ binding ];
			requireProof( bound.pageId === session._pageId && bound.revisionId === tip &&
				bound.surface.id === surfaceId && bound.editUrl );
			return bound;
		}

		async authorize( base, tip, allowAdditional = false ) {
			requireProof( base < tip );
			const { owner, surfaceId } = this.scope;
			const binding = this.binding, session = this.session;
			const bound = await this.checkBinding( tip );
			const old = await session._reader.read( { owner, revisionId: base } );
			const anchor = old.snapshot.surfaces.find( s => s.id === surfaceId );
			requireProof( old.revisionId === base && anchor && anchor.kind === bound.surface.kind &&
				same( anchor.source, bound.surface.source ) && anchor.label === bound.surface.label );
			if ( session._pdf ) {
				const members = session._pdfGroup( old.snapshot, anchor, session._pdf.pageCount );
				const current = await this.lifecycle.bridge.pdfCoordinator.reader.read( {
					owner, revisionId: tip, binding, page: anchor.source.page
				} );
				requireProof( current.pageCount === session._pdf.pageCount && ( allowAdditional || current.members.length === members.length ) &&
					members.every( s => current.members.some( m => m.surfaceId === s.id && m.page === s.source.page ) ) );
			}
			requireProof( !this.lifecycle.disposed && !this.lifecycle.finalized && !this.lifecycle.bridge.disposed );
			return old.snapshot;
		}

		// Fetch geometry only from the authorized current PDF. The old surface comes from the native snapshot.
		context( data ) {
			const surface = this.original.surfaces.find( s => s.id === data.surface.id );
			requireProof( data.binding === this.binding && data.revisionId === this.scope.baseRevisionId &&
				data.stored && surface && same( surface.source, data.surface.source ) );
			if ( data.exactSource ) {
				const Background = typeof module !== 'undefined' && module.require ?
					module.require( './PageOwnedPdfBackground.js' ) : window.Layers.Editor.PageOwnedPdfBackground;
				return Background.reviewedContext( data, this.base, surface );
			}
			return { ...data, revisionId: this.base, surface };
		}

		release() {
			reviews.delete( this.api );
		}

		static forPage( api, id ) {
			const review = reviews.get( api );
			return review && review.base === id ? review : null;
		}

		async verify( tip ) {
			const snapshot = await this.authorize( this.base, tip );
			requireProof( same( snapshot, this.original ) );
		}

		async open( handle, commit, slides ) {
			const { controller, bridge } = this.lifecycle;
			const { store } = controller, session = this.session;
			const record = store.inspectEarlierCreationCandidate( handle );
			const { scope, raw } = record, base = scope.baseRevisionId;
			const data = JSON.parse( raw ), pdf = controller.hasWholePdfDrafts();
			requireProof( data.savedAt === undefined || ( Number.isSafeInteger( data.savedAt ) &&
				data.savedAt > 0 && data.savedAt <= 8640000000000000 ) );
			const identity = pdf ? data.wholePdfImportDraft.session.scope : data.workingCopyDraft.identity;
			requireProof( identity.pageId === session._pageId && identity.owner === scope.owner &&
				identity.surfaceId === scope.surfaceId && ( pdf ? identity.baseRevisionId : identity.revisionId ) === base );
			const original = await this.authorize( base, this.scope.baseRevisionId );
			const anchor = original.surfaces.find( s => s.id === scope.surfaceId );
			const live = this.live;
			const guard = () => {
				requireProof( !this.lifecycle.disposed && !this.lifecycle.finalized && !bridge.disposed &&
					store.inspectEarlierCreationCandidate( handle ).raw === raw && JSON.stringify( bridge.getLiveState() ) === live );
			};
			await controller.revalidateRecovery( handle );
			guard();
			const latest = JSON.parse( session._savedJson );
			const previous = { _snapshot: session._snapshot, _savedJson: session._savedJson, _revisionId: session._revisionId };
			const selected = controller._selectedLegacy ?? store._readWriterId ?? null;
			const fallbackReader = store.fallback?._readWriterId ?? null;
			let plan, applied = false;
			try {
				const match = store.listCandidates( scope ).some( writer => {
					try {
						controller.selectRecovery( writer );
						return store.read( scope ) === raw;
					} catch ( ignored ) { return false; }
				} );
				requireProof( match && session._revisionId === this.scope.baseRevisionId && session._phase === 'ready' );
				// Preserve the loaded display during preflight. The native recovery transaction owns all visible changes.
				this.base = base;
				this.original = original;
				session._revisionId = base;
				session._savedJson = JSON.stringify( original );
				session._snapshot = { ...original, surfaces: original.surfaces.map( s =>
					s.id === session._surfaceId ? previous._snapshot.surfaces.find( item => item.id === s.id ) : s ) };
				const candidate = controller.inspectRecovery();
				requireProof( candidate && ( pdf ? candidate.wholePdfImportDraft : candidate.workingCopyDraft ) );
				candidate.publicationBlocked = true;
				if ( pdf && commit ) {
					reviews.set( this.api, this );
					plan = await controller.prepareWholePdfDraftRecovery( candidate, guard, true );
				} else if ( !pdf ) {
					plan = bridge.prepareWorkingCopyDraftRecovery( candidate );
				}
				if ( !commit ) {
					// Keep recovery sources intact but do not offer unchanged or already published work.
					const represented = PageOwnedEarlierDraftReview.represented;
					const changed = snapshot => pdf ?
						data.wholePdfImportDraft.session.snapshot.surfaces.some( s =>
							!represented( original.surfaces.find( item => item.id === s.id ), s,
								snapshot.surfaces.find( item => item.id === s.id ) ) ) :
						!represented( controller.adapter.toEditorState( original, anchor.id ), candidate.editorState,
							controller.adapter.toEditorState( snapshot, anchor.id ) ) || anchor.label !== candidate.label;
					if ( slides && anchor.kind === 'slide' && record.writerId && data.savedAt ) {
						const work = data.workingCopyDraft.workingState;
						const receipt = data.phase === 'ready' && data.confirmed === true &&
							anchor.label === candidate.label && same( candidate.editorState,
								controller.adapter.toEditorState( original, anchor.id ) ) &&
							same( work.readingOrder, anchor.readingOrder ) &&
							PageOwnedEarlierDraftReview.savedCheckpoint( data.workingCopyDraft, anchor );
						if ( receipt || ( data.phase === 'saving' && data.confirmed === false ) ) {
							slides.set( handle, { record, data, receipt } );
						}
					}
					requireProof( changed( latest ) && ( data.phase !== 'ready' || pdf || changed( original ) ) );
					return { editorState: candidate.editorState, label: candidate.label,
						publicationBlocked: true, base, savedAt: data.savedAt, handle };
				}
				await this.verify( this.scope.baseRevisionId );
				await controller.revalidateRecovery( handle );
				guard();
				if ( pdf ) { await controller.commitWholePdfDraftRecovery( plan ); }
				else { const pending = bridge.commitWorkingCopyDraftRecovery( plan ); plan = null; await pending; }
				applied = true;
				store._verifyWrites = true;
				this.live = null;
				this.lifecycle.review = this;
			} finally {
				try {
					if ( plan ) {
						if ( pdf ) { controller.releaseWholePdfDraftRecovery( plan ); }
						else { bridge.releaseWorkingCopyDraftRecovery( plan ); }
					}
				} finally {
					if ( !applied ) {
						reviews.delete( this.api );
						if ( !bridge.disposed ) { Object.assign( session, previous ); }
						// Preview may select both the opaque record and its underlying fallback reader.
						controller.selectRecovery( selected );
						store.fallback?.selectRecovery( fallbackReader );
					}
				}
			}
		}

		// Compare the edits made by this writer. Another layer changing does not make them unsaved.
		static represented( before, local, saved ) {
			if ( !before || !saved ) { return same( local, saved ); }
			for ( const key of new Set( [ ...Object.keys( before ), ...Object.keys( local ) ] ) ) {
				if ( key !== 'layers' && !same( before[ key ], local[ key ] ) && !same( local[ key ], saved[ key ] ) ) { return false; }
			}
			const index = state => new Map( state.layers.map( layer => [ layer.id, layer ] ) );
			const a = index( before ), b = index( local ), c = index( saved );
			if ( a.size !== before.layers.length || b.size !== local.layers.length || c.size !== saved.layers.length ||
				( !same( [ ...a.keys() ], [ ...b.keys() ] ) && !same( [ ...b.keys() ], [ ...c.keys() ] ) ) ) { return false; }
			return [ ...new Set( [ ...a.keys(), ...b.keys() ] ) ].every( id =>
				same( a.get( id ), b.get( id ) ) || same( b.get( id ), c.get( id ) ) );
		}

		// Presentation only. Never infer a successful Save from a preview or a clean flag.
		savedHistory( item ) {
			const { controller, bridge } = this.lifecycle, session = this.session;
			try {
				const record = controller.reviewRecord( item ), status = session.getStatus();
				if ( !record || item.publicationBlocked !== false || status.phase !== 'ready' || status.readOnly ||
					status.dirty || status.revisionId !== this.scope.baseRevisionId || controller.listCandidates().length !== 1 ||
					!same( JSON.parse( record.raw ).scope, this.scope ) ) {
					return;
				}
				const saved = JSON.parse( session._savedJson ), target = session._selected( saved );
				if ( !target || target.label !== item.label || target.id !== this.scope.surfaceId ) { return; }
				const pdf = item.wholePdfImportDraft;
				// A transfer can leave a different page active from the one used to reopen the set.
				const anchor = pdf ? controller.adapter.toEditorState( saved, target.id ) : item.editorState;
				if ( !same( anchor, bridge.getLiveState() ) ) { return; }
				let timelines;
				if ( pdf ) {
					// inspectWholePdfDraft has validated all members, pins, timelines and their indices.
					const data = pdf.session;
					if ( target.kind !== 'pdf' || !same( data.snapshot, saved ) || data.temporary.length ||
						data.admissions.length || data.sources.length || pdf.history.groups.length ) { return; }
					timelines = pdf.history.timelines.map( row => row.timeline );
				} else {
					const draft = item.workingCopyDraft, work = draft?.workingState;
					if ( !work || target.kind === 'pdf' || work.surfaceId !== target.id || work.importProvenance?.length ||
						!same( work.canvas, target.canvas ) || !same( work.layers, target.layers ) ||
						!same( work.readingOrder, target.readingOrder ) ||
						!same( draft.timeline.history[ draft.timeline.historyIndex ].workingState, work ) ) { return; }
					// Use the same checkpoint validator as Restore without committing its transaction.
					bridge.editor.historyManager.prepareWorkingCopyDraftTimeline( draft ).release();
					timelines = [ draft.timeline ];
				}
				let undo = false, redo = false;
				for ( const { history, historyIndex } of timelines ) {
					// External references require a fresh authorization during actual recovery.
					if ( history.some( step => step.workingState?.importProvenance?.length ||
						step.layers.some( layer => layer.wikiImage ) ) ) { return; }
					if ( pdf && ![ historyIndex - 1, historyIndex + 1 ].some( i =>
						history[ i ] && !same( history[ i ].layers, history[ historyIndex ].layers ) ) ) { continue; }
					undo ||= historyIndex > 0;
					redo ||= historyIndex >= 0 && historyIndex < history.length - 1;
				}
				if ( undo || redo ) { return undo && redo ? 'both' : undo ? 'undo' : 'redo'; }
			} catch ( error ) {
				// A missing or unreadable record keeps the existing unsaved-changes review.
			}
		}

		// Compare complete PDF backups. Confirmed Saves may retain Undo history.
		static pending( controller, item ) {
			const record = controller.reviewRecord?.( item );
			if ( item.publicationBlocked || !record ) { return true; }
			if ( !record.confirmed ) { return !item.wholePdfImportDraft || controller.wholePdfDraftChanged( item ); }
			const session = controller.bridge.session;
			const saved = JSON.parse( session._savedJson );
			if ( item.wholePdfImportDraft ) { return !same( item.wholePdfImportDraft.session.snapshot, saved ); }
			const target = session._selected( saved ), work = item.workingCopyDraft?.workingState;
			return !work || target.label !== item.label || !same( work.canvas, target.canvas ) ||
				!same( work.layers, target.layers ) || !same( work.readingOrder, target.readingOrder );
		}

		static savedCheckpoint( draft, target ) {
			const { workingState: work, timeline: { history, historyIndex, lastSaveHistoryIndex } } = draft;
			return target.kind === 'slide' && work.surfaceId === target.id && same( work.layers, target.layers ) &&
				same( work.canvas, target.canvas ) && historyIndex === lastSaveHistoryIndex &&
				same( history[ historyIndex ].workingState, work ) && history.every( step =>
					!step.workingState?.importProvenance?.length && !step.layers.some( layer => layer.wikiImage ) );
		}

		// A Save may start in local storage and finish in IndexedDB. Match the entire
		// pre-Save copy to its own writer's verified receipt, including every Undo step.
		static sameSave( pending, receipt ) {
			const saved = receipt.data, before = pending.data;
			if ( pending.record.writerId !== receipt.record.writerId || before.savedAt > saved.savedAt ||
				before.scope.baseRevisionId >= saved.scope.baseRevisionId ) { return false; }
			const draft = before.workingCopyDraft, revisionId = saved.scope.baseRevisionId;
			return same( saved, { ...before, phase: 'ready', confirmed: true, savedAt: saved.savedAt,
				scope: { ...before.scope, baseRevisionId: revisionId }, workingCopyDraft: { ...draft,
					identity: { ...draft.identity, revisionId },
					timeline: { ...draft.timeline, lastSaveHistoryIndex: draft.timeline.historyIndex }
				} } );
		}

		async savedSlides( slides, choices ) {
			const { controller } = this.lifecycle, receipts = [];
			for ( const [ handle, entry ] of slides ) {
				await controller.revalidateRecovery( handle );
				if ( entry.receipt ) { receipts.push( entry ); }
			}
			for ( const [ handle, entry ] of slides ) {
				requireProof( controller.store.inspectEarlierCreationCandidate( handle ).raw === entry.record.raw );
			}
			if ( !receipts.length || this.lifecycle.disposed || this.lifecycle.finalized ) { return false; }
			for ( let i = choices.length - 1; i >= 0; i-- ) {
				const pending = slides.get( choices[ i ].handle );
				if ( pending && !pending.receipt && receipts.some( entry =>
					PageOwnedEarlierDraftReview.sameSave( pending, entry ) ) ) { choices.splice( i, 1 ); }
			}
			return true;
		}

		async currentHistory() {
			const { controller, bridge } = this.lifecycle, writers = controller.listCandidates();
			if ( writers.length !== 1 ) { return false; }
			const [ item ] = controller.describeCandidates( writers );
			const record = controller.reviewRecord( item );
			if ( !record?.confirmed || !record.savedAt || !item.workingCopyDraft || !this.savedHistory( item ) ) { return false; }
			const draft = item.workingCopyDraft, target = this.session._selected( JSON.parse( this.session._savedJson ) );
			if ( JSON.parse( record.raw ).phase !== 'ready' ||
				!PageOwnedEarlierDraftReview.savedCheckpoint( draft, target ) ) { return false; }
			const { history, historyIndex } = draft.timeline;
			// An index alone does not prove that Undo or Redo would change the slide.
			for ( const index of [ historyIndex - 1, historyIndex + 1 ] ) {
				if ( !history[ index ] ) { continue; }
				const step = history[ index ].workingState, work = draft.workingState;
				if ( !step || ( same( step.layers, work.layers ) && same( step.canvas, work.canvas ) &&
					same( step.readingOrder, work.readingOrder ) ) ) { return false; }
			}
			const actions = bridge.editor.apiManager.pageOwnedRecoveryActions;
			return await actions.chooseExisting( [ item ], true ) === 0 ? { writer: writers[ 0 ] } : true;
		}

		static async offer( lifecycle, changed ) {
			const { controller, bridge } = lifecycle;
			if ( bridge.editor.apiManager?.pageOwnedCreation || !controller.store?.listEarlierCreationCandidates || !bridge.session._pageId ||
				bridge.session._newSurface || !bridge.session._reader?.api ) { return false; }
			const handles = controller.store.listEarlierCreationCandidates( controller.getRecoveryScope(), false, true );
			if ( !handles.length ) { return false; }
			const review = new PageOwnedEarlierDraftReview( lifecycle );
			review.live = JSON.stringify( bridge.getLiveState() );
			for ( const id of controller.listCandidates() ) {
				const [ item ] = controller.describeCandidates( [ id ] );
				if ( !item.editorState || ( this.pending( controller, item ) && ( item.publicationBlocked || changed( item ) ) ) ) { return false; }
			}
			const choices = [], slides = new Map();
			for ( const handle of handles ) {
				try { choices.push( await review.open( handle, false, slides ) ); }
				catch ( ignored ) { /* Ineligible or changed records stay intact. */ }
			}
			if ( lifecycle.disposed ) { return false; }
			let confirmed = false;
			if ( slides.size ) {
				try { confirmed = await review.savedSlides( slides, choices ); }
				catch ( ignored ) { /* Keep the original choices when a backup changed. */ }
			}
			if ( !choices.length ) { return confirmed && review.currentHistory(); }
			choices.sort( ( a, b ) => b.base - a.base || b.savedAt - a.savedAt );
			const manager = bridge.editor.apiManager, actions = manager.pageOwnedRecoveryActions;
			const choice = await manager.pageOwnedRecoveryDialog.choose( choices );
			if ( lifecycle.disposed || lifecycle.finalized ) { return true; }
			if ( choice === null ) { actions.cancel(); return true; }
			try {
				if ( choice === 'saved' ) {
					await review.checkBinding( review.scope.baseRevisionId );
				} else if ( Number.isInteger( choice?.discard ) ) {
					const handle = choices[ choice.discard ].handle;
					await review.open( handle, false );
					const plan = controller.prepareRecoveryDiscard( handle );
					await actions.discardAndOpen( plan, review.scope, () => {
						requireProof( !lifecycle.disposed && !lifecycle.finalized && !bridge.disposed &&
							JSON.stringify( bridge.getLiveState() ) === review.live );
					} );
				} else {
					actions.setPdfBusy( true );
					await review.open( choices[ choice ].handle, true );
				}
			} catch ( error ) { lifecycle.ui.notifyEarlierFailure(); }
			return true;
		}
	}
	window.Layers.Editor.PageOwnedEarlierDraftReview = PageOwnedEarlierDraftReview;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedEarlierDraftReview; }
}() );
