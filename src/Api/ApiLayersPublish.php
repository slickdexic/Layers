<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiMain;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec;
use MediaWiki\Extension\Layers\Revision\NewPageDrawing;
use MediaWiki\Extension\Layers\Revision\PageMissingImageViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PagePublicationService;
use MediaWiki\Extension\Layers\Revision\PageWorkingCopyImportPublicationService;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\Title\Title;
use MediaWiki\Title\TitleFactory;
use Wikimedia\Rdbms\IDBAccessObject;

/** Page revision publication API with native admission checks. */
class ApiLayersPublish extends ApiBase {
	private PagePublicationService $publisher;
	private TitleFactory $titles;
	private ?PageOwnedScope $scope;
	/** @var callable|null Lazy factory; omitted by older publication compositions. */
	private $importPublisherFactory;
	private ?PageOwnedPilot $pilot;

	private const PUBLIC_ERRORS = [
		'layers-owner-edit-denied', 'layers-invalid-publication-request',
		'layers-main-model-change-denied', 'layers-invalid-snapshot',
		'layers-source-unavailable', 'layers-edit-conflict', 'layers-revision-save-failed',
		'layers-admission-unauthorized', 'layers-slot-removal-denied', 'layers-content-not-renderable',
		'layers-edit-filtered', 'layers-working-copy-import-unavailable'
	];

	/**
	 * @param ApiMain $main
	 * @param string $name
	 * @param PagePublicationService $publisher
	 * @param TitleFactory $titles
	 * @param PageOwnedScope|null $scope Pages taking part; null permits none
	 * @param callable|null $importPublisherFactory Returns the native Import publication service on demand
	 * @param PageOwnedPilot|null $pilot Revalidates exact native and template creation before first Save
	 */
	public function __construct( ApiMain $main, string $name, PagePublicationService $publisher,
		TitleFactory $titles, ?PageOwnedScope $scope = null, ?callable $importPublisherFactory = null,
		?PageOwnedPilot $pilot = null
	) {
		parent::__construct( $main, $name );
		$this->publisher = $publisher;
		$this->titles = $titles;
		$this->scope = $scope;
		$this->importPublisherFactory = $importPublisherFactory;
		$this->pilot = $pilot;
	}

	public function execute() {
		if ( !$this->getRequest()->wasPosted() ) {
			$this->dieWithError( [ 'apierror-mustbeposted', $this->getModuleName() ], 'mustbeposted' );
		}
		$params = $this->extractRequestParams();
		$this->checkUserRightsAny( 'editlayers' );
		if ( $this->getUser()->pingLimiter( 'editlayers-save' ) ) {
			$this->dieWithError( 'apierror-ratelimited', 'ratelimited' );
		}
		$owner = $this->titles->newFromText( $params['owner'] );
		if ( !$owner || !$owner->canExist() || $owner->hasFragment() ) {
			$this->dieWithError( 'layers-invalid-publication-request', 'layers-invalid-publication-request' );
		}
		if ( !$this->scope || !$this->scope->includes( $owner ) ) {
			$this->dieWithError( 'layers-publication-disabled', 'layers-publication-disabled' );
		}
		try {
			$verifyCreation = $this->exactCreationVerifier( $owner, $params );
			if ( $verifyCreation === null && $params['templateselection'] !== null ) {
				if ( !$this->pilot || $params['maintext'] !== null || $params['pageid'] === null ||
					$owner->getArticleID( IDBAccessObject::READ_LATEST ) !== $params['pageid'] ||
					!str_starts_with( $params['templateselection'], CreationOverlayControls::TEMPLATE_SELECTION ) ) {
					throw new PublicationException( 'layers-invalid-publication-request' );
				}
				try {
					$init = $this->pilot->prepareBoundEditor( $params['pageid'], $params['baserevid'], 0,
						$params['templateselection'], $this->getAuthority() );
				} catch ( \DomainException $error ) {
					throw new PublicationException( 'layers-edit-conflict' );
				}
				$target = $init['pageOwned']['newSurface'] ?? null;
				$document = json_decode( $params['data'], true );
				$surfaces = $document['surfaces'] ?? null;
				$proposed = is_array( $surfaces ) && $target ?
					array_column( $surfaces, null, 'id' )[$target['id']] ?? null : null;
				if ( !$proposed || ( $proposed['label'] ?? null ) !== $target['label'] ||
					( $proposed['kind'] ?? null ) !== $target['kind'] ||
					JsonSnapshotCodec::encode( $proposed['source'] ?? null ) !==
						JsonSnapshotCodec::encode( $target['source'] ?? null )
				) {
					throw new PublicationException( 'layers-edit-conflict' );
				}
			}
			if ( $params['importsources'] !== null ) {
				if ( !$this->importPublisherFactory || $params['pageid'] === null || $params['baserevid'] < 1 ||
					$params['maintext'] !== null ||
					$owner->getArticleID( IDBAccessObject::READ_LATEST ) !== $params['pageid']
				) {
					throw new PublicationException( 'layers-working-copy-import-unavailable' );
				}
				try {
					$decoded = json_decode( $params['importsources'], false, 16, JSON_THROW_ON_ERROR );
					JsonSnapshotCodec::rejectDuplicateKeys( $params['importsources'] );
					if ( !is_array( $decoded ) || !$decoded || count( $decoded ) > 32 ) {
						throw new \InvalidArgumentException();
					}
					$sources = array_map( static function ( $descriptor ): array {
						if ( !$descriptor instanceof \stdClass ) {
							throw new \InvalidArgumentException();
						}
						return get_object_vars( $descriptor );
					}, $decoded );
				} catch ( \JsonException | \InvalidArgumentException $error ) {
					throw new PublicationException( 'layers-working-copy-import-unavailable' );
				}
				$importPublisher = ( $this->importPublisherFactory )();
				if ( !$importPublisher instanceof PageWorkingCopyImportPublicationService ) {
					throw new \LogicException( 'Invalid native Import publication composition' );
				}
				$id = $importPublisher->publish( $params['pageid'], $params['baserevid'], $params['data'],
					$sources, $this->getAuthority(), $params['summary'], $verifyCreation );
			} else {
				$id = $this->publisher->publish( $owner, $this->getAuthority(), $params['baserevid'],
					$params['data'], $params['summary'],
					$params['maintext'] !== null ? new WikitextContent( $params['maintext'] ) : null,
					$params['pageid'], null, $verifyCreation );
			}
		} catch ( PublicationException $e ) {
			$reason = in_array( $e->getMessage(),
				[ 'layers-owner-unavailable', 'layers-embedding-source-unavailable' ], true ) ?
				'layers-invalid-publication-request' : $e->getMessage();
			$code = in_array( $reason, self::PUBLIC_ERRORS, true ) ? $reason : 'layers-publication-failed';
			$this->dieWithError( $e->getUserMessage() ?? $code, $code );
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned publication failed.', [ 'exception' => $e ] );
			$this->dieWithError( 'layers-publication-failed', 'layers-publication-failed' );
		}
		$this->getResult()->addValue( null, $this->getModuleName(), [ 'result' => 'Success', 'revid' => $id ] );
	}

	/** Re-admit sourcekey-backed first Save and provide a fresh pre-commit source verifier. */
	private function exactCreationVerifier( Title $owner, array $params ): ?callable {
		$start = $params['creationstart'];
		$expected = $params['creationexpected'];
		$sourceKey = $params['creationsourcekey'];
		if ( $start === null && $expected === null && $sourceKey === null ) {
			return null;
		}
		if ( !$this->pilot || $start === null || !is_string( $expected ) || $expected === '' ||
			!mb_check_encoding( $expected, 'UTF-8' ) || !is_string( $sourceKey ) ||
			!preg_match( '/\\A[0-9a-f]{64}\\z/D', $sourceKey ) ||
			$params['maintext'] !== null || $params['pageid'] === null || $params['baserevid'] < 1 ||
			$owner->getArticleID( IDBAccessObject::READ_LATEST ) !== $params['pageid'] ) {
			throw new PublicationException( 'layers-invalid-publication-request' );
		}
		$template = str_starts_with( $expected, CreationOverlayControls::TEMPLATE_SELECTION );
		if ( $template ? ( $start !== 0 || $params['templateselection'] !== $expected ) :
			$params['templateselection'] !== null ) {
			throw new PublicationException( 'layers-invalid-publication-request' );
		}
		$pageId = $params['pageid'];
		$revisionId = $params['baserevid'];
		$authority = $this->getAuthority();
		try {
			$init = $this->pilot->prepareBoundEditorEntry( $pageId, $revisionId, $start, $expected,
				$authority, $sourceKey );
			$target = $init['pageOwned']['newSurface'] ?? null;
			if ( !$target || !in_array( $target['kind'], [ 'image', 'pdf' ], true ) ) {
				throw new \DomainException();
			}
		} catch ( \DomainException | \InvalidArgumentException $error ) {
			throw new PublicationException( 'layers-edit-conflict' );
		}
		try {
			$document = json_decode( $params['data'], true, 64, JSON_THROW_ON_ERROR );
			JsonSnapshotCodec::rejectDuplicateKeys( $params['data'] );
			if ( !is_array( $document['surfaces'] ?? null ) || !array_is_list( $document['surfaces'] ) ) {
				throw new \InvalidArgumentException();
			}
		} catch ( \InvalidArgumentException | \JsonException $error ) {
			throw new PublicationException( 'layers-invalid-snapshot' );
		}
		$this->assertCreationMembers( $pageId, $revisionId, $target, $document['surfaces'] );
		$services = MediaWikiServices::getInstance();
		$reader = $target['kind'] === 'pdf' ?
			new PageMissingPdfViewerReadService( $services, $this->pilot->getScope() ) :
			new PageMissingImageViewerReadService( $services, $this->pilot->getScope() );
		$verify = static function () use (
			$reader, $pageId, $revisionId, $start, $expected, $sourceKey, $authority
		): void {
			try {
				// No thumbnail preparation in this check; owner, selected occurrence and file are re-admitted.
				$reader->assertCurrentCreation( $pageId, $revisionId, $start, $expected, $sourceKey, $authority );
			} catch ( \DomainException $error ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
		};
		$verify();
		return $verify;
	}

	/** The created set must retain the exact source, including all members of a whole PDF. */
	private function assertCreationMembers( int $pageId, int $revisionId, array $target, array $surfaces ): void {
		$anchor = null;
		$matchedPdf = false;
		foreach ( $surfaces as $surface ) {
			if ( !is_array( $surface ) ) {
				throw new PublicationException( 'layers-invalid-snapshot' );
			}
			if ( ( $surface['id'] ?? null ) === $target['id'] ) {
				$anchor = $surface;
			}
			if ( $target['kind'] !== 'pdf' || !is_string( $surface['label'] ?? null ) ||
				( $surface['source']['fileTitle'] ?? null ) !== $target['source']['fileTitle'] ||
				DrawingName::key( $surface['label'] ) !== DrawingName::key( $target['label'] ) ) {
				continue;
			}
			$page = $surface['source']['page'] ?? null;
			if ( ( $surface['kind'] ?? null ) !== 'pdf' || !is_int( $page ) || $page < 1 ||
				( $surface['id'] ?? null ) !== NewPageDrawing::surfaceId( $pageId, $revisionId,
					$target['label'], $target['source']['fileTitle'], $page ) ||
				JsonSnapshotCodec::encode( $surface['source'] ) !==
					JsonSnapshotCodec::encode( array_replace( $target['source'], [ 'page' => $page ] ) ) ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
			$matchedPdf = true;
		}
		// A sparse whole-PDF Save may omit the opening page if that page has no layers.
		if ( $anchor === null ) {
			if ( !$matchedPdf ) {
				throw new PublicationException( 'layers-edit-conflict' );
			}
		} elseif ( ( $anchor['label'] ?? null ) !== $target['label'] ||
			( $anchor['kind'] ?? null ) !== $target['kind'] ||
			JsonSnapshotCodec::encode( $anchor['source'] ?? null ) !==
				JsonSnapshotCodec::encode( $target['source'] ) ) {
			throw new PublicationException( 'layers-edit-conflict' );
		}
	}

	/** @return array */
	public function getAllowedParams() {
		return [
			'owner' => [ self::PARAM_TYPE => 'string', self::PARAM_REQUIRED => true, self::PARAM_MAX_BYTES => 512 ],
			// Optional for legacy pilot callers; bound editors must carry the original server-derived PageID.
			'pageid' => [ self::PARAM_TYPE => 'integer', self::PARAM_MIN => 1,
				self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ],
			'baserevid' => [ self::PARAM_TYPE => 'integer', self::PARAM_REQUIRED => true,
				self::PARAM_MIN => 0, self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ],
			'data' => [ self::PARAM_TYPE => 'raw', self::PARAM_REQUIRED => true,
				self::PARAM_MAX_BYTES => DocumentSchema::MAX_BYTES ],
			'maintext' => [ self::PARAM_TYPE => 'raw', self::PARAM_MAX_BYTES => DocumentSchema::MAX_BYTES ],
			'summary' => [ self::PARAM_TYPE => 'string', self::PARAM_DFLT => '', self::PARAM_MAX_CHARS => 500 ],
			'templateselection' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 100 ],
			'creationstart' => [ self::PARAM_TYPE => 'integer', self::PARAM_MIN => 0,
				self::PARAM_MAX => 2147483647, self::PARAM_RANGE_ENFORCE => true ],
			'creationexpected' => [ self::PARAM_TYPE => 'raw', self::PARAM_MAX_BYTES => DocumentSchema::MAX_BYTES ],
			'creationsourcekey' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 64 ],
			'importsources' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 16384 ]
		];
	}

	/** @return bool */
	public function isWriteMode() {
		return true;
	}

	/** @return bool */
	public function mustBePosted() {
		return true;
	}

	/** @return string */
	public function needsToken() {
		return 'csrf';
	}
}
