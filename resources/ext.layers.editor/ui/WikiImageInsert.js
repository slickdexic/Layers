/** Insert a readable local upload in a page-owned layer set without copying the image bytes. */
( function () {
	'use strict';

	function enabled( editor ) {
		const owner = editor.config?.pageOwned;
		return owner && !owner.readOnly && mw.config.get( 'wgLayersWikiImages' ) === true;
	}

	function ready( editor ) {
		const cm = editor.canvasManager;
		const status = editor.apiManager?.pageOwnedBridge?.session.getStatus();
		return enabled( editor ) && cm?.canvas && !editor.isDestroyed && !editor.pendingPdfPage &&
			!editor._savePromise && !cm.interactionController?.shouldBlockInteraction() &&
			( !status || ( !status.readOnly && status.phase === 'ready' ) );
	}

	function source( { pageId, timestamp, sha1 } ) {
		return mw.util.wikiScript( 'api' ) + '?' + new URLSearchParams( {
			action: 'layerswikiimage', format: 'json', pageid: pageId, timestamp, sha1
		} );
	}

	async function search( api, query, signal ) {
		const request = api.get( { action: 'layerswikiimage', search: query, formatversion: 2 } );
		const stop = () => request.abort?.();
		signal.addEventListener( 'abort', stop );
		try {
			const { items } = ( await request ).layerswikiimage;
			return items.filter( item => Number.isSafeInteger( item.pageId ) && item.pageId > 0 &&
				item.pageId <= 2147483647 && typeof item.timestamp === 'string' && /^\d{14}$/.test( item.timestamp ) &&
				typeof item.sha1 === 'string' && /^[0-9a-z]{31}$/.test( item.sha1 ) );
		} finally {
			signal.removeEventListener( 'abort', stop );
		}
	}

	// Fit within the visible part of the canvas, including zoomed or panned views.
	function position( cm, originalWidth, originalHeight ) {
		const canvas = cm.canvas.getBoundingClientRect(), view = cm.container.getBoundingClientRect();
		const start = cm.getMousePointFromClient( Math.max( canvas.left, view.left, 0 ), Math.max( canvas.top, view.top, 0 ) );
		const end = cm.getMousePointFromClient( Math.min( canvas.right, view.right, window.innerWidth ),
			Math.min( canvas.bottom, view.bottom, window.innerHeight ) );
		const ratio = Math.min( 1, ( end.x - start.x ) * 0.8 / originalWidth, ( end.y - start.y ) * 0.8 / originalHeight );
		if ( !( ratio > 0 ) ) { return null; }
		const width = Math.max( 1, originalWidth * ratio ), height = Math.max( 1, originalHeight * ratio );
		return { x: ( start.x + end.x - width ) / 2, y: ( start.y + end.y - height ) / 2, width, height };
	}

	async function insert( toolbar, current, item, signal ) {
		if ( !current() || signal.aborted ) { return false; }
		// Fetch the selected version again, even if the browser already has a thumbnail.
		const response = await fetch( source( item ), {
			signal, cache: 'no-store', mode: 'same-origin', redirect: 'error'
		} );
		if ( response.status !== 200 ) { return false; }
		const blob = await response.blob();
		if ( signal.aborted || ![ 'image/jpeg', 'image/png' ].includes( blob.type.split( ';' )[ 0 ].trim().toLowerCase() ) ) { return false; }
		const url = URL.createObjectURL( blob );
		let img;
		try {
			img = await toolbar.loadImage( url );
		} finally {
			URL.revokeObjectURL( url );
		}
		if ( signal.aborted || !current() ) { return false; }
		const { naturalWidth: originalWidth, naturalHeight: originalHeight } = img;
		if ( !( originalWidth > 0 && originalHeight > 0 ) || Math.max( originalWidth, originalHeight ) > 16384 ) {
			return false;
		}
		const { editor } = toolbar;
		const bounds = position( editor.canvasManager, originalWidth, originalHeight );
		if ( !bounds ) { return false; }
		const { pageId, timestamp, sha1 } = item;
		const wikiImage = { pageId, timestamp, sha1 };
		window.Layers.WikiImages.prime( wikiImage, img );
		editor.addLayer( { type: 'image', wikiImage, ...bounds, originalWidth, originalHeight,
			opacity: 1, rotation: 0, visible: true, locked: false, preserveAspectRatio: true } );
		editor.canvasManager.redraw();
		return true;
	}

	function attach( toolbar, group ) {
		const { editor } = toolbar;
		if ( !enabled( editor ) ) { return; }
		const button = document.createElement( 'button' );
		button.className = 'toolbar-button layers-insert-wiki-image';
		button.type = 'button';
		button.textContent = button.title = mw.msg( 'layers-wiki-image-title' );
		button.setAttribute( 'aria-haspopup', 'dialog' );
		group.append( button );
		let picker;
		toolbar.addListener( button, 'click', () => {
			if ( !ready( editor ) || picker?.dialog ) { return; }
			const { api, pageOwnedBridge } = editor.apiManager;
			const { page, canvasManager } = editor;
			const current = () => ready( editor ) && editor.apiManager.pageOwnedBridge === pageOwnedBridge &&
				editor.page === page && editor.canvasManager === canvasManager;
			picker = new window.Layers.UI.WikiImagePicker( {
				search: ( query, signal ) => search( api, query, signal ),
				thumbnail: item => source( item ) + '&thumb=1',
				onInsert: ( item, signal ) => insert( toolbar, current, item, signal )
			} );
			picker.open();
		} );
		toolbar.registerDialogCleanup( () => picker?.destroy() );
	}

	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.WikiImageInsert = { attach };
}() );
