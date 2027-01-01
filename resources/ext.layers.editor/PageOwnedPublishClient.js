/** Publishes a page-owned snapshot through the native layerspublish API. */
'use strict';
( function () {
	const RECOGNIZED_ERROR_CODES = new Set( [
		'missingparam',
		'badtoken',
		'outofrange',
		'maxbytes',
		'permissiondenied',
		'ratelimited',
		'mustbeposted',
		'layers-owner-edit-denied',
		'layers-invalid-publication-request',
		'layers-main-model-change-denied',
		'layers-invalid-snapshot',
		'layers-source-unavailable',
		'layers-edit-conflict',
		'layers-publication-disabled',
		'layers-admission-unauthorized',
		'layers-slot-removal-denied',
		'layers-content-not-renderable',
		'layers-edit-filtered',
		'layers-working-copy-import-unavailable'
	] );

	// Codes whose reason is a Layers message naming the refused layer; no other payload text is shown.
	const REASON_CODES = new Set( [ 'layers-invalid-snapshot' ] );
	const MAX_REASON_LENGTH = 300;
	const exactCreations = new WeakMap();
	const positiveId = value => Number.isInteger( value ) && value > 0 && value <= 2147483647;
	const nameKey = name => name.replace( /[\s_]+/gu, ' ' ).trim().toLowerCase();
	const pinFields = [ 'repository', 'fileTitle', 'timestamp', 'sha1' ];

	/** Copy the server's initial exact-source selection and identity once. */
	function captureCreationProof( config ) {
		const key = Object.getOwnPropertyDescriptor( config, 'creationSourceKey' );
		if ( !key ) { return null; }
		const selection = Object.getOwnPropertyDescriptor( config, 'creationSelection' )?.value;
		const surface = config.newSurface, source = surface?.source;
		const start = selection && Object.getOwnPropertyDescriptor( selection, 'start' )?.value;
		const expected = selection && Object.getOwnPropertyDescriptor( selection, 'expected' )?.value;
		const template = typeof expected === 'string' && expected.startsWith( 'template-image:' );
		if ( typeof key.value !== 'string' || key.value.length !== 64 || /[^a-f0-9]/.test( key.value ) ||
			!positiveId( config.revisionId ) || !positiveId( config.pageId ) ||
			!Number.isInteger( start ) || start < 0 || start > 2147483647 ||
			typeof expected !== 'string' || !expected.length || new TextEncoder().encode( expected ).length > 2097152 ||
			( template ? start !== 0 || expected !== config.templateSelection ||
				expected.length !== 79 || !/^template-image:[a-f0-9]{64}$/.test( expected ) :
				config.templateSelection !== undefined ) ||
			!surface || ![ 'image', 'pdf' ].includes( surface.kind ) ||
			typeof surface.id !== 'string' || !surface.id || typeof surface.label !== 'string' || !nameKey( surface.label ) ||
			!source || !pinFields.every( field => typeof source[ field ] === 'string' && source[ field ] ) ) {
			return false;
		}
		return {
			revisionId: config.revisionId, pageId: config.pageId,
			id: surface.id, kind: surface.kind, name: nameKey( surface.label ),
			pin: Object.fromEntries( pinFields.map( field => [ field, source[ field ] ] ) ),
			params: { creationstart: start, creationexpected: expected, creationsourcekey: key.value,
				...( template ? { templateselection: expected } : {} ) }
		};
	}

	function containsSavedCreation( proof, snapshot ) {
		return Array.isArray( snapshot?.surfaces ) && snapshot.surfaces.some( surface =>
			surface?.kind === proof.kind && ( proof.kind === 'pdf' || surface.id === proof.id ) &&
			typeof surface.label === 'string' && nameKey( surface.label ) === proof.name &&
			pinFields.every( field => surface.source?.[ field ] === proof.pin[ field ] ) );
	}

	/**
	 * Create a safe fixed error object without exposing sensitive server payloads or traces.
	 *
	 * @param {string} code
	 * @param {string} [message]
	 * @return {Error}
	 */
	function createError( code, message ) {
		const err = new Error( message || code );
		err.code = code;
		return err;
	}

	/** Capture a bounded list of literal native source identities, without invoking descriptor accessors.
	 * @param {Object[]} sources
	 * @return {string}
	 */
	function captureImportSources( sources ) {
		if ( !Array.isArray( sources ) || sources.length < 1 || sources.length > 32 ) {
			throw createError( 'layers-invalid-publication-request' );
		}
		const expected = [ 'sourcePageId', 'sourceRevisionId', 'sourceSurfaceId', 'targetSurfaceId' ];
		const captured = [];
		for ( let index = 0; index < sources.length; index++ ) {
			const record = sources[ index ];
			if ( !record || typeof record !== 'object' ||
				( Object.getPrototypeOf( record ) !== Object.prototype && Object.getPrototypeOf( record ) !== null ) ||
				Reflect.ownKeys( record ).length !== expected.length ) {
				throw createError( 'layers-invalid-publication-request' );
			}
			const properties = Object.getOwnPropertyDescriptors( record ), copy = {};
			for ( const name of expected ) {
				const property = properties[ name ];
				if ( !property || !Object.prototype.hasOwnProperty.call( property, 'value' ) ) {
					throw createError( 'layers-invalid-publication-request' );
				}
				const value = property.value;
				if ( name === 'sourcePageId' || name === 'sourceRevisionId' ) {
					if ( !Number.isInteger( value ) || value < 1 || value > 2147483647 ) {
						throw createError( 'layers-invalid-publication-request' );
					}
				} else if ( typeof value !== 'string' || value.length < 1 || value.length > 80 ||
					/[^A-Za-z0-9_.:-]/.test( value ) ) {
					throw createError( 'layers-invalid-publication-request' );
				}
				copy[ name ] = value;
			}
			captured.push( copy );
		}
		return JSON.stringify( captured );
	}
	class PageOwnedPublishClient {
		/**
		 * @param {Object} api Injected MediaWiki API-compatible object with postWithToken method.
		 * @param {Object} [pageOwned] Page-owned editor configuration for the first Save.
		 */
		constructor( api, pageOwned = {} ) {
			if ( !api || typeof api.postWithToken !== 'function' ) {
				throw createError( 'layers-invalid-publication-request', 'A valid API instance with postWithToken is required' );
			}
			this.api = api;
			this.templateSelection = pageOwned.templateSelection;
			this.creationRevision = pageOwned.revisionId;
			let proof;
			try { proof = captureCreationProof( pageOwned ); } catch ( error ) { proof = false; }
			if ( proof !== null ) { exactCreations.set( this, { proof, confirmed: false } ); }
		}

		/** Check an admitted newer snapshot before carrying a pending first Save onto it. */
		canReconcileCreation( revisionId, snapshot, pageId ) {
			const state = exactCreations.get( this );
			if ( !state || state.confirmed ) { return true; }
			const proof = state.proof;
			return Boolean( proof && pageId === proof.pageId &&
				( revisionId === proof.revisionId ||
					( revisionId > proof.revisionId && containsSavedCreation( proof, snapshot ) ) ) );
		}

		/** The editor supplies its admitted saved base, never its mutable draft. */
		confirmSavedCreation( revisionId, savedJson, pageId ) {
			const state = exactCreations.get( this );
			if ( state?.proof && !state.confirmed && revisionId > state.proof.revisionId ) {
				try {
					state.confirmed = this.canReconcileCreation( revisionId, JSON.parse( savedJson ), pageId );
				} catch ( error ) { /* Keep the original proof pending. */ }
			}
		}

		/**
		 * Publish a page-owned snapshot to the server.
		 *
		 * @param {Object} options
		 * @param {string} options.owner Nonempty owner page title
		 * @param {number} options.baseRevisionId Integer base revision ID (0 for new page, up to 2147483647)
		 * @param {string} options.snapshotJson Serialized document snapshot JSON string
		 * @param {string} [options.summary] Optional edit summary (defaults to empty string)
		 * @param {string} [options.mainText] Optional main wikitext content (omitted if undefined/null, preserved if empty string)
		 * @param {number} [options.pageId] Optional expected owner PageID (integer 1..2147483647; requires baseRevisionId > 0)
		 * @param {Object[]} [options.importSources] Explicit source identities for a first Save after Import
		 * @return {Promise<{ revisionId: number }>}
		 */
		publish( options ) {
			if ( !options || typeof options !== 'object' ) {
				return Promise.reject( createError( 'layers-invalid-publication-request', 'Request options must be an object' ) );
			}

			// Capture fields immediately at invocation to avoid external mutation
			const owner = options.owner;
			const baseRevisionId = options.baseRevisionId;
			const snapshotJson = options.snapshotJson;
			const summary = options.summary;
			const mainText = options.mainText;
			const pageId = options.pageId;
			const importSources = options.importSources;

			// Local validation
			if ( typeof owner !== 'string' || owner.trim().length === 0 ) {
				return Promise.reject( createError( 'layers-invalid-publication-request', 'Owner must be a nonempty string' ) );
			}

			if ( typeof baseRevisionId !== 'number' || !Number.isInteger( baseRevisionId ) ||
				baseRevisionId < 0 || baseRevisionId > 2147483647 ) {
				return Promise.reject( createError( 'layers-invalid-publication-request', 'Base revision ID must be an integer between 0 and 2147483647' ) );
			}

			if ( typeof snapshotJson !== 'string' ) {
				return Promise.reject( createError( 'layers-invalid-publication-request', 'Snapshot JSON must be a string' ) );
			}

			if ( ( summary !== undefined && typeof summary !== 'string' ) ||
				( mainText !== undefined && mainText !== null && typeof mainText !== 'string' ) ) {
				return Promise.reject( createError( 'layers-invalid-publication-request', 'Summary and main text must be strings when provided' ) );
			}

			if ( pageId !== undefined ) {
				if ( typeof pageId !== 'number' || !Number.isInteger( pageId ) ||
					pageId < 1 || pageId > 2147483647 ) {
					return Promise.reject( createError( 'layers-invalid-publication-request', 'Page ID must be an integer between 1 and 2147483647 when provided' ) );
				}
				if ( baseRevisionId <= 0 ) {
					return Promise.reject( createError( 'layers-invalid-publication-request', 'Base revision ID must be greater than zero when page ID is provided' ) );
				}
			}

			const postParams = {
				action: 'layerspublish',
				owner: owner,
				baserevid: baseRevisionId,
				data: snapshotJson,
				summary: typeof summary === 'string' ? summary : ''
			};

			if ( pageId !== undefined ) {
				postParams.pageid = pageId;
			}

			if ( typeof mainText === 'string' ) {
				postParams.maintext = mainText;
			}
			const creation = exactCreations.get( this );
			if ( creation ) {
				const proof = creation.proof;
				if ( !proof || pageId !== proof.pageId ) {
					return Promise.reject( createError( 'layers-invalid-publication-request' ) );
				}
				if ( baseRevisionId === proof.revisionId ) {
					if ( typeof mainText === 'string' ) {
						return Promise.reject( createError( 'layers-invalid-publication-request' ) );
					}
					Object.assign( postParams, proof.params );
				} else if ( !creation.confirmed || baseRevisionId < proof.revisionId ) {
					return Promise.reject( createError( 'layers-edit-conflict' ) );
				}
			} else if ( this.templateSelection && baseRevisionId === this.creationRevision ) {
				postParams.templateselection = this.templateSelection;
			}

			if ( importSources !== undefined ) {
				try {
					if ( pageId === undefined || baseRevisionId < 1 || typeof mainText === 'string' ) {
						throw createError( 'layers-invalid-publication-request' );
					}
					postParams.importsources = captureImportSources( importSources );
				} catch ( error ) {
					return Promise.reject( createError( 'layers-invalid-publication-request' ) );
				}
			}

			// Invoke immediately, but route synchronous transport failures through safe error mapping too.
			return new Promise( ( resolve, reject ) => {
				const request = this.api.postWithToken( 'csrf', postParams );
				// mw.Api rejects with ( code, result ); adopting it as a native promise would keep only the code.
				if ( request && typeof request.then === 'function' ) {
					request.then( resolve, ( code, result ) => reject( result && result.error ? result : code ) );
				} else {
					resolve( request );
				}
			} )
				.then( ( response ) => {
					if ( response && response.error ) {
						throw response;
					}

					if (
						response &&
						response.layerspublish &&
						response.layerspublish.result === 'Success' &&
						typeof response.layerspublish.revid === 'number' &&
						Number.isInteger( response.layerspublish.revid ) &&
						response.layerspublish.revid >= 1 &&
						response.layerspublish.revid <= 2147483647
					) {
						if ( creation && baseRevisionId === creation.proof.revisionId ) {
							if ( response.layerspublish.revid <= baseRevisionId ) {
								throw createError( 'layers-publication-outcome-unknown' );
							}
							creation.confirmed = true;
						}
						return { revisionId: response.layerspublish.revid };
					}

					throw createError( 'layers-publication-outcome-unknown', 'Publication outcome is unknown' );
				} )
				.catch( ( err ) => {
					let rawCode = null;
					let info = null;
					if ( typeof err === 'string' ) {
						rawCode = err;
					} else if ( Array.isArray( err ) && typeof err[ 0 ] === 'string' ) {
						rawCode = err[ 0 ];
					} else if ( err && typeof err === 'object' ) {
						if ( typeof err.code === 'string' ) {
							rawCode = err.code;
						} else if ( err.error && typeof err.error.code === 'string' ) {
							rawCode = err.error.code;
							if ( REASON_CODES.has( rawCode ) && typeof err.error.info === 'string' &&
								err.error.info.length <= MAX_REASON_LENGTH ) {
								info = err.error.info;
							}
						}
					}

					if ( rawCode && RECOGNIZED_ERROR_CODES.has( rawCode ) ) {
						throw createError( rawCode, info || 'Publication failed: ' + rawCode );
					}

					throw createError( 'layers-publication-outcome-unknown', 'Publication outcome is unknown' );
				} );
		}
	}

	// Export for ResourceLoader
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedPublishClient = PageOwnedPublishClient;

	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PageOwnedPublishClient;
	}
}() );
