<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Migration;

use MediaWiki\ChangeTags\ChangeTagsStore;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Page\DeletePageFactory;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionLookup;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\TitleFactory;
use Wikimedia\Rdbms\IConnectionProvider;
use Wikimedia\Rdbms\IDatabase;
use Wikimedia\Rdbms\IDBAccessObject;

/**
 * Undoes the D3 migration page by page: a page whose latest revisions are the migration's goes back to the
 * revision before them, and a page the migration created is deleted. A page edited since is left alone.
 * layer_sets was never changed, so the shared sets and slides are all still there.
 */
class MigrationUndo {
	private IConnectionProvider $db;
	private RevisionLookup $revisions;
	private TitleFactory $titles;
	private ChangeTagsStore $tags;
	private DeletePageFactory $deletes;
	private PagePublicationService $publisher;
	private int $deleteBatchSize;

	/**
	 * @param IConnectionProvider $db
	 * @param RevisionLookup $revisions
	 * @param TitleFactory $titles
	 * @param ChangeTagsStore $tags
	 * @param DeletePageFactory $deletes
	 * @param PagePublicationService $publisher
	 * @param int $deleteBatchSize Maximum revisions in one native deletion transaction
	 */
	public function __construct( IConnectionProvider $db, RevisionLookup $revisions, TitleFactory $titles,
		ChangeTagsStore $tags, DeletePageFactory $deletes, PagePublicationService $publisher, int $deleteBatchSize
	) {
		$this->db = $db;
		$this->revisions = $revisions;
		$this->titles = $titles;
		$this->tags = $tags;
		$this->deletes = $deletes;
		$this->publisher = $publisher;
		$this->deleteBatchSize = $deleteBatchSize;
	}

	/**
	 * @param int|null $pageId Only this page
	 * @return int[] Pages with a revision the migration made, in ID order
	 */
	public function pages( ?int $pageId = null ): array {
		$db = $this->db->getReplicaDatabase();
		$query = $db->newSelectQueryBuilder()->select( 'rev_page' )->distinct()
			->from( 'change_tag' )->join( 'change_tag_def', null, 'ctd_id = ct_tag_id' )
			->join( 'revision', null, 'rev_id = ct_rev_id' )
			->where( [ 'ctd_name' => PagePublicationService::MIGRATION_TAG ] );
		if ( $pageId !== null ) {
			$query->where( [ 'rev_page' => $pageId ] );
		}
		return array_map( 'intval', $query->orderBy( 'rev_page' )->caller( __METHOD__ )->fetchFieldValues() );
	}

	/**
	 * @param int $pageId
	 * @return array title (?Title); pageId; latestRevisionId; revisions (the migration's, newest first);
	 *  baseRevisionId (the revision before them; 0 when the migration created the page); problem (?string)
	 */
	public function plan( int $pageId ): array {
		$plan = [ 'title' => null, 'pageId' => $pageId, 'latestRevisionId' => 0, 'revisions' => [],
			'baseRevisionId' => 0, 'problem' => null ];
		$title = $this->titles->newFromID( $pageId, IDBAccessObject::READ_LATEST );
		$revision = $title ? $this->revisions->getRevisionByPageId( $pageId, 0, IDBAccessObject::READ_LATEST ) : null;
		if ( !$title || !$revision ) {
			$plan['problem'] = 'no-page';
			return $plan;
		}
		$plan['title'] = $title;
		$plan['latestRevisionId'] = $revision->getId();
		if ( $this->hasTag( $revision, PagePublicationService::MIGRATION_UNDO_TAG ) ) {
			$plan['problem'] = 'already-undone';
			return $plan;
		}
		$seen = [];
		while ( $revision && $this->hasTag( $revision, PagePublicationService::MIGRATION_TAG ) ) {
			$plan['revisions'][] = $revision->getId();
			$seen[$revision->getId()] = true;
			$parentId = $revision->getParentId();
			$revision = $parentId && !isset( $seen[$parentId] ) ?
				$this->revisions->getRevisionById( $parentId, IDBAccessObject::READ_LATEST ) : null;
			if ( $parentId && ( !$revision || $revision->getPageId() !== $pageId ) ) {
				// A missing, foreign or cyclic parent is not proof that migration created the page.
				$plan['problem'] = 'missing-migration-parent';
				return $plan;
			}
		}
		if ( !$plan['revisions'] ) {
			$plan['problem'] = in_array( $pageId, $this->pages( $pageId ), true ) ?
				'edited-since-migration' : 'not-migrated';
			return $plan;
		}
		$plan['baseRevisionId'] = $revision ? $revision->getId() : 0;
		if ( $revision && $revision->isDeleted( RevisionRecord::DELETED_TEXT ) ) {
			$plan['problem'] = 'hidden-migration-parent';
		}
		return $plan;
	}

	/**
	 * @param array $plan From plan()
	 * @param Authority $authority
	 * @return int|null The revision that undoes the migration, 0 when the page was deleted, null for nothing
	 * @throws PublicationException When the page changed since planning or cannot be written
	 */
	public function commit( array $plan, Authority $authority ): ?int {
		if ( $plan['problem'] !== null || !$plan['revisions'] ) {
			return null;
		}
		$summary = wfMessage( 'layers-migration-undo-summary' )->numParams( count( $plan['revisions'] ) )
			->params( implode( wfMessage( 'comma-separator' )->inContentLanguage()->text(),
				array_reverse( $plan['revisions'] ) ) )->inContentLanguage()->text();
		if ( $plan['baseRevisionId'] === 0 ) {
			$this->deleteCreatedPage( $plan, $authority, $summary );
			return 0;
		}
		$dbw = $this->db->getPrimaryDatabase();
		$fname = __METHOD__;
		return $dbw->doAtomicSection( $fname, function () use ( $dbw, $plan, $authority, $summary, $fname ) {
			// Retain the owner and predecessor locks until native publication commits.
			$title = $plan['title'];
			$latest = $dbw->newSelectQueryBuilder()->select( 'page_latest' )->from( 'page' )
				->where( [ 'page_id' => $plan['pageId'], 'page_namespace' => $title->getNamespace(),
					'page_title' => $title->getDBkey() ] )->forUpdate()->caller( $fname )->fetchField();
			if ( (int)$latest !== $plan['latestRevisionId'] ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
			$verifyPredecessor = static function () use ( $dbw, $plan, $fname ): void {
				$visibility = $dbw->newSelectQueryBuilder()->select( 'rev_deleted' )->from( 'revision' )
					->where( [ 'rev_id' => $plan['baseRevisionId'], 'rev_page' => $plan['pageId'] ] )
					->forUpdate()->caller( $fname )->fetchField();
				if ( $visibility === false || ( (int)$visibility & RevisionRecord::DELETED_TEXT ) ) {
					throw new PublicationException( 'layers-revision-unavailable' );
				}
			};
			$verifyPredecessor();
			$base = $this->revisions->getRevisionById( $plan['baseRevisionId'], IDBAccessObject::READ_LATEST );
			if ( !$base || $base->getPageId() !== $plan['pageId'] ||
				$base->isDeleted( RevisionRecord::DELETED_TEXT ) ) {
				throw new PublicationException( 'layers-revision-unavailable' );
			}
			$main = $base->getContent( SlotRecord::MAIN, RevisionRecord::FOR_THIS_USER, $authority );
			if ( !$main instanceof WikitextContent ) {
				throw new PublicationException( 'layers-main-model-change-denied' );
			}
			// A page with no layers before keeps an empty layers slot: publication never removes the slot.
			$document = json_encode( [ 'schemaVersion' => DocumentSchema::VERSION, 'surfaces' => [] ] );
			if ( $base->hasSlot( PageRevisionWriter::SLOT ) ) {
				$content = $base->getContent( PageRevisionWriter::SLOT, RevisionRecord::FOR_THIS_USER, $authority );
				if ( !$content instanceof LayersDocumentContent || !$content->isReadable() ) {
					throw new PublicationException( 'layers-revision-unavailable' );
				}
				$document = $content->getText();
			}
			$id = $this->publisher->publish( $title, $authority, $plan['latestRevisionId'], $document, $summary,
				$main, $plan['pageId'], PagePublicationService::MIGRATION_UNDO_TAG, $verifyPredecessor );
			$verifyPredecessor();
			return $id;
		}, IDatabase::ATOMIC_CANCELABLE );
	}

	/**
	 * Delete only the exact migration-only page reviewed by plan(), in one native transaction.
	 * @param array $plan
	 * @param Authority $authority
	 * @param string $summary
	 */
	private function deleteCreatedPage( array $plan, Authority $authority, string $summary ): void {
		$revisionIds = $plan['revisions'];
		if ( count( $revisionIds ) > $this->deleteBatchSize ) {
			// Native batched deletion can release its locks or queue further work. Refuse rather
			// than let a later request delete revisions outside the reviewed plan.
			throw new PublicationException( 'layers-revision-save-failed' );
		}
		$dbw = $this->db->getPrimaryDatabase();
		$fname = __METHOD__;
		$dbw->doAtomicSection( $fname, function () use ( $dbw, $plan, $authority, $summary, $revisionIds, $fname ) {
			$title = $plan['title'];
			$pageId = $plan['pageId'];
			// Core uses this same primary page row as the lock for concurrent edits and deletes.
			$latest = $dbw->newSelectQueryBuilder()->select( 'page_latest' )->from( 'page' )
				->where( [ 'page_id' => $pageId, 'page_namespace' => $title->getNamespace(),
					'page_title' => $title->getDBkey() ] )
				->forUpdate()->caller( $fname )->fetchField();
			if ( (int)$latest !== $plan['latestRevisionId'] || $revisionIds[0] !== $plan['latestRevisionId'] ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
			$rows = $dbw->newSelectQueryBuilder()->select( [ 'rev_id', 'rev_parent_id' ] )->from( 'revision' )
				->where( [ 'rev_page' => $pageId ] )->limit( count( $revisionIds ) + 1 )
				->forUpdate()->caller( $fname )->fetchResultSet();
			$parents = [];
			foreach ( $rows as $row ) {
				$parents[(int)$row->rev_id] = (int)$row->rev_parent_id;
			}
			if ( count( $parents ) !== count( $revisionIds ) ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
			foreach ( $revisionIds as $index => $id ) {
				if ( ( $parents[$id] ?? null ) !== ( $revisionIds[$index + 1] ?? 0 ) ) {
					throw new PublicationException( 'layers-edit-conflict' );
				}
			}
			$tagId = $dbw->newSelectQueryBuilder()->select( 'ctd_id' )->from( 'change_tag_def' )
				->where( [ 'ctd_name' => PagePublicationService::MIGRATION_TAG ] )
				->caller( $fname )->fetchField();
			$tagged = $tagId === false ? [] : $dbw->newSelectQueryBuilder()->select( 'ct_rev_id' )
				->from( 'change_tag' )->where( [ 'ct_tag_id' => $tagId, 'ct_rev_id' => $revisionIds ] )
				->forUpdate()->caller( $fname )->fetchFieldValues();
			if ( array_diff( $revisionIds, $tagged ) ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}

			$archiveCount = static fn () => (int)$dbw->newSelectQueryBuilder()->select( 'COUNT(*)' )
				->from( 'archive' )->where( [ 'ar_page_id' => $pageId, 'ar_namespace' => $title->getNamespace(),
					'ar_title' => $title->getDBkey() ] )->caller( $fname )->fetchField();
			$archivedBefore = $archiveCount();
			// Preserve the maintenance operator's existing deletion authority. The outer atomic
			// section retains the page/revision fences through core's nested immediate deletion.
			$delete = $this->deletes->newDeletePage( $title->toPageIdentity(), $authority )->forceImmediate( true );
			$status = $delete->deleteUnsafe( $summary );
			if ( !$status->isGood() || in_array( true, $delete->deletionsWereScheduled(), true ) ||
				$dbw->newSelectQueryBuilder()->select( 'page_id' )->from( 'page' )
					->where( [ 'page_id' => $pageId ] )->caller( $fname )->fetchField() !== false ||
				$archiveCount() !== $archivedBefore + count( $revisionIds )
			) {
				throw new PublicationException( 'layers-revision-save-failed' );
			}
		}, IDatabase::ATOMIC_CANCELABLE );
	}

	/**
	 * @param RevisionRecord $revision
	 * @param string $tag
	 * @return bool
	 */
	private function hasTag( RevisionRecord $revision, string $tag ): bool {
		return in_array( $tag, $this->tags->getTags( $this->db->getPrimaryDatabase(), null, $revision->getId() ),
			true );
	}
}
