/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { resolveLogin, loginToWiki, layerPanelReady, LayersEditorPage } = require( '../../tests/e2e/fixtures' );

const config = { base: 'http://localhost:8083/wiki', username: 'test-user', password: 'synthetic-test-value' };

test( 'saved login credentials remain bound to the exact wiki script directory', () => {
	assert.deepEqual( resolveLogin( config, { MW_SERVER: config.base + '/index.php' } ), config );
	for ( const base of [ 'http://localhost:8080/wiki', 'http://localhost:8083/other', 'https://localhost:8083/wiki' ] ) {
		assert.throws( () => resolveLogin( config, { MW_SERVER: base } ), /configured wiki/ );
	}
} );

test( 'explicit pairs and independent compatibility credentials retain their destinations', () => {
	const env = { MW_SERVER: 'http://localhost:8080', MW_USERNAME: 'ci', MW_PASSWORD: 'synthetic-ci-value' };
	assert.deepEqual( resolveLogin( config, env ), {
		base: env.MW_SERVER, username: env.MW_USERNAME, password: env.MW_PASSWORD
	} );
	const legacy = { ...config, base: 'http://localhost:8082' };
	assert.deepEqual( resolveLogin( config, env, legacy ), legacy );
	assert.throws( () => resolveLogin( config, env, { username: 'test-user', password: 'synthetic' } ), /explicit wiki URL/ );
} );

test( 'partial credential pairs and malformed destinations fail closed', () => {
	assert.throws( () => resolveLogin( config, { MW_USERNAME: 'other' } ), /together/ );
	assert.throws( () => resolveLogin( config, { MW_PASSWORD: 'synthetic' } ), /together/ );
	assert.throws( () => resolveLogin( { base: config.base, username: 'other' }, {} ), /complete pair/ );
	assert.throws( () => resolveLogin( config, { MW_SERVER: 'http://user@localhost:8083/wiki' } ), /Invalid test wiki URL/ );
	assert.deepEqual( resolveLogin( null, {} ), { base: 'http://localhost:8080', username: null, password: null } );
} );

test( 'login token and credential requests decline redirects', async () => {
	let posted = false;
	const page = { context: () => ( { request: {
		get: async ( url, options ) => {
			assert.equal( url.startsWith( config.base + '/api.php?' ), true );
			assert.equal( options.maxRedirects, 0 );
			return { ok: () => false };
		},
		post: async () => { posted = true; }
	} } ) };
	await assert.rejects( loginToWiki( page, config ), /token request failed or redirected/ );
	assert.equal( posted, false );
	page.context = () => ( { request: {
		get: async () => ( { ok: () => true, json: async () => ( { query: { tokens: { logintoken: 'test' } } } ) } ),
		post: async ( address, options ) => {
			assert.equal( address, config.base + '/api.php' );
			assert.equal( options.maxRedirects, 0 );
			return { ok: () => false };
		}
	} } );
	await assert.rejects( loginToWiki( page, config ), /login request failed or redirected/ );
} );

test( 'the interactive fallback refuses a different wiki before filling credentials', async () => {
	const page = {
		context: () => ( { request: { get: async () => ( { ok: () => true, json: async () => ( {} ) } ) } } ),
		goto: async () => {},
		url: () => 'http://localhost:8080/wiki/index.php?title=Special:UserLogin',
		fill: () => assert.fail( 'Credentials must not be entered at another wiki' )
	};
	await assert.rejects( loginToWiki( page, config ), /left the configured wiki script/ );
} );

test( 'disposable hosted browser authentication refuses the public-report password form fallback', async () => {
	const env = { GITHUB_ACTIONS: 'true', CI: 'true', LAYERS_E2E_DISPOSABLE: '1' };
	const page = {
		context: () => ( { request: {
			get: async () => ( { ok: () => true, json: async () => ( { query: { tokens: { logintoken: 'test' } } } ) } ),
			post: async ( address, options ) => {
				assert.equal( address, config.base + '/api.php' );
				assert.equal( options.maxRedirects, 0 );
				return { ok: () => true, json: async () => ( { login: { result: 'Failed' } } ) };
			}
		} } ),
		goto: () => assert.fail( 'Hosted fixture must never navigate to the password form' ),
		fill: () => assert.fail( 'Hosted fixture must never fill a password form' )
	};
	await assert.rejects( loginToWiki( page, config, env ), /Hosted test wiki API authentication failed/ );
	await assert.rejects( loginToWiki( { ...page, context: () => ( { request: {
		get: async () => ( { ok: () => true, json: async () => ( {} ) } )
	} } ) }, config, env ), /Hosted test wiki API authentication failed/ );
} );

function panelFixture( t, layers, visible, ids, virtual = null ) {
	const previous = global.window;
	const panel = { getVisibleLayers: () => visible,
		layerList: { querySelectorAll: () => ids.map( id => ( { dataset: { layerId: id } } ) ) },
		layerListRenderer: { _virtualList: virtual } };
	global.window = { layersEditorInstance: { layerPanel: panel,
		stateManager: { get: key => key === 'layers' ? layers : false } } };
	t.after( () => {
		if ( previous === undefined ) { delete global.window; } else { global.window = previous; }
	} );
	return panel;
}

test( 'editor readiness admits the exact visible projection of a saved collapsed folder', t => {
	const folder = { id: 'folder', type: 'group', expanded: false };
	const child = { id: 'child', parentGroup: 'folder' };
	const root = { id: 'root' };
	const layers = [ folder, child, root ], visible = [ folder, root ], ids = [ 'folder', 'root' ];
	panelFixture( t, layers, visible, ids );
	assert.equal( layerPanelReady(), true );
	ids.reverse();
	assert.equal( layerPanelReady(), false );
	ids.reverse();
	ids.push( 'child' );
	assert.equal( layerPanelReady(), false );
	ids.pop();
	visible.push( { id: 'unknown' } );
	assert.equal( layerPanelReady(), false );
} );

test( 'editor readiness validates the exact ordered virtual window and rejects invalid ranges', t => {
	const layers = Array.from( { length: 60 }, ( value, index ) => ( { id: 'layer-' + index } ) );
	const range = { start: 10, end: 28 };
	const ids = layers.slice( range.start, range.end ).map( layer => layer.id );
	panelFixture( t, layers, layers, ids, { isEnabled: () => true, getVisibleRange: () => range } );
	assert.equal( layerPanelReady(), true );
	ids.pop();
	assert.equal( layerPanelReady(), false );
	ids.push( 'layer-27' );
	ids.reverse();
	assert.equal( layerPanelReady(), false );
	ids.reverse();
	range.end = 100;
	assert.equal( layerPanelReady(), false );
	range.end = range.start;
	assert.equal( layerPanelReady(), false );
} );

test( 'editor readiness passes timeout options separately from the Playwright function argument', async () => {
	const timeouts = [];
	const page = {
		goto: async () => {},
		waitForSelector: async () => {},
		waitForFunction: async ( callback, argument, options ) => {
			assert.equal( argument, null );
			assert.equal( typeof callback, 'function' );
			timeouts.push( options.timeout );
		},
		waitForTimeout: async () => {}
	};
	await new LayersEditorPage( page ).openEditor();
	assert.deepEqual( timeouts, [ 20000, 10000 ] );
} );
