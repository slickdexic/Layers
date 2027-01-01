<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Content;

use MediaWiki\Content\Content;
use MediaWiki\Content\JsonContentHandler;
use MediaWiki\Content\Renderer\ContentParseParams;
use MediaWiki\Content\Transform\PreSaveTransformParams;
use MediaWiki\Content\ValidationParams;
use MediaWiki\Context\IContextSource;
use MediaWiki\Extension\Layers\Revision\LayerLinkTargets;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Title\Title;

/** Core saves validate the snapshot via Content::isValid, including non-API writes. */
class LayersDocumentContentHandler extends JsonContentHandler {
	public const LINKS_TRACKING_MARKER = 'layers-page-owned-link-targets';

	public function __construct() {
		parent::__construct( LayersDocumentContent::MODEL );
	}

	/**
	 * Validate at the core save boundary, not only through a custom API.
	 *
	 * @param Content $content
	 * @param ValidationParams $validationParams
	 * @return \StatusValue
	 */
	public function validateSave( Content $content, ValidationParams $validationParams ) {
		if ( !$content instanceof LayersDocumentContent || !$content->isValid() ) {
			return \StatusValue::newFatal( 'invalid-content-data' );
		}
		return parent::validateSave( $content, $validationParams );
	}

	/** @return string */
	protected function getContentClass() {
		return LayersDocumentContent::class;
	}

	/** @return LayersDocumentContent */
	public function makeEmptyContent() {
		return new LayersDocumentContent( '{"schemaVersion":1,"surfaces":[]}' );
	}

	/** @inheritDoc */
	protected function getSlotDiffRendererWithOptions( IContextSource $context, $options = [] ) {
		return new LayersSlotDiffRenderer( $this->createTextSlotDiffRenderer( $options ) );
	}

	/**
	 * Snapshots live only in the dedicated Layers slot, never as a page's main content.
	 * @param Title $title
	 * @return bool
	 */
	public function canBeUsedOn( Title $title ) {
		return false;
	}

	/**
	 * Register layer links for core's link tables and special pages. Layers JSON is metadata,
	 * not page content, so never expose JsonContentHandler's JSON table as rendered HTML.
	 *
	 * @param Content $content
	 * @param ContentParseParams $cpoParams
	 * @param ParserOutput &$parserOutput
	 */
	protected function fillParserOutput(
		Content $content,
		ContentParseParams $cpoParams,
		ParserOutput &$parserOutput
	): void {
		if ( $content instanceof LayersDocumentContent && $content->isReadable() ) {
			$document = json_decode( $content->getText(), true );
			$surfaces = is_array( $document['surfaces'] ?? null ) ? $document['surfaces'] : [];
			$urlUtils = MediaWikiServices::getInstance()->getUrlUtils();
			$externalProtocol = '/^(?:' . $urlUtils->validProtocols() . ')/i';

			foreach ( $surfaces as $surface ) {
				if ( !is_array( $surface ) || !is_array( $surface['layers'] ?? null ) ) {
					continue;
				}
				foreach ( $surface['layers'] as $layer ) {
					if ( isset( $layer['wikiImage'] ) ) {
						$file = MediaWikiServices::getInstance()->getTitleFactory()
							->newFromID( $layer['wikiImage']['pageId'] );
						if ( $file && $file->getNamespace() === NS_FILE ) {
							// Track usage only. Never change the rendition of a normal embed of the same file.
							$parserOutput->addImage( $file->getDBkey() );
						}
					}
					foreach ( LayerLinkTargets::all( (array)$layer ) as $link ) {
						if ( preg_match( $externalProtocol, $link ) ) {
							$parserOutput->addExternalLink( $link );
							continue;
						}

						$target = Title::newFromText( $link );
						if ( $target && $target->getDBkey() !== '' ) {
							$parserOutput->addLink( $target );
						}
					}
				}
			}
			// Let LinksUpdate distinguish a combined legacy output that already contains
			// this slot's metadata from Parsoid output, which intentionally omits it.
			$parserOutput->setExtensionData( self::LINKS_TRACKING_MARKER, true );
		}

		$this->setEmptySlotBody( $parserOutput, $cpoParams->getGenerateHtml() );
	}

	/** Preserve the distinction between empty HTML and a metadata-only parse. */
	protected function setEmptySlotBody( ParserOutput $output, bool $generateHtml ): void {
		if ( $generateHtml || method_exists( $output, 'getContentHolder' ) ) {
			$output->setContentHolderText( $generateHtml ? '' : null );
		} else {
			// MediaWiki 1.44 only accepts strings in setContentHolderText().
			$output->setRawText( null );
		}
	}

	/**
	 * Canonicalize valid content; keep invalid input intact for core rejection.
	 *
	 * @param Content $content
	 * @param PreSaveTransformParams $pstParams
	 * @return Content
	 */
	public function preSaveTransform( Content $content, PreSaveTransformParams $pstParams ): Content {
		if ( !$content instanceof LayersDocumentContent || !$content->isValid() ) {
			return $content;
		}
		return new LayersDocumentContent( $content->getCanonicalText() );
	}
}
