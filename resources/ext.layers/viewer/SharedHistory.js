( function () {
	'use strict';
	// Shared versions have no page binding. Paint only the authorized snapshots, in server order.
	function mountShared( bundles ) {
		const hosts = document.querySelectorAll( '.layers-shared-history .layers-shared-canvas' );
		if ( hosts.length !== bundles.length ) {
			// A missing slot must never shift the remaining versions under different captions.
			hosts.forEach( ( host ) => { host.textContent = mw.msg( 'layers-page-history-render-failed' ); } );
			return () => {};
		}
		const disposers = Array.from( hosts, ( host, index ) => {
			const bundle = bundles[ index ];
			const label = host.getAttribute( 'aria-label' ) ||
				host.closest( 'figure' )?.querySelector( 'figcaption' )?.textContent.trim() ||
				bundle?.surface?.label || bundle?.owner;
			return window.Layers.Viewer.history.mount( host, bundle, { inline: true, label } );
		} );
		return () => disposers.forEach( ( dispose ) => dispose() );
	}
	$( () => {
		const bundles = mw.config.get( 'wgLayersSharedHistoryViews' );
		if ( Array.isArray( bundles ) ) {
			window.Layers.Viewer.history.watchHistory( mountShared( bundles ) );
		}
	} );
}() );
