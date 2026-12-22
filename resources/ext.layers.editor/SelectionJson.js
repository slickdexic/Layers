/** Selected-layer JSON uses the ordinary layer array format and never replaces a set. */
( function () {
	'use strict';

	const transfer = window.Layers.SelectionTransfer;
	const check = transfer.check;

	function target( editor ) {
		const { canvasManager, page, stateManager, apiManager, config } = editor;
		const bridge = apiManager?.pageOwnedBridge;
		const version = stateManager.getLayersVersion();
		const name = () => bridge?.getName?.() || stateManager.get( 'currentSetName' ) || config.initialSetName;
		const label = name();
		const destination = [ config.pageOwned?.owner?.replace( /_/g, ' ' ) || editor.filename, label,
			editor.pageCount > 1 ? mw.msg( 'layers-transfer-page', page ) : '' ].filter( Boolean ).join( ' — ' );
		function current() {
			const status = bridge?.session.getStatus();
			check( !editor.isDestroyed && editor.canvasManager === canvasManager && !editor.pendingPdfPage &&
				!editor._savePromise && !editor.layerSetManager?._activeSwitch && !config.pageOwned?.readOnly &&
				!canvasManager.interactionController?.shouldBlockInteraction() && editor.page === page &&
				editor.apiManager?.pageOwnedBridge === bridge && editor.stateManager === stateManager &&
				stateManager.getLayersVersion() === version && name() === label &&
				( !status || ( status.phase === 'ready' && !status.readOnly ) ) );
		}
		current();
		return { current, destination };
	}

	function checkPin( editor, layer ) {
		const pin = layer.wikiImage;
		check( layer.type === 'image' && !Object.hasOwn( layer, 'src' ) && editor.config.pageOwned &&
			mw.config.get( 'wgLayersWikiImages' ) === true && pin && Object.keys( pin ).length === 3 &&
			Number.isSafeInteger( pin.pageId ) && pin.pageId > 0 && pin.pageId <= 2147483647 &&
			typeof pin.timestamp === 'string' && /^\d{14}$/.test( pin.timestamp ) &&
			typeof pin.sha1 === 'string' && /^[0-9a-z]{31}$/.test( pin.sha1 ) );
	}

	async function exportSelection( editor ) {
		try {
			const { current } = target( editor );
			const ids = editor.canvasManager.getSelectedLayerIds().slice();
			const layers = transfer.select( editor.layers, ids, 'copy' );
			check( layers.length );
			for ( const layer of layers ) {
				checkFields( layer );
				if ( layer.wikiImage ) {
					checkPin( editor, layer );
				}
			}
			if ( layers.some( l => l.wikiImage ) ) {
				await window.Layers.WikiImages.verify( null, layers );
			}
			current();
			check( JSON.stringify( editor.canvasManager.getSelectedLayerIds() ) === JSON.stringify( ids ) );
			transfer.fit( layers );
			editor.toolbar.importExportManager.triggerDownload( JSON.stringify( layers ),
				'layers-selection.json', 'application/json' );
		} catch ( error ) {
			transfer.refuse();
		}
	}

	// The general validator accepts incomplete shapes while drawing. A file must be complete.
	function complete( layer ) {
		const numbers = ( ...keys ) => keys.every( key => Number.isFinite( layer[ key ] ) );
		const box = numbers( 'width', 'height' );
		switch ( layer.type ) {
			case 'rectangle':
			case 'image':
				return box;
			case 'ellipse':
				return box || numbers( 'radiusX', 'radiusY' );
			case 'circle':
				return numbers( 'radius' );
			case 'line':
			case 'arrow':
			case 'dimension':
				return numbers( 'x1', 'y1', 'x2', 'y2' );
			case 'angleDimension':
				return numbers( 'ax', 'ay', 'bx', 'by', 'cx', 'cy' );
			case 'polygon':
				return ( Array.isArray( layer.points ) && layer.points.length >= 3 ) ||
					numbers( 'radius', 'sides' );
			case 'star':
				return ( layer.outerRadius || layer.radius ) > 0;
			case 'path':
				return Array.isArray( layer.points ) && layer.points.length >= 2;
			case 'group':
				return !Object.hasOwn( layer, 'link' );
			case 'text':
				return typeof layer.text === 'string' && layer.text.trim();
			case 'customShape':
				return layer.shapeId || layer.shapeData || layer.svg || layer.path || layer.paths;
			default:
				return true;
		}
	}

	function checkFields( layer ) {
		check( !layer.pageFieldText );
		if ( layer.richText ) {
			check( Array.isArray( layer.richText ) && layer.richText.every( run =>
				typeof run?.text === 'string' && ( !Object.hasOwn( run, 'fieldRef' ) ||
					( run.text === '\uFFFC' && typeof run.fieldRef === 'string' && /^v1:[a-f0-9]{64}$/.test( run.fieldRef ) ) ) ) );
			if ( layer.richText.some( run => run.fieldRef ) ) {
				check( layer.text === layer.richText.map( run => run.text ).join( '' ) );
			}
		}
	}

	// Reject malformed input instead of substituting a rectangle or guessing a parent.
	function parse( editor, text ) {
		const layers = JSON.parse( text, ( key, value ) => {
			check( ![ '__proto__', 'constructor', 'prototype' ].includes( key ) );
			return value;
		} );
		check( Array.isArray( layers ) && layers.length );
		transfer.fit( layers );
		const validator = new window.Layers.Validation.LayersValidator();
		check( validator.validateLayers( layers, mw.config.get( 'wgLayersMaxLayerCount' ) ).isValid );
		for ( const layer of layers ) {
			check( complete( layer ) && ( layer.type === 'group' || !Object.hasOwn( layer, 'children' ) ) );
			if ( Object.hasOwn( layer, 'wikiImage' ) ) {
				checkPin( editor, layer );
			} else if ( layer.type === 'image' ) {
				check( typeof layer.src === 'string' && layer.src.length <= ( mw.config.get( 'wgLayersMaxImageBytes' ) || 1048576 ) &&
					/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test( layer.src ) );
			} else {
				check( !Object.hasOwn( layer, 'src' ) );
			}
			checkFields( layer );
			// Match ApiLayersSave and LayerLinkTargets before changing a legacy set.
			if ( !editor.config.pageOwned ) {
				check( !Object.hasOwn( layer, 'link' ) &&
					!layer.richText?.some( run => run.style && Object.hasOwn( run.style, 'link' ) ) );
			}
		}
		return layers;
	}

	async function loadImages( layers, current ) {
		for ( const layer of layers ) {
			if ( layer.src ) {
				const image = new Image();
				image.src = layer.src;
				await image.decode();
				current();
			}
		}
		if ( layers.some( l => l.wikiImage ) ) {
			const images = window.Layers.WikiImages;
			check( await images.prepare( { saved: [] }, { layers }, undefined, true ) );
			current();
			return images;
		}
	}

	async function add( editor, file, where ) {
		try {
			const { current, destination } = where || target( editor );
			check( file.size <= ( mw.config.get( 'wgLayersMaxBytes' ) || 2097152 ) );
			const text = await file.text();
			current();
			const layers = parse( editor, text );
			const clipboard = editor.canvasManager.clipboardController;
			const plan = transfer.insert( editor.layers, layers, () => clipboard.generateLayerId( editor ), 'import' );
			const confirmed = await editor.toolbar.importExportManager.showConfirmDialog( {
				title: mw.msg( 'layers-transfer-import' ),
				message: mw.msg( 'layers-transfer-confirm', layers.length, destination ),
				confirmText: mw.msg( 'layers-transfer-add' )
			} );
			if ( !confirmed ) {
				return;
			}
			current();
			const images = await loadImages( plan.copies, current );
			if ( images ) { await images.verify( null, plan.copies ); }
			current();
			clipboard.commit( plan.next, plan.roots );
		} catch ( error ) {
			transfer.refuse( 'layers-transfer-invalid' );
		}
	}

	function choose( editor ) {
		try {
			const where = target( editor );
			const input = document.createElement( 'input' );
			input.type = 'file';
			input.accept = '.json,application/json';
			input.onchange = () => {
				if ( input.files[ 0 ] ) {
					add( editor, input.files[ 0 ], where );
				}
			};
			input.click();
		} catch ( error ) {
			transfer.refuse( 'layers-transfer-invalid' );
		}
	}

	function attach( toolbar, adjacent ) {
		const button = document.createElement( 'button' );
		button.type = 'button';
		button.className = 'toolbar-button layers-transfer-import';
		button.title = mw.msg( 'layers-transfer-import' );
		button.setAttribute( 'aria-label', button.title );
		button.setAttribute( 'aria-haspopup', 'dialog' );
		button.innerHTML = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 19V5h7l2 2h9v12z M12 10v6 M9 13h6"/></svg>';
		adjacent.after( button );
		toolbar.addListener( button, 'click', () => choose( toolbar.editor ) );
	}

	window.Layers.SelectionJson = { attach, choose, add, exportSelection, target, parse, loadImages };
}() );
