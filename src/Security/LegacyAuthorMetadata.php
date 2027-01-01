<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Security;

use MediaWiki\Block\HideUserUtils;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;

/** Legacy author fields are response metadata, with the same account privacy as shared history. */
final class LegacyAuthorMetadata {
	/**
	 * Redact hidden account identities, preserving all stored author and layer-set data.
	 * Query the native visibility rules on the primary before returning the metadata.
	 *
	 * @param array[] $groups Groups of metadata rows
	 * @param array<string,string|null> $fields ID fields and corresponding name fields, when present
	 * @param string $fallback Existing localized unknown-user label
	 * @return array[] Response groups with only the author fields enriched or redacted
	 */
	public static function protect( array $groups, array $fields, string $fallback ): array {
		$ids = [];
		$nameIds = [];
		foreach ( $groups as $rows ) {
			foreach ( $rows as $row ) {
				foreach ( $fields as $field => $nameField ) {
					$id = (int)( $row[$field] ?? 0 );
					if ( $id > 0 ) {
						$ids[$id] = true;
						if ( $nameField !== null ) {
							$nameIds[$id] = true;
						}
					}
				}
			}
		}
		$visible = self::visibleNames( array_keys( $ids ), $nameIds );
		foreach ( $groups as &$rows ) {
			foreach ( $rows as &$row ) {
				foreach ( $fields as $field => $nameField ) {
					if ( !array_key_exists( $field, $row ) ) {
						continue;
					}
					$id = (int)$row[$field];
					if ( $id > 0 && !array_key_exists( $id, $visible ) ) {
						$row[$field] = 0;
					}
					if ( $nameField !== null ) {
						$row[$nameField] = $visible[$id] ?? $fallback;
					}
				}
			}
			unset( $row );
		}
		unset( $rows );
		return $groups;
	}

	/** @return array<int,string|null> Visible IDs and their names, if requested. */
	private static function visibleNames( array $ids, array $nameIds ): array {
		if ( !$ids ) {
			return [];
		}
		try {
			$services = MediaWikiServices::getInstance();
			$names = array_fill_keys( $ids, null );
			$factory = $services->getUserFactory();
			foreach ( array_keys( $nameIds ) as $id ) {
				$user = $factory->newFromId( $id );
				$user->load();
				$names[$id] = $user->isRegistered() ? $user->getName() : null;
			}
			// Apply core's current visibility filter after loading names. The shared
			// history's privacy policy applies to every reader, including administrators.
			$db = $services->getConnectionProvider()->getPrimaryDatabase();
			$shown = $db->newSelectQueryBuilder()->select( 'user_id' )->from( 'user' )
				->where( [ 'user_id' => $ids ] )
				->andWhere( $services->getHideUserUtils()->getExpression(
					$db, 'user_id', HideUserUtils::SHOWN_USERS ) )
				->caller( __METHOD__ )->fetchFieldValues();
			return array_intersect_key( $names, array_fill_keys( array_map( 'intval', $shown ), true ) );
		} catch ( \Throwable $e ) {
			// Unknown visibility cannot authorize an account identifier or name.
			LoggerFactory::getInstance( 'Layers' )->warning( 'Legacy author visibility unavailable.' );
			return [];
		}
	}
}
