/* eslint-env node */
'use strict';

/** Independent readback of every synthetic owner, media version and role. */
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { hostedMode, rolePrefix, hostedIdentity, apiClient, verifyRights, fileWitness, historyOwnerEntries,
	ownerWitness, sharedInventory } = require( '../helpers/hosted-history-site' );

const env = process.env;

function actorPrefix( lane, key ) {
	return lane === 'migrated' && key === 'tools' ? 'LAYERS_HISTORY_TOOLS_' :
		lane === 'migrated' && key === 'move' ? 'LAYERS_HISTORY_MOVE_' : rolePrefix( lane );
}

async function readOriginal( api, owner ) {
	const record = ( await api( { action: 'query', revids: owner.revision.revid, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|timestamp|user|content' } ) ).query.pages[ 0 ];
	assert.equal( record.pageid, owner.pageId );
	assert.deepEqual( record.revisions[ 0 ], owner.revision );
}

async function checkChain( api, owner, latest, actor ) {
	if ( latest.revision.revid === owner.revision.revid ) {
		assert.deepEqual( latest, owner );
		return [ owner.revision.revid ];
	}
	const result = await api( { action: 'query', titles: owner.title, prop: 'revisions',
		rvslots: '*', rvprop: 'ids|timestamp|user|content', rvstartid: latest.revision.revid,
		rvendid: owner.revision.revid, rvlimit: 50 } );
	assert( !result.continue, 'A longer owner history requires independent pagination' );
	const page = result.query.pages[ 0 ], chain = page.revisions;
	assert.equal( page.pageid, owner.pageId );
	assert.deepEqual( chain[ 0 ], latest.revision );
	assert.deepEqual( chain.at( -1 ), owner.revision );
	for ( let index = 0; index < chain.length - 1; index++ ) {
		assert.equal( chain[ index ].user, actor );
		assert.equal( chain[ index ].parentid, chain[ index + 1 ].revid );
	}
	return chain.map( revision => revision.revid );
}

async function probeControls( api, owner ) {
	const result = await api( { action: 'query', titles: owner.title + '_content|Project:' + owner.title + '_content',
		prop: 'revisions', rvslots: '*', rvprop: 'ids|content' } );
	const main = result.query.pages.find( page => page.ns === 0 );
	const project = result.query.pages.find( page => page.ns === 4 );
	assert( main.pageid > 0 && project.pageid > 0 );
	assert.equal( main.revisions[ 0 ].slots.main.content, '{{#Slide:D2 slide}}' );
	const saved = JSON.parse( main.revisions[ 0 ].slots.layers.content ).surfaces[ 0 ];
	assert.equal( saved.kind, 'slide' );
	assert.equal( saved.label, 'D2 slide' );
	assert.equal( saved.layers[ 0 ].type, 'rectangle' );
	assert.equal( project.revisions[ 0 ].slots.main.content, '{{#Slide:D2 slide}}' );
	assert( !project.revisions[ 0 ].slots.layers );
	return [ main.pageid, project.pageid ];
}

async function verifyRoles( fixture ) {
	const results = [];
	for ( const account of fixture.accounts ) {
		const prefix = fixture.lane === 'migrated' ?
			[ 'LAYERS_HISTORY_', 'LAYERS_HISTORY_TOOLS_', 'LAYERS_HISTORY_LIMITED_', 'LAYERS_HISTORY_MOVE_' ]
				.find( candidate => env[ candidate + 'USERNAME' ] === account.name ) : rolePrefix( fixture.lane );
		assert( prefix && env[ prefix + 'USERNAME' ] === account.name && env[ prefix + 'PASSWORD' ] );
		const session = await apiClient( fixture.server );
		try {
			const user = await session.login( account.name, env[ prefix + 'PASSWORD' ] );
			verifyRights( user, account.required, account.denied );
			// Native implicit groups such as autoconfirmed may change as the
			// ordinary editor performs legitimate edits. Explicit fixture groups
			// and the tested permission boundary must stay exact.
			assert.deepEqual( user.groups.filter( group => group.startsWith( 'layers-fixture-' ) ).sort(),
				account.requestedGroups.slice().sort() );
			if ( prefix === 'LAYERS_HISTORY_TOOLS_' ) {
				const watched = await session.api( { action: 'query', prop: 'info', inprop: 'watched',
					titles: fixture.owners.tools.title } );
				assert( !watched.query.pages[ 0 ].watched );
			}
			results.push( { name: account.name, groups: user.groups, rights: user.rights } );
		} finally {
			await session.client.dispose();
		}
	}
	return results;
}

async function verify() {
	assert( hostedMode() );
	assert( env.RUNNER_TEMP && env.GITHUB_SHA );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const initial = JSON.parse( fs.readFileSync( path.join( temp, 'layers-hosted-history-copy-fixtures.json' ), 'utf8' ) );
	assert.equal( initial.commit, env.GITHUB_SHA );
	assert( Date.now() >= initial.quietUntil );
	assert.deepEqual( initial.fixtures.map( fixture => fixture.lane ).sort(), [ 'copy', 'migrated', 'shared' ] );
	const results = [];
	for ( const fixture of initial.fixtures ) {
		const prefix = rolePrefix( fixture.lane );
		assert.equal( fixture.receipt, env[ prefix + 'SEED' ] );
		assert.equal( path.dirname( fixture.receipt ), temp );
		assert.equal( fixture.server, env[ prefix + 'SERVER' ] );
		assert.equal( fixture.nativeIdentity, env[ prefix + 'IDENTITY' ] );
		const known = JSON.parse( fs.readFileSync( fixture.receipt, 'utf8' ) );
		const entries = historyOwnerEntries( fixture.lane, known );
		assert.deepEqual( Object.keys( fixture.owners ).sort(), entries.map( ( [ key ] ) => key ).sort() );
		const session = await apiClient( fixture.server );
		const receipts = {}, auxiliary = {};
		try {
			await hostedIdentity( session.client, fixture.server, fixture.lane, fixture.lane !== 'shared' );
			for ( const media of fixture.media ) {
				assert.deepEqual( await fileWitness( session.api, fixture.server, media.filename ), media );
			}
			if ( fixture.lane === 'shared' ) {
				assert.deepEqual( await sharedInventory( session.api ), fixture.shared );
			}
			for ( const [ key, original ] of Object.entries( fixture.owners ) ) {
				assert.equal( known[ key ].pageId, original.pageId );
				assert.equal( known[ key ].revid, original.revision.revid );
				assert.equal( known[ key ].title, original.title );
				await readOriginal( session.api, original );
				const current = await ownerWitness( session.api, original.title );
				assert.equal( original.pageId, current.pageId );
				assert.deepEqual( current.revision.slots, original.revision.slots );
				const immutable = key === 'witness' || key === 'draft' ||
					( fixture.lane === 'copy' && [ 'slide', 'image' ].includes( key ) );
				if ( immutable ) {
					assert.deepEqual( current, original );
				}
				const actor = env[ actorPrefix( fixture.lane, key ) + 'USERNAME' ];
				const chain = await checkChain( session.api, original, current, actor );
				if ( fixture.lane === 'shared' && [ 'journey', 'isolation' ].includes( key ) ) {
					assert.equal( chain.length, key === 'journey' ? 11 : 3 );
				}
				receipts[ key ] = { pageId: original.pageId, revisions: chain, exactSlots: true };
			}
			if ( fixture.lane === 'migrated' ) {
				auxiliary.namespaceProbes = await probeControls( session.api, fixture.owners.default );
				const moved = await session.api( { action: 'query', titles: fixture.owners.move.title + '_moved' } );
				assert( moved.query.pages[ 0 ].missing );
				auxiliary.moveReturned = true;
			}
		} finally {
			await session.client.dispose();
		}
		const accounts = await verifyRoles( fixture );
		results.push( { lane: fixture.lane, wikiId: fixture.name, exactNativeIdentity: true, mediaExact: true,
			rolesExact: accounts, owners: receipts, auxiliary } );
	}
	fs.writeFileSync( path.join( temp, 'layers-hosted-history-copy-readback.json' ),
		JSON.stringify( { commit: initial.commit, results }, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
}

verify().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
