/* eslint-env node */
/**
 * TYPES-2/4, HIST-8. Make the three synthetic search and gallery uploads offline.
 * Run node tests/e2e/fixtures/generate-search-media.js <new-directory>.
 * Upload the files under their original names to the disposable search site
 * before running seed-report-fixtures.js search. No wiki requests are made here.
 */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'fs' );
const path = require( 'path' );
const { chromium } = require( 'playwright' );
const { generateMultipagePdf } = require( './seed-migration-fixtures' );

async function generate() {
	const dir = process.argv[ 2 ];
	assert( dir && !fs.existsSync( dir ), 'Choose a new output directory' );
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const jpeg = async color => Buffer.from( await page.evaluate( fill => {
			const canvas = document.createElement( 'canvas' );
			canvas.width = 800;
			canvas.height = 600;
			const g = canvas.getContext( '2d' );
			g.fillStyle = fill;
			g.fillRect( 0, 0, canvas.width, canvas.height );
			return canvas.toDataURL( 'image/jpeg' ).split( ',' )[ 1 ];
		}, color ), 'base64' );
		// At the fixture's 150 dpi the PDF page renders as 800 × 600 pixels.
		const pdf = generateMultipagePdf( [ 'One', 'Two', 'Three' ].map( label => ( {
			width: 384, height: 288, label
		} ) ) );
		const photo = await jpeg( '#eee' );
		const control = await jpeg( '#ddf' );
		assert( !photo.equals( control ) );
		fs.mkdirSync( dir );
		const save = ( name, data ) => fs.writeFileSync( path.join( dir, name ), data, { flag: 'wx' } );
		save( 'Layers migration fixture B.pdf', pdf );
		save( 'B010.jpg', photo );
		save( 'B020.jpg', control );
	} finally {
		await browser.close();
	}
}

generate().catch( error => {
	// eslint-disable-next-line no-console
	console.error( error.message );
	process.exitCode = 1;
} );
