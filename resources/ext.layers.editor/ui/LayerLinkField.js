/**
 * Optional link property for one editable page-owned layer.
 * Targets remain literal draft text until the wiki validates them on Save.
 */
( function () {
	'use strict';

	const types = new Set( [
		'text', 'textbox', 'callout', 'image', 'arrow', 'rectangle', 'circle', 'ellipse',
		'polygon', 'star', 'line', 'path', 'customShape', 'marker', 'dimension', 'angleDimension'
	] );

	function isClosed( layer ) {
		return [ 'rectangle', 'circle', 'ellipse', 'polygon', 'star' ].includes( layer.type ) ||
			( layer.type === 'path' && layer.freeform );
	}

	// Preserve literal values. Clear dependent options as part of the same history entry.
	function updateLayerLink( layer, literal, reset ) {
		for ( const key of [ 'link', 'hoverText' ] ) {
			if ( Object.hasOwn( literal, key ) && typeof literal[ key ] === 'string' ) {
				if ( literal[ key ].trim() ) {
					layer[ key ] = literal[ key ];
				} else {
					delete layer[ key ];
				}
			}
		}
		if ( !layer.link && !isClosed( layer ) ) { delete layer.hoverText; }
		const empty = !layer.link && !layer.hoverText;
		if ( !layer.hoverOnly || empty ) { delete layer.hoverOnly; }
		if ( !layer.revealOnHover || reset || empty ) { delete layer.revealOnHover; }
		if ( reset || empty ) {
			delete layer.hoverOpacity;
			delete layer.hoverFillOpacity;
			delete layer.hoverStrokeOpacity;
		}
	}

	function addLinkField( { layer, editor }, form, msg ) {
		const config = editor.config;
		if ( !config?.pageOwned || !types.has( layer.type ) ) { return; }
		const manager = editor.apiManager;
		const bridge = manager?.pageOwnedBridge;
		const editable = item => {
			const ids = editor.stateManager?.get( 'selectedLayerIds' );
			return item && ids?.length === 1 && ids[ 0 ] === layer.id &&
				!item.locked && !editor.isLayerEffectivelyLocked?.( item );
		};
		// Read-only is fixed for a session. Avoid comparing full snapshots on every keystroke.
		if ( !editable( layer ) || config.pageOwned.readOnly || bridge?.session?.getStatus()?.readOnly ) {
			return;
		}

		const row = document.createElement( 'div' );
		row.className = 'property-field property-field--wide layers-prop-link';
		const label = document.createElement( 'label' );
		const input = document.createElement( 'input' );
		const help = document.createElement( 'small' );
		input.type = 'text';
		input.id = 'layer-prop-link-' + layer.id;
		input.dataset.prop = 'link';
		input.value = layer.link || '';
		input.autocomplete = 'off';
		input.spellcheck = false;
		label.htmlFor = input.id;
		label.textContent = msg( 'layers-prop-link', 'Link' );
		help.id = input.id + '-help';
		help.className = 'layers-prop-link-help';
		help.textContent = msg( 'layers-prop-link-help', 'Enter a wiki page, section or web address. Leave blank to remove the link.' );
		input.setAttribute( 'aria-describedby', help.id );
		const current = () => {
			// A PDF's first Save installs the saved bridge on the existing editor.
			const active = manager?.pageOwnedBridge;
			const transferred = !bridge && active && manager.pageOwnedCreation?.savedBridge === active;
			if ( config !== editor.config || manager !== editor.apiManager || editor.isDestroyed || editor._closeCompleted ||
				( bridge !== active && !transferred ) || active?.disposed ||
				( editor.layerPanel?.propertiesPanel && !editor.layerPanel.propertiesPanel.contains( input ) ) ) {
				return null;
			}
			const live = editor.getLayerById( layer.id );
			return editable( live ) && live.type === layer.type ? live : null;
		};
		row.append( label, input, help );
		form.append( row );
		const closed = isClosed( layer );
		const picture = layer.type === 'image' || layer.type === 'customShape';
		const note = document.createElement( 'input' );
		note.type = 'text';
		note.dataset.prop = 'hoverText';
		note.id = input.id + '-note';
		note.value = layer.hoverText || '';
		const caption = document.createElement( 'label' );
		caption.htmlFor = note.id;
		caption.textContent = msg( 'layers-prop-hover-text', 'Hover text' );
		row.append( caption, note );

		let toggle;
		const panel = document.createElement( 'details' );
		const summary = document.createElement( 'summary' );
		summary.textContent = msg( 'layers-prop-hover-focus', 'Hover and focus' );
		panel.append( summary );
		if ( closed || picture ) {
			toggle = document.createElement( 'input' );
			toggle.type = 'checkbox';
			toggle.dataset.prop = closed ? 'hoverOnly' : 'revealOnHover';
			toggle.checked = !!layer[ toggle.dataset.prop ];
			const option = document.createElement( 'label' );
			option.append( toggle, ' ', closed ?
				msg( 'layers-prop-hover-only', 'Highlight only on hover or focus' ) :
				msg( 'layers-prop-hover-reveal', 'Show only on hover or focus' ) );
			if ( closed ) {
				const hint = document.createElement( 'small' );
				hint.className = help.className;
				hint.id = note.id + '-help';
				hint.textContent = msg( 'layers-prop-hover-help', 'Hide this shape on the page until someone points to it or focuses it.' );
				toggle.setAttribute( 'aria-describedby', hint.id );
				row.append( option, hint );
			} else {
				panel.append( option );
			}
		}

		const sliders = [];
		const reset = document.createElement( 'button' );
		const refresh = ( live = current() ) => {
			if ( !live ) { return; }
			const enabled = !!live.link || ( closed && !!live.hoverText );
			if ( !closed ) {
				note.disabled = !enabled;
				if ( !enabled ) { note.value = ''; }
			}
			if ( toggle ) {
				toggle.disabled = !enabled;
				toggle.checked = !!live[ toggle.dataset.prop ];
			}
			panel.hidden = !enabled || !!live.hoverOnly;
			reset.disabled = !live.revealOnHover;
			for ( const { prop, normal, number, range } of sliders ) {
				if ( live[ prop ] != null ) { reset.disabled = false; }
				const percent = Math.round( ( live[ prop ] ?? live[ normal ] ?? 1 ) * 100 );
				number.value = range.value = String( percent );
			}
		};
		const opacity = ( prop, normal, title ) => {
			const controls = window.Layers.UI.PropertiesForm.addSliderInput( {
				label: title,
				onChange: value => {
					const live = current();
					if ( live && !panel.hidden && live[ prop ] !== value / 100 ) {
						editor.updateLayer( layer.id, { [ prop ]: value / 100 } );
						reset.disabled = false;
					}
				}
			}, layer.id + '-hover', panel );
			controls.number.dataset.hoverProp = prop;
			sliders.push( { prop, normal, ...controls } );
		};
		const openStroke = layer.type === 'line' || ( layer.type === 'path' && !closed );
		if ( !closed && !openStroke ) {
			opacity( 'hoverOpacity', 'opacity', picture ? msg( 'layers-prop-hover-image', 'Image opacity' ) :
				msg( 'layers-prop-hover-layer', 'Layer opacity' ) );
		}
		if ( closed || layer.type === 'arrow' ) {
			opacity( 'hoverFillOpacity', 'fillOpacity', msg( 'layers-prop-hover-fill', 'Fill opacity' ) );
		}
		if ( closed || openStroke || layer.type === 'arrow' ) {
			opacity( 'hoverStrokeOpacity', 'strokeOpacity', msg( 'layers-prop-hover-stroke', 'Stroke opacity' ) );
		}
		reset.type = 'button';
		reset.textContent = msg( 'layers-prop-hover-reset', 'Use normal appearance' );
		reset.addEventListener( 'click', () => {
			if ( !current() || panel.hidden || reset.disabled ) { return; }
			editor.updateLayer( layer.id, {}, { resetHover: true, discrete: true } );
			refresh();
		} );
		panel.append( reset );
		panel.addEventListener( 'toggle', () => refresh() );
		form.addEventListener( 'input', event => {
			if ( panel.open && !row.contains( event.target ) ) { refresh(); }
		} );
		row.append( panel );

		refresh( layer );
		row.addEventListener( 'input', ( event ) => {
			const target = event.target;
			const live = current();
			if ( !live || ![ input, toggle, note ].includes( target ) || target.disabled ) {
				return;
			}
			const prop = target.dataset.prop;
			const value = target === toggle ? target.checked : target.value;
			if ( value !== ( live[ prop ] || '' ) ) {
				editor.updateLayer( layer.id, { [ prop ]: value } );
				refresh();
			}
		}, true );
		// A click on Undo can follow immediately, before the property debounce expires.
		row.addEventListener( 'change', () => {
			if ( editor._updateLayerSaveTimer && !editor._savePromise && current() &&
				( !manager?.pageOwnedBridge || manager.pageOwnedBridge.session.getStatus().phase === 'ready' ) ) {
				clearTimeout( editor._updateLayerSaveTimer );
				editor._updateLayerSaveTimer = null;
				editor._pendingLayerHistory = null;
				editor.saveState( 'Update layer' );
			}
		}, true );
	}

	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.updateLayerLink = updateLayerLink;
	window.Layers.UI.addLinkField = addLinkField;
}() );
