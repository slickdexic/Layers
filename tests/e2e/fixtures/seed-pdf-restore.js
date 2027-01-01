/* eslint-env node */
/* global BigInt */
'use strict';

/** HIST-1/2/6/7, TYPES-2, OPS-3/4. Seed a fresh PDF-only CI acceptance owner. */
const assert = require( 'node:assert/strict' );
const { createHash } = require( 'node:crypto' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { request } = require( '@playwright/test' );
const { generateMultipagePdf } = require( './seed-migration-fixtures' );

async function seed() {
	const env = process.env;
	const { MW_SERVER: base, MW_USERNAME: actor, MW_PASSWORD: password,
		LAYERS_PDF_RESTORE_OWNER: owner, LAYERS_PDF_RESTORE_SEED: receipt } = env;
	assert.equal( env.GITHUB_ACTIONS, 'true' );
	assert.equal( env.CI, 'true' );
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert.equal( base, 'http://localhost:8080' );
	assert( actor && password && env.RUNNER_TEMP && receipt, 'Explicit hosted fixture settings required' );
	assert.match( env.GITHUB_RUN_ID, /^\d+$/ );
	assert.match( env.GITHUB_RUN_ATTEMPT, /^\d+$/ );
	const suffix = env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT;
	assert.equal( owner, 'Layers_pdf_restore_acceptance_' + suffix );
	assert.equal( path.dirname( path.resolve( receipt ) ), fs.realpathSync( env.RUNNER_TEMP ) );
	assert.equal( path.basename( receipt ), 'layers-pdf-restore.json' );
	assert( !fs.existsSync( receipt ), 'Use an unused fixture receipt' );
	const filename = 'LayersPdfRestore_' + suffix + '.pdf';
	const fileTitle = 'File:' + filename;
	const label = 'RestorePDF';
	const main = 'Dedicated PDF history restore acceptance fixture.\n\n' +
		'[[File:' + filename + '|thumb|page=1|layerset=name:' + label + ']]';
	const pdf = generateMultipagePdf( [
		{ width: 200, height: 100, label: 'Page one' },
		{ width: 100, height: 200, label: 'Page two' }
	] );
	const sha1 = createHash( 'sha1' ).update( pdf ).digest( 'hex' );
	const fileSha256 = createHash( 'sha256' ).update( pdf ).digest( 'hex' );
	const client = await request.newContext();
	const api = async ( fields, post = false, multipart = false ) => {
		const data = { ...fields, format: 'json', formatversion: 2 };
		const response = post ? await client.post( base + '/api.php', {
			maxRedirects: 0, ...( multipart ? { multipart: data } : { form: data } )
		} ) : await client.get( base + '/api.php', { maxRedirects: 0, params: data } );
		assert( response.ok(), 'Synthetic wiki API request failed or redirected' );
		const result = await response.json();
		assert( !result.error, result.error?.code );
		return result;
	};
	try {
		const site = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general|extensions' } ) ).query;
		assert.equal( site.general.sitename, 'Layers Test Wiki' );
		assert.equal( site.general.wikiid, 'mediawiki' );
		assert.equal( site.general.scriptpath, '' );
		assert.equal( site.general.generator, 'MediaWiki 1.44.3' );
		assert.equal( site.general.layerspagehistorymigrated, true );
		for ( const name of [ 'Layers', 'PDF Handler' ] ) {
			assert( site.extensions.some( extension => extension.name === name ), name + ' is required' );
		}
		const loginToken = ( await api( { action: 'query', meta: 'tokens', type: 'login' } ) ).query.tokens.logintoken;
		const login = await api( { action: 'login', lgname: actor, lgpassword: password, lgtoken: loginToken }, true );
		assert.equal( login.login.result, 'Success' );
		const user = ( await api( { action: 'query', meta: 'userinfo' } ) ).query.userinfo;
		assert( user.id > 0 && user.name === actor, 'Exact hosted seed actor required' );
		const csrf = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
		const initial = ( await api( { action: 'query', titles: owner + '|' + fileTitle } ) ).query.pages;
		assert( initial.length === 2 && initial.every( page => page.missing ), 'Require a fresh synthetic owner and file' );
		const upload = await api( { action: 'upload', filename, token: csrf,
			comment: 'Disposable synthetic PDF history fixture', ignorewarnings: 1,
			file: { name: filename, mimeType: 'application/pdf', buffer: pdf } }, true, true );
		assert.equal( upload.upload.result, 'Success' );
		const media = ( await api( { action: 'query', titles: fileTitle, prop: 'imageinfo',
			iiprop: 'timestamp|sha1|size|mime', iilimit: 2 } ) ).query.pages[ 0 ];
		assert.equal( media.imagerepository, 'local' );
		assert.equal( media.imageinfo.length, 1 );
		const info = media.imageinfo[ 0 ];
		assert.equal( info.mime, 'application/pdf' );
		assert.equal( info.sha1, sha1 );
		assert.equal( info.size, pdf.length );
		assert.equal( info.pagecount, 2 );
		assert.equal( info.width, 416 );
		assert.equal( info.height, 208 );
		const pin = { repository: 'local', fileTitle, timestamp: info.timestamp.replace( /\D/g, '' ),
			sha1: BigInt( '0x' + sha1 ).toString( 36 ).padStart( 31, '0' ), page: 1 };
		const background = { backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 };
		const snapshot = { schemaVersion: 1, surfaces: [
			{
				id: 'restore-pdf-first', kind: 'pdf', label, source: pin,
				canvas: { width: info.width, height: info.height, ...background },
				layers: [ { id: 'restore-red', type: 'rectangle', x: 20, y: 20, width: 100, height: 60,
					fill: '#ff0000' } ], readingOrder: [ 'restore-red' ]
			},
			{
				id: 'presentation', kind: 'slide', label: 'Welcome Slide',
				canvas: { width: 800, height: 600, ...background },
				layers: [ { id: 'title', type: 'text', text: 'Unrelated slide work', x: 40, y: 60,
					fontSize: 20, fill: '#000000' } ]
			}
		] };
		const { edit } = await api( { action: 'edit', title: owner, text: main, summary: 'Seed PDF restore owner',
			createonly: 1, token: csrf }, true );
		assert.equal( edit.result, 'Success' );
		const { layerspublish } = await api( { action: 'layerspublish', owner, pageid: edit.pageid,
			baserevid: edit.newrevid, data: JSON.stringify( snapshot ), summary: 'Seed PDF restore snapshot',
			token: csrf }, true );
		assert.equal( layerspublish.result, 'Success' );
		const read = ( await api( { action: 'query', titles: owner, prop: 'revisions',
			rvslots: '*', rvprop: 'ids|content|user' } ) ).query.pages[ 0 ];
		const saved = read.revisions[ 0 ];
		assert.equal( read.pageid, edit.pageid );
		assert.equal( saved.revid, layerspublish.revid );
		assert.equal( saved.parentid, edit.newrevid );
		assert.equal( saved.user, actor );
		assert.equal( saved.slots.main.content, main );
		assert.deepEqual( JSON.parse( saved.slots.layers.content ), snapshot );
		const published = await api( { action: 'layersread', owner, revid: saved.revid } );
		assert.deepEqual( published.layersread.snapshot, snapshot );
		const parsed = await api( { action: 'parse', oldid: saved.revid, prop: 'text' } );
		assert( parsed.parse.text.includes( 'data-layers-binding="v1:' + read.pageid + ':restore-pdf-first"' ),
			'Native PDF markup must bind the exact saved owner surface' );
		fs.writeFileSync( receipt, JSON.stringify( {
			base, wikiId: site.general.wikiid, owner, pageId: read.pageid, revision: saved.revid,
			actor, main, snapshot, media: { title: fileTitle, pageId: media.pageid, pin, sha256: fileSha256, info }
		}, null, 2 ) + '\n', { mode: 0o600, flag: 'wx' } );
	} finally {
		await client.dispose();
	}
}

seed().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
