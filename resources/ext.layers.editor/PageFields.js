/**
 * One-way fields for page-owned text. The catalogue lives only in the editor response.
 * Editable layers always carry references. Only display copies contain resolved values.
 */
( function () {
	'use strict';

	const msg = ( key ) => mw.msg( 'layers-page-field-' + key );
	const marker = '\uFFFC';
	const node = ( tag, text, className ) => {
		const element = document.createElement( tag );
		if ( text ) {
			element.textContent = text;
		}
		if ( className ) {
			element.className = className;
		}
		return element;
	};
	function button( label, action ) {
		const control = node( 'button', label );
		control.type = 'button';
		control.onclick = action;
		return control;
	}

	let last, fields;
	function catalog() {
		const data = mw.config.get( 'wgLayersPageFields' );
		const target = mw.config.get( 'wgLayersEditorInit' )?.pageOwned;
		if ( !data || !target || data.pageId !== target.pageId || data.revisionId !== target.revisionId ) {
			return null;
		}
		if ( data !== last ) {
			fields = new Map();
			for ( const group of data.sources ) {
				const path = group.path.map( ( part ) => [ part.argument, part.template, part.occurrence ].filter( Boolean ).join( ' ' ) );
				const station = group.fields.find( ( item ) => item.name === 'Station' )?.value;
				const source = path.length ? [ path.join( ' / ' ), station ].filter( Boolean ).join( ' · ' ) : msg( 'page' );
				for ( const field of group.fields ) {
					fields.set( field.ref, { ...field, source, group, name: path.length ? field.name : msg( 'title' ) } );
				}
			}
			last = data;
		}
		return fields;
	}

	function lookup( ref ) {
		const available = catalog();
		const entry = available?.get( ref );
		if ( entry ) {
			return { ...entry, display: entry.value || msg( 'empty' ) };
		}
		const ambiguous = available && last.unresolved?.[ ref ] === 'ambiguous';
		return { display: msg( !available ? 'unavailable' : ambiguous ? 'choose' : 'missing' ) };
	}

	function bound( layer ) {
		return Array.isArray( layer?.richText ) && layer.richText.some( ( run ) => run?.fieldRef );
	}

	function preview( layer, unavailable = false ) {
		if ( !bound( layer ) ) {
			return layer;
		}
		const richText = layer.richText.map( ( run ) => run?.fieldRef ?
			{ ...run, text: unavailable ? msg( 'unavailable' ) : lookup( run.fieldRef ).display } : run );
		const style = layer.type === 'text' && richText.length === 1 ? richText[ 0 ].style : {};
		return { ...layer, ...style, richText, text: richText.map( ( run ) => run?.text ).join( '' ) };
	}

	// Keep the first and last enabled controls in the native modal's tab cycle.
	function cycle( event ) {
		if ( event.key !== 'Tab' ) { return; }
		const controls = event.currentTarget.querySelectorAll( 'input, select:not([hidden]), button:enabled' );
		const first = controls[ 0 ], last = controls[ controls.length - 1 ];
		if ( event.target === ( event.shiftKey ? first : last ) ) {
			event.preventDefault();
			( event.shiftKey ? last : first ).focus();
		}
	}

	function pick( current, done, context ) {
		const dialog = node( 'dialog', null, 'layers-field-picker' );
		const heading = msg( current ? 'change' : 'insert' );
		dialog.setAttribute( 'aria-label', heading );
		const search = node( 'input' );
		search.type = 'search';
		search.placeholder = msg( 'search' );
		search.setAttribute( 'aria-label', search.placeholder );
		const list = node( 'select' );
		list.size = 9;
		list.setAttribute( 'aria-label', msg( 'name' ) );
		const status = node( 'div' );
		status.setAttribute( 'role', 'status' );
		const submit = button( msg( 'select' ), () => dialog.close( list.value ) );
		const actions = node( 'footer' );
		actions.append( button( mw.msg( 'layers-cancel' ), () => dialog.close() ), submit );
		dialog.append( node( 'h2', heading ), search, list, status, actions );
		const items = catalog() || new Map();
		const preferred = items.get( current )?.group || context;
		search.oninput = () => {
			const needle = search.value.trim().toLocaleLowerCase();
			list.replaceChildren();
			let group, previous;
			for ( const { ref, source, name, value, group: origin } of items.values() ) {
				if ( ![ source, name, value ].join( ' ' ).toLocaleLowerCase().includes( needle ) ) {
					continue;
				}
				if ( previous !== origin ) {
					previous = origin;
					group = node( 'optgroup' );
					group.label = source;
					group.setAttribute( 'aria-label', source );
					list.insertBefore( group, origin === preferred ? list.firstChild : null );
				}
				const option = node( 'option', name + '  ·  ' + ( value || msg( 'empty' ) ) );
				option.value = ref;
				group.append( option );
			}
			list.value = current || '';
			if ( !list.value ) {
				list.selectedIndex = 0;
			}
			submit.disabled = list.hidden = !list.length;
			status.textContent = list.length ? '' : msg( items.size ? 'nomatch' : 'none' );
		};
		search.oninput();
		dialog.onkeydown = ( event ) => {
			cycle( event );
			event.stopPropagation();
			if ( event.key === 'Escape' ) {
				event.preventDefault();
				dialog.close();
			} else if ( event.target === search && [ 'ArrowDown', 'ArrowUp' ].includes( event.key ) ) {
				event.preventDefault();
				list.focus();
			} else if ( event.key === 'Enter' && event.target.tagName !== 'BUTTON' ) {
				event.preventDefault();
				submit.click();
			}
		};
		dialog.onclose = () => {
			dialog.remove();
			done( items === catalog() && items.has( dialog.returnValue ) ? dialog.returnValue : null );
		};
		document.body.append( dialog );
		dialog.showModal();
		search.focus();
	}

	function ready( editor ) {
		const cm = editor.canvasManager;
		const state = editor.apiManager?.pageOwnedBridge?.session.getStatus();
		return cm?.canvas && !editor.isDestroyed && !editor.pendingPdfPage && !editor._savePromise &&
			!cm.interactionController?.shouldBlockInteraction() && ( !state || ( !state.readOnly && state.phase === 'ready' ) );
	}

	function place( editor, ref, trigger ) {
		if ( !ref || !ready( editor ) ) {
			return;
		}
		const cm = editor.canvasManager;
		const canvas = cm.canvas.getBoundingClientRect();
		const viewport = cm.container.getBoundingClientRect();
		const left = Math.max( 0, canvas.left, viewport.left );
		const top = Math.max( 0, canvas.top, viewport.top );
		const width = Math.min( window.innerWidth, canvas.right, viewport.right ) - left;
		const height = Math.min( window.innerHeight, canvas.bottom, viewport.bottom ) - top;
		if ( width <= 0 || height <= 0 ) {
			return;
		}
		const target = button( msg( 'place' ), ( e ) => {
			target.onblur = null;
			target.remove();
			if ( !ready( editor ) || !catalog()?.has( ref ) ) {
				return;
			}
			const { x, y } = cm.getMousePointFromClient( e.detail ? e.clientX : left + width / 2,
				e.detail ? e.clientY : top + height / 2 );
			const { fontFamily = 'Arial', fontSize = 24, color = '#000000' } = cm.currentStyle || {};
			editor.addLayer( { type: 'text', text: marker, richText: [ { text: marker, fieldRef: ref } ],
				x, y, fontSize, fontFamily, color } );
			trigger.focus();
		} );
		target.className = 'layers-field-place';
		Object.assign( target.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' } );
		target.onblur = () => target.remove();
		target.onkeydown = ( e ) => {
			e.stopPropagation();
			if ( e.key === 'Escape' ) {
				trigger.focus();
			}
		};
		( editor.ui?.mainContainer || cm.canvas.closest( '.layers-editor' ) || document.body ).append( target );
		target.focus();
	}

	function toolbar( group, editor ) {
		if ( editor?.config?.pageOwned ) {
			const action = button( msg( 'insert' ), () => {
				if ( ready( editor ) ) {
					pick( null, ( ref ) => place( editor, ref, action ) );
				}
			} );
			action.className = 'toolbar-button layers-insert-field';
			group.append( action );
		}
	}

	function properties( { editor, layer }, form ) {
		if ( !bound( layer ) || !editor?.config?.pageOwned ) {
			return;
		}
		const writable = item => bound( item ) && !item.locked && !editor.isLayerEffectivelyLocked?.( item );
		const single = () => {
			const ids = editor.stateManager?.get( 'selectedLayerIds' );
			return ids?.length === 1 && ids[ 0 ] === layer.id;
		};
		if ( single() && writable( layer ) && editor.canvasManager?.inlineTextEditor ) {
			const edit = button( msg( 'edit' ), () => {
				const live = editor.getLayerById( layer.id );
				if ( single() && writable( live ) && ready( editor ) ) {
					editor.canvasManager.inlineTextEditor.startEditing( live, true );
				}
			} );
			edit.className = 'layers-field-edit';
			form.append( edit );
		}
		layer.richText.forEach( ( run, i ) => {
			if ( !run.fieldRef ) {
				return;
			}
			const info = lookup( run.fieldRef );
			const box = node( 'fieldset', null, 'layers-field-info' );
			box.append( node( 'legend', msg( 'name' ) ) );
			for ( const [ key, value ] of [ [ 'source', info.source ], [ 'name', info.name ], [ 'value', info.display ] ] ) {
				if ( value ) {
					const row = node( 'div' );
					row.append( node( 'strong', msg( key ) ), node( 'span', value ) );
					box.append( row );
				}
			}
			const change = ( ref ) => {
				const live = editor.getLayerById( layer.id );
				if ( !ready( editor ) || !writable( live ) || live.richText[ i ]?.fieldRef !== run.fieldRef ) {
					return;
				}
				const runs = live.richText.slice();
				const replacement = { ...runs[ i ] };
				if ( ref ) {
					replacement.fieldRef = ref;
				} else {
					const value = lookup( run.fieldRef ).value;
					if ( !value ) {
						return;
					}
					delete replacement.fieldRef;
					replacement.text = value;
				}
				runs[ i ] = replacement;
				const text = runs.map( ( part ) => part.text ).join( '' );
				const plainText = live.type === 'text' && !runs.some( ( part ) => part.fieldRef );
				editor.updateLayer( layer.id, plainText ? { ...( runs.length === 1 && replacement.style ), text } : { text, richText: runs },
					{ discrete: true, plainText } );
				editor.layerPanel?.updatePropertiesPanel( layer.id );
			};
			if ( info.source ) {
				box.append( node( 'small', msg( 'hint' ) ) );
			}
			if ( writable( layer ) ) {
				box.append( button( msg( 'change' ), () => pick( run.fieldRef, ( ref ) => ref && change( ref ) ) ) );
				if ( info.value ) {
					box.append( button( msg( 'plain' ), () => change( null ) ) );
				}
			}
			form.append( box );
		} );
	}

	const fieldAt = target => ( target.nodeType === Node.TEXT_NODE ? target.parentElement : target )
		.closest?.( '[data-layers-field]' );

	// cloneContents omits formatting shared by both ends of a selection.
	function styledCopy( el, range ) {
		const copy = range.cloneContents();
		let parent = range.commonAncestorContainer;
		if ( parent.nodeType === Node.TEXT_NODE ) { parent = parent.parentElement; }
		while ( parent && parent !== el && parent.tagName !== 'DIV' ) {
			const outer = parent.cloneNode( false );
			outer.append( copy );
			copy.append( outer );
			parent = parent.parentElement;
		}
		return copy;
	}

	// Use one browser edit so Undo also retains the preceding typing group.
	// Rebuild only trusted run markup. Never send editor HTML to insertHTML.
	function replace( el, range, key, value, scale ) {
		const converter = window.Layers.Canvas?.RichTextConverter;
		if ( !el.isContentEditable || !converter || !document.execCommand ) { return false; }
		const wrap = node( 'span' );
		const insert = key === 'fieldRef';
		if ( insert ) {
			wrap.dataset.layersField = value;
			wrap.contentEditable = 'false';
			wrap.textContent = lookup( value ).display;
		} else {
			const start = fieldAt( range.startContainer ), end = fieldAt( range.endContainer );
			if ( start ) { range.setStartBefore( start ); }
			if ( end ) { range.setEndAfter( end ); }
			wrap.append( styledCopy( el, range ) );
			const runs = converter.htmlToRichText( wrap.innerHTML, scale );
			if ( runs.every( run => ( run.style?.[ key ] || '' ) === value ) ) { return true; }
			for ( const run of runs ) {
				run.style = { ...run.style, [ key ]: value };
			}
			wrap.innerHTML = converter.richTextToHtml( runs, scale );
			for ( const field of wrap.querySelectorAll( '[data-layers-field]' ) ) {
				field.textContent = lookup( field.dataset.layersField ).display;
			}
			if ( key === 'link' && !value ) { wrap.dataset.layersLink = ''; }
		}
		// A browser Redo can resurrect a previous marker.
		for ( const old of el.querySelectorAll( '[data-layers-edit]' ) ) {
			delete old.dataset.layersEdit;
		}
		wrap.dataset.layersEdit = '';
		const selection = window.getSelection();
		selection.removeAllRanges();
		selection.addRange( range );
		if ( !document.execCommand( 'insertHTML', false, wrap.outerHTML ) ) { return false; }
		const added = el.querySelector( '[data-layers-edit]' );
		if ( added ) {
			delete added.dataset.layersEdit;
			range.selectNodeContents( added );
			if ( insert ) {
				range.setStartAfter( added );
				range.collapse( true );
			}
			selection.removeAllRanges();
			selection.addRange( range );
		}
		return true;
	}

	function inline( editing ) {
		const editor = editing.canvasManager?.editor;
		const el = editing._getEditableElement();
		if ( !editor?.config?.pageOwned || !editing.toolbarElement || !el ) {
			return;
		}
		const select = ( range ) => {
			const selection = window.getSelection();
			selection.removeAllRanges();
			selection.addRange( range );
		};
		for ( const span of el.querySelectorAll( '[data-layers-field]' ) ) {
			span.textContent = lookup( span.dataset.layersField ).display;
		}
		// Firefox can place the caret inside a noneditable field after End.
		const current = ( arrow ) => {
			const sel = window.getSelection();
			if ( !sel.rangeCount || !el.contains( sel.anchorNode ) || !el.contains( sel.focusNode ) ) {
				return null;
			}
			const range = sel.getRangeAt( 0 ).cloneRange();
			const first = fieldAt( range.startContainer );
			const last = fieldAt( range.endContainer );
			if ( first && range.collapsed ) {
				const before = arrow ? ( arrow === 'ArrowLeft' ) !== ( getComputedStyle( first ).direction === 'rtl' ) :
					sel.anchorOffset === 0;
				range.selectNode( first );
				range.collapse( before );
				select( range );
			} else {
				if ( first ) { range.setStartBefore( first ); }
				if ( last ) { range.setEndAfter( last ); }
			}
			return range;
		};
		// Keep a local bookmark when Tab moves through the font size input.
		let saved;
		el.onkeydown = event => {
			if ( !event.isComposing ) {
				saved = event.key === 'Tab' ? current() : null;
				if ( !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey &&
					[ 'ArrowLeft', 'ArrowRight' ].includes( event.key ) ) {
					const sel = window.getSelection();
					const back = ( event.key === 'ArrowLeft' ) !== ( getComputedStyle( el ).direction === 'rtl' );
					const next = sel.anchorNode?.childNodes[ sel.anchorOffset - Number( back ) ];
					if ( sel.isCollapsed && next?.dataset?.layersField && el.contains( next ) ) {
						event.preventDefault();
						sel.collapse( sel.anchorNode, sel.anchorOffset + ( back ? -1 : 1 ) );
					}
				}
			}
		};
		el.onkeyup = event => {
			if ( !event.isComposing && [ 'ArrowLeft', 'ArrowRight' ].includes( event.key ) ) {
				current( event.key );
			}
		};
		el.onbeforeinput = event => {
			if ( !event.isComposing && event.inputType?.startsWith( 'insert' ) ) { current(); }
		};
		el.onfocus = () => {
			saved = null;
		};
		const bookmark = () => current() || ( saved && el.contains( saved.commonAncestorContainer ) ? saved : null );
		el.ondblclick = ( e ) => {
			if ( e.target.dataset.layersField ) {
				e.preventDefault();
				const range = document.createRange();
				range.selectNode( e.target );
				select( range );
			}
		};
		// Keep copied references local to this editor response. Never trust pasted field markup.
		const mime = 'application/x-layers-field';
		el.oncopy = ( e ) => {
			const sel = window.getSelection();
			if ( !sel.rangeCount || sel.isCollapsed || !el.contains( sel.anchorNode ) || !el.contains( sel.focusNode ) ) {
				return;
			}
			const range = sel.getRangeAt( 0 );
			const copy = styledCopy( el, range );
			const linked = !!copy.querySelector( '[data-layers-link]' );
			const boundCopy = !!copy.querySelector( '[data-layers-field]' );
			if ( linked || boundCopy ) {
				e.preventDefault();
				const key = Array.from( crypto.getRandomValues( new Uint32Array( 4 ) ) ).join( '-' );
				editor._fieldCopy = { key, copy, linked, boundCopy, fields: catalog() };
				e.clipboardData.setData( mime, key );
				e.clipboardData.setData( 'text/plain', sel.toString() );
			}
		};
		el.onpaste = ( e ) => {
			const data = e.clipboardData;
			const copied = editor._fieldCopy;
			const key = data?.getData( mime );
			if ( key || /data-layers-(?:field|link)/i.test( data?.getData( 'text/html' ) ) ) {
				e.preventDefault();
				const trusted = key && copied?.key === key &&
					( !copied.boundCopy || ( copied.fields && copied.fields === catalog() ) ) &&
					( !copied.linked || editing.editingLayer?.type === 'textbox' );
				const plain = data?.getData( 'text/plain' );
				if ( el.isContentEditable && ( trusted || plain ) ) {
					const selection = window.getSelection();
					if ( el.contains( selection.anchorNode ) && el.contains( selection.focusNode ) ) {
						const range = selection.getRangeAt( 0 );
						const fragment = trusted ? copied.copy.cloneNode( true ) : document.createDocumentFragment();
						if ( !trusted ) {
							fragment.append( document.createTextNode( plain ) );
						}
						const end = fragment.lastChild;
						range.deleteContents();
						range.insertNode( fragment );
						range.setStartAfter( end );
						range.collapse( true );
						el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
					}
				}
			}
		};
		const action = button( msg( 'insert' ), () => {
			if ( !ready( editor ) ) {
				return;
			}
			let range = bookmark();
			const { selectionStart, selectionEnd } = el;
			// Only an existing link identifies a step. A shared photo cannot.
			const origins = new Set( Array.from( el.querySelectorAll( '[data-layers-field]' ),
				( span ) => catalog()?.get( span.dataset.layersField )?.group ) );
			pick( null, ( ref ) => {
				if ( !editing.isEditing || editing._getEditableElement() !== el || !ready( editor ) ) {
					return;
				}
				clearTimeout( editing._blurTimeout );
				el.focus();
				if ( el.tagName === 'INPUT' ) {
					el.setSelectionRange( selectionStart, selectionEnd );
					if ( !ref ) { return; }
					range = editing.upgradeInput();
				}
				if ( !range ) { return; }
				const target = editing._getEditableElement();
				if ( ref && !replace( target, range, 'fieldRef', ref ) ) {
					const span = node( 'span', lookup( ref ).display );
					span.dataset.layersField = ref;
					span.contentEditable = 'false';
					range.deleteContents();
					range.insertNode( span );
					range.setStartAfter( span );
					range.collapse( true );
					target.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				}
				select( range );
			}, origins.size === 1 ? origins.values().next().value : null );
		} );
		action.onmousedown = ( e ) => e.preventDefault();
		editing.toolbarElement.append( action );
		window.Layers.Editor.phraseControl?.( editing, el, () => ready( editor ), bookmark );
		editing.toolbarElement.classList.add( 'layers-field-toolbar' );
		editing._toolbar?.position();
	}

	function format( el, property, value, scale ) {
		const selection = window.getSelection();
		if ( !selection.rangeCount ) {
			return false;
		}
		const range = selection.getRangeAt( 0 );
		if ( !range.collapsed && el.contains( range.commonAncestorContainer ) &&
			( property === 'fontSize' || property === 'fontFamily' ) && replace( el, range, property, value, scale ) ) {
			return true;
		}
		const span = range.startContainer.childNodes[ range.startOffset ];
		if ( range.startContainer !== range.endContainer || range.endOffset !== range.startOffset + 1 ||
			!span?.dataset?.layersField || !el.contains( span ) ) {
			return false;
		}
		const style = span.style;
		if ( property === 'fontSize' ) {
			span.dataset.fontSize = value;
			style.fontSize = value * ( scale || 1 ) + 'px';
		} else if ( property === 'underline' || property === 'strikethrough' ) {
			const token = property === 'underline' ? 'underline' : 'line-through';
			const set = new Set( style.textDecoration.split( ' ' ).filter( Boolean ) );
			if ( value ) {
				set.add( token );
			} else {
				set.delete( token );
			}
			style.textDecoration = [ ...set ].join( ' ' );
		} else if ( property === 'highlight' ) {
			style.backgroundColor = style.backgroundColor ? '' : value;
		} else {
			style[ property ] = value;
		}
		return true;
	}

	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageFields = { preview, bound, lookup, toolbar, properties, inline, format, cycle, replace };
}() );
