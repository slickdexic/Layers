<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiMain;
use MediaWiki\Context\RequestContext;
use MediaWiki\Request\FauxRequest;

/** Resolve the public parser marker through the registered private reader during native regressions. */
trait DeferredLegacyEmbedFixture {
	private function deferredPayload( array $attributes ): string {
		$this->assertEmpty( $attributes['data-layer-data'] ?? '', 'Shared HTML must not contain saved layer payload' );
		$this->assertEmpty( $attributes['data-layer-setname'] ?? '', 'Shared HTML must not contain the resolved saved name' );
		if ( ( $attributes['data-layers-deferred'] ?? '' ) !== '1' ||
			( $attributes['data-layers-large'] ?? '' ) !== '1' ) {
			return '';
		}
		$params = [
			'action' => 'layersinfo',
			'filename' => $attributes['data-file-name'],
			'page' => (int)( ( $attributes['data-page'] ?? '' ) ?: 1 ),
			'sourcewitness' => $attributes['data-layers-source'],
		];
		$this->assertMatchesRegularExpression( '/\A[0-9a-f]{64}\z/', $params['sourcewitness'] );
		$intent = $attributes['data-layers-intent'];
		if ( str_starts_with( $intent, 'name:' ) ) {
			$params['setname'] = substr( $intent, 5 );
		}
		$context = new RequestContext();
		$context->setUser( $this->actor );
		$context->setRequest( new FauxRequest( $params ) );
		$api = new ApiMain( $context, true );
		$api->execute();
		$result = $api->getResult()->getResultData( null, [ 'Strip' => 'all' ] )['layersinfo'];
		$this->assertSame( $params['sourcewitness'], $result['sourceWitness'] );
		$this->assertSame( $params['page'], $result['page'] );
		if ( $result['layerset'] === null ) {
			$this->assertSame( 1, $result['setMissing'] );
			return '';
		}
		$data = $result['layerset']['data'];
		return json_encode( [
			'layers' => $data['layers'] ?? $data,
			'backgroundVisible' => (bool)( $data['backgroundVisible'] ?? true ),
			'backgroundOpacity' => $data['backgroundOpacity'] ?? 1,
			'baseWidth' => $result['baseWidth'],
			'baseHeight' => $result['baseHeight'],
		], JSON_THROW_ON_ERROR );
	}
}
