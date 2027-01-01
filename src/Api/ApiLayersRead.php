<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiMain;
use MediaWiki\Api\ApiResult;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PageReadService;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\Title\TitleFactory;

/** Exact-revision read API with private, authority-specific responses. */
class ApiLayersRead extends ApiBase {
	private PageReadService $reader;
	private TitleFactory $titles;
	private ?PageOwnedScope $scope;
	/** @var callable|null (Title, int, string[], Authority): array Authorized bound surfaces keyed by binding */
	private $boundReader;
	/** @var callable|null Authorized full-size viewer reader */
	private $viewerReader;
	/** @var callable|null Exact PDF editor page preparation */
	private $pdfEditorReader;

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @param PageReadService $reader
	 * @param TitleFactory $titles
	 * @param PageOwnedScope|null $scope Pages taking part; null permits none
	 * @param callable|null $boundReader Pilot binding reader; binding requests fail without it
	 * @param int $bindingMaxAge Retained constructor parameter; binding reads are private
	 * @param callable|null $viewerReader Exact owner/revision/anchor viewer composition
	 * @param callable|null $pdfEditorReader Exact owner/revision/anchor/target editor preparation
	 */
	public function __construct( ApiMain $main, string $name, PageReadService $reader,
		TitleFactory $titles, ?PageOwnedScope $scope = null, ?callable $boundReader = null,
		int $bindingMaxAge = 0, ?callable $viewerReader = null, ?callable $pdfEditorReader = null
	) {
		parent::__construct( $main, $name );
		if ( $main->getRequest()->getVal( 'editorpage' ) !== null ) {
			$main->setCacheMode( 'private' );
			$main->setCacheMaxAge( 0 );
		}
		$this->reader = $reader;
		$this->titles = $titles;
		$this->scope = $scope;
		$this->boundReader = $boundReader;
		$this->viewerReader = $viewerReader;
		$this->pdfEditorReader = $pdfEditorReader;
	}

	public function execute() {
		// Apply to failures too; request-selected maxage must never make this user-dependent read public.
		$this->getMain()->setCacheMode( 'private' );
		$this->getMain()->setCacheMaxAge( 0 );
		$params = $this->extractRequestParams();
		$owner = $this->titles->newFromText( $params['owner'] );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() ||
			!$this->scope || !$this->scope->includes( $owner )
		) {
			$this->dieWithError( 'layers-revision-unavailable', 'layers-revision-unavailable' );
		}
		// Viewer/editor metadata shares the information budget, not PDF source-render capacity.
		if ( !( new RateLimiter() )->checkRateLimit( $this->getUser(), 'info' ) ) {
			$this->dieWithError( 'apierror-ratelimited', 'ratelimited' );
		}
		try {
			$exactSource = $params['exactsource'];
			$archivePreview = $params['archivepreview'];
			$snapshotOnly = $params['snapshotonly'];
			if ( ( $params['viewpage'] !== null && !$params['viewer'] ) ||
				( $exactSource && $params['binding'] === null ) ||
				( $archivePreview && ( !$exactSource || !$params['viewer'] ) ) ||
				( $snapshotOnly && ( $params['binding'] !== null || $params['viewer'] || $params['controls'] ||
					$params['editorpage'] !== null || $exactSource || $archivePreview ) )
			) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			if ( $params['editorpage'] !== null ) {
				if ( !$this->pdfEditorReader || count( $params['binding'] ?? [] ) !== 1 ||
					$params['viewer'] || $params['controls']
				) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				$arguments = [ $owner, $params['revid'], $params['binding'][0],
					$params['editorpage'], $this->getAuthority() ];
				if ( $exactSource ) {
					$arguments[] = true;
				}
				$editor = ( $this->pdfEditorReader )( ...$arguments );
				$this->getResult()->addValue( null, $this->getModuleName(), [ 'editor' => $editor ] );
				return;
			}
			if ( $params['viewer'] ) {
				if ( !$this->viewerReader || count( $params['binding'] ?? [] ) !== 1 ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				$arguments = [ $owner, $params['revid'], $params['binding'][0], $this->getAuthority() ];
				if ( $params['viewpage'] !== null || $exactSource ) {
					$arguments[] = $params['viewpage'];
				}
				if ( $exactSource ) {
					$arguments[] = true;
				}
				if ( $archivePreview ) {
					$arguments[] = true;
				}
				$viewer = ( $this->viewerReader )( ...$arguments );
				$this->getResult()->addValue( null, $this->getModuleName(), [ 'viewer' => $viewer ] );
				return;
			}
			if ( $params['controls'] && $params['binding'] === null ) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			if ( $params['binding'] !== null ) {
				if ( !$this->boundReader ) {
					throw new \DomainException( 'layers-revision-unavailable' );
				}
				// Unavailable, foreign and malformed bindings are omitted rather than distinguished.
				$arguments = [ $owner, $params['revid'], $params['binding'],
					$this->getAuthority(), $params['controls'] ];
				if ( $exactSource ) {
					$arguments[] = true;
				}
				$bindings = ( $this->boundReader )( ...$arguments );
				$bindings[ApiResult::META_TYPE] = 'assoc';
				$this->getResult()->addValue( null, $this->getModuleName(), [ 'bindings' => $bindings ] );
				// The current revision may later be hidden or lose read access.
				// Keep this response private so every request rechecks access.
				return;
			}
			$bundle = $snapshotOnly ? $this->reader->read( $owner, $params['revid'], $this->getAuthority(),
				null, null, false ) : $this->reader->read( $owner, $params['revid'], $this->getAuthority() );
		} catch ( \DomainException $e ) {
			$this->dieWithError( 'layers-revision-unavailable', 'layers-revision-unavailable' );
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned read failed.', [ 'exception' => $e ] );
			$this->dieWithError( 'layers-reading-failed', 'layers-reading-failed' );
		}
		$this->getResult()->addValue( null, $this->getModuleName(), $bundle );
	}

	/** @return array */
	public function getAllowedParams() {
		return [
			'owner' => [ self::PARAM_TYPE => 'string', self::PARAM_REQUIRED => true, self::PARAM_MAX_BYTES => 512 ],
			'revid' => [ self::PARAM_TYPE => 'integer', self::PARAM_REQUIRED => true,
				self::PARAM_MIN => 1, self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ],
			'binding' => [ self::PARAM_TYPE => 'string', self::PARAM_ISMULTI => true,
				self::PARAM_ISMULTI_LIMIT1 => 50, self::PARAM_ISMULTI_LIMIT2 => 50, self::PARAM_MAX_BYTES => 128 ],
			'viewer' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'controls' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'exactsource' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'snapshotonly' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'archivepreview' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'viewpage' => [ self::PARAM_TYPE => 'integer', self::PARAM_MIN => 1,
				self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ],
			'editorpage' => [ self::PARAM_TYPE => 'integer', self::PARAM_MIN => 1,
				self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ]
		];
	}
}
