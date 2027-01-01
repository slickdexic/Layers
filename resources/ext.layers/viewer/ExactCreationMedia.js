/** Admit exact private media before enabling first-Save controls on an ambiguous native occurrence. */
( function () {
	'use strict';
	const SIZE_LIMIT = 64 * 1024 * 1024;
	const MIME_TYPES = new Set( [ 'image/png', 'image/jpeg', 'image/gif', 'image/webp' ] );

	function privateUrl( entry, parts ) {
		const pdf = entry.kind === 'pdf';
		const source = pdf ? entry.preview.viewer?.source : null;
		const raw = pdf ? source?.url : entry.preview.imageUrl;
		try {
			const url = new URL( raw, window.location.href );
			const key = url.searchParams.getAll( 'sourcekey' );
			return typeof raw === 'string' && url.origin === window.location.origin &&
				[ 'http:', 'https:' ].includes( url.protocol ) && !url.username && !url.password && !url.hash &&
				url.pathname.endsWith( '/layers/v0/' + ( pdf ? 'pdf' : 'image' ) + '/creation' ) &&
				url.searchParams.getAll( 'pageid' ).join( ' ' ) === String( parts[ 0 ] ) &&
				url.searchParams.getAll( 'revid' ).join( ' ' ) === String( parts[ 1 ] ) &&
				key.length === 1 && /^[a-f0-9]{64}$/.test( key[ 0 ] ) &&
				( !pdf || source.exactVersion === true && entry.preview.viewer.sourceKey === key[ 0 ] ) ? url.href : null;
		} catch ( error ) {
			return null;
		}
	}

	/** Share one bounded queue and viewport observer across native creation occurrences. */
	function create() {
		const records = new Map(), queued = [];
		let observer, renderer, running = 0;
		function finish( record ) {
			clearTimeout( record.timeout );
			if ( record.running ) {
				record.running = false;
				running--;
				// Let a synchronous batch disposer remove queued occurrences before draining.
				Promise.resolve().then( drain );
			}
		}
		function unwatch( record ) {
			observer?.unobserve( record.node );
			record.target.removeEventListener( 'focusin', record.start );
			window.removeEventListener( 'beforeprint', record.start );
		}
		function cancel( record, failed = true ) {
			if ( records.get( record.node ) !== record ) { return; }
			records.delete( record.node );
			unwatch( record );
			record.controller.abort();
			if ( failed ) { record.failed(); }
			if ( record.objectUrl ) { URL.revokeObjectURL( record.objectUrl ); }
			record.replacement?.removeAttribute( 'src' );
			finish( record );
			if ( records.size === 0 ) {
				observer?.disconnect();
				observer = null;
				renderer?.destroy();
				renderer = null;
			}
		}
		async function prepare( record ) {
			const { node, entry, url, controller } = record;
			const current = () => records.get( node ) === record && !controller.signal.aborted && record.current();
			try {
				let src;
				if ( entry.kind === 'pdf' ) {
					await mw.loader.using( 'ext.layers.viewer.pdf' );
					if ( !current() ) { cancel( record ); return; }
					renderer ||= new window.Layers.Viewer.PdfRenderer();
					const viewer = entry.preview.viewer;
					const width = node.getBoundingClientRect().width || node.width || 220;
					const result = await renderer.renderPage( url, viewer.initialPage, {
						exactVersion: true, expectedPageCount: viewer.pageCount, signal: controller.signal,
						isCurrent: current, targetWidth: Math.min( 4096, Math.max( 1, Math.ceil( width * ( window.devicePixelRatio || 1 ) ) ) )
					} );
					if ( result?.pageCount !== viewer.pageCount || !( result.width > 0 && result.height > 0 ) ||
						!result.dataUrl?.startsWith( 'data:image/png;base64,' ) ) { cancel( record ); return; }
					src = result.dataUrl;
				} else {
					const response = await fetch( url, { credentials: 'same-origin', mode: 'same-origin',
						redirect: 'error', cache: 'no-store', signal: controller.signal } );
					const length = Number( response.headers.get( 'content-length' ) );
					if ( !response.ok || length > SIZE_LIMIT ) { cancel( record ); return; }
					const blob = await response.blob();
					if ( !current() || !MIME_TYPES.has( blob.type ) || blob.size < 1 || blob.size > SIZE_LIMIT ) {
						cancel( record ); return;
					}
					src = record.objectUrl = URL.createObjectURL( blob );
				}
				if ( !current() ) { cancel( record ); return; }
				const replacement = record.replacement = node.cloneNode( false );
				[ 'srcset', 'sizes', 'loading' ].forEach( name => replacement.removeAttribute( name ) );
				replacement.src = src;
				await replacement.decode();
				if ( !current() || !( replacement.naturalWidth > 0 && replacement.naturalHeight > 0 ) ||
					( entry.kind === 'image' && replacement.naturalWidth * replacement.naturalHeight > 40000000 ) ||
					!record.ready( replacement ) ) {
					cancel( record ); return;
				}
				finish( record );
			} catch ( error ) { cancel( record ); }
		}
		function drain() {
			while ( running < 3 && queued.length ) {
				const record = queued.shift();
				if ( records.get( record.node ) !== record || !record.current() ) { cancel( record ); continue; }
				record.running = true;
				running++;
				record.timeout = setTimeout( () => cancel( record ), 45000 );
				prepare( record );
			}
		}
		function schedule( node, entry, parts, current, ready, failed ) {
			const url = privateUrl( entry, parts );
			if ( !url ) { failed(); return () => {}; }
			const record = { node, entry, url, current, ready, failed, target: node.closest( 'a' ) || node,
				controller: new AbortController() };
			record.start = () => {
				if ( record.started || records.get( node ) !== record ) { return; }
				record.started = true;
				unwatch( record );
				queued.push( record );
				drain();
			};
			records.set( node, record );
			try {
				observer ||= new IntersectionObserver( entries => entries.forEach( item => {
					if ( item.isIntersecting ) { records.get( item.target )?.start(); }
				} ) );
				record.target.addEventListener( 'focusin', record.start );
				window.addEventListener( 'beforeprint', record.start );
				if ( record.target.contains( document.activeElement ) ) { record.start(); }
				else { observer.observe( node ); }
			} catch ( error ) { record.start(); }
			return () => cancel( record, false );
		}
		return { schedule };
	}
	window.Layers.Viewer.ExactCreationMedia = { create };
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = { create }; }
}() );
