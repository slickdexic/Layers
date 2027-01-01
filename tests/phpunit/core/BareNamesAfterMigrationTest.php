<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Hooks;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/IsolatedLocalRepoFixture.php';

/**
 * Once the migration has finished, bare set and slide names mean the page's own drawings.
 * @covers \MediaWiki\Extension\Layers\Migration\MigrationState
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\SlideHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks
 * @group Database
 * @group API
 */
class BareNamesAfterMigrationTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;
	use IsolatedLocalRepoFixture;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpIsolatedLocalRepoFixture();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	/**
	 * A page shown shared sets through a template, migrated: it owns copies named as the template names them.
	 * @return Title
	 */
	private function migratedTemplatePage(): Title {
		$image = $this->upload( 'Bare_photo.png' );
		$this->saveSet( $image, 'anatomy', 1, 'Heart' );
		$this->saveSlide( 'Bare_slide', 'default', 'Slide text' );
		$files = $this->pilot->newFilePageMigration();
		$files->commit( $files->plan( $image->getName(), $this->actor ), $this->actor );
		$this->editPage( Title::newFromText( 'Template:Bare frame' ),
			"[[File:Bare_photo.png|layerset=anatomy]]\n[[File:Bare_photo.png|layerset=on]]\n" .
			"[[File:Bare_photo.png|layerset=missing]]\n{{#Slide:Bare_slide}}", '', NS_MAIN, $this->actor );
		$page = Title::newFromText( 'Bare names page' );
		$this->editPage( $page, '{{Bare frame}}', '', NS_MAIN, $this->actor );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
			->where( [ 'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
			->caller( __METHOD__ )->execute();
		$this->getDb()->newInsertQueryBuilder()->insertInto( 'page_props' )->row( [
			'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY,
			'pp_value' => '[["file","Bare_photo.png","anatomy"],["slide","Bare_slide",""]]'
		] )->caller( __METHOD__ )->execute();
		$copies = $this->pilot->newPageCopyMigration();
		$plan = $copies->plan( $page->getArticleID(), $this->actor );
		$this->assertSame( [ 'anatomy', 'Bare_slide' ], array_column( $plan['copies'], 'name' ) );
		$copies->commit( $plan, $this->actor );
		return $page;
	}

	/**
	 * @param Title $page
	 * @return ParserOutput
	 */
	private function parse( Title $page, ?string $text = null ): ParserOutput {
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $page );
		return $this->getServiceContainer()->getParserFactory()->create()->parse(
			$text ?? $revision->getContent( 'main' )->getText(), $page, ParserOptions::newFromAnon(), true, true,
			$revision->getId() );
	}

	public function testBareNamesShowTheSharedSetsUntilTheMigrationIsRecorded(): void {
		$page = $this->migratedTemplatePage();
		$this->assertNull( ParserOptions::newFromAnon()->getOption( MigrationState::PARSER_OPTION ) );
		$this->assertStringNotContainsString( MigrationState::PARSER_OPTION,
			ParserOptions::newFromAnon()->optionsHash( [ MigrationState::PARSER_OPTION ] ) );
		$output = $this->parse( $page );
		$this->assertNull( $output->getExtensionData( BoundSlideHooks::DATA_KEY ) );
		$this->assertContains( 'ext.layers', $output->getModules() );
	}

	public function testAfterTheMigrationBareNamesMeanThePagesOwnDrawings(): void {
		$page = $this->migratedTemplatePage();
		MigrationState::markComplete( $this->getDb() );
		$options = ParserOptions::newFromAnon();
		$this->assertTrue( $options->getOption( MigrationState::PARSER_OPTION ) );
		$this->assertStringContainsString( MigrationState::PARSER_OPTION . '=1',
			$options->optionsHash( [ MigrationState::PARSER_OPTION ] ) );

		$output = $this->parse( $page );
		$surfaces = $this->surfaces( $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $page ) );
		$ids = array_column( $surfaces, 'id', 'label' );
		$bound = array_keys( $output->getExtensionData( BoundSlideHooks::DATA_KEY ) ?? [] );
		$this->assertEqualsCanonicalizing( [ 'v1:' . $page->getArticleID() . ':' . $ids['anatomy'],
			'v1:' . $page->getArticleID() . ':' . $ids['Bare_slide'] ], $bound,
			'the named set finds anatomy; on targets missing Default; the slide finds its own layer set' );
		$this->assertSame( 1, substr_count( $output->getContentHolderText(),
			'data-layers-binding="v1:' . $page->getArticleID() . ':' . $ids['anatomy'] . '"' ) );
		// "missing" names a drawing the page does not have: nothing is shown, and editors may create it.
		$this->assertTrue( $output->getExtensionData( BoundSlideHooks::CREATABLE_KEY ) );
		$this->assertNull( $output->getExtensionData( BoundSlideHooks::ADOPTABLE_KEY ) );
		$this->assertContains( 'ext.layers.history', $output->getModules() );
		$this->assertNotContains( 'ext.layers', $output->getModules() );
	}

	public function testMigratedOwnedModulesRetainExplicitLegacyReaderAndConfig(): void {
		$page = $this->migratedTemplatePage();
		$legacy = $this->upload( 'Owned_reader_legacy.png' );
		$id = $this->saveSet( $legacy, 'Retained', 1, 'Retained legacy note' );
		MigrationState::markComplete( $this->getDb() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $page );
		$owned = $this->parse( $page );
		$this->assertContains( 'ext.layers.history', $owned->getModules() );
		$this->assertNotContains( 'ext.layers', $owned->getModules() );
		$display = function ( ParserOutput $parsed, string $extra = '', array $query = [] ) use ( $page, $revision ) {
			$context = new RequestContext();
			$context->setTitle( $page );
			$context->setUser( $this->actor );
			$context->setRequest( new FauxRequest( $query ) );
			$out = new OutputPage( $context );
			$out->setRevisionId( $revision->getId() );
			$out->addParserOutput( $parsed, ParserOptions::newFromAnon() );
			$out->addHTML( $extra );
			Hooks::onBeforePageDisplay( $out, null );
			$vars = [];
			Hooks::onMakeGlobalVariablesScript( $vars, $out );
			$this->assertTrue( $vars['wgLayersEnabled'] );
			$this->assertArrayHasKey( 'wgLayersCanEdit', $vars );
			$this->assertArrayHasKey( 'wgLayersMaxBytes', $vars );
			$this->assertContains( 'ext.layers.history', $out->getModules() );
			return $out->getModules();
		};
		$this->assertNotContains( 'ext.layers', $display( $owned ) );
		$this->assertNotContains( 'ext.layers', $display( $owned ), 'A cached owner page also needs only history' );
		// The media-link path may emit an explicit marker without a parser module.
		$this->assertContains( 'ext.layers', $display( $owned, '<img data-layer-setid="' . $id . '">' ) );
		$this->assertContains( 'ext.layers', $display( $owned, '', [ 'layers' => 'id:' . $id ] ) );
		$mixed = $this->parse( $page, "{{Bare frame}}\n[[File:Owned_reader_legacy.png|thumb|layerset=id:$id]]" );
		$this->assertStringContainsString( 'data-layer-setid="' . $id . '"', $mixed->getContentHolderText() );
		$this->assertContains( 'ext.layers', $mixed->getModules() );
		$this->assertContains( 'ext.layers', $display( $mixed ) );

		// An old owner-only parse can be refreshed once without rejecting true mixed pages.
		$cached = new ParserOutput();
		$cached->addModules( [ 'ext.layers', 'ext.layers.history' ] );
		$cached->setExtensionData( 'layers-exact-row-reference-version', 2 );
		$cached->setContentHolderText( '<img class="layers-bound-file">' );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $cached ) );
		$cached->setContentHolderText( '<img class="layers-bound-file"><img data-layer-setid="' . $id . '">' );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $cached ) );
		$cached->setExtensionData( 'layers-viewer-module-version', 1 );
		$cached->setContentHolderText( '<img class="layers-bound-file">' );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $cached ) );
	}

	public function testATemplateShowingTwoFilesSetsOfOneNameFindsEachFilesCopy(): void {
		$files = $this->pilot->newFilePageMigration();
		foreach ( [ 'Row_one.png', 'Row_two.png' ] as $name ) {
			$file = $this->upload( $name );
			$this->saveSet( $file, 'default', 1, $name );
			$files->commit( $files->plan( $file->getName(), $this->actor ), $this->actor );
		}
		$this->editPage( Title::newFromText( 'Template:Row' ), '[[File:{{{1}}}|layerset=default]]', '', NS_MAIN,
			$this->actor );
		$page = Title::newFromText( 'Rows page' );
		$this->editPage( $page, "{{Row|Row_one.png}}\n{{Row|Row_two.png}}", '', NS_MAIN, $this->actor );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
			->where( [ 'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
			->caller( __METHOD__ )->execute();
		$this->getDb()->newInsertQueryBuilder()->insertInto( 'page_props' )->row( [
			'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY,
			'pp_value' => '[["file","Row_one.png","default"],["file","Row_two.png","default"]]'
		] )->caller( __METHOD__ )->execute();
		$copies = $this->pilot->newPageCopyMigration();
		$plan = $copies->plan( $page->getArticleID(), $this->actor );
		$this->assertSame( [ [ 'default', true ], [ 'default', true ] ],
			array_map( static fn ( $c ) => [ $c['name'], $c['template'] ], $plan['copies'] ) );
		$this->assertSame( [], $plan['notMoved'] );
		$copies->commit( $plan, $this->actor );

		MigrationState::markComplete( $this->getDb() );
		$surfaces = $this->surfaces( $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $page ) );
		$ids = [];
		foreach ( $surfaces as $surface ) {
			$this->assertSame( 'default', $surface['label'] );
			$ids[$surface['source']['fileTitle']] = $surface['id'];
		}
		$this->assertCount( 2, $ids, 'Equal layer-set names retain both independent file identities' );
		$this->assertEqualsCanonicalizing( [ 'v1:' . $page->getArticleID() . ':' . $ids['File:Row_one.png'],
			'v1:' . $page->getArticleID() . ':' . $ids['File:Row_two.png'] ],
			array_keys( $this->parse( $page )->getExtensionData( BoundSlideHooks::DATA_KEY ) ?? [] ) );
	}

	public function testEditLinksAndRenamesUnderstandBareNamesAfterTheMigration(): void {
		$page = Title::newFromText( 'Bare links page' );
		$this->editPage( $page, "Intro\n{{#Slide:Deck}}", '', NS_MAIN, $this->actor );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$base = $lookup->getRevisionByTitle( $page )->getId();
		$this->assertSame( [], $this->pilot->listBoundEditorSelections( $page->getArticleID(), $base, $this->actor ),
			'before the migration a bare name is a shared slide' );

		MigrationState::markComplete( $this->getDb() );
		$this->assertSame( [ [ 'Deck', true ] ], array_map( static fn ( $s ) => [ $s['label'], $s['create'] ?? false ],
			$this->pilot->listBoundEditorSelections( $page->getArticleID(), $base, $this->actor ) ) );

		$slide = static fn ( string $label ) => json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ [
			'id' => 'deck', 'kind' => 'slide', 'label' => $label, 'layers' => [],
			'canvas' => [ 'width' => 800, 'height' => 600, 'backgroundColor' => '#ffffff',
				'backgroundVisible' => true, 'backgroundOpacity' => 1 ] ] ] ] );
		$first = $this->doApiRequestWithToken( [ 'action' => 'layerspublish', 'owner' => $page->getPrefixedText(),
			'baserevid' => $base, 'data' => $slide( 'Deck' ) ], null, $this->actor )[0]['layerspublish']['revid'];
		$this->assertSame( [ [ 'Deck', false ] ], array_map( static fn ( $s ) => [ $s['label'], $s['create'] ?? false ],
			$this->pilot->listBoundEditorSelections( $page->getArticleID(), $first, $this->actor ) ) );

		$renamed = $this->doApiRequestWithToken( [ 'action' => 'layerspublish', 'owner' => $page->getPrefixedText(),
			'baserevid' => $first, 'data' => $slide( 'Deck two' ) ], null, $this->actor )[0]['layerspublish']['revid'];
		$this->assertSame( "Intro\n{{#Slide:Deck two}}",
			$lookup->getRevisionById( $renamed )->getContent( 'main' )->getText() );
	}

	public function testSharedSetsCannotBeChangedAfterTheMigration(): void {
		$siteinfo = [ 'action' => 'query', 'meta' => 'siteinfo', 'siprop' => 'general' ];
		$this->assertFalse( $this->doApiRequest( $siteinfo )[0]['query']['general']['layerspagehistorymigrated'] );
		$image = $this->upload( 'Frozen_photo.png' );
		MigrationState::markComplete( $this->getDb() );
		$this->assertTrue( $this->doApiRequest( $siteinfo )[0]['query']['general']['layerspagehistorymigrated'] );
		$this->expectApiErrorCode( 'migrated' );
		$this->doApiRequestWithToken( [ 'action' => 'layerssave', 'filename' => $image->getName(),
			'data' => '[]', 'setname' => 'anatomy' ], null, $this->actor );
	}

	public function testGalleriesAreMigratedAndThenShowThePagesOwnDrawings(): void {
		$files = $this->pilot->newFilePageMigration();
		$one = $this->upload( 'Gallery_one.png' );
		$this->saveSet( $one, 'anatomy', 1, 'Heart' );
		$two = $this->upload( 'Gallery_two.png' );
		$this->saveSet( $two, 'labels', 1, 'Latest' );
		$this->upload( 'Gallery_three.png' );
		foreach ( [ $one, $two ] as $file ) {
			$files->commit( $files->plan( $file->getName(), $this->actor ), $this->actor );
		}
		$page = Title::newFromText( 'Gallery page' );
		$this->editPage( $page, "<gallery>\nFile:Gallery_one.png|layerset=anatomy|One\n" .
			"File:Gallery_two.png|Two\nFile:Gallery_three.png|Three\n</gallery>", '', NS_MAIN, $this->actor );

		// The HTML and legacy search property contain both saved sets. With only
		// gallery activation, the viewer displays just the explicitly selected card.
		$before = $this->parse( $page );
		$this->assertSame( 3, substr_count( $before->getContentHolderText(), 'data-layers-large=' ) );
		$this->assertStringNotContainsString( 'data-layer-data=', $before->getContentHolderText() );
		$this->assertStringNotContainsString( '|layerset=', $before->getContentHolderText() );
		$this->assertSame( [ 'gallery' => true ], $before->getJsConfigVars()['wgLayersViewerSources'] );
		$this->assertSame( 1, substr_count( $before->getContentHolderText(), 'data-layers-gallery=' ) );
		$shown = $before->getPageProperty( ShownLayerSets::PROPERTY );
		$this->assertSame( [ [ 'file', 'Gallery_one.png', 'anatomy' ], [ 'file', 'Gallery_two.png', '' ] ],
			ShownLayerSets::decode( $shown ) );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
			->where( [ 'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
			->caller( __METHOD__ )->execute();
		$this->getDb()->newInsertQueryBuilder()->insertInto( 'page_props' )->row( [
			'pp_page' => $page->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY, 'pp_value' => $shown
		] )->caller( __METHOD__ )->execute();

		// The recorded empty selector must not turn a hidden payload into a local copy.
		$copies = $this->pilot->newPageCopyMigration();
		$plan = $copies->plan( $page->getArticleID(), $this->actor );
		$this->assertNull( $plan['problem'] );
		$this->assertSame( [ [ 'anatomy', true ] ],
			array_map( static fn ( $c ) => [ $c['name'], $c['template'] ], $plan['copies'] ) );
		$this->assertSame( [], $plan['notMoved'] );
		$this->assertNull( $plan['main'], 'gallery lines keep their text' );
		$copies->commit( $plan, $this->actor );

		MigrationState::markComplete( $this->getDb() );
		$after = $this->parse( $page );
		$ids = array_column( $this->surfaces(
			$this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $page ) ), 'id', 'label' );
		$this->assertSame( [ 'anatomy' ], array_keys( $ids ) );
		$this->assertSame( [ 'v1:' . $page->getArticleID() . ':' . $ids['anatomy'] ],
			array_keys( $after->getExtensionData( BoundSlideHooks::DATA_KEY ) ?? [] ) );
		$this->assertSame( 1, substr_count( $after->getContentHolderText(), 'data-layers-binding=' ) );
		$this->assertStringNotContainsString( 'data-layer-data=', $after->getContentHolderText(),
			'never a shared set' );
		$this->assertContains( 'ext.layers', $before->getModules() );
		$this->assertContains( 'ext.layers.history', $after->getModules() );
		$this->assertNotContains( 'ext.layers', $after->getModules() );
	}

	public function testImagesOutsideAParseShowNoSharedSetAfterTheMigration(): void {
		$image = $this->upload( 'Category_photo.png' );
		$this->saveSet( $image, 'anatomy', 1, 'Heart' );
		$thumb = $image->transform( [ 'width' => 100 ] );
		$render = static function () use ( $thumb ): array {
			$attribs = [];
			$link = [];
			\MediaWiki\Extension\Layers\Hooks\WikitextHooks::onThumbnailBeforeProduceHTML( $thumb, $attribs, $link );
			return $attribs;
		};
		$before = $render();
		$this->assertSame( '1', $before['data-layers-deferred'], 'a category gallery requests the latest set' );
		$this->assertSame( 'on', $before['data-layers-intent'] );
		$this->assertArrayNotHasKey( 'data-layer-data', $before );
		MigrationState::markComplete( $this->getDb() );
		$this->assertSame( [], $render() );
	}
}
