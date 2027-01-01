<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Api\ApiMain;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Api\ApiLayersDrawings;
use MediaWiki\Extension\Layers\Api\ApiLayersMissingPdfImportOutcome;
use MediaWiki\Extension\Layers\Api\ApiLayersMissingPdfImportPublish;
use MediaWiki\Extension\Layers\Api\ApiLayersMissingPdfImportRead;
use MediaWiki\Extension\Layers\Api\ApiLayersPdfCreationRead;
use MediaWiki\Extension\Layers\Api\ApiLayersPublish;
use MediaWiki\Extension\Layers\Api\ApiLayersRead;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyImportCreationDraftRebase;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyImportCreationPublish;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyImportCreationRead;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyImportCreationRebase;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyImportRead;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyPdfImportCatalog;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyPdfImportPublish;
use MediaWiki\Extension\Layers\Api\ApiLayersWorkingCopyPdfImportRead;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Fields\PageFieldText;
use MediaWiki\Extension\Layers\Hooks\PageOwnedAdmissionHooks;
use MediaWiki\Extension\Layers\Hooks\PageOwnedPilotLifecycleHooks;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Migration\FilePageMigration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Migration\MigrationUndo;
use MediaWiki\Extension\Layers\Migration\PageCopyMigration;
use MediaWiki\Extension\Layers\Migration\SharedLayerHistory;
use MediaWiki\Extension\Layers\Migration\SlidePageMigration;
use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use MediaWiki\Page\MergeHistoryFactory;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\SpecialPage\SpecialPage;
use OldRevisionImporter;
use Wikimedia\Rdbms\IDBAccessObject;

/** Shared native pilot composition. Does not register endpoints or hooks by itself. */
class PageOwnedPilot {
	private MediaWikiServices $services;
	private PageOwnedScope $scope;
	private PagePublicationService $publisher;
	private PageReadService $reader;
	private NewPageDrawing $newDrawings;

	/**
	 * @param MediaWikiServices $services Fully initialized native service container
	 * @param string[] $ownerKeys Titles, as exact prefixed DB keys, that may start drawings; see PageOwnedScope
	 * @param int[] $namespaces Namespaces all of whose pages may start drawings
	 */
	public function __construct( MediaWikiServices $services, array $ownerKeys = [], array $namespaces = [] ) {
		$this->scope = PageOwnedScope::newFromServices( $services, $ownerKeys, $namespaces );
		$this->services = $services;
		$access = new PageHistoryAccess( $services->getRevisionLookup(), true );
		$sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory(),
			(bool)$services->getMainConfig()->get( 'LayersWikiImages' ) );
		$this->publisher = new PagePublicationService( $services->getWikiPageFactory(), $access, $sources,
			new PageRevisionWriter(), new PublicationAdmissionContext(), $services->getHookContainer(),
			$services->getUserFactory() );
		$this->reader = new PageReadService( $access, $sources, new SourceRenditions( $services->getUrlUtils() ) );
		$config = $services->getMainConfig();
		$this->newDrawings = new NewPageDrawing( $sources, new SourceRenditions( $services->getUrlUtils() ),
			$services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory(), [
				'width' => $config->get( 'LayersSlideDefaultWidth' ),
				'height' => $config->get( 'LayersSlideDefaultHeight' ),
				'maxWidth' => $config->get( 'LayersSlideMaxWidth' ),
				'maxHeight' => $config->get( 'LayersSlideMaxHeight' ),
				'backgroundColor' => $config->get( 'LayersSlideDefaultBackground' )
			] );
	}

	/** Shared history is separate from ordinary revision reads and writes. */
	public function newSharedHistory(): SharedLayerHistory {
		return new SharedLayerHistory( $this->services, $this->scope, $this->publisher );
	}

	/** @return PageOwnedScope Pages taking part in the pilot */
	public function getScope(): PageOwnedScope {
		return $this->scope;
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersPublish
	 */
	public function newPublishApi( ApiMain $main, string $name ): ApiLayersPublish {
		return new ApiLayersPublish( $main, $name, $this->publisher, $this->services->getTitleFactory(),
			$this->scope, fn (): PageWorkingCopyImportPublicationService =>
				new PageWorkingCopyImportPublicationService(
					new PageWorkingCopyImportReadService( $this->newIdentityResolver(),
						$this->services->getTitleFactory(), $this->reader, $this->scope ),
					$this->publisher, $this->services->getTitleFactory(), $this->services->getConnectionProvider() ),
			$this );
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersRead
	 */
	public function newReadApi( ApiMain $main, string $name ): ApiLayersRead {
		$config = $this->services->getMainConfig();
		return new ApiLayersRead( $main, $name, $this->reader, $this->services->getTitleFactory(),
			$this->scope, [ $this, 'prepareBoundViewers' ],
			$config->has( 'LayersBindingReadMaxAge' ) ? (int)$config->get( 'LayersBindingReadMaxAge' ) : 0,
			[ $this, 'prepareFullSizeViewer' ], [ $this, 'preparePdfEditorPage' ] );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersPdfCreationRead */
	public function newPdfCreationReadApi( ApiMain $main, string $name ): ApiLayersPdfCreationRead {
		return new ApiLayersPdfCreationRead( $main, $name, $this->newMissingPdfEditorReadService() );
	}

	/**
	 * Compose the exact native missing-PDF preparation for a bound Special:EditLayersPage request.
	 * This is initialization data only and does not authorize publication.
	 *
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $expected
	 * @param int $targetPage
	 * @param Authority $authority
	 * @param string|null $sourceKey Exact current selected occurrence and PDF source
	 * @return array
	 */
	public function prepareMissingPdfEditor( int $pageId, int $revisionId, int $start, string $expected,
		int $targetPage, Authority $authority, ?string $sourceKey = null
	): array {
		return $this->newMissingPdfEditorReadService()->read( $pageId, $revisionId, $start, $expected,
			$targetPage, $authority, $sourceKey );
	}

	private function newMissingPdfEditorReadService(): PageMissingPdfEditorReadService {
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		return new PageMissingPdfEditorReadService(
			$this, $this->newIdentityResolver(), $this->services->getRevisionLookup(), $this->reader,
			$sources, $this->newDrawings, new SourceRenditions( $this->services->getUrlUtils() ) );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersMissingPdfImportRead */
	public function newMissingPdfImportReadApi( ApiMain $main, string $name ): ApiLayersMissingPdfImportRead {
		return new ApiLayersMissingPdfImportRead( $main, $name, $this->newMissingPdfImportPreparation(),
			$this->services->getService( 'LayersRateLimiter' ) );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersMissingPdfImportPublish */
	public function newMissingPdfImportPublishApi( ApiMain $main, string $name ): ApiLayersMissingPdfImportPublish {
		$services = $this->services;
		$access = new PageHistoryAccess( $services->getRevisionLookup() );
		$sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory() );
		return new ApiLayersMissingPdfImportPublish( $main, $name,
			new PageMissingPdfImportPublicationService( $this->newMissingPdfImportPreparation(), $this->publisher,
				$this->newIdentityResolver(), $services->getTitleFactory(), $this->scope,
				$services->getRevisionLookup(), $access, $sources, $services->getConnectionProvider() ) );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersMissingPdfImportOutcome */
	public function newMissingPdfImportOutcomeApi( ApiMain $main, string $name ): ApiLayersMissingPdfImportOutcome {
		$s = $this->services;
		$access = new PageHistoryAccess( $s->getRevisionLookup() );
		$sources = new SourceVersionResolver( $s->getRepoGroup()->getLocalRepo(), $s->getTitleFactory() );
		$reader = new PageWorkingCopyPdfImportReadService( $this->newIdentityResolver(), $s->getTitleFactory(),
			$this->scope, $access, $sources, new SourceRenditions( $s->getUrlUtils() ), $this->newDrawings );
		return new ApiLayersMissingPdfImportOutcome( $main, $name, new PageMissingPdfImportOutcomeReadService(
			$this, $this->newIdentityResolver(), $s->getTitleFactory(), $s->getRevisionLookup(), $access,
			$reader, $sources ), $s->getService( 'LayersRateLimiter' ) );
	}

	private function newMissingPdfImportPreparation(): PageMissingPdfImportPreparation {
		$services = $this->services;
		$access = new PageHistoryAccess( $services->getRevisionLookup() );
		$sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory() );
		$renditions = new SourceRenditions( $services->getUrlUtils() );
		return new PageMissingPdfImportPreparation(
			new PageMissingPdfSetPreparation( $this, $this->newIdentityResolver(), $services->getRevisionLookup(),
				$this->reader, $sources, $this->newDrawings, $renditions ),
			new PageWorkingCopyPdfImportReadService( $this->newIdentityResolver(), $services->getTitleFactory(),
				$this->scope, $access, $sources, $renditions, $this->newDrawings ) );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersWorkingCopyPdfImportRead */
	public function newWorkingCopyPdfImportReadApi( ApiMain $main, string $name ): ApiLayersWorkingCopyPdfImportRead {
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		return new ApiLayersWorkingCopyPdfImportRead( $main, $name,
			new PageWorkingCopyPdfImportReadService( $this->newIdentityResolver(),
				$this->services->getTitleFactory(), $this->scope,
				new PageHistoryAccess( $this->services->getRevisionLookup() ), $sources,
				new SourceRenditions( $this->services->getUrlUtils() ), $this->newDrawings ),
			$this->services->getService( 'LayersRateLimiter' ) );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersWorkingCopyPdfImportPublish */
	public function newWorkingCopyPdfImportPublishApi( ApiMain $main, string $name
	): ApiLayersWorkingCopyPdfImportPublish {
		$services = $this->services;
		$access = new PageHistoryAccess( $services->getRevisionLookup() );
		$sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory() );
		$reader = new PageWorkingCopyPdfImportReadService( $this->newIdentityResolver(),
			$services->getTitleFactory(), $this->scope, $access, $sources,
			new SourceRenditions( $services->getUrlUtils() ), $this->newDrawings );
		return new ApiLayersWorkingCopyPdfImportPublish( $main, $name,
			new PageWorkingCopyPdfImportPublicationService( $reader, $this->publisher,
				$services->getTitleFactory(), $services->getConnectionProvider(), $access, $sources, $this->scope ) );
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersWorkingCopyImportRead
	 */
	public function newWorkingCopyImportReadApi( ApiMain $main, string $name ): ApiLayersWorkingCopyImportRead {
		return new ApiLayersWorkingCopyImportRead( $main, $name,
			new PageWorkingCopyImportReadService( $this->newIdentityResolver(),
				$this->services->getTitleFactory(), $this->reader, $this->scope ) );
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersWorkingCopyImportCreationRead
	 */
	public function newWorkingCopyImportCreationReadApi( ApiMain $main, string $name
	): ApiLayersWorkingCopyImportCreationRead {
		return new ApiLayersWorkingCopyImportCreationRead( $main, $name, $this->newCreationImportService() );
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersWorkingCopyImportCreationPublish
	 */
	public function newWorkingCopyImportCreationPublishApi( ApiMain $main, string $name
	): ApiLayersWorkingCopyImportCreationPublish {
		return new ApiLayersWorkingCopyImportCreationPublish( $main, $name, $this->newCreationImportService() );
	}

	private function newCreationImportService(): PageWorkingCopyImportCreationService {
		$identities = $this->newIdentityResolver();
		$titles = $this->services->getTitleFactory();
		return new PageWorkingCopyImportCreationService(
			new PageWorkingCopyImportCreationTarget( $this, $identities,
				$this->services->getRevisionLookup(), $this->reader ), $this->reader,
			new PageWorkingCopyImportReadService( $identities, $titles, $this->reader, $this->scope ),
			$this->publisher, $titles, $this->scope, $this->services->getConnectionProvider() );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersWorkingCopyImportCreationRebase */
	public function newWorkingCopyImportCreationRebaseApi( ApiMain $main, string $name
	): ApiLayersWorkingCopyImportCreationRebase {
		return new ApiLayersWorkingCopyImportCreationRebase( $main, $name, $this );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersWorkingCopyImportCreationDraftRebase */
	public function newWorkingCopyImportCreationDraftRebaseApi( ApiMain $main, string $name
	): ApiLayersWorkingCopyImportCreationDraftRebase {
		return new ApiLayersWorkingCopyImportCreationDraftRebase( $main, $name, $this );
	}

	/**
	 * Derive historical embed context for an earlier creation draft without trusting its label or payload.
	 * This helper returns the existing re-admission contract, never application/write authority.
	 * A caller must also retain and compare the original native empty member, source pin and local work.
	 * Ambiguous historical occurrences refuse; the explicit-selection route remains unchanged.
	 *
	 * @param int $pageId Trusted current native owning page
	 * @param int $currentRevisionId Exact current edit base
	 * @param string $originSurfaceId Claimed historical canonical pending ID
	 * @param int $originRevisionId Exact readable revision on the same page
	 * @param Authority $authority Original request authority
	 * @return array Historical origin and current creation admission
	 */
	public function prepareCreationDraftRebase( int $pageId, int $currentRevisionId,
		string $originSurfaceId, int $originRevisionId, Authority $authority
	): array {
		try {
			if ( $originRevisionId < 1 || $originRevisionId > $currentRevisionId ||
				!preg_match( '/^[A-Za-z0-9_.:-]{1,80}$/D', $originSurfaceId ) ) {
				throw new \DomainException();
			}
			$captured = $this->captureCreationDraftOrigin( $pageId, $currentRevisionId,
				$originSurfaceId, $originRevisionId, $authority );
			$origin = $captured['origin'];
			$prepared = $this->prepareCreationRebase( $pageId, $currentRevisionId, $originSurfaceId,
				$originRevisionId, $origin['selection']['start'], $origin['selection']['expected'], $authority );
			$fresh = $this->captureCreationDraftOrigin( $pageId, $currentRevisionId,
				$originSurfaceId, $originRevisionId, $authority );
			if ( $captured !== $fresh ) {
				throw new \DomainException();
			}
			$confirmed = $this->prepareCreationRebase( $pageId, $currentRevisionId, $originSurfaceId,
				$originRevisionId, $origin['selection']['start'], $origin['selection']['expected'], $authority );
			if ( $prepared !== $confirmed ) {
				throw new \DomainException();
			}
			$last = $this->captureCreationDraftOrigin( $pageId, $currentRevisionId,
				$originSurfaceId, $originRevisionId, $authority );
			if ( $captured !== $last ) {
				throw new \DomainException();
			}
			$owner = $this->newIdentityResolver()->resolveForEdit( $pageId, $currentRevisionId, $authority );
			$historical = $this->services->getRevisionLookup()->getRevisionById(
				$originRevisionId, IDBAccessObject::READ_LATEST );
			if ( $owner->getPrefixedDBkey() !== $prepared['creation']['target']['owner'] ||
				!$this->scope->includes( $owner, IDBAccessObject::READ_LATEST ) || !$historical ||
				$historical->getPageId() !== $pageId ||
				!RevisionRecord::userCanBitfield( $historical->getVisibility(), RevisionRecord::DELETED_TEXT,
					$authority, $historical->getPage() ) ) {
				throw new \DomainException();
			}
			return $prepared;
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-working-copy-import-unavailable' );
		}
	}

	private function captureCreationDraftOrigin( int $pageId, int $currentRevisionId,
		string $originSurfaceId, int $originRevisionId, Authority $authority
	): array {
		$owner = $this->newIdentityResolver()->resolveForEdit( $pageId, $currentRevisionId, $authority );
		if ( $authority->getUser()->getId() <= 0 || !$this->scope->includes( $owner, IDBAccessObject::READ_LATEST ) ) {
			throw new \DomainException();
		}
		$origin = $this->services->getRevisionLookup()->getRevisionById(
			$originRevisionId, IDBAccessObject::READ_LATEST );
		if ( !$origin || $origin->getPageId() !== $pageId ||
			!RevisionRecord::userCanBitfield( $origin->getVisibility(), RevisionRecord::DELETED_TEXT,
				$authority, $origin->getPage() ) ) {
			throw new \DomainException();
		}
		$main = $origin->getContent( SlotRecord::MAIN, RevisionRecord::FOR_THIS_USER, $authority );
		if ( !$main instanceof WikitextContent ) {
			throw new \DomainException();
		}
		$bundle = $origin->hasSlot( PageRevisionWriter::SLOT ) ?
			$this->reader->read( $owner, $originRevisionId, $authority, $pageId, [] ) : null;
		$surfaces = $bundle['snapshot']['surfaces'] ?? [];
		foreach ( $surfaces as $surface ) {
			if ( $surface['id'] === $originSurfaceId ) {
				throw new \DomainException();
			}
		}
		$matches = [];
		foreach ( $this->newRewriter()->scan( $main->getText(), $this->fileTargets() ) as $candidate ) {
			$name = $this->missingName( $candidate, $pageId, $surfaces );
			if ( $name !== null && NewPageDrawing::surfaceId( $pageId, $originRevisionId, $name,
				$candidate['kind'] === 'file' ? $candidate['target'] : null ) === $originSurfaceId ) {
				$matches[] = [ 'start' => $candidate['start'], 'expected' => $candidate['raw'] ];
			}
		}
		if ( count( $matches ) !== 1 ) {
			throw new \DomainException();
		}
		return [ 'origin' => [ 'pageId' => $pageId, 'revisionId' => $originRevisionId,
			'surfaceId' => $originSurfaceId, 'selection' => $matches[0] ],
			'main' => $main->getText(), 'bundle' => $bundle ];
	}

	/**
	 * Prove a historical missing-member association and freshly admit the same saved direct embed.
	 * The current canonical ID is returned separately; no old ID is accepted by publication.
	 * Callers must preserve the original source pin and atomically rebind local work, history and drafts.
	 * Neither this response nor a previous response grants application or write authority.
	 *
	 * @param int $pageId Existing native owning page
	 * @param int $currentRevisionId Explicit current revision, never latest substitution
	 * @param string $originSurfaceId Unsaved member ID admitted at the opening revision
	 * @param int $originRevisionId Exact readable opening revision on the same page
	 * @param int $originStart UTF-8 byte offset in that revision's saved main text
	 * @param string $originText Complete literal embed, which must still exist unchanged
	 * @param Authority $authority Original request authority
	 * @return array Historical origin and current creation admission; genuine stored base stays separate
	 */
	public function prepareCreationRebase( int $pageId, int $currentRevisionId, string $originSurfaceId,
		int $originRevisionId, int $originStart, string $originText, Authority $authority
	): array {
		try {
			if ( $originRevisionId < 1 || $originRevisionId > $currentRevisionId || $originStart < 0 ||
				$originStart > 2147483647 || $originText === '' || strlen( $originText ) > DocumentSchema::MAX_BYTES ||
				!mb_check_encoding( $originText, 'UTF-8' ) ||
				!preg_match( '/^[A-Za-z0-9_.:-]{1,80}$/D', $originSurfaceId ) ) {
				throw new \DomainException();
			}
			$captured = $this->captureCreationRebase( $pageId, $currentRevisionId, $originSurfaceId,
				$originRevisionId, $originStart, $originText, $authority );
			$fresh = $this->captureCreationRebase( $pageId, $currentRevisionId, $originSurfaceId,
				$originRevisionId, $originStart, $originText, $authority );
			if ( $captured !== $fresh ) {
				throw new \DomainException();
			}
			$owner = $this->newIdentityResolver()->resolveForEdit( $pageId, $currentRevisionId, $authority );
			$origin = $this->services->getRevisionLookup()->getRevisionById(
				$originRevisionId, IDBAccessObject::READ_LATEST );
			if ( $owner->getPrefixedDBkey() !== $captured['creation']['target']['owner'] ||
				!$this->scope->includes( $owner, IDBAccessObject::READ_LATEST ) || !$origin ||
				$origin->getPageId() !== $pageId ||
				!RevisionRecord::userCanBitfield( $origin->getVisibility(), RevisionRecord::DELETED_TEXT,
					$authority, $origin->getPage() ) ) {
				throw new \DomainException();
			}
			return $captured;
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-working-copy-import-unavailable' );
		}
	}

	private function captureCreationRebase( int $pageId, int $currentRevisionId, string $originSurfaceId,
		int $originRevisionId, int $originStart, string $originText, Authority $authority
	): array {
		$identities = $this->newIdentityResolver();
		$owner = $identities->resolveForEdit( $pageId, $currentRevisionId, $authority );
		if ( $authority->getUser()->getId() <= 0 || !$this->scope->includes( $owner, IDBAccessObject::READ_LATEST ) ) {
			throw new \DomainException();
		}
		$lookup = $this->services->getRevisionLookup();
		$origin = $lookup->getRevisionById( $originRevisionId, IDBAccessObject::READ_LATEST );
		if ( !$origin || $origin->getPageId() !== $pageId ||
			!RevisionRecord::userCanBitfield( $origin->getVisibility(), RevisionRecord::DELETED_TEXT,
				$authority, $origin->getPage() ) ) {
			throw new \DomainException();
		}
		$main = $origin->getContent( SlotRecord::MAIN, RevisionRecord::FOR_THIS_USER, $authority );
		if ( !$main instanceof WikitextContent ) {
			throw new \DomainException();
		}
		$originSurfaces = $origin->hasSlot( PageRevisionWriter::SLOT ) ?
			$this->reader->read( $owner, $originRevisionId, $authority, $pageId, [] )['snapshot']['surfaces'] : [];
		foreach ( $originSurfaces as $member ) {
			if ( $member['id'] === $originSurfaceId ) {
				throw new \DomainException();
			}
		}
		$matched = false;
		foreach ( $this->newRewriter()->scan( $main->getText(), $this->fileTargets() ) as $candidate ) {
			if ( $candidate['start'] !== $originStart || $candidate['raw'] !== $originText ) {
				continue;
			}
			$name = $this->missingName( $candidate, $pageId, $originSurfaces );
			if ( $name === null || NewPageDrawing::surfaceId( $pageId, $originRevisionId, $name,
				$candidate['kind'] === 'file' ? $candidate['target'] : null ) !== $originSurfaceId ) {
				throw new \DomainException();
			}
			$matched = true;
			break;
		}
		if ( !$matched ) {
			throw new \DomainException();
		}
		$current = $lookup->getRevisionById( $currentRevisionId, IDBAccessObject::READ_LATEST );
		$currentMain = $current ? $current->getContent( SlotRecord::MAIN,
			RevisionRecord::FOR_THIS_USER, $authority ) : null;
		if ( !$currentMain instanceof WikitextContent ) {
			throw new \DomainException();
		}
		foreach ( $this->newRewriter()->scan( $currentMain->getText(), $this->fileTargets() ) as $candidate ) {
			if ( $candidate['raw'] !== $originText ) {
				continue;
			}
			$init = $this->prepareBoundEditor( $pageId, $currentRevisionId,
				$candidate['start'], $originText, $authority );
			$surfaceId = $init['pageOwned']['newSurface']['id'] ?? '';
			$creation = ( new PageWorkingCopyImportCreationTarget( $this, $identities, $lookup, $this->reader ) )
				->prepare( $pageId, $currentRevisionId, $surfaceId, $candidate['start'], $originText, $authority );
			foreach ( $creation['baseBundle']['snapshot']['surfaces'] ?? [] as $member ) {
				if ( $member['id'] === $originSurfaceId ) {
					throw new \DomainException();
				}
			}
			return [ 'origin' => [ 'pageId' => $pageId, 'revisionId' => $originRevisionId,
				'surfaceId' => $originSurfaceId,
				'selection' => [ 'start' => $originStart, 'expected' => $originText ] ],
				'creation' => $creation ];
		}
		throw new \DomainException();
	}

	/**
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param string $binding
	 * @param int $targetPage
	 * @param Authority $authority
	 * @param bool $exactSource Use private original PDF delivery
	 * @return array
	 */
	public function preparePdfEditorPage( \MediaWiki\Title\Title $owner, int $revisionId,
		string $binding, int $targetPage, Authority $authority, bool $exactSource = false
	): array {
		if ( !$this->scope->includes( $owner ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		require_once __DIR__ . '/PagePdfEditorReadService.php';
		$revisions = $this->services->getRevisionLookup();
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		return ( new PagePdfEditorReadService( new PageHistoryAccess( $revisions ), $sources,
			new SourceRenditions( $this->services->getUrlUtils() ), $this->newDrawings, $revisions ) )
			->read( $owner, $revisionId, $binding, $targetPage, $authority, $exactSource );
	}

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @return ApiLayersDrawings
	 */
	public function newDrawingsApi( ApiMain $main, string $name ): ApiLayersDrawings {
		return new ApiLayersDrawings( $main, $name, $this );
	}

	/**
	 * Prepare the existing-surface editor bootstrap; does not register or render a route.
	 * Callers must serve this user-specific configuration without public caching.
	 * Historical viewing uses a separate read-only entry point, never this editor.
	 *
	 * @param string $ownerText Owner requested by the route
	 * @param int $revisionId Explicit current revision; no latest fallback
	 * @param string $surfaceId Literal selected surface ID
	 * @param Authority $authority Request authority, never a privileged substitute
	 * @param int|null $targetPage Optional page in this saved PDF set; anchor identity stays unchanged
	 * @param bool $exactPdf Use private original delivery for whole-PDF editor sessions
	 * @return array Editor initialization without snapshot data; image/PDF surfaces carry their exact rendition URL
	 * @throws \DomainException Fixed unavailable result
	 */
	public function prepareEditor( string $ownerText, int $revisionId, string $surfaceId,
		Authority $authority, ?int $targetPage = null, bool $exactPdf = false
	): array {
		$owner = $this->services->getTitleFactory()->newFromText( $ownerText );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() ||
			!$this->scope->includes( $owner ) ||
			$revisionId < 1 || $revisionId > 2147483647 || $surfaceId === '' ||
			$authority->getUser()->getId() <= 0
		) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		try {
			$lookup = $this->services->getRevisionLookup();
			( new PageHistoryAccess( $lookup ) )->assertCanPrepareEdit( $owner, $authority );
			// Historical reader controls must not prepare an editor or its source renditions.
			if ( $owner->getLatestRevID( IDBAccessObject::READ_LATEST ) !== $revisionId ) {
				throw new \DomainException();
			}
			$bundle = $this->reader->read( $owner, $revisionId, $authority, null, [ $surfaceId ], true, !$exactPdf );
			$current = $lookup->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
			if ( !$current || $current->getId() !== $revisionId || $current->getPageId() < 1 ||
				$current->getPageId() !== $owner->getArticleID()
			) {
				throw new \DomainException();
			}
		} catch ( \DomainException $e ) {
			throw new \DomainException( 'layers-editor-unavailable', 0, $e );
		}
		foreach ( $bundle['snapshot']['surfaces'] as $surface ) {
			if ( $surface['id'] !== $surfaceId ) {
				continue;
			}
			if ( $targetPage !== null && ( $surface['kind'] !== 'pdf' || $targetPage < 1 ) ) {
				throw new \DomainException( 'layers-editor-unavailable' );
			}
			$wholePdf = $surface['kind'] === 'pdf' && $this->isWholePdfGroup( $bundle['snapshot'], $surface );
			if ( $exactPdf && !$wholePdf && $surface['kind'] === 'pdf' ) {
				$bundle = $this->reader->read( $owner, $revisionId, $authority, null, [ $surfaceId ] );
			}
			if ( $surface['kind'] !== 'slide' && !( $exactPdf && $wholePdf ) &&
				!isset( $bundle['sourceRenditions'][$surfaceId] ) ) {
				break;
			}
			$init = $this->editorInit( $owner, $revisionId, $current->getPageId(), $surface,
				$bundle['sourceRenditions'][$surfaceId] ?? null, $authority );
			if ( $wholePdf ) {
				try {
					$context = $this->preparePdfEditorPage( $owner, $revisionId,
						'v1:' . $current->getPageId() . ':' . $surfaceId, $surface['source']['page'],
						$authority, $exactPdf );
				} catch ( \Throwable $error ) {
					throw new \DomainException( 'layers-editor-unavailable', 0, $error );
				}
				$init['pageOwned']['pdfContext'] = $context;
				$init['page'] = $context['page'];
				$init['pageCount'] = $context['pageCount'];
				$init['imageUrl'] = $context['rendition']['url'];
				if ( $targetPage !== null && $targetPage !== $context['page'] ) {
					$this->preparePdfEditorPage( $owner, $revisionId,
						$context['binding'], $targetPage, $authority, $exactPdf );
					$init['pageOwned']['pdfEntryPage'] = $targetPage;
				}
			}
			if ( $targetPage !== null && !isset( $init['pageOwned']['pdfContext'] ) ) {
				throw new \DomainException( 'layers-editor-unavailable' );
			}
			return $init;
		}
		throw new \DomainException( 'layers-editor-unavailable' );
	}

	/** @param array $snapshot @param array $selected @return bool */
	private function isWholePdfGroup( array $snapshot, array $selected ): bool {
		// Identity needs only surface and source fields, not a re-encoding of every layer payload.
		$anchor = (object)$selected;
		$anchor->source = (object)$selected['source'];
		$key = LayerSetIdentity::key( $anchor );
		$pages = [];
		foreach ( $snapshot['surfaces'] as $surface ) {
			$member = (object)$surface;
			if ( $member->kind !== 'slide' ) {
				$member->source = (object)$surface['source'];
			}
			if ( LayerSetIdentity::key( $member ) !== $key ) {
				continue;
			}
			$page = $member->source->page ?? null;
			if ( $member->kind !== 'pdf' || !is_int( $page ) || $page < 1 || isset( $pages[$page] ) ||
				$member->label !== $anchor->label || $member->source->repository !== $anchor->source->repository ||
				$member->source->timestamp !== $anchor->source->timestamp ||
				$member->source->sha1 !== $anchor->source->sha1
			) {
				return false;
			}
			$pages[$page] = true;
		}
		return (bool)$pages;
	}

	/**
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param int $pageId
	 * @param array $surface The drawing to edit
	 * @param array|null $rendition Pinned file rendition of an image or PDF drawing
	 * @param Authority $authority
	 * @return array Editor bootstrap
	 */
	private function editorInit( \MediaWiki\Title\Title $owner, int $revisionId, int $pageId, array $surface,
		?array $rendition, Authority $authority
	): array {
		if ( $surface['kind'] === 'slide' ) {
			$mode = [ 'imageUrl' => null, 'isSlide' => true, 'autoCreate' => false,
				'canvasWidth' => $surface['canvas']['width'], 'canvasHeight' => $surface['canvas']['height'],
				'backgroundColor' => $surface['canvas']['backgroundColor'] ?? null ];
		} else {
			// Layer coordinates stay in the surface canvas even when the rendition is narrower.
			$mode = [ 'imageUrl' => $rendition['url'] ?? null, 'isSlide' => false,
				'autoCreate' => false, 'baseWidth' => $surface['canvas']['width'],
				'baseHeight' => $surface['canvas']['height'] ];
		}
		$config = $this->services->getMainConfig();
		return [ 'filename' => $owner->getPrefixedText() ] + $mode + [
			'pageOwned' => [
				'owner' => $owner->getPrefixedDBkey(), 'revisionId' => $revisionId,
				'pageId' => $pageId,
				'surfaceId' => $surface['id'], 'readOnly' => false,
				'draftScope' => [
					'wiki' => json_encode(
						[ $config->get( 'DBname' ), $config->get( 'DBprefix' ) ], JSON_THROW_ON_ERROR ),
					'user' => (string)$authority->getUser()->getId()
				]
			]
		];
	}

	/**
	 * Publish a deliberately confirmed direct adoption from selection identity only.
	 * Internal composition: HTTP callers must enforce POST, CSRF, rate limits and confirmation.
	 * Never accepts a client-prepared snapshot, surface ID or rewritten main content.
	 *
	 * @param int $pageId
	 * @param int $baseRevisionId
	 * @param int $start UTF-8 byte offset of the selected direct embedding
	 * @param string $expected Complete original source bytes
	 * @param int $legacyRevisionId Explicit immutable legacy row ID, never latest
	 * @param string|null $fileTimestamp Exact upload version; null for slides
	 * @param Authority $authority Original actor
	 * @param string $summary
	 * @return array Confirmed native page/revision/surface identity
	 * @throws PublicationException No automatic retry, including uncertain publication failures
	 */
	public function adoptDirectEmbedding( int $pageId, int $baseRevisionId, int $start, string $expected,
		int $legacyRevisionId, ?string $fileTimestamp, Authority $authority, string $summary
	): array {
		$identities = $this->assertAdoptionScope( $pageId, $baseRevisionId, $start, $expected,
			$legacyRevisionId, $authority );
		$proposal = $this->newAdoptionPreparer( $identities )->prepare( $pageId, $baseRevisionId, $start, $expected,
			$legacyRevisionId, $fileTimestamp, $authority );
		$this->assertCurrentFileVersion( $proposal, $fileTimestamp );
		$revisionId = ( new PageOwnedAdoptionService( $identities, $this->services->getRevisionLookup(),
			$this->publisher ) )->publishPreparedSurface( $pageId, $baseRevisionId, $authority,
				$proposal['document'], $proposal['main'], $summary );
		return [ 'pageId' => $pageId, 'revisionId' => $revisionId,
			'surfaceId' => $proposal['surfaceId'], 'binding' => $proposal['binding'] ];
	}

	/**
	 * Run every adoption check without writing, for the confirmation step.
	 * The result describes what the reader is asked to confirm; it is not an authorization token.
	 *
	 * @param int $pageId
	 * @param int $baseRevisionId
	 * @param int $start
	 * @param string $expected
	 * @param int $legacyRevisionId
	 * @param Authority $authority
	 * @param string|null $fileTimestamp Exact upload version of a file embed; null for slides
	 * @return array owner Title, label, setName, revision, timestamp and userId of the copied drawing,
	 *  and for files the file page Title the drawing stays pinned to
	 * @throws PublicationException Same fixed failures adoption would report
	 */
	public function previewDirectAdoption( int $pageId, int $baseRevisionId, int $start, string $expected,
		int $legacyRevisionId, Authority $authority, ?string $fileTimestamp = null
	): array {
		$identities = $this->assertAdoptionScope( $pageId, $baseRevisionId, $start, $expected,
			$legacyRevisionId, $authority );
		$proposal = $this->newAdoptionPreparer( $identities )->prepare( $pageId, $baseRevisionId, $start, $expected,
			$legacyRevisionId, $fileTimestamp, $authority );
		$this->assertCurrentFileVersion( $proposal, $fileTimestamp );
		$record = $this->services->getService( 'LayersDatabase' )->getLayerSetForAdoption( $legacyRevisionId );
		if ( !$record ) {
			throw new PublicationException( 'layers-legacy-revision-unavailable' );
		}
		try {
			$owner = $identities->resolveForEdit( $pageId, $baseRevisionId, $authority );
		} catch ( \DomainException $e ) {
			throw new PublicationException( $e->getMessage() );
		}
		$file = $fileTimestamp === null ? null :
			$this->services->getTitleFactory()->makeTitle( NS_FILE, $proposal['legacySelection']['imgName'] );
		return [
			'owner' => $owner, 'file' => $file,
			'label' => $file ? $file->getText() :
				substr( $proposal['legacySelection']['imgName'], strlen( LayersConstants::SLIDE_PREFIX ) ),
			'setName' => $proposal['legacySelection']['name'], 'revision' => (int)$record['revision'],
			'timestamp' => (string)$record['timestamp'], 'userId' => (int)( $record['userId'] ?? 0 )
		];
	}

	/**
	 * Shared slides and file drawings on the current revision that an editor can make owned by the page.
	 * Each entry names the exact legacy row, and for files the exact file version, shown now;
	 * confirmation revalidates everything.
	 * @param int $pageId
	 * @param int $revisionId Displayed revision; must still be current
	 * @param Authority $authority
	 * @return array[] label, setName and confirmation route parameters
	 */
	public function listAdoptionCandidates( int $pageId, int $revisionId, Authority $authority ): array {
		try {
			if ( $authority->getUser()->getId() <= 0 ) {
				return [];
			}
			$lookup = $this->services->getRevisionLookup();
			$owner = $this->newIdentityResolver()->resolveForEdit( $pageId, $revisionId, $authority );
			if ( !$this->scope->includes( $owner ) ) {
				return [];
			}
			$revision = $lookup->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
			$main = $revision ? $revision->getContent( SlotRecord::MAIN,
				RevisionRecord::FOR_THIS_USER, $authority ) : null;
			if ( !$main instanceof WikitextContent ) {
				return [];
			}
			$db = $this->services->getService( 'LayersDatabase' );
			$entries = [];
			foreach ( $this->newRewriter()->scan( $main->getText(), $this->fileTargets() ) as $candidate ) {
				try {
					$options = $candidate['options'];
					if ( PageOwnedBindingOptions::extract( $options ) !== null ||
						PageOwnedBindingOptions::named( $options, $candidate['kind'], $candidate['target'] ) !== null
					) {
						continue;
					}
					if ( $candidate['kind'] === 'file' ) {
						$entry = $this->fileAdoptionCandidate( $candidate, $db );
						if ( $entry ) {
							$entry['params'] = [ 'pageid' => $pageId, 'revid' => $revisionId ] + $entry['params'];
							$entries[] = $entry;
						}
						continue;
					}
					$imgName = LayersConstants::SLIDE_PREFIX . $candidate['target'];
					$setName = self::explicitSetName( $candidate['options'] );
					$row = $setName === null ?
						$db->getLatestLayerSet( $imgName, LayersConstants::TYPE_SLIDE ) :
						$db->getLayerSetByName( $imgName, LayersConstants::TYPE_SLIDE, $setName );
					if ( !$row ) {
						continue;
					}
					// getLayerSetByName() returns setName; getLatestLayerSet() returns name.
					$rowName = (string)( $row['setName'] ?? $row['name'] ?? '' );
					DirectEmbeddingSelection::assertMatches( $candidate,
						[ 'imgName' => $imgName, 'name' => $rowName, 'page' => 1 ],
						$setName === null ? $rowName : null );
					$entries[] = [ 'label' => $candidate['target'], 'setName' => $rowName, 'params' => [
						'pageid' => $pageId, 'revid' => $revisionId, 'start' => $candidate['start'],
						'expected' => $candidate['raw'], 'legacyrev' => (int)$row['id']
					] ];
				} catch ( \InvalidArgumentException $e ) {
					// Embeds the conservative source rules cannot adopt are simply not offered.
				}
			}
			return $entries;
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			return [];
		}
	}

	/**
	 * A legacy file drawing shown by an explicit named set, pinned to the file version it is shown on now.
	 * @param array $candidate Direct file embed from the source scanner
	 * @param LayersDatabase $db
	 * @return array|null Entry, or null when the embed shows no adoptable drawing
	 * @throws \InvalidArgumentException When the embed does not match the row exactly
	 */
	private function fileAdoptionCandidate( array $candidate, LayersDatabase $db ): ?array {
		$setName = self::explicitSetName( $candidate['options'] );
		$title = $this->services->getTitleFactory()->newFromText( $candidate['target'] );
		$file = $setName !== null && $title ?
			$this->services->getRepoGroup()->getLocalRepo()->findFile( $title ) : false;
		if ( !$file || !$file->exists() || $file->isDeleted( File::DELETED_FILE ) ) {
			return null;
		}
		$page = 1;
		foreach ( $candidate['options'] as $option ) {
			$parts = explode( '=', $option, 2 );
			if ( strtolower( trim( $parts[0], " \t\r\n\f" ) ) === 'page' && isset( $parts[1] ) ) {
				$page = (int)trim( $parts[1], " \t\r\n\f" );
			}
		}
		// Legacy file embeds show the set saved for the current file version.
		$row = $db->getLayerSetByName( $file->getName(), $file->getSha1(), $setName, max( 1, $page ) );
		if ( !$row ) {
			return null;
		}
		$rowName = (string)( $row['setName'] ?? $row['name'] ?? '' );
		DirectEmbeddingSelection::assertMatches( $candidate,
			[ 'imgName' => $file->getName(), 'name' => $rowName, 'page' => (int)( $row['page'] ?? $page ) ] );
		return [ 'label' => $file->getTitle()->getText(), 'setName' => $rowName, 'params' => [
			'start' => $candidate['start'], 'expected' => $candidate['raw'], 'legacyrev' => (int)$row['id'],
			'filets' => $file->getTimestamp()
		] ];
	}

	/**
	 * @param string[] $options
	 * @return string|null Literal selector value, or null when the slide shows its latest set
	 */
	private static function explicitSetName( array $options ): ?string {
		foreach ( $options as $option ) {
			$parts = explode( '=', $option, 2 );
			$key = strtolower( trim( $parts[0], " \t\r\n\f" ) );
			if ( in_array( $key, [ 'layerset', 'layers', 'layer' ], true ) && isset( $parts[1] ) ) {
				return trim( $parts[1], " \t\r\n\f" );
			}
		}
		return null;
	}

	/**
	 * Common adoption preflight: pilot switch, actor, bounds, native owner/base and scope.
	 * @param int $pageId
	 * @param int $baseRevisionId
	 * @param int $start
	 * @param string $expected
	 * @param int $legacyRevisionId
	 * @param Authority $authority
	 * @return PageOwnedIdentityResolver
	 */
	private function assertAdoptionScope( int $pageId, int $baseRevisionId, int $start, string $expected,
		int $legacyRevisionId, Authority $authority
	): PageOwnedIdentityResolver {
		if ( $authority->getUser()->getId() <= 0 ) {
			throw new PublicationException( 'layers-publication-disabled' );
		}
		if ( $start < 0 || $expected === '' || $legacyRevisionId < 1 || $legacyRevisionId > 2147483647 ) {
			throw new PublicationException( 'layers-invalid-publication-request' );
		}
		$identities = $this->newIdentityResolver();
		try {
			$owner = $identities->resolveForEdit( $pageId, $baseRevisionId, $authority );
		} catch ( \DomainException $e ) {
			throw new PublicationException( $e->getMessage() );
		}
		if ( !$this->scope->includes( $owner ) ) {
			throw new PublicationException( 'layers-publication-disabled' );
		}
		return $identities;
	}

	/**
	 * A file drawing is adopted only onto the version the page shows now. An older version would
	 * silently change the page's image, so a confirmation opened before a re-upload is refused.
	 * @param array $proposal Prepared adoption
	 * @param string|null $fileTimestamp
	 */
	private function assertCurrentFileVersion( array $proposal, ?string $fileTimestamp ): void {
		if ( $fileTimestamp === null ) {
			return;
		}
		$title = $this->services->getTitleFactory()->makeTitle( NS_FILE, $proposal['legacySelection']['imgName'] );
		$file = $this->services->getRepoGroup()->getLocalRepo()->findFile( $title, [ 'latest' => true ] );
		if ( !$file || !$file->exists() || $file->getTimestamp() !== $fileTimestamp ) {
			throw new PublicationException( 'layers-source-unavailable' );
		}
	}

	/** @return callable Canonical `File:` target of a link head, or null for anything that is not a file */
	private function fileTargets(): callable {
		$titles = $this->services->getTitleFactory();
		return static function ( string $name ) use ( $titles ): ?string {
			$title = $titles->newFromText( $name );
			return $title && $title->getNamespace() === NS_FILE && !$title->hasFragment() &&
				!$title->isExternal() ? 'File:' . $title->getDBkey() : null;
		};
	}

	/**
	 * The page drawing a scanned embed selects, by binding or by `<pageId>:<name>`.
	 * @param array $candidate From DirectEmbeddingRewriter::scan()
	 * @param array[]|callable $surfaces The page's drawings, or a function that reads them
	 * @param int $pageId The page carrying the embed; its bare names are its own drawings after the migration
	 * @param Authority $authority Current editor, after native owner admission
	 * @return array|null Canonical identity
	 * @throws \InvalidArgumentException For a malformed selector
	 */
	private function embedBinding( array $candidate, $surfaces, int $pageId, Authority $authority ): ?array {
		$binding = PageOwnedBindingOptions::extract( $candidate['options'] );
		$named = $binding === null ? PageOwnedBindingOptions::named( $candidate['options'], $candidate['kind'],
			$candidate['target'], self::bareOwner( $pageId ) ) : null;
		if ( $named === null ) {
			return $binding;
		}
		$surfaces = is_callable( $surfaces ) ? $surfaces() : $surfaces;
		$sourcePage = $candidate['kind'] === 'file' ?
			$this->effectiveEditorSourcePage( $candidate, $surfaces, $pageId, $authority ) : null;
		$surfaceId = PageOwnedBinding::resolveNamed( $named, $surfaces,
			$candidate['kind'], $candidate['kind'] === 'file' ? $candidate['target'] : null,
			$sourcePage );
		return $surfaceId === null ? null : [ 'pageId' => $named['pageId'], 'surfaceId' => $surfaceId ];
	}

	/**
	 * @param array $candidate Scanned embed
	 * @param File|null $sourceFile Authorized pinned source, or null for the current native file
	 * @return int Native selected file page, or 1
	 */
	private function effectiveSourcePage( array $candidate, ?File $sourceFile = null ): int {
		if ( $candidate['kind'] !== 'file' ) {
			return 1;
		}
		$page = ExpandedFileOptions::requestedPage( $candidate['options'] );
		$title = $this->services->getTitleFactory()->newFromText( $candidate['target'] );
		$file = $sourceFile ?? ( $title ? $this->services->getRepoGroup()->findFile( $title ) : false );
		if ( $file && $file->getMimeType() !== 'application/pdf' ) {
			return 1;
		}
		return $file && $file->isMultipage() && $file->pageCount() > 0 ? min( $page, $file->pageCount() ) : $page;
	}

	/**
	 * Select within the saved PDF version, keeping current-file semantics for a still-missing set.
	 * Only native editor admission calls this; migration and copy retain their existing interpretation.
	 * @param array $candidate Exact saved occurrence
	 * @param array[] $surfaces Authorized owning revision's complete snapshot
	 * @param int $pageId Admitted owner
	 * @param Authority $authority Original editor authority
	 * @return int Native effective page within the exact source version
	 */
	private function effectiveEditorSourcePage( array $candidate, array $surfaces, int $pageId,
		Authority $authority
	): int {
		$named = PageOwnedBindingOptions::named( $candidate['options'], $candidate['kind'],
			$candidate['target'], self::bareOwner( $pageId ) );
		if ( $candidate['kind'] !== 'file' || $named === null || $named['pageId'] !== $pageId ) {
			return $this->effectiveSourcePage( $candidate );
		}
		$members = array_values( array_filter( $surfaces, static fn ( array $surface ): bool =>
			$surface['kind'] === 'pdf' && $surface['source']['fileTitle'] === $candidate['target'] &&
			DrawingName::key( (string)$surface['label'] ) === DrawingName::key( $named['name'] ) ) );
		if ( !$members ) {
			return $this->effectiveSourcePage( $candidate );
		}
		self::existingPdfSource( $candidate, (string)$members[0]['label'], $members );
		$content = new LayersDocumentContent( JsonSnapshotCodec::encode(
			[ 'schemaVersion' => 1, 'surfaces' => $members ] ) );
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		$files = $sources->resolve( $content, $authority );
		return $this->effectiveSourcePage( $candidate, $files[$members[0]['id']] );
	}

	/**
	 * @param int $pageId
	 * @return int|null The page, once the migration has made bare names mean its own drawings
	 */
	private static function bareOwner( int $pageId ): ?int {
		return MigrationState::isCompleteNow() ? $pageId : null;
	}

	/**
	 * A name this page's own embed gives a drawing the page does not have yet, so an editor may create it.
	 * @param array $candidate From DirectEmbeddingRewriter::scan()
	 * @param int $pageId The page carrying the embed
	 * @param array[] $surfaces The page's drawings
	 * @param Authority|null $authority Current editor, or null for unchanged earlier-draft matching
	 * @return string|null
	 * @throws \InvalidArgumentException For a malformed selector
	 */
	private function missingName( array $candidate, int $pageId, array $surfaces,
		?Authority $authority = null
	): ?string {
		if ( PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
			return null;
		}
		$named = PageOwnedBindingOptions::named( $candidate['options'], $candidate['kind'], $candidate['target'],
			self::bareOwner( $pageId ) );
		if ( $named === null || $named['pageId'] !== $pageId ) {
			return null;
		}
		$page = $authority === null ? $this->effectiveSourcePage( $candidate ) :
			$this->effectiveEditorSourcePage( $candidate, $surfaces, $pageId, $authority );
		$label = $named['name'];
		foreach ( $surfaces as $surface ) {
			if ( $surface['kind'] === 'slide' && LayerSetIdentity::templateSlideScope( $surface['id'] ) !==
				LayerSetIdentity::templateSlideScope( $candidate['surfaceId'] ?? '' ) ) {
				continue;
			}
			if ( DrawingName::key( (string)$surface['label'] ) !== DrawingName::key( $named['name'] ) ||
				( $surface['kind'] === 'slide' ) !== ( $candidate['kind'] === 'slide' ) ||
				( $candidate['kind'] === 'file' && $surface['source']['fileTitle'] !== $candidate['target'] ) ) {
				continue;
			}
			if ( $surface['kind'] !== 'pdf' || $surface['source']['page'] === $page ) {
				// Ambiguous stored matches cannot be treated as a new empty surface.
				return null;
			}
			$label = (string)$surface['label'];
		}
		return $label;
	}

	/**
	 * @param array $candidate Scanned embed
	 * @param string $name Layer-set name
	 * @param array[] $surfaces Authorized exact-base surfaces
	 * @return array|null The consistent source pin of an existing PDF layer set
	 */
	private static function existingPdfSource( array $candidate, string $name, array $surfaces ): ?array {
		$source = null;
		foreach ( $surfaces as $surface ) {
			if ( $candidate['kind'] !== 'file' || $surface['kind'] !== 'pdf' ||
				$surface['source']['fileTitle'] !== $candidate['target'] ||
				DrawingName::key( (string)$surface['label'] ) !== DrawingName::key( $name ) ) {
				continue;
			}
			$pin = $surface['source'];
			unset( $pin['page'] );
			if ( (string)$surface['label'] !== $name || ( $source !== null && $source !== $pin ) ) {
				throw new \DomainException( 'layers-source-unavailable' );
			}
			$source = $pin;
		}
		return $source;
	}

	/**
	 * Old unsaved drafts used page/base/name only. Offer recovery only when that exact base proves
	 * one possible target, with no upload since the base. Ambiguous records stay untouched in storage.
	 * @param array[] $candidates Authorized source scan
	 * @param array[] $surfaces Authorized exact-base snapshot
	 * @param array $surface Newly prepared surface
	 * @param RevisionRecord $base
	 * @return array|null Read-only legacy draft alias
	 */
	private function legacyDraftSurface( array $candidates, array $surfaces, array $surface,
		RevisionRecord $base
	): ?array {
		$isSlide = $surface['kind'] === 'slide';
		if ( !$isSlide && $surface['source']['timestamp'] >= $base->getTimestamp() ) {
			return null;
		}
		$nameKey = DrawingName::key( $surface['label'] );
		$id = NewPageDrawing::legacySurfaceId( $base->getPageId(), $base->getId(), $surface['label'] );
		foreach ( $surfaces as $stored ) {
			// The earlier creation rule refused every already-used page-wide name.
			if ( $stored['id'] === $id || DrawingName::key( (string)$stored['label'] ) === $nameKey ) {
				return null;
			}
		}
		$found = false;
		foreach ( $candidates as $candidate ) {
			try {
				if ( PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
					continue;
				}
				$named = PageOwnedBindingOptions::named( $candidate['options'], $candidate['kind'],
					$candidate['target'], self::bareOwner( $base->getPageId() ) );
			} catch ( \InvalidArgumentException $e ) {
				return null;
			}
			if ( !$named || $named['pageId'] !== $base->getPageId() ||
				DrawingName::key( $named['name'] ) !== $nameKey ) {
				continue;
			}
			if ( $isSlide ) {
				if ( $candidate['kind'] !== 'slide' ) {
					return null;
				}
				$found = true;
				continue;
			}
			if ( $candidate['kind'] !== 'file' || $candidate['target'] !== $surface['source']['fileTitle'] ) {
				return null;
			}
			// Reproduce the former new-draft page interpretation solely to prove a recovery alias.
			$oldPage = 1;
			if ( $surface['kind'] === 'pdf' ) {
				foreach ( $candidate['options'] as $option ) {
					$parts = explode( '=', $option, 2 );
					if ( strtolower( trim( $parts[0], " \t\r\n\f" ) ) === 'page' && isset( $parts[1] ) ) {
						$oldPage = max( 1, (int)trim( $parts[1], " \t\r\n\f" ) );
					}
				}
			}
			if ( $oldPage !== $surface['source']['page'] ||
				$this->effectiveSourcePage( $candidate ) !== $surface['source']['page'] ) {
				return null;
			}
			$found = true;
		}
		return $found ? [ 'surfaceId' => $id, 'baseRevisionId' => $base->getId() ] : null;
	}

	/**
	 * Embeds on the current revision that name another page's drawing, which this editor may copy here.
	 * Decided per request from the reader's own rights; never stored in parser output.
	 * @param int $pageId
	 * @param int $revisionId Displayed revision; must still be current
	 * @param Authority $authority
	 * @return array[] label, source Title and confirmation route parameters
	 */
	public function listCopyCandidates( int $pageId, int $revisionId, Authority $authority ): array {
		try {
			$this->assertCopyScope( $pageId, $authority );
		} catch ( PublicationException $e ) {
			return [];
		}
		return $this->newDrawingCopy()->listCandidates( $pageId, $revisionId, $authority );
	}

	/**
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $expected
	 * @param int $sourceRevisionId
	 * @param Authority $authority
	 * @return array owner and source Titles, label and source revision
	 * @throws PublicationException
	 */
	public function previewCopy( int $pageId, int $revisionId, int $start, string $expected, int $sourceRevisionId,
		Authority $authority
	): array {
		$this->assertCopyScope( $pageId, $authority );
		return $this->newDrawingCopy()->preview( $pageId, $revisionId, $start, $expected, $sourceRevisionId,
			$authority );
	}

	/**
	 * Internal composition: HTTP callers must enforce POST, CSRF, rate limits and confirmation.
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $expected
	 * @param int $sourceRevisionId
	 * @param Authority $authority
	 * @param string $note
	 * @return int New revision of this page
	 * @throws PublicationException
	 */
	public function copyDrawing( int $pageId, int $revisionId, int $start, string $expected, int $sourceRevisionId,
		Authority $authority, string $note
	): int {
		$this->assertCopyScope( $pageId, $authority );
		return $this->newDrawingCopy()->copy( $pageId, $revisionId, $start, $expected, $sourceRevisionId,
			$authority, $note );
	}

	/** @param ApiMain $main @param string $name @return ApiLayersWorkingCopyPdfImportCatalog */
	public function newWorkingCopyPdfImportCatalogApi( ApiMain $main,
		string $name
	): ApiLayersWorkingCopyPdfImportCatalog {
		return new ApiLayersWorkingCopyPdfImportCatalog( $main, $name, $this );
	}

	/**
	 * Discover complete source groups through the existing bounded native page query.
	 * @param string $search
	 * @param int $pageId Current owner to exclude
	 * @param int $limit
	 * @param Authority $authority
	 * @return array[] Authorized current owners and detached group choices
	 */
	public function searchPdfImportSources( string $search, int $pageId, int $limit, Authority $authority ): array {
		try {
			$this->assertCopyScope( $pageId, $authority );
		} catch ( PublicationException $error ) {
			return [];
		}
		return ( new DrawingCatalog( $this->services->getConnectionProvider(), $this->services->getSlotRoleStore(),
			$this->services->getTitleFactory(), [ $this, 'getPdfImportSourceSelections' ] ) )
			->search( $search, $pageId, max( 1, min( 20, $limit ) ), $authority );
	}

	/**
	 * One choice per authorized owner/file/name. PDF pages and upload versions are not names.
	 * Resolves visible retained source versions without preparing thumbnails or returning layers.
	 * The selected Import read must freshly authorize both complete groups again.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param Authority $authority
	 * @return array[] Group metadata using the lowest stored PDF page as an internal anchor
	 */
	public function getPdfImportSourceSelections( \MediaWiki\Title\Title $owner, int $revisionId,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) || $owner->hasFragment() ||
			$revisionId < 1 || $revisionId > 2147483647 ) {
			return [];
		}
		$access = new PageHistoryAccess( $this->services->getRevisionLookup() );
		$content = $access->read( $owner, $revisionId, $authority );
		$snapshot = json_decode( $content->getText(), false, 64, JSON_THROW_ON_ERROR );
		$groups = [];
		foreach ( $snapshot->surfaces as $surface ) {
			$groups[LayerSetIdentity::key( $surface )][] = $surface;
		}
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		$result = [];
		foreach ( $groups as $members ) {
			if ( $members[0]->kind !== 'pdf' ) {
				continue;
			}
			$pin = (array)$members[0]->source;
			unset( $pin['page'] );
			$pages = $ids = [];
			foreach ( $members as $surface ) {
				$candidatePin = (array)$surface->source;
				unset( $candidatePin['page'] );
				if ( $surface->kind !== 'pdf' || $surface->label !== $members[0]->label ||
					isset( $pages[$surface->source->page] ) ||
					isset( $ids[$surface->id] ) ||
					JsonSnapshotCodec::encode( $candidatePin ) !== JsonSnapshotCodec::encode( $pin ) ) {
					continue 2;
				}
				$pages[$surface->source->page] = $surface;
				$ids[$surface->id] = $surface->id;
			}
			try {
				$files = $sources->resolve( $content, $authority, array_values( $ids ) );
				if ( count( $files ) !== count( $ids ) ) {
					continue;
				}
			} catch ( \DomainException $error ) {
				continue;
			}
			ksort( $pages, SORT_NUMERIC );
			$anchor = reset( $pages );
			$result[] = [ 'id' => $anchor->id, 'label' => $anchor->label, 'kind' => 'pdf',
				'canvas' => [ 'width' => $anchor->canvas->width, 'height' => $anchor->canvas->height ],
				'fileTitle' => $anchor->source->fileTitle ];
		}
		return $result;
	}

	/**
	 * Other pages' drawings the editor may copy here, for the editor's list. Read with the caller's own rights.
	 * @param string $search Start of a page title; empty lists the pages edited last
	 * @param int $pageId The page being edited
	 * @param int $limit
	 * @param Authority $authority
	 * @param bool $forImport Include image/slide matching metadata for working-copy Import only
	 * @param bool $picker Include authorized parent descriptions in the editor picker
	 * @return array[] title, pageId, revisionId and drawings of each page
	 */
	public function searchDrawings( string $search, int $pageId, int $limit, Authority $authority,
		bool $forImport = false, bool $picker = false
	): array {
		try {
			$this->assertCopyScope( $pageId, $authority );
		} catch ( PublicationException $e ) {
			return [];
		}
		$list = $forImport ? 'getImportSourceSelections' : ( $picker ? 'getCopySources' : 'getHistorySurfaces' );
		return ( new DrawingCatalog( $this->services->getConnectionProvider(), $this->services->getSlotRoleStore(),
			$this->services->getTitleFactory(), [ $this, $list ] ) )
			->search( $search, $pageId, $limit, $authority );
	}

	/** Resolve all picker labels from one authorized snapshot per page. */
	public function getCopySources( \MediaWiki\Title\Title $owner, int $revisionId, Authority $authority ): array {
		if ( !$this->scope->includes( $owner ) || $owner->hasFragment() || $revisionId > 2147483647 ) {
			return [];
		}
		$access = new PageHistoryAccess( $this->services->getRevisionLookup() );
		[ $content, $revision ] = $access->readWithRevision( $owner, $revisionId, $authority );
		$media = new PageHistoryMedia( $this->services, $owner, $authority );
		$rows = [];
		foreach ( json_decode( $content->getText(), false, 64, JSON_THROW_ON_ERROR )->surfaces as $surface ) {
			if ( in_array( $surface->kind, [ 'slide', 'image', 'pdf' ], true ) ) {
				$rows[] = [ 'id' => $surface->id, 'label' => $surface->label ?? '', 'kind' => $surface->kind,
					'media' => $media->copyMedia( $surface, $revision ) ];
			}
		}
		return $rows;
	}

	/**
	 * Matching metadata after an exact authorized read; never permission to apply or publish.
	 * File availability and target admission are rechecked by the selected Import read path.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param Authority $authority
	 * @return array[] Image/slide identity and canvas metadata; no layer payload
	 */
	public function getImportSourceSelections( \MediaWiki\Title\Title $owner, int $revisionId,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) || $owner->hasFragment() ||
			$revisionId < 1 || $revisionId > 2147483647 ) {
			return [];
		}
		$bundle = $this->reader->read( $owner, $revisionId, $authority, null, [] );
		$members = $bundle['snapshot']['surfaces'];
		$counts = array_count_values( array_filter( array_column( $members, 'id' ), 'is_string' ) );
		$result = [];
		foreach ( $members as $surface ) {
			$id = $surface['id'] ?? null;
			$kind = $surface['kind'] ?? null;
			$label = $surface['label'] ?? null;
			$canvas = $surface['canvas'] ?? [];
			if ( !is_string( $id ) || $id === '' || strlen( $id ) > 128 || ( $counts[$id] ?? 0 ) !== 1 ||
				!in_array( $kind, [ 'image', 'slide' ], true ) || !is_string( $label ) ) {
				continue;
			}
			foreach ( [ 'width', 'height' ] as $dimension ) {
				$value = $canvas[$dimension] ?? null;
				if ( !( is_int( $value ) || is_float( $value ) ) || !is_finite( $value ) || $value <= 0 ) {
					continue 2;
				}
			}
			$fileTitle = $kind === 'image' ? ( $surface['source']['fileTitle'] ?? null ) : null;
			if ( $kind === 'image' && ( !is_string( $fileTitle ) ||
				!str_starts_with( $fileTitle, 'File:' ) || strlen( $fileTitle ) <= 5 ) ) {
				continue;
			}
			$result[] = [ 'id' => $id, 'label' => $label, 'kind' => $kind,
				'canvas' => [ 'width' => $canvas['width'], 'height' => $canvas['height'] ],
				'fileTitle' => $fileTitle ];
		}
		return $result;
	}

	/**
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $sourcePageId
	 * @param string $sourceSurfaceId
	 * @param int $sourceRevisionId
	 * @param Authority $authority
	 * @return array owner and source Titles, label and source revision
	 * @throws PublicationException
	 */
	public function previewListCopy( int $pageId, int $revisionId, int $sourcePageId, string $sourceSurfaceId,
		int $sourceRevisionId, Authority $authority
	): array {
		$this->assertCopyScope( $pageId, $authority );
		return $this->newDrawingCopy()->previewFromList( $pageId, $revisionId, $sourcePageId, $sourceSurfaceId,
			$sourceRevisionId, $authority, fn ( $owner, $surface, $revision ) =>
				( new PageHistoryMedia( $this->services, $owner, $authority ) )->copyMedia( $surface, $revision ) );
	}

	/**
	 * Internal composition: HTTP callers must enforce POST, CSRF, rate limits and confirmation.
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $sourcePageId
	 * @param string $sourceSurfaceId
	 * @param int $sourceRevisionId
	 * @param Authority $authority
	 * @param string $note
	 * @return int New revision of this page
	 * @throws PublicationException
	 */
	public function copyListDrawing( int $pageId, int $revisionId, int $sourcePageId, string $sourceSurfaceId,
		int $sourceRevisionId, Authority $authority, string $note
	): int {
		$this->assertCopyScope( $pageId, $authority );
		return $this->newDrawingCopy()->copyFromList( $pageId, $revisionId, $sourcePageId, $sourceSurfaceId,
			$sourceRevisionId, $authority, $note );
	}

	/**
	 * @param int $pageId
	 * @param Authority $authority
	 * @throws PublicationException
	 */
	private function assertCopyScope( int $pageId, Authority $authority ): void {
		$owner = $pageId > 0 ? $this->services->getTitleFactory()->newFromID( $pageId ) : null;
		if ( $authority->getUser()->getId() <= 0 || !$owner || !$this->scope->includes( $owner ) ) {
			throw new PublicationException( 'layers-publication-disabled' );
		}
	}

	/** @return PageDrawingCopy */
	private function newDrawingCopy(): PageDrawingCopy {
		return new PageDrawingCopy( $this->newIdentityResolver(), $this->services->getRevisionLookup(),
			$this->services->getTitleFactory(), $this->publisher, $this->newRewriter(), $this->fileTargets(),
			fn ( array $candidate ): int => $this->effectiveSourcePage( $candidate ) );
	}

	/** @return FilePageMigration Step 1 of the D3 migration, for the maintenance script */
	public function newFilePageMigration(): FilePageMigration {
		$lookup = $this->services->getRevisionLookup();
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		return new FilePageMigration( $this->services->getService( 'LayersDatabase' ), $this->scope,
			$this->services->getRepoGroup(), $this->services->getTitleFactory(), $lookup,
			new PageHistoryAccess( $lookup ),
			new LegacyMediaResolver( $sources ), new LegacySurfaceConverter(), $this->publisher );
	}

	/**
	 * @param bool $emitBareNames Native maintenance opts in to the approved author-facing spelling
	 * @return PageCopyMigration Step 2 of the D3 migration
	 */
	public function newPageCopyMigration( bool $emitBareNames = false ): PageCopyMigration {
		$lookup = $this->services->getRevisionLookup();
		return new PageCopyMigration( $this->services->getService( 'LayersDatabase' ), $this->scope,
			$this->services->getRepoGroup(), $this->services->getTitleFactory(), $lookup,
			new PageHistoryAccess( $lookup ), new LegacySurfaceConverter(), $this->newRewriter(),
			$this->fileTargets(), $this->services->getConnectionProvider(), $this->publisher,
			fn ( array $candidate ): int => $this->effectiveSourcePage( $candidate ), $emitBareNames );
	}

	/** @return SlidePageMigration Step 3 of the D3 migration, for the maintenance script */
	public function newSlidePageMigration(): SlidePageMigration {
		return new SlidePageMigration( $this->services->getService( 'LayersDatabase' ), $this->scope,
			$this->services->getTitleFactory(), $this->services->getRevisionLookup(),
			$this->services->getConnectionProvider(), $this->services->getSlotRoleStore(), $this->publisher );
	}

	/** @return MigrationUndo Undoes the D3 migration, for the maintenance script */
	public function newMigrationUndo(): MigrationUndo {
		return new MigrationUndo( $this->services->getConnectionProvider(), $this->services->getRevisionLookup(),
			$this->services->getTitleFactory(), $this->services->getChangeTagsStore(),
			$this->services->getDeletePageFactory(), $this->publisher,
			(int)$this->services->getMainConfig()->get( 'DeleteRevisionsBatchSize' ) );
	}

	/** @return PageOwnedIdentityResolver */
	private function newIdentityResolver(): PageOwnedIdentityResolver {
		$lookup = $this->services->getRevisionLookup();
		return new PageOwnedIdentityResolver( $this->services->getTitleFactory(), $lookup,
			new PageHistoryAccess( $lookup ) );
	}

	/**
	 * @param PageOwnedIdentityResolver $identities
	 * @return DirectAdoptionPreparationService
	 */
	private function newAdoptionPreparer( PageOwnedIdentityResolver $identities ): DirectAdoptionPreparationService {
		$db = $this->services->getService( 'LayersDatabase' );
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		$legacy = new LegacyAdoptionPreparationService( $identities, $db, new LegacyMediaResolver( $sources ),
			new LegacySurfaceConverter() );
		return new DirectAdoptionPreparationService( $identities, $this->services->getRevisionLookup(),
			$this->services->getTitleFactory(), $legacy, $this->newRewriter(),
			static fn ( string $slide ): ?string => $db->getLatestLayerSet(
				LayersConstants::SLIDE_PREFIX . $slide, LayersConstants::TYPE_SLIDE )['name'] ?? null );
	}

	/**
	 * List independently editable saved direct bindings for a page-level control.
	 * Never maps rendered occurrences to source offsets or exposes template-generated candidates.
	 * @param int $pageId
	 * @param int $revisionId Explicit displayed revision; must still be current
	 * @param Authority $authority
	 * @return array Validated route parameters and escaped-at-output labels
	 */
	public function listBoundEditorSelections( int $pageId, int $revisionId, Authority $authority ): array {
		try {
			if ( $authority->getUser()->getId() <= 0 ) {
				return [];
			}
			$lookup = $this->services->getRevisionLookup();
			$owner = ( new PageOwnedIdentityResolver( $this->services->getTitleFactory(), $lookup,
				new PageHistoryAccess( $lookup ) ) )->resolveForEdit( $pageId, $revisionId, $authority );
			if ( !$this->scope->includes( $owner ) ) {
				return [];
			}
			$revision = $lookup->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
			$main = $revision ? $revision->getContent( SlotRecord::MAIN,
				RevisionRecord::FOR_THIS_USER, $authority ) : null;
			if ( !$main instanceof WikitextContent ) {
				return [];
			}
			// One exact read for every entry; the editor route repeats full admission when opened.
			$kinds = [];
			$labels = [];
			$surfaces = $revision->hasSlot( PageRevisionWriter::SLOT ) ?
				$this->reader->read( $owner, $revisionId, $authority, $pageId, [] )['snapshot']['surfaces'] : [];
			foreach ( $surfaces as $surface ) {
				$kinds[$surface['id']] = $surface['kind'] === 'slide' ? 'slide' : 'file';
				$labels[$surface['id']] = (string)( $surface['label'] ?? $surface['id'] );
			}
			$candidates = $this->newRewriter()->scan( $main->getText(), $this->fileTargets() );
			$selections = [];
			foreach ( $candidates as $candidate ) {
				try {
					$binding = $this->embedBinding( $candidate, $surfaces, $pageId, $authority );
					$missing = $binding ? null : $this->missingName( $candidate, $pageId, $surfaces, $authority );
					$newKey = $missing === null ? '' : 'new:' . json_encode( [ $candidate['kind'],
						$candidate['kind'] === 'file' ? $candidate['target'] : null,
						DrawingName::key( $missing ),
						$this->effectiveEditorSourcePage( $candidate, $surfaces, $pageId, $authority ) ] );
					if ( $missing !== null && !isset( $selections[$newKey] ) ) {
						$selections[$newKey] = [ 'label' => $missing, 'create' => true,
							'params' => [ 'pageid' => $pageId, 'revid' => $revisionId, 'start' => $candidate['start'],
								'expected' => $candidate['raw'] ] ];
						continue;
					}
					// A slide embed edits only slides, a file embed only image/PDF surfaces.
					if ( !$binding || $binding['pageId'] !== $pageId ||
						( $kinds[$binding['surfaceId']] ?? null ) !== $candidate['kind'] ||
						isset( $selections[$binding['surfaceId']] ) ) {
						continue;
					}
					$label = $candidate['kind'] === 'file' ? substr( $candidate['target'], 5 ) : $candidate['target'];
					if ( PageOwnedBindingOptions::extract( $candidate['options'] ) === null ) {
						// A named embed's target is `<pageId>:<name>`; readers know the drawing by its name.
						$label = $labels[$binding['surfaceId']];
					}
					$selections[$binding['surfaceId']] = [ 'label' => $label, 'params' => [
						'pageid' => $pageId, 'revid' => $revisionId, 'start' => $candidate['start'],
						'expected' => $candidate['raw']
					] ];
				} catch ( \InvalidArgumentException $e ) {
					// A malformed binding must not redirect another drawing's entry.
				}
			}
			return array_values( $selections );
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			return [];
		}
	}

	/**
	 * List exact admitted missing direct routes without exposing editor initialization.
	 * @param int $pageId Native owner identity
	 * @param int $revisionId Explicit current base
	 * @param Authority $authority Original request actor
	 * @return array[] Internal creation descriptors; each editor route revalidates on use
	 */
	public function listCreationOverlaySelections( int $pageId, int $revisionId, Authority $authority ): array {
		try {
			$selections = [];
			foreach ( $this->listBoundEditorSelections( $pageId, $revisionId, $authority ) as $candidate ) {
				if ( ( $candidate['create'] ?? false ) !== true ) {
					continue;
				}
				$params = $candidate['params'];
				try {
					$init = $this->prepareBoundEditor( $params['pageid'], $params['revid'],
						$params['start'], $params['expected'], $authority );
					$admitted = $init['pageOwned'];
					$surface = $admitted['newSurface'] ?? null;
					if ( $admitted['pageId'] !== $pageId || $admitted['revisionId'] !== $revisionId ||
						!is_array( $surface ) || !in_array( $surface['kind'], [ 'image', 'pdf', 'slide' ], true )
					) {
						continue;
					}
					$selection = [ 'label' => $surface['label'], 'kind' => $surface['kind'],
						'fileTitle' => $surface['kind'] === 'slide' ? null : $surface['source']['fileTitle'],
						'page' => $surface['kind'] === 'slide' ? null : $surface['source']['page'],
						'params' => $params ];
					$key = json_encode( [ $selection['kind'], $selection['fileTitle'],
						DrawingName::key( $selection['label'] ), $selection['page'] ] );
					$selections[$key] = $selection;
				} catch ( \DomainException | \InvalidArgumentException $e ) {
					continue;
				}
			}
			$owner = $this->newIdentityResolver()->resolveForEdit( $pageId, $revisionId, $authority );
			if ( !$this->scope->includes( $owner ) ) {
				return [];
			}
			return array_values( $selections );
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			return [];
		}
	}

	/**
	 * Internal ordinary-entry admission from an exact saved direct embedding.
	 * Source bytes are checked against native main content; caller IDs are not binding proof.
	 * No public route is installed here. Slide embeds open slides, file embeds image/PDF surfaces.
	 *
	 * @param int $pageId Native owner identity
	 * @param int $revisionId Explicit current base
	 * @param int $start UTF-8 byte offset of selected direct embedding
	 * @param string $expected Complete selected embedding bytes
	 * @param Authority $authority Original request actor
	 * @param bool $exactPdf Defer PDF background delivery to the private original route
	 * @return array Authorized editor bootstrap
	 */
	public function prepareBoundEditor( int $pageId, int $revisionId, int $start, string $expected,
		Authority $authority, bool $exactPdf = false
	): array {
		try {
			if ( $start < 0 || $expected === '' || $authority->getUser()->getId() <= 0 ) {
				throw new \DomainException();
			}
			$lookup = $this->services->getRevisionLookup();
			$owner = ( new PageOwnedIdentityResolver( $this->services->getTitleFactory(), $lookup,
				new PageHistoryAccess( $lookup ) ) )->resolveForEdit( $pageId, $revisionId, $authority );
			if ( !$this->scope->includes( $owner ) ) {
				throw new \DomainException();
			}
			$revision = $lookup->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
			$main = $revision ? $revision->getContent( SlotRecord::MAIN,
				RevisionRecord::FOR_THIS_USER, $authority ) : null;
			if ( !$main instanceof WikitextContent ) {
				throw new \DomainException();
			}
			$templateSelection = str_starts_with( $expected, CreationOverlayControls::TEMPLATE_SELECTION );
			$candidates = $templateSelection ?
				[ CreationOverlayControls::templateCandidate( $this->services->getParserFactory()->create(),
					$main, $owner, $revisionId, $expected ) ] :
				$this->newRewriter()->scan( $main->getText(), $this->fileTargets() );
			foreach ( $candidates as $candidate ) {
				if ( $candidate['start'] !== $start || $candidate['raw'] !== $expected ) {
					continue;
				}
				$surfaces = $revision->hasSlot( PageRevisionWriter::SLOT ) ?
					$this->reader->read( $owner, $revisionId, $authority, $pageId, [] )['snapshot']['surfaces'] : [];
				// Template slide names are scoped to their slide. Only its own surface can bind.
				if ( isset( $candidate['surfaceId'] ) ) {
					$surfaces = array_filter( $surfaces,
						static fn ( array $s ): bool => $s['id'] === $candidate['surfaceId'] );
				}
				$binding = $this->embedBinding( $candidate, $surfaces, $pageId, $authority );
				if ( !$binding ) {
					$missing = $this->missingName( $candidate, $pageId, $surfaces, $authority );
					if ( $missing === null ) {
						throw new \DomainException();
					}
					// The drawing exists only in the editor until its first save adds it to the page.
					$new = $this->newDrawings->prepare( $pageId, $revisionId, $candidate, $missing, $authority,
						$this->effectiveEditorSourcePage( $candidate, $surfaces, $pageId, $authority ),
						self::existingPdfSource( $candidate, $missing, $surfaces ), !$exactPdf );
					if ( !TemplateCreationCandidates::matchesSource( $candidate, $new['surface']['source'] ?? [] ) ) {
						throw new \DomainException();
					}
					if ( isset( $candidate['surfaceId'] ) ) {
						$new['surface']['id'] = $candidate['surfaceId'];
						$new['surface']['canvas'] = $candidate['canvas'] + $new['surface']['canvas'];
					}
					$init = $this->editorInit( $owner, $revisionId, $pageId, $new['surface'], $new['rendition'],
						$authority );
					$init['pageOwned'] += [ 'newSurface' => $new['surface'],
						'emptyBase' => !$revision->hasSlot( PageRevisionWriter::SLOT ) ];
					if ( in_array( $new['surface']['kind'], [ 'image', 'slide' ], true ) ) {
						$init['pageOwned']['creationSelection'] = [ 'start' => $start, 'expected' => $expected ];
					}
					if ( $templateSelection ) {
						$init['pageOwned']['templateSelection'] = $expected;
					}
					$legacy = $templateSelection ? null :
						$this->legacyDraftSurface( $candidates, $surfaces, $new['surface'], $revision );
					if ( $legacy !== null ) {
						$init['pageOwned']['draftScope']['legacySurface'] = $legacy;
					}
					return $init;
				}
				if ( $binding['pageId'] !== $pageId ) {
					throw new \DomainException();
				}
				$init = $this->prepareEditor( $owner->getPrefixedText(), $revisionId,
					$binding['surfaceId'], $authority, null, $exactPdf );
				if ( $init['pageOwned']['pageId'] !== $pageId ||
					$init['isSlide'] !== ( $candidate['kind'] === 'slide' )
				) {
					throw new \DomainException();
				}
				return $init;
			}
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			// Fixed denial without reflecting source bytes or privileged diagnostics.
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		throw new \DomainException( 'layers-editor-unavailable' );
	}

	/**
	 * Native entry keeps a sparse PDF in its saved whole-set session.
	 * Lower-level creation preparation and its existing callers retain their contract.
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $expected
	 * @param Authority $authority
	 * @param string|null $sourceKey Exact source and occurrence digest from a native creation control
	 * @param bool $exactPdf Use private original delivery for missing and saved whole-PDF editor sessions
	 * @return array
	 */
	public function prepareBoundEditorEntry( int $pageId, int $revisionId, int $start, string $expected,
		Authority $authority, ?string $sourceKey = null, bool $exactPdf = false
	): array {
		$init = $this->prepareBoundEditor( $pageId, $revisionId, $start, $expected, $authority,
			$exactPdf || $sourceKey !== null );
		$target = $init['pageOwned']['newSurface'] ?? null;
		if ( $sourceKey !== null ) {
			if ( !is_array( $target ) || !in_array( $target['kind'], [ 'image', 'pdf' ], true ) ||
				!preg_match( '/\A[0-9a-f]{64}\z/D', $sourceKey ) ||
				!hash_equals( PageMissingMediaViewerReadService::sourceKey( $pageId, $revisionId, $start, $expected,
					$target ), $sourceKey ) ) {
				throw new \DomainException( 'layers-editor-unavailable' );
			}
			$init['pageOwned']['creationSourceKey'] = $sourceKey;
			$init['pageOwned']['creationSelection'] = [ 'start' => $start, 'expected' => $expected ];
			if ( $target['kind'] === 'image' ) {
				$init['imageUrl'] = PageMissingImageViewerReadService::assetUrl( $pageId, $revisionId, $start,
					$expected, $sourceKey );
			}
		}
		if ( !is_array( $target ) || $target['kind'] !== 'pdf' ) {
			return $init;
		}
		$owner = $this->services->getTitleFactory()->newFromID( $pageId, IDBAccessObject::READ_LATEST );
		$surfaces = $init['pageOwned']['emptyBase'] ? [] :
			$this->reader->read( $owner, $revisionId, $authority, $pageId, [] )['snapshot']['surfaces'];
		$members = array_values( array_filter( $surfaces,
			static fn ( array $surface ): bool => $surface['kind'] === 'pdf' &&
				$surface['source']['fileTitle'] === $target['source']['fileTitle'] &&
				DrawingName::key( $surface['label'] ) === DrawingName::key( $target['label'] ) ) );
		if ( !$members ) {
			if ( $exactPdf || $sourceKey !== null ) {
				$sourceKey ??= PageMissingMediaViewerReadService::sourceKey(
					$pageId, $revisionId, $start, $expected, $target );
				$this->assertExactMissingPdf( $pageId, $revisionId, $start, $expected, $target,
					$sourceKey, $authority );
				$init['pageOwned']['creationSourceKey'] = $sourceKey;
				$init['pageOwned']['creationSelection'] = [ 'start' => $start, 'expected' => $expected ];
				$init['imageUrl'] = PageMissingPdfViewerReadService::assetUrl(
					$pageId, $revisionId, $start, $expected, $sourceKey );
			}
			return $init;
		}
		if ( $sourceKey !== null ) {
			// A native first-Save link cannot be reinterpreted as an existing PDF session.
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		usort( $members, static fn ( array $a, array $b ): int => $a['source']['page'] <=> $b['source']['page'] );
		$saved = $this->prepareEditor( $owner->getPrefixedDBkey(), $revisionId, $members[0]['id'], $authority,
			$target['source']['page'], $exactPdf );
		$anchor = $saved['pageOwned']['pdfContext']['surface'] ?? null;
		if ( !$anchor || JsonSnapshotCodec::encode(
			array_replace( $anchor['source'], [ 'page' => $target['source']['page'] ] ) ) !==
			JsonSnapshotCodec::encode( $target['source'] ) || $anchor['label'] !== $target['label'] ) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		return $saved;
	}

	/** Verify that the exact original selected by an editor is still the current missing PDF. */
	public function assertExactMissingPdf( int $pageId, int $revisionId, int $start, string $expected,
		array $surface, string $sourceKey, Authority $authority
	): void {
		if ( ( $surface['kind'] ?? null ) !== 'pdf' ||
			!hash_equals( PageMissingMediaViewerReadService::sourceKey( $pageId, $revisionId, $start,
				$expected, $surface ), $sourceKey ) ) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		( new PageMissingPdfViewerReadService( $this->services, $this->scope ) )->assertCurrentCreation(
			$pageId, $revisionId, $start, $expected, $sourceKey, $authority );
	}

	/**
	 * Explicit current-editor entry. Resolve once, then use the exact editor admission path.
	 * Does not reinterpret stale numeric revision links or affect historical reads.
	 *
	 * @param string $ownerText
	 * @param string $surfaceId
	 * @param Authority $authority
	 * @param bool $exactPdf Use private original delivery for whole-PDF editor sessions
	 * @return array
	 */
	public function prepareCurrentEditor( string $ownerText, string $surfaceId, Authority $authority,
		bool $exactPdf = false
	): array {
		$owner = $this->services->getTitleFactory()->newFromText( $ownerText );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() ||
			!$this->scope->includes( $owner ) ||
			$surfaceId === '' || $authority->getUser()->getId() <= 0
		) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		try {
			$lookup = $this->services->getRevisionLookup();
			( new PageHistoryAccess( $lookup ) )->assertCanPrepareEdit( $owner, $authority );
			$current = $lookup->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
			if ( !$current ) {
				throw new \DomainException();
			}
			return $this->prepareEditor( $ownerText, $current->getId(), $surfaceId, $authority, null, $exactPdf );
		} catch ( \DomainException $e ) {
			throw new \DomainException( 'layers-editor-unavailable', 0, $e );
		}
	}

	/**
	 * Return an authorized exact surface for the separate historical viewer.
	 * No editor configuration, local drafts, edit permission requirement or latest fallback.
	 * The caller must use non-cacheable output and a renderer with no mutation controls.
	 *
	 * @param string $ownerText
	 * @param int $revisionId
	 * @param string $surfaceId
	 * @param Authority $authority
	 * @return array Read-only viewer data
	 * @throws \DomainException Fixed unavailable result
	 */
	public function prepareViewer( string $ownerText, int $revisionId, string $surfaceId,
		Authority $authority
	): array {
		$owner = $this->services->getTitleFactory()->newFromText( $ownerText );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() ||
			!$this->scope->includes( $owner ) ||
			$revisionId < 1 || $revisionId > 2147483647 || $surfaceId === ''
		) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$pageId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		$bundle = $this->reader->read( $owner, $revisionId, $authority, $pageId, [ $surfaceId ] );
		foreach ( $bundle['snapshot']['surfaces'] as $surface ) {
			if ( $surface['id'] === $surfaceId ) {
				$view = [ 'owner' => $owner->getPrefixedDBkey(), 'pageId' => $pageId,
					'revisionId' => $revisionId, 'surface' => $surface ];
				if ( $surface['kind'] !== 'slide' ) {
					if ( !isset( $bundle['sourceRenditions'][$surfaceId] ) ) {
						break;
					}
					$view['source'] = $bundle['sourceRenditions'][$surfaceId];
				}
				return $this->viewerFields( [ $view ], $owner, $revisionId, $authority )[0];
			}
		}
		throw new \DomainException( 'layers-revision-unavailable' );
	}

	/**
	 * List surface identity only after an exact authorized read, for history navigation.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param Authority $authority
	 * @return array[]
	 */
	public function getHistorySurfaces( \MediaWiki\Title\Title $owner, int $revisionId, Authority $authority ): array {
		if ( !$this->scope->includes( $owner ) ||
			$owner->hasFragment() || $revisionId < 1 || $revisionId > 2147483647 ) {
			return [];
		}
		// Listing only; the viewer resolves the selected surface's source when a link is opened.
		$bundle = $this->reader->read( $owner, $revisionId, $authority, null, [] );
		$surfaces = [];
		foreach ( $bundle['snapshot']['surfaces'] as $surface ) {
			if ( in_array( $surface['kind'], [ 'slide', 'image', 'pdf' ], true ) ) {
				$surfaces[] = [ 'id' => $surface['id'], 'label' => $surface['label'] ?? $surface['id'],
					'kind' => $surface['kind'] ];
			}
		}
		return $surfaces;
	}

	/**
	 * List current-revision layer sets that changed from their actual parent.
	 * The returned links identify saved sets only; removed sets have no current view.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param Authority $authority
	 * @return array[]
	 */
	public function getChangedHistorySurfaces( \MediaWiki\Title\Title $owner, int $revisionId,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) || $owner->hasFragment() ||
			$revisionId < 1 || $revisionId > 2147483647 ) {
			return [];
		}
		$lookup = $this->services->getRevisionLookup();
		$current = $lookup->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
		$ownerId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		if ( !$current || !$ownerId || $current->getPageId() !== $ownerId ||
			!$current->hasSlot( PageRevisionWriter::SLOT ) ) {
			return [];
		}
		$parent = null;
		if ( $current->getParentId() ) {
			$parent = $lookup->getRevisionById( $current->getParentId(), IDBAccessObject::READ_LATEST );
			if ( !$parent || $parent->getPageId() !== $ownerId ||
				!RevisionRecord::userCanBitfield( $parent->getVisibility(), RevisionRecord::DELETED_TEXT,
					$authority, $parent->getPage() ) ) {
				return [];
			}
			if ( $parent->hasSlot( PageRevisionWriter::SLOT ) &&
				$parent->getSlot( PageRevisionWriter::SLOT )->getSha1() ===
				$current->getSlot( PageRevisionWriter::SLOT )->getSha1() ) {
				return [];
			}
		}
		$changed = ( new PageDrawingDiff( new PageHistoryAccess( $lookup ) ) )
			->changedPresentSurfaces( $owner, $parent, $current, $authority );
		$surfaces = [];
		$pdfGroups = [];
		$media = new PageHistoryMedia( $this->services, $owner, $authority );
		foreach ( $changed as $surface ) {
			if ( $surface->kind === 'pdf' ) {
				$key = LayerSetIdentity::key( $surface );
				if ( isset( $pdfGroups[$key] ) ) {
					continue;
				}
				$pdfGroups[$key] = true;
			}
			$surfaces[] = [ 'id' => $surface->id, 'label' => $surface->label ] +
				$media->describe( $surface, $current );
		}
		return $surfaces;
	}

	/**
	 * List stored file/page selectors after an exact authorized read, for internal file selection.
	 * Sources are not resolved here; the selected surface is checked when it is opened.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param Authority $authority
	 * @return array[]
	 */
	public function getFileSurfaceSelections( \MediaWiki\Title\Title $owner, int $revisionId,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) ||
			$owner->hasFragment() || $revisionId < 1 || $revisionId > 2147483647 ) {
			return [];
		}
		$bundle = $this->reader->read( $owner, $revisionId, $authority, null, [] );
		$surfaces = [];
		foreach ( $bundle['snapshot']['surfaces'] as $surface ) {
			if ( !in_array( $surface['kind'], [ 'slide', 'image', 'pdf' ], true ) ) {
				continue;
			}
			$selection = [ 'id' => $surface['id'], 'label' => $surface['label'] ?? $surface['id'],
				'kind' => $surface['kind'] ];
			if ( $surface['kind'] !== 'slide' ) {
				$selection['source'] = [ 'fileTitle' => $surface['source']['fileTitle'],
					'page' => $surface['source']['page'] ];
			}
			$surfaces[] = $selection;
		}
		return $surfaces;
	}

	/**
	 * @param \MediaWiki\Title\Title $owner Native displayed owner
	 * @param int $revisionId Exact displayed revision
	 * @param string $binding Canonical PageID binding
	 * @param Authority $authority Actual reader
	 * @return array Authorized slide bundle for uncached response output
	 */
	public function prepareBoundViewer( \MediaWiki\Title\Title $owner, int $revisionId,
		string $binding, Authority $authority
	): array {
		$bundles = $this->prepareBoundViewers( $owner, $revisionId, [ $binding ], $authority );
		if ( !isset( $bundles[$binding] ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $bundles[$binding];
	}

	/**
	 * Authorize every binding of one displayed revision with a single snapshot read.
	 * @param \MediaWiki\Title\Title $owner Native displayed owner
	 * @param int $revisionId Exact displayed revision
	 * @param string[] $bindings Canonical PageID bindings
	 * @param Authority $authority Actual reader
	 * @param bool $includeControls Include reader-specific edit admission; always private/zero-age
	 * @param bool $exactSource Include authorized original media routes
	 * @return array[] Authorized slide bundles keyed by binding, for uncached response output only
	 */
	public function prepareBoundViewers( \MediaWiki\Title\Title $owner, int $revisionId,
		array $bindings, Authority $authority, bool $includeControls = false, bool $exactSource = false
	): array {
		if ( !$this->scope->includes( $owner ) ) {
			return [];
		}
		$result = [];
		$bundles = $this->reader->readBoundSurfaces( $owner, $revisionId, $bindings, $authority, $exactSource );
		foreach ( $bundles as $binding => $bundle ) {
			// Image/PDF entries need a rendition; the client matches each host to its surface kind.
			if ( $bundle['surface']['kind'] === 'slide' || isset( $bundle['source'] ) ) {
				$result[$binding] = $bundle + [ 'owner' => $owner->getPrefixedDBkey() ];
				if ( $includeControls ) {
					$result[$binding]['editUrl'] = $this->viewerEditUrl( $owner, $revisionId,
						$bundle['surface']['id'], $authority );
				}
			}
		}
		if ( $includeControls && $result ) {
			// Editor preparation can produce renditions and run hooks. Admit read data again afterwards.
			$access = new PageHistoryAccess( $this->services->getRevisionLookup() );
			$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
				$this->services->getTitleFactory() );
			try {
				$content = $access->read( $owner, $revisionId, $authority );
			} catch ( \DomainException $e ) {
				return [];
			}
			$surfaces = array_column( json_decode( $content->getText(), true )['surfaces'], null, 'id' );
			$fileIds = [];
			foreach ( $result as $binding => $bundle ) {
				$id = $bundle['surface']['id'];
				if ( ( $surfaces[$id] ?? null ) !== $bundle['surface'] ) {
					unset( $result[$binding] );
				} elseif ( $bundle['surface']['kind'] !== 'slide' ) {
					$fileIds[] = $id;
				}
			}
			try {
				// Decode once, but reauthorize each source separately after editor hooks.
				$files = $fileIds ? $sources->resolveIndividually( $content, $authority, $fileIds ) : [];
			} catch ( \DomainException $e ) {
				return [];
			}
			foreach ( $result as $binding => $bundle ) {
				if ( $bundle['surface']['kind'] !== 'slide' && !isset( $files[$bundle['surface']['id']] ) ) {
					unset( $result[$binding] );
				}
			}
		}
		$result = $this->viewerFields( $result, $owner, $revisionId, $authority );
		return ( new InlineLayerLinks( $this->services ) )->attach( $result, $owner );
	}

	/** Resolve only authorized response copies. Snapshot and editor APIs retain the original runs. */
	private function viewerFields( array $entries, \MediaWiki\Title\Title $owner, int $revisionId,
		Authority $authority
	): array {
		// Display metadata only. The reader's interface language can differ from the owner.
		if ( $entries ) {
			$direction = $owner->getPageLanguage()->getDir();
			foreach ( array_keys( $entries ) as $key ) {
				$entries[$key]['contentDirection'] = $direction;
			}
		}
		return PageFieldText::forViewer( $entries, function () use ( $owner, $revisionId, $authority ) {
			$fields = new PageFieldDiscovery( $this->services->getRevisionLookup(),
				$this->services->getParserFactory() );
			return $fields->discover( $owner, $owner->getArticleID( IDBAccessObject::READ_LATEST ),
				$revisionId, $authority );
		} );
	}

	/**
	 * Private full-size viewer response for one exact displayed owner/revision/binding.
	 * @param \MediaWiki\Title\Title $owner
	 * @param int $revisionId
	 * @param string $binding
	 * @param Authority $authority
	 * @param int|null $targetPage Separate occurrence page within the authorized PDF
	 * @param bool $exactSource Include the authorized original media route
	 * @param bool $archivePreview Require the retained PDF original for preview
	 * @return array
	 */
	public function prepareFullSizeViewer( \MediaWiki\Title\Title $owner, int $revisionId,
		string $binding, Authority $authority, ?int $targetPage = null, bool $exactSource = false,
		bool $archivePreview = false
	): array {
		if ( !$this->scope->includes( $owner ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		try {
			$id = PageOwnedBinding::parse( $binding )['surfaceId'];
		} catch ( \InvalidArgumentException $e ) {
			throw new \DomainException( 'layers-revision-unavailable', 0, $e );
		}
		$editUrl = $this->viewerEditUrl( $owner, $revisionId, $id, $authority );
		$access = new PageHistoryAccess( $this->services->getRevisionLookup() );
		$sources = new SourceVersionResolver( $this->services->getRepoGroup()->getLocalRepo(),
			$this->services->getTitleFactory() );
		$config = $this->services->getMainConfig();
		$path = rtrim( (string)$config->get( 'RestPath' ), '/' ) . '/layers/v0/pdf';
		$viewer = ( new PageViewerReadService( $access, $sources,
			new SourceRenditions( $this->services->getUrlUtils() ), $path ) )
			->read( $owner, $revisionId, $binding, $authority, $targetPage, $exactSource, $archivePreview );
		$viewer['pages'] = $this->viewerFields( $viewer['pages'], $owner, $revisionId, $authority );
		$viewer['editUrl'] = $editUrl;
		return $viewer;
	}

	/** Exact current editor admission; a denied edit never prevents an authorized view. */
	private function viewerEditUrl( \MediaWiki\Title\Title $owner, int $revisionId, string $surfaceId,
		Authority $authority
	): ?string {
		try {
			$this->prepareEditor( $owner->getPrefixedDBkey(), $revisionId, $surfaceId, $authority );
			return SpecialPage::getTitleFor( 'EditLayersPage' )->getLocalURL( [
				'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId, 'surface' => $surfaceId
			] );
		} catch ( \DomainException $e ) {
			return null;
		}
	}

	/**
	 * Scanner honouring this wiki's registered extension tags, whose bodies are opaque to wikitext links.
	 * @return DirectEmbeddingRewriter
	 */
	private function newRewriter(): DirectEmbeddingRewriter {
		return new DirectEmbeddingRewriter( $this->services->getParserFactory()->getMainInstance()->getTags() );
	}

	/** @return PageOwnedAdmissionHooks */
	public function newAdmissionHooks(): PageOwnedAdmissionHooks {
		return new PageOwnedAdmissionHooks( $this->publisher->getAdmissionContext(),
			$this->services->getRevisionLookup(), new PageDrawingRevert( $this->services->getConnectionProvider(),
				$this->services->getSlotRoleStore(), $this->services->getRevisionLookup(),
				$this->services->getPermissionManager() ) );
	}

	/** @return PageOwnedPilotLifecycleHooks */
	public function newLifecycleHooks(): PageOwnedPilotLifecycleHooks {
		return new PageOwnedPilotLifecycleHooks( $this->scope );
	}

	/** @return PageSurfaceRestore */
	public function newSurfaceRestore(): PageSurfaceRestore {
		return new PageSurfaceRestore( $this->scope, $this->services->getTitleFactory(),
			$this->services->getRevisionLookup(), $this->publisher );
	}

	/**
	 * @param \MediaWiki\Title\Title $owner
	 * @param RevisionRecord|null $old
	 * @param RevisionRecord $new
	 * @param Authority $authority
	 * @return array[] Undo destinations for this history row
	 */
	public function getHistoryUndoTargets( \MediaWiki\Title\Title $owner, ?RevisionRecord $old, RevisionRecord $new,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) ) {
			return [];
		}
		return ( new PageDrawingDiff( new PageHistoryAccess( $this->services->getRevisionLookup() ) ) )
			->undoTargets( $owner, $old, $new, $authority,
				new PageHistoryMedia( $this->services, $owner, $authority ) );
	}

	/**
	 * Drawings that differ between two revisions of an owner page, for its diff view.
	 * @param \MediaWiki\Title\Title $owner
	 * @param RevisionRecord $old
	 * @param RevisionRecord $new
	 * @param Authority $authority
	 * @return array[] See PageDrawingDiff::changes(); empty outside the pilot
	 * @throws \DomainException When either side's drawings are hidden from this reader
	 */
	public function getDrawingChanges( \MediaWiki\Title\Title $owner, RevisionRecord $old, RevisionRecord $new,
		Authority $authority
	): array {
		if ( !$this->scope->includes( $owner ) ) {
			return [];
		}
		return ( new PageDrawingDiff( new PageHistoryAccess( $this->services->getRevisionLookup() ) ) )
			->changes( $owner, $old, $new, $authority );
	}

	/**
	 * @param OldRevisionImporter $native
	 * @return PageOwnedPilotImporter
	 */
	public function wrapImporter( OldRevisionImporter $native ): PageOwnedPilotImporter {
		return new PageOwnedPilotImporter( $native, $this->scope );
	}

	/**
	 * @param MergeHistoryFactory $native
	 * @return PageOwnedPilotMergeFactory
	 */
	public function wrapMergeFactory( MergeHistoryFactory $native ): PageOwnedPilotMergeFactory {
		return new PageOwnedPilotMergeFactory( $native, $this->scope );
	}
}
