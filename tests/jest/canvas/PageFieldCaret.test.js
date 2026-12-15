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
