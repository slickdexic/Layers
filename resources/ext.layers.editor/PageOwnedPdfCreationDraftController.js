/** Explicit local drafts for the new-PDF host; existing lifecycle/UI callers remain unchanged. */
( function () {
	'use strict';
	const records = new WeakMap(), candidates = new WeakMap(), exitStores = new WeakMap(), discards = new WeakMap();
	const failure = () => Object.assign( new Error( 'layers-draft-storage-failed' ), { code: 'layers-draft-storage-failed' } );
	function canonical( value ) {
		if ( Array.isArray( value ) ) return '[' + value.map( canonical ).join( ',' ) + ']';
		if ( value && typeof value === 'object' ) return '{' + Object.keys( value ).sort()
			.map( key => JSON.stringify( key ) + ':' + canonical( value[ key ] ) ).join( ',' ) + '}';
		return JSON.stringify( value );
	}
	function data( controller, discarding = false ) {
		const record = records.get( controller );
		if ( !record || record.disposed || ( record.discarding && !discarding ) || record.store._writerId !== record.writer || record.store._storage !== record.storage ||
			record.store._read !== record.read || record.store._write !== record.write ) throw failure();
		for ( const method of record.methods ) if ( method.object[ method.key ] !== method.value ) throw failure();
		const current = record.host.getDraft().creation.target;
		if ( current.owner !== record.scope.owner || current.revisionId !== record.scope.baseRevisionId || current.surfaceId !== record.scope.surfaceId ||
			current.pageId !== record.pageId ) throw failure();
		return record;
	}
	function readCandidate( record, writer ) {
		record.store.selectRecovery( writer );
		try { return record.store.read( record.scope ); }
		finally { record.store.selectRecovery( record.writer ); }
	}
	function inspect( record, handle ) {
		const candidate = candidates.get( handle );
		if ( !candidate || candidate.record !== record || readCandidate( record, candidate.writer ) !== candidate.raw ) throw failure();
		return candidate;
	}
	async function durable( store, capture ) {
		return typeof store.persistDurably === 'function' ? store.persistDurably( capture ) : capture();
	}
	async function revalidate( record, handle ) {
		const candidate = inspect( record, handle );
		if ( typeof record.store.revalidateRecovery !== 'function' ) return;
		record.store.selectRecovery( candidate.writer );
		try { await record.store.revalidateRecovery(); }
		finally { record.store.selectRecovery( record.writer ); }
		inspect( record, handle );
	}
	function discardable( record, reviewCancelled ) {
		const status = record.host.getStatus(), attempt = record.host.captureExitEnvelope().publicationAttempt;
		if ( ( reviewCancelled ? !record.cancelled || record.ready || attempt : !record.ready || record.cancelled ) ||
			record.reviewing || record.saving || record.checking ||
			status.saving || status.recovering || status.needsRefresh || ( status.publicationBlocked && !reviewCancelled ) ||
			![ 'ready', 'conflict', 'confirmed' ].includes( status.phase ) ||
			( attempt && ![ 'refused', 'confirmed' ].includes( attempt.dispatchState ) ) ) throw failure();
	}
	class PageOwnedPdfCreationDraftController {
		/** Lifecycle callers must use this actual controller with its original host and attempt retention. */
		static ownsHost( controller, host ) {
			try { const record = data( controller ); return record.host === host && record.retainAttempt; } catch ( error ) { return false; }
		}

		getLifecycleStatus() {
			const record = data( this );
			return { ready: record.ready, reviewing: record.reviewing, saving: record.saving, checking: record.checking, cancelled: record.cancelled };
		}

		/** The supplied PageOwnedDraftStore must have its own independent writer ID. */
		constructor( host, store, identity, options ) {
			if ( !host || !store || !identity || typeof identity.wiki !== 'string' || !identity.wiki ||
				typeof identity.user !== 'string' || !identity.user || !/^[a-f0-9]{32}$/.test( store._writerId ) ) throw failure();
			const target = host.getDraft().creation.target;
			let retainAttempt = false;
			if ( options !== undefined ) {
				const property = options && Object.getOwnPropertyDescriptor( options, 'retainPublicationAttempt' );
				if ( !options || Reflect.ownKeys( options ).length !== 1 || !property || !Object.hasOwn( property, 'value' ) || property.value !== true ) throw failure();
				retainAttempt = true;
			}
			const methods = [ [ host, [ 'getDraft', 'getStatus', 'captureDraftEnvelope', 'prepareDraftRecovery', 'commitDraftRecovery',
				'releaseDraftRecovery', 'blockPublication', 'save' ] ], [ store, [ 'write', 'read', 'listCandidates', 'selectRecovery' ] ] ]
				.flatMap( ( [ object, keys ] ) => keys.map( key => { if ( typeof object[ key ] !== 'function' ) throw failure();
					return { object, key, value: object[ key ] }; } ) );
			records.set( this, { host, store, methods, writer: store._writerId, storage: store._storage, pageId: target.pageId,
				read: store._read, write: store._write,
				scope: { wiki: identity.wiki, user: identity.user, owner: target.owner, baseRevisionId: target.revisionId, surfaceId: target.surfaceId },
				retainAttempt, disposed: false, ready: false, reviewing: false, saving: false, checking: false, cancelled: false, lastOwnedRaw: null,
				durableWrite: null, queuedDurableWrite: null } );
		}

		persist() {
			const record = data( this ); if ( !record.ready || record.reviewing || record.checking || record.cancelled ) throw failure();
			const json = JSON.stringify( { version: 1, scope: record.scope, pdfCreation: record.retainAttempt ? record.host.captureDraftEnvelope( { publicationAttempt: true } ) : record.host.captureDraftEnvelope() } );
			const current = readCandidate( record, record.writer );
			if ( current !== null && current !== record.lastOwnedRaw ) throw failure();
			record.store.write( record.scope, json );
			if ( readCandidate( record, record.writer ) !== json ) throw failure(); record.lastOwnedRaw = json;
			return json;
		}

		async persistDurably() {
			const record = data( this ), persist = this.persist, storePersist = record.store.persistDurably;
			const guard = () => {
				if ( data( this ) !== record || this.persist !== persist || record.store.persistDurably !== storePersist ) { throw failure(); }
			};
			const capture = async () => {
				guard();
				const raw = await durable( record.store, () => { guard(); return persist.call( this ); } );
				guard(); return raw;
			};
			// Share only a fresh capture still waiting behind the active autosave.
			let write = record.queuedDurableWrite;
			if ( !write ) {
				if ( record.durableWrite ) {
					write = record.durableWrite.catch( () => {} ).then( () => {
						record.queuedDurableWrite = null;
						return capture();
					} );
					record.queuedDurableWrite = write;
				} else { write = capture(); }
				record.durableWrite = write;
			}
			try { const raw = await write; guard(); return raw; }
			finally { if ( record.durableWrite === write ) { record.durableWrite = null; } }
		}

		async initialize() {
			const record = data( this );
			if ( typeof record.store.initialize === 'function' ) await record.store.initialize( record.scope );
			data( this );
		}

		listCandidates() {
			const record = data( this );
			return record.store.listCandidates( record.scope ).map( writer => {
				const raw = readCandidate( record, writer ), handle = Object.freeze( {} );
				candidates.set( handle, { record, writer, raw } ); return handle;
			} );
		}

		getRecoveryScope() { return { ...data( this ).scope }; }

		prepareRecoveryDiscard( handle ) {
			const record = data( this ), candidate = inspect( record, handle );
			return record.store.prepareRecoveryDiscard( record.scope, candidate.writer, candidate.raw );
		}

		inspectCandidate( handle ) {
			const record = data( this ), candidate = inspect( record, handle );
			try {
				const envelope = JSON.parse( candidate.raw );
				if ( !envelope || Object.keys( envelope ).length !== 3 || envelope.version !== 1 ||
					canonical( envelope.scope ) !== canonical( record.scope ) || !envelope.pdfCreation ||
					( [ 2, 3, 4 ].includes( envelope.pdfCreation.version ) && !record.retainAttempt ) ) throw failure();
				return envelope.pdfCreation;
			} catch ( error ) { throw failure(); }
		}

		/** Reuse the approved dialog's choose/confirm interface; neither step grants native authority. */
		async review( ui ) {
			const record = data( this ); if ( record.reviewing || record.saving || record.checking || !ui || typeof ui.choose !== 'function' || typeof ui.confirm !== 'function' ) throw failure();
			record.reviewing = true; record.ready = false; const plans = [];
			try {
				if ( typeof record.store.initialize === 'function' ) await record.store.initialize( record.scope );
				data( this );
				if ( ui.openSaved === true ) { record.ready = true; return false; }
				const handles = this.listCandidates();
				if ( !handles.length ) { record.ready = true; return false; }
				for ( const handle of handles ) {
					try { plans.push( { candidate: handle, ...record.host.prepareDraftRecovery( this.inspectCandidate( handle ) ) } ); }
					catch ( error ) { plans.push( { candidate: handle, handle: null, preview: {} } ); }
				}
				const selected = plans.length === 1 ? 0 : await ui.choose( plans.map( plan => plan.preview ) ); data( this );
				if ( !Number.isInteger( selected ) || selected < 0 || selected >= plans.length ) {
					record.cancelled = true; record.host.blockPublication(); return false;
				}
				const plan = plans[ selected ]; if ( !plan.handle ) throw failure(); inspect( record, plan.candidate );
				const restore = await ui.confirm( plan.preview, plan.candidate ); data( this );
				if ( !restore ) { record.cancelled = true; record.host.blockPublication(); return false; }
				inspect( record, plan.candidate );
				await revalidate( record, plan.candidate ); data( this );
				const restored = await record.host.commitDraftRecovery( plan.handle, () => { data( this ); inspect( record, plan.candidate ); },
					async () => { await revalidate( record, plan.candidate ); data( this ); } );
				record.ready = true; return restored;
			} finally {
				plans.forEach( plan => { if ( plan.handle ) record.host.releaseDraftRecovery( plan.handle ); } ); record.reviewing = false;
			}
		}

		async save( summary = '' ) {
			const record = data( this ); if ( !record.ready || record.reviewing || record.saving || record.checking || record.cancelled ) throw failure();
			record.saving = true; let result;
			try { result = await record.host.save( summary, async () => { data( this ); await this.persistDurably(); data( this ); }, () => { data( this ); } ); return result; }
			finally {
				record.saving = false;
				try { await this.persistDurably(); if ( result ) result.draftPersisted = true; }
				catch ( error ) { if ( result ) result.draftPersisted = false; }
			}
		}

		/** Inactive explicit check. A caller supplies a fresh independent store to retain the exact pre-check backup. */
		async reconcilePublication( dependencies, checkpointStore ) {
			const record = data( this ), host = record.host, reconcile = host.reconcilePublication;
			if ( !record.retainAttempt || !record.ready || record.reviewing || record.saving || record.checking || record.cancelled ||
				typeof reconcile !== 'function' || !checkpointStore || checkpointStore === record.store ||
				checkpointStore._storage !== record.storage || !/^[a-f0-9]{32}$/.test( checkpointStore._writerId ) ||
				checkpointStore._writerId === record.writer ) throw failure();
			const writer = checkpointStore._writerId, storage = checkpointStore._storage;
			const bindings = [ 'read', 'write', 'selectRecovery', '_read', '_write', '_validateAndBuildKey', '_recordKey' ]
				.map( key => { if ( typeof checkpointStore[ key ] !== 'function' ) throw failure(); return { key, value: checkpointStore[ key ] }; } );
			const checkpointRead = () => {
				if ( checkpointStore._writerId !== writer || checkpointStore._storage !== storage ||
					bindings.some( binding => checkpointStore[ binding.key ] !== binding.value ) ) throw failure();
				checkpointStore.selectRecovery( writer ); return checkpointStore.read( record.scope );
			};
			if ( typeof checkpointStore.initialize === 'function' ) await checkpointStore.initialize( record.scope );
			data( this ); if ( checkpointRead() !== null ) throw failure();
			const raw = await this.persistDurably();
			await durable( checkpointStore, () => { data( this ); checkpointStore.write( record.scope, raw );
				if ( checkpointRead() !== raw ) throw failure(); } );
			const check = () => {
				data( this ); if ( record.cancelled || record.reviewing || record.saving || !record.ready || host.reconcilePublication !== reconcile ||
					readCandidate( record, record.writer ) !== raw || checkpointRead() !== raw ||
					JSON.stringify( { version: 1, scope: record.scope, pdfCreation: host.captureDraftEnvelope( { publicationAttempt: true } ) } ) !== raw ) throw failure();
				data( this );
			};
			check(); record.checking = true; let result;
			try { result = await reconcile.call( host, dependencies, check ); return result; }
			finally {
				record.checking = false;
				if ( result && result.applied ) {
					try { await this.persistDurably(); result.draftPersisted = true; } catch ( error ) { result.draftPersisted = false; }
				}
			}
		}

		/** Validate the separate destination before installing a lifecycle or offering recovery; creates no candidate. */
		validateExitStore( store ) {
			const record = data( this ), owned = store && exitStores.get( store );
			if ( !record.retainAttempt || !store || store === record.store || store._storage !== record.storage ||
				!/^[a-f0-9]{32}$/.test( store._writerId ) || store._writerId === record.writer ||
				( owned && ( owned.record !== record || owned.writer !== store._writerId || owned.storage !== store._storage ||
					owned.methods.some( binding => store[ binding.key ] !== binding.value ) ) ) ) throw failure();
			store.selectRecovery( store._writerId ); if ( store.read( record.scope ) !== ( owned ? owned.raw : null ) ) throw failure();
		}

		/** Independent exit copy, including pending review/check/Save. Never rewrites the live or recovery writer. */
		preserveForExit( store ) {
			const record = data( this );
			if ( !record.retainAttempt || !store || store === record.store || store._storage !== record.storage ||
				!/^[a-f0-9]{32}$/.test( store._writerId ) || store._writerId === record.writer ) throw failure();
			let owned = exitStores.get( store );
			if ( !owned ) {
				owned = { record, writer: store._writerId, storage: store._storage, raw: null,
					methods: [ 'read', 'write', 'selectRecovery', '_read', '_write', '_validateAndBuildKey', '_recordKey' ].map( key => {
						if ( typeof store[ key ] !== 'function' ) throw failure(); return { key, value: store[ key ] };
					} ) };
			}
			const check = () => {
				data( this ); if ( owned.record !== record || store._writerId !== owned.writer || store._storage !== owned.storage ||
					owned.methods.some( method => store[ method.key ] !== method.value ) ) throw failure();
			};
			const read = () => { check(); store.selectRecovery( owned.writer ); return store.read( record.scope ); };
			if ( read() !== owned.raw ) throw failure(); exitStores.set( store, owned );
			const capture = () => JSON.stringify( { version: 1, scope: record.scope, pdfCreation: record.host.captureExitEnvelope() } );
			const raw = capture(), witness = record.host.witnessLifecycleExit();
			store.write( record.scope, raw ); if ( read() !== raw ) throw failure(); owned.raw = raw;
			witness(); check(); if ( capture() !== raw ) throw failure();
			return Object.freeze( { raw, preflight: () => { check(); if ( read() !== raw ) throw failure(); } } );
		}

		async preserveForExitAsync( store ) {
			const record = data( this );
			if ( typeof store.initialize === 'function' ) await store.initialize( record.scope );
			data( this ); return durable( store, () => this.preserveForExit( store ) );
		}

		/** Prepare exact owned-record retirement only. Recovery/checkpoint writers never become owned here. */
		prepareOwnedDiscard( exitStore, options ) {
			return this.prepareDiscardRecords( exitStore, options, false );
		}

		async prepareOwnedDiscardAsync( exitStore, options ) {
			await this.initializeExitStore( exitStore ); const record = data( this );
			return this.prepareDiscardRecords( exitStore, options, typeof record.store.retireGroupAsync === 'function' );
		}

		async initializeExitStore( exitStore ) {
			const record = data( this );
			if ( typeof exitStore.initialize === 'function' ) await exitStore.initialize( record.scope );
			data( this );
		}

		prepareDiscardRecords( exitStore, options, asynchronous ) {
			const record = data( this );
			const property = options && Object.getOwnPropertyDescriptor( options, 'reviewCancelled' );
			if ( options !== undefined && ( !property || !Object.hasOwn( property, 'value' ) || property.value !== true || Reflect.ownKeys( options ).length !== 1 ) ) throw failure();
			const reviewCancelled = options !== undefined; discardable( record, reviewCancelled );
			this.validateExitStore( exitStore );
			const exit = exitStores.get( exitStore ), storage = record.storage;
			const bindings = [ [ record.store, [ '_validateAndBuildKey', '_recordKey' ] ],
				[ exitStore, [ 'read', 'selectRecovery', '_read', '_write', '_validateAndBuildKey', '_recordKey' ] ],
				[ storage, [ 'getItem', 'setItem', 'removeItem' ] ] ].flatMap( ( [ object, names ] ) => names.map( key => {
				if ( typeof object[ key ] !== 'function' ) throw failure(); return { object, key, value: object[ key ] };
			} ) );
			const entries = [ { key: record.store._recordKey( record.store._validateAndBuildKey( record.scope ), record.writer ), raw: record.lastOwnedRaw },
				{ key: exitStore._recordKey( exitStore._validateAndBuildKey( record.scope ), exitStore._writerId ), raw: exit ? exit.raw : null } ];
			const writer = exitStore._writerId, witness = record.host.witnessLifecycleExit();
			const checkBindings = () => {
				if ( data( this, true ) !== record || record.reviewing || record.saving || record.checking ||
					( reviewCancelled ? !record.cancelled || record.ready : record.cancelled || !record.ready ) ||
					exitStore._storage !== storage || exitStore._writerId !== writer || exitStores.get( exitStore ) !== exit ||
					bindings.some( binding => binding.object[ binding.key ] !== binding.value ) ) throw failure();
			};
			const check = removed => {
				checkBindings();
				witness();
				if ( asynchronous ) {
					if ( readCandidate( record, record.writer ) !== record.lastOwnedRaw ) throw failure();
					exitStore.selectRecovery( writer ); if ( exitStore.read( record.scope ) !== ( exit ? exit.raw : null ) ) throw failure();
				} else for ( const entry of entries ) if ( record.read( entry.key ) !== ( removed.has( entry ) ? null : entry.raw ) ) throw failure();
				checkBindings(); witness();
			};
			check( new Set() ); const handle = Object.freeze( {} );
			discards.set( handle, { owner: this, record, entries, check, checkBindings, witness, exitStore, asynchronous, remove: storage.removeItem, storage } ); return handle;
		}

		async commitOwnedDiscardAsync( handle, ownerGuard ) {
			const plan = discards.get( handle ); if ( !plan || plan.owner !== this || typeof ownerGuard !== 'function' ) throw failure();
			if ( !plan.asynchronous ) return this.commitOwnedDiscard( handle, ownerGuard );
			discards.delete( handle ); const { record } = plan;
			plan.check( new Set() ); ownerGuard(); record.discarding = true;
			try {
				await record.store.retireGroupAsync( [ record.store, plan.exitStore ], () => {
					plan.checkBindings(); plan.witness(); ownerGuard(); plan.checkBindings(); plan.witness();
				} );
				record.disposed = true; return true;
			} finally { record.discarding = false; }
		}

		/** Synchronous retirement with rollback on refusal. No work, histories or other writers are changed. */
		commitOwnedDiscard( handle, ownerGuard ) {
			const plan = discards.get( handle ); if ( !plan || plan.owner !== this || typeof ownerGuard !== 'function' ) throw failure();
			if ( plan.asynchronous ) throw failure();
			discards.delete( handle ); const { record, entries, check, remove, storage } = plan, removed = new Set();
			check( removed ); ownerGuard(); check( removed ); record.discarding = true;
			try {
				for ( const entry of entries ) {
					check( removed ); ownerGuard(); check( removed );
					if ( entry.raw !== null ) { removed.add( entry ); remove.call( storage, entry.key ); }
					check( removed ); ownerGuard(); check( removed );
				}
				record.disposed = true; return true;
			} catch ( error ) {
				// A failed remove may already have removed its key. Restore exact bytes only into an absent destination.
				for ( const entry of removed ) {
					try { if ( record.read( entry.key ) === null ) record.write( entry.key, entry.raw ); } catch ( restoreError ) { /* Never overwrite foreign bytes. */ }
				}
				throw failure();
			} finally { record.discarding = false; }
		}

		releaseOwnedDiscard( handle ) { const plan = discards.get( handle ); if ( plan && plan.owner === this ) discards.delete( handle ); }

		/** Disposal never deletes backups or transfers the recovery source's writer ownership. */
		dispose() { const record = records.get( this ); if ( record ) record.disposed = true; }
	}
	window.Layers = window.Layers || {}; window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedPdfCreationDraftController = PageOwnedPdfCreationDraftController;
	if ( typeof module !== 'undefined' && module.exports ) module.exports = PageOwnedPdfCreationDraftController;
}() );
