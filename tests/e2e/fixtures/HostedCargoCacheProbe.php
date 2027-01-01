<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\E2E;

use DOMDocument;
use DOMXPath;
use MediaWiki\Extension\Layers\Hooks\DrawingFields;
use MediaWiki\MediaWikiServices;
use MediaWiki\Page\PageRecord;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\User\User;
use RuntimeException;
use Wikimedia\Rdbms\IDBAccessObject;

/** Read-only witness for the dedicated hosted Cargo cache fixture. */
final class HostedCargoCacheProbe {
	private static function requireProof( bool $condition ): void {
		if ( !$condition ) {
			throw new RuntimeException( 'Native Cargo cache witness identity refused' );
		}
	}

	/** Only the fixed synthetic values can enter the public diagnostic receipt. */
	private static function category( string $text ): string {
		return match ( trim( $text ) ) {
			'17 psi' => 'initial', '29 psi' => 'changed', '51 psi' => 'restored',
			'No row' => 'missing', '' => 'blank', default => 'other'
		};
	}

	/**
	 * @param ParserOutput|false|null $output
	 * @return array
	 */
	private static function outputWitness( $output ): array {
		if ( !$output instanceof ParserOutput ) {
			return [ 'available' => false ];
		}
		$fields = [];
		foreach ( array_keys( $output->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [] ) as $key ) {
			$entry = json_decode( (string)$key, true );
			if ( is_array( $entry ) && count( $entry ) === 3 && $entry[0] === 'cargo_cache_probe' &&
				in_array( $entry[1], [ 'reading', 'blank', 'unknown' ], true ) && is_string( $entry[2] )
			) {
				$fields[$entry[1]][] = self::category( $entry[2] );
			}
		}
		$stock = null;
		$html = $output->getContentHolderText();
		if ( $html !== '' && strlen( $html ) <= 1048576 ) {
			$document = new DOMDocument();
			$prior = libxml_use_internal_errors( true );
			try {
				if ( $document->loadHTML( $html, LIBXML_NONET ) ) {
					$nodes = ( new DOMXPath( $document ) )->query( '//*[@id="layers-cargo-cache-stock"]' );
					if ( $nodes && $nodes->length === 1 ) {
						$stock = self::category( $nodes->item( 0 )->textContent );
					}
				}
			} finally {
				libxml_clear_errors();
				libxml_use_internal_errors( $prior );
			}
		}
		return [ 'available' => true, 'revision' => $output->getCacheRevisionId(),
			'cacheTime' => $output->hasCacheTime() ? $output->getCacheTime() : null,
			'stock' => $stock, 'fields' => $fields ];
	}

	/** Entry point for the fixed hosted maintenance command. No write methods. */
	public static function printWitness(): void {
		$p = json_decode( (string)getenv( 'LAYERS_E2E_CARGO_CACHE_PROBE' ), true );
		self::requireProof( PHP_SAPI === 'cli' && defined( 'LAYERS_E2E_HOSTED_PROVIDER' ) &&
			LAYERS_E2E_HOSTED_PROVIDER === true && is_array( $p ) &&
			preg_match( '/^layers_m44_cargoonly_[0-9]+_[0-9]+_[a-f0-9]{12}$/D', $p['site'] ?? '' ) === 1 &&
			preg_match( '/^LayersM44[a-f0-9]{12}$/D', $p['batch'] ?? '' ) === 1 &&
			( $p['actor'] ?? '' ) === 'Provider Test Editor' &&
			( $p['owner'] ?? '' ) === $p['batch'] . ' Cargo cache owner' &&
			( $p['source'] ?? '' ) === $p['batch'] . ' Cargo cache source' &&
			is_int( $p['pageId'] ?? null ) && $p['pageId'] > 0 &&
			is_int( $p['sourcePageId'] ?? null ) && $p['sourcePageId'] > 0 && $p['pageId'] !== $p['sourcePageId'] &&
			is_int( $p['revision'] ?? null ) && $p['revision'] > 0 &&
			is_int( $p['sourceRevision'] ?? null ) && $p['sourceRevision'] > 0 &&
			preg_match( '/^[a-f0-9]{64}$/D', $p['identity'] ?? '' ) === 1 );
		$identity = \wfLayersE2eProviderIdentity();
		self::requireProof( $identity[0] === $p['site'] &&
			hash_equals( $p['identity'], hash( 'sha256', implode( '|', $identity ) ) ) );
		$db = \CargoUtils::getDB();
		$main = \CargoUtils::getMainDBForRead();
		$root = '/tmp/' . $p['site'];
		self::requireProof( $db->getType() === 'sqlite' &&
			realpath( $db->getDbFilePath() ) === $root . '/db/sop.sqlite' &&
			$main->getType() === 'sqlite' &&
			str_starts_with( (string)realpath( $main->getDbFilePath() ), $root . '/db/' ) &&
			realpath( $main->getDbFilePath() ) !== realpath( $db->getDbFilePath() ) );
		$s = MediaWikiServices::getInstance();
		$config = $s->getMainConfig();
		self::requireProof( $config->get( 'ParserCacheType' ) === CACHE_DB &&
			$config->get( 'MainCacheType' ) === CACHE_DB );
		$pages = [];
		foreach ( [ [ 'pageId', 'owner', 'revision' ], [ 'sourcePageId', 'source', 'sourceRevision' ] ] as $keys ) {
			[ $id, $title, $revision ] = $keys;
			$row = $main->newSelectQueryBuilder()->select( [
				'page_id', 'page_title', 'page_namespace', 'page_touched', 'page_latest'
			] )
				->from( 'page' )->where( [ 'page_id' => $p[$id] ] )->caller( __METHOD__ )->fetchRow();
			self::requireProof( $row && (int)$row->page_id === $p[$id] && (int)$row->page_namespace === NS_MAIN &&
				$row->page_title === str_replace( ' ', '_', $p[$title] ) && (int)$row->page_latest === $p[$revision] );
			$pages[$id] = [ 'revision' => (int)$row->page_latest, 'touched' => $row->page_touched ];
		}
		$rows = [];
		foreach ( $db->newSelectQueryBuilder()->select( [ '_pageID', 'Reading' ] )->from( 'M44Sop' )
			->where( [ 'Batch' => $p['batch'] ] )->caller( __METHOD__ )->fetchResultSet() as $row ) {
			self::requireProof( (int)$row->_pageID === $p['sourcePageId'] );
			$rows[] = self::category( (string)$row->Reading );
		}
		$backlinks = $main->newSelectQueryBuilder()->select( 'COUNT(*)' )->from( 'cargo_backlinks' )
			->where( [ 'cbl_query_page_id' => $p['pageId'], 'cbl_result_page_id' => $p['sourcePageId'] ] )
			->caller( __METHOD__ )->fetchField();
		$page = $s->getPageStore()->getPageById( $p['pageId'], IDBAccessObject::READ_LATEST );
		$user = User::newFromName( $p['actor'] );
		self::requireProof( $page instanceof PageRecord && $page->getLatest() === $p['revision'] &&
			$page->getTouched() === $pages['pageId']['touched'] && $user instanceof User && $user->isRegistered() );
		$options = ParserOptions::newFromUser( $user );
		$cache = $s->getParserCache();
		$result = [ 'nativeIdentityExact' => true, 'pages' => $pages, 'sqlRows' => $rows,
			'backlinksIgnored' => (bool)$config->get( 'CargoIgnoreBacklinks' ),
			'backlinks' => (int)$backlinks, 'currentCache' => self::outputWitness( $cache->get( $page, $options ) ),
			'outdatedCache' => self::outputWitness( $cache->get( $page, $options, true ) ) ];
		echo 'LAYERS_E2E_CARGO_CACHE=' . json_encode( $result, JSON_THROW_ON_ERROR ) . "\n";
	}
}
