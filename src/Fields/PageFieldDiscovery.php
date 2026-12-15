<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Fields;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserFactory;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionLookup;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Build a request-local list from the admitted owner's exact main slot, even before first Save. */
final class PageFieldDiscovery {
	private RevisionLookup $revisions;
	private ParserFactory $parsers;

	public function __construct( RevisionLookup $revisions, ParserFactory $parsers ) {
		$this->revisions = $revisions;
		$this->parsers = $parsers;
	}

	/** A missing catalogue is unavailable. Never fall through to the latest text. */
	public function discover( Title $owner, int $pageId, int $revisionId, Authority $reader ): ?PageFieldCatalog {
		if ( $pageId <= 0 || $revisionId <= 0 || !$owner->canExist() ||
			!$reader->authorizeRead( 'read', $owner ) ||
			$owner->getArticleID( IDBAccessObject::READ_LATEST ) !== $pageId ) {
			return null;
		}
		$revision = $this->revisions->getRevisionById( $revisionId, IDBAccessObject::READ_LATEST );
		if ( !$revision || $revision->getPageId() !== $pageId ||
			( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ) {
			return null;
		}
		$content = $revision->getContent( SlotRecord::MAIN, RevisionRecord::FOR_THIS_USER, $reader );
		if ( !$content instanceof WikitextContent ) {
			return null;
		}

		// A revision record is not evidence of the title before a move.
		$current = $this->revisions->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
		$title = $current && $current->getId() === $revisionId ? $owner->getPrefixedText() : null;
		return $this->fromText( $owner, $pageId, $revisionId, $title, $content->getText() );
	}

	/** Extract only supplied text. Callers must admit the owner and base revision first. */
	public function fromText( Title $owner, int $pageId, int $revisionId, ?string $title,
		string $text
	): ?PageFieldCatalog {
		if ( strlen( $text ) > 524288 ) {
			return null;
		}
		$parser = $this->parsers->create();
		$parser->startExternalParse( $owner, ParserOptions::newFromAnon(), Parser::OT_HTML, true, $revisionId );
		$extractor = new TemplateFieldExtractor( $parser->getPreprocessor()->newFrame() );
		try {
			$rows = $extractor->extract( $parser->preprocessToDom( $text ) );
		} catch ( \OverflowException $e ) {
			return null;
		}
		return new PageFieldCatalog( $pageId, $revisionId, $title, hash( 'sha256', $text ), $rows );
	}
}
