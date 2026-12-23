'use strict';
const Dialog = require( '../../resources/ext.layers.editor/PageOwnedRecoveryDialog.js' );
const EventManager = require( '../../resources/ext.layers.editor/EventManager.js' );
const CanvasEvents = require( '../../resources/ext.layers.editor/CanvasEvents.js' );
const { ToolbarKeyboard } = require( '../../resources/ext.layers.editor/ToolbarKeyboard.js' );

describe( 'PageOwnedRecoveryDialog', () => {
	let view, opener;
	beforeEach( () => {
		HTMLDialogElement.prototype.showModal = jest.fn( function () { this.open = true; } );
		HTMLDialogElement.prototype.close = jest.fn( function () { this.open = false; } );
		view = new Dialog( ( key, number ) => key + ( number || '' ) );
		opener = document.createElement( 'button' );
		document.body.appendChild( opener );
		opener.focus();
	} );
	afterEach( () => { view.dispose(); opener.remove(); } );

	it( 'keeps editor shortcuts out of recovery and lets Escape cancel one decision at a time', async () => {
		const editor = { save: jest.fn(), deleteSelected: jest.fn(), cancel: jest.fn() };
		const manager = new EventManager( editor );
		const toolbar = new ToolbarKeyboard( { editor } );
		const canvas = { canvas: document.createElement( 'canvas' ), selectAll: jest.fn() };
		const events = new CanvasEvents( canvas );
		manager.setupGlobalHandlers();
		manager.registerListener( document, 'keydown', toolbar.handleKeyboardShortcuts.bind( toolbar ) );
		const keydown = ( key, options = {} ) => document.activeElement.dispatchEvent(
			new KeyboardEvent( 'keydown', { key, bubbles: true, cancelable: true, ...options } ) );
		try {
			const pending = view.decide( { editorState: { layers: [ { text: 'Draft' } ] } } );
			const dialog = document.querySelector( 'dialog[open]' );
			const [ proceed, discard, cancel ] = dialog.querySelectorAll( 'button' );
			for ( const button of [ proceed, discard, cancel ] ) {
				button.focus();
				keydown( 's', { ctrlKey: true } );
				keydown( 'Delete' );
				keydown( 'a', { ctrlKey: true } );
			}
			expect( editor.save ).not.toHaveBeenCalled();
			expect( editor.deleteSelected ).not.toHaveBeenCalled();
			expect( canvas.selectAll ).not.toHaveBeenCalled();

			discard.click();
			expect( document.activeElement ).toBe( cancel );
			// A keyboard dismissal must not rely on a preventable native cancel.
			expect( keydown( 'Escape' ) ).toBe( false );
			expect( keydown( 'Escape', { repeat: true } ) ).toBe( false );
			expect( proceed.hidden ).toBe( false );
			expect( document.activeElement ).toBe( cancel );
			discard.click();
			expect( keydown( 'Escape' ) ).toBe( false );
			expect( dialog.open ).toBe( true );
			expect( proceed.hidden ).toBe( false );
			// Non-keyboard requests to dismiss the confirmation still work.
			discard.click();
			dialog.dispatchEvent( new Event( 'cancel', { cancelable: true } ) );
			expect( dialog.open ).toBe( true );
			expect( proceed.hidden ).toBe( false );
			expect( document.activeElement ).toBe( cancel );
			expect( keydown( 'Escape' ) ).toBe( true );
			dialog.dispatchEvent( new Event( 'cancel', { cancelable: true } ) );
			expect( await pending ).toBe( 'cancel' );
			expect( editor.cancel ).not.toHaveBeenCalled();
			expect( document.activeElement ).toBe( opener );
		} finally {
			manager.destroy();
			events.destroy();
		}
	} );

	it( 'requires explicit Discard confirmation and returns to recovery when confirmation is cancelled', async () => {
		const pending = view.decide( { editorState: { layers: [ { text: 'Draft' } ] } } );
		const dialog = document.querySelector( 'dialog' ), buttons = dialog.querySelectorAll( 'button' );
		expect( Array.from( buttons, button => button.textContent ) ).toEqual( [
			'layers-page-draft-dialog-continue', 'layers-page-draft-dialog-discard-open', 'layers-page-draft-dialog-cancel-opening' ] );
		buttons[ 1 ].click(); expect( document.activeElement ).toBe( buttons[ 2 ] );
		expect( buttons[ 1 ].textContent ).toBe( 'layers-page-draft-dialog-discard' );
		buttons[ 2 ].click(); expect( buttons[ 0 ].hidden ).toBe( false );
		expect( buttons[ 1 ].textContent ).toBe( 'layers-page-draft-dialog-discard-open' );
		buttons[ 1 ].click(); buttons[ 1 ].click(); expect( await pending ).toBe( 'discard' );
	} );

	it( 'renders markup as text and returns the selected index without modifying draft data', async () => {
		const candidates = [ { editorState: { layers: [ { text: '<img src=x onerror=alert(1)>' } ] } },
			{ editorState: { layers: [ { text: 'Second draft' } ] } } ];
		const result = view.choose( candidates );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'img' ) ).toBeNull();
		expect( dialog.querySelector( 'pre' ).textContent ).toContain( '<img' );
		const select = dialog.querySelector( 'select' );
		expect( document.activeElement ).toBe( select );
		select.value = '1';
		select.dispatchEvent( new Event( 'change' ) );
		expect( dialog.querySelector( 'pre' ).textContent ).toBe( 'Second draft' );
		dialog.querySelector( 'button' ).click();
		expect( await result ).toBe( 1 );
		expect( candidates[ 0 ].editorState.layers[ 0 ].text ).toContain( '<img' );
		expect( document.activeElement ).toBe( opener );
	} );

	it( 'handles Escape cancellation without selecting or deleting a draft', async () => {
		const result = view.confirm( { editorState: { layers: [] }, publicationBlocked: true } );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'p' ).textContent ).toBe( 'layers-page-draft-blocked' );
		dialog.dispatchEvent( new Event( 'cancel', { cancelable: true } ) );
		expect( await result ).toBe( false );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
		expect( document.activeElement ).toBe( opener );
	} );

	it( 'disables unreadable records and bounds hostile or unusually long preview text', async () => {
		const result = view.choose( [ {}, { editorState: { layers: [ null, { text: 'x'.repeat( 10000 ) } ] } } ] );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'button' ).disabled ).toBe( true );
		const select = dialog.querySelector( 'select' );
		select.value = '1';
		select.dispatchEvent( new Event( 'change' ) );
		expect( dialog.querySelector( 'pre' ).textContent ).toHaveLength( 200 );
		view.dispose();
		expect( await result ).toBeNull();
	} );

	it( 'disposal resolves a pending decision and removes its modal', async () => {
		const result = view.choose( [ { editorState: { layers: [] } } ] );
		view.dispose();
		expect( await result ).toBeNull();
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );

	it.each( [ { base: 89 }, { current: 90 } ] )( 'one existing draft has no selector and a collapsed revision', async identity => {
		const choice = view.choose( [ { ...identity, editorState: { layers: [ { text: 'Move arrow' } ] }, label: 'Manual' } ] );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'select' ) ).toBeNull();
		expect( dialog.querySelector( 'details' ).open ).toBe( false );
		expect( dialog.querySelector( 'details' ).textContent ).toContain( String( identity.base || identity.current ) );
		expect( dialog.querySelector( 'h2' ).textContent ).toBe( 'layers-draft-resume-title' );
		expect( dialog.querySelector( '.layers-page-recovery-intro' ).textContent ).toBe( 'layers-draft-resume-without-timeManual' );
		expect( dialog.querySelector( '.layers-page-recovery-warning' ).hidden ).toBe( true );
		const open = dialog.querySelector( '.layers-page-recovery-saved' );
		expect( Boolean( open ) ).toBe( Boolean( identity.base ) );
		( open || dialog.querySelector( '.layers-page-recovery-primary' ) ).click();
		expect( await choice ).toBe( open ? 'saved' : 0 );
	} );


	it.each( [ 'undo', 'redo', 'both' ] )( 'holds the %s decision until the restored editor is ready', async historyKind => {
		const stop = jest.fn();
		const result = view.choose( [ {
			current: 10, savedAt: 45, historyKind, allowSaved: true, label: 'A', editorState: { layers: [] }
		} ], stop );
		const dialog = document.querySelector( 'dialog[open]' );
		const proceed = dialog.querySelector( '.layers-page-recovery-primary' );
		proceed.click();
		expect( await result ).toBe( 0 );
		expect( dialog.open ).toBe( true );
		expect( dialog.contains( document.activeElement ) ).toBe( true );
		const status = dialog.querySelector( '.layers-page-recovery-intro[aria-live="polite"]' );
		expect( status.textContent ).toBe( 'layers-draft-resume-history-restoring' );
		const observer = new MutationObserver( jest.fn() );
		observer.observe( status, { childList: true } );
		expect( dialog.querySelectorAll( 'button:enabled' ) ).toHaveLength( 1 );
		for ( const button of dialog.querySelectorAll( 'button:disabled' ) ) { button.click(); }
		expect( observer.takeRecords() ).toHaveLength( 0 );
		observer.disconnect();
		view.finishHistory();
		expect( dialog.isConnected ).toBe( false );
		expect( document.activeElement ).toBe( opener );
		window.dispatchEvent( new Event( 'pagehide' ) );
		expect( stop ).not.toHaveBeenCalled();
	} );

	it.each( [ 'cancel', 'escape', 'pagehide' ] )( 'abandons pending history on %s', async action => {
		const stop = jest.fn();
		const result = view.choose( [ {
			current: 10, savedAt: 45, historyKind: 'undo', label: 'A', editorState: { layers: [] }
		} ], stop );
		const dialog = document.querySelector( 'dialog[open]' );
		dialog.querySelector( '.layers-page-recovery-primary' ).click();
		expect( await result ).toBe( 0 );
		const late = view.finishHistory;
		if ( action === 'pagehide' ) {
			window.dispatchEvent( new Event( 'pagehide' ) );
		} else if ( action === 'escape' ) {
			dialog.dispatchEvent( new Event( 'cancel', { cancelable: true } ) );
		} else {
			dialog.querySelector( 'button:enabled' ).click();
		}
		late();
		window.dispatchEvent( new Event( 'pagehide' ) );
		expect( stop ).toHaveBeenCalledTimes( 1 );
		expect( stop ).toHaveBeenCalledWith( action !== 'pagehide' );
		expect( dialog.isConnected ).toBe( false );
	} );

	it.each( [ 'undo', 'redo', 'both' ] )( 'offers only local %s history and confirms discard', async historyKind => {
		const choice = view.choose( [ { current: 10, savedAt: 45, historyKind, label: 'A', editorState: { layers: [] } } ] );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'h2' ).textContent ).toBe( 'layers-draft-resume-history-title' );
		expect( dialog.querySelector( '.layers-page-recovery-intro' ).textContent ).toBe( 'layers-draft-resume-history-' + historyKind + 'A' );
		const [ accept, discard, cancel ] = dialog.querySelectorAll( '.layers-page-recovery-actions button' );
		expect( accept.textContent ).toBe( 'layers-draft-resume-history-recover' );
		discard.click();
		expect( dialog.textContent ).toContain( 'layers-draft-resume-history-confirm' );
		expect( document.activeElement ).toBe( cancel );
		cancel.click();
		expect( discard.textContent ).toBe( 'layers-draft-resume-history-discard' );
		discard.click();
		expect( discard.textContent ).toBe( 'layers-draft-resume-history-discard' );
		discard.click();
		expect( await choice ).toEqual( { discard: 0 } );
	} );

	it( 'confirms only the selected copy and keeps the choice when backing out of discard', async () => {
		const choices = [ 'A', 'B' ].map( label => ( {
			current: 101, savedAt: 12345, label, editorState: { layers: [ { text: label } ] }
		} ) );
		const choice = view.choose( choices );
		const dialog = document.querySelector( 'dialog' ), select = dialog.querySelector( 'select' );
		select.value = '1';
		select.dispatchEvent( new Event( 'change' ) );
		expect( dialog.querySelector( 'pre' ).textContent ).toBe( 'B' );
		expect( dialog.querySelector( '.layers-page-recovery-intro' ).textContent ).toBe( 'layers-draft-resume-with-timeB' );
		expect( select.selectedOptions[ 0 ].textContent ).toContain( new Date( 12345 ).toLocaleString() );
		const [ accept, discard, cancel ] = dialog.querySelectorAll( '.layers-page-recovery-actions button' );
		discard.click();
		expect( cancel.textContent ).toBe( 'layers-draft-resume-keep' );
		expect( document.activeElement ).toBe( cancel );
		cancel.click();
		expect( accept.hidden ).toBe( false );
		expect( select.value ).toBe( '1' );
		discard.click(); discard.click();
		expect( await choice ).toEqual( { discard: 1 } );
	} );

	it( 'closing the existing draft prompt has the same effect as Cancel', async () => {
		const choice = view.choose( [ { base: 15, editorState: { layers: [] } } ] );
		document.querySelector( 'dialog' ).dispatchEvent( new Event( 'close' ) );
		expect( await choice ).toBeNull();
		expect( document.activeElement ).toBe( opener );
	} );

	it( 'uses the approved recovery and discard wording for earlier drafts', async () => {
		const messages = require( '../../i18n/en.json' );
		const prompt = new Dialog( ( key, ...args ) => messages[ key ].replace( /\$(\d+)/g, ( _, n ) => String( args[ n - 1 ] ) ), true );
		const pending = prompt.choose( [ { base: 301, publicationBlocked: true, editorState: { layers: [] },
			label: 'Valve <a>' } ] );
		const dialog = document.querySelector( 'dialog' );
		expect( dialog.querySelector( 'h2' ).textContent ).toBe( 'Recover unsaved changes?' );
		expect( dialog.querySelector( '.layers-page-recovery-intro' ).textContent ).toBe(
			'You have unsaved changes to “Valve <a>” in this browser.' );
		expect( dialog.querySelector( 'a' ) ).toBeNull();
		expect( dialog.querySelector( '.layers-page-recovery-context' ).textContent ).toContain( 'The page has changed.' );
		expect( dialog.querySelector( '.layers-page-recovery-saved' ).textContent ).toBe( 'Open saved version' );
		const buttons = Array.from( dialog.querySelectorAll( '.layers-page-recovery-actions button' ) );
		expect( buttons.map( item => item.textContent ) ).toEqual( [ 'Recover changes', 'Discard changes', 'Cancel' ] );
		buttons[ 1 ].click();
		expect( buttons[ 1 ].textContent ).toBe( 'Discard draft' );
		expect( buttons[ 2 ].textContent ).toBe( 'Keep draft' );
		buttons[ 1 ].click();
		expect( await pending ).toEqual( { discard: 0 } );
	} );

	it( 'fails closed if native modal support is unavailable', async () => {
		HTMLDialogElement.prototype.showModal = undefined;
		expect( await view.confirm( { editorState: { layers: [] } } ) ).toBe( false );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
	} );
} );
