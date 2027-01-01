'use strict';

require( '../../resources/ext.layers.shared/ArrowGeometry.js' );
require( '../../resources/ext.layers.shared/ArrowRenderer.js' );
require( '../../resources/ext.layers.shared/LayerBounds.js' );
require( '../../resources/ext.layers.shared/PolygonGeometry.js' );
require( '../../resources/ext.layers.shared/FreeformGeometry.js' );
require( '../../resources/ext.layers.shared/TextRenderer.js' );
require( '../../resources/ext.layers.shared/DrawingFields.js' );
require( '../../resources/ext.layers.editor/PageOwnedSnapshotAdapter.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionRenderer.js' );
require( '../../resources/ext.layers/viewer/PageOwnedRevisionView.js' );
require( '../../resources/ext.layers/viewer/PageOwnedViewerAdapter.js' );
require( '../../resources/ext.layers/viewer/ViewerOverlay.js' );
require( '../../resources/ext.layers/viewer/PageOwnedViewerIntent.js' );
require( '../../resources/ext.layers.shared/InlineAppearance.js' );
require( '../../resources/ext.layers/viewer/InlineLinkLabel.js' );
require( '../../resources/ext.layers/viewer/InlineImageContour.js' );
require( '../../resources/ext.layers/viewer/PageOwnedInlineLinks.js' );
const bootstrap = require( '../../resources/ext.layers/viewer/PageOwnedRevisionBootstrap.js' );
const InlineLinks = window.Layers.Viewer.PageOwnedInlineLinks;
const fixture = require( '../fixtures/revisions/slide-document-v1.json' );

describe( 'Page-owned layer links in articles', () => {
	const binding = 'v1:10:presentation';
	let root, host, bundle, canvas, config, ctx, dispose, oldConfig, oldImage, oldMessage, oldUser;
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
		oldUser = mw.user;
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
		mw.user = oldUser;
		mw.config.get = oldConfig;
		window.Image = oldImage;
		mw.msg = oldMessage;
		jest.restoreAllMocks();
		root.remove();
	} );

	describe( 'reader pop-ups', () => {
		let oldPhrases;
		beforeEach( () => {
			oldPhrases = window.Layers.Viewer.phraseLinks;
			jest.useFakeTimers();
			bundle.surface.layers[ 0 ].hoverText = 'Inspect the valve';
		} );
		afterEach( () => {
			window.Layers.Viewer.phraseLinks = oldPhrases;
			jest.useRealTimers();
		} );

		it.each( [ undefined, null, false, 0, '0', '' ] )( 'keeps native mouse titles and keyboard labels separate (%j)', value => {
			mw.user = { options: { get: jest.fn( () => value ) } };
			show();
			const [ a ] = links();
			const label = root.querySelector( '.layers-inline-destination' );
			const title = 'Inspect the valve\nPump#Section';
			expect( mw.user.options.get ).toHaveBeenCalledWith( 'layers-link-popups' );
			expect( a.title ).toBe( title );
			a.dispatchEvent( new MouseEvent( 'mouseenter' ) );
			expect( label.hidden ).toBe( true );
			expect( a.classList.contains( 'layers-inline-active' ) ).toBe( true );
			a.focus();
			expect( a.hasAttribute( 'title' ) ).toBe( false );
			expect( label.textContent ).toBe( title );
			a.blur();
			expect( label.hidden ).toBe( true );
			expect( a.title ).toBe( title );
			expect( a.getAttribute( 'aria-label' ) ).toContain( 'Pump#Section' );
		} );

		it.each( [ null, '', 'Original file' ] )( 'restores the underlying title %p on note exit and teardown', prior => {
			mw.user = { options: { get: () => 0 } };
			bundle.surface.layers.push( layer( 'note', { link: undefined, hoverText: 'Caster' } ) );
			bundle.links.push( { id: 'note', hover: true } );
			if ( prior !== null ) { canvas.title = prior; }
			const overlay = show();
			const hit = root.querySelector( '.layers-inline-note .layers-inline-hit' );
			const oldPoint = window.DOMPoint;
			window.DOMPoint = class {
				matrixTransform() { return { x: 2, y: 3 }; }
			};
			hit.getScreenCTM = () => ( { inverse: () => ( {} ) } );
			hit.isPointInFill = () => true;
			const move = el => el.dispatchEvent( new MouseEvent( 'pointermove', { bubbles: true } ) );
			try {
				move( canvas );
				expect( canvas.title ).toBe( 'Caster' );
				expect( root.querySelector( '.layers-inline-destination' ).hidden ).toBe( true );
				move( links()[ 0 ] );
				expect( canvas.getAttribute( 'title' ) ).toBe( prior );
				expect( links()[ 0 ].title ).toContain( 'Pump' );
				move( canvas );
				canvas.parentNode.dispatchEvent( new Event( 'pointercancel' ) );
				expect( canvas.getAttribute( 'title' ) ).toBe( prior );
				move( canvas );
				overlay.dispose();
				expect( canvas.getAttribute( 'title' ) ).toBe( prior );
			} finally {
				window.DOMPoint = oldPoint;
			}
		} );

		it( 'defaults to native tooltips when user options are unavailable', () => {
			mw.user = undefined;
			show();
			const [ a ] = links();
			a.dispatchEvent( new MouseEvent( 'mouseenter' ) );
			expect( a.title ).toBe( 'Inspect the valve\nPump#Section' );
			expect( root.querySelector( '.layers-inline-destination' ).hidden ).toBe( true );
		} );

		it.each( [ true, 1, '1' ] )( 'holds the hover on the opted-in label (%j)', value => {
			mw.user = { options: { get: () => value } };
			const interaction = { activate: jest.fn() };
			const overlay = new InlineLinks( canvas, bundle.surface, bundle.links, interaction );
			dispose = () => overlay.dispose();
			const [ a ] = links();
			const label = overlay.label.element;
			a.dispatchEvent( new MouseEvent( 'mouseenter' ) );
			a.dispatchEvent( new MouseEvent( 'mouseleave', { relatedTarget: label } ) );
			label.dispatchEvent( new MouseEvent( 'mouseenter' ) );
			jest.advanceTimersByTime( 500 );
			expect( interaction.activate ).toHaveBeenCalledTimes( 1 );
			expect( interaction.activate ).toHaveBeenCalledWith( bundle.surface.layers[ 0 ] );
			expect( a.classList.contains( 'layers-inline-active' ) ).toBe( true );
			label.dispatchEvent( new MouseEvent( 'mouseleave' ) );
			jest.advanceTimersByTime( 300 );
			expect( a.classList.contains( 'layers-inline-active' ) ).toBe( false );
			expect( interaction.activate ).toHaveBeenLastCalledWith( null );
		} );

		it( 'leaves an unlinked note readable and gives each phrase its own browser title', () => {
			mw.user = { options: { get: () => '0' } };
			bundle.surface.layers.push( layer( 'note', { link: undefined, hoverText: 'Caution' } ) );
			bundle.surface.layers[ 0 ].type = 'textbox';
			bundle.links.push( entry( 'title', { phrase: 'Manual' } ), { id: 'note', hover: true } );
			window.Layers.Viewer.phraseLinks = () => [ { link: 'Manual',
				rects: [ { x: 90, y: 120, width: 40, height: 14 } ] } ];
			show();
			expect( links()[ 0 ].title ).toBe( 'Manual' );
			const note = root.querySelector( '.layers-inline-note' );
			expect( note.hasAttribute( 'title' ) ).toBe( false );
			note.focus();
			expect( root.querySelector( '.layers-inline-destination' ).textContent ).toBe( 'Caution' );
		} );
	} );

	const arrow = { type: 'arrow', x1: 120, y1: 60, x2: 120, y2: 440, fill: '#00ff88',
		stroke: '#000000', arrowSize: 30, tailWidth: 18, strokeWidth: 4 };

	it.each( [ 'chevron', 'pointed', 'standard' ] )( 'traces both curved shaft edges and %s heads', arrowHeadType => {
		bundle.surface.layers = [ layer( 'title', { ...arrow, controlX: 460, controlY: 170,
			rotation: 38, arrowStyle: 'double', arrowHeadType, shadow: true } ) ];
		show();
		const [ anchor ] = links();
		const path = anchor.querySelector( '.layers-inline-hit' ).getAttribute( 'd' );
		expect( path.match( /Q/g ) ).toHaveLength( 2 );
		expect( path ).toContain( 'L120 60' );
		expect( path ).toContain( 'L120 440' );
		expect( anchor.querySelector( '.layers-inline-halo' ).getAttribute( 'd' ) ).toBe( path );
		const axis = anchor.querySelector( '.layers-inline-strip' ).getAttribute( 'd' );
		expect( axis ).toMatch( /^M120 60L.*Q460 170 .*L120 440$/ );
		expect( anchor.style.transform ).toBe( 'rotate(38deg)' );
		const [ x, y, w, h ] = anchor.querySelector( 'svg' ).getAttribute( 'viewBox' ).split( ' ' ).map( Number );
		expect( x + w / 2 ).toBeCloseTo( 120 );
		expect( y + h / 2 ).toBeCloseTo( 250 );
		expect( w ).toBeGreaterThan( 200 );
	} );

	it.each( [ 0, 37.5, 500, 1000 ] )( 'traces a %s%% arrow tail along its painted outline', tailWidthPercent => {
		const a = { ...arrow, tailWidthPercent };
		delete a.tailWidth;
		bundle.surface.layers = [ layer( 'title', a ) ];
		show();
		const path = links()[ 0 ].querySelector( '.layers-inline-hit' ).getAttribute( 'd' );
		expect( parseFloat( path.slice( 1 ) ) ).toBeCloseTo( 120 - 6 * tailWidthPercent / 100 );
	} );

	it( 'keeps an unfilled arrow hollow and uses only the outline for the minimum width', () => {
		bundle.surface.layers = [ layer( 'title', { ...arrow, fillOpacity: 0 } ) ];
		show();
		const [ anchor ] = links();
		expect( anchor.classList.contains( 'layers-inline-hollow' ) ).toBe( true );
		const ink = anchor.querySelector( '.layers-inline-ink' );
		expect( ink.getAttribute( 'stroke-width' ) ).toBe( '4' );
		expect( ink.getAttribute( 'stroke-linejoin' ) ).toBe( 'miter' );
		expect( anchor.querySelector( '.layers-inline-strip' ).getAttribute( 'd' ) ).toBe( ink.getAttribute( 'd' ) );
	} );

	it( 'keeps a horizontal filled arrow reachable without a border and skips an unpainted arrow', () => {
		bundle.surface.layers = [ layer( 'title', { ...arrow, x2: 500, y2: 60, stroke: 'none' } ),
			layer( 'empty', { ...arrow, fill: 'none', strokeOpacity: 0 } ) ];
		bundle.links.push( entry( 'empty' ) );
		show();
		expect( links() ).toHaveLength( 1 );
		expect( links()[ 0 ].querySelector( '.layers-inline-ink' ) ).toBeNull();
		expect( links()[ 0 ].querySelector( '.layers-inline-strip' ).getAttribute( 'd' ) ).toBe( 'M120 60L500 60' );
	} );

	it( 'keeps the top layer first in Tab order and above an overlapping target, exposing both destinations', () => {
		mw.user = { options: { get: () => 1 } };
		bundle.surface.layers = [ layer( 'top', { name: 'Valve', rotation: 45 } ),
			layer( 'bottom', { type: 'rectangle', link: 'https://example.org/manual' } ) ];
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
		expect( destination.textContent ).toBe( 'https://example.org/manual' );
		top.focus();
		expect( destination.textContent ).toBe( 'Pump#Section' );
		bottom.dispatchEvent( new MouseEvent( 'mouseleave' ) );
		expect( destination.textContent ).toBe( 'Pump#Section' );
		bottom.dispatchEvent( new MouseEvent( 'mouseenter' ) );
		bottom.focus();
		top.focus();
		expect( destination.textContent ).toBe( 'Pump#Section' );
		top.blur();
		expect( destination.hidden ).toBe( true );
	} );

	it.each( [ 'image', 'customShape' ] )( 'keeps %s holes open through delayed decode and focus', type => {
		const image = layer( 'title', { type, width: 3, height: 3, rotation: 20, revealOnHover: true } );
		bundle.surface.layers = [ image ];
		const data = new Uint8Array( 36 ).fill( 255 );
		data[ 19 ] = 0;
		const artwork = jest.fn().mockReturnValueOnce( null ).mockReturnValue( {
			getContext: () => ( { getImageData: () => ( { data } ) } )
		} );
		const interaction = { artwork, activate: jest.fn() };
		const overlay = new InlineLinks( canvas, bundle.surface, bundle.links, interaction );
		dispose = () => overlay.dispose();
		const [ anchor ] = links();
		expect( anchor.hidden ).toBe( true );
		overlay.refresh( canvas );
		expect( artwork ).toHaveBeenCalledWith( image, 3, 3 );
		expect( anchor.hidden ).toBe( false );
		const path = anchor.querySelector( '.layers-inline-hit' );
		expect( path.getAttribute( 'fill-rule' ) ).toBe( 'evenodd' );
		expect( path.getAttribute( 'd' ) ).toBe( 'M0 0H3V3H0V0ZM1 2H2V1H1V2Z' );
		anchor.focus();
		expect( interaction.activate ).toHaveBeenLastCalledWith( image );
		overlay.refresh( canvas );
		expect( document.activeElement ).toBe( anchor );
		expect( artwork ).toHaveBeenCalledTimes( 2 );
		anchor.blur();
		expect( interaction.activate ).toHaveBeenLastCalledWith( null );
	} );

	it( 'never substitutes a live rectangular hit region for unreadable or empty artwork', () => {
		bundle.surface.layers = [ layer( 'title', { type: 'image' } ), layer( 'empty', { type: 'customShape' } ) ];
		bundle.links.push( entry( 'empty' ) );
		const artwork = jest.fn().mockImplementationOnce( () => { throw new Error( 'read' ); } )
			.mockReturnValue( { getContext: () => ( { getImageData: () => ( { data: [] } ) } ) } );
		const overlay = new InlineLinks( canvas, bundle.surface, bundle.links, { artwork } );
		dispose = () => overlay.dispose();
		expect( links().map( a => a.hidden ) ).toEqual( [ true, true ] );
	} );

	it.each( [ 1, 2, 3 ] )( 'bounds retries for fragmented %i-pixel holes and preserves accessible gaps', size => {
		const artwork = jest.fn( ( _, w, h ) => {
			const data = new Uint8ClampedArray( w * h * 4 ).fill( 255 );
			if ( w === 512 ) {
				for ( let y = 2; y < 412; y += 5 ) {
					for ( let x = 2; x < 510; x += 5 ) {
						for ( let j = 0; j < size; j++ ) {
							data.fill( 0, 4 * ( ( y + j ) * w + x ), 4 * ( ( y + j ) * w + x + size ) );
						}
					}
				}
				for ( let y = 425; y < 490; y++ ) { data[ ( y * w + 17 ) * 4 + 3 ] = 0; }
			} else {
				// The first hole is already accessible in the reduced image.
				data[ ( w + 1 ) * 4 + 3 ] = 0;
			}
			return { getContext: () => ( { getImageData: () => ( { data } ) } ) };
		} );
		const result = window.Layers.Viewer.imageContour( { artwork }, {}, { width: 512, height: 512 } );
		expect( artwork.mock.calls.map( call => call[ 1 ] ) ).toEqual( [ 512, 256 ] );
		expect( result.path.length ).toBeLessThanOrEqual( 131072 );
		expect( result.width ).toBe( size === 3 ? 256 : 512 );
		if ( size !== 3 ) {
			expect( result.path ).toContain( 'M17 490H18' );
			expect( result.path ).toContain( 'M2 ' + ( 2 + size ) + 'H' + ( 2 + size ) );
		}
	} );

	it( 'keeps diagonally touching pixels separate, including nearly transparent ink', () => {
		const data = [ 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255 ];
		const artwork = () => ( { getContext: () => ( { getImageData: () => ( { data } ) } ) } );
		const mask = window.Layers.Viewer.imageContour( { artwork }, {}, { width: 2, height: 2 } );
		expect( mask.path ).toBe( 'M0 0H1V1H0V0ZM1 1H2V2H1V1Z' );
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
		expect( links()[ 0 ].getAttribute( 'aria-label' ) ).toBe( 'Pump#Section' );
		expect( file.querySelector( 'canvas' ) ).not.toBeNull();
		expect( root.querySelector( 'a a' ) ).toBeNull();
		expect( file.querySelector( 'button, [tabindex]' ) ).toBeNull();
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
		expect( links().map( a => a.getAttribute( 'aria-label' ) ) ).toEqual( [ 'Second' ] );
		source.onerror();
		expect( links() ).toHaveLength( 0 );
		expect( root.querySelector( 'canvas' ) ).toBeNull();
	} );


	it.each( [
		[ { type: 'line', x1: 70, y1: 20, x2: 400, y2: 90 }, '70,20 400,90', '68 18 334 74' ],
		[ { type: 'path', points: [ { x: 50, y: 10 }, { x: 50, y: 50 } ] }, '50,10 50,50', '48 8 4 44' ],
		[ { type: 'path', points: [ { x: 60, y: 80 }, { x: 120, y: 80 }, { x: 150, y: 80 } ] },
			'60,80 120,80 150,80', '58 78 94 4' ]
	] )( 'keeps one link on an open stroke with round caps and no closing edge %#', ( data, points, box ) => {
		bundle.surface.layers = [ layer( 'title', { ...data, strokeWidth: 4, rotation: 30 } ) ];
		show();
		expect( links() ).toHaveLength( 1 );
		const anchor = links()[ 0 ];
		expect( anchor.style.transform ).toBe( 'rotate(30deg)' );
		expect( anchor.querySelector( 'svg' ).getAttribute( 'viewBox' ) ).toBe( box );
		const ink = anchor.querySelector( 'polyline.layers-inline-ink' );
		expect( ink.getAttribute( 'stroke-width' ) ).toBe( '4' );
		for ( const node of anchor.querySelectorAll( 'polyline' ) ) {
			expect( node.getAttribute( 'points' ) ).toBe( points );
		}
		expect( anchor.querySelector( '.layers-inline-strip' ) ).not.toBeNull();
		anchor.focus();
		expect( root.querySelector( '.layers-inline-destination' ).textContent ).toBe( 'Pump#Section' );
	} );

	it( 'keeps the Pen and Line destinations distinct as keyboard focus moves between them', () => {
		mw.user = { options: { get: () => 0 } };
		bundle.surface.layers = [
			layer( 'pen', { type: 'path', points: [ { x: 20, y: 10 }, { x: 20, y: 90 } ], link: 'Tank setup' } ),
			layer( 'line', { type: 'line', x1: 80, y1: 40, x2: 150, y2: 40, link: 'Valve inspection' } )
		];
		bundle.links = [
			entry( 'line', { href: '/wiki/Valve_inspection' } ),
			entry( 'pen', { href: '/wiki/Tank_setup' } )
		];
		show();
		const anchors = links();
		expect( anchors ).toHaveLength( 2 );
		const label = root.querySelector( '.layers-inline-destination' );
		for ( const index of [ 0, 1, 0 ] ) {
			const anchor = anchors[ index ];
			const destination = bundle.surface.layers[ index ].link;
			expect( anchor.tabIndex ).toBe( 0 );
			anchor.focus();
			expect( document.activeElement ).toBe( anchor );
			expect( anchor.getAttribute( 'aria-label' ) ).toBe( destination );
			expect( anchor.getAttribute( 'href' ) ).toBe( '/wiki/' + destination.replace( ' ', '_' ) );
			expect( anchor.hasAttribute( 'title' ) ).toBe( false );
			expect( label.textContent ).toBe( destination );
			expect( anchors[ 1 - index ].title ).toBe( bundle.surface.layers[ 1 - index ].link );
		}
	} );

	it( 'omits incomplete or invalid strokes without sacrificing the next link', () => {
		bundle.surface.layers = [ layer( 'short', { type: 'path', points: [ { x: 1, y: 1 } ] } ),
			layer( 'bad', { type: 'line', x1: 4, y1: 0, x2: NaN, y2: 2 } ), layer( 'title' ) ];
		bundle.links.push( entry( 'short' ), entry( 'bad' ) );
		show();
		expect( links() ).toHaveLength( 1 );
		expect( links()[ 0 ].querySelector( 'rect' ) ).not.toBeNull();
	} );

	it.each( [
		[ 'polygon', { sides: 5, radius: 85, cornerRadius: 8 }, 'path', 'A8 8' ],
		[ 'star', { points: 5, outerRadius: 85, pointRadius: 6, valleyRadius: 2 }, 'path', 'A6 6' ],
		[ 'path', { freeform: true, cornerRadius: 7, points: [
			{ x: 0, y: 0 }, { x: 80, y: 90 }, { x: 80, y: 0 }, { x: 0, y: 90 }
		] }, 'path', 'A7 7' ],
		[ 'rectangle', { cornerRadius: 75 }, 'rect', null ],
		[ 'ellipse', { radiusX: 50, radiusY: 35 }, 'ellipse', null ]
	] )( 'uses a responsive %s outline for focus and hit testing', ( type, shape, tag, arc ) => {
		bundle.surface.layers = [ layer( 'title', { ...shape, type, rotation: 25, hoverOnly: true,
			hoverText: 'Inlet <b>valve</b>', name: 'Diagram' } ) ];
		show();
		const anchor = links()[ 0 ];
		const path = anchor.querySelector( '.layers-inline-hit' );
		expect( anchor.title ).toBe( 'Inlet <b>valve</b>\nPump#Section' );
		expect( anchor.getAttribute( 'aria-label' ) ).toBe( 'Diagram — Inlet <b>valve</b> — Pump#Section' );
		expect( anchor.classList.contains( 'layers-inline-hover-only' ) ).toBe( true );
		expect( path.tagName ).toBe( tag );
		expect( anchor.style.transform ).toBe( 'rotate(25deg)' );
		if ( arc ) {
			const d = path.getAttribute( 'd' );
			expect( d ).toContain( arc );
			expect( d ).not.toMatch( /NaN|Infinity/ );
			expect( path.getAttribute( 'fill-rule' ) ).toBe( type === 'path' ? 'evenodd' : 'nonzero' );
		} else if ( tag === 'rect' ) {
			expect( path.getAttribute( 'rx' ) ).toBe( '30' );
		}
		anchor.focus();
		const destination = root.querySelector( '.layers-inline-destination' );
		expect( destination.textContent ).toBe( 'Inlet <b>valve</b>\nPump#Section' );
		expect( destination.querySelector( 'b' ) ).toBeNull();
	} );

	it( 'exposes a hover note without a link as focusable information, keeping the native file action', () => {
		const file = document.createElement( 'a' );
		file.href = '#file';
		host.replaceWith( file );
		file.appendChild( host );
		bundle.surface.layers = [ layer( 'title', { link: undefined, hoverText: 'Hot surface' } ) ];
		bundle.links = [ { id: 'title', hover: true } ];
		show();
		const note = root.querySelector( '.layers-inline-note' );
		expect( links() ).toHaveLength( 0 );
		expect( note.tabIndex ).toBe( 0 );
		expect( note.getAttribute( 'role' ) ).toBe( 'img' );
		expect( root.querySelector( 'a' ) ).toBe( file );
		expect( canvas.closest( 'a' ) ).toBe( file );
		note.focus();
		expect( root.querySelector( '.layers-inline-destination' ).textContent ).toBe( 'Hot surface' );
		dispose();
		expect( root.querySelector( '.layers-inline-destination' ) ).toBeNull();
	} );

	it( 'keeps one keyboard stop per wrapped phrase above the box and reflows it in place', () => {
		bundle.surface.layers = [ layer( 'title', { type: 'textbox', text: 'Pressure and flow' } ) ];
		bundle.links.push( entry( 'title', { phrase: 'Manual', href: '/wiki/Manual' } ) );
		const rects = [ { x: 150, y: 120, width: 50, height: 18 }, { x: 80, y: 140, width: 35, height: 18 } ];
		window.Layers.Viewer.phraseLinks = () => [ { link: 'Manual', rects } ];
		const overlay = show();
		const [ phrase, box ] = links();
		expect( links() ).toHaveLength( 2 );
		expect( +phrase.style.zIndex ).toBeGreaterThan( +box.style.zIndex );
		expect( phrase.getAttribute( 'href' ) ).toBe( '/wiki/Manual' );
		expect( phrase.querySelectorAll( '.layers-inline-hit' ) ).toHaveLength( 2 );
		expect( phrase.querySelectorAll( 'line' ) ).toHaveLength( 2 );
		expect( box.querySelector( 'a' ) ).toBeNull();
		phrase.focus();
		rects.pop();
		overlay.refresh( canvas );
		expect( document.activeElement ).toBe( phrase );
		expect( phrase.querySelectorAll( '.layers-inline-hit' ) ).toHaveLength( 1 );
		window.Layers.Viewer.phraseLinks = () => [];
		overlay.refresh( canvas );
		expect( phrase.hidden ).toBe( true );
		delete window.Layers.Viewer.phraseLinks;
	} );

	it( 'activates a clipped phrase only after reflow makes it visible', () => {
		bundle.surface.layers = [ layer( 'title', { type: 'textbox', text: 'Valve', link: undefined } ) ];
		bundle.links = [ entry( 'title', { phrase: 'Manual', href: '/wiki/Manual' } ) ];
		window.Layers.Viewer.phraseLinks = () => [];
		const overlay = show();
		expect( links()[ 0 ].hidden ).toBe( true );
		window.Layers.Viewer.phraseLinks = () => [ { link: 'Manual', rects: [ { x: 80, y: 120, width: 40, height: 16 } ] } ];
		overlay.refresh( canvas );
		expect( links()[ 0 ].hidden ).toBe( false );
		expect( links()[ 0 ].querySelectorAll( '.layers-inline-hit' ) ).toHaveLength( 1 );
		delete window.Layers.Viewer.phraseLinks;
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
