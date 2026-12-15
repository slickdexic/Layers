'use strict';

const Renderer = require( '../../resources/ext.layers.shared/TextRenderer.js' );
const TextUtils = require( '../../resources/ext.layers.editor/TextUtils.js' );
require( '../../resources/ext.layers.editor/PageFields.js' );

describe( 'Page-owned field controls', () => {
	const fields = window.Layers.Editor.PageFields;
	const ref = 'v1:' + 'a'.repeat( 64 );
	const marker = '\uFFFC';
	const run = { text: marker, fieldRef: ref, style: { fontWeight: 'bold' } };
	const layer = { type: 'text', text: marker, richText: [ run ] };
	let data, target;
	const originalMsg = mw.msg;
	beforeEach( () => {
		target = { pageId: 7, revisionId: 18 };
		data = { ...target, sources: [ {
			path: [ { template: 'Step', occurrence: 2 } ],
			fields: [ { name: 'Pressure', ref, value: '12 bar' }, { name: 'Station', ref: 'station', value: 'Inlet' } ]
		} ] };
		jest.spyOn( mw.config, 'get' ).mockImplementation( ( key ) => key === 'wgLayersPageFields' ? data : { pageOwned: target } );
		mw.msg = ( key ) => key;
	} );
	afterEach( () => {
		mw.msg = originalMsg;
		jest.restoreAllMocks();
		document.body.replaceChildren();
	} );

	it( 'shows a repeated step and keeps the stored reference intact', () => {
		const copy = fields.preview( layer );
		expect( fields.lookup( ref ).source ).toBe( 'Step 2 · Inlet' );
		expect( copy.text ).toBe( '12 bar' );
		expect( copy.fontWeight ).toBe( 'bold' );
		expect( layer.text ).toBe( marker );
		expect( layer.richText[ 0 ].text ).toBe( marker );
		expect( fields.preview( { text: '{{pressure}}' } ).text ).toBe( '{{pressure}}' );
	} );

	it.each( [ 'pageId', 'revisionId' ] )( 'rejects a changed %s even after a valid lookup', ( key ) => {
		expect( fields.preview( layer ).text ).toBe( '12 bar' );
		target[ key ]++;
		expect( fields.lookup( ref ) ).toEqual( { display: 'layers-page-field-unavailable' } );
	} );

	it( 'distinguishes zero, blank, missing and ambiguous', () => {
		data.sources[ 0 ].fields[ 0 ].value = '0';
		expect( fields.preview( layer ).text ).toBe( '0' );
		data = { ...data, sources: [ { path: [], fields: [ { ref, value: '' } ] } ] };
		expect( fields.preview( layer ).text ).toBe( 'layers-page-field-empty' );
		data = { ...data, sources: [] };
		expect( fields.preview( layer ).text ).toBe( 'layers-page-field-missing' );
		data = { ...data, unresolved: { [ ref ]: 'ambiguous' } };
		expect( fields.preview( layer ).text ).toBe( 'layers-page-field-choose' );
	} );

	it( 'offers no controls on a legacy layer and no conversion on a missing value', () => {
		const group = document.createElement( 'div' );
		fields.toolbar( group, { config: {} } );
		fields.properties( { layer, editor: { config: {} } }, group );
		expect( group.childNodes.length ).toBe( 0 );
		data.sources = [];
		fields.properties( { layer, editor: { config: { pageOwned: target } } }, group );
		expect( group.querySelectorAll( 'button' ) ).toHaveLength( 1 );
		expect( group.textContent ).toContain( 'layers-page-field-change' );
		expect( group.textContent ).not.toContain( '12 bar' );
	} );

	it( 'searches the live catalogue and cancels with one Escape even with a search term', () => {
		const group = document.createElement( 'div' );
		const editor = { config: { pageOwned: target }, canvasManager: { canvas: {} }, addLayer: jest.fn() };
		fields.toolbar( group, editor );
		const proto = Object.getPrototypeOf( document.createElement( 'dialog' ) );
		const original = { showModal: proto.showModal, close: proto.close };
		try {
			proto.showModal = function () {
				this.open = true;
			};
			proto.close = function () {
				this.onclose();
			};
			group.querySelector( 'button' ).click();
			const search = document.querySelector( 'dialog input' );
			expect( document.activeElement ).toBe( search );
			search.value = 'absent';
			search.oninput();
			expect( document.querySelector( 'dialog select' ).hidden ).toBe( true );
			search.value = '12 BAR';
			search.oninput();
			expect( document.querySelector( 'dialog select' ).value ).toBe( ref );
			const source = document.querySelector( 'dialog optgroup' );
			expect( source.getAttribute( 'aria-label' ) ).toBe( source.label );
			expect( source.label ).toContain( 'Inlet' );
			search.dispatchEvent( new KeyboardEvent( 'keydown', { bubbles: true, key: 'Escape' } ) );
			expect( document.querySelector( 'dialog' ) ).toBeNull();
			expect( editor.addLayer ).not.toHaveBeenCalled();
		} finally {
			Object.assign( proto, original );
		}
	} );

	it( 'opens only the current unlocked selection and rechecks it on activation', () => {
		const startEditing = jest.fn();
		const live = { ...layer, id: 'a' };
		let ids = [ 'a' ];
		const editor = {
			config: { pageOwned: target }, stateManager: { get: () => ids }, getLayerById: () => live,
			canvasManager: { inlineTextEditor: { startEditing }, canvas: {} }
		};
		const action = () => {
			const form = document.createElement( 'div' );
			fields.properties( { editor, layer: live }, form );
			return form.querySelector( ':scope > button' );
		};
		const edit = action();
		expect( edit.textContent ).toBe( 'layers-page-field-edit' );
		edit.click();
		expect( startEditing ).toHaveBeenCalledWith( live, true );
		live.locked = true;
		expect( action() ).toBeNull();
		edit.click();
		live.locked = false;
		ids = [ 'a', 'b' ];
		expect( action() ).toBeNull();
		edit.click();
		ids = [ 'b' ];
		edit.click();
		ids = [ 'a' ];
		editor.pendingPdfPage = 2;
		edit.click();
		expect( startEditing ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'prioritizes only the linked step even when filtering out the selected field', () => {
		data.sources.unshift( { path: [ { template: 'Step', occurrence: 1 } ],
			fields: [ { name: 'Station', ref: 'other', value: 'Outlet' } ] } );
		const form = document.createElement( 'div' );
		const editor = { config: { pageOwned: target }, canvasManager: { canvas: {} } };
		const proto = Object.getPrototypeOf( document.createElement( 'dialog' ) );
		const original = proto.showModal;
		try {
			proto.showModal = jest.fn();
			fields.properties( { editor, layer }, form );
			form.querySelector( 'button' ).click();
			const list = document.querySelector( 'dialog select' );
			expect( list.value ).toBe( ref );
			const search = document.querySelector( 'dialog input' );
			search.value = 'Station';
			search.oninput();
			expect( Array.from( list.options, ( option ) => option.value ) ).toEqual( [ 'station', 'other' ] );
			expect( data.sources[ 0 ].fields[ 0 ].value ).toBe( 'Outlet' );
		} finally {
			proto.showModal = original;
		}
	} );

	it( 'converts exactly one value with its styling and ignores stale Properties controls', () => {
		const form = document.createElement( 'div' );
		const live = { ...layer, id: 'pressure', type: 'textbox' };
		const editor = {
			config: { pageOwned: target }, canvasManager: { canvas: {} },
			getLayerById: () => live, updateLayer: jest.fn()
		};
		fields.properties( { editor, layer: live }, form );
		form.querySelector( 'button:last-child' ).click();
		expect( editor.updateLayer ).toHaveBeenCalledWith( live.id, {
			text: '12 bar', richText: [ { text: '12 bar', style: run.style } ]
		}, { discrete: true, plainText: false } );
		live.richText = [ { text: 'later edit' } ];
		form.querySelector( 'button:last-child' ).click();
		expect( editor.updateLayer ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'renders and measures bold only on the field in a mixed sentence', () => {
		const sentence = { ...layer, text: 'A' + marker + 'B', richText: [ { text: 'A' }, run, { text: 'B' } ] };
		const paints = [];
		const ctx = {
			save() {}, restore() {},
			measureText( text ) {
				return { width: text.length * ( this.font.includes( 'bold' ) ? 2 : 1 ) };
			},
			fillText( text, x ) {
				paints.push( [ text, x, this.font ] );
			}
		};
		expect( TextUtils.measureTextLayer( sentence, ctx ).width ).toBe( 14 );
		const copy = fields.preview( sentence );
		const renderer = new Renderer( ctx );
		renderer.draw( copy );
		expect( paints ).toEqual( [ [ 'A', 0, '16px Arial' ], [ '12 bar', 1, 'bold 16px Arial' ], [ 'B', 13, '16px Arial' ] ] );
		const viewer = { ...copy, pageFieldText: true, richText: copy.richText.map( ( { text, style } ) => ( { text, style } ) ) };
		renderer.draw( viewer );
		expect( paints.slice( 3 ) ).toEqual( paints.slice( 0, 3 ) );
	} );
	it.each( [
		[ {}, '12 bar' ], [ { earlierCreation: true }, 'layers-page-field-unavailable' ],
		[ { publicationBlocked: true }, 'layers-page-field-unavailable' ]
	] )( 'only uses current field values in matching recovery previews %j', async ( flags, expected ) => {
		const Dialog = require( '../../resources/ext.layers.editor/PageOwnedRecoveryDialog.js' );
		const dialog = new Dialog( key => key );
		HTMLDialogElement.prototype.showModal = jest.fn();
		HTMLDialogElement.prototype.close = jest.fn();
		const candidate = { ...flags, editorState: { layers: [ layer ] } };
		const pending = dialog.confirm( candidate );
		try {
			expect( document.querySelector( 'dialog pre' ).textContent ).toBe( expected );
			expect( layer.text ).toBe( marker );
			expect( JSON.stringify( candidate ) ).not.toContain( '12 bar' );
		} finally {
			dialog.dispose();
			await pending;
		}
	} );

} );
