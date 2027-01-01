<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Revision\DirectEmbeddingRewriter;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\MediaWikiServices;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use Wikimedia\Parsoid\Core\DomSourceRange;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\WTUtils;

/** Prove a native media occurrence is the same literal embed admitted by the first-Save editor. */
final class MediaCreationCandidates {

	private ?array $candidates = null;
	private string $text = '';

	public function __construct( private readonly RevisionRecord $revision ) {
	}

	public function match( Element $container, LocalFile $file, MediaOptions $options ): ?array {
		if ( DOMUtils::hasTypeOf( $container, 'mw:ExpandedAttrs' ) ||
			DOMUtils::hasTypeOf( $container, 'mw:Placeholder' ) || WTUtils::fromTemplatedContent( $container ) ||
			WTUtils::isLiteralHTMLNode( $container ) ) {
			return null;
		}
		$range = DOMDataUtils::getDataParsoidIfExists( $container )?->dsr;
		if ( !$range instanceof DomSourceRange || $range->source === null ||
			!is_int( $range->start ) || !is_int( $range->end ) || $range->start < 0 || $range->end <= $range->start ) {
			return null;
		}
		if ( $this->candidates === null ) {
			$this->scan();
		}
		$candidate = $this->candidates[$range->start] ?? null;
		if ( !$candidate || $candidate['start'] + $candidate['length'] !== $range->end ||
			$candidate['target'] !== 'File:' . $file->getName() ||
			$range->source->getSrcText() !== $this->text ||
			array_map( 'trim', $candidate['options'] ) !== array_map( 'trim', $options->all ) ) {
			return null;
		}
		return $candidate;
	}

	private function scan(): void {
		$this->candidates = [];
		$main = $this->revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		if ( !$main instanceof WikitextContent ) {
			return;
		}
		$this->text = $main->getText();
		$services = MediaWikiServices::getInstance();
		$rewriter = new DirectEmbeddingRewriter( $services->getParserFactory()->getMainInstance()->getTags() );
		$titles = $services->getTitleFactory();
		try {
			$embeds = $rewriter->scan( $this->text, static function ( string $name ) use ( $titles ): ?string {
				$title = $titles->newFromText( $name );
				return $title && $title->inNamespace( NS_FILE ) && !$title->isExternal() && !$title->hasFragment() ?
					'File:' . $title->getDBkey() : null;
			} );
		} catch ( \InvalidArgumentException $e ) {
			return;
		}
		foreach ( $embeds as $candidate ) {
			if ( $candidate['kind'] === 'file' ) {
				$this->candidates[$candidate['start']] = $candidate;
			}
		}
	}
}
