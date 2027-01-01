/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const { test } = require( 'node:test' );
const { historyOwnerKeys, historyOwnerEntries } = require( '../../tests/e2e/helpers/hosted-history-site' );

const receipt = keys => Object.fromEntries( keys.map( key => [ key, { title: key } ] ) );

test( 'the exact migrated and shared seeder inventories retain every named owner', () => {
	const migrated = historyOwnerKeys( false );
	const shared = historyOwnerKeys( true );
	assert.equal( migrated.length, 22 );
	assert.equal( shared.length, 7 );
	assert( migrated.includes( 'file' ) );
	assert.deepEqual( historyOwnerEntries( 'migrated', receipt( migrated ) ).map( ( [ key ] ) => key ), migrated );
	assert.deepEqual( historyOwnerEntries( 'shared', receipt( shared ) ).map( ( [ key ] ) => key ), shared );
	assert.throws( () => historyOwnerEntries( 'migrated', receipt( migrated.filter( key => key !== 'file' ) ) ),
		/Exact seeded owner and metadata keys/ );
} );

test( 'only Copy separates file metadata from the five native owners', () => {
	const keys = [ 'copy', 'picker', 'slide', 'image', 'witness' ];
	const original = { ...receipt( keys ), file: { sha1: 'synthetic metadata' } };
	assert.deepEqual( historyOwnerEntries( 'copy', original ).map( ( [ key ] ) => key ), keys );
	assert.throws( () => historyOwnerEntries( 'copy', receipt( keys ) ), /Exact seeded owner and metadata keys/ );
	assert.throws( () => historyOwnerEntries( 'copy', { ...original, unexpected: {} } ), /Exact seeded owner and metadata keys/ );
} );
