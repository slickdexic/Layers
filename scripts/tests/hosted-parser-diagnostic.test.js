/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { test } = require( 'node:test' );
const { readonlyParserDiagnostic } = require( '../../tests/e2e/seed-page-owned-fixture' );

async function runDiagnostic( failParse ) {
	const directory = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-parser-diagnostic-' ) );
	const config = { temp: directory, commit: 'a'.repeat( 40 ), run: '123', attempt: '1' };
	const runtime = path.join( directory, 'layers-e2e-runtime.txt' );
	const receipt = path.join( directory, 'layers-e2e-parser-diagnostic.json' );
	const calls = [];
	try {
		fs.writeFileSync( runtime, 'event_commit=' + config.commit + '\nhosted_fpm_version=8.3.6\n' );
		const get = async fields => {
			calls.push( fields.action );
			if ( fields.action === 'parse' ) {
				assert( fields.text.includes( '{{#Slide:Welcome Slide}}' ) );
				if ( failParse ) {
					throw new Error( 'Synthetic transport failure' );
				}
				return { parse: { text: '<div></div>' } };
			}
			assert.equal( fields.titles, 'Layers_hosted_parser_diagnostic_123_1' );
			return { query: { pages: [ { missing: true, title: 'Layers hosted parser diagnostic 123 1' } ] } };
		};
		if ( failParse ) {
			await assert.rejects( readonlyParserDiagnostic( get, config, {} ), /did not pass/ );
		} else {
			await readonlyParserDiagnostic( get, config, {} );
		}
		assert.deepEqual( calls, [ 'query', 'parse', 'query' ] );
		const proof = JSON.parse( fs.readFileSync( receipt, 'utf8' ) );
		assert.equal( proof.probeMissingBefore, true );
		assert.equal( proof.probeMissingAfter, true );
		assert.equal( proof.parseSucceeded, !failParse );
		assert.equal( proof.parseTransportFailed, failParse );
		assert.equal( typeof proof.htmlSha256 === 'string', !failParse );
	} finally {
		if ( fs.existsSync( receipt ) ) {
			fs.unlinkSync( receipt );
		}
		fs.unlinkSync( runtime );
		fs.rmdirSync( directory );
	}
}

test( 'native synthetic parser diagnostic reads an absent title before and after parsing', async () => {
	await runDiagnostic( false );
} );

test( 'native transport failure stays failed with one read-only parse and an exact post-failure absence check', async () => {
	await runDiagnostic( true );
} );
