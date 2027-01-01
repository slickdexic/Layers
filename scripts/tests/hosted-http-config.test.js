/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { test } = require( 'node:test' );

test( 'hosted Apache admits every defined synthetic front controller and denies arbitrary PHP', () => {
	const script = fs.readFileSync( path.resolve( __dirname, '../../tests/e2e/helpers/start-hosted-http.sh' ), 'utf8' );
	const expression = /^<LocationMatch "([^"]*layers_m4_mig[^"]+)">$/m.exec( script )[ 1 ];
	const route = new RegExp( expression );
	const suffix = '100_1_1a2b3c4d5e6f';
	const sites = [
		'',
		...[ 'shown', 'bare', 'migration' ].map( lane => 'layers_m4_mig100_' + lane + '1_1a2b3c4d5e6f' ),
		...[ 'migrated', 'shared', 'copy' ].map( lane => 'layers_m4_history_' + lane + '_' + suffix ),
		...[ 'scoped', 'cargo', 'search' ].map( lane => 'layers_m4_' + lane + '_' + suffix ),
		...[ 'native', 'rate', 'archive', 'both', 'cargoonly' ].map( lane => 'layers_m44_' + lane + '_' + suffix ),
		...[ 'legacy', 'a11y_pre', 'a11y_post' ].map( lane => 'layers_e2e_' + lane + '_' + suffix )
	];
	for ( const site of sites ) {
		const base = '/' + ( site ? site + '/' : '' );
		for ( const entry of [ 'index.php', 'api.php', 'load.php', 'rest.php/layers/v0/source', 'thumb.php' ] ) {
			assert( route.test( base + entry ), base + entry );
		}
		for ( const forbidden of [ 'LocalSettings.php', 'arbitrary.php', 'extensions/Layers/tests/fixture.php' ] ) {
			assert( !route.test( base + forbidden ), base + forbidden );
		}
	}
	assert( !route.test( '/layers_m4_unapproved_100_1/api.php' ) );
	assert.match( script, /Listen 127\.0\.0\.1:8080\nListen \[::1\]:8080/ );
	assert.match( script, /listen\.mode = 0600/ );
	// Native PHP-FPM writes PID digits without a trailing LF. An ordinary
	// Bash read would return failure at EOF under set -e.
	assert.match( script, /pid=\$\(<"\$pidfile"\)/ );
	assert( !script.includes( 'read -r pid <' ) );
	assert.match( script, /Apache\/PHP-FPM PID or private socket readiness timed out/ );
	assert.match( script, /Expected two Apache loopback endpoints did not become ready/ );
} );
