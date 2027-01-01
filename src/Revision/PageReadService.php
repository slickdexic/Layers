<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Internal exact-revision read bundle. No endpoint or cache registration. */
class PageReadService {
	private PageHistoryAccess $access;
	private SourceVersionResolver $sources;
	private ?SourceRenditions $renditions;
	private ?LayersDocumentContent $lastContent = null;
	private ?array $lastSnapshot = null;

	public function __construct( PageHistoryAccess $access, SourceVersionResolver $sources,
		?SourceRenditions $renditions = null
	) {
		$this->access = $access;
		$this->sources = $sources;
		$this->renditions = $renditions;
	}

	/**
	 * Resolve a binding against the displayed owner's exact revision, never its latest drawing.
	 * The owner and revision must come from the native displayed-page context, not template text.
	 * Returned data is authority-specific and must not enter a shared parser/output cache.
	 * No route is registered here; kind-specific rendering remains the caller's responsibility.
	 * @param Title $owner Native displayed owner
	 * @param int $revisionId Exact displayed revision
	 * @param string $binding Canonical binding from the selected embedding
	 * @param Authority $authority Reader, not the parser's anonymous cache identity
	 * @return array Exact selected surface and identity
	 */
	public function readBoundSurface( Title $owner, int $revisionId, string $binding, Authority $authority ): array {
		$bundles = $this->readBoundSurfaces( $owner, $revisionId, [ $binding ], $authority );
		if ( !isset( $bundles[$binding] ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $bundles[$binding];
	}

	/**
	 * Resolve several bindings of one displayed revision together. Recheck admission after renditions.
	 * Same rules as readBoundSurface(); unavailable, foreign or malformed bindings are omitted.
	 * @param Title $owner Native displayed owner
	 * @param int $revisionId Exact displayed revision
	 * @param string[] $bindings Canonical bindings from the displayed revision's embeddings
	 * @param Authority $authority Reader
	 * @param bool $exactSource Include the authorized original media route when supported
	 * @return array[] Exact selected surfaces keyed by binding
	 */
	public function readBoundSurfaces( Title $owner, int $revisionId, array $bindings, Authority $authority,
		bool $exactSource = false
	): array {
		$ownerId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		if ( $revisionId < 1 || $revisionId > 2147483647 || $owner->hasFragment() || $owner->isExternal() ||
			$ownerId < 1 ) {
			return [];
		}
		$wanted = [];
		foreach ( $bindings as $binding ) {
			try {
				$identity = PageOwnedBinding::parse( $binding );
			} catch ( \InvalidArgumentException $e ) {
				continue;
			}
			if ( $identity['pageId'] === $ownerId ) {
				$wanted[$binding] = $identity['surfaceId'];
			}
		}
		if ( !$wanted ) {
			return [];
		}
		try {
			$content = $this->access->read( $owner, $revisionId, $authority, $ownerId );
		} catch ( \DomainException $e ) {
			return [];
		}
		$bundles = $sourceLocations = [];
		$surfaces = $this->snapshot( $content )['surfaces'];
		$fileIds = [];
		foreach ( $surfaces as $surface ) {
			if ( $surface['kind'] !== 'slide' && in_array( $surface['id'], $wanted, true ) ) {
				$fileIds[] = $surface['id'];
			}
		}
		try {
			$files = $fileIds ? $this->sources->resolveIndividually( $content, $authority, $fileIds ) : [];
		} catch ( \DomainException $e ) {
			$files = [];
		}
		foreach ( $surfaces as $surface ) {
			if ( !in_array( $surface['id'], $wanted, true ) ) {
				continue;
			}
			$id = $surface['id'];
			$file = $files[$id] ?? null;
			if ( $surface['kind'] !== 'slide' && !$file ) {
				continue;
			}
			$source = null;
			if ( $file && $this->renditions ) {
				$location = null;
				try {
					$location = SourceRenditions::location( $file );
					$source = $this->renditions->forSurface( $file, $surface );
				} catch ( \DomainException $e ) {
					if ( !$exactSource || $surface['kind'] !== 'pdf' || !$location || !$location[0] ) {
						continue;
					}
					// A raw-only preview still requires fresh admission and native geometry.
					$page = $surface['source']['page'];
					$width = $file->getWidth( $page );
					$height = $file->getHeight( $page );
					if ( !is_int( $width ) || $width < 1 || !is_int( $height ) || $height < 1 ) {
						continue;
					}
					$source = [ 'width' => $width, 'height' => $height ];
				}
				$sourceLocations[$id] = $location;
			}
			foreach ( array_keys( $wanted, $surface['id'], true ) as $binding ) {
				$bundles[$binding] = [ 'pageId' => $ownerId, 'revisionId' => $revisionId, 'surface' => $surface ] +
					( $source !== null ? [ 'source' => $source ] : [] );
			}
		}
		if ( $sourceLocations ) {
			// Reauthorize after native transforms, and reject a rendition whose source moved
			// during generation even when the same pinned upload can still be resolved.
			try {
				$fresh = $this->access->read( $owner, $revisionId, $authority, $ownerId );
				if ( $fresh->getText() !== $content->getText() ) {
					return [];
				}
				$visibleFiles = $this->sources->resolveIndividually( $fresh, $authority,
					array_keys( $sourceLocations ) );
			} catch ( \DomainException $e ) {
				return [];
			}
			foreach ( $bundles as $binding => $bundle ) {
				$id = $bundle['surface']['id'];
				if ( !isset( $sourceLocations[$id] ) ) {
					continue;
				}
				try {
					$file = $visibleFiles[$id] ?? null;
					$source = SourceRenditions::confirmLocation( $bundle['source'],
						$sourceLocations[$id], $file );
					if ( $exactSource && $file ) {
						$kind = $bundle['surface']['kind'];
						$archivePreview = $kind === 'pdf' && $sourceLocations[$id][0];
						$assetUrl = SourceRenditions::assetUrl( $owner, $revisionId, $binding,
							$kind, $file, $archivePreview );
						if ( $kind === 'pdf' && $assetUrl !== null ) {
							$pageCount = $file->pageCount();
							if ( !is_int( $pageCount ) || $pageCount < $bundle['surface']['source']['page'] ) {
								$assetUrl = null;
							} else {
								$source['pageCount'] = $pageCount;
							}
						}
						if ( $assetUrl !== null ) {
							$source['assetUrl'] = $assetUrl;
							$source['exactVersion'] = true;
						}
					}
					if ( !isset( $source['url'] ) && !isset( $source['assetUrl'] ) ) {
						throw new \DomainException( 'layers-source-unavailable' );
					}
					$bundles[$binding]['source'] = $source;
				} catch ( \DomainException $e ) {
					unset( $bundles[$binding] );
				}
			}
		}
		return $bundles;
	}

	/**
	 * Read one complete authorized snapshot and the exact source geometry of the requested surfaces.
	 * No latest fallback. With a renditions factory, also returns core rendition URLs of the exact
	 * pinned source versions; never backend paths or File objects.
	 * A missing/denied source among the requested surfaces rejects the bundle; other surfaces' sources
	 * are not consulted, so one unavailable file cannot hide unrelated drawings.
	 *
	 * @param Title $owner Requested owner
	 * @param int $revisionId Explicit positive revision ID; never "latest"
	 * @param Authority $authority Original reader authority
	 * @param int|null $expectedPageId Required identity when resolving a page binding
	 * @param string[]|null $surfaceIds Surfaces whose sources to resolve; null means all
	 * @param bool $includeRenditions Prepare native thumbnails in addition to verified geometry
	 * @param bool $includePdfRenditions Include PDF thumbnails where needed by compatibility readers
	 * @return array Internal bundle; source dimensions are handler pixels, not canvas units
	 * @throws \DomainException Generic unavailable result for denied/missing revision or source
	 */
	public function read( Title $owner, int $revisionId, Authority $authority, ?int $expectedPageId = null,
		?array $surfaceIds = null, bool $includeRenditions = true, bool $includePdfRenditions = true
	): array {
		try {
			$content = $this->access->read( $owner, $revisionId, $authority, $expectedPageId );
			$files = $this->sources->resolve( $content, $authority, $surfaceIds );
		} catch ( \DomainException $e ) {
			throw new \DomainException( 'layers-revision-unavailable', 0, $e );
		}
		$snapshot = $this->snapshot( $content );
		$geometry = [];
		$renditions = [];
		foreach ( $snapshot['surfaces'] as $surface ) {
			if ( !isset( $files[$surface['id']] ) ) {
				continue;
			}
			$file = $files[$surface['id']];
			$page = $surface['source']['page'];
			$width = $file->getWidth( $page );
			$height = $file->getHeight( $page );
			if ( !is_int( $width ) || !is_int( $height ) || $width <= 0 || $height <= 0 ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			$geometry[$surface['id']] = [
				'page' => $page,
				'width' => $width,
				'height' => $height,
				'units' => 'file-handler-pixels'
			];
			if ( $this->renditions && $includeRenditions && ( $includePdfRenditions || $surface['kind'] !== 'pdf' ) ) {
				try {
					$renditions[$surface['id']] = $this->renditions->forSurface( $file, $surface );
				} catch ( \DomainException $e ) {
					throw new \DomainException( 'layers-revision-unavailable', 0, $e );
				}
			}
		}
		if ( $files && $this->renditions ) {
			// The rendition is prepared, not authority to deliver it.
			try {
				$fresh = $this->access->read( $owner, $revisionId, $authority, $expectedPageId );
				if ( $fresh->getText() !== $content->getText() ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				$this->sources->resolve( $fresh, $authority, $surfaceIds );
			} catch ( \DomainException $e ) {
				throw new \DomainException( 'layers-revision-unavailable', 0, $e );
			}
		}
		return [ 'revisionId' => $revisionId, 'snapshot' => $snapshot, 'sourceGeometry' => $geometry ] +
			( $this->renditions ? [ 'sourceRenditions' => $renditions ] : [] );
	}

	/** @return array Exact validated snapshot; callers receive a copy-on-write array. */
	private function snapshot( LayersDocumentContent $content ): array {
		if ( get_class( $content ) === LayersDocumentContent::class && $this->lastContent === $content ) {
			return $this->lastSnapshot;
		}
		$snapshot = json_decode( $content->getText(), true, 64, JSON_THROW_ON_ERROR );
		if ( get_class( $content ) === LayersDocumentContent::class ) {
			$this->lastContent = $content;
			$this->lastSnapshot = $snapshot;
		}
		return $snapshot;
	}
}
