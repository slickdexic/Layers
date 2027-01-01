'use strict';
const Intent = require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );

describe( 'On-demand page-owned viewer intent', () => {
	let oldLoader, oldConfig, oldMsg, oldLightbox, oldUrl, root, instances, requests, config, state;
	const feedback = '.layers-viewer-load-status';
	const tick = () => new Promise( resolve => setTimeout( resolve, 0 ) );
	async function settle() { await tick(); await tick(); }
	function mount( isCurrent = () => true ) {
		const bar = document.createElement( 'div' );
		bar.className = 'layers-viewer-overlay';
		const button = document.createElement( 'button' );
		bar.appendChild( button ); root.appendChild( bar );
		const open = jest.fn();
		const intent = Intent.create( isCurrent, open );
		instances.push( intent );
		return { bar, button, open, ...intent };
	}
	function ready( request = requests[ 0 ] ) {
		const viewer = window.Layers.lightbox = { open: jest.fn(), _sessionToken: 0 };
		state = 'ready'; request.resolve(); return viewer;
	}
	function escape( element ) {
		const event = new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true, cancelable: true } );
		element.dispatchEvent( event ); return event;
	}
	beforeEach( () => {
		oldLoader = mw.loader; oldConfig = mw.config.get; oldMsg = mw.msg;
		oldLightbox = window.Layers.lightbox; oldUrl = window.location.href;
		delete window.Layers.lightbox;
		requests = []; instances = []; config = { wgPageName: 'Test', wgRevisionId: 42 }; state = 'registered';
		mw.config.get = key => config[ key ];
		mw.msg = jest.fn( key => 'translated ' + key );
		mw.loader = { using: jest.fn( () => new Promise( ( resolve, reject ) => requests.push( { resolve, reject } ) ) ),
			getState: () => state };
		root = document.createElement( 'main' ); document.body.appendChild( root );
	} );
	afterEach( async () => {
		instances.forEach( intent => intent.dispose() );
		requests.forEach( request => request.resolve() );
		await settle();
		window.Layers.lightbox = oldLightbox; window.history.replaceState( {}, '', oldUrl );
		mw.loader = oldLoader; mw.config.get = oldConfig; mw.msg = oldMsg;
		root.remove();
	} );
	it( 'opens the ready singleton synchronously without preparing a local loading status', () => {
		const first = mount();
		window.Layers.lightbox = { open: jest.fn() }; state = 'ready';
		first.activate( first.button );
		expect( first.open ).toHaveBeenCalledWith( window.Layers.lightbox, first.button );
		expect( mw.loader.using ).not.toHaveBeenCalled();
		expect( first.bar.querySelector( feedback ) ).toBeNull();
	} );
	it( 'loads only on activation, joins identical activations and announces without disabling the opener', async () => {
		const first = mount();
		expect( mw.loader.using ).not.toHaveBeenCalled();
		first.activate( first.button ); first.activate( first.button ); await settle();
		expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
		expect( mw.loader.using ).toHaveBeenCalledWith( 'ext.layers.viewer.core' );
		expect( first.button.getAttribute( 'aria-busy' ) ).toBe( 'true' );
		expect( first.button.disabled ).toBe( false );
		expect( document.activeElement ).toBe( first.button );
		expect( first.bar.querySelector( '[role="status"]' ).textContent ).toBe( 'translated layers-lightbox-loading' );
		const viewer = ready(); await settle();
		expect( first.open ).toHaveBeenCalledTimes( 1 );
		expect( first.open ).toHaveBeenCalledWith( viewer, first.button );
		expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
		expect( first.bar.querySelector( feedback ) ).toBeNull();
	} );
	it( 'gives the latest distinct occurrence ownership of a single in-flight module load', async () => {
		const first = mount(), second = mount();
		first.activate( first.button ); second.activate( second.button ); await settle();
		expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
		expect( first.bar.querySelector( feedback ) ).toBeNull();
		expect( second.button.getAttribute( 'aria-busy' ) ).toBe( 'true' );
		expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
		ready(); await settle();
		expect( first.open ).not.toHaveBeenCalled();
		expect( second.open ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'cancels Escape on the pending action before overlay Escape can move focus and supports a new activation', async () => {
		const first = mount();
		const lateHandler = jest.fn(); document.addEventListener( 'keydown', lateHandler );
		try {
			first.activate( first.button ); await settle();
			expect( escape( first.button ).defaultPrevented ).toBe( true );
			expect( lateHandler ).not.toHaveBeenCalled();
			expect( document.activeElement ).toBe( first.button );
			expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
			expect( first.bar.querySelector( feedback ) ).toBeNull();
			first.activate( first.button ); ready(); await settle();
			expect( first.open ).toHaveBeenCalledTimes( 1 );
			expect( mw.loader.using ).toHaveBeenCalledTimes( 1 );
		} finally {
			document.removeEventListener( 'keydown', lateHandler );
		}
	} );
	it( 'does not consume Escape inside native editable fields or nested dialogs', async () => {
		const first = mount(); first.activate( first.button ); await settle();
		const input = document.createElement( 'input' ); root.appendChild( input ); input.focus();
		expect( escape( input ).defaultPrevented ).toBe( false );
		const dialog = document.createElement( 'div' ); dialog.setAttribute( 'role', 'dialog' );
		const button = document.createElement( 'button' ); dialog.appendChild( button ); root.appendChild( dialog ); button.focus();
		expect( escape( button ).defaultPrevented ).toBe( false );
		expect( first.button.getAttribute( 'aria-busy' ) ).toBe( 'true' );
		ready(); await settle(); expect( first.open ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'retires a pending action from another focused control without taking its Escape event', async () => {
		const first = mount(); first.activate( first.button ); await settle();
		const other = document.createElement( 'button' ); root.appendChild( other ); other.focus();
		expect( escape( other ).defaultPrevented ).toBe( false );
		expect( document.activeElement ).toBe( other );
		ready(); await settle(); expect( first.open ).not.toHaveBeenCalled();
	} );
	it.each( [ 'disposal', 'pagehide', 'replaced host', 'binding changed', 'config changed', 'base changed' ] )(
		'cancels a pending occurrence after %s', async cause => {
		let valid = true;
		const first = mount( () => valid ); first.activate( first.button ); await settle();
		let base;
		if ( cause === 'disposal' ) { first.dispose(); }
		if ( cause === 'pagehide' ) { window.dispatchEvent( new Event( 'pagehide' ) ); }
		if ( cause === 'replaced host' ) { first.bar.replaceWith( document.createElement( 'div' ) ); }
		if ( cause === 'binding changed' ) { valid = false; first.bar.dataset.layersBinding = 'different'; }
		if ( cause === 'config changed' ) { config.wgRevisionId = 43; }
		if ( cause === 'base changed' ) {
			base = document.createElement( 'base' ); base.href = '/changed/'; document.head.appendChild( base );
		}
		try {
			ready(); await settle(); expect( first.open ).not.toHaveBeenCalled();
			expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
			expect( first.bar.querySelector( feedback ) ).toBeNull();
		} finally { base?.remove(); }
		}
	);
	it( 'immediately removes pending feedback on a changed occurrence, before the network completes', async () => {
		let valid = true;
		const first = mount( () => valid ); first.activate( first.button ); await settle();
		valid = false; first.bar.dataset.layersRevision = '43'; await settle();
		expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
		expect( first.bar.querySelector( feedback ) ).toBeNull();
		ready(); await settle(); expect( first.open ).not.toHaveBeenCalled();
	} );
	it( 'refuses an occurrence mounted before a real route change but permits in-page hash navigation', () => {
		const first = mount(); window.Layers.lightbox = { open: jest.fn() }; state = 'ready';
		window.history.replaceState( {}, '', '#caption' ); first.activate( first.button );
		expect( first.open ).toHaveBeenCalledTimes( 1 );
		window.history.replaceState( {}, '', '?oldid=43' ); first.activate( first.button );
		expect( first.open ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'gives a newer legacy singleton session precedence, even when it closed before module readiness', async () => {
		window.Layers.lightbox = { open: jest.fn(), _sessionToken: 0 }; state = 'executing';
		const first = mount(); first.activate( first.button ); await settle();
		window.Layers.lightbox._sessionToken = 2; state = 'ready'; requests[ 0 ].resolve(); await settle();
		expect( first.open ).not.toHaveBeenCalled();
		expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
	} );
	it( 'announces a translated load failure, restores busy state and permits an ordinary retry', async () => {
		const first = mount(); first.button.setAttribute( 'aria-busy', 'false' );
		first.activate( first.button ); await settle(); requests[ 0 ].reject( new Error( 'Network' ) ); await settle();
		expect( first.open ).not.toHaveBeenCalled();
		expect( first.button.getAttribute( 'aria-busy' ) ).toBe( 'false' );
		expect( document.activeElement ).toBe( first.button );
		expect( first.bar.querySelector( '[role="status"]' ).textContent ).toBe( 'translated layers-set-load-error' );
		first.activate( first.button ); await settle();
		expect( first.bar.querySelectorAll( feedback ) ).toHaveLength( 1 );
		expect( first.bar.querySelector( '[role="status"]' ).textContent ).toBe( 'translated layers-lightbox-loading' );
		ready( requests[ 1 ] ); await settle(); expect( first.open ).toHaveBeenCalledTimes( 1 );
		expect( first.bar.querySelector( feedback ) ).toBeNull();
	} );
	it( 'reports success without a singleton as a load error and handles synchronous module loader exceptions', async () => {
		const first = mount(); first.activate( first.button ); await settle(); requests[ 0 ].resolve(); await settle();
		expect( first.bar.querySelector( feedback ).textContent ).toBe( 'translated layers-set-load-error' );
		mw.loader.using.mockImplementationOnce( () => { throw new Error( 'Loader unavailable' ); } );
		first.activate( first.button ); await settle();
		expect( first.open ).not.toHaveBeenCalled();
		expect( first.bar.querySelector( feedback ).textContent ).toBe( 'translated layers-set-load-error' );
	} );
	it( 'contains a synchronous open exception and preserves a retryable local action', async () => {
		const first = mount(); first.open.mockImplementation( () => { throw new Error( 'Open error' ); } );
		first.activate( first.button ); await settle(); ready(); await settle();
		expect( first.open ).toHaveBeenCalledTimes( 1 );
		expect( first.bar.querySelector( feedback ).textContent ).toBe( 'translated layers-set-load-error' );
		expect( first.button.hasAttribute( 'aria-busy' ) ).toBe( false );
	} );
	it( 'places status away from the nearby physical viewport edge in both directions', async () => {
		const first = mount(); first.bar.style.direction = 'rtl';
		jest.spyOn( first.bar, 'getBoundingClientRect' ).mockReturnValue( { right: 30 } );
		first.activate( first.button ); await settle();
		expect( first.bar.querySelector( feedback ).classList.contains( 'layers-viewer-load-status--start' ) ).toBe( false );
		const second = mount(); second.bar.style.direction = 'ltr';
		jest.spyOn( second.bar, 'getBoundingClientRect' ).mockReturnValue( { right: 30 } );
		second.activate( second.button ); await settle();
		expect( second.bar.querySelector( feedback ).classList.contains( 'layers-viewer-load-status--start' ) ).toBe( true );
		ready(); await settle();
	} );
	it( 'validates inverted native link, parent, and overlay ownership for the same occurrence', () => {
		const first = mount(); const container = first.bar.parentElement;
		const link = document.createElement( 'a' ); link.href = '/File:Example'; container.appendChild( link );
		const overlay = { nativeLink: link, overlay: first.bar, actionHost: container, destroyed: false };
		const guard = Intent.occurrence( overlay, container );
		expect( guard( first.button ) ).toBe( true );
		link.href = '/File:Other'; expect( guard( first.button ) ).toBe( false );
		link.href = '/File:Example'; document.body.appendChild( link ); expect( guard( first.button ) ).toBe( false );
		container.appendChild( link ); overlay.destroyed = true; expect( guard( first.button ) ).toBe( false );
	} );
} );
