<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiUsageException;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Api\ApiLayersRead;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PageReadService;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use Wikimedia\TestingAccessWrapper;

/**
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersRead
 * @group Database
 * @group API
 */
class ApiLayersReadTest extends \MediaWiki\Tests\Api\ApiTestCase {
	private array $ownerKeys = [];
	private ?PageReadService $reader = null;
	private ?\MediaWiki\Api\ApiMain $apiMain = null;
	/** @var callable|null */
	private $boundReader = null;
	/** @var callable|null */
	private $viewerReader = null;
	private int $bindingMaxAge = 0;

	protected function setUp(): void {
		parent::setUp();
		$s = $this->getServiceContainer();
		$this->overrideConfigValue( 'APIModules', array_replace( $s->getMainConfig()->get( 'APIModules' ), [
			'layersread' => [ 'class' => ApiLayersRead::class, 'factory' => function ( $main, $name ) {
				$this->apiMain = $main;
				// Prove the module overrides an earlier public-cache choice.
				$main->setCacheMode( 'public' );
				$s = $this->getServiceContainer();
				$reader = $this->reader ?? new PageReadService( new PageHistoryAccess( $s->getRevisionLookup() ),
					new SourceVersionResolver( $s->getRepoGroup()->getLocalRepo(), $s->getTitleFactory() ) );
				return new ApiLayersRead( $main, $name, $reader, $s->getTitleFactory(),
					PageOwnedScope::newFromServices( $s, $this->ownerKeys ), $this->boundReader,
					$this->bindingMaxAge, $this->viewerReader );
			} ]
		] ) );
	}

	private function publish(): array {
		$registered = TestingAdmissionRegistration::install( $this );
		$page = $this->getNonexistingTestPage();
		$title = $page->getTitle();
		$this->ownerKeys[] = $title->getPrefixedDBkey();
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers', 'createpage' ] );
		$json = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$id = $registered['publisher']->publish( $title, $user, 0, $json, 'First snapshot',
			new WikitextContent( 'Page-owned test' ) );
		return [ $title, $id, $user ];
	}

	public function testExactHistoricalReadAndNoWriteRightRequired(): void {
		[ $title, $id, $user ] = $this->publish();
		$registered = TestingAdmissionRegistration::install( $this );
		$newId = $registered['publisher']->publish( $title, $user, $id,
			'{"schemaVersion":1,"surfaces":[]}', 'Main edit', new WikitextContent( 'Later text' ) );
		$this->assertGreaterThan( $id, $newId );
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'maxage' => 3600, 'smaxage' => 3600 ], null, false, $user )[0]['layersread'];
		$this->assertSame( $id, $result['revisionId'] );
		$this->assertSame( 1, $result['snapshot']['schemaVersion'] );
		$this->assertCount( 1, $result['snapshot']['surfaces'] );
		$this->assertSame( 'Visual ideas — 世界', $result['snapshot']['surfaces'][0]['layers'][0]['text'] );
		$this->assertSame( [], $result['sourceGeometry'] );
		$this->assertSame( [ 'revisionId', 'snapshot', 'sourceGeometry' ], array_keys( $result ) );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
	}

	/** @covers \MediaWiki\Extension\Layers\Revision\InlineLayerLinks */
	public function testBoundLinkTargetsFollowTheDisplayedRevisionAndWikiPolicy(): void {
		$this->overrideConfigValues( [
			'NoFollowLinks' => true, 'NoFollowNsExceptions' => [],
			'NoFollowDomainExceptions' => [ 'example.net' ], 'ExternalLinkTarget' => '_blank',
		] );
		[ $title, $id, $user ] = $this->publish();
		$registered = TestingAdmissionRegistration::install( $this );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$data = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		unset( $data['surfaces'][0]['readingOrder'] );
		$original = $data['surfaces'][0]['layers'][0];
		$binding = 'v1:' . $title->getArticleID() . ':presentation';
		$links = [
			$title->getPrefixedText() . '#Anchor', '#Here', 'MissingInlineTarget', 'https://example.org/manual',
			'https://example.net/guide', '123', 'https://example.org/manual', 'HiddenDestination',
		];
		foreach ( $links as $i => $link ) {
			$data['surfaces'][0]['layers'][$i] = [
				'id' => 'layer' . $i, 'link' => $link, 'visible' => $i !== 7,
			] + $original;
		}
		$revision = $registered['publisher']->publish( $title, $user, $id,
			json_encode( $data ), 'Add links' );
		$next = $registered['publisher']->publish( $title, $user, $revision,
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), 'Remove links' );
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$read = function ( int $rev ) use ( $title, $user, $binding ) {
			$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
				'revid' => $rev, 'binding' => $binding ], null, false, $user )[0]['layersread'];
			return $result['bindings'][$binding];
		};
		$this->assertArrayNotHasKey( 'links', $read( $next ) );
		$bundle = $read( $revision );
		$this->assertSame( $links, array_column( $bundle['surface']['layers'], 'link' ) );
		$byId = array_column( $bundle['links'], null, 'id' );
		$this->assertCount( 7, $byId );
		$this->assertArrayNotHasKey( 'layer7', $byId );
		$this->assertStringEndsWith( '#Anchor', $byId['layer0']['href'] );
		$this->assertFalse( $byId['layer0']['missing'] );
		$this->assertSame( '#Here', $byId['layer1']['href'] );
		$this->assertFalse( $byId['layer1']['missing'] );
		$this->assertStringContainsString( 'redlink=1', $byId['layer2']['href'] );
		$this->assertTrue( $byId['layer2']['missing'] );
		$this->assertSame( 'nofollow noreferrer noopener', $byId['layer3']['rel'] );
		$this->assertSame( 'noreferrer noopener', $byId['layer4']['rel'] );
		$this->assertSame( '_blank', $byId['layer4']['target'] );
		$this->assertStringContainsString( '123', $byId['layer5']['href'] );
		$this->assertSame( $links[3], $byId['layer6']['href'] );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
	}

	/** @covers \MediaWiki\Extension\Layers\Revision\InlineLayerLinks */
	public function testVisiblePhrasesAndHoverTextAreScopedToTheAuthorizedBinding(): void {
		[ $title, $id, $user ] = $this->publish();
		$registered = TestingAdmissionRegistration::install( $this );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$data = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		unset( $data['surfaces'][0]['readingOrder'] );
		$rect = [ 'type' => 'rectangle', 'width' => 82, 'height' => 36, 'x' => 20, 'y' => 30,
			'hoverText' => 'Check inlet', 'hoverOnly' => true ];
		$url = 'https://example.org/manual';
		$box = [ 'type' => 'textbox', 'x' => 40, 'y' => 55, 'width' => 155, 'height' => 63,
			'text' => 'Open manual', 'link' => '#Fallback', 'richText' => [
				[ 'text' => 'Open', 'style' => [ 'link' => '123' ] ],
				[ 'text' => ' man', 'style' => [ 'link' => $url ] ],
				[ 'text' => 'ual', 'style' => [ 'fontWeight' => 'bold', 'link' => $url ] ]
			] ];
		$data['surfaces'][0]['layers'] = [
			[ 'id' => 'words' ] + $box,
			[ 'id' => 'plain' ] + $rect,
			[ 'id' => 'invisible', 'opacity' => 0 ] + $rect,
			[ 'id' => 'suppressed', 'parentGroup' => 'group' ] + $box,
			[ 'id' => 'group', 'type' => 'group', 'visible' => false, 'children' => [ 'suppressed' ] ],
		];
		$revision = $registered['publisher']->publish( $title, $user, $id, json_encode( $data ), 'Add phrases' );
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$binding = 'v1:' . $title->getArticleID() . ':presentation';
		$request = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(), 'revid' => $revision,
			'binding' => $binding ];
		$read = function ( array $params ) use ( $user ) {
			return $this->doApiRequest( $params, null, false, $user )[0]['layersread']['bindings'];
		};
		$links = $read( $request )[$binding]['links'];
		$this->assertCount( 4, $links );
		$this->assertContains( [ 'id' => 'plain', 'hover' => true ], $links );
		$phrases = array_column( $links, 'href', 'phrase' );
		$this->assertSame( $url, $phrases[$url] );
		$this->assertStringContainsString( '123', $phrases[123] );
		$this->assertContains( '#Fallback', array_column( $links, 'href' ) );
		$this->assertArrayNotHasKey( 'links', $read( [ 'revid' => $id ] + $request )[$binding] );
		$this->assertSame( [], $read( [ 'binding' => 'v1:2147483647:presentation' ] + $request ) );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
	}

	public function testBindingReadReturnsOnlyAuthorizedSelectedDrawings(): void {
		[ $title, $id, $user ] = $this->publish();
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$surfaceId = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ) )
			->surfaces[0]->id;
		$binding = 'v1:' . $title->getArticleID() . ':' . $surfaceId;
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => $binding . '|v1:2147483647:' . $surfaceId . '|not-a-binding',
			'smaxage' => 3600 ], null, false, $user )[0]['layersread'];
		$this->assertSame( [ $binding ], array_keys( $result['bindings'] ) );
		$this->assertSame( $id, $result['bindings'][$binding]['revisionId'] );
		$this->assertSame( $surfaceId, $result['bindings'][$binding]['surface']['id'] );
		$this->assertSame( $title->getPrefixedDBkey(), $result['bindings'][$binding]['owner'] );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
		// Nothing available is an empty result, not an error distinguishing the reason.
		$this->assertSame( [], $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => 'v1:2147483647:' . $surfaceId ], null, false, $user )
			[0]['layersread']['bindings'] );
		$this->boundReader = null;
		$this->expectApiErrorCode( 'layers-revision-unavailable' );
		$this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => $binding ], null, false, $user );
	}

	public function testAnonymousBindingReadsRemainPrivateAfterRevisionChanges(): void {
		$this->setGroupPermissions( '*', 'read', true );
		[ $title, $id, $user ] = $this->publish();
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$this->bindingMaxAge = 300;
		$binding = 'v1:' . $title->getArticleID() . ':' . json_decode( file_get_contents(
			__DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ) )->surfaces[0]->id;
		$anon = $this->getServiceContainer()->getUserFactory()->newAnonymous();
		$read = function ( int $revision, array $extra = [] ) use ( $title, $binding, $anon ): array {
			$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
				'revid' => $revision, 'binding' => $binding ] + $extra, null, false, $anon )[0]['layersread'];
			$control = TestingAccessWrapper::newFromObject( $this->apiMain )->mCacheControl;
			return [ array_keys( $result['bindings'] ), $this->apiMain->getCacheMode(), $control ];
		};
		// Neither a client-chosen age nor the legacy setting can make the response public.
		$this->assertSame( [ [ $binding ], 'private', [ 'max-age' => 0, 's-maxage' => 0 ] ],
			$read( $id, [ 'maxage' => 3600, 'smaxage' => 3600 ] ) );

		// Once the revision is no longer current it can be hidden, so reads of it stay private.
		$newId = TestingAdmissionRegistration::install( $this )['publisher']->publish( $title, $user, $id,
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), 'Later snapshot',
			new WikitextContent( 'Later text' ) );
		$this->assertSame( [ [ $binding ], 'private', [ 'max-age' => 0, 's-maxage' => 0 ] ], $read( $id ) );
		$this->assertSame( 'private', $read( $newId )[1] );
		$this->bindingMaxAge = 0;
		$this->assertSame( 'private', $read( $newId )[1] );
	}

	public function testViewerAndControlsAlwaysStayPrivateAndUseCurrentEditAdmission(): void {
		$this->setGroupPermissions( '*', 'read', true );
		[ $title, $id, $user ] = $this->publish();
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$this->viewerReader = [ $pilot, 'prepareFullSizeViewer' ];
		$this->bindingMaxAge = 300;
		$binding = 'v1:' . $title->getArticleID() . ':presentation';
		$request = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(), 'revid' => $id,
			'binding' => $binding, 'maxage' => 3600, 'smaxage' => 3600 ];
		foreach ( [ 'viewer', 'controls' ] as $mode ) {
			$result = $this->doApiRequest( $request + [ $mode => true ], null, false, $user )[0]['layersread'];
			$bundle = $mode === 'viewer' ? $result['viewer'] : $result['bindings'][$binding];
			$this->assertIsString( $bundle['editUrl'] );
			$this->assertStringContainsString( 'surface=presentation', $bundle['editUrl'] );
			$this->assertSame( 'private', $this->apiMain->getCacheMode() );
			$this->assertSame( [ 'max-age' => 0, 's-maxage' => 0 ],
				TestingAccessWrapper::newFromObject( $this->apiMain )->mCacheControl );
		}
		$anon = $this->getServiceContainer()->getUserFactory()->newAnonymous();
		$read = $this->doApiRequest( $request + [ 'viewer' => true ], null, false, $anon )[0]['layersread']['viewer'];
		$this->assertNull( $read['editUrl'] );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
		$this->assertSame( $id, $read['revisionId'] );
		TestingAdmissionRegistration::install( $this )['publisher']->publish( $title, $user, $id,
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), 'Later revision',
			new WikitextContent( 'Later viewer text' ) );
		$old = $this->doApiRequest( $request + [ 'viewer' => true ], null, false, $user )[0]['layersread']['viewer'];
		$this->assertNull( $old['editUrl'] );
		$this->assertSame( $id, $old['revisionId'] );
	}

	public function testViewerRejectsMultipleOrMissingBindingsPrivately(): void {
		[ $title, $id, $user ] = $this->publish();
		$this->viewerReader = static function (): array {
			throw new \LogicException( 'Invalid selection reached viewer reader' );
		};
		foreach ( [ null, 'v1:1:a|v1:1:b' ] as $binding ) {
			try {
				$this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
					'revid' => $id, 'viewer' => true, 'binding' => $binding, 'smaxage' => 3600 ], null, false, $user );
				$this->fail( 'Invalid viewer selection accepted' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'layers-revision-unavailable' ) );
				$this->assertSame( 'private', $this->apiMain->getCacheMode() );
			}
		}
	}

	public function testInlineControlsRespectReaderPermissionsAndHistoricalRevisions(): void {
		$this->setGroupPermissions( '*', 'read', true );
		[ $title, $id, $user ] = $this->publish();
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), $this->ownerKeys );
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$binding = 'v1:' . $title->getArticleID() . ':presentation';
		$request = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => $binding, 'controls' => true ];
		$read = fn ( $actor, array $params ) =>
			$this->doApiRequest( $params, null, false, $actor )[0]['layersread']['bindings'][$binding];
		$this->assertNotEmpty( $read( $user, $request )['editUrl'] );
		$this->overrideUserPermissions( $user, [ 'read' ] );
		$this->assertNull( $read( $user, $request )['editUrl'] );
		$anon = $this->getServiceContainer()->getUserFactory()->newAnonymous();
		$this->assertNull( $read( $anon, $request )['editUrl'] );
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers', 'createpage' ] );
		$newId = TestingAdmissionRegistration::install( $this )['publisher']->publish( $title, $user, $id,
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), 'Later snapshot',
			new WikitextContent( 'Later text' ) );
		$this->assertNull( $read( $user, $request )['editUrl'] );
		$request['revid'] = $newId;
		$this->assertNotEmpty( $read( $user, $request )['editUrl'] );
		$this->assertSame( 'private', $this->apiMain->getCacheMode() );
	}

	public function testEditPreparationCannotReturnViewerDataAfterReadRevocation(): void {
		[ $title, $id, $user ] = $this->publish();
		$pilot = new class( $this->getServiceContainer(), $this->ownerKeys ) extends PageOwnedPilot {
			/** @var callable */
			public $afterPrepare;

			public function prepareEditor( string $ownerText, int $revisionId, string $surfaceId,
				\MediaWiki\Permissions\Authority $authority, ?int $targetPage = null, bool $exactPdf = false
			): array {
				$result = parent::prepareEditor( $ownerText, $revisionId, $surfaceId, $authority, $targetPage );
				( $this->afterPrepare )();
				return $result;
			}
		};
		$pilot->afterPrepare = function () use ( $id ): void {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
				->set( [ 'rev_deleted' => \MediaWiki\Revision\RevisionRecord::DELETED_TEXT ] )
				->where( [ 'rev_id' => $id ] )->caller( 'J114J edit preparation revocation fixture' )->execute();
		};
		$this->boundReader = [ $pilot, 'prepareBoundViewers' ];
		$this->viewerReader = [ $pilot, 'prepareFullSizeViewer' ];
		$request = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(), 'revid' => $id,
			'binding' => 'v1:' . $title->getArticleID() . ':presentation' ];
		try {
			$result = $this->doApiRequest( $request + [ 'controls' => true ], null, false, $user )[0]['layersread'];
			$this->assertSame( [], $result['bindings'] );
			$this->assertSame( 'private', $this->apiMain->getCacheMode() );
		} finally {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => 0 ] )
				->where( [ 'rev_id' => $id ] )->caller( __METHOD__ )->execute();
		}
		$this->expectApiErrorCode( 'layers-revision-unavailable' );
		$this->doApiRequest( $request + [ 'viewer' => true ], null, false, $user );
	}

	public function testHiddenHistoricalContentIsUnavailable(): void {
		[ $title, $id, $user ] = $this->publish();
		$registered = TestingAdmissionRegistration::install( $this );
		$newId = $registered['publisher']->publish( $title, $user, $id,
			'{"schemaVersion":1,"surfaces":[]}', 'Later snapshot' );
		$this->assertGreaterThan( $id, $newId );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => \MediaWiki\Revision\RevisionRecord::DELETED_TEXT ] )
			->where( [ 'rev_id' => $id ] )->caller( __METHOD__ )->execute();
		$this->expectApiErrorCode( 'layers-revision-unavailable' );
		$this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id ], null, false, $user );
	}

	public function testUnavailableSourceDoesNotExposeDiagnostics(): void {
		$this->ownerKeys = [ 'Pilot' ];
		$this->reader = $this->createMock( PageReadService::class );
		$this->reader->expects( $this->once() )->method( 'read' )
			->willThrowException( new \DomainException( 'private source path' ) );
		try {
			$this->doApiRequest( [ 'action' => 'layersread', 'owner' => 'Pilot', 'revid' => 1 ] );
			$this->fail( 'Unavailable source accepted' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'layers-revision-unavailable' ) );
			$this->assertStringNotContainsString( 'private source path', $e->getMessage() );
			$this->assertSame( 'private', $this->apiMain->getCacheMode() );
		}
	}

	/** @dataProvider provideEarlyFailures */
	public function testEarlyFailureNeverReads( string $case, string $code ): void {
		$this->reader = $this->createMock( PageReadService::class );
		$this->reader->expects( $this->never() )->method( 'read' );
		$params = [ 'action' => 'layersread', 'owner' => 'Pilot', 'revid' => 1 ];
		$this->ownerKeys = [ 'Pilot' ];
		switch ( $case ) {
			case 'empty-scope':
				$this->ownerKeys = [];
				break;
			case 'outside-scope':
				$params['owner'] = 'Another';
				break;
			case 'fragment':
				$params['owner'] = 'Pilot#Section';
				break;
			case 'special':
				$params['owner'] = 'Special:Version';
				break;
			case 'missing-owner':
				unset( $params['owner'] );
				break;
			case 'missing-revision':
				unset( $params['revid'] );
				break;
			case 'zero':
				$params['revid'] = 0;
				break;
			case 'negative':
				$params['revid'] = -1;
				break;
			case 'overflow':
				$params['revid'] = 2147483648;
				break;
		}
		$this->expectApiErrorCode( $code );
		$this->doApiRequest( $params );
	}

	public static function provideEarlyFailures(): array {
		return [
			[ 'empty-scope', 'layers-revision-unavailable' ],
			[ 'outside-scope', 'layers-revision-unavailable' ], [ 'fragment', 'layers-revision-unavailable' ],
			[ 'special', 'layers-revision-unavailable' ], [ 'missing-owner', 'missingparam' ],
			[ 'missing-revision', 'missingparam' ], [ 'zero', 'outofrange' ],
			[ 'negative', 'outofrange' ], [ 'overflow', 'outofrange' ]
		];
	}

	public function testWrongOwnerDoesNotFallBack(): void {
		[ $title, $id ] = $this->publish();
		$other = $this->getExistingTestPage()->getTitle();
		$this->ownerKeys[] = $other->getPrefixedDBkey();
		$this->expectApiErrorCode( 'layers-revision-unavailable' );
		$this->doApiRequest( [ 'action' => 'layersread', 'owner' => $other->getPrefixedText(), 'revid' => $id ] );
	}

	public function testOperationalErrorsAreRedacted(): void {
		$this->ownerKeys = [ 'Pilot' ];
		$this->reader = $this->createMock( PageReadService::class );
		$this->reader->method( 'read' )->willThrowException( new \RuntimeException( 'secret diagnostic' ) );
		try {
			$this->doApiRequest( [ 'action' => 'layersread', 'owner' => 'Pilot', 'revid' => 1 ] );
			$this->fail( 'Operational exception accepted' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'layers-reading-failed' ) );
			$this->assertStringNotContainsString( 'secret diagnostic', $e->getMessage() );
		}
	}

}
