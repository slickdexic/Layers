<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use DomainException;
use InvalidArgumentException;
use MediaWiki\Extension\Layers\Hooks\BoundFileHooks;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersParamExtractor;
use MediaWiki\Extension\Layers\Hooks\Processors\ThumbnailProcessor;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\LegacySourceCapture;
use MediaWiki\Extension\Layers\Revision\PageOwnedBinding;
use MediaWiki\Extension\Layers\Revision\PageOwnedBindingOptions;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputFlags;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\DOM\Element;

/** Apply the existing native reader policies to one verified media occurrence. */
final class MediaDecoration {

	private readonly ThumbnailProcessor $thumbnail;
	private ?array $savedSurfaces = null;
	private ?SourceVersionResolver $sources = null;
	private array $archivePins = [];
	private ?MediaCreationCandidates $creationCandidates = null;
	private ?TemplateMediaCreationCandidates $templateCreationCandidates = null;

	public function __construct(
		private readonly Title $owner,
		private readonly ?RevisionRecord $revision,
		private readonly ParserOutput $output,
		private readonly bool $migrated,
		private readonly bool $preview = false
	) {
		$this->thumbnail = new ThumbnailProcessor( new LayersParamExtractor() );
	}

	public function decorate( Element $container, File $file, MediaOptions $options, bool $gallery,
		bool $onlyOccurrence, array &$image, ?array &$link, bool $verifiedExpandedCaption = false
	): void {
		$selection = $gallery ? GallerySelection::select( $options->selection, $this->migrated, $this->owner ) :
			$options->selection;
		if ( SetNameResolver::isHideIntent( $selection ) ||
			( $selection === null && !$options->hasBinding && ( !$gallery || $this->owner->inNamespace( NS_FILE ) ) )
		) {
			return;
		}
		$page = 1;
		if ( $options->requestedPage > 1 ) {
			$count = $file->pageCount();
			if ( $file->getMimeType() === 'application/pdf' &&
				( !is_int( $count ) || $count < $options->requestedPage ) ) {
				// Core may emit a deferred local image even when the authored page cannot
				// exist in this upload. Core can clamp the native rendition to the last current page.
				// Only the independently authorized archive reader may replace that preview.
				if ( is_int( $count ) && $count > 0 &&
					MediaSourceLookup::hasLocalRendition(
						$file, $image['src'] ?? null, $image['width'] ?? null, $count ) ) {
					$this->decoratePdfPreview( $file, $options, $gallery, $image );
				}
				return;
			}
			if ( is_int( $count ) && $count > 1 ) {
				$page = min( $count, $options->requestedPage );
			}
		}
		if ( $options->hasBinding || ( !LegacyRowSelection::isExplicit( $selection ) &&
			( $this->migrated || ( $selection !== null && preg_match( '/\A[0-9]+:/', $selection ) ) ) )
		) {
			if ( $onlyOccurrence && $this->decorateBinding( $file, $page, $selection, $options, $image ) ) {
				return;
			}
			if ( MediaSourceLookup::hasLocalRendition(
				$file, $image['src'] ?? null, $image['width'] ?? null, $page ) ) {
				if ( !$onlyOccurrence && LegacySourceCapture::supportsMime( $file ) &&
					$this->decorateBinding( $file, $page, $selection, $options, $image, false, true ) ) {
					return;
				}
				if ( $this->decorateBinding( $file, $page, $selection, $options, $image, true ) ) {
					return;
				}
				if ( !$gallery && $file instanceof LocalFile ) {
					$this->decorateCreation( $container, $file, $page, $selection, $options, $image, !$onlyOccurrence,
						$verifiedExpandedCaption );
				}
			}
			return;
		}
		if ( $selection === null ) {
			return;
		}
		$explicit = LegacyRowSelection::isExplicit( $selection );
		$privateSource = ( $explicit ? LegacyRowSelection::id( $selection ) !== null : !$onlyOccurrence ) &&
			LegacySourceCapture::supportsMime( $file ) &&
			MediaSourceLookup::hasLocalRendition( $file, $image['src'] ?? null, $image['width'] ?? null, $page );
		if ( $privateSource || $onlyOccurrence ) {
			if ( $privateSource ) {
				// Exact IDs read their retained upload. A named repeat privately replaces
				// ambiguous native pixels with the same current upload as its admitted row.
				$image['data-layers-private-source'] = '1';
				if ( !$explicit && $options->noEdit ) {
					$image['data-layers-noedit'] = '1';
				}
			}
			$this->decorateLegacy( $file, $page, $selection, $options, $gallery, $image, $link );
			if ( !isset( $image['data-layers-intent'] ) ) {
				unset( $image['data-layers-private-source'], $image['data-layers-noedit'] );
			}
		}
	}

	/** First Save requires a proven saved occurrence with no saved set. */
	private function decorateCreation( Element $container, LocalFile $file, int $page, ?string $selection,
		MediaOptions $options, array &$image, bool $exactSource, bool $verifiedExpandedCaption
	): void {
		if ( !$this->migrated || $this->preview || !$this->revision || $options->hasBinding ||
			$selection === null || LegacyRowSelection::isExplicit( $selection ) ||
			( $file->getMimeType() !== 'application/pdf' && $options->requestedPage !== 1 ) ) {
			return;
		}
		$this->creationCandidates ??= new MediaCreationCandidates( $this->revision );
		$candidate = $this->creationCandidates->match( $container, $file, $options );
		if ( $candidate === null ) {
			$this->templateCreationCandidates ??= new TemplateMediaCreationCandidates( $this->owner, $this->revision );
			$candidate = $this->templateCreationCandidates->match( $container, $file, $options, $page,
				$verifiedExpandedCaption );
			$exactSource = true;
			if ( $candidate === null ) {
				return;
			}
		}
		try {
			$selectors = 0;
			foreach ( $candidate['options'] as $option ) {
				$key = strtolower( trim( explode( '=', $option, 2 )[0] ) );
				if ( in_array( $key, [ 'layersbinding', 'layer', 'layersetid' ], true ) ) {
					return;
				}
				if ( in_array( $key, [ 'layerset', 'layers' ], true ) ) {
					$selectors++;
				}
			}
			if ( $selectors !== 1 || PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
				return;
			}
			$named = PageOwnedBindingOptions::named( $candidate['options'], 'file', $candidate['target'],
				$this->revision->getPageId() );
			if ( $named === null || $named['pageId'] !== $this->revision->getPageId() ) {
				return;
			}
			$surfaces = $this->savedSurfaces ??= BoundSlideHooks::pageDrawingsForRevision( $this->revision );
			// A bare name that could name a numbered saved set cannot become a new set merely
			// because the native renderer did not admit that existing set's source.
			if ( PageOwnedBinding::parseNamed( $selection ) === null ) {
				$key = DrawingName::key( $named['name'] );
				foreach ( $surfaces as $surface ) {
					if ( ( $surface['source']['fileTitle'] ?? null ) === $candidate['target'] &&
						preg_match( '/\A(.+) [0-9]+\z/', $surface['label'], $numbered ) &&
						DrawingName::key( $numbered[1] ) === $key ) {
						return;
					}
				}
			}
			$bound = CreationOverlayControls::missingForRevision( $this->owner, $this->revision, $this->output,
				$named, $candidate, $file, $page, $exactSource );
			if ( $bound !== false ) {
				BoundFileHooks::markImage( $image, $bound );
				if ( $exactSource ) {
					// Native thumbnail location is never evidence of the rendered upload version.
					$image['data-layers-exact-creation'] = '1';
				}
			}
		} catch ( DomainException | InvalidArgumentException $e ) {
			return;
		}
	}

	/** Offer private recovery while preserving the native media, link and caption. */
	public function decoratePdfPreview( File $file, MediaOptions $options, bool $gallery, array &$image ): void {
		$selection = $options->selection;
		if ( $file->getRepo() !== MediaWikiServices::getInstance()->getRepoGroup()->getLocalRepo() ||
			( $selection === null && !$options->hasBinding ) || SetNameResolver::isHideIntent( $selection )
		) {
			return;
		}
		if ( !$options->hasBinding && LegacyRowSelection::isExplicit( $selection ) ) {
			if ( LegacyRowSelection::id( $selection ) === null ) {
				return;
			}
			$image['data-layers-private-source'] = '1';
			if ( $options->noEdit ) {
				$image['data-layers-noedit'] = '1';
			}
			$noLink = null;
			$this->decorateLegacy( $file, $options->requestedPage, $selection, $options, $gallery, $image, $noLink );
		} elseif ( !( $options->hasBinding || $this->migrated ||
			( $selection !== null && preg_match( '/\A[0-9]+:/', $selection ) ) ) ||
			!$this->decorateBinding( $file, $options->requestedPage, $selection, $options, $image,
				archive: true, exactSource: true, missingPreview: true )
		) {
			return;
		}
		$image['data-layers-pdf-preview'] = '1';
		$this->output->addModules( [ 'ext.layers.history.pdfPreview' ] );
	}

	private function decorateBinding( File $file, int $page, ?string $selection, MediaOptions $options,
		array &$image, bool $archive = false, bool $exactSource = false, bool $missingPreview = false
	): bool {
		$this->output->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$local = MediaWikiServices::getInstance()->getRepoGroup()->getLocalRepo();
		$pdf = $file->getMimeType() === 'application/pdf';
		if ( !$this->revision || $file->getRepo() !== $local || ( $pdf && $options->requestedPage !== $page ) ) {
			return false;
		}
		try {
			$surfaces = $this->savedSurfaces ??= BoundSlideHooks::pageDrawingsForRevision( $this->revision );
			if ( $options->hasBinding ) {
				$identity = PageOwnedBindingOptions::extract( $options->all );
				if ( $identity === null || $identity['pageId'] !== $this->revision->getPageId() ) {
					return false;
				}
				$matches = array_values( array_filter( $surfaces,
					static fn ( array $surface ): bool => $surface['id'] === $identity['surfaceId'] ) );
				if ( count( $matches ) !== 1 || ( $pdf && ( $matches[0]['source']['page'] ?? null ) !== $page ) ||
					!$this->matchesPin( $file, $matches[0], $pdf, $archive ) ) {
					return false;
				}
				$bound = BoundFileHooks::resolveForRevision( $this->owner, $this->revision, $this->output,
					'v1:' . $identity['pageId'] . ':' . $identity['surfaceId'] );
			} else {
				$value = $this->ownedSelection( $file, $selection, $options, $surfaces );
				$named = $value === null ? null : PageOwnedBinding::parseNamed( $value );
				if ( $named === null || $named['pageId'] !== $this->revision->getPageId() ||
					!$this->hasNamedPin( $file, $surfaces, $named['name'], $pdf,
						$archive ? $page : null, $missingPreview )
				) {
					return false;
				}
				$fileTitle = 'File:' . $file->getName();
				if ( $missingPreview &&
					PageOwnedBinding::resolveNamed( $named, $surfaces, 'file', $fileTitle, $page ) === null
				) {
					$empty = BoundSlideHooks::emptyPdfPageForRevision( $this->revision, $this->output,
						$named, $fileTitle, $page );
					// Core may clamp an invalid page for a regular thumbnail. A missing-preview
					// recovery must preserve the page that the author requested.
					if ( $empty === null || $empty['pdfPage'] !== $page ) {
						return false;
					}
					$bound = BoundFileHooks::resolveForRevision( $this->owner, $this->revision, $this->output,
						'v1:' . $empty['pageId'] . ':' . $empty['surfaceId'] );
					if ( $bound !== false ) {
						$bound['pdfPage'] = $page;
					}
				} else {
					$bound = BoundFileHooks::resolveNamedForRevision( $this->owner, $this->revision, $this->output,
						$value, $file->getName(), $page, $options->requestedPage );
				}
			}
		} catch ( DomainException | InvalidArgumentException $e ) {
			return false;
		}
		if ( $bound === false || ( ( $archive || $exactSource ) && !$missingPreview && isset( $bound['pdfPage'] ) ) ) {
			return false;
		}
		$bound['noEdit'] = $this->preview || $options->noEdit;
		BoundFileHooks::markImage( $image, $bound );
		if ( $archive ) {
			$image['data-layers-archive-source'] = '1';
		}
		if ( $exactSource ) {
			$image['data-layers-exact-binding'] = '1';
		}
		return true;
	}

	private function matchesPin( File $file, array $surface, bool $pdf, bool $archive ): bool {
		$source = $surface['source'] ?? [];
		if ( ( $surface['kind'] ?? null ) !== ( $pdf ? 'pdf' : 'image' ) ||
			( $source['fileTitle'] ?? null ) !== 'File:' . $file->getName() ||
			( $source['repository'] ?? null ) !== 'local' ||
			( $pdf && ( !is_int( $source['page'] ?? null ) || $source['page'] < 1 ) ) ) {
			return false;
		}
		if ( !$archive ) {
			return ( $source['timestamp'] ?? null ) === $file->getTimestamp() &&
				( $source['sha1'] ?? null ) === $file->getSha1();
		}
		$timestamp = $source['timestamp'] ?? null;
		$sha1 = $source['sha1'] ?? null;
		if ( !is_string( $timestamp ) || !preg_match( '/^[0-9]{14}$/D', $timestamp ) ||
			!is_string( $sha1 ) || !preg_match( '/^[0-9a-z]{31}$/D', $sha1 ) ) {
			return false;
		}
		$services = MediaWikiServices::getInstance();
		$this->sources ??= new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
			$services->getTitleFactory() );
		$key = json_encode( [ $surface['kind'], $source ], JSON_THROW_ON_ERROR );
		$visible = $this->archivePins[$key] ??= $this->sources->hasVisiblePin( $surface, null, true );
		if ( !$visible && $pdf && $timestamp !== $file->getTimestamp() ) {
			// A restored archive can become readable without a new owner revision.
			BoundSlideHooks::markUnavailablePdfPin( $this->output );
		}
		return $visible;
	}

	private function hasNamedPin( File $file, array $surfaces, string $name, bool $pdf, ?int $archivePage,
		bool $allowEmpty = false
	): bool {
		$fileTitle = 'File:' . $file->getName();
		$key = DrawingName::key( $name );
		$matches = array_filter( $surfaces, static fn ( array $surface ): bool =>
			( $surface['source']['fileTitle'] ?? null ) === $fileTitle &&
			DrawingName::key( $surface['label'] ) === $key );
		if ( !$matches || ( !$pdf && count( $matches ) !== 1 ) ) {
			return false;
		}
		if ( $pdf && $archivePage !== null && !$allowEmpty ) {
			$pages = array_column( array_column( $matches, 'source' ), 'page' );
			if ( !in_array( $archivePage, $pages, true ) ) {
				return false;
			}
		}
		// An empty-page preview can use a saved anchor only after every possible
		// member is proven to use the same exact rendered upload.
		foreach ( $matches as $surface ) {
			if ( !$this->matchesPin( $file, $surface, $pdf, $archivePage !== null ) ) {
				return false;
			}
		}
		return true;
	}

	private function ownedSelection( File $file, ?string $selection, MediaOptions $options, array $surfaces ): ?string {
		if ( $selection !== null && PageOwnedBinding::parseNamed( $selection ) !== null ) {
			return $selection;
		}
		$pageId = $this->revision?->getPageId();
		if ( !$this->migrated || !$pageId ) {
			return null;
		}
		$fileTitle = 'File:' . $file->getName();
		if ( $selection === null || ( SetNameResolver::isShowIntent( $selection ) &&
			strtolower( $selection ) !== 'on' ) ) {
			$name = PageOwnedBinding::onlyFileSetName( $surfaces, $fileTitle );
		} else {
			if ( strtolower( $selection ) === 'on' ) {
				// Match native refusal for a Default request combined with another selector.
				$named = PageOwnedBindingOptions::named( $options->all, 'file', $fileTitle, $pageId );
				if ( $named === null || $named['pageId'] !== $pageId || $named['name'] !== 'Default' ) {
					return null;
				}
			}
			$name = PageOwnedBinding::fileSetName( $surfaces, $fileTitle,
				strtolower( $selection ) === 'on' ? 'Default' : (string)preg_replace( '/^name:/', '', $selection ) );
		}
		return $name === null || $name === '' ? null : $pageId . ':' . $name;
	}

	private function decorateLegacy( File $file, int $page, string $selection, MediaOptions $options, bool $gallery,
		array &$image, ?array &$link
	): void {
		$anchor = $link ?? [];
		$this->thumbnail->decorateNative( $file, $page, $image, $anchor, $selection,
			$link === null ? null : $options->linkType, $this->owner, $gallery );
		if ( $link !== null ) {
			$link = $anchor;
		}
		if ( !isset( $image['data-layers-intent'] ) ) {
			return;
		}
		if ( LegacyRowSelection::isExplicit( $selection ) && !isset( $image['data-layers-private-source'] ) ) {
			$this->output->updateCacheExpiry( 0 );
		}
		if ( !$gallery || GallerySelection::activatesViewer( $options->selection ) ) {
			$this->output->addModules( [ 'ext.layers' ] );
			$this->output->appendJsConfigVar( 'wgLayersViewerSources', $gallery ? 'gallery' : 'embed' );
			if ( $gallery ) {
				$image['data-layers-gallery'] = '1';
			}
		}
		if ( $gallery ) {
			GallerySelection::note( $this->output, $file->getName(), $selection,
				$this->thumbnail->lastSavedSetName() !== null );
			return;
		}
		$this->output->setUnsortedPageProperty( 'layers-present', '1' );
		$scope = MediaWikiServices::getInstance()->getService( 'LayersPageOwnedPilot' )->getScope();
		$enrolled = $this->revision ? $scope->includesRevision( $this->owner, $this->revision ) :
			$scope->isEnrolled( $this->owner );
		if ( $enrolled ) {
			$this->output->setExtensionData( BoundSlideHooks::ADOPTABLE_KEY, true );
		}
		if ( !LegacyRowSelection::isExplicit( $selection ) ) {
			$public = (string)preg_replace( '/^name:/', '', $selection );
			ShownLayerSets::noteOutput( $this->output, ShownLayerSets::FILE, $file->getName(),
				SetNameResolver::isSpecificName( $public ) ? $public : '' );
		}
	}
}
