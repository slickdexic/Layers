/* eslint-env node */
'use strict';

const errorCodes = new Set( [ 'badtoken', 'ratelimited', 'assertuserfailed', 'validationfailed',
	'savefailed', 'maxsetsreached', 'datatoolarge', 'invalidsetname', 'invalidfilename',
	'filenotfound', 'setnotfound', 'permissiondenied', 'readapidenied', 'writeapidenied', 'link-page-drawings-only' ] );
const errorCategory = code => errorCodes.has( code ) ? code : code ? 'other' : null;
const exactIdentity = ( response, identity ) => /^[a-f0-9]{64}$/.test( identity || '' ) &&
	response.headers()[ 'x-layers-e2e-reader-identity' ] === identity;

function namedPost( request, { base, filename, setname } ) {
	const url = new URL( request.url() );
	if ( url.origin + url.pathname !== base + '/api.php' || request.method() !== 'POST' ) { return null; }
	const type = ( request.headers()[ 'content-type' ] || '' ).split( ';' )[ 0 ];
	const encoding = type === 'application/x-www-form-urlencoded' ? 'form' : type === 'multipart/form-data' ? 'multipart' : 'other';
	const body = new URLSearchParams( encoding === 'form' ? request.postData() || '' : '' );
	const actionInBody = body.getAll( 'action' ).join( ' ' ) === 'layerssave';
	const actionInQuery = url.searchParams.getAll( 'action' ).join( ' ' ) === 'layerssave';
	if ( !actionInBody && !actionInQuery ) { return { encoding, other: true }; }
	return { encoding, actionInBody, actionInQuery,
		fileExact: body.getAll( 'filename' ).join( ' ' ).replaceAll( ' ', '_' ) === filename,
		setExact: body.getAll( 'setname' ).join( ' ' ) === setname, status: null, outcome: 'requested' };
}

function namedResponse( data ) {
	return { success: data?.layerssave?.success === 1, error: errorCategory( data?.error?.code || data?.errors?.[ 0 ]?.code ) };
}

async function editorStatus( page, target ) {
	try {
		return await page.evaluate( ( { filename, setname } ) => {
			const editor = window.layersEditorInstance, state = editor?.stateManager;
			if ( !editor || !state ) { return { available: false }; }
			const layers = state.get( 'layers' ) || [], Validator = window.Layers?.Validation?.LayersValidator;
			const summarize = result => result ? { valid: result.isValid, errors: result.errors?.length || 0,
				warnings: result.warnings?.length || 0 } : null;
			return { available: true, fileExact: editor.filename?.replaceAll( ' ', '_' ) === filename,
				setExact: state.get( 'currentSetName' ) === setname, dirty: state.get( 'isDirty' ) === true,
				loading: state.get( 'isLoading' ) === true, saving: editor.apiManager?.saveInProgress === true,
				pendingSave: Boolean( editor._savePromise ), saveDisabled: editor.toolbar?.saveButton?.disabled === true,
				layerCount: layers.length, hasSourcePin: Boolean( editor.config?.sourceSha1 ),
				hasSourceWitness: Boolean( editor.config?.sourceWitness ),
				editorValidation: summarize( editor.validationManager?.validateLayers( layers ) ),
				apiValidation: summarize( Validator ? new Validator().validateLayers( layers,
					mw.config.get( 'wgLayersMaxLayerCount' ) || 100 ) : null ) };
		}, { filename: target.filename, setname: target.setname } );
	} catch { return { available: false }; }
}

async function nativeStatus( page, { base, filename, setname, identity } ) {
	try {
		const response = await page.request.get( base + '/api.php', { maxRedirects: 0, timeout: 5000,
			params: { action: 'layersinfo', filename, setname, page: 1, format: 'json', formatversion: 2 } } );
		if ( !exactIdentity( response, identity ) ) {
			return { available: false, identityExact: false, outcome: 'identity-refused' };
		}
		const result = await response.json(), info = result.layersinfo;
		return { available: Boolean( info ), identityExact: true, status: response.status(), error: errorCategory( result.error?.code ),
			inventoryHasSet: info?.named_sets?.some( row => row.name === setname ) === true,
			exactSet: info?.layerset?.name === setname, setMissing: info?.setMissing === 1,
			currentSource: info?.sourceIsCurrent === 1, pageExact: info?.page === 1, revisions: info?.set_revisions?.length ?? null };
	} catch { return { available: false }; }
}

/** Passive, failure-only diagnostic on the already admitted disposable legacy fixture. */
async function observeNamedSave( page, target ) {
	const { base, filename, setname, prefix, identity } = target;
	if ( process.env.GITHUB_ACTIONS !== 'true' || process.env.CI !== 'true' ||
		process.env.LAYERS_E2E_DISPOSABLE !== '1' || process.env.LAYERS_E2E_READER_HOSTED !== '1' ||
		!/^http:\/\/localhost:8080\/layers_e2e_legacy_[0-9]+_[0-9]+_[a-f0-9]{12}$/.test( base ) ||
		base !== process.env.LAYERS_LEGACY_SERVER || filename !== 'Test_image.png' ||
		!/^[a-f0-9]{64}$/.test( identity || '' ) ||
		!/^j21_[a-z0-9]+_[a-z0-9]+$/.test( prefix ) || setname !== prefix + '_persist' ) { return null; }
	const before = await editorStatus( page, target );
	const requests = new Map(), observations = [], pending = [];
	const onRequest = request => {
		const observation = namedPost( request, target );
		if ( !observation ) { return; }
		observations.push( observation );
		requests.set( request, observation );
	};
	const onResponse = response => {
		const observation = requests.get( response.request() );
		if ( !observation ) { return; }
		observation.identityExact = exactIdentity( response, identity );
		if ( !observation.identityExact ) { observation.outcome = 'identity-refused'; return; }
		observation.status = response.status();
		if ( observation.fileExact && observation.setExact ) {
			pending.push( response.json().then( result => { Object.assign( observation, namedResponse( result ), { outcome: 'response' } ); },
				() => { observation.outcome = 'body-unavailable'; } ) );
		} else { observation.outcome = 'other-response'; }
	};
	const onFailure = request => {
		const observation = requests.get( request );
		if ( observation ) { observation.outcome = 'transport-failed'; }
	};
	page.on( 'request', onRequest );
	page.on( 'response', onResponse );
	page.on( 'requestfailed', onFailure );
	const stop = () => {
		page.off( 'request', onRequest );
		page.off( 'response', onResponse );
		page.off( 'requestfailed', onFailure );
		requests.clear();
	};
	return { stop, async failure() {
		stop();
		let timer;
		await Promise.race( [ Promise.allSettled( pending ), new Promise( resolve => { timer = setTimeout( resolve, 2000 ); } ) ] );
		clearTimeout( timer );
		return { before, observations, after: await editorStatus( page, target ), native: await nativeStatus( page, target ) };
	} };
}

module.exports = { observeNamedSave, namedPost, namedResponse };
