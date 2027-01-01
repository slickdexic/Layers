<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\E2E;

use MediaWiki\MediaWikiServices;
use RuntimeException;

/** Failure-only read of the exact hosted history fixture's native cache policy and page identity. */
final class HostedHistoryCacheState {
	public static function printWitness(): void {
		$p = json_decode( (string)getenv( 'LAYERS_E2E_HISTORY_CACHE_STATE' ), true );
		if ( PHP_SAPI !== 'cli' || !defined( 'LAYERS_E2E_HOSTED_HISTORY' ) || LAYERS_E2E_HOSTED_HISTORY !== true ||
			!is_array( $p ) ||
			!preg_match(
				'/^layers_m4_history_(migrated|shared|copy)_[0-9]+_[0-9]+_[a-f0-9]{12}$/D',
				$p['site'] ?? ''
			) ||
			!preg_match(
				'/^Layers_browser_acceptance_[a-z0-9]+_(inline|journey|fileadopt|copy)$/D',
				$p['owner'] ?? ''
			) ||
			!is_int( $p['pageId'] ?? null ) || $p['pageId'] < 1 ||
			!preg_match( '/^[a-f0-9]{64}$/D', $p['digest'] ?? '' )
		) {
			throw new RuntimeException( 'Hosted history cache witness identity refused' );
		}
		$identity = \wfLayersE2eHistoryIdentity();
		if ( $identity[0] !== $p['site'] ||
			!hash_equals( $p['digest'], hash( 'sha256', implode( '|', $identity ) ) ) ) {
			throw new RuntimeException( 'Hosted history native identity refused' );
		}
		$services = MediaWikiServices::getInstance();
		$config = $services->getMainConfig();
		$db = $services->getDBLoadBalancerFactory()->getReplicaDatabase();
		if ( $db->getType() !== 'sqlite' ||
			!str_starts_with( (string)realpath( $db->getDbFilePath() ), '/tmp/' . $p['site'] . '/db/' ) ) {
			throw new RuntimeException( 'Hosted history native database refused' );
		}
		$row = $db->newSelectQueryBuilder()->select( [
			'page_id', 'page_title', 'page_namespace', 'page_touched', 'page_latest'
		] )
			->from( 'page' )->where( [ 'page_id' => $p['pageId'] ] )->caller( __METHOD__ )->fetchRow();
		if ( !$row || (int)$row->page_id !== $p['pageId'] || (int)$row->page_namespace !== NS_MAIN ||
			$row->page_title !== $p['owner'] ||
			!preg_match( '/^[0-9]{14}$/D', $row->page_touched ) || (int)$row->page_latest < 1
		) {
			throw new RuntimeException( 'Hosted history native page refused' );
		}
		echo 'LAYERS_E2E_HISTORY_CACHE_STATE=' . json_encode( [ 'available' => true, 'nativeIdentityExact' => true,
			'pageId' => (int)$row->page_id, 'latest' => (int)$row->page_latest, 'touched' => $row->page_touched,
			'mainCacheDisabled' => $config->get( 'MainCacheType' ) === CACHE_NONE,
			'parserCacheDisabled' => $config->get( 'ParserCacheType' ) === CACHE_NONE ], JSON_THROW_ON_ERROR ) . "\n";
	}
}
