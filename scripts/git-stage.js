#!/usr/bin/env node
/**
 * Stage files for commit, with bounded retries after Git object-write failures.
 *
 * Git writes each loose object to a temp file, marks it read-only, then renames
 * it into .git/objects. On Windows, a failed object write can be reported as:
 *
 *     error: unable to write file .git/objects/ab/cdef…: Permission denied
 *     error: <path>: failed to insert into database
 *     fatal: updating files failed
 *
 * See docs/DEVELOPER_ONBOARDING.md for the measured Windows object-write
 * investigation. Retry only the requested files until the set stops shrinking.
 *
 * Usage: node scripts/git-stage.js [pathspec…]     (default: -A)
 */

'use strict';

const { execFileSync, spawnSync } = require( 'child_process' );

const MAX_PASSES = 6;
let lastGitError = '';

/**
 * Run git and return stdout, or null when it failed.
 *
 * @param {string[]} args Arguments to git
 * @return {string|null} Trimmed stdout, or null on failure
 */
function git( args ) {
	const r = spawnSync( 'git', args, { encoding: 'utf8' } );
	if ( r.status === 0 ) {
		return r.stdout || '';
	}
	lastGitError = ( r.stderr || r.error?.message || '' ).trim();
	return null;
}

/**
 * Paths that are modified, added, deleted or untracked but not yet staged.
 *
 * @param {string[]} pathspec Requested Git pathspecs, or an empty array for all changes
 * @return {string[]} Repo-relative paths
 */
function unstagedPaths( pathspec ) {
	// -uall matters: without it git collapses an untracked directory into a
	// single "sub/" entry, and retrying that re-runs the same bulk add that just
	// failed. Individual retries only help if the paths are individual.
	const out = execFileSync(
		'git', [ 'status', '--porcelain', '-z', '-uall', '--', ...pathspec ],
		{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
	);
	const paths = [];
	// -z output is NUL-separated; a rename entry carries a second NUL-separated
	// path that must not be treated as a status line.
	const parts = out.split( '\0' );
	for ( let i = 0; i < parts.length; i++ ) {
		const entry = parts[ i ];
		if ( entry.length < 4 ) {
			continue;
		}
		const worktreeStatus = entry[ 1 ];
		const path = entry.slice( 3 );
		if ( /[RC]/.test( entry.slice( 0, 2 ) ) ) {
			// Consume the original path that follows a rename or copy.
			i++;
		}
		if ( worktreeStatus !== ' ' ) {
			paths.push( path );
		}
	}
	return paths;
}

const args = process.argv.slice( 2 );
const addArgs = [ 'add', ...( args.length ? args : [ '-A' ] ) ];

// One bulk attempt first: it succeeds outright on a machine without an
// interfering scanner, and is far faster than staging file by file.
if ( git( addArgs ) !== null ) {
	process.stdout.write( 'Staged in one pass.\n' );
	process.exit( 0 );
}

// Individual staging is equivalent to the documented all-files and pathspec
// forms. Options such as --update, --force or --intent-to-add have different
// semantics, so a failed invocation with those options must not widen its scope.
const allFiles = !args.length || ( args.length === 1 && [ '-A', '--all' ].includes( args[ 0 ] ) );
const pathspec = allFiles ? [] : args[ 0 ] === '--' ? args.slice( 1 ) : args;
if ( !allFiles && ( !pathspec.length || ( args[ 0 ] !== '--' && args.some( ( arg ) => arg.startsWith( '-' ) ) ) ) ) {
	if ( lastGitError ) {
		process.stderr.write( lastGitError + '\n' );
	}
	process.stderr.write( 'Git add failed with options; retry the original command.\n' );
	process.exit( 1 );
}

process.stdout.write( 'Bulk `git add` failed; retrying only the requested paths.\n' );

let remaining = unstagedPaths( pathspec );
for ( let pass = 1; pass <= MAX_PASSES && remaining.length; pass++ ) {
	const before = remaining.length;
	for ( const p of remaining ) {
		git( [ 'add', '--', ':(top,literal)' + p ] );
	}
	remaining = unstagedPaths( pathspec );
	process.stdout.write(
		`  pass ${ pass }: ${ before } \u2192 ${ remaining.length } remaining\n`
	);
	if ( remaining.length === before ) {
		// No progress: retrying again will not help.
		break;
	}
}

// Recheck the original invocation so an invalid pathspec or another persistent
// Git error cannot be mistaken for success after the status scan is empty.
if ( remaining.length || git( addArgs ) === null ) {
	if ( lastGitError ) {
		process.stderr.write( lastGitError + '\n' );
	}
	process.stdout.write(
		'\n\u274c Git add did not complete. Remaining requested paths: ' + remaining.length + '\n' +
		remaining.slice( 0, 20 ).map( ( p ) => '  ' + p ).join( '\n' ) + '\n\n' +
		'Inspect the Git error and retry the requested command.\n'
	);
	process.exit( 1 );
}

process.stdout.write( '\n\u2705 Requested changes staged.\n' );
