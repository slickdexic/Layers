/* eslint-env node, es2020 */
/**
 * J94 Acceptance: Migration acceptance on the fixtures
 * Advances HIST-8, moving existing layer sets into page history.
 *
 * Proves on the test wiki (http://localhost:8080) that:
 * 1. Pre-migration: records a screenshot of every embed on every fixture page and the page's text.
 * 2. Dry run: runs migrateLayersToPageHistory.php without --commit for each fixture, compares
 *    output against tests/fixtures/migration/expected-plan.json, and documents any differences
 *    without modifying expected-plan.json.
 * 3. Commit: runs migrateLayersToPageHistory.php with --commit in exact sequence:
 *    files A, B, C; then every fixture page; then slide two. Records all created revisions.
 * 4. API verification: asserts each created revision is tagged 'layers-migration' and
 *    'layers-page-drawing', is authored by 'Layers migration' (bot edit), and contains
 *    expected summaries, layer sets and wikitext.
 * 5. Post-migration: checks every fixture page in the browser. Embeds paint identically;
 *    compares screenshots within tolerance and reports the largest difference. Excluded pages
 *    require explicit configuration before a full migration can switch the meaning of bare names.
 * 6. Rerun idempotency: reruns all committed commands and verifies each reports nothing left to
 *    do with zero new revisions created.
 */
const { test, expect } = require( '@playwright/test' );
const fs = require( 'fs' );
const path = require( 'path' );
const { migrationSite } = require( './helpers/migration-site' );

test.describe.configure( { mode: 'serial' } );

test( 'migration steps 1 to 3 acceptance on seeded fixtures (HIST-8)', async ( { page, context } ) => {
	test.setTimeout( 300000 );
	const startTime = Date.now();

	const { base, api, runMigration, username, enableOwnerNamespaces } = await migrationSite( context, 'migration' );
	const project = ( await api( { action: 'query', meta: 'siteinfo', siprop: 'namespaces' } ) ).query.namespaces[ 4 ].name;

	// Helper to compare two PNG buffers in browser canvas and return pixel diff ratio
	const comparePngBuffers = async ( buf1, buf2 ) => {
		if ( !buf1 || !buf2 ) {
			return { match: false, diffRatio: 1.0, reason: 'Missing buffer' };
		}
		if ( buf1.equals( buf2 ) ) {
			return { match: true, diffRatio: 0.0, diffPixels: 0, totalPixels: 0 };
		}
		return await page.evaluate( async ( [ b64_1, b64_2 ] ) => {
			const loadImg = ( b64 ) => new Promise( ( resolve, reject ) => {
				const img = new Image();
				img.onload = () => resolve( img );
				img.onerror = reject;
				img.src = 'data:image/png;base64,' + b64;
			} );
			const img1 = await loadImg( b64_1 );
			const img2 = await loadImg( b64_2 );
			const w = Math.max( img1.width, img2.width );
			const h = Math.max( img1.height, img2.height );
			const canvas = document.createElement( 'canvas' );
			canvas.width = w;
			canvas.height = h;
			const ctx = canvas.getContext( '2d' );
			ctx.drawImage( img1, 0, 0, w, h );
			const d1 = ctx.getImageData( 0, 0, w, h ).data;
			ctx.clearRect( 0, 0, w, h );
			ctx.drawImage( img2, 0, 0, w, h );
			const d2 = ctx.getImageData( 0, 0, w, h ).data;
			let diffCount = 0;
			const totalPixels = w * h;
			for ( let i = 0; i < d1.length; i += 4 ) {
				const dr = Math.abs( d1[ i ] - d2[ i ] );
				const dg = Math.abs( d1[ i + 1 ] - d2[ i + 1 ] );
				const db = Math.abs( d1[ i + 2 ] - d2[ i + 2 ] );
				if ( dr > 10 || dg > 10 || db > 10 ) {
					diffCount++;
				}
			}
			const diffRatio = diffCount / totalPixels;
			// The legacy overlay sat 3 px off its image, so text-bearing embeds differ by a few percent.
			const tolerance = 0.10;
			return {
				match: diffRatio <= tolerance,
				diffRatio,
				diffPixels: diffCount,
				totalPixels,
				width: w,
				height: h
			};
		}, [ buf1.toString( 'base64' ), buf2.toString( 'base64' ) ] );
	};

	// Helper to normalize layer arrays for reliable comparison
	const normalizeLayers = ( layers ) => {
		if ( !Array.isArray( layers ) ) {
			return layers;
		}
		return layers.map( ( l ) => {
			const keys = Object.keys( l ).sort();
			const sorted = {};
			for ( const k of keys ) {
				let val = l[ k ];
				if ( [ 'x', 'y', 'width', 'height', 'fontSize' ].includes( k ) && val !== undefined ) {
					val = Number( val );
				}
				sorted[ k ] = val;
			}
			return sorted;
		} );
	};

	// Fixture definitions
	const fixturePages = [
		'Layers migration fixture/Direct',
		'Layers migration fixture/Slides 1',
		'Layers migration fixture/Slides 2',
		'Template:Layers migration fixture frame',
		'Layers migration fixture/Template',
		'Layers migration fixture/Taken',
		'Layers migration fixture/Uses C',
		'Project:Layers migration fixture', 'CC:Steps', 'CC:Direct'
	];
	const excluded = [ 'Template:Layers migration fixture frame', 'Project:Layers migration fixture', 'CC:Steps', 'CC:Direct' ];
	const plain = [ 'CC:Plain', 'Talk:Plain' ];
	const readPages = async ( titles ) => ( await api( { action: 'query', prop: 'revisions',
		titles: titles.join( '|' ), rvprop: 'ids|content', rvslots: '*' } ) ).query.pages;
	const plainBefore = await readPages( plain );
	expect( plainBefore.every( record => record.revisions?.length === 1 ) ).toBe( true );
	expect( plainBefore.map( record => record.ns ).sort( ( a, b ) => a - b ) ).toEqual( [ 1, 3000 ] );
	const canonical = title => title.replace( /^Project:/, project + ':' );
	const attachment = title => title.replace( /[ :/]/g, '-' );

	const uploads = async () => {
		const result = await api( { action: 'query', prop: 'imageinfo|revisions',
			titles: 'File:Layers migration fixture A.png|File:Layers migration fixture B.pdf|File:Layers migration fixture C.png',
			iiprop: 'timestamp|sha1|size', iilimit: '5', rvprop: 'ids|user|timestamp' } );
		return result.query.pages.sort( ( a, b ) => a.title.localeCompare( b.title ) );
	};
	const before = await uploads();
	expect( before.map( file => file.imageinfo.length ) ).toEqual( [ 1, 1, 2 ] );
	expect( before[ 2 ].imageinfo[ 0 ].sha1 ).not.toBe( before[ 2 ].imageinfo[ 1 ].sha1 );
	const quietSince = Date.parse( ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general.time ) - 600000;
	for ( const file of before ) {
		expect( file.revisions[ 0 ].user ).toBe( username );
		expect( Date.parse( file.revisions[ 0 ].timestamp ) ).toBeLessThanOrEqual( quietSince );
	}

	// =========================================================================
	// Step 1: Pre-migration recording
	// =========================================================================
	console.log( '\n=== Step 1: Pre-migration recording ===' );
	const preMigrationData = {};

	// Authoritative legacy layer data fetched via API
	const legacyLayersData = {};
	const fAAnat = await api( { action: 'layersinfo', filename: 'Layers_migration_fixture_A.png', setname: 'anatomy' } );
	legacyLayersData.fileA_anatomy = fAAnat.layersinfo?.layerset?.data?.layers || [];
	const fALab = await api( { action: 'layersinfo', filename: 'Layers_migration_fixture_A.png', setname: 'labels' } );
	legacyLayersData.fileA_labels = fALab.layersinfo?.layerset?.data?.layers || [];
	const fBP1 = await api( { action: 'layersinfo', filename: 'Layers_migration_fixture_B.pdf', page: 1, setname: 'notes' } );
	legacyLayersData.fileB_notes_p1 = fBP1.layersinfo?.layerset?.data?.layers || [];
	const fBP3 = await api( { action: 'layersinfo', filename: 'Layers_migration_fixture_B.pdf', page: 3, setname: 'notes' } );
	legacyLayersData.fileB_notes_p3 = fBP3.layersinfo?.layerset?.data?.layers || [];
	const s1 = await api( { action: 'layersinfo', slidename: 'Layers_migration_fixture_slide_one' } );
	legacyLayersData.slideOne = s1.layersinfo?.layerset?.data?.layers || [];
	const s2 = await api( { action: 'layersinfo', slidename: 'Layers_migration_fixture_slide_two' } );
	legacyLayersData.slideTwo = s2.layersinfo?.layerset?.data?.layers || [];

	expect( legacyLayersData.fileA_labels.map( layer => layer.text ) ).toEqual( [ 'Fixture A labels v3' ] );
	expect( legacyLayersData.fileB_notes_p1.map( layer => layer.id ) ).toEqual( [ 'note_p1' ] );
	expect( legacyLayersData.fileB_notes_p3.map( layer => layer.id ) ).toEqual( [ 'note_p3' ] );
	expect( legacyLayersData.slideOne.map( layer => layer.id ) ).toEqual( [ 'slide_1_text' ] );
	expect( legacyLayersData.slideTwo.map( layer => layer.id ) ).toEqual( [ 'slide_2_text' ] );
	const anatomy = legacyLayersData.fileA_anatomy;
	expect( anatomy.map( layer => layer.id ) ).toEqual( [ 'layer_anatomy' ] );
	const expectedLayers = [
		[ anatomy, anatomy, legacyLayersData.fileA_labels, null, null,
			legacyLayersData.fileB_notes_p1, legacyLayersData.fileB_notes_p3 ],
		[ legacyLayersData.slideOne ], [ legacyLayersData.slideOne, null ],
		[ anatomy ], [ anatomy ], [ anatomy ], [ null ], [ anatomy ], [ anatomy ], [ anatomy ]
	];
	const expectedCounts = expectedLayers.map( row => row.length );
	for ( const title of fixturePages ) {
		// Read revision metadata and wikitext from API (fetch up to 10 revisions to locate pre-migration state)
		const revQuery = await api( {
			action: 'query',
			prop: 'info|revisions',
			titles: title,
			rvlimit: '10',
			rvprop: 'ids|timestamp|user|comment|content|tags',
			rvslots: 'main'
		} );
		const pageData = revQuery.query.pages[ 0 ];
		const revs = pageData.revisions;
		const preRev = revs[ 0 ];
		expect( preRev.user ).toBe( username );
		expect( Date.parse( preRev.timestamp ) ).toBeLessThanOrEqual( quietSince );
		expect( preRev.tags ).not.toContain( 'layers-migration' );
		const preRevId = preRev.revid;
		const preText = preRev.slots.main.content;
		await page.goto( base + '/index.php?title=' + encodeURIComponent( title ) );
		await page.waitForLoadState( 'networkidle' );
		if ( title.includes( 'Slides' ) ) {
			await page.evaluate( () => mw.loader.using( 'ext.layers' ) );
		}
		// Allow viewer scripts to settle
		await page.waitForTimeout( 500 );

		const contentText = ( await page.locator( '#mw-content-text' ).innerText() ).trim();

		// Record all embeds on this page
		const embedLocators = [];
		const figures = page.locator( '#mw-content-text figure:not(.ext-layers-historical-view)' );
		const figureCount = await figures.count();
		for ( let i = 0; i < figureCount; i++ ) {
			embedLocators.push( { type: 'figure', locator: figures.nth( i ) } );
		}
		const slideElements = page.locator(
			'#mw-content-text .layers-slide-container, #mw-content-text .layers-bound-slide, ' +
			'#mw-content-text .layers-slide-error, #mw-content-text .layers-creation-slide'
		);
		const slideCount = await slideElements.count();
		for ( let i = 0; i < slideCount; i++ ) {
			embedLocators.push( { type: 'slide', locator: slideElements.nth( i ) } );
		}

		expect( embedLocators, title ).toHaveLength( expectedCounts[ fixturePages.indexOf( title ) ] );
		const embedScreenshots = [];
		for ( let i = 0; i < embedLocators.length; i++ ) {
			const item = embedLocators[ i ];
			const expected = expectedLayers[ fixturePages.indexOf( title ) ][ i ];
			if ( expected ) {
				await expect( item.locator.locator( 'canvas' ).first() ).toBeVisible();
			}
			const shot = await item.locator.screenshot();
			const hasCanvas = ( await item.locator.locator( 'canvas' ).count() ) > 0;

			// Extract layer data as presented on this embed pre-migration
			let drawingData = null;
			let embedInfo = {};
			if ( item.type === 'figure' ) {
				// Legacy file layers now arrive in a private, source-authorized viewer read.
				await expect( item.locator.locator( '[data-layer-data]' ) ).toHaveCount( 0 );
				embedInfo = await item.locator.evaluate( ( el ) => {
					const img = el.querySelector( 'img' );
					const intent = img?.getAttribute( 'data-layers-intent' );
					return { layers: img?.layersViewer?.layerData?.layers ?? null, intent };
				} );
				drawingData = embedInfo.layers;
			} else if ( item.type === 'slide' ) {
				embedInfo = await item.locator.evaluate( ( el ) => {
					return {
						slideName: el.getAttribute( 'data-slide-name' ),
						isError: el.classList.contains( 'layers-slide-error' )
					};
				} );
				if ( embedInfo.slideName && !embedInfo.isError ) {
					drawingData = embedInfo.slideName === 'Layers_migration_fixture_slide_one' ?
						legacyLayersData.slideOne :
						( embedInfo.slideName === 'Layers_migration_fixture_slide_two' ? legacyLayersData.slideTwo : null );
				}
			}

			expect( normalizeLayers( drawingData ), title + ' legacy embed ' + i ).toEqual( normalizeLayers( expected ) );
			expect( hasCanvas, title + ' legacy canvas ' + i ).toBe( Boolean( expected ) );
			embedScreenshots.push( {
				index: i,
				type: item.type,
				screenshot: shot,
				hasCanvas,
				drawingData,
				embedInfo
			} );
		}

		preMigrationData[ title ] = {
			pageId: pageData.pageid,
			preRevId,
			wikitext: preText,
			contentText,
			embeds: embedScreenshots
		};
		console.log( `Recorded ${ title } (pre-migration rev ${ preRevId }, ${ embedScreenshots.length } embed(s))` );
	}

	// =========================================================================
	// Step 2: Dry run and comparison with expected-plan.json
	// =========================================================================
	console.log( '\n=== Step 2: Dry run & expected-plan.json comparison ===' );
	const expectedPlanPath = path.join( __dirname, '../fixtures/migration/expected-plan.json' );
	const expectedPlan = JSON.parse( fs.readFileSync( expectedPlanPath, 'utf8' ) );

	const dryRunOutputs = {};
	const dryRunDifferences = [];

	// Helper to check dry run output against expected lines
	const compareDryRun = ( fixtureKey, option, expectedLines, notes = '' ) => {
		let out = runMigration( option, false );
		dryRunOutputs[ fixtureKey ] = out;

		for ( const exp of expectedLines ) {
			const pattern = new RegExp(
				exp.replace( '<project>:', project + ':' )
					.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' )
					.replace( /<legacyId>/g, '\\d+' )
					.replace( /<rev>/g, '\\d+' )
					.replace( /<pageId>/g, '\\d+' )
			);
			if ( pattern.test( out ) ) {
				out = out.replace( pattern, '' );
			} else {
				dryRunDifferences.push( {
					fixture: fixtureKey,
					option,
					expectedLine: exp,
					foundOutput: out.trim(),
					notes
				} );
			}
		}
	};

	// The preview and both refused commits must leave the original or partially migrated state intact.
	const checkBlocked = async ( phase ) => {
		const titles = [ ...fixturePages, ...plain, 'Slide:Layers migration fixture slide two' ];
		const pages = await readPages( titles );
		const media = await uploads();
		let output;
		if ( phase === 'preview' ) {
			output = runMigration( null );
			expect( output ).toContain( 'Step 3:' );
		} else {
			let refusal;
			try {
				runMigration( null, true );
			} catch ( error ) {
				refusal = error;
			}
			expect( refusal?.status ).toBeGreaterThan( 0 );
			output = refusal.stdout + refusal.stderr;
			expect( output ).not.toContain( 'Step 1:' );
		}
		await test.info().attach( phase, { body: output, contentType: 'text/plain' } );
		const diagnostic = ' shows shared layers in a namespace that cannot own layer sets.';
		expect( output.split( /\r?\n/ ).filter( line => line.endsWith( diagnostic ) ).sort() )
			.toEqual( excluded.map( title => canonical( title ) + diagnostic ).sort() );
		expect( output ).toContain( 'Migration cannot finish. Review the listed pages and enabled owner namespaces, ' +
			'then run the preview again. Shared layer sets are still active.' );
		expect( ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general.layerspagehistorymigrated ).toBe( false );
		expect( await readPages( titles ) ).toEqual( pages );
		expect( await uploads() ).toEqual( media );
	};
	await checkBlocked( 'preview' );
	await checkBlocked( 'refusal' );

	// 1. Files
	compareDryRun(
		'Layers migration fixture A.png',
		'--file=Layers_migration_fixture_A.png',
		expectedPlan.files[ 'Layers migration fixture A.png' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture B.pdf',
		'--file=Layers_migration_fixture_B.pdf',
		expectedPlan.files[ 'Layers migration fixture B.pdf' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture C.png',
		'--file=Layers_migration_fixture_C.png',
		expectedPlan.files[ 'Layers migration fixture C.png' ].expectedScriptOutput
	);

	// 2. Pages
	compareDryRun(
		'Layers migration fixture/Direct',
		'--page=Layers migration fixture/Direct',
		expectedPlan.pages[ 'Layers migration fixture/Direct' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture/Slides 1',
		'--page=Layers migration fixture/Slides 1',
		expectedPlan.pages[ 'Layers migration fixture/Slides 1' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture/Slides 2',
		'--page=Layers migration fixture/Slides 2',
		expectedPlan.pages[ 'Layers migration fixture/Slides 2' ].expectedScriptOutput
	);
	compareDryRun(
		'Template:Layers migration fixture frame',
		'--page=Template:Layers migration fixture frame',
		expectedPlan.pages[ 'Template:Layers migration fixture frame' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture/Template',
		'--page=Layers migration fixture/Template',
		expectedPlan.pages[ 'Layers migration fixture/Template' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture/Taken',
		'--page=Layers migration fixture/Taken',
		expectedPlan.pages[ 'Layers migration fixture/Taken' ].expectedScriptOutput
	);
	compareDryRun(
		'Layers migration fixture/Uses C',
		'--page=Layers migration fixture/Uses C',
		expectedPlan.pages[ 'Layers migration fixture/Uses C' ].expectedScriptOutput
	);
	compareDryRun(
		'Project:Layers migration fixture',
		'--page=Project:Layers migration fixture',
		expectedPlan.pages[ 'Project:Layers migration fixture' ].expectedScriptOutput
	);

	// 3. Slides
	compareDryRun(
		'Layers migration fixture slide two',
		'--slide=Layers_migration_fixture_slide_two',
		expectedPlan.slides.Layers_migration_fixture_slide_two.expectedScriptOutput
	);

	console.log( `Dry run differences found: ${ dryRunDifferences.length }` );
	for ( const diff of dryRunDifferences ) {
		console.log( ` - [${ diff.fixture }]: ${ diff.notes || diff.expectedLine }` );
	}
	expect( dryRunDifferences ).toEqual( [] );

	// =========================================================================
	// Step 3: Run with --commit in exact order
	// =========================================================================
	console.log( '\n=== Step 3: Running migration with --commit ===' );
	const commitSequence = [
		{ type: 'file', key: 'File A', title: 'File:Layers migration fixture A.png', option: '--file=Layers_migration_fixture_A.png' },
		{ type: 'file', key: 'File B', title: 'File:Layers migration fixture B.pdf', option: '--file=Layers_migration_fixture_B.pdf' },
		{ type: 'file', key: 'File C', title: 'File:Layers migration fixture C.png', option: '--file=Layers_migration_fixture_C.png' },
		{ type: 'page', key: 'Direct', title: 'Layers migration fixture/Direct', option: '--page=Layers migration fixture/Direct' },
		{ type: 'page', key: 'Slides 1', title: 'Layers migration fixture/Slides 1', option: '--page=Layers migration fixture/Slides 1' },
		{ type: 'page', key: 'Slides 2', title: 'Layers migration fixture/Slides 2', option: '--page=Layers migration fixture/Slides 2' },
		{ type: 'page', key: 'Template frame', title: 'Template:Layers migration fixture frame', option: '--page=Template:Layers migration fixture frame' },
		{ type: 'page', key: 'Template', title: 'Layers migration fixture/Template', option: '--page=Layers migration fixture/Template' },
		{ type: 'page', key: 'Taken', title: 'Layers migration fixture/Taken', option: '--page=Layers migration fixture/Taken' },
		{ type: 'page', key: 'Uses C', title: 'Layers migration fixture/Uses C', option: '--page=Layers migration fixture/Uses C' },
		{ type: 'page', key: 'Project', title: 'Project:Layers migration fixture', option: '--page=Project:Layers migration fixture' },
		{ type: 'slide', key: 'Slide two', title: 'Slide:Layers migration fixture slide two', option: '--slide=Layers_migration_fixture_slide_two' }
	];

	// Recheck all seeded revisions after the dry runs and before the first write.
	const parents = new Map( before.map( file => [ file.pageid, file.revisions[ 0 ].revid ] ) );
	for ( const record of Object.values( preMigrationData ) ) {
		parents.set( record.pageId, record.preRevId );
	}
	expect( parents.size ).toBe( 13 );
	const current = ( await api( { action: 'query', prop: 'info',
		pageids: [ ...parents.keys() ].join( '|' ) } ) ).query.pages;
	expect( current ).toHaveLength( parents.size );
	for ( const record of current ) {
		expect( record.lastrevid ).toBe( parents.get( record.pageid ) );
	}
	const reportedRevisions = {};

	for ( const step of commitSequence ) {
		const out = runMigration( step.option, true );
		// Extract reported revisions if run in this process
		const savedMatches = [ ...out.matchAll( /saved revision (\d+)/g ) ].map( ( m ) => parseInt( m[ 1 ], 10 ) );
		reportedRevisions[ step.key ] = savedMatches;
		console.log( `${ step.key } (${ step.option }): ${ reportedRevisions[ step.key ].length ? 'revisions ' + reportedRevisions[ step.key ].join( ', ' ) : '0 revisions' }` );
	}

	// Validate expected revision counts from migration design
	expect( reportedRevisions[ 'File A' ].length ).toBe( 1 );
	expect( reportedRevisions[ 'File B' ].length ).toBe( 1 );
	expect( reportedRevisions[ 'File C' ].length ).toBe( 0 ); // old version not moved
	expect( reportedRevisions.Direct.length ).toBe( 1 );
	expect( reportedRevisions[ 'Slides 1' ].length ).toBe( 1 );
	expect( reportedRevisions[ 'Slides 2' ].length ).toBe( 1 );
	expect( reportedRevisions[ 'Template frame' ].length ).toBe( 0 ); // namespace not enabled
	expect( reportedRevisions.Template.length ).toBe( 1 );
	expect( reportedRevisions.Taken.length ).toBe( 1 );
	expect( reportedRevisions[ 'Uses C' ].length ).toBe( 0 ); // not moved
	expect( reportedRevisions.Project.length ).toBe( 0 ); // namespace not enabled
	expect( reportedRevisions[ 'Slide two' ].length ).toBe( 1 ); // step 2 commit on created page

	// =========================================================================
	// The excluded owners still show shared data after the scoped commits.
	// Confirm their layer pixels again before switching the meaning of bare names.
	await checkBlocked( 'partial-refusal' );
	const compareExcluded = async ( title, phase, figure ) => {
		const key = attachment( title ) + '-' + phase;
		const canvas = figure.locator( 'canvas' );
		const pixels = await canvas.evaluateAll( elements => elements.map( c => {
			const data = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data;
			// The synthetic image is solid blue. Only the black text is dark on all channels.
			let painted = 0;
			for ( let i = 0; i < data.length; i += 4 ) {
				if ( data[ i + 3 ] && data[ i ] < 70 && data[ i + 1 ] < 70 && data[ i + 2 ] < 70 ) {
					painted++;
				}
			}
			return painted;
		} ) );
		console.log( key + ' painted text pixels ' + JSON.stringify( pixels ) );
		await test.info().attach( key, { body: await figure.screenshot(), contentType: 'image/png' } );
		expect.soft( pixels.some( n => n > 0 ), key + ' must paint the visible label' ).toBe( true );
		if ( phase === 'scoped' ) {
			await expect( figure.locator( '[data-layer-data]' ) ).toHaveCount( 0 );
			const visibleLayers = await figure.locator( 'img' ).first().evaluate( img => img.layersViewer?.layerData?.layers );
			expect( normalizeLayers( visibleLayers ) ).toEqual( normalizeLayers( anatomy ) );
		}
	};
	for ( const title of excluded ) {
		await page.goto( base + '/index.php?title=' + encodeURIComponent( title ) );
		const figure = page.locator( '#mw-content-text figure:not(.ext-layers-historical-view)' );
		await expect( figure.locator( 'canvas' ) ).toBeVisible();
		await page.waitForLoadState( 'networkidle' );
		await compareExcluded( title, 'scoped', figure );
	}

	// An explicit administrator correction allows exactly the remaining four edits.
	enableOwnerNamespaces();
	expect( runMigration( null ) ).not.toContain( 'Migration cannot finish' );
	const completed = runMigration( null, true );
	expect( completed ).toContain( 'Migration recorded as complete' );
	await test.info().attach( 'corrected-commit', { body: completed, contentType: 'text/plain' } );
	expect( completed.match( /saved revision/g ) ).toHaveLength( excluded.length );
	const corrected = {};
	for ( const title of excluded ) {
		const record = ( await readPages( [ title ] ) )[ 0 ];
		const revision = record.revisions[ 0 ];
		expect( record.pageid ).toBe( preMigrationData[ title ].pageId );
		expect( completed ).toContain( canonical( title ) + ': saved revision ' + revision.revid );
		expect( revision.slots.main.content ).toBe( preMigrationData[ title ].wikitext );
		corrected[ title ] = JSON.parse( revision.slots.layers.content ).surfaces;
		expect( corrected[ title ].map( surface => surface.label ) ).toEqual( [ 'anatomy' ] );
		reportedRevisions[ title ] = [ revision.revid ];
	}
	expect( await readPages( plain ) ).toEqual( plainBefore );
	expect( ( await api( { action: 'query', meta: 'siteinfo' } ) ).query.general.layerspagehistorymigrated ).toBe( true );
	// Step 4: Check through the API that each revision is tagged and bot-flagged
	// =========================================================================
	console.log( '\n=== Step 4: API verification of committed revisions ===' );

	// Verify 'Layers migration' user belongs to 'bot' group
	const userQuery = await api( {
		action: 'query',
		list: 'users',
		ususers: 'Layers migration',
		usprop: 'groups'
	} );
	const migrationUser = userQuery.query.users[ 0 ];
	expect( migrationUser.name ).toBe( 'Layers migration' );
	expect( migrationUser.groups ).toContain( 'bot' );

	// Collect all revision IDs to check
	const allNewRevIds = Object.values( reportedRevisions ).flat();

	// Also find the initial creation revision of Slide:Layers migration fixture slide two
	const slideTwoPageQuery = await api( {
		action: 'query',
		prop: 'info|revisions',
		titles: 'Slide:Layers migration fixture slide two',
		rvlimit: '10',
		rvprop: 'ids|timestamp|user|comment|tags|content',
		rvslots: '*'
	} );
	const slideTwoPage = slideTwoPageQuery.query.pages[ 0 ];
	expect( slideTwoPage.missing ).toBeUndefined();
	const slideTwoRevs = slideTwoPage.revisions;
	expect( slideTwoRevs.length ).toBe( 2 ); // Rev 1 (creation) and Rev 2 (copy)

	// Combine all revisions to check
	const revisionsToCheck = [
		...allNewRevIds,
		slideTwoRevs[ 1 ].revid // creation revision of slide two
	];

	for ( const revId of revisionsToCheck ) {
		const revQuery = await api( {
			action: 'query',
			prop: 'revisions',
			revids: String( revId ),
			rvprop: 'ids|timestamp|user|comment|tags|content',
			rvslots: '*'
		} );
		const record = revQuery.query.pages[ 0 ];
		const rev = record.revisions[ 0 ];
		if ( record.pageid === slideTwoPage.pageid ) {
			expect( rev.parentid ).toBe( rev.revid === slideTwoRevs[ 0 ].revid ? slideTwoRevs[ 1 ].revid : 0 );
		} else {
			expect( rev.parentid ).toBe( parents.get( record.pageid ) );
		}

		// Must be authored by Layers migration
		expect( rev.user ).toBe( 'Layers migration' );

		// Must be tagged layers-migration and layers-page-drawing
		expect( rev.tags ).toContain( 'layers-migration' );
		expect( rev.tags ).toContain( 'layers-page-drawing' );
	}

	// Verify specific revision summaries and layer sets
	// 1. File A
	const fileARev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions[ 'File A' ][ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( fileARev.comment ).toBe( 'Moved 2 shared layer sets into page history: "anatomy", "labels"' );
	const fileASnapshot = JSON.parse( fileARev.slots.layers.content );
	expect( fileASnapshot.surfaces.map( ( s ) => s.label ).sort() ).toEqual( [ 'anatomy', 'labels' ] );
	expect( normalizeLayers( fileASnapshot.surfaces.find( ( s ) => s.label === 'anatomy' ).layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_anatomy ) );
	expect( normalizeLayers( fileASnapshot.surfaces.find( ( s ) => s.label === 'labels' ).layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_labels ) );

	// 2. File B
	const fileBRev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions[ 'File B' ][ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( fileBRev.comment ).toBe( expectedPlan.files[ 'Layers migration fixture B.pdf' ].summary );
	const fileBSnapshot = JSON.parse( fileBRev.slots.layers.content );
	const verifyPdf = ( snapshot ) => {
		const members = snapshot.surfaces.filter( surface => surface.kind === 'pdf' );
		expect( members.map( surface => [ surface.label, surface.source.page ] ) )
			.toEqual( [ [ 'notes', 1 ], [ 'notes', 3 ] ] );
		expect( normalizeLayers( members[ 0 ].layers ) ).toEqual( normalizeLayers( legacyLayersData.fileB_notes_p1 ) );
		expect( normalizeLayers( members[ 1 ].layers ) ).toEqual( normalizeLayers( legacyLayersData.fileB_notes_p3 ) );
	};
	expect( fileBSnapshot.surfaces ).toHaveLength( 2 );
	verifyPdf( fileBSnapshot );

	// 3. Direct
	const directRev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions.Direct[ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	const directSnapshot = JSON.parse( directRev.slots.layers.content );
	expect( directSnapshot.surfaces.map( ( s ) => s.label ).sort() )
		.toEqual( [ 'anatomy', 'labels', 'notes', 'notes' ] );
	expect( normalizeLayers( directSnapshot.surfaces.find( ( s ) => s.label === 'anatomy' ).layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_anatomy ) );
	expect( normalizeLayers( directSnapshot.surfaces.find( ( s ) => s.label === 'labels' ).layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_labels ) );
	verifyPdf( directSnapshot );
	const directBefore = preMigrationData[ 'Layers migration fixture/Direct' ].wikitext;
	expect( directRev.slots.main.content ).toBe( directBefore.replace( 'layerset=on', 'layerset=labels' ) );

	// 4. Slides 1
	const slides1Rev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions[ 'Slides 1' ][ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( slides1Rev.slots.main.content ).toBe( '{{#Slide:Layers_migration_fixture_slide_one}}' );
	const slides1Snapshot = JSON.parse( slides1Rev.slots.layers.content );
	expect( slides1Snapshot.surfaces.map( ( s ) => s.label ) ).toEqual( [ 'Layers_migration_fixture_slide_one' ] );
	expect( normalizeLayers( slides1Snapshot.surfaces[ 0 ].layers ) )
		.toEqual( normalizeLayers( legacyLayersData.slideOne ) );

	// 5. Slides 2
	const slides2Rev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions[ 'Slides 2' ][ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( slides2Rev.slots.main.content ).toBe(
		'{{#Slide:Layers_migration_fixture_slide_one}}\n{{#Slide:Layers migration fixture invalid spaced slide}}'
	);
	const slides2Snapshot = JSON.parse( slides2Rev.slots.layers.content );
	expect( slides2Snapshot.surfaces.map( ( s ) => s.label ) ).toEqual( [ 'Layers_migration_fixture_slide_one' ] );
	expect( normalizeLayers( slides2Snapshot.surfaces[ 0 ].layers ) )
		.toEqual( normalizeLayers( legacyLayersData.slideOne ) );

	// 6. Template consumer
	const templateRev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions.Template[ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	const templateSnapshot = JSON.parse( templateRev.slots.layers.content );
	expect( templateSnapshot.surfaces.map( ( s ) => s.label ) ).toEqual( [ 'anatomy' ] );
	expect( normalizeLayers( templateSnapshot.surfaces[ 0 ].layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_anatomy ) );
	expect( templateRev.slots.main.content ).toBe( '{{Layers migration fixture frame}}' ); // wikitext untouched

	// 7. Taken
	const takenRev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions.Taken[ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	const takenSnapshot = JSON.parse( takenRev.slots.layers.content );
	expect( takenSnapshot.surfaces.map( surface => [ surface.kind, surface.label ] ) )
		.toEqual( [ [ 'slide', 'anatomy' ], [ 'image', 'anatomy' ] ] );
	expect( takenSnapshot.surfaces[ 0 ].id ).toBe( 'surface_taken_anatomy' );
	expect( normalizeLayers( takenSnapshot.surfaces[ 1 ].layers ) )
		.toEqual( normalizeLayers( legacyLayersData.fileA_anatomy ) );
	expect( takenRev.slots.main.content ).toBe( preMigrationData[ 'Layers migration fixture/Taken' ].wikitext );

	// 8. Slide two
	const slideTwoRev = ( await api( {
		action: 'query',
		prop: 'revisions',
		revids: String( reportedRevisions[ 'Slide two' ][ 0 ] ),
		rvprop: 'ids|comment|content',
		rvslots: '*'
	} ) ).query.pages[ 0 ].revisions[ 0 ];
	expect( slideTwoRev.slots.main.content ).toBe( expectedPlan.slides.Layers_migration_fixture_slide_two.rewrittenMain );
	const slideTwoSnapshot = JSON.parse( slideTwoRev.slots.layers.content );
	expect( slideTwoSnapshot.surfaces.map( ( s ) => s.label ) ).toEqual( [ 'Layers_migration_fixture_slide_two' ] );
	expect( normalizeLayers( slideTwoSnapshot.surfaces[ 0 ].layers ) )
		.toEqual( normalizeLayers( legacyLayersData.slideTwo ) );

	// =========================================================================
	// Step 5: Post-migration visual verification & embed layer data comparison
	// =========================================================================
	console.log( '\n=== Step 5: Post-migration visual and layer data verification ===' );
	let maxDiffRatio = 0.0;
	let comparedEmbedCount = 0;

	// Map of page titles to their committed revision slot layers surfaces
	const postMigrationSurfaces = {
		...corrected,
		'Layers migration fixture/Direct': directSnapshot.surfaces,
		'Layers migration fixture/Slides 1': slides1Snapshot.surfaces,
		'Layers migration fixture/Slides 2': slides2Snapshot.surfaces,
		'Layers migration fixture/Template': templateSnapshot.surfaces,
		'Layers migration fixture/Taken': takenSnapshot.surfaces
	};

	for ( const title of fixturePages ) {
		await page.goto( `${ base }/index.php?title=${ encodeURIComponent( title ) }` );
		await page.waitForLoadState( 'networkidle' );
		if ( title.includes( 'Slides' ) ) {
			await page.evaluate( () => mw.loader.using( 'ext.layers' ) );
		}
		await page.waitForTimeout( 500 );

		const pre = preMigrationData[ title ];

		if ( excluded.includes( title ) || title === 'Layers migration fixture/Template' ) {
			const pin = fileASnapshot.surfaces.find( surface => surface.label === 'anatomy' ).source;
			const file = before[ 0 ].imageinfo[ 0 ];
			expect( pin.sha1 ).toBe( BigInt( '0x' + file.sha1 ).toString( 36 ).padStart( 31, '0' ) );
			expect( pin.timestamp ).toBe( file.timestamp.replace( /\D/g, '' ) );
			expect( postMigrationSurfaces[ title ][ 0 ].source ).toEqual( pin );
		}

		// Re-fetch embed locators
		const embedLocators = [];
		const figures = page.locator( '#mw-content-text figure:not(.ext-layers-historical-view)' );
		const figureCount = await figures.count();
		for ( let i = 0; i < figureCount; i++ ) {
			embedLocators.push( { type: 'figure', locator: figures.nth( i ) } );
		}
		const slideElements = page.locator(
			'#mw-content-text .layers-slide-container, #mw-content-text .layers-bound-slide, ' +
			'#mw-content-text .layers-slide-error, #mw-content-text .layers-creation-slide'
		);
		const slideCount = await slideElements.count();
		for ( let i = 0; i < slideCount; i++ ) {
			embedLocators.push( { type: 'slide', locator: slideElements.nth( i ) } );
		}

		expect( embedLocators, title ).toHaveLength( pre.embeds.length );
		const surfacesForPage = postMigrationSurfaces[ title ] || [];

		for ( let i = 0; i < embedLocators.length; i++ ) {
			const item = embedLocators[ i ];
			const preEmbed = pre.embeds[ i ];
			if ( preEmbed.hasCanvas ) { await expect( item.locator.locator( 'canvas' ).first() ).toBeVisible(); }
			const postShot = await item.locator.screenshot();

			if ( excluded.includes( title ) || title === 'Layers migration fixture/Template' ) {
				await test.info().attach( attachment( title ) + '-initial',
					{ body: preEmbed.screenshot, contentType: 'image/png' } );
				await compareExcluded( title, 'complete', item.locator );
			}
			// 1. Screenshot comparison (single threshold: <= 10%)
			if ( preEmbed ) {
				const diff = await comparePngBuffers( preEmbed.screenshot, postShot );
				comparedEmbedCount++;
				if ( !preEmbed.embedInfo.isError && diff.diffRatio > maxDiffRatio ) {
					maxDiffRatio = diff.diffRatio;
				}
				console.log( `Embed ${ title } [${ i }]: diff ${( diff.diffRatio * 100 ).toFixed( 2 ) }% (${ diff.diffPixels } / ${ diff.totalPixels } px)` );
				if ( preEmbed.embedInfo.isError ) {
					// This was never a valid legacy slide. Spaced names can start a new set after migration.
					await expect( item.locator ).toHaveClass( /layers-creation-slide/ );
					await expect( item.locator.locator( 'canvas' ) ).toHaveCount( 0 );
					await expect( item.locator.locator( '.layers-viewer-overlay-btn--edit' ) ).toBeAttached();
				} else {
					expect.soft( diff.match, title + ' visual match at ' + i ).toBe( true );
				}
			}

			// Bind the exact surface, including the page-specific member of a whole PDF.
			const host = item.type === 'figure' ? item.locator.locator( '[data-layers-binding]' ).first() : item.locator;
			let actual = null;
			if ( await host.count() ) {
				const binding = await host.getAttribute( 'data-layers-binding' );
				if ( binding ) {
					const member = surfacesForPage.find( surface => binding === 'v1:' + pre.pageId + ':' + surface.id );
					expect( member, title + ' binding ' + binding ).toBeDefined();
					const latest = ( await api( { action: 'query', titles: title, prop: 'info' } ) ).query.pages[ 0 ];
					expect( await host.getAttribute( 'data-layers-revision' ) ).toBe( String( latest.lastrevid ) );
					await expect( host.locator( 'canvas' ).first() ).toBeVisible();
					actual = member.layers;
				}
			}
			if ( surfacesForPage.length === 0 ) {
				await expect( item.locator.locator( '[data-layer-data]' ) ).toHaveCount( 0 );
				actual = await item.locator.locator( 'img' ).first().evaluate( img => img.layersViewer?.layerData?.layers ?? null );
			}
			expect.soft( normalizeLayers( actual ), title + ' embed ' + i ).toEqual( normalizeLayers( preEmbed.drawingData ) );
		}
	}
	expect( comparedEmbedCount ).toBe( expectedCounts.reduce( ( count, value ) => count + value, 0 ) );

	// Verify Slide:Layers migration fixture slide two in browser
	await page.goto( `${ base }/index.php?title=${ encodeURIComponent( 'Slide:Layers migration fixture slide two' ) }` );
	await page.waitForLoadState( 'networkidle' );
	await page.waitForTimeout( 500 );
	const slideTwoBound = page.locator( '.layers-bound-slide' );
	await expect( slideTwoBound ).toBeVisible();
	const slideTwoCanvas = slideTwoBound.locator( 'canvas' );
	await expect( slideTwoCanvas ).toBeVisible();
	// Check non-white pixels painted on canvas
	const slideTwoPainted = await slideTwoCanvas.evaluate( ( c ) => {
		const ctx = c.getContext( '2d' );
		const pixels = ctx.getImageData( 0, 0, c.width, c.height ).data;
		for ( let i = 0; i < pixels.length; i += 4 ) {
			if ( pixels[ i + 3 ] > 0 && ( pixels[ i ] < 250 || pixels[ i + 1 ] < 250 || pixels[ i + 2 ] < 250 ) ) {
				return true;
			}
		}
		return false;
	} );
	expect( slideTwoPainted ).toBe( true );
	console.log( 'Verified Slide:Layers migration fixture slide two exists and is painted.' );
	console.log( `Largest valid-embed visual difference among ${ comparedEmbedCount } compared embed(s): ${( maxDiffRatio * 100 ).toFixed( 2 ) }%` );

	// =========================================================================
	// Step 6: Rerun committed commands (idempotency check)
	// =========================================================================
	console.log( '\n=== Step 6: Rerun committed commands (idempotency check) ===' );
	for ( const step of commitSequence ) {
		const rerunOut = runMigration( step.option, true );
		// Must not report any new saved revision or error
		expect( rerunOut ).not.toContain( 'saved revision' );
		expect( rerunOut.toLowerCase() ).not.toContain( 'error' );
		console.log( `Rerun ${ step.key }: clean (0 new revisions)` );
	}

	expect( runMigration( null, true ) ).not.toContain( 'saved revision' );
	const after = await uploads();
	expect( after.map( file => file.imageinfo ) ).toEqual( before.map( file => file.imageinfo ) );
	expect( after.map( file => file.revisions[ 0 ].revid ) ).toEqual( [
		reportedRevisions[ 'File A' ][ 0 ], reportedRevisions[ 'File B' ][ 0 ], before[ 2 ].revisions[ 0 ].revid
	] );
	// Double-check no new revisions appeared on any fixture page
	for ( const title of fixturePages ) {
		const q = await api( { action: 'query', prop: 'info', titles: title } );
		const latestRev = q.query.pages[ 0 ].lastrevid;
		const pageKeyMap = {
			'Layers migration fixture/Direct': 'Direct',
			'Layers migration fixture/Slides 1': 'Slides 1',
			'Layers migration fixture/Slides 2': 'Slides 2',
			'Layers migration fixture/Template': 'Template',
			'Layers migration fixture/Taken': 'Taken',
			'Layers migration fixture/Uses C': 'Uses C'
		};
		const key = pageKeyMap[ title ] || title;
		const expectedRev = ( key && reportedRevisions[ key ]?.[ 0 ] ) || preMigrationData[ title ].preRevId;
		expect( latestRev ).toBe( expectedRev );
	}

	expect( await readPages( plain ) ).toEqual( plainBefore );
	const slideTwoQ = await api( { action: 'query', prop: 'info', titles: 'Slide:Layers migration fixture slide two' } );
	expect( slideTwoQ.query.pages[ 0 ].lastrevid ).toBe( reportedRevisions[ 'Slide two' ][ 0 ] );

	const duration = ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 );
	console.log( `\nJ94 migration checks finished in ${ duration }s.` );
} );
