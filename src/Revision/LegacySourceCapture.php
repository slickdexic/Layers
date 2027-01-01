<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Search\LegacySearchSourceAdmission;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;
use Wikimedia\AtEase\AtEase;
use Wikimedia\FileBackend\FSFile\TempFSFile;

/** Authorized, same-handle capture of a retained legacy layer set's local source. */
class LegacySourceCapture {
	private const SAFE_MIME = [ 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf' ];

	public function __construct( private LayersDatabase $database, private LegacySearchSourceAdmission $sources ) {
	}

	public static function supportsMime( File $file ): bool {
		return in_array( $file->getMimeType(), self::SAFE_MIME, true );
	}

	/** @return array{0:PinnedPdfStream,1:string} Private verified bytes and their MIME type. */
	public function capture( Title $title, int $id, string $sha1, Authority $authority,
		?string $sourceWitness = null, bool $archivePreview = false
	): array {
		$file = $this->select( $title, $id, $sha1, $authority, $sourceWitness );
		$mime = $file->getMimeType();
		$archiveLocation = null;
		if ( $archivePreview ) {
			if ( $sourceWitness !== null || SourceRenditions::archivedPdfPageCount( $file ) === null ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			$archiveLocation = SourceRenditions::location( $file );
		}
		$identity = [ $file->getTimestamp(), $mime ];
		$admission = function () use ( $title, $id, $sha1, $authority, $identity, $sourceWitness, $archiveLocation ) {
			$selected = $this->select( $title, $id, $sha1, $authority, $sourceWitness );
			if ( [ $selected->getTimestamp(), $selected->getMimeType() ] !== $identity ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			if ( $archiveLocation !== null ) {
				SourceRenditions::assertLocation( $archiveLocation, $selected );
			}
		};
		$copy = $this->copyFile( $file );
		$handle = AtEase::quietCall( static fn () => fopen( $copy->getPath(), 'rb' ) );
		$hex = strlen( $sha1 ) === 40 ? $sha1 : \Wikimedia\base_convert( $sha1, 36, 16, 40 );
		$capture = PinnedPdfStream::capture( $handle, $hex, static fn () => $copy->purge(), $admission );
		$capture->assertCanDeliver();
		return [ $capture, $mime ];
	}

	protected function copyFile( File $file ): TempFSFile {
		$copy = $file->getRepo()->getBackend()->getLocalCopy( [ 'src' => $file->getPath(), 'latest' => true ] );
		if ( !$copy instanceof TempFSFile ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $copy;
	}

	private function select( Title $title, int $id, string $sha1, Authority $authority, ?string $sourceWitness ): File {
		if ( $title->getNamespace() !== NS_FILE || $title->isExternal() || $title->hasFragment() || $id < 1 ||
			!preg_match( '/\A(?:[0-9a-z]{31}|[0-9a-f]{40})\z/', $sha1 ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$row = $this->database->getLegacySourceIdentity( $id );
		if ( !$row || str_replace( ' ', '_', (string)( $row['imgName'] ?? '' ) ) !== $title->getDBkey() ||
			( $row['imgSha1'] ?? null ) !== $sha1 ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$file = $this->sources->resolve( $title, $sha1, (int)( $row['page'] ?? 0 ), $authority );
		// Named and default readers grant access to the witnessed current upload only.
		if ( !$file || !self::supportsMime( $file ) || ( $sourceWitness !== null &&
			( $file->isOld() || LegacyRowSelection::sourceWitness( $file ) !== $sourceWitness ) ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		return $file;
	}
}
