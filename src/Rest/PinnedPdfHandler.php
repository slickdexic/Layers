<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Rest;

use MediaWiki\Extension\Layers\Revision\LegacySourceCapture;
use MediaWiki\Extension\Layers\Revision\PinnedImageSource;
use MediaWiki\Extension\Layers\Revision\PinnedPdfSource;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Rest\Handler;
use MediaWiki\Rest\ResponseInterface;
use MediaWiki\Rest\StringStream;
use MediaWiki\Title\TitleFactory;
use MediaWiki\User\UserFactory;
use Wikimedia\Message\MessageValue;

/** Private, verified media responses for authorized layers and stored source identities. */
class PinnedPdfHandler extends Handler {
	private PinnedPdfSource|LegacySourceCapture $source;
	private TitleFactory $titles;
	private UserFactory $users;
	private RateLimiter $limiter;

	public function __construct( PinnedPdfSource|LegacySourceCapture $source, TitleFactory $titles,
		UserFactory $users, RateLimiter $limiter
	) {
		$this->source = $source;
		$this->titles = $titles;
		$this->users = $users;
		$this->limiter = $limiter;
	}

	/** The selected owner and source are authorized explicitly, including on private wikis. */
	public function needsReadAccess(): bool {
		return false;
	}

	/** @inheritDoc */
	public function needsWriteAccess() {
		return false;
	}

	/** Conditional handling occurs inside execute after fresh source authorization. */
	public function checkPreconditions(): ?ResponseInterface {
		return null;
	}

	/** Validate inside execute so every endpoint refusal receives the same private response policy. */
	public function getParamSettings(): array {
		return [];
	}

	/** @inheritDoc */
	public function execute() {
		$capture = null;
		try {
			$method = $this->getRequest()->getMethod();
			if ( $method !== 'GET' && $method !== 'HEAD' ) {
				$response = $this->unavailable( 405 );
				$response->setHeader( 'Allow', 'GET, HEAD' );
				return $response;
			}
			$query = $this->getRequest()->getQueryParams();
			$legacy = $this->source instanceof LegacySourceCapture;
			$allowed = $legacy ? [ 'filename', 'id', 'sha1' ] : [ 'owner', 'revid', 'binding' ];
			$optional = [ 'maxage', 'smaxage' ];
			if ( !$this->source instanceof PinnedImageSource ) {
				$optional[] = 'archivepreview';
			}
			if ( $legacy ) {
				$optional[] = 'sourcewitness';
			}
			foreach ( $query as $name => $value ) {
				if ( !in_array( $name, array_merge( $allowed, $optional ), true ) ||
					!is_string( $value )
				) {
					return $this->unavailable();
				}
			}
			[ $titleKey, $idKey, $identityKey ] = $allowed;
			$witness = $query['sourcewitness'] ?? null;
			$archivePreview = isset( $query['archivepreview'] );
			if ( ( $witness !== null && !preg_match( '/\A[0-9a-f]{64}\z/', $witness ) ) ||
				( $archivePreview && ( $query['archivepreview'] !== '1' || $witness !== null ) ) ||
				!isset( $query[$titleKey] ) || !isset( $query[$idKey] ) || !isset( $query[$identityKey] ) ||
				strlen( $query[$titleKey] ) > 512 || strlen( $query[$identityKey] ) > 128 ||
				!preg_match( '/^[1-9][0-9]{0,9}$/D', $query[$idKey] ) ||
				(int)$query[$idKey] > 2147483647
			) {
				return $this->unavailable();
			}
			$owner = $legacy ? $this->titles->makeTitleSafe( NS_FILE, $query[$titleKey] ) :
				$this->titles->newFromText( $query[$titleKey] );
			if ( !$owner || !$owner->canExist() || $owner->isExternal() || $owner->hasFragment() ) {
				return $this->unavailable();
			}
			$user = $this->users->newFromUserIdentity( $this->getAuthority()->getUser() );
			if ( !$this->limiter->checkRateLimit( $user, 'pdf-view' ) ) {
				return $this->unavailable( 429, 'layers-rate-limited' );
			}
			if ( $this->source instanceof LegacySourceCapture ) {
				[ $capture, $mime ] = $this->source->capture( $owner, (int)$query[$idKey], $query[$identityKey],
					$this->getAuthority(), $witness, $archivePreview );
			} elseif ( $this->source instanceof PinnedImageSource ) {
				[ $capture, $mime ] = $this->source->captureImage( $owner, (int)$query[$idKey], $query[$identityKey],
					$this->getAuthority() );
			} else {
				$capture = $this->source->capture( $owner, (int)$query[$idKey], $query[$identityKey],
					$this->getAuthority(), $archivePreview );
				$mime = 'application/pdf';
			}
			foreach ( [ 'If-Match', 'If-None-Match', 'If-Modified-Since', 'If-Unmodified-Since' ] as $header ) {
				if ( $this->getRequest()->getHeaderLine( $header ) !== '' ) {
					$capture->close();
					return $this->unavailable( 400 );
				}
			}
			$response = $this->getResponseFactory()->create();
			$response->setHeader( 'Content-Type', $mime );
			$response->setHeader( 'Content-Disposition', 'inline' );
			$response->setHeader( 'Content-Length', (string)$capture->getLength() );
			$response->setHeader( 'Accept-Ranges', 'none' );
			$response->setBody( $capture->toResponseBody() );
			// Range/If-Range are intentionally ignored: verified full-body 200 only.
			$this->privacy( $response );
			return $response;
		} catch ( \Throwable $exception ) {
			if ( $capture ) {
				$capture->close();
			}
			return $this->unavailable();
		}
	}

	/** Recheck at final native response admission and override session cache-header replacement. */
	public function applyCacheControl( ResponseInterface $response ) {
		$body = $response->getBody();
		if ( $body instanceof PinnedPdfResponseBody ) {
			try {
				$body->assertCanDeliver();
			} catch ( \Throwable $exception ) {
				$body->close();
				$failure = $this->unavailable();
				$response->setStatus( $failure->getStatusCode() );
				$response->setBody( $failure->getBody() );
				$response->setHeader( 'Content-Type', $failure->getHeaderLine( 'Content-Type' ) );
				foreach ( [ 'Content-Length', 'Content-Disposition', 'Accept-Ranges' ] as $header ) {
					$response->removeHeader( $header );
				}
			}
		}
		parent::applyCacheControl( $response );
		$this->privacy( $response );
		if ( $this->getRequest()->getMethod() === 'HEAD' ) {
			$response->getBody()->close();
			$response->setBody( new StringStream( '' ) );
		}
	}

	private function unavailable( int $status = 404,
		string $message = 'layers-revision-unavailable'
	): ResponseInterface {
		$response = $this->getResponseFactory()->createLocalizedHttpError( $status, new MessageValue( $message ) );
		$this->privacy( $response );
		return $response;
	}

	private function privacy( ResponseInterface $response ): void {
		PinnedPdfResponseHeaders::apply( $response );
	}
}
