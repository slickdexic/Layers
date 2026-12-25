// Keep draft links as data on text runs. Only the authorized article can navigate.
( function () {
	'use strict';

	function pieces( el, range ) {
		const walker = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		const parts = [];
		for ( let node = walker.nextNode(); node; node = walker.nextNode() ) {
			if ( !range.intersectsNode( node ) ) {
				continue;
			}
			const start = range.startContainer === node ? range.startOffset : 0;
			const end = range.endContainer === node ? range.endOffset : node.length;
			if ( end <= start ) {
				continue;
			}
			const field = node.parentElement.closest( '[data-layers-field]' );
			const link = node.parentElement.closest( '[data-layers-link]' )?.dataset.layersLink || '';
			parts.push( { node, start, end, field, link } );
		}
		return parts;
	}

	function apply( parts, value, range ) {
		const spans = parts.map( ( { field, node, start, end } ) => {
			let span = field;
			if ( !field ) {
				if ( end < node.length ) {
					node.splitText( end );
				}
				const text = start ? node.splitText( start ) : node;
				span = document.createElement( 'span' );
				text.replaceWith( span );
				span.append( text );
			}
			// An empty target cancels an inherited link on just this portion of a styled run.
			span.dataset.layersLink = value;
			return span;
		} );
		range.setStartBefore( spans[ 0 ] );
		range.setEndAfter( spans[ spans.length - 1 ] );
	}

	function button( msg, click ) {
		const el = document.createElement( 'button' );
		el.type = 'button';
		el.textContent = mw.msg( msg );
		el.onclick = click;
		return el;
	}

	function phraseControl( editing, el, ready, bookmark ) {
		if ( editing.editingLayer?.type !== 'textbox' ) {
			return;
		}
		const action = button( 'layers-prop-link', () => {
			const selection = window.getSelection();
			const range = bookmark ? bookmark() : selection.rangeCount && selection.getRangeAt( 0 ).cloneRange();
			if ( !ready() || !range || range.collapsed || !el.contains( range.commonAncestorContainer ) ) {
				return;
			}
			const parts = pieces( el, range );
			if ( !parts.length ) {
				return;
			}
			const dialog = document.createElement( 'dialog' );
			dialog.className = 'layers-field-picker layers-phrase-picker';
			dialog.setAttribute( 'aria-label', action.textContent );
			const input = document.createElement( 'input' );
			input.type = 'text';
			input.value = parts.every( part => part.link === parts[ 0 ].link ) ? parts[ 0 ].link : '';
			const label = document.createElement( 'label' );
			label.append( action.textContent, input );
			const help = document.createElement( 'div' );
			help.textContent = mw.msg( 'layers-prop-link-help' );
			help.id = 'layers-phrase-link-help';
			input.setAttribute( 'aria-describedby', help.id );
			const footer = document.createElement( 'footer' );
			const remove = button( 'layers-phrase-remove', () => dialog.close( 'remove' ) );
			remove.disabled = !parts.some( part => part.link );
			const submit = button( 'layers-phrase-apply', () => dialog.close( 'apply' ) );
			footer.append( button( 'layers-cancel', () => dialog.close() ), remove, submit );
			dialog.append( label, help, footer );
			dialog.onkeydown = event => {
				window.Layers.Editor.PageFields.cycle( event );
				event.stopPropagation();
				if ( event.key === 'Enter' && event.target === input && !event.isComposing ) {
					event.preventDefault();
					submit.click();
				}
			};
			dialog.onclose = () => {
				dialog.remove();
				if ( !editing.isEditing || editing._getEditableElement() !== el || !ready() ||
					parts.some( part => !el.contains( part.node ) ) ) {
					return;
				}
				clearTimeout( editing._blurTimeout );
				el.focus();
				if ( dialog.returnValue ) {
					const target = dialog.returnValue === 'remove' ? '' : input.value.trim();
					if ( window.Layers.Editor.PageFields.replace( el, range, 'link', target, editing._displayScale ) ) {
						return;
					}
					apply( parts, target, range );
					el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				}
				selection.removeAllRanges();
				selection.addRange( range );
			};
			document.body.append( dialog );
			dialog.showModal();
			input.focus();
			input.select();
		} );
		action.className = 'layers-phrase-link';
		action.onmousedown = event => event.preventDefault();
		action.disabled = true;
		editing.toolbarElement.append( action );
	}

	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.phraseControl = phraseControl;
}() );
