/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { assertHost, identity: cliIdentity, providerPins } = require( './provision-hosted-provider-sites' );
const { hostedIdentity, apiClient, ownerWitness, mediaWitness, hash, verifyRights } = require( '../helpers/hosted-provider-site' );
const { assertRestoredReadback } = require( '../helpers/restored-provider-paint' );

const env = process.env;
const phases = [ 'native', 'rate', 'archive', 'both', 'cargoonly', 'forms-only', 'neither', 'cargo-report', 'search' ];
const laneFor = phase => [ 'forms-only', 'neither' ].includes( phase ) ? 'both' : phase === 'cargo-report' ? 'cargo' : phase;
function specs( suites ) { return suites.flatMap( suite => ( suite.specs || [] ).concat( specs( suite.suites || [] ) ) ); }
function readAttachment( item ) {
	assert.equal( typeof item.body, 'string' );
	return JSON.parse( Buffer.from( item.body, 'base64' ).toString( 'utf8' ) );
}
function passedAttachments( report ) {
	assert.deepEqual( report.errors, [] );
	assert.equal( report.stats.unexpected, 0 );
	assert.equal( report.stats.flaky, 0 );
	return specs( report.suites ).flatMap( spec => spec.tests.flatMap( test => {
		assert.equal( test.results.length, 1 );
		const result = test.results[ 0 ];
		assert.equal( result.retry, 0 );
		assert.deepEqual( result.errors, [] );
		if ( result.status === 'skipped' ) { return []; }
		assert.equal( result.status, 'passed' );
		assert.equal( test.expectedStatus, 'passed' );
		return result.attachments.filter( item => /^(hosted-field|cargo|search)-readback$/.test( item.name ) ).map( readAttachment );
	} ) );
}

/** Match the valid native Cargo field alias used by the selected reporting fixture. */
function emptyCargoReportQueries( batch ) {
	assert( typeof batch === 'string' && /^[a-f0-9]{12}$/.test( batch ), 'Expected exact synthetic Cargo report batch' );
	return [
		{ action: 'cargoquery', tables: 'Layers_cargo_acceptance_hold_' + batch, fields: '_pageID=owner,surface_id' },
		{ action: 'cargoquery', tables: 'Layers_cargo_layer_rows_acceptance_hold_' + batch, fields: '_pageID=owner,layer' }
	];
}

async function verify() {
	const host = assertHost();
	const fixture = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-hosted-provider-fixtures.json' ), 'utf8' ) );
	const retained = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-provider-retained.json' ), 'utf8' ) );
	const restored = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-provider-restored-readback.json' ), 'utf8' ) );
	assert.equal( fixture.commit, env.GITHUB_SHA );
	assert.equal( retained.commit, env.GITHUB_SHA );
	assert.equal( restored.commit, env.GITHUB_SHA );
	assert.equal( fixture.core, env.LAYERS_E2E_CORE );
	assert.equal( fixture.parser, env.LAYERS_E2E_PARSER );
	assert.deepEqual( fixture.providers, host.providers );
	assert.equal( fixture.providers.Cargo.commit, providerPins[ env.LAYERS_E2E_CORE ].Cargo[ 1 ] );
	assert.deepEqual( retained.transitions.map( move => move.action ), [ 'forms-only', 'neither', 'restore' ] );
	assert( retained.transitions.every( move => move.sameNativeRevisionAndMedia ) );
	assert.equal( restored.revision, retained.revision );
	assert.equal( restored.owner, retained.owner );
	assert.equal( restored.exactSameOwnerAndMedia, true );
	assert.deepEqual( restored.readbacks.map( item => item.phase ), [ 'first', 'repeat', 'fresh' ] );
	assertRestoredReadback( restored, retained );
	const sites = new Map( fixture.sites.map( site => [ site.lane, site ] ) );
	assert.equal( sites.size, 7 );
	const final = [], uniqueOwners = new Set(), checkedSites = new Set();
	for ( const phase of phases ) {
		const report = fs.readFileSync( path.join( host.workspace, 'playwright-json/provider-' + phase + '.json' ) );
		const witnesses = passedAttachments( JSON.parse( report ) );
		const lane = laneFor( phase ), site = sites.get( lane );
		const identity = lane === 'both' ? retained.transitions[ 2 ].after : site;
		if ( !checkedSites.has( lane ) ) {
			assert.equal( cliIdentity( host, site ), identity.digest );
			checkedSites.add( lane );
		}
		const session = await apiClient( site.base );
		try {
			await hostedIdentity( session.client, site.base, lane, identity );
			for ( const evidence of witnesses ) {
				if ( evidence.exactNativeSlots ) {
					assert.equal( evidence.identity.name, site.name );
					const expectedDigest = phase === 'forms-only' ? retained.transitions[ 0 ].after.digest : site.digest;
					assert.equal( evidence.identity.digest, expectedDigest );
					assert.match( evidence.owner, /^LayersM44[a-f0-9]{12} SOP$/ );
					const key = lane + ':' + evidence.owner;
					assert( !uniqueOwners.has( key ) ); uniqueOwners.add( key );
					const actual = await ownerWitness( session.api, evidence.owner );
					assert.equal( actual.pageId, evidence.pageId );
					assert.equal( actual.latest.revid, evidence.finalRevision );
					assert.deepEqual( actual.revisions, evidence.revisionChain );
					for ( const file of evidence.media ) { assert.deepEqual( await mediaWitness( session.api, site.base, file.filename ), file ); }
					final.push( { phase, reportSha256: hash( report ), evidence } );
				} else {
					assert( [ 'cargo', 'search' ].includes( lane ) && evidence.exactSlots );
					const original = Object.values( site.owners ).find( item => item.title.replace( / /g, '_' ) === evidence.title.replace( / /g, '_' ) );
					assert( original );
					const actual = await ownerWitness( session.api, evidence.title );
					assert.equal( actual.pageId, evidence.pageId );
					assert.equal( actual.pageId, original.pageId );
					assert.deepEqual( actual.latest.slots, original.latest.slots );
					const chain = actual.revisions.map( item => item.revid ).reverse();
					assert.deepEqual( chain.slice( chain.indexOf( original.latest.revid ) ), evidence.revisions );
					for ( const file of site.media ) { assert.deepEqual( await mediaWitness( session.api, site.base, file.filename ), file ); }
					final.push( { phase, reportSha256: hash( report ), evidence } );
				}
			}
			if ( lane === 'cargo' ) {
				const username = env.LAYERS_CARGO_ACCEPTANCE_USER;
				verifyRights( await session.login( username, env.LAYERS_CARGO_ACCEPTANCE_PASSWORD ),
					[ 'runcargoqueries', 'recreatecargodata' ], [ 'layers-admin', 'noratelimit', 'deleterevision' ] );
				const batch = JSON.parse( env.LAYERS_CARGO_ACCEPTANCE ).batch;
				for ( const query of emptyCargoReportQueries( batch ) ) {
					assert.deepEqual( ( await session.api( query ) ).cargoquery, [] );
				}
			}
		} finally { await session.client.dispose(); }
	}
	assert.equal( uniqueOwners.size, 18, 'Every newly created field owner must have a proved independent readback' );
	assert.equal( final.length, 21, 'Add the two Cargo and one search exact baseline cleanup receipts' );
	fs.writeFileSync( path.join( host.temp, 'layers-hosted-provider-readback.json' ), JSON.stringify( {
		commit: env.GITHUB_SHA, core: fixture.core, parser: fixture.parser, providers: fixture.providers,
		fieldOwners: uniqueOwners.size, reportOwners: final.length - uniqueOwners.size, restored, final
	}, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
}

module.exports = { emptyCargoReportQueries };
if ( require.main === module ) {
	verify().catch( error => {
		// eslint-disable-next-line no-console
		console.error( error.message ); process.exitCode = 1;
	} );
}
