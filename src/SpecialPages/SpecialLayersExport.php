<?php

declare( strict_types=1 );

/**
 * Special:LayersExport - authenticated delivery of generated PDF exports.
 *
 * @file
 * @ingroup Extensions
 * @license GPL-2.0-or-later
 */

namespace MediaWiki\Extension\Layers\SpecialPages;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Rest\PinnedPdfResponseHeaders;
use MediaWiki\Extension\Layers\Utility\AtomicPdfCache;
use MediaWiki\Extension\Layers\Utility\ForeignFileHelper;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\RenderCache;
use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Title\Title;
use MediaWiki\WikiMap\WikiMap;

/**
 * Streams a PDF produced by the `layerspdfexport` API module.
 *
 * Exports are full-content flattened renders of a file plus its annotations.
 * They used to be written into the public upload tree and handed to the client
 * as a direct `$wgUploadPath` URL, which made them readable by anyone who
 * learned the URL regardless of the file's own read restrictions, and left them
 * readable after the file was deleted.
 *
 * They now live outside the document root and are served only through this
 * page, which re-checks `read` on the source file for the current user.
 *
 * The on-disk name includes a digest of the canonical source title and export
 * key. SHA1 alone cannot identify an annotation source: duplicate uploads may
 * contain the same bytes but have different annotations and read restrictions.
 */
class SpecialLayersExport extends SpecialPage {

	/** Cache keys are 32 hexadecimal characters produced by the manifest. */
	private const KEY_PATTERN = '/\A[0-9a-f]{32}\z/';

	public function __construct() {
		parent::__construct( 'LayersExport' );
	}

	/**
	 * @inheritDoc
	 */
	public function execute( $subPage ) {
		$this->setHeaders();
		$out = $this->getOutput();
		$out->disableClientCache();
		$out->setCdnMaxage( 0 );
		$out->setRobotPolicy( 'noindex,nofollow' );
		$request = $this->getRequest();
		$filename = (string)$request->getText( 'file' );
		$key = (string)$request->getText( 'key' );

		$export = null;
		try {
			$export = $this->openAuthorizedExport( $filename, $key );
			$allowed = $export && $this->reauthorize( $export['manifest'], $export['title'], $export['sha1'], $export['file'] );
		} catch ( \Throwable $e ) {
			$allowed = false;
		}
		if ( !$allowed ) {
			if ( $export ) {
				fclose( $export['stream'] );
			}
			$out->showErrorPage( 'error', 'layers-export-not-found' );
			return;
		}

		try {
			$this->streamPdf( $export['stream'], $filename, $request->getBool( 'download' ) );
		} finally {
			fclose( $export['stream'] );
		}
	}

	/**
	 * Open the exact authorized export for a request, including its retained-row manifest.
	 *
	 * Returns null for every failure mode (bad input, missing file, no read
	 * permission, no such export) so the response cannot be used to probe for
	 * the existence of files the caller cannot read.
	 *
	 * @param string $filename Requested file name
	 * @param string $key Export cache key
	 * @return array|null Open stream and authorization state, or null
	 */
	private function openAuthorizedExport( string $filename, string $key ): ?array {
		if ( $filename === '' || !preg_match( self::KEY_PATTERN, $key ) ) {
			return null;
		}

		$title = Title::newFromText( $filename, NS_FILE );
		if ( !$title || $title->getNamespace() !== NS_FILE ) {
			return null;
		}

		$services = $this->getServices();
		if ( !$services->getPermissionManager()->userCan( 'read', $this->getUser(), $title ) ) {
			return null;
		}

		$file = $services->getRepoGroup()->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
		if ( !$file || !$file->exists() ) {
			return null;
		}

		$sha1 = ForeignFileHelper::getFileSha1( $file, $title->getDBkey() );
		$fileKey = RenderCache::artefactKey( $sha1 );
		$source = $this->getSourceWitness( $file );
		if ( $fileKey === '' || $source === null || !$this->canReadCurrentSource( $title, $sha1, $file ) ) {
			return null;
		}

		$directory = RenderCache::getPrivateExportDir( $this->getConfig() );
		if ( $directory === null ) {
			return null;
		}
		$path = $directory . '/' .
			RenderCache::exportFilename( $sha1, $title->getDBkey(), $key );
		$pageCount = ForeignFileHelper::getPageCount( $file );
		$manifest = LegacyPdfExportManifest::read( $path, $key, $pageCount );
		if ( !$manifest || !$manifest->matchesSource( $this->getExportWikiId(), $title->getDBkey(), $sha1, $source, $pageCount ) ||
			!$manifest->rowsAreRetained( $this->getLayersDatabase() ) ) {
			return null;
		}
		$stream = AtomicPdfCache::openComplete( $path );
		return $stream ? [ 'stream' => $stream, 'manifest' => $manifest,
			'title' => $title, 'sha1' => $sha1, 'file' => $file ] : null;
	}

	/**
	 * Recheck the source and every contributing retained row immediately before sending bytes.
	 *
	 * @param LegacyPdfExportManifest $manifest Exact retained export manifest
	 * @param Title $title Source title
	 * @param string $sha1 Source SHA-1
	 * @param File $file Native file
	 * @return bool Whether export delivery is authorized
	 */
	private function reauthorize( LegacyPdfExportManifest $manifest, Title $title, string $sha1, $file ): bool {
		$source = $this->getSourceWitness( $file );
		return $source !== null && $manifest->matchesSource( $this->getExportWikiId(), $title->getDBkey(), $sha1, $source,
			ForeignFileHelper::getPageCount( $file ) ) && $manifest->rowsAreRetained( $this->getLayersDatabase() ) &&
			$this->canReadCurrentSource( $title, $sha1, $file );
	}

	/** @return MediaWikiServices */
	protected function getServices() {
		return MediaWikiServices::getInstance();
	}

	protected function getLayersDatabase(): LayersDatabase {
		return $this->getServices()->get( 'LayersDatabase' );
	}

	/**
	 * Get the immutable witness for the exact native upload.
	 *
	 * @param File $file Native file
	 * @return string|null Source witness, or null when unavailable
	 */
	protected function getSourceWitness( $file ): ?string {
		return LegacyRowSelection::sourceWitness( $file );
	}

	protected function getExportWikiId(): string {
		return WikiMap::getCurrentWikiId();
	}

	/**
	 * @param Title $title
	 * @param string $sha1
	 * @param File $file
	 * @return bool Whether the source is still the exact current, authorized upload
	 */
	protected function canReadCurrentSource( Title $title, string $sha1, $file ): bool {
		return LegacyRowSelection::isCurrentFile( $title, $sha1, 1, $this->getAuthority(), $file );
	}

	/**
	 * Send the PDF to the client.
	 *
	 * @param resource $stream The already-opened and checked PDF
	 * @param string $filename Source file name, used for the download name
	 * @param bool $asAttachment Save to disk instead of opening a viewer
	 */
	private function streamPdf( $stream, string $filename, bool $asAttachment = false ): void {
		$out = $this->getOutput();
		$out->disable();

		$stat = fstat( $stream );
		$response = $this->getRequest()->response();
		$response->header( 'Content-Type: application/pdf' );
		foreach ( PinnedPdfResponseHeaders::HEADERS as $name => $value ) {
			$response->header( $name . ': ' . $value );
		}
		$response->header(
			'Content-Disposition: ' . ( $asAttachment ? 'attachment' : 'inline' ) .
			'; filename="' . $this->downloadName( $filename ) . '"'
		);
		if ( $stat !== false ) {
			$response->header( 'Content-Length: ' . $stat['size'] );
		}

		if ( function_exists( 'wfResetOutputBuffers' ) ) {
			wfResetOutputBuffers();
		}
		fpassthru( $stream );
	}

	/**
	 * Build a safe `filename=` value for the Content-Disposition header.
	 *
	 * @param string $filename Source file name
	 * @return string ASCII name with no quotes, control characters or separators
	 */
	private function downloadName( string $filename ): string {
		$base = pathinfo( str_replace( [ '\\', '/' ], '_', $filename ), PATHINFO_FILENAME );
		$base = preg_replace( '/[^A-Za-z0-9._-]/', '_', $base ) ?? '';
		$base = trim( substr( $base, 0, 100 ), '._-' );
		return ( $base === '' ? 'export' : $base ) . '.pdf';
	}

	/**
	 * @inheritDoc
	 */
	public function isListed() {
		return false;
	}

	/**
	 * @inheritDoc
	 */
	public function getDescription() {
		return $this->msg( 'layers-export-page-title' );
	}

	/**
	 * @inheritDoc
	 */
	protected function getGroupName() {
		return 'layers';
	}
}
