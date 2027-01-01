( function () {
	'use strict';
	const Pdf = typeof module !== 'undefined' && module.require ?
		module.require( './PageOwnedPdfWorkingSet.js' ) : window.Layers.Editor.PageOwnedPdfWorkingSet;
	const Background = typeof module !== 'undefined' && module.require ?
		module.require( './PageOwnedPdfBackground.js' ) : window.Layers.Editor.PageOwnedPdfBackground;
	function canonical( value ) {
		if ( Array.isArray( value ) ) {
			return '[' + value.map( canonical ).join( ',' ) + ']';
		}
		if ( value && typeof value === 'object' ) {
			return '{' + Object.keys( value ).sort().map( key =>
				JSON.stringify( key ) + ':' + canonical( value[ key ] ) ).join( ',' ) + '}';
		}
		return JSON.stringify( value );
	}
	class PageOwnedPdfEditorCoordinator {
		constructor( bridge, reader ) {
			this.bridge = bridge;
			this.reader = reader;
			this.exactSource = reader.exactSource === true || !!bridge.session._pdfContext?.exactSource;
			this.generation = 0;
			this.version = 0;
			this.timelines = new Map();
			this.stage = null;
			this.background = new Background();
			this.pendingStage = null;
			this.committing = false;
			this.recovering = false;
			this.unsubscribers = [];
		}

		initialize() {
			const editor = this.bridge.editor, pdf = this.bridge.session.getPdfStatus();
			editor.page = pdf.page;
			editor.pageCount = pdf.pageCount;
			if ( !this.timelines.has( pdf.page ) ) {
				const timeline = this.freshTimeline( this.bridge.session.getPdfWorkingState() );
				editor.historyManager.restoreTimeline( timeline );
				this.timelines.set( pdf.page, timeline );
			}
			editor.historyManager.setPdfSurfaceOwner( this );
			for ( const key of [ 'layers', 'backgroundVisible', 'backgroundOpacity' ] ) {
				this.unsubscribers.push( editor.stateManager.subscribe( key, () => {
					if ( !this.committing && !this.bridge.disposed ) {
						this.version++;
						this.syncDirty();
					}
				} ) );
			}
		}

		supportsPdfSurfaceHistory() {
			return this.bridge.loaded && !this.bridge.disposed && !this.bridge.session.getStatus().readOnly;
		}

		readingSurface() {
			return { id: this.bridge.session.getPdfStatus().activeSurfaceId, ...this.bridge.session.getPdfWorkingState() };
		}

		canEditReadingOrder() {
			try {
				this.assertReady();
				return !this.turnPending && !this.bridge.editor.historyManager.batchMode;
			} catch ( error ) { return false; }
		}

		captureHistoryState( order ) {
			const session = this.bridge.session;
			if ( order !== undefined ) {
				if ( !this.canEditReadingOrder() ) { throw new Error( 'layers-editor-session-unavailable' ); }
				session.updatePdfWorkingState( Pdf.edit( session.getPdfWorkingState(), this.bridge.getLiveState(), order ) );
			} else { this.bridge.capture(); }
			return session.getPdfWorkingState();
		}

		inspectHistoryState() {
			const session = this.bridge.session;
			return Pdf.edit( session.getPdfWorkingState(), this.bridge.getLiveState() );
		}

		restoreHistoryState( entry, apply ) {
			const session = this.bridge.session;
			if ( !this.supportsPdfSurfaceHistory() || this.recovering || this.committing ) { return false; }
			let display;
			this.committing = true;
			try {
				const previous = session.getPdfWorkingState(), state = Pdf.entryState( entry, previous );
				display = Pdf.prepareDisplay( this.bridge.editor, state );
				session.updatePdfWorkingState( state );
				try { display.commit(); } catch ( error ) { session.updatePdfWorkingState( previous ); throw error; }
				Pdf.refreshDisplay( display, () => apply( state ) );
			} catch ( error ) { return false; } finally {
				if ( display ) { display.release(); }
				this.committing = false;
			}
			this.syncDirty();
			return true;
		}

		/** Return the existing navigator's inventory from this admitted saved PDF group. */
		getPageContext() {
			const draft = this.bridge.session.getDraft(), surfaces = draft.pdf.baseSnapshot.surfaces;
			const anchor = surfaces.find( surface => surface.id === draft.surfaceId );
			return { pagesWithLayers: anchor ? surfaces.filter( surface => surface.kind === 'pdf' &&
				surface.label === anchor.label && surface.source.fileTitle === anchor.source.fileTitle && surface.layers.length )
				.map( surface => surface.source.page ).sort( ( left, right ) => left - right ) : [] };
		}

		syncDirty() {
			this.bridge.capture();
			const dirty = this.bridge.session.getStatus().dirty;
			this.bridge.editor.stateManager.set( 'isDirty', dirty );
			return dirty;
		}

		invalidate() {
			this.generation++;
			this.turnPending = false;
			if ( this.recoveryOperation ) {
				this.bridge.session.cancelPreparedPdfDraft( this.recoveryOperation.handle || this.recoveryOperation.preparation );
				this.recoveryOperation = null;
				this.recovering = false;
			}
			if ( this.pendingStage ) {
				this.pendingStage.dispose();
				this.pendingStage = null;
			}
			if ( this.stage ) {
				this.stage.dispose();
				this.stage = null;
			}
		}

		witness( complete = false ) {
			const editor = this.bridge.editor;
			return canonical( { draft: this.bridge.session.getDraft(), live: this.bridge.getLiveState(),
				history: editor.historyManager.captureTimeline(), page: editor.page,
				url: window.location.href, imageUrl: editor.canvasManager.config.backgroundImageUrl,
				...( complete ? { dirty: editor.stateManager.get( 'isDirty' ), timelines: Array.from( this.timelines ),
					pageCount: editor.pageCount, editorImageUrl: editor.config.imageUrl,
					geometry: [ editor.canvasManager.baseWidth, editor.canvasManager.baseHeight,
						editor.stateManager.get( 'baseWidth' ), editor.stateManager.get( 'baseHeight' ) ] } : {} ) } );
		}

		assertReady() {
			const editor = this.bridge.editor, status = this.bridge.session.getStatus();
			if ( this.bridge.disposed || !this.bridge.loaded || this.bridge.saving || this.bridge.reconciling || this.recovering ||
				status.phase !== 'ready' || status.readOnly || editor.isDestroyed ||
				!editor.canvasManager || editor.canvasManager.isDestroyed ||
				!editor.historyManager || typeof editor.syncPageInUrl !== 'function' ||
				typeof editor.refreshPageControls !== 'function' ) {
				throw new Error( 'layers-editor-session-unavailable' );
			}
			editor.historyManager.captureTimeline();
		}

		request( page ) {
			const draft = this.bridge.session.getDraft();
			return this.reader.read( { owner: draft.owner, revisionId: draft.baseRevisionId,
				binding: draft.pdf.binding, page } ).then( context => {
				if ( this.exactSource && ( !context.exactSource || Object.hasOwn( context.exactSource, 'sourceKey' ) ) ) {
					throw new Error( 'layers-page-load-failed' );
				}
				return context;
			} );
		}

		freshTimeline( state, saved = true ) {
			return this.bridge.editor.historyManager.copyTimeline( {
				history: [ Pdf.entry( state, 'Initial state' ) ],
				historyIndex: 0, lastSaveHistoryIndex: saved ? 0 : -1,
				maxHistorySteps: this.bridge.editor.historyManager.maxHistorySteps
			} );
		}

		captureDraftHistory() {
			const session = this.bridge.session, draft = session.getDraft();
			const anchor = draft.snapshot.surfaces.find( member => member.id === draft.surfaceId );
			const timelines = new Map( this.timelines );
			timelines.set( session.getPdfStatus().page, this.bridge.editor.historyManager.captureTimeline( true ) );
			const members = Array.from( timelines, ( [ page, timeline ] ) => {
				const member = draft.snapshot.surfaces.find( surface => surface.kind === 'pdf' &&
					surface.label === anchor.label && surface.source.fileTitle === anchor.source.fileTitle &&
					surface.source.page === page ) || Array.from( session._pdf.temporary.values() )
					.find( surface => surface.source.page === page );
				if ( !member ) throw new Error( 'layers-invalid-page-owned-draft' );
				return { page, surfaceId: member.id, source: member.source,
					timeline: this.bridge.editor.historyManager.copyTimeline( timeline ) };
			} );
			return this.copyDraftHistory( { version: 1, owner: draft.owner,
				baseRevisionId: draft.baseRevisionId, surfaceId: draft.surfaceId,
				binding: draft.pdf.binding, pageCount: draft.pdf.pageCount, members }, draft );
		}

		copyDraftHistory( input, draft, contexts = null ) {
			const history = this.bridge.session._pdfCopy( input );
			const shape = ( value, keys ) => value && typeof value === 'object' && !Array.isArray( value ) &&
				Object.keys( value ).length === keys.length && keys.every( key =>
					Object.prototype.hasOwnProperty.call( value, key ) );
			const fail = () => { throw new Error( 'layers-invalid-page-owned-draft' ); };
			if ( !shape( history, [ 'version', 'owner', 'baseRevisionId', 'surfaceId', 'binding', 'pageCount', 'members' ] ) ||
				!draft.pdf || history.version !== 1 || history.owner !== draft.owner ||
				history.baseRevisionId !== draft.baseRevisionId || history.surfaceId !== draft.surfaceId ||
				history.binding !== draft.pdf.binding || history.pageCount !== draft.pdf.pageCount ||
				!Number.isInteger( history.pageCount ) || history.pageCount < 1 ||
				!Array.isArray( history.members ) || !history.members.length ) fail();
			const anchor = draft.snapshot.surfaces.find( member => member.id === draft.surfaceId );
			if ( !anchor || anchor.kind !== 'pdf' ) fail();
			const pages = new Set(), ids = new Set();
			for ( const member of history.members ) {
				if ( !shape( member, [ 'page', 'surfaceId', 'source', 'timeline' ] ) ||
					!Number.isInteger( member.page ) || member.page < 1 || member.page > history.pageCount ||
					pages.has( member.page ) || typeof member.surfaceId !== 'string' || !member.surfaceId ||
					ids.has( member.surfaceId ) || canonical( member.source ) !==
					canonical( { ...draft.pdf.original, page: member.page } ) ) fail();
				const stored = draft.snapshot.surfaces.find( surface => surface.kind === 'pdf' &&
					surface.label === anchor.label && surface.source.fileTitle === anchor.source.fileTitle &&
					surface.source.page === member.page );
				if ( stored && ( stored.id !== member.surfaceId || canonical( stored.source ) !== canonical( member.source ) ) ) fail();
				if ( !stored && contexts ) {
					const context = contexts.find( value => value.page === member.page );
					if ( !context || context.surface.id !== member.surfaceId ||
						canonical( context.surface.source ) !== canonical( member.source ) ) fail();
				}
				if ( !shape( member.timeline, [ 'history', 'historyIndex', 'lastSaveHistoryIndex', 'maxHistorySteps' ] ) ) fail();
				member.timeline = this.bridge.editor.historyManager.copyTimeline( member.timeline );
				if ( !member.timeline.history.length ) fail();
				const current = stored || contexts?.find( value => value.page === member.page )?.surface;
				if ( current ) {
					Pdf.promoteCurrent( member.timeline, current, ( a, b ) => canonical( a ) === canonical( b ) );
					Pdf.validateTimeline( member.timeline, current );
				}
				pages.add( member.page );
				ids.add( member.surfaceId );
			}
			if ( !pages.has( draft.pdf.initialPage ) ) fail();
			return history;
		}

		transferTimeline( page ) { return this.timelines.get( page ); }

		async inspectTransferPage( page ) {
			this.assertReady();
			return this.bridge.session._pdfAdmit( await this.request( page ) ).surface;
		}

		async turn( page, action ) {
			if ( this.bridge.disposed || this.bridge.editor?.apiManager?.pageOwnedRecoveryActions?.pdfBusy ) { return false; }
			let generation = this.generation;
			let stage, pending;
			try {
				this.assertReady();
				this.invalidate();
				generation = this.generation;
				this.turnPending = true;
				const editor = this.bridge.editor, session = this.bridge.session;
				const previous = session.getPdfStatus().page;
				this.bridge.capture();
				const witness = this.witness( true ), version = this.version;
				const image = editor.canvasManager.backgroundImage;
				const geometry = [ editor.canvasManager.canvas.width, editor.canvasManager.canvas.height ];
				const timeline = editor.historyManager.captureTimeline();
				const current = () => {
					this.assertReady();
					if ( generation !== this.generation || version !== this.version ||
						witness !== this.witness( true ) || image !== editor.canvasManager.backgroundImage ||
						geometry[ 0 ] !== editor.canvasManager.canvas.width ||
						geometry[ 1 ] !== editor.canvasManager.canvas.height || ( stage && this.stage !== stage ) ) {
						throw new Error( 'layers-page-load-failed' );
					}
				};
				const peer = await this.request( page );
				current();
				let context = peer;
				if ( action ) {
					session._pdfAdmit( peer );
					const source = session._pdfAdmit( await this.request( previous ) );
					current();
					if ( action.display === previous ) { context = source; }
				}
				pending = this.pendingStage = this.background.prepare( editor.canvasManager, context, current,
					value => { stage = this.stage = value; } );
				if ( await pending.promise !== stage ) { throw new Error( 'layers-page-load-failed' ); }
				current();
				const draft = session.getDraft();
				const anchor = draft.snapshot.surfaces.find( member => member.id === draft.surfaceId );
				const member = draft.snapshot.surfaces.find( item => item.kind === 'pdf' &&
					item.label === anchor.label && item.source.fileTitle === anchor.source.fileTitle &&
					item.source.page === page ) || peer.surface;
				let target = editor.historyManager.preflightTimeline( this.timelines.has( page ) ?
					this.timelines.get( page ) : this.freshTimeline( member ) );
				let pair;
				if ( action ) {
					pair = await window.Layers.Editor.PdfPageTransfer.plan( editor, action, session.getPdfWorkingState(), member, timeline, target );
					current();
					editor.historyManager.preflightPdfImportTimeline( timeline, previous );
					editor.historyManager.preflightPdfImportTimeline( target, page );
					if ( pair.stay ) { target = timeline; }
					page = action.display;
				}
				if ( editor.historyManager.hasPdfImportHistory && editor.historyManager.hasPdfImportHistory() ) {
					editor.historyManager.preflightPdfImportTimeline( target, page );
				}
				editor.canvasManager.preflightStagedBackground( stage );
				current();
				pending.verify( stage );
				this.committing = true;
				try {
					const state = pair ? session.transferPdfLayers( peer, pair ) : session.selectPdfPage( context );
					if ( pair ) {
						this.timelines.set( action.peer, pair.other );
						editor.page = page;
					}
					this.timelines.set( previous, timeline );
					this.bridge._applyState( state, false );
					editor.historyManager.restoreTimeline( target );
					editor.canvasManager.commitStagedBackground( stage );
					editor.config.imageUrl = stage.url;
					if ( context.exactSource ) { editor.imageUrl = stage.url; }
					editor.page = page;
					editor.pageCount = context.pageCount;
					editor.syncPageInUrl( page );
					editor.refreshPageControls();
					editor.stateManager.set( 'isDirty', session.getStatus().dirty );
					// IDs belong to one page. Notify the canvas and Properties only after the turn succeeds.
					if ( pair || page !== previous ) {
						editor.stateManager.set( 'canvasLayerSelected', false );
						editor.stateManager.set( 'selectedLayerIds', pair ? pair.selected : [] );
					}
				} finally {
					this.committing = false;
				}
				return true;
			} catch ( error ) {
				if ( !this.bridge.disposed && generation === this.generation ) {
					if ( action && error?.transferRefused ) { window.Layers.Editor.PdfPageTransfer.fail(); }
					else { this.bridge.editor.notifyPdfPageNavigationFailure( page ); }
				}
				return false;
			} finally {
				if ( generation === this.generation ) { this.turnPending = false; }
				pending?.dispose();
				if ( this.pendingStage === pending ) { this.pendingStage = null; }
				if ( stage ) {
					stage.dispose();
					if ( this.stage === stage ) {
						this.stage = null;
					}
				}
			}
		}

		confirmBase() {
			const editor = this.bridge.editor, session = this.bridge.session;
			if ( session.getStatus().phase !== 'ready' || editor.historyManager.batchMode ) {
				return;
			}
			const active = session.getPdfStatus().page;
			this.timelines.set( active, editor.historyManager.captureTimeline() );
			const draft = session.getDraft(), anchor = draft.pdf.baseSnapshot.surfaces.find( member => member.id === draft.surfaceId );
			for ( const [ page, previous ] of this.timelines ) {
				const timeline = editor.historyManager.copyTimeline( previous );
				const member = draft.pdf.baseSnapshot.surfaces.find( surface => surface.kind === 'pdf' &&
					surface.label === anchor.label && surface.source.fileTitle === anchor.source.fileTitle && surface.source.page === page );
				timeline.lastSaveHistoryIndex = -1;
				if ( member ) {
					for ( let index = timeline.history.length - 1; index >= 0; index-- ) {
						if ( Pdf.matches( timeline.history[ index ], member, ( a, b ) => canonical( a ) === canonical( b ) ) ) {
							timeline.lastSaveHistoryIndex = index;
							break;
						}
					}
				}
				this.timelines.set( page, timeline );
			}
			editor.historyManager.restoreTimeline( this.timelines.get( active ) );
		}

		async restoreDraft( candidate ) {
			this.invalidate();
			this.assertReady();
			const editor = this.bridge.editor, session = this.bridge.session;
			candidate = session._pdfCopy( candidate );
			const pdf = session.getPdfStatus(), generation = this.generation, version = this.version;
			if ( pdf.page !== pdf.initialPage ) {
				throw new Error( 'layers-editor-session-unavailable' );
			}
			this.bridge.capture();
			const witness = this.witness( true );
			const anchor = candidate.pdfDraft.snapshot.surfaces.find( member => member.id === candidate.pdfDraft.surfaceId );
			const history = candidate.pdfHistory === undefined ? null :
				this.copyDraftHistory( candidate.pdfHistory, candidate.pdfDraft );
			const preparedTimelines = new Map( history ? history.members.map( member => [ member.page,
				editor.historyManager.preflightTimeline( member.timeline ) ] ) : [] );
			const pages = new Set( [ pdf.initialPage ] );
			if ( history ) history.members.forEach( member => pages.add( member.page ) );
			for ( const member of candidate.pdfDraft.snapshot.surfaces ) {
				if ( member.kind === 'pdf' && member.label === anchor.label &&
					member.source.fileTitle === anchor.source.fileTitle ) {
					pages.add( member.source.page );
				}
			}
			this.recovering = true;
			const operation = {};
			this.recoveryOperation = operation;
			let stage, pending, handle;
			const image = editor.canvasManager.backgroundImage;
			const current = () => {
				if ( this.bridge.disposed || editor.isDestroyed || editor.canvasManager.isDestroyed ||
					editor.historyManager.isDestroyed || editor.historyManager.batchMode ||
					this.bridge.saving || this.bridge.reconciling || this.recoveryOperation !== operation ||
					generation !== this.generation || version !== this.version || witness !== this.witness( true ) ||
					image !== editor.canvasManager.backgroundImage || session.getStatus().phase !== 'ready' ||
					session.getStatus().readOnly ||
					( stage && ( this.stage !== stage || !stage.ready || !editor.canvasManager.exactStages ||
						!editor.canvasManager.exactStages.has( stage ) ) ) ) {
					throw new Error( 'layers-editor-session-unavailable' );
				}
			};
			try {
				const contexts = [];
				for ( const page of pages ) {
					contexts.push( await this.request( page ) );
					current();
				}
				const initial = contexts.find( context => context.page === pdf.initialPage );
				pending = this.pendingStage = this.background.prepare( editor.canvasManager, initial, current,
					value => { stage = this.stage = value; } );
				if ( await pending.promise !== stage ) { throw new Error( 'layers-page-load-failed' ); }
				current();
				if ( history ) this.copyDraftHistory( history, candidate.pdfDraft, contexts );
				const timeline = history ? preparedTimelines.get( pdf.initialPage ) :
					this.freshTimeline( anchor, false );
				operation.preparation = session.preparePdfDraftWithHistory( candidate.pdfDraft, contexts );
				handle = await operation.preparation;
				operation.handle = handle;
				for ( const value of preparedTimelines.values() ) editor.historyManager.preflightTimeline( value );
				editor.historyManager.preflightTimeline( timeline );
				editor.canvasManager.preflightStagedBackground( stage );
				current();
				pending.verify( stage );
				this.committing = true;
				try {
					const state = session.commitPreparedPdfDraft( handle );
					this.timelines = preparedTimelines;
					this.bridge._applyState( state, false );
					editor.historyManager.restoreTimeline( timeline );
					editor.canvasManager.commitStagedBackground( stage );
					editor.config.imageUrl = stage.url;
					if ( initial.exactSource ) { editor.imageUrl = stage.url; }
					editor.page = pdf.initialPage;
					editor.pageCount = pdf.pageCount;
					editor.syncPageInUrl( pdf.initialPage );
					editor.refreshPageControls();
					editor.stateManager.set( 'isDirty', session.getStatus().dirty );
					if ( candidate.publicationBlocked ) {
						session.blockPublication();
					}
				} finally {
					this.committing = false;
				}
			} finally {
				pending?.dispose();
				if ( this.pendingStage === pending ) { this.pendingStage = null; }
				session.cancelPreparedPdfDraft( handle || operation.preparation );
				if ( this.recoveryOperation === operation ) {
					this.recoveryOperation = null;
					this.recovering = false;
				}
				if ( stage ) {
					stage.dispose();
					if ( this.stage === stage ) this.stage = null;
				}
			}
		}

		dispose() {
			this.invalidate();
			this.background.destroy();
			this.unsubscribers.forEach( unsubscribe => unsubscribe() );
			this.unsubscribers = [];
		}
	}
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedPdfEditorCoordinator = PageOwnedPdfEditorCoordinator;
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedPdfEditorCoordinator;
	}
}() );
