<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Utility;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Database\LayersDatabase;
use MediaWiki\Extension\Layers\Search\LegacySearchSourceAdmission;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\Title\Title;

/** Explicit legacy IDs are source selections, never independent capabilities or generic show intents. */
final class LegacyRowSelection {
	/** A cached embed can identify the native rendition without disclosing the saved row or its contents. */
	public static function sourceWitness( File $file ): ?string {
		try {
			$sha1 = $file->getSha1();
			$timestamp = $file->getTimestamp();
			$repo = $file->getRepo()->getName();
			if ( !is_string( $sha1 ) || !preg_match( '/\A(?:[0-9a-z]{31}|[0-9a-f]{40})\z/', $sha1 ) ||
				!is_string( $timestamp ) || $timestamp === '' || $repo === '' || $file->getName() === '' ) {
				return null;
			}
			return hash( 'sha256', json_encode( [ $repo, $file->getName(), $timestamp, $sha1 ], JSON_THROW_ON_ERROR ) );
		} catch ( \Throwable $e ) {
			return null;
		}
	}

	/** @param mixed $selection Raw selection from a parser parameter or render queue */
	public static function isExplicit( $selection ): bool {
		return is_string( $selection ) && str_starts_with( strtolower( trim( $selection ) ), 'id:' );
	}

	public static function id( string $selection ): ?int {
		if ( !preg_match( '/\Aid:([0-9]+)\z/i', trim( $selection ), $match ) || (int)$match[1] < 1 ) {
			return null;
		}
		return (int)$match[1];
	}

	/**
	 * Admit a row only when its authorized source is the File and internal page already chosen by core.
	 * The private exact-version API handles readable archives that cannot use this inline rendition.
	 * @param LayersDatabase $db
	 * @param File|null $file Actual rendered file
	 * @param string $selection Legacy id:N selection
	 * @param int $page Actual rendered internal page
	 * @param Authority|null $authority Explicit request authority when available
	 * @return array|null Admitted row with no private source metadata
	 */
	public static function forRenderedFile( LayersDatabase $db, $file, string $selection, int $page,
		?Authority $authority = null
	): ?array {
		$id = self::id( $selection );
		if ( !$file || $id === null ) {
			return null;
		}
		try {
			$row = $db->getLayerSet( $id, true );
			if ( !$row || str_replace( ' ', '_', (string)( $row['imgName'] ?? '' ) ) !== $file->getName() ||
				( $row['page'] ?? null ) !== $page || !is_string( $row['imgSha1'] ?? null ) ||
				$row['imgSha1'] !== ForeignFileHelper::getFileSha1( $file ) || !( $file instanceof File ) ) {
				return null;
			}
			$services = MediaWikiServices::getInstance();
			$title = $services->getTitleFactory()->makeTitleSafe( NS_FILE, $file->getName() );
			if ( !$title ) {
				return null;
			}
			$admission = new LegacySearchSourceAdmission( $services->getRepoGroup()->getLocalRepo() );
			if ( !$admission->matchesFile( $title, $row['imgSha1'], $page,
				$authority ?? RequestContext::getMain()->getAuthority(), $file ) ) {
				return null;
			}
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->warning( 'Legacy row source check failed.' );
			return null;
		}
		unset( $row['imgSha1'] );
		return $row;
	}

	/** Named legacy operations address the exact current upload, never a retained version. */
	public static function isCurrentFile( Title $title, string $sha1, int $page, Authority $authority,
		File $selected
	): bool {
		$repoGroup = MediaWikiServices::getInstance()->getRepoGroup();
		$current = $repoGroup->findFile( $title, [ 'ignoreRedirect' => true, 'latest' => true ] );
		if ( !$current || $current->getTimestamp() !== $selected->getTimestamp() ||
			$current->getRepo() !== $selected->getRepo() ) {
			return false;
		}
		return ( new LegacySearchSourceAdmission( $repoGroup->getLocalRepo() ) )
			->matchesFile( $title, $sha1, $page, $authority, $current );
	}

	/**
	 * Shared legacy foreign renders must have a real, authorized source hash.
	 * @param File $file Rendered file
	 * @param int $page Rendered internal page
	 */
	public static function permitsForeignSource( $file, int $page ): bool {
		if ( !ForeignFileHelper::isForeignFile( $file ) ) {
			return true;
		}
		if ( !( $file instanceof File ) ) {
			return false;
		}
		$sha1 = $file->getSha1();
		if ( !$sha1 ) {
			return false;
		}
		try {
			$services = MediaWikiServices::getInstance();
			$title = $services->getTitleFactory()->makeTitleSafe( NS_FILE, $file->getName() );
			return $title && ( new LegacySearchSourceAdmission( $services->getRepoGroup()->getLocalRepo() ) )
				->matchesFile( $title, $sha1, $page, RequestContext::getMain()->getAuthority(), $file );
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->warning( 'Legacy foreign source check failed.' );
			return false;
		}
	}
}
