'use strict';

global.TextEncoder = global.TextEncoder || require( 'util' ).TextEncoder;

const Publisher = require( '../../resources/ext.layers.editor/PageOwnedPublishClient.js' );
const Session = require( '../../resources/ext.layers.editor/PageOwnedEditorSession.js' );
const Adapter = require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
const fixture = require( '../fixtures/revisions/mixed-document-v1.json' );

const sourceKey = 'a'.repeat( 64 );
const selection = { start: 123, expected: '[[File:Plan.png|layerset=Plan|Cafe\u0301 \u4e16\u754c]]' };
const proof = { creationstart: selection.start, creationexpected: selection.expected, creationsourcekey: sourceKey };
const copy = value => JSON.parse( JSON.stringify( value ) );
const request = () => ( { owner: 'Owner', pageId: 7, baseRevisionId: 10,
	snapshotJson: '{"schemaVersion":1,"surfaces":[]}', summary: 'First Save' } );

function config( kind = 'image' ) {
	const surface = copy( fixture.surfaces[ kind === 'image' ? 1 : 2 ] );
	Object.assign( surface, { id: 'new-target', label: 'Plan', layers: [], readingOrder: [] } );
	return { owner: 'Owner', pageId: 7, revisionId: 10, surfaceId: surface.id, newSurface: surface, emptyBase: true,
		creationSourceKey: sourceKey, creationSelection: { ...selection } };
}

describe( 'Exact source-bound first Save transport', () => {
	let api;

	beforeEach( () => {
		api = { postWithToken: jest.fn().mockResolvedValue( { layerspublish: { result: 'Success', revid: 11 } } ) };
	} );

	test( 'captures the exact selection through refusal, retry and confirmed first publication', async () => {
		const settings = config(), publisher = new Publisher( api, settings );
		settings.creationSourceKey = 'b'.repeat( 64 );
		settings.creationSelection.expected = 'Changed source';
		settings.creationSelection.start = 99;
		settings.revisionId = 80;
		const input = request();
		api.postWithToken.mockRejectedValueOnce( 'layers-source-unavailable' );
		await expect( publisher.publish( input ) ).rejects.toMatchObject( { code: 'layers-source-unavailable' } );
		expect( api.postWithToken ).toHaveBeenCalledTimes( 1 );
		await expect( publisher.publish( input ) ).resolves.toEqual( { revisionId: 11 } );
		for ( const [ , posted ] of api.postWithToken.mock.calls ) {
			expect( posted ).toMatchObject( { ...proof, data: input.snapshotJson, baserevid: 10 } );
			expect( posted ).not.toHaveProperty( 'templateselection' );
		}
		await publisher.publish( { ...input, baseRevisionId: 11 } );
		for ( const field of Object.keys( proof ) ) {
			expect( api.postWithToken.mock.calls[ 2 ][ 1 ] ).not.toHaveProperty( field );
		}
		expect( input ).toEqual( request() );
	} );

	test( 'retains the existing template selection alongside the exact first-Save proof', async () => {
		const template = 'template-image:' + 'b'.repeat( 64 );
		const publisher = new Publisher( api, { ...config(),
			creationSelection: { start: 0, expected: template }, templateSelection: template } );
		await publisher.publish( request() );
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).toMatchObject( {
			creationstart: 0, creationexpected: template, creationsourcekey: sourceKey, templateselection: template
		} );
		await publisher.publish( { ...request(), baseRevisionId: 11 } );
		expect( api.postWithToken.mock.calls[ 1 ][ 1 ] ).not.toHaveProperty( 'templateselection' );
		expect( api.postWithToken.mock.calls[ 1 ][ 1 ] ).not.toHaveProperty( 'creationsourcekey' );
	} );

	test.each( [
		{ creationSourceKey: undefined }, { creationSourceKey: null }, { creationSourceKey: 'a'.repeat( 63 ) },
		{ creationSourceKey: 'A'.repeat( 64 ) }, { creationSourceKey: 'a'.repeat( 64 ) + '\n' },
		{ creationSelection: undefined }, { creationSelection: { start: -1, expected: selection.expected } },
		{ creationSelection: { start: 1.5, expected: selection.expected } },
		{ creationSelection: { start: 2147483648, expected: selection.expected } },
		{ creationSelection: { start: 0, expected: '' } },
		{ creationSelection: { start: 0, expected: null } },
		{ creationSelection: { start: 0, expected: '\u754c'.repeat( 700000 ) } },
		{ creationSelection: { start: 0, expected: 'template-image:' + 'b'.repeat( 64 ) } },
		{ templateSelection: 'template-image:' + 'b'.repeat( 64 ) },
		{ revisionId: undefined }, { revisionId: 0 }, { pageId: undefined }, { newSurface: undefined }
	] )( 'refuses malformed source-bound configuration %#', async changes => {
		const publisher = new Publisher( api, { ...config(), ...changes } );
		await expect( publisher.publish( request() ) ).rejects.toMatchObject( { code: 'layers-invalid-publication-request' } );
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	test.each( [ 'wrong-start', 'wrong-template' ] )( 'refuses conflicting template identity (%s)', async reason => {
		const template = 'template-image:' + 'b'.repeat( 64 );
		const publisher = new Publisher( api, { ...config(),
			creationSelection: { start: reason === 'wrong-start' ? 1 : 0, expected: template },
			templateSelection: reason === 'wrong-template' ? 'template-image:' + 'c'.repeat( 64 ) : template
		} );
		await expect( publisher.publish( request() ) ).rejects.toMatchObject( { code: 'layers-invalid-publication-request' } );
		expect( api.postWithToken ).not.toHaveBeenCalled();
	} );

	test.each( [ {}, { creationSelection: selection }, { creationSelection: selection, readOnly: true } ] )(
		'keeps unkeyed compatible and archived publication shape %#', async extra => {
			const publisher = new Publisher( api, { revisionId: 10, ...extra } );
			await publisher.publish( request() );
			for ( const field of Object.keys( proof ) ) {
				expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).not.toHaveProperty( field );
			}
		} );

	test.each( [ { pageId: undefined }, { pageId: 8 }, { mainText: '' }, { mainText: 'Changed' } ] )(
		'refuses mismatched owner identity or simultaneous main-text publication %#', async extra => {
			await expect( new Publisher( api, config() ).publish( { ...request(), ...extra } ) )
				.rejects.toMatchObject( { code: 'layers-invalid-publication-request' } );
			expect( api.postWithToken ).not.toHaveBeenCalled();
		} );

	test( 'preserves independent native Import provenance on the same publication', async () => {
		const publisher = new Publisher( api, config() );
		const importSources = [ { sourcePageId: 12, sourceRevisionId: 14,
			sourceSurfaceId: 'source', targetSurfaceId: 'new-target' } ];
		await publisher.publish( { ...request(), importSources } );
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).toMatchObject( {
			...proof, importsources: JSON.stringify( importSources )
		} );
	} );

	test( 'a later revision cannot silently discard a pending original proof', async () => {
		const publisher = new Publisher( api, config() );
		await expect( publisher.publish( { ...request(), baseRevisionId: 11 } ) )
			.rejects.toMatchObject( { code: 'layers-edit-conflict' } );
		expect( api.postWithToken ).not.toHaveBeenCalled();
		api.postWithToken.mockResolvedValueOnce( { layerspublish: { result: 'Success', revid: 10 } } );
		await expect( publisher.publish( request() ) ).rejects.toMatchObject( { code: 'layers-publication-outcome-unknown' } );
		await expect( publisher.publish( { ...request(), baseRevisionId: 11 } ) )
			.rejects.toMatchObject( { code: 'layers-edit-conflict' } );
		expect( api.postWithToken ).toHaveBeenCalledTimes( 1 );
	} );

	test.each( [ 'title', 'timestamp', 'sha1', 'repository', 'name', 'kind', 'owner' ] )(
		'refuses unrelated PDF reconciliation identity (%s)', async difference => {
			const settings = config( 'pdf' ), publisher = new Publisher( api, settings );
			const saved = copy( settings.newSurface );
			saved.id = 'different-page';
			if ( difference === 'title' ) { saved.source.fileTitle += 'other'; }
			if ( difference === 'timestamp' ) { saved.source.timestamp = '20261001120000'; }
			if ( difference === 'sha1' ) { saved.source.sha1 = 'a'.repeat( 31 ); }
			if ( difference === 'repository' ) { saved.source.repository = 'other'; }
			if ( difference === 'name' ) { saved.label = 'Other plan'; }
			if ( difference === 'kind' ) { saved.kind = 'image'; }
			const pageId = difference === 'owner' ? 8 : 7;
			const snapshot = { schemaVersion: 1, surfaces: [ saved ] };
			expect( publisher.canReconcileCreation( 11, snapshot, pageId ) ).toBe( false );
			publisher.confirmSavedCreation( 11, JSON.stringify( snapshot ), pageId );
			await expect( publisher.publish( { ...request(), baseRevisionId: 11 } ) )
				.rejects.toMatchObject( { code: 'layers-edit-conflict' } );
			expect( api.postWithToken ).not.toHaveBeenCalled();
		} );

	test( 'confirms an authorized saved PDF member even when the original blank page was omitted', async () => {
		const settings = config( 'pdf' ), publisher = new Publisher( api, settings );
		const saved = copy( settings.newSurface );
		saved.id = 'other-page';
		saved.source.page++;
		const snapshot = { schemaVersion: 1, surfaces: [ saved ] };
		expect( publisher.canReconcileCreation( 11, snapshot, 7 ) ).toBe( true );
		publisher.confirmSavedCreation( 11, JSON.stringify( snapshot ), 7 );
		await publisher.publish( { ...request(), baseRevisionId: 11 } );
		for ( const field of Object.keys( proof ) ) {
			expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).not.toHaveProperty( field );
		}
	} );

	function sessionFixture() {
		const settings = config(), reader = { read: jest.fn() };
		const session = new Session( settings, { reader, publisher: new Publisher( api, settings ), adapter: new Adapter() } );
		return { session, reader };
	}

	test( 'refuses reconciliation to a newer unsaved base while leaving all draft data available', async () => {
		const { session, reader } = sessionFixture();
		await session.load();
		const editor = session.getEditorState();
		editor.canvas.width++;
		session.update( editor );
		const draft = session.getDraft();
		reader.read.mockResolvedValueOnce( { revisionId: 11, snapshot: { schemaVersion: 1, surfaces: [] } } );
		await expect( session.reconcile( 11 ) ).rejects.toMatchObject( { code: 'layers-editor-reconciliation-required' } );
		expect( reader.read ).toHaveBeenCalledTimes( 1 );
		expect( session.getStatus() ).toMatchObject( { dirty: true, revisionId: 10 } );
		expect( session.getDraft() ).toEqual( draft );
		expect( api.postWithToken ).not.toHaveBeenCalled();
		await session.save();
		expect( api.postWithToken.mock.calls[ 0 ][ 1 ] ).toMatchObject( { ...proof, data: JSON.stringify( draft.snapshot ) } );
	} );

	test( 'a lost response leaves the draft intact and the verified saved result permits subsequent normal publication', async () => {
		const { session, reader } = sessionFixture();
		await session.load();
		const editor = session.getEditorState();
		editor.canvas.width++;
		session.update( editor );
		const draft = session.getDraft();
		api.postWithToken.mockRejectedValueOnce( 'http' );
		await expect( session.save() ).rejects.toMatchObject( { code: 'layers-publication-outcome-unknown' } );
		expect( session.getStatus() ).toMatchObject( { revisionId: 10, phase: 'uncertain', dirty: true } );
		expect( session.getDraft() ).toEqual( draft );
		reader.read.mockResolvedValueOnce( { revisionId: 11, snapshot: draft.snapshot } );
		expect( await session.reconcile( 11 ) ).toMatchObject( { revisionId: 11, phase: 'ready', dirty: false } );
		await session.save();
		for ( const field of Object.keys( proof ) ) {
			expect( api.postWithToken.mock.calls[ 1 ][ 1 ] ).not.toHaveProperty( field );
		}
	} );
} );
