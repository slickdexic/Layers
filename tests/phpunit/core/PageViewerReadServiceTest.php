<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageReadService;
use MediaWiki\Extension\Layers\Revision\PageViewerReadService;
use MediaWiki\Extension\Layers\Revision\SourceRenditions;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\FileRepo\File\OldLocalFile;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;

require_once __DIR__ . '/RealAssetTestCase.php';

/**
 * @covers \MediaWiki\Extension\Layers\Revision\PageReadService
 * @covers \MediaWiki\Extension\Layers\Revision\PageViewerReadService
 * @covers \MediaWiki\Extension\Layers\Revision\SourceRenditions
 * @group Database
 */
class PageViewerReadServiceTest extends RealAssetTestCase {
	private function reader( ?SourceRenditions $renditions = null ): PageViewerReadService {
		$services = $this->getServiceContainer();
		return new PageViewerReadService( new PageHistoryAccess( $services->getRevisionLookup() ),
			$this->resolver, $renditions ?? new SourceRenditions( $services->getUrlUtils() ),
			'/custom/rest.php/layers/v0/pdf' );
	}

	private function publishSurfaces( array $surfaces ): array {
		$owner = $this->getExistingTestPage()->getTitle();
		$actor = $this->actor();
		$revision = $this->publisher->publish( $owner, $actor, $owner->getLatestRevID(),
			$this->buildDocument( $surfaces ), 'Viewer test snapshot' );
		return [ $owner, $revision, $actor, 'v1:' . $owner->getArticleID() . ':' . $surfaces[0]['id'] ];
	}

	private function pdf( string $name = 'Viewer.pdf' ): array {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'File:' . $name );
		return [ $file, $this->makePdfSurface( 'first', 'ABC', 'File:' . $name,
			$file->getTimestamp(), $file->getSha1() ) ];
	}

	public function testOptInAddsOriginalAssetRoutesToPrivateInlineAndViewerData(): void {
		[ , $pdf ] = $this->pdf();
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', 'File:Viewer.png' );
		$image = $this->makeImageSurface( 'image', 'Raster', 'File:Viewer.png',
			$file->getTimestamp(), $file->getSha1() );
		[ $owner, $revision, $actor, $imageBinding ] = $this->publishSurfaces( [ $image, $pdf ] );
		$pdfBinding = 'v1:' . $owner->getArticleID() . ':first';
		$bindings = [ $imageBinding, $pdfBinding ];
		$services = $this->getServiceContainer();
		$inline = new PageReadService( new PageHistoryAccess( $services->getRevisionLookup() ),
			$this->resolver, new SourceRenditions( $services->getUrlUtils() ) );
		$ordinary = $inline->readBoundSurfaces( $owner, $revision, $bindings, $actor );
		$verified = $inline->readBoundSurfaces( $owner, $revision, $bindings, $actor, true );
		foreach ( [ 'image' => $imageBinding, 'pdf' => $pdfBinding ] as $kind => $binding ) {
			$expected = $ordinary[$binding]['source'];
			$this->assertArrayNotHasKey( 'assetUrl', $expected );
			$source = $verified[$binding]['source'];
			$this->assertSame( $expected['url'], $source['url'] );
			$this->assertTrue( $source['exactVersion'] );
			$this->assertStringEndsWith( '/layers/v0/' . $kind,
				parse_url( $source['assetUrl'], PHP_URL_PATH ) );
			parse_str( parse_url( $source['assetUrl'], PHP_URL_QUERY ), $query );
			$this->assertSame( [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => (string)$revision,
				'binding' => $binding ], $query );
			if ( $kind === 'pdf' ) {
				$this->assertSame( 2, $source['pageCount'] );
			}
		}
		$normalViewer = $this->reader()->read( $owner, $revision, $imageBinding, $actor );
		$verifiedViewer = $this->reader()->read( $owner, $revision, $imageBinding, $actor, null, true );
		$this->assertArrayNotHasKey( 'assetUrl', $normalViewer['source'] );
		$this->assertSame( $verified[$imageBinding]['source']['assetUrl'], $verifiedViewer['source']['assetUrl'] );
		$this->assertTrue( $verifiedViewer['source']['exactVersion'] );
	}

	public function testGroupPreservesPayloadNamesAndExactPageWithoutOtherFileAccess(): void {
		[ $file, $first ] = $this->pdf();
		$second = $first;
		$second['id'] = 'second';
		$second['source']['page'] = 2;
		$second['layers'] = [ [ 'id' => 'note', 'type' => 'text', 'text' => 'Second-page payload' ] ];
		$second['readingOrder'] = [ 'note' ];
		[ $otherFile, $other ] = $this->pdf( 'OtherViewer.pdf' );
		$other['id'] = 'other-file';
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $first, $second, $other ] );
		$authority = $this->createMock( Authority::class );
		$authority->method( 'authorizeRead' )->willReturnCallback(
			static fn ( $right, $title ): bool => $title->getPrefixedDBkey() !== 'File:OtherViewer.pdf' );
		$result = $this->reader()->read( $owner, $revision, $binding, $authority );
		$this->assertEquals( [ [ 'page' => 1, 'surface' => $first ], [ 'page' => 2, 'surface' => $second ] ],
			$result['pages'] );
		$this->assertSame( 2, $result['pageCount'] );
		$this->assertSame( 'ABC', $result['label'] );
		$secondBinding = 'v1:' . $owner->getArticleID() . ':second';
		$this->assertSame( 2, $this->reader()->read( $owner, $revision, $secondBinding, $actor )['initialPage'] );
		parse_str( parse_url( $result['source']['url'], PHP_URL_QUERY ), $query );
		$this->assertSame( [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => (string)$revision,
			'binding' => $binding ], $query );
		$this->assertSame( '/custom/rest.php/layers/v0/pdf', parse_url( $result['source']['url'], PHP_URL_PATH ) );
		$this->assertTrue( $result['source']['exactVersion'] );
		$this->assertStringNotContainsString( $file->getUrl(), $result['source']['url'] );
	}

	public function testArchivedGroupAndEmptyPageSurviveNewUploadAndOwnerRevision(): void {
		[ $file, $surface ] = $this->pdf();
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		$before = $this->reader()->read( $owner, $revision, $binding, $actor );
		$this->assertCount( 1, $before['pages'] );
		$this->assertSame( 2, $before['pageCount'] );
		$currentPage = $this->reader()->read( $owner, $revision, $binding, $actor, 2 );
		$this->assertSame( 2, $currentPage['targetPage'] );
		$this->assertSame( 2, $currentPage['display']['page'] );
		$this->assertArrayNotHasKey( 'archived', $currentPage['display']['rendition'] );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			'File:Viewer.pdf', '20260906130000', 'Replace source' );
		$this->publisher->publish( $owner, $actor, $revision,
			$this->buildDocument( [] ), 'Remove current layers' );
		$this->assertSame( $before, $this->reader()->read( $owner, $revision, $binding, $actor ) );
		$archivePage = $this->reader()->read( $owner, $revision, $binding, $actor, 2 );
		$this->assertSame( $currentPage['display']['source'], $archivePage['display']['source'] );
		$this->assertSame( $currentPage['display']['canvas'], $archivePage['display']['canvas'] );
		$this->assertSame( $currentPage['pages'], $archivePage['pages'] );
		$this->assertArrayNotHasKey( 'archived', $archivePage['display']['rendition'] );
		$this->assertStringContainsString( '/archive/', $archivePage['display']['rendition']['url'] );
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->never() )->method( 'forSurface' );
		$rawPage = $this->reader( $renditions )->read( $owner, $revision, $binding, $actor, 2, true, true );
		$this->assertSame( $archivePage['display']['source'], $rawPage['display']['source'] );
		$this->assertSame( $archivePage['display']['canvas'], $rawPage['display']['canvas'] );
		$this->assertSame( $archivePage['pages'], $rawPage['pages'] );
		$this->assertArrayNotHasKey( 'rendition', $rawPage['display'] );
		$this->assertTrue( $rawPage['source']['archived'] );
		$this->assertTrue( $rawPage['source']['exactVersion'] );
		$this->assertSame( $rawPage['source']['url'], $rawPage['source']['assetUrl'] );
		parse_str( parse_url( $rawPage['source']['url'], PHP_URL_QUERY ), $rawQuery );
		$this->assertSame( [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => (string)$revision,
			'binding' => $binding, 'archivepreview' => '1' ], $rawQuery );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => RevisionRecord::DELETED_TEXT ] )->where( [ 'rev_id' => $revision ] )
			->caller( __METHOD__ )->execute();
		$this->expectException( \DomainException::class );
		$this->reader()->read( $owner, $revision, $binding, $actor );
	}

	public function testInlineRenditionKeepsItsExactArchivedPdfPage(): void {
		[ , $surface ] = $this->pdf();
		$surface['source']['page'] = 2;
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		$services = $this->getServiceContainer();
		$reader = new PageReadService( new PageHistoryAccess( $services->getRevisionLookup() ),
			$this->resolver, new SourceRenditions( $services->getUrlUtils() ) );
		$current = $reader->readBoundSurface( $owner, $revision, $binding, $actor );
		$this->assertArrayNotHasKey( 'archived', $current['source'] );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			'File:Viewer.pdf', '20260906130000', 'Replace inline source' );
		$archive = $reader->readBoundSurface( $owner, $revision, $binding, $actor );
		$this->assertTrue( $archive['source']['archived'] );
		$this->assertNotSame( $current['source']['url'], $archive['source']['url'] );
		$this->assertSame( $current['source']['width'], $archive['source']['width'] );
		$this->assertSame( $current['source']['height'], $archive['source']['height'] );
		$this->assertSame( $current['surface']['source'], $archive['surface']['source'] );
	}

	/** @dataProvider provideChangedArchiveLocation */
	public function testInlineRenditionRejectsAnUploadThatMovesDuringRendering( string $change ): void {
		[ , $surface ] = $this->pdf();
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		[ $initial, $after ] = $this->filesAroundRendition( $change, 'first' );
		$sources = $this->createMock( SourceVersionResolver::class );
		$sources->expects( $this->exactly( 2 ) )->method( 'resolveIndividually' )->willReturnOnConsecutiveCalls(
			[ 'first' => $initial ], $after
		);
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->once() )->method( 'forSurface' )->with( $initial, $surface )
			->willReturn( [ 'url' => 'https://wiki.test/thumb/original.jpg', 'width' => 64, 'height' => 48 ] );
		$reader = new PageReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$sources, $renditions );
		$this->assertSame( [], $reader->readBoundSurfaces( $owner, $revision, [ $binding ], $actor ) );
	}

	public function testFullSizeViewConfirmsTheExactArchivedImage(): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', 'File:Viewer.png' );
		$surface = $this->makeImageSurface( 'image', 'ABC', 'File:Viewer.png',
			$file->getTimestamp(), $file->getSha1() );
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		$current = $this->reader()->read( $owner, $revision, $binding, $actor );
		$this->assertArrayNotHasKey( 'archived', $current['source'] );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image-replacement.png',
			'File:Viewer.png', '20260906130000', 'Replace Viewer image' );
		$archived = $this->reader()->read( $owner, $revision, $binding, $actor );
		$this->assertTrue( $archived['source']['archived'] );
		$this->assertNotSame( $current['source']['url'], $archived['source']['url'] );
		$this->assertSame( $current['source']['width'], $archived['source']['width'] );
		$this->assertSame( $current['source']['height'], $archived['source']['height'] );
		$this->assertSame( $current['pages'], $archived['pages'] );
	}

	/** @dataProvider provideChangedArchiveLocation */
	public function testFullSizeViewRefusesAnImageThatMovesDuringRendering( string $change ): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', 'File:Viewer.png' );
		$surface = $this->makeImageSurface( 'image', 'ABC', 'File:Viewer.png',
			$file->getTimestamp(), $file->getSha1() );
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		[ $initial, $after ] = $this->filesAroundRendition( $change, 'image' );
		$sources = $this->createMock( SourceVersionResolver::class );
		$sources->expects( $this->exactly( 2 ) )->method( 'resolve' )->willReturnOnConsecutiveCalls(
			[ 'image' => $initial ], $after
		);
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->once() )->method( 'forSurface' )->with( $initial, $surface, true )
			->willReturn( [ 'url' => 'https://wiki.test/thumb/original.jpg', 'width' => 64, 'height' => 48 ] );
		$reader = new PageViewerReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$sources, $renditions, '/custom/rest.php/layers/v0/pdf' );
		$this->expectException( \DomainException::class );
		$this->expectExceptionMessage( 'layers-revision-unavailable' );
		$reader->read( $owner, $revision, $binding, $actor );
	}

	/** @dataProvider provideChangedArchiveLocation */
	public function testEmptyPdfPageRefusesASourceThatMovesDuringRendering( string $change ): void {
		[ , $surface ] = $this->pdf();
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		[ $initial, $after ] = $this->filesAroundRendition( $change, 'first' );
		$initial->method( 'pageCount' )->willReturn( 2 );
		$initial->method( 'getWidth' )->with( 2 )->willReturn( 64 );
		$initial->method( 'getHeight' )->with( 2 )->willReturn( 48 );
		$sources = $this->createMock( SourceVersionResolver::class );
		$sources->expects( $this->exactly( 2 ) )->method( 'resolve' )->willReturnOnConsecutiveCalls(
			[ 'first' => $initial ], $after
		);
		$expected = [
			'kind' => 'pdf',
			'source' => array_replace( $surface['source'], [ 'page' => 2 ] ),
			'canvas' => [ 'width' => 64, 'height' => 48 ]
		];
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->once() )->method( 'forSurface' )->with( $initial, $expected )
			->willReturn( [ 'url' => 'https://wiki.test/thumb/page2-original.jpg', 'width' => 64, 'height' => 48 ] );
		$reader = new PageViewerReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$sources, $renditions, '/custom/rest.php/layers/v0/pdf' );
		$this->expectException( \DomainException::class );
		$this->expectExceptionMessage( 'layers-revision-unavailable' );
		$reader->read( $owner, $revision, $binding, $actor, 2 );
	}

	private function filesAroundRendition( string $change, string $id ): array {
		$initial = $this->createMock( $change === 'to archive' ? LocalFile::class : OldLocalFile::class );
		$fresh = $this->createMock( $change === 'to current' ? LocalFile::class : OldLocalFile::class );
		$initial->method( 'getPath' )->willReturn( 'mwstore://example/original' );
		$initial->method( 'getUrl' )->willReturn( '/media/original' );
		$fresh->method( 'getPath' )->willReturn(
			$change === 'path' ? 'mwstore://example/moved' : 'mwstore://example/original' );
		$fresh->method( 'getUrl' )->willReturn(
			$change === 'url' ? '/media/moved' : '/media/original' );
		return [ $initial, $change === 'visibility' ? [] : [ $id => $fresh ] ];
	}

	public static function provideChangedArchiveLocation(): array {
		return [ [ 'path' ], [ 'url' ], [ 'to archive' ], [ 'to current' ], [ 'visibility' ] ];
	}

	public function testSlideNeedsNoFileAndForeignBindingsAreRefused(): void {
		$surface = $this->makeSlideSurface();
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		$result = $this->reader()->read( $owner, $revision, $binding, $actor );
		$this->assertEquals( [ [ 'page' => 1, 'surface' => $surface ] ], $result['pages'] );
		$this->assertNull( $result['source'] );
		$this->assertSame( 1, $result['pageCount'] );
		foreach ( [ 'v1:2147483647:presentation', 'v1:' . $owner->getArticleID() . ':missing', 'bad' ] as $wrong ) {
			try {
				$this->reader()->read( $owner, $revision, $wrong, $actor );
				$this->fail( 'Foreign or invalid binding accepted' );
			} catch ( \DomainException $e ) {
				$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
			}
		}
	}

	/** @dataProvider providePostTransformDenial */
	public function testImageUsesNativeSizeAndRepeatsReadAdmissionAfterTransform( bool $fileOnly ): void {
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', 'File:Viewer.png' );
		$surface = $this->makeImageSurface( 'image', 'ABC', 'File:Viewer.png',
			$file->getTimestamp(), $file->getSha1() );
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $surface ] );
		$result = $this->reader()->read( $owner, $revision, $binding, $actor );
		$this->assertSame( $file->getWidth(), $result['source']['width'] );
		$this->assertSame( $file->getHeight(), $result['source']['height'] );
		$admitted = true;
		$authority = $this->createMock( Authority::class );
		$authority->method( 'authorizeRead' )->willReturnCallback( static function ( $right, $title ) use (
			&$admitted, $fileOnly
		): bool {
			return $admitted || ( $fileOnly && $title->getNamespace() !== NS_FILE );
		} );
		$renditions = $this->createMock( SourceRenditions::class );
		$renditions->expects( $this->once() )->method( 'forSurface' )->with( $this->anything(), $surface, true )
			->willReturnCallback( static function () use ( &$admitted, $result ): array {
				$admitted = false;
				return $result['source'];
			} );
		$this->expectException( \DomainException::class );
		$this->reader( $renditions )->read( $owner, $revision, $binding, $authority );
	}

	public static function providePostTransformDenial(): array {
		return [ 'owner denied' => [ false ], 'file denied' => [ true ] ];
	}

	public function testConflictingUploadPinsNeverAssembleAndIndividualReadsStayAvailable(): void {
		[ $file, $first ] = $this->pdf();
		$changed = $this->getNewTempDirectory() . '/changed.pdf';
		file_put_contents( $changed, file_get_contents( __DIR__ . '/../../fixtures/assets/test-multipage.pdf' ) .
			"\n% Different upload bytes\n" );
		$new = $this->uploadFixtureFile( $changed,
			'File:Viewer.pdf', '20260906130000', 'Separate upload' );
		$second = $this->makePdfSurface( 'second', 'ABC', 'File:Viewer.pdf',
			$new->getTimestamp(), $new->getSha1(), 2 );
		$this->assertNotSame( $first['source']['timestamp'], $second['source']['timestamp'] );
		[ $owner, $revision, $actor, $binding ] = $this->publishSurfaces( [ $first, $second ] );
		// Existing per-surface access is preserved; the new assembly has no caller yet.
		$reader = new PageReadService( new PageHistoryAccess( $this->getServiceContainer()->getRevisionLookup() ),
			$this->resolver );
		$this->assertEquals( $first, $reader->readBoundSurface( $owner, $revision, $binding, $actor )['surface'] );
		$this->assertEquals( $second, $reader->readBoundSurface( $owner, $revision,
			'v1:' . $owner->getArticleID() . ':second', $actor )['surface'] );
		$this->expectException( \DomainException::class );
		$this->reader()->read( $owner, $revision, $binding, $actor );
	}
}
