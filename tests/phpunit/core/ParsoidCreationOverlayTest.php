<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use DOMXPath;
use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\CommentStore\CommentStoreComment;
use MediaWiki\Content\Content;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Api\ApiLayersPublish;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor;
use MediaWiki\Extension\Layers\Parsoid\MediaSourceLookup;
use MediaWiki\Extension\Layers\Rest\CreationPdfHandler;
use MediaWiki\Extension\Layers\Rest\PinnedPdfResponseHeaders;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DirectCreationCandidates;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageMissingImageViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingMediaViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfViewerReadService;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Permissions\Authority;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Rest\Module\Module;
use MediaWiki\Rest\RequestData;
use MediaWiki\Rest\ResponseInterface;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Session\Session;
use MediaWiki\Storage\PageUpdater;
use MediaWiki\Storage\PreparedUpdate;
use MediaWiki\Tests\Api\ApiTestCase;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use Wikimedia\Rdbms\IDBAccessObject;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/ParsoidTemplateCreationFixtures.php';

/**
 * Native Parsoid creation admission through the existing reader and first-Save routes.
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaDecoration
 * @covers \MediaWiki\Extension\Layers\Revision\CreationOverlayControls
 * @group Database
 */
class ParsoidCreationOverlayTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;
	use ParsoidTemplateCreationFixtures;

	private const CONTROLS = 'wgLayersCreationOverlays';
	private bool $migrationReady = false;

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'Native Parsoid creation requires MediaWiki 1.47.' );
		}
		if ( str_starts_with( $this->getName( false ), 'testQueryForm' ) ) {
			$this->overrideConfigValue( 'ArticlePath', '/layers-query-fixture/index.php?title=$1' );
			$services = $this->getServiceContainer();
			$services->resetServiceForTesting( 'ParsoidSiteConfig' );
			$this->assertSame( './index.php?title=', $services->getParsoidSiteConfig()->relativeLinkPrefix() );
		}
		if ( $this->getName( false ) === 'testScriptedNativeRenditionCreationRequiresExactVerifiedSource' ) {
			$this->overrideConfigValues( [ 'ScriptPath' => '/layers-query-fixture',
				'ArticlePath' => '/layers-query-fixture/index.php?title=$1',
				'ThumbnailScriptPath' => '/layers-query-fixture/thumb.php', 'GenerateThumbnailOnParse' => false ] );
			$this->getServiceContainer()->resetServiceForTesting( 'ParsoidSiteConfig' );
			$this->setUpIsolatedLocalRepoFixture( '/layers-query-fixture/thumb.php' );
		}
		$this->overrideConfigValues( [ 'LayersPageDrawingNamespaces' => null, 'LayersSlidesEnable' => true,
			'RateLimits' => [] ] );
		$this->setUpMigration();
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $repo );
		$repos->method( 'findFile' )->willReturnCallback( static fn ( $title, $options = [] ) =>
			$repo->findFile( $title, $options ) );
		// Native Parsoid asks for a batch even when titles occur only once.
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
		MigrationState::markComplete( $this->getDb() );
		$this->migrationReady = true;
	}

	protected function tearDown(): void {
		if ( $this->migrationReady ) {
			MigrationState::clear( $this->getDb() );
		}
		parent::tearDown();
	}

	private function requirePdf(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'PDF fixture admission requires PDF Handler.' );
		}
	}

	private function editor(): User {
		$editor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers', 'createpage', 'createtalk' ] );
		return $editor;
	}

	private function file( string $label, string $asset ): File {
		$name = 'Layers-native-create-' . $label . '-' . wfRandomString( 8 ) . '.' .
			pathinfo( $asset, PATHINFO_EXTENSION );
		return $this->upload( $name, $asset );
	}

	private function embed( File $file, string $options = '' ): string {
		return '[[File:' . $file->getName() . '|thumb|100px' . $options . ']]';
	}

	private function saveSource( string $source ): RevisionRecord {
		$page = $this->getExistingTestPage( 'Layers native creation ' . wfRandomString( 8 ) );
		return $this->editPage( $page, $source, 'Synthetic native creation fixture', NS_MAIN, $this->actor )
			->getNewRevision();
	}

	private function render( RevisionRecord $revision, Authority $viewer ): ParserOutput {
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$output = $this->getServiceContainer()->getRevisionRenderer()
			->getRenderedRevision( $revision, $options, $viewer )->getRevisionParserOutput();
		$this->assertNotNull( $output->getExtensionData( 'core:parsoid-version' ) );
		$this->assertTrue( $output->getExtensionData( MediaPostProcessor::CACHE_KEY ) );
		return $output;
	}

	private function xpath( ParserOutput $parsed ): DOMXPath {
		$doc = new DOMDocument();
		$doc->loadHTML( $parsed->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		return new DOMXPath( $doc );
	}

	private function output( RevisionRecord $revision, ParserOutput $parsed, Authority $actor,
		array $query = []
	): array {
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$context = new RequestContext();
		$context->setTitle( $owner );
		$context->setAuthority( $actor );
		$context->setRequest( new FauxRequest( $query ) );
		$out = new OutputPage( $context );
		$out->setTitle( $owner );
		$out->setRevisionId( $revision->getId() );
		BoundSlideHooks::output( $out, $parsed, $this->pilot );
		return $out->getJsConfigVars();
	}

	private function snapshot( RevisionRecord $revision ): array {
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$latest = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle(
			$owner, 0, IDBAccessObject::READ_LATEST );
		$count = $this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )->from( 'revision' )
			->where( [ 'rev_page' => $revision->getPageId() ] )->caller( __METHOD__ )->fetchField();
		return [ $latest->getId(), (int)$count, $latest->getContent( SlotRecord::MAIN )->getText(),
			$latest->hasSlot( 'layers' ) ? $latest->getContent( 'layers' )->getText() : null ];
	}

	/** Export only the guarded native synthetic fixture for installed browser replay. */
	private function browserFixture( string $filename, RevisionRecord $revision, ParserOutput $parsed,
		array $controls, array $readerControls = [], array $files = []
	): void {
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( !$witness ) {
			return;
		}
		$assets = [];
		foreach ( $files as $file ) {
			$assets[$file->getName()] = $file->getMimeType() === 'application/pdf' ?
				'test-multipage.pdf' : 'test-image.png';
		}
		file_put_contents( dirname( $witness ) . '/' . $filename, json_encode( [
			'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
			'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
			'html' => $parsed->getContentHolderText(), 'controls' => $controls,
			'readerControls' => $readerControls, 'assets' => $assets,
		], JSON_THROW_ON_ERROR ) );
	}

	private function identity( RevisionRecord $revision, File $file, string $name, ?int $page = null ): string {
		return CreationOverlayControls::identity( $revision->getPageId(), $revision->getId(),
			$page === null ? 'image' : 'pdf', 'File:' . $file->getName(), $name, $page );
	}

	public function testScriptedNativeRenditionCreationRequiresExactVerifiedSource(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->assertNotSame( $editor->getId(), $reader->getId() );
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'scripted-image', 'test-standalone-image.png' );
		$pdf = $this->file( 'scripted-pdf', 'test-multipage.pdf' );
		$source = implode( "\n", [
			$this->embed( $image, '|First named image|layerset=Picture' ),
			$this->embed( $image, '|View-only repeat|layerset=Picture|noedit' ),
			$this->embed( $pdf, '|page=2|Guide page two|layerset=Guide' ),
			$this->embed( $pdf, '|page=1|Guide page one|layerset=Guide' ),
		] );
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		$parsed = $this->render( $revision, $editor );
		$hosts = $this->xpath( $parsed )->query( '//img' );
		$this->assertCount( 4, $hosts );
		$services = $this->getServiceContainer();
		$urls = $services->getUrlUtils();
		$expected = [
			[ $image, 1, 'Picture', false ], [ $image, 1, 'Picture', true ],
			[ $pdf, 2, 'Guide', false ], [ $pdf, 1, 'Guide', false ],
		];
		$witnesses = [];
		$actual = [];
		$identities = [];
		foreach ( $hosts as $i => $host ) {
			[ $file, $page, $label, $noEdit ] = $expected[$i];
			$script = $file->getRepo()->getThumbScriptUrl();
			$this->assertSame( '/layers-query-fixture/thumb.php', $script );
			$width = (int)$host->getAttribute( 'width' );
			$this->assertGreaterThan( 0, $width );
			$transform = $file->getHandler()->getScriptedTransform( $file,
				wfAppendQuery( $script, [ 'f' => $file->getName() ] ), [ 'width' => $width, 'page' => $page ] );
			$this->assertNotFalse( $transform );
			$expectedUrl = $urls->expand( $transform->getUrl(), PROTO_CURRENT );
			$nativeUrl = $urls->expand( $host->getAttribute( 'src' ), PROTO_CURRENT );
			$pdfPage = $file->getMimeType() === 'application/pdf' ? $page : null;
			$identity = $this->identity( $revision, $file, $label, $pdfPage );
			$identities[] = $identity;
			$actual[] = $host->getAttribute( 'data-layers-creation' );
			$witnesses[] = [ 'file' => $file->getName(), 'requestedPage' => $page, 'width' => $width,
				'expectedNativeUrl' => $expectedUrl, 'actualNativeUrl' => $nativeUrl,
				'admitted' => $host->hasAttribute( 'data-layers-creation' ),
				'expectedIdentity' => $identity, 'actualIdentity' => end( $actual ),
				'localRendition' => MediaSourceLookup::hasLocalRendition(
					$file, $host->getAttribute( 'src' ), (string)$width, $page ),
				'noEdit' => $host->hasAttribute( 'data-layers-noedit' ), 'expectedNoEdit' => $noEdit,
			];
		}
		$fixture = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $fixture ) {
			file_put_contents( dirname( $fixture ) . '/native-scripted-rendition-witness.json', json_encode( [
				'source' => $source, 'prefix' => $services->getParsoidSiteConfig()->relativeLinkPrefix(),
				'media' => $witnesses,
				'controls' => array_keys( $this->output( $revision, $parsed, $editor )[self::CONTROLS] ?? [] ),
				'mainUnchanged' => $before === $this->snapshot( $revision ),
			], JSON_THROW_ON_ERROR ) );
		}
		$this->assertSame( $before, $this->snapshot( $revision ) );
		foreach ( $witnesses as $witness ) {
			$this->assertSame( $witness['expectedNativeUrl'], $witness['actualNativeUrl'] );
			$this->assertTrue( $witness['localRendition'] );
		}
		$this->assertSame( $identities, $actual,
			'Authorized exact native scripted rendition must retain its creation control' );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_values( array_unique( $identities ) ), array_keys( $controls ) );
		foreach ( $hosts as $i => $host ) {
			$this->assertSame( $expected[$i][3], $host->hasAttribute( 'data-layers-noedit' ) );
		}
		foreach ( $controls as $control ) {
			$this->assertTrue( $control['exactSource'] );
			$this->assertArrayHasKey( 'editUrl', $control );
		}
		$readerControls = $this->output( $revision, $parsed, $reader )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $controls ), array_keys( $readerControls ) );
		foreach ( $readerControls as $control ) {
			$this->assertArrayNotHasKey( 'editUrl', $control );
		}
		$denied = $this->createMock( Authority::class );
		$denied->method( 'getUser' )->willReturn( $reader );
		$denied->method( 'definitelyCan' )->willReturn( false );
		$denied->method( 'authorizeRead' )->willReturn( false );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $denied ) );
		$pdfUrl = $witnesses[2]['actualNativeUrl'];
		$pdfWidth = (string)$witnesses[2]['width'];
		foreach ( [ $pdfUrl . '&other=1', $pdfUrl . '&width=100', str_replace( '/thumb.php?', '/other.php?', $pdfUrl ),
			preg_replace( '#^https?://[^/]+#', 'https://foreign.invalid', $pdfUrl ) ] as $wrongUrl ) {
			$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $wrongUrl, $pdfWidth, 2 ) );
		}
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $image, $pdfUrl, $pdfWidth, 2 ) );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $pdfUrl, $pdfWidth, 1 ) );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $pdfUrl, $pdfWidth, 0 ) );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $pdfUrl, $pdfWidth, 3 ) );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $pdfUrl, (string)( (int)$pdfWidth - 1 ), 2 ) );
		foreach ( [ null, '', '0', '-100', '100px', '99999999999999999999', (string)PHP_INT_MAX ] as $badWidth ) {
			$this->assertFalse( MediaSourceLookup::hasLocalRendition( $pdf, $pdfUrl, $badWidth, 2 ) );
		}
		$otherRepoFile = $this->createMock( File::class );
		$otherRepoFile->method( 'getRepo' )->willReturn( $this->createMock( \MediaWiki\FileRepo\FileRepo::class ) );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $otherRepoFile, $pdfUrl, $pdfWidth, 2 ) );

		// The script location does not authorize original bytes or carry a trusted upload version.
		// Existing private creation source and exact native first Save must still supply the pin.
		$imageReader = new PageMissingImageViewerReadService( $services, $this->pilot->getScope() );
		$pdfReader = new PageMissingPdfViewerReadService( $services, $this->pilot->getScope() );
		$imageQuery = $this->exactAssetQuery( $controls[$identities[0]]['preview']['imageUrl'], 'image' );
		$pdfQuery = $this->exactAssetQuery( $controls[$identities[2]]['preview']['viewer']['source']['url'], 'pdf' );
		foreach ( [ [ $imageReader, $imageQuery, 'image', 'test-standalone-image.png' ],
			[ $pdfReader, $pdfQuery, 'pdf', 'test-multipage.pdf' ] ] as [ $service, $query, $kind, $asset ] ) {
			$response = $this->exactCreationResponse( $service, $query, $kind, $reader );
			$this->assertSame( 200, $response->getStatusCode() );
			$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/' . $asset ),
				$response->getBody()->getContents() );
			$response->getBody()->close();
			$response = $this->exactCreationResponse( $service, $query, $kind, $denied );
			$this->assertSame( 404, $response->getStatusCode() );
			$response->getBody()->close();
		}
		parse_str( (string)parse_url( $controls[$identities[2]]['editUrl'], PHP_URL_QUERY ), $selection );
		$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $selection['sourcekey'] );
		$entry = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
			(int)$selection['start'], $selection['expected'], $editor, $selection['sourcekey'] );
		$surface = $entry['pageOwned']['newSurface'];
		$this->assertSame( $pdf->getSha1(), $surface['source']['sha1'] );
		$this->assertSame( 2, $surface['source']['page'] );
		$surface['layers'][] = [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1,
			'text' => 'Private scripted archive' ];
		$savedId = $this->publishExactCreation( $revision, $selection, [ $surface ], $editor );
		$saved = $services->getRevisionLookup()->getRevisionById( $savedId, IDBAccessObject::READ_LATEST );
		$this->assertSame( $revision->getId(), $saved->getParentId() );
		$this->assertSame( $source, $this->snapshot( $saved )[2] );
		$binding = 'v1:' . $saved->getPageId() . ':' . $surface['id'];
		$savedHtml = $this->render( $saved, $reader )->getContentHolderText();
		$this->assertStringContainsString( 'data-layers-binding="' . $binding . '"', $savedHtml );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $editor ) );
		$this->assertStringNotContainsString( 'data-layers-creation=',
			$this->render( $revision, $reader )->getContentHolderText() );

		// A replacement with one PDF page leaves the exact earlier page readable only through its authorized archive.
		$currentFile = $this->upload( $pdf->getName(), 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertFixtureReplacement( $pdf->getName(), '20260907120000' );
		$this->assertSame( 1, $currentFile->pageCount() );
		$archived = $this->render( $saved, $reader )->getContentHolderText();
		$this->assertStringContainsString( 'data-layers-binding="' . $binding . '"', $archived );
		$this->assertStringContainsString( 'data-layers-archive-source="1"', $archived );
		$this->assertStringNotContainsString( $surface['source']['sha1'], $archived );
		$this->assertStringNotContainsString( 'Private scripted archive', $archived );
		$readerService = TestingAccessWrapper::newFromObject( $this->pilot )->reader;
		$owner = Title::newFromPageIdentity( $saved->getPage() );
		$bundle = $readerService->readBoundSurfaces( $owner, $savedId, [ $binding ], $reader, true )[$binding];
		$expectedPin = $surface['source'];
		$readPin = $bundle['surface']['source'];
		ksort( $expectedPin );
		ksort( $readPin );
		$this->assertSame( $expectedPin, $readPin );
		$this->assertTrue( $bundle['source']['archived'] );
		$this->assertTrue( $bundle['source']['exactVersion'] );
		$this->assertSame( [], $readerService->readBoundSurfaces( $owner, $savedId, [ $binding ], $denied, true ) );
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $pdf->getName(), 'oi_timestamp' => $surface['source']['timestamp'] ] )
			->caller( __METHOD__ )->execute();
		$currentFile->purgeCache();
		$this->assertSame( [], $readerService->readBoundSurfaces( $owner, $savedId, [ $binding ], $reader, true ) );
		$this->assertStringNotContainsString( 'data-layers-binding="' . $binding . '"',
			$this->render( $saved, $reader )->getContentHolderText() );
		$this->assertSame( $source, $this->snapshot( $saved )[2] );
		$savedPin = $this->surfaces( $saved )[0]['source'];
		ksort( $savedPin );
		$this->assertSame( $expectedPin, $savedPin );
	}

	public function testScriptedNativeRenditionRequiresConfiguredLocalScript(): void {
		$image = $this->file( 'ordinary-native-image', 'test-standalone-image.png' );
		$this->assertFalse( (bool)$image->getRepo()->getThumbScriptUrl() );
		$url = wfAppendQuery( '/layers-query-fixture/thumb.php', [ 'f' => $image->getName(), 'width' => 100 ] );
		$this->assertFalse( MediaSourceLookup::hasLocalRendition( $image, $url, '100' ) );
		$this->assertTrue( MediaSourceLookup::hasLocalRendition( $image, $image->getUrl() ) );
		$thumb = $image->getThumbUrl( '100px-' . $image->getName() );
		$this->assertTrue( MediaSourceLookup::hasLocalRendition( $image, $thumb ) );
	}

	public function testDirectCreationControlsRequireExactCurrentOwnerSourceAndRights(): void {
		$this->assertDirectCreationControlsRequireExactCurrentOwnerSourceAndRights();
	}

	public function testQueryFormDirectCreationControlsRequireExactCurrentOwnerSourceAndRights(): void {
		$this->assertDirectCreationControlsRequireExactCurrentOwnerSourceAndRights();
	}

	private function assertDirectCreationControlsRequireExactCurrentOwnerSourceAndRights(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'named', 'test-image.png' );
		$defaultImage = $this->file( 'default', 'test-image.png' );
		$pdf = $this->file( 'guide', 'test-multipage.pdf' );
		$defaultPdf = $this->file( 'default-guide', 'test-multipage.pdf' );
		$plain = $this->file( 'plain', 'test-image.png' );
		$ambiguous = $this->file( 'repeated', 'test-image.png' );
		$invalidPdf = $this->file( 'invalid-page', 'test-multipage.pdf' );
		$source = implode( "\n", [
			$this->embed( $image, '|alt=Accessible native image|link=Native target|Named caption|layerset=001' ),
			$this->embed( $defaultImage, '|Default image caption|layerset=on|noedit' ),
			$this->embed( $pdf, '|page=2|Guide caption|link=|layerset=Guide' ),
			$this->embed( $defaultPdf, '|page=1|Default PDF caption|layerset=on|noedit' ),
			$this->embed( $plain ), $this->embed( $plain, '|layerset=' ), $this->embed( $plain, '|layerset=off' ),
			$this->embed( $ambiguous, '|layerset=First missing set|layerset=Conflicting set' ),
			$this->embed( $ambiguous, '|layerset=off' ),
			$this->embed( $invalidPdf, '|page=20|layerset=Missing page' ),
		] );
		$revision = $this->saveSource( $source );
		$expected = [
			$this->identity( $revision, $image, '001' ) => [ '001', $image, false, null ],
			$this->identity( $revision, $defaultImage, 'Default' ) => [ 'Default', $defaultImage, true, null ],
			$this->identity( $revision, $pdf, 'Guide', 2 ) => [ 'Guide', $pdf, false, 2 ],
			$this->identity( $revision, $defaultPdf, 'Default', 1 ) => [ 'Default', $defaultPdf, true, 1 ],
		];
		$before = $this->snapshot( $revision );
		$parsed = $this->render( $revision, $reader );
		$html = $parsed->getContentHolderText();
		$hosts = $this->xpath( $parsed )->query( '//img[@data-layers-creation]' );
		$this->assertCount( 4, $hosts );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $entries ) );
		foreach ( $hosts as $host ) {
			$identity = $host->getAttribute( 'data-layers-creation' );
			[ $label, $file, $noEdit, $page ] = $expected[$identity];
			$entry = $entries[$identity];
			$this->assertSame( $label, $entry['label'] );
			$this->assertSame( 'File:' . $file->getName(), $entry['fileTitle'] );
			$this->assertSame( $page, $entry['page'] ?? null );
			$this->assertSame( $noEdit, $host->hasAttribute( 'data-layers-noedit' ) );
			$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $entry['nativeSourceWitness'] );
			$this->assertStringNotContainsString( $entry['nativeSourceWitness'], $html );
			$this->assertStringNotContainsString( $file->getSha1(), $html );
		}
		$this->assertStringContainsString( 'Accessible native image', $html );
		$this->assertStringContainsString( 'Native_target', $html );
		$this->assertStringContainsString( 'Guide caption', $html );
		$this->assertStringNotContainsString( 'data-layers-binding=', $html );
		$this->assertStringNotContainsString( 'data-layer-data=', $html );
		$this->assertStringNotContainsString( 'EditLayersPage', $html );
		$serialized = json_encode( $parsed->toJsonArray(), JSON_THROW_ON_ERROR );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $controls ) );
		foreach ( $controls as $identity => $control ) {
			[ $label, , $noEdit, $page ] = $expected[$identity];
			$this->assertSame( $label, $control['label'] );
			$this->assertSame( [], $control['preview']['layers'] );
			$this->assertSame( !$noEdit, isset( $control['editUrl'] ) );
			$this->assertArrayNotHasKey( 'nativeSourceWitness', $control );
			if ( $page !== null ) {
				$this->assertSame( $page, $control['preview']['viewer']['initialPage'] );
				$this->assertSame( 2, $control['preview']['viewer']['pageCount'] );
			}
		}
		$readerControls = $this->output( $revision, $parsed, $reader )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $controls ), array_keys( $readerControls ) );
		foreach ( $readerControls as $control ) {
			$this->assertArrayNotHasKey( 'editUrl', $control );
		}
		$denied = $this->createMock( Authority::class );
		$denied->method( 'getUser' )->willReturn( $reader );
		$denied->method( 'definitelyCan' )->willReturn( false );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $denied ) );
		foreach ( [ [ 'oldid' => (string)$revision->getId() ], [ 'diff' => 'prev' ],
			[ 'action' => 'edit' ] ] as $query ) {
			$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $editor, $query ) );
		}
		$foreign = $this->saveSource( 'Foreign synthetic owner' );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $foreign, $parsed, $editor ) );
		$this->assertSame( $serialized, json_encode( $parsed->toJsonArray(), JSON_THROW_ON_ERROR ) );
		$this->assertSame( $before, $this->snapshot( $revision ) );
		$this->browserFixture( 'parsoid-creation-browser.json', $revision, $parsed, $controls, $readerControls,
			[ $image, $defaultImage, $pdf, $defaultPdf, $plain, $ambiguous, $invalidPdf ] );

		// Verify the actual editor route carries the source selected in the native DOM.
		$imageKey = $this->identity( $revision, $image, '001' );
		parse_str( parse_url( $controls[$imageKey]['editUrl'], PHP_URL_QUERY ), $imageEdit );
		$this->assertSame( (string)$revision->getPageId(), $imageEdit['pageid'] );
		$this->assertSame( (string)$revision->getId(), $imageEdit['revid'] );
		$this->assertStringContainsString( 'layerset=001', $imageEdit['expected'] );
		$init = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
			(int)$imageEdit['start'], $imageEdit['expected'], $editor );
		$this->assertSame( $image->getSha1(), $init['pageOwned']['newSurface']['source']['sha1'] );
		// Cached native creation metadata for the former upload must not authorize the new one.
		$this->upload( $image->getName(), 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
		$staleControls = $this->output( $revision, $parsed, $editor )[self::CONTROLS] ?? [];
		$this->assertArrayNotHasKey( $imageKey, $staleControls );
		$this->assertSame( $before, $this->snapshot( $revision ) );

		$pdfKey = $this->identity( $revision, $pdf, 'Guide', 2 );
		parse_str( parse_url( $controls[$pdfKey]['editUrl'], PHP_URL_QUERY ), $pdfEdit );
		$this->assertStringContainsString( '|page=2|', $pdfEdit['expected'] );
		$first = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
			(int)$pdfEdit['start'], $pdfEdit['expected'], $editor )['pageOwned']['newSurface'];
		$second = $this->pilot->prepareMissingPdfEditor( $revision->getPageId(), $revision->getId(),
			(int)$pdfEdit['start'], $pdfEdit['expected'], 1, $editor )['context']['surface'];
		$this->assertSame( [ 2, 1 ], [ $first['source']['page'], $second['source']['page'] ] );
		foreach ( [ $first, $second ] as $surface ) {
			$this->assertSame( $pdf->getSha1(), $surface['source']['sha1'] );
			$this->assertSame( 'Guide', $surface['label'] );
		}
		$this->assertSame( $before, $this->snapshot( $revision ) );
		$first['layers'][] = [ 'id' => 'step', 'type' => 'text', 'x' => 4, 'y' => 5, 'text' => 'Page two' ];
		$second['layers'][] = [ 'id' => 'step', 'type' => 'text', 'x' => 4, 'y' => 5, 'text' => 'Page one' ];
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$id = $publisher->publish( $title, $editor, $revision->getId(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $first, $second ] ], JSON_THROW_ON_ERROR ),
			'Synthetic native whole-PDF first Save' );
		$saved = $this->getServiceContainer()->getRevisionLookup()->getRevisionById(
			$id, IDBAccessObject::READ_LATEST );
		$this->assertSame( $revision->getId(), $saved->getParentId() );
		$after = $this->snapshot( $saved );
		$this->assertSame( $before[1] + 1, $after[1] );
		$this->assertSame( $before[2], $after[2] );
		$this->assertEqualsCanonicalizing( [ 1, 2 ], array_map( static fn ( $surface ) => $surface['source']['page'],
			$this->surfaces( $saved ) ) );
		$reopened = $this->render( $saved, $reader );
		$this->assertStringContainsString( 'data-layers-binding="v1:' . $saved->getPageId() . ':' . $first['id'] . '"',
			$reopened->getContentHolderText() );
		$this->assertArrayNotHasKey( $this->identity( $saved, $pdf, 'Guide', 2 ),
			$reopened->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [] );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $editor ) );
		$this->assertStringNotContainsString( 'data-layers-creation=',
			$this->render( $revision, $reader )->getContentHolderText() );
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$options->setIsPreview( true );
		$draft = $this->getServiceContainer()->getContentRenderer()->getParserOutput(
			new WikitextContent( $source ), $title, null, $options );
		$this->assertStringNotContainsString( 'data-layers-creation=', $draft->getContentHolderText() );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $saved, $draft, $editor ) );
	}

	public function testRepeatedDirectCreationUsesPrivateExactMediaAndEditorSource(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'repeat-image', 'test-image.png' );
		$pdf = $this->file( 'repeat-pdf', 'test-multipage.pdf' );
		$source = "Préface π\n" . implode( "\n", [
			$this->embed( $image, '|alt=First repeated image|link=Native target|layerset=Alpha|First caption' ),
			$this->embed( $image, '|layerset=Beta|noedit|Second caption' ),
			$this->embed( $image, '|layerset=Alpha|noedit|View only caption' ),
			$this->embed( $image, '|Plain backup image' ),
			$this->embed( $pdf, '|page=2|layerset=Guide|Page two caption' ),
			$this->embed( $pdf, '|page=1|layerset=Guide|noedit|Page one caption' ),
			$this->embed( $pdf, '|Plain backup PDF' ),
		] );
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		$parsed = $this->render( $revision, $reader );
		$alpha = $this->identity( $revision, $image, 'Alpha' );
		$beta = $this->identity( $revision, $image, 'Beta' );
		$pageOne = $this->identity( $revision, $pdf, 'Guide', 1 );
		$pageTwo = $this->identity( $revision, $pdf, 'Guide', 2 );
		$expected = [ $alpha => [ false, true ], $beta => [ true ], $pageOne => [ true ], $pageTwo => [ false ] ];
		$hosts = $this->xpath( $parsed )->query( '//img[@data-layers-exact-creation="1"]' );
		$this->assertCount( 5, $hosts );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $entries ) );
		$occurrences = [];
		foreach ( $hosts as $host ) {
			$key = $host->getAttribute( 'data-layers-creation' );
			$occurrences[$key][] = $host->hasAttribute( 'data-layers-noedit' );
			$this->assertTrue( $entries[$key]['nativeExactSource'] );
			$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $entries[$key]['nativeSourceWitness'] );
			$this->assertSame( substr( $source, $entries[$key]['selection']['start'],
				strlen( $entries[$key]['selection']['expected'] ) ), $entries[$key]['selection']['expected'] );
		}
		$this->assertEquals( $expected, $occurrences );
		$this->assertStringContainsString( 'First repeated image', $parsed->getContentHolderText() );
		$this->assertStringContainsString( 'Native_target', $parsed->getContentHolderText() );
		$this->assertStringContainsString( 'Plain backup PDF', $parsed->getContentHolderText() );
		$this->assertStringNotContainsString( '/layers/v0/image/creation', $parsed->getContentHolderText() );
		$this->assertStringNotContainsString( '/layers/v0/pdf/creation', $parsed->getContentHolderText() );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$readerControls = $this->output( $revision, $parsed, $reader )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $controls ) );
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $readerControls ) );
		foreach ( $controls as $key => $control ) {
			$this->assertTrue( $control['exactSource'] );
			$this->assertSame( [], $control['preview']['layers'] );
			$this->assertSame( in_array( false, $expected[$key], true ), isset( $control['editUrl'] ) );
			$this->assertArrayNotHasKey( 'editUrl', $readerControls[$key] );
			$this->assertArrayNotHasKey( 'nativeSourceWitness', $control );
		}
		$this->browserFixture( 'parsoid-repeated-creation-browser.json', $revision, $parsed, $controls,
			$readerControls, [ $image, $pdf ] );

		$services = $this->getServiceContainer();
		$direct = new DirectCreationCandidates( $services );
		$selection = $entries[$alpha]['selection'];
		$this->assertSame( 'File:' . $image->getName(), $direct->find( $revision,
			$revision->getContent( SlotRecord::MAIN ), $selection['start'], $selection['expected'] )['target'] );
		$this->assertNull( $direct->find( $revision, new WikitextContent( $source . ' changed' ),
			$selection['start'], $selection['expected'] ) );
		$other = $this->saveSource( $source );
		$this->assertNull( $direct->find( $other, $other->getContent( SlotRecord::MAIN ),
			$selection['start'], $selection['expected'] ) );
		$imageReader = new PageMissingImageViewerReadService( $services, $this->pilot->getScope() );
		$pdfReader = new PageMissingPdfViewerReadService( $services, $this->pilot->getScope() );
		$imageQuery = $this->exactAssetQuery( $controls[$alpha]['preview']['imageUrl'], 'image' );
		$pdfQuery = $this->exactAssetQuery( $controls[$pageTwo]['preview']['viewer']['source']['url'], 'pdf' );
		$this->assertSame( 2, $controls[$pageTwo]['preview']['viewer']['initialPage'] );
		$this->assertSame( 1, $controls[$pageOne]['preview']['viewer']['initialPage'] );
		foreach ( [ [ $imageReader, $imageQuery, 'image', 'image/png', 'test-image.png' ],
			[ $pdfReader, $pdfQuery, 'pdf', 'application/pdf', 'test-multipage.pdf' ] ] as $case ) {
			[ $service, $query, $kind, $mime, $asset ] = $case;
			$response = $this->exactCreationResponse( $service, $query, $kind, $reader );
			$this->assertSame( 200, $response->getStatusCode() );
			$this->assertSame( $mime, $response->getHeaderLine( 'Content-Type' ) );
			$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/' . $asset ),
				$response->getBody()->getContents() );
			$response->getBody()->close();
		}
		$denied = $this->createMock( Authority::class );
		$denied->method( 'getUser' )->willReturn( $reader );
		$denied->method( 'authorizeRead' )->willReturn( false );
		$response = $this->exactCreationResponse( $imageReader, $imageQuery, 'image', $denied );
		$this->assertSame( 404, $response->getStatusCode() );
		$response->getBody()->close();
		parse_str( parse_url( $controls[$alpha]['editUrl'], PHP_URL_QUERY ), $imageEdit );
		parse_str( parse_url( $controls[$pageTwo]['editUrl'], PHP_URL_QUERY ), $pdfEdit );
		$drafts = [];
		foreach ( [ [ $imageEdit, $image, 1 ], [ $pdfEdit, $pdf, 2 ] ] as [ $selection, $file, $page ] ) {
			$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $selection['sourcekey'] );
			$init = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
				(int)$selection['start'], $selection['expected'], $editor, $selection['sourcekey'] );
			$this->assertSame( $file->getSha1(), $init['pageOwned']['newSurface']['source']['sha1'] );
			$this->assertSame( $page, $init['pageOwned']['newSurface']['source']['page'] );
			$this->assertSame( $selection['sourcekey'], $init['pageOwned']['creationSourceKey'] );
			$draft = $init['pageOwned']['newSurface'];
			$draft['layers'][] = [ 'id' => 'draft', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Draft' ];
			$drafts[$draft['kind']] = $draft;
		}
		$this->assertSame( $before, $this->snapshot( $revision ) );

		$this->upload( $image->getName(), 'test-image-replacement.png', '20260907120000' );
		$this->upload( $pdf->getName(), 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
		$this->assertFixtureReplacement( $pdf->getName(), '20260907120000' );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $editor ) );
		foreach ( [ [ $imageReader, $imageQuery, 'image', $imageEdit ], [ $pdfReader, $pdfQuery, 'pdf', $pdfEdit ] ]
			as [ $service, $query, $kind, $selection ] ) {
			$response = $this->exactCreationResponse( $service, $query, $kind, $reader );
			$this->assertSame( 404, $response->getStatusCode() );
			$response->getBody()->close();
			try {
				$this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
					(int)$selection['start'], $selection['expected'], $editor, $selection['sourcekey'] );
				$this->fail( 'A previously authorized repeated editor selected a replacement upload.' );
			} catch ( \DomainException $error ) {
				$this->assertSame( 'layers-editor-unavailable', $error->getMessage() );
			}
			$this->assertExactPublicationConflict( $revision, $selection, [ $drafts[$kind] ], $editor );
		}
		$this->assertSame( $before, $this->snapshot( $revision ) );
	}

	public function testRepeatedDirectFirstSaveRechecksSourceBeforeNativeCommit(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$image = $this->file( 'save-repeated-image', 'test-image.png' );
		$pdf = $this->file( 'save-repeated-pdf', 'test-multipage.pdf' );
		$source = implode( "\n", [
			$this->embed( $image, '|layerset=Save image' ), $this->embed( $image, '|Backup' ),
			$this->embed( $pdf, '|page=2|layerset=Save PDF' ), $this->embed( $pdf, '|page=1|layerset=Save PDF' ),
		] );
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		$imageKey = $this->identity( $revision, $image, 'Save image' );
		$controls = $this->output( $revision, $this->render( $revision, $editor ), $editor )[self::CONTROLS];
		parse_str( parse_url( $controls[$imageKey]['editUrl'], PHP_URL_QUERY ), $edit );
		$surface = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
			(int)$edit['start'], $edit['expected'], $editor, $edit['sourcekey'] )['pageOwned']['newSurface'];
		$surface['layers'][] = [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Save witness' ];
		$entered = false;
		$services = $this->getServiceContainer();
		$repo = $services->getRepoGroup()->getLocalRepo();
		$replace = function () use ( &$entered, $image, $repo, $surface ): void {
			$entered = true;
			$this->upload( $image->getName(), 'test-image-replacement.png', '20260907120000' );
			// The isolated upload is intentionally inside the PHPUnit transaction. Expire
			// its one fixture cache entry as a real independent upload commit would do.
			$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
			$fresh = $repo->findFile( $image->getTitle(), [ 'latest' => true, 'ignoreRedirect' => true ] );
			$this->assertSame( '20260907120000', $fresh->getTimestamp() );
			$this->assertNotSame( $surface['source']['sha1'], $fresh->getSha1() );
		};
		$writer = new class ( $replace ) extends PageRevisionWriter {
			public function __construct( private \Closure $replace ) {
			}

			public function save( PageUpdater $updater, int $baseRevisionId, Content $layersContent,
				CommentStoreComment $summary, ?Content $mainContent = null, ?callable $saveInScope = null
			): RevisionRecord {
				return parent::save( $updater, $baseRevisionId, $layersContent, $summary, $mainContent,
					function ( PreparedUpdate $prepared, callable $commit ) use ( $saveInScope ) {
						( $this->replace )();
						return $saveInScope( $prepared, $commit );
					} );
			}
		};
		$native = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$publisher = new PagePublicationService( $services->getWikiPageFactory(),
			new PageHistoryAccess( $services->getRevisionLookup(), true ),
			new SourceVersionResolver( $repo, $services->getTitleFactory() ), $writer, $native->getAdmissionContext() );
		// Reupload after real native preparation, leaving the former source readable in history.
		try {
			$this->publishExactCreation( $revision, $edit, [ $surface ], $editor, $publisher );
			$this->assertTrue( $entered, 'Reach the native pre-commit source check' );
			$this->fail( 'A prepared exact first Save accepted a newly replaced upload.' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( $entered, 'Reupload must happen after native preparation' );
			$this->assertTrue( ApiTestCase::apiExceptionHasCode( $error, 'layers-edit-conflict' ),
				$error->getMessage() );
		}
		$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
		$this->assertSame( $before, $this->snapshot( $revision ) );

		$freshControls = $this->output( $revision, $this->render( $revision, $editor ), $editor )[self::CONTROLS];
		parse_str( parse_url( $freshControls[$imageKey]['editUrl'], PHP_URL_QUERY ), $freshEdit );
		$this->assertNotSame( $edit['sourcekey'], $freshEdit['sourcekey'] );
		$freshSurface = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
			(int)$freshEdit['start'], $freshEdit['expected'], $editor,
			$freshEdit['sourcekey'] )['pageOwned']['newSurface'];
		$freshSurface['layers'][] = [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Saved image' ];
		$imageSaved = $this->publishExactCreation( $revision, $freshEdit, [ $freshSurface ], $editor );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$imageRevision = $lookup->getRevisionById( $imageSaved, IDBAccessObject::READ_LATEST );
		$this->assertSame( $revision->getId(), $imageRevision->getParentId() );
		$this->assertSame( $source, $this->snapshot( $imageRevision )[2] );
		$reopened = $this->render( $imageRevision, $editor );
		$this->assertStringContainsString( 'data-layers-binding="v1:' . $revision->getPageId() . ':' .
			$freshSurface['id'] . '"', $reopened->getContentHolderText() );
		$controls = $this->output( $imageRevision, $reopened, $editor )[self::CONTROLS];
		$this->assertArrayNotHasKey( $this->identity( $imageRevision, $image, 'Save image' ), $controls );
		$pdfKey = $this->identity( $imageRevision, $pdf, 'Save PDF', 2 );
		parse_str( parse_url( $controls[$pdfKey]['editUrl'], PHP_URL_QUERY ), $pdfEdit );
		$pageTwo = $this->pilot->prepareBoundEditorEntry( $imageRevision->getPageId(), $imageRevision->getId(),
			(int)$pdfEdit['start'], $pdfEdit['expected'], $editor, $pdfEdit['sourcekey'] )['pageOwned']['newSurface'];
		$pageOne = $this->pilot->prepareMissingPdfEditor( $imageRevision->getPageId(), $imageRevision->getId(),
			(int)$pdfEdit['start'], $pdfEdit['expected'], 1, $editor )['context']['surface'];
		$this->assertSame( 2, $pageTwo['source']['page'] );
		$pageOne['layers'][] = [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Saved PDF' ];
		$members = $this->surfaces( $imageRevision );
		// Existing whole-PDF first Save can omit the empty page on which the editor opened.
		$members[] = $pageOne;
		$pdfSaved = $this->publishExactCreation( $imageRevision, $pdfEdit, $members, $editor );
		$pdfRevision = $lookup->getRevisionById( $pdfSaved, IDBAccessObject::READ_LATEST );
		$this->assertSame( $imageSaved, $pdfRevision->getParentId() );
		$this->assertSame( $source, $this->snapshot( $pdfRevision )[2] );
		$this->assertSame( $before[1] + 2, $this->snapshot( $pdfRevision )[1] );
		$pdfMembers = array_values( array_filter( $this->surfaces( $pdfRevision ),
			static fn ( array $surface ): bool => $surface['kind'] === 'pdf' ) );
		$this->assertSame( [ 1 ], array_column( array_column( $pdfMembers, 'source' ), 'page' ) );
		foreach ( $pdfMembers as $member ) {
			$this->assertSame( $pdf->getSha1(), $member['source']['sha1'] );
		}
		$this->assertStringNotContainsString( 'data-layers-exact-creation=',
			$this->render( $pdfRevision, $editor )->getContentHolderText() );
	}

	private function publishExactCreation( RevisionRecord $base, array $selection, array $surfaces, User $editor,
		?PagePublicationService $publisher = null
	): int {
		$services = $this->getServiceContainer();
		$publisher ??= TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$title = Title::newFromPageIdentity( $base->getPage() );
		$context = new RequestContext();
		$context->setTitle( $title );
		$context->setUser( $editor );
		$context->setRequest( new FauxRequest( [
			'action' => 'layerspublish', 'token' => $editor->getEditToken(),
			'owner' => $title->getPrefixedText(), 'pageid' => $base->getPageId(),
			'baserevid' => $base->getId(), 'creationstart' => (int)$selection['start'],
			'creationexpected' => $selection['expected'], 'creationsourcekey' => $selection['sourcekey'],
			'data' => json_encode( [ 'schemaVersion' => 1, 'surfaces' => $surfaces ], JSON_THROW_ON_ERROR )
		], true ) );
		$api = new ApiMain( $context, true );
		( new ApiLayersPublish( $api, 'layerspublish', $publisher, $services->getTitleFactory(),
			$this->pilot->getScope(), null, $this->pilot ) )->execute();
		return $api->getResult()->getResultData( [ 'layerspublish', 'revid' ] );
	}

	private function assertExactPublicationConflict( RevisionRecord $base, array $selection,
		array $surfaces, User $editor
	): void {
		try {
			$this->publishExactCreation( $base, $selection, $surfaces, $editor );
			$this->fail( 'An exact first Save published after its selected source changed.' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( ApiTestCase::apiExceptionHasCode( $error, 'layers-edit-conflict' ),
				$error->getMessage() );
		}
	}

	private function exactAssetQuery( string $url, string $kind ): array {
		$this->assertStringEndsWith( '/layers/v0/' . $kind . '/creation', parse_url( $url, PHP_URL_PATH ) );
		parse_str( parse_url( $url, PHP_URL_QUERY ), $query );
		$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $query['sourcekey'] );
		$this->assertEqualsCanonicalizing( [ 'pageid', 'revid', 'start', 'sourcekey' ], array_keys( $query ) );
		return $query;
	}

	private function exactCreationResponse( PageMissingMediaViewerReadService $service, array $query, string $kind,
		Authority $authority
	): ResponseInterface {
		$services = $this->getServiceContainer();
		$limiter = $this->createMock( RateLimiter::class );
		$limiter->method( 'checkRateLimit' )->willReturn( true );
		$handler = new CreationPdfHandler( $service, $services->getUserFactory(), $limiter );
		$handler->initContext( $this->createMock( Module::class ), '/layers/v0/' . $kind . '/creation', [] );
		RestHandlerTestInitialization::forRequest( $handler, $services, $authority,
			$this->createMock( Session::class ), new RequestData( [ 'method' => 'GET', 'queryParams' => $query ] ) );
		$response = $handler->execute();
		$handler->applyCacheControl( $response );
		foreach ( PinnedPdfResponseHeaders::HEADERS as $header => $value ) {
			$this->assertSame( $value, $response->getHeaderLine( $header ) );
		}
		return $response;
	}

	private function pinnedSurface( File $file, string $id, string $label, ?int $page = null ): array {
		$number = $page ?? 1;
		return [
			'id' => $id, 'label' => $label, 'kind' => $page === null ? 'image' : 'pdf',
			'canvas' => [ 'width' => $file->getWidth( $number ), 'height' => $file->getHeight( $number ),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Saved synthetic layer' ] ],
			'source' => [ 'fileTitle' => 'File:' . $file->getName(), 'repository' => 'local', 'page' => $number,
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1() ],
		];
	}

	public function testUnavailableExistingSetNeverBecomesCreationAndSavedPdfEmptyPageKeepsAnchor(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$image = $this->file( 'retained', 'test-image.png' );
		$pdf = $this->file( 'empty-member', 'test-multipage.pdf' );
		$source = $this->embed( $image, '|layerset=Saved marks' ) . "\n" .
			$this->embed( $pdf, '|page=1|layerset=Manual' );
		$revision = $this->saveSource( $source );
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$id = $publisher->publish( $title, $editor, $revision->getId(), json_encode( [ 'schemaVersion' => 1,
			'surfaces' => [ $this->pinnedSurface( $image, 'saved-image', 'Saved marks' ),
				$this->pinnedSurface( $pdf, 'saved-pdf', 'Manual', 2 ) ] ], JSON_THROW_ON_ERROR ), 'Seed saved sets' );
		$saved = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$timestamp = $image->getTimestamp();
		$this->upload( $image->getName(), 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
		// Isolated retained upload so the saved pin genuinely cannot be admitted.
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $image->getName(), 'oi_timestamp' => $timestamp ] )
			->caller( __METHOD__ )->execute();
		$image->purgeCache();
		$this->assertSame( File::DELETED_FILE, (int)$this->getDb()->newSelectQueryBuilder()->select( 'oi_deleted' )
			->from( 'oldimage' )->where( [ 'oi_name' => $image->getName(), 'oi_timestamp' => $timestamp ] )
			->caller( __METHOD__ )->fetchField() );
		$before = $this->snapshot( $saved );
		$parsed = $this->render( $saved, $editor );
		$this->assertStringNotContainsString( 'data-layers-creation=', $parsed->getContentHolderText() );
		$anchors = $this->xpath( $parsed )->query( '//img[@data-layers-pdf-anchor]' );
		$this->assertCount( 1, $anchors );
		$this->assertSame( 'v1:' . $saved->getPageId() . ':saved-pdf',
			$anchors[0]->getAttribute( 'data-layers-pdf-anchor' ) );
		$this->assertSame( '1', $anchors[0]->getAttribute( 'data-layers-pdf-page' ) );
		$this->assertSame( (string)$id, $anchors[0]->getAttribute( 'data-layers-pdf-revision' ) );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $saved, $parsed, $editor ) );
		$this->assertSame( $before, $this->snapshot( $saved ) );
	}

	public function testLiteralAndTemplateSlidesRetainCurrentCreationAndViewOnlyBehavior(): void {
		$editor = $this->editor();
		$template = 'Native slide creation ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template,
			"{{#Slide:Layout|layerset=Review|canvas=420x230|background=#abcdef}}\n" .
			"{{#Slide:Layout|layerset=Review|canvas=420x230|background=#abcdef|noedit}}\n" .
			"{{#Slide:Viewer|layerset=Viewer|canvas=410x210|noedit}}\n" .
			"{{#Slide:Blank|layerset= |canvas=400x200}}\n{{#Slide:Off|layerset=off}}\n{{#Slide:Omitted}}" );
		$source = "{{#Slide:Literal|canvas=360x220|background=#f3f8fa}}\n{{" . $template . '}}';
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		$parsed = $this->render( $revision, $editor );
		$hosts = $this->xpath( $parsed )->query( '//*[@data-layers-creation]' );
		$this->assertCount( 4, $hosts );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertEqualsCanonicalizing( [ 'Literal', 'Review', 'Viewer' ], array_column( $entries, 'label' ) );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $entries ), array_keys( $controls ) );
		$occurrences = $identities = [];
		foreach ( $hosts as $host ) {
			$key = $host->getAttribute( 'data-layers-creation' );
			$control = $controls[$key];
			$this->assertSame( 'slide', $control['kind'] );
			$this->assertSame( [], $control['preview']['layers'] );
			$occurrences[$control['label']][] = $host->hasAttribute( 'data-layers-noedit' );
			$identities[$control['label']][] = $key;
			$this->assertSame( $control['label'] !== 'Viewer', isset( $control['editUrl'] ) );
			if ( $control['label'] === 'Review' ) {
				$this->assertSame( 420, $control['preview']['baseWidth'] );
				$this->assertSame( 230, $control['preview']['baseHeight'] );
				$this->assertSame( '#abcdef', $control['preview']['backgroundColor'] );
				parse_str( parse_url( $control['editUrl'], PHP_URL_QUERY ), $query );
				$this->assertStringStartsWith( CreationOverlayControls::TEMPLATE_SELECTION, $query['expected'] );
				$init = $this->pilot->prepareBoundEditorEntry( $revision->getPageId(), $revision->getId(),
					(int)$query['start'], $query['expected'], $editor )['pageOwned']['newSurface'];
				$this->assertSame( 'Review', $init['label'] );
				$this->assertSame( 420, $init['canvas']['width'] );
			}
		}
		$this->assertSame( [ 'Literal' => [ false ], 'Review' => [ false, true ], 'Viewer' => [ true ] ],
			$occurrences );
		$this->assertSame( $identities['Review'][0], $identities['Review'][1] );
		$this->assertSame( $before, $this->snapshot( $revision ) );
		$this->browserFixture( 'parsoid-slide-creation-browser.json', $revision, $parsed, $controls );
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$options->setIsPreview( true );
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$draft = $this->getServiceContainer()->getContentRenderer()->getParserOutput(
			new WikitextContent( $source ), $title, null, $options );
		$this->assertStringNotContainsString( 'data-layers-creation=', $draft->getContentHolderText() );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $draft, $editor ) );
	}
}
