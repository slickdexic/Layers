<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\E2E;

use MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor;
use MediaWiki\Extension\Layers\Parsoid\MediaSourceLookup;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\MediaWikiServices;
use MediaWiki\Page\PageRecord;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\User\User;
use RuntimeException;
use Wikimedia\Rdbms\IDBAccessObject;

/** CLI-only native source witness for an already failed read of a synthetic hosted provider owner. */
final class HostedNativeMediaProbe {
	private static function requireProof( bool $condition ): void {
		if ( !$condition ) {
			throw new RuntimeException( 'Native media admission witness identity refused' );
		}
	}

	public static function printWitness(): void {
		$p = json_decode( (string)getenv( 'LAYERS_E2E_MEDIA_ADMISSION' ), true );
		self::requireProof( PHP_SAPI === 'cli' && defined( 'LAYERS_E2E_HOSTED_PROVIDER' ) &&
			LAYERS_E2E_HOSTED_PROVIDER === true && is_array( $p ) &&
			preg_match( '/^layers_m44_(?:native|rate|archive|both|cargoonly)_[0-9]+_[0-9]+_[a-f0-9]{12}$/D',
				$p['site'] ?? '' ) === 1 && preg_match( '/^[a-f0-9]{64}$/D', $p['identity'] ?? '' ) === 1 &&
			preg_match( '/^LayersM44[a-f0-9]{12} SOP$/D', $p['owner'] ?? '' ) === 1 &&
			is_int( $p['pageId'] ?? null ) && $p['pageId'] > 0 &&
			is_int( $p['revision'] ?? null ) && $p['revision'] > 0 &&
			is_array( $p['media'] ?? null ) && count( $p['media'] ) >= 2 && count( $p['media'] ) <= 3 &&
			is_array( $p['hosts'] ?? null ) && array_column( $p['hosts'], 'id' ) ===
				[ 'pump-in', 'pump-out', 'manual', 'backup', 'preview' ] );
		$identity = \wfLayersE2eProviderIdentity();
		self::requireProof( $identity[0] === $p['site'] &&
			hash_equals( $p['identity'], hash( 'sha256', implode( '|', $identity ) ) ) );
		$s = MediaWikiServices::getInstance();
		self::requireProof( $s->getMainConfig()->get( 'UseParsoidParser' ) === true );
		$title = $s->getTitleFactory()->newFromText( $p['owner'] );
		$page = $s->getPageStore()->getPageById( $p['pageId'], IDBAccessObject::READ_LATEST );
		$revision = $s->getRevisionLookup()->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST );
		$actor = User::newFromName( 'Provider Test Editor' );
		self::requireProof( $page instanceof PageRecord && $page->getLatest() === $p['revision'] &&
			$page->getDBkey() === $title->getDBkey() && $page->getNamespace() === NS_MAIN &&
			$revision && $revision->getId() === $p['revision'] && $revision->getPageId() === $p['pageId'] &&
			$actor instanceof User && $actor->isRegistered() && $actor->definitelyCan( 'read', $title ) );
		$repoGroup = $s->getRepoGroup();
		$repo = $repoGroup->getLocalRepo();
		$script = $repo->getThumbScriptUrl();
		$expectedScript = '/' . $p['site'] . '/thumb.php';
		$allowedScript = in_array( $script, [ $expectedScript, 'http://localhost:8080' . $expectedScript,
			'//localhost:8080' . $expectedScript ], true );
		$seed = substr( $p['owner'], 0, -4 );
		$expectedFiles = [ $seed . '.png', $seed . 'Outlet.png', $seed . 'Guide.pdf' ];
		$files = [];
		foreach ( $p['media'] as $media ) {
			self::requireProof( is_array( $media ) && in_array( $media['file'] ?? null, $expectedFiles, true ) &&
				preg_match( '/^[a-f0-9]{40}$/D', $media['sha1'] ?? '' ) === 1 &&
				preg_match( '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/D', $media['timestamp'] ?? '' ) === 1 );
			$files[$media['file']] = $media;
		}
		// Only inspect an existing saved ParserOutput. Never reparse, purge or reset its cache in this witness.
		$options = ParserOptions::newFromUser( $actor );
		$options->setUseParsoid();
		$cached = $s->getParserOutputAccess()->getCachedParserOutput( $page, $options, $revision );
		$lookup = $cached instanceof ParserOutput ? new MediaSourceLookup( $cached ) : null;
		$entries = $cached?->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [];
		$result = [ 'nativeIdentityExact' => true, 'pageId' => $p['pageId'], 'revision' => $revision->getId(),
			'queryLinkPrefix' => $s->getParsoidSiteConfig()->relativeLinkPrefix() === './index.php?title=',
			'thumbScriptConfigured' => is_string( $script ) && $script !== '',
			'thumbScriptMatchesFixture' => $allowedScript, 'thumbScript' => $allowedScript ? $script : null,
			'cacheAvailable' => $cached instanceof ParserOutput,
			'cacheRevision' => $cached?->getCacheRevisionId(),
			'cacheVersionCurrent' => $cached?->getExtensionData( MediaPostProcessor::CACHE_KEY ) === true,
			'hosts' => [] ];
		$urls = $s->getUrlUtils();
		foreach ( $p['hosts'] as $host ) {
			self::requireProof( is_array( $host ) && isset( $files[$host['file'] ?? ''] ) &&
				is_int( $host['page'] ?? null ) && in_array( $host['page'], [ 1, 2 ], true ) &&
				( ( $host['label'] ?? null ) === null ||
					in_array( $host['label'], [ 'A', 'B', 'Guide', 'Preview' ], true ) ) &&
				( ( $host['width'] ?? null ) === null || preg_match( '/^[1-9][0-9]{0,6}$/D', $host['width'] ) === 1 ) );
			foreach ( [ 'src', 'resource' ] as $field ) {
				self::requireProof( !isset( $host[$field] ) ||
					( is_string( $host[$field] ) && strlen( $host[$field] ) <= 512 ) );
			}
			$fileTitle = $s->getTitleFactory()->makeTitle( NS_FILE, $host['file'] );
			$file = $repoGroup->findFile( $fileTitle, [ 'latest' => true, 'ignoreRedirect' => true ] );
			$sourceExact = $file instanceof LocalFile && $file->getName() === $host['file'] &&
				$file->getRepo() === $repo && $file->isVisible() && !$file->isDeleted( File::DELETED_FILE ) &&
				\Wikimedia\base_convert( $file->getSha1(), 36, 16, 40 ) === $files[$host['file']]['sha1'] &&
				wfTimestamp( TS_MW, $files[$host['file']]['timestamp'] ) === $file->getTimestamp();
			$resourceTitle = isset( $host['resource'] ) ? MediaSourceLookup::title( $host['resource'] ) : null;
			$nativeFile = $lookup && isset( $host['resource'] ) ? $lookup->currentFile( $host['resource'] ) : null;
			$entry = isset( $host['label'] ) ? $entries[CreationOverlayControls::identity( $p['pageId'], $p['revision'],
				str_ends_with( $host['file'], '.pdf' ) ? 'pdf' : 'image', 'File:' . $host['file'], $host['label'],
				$host['page'] )] ?? null : null;
			$proof = [ 'id' => $host['id'], 'currentSourceExact' => $sourceExact,
				'nativeResourceTitleExact' => $resourceTitle?->getDBkey() === $host['file'],
				'cachedMediaSourceExact' => $sourceExact && $nativeFile &&
					$nativeFile->getTimestamp() === $file->getTimestamp() &&
					$nativeFile->getSha1() === $file->getSha1(),
				'cachedCreationEntry' => is_array( $entry ),
				'cachedExactCreationSource' => ( $entry['nativeExactSource'] ?? false ) === true,
				'coreUrl' => null, 'coreUrlMatches' => false, 'localRendition' => false ];
			if ( $sourceExact && $allowedScript && isset( $host['width'] ) && isset( $host['src'] ) ) {
				try {
					$handler = $file->getHandler();
					$rendition = $handler ? $handler->getScriptedTransform( $file,
						wfAppendQuery( $script, [ 'f' => $file->getName() ] ),
						[ 'width' => (int)$host['width'], 'page' => $host['page'] ] ) : false;
					$expected = $rendition && !$rendition->isError() ? $rendition->getUrl() : false;
					$proof['coreUrl'] = is_string( $expected ) ? $urls->expand( $expected, PROTO_CURRENT ) : null;
					$proof['coreUrlMatches'] = $proof['coreUrl'] !== null &&
						$proof['coreUrl'] === $urls->expand( $host['src'], PROTO_CURRENT );
					$proof['localRendition'] = MediaSourceLookup::hasLocalRendition(
						$file, $host['src'], $host['width'], $host['page'] );
				} catch ( \Throwable ) {
					$proof['handlerRefused'] = true;
				}
			}
			$result['hosts'][] = $proof;
		}
		echo 'LAYERS_E2E_MEDIA_ADMISSION=' . json_encode( $result, JSON_THROW_ON_ERROR ) . PHP_EOL;
	}
}
