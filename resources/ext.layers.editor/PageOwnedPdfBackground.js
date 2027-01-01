/** Stage an authorized PDF raster through the editor's existing atomic background interface. */
( function () {
	'use strict';

	const MAX_DIMENSION = 4096, MAX_WIDTH = 2048;
	const reviewedContexts = new WeakMap();
	const samePin = ( left, right ) => [ 'repository', 'fileTitle', 'timestamp', 'sha1', 'page' ]
		.every( field => left?.[ field ] === right?.[ field ] );

	function targetDimensions( surface, geometry ) {
		const scale = Math.min( surface.canvas.width / geometry.width, MAX_WIDTH / geometry.width,
			MAX_DIMENSION / Math.max( geometry.width, geometry.height ) );
		return { width: Math.max( 1, Math.round( geometry.width * scale ) ),
			height: Math.max( 1, Math.round( geometry.height * scale ) ) };
	}
	const unavailable = () => new Error( 'layers-page-load-failed' );
	const positive = value => Number.isInteger( value ) && value > 0;

	/** Validate the source route and its native dimensions before loading PDF.js. */
	function exactUrl( context ) {
		if ( !Object.hasOwn( context, 'exactSource' ) ) { return null; }
		const source = context.exactSource, geometry = context.sourceGeometry, rendition = context.rendition;
		const review = reviewedContexts.get( context );
		if ( review && ( review.revisionId !== context.revisionId || review.binding !== context.binding ||
			review.owner !== context.owner || review.page !== context.page || review.pageId !== context.pageId ||
			review.url !== source?.url || Object.hasOwn( source, 'sourceKey' ) ||
			!samePin( review.surface.source, context.surface.source ) ) ) { throw unavailable(); }
		if ( !source || source.exactVersion !== true || source.pageCount !== context.pageCount ||
			!positive( context.page ) || context.page > context.pageCount || !positive( context.pageCount ) ||
			typeof source.url !== 'string' || source.url !== rendition?.url ||
			!geometry || geometry.page !== context.page || geometry.units !== 'file-handler-pixels' ||
			!positive( geometry.width ) || !positive( geometry.height ) ) { throw unavailable(); }
		const url = new URL( source.url, window.location.href ), query = url.searchParams;
		const parameter = ( name, value ) => query.getAll( name ).join( ' ' ) === String( value );
		const missing = Object.hasOwn( source, 'sourceKey' );
		if ( url.origin !== window.location.origin || ![ 'http:', 'https:' ].includes( url.protocol ) ||
			url.username || url.password || url.hash ||
			!url.pathname.endsWith( missing ? '/layers/v0/pdf/creation' : '/layers/v0/pdf' ) ||
			( missing ? typeof source.sourceKey !== 'string' || source.sourceKey.length !== 64 ||
				/[^a-f0-9]/.test( source.sourceKey ) || !parameter( 'sourcekey', source.sourceKey ) ||
				!parameter( 'pageid', context.pageId ) || !parameter( 'revid', context.revisionId ) :
				!parameter( 'owner', context.owner ) || !parameter( 'binding', context.binding ) ||
				!parameter( 'revid', review?.sourceRevisionId ?? context.revisionId ) ) ) { throw unavailable(); }
		const dimensions = targetDimensions( review?.surface || context.surface, geometry );
		if ( rendition.width !== dimensions.width || rendition.height !== dimensions.height ) { throw unavailable(); }
		return url.href;
	}

	/** MediaWiki native geometry and the PDF viewport can each round by half a pixel. */
	function validRaster( result, context ) {
		const { width, height } = context.sourceGeometry;
		const target = Math.max( context.rendition.width, context.rendition.height );
		return result?.pageCount === context.pageCount && positive( result.width ) && positive( result.height ) &&
			result.width <= MAX_DIMENSION && result.height <= MAX_DIMENSION &&
			Math.abs( Math.max( result.width, result.height ) - target ) <= 1 &&
			Math.abs( result.width * height - result.height * width ) <=
				( result.width + result.height + width + height ) / 2 + 1 &&
			typeof result.dataUrl === 'string' && result.dataUrl.startsWith( 'data:image/png;base64,' );
	}

	class PageOwnedPdfBackground {
		constructor() {
			this.pending = new Set();
		}

		/** An immediately cancellable request resolves to a real CanvasManager stage. */
		prepare( canvas, context, assertCurrent, onStage ) {
			const controller = new AbortController();
			let stage, admitted, releaseStage;
			const current = () => {
				if ( controller.signal.aborted ) { throw unavailable(); }
				assertCurrent();
			};
			const request = {
				dispose: () => {
					controller.abort();
					releaseStage?.();
					this.pending.delete( request );
				},
				// Admission belongs to this particular decoded image and URL, not a later
				// mutable stage. Recheck the tuple after subsequent native authorization.
				verify: candidate => {
					if ( controller.signal.aborted || !admitted || candidate !== stage || !stage.ready ||
						stage.url !== admitted.url || stage.info !== admitted.info ||
						stage.info.width !== admitted.width || stage.info.height !== admitted.height ||
						stage.image !== admitted.image || stage.image.src !== admitted.src ||
						stage.image.naturalWidth !== admitted.naturalWidth || stage.image.naturalHeight !== admitted.naturalHeight ||
						stage.detach !== admitted.detach || stage.dispose !== admitted.dispose ||
						( admitted.stages && ( canvas.exactStages !== admitted.stages || !admitted.stages.has( stage ) ) ) ) {
						throw unavailable();
					}
				}
			};
			this.pending.add( request );
			const stageImage = async ( url, width, height ) => {
				current();
				stage = canvas.stageExactBackground( url );
				const detach = stage.detach, dispose = stage.dispose;
				releaseStage = () => dispose.call( stage );
				onStage?.( stage );
				await stage.promise;
				current();
				if ( !stage.ready || !stage.image || stage.url !== url || stage.info.width !== width || stage.info.height !== height ||
					( url.startsWith( 'data:image/png;base64,' ) && ( stage.image.src !== url ||
						( typeof stage.image.naturalWidth === 'number' && stage.image.naturalWidth !== width ) ||
						( typeof stage.image.naturalHeight === 'number' && stage.image.naturalHeight !== height ) ) ) ) {
					throw unavailable();
				}
				admitted = { url, width, height, info: stage.info, image: stage.image, src: stage.image.src,
					naturalWidth: stage.image.naturalWidth, naturalHeight: stage.image.naturalHeight,
					detach, dispose, stages: canvas.exactStages };
				request.verify( stage );
				return stage;
			};
			const render = async () => {
				const url = exactUrl( context );
				if ( !url ) {
					return stageImage( context.rendition.url, context.rendition.width, context.rendition.height );
				}
				await mw.loader.using( 'ext.layers.viewer.pdf' );
				current();
				if ( this.documentUrl !== url ) {
					this.renderer?.destroy();
					this.renderer = new window.Layers.Viewer.PdfRenderer();
					this.documentUrl = url;
				}
				const target = Math.max( context.rendition.width, context.rendition.height );
				const result = await this.renderer.renderPage( url, context.page, {
					exactVersion: true, expectedPageCount: context.pageCount,
					targetWidth: target, maxDimension: target, signal: controller.signal,
					isCurrent: () => {
						try { current(); return true; } catch ( error ) { return false; }
					}
				} );
				current();
				if ( !validRaster( result, context ) ) { throw unavailable(); }
				return stageImage( result.dataUrl, result.width, result.height );
			};
			request.promise = render().catch( error => { request.dispose(); throw error; } );
			return request;
		}

		destroy() {
			this.pending.forEach( request => request.dispose() );
			this.renderer?.destroy();
			this.renderer = null;
			this.documentUrl = null;
		}
	}
	PageOwnedPdfBackground.exactUrl = exactUrl;
	PageOwnedPdfBackground.targetDimensions = targetDimensions;

	/** Earlier-draft review has already proved the native current and historical source pins equal. */
	PageOwnedPdfBackground.reviewedContext = ( current, revisionId, surface ) => {
		if ( !exactUrl( current ) || current.exactSource.sourceKey !== undefined || !current.stored ||
			!positive( revisionId ) || revisionId >= current.revisionId ||
			current.surface.id !== surface.id || !samePin( current.surface.source, surface.source ) ) { throw unavailable(); }
		const context = { ...current, revisionId, surface };
		reviewedContexts.set( context, { revisionId, sourceRevisionId: current.revisionId,
			binding: current.binding, owner: current.owner, page: current.page, pageId: current.pageId,
			url: current.exactSource.url, surface: { canvas: { width: current.surface.canvas.width },
				source: { ...current.surface.source } } } );
		return context;
	};
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedPdfBackground = PageOwnedPdfBackground;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedPdfBackground; }
}() );
