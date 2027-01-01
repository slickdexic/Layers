<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use Wikimedia\AtEase\AtEase;
use Wikimedia\FileBackend\FSFile\TempFSFile;
use Wikimedia\Rdbms\IDBAccessObject;

/** Read-only exact media delivery for a still-missing set from the current saved embed. */
abstract class PageMissingMediaViewerReadService {
	protected const KIND = '';

	public function __construct( private MediaWikiServices $services, private PageOwnedScope $scope ) {
	}

	/**
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start UTF-8 byte offset in native saved main content
	 * @param string $expected Complete direct embed, never authority by itself
	 * @param Authority $authority Original reader; edit permission is not required
	 * @return array Private viewer input, never a stored surface or publication capability
	 */
	public function read( int $pageId, int $revisionId, int $start, string $expected,
		Authority $authority, ?TemplateCreationCandidates $readTemplates = null,
		?DirectCreationCandidates $readDirect = null
	): array {
		try {
			$readDirect ??= new DirectCreationCandidates( $this->services );
			// Article output may share one current, request-scoped parse. Every media delivery
			// independently reparses its selection before and after capture.
			$first = $this->select( $pageId, $revisionId, $start, $expected, $authority, $readTemplates, $readDirect );
			$again = $this->select( $pageId, $revisionId, $start, $expected, $authority, $readTemplates, $readDirect );
			if ( $first['viewer'] !== $again['viewer'] || $first['base'] !== $again['base'] ||
				$first['file']->getMimeType() !== $again['file']->getMimeType() ) {
				throw new \DomainException();
			}
			return $first['viewer'];
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/**
	 * The digest compares the server-derived current pin; it cannot select a file/version.
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $expected
	 * @param string $sourceKey
	 * @param Authority $authority
	 * @return PinnedPdfStream Private verified bytes; caller closes after delivery
	 */
	public function capture( int $pageId, int $revisionId, int $start, string $expected,
		string $sourceKey, Authority $authority
	): PinnedPdfStream {
		return $this->captureAsset( $pageId, $revisionId, $start, $expected, $sourceKey, $authority )[0];
	}

	/** @return array{0:PinnedPdfStream,1:string} Verified original and freshly selected MIME. */
	public function captureAsset( int $pageId, int $revisionId, int $start, string $expected,
		string $sourceKey, Authority $authority
	): array {
		try {
			$selected = $this->select( $pageId, $revisionId, $start, $expected, $authority );
			return $this->captureSelected( $pageId, $revisionId, $start, $selected, $sourceKey, $authority );
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/** @return array{0:PinnedPdfStream,1:string} Capture the already selected occurrence. */
	private function captureSelected( int $pageId, int $revisionId, int $start, array $selected,
		string $sourceKey, Authority $authority
	): array {
		$copy = null;
		$handle = null;
		$capture = null;
		try {
			$expected = $selected['expected'];
			if ( !hash_equals( $selected['viewer']['sourceKey'], $sourceKey ) ) {
				throw new \DomainException();
			}
			$admit = function () use ( $pageId, $revisionId, $start, $expected, $authority, $selected ) {
				$fresh = $this->select( $pageId, $revisionId, $start, $expected, $authority );
				if ( $fresh['viewer'] !== $selected['viewer'] || $fresh['base'] !== $selected['base'] ||
					$fresh['file']->getMimeType() !== $selected['file']->getMimeType() ) {
					throw new \DomainException();
				}
			};
			$copy = $this->copyFile( $selected['file'] );
			$handle = AtEase::quietCall( static fn () => fopen( $copy->getPath(), 'rb' ) );
			$sha1 = $selected['viewer']['pages'][0]['surface']['source']['sha1'];
			if ( static::KIND === 'image' ) {
				$stat = gettype( $handle ) === 'resource' ? fstat( $handle ) : false;
				if ( !$stat || $stat['size'] < 1 || $stat['size'] > SourceRenderAdmission::MAX_SOURCE_BYTES ) {
					throw new \DomainException();
				}
			}
			$capture = PinnedPdfStream::capture( $handle, \Wikimedia\base_convert( $sha1, 36, 16, 40 ),
				static fn () => $copy->purge(), $admit );
			$admit();
			return [ $capture, $selected['file']->getMimeType() ];
		} catch ( \Throwable $error ) {
			if ( $capture ) {
				$capture->close();
			} else {
				if ( gettype( $handle ) === 'resource' ) {
					fclose( $handle );
				}
				if ( $copy ) {
					$copy->purge();
				}
			}
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/**
	 * Resolve the saved occurrence internally so even long captions keep delivery URLs bounded.
	 * @param int $pageId
	 * @param int $revisionId
	 * @param int $start
	 * @param string $sourceKey Compared against the freshly derived native selection
	 * @param Authority $authority
	 * @return PinnedPdfStream
	 */
	public function captureOccurrence( int $pageId, int $revisionId, int $start, string $sourceKey,
		Authority $authority
	): PinnedPdfStream {
		return $this->captureOccurrenceAsset( $pageId, $revisionId, $start, $sourceKey, $authority )[0];
	}

	/** @return array{0:PinnedPdfStream,1:string} Verified original and freshly selected MIME. */
	public function captureOccurrenceAsset( int $pageId, int $revisionId, int $start, string $sourceKey,
		Authority $authority
	): array {
		try {
			$selected = $this->select( $pageId, $revisionId, $start, null, $authority );
			return $this->captureSelected( $pageId, $revisionId, $start, $selected, $sourceKey, $authority );
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/**
	 * @param File $file Authorized native source only
	 * @return TempFSFile
	 */
	protected function copyFile( File $file ): TempFSFile {
		$copy = $file->getRepo()->getBackend()->getLocalCopy( [ 'src' => $file->getPath(), 'latest' => true ] );
		if ( !$copy instanceof TempFSFile ) {
			throw new \DomainException();
		}
		return $copy;
	}

	/** Recheck first-Save source admission without preparing a new thumbnail. */
	public function assertCurrentCreation( int $pageId, int $revisionId, int $start, string $expected,
		string $sourceKey, Authority $authority
	): void {
		try {
			$selected = $this->select( $pageId, $revisionId, $start, $expected, $authority, null, null, true );
			if ( !hash_equals( $selected['viewer']['sourceKey'], $sourceKey ) ) {
				throw new \DomainException();
			}
		} catch ( \Throwable $error ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/** Compare the source and exact selected occurrence, never use the digest as independent authority. */
	public static function sourceKey( int $pageId, int $revisionId, int $start, string $expected,
		array $surface
	): string {
		return hash( 'sha256', JsonSnapshotCodec::encode( [ $pageId, $revisionId, $start, $expected, $surface ] ) );
	}

	/** Build an opaque current-creation source URL for the same saved occurrence. */
	public static function assetUrl( int $pageId, int $revisionId, int $start, string $expected,
		string $sourceKey
	): string {
		$restPath = MediaWikiServices::getInstance()->getMainConfig()->get( 'RestPath' ) ?: wfScript( 'rest' );
		$path = rtrim( $restPath, '/' ) . '/layers/v0/' . static::KIND . '/creation';
		if ( !preg_match( '~^/(?!/)[^?#]*$~D', $path ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $path . '?' . wfArrayToCgi( [
			'pageid' => $pageId, 'revid' => $revisionId, 'start' => $start, 'sourcekey' => $sourceKey
		] + ( str_starts_with( $expected, CreationOverlayControls::TEMPLATE_SELECTION ) ?
			[ 'selection' => $expected ] : [] ) );
	}

	/** @return array Private native selection; File/base bytes never leave this service */
	private function select( int $pageId, int $revisionId, int $start, ?string $expected,
		Authority $authority, ?TemplateCreationCandidates $readTemplates = null,
		?DirectCreationCandidates $readDirect = null, bool $forEdit = false
	): array {
		if ( $pageId < 1 || $pageId > 2147483647 || $revisionId < 1 || $revisionId > 2147483647 ||
			$start < 0 || ( $expected !== null && ( $expected === '' ||
				strlen( $expected ) > DocumentSchema::MAX_BYTES || !mb_check_encoding( $expected, 'UTF-8' ) ) ) ||
			!MigrationState::isCompleteNow() ) {
			throw new \DomainException();
		}
		$titles = $this->services->getTitleFactory();
		$lookup = $this->services->getRevisionLookup();
		$owner = $titles->newFromID( $pageId, IDBAccessObject::READ_LATEST );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() || $owner->isExternal() ||
			$owner->getArticleID( IDBAccessObject::READ_LATEST ) !== $pageId ||
			!$this->scope->includes( $owner, IDBAccessObject::READ_LATEST ) ||
			!$authority->authorizeRead( 'read', $owner ) ) {
			throw new \DomainException();
		}
		$revision = $lookup->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
		$current = $lookup->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
		if ( !$revision || !$current || $revision->getPageId() !== $pageId ||
			$current->getId() !== $revisionId ||
			!RevisionRecord::userCanBitfield( $revision->getVisibility(), RevisionRecord::DELETED_TEXT,
				$authority, $revision->getPage() ) ) {
			throw new \DomainException();
		}
		$main = $revision->getContent( 'main', RevisionRecord::FOR_THIS_USER, $authority );
		if ( !$main instanceof WikitextContent ) {
			throw new \DomainException();
		}
		$base = null;
		$surfaces = [];
		if ( $revision->hasSlot( PageRevisionWriter::SLOT ) ) {
			$content = ( new PageHistoryAccess( $lookup ) )->read( $owner, $revisionId, $authority, $pageId );
			$base = $content->getText();
			$surfaces = json_decode( $base, true, 64, JSON_THROW_ON_ERROR )['surfaces'];
		}
		$template = $expected !== null && str_starts_with( $expected, CreationOverlayControls::TEMPLATE_SELECTION );
		if ( $template ) {
			$templates = $readTemplates ?? new TemplateCreationCandidates(
				$this->services->getParserFactory()->create(), $main, $owner, $revisionId );
			$candidate = $templates->resolve( $expected, !$forEdit );
		} else {
			$direct = $readDirect ?? new DirectCreationCandidates( $this->services );
			$candidate = $direct->find( $revision, $main, $start, $expected );
		}
		if ( !$candidate || $candidate['kind'] !== 'file' || $candidate['start'] !== $start ||
			( $expected !== null && $candidate['raw'] !== $expected ) ||
			PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
			throw new \DomainException();
		}
		$selectors = 0;
		foreach ( $candidate['options'] as $option ) {
			$key = strtolower( trim( explode( '=', $option, 2 )[0] ) );
			if ( $forEdit && $key === 'noedit' ) {
				throw new \DomainException();
			}
			if ( in_array( $key, [ 'layerset', 'layers' ], true ) ) {
				$selectors++;
			} elseif ( in_array( $key, [ 'layer', 'layersetid', 'layersbinding' ], true ) ) {
				throw new \DomainException();
			}
		}
		if ( $selectors !== 1 ) {
			throw new \DomainException();
		}
		$expected = $candidate['raw'];
		$named = PageOwnedBindingOptions::named( $candidate['options'], 'file', $candidate['target'], $pageId );
		if ( $named === null || $named['pageId'] !== $pageId ) {
			throw new \DomainException();
		}
		foreach ( $surfaces as $surface ) {
			if ( $surface['kind'] !== 'slide' && $surface['source']['fileTitle'] === $candidate['target'] &&
				DrawingName::key( $surface['label'] ) === DrawingName::key( $named['name'] ) ) {
				throw new \DomainException();
			}
		}
		$title = $titles->newFromText( $candidate['target'] );
		$repo = $this->services->getRepoGroup()->getLocalRepo();
		if ( !$authority->authorizeRead( 'read', $title ) ) {
			throw new \DomainException();
		}
		$file = $repo->findFile( $title, [ 'latest' => true, 'ignoreRedirect' => true ] );
		if ( !$file instanceof LocalFile || $file->getRepo() !== $repo || $file->isOld() || !$file->exists() ||
			!$file->isVisible() || $file->isDeleted( File::DELETED_FILE ) ||
			$file->getName() !== $title->getDBkey() ) {
			throw new \DomainException();
		}
		$count = 1;
		$page = 1;
		if ( static::KIND === 'pdf' && PinnedPdfSource::supportsMime( $file ) ) {
			$count = $file->pageCount();
			if ( !is_int( $count ) || $count < 1 || $count > DocumentSchema::MAX_SURFACES ) {
				throw new \DomainException();
			}
			$page = min( $count, ExpandedFileOptions::requestedPage( $candidate['options'] ) );
		} elseif ( static::KIND === 'image' && PinnedImageSource::supportsMime( $file ) ) {
			( new SourceRenderAdmission() )->assertCanRender( $file, 1 );
		} else {
			throw new \DomainException();
		}
		$width = $file->getWidth( $page );
		$height = $file->getHeight( $page );
		if ( !is_int( $width ) || !is_int( $height ) || $width < 1 || $height < 1 ) {
			throw new \DomainException();
		}
		$scale = min( 1, DocumentSchema::MAX_DIMENSION / max( $width, $height ) );
		$surface = [ 'id' => NewPageDrawing::surfaceId( $pageId, $revisionId, $named['name'],
			$candidate['target'], $page ), 'kind' => static::KIND, 'label' => $named['name'],
			'canvas' => [ 'width' => max( 1, (int)round( $width * $scale ) ),
				'height' => max( 1, (int)round( $height * $scale ) ), 'backgroundColor' => '#ffffff',
				'backgroundVisible' => true, 'backgroundOpacity' => 1 ], 'layers' => [],
			'source' => [ 'repository' => 'local', 'fileTitle' => $candidate['target'],
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => $page ] ];
		if ( !TemplateCreationCandidates::matchesSource( $candidate, $surface['source'] ) ) {
			throw new \DomainException();
		}
		$document = new LayersDocumentContent( JsonSnapshotCodec::encode(
			[ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ] ) );
		$files = ( new SourceVersionResolver( $repo, $titles ) )->resolve( $document, $authority );
		$resolved = $files[$surface['id']];
		if ( !$resolved instanceof LocalFile || $resolved->isOld() ) {
			throw new \DomainException();
		}
		$key = self::sourceKey( $pageId, $revisionId, $start, $expected, $surface );
		return [ 'base' => $base, 'expected' => $expected, 'file' => $resolved, 'viewer' => [
			'owner' => $owner->getPrefixedDBkey(), 'pageId' => $pageId, 'revisionId' => $revisionId,
			'binding' => 'v1:' . $pageId . ':' . $surface['id'], 'kind' => static::KIND, 'label' => $surface['label'],
			'initialPage' => $page, 'pageCount' => $count, 'pages' => [ [ 'page' => $page, 'surface' => $surface ] ],
			'sourceKey' => $key, 'source' => [ 'exactVersion' => true,
				'url' => static::assetUrl( $pageId, $revisionId, $start, $expected, $key ) ] ] ];
	}
}
