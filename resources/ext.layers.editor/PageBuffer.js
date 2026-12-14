/**
 * Hold dirty pages until one Save publishes the whole document.
 * For legacy PDFs the server loads one page at a time. Keep only a number
 * per visited page and set after Save, never a second copy of its layers.
 */
( function () {
	'use strict';

	class PageBuffer {
		constructor() {
			this.pages = new Map();
			this.markerValues = new Map();
		}

		/**
		 * Hold a page's unsaved work.
		 *
		 * @param {number} page 1-based page number
		 * @param {Object} entry Layers plus the context needed to restore the
		 *   page without a server round trip
		 */
		stash( page, entry ) {
			const key = parseInt( page, 10 );
			if ( !key || key < 1 || !entry ) {
				return;
			}
			this.pages.set( key, entry );
		}

		/**
		 * @param {number} page 1-based page number
		 * @return {Object|null} Held entry, or null if this page has none
		 */
		get( page ) {
			return this.pages.get( parseInt( page, 10 ) ) || null;
		}

		/**
		 * @param {number} page 1-based page number
		 * @return {boolean}
		 */
		has( page ) {
			return this.pages.has( parseInt( page, 10 ) );
		}

		/**
		 * Release a page, normally because its work reached the server.
		 *
		 * @param {number} page 1-based page number
		 */
		forget( page ) {
			this.pages.delete( parseInt( page, 10 ) );
		}

		clear() {
			this.pages.clear();
			this.markerValues.clear();
		}

		rememberMarkers( page, name, layers ) {
			const renderer = window.Layers.MarkerRenderer;
			if ( !renderer ) {
				return;
			}
			const set = this.markerValues.get( name || '' ) || new Map();
			set.set( page, renderer.getNextValue( layers ) );
			this.markerValues.set( name || '', set );
		}

		getOtherPageMarkerValue( page, name ) {
			let next = 1;
			for ( const [ key, value ] of this.markerValues.get( name || '' ) || [] ) {
				if ( key !== page ) {
					next = Math.max( next, value );
				}
			}
			return next;
		}

		/**
		 * @return {number[]} Held page numbers, ascending, so a multi-page save
		 *   writes and reports them in reading order
		 */
		dirtyPages() {
			return Array.from( this.pages.keys() ).sort( ( a, b ) => a - b );
		}

		/**
		 * @return {boolean}
		 */
		isEmpty() {
			return this.pages.size === 0;
		}

		/**
		 * @return {number} Count of pages carrying unsaved work
		 */
		size() {
			return this.pages.size;
		}
	}

	// Export to namespace
	window.Layers = window.Layers || {};
	window.Layers.Editor = window.Layers.Editor || {};
	window.Layers.Editor.PageBuffer = PageBuffer;

	// Legacy global export
	window.PageBuffer = PageBuffer;

}() );
