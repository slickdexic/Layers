<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;

/** Authorized, exact-revision input for the existing full-size viewer. Never writes a snapshot. */
class PageViewerReadService {

	private PageHistoryAccess $access;
	private SourceVersionResolver $sources;
	private SourceRenditions $renditions;
	private string $pdfPath;

	public function __construct( PageHistoryAccess $access, SourceVersionResolver $sources,
		SourceRenditions $renditions, string $pdfPath
	) {
		$this->access = $access;
		$this->sources = $sources;
		$this->renditions = $renditions;
		$this->pdfPath = $pdfPath;
	}

	/**
	 * Select the anchor's file/name group in one authorized owner revision.
	 * PDF pages absent from pages[] have no layers; never synthesize stored surfaces or names.
	 * The PDF URL reauthorizes and captures the anchor's exact bytes when fetched.
	 * Returned reader-specific data must always be served privately with zero age.
	 * @param Title $owner
	 * @param int $revisionId Explicit displayed revision
	 * @param string $binding Canonical owner/anchor identity
	 * @param Authority $authority Original reader
	 * @param int|null $targetPage Optional occurrence page, separate from the stored anchor
	 * @param bool $exactSource Include the authorized original media route when supported
	 * @param bool $archivePreview Require a retained PDF and use its original for preview
	 * @return array Viewer identity, exact annotated pages and source delivery
	 * @throws \DomainException Generic unavailable result
	 */
	public function read( Title $owner, int $revisionId, string $binding, Authority $authority,
		?int $targetPage = null, bool $exactSource = false, bool $archivePreview = false
	): array {
		try {
			$identity = PageOwnedBinding::parse( $binding );
		} catch ( \InvalidArgumentException $e ) {
			throw new \DomainException( 'layers-revision-unavailable', 0, $e );
		}
		if ( $revisionId > 2147483647 || $owner->isExternal() || $owner->hasFragment() ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$content = $this->access->read( $owner, $revisionId, $authority, $identity['pageId'] );
		$surfaces = json_decode( $content->getText(), true, 64, JSON_THROW_ON_ERROR )['surfaces'];
		$selected = array_values( array_filter( $surfaces,
			static fn ( array $surface ): bool => $surface['id'] === $identity['surfaceId'] ) );
		if ( count( $selected ) !== 1 ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$anchor = $selected[0];
		if ( $archivePreview && ( !$exactSource || $anchor['kind'] !== 'pdf' ) ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$members = $anchor['kind'] === 'pdf' ? array_values( array_filter( $surfaces,
			static fn ( array $surface ): bool => $surface['kind'] === 'pdf' &&
				$surface['source']['fileTitle'] === $anchor['source']['fileTitle'] &&
				DrawingName::key( $surface['label'] ) === DrawingName::key( $anchor['label'] ) ) ) : [ $anchor ];
		$pages = [];
		foreach ( $members as $surface ) {
			$page = $surface['kind'] === 'pdf' ? $surface['source']['page'] : 1;
			// Never assemble one original from conflicting upload pins or duplicate member pages.
			if ( isset( $pages[$page] ) || ( $surface['kind'] === 'pdf' &&
				( $surface['source']['timestamp'] !== $anchor['source']['timestamp'] ||
					$surface['source']['sha1'] !== $anchor['source']['sha1'] ) ) ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			$pages[$page] = [ 'page' => $page, 'surface' => $surface ];
		}
		$ids = array_column( $members, 'id' );
		$files = $this->sources->resolve( $content, $authority, $ids );
		$source = $imageLocation = $displayLocation = $archiveLocation = null;
		$pageCount = 1;
		if ( $anchor['kind'] === 'pdf' ) {
			$file = $files[$anchor['id']];
			$pageCount = $archivePreview ? SourceRenditions::archivedPdfPageCount( $file ) : $file->pageCount();
			if ( !is_int( $pageCount ) || $pageCount < 1 ||
				!preg_match( '~^/(?!/)[^?#]*$~D', $this->pdfPath ) ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			$source = [ 'url' => $this->pdfPath . '?' . wfArrayToCgi( [
				'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId, 'binding' => $binding
			] + ( $archivePreview ? [ 'archivepreview' => '1' ] : [] ) ), 'exactVersion' => true ];
			if ( $archivePreview ) {
				$archiveLocation = SourceRenditions::location( $file );
			}
		} elseif ( $anchor['kind'] === 'image' ) {
			$file = $files[$anchor['id']];
			$imageLocation = SourceRenditions::location( $file );
			$source = $this->renditions->forSurface( $file, $anchor, true );
		}
		$presentation = [];
		if ( $targetPage !== null ) {
			if ( $anchor['kind'] !== 'pdf' || $targetPage < 1 || $targetPage > $pageCount ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			$presentation['targetPage'] = $targetPage;
			if ( !isset( $pages[$targetPage] ) ) {
				$file = $files[$anchor['id']];
				$displayLocation = SourceRenditions::location( $file );
				$width = $file->getWidth( $targetPage );
				$height = $file->getHeight( $targetPage );
				if ( !is_int( $width ) || !is_int( $height ) || $width < 1 || $height < 1 ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				$scale = min( 1, DocumentSchema::MAX_DIMENSION / max( $width, $height ) );
				$canvas = [ 'width' => max( 1, (int)round( $width * $scale ) ),
					'height' => max( 1, (int)round( $height * $scale ) ) ];
				$pin = array_replace( $anchor['source'], [ 'page' => $targetPage ] );
				// Presentation only: no ID, layers, stored surface or publication input is invented.
				$presentation['display'] = [ 'page' => $targetPage, 'canvas' => $canvas, 'source' => $pin ];
				if ( !$archivePreview ) {
					$presentation['display']['rendition'] = $this->renditions->forSurface( $file,
						[ 'kind' => 'pdf', 'source' => $pin, 'canvas' => $canvas ] );
				}
			}
		}
		// A transform or native file lookup may run hooks. Repeat admission before returning data.
		$fresh = $this->access->read( $owner, $revisionId, $authority, $identity['pageId'] );
		if ( $fresh->getText() !== $content->getText() ) {
			throw new \DomainException( 'layers-revision-unavailable' );
		}
		$visible = $this->sources->resolve( $fresh, $authority, $ids );
		$visibleAnchor = $visible[$anchor['id']] ?? null;
		if ( $imageLocation !== null ) {
			$source = SourceRenditions::confirmLocation( $source, $imageLocation, $visibleAnchor );
		}
		if ( $archiveLocation !== null ) {
			$source = SourceRenditions::confirmLocation( $source, $archiveLocation, $visibleAnchor );
		} elseif ( $displayLocation !== null ) {
			SourceRenditions::assertLocation( $displayLocation, $visibleAnchor );
		}
		if ( $exactSource && $source && $visibleAnchor ) {
			$assetUrl = $anchor['kind'] === 'pdf' ? $source['url'] :
				SourceRenditions::assetUrl( $owner, $revisionId, $binding, $anchor['kind'], $visibleAnchor );
			if ( $assetUrl !== null ) {
				$source['assetUrl'] = $assetUrl;
				$source['exactVersion'] = true;
			}
		}
		ksort( $pages, SORT_NUMERIC );
		return [ 'owner' => $owner->getPrefixedDBkey(), 'pageId' => $identity['pageId'],
			'revisionId' => $revisionId, 'binding' => $binding, 'kind' => $anchor['kind'],
			'label' => $anchor['label'], 'initialPage' => $anchor['kind'] === 'pdf' ? $anchor['source']['page'] : 1,
			'pageCount' => $pageCount, 'pages' => array_values( $pages ), 'source' => $source ] + $presentation;
	}
}
