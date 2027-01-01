/* eslint-env node */
'use strict';

const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );
const { hostedMode, origin, siteName } = require( './hosted-provider-site' );

const zones = [ 'pump-in', 'pump-out', 'manual', 'backup', 'preview' ];
const labels = [ 'A', 'B', 'Guide', 'Preview', 'Manual' ];
// CreationOverlayControls::identity uses DrawingName::key, separate from the displayed label.
const identityLabels = labels.map( label => label.toLowerCase() );
const nativeTypes = [ 'mw:File', 'mw:File/Thumb', 'mw:File/Frame', 'mw:File/Frameless', 'mw:ExpandedAttrs', 'mw:Transclusion' ];
const positive = value => Number.isSafeInteger( value ) && value > 0;
const dimension = value => typeof value === 'string' && /^[1-9][0-9]{0,6}$/.test( value ) ? value : null;

// A diagnostic may identify this synthetic file, never an arbitrary URL, query value or private source token.
function safeAddress( raw, site, files ) {
	if ( typeof raw !== 'string' || raw.length === 0 ) { return { present: false }; }
	const refused = { present: true, allowed: false };
	if ( raw.length > 512 || !/^[\x21-\x7e]+$/.test( raw ) || raw.includes( '..' ) || /%2e/i.test( raw ) ) { return refused; }
	let url;
	try { url = new URL( raw, origin + '/' + site + '/' ); } catch { return refused; }
	if ( url.origin !== origin || url.hash || url.username || url.password ) { return refused; }
	const root = '/' + site + '/';
	const titles = files.map( file => 'File:' + file );
	const parts = url.pathname.startsWith( root + 'images/' ) ? url.pathname.slice( ( root + 'images/' ).length ).split( '/' ) : [];
	const filePath = parts.length === 1 && files.includes( parts[ 0 ] ) ||
		parts.length === 3 && /^[a-f0-9]$/.test( parts[ 0 ] ) && /^[a-f0-9]{2}$/.test( parts[ 1 ] ) && files.includes( parts[ 2 ] ) ||
		parts.length === 5 && parts[ 0 ] === 'thumb' && /^[a-f0-9]$/.test( parts[ 1 ] ) &&
		/^[a-f0-9]{2}$/.test( parts[ 2 ] ) && files.includes( parts[ 3 ] ) &&
		/^(?:page[1-9][0-9]*-)?[1-9][0-9]*px-/.test( parts[ 4 ] ) &&
		[ parts[ 3 ], parts[ 3 ] + '.jpg', parts[ 3 ] + '.png' ].includes(
			parts[ 4 ].replace( /^(?:page[1-9][0-9]*-)?[1-9][0-9]*px-/, '' ) );
	const titlePath = titles.some( title => url.pathname === root + title );
	let kind;
	if ( url.pathname === root + 'thumb.php' ) { kind = 'script'; }
	else if ( url.pathname === root + 'index.php' || titlePath ) { kind = 'title'; }
	else if ( filePath && /^[A-Za-z0-9_./%-]+$/.test( url.pathname ) ) { kind = 'file'; }
	else { return refused; }
	for ( const [ key, value ] of url.searchParams ) {
		if ( kind === 'script' && key === 'f' && files.includes( value ) ) { continue; }
		if ( kind === 'title' && key === 'title' && titles.includes( value ) ) { continue; }
		if ( ( kind === 'script' || kind === 'title' ) && ( key === 'page' || key === 'width' ) && dimension( value ) ) { continue; }
		return { ...refused, kind };
	}
	return { present: true, allowed: true, kind, raw };
}

function identityTuple( raw, files ) {
	if ( typeof raw !== 'string' || raw.length > 512 ) { return null; }
	try {
		const [ pageId, revision, kind, file, label, pdfPage ] = JSON.parse( raw );
		if ( !positive( pageId ) || !positive( revision ) || ![ 'image', 'pdf' ].includes( kind ) ||
			!files.includes( typeof file === 'string' ? file.replace( /^File:/, '' ) : '' ) || !identityLabels.includes( label ) ||
			( kind === 'pdf' && !positive( pdfPage ) ) ) { return null; }
		return { pageId, revision, kind, file, label, pdfPage: kind === 'pdf' ? pdfPage : null };
	} catch { return null; }
}

function browserSummary( raw, site, targets, files ) {
	const hosts = targets.map( target => {
		const item = raw.hosts.find( candidate => candidate.id === target.id );
		if ( !item || item.count !== 1 ) { return { id: target.id, count: item?.count ?? null }; }
		return { id: target.id, count: 1, expectedFile: target.file, expectedPage: target.page,
			width: dimension( item.width ), height: dimension( item.height ),
			src: safeAddress( item.src, site, files ), currentSrc: safeAddress( item.currentSrc, site, files ),
			resource: safeAddress( item.resource, site, files ),
			containerResource: safeAddress( item.containerResource, site, files ), link: safeAddress( item.link, site, files ),
			type: ( item.type || '' ).split( /\s+/ ).filter( value => nativeTypes.includes( value ) ),
			tag: [ 'FIGURE', 'SPAN' ].includes( item.tag ) ? item.tag : null,
			nativeOptionLabel: labels.find( value => item.alt === 'layerset=' + value || item.title === 'layerset=' + value ) || null,
			dataMwPresent: item.dataMwPresent === true, nativeSourceDataPresent: item.nativeSourceDataPresent === true,
			creationMarker: identityTuple( item.creationMarker, files ), markerPresent: Boolean( item.creationMarker ),
			noEdit: item.noEdit === true, exactCreation: item.exactCreation === true, bindingPresent: item.bindingPresent === true,
			viewButton: item.viewButton === true, editButton: item.editButton === true };
	} );
	return { pageId: positive( raw.pageId ) ? raw.pageId : null,
		revision: positive( raw.revision ) ? raw.revision : null, latest: positive( raw.latest ) ? raw.latest : null, hosts,
		controls: raw.controls.slice( 0, 20 ).map( item => ( { identity: identityTuple( item.key, files ),
			view: item.view === true, edit: item.edit === true } ) ).filter( item => item.identity !== null ) };
}

function nativeProbe( identity, lane, owner, pageId, revision, targets, media, browser ) {
	const { assertHost } = require( '../fixtures/provision-hosted-provider-sites' );
	const host = assertHost();
	const receipt = JSON.parse( fs.readFileSync( path.join( host.temp, 'layers-hosted-provider-fixtures.json' ), 'utf8' ) );
	assert.equal( receipt.commit, process.env.GITHUB_SHA );
	assert.equal( receipt.core, '1.47.2' );
	assert.equal( receipt.parser, 'parsoid' );
	const site = receipt.sites.find( candidate => candidate.lane === lane && candidate.name === identity.name );
	assert( site && site.digest === identity.digest && site.root === '/tmp/' + site.name );
	assert.equal( fs.realpathSync( site.conf ), site.root + '/LocalSettings.php' );
	assert.equal( site.base, origin + '/' + site.name );
	for ( const file of [ 'tests/e2e/helpers/native-media-admission-diagnostics.js', 'tests/e2e/fixtures/HostedNativeMediaProbe.php' ] ) {
		assert( fs.readFileSync( path.join( host.layers, file ) ).equals( execFileSync( 'git',
			[ '-C', host.workspace, 'show', process.env.GITHUB_SHA + ':' + file ], { timeout: 3000 } ) ) );
	}
	const probe = path.join( host.layers, 'tests/e2e/fixtures/HostedNativeMediaProbe.php' );
	assert.match( probe, /^\/[A-Za-z0-9_./-]+$/ );
	const inputs = { site: site.name, identity: site.digest, owner, pageId, revision,
		media: media.map( item => ( { file: item.filename, sha1: item.versions[ 0 ].info.sha1,
			timestamp: item.versions[ 0 ].info.timestamp } ) ),
		hosts: targets.map( target => {
			const item = browser.hosts.find( candidate => candidate.id === target.id );
			return { ...target, width: item?.width || null, src: item?.src?.raw || null,
				resource: item?.resource?.raw || item?.containerResource?.raw || null };
		} ) };
	const result = execFileSync( 'php', [ host.core + '/maintenance/run.php', 'eval', '--conf', site.conf ], {
		cwd: host.core, env: { ...process.env, MW_INSTALL_PATH: host.core, MW_CONFIG_FILE: site.conf,
			LAYERS_E2E_MEDIA_ADMISSION: JSON.stringify( inputs ) }, encoding: 'utf8', timeout: 8000, stdio: [ 'pipe', 'pipe', 'pipe' ],
		input: 'require ' + JSON.stringify( probe ) + '; \\MediaWiki\\Extension\\Layers\\Tests\\E2E\\HostedNativeMediaProbe::printWitness();\n'
	} );
	const marker = 'LAYERS_E2E_MEDIA_ADMISSION=';
	const lines = result.split( /\r?\n/ ).filter( line => line.startsWith( marker ) );
	assert.equal( lines.length, 1 );
	const proof = JSON.parse( lines[ 0 ].slice( marker.length ) );
	assert.equal( proof.nativeIdentityExact, true );
	return { ...proof, hosts: proof.hosts.map( item => ( { ...item,
		coreUrl: safeAddress( item.coreUrl, site.name, media.map( file => file.filename ) ) } ) ) };
}

async function diagnoseNativeMediaAdmission( page, navigation, { identity, lane, owner, pageId, revision, targets, media } ) {
	try {
		assert( hostedMode() && identity.core === 'MediaWiki 1.47.2' && identity.parser === 'parsoid' );
		assert( positive( pageId ) && positive( revision ) && /^LayersM44[a-f0-9]{12} SOP$/.test( owner ) );
		const url = new URL( page.url() );
		assert.equal( identity.name, siteName( origin + '/' + identity.name, lane ) );
		assert.equal( url.origin + url.pathname, origin + '/' + identity.name + '/index.php' );
		assert.deepEqual( Array.from( url.searchParams.keys() ), [ 'title' ] );
		assert.equal( url.searchParams.get( 'title' ).replaceAll( '_', ' ' ), owner );
		assert.equal( navigation.headers()[ 'x-layers-e2e-provider-identity' ], identity.digest );
		assert( navigation.ok() );
		const files = media.map( item => item.filename );
		assert( files.every( file => /^LayersM44[a-f0-9]{12}(?:Outlet\.png|\.png|Guide\.pdf)$/.test( file ) ) );
		assert.deepEqual( targets.map( target => target.id ), zones );
		let timer;
		let raw;
		try {
			raw = await Promise.race( [ page.evaluate( ids => ( {
				pageId: window.mw?.config?.get( 'wgArticleId' ), revision: window.mw?.config?.get( 'wgRevisionId' ),
				latest: window.mw?.config?.get( 'wgCurRevisionId' ), controls: Object.entries( window.mw?.config?.get( 'wgLayersCreationOverlays' ) || {} )
					.slice( 0, 20 ).map( ( [ key, value ] ) => ( { key, view: Boolean( value?.preview ), edit: Boolean( value?.editUrl ) } ) ),
				hosts: ids.map( id => {
					const zone = document.getElementById( id );
					const images = zone?.querySelectorAll( 'img.mw-file-element, img[resource]' );
					if ( images?.length !== 1 ) { return { id, count: images?.length ?? 0 }; }
					const image = images[ 0 ];
					const container = image.closest( 'figure[typeof],span[typeof]' );
					return { id, count: 1, width: image.getAttribute( 'width' ), height: image.getAttribute( 'height' ),
						src: image.getAttribute( 'src' ), currentSrc: image.currentSrc, resource: image.getAttribute( 'resource' ),
						containerResource: container?.getAttribute( 'resource' ), link: image.closest( 'a' )?.getAttribute( 'href' ),
						type: container?.getAttribute( 'typeof' ), tag: container?.tagName, alt: image.getAttribute( 'alt' ),
						title: container?.getAttribute( 'title' ) || image.closest( 'a' )?.getAttribute( 'title' ),
						dataMwPresent: container?.hasAttribute( 'data-mw' ),
						nativeSourceDataPresent: container?.hasAttribute( 'data-parsoid' ),
						creationMarker: image.getAttribute( 'data-layers-creation' ), noEdit: image.hasAttribute( 'data-layers-noedit' ),
						exactCreation: image.hasAttribute( 'data-layers-exact-creation' ),
						bindingPresent: image.hasAttribute( 'data-layers-binding' ),
						viewButton: Boolean( zone.querySelector( '.layers-viewer-overlay-btn--view' ) ),
						editButton: Boolean( zone.querySelector( '.layers-viewer-overlay-btn--edit' ) ) };
				} )
			} ), zones ), new Promise( ( resolve, reject ) => { timer = setTimeout( () => reject( new Error( 'Native DOM timeout' ) ), 3000 ); } ) ] );
		} finally { clearTimeout( timer ); }
		const browser = browserSummary( raw, identity.name, targets, files );
		let native = { unavailable: true };
		try { native = nativeProbe( identity, lane, owner, pageId, revision, targets, media, browser ); } catch { /* keep initial evidence */ }
		// eslint-disable-next-line no-console
		console.log( JSON.stringify( { diagnostic: 'provider-native-media', expected: { pageId, revision }, browser, native } ) );
	} catch {
		// eslint-disable-next-line no-console
		console.log( JSON.stringify( { diagnostic: 'provider-native-media', unavailable: true } ) );
	}
}

module.exports = { diagnoseNativeMediaAdmission, safeAddress, identityTuple, browserSummary };
