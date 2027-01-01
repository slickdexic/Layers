/**
 * @jest-environment jsdom
 */

/**
 * Tests for DialogManager
 *
 * DialogManager handles modal dialogs for confirmation, prompts, and keyboard shortcuts.
 */

const DialogManager = require( '../../resources/ext.layers.editor/editor/DialogManager.js' );

describe( 'DialogManager', () => {
	let dialogManager;
	let mockEditor;

	beforeEach( () => {
		// Clear document body
		document.body.innerHTML = '';

		// Mock editor
		mockEditor = {
			isDirty: jest.fn().mockReturnValue( false )
		};

		// Mock window.layersMessages
		window.layersMessages = {
			get: jest.fn( ( key, fallback ) => fallback )
		};

		// Register in namespace
		window.Layers = window.Layers || {};
		window.Layers.UI = window.Layers.UI || {};
		window.Layers.UI.DialogManager = DialogManager;

		dialogManager = new DialogManager( { editor: mockEditor } );
	} );

	afterEach( () => {
		if ( dialogManager ) {
			dialogManager.destroy();
		}
		document.body.innerHTML = '';
		delete window.layersMessages;
	} );

	describe( 'constructor', () => {
		it( 'should initialize with editor reference', () => {
			expect( dialogManager.editor ).toBe( mockEditor );
		} );

		it( 'should initialize with empty activeDialogs array', () => {
			expect( dialogManager.activeDialogs ).toEqual( [] );
		} );
	} );

	describe( 'getMessage', () => {
		it( 'should return fallback when layersMessages is available', () => {
			const result = dialogManager.getMessage( 'some-key', 'Fallback Text' );
			expect( result ).toBe( 'Fallback Text' );
			expect( window.layersMessages.get ).toHaveBeenCalledWith( 'some-key', 'Fallback Text' );
		} );

		it( 'should return fallback when layersMessages is not available', () => {
			delete window.layersMessages;
			const result = dialogManager.getMessage( 'some-key', 'Fallback Text' );
			expect( result ).toBe( 'Fallback Text' );
		} );

		it( 'should return empty string when no fallback provided', () => {
			delete window.layersMessages;
			const result = dialogManager.getMessage( 'some-key' );
			expect( result ).toBe( '' );
		} );
	} );

	describe( 'createOverlay', () => {
		it( 'should create overlay element with correct class', () => {
			const overlay = dialogManager.createOverlay();
			expect( overlay.tagName ).toBe( 'DIV' );
			expect( overlay.className ).toBe( 'layers-modal-overlay' );
		} );

		it( 'should set role to presentation', () => {
			const overlay = dialogManager.createOverlay();
			expect( overlay.getAttribute( 'role' ) ).toBe( 'presentation' );
		} );
	} );

	describe( 'createDialog', () => {
		it( 'should create dialog element with correct class', () => {
			const dialog = dialogManager.createDialog( 'Test Dialog' );
			expect( dialog.tagName ).toBe( 'DIV' );
			expect( dialog.className ).toBe( 'layers-modal-dialog' );
		} );

		it( 'should set ARIA attributes correctly', () => {
			const dialog = dialogManager.createDialog( 'Test Dialog' );
			expect( dialog.getAttribute( 'role' ) ).toBe( 'alertdialog' );
			expect( dialog.getAttribute( 'aria-modal' ) ).toBe( 'true' );
			expect( dialog.getAttribute( 'aria-label' ) ).toBe( 'Test Dialog' );
		} );
	} );

	describe( 'createButton', () => {
		it( 'should create button with text and class', () => {
			const button = dialogManager.createButton( 'Click Me', 'test-class' );
			expect( button.tagName ).toBe( 'BUTTON' );
			expect( button.textContent ).toBe( 'Click Me' );
			expect( button.className ).toBe( 'test-class' );
		} );
	} );

	describe( 'showCancelConfirmDialog', () => {
		it( 'should create and display overlay and dialog', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const overlay = document.querySelector( '.layers-modal-overlay' );
			const dialog = document.querySelector( '.layers-modal-dialog' );

			expect( overlay ).not.toBeNull();
			expect( dialog ).not.toBeNull();
		} );

		it( 'should track dialog in activeDialogs', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );
			expect( dialogManager.activeDialogs.length ).toBe( 1 );
		} );

		it( 'should display confirmation message', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const dialog = document.querySelector( '.layers-modal-dialog' );
			const message = dialog.querySelector( 'p' );

			expect( message.textContent ).toContain( 'unsaved changes' );
		} );

		it( 'should have Continue Editing and Discard buttons', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			expect( buttons.length ).toBe( 2 );
			expect( buttons[ 0 ].textContent ).toBe( 'Continue Editing' );
			expect( buttons[ 1 ].textContent ).toBe( 'Discard Changes' );
		} );

		it( 'should focus Continue Editing button by default', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const continueBtn = document.querySelector( '.layers-btn-primary' );
			expect( document.activeElement ).toBe( continueBtn );
		} );

		it( 'should close dialog when Continue Editing is clicked', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const continueBtn = document.querySelector( '.layers-btn-primary' );
			continueBtn.click();

			expect( document.querySelector( '.layers-modal-overlay' ) ).toBeNull();
			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );

		it( 'should call onConfirm and close when Discard is clicked', () => {
			const onConfirm = jest.fn();
			dialogManager.showCancelConfirmDialog( onConfirm );

			const discardBtn = document.querySelector( '.layers-btn-danger' );
			discardBtn.click();

			expect( onConfirm ).toHaveBeenCalled();
			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );

		it( 'should close dialog when Escape key is pressed', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			document.dispatchEvent( event );

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );
	} );

	describe( 'showKeyboardShortcutsDialog', () => {
		it( 'should create dialog with shortcuts list', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const dialog = document.querySelector( '.layers-shortcuts-dialog' );
			expect( dialog ).not.toBeNull();
		} );

		it( 'should display keyboard shortcuts', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const list = document.querySelector( '.layers-shortcuts-list' );
			const kbdElements = list.querySelectorAll( 'kbd' );

			expect( kbdElements.length ).toBeGreaterThan( 0 );
			// Check for some expected shortcuts
			const shortcuts = Array.from( kbdElements ).map( ( kbd ) => kbd.textContent );
			expect( shortcuts ).toContain( 'Ctrl+Z' );
			expect( shortcuts ).toContain( 'Escape' );
		} );

		it( 'should include clipboard shortcuts', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const list = document.querySelector( '.layers-shortcuts-list' );
			const kbdElements = list.querySelectorAll( 'kbd' );
			const shortcuts = Array.from( kbdElements ).map( ( kbd ) => kbd.textContent );

			expect( shortcuts ).toContain( 'Ctrl+C' );
			expect( shortcuts ).toContain( 'Ctrl+X' );
			expect( shortcuts ).toContain( 'Ctrl+V' );
		} );

		it( 'should include group/ungroup shortcuts', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const list = document.querySelector( '.layers-shortcuts-list' );
			const kbdElements = list.querySelectorAll( 'kbd' );
			const shortcuts = Array.from( kbdElements ).map( ( kbd ) => kbd.textContent );

			expect( shortcuts ).toContain( 'Ctrl+G' );
			expect( shortcuts ).toContain( 'Ctrl+Shift+G' );
		} );

		it( 'should include smart guides and help shortcuts', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const list = document.querySelector( '.layers-shortcuts-list' );
			const kbdElements = list.querySelectorAll( 'kbd' );
			const shortcuts = Array.from( kbdElements ).map( ( kbd ) => kbd.textContent );

			expect( shortcuts ).toContain( ';' );
			expect( shortcuts ).toContain( 'Shift+?' );
		} );

		it( 'should have Close button', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const closeBtn = document.querySelector( '.layers-btn-primary' );
			expect( closeBtn.textContent ).toBe( 'Close' );
		} );

		it( 'should close when Close button clicked', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const closeBtn = document.querySelector( '.layers-btn-primary' );
			closeBtn.click();

			expect( document.querySelector( '.layers-shortcuts-dialog' ) ).toBeNull();
		} );

		it( 'should close when overlay clicked', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const overlay = document.querySelector( '.layers-modal-overlay' );
			overlay.click();

			expect( document.querySelector( '.layers-shortcuts-dialog' ) ).toBeNull();
		} );

		it( 'should close when Escape key pressed', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			document.dispatchEvent( event );

			expect( document.querySelector( '.layers-shortcuts-dialog' ) ).toBeNull();
		} );

		it( 'should focus close button', () => {
			dialogManager.showKeyboardShortcutsDialog();

			const closeBtn = document.querySelector( '.layers-btn-primary' );
			expect( document.activeElement ).toBe( closeBtn );
		} );
	} );

	describe( 'setupKeyboardHandler', () => {
		it( 'should trap Tab focus within dialog', () => {
			const dialog = document.createElement( 'div' );
			const button1 = document.createElement( 'button' );
			button1.textContent = 'First';
			const button2 = document.createElement( 'button' );
			button2.textContent = 'Last';
			dialog.appendChild( button1 );
			dialog.appendChild( button2 );
			document.body.appendChild( dialog );

			const onEscape = jest.fn();
			dialogManager.setupKeyboardHandler( dialog, onEscape );

			// Focus last button
			button2.focus();

			// Tab should wrap to first
			const tabEvent = new KeyboardEvent( 'keydown', { key: 'Tab', bubbles: true } );
			Object.defineProperty( tabEvent, 'preventDefault', { value: jest.fn() } );
			document.dispatchEvent( tabEvent );

			expect( tabEvent.preventDefault ).toHaveBeenCalled();
		} );

		it( 'should trap Shift+Tab focus at first element', () => {
			const dialog = document.createElement( 'div' );
			const button1 = document.createElement( 'button' );
			button1.textContent = 'First';
			const button2 = document.createElement( 'button' );
			button2.textContent = 'Last';
			dialog.appendChild( button1 );
			dialog.appendChild( button2 );
			document.body.appendChild( dialog );

			const onEscape = jest.fn();
			dialogManager.setupKeyboardHandler( dialog, onEscape );

			// Focus first button
			button1.focus();

			// Shift+Tab should wrap to last
			const tabEvent = new KeyboardEvent( 'keydown', {
				key: 'Tab',
				shiftKey: true,
				bubbles: true
			} );
			Object.defineProperty( tabEvent, 'preventDefault', { value: jest.fn() } );
			document.dispatchEvent( tabEvent );

			expect( tabEvent.preventDefault ).toHaveBeenCalled();
		} );

		it( 'should call onEscape when Escape is pressed', () => {
			const dialog = document.createElement( 'div' );
			document.body.appendChild( dialog );

			const onEscape = jest.fn();
			dialogManager.setupKeyboardHandler( dialog, onEscape );

			const escapeEvent = new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } );
			document.dispatchEvent( escapeEvent );

			expect( onEscape ).toHaveBeenCalled();
		} );
	} );

	describe( 'showConfirmDialog (Promise-based)', () => {
		it( 'should return a Promise', () => {
			const result = dialogManager.showConfirmDialog( { message: 'Test?' } );
			expect( result ).toBeInstanceOf( Promise );
			// Clean up by clicking cancel
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should create dialog with message', () => {
			dialogManager.showConfirmDialog( { message: 'Are you sure?' } );

			const message = document.querySelector( '.layers-modal-dialog p' );
			expect( message.textContent ).toBe( 'Are you sure?' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should display title when provided', () => {
			dialogManager.showConfirmDialog( {
				title: 'Confirm Action',
				message: 'Test'
			} );

			const title = document.querySelector( '.layers-modal-title' );
			expect( title.textContent ).toBe( 'Confirm Action' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should resolve to true when confirm is clicked', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			confirmBtn.click();

			const result = await promise;
			expect( result ).toBe( true );
		} );

		it( 'should resolve to false when cancel is clicked', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();

			const result = await promise;
			expect( result ).toBe( false );
		} );

		it( 'should resolve to false when Escape is pressed', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			document.dispatchEvent( event );

			const result = await promise;
			expect( result ).toBe( false );
		} );

		it( 'should use custom button text', () => {
			dialogManager.showConfirmDialog( {
				message: 'Delete item?',
				confirmText: 'Delete',
				cancelText: 'Keep'
			} );

			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			expect( buttons[ 0 ].textContent ).toBe( 'Keep' );
			expect( buttons[ 1 ].textContent ).toBe( 'Delete' );

			// Clean up
			buttons[ 0 ].click();
		} );

		it( 'should apply danger styling when isDanger is true', () => {
			dialogManager.showConfirmDialog( {
				message: 'Delete permanently?',
				isDanger: true
			} );

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			expect( confirmBtn.className ).toContain( 'layers-btn-danger' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should focus cancel button by default', () => {
			dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			expect( document.activeElement ).toBe( cancelBtn );

			// Clean up
			cancelBtn.click();
		} );

		it( 'should remove dialog from DOM after resolution', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			expect( document.querySelector( '.layers-modal-dialog' ) ).not.toBeNull();

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			confirmBtn.click();

			await promise;

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
			expect( document.querySelector( '.layers-modal-overlay' ) ).toBeNull();
		} );

		it( 'should track and untrack dialog in activeDialogs', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Confirm?' } );

			expect( dialogManager.activeDialogs.length ).toBe( 1 );

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			confirmBtn.click();

			await promise;

			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );

	describe( 'showAlertDialog (Promise-based)', () => {
		it( 'should return a Promise', () => {
			const result = dialogManager.showAlertDialog( { message: 'Alert!' } );
			expect( result ).toBeInstanceOf( Promise );
			// Clean up
			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();
		} );

		it( 'should display message', () => {
			dialogManager.showAlertDialog( { message: 'Something happened!' } );

			const message = document.querySelector( '.layers-modal-dialog p' );
			expect( message.textContent ).toBe( 'Something happened!' );

			// Clean up
			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();
		} );

		it( 'should display title when provided', () => {
			dialogManager.showAlertDialog( {
				title: 'Error',
				message: 'Something went wrong'
			} );

			const title = document.querySelector( '.layers-modal-title' );
			expect( title.textContent ).toBe( 'Error' );

			// Clean up
			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();
		} );

		it( 'should have only OK button', () => {
			dialogManager.showAlertDialog( { message: 'Alert!' } );

			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			expect( buttons.length ).toBe( 1 );
			expect( buttons[ 0 ].textContent ).toBe( 'OK' );

			// Clean up
			buttons[ 0 ].click();
		} );

		it( 'should apply type class when specified', () => {
			dialogManager.showAlertDialog( {
				message: 'Error occurred',
				type: 'error'
			} );

			const dialog = document.querySelector( '.layers-modal-dialog' );
			expect( dialog.className ).toContain( 'layers-modal-error' );

			// Clean up
			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();
		} );

		it( 'should resolve when OK is clicked', async () => {
			const promise = dialogManager.showAlertDialog( { message: 'Alert!' } );

			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();

			// Should resolve without value
			await expect( promise ).resolves.toBeUndefined();
		} );

		it( 'should resolve when Escape is pressed', async () => {
			const promise = dialogManager.showAlertDialog( { message: 'Alert!' } );

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			document.dispatchEvent( event );

			await expect( promise ).resolves.toBeUndefined();
		} );

		it( 'should focus OK button', () => {
			dialogManager.showAlertDialog( { message: 'Alert!' } );

			const okBtn = document.querySelector( '.layers-btn-primary' );
			expect( document.activeElement ).toBe( okBtn );

			// Clean up
			okBtn.click();
		} );

		it( 'should clean up dialog after resolution', async () => {
			const promise = dialogManager.showAlertDialog( { message: 'Alert!' } );

			const okBtn = document.querySelector( '.layers-btn-primary' );
			okBtn.click();

			await promise;

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );

	describe( 'showPromptDialogAsync (Promise-based)', () => {
		it( 'should return a Promise', () => {
			const result = dialogManager.showPromptDialogAsync( {} );
			expect( result ).toBeInstanceOf( Promise );
			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should create input field', () => {
			dialogManager.showPromptDialogAsync( {} );

			const input = document.querySelector( '.layers-modal-input' );
			expect( input ).not.toBeNull();
			expect( input.type ).toBe( 'text' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should set placeholder and default value', () => {
			dialogManager.showPromptDialogAsync( {
				placeholder: 'Enter name...',
				defaultValue: 'Default Name'
			} );

			const input = document.querySelector( '.layers-modal-input' );
			expect( input.placeholder ).toBe( 'Enter name...' );
			expect( input.value ).toBe( 'Default Name' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should display title and message when provided', () => {
			dialogManager.showPromptDialogAsync( {
				title: 'Enter Value',
				message: 'Please type something'
			} );

			const title = document.querySelector( '.layers-modal-title' );
			const message = document.querySelector( '.layers-modal-dialog p' );

			expect( title.textContent ).toBe( 'Enter Value' );
			expect( message.textContent ).toBe( 'Please type something' );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should use custom button text', () => {
			dialogManager.showPromptDialogAsync( {
				confirmText: 'Save',
				cancelText: 'Discard'
			} );

			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			expect( buttons[ 0 ].textContent ).toBe( 'Discard' );
			expect( buttons[ 1 ].textContent ).toBe( 'Save' );

			// Clean up
			buttons[ 0 ].click();
		} );

		it( 'should focus and select input', () => {
			dialogManager.showPromptDialogAsync( {
				defaultValue: 'Selected Text'
			} );

			const input = document.querySelector( '.layers-modal-input' );
			expect( document.activeElement ).toBe( input );

			// Clean up
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();
		} );

		it( 'should resolve with input value when confirm clicked', async () => {
			const promise = dialogManager.showPromptDialogAsync( {
				defaultValue: 'Test Value'
			} );

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			confirmBtn.click();

			const result = await promise;
			expect( result ).toBe( 'Test Value' );
		} );

		it( 'should resolve with modified input value', async () => {
			const promise = dialogManager.showPromptDialogAsync( {
				defaultValue: 'Original'
			} );

			const input = document.querySelector( '.layers-modal-input' );
			input.value = 'Modified Value';

			const confirmBtn = document.querySelector( '.layers-btn-primary' );
			confirmBtn.click();

			const result = await promise;
			expect( result ).toBe( 'Modified Value' );
		} );

		it( 'should resolve with null when cancel clicked', async () => {
			const promise = dialogManager.showPromptDialogAsync( {
				defaultValue: 'Some Value'
			} );

			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();

			const result = await promise;
			expect( result ).toBeNull();
		} );

		it( 'should resolve with input value when Enter pressed', async () => {
			const promise = dialogManager.showPromptDialogAsync( {
				defaultValue: 'Enter Test'
			} );

			const input = document.querySelector( '.layers-modal-input' );
			const event = new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true, cancelable: true } );
			input.dispatchEvent( event );
			expect( event.defaultPrevented ).toBe( true );

			const result = await promise;
			expect( result ).toBe( 'Enter Test' );
		} );

		it.each( [ false, true ] )( 'preserves native Enter activation on Cancel and OK (rename=%s)', async ( rename ) => {
			for ( const [ selector, result ] of [ [ '.layers-btn-secondary', null ], [ '.layers-btn-primary', 'Name' ] ] ) {
				const promise = dialogManager.showPromptDialogAsync( { defaultValue: 'Name', message: 'Enter name', rename } );
				const button = document.querySelector( selector );
				expect( document.querySelector( '.layers-modal-input' ).getAttribute( 'aria-label' ) ).toBe( 'Enter name' );
				button.focus();
				const key = new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true, cancelable: true } );
				button.dispatchEvent( key );
				expect( key.defaultPrevented ).toBe( false );
				expect( button.isConnected ).toBe( true );
				// jsdom does not synthesize the button click from native key activation.
				button.click();
				expect( await promise ).toBe( result );
			}
		} );

		it( 'allows composition Enter/Escape before cancelling an input prompt', async () => {
			const promise = dialogManager.showPromptDialogAsync( { defaultValue: 'Name' } );
			const input = document.querySelector( '.layers-modal-input' );
			for ( const key of [ 'Enter', 'Escape' ] ) {
				const event = new KeyboardEvent( 'keydown', { key, isComposing: true, bubbles: true, cancelable: true } );
				input.dispatchEvent( event );
				expect( event.defaultPrevented ).toBe( false );
				expect( input.isConnected ).toBe( true );
			}
			document.querySelector( '.layers-btn-secondary' ).click();
			expect( await promise ).toBeNull();
		} );

		it( 'should resolve with null when Escape pressed', async () => {
			const promise = dialogManager.showPromptDialogAsync( {
				defaultValue: 'Escape Test'
			} );

			const event = new KeyboardEvent( 'keydown', { key: 'Escape' } );
			document.dispatchEvent( event );

			const result = await promise;
			expect( result ).toBeNull();
		} );

		it( 'should trap Tab focus within dialog', () => {
			dialogManager.showPromptDialogAsync( {} );

			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			const confirmBtn = document.querySelector( '.layers-btn-primary' );

			// Focus confirm button (last focusable)
			confirmBtn.focus();

			// Tab should wrap to input (first focusable)
			const tabEvent = new KeyboardEvent( 'keydown', { key: 'Tab', bubbles: true } );
			Object.defineProperty( tabEvent, 'preventDefault', { value: jest.fn() } );
			document.dispatchEvent( tabEvent );

			expect( tabEvent.preventDefault ).toHaveBeenCalled();

			// Clean up
			cancelBtn.click();
		} );

		it( 'should trap Shift+Tab focus at first element', () => {
			dialogManager.showPromptDialogAsync( {} );

			const input = document.querySelector( '.layers-modal-input' );
			const cancelBtn = document.querySelector( '.layers-btn-secondary' );

			// Focus input (first focusable)
			input.focus();

			// Shift+Tab should wrap to confirm button (last focusable)
			const tabEvent = new KeyboardEvent( 'keydown', {
				key: 'Tab',
				shiftKey: true,
				bubbles: true
			} );
			Object.defineProperty( tabEvent, 'preventDefault', { value: jest.fn() } );
			document.dispatchEvent( tabEvent );

			expect( tabEvent.preventDefault ).toHaveBeenCalled();

			// Clean up
			cancelBtn.click();
		} );

		it( 'should clean up dialog after resolution', async () => {
			const promise = dialogManager.showPromptDialogAsync( {} );

			expect( document.querySelector( '.layers-modal-dialog' ) ).not.toBeNull();
			expect( dialogManager.activeDialogs.length ).toBe( 1 );

			const cancelBtn = document.querySelector( '.layers-btn-secondary' );
			cancelBtn.click();

			await promise;

			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );

	describe( 'closeAllDialogs', () => {
		it( 'should close multiple open dialogs', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );
			dialogManager.showKeyboardShortcutsDialog();

			expect( dialogManager.activeDialogs.length ).toBe( 2 );
			expect( document.querySelectorAll( '.layers-modal-dialog' ).length ).toBe( 2 );

			dialogManager.closeAllDialogs();

			expect( dialogManager.activeDialogs.length ).toBe( 0 );
			expect( document.querySelectorAll( '.layers-modal-dialog' ).length ).toBe( 0 );
		} );

		it( 'should handle empty activeDialogs', () => {
			expect( () => dialogManager.closeAllDialogs() ).not.toThrow();
		} );

		it( 'MED-v29-4 regression: should remove keydown listeners on closeAll', () => {
			const removeListenerSpy = jest.spyOn( document, 'removeEventListener' );

			dialogManager.showCancelConfirmDialog( jest.fn() );
			dialogManager.showKeyboardShortcutsDialog();

			expect( dialogManager.activeDialogs.length ).toBe( 2 );

			// Each active dialog entry should have a handleKey reference
			dialogManager.activeDialogs.forEach( ( entry ) => {
				expect( typeof entry.handleKey ).toBe( 'function' );
			} );

			dialogManager.closeAllDialogs();

			// Verify removeEventListener was called for keydown handlers
			const keydownRemovals = removeListenerSpy.mock.calls.filter(
				( call ) => call[ 0 ] === 'keydown'
			);
			expect( keydownRemovals.length ).toBeGreaterThanOrEqual( 2 );

			removeListenerSpy.mockRestore();
		} );
	} );

	describe( 'destroy', () => {
		it( 'should close all dialogs and clear editor reference', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );

			dialogManager.destroy();

			expect( dialogManager.editor ).toBeNull();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
			expect( document.querySelector( '.layers-modal-dialog' ) ).toBeNull();
		} );
	} );

	describe( 'module exports', () => {
		it( 'should export DialogManager to window.Layers.UI', () => {
			expect( window.Layers.UI.DialogManager ).toBe( DialogManager );
		} );
	} );

	describe( 'Branch coverage: getMessage fallback', () => {
		it( 'should return fallback when layersMessages.get is not a function', () => {
			const original = window.layersMessages;
			window.layersMessages = { get: 'not-a-function' };
			const result = dialogManager.getMessage( 'some-key', 'fallback-text' );
			expect( result ).toBe( 'fallback-text' );
			window.layersMessages = original;
		} );

		it( 'should return fallback when layersMessages is undefined', () => {
			const original = window.layersMessages;
			delete window.layersMessages;
			const result = dialogManager.getMessage( 'some-key', 'fallback-text' );
			expect( result ).toBe( 'fallback-text' );
			window.layersMessages = original;
		} );
	} );

	describe( 'Branch coverage: Tab focus trap', () => {
		it( 'should not prevent default for Tab when no focusable elements', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );
			const dialog = document.querySelector( '.layers-modal-dialog' );
			// Remove all buttons to make focusable empty
			dialog.querySelectorAll( 'button' ).forEach( ( btn ) => btn.remove() );

			const tabEvent = new KeyboardEvent( 'keydown', { key: 'Tab', bubbles: true } );
			const preventSpy = jest.spyOn( tabEvent, 'preventDefault' );
			document.dispatchEvent( tabEvent );

			expect( preventSpy ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Branch coverage: closeAllDialogs', () => {
		it( 'should handle entry with null handleKey', () => {
			const overlay = document.createElement( 'div' );
			const dialog = document.createElement( 'div' );
			document.body.appendChild( overlay );
			document.body.appendChild( dialog );

			dialogManager.activeDialogs.push( { overlay, dialog, handleKey: null } );

			expect( () => {
				dialogManager.closeAllDialogs();
			} ).not.toThrow();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );

		it( 'should handle already-detached DOM nodes', () => {
			const overlay = document.createElement( 'div' );
			const dialog = document.createElement( 'div' );
			// Don't append to DOM — parentNode will be null

			dialogManager.activeDialogs.push( { overlay, dialog, handleKey: jest.fn() } );

			expect( () => {
				dialogManager.closeAllDialogs();
			} ).not.toThrow();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );

	describe( 'Branch coverage: cleanup detached nodes', () => {
		it( 'should not throw when overlay/dialog already removed from DOM', () => {
			const onConfirm = jest.fn();
			dialogManager.showCancelConfirmDialog( onConfirm );

			const overlay = document.querySelector( '.layers-modal-overlay' );
			const dialog = document.querySelector( '.layers-modal-dialog' );

			// Remove elements from DOM before clicking cancel
			overlay.remove();
			dialog.remove();

			// The cancel button was in the now-removed dialog, so we
			// trigger cleanup via Escape key instead
			const escEvent = new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } );
			document.dispatchEvent( escEvent );

			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );

	describe( 'focus restoration (R1.28)', () => {
		let trigger;

		beforeEach( () => {
			trigger = document.createElement( 'button' );
			trigger.id = 'layers-test-trigger';
			document.body.appendChild( trigger );
			trigger.focus();
		} );

		it( 'captureFocusOrigin returns the focused element', () => {
			expect( dialogManager.captureFocusOrigin() ).toBe( trigger );
		} );

		it( 'captureFocusOrigin returns null when focus is on the body', () => {
			trigger.blur();
			expect( dialogManager.captureFocusOrigin() ).toBeNull();
		} );

		it( 'restoreFocusOrigin ignores null', () => {
			expect( () => dialogManager.restoreFocusOrigin( null ) ).not.toThrow();
		} );

		it( 'restoreFocusOrigin ignores a detached element', () => {
			const detached = document.createElement( 'button' );
			detached.focus = jest.fn();
			dialogManager.restoreFocusOrigin( detached );
			expect( detached.focus ).not.toHaveBeenCalled();
		} );

		it( 'restores focus to the trigger after showCancelConfirmDialog closes', () => {
			dialogManager.showCancelConfirmDialog( jest.fn() );
			expect( document.activeElement ).not.toBe( trigger );

			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			buttons[ 0 ].click();

			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'restores focus to the trigger after showConfirmDialog resolves', async () => {
			const promise = dialogManager.showConfirmDialog( { message: 'Sure?' } );
			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			buttons[ 1 ].click();

			await expect( promise ).resolves.toBe( true );
			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'restores focus to the trigger after showAlertDialog resolves', async () => {
			const promise = dialogManager.showAlertDialog( { message: 'Heads up' } );
			document.querySelector( '.layers-modal-buttons button' ).click();

			await promise;
			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'restores focus to the trigger after showPromptDialogAsync resolves', async () => {
			const promise = dialogManager.showPromptDialogAsync( { message: 'Name?' } );
			const buttons = document.querySelectorAll( '.layers-modal-buttons button' );
			buttons[ 1 ].click();

			await promise;
			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'restores focus to the trigger after the shortcuts dialog closes', () => {
			dialogManager.showKeyboardShortcutsDialog();
			document.querySelector( '.layers-modal-buttons button' ).click();

			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'restores focus to the outermost origin from closeAllDialogs', () => {
			dialogManager.showKeyboardShortcutsDialog();
			// The second dialog's origin is inside the first, which closeAllDialogs
			// removes; the outermost origin must still win.
			dialogManager.showCancelConfirmDialog( jest.fn() );

			dialogManager.closeAllDialogs();

			expect( document.activeElement ).toBe( trigger );
		} );

		it( 'closeAllDialogs tolerates entries without a captured origin', () => {
			const overlay = document.createElement( 'div' );
			const dialog = document.createElement( 'div' );
			document.body.appendChild( overlay );
			document.body.appendChild( dialog );
			dialogManager.activeDialogs.push( { overlay, dialog, handleKey: null } );

			expect( () => dialogManager.closeAllDialogs() ).not.toThrow();
			expect( dialogManager.activeDialogs.length ).toBe( 0 );
		} );
	} );
} );
