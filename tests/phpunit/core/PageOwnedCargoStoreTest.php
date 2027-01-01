<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Cargo\PageOwnedCargoStore;
use MediaWiki\Extension\Layers\Revision\PageDrawingSearchText;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/RealAssetTestCase.php';

/**
 * Check the two report projections and the shared publication hold.
 * @covers \CheckLayersSharedReports
 * @covers \MediaWiki\Extension\Layers\Cargo\PageOwnedCargoStore
 * @covers \MediaWiki\Extension\Layers\Revision\PageDrawingSearchText
 * @covers \MediaWiki\Extension\Layers\Revision\PageHistoryAccess
 * @group Database
 */
class PageOwnedCargoStoreTest extends RealAssetTestCase {
	protected function setUp(): void {
		parent::setUp();
		$this->setGroupPermissions( '*', 'read', true );
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $this->repo );
		$this->setService( 'RepoGroup', $repos );
	}

	/** @return array [ title, first revision, second revision ] */
	private function owner( ?object $document = null ): array {
		$title = $this->getNonexistingTestPage()->getTitle();
		$this->overrideConfigValues( [ 'LayersPageDrawingNamespaces' => null ] );
		$editor = $this->actor();
		$document ??= json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ) );
		$first = $this->publisher->publish( $title, $editor, 0, json_encode( $document ), 'First',
			new WikitextContent( '{{#layers_cargo_store:_table=Layers_test_drawings}}' ) );
		$document->surfaces[0]->layers[0]->text = "Valve = open\nCheck twice";
		$second = $this->publisher->publish( $title, $editor, $first, json_encode( $document ), 'Second' );
		return [ $title, $first, $second ];
	}

	private function rows( Title $title, int $revisionId ): array {
		return PageOwnedCargoStore::rows( $this->parserForRevision( $title, $revisionId ) );
	}

	private function parserForRevision( Title $title, ?int $revisionId, ?ParserOptions $options = null ): Parser {
		$parser = $this->getServiceContainer()->getParserFactory()->create();
		$parser->startExternalParse( $title, $options ?? ParserOptions::newFromAnon(), Parser::OT_HTML, true,
			$revisionId );
		return $parser;
	}

	/** @return array Two members of one PDF set and the same set name on a separate file */
	private function pdfSurfaces(): array {
		$fixture = __DIR__ . '/../../fixtures/assets/test-multipage.pdf';
		$fileName = 'File:Cargo-manual-' . wfRandomString( 8 ) . '.pdf';
		$otherFileName = 'File:Cargo-appendix-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->uploadFixtureFile( $fixture, $fileName );
		$otherFile = $this->uploadFixtureFile( $fixture, $otherFileName );
		$pageTwo = $this->makePdfSurface( 'manual-2', 'Review', $fileName, $file->getTimestamp(), $file->getSha1(), 2 );
		$pageOne = $this->makePdfSurface( 'manual-1', 'Review', $fileName, $file->getTimestamp(), $file->getSha1(), 1 );
		$appendix = $this->makePdfSurface( 'appendix-2', 'Review', $otherFileName,
			$otherFile->getTimestamp(), $otherFile->getSha1(), 2 );
		$note = [ 'id' => 'note', 'type' => 'text', 'x' => 20, 'y' => 30, 'fontSize' => 24 ];
		$pageTwo['layers'] = [ $note + [ 'text' => 'Unused plain text',
			'richText' => [ [ 'text' => '  Original ' ], [ 'text' => 'page two  ' ] ] ] ];
		$pageOne['layers'] = [ $note + [ 'text' => 'Page one control' ] ];
		$appendix['layers'] = [ $note + [ 'text' => 'Other file control' ] ];
		return [ $pageTwo, $pageOne, $appendix, $file ];
	}

	public function testRowsDescribeEachStoredSurfaceOfTheParsedRevision(): void {
		[ $title, $first, $second ] = $this->owner();
		$this->assertSame( [ [ 'surface_id' => 'presentation', 'surface_label' => 'Welcome Slide',
			'surface_kind' => 'slide', 'source_file' => '', 'source_page' => '',
			'drawing_text' => 'Visual ideas — 世界' ] ], $this->rows( $title, $first ) );
		$this->assertSame( "Valve = open\nCheck twice", $this->rows( $title, $second )[0]['drawing_text'] );

		// Blank fields are passed too, so Cargo never fills them from the calling template's arguments.
		$fields = [ 'surface_id=presentation', 'surface_label=Welcome Slide', 'surface_kind=slide', 'source_file=',
			'source_page=', "drawing_text=Valve = open\nCheck twice" ];
		$this->assertSame( [ array_merge( [ '_table=Drawings' ], $fields ) ],
			PageOwnedCargoStore::storeArguments( 'Drawings', $this->rows( $title, $second ) ) );
		$this->assertSame( [ $fields ], PageOwnedCargoStore::storeArguments( '', $this->rows( $title, $second ) ) );

		// With Cargo loaded, an ordinary parse displays nothing. Without Cargo, the hook is unregistered.
		$function = '{{#layers_cargo_store:_table=Layers_test_drawings}}';
		$parsed = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$function, $title, ParserOptions::newFromAnon(), true, true, $second );
		$this->assertSame( class_exists( \CargoStore::class ) ? '' : $function,
			trim( strip_tags( $parsed->getContentHolderText() ) ) );
	}

	public function testHistoricalPdfPageTwoKeepsItsTextAndRevision(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$title = $this->getNonexistingTestPage()->getTitle();
		$otherOwner = $this->getNonexistingTestPage()->getTitle();
		$editor = $this->actor();
		[ $pageTwo, $pageOne, $appendix ] = $this->pdfSurfaces();
		$fileName = $pageTwo['source']['fileTitle'];
		$otherFileName = $appendix['source']['fileTitle'];
		$first = $this->publisher->publish( $title, $editor, 0,
			$this->buildDocument( [ $pageTwo, $pageOne, $appendix ] ), 'First PDF revision',
			new WikitextContent( 'PDF owner' ) );

		$otherPageTwo = $pageTwo;
		$otherPageTwo['layers'][0]['richText'] = [ [ 'text' => 'Other owner control' ] ];
		$independent = $this->publisher->publish( $otherOwner, $editor, 0,
			$this->buildDocument( [ $otherPageTwo ] ), 'Independent PDF review',
			new WikitextContent( 'Other PDF owner' ) );

		$pageTwo['layers'][0]['richText'] = [ [ 'text' => 'Revised page two' ] ];
		$second = $this->publisher->publish( $title, $editor, $first,
			$this->buildDocument( [ $pageTwo, $pageOne, $appendix ] ), 'Second PDF revision' );
		$this->assertNotSame( $first, $second );
		$this->assertSame( $second, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );

		$original = $this->parserForRevision( $title, $first );
		$current = $this->parserForRevision( $title, $second );
		$other = $this->parserForRevision( $otherOwner, $independent );
		$this->assertSame( $title->getArticleID(), $original->getRevisionRecordObject()->getPageId() );
		$this->assertSame( $first, $original->getRevisionRecordObject()->getId() );
		$this->assertNotSame( $title->getArticleID(), $other->getRevisionRecordObject()->getPageId() );

		$expectedSurfaces = [
			[ 'surface_id' => 'manual-2', 'surface_label' => 'Review', 'surface_kind' => 'pdf',
				'source_file' => $fileName, 'source_page' => '2', 'drawing_text' => 'Original page two' ],
			[ 'surface_id' => 'manual-1', 'surface_label' => 'Review', 'surface_kind' => 'pdf',
				'source_file' => $fileName, 'source_page' => '1', 'drawing_text' => 'Page one control' ],
			[ 'surface_id' => 'appendix-2', 'surface_label' => 'Review', 'surface_kind' => 'pdf',
				'source_file' => $otherFileName, 'source_page' => '2', 'drawing_text' => 'Other file control' ],
		];
		$this->assertSame( $expectedSurfaces, PageOwnedCargoStore::rows( $original ) );
		$otherSurface = $expectedSurfaces[0];
		$otherSurface['drawing_text'] = 'Other owner control';
		$this->assertSame( [ $otherSurface ], PageOwnedCargoStore::rows( $other ) );
		$expectedSurfaces[0]['drawing_text'] = 'Revised page two';
		$this->assertSame( $expectedSurfaces, PageOwnedCargoStore::rows( $current ) );

		$expectedLayer = [ 'page' => $title->getDBkey(), 'revision' => (string)$first, 'layer_set' => 'Review',
			'kind' => 'pdf', 'layer' => 'note', 'type' => 'text', 'text' => 'Original page two', 'link_target' => '' ];
		$this->assertSame( [
			$expectedLayer,
			array_replace( $expectedLayer, [ 'text' => 'Page one control' ] ),
			array_replace( $expectedLayer, [ 'text' => 'Other file control' ] ),
		], PageOwnedCargoStore::layerRows( $original ) );
		$this->assertSame( [ array_replace( $expectedLayer, [ 'page' => $otherOwner->getDBkey(),
			'revision' => (string)$independent, 'text' => 'Other owner control' ] ) ],
			PageOwnedCargoStore::layerRows( $other ) );
		$expectedLayer['revision'] = (string)$second;
		$this->assertSame( [
			array_replace( $expectedLayer, [ 'text' => 'Revised page two' ] ),
			array_replace( $expectedLayer, [ 'text' => 'Page one control' ] ),
			array_replace( $expectedLayer, [ 'text' => 'Other file control' ] ),
		], PageOwnedCargoStore::layerRows( $current ) );
	}

	public function testAuthorizedSlotDistinguishesIdenticalPdfLayerRows(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$owner = $this->getNonexistingTestPage()->getTitle();
		$otherOwner = $this->getNonexistingTestPage()->getTitle();
		$editor = $this->actor();
		[ $pageTwo, $pageOne, $appendix ] = $this->pdfSurfaces();
		$pageOne['layers'] = $pageTwo['layers'];
		$revision = $this->publisher->publish( $owner, $editor, 0,
			$this->buildDocument( [ $pageTwo, $pageOne, $appendix ] ), 'Identical PDF layers',
			new WikitextContent( 'PDF owner' ) );
		$independent = $this->publisher->publish( $otherOwner, $editor, 0,
			$this->buildDocument( [ $pageOne ] ), 'Independent PDF review', new WikitextContent( 'Other owner' ) );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$access = new PageHistoryAccess( $lookup );
		$reader = $this->getMutableTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$ownerId = $owner->getArticleID();
		$content = $access->read( $owner, $revision, $reader, $ownerId );
		$stored = $content->serialize();
		$rows = PageOwnedCargoStore::layerRows( $this->parserForRevision( $owner, $revision ) );
		$this->assertCount( 3, $rows );
		$this->assertSame( $rows[0], $rows[1] );
		$this->assertSame( [ (string)$revision, 'Review', 'note', 'Original page two' ],
			[ $rows[0]['revision'], $rows[0]['layer_set'], $rows[0]['layer'], $rows[0]['text'] ] );
		$projectMember = static fn ( array $surface ) => [ $surface['id'], $surface['kind'], $surface['label'],
			$surface['source']['fileTitle'], $surface['source']['page'], $surface['layers'][0]['id'],
			PageDrawingSearchText::layerText( $surface ) ];
		$fileName = $pageTwo['source']['fileTitle'];
		$members = array_map( $projectMember, PageDrawingSearchText::surfaces( $content ) );
		$this->assertSame( [
			[ 'manual-2', 'pdf', 'Review', $fileName, 2, 'note', 'Original page two' ],
			[ 'manual-1', 'pdf', 'Review', $fileName, 1, 'note', 'Original page two' ],
			[ 'appendix-2', 'pdf', 'Review', $appendix['source']['fileTitle'], 2, 'note', 'Other file control' ],
		], $members );
		$otherOwnerId = $otherOwner->getArticleID();
		$this->assertNotSame( $ownerId, $otherOwnerId );
		$otherContent = $access->read( $otherOwner, $independent, $reader, $otherOwnerId );
		$otherMembers = array_map( $projectMember, PageDrawingSearchText::surfaces( $otherContent ) );
		$this->assertSame( [ $members[1] ], $otherMembers );
		$this->assertSame( $stored, $access->read( $owner, $revision, $reader, $ownerId )->serialize() );

		$this->overrideConfigValue( 'GroupPermissions', [ '*' => [ 'read' => false ] ] );
		$this->getServiceContainer()->resetServiceForTesting( 'PermissionManager' );
		$denied = $this->getServiceContainer()->getUserFactory()->newAnonymous();
		$this->assertFalse( $denied->authorizeRead( 'read', $owner ) );
		$this->assertHistoryUnavailable( $access, $owner, $revision, $denied );
		// A parser identity alone is not a reader authorization boundary.
		$parser = $this->parserForRevision( $owner, $revision, ParserOptions::newFromUser( $denied ) );
		$this->assertSame( $rows, PageOwnedCargoStore::layerRows( $parser ) );
		$this->assertSame( [ 'Original page two', 'Original page two', 'Other file control' ],
			array_column( PageOwnedCargoStore::rows( $parser ), 'drawing_text' ) );
	}

	public function testUnavailableExplicitRevisionsNeverProjectTheCurrentSlot(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$page = $this->getExistingTestPage();
		$title = $page->getTitle();
		$noSlot = $page->getLatest();
		$editor = $this->actor();
		$surface = $this->makeSlideSurface();
		$first = $this->publisher->publish( $title, $editor, $noSlot, $this->buildDocument( [ $surface ] ),
			'Historical fixture' );
		$surface['layers'][0]['text'] = 'Current visibility control';
		$current = $this->publisher->publish( $title, $editor, $first, $this->buildDocument( [ $surface ] ),
			'Current fixture' );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$access = new PageHistoryAccess( $lookup );
		$stored = $access->read( $title, $first, $editor )->serialize();
		$missing = 2147483647;
		$this->assertNull( $lookup->getRevisionById( $missing, IDBAccessObject::READ_LATEST ) );
		$this->assertFalse( $lookup->getRevisionById( $noSlot )->hasSlot( PageRevisionWriter::SLOT ) );
		$visibility = RevisionRecord::DELETED_TEXT | RevisionRecord::DELETED_RESTRICTED;
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => $visibility ] )
			->where( [ 'rev_id' => $first ] )->caller( __METHOD__ )->execute();
		$this->assertSame( $visibility, $lookup->getRevisionById( $first, IDBAccessObject::READ_LATEST )
			->getVisibility() );

		foreach ( [ 'no slot' => $noSlot, 'missing' => $missing, 'suppressed' => $first ] as $reason => $id ) {
			$parser = $this->parserForRevision( $title, $id );
			$this->assertSame( [], PageOwnedCargoStore::rows( $parser ), $reason );
			$this->assertSame( [], PageOwnedCargoStore::layerRows( $parser ), $reason );
			$this->assertHistoryUnavailable( $access, $title, $id, $editor );
		}
		$this->assertSame( [ 'Current visibility control' ],
			array_column( $this->rows( $title, $current ), 'drawing_text' ) );
		$this->assertSame( [ (string)$current ], array_column(
			PageOwnedCargoStore::layerRows( $this->parserForRevision( $title, $current ) ), 'revision' ) );
		$this->assertSame( $current, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		$this->assertSame( $stored, $lookup->getRevisionById( $first, IDBAccessObject::READ_LATEST )
			->getContent( PageRevisionWriter::SLOT, RevisionRecord::RAW )->serialize() );
	}

	private function assertHistoryUnavailable(
		PageHistoryAccess $access, Title $owner, int $revision, Authority $reader
	): void {
		try {
			$access->read( $owner, $revision, $reader );
			$this->fail( 'Expected unavailable owning-page revision' );
		} catch ( \DomainException $error ) {
			$this->assertSame( 'layers-revision-unavailable', $error->getMessage() );
		}
	}

	public function testReusedParserRechecksExactRevisionBeforeProjectingEitherMode(): void {
		[ $owner, $first, $current ] = $this->owner();
		$parser = $this->parserForRevision( $owner, $first );
		$this->assertSame( $first, $parser->getRevisionRecordObject()->getId() );
		$surfaces = PageOwnedCargoStore::rows( $parser );
		$layers = PageOwnedCargoStore::layerRows( $parser );
		$this->assertCount( 1, $surfaces );
		$this->assertSame( [ (string)$first ], array_column( $layers, 'revision' ) );

		foreach ( [ RevisionRecord::DELETED_TEXT, RevisionRecord::DELETED_TEXT | RevisionRecord::DELETED_RESTRICTED,
			0 ] as $visibility ) {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => $visibility ] )
				->where( [ 'rev_id' => $first ] )->caller( __METHOD__ )->execute();
			$this->assertSame( $visibility ? [] : $surfaces, PageOwnedCargoStore::rows( $parser ) );
			$this->assertSame( $visibility ? [] : $layers, PageOwnedCargoStore::layerRows( $parser ) );
			$this->assertSame( [ (string)$current ], array_column(
				PageOwnedCargoStore::layerRows( $this->parserForRevision( $owner, $current ) ), 'revision' ) );
		}
	}

	private function denyGuestRead( Title $owner ): \Closure {
		$denied = true;
		$this->setTemporaryHook( 'getUserPermissionsErrors', static function ( $title, $user, $action, &$result )
			use ( $owner, &$denied ) {
			if ( $denied && $action === 'read' && !$user->isRegistered() && $title->equals( $owner ) ) {
				$result = [ 'badaccess-group0' ];
				return false;
			}
			return true;
		} );
		return static function () use ( &$denied ) {
			$denied = false;
		};
	}

	public function testPublicSourceDenialWithholdsOnlyTheAffectedPin(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$owner = $this->getNonexistingTestPage()->getTitle();
		[ $pdf, , $other, $file ] = $this->pdfSurfaces();
		$pdf['layers'][0]['link'] = $pdf['source']['fileTitle'];
		$revision = $this->publisher->publish( $owner, $this->actor(), 0,
			$this->buildDocument( [ $pdf, $other ] ), 'PDF pair', new WikitextContent( 'PDF owner' ) );
		$parser = $this->parserForRevision( $owner, $revision,
			ParserOptions::newFromUser( $this->getTestSysop()->getUser() ) );
		$allowed = PageOwnedCargoStore::rows( $parser );
		$before = PageOwnedCargoStore::layerRows( $parser );
		$restore = $this->denyGuestRead( $file->getTitle() );
		$this->assertSame( [ '', $other['source']['fileTitle'] ],
			array_column( PageOwnedCargoStore::rows( $parser ), 'source_file' ) );
		$this->assertSame( [ array_replace( $before[0], [ 'layer_set' => '', 'layer' => '', 'link_target' => '' ] ),
			$before[1] ], PageOwnedCargoStore::layerRows( $parser ) );
		$restore();
		$this->assertSame( $allowed, PageOwnedCargoStore::rows( $parser ) );
		$this->assertSame( $before, PageOwnedCargoStore::layerRows( $parser ) );
	}

	public function testPublicOwnerDenialLeavesIndependentRowsIntact(): void {
		[ $owner, , $current ] = $this->owner();
		[ $other, , $control ] = $this->owner();
		$parser = $this->parserForRevision( $owner, $current,
			ParserOptions::newFromUser( $this->getTestSysop()->getUser() ) );
		$this->assertCount( 1, PageOwnedCargoStore::rows( $parser ) );
		$this->denyGuestRead( $owner );
		$this->assertFalse( $this->getServiceContainer()->getUserFactory()->newAnonymous()
			->authorizeRead( 'read', $owner ) );
		$this->assertSame( [], PageOwnedCargoStore::rows( $parser ) );
		$this->assertSame( [], PageOwnedCargoStore::layerRows( $parser ) );
		$this->assertCount( 1, $this->rows( $other, $control ) );
		$this->assertSame( [ (string)$control ], array_column(
			PageOwnedCargoStore::layerRows( $this->parserForRevision( $other, $control ) ), 'revision' ) );
	}

	public function testMembersOnlyWikiKeepsOrdinaryRowsAndStillChecksArchivedPins(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$owner = $this->getNonexistingTestPage()->getTitle();
		[ $pdf, , , $file ] = $this->pdfSurfaces();
		$revision = $this->publisher->publish( $owner, $this->actor(), 0,
			$this->buildDocument( [ $pdf, $this->makeSlideSurface() ] ), 'Member notes',
			new WikitextContent( 'Member page' ) );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			$pdf['source']['fileTitle'], '20260907120000', 'Replace PDF' );
		$parser = $this->parserForRevision( $owner, $revision );
		$before = PageOwnedCargoStore::rows( $parser );
		$notes = PageOwnedCargoStore::layerRows( $parser );
		$this->setGroupPermissions( '*', 'read', false );
		$this->setGroupPermissions( 'user', 'read', true );
		$this->assertFalse( $this->getServiceContainer()->getUserFactory()->newAnonymous()->isAllowed( 'read' ) );
		$this->assertTrue( $this->getTestUser()->getUser()->authorizeRead( 'read', $owner ) );
		$this->assertSame( $before, PageOwnedCargoStore::rows( $parser ) );
		$this->assertSame( $notes, PageOwnedCargoStore::layerRows( $parser ) );
		$this->setArchivedVisibility( $file, $pdf['source']['timestamp'], File::DELETED_FILE );
		$this->assertSame( [ '', '' ], array_column( PageOwnedCargoStore::rows( $parser ), 'source_file' ) );
		$this->assertSame( [ '', $notes[1]['layer_set'] ],
			array_column( PageOwnedCargoStore::layerRows( $parser ), 'layer_set' ) );
		$this->assertSame( array_column( $notes, 'text' ),
			array_column( PageOwnedCargoStore::layerRows( $parser ), 'text' ) );
	}

	public function testHiddenImagePreservesNoteAndIndependentSlide(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$owner = $this->getNonexistingTestPage()->getTitle();
		$name = 'File:Cargo-image-' . wfRandomString( 8 ) . '.png';
		$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png', $name );
		$image = $this->makeImageSurface( 'image', 'Equipment', $name, $file->getTimestamp(), $file->getSha1() );
		$image['layers'][] = [ 'id' => 'image-note', 'type' => 'text', 'text' => 'Independent checklist',
			'x' => 20, 'y' => 30, 'fontSize' => 24, 'link' => $name ];
		$image['readingOrder'] = [ 'image-note' ];
		$revision = $this->publisher->publish( $owner, $this->actor(), 0,
			$this->buildDocument( [ $image, $this->makeSlideSurface() ] ), 'Image', new WikitextContent( 'Image' ) );
		$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image-replacement.png',
			$name, '20260907120000', 'Replace image' );
		$parser = $this->parserForRevision( $owner, $revision );
		$before = PageOwnedCargoStore::rows( $parser );
		$layers = PageOwnedCargoStore::layerRows( $parser );
		$this->assertSame( $name, $before[0]['source_file'] );
		$this->setArchivedVisibility( $file, $image['source']['timestamp'],
			File::DELETED_FILE | File::DELETED_RESTRICTED );
		$this->assertSame( [ array_replace( $before[0], [ 'surface_id' => '', 'surface_label' => '',
			'source_file' => '', 'source_page' => '' ] ), $before[1] ], PageOwnedCargoStore::rows( $parser ) );
		$this->assertSame( [ array_replace( $layers[0], [ 'layer_set' => '', 'layer' => '', 'link_target' => '' ] ),
			$layers[1] ], PageOwnedCargoStore::layerRows( $parser ) );
		$this->setArchivedVisibility( $file, $image['source']['timestamp'], 0 );
		$this->assertSame( $before, PageOwnedCargoStore::rows( $parser ) );
		$this->assertSame( $layers, PageOwnedCargoStore::layerRows( $parser ) );
	}

	public function testHiddenArchivedPdfWithholdsCargoIdentifiersAndPreservesIndependentText(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$owner = $this->getNonexistingTestPage()->getTitle();
		$editor = $this->actor();
		[ $pageTwo, $pageOne, $appendix, $file ] = $this->pdfSurfaces();
		$fileTitle = $pageTwo['source']['fileTitle'];
		$pageTwo['layers'][0]['link'] = 'Media:' . $file->getName() . '#page=2';
		$pageTwo['layers'][] = [ 'id' => 'manual-source-link', 'type' => 'rectangle', 'x' => 10, 'y' => 10,
			'width' => 80, 'height' => 30, 'visible' => false,
			'link' => 'https://example.test/index.php?title=' . urlencode( str_replace( '_', ' ', $fileTitle ) ) ];
		$otherLink = 'File:Other' . $file->getName();
		$pageOne['layers'][0]['link'] = $otherLink;
		$slide = $this->makeSlideSurface();
		$revision = $this->publisher->publish( $owner, $editor, 0,
			$this->buildDocument( [ $pageTwo, $pageOne, $appendix, $slide ] ), 'Pinned PDF sources',
			new WikitextContent( 'PDF owner' ) );
		$replacement = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
			$fileTitle, '20260907120000', 'Replace PDF source' );
		$this->assertNotSame( $pageTwo['source']['sha1'], $replacement->getSha1() );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$access = new PageHistoryAccess( $lookup );
		$content = $access->read( $owner, $revision, $editor );
		$surfaces = [ 'manual-2', 'manual-1', 'appendix-2' ];
		$visibleFiles = $this->resolver->resolveIndividually( $content, $editor, $surfaces );
		$this->assertSame( $surfaces, array_keys( $visibleFiles ) );
		$readableSurfaces = $this->rows( $owner, $revision );
		$readableLayers = PageOwnedCargoStore::layerRows( $this->parserForRevision( $owner, $revision ) );
		$this->assertSame( [ $fileTitle, $fileTitle, $appendix['source']['fileTitle'], '' ],
			array_column( $readableSurfaces, 'source_file' ) );
		$this->assertSame( [ '2', '1', '2', '' ], array_column( $readableSurfaces, 'source_page' ) );
		$this->assertSame( [ 'note', 'manual-source-link', 'note', 'note', 'title' ],
			array_column( $readableLayers, 'layer' ) );
		$this->setArchivedVisibility( $file, $pageTwo['source']['timestamp'], File::DELETED_FILE );
		$this->assertSame( [ 'appendix-2' ], array_keys( $this->resolver->resolveIndividually( $content, $editor,
			$surfaces ) ) );
		$this->assertTrue( $replacement->isVisible() );
		$parsed = $this->parserForRevision( $owner, $revision,
			ParserOptions::newFromUser( $this->getTestSysop()->getUser() ) );
		$rows = PageOwnedCargoStore::rows( $parsed );
		$withheld = [ 'surface_id' => '', 'surface_label' => '', 'source_file' => '', 'source_page' => '' ];
		$this->assertSame( [ array_replace( $readableSurfaces[0], $withheld ),
			array_replace( $readableSurfaces[1], $withheld ), $readableSurfaces[2], $readableSurfaces[3] ], $rows );
		$this->assertSame( [ 'surface_id=', 'surface_label=', 'surface_kind=pdf', 'source_file=', 'source_page=',
			'drawing_text=Original page two' ], PageOwnedCargoStore::storeArguments( '', $rows )[0] );
		$layers = PageOwnedCargoStore::layerRows( $parsed );
		$this->assertSame( $otherLink, $layers[1]['link_target'] );
		$withheldLayer = [ 'layer_set' => '', 'layer' => '', 'link_target' => '' ];
		$this->assertSame( [ array_replace( $readableLayers[0], $withheldLayer ),
			array_replace( $readableLayers[2], [ 'layer_set' => '', 'layer' => '' ] ),
			$readableLayers[3], $readableLayers[4] ], $layers );
		$this->assertContains( 'link_target=', PageOwnedCargoStore::layerStoreArguments( '', $layers )[0] );
		$this->assertSame( $content->serialize(), $access->read( $owner, $revision, $editor )->serialize() );
		$this->setArchivedVisibility( $file, $pageTwo['source']['timestamp'], 0 );
		$this->assertSame( $readableSurfaces, $this->rows( $owner, $revision ) );
		$this->assertSame( $readableLayers,
			PageOwnedCargoStore::layerRows( $this->parserForRevision( $owner, $revision ) ) );
	}

	private function setArchivedVisibility( File $file, string $timestamp, int $visibility ): void {
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => $visibility ] )
			->where( [ 'oi_name' => $file->getName(), 'oi_timestamp' => $timestamp ] )
			->caller( __METHOD__ )->execute();
		$this->assertSame( 1, $this->getDb()->affectedRows() );
	}

	public function testRowsDuringSaveDescribeTheSavedRevision(): void {
		$this->markTestSkippedIfExtensionNotLoaded( 'Cargo' );
		$settings = \CargoStore::$settings;
		$parse = function ( Title $title, ?int $revisionId = null ): array {
			$parser = $this->parserForRevision( $title, $revisionId );
			$layers = PageOwnedCargoStore::layerRows( $parser );
			return [ array_column( PageOwnedCargoStore::rows( $parser ), 'drawing_text' ),
				array_column( $layers, 'revision' ), array_column( $layers, 'text' ) ];
		};
		// After each save Cargo sets its origin and reparses the saved text with no revision ID, as done here.
		$seen = [];
		$this->setTemporaryHook( 'PageSaveComplete', static function ( $wikiPage ) use ( &$seen, $parse ) {
			\CargoStore::$settings['origin'] = 'page save';
			$seen[] = $parse( $wikiPage->getTitle() );
		}, false );
		try {
			[ $title, $first, $current ] = $this->owner();
			$original = [ [ 'Visual ideas — 世界' ], [ (string)$first ], [ 'Visual ideas — 世界' ] ];
			$updated = [ [ "Valve = open\nCheck twice" ], [ (string)$current ], [ "Valve = open\nCheck twice" ] ];
			$empty = [ [], [], [] ];
			$this->assertSame( [ $original, $updated ], $seen );
			// The table recreation job supplies the template origin and also parses without a revision ID.
			\CargoStore::$settings = [ 'origin' => 'template' ];
			$this->assertSame( $updated, $parse( $title ) );
			$this->assertSame( $original, $parse( $title, $first ) );
			$this->assertSame( $empty, $parse( $title, 2147483647 ) );
			// Ordinary preview starts without a Cargo store origin.
			\CargoStore::$settings = [];
			$this->assertSame( $empty, $parse( $title ) );
			$this->assertSame( $original, $parse( $title, $first ) );
		} finally {
			\CargoStore::$settings = $settings;
		}
	}

	public function testSharedReportsRemainUnpublishedDuringSaveAndPopulation(): void {
		$this->markTestSkippedIfExtensionNotLoaded( 'Cargo' );
		$this->overrideConfigValues( [
			'LayersPageDrawingNamespaces' => null, 'CargoStoreUseTemplateArgsFallback' => true,
		] );
		$settings = \CargoStore::$settings;
		$tableNames = [];
		try {
			$surfaceTable = $this->declareStoreTable( $tableNames, '', [
				'surface_id' => 'String', 'surface_label' => 'String', 'surface_kind' => 'String',
				'source_file' => 'Page', 'source_page' => 'Integer', 'drawing_text' => 'Text',
			] );
			$layerTable = $this->declareStoreTable( $tableNames, '|_rows=layers', [
				'page' => 'String', 'revision' => 'Integer', 'layer_set' => 'String', 'kind' => 'String',
				'layer' => 'String', 'type' => 'String', 'text' => 'Text', 'link_target' => 'Text',
			] );
			$ordinary = $this->declareStoreTable( $tableNames, '', [ 'SOPStep' => 'String' ], true );
			$owner = $this->getNonexistingTestPage()->getTitle();
			[ $pageTwo, $pageOne, , $file ] = $this->pdfSurfaces();
			$fileTitle = $pageTwo['source']['fileTitle'];
			$pageOne['layers'][0]['link'] = 'Public notes';
			$pageTwo['layers'][0]['link'] = $fileTitle;
			$pageTwo['layers'][] = [ 'id' => 'link-only', 'type' => 'rectangle', 'x' => 10, 'y' => 10,
				'width' => 80, 'height' => 30, 'link' => $fileTitle ];
			$wikitext = '{{' . $surfaceTable . '|surface_id=fallback-id|surface_label=fallback-label'
				. '|source_file=File:Fallback.pdf|source_page=98765}}'
				. '{{' . $layerTable . '|layer_set=fallback-set|layer=fallback-layer|link_target=Fallback}}'
				. '{{' . $ordinary . '}}';
			$editor = $this->actor();
			$document = $this->buildDocument( [ $pageTwo, $pageOne, $this->makeSlideSurface() ] );
			$revision = $this->publisher->publish( $owner, $editor, 0, $document, 'Cargo fixture',
				new WikitextContent( $wikitext ) );
			$other = $this->getNonexistingTestPage()->getTitle();
			$control = $this->makeSlideSurface( 'control', 'Public check' );
			$control['layers'][0]['text'] = 'Independent control ready';
			$controlId = $this->publisher->publish( $other, $editor, 0,
				$this->buildDocument( [ $control ] ), 'Control', new WikitextContent( $wikitext ) );
			$this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage-replacement.pdf',
				$fileTitle, '20260907120000', 'Replace PDF source' );

			$rebuild = function ( Title $page ) use ( $tableNames ): void {
				foreach ( $tableNames as $table ) {
					$job = new \CargoPopulateTableJob( $page, [ 'dbTableName' => $table, 'replaceOldRows' => true ] );
					$this->assertTrue( $job->run() );
				}
			};
			$check = function ( int $sets, int $layers ) use (
				$surfaceTable, $layerTable, $ordinary, $owner, $other, &$revision, $controlId
			): void {
				$target = $this->parserForRevision( $owner, $revision );
				$sibling = $this->parserForRevision( $other, $controlId );
				// Prove publication was withheld even when the projections have data.
				$this->assertCount( $sets, array_merge( PageOwnedCargoStore::rows( $target ),
					PageOwnedCargoStore::rows( $sibling ) ) );
				$this->assertCount( $layers, array_merge( PageOwnedCargoStore::layerRows( $target ),
					PageOwnedCargoStore::layerRows( $sibling ) ) );
				$this->assertStoredRows( $surfaceTable, PageOwnedCargoStore::FIELDS, 0, [] );
				$this->assertStoredRows( $layerTable, PageOwnedCargoStore::LAYER_FIELDS, 0, [] );
				$step = [ [ 'SOPStep' => 'Inspect' ] ];
				$this->assertStoredRows( $ordinary, [ 'SOPStep' ], 2, [
					$owner->getArticleID() => $step, $other->getArticleID() => $step,
				] );
			};
			$check( 4, 5 );
			$rebuild( $other );
			$rebuild( $owner );
			$check( 4, 5 );
			$this->setArchivedVisibility( $file, $pageTwo['source']['timestamp'], File::DELETED_FILE );
			$revision = $this->publisher->publish( $owner, $editor, $revision, $document, 'Refresh report',
				new WikitextContent( $wikitext . "\nUpdated instruction" ) );
			$check( 4, 4 );
			for ( $pass = 0; $pass < 2; $pass++ ) {
				$rebuild( $owner );
				$check( 4, 4 );
			}
			$this->setArchivedVisibility( $file, $pageTwo['source']['timestamp'], 0 );
			$rebuild( $owner );
			$check( 4, 5 );

			$restore = $this->denyGuestRead( $owner );
			$rebuild( $owner );
			$check( 1, 1 );
			$restore();
			$rebuild( $owner );
			$check( 4, 5 );
		} finally {
			foreach ( $tableNames as $table ) {
				\SpecialDeleteCargoTable::deleteTable( $table, [], [] );
			}
			\CargoStore::$settings = $settings;
		}
	}

	/** Compare all declared fields, owner identity, duplicate counts and explicit SQL nulls. */
	private function assertStoredRows( string $table, array $fields, int $count, array $owners ): void {
		$expected = [];
		foreach ( $owners as $id => $rows ) {
			foreach ( $rows as $row ) {
				$expected[] = [ '_pageID' => (string)$id ] +
					array_map( static fn ( $value ) => $value === '' ? null : $value, $row );
			}
		}
		$actual = [];
		$result = \CargoUtils::getDB()->newSelectQueryBuilder()->select( array_merge( [ '_pageID' ], $fields ) )
			->from( $table )->caller( __METHOD__ )->fetchResultSet();
		foreach ( $result as $row ) {
			$actual[] = array_map( static fn ( $value ) => $value === null ? null : (string)$value, (array)$row );
		}
		sort( $expected );
		sort( $actual );
		$this->assertCount( $count, $actual );
		$this->assertSame( $expected, $actual );
	}

	private function declareStoreTable(
		array &$tables, string $mode, array $fields, bool $ordinary = false
	): string {
		$table = 'Layers_visibility_' . wfRandomString( 8 );
		$title = Title::makeTitle( NS_TEMPLATE, $table );
		$schema = '';
		foreach ( $fields as $name => $type ) {
			$schema .= "|$name=$type";
		}
		$call = $ordinary ? '#cargo_store:SOPStep=Inspect' : "#layers_cargo_store:$mode";
		$this->editPage( $title, "<noinclude>{{#cargo_declare:_table=$table$schema}}</noinclude>"
			. '<includeonly>{{' . $call . '}}</includeonly>' );
		$this->assertTrue( \CargoUtils::recreateDBTablesForTemplate( $title->getArticleID(), false,
			$this->getTestUser()->getUser(), $table ) );
		$tables[] = $table;
		return $table;
	}

	public function testAnotherPageNeverProjectsThisPagesStoredSurfaces(): void {
		[ , , $second ] = $this->owner();
		$otherTitle = $this->getExistingTestPage()->getTitle();
		$this->assertSame( [], $this->rows( $otherTitle, $second ) );
		$this->assertSame( [], PageOwnedCargoStore::layerRows( $this->parserForRevision( $otherTitle, $second ) ) );
	}

	public function testLayerRowsProjectVisibleTextAndLinksWithoutChangingSetRows(): void {
		$document = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ) );
		$document->surfaces[0]->layers = [
			(object)[ 'id' => 'text-layer', 'type' => 'textbox', 'x' => 10, 'y' => 10, 'width' => 100,
				'height' => 30, 'text' => 'Visible SOP text', 'fontSize' => 16, 'fontFamily' => 'Arial',
				'color' => '#000000' ],
			(object)[ 'id' => 'link-only', 'type' => 'rectangle', 'x' => 120, 'y' => 10, 'width' => 80,
				'height' => 40, 'stroke' => '#000000', 'strokeWidth' => 1, 'fill' => 'transparent',
				'link' => 'Operations/Intake#Procedure', 'visible' => false ],
			(object)[ 'id' => 'hidden-text', 'type' => 'textbox', 'x' => 10, 'y' => 60, 'width' => 100,
				'height' => 30, 'text' => 'Private hidden text', 'fontSize' => 16, 'fontFamily' => 'Arial',
				'color' => '#000000', 'visible' => false ],
			(object)[ 'id' => 'empty-layer', 'type' => 'rectangle', 'x' => 220, 'y' => 10, 'width' => 80,
				'height' => 40, 'stroke' => '#000000', 'strokeWidth' => 1, 'fill' => 'transparent' ],
		];
		$document->surfaces[0]->readingOrder = [ 'text-layer', 'link-only', 'hidden-text', 'empty-layer' ];
		[ $title, $revisionId ] = $this->owner( $document );
		$parser = $this->getServiceContainer()->getParserFactory()->create();
		$parser->startExternalParse( $title, ParserOptions::newFromAnon(), Parser::OT_HTML, true, $revisionId );

		$layerRows = PageOwnedCargoStore::layerRows( $parser );
		$this->assertSame( [
			[
				'page' => $title->getDBkey(), 'revision' => (string)$revisionId, 'layer_set' => 'Welcome Slide',
				'kind' => 'slide', 'layer' => 'text-layer', 'type' => 'textbox', 'text' => 'Visible SOP text',
				'link_target' => '',
			],
			[
				'page' => $title->getDBkey(), 'revision' => (string)$revisionId, 'layer_set' => 'Welcome Slide',
				'kind' => 'slide', 'layer' => 'link-only', 'type' => 'rectangle', 'text' => '',
				'link_target' => 'Operations/Intake#Procedure',
			],
		], $layerRows );

		// The existing mode remains one unchanged row per stored surface for the same exact revision.
		$this->assertSame( [ [ 'surface_id' => 'presentation', 'surface_label' => 'Welcome Slide',
			'surface_kind' => 'slide', 'source_file' => '', 'source_page' => '',
			'drawing_text' => 'Visible SOP text' ] ], PageOwnedCargoStore::rows( $parser ) );

		$this->assertSame( [
			[ '_table=LayerRows', 'page=' . $title->getDBkey(), 'revision=' . $revisionId,
				'layer_set=Welcome Slide', 'kind=slide', 'layer=text-layer', 'type=textbox',
				'text=Visible SOP text', 'link_target=' ],
			[ '_table=LayerRows', 'page=' . $title->getDBkey(), 'revision=' . $revisionId,
				'layer_set=Welcome Slide', 'kind=slide', 'layer=link-only', 'type=rectangle', 'text=',
				'link_target=Operations/Intake#Procedure' ],
		], PageOwnedCargoStore::layerStoreArguments( 'LayerRows', $layerRows ) );
	}

	public function testInventorySeparatesOrdinaryQueriesFromBothStoreModes(): void {
		require_once __DIR__ . '/../../../maintenance/checkLayersSharedReports.php';
		$check = new \CheckLayersSharedReports();
		$ordinary = $this->getNonexistingTestPage()->getTitle();
		$this->editPage( $ordinary, '{{#cargo_query:tables=OrdinarySteps|fields=SOPStep}}' );
		$first = $check->inventory( false );
		$this->assertContains( 'prior-publication-and-cache-review-required', $first['reasons'] );
		$this->assertNotContains( $ordinary->getArticleID(), $first['storePageIds'] );
		$this->assertContains( $ordinary->getArticleID(), $first['possibleQueryPageIds'] );
		$ids = [];
		foreach ( [ '{{#layers_cargo_store:}}', '{{#LAYERS_CARGO_STORE:_table=Notes|_rows=layers}}' ] as $call ) {
			$title = $this->getNonexistingTestPage()->getTitle();
			$this->editPage( $title, $call );
			$ids[] = $title->getArticleID();
		}
		$inventory = $check->inventory( true );
		$this->assertSame( 'hold', $inventory['status'] );
		$this->assertContains( 'store-reference', $inventory['reasons'] );
		$this->assertNotContains( 'inventory-incomplete', $inventory['reasons'] );
		$this->assertSame( [], array_diff( $ids, $inventory['storePageIds'] ) );
	}

	public function testPreviewWarnsOnceAndNeverAddsArticleText(): void {
		$this->markTestSkippedIfExtensionNotLoaded( 'Cargo' );
		$title = $this->getNonexistingTestPage()->getTitle();
		$text = '{{#layers_cargo_store:}}{{#layers_cargo_store:_table=Notes|_rows=layers}}';
		foreach ( [ false, true, false ] as $preview ) {
			$options = ParserOptions::newFromAnon();
			$options->setIsPreview( $preview );
			$output = $this->getServiceContainer()->getParserFactory()->create()->parse( $text, $title, $options );
			$this->assertSame( '', trim( strip_tags( $output->getContentHolderText() ) ) );
			$warnings = [];
			foreach ( $output->getWarningMsgs() as $warning ) {
				$warnings[] = $warning->getKey();
			}
			$this->assertSame( $preview ? [ 'layers-cargo-report-unavailable' ] : [], $warnings );
		}
	}

	public function testUnsupportedLayerRowModeShowsLocalizedError(): void {
		$this->markTestSkippedIfExtensionNotLoaded( 'Cargo' );
		$title = $this->getNonexistingTestPage()->getTitle();
		$parser = $this->getServiceContainer()->getParserFactory()->create();
		$output = $parser->parse( '{{#layers_cargo_store:_rows=secret-unsupported-mode}}', $title,
			ParserOptions::newFromAnon(), true, true );
		$this->assertStringContainsString( 'Unsupported Cargo row mode', $output->getContentHolderText() );
		$this->assertStringNotContainsString( 'secret-unsupported-mode', $output->getContentHolderText() );
		$this->assertStringNotContainsString( 'surface_id=', $output->getContentHolderText() );
	}
}
