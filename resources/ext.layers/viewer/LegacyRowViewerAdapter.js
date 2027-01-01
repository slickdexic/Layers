/** Exact viewer context for one retained layer-set revision. */
( function () {
	'use strict';
	const unavailable = 'layers-revision-unavailable';

	function isPrivateAssetUrl( value ) {
		if ( typeof value !== 'string' || !value.trim() ) { return false; }
		try {
			const url = new URL( value, window.location.href );
			return [ 'http:', 'https:' ].includes( url.protocol ) && !url.username && !url.password &&
				url.origin === window.location.origin;
		} catch ( error ) {
			return false;
		}
	}

	class LegacyRowViewerAdapter {
		constructor( config ) {
			this.filename = config.filename;
			this.id = config.layerSetId;
			this.page = Math.max( 1, Number( config.page ) || 1 );
			this.archivePreview = config.archivePreview === true;
			this.requirePrivateSource = config.requirePrivateSource === true || this.archivePreview;
			this.bundle = { surface: { kind: /\.pdf$/i.test( this.filename ) ? 'pdf' : 'image' } };
			this.legacyRow = true;
			this.controller = new AbortController();
		}

		static requiresPrivateSource( image ) {
			return image?.hasAttribute( 'data-layers-private-source' ) === true;
		}

		static idFromElement( element ) {
			const raw = element?.getAttribute( 'data-layer-setid' ) ?? element?.closest( 'a' )?.getAttribute( 'data-layer-setid' );
			return raw == null ? undefined : /^[1-9]\d*$/.test( raw ) && Number.isSafeInteger( Number( raw ) ) ? Number( raw ) : 0;
		}

		static matches( info, id, page, currentOnly = false ) {
			return id > 0 && Number( info?.layerset?.id ) === Number( id ) && ( page == null || info.page === page ) &&
				( !currentOnly || Number( info.sourceIsCurrent ) === 1 );
		}

		static admittedInfo( info, id, requirePrivateSource = false, archivePreview = false ) {
			if ( !this.matches( info, id, null ) || ( !archivePreview && !info.imageUrl ) || !info.sourceUrl ||
				( ( requirePrivateSource || archivePreview ) && !isPrivateAssetUrl( info.sourceAssetUrl ) ) ||
				( archivePreview && ( info.sourceArchived !== true || Number( info.sourceIsCurrent ) !== 0 ||
					new URL( info.sourceAssetUrl, window.location.href ).searchParams.getAll( 'archivepreview' ).join( ' ' ) !== '1' ) ) ||
				!Number.isInteger( info.page ) || info.page < 1 || !Number.isInteger( info.pageCount ) ||
				info.pageCount < info.page || info.pageCountUnknown ||
				!/^(?:[0-9a-z]{31}|[0-9a-f]{40})$/.test( info.sourceSha1 || '' ) ) { throw unavailable; }
			for ( const value of [ info.imageUrl, info.sourceUrl, info.sourceAssetUrl ].filter( Boolean ) ) {
				const url = new URL( value, window.location.href );
				if ( ![ 'http:', 'https:' ].includes( url.protocol ) || url.username || url.password ||
					( value === info.sourceAssetUrl && url.origin !== window.location.origin ) ) { throw unavailable; }
			}
			return info;
		}

		/** The server admits the row and its source on every request. */
		static async readInfo( filename, id, page, requirePrivateSource = false, archivePreview = false ) {
			if ( !Number.isSafeInteger( Number( id ) ) || Number( id ) < 1 ) { throw unavailable; }
			let response;
			try {
				response = await new mw.Api().get( { action: 'layersinfo', format: 'json', filename, layersetid: id, page,
					...( archivePreview ? { archivepreview: true, formatversion: 2 } : {} ) } );
			} catch ( error ) {
				if ( error !== 'setnotfound' && error !== 'filenotfound' && error !== 'permissiondenied' ) { throw error; }
				throw unavailable;
			}
			return this.admittedInfo( response?.layersinfo, id, requirePrivateSource, archivePreview );
		}

		static pageEntry( info ) {
			const data = info.layerset.data;
			const layers = Array.isArray( data ) ? data : data?.layers;
			if ( !Array.isArray( layers ) || !( info.baseWidth > 0 && info.baseHeight > 0 ) ) {
				throw unavailable;
			}
			return { page: info.page, imageUrl: info.imageUrl,
				surface: { layers, baseWidth: info.baseWidth, baseHeight: info.baseHeight,
					backgroundVisible: data.backgroundVisible !== false && data.backgroundVisible !== 0,
					backgroundOpacity: data.backgroundOpacity ?? 1 } };
		}

		async read( admittedInfo ) {
			const info = admittedInfo ?
				this.constructor.admittedInfo( admittedInfo, this.id, this.requirePrivateSource, this.archivePreview ) :
				await this.constructor.readInfo( this.filename, this.id, this.page, this.requirePrivateSource, this.archivePreview );
			if ( this.controller.signal.aborted ) { throw unavailable; }
			const entry = this.constructor.pageEntry( info );
			const identity = JSON.stringify( [ info.sourceSha1, info.page, info.pageCount, entry.surface ] );
			if ( this.identity && this.identity !== identity ) { throw unavailable; }
			this.identity = identity;
			this.page = info.page;
			return { kind: this.bundle.surface.kind, initialPage: info.page, pageCount: info.pageCount,
				source: { url: info.sourceUrl, assetUrl: info.sourceAssetUrl, sha1: info.sourceSha1 },
				pages: [ entry ],
				sourceIsCurrent: Number( info.sourceIsCurrent ) === 1 };
		}

		/** Fetch exact private bytes or verify a foreign original before any display or decoding. */
		sourceBytesUrl( source, pdf ) {
			if ( !this.sourceBytes ) {
				this.sourceBytes = ( async () => {
					const signal = this.controller.signal;
					if ( !source.assetUrl && ( !window.crypto?.subtle || !window.BigInt ) ) { throw unavailable; }
					const response = await fetch( source.assetUrl || source.url, { credentials: 'same-origin', cache: 'no-store',
						redirect: source.assetUrl ? 'error' : 'follow', signal } );
					if ( !response.ok ) { throw unavailable; }
					const bytes = await response.arrayBuffer();
					if ( !source.assetUrl ) {
						const digest = new Uint8Array( await window.crypto.subtle.digest( 'SHA-1', bytes ) );
						const hex = Array.from( digest, value => value.toString( 16 ).padStart( 2, '0' ) ).join( '' );
						const hash = source.sha1.length === 40 ? hex : window.BigInt( '0x' + hex ).toString( 36 ).padStart( 31, '0' );
						if ( hash !== source.sha1 ) { throw unavailable; }
					}
					const mime = pdf ? 'application/pdf' : response.headers?.get( 'Content-Type' )?.split( ';' )[ 0 ];
					if ( signal.aborted || ( !pdf && ![ 'image/png', 'image/jpeg', 'image/gif', 'image/webp' ].includes( mime ) ) ) { throw unavailable; }
					return ( this.objectUrl = URL.createObjectURL( new Blob( [ bytes ], { type: mime } ) ) );
				} )().catch( error => { this.sourceBytes = null; throw error; } );
			}
			return this.sourceBytes;
		}

		async loadPage( viewer, page, targetWidth = 1600, signal ) {
			const selected = viewer.pages[ 0 ];
			const layerData = () => JSON.parse( JSON.stringify( selected.surface ) );
			if ( this.controller.signal.aborted || signal?.aborted || page < 1 || page > viewer.pageCount ||
				( this.requirePrivateSource && !isPrivateAssetUrl( viewer.source.assetUrl ) ) ) { throw unavailable; }
			if ( viewer.kind !== 'pdf' ) {
				if ( page !== selected?.page ) { throw unavailable; }
				const originalIsRenderable = /\.(?:png|jpe?g|gif|webp)$/i.test( this.filename );
				if ( !viewer.source.assetUrl && !originalIsRenderable && !viewer.sourceIsCurrent ) { throw unavailable; }
				const imageUrl = viewer.source.assetUrl || originalIsRenderable ?
					await this.sourceBytesUrl( viewer.source, false ) : selected.imageUrl;
				if ( signal?.aborted ) { throw unavailable; }
				return { imageUrl, layerData: layerData() };
			}
			const url = await this.sourceBytesUrl( viewer.source, true );
			this.renderer = this.renderer || new window.Layers.Viewer.PdfRenderer();
			const result = await this.renderer.renderPage( url, page, { exactVersion: true, targetWidth,
				expectedPageCount: viewer.pageCount, signal, isCurrent: () => !this.controller.signal.aborted && !signal?.aborted } );
			if ( this.controller.signal.aborted || signal?.aborted || result?.pageCount !== viewer.pageCount || !result.dataUrl ) {
				throw unavailable;
			}
			return { imageUrl: result.dataUrl, layerData: page === selected?.page ? layerData() :
				{ layers: [], baseWidth: result.width, baseHeight: result.height } };
		}

		dispose() {
			this.controller.abort();
			this.renderer?.destroy();
			if ( this.objectUrl ) { URL.revokeObjectURL( this.objectUrl ); }
		}
	}

	/** Full-size reader for a named or default set on one witnessed current upload. */
	class LegacyWitnessedViewerAdapter extends LegacyRowViewerAdapter {
		constructor( config ) {
			super( { ...config, requirePrivateSource: true } );
			this.witnessed = true;
			this.setName = config.setName || null;
			this.sourceWitness = config.sourceWitness;
		}

		async readPageInfo( page ) {
			if ( this.controller.signal.aborted || !/^[a-f0-9]{64}$/.test( this.sourceWitness || '' ) ) { throw unavailable; }
			const reader = window.Layers.Viewer.LegacyDeferredReader;
			const selection = { filename: this.filename, page, setName: this.setName,
				sourceWitness: this.sourceWitness, privateSource: true };
			let response;
			try {
				response = await new mw.Api().get( reader.params( selection ) );
			} catch ( error ) {
				if ( [ 'setnotfound', 'filenotfound', 'permissiondenied' ].includes( error ) ) { throw unavailable; }
				throw error;
			}
			const info = reader.admittedInfo( response, selection );
			if ( this.controller.signal.aborted || Number( info.sourceIsCurrent ) !== 1 ) { throw unavailable; }
			if ( info.layerset !== null ) {
				const id = Number( info.layerset.id );
				if ( !Number.isSafeInteger( id ) || id < 1 || !info.layerset.name.trim() ) { throw unavailable; }
				this.constructor.admittedInfo( info, id, true );
			}
			return info;
		}

		async read() {
			const info = await this.readPageInfo( this.page );
			if ( info.layerset === null ) { throw unavailable; }
			this.id ??= Number( info.layerset.id );
			const viewer = await super.read( info );
			// A default request chooses its set once. Other PDF pages use that name.
			this.setName = info.layerset.name;
			this.freshViewer = viewer;
			return viewer;
		}

		async readMatchedPage( viewer, page ) {
			const info = await this.readPageInfo( page );
			if ( info.sourceSha1 !== viewer.source.sha1 || info.pageCount !== viewer.pageCount || info.pageCountUnknown ||
				( info.layerset && info.layerset.name !== this.setName ) ) { throw unavailable; }
			const entry = info.layerset ? this.constructor.pageEntry( info ) : null;
			// Saved revisions are append-only. A new row or a previously empty page becoming
			// populated changes the export's authorization, even if the PDF source did not.
			const authorization = info.layerset ? Number( info.layerset.id ) : null;
			return { page, entry, authorization };
		}

		async loadPage( viewer, page, targetWidth = 1600, signal ) {
			if ( this.controller.signal.aborted || signal?.aborted || !Number.isSafeInteger( page ) ||
				page < 1 || page > viewer.pageCount ) { throw unavailable; }
			if ( viewer.kind !== 'pdf' ) { return super.loadPage( viewer, page, targetWidth, signal ); }
			let admitted = targetWidth > 1600 && this.zoomPage?.page === page ? this.zoomPage : null;
			if ( this.freshViewer === viewer && page === viewer.initialPage ) {
				admitted = { page, entry: viewer.pages[ 0 ], authorization: this.id };
				this.freshViewer = null;
			}
			admitted ??= await this.readMatchedPage( viewer, page );
			const result = await super.loadPage( { ...viewer, pages: admitted.entry ? [ admitted.entry ] : [] },
				page, targetWidth, signal );
			this.zoomPage = admitted;
			return { ...result, authorization: admitted.authorization };
		}

		async verifyExportPage( viewer, page, snapshot ) {
			const { authorization } = await this.readMatchedPage( viewer, page );
			if ( authorization !== snapshot ) { throw unavailable; }
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	window.Layers.Viewer.LegacyRowViewerAdapter = LegacyRowViewerAdapter;
	window.Layers.Viewer.LegacyWitnessedViewerAdapter = LegacyWitnessedViewerAdapter;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = LegacyRowViewerAdapter; }
}() );
