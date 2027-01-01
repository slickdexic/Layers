/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { installNativePdfCapture, verifiedNativePdf } = require( '../../tests/e2e/helpers/native-pdf-response' );

const origin = 'http://localhost:8080';
const endpoint = '/layers_m4_search_fixture/rest.php/layers/v0/pdf/creation';
const url = origin + endpoint + '?pageid=7&revid=29&sourcekey=' + 'a'.repeat( 64 );
const body = Buffer.from( '%PDF-synthetic' );
const settings = { key: 'synthetic-capture', origin, endpoint, pageId: 7, revid: 29, size: body.length };

function nativeResponse( { bytes = body, status = 200, type = 'application/pdf', responseUrl = url, redirected = false } = {} ) {
	const response = new Response( bytes, { status, headers: { 'content-type': type } } );
	Object.defineProperties( response, { url: { value: responseUrl }, redirected: { value: redirected } } );
	return response;
}

async function inCapture( callback ) {
	const previous = global.window, requests = [];
	let response, promise;
	const win = { location: { origin, href: origin + '/index.php' }, sessionStorage: { getItem: () => 'armed' },
		fetch( ...args ) { requests.push( args ); promise = Promise.resolve( response ); return promise; } };
	win.top = win;
	global.window = win;
	const native = win.fetch;
	try {
		installNativePdfCapture( settings );
		const get = ( { requestUrl = url, credentials = 'include', method = 'GET', ...options } = {} ) => {
			response = nativeResponse( options );
			const returned = win.fetch( requestUrl, { credentials, method } );
			assert.equal( returned, promise, 'Original native promise identity must be preserved' );
			return returned;
		};
		await callback( { get, requests, receipts: () => Promise.all( win[ settings.key ].pending ) } );
		win[ settings.key ].stop();
		assert.equal( win.fetch, native );
	} finally { global.window = previous; }
}

test( 'one exact credentialed fetch gives PDF.js the same stream and the observer a bounded copy', async () => {
	await inCapture( async ( { get, requests, receipts } ) => {
		const response = await get();
		// Consume the original stream as PDF.js does while the clone retains its own exact bytes.
		assert.deepEqual( Buffer.from( await response.arrayBuffer() ), body );
		assert.deepEqual( verifiedNativePdf( await receipts(), url, body.length ), body );
		assert.deepEqual( requests, [ [ url, { credentials: 'include', method: 'GET' } ] ] );
	} );
} );

test( 'wrong origin, endpoint, revision, owner, and duplicate source key are not captured', async () => {
	await inCapture( async ( { get, receipts, requests } ) => {
		for ( const requestUrl of [ url.replace( origin, 'http://other.invalid' ),
			url.replace( '/layers_m4_search_fixture/', '/other/' ), url.replace( 'revid=29', 'revid=30' ),
			url.replace( 'pageid=7', 'pageid=8' ), url + '&sourcekey=' + 'a'.repeat( 64 ) ] ) {
			await get( { requestUrl } );
		}
		assert.equal( requests.length, 5 );
		const captured = await receipts();
		assert.deepEqual( captured, [] );
		assert.throws( () => verifiedNativePdf( captured, url, body.length ), /one original/ );
	} );
} );

test( 'a different authorized key and duplicate exact fetches cannot satisfy the witness', async () => {
	await inCapture( async ( { get, receipts } ) => {
		const wrongUrl = url.replace( 'a'.repeat( 64 ), 'b'.repeat( 64 ) );
		await get( { requestUrl: wrongUrl, responseUrl: wrongUrl } );
		const wrong = await receipts();
		assert.throws( () => verifiedNativePdf( wrong, url, body.length ), /source request changed/ );
	} );
	await inCapture( async ( { get, receipts } ) => {
		await get();
		await get();
		const duplicated = await receipts();
		assert.equal( duplicated.length, 2 );
		assert.throws( () => verifiedNativePdf( duplicated, url, body.length ), /one original/ );
	} );
} );

test( 'unexpected status, media type, response location, redirect, credentials and method are refused', async () => {
	for ( const options of [ { status: 206 }, { status: 403 }, { type: 'text/html' },
		{ responseUrl: origin + '/other' }, { redirected: true }, { credentials: 'omit' }, { method: 'POST' } ] ) {
		await inCapture( async ( { get, receipts } ) => {
			await get( options );
			const captured = await receipts();
			assert.equal( captured.length, 1 );
			assert.equal( captured[ 0 ].bytes, null );
			assert.throws( () => verifiedNativePdf( captured, url, body.length ) );
		} );
	}
} );

test( 'a truncated or oversized source cannot satisfy exact original PDF bytes', async () => {
	for ( const bytes of [ body.subarray( 1 ), Buffer.concat( [ body, body ] ) ] ) {
		await inCapture( async ( { get, receipts } ) => {
			const response = await get( { bytes } );
			assert.deepEqual( Buffer.from( await response.arrayBuffer() ), bytes );
			const captured = await receipts();
			assert.equal( captured[ 0 ].bytes, null );
			assert.throws( () => verifiedNativePdf( captured, url, body.length ), /complete original/ );
		} );
	}
} );
