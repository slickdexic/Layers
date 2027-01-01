<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

/** Read-only raster viewing and capture of a still-missing set. */
final class PageMissingImageViewerReadService extends PageMissingMediaViewerReadService {
	protected const KIND = 'image';
}
