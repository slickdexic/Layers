/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const test = require( 'node:test' );
const vm = require( 'node:vm' );

const source = fs.readFileSync( path.join( __dirname, '../git-stage.js' ), 'utf8' );

function runStage( args, responses, expectedError = '' ) {
	const calls = [];
	let stderr = '';
	const exit = Symbol( 'exit' );
	let status;
	const run = ( command ) => {
		const next = responses[ calls.length ];
		calls.push( Array.from( command ) );
		assert.ok( next, 'Unexpected Git invocation: ' + command.join( ' ' ) );
		assert.deepEqual( Array.from( command ), next.args );
		return next;
	};
	try {
		vm.runInNewContext( source, {
			require: ( name ) => {
				assert.equal( name, 'child_process' );
				return {
					spawnSync: ( git, command ) => run( command ),
					execFileSync: ( git, command ) => run( command ).stdout
				};
			},
			process: {
				argv: [ 'node', 'git-stage.js', ...args ],
				stdout: { write: () => {} },
				stderr: { write: ( message ) => { stderr += message; } },
				exit: ( code ) => {
					status = code;
					throw exit;
				}
			}
		} );
	} catch ( error ) {
		assert.equal( error, exit );
	}
	assert.equal( calls.length, responses.length );
	if ( expectedError ) {
		assert.ok( stderr.includes( expectedError ) );
	}
	return status === undefined ? 0 : status;
}

test( 'fallback retains the requested pathspec, even for literal special characters', () => {
	const bulk = [ 'add', 'review/**', ':(exclude)review/private/**' ];
	const status = [ 'status', '--porcelain', '-z', '-uall', '--', ...bulk.slice( 1 ) ];
	assert.equal( runStage( bulk.slice( 1 ), [
		{ args: bulk, status: 1 },
		{ args: status, stdout: '?? review/draft[1].md\0' },
		{ args: [ 'add', '--', ':(top,literal)review/draft[1].md' ], status: 0, stdout: '' },
		{ args: status, stdout: '' },
		{ args: bulk, status: 0, stdout: '' }
	] ), 0 );
} );

test( 'a failed invocation with different options never stages unrelated files', () => {
	assert.equal( runStage( [ '--update', 'review/' ], [
		{ args: [ 'add', '--update', 'review/' ], status: 1 }
	] ), 1 );
} );

test( 'an empty status does not hide a failed original add', () => {
	assert.equal( runStage( [ 'missing.txt' ], [
		{ args: [ 'add', 'missing.txt' ], status: 1 },
		{ args: [ 'status', '--porcelain', '-z', '-uall', '--', 'missing.txt' ], stdout: '' },
		{ args: [ 'add', 'missing.txt' ], status: 1, stderr: 'fatal: pathspec did not match any files' }
	], 'fatal: pathspec did not match any files' ), 1 );
} );

test( 'the documented all-files invocation retains its scope', () => {
	const status = [ 'status', '--porcelain', '-z', '-uall', '--' ];
	assert.equal( runStage( [ '-A' ], [
		{ args: [ 'add', '-A' ], status: 1 },
		{ args: status, stdout: ' M file.js\0' },
		{ args: [ 'add', '--', ':(top,literal)file.js' ], status: 0, stdout: '' },
		{ args: status, stdout: '' },
		{ args: [ 'add', '-A' ], status: 0, stdout: '' }
	] ), 0 );
} );
