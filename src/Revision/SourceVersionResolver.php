<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\OldLocalFile;
use MediaWiki\FileRepo\LocalRepo;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;
use MediaWiki\Title\TitleFactory;
use Wikimedia\Rdbms\IDBAccessObject;

/** Internal publication gate for exact, visible local source versions. */
class SourceVersionResolver {
	private LocalRepo $repo;
	private TitleFactory $titleFactory;
	private ?LayersDocumentContent $lastContent = null;
	private ?\stdClass $lastDocument = null;

	/**
	 * @param LocalRepo $repo Local repository only; never a repository group
	 * @param TitleFactory $titleFactory
	 */
	public function __construct( LocalRepo $repo, TitleFactory $titleFactory,
		private bool $allowWikiImages = false
	) {
		$this->repo = $repo;
		$this->titleFactory = $titleFactory;
	}

	/**
	 * Validate the snapshot structure and resolve image/PDF sources.
	 * Slides have no file and produce no entry. Does not retain assets or save.
	 *
	 * @param LayersDocumentContent $content
	 * @param Authority $authority Request actor; owner authorization is a separate gate
	 * @param string[]|null $surfaceIds Resolve only these surfaces; null resolves all
	 * @return File[] Resolved files keyed by surface ID, for immediate server-side use
	 * @throws \DomainException On an unreadable snapshot or an unavailable or mismatched source
	 */
	public function resolve( LayersDocumentContent $content, Authority $authority, ?array $surfaceIds = null ): array {
		return $this->resolveDocument( $content, $authority, $surfaceIds, false );
	}

	/**
	 * Resolve selected surfaces independently, omitting unavailable sources.
	 * The document is still validated and decoded only within this request.
	 * @param LayersDocumentContent $content
	 * @param Authority $authority
	 * @param string[] $surfaceIds
	 * @return File[] Resolved files keyed by surface ID
	 * @throws \DomainException If the document itself is unreadable
	 */
	public function resolveIndividually( LayersDocumentContent $content, Authority $authority,
		array $surfaceIds
	): array {
		return $this->resolveDocument( $content, $authority, $surfaceIds, true );
	}

	private function resolveDocument( LayersDocumentContent $content, Authority $authority, ?array $surfaceIds,
		bool $omitUnavailable
	): array {
		if ( !$content->isReadable() ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		if ( get_class( $content ) === LayersDocumentContent::class && $this->lastContent === $content ) {
			$document = $this->lastDocument;
		} else {
			$document = json_decode( $content->getText(), false, 64, JSON_THROW_ON_ERROR );
			if ( get_class( $content ) === LayersDocumentContent::class ) {
				$this->lastContent = $content;
				$this->lastDocument = $document;
			}
		}
		$files = [];
		foreach ( $document->surfaces as $surface ) {
			if ( $surface->kind === 'slide' ||
				( $surfaceIds !== null && !in_array( $surface->id, $surfaceIds, true ) ) ) {
				continue;
			}
			try {
				$files[$surface->id] = $this->resolveSource( $surface, $authority );
			} catch ( \DomainException $e ) {
				if ( !$omitUnavailable ) {
					throw $e;
				}
			}
		}
		return $files;
	}

	/**
	 * Check an already validated surface for shared reporting. Never return the file or its contents.
	 * The archive check applies even on a members-only wiki with no public reader.
	 * @param array $surface Validated image or PDF surface
	 * @param Authority|null $reader Additional title access check when the audience includes this reader
	 * @param bool $archivedOnly Require a retained local archive storage object
	 * @return bool Whether the pin still exists, is visible and meets the supplied read check
	 */
	public function hasVisiblePin( array $surface, ?Authority $reader, bool $archivedOnly = false ): bool {
		try {
			$pin = (object)[ 'kind' => $surface['kind'], 'source' => (object)$surface['source'] ];
			$title = $this->sourceTitle( $pin->source );
			if ( $reader && !$reader->authorizeRead( 'read', $title ) ) {
				return false;
			}
			$file = $this->visibleFile( $pin, $title );
			return !$archivedOnly || $file instanceof OldLocalFile;
		} catch ( \DomainException $e ) {
			return false;
		}
	}

	/** Revalidate references only in changed sets, including slides, without disturbing siblings. */
	public function checkWikiImages( \stdClass $document, Authority $authority, array $changed ): void {
		$seen = [];
		foreach ( $document->surfaces as $surface ) {
			if ( !in_array( $surface->id, $changed, true ) ) {
				continue;
			}
			foreach ( $surface->layers as $layer ) {
				if ( isset( $layer->wikiImage ) ) {
					if ( !$this->allowWikiImages ) {
						throw new \DomainException( 'layers-source-unavailable' );
					}
					$key = JsonSnapshotCodec::encode( $layer->wikiImage );
					if ( !isset( $seen[$key] ) ) {
						$this->wikiImage( $layer->wikiImage, $authority );
						$seen[$key] = true;
					}
				}
			}
		}
	}

	/** Resolve a validated nested reference independently of the background file. */
	public function wikiImage( \stdClass $pin, Authority $authority ): File {
		$title = $this->titleFactory->newFromID( $pin->pageId, IDBAccessObject::READ_LATEST );
		if ( !$title || $title->getNamespace() !== NS_FILE ||
			$title->getArticleID( IDBAccessObject::READ_LATEST ) !== $pin->pageId ||
			!$authority->authorizeRead( 'read', $title )
		) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		$file = $this->visibleFile( (object)[ 'kind' => 'image', 'source' => $pin ], $title );
		if ( !in_array( $file->getMimeType(), [ 'image/png', 'image/jpeg' ], true ) ||
			$file->getSize() > 8388608
		) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		( new SourceRenderAdmission() )->assertCanRender( $file, 1 );
		return $file;
	}

	private function resolveSource( \stdClass $surface, Authority $authority ): File {
		$title = $this->sourceTitle( $surface->source );
		if ( !$authority->authorizeRead( 'read', $title ) ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		return $this->visibleFile( $surface, $title );
	}

	private function sourceTitle( \stdClass $source ): Title {
		$title = $this->titleFactory->newFromText( $source->fileTitle );
		// Store canonical namespace-independent File: titles with DB-key spelling.
		if ( !$title || !$title->canExist() || $title->getNamespace() !== NS_FILE ||
			$source->fileTitle !== 'File:' . $title->getDBkey() ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		return $title;
	}

	private function visibleFile( \stdClass $surface, Title $title ): File {
		$source = $surface->source;
		$file = $this->repo->findFile( $title, [
			'time' => $source->timestamp,
			'ignoreRedirect' => true,
			'latest' => true
		] );
		// Do not request private versions, even for privileged publishers: ordinary
		// rendering must never create public thumbnails of hidden file content.
		if ( !$file || $file->getRepo() !== $this->repo || !$file->isVisible() ||
				$file->isDeleted( File::DELETED_FILE ) || $file->getName() !== $title->getDBkey() ||
				$file->getTimestamp() !== $source->timestamp || $file->getSha1() !== $source->sha1 ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		$path = $file->getPath();
		if ( !$path || !$this->repo->fileExists( $path ) ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		if ( $surface->kind === 'pdf' ) {
			$pages = $file->getMimeType() === 'application/pdf' ? $file->pageCount() : false;
			if ( !is_int( $pages ) || $pages < $source->page ) {
				throw new \DomainException( 'layers-source-unavailable' );
			}
		} elseif ( !in_array( $file->getMediaType(), [ 'BITMAP', 'DRAWING' ], true ) ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		return $file;
	}
}
