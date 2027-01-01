<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\Rest\Handler;
use MediaWiki\Rest\RequestInterface;
use MediaWiki\Rest\ResponseFactory;
use MediaWiki\Session\Session;
use ReflectionMethod;

/** Initialize a native REST fixture after its route context is set. */
final class RestHandlerTestInitialization {
	public static function forRequest( Handler $handler, MediaWikiServices $services, Authority $authority,
		Session $session, RequestInterface $request
	): void {
		$formatter = $services->getMessageFormatterFactory()->getTextFormatter( 'en' );
		$responseFactory = new ResponseFactory( [ 'en' => $formatter ] );
		$hooks = $services->getHookContainer();
		// MediaWiki 1.47 supplies the response factory at request execution instead.
		if ( ( new ReflectionMethod( Handler::class, 'initForExecute' ) )->getNumberOfParameters() === 2 ) {
			$handler->initServices( $authority, $hooks );
			$handler->initSession( $session );
			$handler->initForExecute( $request, $responseFactory );
			return;
		}
		$handler->initServices( $authority, $responseFactory, $hooks );
		$handler->initSession( $session );
		$handler->initForExecute( $request );
	}
}
