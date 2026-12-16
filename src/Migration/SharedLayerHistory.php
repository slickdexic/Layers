<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Migration;

use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec;
use MediaWiki\Extension\Layers\Revision\LayerSetIdentity;
use MediaWiki\Extension\Layers\Revision\LegacyMediaResolver;
use MediaWiki\Extension\Layers\Revision\LegacySurfaceConverter;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedRenderCapability;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\PageSurfaceRestore;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\Revision\SourceRenditions;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Compare retained saves without creating revisions. Only a confirmed Restore can publish. */
final class SharedLayerHistory {
	private SharedHistoryCatalog $catalog;
	private SourceVersionResolver $sources;
	private PageHistoryAccess $access;
	private LayersDatabase $legacy;

	public function __construct(
		private MediaWikiServices $services,
		PageOwnedScope $scope,
		private PagePublicationService $publisher
	) {
		$this->sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
			$services->getTitleFactory() );
		$this->catalog = new SharedHistoryCatalog( $services, $scope, $this->sources );
		$this->access = new PageHistoryAccess( $services->getRevisionLookup() );
		$this->legacy = $services->getService( 'LayersDatabase' );
	}

	public function groups( Title $owner, int $rev, Authority $authority ): array {
		return $this->catalog->groups( $owner, $rev, $authority );
	}

	public function standalone( string $name, bool $slide, Authority $authority ): array {
		return $this->catalog->standalone( $name, $slide, $authority );
	}

	/** Require one unambiguous root. Never infer first use of a set from the creation date. */
	public function creation( Title $owner ): ?string {
		$times = $this->services->getConnectionProvider()->getPrimaryDatabase()->newSelectQueryBuilder()
			->select( 'rev_timestamp' )->from( 'revision' )
			->where( [ 'rev_page' => $owner->getArticleID(), 'rev_parent_id' => 0 ] )
			->limit( 2 )->caller( __METHOD__ )->fetchFieldValues();
		return count( $times ) === 1 ? wfTimestamp( TS_MW, $times[0] ) : null;
	}

	/** A submitted row ID is never a capability. Resolve it inside the authorized list. */
	public static function selection( array $groups, int $id ): array {
		foreach ( $groups as $group ) {
			foreach ( $group['versions'] as $version ) {
				if ( $version['id'] === $id ) {
					return [ $group, $version ];
				}
			}
		}
		throw new \DomainException();
	}

	private function convert( array $group, array $row, Authority $authority ): \stdClass {
		$record = $this->legacy->getLayerSetForAdoption( $row['id'] );
		if ( !$record || JsonSnapshotCodec::encode( array_intersect_key( $record, $row ) ) !==
			JsonSnapshotCodec::encode( $row )
		) {
			throw new \DomainException();
		}
		$media = $group['stamp'] === null ? null :
			( new LegacyMediaResolver( $this->sources ) )->resolve( $record, $group['stamp'], $authority );
		$id = $group['surface']->id ?? 'legacy-' . $row['id'];
		$json = ( new LegacySurfaceConverter() )->convert( $record, $id, $media );
		$surface = json_decode( $json, false, 64, JSON_THROW_ON_ERROR )->surfaces[0];
		$surface->label = $group['label'];
		if ( !PageOwnedRenderCapability::isRenderable( $surface ) ) {
			throw new \DomainException();
		}
		return $surface;
	}

	/** Adapt an already authorized surface for the existing history canvas, without live fields. */
	public function render( string $name, int $rev, \stdClass $surface, Authority $authority ): array {
		$json = JsonSnapshotCodec::encode( (object)[ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ] );
		$data = json_decode( $json, true, 64, JSON_THROW_ON_ERROR )['surfaces'][0];
		$view = [ 'owner' => $name, 'revisionId' => $rev, 'surface' => $data ];
		if ( $surface->kind !== 'slide' ) {
			$files = $this->sources->resolve( new LayersDocumentContent( $json ), $authority );
			$view['source'] = ( new SourceRenditions( $this->services->getUrlUtils() ) )
				->forSurface( $files[$surface->id], $data );
		}
		return $view;
	}

	public function view( Title $owner, int $rev, int $id, Authority $authority ): array {
		[ $group, $row ] = self::selection( $this->groups( $owner, $rev, $authority ), $id );
		return $this->render( $owner->getPrefixedDBkey(), $rev,
			$this->convert( $group, $row, $authority ), $authority );
	}

	public function standaloneView( string $name, bool $slide, int $id, Authority $authority ): array {
		[ $group, $row ] = self::selection( $this->standalone( $name, $slide, $authority ), $id );
		return $this->render( $group['parent'], $id,
			$this->convert( $group, $row, $authority ), $authority );
	}

	/** Legacy PDF saves were per page. Require an unbroken sequence for every migrated member.
	 * Never combine same-numbered per-page revisions or invent a page to fill a gap.
	 */
	private function snapshot( array $groups, array $selected, array $row, Authority $authority ): array {
		$target = $selected['surface'];
		if ( !$selected['pdf'] ) {
			return [ $target->id => $this->convert( $selected, $row, $authority ) ];
		}
		$wanted = [];
		foreach ( $groups as $group ) {
			$surface = $group['surface'];
			if ( LayerSetIdentity::key( $surface ) !== LayerSetIdentity::key( $target ) ) {
				continue;
			}
			$chosen = null;
			$number = 0;
			foreach ( array_reverse( $group['versions'] ) as $candidate ) {
				if ( $candidate['revision'] !== ++$number || $candidate['name'] !== $row['name'] ||
					$candidate['sha1'] !== $row['sha1'] || $group['stamp'] !== $selected['stamp'] ||
					( $candidate['id'] < $row['id'] && $candidate['timestamp'] > $row['timestamp'] ) ||
					( $candidate['id'] > $row['id'] && $candidate['timestamp'] < $row['timestamp'] )
				) {
					throw new \DomainException();
				}
				if ( $candidate['id'] <= $row['id'] ) {
					$chosen = $candidate;
				}
			}
			if ( !$chosen ) {
				throw new \DomainException();
			}
			$wanted[$surface->id] = $this->convert( $group, $chosen, $authority );
		}
		if ( count( $wanted ) !== $selected['members'] ) {
			throw new \DomainException();
		}
		return $wanted;
	}

	/** Read all current owner data server-side. Only expose the selected set to the confirmation page. */
	private function context( Title $owner, int $base, Authority $authority ): array {
		if ( !$authority->getUser()->getId() ) {
			throw new \DomainException();
		}
		$this->access->assertCanPrepareEdit( $owner, $authority );
		$latest = $this->services->getRevisionLookup()->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
		if ( !$latest || $latest->getId() !== $base ) {
			throw new \DomainException( 'layers-edit-conflict' );
		}
		$content = $this->access->read( $owner, $base, $authority );
		return [
			'pageId' => $latest->getPageId(), 'baseRevisionId' => $base,
			'doc' => json_decode( $content->getText(), false, 64, JSON_THROW_ON_ERROR )
		];
	}

	/** Listing many versions must not repeatedly look up the migration and the current owner. */
	public function offers( Title $owner, array $groups, Authority $authority ): array {
		try {
			$context = $this->context( $owner, $owner->getLatestRevID( IDBAccessObject::READ_LATEST ), $authority );
		} catch ( \DomainException | \InvalidArgumentException | \JsonException $e ) {
			return [];
		}
		$ids = [];
		foreach ( $groups as $group ) {
			foreach ( $group['versions'] as $row ) {
				try {
					$this->assemble( $context, $groups, $group, $row, $authority, true );
					$ids[$row['id']] = true;
				} catch ( \DomainException | \InvalidArgumentException | \JsonException $e ) {
					// An incompatible version must not disable other eligible versions.
				}
			}
		}
		return $ids;
	}

	private function plan( Title $owner, int $rev, int $id, int $base, Authority $authority ): array {
		$context = $this->context( $owner, $base, $authority );
		$groups = $this->groups( $owner, $rev, $authority );
		[ $group, $row ] = self::selection( $groups, $id );
		return $this->assemble( $context, $groups, $group, $row, $authority, false );
	}

	private function assemble( array $context, array $groups, array $group, array $row,
		Authority $authority, bool $checkOnly
	): array {
		$wanted = $this->snapshot( $groups, $group, $row, $authority );
		$doc = clone $context['doc'];
		$current = [];
		$target = $group['surface'];
		foreach ( $doc->surfaces as $index => $surface ) {
			if ( LayerSetIdentity::key( $surface ) !== LayerSetIdentity::key( $target ) ) {
				continue;
			}
			$replacement = $wanted[$surface->id] ?? null;
			if ( !$replacement || $replacement->kind !== $surface->kind ||
				JsonSnapshotCodec::encode( $surface->source ?? null ) !==
					JsonSnapshotCodec::encode( $replacement->source ?? null )
			) {
				throw new \DomainException();
			}
			$current[$surface->id] = $surface;
			if ( !$group['pdf'] ) {
				$doc->surfaces[$index] = $replacement;
			}
		}
		if ( count( $current ) !== count( $wanted ) ||
			JsonSnapshotCodec::encode( $wanted ) === JsonSnapshotCodec::encode( $current )
		) {
			throw new \DomainException();
		}
		if ( $checkOnly ) {
			return [];
		}
		if ( $group['pdf'] ) {
			$doc->surfaces = PageSurfaceRestore::restorePdf( $doc->surfaces, array_values( $wanted ),
				$wanted[$target->id] );
		}
		$json = ( new LayersDocumentContent( JsonSnapshotCodec::encode( $doc ) ) )->getCanonicalText();
		return [ 'json' => $json, 'pageId' => $context['pageId'], 'baseRevisionId' => $context['baseRevisionId'],
			'current' => $current, 'selected' => $wanted, 'version' => $row['revision'], 'label' => $target->label ];
	}

	public function prepare( Title $owner, int $rev, int $id, Authority $authority ): ?array {
		try {
			return $this->plan( $owner, $rev, $id, $owner->getLatestRevID( IDBAccessObject::READ_LATEST ), $authority );
		} catch ( \DomainException | \InvalidArgumentException | \JsonException $e ) {
			return null;
		}
	}

	public function restore( Title $owner, int $rev, int $id, int $base, Authority $authority ): int {
		try {
			$plan = $this->plan( $owner, $rev, $id, $base, $authority );
			$summary = wfMessage( 'layers-shared-history-summary' )->numParams( $plan['version'] )
				->plaintextParams( $plan['label'] )->inContentLanguage()->text();
			return $this->publisher->publish( $owner, $authority, $base, $plan['json'], $summary, null,
				$plan['pageId'], null, function () use ( $owner, $rev, $id, $authority, $plan ) {
					$groups = $this->groups( $owner, $rev, $authority );
					[ $group, $row ] = self::selection( $groups, $id );
					$selected = $this->snapshot( $groups, $group, $row, $authority );
					if ( JsonSnapshotCodec::encode( $selected ) !== JsonSnapshotCodec::encode( $plan['selected'] ) ) {
						throw new PublicationException( 'layers-restore-unavailable' );
					}
				} );
		} catch ( \DomainException | \InvalidArgumentException | \JsonException $e ) {
			throw new PublicationException( $e->getMessage() === 'layers-edit-conflict' ?
				'layers-edit-conflict' : 'layers-restore-unavailable' );
		}
	}
}
