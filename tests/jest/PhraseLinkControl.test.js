'use strict';

const InlineTextEditor = require( '../../resources/ext.layers.editor/canvas/InlineTextEditor.js' );
const Converter = require( '../../resources/ext.layers.editor/canvas/RichTextConverter.js' );
require( '../../resources/ext.layers.editor/PageFields.js' );
require( '../../resources/ext.layers.editor/canvas/PhraseLinkControl.js' );
require( '../../resources/ext.layers/viewer/PhraseLinks.js' );

describe( 'Links in textbox selections', () => {
	let editor, el, selection, toolbarElement, ready;
	beforeEach( () => {
		mw.msg = key => key;
		el = document.createElement( 'div' );
		toolbarElement = document.createElement( 'div' );
		document.body.append( el, toolbarElement );
		selection = window.getSelection();
		editor = { editingLayer: { type: 'textbox' }, isEditing: true, toolbarElement, _getEditableElement: () => el };
		ready = true;
		window.Layers.Editor.phraseControl( editor, el, () => ready );
	} );
	afterEach( () => {
		selection.removeAllRanges();
		document.body.replaceChildren();
	} );

	function open( a, start, b, end ) {
		const range = document.createRange();
		range.setStart( a, start );
		range.setEnd( b, end );
		selection.removeAllRanges();
		selection.addRange( range );
		const action = toolbarElement.querySelector( '.layers-phrase-link' );
		action.disabled = false;
		const proto = window.HTMLDialogElement.prototype;
		const show = proto.showModal;
		proto.showModal = jest.fn();
		action.click();
		proto.showModal = show;
		const dialog = document.querySelector( '.layers-phrase-picker' );
		dialog.close = value => {
			dialog.returnValue = value;
			dialog.onclose();
		};
		return dialog;
	}

	test( 'splits only selected words and preserves their styling, even after a partial unlink', () => {
		const target = 'Guide#Air & water';
		el.innerHTML = '<b>Use the pump</b> before starting';
		const text = el.firstChild.firstChild;
		const dialog = open( text, 8, el.lastChild, 7 );
		dialog.querySelector( 'input' ).value = target;
		dialog.close( 'apply' );
		const read = () => Converter.htmlToRichText( el.innerHTML );
		expect( read().map( item => item.style?.link ) ).toEqual( [ undefined, target, target, undefined ] );
		const node = el.querySelector( '[data-layers-link]' ).firstChild;
		const remove = open( node, 1, node, 3 );
		expect( remove.querySelector( 'input' ).value ).toBe( target );
		remove.close( 'remove' );
		expect( read().find( item => item.text === 'um' ) ).toEqual( { text: 'um', style: { fontWeight: 'bold' } } );
		expect( el.textContent ).toBe( 'Use the pump before starting' );
		expect( el.querySelector( 'a' ) ).toBeNull();
	} );

	test( 'expanded field stays atomic, quoted values round trip as inert text', () => {
		const ref = 'v1:' + 'a'.repeat( 64 );
		const link = 'Help:"Valve" & <guide>';
		const raw = [ { text: '\uFFFC', fieldRef: ref, style: { link } } ];
		el.innerHTML = Converter.richTextToHtml( raw );
		el.firstChild.textContent = '120 kPa';
		const text = el.firstChild.firstChild;
		const dialog = open( text, 1, text, 2 );
		expect( dialog.querySelector( 'input' ).value ).toBe( link );
		dialog.close( 'apply' );
		expect( Converter.htmlToRichText( el.innerHTML ) ).toEqual( raw );
		expect( el.childElementCount ).toBe( 1 );
		expect( selection.toString() ).toBe( '120 kPa' );
	} );

	test( 'blank lines in linked text stay aligned with the saved runs', () => {
		const editing = Object.assign( Object.create( InlineTextEditor.prototype ), editor, {
			_isRichTextMode: true, editorElement: el, _getContentElement: () => el
		} );
		el.innerHTML = '<span data-layers-link="Manual">A</span><div><br></div><div>B</div>';
		const { text, richText } = editing.getPendingTextContent();
		expect( text ).toBe( 'A\n\nB' );
		expect( richText.map( part => part.text ).join( '' ) ).toBe( text );
	} );

	test( 'cancellation or stale editing context leaves formatting alone', () => {
		el.textContent = 'Manual';
		open( el.firstChild, 0, el.firstChild, 3 ).close();
		const dialog = open( el.firstChild, 0, el.firstChild, 4 );
		dialog.querySelector( 'input' ).value = '#Start';
		ready = false;
		dialog.close( 'apply' );
		expect( el.innerHTML ).toBe( 'Manual' );
	} );

	test( 'wraps, clips, groups and replaces geometry for each paint', () => {
		const layer = { id: 'test', type: 'textbox', x: 100, y: 100, width: 120, height: 40, rotation: 40 };
		const links = window.Layers.Viewer.phraseLinks;
		links.begin( el );
		const add = links.collect( el, layer, -60, -20 );
		add( 'Help', -10, -8, 80, 10, 'first' );
		add( 'Help', -60, 20, 20, 10, 'second' );
		add( 'Help', -40, 20, 4, 10, '.', true );
		add( 'Other', 66, -5, 20, 10, 'clipped' );
		expect( links( el, layer ) ).toEqual( [ { link: 'Help', text: 'first second.', rects: [
			{ x: 150, y: 104, width: 70, height: 10 },
			{ x: 100, y: 132, width: 20, height: 8 },
			{ x: 120, y: 132, width: 4, height: 8 }
		] } ] );
		links.begin( el );
		expect( links( el, layer ) ).toEqual( [] );
	} );
} );
