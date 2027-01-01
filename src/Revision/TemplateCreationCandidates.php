<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Re-evaluate a saved owner's template creation selections once, against the current dependencies. */
final class TemplateCreationCandidates {

	private ?array $entries = null;

	public function __construct(
		private readonly Parser $parser,
		private readonly WikitextContent $main,
		private readonly Title $owner,
		private readonly int $revisionId
	) {
	}

	/** The existing template reader/editor selection; never expose the underlying source pin. */
	public static function selection( string $identity, ?LocalFile $file = null, ?array $canvas = null ): string {
		return CreationOverlayControls::TEMPLATE_SELECTION .
			hash( 'sha256', $identity . ':' . $file?->getTimestamp() . ':' . $file?->getSha1() .
				( $canvas === null ? '' : JsonSnapshotCodec::encode( $canvas ) ) );
	}

	/** Find the exact expanded selection, including whether that occurrence permits Edit. */
	public function find( string $identity, string $expected, bool $view ): ?array {
		$entry = $this->entries()[$identity] ?? null;
		return is_array( $entry ) && ( $entry['identity'] ?? null ) === $identity &&
			( $entry[$view ? 'templateView' : 'templateSelection'] ?? null ) === $expected ? $entry : null;
	}

	/** Resolve the existing template first-Save route, keeping its exact file pin private. */
	public function resolve( string $expected, bool $view = false ): array {
		if ( !preg_match( '/\A' . preg_quote( CreationOverlayControls::TEMPLATE_SELECTION, '/' ) .
			'[0-9a-f]{64}\z/D', $expected ) ) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		foreach ( $this->entries() as $identity => $entry ) {
			if ( $this->find( $identity, $expected, $view ) === null ) {
				continue;
			}
			$kind = $entry['kind'];
			$options = [ 'layerset=' . ( $kind === 'slide' ? '' : 'name:' ) . $entry['label'] ];
			if ( isset( $entry['page'] ) ) {
				$options[] = 'page=' . $entry['page'];
			}
			$candidate = [ 'kind' => $kind === 'slide' ? 'slide' : 'file',
				'target' => $entry['fileTitle'] ?? $entry['label'], 'options' => $options,
				'start' => 0, 'raw' => $expected ] + array_intersect_key( $entry,
					[ 'surfaceId' => true, 'canvas' => true ] );
			if ( $kind === 'slide' ) {
				return $candidate;
			}
			$candidate['templateSource'] = $this->currentSource( $identity, $entry, $expected );
			return $candidate;
		}
		throw new \DomainException( 'layers-editor-unavailable' );
	}

	/** Reject a source changed between template selection and editor/viewer surface preparation. */
	public static function matchesSource( array $candidate, array $source ): bool {
		if ( !isset( $candidate['templateSource'] ) ) {
			return true;
		}
		foreach ( [ 'repository', 'fileTitle', 'timestamp', 'sha1', 'page' ] as $field ) {
			if ( !isset( $source[$field] ) || $source[$field] !== $candidate['templateSource'][$field] ) {
				return false;
			}
		}
		return true;
	}

	private function entries(): array {
		if ( $this->entries === null ) {
			$this->entries = [];
			try {
				$options = ParserOptions::newFromAnon();
				if ( version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
					// Earlier core has a zero-argument setter that only enables Parsoid.
					$options->setUseParsoid( false );
				}
				$output = $this->parser->parse( $this->main->getText(), $this->owner,
					$options, true, true, $this->revisionId );
				$entries = $output->getExtensionData( CreationOverlayControls::DATA_KEY );
				if ( is_array( $entries ) ) {
					$this->entries = $entries;
				}
			} catch ( \Throwable $error ) {
				// An optional compatibility proof must not prevent the native article from rendering.
				LoggerFactory::getInstance( 'Layers' )->warning( 'Template creation proof unavailable.' );
			}
		}
		return $this->entries;
	}

	private function currentSource( string $identity, array $entry, string $expected ): array {
		$services = MediaWikiServices::getInstance();
		$title = $services->getTitleFactory()->newFromText( $entry['fileTitle'] );
		$repo = $services->getRepoGroup()->getLocalRepo();
		$file = $title && $title->inNamespace( NS_FILE ) ?
			$repo->findFile( $title, [ 'latest' => true, 'ignoreRedirect' => true ] ) : null;
		if ( !$file instanceof LocalFile || $file->getRepo() !== $repo || $file->isOld() || !$file->exists() ||
			!$file->isVisible() || $file->isDeleted( File::DELETED_FILE ) ||
			$entry['fileTitle'] !== 'File:' . $file->getName() ) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		$mime = $file->getMimeType();
		$kind = $mime === 'application/pdf' ? 'pdf' : ( str_starts_with( $mime, 'image/' ) ? 'image' : null );
		$page = $kind === 'pdf' ? ( $entry['page'] ?? 0 ) : 1;
		$count = $kind === 'pdf' ? $file->pageCount() : 1;
		if ( $kind === null || $kind !== $entry['kind'] || !is_int( $page ) || $page < 1 ||
			!is_int( $count ) || $count < $page || $count > DocumentSchema::MAX_SURFACES ||
			CreationOverlayControls::identity( $this->owner->getArticleID( IDBAccessObject::READ_LATEST ),
				$this->revisionId, $kind, $entry['fileTitle'], $entry['label'],
				$kind === 'pdf' ? $page : null ) !== $identity ||
			!hash_equals( self::selection( $identity, $file ), $expected ) ) {
			throw new \DomainException( 'layers-editor-unavailable' );
		}
		return [ 'repository' => 'local', 'fileTitle' => $entry['fileTitle'],
			'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => $page ];
	}
}
