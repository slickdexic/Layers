<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Utility;

use MediaWiki\Extension\Layers\Database\LayersDatabase;
use Wikimedia\AtEase\AtEase;

/** Private authorization record for an atomically generated, exact legacy PDF export. */
final class LegacyPdfExportManifest {
	private const VERSION = 1;
	private const JSON_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR;

	private function __construct( private array $data ) {
		if ( array_keys( $data ) !== [ 'version', 'wiki', 'file', 'sha1', 'source', 'name', 'width', 'renderer', 'pages' ] ||
			$data['version'] !== self::VERSION || !is_string( $data['wiki'] ) || $data['wiki'] === '' ||
			!is_string( $data['file'] ) || $data['file'] === '' ||
			!is_string( $data['sha1'] ) || !preg_match( '/\A(?:[0-9a-z]{31}|[0-9a-f]{40})\z/', $data['sha1'] ) ||
			!is_string( $data['source'] ) || !preg_match( '/\A[0-9a-f]{64}\z/', $data['source'] ) ||
			!is_string( $data['name'] ) || !is_int( $data['width'] ) || $data['width'] < 200 ||
			$data['width'] > 4096 || !is_int( $data['renderer'] ) ||
			!is_array( $data['pages'] ) || !array_is_list( $data['pages'] ) || !$data['pages'] ) {
			throw new \InvalidArgumentException( 'Invalid legacy PDF export manifest' );
		}
		$ids = [];
		foreach ( $data['pages'] as $row ) {
			if ( $row === null ) {
				continue;
			}
			if ( !is_array( $row ) || array_keys( $row ) !== [ 'id', 'revision', 'timestamp' ] ||
				!is_int( $row['id'] ) || $row['id'] < 1 || isset( $ids[$row['id']] ) ||
				!is_int( $row['revision'] ) || $row['revision'] < 1 || !is_string( $row['timestamp'] ) ||
				!preg_match( '/\A[0-9]{14}\z/', $row['timestamp'] ) ) {
				throw new \InvalidArgumentException( 'Invalid retained export row' );
			}
			$ids[$row['id']] = true;
		}
	}

	/** Input rows are primary database identities in document page order, including null for blank pages. */
	public static function capture( string $wiki, string $file, string $sha1, string $source, string $name,
		int $width, int $renderer, array $rows
	): self {
		$pages = [];
		foreach ( $rows as $row ) {
			$pages[] = $row === null ? null : [ 'id' => $row['id'], 'revision' => $row['revision'],
				'timestamp' => $row['timestamp'] ];
		}
		$manifest = new self( [ 'version' => self::VERSION, 'wiki' => $wiki, 'file' => $file, 'sha1' => $sha1,
			'source' => $source, 'name' => $name, 'width' => $width, 'renderer' => $renderer, 'pages' => $pages ] );
		foreach ( array_values( $rows ) as $index => $row ) {
			if ( !$manifest->matchesPage( $index + 1, $row ) ) {
				throw new \InvalidArgumentException( 'Export row source mismatch' );
			}
		}
		return $manifest;
	}

	public function json(): string {
		return json_encode( $this->data, self::JSON_FLAGS );
	}

	/** Preserve the existing URL key shape while binding all admitted source and retained-row identities. */
	public function key(): string {
		return substr( hash( 'sha256', $this->json() ), 0, 32 );
	}

	/** List in page order. Null represents a page which contributed no retained row. */
	public function pages(): array {
		return $this->data['pages'];
	}

	public function matchesSource( string $wiki, string $file, string $sha1, string $source, int $pageCount ): bool {
		return $this->data['wiki'] === $wiki && $this->data['file'] === $file && $this->data['sha1'] === $sha1 &&
			hash_equals( $this->data['source'], $source ) && count( $this->data['pages'] ) === $pageCount;
	}

	/** Retained row names can be renamed independently of their immutable revision identity. */
	public function matchesPage( int $page, ?array $row ): bool {
		if ( $page < 1 || $page > count( $this->data['pages'] ) ) {
			return false;
		}
		$expected = $this->data['pages'][$page - 1];
		if ( $expected === null || $row === null ) {
			return $expected === null && $row === null;
		}
		return ( $row['id'] ?? null ) === $expected['id'] && ( $row['revision'] ?? null ) === $expected['revision'] &&
			( $row['timestamp'] ?? null ) === $expected['timestamp'] && ( $row['page'] ?? null ) === $page &&
			( $row['imgSha1'] ?? null ) === $this->data['sha1'] &&
			str_replace( ' ', '_', (string)( $row['imgName'] ?? '' ) ) === $this->data['file'];
	}

	/** Revalidate all contributing rows with a single fresh primary query. */
	public function rowsAreRetained( LayersDatabase $database ): bool {
		$ids = [];
		foreach ( $this->pages() as $row ) {
			if ( $row !== null ) {
				$ids[] = $row['id'];
			}
		}
		$rows = $database->getLegacyExportIdentities( $ids );
		foreach ( $this->pages() as $index => $row ) {
			if ( $row !== null && !$this->matchesPage( $index + 1, $rows[$row['id']] ?? null ) ) {
				return false;
			}
		}
		return true;
	}

	/** Read a bounded, canonical manifest. Manifestless, malformed and mis-keyed PDFs are unavailable. */
	public static function read( string $pdfPath, string $key, int $pageCount ): ?self {
		$path = $pdfPath . '.json';
		if ( $pageCount < 1 || !is_file( $path ) ) {
			return null;
		}
		$limit = 4096 + $pageCount * 128;
		$json = AtEase::quietCall( 'file_get_contents', $path, false, null, 0, $limit + 1 );
		if ( $json === false || strlen( $json ) > $limit ) {
			return null;
		}
		try {
			$data = json_decode( $json, true, 16, JSON_THROW_ON_ERROR );
			$manifest = new self( $data );
			return $manifest->json() === $json && hash_equals( $manifest->key(), $key ) &&
				count( $manifest->pages() ) === $pageCount ? $manifest : null;
		} catch ( \JsonException | \InvalidArgumentException | \TypeError $e ) {
			return null;
		}
	}

	/** Publish the manifest only after the complete PDF and its final authorization check. */
	public function publish( string $pdfPath, callable $render, callable $authorize ): bool {
		$directory = realpath( dirname( $pdfPath ) );
		if ( $directory === false ) {
			return false;
		}
		$temporary = AtEase::quietCall( 'tempnam', $directory, '.layers-export-' );
		if ( $temporary === false ) {
			return false;
		}
		try {
			$json = $this->json();
			if ( realpath( dirname( $temporary ) ) !== $directory ||
				AtEase::quietCall( 'file_put_contents', $temporary, $json ) !== strlen( $json ) ||
				!AtomicPdfCache::publish( $pdfPath, static fn ( string $pdf ) => $render( $pdf ) && $authorize() ) ||
				!$authorize() ) {
				return false;
			}
			// Every concurrent valid writer of the same cache key has the same manifest.
			return AtEase::quietCall( 'rename', $temporary, $pdfPath . '.json' );
		} finally {
			if ( is_file( $temporary ) ) {
				AtEase::quietCall( 'unlink', $temporary );
			}
		}
	}
}
