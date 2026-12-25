/**
 * GradientEditor - UI component for editing gradient fills
 *
 * Provides controls for:
 * - Fill type selection (solid/linear/radial)
 * - Gradient angle (for linear)
 * - Gradient center position (for radial)
 * - Color stop editor
 * - Preset gradients
 *
 * @module GradientEditor
 */
( function () {
	'use strict';

	// Gives each fill type select a unique ID for its label.
	let gradientSelectCount = 0;

	/**
	 * Get message text with fallback
	 * @param {string} key - Message key
	 * @param {string} fallback - Fallback text
	 * @return {string} Message text
	 */
	function msg( key, fallback ) {
		if ( typeof mw !== 'undefined' && mw.message ) {
			const message = mw.message( key );
			if ( message.exists() ) {
				return message.text();
			}
		}
		return fallback;
	}

	/**
	 * Get EventTracker class
	 * @private
	 * @return {Function|null} EventTracker constructor
	 */
	function getEventTracker() {
		return window.Layers?.EventTracker || null;
	}

	/**
	 * GradientEditor class
	 */
	class GradientEditor {
		/**
		 * Create a gradient editor
		 * @param {Object} options - Configuration options
		 * @param {Object} options.layer - Layer being edited
		 * @param {Function} options.onChange - Callback when gradient changes
		 * @param {HTMLElement} options.container - Container element
		 */
		constructor( options ) {
			this.layer = options.layer;
			this.onChange = options.onChange;
			this.onFillTypeChange = options.onFillTypeChange || null;
			this.isCurrent = options.isCurrent || ( () => true );
			this._destroyed = false;
			this.container = options.container;
			this.currentGradient = this.layer.gradient ? this._cloneGradient( this.layer.gradient ) : null;
			this.fillType = this._determineFillType();

			// Create EventTracker for listener cleanup
			const EventTracker = getEventTracker();
			this.eventTracker = EventTracker ? new EventTracker() : null;

			this._build();
		}

		/**
		 * Determine current fill type
		 * @private
		 * @return {string} 'solid', 'linear', or 'radial'
		 */
		_determineFillType() {
			if ( this.layer.gradient && this.layer.gradient.type ) {
				return this.layer.gradient.type;
			}
			return 'solid';
		}

		/**
		 * Clone a gradient object
		 * @private
		 * @param {Object} gradient - Gradient to clone
		 * @return {Object} Cloned gradient
		 */
		_cloneGradient( gradient ) {
			if ( !gradient ) {
				return null;
			}
			// Linear gradients have no centre and radial ones no angle; an undefined key is not JSON.
			const clone = {
				type: gradient.type,
				colors: gradient.colors ? gradient.colors.map( ( c ) => ( { offset: c.offset, color: c.color } ) ) : []
			};
			for ( const key of [ 'angle', 'centerX', 'centerY', 'radius' ] ) {
				if ( gradient[ key ] !== undefined ) {
					clone[ key ] = gradient[ key ];
				}
			}
			return clone;
		}

		/**
		 * Add event listener with tracking for cleanup
		 * @private
		 * @param {EventTarget} element - Element to attach listener to
		 * @param {string} type - Event type
		 * @param {Function} handler - Handler function
		 */
		_addListener( element, type, handler ) {
			const generation = this._controlGeneration;
			const activeHandler = ( event ) => {
				if ( !this._destroyed && generation === this._controlGeneration && this.isCurrent() ) {
					handler( event );
				}
			};
			if ( this.eventTracker ) {
				this.eventTracker.add( element, type, activeHandler );
			} else {
				element.addEventListener( type, activeHandler );
			}
		}

		/**
		 * Build the editor UI
		 * @private
		 */
		_build() {
			this._controlGeneration = ( this._controlGeneration || 0 ) + 1;
			if ( this.eventTracker ) {
				this.eventTracker.destroy();
				const EventTracker = getEventTracker();
				this.eventTracker = EventTracker ? new EventTracker() : null;
			}
			const active = document.activeElement;
			const button = this.container.contains( active ) &&
				[ '.gradient-preset-swatch', '.gradient-add-stop', '.gradient-stop-delete' ]
					.find( ( selector ) => active.matches( selector ) );
			const index = button && Array.from( this.container.querySelectorAll( button ) ).indexOf( active );
			this.container.innerHTML = '';
			this.container.className = 'gradient-editor';

			this._buildFillTypeSelector();

			if ( this.fillType !== 'solid' ) {
				this._buildGradientControls();
			}
			if ( button && document.activeElement === document.body ) {
				// After removal focus the next colour, or the preceding one at the end.
				const targets = this.container.querySelectorAll(
					button === '.gradient-stop-delete' ? '.gradient-stop-color' : button
				);
				const target = targets[ Math.min( index, targets.length - 1 ) ];
				if ( target ) {
					target.focus();
					target.scrollIntoView?.( { block: 'nearest', inline: 'nearest' } );
				}
			}
		}

		/**
		 * Build fill type selector
		 * @private
		 */
		_buildFillTypeSelector() {
			const row = document.createElement( 'div' );
			row.className = 'property-field';

			const label = document.createElement( 'label' );
			label.textContent = msg( 'layers-prop-fill-type', 'Fill Type' );

			const select = document.createElement( 'select' );
			select.className = 'gradient-type-select';
			select.id = 'layers-gradient-type-' + ( ++gradientSelectCount );
			label.htmlFor = select.id;

			const options = [
				{ value: 'solid', text: msg( 'layers-fill-solid', 'Solid Color' ) },
				{ value: 'linear', text: msg( 'layers-fill-linear', 'Linear Gradient' ) },
				{ value: 'radial', text: msg( 'layers-fill-radial', 'Radial Gradient' ) }
			];

			options.forEach( ( opt ) => {
				const optionEl = document.createElement( 'option' );
				optionEl.value = opt.value;
				optionEl.textContent = opt.text;
				if ( opt.value === this.fillType ) {
					optionEl.selected = true;
				}
				select.appendChild( optionEl );
			} );

			this._addListener( select, 'change', this._onFillTypeChange.bind( this ) );

			row.appendChild( label );
			row.appendChild( select );
			this.container.appendChild( row );
		}

		/**
		 * Build gradient-specific controls
		 * @private
		 */
		_buildGradientControls() {
			// Preset selector
			this._buildPresetSelector();

			// Angle control (linear only)
			if ( this.fillType === 'linear' ) {
				this._buildAngleControl();
			}

			// Center controls (radial only)
			if ( this.fillType === 'radial' ) {
				this._buildRadialControls();
			}

			// Color stops editor
			this._buildColorStopsEditor();
		}

		/**
		 * Build preset gradient selector
		 * @private
		 */
		_buildPresetSelector() {
			const row = document.createElement( 'div' );
			row.className = 'property-field gradient-presets';

			const label = document.createElement( 'label' );
			label.textContent = msg( 'layers-gradient-preset', 'Preset' );

			const presetContainer = document.createElement( 'div' );
			presetContainer.className = 'gradient-preset-swatches';

			const presets = this._getPresets();
			const presetNames = Object.keys( presets );

			presetNames.forEach( ( name ) => {
				const preset = presets[ name ];
				const swatch = document.createElement( 'button' );
				swatch.type = 'button';
				swatch.className = 'gradient-preset-swatch';
				swatch.title = name.charAt( 0 ).toUpperCase() + name.slice( 1 );
				swatch.style.background = this._gradientToCss( preset );

				this._addListener( swatch, 'click', () => {
					this._applyPreset( preset );
				} );

				presetContainer.appendChild( swatch );
			} );

			row.appendChild( label );
			row.appendChild( presetContainer );
			this.container.appendChild( row );
		}

		/**
		 * Get gradient presets
		 * @private
		 * @return {Object} Map of preset names to gradient definitions
		 */
		_getPresets() {
			if ( typeof window !== 'undefined' && window.Layers &&
				window.Layers.Renderers && window.Layers.Renderers.GradientRenderer ) {
				return window.Layers.Renderers.GradientRenderer.getPresets();
			}
			// Fallback presets
			return {
				'sunset': {
					type: 'linear', angle: 180,
					colors: [ { offset: 0, color: '#ff512f' }, { offset: 1, color: '#f09819' } ]
				},
				'ocean': {
					type: 'linear', angle: 135,
					colors: [ { offset: 0, color: '#2193b0' }, { offset: 1, color: '#6dd5ed' } ]
				},
				'forest': {
					type: 'linear', angle: 90,
					colors: [ { offset: 0, color: '#134e5e' }, { offset: 1, color: '#71b280' } ]
				}
			};
		}

		/**
		 * Convert gradient definition to CSS
		 * @private
		 * @param {Object} gradient - Gradient definition
		 * @return {string} CSS gradient string
		 */
		_gradientToCss( gradient ) {
			if ( !gradient || !gradient.colors || gradient.colors.length < 2 ) {
				return '#cccccc';
			}

			const stops = gradient.colors
				.map( ( c ) => c.color + ' ' + ( c.offset * 100 ) + '%' )
				.join( ', ' );

			if ( gradient.type === 'radial' ) {
				return 'radial-gradient(circle, ' + stops + ')';
			}

			const angle = ( gradient.angle || 0 ) + 90; // CSS uses different angle convention
			return 'linear-gradient(' + angle + 'deg, ' + stops + ')';
		}

		/**
		 * Apply a preset gradient
		 * @private
		 * @param {Object} preset - Preset gradient definition
		 */
		_applyPreset( preset ) {
			const cloned = this._cloneGradient( preset );
			// Validate preset structure before applying
			if ( !cloned || !Array.isArray( cloned.colors ) || cloned.colors.length < 2 ) {
				return;
			}
			// Ensure color stops have valid offsets
			for ( const stop of cloned.colors ) {
				if ( typeof stop.offset !== 'number' || stop.offset < 0 || stop.offset > 1 ) {
					return;
				}
			}
			this.currentGradient = cloned;
			this.currentGradient.type = this.fillType; // Keep current type

			this._notifyChange();
			this._build(); // Rebuild to update controls
		}

		/**
		 * Build angle control for linear gradients
		 * @private
		 */
		_buildAngleControl() {
			const row = document.createElement( 'div' );
			row.className = 'property-field';

			const label = document.createElement( 'label' );
			label.textContent = msg( 'layers-gradient-angle', 'Angle' );
			label.setAttribute( 'for', 'gradient-angle-input' );

			const input = document.createElement( 'input' );
			input.type = 'range';
			input.id = 'gradient-angle-input';
			input.min = 0;
			input.max = 360;
			input.step = 15;
			input.value = this.currentGradient && this.currentGradient.angle !== undefined ?
				this.currentGradient.angle : 90;
			input.className = 'gradient-angle-slider';

			const valueDisplay = document.createElement( 'span' );
			valueDisplay.className = 'gradient-angle-value';
			valueDisplay.textContent = input.value + '°';

			this._addListener( input, 'input', ( e ) => {
				const angle = parseInt( e.target.value, 10 );
				valueDisplay.textContent = angle + '°';
				if ( this.currentGradient ) {
					this.currentGradient.angle = angle;
					this._notifyChange();
				}
			} );

			row.appendChild( label );
			row.appendChild( input );
			row.appendChild( valueDisplay );
			this.container.appendChild( row );
		}

		/**
		 * Build radial gradient controls
		 * @private
		 */
		_buildRadialControls() {
			this._buildRadialControl( 'radius', 'radius', msg( 'layers-gradient-radius', 'Radius' ), 2, 0.7 );
			this._buildRadialControl( 'centerX', 'center-x', msg( 'layers-gradient-center-x', 'Center X' ), 1, 0.5 );
			this._buildRadialControl( 'centerY', 'center-y', msg( 'layers-gradient-center-y', 'Center Y' ), 1, 0.5 );
		}

		/** Build a labelled range and exact percentage entry without materialising omitted defaults. */
		_buildRadialControl( key, name, text, maximum, fallback ) {
			const row = document.createElement( 'div' );
			row.className = 'property-field gradient-percent-field';
			const id = 'gradient-' + name + '-' + gradientSelectCount;
			const label = document.createElement( 'label' );
			label.textContent = text; label.id = id + '-label'; label.htmlFor = id;
			const range = document.createElement( 'input' );
			range.type = 'range'; range.id = id; range.min = 0; range.max = maximum; range.step = 'any';
			range.className = 'gradient-' + name + '-slider gradient-percent-slider';
			const number = document.createElement( 'input' );
			number.type = 'number'; number.min = 0; number.max = maximum * 100; number.step = 'any';
			number.className = 'gradient-' + name + '-number gradient-percent-number';
			number.setAttribute( 'aria-labelledby', label.id );
			const unit = document.createElement( 'span' );
			unit.id = id + '-unit'; unit.textContent = '%'; unit.className = 'gradient-percent-unit';
			number.setAttribute( 'aria-describedby', unit.id );
			const display = ( value, writeNumber = true ) => {
				range.value = String( value );
				const percentage = String( Math.round( value * 1e8 ) / 1e6 );
				if ( writeNumber ) { number.value = percentage; }
				range.setAttribute( 'aria-valuetext', percentage + '%' );
			};
			const current = () => this.currentGradient && this.currentGradient[ key ] !== undefined ?
				this.currentGradient[ key ] : fallback;
			const update = ( input, percentage ) => {
				if ( input.value === '' || !Number.isFinite( input.valueAsNumber ) ) { return; }
				const value = Math.max( 0, Math.min( maximum, input.valueAsNumber / ( percentage ? 100 : 1 ) ) );
				// Keep the number's editing buffer, including a decimal point being typed.
				display( value, input !== number );
				if ( this.currentGradient ) { this.currentGradient[ key ] = value; this._notifyChange(); }
			};
			display( current() );
			this._addListener( range, 'input', () => update( range, false ) );
			this._addListener( number, 'input', () => update( number, true ) );
			this._addListener( number, 'change', () => display( current() ) );
			row.append( label, range, number, unit ); this.container.appendChild( row );
		}

		/**
		 * Build color stops editor
		 * @private
		 */
		_buildColorStopsEditor() {
			const container = document.createElement( 'div' );
			container.className = 'gradient-stops-editor';

			const header = document.createElement( 'div' );
			header.className = 'gradient-stops-header';

			const headerLabel = document.createElement( 'label' );
			headerLabel.textContent = msg( 'layers-gradient-colors', 'Colors' );

			const addButton = document.createElement( 'button' );
			addButton.type = 'button';
			addButton.className = 'gradient-add-stop';
			addButton.textContent = '+';
			addButton.title = msg( 'layers-gradient-add-stop', 'Add color stop' );
			this._addListener( addButton, 'click', this._addColorStop.bind( this ) );

			header.appendChild( headerLabel );
			header.appendChild( addButton );
			container.appendChild( header );

			// Color stops list
			const stopsList = document.createElement( 'div' );
			stopsList.className = 'gradient-stops-list';

			const colors = ( this.currentGradient && this.currentGradient.colors ) || [
				{ offset: 0, color: '#ffffff' },
				{ offset: 1, color: '#000000' }
			];

			colors.forEach( ( stop, index ) => {
				const stopRow = this._createColorStopRow( stop, index, colors.length );
				stopsList.appendChild( stopRow );
			} );

			container.appendChild( stopsList );
			this.container.appendChild( container );
			this.stopsListEl = stopsList;
		}

		/**
		 * Create a color stop row
		 * @private
		 * @param {Object} stop - Color stop { offset, color }
		 * @param {number} index - Stop index
		 * @param {number} totalStops - Total number of stops
		 * @return {HTMLElement} Stop row element
		 */
		_createColorStopRow( stop, index, totalStops ) {
			const row = document.createElement( 'div' );
			row.className = 'gradient-stop-row';
			row.dataset.index = index;

			// Color input
			const colorInput = document.createElement( 'input' );
			colorInput.type = 'color';
			colorInput.value = stop.color || '#000000';
			colorInput.className = 'gradient-stop-color';
			const name = ( key, fallback ) => msg( key, fallback ).replace( '$1', String( index + 1 ) );
			colorInput.setAttribute( 'aria-label', name( 'layers-gradient-stop-color', 'Color for stop $1' ) );
			this._addListener( colorInput, 'input', ( e ) => {
				this._updateColorStop( index, 'color', e.target.value );
			} );

			// Offset slider
			const offsetInput = document.createElement( 'input' );
			offsetInput.type = 'range';
			offsetInput.min = 0;
			offsetInput.max = 100;
			offsetInput.value = Math.round( ( stop.offset || 0 ) * 100 );
			offsetInput.className = 'gradient-stop-offset';
			offsetInput.setAttribute( 'aria-label', name( 'layers-gradient-stop-position', 'Position of color stop $1' ) );
			offsetInput.setAttribute( 'aria-valuetext', offsetInput.value + '%' );
			this._addListener( offsetInput, 'input', ( e ) => {
				const offset = parseInt( e.target.value, 10 ) / 100;
				offsetValue.textContent = e.target.value + '%';
				offsetInput.setAttribute( 'aria-valuetext', offsetValue.textContent );
				this._updateColorStop( index, 'offset', offset );
			} );

			const offsetValue = document.createElement( 'span' );
			offsetValue.className = 'gradient-stop-offset-value';
			offsetValue.textContent = offsetInput.value + '%';

			// Delete button (only if more than 2 stops)
			const deleteButton = document.createElement( 'button' );
			deleteButton.type = 'button';
			deleteButton.className = 'gradient-stop-delete';
			deleteButton.textContent = '×';
			deleteButton.title = msg( 'layers-gradient-remove-stop', 'Remove color stop' );
			deleteButton.setAttribute( 'aria-label', name( 'layers-gradient-stop-delete', 'Remove color stop $1' ) );
			deleteButton.disabled = totalStops <= 2;
			this._addListener( deleteButton, 'click', () => {
				this._removeColorStop( index );
			} );

			row.appendChild( colorInput );
			row.appendChild( offsetInput );
			row.appendChild( offsetValue );
			row.appendChild( deleteButton );

			return row;
		}

		/**
		 * Add a new color stop
		 * @private
		 */
		_addColorStop() {
			if ( !this.currentGradient ) {
				return;
			}
			if ( !this.currentGradient.colors ) {
				this.currentGradient.colors = [];
			}
			if ( this.currentGradient.colors.length >= 10 ) {
				return; // Max 10 stops
			}

			// Add a stop at 50% with a mid-gray color
			this.currentGradient.colors.push( { offset: 0.5, color: '#888888' } );

			// Sort by offset
			this.currentGradient.colors.sort( ( a, b ) => a.offset - b.offset );

			this._notifyChange();
			this._build(); // Rebuild UI
		}

		/**
		 * Remove a color stop
		 * @private
		 * @param {number} index - Stop index
		 */
		_removeColorStop( index ) {
			if ( !this.currentGradient || !this.currentGradient.colors ) {
				return;
			}
			if ( this.currentGradient.colors.length <= 2 ) {
				return; // Need at least 2 stops
			}

			this.currentGradient.colors.splice( index, 1 );
			this._notifyChange();
			this._build(); // Rebuild UI
		}

		/**
		 * Update a color stop property
		 * @private
		 * @param {number} index - Stop index
		 * @param {string} prop - Property name ('color' or 'offset')
		 * @param {*} value - New value
		 */
		_updateColorStop( index, prop, value ) {
			if ( !this.currentGradient || !this.currentGradient.colors ) {
				return;
			}
			if ( index >= 0 && index < this.currentGradient.colors.length ) {
				this.currentGradient.colors[ index ][ prop ] = value;
				this._notifyChange();
			}
		}

		/**
		 * Handle fill type change
		 * @private
		 * @param {Event} e - Change event
		 */
		_onFillTypeChange( e ) {
			// Type selection is discrete: publish it before the parent rebuilds this control.
			// Keep slider/stop updates debounced, but never let an old timer undo the selection.
			if ( this._notifyTimeout ) {
				clearTimeout( this._notifyTimeout );
				this._notifyTimeout = null;
			}
			const newType = e.target.value;
			const previousType = this.fillType;
			this.fillType = newType;

			if ( newType === 'solid' ) {
				this.currentGradient = null;
				this.onChange( { gradient: null } );
			} else {
				if ( !this.currentGradient ) {
					// Create default gradient using current fill color
					const startColor = this.layer.fill || '#ffffff';
					this.currentGradient = {
						type: newType,
						colors: [
							{ offset: 0, color: startColor },
							{ offset: 1, color: '#000000' }
						]
					};
					if ( newType === 'linear' ) {
						this.currentGradient.angle = 90;
					} else {
						this.currentGradient.centerX = 0.5;
						this.currentGradient.centerY = 0.5;
						this.currentGradient.radius = 0.7;
					}
				} else {
					this.currentGradient.type = newType;
				}
				if ( this.onChange ) {
					this.onChange( { gradient: this._cloneGradient( this.currentGradient ) } );
				}
			}

			// Notify parent to refresh UI if switching between solid and gradient
			const wasSolid = previousType === 'solid';
			const isSolid = newType === 'solid';
			if ( wasSolid !== isSolid && this.onFillTypeChange ) {
				this.onFillTypeChange();
			}

			const focused = document.activeElement === e.target;
			this._build();
			if ( focused && document.activeElement === document.body ) {
				this.container.querySelector( '.gradient-type-select' ).focus();
			}
		}

		/**
		 * Notify parent of gradient change
		 * @private
		 */
		_notifyChange() {
			if ( this.onChange ) {
				// Debounce to prevent flooding undo history during slider drags.
				// Slider 'input' events fire many times per second; we batch them
				// so only one undo entry is created per interaction.
				if ( this._notifyTimeout ) {
					clearTimeout( this._notifyTimeout );
				}
				this._notifyTimeout = setTimeout( () => {
					this.settle( true );
				}, 150 );
			}
		}

		settle( commit ) {
			const pending = this._notifyTimeout;
			clearTimeout( pending );
			this._notifyTimeout = null;
			if ( pending && commit && !this._destroyed && this.isCurrent() && this.onChange ) {
				this.onChange( { gradient: this._cloneGradient( this.currentGradient ) } );
				return true;
			}
			return false;
		}

		/**
		 * Destroy the editor
		 */
		destroy() {
			this.settle( false );
			this._destroyed = true;
			// Clear pending debounce timer
			if ( this._notifyTimeout ) {
				clearTimeout( this._notifyTimeout );
				this._notifyTimeout = null;
			}

			// Clean up event listeners first
			if ( this.eventTracker ) {
				this.eventTracker.destroy();
				this.eventTracker = null;
			}

			if ( this.container ) {
				this.container.innerHTML = '';
			}
			this.layer = null;
			this.onChange = null;
			this.onFillTypeChange = null;
			this.container = null;
			this.currentGradient = null;
			this.stopsListEl = null;
		}
	}

	// Export to window namespace
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.UI = window.Layers.UI || {};
		window.Layers.UI.GradientEditor = GradientEditor;
	}

	// CommonJS export for testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = GradientEditor;
	}
}() );
