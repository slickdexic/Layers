'use strict';

require( '../../resources/ext.layers.shared/LayerBounds.js' );
require( '../../resources/ext.layers.shared/TextRenderer.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionRenderer.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
require( '../../resources/ext.layers/viewer/PageOwnedInlineLinks.js' );
const bootstrap = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
const InlineLinks = window.Layers.Viewer.PageOwnedInlineLinks;
const fixture = require( '../fixtures/revisions/slide-document-v1.json' );

describe( 'Page-owned layer links in articles', () => {
	const binding = 'v1:10:presentation';
	let root, host, bundle, canvas, config, ctx, dispose, oldConfig, oldImage, oldMessage;
	const links = () => Array.from( root.querySelectorAll( '.layers-inline-link' ) );
	const layer = ( id, attrs ) => ( { id, type: 'rectangle', x: 80, y: 120, width: 200, height: 60,
		link: 'Pump#Section', ...attrs } );
	const entry = ( id, attrs ) => ( { id, href: '/wiki/Pump#Section', external: false, ...attrs } );
	const show = () => {
		const overlay = new InlineLinks( canvas, bundle.surface, bundle.links );
		dispose = () => overlay.dispose();
		return overlay;
	};
	const mount = ( preview = false ) => {
		canvas.remove();
		dispose = bootstrap.mountInline( root, { [ binding ]: bundle }, {}, {}, null, preview );
	};
	beforeEach( () => {
		root = document.createElement( 'div' );
		document.body.appendChild( root );
		root.innerHTML = '<div class="layers-bound-slide" data-layers-revision="42" data-layers-binding="v1:10:presentation"><figure><canvas width="800" height="600"></canvas></figure></div>';
		host = root.firstElementChild;
		canvas = host.querySelector( 'canvas' );
		bundle = { owner: 'Station', pageId: 10, revisionId: 42, surface: {
			...fixture.surfaces[ 0 ], layers: [ layer( 'title' ) ]
		}, links: [ entry( 'title' ) ] };
		oldConfig = mw.config.get;
		oldImage = window.Image;
		oldMessage = mw.msg;
		mw.msg = key => key;
		config = { wgAction: 'view', wgRevisionId: 42, wgCurRevisionId: 42, wgArticleId: 10, wgUrlProtocols: 'https://|//|mailto:' };
		mw.config.get = key => config[ key ];
		ctx = { clearRect: jest.fn(), save: jest.fn(), restore: jest.fn(), fillRect: jest.fn(),
			drawImage: jest.fn(), measureText: jest.fn( () => ( { width: 160 } ) ) };
		jest.spyOn( HTMLCanvasElement.prototype, 'getContext' ).mockReturnValue( ctx );
		window.Layers.LayerRenderer = jest.fn( () => ( { drawLayer: jest.fn(), destroy: jest.fn() } ) );
		window.Layers.lightbox = { open: jest.fn() };
	} );
	afterEach( () => {
		dispose?.();
		dispose = null;
		mw.config.get = oldConfig;
		window.Image = oldImage;
		mw.msg = oldMessage;
		jest.restoreAllMocks();
		root.remove();
	} );

	it( 'keeps the top layer first in Tab order and above an overlapping target, exposing both destinations', () => {
		bundle.surface.layers = [ layer( 'top', { name: 'Valve', rotation: 45 } ),
			layer( 'bottom', { type: 'image', link: 'https://example.org/manual' } ) ];
		bundle.links = [ entry( 'bottom', { external: true, href: 'https://example.org/manual',
			rel: 'nofollow noreferrer', target: '_blank' } ), entry( 'top', { missing: true } ) ];
		show();
		const [ top, bottom ] = links();
		expect( top.tagName ).toBe( 'A' );
		expect( top.tabIndex ).toBe( 0 );
		expect( top.getAttribute( 'aria-label' ) ).toBe( 'Valve — Pump#Section' );
		expect( top.classList.contains( 'new' ) ).toBe( true );
		expect( top.getAttribute( 'href' ) ).toBe( '/wiki/Pump#Section' );
		expect( top.style.left ).toBe( '10%' );
		expect( top.style.top ).toBe( '20%' );
		expect( top.style.width ).toBe( '25%' );
		expect( top.style.height ).toBe( '10%' );
		expect( top.style.transform ).toBe( 'rotate(45deg)' );
		expect( +top.style.zIndex ).toBeGreaterThan( +bottom.style.zIndex );
		expect( bottom.rel ).toBe( 'nofollow noreferrer' );
		expect( bottom.target ).toBe( '_blank' );
		const destination = host.querySelector( '.layers-inline-destination' );
		top.focus();
		expect( destination.hidden ).toBe( false );
		expect( destination.textContent ).toBe( 'Pump#Section' );
		bottom.dispatchEvent( new MouseEvent( 'mouseenter' ) );
		expect( destination.textContent ).toBe( 'https://example.org/manual' );
		bottom.style.top = '85%';
		bottom.focus();
		expect( destination.classList.contains( 'layers-inline-destination--top' ) ).toBe( true );
		top.focus();
		expect( destination.classList.contains( 'layers-inline-destination--top' ) ).toBe( false );
		bottom.dispatchEvent( new MouseEvent( 'mouseleave' ) );
		expect( destination.textContent ).toBe( 'Pump#Section' );
		bottom.dispatchEvent( new MouseEvent( 'mouseenter' ) );
		bottom.focus();
		top.focus();
		expect( destination.textContent ).toBe( 'Pump#Section' );
		top.blur();
		expect( destination.hidden ).toBe( true );
	} );

	it( 'omits unavailable, invisible and off-surface layers, including descendants of hidden groups', () => {
		bundle.surface.layers = [ layer( 'first', { visible: false } ), layer( 'translucent', { opacity: 0 } ),
			layer( 'off', { x: -1000 } ), layer( 'group', { type: 'group', visible: 0 } ),
			layer( 'nested', { parentGroup: 'group' } ), layer( 'unresolved' ), layer( 'empty', { link: '' } ),
			layer( 'cover', { type: 'circle', radius: 40 } ) ];
		bundle.links = bundle.surface.layers.filter( l => l.id !== 'unresolved' ).map( l => entry( l.id ) );
		show();
		expect( links() ).toHaveLength( 1 );
		expect( links()[ 0 ].style.borderRadius ).toBe( '50%' );
		expect( links()[ 0 ].style.left ).toBe( '5%' );
	} );

	it.each( [ 'javascript:void(0)', 'data:,test', '', 'http://', 'bad address' ] )(
		'does not use saved text as a fallback for a malformed resolution (%s)', href => {
			bundle.links = [ entry( 'title', { href, external: true } ) ];
			show();
			expect( links() ).toHaveLength( 0 );
		}
	);

	it.each( [ null, '(', 'http://|mailto:' ] )( 'requires the active wiki protocol policy (%s)', policy => {
		config.wgUrlProtocols = policy;
		bundle.links = [ entry( 'title', { href: 'https://example.org/manual', external: true } ) ];
		show();
		expect( links() ).toHaveLength( 0 );
	} );

	it( 'measures centred text and preserves focus on font redraw', () => {
		bundle.surface.layers = [ layer( 'title', { type: 'text', text: '15 bar', textAlign: 'center', fontSize: 24 } ) ];
		const overlay = show();
		const anchor = links()[ 0 ];
		expect( ctx.measureText ).toHaveBeenCalledWith( '15 bar' );
		expect( anchor.style.left ).toBe( '0%' );
		expect( anchor.style.width ).toBe( '20%' );
		anchor.focus();
		ctx.measureText.mockReturnValue( { width: 80 } );
		overlay.refresh( canvas );
		expect( anchor.style.width ).toBe( '10%' );
		expect( document.activeElement ).toBe( anchor );
	} );

	it.each( [ 'preview', 'diff', 'wrong owner', 'wrong revision', 'wrong binding', 'no metadata' ] )(
		'keeps the canvas inactive for %s', reason => {
			if ( reason === 'diff' ) { config.wgDiffNewId = 42; }
			if ( reason === 'wrong owner' ) { config.wgArticleId = 11; }
			if ( reason === 'wrong revision' ) { config.wgRevisionId = 43; }
			if ( reason === 'wrong binding' ) { bundle.surface.id = 'other'; }
			if ( reason === 'no metadata' ) { delete bundle.links; }
			mount( reason === 'preview' );
			expect( root.querySelector( 'canvas' ) ).not.toBeNull();
			expect( links() ).toHaveLength( 0 );
		}
	);

	it( 'activates oldid on the article, never in the dedicated history view or full-size viewer', () => {
		config.wgCurRevisionId = 52;
		mount();
		expect( links() ).toHaveLength( 1 );
		host.querySelector( '.layers-viewer-overlay-btn--view' ).click();
		expect( window.Layers.lightbox.open ).toHaveBeenCalledTimes( 1 );
		dispose();
		expect( links() ).toHaveLength( 0 );
		dispose = bootstrap( host, bundle );
		expect( host.querySelector( 'canvas' ) ).not.toBeNull();
		expect( links() ).toHaveLength( 0 );
	} );

	it( 'allows the first tap and modified clicks through the existing media controls', () => {
		mount();
		const anchor = links()[ 0 ];
		const start = new Event( 'touchstart', { bubbles: true } );
		start.touches = [ { identifier: 1, clientX: 1, clientY: 1 } ];
		anchor.dispatchEvent( start );
		anchor.dispatchEvent( new Event( 'touchend', { bubbles: true } ) );
		const passed = [];
		anchor.addEventListener( 'click', event => {
			passed.push( !event.defaultPrevented );
			event.preventDefault();
		} );
		for ( const ctrlKey of [ false, true ] ) {
			anchor.dispatchEvent( new MouseEvent( 'click', { bubbles: true, cancelable: true, detail: 1, ctrlKey } ) );
		}
		expect( passed ).toEqual( [ true, true ] );
		expect( window.Layers.lightbox.open ).not.toHaveBeenCalled();
	} );


	it.each( [ 'image', 'pdf' ] )( 'activates only the painted %s page and removes stale targets on remount', kind => {
		const file = document.createElement( 'a' );
		file.href = '/wiki/File:Station';
		const img = document.createElement( 'img' );
		img.className = 'layers-bound-file';
		img.dataset.layersBinding = binding;
		img.dataset.layersRevision = '42';
		file.appendChild( img );
		host.replaceWith( file );
		let source;
		window.Image = jest.fn( () => {
			source = { complete: true, naturalWidth: 800 };
			return source;
		} );
		bundle.surface.kind = kind;
		bundle.surface.source = { repository: 'local', fileTitle: 'File:Station',
			timestamp: '20260906120000', sha1: 'abcdefghijklmnopqrstuvwxyz01234', page: 1 };
		bundle.source = { url: 'https://wiki.test/thumb/page1.jpg', width: 800, height: 600 };
		mount();
		expect( links() ).toHaveLength( 0 );
		source.onload();
		expect( links()[ 0 ].title ).toBe( 'Pump#Section' );
		expect( file.querySelector( 'canvas' ) ).not.toBeNull();
		expect( root.querySelector( 'a a' ) ).toBeNull();
		const old = source.onload;
		dispose();
		expect( links() ).toHaveLength( 0 );
		bundle.surface.source.page = 2;
		bundle.source.url = 'https://wiki.test/thumb/page2.jpg';
		bundle.links[ 0 ].href = '/wiki/Second';
		bundle.surface.layers[ 0 ].link = 'Second';
		mount();
		old();
		expect( links() ).toHaveLength( 0 );
		source.onload();
		expect( links().map( a => a.title ) ).toEqual( [ 'Second' ] );
		source.onerror();
		expect( links() ).toHaveLength( 0 );
		expect( root.querySelector( 'canvas' ) ).toBeNull();
	} );

	it( 'keeps the file anchor outside layer links and restores it unchanged on teardown', () => {
		const file = document.createElement( 'a' );
		file.href = '/wiki/File:Station.pdf';
		host.replaceWith( file );
		file.appendChild( host );
		show();
		expect( file.querySelector( 'canvas' ) ).toBe( canvas );
		expect( file.contains( links()[ 0 ] ) ).toBe( false );
		expect( root.querySelectorAll( 'a a' ) ).toHaveLength( 0 );
		dispose();
		expect( host.parentNode ).toBe( file );
		expect( file.getAttribute( 'href' ) ).toBe( '/wiki/File:Station.pdf' );
		expect( links() ).toHaveLength( 0 );
	} );
} );
