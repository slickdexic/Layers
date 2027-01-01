<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Api\Traits\AuditTrailTrait;
use MediaWiki\Page\WikiPage;
use MediaWiki\Page\WikiPageFactory;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Storage\PageUpdater;
use MediaWiki\Storage\PageUpdateStatus;
use MediaWiki\Title\Title;
use MediaWiki\User\UserIdentity;

/**
 * @covers \MediaWiki\Extension\Layers\Api\Traits\AuditTrailTrait
 */
class LegacyAuditTrailParentTest extends \MediaWikiIntegrationTestCase {

	private function attemptAudit( PageUpdater $updater ): void {
		$this->overrideConfigValue( 'LayersTrackChangesInRecentChanges', true );
		$title = $this->createMock( Title::class );
		$title->method( 'exists' )->willReturn( true );
		$user = $this->createMock( UserIdentity::class );
		$page = $this->createMock( WikiPage::class );
		// A WikiPage content read may precede a newer primary revision.
		$page->expects( $this->never() )->method( 'getContent' );
		$page->expects( $this->once() )->method( 'newPageUpdater' )
			->with( $user )->willReturn( $updater );
		$factory = $this->createMock( WikiPageFactory::class );
		$factory->method( 'newFromTitle' )->with( $title )->willReturn( $page );
		$this->setService( 'WikiPageFactory', $factory );

		$harness = new class {
			use AuditTrailTrait;

			public function attempt( Title $title, UserIdentity $user ): void {
				$this->createAuditTrailEntry( $title, $user, 'save', 'annotations' );
			}
		};
		$harness->attempt( $title, $user );
	}

	public function testAuditUsesPublicContentOfCapturedPrimaryParent(): void {
		$content = new WikitextContent( 'Concurrent winner' );
		$parent = $this->createMock( RevisionRecord::class );
		$parent->expects( $this->once() )->method( 'getContent' )
			->with( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC )->willReturn( $content );
		$updater = $this->createMock( PageUpdater::class );
		$updater->expects( $this->once() )->method( 'grabParentRevision' )->willReturn( $parent );
		$updater->expects( $this->once() )->method( 'setContent' )->with( SlotRecord::MAIN, $content );
		$updater->expects( $this->once() )->method( 'addTag' )->with( 'layers-data-change' );
		$updater->expects( $this->once() )->method( 'saveRevision' );
		$status = $this->createMock( PageUpdateStatus::class );
		$status->method( 'isOK' )->willReturn( true );
		$updater->method( 'getStatus' )->willReturn( $status );
		$this->attemptAudit( $updater );
	}

	public function testAuditDoesNotWriteMissingParent(): void {
		$updater = $this->createMock( PageUpdater::class );
		$updater->expects( $this->once() )->method( 'grabParentRevision' )->willReturn( null );
		$updater->expects( $this->never() )->method( 'setContent' );
		$updater->expects( $this->never() )->method( 'saveRevision' );
		$this->attemptAudit( $updater );
	}

	public function testAuditDoesNotWriteSuppressedParent(): void {
		$parent = $this->createMock( RevisionRecord::class );
		$parent->expects( $this->once() )->method( 'getContent' )
			->with( SlotRecord::MAIN, RevisionRecord::FOR_PUBLIC )->willReturn( null );
		$updater = $this->createMock( PageUpdater::class );
		$updater->expects( $this->once() )->method( 'grabParentRevision' )->willReturn( $parent );
		$updater->expects( $this->never() )->method( 'setContent' );
		$updater->expects( $this->never() )->method( 'saveRevision' );
		$this->attemptAudit( $updater );
	}
}
