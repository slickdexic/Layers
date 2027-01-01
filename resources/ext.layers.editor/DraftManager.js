/**
 * Draft Manager for Layers Editor
 * Handles auto-save to localStorage and draft recovery
 *
 * Debounced local backup and explicit recovery for the legacy editor.
 */
( function () {
	'use strict';

	/**
	 * Auto-save interval in milliseconds (30 seconds)
	 * @constant {number}
	 */
	const AUTO_SAVE_INTERVAL_MS = 30000;

	/**
	 * Debounce delay for auto-save trigger (5 seconds)
	 * Prevents saving on every keystroke
	 * @constant {number}
	 */
	const AUTO_SAVE_DEBOUNCE_MS = 5000;

	/**
	 * LocalStorage key prefix for legacy drafts (v1)
	 * @constant {string}
	 */
	const STORAGE_KEY_PREFIX = 'layers-draft-';

	/**
	 * LocalStorage key prefix for versioned injective drafts (v2)
	 * @constant {string}
	 */
	const STORAGE_KEY_PREFIX_V2 = 'layers-draft-v2:';
	const FILE_DRAFT_PREFIX = 'layers-draft-v3:';
	function validWitness( value ) {
		return typeof value === 'string' && value.length === 64 && /^[0-9a-f]{64}$/.test( value );
	}

	function validSha1( value ) {
		return typeof value === 'string' && ( value.length === 31 || value.length === 40 ) &&
			/^(?:[0-9a-z]{31}|[0-9a-f]{40})$/.test( value );
	}

	function openingSource( config ) {
		const witness = config?.sourceWitness;
		const sha1 = config?.sourceSha1;
		return { witness: validWitness( witness ) ? witness : null, sha1: validSha1( sha1 ) ? sha1 : null };
	}

	function fileDraftPrefix( targetKey ) {
		return FILE_DRAFT_PREFIX + targetKey.slice( STORAGE_KEY_PREFIX_V2.length, -1 ) + ',';
	}

	function uniqueDraftKey( targetKey, source ) {
		const bytes = window.crypto.getRandomValues( new Uint8Array( 16 ) );
		const nonce = Array.from( bytes, byte => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
		return fileDraftPrefix( targetKey ) + JSON.stringify( [ source?.witness || null, source?.sha1 || null, nonce ] ).slice( 1 );
	}

	/** Read the upload identity without reading an unrelated source's potentially large draft. */
	function fileKeySource( key, targetKey ) {
		const prefix = fileDraftPrefix( targetKey );
		if ( typeof key !== 'string' || !key.startsWith( prefix ) ) { return null; }
		try {
			const tuple = JSON.parse( '[' + key.slice( prefix.length ) );
			if ( Array.isArray( tuple ) && tuple.length === 3 && typeof tuple[ 2 ] === 'string' &&
				/^[0-9a-f]{32}$/.test( tuple[ 2 ] ) && tuple[ 2 ].length === 32 &&
				( tuple[ 0 ] === null || validWitness( tuple[ 0 ] ) ) && ( tuple[ 1 ] === null || validSha1( tuple[ 1 ] ) ) ) {
				return { sourceWitness: tuple[ 0 ], sourceSha1: tuple[ 1 ] };
			}
		} catch ( error ) { /* Invalid storage key remains untouched. */ }
		return null;
	}

	function readableDraft( draft ) {
		return draft && Array.isArray( draft.layers ) && draft.layers.every( ( layer ) =>
			layer && typeof layer === 'object' && !Array.isArray( layer ) );
	}

	/**
	 * DraftManager class
	 */
	class DraftManager {
		/**
		 * Create a DraftManager instance
		 *
		 * @param {Object} editor - The LayersEditor instance
		 */
		constructor( editor ) {
			this.editor = editor;
			this.filename = editor.filename || '';
			this.isFileDraft = editor.config?.isSlide !== true;
			this.openingSource = openingSource( editor.config );
			this.wikiScope = ( editor && editor.wikiScope !== undefined && editor.wikiScope !== null ) ?
				String( editor.wikiScope ) :
				DraftManager.getWikiScope();
			this.userScope = ( editor && editor.userScope !== undefined && editor.userScope !== null ) ?
				String( editor.userScope ) :
				DraftManager.getUserScope();
			// Retain legacy key prefix for backward-compatible lookups
			this.storageKey = STORAGE_KEY_PREFIX +
				this.userScope + '-' +
				this.filename.replace( /[^a-zA-Z0-9_.-]/g, '_' ) +
				'_' + DraftManager.fnv1a( this.filename );
			this.autoSaveTimer = null;
			this.debounceTimer = null;
			this.isRecoveryMode = false;
			this.lastWriteFailed = false;
			this.ownedDrafts = new Map();
			this.unreadableDrafts = new Set();
			this.loadedDraftRecord = null;
			this.stateSubscription = null;
			this.ambiguousLegacyRecord = null;
			this.legacyNoticeElement = null;
			this.legacyOverlayElement = null;
			this.legacyDialogElement = null;
			this.legacyDialogKeyHandler = null;
			this.previousDialogFocus = null;

			this.initialize();
		}

		/**
		 * Identify the current wiki for draft key scoping.
		 *
		 * Include the script path to distinguish wikis sharing an origin.
		 *
		 * @return {string} Stable wiki identifier ('default' when unknown)
		 */
		static getWikiScope() {
			if ( typeof mw === 'undefined' || !mw.config || !mw.config.get ) {
				return 'default';
			}
			const wikiId = mw.config.get( 'wgWikiID' ) || mw.config.get( 'wgWikiId' );
			let scope;
			if ( wikiId ) {
				scope = String( wikiId );
			} else {
				const dbName = mw.config.get( 'wgDBname' ) || 'default';
				const dbPrefix = mw.config.get( 'wgDBprefix' );
				scope = ( dbPrefix && dbName !== 'default' ) ? dbName + '-' + dbPrefix : dbName;
			}
			const scriptPath = mw.config.get( 'wgScriptPath' );
			if ( scriptPath && typeof scriptPath === 'string' && scriptPath !== '' && scriptPath !== '/' ) {
				scope = scope + ':' + scriptPath;
			}
			return scope;
		}

		/**
		 * Get candidate wiki scopes for discovering drafts created under prior branches.
		 *
		 * @return {string[]} Array of candidate wiki scopes
		 */
		static getCandidateWikiScopes() {
			const scopes = [];
			const current = DraftManager.getWikiScope();
			scopes.push( current );

			if ( typeof mw !== 'undefined' && mw.config && mw.config.get ) {
				const wikiId = mw.config.get( 'wgWikiID' ) || mw.config.get( 'wgWikiId' );
				if ( wikiId && !scopes.includes( String( wikiId ) ) ) {
					scopes.push( String( wikiId ) );
				}
				const dbName = mw.config.get( 'wgDBname' );
				if ( dbName ) {
					const dbStr = String( dbName );
					if ( !scopes.includes( dbStr ) ) {
						scopes.push( dbStr );
					}
					const dbPrefix = mw.config.get( 'wgDBprefix' );
					if ( dbPrefix ) {
						const prefixed = dbStr + '-' + String( dbPrefix );
						if ( !scopes.includes( prefixed ) ) {
							scopes.push( prefixed );
						}
					}
				}
			}

			if ( !scopes.includes( 'default' ) ) {
				scopes.push( 'default' );
			}
			return scopes;
		}

		/**
		 * Identify the current user for draft key scoping.
		 *
		 * @return {string} Stable per-user token ('anon' when logged out)
		 */
		static getUserScope() {
			if ( typeof mw === 'undefined' || !mw.config || !mw.config.get ) {
				return 'anon';
			}
			const id = mw.config.get( 'wgUserId' );
			return id ? 'u' + id : 'anon';
		}

		/**
		 * Injective encoding of the complete draft identity tuple:
		 * [ wikiScope, userScope, filename, setName, page ]
		 *
		 * @param {string} wikiScope Wiki scope
		 * @param {string} userScope User scope
		 * @param {string} filename Original filename
		 * @param {string} setName Original set name
		 * @param {number|string} page Normalized page number
		 * @return {string} Versioned storage key
		 */
		static encodeKey( wikiScope, userScope, filename, setName, page ) {
			const w = ( wikiScope !== undefined && wikiScope !== null ) ? String( wikiScope ) : 'default';
			const u = ( userScope !== undefined && userScope !== null ) ? String( userScope ) : 'anon';
			const f = ( filename !== undefined && filename !== null ) ? String( filename ) : '';
			const s = ( setName !== undefined && setName !== null ) ? String( setName ) : '';
			const p = Math.max( 1, parseInt( page, 10 ) || 1 );
			return STORAGE_KEY_PREFIX_V2 + JSON.stringify( [ w, u, f, s, p ] );
		}

		/**
		 * Decode and validate a versioned five-element identity tuple.
		 *
		 * @param {string} key Storage key
		 * @return {Object|null} Decoded tuple or null if not a valid v2 key
		 */
		static decodeKey( key ) {
			if ( typeof key !== 'string' || key.indexOf( STORAGE_KEY_PREFIX_V2 ) !== 0 ) {
				return null;
			}
			try {
				const tuple = JSON.parse( key.slice( STORAGE_KEY_PREFIX_V2.length ) );
				if ( Array.isArray( tuple ) && tuple.length === 5 &&
					typeof tuple[ 0 ] === 'string' && tuple[ 0 ].length > 0 &&
					typeof tuple[ 1 ] === 'string' && tuple[ 1 ].length > 0 &&
					typeof tuple[ 2 ] === 'string' &&
					typeof tuple[ 3 ] === 'string' &&
					Number.isInteger( tuple[ 4 ] ) && tuple[ 4 ] >= 1
				) {
					return {
						wikiScope: tuple[ 0 ],
						userScope: tuple[ 1 ],
						filename: tuple[ 2 ],
						setName: tuple[ 3 ],
						page: tuple[ 4 ]
					};
				}
			} catch ( e ) {
				return null;
			}
			return null;
		}

		/**
		 * Short FNV-1a hash of a string for collision avoidance in storage keys
		 *
		 * @param {string} s Input string
		 * @return {string} 4-character base36 hash
		 */
		static fnv1a( s ) {
			s = ( s !== undefined && s !== null ) ? String( s ) : '';
			let h = 2166136261;
			for ( let i = 0; i < s.length; i++ ) {
				h = Math.imul( h ^ s.charCodeAt( i ), 16777619 ) >>> 0;
			}
			return ( h >>> 0 ).toString( 36 ).slice( 0, 4 );
		}

		/**
		 * Initialize the draft manager
		 */
		initialize() {
			// Clean up existing subscription before creating new one (MEM-2 leak prevention)
			if ( this.stateSubscription && typeof this.stateSubscription === 'function' ) {
				this.stateSubscription();
				this.stateSubscription = null;
			}

			// Subscribe to layer changes to trigger auto-save
			if ( this.editor.stateManager && typeof this.editor.stateManager.subscribe === 'function' ) {
				this.stateSubscription = this.editor.stateManager.subscribe( 'layers', () => {
					this.scheduleAutoSave();
				} );
			}

			// Start periodic auto-save check
			this.startAutoSaveTimer();
		}

		/**
		 * Build an unambiguous v2 storage key for an explicit file, set name, and page.
		 *
		 * @param {string} [filename] Target filename
		 * @param {string} [setName] Target set name
		 * @param {number|string} [page] Target page number
		 * @param {Object} [options] Context overrides
		 * @return {string} Storage key
		 */
		buildStorageKey( filename, setName, page, options ) {
			const opts = ( typeof options === 'object' && options !== null ) ? options : {};
			const wiki = ( opts.wikiScope !== undefined ) ? opts.wikiScope : this.wikiScope;
			const user = ( opts.userScope !== undefined ) ? opts.userScope : this.userScope;
			const file = ( opts.filename !== undefined ) ?
				opts.filename :
				( ( filename !== undefined && filename !== null ) ? filename : ( this.filename || '' ) );
			const set = ( opts.setName !== undefined ) ?
				opts.setName :
				( ( setName !== undefined && setName !== null ) ? setName : '' );
			const pageVal = ( opts.page !== undefined ) ?
				opts.page :
				( page !== undefined ? page : 1 );

			return DraftManager.encodeKey( wiki, user, file, set, pageVal );
		}

		/**
		 * Build a legacy v1 storage key for backward-compatibility lookups.
		 *
		 * @param {string} [filename] Target filename
		 * @param {string} [setName] Target set name
		 * @param {number|string} [page] Target page number
		 * @param {string} [userScope] Target user scope
		 * @return {string} Legacy storage key
		 */
		buildLegacyStorageKey( filename, setName, page, userScope ) {
			const file = ( filename !== undefined && filename !== null ) ?
				String( filename ) :
				( this.filename || '' );
			const set = ( setName !== undefined && setName !== null ) ?
				String( setName ) :
				'';
			const pageNum = Math.max( 1, parseInt( page, 10 ) || 1 );
			const pageSuffix = pageNum > 1 ? '-p' + pageNum : '';
			const u = ( userScope !== undefined && userScope !== null ) ?
				String( userScope ) :
				( this.userScope || 'anon' );

			if ( file === this.filename && u === this.userScope && this.storageKey ) {
				return this.storageKey + '-' + set.replace( /[^a-zA-Z0-9_.-]/g, '_' ) + pageSuffix;
			}

			return STORAGE_KEY_PREFIX +
				u + '-' +
				file.replace( /[^a-zA-Z0-9_.-]/g, '_' ) +
				'_' + DraftManager.fnv1a( file ) + '-' +
				set.replace( /[^a-zA-Z0-9_.-]/g, '_' ) +
				pageSuffix;
		}

		/**
		 * Build the storage key for the current set and page, or an explicit target context.
		 *
		 * @param {Object|number} [options] Target context options or explicit page number
		 * @return {string} Storage key
		 */
		getStorageKey( options ) {
			let filename;
			let setName;
			let page;
			let wikiScope;
			let userScope;

			if ( typeof options === 'number' ) {
				page = options;
			} else if ( options && typeof options === 'object' ) {
				filename = options.filename;
				setName = options.setName;
				page = options.page;
				wikiScope = options.wikiScope;
				userScope = options.userScope;
			}

			if ( filename === undefined ) {
				filename = this.filename;
			}
			if ( setName === undefined ) {
				setName = ( this.editor && this.editor.stateManager ) ?
					this.editor.stateManager.get( 'currentSetName' ) || '' :
					'';
			}
			if ( page === undefined ) {
				page = ( this.editor && this.editor.page !== undefined ) ?
					this.editor.page :
					1;
			}

			return this.buildStorageKey( filename, setName, page, { wikiScope, userScope } );
		}

		/**
		 * Build the legacy storage key for the current set and page, or an explicit target context.
		 *
		 * @param {Object|number} [options] Target context options or explicit page number
		 * @return {string} Legacy storage key
		 */
		getLegacyStorageKey( options ) {
			let filename;
			let setName;
			let page;
			let userScope;

			if ( typeof options === 'number' ) {
				page = options;
			} else if ( options && typeof options === 'object' ) {
				filename = options.filename;
				setName = options.setName;
				page = options.page;
				userScope = options.userScope;
			}

			if ( filename === undefined ) {
				filename = this.filename;
			}
			if ( setName === undefined ) {
				setName = ( this.editor && this.editor.stateManager ) ?
					this.editor.stateManager.get( 'currentSetName' ) || '' :
					'';
			}
			if ( page === undefined ) {
				page = ( this.editor && this.editor.page !== undefined ) ?
					this.editor.page :
					1;
			}

			return this.buildLegacyStorageKey( filename, setName, page, userScope );
		}

		/**
		 * Check if localStorage is available
		 *
		 * @return {boolean} True if localStorage is available
		 */
		isStorageAvailable() {
			try {
				const test = '__layers_storage_test__';
				localStorage.setItem( test, test );
				localStorage.removeItem( test );
				return true;
			} catch ( e ) {
				return false;
			}
		}

		/**
		 * Schedule an auto-save with debouncing
		 */
		scheduleAutoSave() {
			// Don't save during recovery mode or if already saving
			if ( this.isRecoveryMode ) {
				return;
			}

			// Clear existing debounce timer
			if ( this.debounceTimer ) {
				clearTimeout( this.debounceTimer );
			}

			// Debounce the save
			this.debounceTimer = setTimeout( () => {
				this.saveDraft();
				if ( this.lastWriteFailed && !this._saveFailNotified ) {
					this._saveFailNotified = true;
					mw.notify(
						mw.message( 'layers-draft-save-failed' ).text(),
						{ type: 'warn', autoHideSeconds: 5 }
					);
				}
			}, AUTO_SAVE_DEBOUNCE_MS );
		}

		/**
		 * Start the periodic auto-save timer
		 */
		startAutoSaveTimer() {
			// Clear any existing timer
			if ( this.autoSaveTimer ) {
				clearInterval( this.autoSaveTimer );
			}

			// Set up periodic auto-save
			this.autoSaveTimer = setInterval( () => {
				if ( this.isRecoveryMode ) {
					return;
				}
				if ( this.editor.isDirty && this.editor.isDirty() ) {
					this.saveDraft();
					if ( this.lastWriteFailed && !this._saveFailNotified ) {
						this._saveFailNotified = true;
						mw.notify(
							mw.message( 'layers-draft-save-failed' ).text(),
							{ type: 'warn', autoHideSeconds: 5 }
						);
					}
				}
			}, AUTO_SAVE_INTERVAL_MS );
		}

		/**
		 * Stop the auto-save timer
		 */
		stopAutoSaveTimer() {
			if ( this.autoSaveTimer ) {
				clearInterval( this.autoSaveTimer );
				this.autoSaveTimer = null;
			}
			if ( this.debounceTimer ) {
				clearTimeout( this.debounceTimer );
				this.debounceTimer = null;
			}
		}

		/**
		 * Save current layers to localStorage as a draft
		 *
		 * @return {boolean} True if save was successful
		 */
		saveDraft() {
			// Distinguish "nothing to save" from "the write failed". Both used to
			// return false, so a clean, freshly-loaded editor told the user their
			// changes might be lost.
			this.lastWriteFailed = false;
			// Deliberately no isStorageAvailable() gate: it probes with a write, so
			// when the quota is actually full it fails too and short-circuits the
			// recovery below. The try/catch covers a denied or missing store.
			// Only save drafts when there are unsaved changes
			if ( this.editor.isDirty && !this.editor.isDirty() ) {
				return false;
			}

			try {
				if ( this.isFileDraft && !this.isOpeningSourceCurrent() ) {
					this.lastWriteFailed = true;
					return false;
				}
				const layers = this.editor.stateManager && this.editor.stateManager.get( 'layers' );
				if ( !Array.isArray( layers ) ) {
					return false;
				}

				const currentSetName = this.editor.stateManager ?
					this.editor.stateManager.get( 'currentSetName' ) || '' :
					'';
				const currentPage = Math.max( 1, parseInt( this.editor.page, 10 ) || 1 );

				const draft = {
					version: this.isFileDraft ? 3 : 2,
					timestamp: Date.now(),
					wikiScope: this.wikiScope,
					userScope: this.userScope,
					filename: this.filename,
					setName: currentSetName,
					page: currentPage,
					layers,
					backgroundVisible: this.editor.stateManager ?
						this.editor.stateManager.get( 'backgroundVisible' ) :
						true,
					backgroundOpacity: this.editor.stateManager ?
						this.editor.stateManager.get( 'backgroundOpacity' ) :
						1.0
				};
				if ( this.isFileDraft ) {
					draft.sourceWitness = this.openingSource?.witness || null;
					draft.sourceSha1 = this.openingSource?.sha1 || null;
					return this.saveFileDraft( draft );
				}
				const serialized = JSON.stringify( draft );

				const key = this.getStorageKey();
				const existing = localStorage.getItem( key );
				const reviewed = this.ownedDrafts.get( key );
				if ( existing !== null && ( !reviewed || reviewed.key !== key || reviewed.raw !== existing ) ) {
					this.lastWriteFailed = true;
					return false;
				}
				localStorage.setItem( key, serialized );
				if ( localStorage.getItem( key ) !== serialized ) {
					this.lastWriteFailed = true;
					return false;
				}
				this.ownedDrafts.set( key, { key, raw: serialized } );
				if ( reviewed && reviewed.key !== key ) {
					this.removeDraftRecord( reviewed );
				}

				if ( typeof mw !== 'undefined' && mw.log ) {
					mw.log( '[DraftManager] Draft saved:', layers.length, 'layers' );
				}

				return true;
			} catch ( e ) {
				// A failed replacement must not delete another editor's backup to make room.
				if ( typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
					mw.log.warn( '[DraftManager] Failed to save draft:', e.message );
				}
				this.lastWriteFailed = true;
				return false;
			}
		}

		/** Each file backup has its own immutable record, including between browser tabs. */
		saveFileDraft( draft ) {
			const targetKey = this.getStorageKey();
			const previous = this.ownedDrafts.get( targetKey );
			// Periodic checks need not create additional copies of an unchanged snapshot.
			if ( previous && localStorage.getItem( previous.key ) === previous.raw ) {
				const old = JSON.parse( previous.raw );
				if ( JSON.stringify( { ...draft, timestamp: old.timestamp } ) === previous.raw ) {
					return true;
				}
			}
			const key = uniqueDraftKey( targetKey, this.openingSource );
			const raw = JSON.stringify( draft );
			if ( localStorage.getItem( key ) !== null ) {
				this.lastWriteFailed = true;
				return false;
			}
			localStorage.setItem( key, raw );
			if ( localStorage.getItem( key ) !== raw ) {
				this.lastWriteFailed = true;
				return false;
			}
			this.ownedDrafts.set( targetKey, { key, raw } );
			// A source-less editor can replace a backup it wrote itself. It cannot own
			// an older unverified record through recovery or clear one on Save.
			if ( previous ) {
				this.removeDraftRecord( previous );
			}
			return true;
		}

		/** Compare against the immutable source identity with which this editor opened. */
		isOpeningSourceCurrent() {
			const current = openingSource( this.editor?.config );
			return Boolean( this.editor ) && current.witness === this.openingSource.witness &&
				current.sha1 === this.openingSource.sha1;
		}

		fileSourceStatus( draft ) {
			const source = this.openingSource;
			const witness = validWitness( draft?.sourceWitness );
			const sha1 = validSha1( draft?.sourceSha1 );
			if ( ( witness && draft.sourceWitness !== source.witness ) || ( sha1 && draft.sourceSha1 !== source.sha1 ) ) {
				return 'other';
			}
			return witness && sha1 ? 'exact' : 'unverified';
		}

		/** A v3 record must validate its entire target, even when found under a matching key. */
		matchesFileTarget( draft, targetKey, source ) {
			const context = DraftManager.decodeKey( targetKey );
			return readableDraft( draft ) && draft.version === 3 && context && source &&
				draft.sourceWitness === source.sourceWitness && draft.sourceSha1 === source.sourceSha1 &&
				Object.keys( context ).every( field => draft[ field ] === context[ field ] );
		}

		/** Discover exact-source and older unverified records without rewriting either. */
		findFileDrafts( options ) {
			if ( !this.isOpeningSourceCurrent() ) { return { exact: null, unverified: null }; }
			const targetKey = this.getStorageKey( options );
			const prefix = fileDraftPrefix( targetKey );
			let exact = null;
			let unverified = null;
			const moreRecent = ( a, b ) => !b || ( Number( a.draft?.timestamp ) || 0 ) > ( Number( b.draft?.timestamp ) || 0 ) ||
				( a.draft?.timestamp === b.draft?.timestamp && a.key > b.key );
			const consider = ( key, versioned ) => {
				const keySource = versioned ? fileKeySource( key, targetKey ) : null;
				if ( versioned && ( !keySource || this.fileSourceStatus( keySource ) === 'other' ) ) { return; }
				const raw = localStorage.getItem( key );
				if ( raw === null ) { return; }
				let draft = null;
				try { draft = JSON.parse( raw ); } catch ( error ) { /* Preserve unreadable bytes. */ }
				const status = this.fileSourceStatus( draft );
				if ( status === 'other' ) { return; }
				const readable = readableDraft( draft );
				const malformed = !readable || ( versioned && !this.matchesFileTarget( draft, targetKey, keySource ) );
				if ( draft && typeof draft === 'object' && !this.matchesCurrentContext( draft, options ) ) { return; }
				if ( malformed ) {
					this.reportUnreadableDraft( key );
				}
				const record = { key, raw, draft, isMalformed: malformed, unverifiedSource: true,
					unscopedWiki: draft?.wikiScope !== this.wikiScope || draft?.userScope !== this.userScope };
				if ( versioned && !malformed && status === 'exact' ) {
					if ( moreRecent( record, exact ) ) { exact = record; }
				} else if ( moreRecent( record, unverified ) ) {
					// A v1/v2 record has no immutable upload provenance, even if it contains a hash field.
					unverified = record;
				}
			};
			// Snapshot matching keys; concurrent additions remain eligible for the next review.
			const keys = [];
			for ( let i = 0; i < localStorage.length; i++ ) {
				const key = localStorage.key( i );
				if ( key && key.startsWith( prefix ) ) { keys.push( key ); }
			}
			for ( const key of keys ) { consider( key, true ); }
			consider( targetKey, false );
			if ( !options || options.wikiScope === undefined ) {
				const target = DraftManager.decodeKey( targetKey );
				for ( const scope of DraftManager.getCandidateWikiScopes() ) {
					if ( scope !== target.wikiScope ) {
						consider( DraftManager.encodeKey( scope, target.userScope, target.filename, target.setName, target.page ), false );
					}
				}
			}
			consider( this.getLegacyStorageKey( options ), false );
			return { exact, unverified };
		}

		/**
		 * Recognise a storage-quota failure across browsers.
		 *
		 * Firefox reports NS_ERROR_DOM_QUOTA_REACHED, Safari a bare
		 * QuotaExceededError with code 22, older WebKit code 1014.
		 *
		 * @param {Error} e The caught error
		 * @return {boolean} True when the write failed for lack of space
		 */
		static isQuotaError( e ) {
			if ( !e ) {
				return false;
			}
			return e.name === 'QuotaExceededError' ||
				e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
				e.code === 22 || e.code === 1014;
		}

		/**
		 * Load a draft from localStorage (supporting v2 and validated legacy formats).
		 *
		 * @param {Object|number} [options] Target context options or explicit page number
		 * @return {Object|null} The draft object or null if not found or unreadable
		 */
		loadDraft( options ) {
			this.ambiguousLegacyRecord = null;
			this.loadedDraftRecord = null;
			if ( this.isFileDraft ) {
				try {
					const { exact, unverified } = this.findFileDrafts( options );
					this.ambiguousLegacyRecord = unverified;
					this.loadedDraftRecord = exact && { key: exact.key, raw: exact.raw };
					return exact ? exact.draft : null;
				} catch ( error ) { return null; }
			}
			const targetKey = this.getStorageKey( options );
			let sourceKey = targetKey;
			const legacyKey = this.getLegacyStorageKey( options );

			// Determine target identity tuple
			let targetFilename = this.filename;
			let targetSetName = ( this.editor && this.editor.stateManager ) ?
				this.editor.stateManager.get( 'currentSetName' ) || '' : '';
			let targetPage = ( this.editor && this.editor.page !== undefined ) ?
				Math.max( 1, parseInt( this.editor.page, 10 ) || 1 ) : 1;

			if ( typeof options === 'number' ) {
				targetPage = Math.max( 1, parseInt( options, 10 ) || 1 );
			} else if ( options && typeof options === 'object' ) {
				if ( options.filename !== undefined ) {
					targetFilename = options.filename;
				}
				if ( options.setName !== undefined ) {
					targetSetName = options.setName;
				}
				if ( options.page !== undefined ) {
					targetPage = Math.max( 1, parseInt( options.page, 10 ) || 1 );
				}
			}

			try {
				let stored = localStorage.getItem( targetKey );

				// Candidate wiki scope lookup fallback for prior review branch keys
				if ( stored === null && ( !options || options.wikiScope === undefined ) ) {
					const candidateScopes = DraftManager.getCandidateWikiScopes();
					for ( let i = 0; i < candidateScopes.length; i++ ) {
						const cand = candidateScopes[ i ];
						if ( cand === this.wikiScope ) {
							continue;
						}
						const candKey = this.buildStorageKey( targetFilename, targetSetName, targetPage, {
							wikiScope: cand,
							userScope: this.userScope
						} );
						const candStored = localStorage.getItem( candKey );
						if ( candStored !== null ) {
							stored = candStored;
							sourceKey = candKey;
							break;
						}
					}
				}

				if ( stored === null ) {
					// Fallback to legacy key lookup
					const legacyStored = localStorage.getItem( legacyKey );
					if ( legacyStored !== null ) {
						try {
							const legacyDraft = JSON.parse( legacyStored );
							if ( readableDraft( legacyDraft ) ) {
								// Check for ambiguity (missing explicit identity fields)
								const hasFilename = legacyDraft.filename !== undefined && legacyDraft.filename !== null;
								const hasSetName = legacyDraft.setName !== undefined && legacyDraft.setName !== null;
								const hasPage = legacyDraft.page !== undefined && legacyDraft.page !== null;

								if ( !hasFilename || !hasSetName || !hasPage ||
									legacyDraft.wikiScope !== this.wikiScope ||
									legacyDraft.userScope !== this.userScope ) {
									this.recordLegacyDraft( legacyKey, legacyStored, {
										targetFilename,
										targetSetName,
										targetPage
									} );
									if ( typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
										mw.log.warn( '[DraftManager] Ambiguous legacy draft missing explicit tuple fields preserved at key:', legacyKey );
									}
									// Legacy records normally have no wiki identity. Never infer it.
									return null;
								}

								// Check for mismatch against requested target tuple
								if ( legacyDraft.filename !== targetFilename ||
									legacyDraft.setName !== targetSetName ||
									( hasPage && Number( legacyDraft.page ) !== targetPage )
								) {
									// Identity mismatch; do not apply or delete
									return null;
								}

								// Migrate: write to v2 key before removing legacy record
								legacyDraft.version = 2;
								legacyDraft.wikiScope = this.wikiScope;
								legacyDraft.userScope = this.userScope;
								const migratedSerialized = JSON.stringify( legacyDraft );
								try {
									if ( localStorage.getItem( targetKey ) === null ) {
										localStorage.setItem( targetKey, migratedSerialized );
									}
									if ( localStorage.getItem( targetKey ) === migratedSerialized ) {
										this.removeDraftRecord( { key: legacyKey, raw: legacyStored } );
										stored = migratedSerialized;
									}
								} catch ( quotaError ) {
									// Quota failure: preserve legacy record, do NOT delete old data
									if ( typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
										mw.log.warn( '[DraftManager] Quota exceeded migrating legacy draft; preserving legacy key' );
									}
								}
								if ( stored === null ) {
									// Allow recovery from the exact unchanged legacy bytes.
									sourceKey = legacyKey;
									stored = legacyStored;
								}
							} else {
								this.reportUnreadableDraft( legacyKey );
								this.recordLegacyDraft( legacyKey, legacyStored, {
									targetFilename,
									targetSetName,
									targetPage
								} );
								return null;
							}
						} catch ( parseErr ) {
							this.reportUnreadableDraft( legacyKey );
							this.recordLegacyDraft( legacyKey, legacyStored, {
								targetFilename,
								targetSetName,
								targetPage
							} );
							return null;
						}
					}
				}

				if ( stored === null ) {
					return null;
				}

				let draft;
				try {
					draft = JSON.parse( stored );
				} catch ( error ) {
					this.reportUnreadableDraft( sourceKey );
					return null;
				}
				if ( !readableDraft( draft ) ) {
					this.reportUnreadableDraft( sourceKey );
					return null;
				}

				// Verify context match
				if ( !this.matchesCurrentContext( draft, options ) ) {
					return null;
				}

				this.loadedDraftRecord = { key: sourceKey, raw: stored };
				return draft;
			} catch ( e ) {
				if ( typeof mw !== 'undefined' && mw.log ) {
					mw.log.warn( '[DraftManager] Failed to load draft:', e.message );
				}
				return null;
			}
		}

		/**
		 * Check that a stored draft belongs to the set and page now being edited.
		 *
		 * @param {Object} draft The parsed draft
		 * @param {Object|number} [options] Expected context options
		 * @return {boolean} True when the draft is safe to apply
		 */
		matchesCurrentContext( draft, options ) {
			let expectedPage = ( this.editor && this.editor.page !== undefined ) ?
				Math.max( 1, parseInt( this.editor.page, 10 ) || 1 ) : 1;
			let expectedSet = ( this.editor && this.editor.stateManager ) ?
				this.editor.stateManager.get( 'currentSetName' ) || '' : '';
			let expectedFilename = this.filename;

			if ( typeof options === 'number' ) {
				expectedPage = Math.max( 1, parseInt( options, 10 ) || 1 );
			} else if ( options && typeof options === 'object' ) {
				if ( options.page !== undefined ) {
					expectedPage = Math.max( 1, parseInt( options.page, 10 ) || 1 );
				}
				if ( options.setName !== undefined ) {
					expectedSet = options.setName;
				}
				if ( options.filename !== undefined ) {
					expectedFilename = options.filename;
				}
			}

			if ( draft.page !== undefined && Number( draft.page ) !== expectedPage ) {
				return false;
			}
			if ( draft.setName !== undefined && String( draft.setName ) !== expectedSet ) {
				return false;
			}
			// Exact filename equality; no normalizing spaces to underscores or vice-versa
			if ( draft.filename !== undefined && String( draft.filename ) !== String( expectedFilename ) ) {
				return false;
			}
			if ( draft.userScope !== undefined && String( draft.userScope ) !== this.userScope ) {
				return false;
			}
			if ( draft.wikiScope !== undefined &&
				String( draft.wikiScope ) !== this.wikiScope &&
				!DraftManager.getCandidateWikiScopes().includes( String( draft.wikiScope ) )
			) {
				return false;
			}
			return true;
		}

		/**
		 * Get information about any ambiguous legacy draft record preserved during load.
		 *
		 * @return {Object|null} Ambiguous record info or null
		 */
		getAmbiguousLegacyRecord() {
			return this.ambiguousLegacyRecord;
		}

		/**
		 * Check if a recoverable draft exists
		 *
		 * @param {Object|number} [options] Context options
		 * @return {boolean} True if a valid draft exists
		 */
		hasDraft( options ) {
			const draft = this.loadDraft( options );
			return draft !== null && Array.isArray( draft.layers );
		}

		/**
		 * Get draft info for display
		 *
		 * @param {Object|number} [options] Context options
		 * @return {Object|null} Draft info or null
		 */
		getDraftInfo( options ) {
			const draft = this.loadDraft( options );
			if ( !draft ) {
				return null;
			}

			return {
				layerCount: draft.layers.length,
				timestamp: draft.timestamp,
				setName: draft.setName,
				age: Date.now() - draft.timestamp
			};
		}

		/**
		 * Capture the exact stored draft before starting a save. Undefined means
		 * storage could not be read; null means no draft existed.
		 *
		 * @param {Object} options Explicit target identity
		 * @return {string|null|undefined} Stored value
		 */
		captureDraft( options ) {
			try {
				if ( this.isFileDraft ) { return this.findFileDrafts( options ).exact?.raw || null; }
				return localStorage.getItem( this.getStorageKey( options ) );
			} catch ( e ) {
				return undefined;
			}
		}

		/** Capture only a draft that this editor wrote or explicitly recovered. */
		captureOwnedDraft( options ) {
			return this.ownedDrafts.get( this.getStorageKey( options ) ) || null;
		}

		/** Remove only the exact bytes previously reviewed or written. */
		removeDraftRecord( record ) {
			try {
				if ( record && localStorage.getItem( record.key ) === record.raw ) {
					localStorage.removeItem( record.key );
					return true;
				}
			} catch ( error ) {
				// Storage may be denied; leave the existing record intact.
			}
			return false;
		}

		/** Clear this editor's backup without touching another editor's draft. */
		clearOwnedDraft( options, record = this.captureOwnedDraft( options ) ) {
			if ( this.isFileDraft && ( !this.openingSource.witness || !this.openingSource.sha1 || !this.isOpeningSourceCurrent() ) ) { return; }
			const key = this.getStorageKey( options );
			if ( record && this.ownedDrafts.get( key ) === record && this.removeDraftRecord( record ) ) {
				this.ownedDrafts.delete( key );
			}
		}

		/** Notify once without altering unreadable stored data. */
		reportUnreadableDraft( key ) {
			if ( this.unreadableDrafts.has( key ) ) { return; }
			this.unreadableDrafts.add( key );
			if ( typeof mw !== 'undefined' && mw.notify ) {
				mw.notify( this.getMessage( 'layers-draft-unreadable',
					'A saved draft could not be read. Your existing draft has been kept.' ),
				{ type: 'warn', autoHide: false } );
			}
		}

		/**
		 * Clear the stored draft for the current context or an explicit target.
		 *
		 * @param {Object|number} [options] Target context options or explicit page number
		 * @param {string} [options.filename] Explicit filename
		 * @param {string} [options.setName] Explicit set name
		 * @param {number|string} [options.page] Explicit page number
		 * @param {number} [options.maxTimestamp] Only delete if stored draft timestamp <= maxTimestamp
		 * @param {string|null} [options.expectedDraft] Delete only this exact previously captured value
		 */
		clearDraft( options ) {
			try {
				if ( this.isFileDraft ) {
					const record = this.captureOwnedDraft( options );
					if ( !record || ( options && Object.prototype.hasOwnProperty.call( options, 'expectedDraft' ) &&
						options.expectedDraft !== record.raw ) || ( typeof options?.maxTimestamp === 'number' &&
						JSON.parse( record.raw ).timestamp > options.maxTimestamp ) ) { return; }
					this.clearOwnedDraft( options, record );
					return;
				}
				const targetKey = this.getStorageKey( options );

				if ( options && Object.prototype.hasOwnProperty.call( options, 'expectedDraft' ) ) {
					const actual = localStorage.getItem( targetKey );
					if ( options.expectedDraft === undefined || actual !== options.expectedDraft ) {
						return;
					}
				}

				if ( options && typeof options === 'object' && typeof options.maxTimestamp === 'number' ) {
					const existing = localStorage.getItem( targetKey );
					if ( existing ) {
						try {
							const parsed = JSON.parse( existing );
							if ( parsed && typeof parsed.timestamp === 'number' && parsed.timestamp > options.maxTimestamp ) {
								// In-flight race protection: a newer draft was written
								// while the earlier save was in flight. Retain it.
								if ( typeof mw !== 'undefined' && mw.log ) {
									mw.log( '[DraftManager] Preserving newer draft created while save was in flight' );
								}
								return;
							}
						} catch ( parseError ) {
							return;
						}
					}
				}

				localStorage.removeItem( targetKey );
				this.ownedDrafts.delete( targetKey );

				// Legacy records are preserved; their wiki ownership may be unknown.

				if ( typeof mw !== 'undefined' && mw.log ) {
					mw.log( '[DraftManager] Draft cleared for key:', targetKey );
				}
			} catch ( e ) {
				// Ignore errors when clearing
			}
		}

		/**
		 * Recover layers from draft
		 *
		 * @return {boolean} True if recovery was successful
		 */
		recoverDraft( reviewed ) {
			let draft;
			try {
				if ( reviewed ) {
					if ( localStorage.getItem( reviewed.key ) !== reviewed.raw ) { return false; }
					draft = JSON.parse( reviewed.raw );
				} else {
					draft = this.loadDraft();
					reviewed = this.loadedDraftRecord;
				}
			} catch ( error ) { return false; }
			const targetKey = this.getStorageKey();
			if ( !draft || !draft.layers || ( this.isFileDraft && ( !reviewed || !this.isOpeningSourceCurrent() ||
				!this.matchesFileTarget( draft, targetKey, fileKeySource( reviewed.key, targetKey ) ) ||
				this.fileSourceStatus( draft ) !== 'exact' ) ) ) {
				return false;
			}

			this.isRecoveryMode = true;

			try {
				const history = this.editor.historyManager;
				const state = this.editor.stateManager;
				if ( state?.isLocked || ( history && ( history.isDestroyed || history.batchMode ) ) ) {
					throw new Error( 'Editor is not ready for draft recovery' );
				}
				const previous = state && typeof state.get === 'function' ? {
					layers: state.get( 'layers' ), backgroundVisible: state.get( 'backgroundVisible' ),
					backgroundOpacity: state.get( 'backgroundOpacity' ), isDirty: state.get( 'isDirty' )
				} : null;
				const before = history && state && typeof history.recordLegacyDraftRecovery === 'function' ? {
					layers: history.getLayersSnapshot(),
					background: { visible: state.get( 'backgroundVisible' ), opacity: state.get( 'backgroundOpacity' ) }
				} : null;
				const timeline = before && Array.isArray( history.history ) ? {
					history: history.history.slice(), historyIndex: history.historyIndex,
					lastSaveHistoryIndex: history.lastSaveHistoryIndex
				} : null;
				// The history recorder can add the legacy background to the current entry in place.
				if ( timeline?.history[ timeline.historyIndex ] ) {
					timeline.history[ timeline.historyIndex ] = { ...timeline.history[ timeline.historyIndex ] };
				}

				// Warn user if any image layers had their data stripped
				const strippedCount = draft.layers.filter(
					( l ) => l._srcStripped === true
				).length;
				if ( strippedCount > 0 ) {
					// Clean the internal flag so it doesn't persist into saved data
					draft.layers.forEach( ( l ) => {
						delete l._srcStripped;
					} );
				}

				// Commit the recovered state and its Undo record together, before refreshing display.
				try {
					if ( state ) {
						state.update( {
							layers: draft.layers,
							backgroundVisible: draft.backgroundVisible !== undefined ? draft.backgroundVisible : true,
							backgroundOpacity: draft.backgroundOpacity !== undefined ? draft.backgroundOpacity : 1.0,
							isDirty: true
						} );
					}
					if ( before ) { history.recordLegacyDraftRecovery( before ); }
				} catch ( error ) {
					if ( timeline ) { Object.assign( history, timeline ); }
					if ( previous ) {
						try {
							state.update( previous );
							this.refreshDraftLayers( previous.layers );
							history?.updateUndoRedoButtons?.();
						} catch ( rollbackError ) {
							if ( typeof mw !== 'undefined' && mw.log?.error ) {
								mw.log.error( '[DraftManager] Failed to restore pre-recovery state:', rollbackError.message );
							}
						}
					}
					throw error;
				}

				this.ownedDrafts.set( targetKey, reviewed );
				this.refreshDraftLayers( draft.layers );
				if ( strippedCount > 0 ) {
					if ( typeof mw !== 'undefined' && mw.notify && mw.message ) {
						mw.notify(
							mw.message( 'layers-draft-images-lost', strippedCount ).text(),
							{ type: 'warn', autoHide: false }
						);
					}
				}

				if ( typeof mw !== 'undefined' && mw.log ) {
					mw.log( '[DraftManager] Recovered', draft.layers.length, 'layers from draft' );
				}

				return true;
			} catch ( e ) {
				if ( typeof mw !== 'undefined' && mw.log ) {
					mw.log.error( '[DraftManager] Failed to recover draft:', e.message );
				}
				return false;
			} finally {
				this.isRecoveryMode = false;
			}
		}

		/** Refresh each view independently; the applied state and its history already agree. */
		refreshDraftLayers( layers ) {
			for ( const refresh of [ () => this.editor.canvasManager?.renderLayers( layers ),
				() => this.editor.layerPanel?.updateLayers?.( layers ) ] ) {
				try { refresh(); } catch ( error ) {
					if ( typeof mw !== 'undefined' && mw.log?.error ) {
						mw.log.error( '[DraftManager] Failed to refresh recovered draft:', error.message );
					}
				}
			}
		}

		/**
		 * Retrieve a localized message text with a fallback.
		 *
		 * @param {string} key Message key
		 * @param {string} fallback Fallback text
		 * @return {string} Message text
		 */
		getMessage( key, fallback ) {
			if ( typeof mw !== 'undefined' && mw.message ) {
				const msg = mw.message( key );
				if ( msg && typeof msg.exists === 'function' && msg.exists() ) {
					return msg.text();
				}
				if ( msg && typeof msg.text === 'function' ) {
					const text = msg.text();
					if ( text && text !== key ) {
						return text;
					}
				}
			}
			return fallback || '';
		}

		/**
		 * Record a detected legacy draft for manual review and recovery.
		 *
		 * @param {string} key Storage key of the legacy record
		 * @param {string} rawString Raw string from localStorage
		 * @param {Object} [context] Optional target context
		 * @return {Object} The recorded legacy info
		 */
		recordLegacyDraft( key, rawString, context ) {
			let parsed = null;
			let isMalformed = false;
			try {
				parsed = JSON.parse( rawString );
				if ( !parsed || typeof parsed !== 'object' || !Array.isArray( parsed.layers ) ) {
					isMalformed = true;
				}
			} catch ( e ) {
				isMalformed = true;
			}

			this.ambiguousLegacyRecord = {
				key: key,
				raw: rawString,
				draft: parsed,
				isMalformed: isMalformed,
				context: context || null
			};

			return this.ambiguousLegacyRecord;
		}

		/**
		 * Detect whether an unscoped legacy draft exists in storage.
		 *
		 * @param {Object|number} [options] Target context options
		 * @return {Object|null} The recorded legacy draft or null
		 */
		detectLegacyDraft( options ) {
			if ( typeof localStorage === 'undefined' || !localStorage ||
				typeof localStorage.getItem !== 'function'
			) {
				return null;
			}
			const legacyKey = this.getLegacyStorageKey( options );
			try {
				if ( this.isFileDraft ) {
					this.ambiguousLegacyRecord = this.findFileDrafts( options ).unverified;
					return this.ambiguousLegacyRecord;
				}
				const legacyStored = localStorage.getItem( legacyKey );
				if ( legacyStored !== null && legacyStored !== undefined ) {
					return this.recordLegacyDraft( legacyKey, legacyStored );
				}
			} catch ( e ) {
				// Storage access error
			}
			return null;
		}

		/**
		 * Check if an unscoped or ambiguous legacy draft exists.
		 *
		 * @param {Object|number} [options] Target context options
		 * @return {boolean} True if a legacy draft exists
		 */
		hasLegacyDraft( options ) {
			if ( this.ambiguousLegacyRecord ) {
				return true;
			}
			return this.detectLegacyDraft( options ) !== null;
		}

		/**
		 * Show a localized, keyboard-accessible banner notice for preserved legacy draft.
		 *
		 * @param {Object} [record] Optional legacy record override
		 * @return {HTMLElement|null} The notice element, or null if no record
		 */
		showLegacyNotice( record ) {
			const rec = record || this.ambiguousLegacyRecord || this.detectLegacyDraft();
			if ( !rec ) {
				return null;
			}

			// Dismiss any existing notice first
			this.dismissLegacyNotice();

			if ( typeof document === 'undefined' || !document.createElement ) {
				return null;
			}

			const notice = document.createElement( 'div' );
			notice.className = 'layers-legacy-draft-notice';
			notice.setAttribute( 'role', 'status' );
			notice.setAttribute( 'aria-live', 'polite' );

			const textSpan = document.createElement( 'span' );
			textSpan.className = 'layers-legacy-draft-notice-text';
			textSpan.textContent = rec.unverifiedSource ? this.getMessage(
				'layers-legacy-draft-source-notice',
				'Found a preserved draft for this file whose original upload could not be verified.'
			) : this.getMessage(
				'layers-legacy-draft-notice',
				'Found a preserved legacy draft for this image from an earlier version.'
			);
			notice.appendChild( textSpan );

			const actions = document.createElement( 'div' );
			actions.className = 'layers-legacy-draft-notice-actions';

			const reviewBtn = document.createElement( 'button' );
			reviewBtn.type = 'button';
			reviewBtn.className = 'layers-btn layers-btn-primary layers-legacy-review-btn';
			reviewBtn.textContent = this.getMessage(
				'layers-legacy-draft-review',
				'Review & Recover'
			);
			reviewBtn.addEventListener( 'click', () => {
				this.showLegacyRecoveryDialog( rec );
			} );

			const dismissBtn = document.createElement( 'button' );
			dismissBtn.type = 'button';
			dismissBtn.className = 'layers-btn layers-btn-secondary layers-legacy-dismiss-btn';
			dismissBtn.textContent = this.getMessage(
				'layers-legacy-draft-dismiss',
				'Dismiss'
			);
			dismissBtn.addEventListener( 'click', () => {
				this.dismissLegacyNotice();
			} );

			actions.appendChild( reviewBtn );
			actions.appendChild( dismissBtn );
			notice.appendChild( actions );

			// Keyboard handler for notice: Escape dismisses notice
			notice.addEventListener( 'keydown', ( e ) => {
				if ( e.key === 'Escape' ) {
					this.dismissLegacyNotice();
				}
			} );

			// Mount notice
			let mounted = false;
			if ( this.editor && this.editor.uiManager && this.editor.uiManager.container ) {
				const container = this.editor.uiManager.container;
				if ( container.firstChild ) {
					container.insertBefore( notice, container.firstChild );
				} else {
					container.appendChild( notice );
				}
				mounted = true;
			}
			if ( !mounted && document.body ) {
				document.body.appendChild( notice );
			}

			this.legacyNoticeElement = notice;
			return notice;
		}

		/**
		 * Dismiss the legacy draft notice.
		 */
		dismissLegacyNotice() {
			if ( this.legacyNoticeElement ) {
				if ( this.legacyNoticeElement.parentNode ) {
					this.legacyNoticeElement.parentNode.removeChild( this.legacyNoticeElement );
				}
				this.legacyNoticeElement = null;
			}
		}

		/**
		 * Show a confirmation dialog via DialogManager or UIManager or fallback.
		 *
		 * @param {Object} options Dialog options { title, message, confirmText, cancelText, isDanger }
		 * @return {Promise<boolean>} Resolves to true if confirmed
		 */
		showConfirmDialog( options ) {
			if ( this.editor && this.editor.dialogManager && typeof this.editor.dialogManager.showConfirmDialog === 'function' ) {
				return this.editor.dialogManager.showConfirmDialog( options );
			}
			if ( this.editor && this.editor.uiManager && typeof this.editor.uiManager.showConfirmDialog === 'function' ) {
				return this.editor.uiManager.showConfirmDialog( options );
			}
			return new Promise( ( resolve ) => {
				if ( typeof window !== 'undefined' && typeof window.confirm === 'function' ) {
					resolve( window.confirm( ( options && options.message ) || '' ) );
				} else {
					resolve( false );
				}
			} );
		}

		/**
		 * Get the current editor destination context.
		 * Supports image, PDF page, and slide contexts uniformly.
		 *
		 * @return {{wiki: string, file: string, set: string, page: number}}
		 */
		getDestinationContext() {
			const wiki = this.wikiScope || DraftManager.getWikiScope();
			const file = this.filename || ( this.editor && ( this.editor.filename || this.editor.title || this.editor.slideId ) ) || '';
			const set = ( this.editor && this.editor.stateManager ) ?
				( this.editor.stateManager.get( 'currentSetName' ) || '' ) : '';
			const page = ( this.editor && this.editor.page !== undefined ) ?
				this.editor.page : 1;
			return { wiki, file, set, page };
		}

		/**
		 * Check if the editor destination has remained unchanged since recovery opened.
		 *
		 * @return {boolean} True if destination matches captured destination
		 */
		isDestinationValid() {
			if ( !this._recoveryDestination || ( this.isFileDraft && !this.isOpeningSourceCurrent() ) ) {
				return false;
			}
			const current = this.getDestinationContext();
			return (
				this._recoveryDestination.wiki === current.wiki &&
				this._recoveryDestination.file === current.file &&
				this._recoveryDestination.set === current.set &&
				this._recoveryDestination.page === current.page
			);
		}

		/**
		 * Show the explicit local export & recovery dialog for preserved legacy draft.
		 *
		 * @param {Object} [record] Legacy record
		 * @return {HTMLElement|null} The dialog element
		 */
		showLegacyRecoveryDialog( record ) {
			const rec = record || this.ambiguousLegacyRecord || this.detectLegacyDraft();
			if ( !rec ) {
				return null;
			}

			this.closeLegacyRecoveryDialog();

			if ( typeof document === 'undefined' || !document.createElement ) {
				return null;
			}

			// Capture destination context at dialog open time
			this._recoveryDestination = this.getDestinationContext();

			// Capture focus origin
			if ( document.activeElement &&
				document.activeElement !== document.body &&
				typeof document.activeElement.focus === 'function'
			) {
				this.previousDialogFocus = document.activeElement;
			} else {
				this.previousDialogFocus = null;
			}

			const overlay = document.createElement( 'div' );
			overlay.className = 'layers-modal-overlay layers-legacy-dialog-overlay';

			const dialog = document.createElement( 'div' );
			dialog.className = 'layers-modal-dialog layers-legacy-dialog';
			dialog.setAttribute( 'role', 'dialog' );
			dialog.setAttribute( 'aria-modal', 'true' );
			dialog.setAttribute( 'aria-labelledby', 'layers-legacy-dialog-title' );

			const title = document.createElement( 'h2' );
			title.id = 'layers-legacy-dialog-title';
			title.className = 'layers-legacy-dialog-title';
			title.textContent = this.getMessage(
				'layers-legacy-draft-dialog-title',
				'Preserved Legacy Draft Recovery'
			);
			dialog.appendChild( title );

			const desc = document.createElement( 'p' );
			desc.className = 'layers-legacy-dialog-desc';
			desc.textContent = rec.unverifiedSource ? this.getMessage(
				'layers-legacy-draft-source-desc',
				'Verify the metadata below before importing into your current layer set. The original draft will remain preserved in your browser.'
			) : this.getMessage(
				'layers-legacy-draft-dialog-desc',
				'This draft was created before wiki scoping was introduced. Verify the metadata below before recovering into your current set. The original draft will remain preserved in your browser.'
			);
			dialog.appendChild( desc );

			// Warning banner: unscoped wiki
			const warning = document.createElement( 'div' );
			warning.className = 'layers-legacy-warning';
			warning.setAttribute( 'role', 'note' );
			warning.textContent = rec.unverifiedSource ? this.getMessage(
				'layers-legacy-draft-source-warning',
				'The original upload could not be verified. Review the file and layer set before importing.'
			) : this.getMessage(
				'layers-legacy-draft-unscoped-warning',
				'Note: This draft has no verified wiki ownership.'
			);
			dialog.appendChild( warning );
			if ( rec.unverifiedSource && rec.unscopedWiki ) {
				const wikiWarning = document.createElement( 'div' );
				wikiWarning.className = 'layers-legacy-warning';
				wikiWarning.setAttribute( 'role', 'note' );
				wikiWarning.textContent = this.getMessage( 'layers-legacy-draft-unscoped-warning',
					'Note: This draft has no verified wiki ownership.' );
				dialog.appendChild( wikiWarning );
			}

			// Metadata container (escaped text via textContent only)
			const metaContainer = document.createElement( 'div' );
			metaContainer.className = 'layers-legacy-metadata';

			const draftObj = rec.draft;
			const isMalformed = rec.isMalformed || !draftObj;

			const metaFilename = document.createElement( 'div' );
			metaFilename.className = 'layers-legacy-meta-row';
			const metaFilenameLabel = document.createElement( 'strong' );
			metaFilenameLabel.textContent = 'File: ';
			metaFilename.appendChild( metaFilenameLabel );
			const metaFilenameVal = document.createElement( 'span' );
			metaFilenameVal.className = 'layers-legacy-meta-filename';
			metaFilenameVal.textContent = ( draftObj && draftObj.filename !== undefined && draftObj.filename !== null ) ?
				String( draftObj.filename ) : ( this.filename || 'Unknown' );
			metaFilename.appendChild( metaFilenameVal );
			metaContainer.appendChild( metaFilename );

			const metaSet = document.createElement( 'div' );
			metaSet.className = 'layers-legacy-meta-row';
			const metaSetLabel = document.createElement( 'strong' );
			metaSetLabel.textContent = 'Set: ';
			metaSet.appendChild( metaSetLabel );
			const metaSetVal = document.createElement( 'span' );
			metaSetVal.className = 'layers-legacy-meta-set';
			metaSetVal.textContent = ( draftObj && draftObj.setName !== undefined && draftObj.setName !== null ) ?
				String( draftObj.setName ) : 'Unknown';
			metaSet.appendChild( metaSetVal );
			metaContainer.appendChild( metaSet );

			const metaPage = document.createElement( 'div' );
			metaPage.className = 'layers-legacy-meta-row';
			const metaPageLabel = document.createElement( 'strong' );
			metaPageLabel.textContent = 'Page: ';
			metaPage.appendChild( metaPageLabel );
			const metaPageVal = document.createElement( 'span' );
			metaPageVal.className = 'layers-legacy-meta-page';
			metaPageVal.textContent = ( draftObj && draftObj.page !== undefined && draftObj.page !== null ) ?
				String( draftObj.page ) : 'Unknown';
			metaPage.appendChild( metaPageVal );
			metaContainer.appendChild( metaPage );

			const metaTime = document.createElement( 'div' );
			metaTime.className = 'layers-legacy-meta-row';
			const metaTimeLabel = document.createElement( 'strong' );
			metaTimeLabel.textContent = 'Saved: ';
			metaTime.appendChild( metaTimeLabel );
			const metaTimeVal = document.createElement( 'span' );
			metaTimeVal.className = 'layers-legacy-meta-time';
			metaTimeVal.textContent = ( draftObj && draftObj.timestamp ) ?
				new Date( draftObj.timestamp ).toLocaleString() : 'Unknown';
			metaTime.appendChild( metaTimeVal );
			metaContainer.appendChild( metaTime );

			if ( isMalformed ) {
				const malformedNotice = document.createElement( 'div' );
				malformedNotice.className = 'layers-legacy-malformed-warning';
				malformedNotice.textContent = this.getMessage(
					'layers-legacy-draft-malformed',
					'This draft record contains invalid or unparseable JSON data. It cannot be imported, but you may still export the raw data.'
				);
				metaContainer.appendChild( malformedNotice );
			} else {
				const metaLayers = document.createElement( 'div' );
				metaLayers.className = 'layers-legacy-meta-row';
				const metaLayersLabel = document.createElement( 'strong' );
				metaLayersLabel.textContent = 'Layers: ';
				metaLayers.appendChild( metaLayersLabel );
				const metaLayersVal = document.createElement( 'span' );
				metaLayersVal.className = 'layers-legacy-meta-layers';
				metaLayersVal.textContent = Array.isArray( draftObj.layers ) ?
					String( draftObj.layers.length ) : '0';
				metaLayers.appendChild( metaLayersVal );
				metaContainer.appendChild( metaLayers );
			}

			dialog.appendChild( metaContainer );

			// Destination container (escaped text via textContent only)
			const destContainer = document.createElement( 'div' );
			destContainer.className = 'layers-legacy-destination';

			const destTitle = document.createElement( 'div' );
			destTitle.className = 'layers-legacy-dest-title';
			const destTitleStrong = document.createElement( 'strong' );
			destTitleStrong.textContent = this.getMessage(
				'layers-legacy-draft-dest-title',
				'Destination Target (Current Editor Session):'
			);
			destTitle.appendChild( destTitleStrong );
			destContainer.appendChild( destTitle );

			const destWiki = document.createElement( 'div' );
			destWiki.className = 'layers-legacy-dest-row';
			const destWikiLabel = document.createElement( 'strong' );
			destWikiLabel.textContent = 'Wiki: ';
			destWiki.appendChild( destWikiLabel );
			const destWikiVal = document.createElement( 'span' );
			destWikiVal.className = 'layers-legacy-dest-wiki';
			destWikiVal.textContent = String( this._recoveryDestination.wiki || 'Unknown' );
			destWiki.appendChild( destWikiVal );
			destContainer.appendChild( destWiki );

			const destFile = document.createElement( 'div' );
			destFile.className = 'layers-legacy-dest-row';
			const destFileLabel = document.createElement( 'strong' );
			destFileLabel.textContent = 'File: ';
			destFile.appendChild( destFileLabel );
			const destFileVal = document.createElement( 'span' );
			destFileVal.className = 'layers-legacy-dest-file';
			destFileVal.textContent = String( this._recoveryDestination.file || 'Unknown' );
			destFile.appendChild( destFileVal );
			destContainer.appendChild( destFile );

			const destSet = document.createElement( 'div' );
			destSet.className = 'layers-legacy-dest-row';
			const destSetLabel = document.createElement( 'strong' );
			destSetLabel.textContent = 'Set: ';
			destSet.appendChild( destSetLabel );
			const destSetVal = document.createElement( 'span' );
			destSetVal.className = 'layers-legacy-dest-set';
			destSetVal.textContent = String( this._recoveryDestination.set || 'default' );
			destSet.appendChild( destSetVal );
			destContainer.appendChild( destSet );

			const destPage = document.createElement( 'div' );
			destPage.className = 'layers-legacy-dest-row';
			const destPageLabel = document.createElement( 'strong' );
			destPageLabel.textContent = 'Page: ';
			destPage.appendChild( destPageLabel );
			const destPageVal = document.createElement( 'span' );
			destPageVal.className = 'layers-legacy-dest-page';
			destPageVal.textContent = String( this._recoveryDestination.page );
			destPage.appendChild( destPageVal );
			destContainer.appendChild( destPage );

			dialog.appendChild( destContainer );

			// Actions
			const actions = document.createElement( 'div' );
			actions.className = 'layers-modal-buttons layers-legacy-dialog-actions';

			const exportBtn = document.createElement( 'button' );
			exportBtn.type = 'button';
			exportBtn.className = 'layers-btn layers-btn-secondary layers-legacy-export-btn';
			exportBtn.textContent = this.getMessage(
				'layers-legacy-draft-export',
				'Export Original (JSON)'
			);
			exportBtn.addEventListener( 'click', () => {
				const success = this.exportLegacyRecord( rec );
				if ( success ) {
					if ( typeof mw !== 'undefined' && mw.notify ) {
						mw.notify(
							this.getMessage(
								'layers-legacy-draft-exported',
								'Legacy draft exported as JSON.'
							),
							{ type: 'success' }
						);
					}
				} else {
					if ( typeof mw !== 'undefined' && mw.notify ) {
						mw.notify(
							this.getMessage(
								'layers-legacy-draft-export-failed',
								'Failed to export legacy draft.'
							),
							{ type: 'error' }
						);
					}
				}
			} );
			actions.appendChild( exportBtn );

			const importBtn = document.createElement( 'button' );
			importBtn.type = 'button';
			importBtn.className = 'layers-btn layers-btn-primary layers-legacy-import-btn';
			importBtn.textContent = this.getMessage(
				'layers-legacy-draft-import',
				'Import into Current Set'
			);

			const canImport = !isMalformed && draftObj && Array.isArray( draftObj.layers ) &&
				( rec.unverifiedSource || draftObj.layers.length > 0 );
			if ( !canImport ) {
				importBtn.disabled = true;
				importBtn.setAttribute( 'aria-disabled', 'true' );
			} else {
				importBtn.addEventListener( 'click', async () => {
					// 1. Destination change guard: reject if destination changed
					if ( !this.isDestinationValid() ) {
						if ( typeof mw !== 'undefined' && mw.notify ) {
							mw.notify(
								this.getMessage(
									'layers-legacy-draft-dest-changed',
									'Editor destination has changed since opening recovery. Please reopen recovery to verify the destination.'
								),
								{ type: 'error' }
							);
						}
						return;
					}

					// 2. Unsaved work guard: prompt confirmation if editor has unsaved changes
					const isDirty = ( this.editor && typeof this.editor.hasUnsavedChanges === 'function' && this.editor.hasUnsavedChanges() ) ||
						( this.editor && this.editor.stateManager && this.editor.stateManager.get( 'isDirty' ) );

					if ( isDirty ) {
						const confirmed = await this.showConfirmDialog( {
							title: this.getMessage( 'layers-legacy-draft-replace-title', 'Replace Unsaved Changes?' ),
							message: this.getMessage(
								'layers-legacy-draft-replace-confirm',
								'You have unsaved changes. Recovering this draft will replace your current unsaved edits. Do you want to continue?'
							),
							confirmText: this.getMessage( 'layers-legacy-draft-replace-proceed', 'Replace and Recover' ),
							cancelText: this.getMessage( 'layers-cancel', 'Cancel' ),
							isDanger: true
						} );
						if ( !confirmed ) {
							return;
						}
					}

					// Recheck after the asynchronous replacement confirmation.
					if ( !this.isDestinationValid() || this.legacyDialogElement !== dialog ) {
						return;
					}

					// 3. Import record
					if ( this.importLegacyRecord( rec ) ) {
						this.closeLegacyRecoveryDialog();
						this.dismissLegacyNotice();
					}
				} );
			}
			actions.appendChild( importBtn );

			const closeBtn = document.createElement( 'button' );
			closeBtn.type = 'button';
			closeBtn.className = 'layers-btn layers-btn-secondary layers-legacy-close-btn';
			closeBtn.textContent = this.getMessage(
				'layers-legacy-draft-close',
				'Close'
			);
			closeBtn.addEventListener( 'click', () => {
				this.closeLegacyRecoveryDialog();
			} );
			actions.appendChild( closeBtn );

			dialog.appendChild( actions );

			// Keyboard handler: Tab trap and Escape to close
			const keyHandler = ( e ) => {
				if ( e.key === 'Escape' ) {
					this.closeLegacyRecoveryDialog();
				} else if ( e.key === 'Tab' ) {
					const focusable = dialog.querySelectorAll( 'button:not([disabled]), [tabindex]:not([tabindex="-1"])' );
					if ( focusable.length > 0 ) {
						const first = focusable[ 0 ];
						const last = focusable[ focusable.length - 1 ];
						if ( e.shiftKey && document.activeElement === first ) {
							e.preventDefault();
							last.focus();
						} else if (!e.shiftKey && document.activeElement === last ) {
							e.preventDefault();
							first.focus();
						}
					}
				}
			};
			document.addEventListener( 'keydown', keyHandler );
			this.legacyDialogKeyHandler = keyHandler;

			if ( document.body ) {
				document.body.appendChild( overlay );
				document.body.appendChild( dialog );
			}

			this.legacyOverlayElement = overlay;
			this.legacyDialogElement = dialog;

			// Focus initial button
			if ( exportBtn && typeof exportBtn.focus === 'function' ) {
				exportBtn.focus();
			}

			return dialog;
		}

		/**
		 * Close the legacy recovery dialog and restore focus.
		 */
		closeLegacyRecoveryDialog() {
			if ( this.legacyDialogKeyHandler ) {
				document.removeEventListener( 'keydown', this.legacyDialogKeyHandler );
				this.legacyDialogKeyHandler = null;
			}
			if ( this.legacyOverlayElement && this.legacyOverlayElement.parentNode ) {
				this.legacyOverlayElement.parentNode.removeChild( this.legacyOverlayElement );
			}
			if ( this.legacyDialogElement && this.legacyDialogElement.parentNode ) {
				this.legacyDialogElement.parentNode.removeChild( this.legacyDialogElement );
			}
			this.legacyOverlayElement = null;
			this.legacyDialogElement = null;
			this._recoveryDestination = null;

			if ( this.previousDialogFocus && typeof this.previousDialogFocus.focus === 'function' ) {
				if ( typeof document !== 'undefined' && document.body && document.body.contains( this.previousDialogFocus ) ) {
					this.previousDialogFocus.focus();
				}
				this.previousDialogFocus = null;
			}
		}

		/**
		 * Export raw legacy record bytes as a client-side JSON download.
		 * Never logs annotation content or transmits to any server.
		 *
		 * @param {Object} record Legacy draft record
		 * @return {boolean} True if export was initiated
		 */
		exportLegacyRecord( record ) {
			if ( !record || ( record.raw === undefined && record.draft === undefined ) ) {
				return false;
			}
			const rawContent = ( typeof record.raw === 'string' ) ?
				record.raw :
				JSON.stringify( record.draft, null, 2 );

			try {
				let blob;
				if ( typeof Blob !== 'undefined' ) {
					blob = new Blob( [ rawContent ], { type: 'application/json;charset=utf-8' } );
				} else {
					blob = { content: rawContent, type: 'application/json;charset=utf-8' };
				}

				if ( typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' &&
					typeof document !== 'undefined' && typeof document.createElement === 'function'
				) {
					const url = URL.createObjectURL( blob );
					const a = document.createElement( 'a' );
					a.style.display = 'none';
					a.href = url;
					const safeName = ( this.filename || 'export' ).replace( /[^a-zA-Z0-9_.-]/g, '_' );
					a.download = 'layers-legacy-draft-' + safeName + '.json';
					document.body.appendChild( a );
					a.click();
					setTimeout( () => {
						if ( a.parentNode ) {
							a.parentNode.removeChild( a );
						}
						if ( typeof URL.revokeObjectURL === 'function' ) {
							URL.revokeObjectURL( url );
						}
					}, 100 );
				}

				return true;
			} catch ( e ) {
				if ( typeof mw !== 'undefined' && mw.log && mw.log.warn ) {
					mw.log.warn( '[DraftManager] Export failed:', e.message );
				}
				return false;
			}
		}

		/**
		 * Manually import a legacy draft record into the current active editor set.
		 * Validates layers via shared parser, marks editor dirty, records in history,
		 * updates canvas and panel, and never auto-publishes or removes the legacy record.
		 *
		 * @param {Object} record Legacy draft record
		 * @return {boolean} True if imported successfully
		 */
		importLegacyRecord( record ) {
			const notifyValidationFailure = () => {
				if ( typeof mw !== 'undefined' && mw.notify ) {
					mw.notify(
						this.getMessage(
							'layers-legacy-draft-validation-failed',
							'Draft validation failed. The draft could not be imported.'
						),
						{ type: 'error' }
					);
				}
			};

			if ( !record || record.isMalformed || !record.draft || !Array.isArray( record.draft.layers ) ||
				( this.isFileDraft && ( !this.isOpeningSourceCurrent() || this.fileSourceStatus( record.draft ) === 'other' ) ) ) {
				notifyValidationFailure();
				return false;
			}

			let layersToImport = null;

			// Boundary validation: Require real ImportExportManager parser
			if ( this.editor && this.editor.importExportManager &&
				typeof this.editor.importExportManager.parseLayersJSON === 'function' &&
				typeof record.raw === 'string'
			) {
				try {
					layersToImport = this.editor.importExportManager.parseLayersJSON( record.raw );
				} catch ( e ) {
					layersToImport = null;
				}
			}

			// Validation failure is final. Show localized notification and keep record exportable.
			if ( !layersToImport || !Array.isArray( layersToImport ) || ( !record.unverifiedSource && layersToImport.length === 0 ) ) {
				notifyValidationFailure();
				return false;
			}

			this.isRecoveryMode = true;
			try {
				if ( this.editor && this.editor.stateManager ) {
					this.editor.stateManager.update( {
						layers: layersToImport,
						isDirty: true
					} );
				} else if ( this.editor ) {
					this.editor.layers = layersToImport;
				}

				if ( this.editor && typeof this.editor.markDirty === 'function' ) {
					this.editor.markDirty();
				}

				if ( this.editor && this.editor.canvasManager &&
					typeof this.editor.canvasManager.renderLayers === 'function'
				) {
					this.editor.canvasManager.renderLayers( layersToImport );
				}

				if ( this.editor && this.editor.layerPanel &&
					typeof this.editor.layerPanel.updateLayers === 'function'
				) {
					this.editor.layerPanel.updateLayers( layersToImport );
				}

				// Integrate with existing history manager so recovery is undoable without state duplication
				if ( this.editor && typeof this.editor.saveState === 'function' ) {
					this.editor.saveState( 'Recover legacy draft' );
				} else if ( this.editor && this.editor.historyManager &&
					typeof this.editor.historyManager.saveState === 'function'
				) {
					this.editor.historyManager.saveState( 'Recover legacy draft' );
				}

				if ( typeof mw !== 'undefined' && mw.notify ) {
					mw.notify(
						this.getMessage(
							'layers-legacy-draft-imported',
							'Legacy draft imported into current set. Changes are not published until saved.'
						),
						{ type: 'success' }
					);
				}

				return true;
			} catch ( e ) {
				if ( typeof mw !== 'undefined' && mw.log && mw.log.error ) {
					mw.log.error( '[DraftManager] Failed to import legacy draft:', e.message );
				}
				notifyValidationFailure();
				return false;
			} finally {
				this.isRecoveryMode = false;
			}
		}

		/**
		 * Show the recovery dialog
		 *
		 * @return {Promise<boolean|null>} True to recover, false to discard, null to preserve
		 */
		showRecoveryDialog( draftInfo = this.getDraftInfo() ) {
			return new Promise( ( resolve ) => {
				if ( !draftInfo ) {
					resolve( false );
					return;
				}

				// Format the timestamp
				const date = new Date( draftInfo.timestamp );
				const timeStr = draftInfo.timestamp && Number.isFinite( date.getTime() ) ? date.toLocaleString() :
					this.getMessage( 'layers-draft-date-unknown', 'an unknown date' );

				const title = this.getMessage( 'layers-draft-recovery-title', 'Recover Unsaved Changes?' );
				// en.json uses $1/$2; the code substituted {time}/{count}, so the real
				// message reached the user with its placeholders intact.
				const message = this.getMessage( 'layers-draft-recovery-message',
					'Found unsaved changes from $1 with $2 layer(s). Would you like to recover them?' )
					.replace( '$1', timeStr )
					.replace( '$2', String( draftInfo.layerCount ) );
				const recoverBtn = this.getMessage( 'layers-draft-recover', 'Recover' );
				const discardBtn = this.getMessage( 'layers-draft-discard', 'Discard' );

				// The window result preserves the action; OO.ui.confirm collapses
				// Escape and an explicit reject into the same false value.
				// eslint-disable-next-line no-undef
				if ( typeof OO !== 'undefined' && OO.ui && typeof OO.ui.getWindowManager === 'function' ) {
					let manager, dialog;
					try {
						// eslint-disable-next-line no-undef
						manager = OO.ui.getWindowManager();
						dialog = manager.openWindow( 'message', {
							message, title,
							actions: [
								...( this.isFileDraft ? [ { label: this.getMessage( 'layers-cancel', 'Cancel' ),
									action: 'cancel', flags: [ 'safe' ] } ] : [] ),
								{ label: discardBtn, action: 'reject' },
								{ label: recoverBtn, action: 'accept', flags: [ 'primary', 'progressive' ] }
							]
						} );
					} catch ( error ) { resolve( null ); return; }
					const onEscape = ( event ) => {
						if ( event.key === 'Escape' ) {
							event.preventDefault(); event.stopImmediatePropagation();
							manager.closeWindow( 'message' );
						}
					};
					window.addEventListener( 'keydown', onEscape, true );
					dialog.closed.then( ( data ) => {
						window.removeEventListener( 'keydown', onEscape, true );
						resolve( data && data.action === 'accept' ? true : data && data.action === 'reject' ? false : null );
					}, () => { window.removeEventListener( 'keydown', onEscape, true ); resolve( null ); } );
					return;
				}
				// If the action cannot be distinguished from dismissal, preserve the backup.
				// eslint-disable-next-line no-undef
				if ( typeof OO !== 'undefined' && OO.ui && OO.ui.confirm ) {
					// eslint-disable-next-line no-undef
					OO.ui.confirm( message, {
						title: title,
						actions: [
							{ label: discardBtn, action: 'reject' },
							{ label: recoverBtn, action: 'accept', flags: [ 'primary', 'progressive' ] }
						]
					} ).then( ( confirmed ) => {
						resolve( confirmed ? true : null );
					}, () => resolve( null ) );
				} else {
					// Fallback to native confirm
					const confirmed = window.confirm( message );
					resolve( confirmed ? true : null );
				}
			} );
		}

		/**
		 * Check for drafts and prompt user to recover
		 * Should be called after initial layer load
		 *
		 * @return {Promise<boolean>} Resolves to true if draft was recovered
		 */
		async checkAndRecoverDraft() {
			const draft = this.loadDraft();
			if ( draft && this.loadedDraftRecord ) {
				const targetKey = this.getStorageKey();
				const observed = this.loadedDraftRecord;
				const shouldRecover = await this.showRecoveryDialog( {
					layerCount: draft.layers.length, timestamp: draft.timestamp
				} );
				if ( this.isFileDraft && ( !this.isOpeningSourceCurrent() || this.getStorageKey() !== targetKey ) ) { return false; }

				if ( shouldRecover ) {
					if ( !this.editor || this.getStorageKey() !== targetKey ) {
						return false;
					}
					const recovered = this.recoverDraft( observed );
					if ( recovered ) {
						// Show notification
						if ( typeof mw !== 'undefined' && mw.notify ) {
							mw.notify(
								mw.message( 'layers-draft-recovered' ).exists() ?
									mw.message( 'layers-draft-recovered' ).text() :
									'Draft recovered successfully',
								{ type: 'success' }
							);
						}
						if ( this.isFileDraft && this.ambiguousLegacyRecord ) { this.showLegacyNotice(); }
					}
					return recovered;
				} else if ( shouldRecover === false ) {
					this.removeDraftRecord( observed );
					if ( this.hasLegacyDraft() ) {
						this.showLegacyNotice();
					}
					return false;
				}
			}

			// If no current v2 draft, check for preserved legacy draft
			if ( this.hasLegacyDraft() ) {
				this.showLegacyNotice();
				return false;
			}

			return false;
		}

		/**
		 * Called when a successful save occurs
		 * Clears the draft since changes are now persisted
		 *
		 * @param {Object|number} [options] Target context options or explicit page number
		 * @param {Object|null} [record] Owned backup captured before sending the save
		 */
		onSaveSuccess( options, record = null ) {
			this.clearOwnedDraft( options, record );
		}

		/**
		 * Clean up resources
		 */
		destroy() {
			this.stopAutoSaveTimer();

			if ( this.stateSubscription && typeof this.stateSubscription === 'function' ) {
				this.stateSubscription();
				this.stateSubscription = null;
			}

			this.dismissLegacyNotice();
			this.closeLegacyRecoveryDialog();

			// Clear references to allow GC
			this.editor = null;
			this.filename = null;
			this.ambiguousLegacyRecord = null;
			this.ownedDrafts.clear();
			this.unreadableDrafts.clear();
			this.loadedDraftRecord = null;
		}
	}

	// Export to namespace
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.DraftManager = DraftManager;

	// Legacy global export
	window.DraftManager = DraftManager;

} )();
