/* eslint-env node */
'use strict';

// Independent read-only receipt after the three selected migration cases.
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { request } = require( 'playwright' );
const { maintenance, siteName } = require( '../helpers/migration-site' );
const { mediaWitness, pageWitness } = require( '../helpers/hosted-migration-witness' );

async function verify() {
	const env = process.env;
	assert.equal( env.GITHUB_ACTIONS, 'true' );
	assert.equal( env.CI, 'true' );
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert.equal( env.LAYERS_M4_MIGRATION_HOSTED, '1' );
	assert( env.RUNNER_TEMP && env.GITHUB_SHA );
	const temp = fs.realpathSync( env.RUNNER_TEMP );
	const aggregate = JSON.parse( fs.readFileSync( path.join( temp, 'layers-hosted-migration-fixtures.json' ), 'utf8' ) );
	assert.equal( aggregate.commit, env.GITHUB_SHA );
	assert( Date.now() >= aggregate.quietUntil );
	assert.deepEqual( aggregate.receipts.map( row => row.lane ).sort(), [ 'bare', 'migration', 'shown' ] );
	const results = [];
	for ( const row of aggregate.receipts ) {
		const prefix = 'LAYERS_M4_' + row.lane.toUpperCase() + '_';
		assert.equal( env[ prefix + 'SEED' ], row.receipt );
		assert.equal( path.dirname( row.receipt ), temp );
		const seed = JSON.parse( fs.readFileSync( row.receipt, 'utf8' ) );
		assert.equal( siteName( seed.base, row.lane ), row.wikiId );
		assert.equal( seed.identity, row.nativeIdentity );
		const client = await request.newContext();
		try {
			const api = async fields => {
				const response = await client.get( seed.base + '/api.php', { maxRedirects: 0,
					params: { ...fields, format: 'json', formatversion: 2 } } );
				assert( response.ok() );
				const data = await response.json();
				assert( !data.error, data.error?.code );
				return data;
			};
			const response = await client.get( seed.base + '/api.php', { maxRedirects: 0, params: {
				action: 'query', meta: 'siteinfo', siprop: 'general|extensions', format: 'json', formatversion: 2
			} } );
			assert( response.ok() );
			const site = ( await response.json() ).query;
			assert.equal( site.general.wikiid, row.wikiId );
			assert.equal( site.general.scriptpath, row.scriptpath );
			assert.equal( site.general.layerspagehistorymigrated, row.lane !== 'shown' );
			assert.equal( response.headers()[ 'x-layers-e2e-identity' ], row.nativeIdentity );
			maintenance( row.wikiId, row.nativeIdentity );
			assert.deepEqual( await mediaWitness( api, seed.base, row.lane ), seed.media );
			const current = await pageWitness( api, row.lane );
			const baseline = seed.pages;
			assert.deepEqual( current.map( page => [ page.title, page.pageId ] ),
				baseline.map( page => [ page.title, page.pageId ] ) );
			// Each starting native revision is independently re-read after the actual
			// maintenance or exact-base restore. Do not compare current data alone.
			const originals = ( await api( { action: 'query',
				revids: baseline.map( page => page.revision.revid ).join( '|' ), prop: 'revisions',
				rvslots: '*', rvprop: 'ids|timestamp|user|content' } ) ).query.pages;
			const history = new Map();
			for ( const original of originals ) {
				for ( const revision of original.revisions ) {
					history.set( revision.revid, { title: original.title, pageId: original.pageid, revision } );
				}
			}
			for ( const original of baseline ) {
				assert.deepEqual( history.get( original.revision.revid ), original );
			}
			if ( row.lane !== 'migration' ) {
				for ( const [ index, page ] of current.entries() ) {
					assert.deepEqual( page.revision.slots, baseline[ index ].revision.slots );
					if ( page.title !== 'Layers browser acceptance' ) {
						assert.deepEqual( page, baseline[ index ] );
					}
				}
			} else {
				for ( const title of [ 'CC:Plain', 'Talk:Plain' ] ) {
					assert.deepEqual( current.find( page => page.title === title ), baseline.find( page => page.title === title ) );
				}
				const slide = ( await api( { action: 'query', titles: 'Slide:Layers migration fixture slide two',
					prop: 'revisions', rvslots: '*', rvprop: 'ids|content' } ) ).query.pages[ 0 ];
				assert( slide.pageid > 0 && slide.revisions[ 0 ].slots.layers.content );
			}
			results.push( { lane: row.lane, wikiId: row.wikiId, completed: site.general.layerspagehistorymigrated,
				originalRevisions: baseline.map( page => page.revision.revid ),
				currentRevisions: current.map( page => page.revision.revid ), mediaExact: true, nativeIdentityExact: true } );
		} finally {
			await client.dispose();
		}
	}
	fs.writeFileSync( path.join( temp, 'layers-hosted-migration-readback.json' ),
		JSON.stringify( { commit: aggregate.commit, results }, null, 2 ) + '\n', { flag: 'wx', mode: 0o600 } );
}

verify().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
