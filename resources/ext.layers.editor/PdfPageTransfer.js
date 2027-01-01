/** One PDF selection transfer, represented on both page timelines. */
( function () {
	'use strict';
	const Pdf = typeof module !== 'undefined' && module.require ?
		module.require( './PageOwnedPdfWorkingSet.js' ) : window.Layers.Editor.PageOwnedPdfWorkingSet;

	const msg = ( key, ...args ) => mw.msg( 'layers-pdf-transfer-' + key, ...args );
	const fail = () => window.Layers.SelectionTransfer.refuse( 'layers-pdf-transfer-refused' );
	const pending = new WeakSet();
	const equal = ( a, b ) => window.Layers.SelectionTransfer.equal( a, b );
	const check = value => window.Layers.SelectionTransfer.check( value );
	const different = ( a, b ) => a.width !== b.width || a.height !== b.height;

	function owner( editor ) {
		const api = editor?.apiManager;
		return api?.pageOwnedCreation && !api.pageOwnedCreation.transferred ?
			api.pageOwnedCreation : api?.pageOwnedBridge?.pdfCoordinator;
	}

	function ready( editor ) {
		const api = editor.apiManager;
		const host = owner( editor );
		return !!host && !editor.isDestroyed && !editor._savePromise && !editor.config?.pageOwned?.readOnly &&
			!api.pageOwnedDrafts?.checking && !api.pageOwnedDrafts?.saving && !host.turnPending &&
			!api.pageOwnedRecoveryActions?.pdfBusy && !editor.historyManager.batchMode &&
			!editor.canvasManager.inlineTextEditor?.isEditing && !pending.has( editor );
	}

	// All members use the same translation. Rotation, dimensions and local tail offsets stay intact.
	function place( cm, layers, from, to ) {
		if ( !different( from, to ) ) { return; }
		const boxes = layers.filter( l => l.type !== 'group' ).map( l => cm.getLayerBounds( l ) );
		if ( !boxes.length ) { return; }
		function delta( start, end, size ) {
			const min = Math.min( ...boxes.map( b => b[ start ] ) );
			const max = Math.max( ...boxes.map( b => b[ end ] ) );
			check( Number.isFinite( min ) && Number.isFinite( max ) && max - min <= to[ size ] );
			const shift = ( min + max ) / 2 * ( to[ size ] / from[ size ] - 1 );
			return Math.max( -min, Math.min( shift, to[ size ] - max ) );
		}
		const dx = delta( 'left', 'right', 'width' ), dy = delta( 'top', 'bottom', 'height' );
		for ( const layer of layers ) { window.Layers.SelectionTransfer.offset( layer, dx, dy ); }
	}

	function append( timeline, surface, layers, marker ) {
		const index = timeline.historyIndex;
		timeline.history.length = index + 1;
		if ( timeline.lastSaveHistoryIndex > index ) { timeline.lastSaveHistoryIndex = -1; }
		timeline.history.push( { ...Pdf.entry( Pdf.edit( surface, { canvas: surface.canvas, layers } ),
			msg( marker.move ? 'move' : 'copy' ) ), pdfTransfer: marker } );
		if ( timeline.history.length > timeline.maxHistorySteps ) {
			timeline.history.shift();
			timeline.lastSaveHistoryIndex = Math.max( -1, timeline.lastSaveHistoryIndex - 1 );
		}
		timeline.historyIndex = timeline.history.length - 1;
	}

	const entry = timeline => timeline.history[ timeline.historyIndex ];
	const crossing = ( timeline, step ) => timeline?.history[ timeline.historyIndex + ( step > 0 ? 1 : 0 ) ]?.pdfTransfer;

	// Work exclusively on detached page data. No editor state changes during either access check.
	async function prepare( editor, action, here, peer, local, other ) {
		const transfer = window.Layers.SelectionTransfer;
		check( Pdf.matches( entry( local ), here, equal ) && Pdf.matches( entry( other ), peer, equal ) );
		let marker = action.marker;
		if ( action.step ) {
			for ( const timeline of [ local, other ] ) {
				check( equal( crossing( timeline, action.step ), marker ) );
				timeline.historyIndex += action.step;
				check( entry( timeline ) );
			}
		} else {
			check( equal( action.layers, here.layers ) && !different( action.canvas, peer.canvas ) );
			const selected = transfer.select( here.layers, action.ids, action.move ? 'cut' : 'copy' );
			check( selected.length && action.ids.every( id => selected.some( l => l.id === id ) ) );
			place( editor.canvasManager, selected, here.canvas, peer.canvas );
			const fresh = transfer.insert( peer.layers, selected, () => editor.apiManager.generateLayerId(), 'import' );
			check( !fresh.copies.some( l => here.layers.some( old => l.id === old.id ) ) );
			marker = { id: fresh.roots[ 0 ], from: editor.page, to: action.peer, move: action.move,
				before: action.ids, after: fresh.roots };
			append( local, here, action.move ? transfer.remove( here.layers, selected ) : here.layers, marker );
			append( other, peer, fresh.next, marker );
		}
		const next = entry( local ).layers, nextPeer = entry( other ).layers;
		for ( const layers of [ next, nextPeer ] ) { transfer.fit( layers ); }
		const all = next.concat( nextPeer );
		if ( all.some( l => l.wikiImage ) ) {
			const images = window.Layers.WikiImages;
			check( await images.prepare( { saved: [] }, { layers: all }, undefined, true ) );
			await images.verify( null, all );
		}
		const selected = action.step < 0 ? marker.before : marker.after;
		const stay = action.display === editor.page;
		check( Array.isArray( selected ) && selected.every( id => ( stay ? next : nextPeer ).some( l => l.id === id ) ) );
		return { local, other, next, nextPeer, selected, stay };
	}

	async function plan( ...args ) {
		try {
			return await prepare( ...args );
		} catch ( error ) {
			throw Object.assign( new Error( 'Invalid PDF transfer' ), { transferRefused: true, cause: error } );
		}
	}

	async function run( editor, action ) {
		if ( !ready( editor ) ) { return false; }
		pending.add( editor );
		try {
			const success = await owner( editor ).turn( action.peer, action );
			if ( success && !action.step ) {
				editor.layerPanel.announceToScreenReader( msg( action.move ? 'moved' : 'copied', action.count, action.peer ) );
			}
			return success;
		} finally {
			pending.delete( editor );
		}
	}

	// A crossed marker must be at the same boundary on the other page. Never roll back later edits.
	function step( history, direction, execute ) {
		const editor = history.editor;
		if ( !editor || !history.history ) { return null; }
		const marker = crossing( history, direction );
		if ( !marker ) { return null; }
		if ( !Number.isInteger( marker.from ) || !Number.isInteger( marker.to ) || marker.from === marker.to ||
			![ marker.from, marker.to ].includes( editor.page ) ) { return false; }
		const host = owner( editor );
		const peer = editor.page === marker.from ? marker.to : marker.from;
		const other = host?.transferTimeline?.( peer );
		if ( !other || !equal( marker, crossing( other, direction ) ) ||
			!other.history[ other.historyIndex + direction ] || !history.history[ history.historyIndex + direction ] ) {
			return false;
		}
		return execute ? run( editor, { peer, step: direction, marker,
			display: direction < 0 ? marker.from : marker.to } ) : true;
	}

	function open( editor, ids, move, opener ) {
		const host = owner( editor );
		if ( !ready( editor ) ) { return; }
		const page = editor.page;
		const layers = JSON.parse( JSON.stringify( editor.layers ) );
		let count;
		try {
			count = window.Layers.SelectionTransfer.select( layers, ids, move ? 'cut' : 'copy' ).length;
			check( count );
		} catch ( error ) { fail(); return; }
		const node = ( tag, text = '' ) => {
			const el = document.createElement( tag );
			el.textContent = text;
			return el;
		};
		const dialog = node( 'dialog' );
		dialog.className = 'layers-field-picker layers-pdf-transfer';
		const title = msg( move ? 'move-title' : 'copy-title' );
		dialog.setAttribute( 'aria-label', title );
		const label = node( 'label', msg( 'destination' ) ), list = node( 'select' );
		list.size = Math.max( 2, Math.min( 6, editor.pageCount - 1 ) );
		for ( let i = 1; i <= editor.pageCount; i++ ) {
			if ( i !== page ) { list.add( new Option( mw.msg( 'layers-transfer-page', i ), String( i ) ) ); }
		}
		list.selectedIndex = -1;
		label.append( list );
		const status = node( 'div' ), footer = node( 'footer' );
		status.setAttribute( 'role', 'status' );
		const cancel = node( 'button', mw.msg( 'layers-cancel' ) ), submit = node( 'button', msg( move ? 'move' : 'copy' ) );
		submit.disabled = true;
		footer.append( cancel, submit );
		dialog.append( node( 'h2', title ), node( 'p', msg( 'from', page, count ) ), label, status, footer );
		let request = 0, canvas;
		list.onchange = async () => {
			const token = ++request;
			submit.disabled = true;
			status.textContent = '';
			try {
				const info = await host.inspectTransferPage( Number( list.value ) );
				if ( !dialog.open || token !== request ) { return; }
				canvas = info.canvas;
				const cm = editor.canvasManager;
				if ( different( canvas, cm.canvas ) ) { status.textContent = msg( 'size' ); }
				submit.disabled = false;
			} catch ( error ) {
				if ( dialog.open && token === request ) { status.textContent = msg( 'refused' ); }
			}
		};
		cancel.onclick = () => dialog.close();
		dialog.onclose = () => {
			dialog.remove();
			if ( !dialog.returnValue ) { opener?.focus(); }
		};
		submit.onclick = () => {
			if ( submit.disabled || !list.value ) { return; }
			dialog.close( 'ok' );
			if ( editor.page !== page || owner( editor ) !== host || !equal( layers, editor.layers ) ) { fail(); return; }
			const peer = Number( list.value );
			run( editor, { peer, display: peer, ids, layers, move, canvas, count } );
		};
		document.body.append( dialog );
		dialog.showModal();
		list.focus();
	}

	function available( editor ) {
		return !!owner( editor )?.inspectTransferPage && editor.pageCount > 1;
	}

	function menu( editor, ids, add, opener ) {
		if ( !available( editor ) || !ids.length ) { return; }
		for ( const move of [ false, true ] ) {
			add( msg( move ? 'move-menu' : 'copy-menu' ), null, () => open( editor, ids.slice(), move, opener ), !ready( editor ) );
		}
	}
	window.Layers.Editor.PdfPageTransfer = { plan, step, menu, fail, available };
}() );
