/**
 * Preset Dropdown UI Component for Layers Editor
 *
 * Provides a dropdown menu for selecting and managing style presets.
 * Integrates with PresetManager for storage and Toolbar for display.
 *
 * @class PresetDropdown
 */
( function () {
	'use strict';
	let dropdownSequence = 0;

	/**
	 * PresetDropdown class
	 */
	class PresetDropdown {
		/**
		 * Create a PresetDropdown instance
		 *
		 * @param {Object} options Configuration options
		 * @param {PresetManager} options.presetManager PresetManager instance
		 * @param {Function} options.onSelect Callback when preset selected
		 * @param {Function} options.onSave Callback for save current style
		 * @param {Function} [options.getMessage] i18n message function
		 * @param {HTMLElement} [options.container] Container element
		 */
		constructor( options ) {
			if ( !options || !options.presetManager ) {
				throw new Error( 'PresetDropdown requires presetManager option' );
			}

			/**
			 * PresetManager instance
			 *
			 * @type {PresetManager}
			 */
			this.presetManager = options.presetManager;

			/**
			 * Callback when preset is selected
			 *
			 * @type {Function}
			 */
			this.onSelect = options.onSelect || ( () => {} );

			/**
			 * Callback to get current style for saving
			 *
			 * @type {Function}
			 */
			this.onSave = options.onSave || ( () => {} );

			/**
			 * i18n message function
			 *
			 * @type {Function}
			 */
			this.getMessage = options.getMessage || ( ( key ) => key );

			/**
			 * DialogManager for accessible dialogs (optional but recommended)
			 *
			 * @type {Object|null}
			 */
			this.dialogManager = options.dialogManager || null;

			/**
			 * Current tool type
			 *
			 * @type {string|null}
			 */
			this.currentTool = null;

			/**
			 * DOM elements
			 *
			 * @type {Object}
			 */
			this.elements = {
				container: null,
				button: null,
				dropdown: null
			};

			/**
			 * Whether dropdown is open
			 *
			 * @type {boolean}
			 */
			this.isOpen = false;
			this.managingPreset = false;

			/**
			 * Bound event handlers for cleanup
			 *
			 * @type {Object}
			 */
			this.boundHandlers = {
				onDocumentClick: this.handleDocumentClick.bind( this ),
				onKeyDown: this.handleKeyDown.bind( this ),
				fit: this.fitDropdown.bind( this )
			};

			// Build UI
			this.buildUI( options.container );

			// Subscribe to preset changes
			this.unsubscribe = this.presetManager.subscribe(
				this.handlePresetChange.bind( this )
			);
		}

		/**
		 * Build the dropdown UI
		 *
		 * @param {HTMLElement} [container] Optional container
		 */
		buildUI( container ) {
			// Main container
			this.elements.container = document.createElement( 'div' );
			this.elements.container.className = 'layers-preset-dropdown';

			// Trigger button
			this.elements.button = document.createElement( 'button' );
			this.elements.button.type = 'button';
			this.elements.button.className = 'layers-preset-button';
			this.elements.button.setAttribute( 'aria-expanded', 'false' );

			const iconSpan = document.createElement( 'span' );
			iconSpan.className = 'layers-preset-button-icon';
			iconSpan.setAttribute( 'aria-hidden', 'true' );
			// getPresetIcon() returns hardcoded SVG markup from this class
			iconSpan.innerHTML = this.getPresetIcon();

			const labelSpan = document.createElement( 'span' );
			labelSpan.className = 'layers-preset-button-label';
			labelSpan.textContent = this.getMessage( 'layers-presets' );

			const arrowSpan = document.createElement( 'span' );
			arrowSpan.className = 'layers-preset-button-arrow';
			arrowSpan.textContent = '\u25BC';
			arrowSpan.setAttribute( 'aria-hidden', 'true' );

			this.elements.button.appendChild( iconSpan );
			this.elements.button.appendChild( labelSpan );
			this.elements.button.appendChild( arrowSpan );

			this.elements.button.addEventListener( 'click', () => this.toggle() );

			// Dropdown menu
			this.elements.dropdown = document.createElement( 'div' );
			this.elements.dropdown.className = 'layers-preset-menu';
			this.elements.dropdown.id = 'layers-presets-' + ( ++dropdownSequence );
			this.elements.dropdown.setAttribute( 'role', 'region' );
			this.elements.dropdown.setAttribute( 'aria-label', labelSpan.textContent );
			this.elements.button.setAttribute( 'aria-controls', this.elements.dropdown.id );
			this.elements.dropdown.style.display = 'none';

			// Assemble
			this.elements.container.appendChild( this.elements.button );
			this.elements.container.appendChild( this.elements.dropdown );
			this.elements.container.addEventListener( 'keydown', this.boundHandlers.onKeyDown );

			if ( container ) {
				container.appendChild( this.elements.container );
			}
		}

		/**
		 * Get preset icon SVG
		 *
		 * @return {string} SVG markup
		 */
		getPresetIcon() {
			return `<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor">
				<path d="M17 3H3c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 12H3V5h14v10z"/>
				<path d="M5 7h2v2H5zM5 11h2v2H5zM9 7h6v2H9zM9 11h6v2H9z"/>
			</svg>`;
		}

		/**
		 * Set the current tool and refresh presets
		 *
		 * @param {string} tool Tool type
		 */
		setTool( tool ) {
			if ( this.isOpen && tool !== this.currentTool ) {
				this.close();
			}
			this.currentTool = tool;
			this.hasSelectedLayer = false;
			this.updateButtonState();
		}

		/**
		 * Set the layer type from a selected layer (takes precedence over tool)
		 *
		 * @param {string|null} layerType Layer type, or null if no selection
		 */
		setLayerType( layerType ) {
			if ( layerType ) {
				if ( this.isOpen && layerType !== this.currentTool ) {
					this.close();
				}
				this.currentTool = layerType;
				this.hasSelectedLayer = true;
			} else {
				this.hasSelectedLayer = false;
			}
			this.updateButtonState();
		}

		/**
		 * Update button enabled/disabled state
		 */
		updateButtonState() {
			const supported = this.presetManager.isToolSupported( this.currentTool );
			this.elements.button.disabled = !supported;
			this.elements.button.setAttribute(
				'title',
				supported
					? this.getMessage( 'layers-presets-tooltip' )
					: this.getMessage( 'layers-presets-not-supported' )
			);
		}

		/**
		 * Toggle dropdown open/closed
		 */
		toggle() {
			if ( this.isOpen ) {
				this.close();
			} else {
				this.open();
			}
		}

		/**
		 * Open the dropdown
		 */
		open() {
			if ( !this.currentTool || !this.presetManager.isToolSupported( this.currentTool ) ) {
				return;
			}

			this.isOpen = true;
			this.renderMenu();
			this.elements.dropdown.style.display = 'block';
			this.elements.button.setAttribute( 'aria-expanded', 'true' );
			this.elements.dropdown.scrollTop = 0;
			this.fitDropdown();

			// Add document listeners for closing
			document.addEventListener( 'click', this.boundHandlers.onDocumentClick, true );
			document.addEventListener( 'focusin', this.boundHandlers.onDocumentClick );
			window.addEventListener( 'resize', this.boundHandlers.fit );
			window.addEventListener( 'scroll', this.boundHandlers.fit, true );
			window.visualViewport?.addEventListener( 'resize', this.boundHandlers.fit );
			window.visualViewport?.addEventListener( 'scroll', this.boundHandlers.fit );
			this.focusPreset();
		}

		/**
		 * Close the dropdown
		 */
		close( restoreFocus = false ) {
			this.isOpen = false;
			this.elements.dropdown.style.display = 'none';
			this.elements.button.setAttribute( 'aria-expanded', 'false' );

			// Remove document listeners
			document.removeEventListener( 'click', this.boundHandlers.onDocumentClick, true );
			document.removeEventListener( 'focusin', this.boundHandlers.onDocumentClick );
			window.removeEventListener( 'resize', this.boundHandlers.fit );
			window.removeEventListener( 'scroll', this.boundHandlers.fit, true );
			window.visualViewport?.removeEventListener( 'resize', this.boundHandlers.fit );
			window.visualViewport?.removeEventListener( 'scroll', this.boundHandlers.fit );
			if ( restoreFocus ) {
				this.elements.button.focus();
			}
		}

		/** Fit the fixed popup outside the toolbar scroll container, as for Arrange. */
		fitDropdown( event ) {
			const menu = this.elements.dropdown;
			if ( !this.isOpen || menu.style.display === 'none' || event?.target === menu ) {
				return;
			}
			const anchor = this.elements.button.getBoundingClientRect();
			const view = window.visualViewport;
			const x = ( view?.offsetLeft || 0 ) + 4;
			const y = ( view?.offsetTop || 0 ) + 4;
			const width = Math.max( 1, ( view?.width || window.innerWidth ) - 8 );
			const height = Math.max( 1, ( view?.height || window.innerHeight ) - 8 );
			menu.style.minWidth = Math.min( 200, width ) + 'px';
			menu.style.maxWidth = Math.min( 300, width ) + 'px';
			const above = anchor.top - y - 2;
			const below = y + height - anchor.bottom - 2;
			const up = above > below && menu.scrollHeight + 2 > below;
			menu.style.maxHeight = Math.max( 1, Math.min( 400, height, up ? above : below ) ) + 'px';
			const left = getComputedStyle( menu ).direction === 'rtl' ? anchor.right - menu.offsetWidth : anchor.left;
			menu.style.left = Math.max( x, Math.min( left, x + width - menu.offsetWidth ) ) + 'px';
			const top = up ? anchor.top - menu.offsetHeight - 2 : anchor.bottom + 2;
			menu.style.top = Math.max( y, Math.min( top, y + height - menu.offsetHeight ) ) + 'px';
			// Resize can obscure the focused control. Scroll only the popup.
			if ( menu.contains( document.activeElement ) ) {
				const item = document.activeElement.getBoundingClientRect();
				const bounds = menu.getBoundingClientRect();
				menu.scrollTop += Math.min( 0, item.top - bounds.top - 3 ) + Math.max( 0, item.bottom - bounds.bottom + 3 );
			}
		}

		/**
		 * Render the dropdown menu content
		 */
		renderMenu() {
			const presets = this.presetManager.getPresetsForTool( this.currentTool );
			const defaultPreset = this.presetManager.getDefaultPreset( this.currentTool );
			const defaultId = defaultPreset ? defaultPreset.id : null;
			const focused = document.activeElement;
			const focusedRow = focused.closest( '.layers-preset-item' );
			const restoreFocus = this.elements.dropdown.contains( focused );
			const rowIndex = this.getRows().indexOf( focusedRow );

			// Clear existing content
			this.elements.dropdown.innerHTML = '';

			// Preset list section
			if ( presets.length > 0 ) {
				const listSection = document.createElement( 'div' );
				listSection.className = 'layers-preset-section';
				listSection.setAttribute( 'role', 'list' );

				presets.forEach( ( preset ) => {
					const item = this.createPresetItem( preset, preset.id === defaultId );
					listSection.appendChild( item );
				} );

				this.elements.dropdown.appendChild( listSection );
			} else {
				// No presets message
				const emptyMsg = document.createElement( 'div' );
				emptyMsg.className = 'layers-preset-empty';
				emptyMsg.textContent = this.getMessage( 'layers-presets-none' );
				this.elements.dropdown.appendChild( emptyMsg );
			}

			// Divider
			const divider = document.createElement( 'hr' );
			divider.className = 'layers-preset-divider';
			this.elements.dropdown.appendChild( divider );

			// Actions section
			const actionsSection = document.createElement( 'div' );
			actionsSection.className = 'layers-preset-actions';

			// Save current style
			const saveBtn = document.createElement( 'button' );
			saveBtn.type = 'button';
			saveBtn.className = 'layers-preset-action';

			const saveIconSpan = document.createElement( 'span' );
			saveIconSpan.className = 'layers-preset-action-icon';
			saveIconSpan.textContent = '+';
			saveIconSpan.setAttribute( 'aria-hidden', 'true' );
			saveBtn.appendChild( saveIconSpan );
			saveBtn.appendChild( document.createTextNode( this.getMessage( 'layers-presets-save-current' ) ) );

			saveBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				saveBtn.focus();
				this.handleSaveClick();
			} );
			actionsSection.appendChild( saveBtn );

			this.elements.dropdown.appendChild( actionsSection );
			this.fitDropdown();
			if ( restoreFocus ) {
				this.focusPreset( focusedRow && focusedRow.dataset.presetId, rowIndex, focused.dataset.presetAction );
			}
		}

		getRows() {
			return Array.from( this.elements.dropdown.querySelectorAll( '.layers-preset-item' ) );
		}

		/** Focus a surviving action, neighboring Apply, or the Save action. */
		focusPreset( id, index = 0, action = 'apply' ) {
			const rows = this.getRows();
			const row = rows.find( ( item ) => item.dataset.presetId === id );
			const neighbor = rows[ Math.min( index, rows.length - 1 ) ];
			const control = ( row && row.querySelector( '[data-preset-action="' + action + '"]' ) ) ||
				( ( row || neighbor ) && ( row || neighbor ).querySelector( '.layers-preset-apply' ) ) ||
				this.elements.dropdown.querySelector( '.layers-preset-action' );
			control.focus();
		}

		/**
		 * Build a small SVG preview of a preset's style.
		 *
		 * Draws a tool-appropriate shape using the preset's fill (solid or
		 * gradient), stroke colour and stroke width so the icon actually depicts
		 * the style instead of showing a single flat colour swatch.
		 *
		 * @private
		 * @param {Object} preset Preset object
		 * @return {SVGElement} SVG swatch element
		 */
		_buildSwatch( preset ) {
			const NS = 'http://www.w3.org/2000/svg';
			const style = preset.style || {};
			const svg = document.createElementNS( NS, 'svg' );
			svg.setAttribute( 'class', 'layers-preset-swatch' );
			svg.setAttribute( 'viewBox', '0 0 28 18' );
			svg.setAttribute( 'aria-hidden', 'true' );

			const rawFill = style.fill;
			const isBlurFill = rawFill === 'blur';
			const hasSolidFill = rawFill && rawFill !== 'none' &&
				rawFill !== 'transparent' && !isBlurFill;
			const stroke = ( style.stroke && style.stroke !== 'none' &&
				style.stroke !== 'transparent' ) ? style.stroke : null;
			const strokeWidth = Math.max( 0, Math.min( 6, Number( style.strokeWidth ) || 0 ) );

			// Resolve the fill: gradient definition, solid colour, blur hint, or none.
			let fillValue = hasSolidFill ? rawFill : ( isBlurFill ? '#dfe3e8' : 'none' );
			const grad = style.gradient;
			if ( grad && Array.isArray( grad.colors ) && grad.colors.length >= 2 ) {
				this._swatchSeq = ( this._swatchSeq || 0 ) + 1;
				const gradId = 'layers-preset-grad-' +
					String( preset.id || '' ).replace( /[^a-zA-Z0-9_-]/g, '' ) +
					'-' + this._swatchSeq;
				const defs = document.createElementNS( NS, 'defs' );
				const lg = document.createElementNS( NS, 'linearGradient' );
				lg.setAttribute( 'id', gradId );
				lg.setAttribute( 'x1', '0' );
				lg.setAttribute( 'y1', '0' );
				lg.setAttribute( 'x2', '1' );
				lg.setAttribute( 'y2', '0' );
				grad.colors.forEach( ( c ) => {
					const stop = document.createElementNS( NS, 'stop' );
					const off = Math.max( 0, Math.min( 1, Number( c.offset ) || 0 ) );
					stop.setAttribute( 'offset', String( off ) );
					stop.setAttribute( 'stop-color', ( c && c.color ) || '#000000' );
					lg.appendChild( stop );
				} );
				defs.appendChild( lg );
				svg.appendChild( defs );
				fillValue = 'url(#' + gradId + ')';
			}

			const tool = String( this.currentTool || preset.tool || '' ).toLowerCase();
			const strokeColor = stroke || ( hasSolidFill ? null : '#202122' );

			// Text-style presets: show a representative glyph.
			const looksLikeText = tool === 'text' ||
				( !hasSolidFill && !stroke && style.color );
			if ( looksLikeText ) {
				const text = document.createElementNS( NS, 'text' );
				text.setAttribute( 'x', '14' );
				text.setAttribute( 'y', '14' );
				text.setAttribute( 'text-anchor', 'middle' );
				text.setAttribute( 'font-size', '14' );
				text.setAttribute( 'font-family', style.fontFamily || 'Arial, sans-serif' );
				text.setAttribute( 'font-weight', style.fontWeight || 'bold' );
				if ( style.fontStyle ) {
					text.setAttribute( 'font-style', style.fontStyle );
				}
				text.setAttribute( 'fill', style.color || strokeColor || '#202122' );
				text.textContent = 'A';
				svg.appendChild( text );
				return svg;
			}

			if ( tool === 'arrow' || tool === 'line' ) {
				// A horizontal arrow/line reads far more clearly at swatch size than
				// a diagonal one. Arrows render as filled shapes, so prefer the fill
				// colour, falling back to stroke.
				const arrowColor = ( hasSolidFill ? rawFill : null ) ||
					stroke || style.color || '#202122';
				const shaft = document.createElementNS( NS, 'line' );
				shaft.setAttribute( 'x1', '4' );
				shaft.setAttribute( 'y1', '9' );
				shaft.setAttribute( 'x2', tool === 'arrow' ? '18' : '24' );
				shaft.setAttribute( 'y2', '9' );
				shaft.setAttribute( 'stroke', arrowColor );
				shaft.setAttribute( 'stroke-width', String( Math.max( 1.5, strokeWidth || 2 ) ) );
				shaft.setAttribute( 'stroke-linecap', 'round' );
				svg.appendChild( shaft );
				if ( tool === 'arrow' ) {
					const head = document.createElementNS( NS, 'path' );
					head.setAttribute( 'd', 'M17 4 L25 9 L17 14 Z' );
					head.setAttribute( 'fill', arrowColor );
					svg.appendChild( head );
				}
				return svg;
			}

			let shape;
			if ( tool === 'ellipse' || tool === 'circle' ) {
				shape = document.createElementNS( NS, 'ellipse' );
				shape.setAttribute( 'cx', '14' );
				shape.setAttribute( 'cy', '9' );
				shape.setAttribute( 'rx', '11' );
				shape.setAttribute( 'ry', '6' );
			} else if ( tool === 'star' ) {
				shape = document.createElementNS( NS, 'path' );
				shape.setAttribute( 'd',
					'M14 2 L16 7 L21 7 L17 10 L19 15 L14 12 L9 15 L11 10 L7 7 L12 7 Z' );
			} else if ( tool === 'polygon' ) {
				shape = document.createElementNS( NS, 'path' );
				shape.setAttribute( 'd', 'M14 2 L24 8 L20 16 L8 16 L4 8 Z' );
			} else {
				// Rounded rectangle for rectangle/textbox/callout and any default.
				shape = document.createElementNS( NS, 'rect' );
				shape.setAttribute( 'x', '2.5' );
				shape.setAttribute( 'y', '2.5' );
				shape.setAttribute( 'width', '23' );
				shape.setAttribute( 'height', '13' );
				shape.setAttribute( 'rx',
					String( Math.max( 0, Math.min( 6, Number( style.cornerRadius ) || 2 ) ) ) );
			}
			shape.setAttribute( 'fill', fillValue );
			if ( strokeColor ) {
				// Depict the stroke colour even when no explicit width is stored
				// (a bare stroke colour still implies an outline).
				shape.setAttribute( 'stroke', strokeColor );
				shape.setAttribute( 'stroke-width',
					String( strokeWidth > 0 ? strokeWidth : 2 ) );
			} else if ( fillValue === 'none' ) {
				// Ensure an otherwise-invisible shape still reads as a swatch.
				shape.setAttribute( 'stroke', '#c8ccd1' );
				shape.setAttribute( 'stroke-width', '1' );
			}
			svg.appendChild( shape );
			return svg;
		}

		/**
		 * Create a preset item element
		 *
		 * @param {Object} preset Preset object
		 * @param {boolean} isDefault Whether this is the default
		 * @return {HTMLElement} Preset item element
		 */
		createPresetItem( preset, isDefault ) {
			const item = document.createElement( 'div' );
			item.className = 'layers-preset-item';
			item.setAttribute( 'role', 'listitem' );
			item.setAttribute( 'data-preset-id', preset.id );

			if ( isDefault ) {
				item.classList.add( 'layers-preset-item--default' );
			}
			if ( preset.builtIn ) {
				item.classList.add( 'layers-preset-item--builtin' );
			}

			// Style preview swatch (depicts fill, stroke colour/width, gradient
			// and a tool-appropriate shape rather than a single flat colour).
			const apply = document.createElement( 'button' );
			apply.type = 'button';
			apply.className = 'layers-preset-apply';
			apply.dataset.presetAction = 'apply';
			apply.appendChild( this._buildSwatch( preset ) );
			item.appendChild( apply );

			// Name
			const name = document.createElement( 'span' );
			name.className = 'layers-preset-name';
			name.textContent = preset.name;
			apply.appendChild( name );

			// Default star
			if ( isDefault ) {
				const star = document.createElement( 'span' );
				star.className = 'layers-preset-star';
				star.textContent = '★';
				star.title = this.getMessage( 'layers-presets-default' );
				star.setAttribute( 'aria-hidden', 'true' );
				apply.setAttribute( 'aria-label', preset.name + ' - ' + star.title );
				apply.appendChild( star );
			}

			// Actions (for user presets)
			if ( !preset.builtIn ) {
				const actions = document.createElement( 'span' );
				actions.className = 'layers-preset-item-actions';

				// Set as default button
				if ( !isDefault ) {
					const setDefaultBtn = document.createElement( 'button' );
					setDefaultBtn.type = 'button';
					setDefaultBtn.className = 'layers-preset-item-action';
					setDefaultBtn.innerHTML = '☆';
					setDefaultBtn.title = this.getMessage( 'layers-presets-set-default' );
					setDefaultBtn.dataset.presetAction = 'default';
					setDefaultBtn.setAttribute( 'aria-label', setDefaultBtn.title + ' - ' + preset.name );
					setDefaultBtn.addEventListener( 'click', ( e ) => {
						e.stopPropagation();
						setDefaultBtn.focus();
						this.handleSetDefault( preset.id );
					} );
					actions.appendChild( setDefaultBtn );
				}

				// Delete button
				const deleteBtn = document.createElement( 'button' );
				deleteBtn.type = 'button';
				deleteBtn.className = 'layers-preset-item-action layers-preset-item-action--delete';
				deleteBtn.innerHTML = '×';
				deleteBtn.title = this.getMessage( 'layers-presets-delete' );
				deleteBtn.dataset.presetAction = 'delete';
				deleteBtn.setAttribute( 'aria-label', deleteBtn.title + ' - ' + preset.name );
				deleteBtn.addEventListener( 'click', ( e ) => {
					e.stopPropagation();
					deleteBtn.focus();
					this.handleDelete( preset.id, preset.name );
				} );
				actions.appendChild( deleteBtn );

				item.appendChild( actions );
			}

			// Click to apply
			item.addEventListener( 'click', () => {
				this.handlePresetClick( preset );
			} );

			return item;
		}

		/**
		 * Handle preset item click
		 *
		 * @param {Object} preset Preset object
		 */
		handlePresetClick( preset ) {
			this.close( true );
			this.onSelect( preset.style, preset );
		}

		/**
		 * Handle save current style click
		 * Uses accessible dialog if DialogManager is available
		 */
		async handleSaveClick() {
			const tool = this.currentTool;

			// Prompt for name using accessible dialog
			let name = null;
			this.managingPreset = true;
			try {
				if ( this.dialogManager && typeof this.dialogManager.showPromptDialogAsync === 'function' ) {
					name = await this.dialogManager.showPromptDialogAsync( {
						title: this.getMessage( 'layers-presets-save-title', 'Save Preset' ),
						message: this.getMessage( 'layers-presets-enter-name', 'Enter a name for the preset:' ),
						placeholder: this.getMessage( 'layers-presets-name-placeholder', 'Preset name' )
					} );
				} else {
					// Fallback to native prompt only if DialogManager unavailable
					// eslint-disable-next-line no-alert
					name = window.prompt( this.getMessage( 'layers-presets-enter-name', 'Enter a name for the preset:' ) );
				}
			} finally {
				this.managingPreset = false;
			}

			if ( !this.presetManager || tool !== this.currentTool ) {
				return;
			}
			if ( !name || !name.trim() ) {
				if ( this.isOpen ) {
					this.focusPreset( null, -1 );
				}
				return;
			}
			this.close( true );

			// Get current style from callback
			this.onSave( ( style ) => {
				if ( style && this.presetManager && tool === this.currentTool ) {
					const result = this.presetManager.addPreset(
						this.currentTool,
						name.trim(),
						style
					);
					if ( result && result.error === 'duplicate' ) {
						// Show error for duplicate name
						this.showNotification(
							this.getMessage( 'layers-presets-name-exists', 'A preset named "$1" already exists' )
								.replace( '$1', result.existingName ),
							'error'
						);
					} else if ( result ) {
						this.showNotification(
							this.getMessage( 'layers-presets-saved' )
								.replace( '$1', result.name )
						);
					}
				}
			} );
		}

		/**
		 * Handle set as default click
		 *
		 * @param {string} presetId Preset ID
		 */
		handleSetDefault( presetId ) {
			this.presetManager.setDefaultPreset( this.currentTool, presetId );
		}

		/**
		 * Handle delete click
		 * Uses accessible dialog if DialogManager is available
		 *
		 * @param {string} presetId Preset ID
		 * @param {string} name Preset name for confirmation
		 */
		async handleDelete( presetId, name ) {
			const tool = this.currentTool;
			const index = this.getRows().findIndex( ( row ) => row.dataset.presetId === presetId );
			const confirmMsg = this.getMessage( 'layers-presets-confirm-delete', 'Delete preset "$1"?' )
				.replace( '$1', name );

			let confirmed = false;
			this.managingPreset = true;
			try {
				if ( this.dialogManager && typeof this.dialogManager.showConfirmDialog === 'function' ) {
					confirmed = await this.dialogManager.showConfirmDialog( {
						title: this.getMessage( 'layers-presets-delete-title', 'Delete Preset' ),
						message: confirmMsg,
						isDanger: true,
						confirmText: this.getMessage( 'layers-delete', 'Delete' ),
						cancelText: this.getMessage( 'layers-cancel', 'Cancel' )
					} );
				} else {
					// Fallback to native confirm only if DialogManager unavailable
					// eslint-disable-next-line no-alert
					confirmed = window.confirm( confirmMsg );
				}
			} finally {
				this.managingPreset = false;
			}

			if ( this.presetManager && tool === this.currentTool ) {
				if ( confirmed ) {
					this.presetManager.deletePreset( tool, presetId );
				}
				if ( this.isOpen ) {
					this.focusPreset( presetId, index, 'delete' );
				}
			}
		}

		/**
		 * Handle document click (close on outside click)
		 *
		 * @param {Event} e Click event
		 */
		handleDocumentClick( e ) {
			if ( !this.managingPreset && !this.elements.container.contains( e.target ) ) {
				this.close();
			}
		}

		/**
		 * Handle keyboard events
		 *
		 * @param {KeyboardEvent} e Keyboard event
		 */
		handleKeyDown( e ) {
			if ( !this.isOpen ) {
				if ( e.target === this.elements.button && e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey ) {
					e.preventDefault();
					e.stopPropagation();
					this.open();
				}
				return;
			}
			if ( e.key === 'Tab' ) {
				return;
			}
			// The open disclosure owns keyboard interaction before editor shortcuts.
			e.stopPropagation();
			if ( e.isComposing ) {
				return;
			}
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				this.close( true );
				return;
			}
			if ( e.altKey || e.ctrlKey || e.metaKey ) {
				return;
			}
			const choices = Array.from( this.elements.dropdown.querySelectorAll( '.layers-preset-apply' ) );
			const index = choices.indexOf( e.target );
			if ( e.target === this.elements.button && e.key === 'ArrowDown' ) {
				e.preventDefault();
				this.focusPreset();
			} else if ( index >= 0 && [ 'ArrowUp', 'ArrowDown', 'Home', 'End' ].includes( e.key ) ) {
				e.preventDefault();
				const next = { ArrowUp: Math.max( 0, index - 1 ), ArrowDown: Math.min( choices.length - 1, index + 1 ), Home: 0, End: choices.length - 1 };
				choices[ next[ e.key ] ].focus();
			}
		}

		/**
		 * Handle preset manager changes
		 */
		handlePresetChange( event ) {
			if ( this.isOpen && event !== 'save' ) {
				this.renderMenu();
			}
		}

		/**
		 * Show notification
		 *
		 * @param {string} message Message to show
		 */
		showNotification( message ) {
			if ( typeof mw !== 'undefined' && mw.notify ) {
				mw.notify( message, { type: 'info', autoHide: true } );
			}
		}

		/**
		 * Get the container element
		 *
		 * @return {HTMLElement} Container element
		 */
		getElement() {
			return this.elements.container;
		}

		/**
		 * Destroy and clean up
		 */
		destroy() {
			this.close();

			if ( this.unsubscribe ) {
				this.unsubscribe();
			}

			if ( this.elements.container && this.elements.container.parentNode ) {
				this.elements.container.parentNode.removeChild( this.elements.container );
			}

			this.elements = {};
			this.presetManager = null;
			this.onSelect = null;
			this.onSave = null;
		}
	}

	// Export to window.Layers namespace
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.PresetDropdown = PresetDropdown;
	}

	// CommonJS export for testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = PresetDropdown;
	}
}() );
