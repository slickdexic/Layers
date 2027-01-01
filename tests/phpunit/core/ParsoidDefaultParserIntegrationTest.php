<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use DOMXPath;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\CargoHooks;
use MediaWiki\Extension\Layers\Hooks\PageFormsPreview;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Output\OutputPage;
use MediaWiki\Page\WikiPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Permissions\Authority;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use MediaWikiIntegrationTestCase;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * Exercises the normal 1.47 article and update paths with Parsoid as the configured default.
 * No render in this class individually selects the parser engine.
 *
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedLinksUpdateHook
 * @group Database
 */
class ParsoidDefaultParserIntegrationTest extends MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	private bool $migrationStateAvailable = false;
	private bool $wasMigrated = false;

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'Qualifies the MediaWiki 1.47 default parser.' );
		}
		$this->overrideConfigValues( [
			'UseParsoidParser' => true, 'UseParsoidLinksUpdate' => null,
			'LayersPageDrawingNamespaces' => null, 'LayersSlidesEnable' => true,
			'RateLimits' => [], 'DisableSearchUpdate' => false, 'SearchType' => null,
		] );
		$this->setUpMigration();
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $repo );
		$repos->method( 'findFile' )->willReturnCallback( static fn ( $title, $options = [] ) =>
			$repo->findFile( $title, $options ) );
		$repos->method( 'findFiles' )->willReturnCallback( static function ( array $files, $flags = 0 ) use ( $repo ) {
			$lookups = [];
			foreach ( $files as $file ) {
				$item = is_array( $file ) ? $file : [ 'title' => $file ];
				$title = File::normalizeTitle( $item['title'] );
				if ( $title ) {
					$item['title'] = $title;
					$lookups[$title->getDBkey()] = $item;
				}
			}
			return $repo->findFiles( $lookups, $flags );
		} );
		$this->setService( 'RepoGroup', $repos );
		$this->assertStringContainsString( 'unittest', $this->getDb()->getDomainID() );
		$this->wasMigrated = MigrationState::isComplete( $this->getDb() );
		$this->migrationStateAvailable = true;

		// MediaWiki's integration service reset discards dynamically registered hooks.
		// Restore exactly the production callbacks after the fixture repository override.
		$services = $this->getServiceContainer();
		$hooks = $services->getHookContainer();
		if ( !$hooks->isRegistered( 'PageForms::SetTargetName' ) ) {
			PageFormsPreview::register( $services );
			$hooks->register( 'RejectParserCacheValue', [ BoundSlideHooks::class, 'acceptCachedPins' ] );
			$hooks->register( 'RejectParserCacheValue', [ CargoHooks::class, 'acceptCachedInputs' ] );
			$hooks->register( 'RejectParserCacheValue', [ WikitextHooks::class, 'acceptCachedExactReferences' ] );
			$hooks->register( 'OutputPageParserOutput', static function ( $out, $parsed ) use ( $services ) {
				BoundSlideHooks::output( $out, $parsed, $services->getService( 'LayersPageOwnedPilot' ) );
			} );
		}
		$options = ParserOptions::newFromAnon();
		$this->assertTrue( $options->getUseParsoid() );
		$options->setUseParsoidForLinksUpdate();
		$this->assertTrue( $options->getUseParsoid() );
	}

	protected function tearDown(): void {
		if ( $this->migrationStateAvailable ) {
			if ( $this->wasMigrated ) {
				MigrationState::markComplete( $this->getDb() );
			} else {
				MigrationState::clear( $this->getDb() );
			}
		}
		parent::tearDown();
	}

	private function requirePdf(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'Native PDF fixture requires PDF Handler.' );
		}
	}

	private function file( string $label, string $asset = 'test-image.png' ): File {
		return $this->upload( 'Layers-default-' . $label . '-' . wfRandomString( 8 ) . '.' .
			pathinfo( $asset, PATHINFO_EXTENSION ), $asset );
	}

	private function editor(): User {
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers', 'createpage', 'createtalk' ] );
		return $user;
	}

	private function reader(): User {
		$user = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		return $user;
	}

	private function fixtureDocument(): array {
		return json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ),
			true, 512, JSON_THROW_ON_ERROR );
	}

	private function pinnedSurface( File $file, string $id, string $label, ?int $page = null ): array {
		$number = $page ?? 1;
		return [
			'id' => $id, 'label' => $label, 'kind' => $page === null ? 'image' : 'pdf',
			'canvas' => [ 'width' => $file->getWidth( $number ), 'height' => $file->getHeight( $number ),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Private ' . $id ] ],
			'source' => [ 'fileTitle' => 'File:' . $file->getName(), 'repository' => 'local', 'page' => $number,
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1() ],
		];
	}

	private function publish( WikiPage $owner, User $editor, array $document, ?string $source = null ): RevisionRecord {
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$id = $publisher->publish( $owner->getTitle(), $editor,
			$owner->getTitle()->getLatestRevID( \Wikimedia\Rdbms\IDBAccessObject::READ_LATEST ),
			json_encode( $document, JSON_THROW_ON_ERROR ), 'Synthetic default parser check',
			$source === null ? null : new WikitextContent( $source ), $owner->getId() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		return $revision;
	}

	private function article( WikiPage $owner, RevisionRecord $revision ): ParserOutput {
		$owner = $this->getServiceContainer()->getWikiPageFactory()->newFromTitle( $owner->getTitle() );
		$options = ParserOptions::newFromAnon();
		$this->assertTrue( $options->getUseParsoid() );
		// This is the ordinary page parser cache path; no force render nor engine switch.
		$parsed = $owner->getParserOutput( $options, $revision );
		$this->assertInstanceOf( ParserOutput::class, $parsed );
		$this->assertNotNull( $parsed->getExtensionData( 'core:parsoid-version' ) );
		$this->assertTrue( $parsed->getExtensionData( MediaPostProcessor::CACHE_KEY ) );
		return $parsed;
	}

	private function output( RevisionRecord $revision, ParserOutput $parsed, Authority $actor,
		array $query = []
	): OutputPage {
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$context = new RequestContext();
		$context->setTitle( $title );
		$context->setAuthority( $actor );
		$context->setRequest( new FauxRequest( $query ) );
		$out = new OutputPage( $context );
		$out->setTitle( $title );
		$out->setRevisionId( $revision->getId() );
		$out->addParserOutput( $parsed, ParserOptions::newFromAnon() );
		return $out;
	}

	private function xpath( string $html ): DOMXPath {
		$doc = new DOMDocument();
		$doc->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		return new DOMXPath( $doc );
	}

	public function testDefaultLegacyMediaAndGalleryKeepNativeOptionsAndSearchSelectors(): void {
		MigrationState::clear( $this->getDb() );
		$file = $this->file( 'legacy' );
		$other = $this->file( 'gallery-off' );
		$name = $file->getName();
		$otherName = $other->getName();
		$this->saveSet( $file, 'Named legacy', 1, 'PrivateLegacyNamedWitness' );
		$this->saveSet( $file, 'Default legacy', 1, 'PrivateLegacyDefaultWitness' );
		$owner = $this->getExistingTestPage( 'Layers default legacy ' . wfRandomString( 8 ) );
		$source = "[[File:$name|thumb|120px|alt=Accessible image|link=First native target|" .
			"Named caption|layerset=Named legacy]]\n" .
			"<gallery mode=packed>\nFile:$name|layerset=on|Default caption\n" .
			"File:$otherName|layerset=off|Plain caption\n</gallery>";
		$revision = $this->editPage( $owner, $source, 'Synthetic legacy default parser', NS_MAIN, $this->actor )
			->getNewRevision();
		$parsed = $this->article( $owner, $revision );
		$out = $this->output( $revision, $parsed, $this->reader() );
		$html = $out->getHTML();
		$xpath = $this->xpath( $html );
		$this->assertCount( 1, $xpath->query( '//figure' ) );
		$this->assertCount( 1, $xpath->query( '//ul[contains(@class,"gallery")]' ) );
		$this->assertCount( 3, $xpath->query( '//img' ) );
		$this->assertCount( 2, $xpath->query( '//img[@data-layers-deferred]' ) );
		$this->assertStringContainsString( 'Accessible image', $html );
		$this->assertStringContainsString( 'First_native_target', $html );
		foreach ( [ 'Named caption', 'Default caption', 'Plain caption' ] as $caption ) {
			$this->assertStringContainsString( $caption, $html );
		}
		$this->assertStringNotContainsString( 'PrivateLegacy', $html . json_encode( $out->getJsConfigVars() ) );
		$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $out->getJsConfigVars() );
		$this->assertContains( 'ext.layers', $out->getModules() );
		$selectors = ShownLayerSets::decode( $parsed->getPageProperty( ShownLayerSets::PROPERTY ) );
		$this->assertCount( 2, $selectors );
		$this->assertContains( [ ShownLayerSets::FILE, $name, 'Named legacy' ], $selectors );
		$this->runDeferredUpdates();
		$property = $this->getDb()->newSelectQueryBuilder()->select( 'pp_value' )->from( 'page_props' )
			->where( [ 'pp_page' => $owner->getId(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
			->caller( __METHOD__ )->fetchField();
		$this->assertEqualsCanonicalizing( $selectors, ShownLayerSets::decode( $property ) );
	}

	public function testDefaultMigratedArticleCacheAndReaderControls(): void {
		$this->requirePdf();
		MigrationState::markComplete( $this->getDb() );
		$editor = $this->editor();
		$reader = $this->reader();
		$image = $this->file( 'saved' );
		$pdf = $this->file( 'saved-manual', 'test-multipage.pdf' );
		$emptyPdf = $this->file( 'empty-member', 'test-multipage.pdf' );
		$missing = $this->file( 'missing' );
		$missingPdf = $this->file( 'missing-manual', 'test-multipage.pdf' );
		$plain = $this->file( 'plain' );
		$template = 'Layers default nested ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template,
			'[[File:' . $missing->getName() . '|thumb|layerset=Review|noedit|Generated missing image]]' . "\n" .
			'{{#Slide:New template slide|layerset=on|canvas=420x230|background=#abcdef}}' );
		$owner = $this->getExistingTestPage( 'Layers default migrated ' . wfRandomString( 8 ) );
		$prefix = 'v1:' . $owner->getId() . ':';
		$source = implode( "\n", [
			'[[File:' . $image->getName() . '|thumb|layerset=Review|alt=Saved accessible image|Saved image caption]]',
			'[[File:' . $image->getName() . '|thumb|layersbinding=' . $prefix . 'image-review|noedit|Repeated image]]',
			'[[File:' . $pdf->getName() . '|thumb|page=2|layerset=Manual|Saved PDF caption]]',
			'[[File:' . $emptyPdf->getName() . '|thumb|page=1|layerset=Manual|Empty saved page]]',
			'{{#Slide:Welcome Slide}}',
			'{{#Slide:New slide|canvas=360x220|background=#f3f8fa}}',
			'[[File:' . $missingPdf->getName() . '|thumb|page=2|layerset=on|Missing PDF caption]]',
			'[[File:' . $plain->getName() . '|thumb|layerset=off|Plain image caption]]',
			'{{' . $template . '}}',
		] );
		$document = $this->fixtureDocument();
		$document['surfaces'][] = $this->pinnedSurface( $image, 'image-review', 'Review' );
		$document['surfaces'][] = $this->pinnedSurface( $pdf, 'pdf-manual', 'Manual', 2 );
		$document['surfaces'][] = $this->pinnedSurface( $emptyPdf, 'pdf-empty', 'Manual', 2 );
		$revision = $this->publish( $owner, $editor, $document, $source );
		$parsed = $this->article( $owner, $revision );
		$bindings = [ $prefix . 'presentation', $prefix . 'image-review',
			$prefix . 'pdf-manual', $prefix . 'pdf-empty' ];
		$this->assertEqualsCanonicalizing( $bindings, array_keys( BoundSlideHooks::bindings( $parsed ) ) );
		foreach ( BoundSlideHooks::bindings( $parsed ) as $context ) {
			$this->assertSame( $revision->getId(), $context['revisionId'] );
		}
		$cacheOptions = ParserOptions::newFromAnon();
		$cached = $this->getServiceContainer()->getParserOutputAccess()->getCachedParserOutput(
			$this->getServiceContainer()->getWikiPageFactory()->newFromTitle( $owner->getTitle() ),
			$cacheOptions, $revision );
		$this->assertInstanceOf( ParserOutput::class, $cached, 'The ordinary article path populated the parser cache' );
		$this->assertSame( BoundSlideHooks::bindings( $parsed ), BoundSlideHooks::bindings( $cached ) );
		$this->assertSame( $parsed->getContentHolderText(), $cached->getContentHolderText() );
		$editorOut = $this->output( $revision, $cached, $editor );
		$readerOut = $this->output( $revision, $cached, $reader );
		$html = $editorOut->getHTML();
		$xpath = $this->xpath( $html );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-default-diagnostic.json', json_encode( [
				'html' => $html, 'parserHtml' => $cached->getContentHolderText(),
				'controls' => $editorOut->getJsConfigVars()['wgLayersCreationOverlays'] ?? [],
				'readerControls' => $readerOut->getJsConfigVars()['wgLayersCreationOverlays'] ?? [],
				'candidates' => $cached->getExtensionData(
					\MediaWiki\Extension\Layers\Revision\CreationOverlayControls::DATA_KEY ),
			], JSON_THROW_ON_ERROR ) );
		}
		$this->assertCount( 2, $xpath->query( '//img[@data-layers-binding="' . $prefix . 'image-review"]' ) );
		$this->assertCount( 2, $xpath->query( '//img[@data-layers-exact-binding]' ) );
		$this->assertCount( 1, $xpath->query( '//img[@data-layers-pdf-anchor]' ) );
		$this->assertCount( 4, $xpath->query( '//*[@data-layers-creation]' ),
			implode( ', ', array_column( $editorOut->getJsConfigVars()['wgLayersCreationOverlays'] ?? [], 'label' ) ) );
		$this->assertStringContainsString( 'Saved accessible image', $html );
		foreach ( [ 'Saved image caption', 'Repeated image', 'Saved PDF caption', 'Empty saved page',
			'Missing PDF caption', 'Plain image caption', 'Generated missing image' ] as $caption ) {
			$this->assertStringContainsString( $caption, $html );
		}
		$controls = $editorOut->getJsConfigVars()['wgLayersCreationOverlays'];
		$readerControls = $readerOut->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertCount( 4, $controls );
		$this->assertEqualsCanonicalizing( array_keys( $controls ), array_keys( $readerControls ) );
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$newSlide = null;
		foreach ( $controls as $identity => $control ) {
			$this->assertSame( $control['label'] !== 'Review', isset( $control['editUrl'] ) );
			$this->assertArrayNotHasKey( 'editUrl', $readerControls[$identity] );
			if ( $control['label'] === 'New slide' ) {
				$this->assertSame( 360, $control['preview']['baseWidth'] );
				$this->assertSame( 220, $control['preview']['baseHeight'] );
				$this->assertSame( '#f3f8fa', $control['preview']['backgroundColor'] );
				$host = $xpath->query( '//div[@data-layers-creation and @aria-label="New slide"]' )->item( 0 );
				$this->assertNotNull( $host );
				$this->assertStringContainsString( 'width:360px', $host->getAttribute( 'style' ) );
				$this->assertStringContainsString( 'aspect-ratio:360/220', $host->getAttribute( 'style' ) );
				$this->assertStringContainsString( 'background:#f3f8fa', $host->getAttribute( 'style' ) );
				parse_str( parse_url( $control['editUrl'], PHP_URL_QUERY ), $query );
				$this->assertSame( '{{#Slide:New slide|canvas=360x220|background=#f3f8fa}}', $query['expected'] );
				$newSlide = $pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
					(int)$query['start'], $query['expected'], $editor )['pageOwned']['newSurface'];
				$this->assertSame( 360, $newSlide['canvas']['width'] );
				$this->assertSame( 220, $newSlide['canvas']['height'] );
				$this->assertSame( '#f3f8fa', $newSlide['canvas']['backgroundColor'] );
			}
			if ( $control['label'] === 'New template slide' ) {
				$this->assertSame( 420, $control['preview']['baseWidth'] );
				$this->assertSame( 230, $control['preview']['baseHeight'] );
				$this->assertSame( '#abcdef', $control['preview']['backgroundColor'] );
			}
		}
		$this->assertContains( 'ext.layers.history', $editorOut->getModules() );
		$this->assertContains( 'ext.layers.history', $readerOut->getModules() );
		$outputData = $html . json_encode( $editorOut->getJsConfigVars() );
		foreach ( [ 'Private image-review', 'Private pdf-manual', 'Visual ideas' ] as $private ) {
			$this->assertStringNotContainsString( $private, $outputData );
		}
		// Fixture PDFs have identical bytes. The authorized missing-PDF viewer configuration
		// includes its own source pin; native cached article markup itself contains no pins.
		$this->assertStringNotContainsString( $image->getSha1(), $html );
		$this->assertStringNotContainsString( $pdf->getSha1(), $html );
		$this->assertNotNull( $newSlide );
		$bundles = $pilot->prepareBoundViewers( $owner->getTitle(), $revision->getId(),
			$bindings, $reader, true, true );
		$editorBundles = $pilot->prepareBoundViewers( $owner->getTitle(), $revision->getId(),
			$bindings, $editor, true, true );
		$viewerBundles = [];
		foreach ( $bindings as $binding ) {
			$targetPage = $binding === $prefix . 'pdf-empty' ? 1 : null;
			$viewerBundles[$binding] = $pilot->prepareFullSizeViewer( $owner->getTitle(), $revision->getId(),
				$binding, $reader, $targetPage, true );
		}
		$this->assertEqualsCanonicalizing( $bindings, array_keys( $bundles ) );
		$this->assertSame( 'Private image-review', $bundles[$prefix . 'image-review']['surface']['layers'][0]['text'] );
		$this->assertTrue( $bundles[$prefix . 'image-review']['source']['exactVersion'] );
		$this->assertSame( 2, $bundles[$prefix . 'pdf-manual']['source']['pageCount'] );
		$this->assertTrue( $bundles[$prefix . 'pdf-manual']['source']['exactVersion'] );

		$document['surfaces'][0]['layers'][0]['text'] = 'New private slide';
		$newSlide['layers'][] = [ 'id' => 'note', 'type' => 'text', 'x' => 5, 'y' => 5, 'text' => 'First saved slide' ];
		$document['surfaces'][] = $newSlide;
		$newer = $this->publish( $owner, $editor, $document );
		$savedSlide = $pilot->prepareBoundViewers( $owner->getTitle(), $newer->getId(),
			[ $prefix . $newSlide['id'] ], $reader )[$prefix . $newSlide['id']]['surface'];
		$this->assertEquals( $newSlide['canvas'], $savedSlide['canvas'] );
		$this->assertSame( 'First saved slide', $savedSlide['layers'][0]['text'] );
		$this->assertSame( $revision->getContent( SlotRecord::MAIN )->getText(),
			$newer->getContent( SlotRecord::MAIN )->getText() );
		$current = $this->article( $owner, $newer );
		foreach ( BoundSlideHooks::bindings( $current ) as $context ) {
			$this->assertSame( $newer->getId(), $context['revisionId'] );
		}
		$historical = $this->article( $owner, $revision );
		$oldOut = $this->output( $revision, $historical, $editor, [ 'oldid' => $revision->getId() ] );
		$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $oldOut->getJsConfigVars() );
		foreach ( BoundSlideHooks::bindings( $historical ) as $context ) {
			$this->assertSame( $revision->getId(), $context['revisionId'] );
		}

		if ( $witness ) {
			$assets = [];
			foreach ( [ $image, $pdf, $emptyPdf, $missing, $missingPdf, $plain ] as $file ) {
				$assets[$file->getName()] = $file->getMimeType() === 'application/pdf' ?
					'test-multipage.pdf' : 'test-image.png';
			}
			file_put_contents( dirname( $witness ) . '/parsoid-default-browser.json', json_encode( [
				'owner' => $owner->getTitle()->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => $html, 'controls' => $controls, 'readerControls' => $readerControls,
				'bindings' => $editorBundles, 'readerBindings' => $bundles, 'viewers' => $viewerBundles,
				'config' => $editorOut->getJsConfigVars(),
				'readerConfig' => $readerOut->getJsConfigVars(), 'assets' => $assets,
			], JSON_THROW_ON_ERROR ) );
		}
	}

	public function testDefaultCurrentLinkAndSearchProjectionAfterLayersOnlyRevision(): void {
		MigrationState::markComplete( $this->getDb() );
		$editor = $this->editor();
		$owner = $this->getExistingTestPage( 'Layers default projection ' . wfRandomString( 8 ) );
		$oldTarget = 'DefaultNativeOldLink' . wfRandomString( 8 );
		$newTarget = 'DefaultNativeNewLink' . wfRandomString( 8 );
		$this->editPage( $oldTarget, 'Old target' );
		$this->editPage( $newTarget, 'New target' );
		$document = $this->fixtureDocument();
		$document['surfaces'][0]['layers'][0]['text'] = 'defaultparseroldwitness';
		$document['surfaces'][0]['layers'][0]['link'] = $oldTarget;
		$initial = $this->publish( $owner, $editor, $document, '{{#Slide:Welcome Slide}}' );
		$this->article( $owner, $initial );
		$this->runDeferredUpdates();
		$document['surfaces'][0]['layers'][0]['text'] = 'defaultparsercurrentwitness';
		$document['surfaces'][0]['layers'][0]['link'] = $newTarget;
		$current = $this->publish( $owner, $editor, $document );
		$this->runDeferredUpdates();
		$this->assertSame( $initial->getContent( SlotRecord::MAIN )->getText(),
			$current->getContent( SlotRecord::MAIN )->getText() );
		$this->article( $owner, $current );
		$links = $this->getDb()->newSelectQueryBuilder()->select( 'lt_title' )->from( 'pagelinks' )
			->join( 'linktarget', null, 'pl_target_id = lt_id' )->where( [ 'pl_from' => $owner->getId() ] )
			->caller( __METHOD__ )->fetchFieldValues();
		$this->assertContains( $newTarget, $links );
		$this->assertNotContains( $oldTarget, $links );
		$search = $this->getServiceContainer()->getSearchEngineFactory()->create();
		$search->setNamespaces( [ NS_MAIN ] );
		$hits = static function ( string $term ) use ( $search ): array {
			$titles = [];
			foreach ( $search->searchText( $term ) ?: [] as $result ) {
				$titles[] = $result->getTitle()->getPrefixedDBkey();
			}
			return $titles;
		};
		$this->assertContains( $owner->getTitle()->getPrefixedDBkey(), $hits( 'defaultparsercurrentwitness' ) );
		$this->assertNotContains( $owner->getTitle()->getPrefixedDBkey(), $hits( 'defaultparseroldwitness' ) );
	}
}
