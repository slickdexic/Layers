/* eslint-env node */
'use strict';

/** Independent readback after synthetic reader suites; never mutates the wiki. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { MigrationFixtureSeeder } = require( './seed-migration-fixtures' );
const { lanes, hostedReceipt, authenticatedActor, ownerWitness,
	mediaWitness, namedWitness, emptySlideInventory } = require( '../helpers/hosted-reader-site' );

async function revisionChain( api, baseline, current, actor, expectedSuccess, lane ) {
	assert.equal( current.pageId, baseline.pageId );
	assert.deepEqual( current.revision.slots, baseline.revision.slots );
	if ( baseline.title === 'Layers_browser_acceptance_isolation' ) {
		assert.deepEqual( current, baseline );
		return [];
	}
	if ( current.revision.revid === baseline.revision.revid ) {
		assert( !expectedSuccess, 'Successful journey must have actual saved-state changes' );
		return [];
	}
	const result = ( await api( { action: 'query', titles: baseline.title, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|user|userid|content|comment', rvstartid: current.revision.revid,
		rvendid: baseline.revision.revid, rvdir: 'older', rvlimit: 50, formatversion: 2 } ) );
	assert( !result.continue );
	const page = result.query.pages[ 0 ];
	assert.equal( page.pageid, baseline.pageId );
	const revisions = page.revisions;
	assert.equal( revisions[ 0 ].revid, current.revision.revid );
	assert.equal( revisions.at( -1 ).revid, baseline.revision.revid );
	assert.deepEqual( revisions.at( -1 ).slots, baseline.revision.slots );
	for ( let i = 0; i < revisions.length - 1; i++ ) {
		assert.equal( revisions[ i ].parentid, revisions[ i + 1 ].revid );
		assert.equal( revisions[ i ].user, actor.name );
		assert.equal( revisions[ i ].userid, actor.id );
	}
	if ( lane === 'scoped' ) {
		assert.equal( revisions[ 0 ].comment, 'J112C2 cleanup: restore exact dedicated baseline' );
	} else if ( expectedSuccess ) {
		assert.equal( revisions.length, 4 );
		assert.deepEqual( revisions.slice( 0, -1 ).map( rev => rev.comment ), [
			'J84 cleanup: restore automated owner baseline state',
			'J84 setup: Revision B with changed slide fill',
			'J84 setup: Revision A with slide, photo, and shared slide'
		] );
		assert.notDeepEqual( revisions[ 1 ].slots.layers, revisions[ 2 ].slots.layers );
	} else {
		assert.match( revisions[ 0 ].comment, /^J84 cleanup: restore automated owner/ );
	}
	return revisions.map( revision => ( { revid: revision.revid, parentid: revision.parentid } ) );
}

async function verify() {
	const [ lane, outcome ] = process.argv.slice( 2 );
	assert( Object.hasOwn( lanes, lane ) );
	assert( [ 'passed', 'failed' ].includes( outcome ) );
	const prefix = lanes[ lane ].prefix;
	const base = process.env[ prefix + 'SERVER' ];
	const receipt = await hostedReceipt( lane, base, process.env[ prefix + 'SEED' ] );
	const session = new MigrationFixtureSeeder( base, process.env[ prefix + 'USERNAME' ], process.env[ prefix + 'PASSWORD' ] );
	assert.equal( session.username, receipt.actor.name );
	await session.login();
	const api = data => session.api( data );
	const actor = await authenticatedActor( api, receipt.actor.name, receipt.actor.id );
	assert.deepEqual( actor, receipt.actor );
	const result = { lane, outcome, commit: process.env.GITHUB_SHA, identity: receipt.identity, owners: [], media: [] };
	for ( const media of receipt.media ) {
		const current = await mediaWitness( api, base, media.filename );
		assert.deepEqual( current, media );
		result.media.push( { filename: media.filename, pageId: media.pageId, sha256: media.sha256 } );
	}
	if ( lane === 'named' ) {
		assert.deepEqual( await namedWitness( api ), receipt.named );
		result.named = receipt.named.inventory.map( entry => entry.name );
	}
	for ( const owner of receipt.owners ) {
		const current = await ownerWitness( api, owner.title );
		const chain = await revisionChain( api, owner, current, actor, outcome === 'passed', lane );
		result.owners.push( { title: owner.title, pageId: owner.pageId, baseline: owner.revision.revid,
			head: current.revision.revid, chain } );
	}
	assert.deepEqual( await emptySlideInventory( api ), receipt.slides );
	result.exactReadback = true;
	const output = path.join( fs.realpathSync( process.env.RUNNER_TEMP ), path.basename( process.env[ prefix + 'SEED' ] )
		.replace( '-reader-seed.json', '-reader-readback.json' ) );
	fs.writeFileSync( output, JSON.stringify( result, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
}

verify().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
