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
		async authorize( base, tip ) {
			const { owner, user, surfaceId } = this.scope;
			const binding = this.binding, session = this.session;
			const assertuser = mw.config.get( 'wgUserName' );
			requireProof( assertuser && String( mw.config.get( 'wgUserId' ) ) === user && base < tip );
			const response = await this.api.get( { action: 'layersread', owner, revid: tip, binding,
				formatversion: 2, controls: 1, assertuser } );
			const bound = response.layersread.bindings[ binding ];
			requireProof( bound.pageId === session._pageId && bound.revisionId === tip &&
				bound.surface.id === surfaceId && bound.editUrl );
			const old = await session._reader.read( { owner, revisionId: base } );
			const anchor = old.snapshot.surfaces.find( s => s.id === surfaceId );
			requireProof( old.revisionId === base && anchor && anchor.kind === bound.surface.kind &&
				same( anchor.source, bound.surface.source ) && anchor.label === bound.surface.label );
			if ( session._pdf ) {
				const members = session._pdfGroup( old.snapshot, anchor, session._pdf.pageCount );
				const current = await this.lifecycle.bridge.pdfCoordinator.reader.read( {
					owner, revisionId: tip, binding, page: anchor.source.page
				} );
				requireProof( current.pageCount === session._pdf.pageCount && current.members.length === members.length &&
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

		async open( handle, commit ) {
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
			const match = store.listCandidates( scope ).some( writer => {
				try {
					controller.selectRecovery( writer );
					return store.read( scope ) === raw;
				} catch ( ignored ) { return false; }
			} );
			requireProof( match && session._revisionId === this.scope.baseRevisionId && session._phase === 'ready' );
			const latest = JSON.parse( session._savedJson );
			const previous = { _snapshot: session._snapshot, _savedJson: session._savedJson, _revisionId: session._revisionId };
			let plan, applied = false;
			try {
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
					const changed = snapshot => pdf ?
						data.wholePdfImportDraft.session.snapshot.surfaces.some( s =>
							!same( s, original.surfaces.find( item => item.id === s.id ) ) &&
							!same( s, snapshot.surfaces.find( item => item.id === s.id ) ) ) :
						!same( candidate.editorState, controller.adapter.toEditorState( snapshot, anchor.id ) ) ||
							anchor.label !== candidate.label;
					requireProof( data.phase !== 'ready' || ( ( pdf || changed( original ) ) && changed( latest ) ) );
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
				if ( plan ) {
					if ( pdf ) { controller.releaseWholePdfDraftRecovery( plan ); }
					else { bridge.releaseWorkingCopyDraftRecovery( plan ); }
				}
				if ( !applied ) {
					reviews.delete( this.api );
					if ( !bridge.disposed ) { Object.assign( session, previous ); }
				}
			}
		}

		static async offer( lifecycle, changed ) {
			const { controller, bridge } = lifecycle;
			if ( !controller.store?.listEarlierCreationCandidates || !bridge.session._pageId ||
				bridge.session._newSurface || !bridge.session._reader?.api ) { return false; }
			const handles = controller.store.listEarlierCreationCandidates( controller.getRecoveryScope(), false, true );
			if ( !handles.length ) { return false; }
			const review = new PageOwnedEarlierDraftReview( lifecycle );
			review.live = JSON.stringify( bridge.getLiveState() );
			for ( const id of controller.listCandidates() ) {
				const [ item ] = controller.describeCandidates( [ id ] );
				if ( !item.editorState || item.publicationBlocked || changed( item ) ) { return false; }
			}
			const choices = [];
			for ( const handle of handles ) {
				try { choices.push( await review.open( handle, false ) ); }
				catch ( ignored ) { /* Ineligible or changed records stay intact. */ }
			}
			if ( !choices.length || lifecycle.disposed ) { return false; }
			choices.sort( ( a, b ) => b.base - a.base || b.savedAt - a.savedAt );
			const index = await bridge.editor.apiManager.pageOwnedRecoveryDialog.choose( choices );
			if ( index !== null && !lifecycle.disposed ) {
				try { await review.open( choices[ index ].handle, true ); }
				catch ( error ) { lifecycle.ui.notifyEarlierFailure(); }
			}
			return true;
		}
	}
	window.Layers.Editor.PageOwnedEarlierDraftReview = PageOwnedEarlierDraftReview;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedEarlierDraftReview; }
}() );
