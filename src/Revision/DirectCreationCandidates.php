<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\MediaWikiServices;
use MediaWiki\Revision\RevisionRecord;

/** Request-local index of literal file embeds in one exact, already authorized saved revision. */
final class DirectCreationCandidates {
	private ?array $entries = null;
	private ?int $pageId = null;
	private ?int $revisionId = null;
	private ?string $text = null;

	public function __construct( private readonly MediaWikiServices $services ) {
	}

	public function find( RevisionRecord $revision, WikitextContent $main, int $start, ?string $expected ): ?array {
		$text = $main->getText();
		if ( $this->entries === null ) {
			$this->scan( $revision, $text );
		}
		if ( $revision->getPageId() !== $this->pageId || $revision->getId() !== $this->revisionId ||
			$text !== $this->text ) {
			return null;
		}
		$candidate = $this->entries[$start] ?? null;
		if ( !$candidate || ( $expected !== null && $candidate['raw'] !== $expected ) ||
			substr( $text, $start, $candidate['length'] ) !== $candidate['raw'] ) {
			return null;
		}
		return $candidate;
	}

	private function scan( RevisionRecord $revision, string $text ): void {
		$titles = $this->services->getTitleFactory();
		$parser = $this->services->getParserFactory()->create();
		$embeds = ( new DirectEmbeddingRewriter( $parser->getTags() ) )->scan( $text,
			static function ( string $target ) use ( $titles ): ?string {
				$title = $titles->newFromText( $target );
				return $title && $title->inNamespace( NS_FILE ) && !$title->isExternal() && !$title->hasFragment() ?
					'File:' . $title->getDBkey() : null;
			} );
		$this->pageId = $revision->getPageId();
		$this->revisionId = $revision->getId();
		$this->text = $text;
		$this->entries = [];
		foreach ( $embeds as $embed ) {
			if ( $embed['kind'] === 'file' ) {
				$this->entries[$embed['start']] = $embed;
			}
		}
	}
}
