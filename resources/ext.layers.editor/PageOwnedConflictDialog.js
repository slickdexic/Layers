/** Read-only comparison of authorized snapshots. Only the caller can apply choices. */
( function () {
	'use strict';
	let sequence = 0;
	function element( tag, text, className ) {
		const node = document.createElement( tag );
		if ( text ) { node.textContent = text; }
		if ( className ) { node.className = className; }
		return node;
	}

	// Both sides use exactly the same crop. Leave surrounding layers visible for orientation.
	function viewport( canvas, boxes ) {
		if ( !boxes.length ) { throw new Error( 'layers-conflict-unsafe' ); }
		const left = Math.min( ...boxes.map( b => b.left ) ), top = Math.min( ...boxes.map( b => b.top ) );
		const right = Math.max( ...boxes.map( b => b.right ) ), bottom = Math.max( ...boxes.map( b => b.bottom ) );
		const width = Math.min( canvas.width, Math.max( 260, ( right - left ) * 1.7 ) );
		const height = Math.min( canvas.height, Math.max( 150, ( bottom - top ) * 1.7 ) );
		const scale = Math.min( 720 / width, 410 / height );
		const start = ( a, b, max, size ) => size > max ? ( max - size ) / 2 :
			Math.max( 0, Math.min( max - size, ( a + b - size ) / 2 ) );
		return { scale, x: start( left, right, canvas.width, 720 / scale ), y: start( top, bottom, canvas.height, 410 / scale ) };
	}

	function paint( canvas, state, crop, bounds, image, fail ) {
		canvas.width = 720;
		canvas.height = 410;
		const context = canvas.getContext( '2d' ), base = state.canvas;
		const { scale } = crop;
		let painter;
		const draw = () => {
			if ( !painter ) { return; }
			try {
				context.clearRect( 0, 0, canvas.width, canvas.height );
				context.save();
				context.scale( scale, scale );
				context.translate( -crop.x, -crop.y );
				context.save();
				if ( base.backgroundVisible !== false && base.backgroundVisible !== 0 ) {
					context.globalAlpha = base.backgroundOpacity ?? 1;
					if ( image ) {
						context.drawImage( image, 0, 0, base.width, base.height );
					} else {
						context.fillStyle = base.backgroundColor || '#fff';
						context.fillRect( 0, 0, base.width, base.height );
					}
				}
				context.restore();
				for ( const layer of state.layers.slice().reverse() ) {
					if ( layer.visible === false || layer.visible === 0 || layer.type === 'group' ) { continue; }
					context.save();
					context.globalCompositeOperation = layer.blendMode || layer.blend || 'source-over';
					painter.drawLayer( layer );
					context.restore();
				}
				if ( bounds ) {
					const pad = 6 / scale;
					const { left, top, right, bottom } = bounds;
					context.beginPath();
					context.rect( left - pad, top - pad, right - left + 2 * pad, bottom - top + 2 * pad );
					context.strokeStyle = '#fff';
					context.lineWidth = 6 / scale;
					context.stroke();
					context.strokeStyle = '#36c';
					context.lineWidth = 3 / scale;
					context.stroke();
				}
				context.restore();
			} catch ( error ) { fail(); }
		};
		painter = new window.Layers.LayerRenderer( context, {
			canvas, baseWidth: base.width, baseHeight: base.height, zoom: 1, onImageLoad: draw
		} );
		painter.setActiveLayers?.( state.layers );
		draw();
		document.fonts?.ready.then( draw );
		return () => {
			const instance = painter;
			painter = null;
			try { instance.destroy(); } catch ( error ) { /* Continue releasing all previews. */ }
			canvas.width = canvas.height = 0;
		};
	}

	// Describe the moved object and changed styling even when the canvas cannot be seen.
	function describe( layer, other, box ) {
		if ( !layer ) { return mw.msg( 'layers-conflict-removed' ); }
		const parts = [ layer.name, layer.text, box && mw.msg( 'layers-conflict-position',
			Math.round( box.left ), Math.round( box.top ), Math.round( box.right - box.left ),
			Math.round( box.bottom - box.top ) ) ];
		if ( layer.type === 'marker' ) { parts.push( mw.msg( 'layers-prop-marker-value' ) + ' ' + ( layer.value ?? 1 ) ); }
		const styles = { fill: 'fill-color', stroke: 'stroke-color', strokeWidth: 'stroke-width',
			fontFamily: 'font-family', fontSize: 'font-size', color: 'text-color', opacity: 'opacity', rotation: 'rotation' };
		for ( const [ field, key ] of Object.entries( styles ) ) {
			if ( other && layer[ field ] !== undefined && other[ field ] !== layer[ field ] ) {
				parts.push( mw.msg( 'layers-prop-' + key ) + ' ' + layer[ field ] );
			}
		}
		return parts.filter( Boolean ).join( ' · ' );
	}

	class PageOwnedConflictDialog {
		constructor( editor ) {
			this.editor = editor;
		}

		/**
		 * @param {Array} items Differences in stable order
		 * @param {boolean} prompt Ask before review
		 * @param {Function} [validate] Recheck authorization after opening the prompt
		 */
		choose( items, prompt = true, validate ) {
			this.dispose();
			if ( !items.length ) { return Promise.resolve( null ); }
			return new Promise( ( resolve, reject ) => {
				const dialog = element( 'dialog', '', 'layers-page-recovery layers-conflict' );
				const id = 'layers-conflict-' + ++sequence;
				const header = element( 'div', '', 'layers-page-recovery-header' );
				const title = element( 'h2', mw.msg( 'layers-conflict-title' ) );
				title.id = id;
				dialog.setAttribute( 'aria-labelledby', id );
				const notice = element( 'p', mw.msg( 'layers-conflict-notice' ) );
				notice.id = id + '-notice';
				dialog.setAttribute( 'aria-describedby', notice.id );
				header.append( title, notice );
				const content = element( 'div', '', 'layers-page-recovery-content' );
				const actions = element( 'div', '', 'layers-page-recovery-actions' );
				const primary = element( 'button', mw.msg( 'layers-conflict-review' ), 'layers-page-recovery-primary' );
				const cancel = element( 'button', mw.msg( 'layers-cancel' ) );
				actions.append( primary, cancel );
				dialog.append( header, content, actions );
				const choices = items.map( () => null ), previews = new Map();
				let observer, reviewing = false, failed = false;
				const finish = ( result, error ) => {
					if ( this.cancel !== abort ) { return; }
					this.cancel = null;
					observer?.disconnect();
					for ( const dispose of previews.values() ) { dispose(); }
					if ( dialog.open ) { dialog.close(); }
					dialog.remove();
					if ( error ) { reject( error ); } else { resolve( result ); }
				};
				const abort = () => finish( null );
				this.cancel = abort;
				const fail = () => {
					failed = primary.disabled = true;
					notice.setAttribute( 'role', 'alert' );
					notice.textContent = mw.msg( 'layers-conflict-unsafe' );
					cancel.focus();
				};
				const review = async () => {
					reviewing = primary.disabled = true;
					if ( validate ) {
						try { await validate(); }
						catch ( error ) { finish( null, error || new Error( 'layers-revision-unavailable' ) ); return; }
						if ( this.cancel !== abort ) { return; }
					}
					dialog.classList.add( 'layers-conflict-review' );
					primary.textContent = mw.msg( 'layers-conflict-apply' );
					try {
						// Free offscreen canvases for large reviews. Radio selections stay in the DOM.
						if ( window.IntersectionObserver ) {
							observer = new window.IntersectionObserver( entries => {
								if ( this.cancel !== abort ) { return; }
								try {
									for ( const entry of entries ) {
										const node = entry.target;
										if ( !entry.isIntersecting && previews.has( node ) ) {
											previews.get( node )();
											previews.delete( node );
										} else if ( entry.isIntersecting && !previews.has( node ) ) {
											previews.set( node, node.paintPreview() );
										}
									}
								} catch ( error ) { fail(); }
							} );
						}
						items.forEach( ( item, index ) => {
							const group = this.group( item, id + '-' + index, side => {
								choices[ index ] = side;
								primary.disabled = failed || choices.includes( null );
							}, fail );
							content.append( group );
							for ( const canvas of group.querySelectorAll( 'canvas' ) ) {
								if ( observer ) { observer.observe( canvas ); }
								else { previews.set( canvas, canvas.paintPreview() ); }
							}
						} );
						if ( !failed ) { content.querySelector( 'input' ).focus(); }
					} catch ( error ) { fail(); }
				};
				cancel.onclick = abort;
				dialog.addEventListener( 'close', abort );
				dialog.addEventListener( 'cancel', abort );
				primary.onclick = () => {
					if ( !reviewing ) { review(); }
					else if ( !failed && !choices.includes( null ) ) { finish( choices ); }
				};
				document.body.appendChild( dialog );
				try {
					dialog.showModal();
					if ( prompt ) { primary.focus(); } else { review(); }
				} catch ( error ) { abort(); }
			} );
		}

		group( item, id, select, fail ) {
			const group = element( 'fieldset' );
			const caption = item.page ? mw.msg( 'layers-conflict-page', item.page, item.name ) : item.name;
			group.append( element( 'legend', caption ) );
			const sides = element( 'div', '', 'layers-conflict-sides' );
			const manager = this.editor.canvasManager;
			const page = this.editor.apiManager?.pageOwnedBridge?.session?._pdf?.page;
			const image = !item.page || item.page === page ? manager.backgroundImage : null;
			const layers = [ item.mine, item.saved ].map( state => state.layers.find( l => l.id === item.layerId ) );
			const boxes = layers.map( layer => layer && manager.getLayerBounds( layer ) );
			const crop = viewport( item.mine.canvas, boxes.filter( Boolean ) );
			[ 'mine', 'saved' ].forEach( ( side, i ) => {
				const label = element( 'label' ), layer = layers[ i ], box = boxes[ i ];
				const input = element( 'input' );
				input.type = 'radio';
				input.name = id;
				input.value = side;
				input.onchange = () => select( side );
				const text = element( 'span', mw.msg( i ? 'layers-conflict-use-saved' : 'layers-conflict-use-mine' ) );
				const canvas = element( 'canvas' );
				canvas.setAttribute( 'aria-hidden', 'true' );
				canvas.paintPreview = () => paint( canvas, item[ side ], crop, box, image, fail );
				const details = element( 'span', '', 'layers-conflict-details' );
				details.textContent = describe( layer, layers[ 1 - i ], box );
				label.append( element( 'strong', mw.msg( i ? 'layers-conflict-saved' : 'layers-conflict-mine' ) ),
					canvas, details, input, text );
				sides.append( label );
			} );
			group.append( sides );
			return group;
		}

		dispose() { this.cancel?.(); }
	}
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageOwnedConflictDialog = PageOwnedConflictDialog;
	if ( typeof module !== 'undefined' && module.exports ) { module.exports = PageOwnedConflictDialog; }
}() );
