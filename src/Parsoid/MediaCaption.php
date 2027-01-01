<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Core\MediaStructure;
use Wikimedia\Parsoid\DOM\DocumentFragment;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\ParsoidExtensionAPI;
use Wikimedia\Parsoid\Ext\WTUtils;

/** Keep source options out of native captions while leaving real caption content in place. */
final class MediaCaption {

	public static function canRepair( MediaOptions $options, array $nativeOptions ): bool {
		if ( $options->optionCaption === null || $options->previousCaption === null ) {
			return true;
		}
		$prior = $nativeOptions[$options->previousCaption]['ak'];
		if ( str_contains( $prior, '{{' ) || str_contains( $prior, '<' ) ) {
			return false;
		}
		// A late fragment can restore ordinary link-label markup, but cannot replay
		// extension postprocessing or reconstruct another media occurrence or category.
		preg_match_all( '/\[\[\s*([^|\]\r\n]+)/', $prior, $links );
		foreach ( $links[1] as $target ) {
			$target = trim( $target );
			if ( str_starts_with( $target, ':' ) ) {
				continue;
			}
			$title = Title::newFromText( $target );
			if ( $title && $title->inNamespaces( NS_FILE, NS_CATEGORY ) ) {
				return false;
			}
		}
		return true;
	}

	public static function repair( ParsoidExtensionAPI $api, MediaStructure $media, ?GalleryOccurrence $gallery,
		MediaOptions $options, array $nativeOptions, array &$image, ?array &$link,
		?DocumentFragment $replacement = null
	): void {
		$container = $media->containerElt;
		if ( $container === null || $options->optionCaption === null ) {
			return;
		}
		$option = $nativeOptions[$options->optionCaption]['ak'];
		$prior = $options->previousCaption === null ? '' : $nativeOptions[$options->previousCaption]['ak'];
		$replacement ??= $api->wikitextToDOM( $prior, [
			'clearDSROffsets' => true,
			'parseOpts' => [ 'context' => 'inline', 'expandTemplates' => false ],
		], false );
		$caption = $gallery?->caption ?? $media->captionElt;
		$replacementText = trim( WTUtils::textContentFromCaption( $replacement ) );
		$shown = self::replace( $container, $caption, $replacement, $gallery !== null );
		$saved = [
			'index' => $options->optionCaption,
			'shown' => $shown,
		];
		$optionText = trim( $option );
		$nativeKeys = array_column( $nativeOptions, 'ck' );
		if ( !in_array( 'alt', $nativeKeys, true ) ) {
			if ( ( $image['alt'] ?? null ) === $optionText ) {
				if ( $replacementText === '' ) {
					unset( $image['alt'] );
				} else {
					$image['alt'] = $replacementText;
				}
			}
			if ( $media->isRedLink() ) {
				$brokenLabel = $replacementText;
				if ( $brokenLabel === '' && $gallery !== null ) {
					$fileTitle = self::localTitle( $media->getResource() );
					if ( $fileTitle && $fileTitle->inNamespace( NS_FILE ) ) {
						$brokenLabel = $fileTitle->getPrefixedText();
					}
				}
				if ( $brokenLabel !== '' && self::replaceBrokenText( $media, $optionText, $brokenLabel ) ) {
					$saved['brokenText'] = [ $optionText, $brokenLabel ];
				}
			}
		}
		if ( $link !== null && ( $link['title'] ?? null ) === $optionText ) {
			if ( $replacementText !== '' ) {
				$link['title'] = $replacementText;
			} elseif ( !in_array( 'link', $nativeKeys, true ) ) {
				unset( $link['title'] );
			} else {
				$href = $link['data-mw-original-href'] ?? $link['href'] ?? '';
				$title = self::localTitle( $href );
				if ( $title ) {
					$link['title'] = $title->getPrefixedText();
				} elseif ( preg_match( '~\A(?:https?:)?//~i', $href ) ) {
					$nativeTitle = $api->getExternalLinkAttribs( $href )['title'] ?? null;
					if ( $nativeTitle === null ) {
						unset( $link['title'] );
					} else {
						$link['title'] = $nativeTitle;
					}
				}
			}
		}
		DOMDataUtils::getDataParsoid( $container )->layersCaption = $saved;
	}

	public static function restore( MediaStructure $media, ?GalleryOccurrence $gallery, array $saved, array $native
	): void {
		$container = $media->containerElt;
		$index = $saved['index'] ?? null;
		if ( $container === null || !is_int( $index ) || ( $native[$index]['ck'] ?? null ) !== 'caption' ||
			!is_string( $native[$index]['ak'] ?? null )
		) {
			return;
		}
		$caption = $gallery?->caption ?? $media->captionElt;
		$display = $caption ?? DOMDataUtils::getDataMwIfExists( $container )?->caption ?? null;
		if ( !( $display instanceof Element || $display instanceof DocumentFragment ) ||
			( $saved['shown'] ?? null ) !== self::signature( $display, $gallery !== null )
		) {
			return;
		}
		$original = $container->ownerDocument->createDocumentFragment();
		$original->appendChild( $container->ownerDocument->createTextNode( $native[$index]['ak'] ) );
		self::replace( $container, $caption, $original, $gallery !== null );
		$broken = $saved['brokenText'] ?? [];
		if ( $media->isRedLink() && is_string( $broken[0] ?? null ) && is_string( $broken[1] ?? null ) ) {
			self::replaceBrokenText( $media, $broken[1], $broken[0] );
		}
	}

	private static function localTitle( ?string $href ): ?Title {
		return $href !== null && str_starts_with( $href, './' ) ?
			Title::newFromText( rawurldecode( substr( $href, 2 ) ) ) : null;
	}

	/** Keep native inferred alt and tooltip free of options when the edited caption is serialized. */
	public static function keepRepairedAttributes( MediaStructure $media, array $saved, array $native, array $changes
	): void {
		$index = $saved['index'] ?? null;
		$raw = is_int( $index ) ? ( $native[$index]['ak'] ?? null ) : null;
		if ( !is_string( $raw ) ) {
			return;
		}
		$optionText = StandaloneDefaultSelection::expanded( $raw ) ?? trim( $raw );
		$attributes = [ [ 'image', $media->mediaElt, 'alt' ], [ 'link', $media->linkElt, 'title' ] ];
		foreach ( $attributes as [ $kind, $element, $attribute ] ) {
			$change = ( (array)( $changes[$kind] ?? [] ) )[$attribute] ?? null;
			if ( $element && is_array( $change ) && array_is_list( $change ) && count( $change ) === 2 &&
				$change[0] === $optionText ) {
				// A user edit has a different value, so MediaAdornment leaves it in place.
				MediaAdornment::restore( $element, [ $attribute => array_reverse( $change ) ] );
			}
		}
	}

	private static function replaceBrokenText( MediaStructure $media, string $from, string $to ): bool {
		$text = $media->mediaElt->firstChild;
		if ( !$text instanceof Text || $text->nextSibling !== null || $text->data !== $from ) {
			return false;
		}
		$text->data = $to;
		return true;
	}

	private static function replace( Element $container, ?Element $caption, DocumentFragment $replacement,
		bool $gallery
	): string {
		if ( $caption === null ) {
			DOMDataUtils::getDataMw( $container )->caption = $replacement;
			return self::signature( $replacement, false );
		}
		foreach ( DOMUtils::childNodes( $caption ) as $child ) {
			if ( $gallery && $child instanceof Element && DOMUtils::hasClass( $child, 'galleryfilename' ) ) {
				continue;
			}
			$caption->removeChild( $child );
		}
		DOMUtils::migrateChildren( $replacement, $caption );
		return self::signature( $caption, $gallery );
	}

	public static function signature( Element|DocumentFragment $node, bool $gallery ): string {
		return hash( 'sha256', serialize( self::visibleContent( $node, $gallery ) ) );
	}

	public static function hasContent( Element|DocumentFragment $node, bool $gallery ): bool {
		return self::visibleContent( $node, $gallery ) !== [];
	}

	private static function visibleContent( Element|DocumentFragment $node, bool $gallery ): array {
		$content = [];
		foreach ( DOMUtils::childNodes( $node ) as $child ) {
			if ( $child instanceof Text ) {
				$content[] = $child->data;
			} elseif ( $child instanceof Element && !( $gallery && DOMUtils::hasClass( $child, 'galleryfilename' ) ) ) {
				// The native serializer adds object IDs, redlink classes and link attributes of its own.
				// Compare visible content and authored link targets across that metadata lifecycle.
				$content[] = [ DOMUtils::nodeName( $child ), $child->getAttribute( 'href' ),
					self::visibleContent( $child, false ) ];
			}
		}
		return $content;
	}
}
