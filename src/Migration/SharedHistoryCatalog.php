<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Migration;

use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec;
use MediaWiki\Extension\Layers\Revision\LayerSetIdentity;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\Extension\Layers\Search\LegacySearchSourceAdmission;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Read retained metadata only. A shared label alone never grants access to a page's history. */
final class SharedHistoryCatalog {
	public function __construct(
		private MediaWikiServices $services,
		private PageOwnedScope $scope,
		private SourceVersionResolver $sources
	) {
	}

	/** Check the actual revision tag, including on direct links. */
	public function migrated( int $id ): bool {
		$db = $this->services->getConnectionProvider()->getPrimaryDatabase();
		return $id > 0 && MigrationState::isComplete( $db ) && in_array( PagePublicationService::MIGRATION_TAG,
			$this->services->getChangeTagsStore()->getTags( $db, null, $id ), true );
	}

	/** @return array[] Exact migrated members, one group per original PDF page, image or slide. */
	public function groups( Title $owner, int $rev, Authority $authority ): array {
		if ( !$this->scope->includes( $owner ) || !$this->migrated( $rev ) ) {
			throw new \DomainException();
		}
		$lookup = $this->services->getRevisionLookup();
		$pageId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		$content = ( new PageHistoryAccess( $lookup ) )->read( $owner, $rev, $authority, $pageId );
		$revision = $lookup->getRevisionById( $rev, IDBAccessObject::READ_LATEST );
		$document = json_decode( $content->getText(), false, 64, JSON_THROW_ON_ERROR );
		$surfaces = [];
		$names = [];
		$slides = [];
		$members = [];
		foreach ( $document->surfaces as $surface ) {
			if ( $surface->kind === 'pdf' ) {
				$key = LayerSetIdentity::key( $surface );
				$members[$key] = ( $members[$key] ?? 0 ) + 1;
			}
			if ( !preg_match( '/^m[0-9a-f]{24}$/D', $surface->id ) ) {
				continue;
			}
			$surfaces[$surface->id] = $surface;
			if ( $surface->kind === 'slide' ) {
				$slides[$surface->id] = true;
				$names[] = LayersConstants::SLIDE_PREFIX . $surface->label;
				// A valid legacy slide name has no spaces. PageCopyMigration can append
				// a set name ("Deck (intro)") and the allocator can append a number.
				// Include the original in the same indexed lookup. The owner-bound ID
				// below is still the proof, even if a different slide has this label.
				$space = strpos( $surface->label, ' ' );
				if ( $space !== false ) {
					$names[] = LayersConstants::SLIDE_PREFIX . substr( $surface->label, 0, $space );
				}
			} else {
				$names[] = substr( $surface->source->fileTitle, 5 );
			}
		}
		if ( !$surfaces ) {
			return [];
		}
		$rows = $this->rows( array_unique( $names ) );
		$canReadSlides = $slides && $this->slideAllowed( $authority );
		if ( $canReadSlides ) {
			$extra = $this->missingSlideNames( $pageId, $slides, $rows );
			if ( $extra ) {
				$rows += $this->rows( $extra );
			}
		}
		$groups = [];
		foreach ( $rows as $series ) {
			foreach ( $series as $index => $row ) {
				$id = FilePageMigration::surfaceId( $row['id'], $pageId );
				$surface = $surfaces[$id] ?? null;
				if ( !$surface || $row['timestamp'] > $revision->getTimestamp() ) {
					continue;
				}
				$pin = $surface->source ?? null;
				if ( $surface->kind === 'slide' ) {
					if ( !$canReadSlides || $row['sha1'] !== LayersConstants::TYPE_SLIDE ||
						!str_starts_with( $row['imgName'], LayersConstants::SLIDE_PREFIX ) ) {
						continue;
					}
				} elseif ( !$pin || $pin->fileTitle !== 'File:' . $row['imgName'] ||
					$pin->sha1 !== $row['sha1'] || $pin->page !== $row['page'] ||
					!$this->sources->hasVisiblePin( [ 'kind' => $surface->kind, 'source' => (array)$pin ], $authority )
				) {
					continue;
				}
				// Ignore later rows, even after an undo and a subsequent migration.
				$groups[] = self::group( $row, $surface, $pin->timestamp ?? null,
					array_slice( $series, 0, $index + 1 ) ) +
					[ 'members' => $members[LayerSetIdentity::key( $surface )] ?? 1 ];
			}
		}
		return $groups;
	}

	/**
	 * A customized migration message can put the slide name anywhere in
	 * the label. Keep older copies reachable by ID when neither hint matched.
	 */
	private function missingSlideNames( int $pageId, array $missing, array $rows ): array {
		foreach ( $rows as $series ) {
			foreach ( $series as $row ) {
				if ( $row['sha1'] === LayersConstants::TYPE_SLIDE ) {
					unset( $missing[FilePageMigration::surfaceId( $row['id'], $pageId )] );
				}
			}
		}
		if ( !$missing ) {
			return [];
		}
		$db = $this->services->getConnectionProvider()->getPrimaryDatabase();
		$after = 0;
		$names = [];
		while ( $missing ) {
			$batch = $db->newSelectQueryBuilder()->select( [ 'ls_id', 'ls_img_name' ] )->from( 'layer_sets' )
				->where( [ 'ls_img_sha1' => LayersConstants::TYPE_SLIDE, $db->expr( 'ls_id', '>', $after ) ] )
				->orderBy( 'ls_id' )->limit( 500 )->caller( __METHOD__ )->fetchResultSet();
			foreach ( $batch as $row ) {
				$after = (int)$row->ls_id;
				$id = FilePageMigration::surfaceId( $after, $pageId );
				if ( isset( $missing[$id] ) ) {
					$names[$row->ls_img_name] = true;
					unset( $missing[$id] );
				}
			}
			if ( $batch->numRows() < 500 ) {
				break;
			}
		}
		return array_keys( $names );
	}

	/** Standalone File and Special:Slides views have no destination and cannot restore. */
	public function standalone( string $name, bool $slide, Authority $authority ): array {
		if ( !MigrationState::isComplete( $this->services->getConnectionProvider()->getPrimaryDatabase() ) ) {
			return [];
		}
		if ( $slide ) {
			if ( !$this->slideAllowed( $authority ) ) {
				return [];
			}
			$name = LayersConstants::SLIDE_PREFIX . $name;
		} else {
			$title = $this->services->getTitleFactory()->newFromText( 'File:' . $name );
			if ( !$title || $title->getNamespace() !== NS_FILE || $title->getDBkey() !== $name ||
				!$authority->authorizeRead( 'read', $title )
			) {
				return [];
			}
			$admission = new LegacySearchSourceAdmission( $this->services->getRepoGroup()->getLocalRepo() );
		}
		$groups = [];
		foreach ( $this->rows( [ $name ] ) as $series ) {
			$row = end( $series );
			if ( $name !== $row['imgName'] || $slide !== ( $row['sha1'] === LayersConstants::TYPE_SLIDE ) ) {
				continue;
			}
			$stamp = $slide ? null : $admission->timestamp( $title, $row['sha1'], $row['page'], $authority );
			if ( !$slide && !$stamp ) {
				continue;
			}
			$groups[] = self::group( $row, null, $stamp, $series );
		}
		return $groups;
	}

	private function slideAllowed( Authority $authority ): bool {
		return $this->services->getMainConfig()->get( 'LayersSlidesEnable' ) &&
			$authority->isAllowed( 'read' ) &&
			$authority->authorizeRead( 'read', SpecialPage::getTitleFor( 'Slides' ) );
	}

	private static function group( array $row, ?\stdClass $surface, ?string $stamp, array $series ): array {
		return [
			'label' => $surface->label ?? $row['name'], 'parent' => $row['imgName'],
			'page' => $row['page'], 'stamp' => $stamp, 'surface' => $surface,
			'pdf' => $row['mime'] === 'application/pdf', 'versions' => array_reverse( $series )
		];
	}

	/** Avoid loading any layer JSON when listing. Use exact, case-sensitive identities. */
	private function rows( array $names ): array {
		$db = $this->services->getConnectionProvider()->getPrimaryDatabase();
		$result = $db->newSelectQueryBuilder()
			->select( [ 'ls_id', 'ls_img_name', 'ls_img_sha1', 'ls_name', 'ls_page', 'ls_timestamp',
				'ls_revision', 'ls_user_id', 'ls_img_major_mime', 'ls_img_minor_mime' ] )
			->from( 'layer_sets' )->where( [ 'ls_img_name' => array_values( $names ) ] )
			->orderBy( 'ls_id' )->caller( __METHOD__ )->fetchResultSet();
		$series = [];
		foreach ( $result as $r ) {
			$key = JsonSnapshotCodec::encode( [ $r->ls_img_name, $r->ls_img_sha1, $r->ls_name, (int)$r->ls_page ] );
			$series[$key][] = [
				'id' => (int)$r->ls_id, 'imgName' => $r->ls_img_name, 'sha1' => $r->ls_img_sha1,
				'name' => $r->ls_name, 'page' => (int)$r->ls_page, 'revision' => (int)$r->ls_revision,
				'timestamp' => (string)$r->ls_timestamp, 'userId' => (int)$r->ls_user_id,
				'mime' => $r->ls_img_major_mime . '/' . $r->ls_img_minor_mime
			];
		}
		return $series;
	}
}
