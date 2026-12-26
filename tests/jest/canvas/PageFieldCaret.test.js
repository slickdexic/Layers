'use strict';

// FEAT-9, UI-3. Exercise the picker and editable DOM together, without optional extensions.
const Converter = require( '../../../resources/ext.layers.editor/canvas/RichTextConverter.js' );
require( '../../../resources/ext.layers.editor/PageFields.js' );

describe( 'Mixed page fields in the inline editor', () => {
	const fields = window.Layers.Editor.PageFields;
	const inlet = { text: '\uFFFC', fieldRef: 'v1:' + 'a'.repeat( 64 ), style: { fontWeight: 'bold' } };
	const outlet = { text: '\uFFFC', fieldRef: 'v1:' + 'b'.repeat( 64 ) };
	const start = [ { text: 'From ' }, inlet, { text: ' to target.' } ];
	const target = { pageId: 7, revisionId: 18 };
	const key = ( name ) => document.activeElement.dispatchEvent(
		new KeyboardEvent( 'keydown', { key: name, bubbles: true, cancelable: true } )
	);
	let content, toolbar, input, editing, selection, data;
	const originalMsg = mw.msg;
	const proto = HTMLDialogElement.prototype;
	const dialog = { showModal: proto.showModal, close: proto.close };

	beforeEach( () => {
		mw.msg = name => name;
		data = { ...target, sources: [ {
			path: [ { template: 'Step', occurrence: 1 } ],
			fields: [
				{ name: 'Inlet', ref: inlet.fieldRef, value: '137 kilopascals' },
				{ name: 'Outlet', ref: outlet.fieldRef, value: '8 bar' }
			]
		} ] };
		jest.spyOn( mw.config, 'get' ).mockImplementation( name =>
			name === 'wgLayersPageFields' ? data : { pageOwned: target }
		);
		proto.showModal = function () {
			this.open = true;
		};
		proto.close = function ( value ) {
			this.returnValue = value;
			this.onclose();
		};
		content = document.createElement( 'div' );
		content.setAttribute( 'contenteditable', 'true' );
		content.tabIndex = 0;
		content.innerHTML = Converter.richTextToHtml( start );
		toolbar = document.createElement( 'div' );
		document.body.append( content, toolbar );
		const editor = { config: { pageOwned: target }, canvasManager: { canvas: {} } };
		editing = { canvasManager: { editor }, toolbarElement: toolbar, isEditing: true, _getEditableElement: () => content };
		fields.inline( editing );
		content.focus();
		selection = window.getSelection();
		input = jest.fn();
		content.addEventListener( 'input', input );
	} );

	afterEach( () => {
		mw.msg = originalMsg;
		window.getSelection().removeAllRanges();
		Object.assign( proto, dialog );
		jest.restoreAllMocks();
		document.body.replaceChildren();
	} );

	test.each( [ [ 0, 0 ], [ 3, 1 ], [ 15, 1 ] ] )( 'keeps the caret outside a read-only value at offset %i', ( offset, index ) => {
		content.replaceChildren( content.querySelector( '[data-layers-field]' ) );
		selection.collapse( content.firstChild.firstChild, offset );
		content.dispatchEvent( new InputEvent( 'beforeinput', { inputType: 'insertText' } ) );
		expect( selection.anchorNode ).toBe( content );
		expect( selection.anchorOffset ).toBe( index );
	} );

	test( 'Tab through size to the picker restores the word and wraps focus at either end', () => {
		selection.setBaseAndExtent( content.lastChild, 4, content.lastChild, 10 );
		key( 'Tab' );
		selection.removeAllRanges();
		toolbar.querySelector( 'button' ).click();
		const search = document.activeElement;
		search.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Tab', shiftKey: true, bubbles: true } ) );
		expect( document.activeElement ).toBe( document.querySelector( 'dialog footer button:last-child' ) );
		key( 'Tab' );
		expect( document.activeElement ).toBe( search );
		key( 'Escape' );
		expect( selection.toString() ).toBe( 'target' );
	} );

	test( 'one native font edit covers existing styles and inert fields, without replaying unrelated markup', () => {
		Object.defineProperty( content, 'isContentEditable', { value: true } );
		const original = document.execCommand;
		document.execCommand = jest.fn( ( command, flag, html ) => {
			const range = selection.getRangeAt( 0 );
			range.deleteContents();
			range.insertNode( range.createContextualFragment( html ) );
			return true;
		} );
		try {
			const text = document.createElement( 'span' );
			text.style.fontFamily = 'Roboto';
			text.dataset.layersLink = 'Valve inspection';
			text.title = 'ignored';
			text.textContent = 'valve';
			content.prepend( text );
			selection.selectAllChildren( content );
			expect( fields.format( content, 'fontFamily', 'Verdana', 1 ) ).toBe( true );
			expect( document.execCommand ).toHaveBeenCalledTimes( 1 );
			expect( content.querySelector( '[title]' ) ).toBeNull();
			const runs = Converter.htmlToRichText( content.innerHTML );
			expect( runs.every( run => run.style.fontFamily === 'Verdana' ) ).toBe( true );
			expect( runs[ 0 ].style.link ).toBe( 'Valve inspection' );
			expect( runs.find( run => run.fieldRef ) ).toEqual( {
				...inlet, style: { ...inlet.style, fontFamily: 'Verdana' }
			} );
			expect( content.textContent ).toContain( '137 kilopascals' );
			fields.format( content, 'fontFamily', 'Verdana', 1 );
			expect( document.execCommand ).toHaveBeenCalledTimes( 1 );
		} finally {
			document.execCommand = original;
		}
	} );

	test( 'one left arrow crosses the entire read-only value even if Firefox stops inside it', () => {
		const field = content.querySelector( '[data-layers-field]' );
		selection.collapse( field.firstChild, 14 );
		content.dispatchEvent( new KeyboardEvent( 'keyup', { key: 'ArrowLeft' } ) );
		expect( selection.anchorNode ).toBe( content );
		expect( content.childNodes[ selection.anchorOffset ] ).toBe( field );
		key( 'ArrowRight' );
		expect( content.childNodes[ selection.anchorOffset - 1 ] ).toBe( field );
		key( 'ArrowLeft' );
		expect( content.childNodes[ selection.anchorOffset ] ).toBe( field );
	} );

	test( 'a picker selection ending inside a field replaces it as one reference', () => {
		const field = content.querySelector( '[data-layers-field]' );
		selection.setBaseAndExtent( field.firstChild, 1, field.firstChild, 3 );
		toolbar.querySelector( 'button' ).click();
		document.querySelector( 'dialog select' ).value = outlet.fieldRef;
		key( 'Enter' );
		expect( Converter.htmlToRichText( content.innerHTML ) ).toEqual( [ start[ 0 ], outlet, start[ 2 ] ] );
		expect( content.textContent ).toBe( 'From 8 bar to target.' );
	} );

	it.each( [ 'Escape', 'Enter' ] )( 'upgrades the plain label only on insertion and uses the native edit on %s', action => {
		const plain = document.createElement( 'input' );
		plain.value = 'Check valve';
		document.body.append( plain );
		toolbar.replaceChildren();
		let current = plain;
		editing._getEditableElement = () => current;
		editing.upgradeInput = jest.fn( () => {
			current = content;
			content.textContent = plain.value;
			content.focus();
			const range = document.createRange();
			range.setStart( content.firstChild, plain.selectionStart );
			range.setEnd( content.firstChild, plain.selectionEnd );
			return range;
		} );
		fields.inline( editing );
		plain.focus();
		plain.setSelectionRange( 6, 11 );
		toolbar.querySelector( 'button' ).click();
		plain.setSelectionRange( 0, 0 );
		document.querySelector( 'dialog select' ).value = outlet.fieldRef;
		Object.defineProperty( content, 'isContentEditable', { value: true } );
		const original = document.execCommand;
		document.execCommand = jest.fn( () => {
			expect( selection.toString() ).toBe( 'valve' );
			return false;
		} );
		try {
			key( action );
			const count = action === 'Enter' ? 1 : 0;
			expect( editing.upgradeInput ).toHaveBeenCalledTimes( count );
			expect( document.execCommand ).toHaveBeenCalledTimes( count );
			expect( [ plain.selectionStart, plain.selectionEnd ] ).toEqual( [ 6, 11 ] );
			if ( count ) {
				expect( document.execCommand ).toHaveBeenCalledWith( 'insertHTML', false, expect.stringContaining( outlet.fieldRef ) );
				expect( content.textContent ).toBe( 'Check 8 bar' );
				expect( input ).toHaveBeenCalledTimes( 1 );
			}
		} finally {
			document.execCommand = original;
		}
	} );

	function chooseOutlet() {
		const tail = content.lastChild;
		selection.setBaseAndExtent( tail, 4, tail, 10 );
		expect( selection.toString() ).toBe( 'target' );
		toolbar.querySelector( 'button' ).click();
		const search = document.querySelector( 'dialog input' );
		expect( document.activeElement ).toBe( search );
		// Focus in the dialog can clear the browser selection in the editor.
		selection.removeAllRanges();
		search.value = 'Outlet';
		search.dispatchEvent( new Event( 'input' ) );
		key( 'ArrowDown' );
		expect( document.activeElement ).toBe( document.querySelector( 'dialog select' ) );
		expect( document.activeElement.value ).toBe( outlet.fieldRef );
	}

	it( 'replaces just the selected literal on Enter and leaves the caret immediately after the new field', () => {
		chooseOutlet();
		key( 'Enter' );
		expect( document.activeElement ).toBe( content );
		expect( input ).toHaveBeenCalledTimes( 1 );
		expect( selection.isCollapsed ).toBe( true );
		expect( selection.anchorNode ).toBe( content );
		expect( content.childNodes[ selection.anchorOffset - 1 ].dataset.layersField ).toBe( outlet.fieldRef );
		expect( content.childNodes[ selection.anchorOffset ].textContent ).toBe( '.' );
		expect( content.textContent ).toBe( 'From 137 kilopascals to 8 bar.' );
		expect( Converter.htmlToRichText( content.innerHTML ) ).toEqual( [
			start[ 0 ], inlet, { text: ' to ' }, outlet, { text: '.' }
		] );
	} );

	it.each( [ 'Escape', 'new revision' ] )( 'restores the selection without inserting on %s', reason => {
		chooseOutlet();
		if ( reason === 'new revision' ) {
			data = { ...data, revisionId: 19 };
		}
		key( reason === 'Escape' ? 'Escape' : 'Enter' );
		expect( document.activeElement ).toBe( content );
		expect( selection.toString() ).toBe( 'target' );
		expect( input ).not.toHaveBeenCalled();
		expect( Converter.htmlToRichText( content.innerHTML ) ).toEqual( start );
	} );

	it( 'ignores a pending choice when editing ends before the dialog closes', () => {
		chooseOutlet();
		editing.isEditing = false;
		key( 'Enter' );
		expect( input ).not.toHaveBeenCalled();
		expect( Converter.htmlToRichText( content.innerHTML ) ).toEqual( start );
	} );

	it( 'formats only the selected field at double zoom and stores the unscaled size', () => {
		chooseOutlet();
		key( 'Enter' );
		const spans = content.querySelectorAll( '[data-layers-field]' );
		spans[ 1 ].dispatchEvent( new MouseEvent( 'dblclick', { bubbles: true } ) );
		expect( selection.toString() ).toBe( '8 bar' );
		expect( fields.format( content, 'fontSize', 18, 2 ) ).toBe( true );
		expect( spans[ 1 ].style.fontSize ).toBe( '36px' );
		expect( spans[ 0 ].style.fontSize ).toBe( '' );
		selection.collapseToEnd();
		expect( fields.format( content, 'fontSize', 42, 2 ) ).toBe( false );
		expect( Converter.htmlToRichText( content.innerHTML, 2 ) ).toEqual( [
			start[ 0 ], inlet, { text: ' to ' }, { ...outlet, style: { fontSize: 18 } }, { text: '.' }
		] );
	} );
} );
