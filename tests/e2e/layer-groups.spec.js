/* eslint-env node */
/** Layers editor folders and nested layers in the native owner-page workflow. */
const { test, expect } = require( '@playwright/test' );
const { LayersEditorPage, getAcceptanceConfig } = require( './fixtures' );

const config = getAcceptanceConfig();
const hasServer = Boolean( process.env.MW_SERVER || config?.base );
const describeGroups = hasServer ? test.describe : test.describe.skip;

describeGroups( 'Layer Groups', () => {
	let editorPage;
	const layers = page => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'layers' ) );
	const historyIndex = page => page.evaluate( () => window.layersEditorInstance.historyManager.historyIndex );
	const selected = page => page.evaluate( () => window.layersEditorInstance.stateManager.get( 'selectedLayerIds' ).slice().sort() );
	const rows = page => page.locator( '.layer-item:not(.background-layer-item)' );
	const row = ( page, id ) => page.locator( `.layer-item[data-layer-id="${ id }"]` );
	const folderRow = page => page.locator( '.layer-item-group' );
	const folder = async page => ( await layers( page ) ).find( item => item.type === 'group' );

	test.beforeEach( async ( { page } ) => {
		editorPage = new LayersEditorPage( page );
		await editorPage.login();
		await editorPage.openEditor();
		await expect( rows( page ) ).toHaveCount( 0 );
	} );

	async function draw( page, type, start ) {
		const prior = await layers( page );
		await editorPage.selectTool( type );
		await editorPage.drawOnCanvas( start, 80, start + 50, 130 );
		await expect( rows( page ) ).toHaveCount( prior.length + 1 );
		const created = ( await layers( page ) ).find( item => !prior.some( old => old.id === item.id ) );
		expect( created?.type ).toBe( type );
		return created.id;
	}

	async function addEmptyFolder( page ) {
		await editorPage.selectTool( 'pointer' );
		await editorPage.clickCanvas( 10, 10 );
		await expect.poll( () => selected( page ) ).toEqual( [] );
		const before = ( await layers( page ) ).length;
		await page.getByRole( 'button', { name: 'Add folder', exact: true } ).click();
		await expect( folderRow( page ) ).toHaveCount( 1 );
		await expect.poll( async () => ( await layers( page ) ).length ).toBe( before + 1 );
		const created = await folder( page );
		expect( created.children ).toEqual( [] );
		return created.id;
	}

	async function makeGroup( page, secondType = 'rectangle' ) {
		const ids = [ await draw( page, 'rectangle', 80 ), await draw( page, secondType, 180 ) ];
		await editorPage.selectTool( 'pointer' );
		await page.keyboard.press( 'Control+a' );
		await expect.poll( () => selected( page ) ).toEqual( ids.slice().sort() );
		await page.keyboard.press( 'Control+g' );
		await expect( folderRow( page ) ).toHaveCount( 1 );
		const group = await folder( page );
		expect( group.children.slice().sort() ).toEqual( ids.slice().sort() );
		for ( const id of ids ) {
			await expect( row( page, id ) ).toHaveClass( /layer-item-child/ );
			expect( ( await layers( page ) ).find( item => item.id === id ).parentGroup ).toBe( group.id );
		}
		return { groupId: group.id, ids };
	}

	async function collapse( page, groupId, ids ) {
		const toggle = row( page, groupId ).locator( '.layer-expand-toggle' );
		await expect( toggle ).toHaveAttribute( 'aria-expanded', 'true' );
		await toggle.click();
		await expect( toggle ).toHaveAttribute( 'aria-expanded', 'false' );
		for ( const id of ids ) {
			await expect( row( page, id ) ).toBeHidden();
		}
		await expect.poll( async () => ( await folder( page ) ).expanded ).toBe( false );
		return toggle;
	}

	function deleteDialog( page ) {
		return page.getByRole( 'alertdialog', { name: 'Delete Folder', exact: true } );
	}

	describeGroups( 'Group Creation', () => {
		test( 'can create an empty folder', async ( { page } ) => {
			await addEmptyFolder( page );
			await expect( folderRow( page ) ).toHaveClass( /folder-empty/ );
			await expect( rows( page ) ).toHaveCount( 1 );
		} );

		test( 'can create group from selected layers (Ctrl+G)', async ( { page } ) => {
			await makeGroup( page );
			await expect( rows( page ) ).toHaveCount( 3 );
		} );

		test( 'group contains selected layers as children', async ( { page } ) => {
			const { ids } = await makeGroup( page, 'circle' );
			await expect( page.locator( '.layer-item-child' ) ).toHaveCount( ids.length );
		} );
	} );

	describeGroups( 'Group Expansion', () => {
		test( 'can collapse a group', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			await collapse( page, groupId, ids );
			expect( ( await layers( page ) ).length ).toBe( 3 );
		} );

		test( 'can expand a collapsed group', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			const toggle = await collapse( page, groupId, ids );
			await toggle.click();
			await expect( toggle ).toHaveAttribute( 'aria-expanded', 'true' );
			for ( const id of ids ) {
				await expect( row( page, id ) ).toBeVisible();
			}
			await expect.poll( async () => ( await folder( page ) ).expanded ).toBe( true );
		} );

		test( 'group expansion state persists after save', async ( { page, browser } ) => {
			const { groupId, ids } = await makeGroup( page );
			await collapse( page, groupId, ids );
			await editorPage.withDisposableSaveFixture( async publish => {
				const saved = await publish( () => page.locator( editorPage.selectors.saveButton ).click() );
				const savedFolder = JSON.parse( saved.layers ).surfaces[ 0 ].layers.find( item => item.id === groupId );
				expect( savedFolder.expanded ).toBe( false );
				const context = await browser.newContext();
				try {
					const reopened = await context.newPage();
					const fresh = new LayersEditorPage( reopened );
					await fresh.login();
					await fresh.openEditor();
					await expect( row( reopened, groupId ).locator( '.layer-expand-toggle' ) ).toHaveAttribute( 'aria-expanded', 'false' );
					for ( const id of ids ) {
						await expect( row( reopened, id ) ).toBeHidden();
					}
				} finally { await context.close(); }
			} );
		} );
	} );

	describeGroups( 'Group Visibility', () => {
		test( 'toggling group visibility affects children', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			const visibility = () => layers( page ).then( items => items.filter( item => [ groupId, ...ids ].includes( item.id ) )
				.map( item => item.visible !== false && item.visible !== 0 ) );
			expect( await visibility() ).toEqual( [ true, true, true ] );
			await row( page, groupId ).locator( '.layer-visibility' ).click();
			await expect.poll( visibility ).toEqual( [ false, false, false ] );
			await row( page, groupId ).locator( '.layer-visibility' ).click();
			await expect.poll( visibility ).toEqual( [ true, true, true ] );
		} );
	} );

	describeGroups( 'Ungroup', () => {
		test( 'can ungroup layers (Ctrl+Shift+G)', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			await row( page, groupId ).locator( '.layer-grab-area' ).click();
			await page.keyboard.press( 'Control+Shift+g' );
			await expect( folderRow( page ) ).toHaveCount( 0 );
			const remaining = await layers( page );
			expect( remaining.map( item => item.id ).sort() ).toEqual( ids.slice().sort() );
			expect( remaining.every( item => !item.parentGroup ) ).toBe( true );
		} );
	} );

	describeGroups( 'Drag and Drop', () => {
		test( 'can drag layer into a group', async ( { page } ) => {
			const id = await draw( page, 'rectangle', 80 );
			const folderId = await addEmptyFolder( page );
			const source = row( page, id ).locator( '.layer-grab-area' ), target = row( page, folderId );
			await expect( source ).toBeVisible();
			await expect( target ).toBeVisible();
			await source.dragTo( target );
			await expect.poll( async () => ( await folder( page ) ).children ).toEqual( [ id ] );
			expect( ( await layers( page ) ).find( item => item.id === id ).parentGroup ).toBe( folderId );
			await expect( row( page, id ) ).toHaveClass( /layer-item-child/ );
		} );
	} );

	describeGroups( 'Group Selection', () => {
		test( 'clicking a folder selects its root and moves all child layers', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			await editorPage.clickCanvas( 10, 10 );
			await expect.poll( () => selected( page ) ).toEqual( [] );
			await row( page, groupId ).click( { position: { x: 6, y: 8 } } );
			await expect.poll( () => selected( page ) ).toEqual( [ groupId ] );
			const members = ( await layers( page ) ).filter( item => ids.includes( item.id ) );
			const positions = () => layers( page ).then( items => members.map( member => {
				const item = items.find( layer => layer.id === member.id );
				return [ item.x, item.y, item.parentGroup ];
			} ) );
			expect( members.length ).toBe( 2 );
			await page.keyboard.press( 'ArrowRight' );
			await expect.poll( positions ).toEqual( members.map( item => [ item.x + 1, item.y, groupId ] ) );
			expect( ( await folder( page ) ).children.slice().sort() ).toEqual( ids.slice().sort() );
			expect( await selected( page ) ).toEqual( [ groupId ] );
		} );
	} );

	describeGroups( 'Group Deletion', () => {
		test( 'deleting group shows options dialog', async ( { page } ) => {
			const { groupId, ids } = await makeGroup( page );
			await row( page, groupId ).click( { position: { x: 6, y: 8 } } );
			await expect.poll( () => selected( page ) ).toEqual( [ groupId ] );
			await expect( page.locator( '.layers-panel' ) ).toBeFocused();
			const before = await layers( page );
			const beforeHistory = await historyIndex( page );
			await page.keyboard.press( 'Delete' );
			const dialog = deleteDialog( page );
			await expect( dialog ).toBeVisible();
			await expect( dialog ).toContainText( `This folder contains ${ ids.length } layer(s)` );
			await expect( dialog.getByRole( 'button', { name: 'Delete folder only (keep layers)', exact: true } ) ).toBeVisible();
			await expect( dialog.getByRole( 'button', { name: 'Delete folder and all layers inside', exact: true } ) ).toBeVisible();
			await page.keyboard.press( 'Escape' );
			await expect( dialog ).toHaveCount( 0 );
			expect( await layers( page ) ).toEqual( before );
			expect( await selected( page ) ).toEqual( [ groupId ] );
			expect( await historyIndex( page ) ).toBe( beforeHistory );
			await expect( page.locator( '.layers-panel' ) ).toBeFocused();
		} );

		test( 'can delete folder only, keeping children', async ( { page } ) => {
			const { groupId } = await makeGroup( page );
			const before = await layers( page );
			const beforeHistory = await historyIndex( page );
			const expected = before.filter( item => item.id !== groupId ).map( item => {
				const copy = { ...item };
				delete copy.parentGroup;
				return copy;
			} );
			await row( page, groupId ).locator( '.layer-delete' ).click();
			const dialog = deleteDialog( page );
			await expect( dialog ).toBeVisible();
			await dialog.getByRole( 'button', { name: 'Delete folder only (keep layers)', exact: true } ).click();
			await expect( dialog ).toHaveCount( 0 );
			await expect( folderRow( page ) ).toHaveCount( 0 );
			await expect.poll( () => layers( page ) ).toEqual( expected );
			expect( await historyIndex( page ) ).toBe( beforeHistory + 1 );
			await editorPage.undo();
			await expect.poll( () => layers( page ) ).toEqual( before );
			await expect( folderRow( page ) ).toHaveCount( 1 );
			expect( await historyIndex( page ) ).toBe( beforeHistory );
			await editorPage.redo();
			await expect.poll( () => layers( page ) ).toEqual( expected );
			expect( await historyIndex( page ) ).toBe( beforeHistory + 1 );
		} );
	} );
} );
