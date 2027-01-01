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
	public static function hasLocalRendition( File $file, ?string $src ): bool {
		$services = MediaWikiServices::getInstance();
		if ( $src === null || $src === '' || $file->getRepo() !== $services->getRepoGroup()->getLocalRepo() ) {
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
		if ( !is_string( $thumb ) || !str_starts_with( $actual, rtrim( $thumb, '/' ) . '/' ) ) {
			return false;
		}
		// Compare the native thumbnail folder and one encoded leaf, without interpreting a
		// size, PDF page, archive date or upload version from its filename.
		$leaf = rawurldecode( substr( $actual, strlen( rtrim( $thumb, '/' ) ) + 1 ) );
		return $leaf !== '' && $leaf !== '.' && $leaf !== '..' &&
			strpbrk( $leaf, "/\\?#\r\n" ) === false;
	}

	public static function title( string $resource ): ?Title {
		if ( !str_starts_with( $resource, './' ) ) {
			return null;
		}
		$title = MediaWikiServices::getInstance()->getTitleFactory()
			->newFromText( rawurldecode( substr( $resource, 2 ) ) );
		return $title && $title->inNamespace( NS_FILE ) && !$title->isExternal() && $title->getFragment() === '' ?
			$title : null;
	}
}
