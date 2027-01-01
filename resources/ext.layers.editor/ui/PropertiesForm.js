/**
 * Builds editor controls and delegates reusable property groups.
 * @see PropertyBuilders for the extracted builders
 */
( function () {
	'use strict';

	/** Numeric tolerance with a fallback for standalone use. @return {number} */
	function getIntegerEpsilon() {
		return window.Layers?.MathUtils?.MATH?.INTEGER_EPSILON ?? 1e-9;
	}

	const ColorPickerDialog = window.Layers?.UI?.ColorPickerDialog || window.ColorPickerDialog;

	/** Resolve lazy-loaded builders. @return {Object|null} */
	function getPropertyBuilders() {
		return window.Layers?.UI?.PropertyBuilders || null;
	}

	/** Factory for layer property editing forms. @namespace */
	const PropertiesForm = {};

	/** Translated label with fallback. @return {string} */
	function msg( key, fallback ) {
		if ( typeof window.layersMessages?.get === 'function' ) {
			return window.layersMessages.get( key, fallback );
		}
		return fallback || '';
	}

	/** Format a number with at most 1 decimal place @return {string} */
	function formatOneDecimal( num ) {
		if ( typeof num !== 'number' || isNaN( num ) ) {
			return '';
		}
		const isInt = Math.abs( num - Math.round( num ) ) < getIntegerEpsilon();
		return isInt ? String( Math.round( num ) ) : num.toFixed( 1 );
	}

	/** Debounce delay for number inputs in milliseconds @constant {number} */
	const DEBOUNCE_DELAY = 100;

	/** Cancelable number-input debounce. @return {Function} */
	function debounce( fn, delay ) {
		let timer = null;
		const debounced = value => {
			debounced.cancel();
			timer = setTimeout( () => {
				timer = null;
				fn( value );
			}, delay );
		};
		debounced.cancel = () => {
			clearTimeout( timer );
			timer = null;
		};
		return debounced;
	}

	/**
	 * Safe error logging
	 * @param {...*} args - Arguments to log
	 */
	function logError( ...args ) {
		if ( window.mw && window.mw.log && typeof window.mw.log.error === 'function' ) {
			args.unshift( '[PropertiesForm]' );
			window.mw.log.error( ...args );
		}
	}

	/**
	 * Create a text/number input field
	 * @param {Object} opts - Input options
	 * @param {string} opts.label - Label text
	 * @param {string} [opts.type='text'] - Input type
	 * @param {*} opts.value - Current value
	 * @param {string} [opts.prop] - Property name for data attribute
	 * @param {number} [opts.min] - Minimum value for number inputs
	 * @param {number} [opts.max] - Maximum value for number inputs
	 * @param {number} [opts.step] - Step value for number inputs
	 * @param {number} [opts.spinStep] - Increment for the native buttons and arrow keys
	 * @param {number} [opts.decimals] - Decimal places (1 for one decimal)
	 * @param {number} [opts.maxLength] - Max length for text inputs
	 * @param {Function} opts.onChange - Change callback
	 * @param {string} layerId - Layer ID for unique input IDs
	 * @param {HTMLElement} container - Container to append to
	 * @return {HTMLInputElement}
	 */
	PropertiesForm.addInput = function ( opts, layerId, container ) {
		const wrapper = document.createElement( 'div' );
		let wrapperClass = 'property-field';
		if ( opts.type === 'checkbox' ) {
			wrapperClass = 'property-field property-field--checkbox';
		} else if ( opts.type === 'textarea' ) {
			wrapperClass = 'property-field property-field--textarea';
			if ( opts.wide ) {
				wrapperClass += ' property-field--wide';
			}
		}
		wrapper.className = wrapperClass;
		const inputId = 'layer-prop-' + ( opts.prop || Math.random().toString( 36 ).slice( 2 ) ) + '-' + layerId;
		const labelEl = document.createElement( 'label' );
		labelEl.textContent = opts.label;
		labelEl.setAttribute( 'for', inputId );

		// Create input or textarea element based on type
		let input;
		if ( opts.type === 'textarea' ) {
			input = document.createElement( 'textarea' );
			input.rows = opts.rows || 3;
			if ( opts.maxLength !== undefined ) {
				input.maxLength = opts.maxLength;
			}
		} else {
			input = document.createElement( 'input' );
			input.type = opts.type || 'text';
			if ( opts.min !== undefined ) {
				input.min = String( opts.min );
			}
			if ( opts.max !== undefined ) {
				input.max = String( opts.max );
			}
			if ( opts.step !== undefined ) {
				input.step = String( opts.step );
			}
			if ( opts.decimals === 1 && input.type === 'number' && !input.step ) {
				input.step = '0.1';
			}
			if ( opts.maxLength !== undefined && input.type === 'text' ) {
				input.maxLength = opts.maxLength;
			}
		}

		input.id = inputId;
		input.value = ( opts.value !== undefined && opts.value !== null ) ? String( opts.value ) : '';

		// Set appropriate width for different input types
		if ( opts.type !== 'textarea' ) {
			if ( input.type === 'number' ) {
				input.style.width = '80px'; // Narrower for number inputs
			} else if ( input.type === 'text' && opts.prop !== 'text' ) {
				input.style.width = '120px'; // Moderate width for short text
			} else {
				input.style.width = '100%'; // Full width for long text content
			}
		}

		if ( opts.prop ) {
			input.setAttribute( 'data-prop', String( opts.prop ) );
		}
		if ( opts.decimals === 1 ) {
			input.setAttribute( 'data-decimals', '1' );
		}
		let lastValidValue = input.value;
		if ( opts.commitOnly && Number( input.value ) > opts.max ) {
			// Keep an untouched inherited value valid for native form validation.
			input.max = input.value;
		}
		const errorIndicator = document.createElement( 'span' );
		errorIndicator.className = 'property-field-error';

		const validateInput = function ( value, showError ) {
			let isValid = true;
			let errorMessage = '';
			const isTextarea = opts.type === 'textarea';
			const inputType = isTextarea ? 'text' : input.type;
			if ( inputType === 'number' ) {
				const num = parseFloat( value );
				if ( value.trim() === '' ) {
					isValid = false;
					errorMessage = mw.message( 'layers-input-required' ).text();
				} else if ( isNaN( num ) || ( opts.commitOnly && input.validity.stepMismatch ) ) {
					isValid = false;
					errorMessage = mw.message( 'layers-input-invalid-number' ).text();
				} else if ( opts.min !== undefined && num < parseFloat( opts.min ) ) {
					isValid = false;
					errorMessage = mw.message( 'layers-input-min-value', opts.min ).text();
				} else if ( opts.max !== undefined && num > parseFloat( opts.max ) &&
					!( opts.commitOnly && value === lastValidValue ) ) {
					isValid = false;
					errorMessage = mw.message( 'layers-input-max-value', opts.max ).text();
				}
			} else if ( inputType === 'text' || isTextarea ) {
				const textLength = value.length;
				const maxLength = opts.maxLength || ( isTextarea ? 5000 : 1000 );
				const warnLength = Math.floor( maxLength * 0.95 );
				if ( textLength > maxLength ) {
					isValid = false;
					errorMessage = mw.message( 'layers-input-text-too-long', maxLength ).text();
				} else if ( textLength > warnLength && showError ) {
					errorIndicator.textContent = mw.message( 'layers-input-char-limit-warning', textLength, maxLength ).text();
					errorIndicator.classList.add( 'show', 'warning' );
					input.classList.add( 'warning' );
					input.classList.remove( 'error' );
					return true;
				}
			}
			if ( isValid ) {
				input.classList.remove( 'error', 'warning' );
				errorIndicator.classList.remove( 'show', 'warning' );
				if ( !opts.commitOnly ) {
					lastValidValue = value;
				}
			} else if ( showError ) {
				input.classList.add( 'error' );
				input.classList.remove( 'warning' );
				errorIndicator.classList.remove( 'warning' );
				errorIndicator.textContent = errorMessage;
				errorIndicator.classList.add( 'show' );
			}
			return isValid;
		};

		const safeOnChange = function ( value ) {
			try {
				if ( typeof opts.onChange === 'function' ) {
					opts.onChange( value );
				}
			} catch ( error ) {
				logError( 'Error in onChange handler:', error );
				// Try to show user-friendly error
				if ( window.mw && window.mw.notify ) {
					mw.notify( 'Error updating layer property', { type: 'error' } );
				}
			}
		};

		const debouncedOnChange = debounce( value => {
			if ( opts.isCurrent?.() !== false ) { safeOnChange( value ); }
		}, DEBOUNCE_DELAY );

		const clamp = n => Math.max( opts.min ?? -Infinity, Math.min( opts.max ?? Infinity, n ) );
		// Keep the native decimal step for validation. Extend only a spin gesture,
		// including auto-repeat, so typing and pasting retain their precision.
		if ( opts.spinStep ) {
			let from;
			input.addEventListener( 'pointerdown', e => {
				from = e.button === 0 ? input.valueAsNumber : undefined;
			} );
			for ( const event of [ 'pointerup', 'pointercancel', 'keyup', 'blur' ] ) {
				input.addEventListener( event, () => {
					from = undefined;
				} );
			}
			input.addEventListener( 'keydown', e => {
				from = [ 'ArrowUp', 'ArrowDown' ].includes( e.key ) ? input.valueAsNumber : undefined;
			} );
			input.addEventListener( 'input', () => {
				const delta = input.valueAsNumber - from;
				if ( Math.abs( Math.abs( delta ) - opts.step ) < getIntegerEpsilon() && from <= opts.max ) {
					input.value = formatOneDecimal( clamp( from + Math.sign( delta ) * opts.spinStep ) );
					from = input.valueAsNumber;
				} else {
					from = undefined;
				}
			} );
		}

		input.addEventListener( 'input', function () {
			try {
				const value = input.value;
				const isTextarea = opts.type === 'textarea';
				const showWarnings = input.type === 'text' || isTextarea;
				const valid = validateInput( value, showWarnings );
				// Partial input must never replace an inherited value.
				if ( opts.commitOnly ) {
					return;
				}
				if ( input.type === 'number' ) {
					let n = parseFloat( value );
					if ( !isNaN( n ) ) {
						n = clamp( n );
						if ( opts.decimals === 1 ) {
							n = Math.round( n * 10 ) / 10;
							const s = formatOneDecimal( n );
							if ( input.value !== s ) {
								input.value = s;
							}
						}
						lastValidValue = input.value;
						if ( valid ) {
							// Use debounced version for number inputs to reduce render thrashing
							debouncedOnChange( n );
						}
					}
				} else if ( ( input.type === 'text' || isTextarea ) && valid ) {
					safeOnChange( value );
				}
			} catch ( error ) {
				logError( 'Error in input event handler:', error );
			}
		} );

		input.addEventListener( 'change', function () {
			try {
				const value = input.value;
				const isValid = validateInput( value, true );
				if ( opts.commitOnly && value === lastValidValue ) {
					return;
				}
				if ( isValid ) {
					if ( input.type === 'number' ) { debouncedOnChange.cancel(); }
					if ( opts.commitOnly ) {
						input.max = String( opts.max );
					}
					if ( input.type === 'number' && opts.decimals === 1 ) {
						const n = parseFloat( value );
						if ( !isNaN( n ) ) {
							const rounded = Math.round( n * 10 ) / 10;
							input.value = formatOneDecimal( rounded );
							safeOnChange( rounded );
						}
					} else if ( input.type === 'number' ) {
						const num = clamp( parseFloat( value ) );
						if ( !isNaN( num ) ) {
							input.value = String( num );
							safeOnChange( num );
						}
					} else if ( input.type === 'checkbox' ) {
						safeOnChange( input.checked );
					} else {
						safeOnChange( value );
					}
					lastValidValue = input.value;
				} else {
					setTimeout( function () {
						input.value = lastValidValue;
						validateInput( lastValidValue, false );
					}, 100 );
				}
			} catch ( error ) {
				logError( 'Error in change event handler:', error );
			}
		} );

		input.addEventListener( 'blur', function () {
			try {
				const value = input.value;
				const isValid = validateInput( value, true );
				if ( !isValid ) {
					input.value = lastValidValue;
					validateInput( lastValidValue, false );
				} else if ( input.type === 'number' && opts.decimals === 1 ) {
					const n = parseFloat( value );
					if ( !isNaN( n ) ) {
						const rounded = Math.round( n * 10 ) / 10;
						input.value = formatOneDecimal( rounded );
						lastValidValue = input.value;
					}
				}
			} catch ( error ) {
				logError( 'Error in blur event handler:', error );
			}
		} );

		if ( input.type === 'checkbox' ) {
			input.checked = !!opts.value;
		}
		// Handle disabled state
		if ( opts.disabled ) {
			input.disabled = true;
			input.classList.add( 'disabled' );
			wrapper.classList.add( 'property-field--disabled' );
		}
		wrapper.appendChild( labelEl );
		wrapper.appendChild( input );
		wrapper.appendChild( errorIndicator );
		container.appendChild( wrapper );
		return input;
	};

	/**
	 * Create a select dropdown field
	 * @param {Object} opts - Select options
	 * @param {string} opts.label - Label text
	 * @param {*} opts.value - Current value
	 * @param {Array<{value: string, text: string}>} opts.options - Options list
	 * @param {Function} opts.onChange - Change callback
	 * @param {string} layerId - Layer ID for unique input IDs
	 * @param {HTMLElement} container - Container to append to
	 * @return {HTMLSelectElement}
	 */
	PropertiesForm.addSelect = function ( opts, layerId, container ) {
		const wrapper = document.createElement( 'div' );
		wrapper.className = 'property-field';
		const inputId = 'layer-prop-select-' + ( opts.label || Math.random().toString( 36 ).slice( 2 ) ).replace( /\s+/g, '-' ) + '-' + layerId;
		const labelEl = document.createElement( 'label' );
		labelEl.textContent = opts.label;
		labelEl.setAttribute( 'for', inputId );
		const select = document.createElement( 'select' );
		select.id = inputId;
		( opts.options || [] ).forEach( ( o ) => {
			const opt = document.createElement( 'option' );
			opt.value = o.value;
			opt.textContent = o.text;
			if ( o.value === opts.value ) {
				opt.selected = true;
			}
			select.appendChild( opt );
		} );
		select.addEventListener( 'change', function () {
			opts.onChange( select.value );
		} );
		wrapper.appendChild( labelEl );
		wrapper.appendChild( select );
		container.appendChild( wrapper );
		return select;
	};

	/**
	 * Create a color picker field
	 * @param {Object} opts - Color picker options
	 * @param {string} opts.label - Label text
	 * @param {string} opts.value - Current color value
	 * @param {Function} opts.onChange - Change callback
	 * @param {Function} registerCleanup - Cleanup registration function
	 * @param {HTMLElement} container - Container to append to
	 * @return {HTMLButtonElement}
	 */
	PropertiesForm.addColorPicker = function ( opts, registerCleanup, container ) {
		const colorPickerStrings = {
			title: msg( 'layers-color-picker-title', 'Choose color' ),
			standard: msg( 'layers-color-picker-standard', 'Standard colors' ),
			saved: msg( 'layers-color-picker-saved', 'Saved colors' ),
			customSection: msg( 'layers-color-picker-custom-section', 'Custom color' ),
			none: msg( 'layers-color-picker-none', 'No fill (transparent)' ),
			emptySlot: msg( 'layers-color-picker-empty-slot', 'Empty slot - colors will be saved here automatically' ),
			cancel: msg( 'layers-color-picker-cancel', 'Cancel' ),
			apply: msg( 'layers-color-picker-apply', 'Apply' ),
			transparent: msg( 'layers-color-picker-transparent', 'Transparent' ),
			swatchTemplate: msg( 'layers-color-picker-color-swatch', 'Set color to $1' ),
			previewTemplate: msg( 'layers-color-picker-color-preview', 'Current color: $1' )
		};

		const wrapper = document.createElement( 'div' );
		wrapper.className = 'property-field property-field--color';
		const labelEl = document.createElement( 'label' );
		labelEl.textContent = opts.label;

		let colorButton;
		if ( ColorPickerDialog && typeof ColorPickerDialog.createColorButton === 'function' ) {
			colorButton = ColorPickerDialog.createColorButton( {
				color: opts.value,
				strings: colorPickerStrings,
				onClick: function () {
					const dialog = new ColorPickerDialog( {
						currentColor: opts.value,
						strings: colorPickerStrings,
						anchorElement: colorButton,
						registerCleanup: registerCleanup,
						onApply: function ( newColor ) {
							if ( opts.isCurrent && !opts.isCurrent() ) {
								return;
							}
							if ( newColor === opts.value || ( /^#[a-f0-9]+$/i.test( newColor ) && newColor.toLowerCase() === opts.value?.toLowerCase() ) ) {
								opts.onCancel?.();
								return;
							}
							opts.onChange( newColor );
							opts.value = newColor;
							ColorPickerDialog.updateColorButton( colorButton, newColor, colorPickerStrings );
						},
						onPreview: opts.onPreview,
						onCancel: opts.onCancel
					} );
					dialog.open();
				}
			} );
		} else {
			colorButton = document.createElement( 'button' );
			colorButton.type = 'button';
			colorButton.className = 'color-display-button';
			colorButton.style.width = '30px';
			colorButton.style.height = '30px';
			colorButton.style.border = '1px solid #ccc';
			colorButton.style.borderRadius = '4px';
			colorButton.style.cursor = 'pointer';
			colorButton.style.marginLeft = '8px';

			if ( !opts.value || opts.value === 'none' || opts.value === 'transparent' ) {
				colorButton.style.background = 'repeating-linear-gradient(45deg, #ff0000 0, #ff0000 4px, transparent 4px, transparent 8px)';
			} else {
				colorButton.style.background = opts.value;
			}
			colorButton.title = opts.value || colorPickerStrings.transparent;

			colorButton.addEventListener( 'click', function () {
				const input = document.createElement( 'input' );
				input.type = 'color';
				input.value = opts.value && opts.value !== 'none' ? opts.value : '#000000';
				input.style.position = 'absolute';
				input.style.opacity = '0';
				document.body.appendChild( input );
				input.addEventListener( 'change', function () {
					opts.onChange( input.value );
					opts.value = input.value;
					colorButton.style.background = input.value;
					colorButton.title = input.value;
					document.body.removeChild( input );
				} );
				input.addEventListener( 'blur', function () {
					if ( input.parentNode ) {
						document.body.removeChild( input );
					}
				} );
				input.click();
			} );
		}

		wrapper.appendChild( labelEl );
		wrapper.appendChild( colorButton );
		container.appendChild( wrapper );
		return colorButton;
	};

	/**
	 * Create a checkbox field
	 * @param {Object} opts - Checkbox options
	 * @param {string} opts.label - Label text
	 * @param {boolean} opts.value - Current checked state
	 * @param {Function} opts.onChange - Change callback
	 * @param {string} layerId - Layer ID for unique input IDs
	 * @param {HTMLElement} container - Container to append to
	 * @return {HTMLInputElement}
	 */
	PropertiesForm.addCheckbox = function ( opts, layerId, container ) {
		const wrapper = document.createElement( 'div' );
		wrapper.className = 'property-field property-field--checkbox';
		const inputId = 'layer-prop-check-' + ( opts.label || Math.random().toString( 36 ).slice( 2 ) ).replace( /\s+/g, '-' ) + '-' + layerId;
		const labelEl = document.createElement( 'label' );
		labelEl.textContent = opts.label;
		labelEl.setAttribute( 'for', inputId );
		const input = document.createElement( 'input' );
		input.type = 'checkbox';
		input.checked = !!( opts.checked !== undefined ? opts.checked : opts.value );
		input.addEventListener( 'focus', () => {
			if ( input.matches( ':focus-visible' ) && wrapper.scrollIntoView ) {
				wrapper.scrollIntoView( { block: 'nearest', inline: 'nearest' } );
			}
		} );
		input.id = inputId;
		input.addEventListener( 'change', function () {
			opts.onChange( input.checked );
		} );
		wrapper.appendChild( labelEl );
		wrapper.appendChild( input );
		container.appendChild( wrapper );
		return input;
	};

	/**
	 * Create a compound slider + number input field
	 * @param {Object} opts - Slider options
	 * @param {string} opts.label - Label text
	 * @param {number} opts.value - Current value
	 * @param {number} [opts.min=0] - Minimum value
	 * @param {number} [opts.max=100] - Maximum value
	 * @param {number} [opts.step=1] - Step value
	 * @param {Function} opts.onChange - Change callback
	 * @param {string} layerId - Layer ID for unique input IDs
	 * @param {HTMLElement} container - Container to append to
	 * @return {{number: HTMLInputElement, range: HTMLInputElement}}
	 */
	PropertiesForm.addSliderInput = function ( opts, layerId, container ) {
		const wrapper = document.createElement( 'div' );
		wrapper.className = 'property-field property-field--compound';
		const baseId = 'layer-prop-slider-' + ( opts.label || Math.random().toString( 36 ).slice( 2 ) ).replace( /\s+/g, '-' ) + '-' + layerId;
		const labelEl = document.createElement( 'label' );
		labelEl.textContent = opts.label;
		labelEl.setAttribute( 'for', baseId + '-num' );
		const controls = document.createElement( 'div' );
		controls.className = 'compact-controls';
		const numberInput = document.createElement( 'input' );
		numberInput.id = baseId + '-num';
		numberInput.type = 'number';
		numberInput.className = 'compact-number';
		numberInput.min = String( opts.min || 0 );
		numberInput.max = String( opts.max || 100 );
		numberInput.step = String( opts.step || 1 );
		numberInput.value = String( opts.value || 0 );
		const rangeInput = document.createElement( 'input' );
		rangeInput.type = 'range';
		rangeInput.setAttribute( 'aria-label', opts.label + ' slider' );
		rangeInput.className = 'compact-range';
		rangeInput.min = String( opts.min || 0 );
		rangeInput.max = String( opts.max || 100 );
		rangeInput.step = String( opts.step || 1 );
		rangeInput.value = String( opts.value || 0 );
		const updateValue = function ( value ) {
			let num = parseFloat( value );
			if ( !isNaN( num ) ) {
				num = Math.max( opts.min || 0, Math.min( opts.max || 100, num ) );
				if ( ( parseFloat( opts.step || 1 ) ) < 1 ) {
					num = Math.round( num * 10 ) / 10;
					const isInt = Math.abs( num - Math.round( num ) ) < getIntegerEpsilon();
					numberInput.value = isInt ? String( Math.round( num ) ) : num.toFixed( 1 );
				} else {
					numberInput.value = String( num );
				}
				rangeInput.value = String( num );
				opts.onChange( num );
			}
		};
		numberInput.addEventListener( 'input', function () {
			updateValue( numberInput.value );
		} );
		rangeInput.addEventListener( 'input', function () {
			updateValue( rangeInput.value );
		} );
		controls.appendChild( numberInput );
		controls.appendChild( rangeInput );
		wrapper.appendChild( labelEl );
		wrapper.appendChild( controls );
		container.appendChild( wrapper );
		return { number: numberInput, range: rangeInput };
	};

	/**
	 * Create a section header and body
	 * @param {string} title - Section title
	 * @param {string} type - Section type (transform, appearance, effects)
	 * @param {HTMLFormElement} form - Form to append to
	 * @return {HTMLDivElement} Section body element for adding fields
	 */
	PropertiesForm.addSection = function ( title, type, form ) {
		const section = document.createElement( 'div' );
		section.className = 'property-section';
		const header = document.createElement( 'div' );
		header.className = 'property-section-header';
		if ( [ 'transform', 'appearance', 'effects' ].includes( type ) ) {
			header.classList.add( 'property-section-header--' + type );
		}
		header.textContent = title;
		const sectionBody = document.createElement( 'div' );
		sectionBody.className = 'property-section-body';
		section.appendChild( header );
		section.appendChild( sectionBody );
		form.appendChild( section );
		return sectionBody;
	};

	/**
	 * Create a complete properties form for a layer
	 * @param {Object} layer - The layer object
	 * @param {Object} editor - The editor instance (for updateLayer calls)
	 * @param {Function} registerCleanup - Cleanup registration function
	 * @return {HTMLFormElement}
	 */
	PropertiesForm.create = function ( layer, editor, registerCleanup ) {
		const form = document.createElement( 'form' );
		form.className = 'layer-properties-form';
		const t = msg;
		let currentSectionBody = null;

		const addSection = function ( title, type ) {
			currentSectionBody = PropertiesForm.addSection( title, type, form );
		};

		const ownerConfig = editor.config;
		const isCurrent = () => !editor.isDestroyed && !editor._closeCompleted && editor.config === ownerConfig &&
			( !editor.layerPanel?.propertiesPanel || editor.layerPanel.propertiesPanel.contains( form ) );
		const addInput = function ( opts ) {
			return PropertiesForm.addInput( { ...opts, isCurrent }, layer.id, currentSectionBody || form );
		};

		const addSelect = function ( opts ) {
			return PropertiesForm.addSelect( opts, layer.id, currentSectionBody || form );
		};

		const addColorPicker = function ( opts ) {
			const key = opts.property || opts.prop;
			opts.isCurrent = () => !editor._closeCompleted && editor.config === ownerConfig &&
				( !editor.layerPanel?.propertiesPanel || editor.layerPanel.propertiesPanel.contains( form ) );
			// Paint a copy. Only Apply may change the live layer, history or draft.
			opts.onPreview = ( color ) => {
				const layers = editor.stateManager?.get( 'layers' );
				if ( !opts.isCurrent() || !editor.canvasManager?.redraw || !Array.isArray( layers ) ) {
					return;
				}
				editor.canvasManager.redraw( layers.map( ( item ) => {
					if ( item.id !== layer.id ) {
						return item;
					}
					const highlight = key === 'highlightColor';
					if ( highlight || key === 'color' ) {
						const base = highlight && !item.richText?.length ?
							{ richText: [ { text: item.text } ] } : item;
						const change = Builders._textStyleChange( base, { [ highlight ? 'backgroundColor' : key ]: color } );
						return highlight ? { ...item, richText: change.richText } : { ...item, ...change };
					}
					return { ...item, [ key ]: color };
				} ) );
			};
			opts.onCancel = () => {
				if ( opts.isCurrent() ) {
					editor.canvasManager?.redraw?.();
				}
			};
			return PropertiesForm.addColorPicker( opts, registerCleanup, currentSectionBody || form );
		};

		const addCheckbox = function ( opts ) {
			return PropertiesForm.addCheckbox( opts, layer.id, currentSectionBody || form );
		};

		// Refresh dependent fields before the next Tab, while the same form owns the change.
		const refreshEffect = ( input, selector ) => {
			const panel = editor.layerPanel;
			if ( !panel?.updatePropertiesPanel || ( panel.propertiesPanel && !panel.propertiesPanel.contains( form ) ) ) {
				return;
			}
			const focused = input && document.activeElement === input;
			panel.updatePropertiesPanel( layer.id );
			if ( focused && document.activeElement === document.body ) {
				const replacement = selector ? panel.propertiesPanel?.querySelector( selector ) : document.getElementById( input.id );
				if ( replacement && panel.propertiesPanel?.contains( replacement ) ) {
					replacement.focus( { preventScroll: true } );
				}
			}
		};

		const addSliderInput = function ( opts ) {
			return PropertiesForm.addSliderInput( opts, layer.id, currentSectionBody || form );
		};

		const ctx = { layer, editor, addSection, addInput, addSelect, addColorPicker, addCheckbox, addSliderInput };

		const Builders = getPropertyBuilders();

		// Special handling for folder/group layers - they don't have transform/appearance properties
		if ( layer.type === 'group' ) {
			// Folder Info section
			addSection( t( 'layers-section-folder', 'Folder' ), 'folder' );

			// Folder name (editable)
			addInput( {
				label: t( 'layers-prop-name', 'Name' ),
				type: 'text',
				value: layer.name || t( 'layers-type-folder', 'Folder' ),
				maxLength: 100,
				onChange: function ( v ) {
					editor.updateLayer( layer.id, { name: v } );
				}
			} );

			// Children count (read-only info)
			const childCount = ( layer.children && layer.children.length ) || 0;
			const infoRow = document.createElement( 'div' );
			infoRow.className = 'properties-row properties-info';
			const infoLabel = document.createElement( 'span' );
			infoLabel.className = 'properties-label';
			infoLabel.textContent = t( 'layers-folder-contents', 'Contents' );
			const infoValue = document.createElement( 'span' );
			infoValue.className = 'properties-value';
			infoValue.textContent = childCount === 0 ?
				t( 'layers-folder-empty-hint', 'Empty — drag layers here' ) :
				( childCount === 1 ? '1 layer' : childCount + ' layers' );
			infoRow.appendChild( infoLabel );
			infoRow.appendChild( infoValue );
			( currentSectionBody || form ).appendChild( infoRow );

			// Tip for empty folders
			if ( childCount === 0 ) {
				const tipRow = document.createElement( 'div' );
				tipRow.className = 'properties-row properties-tip';
				const tipText = document.createElement( 'em' );
				tipText.className = 'properties-tip-text';
				tipText.textContent = t( 'layers-folder-empty-tip', 'Tip: Drag layers onto this folder in the layer panel to add them.' );
				tipRow.appendChild( tipText );
				( currentSectionBody || form ).appendChild( tipRow );
			}

			// That's all for folders - no transform, appearance, or other properties
			return form;
		}

		window.Layers?.Editor?.PageFields?.properties( ctx, form );

		// Transform - Position should be integers (no decimals)
		// Note: arrows and lines use x1/y1/x2/y2 instead of x/y
		addSection( t( 'layers-section-transform', 'Transform' ), 'transform' );
		if ( layer.type === 'path' && layer.freeform ) {
			Builders.addFreeformProperties( ctx, currentSectionBody );
		} else if ( layer.type !== 'arrow' && layer.type !== 'line' ) {
			Builders.addPosition( ctx );
		}

		// Size/geometry by type - uses PropertyBuilders
		const LayersConstants = ( window.Layers && window.Layers.Constants ) || {};
		const LAYER_TYPES = LayersConstants.LAYER_TYPES || {};
		const BLUR_DEFAULTS = ( LayersConstants.DEFAULTS && LayersConstants.DEFAULTS.EFFECTS ) || {
			BLUR_RADIUS: 12, BLUR_MIN: 1, BLUR_MAX: 64
		};
		switch ( layer.type ) {
			case ( LAYER_TYPES.RECTANGLE || 'rectangle' ):
				Builders.addDimensions( ctx, { cornerRadius: true } );
				break;

			case 'textbox':
				Builders.addDimensions( ctx, { cornerRadius: true } );
				// Per-character formatting lives on the floating toolbar only; the
				// panel keeps whole-object text effects.
				Builders.addTextEffects( ctx );
				Builders.addTextShadowSection( ctx );
				Builders.addAlignmentSection( ctx );
				break;

			case 'callout':
				// Callout dimensions (like textbox)
				Builders.addDimensions( ctx, { cornerRadius: true, maxCornerRadius: 100 } );
				// Per-character formatting lives on the floating toolbar only; the
				// panel keeps whole-object text effects.
				Builders.addTextEffects( ctx );
				Builders.addTextShadowSection( ctx );
				Builders.addAlignmentSection( ctx );
				Builders.addCalloutTailSection( ctx );
				break;

			case ( LAYER_TYPES.CIRCLE || 'circle' ):
				Builders.addCircleRadius( ctx );
				break;

			case ( LAYER_TYPES.ELLIPSE || 'ellipse' ):
				Builders.addEllipseProperties( ctx );
				break;

			case ( LAYER_TYPES.POLYGON || 'polygon' ):
				Builders.addPolygonProperties( ctx );
				break;

			case ( LAYER_TYPES.STAR || 'star' ):
				Builders.addStarProperties( ctx );
				break;

			case ( LAYER_TYPES.LINE || 'line' ):
				Builders.addEndpoints( ctx );
				break;

			case ( LAYER_TYPES.ARROW || 'arrow' ):
				Builders.addEndpoints( ctx );
				Builders.addArrowProperties( ctx );
				break;

			case 'text':
				Builders.addSimpleTextProperties( ctx );
				break;

			case 'image':
				Builders.addDimensions( ctx );
				break;

			case 'blur':
				Builders.addBlurProperties( ctx );
				break;

			case 'marker':
				Builders.addMarkerProperties( ctx );
				break;

			case 'dimension':
				Builders.addDimensionProperties( ctx );
				break;

			case 'angleDimension':
				Builders.addAngleDimensionProperties( ctx );
				break;
		}

		// Basic path shapes (layer.path without layer.svg) still use configurable stroke/fill.
		const hasBakedInColors = layer.svg || ( layer.paths && Array.isArray( layer.paths ) );
		if ( layer.type !== 'image' && layer.type !== 'dimension' && layer.type !== 'angleDimension' && layer.type !== 'marker' && !hasBakedInColors ) {
			addSection( t( 'layers-section-appearance', 'Appearance' ), 'appearance' );
			if ( layer.type !== 'text' ) {
				addColorPicker( { label: t( 'layers-prop-stroke-color', 'Stroke Color' ), value: layer.stroke, property: 'stroke', onChange: function ( newColor ) { editor.updateLayer( layer.id, { stroke: newColor } ); } } );
				addInput( { label: t( 'layers-prop-stroke-width', 'Stroke Width' ), type: 'number', value: layer.strokeWidth || 1, min: 0, max: 100, step: 1, onChange: function ( v ) { const val = Math.max( 0, Math.min( 100, parseInt( v, 10 ) ) ); editor.updateLayer( layer.id, { strokeWidth: val } ); } } );
			}
			addSliderInput( { label: t( 'layers-prop-stroke-opacity', 'Stroke Opacity' ), value: ( layer.strokeOpacity != null ) ? Math.round( layer.strokeOpacity * 100 ) : 100, min: 0, max: 100, step: 1, onChange: function ( v ) { editor.updateLayer( layer.id, { strokeOpacity: v / 100 } ); } } );
			if ( layer.type !== 'line' ) {
				// Blur fill checkbox (mutually exclusive with color fill)
				const isBlurFill = layer.fill === 'blur';
				const blurFill = addCheckbox( { label: t( 'layers-prop-blur-fill', 'Blur Fill' ), value: isBlurFill, onChange: function ( checked ) {
					if ( checked ) {
						const updates = { fill: 'blur' };
						if ( layer.fill && layer.fill !== 'blur' && layer.fill !== 'transparent' && layer.fill !== 'none' ) {
							updates._previousFill = layer.fill;
						} else if ( !layer._previousFill ) {
							updates._previousFill = 'transparent';
						}
						if ( typeof layer.blurRadius === 'undefined' ) {
							updates.blurRadius = BLUR_DEFAULTS.BLUR_RADIUS;
						}
						editor.updateLayer( layer.id, updates );
					} else {
						const restoredFill = layer._previousFill || 'transparent';
						editor.updateLayer( layer.id, { fill: restoredFill } );
					}
					refreshEffect( blurFill );
				} } );
				if ( isBlurFill ) {
					addInput( { label: t( 'layers-prop-blur-radius', 'Blur Radius' ), type: 'number', value: layer.blurRadius || BLUR_DEFAULTS.BLUR_RADIUS, min: BLUR_DEFAULTS.BLUR_MIN, max: BLUR_DEFAULTS.BLUR_MAX, step: 1, onChange: function ( v ) { const br = Math.max( BLUR_DEFAULTS.BLUR_MIN, Math.min( BLUR_DEFAULTS.BLUR_MAX, parseInt( v, 10 ) || BLUR_DEFAULTS.BLUR_RADIUS ) ); editor.updateLayer( layer.id, { blurRadius: br } ); } } );
				}
				if ( !isBlurFill ) {
					const GradientEditor = window.Layers?.UI?.GradientEditor;

					if ( GradientEditor ) {
						const gradientContainer = document.createElement( 'div' );
						gradientContainer.className = 'property-field property-field--wide';

						let refreshTimer;
						const gradientFingerprint = value => JSON.stringify( value, ( key, item ) => {
							if ( !item || typeof item !== 'object' || Array.isArray( item ) ) { return item; }
							return Object.fromEntries( Object.keys( item ).sort().map( name => [ name, item[ name ] ] ) );
						} );
						let expectedGradient = gradientFingerprint( layer.gradient );
						const ownsGradient = () => {
							const layers = editor.stateManager && editor.stateManager.get( 'layers' );
							if ( !Array.isArray( layers ) ) {
								return true;
							}
							const current = layers.find( item => item.id === layer.id );
							return current && gradientFingerprint( current.gradient ) === expectedGradient;
						};
						const isCurrent = () => !editor._closeCompleted && editor.config === ownerConfig &&
							ownsGradient() &&
							gradientContainer._gradientEditor === gradientEditorInstance &&
							( !editor.layerPanel || !editor.layerPanel.propertiesPanel ||
								editor.layerPanel.propertiesPanel.contains( gradientContainer ) );
						const gradientEditorInstance = new GradientEditor( {
							layer: layer,
							container: gradientContainer,
							isCurrent: isCurrent,
							onChange: function ( updates ) {
								if ( updates.gradient !== undefined ) {
									editor.updateLayer( layer.id, { gradient: updates.gradient } );
								}
								const layers = editor.stateManager && editor.stateManager.get( 'layers' );
								const current = Array.isArray( layers ) && layers.find( item => item.id === layer.id );
								expectedGradient = gradientFingerprint( current ? current.gradient : updates.gradient );
							},
							onFillTypeChange: function () {
								clearTimeout( refreshTimer );
								refreshTimer = setTimeout( function () {
									if ( isCurrent() ) {
										const selector = '.gradient-type-select';
										refreshEffect( gradientContainer.querySelector( selector ), selector );
									}
								}, 0 );
							}
						} );

						gradientContainer._gradientEditor = gradientEditorInstance;
						if ( registerCleanup ) {
							registerCleanup( () => {
								clearTimeout( refreshTimer );
								gradientEditorInstance.destroy();
							} );
						}

						form.appendChild( gradientContainer );

					}
					if ( !GradientEditor || !layer.gradient ) {
						addColorPicker( { label: t( 'layers-prop-fill-color', 'Fill Color' ), value: layer.fill, property: 'fill', onChange: ( fill ) => editor.updateLayer( layer.id, { fill } ) } );
					}
				}
				addSliderInput( { label: t( 'layers-prop-fill-opacity', 'Fill Opacity' ), value: ( layer.fillOpacity != null ) ? Math.round( layer.fillOpacity * 100 ) : 100, min: 0, max: 100, step: 1, onChange: function ( v ) { editor.updateLayer( layer.id, { fillOpacity: v / 100 } ); } } );
			}
		}

		// Effects
		addSection( t( 'layers-section-effects', 'Effects' ), 'effects' );
		let layerOpacityValue = ( layer.opacity != null ) ? layer.opacity : 1;
		layerOpacityValue = Math.round( layerOpacityValue * 100 );
		addSliderInput( { label: t( 'layers-prop-opacity', 'Layer Opacity' ), value: layerOpacityValue, min: 0, max: 100, step: 1, onChange: function ( v ) { editor.updateLayer( layer.id, { opacity: v / 100 } ); } } );
		// Note: 'blur' removed from blend options - use fill='blur' for frosted glass effect instead
		addSelect( { label: t( 'layers-prop-blend', 'Blend' ), value: layer.blendMode || layer.blend || 'normal', options: [
			{ value: 'normal', text: t( 'layers-blend-normal', 'Normal' ) },
			{ value: 'multiply', text: t( 'layers-blend-multiply', 'Multiply' ) },
			{ value: 'screen', text: t( 'layers-blend-screen', 'Screen' ) },
			{ value: 'overlay', text: t( 'layers-blend-overlay', 'Overlay' ) },
			{ value: 'soft-light', text: t( 'layers-blend-soft-light', 'Soft Light' ) },
			{ value: 'hard-light', text: t( 'layers-blend-hard-light', 'Hard Light' ) },
			{ value: 'color-dodge', text: t( 'layers-blend-color-dodge', 'Color Dodge' ) },
			{ value: 'color-burn', text: t( 'layers-blend-color-burn', 'Color Burn' ) },
			{ value: 'darken', text: t( 'layers-blend-darken', 'Darken' ) },
			{ value: 'lighten', text: t( 'layers-blend-lighten', 'Lighten' ) },
			{ value: 'difference', text: t( 'layers-blend-difference', 'Difference' ) },
			{ value: 'exclusion', text: t( 'layers-blend-exclusion', 'Exclusion' ) }
		], onChange: function ( v ) { editor.updateLayer( layer.id, { blendMode: v } ); } } );
		// Shadow controls - not available for dimension/angleDimension layers (shadows not supported)
		if ( layer.type !== 'dimension' && layer.type !== 'angleDimension' ) {
			const shadow = addCheckbox( { label: t( 'layers-effect-shadow', 'Drop Shadow' ), value: !!layer.shadow, onChange: function ( checked ) {
				const updates = { shadow: !!checked };
				if ( checked ) {
					if ( !layer.shadowColor ) {
						updates.shadowColor = '#000000';
					}
					const defaults = { shadowBlur: 8, shadowOffsetX: 2, shadowOffsetY: 2 };
					for ( const key of Object.keys( defaults ) ) {
						if ( layer[ key ] === undefined ) {
							updates[ key ] = defaults[ key ];
						}
					}
				}
				editor.updateLayer( layer.id, updates );
				refreshEffect( shadow );
			} } );
			if ( layer.shadow ) {
				addInput( { label: t( 'layers-effect-shadow-color', 'Shadow Color' ), type: 'color', value: layer.shadowColor || '#000000', onChange: function ( v ) { editor.updateLayer( layer.id, { shadowColor: v } ); } } );
				addInput( { label: t( 'layers-effect-shadow-blur', 'Shadow Size' ), type: 'number', value: typeof layer.shadowBlur === 'number' ? layer.shadowBlur : 8, min: 0, max: 64, step: 1, onChange: function ( v ) { const s = Math.max( 0, Math.min( 64, parseInt( v, 10 ) || 0 ) ); editor.updateLayer( layer.id, { shadowBlur: s } ); } } );
				addInput( { label: t( 'layers-effect-shadow-spread', 'Shadow Spread' ), type: 'number', value: typeof layer.shadowSpread === 'number' ? layer.shadowSpread : 0, min: 0, max: 64, step: 1, onChange: function ( v ) { const sp = Math.max( 0, parseInt( v, 10 ) || 0 ); editor.updateLayer( layer.id, { shadowSpread: sp } ); } } );
				addInput( { label: t( 'layers-effect-shadow-offset-x', 'Shadow Offset X' ), type: 'number', value: typeof layer.shadowOffsetX === 'number' ? layer.shadowOffsetX : 2, step: 1, onChange: function ( v ) { editor.updateLayer( layer.id, { shadowOffsetX: parseInt( v, 10 ) } ); } } );
				addInput( { label: t( 'layers-effect-shadow-offset-y', 'Shadow Offset Y' ), type: 'number', value: typeof layer.shadowOffsetY === 'number' ? layer.shadowOffsetY : 2, step: 1, onChange: function ( v ) { editor.updateLayer( layer.id, { shadowOffsetY: parseInt( v, 10 ) } ); } } );
			}
		}

		window.Layers?.UI?.addLinkField?.( ctx, form, t );
		return form;
	};

	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.UI = window.Layers.UI || {};
		window.Layers.UI.PropertiesForm = PropertiesForm;
	}

	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PropertiesForm;
	}
}() );
