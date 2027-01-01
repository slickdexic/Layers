<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Title\Title;

/** Verify that a Layers marker names the same upload that Parsoid rendered. */
final class MediaSourceLookup {

	private ?array $imageLinks = null;
	private array $files = [];
	private array $occurrences = [];

	public function __construct( private readonly ParserOutput $output ) {
	}

	/** Count even native occurrences without a layer selector before admitting any of them. */
	public function observe( string $resource ): void {
		$title = self::title( $resource );
		if ( $title !== null ) {
			$key = $title->getDBkey();
			$this->occurrences[$key] = ( $this->occurrences[$key] ?? 0 ) + 1;
		}
	}

	/** Capture the core witnesses before reparsing any displaced caption. */
	public function capture(): void {
		if ( $this->imageLinks !== null ) {
			return;
		}
		$this->imageLinks = [];
		foreach ( $this->output->getLinkList( ParserOutputLinkTypes::MEDIA, NS_FILE ) as $link ) {
			$this->imageLinks[$link['link']->getDBkey()] = $link;
		}
	}

	/** A title-level witness of the current upload, which alone cannot identify a repeated rendition. */
	public function currentFile( string $resource ): ?File {
		$services = MediaWikiServices::getInstance();
		$title = self::title( $resource );
		if ( $title === null ) {
			return null;
		}
		$key = $title->getDBkey();
		if ( array_key_exists( $key, $this->files ) ) {
			return $this->files[$key];
		}
		$this->capture();
		$witness = $this->imageLinks[$key] ?? [];
		$this->files[$key] = null;
		if ( empty( $witness['time'] ) || empty( $witness['sha1'] ) ) {
			return null;
		}
		$file = $services->getRepoGroup()->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
		if ( !$file || $file->getName() !== $key || !$file->isVisible() || $file->isDeleted( File::DELETED_FILE ) ||
			$file->getTimestamp() !== $witness['time'] || $file->getSha1() !== $witness['sha1']
		) {
			return null;
		}
		$this->files[$key] = $file;
		return $file;
	}

	/** Legacy named readers paint over native pixels and need an unambiguous occurrence. */
	public function isOnlyOccurrence( File $file ): bool {
		return ( $this->occurrences[$file->getName()] ?? 0 ) === 1;
	}

	/**
	 * Establish only the native repository and resource. A thumbnail URL is not an upload witness.
	 * An independent private read must supply the exact saved source before replacing this rendition.
	 */
	public static function hasLocalRendition( File $file, ?string $src, ?string $nativeWidth = null,
		int $page = 1
	): bool {
		$services = MediaWikiServices::getInstance();
		$repo = $file->getRepo();
		if ( $src === null || $src === '' || $repo !== $services->getRepoGroup()->getLocalRepo() ) {
			return false;
		}
		$urls = $services->getUrlUtils();
		$actual = $urls->expand( $src, PROTO_CURRENT );
		if ( !is_string( $actual ) || !preg_match( '#^https?://#i', $actual ) ) {
			return false;
		}
		$original = $file->getUrl();
		if ( is_string( $original ) && $actual === $urls->expand( $original, PROTO_CURRENT ) ) {
			return true;
		}
		$thumb = $file->getThumbUrl();
		$thumb = is_string( $thumb ) ? $urls->expand( $thumb, PROTO_CURRENT ) : null;
		if ( is_string( $thumb ) && str_starts_with( $actual, rtrim( $thumb, '/' ) . '/' ) ) {
			// Compare the native thumbnail folder and one encoded leaf, without interpreting a
			// size, PDF page, archive date or upload version from its filename.
			$leaf = rawurldecode( substr( $actual, strlen( rtrim( $thumb, '/' ) ) + 1 ) );
			if ( $leaf !== '' && $leaf !== '.' && $leaf !== '..' && strpbrk( $leaf, "/\\?#\r\n" ) === false ) {
				return true;
			}
		}
		$script = $repo->getThumbScriptUrl();
		$width = (int)$nativeWidth;
		if ( !is_string( $script ) || $script === '' || $width < 1 || (string)$width !== $nativeWidth || $page < 1 ) {
			return false;
		}
		// Rebuild the URL using the same trusted repository, known file and native handler as File::transform.
		// No source, page or parameter is inferred from the rendered URL, and no transform is requested.
		try {
			$pageCount = $file->getMimeType() === 'application/pdf' ? $file->pageCount() : 1;
			if ( !is_int( $pageCount ) || $page > $pageCount ) {
				return false;
			}
			$sourceWidth = $file->getWidth( $page );
			$sourceHeight = $file->getHeight( $page );
			// Keep File::scaleHeight's source-height by destination-width multiplication representable.
			if ( !is_int( $sourceWidth ) || $sourceWidth < 1 || !is_int( $sourceHeight ) || $sourceHeight < 1 ||
				$width > intdiv( PHP_INT_MAX, $sourceHeight ) ) {
				return false;
			}
			$handler = $file->getHandler();
			if ( !$handler ) {
				return false;
			}
			$rendition = $handler->getScriptedTransform( $file,
				wfAppendQuery( $script, [ 'f' => $file->getName() ] ), [ 'width' => $width, 'page' => $page ] );
			if ( !$rendition || $rendition->isError() || $rendition->getWidth() !== $width ) {
				return false;
			}
			$expected = $rendition->getUrl();
			return is_string( $expected ) && $actual === $urls->expand( $expected, PROTO_CURRENT );
		} catch ( \Throwable ) {
			return false;
		}
	}

	public static function title( string $resource ): ?Title {
		$title = NativeLinkTitle::fromNative( $resource );
		return $title && $title->inNamespace( NS_FILE ) && !$title->isExternal() && $title->getFragment() === '' ?
			$title : null;
	}
}
