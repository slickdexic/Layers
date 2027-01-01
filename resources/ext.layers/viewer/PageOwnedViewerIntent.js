/** Shared on-demand full-size viewer activation for page-owned occurrences. */
( function () {
	'use strict';
	const moduleName = 'ext.layers.viewer.core';
	const pageKeys = [ 'wgPageName', 'wgArticleId', 'wgRevisionId', 'wgCurRevisionId',
		'wgAction', 'wgDiffOldId', 'wgDiffNewId' ];
	let pending = null, loading = null;

	function pageIdentity() {
		return JSON.stringify( [ window.location.href.split( '#' )[ 0 ], document.baseURI.split( '#' )[ 0 ],
			...pageKeys.map( key => mw.config?.get( key ) ) ] );
	}

	function lightbox() {
		const viewer = window.Layers.lightbox;
		return typeof viewer?.open === 'function' ? viewer : null;
	}

	function current( intent ) {
		return intent.current() && ( lightbox()?._sessionToken || 0 ) === intent.session;
	}

	function stop( keepStatus = false ) {
		if ( !pending ) { return; }
		const intent = pending;
		pending = null;
		intent.observer?.disconnect();
		document.removeEventListener( 'keydown', escape, true );
		window.removeEventListener( 'pagehide', cancel );
		if ( intent.busy === null ) {
			intent.opener.removeAttribute( 'aria-busy' );
		} else {
			intent.opener.setAttribute( 'aria-busy', intent.busy );
		}
		if ( !keepStatus ) { intent.clearStatus(); }
	}

	function cancel() { stop(); }

	function escape( event ) {
		if ( event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
			event.target.closest?.( 'input, textarea, select, [contenteditable], dialog, ' +
				'[role="dialog"], [role="menu"], [role="textbox"], [aria-expanded="true"]' ) ) {
			return;
		}
		if ( !current( pending ) ) { cancel(); return; }
		// Cancel before ViewerOverlay's bubbling Escape can hide the focused action.
		const focused = pending.opener.parentElement.contains( document.activeElement );
		cancel();
		if ( focused ) {
			event.preventDefault();
			event.stopPropagation();
		}
	}

	function makeStatus( opener ) {
		const status = document.createElement( 'span' );
		status.className = 'layers-viewer-load-status';
		status.setAttribute( 'role', 'status' );
		const bar = opener.parentElement;
		const extendRight = bar.getBoundingClientRect().right < window.innerWidth / 2;
		if ( extendRight !== ( window.getComputedStyle( bar ).direction === 'rtl' ) ) {
			status.classList.add( 'layers-viewer-load-status--start' );
		}
		bar.appendChild( status );
		return status;
	}

	function load() {
		if ( !loading ) {
			loading = Promise.resolve().then( () => mw.loader.using( moduleName ) );
			const clear = () => { loading = null; };
			loading.then( clear, clear );
		}
		return loading;
	}

	/** Capture common overlay ownership after ViewerOverlay.init() has positioned its actions. */
	function occurrence( overlay, container ) {
		const parent = container.parentNode, link = overlay.nativeLink;
		const href = link?.getAttribute( 'href' ), linkParent = link?.parentNode;
		const actionParent = overlay.actionHost?.parentNode;
		return opener => container.isConnected && container.parentNode === parent && !overlay.destroyed &&
			( !overlay.actionHost || ( overlay.overlay?.contains( opener ) && overlay.actionHost.contains( overlay.overlay ) &&
				overlay.actionHost.parentNode === actionParent &&
				( overlay.actionHost === container || overlay.validExternalOccurrence() ) ) ) &&
			( !link || ( link.isConnected && link.parentNode === linkParent && link.getAttribute( 'href' ) === href &&
				( container.contains( link ) || link.contains( container ) ) ) );
	}

	/** One mount owns its occurrence and creates its full-size adapter only on admission. */
	function create( isCurrent, open ) {
		const page = pageIdentity();
		let disposed = false, status, announcement;
		const valid = opener => {
			try {
				return !disposed && opener?.isConnected && pageIdentity() === page && isCurrent( opener );
			} catch ( error ) {
				mw.log?.error?.( error );
				return false;
			}
		};
		const clearStatus = () => { clearTimeout( announcement ); status?.remove(); status = null; };
		function announce( key ) {
			// Insert the live region before setting its text so assistive technology
			// can register it. Never announce obsolete feedback after a fast failure.
			clearTimeout( announcement );
			const text = mw.msg( key );
			announcement = setTimeout( () => { if ( status?.isConnected ) { status.textContent = text; } }, 0 );
		}
		function fail( opener ) {
			if ( valid( opener ) ) {
				status = status?.isConnected ? status : makeStatus( opener );
				announce( 'layers-set-load-error' );
			}
		}
		function openReady( viewer, opener ) {
			try {
				open( viewer, opener );
			} catch ( error ) {
				mw.log?.error?.( error );
				fail( opener );
			}
		}
		function activate( opener ) {
			if ( !valid( opener ) || pending?.activation === activate && pending.opener === opener ) { return; }
			cancel();
			clearStatus();
			const viewer = lightbox();
			if ( viewer && ( !mw.loader?.getState || mw.loader.getState( moduleName ) === 'ready' ) ) {
				openReady( viewer, opener );
				return;
			}
			// Touch activation may not focus buttons natively. Keep the existing bar
			// visible during the module load, without trapping subsequent navigation.
			opener.focus( { preventScroll: true } );
			if ( !valid( opener ) ) { return; }
			status = makeStatus( opener );
			const intent = pending = { activation: activate, opener, clearStatus, busy: opener.getAttribute( 'aria-busy' ),
				session: viewer?._sessionToken || 0, current: () => valid( opener ) };
			opener.setAttribute( 'aria-busy', 'true' );
			announce( 'layers-lightbox-loading' );
			document.addEventListener( 'keydown', escape, true );
			window.addEventListener( 'pagehide', cancel );
			if ( typeof MutationObserver === 'function' ) {
				intent.observer = new MutationObserver( () => { if ( pending === intent && !current( intent ) ) { cancel(); } } );
				intent.observer.observe( document, { childList: true, subtree: true, attributes: true,
					attributeFilter: [ 'href', 'src', 'srcset', 'sizes', 'class', 'data-layers-binding', 'data-layers-revision',
						'data-layers-pdf-anchor', 'data-layers-pdf-revision', 'data-layers-pdf-page', 'data-layers-creation' ] } );
			}
			load().then( () => {
				if ( pending !== intent ) { return; }
				if ( !current( intent ) ) { cancel(); return; }
				const ready = lightbox();
				stop( !ready );
				if ( ready ) {
					openReady( ready, opener );
				} else {
					fail( opener );
				}
			}, () => {
				if ( pending !== intent ) { return; }
				if ( !current( intent ) ) { cancel(); return; }
				stop( true );
				fail( opener );
			} );
		}
		return { activate, dispose() {
			disposed = true;
			if ( pending?.activation === activate ) { cancel(); }
			clearStatus();
		} };
	}

	window.Layers = window.Layers || {};
	window.Layers.Viewer = window.Layers.Viewer || {};
	const api = { create, occurrence };
	window.Layers.Viewer.PageOwnedViewerIntent = api;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = api; }
}() );
