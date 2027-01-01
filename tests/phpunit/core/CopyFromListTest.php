<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Revision\NewPageDrawing;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\SpecialPages\SpecialCopyLayersDrawing;
use MediaWiki\Output\OutputPage;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * The editor's list of other pages' drawings, and copying one of them as a new drawing of this page (D1, HIST-5).
 * @covers \MediaWiki\Extension\Layers\Revision\DrawingCatalog
 * @covers \MediaWiki\Extension\Layers\Revision\PageDrawingCopy
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersDrawings
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialCopyLayersDrawing
 * @group Database
 * @group API
 */
class CopyFromListTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		// Configure permissions before installing services and publication admission.
		$this->setGroupPermissions( '*', 'read', true );
		$this->setGroupPermissions( '*', 'editlayers', false );
		$this->setUpMigration();
		$this->setContentLang( 'en' );
	}

	/**
	 * @param string $name
	 * @return array [ Title, publication revision, document JSON ]
	 */
	private function pageWithDrawing( string $name ): array {
		$fixture = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$title = Title::newFromText( $name );
		$revision = $this->doApiRequestWithToken( [ 'action' => 'layerspublish', 'owner' => $title->getPrefixedText(),
			'baserevid' => 0, 'data' => $fixture, 'maintext' => 'Text of ' . $name ], null, $this->actor )[0]
			['layerspublish']['revid'];
		return [ $title, $revision, $fixture ];
	}

	private function latest( Title $title ): int {
		return $title->getLatestRevID( IDBAccessObject::READ_LATEST );
	}

	public function testTheListOffersOtherPagesDrawingsToPeopleWhoCanReadThem(): void {
		[ $source, $sourceRev ] = $this->pageWithDrawing( 'Copy list source' );
		[ $other ] = $this->pageWithDrawing( 'Copy list other' );
		[ $target ] = $this->pageWithDrawing( 'Copy list target' );
		$targetId = $target->getArticleID();

		$found = $this->pilot->searchDrawings( 'Copy list s', $targetId, 10, $this->actor );
		$this->assertSame( [ [ $source->getPrefixedText(), $source->getArticleID(), $sourceRev ] ],
			array_map( static fn ( $p ) => [ $p['title']->getPrefixedText(), $p['pageId'], $p['revisionId'] ],
				$found ) );
		$this->assertSame( [ [ 'Welcome Slide', 'slide' ] ],
			array_map( static fn ( $d ) => [ $d['label'], $d['kind'] ], $found[0]['drawings'] ) );

		// Empty search lists recent pages; the page being edited and pages without a match are left out.
		$all = array_map( static fn ( $p ) => $p['title']->getPrefixedText(),
			$this->pilot->searchDrawings( '', $targetId, 10, $this->actor ) );
		$this->assertContains( $source->getPrefixedText(), $all );
		$this->assertContains( $other->getPrefixedText(), $all );
		$this->assertNotContains( $target->getPrefixedText(), $all );
		$this->assertSame( [], $this->pilot->searchDrawings( 'No such prefix', $targetId, 10, $this->actor ) );
		$this->assertCount( 1, $this->pilot->searchDrawings( '', $targetId, 1, $this->actor ) );

		// A page the reader may not read is not listed, and is not reported as missing either.
		$this->setTemporaryHook( 'getUserPermissionsErrors',
			static function ( $title, $user, $action, &$result ) use ( $source ) {
				if ( $action === 'read' && $title->equals( $source ) ) {
					$result = false;
					return false;
				}
				return true;
			} );
		$this->assertSame( [], $this->pilot->searchDrawings( 'Copy list s', $targetId, 10, $this->actor ) );
		$this->assertSame( [], $this->pilot->searchDrawings( 'Copy list s', $targetId, 10,
			$this->getServiceContainer()->getUserFactory()->newAnonymous() ) );
	}

	public function testAPickedDrawingBecomesANewDrawingOfThisPageAndRecordsItsSource(): void {
		[ $source, $sourceRev, $fixture ] = $this->pageWithDrawing( 'Copy pick source' );
		[ $target ] = $this->pageWithDrawing( 'Copy pick target' );
		$targetId = $target->getArticleID();
		$sourceId = $source->getArticleID();
		$base = $this->latest( $target );
		$surfaceId = $this->pilot->searchDrawings( 'Copy pick s', $targetId, 10, $this->actor )[0]['drawings'][0]['id'];

		$preview = $this->pilot->previewListCopy( $targetId, $base, $sourceId, $surfaceId, $sourceRev, $this->actor );
		$this->assertSame( 'Welcome Slide', $preview['sourceLabel'] );
		$this->assertSame( [ 'kind' => 'slide' ], $preview['media'] );
		$this->assertSame( [ 'Welcome Slide 2', $sourceRev ], [ $preview['label'], $preview['sourceRevision'] ],
			'the target already has a drawing of that name' );
		$this->assertSame( $base, $this->latest( $target ), 'a preview writes nothing' );

		$copied = $this->pilot->copyListDrawing( $targetId, $base, $sourceId, $surfaceId, $sourceRev, $this->actor,
			'for the handout' );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $copied );
		$this->assertSame( 'Text of Copy pick target', $revision->getContent( 'main' )->getText(),
			'the page text is untouched' );
		$this->assertSame( 'Copied the layer set “Welcome Slide 2” from [[:' . $source->getPrefixedText() .
			"]] (revision $sourceRev): for the handout", $revision->getComment()->text );
		$surfaces = $this->surfaces( $revision );
		$original = json_decode( ( new LayersDocumentContent( $fixture ) )->getCanonicalText(), true )['surfaces'][0];
		$this->assertSame( [ 'Welcome Slide', 'Welcome Slide 2' ], array_column( $surfaces, 'label' ) );
		$this->assertSame( NewPageDrawing::surfaceId( $targetId, $base, 'Welcome Slide 2' ), $surfaces[1]['id'] );
		$this->assertSame( $original['layers'], $surfaces[1]['layers'] );
		$this->assertSame( $sourceRev, $this->latest( $source ), 'the source is unchanged' );

		// A stale confirmation, this page itself and a malformed drawing ID are refused.
		foreach ( [
			[ $targetId, $base, $sourceId, $surfaceId, 'layers-edit-conflict' ],
			[ $targetId, $copied, $targetId, $surfaceId, 'layers-copy-source-unavailable' ],
			[ $targetId, $copied, $sourceId, 'no such drawing', 'layers-copy-source-unavailable' ],
			[ $targetId, $copied, $sourceId, 'missing-drawing', 'layers-copy-source-unavailable' ]
		] as [ $page, $revisionId, $fromPage, $fromSurface, $code ] ) {
			try {
				$this->pilot->copyListDrawing( $page, $revisionId, $fromPage, $fromSurface, $sourceRev,
					$this->actor, '' );
				$this->fail( "Expected $code" );
			} catch ( PublicationException $e ) {
				$this->assertSame( $code, $e->getMessage() );
			}
		}
		$this->assertSame( $copied, $this->latest( $target ) );

		// Somebody who cannot read the source cannot copy it.
		$this->setTemporaryHook( 'getUserPermissionsErrors',
			static function ( $title, $user, $action, &$result ) use ( $source ) {
				if ( $action === 'read' && $title->equals( $source ) ) {
					$result = false;
					return false;
				}
				return true;
			} );
		$this->expectException( PublicationException::class );
		$this->pilot->copyListDrawing( $targetId, $copied, $sourceId, $surfaceId, $sourceRev, $this->actor, '' );
	}

	public function testTheListIsAnApiForEditorsOnly(): void {
		[ $source ] = $this->pageWithDrawing( 'Copy api source' );
		[ $target ] = $this->pageWithDrawing( 'Copy api target' );
		$result = $this->doApiRequest( [ 'action' => 'layersdrawings', 'search' => 'Copy api s',
			'exclude' => $target->getArticleID() ], null, false, $this->actor )[0]['layersdrawings']['pages'];
		$picker = $this->doApiRequest( [ 'action' => 'layersdrawings', 'purpose' => 'picker',
			'search' => 'Copy api s', 'exclude' => $target->getArticleID() ], null, false, $this->actor )[0];
		$entry = $picker['layersdrawings']['pages'][0]['drawings'][0];
		$this->assertArrayHasKey( 'media', $entry );
		unset( $entry['media'] );
		$this->assertSame( $result[0]['drawings'][0], $entry );
		$this->assertSame( [ $source->getPrefixedText(), $source->getArticleID() ],
			[ $result[0]['title'], $result[0]['pageid'] ] );
		$this->assertSame( [ 'Welcome Slide', 'slide' ],
			[ $result[0]['drawings'][0]['label'], $result[0]['drawings'][0]['kind'] ] );

		$this->expectApiErrorCode( 'permissiondenied' );
		$this->doApiRequest( [ 'action' => 'layersdrawings', 'search' => 'Copy api s' ], null, false,
			$this->getServiceContainer()->getUserFactory()->newAnonymous() );
	}

	/** Execute the real native confirmation, optionally posting its own CSRF token. */
	private function visit( array $params, bool $posted = false, bool $withToken = true ): OutputPage {
		$context = new RequestContext();
		$request = new FauxRequest( $params, $posted );
		$request->setRequestURL( '/index.php' );
		$context->setRequest( $request );
		$context->setTitle( Title::newFromText( 'Special:CopyLayersDrawing' ) );
		$context->setUser( $this->actor );
		$context->setLanguage( 'en' );
		if ( $posted && $withToken ) {
			$request->setVal( 'wpEditToken', $context->getCsrfTokenSet()->getToken()->toString() );
		}
		$special = new SpecialCopyLayersDrawing( $this->pilot, $this->getServiceContainer()->getTitleFactory() );
		$special->setContext( $context );
		$special->execute( '' );
		return $context->getOutput();
	}

	public function testConfirmedListAndDirectCopiesRedirectToDistinctCurrentOwnerURLs(): void {
		[ $source, $sourceRev ] = $this->pageWithDrawing( 'Copy redirect source' );
		[ $listTarget, $listBase ] = $this->pageWithDrawing( 'Copy redirect list target' );
		$directTarget = $this->getNonexistingTestPage()->getTitle();
		$embed = "{{#Slide:{$source->getArticleID()}:Welcome Slide}}";
		$this->assertStatusGood( $this->editPage( $directTarget, $embed ) );
		$directBase = $this->latest( $directTarget );
		$surfaceId = $this->pilot->searchDrawings( 'Copy redirect s', $listTarget->getArticleID(), 10,
			$this->actor )[0]['drawings'][0]['id'];
		$forgedMarker = str_repeat( 'f', 32 );
		$markers = [];
		foreach ( [
			[ $listTarget, $listBase, [
				'sourcepage' => (string)$source->getArticleID(), 'sourcesurface' => $surfaceId
			], 2 ],
			[ $directTarget, $directBase, [ 'start' => '0', 'expected' => $embed ], 1 ]
		] as [ $target, $base, $selection, $expectedCount ] ) {
			$id = $target->getArticleID();
			$params = $selection + [ 'pageid' => (string)$id, 'revid' => (string)$base,
				'sourcerev' => (string)$sourceRev, 'layerspostsave' => $forgedMarker ];
			$before = (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )->from( 'revision' )
				->where( [ 'rev_page' => $id ] )->caller( __METHOD__ )->fetchField();
			$shown = $this->visit( $params );
			$this->assertSame( '', $shown->getRedirect() );
			$this->assertMatchesRegularExpression( '/<a href="' . preg_quote( $target->getLocalURL(), '/' ) .
				'"[^>]*role="button"/', $shown->getHTML(), 'Cancel returns without a new query marker' );
			$this->assertStringNotContainsString( 'name="layerspostsave"', $shown->getHTML() );
			$refused = $this->visit( $params + [ 'wpnote' => 'No token' ], true, false );
			$this->assertSame( '', $refused->getRedirect() );
			$this->assertSame( $base, $this->latest( $target ) );

			$done = $this->visit( $params + [ 'wpnote' => 'Confirmed copy' ], true );
			$url = $done->getRedirect();
			parse_str( (string)parse_url( $url, PHP_URL_QUERY ), $query );
			$marker = $query['layerspostsave'] ?? '';
			$this->assertIsString( $marker );
			$this->assertMatchesRegularExpression( '/^[a-f0-9]{32}$/D', $marker );
			$this->assertNotSame( $forgedMarker, $marker );
			$this->assertSame( $target->getFullURL( [ 'layerspostsave' => $marker ] ), $url );
			$markers[] = $marker;
			$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $target );
			$this->assertSame( $base, $revision->getParentId() );
			$this->assertCount( $expectedCount, $this->surfaces( $revision ) );
			$repeat = $this->visit( $params + [ 'wpnote' => 'Stale copy' ], true );
			$this->assertSame( '', $repeat->getRedirect() );
			$this->assertSame( $revision->getId(), $this->latest( $target ) );
			$this->assertSame( $before + 1, (int)$this->getDb()->newSelectQueryBuilder()->select( 'COUNT(*)' )
				->from( 'revision' )->where( [ 'rev_page' => $id ] )->caller( __METHOD__ )->fetchField() );
		}
		$this->assertCount( 2, array_unique( $markers ) );
		$this->assertSame( $sourceRev, $this->latest( $source ) );
	}

	public function testCopyReturnUrlFailureCannotPublish(): void {
		[ $source, $sourceRev ] = $this->pageWithDrawing( 'Copy unavailable return source' );
		[ $target, $base ] = $this->pageWithDrawing( 'Copy unavailable return target' );
		$id = $target->getArticleID();
		$surfaceId = $this->pilot->searchDrawings( 'Copy unavailable return s', $id, 10,
			$this->actor )[0]['drawings'][0]['id'];
		$preview = $this->pilot->previewListCopy( $id, $base, $source->getArticleID(), $surfaceId, $sourceRev,
			$this->actor );
		$owner = $this->createMock( Title::class );
		$owner->method( 'getNamespace' )->willReturn( $target->getNamespace() );
		$owner->method( 'getDBkey' )->willReturn( $target->getDBkey() );
		$owner->method( 'getWikiId' )->willReturn( $target->getWikiId() );
		$owner->method( 'getPrefixedText' )->willReturn( $target->getPrefixedText() );
		$owner->method( 'getLocalURL' )->willReturn( $target->getLocalURL() );
		$owner->expects( $this->once() )->method( 'getFullURL' )
			->with( $this->callback( static fn ( array $query ) =>
				isset( $query['layerspostsave'] ) && preg_match( '/^[a-f0-9]{32}$/D', $query['layerspostsave'] ) ) )
			->willThrowException( new \RuntimeException( 'Synthetic return URL failure' ) );
		$preview['owner'] = $owner;
		$this->pilot = $this->createMock( PageOwnedPilot::class );
		$this->pilot->method( 'previewListCopy' )->willReturn( $preview );
		$this->pilot->expects( $this->never() )->method( 'copyListDrawing' );
		$out = $this->visit( [ 'pageid' => (string)$id, 'revid' => (string)$base,
			'sourcepage' => (string)$source->getArticleID(), 'sourcesurface' => $surfaceId,
			'sourcerev' => (string)$sourceRev, 'wpnote' => 'Must not publish' ], true );
		$this->assertSame( '', $out->getRedirect() );
		$this->assertStringNotContainsString( 'name="layerspostsave"', $out->getHTML() );
		$this->assertSame( $base, $this->latest( $target ) );
		$this->assertSame( $sourceRev, $this->latest( $source ) );
	}

	public function testTheConfirmationPageTakesASourcePageAndDrawing(): void {
		[ $source, $sourceRev ] = $this->pageWithDrawing( 'Copy form source' );
		[ $target ] = $this->pageWithDrawing( 'Copy form target' );
		$surfaceId = $this->pilot->searchDrawings( 'Copy form s', $target->getArticleID(), 10, $this->actor )[0]
			['drawings'][0]['id'];
		$params = [ 'pageid' => (string)$target->getArticleID(), 'sourcepage' => (string)$source->getArticleID(),
			'sourcesurface' => $surfaceId, 'sourcerev' => (string)$sourceRev ];
		$html = $this->visit( $params )->getHTML();
		$this->assertStringContainsString( '“Welcome Slide” (slide)', $html );
		$this->assertStringContainsString( 'named “Welcome Slide 2”', $html );
		$this->assertStringContainsString( 'name="revid" type="hidden" value="' . $this->latest( $target ) . '"',
			$html );
		$this->assertStringContainsString( 'name="sourcesurface" type="hidden" value="' . $surfaceId . '"', $html );

		$this->assertStringNotContainsString( 'name="sourcepage"',
			$this->visit( [ 'sourcesurface' => 'x y' ] + $params )->getHTML(), 'a malformed drawing ID is refused' );
		$this->assertSame( $sourceRev, $this->latest( $source ) );
	}
}
