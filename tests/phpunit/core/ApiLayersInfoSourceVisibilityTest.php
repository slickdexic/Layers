<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Block\UserBlockTarget;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Action\EditLayersAction;
use MediaWiki\Extension\Layers\Hooks\Processors\ImageLinkProcessor;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersHtmlInjector;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersParamExtractor;
use MediaWiki\Extension\Layers\Hooks\Processors\ThumbnailProcessor;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Rest\PinnedPdfHandler;
use MediaWiki\Extension\Layers\Search\LegacySearchSourceAdmission;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Page\Article;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\RevisionOutputCache;
use MediaWiki\Permissions\Authority;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Rest\Module\Module;
use MediaWiki\Rest\RequestData;
use MediaWiki\Session\Session;
use MediaWiki\Title\Title;
use Psr\Log\NullLogger;
use Wikimedia\ObjectCache\HashBagOStuff;
use Wikimedia\ObjectCache\WANObjectCache;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersInfo
 * @group Database
 * @group API
 */
class ApiLayersInfoSourceVisibilityTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideConfigValue( 'RateLimits', [] );
		$this->nextId = 1100;
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	public static function provideMigrationStates(): array {
		return [ 'legacy wiki' => [ false ], 'retained rows after migration' => [ true ] ];
	}

	public function testPreUpgradeHistoricalParserOutputUsesAnUnreachableCacheKey(): void {
		$services = $this->getServiceContainer();
		$epoch = WikitextHooks::LEGACY_CACHE_EPOCH_OPTION;
		$oldOptions = ParserOptions::newFromAnon();
		// Empty string hashes identically to the canonical null default but avoids
		// resolving the new lazy value, reproducing an older cache key precisely.
		$oldOptions->setOption( $epoch, '' );
		$previousOptions = ParserOptions::newFromAnon();
		$previousOptions->setOption( $epoch, 1 );
		$newOptions = ParserOptions::newFromAnon();
		$vary = ParserOptions::allCacheVaryingOptions();
		$this->assertContains( $epoch, $vary );
		$this->assertSame( 2, $newOptions->getOption( $epoch ) );
		$this->assertSame( $oldOptions->optionsHash( $vary ),
			$newOptions->optionsHash( array_diff( $vary, [ $epoch ] ) ) );
		$this->assertNotSame( $oldOptions->optionsHash( $vary ), $newOptions->optionsHash( $vary ) );
		$this->assertNotSame( $previousOptions->optionsHash( $vary ), $newOptions->optionsHash( $vary ) );

		$cache = new RevisionOutputCache( 'layers-exact-legacy-epoch-test',
			new WANObjectCache( [ 'cache' => new HashBagOStuff() ] ), 300, '19900101000000',
			$services->getJsonCodec(), $services->getStatsFactory(), new NullLogger(), $services->getGlobalIdGenerator() );
		$revision = $services->getRevisionLookup()->getRevisionById( $this->getExistingTestPage()->getLatest() );
		$this->assertNotNull( $revision );
		$stale = new ParserOutput();
		$stale->setContentHolderText( '<img data-layer-setid="42" data-layer-data="SyntheticHistoricalSentinel">' );
		$stale->updateCacheExpiry( 300 );
		$cache->save( $stale, $revision, $oldOptions, wfTimestampNow() );
		$cache->save( $stale, $revision, $previousOptions, wfTimestampNow() );
		$this->assertSame( $stale->getContentHolderText(), $cache->get( $revision, $oldOptions )->getContentHolderText() );
		$this->assertSame( $stale->getContentHolderText(), $cache->get( $revision, $previousOptions )->getContentHolderText() );
		$this->assertNotSame( $cache->makeParserOutputKey( $revision, $oldOptions ),
			$cache->makeParserOutputKey( $revision, $newOptions ) );
		$this->assertFalse( $cache->get( $revision, $newOptions ) );
	}

	/** @dataProvider provideMigrationStates */
	public function testExplicitIdRefusesAnUnavailableHistoricalUpload( bool $migrated ): void {
		$name = 'Legacy-ID-source-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$stamp = $old->getTimestamp();
		$oldHash = $old->getSha1();
		$oldRow = $this->saveSet( $old, 'Old set', 1, 'Old readable layer' );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$this->assertNotSame( $oldHash, $current->getSha1() );
		$currentRow = $this->saveSet( $current, 'Current set', 1, 'Current layer' );
		$missingRow = $this->saveSet( $current, 'Missing source', 1, 'Unavailable layer', 1, str_repeat( 'a', 31 ) );
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		$archived = $repo->findFile( $current->getTitle(), [ 'time' => $stamp, 'latest' => true ] );
		$this->assertNotNull( $archived );
		$this->assertNotSame( $current->getUrl(), $archived->getUrl() );
		if ( $migrated ) {
			MigrationState::markComplete( $this->getDb() );
		}
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$read = fn ( int $id ) => $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'layersetid' => $id ], null, false, $user )[0]['layersinfo'];
		$allowed = function ( int $id, string $text, string $url ) use ( $read, $currentRow ): void {
			$result = $read( $id );
			$this->assertSame( $id, $result['layerset']['id'] );
			$this->assertSame( $text, $result['layerset']['data']['layers'][0]['text'] );
			$this->assertArrayNotHasKey( 'imgSha1', $result['layerset'] );
			$this->assertSame( $url, $result['imageUrl'] );
			$this->assertSame( $url, $result['sourceUrl'] );
			$this->assertStringContainsString( '/layers/v0/legacy-source?', $result['sourceAssetUrl'] );
			$this->assertSame( $id === $currentRow ? 1 : 0, $result['sourceIsCurrent'] );
			$this->assertSame( [ $id ], array_column( $result['all_layersets'], 'ls_id' ) );
		};
		$refused = function ( int $id ) use ( $read ): void {
			try {
				$read( $id );
				$this->fail( 'An inaccessible source row was returned' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
			}
		};
		$allowed( $oldRow, 'Old readable layer', $archived->getUrl() );
		$allowed( $currentRow, 'Current layer', $current->getUrl() );
		$refused( $missingRow );
		$caller = __METHOD__;
		$setVisibility = function ( int $visibility ) use ( $name, $stamp, $current, $caller ): void {
			$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => $visibility ] )
				->where( [ 'oi_name' => $name, 'oi_timestamp' => $stamp ] )->caller( $caller )->execute();
			$current->purgeCache();
		};
		$setVisibility( File::DELETED_FILE );
		$refused( $oldRow );
		$allowed( $currentRow, 'Current layer', $current->getUrl() );
		$setVisibility( 0 );
		$allowed( $oldRow, 'Old readable layer', $archived->getUrl() );
		$this->assertSame( $oldHash, $this->getDb()->newSelectQueryBuilder()->select( 'ls_img_sha1' )
			->from( 'layer_sets' )->where( [ 'ls_id' => $oldRow ] )->caller( __METHOD__ )->fetchField() );
	}

	public function testArchivedPdfIdUsesTheSavedPageAndGeometry(): void {
		$name = 'Legacy-ID-PDF-' . wfRandomString( 8 ) . '.pdf';
		$old = $this->upload( $name, 'test-multipage.pdf' );
		$width = $old->getWidth( 2 );
		$height = $old->getHeight( 2 );
		$row = $this->saveSet( $old, 'Document', 1, 'Archived second page', 2 );
		$current = $this->upload( $name, 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertSame( 1, $current->pageCount() );
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$result = $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'layersetid' => $row, 'page' => 1 ], null, false, $user )[0]['layersinfo'];
		$this->assertSame( 2, $result['page'] );
		$this->assertSame( 2, $result['pageCount'] );
		$this->assertSame( $width, $result['baseWidth'] );
		$this->assertSame( $height, $result['baseHeight'] );
		$this->assertSame( 'Archived second page', $result['layerset']['data']['layers'][0]['text'] );
		$this->assertArrayNotHasKey( 'sourceArchived', $result );

		$strict = $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'layersetid' => $row, 'page' => 1, 'archivepreview' => '1',
			'formatversion' => '2' ], null, false, $user )[0]['layersinfo'];
		$this->assertSame( 2, $strict['page'] );
		$this->assertSame( 2, $strict['pageCount'] );
		$this->assertSame( $width, $strict['baseWidth'] );
		$this->assertSame( $height, $strict['baseHeight'] );
		$this->assertTrue( $strict['sourceArchived'] );
		$this->assertSame( 0, $strict['sourceIsCurrent'] );
		$this->assertSame( '', $strict['imageUrl'] );
		$this->assertArrayNotHasKey( 'all_layersets', $strict );
		$this->assertSame( 'Archived second page', $strict['layerset']['data']['layers'][0]['text'] );
		parse_str( parse_url( $strict['sourceAssetUrl'], PHP_URL_QUERY ), $query );
		$this->assertSame( [ 'filename' => $name, 'id' => (string)$row, 'sha1' => $old->getSha1(),
			'archivepreview' => '1' ], $query );
		$currentRow = $this->saveSet( $current, 'Current document', 1, 'Current page' );
		$this->expectException( ApiUsageException::class );
		$this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'layersetid' => $currentRow, 'archivepreview' => '1' ], null, false, $user );
	}

	public function testArticleHooksEmitOnlyThePublicSelectionForAllReaders(): void {
		$name = 'Legacy-inline-source-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$oldId = $this->saveSet( $old, 'Private prior name', 1, 'PriorSourceSentinel' );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$currentId = $this->saveSet( $current, 'Current set', 1, 'CurrentSourceSentinel' );
		$otherPageId = $this->saveSet( $current, 'Wrong page set', 1, 'WrongPageSentinel', 2 );
		$authority = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $authority, [ 'read' ] );
		$context = RequestContext::getMain();
		$previous = $context->getAuthority();
		$context->setAuthority( $authority );
		try {
			$cases = [ 'id:' . $currentId => $currentId, 'id:' . $oldId => $oldId,
				'id:' . $otherPageId => $otherPageId, 'id:' . $currentId . 'invalid' => null ];
			foreach ( $cases as $intent => $id ) {
				WikitextHooks::resetPageLayersFlag();
				$stale = [ 'layers' => [ [ 'id' => 'prior', 'type' => 'text', 'text' => 'PriorSourceSentinel' ] ],
					'setName' => 'Private prior name' ];
				$params = [ 'layerset' => $intent, 'layers' => 'on', 'layerData' => $stale ];
				WikitextHooks::onParserMakeImageParams( $current->getTitle(), $current, $params, null );
				$this->assertSame( $intent, $params['layerset'] );
				$this->assertArrayNotHasKey( 'layerData', $params );
				$this->assertStringNotContainsString( 'PriorSourceSentinel', json_encode( $params ) );

				$thumbnail = new class( $current, $stale ) {
					public function __construct( private File $file, private array $stale ) {
					}

					public function getFile(): File {
						return $this->file;
					}

					public function getParams(): array {
						return [ 'layers' => 'on', 'layerData' => $this->stale ];
					}
				};
				$processor = new ThumbnailProcessor( new LayersParamExtractor() );
				$attributes = [ 'alt' => 'Ordinary file' ];
				$links = [];
				$processor->processThumbnail( $thumbnail, $attributes, $links, $intent );
				$this->assertArrayNotHasKey( 'data-layer-data', $attributes );
				$this->assertArrayNotHasKey( 'data-layer-setname', $attributes );
				$this->assertSame( $id !== null ? $intent : null, $attributes['data-layers-intent'] ?? null );
				$this->assertSame( $id !== null ? (string)$id : null, $attributes['data-layer-setid'] ?? null );
				$this->assertStringNotContainsString( 'PriorSourceSentinel', json_encode( $attributes ) );
				$this->assertStringNotContainsString( 'CurrentSourceSentinel', json_encode( $attributes ) );

				$linkProcessor = new ImageLinkProcessor( new LayersHtmlInjector(), new LayersParamExtractor() );
				$html = '<img src="/test-files/current.png">';
				$attributes = [ 'href' => '/wiki/File:' . $name . '?layers=' . $intent ];
				$linkProcessor->processMediaLink( $current, $html, $attributes );
				$this->assertArrayNotHasKey( 'data-layer-data', $attributes );
				$this->assertSame( $id !== null ? (string)$id : null, $attributes['data-layer-setid'] ?? null );
				$this->assertSame( $id !== null ? $intent : null, $attributes['data-layers-intent'] ?? null );
				$this->assertStringNotContainsString( 'PriorSourceSentinel', $html );
				$this->assertStringNotContainsString( 'CurrentSourceSentinel', $html );
			}
			$parser = $this->getServiceContainer()->getParserFactory()->create();
			$output = $parser->parse( "[[File:$name|thumb|120px|layerset=id:$currentId]]\n" .
				"[[File:$name|thumb|120px|layerset=id:$oldId]]", $this->getExistingTestPage()->getTitle(),
				ParserOptions::newFromAnon(), true, true );
			$this->assertSame( 0, $output->getCacheExpiry() );
			$this->assertStringNotContainsString( 'PriorSourceSentinel', $output->getContentHolderText() );
			$this->assertStringNotContainsString( 'Private prior name', $output->getContentHolderText() );
			$this->assertStringNotContainsString( 'CurrentSourceSentinel', $output->getContentHolderText() );
			$this->assertStringContainsString( 'data-layer-setid="' . $currentId . '"', $output->getContentHolderText() );
			$this->assertStringContainsString( 'data-layer-setid="' . $oldId . '"', $output->getContentHolderText() );
			$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $output ) );
			$staleOutput = new ParserOutput();
			$staleOutput->setContentHolderText( '<img data-layer-setid="' . $oldId . '" data-layer-data="PriorSourceSentinel">' );
			$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $staleOutput ) );
			// Completion migrates named selectors to the page-owned model but retained
			// explicit IDs continue to identify the same readable historical row.
			MigrationState::markComplete( $this->getDb() );
			WikitextHooks::resetPageLayersFlag();
			$parser = $this->getServiceContainer()->getParserFactory()->create();
			$migrated = $parser->parse( "[[File:$name|thumb|120px|layerset=id:$oldId]]",
				$this->getExistingTestPage()->getTitle(), ParserOptions::newFromAnon(), true, true );
			$this->assertStringContainsString( 'data-layer-setid="' . $oldId . '"', $migrated->getContentHolderText() );
			$this->assertStringNotContainsString( 'data-layer-data=', $migrated->getContentHolderText() );
		} finally {
			WikitextHooks::resetPageLayersFlag();
			$context->setAuthority( $previous );
		}
	}

	public function testExactPrivateAssetStreamsArchivedBytesAndRechecksBeforeDelivery(): void {
		$name = 'Legacy-private-asset-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$row = $this->saveSet( $old, 'Archived', 1, 'Historical layer' );
		$hash = $old->getSha1();
		$stamp = $old->getTimestamp();
		$witness = LegacyRowSelection::sourceWitness( $old );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$services = $this->getServiceContainer();
		$make = function ( string $method = 'GET', array $extra = [] ) use (
			$services, $reader, $name, $row, $hash
		): PinnedPdfHandler {
			$limiter = $this->createMock( RateLimiter::class );
			$limiter->method( 'checkRateLimit' )->willReturn( true );
			$handler = new PinnedPdfHandler( $services->getService( 'LayersLegacySourceCapture' ),
				$services->getTitleFactory(), $services->getUserFactory(), $limiter );
			$handler->initContext( $this->createMock( Module::class ), '/layers/v0/legacy-source', [] );
			$session = $this->createMock( Session::class );
			$session->method( 'isPersistent' )->willReturn( true );
			$request = new RequestData( [ 'method' => $method,
				'queryParams' => [ 'filename' => $name, 'id' => (string)$row, 'sha1' => $hash ] + $extra ] );
			RestHandlerTestInitialization::forRequest( $handler, $services, $reader, $session, $request );
			return $handler;
		};
		$witnessed = [ 'sourcewitness' => $witness ];
		$wrong = $make( 'HEAD', [ 'sourcewitness' => str_repeat( '0', 64 ) ] )->execute();
		$this->assertSame( 404, $wrong->getStatusCode() );
		$head = $make( 'HEAD', $witnessed );
		$headResponse = $head->execute();
		$head->applyCacheControl( $headResponse );
		$this->assertSame( 200, $headResponse->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $headResponse->getHeaderLine( 'Cache-Control' ) );
		$inFlight = $make( 'GET', $witnessed );
		$inFlightResponse = $inFlight->execute();
		$this->assertSame( 200, $inFlightResponse->getStatusCode() );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$inFlight->applyCacheControl( $inFlightResponse );
		$this->assertSame( 404, $inFlightResponse->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $inFlightResponse->getHeaderLine( 'Cache-Control' ) );
		$this->assertSame( 404, $make( 'HEAD', $witnessed )->execute()->getStatusCode() );

		$handler = $make();
		$response = $handler->execute();
		$handler->applyCacheControl( $response );
		$this->assertSame( 200, $response->getStatusCode() );
		$this->assertSame( 'image/png', $response->getHeaderLine( 'Content-Type' ) );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$sink = fopen( 'php://temp', 'w+b' );
		$response->getBody()->copyToStream( $sink );
		rewind( $sink );
		$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/test-image.png' ), stream_get_contents( $sink ) );
		fclose( $sink );
		$response->getBody()->close();
		$handler = $make();
		$response = $handler->execute();
		$this->assertSame( 200, $response->getStatusCode() );
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $name, 'oi_timestamp' => $stamp ] )->caller( __METHOD__ )->execute();
		$current->purgeCache();
		$handler->applyCacheControl( $response );
		$this->assertSame( 404, $response->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$this->assertSame( 404, $make( 'HEAD' )->execute()->getStatusCode() );
	}

	public function testNamedOperationsNeverSelectAnOlderUploadByName(): void {
		$name = 'Legacy-named-source-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$oldWitness = LegacyRowSelection::sourceWitness( $old );
		$oldRow = $this->saveSet( $old, 'Prior', 1, 'Prior row' );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$currentWitness = LegacyRowSelection::sourceWitness( $current );
		$this->assertNotNull( $oldWitness );
		$this->assertNotNull( $currentWitness );
		$currentRow = $this->saveSet( $current, 'Current', 1, 'Current row' );
		$user = $this->actor;
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers', 'layers-admin' ] );
		$info = fn ( string $setName ) => $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'setname' => $setName ], null, false, $user )[0]['layersinfo']['layerset'];
		$this->assertNull( $info( 'Prior' ) );
		$this->assertSame( $currentRow, $info( 'Current' )['id'] );
		foreach ( [ [ 'action' => 'layersdelete', 'setname' => 'Prior' ],
			[ 'action' => 'layersrename', 'oldname' => 'Prior', 'newname' => 'Renamed' ] ] as $params ) {
			try {
				$this->doApiRequestWithToken( [ 'filename' => $name ] + $params, null, $user );
				$this->fail( 'Named mutation selected an older upload' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
			}
		}
		foreach ( [ [ 'action' => 'layersdelete', 'setname' => 'Current' ],
			[ 'action' => 'layersrename', 'oldname' => 'Current', 'newname' => 'Renamed' ] ] as $params ) {
			try {
				$this->doApiRequestWithToken( [ 'filename' => $name, 'sourcewitness' => $oldWitness ] + $params, null, $user );
				$this->fail( 'A stale editor must not mutate the replacement upload' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
			}
		}
		$this->assertSame( $currentRow, $info( 'Current' )['id'] );
		$this->doApiRequestWithToken( [ 'action' => 'layersrename', 'filename' => $name,
			'oldname' => 'Current', 'newname' => 'Renamed', 'sourcewitness' => $currentWitness ], null, $user );
		$this->assertSame( $currentRow, $info( 'Renamed' )['id'] );
		$this->doApiRequestWithToken( [ 'action' => 'layersdelete', 'filename' => $name,
			'setname' => 'Renamed', 'sourcewitness' => $currentWitness ], null, $user );
		$this->assertNull( $info( 'Renamed' ) );
		$this->assertSame( 'Prior', $this->getDb()->newSelectQueryBuilder()->select( 'ls_name' )
			->from( 'layer_sets' )->where( [ 'ls_id' => $oldRow ] )->caller( __METHOD__ )->fetchField() );
	}

	public function testForeignAdmissionRequiresRealHashAndCannotBypassDeletedLocalUpload(): void {
		$name = 'Legacy-foreign-proof-' . wfRandomString( 8 ) . '.png';
		$services = $this->getServiceContainer();
		$title = $services->getTitleFactory()->makeTitleSafe( NS_FILE, $name );
		$admission = new LegacySearchSourceAdmission( $services->getRepoGroup()->getLocalRepo() );
		$sha1 = str_repeat( 'a', 31 );
		$foreign = $this->getMockBuilder( File::class )->disableOriginalConstructor()
			->setMockClassName( 'LayersForeignExactSourceFixtureFile' )->getMock();
		$foreign->method( 'getName' )->willReturn( $name );
		$foreign->method( 'getSha1' )->willReturnCallback( static function () use ( &$sha1 ) {
			return $sha1;
		} );
		$foreign->method( 'isVisible' )->willReturn( true );
		$foreign->method( 'exists' )->willReturn( true );
		$foreign->method( 'isDeleted' )->willReturn( false );
		$foreign->method( 'isMultipage' )->willReturn( false );
		$this->assertSame( $foreign, $admission->resolveIncludingForeign( $title, $sha1, 1, $this->actor, $foreign ) );
		$this->assertNull( $admission->resolveIncludingForeign( $title, str_repeat( 'b', 31 ), 1,
			$this->actor, $foreign ) );
		$sha1 = '';
		$this->assertNull( $admission->resolveIncludingForeign( $title, 'foreign_' . sha1( $name ), 1,
			$this->actor, $foreign ) );

		$local = $this->upload( $name );
		$sha1 = $local->getSha1();
		$this->assertStatusGood( $local->deleteFile( 'Synthetic deleted source', $this->actor, true ) );
		$this->assertNull( $admission->resolveIncludingForeign( $title, $sha1, 1, $this->actor, $foreign ) );
	}

	public function testExplicitEditEntryRechecksCurrentUploadAndDisablesAutoCreate(): void {
		$name = 'Legacy-edit-source-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$oldId = $this->saveSet( $old, 'Prior', 1, 'Prior row' );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$currentId = $this->saveSet( $current, 'Current', 1, 'Current row' );
		$action = function ( File $source, int $id ) {
			$context = new RequestContext();
			$context->setTitle( $source->getTitle() );
			$context->setUser( $this->actor );
			$context->setLanguage( 'en' );
			$request = new FauxRequest( [ 'action' => 'editlayers', 'layersetid' => $id,
				'page' => 1, 'setname' => 'Unrelated', 'autocreate' => 1 ] );
			$request->setRequestURL( '/index.php' );
			$context->setRequest( $request );
			( new EditLayersAction( Article::newFromTitle( $source->getTitle(), $context ), $context ) )->show();
			return $context->getOutput();
		};
		$open = $action( $current, $currentId )->getJsConfigVars()['wgLayersEditorInit'];
		$this->assertSame( 'Current', $open['initialSetName'] );
		$this->assertSame( $current->getSha1(), $open['sourceSha1'] );
		$this->assertFalse( $open['autoCreate'] );
		$refused = $action( $current, $oldId );
		$this->assertArrayNotHasKey( 'wgLayersEditorInit', $refused->getJsConfigVars() );
		$this->assertStringContainsString( 'revision is unavailable', $refused->getHTML() );
	}

	public function testLegacySaveRefusesEditorOpenedBeforeReplacement(): void {
		$name = 'Legacy-opening-pin-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$hash = $old->getSha1();
		$oldWitness = LegacyRowSelection::sourceWitness( $old );
		$this->assertNotNull( $oldWitness );
		$this->saveSet( $old, 'Pinned', 1, 'Original layers' );
		$current = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$this->overrideUserPermissions( $this->actor, [ 'read', 'edit', 'editlayers', 'upload' ] );
		$params = [ 'action' => 'layerssave', 'filename' => $name, 'setname' => 'Pinned', 'sourcesha1' => $hash,
			'data' => json_encode( [ 'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 10, 'y' => 10,
				'text' => 'Unsaved work' ] ] ] ) ];
		try {
			$this->doApiRequestWithToken( $params, null, $this->actor );
			$this->fail( 'A legacy editor must not save to a replacement upload' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'filenotfound' ) );
		}
		$this->assertSame( 1, (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )
			->from( 'layer_sets' )->where( [ 'ls_img_name' => $name ] )->caller( __METHOD__ )->fetchField() );
		$params['sourcesha1'] = $current->getSha1();
		$params['sourcewitness'] = $oldWitness;
		try {
			$this->doApiRequestWithToken( $params, null, $this->actor );
			$this->fail( 'The correct current hash cannot override a stale opening witness' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'filenotfound' ) );
		}
		$params['sourcewitness'] = LegacyRowSelection::sourceWitness( $current );
		$success = $this->doApiRequestWithToken( $params, null, $this->actor )[0];
		$this->assertSame( 1, $success['layerssave']['success'] );
	}

	public function testLegacySaveWitnessRefusesReuploadedIdenticalBytes(): void {
		$name = 'Legacy-save-witness-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$hash = $old->getSha1();
		$witness = LegacyRowSelection::sourceWitness( $old );
		$this->assertNotNull( $witness );
		$this->saveSet( $old, 'Pinned', 1, 'Original layers' );
		$current = $this->repeatOriginalUpload( $name );
		$this->assertSame( $hash, $current->getSha1() );
		$this->assertNotSame( $witness, LegacyRowSelection::sourceWitness( $current ) );
		$this->overrideUserPermissions( $this->actor, [ 'read', 'edit', 'editlayers', 'upload' ] );
		$params = [ 'action' => 'layerssave', 'filename' => $name, 'setname' => 'Pinned',
			'sourcesha1' => $hash, 'sourcewitness' => $witness,
			'data' => json_encode( [ 'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 10, 'y' => 10,
				'text' => 'Unsaved work' ] ] ] ) ];
		foreach ( [ $witness, LegacyRowSelection::sourceWitness( $current ) ] as $openingWitness ) {
			$params['sourcewitness'] = $openingWitness;
			try {
				$this->doApiRequestWithToken( $params, null, $this->actor );
				$this->fail( 'A legacy editor must refuse ambiguous repeated-hash uploads' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'filenotfound' ) );
			}
		}
		$this->assertSame( 1, (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )
			->from( 'layer_sets' )->where( [ 'ls_img_name' => $name ] )->caller( __METHOD__ )->fetchField() );
	}

	public function testLegacySaveDoesNotWriteWhenDeletedUploadMakesCurrentHashAmbiguous(): void {
		$name = 'Legacy-save-source-' . wfRandomString( 8 ) . '.png';
		$old = $this->upload( $name );
		$hash = $old->getSha1();
		$this->assertStatusGood( $old->deleteFile( 'Synthetic deleted source', $this->actor, true ) );
		$current = $this->upload( $name, 'test-image.png', '20260907120000' );
		$this->assertSame( $hash, $current->getSha1() );
		$this->overrideUserPermissions( $this->actor, [ 'read', 'edit', 'editlayers', 'upload' ] );
		$row = $this->saveSet( $current, 'Retained', 1, 'Keep existing row' );
		$database = $this->getServiceContainer()->getService( 'LayersDatabase' );
		$before = $database->getLayerSetForAdoption( $row );
		$params = [ 'action' => 'layerssave', 'filename' => $name, 'setname' => 'Retained',
			'data' => json_encode( [ 'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 10, 'y' => 10,
				'text' => 'Unsaved work' ] ] ] ) ];
		try {
			$this->doApiRequestWithToken( $params, null, $this->actor );
			$this->fail( 'Save must not write to an unproven upload' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'filenotfound' ) );
		}
		$this->assertSame( $before, $database->getLayerSetForAdoption( $row ) );
		$this->assertSame( 1, (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )
			->from( 'layer_sets' )->where( [ 'ls_img_name' => $name ] )->caller( __METHOD__ )->fetchField() );
	}

	/**
	 * @covers \MediaWiki\Extension\Layers\Security\LegacyAuthorMetadata
	 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersList
	 */
	public function testLegacyResponsesRecheckHiddenAuthorMetadataWithoutChangingRows(): void {
		$file = $this->upload( 'Legacy-author-' . wfRandomString( 8 ) . '.png' );
		$visibleRow = $this->saveSet( $file, 'Author_set', 1, 'Published visible contribution' );
		$hiddenRow = $this->saveSet( $file, 'Author_set', 2, 'Published retained contribution' );
		$slidePrefix = 'AuthorSlide' . wfRandomString( 8 );
		$hiddenSlide = $this->saveSlide( $slidePrefix . 'Hidden', 'Author_set', 'Retained slide' );
		$this->saveSlide( $slidePrefix . 'Visible', 'Author_set', 'Visible slide' );
		$hiddenUser = $this->getMutableTestUser()->getUser();
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$this->overrideConfigValue( 'LayersSlidesEnable', true );
		$this->getDb()->newUpdateQueryBuilder()->update( 'layer_sets' )
			->set( [ 'ls_user_id' => $hiddenUser->getId() ] )
			->where( [ 'ls_id' => [ $hiddenRow, $hiddenSlide ] ] )->caller( __METHOD__ )->execute();
		$info = fn ( array $params ): array => $this->doApiRequest( [
			'action' => 'layersinfo', 'filename' => $file->getName()
		] + $params, null, false, $reader )[0]['layersinfo'];
		$list = function () use ( $reader, $slidePrefix ): array {
			$context = new RequestContext();
			$context->setAuthority( $reader );
			$context->setRequest( new FauxRequest( [ 'action' => 'layerslist', 'prefix' => $slidePrefix,
				'maxage' => 3600, 'smaxage' => 3600 ] ) );
			$api = new ApiMain( $context, true );
			$api->execute();
			$this->assertSame( 'private', $api->getCacheMode() );
			return array_column( $api->getResult()->getResultData( null, [ 'Strip' => 'all' ] )['layerslist']['slides'],
				null, 'name' );
		};

		$before = $info( [ 'setname' => 'Author_set' ] );
		$this->assertSame( $hiddenUser->getId(), (int)$before['layerset']['userId'] );
		$beforeRows = array_column( $before['set_revisions'], null, 'ls_id' );
		$this->assertSame( $hiddenUser->getName(), $beforeRows[$hiddenRow]['ls_user_name'] );
		$this->assertSame( $this->actor->getName(), $beforeRows[$visibleRow]['ls_user_name'] );
		$this->assertSame( $hiddenUser->getName(), $list()[$slidePrefix . 'Hidden']['createdBy'] );

		// Hide only the synthetic account inside the native isolated test database.
		$this->getServiceContainer()->getDatabaseBlockStore()->insertBlockWithParams( [
			'target' => new UserBlockTarget( $hiddenUser ), 'by' => $this->actor,
			'reason' => 'Disposable hidden-author fixture', 'expiry' => 'infinity', 'hideName' => true,
			'enableAutoblock' => false
		] );
		$unknown = wfMessage( 'layers-unknown-user' )->inContentLanguage()->text();
		$after = $info( [ 'setname' => 'Author_set' ] );
		$this->assertSame( 0, (int)$after['layerset']['userId'] );
		$this->assertSame( $before['layerset']['data'], $after['layerset']['data'] );
		$afterRows = array_column( $after['set_revisions'], null, 'ls_id' );
		$this->assertSame( 0, (int)$afterRows[$hiddenRow]['ls_user_id'] );
		$this->assertSame( $unknown, $afterRows[$hiddenRow]['ls_user_name'] );
		$this->assertSame( $beforeRows[$visibleRow], $afterRows[$visibleRow] );
		$this->assertSame( 0, (int)$after['named_sets'][0]['latest_user_id'] );
		$this->assertSame( $unknown, $after['named_sets'][0]['latest_user_name'] );

		foreach ( [
			[],
			[ 'layersetid' => $hiddenRow ],
			[ 'sourcewitness' => LegacyRowSelection::sourceWitness( $file ) ]
		] as $selection ) {
			$result = $info( $selection );
			$this->assertSame( 0, (int)$result['layerset']['userId'] );
			$this->assertStringNotContainsString( $hiddenUser->getName(), json_encode( $result ) );
		}
		$slides = $list();
		$this->assertSame( 0, (int)$slides[$slidePrefix . 'Hidden']['createdById'] );
		$this->assertSame( 0, (int)$slides[$slidePrefix . 'Hidden']['modifiedById'] );
		$this->assertSame( $unknown, $slides[$slidePrefix . 'Hidden']['createdBy'] );
		$this->assertSame( $unknown, $slides[$slidePrefix . 'Hidden']['modifiedBy'] );
		$this->assertSame( $this->actor->getId(), (int)$slides[$slidePrefix . 'Visible']['createdById'] );
		$this->assertSame( $this->actor->getName(), $slides[$slidePrefix . 'Visible']['modifiedBy'] );
		$slideInfo = $this->doApiRequest( [ 'action' => 'layersinfo',
			'slidename' => $slidePrefix . 'Hidden' ], null, false, $reader )[0]['layersinfo'];
		$this->assertSame( 0, (int)$slideInfo['layerset']['userId'] );
		$this->assertSame( $unknown, $slideInfo['all_layersets'][0]['ls_user_name'] );
		$this->assertSame( 0, (int)$slideInfo['named_sets'][0]['latest_user_id'] );
		$stored = $this->getDb()->newSelectQueryBuilder()->select( 'ls_user_id' )->from( 'layer_sets' )
			->where( [ 'ls_id' => [ $hiddenRow, $hiddenSlide ] ] )->caller( __METHOD__ )->fetchFieldValues();
		$this->assertSame( [ $hiddenUser->getId(), $hiddenUser->getId() ], array_map( 'intval', $stored ) );
	}

	/** @covers \MediaWiki\Extension\Layers\Action\EditLayersAction */
	public function testDirectEditorChecksTheActualFileRedirectTarget(): void {
		$file = $this->upload( 'Legacy-editor-target-' . wfRandomString( 8 ) . '.png' );
		$source = $file->getTitle();
		$alias = Title::makeTitle( NS_FILE, 'Legacy-editor-alias-' . wfRandomString( 8 ) . '.png' );
		$this->assertStatusGood( $this->editPage( $alias, '#REDIRECT [[' . $source->getPrefixedText() . ']]' ) );
		$this->runDeferredUpdates();
		$repoGroup = $this->getServiceContainer()->getRepoGroup();
		$repo = $repoGroup->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		// The test transaction has not committed the native redirect cache invalidation.
		// Expire its exact fixture key in this isolated LocalRepo's own cache.
		$key = $repo->getSharedCacheKey( 'file-redirect', md5( $alias->getDBkey() ) );
		$key = $key !== false ? $key : $repo->getLocalCacheKey( 'file-redirect', md5( $alias->getDBkey() ) );
		$cache = TestingAccessWrapper::newFromObject( $repo )->wanCache;
		$cache->delete( $key, 0 );
		$cache->clearProcessCache();
		$resolved = $repoGroup->findFile( $alias, [ 'latest' => true ] );
		$this->assertInstanceOf( File::class, $resolved, 'The isolated native redirect must resolve.' );
		$this->assertSame( $file->getName(), $resolved->getName() );
		$actor = $this->actor;
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		$action = function ( bool $allow ) use ( $actor, $source, $alias ) {
			$authority = $this->createMock( Authority::class );
			$authority->method( 'getUser' )->willReturn( $actor->getUser() );
			$authority->method( 'isAllowed' )->willReturnCallback(
				static fn ( $right ) => $actor->isAllowed( $right ) );
			$authority->method( 'definitelyCan' )->willReturnCallback(
				static fn ( $right, $title ) => $actor->definitelyCan( $right, $title ) );
			$authority->method( 'authorizeRead' )->willReturnCallback(
				static fn ( $right, $title ) => ( $allow || !$title->equals( $source ) ) &&
					$actor->authorizeRead( $right, $title ) );
			$context = new RequestContext();
			$context->setTitle( $alias );
			$context->setAuthority( $authority );
			$context->setLanguage( 'en' );
			$request = new FauxRequest( [ 'action' => 'editlayers' ] );
			$request->setRequestURL( '/index.php' );
			$context->setRequest( $request );
			( new EditLayersAction( Article::newFromTitle( $alias, $context ), $context ) )->show();
			return $context->getOutput();
		};
		$allowed = $action( true )->getJsConfigVars()['wgLayersEditorInit'];
		$this->assertSame( $file->getName(), $allowed['filename'] );
		$this->assertSame( $file->getSha1(), $allowed['sourceSha1'] );
		$denied = $action( false );
		$this->assertArrayNotHasKey( 'wgLayersEditorInit', $denied->getJsConfigVars() );
		$this->assertStringNotContainsString( $file->getName(), $denied->getHTML() );
	}
}
