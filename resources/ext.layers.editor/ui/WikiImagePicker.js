/** Page-owned wiki image selection. Search results and thumbnail URLs live only in this dialog. */
( function () {
	'use strict';

	const msg = key => mw.msg( 'layers-wiki-image-' + key );
	function node( tag, text = '' ) {
		const element = document.createElement( tag );
		element.textContent = text;
		return element;
	}

	function uploadTime( stamp ) {
		const date = new Date( String( stamp ).replace(
			/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6Z'
		) );
		return Number.isFinite( date.getTime() ) ? date.toLocaleString() : '';
	}

	class WikiImagePicker {
		/**
		 * @param {Object} options
		 * @param {Function} options.search Resolve readable local matches with name and timestamp
		 * @param {Function} options.thumbnail Return a same-origin thumbnail URL for a result
		 * @param {Function} options.onInsert Recheck the selection and signal before changing the canvas.
		 *   Resolve false or reject if unavailable.
		 * @param {HTMLElement} [options.parent] Modal host
		 */
		constructor( options ) {
			this.options = options;
		}

		open() {
			if ( this.dialog ) { return; }
			const { search, thumbnail, onInsert, parent = document.body } = this.options;
			const origin = document.activeElement;
			const dialog = this.dialog = node( 'dialog' );
			dialog.className = 'layers-field-picker layers-wiki-image-picker';
			dialog.setAttribute( 'aria-modal', 'true' );
			dialog.setAttribute( 'aria-label', msg( 'title' ) );
			const input = node( 'input' ), label = node( 'label', msg( 'find' ) );
			input.type = 'search';
			input.autocomplete = 'off';
			label.append( input );
			const results = node( 'div' ), status = node( 'div' );
			results.setAttribute( 'role', 'radiogroup' );
			results.setAttribute( 'aria-label', msg( 'find' ) );
			results.style.cssText = 'overflow:auto;max-height:min(36vh,18rem)';
			status.setAttribute( 'role', 'status' );
			status.style.overflowWrap = 'anywhere';
			const footer = node( 'footer' ), cancel = node( 'button', mw.msg( 'layers-cancel' ) );
			const insert = node( 'button', msg( 'insert' ) );
			cancel.type = insert.type = 'button';
			insert.disabled = true;
			footer.append( cancel, insert );
			dialog.append( node( 'h2', msg( 'title' ) ), label, results, status, node( 'p', msg( 'version' ) ), footer );

			let selected, timer, request;
			const add = ( item ) => {
				const date = uploadTime( item.timestamp );
				if ( !item.name || !date ) { return; }
				const url = thumbnail( item );
				if ( typeof url !== 'string' || !/^(?:https?:\/\/|\/(?!\/))/i.test( url ) ) { return; }
				const src = new URL( url, location.href );
				if ( src.origin !== location.origin || src.username || src.password || !/^https?:$/.test( src.protocol ) ) {
					return;
				}
				const row = node( 'label' ), radio = node( 'input' ), image = node( 'img' );
				row.style.cssText = 'display:flex;gap:.6em;align-items:center;padding:.35em;cursor:pointer;overflow-wrap:anywhere';
				radio.type = 'radio';
				radio.name = 'layers-wiki-image-choice';
				radio.style.cssText = 'width:1.15rem;height:1.15rem;flex:none;margin:0';
				image.width = image.height = 48;
				image.style.cssText = 'object-fit:contain;flex:none';
				image.alt = '';
				image.loading = 'lazy';
				image.onerror = () => {
					if ( !results.contains( row ) ) { return; }
					row.remove();
					if ( selected === item || !results.childElementCount ) {
						selected = null;
						insert.disabled = true;
						status.textContent = msg( 'unavailable' );
					}
				};
				image.src = src.href;
				radio.onchange = () => {
					selected = item;
					insert.disabled = false;
					status.textContent = item.name + ' · ' + date;
				};
				row.append( radio, image, node( 'bdi', item.name ) );
				results.append( row );
			};

			// Changing the query invalidates the selection immediately, even during debounce.
			input.oninput = () => {
				clearTimeout( timer );
				request?.abort();
				const query = input.value.trim();
				selected = null;
				insert.disabled = true;
				results.replaceChildren();
				status.textContent = query ? mw.msg( 'layers-loading' ) : '';
				if ( !query ) { return; }
				request = new AbortController();
				const { signal } = request;
				timer = setTimeout( async () => {
					try {
						const matches = await search( query, signal );
						if ( signal.aborted ) { return; }
						for ( const item of matches ) { add( item ); }
						status.textContent = results.childElementCount ? '' : msg( matches.length ? 'unavailable' : 'empty' );
					} catch ( error ) {
						if ( signal.aborted ) { return; }
						results.replaceChildren();
						status.textContent = msg( 'unavailable' );
					}
				}, 250 );
			};
			insert.onclick = async () => {
				if ( !selected || input.disabled ) { return; }
				const { signal } = request;
				insert.disabled = input.disabled = results.inert = true;
				status.textContent = mw.msg( 'layers-loading' );
				cancel.focus();
				try {
					if ( await onInsert( selected, signal ) !== false && !signal.aborted ) {
						this.close();
						return;
					}
				} catch ( error ) { /* Never expose API diagnostics in the picker. */ }
				if ( signal.aborted ) { return; }
				input.disabled = results.inert = false;
				results.querySelector( ':checked' )?.closest( 'label' ).remove();
				selected = null;
				status.textContent = msg( 'unavailable' );
				input.focus();
			};
			dialog.onkeydown = event => {
				event.stopPropagation();
				if ( event.isComposing ) { return; }
				if ( event.key === 'Escape' ) {
					event.preventDefault();
					this.close();
				} else if ( event.key === 'Enter' && event.target === input ) {
					event.preventDefault();
					input.oninput();
				}
			};
			this.dismiss = () => {
				clearTimeout( timer );
				request?.abort();
				dialog.onclose = null;
				if ( dialog.open ) { dialog.close(); }
				dialog.remove();
				this.dialog = this.dismiss = null;
				if ( origin?.isConnected ) { origin.focus(); }
			};
			cancel.onclick = dialog.oncancel = dialog.onclose = this.dismiss;
			parent.append( dialog );
			dialog.showModal();
			input.focus();
		}

		close() {
			this.dismiss?.();
		}

		destroy() {
			this.close();
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.UI = window.Layers.UI || {};
	window.Layers.UI.WikiImagePicker = WikiImagePicker;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = WikiImagePicker; }
}() );
