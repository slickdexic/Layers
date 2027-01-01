/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { createHash } = require( 'node:crypto' );
const { request } = require( 'playwright' );

function historyOwnerKeys( legacy ) {
	const keys = legacy ? [ 'shared', 'adopt', 'confirm', 'fileadopt', 'journey', 'isolation' ] : [
		'draft', 'conflict', 'old', 'flags', 'lost', 'summary', 'diff', 'tools', 'refusal',
		'inline', 'bound', 'file', 'named', 'rename', 'fields', 'create', 'default',
		'formats', 'types', 'properties', 'move'
	];
	return [ ...keys, 'witness' ];
}

function historyOwnerEntries( lane, receipt ) {
	assert( [ 'migrated', 'shared', 'copy' ].includes( lane ) );
	const owners = lane === 'copy' ? [ 'copy', 'picker', 'slide', 'image', 'witness' ] :
		historyOwnerKeys( lane === 'shared' );
	const fields = lane === 'copy' ? [ ...owners, 'file' ] : owners;
	assert.deepEqual( Object.keys( receipt ).sort(), [ ...fields ].sort(), 'Exact seeded owner and metadata keys required' );
	// The migrated "file" key is a real owner. Only Copy has file metadata.
	return owners.map( key => [ key, receipt[ key ] ] );
}

function hostedMode() {
	if ( process.env.LAYERS_HISTORY_HOSTED !== '1' ) {
		return false;
	}
	assert.equal( process.env.GITHUB_ACTIONS, 'true' );
	assert.equal( process.env.CI, 'true' );
	assert.equal( process.env.LAYERS_E2E_DISPOSABLE, '1' );
	return true;
}

function rolePrefix( lane ) {
	assert( [ 'migrated', 'shared', 'copy' ].includes( lane ) );
	return lane === 'migrated' ? 'LAYERS_HISTORY_' :
		lane === 'shared' ? 'LAYERS_HISTORY_SHARED_' : 'LAYERS_COPY_';
}

async function hostedIdentity( client, base, lane, expectedState ) {
	assert( hostedMode() );
	const prefix = rolePrefix( lane );
	const siteName = new URL( base ).pathname.slice( 1 );
	assert.equal( new URL( base ).origin, 'http://localhost:8080' );
	assert.match( siteName, new RegExp( '^layers_m4_history_' + lane + '_[a-z0-9_]+$' ) );
	assert.equal( base, 'http://localhost:8080/' + siteName );
	const response = await client.get( base + '/api.php', { maxRedirects: 0, params: {
		action: 'query', meta: 'siteinfo', siprop: 'general|extensions', format: 'json', formatversion: 2
	} } );
	assert( response.ok() );
	const site = ( await response.json() ).query;
	assert.equal( site.general.wikiid, siteName );
	assert.equal( site.general.scriptpath, '/' + siteName );
	assert.equal( site.general.generator, 'MediaWiki 1.44.3' );
	assert.equal( site.general.layerspagehistorymigrated, expectedState );
	assert( site.extensions.some( extension => extension.name === 'Layers' ) );
	assert.equal( site.extensions.some( extension => extension.name === 'PDF Handler' ), lane === 'shared',
		'Only the shared history fixture requires the registered PDF Handler extension' );
	assert( !site.extensions.some( extension => [ 'Cargo', 'PageForms' ].includes( extension.name ) ) );
	const digest = response.headers()[ 'x-layers-e2e-history-identity' ];
	assert.match( digest, /^[a-f0-9]{64}$/ );
	assert.equal( digest, process.env[ prefix + 'IDENTITY' ] );
	return { name: siteName, digest, core: site.general.generator };
}

async function apiClient( base ) {
	const client = await request.newContext();
	const api = async ( fields, post = false, multipart = false ) => {
		const data = { ...fields, format: 'json', formatversion: 2 };
		const response = post ? await client.post( base + '/api.php', {
			maxRedirects: 0, ...( multipart ? { multipart: data } : { form: data } )
		} ) : await client.get( base + '/api.php', { maxRedirects: 0, params: data } );
		assert( response.ok(), 'Unexpected isolated wiki HTTP result' );
		const result = await response.json();
		assert( !result.error, result.error?.code );
		return result;
	};
	const token = async type => ( await api( { action: 'query', meta: 'tokens', type } ) ).query.tokens;
	const login = async ( username, password ) => {
		const { login: result } = await api( { action: 'login', lgname: username, lgpassword: password,
			lgtoken: ( await token( 'login' ) ).logintoken }, true );
		assert.equal( result.result, 'Success' );
		const user = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights|groups' } ) ).query.userinfo;
		assert( user.id > 0 && user.name === username );
		return user;
	};
	return { client, api, token, login };
}

function verifyRights( user, required, forbidden ) {
	assert( required.every( right => user.rights.includes( right ) ), 'Missing assigned fixture right' );
	assert( forbidden.every( right => !user.rights.includes( right ) ), 'Unexpected elevated fixture right' );
}

async function fileWitness( api, base, filename ) {
	assert( [ 'LegacyCanvas.png', 'JourneyM4.pdf' ].includes( filename ) );
	const file = ( await api( { action: 'query', titles: 'File:' + filename,
		prop: 'imageinfo', iiprop: 'timestamp|sha1|size|mime|url', iilimit: 2 } ) ).query.pages[ 0 ];
	assert( file.pageid > 0 && file.imagerepository === 'local' );
	assert.equal( file.imageinfo.length, 1 );
	const info = file.imageinfo[ 0 ];
	const pdf = filename.endsWith( '.pdf' );
	assert.equal( info.mime, pdf ? 'application/pdf' : 'image/png' );
	assert.deepEqual( [ info.width, info.height ], pdf ? [ 416, 208 ] : [ 800, 600 ] );
	if ( pdf ) {
		assert.equal( info.pagecount, 2 );
	}
	const site = new URL( base ), url = new URL( info.url, base + '/' );
	assert.equal( url.origin, site.origin );
	assert( url.pathname.startsWith( site.pathname + '/images/' ) && !url.search && !url.hash );
	assert( info.size > 0 && info.size < 1048576 );
	const response = await fetch( url, { redirect: 'error' } );
	assert( response.ok );
	const bytes = Buffer.from( await response.arrayBuffer() );
	assert.equal( bytes.length, info.size );
	assert.equal( createHash( 'sha1' ).update( bytes ).digest( 'hex' ), info.sha1 );
	return { filename, pageId: file.pageid, info, sha256: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) };
}

async function ownerWitness( api, title ) {
	const record = ( await api( { action: 'query', titles: title, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|timestamp|user|content', rvlimit: 1 } ) ).query.pages[ 0 ];
	assert( record.pageid > 0 && record.title.replace( / /g, '_' ) === title );
	assert( record.revisions[ 0 ].slots.main && record.revisions[ 0 ].slots.layers );
	return { pageId: record.pageid, title, revision: record.revisions[ 0 ] };
}

async function sharedInventory( api ) {
	const slides = ( await api( { action: 'layerslist' } ) ).layerslist;
	const sets = [];
	for ( const [ filename, page ] of [ [ 'LegacyCanvas.png', 1 ], [ 'JourneyM4.pdf', 1 ], [ 'JourneyM4.pdf', 2 ] ] ) {
		const info = ( await api( { action: 'layersinfo', filename, page } ) ).layersinfo;
		assert( !info.layerset );
		assert.deepEqual( info.named_sets || [], [] );
		sets.push( { filename, page, names: [] } );
	}
	assert.equal( slides.total, 0 );
	assert.deepEqual( slides.slides || [], [] );
	return { sets, slides: [] };
}

module.exports = { historyOwnerKeys, historyOwnerEntries, hostedMode, rolePrefix, hostedIdentity, apiClient, verifyRights,
	fileWitness, ownerWitness, sharedInventory };
