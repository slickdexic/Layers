/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { cargoCacheSite } = require( '../../tests/e2e/fixtures/hosted-cargo-cache-guard' );

const name = 'layers_m44_cargoonly_12345_1_abcdef123456';
const base = 'http://localhost:8080/' + name;
const digest = 'a'.repeat( 64 );
const commit = 'b'.repeat( 40 );
const env = { CI: 'true', GITHUB_ACTIONS: 'true', LAYERS_E2E_DISPOSABLE: '1', LAYERS_PROVIDER_HOSTED: '1',
	MW_SERVER: 'http://localhost:8080', GITHUB_SHA: commit, GITHUB_RUN_ID: '12345', GITHUB_RUN_ATTEMPT: '1',
	LAYERS_CARGO_CACHE_SELECTED_OUTCOME: 'failure', LAYERS_CARGO_CACHE_READBACK_OUTCOME: 'failure',
	LAYERS_E2E_CORE: '1.44.3', LAYERS_E2E_PARSER: 'legacy', LAYERS_PROVIDER_CARGOONLY_SERVER: base,
	LAYERS_PROVIDER_CARGOONLY_IDENTITY: digest, LAYERS_PROVIDER_CARGOONLY_CARGO: '1', LAYERS_PROVIDER_CARGOONLY_FORMS: '0',
	LAYERS_PROVIDER_CARGOONLY_USER: 'Provider Test Editor' };
const site = { lane: 'cargoonly', name, base, root: '/tmp/' + name, conf: '/tmp/' + name + '/LocalSettings.php',
	digest, cargo: true, forms: false, accounts: [ { name: 'Provider Test Editor' } ] };
const fixture = { commit, core: '1.44.3', parser: 'legacy', sites: [ site ] };

test( 'admits only the event-bound pre-provisioned Cargo-only site', () => {
	assert.equal( cargoCacheSite( env, fixture ), site );
	assert.equal( cargoCacheSite( { ...env, LAYERS_CARGO_CACHE_SELECTED_OUTCOME: 'success',
		LAYERS_CARGO_CACHE_READBACK_OUTCOME: 'success' }, fixture ), site );
	for ( const change of [ { CI: 'false' }, { LAYERS_E2E_DISPOSABLE: '0' }, { GITHUB_SHA: 'c'.repeat( 40 ) },
		{ LAYERS_PROVIDER_CARGOONLY_SERVER: 'http://localhost:8080' }, { LAYERS_PROVIDER_CARGOONLY_IDENTITY: 'd'.repeat( 64 ) },
		{ LAYERS_PROVIDER_CARGOONLY_USER: 'Admin' }, { LAYERS_PROVIDER_CARGOONLY_FORMS: '1' },
		{ LAYERS_CARGO_CACHE_SELECTED_OUTCOME: 'skipped' }, { LAYERS_CARGO_CACHE_READBACK_OUTCOME: 'cancelled' } ] ) {
		assert.throws( () => cargoCacheSite( { ...env, ...change }, fixture ) );
	}
	for ( const change of [ { root: '/tmp/other' }, { conf: '/tmp/other/LocalSettings.php' }, { forms: true },
		{ cargo: false }, { lane: 'both' }, { base: 'http://localhost:8081/' + name } ] ) {
		assert.throws( () => cargoCacheSite( env, { ...fixture, sites: [ { ...site, ...change } ] } ) );
	}
	assert.throws( () => cargoCacheSite( env, { ...fixture, sites: [ site, site ] } ) );
} );
