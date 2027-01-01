/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { assertHost, identity, optionalText, run, publishVariables } = require( './provision-hosted-provider-sites' );
const { apiClient, hostedIdentity, ownerWitness, mediaWitness, hash, siteName } = require( '../helpers/hosted-provider-site' );
const env = process.env;
const title = 'Cargo gallery choices follow each row and keep live and revision fields separate';
function reports( suites ) { return suites.flatMap( s => ( s.specs || [] ).concat( reports( s.suites || [] ) ) ); }
function attachments( report ) {
	assert.deepEqual( report.errors, [] );
	assert.equal( report.stats.unexpected, 0 );
	assert.equal( report.stats.flaky, 0 );
	const matches = reports( report.suites ).filter( spec => spec.title === title && spec.file.endsWith( 'page-owned-optional-fields.spec.js' ) );
	assert.equal( matches.length, 1 );
	const cases = matches[ 0 ].tests;
	assert.equal( cases.length, 1 );
	assert.equal( cases[ 0 ].status, 'expected' );
	assert.equal( cases[ 0 ].expectedStatus, 'passed' );
	assert.equal( cases[ 0 ].results.length, 1 );
	const attempt = cases[ 0 ].results[ 0 ];
	assert.equal( attempt.retry, 0 );
	assert.equal( attempt.status, 'passed' );
	assert.deepEqual( attempt.errors, [] );
	const read = name => {
		const named = attempt.attachments.filter( entry => entry.name === name );
		assert.equal( named.length, 1 );
		assert.equal( typeof named[ 0 ].body, 'string' );
		return Buffer.from( named[ 0 ].body, 'base64' ).toString( 'utf8' );
	};
	const revision = read( 'retained-revision' );
	assert.match( revision, /^[1-9][0-9]*$/ );
	return { revision: Number( revision ), readback: JSON.parse( read( 'hosted-field-readback' ) ) };
}

async function transition() {
	const host = assertHost();
	const action = process.argv[ 2 ];
	assert( [ 'forms-only', 'neither', 'restore' ].includes( action ) );
	const fixture = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-hosted-provider-fixtures.json' ), 'utf8' ) );
	assert.equal( fixture.commit, env.GITHUB_SHA );
	const site = fixture.sites.find( entry => entry.lane === 'both' );
	assert.equal( site.base, env.LAYERS_PROVIDER_BOTH_SERVER );
	assert.equal( site.name, siteName( site.base, 'both' ) );
	assert.equal( fs.realpathSync( site.root ), '/tmp/' + site.name );
	assert.equal( fs.realpathSync( site.conf ), site.root + '/LocalSettings.php' );
	const optional = site.root + '/optional.php';
	assert.equal( fs.realpathSync( optional ), optional );
	assert( !fs.lstatSync( optional ).isSymbolicLink() );
	const retainedPath = path.join( host.temp, 'layers-provider-retained.json' );
	let retained;
	if ( action === 'forms-only' ) {
		assert( !fs.existsSync( retainedPath ) );
		const reportPath = path.join( host.workspace, 'playwright-json/provider-both.json' );
		assert.equal( fs.realpathSync( reportPath ), reportPath );
		const report = fs.readFileSync( reportPath );
		const { revision, readback } = attachments( JSON.parse( report ) );
		assert.equal( readback.identity.digest, site.digest );
		assert.equal( readback.finalRevision, revision );
		assert.match( readback.owner, /^LayersM44[a-f0-9]{12} SOP$/ );
		retained = { commit: env.GITHUB_SHA, site: site.name, base: site.base, sourceReportSha256: hash( report ),
			revision, owner: readback.owner, pageId: readback.pageId, readback, transitions: [] };
	} else {
		retained = JSON.parse( fs.readFileSync( retainedPath, 'utf8' ) );
		assert.equal( retained.commit, env.GITHUB_SHA );
		assert.equal( retained.site, site.name );
		assert.equal( retained.base, site.base );
		assert.deepEqual( retained.transitions.map( step => step.action ), action === 'neither' ? [ 'forms-only' ] : [ 'forms-only', 'neither' ] );
	}
	const old = { cargo: action === 'forms-only', forms: action !== 'restore', digest: env.LAYERS_PROVIDER_BOTH_IDENTITY };
	// The same site previously contained Forms for the first two transitions.
	assert.equal( env.LAYERS_PROVIDER_BOTH_CARGO, old.cargo ? '1' : '0' );
	assert.equal( env.LAYERS_PROVIDER_BOTH_FORMS, old.forms ? '1' : '0' );
	assert.equal( old.digest, identity( host, site ) );
	assert.equal( fs.readFileSync( optional, 'utf8' ), optionalText( old.cargo, old.forms ) );
	const reader = await apiClient( site.base );
	try {
		await hostedIdentity( reader.client, site.base, 'both', old );
		const before = await ownerWitness( reader.api, retained.owner );
		assert.equal( before.pageId, retained.pageId );
		assert.equal( before.latest.revid, retained.revision );
		assert.deepEqual( before.revisions, retained.readback.revisionChain );
		for ( const file of retained.readback.media ) { assert.deepEqual( await mediaWitness( reader.api, site.base, file.filename ), file ); }
		// Change only the generated runner-local optional provider registration.
		const next = { cargo: action === 'restore', forms: action !== 'neither' };
		fs.writeFileSync( optional, optionalText( next.cargo, next.forms ) );
		run( host, site.conf, 'update', '--quick' );
		next.digest = identity( host, site );
		assert.notEqual( next.digest, old.digest );
		await hostedIdentity( reader.client, site.base, 'both', next );
		const after = await ownerWitness( reader.api, retained.owner );
		assert.deepEqual( after, before );
		for ( const file of retained.readback.media ) { assert.deepEqual( await mediaWitness( reader.api, site.base, file.filename ), file ); }
		retained.transitions.push( { action, before: old, after: next, sameNativeRevisionAndMedia: true } );
		fs.writeFileSync( retainedPath, JSON.stringify( retained, null, 2 ) + '\n', { mode: 0o600 } );
		publishVariables( host, { LAYERS_PROVIDER_BOTH_IDENTITY: next.digest,
			LAYERS_PROVIDER_BOTH_CARGO: next.cargo ? '1' : '0', LAYERS_PROVIDER_BOTH_FORMS: next.forms ? '1' : '0',
			LAYERS_TEST_RETAINED_REVISION: String( retained.revision ),
			LAYERS_PROVIDER_BOTH_NOT_BEFORE: String( Date.now() + 61000 ) } );
	} finally { await reader.client.dispose(); }
}

transition().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message ); process.exitCode = 1;
} );
