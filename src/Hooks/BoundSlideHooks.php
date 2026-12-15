<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\PageOwnedBinding;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Extension\Layers\Revision\PinnedPdfRenderPage;
use MediaWiki\Html\Html;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputFlags;
use MediaWiki\Revision\RevisionRecord;

/** Page output carries only binding identities; each reader's browser fetches authorized drawings. */
class BoundSlideHooks {
	private const UNAVAILABLE_PIN = 'layers-pdf-pin-unavailable';

	public const DATA_KEY = 'layers-bound-slides-v1';
	public const ADOPTABLE_KEY = 'layers-shared-slides-v1';
	public const CREATABLE_KEY = 'layers-missing-drawings-v1';
	public const COPYABLE_KEY = 'layers-foreign-drawings-v1';

	/**
	 * @param Parser $parser
	 * @param array $binding Validated canonical identity
	 * @param bool $noEdit Embed-local edit suppression
	 * @param bool $noControls Suppress both buttons on a template occurrence with a blank or off selector
	 * @param string|null $fallback Empty preview canvas until an authorized read succeeds
	 * @return array Parser-function output
	 */
	public static function placeholder( Parser $parser, array $binding, bool $noEdit = false,
		bool $noControls = false, ?string $fallback = null
	): array {
		[ $value, $revisionId ] = self::register( $parser, $binding );
		$unavailable = $fallback === null ? $parser->msg( 'layers-revision-unavailable' )->text() : null;
		$html = Html::rawElement( 'div', [ 'class' => 'layers-bound-slide', 'data-layers-binding' => $value,
			'data-layers-revision' => $revisionId, 'data-layers-noedit' => $noEdit ? '1' : null,
			'data-layers-no-controls' => $noControls ? '1' : null,
			'data-layers-unavailable' => $unavailable ], $fallback ?? Html::element( 'noscript', [], $unavailable ) );
		return [ $html, 'noparse' => true, 'isHTML' => true ];
	}

	/**
	 * Admit a binding for the page being parsed and record it in cacheable parser output.
	 * Shared by slide placeholders and bound file embeds.
	 * @param Parser $parser
	 * @param array $binding Validated canonical identity
	 * @return array [ canonical binding value, exact revision ID ]
	 * @throws \DomainException layers-page-binding-unavailable
	 */
	public static function register( Parser $parser, array $binding ): array {
		// Save-time and edit-stash renders lack the new revision ID; core must re-render after insertion.
		$parser->getOutput()->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		if ( $parser->getRevisionId() === null && !PageFormsPreview::active( $parser ) ) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		// Native parsing may supply revisionId=0 with an exact revision callback. Never query latest here.
		$revision = PageFormsPreview::revision( $parser );
		if ( !$revision || $revision->getId() <= 0 || $revision->getPageId() !== $binding['pageId'] ||
			!self::scope()->includesRevision( $parser->getTitle(), $revision )
		) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		$value = 'v1:' . $binding['pageId'] . ':' . $binding['surfaceId'];
		$output = $parser->getOutput();
		$data = $output->getExtensionData( self::DATA_KEY ) ?? [];
		$data[$value] = [ 'revisionId' => $revision->getId(), 'pageId' => $binding['pageId'] ];
		$output->setExtensionData( self::DATA_KEY, $data );
		return [ $value, $revision->getId() ];
	}

	/**
	 * Find the one drawing of the page being parsed that an embed names.
	 * @param Parser $parser
	 * @param array $named From PageOwnedBinding::parseNamed()
	 * @param string|null $kind 'file' or 'slide'; null for any drawing
	 * @param string|null $fileTitle For a file embed, 'File:<DB key>'
	 * @param int|null $sourcePage Effective rendered page for files
	 * @param int|null $requestedPage Native occurrence page before current-upload clamping
	 * @return array Canonical identity for register()
	 * @throws \DomainException layers-page-binding-unavailable
	 */
	public static function named( Parser $parser, array $named, ?string $kind, ?string $fileTitle,
		?int $sourcePage = null, ?int $requestedPage = null
	): array {
		// As in register(): renders without the revision must not be cached as the answer.
		$parser->getOutput()->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$revision = PageFormsPreview::revision( $parser );
		if ( !$revision || $revision->getId() <= 0 ) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		if ( $revision->getPageId() !== $named['pageId'] ) {
			// Another page's drawing never shows here; output() offers editors to copy it.
			$parser->getOutput()->setExtensionData( self::COPYABLE_KEY, true );
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		$surfaces = self::pageDrawings( $parser );
		if ( $kind === 'file' && $fileTitle !== null && $requestedPage !== null ) {
			$sourcePage = self::pinnedPage( $parser, $surfaces, $fileTitle, $named['name'], $requestedPage )
				?? $sourcePage;
		}
		$surfaceId = PageOwnedBinding::resolveNamed( $named, $surfaces, $kind, $fileTitle,
			$sourcePage );
		if ( $surfaceId === null ) {
			// The page names a drawing it does not have yet; output() offers editors to create it.
			$parser->getOutput()->setExtensionData( self::CREATABLE_KEY, true );
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		return [ 'pageId' => $named['pageId'], 'surfaceId' => $surfaceId ];
	}

	/** RejectParserCacheValue must retry a PDF omitted while its archived upload was unavailable. */
	public static function acceptCachedPins( ParserOutput $output ): bool {
		return !$output->getExtensionData( self::UNAVAILABLE_PIN );
	}

	/** Resolve the stored PDF without caching a temporary refusal as a plain embed. */
	private static function pinnedPage(
		Parser $parser, array $surfaces, string $fileTitle, string $name, int $requestedPage
	): ?int {
		$services = MediaWikiServices::getInstance();
		try {
			return PinnedPdfRenderPage::effective( $surfaces, $fileTitle, $name, $requestedPage,
				$services->getRepoGroup()->getLocalRepo(), $services->getTitleFactory() );
		} catch ( \DomainException $e ) {
			// Restoring the archived upload need not change the owning page's revision.
			$parser->getOutput()->setExtensionData( self::UNAVAILABLE_PIN, true );
			throw $e;
		}
	}

	/**
	 * A PDF occurrence may select an empty internal page of an existing set.
	 * Its stored anchor identifies the set; it must never stand in for the displayed page.
	 * @param Parser $parser
	 * @param array $named
	 * @param string $fileTitle
	 * @param int $requestedPage Native option before current-upload clamping
	 * @return array|null Stored anchor and distinct empty target, or null
	 */
	public static function emptyPdfPage( Parser $parser, array $named, string $fileTitle,
		int $requestedPage
	): ?array {
		$revision = PageFormsPreview::revision( $parser );
		if ( !$revision || $revision->getPageId() !== $named['pageId'] ) {
			return null;
		}
		$surfaces = self::pageDrawings( $parser );
		$page = self::pinnedPage( $parser, $surfaces, $fileTitle, $named['name'], $requestedPage );
		if ( $page === null || PageOwnedBinding::resolveNamed( $named, $surfaces, 'file', $fileTitle,
			$page ) !== null ) {
			return null;
		}
		$members = array_values( array_filter( $surfaces, static fn ( array $surface ): bool =>
			$surface['kind'] === 'pdf' && $surface['source']['fileTitle'] === $fileTitle &&
			DrawingName::key( $surface['label'] ) === DrawingName::key( $named['name'] ) ) );
		usort( $members, static fn ( array $a, array $b ): int => $a['source']['page'] <=> $b['source']['page'] );
		return $members ? [ 'pageId' => $named['pageId'], 'surfaceId' => $members[0]['id'],
			'pdfPage' => $page ] : null;
	}

	/**
	 * Resolve an exact layer-set name, or one distinct numbered name, within this page's file.
	 * PDF pages count as members of one normalized name; preserve its first stored spelling.
	 * @param Parser $parser
	 * @param string $fileTitle 'File:<DB key>'
	 * @param string $name
	 * @return string The name to resolve
	 */
	public static function drawingOfFileNamed( Parser $parser, string $fileTitle, string $name ): string {
		$parser->getOutput()->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		try {
			return PageOwnedBinding::fileSetName( self::pageDrawings( $parser ), $fileTitle, $name );
		} catch ( \DomainException $e ) {
			return $name;
		}
	}

	/**
	 * The file's single normalized layer-set name, preserving its first stored spelling.
	 * Used by transitional show intent, not the final Default rule; PDF pages count once.
	 * @param Parser $parser
	 * @param string $fileTitle 'File:<DB key>'
	 * @return string|null Null when the file has none or several distinct names
	 */
	public static function onlyDrawingOf( Parser $parser, string $fileTitle ): ?string {
		$parser->getOutput()->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		try {
			$labels = [];
			foreach ( self::pageDrawings( $parser ) as $surface ) {
				if ( $surface['kind'] !== 'slide' && ( $surface['source']['fileTitle'] ?? null ) === $fileTitle ) {
					$label = (string)$surface['label'];
					$key = DrawingName::key( $label );
					$labels[$key] = $labels[$key] ?? $label;
				}
			}
		} catch ( \DomainException $e ) {
			return null;
		}
		return count( $labels ) === 1 ? reset( $labels ) : null;
	}

	/**
	 * @param Parser $parser
	 * @return array[] Drawings of the exact revision being parsed
	 * @throws \DomainException layers-page-binding-unavailable
	 */
	public static function pageDrawings( Parser $parser ): array {
		$revision = PageFormsPreview::revision( $parser );
		if ( !$revision || $revision->getId() <= 0 ) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		if ( !$revision->hasSlot( PageRevisionWriter::SLOT ) ) {
			return [];
		}
		$content = $revision->getContent( PageRevisionWriter::SLOT, RevisionRecord::RAW );
		if ( !$content instanceof LayersDocumentContent || !$content->isReadable() ) {
			throw new \DomainException( 'layers-page-binding-unavailable' );
		}
		return json_decode( $content->getText(), true )['surfaces'] ?? [];
	}

	/**
	 * Record, in cacheable parser output, that a shared (legacy) slide or file drawing was rendered on a
	 * pilot page. Which drawings are adoptable, and by whom, is decided per request in output().
	 * @param Parser $parser
	 */
	public static function noteSharedSlide( Parser $parser ): void {
		$scope = self::scope();
		$revision = PageFormsPreview::revision( $parser );
		if ( $revision ? $scope->includesRevision( $parser->getTitle(), $revision ) :
			$scope->isEnrolled( $parser->getTitle() )
		) {
			$parser->getOutput()->setExtensionData( self::ADOPTABLE_KEY, true );
		}
	}

	/** @return PageOwnedScope */
	private static function scope(): PageOwnedScope {
		return MediaWikiServices::getInstance()->getService( 'LayersPageOwnedPilot' )->getScope();
	}

	/**
	 * Prepare creation overlays and load the exact-revision viewer without a page links box.
	 * Layer data stays in the authorized reader response, outside shared parser output.
	 * @param OutputPage $out
	 * @param ParserOutput $parsed Shared cache object: never add private data to it
	 * @param PageOwnedPilot $pilot Scoped native read composition
	 */
	public static function output( OutputPage $out, ParserOutput $parsed, PageOwnedPilot $pilot ): void {
		if ( PageFormsPreview::output( $out, $parsed ) ) {
			return;
		}
		CreationOverlayControls::output( $out, $parsed, $pilot );
		$data = $parsed->getExtensionData( self::DATA_KEY );
		$displayed = false;
		foreach ( is_array( $data ) ? $data : [] as $context ) {
			$displayed = $displayed ||
				( is_array( $context ) && ( $context['revisionId'] ?? null ) === $out->getRevisionId() );
		}
		if ( $displayed ) {
			$out->addModules( 'ext.layers.history' );
		}
	}
}
