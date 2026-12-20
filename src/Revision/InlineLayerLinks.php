<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Extension\Layers\Validation\LayerLinkValidator;
use MediaWiki\MainConfigNames;
use MediaWiki\MediaWikiServices;
use MediaWiki\Title\Title;

/** Derive anchor attributes for an authorized inline read. Never persist resolved URLs in a snapshot. */
final class InlineLayerLinks {
	public function __construct( private MediaWikiServices $services ) {
	}

	/** Resolve distinct targets once across all visible bindings of this exact revision. */
	public function attach( array $bundles, Title $owner ): array {
		$targets = [];
		foreach ( $bundles as $key => $bundle ) {
			foreach ( $bundle['surface']['layers'] as $layer ) {
				$link = $layer['link'] ?? null;
				if ( is_string( $link ) && $link !== '' && ( $layer['visible'] ?? true ) &&
					!in_array( $layer['type'], [ 'group', 'blur' ], true )
				) {
					$targets[$link][] = [ $key, $layer['id'] ];
				}
			}
		}
		if ( !$targets ) {
			return $bundles;
		}

		$utils = $this->services->getUrlUtils();
		$protocols = $utils->validProtocols();
		$validator = new LayerLinkValidator( $protocols );
		$titles = [];
		$resolved = [];
		foreach ( array_keys( $targets ) as $key ) {
			// PHP casts numeric page titles to integer array keys.
			$link = (string)$key;
			if ( !$validator->validate( $link )['valid'] ) {
				continue;
			}
			if ( preg_match( '/^(?:' . $protocols . ')/i', $link ) ) {
				$resolved[$key] = $this->external( $link, $owner );
				continue;
			}
			$title = $this->services->getTitleFactory()->newFromText( $link );
			if ( !$title ) {
				continue;
			}
			if ( $title->isExternal() ) {
				$url = $title->getLinkURL();
				if ( is_string( $url ) && $validator->validate( $url )['valid'] &&
					preg_match( '/^(?:' . $protocols . ')/i', $url )
				) {
					$resolved[$key] = $this->external( $url, $owner );
				}
			} else {
				$titles[$key] = $title;
			}
		}
		if ( $titles ) {
			$batch = $this->services->getLinkBatchFactory()->newLinkBatch();
			foreach ( $titles as $title ) {
				if ( $title->canExist() && $title->getDBkey() !== '' ) {
					$batch->addObj( $title );
				}
			}
			$batch->execute();
			foreach ( $titles as $key => $title ) {
				$missing = $title->getDBkey() !== '' && !$title->isKnown();
				$resolved[$key] = [
					'href' => $title->getLinkURL( $missing ? [ 'action' => 'edit', 'redlink' => 1 ] : [] ),
					'missing' => $missing,
					'external' => false,
					'rel' => '',
					'target' => '',
				];
			}
		}
		foreach ( $resolved as $key => $attributes ) {
			foreach ( $targets[$key] as [ $binding, $id ] ) {
				$bundles[$binding]['links'][] = [ 'id' => $id ] + $attributes;
			}
		}
		return $bundles;
	}

	/** Match the wiki's external link policy without parsing any layer text as wikitext. */
	private function external( string $href, Title $owner ): array {
		$config = $this->services->getMainConfig();
		$target = (string)$config->get( MainConfigNames::ExternalLinkTarget );
		$rel = [];
		if ( $config->get( MainConfigNames::NoFollowLinks ) &&
			!in_array( $owner->getNamespace(), $config->get( MainConfigNames::NoFollowNsExceptions ), true ) &&
			!$this->services->getUrlUtils()->matchesDomainList(
				$href, $config->get( MainConfigNames::NoFollowDomainExceptions )
			)
		) {
			$rel[] = 'nofollow';
		}
		if ( !in_array( $target, [ '', '_self', '_parent', '_top' ], true ) ) {
			$rel[] = 'noreferrer';
			$rel[] = 'noopener';
		}
		return [
			'href' => $href,
			'missing' => false,
			'external' => true,
			'rel' => implode( ' ', $rel ),
			'target' => $target,
		];
	}
}
