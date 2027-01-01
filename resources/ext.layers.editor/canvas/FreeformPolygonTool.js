/**
 * Capture only the active canvas. Until Finish or Done, corners belong to
 * the tool, never to the saved document, history, clipboard or exports.
 */
( function () {
	'use strict';

	const limit = 1000;
	const distance = ( a, b ) => Math.hypot( a.x - b.x, a.y - b.y );
	const geometry = () => window.Layers.FreeformGeometry;

	function samePoints( left, right ) {
		return left.length === right.length &&
			left.every( ( point, i ) => point.x === right[ i ].x && point.y === right[ i ].y );
	}

	// Signed polygon area can be zero for an entirely valid bow tie.
	function valid( points ) {
		if ( points.length < 3 || points.length > limit ) {
			return false;
		}
		const a = points[ 0 ], b = points.find( p => distance( a, p ) > 0 );
		return Boolean( b && points.some( p =>
			Math.abs( ( b.x - a.x ) * ( p.y - a.y ) - ( b.y - a.y ) * ( p.x - a.x ) ) > 1e-8
		) );
	}

	function closestEdge( points, p ) {
		let best;
		points.forEach( ( a, i ) => {
			const b = points[ ( i + 1 ) % points.length ];
			const dx = b.x - a.x, dy = b.y - a.y;
			const t = ( ( p.x - a.x ) * dx + ( p.y - a.y ) * dy ) / ( dx * dx + dy * dy );
			if ( t > 0 && t < 1 ) {
				const point = { x: a.x + t * dx, y: a.y + t * dy };
				const d = distance( p, point );
				if ( !best || d < best.distance ) {
					best = { i, point, distance: d };
				}
			}
		} );
		return best;
	}

	function message( key, fallback ) {
		return window.layersMessages?.get( 'layers-freeform-' + key, fallback ) || fallback;
	}

	class FreeformPolygonTool {
		static start( manager, layer ) {
			if ( !manager?.editor.config?.pageOwned || manager.editor.config.pageOwned.readOnly ||
				manager.editor.apiManager?.pageOwnedBridge?.session?.getStatus().readOnly ||
				manager.interactionController?.shouldBlockInteraction() ) {
				return;
			}
			manager.freeformTool?.destroy();
			manager.freeformTool = new FreeformPolygonTool( manager, layer );
			manager.freeformTool.refresh();
			if ( layer ) {
				manager.freeformTool.updatePointHistoryButtons();
			}
		}

		constructor( manager, layer ) {
			this.cm = manager;
			this.editor = manager.editor;
			this.canvas = manager.canvas;
			this.layer = layer;
			this.original = layer?.points.map( p => ( { x: p.x, y: p.y } ) );
			this.origin = layer && geometry().center( layer.points );
			this.points = layer ? layer.points.map( p => geometry().rotate( p, this.origin, layer.rotation || 0 ) ) : [];
			this.selected = layer ? 0 : -1;
			if ( layer ) {
				this.originalWorld = this.points.slice();
				this.undoPoints = [];
				this.redoPoints = [];
			}
			this.events = new AbortController();
			this.controls();
			this.bind();
		}

		controls() {
			const bar = document.createElement( 'div' );
			this.bar = bar;
			bar.className = 'layers-freeform-actions';
			this.hint = document.createElement( 'span' );
			this.hint.setAttribute( 'role', 'status' );
			bar.append( this.hint );
			const action = ( key, label, fn ) => {
				const button = document.createElement( 'button' );
				button.type = 'button';
				button.dataset.action = key;
				button.textContent = message( key, label );
				button.addEventListener( 'click', fn );
				bar.append( button );
				return button;
			};
			if ( this.layer ) {
				this.add = action( 'add', 'Add point', () => this.insert() );
				this.remove = action( 'delete', 'Delete point', () => this.drop() );
				this.done = action( 'done', 'Done', () => this.finish() );
			} else {
				this.undo = action( 'undo', 'Undo point', () => this.back() );
				this.done = action( 'finish', 'Finish', () => this.finish() );
			}
			action( 'cancel', 'Cancel', () => this.cancel() );
			for ( const type of [ 'click', 'mousedown', 'touchstart', 'touchmove', 'touchend' ] ) {
				bar.addEventListener( type, e => e.stopPropagation() );
			}
			this.dockControls();
			this.canvas.classList.add( 'layers-freeform-active' );
			this.tabIndex = this.canvas.getAttribute( 'tabindex' );
			this.canvas.tabIndex = 0;
			this.canvas.focus( { preventScroll: true } );
		}

		// Keep the canvas container clear, including at zoom. Its existing
		// resize observer refits the canvas when the panel collapses.
		dockControls() {
			const main = this.cm.container.closest( '.layers-main' );
			const panel = main?.querySelector( '.layers-panel' );
			if ( !panel || !main.parentElement ) {
				this.cm.container.before( this.bar );
				return;
			}
			const place = () => {
				// Leave room for the panel header and a scrollable list.
				const host = panel.clientHeight >= 150 ? panel : main.parentElement;
				if ( this.bar.parentNode !== host ) {
					const focused = document.activeElement;
					host.prepend( this.bar );
					if ( this.bar.contains( focused ) ) {
						focused.focus( { preventScroll: true } );
					}
				}
			};
			place();
			if ( typeof ResizeObserver === 'function' ) {
				this.dockObserver = new ResizeObserver( place );
				this.dockObserver.observe( panel, { box: 'border-box' } );
			} else {
				window.addEventListener( 'resize', place, { signal: this.events.signal } );
				panel.addEventListener( 'click', place, { signal: this.events.signal } );
			}
		}

		bind() {
			const options = { capture: true, signal: this.events.signal, passive: false };
			for ( const type of [ 'mousedown', 'mouseup', 'mousemove', 'click', 'touchstart', 'touchmove', 'touchend', 'touchcancel' ] ) {
				this.canvas.addEventListener( type, e => {
					e.preventDefault();
					e.stopImmediatePropagation();
				}, options );
			}
			for ( const type of [ 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'dblclick' ] ) {
				this.canvas.addEventListener( type, e => {
					if ( type === 'lostpointercapture' && this.drag?.id !== e.pointerId ) {
						return;
					}
					e.preventDefault();
					e.stopImmediatePropagation();
					// A busy editor can reject new gestures but must release an interrupted one.
					if ( type === 'pointercancel' || type === 'lostpointercapture' ||
						( e.isPrimary !== false && !this.cm.interactionController?.shouldBlockInteraction() ) ) {
						this.pointer( e );
					}
				}, options );
			}
			window.addEventListener( 'keydown', e => this.key( e ), options );
		}

		key( e ) {
			if ( e.target.closest?.( 'input,textarea,select,[contenteditable="true"]' ) ||
				this.cm.interactionController?.shouldBlockInteraction() ) {
				return;
			}
			const key = e.key, n = this.points.length;
			const arrows = { ArrowUp: [ 0, -1 ], ArrowDown: [ 0, 1 ], ArrowLeft: [ -1, 0 ], ArrowRight: [ 1, 0 ] };
			const onBar = this.bar.contains( e.target );
			if ( key === 'Escape' ) {
				this.cancel();
			} else if ( key === 'Enter' && !onBar ) {
				this.finish();
			} else if ( !this.layer && ( key === 'Backspace' || ( e.ctrlKey || e.metaKey ) && key === 'z' ) ) {
				this.back();
			} else if ( this.layer && !onBar && key === 'Tab' ) {
				if ( !this.drag ) {
					this.selected = ( this.selected + ( e.shiftKey ? -1 : 1 ) + n ) % n;
					this.edge = null;
					this.refresh();
				}
			} else if ( this.layer && ( key === 'Delete' || key === 'Backspace' ) ) {
				this.drop();
			} else if ( this.layer && arrows[ key ] && this.selected >= 0 ) {
				if ( !this.drag ) {
					const before = this.pointSnapshot();
					const p = this.points[ this.selected ];
					const [ x, y ] = arrows[ key ];
					const step = e.shiftKey ? 10 : 1;
					this.points[ this.selected ] = { x: p.x + x * step, y: p.y + y * step };
					this.recordPointEdit( before );
					this.updatePointHistoryButtons();
					this.refresh();
				}
			} else {
				return;
			}
			e.preventDefault();
			e.stopImmediatePropagation();
		}

		scale() {
			return this.canvas.width / ( this.canvas.getBoundingClientRect().width || this.canvas.width );
		}

		snap( point ) {
			const cm = this.cm;
			if ( cm.snapToGrid && cm.gridSize > 0 ) {
				const round = value => Math.round( value / cm.gridSize ) * cm.gridSize;
				return { x: round( point.x ), y: round( point.y ) };
			}
			const guides = cm.smartGuidesController;
			if ( guides?.enabled || guides?.canvasSnapEnabled ) {
				const probe = { id: this.layer?.id, type: 'rectangle', x: point.x, y: point.y, width: 0, height: 0, strokeWidth: 0 };
				const { x, y } = guides.calculateSnappedPosition( probe, point.x, point.y, this.editor.layers );
				return { x, y };
			}
			return point;
		}

		pointer( e ) {
			if ( e.type === 'pointercancel' || e.type === 'lostpointercapture' ) {
				if ( this.drag?.id === e.pointerId ) {
					this.points = this.drag.before.points;
					this.drag = null;
					this.cm.smartGuidesController?.clearGuides();
					this.updatePointHistoryButtons();
					this.refresh();
				}
				return;
			}
			if ( this.drag && ( this.drag.id !== e.pointerId || e.type === 'pointerdown' ) ) {
				return;
			}
			const p = this.cm.getMousePoint( e );
			const reach = ( e.pointerType === 'touch' ? 14 : 7 ) * this.scale();
			if ( e.type === 'dblclick' ) {
				if ( !this.layer ) {
					// Only the browser's actual double-click can coalesce nearby presses.
					if ( this.duplicate && valid( this.points.slice( 0, -1 ) ) ) {
						this.points.pop();
					}
					this.finish();
				}
				return;
			}
			if ( e.type === 'pointerdown' && e.button === 0 ) {
				this.canvas.focus( { preventScroll: true } );
				if ( this.layer ) {
					this.pick( p, reach, e.pointerId );
				} else if ( this.points.length >= 3 && distance( p, this.points[ 0 ] ) <= reach ) {
					this.finish();
				} else {
					const target = this.snap( p );
					const last = this.points[ this.points.length - 1 ];
					this.duplicate = false;
					if ( this.points.length < limit && ( !last || distance( target, last ) > 0 ) ) {
						this.duplicate = last && distance( target, last ) < 3 * this.scale();
						this.points.push( target );
					}
					this.preview = null;
				}
			} else if ( e.type === 'pointermove' && !this.layer && this.points.length < limit ) {
				this.preview = this.snap( p );
			} else if ( e.pointerId === this.drag?.id && this.drag ) {
				const before = this.drag.before;
				this.points[ this.selected ] = distance( p, this.drag.pointer ) === 0 ?
					before.points[ this.selected ] : this.snap( p );
				if ( e.type !== 'pointermove' ) {
					this.drag = null;
					this.recordPointEdit( before );
					this.updatePointHistoryButtons();
				}
			} else {
				return;
			}
			this.refresh();
		}

		pick( p, reach, id ) {
			let min = reach;
			this.selected = -1;
			this.edge = null;
			this.points.forEach( ( point, i ) => {
				const d = distance( point, p );
				if ( d <= min ) {
					this.selected = i;
					min = d;
				}
			} );
			if ( this.selected >= 0 ) {
				this.canvas.setPointerCapture( id );
				this.drag = { id, pointer: p, before: this.pointSnapshot() };
				this.updatePointHistoryButtons();
			} else {
				const edge = closestEdge( this.points, p );
				if ( edge && edge.distance <= reach ) {
					this.edge = edge;
				}
			}
		}

		back() {
			this.points.pop();
			this.preview = null;
			this.refresh();
		}

		insert() {
			if ( !this.drag && this.edge && this.points.length < limit ) {
				const before = this.pointSnapshot();
				this.selected = this.edge.i + 1;
				this.points.splice( this.selected, 0, this.edge.point );
				this.edge = null;
				this.recordPointEdit( before );
				this.updatePointHistoryButtons();
				this.refresh();
			}
		}

		drop() {
			if ( !this.drag && this.selected >= 0 && this.points.length > 3 ) {
				const before = this.pointSnapshot();
				this.points.splice( this.selected, 1 );
				this.selected %= this.points.length;
				this.recordPointEdit( before );
				this.updatePointHistoryButtons();
				this.refresh();
			}
		}

		// Existing-shape edits remain private until Done. Snapshot the coordinates
		// (vertices are replaced, never mutated) and the point/edge selection.
		pointSnapshot() {
			return { points: this.points.slice(), selected: this.selected, edge: this.edge };
		}

		recordPointEdit( before ) {
			if ( samePoints( before.points, this.points ) ) {
				return;
			}
			this.undoPoints.push( before );
			const max = this.editor.historyManager?.maxHistorySteps || 50;
			if ( this.undoPoints.length > max ) {
				this.undoPoints.shift();
			}
			this.redoPoints = [];
		}

		canUndo() {
			return !this.drag && this.undoPoints.length > 0 &&
				!this.cm.interactionController?.shouldBlockInteraction();
		}

		canRedo() {
			return !this.drag && this.redoPoints.length > 0 &&
				!this.cm.interactionController?.shouldBlockInteraction();
		}

		undoEdit() {
			return this.canUndo() && this.restorePointEdit( this.undoPoints, this.redoPoints );
		}

		redoEdit() {
			return this.canRedo() && this.restorePointEdit( this.redoPoints, this.undoPoints );
		}

		restorePointEdit( from, to ) {
			to.push( this.pointSnapshot() );
			const { points, selected, edge } = from.pop();
			this.points = points;
			this.selected = selected;
			this.edge = edge;
			this.cm.smartGuidesController?.clearGuides();
			this.refresh();
			this.updatePointHistoryButtons();
			return true;
		}

		updatePointHistoryButtons() {
			this.editor.historyManager?.updateUndoRedoButtons?.();
		}

		refresh() {
			if ( this.cm.freeformTool !== this ) {
				return;
			}
			const full = this.points.length >= limit;
			this.done.disabled = !!this.drag || !valid( this.points );
			if ( this.layer ) {
				this.add.disabled = !this.edge || full;
				this.remove.disabled = !!this.drag || this.selected < 0 || this.points.length <= 3;
			} else {
				this.undo.disabled = !this.points.length;
			}
			const help = full ? message( 'limit', 'Point limit reached. Finish the shape or undo a point.' ) :
				this.layer ? ( this.selected < 0 ? '' : ( this.selected + 1 ) + ' / ' + this.points.length ) :
					message( 'help', 'Click to add a point. Select the first point or press Enter to close. Esc cancels.' );
			if ( this.hint.textContent !== help ) {
				this.hint.textContent = help;
			}
			this.cm.redraw();
		}

		polygon() {
			if ( this.layer ) {
				return { ...this.layer, points: geometry().fromWorld( this.points, this.layer.rotation ) };
			}
			const style = this.cm.currentStyle || {};
			return {
				type: 'path', freeform: true, points: this.points,
				fill: style.fill ?? 'transparent', stroke: style.color || '#000000',
				strokeWidth: style.strokeWidth ?? 2, cornerRadius: 0
			};
		}

		// A redraw can contain cloned layers or just a subset. Compare authored
		// coordinates, so editing another layer cannot discard or overwrite points.
		matches( live ) {
			return live?.freeform && !live.locked && !this.editor.isLayerEffectivelyLocked?.( live ) &&
				live.rotation === this.layer.rotation && live.points.length === this.original.length &&
				live.points.every( ( p, i ) => p.x === this.original[ i ].x && p.y === this.original[ i ].y );
		}

		previewLayers( layers ) {
			if ( !this.layer ) {
				return layers;
			}
			return layers.map( item => item.id === this.layer.id && this.matches( item ) ?
				{ ...item, points: this.polygon().points } : item );
		}

		paint( ctx ) {
			const unit = this.scale();
			const points = this.preview ? this.points.concat( this.preview ) : this.points;
			if ( !points.length ) {
				return;
			}
			ctx.save();
			ctx.globalAlpha = 1;
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo( points[ 0 ].x, points[ 0 ].y );
			for ( const p of points.slice( 1 ) ) {
				ctx.lineTo( p.x, p.y );
			}
			ctx.closePath();
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 3 * unit;
			ctx.stroke();
			ctx.lineWidth = 1.5 * unit;
			ctx.strokeStyle = '#164fa0';
			ctx.setLineDash( [ 4 * unit, 3 * unit ] );
			ctx.stroke();
			ctx.setLineDash( [] );
			const marker = ( p, active ) => {
				ctx.beginPath();
				ctx.arc( p.x, p.y, ( active ? 6 : 4 ) * unit, 0, 2 * Math.PI );
				ctx.fillStyle = active ? '#164fa0' : '#fff';
				ctx.fill();
				ctx.strokeStyle = active ? '#fff' : '#164fa0';
				ctx.stroke();
			};
			this.points.forEach( ( p, i ) => marker( p, i === ( this.layer ? this.selected : 0 ) ) );
			if ( this.edge ) {
				marker( this.edge.point, true );
			}
			ctx.restore();
		}

		prepareSave() {
			if ( !this.layer && !this.points.length ) {
				this.cancel();
				return true;
			}
			if ( this.drag || !this.finish() ) {
				this.canvas.focus( { preventScroll: true } );
				return false;
			}
			return true;
		}

		finish() {
			if ( this.cm.freeformTool !== this || this.drag || !valid( this.points ) ) {
				return false;
			}
			const polygon = this.polygon();
			const live = this.layer && this.editor.getLayerById( this.layer.id );
			const changed = this.layer && !samePoints( this.originalWorld, this.points );
			if ( changed && !this.matches( live ) ) {
				return false;
			}
			this.destroy();
			if ( !this.layer ) {
				this.editor.addLayer( polygon );
				this.editor.setCurrentTool( 'pointer' );
			} else if ( changed ) {
				this.editor.updateLayer( live.id, { points: polygon.points }, { discrete: true } );
			}
			this.cm.redraw();
			return true;
		}

		cancel() {
			this.destroy();
			if ( !this.layer ) {
				this.editor.setCurrentTool( 'pointer' );
			}
			this.cm.redraw();
		}

		destroy() {
			this.events.abort();
			this.dockObserver?.disconnect();
			this.bar.remove();
			this.canvas.classList.remove( 'layers-freeform-active' );
			if ( this.tabIndex === null ) {
				this.canvas.removeAttribute( 'tabindex' );
			} else {
				this.canvas.setAttribute( 'tabindex', this.tabIndex );
			}
			this.cm.smartGuidesController?.clearGuides();
			this.cm.freeformTool = null;
			if ( this.layer ) {
				this.updatePointHistoryButtons();
			}
		}
	}

	window.Layers = window.Layers || {};
	window.Layers.FreeformPolygonTool = FreeformPolygonTool;
}() );
