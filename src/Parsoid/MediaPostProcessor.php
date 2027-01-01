<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Hooks\PageFormsPreview;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\ExpandedFileOptions;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\Parsoid\Config\PageConfig;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Config\PageConfig as ParsoidPageConfig;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\MediaStructure;
use Wikimedia\Parsoid\DOM\DocumentFragment;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMProcessor;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\ParsoidExtensionAPI;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Parsoid\Html2Wt\WTSUtils;

/** Apply Layers readers to the actual media DOM from MediaWiki 1.47 Parsoid. */
final class MediaPostProcessor extends DOMProcessor {

	public const CACHE_KEY = 'layers-parsoid-media-v16';

	/** @inheritDoc */
	public function wtPostprocess( ParsoidExtensionAPI $extApi, $root, array $options ): void {
		if ( version_compare( MW_VERSION, '1.47.0', '<' ) ) {
			return;
		}
		$output = $extApi->getMetadata();
		if ( !$output instanceof ParserOutput ) {
			return;
		}
		$output->setExtensionData( self::CACHE_KEY, true );
		$output->setExtensionData( 'layers-exact-row-reference-version', 2 );
		$output->setExtensionData( 'layers-viewer-module-version', 1 );
		$output->recordOption( MigrationState::PARSER_OPTION );
		$page = $extApi->getPageConfig();
		$owner = Title::newFromLinkTarget( $page->getLinkTarget() );
		$isPreview = $page instanceof PageConfig && $page->getParserOptions()->getIsPreview();
		// Parser functions may supply preview bindings even where the page has no media.
		$pendingSlides = CreationOverlayControls::hasPendingNativeOutput( $output );
		$revision = $isPreview ? PageFormsPreview::nativeRevision( $page, $output, $owner ) :
			( $pendingSlides ? self::savedRevision( $page, $owner ) : null );
		$previewMain = $isPreview && $revision ? $page->getRevisionContent()->getContent( SlotRecord::MAIN ) : null;
		if ( $pendingSlides ) {
			$qualification = CreationOverlayControls::qualifyNativeOutput(
				$output, $owner, $isPreview ? null : $revision );
			self::removeUnadmittedSlides( $root, $qualification );
		}
		$source = new MediaSourceLookup( $output );
		$decoration = null;
		$captionExpansion = null;
		$revisionChecked = $isPreview || $pendingSlides;
		$galleryHints = null;
		$fragmentHints = $output->getExtensionData( NativeGalleryHints::FRAGMENT_KEY );
		if ( $fragmentHints !== null || NativeGalleryHints::hasNativeMarker( $root ) ) {
			$output->setExtensionData( NativeGalleryHints::FRAGMENT_KEY, null );
			if ( !$revisionChecked ) {
				$revision = self::savedRevision( $page, $owner );
				$revisionChecked = true;
			}
			try {
				$galleryHints = NativeGalleryHints::resolve( $extApi, $root, $owner,
					$isPreview ? null : $revision, $fragmentHints );
			} catch ( \Throwable $error ) {
				$galleryHints = NativeGalleryHints::unavailable();
				LoggerFactory::getInstance( 'Layers' )->warning( 'Native gallery hint proof unavailable.' );
			}
		}
		$site = $extApi->getSiteConfig();
		$prefixOptions = $site->getMediaPrefixParameterizedAliasMatcher();
		$isNativeOption = static function ( string $raw ) use ( $site, $prefixOptions ): bool {
			$raw = trim( $raw );
			return $site->getMagicWordForMediaOption( $raw ) !== null || (bool)$prefixOptions( $raw );
		};
		$containers = iterator_to_array( self::containers( $root ), false );
		foreach ( $containers as $container ) {
			self::observe( $source, $container );
		}
		foreach ( $containers as $container ) {
			$native = DOMDataUtils::getDataParsoidIfExists( $container )?->optList ?? null;
			if ( !is_array( $native ) ) {
				continue;
			}
			$gallery = GalleryOccurrence::fromMedia( $container );
			$media = MediaStructure::parse( $container );
			$isError = DOMUtils::hasTypeOf( $container, 'mw:Error' );
			if ( !$media?->mediaElt || ( DOMUtils::nodeName( $media->mediaElt ) !== 'img' &&
				!( $isError && $media->isRedLink() ) ) ) {
				continue;
			}
			$occurrence = MediaOptions::fromNative( $native, $gallery !== null, $isNativeOption );
			$replacement = null;
			$resolvedNative = $native;
			if ( $gallery !== null && $galleryHints !== null && !$occurrence->hasBinding &&
				( $occurrence->selection === null || ( $occurrence->selection === '' &&
					array_filter( $occurrence->all, static fn ( string $option ): bool =>
						preg_match( '/\A\s*layerset\s*=\z/iD', $option ) ) ) )
			) {
				$resource = $media->getResource();
				$fileTitle = $resource === null ? null : MediaSourceLookup::title( $resource );
				$hint = $fileTitle === null ? null :
					$galleryHints->selection( $gallery, $fileTitle->getDBkey(), $native );
				if ( $hint === false ) {
					$output->setExtensionData( NativeGalleryHints::UNRESOLVED_KEY, true );
					$output->updateCacheExpiry( 0 );
					continue;
				}
				if ( $hint !== null ) {
					NativeGalleryHints::noteConsumption( $output, $fileTitle->getDBkey(), $hint,
						$occurrence->requestedPage, true );
					$occurrence = $occurrence->withGalleryHint( $hint );
				}
			}
			if ( $gallery === null && MediaCaptionExpansion::needsRootDefaultProof( $container, $native ) ) {
				if ( !$revisionChecked ) {
					$revision = self::savedRevision( $page, $owner );
					$revisionChecked = true;
				}
				if ( !$revision || ( $isPreview && $previewMain === null ) ) {
					continue;
				}
				$source->capture();
				$captionExpansion ??= new MediaCaptionExpansion( $owner, $revision, $previewMain );
				try {
					$rootDefault = $captionExpansion->recoverRootDefault( $extApi, $container, $media, $native,
						$isNativeOption );
				} catch ( \Throwable $error ) {
					$rootDefault = null;
					LoggerFactory::getInstance( 'Layers' )->warning(
						'Native standalone default selector proof unavailable.' );
				}
				if ( $rootDefault === null ) {
					// Keep the unproved native option and its original caption metadata intact.
					continue;
				}
				$resolvedNative = $rootDefault['native'];
				$occurrence = $rootDefault['options'];
				$replacement = $rootDefault['replacement'];
			} elseif ( $gallery === null && !$isPreview &&
				MediaCaptionExpansion::needsLocalProof( $container, $native ) ) {
				if ( !$revisionChecked ) {
					$revision = self::savedRevision( $page, $owner );
					$revisionChecked = true;
				}
				if ( $revision ) {
					$source->capture();
					$captionExpansion ??= new MediaCaptionExpansion( $owner, $revision );
					try {
						$local = $captionExpansion->recoverLocal( $extApi, $container, $media, $native,
							$isNativeOption );
					} catch ( \Throwable $error ) {
						$local = null;
						LoggerFactory::getInstance( 'Layers' )->warning(
							'Native template-local caption proof unavailable.' );
					}
					if ( $local !== null ) {
						$resolvedNative = $local['native'];
						$occurrence = $local['options'];
						$replacement = $local['replacement'];
						// The native expansion does not retain the inner frame's complete dependency witness.
						$output->updateCacheExpiry( 0 );
					}
				}
			}
			if ( $gallery === null && $occurrence->selection === null && !$occurrence->hasBinding &&
				$occurrence->optionCaption === null && !$occurrence->noEdit ) {
				continue;
			}
			if ( $replacement === null && !MediaCaption::canRepair( $occurrence, $native ) ) {
				if ( !$revisionChecked ) {
					$revision = self::savedRevision( $page, $owner );
					$revisionChecked = true;
				}
				$resource = $media->getResource();
				if ( !$revision || $resource === null || ( $isPreview && $previewMain === null ) ) {
					continue;
				}
				$source->capture();
				$captionExpansion ??= new MediaCaptionExpansion( $owner, $revision, $previewMain );
				try {
					$replacement = $captionExpansion->recover( $extApi, $container, $resource, $occurrence, $native,
						$gallery );
				} catch ( \Throwable $error ) {
					LoggerFactory::getInstance( 'Layers' )->warning( 'Native displaced caption recovery unavailable.' );
				}
				if ( $replacement === null ) {
					continue;
				}
			}
			$linkElement = $media->linkElt && DOMUtils::nodeName( $media->linkElt ) === 'a' ? $media->linkElt : null;
			$link = $linkElement ? MediaAdornment::attributes( $linkElement ) : null;
			$image = MediaAdornment::attributes( $media->mediaElt );
			if ( $occurrence->optionCaption !== null ) {
				$source->capture();
			}
			MediaCaption::repair( $extApi, $media, $gallery, $occurrence, $resolvedNative, $image, $link,
				$replacement );
			$failedPreview = $isError && self::isFailedPreview( $container, $media );
			$resource = $media->getResource();
			$file = ( !$isError || $failedPreview ) && !$occurrence->hasManualThumbnail && $resource !== null ?
				$source->currentFile( $resource ) : null;
			if ( $file ) {
				$pdf = $file->getMimeType() === 'application/pdf';
				if ( ( !$failedPreview || $pdf ) &&
					( !$pdf || self::matchesNativePdfPage( $container, $occurrence->requestedPage ) )
				) {
					if ( !$revisionChecked ) {
						$revision = self::savedRevision( $page, $owner );
						$revisionChecked = true;
					}
					$decoration ??= new MediaDecoration( $owner, $revision,
						$output, MigrationState::isCompleteNow(), $isPreview );
					if ( $failedPreview ) {
						$decoration->decoratePdfPreview( $file, $occurrence, $gallery !== null, $image );
					} else {
						$decoration->decorate( $container, $file, $occurrence, $gallery !== null,
							$source->isOnlyOccurrence( $file ), $image, $link, $replacement !== null );
					}
				}
			}
			MediaEditOptions::remember( $media, $gallery, $native, $link['href'] ?? null );
			MediaAdornment::remember( $container, MediaAdornment::apply( $media->mediaElt, $image ),
				$linkElement && $link !== null ? MediaAdornment::apply( $linkElement, $link ) : [] );
		}
		ShownLayerSets::finishParsoidOutput( $output );
	}

	/** @inheritDoc */
	public function htmlPreprocess( ParsoidExtensionAPI $extApi, $root ): void {
		if ( version_compare( MW_VERSION, '1.47.0', '<' ) ) {
			return;
		}
		foreach ( self::containers( $root ) as $container ) {
			$data = DOMDataUtils::getDataParsoidIfExists( $container );
			if ( !isset( $data->layersReader ) && !isset( $data->layersCaption ) &&
				!isset( DOMDataUtils::getDataMwIfExists( $container )->layersMediaOptions ) ) {
				continue;
			}
			$media = MediaStructure::parse( $container );
			if ( $media === null ) {
				continue;
			}
			$changes = (array)( $data->layersReader ?? [] );
			if ( $media->mediaElt && isset( $changes['image'] ) ) {
				MediaAdornment::restore( $media->mediaElt, (array)$changes['image'] );
			}
			if ( $media->linkElt ) {
				MediaAdornment::restore( $media->linkElt,
					MediaEditOptions::linkChanges( $media, (array)( $changes['link'] ?? [] ) ) );
			}
			$gallery = GalleryOccurrence::fromMedia( $container );
			$caption = (array)( $data->layersCaption ?? [] );
			$native = $data->optList ?? [];
			$edited = MediaEditOptions::prepare( $media, $gallery );
			if ( $caption ) {
				if ( $edited ) {
					MediaCaption::keepRepairedAttributes( $media, $caption, $native, $changes );
				} else {
					MediaCaption::restore( $media, $gallery, $caption, $native );
				}
			}
			if ( $data !== null ) {
				unset( $data->layersReader, $data->layersCaption );
			}
		}
	}

	/** A pending slide without exact saved-owner proof keeps its empty native canvas. */
	private static function removeUnadmittedSlides( DocumentFragment|Element $root, array $qualification ): void {
		$unadmitted = array_fill_keys( array_diff( $qualification['pending'], $qualification['admitted'] ), true );
		if ( !$unadmitted ) {
			return;
		}
		foreach ( DOMCompat::querySelectorAll( $root, '.layers-creation-slide[data-layers-creation]' ) as $slide ) {
			$identity = $slide->getAttribute( 'data-layers-creation' );
			if ( WTUtils::isLiteralHTMLNode( $slide ) || !isset( $unadmitted[$identity] ) ) {
				continue;
			}
			$slide->removeAttribute( 'data-layers-creation' );
			$slide->removeAttribute( 'data-layers-noedit' );
			$class = trim( preg_replace( '/(?:^|\s)layers-creation-slide(?=\s|$)/', '',
				$slide->getAttribute( 'class' ) ) );
			if ( $class === '' ) {
				$slide->removeAttribute( 'class' );
			} else {
				$slide->setAttribute( 'class', $class );
			}
		}
	}

	/** @return iterable<Element> Generated native media containers, including failed renditions */
	private static function containers( DocumentFragment|Element $root ): iterable {
		foreach ( DOMCompat::querySelectorAll( $root, 'figure[typeof], span[typeof]' ) as $container ) {
			if ( preg_match( '/(?:^|\s)mw:File(?:\/(?:Thumb|Frame|Frameless))?(?:\s|$)/',
				$container->getAttribute( 'typeof' ) ) && !WTUtils::isLiteralHTMLNode( $container )
			) {
				yield $container;
			}
		}
	}

	/** Core reports a transform failure separately from a missing, blocked or limited file. */
	private static function isFailedPreview( Element $container, MediaStructure $media ): bool {
		$errors = DOMDataUtils::getDataMwIfExists( $container )?->errors;
		return $media->isRedLink() && DOMUtils::hasClass( $media->mediaElt, 'mw-broken-media' ) &&
			is_array( $errors ) && count( $errors ) === 1 && ( $errors[0]->key ?? null ) === 'apierror-unknownerror';
	}

	private static function matchesNativePdfPage( Element $container, int $requestedPage ): bool {
		$data = DOMDataUtils::getDataMwIfExists( $container );
		$native = $data ? WTSUtils::getAttrFromDataMw( $data, 'page', true ) : null;
		if ( $native === null ) {
			return $requestedPage === 1;
		}
		// Admit the native value only when the registered PDF handler selects the same page.
		$value = $native->value['txt'] ?? null;
		return is_string( $value ) && ExpandedFileOptions::nativePageValue( $value ) === $requestedPage;
	}

	private static function observe( MediaSourceLookup $source, Element $container ): void {
		$resource = MediaStructure::parse( $container )?->getResource();
		if ( $resource !== null ) {
			$source->observe( $resource );
		}
		$caption = DOMDataUtils::getDataMwIfExists( $container )?->caption ?? null;
		if ( $caption instanceof DocumentFragment ) {
			foreach ( self::containers( $caption ) as $nested ) {
				self::observe( $source, $nested );
			}
		}
	}

	private static function savedRevision( ParsoidPageConfig $page, Title $owner ): ?RevisionRecord {
		$id = $page->getRevisionId();
		if ( !$page instanceof PageConfig || $page->getParserOptions()->getIsPreview() || !$id || $id < 0 ) {
			return null;
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionById( $id );
		if ( !$revision || ( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ||
			!$owner->equals( Title::newFromLinkTarget( $revision->getPageAsLinkTarget() ) )
		) {
			return null;
		}
		$main = $revision->getContent( SlotRecord::MAIN );
		$parsed = $page->getRevisionContent();
		return $main instanceof WikitextContent && $parsed && $parsed->hasRole( SlotRecord::MAIN ) &&
			$main->getText() === $parsed->getContent( SlotRecord::MAIN ) ? $revision : null;
	}
}
