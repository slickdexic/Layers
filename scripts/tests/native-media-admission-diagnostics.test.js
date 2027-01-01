/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { safeAddress, identityTuple, browserSummary } = require( '../../tests/e2e/helpers/native-media-admission-diagnostics' );

const site = 'layers_m44_native_1_1_0123456789ab';
const file = 'LayersM44abcdef123456.png';
const pdf = 'LayersM44abcdef123456Guide.pdf';
const files = [ file, pdf ];
const script = '/' + site + '/thumb.php?f=' + file + '&width=130';

test( 'native media diagnostics retain exact known synthetic source and resource addresses', () => {
	assert.deepEqual( safeAddress( script, site, files ), { present: true, allowed: true, kind: 'script', raw: script } );
	const resource = './index.php?title=File%3A' + file;
	assert.equal( safeAddress( resource, site, files ).raw, resource );
	const thumb = '/' + site + '/images/thumb/a/ab/' + pdf + '/page1-100px-' + pdf + '.jpg';
	assert.equal( safeAddress( thumb, site, files ).raw, thumb );
	assert.equal( safeAddress( script + '&width=130', site, files ).raw, script + '&width=130' );
} );

test( 'unknown query values, hosts, paths and encoded traversal never enter diagnostics', () => {
	const secret = 'synthetic-session-secret';
	for ( const value of [ script + '&token=' + secret, script.replace( file, secret ),
		'http://foreign.example/' + site + '/thumb.php?f=' + file, '/' + site + '/' + secret + '/../thumb.php?f=' + file,
		'/' + site + '/%2e%2e/' + site + '/thumb.php?f=' + file,
		'/' + site + '/images/thumb/a/ab/' + file + '/130px-' + secret + file,
		'http://localhost:8080/' + site + '/index.php?title=File:' + secret ] ) {
		const proof = safeAddress( value, site, files );
		assert.equal( proof.allowed, false );
		assert( !JSON.stringify( proof ).includes( secret ) );
	}
} );

test( 'only recognized synthetic creation identity components enter a marker witness', () => {
	const raw = JSON.stringify( [ 8, 9, 'pdf', 'File:' + pdf, 'guide', 2 ] );
	assert.deepEqual( identityTuple( raw, files ), { pageId: 8, revision: 9, kind: 'pdf', file: 'File:' + pdf,
		label: 'guide', pdfPage: 2 } );
	assert.equal( identityTuple( JSON.stringify( [ 8, 9, 'image', 'File:' + file, 'unapproved content' ] ), files ), null );
	assert.equal( identityTuple( JSON.stringify( [ 8, 9, 'pdf', 'File:Other.pdf', 'guide', 2 ] ), files ), null );
	assert.equal( identityTuple( JSON.stringify( [ 8, 9, 'pdf', 'File:' + pdf, 'Guide', 2 ] ), files ), null );
} );

test( 'browser witness compares visible controls independently of native marker and hides unknown text or private URLs', () => {
	const marker = JSON.stringify( [ 8, 9, 'image', 'File:' + file, 'preview' ] );
	const secret = 'private-content';
	const raw = { pageId: 8, revision: 9, latest: 9, controls: [ { key: marker, view: true, edit: false,
		preview: 'https://foreign.invalid/' + secret } ], hosts: [ { id: 'preview', count: 1,
		width: '130', height: '98', src: script, currentSrc: script + '&token=' + secret, resource: './index.php?title=File:' + file,
		link: 'https://foreign.invalid/' + secret, type: 'mw:File/Frameless ' + secret, tag: 'SPAN', alt: secret,
		dataMwPresent: true, nativeSourceDataPresent: true, creationMarker: marker, noEdit: true, exactCreation: true,
		bindingPresent: false, viewButton: false, editButton: false } ] };
	const summary = browserSummary( raw, site, [ { id: 'preview', file, page: 1 } ], files );
	assert.equal( summary.hosts[ 0 ].viewButton, false );
	assert.equal( summary.hosts[ 0 ].markerPresent, true );
	assert.equal( summary.hosts[ 0 ].src.raw, script );
	assert.equal( summary.hosts[ 0 ].noEdit, true );
	assert.deepEqual( summary.hosts[ 0 ].type, [ 'mw:File/Frameless' ] );
	assert.equal( summary.controls[ 0 ].view, true );
	assert( !JSON.stringify( summary ).includes( secret ) );
} );
