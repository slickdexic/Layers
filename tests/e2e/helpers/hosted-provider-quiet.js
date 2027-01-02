/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { randomBytes } = require( 'node:crypto' );
const { hostedMode, siteName } = require( './hosted-provider-site' );

const quietPeriod = 61000;
const savedDeliveryStages = [ 'current-gallery-actions', 'reordered-gallery', 'current-report-actions' ];

/** Retain the verified synthetic site's quiet interval across failed Playwright workers. */
function quietFile( identity, lane ) {
	const env = process.env;
	assert( hostedMode() && [ 'native', 'archive', 'both', 'cargoonly' ].includes( lane ) );
	assert( /^[a-f0-9]{40}$/.test( env.GITHUB_SHA ) && /^\d+$/.test( env.GITHUB_RUN_ID ) &&
		/^\d+$/.test( env.GITHUB_RUN_ATTEMPT ), 'Expected exact hosted event' );
	assert( identity.name === siteName( env.LAYERS_FIELD_TEST_SERVER, lane ) &&
		new RegExp( `^layers_m44_${lane}_${env.GITHUB_RUN_ID}_${env.GITHUB_RUN_ATTEMPT}_[a-f0-9]{12}$` ).test( identity.name ) &&
		identity.digest === env.LAYERS_FIELD_TEST_IDENTITY && /^[a-f0-9]{64}$/.test( identity.digest ) &&
		identity.core === 'MediaWiki ' + env.LAYERS_E2E_CORE && identity.parser === env.LAYERS_E2E_PARSER,
		'Expected exact verified provider fixture' );
	assert( path.isAbsolute( env.RUNNER_TEMP ) && fs.statSync( env.RUNNER_TEMP ).isDirectory() );
	const root = fs.realpathSync( env.RUNNER_TEMP );
	return path.join( root, `layers-provider-quiet-${env.GITHUB_SHA}-${identity.name}-${identity.digest}.json` );
}

function remainingQuietTime( identity, lane ) {
	const file = quietFile( identity, lane );
	let deadline;
	try {
		const stat = fs.lstatSync( file );
		assert( stat.isFile() && stat.size <= 32, 'Invalid provider quiet deadline' );
		deadline = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	} catch ( error ) {
		if ( error.code === 'ENOENT' ) { return 0; }
		throw error;
	}
	assert( Number.isSafeInteger( deadline ) && deadline > 0, 'Invalid provider quiet deadline' );
	const waiting = Math.max( 0, deadline - Date.now() );
	assert( waiting <= quietPeriod, 'Provider quiet deadline exceeds one allowance' );
	return waiting;
}

function recordQuietDeadline( identity, lane ) {
	const file = quietFile( identity, lane );
	const temporary = file + '.' + randomBytes( 8 ).toString( 'hex' );
	fs.writeFileSync( temporary, JSON.stringify( Date.now() + quietPeriod ), { mode: 0o600, flag: 'wx' } );
	fs.renameSync( temporary, file );
}

/** Start a distinct ordinary authoring window only after a verified new publication. */
function publicationQuietTime( identity, lane, revision, confirmedRevision, previousWindowRevision ) {
	assert( identity.parser === 'parsoid' && [ 'native', 'both', 'cargoonly' ].includes( lane ) &&
		Number.isSafeInteger( revision ) && revision > 0 && revision === confirmedRevision &&
		Number.isSafeInteger( previousWindowRevision ) && previousWindowRevision >= 0 && revision > previousWindowRevision,
		'An independent allowance requires a new confirmed native publication' );
	recordQuietDeadline( identity, lane );
	return remainingQuietTime( identity, lane );
}

/** Separate completed Cargo gallery work from the next independent saved-read stage. */
function savedDeliveryQuietTime( identity, lane, stage, revision, confirmedRevision, previous ) {
	const index = savedDeliveryStages.indexOf( stage );
	assert( identity.parser === 'parsoid' && [ 'both', 'cargoonly' ].includes( lane ) &&
		process.env.LAYERS_TEST_CARGO === '1' && index >= 0 && Number.isSafeInteger( revision ) &&
		revision > 0 && revision === confirmedRevision &&
		( index === 0 ? previous === null : previous?.stage === savedDeliveryStages[ index - 1 ] &&
			Number.isSafeInteger( previous.revision ) && previous.revision > 0 &&
			( index === 1 ? revision > previous.revision : revision === previous.revision ) ),
	'Expected the next independently completed Cargo gallery stage' );
	recordQuietDeadline( identity, lane );
	return remainingQuietTime( identity, lane );
}

/** A native editor return may spell the same synthetic current title as a DBkey. */
function matchesSavedGalleryArticle( address, base, owner ) {
	try {
		const actual = new URL( address ), site = new URL( base );
		const titles = actual.searchParams.getAll( 'title' );
		return /^LayersM44[a-f0-9]{12} SOP$/.test( owner ) && base === site.origin + site.pathname &&
			site.origin === 'http://localhost:8080' &&
			/^\/layers_m44_(?:both|cargoonly)_\d+_\d+_[a-f0-9]{12}$/.test( site.pathname ) &&
			actual.origin === site.origin && actual.pathname === site.pathname + '/index.php' &&
			!actual.username && !actual.password && !actual.hash && [ ...actual.searchParams.keys() ].length === 1 &&
			titles.length === 1 && [ owner, owner.replaceAll( ' ', '_' ) ].includes( titles[ 0 ] );
	} catch { return false; }
}

module.exports = { remainingQuietTime, recordQuietDeadline, publicationQuietTime, savedDeliveryQuietTime, matchesSavedGalleryArticle };
