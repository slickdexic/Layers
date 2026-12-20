'use strict';

const WikiImagePicker = require( '../../resources/ext.layers.editor/ui/WikiImagePicker.js' );

describe( 'WikiImagePicker', () => {
	const file = { name: 'Valve <img>.png', timestamp: '20261110030405', ref: { id: 5 } };
	const next = { name: 'Plate.jpg', timestamp: '2026-12-17T13:07:01Z', ref: { id: 7 } };
	const { showModal, close } = HTMLDialogElement.prototype;
	const { msg } = mw;
	const get = selector => document.querySelector( 'dialog ' + selector );
	const status = () => get( '[role="status"]' ).textContent;
	const insert = () => get( 'button:last-child' );
	const radio = () => get( '[type="radio"]' );
	const type = query => {
		input.value = query;
		input.dispatchEvent( new Event( 'input' ) );
	};
	const find = async ( query = 'Valve' ) => {
		type( query );
		jest.advanceTimersByTime( 250 );
		await Promise.resolve();
	};
	let origin, picker, input, search, thumbnail, onInsert;

	beforeEach( () => {
		jest.useFakeTimers();
		mw.msg = key => key;
		HTMLDialogElement.prototype.showModal = function () { this.open = true; };
		HTMLDialogElement.prototype.close = function () { this.open = false; };
		origin = document.createElement( 'button' );
		document.body.append( origin );
		origin.focus();
		search = jest.fn().mockResolvedValue( [ file ] );
		thumbnail = jest.fn( item => '/thumb/' + item.ref.id );
		onInsert = jest.fn().mockResolvedValue( true );
		picker = new WikiImagePicker( { search, thumbnail, onInsert } );
		picker.open();
		input = get( '[type="search"]' );
	} );

	afterEach( () => {
		picker.destroy();
		origin.remove();
		mw.msg = msg;
		HTMLDialogElement.prototype.showModal = showModal;
		HTMLDialogElement.prototype.close = close;
		jest.useRealTimers();
	} );

	it( 'offers one modal search with an explicit selection, upload date and version notice', async () => {
		picker.open();
		expect( document.querySelectorAll( 'dialog' ) ).toHaveLength( 1 );
		expect( picker.dialog.getAttribute( 'aria-modal' ) ).toBe( 'true' );
		expect( document.activeElement ).toBe( input );
		expect( input.labels[ 0 ].textContent ).toBe( 'layers-wiki-image-find' );
		expect( get( 'p' ).textContent ).toBe( 'layers-wiki-image-version' );
		type( 'Va' );
		await find( ' Valve ' );
		expect( search ).toHaveBeenCalledTimes( 1 );
		expect( search.mock.calls[ 0 ][ 0 ] ).toBe( 'Valve' );
		expect( get( 'img' ).src ).toBe( location.origin + '/thumb/5' );
		expect( radio().labels[ 0 ].textContent ).toBe( file.name );
		expect( insert().disabled ).toBe( true );
		radio().click();
		expect( status() ).toContain( new Date( '2026-11-10T03:04:05Z' ).toLocaleString() );
		expect( document.querySelectorAll( 'dialog img' ) ).toHaveLength( 1 );
		expect( insert().disabled ).toBe( false );
		insert().click();
		insert().click();
		await Promise.resolve();
		expect( onInsert ).toHaveBeenCalledTimes( 1 );
		expect( onInsert.mock.calls[ 0 ][ 0 ] ).toBe( file );
		expect( document.querySelector( 'dialog' ) ).toBeNull();
		expect( document.activeElement ).toBe( origin );
	} );

	it( 'clears an old selection immediately and ignores a late search', async () => {
		await find();
		radio().click();
		let resolve;
		search.mockReturnValueOnce( new Promise( done => { resolve = done; } ) );
		type( 'Pl' );
		expect( radio() ).toBeNull();
		expect( insert().disabled ).toBe( true );
		jest.advanceTimersByTime( 250 );
		search.mockResolvedValueOnce( [ next ] );
		await find( 'Plate' );
		resolve( [ file ] );
		await Promise.resolve();
		expect( radio().labels[ 0 ].textContent ).toBe( next.name );
		await find( ' ' );
		expect( search ).toHaveBeenCalledTimes( 3 );
		expect( get( 'img' ) ).toBeNull();
		expect( status() ).toBe( '' );
	} );

	it( 'distinguishes empty results from errors and supports Enter to retry', async () => {
		search.mockResolvedValueOnce( [] ).mockRejectedValueOnce( Error( 'private' ) );
		await find();
		expect( status() ).toBe( 'layers-wiki-image-empty' );
		input.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } ) );
		jest.advanceTimersByTime( 250 );
		await Promise.resolve();
		expect( status() ).toBe( 'layers-wiki-image-unavailable' );
		expect( insert().disabled ).toBe( true );
	} );

	it( 'ignores unsafe sources and malformed metadata', async () => {
		const urls = [ '//example.org/a', 'data:image/svg+xml,', 'https://example.org/a',
			'javascript:alert()', 'blob:' + location.origin + '/a', null ];
		search.mockResolvedValueOnce( [ ...urls.map( url => ( { ...file, url } ) ), { ...file, timestamp: 'oops' } ] );
		thumbnail.mockImplementation( item => item.url );
		await find();
		expect( get( 'img' ) ).toBeNull();
		expect( status() ).toBe( 'layers-wiki-image-unavailable' );
	} );

	it( 'keeps the next good choice when a stale thumbnail fails', async () => {
		await find();
		const stale = get( 'img' );
		search.mockResolvedValueOnce( [ next ] );
		await find( 'Plate' );
		radio().click();
		stale.dispatchEvent( new Event( 'error' ) );
		expect( status() ).toContain( next.name );
		get( 'img' ).dispatchEvent( new Event( 'error' ) );
		expect( get( 'img' ) ).toBeNull();
		expect( status() ).toBe( 'layers-wiki-image-unavailable' );
		expect( insert().disabled ).toBe( true );
	} );

	it.each( [ false, 'reject' ] )( 'withholds failed selection (%s) and allows another choice', async failure => {
		search.mockResolvedValueOnce( [ file, next ] );
		if ( failure ) { onInsert.mockRejectedValueOnce( Error( 'private' ) ); }
		else { onInsert.mockResolvedValueOnce( failure ); }
		await find();
		radio().click();
		insert().click();
		await Promise.resolve();
		expect( status() ).toBe( 'layers-wiki-image-unavailable' );
		expect( picker.dialog.textContent ).not.toContain( file.name );
		expect( insert().disabled ).toBe( true );
		expect( document.activeElement ).toBe( input );
		radio().click();
		insert().click();
		await Promise.resolve();
		expect( onInsert.mock.calls[ 1 ][ 0 ] ).toBe( next );
		expect( picker.dialog ).toBeNull();
	} );

	it.each( [ 'cancel', 'Escape', 'button', 'destroy' ] )( 'aborts a pending insertion via %s', async route => {
		let resolve;
		onInsert.mockReturnValueOnce( new Promise( done => { resolve = done; } ) );
		await find();
		radio().click();
		insert().click();
		const signal = onInsert.mock.calls[ 0 ][ 1 ];
		expect( signal.aborted ).toBe( false );
		if ( route === 'cancel' ) { picker.dialog.dispatchEvent( new Event( 'cancel' ) ); }
		if ( route === 'button' ) { get( 'button' ).click(); }
		if ( route === 'Escape' ) {
			get( 'button' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } ) );
		}
		if ( route === 'destroy' ) { picker.destroy(); }
		expect( signal.aborted ).toBe( true );
		expect( document.activeElement ).toBe( origin );
		picker.open();
		resolve( true );
		await Promise.resolve();
		expect( picker.dialog.open ).toBe( true );
	} );
} );
