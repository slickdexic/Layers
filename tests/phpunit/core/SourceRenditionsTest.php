<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiMain;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Api\ApiLayersRead;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PageReadService;
use MediaWiki\Extension\Layers\Revision\SourceRenditions;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Permissions\Authority;
use MediaWiki\Request\FauxRequest;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/RealAssetTestCase.php';

/**
 * Readers receive core renditions of the exact pinned source version, never of the latest upload.
 * @covers \MediaWiki\Extension\Layers\Revision\SourceRenditions
 * @covers \MediaWiki\Extension\Layers\Revision\PageReadService
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedPilot
 * @group Database
 */
class SourceRenditionsTest extends RealAssetTestCase {
	private function reader(): PageReadService {
		return new PageReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$this->resolver, new SourceRenditions( $this->getServiceContainer()->getUrlUtils() ) );
	}

	/** @return array [ owner page, revision ID, old image, old PDF, actor ] for a document pinned to replaced versions */
	private function pinnedToReplacedVersions(): array {
		$actor = $this->actor();
		$page = $this->getNonexistingTestPage();
		$image = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', 'File:Rendition.png' );
		$pdf = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf', 'File:Rendition.pdf' );
		$document = $this->buildDocument( [
			$this->makeSlideSurface(),
			$this->makeImageSurface( 'image', 'Image', 'File:Rendition.png', $image->getTimestamp(),
				$image->getSha1() ),
			$this->makePdfSurface( 'pdf', 'Page two', 'File:Rendition.pdf', $pdf->getTimestamp(), $pdf->getSha1(), 2 )
		] );
		$revisionId = $this->publisher->publish( $page->getTitle(), $actor, 0, $document, 'Pinned',
			new WikitextContent( 'Owner' ) );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image-replacement.png', 'File:Rendition.png',
			'20260907120000' );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			'File:Rendition.pdf', '20260907120000' );
		return [ $page, $revisionId, $image, $pdf, $actor ];
	}

	public function testRenditionsComeFromTheExactArchivedVersions(): void {
		[ $page, $revisionId, $image, $pdf, $actor ] = $this->pinnedToReplacedVersions();
		$bundle = $this->reader()->read( $page->getTitle(), $revisionId, $actor );
		$this->assertSame( [ 'image', 'pdf' ], array_keys( $bundle['sourceRenditions'] ) );
		$resolved = $this->resolver->resolve( new LayersDocumentContent(
			json_encode( $bundle['snapshot'] ) ), $actor );
		$this->assertTrue( $resolved['image']->isOld() );
		$this->assertTrue( $resolved['pdf']->isOld() );

		$still = $bundle['sourceRenditions']['image'];
		// The 1x1 bitmap is never upscaled, so core serves the archived original itself at display size.
		$this->assertSame( $still['width'], $still['height'] );
		$this->assertStringContainsString( '/archive/', $still['url'] );
		$this->assertStringNotContainsString( '/thumb/', $still['url'] );
		$this->assertStringContainsString( $resolved['image']->getArchiveName(), rawurldecode( $still['url'] ) );

		$pdfRendition = $bundle['sourceRenditions']['pdf'];
		$this->assertMatchesRegularExpression( '#^https?://#', $pdfRendition['url'] );
		$this->assertStringContainsString( '/thumb/archive/', $pdfRendition['url'] );
		$this->assertStringContainsString( 'page2-', $pdfRendition['url'] );
		$this->assertStringContainsString( $resolved['pdf']->getArchiveName(), rawurldecode( $pdfRendition['url'] ) );
		// Page 2 of the pinned PDF is portrait (208x416 handler pixels); the rendition keeps its aspect.
		$this->assertLessThan( $pdfRendition['height'], $pdfRendition['width'] );

		$pageId = $page->getTitle()->getArticleID( IDBAccessObject::READ_LATEST );
		$bound = $this->reader()->readBoundSurfaces( $page->getTitle(), $revisionId, [
			'v1:' . $pageId . ':pdf', 'v1:' . $pageId . ':presentation'
		], $actor );
		$this->assertSame( $pdfRendition + [ 'archived' => true ],
			$bound['v1:' . $pageId . ':pdf']['source'] );
		$this->assertArrayNotHasKey( 'source', $bound['v1:' . $pageId . ':presentation'] );
	}

	public function testArchivedPdfOriginalRemainsAvailableToTheExactReaderWithoutARendition(): void {
		[ $page, $revisionId, , $pdf, $actor ] = $this->pinnedToReplacedVersions();
		$owner = $page->getTitle();
		$binding = 'v1:' . $owner->getArticleID( IDBAccessObject::READ_LATEST ) . ':pdf';
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->method( 'forSurface' )->willThrowException( new \DomainException( 'layers-source-unavailable' ) );
		$reader = new PageReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$this->resolver, $renditions );
		$this->assertSame( [], $reader->readBoundSurfaces( $owner, $revisionId, [ $binding ], $actor ) );
		$bound = $reader->readBoundSurfaces( $owner, $revisionId, [ $binding ], $actor, true );
		$source = $bound[$binding]['source'];
		$this->assertArrayNotHasKey( 'url', $source );
		$this->assertTrue( $source['exactVersion'] );
		$this->assertTrue( $source['archived'] );
		$this->assertSame( 2, $source['pageCount'] );
		$archived = $this->repo->findFile( $pdf->getTitle(), [
			'time' => $bound[$binding]['surface']['source']['timestamp'], 'latest' => true
		] );
		$this->assertSame( $archived->getWidth( 2 ), $source['width'] );
		$this->assertSame( $archived->getHeight( 2 ), $source['height'] );
		parse_str( parse_url( $source['assetUrl'], PHP_URL_QUERY ), $query );
		$this->assertSame( [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => (string)$revisionId,
			'binding' => $binding, 'archivepreview' => '1' ], $query );
	}

	public function testHiddenVersionYieldsNoRendition(): void {
		[ $page, $revisionId, , , $actor ] = $this->pinnedToReplacedVersions();
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )
			->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => 'Rendition.png' ] )->caller( __METHOD__ )->execute();
		try {
			$this->reader()->read( $page->getTitle(), $revisionId, $actor );
			$this->fail( 'Expected unavailable bundle' );
		} catch ( \DomainException $e ) {
			$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
		}
		// Only the hidden version's drawing disappears from a page view.
		$pageId = $page->getTitle()->getArticleID( IDBAccessObject::READ_LATEST );
		$bound = $this->reader()->readBoundSurfaces( $page->getTitle(), $revisionId, [
			'v1:' . $pageId . ':image', 'v1:' . $pageId . ':pdf'
		], $actor );
		$this->assertSame( [ 'v1:' . $pageId . ':pdf' ], array_keys( $bound ) );
	}

	/** @dataProvider provideRenditionReauthorization */
	public function testReadReauthorizesAfterTransform( bool $bound, string $revocation ): void {
		[ $page, $revisionId, $image, , $actor ] = $this->pinnedToReplacedVersions();
		$services = $this->getServiceContainer();
		$owner = $page->getTitle();
		$pageId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		$state = (object)[ 'transformed' => false, 'renditions' => [] ];
		$authority = $this->createMock( Authority::class );
		$authority->method( 'getUser' )->willReturn( $actor->getUser() );
		$authority->method( 'authorizeRead' )->willReturnCallback( static function ( $right, $title ) use (
			$actor, $owner, $image, $state, $revocation
		): bool {
			if ( $state->transformed &&
				( ( $revocation === 'owner' && $title->equals( $owner ) ) ||
					( $revocation === 'source' && $title->equals( $image->getTitle() ) ) ) ) {
				return false;
			}
			return $actor->authorizeRead( $right, $title );
		} );
		$native = new SourceRenditions( $services->getUrlUtils() );
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->exactly( 2 ) )->method( 'forSurface' )->willReturnCallback(
			static function ( File $file, array $surface ) use ( $native, $state ): array {
				$result = $native->forSurface( $file, $surface );
				$state->renditions[$surface['id']] = $result;
				// Simulate permission revocation while the response is being prepared.
				$state->transformed = true;
				return $result;
			} );
		$reader = new PageReadService( new PageHistoryAccess( $services->getRevisionLookup() ),
			$this->resolver, $renditions );
		if ( !$bound ) {
			try {
				$result = $reader->read( $owner, $revisionId, $authority );
				$this->assertSame( 'none', $revocation, 'A revoked read must never return the whole bundle.' );
				$this->assertSame( $state->renditions, $result['sourceRenditions'] );
				$this->assertCount( 3, $result['snapshot']['surfaces'] );
			} catch ( \DomainException $e ) {
				$this->assertNotSame( 'none', $revocation, 'An unchanged authorized bundle remains readable.' );
				$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
			}
			return;
		}

		// Exercise the Action API's default binding read, where no editor controls are requested.
		$this->overrideConfigValue( 'APIModules', array_replace( $services->getMainConfig()->get( 'APIModules' ), [
			'layersread' => [ 'class' => ApiLayersRead::class, 'factory' => function ( $main, $name ) use (
				$services, $owner, $reader
			) {
				return new ApiLayersRead( $main, $name, $reader, $services->getTitleFactory(),
					PageOwnedScope::newFromServices( $services, [ $owner->getPrefixedDBkey() ] ),
					function ( $owner, $revId, $bindings, $authority, $controls ) use ( $reader ): array {
						$this->assertFalse( $controls );
						return $reader->readBoundSurfaces( $owner, $revId, $bindings, $authority );
					} );
			} ]
		] ) );
		$prefix = 'v1:' . $pageId . ':';
		$request = new FauxRequest( [ 'action' => 'layersread', 'formatversion' => 2,
			'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId,
			'binding' => $prefix . 'presentation|' . $prefix . 'image|' . $prefix . 'pdf' ] );
		$context = new RequestContext();
		$context->setRequest( $request );
		$context->setAuthority( $authority );
		$api = new ApiMain( $context, true );
		$api->execute();
		$bindings = $api->getResult()->getResultData( null, [ 'Strip' => 'all' ] )['layersread']['bindings'];
		$expected = match ( $revocation ) {
			'owner' => [],
			'source' => [ $prefix . 'presentation', $prefix . 'pdf' ],
			default => [ $prefix . 'presentation', $prefix . 'image', $prefix . 'pdf' ]
		};
		$this->assertSame( $expected, array_keys( $bindings ) );
		foreach ( $bindings as $bundle ) {
			$this->assertSame( $revisionId, $bundle['revisionId'] );
			if ( $bundle['surface']['kind'] !== 'slide' ) {
				$this->assertSame( $state->renditions[$bundle['surface']['id']] + [ 'archived' => true ],
					$bundle['source'] );
			}
		}
		$this->assertSame( 'private', $api->getCacheMode() );
	}

	public static function provideRenditionReauthorization(): array {
		return [
			'bound unchanged' => [ true, 'none' ],
			'bound owner revoked' => [ true, 'owner' ],
			'bound source revoked' => [ true, 'source' ],
			'whole unchanged' => [ false, 'none' ],
			'whole owner revoked' => [ false, 'owner' ],
			'whole source revoked' => [ false, 'source' ],
		];
	}

	public function testHistoryViewerReceivesTheRenditionForImageAndPdfSurfaces(): void {
		[ $page, $revisionId, , , $actor ] = $this->pinnedToReplacedVersions();
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $this->repo );
		$this->setService( 'RepoGroup', $repos );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [ $page->getTitle()->getPrefixedDBkey() ] );
		$expected = $this->reader()->read( $page->getTitle(), $revisionId, $actor )['sourceRenditions'];
		$pageId = $page->getTitle()->getArticleID( IDBAccessObject::READ_LATEST );
		$direction = $page->getTitle()->getPageLanguage()->getDir();
		foreach ( [ 'image', 'pdf' ] as $surfaceId ) {
			$view = $pilot->prepareViewer( $page->getTitle()->getPrefixedText(), $revisionId, $surfaceId, $actor );
			$this->assertSame(
				[ 'owner', 'pageId', 'revisionId', 'surface', 'source', 'contentDirection' ],
				array_keys( $view )
			);
			$this->assertSame( $pageId, $view['pageId'] );
			$this->assertSame( $expected[$surfaceId], $view['source'] );
			$this->assertSame( $direction, $view['contentDirection'] );
		}
		$slide = $pilot->prepareViewer( $page->getTitle()->getPrefixedText(), $revisionId, 'presentation', $actor );
		$this->assertArrayNotHasKey( 'source', $slide );
		$this->assertSame( $pageId, $slide['pageId'] );
		$this->assertSame( $direction, $slide['contentDirection'] );
		// Page history links to every drawing kind the viewer can show.
		$this->assertSame( [ 'presentation', 'image', 'pdf' ], array_column(
			$pilot->getHistorySurfaces( $page->getTitle(), $revisionId, $actor ), 'id' ) );
	}
}
