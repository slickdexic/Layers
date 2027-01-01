/* eslint-env node */
'use strict';

/** UI-3, HIST-4/8, OPS-4: exact hosted named-set and accessibility fixtures. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { createHash } = require( 'node:crypto' );

const lanes = Object.freeze( {
	named: { prefix: 'LAYERS_LEGACY_', name: /^layers_e2e_legacy_\d+_\d+_[a-f0-9]{12}$/, migrated: false },
	'a11y-pre': { prefix: 'LAYERS_A11Y_PRE_', name: /^layers_e2e_a11y_pre_\d+_\d+_[a-f0-9]{12}$/, migrated: false },
	'a11y-post': { prefix: 'LAYERS_A11Y_POST_', name: /^layers_e2e_a11y_post_\d+_\d+_[a-f0-9]{12}$/, migrated: true },
	scoped: { prefix: 'LAYERS_SCOPED_', name: /^layers_m4_scoped_\d+_\d+_[a-f0-9]{12}$/, migrated: true }
} );

function hostedMode() {
	return process.env.GITHUB_ACTIONS === 'true' && process.env.CI === 'true';
}

function requireHosted() {
	assert( hostedMode(), 'Requires a GitHub-hosted synthetic fixture' );
	assert.equal( process.platform, 'linux' );
	assert.equal( process.env.RUNNER_OS, 'Linux' );
	assert.equal( process.env.LAYERS_E2E_DISPOSABLE, '1' );
	assert.equal( process.env.LAYERS_E2E_READER_HOSTED, '1' );
	assert.match( process.env.GITHUB_SHA, /^[a-f0-9]{40}$/ );
}

function verifyAddress( lane, base ) {
	assert( Object.hasOwn( lanes, lane ), 'Unknown reader fixture lane' );
	const url = new URL( base );
	assert.equal( url.origin, 'http://localhost:8080' );
	assert.equal( url.search + url.hash + url.username + url.password, '' );
	assert( lanes[ lane ].name.test( url.pathname.slice( 1 ) ), 'Wrong reader fixture scriptpath' );
	return url.pathname.slice( 1 );
}

async function webIdentity( lane, base ) {
	const name = verifyAddress( lane, base );
	const response = await fetch( base + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2',
		{ redirect: 'error' } );
	assert( response.ok );
	const { general, extensions } = ( await response.json() ).query;
	assert.equal( general.wikiid, name );
	assert.equal( general.scriptpath, '/' + name );
	assert.equal( general.generator, 'MediaWiki 1.44.3' );
	assert.equal( general.layerspagehistorymigrated, lanes[ lane ].migrated );
	assert( extensions.some( extension => extension.name === 'Layers' ) );
	assert( extensions.some( extension => extension.name === 'PDF Handler' ) );
	assert( !extensions.some( extension => [ 'Cargo', 'PageForms' ].includes( extension.name ) ) );
	const identity = response.headers.get( 'x-layers-e2e-reader-identity' );
	assert.match( identity, /^[a-f0-9]{64}$/ );
	return identity;
}

async function hostedReceipt( lane, base, receiptFile ) {
	requireHosted();
	const name = verifyAddress( lane, base );
	const temp = fs.realpathSync( process.env.RUNNER_TEMP );
	assert( receiptFile, 'Require an exact hosted synthetic receipt' );
	const receiptPath = fs.realpathSync( receiptFile );
	assert.equal( path.dirname( receiptPath ), temp );
	assert.equal( path.basename( receiptPath ), name + '-reader-seed.json' );
	const receipt = JSON.parse( fs.readFileSync( receiptPath, 'utf8' ) );
	assert.equal( receipt.commit, process.env.GITHUB_SHA );
	assert.equal( receipt.lane, lane );
	assert.equal( receipt.base, base );
	assert.equal( receipt.identity, await webIdentity( lane, base ) );
	assert( receipt.actor.id > 0 && typeof receipt.actor.name === 'string' );
	return receipt;
}

async function authenticatedActor( api, expectedName, expectedId ) {
	const result = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
	assert.equal( result.name, expectedName );
	assert( result.id > 0 );
	if ( expectedId !== undefined ) {
		assert.equal( result.id, expectedId );
	}
	for ( const right of [ 'read', 'edit', 'createpage', 'upload', 'editlayers' ] ) {
		assert( result.rights.includes( right ), 'Missing synthetic editor right ' + right );
	}
	for ( const right of [ 'layers-admin', 'userrights', 'rollback' ] ) {
		assert( !result.rights.includes( right ), 'Unexpected privileged editor right ' + right );
	}
	assert( result.groups.includes( 'user' ) && !result.groups.includes( 'sysop' ) );
	return { id: result.id, name: result.name, groups: result.groups.slice().sort(), rights: result.rights.slice().sort() };
}

async function ownerWitness( api, title ) {
	const page = ( await api( { action: 'query', titles: title, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|timestamp|user|userid|content', rvlimit: 1, formatversion: 2 } ) ).query.pages[ 0 ];
	assert( page.pageid > 0 && page.title.replace( / /g, '_' ) === title );
	const revision = page.revisions[ 0 ];
	assert.deepEqual( Object.keys( revision.slots ).sort(), [ 'layers', 'main' ] );
	return { title, pageId: page.pageid, revision };
}

async function mediaWitness( api, base, filename ) {
	assert( [ 'Test_image.png', 'Reader_A11y.png', 'B010.jpg', 'Layers migration fixture B.pdf' ].includes( filename ) );
	const page = ( await api( { action: 'query', titles: 'File:' + filename, prop: 'imageinfo|revisions',
		iiprop: 'timestamp|sha1|size|mime|url', iilimit: 2, rvprop: 'ids|content', rvslots: 'main',
		formatversion: 2 } ) ).query.pages[ 0 ];
	assert( page.pageid > 0 && page.imagerepository === 'local' );
	assert.equal( page.imageinfo.length, 1 );
	const info = page.imageinfo[ 0 ];
	assert.deepEqual( [ info.width, info.height ], [ 800, 600 ] );
	const expectedMime = filename.endsWith( '.pdf' ) ? 'application/pdf' :
		( filename.endsWith( '.jpg' ) ? 'image/jpeg' : 'image/png' );
	assert.equal( info.mime, expectedMime );
	if ( filename.endsWith( '.pdf' ) ) {
		assert.equal( info.pagecount, 3 );
	}
	const site = new URL( base );
	const url = new URL( info.url, base + '/' );
	assert.equal( url.origin, site.origin );
	assert.equal( url.username + url.password + url.search + url.hash, '' );
	assert( url.pathname.startsWith( site.pathname + '/images/' ) );
	assert( info.size > 0 && info.size < 1048576 );
	const reply = await fetch( url, { redirect: 'error' } );
	assert( reply.ok );
	const bytes = Buffer.from( await reply.arrayBuffer() );
	assert.equal( bytes.length, info.size );
	assert.equal( createHash( 'sha1' ).update( bytes ).digest( 'hex' ), info.sha1 );
	return { filename, pageId: page.pageid, pageRevision: page.revisions[ 0 ], info,
		sha256: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) };
}

async function namedWitness( api ) {
	const baseline = ( await api( { action: 'layersinfo', filename: 'Test_image.png', page: 1,
		formatversion: 2 } ) ).layersinfo;
	assert.deepEqual( baseline.named_sets.map( set => set.name ).sort(), [ '001', 'Witness' ] );
	const states = [];
	for ( const setname of [ '001', 'Witness' ] ) {
		const info = ( await api( { action: 'layersinfo', filename: 'Test_image.png', page: 1,
			setname, formatversion: 2 } ) ).layersinfo;
		assert( info.layerset && info.layerset.name === setname );
		assert.equal( info.set_revisions.length, 1 );
		assert.equal( info.layerset.id, info.set_revisions[ 0 ].ls_id );
		states.push( { setname, layerset: info.layerset, revisions: info.set_revisions } );
	}
	return { inventory: baseline.named_sets.slice().sort( ( a, b ) => a.name.localeCompare( b.name ) ), states };
}

async function emptySlideInventory( api ) {
	const result = ( await api( { action: 'layerslist', formatversion: 2 } ) ).layerslist;
	assert.equal( result.total, 0 );
	assert.deepEqual( result.slides || [], [] );
	return [];
}

module.exports = { lanes, hostedMode, requireHosted, verifyAddress, webIdentity, hostedReceipt,
	authenticatedActor, ownerWitness, mediaWitness, namedWitness, emptySlideInventory };
