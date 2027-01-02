<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Api\ApiLayersPublish;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\PageMissingImageViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingMediaViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\TemplateCreationCandidates;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Tests\Api\ApiTestCase;
use MediaWiki\User\User;
use TestLogger;

require_once __DIR__ . '/RealAssetTestCase.php';
require_once __DIR__ . '/../../../maintenance/migrateLayersToPageHistory.php';

/**
 * @covers \MediaWiki\Extension\Layers\Revision\CreationOverlayControls
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundFileHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\SlideHooks
 * @group Database
 */
class CreationOverlayControlsTest extends RealAssetTestCase {
	protected function setUp(): void {
		parent::setUp();
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', [ NS_MAIN ] );
		$database = $this->getDb();
		$this->assertStringContainsString( 'unittest', $database->getDomainID() );
		$this->assertSame( 0, (int)$database->newSelectQueryBuilder()->select( 'COUNT(*)' )
			->from( 'layer_sets' )->caller( __METHOD__ )->fetchField() );
		$before = $this->witness();
		foreach ( [ false, true ] as $commit ) {
			$maintenance = new \MigrateLayersToPageHistory();
			$maintenance->setDB( $database );
			$maintenance->setOption( 'user', $this->getTestSysop()->getUser()->getName() );
			if ( $commit ) {
				$maintenance->setOption( 'commit', true );
			}
			ob_start();
			try {
				$this->assertTrue( $maintenance->execute() );
			} finally {
				$output = ob_get_clean();
			}
			$this->assertStringContainsString( $commit ? 'Migration recorded as complete:' :
				'Dry run: nothing is written.', $output );
			$this->assertSame( $before, $this->witness() );
		}
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $this->repo );
		$repos->method( 'findFile' )->willReturnCallback( fn ( $title ) => $this->repo->findFile( $title ) );
		$this->setService( 'RepoGroup', $repos );
	}

	/** @return string Full, deterministically ordered test-table bytes */
	private function witness(): string {
		$tables = [];
		foreach ( [ 'page', 'revision', 'slots', 'content', 'text', 'image', 'oldimage' ] as $table ) {
			$rows = [];
			foreach ( $this->getDb()->newSelectQueryBuilder()->select( '*' )->from( $table )
				->caller( __METHOD__ )->fetchResultSet() as $row ) {
				$values = (array)$row;
				ksort( $values );
				$rows[] = serialize( $values );
			}
			sort( $rows, SORT_STRING );
			$tables[$table] = $rows;
		}
		return serialize( $tables );
	}

	public function testMissingHostsCarryOnlyCompletePublicIdentityWithoutPublishing(): void {
		$embeds = [];
		foreach ( [ 'First', 'Second' ] as $label ) {
			$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
				'File:Overlay-' . $label . '-' . wfRandomString( 8 ) . '.png' );
			$embeds[] = '[[' . $file->getTitle()->getPrefixedDBkey() . '|80px|layerset=ABC|Original caption]]';
		}
		$text = implode( "\n", [ $embeds[0], $embeds[1], '{{#Slide:ABC}}', $embeds[0] ] );
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$before = $this->witness();
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$html = $parsed->getContentHolderText();
		$document = new \DOMDocument();
		$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$hosts = ( new \DOMXPath( $document ) )->query( '//*[@data-layers-creation]' );
		$this->assertCount( 4, $hosts );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertCount( 3, $entries );
		$this->assertSame( $hosts[0]->getAttribute( 'data-layers-creation' ),
			$hosts[3]->getAttribute( 'data-layers-creation' ) );
		foreach ( $entries as $identity => $entry ) {
			$expectedKeys = [ 'identity', 'label', 'kind', 'fileTitle' ];
			if ( $entry['kind'] === 'slide' ) {
				$expectedKeys[] = 'canvas';
				$this->assertSame( [], $entry['canvas'] );
			}
			$this->assertSame( $expectedKeys, array_keys( $entry ) );
			$this->assertSame( $identity, $entry['identity'] );
			$parts = json_decode( $identity, true, 16, JSON_THROW_ON_ERROR );
			$this->assertSame( [ $page->getId(), $revision ], array_slice( $parts, 0, 2 ) );
			$this->assertSame( 'abc', $parts[4] );
		}
		$this->assertStringContainsString( 'Original caption', $html );
		foreach ( [ 'layerscreation', 'EditLayersPage', 'expected=', 'data-layers-binding',
			'data-layer-data', 'wgLayersCreationOverlays' ] as $forbidden ) {
			$this->assertStringNotContainsString( $forbidden, $html );
		}
		$this->assertSame( $before, $this->witness() );
	}

	/** @return array Native owner, parser output and isolated file identities */
	private function fixture( string $extra = '' ): array {
		$files = [];
		$embeds = [];
		foreach ( [ 'First', 'Second' ] as $label ) {
			$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
				'File:Controls-' . $label . '-' . wfRandomString( 8 ) . '.png' );
			$files[] = $file->getTitle()->getPrefixedDBkey();
			$embeds[] = '[[' . end( $files ) . '|80px|layerset=ABC|Original caption]]';
		}
		$text = implode( "\n", [ $embeds[0], $embeds[1], '{{#Slide:ABC}}', $embeds[0] ] ) . $extra;
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		return [ 'page' => $page, 'revision' => $revision, 'text' => $text, 'parsed' => $parsed,
			'files' => $files, 'pilot' => new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] ) ];
	}

	/**
	 * @param array $fixture
	 * @param User $user Original native request user
	 * @param array $query
	 * @return OutputPage
	 */
	private function output( array $fixture, User $user, array $query = [] ): OutputPage {
		$context = new RequestContext();
		$context->setTitle( $fixture['page']->getTitle() );
		$context->setUser( $user );
		$context->setRequest( new FauxRequest( $query ) );
		$output = new OutputPage( $context );
		$output->setRevisionId( $fixture['revision'] );
		BoundSlideHooks::output( $output, $fixture['parsed'], $fixture['pilot'] );
		return $output;
	}

	public function testRequestControlsKeepExactRoutesAndEmptyPreviewsOutOfSharedParserCache(): void {
		$fixture = $this->fixture();
		$actor = $this->actor();
		$shared = json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR );
		$before = $this->witness();
		$output = $this->output( $fixture, $actor );
		$controls = $output->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertCount( 3, $controls );
		foreach ( $controls as $identity => $entry ) {
			$parts = json_decode( $identity, true, 16, JSON_THROW_ON_ERROR );
			$this->assertSame( $identity, $entry['identity'] );
			$this->assertSame( 'ABC', $entry['label'] );
			$this->assertSame( [], $entry['preview']['layers'] );
			$query = [];
			parse_str( parse_url( $entry['editUrl'], PHP_URL_QUERY ), $query );
			$this->assertSame( (string)$fixture['page']->getId(), $query['pageid'] );
			$this->assertSame( (string)$fixture['revision'], $query['revid'] );
			if ( $entry['kind'] === 'image' ) {
				$this->assertStringContainsString( '[[' . $parts[3] . '|', $query['expected'] );
				$this->assertStringContainsString( substr( $parts[3], 5 ), $entry['preview']['imageUrl'] );
			} else {
				$this->assertSame( '{{#Slide:ABC}}', $query['expected'] );
				$this->assertNull( $entry['preview']['imageUrl'] );
				$this->assertSame( [ 800, 600 ], [ $entry['preview']['baseWidth'], $entry['preview']['baseHeight'] ] );
			}
		}
		$this->assertSame( $shared, json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR ) );
		$this->assertSame( $before, $this->witness() );
	}

	public function testStandaloneSlideUsesAuthoredGeometryAndRefreshesOldCreationCache(): void {
		$actor = $this->actor();
		$page = $this->getExistingTestPage();
		$text = '{{#Slide:Bound canvas|canvas=360x220|background=#f3f8fa}}';
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$services = $this->getServiceContainer();
		$parsed = $services->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$html = $parsed->getContentHolderText();
		$this->assertStringContainsString( 'width:360px', $html );
		$this->assertStringContainsString( 'aspect-ratio:360/220', $html );
		$this->assertStringContainsString( 'background:#f3f8fa', $html );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$identity = array_key_first( $entries );
		$this->assertSame( [ 'width' => 360, 'height' => 220, 'backgroundColor' => '#f3f8fa' ],
			$entries[$identity]['canvas'] );
		$this->assertTrue( BoundSlideHooks::acceptCachedPins( $parsed ) );
		$old = clone $parsed;
		unset( $entries[$identity]['canvas'] );
		$old->setExtensionData( CreationOverlayControls::DATA_KEY, $entries );
		$this->assertFalse( BoundSlideHooks::acceptCachedPins( $old ) );
		$pilot = new PageOwnedPilot( $services, [], [ NS_MAIN ] );
		$controls = $this->output( [ 'page' => $page, 'revision' => $revision,
			'parsed' => $parsed, 'pilot' => $pilot ], $actor )->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertSame( 360, $controls[$identity]['preview']['baseWidth'] );
		$this->assertSame( 220, $controls[$identity]['preview']['baseHeight'] );
		$this->assertSame( '#f3f8fa', $controls[$identity]['preview']['backgroundColor'] );
		parse_str( parse_url( $controls[$identity]['editUrl'], PHP_URL_QUERY ), $query );
		$this->assertSame( $text, $query['expected'] );
		$surface = $pilot->prepareBoundEditorEntry( $page->getId(), $revision,
			(int)$query['start'], $query['expected'], $actor )['pageOwned']['newSurface'];
		$this->assertSame( 360, $surface['canvas']['width'] );
		$this->assertSame( 220, $surface['canvas']['height'] );
		$this->assertSame( '#f3f8fa', $surface['canvas']['backgroundColor'] );
	}

	public function testReaderAndAnonymousViewsNeverInheritEditorControlsFromTheSharedParse(): void {
		$fixture = $this->fixture();
		$actor = $this->actor();
		$editor = $this->output( $fixture, $actor )->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertCount( 3, $editor );
		$shared = json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR );
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$before = $this->witness();
		$views = $this->output( $fixture, $reader )->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertSame( array_keys( $editor ), array_keys( $views ) );
		foreach ( $views as $entry ) {
			$this->assertArrayNotHasKey( 'editUrl', $entry );
			$this->assertSame( [], $entry['preview']['layers'] );
		}
		$anonymous = User::newFromId( 0 );
		$anonymousOutput = $this->output( $fixture, $anonymous );
		foreach ( $anonymousOutput->getJsConfigVars()['wgLayersCreationOverlays'] ?? [] as $entry ) {
			$this->assertArrayNotHasKey( 'editUrl', $entry );
		}
		$this->assertSame( $shared, json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR ) );
		$this->assertSame( $before, $this->witness() );
	}

	public function testHistoricalDiffStaleForeignAndOutOfScopeOutputNeverGrantsCreationControls(): void {
		$fixture = $this->fixture();
		$actor = $this->actor();
		foreach ( [ [ 'oldid' => (string)$fixture['revision'] ], [ 'diff' => 'prev' ],
			[ 'action' => 'edit' ] ] as $query ) {
			$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $this->output( $fixture, $actor, $query )
				->getJsConfigVars() );
		}
		$outOfScope = $fixture;
		$outOfScope['pilot'] = new PageOwnedPilot( $this->getServiceContainer(), [], [] );
		$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $this->output( $outOfScope, $actor )
			->getJsConfigVars() );
		$other = $this->getExistingTestPage();
		$foreign = $fixture;
		$foreign['page'] = $other;
		$foreign['revision'] = $this->editPage( $other, $fixture['text'] )->getNewRevision()->getId();
		$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $this->output( $foreign, $actor )->getJsConfigVars() );
		$this->editPage( $fixture['page'], $fixture['text'] . "\nOwner changed" );
		$this->assertArrayNotHasKey( 'wgLayersCreationOverlays', $this->output( $fixture, $actor )->getJsConfigVars() );
	}

	public function testNamedTemplateAndDirectImageShareTargetWhileGalleryStaysPlain(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:Occurrence-' . wfRandomString( 8 ) . '.png' );
		$key = $file->getTitle()->getPrefixedDBkey();
		$direct = '[[' . $key . '|layerset=ABC|Direct caption]]';
		$template = $this->getExistingTestPage( 'Template:Overlay-' . wfRandomString( 8 ) );
		$this->editPage( $template, $direct );
		$text = $direct . "\n{{" . $template->getTitle()->getText() . "}}\n<gallery>\n" .
			$key . "|layerset=ABC\n</gallery>";
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$before = $this->witness();
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$document = new \DOMDocument();
		$document->loadHTML( $parsed->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$hosts = ( new \DOMXPath( $document ) )->query( '//*[@data-layers-creation]' );
		$this->assertCount( 2, $hosts );
		$this->assertSame( $hosts[0]->getAttribute( 'data-layers-creation' ),
			$hosts[1]->getAttribute( 'data-layers-creation' ) );
		$this->assertCount( 1, $parsed->getExtensionData( CreationOverlayControls::DATA_KEY ) );
		$this->assertSame( $before, $this->witness() );
	}

	public function testNativeFieldSourcesReachEveryFirstEditOnTheSameSop(): void {
		$services = $this->getServiceContainer();
		$actor = $this->actor();
		$photo = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:Pump-' . wfRandomString( 8 ) . '.png' );
		$pdf = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'File:Pump-' . wfRandomString( 8 ) . '.pdf' );
		$row = $this->getExistingTestPage( 'Template:Step-' . wfRandomString( 8 ) );
		$list = $this->getExistingTestPage( 'Template:Steps-' . wfRandomString( 8 ) );
		$this->editPage( $row, '[[File:{{{StepImage}}}|80px|link=|layerset={{{set}}}]]' );
		$this->editPage( $list, '{{{Instances|}}}' );
		$start = '{{' . $row->getTitle()->getText() . '|StepImage=' . $photo->getTitle()->getDBkey();
		$text = '{{' . $list->getTitle()->getText() . '|Instances=' .
			$start . '|StepKey=in|set=A|Station=Inlet|Pressure=12 bar}}' .
			$start . '|StepKey=out|set=B|Station=Outlet|Pressure=8 bar}}}}' .
			"\n{{#Slide:Station}}\n[[" . $pdf->getTitle()->getPrefixedDBkey() . '|page=2|layerset=Manual]]';
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$parsed = $services->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$fixture = [ 'page' => $page, 'revision' => $revision, 'parsed' => $parsed,
			'pilot' => $services->getService( 'LayersPageOwnedPilot' ) ];
		$before = $this->witness();
		$output = $this->output( $fixture, $actor )->getJsConfigVars();
		$this->assertArrayNotHasKey( 'wgLayersPageFields', $output );
		$opened = [];
		$expected = null;
		foreach ( $output['wgLayersCreationOverlays'] as $entry ) {
			parse_str( parse_url( $entry['editUrl'], PHP_URL_QUERY ), $query );
			$context = new RequestContext();
			$context->setUser( $actor );
			$context->setTitle( $page->getTitle() );
			$context->setRequest( new FauxRequest( $query ) );
			$special = $services->getSpecialPageFactory()->getPage( 'EditLayersPage' );
			$special->setContext( $context );
			$special->execute( '' );
			$config = $context->getOutput()->getJsConfigVars();
			$surface = $config['wgLayersEditorInit']['pageOwned']['newSurface'];
			$opened[] = $surface['kind'] . '/' . $surface['label'];
			$catalog = $config['wgLayersPageFields'];
			$this->assertSame( $page->getId(), $catalog['pageId'] );
			$this->assertSame( $revision, $catalog['revisionId'] );
			$this->assertCount( 3, $catalog['sources'] );
			$this->assertSame( $expected ??= $catalog, $catalog );
			$in = array_column( $catalog['sources'][1]['fields'], null, 'name' );
			$out = array_column( $catalog['sources'][2]['fields'], null, 'name' );
			$this->assertSame( '12 bar', $in['Pressure']['value'] );
			$this->assertSame( '8 bar', $out['Pressure']['value'] );
			$this->assertNotSame( $in['Pressure']['ref'], $out['Pressure']['ref'] );
		}
		$this->assertEqualsCanonicalizing( [ 'image/A', 'image/B', 'pdf/Manual', 'slide/Station' ], $opened );
		$this->assertSame( $before, $this->witness() );
	}

	public function testFailedOptionalTemplateProofIsMemoizedAndLogsNoSourceDetails(): void {
		$owner = $this->getNonexistingTestPage()->getTitle();
		$parser = $this->createMock( Parser::class );
		$parser->expects( $this->once() )->method( 'parse' )
			->willThrowException( new \RuntimeException( 'Private parser failure detail' ) );
		$logger = new TestLogger( true, null, true );
		$this->setLogger( 'Layers', $logger );
		$proof = new TemplateCreationCandidates( $parser, new WikitextContent( 'Private fixture source' ), $owner, 1 );
		$expected = TemplateCreationCandidates::selection( 'test identity' );
		$this->assertNull( $proof->find( 'test identity', $expected, true ) );
		$this->assertNull( $proof->find( 'test identity', $expected, false ) );
		try {
			$proof->resolve( $expected );
			$this->fail( 'An unavailable optional parser proof admitted a selection' );
		} catch ( \DomainException $error ) {
			$this->assertSame( 'layers-editor-unavailable', $error->getMessage() );
		}
		$this->assertSame( [ [ 'warning', 'Template creation proof unavailable.', [] ] ], $logger->getBuffer() );
	}

	public function testExplicitTemplateImageFirstSaveAndRetarget(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:Template-photo-' . wfRandomString( 8 ) . '.png' );
		$pdf = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'File:Template-pdf-' . wfRandomString( 8 ) . '.pdf' );
		$template = $this->getExistingTestPage( 'Template:SOP-' . wfRandomString( 8 ) );
		$key = $file->getTitle()->getPrefixedDBkey();
		$pdfKey = $pdf->getTitle()->getPrefixedDBkey();
		$row = "[[$key|80px|link=|layerset={{{set}}}]]";
		$this->editPage( $template, implode( "\n", [ $row, "[[$key|80px]]", "[[$key|layerset=off]]",
			"[[$key|layerset=none]]", "[[$key|Caption mentions layerset=001]]", "[[$pdfKey|100px]]",
			"[[$pdfKey|layerset=]]", '{{#Slide:SOP control}}' ] ) );
		$text = '{{' . $template->getTitle()->getText() . '|set=001}}';
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$parse = fn ( int $id ) => $this->getServiceContainer()->getParserFactory()->create()->parse(
			$text, $page->getTitle(), ParserOptions::newFromAnon(), true, true, $id );
		$parsed = $parse( $revision );
		$actor = $this->actor();
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$fixture = [ 'page' => $page, 'revision' => $revision, 'parsed' => $parsed, 'pilot' => $pilot ];
		$before = $this->witness();
		$doc = new \DOMDocument();
		$doc->loadHTML( $parsed->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$xpath = new \DOMXPath( $doc );
		$this->assertCount( 1, $xpath->query( '//*[@data-layers-creation]' ) );
		$this->assertNotSame( '', $xpath->query( '//img' )[0]->getAttribute( 'data-layers-creation' ) );
		$controls = $this->output( $fixture, $actor )->getJsConfigVars()['wgLayersCreationOverlays'];
		$this->assertCount( 1, $controls );
		$entry = reset( $controls );
		$this->assertSame( '001', $entry['label'] );
		parse_str( parse_url( $entry['editUrl'], PHP_URL_QUERY ), $query );
		$open = static fn () => $pilot->prepareBoundEditorEntry(
			$page->getId(), $revision, 0, $query['expected'], $actor );
		$surface = $open()['pageOwned']['newSurface'];
		$sourceKey = PageMissingMediaViewerReadService::sourceKey( $page->getId(), $revision, 0,
			$query['expected'], $surface );
		$openExact = static fn ( string $key ) => $pilot->prepareBoundEditorEntry(
			$page->getId(), $revision, 0, $query['expected'], $actor, $key );
		$exact = $openExact( $sourceKey );
		$this->assertSame( $surface, $exact['pageOwned']['newSurface'] );
		$this->assertSame( $sourceKey, $exact['pageOwned']['creationSourceKey'] );
		$this->assertSame( [ 'start' => 0, 'expected' => $query['expected'] ],
			$exact['pageOwned']['creationSelection'] );
		$this->assertArrayNotHasKey( 'creationSourceKey', $open()['pageOwned'] );
		$this->assertSame( PageMissingImageViewerReadService::assetUrl( $page->getId(), $revision, 0,
			$query['expected'], $sourceKey ), $exact['imageUrl'] );
		try {
			$openExact( str_repeat( '0', 64 ) );
			$this->fail( 'A mismatched native source key opened the editor' );
		} catch ( \DomainException $error ) {
			$this->assertSame( 'layers-editor-unavailable', $error->getMessage() );
		}
		$this->assertSame( $before, $this->witness() );
		$this->assertArrayNotHasKey( 'editUrl', array_values( $this->output( $fixture, User::newFromId( 0 ) )
			->getJsConfigVars()['wgLayersCreationOverlays'] )[0] );
		$surface['layers'][] = [ 'id' => 'step', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Step' ];
		$save = function () use ( $page, $revision, $surface, $query, $actor, $pilot ): int {
			$context = new RequestContext();
			$context->setTitle( $page->getTitle() );
			$context->setUser( $actor );
			$context->setRequest( new FauxRequest( [ 'action' => 'layerspublish',
				'token' => $actor->getEditToken(),
				'owner' => $page->getTitle()->getPrefixedText(), 'pageid' => $page->getId(),
				'baserevid' => $revision, 'data' => $this->buildDocument( [ $surface ] ),
				'templateselection' => $query['expected'] ], true ) );
			$api = new ApiMain( $context, true );
			( new ApiLayersPublish( $api, 'layerspublish', $this->publisher,
				$this->getServiceContainer()->getTitleFactory(), $pilot->getScope(), null, $pilot ) )->execute();
			return $api->getResult()->getResultData( [ 'layerspublish', 'revid' ] );
		};
		$this->editPage( $template, str_replace( '{{{set}}}', 'Other', $row ) );
		foreach ( [ $open, static fn () => $openExact( $sourceKey ) ] as $staleEntry ) {
			try {
				$staleEntry();
				$this->fail( 'An old link opened after the template changed' );
			} catch ( \DomainException $error ) {
				$this->assertSame( 'layers-editor-unavailable', $error->getMessage() );
			}
		}
		try {
			$save();
			$this->fail( 'A stale template image was published' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( ApiTestCase::apiExceptionHasCode( $error, 'layers-edit-conflict' ),
				$error->getMessage() );
		}
		$this->editPage( $template, $row );
		$saved = $save();
		$record = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $saved );
		$this->assertSame( $revision, $record->getParentId() );
		$this->assertSame( $text, $record->getContent( SlotRecord::MAIN )->getText() );
		$this->assertStringContainsString( 'data-layers-binding=', $parse( $saved )->getContentHolderText() );
	}

	/** @dataProvider provideTemplateMedia */
	public function testTemplateViewEditAndPlainOccurrences( string $kind, string $option, string $label ): void {
		$services = $this->getServiceContainer();
		$actor = $this->actor();
		$pilot = $services->getService( 'LayersPageOwnedPilot' );
		$target = 'Station-' . wfRandomString( 8 );
		$render = static fn ( string $options ): string =>
			'{{#Slide:' . $target . '|canvas=420x280|background=#abcdef' . $options . '}}';
		if ( $kind !== 'slide' ) {
			$pdf = $kind === 'pdf';
			$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/' .
				( $pdf ? 'test-multipage.pdf' : 'test-image.png' ), 'File:' . $target . ( $pdf ? '.pdf' : '.png' ) );
			$head = '[[' . $file->getTitle()->getPrefixedDBkey() . ( $pdf ? '|page=2' : '' ) . '|100px';
			$render = static fn ( string $options ): string => $head . $options . ']]';
		}
		$body = implode( "\n", [ $render( '|layerset=' . $option ), $render( '|layerset=' . $option . '|noedit' ),
			$render( '|layerset= ' ), $render( '|layerset=off' ), $render( '' ) ] );
		$template = $this->getExistingTestPage( 'Template:Form-' . wfRandomString( 8 ) );
		$this->editPage( $template, $body );
		$page = $this->getExistingTestPage();
		$text = '{{' . $template->getTitle()->getText() . '}}';
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$parse = static fn ( int $id ) => $services->getParserFactory()->create()->parse(
			$text, $page->getTitle(), ParserOptions::newFromAnon(), true, true, $id );
		$parsed = $parse( $revision );
		$xpath = static function ( $output ) {
			$doc = new \DOMDocument();
			$doc->loadHTML( $output->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
			return new \DOMXPath( $doc );
		};
		$hosts = $xpath( $parsed )->query( '//*[@data-layers-creation]' );
		$this->assertCount( 2, $hosts, $parsed->getContentHolderText() );
		$this->assertFalse( $hosts[0]->hasAttribute( 'data-layers-noedit' ) );
		$this->assertSame( '1', $hosts[1]->getAttribute( 'data-layers-noedit' ) );
		$fixture = [ 'page' => $page, 'revision' => $revision, 'parsed' => $parsed, 'pilot' => $pilot ];
		$key = $hosts[0]->getAttribute( 'data-layers-creation' );
		$reader = $this->output( $fixture, User::newFromId( 0 ) )->getJsConfigVars()['wgLayersCreationOverlays'][$key];
		$this->assertArrayNotHasKey( 'editUrl', $reader );
		$edit = $this->output( $fixture, $actor )->getJsConfigVars()['wgLayersCreationOverlays'][$key]['editUrl'];
		parse_str( parse_url( $edit, PHP_URL_QUERY ), $query );
		$surface = $pilot->prepareBoundEditorEntry( $page->getId(), $revision, 0, $query['expected'],
			$actor )['pageOwned']['newSurface'];
		$this->assertSame( $kind, $surface['kind'] );
		$this->assertSame( $label, $surface['label'] );
		if ( $kind === 'slide' ) {
			$this->assertSame( 420, $surface['canvas']['width'] );
			$this->assertSame( '#abcdef', $reader['preview']['backgroundColor'] );
		}
		$members = [ $surface ];
		if ( $kind === 'pdf' ) {
			$this->assertSame( 2, $reader['preview']['viewer']['initialPage'] );
			$this->assertSame( 2, $surface['source']['page'] );
			$first = $pilot->prepareMissingPdfEditor( $page->getId(), $revision, 0, $query['expected'], 1, $actor );
			$members[] = $first['context']['surface'];
			$this->assertSame( 1, $members[1]['source']['page'] );
			$viewer = $reader['preview']['viewer'];
			parse_str( parse_url( $viewer['source']['url'], PHP_URL_QUERY ), $source );
			$stream = ( new PageMissingPdfViewerReadService( $services, $pilot->getScope() ) )->capture(
				$page->getId(), $revision, 0, $source['selection'], $source['sourcekey'], User::newFromId( 0 ) );
			$bytes = $stream->toResponseBody();
			try {
				$bytes->assertCanDeliver();
				$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/test-multipage.pdf' ),
					$bytes->getContents() );
			} finally {
				$bytes->close();
			}
		}
		foreach ( $members as $index => &$member ) {
			$member['layers'][] = [ 'id' => 'step', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Step ' . $index ];
		}
		unset( $member );
		$context = new RequestContext();
		$context->setTitle( $page->getTitle() );
		$context->setUser( $actor );
		$context->setRequest( new FauxRequest( [ 'action' => 'layerspublish', 'token' => $actor->getEditToken(),
			'owner' => $page->getTitle()->getPrefixedText(), 'pageid' => $page->getId(), 'baserevid' => $revision,
			'data' => $this->buildDocument( $members ), 'templateselection' => $query['expected'] ], true ) );
		$api = new ApiMain( $context, true );
		$this->editPage( $template, $render( '|layerset=' . $option . '|noedit' ) );
		$fixture['parsed'] = $parse( $revision );
		$onlyView = $this->output( $fixture, $actor )->getJsConfigVars()['wgLayersCreationOverlays'][$key];
		$this->assertArrayNotHasKey( 'editUrl', $onlyView );
		$this->assertSame( $kind, $onlyView['preview']['kind'] );
		try {
			( new ApiLayersPublish( $api, 'layerspublish', $this->publisher,
				$services->getTitleFactory(), $pilot->getScope(), null, $pilot ) )->execute();
			$this->fail( 'Save was accepted after the editable template occurrence was removed.' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( ApiTestCase::apiExceptionHasCode( $error, 'layers-edit-conflict' ) );
		}
		$this->editPage( $template, $body );
		( new ApiLayersPublish( $api, 'layerspublish', $this->publisher,
			$services->getTitleFactory(), $pilot->getScope(), null, $pilot ) )->execute();
		$saved = $api->getResult()->getResultData( [ 'layerspublish', 'revid' ] );
		$record = $services->getRevisionLookup()->getRevisionById( $saved );
		$this->assertSame( $revision, $record->getParentId() );
		$this->assertSame( $text, $record->getContent( SlotRecord::MAIN )->getText() );
		$reopened = $parse( $saved );
		$bindings = $xpath( $reopened )->query( '//*[@data-layers-binding]' );
		$this->assertCount( 2, $bindings, $reopened->getContentHolderText() );
		$this->assertSame( 'v1:' . $page->getId() . ':' . $surface['id'],
			$bindings[0]->getAttribute( 'data-layers-binding' ) );
		$this->assertSame( '1', $bindings[1]->getAttribute( 'data-layers-noedit' ) );
	}

	public static function provideTemplateMedia(): array {
		return [ [ 'image', 'true', 'Default' ], [ 'pdf', '001', '001' ], [ 'slide', 'Review', 'Review' ] ];
	}

	public function testTemplatePdfNumberingIsScopedToTheOccurrenceAndRevision(): void {
		$services = $this->getServiceContainer();
		$actor = $this->actor();
		$asset = __DIR__ . '/../../fixtures/assets/test-multipage.pdf';
		$file = $this->uploadFixtureFile( $asset, 'File:Primary-' . wfRandomString( 8 ) . '.pdf' );
		$other = $this->uploadFixtureFile( $asset, 'File:Other-' . wfRandomString( 8 ) . '.pdf' );
		$page = $this->getExistingTestPage();
		$template = $this->getExistingTestPage( 'Template:Step-' . wfRandomString( 8 ) );
		$this->editPage( $template, '[[File:{{{file}}}|120px|page=2|layerset={{{set}}}|{{{mode|}}}]]' );
		$row = static fn ( $pdf, string $set, string $mode = '' ) =>
			'{{' . $template->getTitle()->getText() . '|file=' . $pdf->getName() .
			'|set=' . $set . '|mode=' . $mode . "}}\n";
		$text = $row( $file, 'Notes' ) . $row( $other, 'Notes' ) . $row( $file, 'Notes', 'noedit' ) .
			$row( $file, 'Sparse' ) . $row( $file, 'Ambiguous' ) . $row( $file, 'on' ) .
			$row( $file, $page->getId() . ':Notes' );
		$text = rtrim( $text );
		$base = $this->editPage( $page, $text )->getNewRevision()->getId();
		$member = function ( $pdf, string $id, string $label, int $number = 2 ): array {
			$surface = $this->makePdfSurface( $id, $label, $pdf->getTitle()->getPrefixedDBkey(),
				$pdf->getTimestamp(), $pdf->getSha1(), $number );
			$surface['canvas']['width'] = $pdf->getWidth( $number );
			$surface['canvas']['height'] = $pdf->getHeight( $number );
			return $surface;
		};
		$members = [
			$member( $file, 'primary', 'Notes 2' ), $member( $other, 'other', 'Notes 3' ),
			$member( $file, 'anchor', 'Sparse 2', 1 ), $member( $file, 'left', 'Ambiguous 2' ),
			$member( $file, 'right', 'Ambiguous 3' ), $member( $file, 'numbered-default', 'Default 2' )
		];
		$first = $this->publisher->publish( $page->getTitle(), $actor, $base,
			$this->buildDocument( $members ), 'Seed numbered sets' );
		$images = function ( int $id ) use ( $services, $page, $text ) {
			$output = $services->getParserFactory()->create()->parse(
				$text, $page->getTitle(), ParserOptions::newFromAnon(), true, true, $id );
			$doc = new \DOMDocument();
			$doc->loadHTML( $output->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
			$images = $doc->getElementsByTagName( 'img' );
			$this->assertCount( 7, $images );
			return $images;
		};
		$prefix = 'v1:' . $page->getId() . ':';
		$current = $images( $first );
		foreach ( [ 'primary', 'other', 'primary' ] as $i => $id ) {
			$this->assertSame( $prefix . $id, $current[$i]->getAttribute( 'data-layers-binding' ) );
			$this->assertFalse( $current[$i]->hasAttribute( 'data-layers-creation' ) );
		}
		$this->assertFalse( $current[0]->hasAttribute( 'data-layers-noedit' ) );
		$this->assertSame( '1', $current[2]->getAttribute( 'data-layers-noedit' ) );
		$this->assertSame( $prefix . 'anchor', $current[3]->getAttribute( 'data-layers-pdf-anchor' ) );
		$this->assertSame( '2', $current[3]->getAttribute( 'data-layers-pdf-page' ) );
		foreach ( [ 3, 4, 5, 6 ] as $i ) {
			$this->assertFalse( $current[$i]->hasAttribute( 'data-layers-binding' ) );
		}
		// First Save remains available for the unresolved bare name and the Default shortcut.
		foreach ( [ 4 => 'ambiguous', 5 => 'default' ] as $i => $key ) {
			$identity = json_decode( $current[$i]->getAttribute( 'data-layers-creation' ), true );
			$this->assertSame( [ $page->getId(), $first, 'pdf', $file->getTitle()->getPrefixedDBkey(), $key, 2 ],
				$identity );
		}
		$members[] = $member( $file, 'exact', 'Notes' );
		$second = $this->publisher->publish( $page->getTitle(), $actor, $first,
			$this->buildDocument( $members ), 'Add exact name' );
		$this->assertSame( $prefix . 'exact', $images( $second )[0]->getAttribute( 'data-layers-binding' ) );
		$old = $images( $first );
		$this->assertSame( $prefix . 'primary', $old[0]->getAttribute( 'data-layers-binding' ) );
		$this->assertSame( (string)$first, $old[0]->getAttribute( 'data-layers-revision' ) );
	}

	public function testOldSlideKeepsItsLayersAndTwoNewSlidesCanUseTheSameSetName(): void {
		$services = $this->getServiceContainer();
		$actor = $this->actor();
		$pilot = $services->getService( 'LayersPageOwnedPilot' );
		$template = $this->getExistingTestPage( 'Template:Stations-' . wfRandomString( 8 ) );
		$this->editPage( $template, "{{#Slide:Layout|layerset=Review}}\n{{#Slide:Layout|layerset=off}}\n" .
			"{{#Slide:Pump|layerset=Review}}\n{{#Slide:Valve|layerset=Review}}\n" .
			"{{#Slide:Sensor|layerset=Internal}}\n{{#Slide:Internal}}" );
		$page = $this->getExistingTestPage();
		$text = '{{' . $template->getTitle()->getText() . '}}';
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$old = [ 'id' => 'original-slide', 'kind' => 'slide', 'label' => 'Layout',
			'canvas' => [ 'width' => 200, 'height' => 100, 'backgroundColor' => '#ffffff',
				'backgroundVisible' => true, 'backgroundOpacity' => 1 ], 'layers' => [] ];
		$revision = $this->publisher->publish( $page->getTitle(), $actor, $revision,
			$this->buildDocument( [ $old ] ), 'Seed existing slide' );
		$parse = static fn ( int $id ) => $services->getParserFactory()->create()->parse(
			$text, $page->getTitle(), ParserOptions::newFromAnon(), true, true, $id );
		$parsed = $parse( $revision );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertCount( 3, $entries );
		$surfaces = [ $old ];
		foreach ( $entries as $entry ) {
			$new = $pilot->prepareBoundEditorEntry( $page->getId(), $revision, 0, $entry['templateSelection'],
				$actor )['pageOwned']['newSurface'];
			$this->assertSame( $entry['label'], $new['label'] );
			$surfaces[] = $new;
		}
		$this->assertNotSame( $surfaces[1]['id'], $surfaces[2]['id'] );
		$saved = $this->publisher->publish( $page->getTitle(), $actor, $revision,
			$this->buildDocument( $surfaces ), 'Save both Review sets' );
		$render = $parse( $saved );
		$doc = new \DOMDocument();
		$doc->loadHTML( $render->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$hosts = ( new \DOMXPath( $doc ) )->query( '//*[@data-layers-binding]' );
		$this->assertCount( 5, $hosts );
		foreach ( [ $old, $old, $surfaces[1], $surfaces[2], $surfaces[3] ] as $index => $surface ) {
			$this->assertSame( 'v1:' . $page->getId() . ':' . $surface['id'],
				$hosts[$index]->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( $index === 1, $hosts[$index]->hasAttribute( 'data-layers-no-controls' ) );
		}
	}

	public function testClassCaptionNormalizedSpellingNoeditDefaultAndHideIntents(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:Options-' . wfRandomString( 8 ) . '.png' );
		$key = $file->getTitle()->getPrefixedDBkey();
		$text = "[[$key|80px|class=owned-image|alt=Original alt|layerset=ABC|Original caption]]\n" .
			"[[$key|layerset=abc|NOEDIT]]\n[[$key|layerset=on]]\n" .
			"[[$key|layerset=off]]\n[[$key|layerset=none]]\n{{#Slide:ABC|NOEDIT|size=200x100}}";
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$before = $this->witness();
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$html = $parsed->getContentHolderText();
		$document = new \DOMDocument();
		$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$xpath = new \DOMXPath( $document );
		$hosts = $xpath->query( '//*[@data-layers-creation]' );
		$this->assertCount( 4, $hosts );
		$this->assertCount( 1, $xpath->query( '//*[contains(concat(" ", @class, " "), " owned-image ")]' ) );
		$this->assertStringContainsString( 'alt="Original alt"', $html );
		$this->assertStringContainsString( 'Original caption', $html );
		$this->assertSame( $hosts[0]->getAttribute( 'data-layers-creation' ),
			$hosts[1]->getAttribute( 'data-layers-creation' ) );
		$this->assertSame( '1', $hosts[1]->getAttribute( 'data-layers-noedit' ) );
		$this->assertSame( '1', $hosts[3]->getAttribute( 'data-layers-noedit' ) );
		$this->assertStringContainsString( '"default"', $hosts[2]->getAttribute( 'data-layers-creation' ) );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertSame( 'ABC', $entries[$hosts[0]->getAttribute( 'data-layers-creation' )]['label'] );
		$this->assertStringNotContainsString( 'layerscreation-', $html );
		$this->assertSame( $before, $this->witness() );
	}

	public function testMissingPdfUsesSeparateCreationIdentityWithoutPublishing(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'File:Excluded-pdf-' . wfRandomString( 8 ) . '.pdf' );
		$page = $this->getExistingTestPage();
		$text = '[[' . $file->getTitle()->getPrefixedDBkey() . '|page=2|layerset=ABC]]';
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$before = $this->witness();
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $page->getTitle(),
			ParserOptions::newFromAnon(), true, true, $revision );
		$this->assertStringContainsString( '<img ', $parsed->getContentHolderText() );
		$this->assertStringContainsString( 'data-layers-creation', $parsed->getContentHolderText() );
		$this->assertStringNotContainsString( 'layerscreation-', $parsed->getContentHolderText() );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertCount( 1, $entries );
		$entry = reset( $entries );
		$this->assertSame( 'pdf', $entry['kind'] );
		$this->assertSame( 2, $entry['page'] );
		$this->assertSame( 'abc', json_decode( $entry['identity'], true )[4] );
		$this->assertSame( $before, $this->witness() );
	}

	public function testDefaultShortcutUsesExactEditorAdmissionWithoutWriting(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:Default-boundary-' . wfRandomString( 8 ) . '.png' );
		$text = '[[' . $file->getTitle()->getPrefixedDBkey() . '|layerset=on]]';
		$page = $this->getExistingTestPage();
		$revision = $this->editPage( $page, $text )->getNewRevision()->getId();
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] );
		$actor = $this->actor();
		$before = $this->witness();
		try {
			$selections = $pilot->listCreationOverlaySelections( $page->getId(), $revision, $actor );
			$this->assertCount( 1, $selections );
			$this->assertSame( 'Default', $selections[0]['label'] );
			$this->assertSame( $text, $selections[0]['params']['expected'] );
			$this->assertIsArray( $pilot->prepareBoundEditor( $page->getId(), $revision,
				(int)$selections[0]['params']['start'], $text, $actor ) );
			$context = new RequestContext();
			$context->setUser( $actor );
			$context->setTitle( $page->getTitle() );
			$context->setRequest( new FauxRequest( $selections[0]['params'] ) );
			$special = $this->getServiceContainer()->getSpecialPageFactory()->getPage( 'EditLayersPage' );
			$special->setContext( $context );
			$special->execute( '' );
			$config = $context->getOutput()->getJsConfigVars();
			$this->assertSame( 'Default', $config['wgLayersEditorInit']['pageOwned']['newSurface']['label'] );
			$this->assertSame( [], $config['wgLayersEditorInit']['pageOwned']['newSurface']['layers'] );
			$this->assertSame( $page->getTitle()->getLocalURL(), $config['wgLayersReturnToUrl'] );
			$return = $config['wgLayersPostSaveReturnToUrl'];
			parse_str( parse_url( $return, PHP_URL_QUERY ) ?? '', $query );
			$this->assertIsString( $query['layerspostsave'] ?? null );
			$this->assertMatchesRegularExpression( '/^[a-f0-9]{32}$/D', $query['layerspostsave'] );
			$this->assertSame( $page->getTitle()->getLocalURL( [ 'layerspostsave' => $query['layerspostsave'] ] ),
				$return );
		} finally {
			$after = $this->witness();
			$this->assertSame( $before, $after );
			$output = getenv( 'LAYERS_CREATION_WITNESSES' );
			if ( $output ) {
				file_put_contents( $output, json_encode( [ 'boundary' => 'desired exact Default admission',
					'pageId' => $page->getId(), 'revisionId' => $revision, 'text' => $text,
					'before' => base64_encode( $before ), 'after' => base64_encode( $after ),
					'candidateSha256' => hash_file( 'sha256', ( new \ReflectionClass( PageOwnedPilot::class ) )
						->getFileName() ) ] ) . "\n", FILE_APPEND | LOCK_EX );
			}
		}
	}

	/**
	 * @dataProvider provideSaveKinds
	 * @param string $kind
	 */
	public function testOpenAndCancelPublishNothingAndFirstSaveAddsOneOwnerRevision( string $kind ): void {
		$fixture = $this->fixture( "\n{{Group|Instances={{Step|Pressure=12}}{{Step|Pressure=8}}}}" );
		$actor = $this->actor();
		$before = $this->witness();
		$selections = $fixture['pilot']->listCreationOverlaySelections( $fixture['page']->getId(),
			$fixture['revision'], $actor );
		$selection = array_values( array_filter( $selections, static fn ( array $entry ): bool =>
			$entry['kind'] === $kind ) )[0];
		$params = $selection['params'];
		$context = new RequestContext();
		$context->setUser( $actor );
		$context->setTitle( $fixture['page']->getTitle() );
		$context->setRequest( new FauxRequest( $params ) );
		$special = $this->getServiceContainer()->getSpecialPageFactory()->getPage( 'EditLayersPage' );
		$special->setContext( $context );
		$special->execute( '' );
		$config = $context->getOutput()->getJsConfigVars();
		$this->assertSame( $fixture['page']->getTitle()->getLocalURL(), $config['wgLayersReturnToUrl'] );
		$return = $config['wgLayersPostSaveReturnToUrl'];
		parse_str( parse_url( $return, PHP_URL_QUERY ) ?? '', $query );
		$this->assertIsString( $query['layerspostsave'] ?? null );
		$this->assertMatchesRegularExpression( '/^[a-f0-9]{32}$/D', $query['layerspostsave'] );
		$this->assertSame( $fixture['page']->getTitle()->getLocalURL( [
			'layerspostsave' => $query['layerspostsave']
		] ), $return );
		$first = $config['wgLayersPageFields']['sources'];
		$this->assertSame( '12', $first[1]['fields'][0]['value'] );
		$this->assertSame( '8', $first[2]['fields'][0]['value'] );
		$init = $config['wgLayersEditorInit'];
		$this->assertSame( 'ABC', $init['pageOwned']['newSurface']['label'] );
		$this->assertSame( [], $init['pageOwned']['newSurface']['layers'] );
		$this->assertSame( $before, $this->witness() );
		$count = (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )->from( 'revision' )
			->where( [ 'rev_page' => $fixture['page']->getId() ] )->caller( __METHOD__ )->fetchField();
		$saved = $this->publisher->publish( $fixture['page']->getTitle(), $actor, $fixture['revision'],
			$this->buildDocument( [ $init['pageOwned']['newSurface'] ] ), 'Explicit first Save', null,
			$fixture['page']->getId() );
		$this->assertSame( $count + 1, (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )
			->from( 'revision' )->where( [ 'rev_page' => $fixture['page']->getId() ] )
			->caller( __METHOD__ )->fetchField() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $saved );
		$this->assertSame( $fixture['text'], $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW )
			->getText() );
		$services = $this->getServiceContainer();
		$fields = new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
		$next = $fields->discover( $fixture['page']->getTitle(), $fixture['page']->getId(), $saved, $actor );
		$this->assertSame( $first, $next->forEditor()['sources'] );
	}

	/** @return array */
	public static function provideSaveKinds(): array {
		return [ 'image' => [ 'image' ], 'slide' => [ 'slide' ] ];
	}

	/** @return array */
	public static function provideReadDenials(): array {
		return [ 'owner' => [ true ], 'files' => [ false ] ];
	}

	/**
	 * @dataProvider provideReadDenials
	 * @param bool $ownerDenied
	 */
	public function testReadDenialsKeepSharedCacheAndPublishNothing( bool $ownerDenied ): void {
		$fixture = $this->fixture();
		$actor = $this->actor();
		$shared = json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR );
		$before = $this->witness();
		$owner = $fixture['page']->getTitle();
		$this->setTemporaryHook( 'getUserPermissionsErrors',
			static function ( $title, $user, $action, &$result ) use ( $ownerDenied, $owner ) {
				if ( $action === 'read' && ( $ownerDenied ? $title->equals( $owner ) :
					$title->getNamespace() === NS_FILE ) ) {
					$result = false;
					return false;
				}
				return true;
			} );
		try {
			$controls = $this->output( $fixture, $actor )->getJsConfigVars()['wgLayersCreationOverlays'] ?? [];
			$this->assertCount( $ownerDenied ? 0 : 1, $controls );
			foreach ( $controls as $entry ) {
				$this->assertSame( 'slide', $entry['kind'] );
				$this->assertSame( [], $entry['preview']['layers'] );
			}
			$this->assertSame( $shared, json_encode( $fixture['parsed']->toJsonArray(), JSON_THROW_ON_ERROR ) );
		} finally {
			$after = $this->witness();
			$this->assertSame( $before, $after );
			$output = getenv( 'LAYERS_CREATION_WITNESSES' );
			if ( $output ) {
				file_put_contents( $output, json_encode( [ 'case' => $this->getName(),
					'before' => base64_encode( $before ), 'after' => base64_encode( $after ) ] ) . "\n",
					FILE_APPEND | LOCK_EX );
			}
		}
	}
}
