'use strict';

const { context } = require( './fixtures/workingCopyImportContext.js' );
require( '../../resources/ext.layers.editor/ui/LayerLinkField.js' );
const Form = require( '../../resources/ext.layers.editor/ui/PropertiesForm.js' );
require( '../../resources/ext.layers.editor/ui/PropertyBuilders.js' );
const ValidationManager = require( '../../resources/ext.layers.editor/ValidationManager.js' );
const Publish = require( '../../resources/ext.layers.editor/PageOwnedPublishClient.js' );
require( '../../resources/ext.layers.editor/LayersEditor.js' );
const Editor = window.Layers.Core.Editor;

describe( 'Link in page-owned Properties', () => {
	let c, editor;
	const selected = () => editor.getLayerById( 'old' );
	const field = ( layer = selected() ) => {
		const form = Form.create( layer, editor, jest.fn() );
		editor.layerPanel.propertiesPanel.replaceChildren( form );
		return form.querySelector( 'input[data-prop="link"]' );
	};
	const enter = ( input, text ) => {
		input.value = text;
		input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		jest.advanceTimersByTime( 300 );
	};
	const select = () => c.store.set( 'selectedLayerIds', [ 'old' ] );

	beforeEach( async () => {
		jest.useFakeTimers();
		c = await context( 'slide', true );
		editor = c.editor;
		editor.config.pageOwned = true;
		editor.apiManager = { pageOwnedBridge: c.bridge };
		editor.validationManager = new ValidationManager( editor );
		editor.layerPanel.propertiesPanel = document.body.appendChild( document.createElement( 'div' ) );
		for ( const method of [ 'getLayerById', 'isLayerEffectivelyLocked', 'markDirty', 'updateLayer' ] ) {
			editor[ method ] = Editor.prototype[ method ];
		}
		editor.saveState = description => c.history.saveState( description );
		select();
	} );

	afterEach( () => {
		editor.layerPanel.propertiesPanel.remove();
		c.bridge.dispose();
		jest.clearAllTimers();
		jest.useRealTimers();
	} );

	test.each( [
		'text', 'textbox', 'callout', 'image', 'arrow', 'rectangle', 'circle', 'ellipse',
		'polygon', 'star', 'line', 'path', 'customShape', 'marker', 'dimension', 'angleDimension'
	] )( '%s has one labelled text field last, with help and no active link', type => {
		const input = field( { ...selected(), type, link: 'CC:Pump setup#Checks' } );
		expect( input.type ).toBe( 'text' );
		expect( input.value ).toBe( 'CC:Pump setup#Checks' );
		expect( input.form.lastElementChild ).toBe( input.parentElement );
		expect( input.labels[ 0 ].textContent ).toBe( 'Link' );
		const help = input.parentElement.querySelector( 'small' );
		expect( input.getAttribute( 'aria-describedby' ) ).toBe( help.id );
		expect( help.textContent ).toContain( 'Leave blank' );
		expect( input.form.querySelector( 'a' ) ).toBeNull();
	} );

	test( 'closed shape can keep a plain note, restore paint on last removal and save literal destinations', () => {
		c.store.set( 'layers', [ { ...selected(), type: 'polygon' } ] );
		const link = field();
		const note = link.form.querySelector( '[data-prop="hoverText"]' );
		const highlight = link.form.querySelector( '[data-prop="hoverOnly"]' );
		expect( highlight.disabled ).toBe( true );
		enter( note, '<pin> & filter' );
		highlight.checked = true;
		highlight.dispatchEvent( new Event( 'input' ) );
		expect( selected() ).toMatchObject( { hoverOnly: true, hoverText: '<pin> & filter' } );
		enter( link, 'Help:Valve' );
		enter( note, '' );
		expect( selected().hoverOnly ).toBe( true );
		enter( link, '' );
		expect( selected() ).not.toHaveProperty( 'hoverOnly' );
		expect( highlight.checked ).toBe( false );
		expect( field( { ...selected(), type: 'path' } ).form.querySelector( '[data-prop="hoverText"]' ).disabled ).toBe( true );
		expect( field( { ...selected(), type: 'path', freeform: true } ).form.querySelector( '[data-prop="hoverText"]' ) ).toBeTruthy();
	} );

	test.each( [ 'image', 'customShape' ] )( '%s reveal and opacity are independent of the original artwork', type => {
		c.store.set( 'layers', [ { ...selected(), type, opacity: 0.4 } ] );
		const input = field();
		const panel = input.form.querySelector( '.layers-prop-link details' );
		const note = input.form.querySelector( '[data-prop="hoverText"]' );
		const toggle = panel.querySelector( '[data-prop="revealOnHover"]' );
		const opacity = panel.querySelector( '[data-hover-prop="hoverOpacity"]' );
		expect( panel.hidden ).toBe( true );
		expect( note.disabled ).toBe( true );
		enter( input, 'Guide' );
		expect( panel.hidden ).toBe( false );
		expect( opacity.value ).toBe( '40' );
		expect( selected() ).not.toHaveProperty( 'hoverOpacity' );
		enter( note, 'Open <guide>' );
		toggle.click();
		enter( opacity, '85' );
		const expected = { link: 'Guide', hoverText: 'Open <guide>', revealOnHover: true, opacity: 0.4, hoverOpacity: 0.85 };
		expect( selected() ).toMatchObject( expected );
		expect( selected() ).not.toHaveProperty( 'hoverOnly' );
		panel.querySelector( 'button' ).click();
		expect( selected() ).not.toHaveProperty( 'hoverOpacity' );
		expect( selected() ).not.toHaveProperty( 'revealOnHover' );
		expect( selected().hoverText ).toBe( 'Open <guide>' );
		expect( opacity.value ).toBe( '40' );
		expect( toggle.checked ).toBe( false );
		expect( c.history.undo() ).toBe( true );
		expect( selected() ).toMatchObject( expected );
		select();
		enter( field(), '' );
		expect( selected() ).toEqual( { id: 'old', type, text: 'old', opacity: 0.4 } );
	} );

	test( 'linked text saves a note and opacity, and clearing the link removes both', async () => {
		const input = field();
		const panel = input.form.querySelector( '.layers-prop-link details' );
		expect( panel.hidden ).toBe( true );
		enter( input, 'Help' );
		expect( panel.hidden ).toBe( false );
		enter( panel.querySelector( '[data-hover-prop]' ), '75' );
		enter( input.form.querySelector( '[data-prop="hoverText"]' ), 'Open help' );
		c.publisher.publish.mockResolvedValue( { revisionId: 13 } );
		await c.bridge.save();
		const saved = JSON.parse( c.publisher.publish.mock.calls[ 0 ][ 0 ].snapshotJson );
		expect( saved.surfaces[ 0 ].layers[ 0 ] ).toMatchObject( {
			link: 'Help', hoverText: 'Open help', hoverOpacity: 0.75
		} );
		select();
		enter( field(), '' );
		expect( selected() ).not.toHaveProperty( 'hoverText' );
	} );

	test( 'closed area keeps explicit zero and can resume inherited paint after clearing the note', () => {
		c.store.set( 'layers', [ { ...selected(), type: 'rectangle', fillOpacity: 0.25 } ] );
		const input = field();
		const panel = input.form.querySelector( '.layers-prop-link details' );
		const note = input.form.querySelector( '[data-prop="hoverText"]' );
		const highlight = input.form.querySelector( '[data-prop="hoverOnly"]' );
		enter( note, 'Valve' );
		expect( panel.hidden ).toBe( false );
		enter( panel.querySelector( '[data-hover-prop="hoverFillOpacity"]' ), '0' );
		enter( panel.querySelector( '[data-hover-prop="hoverStrokeOpacity"]' ), '68' );
		expect( selected() ).toMatchObject( { fillOpacity: 0.25, hoverFillOpacity: 0, hoverStrokeOpacity: 0.68 } );
		highlight.click();
		expect( panel.hidden ).toBe( true );
		highlight.click();
		expect( panel.hidden ).toBe( false );
		expect( selected().hoverFillOpacity ).toBe( 0 );
		enter( note, '' );
		expect( selected() ).not.toHaveProperty( 'hoverFillOpacity' );
		expect( selected() ).not.toHaveProperty( 'hoverStrokeOpacity' );
	} );

	test.each( [ 'text', 'textbox', 'callout', 'arrow', 'marker', 'dimension', 'angleDimension' ] )(
		'%s inherits normal appearance and preserves it through reset and unlink', type => {
			c.store.set( 'layers', [ { ...selected(), type, opacity: 0.4 } ] );
			const link = field();
			const panel = link.form.querySelector( '.layers-prop-link details' );
			expect( panel.hidden ).toBe( true );
			enter( link, 'Guide' );
			expect( panel.hidden ).toBe( false );
			expect( panel.querySelector( 'input[type="checkbox"]' ) ).toBeNull();
			const controls = panel.querySelectorAll( '[data-hover-prop]' );
			expect( controls ).toHaveLength( type === 'arrow' ? 3 : 1 );
			expect( controls[ 0 ].value ).toBe( '40' );
			enter( controls[ 0 ], '90' );
			const expected = { opacity: 0.4, hoverOpacity: 0.9, link: 'Guide' };
			if ( type === 'arrow' ) {
				enter( controls[ 1 ], '0' );
				enter( controls[ 2 ], '60' );
				Object.assign( expected, { hoverFillOpacity: 0, hoverStrokeOpacity: 0.6 } );
			}
			expect( selected() ).toMatchObject( expected );
			panel.querySelector( 'button' ).click();
			expect( controls[ 0 ].value ).toBe( '40' );
			expect( selected().link ).toBe( 'Guide' );
			expect( c.history.undo() ).toBe( true );
			expect( selected() ).toMatchObject( expected );
			select();
			enter( field(), '' );
			expect( selected().opacity ).toBe( 0.4 );
			for ( const key of [ 'link', 'hoverOpacity', 'hoverFillOpacity', 'hoverStrokeOpacity' ] ) {
				expect( selected() ).not.toHaveProperty( key );
			}
			expect( c.history.undo() ).toBe( true );
			expect( selected() ).toMatchObject( expected );
			expect( c.history.redo() ).toBe( true );
			expect( selected() ).not.toHaveProperty( 'hoverOpacity' );
		}
	);

	test.each( [ 'line', 'path' ] )( '%s gets stroke only and stale fields do nothing', type => {
		c.store.set( 'layers', [ { ...selected(), type, link: 'Guide' } ] );
		const panel = field().form.querySelector( '.layers-prop-link details' );
		expect( panel.querySelectorAll( 'input[type="range"]' ) ).toHaveLength( 1 );
		const slider = panel.querySelector( '[data-hover-prop="hoverStrokeOpacity"]' );
		enter( slider, '60' );
		expect( selected().hoverStrokeOpacity ).toBe( 0.6 );
		field();
		enter( slider, '80' );
		panel.querySelector( 'button' ).click();
		expect( selected().hoverStrokeOpacity ).toBe( 0.6 );
	} );

	test( 'Save and PDF navigation leave unfinished corners under the author control', async () => {
		const tool = { prepareSave: jest.fn( () => false ) };
		const instance = { canvasManager: { freeformTool: tool }, page: 1, pageCount: 2, performPageNavigation: jest.fn() };
		expect( await Editor.prototype.saveCurrentPage.call( instance ) ).toBe( false );
		expect( await Editor.prototype.navigateToPage.call( instance, 2 ) ).toBe( false );
		expect( tool.prepareSave ).toHaveBeenCalledTimes( 2 );
		expect( instance.performPageNavigation ).not.toHaveBeenCalled();
		tool.prepareSave.mockReturnValue( true );
		Editor.prototype.navigateToPage.call( instance, 2 );
		expect( instance.performPageNavigation ).toHaveBeenCalledWith( 2 );
	} );

	test( 'legacy, grouped, locked, read-only, unsupported and multiple selections cannot edit a target', () => {
		const original = selected();
		for ( const type of [ 'group', 'blur', 'unknown' ] ) {
			expect( field( { ...original, type } ) ).toBeNull();
		}
		expect( field( { ...original, locked: true } ) ).toBeNull();
		c.store.set( 'layers', [ { ...original, parentGroup: 'g' }, { id: 'g', type: 'group', locked: true } ] );
		expect( field() ).toBeNull();
		c.store.set( 'layers', [ original ] );
		const status = jest.spyOn( c.session, 'getStatus' ).mockReturnValue( { readOnly: true } );
		expect( field() ).toBeNull();
		status.mockRestore();
		c.store.set( 'selectedLayerIds', [ 'other', 'old' ] );
		expect( field() ).toBeNull();
		select();
		editor.config.pageOwned = false;
		expect( field() ).toBeNull();
	} );

	test( 'detached controls and stale selections cannot update a different draft', () => {
		const detached = field(), current = field();
		enter( detached, 'Old page' );
		c.store.set( 'selectedLayerIds', [] );
		enter( current, 'Another selection' );
		select();
		editor.config = { ...editor.config };
		enter( current, 'Another page' );
		expect( selected() ).not.toHaveProperty( 'link' );
	} );

	test( 'add, replace, remove and undo or redo without changing the original text', () => {
		const input = field();
		enter( input, 'CC:Pump setup#Checks' );
		expect( selected().link ).toBe( 'CC:Pump setup#Checks' );
		enter( input, '#Checks' );
		expect( selected().link ).toBe( '#Checks' );
		enter( input, '' );
		expect( selected() ).not.toHaveProperty( 'link' );
		expect( c.history.undo() ).toBe( true );
		expect( selected().link ).toBe( '#Checks' );
		expect( c.history.undo() ).toBe( true );
		expect( selected().link ).toBe( 'CC:Pump setup#Checks' );
		expect( c.history.redo() ).toBe( true );
		expect( c.history.redo() ).toBe( true );
		expect( selected() ).toEqual( { type: 'text', id: 'old', text: 'old' } );
	} );

	test( 'PDF creation can hand off the existing field to its saved session only', () => {
		editor.apiManager.pageOwnedBridge = null;
		editor.apiManager.pageOwnedCreation = {};
		const input = field();
		editor.apiManager.pageOwnedBridge = c.bridge;
		enter( input, 'Wrong bridge' );
		expect( selected() ).not.toHaveProperty( 'link' );
		editor.apiManager.pageOwnedCreation.savedBridge = c.bridge;
		enter( input, 'After Save' );
		expect( selected().link ).toBe( 'After Save' );
	} );

	test( 'leaving the field before the debounce allows an immediate Undo', () => {
		const input = field();
		input.value = 'Inlet';
		input.dispatchEvent( new Event( 'input' ) );
		expect( editor._pendingLayerHistory ).toEqual( expect.any( Function ) );
		input.dispatchEvent( new Event( 'change' ) );
		expect( editor._updateLayerSaveTimer ).toBeNull();
		expect( editor._pendingLayerHistory ).toBeNull();
		expect( c.history.undo() ).toBe( true );
		expect( selected() ).not.toHaveProperty( 'link' );
		jest.advanceTimersByTime( 300 );
		expect( c.history.redo() ).toBe( true );
		expect( selected().link ).toBe( 'Inlet' );
	} );

	test( 'Save and reopen preserve a URL literally and clearing omits the key from publication', async () => {
		const value = 'https://example.org/manual?one=1&label=pump#Checks';
		enter( field(), value );
		c.publisher.publish.mockResolvedValue( { revisionId: 13 } );
		await c.bridge.save();
		const saved = JSON.parse( c.publisher.publish.mock.calls[ 0 ][ 0 ].snapshotJson );
		expect( saved.surfaces[ 0 ].layers[ 0 ].link ).toBe( value );
		expect( saved.surfaces[ 1 ] ).toEqual( c.base.surfaces[ 1 ] );
		const reopened = await context( 'slide', true, saved, 13 );
		try {
			expect( reopened.store.state.layers[ 0 ].link ).toBe( value );
		} finally {
			reopened.bridge.dispose();
		}
		select();
		enter( field(), '' );
		c.publisher.publish.mockResolvedValue( { revisionId: 14 } );
		await c.bridge.save();
		const next = JSON.parse( c.publisher.publish.mock.calls[ 1 ][ 0 ].snapshotJson );
		expect( next.surfaces[ 0 ].layers[ 0 ] ).not.toHaveProperty( 'link' );
	} );

	test( 'server refusal keeps the exact invalid draft editable and presents the supplied message', async () => {
		const info = 'Check the link. Enter a wiki page, section or web address allowed by this wiki.';
		const client = new Publish( { postWithToken: () => Promise.reject( {
			error: { code: 'layers-invalid-snapshot', info }
		} ) } );
		c.publisher.publish.mockImplementation( request => client.publish( request ) );
		const input = field();
		enter( input, ' Invalid title ' );
		expect( selected().link ).toBe( ' Invalid title ' );
		await expect( c.bridge.save() ).rejects.toMatchObject( { code: 'layers-invalid-snapshot', message: info } );
		expect( c.session.getStatus().phase ).toBe( 'ready' );
		expect( input.value ).toBe( ' Invalid title ' );
		enter( input, 'Inlet' );
		expect( selected().link ).toBe( 'Inlet' );
	} );
} );
