<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;

/** Which drawings differ between two revisions of one page, for the diff view. */
final class PageDrawingDiff {
	private PageHistoryAccess $access;

	/**
	 * @param PageHistoryAccess $access
	 */
	public function __construct( PageHistoryAccess $access ) {
		$this->access = $access;
	}

	/**
	 * @param Title $owner
	 * @param RevisionRecord|null $old Null for a page's first revision
	 * @param RevisionRecord $new
	 * @param Authority $authority
	 * @return array[] id, label, and whether the drawing exists in the old and new revision; one entry per
	 *  drawing that was added, removed or changed
	 * @throws \DomainException When either side's drawings are hidden from this reader
	 */
	public function changes( Title $owner, ?RevisionRecord $old, RevisionRecord $new, Authority $authority ): array {
		$before = $old ? $this->surfaces( $owner, $old, $authority ) : [];
		$after = $this->surfaces( $owner, $new, $authority );
		$changes = [];
		foreach ( $after as $id => $surface ) {
			if ( self::changed( $before, $id, $surface ) ) {
				$changes[] = [ 'id' => (string)$id, 'label' => (string)( $surface->label ?? $id ),
					'old' => isset( $before[$id] ), 'new' => true ];
			}
		}
		foreach ( $before as $id => $surface ) {
			if ( !isset( $after[$id] ) ) {
				$changes[] = [ 'id' => (string)$id, 'label' => (string)( $surface->label ?? $id ),
					'old' => true, 'new' => false ];
			}
		}
		return $changes;
	}

	/**
	 * One history tool per changed set. A newly annotated PDF page can have an
	 * earlier whole-set version even though its own surface did not exist yet.
	 * @param Title $owner
	 * @param RevisionRecord|null $old
	 * @param RevisionRecord $new
	 * @param Authority $authority
	 * @param PageHistoryMedia|null $media Optional per-reader display context
	 * @return array[] Viewer revision, surface, label and first-save indicator
	 */
	public function undoTargets( Title $owner, ?RevisionRecord $old, RevisionRecord $new,
		Authority $authority, ?PageHistoryMedia $media = null
	): array {
		if ( (int)$new->getParentId() !== ( $old ? $old->getId() : 0 ) ) {
			return [];
		}
		$before = $old ? $this->surfaces( $owner, $old, $authority ) : [];
		$after = $this->surfaces( $owner, $new, $authority );
		$prior = self::undoGroups( $before );
		$current = self::undoGroups( $after );
		$targets = [];
		foreach ( $current + $prior as $key => $members ) {
			$previous = $prior[$key] ?? [];
			$present = $current[$key] ?? [];
			if ( JsonSnapshotCodec::encode( (object)$previous ) === JsonSnapshotCodec::encode( (object)$present ) ) {
				continue;
			}
			if ( !$previous && array_intersect_key( $members, $before ) ) {
				// A renamed PDF is covered by its former group. Its retained IDs are not newly created.
				continue;
			}
			$anchor = reset( $previous ) ?: reset( $members );
			$target = $previous ? $old : $new;
			$targets[] = [ 'id' => $anchor->id, 'label' => reset( $members )->label,
				'revid' => $target->getId(), 'first' => !$previous ] + ( $media?->describe( $anchor, $target ) ?? [] );
		}
		return $targets;
	}

	/** @param \stdClass[] $surfaces @return array[] Members keyed by set and surface ID */
	private static function undoGroups( array $surfaces ): array {
		$groups = [];
		foreach ( $surfaces as $surface ) {
			$key = $surface->kind === 'pdf' ? 'pdf:' . LayerSetIdentity::key( $surface ) : 'id:' . $surface->id;
			$groups[$key][$surface->id] = $surface;
		}
		return $groups;
	}

	/**
	 * Return changed surfaces that exist in the new revision, after checking both revisions.
	 * @param Title $owner
	 * @param RevisionRecord|null $old
	 * @param RevisionRecord $new
	 * @param Authority $authority
	 * @return \stdClass[]
	 */
	public function changedPresentSurfaces( Title $owner, ?RevisionRecord $old, RevisionRecord $new,
		Authority $authority
	): array {
		$before = $old ? $this->surfaces( $owner, $old, $authority ) : [];
		$after = $this->surfaces( $owner, $new, $authority );
		$result = [];
		foreach ( $after as $id => $surface ) {
			if ( self::changed( $before, $id, $surface ) ) {
				$result[] = $surface;
			}
		}
		return $result;
	}

	/**
	 * @param \stdClass[] $before
	 * @param string|int $id
	 * @param \stdClass $surface
	 * @return bool
	 */
	private static function changed( array $before, $id, \stdClass $surface ): bool {
		return !isset( $before[$id] ) ||
			JsonSnapshotCodec::encode( $before[$id] ) !== JsonSnapshotCodec::encode( $surface );
	}

	/**
	 * @param Title $owner
	 * @param RevisionRecord $revision
	 * @param Authority $authority
	 * @return \stdClass[] Keyed by surface ID
	 */
	private function surfaces( Title $owner, RevisionRecord $revision, Authority $authority ): array {
		if ( !$revision->hasSlot( PageRevisionWriter::SLOT ) ) {
			if ( $revision->getPageId() !== $owner->getArticleID() ||
				!RevisionRecord::userCanBitfield( $revision->getVisibility(), RevisionRecord::DELETED_TEXT,
					$authority, $revision->getPage() ) ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			return [];
		}
		$surfaces = [];
		$text = $this->access->read( $owner, $revision->getId(), $authority )->getText();
		foreach ( json_decode( $text, false, 64, JSON_THROW_ON_ERROR )->surfaces as $surface ) {
			$surfaces[(string)$surface->id] = $surface;
		}
		return $surfaces;
	}
}
