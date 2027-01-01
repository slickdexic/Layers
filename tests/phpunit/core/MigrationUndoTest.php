<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * Undoing the D3 migration, and its completion record.
 * @covers \MediaWiki\Extension\Layers\Migration\MigrationUndo
 * @covers \MediaWiki\Extension\Layers\Migration\MigrationState
 * @group Database
 */
class MigrationUndoTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
	}

	public function testMigratedPagesGoBackAndCreatedPagesAreDeleted(): void {
		$image = $this->upload( 'Undo_photo.png' );
		$this->saveSet( $image, 'anatomy', 1, 'Heart' );
		$this->saveSlide( 'Undo_slide', 'default', 'Slide' );
		$text = "[[File:Undo_photo.png|layerset=anatomy]]\n{{#Slide:Undo_slide}}";
		$page = Title::newFromText( 'Undo migrated page' );
		$this->editPage( $page, $text, '', NS_MAIN, $this->actor );
		$before = $page->getLatestRevID();
		$fileBefore = $image->getTitle()->getLatestRevID();

		$files = $this->pilot->newFilePageMigration();
		$files->commit( $files->plan( $image->getName(), $this->actor ), $this->actor );
		$copies = $this->pilot->newPageCopyMigration();
		$copies->commit( $copies->plan( $page->getArticleID(), $this->actor ), $this->actor );
		$slides = $this->pilot->newSlidePageMigration();
		$this->saveSlide( 'Undo_lonely', 'default', 'Lonely' );
		$created = $slides->commit( $slides->plan( 'Undo_lonely' ), $this->actor );
		$copies->commit( $copies->plan( $created, $this->actor ), $this->actor );
		$this->runDeferredUpdates();

		$undo = $this->pilot->newMigrationUndo();
		$this->assertEqualsCanonicalizing(
			[ $image->getTitle()->getArticleID(), $page->getArticleID(), $created ], $undo->pages() );

		$plan = $undo->plan( $page->getArticleID() );
		$this->assertSame( [ null, $before, 1 ],
			[ $plan['problem'], $plan['baseRevisionId'], count( $plan['revisions'] ) ] );
		$revisionId = $undo->commit( $plan, $this->actor );
		$this->runDeferredUpdates();
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$revision = $lookup->getRevisionById( $revisionId );
		$this->assertSame( $text, $revision->getContent( 'main' )->getText() );
		$this->assertSame( [], $this->surfaces( $revision ) );
		$this->assertSame( 'Undid the Layers migration (revision ' . $plan['revisions'][0] . ')',
			$revision->getComment()->text );
		$tags = $this->getServiceContainer()->getChangeTagsStore()->getTags( $this->getDb(), null, $revisionId );
		$this->assertContains( PagePublicationService::MIGRATION_UNDO_TAG, $tags );
		$this->assertNotContains( PagePublicationService::MIGRATION_TAG, $tags );
		$this->assertSame( 'already-undone', $undo->plan( $page->getArticleID() )['problem'] );

		$filePlan = $undo->plan( $image->getTitle()->getArticleID() );
		$this->assertSame( $fileBefore, $filePlan['baseRevisionId'] );
		$this->assertSame( [],
			$this->surfaces( $lookup->getRevisionById( $undo->commit( $filePlan, $this->actor ) ) ) );

		$createdPlan = $undo->plan( $created );
		$this->assertSame( [ 0, 2 ], [ $createdPlan['baseRevisionId'], count( $createdPlan['revisions'] ) ] );
		$this->assertSame( 0, $undo->commit( $createdPlan, $this->actor ) );
		$this->assertFalse( Title::newFromText( 'Slide:Undo lonely' )->exists( \IDBAccessObject::READ_LATEST ) );

		// Migrating again after an undo works, and can be undone again.
		$again = $copies->plan( $page->getArticleID(), $this->actor );
		$this->assertSame( 'file-not-migrated', $again['notMoved'][0]['reason'] ?? null );
		$files->commit( $files->plan( $image->getName(), $this->actor ), $this->actor );
		$again = $copies->plan( $page->getArticleID(), $this->actor );
		$this->assertCount( 2, $again['copies'] );
		$copies->commit( $again, $this->actor );
		$this->runDeferredUpdates();
		$this->assertSame( $revisionId, $undo->plan( $page->getArticleID() )['baseRevisionId'] );
	}

	public function testAPageEditedSinceTheMigrationIsLeftAlone(): void {
		$this->saveSlide( 'Edited_slide', 'default', 'Slide' );
		$page = Title::newFromText( 'Undo edited page' );
		$this->editPage( $page, '{{#Slide:Edited_slide}}', '', NS_MAIN, $this->actor );
		$copies = $this->pilot->newPageCopyMigration();
		$copies->commit( $copies->plan( $page->getArticleID(), $this->actor ), $this->actor );
		$this->editPage( $page, 'Someone rewrote the page', '', NS_MAIN, $this->actor );
		$undo = $this->pilot->newMigrationUndo();
		$plan = $undo->plan( $page->getArticleID() );
		$this->assertSame( 'edited-since-migration', $plan['problem'] );
		$this->assertNull( $undo->commit( $plan, $this->actor ) );
		$never = $this->getExistingTestPage( 'Undo never migrated' );
		$this->assertSame( 'not-migrated', $undo->plan( $never->getId() )['problem'] );
	}

	public function testCreatedPageEditedAfterPlanningIsNotDeleted(): void {
		$this->saveSlide( 'Undo_stale_created', 'default', 'Stale created' );
		$slides = $this->pilot->newSlidePageMigration();
		$pageId = $slides->commit( $slides->plan( 'Undo_stale_created' ), $this->actor );
		$this->runDeferredUpdates();
		$undo = $this->pilot->newMigrationUndo();
		$plan = $undo->plan( $pageId );
		$this->assertSame( [ null, 0 ], [ $plan['problem'], $plan['baseRevisionId'] ] );

		$this->editPage( $plan['title'], 'Newer owner edit', '', $plan['title']->getNamespace(), $this->actor );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$newer = $lookup->getRevisionByPageId( $pageId, 0, \IDBAccessObject::READ_LATEST );
		$this->assertNotSame( $plan['latestRevisionId'], $newer->getId() );
		try {
			$undo->commit( $plan, $this->actor );
			$this->fail( 'A stale deletion plan must refuse the newer owner revision.' );
		} catch ( PublicationException $e ) {
			$this->assertSame( 'layers-edit-conflict', $e->getMessage() );
		}
		$current = $lookup->getRevisionByPageId( $pageId, 0, \IDBAccessObject::READ_LATEST );
		$this->assertSame( $newer->getId(), $current->getId() );
		$this->assertSame( 'Newer owner edit', $current->getContent( 'main' )->getText() );
	}

	public function testHiddenPredecessorCannotBeRepublishedByUndo(): void {
		$this->saveSlide( 'Undo_hidden', 'default', 'Slide' );
		$page = Title::newFromText( 'Undo hidden predecessor' );
		$this->editPage( $page, '{{#Slide:Undo_hidden}}', '', NS_MAIN, $this->actor );
		$before = $page->getLatestRevID();
		$copies = $this->pilot->newPageCopyMigration();
		$copies->commit( $copies->plan( $page->getArticleID(), $this->actor ), $this->actor );
		$this->runDeferredUpdates();
		$undo = $this->pilot->newMigrationUndo();
		$plan = $undo->plan( $page->getArticleID() );
		$this->assertSame( [ null, $before ], [ $plan['problem'], $plan['baseRevisionId'] ] );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => RevisionRecord::DELETED_TEXT | RevisionRecord::DELETED_RESTRICTED ] )
			->where( [ 'rev_id' => $before ] )->caller( __METHOD__ )->execute();
		try {
			$undo->commit( $plan, $this->actor );
			$this->fail( 'Undo must refuse a newly hidden predecessor.' );
		} catch ( PublicationException $e ) {
			$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
		}
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$this->assertSame( $plan['latestRevisionId'],
			$lookup->getRevisionByPageId( $plan['pageId'], 0, \IDBAccessObject::READ_LATEST )->getId() );
		$this->assertSame( 'hidden-migration-parent', $undo->plan( $plan['pageId'] )['problem'] );
	}

	public function testCreatedPageReplacedAfterPlanningIsNotDeleted(): void {
		$this->saveSlide( 'Undo_replaced', 'default', 'Replaced' );
		$slides = $this->pilot->newSlidePageMigration();
		$pageId = $slides->commit( $slides->plan( 'Undo_replaced' ), $this->actor );
		$this->runDeferredUpdates();
		$undo = $this->pilot->newMigrationUndo();
		$plan = $undo->plan( $pageId );
		$this->assertSame( [ null, 0 ], [ $plan['problem'], $plan['baseRevisionId'] ] );
		$this->assertStatusGood( $this->getServiceContainer()->getDeletePageFactory()
			->newDeletePage( $plan['title']->toPageIdentity(), $this->actor )->deleteIfAllowed( 'Test replacement' ) );
		$this->runDeferredUpdates();
		$replacement = Title::newFromText( 'Slide:Undo replaced' );
		$this->editPage( $replacement, 'Replacement page', '', $replacement->getNamespace(), $this->actor );
		$newId = $replacement->getArticleID( \IDBAccessObject::READ_LATEST );
		$this->assertNotSame( $pageId, $newId );
		try {
			$undo->commit( $plan, $this->actor );
			$this->fail( 'An old page identity must not delete its replacement.' );
		} catch ( PublicationException $e ) {
			$this->assertSame( 'layers-edit-conflict', $e->getMessage() );
		}
		$current = $this->getServiceContainer()->getRevisionLookup()
			->getRevisionByPageId( $newId, 0, \IDBAccessObject::READ_LATEST );
		$this->assertSame( 'Replacement page', $current->getContent( 'main' )->getText() );
	}

	public function testCreatedPageUndoRefusesNativeBatchedDeletion(): void {
		$this->overrideConfigValue( 'DeleteRevisionsBatchSize', 1 );
		$this->saveSlide( 'Undo_long', 'default', 'Long' );
		$slides = $this->pilot->newSlidePageMigration();
		$pageId = $slides->commit( $slides->plan( 'Undo_long' ), $this->actor );
		$copies = $this->pilot->newPageCopyMigration();
		$copies->commit( $copies->plan( $pageId, $this->actor ), $this->actor );
		$this->runDeferredUpdates();
		$undo = $this->pilot->newMigrationUndo();
		$plan = $undo->plan( $pageId );
		$this->assertSame( [ null, 0, 2 ],
			[ $plan['problem'], $plan['baseRevisionId'], count( $plan['revisions'] ) ] );
		try {
			$undo->commit( $plan, $this->actor );
			$this->fail( 'Undo must never schedule a partial page deletion.' );
		} catch ( PublicationException $e ) {
			$this->assertSame( 'layers-revision-save-failed', $e->getMessage() );
		}
		$this->assertSame( $plan['revisions'], $undo->plan( $pageId )['revisions'] );
	}

	public function testCompletionRecord(): void {
		$db = $this->getDb();
		MigrationState::clear( $db );
		$this->assertFalse( MigrationState::isComplete( $db ) );
		MigrationState::markComplete( $db );
		MigrationState::markComplete( $db );
		$this->assertTrue( MigrationState::isComplete( $db ) );
		MigrationState::clear( $db );
		$this->assertFalse( MigrationState::isComplete( $db ) );
	}
}
