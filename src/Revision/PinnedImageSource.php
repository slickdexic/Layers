<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\FileRepo\File\File;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;

/** Captures only browser-native raster originals from an authorized stored image surface. */
final class PinnedImageSource extends PinnedPdfSource {
	protected const SURFACE_KIND = 'image';

	public static function supportsMime( File $file ): bool {
		return in_array( $file->getMimeType(), [ 'image/png', 'image/jpeg', 'image/gif', 'image/webp' ], true );
	}

	/** @return array{0:PinnedPdfStream,1:string} Exact admitted raster stream and MIME. */
	public function captureImage( Title $owner, int $revisionId, string $binding, Authority $authority ): array {
		return $this->captureAsset( $owner, $revisionId, $binding, $authority );
	}
}
