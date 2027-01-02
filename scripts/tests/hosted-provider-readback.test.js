/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { emptyCargoReportQueries } = require( '../../tests/e2e/fixtures/verify-hosted-provider-sites' );

test( 'independent empty report readback uses native-valid aliases for both complete synthetic tables', () => {
	assert.deepEqual( emptyCargoReportQueries( 'abcdef123456' ), [
		{ action: 'cargoquery', tables: 'Layers_cargo_acceptance_hold_abcdef123456', fields: '_pageID=owner,surface_id' },
		{ action: 'cargoquery', tables: 'Layers_cargo_layer_rows_acceptance_hold_abcdef123456', fields: '_pageID=owner,layer' }
	] );
	assert.throws( () => emptyCargoReportQueries( 'unsanctioned_table' ), /synthetic Cargo report batch/ );
	assert.throws( () => emptyCargoReportQueries( [ 'abcdef123456' ] ), /synthetic Cargo report batch/ );
} );
