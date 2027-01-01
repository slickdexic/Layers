/** Accessible author actions that already share the editor's history and export paths. */
( function () {
	'use strict';

	const msg = ( key, ...params ) => mw.msg( key, ...params );
	const locked = layer => [ true, 1, '1', 'true' ].includes( layer?.locked );
	const pdfOwner = editor => window.Layers?.Editor?.PageOwnedPdfWorkingSet?.owner( editor );

	function button( label, primary = false ) {
		const item = document.createElement( 'button' );
		item.type = 'button';
		item.className = 'layers-btn ' + ( primary ? 'layers-btn-primary' : 'layers-btn-secondary' );
		item.textContent = label;
		return item;
	}

	function labelControl( body, label, control ) {
		const field = document.createElement( 'label' );
		field.className = 'layers-action-field';
		const text = document.createElement( 'span' );
		text.textContent = label;
		field.append( text, control );
		body.appendChild( field );
	}

	// Use the existing editor dialog lifecycle so editor destruction and focus
	// restoration remain consistent with all other dialogs.
	function form( editor, opener, title, confirmLabel, setup, apply ) {
		const manager = editor.dialogManager;
		const overlay = manager.createOverlay();
		const dialog = manager.createDialog( title );
		dialog.classList.add( 'layers-action-dialog' );
		dialog.setAttribute( 'role', 'dialog' );
		const heading = document.createElement( 'h3' );
		heading.textContent = title;
		dialog.appendChild( heading );
		const body = document.createElement( 'div' );
		body.className = 'layers-action-body';
		dialog.appendChild( body );
		const buttons = document.createElement( 'div' );
		buttons.className = 'layers-modal-buttons';
		const cancel = button( msg( 'layers-cancel' ) );
		const confirm = button( confirmLabel, true );
		buttons.append( cancel, confirm );
		dialog.appendChild( buttons );
		const initial = setup( body, confirm );
		const entry = manager.registerDialog( overlay, dialog );
		if ( opener?.isConnected ) { entry.previousFocus = opener; }
		const cleanup = manager.makeDialogCleanup( entry );
		cancel.addEventListener( 'click', cleanup );
		confirm.addEventListener( 'click', () => {
			if ( confirm.disabled ) { return; }
			cleanup();
			try { apply(); } catch ( error ) { window.Layers.SelectionTransfer.refuse(); }
		} );
		dialog.addEventListener( 'keydown', event => {
			if ( event.key === 'Escape' ) { event.preventDefault(); event.stopPropagation(); cleanup(); }
			if ( event.key !== 'Tab' ) { return; }
			const items = Array.from( dialog.querySelectorAll( 'button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]' ) )
				.filter( item => !item.hidden );
			if ( event.shiftKey && document.activeElement === items[ 0 ] ) {
				event.preventDefault(); items[ items.length - 1 ].focus();
			} else if ( !event.shiftKey && document.activeElement === items[ items.length - 1 ] ) {
				event.preventDefault(); items[ 0 ].focus();
			}
			event.stopPropagation();
		} );
		document.body.append( overlay, dialog );
		( initial || cancel ).focus();
	}

	function folderState( editor, id ) {
		const layers = editor.stateManager.get( 'layers' );
		const byId = window.Layers.SelectionTransfer.index( layers );
		const layer = byId.get( id );
		const manager = editor.groupManager;
		const chain = item => {
			const ancestors = [];
			for ( let current = item; current; current = byId.get( current.parentGroup ) ) { ancestors.unshift( current ); }
			return ancestors;
		};
		if ( !layer || !manager || chain( layer ).some( locked ) ||
			layers.some( item => locked( item ) && manager.isDescendantOf( item.id, id, layers ) ) ) {
			return { choices: [], removable: false };
		}
		const depth = layer.type === 'group' ? manager.getMaxChildDepth( layer, layers ) : 0;
		const choices = layers.filter( item => item.type === 'group' && item.id !== id && item.id !== layer.parentGroup &&
			!chain( item ).some( locked ) && !manager.isDescendantOf( item.id, id, layers ) &&
			manager.getLayerDepth( item, layers ) + 1 + depth <= manager.maxNestingDepth ).map( item => ( {
			id: item.id, name: chain( item ).map( ancestor => ancestor.name || msg( 'layers-type-folder' ) ).join( ' / ' )
		} ) );
		return { choices, removable: !!layer.parentGroup };
	}

	function applyFolder( editor, id, destination, current, opener ) {
		current();
		const state = folderState( editor, id );
		if ( destination ? !state.choices.some( item => item.id === destination ) : !state.removable ) {
			throw new Error( 'Folder destination unavailable' );
		}
		const store = editor.stateManager;
		const previous = store.get( 'layers' ), byId = window.Layers.SelectionTransfer.index( previous );
		const isWithin = ( layer, root ) => {
			for ( let member = layer; member; member = byId.get( member.parentGroup ) ) {
				if ( member.id === root ) { return true; }
			}
			return false;
		};
		// Keep the selected branch together in the flat layer list. Preserve
		// geometry and relative order within the branch and among other layers.
		let anchor = destination || byId.get( id ).parentGroup;
		if ( !destination ) {
			while ( byId.get( anchor ).parentGroup ) { anchor = byId.get( anchor ).parentGroup; }
		}
		const updated = previous.map( layer => {
			if ( layer.id === id ) {
				const moved = { ...layer };
				if ( destination ) { moved.parentGroup = destination; } else { delete moved.parentGroup; }
				return moved;
			}
			if ( layer.type === 'group' && ( layer.id === destination || layer.children.includes( id ) ) ) {
				const children = layer.children.filter( child => child !== id );
				if ( layer.id === destination ) { children.push( id ); }
				return { ...layer, children };
			}
			return layer;
		} );
		const branch = updated.filter( layer => isWithin( layer, id ) );
		const next = updated.filter( layer => !isWithin( layer, id ) );
		let insert = next.length;
		for ( let i = next.length - 1; i >= 0; i-- ) {
			if ( isWithin( next[ i ], anchor ) ) { insert = i + 1; break; }
		}
		next.splice( insert, 0, ...branch );
		window.Layers.SelectionTransfer.index( next );
		window.Layers.SelectionTransfer.fit( next );
		try {
			store.set( 'layers', next );
			editor.saveState( destination ? msg( 'layers-move-folder-dialog' ) : msg( 'layers-remove-from-folder' ) );
		} catch ( error ) {
			store.set( 'layers', previous );
			throw error;
		}
		editor.canvasManager?.renderLayers( next );
		editor.markDirty();
		const panel = editor.layerPanel;
		( panel?.layerListRenderer?.findLayerRow( id, true )?.querySelector( '.layer-grab-area' ) || opener )?.focus();
		panel?.announceToScreenReader( msg( destination ? 'layers-folder-move-complete' : 'layers-folder-remove-complete' ) );
	}

	function moveFolder( editor, id, opener ) {
		try {
			const { current } = window.Layers.SelectionJson.target( editor, true );
			const { choices } = folderState( editor, id );
			if ( !choices.length ) { throw new Error( 'No destination' ); }
			const select = document.createElement( 'select' );
			for ( const item of choices ) {
				const option = document.createElement( 'option' );
				option.value = item.id; option.textContent = item.name; select.appendChild( option );
			}
			form( editor, opener, msg( 'layers-move-folder-dialog' ), msg( 'layers-folder-move' ), body => {
				labelControl( body, msg( 'layers-folder-destination' ), select );
				const path = document.createElement( 'p' );
				path.className = 'layers-folder-path-preview';
				path.setAttribute( 'aria-hidden', 'true' );
				const refresh = () => { path.textContent = choices.find( item => item.id === select.value )?.name || ''; };
				select.addEventListener( 'change', refresh );
				refresh(); body.appendChild( path );
				return select;
			}, () => applyFolder( editor, id, select.value, current, opener ) );
		} catch ( error ) { window.Layers.SelectionTransfer.refuse(); }
	}

	function folderMenu( editor, selected, add, opener ) {
		if ( selected.length !== 1 || !editor.groupManager || !editor.dialogManager ) { return; }
		const id = selected[ 0 ];
		let state;
		try { state = folderState( editor, id ); } catch ( error ) { return; }
		add( msg( 'layers-move-folder-dialog' ), null, () => moveFolder( editor, id, opener ), !state.choices.length );
		if ( state.removable ) {
			add( msg( 'layers-remove-from-folder' ), null, () => {
				try {
					const { current } = window.Layers.SelectionJson.target( editor, true );
					applyFolder( editor, id, null, current, opener );
				} catch ( error ) { window.Layers.SelectionTransfer.refuse(); }
			} );
		}
	}

	function readingAvailable( editor ) {
		const api = editor?.apiManager, bridge = api?.pageOwnedBridge;
		const pdf = pdfOwner( editor );
		if ( pdf ) {
			return !editor.config?.pageOwned?.readOnly && !!editor.historyManager?.hasPdfSurfaceHistory?.() && !!pdf.canEditReadingOrder?.() &&
				( bridge?.pdfCoordinator === pdf ? !!api.pageOwnedDrafts?.ready && !api.pageOwnedDrafts.disposed &&
					!api.pageOwnedDrafts.saving && !api.pageOwnedDrafts.checking : !!api.pageOwnedCreation?.canImport?.() );
		}
		return !!( bridge?.loaded && !bridge.disposed && !bridge.pdfCoordinator && api.pageOwnedDrafts?.ready &&
			!api.pageOwnedDrafts.disposed && editor.historyManager?.hasWorkingCopyHistory?.( bridge ) &&
			!editor.config?.pageOwned?.readOnly );
	}

	function readingSurface( editor ) {
		const pdf = pdfOwner( editor );
		if ( pdf ) { return pdf.readingSurface(); }
		const draft = editor.apiManager.pageOwnedBridge.session.getDraft();
		return draft.snapshot.surfaces.find( surface => surface.id === draft.surfaceId );
	}

	function orderedText( layers, order, direction ) {
		const ranks = new Map( ( order || [] ).map( ( id, index ) => [ id, index ] ) );
		const rank = layer => ranks.get( layer.id ) ?? ranks.size;
		const sign = direction === 'rtl' ? -1 : 1;
		return layers.filter( layer => [ 'text', 'textbox', 'callout' ].includes( layer.type ) &&
			typeof layer.text === 'string' && layer.text.trim() ).sort( ( a, b ) =>
			rank( a ) - rank( b ) || ( a.y || 0 ) - ( b.y || 0 ) || sign * ( ( a.x || 0 ) - ( b.x || 0 ) ) );
	}

	function readingOrder( editor, opener ) {
		try {
			if ( !readingAvailable( editor ) ) { throw new Error( 'Reading order unavailable' ); }
			const { current } = window.Layers.SelectionJson.target( editor, true );
			const surface = readingSurface( editor );
			const original = surface.readingOrder || null;
			const canvas = editor.canvasManager.canvas;
			const direction = canvas.dir || getComputedStyle( canvas ).direction;
			const layers = editor.stateManager.get( 'layers' );
			let rows = orderedText( layers, original, direction );
			const textIds = new Set( rows.map( layer => layer.id ) );
			const retained = ( original || [] ).filter( id => !textIds.has( id ) );
			let automatic = original === null;
			let changed = false;
			const list = document.createElement( 'select' );
			list.size = 8;
			const earlier = button( msg( 'layers-reading-earlier' ) );
			const later = button( msg( 'layers-reading-later' ) );
			const reset = button( msg( 'layers-reading-automatic' ) );
			const status = document.createElement( 'p' );
			status.setAttribute( 'role', 'status' );
			const preview = document.createElement( 'div' );
			preview.className = 'layers-reading-preview';
			preview.setAttribute( 'role', 'region' );
			preview.setAttribute( 'aria-label', msg( 'layers-reading-selected-text' ) );
			preview.tabIndex = 0;
			const result = () => !changed ? original : automatic ? null : rows.map( layer => layer.id ).concat( retained );
			const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
			form( editor, opener, msg( 'layers-reading-order' ), msg( 'layers-reading-apply' ), ( body, confirm ) => {
				labelControl( body, msg( 'layers-reading-list' ), list );
				body.appendChild( preview );
				const controls = document.createElement( 'div' );
				controls.className = 'layers-reading-controls';
				controls.append( earlier, later, reset );
				body.append( controls, status );
				const refresh = () => {
					const selected = rows[ list.selectedIndex ];
					preview.textContent = selected?.name ? selected.name + '\n' + selected.text : selected?.text || '';
					preview.hidden = !preview.textContent;
					preview.scrollTop = 0;
					earlier.disabled = list.selectedIndex <= 0;
					later.disabled = list.selectedIndex < 0 || list.selectedIndex >= rows.length - 1;
					reset.disabled = automatic;
					confirm.disabled = same( result(), original );
					status.textContent = msg( automatic ? 'layers-reading-auto-status' : 'layers-reading-manual-status' );
				};
				const populate = ( selected = 0 ) => {
					list.replaceChildren();
					for ( const layer of rows ) {
						const option = document.createElement( 'option' );
						option.value = layer.id;
						option.textContent = layer.name ? layer.name + ' — ' + layer.text : layer.text;
						list.appendChild( option );
					}
					list.selectedIndex = selected;
					refresh();
				};
				const move = offset => {
					const index = list.selectedIndex, to = index + offset;
					if ( index < 0 || to < 0 || to >= rows.length ) { return; }
					[ rows[ index ], rows[ to ] ] = [ rows[ to ], rows[ index ] ];
					automatic = false;
					changed = true;
					populate( to );
					list.focus();
				};
				earlier.addEventListener( 'click', () => move( -1 ) );
				later.addEventListener( 'click', () => move( 1 ) );
				reset.addEventListener( 'click', () => {
					automatic = true;
					changed = true;
					rows = orderedText( layers, null, direction );
					populate();
					list.focus();
				} );
				list.addEventListener( 'change', refresh );
				populate();
				return list;
			}, () => {
				current();
				const latest = readingSurface( editor );
				if ( !readingAvailable( editor ) || latest.id !== surface.id || !same( latest.readingOrder || null, original ) ) {
					throw new Error( 'Reading order changed' );
				}
				editor.historyManager.recordReadingOrder( result() );
			} );
		} catch ( error ) { window.Layers.SelectionTransfer.refuse(); }
	}

	function imageSizes( width, height ) {
		return [ 0.5, 1, 2 ].map( scale => {
			const w = Math.round( width * scale ), h = Math.round( height * scale );
			return { scale, width: w, height: h, allowed: w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 4096 * 4096 };
		} );
	}

	function jpeg( editor, opener ) {
		try {
			const { current } = window.Layers.SelectionJson.target( editor, true );
			const store = editor.stateManager, canvas = editor.canvasManager.canvas;
			const sizes = imageSizes( store.get( 'baseWidth' ) || canvas.width, store.get( 'baseHeight' ) || canvas.height );
			const quality = document.createElement( 'input' );
			quality.type = 'number'; quality.min = '1'; quality.max = '100'; quality.step = '1'; quality.value = '92';
			const size = document.createElement( 'select' );
			for ( const item of sizes ) {
				const option = document.createElement( 'option' );
				option.value = String( item.scale ); option.textContent = msg( 'layers-jpeg-size-option', item.scale * 100 );
				option.disabled = !item.allowed; size.appendChild( option );
			}
			size.value = String( sizes.find( item => item.scale === 1 && item.allowed )?.scale || sizes.find( item => item.allowed )?.scale || '' );
			form( editor, opener, msg( 'layers-export-jpeg' ), msg( 'layers-download-jpeg' ), ( body, confirm ) => {
				labelControl( body, msg( 'layers-jpeg-quality' ), quality );
				labelControl( body, msg( 'layers-jpeg-size' ), size );
				const dimensions = document.createElement( 'p' ); dimensions.setAttribute( 'role', 'status' );
				const note = document.createElement( 'p' ); note.textContent = msg( 'layers-jpeg-background' );
				body.append( dimensions, note );
				const refresh = () => {
					const item = sizes.find( entry => entry.scale === Number( size.value ) && entry.allowed );
					dimensions.textContent = item ? msg( 'layers-jpeg-dimensions', item.width, item.height ) : msg( 'layers-jpeg-size-unavailable' );
					confirm.disabled = !item || !quality.value || !quality.validity.valid;
				};
				quality.addEventListener( 'input', refresh ); size.addEventListener( 'change', refresh ); refresh();
				return quality;
			}, () => {
				current();
				if ( !sizes.some( item => item.allowed && item.scale === Number( size.value ) ) || !quality.validity.valid || !quality.value ) {
					throw new Error( 'Invalid JPEG settings' );
				}
				editor.apiManager.downloadAsImage( { format: 'jpeg', scale: Number( size.value ), quality: Number( quality.value ) / 100 } );
			} );
		} catch ( error ) { window.Layers.SelectionTransfer.refuse( 'layers-editor-action-changed' ); }
	}

	function attachJpeg( toolbar, adjacent ) {
		const item = document.createElement( 'button' );
		item.type = 'button'; item.className = 'toolbar-button layers-export-jpeg';
		item.title = msg( 'layers-export-jpeg' ); item.setAttribute( 'aria-label', item.title );
		item.setAttribute( 'aria-haspopup', 'dialog' );
		item.textContent = 'JPEG';
		adjacent.after( item );
		toolbar.addListener( item, 'click', () => jpeg( toolbar.editor, item ) );
	}

	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.EditorActionDialogs = { folderState, folderMenu, readingAvailable, readingOrder, orderedText, jpeg, attachJpeg, imageSizes };
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = window.Layers.UI.EditorActionDialogs; }
}() );
