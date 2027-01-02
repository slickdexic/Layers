<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Deferred\LinksUpdate\LinksUpdate;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\DrawingFields;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor;
use MediaWiki\Extension\Layers\Parsoid\NativeGalleryHints;
use MediaWiki\Extension\Layers\Revision\PageOwnedLinksUpdateHook;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Output\OutputPage;
use MediaWiki\Page\WikiPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputFlags;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use MediaWikiIntegrationTestCase;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/TestingAdmissionRegistration.php';

/**
 * Qualifies real revision and draft rendering through both engines on MediaWiki 1.47.
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\DrawingFields
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @covers \MediaWiki\Extension\Layers\Parsoid\NativeGalleryHints
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedLinksUpdateHook
 * @covers \MediaWiki\Extension\Layers\Search\ShownLayerSets
 * @group Database
 */
class ParsoidFunctionMetadataTest extends MediaWikiIntegrationTestCase {

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'Qualifies the 1.47 native Parsoid rendering and links-update paths.' );
		}
		$this->overrideConfigValues( [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null ] );
	}

	public static function provideParserModes(): iterable {
		yield 'legacy' => [ false ];
		yield 'Parsoid' => [ true ];
	}

	public function testNativeGalleryHintMetadataRequiresBoundedCanonicalFileKey(): void {
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$parser = $this->getServiceContainer()->getParserFactory()->create();
		$parser->startExternalParse( Title::newFromText( 'Metadata witness' ), $options, Parser::OT_PREPROCESS, true );
		$valid = 'Metadata_witness.png';
		$invalid = 'Invalid[filename.png';
		$oversize = str_repeat( 'a', 1025 ) . '.png';
		foreach ( [ 'File:Metadata witness.png', $invalid, $oversize ] as $filename ) {
			$this->assertSame( '', WikitextHooks::parserFunctionLayersHint( $parser, $filename, 'Labels' ) );
		}
		$fragment = $parser->getOutput()->getExtensionData( NativeGalleryHints::FRAGMENT_KEY );
		$this->assertEqualsCanonicalizing( [ json_encode( [ $valid, 'Labels' ] ), 'overflow' ],
			array_keys( $fragment ) );

		foreach ( [ false, true ] as $native ) {
			$output = new ParserOutput();
			foreach ( [ $valid, $invalid, $oversize ] as $filename ) {
				NativeGalleryHints::noteConsumption( $output, $filename, 'Labels', 1, $native );
			}
			$key = $native ? NativeGalleryHints::RESOLVED_KEY : NativeGalleryHints::CONSUMED_KEY;
			$this->assertEqualsCanonicalizing( [ json_encode( [ $valid, 'Labels', 1 ] ), 'overflow' ],
				array_keys( $output->getExtensionData( $key ) ) );
			$this->assertSame( $native, (bool)$output->getExtensionData( NativeGalleryHints::UNRESOLVED_KEY ) );
		}
	}

	public function testStaleParsoidCacheRefreshTargetsMediaAndLayersOutput(): void {
		$unrelated = new ParserOutput( '<p>Plain article</p>' );
		$unrelated->setExtensionData( 'core:parsoid-version', '0.24.0' );
		$unrelated->addModules( [ 'site' ] );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $unrelated ) );

		$media = clone $unrelated;
		$media->addImage( 'Synthetic-cache-witness.png' );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $media ) );
		// A v16 native media parse could retain a hidden archived PDF refusal.
		$media->setExtensionData( 'layers-parsoid-media-v16', true );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $media ) );
		$media->setExtensionData( MediaPostProcessor::CACHE_KEY, true );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $media ) );

		$slides = clone $unrelated;
		$slides->addModules( [ 'ext.layers.history' ] );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $slides ) );

		// A missing native slide formerly emitted an error without a reader module.
		$missingSlide = clone $unrelated;
		$missingSlide->setContentHolderText( '<div class="layers-slide-error">Unavailable</div>' );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $missingSlide ) );
		$missingSlide->setExtensionData( MediaPostProcessor::CACHE_KEY, true );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $missingSlide ) );

		$legacy = new ParserOutput( '<p>Legacy article</p>' );
		$legacy->addImage( 'Synthetic-cache-witness.png' );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $legacy ) );
	}

	/** @dataProvider provideParserModes */
	public function testIndependentSavedFragmentsRetainSlideAndFieldMetadata( bool $useParsoid ): void {
		[ $page, $actor, $publisher ] = $this->fixtureOwner();
		$document = $this->fixtureDocument();
		$second = $document['surfaces'][0];
		$second['id'] = 'panel-second';
		$second['label'] = 'Second Slide';
		$second['layers'][0]['text'] = 'Secondary private test layer text';
		$document['surfaces'][] = $second;
		$this->editPage( 'Template:Layers native parser second panel',
			"{{#Slide:Second Slide|noedit}}\n{{#layers_fields:panel-second|Pressure=19 bar}}" );
		$source = "{{#Slide:Welcome Slide}}\n{{#layers_fields:presentation|Station=Inlet}}\n\n" .
			'{{Layers native parser second panel}}';
		$revision = $this->publish( $page, $actor, $publisher, $document, $source );
		$wasMigrated = MigrationState::isComplete( $this->getDb() );
		MigrationState::markComplete( $this->getDb() );
		try {
			$output = $this->renderRevision( $revision, $actor, $useParsoid );
			$context = [ 'revisionId' => $revision->getId(), 'pageId' => $page->getId() ];
			$first = 'v1:' . $page->getId() . ':presentation';
			$second = 'v1:' . $page->getId() . ':panel-second';
			$html = $output->getContentHolderText();
			$this->assertStringContainsString( 'data-layers-binding="' . $first . '"', $html );
			$this->assertStringContainsString( 'data-layers-binding="' . $second . '"', $html );
			$this->assertStringContainsString( 'data-layers-noedit="1"', $html );
			$this->assertStringNotContainsString( $document['surfaces'][0]['layers'][0]['text'], $html );
			$this->assertStringNotContainsString( 'Secondary private test layer text', $html );
			$this->assertEquals( [ $first => $context, $second => $context ],
				BoundSlideHooks::bindings( $output ) );
			$out = new OutputPage( new RequestContext() );
			$out->setTitle( $page->getTitle() );
			$out->setRevisionId( $revision->getId() );
			$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
			BoundSlideHooks::output( $out, $output, $pilot );
			$this->assertContains( 'ext.layers.history', $out->getModules() );
			$this->assertEqualsCanonicalizing( [ '["presentation","Station","Inlet"]',
				'["panel-second","Pressure","19 bar"]' ],
				array_keys( $output->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [] ) );
			$this->assertTrue( $output->getOutputFlag( ParserOutputFlags::VARY_REVISION ) );
		} finally {
			if ( !$wasMigrated ) {
				MigrationState::clear( $this->getDb() );
			}
		}
	}

	public function testMergedBindingMetadataRefusesOnlyConflictingRevisionContexts(): void {
		[ $page, $actor, $publisher ] = $this->fixtureOwner();
		$document = $this->fixtureDocument();
		$second = $document['surfaces'][0];
		$second['id'] = 'panel-second';
		$second['label'] = 'Second Slide';
		$document['surfaces'][] = $second;
		$earlier = $this->publish( $page, $actor, $publisher, $document, 'Earlier binding context' );
		$later = $this->publish( $page, $actor, $publisher, $document, 'Later binding context' );
		$title = $page->getTitle();
		$pageId = $page->getId();
		$binding = [ 'pageId' => $pageId, 'surfaceId' => 'presentation' ];
		$oldOutput = new ParserOutput();
		$newOutput = new ParserOutput();
		[ $conflicted ] = BoundSlideHooks::registerForRevision( $title, $earlier, $oldOutput, $binding );
		BoundSlideHooks::registerForRevision( $title, $later, $newOutput, $binding );
		[ $independent ] = BoundSlideHooks::registerForRevision( $title, $later, $newOutput,
			[ 'pageId' => $pageId, 'surfaceId' => 'panel-second' ] );
		$oldContext = [ 'revisionId' => $earlier->getId(), 'pageId' => $pageId ];
		$newContext = [ 'revisionId' => $later->getId(), 'pageId' => $pageId ];
		$this->assertSame( [ $conflicted => $oldContext ], BoundSlideHooks::bindings( $oldOutput ) );
		$this->assertSame( [ $conflicted => $newContext, $independent => $newContext ],
			BoundSlideHooks::bindings( $newOutput ) );

		$cachedOutput = new ParserOutput();
		$cachedOutput->setExtensionData( BoundSlideHooks::DATA_KEY, [ $conflicted => $oldContext ] );
		foreach ( [ [ $oldOutput, $newOutput ], [ $newOutput, $oldOutput ], [ $cachedOutput, $newOutput ] ]
			as [ $first, $second ] ) {
			$merged = new ParserOutput();
			$first->collectMetadata( $merged );
			$second->collectMetadata( $merged );
			$this->assertSame( [ $independent => $newContext ], BoundSlideHooks::bindings( $merged ) );
		}
	}

	/** @dataProvider provideParserModes */
	public function testIndependentLegacySlidesKeepBothPublicShownSelectors( bool $useParsoid ): void {
		$wasMigrated = MigrationState::isComplete( $this->getDb() );
		MigrationState::clear( $this->getDb() );
		try {
			$this->editPage( 'Template:Layers native shared slide', '{{#Slide:Native-Shared-Beta|layerset=Beta}}' );
			$page = $this->getExistingTestPage();
			$revision = $this->editPage( $page, "{{#Slide:Native-Shared-Alpha|layerset=Alpha}}\n\n" .
				'{{Layers native shared slide}}' )->getNewRevision();
			$output = $this->renderRevision( $revision, $this->getTestUser()->getUser(), $useParsoid );
			$html = $output->getContentHolderText();
			$this->assertStringContainsString( 'data-slide-name="Native-Shared-Alpha"', $html );
			$this->assertStringContainsString( 'data-slide-name="Native-Shared-Beta"', $html );
			$this->assertEqualsCanonicalizing( [ [ ShownLayerSets::SLIDE, 'Native-Shared-Alpha', 'Alpha' ],
				[ ShownLayerSets::SLIDE, 'Native-Shared-Beta', 'Beta' ] ],
				ShownLayerSets::decode( $output->getPageProperty( ShownLayerSets::PROPERTY ) ) );
		} finally {
			if ( $wasMigrated ) {
				MigrationState::markComplete( $this->getDb() );
			}
		}
	}

	/** @dataProvider provideParserModes */
	public function testUnverifiedDraftPreviewDoesNotBorrowAnExistingRevision( bool $useParsoid ): void {
		[ $page, $actor, $publisher ] = $this->fixtureOwner();
		$source = '{{#Slide:' . $page->getId() . ':Welcome Slide|canvas=360x220}}';
		$revision = $this->publish( $page, $actor, $publisher, $this->fixtureDocument(), $source );
		$saved = $this->renderRevision( $revision, $actor, $useParsoid );
		$this->assertStringContainsString( 'data-layers-binding="v1:' . $page->getId() . ':presentation"',
			$saved->getContentHolderText() );

		$options = $this->parserOptions( $useParsoid );
		$options->setIsPreview( true );
		// This deliberately has no verified native or Page Forms preview base.
		$content = new WikitextContent( $source . "\nUnsubmitted preview text" );
		$preview = $this->getServiceContainer()->getContentRenderer()->getParserOutput(
			$content, $page->getTitle(), null, $options );
		$this->assertSame( $useParsoid, $preview->getExtensionData( 'core:parsoid-version' ) !== null );
		$this->assertStringContainsString( 'Unsubmitted preview text', $preview->getContentHolderText() );
		$this->assertStringNotContainsString( 'data-layers-binding=', $preview->getContentHolderText() );
		$this->assertSame( [], BoundSlideHooks::bindings( $preview ) );
		$this->assertTrue( $preview->getOutputFlag( ParserOutputFlags::VARY_REVISION ) );
		$out = new OutputPage( new RequestContext() );
		$out->setTitle( $page->getTitle() );
		BoundSlideHooks::output( $out, $preview, $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' ) );
		$this->assertArrayNotHasKey( 'wgLayersFormPreview', $out->getJsConfigVars() );
	}

	/** @dataProvider provideParserModes */
	public function testNativeLinkAndSearchMetadataFollowCurrentOwner( bool $useParsoid ): void {
		$this->overrideConfigValues( [ 'DisableSearchUpdate' => false, 'SearchType' => null ] );
		[ $owner, $actor, $publisher ] = $this->fixtureOwner();
		$this->editPage( 'LegacyPanelLinkWitness', 'Old layer link target' );
		$this->editPage( 'CurrentPanelLinkWitness', 'Current layer link target' );
		$old = $this->fixtureDocument();
		$old['surfaces'][0]['layers'][0]['text'] = 'panelsearcholdwitness';
		$old['surfaces'][0]['layers'][0]['link'] = 'LegacyPanelLinkWitness';
		$initial = $this->publish( $owner, $actor, $publisher, $old, 'Unrelated article words' );
		$next = $old;
		$next['surfaces'][0]['layers'][0]['text'] = 'panelsearchcurrentwitness';
		$next['surfaces'][0]['layers'][0]['link'] = 'CurrentPanelLinkWitness';
		$current = $this->publish( $owner, $actor, $publisher, $next, 'Unrelated article words' );
		$this->runDeferredUpdates();

		$staleOutput = $this->renderRevision( $initial, $actor, $useParsoid );
		$staleUpdate = new LinksUpdate( $owner->getTitle(), $staleOutput, false, false );
		$staleUpdate->setRevisionRecord( $initial );
		$staleLinks = $this->localLinkTitles( $staleUpdate->getParserOutput() );
		PageOwnedLinksUpdateHook::onLinksUpdate( $staleUpdate );
		$this->assertSame( $staleLinks, $this->localLinkTitles( $staleUpdate->getParserOutput() ) );

		$currentOutput = $this->renderRevision( $current, $actor, $useParsoid );
		$update = new LinksUpdate( $owner->getTitle(), $currentOutput, false, false );
		$update->setRevisionRecord( $current );
		PageOwnedLinksUpdateHook::onLinksUpdate( $update );
		$links = $this->localLinkTitles( $update->getParserOutput() );
		$this->assertContains( 'CurrentPanelLinkWitness', $links );
		$this->assertNotContains( 'LegacyPanelLinkWitness', $links );
		$update->doUpdate();
		$this->runDeferredUpdates();

		$search = $this->getServiceContainer()->getSearchEngineFactory()->create();
		$search->setNamespaces( [ NS_MAIN ] );
		$hits = static function ( string $term ) use ( $search ): array {
			$titles = [];
			foreach ( $search->searchText( $term ) ?: [] as $result ) {
				$titles[] = $result->getTitle()->getPrefixedDBkey();
			}
			return $titles;
		};
		$this->assertContains( $owner->getTitle()->getPrefixedDBkey(), $hits( 'panelsearchcurrentwitness' ) );
		$this->assertNotContains( $owner->getTitle()->getPrefixedDBkey(), $hits( 'panelsearcholdwitness' ) );
	}

	/** @return array{WikiPage,User,PagePublicationService} */
	private function fixtureOwner(): array {
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$page = $this->getExistingTestPage();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		return [ $page, $actor, $publisher ];
	}

	private function fixtureDocument(): array {
		return json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true,
			512, JSON_THROW_ON_ERROR );
	}

	private function publish( WikiPage $page, User $actor, PagePublicationService $publisher, array $document,
		string $text
	): RevisionRecord {
		$title = $page->getTitle();
		$id = $publisher->publish( $title, $actor, $title->getLatestRevID( IDBAccessObject::READ_LATEST ),
			json_encode( $document, JSON_THROW_ON_ERROR ), 'Synthetic native parser check',
			new WikitextContent( $text ), $page->getId() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		return $revision;
	}

	private function renderRevision( RevisionRecord $revision, Authority $authority, bool $useParsoid ): ParserOutput {
		$output = $this->getServiceContainer()->getRevisionRenderer()
			->getRenderedRevision( $revision, $this->parserOptions( $useParsoid ), $authority )
			->getRevisionParserOutput();
		$this->assertSame( $useParsoid, $output->getExtensionData( 'core:parsoid-version' ) !== null );
		return $output;
	}

	private function parserOptions( bool $useParsoid ): ParserOptions {
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid( $useParsoid );
		return $options;
	}

	private function localLinkTitles( ParserOutput $output ): array {
		return array_map( static fn ( array $item ) => $item['link']->getDBkey(),
			$output->getLinkList( ParserOutputLinkTypes::LOCAL ) );
	}
}
