<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\FileRepo\File\File;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;
use Wikimedia\AtEase\AtEase;
use Wikimedia\FileBackend\FSFile\TempFSFile;
use Wikimedia\Rdbms\IDBAccessObject;

/** Captures the exact stored PDF, with shared admission for the separate image source. */
class PinnedPdfSource {
	protected const SURFACE_KIND = 'pdf';

	private PageHistoryAccess $access;
	private SourceVersionResolver $sources;
	private PageOwnedScope $scope;

	public function __construct( PageHistoryAccess $access, SourceVersionResolver $sources, PageOwnedScope $scope ) {
		$this->access = $access;
		$this->sources = $sources;
		$this->scope = $scope;
	}

	/**
	 * Capture only the PDF named by the authorized owner's exact revision/binding.
	 * Caller must recheck route admission before headers and close after delivery.
	 * @param Title $owner
	 * @param int $revisionId
	 * @param string $binding
	 * @param Authority $authority Original reader
	 * @param bool $archivePreview Require the exact PDF to be retained in the local archive
	 * @return PinnedPdfStream Owned request-local bytes, never cached
	 * @throws \DomainException Generic unavailable result without a diagnostic chain
	 */
	public function capture( Title $owner, int $revisionId, string $binding, Authority $authority,
		bool $archivePreview = false
	): PinnedPdfStream {
		return $this->captureAsset( $owner, $revisionId, $binding, $authority, $archivePreview )[0];
	}

	/** @return array{0:PinnedPdfStream,1:string} Exact admitted stream and approved MIME. */
	protected function captureAsset( Title $owner, int $revisionId, string $binding, Authority $authority,
		bool $archivePreview = false
	): array {
		$copy = null;
		$handle = null;
		$capture = null;
		try {
			[ $surface, $file ] = $this->select( $owner, $revisionId, $binding, $authority );
			$archiveLocation = null;
			if ( $archivePreview ) {
				if ( SourceRenditions::archivedPdfPageCount( $file ) === null ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				$archiveLocation = SourceRenditions::location( $file );
			}
			$hex = \Wikimedia\base_convert( $surface['source']['sha1'], 36, 16, 40 );
			$copy = $this->copyFile( $file );
			$handle = AtEase::quietCall( static fn () => fopen( $copy->getPath(), 'rb' ) );
			$expectedSource = $surface['source'];
			$mime = $file->getMimeType();
			$admission = function () use ( $owner, $revisionId, $binding, $authority, $expectedSource, $mime, $archiveLocation ) {
				[ $selected, $freshFile ] = $this->select( $owner, $revisionId, $binding, $authority );
				if ( $selected['source'] !== $expectedSource || $freshFile->getMimeType() !== $mime ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				if ( $archiveLocation !== null ) {
					SourceRenditions::assertLocation( $archiveLocation, $freshFile );
				}
			};
			$capture = PinnedPdfStream::capture( $handle, $hex, static fn () => $copy->purge(), $admission );
			$capture->assertCanDeliver();
			return [ $capture, $mime ];
		} catch ( \Throwable $exception ) {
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
	 * Native operation seam for deterministic during-capture tests.
	 * @param File $file Resolved only from the admitted stored source
	 * @return TempFSFile Private fresh-read copy
	 */
	protected function copyFile( File $file ): TempFSFile {
		$copy = $file->getRepo()->getBackend()->getLocalCopy( [ 'src' => $file->getPath(), 'latest' => true ] );
		if ( !$copy instanceof TempFSFile ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $copy;
	}

	/**
	 * @param Title $owner
	 * @param int $revisionId
	 * @param string $binding
	 * @param Authority $authority
	 * @return array Selected stored surface and its exact resolved File
	 */
	private function select( Title $owner, int $revisionId, string $binding, Authority $authority ): array {
		$ownerId = $owner->getArticleID( IDBAccessObject::READ_LATEST );
		if ( $revisionId < 1 || $revisionId > 2147483647 || $ownerId < 1 || !$owner->canExist() ||
			$owner->isExternal() || $owner->hasFragment() ||
			!$this->scope->includes( $owner, IDBAccessObject::READ_LATEST )
		) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$identity = PageOwnedBinding::parse( $binding );
		if ( $identity['pageId'] !== $ownerId ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$content = $this->access->read( $owner, $revisionId, $authority, $ownerId );
		foreach ( json_decode( $content->getText(), true, 64, JSON_THROW_ON_ERROR )['surfaces'] as $surface ) {
			if ( $surface['id'] === $identity['surfaceId'] && $surface['kind'] === static::SURFACE_KIND ) {
				$files = $this->sources->resolve( $content, $authority, [ $surface['id'] ] );
				$file = $files[$surface['id']] ?? null;
				if ( $file && static::supportsMime( $file ) ) {
					return [ $surface, $file ];
				}
			}
		}
		throw new \DomainException( 'layers-revision-unavailable' );
	}

	public static function supportsMime( File $file ): bool {
		return $file->getMimeType() === 'application/pdf';
	}
}
