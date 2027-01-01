/* eslint-env node */
/* global BigInt */
/**
 * J86/J104: Measure PERF-2 from the reader's image, and typing inside the page
 * Advances: PERF-0, PERF-2, PERF-4 (and establishes a corrected, usable baseline for PERF-1 to PERF-7).
 *
 * Measures in real Chromium on the test wiki (http://localhost:8080):
 * - PERF-1: gzip transfer bytes of Layers' own ResourceLoader modules alone (requested via load.php
 *           with Accept-Encoding: gzip) in a fresh browser context on owner vs Main_Page.
 * - PERF-2: time from core img.layers-bound-file load to layer set painted (polled via
 *           requestAnimationFrame until seeded solid probe rectangle is painted; no fallback allowed).
 *           Records ResourceLoader, layersread, pinned rendition decode/load and first-paint stages.
 * - PERF-3: time from pressing edit link to editor instance ready and canvas visible (warm cache).
 * - PERF-4: FPS during 2-second drag of selected layer in a layer set with 100 layers (no fallback; asserts layer
 *           position moved in stateManager); typing latency across 20 characters into textbox layer
 *           measured inside the page from each keydown to the paint of the frame in which the character
 *           is in the visible editor element (no Playwright roundtrip; reports median and worst).
 * - PERF-5: browser timings for Save click through response decoding and historical navigation until canvas is visible.
 * - PERF-6: long tasks (PerformanceObserver type 'longtask', buffered: true) during page load with 20
 *           slide layer sets embedded, read only after all 20 layer sets are confirmed painted.
 * - PERF-7: layers slot size (rvprop=slotsize&rvslots=layers) across 2 revisions where second changes
 *           text in a layer set with a 200 KB image layer.
 *
 * Runs 5 iterations, records each run, and computes the median.
 * Results are written to tests/perf/results/<UTC date and time>-test-wiki.json.
 */
const { test, expect } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );
const os = require( 'os' );
const http = require( 'http' );
const containsResourceLoaderModule = require( './benchmark-resource-modules' );
const {
	benchmarkBase, verifyBenchmarkSite, scoreBenchmark,
	verifyBenchmarkFixture, restoreBenchmarkFixture, saveBenchmarkEditor, runBenchmarkWithCleanup
} = require( './benchmark-fixture' );

test.describe.configure( { mode: 'serial' } );

/**
 * Fetch raw gzip response bytes for a given URL with Accept-Encoding: gzip.
 *
 * @param {string} targetUrl
 * @return {Promise<number>} Number of compressed bytes received
 */
function fetchGzipBytes( targetUrl, verifiedReference = false ) {
	return new Promise( ( resolve, reject ) => {
		http.get( targetUrl, { headers: { 'Accept-Encoding': 'gzip' } }, ( res ) => {
			if ( verifiedReference && ( res.statusCode !== 200 || res.headers[ 'content-encoding' ] !== 'gzip' ) ) {
				res.resume(); reject( new Error( 'Module-byte replay must return 200 gzip' ) ); return;
			}
			const chunks = [];
			res.on( 'data', ( chunk ) => chunks.push( chunk ) );
			res.on( 'end', () => {
				const buffer = Buffer.concat( chunks );
				resolve( buffer.length );
			} );
			res.on( 'error', reject );
		} );
	} );
}

test( 'PERF-0 repeatable performance benchmark: PERF-1 to PERF-7 baseline', async ( { page, context, browser } ) => {
	test.setTimeout( 600000 ); // 10 minutes; prior 3-pass suite took 2.7 minutes, leaving >2x headroom for 5 passes plus cleanup
	const configPath = process.env.LAYERS_ACCEPTANCE_CONFIG ||
		( process.env.TEMP ? path.join( process.env.TEMP, 'layers-original-session.json' ) : null );
	test.skip( !configPath || !fs.existsSync( configPath ), 'Requires an explicitly provisioned, seeded pilot automation owner' );

	const config = JSON.parse( fs.readFileSync( configPath, 'utf8' ).replace( /^\uFEFF/, '' ) );
	const reference = config.reference8083 === true || config.reference8084 === true ? config : undefined;
	const base = benchmarkBase( config.base, process.env.LAYERS_E2E_DISPOSABLE === '1', reference );

	const owner = 'Layers_browser_acceptance';
	const reportGuard = { posts: [], gzip: [], browserFailures: [] };
	const tag = reference && process.env.LAYERS_ORIGIN_TIMING_TAG;
	if ( tag && !/^[a-f0-9]{12}$/.test( tag ) ) { throw new Error( 'Invalid origin timing witness' ); }
	let guardedParent = reference?.revisionId;
	let browserSave = false;
	const recordFailure = message => { reportGuard.browserFailures.push( message ); };
	const watchPage = candidate => candidate.on( 'request', req => {
		const url = new URL( req.url() );
		if ( [ 'about:', 'data:', 'blob:' ].includes( url.protocol ) ) { return; }
		if ( url.origin !== base || ( req.method() !== 'GET' && !( browserSave && req.method() === 'POST' && url.pathname === '/api.php' ) ) ) {
			recordFailure( 'Unexpected browser request origin, method or endpoint' );
			candidate.close().catch( () => {} );
		}
	} );
	if ( reference ) { watchPage( page ); }
	// A request-stage CDP guard pauses only the local API endpoint; unlike a
	// persistent Playwright route it does not disable browser HTTP caching.
	// During the original scoped Save route, enable that guard exclusively.
	const cdp = reference ? await context.newCDPSession( page ) : null;
	const enableGuard = () => cdp.send( 'Fetch.enable', { patterns: [ { urlPattern: base + '/api.php*', requestStage: 'Request' } ] } );
	cdp?.on( 'Fetch.requestPaused', event => {
		if ( event.request.method !== 'GET' ) {
			recordFailure( 'Unexpected browser API write outside scoped Save' );
			cdp.send( 'Fetch.failRequest', { requestId: event.requestId, errorReason: 'Aborted' } ).catch( () => {} );
		} else {
			cdp.send( 'Fetch.continueRequest', { requestId: event.requestId } ).catch( () => {} );
		}
	} );
	if ( reference ) { await enableGuard(); }

	const api = async ( data, post = false ) => {
		const params = { ...data, format: 'json', formatversion: '2' };
		if ( reference && post ) {
			const login = data.action === 'login' && data.lgname === reference.username;
			const publish = data.action === 'layerspublish' && data.owner?.replace( /_/g, ' ' ) === reference.owner &&
				Number( data.pageid ) === reference.pageId && Number( data.baserevid ) === guardedParent;
			if ( !login && !publish ) { throw new Error( 'Unexpected direct benchmark POST' ); }
		}

		const response = post ?
			await context.request.post( base + '/api.php', { form: params, ...( reference ? { maxRedirects: 0 } : {} ) } ) :
			await context.request.get( base + '/api.php', { params, ...( reference ? { maxRedirects: 0 } : {} ) } );
		if ( reference && ( response.status() !== 200 || new URL( response.url() ).origin !== base ||
			new URL( response.url() ).pathname !== '/api.php' ) ) { throw new Error( 'Unexpected reference API response' ); }
		const result = await response.json();
		if ( reference && post && data.action === 'layerspublish' && result.layerspublish?.result === 'Success' ) {
			const child = result.layerspublish.revid;
			if ( !Number.isSafeInteger( child ) || child <= guardedParent ) { throw new Error( 'Invalid published revision' ); }
			const parent = guardedParent;
			const confirmation = await api( { action: 'query', prop: 'revisions', revids: child, rvprop: 'ids' } );
			const checked = confirmation.query?.pages?.[ 0 ];
			if ( checked?.pageid !== reference.pageId || checked.revisions?.[0]?.parentid !== parent ||
				checked.revisions[0].revid !== child ) { throw new Error( 'Published child did not match guarded source' ); }
			guardedParent = child;
			reportGuard.posts.push( { parent, child } );
		}
		return result;
	};

	// Authenticate as QA actor
	await verifyBenchmarkSite( api, base, reference );
	const loginToken = ( await api( { action: 'query', meta: 'tokens', type: 'login' } ) ).query.tokens.logintoken;
	const login = await api( {
		action: 'login',
		lgname: config.username,
		lgpassword: config.password,
		lgtoken: loginToken
	}, true );
	expect( login.login.result ).toBe( 'Success' );
	if ( reference ) {
		const actor = ( await api( { action: 'query', meta: 'userinfo', uiprop: 'rights' } ) ).query.userinfo;
		if ( actor.name !== reference.username || !actor.rights.includes( 'editlayers' ) || actor.rights.includes( 'layers-admin' ) ) {
			throw new Error( 'Wrong synthetic restricted actor' );
		}
	}
	const csrfToken = ( await api( { action: 'query', meta: 'tokens', type: 'csrf' } ) ).query.tokens.csrftoken;
	await page.setViewportSize( { width: 1920, height: 1080 } );

	// Ten-minute quiet rule check on owner
	const siteGeneral = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'general' } ) ).query.general;
	const serverTime = new Date( siteGeneral.time ).getTime();

	// Verify both slots of the same current revision before entering the writable run.
	const knownBaselineMainText = 'Dedicated automated Layers history acceptance page.';
	const knownBaselineSnapshot = {
		schemaVersion: 1,
		surfaces: [
			{
				canvas: {
					backgroundColor: '#ffffff',
					backgroundOpacity: 1,
					backgroundVisible: true,
					height: 600,
					width: 800
				},
				id: 'presentation',
				kind: 'slide',
				label: 'Welcome Slide',
				layers: [
					{
						color: '#000000',
						fontSize: 24,
						id: 'title',
						text: 'Visual ideas — 世界',
						type: 'text',
						visible: true,
						x: 99,
						y: 60
					}
				],
				readingOrder: [ 'title' ]
			}
		]
	};

	const original = await verifyBenchmarkFixture( api, owner, {
		mainText: knownBaselineMainText,
		snapshot: knownBaselineSnapshot, ...( reference ? { pageId: reference.pageId, revisionId: reference.revisionId } : {} )
	} );
	const { pageId } = original;
	const diffMinutes = ( serverTime - Date.parse( original.timestamp ) ) / 60000;
	if ( !Number.isFinite( diffMinutes ) || ( diffMinutes < 10 && original.user !== config.username ) ) {
		throw new Error( `Owner ${ owner } was modified ${ diffMinutes.toFixed( 1 ) } minutes ago (within last 10 minutes); stopping per J65 wiki rules` );
	}

	const editSlideLink = async ( surfaceId ) => {
		const binding = `v1:${ pageId }:${ surfaceId }`;
		const slide = page.locator( `.layers-bound-slide.layers-bound-controls[data-layers-binding="${ binding }"]` );
		await expect( slide ).toBeVisible( { timeout: 30000 } );
		await slide.hover();
		const link = slide.locator( '.layers-viewer-overlay-btn--edit' );
		await expect( link ).toBeVisible();
		return link;
	};

	// Discover first JPEG or PNG fixture
	const files = ( await api( {
		action: 'query',
		list: 'allimages',
		aimime: 'image/jpeg|image/png',
		ailimit: 1,
		aiprop: 'timestamp|sha1|size'
	} ) ).query.allimages;
	test.skip( !files.length, 'Requires at least one JPEG or PNG file on the wiki' );
	const file = files[ 0 ];

	let lastOwnedRevision = original.revisionId;
	let needsRestore = false;

	const median = ( arr ) => {
		if ( !arr.length ) return 0;
		const sorted = [ ...arr ].sort( ( a, b ) => a - b );
		const mid = Math.floor( sorted.length / 2 );
		return sorted.length % 2 !== 0 ? sorted[ mid ] : Number( ( ( sorted[ mid - 1 ] + sorted[ mid ] ) / 2 ).toFixed( 2 ) );
	};

	const runStartedAt = new Date().toISOString();
	const environment = {
		date: runStartedAt.slice( 0, 10 ),
		platform: os.platform(),
		release: os.release(),
		arch: os.arch(),
		cpus: os.cpus().length,
		cpuModel: os.cpus()[ 0 ]?.model || 'Unknown',
		totalMemoryBytes: os.totalmem(),
		nodeVersion: process.version,
		browser: `Chromium ${ browser.version() }`,
		wiki: {
			generator: siteGeneral.generator,
			server: siteGeneral.server,
			sitename: siteGeneral.sitename,
			phpversion: siteGeneral.phpversion,
			note: reference ? 'Maintained synthetic local-storage reference, independently verified installed package ' + reference.commit + ' (SHA-256 ' + reference.packageSha256 + ')' :
				'The test wiki runs inside a Docker container with an extension checkout mounted over a Windows filesystem share. This shared-folder mount introduces substantial disk I/O and stat overhead for PHP file inclusion and asset loading, making measurements slower than a standard production Linux deployment.'
		}
	};

	const runResults = [];
	let fixtureCleanup;

	const finalReport = await runBenchmarkWithCleanup( async () => {
		for ( let runIndex = 1; runIndex <= 5; runIndex++ ) {
			// eslint-disable-next-line no-console
			console.log( `\n=== Starting Benchmark Run ${ runIndex } / 5 ===` );
			const runData = { run: runIndex };

			// ---------------------------------------------------------------------
			// PERF-1: gzip transfer bytes of Layers' own modules alone in fresh context
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-1] Run ${ runIndex }: Measuring Layers own modules gzip transfer bytes...` );

			// Seed owner with one slide layer set and one image layer set (with solid probe rectangle for PERF-2)
			const p1SlideSurface = {
				id: 'perf1_slide',
				kind: 'slide',
				label: 'perf1_slide',
				canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
				layers: [ { id: 'r1', type: 'rectangle', x: 20, y: 20, width: 100, height: 100, fill: '#008800' } ],
				readingOrder: [ 'r1' ]
			};
			const p1FileSurface = {
				id: 'perf1_photo',
				kind: 'image',
				label: 'perf1_photo',
				canvas: { width: file.width, height: file.height, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
				layers: [
					{
						id: 'p2_probe_rect',
						type: 'rectangle',
						x: 20,
						y: 20,
						width: 100,
						height: 100,
						fill: '#ff0000',
						stroke: 'none'
					}
				],
				readingOrder: [ 'p2_probe_rect' ],
				source: {
					repository: 'local',
					fileTitle: 'File:' + file.name,
					timestamp: file.timestamp.replace( /\D/g, '' ),
					sha1: BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ),
					page: 1
				}
			};
			const p1Snapshot = {
				schemaVersion: 1,
				surfaces: [ ...knownBaselineSnapshot.surfaces, p1SlideSurface, p1FileSurface ]
			};
			const p1Wikitext = `${ knownBaselineMainText }\n\n{{#Slide:perf1_slide}}\n\n[[File:${ file.name }|200px|layerset=perf1_photo]]`;

			needsRestore = true;
			const p1Pub = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( p1Snapshot ),
				maintext: p1Wikitext,
				summary: `Benchmark Run ${ runIndex }: seed layer sets for PERF-1/2/3`,
				token: csrfToken
			}, true );
			expect( p1Pub.layerspublish?.result ).toBe( 'Success' );
			lastOwnedRevision = p1Pub.layerspublish.revid;

			// Measure Layers' own bytes in a fresh browser context (cache cannot hide anything)
			const p1Context = await browser.newContext();
			if ( reference ) { await p1Context.route( '**/*', route => {
				const request = route.request();
				const target = new URL( request.url() );
				if ( request.method() !== 'GET' || target.origin !== base ) {
					recordFailure( 'Unexpected fresh owner request' );
					return route.abort();
				}
				return route.continue();
			} ); }
			const p1Page = await p1Context.newPage();
			if ( reference ) { watchPage( p1Page ); }
			await p1Page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
			await p1Page.waitForLoadState( 'networkidle' );

			// ResourceLoader may combine Layers with other modules in a single request.
			// Only record classifications. URLs can contain private wiki details.
			const layersRequests = () => performance.getEntriesByType( 'resource' ).filter( ( entry ) => {
				const url = new URL( entry.name );
				return /(?:^|\|)ext\.layers(?:[.,|]|$)/.test( url.searchParams.get( 'modules' ) || '' ) ||
					url.pathname.includes( '/extensions/Layers/' );
			} ).map( ( entry ) => entry.renderBlockingStatus || 'unknown' );
			const ownerRequests = await p1Page.evaluate( layersRequests );
			const ownerLayersModules = await p1Page.evaluate( () => {
				if ( !window.mw || !window.mw.loader ) return [];
				return window.mw.loader.getModuleNames().filter( ( name ) =>
					name.startsWith( 'ext.layers' ) && window.mw.loader.getState( name ) === 'ready'
				);
			} );

			let ownerLayersGzipBytes = 0;
			if ( ownerLayersModules.length > 0 ) {
				const loadUrl = `${ base }/load.php?modules=${ encodeURIComponent( ownerLayersModules.join( '|' ) ) }&lang=en&skin=vector-2022`;
				ownerLayersGzipBytes = await fetchGzipBytes( loadUrl, !!reference );
			}

			// Measure Main_Page in the fresh browser context (page without layer sets)
			let plainPage = p1Page;
			let plainContext = p1Context;
			if ( reference ) {
				await p1Context.close();
				plainContext = await browser.newContext();
				await plainContext.route( '**/*', route => {
				const request = route.request();
				const target = new URL( request.url() );
				if ( request.method() !== 'GET' || target.origin !== base ) {
					recordFailure( 'Unexpected fresh plain request' );
					return route.abort();
				}
				return route.continue();
				} );
				plainPage = await plainContext.newPage();
				watchPage( plainPage );
			}
			await plainPage.goto( `${ base }/index.php?title=Main_Page` );
			await plainPage.waitForLoadState( 'networkidle' );

			const mainPageLayersModules = await plainPage.evaluate( () => {
				if ( !window.mw || !window.mw.loader ) return [];
				return window.mw.loader.getModuleNames().filter( ( name ) =>
					name.startsWith( 'ext.layers' ) && window.mw.loader.getState( name ) === 'ready'
				);
			} );

			let mainPageLayersGzipBytes = 0;
			if ( mainPageLayersModules.length > 0 ) {
				const loadUrl = `${ base }/load.php?modules=${ encodeURIComponent( mainPageLayersModules.join( '|' ) ) }&lang=en&skin=vector-2022`;
				mainPageLayersGzipBytes = await fetchGzipBytes( loadUrl, !!reference );
			}
			const plainRequests = await plainPage.evaluate( layersRequests );
			await plainContext.close();
			if ( reference ) {
				reportGuard.gzip.push( { run: runIndex, status: ownerLayersModules.length ? 200 : null,
					encoding: ownerLayersModules.length ? 'gzip' : null, ownerRequests, plainRequests } );
			}

			runData.perf1 = {
				ownerPageLayersGzipBytes: ownerLayersGzipBytes,
				mainPageLayersGzipBytes: mainPageLayersGzipBytes,
				layersModuleLoadedOnMainPage: mainPageLayersModules.length > 0,
				ownerRequests, plainRequests,
				ownerLoadedModules: ownerLayersModules
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-1] Run ${ runIndex } result: owner=${ ownerLayersGzipBytes } B (${ ownerLayersModules.length } modules), main=${ mainPageLayersGzipBytes } B, onMain=${ mainPageLayersModules.length > 0 }` );

			// ---------------------------------------------------------------------
			// PERF-2: time from core img.layers-bound-file load to layer set painted (polled via rAF; no fallback)
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-2] Run ${ runIndex }: Measuring core image load to layer set paint...` );

			await page.goto( 'about:blank' );
			await page.evaluate( () => {
				performance.clearResourceTimings();
				performance.setResourceTimingBufferSize( 1000 );
				window.__perf2 = null;
			} );

			// Track core image, viewer module readiness, pinned rendition load and API timing before page scripts run.
			await page.addInitScript( {
				content: `
					(() => {
						if ( window.__perf2HookInstalled ) return;
						window.__perf2HookInstalled = true;
						performance.clearResourceTimings();
						performance.setResourceTimingBufferSize( 1000 );
						const expectedRenditionName = ${ JSON.stringify( file.name ) };
						window.__perf2 = {
							coreImgSrc: null,
							coreImgLoad: null,
							historyModuleReadyAt: null,
							pinnedImageSrc: null,
							pinnedImagePath: null,
							pinnedImageSetAt: null,
							pinnedImageLoadAt: null,
							pinnedImageDecodeStartAt: null,
							pinnedImageDecodedAt: null,
							pinnedImageErrorAt: null,
							pinnedImageDecodePromise: null
						};

						const recordHistoryModuleReady = () => {
							if ( window.__perf2.historyModuleReadyAt !== null ) return;
							const loader = window.mw && window.mw.loader;
							if ( loader && typeof loader.getState === 'function' &&
								loader.getState( 'ext.layers.history' ) === 'ready' ) {
								window.__perf2.historyModuleReadyAt = performance.now();
								return;
							}
							requestAnimationFrame( recordHistoryModuleReady );
						};
						requestAnimationFrame( recordHistoryModuleReady );

						const imageSrcDescriptor = Object.getOwnPropertyDescriptor( HTMLImageElement.prototype, 'src' );
						if ( imageSrcDescriptor && imageSrcDescriptor.configurable && imageSrcDescriptor.set ) {
							Object.defineProperty( HTMLImageElement.prototype, 'src', {
								configurable: imageSrcDescriptor.configurable,
								enumerable: imageSrcDescriptor.enumerable,
								get: imageSrcDescriptor.get,
								set( value ) {
									let isExpectedRendition = false;
									if ( typeof value === 'string' ) {
										try {
											const candidate = new URL( value, document.baseURI );
											isExpectedRendition = candidate.origin === location.origin &&
												decodeURIComponent( candidate.pathname ).includes( expectedRenditionName );
										} catch ( e ) {}
									}
									if ( window.__perf2 && !window.__perf2.pinnedImageSrc && isExpectedRendition ) {
										window.__perf2.pinnedImageSrc = new URL( value, document.baseURI ).href;
										window.__perf2.pinnedImagePath = new URL( value, document.baseURI ).pathname;
										window.__perf2.pinnedImageSetAt = performance.now();
										this.addEventListener( 'load', () => {
											window.__perf2.pinnedImageLoadAt = performance.now();
										}, { once: true } );
										this.addEventListener( 'error', () => {
											window.__perf2.pinnedImageErrorAt = performance.now();
										}, { once: true } );
										imageSrcDescriptor.set.call( this, value );
										if ( typeof this.decode === 'function' ) {
											window.__perf2.pinnedImageDecodeStartAt = performance.now();
											window.__perf2.pinnedImageDecodePromise = Promise.resolve().then( () => this.decode() ).then( () => {
												window.__perf2.pinnedImageDecodedAt = performance.now();
												return 'decoded';
											}, () => {
												window.__perf2.pinnedImageErrorAt = performance.now();
												return 'rejected';
											} );
										}
										return;
								}
									imageSrcDescriptor.set.call( this, value );
								}
							} );
						}

						const checkCoreImg = () => {
							const img = document.querySelector( 'img.layers-bound-file' );
							if ( img && !window.__perf2.coreImgSrc ) {
								window.__perf2.coreImgSrc = img.currentSrc || img.src || img.getAttribute( 'src' );
								if ( img.complete && img.naturalWidth > 0 ) {
									window.__perf2.coreImgLoad = performance.now();
								} else {
									img.addEventListener( 'load', () => {
										if ( !window.__perf2.coreImgLoad ) {
											window.__perf2.coreImgLoad = performance.now();
										}
									}, { once: true } );
								}
							}
						};
						const obs = new MutationObserver( checkCoreImg );
						obs.observe( document, { childList: true, subtree: true } );
						document.addEventListener( 'readystatechange', checkCoreImg );
						document.addEventListener( 'DOMContentLoaded', checkCoreImg );
					})();
				`
			} );

			const historyModuleRequests = [];
			const matchesHistoryModuleRequest = ( requestUrl ) => {
				try {
					const parsed = new URL( requestUrl );
					if ( parsed.origin + parsed.pathname !== base + '/load.php' ) {
						return false;
					}
					return parsed.searchParams.getAll( 'modules' ).some( modules =>
						containsResourceLoaderModule( modules, 'ext.layers.history' ) );
				} catch ( e ) {
					return false;
				}
			};
			const captureHistoryModuleRequest = ( request ) => {
				if ( matchesHistoryModuleRequest( request.url() ) ) {
					historyModuleRequests.push( request );
				}
			};
			page.on( 'request', captureHistoryModuleRequest );
			// Observing only after window.load can add unrelated resource waits to the first paint.
			await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }`, { waitUntil: 'commit' } );

			// Poll with requestAnimationFrame until pixel inside seeded solid probe rectangle is painted with its color
			const perf2Timing = await page.evaluate( async ( { fileName, loaderPath } ) => {
				return new Promise( ( resolve, reject ) => {
					const timeout = setTimeout( () => {
						reject( new Error( 'PERF-2 timeout: layer set was not painted within 30 seconds' ) );
					}, 30000 );
					let paintObserved = false;

					const toTiming = ( entry ) => entry ? {
						startTime: Number( entry.startTime.toFixed( 2 ) ),
						requestStart: Number( entry.requestStart.toFixed( 2 ) ),
						responseStart: Number( entry.responseStart.toFixed( 2 ) ),
						responseEnd: Number( entry.responseEnd.toFixed( 2 ) ),
						queueingMs: Number( ( entry.requestStart - entry.startTime ).toFixed( 2 ) ),
						waitingMs: Number( ( entry.responseStart - entry.requestStart ).toFixed( 2 ) ),
						downloadMs: Number( ( entry.responseEnd - entry.responseStart ).toFixed( 2 ) ),
						durationMs: Number( entry.duration.toFixed( 2 ) )
					} : null;

					const finishAfterPaint = async ( paintedTime ) => {
						// Preserve the sampled frame, then collect the complete resource timeline.
						if ( document.readyState !== 'complete' ) {
							await new Promise( done => window.addEventListener( 'load', done, { once: true } ) );
						}
						const decodePromise = window.__perf2?.pinnedImageDecodePromise;
						let decodePromiseStatus = 'unsupported';
						if ( decodePromise ) {
							let decodeWaitTimer;
							const decodeTimeout = new Promise( ( done ) => {
								decodeWaitTimer = setTimeout( () => done( 'timeout' ), 5000 );
							} );
							decodePromiseStatus = await Promise.race( [ decodePromise, decodeTimeout ] );
							clearTimeout( decodeWaitTimer );
					}
						clearTimeout( timeout );

						const resources = performance.getEntriesByType( 'resource' );
						let coreImgEntry = null;
						if ( window.__perf2?.coreImgSrc ) {
							coreImgEntry = performance.getEntriesByName( window.__perf2.coreImgSrc )[ 0 ];
						}
						if ( !coreImgEntry ) {
							coreImgEntry = resources.find( ( r ) => r.name.includes( '/thumb/' ) && r.name.includes( fileName ) ) ||
								resources.find( ( r ) => r.initiatorType === 'img' && r.name.includes( fileName ) );
						}
						const coreImgLoadTime = window.__perf2?.coreImgLoad || coreImgEntry?.responseEnd || null;
						const resourceLoaderTimings = resources.flatMap( entry => {
							try {
								const parsed = new URL( entry.name );
								if ( parsed.origin === location.origin && parsed.pathname === loaderPath ) {
									return [ { modules: parsed.searchParams.getAll( 'modules' ), timing: toTiming( entry ) } ];
								}
							} catch ( e ) {
								// Ignore malformed resource URLs in the timing witness.
							}
							return [];
						} );
						const lrEntry = resources.find( ( r ) => r.name.includes( 'action=layersread' ) ) || null;
						const layersreadTiming = toTiming( lrEntry );
						const pinnedImageSrc = window.__perf2?.pinnedImageSrc;
						const pinnedImageEntry = pinnedImageSrc ?
							performance.getEntriesByName( pinnedImageSrc, 'resource' )[ 0 ] || null : null;
						const pinnedImageTiming = toTiming( pinnedImageEntry );
						const layersreadDuration = layersreadTiming?.durationMs ?? null;

						resolve( {
							coreImgLoadTime,
							paintedTime,
							pageLoadTime: performance.getEntriesByType( 'navigation' )[ 0 ].loadEventStart,
							layersreadDuration,
							historyModuleReadyAt: window.__perf2?.historyModuleReadyAt ?? null,
							pinnedImageSetAt: window.__perf2?.pinnedImageSetAt ?? null,
							pinnedImagePath: window.__perf2?.pinnedImagePath ?? null,
							pinnedImageLoadAt: window.__perf2?.pinnedImageLoadAt ?? null,
							pinnedImageDecodeStartAt: window.__perf2?.pinnedImageDecodeStartAt ?? null,
							pinnedImageDecodedAt: window.__perf2?.pinnedImageDecodedAt ?? null,
							pinnedImageErrorAt: window.__perf2?.pinnedImageErrorAt ?? null,
							pinnedImageDecodePromiseStatus: decodePromiseStatus,
							resourceLoaderTimings,
							timeOrigin: performance.timeOrigin,
							layersreadTiming,
							pinnedImageTiming
						} );
					};

					const checkPainted = () => {
						if ( paintObserved ) return;
						const canvas = document.querySelector( '.layers-bound-file-view canvas' );
						if ( canvas && canvas.width > 0 && canvas.height > 0 ) {
							try {
								const ctx = canvas.getContext( '2d' );
								if ( ctx ) {
									const pixel = ctx.getImageData( 50, 50, 1, 1 ).data;
									if ( pixel[ 0 ] > 200 && pixel[ 1 ] < 50 && pixel[ 2 ] < 50 && pixel[ 3 ] > 200 ) {
										paintObserved = true;
										const paintedTime = performance.now();
										finishAfterPaint( paintedTime ).catch( ( error ) => {
											clearTimeout( timeout );
											reject( error );
										} );
										return;
									}
								}
							} catch ( e ) {}
						}
						requestAnimationFrame( checkPainted );
					};
					requestAnimationFrame( checkPainted );
				} );
			}, { fileName: file.name, loaderPath: new URL( base + '/load.php' ).pathname } );
			page.off( 'request', captureHistoryModuleRequest );
			const moduleEntry = perf2Timing.resourceLoaderTimings.find( entry => entry.modules.some( modules =>
				containsResourceLoaderModule( modules, 'ext.layers.history' ) ) );
			perf2Timing.moduleTiming = moduleEntry?.timing || null;
			perf2Timing.moduleTimingSource = moduleEntry ? 'resource-timing' : null;
			const observedHistoryModuleRequest = historyModuleRequests[ 0 ] || null;
			if ( observedHistoryModuleRequest ) {
				const timing = observedHistoryModuleRequest.timing();
				if ( timing.responseEnd >= 0 ) {
					const startTime = timing.startTime - perf2Timing.timeOrigin;
					perf2Timing.moduleTiming = {
						startTime: Number( startTime.toFixed( 2 ) ),
						requestStart: Number( ( startTime + timing.requestStart ).toFixed( 2 ) ),
						responseStart: Number( ( startTime + timing.responseStart ).toFixed( 2 ) ),
						responseEnd: Number( ( startTime + timing.responseEnd ).toFixed( 2 ) ),
						queueingMs: Number( timing.requestStart.toFixed( 2 ) ),
						waitingMs: Number( ( timing.responseStart - timing.requestStart ).toFixed( 2 ) ),
						downloadMs: Number( ( timing.responseEnd - timing.responseStart ).toFixed( 2 ) ),
						durationMs: Number( timing.responseEnd.toFixed( 2 ) )
					};
					perf2Timing.moduleTimingSource = 'playwright-request-event';
				}
			}

			if ( !perf2Timing.coreImgLoadTime || perf2Timing.coreImgLoadTime <= 0 ) {
				throw new Error( `PERF-2 failed: core img.layers-bound-file load timestamp could not be read (${ perf2Timing.coreImgLoadTime }); no fallback permitted` );
			}
			const perf2DurationMs = Number( ( perf2Timing.paintedTime - perf2Timing.coreImgLoadTime ).toFixed( 2 ) );
			if ( perf2DurationMs < 0 ) {
				throw new Error( `PERF-2 failed: painted time (${ perf2Timing.paintedTime }) preceded image load time (${ perf2Timing.coreImgLoadTime })` );
			}
			if ( perf2Timing.historyModuleReadyAt === null ||
				!perf2Timing.layersreadTiming || !perf2Timing.pinnedImageTiming ||
				perf2Timing.pinnedImageLoadAt === null || perf2Timing.pinnedImageDecodeStartAt === null ||
				!perf2Timing.pinnedImageDecodePromiseStatus ) {
				throw new Error( `PERF-2 failed: incomplete stage timeline (module ready ${ perf2Timing.historyModuleReadyAt }, layersread ${ Boolean( perf2Timing.layersreadTiming ) }, rendition path ${ perf2Timing.pinnedImagePath }, resource ${ Boolean( perf2Timing.pinnedImageTiming ) }, loaded ${ perf2Timing.pinnedImageLoadAt }, decode requested ${ perf2Timing.pinnedImageDecodeStartAt }, decode confirmed ${ perf2Timing.pinnedImageDecodedAt })` );
			}
			const pinnedImageLoadAfterResponseMs = Number( ( perf2Timing.pinnedImageLoadAt - perf2Timing.pinnedImageTiming.responseEnd ).toFixed( 2 ) );
			const pinnedImageDecodePromiseMs = perf2Timing.pinnedImageDecodedAt === null ? null :
				Number( ( perf2Timing.pinnedImageDecodedAt - perf2Timing.pinnedImageDecodeStartAt ).toFixed( 2 ) );
			const pinnedImageLoadToDecodeReadyMs = perf2Timing.pinnedImageDecodedAt === null ? null :
				Number( ( perf2Timing.pinnedImageDecodedAt - perf2Timing.pinnedImageLoadAt ).toFixed( 2 ) );
			const moduleRequestStartOffsetMs = perf2Timing.moduleTiming ?
				Number( ( perf2Timing.moduleTiming.startTime - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ) : null;
			const moduleResponseEndOffsetMs = perf2Timing.moduleTiming ?
				Number( ( perf2Timing.moduleTiming.responseEnd - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ) : null;
			const perf2Timeline = {
				coreImageLoadedAtMs: Number( perf2Timing.coreImgLoadTime.toFixed( 2 ) ),
				layerSetPaintedAtMs: Number( perf2Timing.paintedTime.toFixed( 2 ) ),
				pageLoadedAtMs: Number( perf2Timing.pageLoadTime.toFixed( 2 ) ),
				imageLoadToPaintedMs: perf2DurationMs,
				historyModule: {
					requestObserved: Boolean( perf2Timing.moduleTiming ),
					requestTimingSource: perf2Timing.moduleTimingSource || 'no-observable-network-request',
					request: perf2Timing.moduleTiming,
					readyAtMs: Number( perf2Timing.historyModuleReadyAt.toFixed( 2 ) ),
					readyAfterResponseMs: perf2Timing.moduleTiming ?
						Number( ( perf2Timing.historyModuleReadyAt - perf2Timing.moduleTiming.responseEnd ).toFixed( 2 ) ) : null
				},
				layersread: perf2Timing.layersreadTiming,
				pinnedRendition: {
					request: perf2Timing.pinnedImageTiming,
					assignedAtMs: Number( perf2Timing.pinnedImageSetAt.toFixed( 2 ) ),
					loadedAtMs: Number( perf2Timing.pinnedImageLoadAt.toFixed( 2 ) ),
					decodePromiseRequestedAtMs: Number( perf2Timing.pinnedImageDecodeStartAt.toFixed( 2 ) ),
					decodePromiseResolvedAtMs: perf2Timing.pinnedImageDecodedAt === null ? null : Number( perf2Timing.pinnedImageDecodedAt.toFixed( 2 ) ),
					responseToLoadMs: pinnedImageLoadAfterResponseMs,
					decodePromiseStatus: perf2Timing.pinnedImageDecodePromiseStatus,
					decodePromiseRequestToReadyMs: pinnedImageDecodePromiseMs,
					loadToDecodeReadyMs: pinnedImageLoadToDecodeReadyMs
				},
				stageOffsetsFromCoreImageLoadMs: {
					historyModuleRequestStart: moduleRequestStartOffsetMs,
					historyModuleResponseEnd: moduleResponseEndOffsetMs,
					historyModuleReady: Number( ( perf2Timing.historyModuleReadyAt - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					layersreadRequestStart: Number( ( perf2Timing.layersreadTiming.startTime - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					layersreadResponseEnd: Number( ( perf2Timing.layersreadTiming.responseEnd - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					pinnedRenditionRequestStart: Number( ( perf2Timing.pinnedImageTiming.startTime - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					pinnedRenditionLoaded: Number( ( perf2Timing.pinnedImageLoadAt - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					pinnedRenditionDecodePromiseResolved: perf2Timing.pinnedImageDecodedAt === null ? null : Number( ( perf2Timing.pinnedImageDecodedAt - perf2Timing.coreImgLoadTime ).toFixed( 2 ) ),
					firstPaint: perf2DurationMs
				}
			};
			runData.perf2 = {
				imageLoadToPaintedMs: perf2DurationMs,
				layersreadDurationMs: perf2Timing.layersreadDuration,
				timeline: perf2Timeline
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-2] Run ${ runIndex } result: ${ perf2DurationMs } ms (module request ${ perf2Timing.moduleTiming ? `+${ moduleRequestStartOffsetMs } ms via ${ perf2Timing.moduleTimingSource }` : 'not observed' } / ready +${ perf2Timeline.stageOffsetsFromCoreImageLoadMs.historyModuleReady } ms; layersread ${ perf2Timing.layersreadDuration } ms: queue ${ perf2Timing.layersreadTiming.queueingMs }, wait ${ perf2Timing.layersreadTiming.waitingMs }, download ${ perf2Timing.layersreadTiming.downloadMs }; pinned rendition loaded +${ perf2Timeline.stageOffsetsFromCoreImageLoadMs.pinnedRenditionLoaded } ms, response-to-load ${ pinnedImageLoadAfterResponseMs } ms, decode-promise request-to-ready ${ pinnedImageDecodePromiseMs } ms; first paint +${ perf2DurationMs } ms)` );
			// eslint-disable-next-line no-console
			console.log( `[PERF-2 TIMELINE] ${ JSON.stringify( perf2Timeline ) }` );

			// ---------------------------------------------------------------------
			// PERF-3: time from pressing edit link to editor instance ready + canvas visible
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-3] Run ${ runIndex }: Measuring edit link click to editor ready...` );

			await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
			const editLink = await editSlideLink( p1SlideSurface.id );

			const tEdit0 = Date.now();
			await Promise.all( [
				page.waitForNavigation(),
				editLink.click()
			] );

			await page.waitForFunction( () => {
				const inst = window.layersEditorInstance;
				return inst &&
					inst.apiManager?.pageOwnedDrafts?.ready === true &&
					( document.querySelector( '.layers-editor-canvas canvas' ) !== null ||
					( inst.canvasManager?.canvas && inst.canvasManager.canvas.offsetParent !== null ) );
			} );
			const perf3DurationMs = Date.now() - tEdit0;
			runData.perf3 = {
				editLinkToEditorReadyMs: perf3DurationMs
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-3] Run ${ runIndex } result: ${ perf3DurationMs } ms` );

			// ---------------------------------------------------------------------
			// PERF-4: FPS while dragging 1 layer for 2s in a layer set with 100 layers; typing delay
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-4] Run ${ runIndex }: Measuring 100-layer drag FPS and typing latency...` );

			// Generate 99 rectangles + 1 textbox layer = 100 layers total
			const hundredLayers = [];
			for ( let i = 0; i < 99; i++ ) {
				hundredLayers.push( {
					id: `rect_${ i }`,
					type: 'rectangle',
					x: ( i % 10 ) * 70 + 20,
					y: Math.floor( i / 10 ) * 50 + 20,
					width: 50,
					height: 35,
					fill: i % 2 === 0 ? '#ff5500' : '#00aa55',
					strokeWidth: 1,
					stroke: '#000000'
				} );
			}
			const p4Textbox = {
				id: 'perf4_textbox',
				type: 'textbox',
				x: 500,
				y: 40,
				width: 220,
				height: 80,
				text: '',
				fontSize: 16,
				fontFamily: 'Arial, sans-serif',
				color: '#000000',
				textAlign: 'left',
				verticalAlign: 'top',
				lineHeight: 1.2,
				stroke: 'transparent',
				strokeWidth: 0,
				fill: '#ffffff',
				cornerRadius: 0,
				padding: 8
			};
			hundredLayers.push( p4Textbox );

			const p4Surface = {
				id: 'perf4_hundred',
				kind: 'slide',
				label: 'perf4_hundred',
				canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
				layers: hundredLayers,
				readingOrder: hundredLayers.map( ( l ) => l.id )
			};
			const p4Snapshot = {
				schemaVersion: 1,
				surfaces: [ ...knownBaselineSnapshot.surfaces, p4Surface ]
			};
			const p4Wikitext = `${ knownBaselineMainText }\n\n{{#Slide:perf4_hundred}}`;

			const p4Pub = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( p4Snapshot ),
				maintext: p4Wikitext,
				summary: `Benchmark Run ${ runIndex }: seed 100 layers (99 rects + 1 textbox) for PERF-4/5`,
				token: csrfToken
			}, true );
			expect( p4Pub.layerspublish?.result ).toBe( 'Success' );
			lastOwnedRevision = p4Pub.layerspublish.revid;
			const hundredBaseRevId = lastOwnedRevision;

			// Open editor on the layer set with 100 layers
			await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );
			const p4EditLink = await editSlideLink( p4Surface.id );
			await Promise.all( [ page.waitForNavigation(), p4EditLink.click() ] );
			await page.waitForFunction( () => window.layersEditorInstance?.stateManager?.get( 'layers' )?.length === 100 );

			// Select layer 0 (rectangle 0)
			await page.locator( '.layer-item:not(.background-layer-item)' ).first().click();

			const initialLayer = await page.evaluate( () => {
				const inst = window.layersEditorInstance;
				const selectedIds = inst.stateManager.get( 'selectedLayerIds' ) || [];
				const layers = inst.stateManager.get( 'layers' );
				const l = layers.find( ( layer ) => layer.id === selectedIds[ 0 ] ) || layers[ 0 ];
				return { id: l.id, x: l.x, y: l.y, width: l.width, height: l.height };
			} );

			// Measure FPS over 2 seconds of dragging (no fallback; fail if no canvas)
			const dragFps = await page.evaluate( async ( targetLayer ) => {
				const inst = window.layersEditorInstance;
				const cm = inst?.canvasManager;
				const canvas = cm?.canvas || document.querySelector( '.layers-canvas' ) || document.querySelector( 'canvas' );
				if ( !canvas ) {
					throw new Error( 'PERF-4 dragging failed: canvas element not found (no fallback permitted)' );
				}
				const rect = canvas.getBoundingClientRect();
				const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
				const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;

				if ( cm.currentTool !== 'pointer' && typeof cm.setTool === 'function' ) {
					cm.setTool( 'pointer' );
				}

				// Center of layer in client coordinates
				const startCanvasX = targetLayer.x + targetLayer.width / 2;
				const startCanvasY = targetLayer.y + targetLayer.height / 2;
				const clientStartX = rect.left + startCanvasX / scaleX;
				const clientStartY = rect.top + startCanvasY / scaleY;

				let frameCount = 0;
				let running = true;
				const loop = () => {
					if ( running ) {
						frameCount++;
						requestAnimationFrame( loop );
					}
				};
				requestAnimationFrame( loop );

				const fireEvent = ( type, clientX, clientY ) => {
					canvas.dispatchEvent( new PointerEvent( type === 'mousedown' ? 'pointerdown' : ( type === 'mouseup' ? 'pointerup' : 'pointermove' ), {
						clientX, clientY, bubbles: true, cancelable: true, pointerId: 1
					} ) );
					canvas.dispatchEvent( new MouseEvent( type, {
						clientX, clientY, bubbles: true, cancelable: true, button: 0, buttons: type === 'mouseup' ? 0 : 1
					} ) );
				};

				fireEvent( 'mousedown', clientStartX, clientStartY );

				const startTime = performance.now();
				let curX = clientStartX;
				let curY = clientStartY;
				while ( performance.now() - startTime < 2000 ) {
					const el = performance.now() - startTime;
					curX = clientStartX + 50 + Math.sin( el / 80 ) * 30;
					curY = clientStartY + 50 + Math.cos( el / 80 ) * 30;
					fireEvent( 'mousemove', curX, curY );
					await new Promise( ( res ) => setTimeout( res, 16 ) );
				}
				fireEvent( 'mouseup', curX, curY );
				running = false;

				return Number( ( frameCount / 2 ).toFixed( 1 ) );
			}, initialLayer );

			// Assert afterwards that the layer's position in stateManager changed
			const movedLayer = await page.evaluate( ( id ) => {
				const layers = window.layersEditorInstance.stateManager.get( 'layers' );
				return layers.find( ( l ) => l.id === id );
			}, initialLayer.id );
			expect( movedLayer.x !== initialLayer.x || movedLayer.y !== initialLayer.y ).toBe( true );

			// -----------------------------------------------------------------
			// Resizing: 2 seconds of resizing via bottom-right ('se') handle
			// -----------------------------------------------------------------
			const layerBeforeResize = await page.evaluate( ( id ) => {
				const layers = window.layersEditorInstance.stateManager.get( 'layers' );
				const l = layers.find( ( layer ) => layer.id === id );
				return { id: l.id, width: l.width, height: l.height };
			}, movedLayer.id );

			const resizeFps = await page.evaluate( async ( targetLayer ) => {
				const inst = window.layersEditorInstance;
				const cm = inst?.canvasManager;
				const canvas = cm?.canvas || document.querySelector( '.layers-canvas' ) || document.querySelector( 'canvas' );
				if ( !canvas ) {
					throw new Error( 'PERF-4 resizing failed: canvas element not found (no fallback permitted)' );
				}
				const rect = canvas.getBoundingClientRect();
				const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
				const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;

				if ( cm.currentTool !== 'pointer' && typeof cm.setTool === 'function' ) {
					cm.setTool( 'pointer' );
				}

				// Ensure selection handles are drawn and registered
				if ( typeof cm.renderLayers === 'function' && inst.editor?.layers ) {
					cm.renderLayers( inst.editor.layers );
				}

				const handles = ( cm.renderer && typeof cm.renderer.getHandles === 'function' ?
					cm.renderer.getHandles() :
					cm.renderer?.selectionHandles ) || cm.selectionHandles || [];
				const seHandle = handles.find( ( h ) => h.type === 'se' && ( !h.layerId || h.layerId === targetLayer.id ) );
				if ( !seHandle ) {
					throw new Error( `PERF-4 resizing failed: bottom-right (se) handle not found in SelectionRenderer (handles: ${ handles.map( ( h ) => h.type ).join( ',' ) })` );
				}

				const handleCanvasX = seHandle.x + seHandle.width / 2;
				const handleCanvasY = seHandle.y + seHandle.height / 2;
				const hit = cm.hitTestController ?
					cm.hitTestController.hitTestSelectionHandles( { x: handleCanvasX, y: handleCanvasY } ) :
					cm.hitTestSelectionHandles( { x: handleCanvasX, y: handleCanvasY } );
				if ( !hit || hit.type !== 'se' ) {
					throw new Error( `PERF-4 resizing failed: HitTestController did not hit 'se' handle at (${ handleCanvasX }, ${ handleCanvasY }), got ${ hit?.type }` );
				}

				const clientStartX = rect.left + handleCanvasX / scaleX;
				const clientStartY = rect.top + handleCanvasY / scaleY;

				let frameCount = 0;
				let running = true;
				const loop = () => {
					if ( running ) {
						frameCount++;
						requestAnimationFrame( loop );
					}
				};
				requestAnimationFrame( loop );

				const fireEvent = ( type, clientX, clientY ) => {
					canvas.dispatchEvent( new PointerEvent( type === 'mousedown' ? 'pointerdown' : ( type === 'mouseup' ? 'pointerup' : 'pointermove' ), {
						clientX, clientY, bubbles: true, cancelable: true, pointerId: 1
					} ) );
					canvas.dispatchEvent( new MouseEvent( type, {
						clientX, clientY, bubbles: true, cancelable: true, button: 0, buttons: type === 'mouseup' ? 0 : 1
					} ) );
				};

				fireEvent( 'mousedown', clientStartX, clientStartY );

				const startTime = performance.now();
				let curX = clientStartX;
				let curY = clientStartY;
				while ( performance.now() - startTime < 2000 ) {
					const el = performance.now() - startTime;
					curX = clientStartX + 40 + Math.sin( el / 80 ) * 20;
					curY = clientStartY + 40 + Math.cos( el / 80 ) * 20;
					fireEvent( 'mousemove', curX, curY );
					await new Promise( ( res ) => setTimeout( res, 16 ) );
				}
				fireEvent( 'mouseup', curX, curY );
				running = false;

				return Number( ( frameCount / 2 ).toFixed( 1 ) );
			}, layerBeforeResize );

			// Assert afterwards that the layer's width and height in stateManager changed
			const resizedLayer = await page.evaluate( ( id ) => {
				const layers = window.layersEditorInstance.stateManager.get( 'layers' );
				const l = layers.find( ( layer ) => layer.id === id );
				return { id: l.id, width: l.width, height: l.height };
			}, layerBeforeResize.id );
			expect( resizedLayer.width !== layerBeforeResize.width ).toBe( true );
			expect( resizedLayer.height !== layerBeforeResize.height ).toBe( true );

			// -----------------------------------------------------------------
			// Panning: 2 seconds of panning via middle button drag
			// -----------------------------------------------------------------
			const initialPan = await page.evaluate( () => {
				const cm = window.layersEditorInstance.canvasManager;
				return { panX: cm.panX || 0, panY: cm.panY || 0 };
			} );

			const panFps = await page.evaluate( async () => {
				const inst = window.layersEditorInstance;
				const cm = inst?.canvasManager;
				const canvas = cm?.canvas || document.querySelector( '.layers-canvas' ) || document.querySelector( 'canvas' );
				if ( !canvas ) {
					throw new Error( 'PERF-4 panning failed: canvas element not found (no fallback permitted)' );
				}
				const rect = canvas.getBoundingClientRect();
				const startX = rect.left + rect.width / 2;
				const startY = rect.top + rect.height / 2;

				let frameCount = 0;
				let running = true;
				const loop = () => {
					if ( running ) {
						frameCount++;
						requestAnimationFrame( loop );
					}
				};
				requestAnimationFrame( loop );

				const firePanEvent = ( type, clientX, clientY ) => {
					canvas.dispatchEvent( new PointerEvent( type === 'mousedown' ? 'pointerdown' : ( type === 'mouseup' ? 'pointerup' : 'pointermove' ), {
						clientX, clientY, bubbles: true, cancelable: true, pointerId: 1, button: 1, buttons: type === 'mouseup' ? 0 : 4
					} ) );
					canvas.dispatchEvent( new MouseEvent( type, {
						clientX, clientY, bubbles: true, cancelable: true, button: 1, buttons: type === 'mouseup' ? 0 : 4
					} ) );
				};

				firePanEvent( 'mousedown', startX, startY );

				const startTime = performance.now();
				let curX = startX;
				let curY = startY;
				while ( performance.now() - startTime < 2000 ) {
					const el = performance.now() - startTime;
					curX = startX + 50 + Math.sin( el / 80 ) * 30;
					curY = startY + 50 + Math.cos( el / 80 ) * 30;
					firePanEvent( 'mousemove', curX, curY );
					await new Promise( ( res ) => setTimeout( res, 16 ) );
				}
				firePanEvent( 'mouseup', curX, curY );
				running = false;

				return Number( ( frameCount / 2 ).toFixed( 1 ) );
			} );

			// Assert afterwards that canvasManager.panX or panY changed
			const movedPan = await page.evaluate( () => {
				const cm = window.layersEditorInstance.canvasManager;
				return { panX: cm.panX || 0, panY: cm.panY || 0 };
			} );
			expect( movedPan.panX !== initialPan.panX || movedPan.panY !== initialPan.panY ).toBe( true );

			// Typing: start inline editing on the textbox layer
			await page.evaluate( ( tbId ) => {
				const inst = window.layersEditorInstance;
				const tb = inst.stateManager.get( 'layers' ).find( ( l ) => l.id === tbId );
				inst.canvasManager.inlineTextEditor.startEditing( tb );
			}, p4Textbox.id );

			await page.waitForFunction( () => {
				const el = window.layersEditorInstance?.canvasManager?.inlineTextEditor?.editorElement;
				return el !== null && el !== undefined;
			} );

			// Measure typing latency inside the page without Playwright round-trip
			await page.evaluate( () => {
				window.__perf4_latencies = [];
				const ite = window.layersEditorInstance.canvasManager.inlineTextEditor;
				const el = ite.editorElement.querySelector( '[contenteditable="true"]' ) || ite.editorElement;
				el.focus();

				// While editing, the reader sees the editor element; the layer's text is a debounced copy.
				const visibleText = () => ( el.isContentEditable ? el.textContent : el.value ) || '';
				let expectedCharCount = 0;
				el.addEventListener( 'keydown', ( e ) => {
					// Only measure printable single characters
					if ( e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey ) {
						const t0 = performance.now();
						expectedCharCount++;
						const targetLength = expectedCharCount;

						const poll = () => {
							if ( visibleText().length >= targetLength ) {
								// This frame paints the character; a task posted from its callback runs after that paint.
								const channel = new MessageChannel();
								channel.port1.onmessage = () => {
									window.__perf4_latencies.push( Number( ( performance.now() - t0 ).toFixed( 2 ) ) );
								};
								channel.port2.postMessage( null );
								return;
							}
							requestAnimationFrame( poll );
						};
						requestAnimationFrame( poll );
					}
				}, { capture: true } );
			} );

			// Type all 20 characters with page.keyboard
			const testChars = 'TypingBenchmark12345'.split( '' );
			expect( testChars.length ).toBe( 20 );

			for ( const ch of testChars ) {
				await page.keyboard.type( ch );
				await page.waitForTimeout( 50 );
			}

			// Wait until all 20 character latencies have been recorded inside the page
			await page.waitForFunction( () => ( window.__perf4_latencies || [] ).length === 20, { timeout: 10000 } );

			const typingLatencies = await page.evaluate( () => window.__perf4_latencies );
			if ( !Array.isArray( typingLatencies ) || typingLatencies.length !== 20 ) {
				throw new Error( `PERF-4 typing failed: expected exactly 20 latencies, recorded ${ typingLatencies?.length }` );
			}

			// The characters must also have reached the layer, or the editor was not really typing into it.
			await page.waitForFunction( () => window.layersEditorInstance.canvasManager.inlineTextEditor.editingLayer?.text === 'TypingBenchmark12345' );

			const typingMedianMs = median( typingLatencies );
			const typingWorstMs = Math.max( ...typingLatencies );

			// Finish inline text editing cleanly
			await page.evaluate( () => {
				window.layersEditorInstance?.canvasManager?.inlineTextEditor?.finishEditing( true );
			} );

			runData.perf4 = {
				dragFramesPerSecond: dragFps,
				resizeFramesPerSecond: resizeFps,
				panFramesPerSecond: panFps,
				typingDelayMedianMs: typingMedianMs,
				typingDelayWorstMs: typingWorstMs
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-4] Run ${ runIndex } result: dragFPS=${ dragFps }, resizeFPS=${ resizeFps }, panFPS=${ panFps }, typingMedian=${ typingMedianMs } ms, typingWorst=${ typingWorstMs } ms` );

			// ---------------------------------------------------------------------
			// PERF-5: browser Save timing for an edited layer set with 100 layers;
			//         time to open previous revision in Special:ViewLayersPage
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-5] Run ${ runIndex }: Measuring publish time and Special:ViewLayersPage open time...` );

			// Select layer 0 and make 1 property change
			await page.locator( '.layer-item:not(.background-layer-item)' ).first().click();
			const strokeField = page.locator( '.property-field' ).filter( {
				has: page.locator( 'label', { hasText: 'Stroke Width' } )
			} ).first().locator( 'input' );
			if ( await strokeField.count() > 0 ) {
				await strokeField.fill( '5' );
				await strokeField.dispatchEvent( 'change' );
			} else {
				await page.evaluate( () => {
					const layers = window.layersEditorInstance.stateManager.get( 'layers' );
					layers[ 0 ].strokeWidth = 5;
					window.layersEditorInstance.markDirty();
				} );
			}

			if ( reference ) { await cdp.send( 'Fetch.disable' ); browserSave = true; }
			let editorSave;
			try {
				editorSave = await saveBenchmarkEditor( page, api, `${ base }/api.php`,
					{ owner, pageId, revisionId: hundredBaseRevId, ...( reference ? { reference: true,
						referenceTag: tag ? `save-${ hundredBaseRevId }-${ tag }` : undefined } : {} ) },
					() => page.locator( '.save-button' ).click() );
			} finally {
				if ( reference ) { browserSave = false; await enableGuard(); }
			}
			if ( reference ) { guardedParent = editorSave.revisionId; }
			lastOwnedRevision = editorSave.revisionId;
			const publishDurationMs = editorSave.durationMs;

			// Measure time to open previous revision in Special:ViewLayersPage
			if ( tag ) { await page.setExtraHTTPHeaders( { 'x-layers-perf5': `view-${ hundredBaseRevId }-${ tag }` } ); }
			const tView0 = performance.now();
			await page.goto( `${ base }/index.php?title=Special:ViewLayersPage&owner=${ encodeURIComponent( owner ) }&revid=${ hundredBaseRevId }&surface=${ p4Surface.id }` );
			await page.locator( '#layers-history-container canvas' ).waitFor( { state: 'visible', timeout: 30000 } );
			const tView1 = performance.now();
			if ( tag ) { await page.setExtraHTTPHeaders( {} ); }
			const viewPrevRevDurationMs = Number( ( tView1 - tView0 ).toFixed( 2 ) );

			runData.perf5 = {
				layersPublishResponseTimeMs: publishDurationMs,
				viewPreviousRevisionInSpecialPageMs: viewPrevRevDurationMs,
				editorSave: { pageId, seedRevisionId: hundredBaseRevId, revisionId: editorSave.revisionId,
					parentRevisionId: editorSave.parentId }
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-5] Run ${ runIndex } browser timings: Save click to decoded response=${ publishDurationMs } ms, historical navigation to visible canvas=${ viewPrevRevDurationMs } ms` );

			// ---------------------------------------------------------------------
			// PERF-6: long tasks on page with 20 slide layer sets (buffered: true; wait until all are painted)
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-6] Run ${ runIndex }: Measuring long tasks on page with 20 slide layer sets...` );

			const twentySurfaces = [];
			const twentyEmbeds = [];
			for ( let i = 0; i < 20; i++ ) {
				const sId = `perf6_slide_${ i }`;
				twentySurfaces.push( {
					id: sId,
					kind: 'slide',
					label: sId,
					canvas: { width: 400, height: 300, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
					layers: [ { id: `txt_${ i }`, type: 'text', x: 20, y: 20, text: `Layer set ${ i } content` } ],
					readingOrder: [ `txt_${ i }` ]
				} );
				twentyEmbeds.push( `{{#Slide:${ sId }}}` );
			}
			const p6Snapshot = {
				schemaVersion: 1,
				surfaces: [ ...knownBaselineSnapshot.surfaces, ...twentySurfaces ]
			};
			const p6Wikitext = `${ knownBaselineMainText }\n\n== Twenty Slide Layer Sets ==\n` + twentyEmbeds.join( '\n\n' );

			const p6Pub = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( p6Snapshot ),
				maintext: p6Wikitext,
				summary: `Benchmark Run ${ runIndex }: seed 20 slide layer sets for PERF-6`,
				token: csrfToken
			}, true );
			expect( p6Pub.layerspublish?.result ).toBe( 'Success' );
			lastOwnedRevision = p6Pub.layerspublish.revid;

			// Register once. Each navigation starts with a new observer and task list.
			if ( runIndex === 1 ) {
				await page.addInitScript( () => {
					if ( !window.PerformanceObserver?.supportedEntryTypes?.includes( 'longtask' ) ) {
						return;
					}
					window.__perf6_longTasks = [];
					window.__perf6_observer = new PerformanceObserver( ( list ) => {
						window.__perf6_longTasks.push( ...list.getEntries() );
					} );
					window.__perf6_observer.observe( { type: 'longtask', buffered: true } );
				} );
			}

			await page.goto( `${ base }/index.php?title=${ encodeURIComponent( owner ) }` );

			// Offscreen vector slides must remain unpainted until visited.
			await page.waitForFunction( () => {
				const canvases = document.querySelectorAll( '.layers-bound-slide canvas' );
				return canvases.length === 20 && Array.from( canvases ).some( ( canvas ) => {
					const bounds = canvas.getBoundingClientRect();
					return bounds.bottom > 0 && bounds.top < innerHeight &&
						canvas.getContext( '2d' ).getImageData( 10, 10, 1, 1 ).data[ 3 ] > 0;
				} );
			} );
			const initialSlidePaint = await page.evaluate( () =>
				Array.from( document.querySelectorAll( '.layers-bound-slide canvas' ), ( canvas ) => {
					const bounds = canvas.getBoundingClientRect();
					return { inViewport: bounds.bottom > 0 && bounds.top < innerHeight,
						painted: canvas.getContext( '2d' ).getImageData( 10, 10, 1, 1 ).data[ 3 ] > 0 };
				} ) );
			expect( initialSlidePaint.some( ( row ) => !row.inViewport ) ).toBe( true );
			expect( initialSlidePaint.filter( ( row ) => !row.inViewport && row.painted ) ).toHaveLength( 0 );
			const slideCanvases = page.locator( '.layers-bound-slide canvas' );
			for ( let index = 0; index < await slideCanvases.count(); index++ ) {
				await slideCanvases.nth( index ).scrollIntoViewIfNeeded();
				await page.waitForFunction( ( i ) => {
					const canvas = document.querySelectorAll( '.layers-bound-slide canvas' )[ i ];
					return canvas.getContext( '2d' ).getImageData( 10, 10, 1, 1 ).data[ 3 ] > 0;
				}, index );
			}

			// All 20 visited layer sets must be painted before reading task entries.
			await page.waitForFunction( () => {
				const canvases = document.querySelectorAll( '.layers-bound-slide canvas' );
				if ( canvases.length < 20 ) return false;
				for ( const c of canvases ) {
					if ( !c.width || !c.height ) return false;
					try {
						const ctx = c.getContext( '2d' );
						if ( !ctx ) return false;
						// Pixel must have alpha > 0 indicating it has been drawn
						const pixel = ctx.getImageData( 10, 10, 1, 1 ).data;
						if ( pixel[ 3 ] === 0 ) return false;
					} catch ( e ) {
						return false;
					}
				}
				return true;
			}, undefined, { timeout: 45000 } );

			// Allow a frame for any active task to conclude
			await page.evaluate( () => new Promise( ( resolve ) => requestAnimationFrame( () => setTimeout( resolve, 50 ) ) ) );

			const longTasksData = await page.evaluate( () => {
				if ( !window.__perf6_observer ) {
					throw new Error( 'Long task observation unavailable' );
				}
				const tasks = window.__perf6_longTasks.concat( window.__perf6_observer.takeRecords() );
				const count = tasks.length;
				const durations = tasks.map( ( t ) => t.duration );
				const totalMs = Number( durations.reduce( ( a, b ) => a + b, 0 ).toFixed( 2 ) );
				const maxMs = Number( ( durations.length ? Math.max( ...durations ) : 0 ).toFixed( 2 ) );
				return { count, totalDurationMs: totalMs, maxDurationMs: maxMs };
			} );

			runData.perf6 = {
				deferredSlides: initialSlidePaint.filter( ( row ) => !row.inViewport && !row.painted ).length,
				longTaskCount: longTasksData.count,
				totalLongTaskDurationMs: longTasksData.totalDurationMs,
				maxLongTaskDurationMs: longTasksData.maxDurationMs
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-6] Run ${ runIndex } result: count=${ longTasksData.count }, total=${ longTasksData.totalDurationMs } ms, max=${ longTasksData.maxDurationMs } ms` );

			// ---------------------------------------------------------------------
			// PERF-7: layers slot size (rvprop=slotsize&rvslots=layers) across 2 revisions
			// ---------------------------------------------------------------------
			// eslint-disable-next-line no-console
			console.log( `[PERF-7] Run ${ runIndex }: Measuring layers slot sizes with a 200 KB image layer...` );

			// Synthetic storage payload only. It is never decoded as a PNG.
			const rawPngHeader = Buffer.from( '\x89PNG\r\n\x1a\n', 'binary' );
			const rawPadding = Buffer.alloc( 150000, 0 );
			const rawPngBuffer = Buffer.concat( [ rawPngHeader, rawPadding ] );
			const dataUri200KB = 'data:image/png;base64,' + rawPngBuffer.toString( 'base64' );

			const p7SurfaceRev1 = {
				id: 'perf7_hybrid',
				kind: 'slide',
				label: 'perf7_hybrid',
				canvas: { width: 800, height: 600, backgroundColor: '#ffffff', backgroundVisible: true, backgroundOpacity: 1 },
				layers: [
					{
						id: 'img_200k',
						type: 'image',
						x: 10,
						y: 10,
						width: 200,
						height: 200,
						src: dataUri200KB
					},
					{
						id: 'txt_probe',
						type: 'text',
						x: 220,
						y: 20,
						text: 'Revision 1 initial text layer'
					}
				],
				readingOrder: [ 'img_200k', 'txt_probe' ]
			};

			const p7SnapshotRev1 = {
				schemaVersion: 1,
				surfaces: [ ...knownBaselineSnapshot.surfaces, p7SurfaceRev1 ]
			};
			const p7Wikitext = `${ knownBaselineMainText }\n\n{{#Slide:perf7_hybrid}}`;

			// Revision 1
			const pubP7Rev1 = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( p7SnapshotRev1 ),
				maintext: p7Wikitext,
				summary: `Benchmark Run ${ runIndex }: PERF-7 rev 1 with 200KB image layer`,
				token: csrfToken
			}, true );
			expect( pubP7Rev1.layerspublish?.result ).toBe( 'Success' );
			const p7RevId1 = pubP7Rev1.layerspublish.revid;
			lastOwnedRevision = p7RevId1;

			// Revision 2: change only the text layer
			const p7SurfaceRev2 = {
				...p7SurfaceRev1,
				layers: [
					p7SurfaceRev1.layers[ 0 ], // 200KB image layer unchanged
					{
						...p7SurfaceRev1.layers[ 1 ],
						text: 'Revision 2 changed text layer'
					}
				]
			};
			const p7SnapshotRev2 = {
				schemaVersion: 1,
				surfaces: [ ...knownBaselineSnapshot.surfaces, p7SurfaceRev2 ]
			};

			const pubP7Rev2 = await api( {
				action: 'layerspublish',
				owner,
				pageid: String( pageId ),
				baserevid: String( lastOwnedRevision ),
				data: JSON.stringify( p7SnapshotRev2 ),
				maintext: p7Wikitext,
				summary: `Benchmark Run ${ runIndex }: PERF-7 rev 2 text edit with 200KB image layer`,
				token: csrfToken
			}, true );
			expect( pubP7Rev2.layerspublish?.result ).toBe( 'Success' );
			const p7RevId2 = pubP7Rev2.layerspublish.revid;
			lastOwnedRevision = p7RevId2;

			// Query layers slot sizes (rvprop=slotsize&rvslots=layers)
			const revSlotsQuery = await api( {
				action: 'query',
				prop: 'revisions',
				rvprop: 'ids|slotsize|content',
				rvslots: 'layers',
				revids: `${ p7RevId1 }|${ p7RevId2 }`
			} );
			const revsList = revSlotsQuery.query.pages[ 0 ].revisions;
			const r1Data = revsList.find( ( r ) => r.revid === p7RevId1 );
			const r2Data = revsList.find( ( r ) => r.revid === p7RevId2 );
			const slotSize1 = r1Data?.slots?.layers?.size || 0;
			const slotSize2 = r2Data?.slots?.layers?.size || 0;
			expect( slotSize1 ).toBeGreaterThan( 0 );
			expect( slotSize2 ).toBeGreaterThan( 0 );
			expect( r2Data.parentid ).toBe( p7RevId1 );
			const storedLayers = ( rev ) => JSON.parse( rev.slots.layers.content )
				.surfaces.find( ( surface ) => surface.id === 'perf7_hybrid' ).layers;
			const imageSource = ( rev ) => storedLayers( rev ).find( ( layer ) => layer.id === 'img_200k' ).src;
			const label = ( rev ) => storedLayers( rev ).find( ( layer ) => layer.id === 'txt_probe' ).text;
			expect( label( r2Data ) ).not.toBe( label( r1Data ) );
			const duplicated = imageSource( r1Data ) === dataUri200KB && imageSource( r2Data ) === dataUri200KB;
			const slotSizeDelta = slotSize2 - slotSize1;

			runData.perf7 = {
				duplicatedImageBytes: duplicated ? Buffer.byteLength( dataUri200KB ) : 0,
				revision1SlotSizeBytes: slotSize1,
				revision2SlotSizeBytes: slotSize2,
				slotSizeDeltaBytes: slotSizeDelta
			};
			// eslint-disable-next-line no-console
			console.log( `[PERF-7] Run ${ runIndex } result: rev1Slot=${ slotSize1 } B, rev2Slot=${ slotSize2 } B, delta=${ slotSizeDelta } B` );

			runResults.push( runData );
		}

		// ---------------------------------------------------------------------
		// Calculate Medians
		// ---------------------------------------------------------------------
		const laterRuns = runResults.slice( 1 );
		const warmMedian = ( fn ) => median( laterRuns.map( fn ) );

		const medians = {
			'PERF-1': {
				ownerPageLayersGzipBytesMedian: median( runResults.map( ( r ) => r.perf1.ownerPageLayersGzipBytes ) ),
				mainPageLayersGzipBytesMedian: median( runResults.map( ( r ) => r.perf1.mainPageLayersGzipBytes ) ),
				layersModuleLoadedOnMainPage: runResults[ 0 ].perf1.layersModuleLoadedOnMainPage
			},
			'PERF-2': {
				imageLoadToPaintedMsMedian: median( runResults.map( ( r ) => r.perf2.imageLoadToPaintedMs ) ),
				imageLoadToPaintedMsWarmMedian: warmMedian( ( r ) => r.perf2.imageLoadToPaintedMs ),
				layersreadDurationMsMedian: median( runResults.map( ( r ) => r.perf2.layersreadDurationMs ).filter( ( v ) => typeof v === 'number' ) ),
				layersreadDurationMsWarmMedian: warmMedian( ( r ) => r.perf2.layersreadDurationMs )
			},
			'PERF-3': {
				editLinkToEditorReadyMsMedian: median( runResults.map( ( r ) => r.perf3.editLinkToEditorReadyMs ) ),
				editLinkToEditorReadyMsWarmMedian: warmMedian( ( r ) => r.perf3.editLinkToEditorReadyMs )
			},
			'PERF-4': {
				dragFramesPerSecondMedian: median( runResults.map( ( r ) => r.perf4.dragFramesPerSecond ) ),
				resizeFramesPerSecondMedian: median( runResults.map( ( r ) => r.perf4.resizeFramesPerSecond ) ),
				panFramesPerSecondMedian: median( runResults.map( ( r ) => r.perf4.panFramesPerSecond ) ),
				typingDelayMedianMsMedian: median( runResults.map( ( r ) => r.perf4.typingDelayMedianMs ) ),
				typingDelayWorstMsMedian: Math.max( ...runResults.map( ( r ) => r.perf4.typingDelayWorstMs ) )
			},
			'PERF-5': {
				layersPublishResponseTimeMsMedian: median( runResults.map( ( r ) => r.perf5.layersPublishResponseTimeMs ) ),
				layersPublishResponseTimeMsWarmMedian: warmMedian( ( r ) => r.perf5.layersPublishResponseTimeMs ),
				viewPreviousRevisionInSpecialPageMsMedian: median( runResults.map( ( r ) => r.perf5.viewPreviousRevisionInSpecialPageMs ) ),
				viewPreviousRevisionInSpecialPageMsWarmMedian: warmMedian( ( r ) => r.perf5.viewPreviousRevisionInSpecialPageMs )
			},
			'PERF-6': {
				longTaskCountMedian: median( runResults.map( ( r ) => r.perf6.longTaskCount ) ),
				totalLongTaskDurationMsMedian: median( runResults.map( ( r ) => r.perf6.totalLongTaskDurationMs ) ),
				maxLongTaskDurationMsMedian: median( runResults.map( ( r ) => r.perf6.maxLongTaskDurationMs ) )
			},
			'PERF-7': {
				revision1SlotSizeBytesMedian: median( runResults.map( ( r ) => r.perf7.revision1SlotSizeBytes ) ),
				revision2SlotSizeBytesMedian: median( runResults.map( ( r ) => r.perf7.revision2SlotSizeBytes ) ),
				slotSizeDeltaBytesMedian: median( runResults.map( ( r ) => r.perf7.slotSizeDeltaBytes ) )
			}
		};

		// ---------------------------------------------------------------------
		// Criteria Summary: cold run vs warm/median against charter targets
		// ---------------------------------------------------------------------
		const scores = scoreBenchmark( runResults );
		const criteriaSummary = {
			'PERF-1': {
				charterTarget: 'A page with layer sets gets at most 150 KB (gzip) of Layers code and styles; a page without layer sets gets none. Layers must not block rendering.',
				verdictUses: 'all runs',
				coldRun: {
					ownerPageLayersGzipBytes: runResults[ 0 ].perf1.ownerPageLayersGzipBytes,
					mainPageLayersGzipBytes: runResults[ 0 ].perf1.mainPageLayersGzipBytes,
					layersModuleLoadedOnMainPage: runResults[ 0 ].perf1.layersModuleLoadedOnMainPage
				},
				median: {
					ownerPageLayersGzipBytes: medians[ 'PERF-1' ].ownerPageLayersGzipBytesMedian,
					mainPageLayersGzipBytes: medians[ 'PERF-1' ].mainPageLayersGzipBytesMedian,
					layersModuleLoadedOnMainPage: medians[ 'PERF-1' ].layersModuleLoadedOnMainPage
				},
				isMetOnTestWiki: scores[ 'PERF-1' ],
				notes: 'Check every payload and browser request. Missing render-blocking classifications leave this unverified.'
			},
			'PERF-2': {
				charterTarget: 'A layer set appears within 300 ms after its image has loaded.',
				verdictUses: 'all runs',
				coldRun: {
					imageLoadToPaintedMs: runResults[ 0 ].perf2.imageLoadToPaintedMs,
					layersreadDurationMs: runResults[ 0 ].perf2.layersreadDurationMs
				},
				warm: {
					imageLoadToPaintedMs: medians[ 'PERF-2' ].imageLoadToPaintedMsWarmMedian,
					layersreadDurationMs: medians[ 'PERF-2' ].layersreadDurationMsWarmMedian
				},
				median: {
					imageLoadToPaintedMs: medians[ 'PERF-2' ].imageLoadToPaintedMsWarmMedian,
					layersreadDurationMs: medians[ 'PERF-2' ].layersreadDurationMsWarmMedian
				},
				isMetOnTestWiki: scores[ 'PERF-2' ],
				notes: 'All first and repeat visits must paint within 300 ms of image load.'
			},
			'PERF-3': {
				charterTarget: 'The editor is usable within 3 s of pressing Edit, with a warm cache.',
				verdictUses: 'all warm runs',
				coldRun: {
					editLinkToEditorReadyMs: runResults[ 0 ].perf3.editLinkToEditorReadyMs
				},
				warm: {
					editLinkToEditorReadyMs: medians[ 'PERF-3' ].editLinkToEditorReadyMsWarmMedian
				},
				median: {
					editLinkToEditorReadyMs: medians[ 'PERF-3' ].editLinkToEditorReadyMsWarmMedian
				},
				isMetOnTestWiki: scores[ 'PERF-3' ],
				notes: 'Every warm editor start must meet the three-second target.'
			},
			'PERF-4': {
				charterTarget: 'With 100 layers, dragging, resizing and panning run at 50 frames per second or more, and each typed character appears within 50 ms.',
				verdictUses: 'all runs',
				coldRun: {
					dragFramesPerSecond: runResults[ 0 ].perf4.dragFramesPerSecond,
					resizeFramesPerSecond: runResults[ 0 ].perf4.resizeFramesPerSecond,
					panFramesPerSecond: runResults[ 0 ].perf4.panFramesPerSecond,
					typingDelayMedianMs: runResults[ 0 ].perf4.typingDelayMedianMs,
					typingDelayWorstMs: runResults[ 0 ].perf4.typingDelayWorstMs
				},
				median: {
					dragFramesPerSecond: medians[ 'PERF-4' ].dragFramesPerSecondMedian,
					resizeFramesPerSecond: medians[ 'PERF-4' ].resizeFramesPerSecondMedian,
					panFramesPerSecond: medians[ 'PERF-4' ].panFramesPerSecondMedian,
					typingDelayMedianMs: medians[ 'PERF-4' ].typingDelayMedianMsMedian,
					typingDelayWorstMs: medians[ 'PERF-4' ].typingDelayWorstMsMedian
				},
				isMetOnTestWiki: scores[ 'PERF-4' ],
				notes: 'Each run must meet all three movement budgets and the worst-character budget.'
			},
			'PERF-5': {
				charterTarget: 'Saving a layer set with 100 layers takes at most 1 s on the server, and so does viewing an old revision.',
				measurementScope: {
					layersPublishResponseTimeMs: 'Browser Save click through response decoding',
					viewPreviousRevisionInSpecialPageMs: 'Browser historical navigation through visible canvas'
				},
				coldRun: {
					layersPublishResponseTimeMs: runResults[ 0 ].perf5.layersPublishResponseTimeMs,
					viewPreviousRevisionInSpecialPageMs: runResults[ 0 ].perf5.viewPreviousRevisionInSpecialPageMs
				},
				warm: {
					layersPublishResponseTimeMs: medians[ 'PERF-5' ].layersPublishResponseTimeMsWarmMedian,
					viewPreviousRevisionInSpecialPageMs: medians[ 'PERF-5' ].viewPreviousRevisionInSpecialPageMsWarmMedian
				},
				median: {
					layersPublishResponseTimeMs: medians[ 'PERF-5' ].layersPublishResponseTimeMsWarmMedian,
					viewPreviousRevisionInSpecialPageMs: medians[ 'PERF-5' ].viewPreviousRevisionInSpecialPageMsWarmMedian
				},
				isMetOnTestWiki: scores[ 'PERF-5' ],
				notes: 'Server-only timings are required to assess the charter target.'
			},
			'PERF-6': {
				charterTarget: 'On a page with 20 layer sets, off-screen layer sets are deferred, and no Layers task blocks the browser for more than 200 ms.',
				verdictUses: 'all runs',
				coldRun: {
					longTaskCount: runResults[ 0 ].perf6.longTaskCount,
					totalLongTaskDurationMs: runResults[ 0 ].perf6.totalLongTaskDurationMs,
					maxLongTaskDurationMs: runResults[ 0 ].perf6.maxLongTaskDurationMs
				},
				median: {
					longTaskCount: medians[ 'PERF-6' ].longTaskCountMedian,
					totalLongTaskDurationMs: medians[ 'PERF-6' ].totalLongTaskDurationMsMedian,
					maxLongTaskDurationMs: medians[ 'PERF-6' ].maxLongTaskDurationMsMedian
				},
				isMetOnTestWiki: scores[ 'PERF-6' ],
				notes: 'The offscreen checks cover vector slides. The longest observed task in every run must stay within 200 ms.'
			},
			'PERF-7': {
				charterTarget: 'A small edit to a layer set that contains images does not copy image data into the new revision (see FEAT-3c).',
				verdictUses: 'all runs',
				coldRun: {
					revision1SlotSizeBytes: runResults[ 0 ].perf7.revision1SlotSizeBytes,
					revision2SlotSizeBytes: runResults[ 0 ].perf7.revision2SlotSizeBytes,
					slotSizeDeltaBytes: runResults[ 0 ].perf7.slotSizeDeltaBytes
				},
				median: {
					revision1SlotSizeBytes: medians[ 'PERF-7' ].revision1SlotSizeBytesMedian,
					revision2SlotSizeBytes: medians[ 'PERF-7' ].revision2SlotSizeBytesMedian,
					slotSizeDeltaBytes: medians[ 'PERF-7' ].slotSizeDeltaBytesMedian
				},
				isMetOnTestWiki: scores[ 'PERF-7' ],
				notes: 'Repeated inline image bytes fail the storage check even when the slot sizes match. Verify referenced storage separately.'
			}
		};

		return {
			benchmark: 'PERF-0 Repeatable Performance Benchmark',
			date: environment.date,
			environment,
			runs: runResults,
			median: medians,
			criteriaSummary,
			charterCriteria: {
				'PERF-0': 'Benchmark script implemented in tests/perf/benchmark.spec.js with npm run bench entry',
				'PERF-1': 'A page with layer sets gets at most 150 KB (gzip) of Layers code and styles; a page without layer sets gets none. Layers must not block rendering.',
				'PERF-2': 'A layer set appears within 300 ms after its image has loaded.',
				'PERF-3': 'The editor is usable within 3 s of pressing Edit, with a warm cache.',
				'PERF-4': 'With 100 layers, dragging, resizing and panning run at 50 frames per second or more, and each typed character appears within 50 ms.',
				'PERF-5': 'Saving a layer set with 100 layers takes at most 1 s on the server, and so does viewing an old revision.',
				'PERF-6': 'On a page with 20 layer sets, off-screen layer sets are deferred, and no Layers task blocks the browser for more than 200 ms.',
				'PERF-7': 'A small edit to a layer set that contains images does not copy image data into the new revision (see FEAT-3c).'
			}
		};

	}, async ( fallback ) => {
		if ( needsRestore ) {
			const restored = await restoreBenchmarkFixture( api, owner, original, lastOwnedRevision, csrfToken );
			if ( !fallback ) {
				fixtureCleanup = { pageId: restored.pageId, previousRevisionId: lastOwnedRevision,
					revisionId: restored.revisionId, exactSlotsVerified: true };
			}
			// eslint-disable-next-line no-console
			console.log( `Verified ${ fallback ? 'fallback' : 'normal' } benchmark fixture cleanup.` );
		}
	} );

	// Publish a report only after the fixture readback confirms cleanup.
	finalReport.fixtureCleanup = fixtureCleanup;
	if ( reference ) {
		finalReport.referenceGuard = reportGuard;
		if ( reportGuard.browserFailures.length ) { throw new Error( 'Unexpected browser traffic during reference qualification' ); }
	}
	const resultsDir = path.join( __dirname, 'results' );
	fs.mkdirSync( resultsDir, { recursive: true } );
	const stamp = runStartedAt.slice( 0, 16 ).replace( 'T', '-' ).replace( ':', '' );
	const resultsPath = path.join( resultsDir, `${ stamp }-test-wiki.json` );
	fs.writeFileSync( resultsPath, JSON.stringify( finalReport, null, 2 ), { encoding: 'utf8', flag: 'wx' } );
	// eslint-disable-next-line no-console
	console.log( `\nBenchmark completed. Results written to ${ resultsPath }` );
} );
