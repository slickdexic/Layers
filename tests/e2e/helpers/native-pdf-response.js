/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { randomUUID } = require( 'node:crypto' );

/** Observe the native Fetch response before PDF.js takes its original stream reader. */
function installNativePdfCapture( { key, origin, endpoint, pageId, revid, size } ) {
	if ( window !== window.top || window.location.origin !== origin ||
		window.sessionStorage.getItem( key ) !== 'armed' || window[ key ] ) {
		return;
	}
	const original = window.fetch, pending = [];
	async function copyBody( response ) {
		const reader = response.clone().body.getReader(), bytes = new Uint8Array( size );
		let offset = 0;
		try {
			for ( ;; ) {
				const { value, done } = await reader.read();
				if ( done ) { break; }
				if ( offset + value.length > bytes.length ) {
					// Cancelling the observed branch must not cancel or delay PDF.js's reader.
					void reader.cancel().catch( () => {} );
					return null;
				}
				bytes.set( value, offset );
				offset += value.length;
			}
			return offset === size ? Array.from( bytes ) : null;
		} finally { reader.releaseLock(); }
	}
	const observed = function ( input, options ) {
		const result = Reflect.apply( original, this, arguments );
		let url;
		try { url = new URL( typeof input?.url === 'string' ? input.url : input, window.location.href ); }
		catch ( ignored ) { return result; }
		const query = url.searchParams;
		if ( url.origin !== origin || url.pathname !== endpoint || url.username || url.password || url.hash ||
			query.getAll( 'pageid' ).join( ' ' ) !== String( pageId ) ||
			query.getAll( 'revid' ).join( ' ' ) !== String( revid ) ||
			!/^[a-f0-9]{64}$/.test( query.getAll( 'sourcekey' ).join( ' ' ) ) ) {
			return result;
		}
		const method = options?.method || input?.method || 'GET';
		const credentials = options?.credentials || input?.credentials || 'same-origin';
		// This callback is registered before PDF.js receives the promise. It leaves the native
		// response and promise untouched while a separate bounded clone reads the same bytes.
		pending.push( result.then( async response => {
			const receipt = { requestUrl: url.href, responseUrl: response.url, method, credentials,
				status: response.status, type: ( response.headers.get( 'content-type' ) || '' ).split( ';' )[ 0 ],
				redirected: response.redirected, bytes: null };
			if ( receipt.status === 200 && receipt.type === 'application/pdf' && !receipt.redirected &&
				receipt.responseUrl === receipt.requestUrl && method === 'GET' && credentials === 'include' ) {
				try { receipt.bytes = await copyBody( response ); } catch ( ignored ) { /* Refuse an unavailable clone. */ }
			}
			return receipt;
		}, () => null ) );
		return result;
	};
	window[ key ] = { pending, stop() {
		if ( window.fetch === observed ) { window.fetch = original; }
		delete window[ key ];
	} };
	window.fetch = observed;
}

/** Return only one complete native, credentialed, unreplaced response. */
function verifiedNativePdf( responses, authorizedUrl, size ) {
	assert.ok( responses.length === 1 && responses[ 0 ], 'Expected one original authorized PDF response' );
	const response = responses[ 0 ];
	assert.ok( response.requestUrl === authorizedUrl && response.responseUrl === authorizedUrl &&
		!response.redirected && response.method === 'GET' && response.credentials === 'include',
	'Exact credentialed PDF source request changed' );
	assert.ok( response.status === 200 && response.type === 'application/pdf', 'Expected full native PDF response' );
	assert.ok( Array.isArray( response.bytes ) && response.bytes.length === size &&
		response.bytes.every( value => Number.isInteger( value ) && value >= 0 && value <= 255 ),
	'Capture of the complete original authorized PDF response failed' );
	return Buffer.from( response.bytes );
}

/** Arm the same page before the creation control can navigate to the editor. */
async function captureNativePdf( page, { base, pageId, revid, size } ) {
	assert.ok( Number.isSafeInteger( size ) && size > 0 && size < 5 * 1024 * 1024, 'Bounded synthetic PDF required' );
	const url = new URL( base.replace( /\/$/, '' ) + '/rest.php/layers/v0/pdf/creation' );
	const key = 'layers-e2e-native-pdf-' + randomUUID();
	const settings = { key, origin: url.origin, endpoint: url.pathname, pageId, revid, size };
	await page.evaluate( ( { key, origin } ) => {
		if ( window.location.origin !== origin ) { throw new Error( 'PDF capture left the verified fixture site' ); }
		window.sessionStorage.setItem( key, 'armed' );
	}, settings );
	await page.addInitScript( installNativePdfCapture, settings );
	await page.evaluate( installNativePdfCapture, settings );
	return {
		async read( authorizedUrl ) {
			const responses = await page.evaluate( key => Promise.all( window[ key ]?.pending || [] ), key );
			return verifiedNativePdf( responses, authorizedUrl, size );
		},
		async stop() {
			await page.evaluate( key => {
				window.sessionStorage.removeItem( key );
				window[ key ]?.stop();
			}, key );
		}
	};
}

module.exports = { captureNativePdf, installNativePdfCapture, verifiedNativePdf };
