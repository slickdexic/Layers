<?php

declare( strict_types=1 );

/**
 * EditLayersAction - dedicated Action to render the Layers editor
 */

namespace MediaWiki\Extension\Layers\Action;

use MediaWiki\Extension\Layers\Migration\FilePageDrawings;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedBindingOptions;
use MediaWiki\Extension\Layers\Utility\ForeignFileHelper;
use MediaWiki\Extension\Layers\Utility\FramingHeaders;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Validation\SetNameSanitizer;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Html\Html;
use MediaWiki\SpecialPage\SpecialPage;

class EditLayersAction extends \Action {

	/** @inheritDoc */
	public function getName() {
		return 'editlayers';
	}

	/** @inheritDoc */
	public function requiresWrite() {
		return false;
	}

	/** @inheritDoc */
	public function requiresUnblock() {
		return true;
	}

	/** @inheritDoc */
	public function show() {
		$out = $this->getOutput();
		$out->disableClientCache();
		$out->setCdnMaxage( 0 );
		$user = $this->getUser();
		$title = $this->getTitle();
		$request = $this->getRequest();

		// Debug logging for iframe issues
		$logger = \MediaWiki\Logger\LoggerFactory::getInstance( 'Layers' );
		$logger->debug( sprintf(
			'EditLayersAction::show - user=%s, id=%d, registered=%s, request=%s',
			$user->getName(),
			$user->getId(),
			$user->isRegistered() ? 'yes' : 'no',
			$request->getRequestURL()
		) );

		// Check permission using PermissionManager (same pattern as SpecialEditSlide)
		$services = \MediaWiki\MediaWikiServices::getInstance();
		$permissionManager = $services->getPermissionManager();
		$hasPermission = $permissionManager->userHasRight( $user, 'editlayers' );

		$logger->debug( sprintf(
			'EditLayersAction::show - hasPermission=%s',
			$hasPermission ? 'yes' : 'no'
		) );

		if ( !$hasPermission ) {
			throw new \PermissionsError( 'editlayers' );
		}

		if ( !$title || !$title->inNamespace( NS_FILE ) ) {
			$out->showErrorPage( 'error', 'layers-not-file-page' );
			return;
		}
		if ( !$this->getAuthority()->authorizeRead( 'read', $title ) ) {
			$out->showErrorPage( 'error', 'layers-file-not-found' );
			return;
		}

		$repoGroup = \MediaWiki\MediaWikiServices::getInstance()->getRepoGroup();
		$file = $repoGroup->findFile( $title, [ 'latest' => true ] );
		if ( !$file || !$file->exists() ) {
			$out->showErrorPage( 'error', 'layers-file-not-found' );
			return;
		}
		// An editor link from cached media markup must open the upload that the
		// reader saw. Direct File-page entry points can still omit this witness.
		$sourceWitness = $request->getVal( 'sourcewitness' );
		if ( $sourceWitness !== null ) {
			$current = $repoGroup->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
			try {
				$actual = $current instanceof File ? LegacyRowSelection::sourceWitness( $current ) : null;
				$admitted = $actual !== null && hash_equals( $actual, $sourceWitness ) &&
					LegacyRowSelection::isCurrentFile( $title, $current->getSha1(),
						ForeignFileHelper::clampPage( $current, $request->getInt( 'page', 1 ) ), $this->getAuthority(), $current );
			} catch ( \Throwable $e ) {
				$admitted = false;
			}
			if ( !$admitted ) {
				$out->showErrorPage( 'error', 'layers-revision-unavailable' );
				return;
			}
			$file = $current;
		}

		// Get optional layer set name from URL (deep linking support)
		// Accepts: ?setname=anatomy, ?layerset=anatomy, or &layers=anatomy
		$initialSetName = $request->getText( 'setname', '' );
		if ( $initialSetName === '' ) {
			$initialSetName = $request->getText( 'layerset', '' );
		}
		if ( $initialSetName === '' ) {
			$initialSetName = $request->getText( 'layers', '' );
		}
		// Sanitize: must pass the same validation as the API
		if ( $initialSetName !== '' && !SetNameSanitizer::isValid( $initialSetName ) ) {
			$initialSetName = '';
		}
		$explicitRow = null;
		$explicitId = $request->getVal( 'layersetid' );
		if ( $explicitId !== null ) {
			$file = $repoGroup->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
			$explicitRow = LegacyRowSelection::forRenderedFile( $services->getService( 'LayersDatabase' ),
				$file, 'id:' . $explicitId, $request->getInt( 'page', 1 ), $this->getAuthority() );
			if ( !$explicitRow || !SetNameSanitizer::isCanonical( (string)$explicitRow['name'] ) ) {
				$out->showErrorPage( 'error', 'layers-revision-unavailable' );
				return;
			}
			$initialSetName = (string)$explicitRow['name'];
		}
		$sourceIdentity = $file instanceof File ? $this->readableSourceIdentity( $file ) : null;
		if ( $sourceIdentity === null ) {
			$out->showErrorPage( 'error', $sourceWitness === null && $explicitId === null ?
				'layers-file-not-found' : 'layers-revision-unavailable' );
			return;
		}

		if ( MigrationState::isCompleteNow() ) {
			// Shared sets are read-only now; the file's layer sets belong to its File: page.
			$page = PageOwnedBindingOptions::sourcePage( [ 'page=' . $request->getText( 'page', '1' ) ],
				static fn ( string $option ) => substr( $option, strlen( 'page=' ) ) );
			if ( $file->getMimeType() !== 'application/pdf' ) {
				$page = 1;
			} elseif ( $file->isMultipage() && $file->pageCount() > 0 ) {
				$page = min( $page, $file->pageCount() );
			}
			$this->showFilePageDrawings( $file->getName(), $initialSetName, $page, $explicitRow ? $file : null );
			return;
		}

		// Check if auto-create is requested (for layerslink=editor to non-existent sets)
		// Auto-create is allowed for any user with editlayers permission (already checked above)
		$autoCreate = $explicitRow === null && $request->getBool( 'autocreate' );

		// Get return URL for editor-return mode
		$returnTo = $request->getText( 'returnto', '' );
		$returnToUrl = null;
		if ( $returnTo !== '' ) {
			// Validate returnto is a valid local title to prevent open redirects.
			// Title::newFromText + isValid + getLocalURL already guarantees a local URL;
			// no namespace allowlist needed — any valid wiki page is a safe destination.
			$returnTitle = \MediaWiki\Title\Title::newFromText( $returnTo );
			if ( $returnTitle && $returnTitle->isValid() ) {
				$returnToUrl = $returnTitle->getLocalURL();
			}
		}

		// Check if editor is in modal mode
		$isModalMode = $request->getBool( 'modal' );

		// In modal mode the editor is loaded in a same-origin iframe, so MediaWiki's
		// default X-Frame-Options: DENY has to be relaxed. Cross-origin framing stays
		// blocked by both X-Frame-Options and CSP frame-ancestors.
		if ( $isModalMode ) {
			FramingHeaders::allowSameOriginFraming( $out, $request->response() );
		}

		// Determine page context for multi-page files (PDF). Images are page 1.
		$pageCount = ForeignFileHelper::getPageCount( $file );
		$page = ForeignFileHelper::clampPage( $file, $request->getInt( 'page', 1 ) );

		// Init config via JS config vars; module will bootstrap itself.
		// For multi-page files, request the rasterized thumbnail of the
		// specific page; Special:Redirect/file cannot target a page, so use
		// a direct page-aware transform instead.
		if ( $pageCount > 1 ) {
			$fileUrl = $this->getPageThumbnailUrl( $file, $page );
			if ( $fileUrl === '' ) {
				$fileUrl = $this->getPublicImageUrl( $file );
			}
		} else {
			$fileUrl = $this->getPublicImageUrl( $file );
		}
		$isForeign = ForeignFileHelper::isForeignFile( $file );
		$currentWitness = LegacyRowSelection::sourceWitness( $file );
		$baseWidth = (int)$file->getWidth( $page );
		$baseHeight = (int)$file->getHeight( $page );
		// Rendition generation can run hooks. Do not expose the prepared editor
		// if either title or the selected upload changed visibility or identity.
		if ( $this->readableSourceIdentity( $file ) !== $sourceIdentity ) {
			$out->showErrorPage( 'error', $sourceWitness === null && $explicitId === null ?
				'layers-file-not-found' : 'layers-revision-unavailable' );
			return;
		}

		$out->setPageTitle( wfMessage( 'layers-editor-title' )->text() . ': ' . $sourceIdentity['name'] );
		$out->addModules( 'ext.layers.editor' );

		// Log URL generation for troubleshooting foreign file issues
		$logger = \MediaWiki\Logger\LoggerFactory::getInstance( 'Layers' );
		$logger->debug( sprintf(
			'EditLayersAction: file=%s, class=%s, isForeign=%s, url=%s',
			$file->getName(),
			get_class( $file ),
			$isForeign ? 'yes' : 'no',
			$fileUrl
		) );

		$config = \MediaWiki\MediaWikiServices::getInstance()->getMainConfig();
		$out->addJsConfigVars( [
			'wgLayersEditorInit' => [
				'filename' => $sourceIdentity['name'],
				'sourceSha1' => $sourceIdentity['sha1'],
				'sourceWitness' => $currentWitness,
				'imageUrl' => $fileUrl,
				// Foreign file flag for client-side handling
				'debug_isForeign' => $isForeign,
				'initialSetName' => $initialSetName !== '' ? $initialSetName : null,
				'autoCreate' => $autoCreate,
				'returnToUrl' => $returnToUrl,
				'isModalMode' => $isModalMode,
				// Multi-page (PDF) context
				'page' => $page,
				'pageCount' => $pageCount,
				// Native page dimensions define the canonical base coordinate
				// space so layers are drawn/reloaded consistently regardless of
				// the rasterized background thumbnail's pixel size.
				'baseWidth' => $baseWidth,
				'baseHeight' => $baseHeight,
			],
			'wgLayersReturnToUrl' => $returnToUrl,
			'wgLayersIsModalMode' => $isModalMode,
			'wgLayersCurrentImageUrl' => $fileUrl,
			'wgLayersImageBaseUrl' => $this->getImageBaseUrl(),
			'wgLayersMaxImageBytes' => $config->get( 'LayersMaxImageBytes' ),
			'wgLayersMaxNamedSets' => $config->get( 'LayersMaxNamedSets' ),
			'wgLayersMaxRevisionsPerSet' => $config->get( 'LayersMaxRevisionsPerSet' ),
			'wgLayersDefaultSetName' => $config->get( 'LayersDefaultSetName' ),
		] );

		// NOTE: We do NOT set a custom CSP header for foreign files.
		// The image URL for foreign files is already a local proxy (Special:Redirect/file),
		// so no img-src exception is needed. Setting script-src 'self' was breaking
		// ResourceLoader module loading. See GitHub issue #52.

		// Add basic HTML content to ensure page has content
		$out->addHTML( '<div id="layers-editor-container"></div>' );

		// The editor will auto-initialize using the LayersEditor.js bootstrap code
		// No inline scripts needed - CSP compliance is maintained
	}

	/**
	 * Admit the actual resolved File title as well as the requested File page.
	 * Redirects remain valid only while both titles and the current upload are readable.
	 *
	 * @return array|null Internal identity of the authorized, current native upload
	 */
	private function readableSourceIdentity( File $file ): ?array {
		try {
			$services = \MediaWiki\MediaWikiServices::getInstance();
			$requested = $this->getTitle();
			$title = $services->getTitleFactory()->makeTitleSafe( NS_FILE, $file->getName() );
			$authority = $this->getAuthority();
			if ( !$title || !$authority->authorizeRead( 'read', $requested ) ||
				( !$title->equals( $requested ) && !$authority->authorizeRead( 'read', $title ) ) ||
				!$file->exists() || !$file->isVisible() || $file->isDeleted( File::DELETED_FILE ) ) {
				return null;
			}
			$current = $services->getRepoGroup()->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
			$identity = [ 'name' => $file->getName(), 'repo' => $file->getRepo(),
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1() ];
			if ( !$current instanceof File || !$current->exists() || !$current->isVisible() ||
				$current->isDeleted( File::DELETED_FILE ) || $current->getName() !== $title->getDBkey() ||
				$identity !== [ 'name' => $current->getName(), 'repo' => $current->getRepo(),
					'timestamp' => $current->getTimestamp(), 'sha1' => $current->getSha1() ] ) {
				return null;
			}
			return $identity;
		} catch ( \Throwable $e ) {
			return null;
		}
	}

	/**
	 * Resolve a best-effort public URL for the image, with a robust fallback for private repos.
	 *
	 * For foreign files (InstantCommons, etc.), we prefer the local Special:Redirect/file
	 * proxy to avoid CORS issues when loading images into the canvas editor.
	 *
	 * For TIFF and other non-web-native formats, we request a thumbnail instead of
	 * the original file since browsers cannot render TIFF directly.
	 *
	 * @param mixed $file
	 * @return string
	 */
	private function getPublicImageUrl( $file ): string {
		$isForeign = ForeignFileHelper::isForeignFile( $file );
		$filename = method_exists( $file, 'getName' ) ? $file->getName() : '';
		$needsThumbnail = $this->isNonWebFormat( $filename );

		// For foreign files OR non-web formats (TIFF, etc.), use redirect with optional width
		if ( $isForeign || $needsThumbnail ) {
			$redirectUrl = $this->getLocalRedirectUrl( $file, $needsThumbnail );
			if ( $redirectUrl !== '' ) {
				return $redirectUrl;
			}
		}

		// For local files, try direct URL first (fastest)
		try {
			if ( method_exists( $file, 'getFullUrl' ) ) {
				$direct = $file->getFullUrl();
				if ( is_string( $direct ) && $direct !== '' ) {
					return $direct;
				}
			}
		} catch ( \Throwable $e ) {
			// ignore and try fallback
		}

		// Fallback via Special:Redirect/file (still needs thumbnail for TIFF)
		$redirectUrl = $this->getLocalRedirectUrl( $file, $needsThumbnail );
		if ( $redirectUrl !== '' ) {
			return $redirectUrl;
		}

		return method_exists( $file, 'getUrl' ) ? (string)$file->getUrl() : '';
	}

	/**
	 * Get a local redirect URL for a file via Special:Redirect/file
	 *
	 * For TIFF and other non-web-native formats, we add a width parameter
	 * to request a thumbnail that browsers can actually render.
	 *
	 * @param mixed $file File object
	 * @param bool $needsThumbnail Whether to request a thumbnail (for TIFF, etc.)
	 * @return string Local redirect URL or empty string if unavailable
	 */
	private function getLocalRedirectUrl( $file, bool $needsThumbnail = false ): string {
		try {
			// Use the file's name directly (without namespace prefix)
			// Special:Redirect/file expects just the filename, not File:Filename
			$filename = method_exists( $file, 'getName' ) ? $file->getName() : null;
			if ( $filename ) {
				$param = 'file/' . $filename;
					$spTitle = SpecialPage::getTitleFor( 'Redirect', $param );
				if ( $spTitle ) {
					// For TIFF and other non-web formats, request a large thumbnail
					// MediaWiki will generate a PNG/JPEG that browsers can render
					if ( $needsThumbnail ) {
						$url = $spTitle->getLocalURL( [ 'width' => 2048 ] );
					} else {
						$url = $spTitle->getLocalURL();
					}
					// Log redirect URL for troubleshooting
					$logger = \MediaWiki\Logger\LoggerFactory::getInstance( 'Layers' );
					$logger->debug( sprintf(
						'getLocalRedirectUrl: filename=%s, needsThumbnail=%s, url=%s',
						$filename,
						$needsThumbnail ? 'yes' : 'no',
						$url
					) );
					return $url;
				}
			}
		} catch ( \Throwable $e ) {
			// Return empty string on failure
		}
		return '';
	}

	/**
	 * Check if a filename has a non-web-native format extension
	 *
	 * Non-web formats (TIFF, PSD, XCF, etc.) cannot be rendered directly
	 * by browsers and need to be converted to a thumbnail first.
	 *
	 * @param string $filename The filename to check
	 * @return bool True if the file has a non-web-native extension
	 */
	private function isNonWebFormat( string $filename ): bool {
		$nonWebFormats = [ 'tif', 'tiff', 'xcf', 'psd', 'ai', 'eps', 'pdf' ];
		$ext = strtolower( pathinfo( $filename, PATHINFO_EXTENSION ) );
		return in_array( $ext, $nonWebFormats, true );
	}

	/**
	 * Get a page-specific rasterized thumbnail URL for a multi-page file (PDF).
	 *
	 * Special:Redirect/file cannot target a specific page, so we transform the
	 * file directly with the page parameter. Requires a multipage-capable media
	 * handler (e.g. PdfHandler). Returns an empty string on failure so callers
	 * can fall back to the default single-page URL.
	 *
	 * @param mixed $file File object
	 * @param int $page 1-based page number
	 * @return string Thumbnail URL, or empty string if unavailable
	 */
	private function getPageThumbnailUrl( $file, int $page ): string {
		try {
			if ( !method_exists( $file, 'transform' ) ) {
				return '';
			}
			$thumb = $file->transform( [ 'width' => 2048, 'page' => $page ] );
			if ( $thumb && method_exists( $thumb, 'getUrl' ) ) {
				$url = $thumb->getUrl();
				if ( is_string( $url ) && $url !== '' ) {
					$logger = \MediaWiki\Logger\LoggerFactory::getInstance( 'Layers' );
					$logger->debug( sprintf(
						'getPageThumbnailUrl: file=%s, page=%d, url=%s',
						method_exists( $file, 'getName' ) ? $file->getName() : '',
						$page,
						$url
					) );
					return $url;
				}
			}
		} catch ( \Throwable $e ) {
			// Fall through to empty string; caller falls back to default URL
		}
		return '';
	}

	/**
	 * Get the base URL for image access
	 *
	 * @return string
	 */
	private function getImageBaseUrl(): string {
		return $this->getContext()->getConfig()->get( 'UploadPath' ) . '/';
	}

	/**
	 * After the migration: open the File page's exact requested layer-set page, or list its entries.
	 * @param string $fileName
	 * @param string $setName Requested set, '' for none
	 * @param int $page Requested PDF page
	 */
	private function showFilePageDrawings( string $fileName, string $setName, int $page,
		?File $exactFile = null
	): void {
		$out = $this->getOutput();
		$title = $this->getTitle();
		[ $revisionId, $drawings ] = FilePageDrawings::current( $title, $this->getAuthority() );
		$drawing = $drawings ? FilePageDrawings::select( $title, $revisionId, $this->getAuthority(),
			$setName, $page ) : null;
		if ( $exactFile !== null ) {
			// A migrated named layer set might belong to an older upload with the
			// same file title and label. Preserve the exact current-ID destination.
			if ( !$drawing ) {
				$out->showErrorPage( 'error', 'layers-revision-unavailable' );
				return;
			}
			$services = \MediaWiki\MediaWikiServices::getInstance();
			try {
				$content = ( new PageHistoryAccess( $services->getRevisionLookup() ) )->read(
					$title, $revisionId, $this->getAuthority() );
				$surfaces = array_column( json_decode( $content->getText(), true )['surfaces'], null, 'id' );
				$pin = $surfaces[$drawing['id']]['source'] ?? null;
				if ( !$pin || $pin['sha1'] !== $exactFile->getSha1() ||
					$pin['timestamp'] !== $exactFile->getTimestamp() || $pin['page'] !== $page ) {
					throw new \DomainException();
				}
			} catch ( \DomainException $e ) {
				$out->showErrorPage( 'error', 'layers-revision-unavailable' );
				return;
			}
			$out->redirect( SpecialPage::getTitleFor( 'EditLayersPage' )->getLocalURL( [
				'owner' => $title->getPrefixedDBkey(), 'revid' => $revisionId, 'surface' => $drawing['id'] ] ) );
			return;
		}
		if ( $drawing !== null ) {
			$out->redirect( FilePageDrawings::editUrl( $title, $drawing['id'] ) );
			return;
		}
		$out->setPageTitle( $this->msg( 'layers-editor-title' )->text() . ': ' . $fileName );
		$out->addWikiMsg( 'layers-shared-sets-migrated' );
		if ( !$drawings ) {
			$out->addWikiMsg( 'layers-filepage-no-drawings', $fileName );
			return;
		}
		$items = '';
		foreach ( $drawings as $item ) {
			$items .= Html::rawElement( 'li', [], Html::element( 'a',
				[ 'href' => FilePageDrawings::editUrl( $title, $item['id'] ) ], (string)$item['label'] ) );
		}
		$out->addHTML( Html::rawElement( 'ul', [ 'class' => 'layers-filepage-drawings' ], $items ) );
	}
}
