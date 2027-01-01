<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\PageOwnedBindingOptions;
use MediaWiki\Extension\Layers\Revision\TemplateCreationCandidates;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\MediaWikiServices;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\WTUtils;

/** Match a generated native occurrence to the saved owner's existing template first-Save route. */
final class TemplateMediaCreationCandidates {

	private ?TemplateCreationCandidates $legacy = null;

	public function __construct(
		private readonly Title $owner,
		private readonly RevisionRecord $revision
	) {
	}

	public function match( Element $container, LocalFile $file, MediaOptions $options, int $page,
		bool $verifiedExpandedCaption = false
	): ?array {
		if ( WTUtils::isLiteralHTMLNode( $container ) || DOMUtils::hasTypeOf( $container, 'mw:Placeholder' ) ||
			DOMUtils::hasTypeOf( $container, 'mw:Error' ) ||
			( !$verifiedExpandedCaption && !WTUtils::fromTemplatedContent( $container ) &&
				!DOMUtils::hasTypeOf( $container, 'mw:ExpandedAttrs' ) ) ||
			$options->hasBinding || $options->hasManualThumbnail ) {
			return null;
		}
		$all = $this->expandedOptions( $options );
		if ( $all === null ) {
			return null;
		}
		$mime = $file->getMimeType();
		$kind = $mime === 'application/pdf' ? 'pdf' : ( str_starts_with( $mime, 'image/' ) ? 'image' : null );
		if ( $kind === null || ( $kind === 'pdf' ? $options->requestedPage !== $page : $page !== 1 ) ) {
			return null;
		}
		$target = 'File:' . $file->getName();
		$pageId = $this->revision->getPageId();
		try {
			$named = PageOwnedBindingOptions::named( $all, 'file', $target, $pageId );
		} catch ( \InvalidArgumentException $error ) {
			return null;
		}
		if ( $named === null || $named['pageId'] !== $pageId ) {
			return null;
		}
		$identity = CreationOverlayControls::identity( $pageId, $this->revision->getId(), $kind,
			$target, $named['name'], $kind === 'pdf' ? $page : null );
		$expected = TemplateCreationCandidates::selection( $identity, $file );
		if ( $this->legacy === null ) {
			$main = $this->revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
			if ( !$main instanceof WikitextContent ) {
				return null;
			}
			$parser = MediaWikiServices::getInstance()->getParserFactory()->create();
			$this->legacy = new TemplateCreationCandidates( $parser, $main, $this->owner, $this->revision->getId() );
		}
		$entry = $this->legacy->find( $identity, $expected, $options->noEdit );
		if ( $entry === null || $entry['kind'] !== $kind || $entry['fileTitle'] !== $target ||
			( $kind === 'pdf' && $entry['page'] !== $page ) ||
			DrawingName::key( $entry['label'] ) !== DrawingName::key( $named['name'] ) ) {
			return null;
		}
		return [ 'kind' => 'file', 'target' => $target, 'options' => $all,
			'expanded' => true, 'templateProof' => $expected ];
	}

	/** Preserve the existing expanded-option admission, including affirmative Default. */
	private function expandedOptions( MediaOptions $options ): ?array {
		$all = $options->all;
		$selector = null;
		$noEdit = false;
		foreach ( $all as $index => $raw ) {
			$pair = explode( '=', $raw, 2 );
			$key = strtolower( trim( $pair[0] ) );
			if ( in_array( $key, [ 'layers', 'layer', 'layersetid', 'layersbinding' ], true ) ) {
				return null;
			}
			if ( $key === 'noedit' ) {
				if ( isset( $pair[1] ) ) {
					return null;
				}
				$noEdit = true;
			}
			if ( $key === 'layerset' ) {
				if ( $selector !== null || !isset( $pair[1] ) ) {
					return null;
				}
				$selector = trim( $pair[1] );
				if ( SetNameResolver::isShowIntent( $selector ) ) {
					$all[$index] = 'layerset=on';
				}
			}
		}
		if ( !( SetNameResolver::isSpecificName( $selector ) || SetNameResolver::isShowIntent( $selector ) ) ||
			DrawingName::normalize( $selector ) === null || $selector !== $options->selection ||
			$noEdit !== $options->noEdit ) {
			return null;
		}
		return $all;
	}
}
