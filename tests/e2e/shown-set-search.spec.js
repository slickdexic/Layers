/* eslint-env node */
/**
 * J80 Acceptance: Search finds a page by the shared layer set it shows
 * Proves in real Chromium on the test wiki (http://localhost:8080) that:
 * 1. Special:Search finds a page by words that exist only in a shared layer set or slide the page shows.
 * 2. Special:Search shows the layer text as the snippet with the search word highlighted (.searchmatch).
 * 3. Saving a new revision of the shared set updates search results without editing the owner page.
 * 4. Deleting the slide (layersdelete) stops finding the owner for the slide word.
 * 5. Restoring the owner and deleting the shared set stops finding the owner for the revised set word.
 * 6. Exact-base CAS cleanup restores baseline wikitext and initial snapshot.
 * The file's File: page follows its set's text too. Special:Search looks only in the main
 * namespace by default, so every search here also asks for the File namespace (ns6).
 */
const { test, expect } = require( '@playwright/test' );
const { migrationSite } = require( './helpers/migration-site' );

test.describe.configure( { mode: 'serial' } );

test( 'search finds a page by words in a shared layer set and slide it shows, and updates on set change or deletion', async ( { page, context } ) => {
	test.setTimeout( 240000 );
	const { api, base, owner, initialRevId, initialMainText, initialSnapshot,
		csrfToken, acknowledge, restore } = await migrationSite( context, 'shown' );
	const imageFile = { name: 'Shown.png' };
	const setName = 'j80-search-probe';
	const filePage = 'File:' + imageFile.name;
	const slide = 'J80_Search_Probe';

	const image = { filename: imageFile.name, setname: setName };
	const slideKey = { slidename: slide };
	const current = async key => {
		const data = await api( { action: 'layersinfo', ...key } );
		expect( data.error ).toBeUndefined();
		return data.layersinfo.layerset;
	};
	expect( await current( image ) ).toBeFalsy();
	expect( await current( slideKey ) ).toBeFalsy();
	const pending = new Map();
	const remove = async key => {
		const set = await current( key );
		expect( String( set.id ), 'Refusing to remove another edit' ).toBe( String( pending.get( key ) ) );
		const deleted = await api( { action: 'layersdelete', ...key, setname: set.name, token: csrfToken }, true );
		expect( deleted.layersdelete?.success ).toBeTruthy();
		pending.delete( key );
	};

	// Generate three distinct random words: letters only, at least ten characters long
	const randomWord = ( prefix ) => {
		const chars = 'abcdefghijklmnopqrstuvwxyz';
		let res = prefix;
		while ( res.length < 14 ) {
			res += chars.charAt( Math.floor( Math.random() * chars.length ) );
		}
		return res;
	};

	const word1 = randomWord( 'probefile' );
	const word2 = randomWord( 'probeslide' );
	const word3 = randomWord( 'proberev' );

	// Helper: search Special:Search in Chromium and poll up to maxWaitMs until result matches or clears
	const searchUntil = async ( word, targetTitle, expectFound = true, maxWaitMs = 60000 ) => {
		const startTime = Date.now();
		const searchUrl = `${ base }/index.php?title=Special:Search&search=${ encodeURIComponent( word ) }&fulltext=1&ns0=1&ns6=1`;
		while ( Date.now() - startTime < maxWaitMs ) {
			await page.goto( searchUrl );
			// A missing target only counts on a page where the search ran
			await expect( page.locator( '.searchresults' ) ).toHaveCount( 1 );
			const results = page.locator( '.mw-search-result' );
			const count = await results.count();
			let foundTarget = null;
			for ( let i = 0; i < count; i++ ) {
				const item = results.nth( i );
				const heading = await item.locator( '.mw-search-result-heading a' ).textContent();
				const cleanHeading = heading ? heading.trim().replace( /_/g, ' ' ) : '';
				if ( cleanHeading === targetTitle.replace( /_/g, ' ' ) ) {
					foundTarget = item;
					break;
				}
			}
			if ( expectFound && foundTarget ) {
				const elapsedSeconds = Number( ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 ) );
				const snippet = ( await foundTarget.locator( '.searchresult' ).allTextContents() ).join( ' ' );
				const highlighted = ( await foundTarget.locator( '.searchresult .searchmatch' ).allTextContents() ).join( ' ' );
				return { found: true, elapsedSeconds, snippet, highlighted, count, item: foundTarget };
			}
			if ( !expectFound && !foundTarget ) {
				const elapsedSeconds = Number( ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 ) );
				return { found: false, elapsedSeconds, count };
			}
			await page.waitForTimeout( 1000 );
		}
		throw new Error( `Timed out waiting for search "${ word }" (expectFound=${ expectFound }, target="${ targetTitle }") after ${ maxWaitMs / 1000 }s` );
	};

	try {
		// =========================================================================
		// Step 1: Make three words (letters only, >=10 long, random).
		//         Check that Special:Search finds nothing for each.
		//         Record owner's current revision, main text and snapshot.
		// =========================================================================
		expect( word1.length ).toBeGreaterThanOrEqual( 10 );
		expect( word2.length ).toBeGreaterThanOrEqual( 10 );
		expect( word3.length ).toBeGreaterThanOrEqual( 10 );
		expect( /^[a-z]+$/.test( word1 ) ).toBe( true );
		expect( /^[a-z]+$/.test( word2 ) ).toBe( true );
		expect( /^[a-z]+$/.test( word3 ) ).toBe( true );

		for ( const w of [ word1, word2, word3 ] ) {
			await page.goto( `${ base }/index.php?title=Special:Search&search=${ encodeURIComponent( w ) }&fulltext=1&ns0=1&ns6=1` );
			await expect( page.locator( '.searchresults' ) ).toHaveCount( 1 );
			const resultCount = await page.locator( '.mw-search-result' ).count();
			expect( resultCount ).toBe( 0 );
		}

		// =========================================================================
		// Step 2: Save set j80-search-probe with text layer containing word 1,
		//         and slide J80_Search_Probe with text layer containing word 2.
		//         Publish owner main text plus embeds via exact-base publication.
		// =========================================================================

		// Save shared set j80-search-probe on first JPEG or PNG
		const savedFileSet = await api( {
			action: 'layerssave',
			filename: imageFile.name,
			setname: setName,
			data: JSON.stringify( [ {
				id: 'text_word1',
				type: 'text',
				x: 20,
				y: 20,
				fontSize: 20,
				fontFamily: 'Arial',
				color: '#000000',
				text: `Shared label with ${ word1 }`,
				visible: true
			} ] ),
			token: csrfToken
		}, true );
		expect( savedFileSet.layerssave?.success ).toBeTruthy();
		pending.set( image, savedFileSet.layerssave.layersetid );

		// Save slide J80_Search_Probe with word 2
		const savedSlide = await api( {
			action: 'layerssave',
			slidename: slide,
			data: JSON.stringify( {
				canvasWidth: 800,
				canvasHeight: 600,
				layers: [ {
					id: 'text_word2',
					type: 'text',
					x: 20,
					y: 20,
					fontSize: 20,
					fontFamily: 'Arial',
					color: '#000000',
					text: `Slide note with ${ word2 }`,
					visible: true
				} ]
			} ),
			token: csrfToken
		}, true );
		expect( savedSlide.layerssave?.success ).toBeTruthy();
		pending.set( slideKey, savedSlide.layerssave.layersetid );

		// Publish owner's main text plus embeds by exact-base publication, snapshot unchanged
		const seededMainText = `${ initialMainText }\n\n[[File:${ imageFile.name }|layerset=${ setName }|200px]]\n\n{{#Slide:${ slide }}}`;
		const pubSeed = await api( {
			action: 'layerspublish',
			owner,
			baserevid: String( initialRevId ),
			data: JSON.stringify( initialSnapshot ),
			maintext: seededMainText,
			summary: 'J80: embed shared set and slide for search acceptance',
			token: csrfToken
		}, true );
		expect( pubSeed.layerspublish?.result ).toBe( 'Success' );
		const seedRevId = pubSeed.layerspublish.revid;
		expect( seedRevId ).toBeGreaterThan( initialRevId );
		await acknowledge( pubSeed.layerspublish );

		// =========================================================================
		// Step 3: In Chromium, open Special:Search with fulltext=1 for words 1 & 2:
		//         Owner is a result, snippet contains word highlighted (.searchmatch).
		//         Record how long indexing took (up to 60s reload).
		//         Record whether file's File: page is also a result for word 1.
		// =========================================================================
		const search1 = await searchUntil( word1, owner, true, 60000 );
		expect( search1.found ).toBe( true );
		expect( search1.snippet ).toContain( word1 );
		expect( search1.highlighted ).toContain( word1 );

		// eslint-disable-next-line no-console
		console.log( `[J80] Word 1 ("${ word1 }") indexed on owner in ${ search1.elapsedSeconds }s` );

		// The file's own page is found by its set's text (it has no layer text snippet, a known limit)
		expect( ( await searchUntil( word1, filePage, true, 60000 ) ).found ).toBe( true );

		const search2 = await searchUntil( word2, owner, true, 60000 );
		expect( search2.found ).toBe( true );
		expect( search2.snippet ).toContain( word2 );
		expect( search2.highlighted ).toContain( word2 );
		// eslint-disable-next-line no-console
		console.log( `[J80] Word 2 ("${ word2 }") indexed on owner in ${ search2.elapsedSeconds }s` );

		// =========================================================================
		// Step 4: Save new revision of the set, replacing word 1 with word 3,
		//         without editing the owner. Word 3 finds owner; word 1 no longer does.
		// =========================================================================
		const saveSetRev2 = await api( {
			action: 'layerssave',
			filename: imageFile.name,
			setname: setName,
			data: JSON.stringify( [ {
				id: 'text_word1',
				type: 'text',
				x: 20,
				y: 20,
				fontSize: 20,
				fontFamily: 'Arial',
				color: '#000000',
				text: `Shared label with ${ word3 }`,
				visible: true
			} ] ),
			token: csrfToken
		}, true );
		expect( saveSetRev2.layerssave?.success ).toBeTruthy();
		pending.set( image, saveSetRev2.layerssave.layersetid );

		// Check owner revision was not edited
		const ownerRevCheck = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'ids',
			rvlimit: 1
		} );
		expect( ownerRevCheck.query.pages[ 0 ].revisions[ 0 ].revid ).toBe( seedRevId );

		// Word 3 finds the owner
		const search3 = await searchUntil( word3, owner, true, 60000 );
		expect( search3.found ).toBe( true );
		expect( search3.snippet ).toContain( word3 );
		expect( search3.highlighted ).toContain( word3 );
		// eslint-disable-next-line no-console
		console.log( `[J80] Word 3 ("${ word3 }") found owner after set revision in ${ search3.elapsedSeconds }s` );

		// Word 1 no longer finds the owner or the file
		const search1No = await searchUntil( word1, owner, false, 60000 );
		expect( search1No.found ).toBe( false );
		expect( ( await searchUntil( word3, filePage, true, 60000 ) ).found ).toBe( true );
		expect( ( await searchUntil( word1, filePage, false, 60000 ) ).found ).toBe( false );
		// eslint-disable-next-line no-console
		console.log( `[J80] Word 1 ("${ word1 }") cleared from owner search in ${ search1No.elapsedSeconds }s` );

		// =========================================================================
		// Step 5: Delete the slide with layersdelete. Word 2 no longer finds owner.
		// =========================================================================
		await remove( slideKey );

		// Word 2 no longer finds the owner
		const search2No = await searchUntil( word2, owner, false, 60000 );
		expect( search2No.found ).toBe( false );
		// eslint-disable-next-line no-console
		console.log( `[J80] Word 2 ("${ word2 }") cleared from owner search after slide deletion in ${ search2No.elapsedSeconds }s` );

		// =========================================================================
		// Step 6: Restore owner to text and snapshot recorded in step 1 with
		//         exact-base cleanup, then delete the set. Word 3 no longer finds owner.
		// =========================================================================
		await restore();
		await remove( image );

		// Word 3 no longer finds the owner or the file
		const search3No = await searchUntil( word3, owner, false, 60000 );
		expect( search3No.found ).toBe( false );
		expect( ( await searchUntil( word3, filePage, false, 60000 ) ).found ).toBe( false );
		// eslint-disable-next-line no-console
		console.log( `[J80] Word 3 ("${ word3 }") cleared from owner search after cleanup in ${ search3No.elapsedSeconds }s` );

		// Verify owner wikitext matches initial baseline
		const verifyClean = await api( {
			action: 'query',
			prop: 'revisions',
			titles: owner,
			rvprop: 'content',
			rvslots: 'main'
		} );
		expect( verifyClean.query.pages[ 0 ].revisions[ 0 ].slots.main.content ).toBe( initialMainText );

	} finally {
		await restore();
		for ( const key of pending.keys() ) {
			await remove( key );
		}
	}
} );
