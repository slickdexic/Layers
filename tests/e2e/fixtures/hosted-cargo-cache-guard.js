/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );

/** Admit only the already provisioned disposable Cargo-only fixture and event. */
function cargoCacheSite( env, fixture ) {
	assert.equal( env.CI, 'true' );
	assert.equal( env.GITHUB_ACTIONS, 'true' );
	assert.equal( env.LAYERS_E2E_DISPOSABLE, '1' );
	assert.equal( env.LAYERS_PROVIDER_HOSTED, '1' );
	assert.equal( env.MW_SERVER, 'http://localhost:8080' );
	assert( [ 'success', 'failure' ].includes( env.LAYERS_CARGO_CACHE_SELECTED_OUTCOME ) );
	assert( [ 'success', 'failure' ].includes( env.LAYERS_CARGO_CACHE_READBACK_OUTCOME ) );
	assert.match( env.GITHUB_SHA, /^[a-f0-9]{40}$/ );
	assert.match( env.GITHUB_RUN_ID, /^[0-9]+$/ );
	assert.match( env.GITHUB_RUN_ATTEMPT, /^[0-9]+$/ );
	assert.equal( fixture.commit, env.GITHUB_SHA );
	assert.equal( fixture.core, env.LAYERS_E2E_CORE );
	assert.equal( fixture.parser, env.LAYERS_E2E_PARSER );
	assert.deepEqual( fixture.sites.filter( site => site.lane === 'cargoonly' ).length, 1 );
	const site = fixture.sites.find( row => row.lane === 'cargoonly' );
	assert.match( site.name, new RegExp( '^layers_m44_cargoonly_' + env.GITHUB_RUN_ID + '_' + env.GITHUB_RUN_ATTEMPT + '_[a-f0-9]{12}$' ) );
	assert.equal( site.root, '/tmp/' + site.name );
	assert.equal( site.conf, site.root + '/LocalSettings.php' );
	assert.equal( site.base, 'http://localhost:8080/' + site.name );
	assert.equal( env.LAYERS_PROVIDER_CARGOONLY_SERVER, site.base );
	assert.match( site.digest, /^[a-f0-9]{64}$/ );
	assert.equal( env.LAYERS_PROVIDER_CARGOONLY_IDENTITY, site.digest );
	assert.equal( site.cargo, true );
	assert.equal( site.forms, false );
	assert.equal( env.LAYERS_PROVIDER_CARGOONLY_CARGO, '1' );
	assert.equal( env.LAYERS_PROVIDER_CARGOONLY_FORMS, '0' );
	assert.equal( env.LAYERS_PROVIDER_CARGOONLY_USER, 'Provider Test Editor' );
	assert.equal( site.accounts.filter( account => account.name === env.LAYERS_PROVIDER_CARGOONLY_USER ).length, 1 );
	return site;
}

module.exports = { cargoCacheSite };
