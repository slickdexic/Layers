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

	function addLinkField( { layer, editor }, form, msg ) {
		const config = editor.config;
		if ( !config?.pageOwned || !types.has( layer.type ) ) {
			return;
		}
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
		let note, toggle;
		const refresh = () => {
			if ( toggle ) {
				toggle.disabled = !input.value.trim() && !note.value.trim();
				if ( toggle.disabled ) {
					toggle.checked = false;
				}
			}
		};
		if ( [ 'rectangle', 'circle', 'ellipse', 'polygon', 'star' ].includes( layer.type ) ||
			( layer.type === 'path' && layer.freeform ) ) {
			note = document.createElement( 'input' );
			note.type = 'text';
			note.dataset.prop = 'hoverText';
			note.id = input.id + '-note';
			note.value = layer.hoverText || '';
			const caption = document.createElement( 'label' );
			caption.htmlFor = note.id;
			caption.textContent = msg( 'layers-prop-hover-text', 'Hover text' );
			toggle = document.createElement( 'input' );
			toggle.type = 'checkbox';
			toggle.dataset.prop = 'hoverOnly';
			toggle.checked = !!layer.hoverOnly;
			const option = document.createElement( 'label' );
			option.append( toggle, ' ', msg( 'layers-prop-hover-only', 'Highlight only on hover or focus' ) );
			const hint = document.createElement( 'small' );
			hint.className = help.className;
			hint.id = note.id + '-help';
			hint.textContent = msg( 'layers-prop-hover-help', 'Hide this shape on the page until someone points to it or focuses it.' );
			toggle.setAttribute( 'aria-describedby', hint.id );
			row.append( caption, note, option, hint );
			refresh();
		}
		row.addEventListener( 'input', ( event ) => {
			const target = event.target;
			const live = current();
			if ( !live || ![ input, toggle, note ].includes( target ) ) {
				return;
			}
			refresh();
			const prop = target.dataset.prop;
			const value = target === toggle ? target.checked : target.value;
			if ( value !== ( live[ prop ] || '' ) ) {
				editor.updateLayer( layer.id, { [ prop ]: value } );
			}
		}, true );
		// A click on Undo can follow immediately, before the property debounce expires.
		row.addEventListener( 'change', () => {
			if ( editor._updateLayerSaveTimer && !editor._savePromise && current() &&
				( !manager?.pageOwnedBridge || manager.pageOwnedBridge.session.getStatus().phase === 'ready' ) ) {
				clearTimeout( editor._updateLayerSaveTimer );
				editor._updateLayerSaveTimer = null;
				editor.saveState( 'Update layer' );
			}
		}, true );
	}

	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.addLinkField = addLinkField;
}() );
