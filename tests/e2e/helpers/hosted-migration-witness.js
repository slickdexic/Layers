/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { createHash } = require( 'node:crypto' );

const filesByLane = {
	shown: [ 'File:Shown.png' ],
	bare: [ 'File:B010.jpg', 'File:FT-Image-149-000001.jpg', 'File:FT-Image-149-000002.jpg',
		'File:FT-Image-149-000003.jpg' ],
	migration: [ 'File:Layers migration fixture A.png', 'File:Layers migration fixture B.pdf',
		'File:Layers migration fixture C.png' ]
};
const pagesByLane = {
	shown: [ 'Layers_browser_acceptance' ],
	bare: [ 'Layers_browser_acceptance', 'DeleteMe006' ],
	migration: [
		'File:Layers migration fixture A.png', 'File:Layers migration fixture B.pdf', 'File:Layers migration fixture C.png',
		'Layers migration fixture/Direct', 'Layers migration fixture/Slides 1', 'Layers migration fixture/Slides 2',
		'Template:Layers migration fixture frame', 'Layers migration fixture/Template',
		'Layers migration fixture/Taken', 'Layers migration fixture/Uses C', 'Project:Layers migration fixture',
		'CC:Steps', 'CC:Direct', 'CC:Plain', 'Talk:Plain'
	]
};

/** A single-read identity probe. Never share a keepalive connection across native installations. */
async function migrationSiteInfo( server, lane, load = fetch ) {
	assert( [ 'root', 'shown', 'bare', 'migration' ].includes( lane ) );
	const url = new URL( server );
	assert.equal( url.origin, 'http://localhost:8080' );
	assert.equal( url.username + url.password + url.search + url.hash, '' );
	if ( lane === 'root' ) {
		assert.equal( server, url.origin );
	} else {
		assert.match( url.pathname, new RegExp( '^/layers_m4_mig[a-z0-9]+_' + lane + '[0-9]+_[a-z0-9]+$' ) );
		assert.equal( server, url.origin + url.pathname );
	}
	const label = 'Native migration ' + lane + ' identity';
	let response;
	try {
		response = await load( server + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2', {
			redirect: 'error', headers: { Connection: 'close' }, signal: AbortSignal.timeout( 15000 )
		} );
	} catch ( error ) {
		const codes = [ 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
			'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ABORT_ERR' ];
		const code = codes.includes( error?.cause?.code ) ? error.cause.code :
			( [ 'TimeoutError', 'AbortError' ].includes( error?.name ) ? error.name : 'transport-failed' );
		throw new Error( label + ' read failed (' + code + ')' );
	}
	assert( response.ok, label + ' HTTP ' + response.status );
	assert( /^application\/json(?:\s*;|$)/i.test( response.headers.get( 'content-type' ) || '' ), label + ' expected JSON' );
	let result;
	try {
		result = await response.json();
	} catch {
		throw new Error( label + ' returned invalid JSON' );
	}
	assert( !result.error && result.query, label + ' API response refused' );
	return { site: result.query, identity: response.headers.get( 'x-layers-e2e-identity' ) };
}

async function mediaWitness( api, base, lane ) {
	assert( Object.hasOwn( filesByLane, lane ) );
	const site = new URL( base );
	const records = ( await api( { action: 'query', titles: filesByLane[ lane ].join( '|' ), prop: 'imageinfo',
		formatversion: 2, iilimit: 5, iiprop: 'timestamp|sha1|size|mime|url' } ) ).query.pages;
	assert.equal( records.length, filesByLane[ lane ].length );
	const result = [];
	for ( const file of records ) {
		assert( file.pageid > 0 && file.imagerepository === 'local' && file.imageinfo?.length );
		const versions = [];
		for ( const info of file.imageinfo ) {
			const url = new URL( info.url, base + '/' );
			assert.equal( url.origin, site.origin );
			assert.equal( url.username + url.password + url.search + url.hash, '' );
			assert( url.pathname.startsWith( site.pathname + '/images/' ), 'Require an actual isolated source file' );
			const response = await fetch( url, { redirect: 'error' } );
			assert( response.ok );
			// These are the known small synthetic fixture files, never arbitrary media.
			assert( info.size > 0 && info.size < 1048576 );
			const bytes = Buffer.from( await response.arrayBuffer() );
			assert.equal( bytes.length, info.size );
			assert.equal( createHash( 'sha1' ).update( bytes ).digest( 'hex' ), info.sha1 );
			versions.push( { info, sha256: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) } );
		}
		assert.equal( versions.length, file.title === 'File:Layers migration fixture C.png' ? 2 : 1 );
		result.push( { title: file.title, pageId: file.pageid, versions } );
	}
	return result.sort( ( a, b ) => a.title.localeCompare( b.title ) );
}

async function pageWitness( api, lane ) {
	assert( Object.hasOwn( pagesByLane, lane ) );
	// MediaWiki's multiple-title revision query returns one current head per
	// title. An explicit rvlimit selects enumeration and is invalid here.
	const titles = pagesByLane[ lane ];
	const projectAlias = 'Project:Layers migration fixture';
	let projectTitle;
	if ( titles.includes( projectAlias ) ) {
		// The installer assigns namespace 4 the wiki's own project name.
		// Preserve the canonical alias in the request and prove the exact native
		// display title and namespace ID on the returned revision owner.
		const site = await api( { action: 'query', meta: 'siteinfo', siprop: 'namespaces', formatversion: 2 } );
		assert( !site.error && !site.continue );
		const project = site.query.namespaces[ 4 ];
		assert.equal( project.id, 4 );
		assert.equal( project.canonical, 'Project' );
		assert.equal( typeof project.name, 'string' );
		assert.match( project.name, /^[^:\r\n]+$/ );
		projectTitle = project.name + ':Layers migration fixture';
	}
	const response = await api( { action: 'query', titles: titles.join( '|' ), prop: 'revisions',
		formatversion: 2, rvslots: '*', rvprop: 'ids|timestamp|user|content' } );
	assert( !response.error && !response.continue );
	const pages = response.query.pages;
	const normalize = title => title.replaceAll( '_', ' ' );
	const expected = titles.map( title => normalize( title === projectAlias ? projectTitle : title ) );
	assert.deepEqual( pages.map( page => normalize( page.title ) ).sort(), expected.sort() );
	const result = pages.map( page => {
		assert( page.pageid > 0 && page.revisions?.length === 1 && page.revisions[ 0 ].revid > 0 );
		if ( projectTitle && normalize( page.title ) === normalize( projectTitle ) ) {
			assert.equal( page.ns, 4 );
		}
		return { title: page.title, pageId: page.pageid, revision: page.revisions[ 0 ] };
	} );
	return result.sort( ( a, b ) => a.title.localeCompare( b.title ) );
}

module.exports = { mediaWitness, pageWitness, migrationSiteInfo };
