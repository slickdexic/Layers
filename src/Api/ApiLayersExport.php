<?php

declare( strict_types=1 );

/**
 * API module for exporting a marked-up file as a flattened PDF.
 *
 * For a (multi-page) file this renders each page's background raster with its
 * saved layer set composited on top (via ThumbnailRenderer), then stitches the
 * per-page images into a single PDF using ImageMagick. The generated PDF is
 * cached outside the document root and a Special:LayersExport URL is returned,
 * so delivery re-checks the caller's `read` permission on the source file.
 *
 * It never mutates layer data, but it does spend an unbounded amount of server
 * CPU (one ImageMagick rasterise + one composite per page, up to
 * $wgLayersPdfExportMaxPages) and it writes a file to disk. That makes it a
 * state-changing, expensive request rather than a read, so it requires POST and
 * a CSRF token: as a token-less GET it could be triggered from any third-party
 * page via <img src="…api.php?action=layerspdfexport…">, turning every logged-in
 * visitor's browser into an amplifier. It is additionally rate limited under the
 * 'render' key.
 *
 * @file
 * @ingroup Extensions
 * @license GPL-2.0-or-later
 */

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiResult;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Api\Traits\ForeignFileHelperTrait;
use MediaWiki\Extension\Layers\Api\Traits\LayersApiHelperTrait;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\ThumbnailRenderer;
use MediaWiki\Extension\Layers\Utility\AtomicPdfCache;
use MediaWiki\Extension\Layers\Utility\LegacyPdfExportManifest;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\RenderCache;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\MediaWikiServices;
use MediaWiki\Shell\Shell;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\WikiMap\WikiMap;
use Psr\Log\NullLogger;
use Wikimedia\AtEase\AtEase;
use Wikimedia\ParamValidator\ParamValidator;

class ApiLayersExport extends ApiBase {
	use ForeignFileHelperTrait;
	use LayersApiHelperTrait;

	/**
	 * Layer types the server renderer could not draw, accumulated across pages.
	 * Used as a set (type => true) so repeats across pages collapse.
	 * @var array<string,bool>
	 */
	private array $droppedTypes = [];

	/**
	 * Live references to the transformed page images.
	 *
	 * MediaWiki hands back a TempFSFile whose destructor deletes the file, so
	 * returning only the path let PHP reclaim every page raster before the stitch
	 * ran -- convert then failed with "unable to open image /tmp/transform_*" and
	 * the whole export died. Hold the objects until the PDF exists.
	 *
	 * @var array
	 */
	private array $pageImageRefs = [];
	/** @var string[] Fresh private rendered page paths owned by this export */
	private array $exportPageImages = [];

	/**
	 * @param ApiMain $main
	 * @param string $action
	 */
	public function __construct( ApiMain $main, $action ) {
		parent::__construct( $main, $action );
	}

	/**
	 * Execute the API request.
	 *
	 * @throws ApiUsageException
	 */
	public function execute() {
		try {
			$this->executeInternal();
		} catch ( ApiUsageException $e ) {
			throw $e;
		} catch ( \Throwable $e ) {
			$this->getLogger()->error( 'Layers export failed' );
			$this->dieWithError( 'layers-export-pdf-failed', 'exportfailed' );
		}
	}

	/**
	 * Internal execution logic.
	 *
	 * @throws ApiUsageException
	 */
	private function executeInternal(): void {
		$user = $this->getUser();

		// Rate limit: rasterisation + compositing is expensive.
		$rateLimiter = $this->createRateLimiter();
		if ( !$rateLimiter->checkRateLimit( $user, 'render' ) ) {
			$this->dieWithError( LayersConstants::ERROR_RATE_LIMITED, 'ratelimited' );
		}

		$params = $this->extractRequestParams();
		$filename = (string)( $params['filename'] ?? '' );
		if ( $filename === '' ) {
			$this->dieWithError( [ 'apierror-missingparam', 'filename' ], 'missingparam' );
		}

		// Validate file + read permission.
		$fileInfo = $this->validateAndGetFile( $filename );
		$title = $fileInfo['title'];
		$file = $fileInfo['file'];
		$imgName = $fileInfo['imgName'];

		$permissionManager = MediaWikiServices::getInstance()->getPermissionManager();
		if ( !$permissionManager->userCan( 'read', $user, $title ) ) {
			$this->dieWithError( 'badaccess-group0', 'permissiondenied' );
		}

		$db = $this->getLayersDatabase();
		$this->requireSchemaReady( $db );

		$sha1 = $this->getFileSha1( $file, $imgName );
		$sourceWitness = $this->getSourceWitness( $file );
		$requestedWitness = $params['sourcewitness'] ?? null;
		if ( $sourceWitness === null || ( $requestedWitness !== null &&
			!hash_equals( $sourceWitness, $requestedWitness ) ) ||
			!$this->isExactCurrentLegacySource( $title, $sha1, 1, $file ) ) {
			$this->dieWithError( 'layers-export-pdf-failed', 'exportfailed' );
		}
		$pageCount = $this->getPageCount( $file );

		$maxPages = (int)$this->getConfig()->get( 'LayersPdfExportMaxPages' );
		if ( $maxPages > 0 && $pageCount > $maxPages ) {
			$this->dieWithError(
				[ 'layers-export-too-many-pages', (string)$pageCount, (string)$maxPages ],
				'toomanypages'
			);
		}

		[ $setName, $pageRows ] = $this->selectExportPages( $db, $imgName, $sha1,
			$params['setname'] ?? null, $pageCount, $requestedWitness !== null );

		$width = (int)$this->getConfig()->get( 'LayersPdfExportWidth' );
		if ( isset( $params['width'] ) && (int)$params['width'] > 0 ) {
			$width = (int)$params['width'];
		}
		$width = max( 200, min( $width, 4096 ) );
		// Snap to 200px buckets. The width is part of the on-disk cache key, so an
		// unbounded attacker-controlled width would let a single reader cache-bust
		// with thousands of distinct values, each forcing a fresh (expensive)
		// rasterise + multi-page ImageMagick stitch and a new orphaned PDF on disk.
		$width = max( 200, min( (int)( round( $width / 200 ) * 200 ), 4096 ) );

		$manifest = LegacyPdfExportManifest::capture( WikiMap::getCurrentWikiId(), $imgName, $sha1, $sourceWitness, $setName,
			$width, ThumbnailRenderer::CACHE_VERSION, $pageRows );
		$cacheKey = $manifest->key();
		$authorize = fn () => $manifest->rowsAreRetained( $db ) &&
			$this->getSourceWitness( $file ) === $sourceWitness &&
			$this->isExactCurrentLegacySource( $title, $sha1, 1, $file );

		$outputDir = $this->getExportDir();
		if ( $outputDir === null ) {
			$this->dieWithError( 'layers-export-pdf-failed', 'exportfailed' );
		}
		$outputPath = $outputDir . '/' . RenderCache::exportFilename( $sha1, $imgName, $cacheKey );

		$existing = LegacyPdfExportManifest::read( $outputPath, $cacheKey, $pageCount );
		$stream = $existing && $existing->json() === $manifest->json() ? AtomicPdfCache::openComplete( $outputPath ) : null;
		$cached = $stream !== null;
		if ( $cached ) {
			fclose( $stream );
		} else {
			$pageImages = [];
			try {
				$pageImages = $this->renderAllPages( $file, $db, $manifest, $width );
				if ( !$pageImages || !$authorize() || !$manifest->publish( $outputPath,
					fn ( string $temporary ) => $this->stitchPdf( $pageImages, $temporary ), $authorize ) ) {
					$this->dieWithError( 'layers-export-pdf-failed', 'exportfailed' );
				}
			} finally {
				foreach ( $this->exportPageImages as $path ) {
					if ( is_file( $path ) ) {
						AtEase::quietCall( 'unlink', $path );
					}
				}
				$this->exportPageImages = [];
				$this->pageImageRefs = [];
			}
		}
		if ( !$authorize() ) {
			$this->dieWithError( 'layers-export-pdf-failed', 'exportfailed' );
		}

		$url = $this->getExportUrl( $title, $cacheKey );

		$payload = [
			'success' => 1,
			'url' => $url,
			'pageCount' => $pageCount,
			'setname' => $setName,
			'cached' => $cached ? 1 : 0,
		];

		$this->getResult()->addValue(
			null, $this->getModuleName(), $payload, ApiResult::NO_SIZE_CHECK
		);
	}

	/** Resolve a selection on the primary and freeze one exact row identity for every page. */
	private function selectExportPages( LayersDatabase $db, string $imgName, string $sha1, ?string $requested,
		int $pageCount, bool $literalName ): array {
		$name = '';
		if ( $literalName && SetNameResolver::hasExplicitName( $requested ) ) {
			$name = $requested;
		} elseif ( SetNameResolver::isSpecificName( $requested ) ) {
			$name = trim( $requested );
		} elseif ( !SetNameResolver::isHideIntent( $requested ) ) {
			for ( $page = 1; $page <= $pageCount; $page++ ) {
				$row = $db->getLegacyExportPageIdentity( $imgName, $sha1, $page, null );
				if ( $row && $row['name'] !== '' ) {
					$name = $row['name'];
					break;
				}
			}
		}
		$rows = [];
		for ( $page = 1; $page <= $pageCount; $page++ ) {
			$rows[] = $name !== '' ? $db->getLegacyExportPageIdentity( $imgName, $sha1, $page, $name ) : null;
		}
		return [ $name, $rows ];
	}

	/**
	 * Render every required page, refusing the whole export if any page fails.
	 *
	 * @param mixed $file
	 * @param mixed $db
	 * @param LegacyPdfExportManifest $manifest
	 * @param int $width
	 * @return string[]|null
	 */
	private function renderAllPages( $file, $db, LegacyPdfExportManifest $manifest, int $width
	): ?array {
		$images = [];
		foreach ( $manifest->pages() as $index => $row ) {
			$path = $this->renderPageImage( $file, $db, $manifest, $index + 1, $width );
			if ( $path === null ) {
				return null;
			}
			$images[] = $path;
		}
		return $images;
	}

	/**
	 * Render a single page as an image: the rasterised page background with its
	 * layer set composited on top (if any layers are saved for the page).
	 *
	 * @param mixed $file File object
	 * @param mixed $db LayersDatabase
	 * @param LegacyPdfExportManifest $manifest Exact retained page identities
	 * @param int $page 1-based page number
	 * @param int $width Render width in px
	 * @return string|null Filesystem path to the page image, or null on failure
	 */
	protected function renderPageImage(
		$file, $db, LegacyPdfExportManifest $manifest, int $page, int $width
	): ?string {
		$identity = $manifest->pages()[$page - 1];
		if ( $identity !== null ) {
			$set = $db->getLayerSet( $identity['id'], true, true );
			if ( !$manifest->matchesPage( $page, $set ) || !isset( $set['data'] ) || !is_array( $set['data'] ) ) {
				return null;
			}
			$data = $set['data'];
			if ( ( array_key_exists( 'layers', $data ) && !is_array( $data['layers'] ) ) ||
				( !array_key_exists( 'layers', $data ) && $data !== [] && !array_is_list( $data ) )
			) {
				return null;
			}
			$layers = $this->extractLayers( $set );
			if ( $layers ) {
				$renderer = $this->createThumbnailRenderer();
				$path = $renderer->generateLayeredThumbnail( $file, [
					'width' => $width,
					'page' => $page,
					'layers' => true,
					'layerData' => $layers,
					'layersExportNonce' => bin2hex( random_bytes( 16 ) ),
				] );
				foreach ( $renderer->getDroppedLayerTypes() as $type ) {
					$this->droppedTypes[$type] = true;
				}
				if ( !$path || !is_file( $path ) ) {
					return null;
				}
				$thumbDir = RenderCache::getPrivateExportDir( $this->getConfig() );
				$actual = realpath( $path );
				if ( $actual && $thumbDir && dirname( $actual ) === $thumbDir ) {
					$this->exportPageImages[] = $actual;
				}
				if ( $actual && $thumbDir && dirname( $actual ) === $thumbDir && !$this->droppedTypes ) {
					return $path;
				}
				return null;
			}
		}

		// A page without layers uses the plain rasterised page.
		return $this->basePageImage( $file, $width, $page );
	}

	/**
	 * Extract a flat layers array from a stored layer set structure.
	 *
	 * @param array|null $set Layer set row (with 'data')
	 * @return array Layers array (possibly empty)
	 */
	private function extractLayers( ?array $set ): array {
		if ( !$set || !isset( $set['data'] ) ) {
			return [];
		}
		$data = $set['data'];
		if ( is_array( $data ) ) {
			if ( isset( $data['layers'] ) && is_array( $data['layers'] ) ) {
				return $data['layers'];
			}
			// Data may itself be the layers array.
			if ( array_key_exists( 0, $data ) ) {
				return $data;
			}
		}
		return [];
	}

	/**
	 * Transform a file page to a plain background image and return its local path.
	 *
	 * @param mixed $file File object
	 * @param int $width Render width in px
	 * @param int $page 1-based page number
	 * @return string|null Local filesystem path, or null on failure
	 */
	private function basePageImage( $file, int $width, int $page ): ?string {
		try {
			$thumb = $file->transform( [ 'width' => $width, 'page' => max( 1, $page ) ] );
			if ( !$thumb || ( method_exists( $thumb, 'isError' ) && $thumb->isError() ) ) {
				return null;
			}
			$this->pageImageRefs[] = $thumb;
			if ( method_exists( $thumb, 'getLocalCopyPath' ) ) {
				$path = $thumb->getLocalCopyPath();
				if ( $path && file_exists( $path ) ) {
					return $path;
				}
			}
			if ( method_exists( $thumb, 'getFile' ) && $thumb->getFile() ) {
				$local = $thumb->getFile()->getLocalRefPath();
				$this->pageImageRefs[] = $thumb->getFile();
				if ( $local && file_exists( $local ) ) {
					return $local;
				}
			}
		} catch ( \Throwable $e ) {
			$this->getLogger()->debug( 'Layers export: base page transform failed' );
		}
		return null;
	}

	/**
	 * Stitch an ordered list of page images into a single PDF via ImageMagick.
	 *
	 * @param string[] $pageImages Ordered filesystem paths
	 * @param string $outputPath Destination PDF path
	 * @return bool True on success
	 */
	private function stitchPdf( array $pageImages, string $outputPath ): bool {
		$convert = $this->getConfig()->get( 'ImageMagickConvertCommand' );
		if ( !$convert ) {
			return false;
		}

		// Force PDF format for the uniquely named temporary output.
		$args = array_merge( [ $convert ], $pageImages, [ '-density', '150', 'pdf:' . $outputPath ] );

		$limits = [ 'time' => 60 ];
		try {
			$limits = [
				'memory' => $this->getConfig()->get( 'MaxShellMemory' ),
				'time' => max(
					60,
					(int)$this->getConfig()->get( 'LayersImageMagickTimeout' )
				),
				'filesize' => $this->getConfig()->get( 'MaxShellFileSize' ),
			];
		} catch ( \Throwable $e ) {
			// Use default limits.
		}

		try {
			$command = Shell::command( ...$args );
			$command->setLogger( new NullLogger() );
			$result = $command
				->limits( $limits )
				->includeStderr()
				->execute();
			$exit = method_exists( $result, 'getExitCode' ) ? $result->getExitCode() : 0;
			if ( $exit !== 0 ) {
				$this->getLogger()->warning( 'Layers export: convert failed', [ 'exitCode' => $exit ] );
				return false;
			}
		} catch ( \Throwable $e ) {
			$this->getLogger()->warning( 'Layers export: convert threw' );
			return false;
		}

		return file_exists( $outputPath );
	}

	/**
	 * Resolve (and create) the private export cache directory.
	 *
	 * @return string|null Directory path, or null if it cannot be created
	 */
	private function getExportDir(): ?string {
		$dir = RenderCache::getPrivateExportDir( $this->getConfig(), true );
		if ( $dir === null ) {
			$this->getLogger()->error( 'Layers export: cannot create dir' );
			return null;
		}
		return $dir;
	}

	/**
	 * Build the URL the client should open to retrieve the export.
	 *
	 * Exports are served through Special:LayersExport rather than as a direct
	 * upload-path URL: they are full-content flattened documents, so delivery has
	 * to re-check `read` on the source file instead of relying on the URL being
	 * hard to guess.
	 *
	 * @param Title $title File title the export belongs to
	 * @param string $cacheKey Export cache key
	 * @return string Local URL
	 */
	private function getExportUrl( $title, string $cacheKey ): string {
		return SpecialPage::getTitleFor( 'LayersExport' )->getLocalURL( [
			'file' => $title->getDBkey(),
			'key' => $cacheKey,
		] );
	}

	/**
	 * Create a ThumbnailRenderer. Extracted for testability.
	 *
	 * @return ThumbnailRenderer
	 */
	protected function createThumbnailRenderer(): ThumbnailRenderer {
		return new ThumbnailRenderer( $this->getConfig() );
	}

	/**
	 * The same immutable source witness used by deferred legacy reader requests.
	 *
	 * @param \MediaWiki\FileRepo\File\File $file Authorized native upload
	 * @return string|null Source witness, or null when unavailable
	 */
	protected function getSourceWitness( $file ): ?string {
		return LegacyRowSelection::sourceWitness( $file );
	}

	/**
	 * Resolve the LayersDatabase service.
	 *
	 * @return mixed LayersDatabase service instance
	 */
	protected function getLayersDatabase() {
		return MediaWikiServices::getInstance()->get( 'LayersDatabase' );
	}

	/**
	 * Resolve the Layers-specific logger.
	 *
	 * @return \Psr\Log\LoggerInterface
	 */
	protected function getLogger(): \Psr\Log\LoggerInterface {
		return MediaWikiServices::getInstance()->get( 'LayersLogger' );
	}

	/** @inheritDoc */
	public function getAllowedParams() {
		return [
			'filename' => [
				ParamValidator::PARAM_TYPE => 'string',
				ParamValidator::PARAM_REQUIRED => true,
			],
			'setname' => [
				ParamValidator::PARAM_TYPE => 'string',
				ParamValidator::PARAM_REQUIRED => false,
			],
			'width' => [
				ParamValidator::PARAM_TYPE => 'integer',
				ParamValidator::PARAM_REQUIRED => false,
			],
			'sourcewitness' => [
				ParamValidator::PARAM_TYPE => 'string',
				ParamValidator::PARAM_REQUIRED => false,
			],
		];
	}

	/** @inheritDoc */
	public function isReadMode() {
		return true;
	}

	/**
	 * @inheritDoc
	 * No layer data is mutated, so this is not a write in the wiki-content sense.
	 */
	public function isWriteMode() {
		return false;
	}

	/**
	 * @inheritDoc
	 * Required despite isWriteMode() being false: see the class docblock. The
	 * token is what stops a third-party page from spending this wiki's CPU.
	 */
	public function needsToken() {
		return 'csrf';
	}

	/** @inheritDoc */
	public function mustBePosted() {
		return true;
	}

	/** @inheritDoc */
	protected function getExamplesMessages() {
		return [
			'action=layerspdfexport&filename=Example.pdf&setname=anatomy-labels'
				=> 'apihelp-layerspdfexport-example-1',
		];
	}
}
