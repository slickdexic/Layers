<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\IContextSource;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\MediaWikiServices;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;

/** Display-only metadata for one authorized page history row. Never persist it in the edit summary. */
final class PageHistoryMedia {
	private MediaWikiServices $services;
	private Title $owner;
	private Authority $reader;
	private SourceVersionResolver $sources;
	private array $titles = [];

	public function __construct( MediaWikiServices $services, Title $owner, Authority $reader ) {
		$this->services = $services;
		$this->owner = $owner;
		$this->reader = $reader;
		$this->sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
			$services->getTitleFactory() );
	}

	/** Call only with a surface from the authorized revision. */
	public function describe( \stdClass $surface, RevisionRecord $revision ): array {
		$result = [ 'kind' => $surface->kind ];
		try {
			if ( $surface->kind === 'slide' ) {
				$scope = LayerSetIdentity::templateSlideScope( $surface->id );
				if ( $scope !== null ) {
					$titles = $this->titles[$revision->getId()] ??= $this->slideTitles( $revision );
					if ( isset( $titles[$scope] ) ) {
						$result['parent'] = $titles[$scope];
					}
				}
			} elseif ( $this->sources->hasVisiblePin( (array)$surface, $this->reader ) ) {
				$result['parent'] = str_replace( '_', ' ', substr( $surface->source->fileTitle, strlen( 'File:' ) ) );
			}
		} catch ( \Throwable $e ) {
			// A failed optional lookup must never suppress a history action or disclose the source.
		}
		return $result;
	}

	/** No pin details or page number when the upload is no longer visible. */
	public function copyMedia( \stdClass $surface, RevisionRecord $revision ): array {
		$media = $this->describe( $surface, $revision );
		if ( $media['kind'] === 'pdf' && isset( $media['parent'] ) ) {
			$media['page'] = $surface->source->page;
		}
		return $media;
	}

	/** Plain display text only. The client and confirmation escape this at their respective sinks. */
	public static function copyDescription( IContextSource $context, array $media ): string {
		if ( !isset( $media['parent'] ) ) {
			return $context->msg( match ( $media['kind'] ) {
				'image' => 'layers-copy-image',
				'pdf' => 'layers-copy-pdf',
				'slide' => 'layers-page-history-slide'
			} )->text();
		}
		if ( $media['kind'] === 'pdf' ) {
			return $context->msg( 'layers-copy-pdf-page', $media['parent'] )->numParams( $media['page'] )->text();
		}
		return $context->msg( $media['kind'] === 'image' ? 'layers-page-history-image' :
			'layers-page-history-named-slide', $media['parent'] )->text();
	}

	/** Recover only names whose normalized hash matches the saved scope. Never expand today's templates. */
	private function slideTitles( RevisionRecord $revision ): array {
		$main = $revision->getContent( SlotRecord::MAIN, RevisionRecord::FOR_THIS_USER, $this->reader );
		if ( !$main instanceof WikitextContent || strlen( $main->getText() ) > 524288 ) {
			return [];
		}
		$text = $main->getText();
		$parsers = $this->services->getParserFactory();
		$fields = new PageFieldDiscovery( $this->services->getRevisionLookup(), $parsers );
		$catalog = $fields->fromText( $this->owner, $revision->getPageId(), $revision->getId(), null, $text );
		$candidates = [];
		foreach ( $catalog?->forEditor()['sources'] ?? [] as $source ) {
			foreach ( $source['fields'] as $field ) {
				$candidates[] = $field['value'];
			}
		}
		if ( stripos( $text, '#slide' ) !== false ) {
			$scanner = new DirectEmbeddingRewriter( $parsers->getMainInstance()->getTags() );
			foreach ( $scanner->scan( $text, static fn () => null ) as $embed ) {
				$candidates[] = $embed['target'];
			}
		}
		$titles = [];
		foreach ( $candidates as $candidate ) {
			$name = DrawingName::normalize( $candidate );
			if ( $name !== null ) {
				$titles[LayerSetIdentity::slideTitleScope( $name )] = $name;
			}
		}
		return $titles;
	}
}
