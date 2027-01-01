<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiMain;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfEditorReadService;
use MediaWiki\Extension\Layers\Security\RateLimiter;

/** Exact native missing-PDF page admission. Read-only; does not authorize publication. */
class ApiLayersPdfCreationRead extends ApiBase {
	public function __construct( ApiMain $main, string $name,
		private PageMissingPdfEditorReadService $reader
	) {
		parent::__construct( $main, $name );
		$this->makePrivate();
	}

	public function execute() {
		$this->makePrivate();
		if ( !$this->getRequest()->wasPosted() ) {
			$this->dieWithError( [ 'apierror-mustbeposted', $this->getModuleName() ], 'mustbeposted' );
		}
		$params = $this->extractRequestParams();
		if ( !( new RateLimiter() )->checkRateLimit( $this->getUser(), 'render' ) ) {
			$this->dieWithError( 'apierror-ratelimited', 'ratelimited' );
		}
		try {
			$preparation = $this->reader->read( $params['pageid'], $params['baserevid'],
				$params['embedstart'], $params['embedtext'], $params['pdfpage'], $this->getAuthority(),
				$params['sourcekey'] );
			if ( $params['exacttext'] ) {
				// ASCII JSON retains literal saved values through native API formatting.
				$payload = json_encode( $preparation, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION );
				if ( !$this->getResult()->addValue( null, $this->getModuleName(),
					[ 'version' => 1, 'data' => $payload ] ) ) {
					throw new \DomainException();
				}
				return;
			}
		} catch ( \Throwable $error ) {
			$this->dieWithError( 'layers-revision-unavailable', 'layers-revision-unavailable' );
		}
		$this->getResult()->addValue( null, $this->getModuleName(), $preparation );
	}

	private function makePrivate(): void {
		$this->getMain()->setCacheMode( 'private' );
		$this->getMain()->setCacheMaxAge( 0 );
	}

	/** @return array */
	public function getAllowedParams() {
		$integer = [ self::PARAM_TYPE => 'integer', self::PARAM_REQUIRED => true,
			self::PARAM_MIN => 1, self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ];
		return [
			'exacttext' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'pageid' => $integer, 'baserevid' => $integer,
			'embedstart' => array_replace( $integer, [ self::PARAM_MIN => 0 ] ),
			'embedtext' => [ self::PARAM_TYPE => 'raw', self::PARAM_REQUIRED => true,
				self::PARAM_MAX_BYTES => DocumentSchema::MAX_BYTES ],
			'pdfpage' => array_replace( $integer, [ self::PARAM_MAX => DocumentSchema::MAX_SURFACES ] ),
			'sourcekey' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 64 ]
		];
	}

	/** @return bool */
	public function mustBePosted() {
		return true;
	}
}
