<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

/** Read-only PDF viewing and capture of a still-missing set. */
class PageMissingPdfViewerReadService extends PageMissingMediaViewerReadService {
	protected const KIND = 'pdf';
}
