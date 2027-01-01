<?php

declare( strict_types=1 );
/**
 * Shared location and lifecycle management for generated Layers render artefacts.
 *
 * @file
 * @ingroup Extensions
 * @license GPL-2.0-or-later
 */

namespace MediaWiki\Extension\Layers\Utility;

use MediaWiki\Config\Config;
use Wikimedia\AtEase\AtEase;

/**
 * Owns the on-disk locations of generated Layers artefacts and their cleanup.
 *
 * Two kinds of artefact are produced outside MediaWiki's own file management:
 *  - composited thumbnails  <uploadDir>/thumb/layers/<sha1>_<hash>.png
 *  - exported PDFs          <exportDir>/<sha1>_<key>.pdf
 *
 * Both are keyed by the source file's SHA1, which is what makes bulk purging on
 * file deletion possible. Previously nothing ever removed them, so deleting a
 * file for copyright or privacy reasons left a full-content render permanently
 * retrievable at a stable, public URL.
 *
 * Thumbnails sit beside MediaWiki's own thumbnails and inherit whatever
 * protection the upload directory has. Exports do not: a flattened PDF of an
 * entire multi-page document is not a thumbnail, so it is written outside the
 * document root and served only through Special:LayersExport, which re-checks
 * `read` on the source file.
 */
class RenderCache {

	/** Directory mode used when creating cache directories, if not configured. */
	private const DEFAULT_DIR_MODE = 0755;

	/** Subdirectory used when the export location is derived rather than configured. */
	private const EXPORT_DIR_NAME = 'layers-export';
	/** Dedicated directory for newly authorized exports, separate from pre-manifest artefacts. */
	private const PRIVATE_EXPORT_DIR_NAME = 'private-v1';

	/**
	 * Artefact filenames are "<key>_<hash>.<ext>". Bulk deletion is restricted to
	 * names matching this so a misconfigured directory cannot be emptied.
	 */
	private const ARTEFACT_PATTERN = '/^[0-9a-z]{4,40}_[0-9a-z]+\.(?:pdf\.json|[a-z0-9]{2,5})$/i';

	/** Shape an artefact key must have to be safe in a filename and a glob. */
	private const KEY_PATTERN = '/^[0-9a-z]{4,40}$/';

	/**
	 * Canonical filename key for a file version.
	 *
	 * File::getSha1() returns base-36 and already has the right shape, but
	 * ForeignFileHelper::getFileSha1() falls back to "foreign_<sha1>" for foreign
	 * repos, which is 48 characters and contains an underscore. That shape was
	 * rejected by every guard in this class and by Special:LayersExport, so
	 * foreign-file renders could never be purged and foreign-file exports could
	 * never be delivered. Everything that builds or reads an artefact path must
	 * go through here so producer and consumer cannot disagree again.
	 *
	 * @param string $sha1 File SHA1, or the foreign fallback identifier
	 * @return string Key matching KEY_PATTERN, or '' if there was no input
	 */
	public static function artefactKey( string $sha1 ): string {
		if ( $sha1 === '' ) {
			return '';
		}
		if ( preg_match( self::KEY_PATTERN, $sha1 ) ) {
			return $sha1;
		}
		return sha1( $sha1 );
	}

	/**
	 * Bind export delivery to the canonical source title as well as its bytes.
	 * Old SHA1-only exports intentionally cannot be served under this name.
	 *
	 * @param string $sha1 Source file hash
	 * @param string $imgName Canonical File title DB key
	 * @param string $key Export request key
	 * @return string Cache filename (compatible with artefact cleanup)
	 */
	public static function exportFilename( string $sha1, string $imgName, string $key ): string {
		return self::artefactKey( $sha1 ) . '_' . hash( 'sha256', $imgName . "\0" . $key ) . '.pdf';
	}

	/**
	 * Resolve the base upload directory, falling back to the system temp dir.
	 *
	 * @param Config $config
	 * @return string
	 */
	private static function getUploadDir( Config $config ): string {
		$uploadDir = $config->get( 'UploadDirectory' );
		if ( !$uploadDir ) {
			$uploadDir = sys_get_temp_dir();
		}
		return rtrim( (string)$uploadDir, '/\\' );
	}

	/**
	 * Directory holding composited layer thumbnails.
	 *
	 * @param Config $config
	 * @return string
	 */
	public static function getThumbDir( Config $config ): string {
		return self::getUploadDir( $config ) . '/thumb/layers';
	}

	/**
	 * Directory holding exported PDFs.
	 *
	 * Deliberately outside the upload tree: exports are full-content documents
	 * served through Special:LayersExport after a permission check, not public
	 * derivatives. Admins can override with $wgLayersExportDirectory, which must
	 * also be outside the document root.
	 *
	 * @param Config $config
	 * @return string
	 */
	public static function getExportDir( Config $config ): string {
		$configured = $config->has( 'LayersExportDirectory' )
			? (string)$config->get( 'LayersExportDirectory' )
			: '';
		if ( $configured !== '' ) {
			return rtrim( $configured, '/\\' );
		}

		$tmp = $config->has( 'TmpDirectory' ) ? (string)$config->get( 'TmpDirectory' ) : '';
		if ( $tmp === '' ) {
			$tmp = sys_get_temp_dir();
		}
		return rtrim( $tmp, '/\\' ) . '/' . self::EXPORT_DIR_NAME;
	}

	/**
	 * Resolve the protected export directory. Refuse public paths and symlink escapes.
	 * Operators must also keep this path out of any custom web-server aliases.
	 */
	public static function getPrivateExportDir( Config $config, bool $create = false ): ?string {
		$base = self::getExportDir( $config );
		clearstatcache( true, $base );
		if ( $create && !is_dir( $base ) &&
			!AtEase::quietCall( 'mkdir', $base, 0700, true ) && !is_dir( $base ) ) {
			return null;
		}
		$base = realpath( $base );
		if ( $base === false || !is_dir( $base ) || self::isPublicPath( $config, $base ) ) {
			return null;
		}
		// A writer in the parent directory could replace the protected child,
		// even though the child itself has private permissions.
		if ( DIRECTORY_SEPARATOR !== '\\' ) {
			clearstatcache( false, $base );
			$mode = AtEase::quietCall( 'fileperms', $base );
			if ( $mode === false || ( $mode & 0022 ) !== 0 ) {
				return null;
			}
		}
		$path = $base . '/' . self::PRIVATE_EXPORT_DIR_NAME;
		clearstatcache( true, $path );
		if ( $create && !is_dir( $path ) && !AtEase::quietCall( 'mkdir', $path, 0700 ) && !is_dir( $path ) ) {
			return null;
		}
		$resolved = realpath( $path );
		if ( $resolved === false || !is_dir( $resolved ) || is_link( $path ) ||
			self::normalizePath( $resolved ) !== self::normalizePath( $path ) ) {
			return null;
		}
		if ( DIRECTORY_SEPARATOR !== '\\' ) {
			$mode = AtEase::quietCall( 'fileperms', $resolved );
			if ( $mode === false || ( $mode & 0077 ) !== 0 ) {
				return null;
			}
			if ( function_exists( 'posix_geteuid' ) ) {
				$uid = posix_geteuid();
				if ( !( PHP_SAPI === 'cli' && $uid === 0 ) && AtEase::quietCall( 'fileowner', $resolved ) !== $uid ) {
					return null;
				}
			}
		}
		return is_readable( $resolved ) && ( !$create || is_writable( $resolved ) ) ? $resolved : null;
	}

	private static function normalizePath( string $path ): string {
		$path = rtrim( str_replace( '\\', '/', $path ), '/' );
		return DIRECTORY_SEPARATOR === '\\' ? strtolower( $path ) : $path;
	}

	private static function isPublicPath( Config $config, string $path ): bool {
		$roots = [ $_SERVER['DOCUMENT_ROOT'] ?? '', $GLOBALS['IP'] ?? '' ];
		if ( $config->has( 'UploadDirectory' ) ) {
			$roots[] = (string)$config->get( 'UploadDirectory' );
		}
		$path = self::normalizePath( $path );
		foreach ( $roots as $root ) {
			$resolved = $root !== '' ? realpath( $root ) : false;
			if ( $resolved !== false ) {
				$public = self::normalizePath( $resolved );
				if ( $path === $public || str_starts_with( $path, $public . '/' ) ) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * Create a cache directory if it does not exist.
	 *
	 * @param Config $config
	 * @param string $dir Directory path, normally from getThumbDir()/getExportDir()
	 * @return bool True if the directory exists (or was created)
	 */
	public static function ensureDir( Config $config, string $dir ): bool {
		if ( is_dir( $dir ) ) {
			return true;
		}
		$mode = $config->has( 'DirectoryMode' )
			? (int)$config->get( 'DirectoryMode' )
			: self::DEFAULT_DIR_MODE;
		// A concurrent request may win the race; is_dir() settles it.
		return AtEase::quietCall( 'mkdir', $dir, $mode, true ) || is_dir( $dir );
	}

	/**
	 * Delete every generated artefact belonging to a file version.
	 *
	 * Both artefact families are named "<key>_<hash>.<ext>", so a prefix glob is
	 * exact: it cannot match another file's renders.
	 *
	 * @param Config $config
	 * @param string $sha1 SHA1 (or foreign fallback id) of the file version being purged
	 * @return int Number of files deleted
	 */
	public static function purgeBySha1( Config $config, string $sha1 ): int {
		// Guard against an empty SHA1 globbing the whole directory.
		$key = self::artefactKey( $sha1 );
		if ( $key === '' ) {
			return 0;
		}

		$deleted = 0;
		foreach ( self::artefactDirs( $config ) as $dir ) {
			if ( !is_dir( $dir ) ) {
				continue;
			}
			$matches = glob( $dir . '/' . $key . '_*' );
			if ( !$matches ) {
				continue;
			}
			foreach ( $matches as $path ) {
				if ( is_file( $path ) && AtEase::quietCall( 'unlink', $path ) ) {
					$deleted++;
				}
			}
		}
		return $deleted;
	}

	/**
	 * Delete artefacts older than the given age.
	 *
	 * Export filenames incorporate the layer set revision, so every save orphans
	 * the previous PDF. Without a reaper the export directory grows without
	 * bound. Called by maintenance/purgeLayersRenderCache.php.
	 *
	 * @param Config $config
	 * @param int $maxAgeSeconds Delete artefacts last modified longer ago than this
	 * @param bool $dryRun When true, count matches without deleting
	 * @return array{deleted: int, bytes: int} Counts of removed (or matched) files
	 */
	public static function purgeOlderThan( Config $config, int $maxAgeSeconds, bool $dryRun = false ): array {
		$cutoff = time() - max( 0, $maxAgeSeconds );
		$deleted = 0;
		$bytes = 0;

		foreach ( self::artefactDirs( $config ) as $dir ) {
			if ( !is_dir( $dir ) ) {
				continue;
			}
			$matches = glob( $dir . '/*' );
			if ( !$matches ) {
				continue;
			}
			foreach ( $matches as $path ) {
				if ( !is_file( $path ) || !preg_match( self::ARTEFACT_PATTERN, basename( $path ) ) ) {
					continue;
				}
				$mtime = AtEase::quietCall( 'filemtime', $path );
				if ( $mtime === false || $mtime >= $cutoff ) {
					continue;
				}
				$size = (int)AtEase::quietCall( 'filesize', $path );
				if ( $dryRun || AtEase::quietCall( 'unlink', $path ) ) {
					$deleted++;
					$bytes += $size;
				}
			}
		}

		return [ 'deleted' => $deleted, 'bytes' => $bytes ];
	}

	/**
	 * Every directory this class owns, de-duplicated.
	 *
	 * @param Config $config
	 * @return string[]
	 */
	private static function artefactDirs( Config $config ): array {
		$dirs = [ self::getThumbDir( $config ), self::getExportDir( $config ) ];
		$private = self::getPrivateExportDir( $config );
		if ( $private !== null ) {
			$dirs[] = $private;
		}
		return array_unique( $dirs );
	}
}
