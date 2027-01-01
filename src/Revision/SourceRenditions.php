<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\OldLocalFile;
use MediaWiki\MainConfigNames;
use MediaWiki\MediaWikiServices;
use MediaWiki\Title\Title;
use MediaWiki\Utils\UrlUtils;

/**
 * Core renditions of the exact source version a surface is pinned to.
 * Only called after the reader is authorized for the owner revision and that file version.
 * The URLs are MediaWiki's own for that version (archived versions included), so they carry the
 * wiki's configured protection (for example img_auth.php) and stop working when core hides the version.
 */
class SourceRenditions {
	/** Widest rendition requested; the viewer scales it to the surface canvas. */
	public const MAX_WIDTH = 2048;

	private UrlUtils $urls;

	public function __construct( UrlUtils $urls ) {
		$this->urls = $urls;
	}

	/** A private route for original bytes of an already admitted stored surface. */
	public static function assetUrl( Title $owner, int $revisionId, string $binding, string $kind, File $file,
		bool $archivePreview = false
	): ?string {
		if ( $archivePreview && ( $kind !== 'pdf' || self::archivedPdfPageCount( $file ) === null ) ) {
			return null;
		}
		if ( !( $kind === 'image' && PinnedImageSource::supportsMime( $file ) ) &&
			!( $kind === 'pdf' && PinnedPdfSource::supportsMime( $file ) )
		) {
			return null;
		}
		$config = MediaWikiServices::getInstance()->getMainConfig();
		$prefix = rtrim( $config->get( MainConfigNames::RestPath ) ?: wfScript( 'rest' ), '/' );
		if ( !preg_match( '~^/(?!/)[^?#]*$~D', $prefix ) ) {
			return null;
		}
		return $prefix . '/layers/v0/' . $kind . '?' . wfArrayToCgi( [
			'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId, 'binding' => $binding
		] + ( $archivePreview ? [ 'archivepreview' => '1' ] : [] ) );
	}

	/** Private original PDF descriptor and bounded raster target in native aspect ratio. */
	public static function exactPdfEditor( string $url, int $pageCount, array $surface, array $geometry,
		?string $sourceKey = null
	): array {
		$width = $geometry['width'];
		$height = $geometry['height'];
		$scale = min( $surface['canvas']['width'] / $width, self::MAX_WIDTH / $width,
			DocumentSchema::MAX_DIMENSION / max( $width, $height ) );
		return [
			'exactSource' => [ 'url' => $url, 'exactVersion' => true, 'pageCount' => $pageCount ] +
				( $sourceKey !== null ? [ 'sourceKey' => $sourceKey ] : [] ),
			'rendition' => [ 'url' => $url, 'width' => max( 1, (int)round( $width * $scale ) ),
				'height' => max( 1, (int)round( $height * $scale ) ) ]
		];
	}

	/** Native page count of a retained local PDF that can be requested without a rendition. */
	public static function archivedPdfPageCount( File $file ): ?int {
		if ( !$file instanceof OldLocalFile || !PinnedPdfSource::supportsMime( $file ) ) {
			return null;
		}
		$count = $file->pageCount();
		return is_int( $count ) && $count > 0 ? $count : null;
	}

	/** @return array{bool,string|false,string|false} Original location for the request-local delivery recheck. */
	public static function location( File $file ): array {
		return [ $file instanceof OldLocalFile, $file->getPath(), $file->getUrl() ];
	}

	/** Confirm the source still lives at the original location before returning a rendition. */
	public static function assertLocation( array $original, ?File $file ): void {
		[ $archived, $path, $url ] = $original;
		if ( !$file || self::location( $file ) !== $original || ( $archived && ( !$path || !$url ) ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
	}

	/** Confirm the source location and identify archived renditions in the reader response. */
	public static function confirmLocation( array $rendition, array $original, ?File $file ): array {
		self::assertLocation( $original, $file );
		if ( $original[0] ) {
			$rendition['archived'] = true;
		} else {
			unset( $rendition['archived'] );
		}
		return $rendition;
	}

	/**
	 * @param File $file Exact resolved version from SourceVersionResolver
	 * @param array $surface Decoded image or PDF surface
	 * @param bool $fullSize Use the file's native width for the full-size image viewer
	 * @return array{url:string,width:int,height:int}
	 * @throws \DomainException layers-source-unavailable when core cannot produce a rendition
	 */
	public function forSurface( File $file, array $surface, bool $fullSize = false ): array {
		$width = $fullSize ? $file->getWidth( (int)$surface['source']['page'] ) :
			min( (int)$surface['canvas']['width'], self::MAX_WIDTH );
		if ( !is_int( $width ) || $width < 1 ) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		$params = [ 'width' => $width ];
		if ( $surface['kind'] === 'pdf' ) {
			$params['page'] = (int)$surface['source']['page'];
			try {
				$thumb = $file->transform( $params, File::RENDER_NOW );
				if ( !$thumb || $thumb->isError() ) {
					throw new \DomainException( 'layers-source-unavailable' );
				}
				$reference = $thumb->getLocalCopyPath();
				$pixels = is_string( $reference ) && is_file( $reference ) && is_readable( $reference ) ?
					\Wikimedia\AtEase\AtEase::quietCall( 'getimagesize', $reference ) : false;
				if ( !$pixels || !is_int( $pixels[0] ) || !is_int( $pixels[1] ) ||
					$pixels[0] < 1 || $pixels[1] < 1
				) {
					throw new \DomainException( 'layers-source-unavailable' );
				}
				$width = $pixels[0];
				$height = $pixels[1];
			} catch ( \Throwable $exception ) {
				throw new \DomainException( 'layers-source-unavailable' );
			}
		} else {
			$thumb = $file->transform( $params );
			$width = $thumb ? $thumb->getWidth() : 0;
			$height = $thumb ? $thumb->getHeight() : 0;
		}
		$url = $thumb && !$thumb->isError() ? $thumb->getUrl() : false;
		$expanded = is_string( $url ) && $url !== '' ? $this->urls->expand( $url, PROTO_CURRENT ) : null;
		if ( $expanded === null || !preg_match( '#^https?://#i', $expanded ) ||
			!is_int( $width ) || !is_int( $height ) || $width < 1 || $height < 1
		) {
			throw new \DomainException( 'layers-source-unavailable' );
		}
		return [ 'url' => $expanded, 'width' => $width, 'height' => $height ];
	}
}
