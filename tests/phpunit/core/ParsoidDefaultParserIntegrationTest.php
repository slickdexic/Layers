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

	public static function provideArchiveCacheSelectors(): iterable {
		yield 'named current PDF occurrence' => [ false ];
		yield 'explicit current PDF occurrence' => [ true ];
	}

	/** @dataProvider provideArchiveCacheSelectors */
	public function testRestoredArchiveRecoversFromOrdinaryParserCache( bool $explicit ): void {
		$this->requirePdf();
		MigrationState::markComplete( $this->getDb() );
		$services = $this->getServiceContainer();
		$operator = $this->actor;
		$this->overrideUserPermissions( $operator, [ 'read', 'edit', 'upload', 'reupload', 'deleterevision' ] );
		$reader = $services->getUserFactory()->newAnonymous();
		$this->assertTrue( $reader->isAnon() );
		$editor = $this->editor();
		$image = $this->file( 'archive-sibling' );
		$pdf = $this->file( 'archive-recovery', 'test-multipage.pdf' );
		$imageName = $image->getName();
		$pdfName = $pdf->getName();
		$owner = $this->getExistingTestPage( 'Layers default archive ' . wfRandomString( 8 ) );
		$ownerTitle = $owner->getTitle();
		$prefix = 'v1:' . $owner->getId() . ':';
		$pdfBinding = $prefix . 'archive-page-one';
		$imageBinding = $prefix . 'independent-image';
		$selector = $explicit ? 'layersbinding=' . $pdfBinding : 'layerset=Guide';
		$source = '<div id="pump-in">[[File:' . $imageName .
			'|thumb|layerset=Independent|Sibling caption]]</div>' . "\n" .
			'<div id="manual">[[File:' . $pdfName . '|thumb|320px|page=1|' .
			$selector . '|Original caption]]</div>' . "\n" .
			'<div id="backup">[[File:' . $pdfName . '|thumb|100px|page=2|link=|Replacement caption]]</div>';
		$first = $this->pinnedSurface( $pdf, 'archive-page-one', 'Guide', 1 );
		$second = $this->pinnedSurface( $pdf, 'archive-page-two', 'Guide', 2 );
		$firstOnly = $this->pinnedSurface( $pdf, 'archive-first-only', 'First only', 1 );
		$independent = $this->pinnedSurface( $image, 'independent-image', 'Independent' );
		$document = [ 'schemaVersion' => 1, 'surfaces' => [ $first, $second, $firstOnly, $independent ] ];
		$revision = $this->publish( $owner, $editor, $document, $source );
		$this->assertTrue( $reader->authorizeRead( 'read', $ownerTitle ) );
		$this->assertTrue( $reader->authorizeRead( 'read', $pdf->getTitle() ) );
		$expectedRevision = $revision->getId();
		$slotBefore = $revision->getContent( SlotRecord::MAIN )->getText();
		$layerSlotBefore = $revision->getContent( 'layers' )->getText();

		// Read the real ordinary current parser cache, independent of request-local memoization.
		$cacheRead = function () use ( $services, $ownerTitle, $expectedRevision ): array {
			$access = $services->getParserOutputAccess();
			$options = ParserOptions::newFromAnon();
			$this->assertTrue( $options->getUseParsoid() );
			$page = $services->getWikiPageFactory()->newFromTitle( $ownerTitle );
			$this->assertSame( $expectedRevision, $page->getLatest() );
			$clearLocal = static function () use ( $access, $options, $page ): void {
				$access->clearLocalCache();
				$access->getPrimaryCache( $options )->clearProcessCache( $page );
			};
			$clearLocal();
			$cached = $access->getCachedParserOutput( $page, $options );
			$clearLocal();
			$result = $page->getParserOutput( $options );
			$this->assertInstanceOf( ParserOutput::class, $result );
			$this->assertNotNull( $result->getExtensionData( 'core:parsoid-version' ) );
			$this->assertTrue( $result->getExtensionData( MediaPostProcessor::CACHE_KEY ) );
			$this->assertSame( $expectedRevision, $result->getCacheRevisionId() );
			return [ $cached, $result, $page->getTouched() ];
		};
		$purge = function () use ( $services, $ownerTitle ): void {
			$purgePage = $services->getWikiPageFactory()->newFromTitle( $ownerTitle );
			$this->assertTrue( $purgePage->doPurge() );
			\MediaWiki\Deferred\DeferredUpdates::doUpdates();
		};
		\MediaWiki\Deferred\DeferredUpdates::doUpdates();
		[ , $beforeReplacement, $beforeReplacementTouched ] = $cacheRead();
		$beforeReplacementShape = $this->archiveCacheObservation( $beforeReplacement );
		[ $currentCached, $repeatCurrent ] = $cacheRead();
		$this->assertInstanceOf( ParserOutput::class, $currentCached );
		$this->assertSame( $beforeReplacementShape, $this->archiveCacheObservation( $currentCached ) );
		$this->assertSame( $beforeReplacementShape, $this->archiveCacheObservation( $repeatCurrent ) );
		$this->assertMatchesRegularExpression( '/\A[0-9]{14}\z/', $beforeReplacement->getCacheTime() );
		$this->assertGreaterThanOrEqual( $beforeReplacementTouched, $beforeReplacement->getCacheTime() );
		$this->assertSame( $pdfBinding, $beforeReplacementShape['manual']['binding'] );
		$this->assertSame( '', $beforeReplacementShape['manual']['archive'] );
		$this->assertSame( $imageBinding, $beforeReplacementShape['pump-in']['binding'] );
		$this->assertSame( '', $beforeReplacementShape['backup']['binding'] );
		$this->assertTrue( BoundSlideHooks::acceptCachedPins( $beforeReplacement ) );
		// The original fixture's first PDF page is landscape and the second is portrait.
		$this->assertGreaterThan( 0, $beforeReplacementShape['manual']['height'] );
		$this->assertGreaterThan( $beforeReplacementShape['manual']['height'],
			$beforeReplacementShape['manual']['width'] );
		$this->assertGreaterThan( 0, $beforeReplacementShape['backup']['width'] );
		$this->assertGreaterThan( $beforeReplacementShape['backup']['width'],
			$beforeReplacementShape['backup']['height'] );
		$this->assertSame( 2, $pdf->pageCount() );
		// Both uploads have two pages. The harmless synthetic comment makes the new bytes distinct.
		$replacement = $this->getNewTempFile();
		file_put_contents( $replacement, file_get_contents( __DIR__ . '/../../fixtures/assets/test-multipage.pdf' ) .
			"\n% Layers archive-recovery synthetic replacement\n" );
		$repo = $services->getRepoGroup()->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		$current = $repo->newFile( $pdf->getTitle() );
		$this->assertSame( $first['source']['timestamp'], $current->getTimestamp() );
		$this->assertSame( $first['source']['sha1'], $current->getSha1() );
		$replacementTime = '20260907120000';
		$this->assertStatusGood( $current->upload( $replacement, 'Synthetic PDF replacement', '', 0, false,
			$replacementTime, $operator ) );
		$this->assertFixtureReplacement( $pdfName, $replacementTime );
		$this->assertSame( 2, $current->pageCount() );
		$this->assertNotSame( $first['source']['sha1'], $current->getSha1() );
		$currentHash = $current->getSha1();
		$archiveName = $this->getDb()->newSelectQueryBuilder()->select( 'oi_archive_name' )->from( 'oldimage' )
			->where( [ 'oi_name' => $pdfName, 'oi_timestamp' => $first['source']['timestamp'],
				'oi_sha1' => $first['source']['sha1'] ] )->caller( __METHOD__ )->fetchField();
		$this->assertIsString( $archiveName );
		$archiveId = explode( '!', $archiveName, 2 )[0];
		$this->assertSame( $archiveId . '!' . $pdfName, $archiveName );
		$this->assertMatchesRegularExpression( '/\A[0-9]{14}\z/', $archiveId );
		$oldLookup = static fn () => $repo->findFile( $current->getTitle(), [ 'time' => $first['source']['timestamp'],
			'latest' => true, 'ignoreRedirect' => true ] );
		$archive = $oldLookup();
		$this->assertInstanceOf( \MediaWiki\FileRepo\File\OldLocalFile::class, $archive );
		$this->assertSame( $first['source']['sha1'], $archive->getSha1() );
		\MediaWiki\Deferred\DeferredUpdates::doUpdates();

		// Establish the archived-source setup in a real later native second. Core can accept the
		// preceding parser cache when a purge's whole-second touched timestamp equals cacheTime.
		// This is the existing setup purge; the actual hidden/restore observation below stays ordinary.
		$setupBoundary = max( $beforeReplacement->getCacheTime(), wfTimestampNow() );
		$setupDeadline = microtime( true ) + 4;
		while ( wfTimestampNow() <= $setupBoundary && microtime( true ) < $setupDeadline ) {
			usleep( 100000 );
		}
		$this->assertGreaterThan( $setupBoundary, wfTimestampNow(),
			'Initial archive setup requires a real later second' );
		$purge();
		[ $initialCached, $initial, $initialTouched ] = $cacheRead();
		$initialShape = $this->archiveCacheObservation( $initial );
		$setupProof = json_encode( [ 'ownerRevision' => $expectedRevision,
			'beforeReplacementCacheTime' => $beforeReplacement->getCacheTime(),
			'beforeReplacementTouched' => $beforeReplacementTouched, 'setupBoundary' => $setupBoundary,
			'initialTouched' => $initialTouched, 'initialCachedTime' => $initialCached?->getCacheTime(),
			'initialCacheTime' => $initial->getCacheTime(), 'initialArchive' => $initialShape['manual']['archive'],
			'initialBindingExact' => $initialShape['manual']['binding'] === $pdfBinding ], JSON_THROW_ON_ERROR );
		$this->assertGreaterThan( $setupBoundary, $initialTouched, $setupProof );
		$this->assertGreaterThan( $setupBoundary, $initial->getCacheTime(), $setupProof );
		if ( $initialCached !== null ) {
			$this->assertGreaterThan( $setupBoundary, $initialCached->getCacheTime(), $setupProof );
			$this->assertSame( $initialShape, $this->archiveCacheObservation( $initialCached ), $setupProof );
		}
		$this->assertSame( $pdfBinding, $initialShape['manual']['binding'] );
		$this->assertSame( '1', $initialShape['manual']['archive'], $setupProof );
		$this->assertSame( $imageBinding, $initialShape['pump-in']['binding'] );
		$this->assertSame( '', $initialShape['backup']['binding'] );
		foreach ( [ 'manual', 'backup', 'pump-in' ] as $id ) {
			$this->assertSame( $beforeReplacementShape[$id]['width'], $initialShape[$id]['width'], $setupProof );
			$this->assertSame( $beforeReplacementShape[$id]['height'], $initialShape[$id]['height'], $setupProof );
		}
		$this->assertTrue( BoundSlideHooks::acceptCachedPins( $initial ) );
		$pilot = $services->getService( 'LayersPageOwnedPilot' );
		$bundles = $pilot->prepareBoundViewers( $ownerTitle, $expectedRevision,
			[ $imageBinding, $pdfBinding ], $reader, true, true );
		$this->assertTrue( $bundles[$pdfBinding]['source']['archived'] );
		$full = static fn () => $pilot->prepareFullSizeViewer( $ownerTitle, $expectedRevision, $pdfBinding,
			$reader, 1, true );
		$initialViewer = $full();
		$this->assertSame( 2, $initialViewer['pageCount'] );
		$this->assertTrue( $initialViewer['source']['exactVersion'] );
		$this->assertSame( [ 1, 2 ], array_column( $initialViewer['pages'], 'page' ) );
		foreach ( $initialViewer['pages'] as $member ) {
			$this->assertSame( $first['source']['sha1'], $member['surface']['source']['sha1'] );
		}
		$url = $initialViewer['source']['url'];
		$this->assertStringContainsString( '/layers/v0/pdf?', $url );
		$this->assertArchiveRecoverySourceBytes( $url, $reader );

		$context = new RequestContext();
		$context->setUser( $operator );
		$context->setTitle( $current->getTitle() );
		$context->setRequest( new FauxRequest() );
		$caller = __METHOD__;
		$visibility = function ( bool $hidden ) use ( $context, $current, $archiveId, $pdfName, $archiveName,
			$currentHash, $first, $oldLookup, $caller ): void {
			$list = \RevisionDeleter::createList( 'oldimage', $context, $current->getTitle(), [ $archiveId ] );
			$this->assertStatusGood( $list->setVisibility( [ 'value' => [ File::DELETED_FILE => $hidden ? 1 : 0 ],
				'comment' => 'Synthetic archived PDF recovery fixture' ] ) );
			\MediaWiki\Deferred\DeferredUpdates::doUpdates();
			$row = $this->getDb()->newSelectQueryBuilder()->select( [ 'oi_archive_name', 'oi_timestamp',
				'oi_sha1', 'oi_deleted' ] )->from( 'oldimage' )->where( [ 'oi_name' => $pdfName,
				'oi_archive_name' => $archiveName ] )->caller( $caller )->fetchRow();
			$this->assertSame( $archiveName, $row->oi_archive_name );
			$this->assertSame( $first['source']['timestamp'], $row->oi_timestamp );
			$this->assertSame( $first['source']['sha1'], $row->oi_sha1 );
			$this->assertSame( $hidden ? File::DELETED_FILE : 0, (int)$row->oi_deleted );
			$this->assertSame( $currentHash, $this->getServiceContainer()->getRepoGroup()->getLocalRepo()
				->newFile( $current->getTitle() )->getSha1() );
			if ( !$hidden ) {
				$file = $oldLookup();
				$this->assertInstanceOf( \MediaWiki\FileRepo\File\OldLocalFile::class, $file );
				$this->assertTrue( $file->isVisible() );
				$this->assertSame( $first['source']['sha1'], $file->getSha1() );
			}
		};
		$visibility( true );
		try {
			$hiddenBundles = $pilot->prepareBoundViewers( $ownerTitle, $expectedRevision,
				[ $imageBinding, $pdfBinding ], $reader, true, true );
			$this->assertSame( [ $imageBinding ], array_keys( $hiddenBundles ) );
			try {
				$full();
				$this->fail( 'A hidden archived PDF must not retain its full-size authorization.' );
			} catch ( \DomainException $error ) {
				$this->assertContains( $error->getMessage(),
					[ 'layers-source-unavailable', 'layers-revision-unavailable' ] );
			}
			foreach ( [ 'GET', 'HEAD' ] as $method ) {
				$refused = $this->archiveRecoverySourceResponse( $url, $reader, $method );
				$this->assertSame( 404, $refused->getStatusCode() );
				$this->assertStringContainsString( 'no-store', $refused->getHeaderLine( 'Cache-Control' ) );
			}
			// Invalid native selections do not acquire the retry marker solely because another saved pin is hidden.
			foreach ( [ [ 'layersbinding=' . $pdfBinding, 2 ], [ 'layerset=First only', 2 ],
				[ 'layerset=Unknown', 1 ], [ 'layersbinding=' . $imageBinding, 1 ] ] as [ $option, $page ] ) {
				$options = \MediaWiki\Extension\Layers\Parsoid\MediaOptions::fromNative( [
					[ 'ak' => $option, 'ck' => 'bogus' ], [ 'ak' => 'page=' . $page, 'ck' => 'page' ],
				], false, static fn ( string $unused ): bool => false );
				$negative = new ParserOutput();
				$native = new \MediaWiki\Extension\Layers\Parsoid\MediaDecoration(
					$ownerTitle, $revision, $negative, true );
				$decorate = new \ReflectionMethod( $native, 'decorateBinding' );
				$imageAttributes = [];
				$this->assertFalse( $decorate->invokeArgs( $native, [ $current, $page, $options->selection,
					$options, &$imageAttributes, true ] ) );
				$this->assertSame( [], $imageAttributes );
				$this->assertTrue( BoundSlideHooks::acceptCachedPins( $negative ) );
			}
			// A genuinely later ordinary purge prevents an earlier positive parse obscuring the hidden parse.
			$deadline = microtime( true ) + 4;
			while ( wfTimestampNow() <= $initial->getCacheTime() && microtime( true ) < $deadline ) {
				usleep( 100000 );
			}
			$this->assertGreaterThan( $initial->getCacheTime(), wfTimestampNow() );
			$purge();
			[ $hiddenBefore, $hidden, $hiddenTouched ] = $cacheRead();
			$hiddenShape = $this->archiveCacheObservation( $hidden );
			$this->assertSame( '', $hiddenShape['manual']['binding'] );
			$this->assertSame( '', $hiddenShape['manual']['archive'] );
			$this->assertSame( $imageBinding, $hiddenShape['pump-in']['binding'] );
			$this->assertSame( $initialShape['manual']['src'], $hiddenShape['manual']['src'] );
			$this->assertSame( $initialShape['backup'], $hiddenShape['backup'] );
			$this->assertSame( $initialShape['pump-in'], $hiddenShape['pump-in'] );
			$this->assertStringNotContainsString( $first['source']['sha1'], $hidden->getContentHolderText() );
			$this->assertStringNotContainsString( '/archive/', $hidden->getContentHolderText() );
		} finally {
			$visibility( false );
		}

		// No owner purge, alternate URL, cache reset, or forced regeneration after restoration.
		[ $cachedAfterRestore, $restored, $restoredTouched ] = $cacheRead();
		$restoredShape = $this->archiveCacheObservation( $restored );
		$restoredViewer = $full();
		$this->assertSame( $initialViewer['pages'], $restoredViewer['pages'] );
		$this->assertSame( 2, $restoredViewer['pageCount'] );
		$this->assertArchiveRecoverySourceBytes( $url, $reader );
		$exactRevision = $services->getRevisionLookup()->getRevisionByTitle( $ownerTitle );
		$this->assertNotNull( $exactRevision );
		$this->assertSame( $expectedRevision, $exactRevision->getId() );
		$this->assertSame( $slotBefore, $exactRevision->getContent( SlotRecord::MAIN )->getText() );
		$this->assertSame( $layerSlotBefore, $exactRevision->getContent( 'layers' )->getText() );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			$mode = $explicit ? 'explicit' : 'named';
			file_put_contents( dirname( $witness ) . '/archive-cache-recovery-' . $mode . '.json',
				json_encode( [ 'mode' => $mode, 'ownerRevision' => $expectedRevision,
					'beforeReplacement' => $beforeReplacementShape,
					'beforeReplacementTouched' => $beforeReplacementTouched,
					'initialSetupBoundary' => $setupBoundary,
					'initial' => $initialShape, 'initialTouched' => $initialTouched,
					'hidden' => $hiddenShape, 'hiddenTouched' => $hiddenTouched,
					'hiddenCachedBefore' => $hiddenBefore ? $this->archiveCacheObservation( $hiddenBefore ) : null,
					'cachedAfterRestore' => $cachedAfterRestore ?
						$this->archiveCacheObservation( $cachedAfterRestore ) : null,
					'firstAfterRestore' => $restoredShape, 'restoredTouched' => $restoredTouched,
					'nativeVisibilityExact' => true, 'restoredPrivateOriginalExact' => true,
					'hiddenPrivateRefused' => true, 'beforeAfterSavedSlotsExact' => true,
				], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT ) );
		}
		$this->assertFalse( BoundSlideHooks::acceptCachedPins( $hidden ),
			'Unavailable exact archived source must not poison subsequent ordinary native parses.' );
		$this->assertNull( $cachedAfterRestore, 'The hidden cached parse is rejected at the ordinary read boundary.' );
		$this->assertSame( $initialShape['manual'], $restoredShape['manual'],
			'First ordinary native navigation restores the exact authorized historical source.' );
		$this->assertSame( $initialShape['backup'], $restoredShape['backup'] );
		$this->assertSame( $initialShape['pump-in'], $restoredShape['pump-in'] );
	}

	public function testMalformedOrCurrentVersionPinDoesNotMarkArchiveRetry(): void {
		$this->requirePdf();
		$file = $this->file( 'archive-retry-invalid', 'test-multipage.pdf' );
		$owner = $this->getExistingTestPage( 'Layers malformed archive ' . wfRandomString( 8 ) );
		$valid = $this->pinnedSurface( $file, 'pin', 'Guide', 1 );
		$missingTime = $valid;
		unset( $missingTime['source']['timestamp'] );
		$missingSha1 = $valid;
		unset( $missingSha1['source']['sha1'] );
		$invalidTime = $valid;
		$invalidTime['source']['timestamp'] = 'not-a-version';
		$invalidSha1 = $valid;
		$invalidSha1['source']['sha1'] = 'wrong';
		$wrongCurrentHash = $valid;
		$wrongCurrentHash['source']['sha1'] = str_repeat( '0', 31 );
		$this->assertNotSame( $file->getSha1(), $wrongCurrentHash['source']['sha1'] );
		foreach ( [ $missingTime, $missingSha1, $invalidTime, $invalidSha1, $wrongCurrentHash, $valid ] as $surface ) {
			$output = new ParserOutput();
			$native = new \MediaWiki\Extension\Layers\Parsoid\MediaDecoration(
				$owner->getTitle(), null, $output, true );
			$decoration = TestingAccessWrapper::newFromObject( $native );
			$this->assertFalse( $decoration->matchesPin( $file, $surface, true, true ) );
			$this->assertNull( $output->getExtensionData( 'layers-pdf-pin-unavailable' ) );
			$this->assertTrue( BoundSlideHooks::acceptCachedPins( $output ) );
		}
	}

	private function archiveCacheObservation( ParserOutput $output ): array {
		$html = $output->getContentHolderText();
		$xpath = $this->xpath( $html );
		$record = [ 'cacheTime' => $output->getCacheTime(), 'cacheExpiry' => $output->getCacheExpiry(),
			'cacheRevision' => $output->getCacheRevisionId(),
			'negativeMarker' => $output->getExtensionData( 'layers-pdf-pin-unavailable' ),
			'acceptCachedPins' => BoundSlideHooks::acceptCachedPins( $output ),
			'htmlSha256' => hash( 'sha256', $html ) ];
		foreach ( [ 'manual', 'backup', 'pump-in' ] as $id ) {
			$nodes = $xpath->query( '//*[@id="' . $id . '"]//img' );
			$this->assertCount( 1, $nodes );
			$node = $nodes->item( 0 );
			$record[$id] = [ 'src' => $node->getAttribute( 'src' ),
				'width' => (int)$node->getAttribute( 'width' ), 'height' => (int)$node->getAttribute( 'height' ),
				'resource' => $node->getAttribute( 'resource' ),
				'binding' => $node->getAttribute( 'data-layers-binding' ),
				'revision' => $node->getAttribute( 'data-layers-revision' ),
				'archive' => $node->getAttribute( 'data-layers-archive-source' ),
				'link' => $node->parentNode->getAttribute( 'href' ) ];
		}
		return $record;
	}

	private function archiveRecoverySourceResponse( string $url, Authority $reader, string $method
	): \MediaWiki\Rest\Response {
		$services = $this->getServiceContainer();
		$limiter = $this->createMock( \MediaWiki\Extension\Layers\Security\RateLimiter::class );
		$limiter->method( 'checkRateLimit' )->willReturn( true );
		$handler = new \MediaWiki\Extension\Layers\Rest\PinnedPdfHandler(
			$services->getService( 'LayersPinnedPdfSource' ), $services->getTitleFactory(),
			$services->getUserFactory(), $limiter );
		$handler->initContext( $this->createMock( \MediaWiki\Rest\Module\Module::class ), '/layers/v0/pdf', [] );
		$session = $this->createMock( \MediaWiki\Session\Session::class );
		$session->method( 'isPersistent' )->willReturn( true );
		parse_str( (string)parse_url( $url, PHP_URL_QUERY ), $query );
		RestHandlerTestInitialization::forRequest( $handler, $services, $reader, $session,
			new \MediaWiki\Rest\RequestData( [ 'method' => $method, 'queryParams' => $query ] ) );
		$response = $handler->execute();
		$handler->applyCacheControl( $response );
		return $response;
	}

	private function assertArchiveRecoverySourceBytes( string $url, Authority $reader ): void {
		$response = $this->archiveRecoverySourceResponse( $url, $reader, 'GET' );
		$this->assertSame( 200, $response->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$this->assertSame( 'application/pdf', $response->getHeaderLine( 'Content-Type' ) );
		$sink = fopen( 'php://temp', 'w+b' );
		try {
			$response->getBody()->copyToStream( $sink );
			rewind( $sink );
			$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/test-multipage.pdf' ),
				stream_get_contents( $sink ) );
		} finally {
			fclose( $sink );
			$response->getBody()->close();
		}
	}

}
