<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Fields\PageFieldText;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\DrawingName;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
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
 * Native and Page Forms previews parse an unsaved main slot without a revision.
 * Carry the base separately. Never set core's revision, timestamp or Save fields.
 */
final class PageFormsPreview {
	private const FIELD = 'wpLayersPreviewBase';
	private ?Title $target = null;
	private bool $verified = false;
	private string $base = '';
	private static ?\WeakMap $previews = null;

	/** Native source previews work even when none of the Page Forms hooks fire. */
	public static function register( MediaWikiServices $services ): void {
		$form = new self();
		$hooks = $services->getHookContainer();
		$hooks->register( 'EditPageGetPreviewContent', static function ( $edit, $content ) {
			$context = $edit->getContext();
			$title = $edit->getTitle();
			$request = $context->getRequest();
			if ( !$content instanceof WikitextContent || !$context->getTitle()?->equals( $title ) ||
				!in_array( $request->getVal( 'action' ), [ 'edit', 'submit' ], true ) ||
				$edit->section !== '' || $request->getInt( 'oldid' ) || !$title->exists() ||
				!$request->wasPosted() || !$request->getCheck( 'wpPreview' )
			) {
				return;
			}
			$native = new self();
			$native->target = $title;
			$native->base = $request->getText( 'editRevId' );
			$native->prepare( null, $title, $content->getText() );
		} );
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
	 * @param string|null $text Submitted template calls, local to this preview
	 */
	public function prepare( $form, ?Title $title, $text = null ): void {
		$request = RequestContext::getMain()->getRequest();
		if ( !$title || !$this->target || !$request->wasPosted() || !$request->getCheck( 'wpPreview' ) ) {
			return;
		}
		$revision = $this->current( $title );
		MediaWikiServices::getInstance()->getHookContainer()->register( 'ParserBeforeInternalParse',
			static function ( Parser $parser ) use ( $title, $revision, $text ) {
				if ( $parser->getOptions()->getIsPreview() && $title->equals( $parser->getTitle() ) &&
					MigrationState::forParser( $parser )
				) {
					$output = $parser->getOutput();
					$output->updateCacheExpiry( 0 );
					self::$previews ??= new \WeakMap();
					// Distinguish an unbound preview from a regular parse.
					self::$previews[$output] = [ $revision, $text ];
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

	/**
	 * Project only linked runs of displayed sets. An @ key cannot be authored
	 * through #layers_fields. Neither the catalogue nor field references leave PHP.
	 */
	private static function draftRuns( Title $title, RevisionRecord $revision, string $text,
		array $bindings, OutputPage $out
	): array {
		$services = MediaWikiServices::getInstance();
		$lookup = $services->getRevisionLookup();
		$actor = $out->getAuthority();
		$pageId = $revision->getPageId();
		$revisionId = $revision->getId();
		$content = ( new PageHistoryAccess( $lookup ) )->read( $title, $revisionId, $actor, $pageId );
		$surfaces = json_decode( $content->getText(), true )['surfaces'];
		// A PDF viewer can move to a sibling page of this set.
		$pdfSets = [];
		foreach ( $surfaces as $surface ) {
			if ( $surface['kind'] === 'pdf' && isset( $bindings["v1:$pageId:" . $surface['id']] ) ) {
				$pdfSets[$surface['source']['fileTitle']][DrawingName::key( $surface['label'] )] = true;
			}
		}
		$runs = $files = [];
		foreach ( $surfaces as $surface ) {
			$id = $surface['id'];
			if ( !isset( $bindings["v1:$pageId:$id"] ) && !( $surface['kind'] === 'pdf' &&
				isset( $pdfSets[$surface['source']['fileTitle']][DrawingName::key( $surface['label'] )] ) ) ) {
				continue;
			}
			foreach ( $surface['layers'] as $layer ) {
				foreach ( $layer['richText'] ?? [] as $index => $run ) {
					if ( PageFieldText::isField( $run ) ) {
						$runs[$id]['@' . $layer['id'] . ':' . $index] = $run['fieldRef'];
						if ( $surface['kind'] !== 'slide' ) {
							$files[$id] = true;
						}
					}
				}
			}
		}
		if ( !$runs ) {
			return [];
		}
		$catalog = ( new PageFieldDiscovery( $lookup, $services->getParserFactory() ) )->fromText(
			$title, $pageId, $revisionId, $title->getPrefixedText(), $text );
		$allowed = $files ? ( new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
			$services->getTitleFactory() ) )->resolveIndividually( $content, $actor, array_keys( $files ) ) : [];
		$values = [];
		foreach ( $runs as $id => $entries ) {
			if ( isset( $files[$id] ) && !isset( $allowed[$id] ) ) {
				continue;
			}
			foreach ( $entries as $key => $ref ) {
				$value = $catalog ? $catalog->resolve( $ref )['value'] ?? '—' : '—';
				$values[json_encode( [ (string)$id, $key, $value ], JSON_THROW_ON_ERROR )] = true;
			}
		}
		return $values;
	}

	/** OutputPage receives the preview's field values through the normal parser metadata path. */
	public static function output( OutputPage $out, ParserOutput $parsed ): bool {
		if ( !isset( self::$previews[$parsed] ) ) {
			return false;
		}
		[ $revision, $text ] = self::$previews[$parsed];
		$bindings = $parsed->getExtensionData( BoundSlideHooks::DATA_KEY );
		if ( $revision && $bindings ) {
			$title = Title::newFromPageIdentity( $revision->getPage() );
			$fields = $parsed->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [];
			try {
				$fields += self::draftRuns( $title, $revision, is_string( $text ) ? $text : '', $bindings, $out );
			} catch ( \DomainException $e ) {
				return true;
			}
			if ( $title->getLatestRevID( IDBAccessObject::READ_LATEST ) !== $revision->getId() ||
				!$out->getAuthority()->authorizeRead( 'read', $title )
			) {
				return true;
			}
			$out->addModules( 'ext.layers.history' );
			$out->addJsConfigVars( 'wgLayersFormPreview', [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'revisionId' => $revision->getId(),
				'fields' => $fields,
			] );
		}
		return true;
	}
}
