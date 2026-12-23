'use strict';

require( '../../resources/ext.layers/viewer/InlineLinkLabel.js' );

describe( 'Inline link label', () => {
	let figure, anchor, label, tip;
	const enter = ( x = 20, y = 50 ) => new MouseEvent( 'mouseenter', { clientX: x, clientY: y } );
	const leave = () => new MouseEvent( 'mouseleave' );
	const key = keyName => document.dispatchEvent( new KeyboardEvent( 'keydown', { key: keyName } ) );

	beforeEach( () => {
		jest.useFakeTimers();
		figure = document.createElement( 'div' );
		figure.className = 'layers-bound-controls';
		document.body.appendChild( figure );
		anchor = document.createElement( 'a' );
		anchor.href = '/wiki/Pump';
		figure.appendChild( anchor );
		anchor.getBoundingClientRect = () => ( { top: 25, bottom: 85, left: 50, right: 200 } );
		label = new window.Layers.Viewer.InlineLinkLabel( figure );
		tip = label.element;
		tip.getBoundingClientRect = () => ( { width: 150, height: 40 } );
	} );

	afterEach( () => {
		label.dispose();
		figure.remove();
		jest.useRealTimers();
	} );

	it( 'isolates plain text, separates the destination and keeps missing links distinct', () => {
		expect( tip.hidden ).toBe( true );
		anchor.classList.add( 'new' );
		const url = 'https://example.org/' + 'z'.repeat( 500 );
		label.show( anchor, '<img src=x>', url, enter() );
		expect( tip.hidden ).toBe( false );
		expect( tip.querySelector( 'img' ) ).toBeNull();
		expect( tip.textContent ).toBe( '<img src=x>\n' + url );
		expect( tip.children ).toHaveLength( 2 );
		expect( tip.lastElementChild.textContent ).toBe( url );
		expect( tip.classList.contains( 'new' ) ).toBe( true );
		expect( tip.getAttribute( 'aria-hidden' ) ).toBe( 'true' );
		label.hide();
		anchor.classList.remove( 'new' );
		label.show( anchor, 'Hot surface', null, enter() );
		expect( tip.classList.contains( 'new' ) ).toBe( false );
		expect( tip.textContent ).toBe( 'Hot surface' );
	} );

	it( 'stays near the first entry within the viewport and does not cover the media toolbar', () => {
		const toolbar = document.createElement( 'div' );
		toolbar.className = 'layers-viewer-overlay';
		figure.appendChild( toolbar );
		toolbar.getBoundingClientRect = () => ( { top: 0, bottom: 90, left: 0, right: 120 } );
		label.show( anchor, '', 'Pump', enter() );
		expect( tip.style.left ).toBe( '8px' );
		expect( tip.style.top ).toBe( '98px' );
		label.show( anchor, '', 'Pump', enter( 300, 360 ) );
		expect( tip.style.left ).toBe( '8px' );
		label.hide();
		label.show( anchor, '', 'Pump', enter( window.innerWidth - 1, window.innerHeight - 1 ) );
		expect( parseFloat( tip.style.left ) + 150 ).toBeLessThan( window.innerWidth );
		expect( parseFloat( tip.style.top ) + 40 ).toBeLessThan( window.innerHeight );
	} );

	it( 'can be hovered and dismissed with Escape while over the label', () => {
		label.show( anchor, '', 'Pump', enter() );
		label.hide( leave() );
		jest.advanceTimersByTime( 100 );
		tip.dispatchEvent( enter() );
		jest.advanceTimersByTime( 500 );
		expect( tip.hidden ).toBe( false );
		key( 'Escape' );
		expect( tip.hidden ).toBe( true );
		expect( tip.textContent ).toBe( '' );
		label.show( anchor, '', 'Pump', new MouseEvent( 'mouseenter', { relatedTarget: tip } ) );
		expect( tip.hidden ).toBe( true );
		label.show( anchor, '', 'Pump', enter() );
		expect( tip.hidden ).toBe( false );
	} );

	it( 'hides on leaving both or crossing an empty gap without reaching the label', () => {
		label.show( anchor, '', 'Pump', enter() );
		label.hide( leave() );
		tip.dispatchEvent( enter() );
		tip.dispatchEvent( leave() );
		jest.advanceTimersByTime( 250 );
		expect( tip.hidden ).toBe( true );
		label.show( anchor, '', 'Pump', enter() );
		label.hide( leave() );
		jest.advanceTimersByTime( 250 );
		expect( tip.hidden ).toBe( true );
	} );

	it( 'places one label beside the focused object and dismisses without moving focus', () => {
		anchor.focus();
		tip.showPopover = jest.fn();
		tip.hidePopover = jest.fn();
		label.show( anchor, '', 'Pump', new FocusEvent( 'focus' ) );
		expect( tip.showPopover ).toHaveBeenCalledTimes( 1 );
		expect( tip.style.top ).toBe( '93px' );
		expect( tip.style.left ).toBe( '50px' );
		key( 'Enter' );
		expect( tip.hidden ).toBe( false );
		key( 'Escape' );
		expect( tip.hidePopover ).toHaveBeenCalledTimes( 1 );
		expect( document.activeElement ).toBe( anchor );
		label.show( anchor, '', 'Pump', new FocusEvent( 'focus' ) );
		label.hide( new FocusEvent( 'blur' ) );
		expect( tip.hidden ).toBe( true );
	} );

	it( 'allows crossing a neighbouring link to reach the label, or pausing to read the neighbour', () => {
		const next = document.createElement( 'a' );
		tip.getBoundingClientRect = () => ( { left: 50, right: 200, top: 80, bottom: 120, width: 150, height: 40 } );
		label.show( anchor, '', 'Pump', enter( 66, 72 ) );
		label.hide( leave() );
		label.show( next, '', 'Valve', enter( 66, 76 ) );
		tip.dispatchEvent( enter() );
		jest.advanceTimersByTime( 300 );
		expect( tip.textContent ).toBe( 'Pump' );
		tip.dispatchEvent( leave() );
		label.show( next, '', 'Valve', enter( 66, 76 ) );
		jest.advanceTimersByTime( 160 );
		expect( tip.textContent ).toBe( 'Valve' );
	} );

	it( 'repositions while scrolling and never leaves a floating label for an off-screen link', () => {
		label.show( anchor, '', 'Pump', enter() );
		anchor.getBoundingClientRect = () => ( { top: 0, bottom: 60, left: 50, right: 200 } );
		window.dispatchEvent( new Event( 'scroll' ) );
		expect( tip.style.top ).toBe( '33px' );
		anchor.getBoundingClientRect = () => ( { top: -100, bottom: -40, left: 50, right: 200 } );
		window.dispatchEvent( new Event( 'scroll' ) );
		expect( tip.hidden ).toBe( true );
	} );

	it( 'releases the document listeners and pending dismissal when switching embeds', () => {
		label.show( anchor, '', 'Pump', enter() );
		const next = new window.Layers.Viewer.InlineLinkLabel( figure );
		label.hide( leave() );
		next.show( anchor, '', 'Pump', enter() );
		expect( tip.hidden ).toBe( true );
		next.hide( leave() );
		next.dispose();
		window.dispatchEvent( new Event( 'resize' ) );
		key( 'Escape' );
		expect( next.element.isConnected ).toBe( false );
		expect( jest.getTimerCount() ).toBe( 0 );
	} );
} );
