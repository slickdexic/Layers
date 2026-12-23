/** Accessible draft selection with text-only previews; never publishes or deletes drafts. */
( function () {
	'use strict';
	let sequence = 0;
	class PageOwnedRecoveryDialog {
		/** @param {Function} message Localized message lookup */
		constructor( message, explicitChoices = false ) {
			this.message = message;
			this.explicitChoices = explicitChoices;
			this.close = null;
		}

		/** Choose a draft. Only saved history can hold the modal through revalidation. */
		choose( candidates, stopHistory ) {
			return this._open( candidates, false, null, false, stopHistory );
		}

		/** Retain the cancelled choice so existing current-revision safeguards remain unchanged. */
		chooseEarlierCreation( candidates ) {
			let cancelled = null;
			return this._open( candidates, false, index => { cancelled = index; } )
				.then( selected => ( { selected, cancelled } ) );
		}

		/** @param {Object} candidate Inspected recovery state @return {Promise<boolean>} */
		confirm( candidate ) {
			return this._open( [ candidate ], true ).then( ( index ) => index === 0 );
		}

		/** Explicit intent only; the caller performs verified storage and navigation. */
		decide( candidate ) { return this._open( [ candidate ], true, null, true ); }

		/** @private */
		_open( candidates, confirm, onCancel, decisions = false, stopHistory ) {
			this.dispose();
			return new Promise( ( resolve ) => {
				const earlier = Boolean( candidates[ 0 ]?.base );
				const existing = earlier || Boolean( candidates[ 0 ]?.current );
				const resume = ( key, ...args ) => this.message( 'layers-draft-resume-' + key, ...args );
				const savedTime = candidate => Number.isSafeInteger( candidate.savedAt ) && candidate.savedAt > 0 &&
					candidate.savedAt <= 8640000000000000 ? new Date( candidate.savedAt ).toLocaleString() : '';
				const historyKind = existing && !earlier && candidates.length === 1 && savedTime( candidates[ 0 ] ) &&
					candidates[ 0 ].historyKind;
				const wording = key => resume( historyKind ? 'history-' + key : key );
				const priorFocus = document.activeElement;
				const dialog = document.createElement( 'dialog' );
				dialog.className = 'layers-page-recovery';
				dialog.setAttribute( 'aria-modal', 'true' );
				const title = document.createElement( 'h2' );
				title.id = 'layers-page-recovery-' + ++sequence;
				title.textContent = existing ? wording( 'title' ) : this.message( 'layers-page-draft-dialog-title' );
				dialog.setAttribute( 'aria-labelledby', title.id );
				const label = document.createElement( 'label' );
				label.textContent = existing ? resume( 'select' ) : this.message( 'layers-page-draft-dialog-select' );
				const select = document.createElement( 'select' );
				candidates.forEach( ( candidate, index ) => {
					const option = document.createElement( 'option' );
					option.value = String( index );
					option.textContent = this.message( candidate.earlierCreation ? 'layers-page-draft-dialog-earlier-number' :
						'layers-page-draft-dialog-number', candidate.earlierCreation ? candidate.earlierNumber : index + 1 );
					const time = existing && savedTime( candidate );
					if ( time ) { option.textContent += ' · ' + time; }
					select.appendChild( option );
				} );
				label.appendChild( select );
				const intro = document.createElement( 'div' ); intro.className = 'layers-page-recovery-intro';
				intro.textContent = this.message( decisions ? 'layers-page-draft-dialog-decision-intro' :
					confirm ? 'layers-page-draft-dialog-confirm-intro' : 'layers-page-draft-dialog-choose-intro' );
				const badge = document.createElement( 'span' ); badge.className = 'layers-page-recovery-badge';
				badge.textContent = this.message( 'layers-page-draft-dialog-browser-badge' );
				const context = document.createElement( 'div' ); context.className = 'layers-page-recovery-context';
				label.hidden = confirm || ( existing && candidates.length === 1 );
				const details = document.createElement( 'details' ), summary = document.createElement( 'summary' );
				const revision = document.createElement( 'div' );
				details.append( summary, revision );
				const saved = document.createElement( 'button' ); saved.type = 'button';
				const preview = document.createElement( 'pre' );
				preview.setAttribute( 'aria-live', 'polite' );
				const notice = document.createElement( 'p' ); notice.className = 'layers-page-recovery-notice';
				const noticeTitle = document.createElement( 'strong' );
				const noticeBox = document.createElement( 'div' ); noticeBox.className = 'layers-page-recovery-information';
				noticeBox.append( noticeTitle, notice );
				const warning = document.createElement( 'div' ); warning.className = 'layers-page-recovery-warning';
				const warningTitle = document.createElement( 'strong' ); warningTitle.textContent = this.message( 'layers-page-draft-dialog-check-title' );
				const warningText = document.createElement( 'div' ); warningText.textContent = this.message( 'layers-page-draft-dialog-check-body' );
				warning.append( warningTitle, warningText );
				const previewTitle = document.createElement( 'h3' ); previewTitle.textContent = this.message( 'layers-page-draft-dialog-preview-title' );
				const previewNote = document.createElement( 'div' ); previewNote.className = 'layers-page-recovery-preview-note';
				previewNote.textContent = this.message( 'layers-page-draft-dialog-preview-note' );
				const reminder = document.createElement( 'div' ); reminder.className = 'layers-page-recovery-reminder';
				reminder.textContent = this.message( 'layers-page-draft-dialog-save-reminder' );
				const cancellation = document.createElement( 'div' ); cancellation.className = 'layers-page-recovery-cancellation';
				const accept = document.createElement( 'button' );
				accept.type = 'button';
				accept.textContent = this.message( decisions ? 'layers-page-draft-dialog-continue' :
					confirm ? 'layers-page-draft-dialog-restore' : 'layers-page-draft-dialog-review' );
				const cancel = document.createElement( 'button' );
				cancel.type = 'button';
				cancel.textContent = this.message( decisions || this.explicitChoices ?
					'layers-page-draft-dialog-cancel-opening' : 'layers-page-draft-dialog-cancel' );
				const discard = document.createElement( 'button' ); discard.type = 'button';
				discard.textContent = this.message( 'layers-page-draft-dialog-discard-open' );
				discard.className = 'layers-page-recovery-discard';
				const discardText = document.createElement( 'p' ); discardText.hidden = true;
				discardText.className = 'layers-page-recovery-content';
				discardText.textContent = this.message( 'layers-page-draft-dialog-discard-confirm' );
				let confirmingDiscard = false;
				if ( existing ) {
					badge.hidden = reminder.hidden = cancellation.hidden = true;
					intro.setAttribute( 'aria-live', 'polite' );
					summary.textContent = resume( 'details' );
					accept.textContent = wording( 'recover' );
					cancel.textContent = this.message( 'layers-page-draft-dialog-cancel-opening' );
					discard.textContent = wording( 'discard' );
					discardText.textContent = wording( 'confirm' );
					saved.className = 'layers-page-recovery-saved';
					saved.textContent = resume( 'saved' );
					saved.addEventListener( 'click', () => finish( 'saved' ) );
					reminder.textContent = resume( 'preserved' ); reminder.hidden = !earlier;
					reminder.id = title.id + '-keep';
					saved.setAttribute( 'aria-describedby', reminder.id );
				}
				const update = () => {
					const candidate = candidates[ Number( select.value ) ];
					const layers = candidate && candidate.editorState && candidate.editorState.layers;
					context.hidden = !( candidate && typeof candidate.label === 'string' );
					context.textContent = context.hidden ? '' : this.message( 'layers-page-draft-dialog-context', candidate.label );
					noticeTitle.hidden = !( candidate && candidate.earlierCreation );
					noticeTitle.textContent = this.message( 'layers-page-draft-dialog-earlier-title' );
					warning.hidden = !( candidate && candidate.publicationBlocked );
					cancellation.textContent = this.message( decisions || this.explicitChoices ? 'layers-page-draft-dialog-cancel-return' :
						candidate && candidate.earlierCreation ? 'layers-page-draft-dialog-cancel-earlier' : 'layers-page-draft-dialog-cancel-current' );
					accept.disabled = !Array.isArray( layers );
					preview.textContent = Array.isArray( layers ) ? layers.slice( 0, 50 )
						.map( ( layer ) => {
							if ( typeof layer?.text !== 'string' ) { return ''; }
							const unavailable = candidate.earlierCreation || candidate.publicationBlocked;
							const fields = window.Layers?.Editor?.PageFields;
							return ( fields?.preview( layer, unavailable ) || layer ).text.slice( 0, 200 );
						} )
						.filter( Boolean ).join( '\n' ).slice( 0, 2000 ) : '';
					if ( !preview.textContent && Array.isArray( layers ) ) { preview.textContent = this.message( 'layers-page-draft-dialog-preview-empty' ); }
					noticeBox.hidden = earlier;
					notice.textContent = this.message( accept.disabled ? 'layers-page-draft-dialog-unavailable' :
						candidate.earlierCreation ? 'layers-page-draft-dialog-earlier' :
							candidate.publicationBlocked ? 'layers-page-draft-blocked' : 'layers-page-draft-dialog-local' );
					if ( existing ) {
						const time = savedTime( candidate );
						intro.textContent = accept.disabled ? notice.textContent : time ?
							resume( historyKind ? 'history-' + historyKind : 'with-time', candidate.label, time ) : resume( 'without-time', candidate.label );
						context.hidden = !earlier;
						context.textContent = earlier ? resume( 'changed' ) : '';
						revision.textContent = this.message( 'layers-page-draft-base', candidate.base || candidate.current );
						details.hidden = discard.disabled = accept.disabled;
						warning.hidden = true;
						noticeBox.hidden = earlier || !candidate.publicationBlocked || accept.disabled;
					}
				};
				const revealFocus = () => {
					const focused = document.activeElement;
					if ( focused !== dialog && dialog.contains( focused ) ) {
						focused.scrollIntoView?.( { block: 'nearest' } );
					}
				};
				const leaving = () => stopHistory( false );
				// Firefox aborts the pending request before pagehide. A cancelled unload must keep the editor alive.
				const navigating = event => { this.navigation = event; };
				const finish = ( result ) => {
					if ( this.close !== close ) { return; }
					window.removeEventListener( 'beforeunload', navigating );
					this.navigation = null;
					window.removeEventListener( 'pagehide', leaving );
					this.finishHistory = null;
					if ( result === null && onCancel ) { onCancel( Number( select.value ) ); }
					this.close = null;
					window.removeEventListener( 'resize', revealFocus );
					if ( dialog.open ) { dialog.close(); }
					dialog.remove();
					if ( priorFocus?.isConnected ) { priorFocus.focus(); }
					resolve( result );
				};
				select.addEventListener( 'change', update );
				accept.addEventListener( 'click', () => {
					if ( accept.disabled ) { return; }
					if ( !historyKind || !stopHistory ) { return finish( decisions ? 'continue' : Number( select.value ) ); }
					// Resolve the decision now, but keep native modality until draft protection starts.
					this.finishHistory = close;
					window.addEventListener( 'beforeunload', navigating );
					window.addEventListener( 'pagehide', leaving );
					accept.disabled = discard.disabled = saved.disabled = true;
					content.hidden = true;
					title.tabIndex = -1;
					title.focus();
					intro.textContent = resume( 'history-restoring' );
					resolve( 0 );
				} );
				const cancelAction = () => {
					if ( this.finishHistory ) { stopHistory( true ); }
					if ( confirmingDiscard ) {
						confirmingDiscard = false; content.hidden = false; intro.hidden = false; discardText.hidden = true; accept.hidden = false;
						discard.textContent = existing ? wording( 'discard' ) : this.message( 'layers-page-draft-dialog-discard-open' );
						if ( existing ) { cancel.textContent = this.message( 'layers-page-draft-dialog-cancel-opening' ); }
						cancel.focus();
						// Restoring the review moves Cancel even when it already has focus.
						revealFocus();
					} else { finish( decisions ? 'cancel' : null ); }
				};
				cancel.addEventListener( 'click', cancelAction );
				discard.addEventListener( 'click', () => {
					if ( confirmingDiscard ) {
						finish( existing ? { discard: Number( select.value ) } : 'discard' ); return;
					}
					if ( existing ) { cancel.textContent = resume( 'keep' ); }
					confirmingDiscard = true; content.hidden = true; intro.hidden = true; discardText.hidden = false; accept.hidden = true;
					discard.textContent = historyKind ? wording( 'discard' ) : this.message( 'layers-page-draft-dialog-discard' );
					cancel.focus();
				} );
				// A repeated native dialog cancel can be non-cancelable in Chromium.
				// Escape must back out of confirmation without closing recovery.
				dialog.addEventListener( 'keydown', ( event ) => {
					if ( event.key !== 'Escape' || event.defaultPrevented || event.isComposing ) { return; }
					if ( event.repeat ) {
						event.preventDefault();
					} else if ( confirmingDiscard ) {
						event.preventDefault();
						cancelAction();
					}
				} );
				dialog.addEventListener( 'cancel', ( event ) => { event.preventDefault(); cancelAction(); } );
				const actions = document.createElement( 'div' ); actions.className = 'layers-page-recovery-actions'; actions.append( accept );
				if ( decisions || existing ) { actions.append( discard ); }
				actions.append( cancel );
				accept.className = 'layers-page-recovery-primary';
				const header = document.createElement( 'div' ); header.className = 'layers-page-recovery-header'; header.append( badge, title, intro );
				const content = document.createElement( 'div' ); content.className = 'layers-page-recovery-content';
				if ( !label.hidden || !existing ) { content.append( label ); }
				content.append( context );
				if ( existing ) { content.append( details ); }
				content.append( noticeBox, warning, previewTitle, previewNote, preview );
				if ( earlier || ( historyKind && candidates[ 0 ].allowSaved ) ) { content.append( saved ); }
				content.append( reminder, cancellation );
				dialog.append( header, content, discardText, actions );
				document.body.appendChild( dialog );
				const close = this.close = () => finish( decisions ? 'cancel' : null );
				update();
				try {
					dialog.addEventListener( 'close', () => { if ( dialog.isConnected ) { this.close?.(); } } );
					dialog.showModal();
					( label.hidden ? cancel : select ).focus();
					window.addEventListener( 'resize', revealFocus );
				} catch ( error ) {
					this.close = null;
					dialog.remove();
					resolve( null );
				}
			} );
		}

		/** Cancel pending choices when the owning editor closes. */
		dispose() {
			this.close?.();
		}
	}
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedRecoveryDialog = PageOwnedRecoveryDialog;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedRecoveryDialog;
	}
}() );
