/** Security and recovery tests for immutable, source-bound legacy file drafts. */
'use strict';

require( '../../resources/ext.layers.editor/DraftManager.js' );
const DraftManager = window.Layers.Editor.DraftManager;
const sha1 = 'a'.repeat( 31 );
const sourceWitness = 'b'.repeat( 64 );
const source = { sourceSha1: sha1, sourceWitness };

describe( 'source-bound legacy file drafts', () => {
	let storage, originalStorage, managers;
	beforeEach( () => {
		originalStorage = global.localStorage;
		storage = new Map();
		global.localStorage = {
			getItem: jest.fn( key => storage.get( key ) ?? null ),
			setItem: jest.fn( ( key, value ) => storage.set( key, value ) ),
			removeItem: jest.fn( key => storage.delete( key ) ),
			get length() { return storage.size; },
			key: index => Array.from( storage.keys() )[ index ] ?? null
		};
		global.mw = { config: { get: () => false }, notify: jest.fn(),
			log: Object.assign( jest.fn(), { warn: jest.fn(), error: jest.fn() } ) };
		managers = [];
	} );
	afterEach( () => {
		managers.forEach( manager => manager.destroy() );
		global.localStorage = originalStorage;
		jest.restoreAllMocks();
	} );

	function make( options = {} ) {
		const state = { currentSetName: 'notes', layers: [ { id: options.id || 'layer', type: 'rectangle' } ],
			backgroundVisible: true, backgroundOpacity: 1 };
		const editor = {
			filename: 'Example.pdf', page: 1, wikiScope: 'wiki', userScope: 'u1', config: { ...source },
			stateManager: { get: key => state[ key ], update: jest.fn( values => Object.assign( state, values ) ) },
			canvasManager: { renderLayers: jest.fn() }, layerPanel: { updateLayers: jest.fn() },
			importExportManager: { parseLayersJSON: raw => JSON.parse( raw ).layers },
			isDirty: () => true, ...options
		};
		const manager = new DraftManager( editor );
		managers.push( manager );
		return { editor, manager, state };
	}

	function backup( manager, time ) {
		if ( time !== undefined ) { jest.spyOn( Date, 'now' ).mockReturnValue( time ); }
		expect( manager.saveDraft() ).toBe( true );
		return manager.captureOwnedDraft();
	}

	it( 'writes an immutable exact-opening-upload backup and replaces it only after read-back', () => {
		const { manager, state } = make();
		const first = backup( manager, 10 );
		state.layers = [];
		state.backgroundOpacity = 0.2;
		const second = backup( manager, 11 );
		expect( first.key ).not.toBe( second.key );
		expect( storage.has( first.key ) ).toBe( false );
		expect( JSON.parse( second.raw ) ).toMatchObject( { ...source, page: 1, setName: 'notes', version: 3,
			layers: [], backgroundOpacity: 0.2 } );
		const writeOrder = localStorage.setItem.mock.invocationCallOrder.at( -1 );
		const readOrder = localStorage.getItem.mock.invocationCallOrder.at( -2 );
		const removeOrder = localStorage.removeItem.mock.invocationCallOrder.at( -1 );
		expect( readOrder ).toBeGreaterThan( writeOrder );
		expect( removeOrder ).toBeGreaterThan( readOrder );
	} );

	it( 'writes distinct records when two editors interleave on the same upload and page', async () => {
		const first = make( { id: 'first' } ).manager;
		const second = make( { id: 'second' } ).manager;
		let secondBackup;
		localStorage.setItem.mockImplementationOnce( ( key, raw ) => {
			secondBackup = backup( second, 20 );
			storage.set( key, raw );
		} );
		const firstBackup = backup( first, 10 );
		expect( firstBackup.key ).not.toBe( secondBackup.key );
		expect( storage.size ).toBe( 2 );
		const reader = make().manager;
		reader.showRecoveryDialog = jest.fn().mockResolvedValue( false );
		expect( reader.loadDraft().layers[ 0 ].id ).toBe( 'second' );
		await reader.checkAndRecoverDraft();
		expect( storage.get( firstBackup.key ) ).toBe( firstBackup.raw );
		expect( storage.has( secondBackup.key ) ).toBe( false );
		expect( reader.loadDraft().layers[ 0 ].id ).toBe( 'first' );
	} );

	it( 'does not offer another upload after re-upload, even when bytes have the same SHA-1', () => {
		const original = make().manager;
		const saved = backup( original );
		for ( const config of [ { ...source, sourceWitness: 'c'.repeat( 64 ) },
			{ ...source, sourceSha1: 'd'.repeat( 31 ) }, {} ] ) {
			const current = make( { config } ).manager;
			expect( current.loadDraft() ).toBeNull();
			expect( current.detectLegacyDraft() ).toBeNull();
			expect( current.recoverDraft( saved ) ).toBe( false );
			current.clearDraft();
			expect( storage.get( saved.key ) ).toBe( saved.raw );
		}
		const replacement = make( { config: { ...source, sourceWitness: 'c'.repeat( 64 ) } } ).manager;
		const newer = backup( replacement );
		replacement.onSaveSuccess( undefined, newer );
		expect( storage.get( saved.key ) ).toBe( saved.raw );
		expect( original.loadDraft().sourceWitness ).toBe( sourceWitness );
	} );

	it( 'preserves partial source identity to refuse a known-different hash while requiring explicit review for an unverified upload', () => {
		const partial = make( { config: { sourceSha1: sha1 } } ).manager;
		const record = backup( partial );
		expect( JSON.parse( record.raw ) ).toMatchObject( { sourceSha1: sha1, sourceWitness: null } );
		const sameHash = make().manager;
		expect( sameHash.loadDraft() ).toBeNull();
		expect( sameHash.getAmbiguousLegacyRecord().raw ).toBe( record.raw );
		const otherHash = make( { config: { ...source, sourceSha1: 'f'.repeat( 31 ) } } ).manager;
		expect( otherHash.loadDraft() ).toBeNull();
		expect( otherHash.getAmbiguousLegacyRecord() ).toBeNull();
		expect( storage.get( record.key ) ).toBe( record.raw );
	} );

	it( 'isolates PDFs by page, layer set, file, wiki and user separately from upload identity', () => {
		const first = make().manager;
		const record = backup( first );
		const readers = [ make( { page: 2 } ), make( { filename: 'Other.pdf' } ),
			make( { wikiScope: 'other' } ), make( { userScope: 'u2' } ), make() ];
		readers.at( -1 ).state.currentSetName = 'another';
		for ( const { manager } of readers ) {
			expect( manager.loadDraft() ).toBeNull();
			expect( manager.recoverDraft( record ) ).toBe( false );
		}
		expect( storage.get( record.key ) ).toBe( record.raw );
	} );

	it( 'keeps exact bytes from an old v2 draft for explicit review, export and import only', async () => {
		const { manager, state } = make();
		const key = manager.getStorageKey();
		const raw = '{"version":2,"filename":"Example.pdf","setName":"notes","page":1, ' +
			'"layers":[{"id":"old","type":"rectangle"}]}';
		storage.set( key, raw );
		manager.showRecoveryDialog = jest.fn();
		expect( await manager.checkAndRecoverDraft() ).toBe( false );
		expect( manager.showRecoveryDialog ).not.toHaveBeenCalled();
		expect( manager.legacyNoticeElement.textContent ).toContain( 'original upload could not be verified' );
		manager.legacyNoticeElement.querySelector( '.layers-legacy-review-btn' ).click();
		expect( manager.legacyDialogElement.querySelector( '.layers-legacy-warning' ).textContent ).toBe(
			'The original upload could not be verified. Review the file and layer set before importing.' );
		const reviewed = manager.getAmbiguousLegacyRecord();
		expect( reviewed.raw ).toBe( raw );
		expect( manager.importLegacyRecord( reviewed ) ).toBe( true );
		expect( state.layers[ 0 ].id ).toBe( 'old' );
		const next = backup( manager );
		manager.onSaveSuccess( undefined, next );
		expect( storage.get( key ) ).toBe( raw );
	} );

	it( 'offers equally unverified v1 backups and refuses to migrate them', () => {
		const { manager } = make();
		const key = manager.getLegacyStorageKey();
		const raw = '{"layers":[],"timestamp":3, "setName":"notes", "page":1}';
		storage.set( key, raw );
		expect( manager.loadDraft() ).toBeNull();
		expect( manager.getAmbiguousLegacyRecord().raw ).toBe( raw );
		expect( manager.getAmbiguousLegacyRecord().unverifiedSource ).toBe( true );
		expect( storage.size ).toBe( 1 );
	} );

	it( 'replaces only its own unverifiable backup after read-back and preserves it on Save', () => {
		const { manager, state } = make( { config: {} } );
		const oldKey = manager.getStorageKey();
		const oldRaw = '{"layers":[{"id":"preserved"}]}';
		storage.set( oldKey, oldRaw );
		const record = backup( manager );
		expect( manager.saveDraft() ).toBe( true );
		expect( storage.size ).toBe( 2 );
		state.layers = [];
		const next = backup( manager );
		manager.onSaveSuccess( undefined, next );
		expect( storage.has( record.key ) ).toBe( false );
		expect( storage.get( next.key ) ).toBe( next.raw );
		expect( storage.get( oldKey ) ).toBe( oldRaw );
		const reader = make().manager;
		expect( reader.loadDraft() ).toBeNull();
		expect( reader.detectLegacyDraft().unverifiedSource ).toBe( true );
	} );

	it( 'keeps malformed v3 bytes available for export, while a known different upload is not inspected', () => {
		const record = backup( make().manager );
		storage.set( record.key, 'unreadable original' );
		const replacement = make( { config: { ...source, sourceWitness: 'f'.repeat( 64 ) } } ).manager;
		localStorage.getItem.mockClear();
		expect( replacement.loadDraft() ).toBeNull();
		expect( replacement.getAmbiguousLegacyRecord() ).toBeNull();
		expect( localStorage.getItem ).not.toHaveBeenCalledWith( record.key );
		const reader = make().manager;
		expect( reader.loadDraft() ).toBeNull();
		const reviewed = reader.getAmbiguousLegacyRecord();
		expect( reviewed ).toMatchObject( { raw: 'unreadable original', isMalformed: true } );
		expect( reader.importLegacyRecord( reviewed ) ).toBe( false );
		expect( storage.get( record.key ) ).toBe( reviewed.raw );
	} );

	it( 'refuses a source change while the dated dialog is open and keeps its exact backup', async () => {
		const record = backup( make().manager );
		const { editor, manager, state } = make();
		manager.showRecoveryDialog = jest.fn().mockImplementation( async () => {
			editor.config.sourceWitness = 'c'.repeat( 64 );
			return false;
		} );
		expect( await manager.checkAndRecoverDraft() ).toBe( false );
		expect( storage.get( record.key ) ).toBe( record.raw );
		expect( manager.recoverDraft( record ) ).toBe( false );
		expect( state.layers[ 0 ].id ).toBe( 'layer' );
		expect( manager.saveDraft() ).toBe( false );
	} );

	it.each( [ 'quota', 'denied', 'readback' ] )( 'keeps available original backups when replacement fails (%s)', failure => {
		const { manager, state } = make();
		const record = backup( manager );
		const other = backup( make().manager );
		state.layers = [ { id: 'new' } ];
		if ( failure === 'readback' ) {
			localStorage.setItem.mockImplementationOnce( ( key ) => storage.set( key, 'partial' ) );
		} else {
			localStorage.setItem.mockImplementationOnce( () => { throw new Error( failure ); } );
		}
		expect( manager.saveDraft() ).toBe( false );
		expect( manager.lastWriteFailed ).toBe( true );
		expect( storage.get( record.key ) ).toBe( record.raw );
		expect( storage.get( other.key ) ).toBe( other.raw );
		expect( localStorage.removeItem ).not.toHaveBeenCalled();
	} );

	it( 'retains a newer backup created during Save and other editors’ separate backups', () => {
		const { manager, state } = make();
		const first = backup( manager );
		const other = backup( make().manager );
		state.layers = [];
		const next = backup( manager );
		manager.onSaveSuccess( undefined, first );
		expect( storage.get( next.key ) ).toBe( next.raw );
		manager.onSaveSuccess( undefined, next );
		expect( storage.has( next.key ) ).toBe( false );
		expect( storage.get( other.key ) ).toBe( other.raw );
	} );

	it( 'retains a declined or stale reviewed snapshot; accepts only matching exact bytes', async () => {
		const record = backup( make().manager );
		const { manager, state } = make();
		manager.showRecoveryDialog = jest.fn().mockResolvedValue( null );
		await manager.checkAndRecoverDraft();
		expect( storage.get( record.key ) ).toBe( record.raw );
		expect( manager.captureOwnedDraft() ).toBeNull();
		manager.showRecoveryDialog.mockImplementationOnce( async () => {
			storage.set( record.key, record.raw + ' ' );
			return true;
		} );
		expect( await manager.checkAndRecoverDraft() ).toBe( false );
		expect( state.layers[ 0 ].id ).toBe( 'layer' );
		expect( manager.captureOwnedDraft() ).toBeNull();
	} );
} );
