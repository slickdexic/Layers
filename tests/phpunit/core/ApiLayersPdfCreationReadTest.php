<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiFormatJson;
use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Api\ApiLayersPdfCreationRead;
use MediaWiki\Extension\Layers\Hooks\PageOwnedPilotRegistration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfEditorReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PinnedPdfSource;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\Extension\Layers\SpecialPages\SpecialEditLayersPage;
use MediaWiki\Permissions\Authority;
use MediaWiki\Request\FauxRequest;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/IsolatedLocalRepoFixture.php';

/**
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersPdfCreationRead
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedPilot
 * @covers \MediaWiki\Extension\Layers\Hooks\PageOwnedPilotRegistration
 * @group Database
 * @group API
 */
class ApiLayersPdfCreationReadTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use IsolatedLocalRepoFixture;

	private Authority $actor;
	private PageOwnedPilot $pilot;
	private ?ApiMain $main = null;
	private bool $posted = true;

	protected function setUp(): void {
		parent::setUp();
		$this->setContentLang( 'en' );
		$this->setUpIsolatedLocalRepoFixture();
		$this->overrideConfigValue( 'PdfHandlerDpi', 150 );
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', [ NS_MAIN ] );
		$services = $this->getServiceContainer();
		$this->assertNull( $services->peekService( 'LayersPageOwnedPilot' ) );
		$definitions = PageOwnedPilotRegistration::apiModules();
		$this->assertArrayHasKey( 'layerspdfcreationread', $definitions );
		$this->assertNull( $services->peekService( 'LayersPageOwnedPilot' ), 'Registration stays lazy' );
		$this->overrideConfigValue( 'APIModules', array_replace(
			$services->getMainConfig()->get( 'APIModules' ), $definitions ) );
		$this->pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$this->actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $this->actor, [ 'read', 'edit', 'editlayers', 'createpage' ] );
		$this->assertStringContainsString( 'unittest', $this->getDb()->getDomainID() );
		MigrationState::markComplete( $this->getDb() );
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	private function fixture( bool $slot = false, int $initial = 2, string $selector = 'ABC',
		string $namespace = ''
	): array {
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		$title = $this->getServiceContainer()->getTitleFactory()->newFromText(
			'File:CreationTransport-' . wfRandomString( 8 ) . '.pdf' );
		$file = $repo->newFile( $title );
		$this->assertTrue( $file->upload( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'Isolated native read fixture', 'Fixture only', 0, false, '20261001120000',
			$this->getTestSysop()->getUser() )->isOK() );
		$page = $this->getExistingTestPage( $namespace . 'MissingPdfRead-' . wfRandomString( 8 ) );
		$prefix = "Préface π\n";
		$expected = '[[' . $title->getPrefixedDBkey() . '|page=' . $initial . '|layerset=' .
			$selector . '|Plain caption]]';
		$revision = $this->editPage( $page, $prefix . $expected )->getNewRevision()->getId();
		if ( $slot ) {
			$document = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
			$revision = TestingAccessWrapper::newFromObject( $this->pilot )->publisher->publish(
				$page->getTitle(), $this->actor, $revision, $document, 'Preserve independent slide' );
		}
		return [ 'page' => $page, 'revision' => $revision, 'start' => strlen( $prefix ),
			'expected' => $expected, 'file' => $file ];
	}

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

	private function request( array $fixture, array $extra = [], ?Authority $authority = null ): array {
		$params = array_replace( [ 'action' => 'layerspdfcreationread', 'formatversion' => 2,
			'pageid' => $fixture['page']->getId(), 'baserevid' => $fixture['revision'],
			'embedstart' => $fixture['start'], 'embedtext' => $fixture['expected'], 'pdfpage' => 1,
			'maxage' => 3600, 'smaxage' => 3600 ], $extra );
		return $this->nativeRequest( $params, $authority );
	}

	private function nativeRequest( array $params, ?Authority $authority = null ): array {
		$context = new RequestContext();
		$context->setRequest( new FauxRequest( $params, $this->posted ) );
		$context->setAuthority( $authority ?? $this->actor );
		$this->main = new ApiMain( $context, true );
		$this->main->execute();
		$formatter = new class( $this->main, 'json' ) extends ApiFormatJson {
			public string $output = '';

			public function printText( $text ) {
				$this->output .= $text;
			}
		};
		$formatter->execute();
		$this->assertStringNotContainsString( '_type', $formatter->output );
		return json_decode( $formatter->output, true, 64, JSON_THROW_ON_ERROR );
	}

	private function privatePolicy(): void {
		$this->assertSame( 'private', $this->main->getCacheMode() );
		$this->assertSame( [ 'max-age' => 0, 's-maxage' => 0 ],
			TestingAccessWrapper::newFromObject( $this->main )->mCacheControl );
	}

	private function refused( array $fixture, array $extra = [], ?Authority $authority = null,
		string $code = 'layers-revision-unavailable'
	): void {
		$before = $this->witness();
		try {
			$this->request( $fixture, $extra, $authority );
			$this->fail( 'Unavailable creation request returned data' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( self::apiExceptionHasCode( $error, $code ) );
			$this->assertStringNotContainsString( 'Private diagnostic', $error->getMessage() );
			$this->assertArrayNotHasKey( 'layerspdfcreationread', $this->main->getResult()->getResultData() );
			$this->privatePolicy();
		} finally {
			$this->assertSame( $before, $this->witness() );
		}
	}

	/** @dataProvider provideOpenings */
	public function testRegisteredRequestedPagesPreserveActualBaseAndStayPrivate( bool $slot, int $initial ): void {
		$f = $this->fixture( $slot, $initial );
		$before = $this->witness();
		foreach ( [ 1, 2 ] as $page ) {
			$data = $this->request( $f, [ 'pdfpage' => $page ] )['layerspdfcreationread'];
			$this->assertSame( $f['page']->getId(), $data['target']['pageId'] );
			$this->assertSame( $f['page']->getTitle()->getPrefixedDBkey(), $data['target']['owner'] );
			$this->assertSame( $f['revision'], $data['target']['revisionId'] );
			$this->assertSame( [ 'start' => $f['start'], 'expected' => $f['expected'] ], $data['selection'] );
			$this->assertSame( $slot, $data['hasLayersSlot'] );
			$this->assertSame( "Préface π\n" . $f['expected'], $data['mainText'] );
			$this->assertSame( $initial, $data['context']['initialPage'] );
			$this->assertSame( $page, $data['context']['page'] );
			$this->assertSame( $page, $data['context']['surface']['source']['page'] );
			$this->assertSame( 'ABC', $data['context']['label'] );
			$this->assertSame( [], $data['context']['members'] );
			$this->assertFalse( $data['context']['stored'] );
			$this->assertSame( [], $data['context']['surface']['layers'] );
			$this->assertSame( 2, $data['context']['pageCount'] );
			$this->assertSame( $f['file']->getSha1(), $data['context']['surface']['source']['sha1'] );
			$this->assertSame( $page, $data['context']['sourceGeometry']['page'] );
			$this->assertIsString( $data['context']['rendition']['url'] );
			if ( $slot ) {
				$native = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $f['revision'] );
				$this->assertSame( $native->getContent( 'layers' )->serialize(), $data['baseText'] );
				$this->assertSame( json_decode( $data['baseText'], true ), $data['baseBundle']['snapshot'] );
			} else {
				$this->assertNull( $data['baseText'] );
				$this->assertNull( $data['baseBundle'] );
			}
			$this->privatePolicy();
		}
		$this->assertSame( $before, $this->witness() );
	}

	public static function provideOpenings(): array {
		return [ [ false, 1 ], [ false, 2 ], [ true, 1 ], [ true, 2 ] ];
	}

	/** @dataProvider provideBadParameters */
	public function testParameterFailuresRemainPrivateAndDoNotWrite( array $extra, string $code ): void {
		$this->refused( $this->fixture(), $extra, null, $code );
	}

	public static function provideBadParameters(): array {
		return [ [ [ 'pageid' => null ], 'missingparam' ], [ [ 'baserevid' => null ], 'missingparam' ],
			[ [ 'embedstart' => null ], 'missingparam' ], [ [ 'embedtext' => null ], 'missingparam' ],
			[ [ 'pdfpage' => null ], 'missingparam' ], [ [ 'pageid' => 0 ], 'outofrange' ],
			[ [ 'baserevid' => 0 ], 'outofrange' ], [ [ 'embedstart' => -1 ], 'outofrange' ],
			[ [ 'pdfpage' => 0 ], 'outofrange' ], [ [ 'pdfpage' => 101 ], 'outofrange' ],
			[ [ 'pdfpage' => 3 ], 'layers-revision-unavailable' ],
			[ [ 'embedtext' => 'Wrong embedding' ], 'layers-revision-unavailable' ],
			[ [ 'embedstart' => 0 ], 'layers-revision-unavailable' ] ];
	}

	/** @dataProvider provideDeniedRights */
	public function testOriginalAuthorityAndFileVisibilityAreRequired( string $right ): void {
		$f = $this->fixture();
		$this->assertArrayHasKey( 'layerspdfcreationread', $this->request( $f ) );
		$authority = $this->createMock( Authority::class );
		$authority->method( 'getUser' )->willReturn( $this->actor->getUser() );
		$authority->method( 'definitelyCan' )->willReturnCallback( static fn ( $action ) => $action !== $right );
		$authority->method( 'authorizeRead' )->willReturnCallback( static fn ( $action, $title ) =>
			$action !== $right && ( $right !== 'source' || $title->getNamespace() !== NS_FILE ) );
		$this->refused( $f, [], $authority );
	}

	public static function provideDeniedRights(): array {
		return [ [ 'read' ], [ 'edit' ], [ 'editlayers' ], [ 'source' ] ];
	}

	public function testAnonymousScopeAndGetCannotReturnCreationData(): void {
		$f = $this->fixture();
		$this->refused( $f, [], $this->getServiceContainer()->getUserFactory()->newAnonymous() );
		$this->refused( $this->fixture( false, 2, 'ABC', 'Project:' ) );
		$this->posted = false;
		$this->refused( $f, [], null, 'mustbeposted' );
	}

	public function testForeignAndStaleOwnerRevisionsDoNotSubstituteLatest(): void {
		$f = $this->fixture();
		$other = $this->fixture();
		$this->refused( $f, [ 'pageid' => $other['page']->getId() ] );
		$this->refused( $f, [ 'baserevid' => $other['revision'] ] );
		$this->editPage( $f['page'], 'Newer owner text ' . $f['expected'] );
		$this->refused( $f );
	}

	public function testDefaultAndIndependentSameNameOwnersStaySeparate(): void {
		$default = $this->fixture( false, 2, 'on' );
		$this->assertSame( 'Default', $this->request( $default )['layerspdfcreationread']['context']['label'] );
		$first = $this->fixture( true );
		$second = $this->fixture( true );
		$a = $this->request( $first )['layerspdfcreationread'];
		$b = $this->request( $second )['layerspdfcreationread'];
		$this->assertSame( 'ABC', $a['context']['label'] );
		$this->assertSame( 'ABC', $b['context']['label'] );
		$this->assertNotSame( $a['target']['pageId'], $b['target']['pageId'] );
		$this->assertNotSame( $a['context']['surface']['source']['fileTitle'],
			$b['context']['surface']['source']['fileTitle'] );
		$this->assertSame( 'slide', $a['baseBundle']['snapshot']['surfaces'][0]['kind'] );
	}

	public function testStoredSparseOrEmptyGroupCannotBecomeMissingCreation(): void {
		$f = $this->fixture();
		$data = $this->request( $f )['layerspdfcreationread'];
		foreach ( [ false, true ] as $layers ) {
			$surface = $data['anchorSurface'];
			$surface['id'] = 'stored-pdf';
			$surface['layers'] = $layers ? [ [ 'id' => 'kept', 'type' => 'text', 'text' => 'Stored work' ] ] : [];
			$f['revision'] = TestingAccessWrapper::newFromObject( $this->pilot )->publisher->publish(
				$f['page']->getTitle(), $this->actor, $f['revision'], json_encode(
					[ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ] ), 'Native stored PDF fixture' );
			$this->refused( $f );
		}
	}

	public function testSourceReplacementCannotYieldThePreviouslyCapturedPage(): void {
		$f = $this->fixture();
		$before = $this->request( $f )['layerspdfcreationread'];
		self::guardIsolatedFixtureRepository( $this->getServiceContainer()->getRepoGroup()->getLocalRepo() );
		$this->assertTrue( $f['file']->upload( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			'Isolated source replacement', 'Fixture only', 0, false, '20261002120000',
			$this->getTestSysop()->getUser() )->isOK() );
		$this->assertFixtureReplacement( $f['file']->getName(), '20261002120000' );
		$replacement = $this->getServiceContainer()->getRepoGroup()->getLocalRepo()
			->newFile( $f['file']->getTitle() );
		$this->assertSame( 1, $replacement->pageCount() );
		$this->refused( $f, [ 'pdfpage' => 2 ] );
		$after = $this->request( $f )['layerspdfcreationread'];
		$this->assertSame( 1, $after['context']['pageCount'] );
		$this->assertSame( 1, $after['context']['page'] );
		$this->assertNotSame( $before['context']['surface']['source']['sha1'],
			$after['context']['surface']['source']['sha1'] );
	}

	/** Actual Special entry, private original and native API first-Save/sparse handoff. */
	public function testExactSingletonPdfEditorKeepsPrivateOriginalThroughSparseFirstSave(): void {
		$f = $this->fixture();
		$pageId = $f['page']->getId();
		$owner = $f['page']->getTitle()->getPrefixedDBkey();
		$before = $this->witness();
		$initialConfig = $this->specialConfig( $f );
		$init = $initialConfig['wgLayersEditorInit'];
		$sourceKey = $init['pageOwned']['creationSourceKey'];
		$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/D', $sourceKey );
		$creation = $init['pageOwned']['pdfCreation'];
		$exact = $creation['context']['exactSource'];
		$this->assertSame( $sourceKey, $exact['sourceKey'] );
		$this->assertSame( $exact['url'], $init['imageUrl'] );
		$this->assertStringContainsString( '/layers/v0/pdf/creation?', $exact['url'] );
		$reads = [];
		foreach ( [ 2, 1 ] as $page ) {
			$reads[$page] = $this->request( $f,
				[ 'pdfpage' => $page, 'sourcekey' => $sourceKey, 'exacttext' => true ] );
			$prepared = json_decode( $reads[$page]['layerspdfcreationread']['data'],
				true, 64, JSON_THROW_ON_ERROR );
			$this->assertSame( $exact, $prepared['context']['exactSource'] );
			$this->assertSame( $exact['url'], $prepared['context']['rendition']['url'] );
			$this->assertSame( $page, $prepared['context']['sourceGeometry']['page'] );
			$this->assertSame( $f['file']->getSha1(), $prepared['context']['surface']['source']['sha1'] );
			$this->privatePolicy();
		}
		$service = new PageMissingPdfViewerReadService( $this->getServiceContainer(), $this->pilot->getScope() );
		$fetch = fn () => $service->captureOccurrence( $pageId, $f['revision'], $f['start'], $sourceKey, $this->actor );
		$bytes = file_get_contents( __DIR__ . '/../../fixtures/assets/test-multipage.pdf' );
		$body = $fetch()->toResponseBody();
		try {
			$this->assertSame( $bytes, $body->getContents() );
		} finally {
			$body->close();
		}
		$this->assertSame( $before, $this->witness() );
		$this->refused( $f, [ 'sourcekey' => str_repeat( '0', 64 ) ] );
		$this->refused( $f, [ 'sourcekey' => 'invalid' ] );
		$surface = $creation['anchorSurface'];
		$surface['layers'][] = [ 'id' => 'exact-pdf-note', 'type' => 'text', 'x' => 12, 'y' => 18,
			'text' => 'Exact PDF fixture' ];
		$snapshot = [ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ];
		$publication = $this->doApiRequestWithToken( [
			'action' => 'layerspublish', 'formatversion' => 2, 'owner' => $owner,
			'pageid' => $pageId, 'baserevid' => $f['revision'],
			'data' => json_encode( $snapshot, JSON_THROW_ON_ERROR ),
			'creationstart' => $f['start'], 'creationexpected' => $f['expected'],
			'creationsourcekey' => $sourceKey
		], null, $this->actor->getUser() )[0];
		$savedId = $publication['layerspublish']['revid'];
		$this->assertGreaterThan( $f['revision'], $savedId );
		$this->refused( $f, [ 'sourcekey' => $sourceKey ] );
		try {
			$fetch()->close();
			$this->fail( 'A completed creation route dispensed an old source.' );
		} catch ( \DomainException $error ) {
			$this->assertSame( 'layers-revision-unavailable', $error->getMessage() );
		}
		$savedConfig = $this->specialConfig( array_replace( $f, [ 'revision' => $savedId ] ) );
		$savedContext = $savedConfig['wgLayersEditorInit']['pageOwned']['pdfContext'];
		$savedExact = $savedContext['exactSource'];
		$this->assertStringContainsString( '/layers/v0/pdf?', $savedExact['url'] );
		$savedReads = [];
		$readBase = [ 'action' => 'layersread', 'formatversion' => 2, 'owner' => $owner, 'revid' => $savedId ];
		foreach ( [ 2, 1 ] as $page ) {
			$savedReads[$page] = $this->nativeRequest( $readBase + [
				'binding' => $savedContext['binding'], 'editorpage' => $page, 'exactsource' => true ] );
			$context = $savedReads[$page]['layersread']['editor'];
			$this->assertSame( $savedExact, $context['exactSource'] );
			$this->assertSame( $savedExact['url'], $context['rendition']['url'] );
			$this->assertSame( $page === 2, $context['stored'] );
			$this->assertSame( $page, $context['surface']['source']['page'] );
		}
		$bundle = $this->nativeRequest( $readBase + [ 'snapshotonly' => true ] );
		$this->assertSame( [], $bundle['layersread']['sourceRenditions'] );
		$this->assertSame( $snapshot['surfaces'][0]['source']['sha1'],
			$bundle['layersread']['snapshot']['surfaces'][0]['source']['sha1'] );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-exact-pdf-editor-browser.json', json_encode( [
				'owner' => $owner, 'pageId' => $pageId, 'revisionId' => $f['revision'],
				'filePin' => $surface['source'], 'asset' => 'test-multipage.pdf',
				'initialConfig' => $initialConfig, 'creationReads' => $reads,
				'saved' => [ 'initialConfig' => $savedConfig, 'reads' => $savedReads, 'bundle' => $bundle,
					'publication' => $publication, 'submittedSnapshot' => $snapshot ]
			], JSON_THROW_ON_ERROR ) );
		}

		// A source reupload leaves the stored binding's exact archived original available.
		$this->replacePdf( $f );
		$services = $this->getServiceContainer();
		$pinned = new PinnedPdfSource( new PageHistoryAccess( $services->getRevisionLookup() ),
			new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory() ),
			$this->pilot->getScope() );
		$body = $pinned->capture( $f['page']->getTitle(), $savedId, $savedContext['binding'], $this->actor )
			->toResponseBody();
		try {
			$this->assertSame( $bytes, $body->getContents() );
		} finally {
			$body->close();
		}
		$archived = $this->nativeRequest( $readBase + [ 'binding' => $savedContext['binding'],
			'editorpage' => 1, 'exactsource' => true ] )['layersread']['editor'];
		$this->assertSame( $savedExact, $archived['exactSource'] );
		$this->assertSame( $savedReads[1]['layersread']['editor']['surface'], $archived['surface'] );
	}

	public function testExactMissingPdfPreparationAndPrivateDeliveryRefuseReupload(): void {
		$f = $this->fixture();
		$init = $this->specialConfig( $f )['wgLayersEditorInit'];
		$sourceKey = $init['pageOwned']['creationSourceKey'];
		$this->replacePdf( $f );
		$this->refused( $f, [ 'sourcekey' => $sourceKey ] );
		$this->assertArrayNotHasKey( 'wgLayersEditorInit', $this->specialConfig( $f, [ 'sourcekey' => $sourceKey ] ) );
		$service = new PageMissingPdfViewerReadService( $this->getServiceContainer(), $this->pilot->getScope() );
		try {
			$service->captureOccurrence( $f['page']->getId(), $f['revision'], $f['start'], $sourceKey,
				$this->actor )->close();
			$this->fail( 'Changed original PDF was delivered for a stale creation key.' );
		} catch ( \DomainException $error ) {
			$this->assertSame( 'layers-revision-unavailable', $error->getMessage() );
		}
	}

	private function specialConfig( array $fixture, array $extra = [] ): array {
		$context = new RequestContext();
		$context->setAuthority( $this->actor );
		$context->setTitle( $this->getServiceContainer()->getTitleFactory()->newFromText( 'Special:EditLayersPage' ) );
		$context->setRequest( new FauxRequest( array_replace( [
			'pageid' => (string)$fixture['page']->getId(), 'revid' => (string)$fixture['revision'],
			'start' => (string)$fixture['start'], 'expected' => $fixture['expected']
		], $extra ) ) );
		$special = new SpecialEditLayersPage( $this->pilot );
		$special->setContext( $context );
		$special->execute( null );
		return $context->getOutput()->getJsConfigVars();
	}

	private function replacePdf( array $fixture ): void {
		self::guardIsolatedFixtureRepository( $this->getServiceContainer()->getRepoGroup()->getLocalRepo() );
		$this->assertTrue( $fixture['file']->upload( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			'Isolated source replacement', 'Fixture only', 0, false, '20261002120000',
			$this->getTestSysop()->getUser() )->isOK() );
		$this->assertFixtureReplacement( $fixture['file']->getName(), '20261002120000' );
	}

	public function testUnexpectedServiceFailureHasNoDiagnosticOrPayloadLeak(): void {
		$f = $this->fixture();
		$reader = $this->createMock( PageMissingPdfEditorReadService::class );
		$reader->method( 'read' )->willThrowException( new \RuntimeException( 'Private diagnostic path' ) );
		$modules = $this->getServiceContainer()->getMainConfig()->get( 'APIModules' );
		$modules['layerspdfcreationread'] = [ 'class' => ApiLayersPdfCreationRead::class,
			'factory' => static fn ( $main, $name ) => new ApiLayersPdfCreationRead( $main, $name, $reader ) ];
		$this->overrideConfigValue( 'APIModules', $modules );
		$this->refused( $f );
	}

	public function testNestedCaptionIsRefusedByExistingSourceAdmission(): void {
		$f = $this->fixture();
		$f['expected'] = str_replace( 'Plain caption', 'Linked [[Main Page|caption]]', $f['expected'] );
		$f['revision'] = $this->editPage( $f['page'], "Préface π\n" . $f['expected'] )
			->getNewRevision()->getId();
		$this->refused( $f );
	}
}
