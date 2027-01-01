<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Extension\Layers\Revision\ExpandedFileOptions;

/** Layers' authored options on one native, expanded media occurrence. */
final class MediaOptions {

	private const LINK_TYPES = [ 'viewer', 'lightbox', 'editor', 'editor-newtab', 'editor-return', 'editor-modal' ];

	private function __construct(
		public readonly array $all,
		public readonly ?string $selection,
		public readonly ?string $linkType,
		public readonly int $requestedPage,
		public readonly bool $noEdit,
		public readonly ?int $optionCaption,
		public readonly ?int $previousCaption,
		public readonly bool $hasBinding,
		public readonly bool $hasManualThumbnail
	) {
	}

	/**
	 * @param array $nativeOptions Ordered parser options on this generated media wrapper
	 * @param bool $gallery Whether this occurrence came from a native gallery card
	 * @param callable(string):bool $isNativeOption Native validation of a previously discarded option
	 */
	public static function fromNative( array $nativeOptions, bool $gallery, callable $isNativeOption ): self {
		$all = [];
		$pages = [];
		$selection = null;
		$linkType = null;
		$optionCaption = null;
		$previousCaption = null;
		$lastCaption = null;
		$noEdit = false;
		$hasBinding = false;
		$hasManualThumbnail = false;
		foreach ( $nativeOptions as $index => $option ) {
			if ( !is_array( $option ) || !is_string( $option['ak'] ?? null ) ) {
				continue;
			}
			$raw = $option['ak'];
			$all[] = $raw;
			$key = $option['ck'] ?? null;
			if ( $key === 'page' ) {
				$pages[] = $raw;
			}
			if ( $key === 'manualthumb' ) {
				$hasManualThumbnail = true;
			}
			if ( $key !== 'caption' && $key !== 'bogus' ) {
				continue;
			}

			$option = self::extensionOption( $raw, $gallery );
			$isLayersOption = $option !== null;
			switch ( $option[0] ?? null ) {
				case 'layerset':
					$selection ??= $option[1];
					break;
				case 'layersbinding':
					$hasBinding = true;
					break;
				case 'layerslink':
					$mode = strtolower( $option[1] );
					if ( in_array( $mode, self::LINK_TYPES, true ) ) {
						$linkType ??= $mode;
					}
					break;
				case 'noedit':
					$noEdit = true;
					break;
			}
			if ( $key === 'caption' ) {
				$optionCaption = $isLayersOption ? $index : null;
				$previousCaption = $lastCaption;
			}
			if ( $key === 'bogus' && !$isLayersOption && !$isNativeOption( $raw ) ) {
				$lastCaption = $index;
			}
		}
		return new self( $all, $selection, $linkType, ExpandedFileOptions::requestedPage( $pages ), $noEdit,
			$optionCaption, $previousCaption, $hasBinding, $hasManualThumbnail );
	}

	/** A proved helper affects selection only; native options still carry authored serializer data. */
	public function withGalleryHint( string $hint ): self {
		$all = array_values( array_filter( $this->all, static fn ( string $option ): bool =>
			self::extensionOption( $option, true ) !== [ 'layerset', '' ] ) );
		$all[] = 'layerset=' . $hint;
		return new self( $all, $hint, $this->linkType, $this->requestedPage, $this->noEdit,
			$this->optionCaption, $this->previousCaption, $this->hasBinding, $this->hasManualThumbnail );
	}

	/** @return array{string,string}|null The Layers option name and value, with legacy aliases normalized. */
	public static function extensionOption( string $raw, bool $gallery ): ?array {
		$parts = explode( '=', $raw, 2 );
		$name = strtolower( trim( $parts[0] ) );
		if ( isset( $parts[1] ) ) {
			if ( !$gallery && in_array( $name, [ 'layers', 'layer' ], true ) ) {
				$name = 'layerset';
			}
			if ( $name === 'layerset' || ( !$gallery && in_array( $name, [ 'layersbinding', 'layerslink' ], true ) ) ) {
				return [ $name, trim( $parts[1] ) ];
			}
		} elseif ( $name === 'noedit' || ( !$gallery && $name === 'layersbinding' ) ) {
			return [ $name, '' ];
		}
		return null;
	}
}
