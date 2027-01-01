/* eslint-env node */
/**
 * HIST-4/8, SEARCH. Create one private receipt on one empty throwaway wiki.
 * Include migration-identity.php in that wiki's temporary settings first.
 * Usage: node tests/e2e/fixtures/seed-migration-sites.js shown|bare|migration http://localhost:8080/<wikiid>
 */
const assert = require( 'node:assert/strict' );
const fs = require( 'fs' );
const { chromium } = require( 'playwright' );
const { MigrationFixtureSeeder } = require( './seed-migration-fixtures' );
const { maintenance, siteName } = require( '../helpers/migration-site' );
const { mediaWitness, pageWitness } = require( '../helpers/hosted-migration-witness' );

async function uploadImages( seeder, bare ) {
	const files = bare ? [ 'B010.jpg', 'FT-Image-149-000001.jpg', 'FT-Image-149-000002.jpg', 'FT-Image-149-000003.jpg' ] :
		[ 'Shown.png' ];
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const mime = bare ? 'image/jpeg' : 'image/png';
		for ( const [ index, file ] of files.entries() ) {
			const data = await page.evaluate( ( [ i, type ] ) => {
				const canvas = document.createElement( 'canvas' );
				canvas.width = 800;
				canvas.height = 600;
				const ctx = canvas.getContext( '2d' );
				ctx.fillStyle = [ '#e9f8f9', '#ffeedd', '#eeffdd', '#ddeeff' ][ i ];
				ctx.fillRect( 0, 0, 800, 600 );
				return canvas.toDataURL( type ).split( ',' )[ 1 ];
			}, [ index, mime ] );
			await seeder.uploadFile( file, Buffer.from( data, 'base64' ), mime, 'Synthetic Layers browser qualification' );
			if ( index === 1 || index === 2 ) {
				await seeder.saveLayerSet( file, 'Witness', 1, [ { id: 'legacy' + index, type: 'text',
					text: 'Legacy witness ' + index, x: 45, y: 50, fontSize: 35, color: '#000000' } ] );
			}
		}
	} finally {
		await browser.close();
	}
	if ( bare ) {
		const controls = files.slice( 1 ).map( ( file, i ) =>
			'[[File:' + file + '|300px' + ( i === 2 ? '' : '|layerset=Witness' ) + ']]' ).join( '\n' );
		await seeder.editPage( 'DeleteMe006', controls, 'Synthetic file controls' );
	}
}

async function seed() {
	const [ lane, base ] = process.argv.slice( 2 );
	const { LAYERS_E2E_DISPOSABLE, LAYERS_SEED_USERNAME: username, LAYERS_SEED_PASSWORD: password } = process.env;
	assert.equal( LAYERS_E2E_DISPOSABLE, '1' );
	const name = siteName( base, lane );
	const receipt = process.env[ 'LAYERS_M4_' + lane.toUpperCase() + '_SEED' ];
	assert( receipt && !fs.existsSync( receipt ) && username && password );
	const status = async () => {
		const response = await fetch( base + '/api.php?action=query&meta=siteinfo&siprop=general|extensions&format=json&formatversion=2',
			{ redirect: 'error' } );
		assert( response.ok );
		const { general, extensions } = ( await response.json() ).query;
		assert.equal( general.wikiid, name );
		assert.equal( general.scriptpath, '/' + name );
		assert( extensions.some( ext => ext.name === 'Layers' ) );
		assert( !extensions.some( ext => ext.name === 'Cargo' ) );
		return { migrated: general.layerspagehistorymigrated, digest: response.headers.get( 'x-layers-e2e-identity' ) };
	};
	const before = await status();
	assert.equal( before.migrated, false );
	const runMigration = maintenance( name, before.digest );
	const seeder = new MigrationFixtureSeeder( base, username, password );
	await seeder.login();
	const namespaces = [ 0, 4, 6, 10 ];
	if ( lane === 'migration' ) {
		const info = await seeder.api( { action: 'query', meta: 'siteinfo', siprop: 'namespaces', formatversion: 2 } );
		assert.equal( info.query.namespaces[ 3000 ].name, 'CC' );
		namespaces.push( 1, 3000 );
	}
	for ( const apnamespace of namespaces ) {
		const pages = await seeder.api( { action: 'query', list: 'allpages', apnamespace } );
		assert( pages.query.allpages.every( page => page.ns === 0 && page.title === 'Main Page' ),
			'Require a new disposable wiki' );
	}
	const config = { base, identity: before.digest };
	if ( lane === 'migration' ) {
		await seeder.seed();
		for ( const [ title, text ] of Object.entries( {
			'CC:Steps': '{{Layers migration fixture frame}}',
			'CC:Direct': '[[File:Layers migration fixture A.png|thumb|layerset=anatomy]]',
			'CC:Plain': '[[File:Layers migration fixture A.png|thumb]]',
			'Talk:Plain': 'Unrelated page'
		} ) ) {
			await seeder.editPage( title, text, 'Preflight fixture' );
		}
	} else {
		const owner = 'Layers_browser_acceptance';
		const edit = await seeder.editPage( owner, 'Dedicated automated Layers history acceptance page.', 'Seed baseline' );
		const snapshot = { schemaVersion: 1, surfaces: [ {
			id: 'presentation', kind: 'slide', label: 'Welcome Slide',
			canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
			layers: [ { id: 'title', type: 'text', text: 'History acceptance',
				x: 40, y: 60, fontSize: 20, color: '#000000', visible: true } ]
		} ] };
		const revision = await seeder.publishDrawing( owner, edit.pageid, edit.newrevid, snapshot, 'Seed baseline layer set' );
		Object.assign( config, { owner, pageId: edit.pageid, revision, snapshot } );
		await uploadImages( seeder, lane === 'bare' );
		if ( lane === 'bare' ) {
			assert.match( runMigration( null, true ), /Migration recorded as complete/ );
		}
	}
	const after = await status();
	assert.equal( after.migrated, lane === 'bare' );
	assert.equal( after.digest, before.digest );
	if ( process.env.LAYERS_M4_MIGRATION_HOSTED === '1' ) {
		const api = fields => seeder.api( fields );
		config.media = await mediaWitness( api, base, lane );
		config.pages = await pageWitness( api, lane );
	}
	fs.writeFileSync( receipt, JSON.stringify( config, null, 2 ) + '\n', { mode: 0o600, flag: 'wx' } );
}

seed().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
