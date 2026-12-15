<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Html\Html;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/**
 * Special:FormEdit previews an unsaved main slot without an exact revision.
 * Carry the base separately. Never set core's revision, timestamp or Save fields.
 */
final class PageFormsPreview {
	private const FIELD = 'wpLayersPreviewBase';
	private ?Title $target = null;
	private bool $verified = false;
	private string $base = '';
	private static ?\WeakMap $previews = null;

	/** These optional hooks are inert without Page Forms. */
	public static function register( MediaWikiServices $services ): void {
		$form = new self();
		$hooks = $services->getHookContainer();
		$hooks->register( 'PageForms::SetTargetName', static function ( $name ) use ( $form ) {
			$form->start( RequestContext::getMain()->getTitle()?->isSpecial( 'FormEdit' ) ? $name : null );
		} );
		$hooks->register( 'PageForms::EditFormInitialText', [ $form, 'verify' ] );
		$hooks->register( 'PageForms::HTMLBeforeForm', [ $form, 'hidden' ] );
		$hooks->register( 'PageForms::WritePageData', [ $form, 'prepare' ] );
	}

	/**
	 * Start before Page Forms loads the main slot. Never repin a submitted form.
	 * @param string|null $name
	 */
	public function start( $name ): void {
		$this->target = null;
		$this->verified = false;
		$this->base = '';
		if ( !is_string( $name ) ) {
			return;
		}
		$title = Title::newFromText( $name );
		if ( !$title || !$title->canExist() || $title->isExternal() ) {
			return;
		}
		$this->target = $title;
		$request = RequestContext::getMain()->getRequest();
		$this->verified = $request->wasPosted();
		$this->base = $request->wasPosted() ? $request->getText( self::FIELD ) :
			(string)$title->getLatestRevID( IDBAccessObject::READ_LATEST );
	}

	/** Verify against the primary, including layer-only edits with identical wikitext. */
	private function current( ?Title $title ): ?RevisionRecord {
		if ( !$title || !$this->target?->equals( $title ) || !preg_match( '/^[1-9][0-9]*$/D', $this->base ) ||
			!RequestContext::getMain()->getAuthority()->authorizeRead( 'read', $title )
		) {
			return null;
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle(
			$title, 0, IDBAccessObject::READ_LATEST );
		return $revision && (string)$revision->getId() === $this->base &&
			$revision->getPage()->isSamePageAs( $title ) && !$revision->isDeleted( RevisionRecord::DELETED_TEXT )
			? $revision : null;
	}

	/**
	 * Check the actual preload after Page Forms reads it, before exposing a base to the form.
	 * @param string|null $text
	 * @param Title|null $title
	 */
	public function verify( $text, ?Title $title ): void {
		if ( !$this->target || RequestContext::getMain()->getRequest()->wasPosted() ) {
			return;
		}
		$content = $this->current( $title )?->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		$this->verified = $content instanceof WikitextContent && $content->getText() === $text &&
			(string)$title->getLatestRevID() === $this->base;
	}

	/** Preserve the original base across repeated previews and diffs. */
	public function hidden( ?Title $title, string &$html ): void {
		if ( $this->verified && $title && $this->target?->equals( $title ) &&
			preg_match( '/^[1-9][0-9]*$/D', $this->base )
		) {
			$html .= Html::hidden( self::FIELD, $this->base );
		}
	}

	/**
	 * Scope the override to the preview parser output, never to Save or a nested article parse.
	 * @param string|null $form
	 * @param Title|null $title
	 */
	public function prepare( $form, ?Title $title ): void {
		$request = RequestContext::getMain()->getRequest();
		if ( !$title || !$this->target || !$request->wasPosted() || !$request->getCheck( 'wpPreview' ) ) {
			return;
		}
		$revision = $this->current( $title );
		MediaWikiServices::getInstance()->getHookContainer()->register( 'ParserBeforeInternalParse',
			static function ( Parser $parser ) use ( $title, $revision ) {
				if ( $parser->getOptions()->getIsPreview() && $title->equals( $parser->getTitle() ) &&
					MigrationState::forParser( $parser )
				) {
					$output = $parser->getOutput();
					$output->updateCacheExpiry( 0 );
					self::$previews ??= new \WeakMap();
					// Distinguish an unbound preview from a regular parse.
					self::$previews[$output] = [ $revision ];
				}
			} );
	}

	public static function active( Parser $parser ): bool {
		return self::$previews !== null && isset( self::$previews[$parser->getOutput()] );
	}

	public static function revision( Parser $parser ): ?RevisionRecord {
		return self::active( $parser ) ? self::$previews[$parser->getOutput()][0] :
			$parser->getRevisionRecordObject();
	}

	/** OutputPage receives the preview's field values through the normal parser metadata path. */
	public static function output( OutputPage $out, ParserOutput $parsed ): bool {
		if ( !isset( self::$previews[$parsed] ) ) {
			return false;
		}
		$revision = self::$previews[$parsed][0];
		if ( $revision && $parsed->getExtensionData( BoundSlideHooks::DATA_KEY ) ) {
			$out->addModules( 'ext.layers.history' );
			$out->addJsConfigVars( 'wgLayersFormPreview', [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'revisionId' => $revision->getId(),
				'fields' => $parsed->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [],
			] );
		}
		return true;
	}
}
