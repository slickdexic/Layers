'use strict';

const Converter = require( '../../../resources/ext.layers.editor/canvas/RichTextConverter.js' );
const HistoryManager = require( '../../../resources/ext.layers.editor/HistoryManager.js' );
const InlineTextEditor = require( '../../../resources/ext.layers.editor/canvas/InlineTextEditor.js' );

describe( 'Page field runs in editable text', () => {
	const first = { text: '\uFFFC', fieldRef: 'v1:' + 'a'.repeat( 64 ) };
	const second = { text: '\uFFFC', fieldRef: 'v1:' + 'b'.repeat( 64 ) };
	const runs = [ { text: 'Before' }, first, second, { text: 'After' } ];

	it( 'undoes and redoes a reference-only change and a conversion to plain text', () => {
		const canvasManager = {
			layers: [ { id: 'pressure', type: 'text', text: '\uFFFC', richText: [ { ...first } ] } ],
			selectedLayerIds: [], renderLayers: jest.fn(), redraw: jest.fn()
		};
		const history = new HistoryManager( { canvasManager } );
		history.saveState( 'Inlet' );
		canvasManager.layers[ 0 ].richText[ 0 ].fieldRef = second.fieldRef;
		history.saveState( 'Outlet' );
		canvasManager.layers[ 0 ].text = '12 bar';
		delete canvasManager.layers[ 0 ].richText;
		history.saveState( 'Convert to Plain Text' );
		history.undo();
		expect( canvasManager.layers[ 0 ].richText ).toEqual( [ second ] );
		history.undo();
		expect( canvasManager.layers[ 0 ].richText ).toEqual( [ first ] );
		history.redo();
		expect( canvasManager.layers[ 0 ].richText ).toEqual( [ second ] );
		history.redo();
		expect( canvasManager.layers[ 0 ] ).not.toHaveProperty( 'richText' );
		expect( canvasManager.layers[ 0 ].text ).toBe( '12 bar' );
	} );

	it( 'never merges a field into a literal or another field', () => {
		expect( Converter.mergeAdjacentRuns( runs ) ).toEqual( runs );
		expect( Converter.htmlToRichText( Converter.richTextToHtml( runs ) ) ).toEqual( runs );
	} );

	it( 'keeps equal styled fields distinct and ignores their displayed values on Save', () => {
		const bold = runs.map( ( run ) => ( { ...run, style: { fontWeight: 'bold' } } ) );
		const root = document.createElement( 'div' );
		root.innerHTML = Converter.richTextToHtml( bold );
		const fields = root.querySelectorAll( '[data-layers-field]' );
		expect( fields ).toHaveLength( 2 );
		for ( const span of fields ) {
			expect( span.getAttribute( 'contenteditable' ) ).toBe( 'false' );
			span.textContent = '12 bar';
		}
		expect( Converter.htmlToRichText( root.innerHTML ) ).toEqual( bold );
		const editor = Object.create( InlineTextEditor.prototype );
		Object.assign( editor, {
			isEditing: true, _isRichTextMode: true, editingLayer: { type: 'textbox' },
			editorElement: root, _getContentElement: () => root
		} );
		expect( editor.getPendingTextContent() ).toEqual( {
			text: 'Before\uFFFC\uFFFCAfter', richText: bold
		} );
		expect( root.textContent ).toBe( 'Before12 bar12 barAfter' );
	} );

	it( 'retains literal markers and ignores invalid field attributes', () => {
		const literal = [ { text: 'A\uFFFC{{pressure}}' } ];
		expect( Converter.htmlToRichText( Converter.richTextToHtml( literal ) ) ).toEqual( literal );
		expect( Converter.htmlToRichText( '<span data-layers-field="wrong">a</span>' ) ).toEqual( [ { text: 'a' } ] );
		expect( Converter.richTextToHtml( [ { text: 'a', fieldRef: 'x" id="wrong' } ] ) ).toBe( 'a' );
	} );
	it.each( [ 'text', 'textbox', 'callout' ] )( 'backs up a pending %s edit without mutating the layer or the PDF timeline', ( type ) => {
		const root = document.createElement( 'div' );
		root.innerHTML = Converter.richTextToHtml( runs );
		root.querySelector( '[data-layers-field]' ).textContent = '12 bar';
		const current = { id: 'note', type, text: 'before', visible: true };
		const canvasManager = { layers: [ current ], selectedLayerIds: [] };
		const manager = new HistoryManager( { canvasManager, maxHistorySteps: 2 } );
		manager.saveState( 'Before' );
		manager.saveState( 'Redo' );
		manager.lastSaveHistoryIndex = 1;
		manager.historyIndex = 0;
		const before = manager.captureTimeline();
		const inline = Object.create( InlineTextEditor.prototype );
		canvasManager.inlineTextEditor = inline;
		Object.assign( inline, {
			isEditing: true, _isRichTextMode: true, _originalVisible: true, editingLayer: current,
			_draftTime: 17, editorElement: root, _getContentElement: () => root
		} );
		current.text = '';
		current.visible = type !== 'text';
		const copy = [ { ...current }, { ...current, id: 'sibling' } ];
		inline.projectDraft( copy );
		expect( copy[ 0 ] ).toEqual( { id: 'note', type, text: 'Before\uFFFC\uFFFCAfter', visible: true, richText: runs } );
		expect( copy[ 1 ] ).toEqual( { ...current, id: 'sibling' } );
		const backup = manager.captureTimeline( true );
		expect( backup.historyIndex ).toBe( 1 );
		expect( backup.lastSaveHistoryIndex ).toBe( -1 );
		expect( backup.history[ 0 ] ).toEqual( before.history[ 0 ] );
		expect( backup.history[ 1 ].layers ).toEqual( [ copy[ 0 ] ] );
		expect( manager.captureTimeline( true ) ).toEqual( backup );
		expect( JSON.stringify( backup ) ).not.toContain( '12 bar' );
		expect( manager.captureTimeline() ).toEqual( before );
		expect( current.text ).toBe( '' );
		inline.isEditing = false;
		expect( manager.captureTimeline( true ) ).toEqual( before );
	} );

	it( 'keeps Undo within its limit and drops stale formatting when all fields are deleted', () => {
		const layer = { id: 'note', type: 'textbox', text: first.text, richText: [ first ] };
		const canvasManager = { layers: [ layer ], selectedLayerIds: [] };
		const history = new HistoryManager( { canvasManager, maxHistorySteps: 2 } );
		history.saveState( 'Initial' );
		history.lastSaveHistoryIndex = 0;
		history.saveState( 'Before' );
		canvasManager.inlineTextEditor = Object.assign( Object.create( InlineTextEditor.prototype ), {
			editingLayer: layer, isEditing: true, _draftTime: 21,
			getPendingTextContent: () => ( { text: '', richText: [] } )
		} );
		const draft = history.captureTimeline( true );
		expect( draft.history.map( ( entry ) => entry.description ) ).toEqual( [ 'Before', 'Edit text' ] );
		expect( draft.history[ 1 ].layers ).toEqual( [ { id: 'note', type: 'textbox', text: '' } ] );
		expect( draft.lastSaveHistoryIndex ).toBe( -1 );
		expect( history.lastSaveHistoryIndex ).toBe( 0 );
	} );

} );
