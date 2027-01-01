/* eslint-env node */
'use strict';

// Runner-only native provider and media fixtures. No production registration.
const assert = require( 'node:assert/strict' );
const { createHash } = require( 'node:crypto' );
const { request } = require( 'playwright' );

const env = process.env;
const origin = 'http://localhost:8080';
const fieldLanes = [ 'native', 'rate', 'archive', 'both', 'cargoonly' ];
const reportLanes = [ 'cargo', 'search' ];
const hash = ( value, algorithm = 'sha256' ) => createHash( algorithm ).update( value ).digest( 'hex' );

function hostedMode() {
	if ( env.LAYERS_PROVIDER_HOSTED !== '1' ) { return false; }
	assert.equal( env.GITHUB_ACTIONS, 'true' );
	assert.equal( env.CI, 'true' );
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert( [ '1.44.3', '1.47.2' ].includes( env.LAYERS_E2E_CORE ) );
	return true;
}

function siteName( base, lane ) {
	assert( fieldLanes.includes( lane ) || reportLanes.includes( lane ) );
	const url = new URL( base );
	assert.equal( url.origin, origin );
	const name = url.pathname.slice( 1 );
	const prefix = ( fieldLanes.includes( lane ) ? 'layers_m44_' : 'layers_m4_' ) + lane + '_';
	assert.match( name, new RegExp( '^' + prefix + '[a-z0-9_]+$' ) );
	assert.equal( base, origin + '/' + name );
	return name;
}

function profile( lane ) {
	if ( fieldLanes.includes( lane ) ) {
		return { cargo: env.LAYERS_TEST_CARGO === '1', forms: env.LAYERS_TEST_FORMS === '1',
			digest: env.LAYERS_FIELD_TEST_IDENTITY };
	}
	return { cargo: lane === 'cargo', forms: false, digest: env[ 'LAYERS_' + lane.toUpperCase() + '_IDENTITY' ] };
}

async function hostedIdentity( client, base, lane, expected = profile( lane ) ) {
	assert( hostedMode() );
	const name = siteName( base, lane );
	const response = await client.get( base + '/api.php', { maxRedirects: 0, params: {
		action: 'query', meta: 'siteinfo', siprop: 'general|extensions', format: 'json', formatversion: 2
	} } );
	assert( response.ok() );
	const { query: site } = await response.json();
	assert.equal( site.general.wikiid, name );
	assert.equal( site.general.scriptpath, '/' + name );
	assert.equal( site.general.generator, 'MediaWiki ' + env.LAYERS_E2E_CORE );
	assert.equal( site.general.layerspagehistorymigrated, true, 'Provider fixture must be migrated' );
	assert( site.extensions.some( extension => extension.name === 'Layers' ), 'Layers must be registered' );
	// siteinfo exposes the registered manifest name, not its directory name.
	assert.equal( site.extensions.some( extension => extension.name === 'PDF Handler' ), lane !== 'cargo',
		'PDF Handler registration must match the provider fixture lane' );
	const cargo = site.extensions.find( extension => extension.name === 'Cargo' );
	const forms = site.extensions.find( extension => extension.name === 'PageForms' );
	assert.equal( Boolean( cargo ), expected.cargo, 'Cargo registration must match the provider fixture lane' );
	assert.equal( Boolean( forms ), expected.forms, 'Page Forms registration must match the provider fixture lane' );
	if ( cargo ) { assert.equal( cargo.version, env.LAYERS_PROVIDER_CARGO_VERSION, 'Wrong pinned Cargo version' ); }
	if ( forms ) { assert.equal( forms.version, '6.2.1', 'Wrong pinned Page Forms version' ); }
	const digest = response.headers()[ 'x-layers-e2e-provider-identity' ];
	assert.match( digest, /^[a-f0-9]{64}$/ );
	assert.equal( digest, expected.digest );
	return { name, digest, core: site.general.generator, cargo: cargo?.version || null, forms: forms?.version || null,
		parser: env.LAYERS_E2E_PARSER };
}

async function apiClient( base, observeResponse = null ) {
	const client = await request.newContext();
	const api = async ( fields, post = false, multipart = false ) => {
		const data = { ...fields, format: 'json', formatversion: 2 };
		observeResponse?.( data.action, null );
		const response = post ? await client.post( base + '/api.php', {
			maxRedirects: 0, ...( multipart ? { multipart: data } : { form: data } )
		} ) : await client.get( base + '/api.php', { maxRedirects: 0, params: data } );
		observeResponse?.( data.action, response );
		assert( response.ok(), 'Unexpected provider fixture HTTP result' );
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

async function mediaWitness( api, base, filename ) {
	assert( /^LayersM44[a-f0-9]{12}(?:Outlet\.png|\.png|Guide\.pdf)$/.test( filename ) ||
		[ 'Layers migration fixture B.pdf', 'B010.jpg', 'B020.jpg' ].includes( filename ) );
	const file = ( await api( { action: 'query', titles: 'File:' + filename, prop: 'imageinfo',
		iiprop: 'timestamp|sha1|size|mime|url|archivename', iilimit: 3 } ) ).query.pages[ 0 ];
	assert( file.pageid > 0 && file.imagerepository === 'local' && file.imageinfo?.length );
	const versions = [];
	for ( const info of file.imageinfo ) {
		const url = new URL( info.url, base + '/' );
		assert.equal( url.origin, origin );
		assert( url.pathname.startsWith( new URL( base ).pathname + '/images/' ) && !url.search && !url.hash );
		assert( info.size > 0 && info.size < 5242880 && !info.filehidden );
		const response = await fetch( url, { redirect: 'error' } );
		assert( response.ok );
		const bytes = Buffer.from( await response.arrayBuffer() );
		assert.equal( bytes.length, info.size );
		assert.equal( hash( bytes, 'sha1' ), info.sha1 );
		versions.push( { info, sha256: hash( bytes ) } );
	}
	return { filename, pageId: file.pageid, versions };
}

async function ownerWitness( api, title ) {
	const result = await api( { action: 'query', titles: title, prop: 'revisions', rvslots: '*',
		rvprop: 'ids|timestamp|user|content', rvlimit: 50 } );
	assert( !result.continue, 'Unexpectedly long synthetic fixture revision chain' );
	const page = result.query.pages[ 0 ];
	assert( page.pageid > 0 && page.title.replace( / /g, '_' ) === title.replace( / /g, '_' ) );
	const revisions = page.revisions;
	assert( revisions?.length && revisions.every( ( revision, index ) => revision.slots.main &&
		( index + 1 === revisions.length ? revision.parentid === 0 : revision.parentid === revisions[ index + 1 ].revid ) ) );
	return { title: page.title, pageId: page.pageid, revisions: revisions.map( revision => ( {
		revid: revision.revid, parentid: revision.parentid, user: revision.user, timestamp: revision.timestamp,
		slots: Object.fromEntries( Object.entries( revision.slots ).map( ( [ key, slot ] ) => [ key, hash( slot.content ) ] ) )
	} ) ), latest: revisions[ 0 ] };
}

module.exports = { hostedMode, siteName, profile, hostedIdentity, apiClient, verifyRights, mediaWitness,
	ownerWitness, fieldLanes, reportLanes, hash, origin };
