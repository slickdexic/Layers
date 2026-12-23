/** Explicit Save can retry a confirmed stale parent once. All recovery and comparison actions are read-only. */
( function () {
	'use strict';
	function held() {
		return Object.assign( new Error( 'layers-editor-reconciliation-required' ), { reported: true } );
	}
	class PageOwnedConflictFlow {
		constructor( manager ) {
			this.manager = manager;
			this.drafts = manager.pageOwnedDrafts;
			this.bridge = manager.pageOwnedBridge;
			this.session = this.bridge.session;
			this.control = manager.pageOwnedRevisionControl;
			this.dialog = new window.Layers.Editor.PageOwnedConflictDialog( manager.editor );
			this.drafts.flow = this;
			this.control.flow = this;
			this.busy = false;
			this.blocked = false;
		}

		static mount( manager ) {
			const session = manager.pageOwnedBridge.session;
			if ( manager.pageOwnedCreation || !session._pageId || session._newSurface || session._readOnly || !session._reader?.api ) { return; }
			const flow = manager.pageOwnedConflictFlow = new PageOwnedConflictFlow( manager );
			if ( flow.drafts.review || manager.pageOwnedRecoveryActions?.recovered ) {
				flow.check( 'recover' );
			} else if ( manager.pageOwnedRecoveryActions?.pdfBusy && flow.drafts.ready ) {
				// An ineligible earlier draft left the original saved session ready.
				flow.lock( false );
			}
		}

		dispose() {
			this.disposed = true;
			this.dialog.dispose();
		}

		status( key, action, handler ) {
			if ( this.disposed ) { return; }
			const { status } = this.control;
			status.textContent = key ? mw.msg( key ) : '';
			if ( action ) {
				const button = document.createElement( 'button' );
				button.type = 'button';
				button.className = 'layers-conflict-action';
				button.textContent = mw.msg( action );
				button.addEventListener( 'click', handler );
				status.append( ' ', button );
			}
			this.control._scheduleLayout();
		}

		lock( busy ) {
			this.busy = busy;
			if ( this.disposed ) { return; }
			this.control.button.disabled = busy;
			if ( busy || this.blocked ) { this.manager.disableSaveButton(); }
			else { this.manager.enableSaveButton(); }
		}

		// Called inside the existing before/after durable backup boundary.
		async compare( revisionId ) {
			const { bridge, session } = this;
			const Editor = window.Layers.Editor;
			const access = new Editor.PageOwnedEarlierDraftReview( this.drafts );
			if ( revisionId === session._revisionId && !this.decisions ) {
				await access.checkBinding( revisionId );
				return bridge.reconcile( revisionId );
			}
			const assertCurrent = async () => {
				const result = await this.manager.api.get( { action: 'query', prop: 'revisions', titles: session._owner,
					rvprop: 'ids', rvlimit: 1, formatversion: 2 } );
				const page = result.query.pages[ 0 ];
				if ( this.disposed || page.pageid !== session._pageId || page.revisions[ 0 ].revid !== revisionId ) {
					throw new Error( 'layers-revision-unavailable' );
				}
			};
			const validate = async () => {
				await access.authorize( session._revisionId, revisionId, true );
				await assertCurrent();
			};
			await access.authorize( session._revisionId, revisionId, true );
			const bundle = await session._reader.read( { owner: session._owner, revisionId } );
			if ( bundle.revisionId !== revisionId || this.disposed ) { throw new Error( 'layers-revision-unavailable' ); }
			await assertCurrent();
			bridge.capture();
			if ( this.retry && this.retry.before !== this.witness() ) { this.retry = null; }
			const plan = new Editor.PageOwnedLayerMerge( session, bundle.snapshot, revisionId, this.decisions );
			if ( plan.items.length && !this.decisions ) { throw Object.assign( held(), { plan, validate } ); }
			const result = await ( plan.rows.size ? plan.apply( bridge ) : bridge.reconcile( revisionId ) );
			if ( this.retry ) { this.retry.after = this.witness(); }
			return result;
		}

		async compareAndReview( reason ) {
			this.blocked = true;
			this.status( 'layers-page-revision-check-checking' );
			let result;
			try {
				result = await this.manager.checkPageOwnedRevision();
			} catch ( error ) {
				if ( !error.plan || this.disposed ) { throw error; }
				const { plan } = error;
				this.manager.hideSpinner();
				this.status( 'layers-conflict-notice' );
				this.manager.pageOwnedRecoveryActions?.dialog?.finishHistory?.();
				const values = await this.dialog.choose( plan.items, reason !== 'review', error.validate );
				if ( !values || this.disposed ) {
					this.status( 'layers-conflict-notice', 'layers-conflict-review', () => this.check( 'review' ) );
					return;
				}
				this.decisions = { signature: plan.signature, values };
				try { result = await this.manager.checkPageOwnedRevision(); }
				finally { this.decisions = null; }
				reason = 'choices';
			}
			if ( this.disposed ) { return; }
			if ( !result.draftPersisted || !result.editorStateValid || result.phase !== 'ready' ) {
				this.status( !result.draftPersisted ? 'layers-page-revision-check-backup-failed' :
					'layers-page-revision-check-invalid-edits', 'layers-conflict-try', () => this.check() );
				return;
			}
			this.blocked = false;
			const changed = reason === 'recover' && this.drafts.review;
			this.status( !result.dirty ? 'layers-page-revision-check-matched' :
				changed ? 'layers-conflict-combined' : reason === 'recover' ? null : 'layers-page-revision-check-ready' );
			return reason === 'choices' ? null : result;
		}

		async runCheck( reason ) {
			try { return await this.compareAndReview( reason ); }
			catch ( error ) {
				if ( this.disposed ) { return; }
				const code = error.code || error.message;
				if ( code === 'layers-conflict-unsafe' || code === 'layers-editor-reconciliation-required' ) {
					this.status( 'layers-conflict-unsafe', 'layers-conflict-view', () => {
						window.open( mw.util.getUrl( this.session._owner ), '_blank', 'noopener' );
					} );
				} else {
					this.status( code === 'layers-draft-storage-failed' ? 'layers-page-draft-failed' :
						'layers-conflict-failed', 'layers-conflict-try', () => this.check() );
				}
			}
		}

		async check( reason = 'manual' ) {
			if ( this.busy || this.disposed ) { return; }
			if ( reason === 'recover' ) { this.checkingRecovery = true; }
			const recovery = this.checkingRecovery && this.manager.pageOwnedRecoveryActions;
			this.lock( true );
			try {
				if ( recovery ) { recovery.setPdfBusy( true ); }
				await this.runCheck( reason );
			} finally {
				this.lock( false );
				if ( !this.blocked ) { this.checkingRecovery = false; }
				if ( recovery ) { recovery.setPdfBusy( false ); recovery.dialog?.finishHistory?.(); }
			}
		}

		// Do not include keystrokes made while the stale Save was being checked in its retry.
		witness() {
			return JSON.stringify( [ this.bridge.getLiveState(), this.bridge.getName(), this.session._pdf?.page ] );
		}

		async save( summary ) {
			if ( this.busy || this.blocked || this.disposed ) { throw held(); }
			this.lock( true );
			try {
				const before = this.witness();
				try { return await this.drafts.save( summary ); }
				catch ( error ) {
					if ( error.code !== 'layers-edit-conflict' || this.session._phase !== 'conflict' ) { throw error; }
				}
				this.retry = before === this.witness() ? { before, after: before } : null;
				const checked = await this.runCheck( 'save' );
				if ( !checked || this.disposed || this.retry?.after !== this.witness() ) { throw held(); }
				this.retry = null;
				if ( !checked.dirty ) { return checked; }
				try {
					const result = await this.drafts.save( summary );
					this.status( 'layers-conflict-saved-together' );
					mw.notify( mw.msg( 'layers-conflict-saved-together' ), { type: 'success' } );
					return result;
				} catch ( error ) {
					if ( error.code !== 'layers-edit-conflict' || this.session._phase !== 'conflict' ) { throw error; }
					await this.runCheck( 'race' );
					throw held();
				}
			} catch ( error ) {
				if ( !this.disposed && this.session._phase === 'uncertain' && !error.reported ) {
					this.blocked = true;
					this.status( 'layers-publication-failed' );
					throw held();
				}
				if ( !this.disposed && !error.reported && [ 'layers-editor-reconciliation-required',
					'layers-editor-session-unavailable' ].includes( error.code || error.message ) ) {
					this.blocked = true;
					this.status( 'layers-conflict-failed', 'layers-conflict-try', () => this.check() );
					throw held();
				}
				throw error;
			} finally { this.retry = null; this.lock( false ); }
		}
	}
	window.Layers.Editor.PageOwnedConflictFlow = PageOwnedConflictFlow;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedConflictFlow; }
}() );
