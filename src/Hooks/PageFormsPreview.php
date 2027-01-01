<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Content\Content;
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
use MediaWiki\Page\PageReference;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\Parsoid\Config\PageConfig;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Request\WebRequest;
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
	public const PARSER_OPTION = 'layersPreviewContext';
	private ?Title $target = null;
	private bool $verified = false;
	private string $base = '';
	private ?array $submitted = null;
	private static ?\WeakMap $articles = null;
	private static ?\WeakMap $legacyContents = null;
	private static ?\WeakMap $tokens = null;
	private static ?\WeakMap $nativeOutputs = null;
	private static ?\WeakMap $previews = null;

	/** Native source previews work even when none of the Page Forms hooks fire. */
	public static function register( MediaWikiServices $services ): void {
		$form = new self();
		$hooks = $services->getHookContainer();
		$hooks->register( 'EditPageGetPreviewContent', static function ( $edit, $content ) use ( $form ) {
			$context = $edit->getContext();
			$main = RequestContext::getMain();
			$title = $edit->getTitle();
			$request = $main->getRequest();
			$editRequest = $context->getRequest();
			if ( !$content instanceof WikitextContent || !$context->getTitle()?->equals( $title ) ||
				$edit->section !== '' || $request->getInt( 'oldid' ) || !self::submittedPreview( $request )
			) {
				return;
			}
			$text = $content->getText();
			// EditPage's derivative context has the target title even in Special:FormEdit.
			if ( $main->getTitle()?->isSpecial( 'FormEdit' ) ) {
				$submitted = $form->submitted;
				$form->submitted = null;
				// Page Forms feeds its generated text into EditPage::importFormData,
				// which strips trailing whitespace from wpTextbox1. Newer Page Forms
				// carries this text in a separate posted FauxRequest on the article.
				$wrappedText = $editRequest === $request || ( $editRequest instanceof FauxRequest &&
					$editRequest->wasPosted() && $editRequest->getCheck( 'wpTextbox1' ) &&
					rtrim( $editRequest->getText( 'wpTextbox1' ) ) === $text );
				$revision = $wrappedText && $submitted && $submitted['request'] === $request &&
					$submitted['title']->equals( $title ) && $submitted['text'] === $text ?
					$submitted['revision'] : null;
			} elseif ( $editRequest === $request && $main->getTitle()?->equals( $title ) && $title->exists() &&
				in_array( $request->getVal( 'action' ), [ 'edit', 'submit' ], true )
			) {
				$revision = $request->getCheck( 'wpTextbox1' ) && rtrim( $request->getText( 'wpTextbox1' ) ) === $text ?
					self::readableCurrent( $title, $request->getText( 'editRevId' ) ) : null;
			} else {
				return;
			}
			$proof = [ 'request' => $request, 'editRequest' => $editRequest,
				'title' => $title, 'revision' => $revision, 'text' => $text, 'renderedText' => null ];
			if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
				// These versions bypass ArticleParserOptions for the actual preview.
				self::$legacyContents ??= new \WeakMap();
				$proof['editContext'] = \WeakReference::create( $context );
				$proof['mainTitle'] = $main->getTitle();
				$proof['actor'] = $main->getUser();
				self::$legacyContents[$content] = $proof;
			} else {
				self::$articles ??= new \WeakMap();
				self::$articles[$edit->getArticle()] = $proof;
			}
		} );
		$hooks->register( 'ArticleParserOptions', static function ( $article, ParserOptions $options ) {
			if ( !isset( self::$articles[$article] ) ) {
				return;
			}
			$context = self::$articles[$article];
			unset( self::$articles[$article] );
			if ( $context['request'] !== RequestContext::getMain()->getRequest() ||
				$article->getContext()->getRequest() !== $context['editRequest'] ||
				!self::submittedPreview( $context['request'] )
			) {
				return;
			}
			self::attachToken( $context, $options );
		} );
		$hooks->register( 'ParserPreSaveTransformComplete', static function ( Parser $parser, string $text ) {
			$token = self::token( $parser->getOptions() );
			if ( $token && self::$tokens[$token]['title']->equals( $parser->getTitle() ) ) {
				$context = self::$tokens[$token];
				$context['renderedText'] = $text;
				self::$tokens[$token] = $context;
			}
		} );
		$hooks->register( 'ParserBeforeInternalParse', static function ( Parser $parser, string $text ) {
			$options = $parser->getOptions();
			$token = self::token( $options );
			if ( !$token || $options->getUseParsoid() ) {
				return;
			}
			$output = $parser->getOutput();
			if ( !isset( self::$previews[$output] ) ) {
				$rendered = self::$tokens[$token]['renderedText'];
				// The legacy parser replaces DEL with '?' before internalParse.
				self::associate( $token, $output, $parser->getTitle(),
					is_string( $rendered ) && strtr( $rendered, "\x7f", '?' ) === $text );
			}
		} );
		$hooks->register( 'ContentGetParserOutput', [ self::class, 'captureNativeOutput' ] );
		$hooks->register( 'ContentAlterParserOutput', [ self::class, 'finishNativeOutput' ] );
		$hooks->register( 'PageForms::SetTargetName', static function ( $name ) use ( $form ) {
			$form->start( RequestContext::getMain()->getTitle()?->isSpecial( 'FormEdit' ) ? $name : null );
		} );
		$hooks->register( 'PageForms::EditFormInitialText', [ $form, 'verify' ] );
		$hooks->register( 'PageForms::HTMLBeforeForm', [ $form, 'hidden' ] );
		$hooks->register( 'PageForms::WritePageData', [ $form, 'prepare' ] );
	}

	/** Bind the exact submitted content instance at the stock legacy pre-save transformation boundary. */
	public static function bindLegacyTransform( Content $content, PageReference $page, ParserOptions $options ): void {
		if ( !isset( self::$legacyContents[$content] ) ) {
			return;
		}
		$context = self::$legacyContents[$content];
		unset( self::$legacyContents[$content] );
		$editContext = $context['editContext']->get();
		$main = RequestContext::getMain();
		if ( !$editContext || $context['request'] !== $main->getRequest() ||
			$context['editRequest'] !== $editContext->getRequest() ||
			!$main->getTitle()?->equals( $context['mainTitle'] ) ||
			!$context['actor']->equals( $main->getUser() ) ||
			!$editContext->getTitle()?->equals( $context['title'] ) ||
			!self::submittedPreview( $context['request'] ) || !$context['title']->isSamePageAs( $page ) ||
			!$content instanceof WikitextContent || $content->getText() !== $context['text'] ||
			!$options->getIsPreview() || $options->getIsSectionPreview() || $options->getUseParsoid() ||
			$options->getRenderReason() !== 'page-preview' ||
			$options->getOption( MigrationState::PARSER_OPTION ) !== true ||
			$options->getOption( self::PARSER_OPTION ) !== null
		) {
			return;
		}
		self::attachToken( $context, $options );
	}

	private static function attachToken( array $context, ParserOptions $options ): void {
		if ( $context['revision'] ) {
			$context['revision'] = self::readableCurrent(
				$context['title'], (string)$context['revision']->getId() );
		}
		// The options are cloned by some native parsing paths. An opaque object
		// survives that clone, while all provenance stays in request-local memory.
		$token = new class {
			public function __toString(): string {
				// Core compares non-cache-varying options to their defaults.
				return 'submitted-preview';
			}
		};
		self::$tokens ??= new \WeakMap();
		self::$tokens[$token] = $context;
		$options->setOption( self::PARSER_OPTION, $token );
	}

	private static function submittedPreview( WebRequest $request ): bool {
		return $request->wasPosted() && $request->getCheck( 'wpPreview' ) &&
			!$request->getCheck( 'wpSave' ) && !$request->getCheck( 'wpDiff' );
	}

	/**
	 * Start before Page Forms loads the main slot. Never repin a submitted form.
	 * @param string|null $name
	 */
	public function start( $name ): void {
		$this->target = null;
		$this->verified = false;
		$this->base = '';
		$this->submitted = null;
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

	private function current( ?Title $title ): ?RevisionRecord {
		return $title && $this->target?->equals( $title ) ? self::readableCurrent( $title, $this->base ) : null;
	}

	/** Verify against the primary, including layer-only edits with identical wikitext. */
	private static function readableCurrent( Title $title, string $base ): ?RevisionRecord {
		if ( !preg_match( '/^[1-9][0-9]*$/D', $base ) ||
			!RequestContext::getMain()->getAuthority()->authorizeRead( 'read', $title )
		) {
			return null;
		}
		$revision = MediaWikiServices::getInstance()->getRevisionLookup()->getRevisionByTitle(
			$title, 0, IDBAccessObject::READ_LATEST );
		// Core assumes current revision text is never hidden. Check the actual primary
		// visibility bitfield as well, so inconsistent imported flags still fail closed.
		return $revision && (string)$revision->getId() === $base &&
			$revision->getPage()->isSamePageAs( $title ) &&
			!( $revision->getVisibility() & RevisionRecord::DELETED_TEXT )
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
			(string)$title->getLatestRevID( IDBAccessObject::READ_LATEST ) === $this->base;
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
	 * Capture the Page Forms submission before it constructs the actual EditPage.
	 * @param string|null $form
	 * @param Title|null $title
	 * @param string|null $text Submitted template calls, local to this preview
	 */
	public function prepare( $form, ?Title $title, $text = null ): void {
		$request = RequestContext::getMain()->getRequest();
		$this->submitted = null;
		if ( !$title || !$this->target || !self::submittedPreview( $request ) ) {
			return;
		}
		$this->submitted = [ 'request' => $request, 'title' => $title, 'revision' => $this->current( $title ),
			'text' => is_string( $text ) ? rtrim( $text ) : null ];
	}

	/** Resolve only request-local witnesses from a real whole-page preview. */
	private static function token( ?ParserOptions $options ): ?object {
		if ( !self::$tokens || count( self::$tokens ) === 0 || !$options || !$options->getIsPreview() ||
			$options->getIsSectionPreview() || $options->getRenderReason() !== 'page-preview' ||
			$options->getOption( MigrationState::PARSER_OPTION ) !== true
		) {
			return null;
		}
		$token = $options->getOption( self::PARSER_OPTION );
		if ( !is_object( $token ) || !isset( self::$tokens[$token] ) ) {
			return null;
		}
		$context = self::$tokens[$token];
		return $context['request'] === RequestContext::getMain()->getRequest() &&
			self::submittedPreview( $context['request'] ) ? $token : null;
	}

	/** Follow the actual ContentHandler output variable across native PageBundle conversion. */
	public static function captureNativeOutput( Content $content, Title $title, ?int $revisionId,
		ParserOptions $options, bool $generateHtml, ParserOutput &$output
	): void {
		$token = self::token( $options );
		if ( !$token || !$options->getUseParsoid() || !$generateHtml || !$content instanceof WikitextContent ||
			!self::$tokens[$token]['title']->equals( $title )
		) {
			return;
		}
		self::$nativeOutputs ??= new \WeakMap();
		if ( isset( self::$nativeOutputs[$token] ) ) {
			$capture = self::$nativeOutputs[$token];
			$capture['ambiguous'] = true;
			self::$nativeOutputs[$token] = $capture;
			return;
		}
		self::$nativeOutputs[$token] = [
			'content' => \WeakReference::create( $content ),
			// Core's fillParserOutput parameter is passed by reference and replaced
			// by the ParserOutput produced from the native PageBundle.
			'output' => static function () use ( &$output ): ParserOutput {
				return $output;
			},
			'matches' => $revisionId <= 0 && $content->getText() === self::$tokens[$token]['renderedText'],
			'ambiguous' => false,
			'native' => null,
			'revision' => null,
		];
	}

	/** Bind the final returned object, retaining no private witness in parser metadata. */
	public static function finishNativeOutput( Content $content, Title $title, ParserOutput $output ): void {
		if ( !self::$nativeOutputs ) {
			return;
		}
		foreach ( self::$nativeOutputs as $token => $capture ) {
			if ( $capture['content']->get() !== $content || $capture['output']() !== $output ) {
				continue;
			}
			unset( self::$nativeOutputs[$token] );
			$context = self::$tokens[$token] ?? null;
			if ( !$context || $context['request'] !== RequestContext::getMain()->getRequest() ||
				!self::submittedPreview( $context['request'] ) || !$context['title']->equals( $title )
			) {
				return;
			}
			$matches = $capture['matches'] && !$capture['ambiguous'] && $capture['native'] !== null &&
				$capture['revision'] !== null;
			if ( self::associate( $token, $output, $title, $matches ) ) {
				$result = self::$previews[$output];
				$result['revision'] = $matches ? $capture['revision'] : null;
				self::$previews[$output] = $result;
			}
			return;
		}
	}

	private static function associate( object $token, ParserOutput $output, ?Title $title, bool $matches ): bool {
		$context = self::$tokens[$token];
		if ( !$title || !$context['title']->equals( $title ) ) {
			return false;
		}
		$output->updateCacheExpiry( 0 );
		self::$previews ??= new \WeakMap();
		// A null revision is an unbound preview, distinct from an ordinary parse.
		$context['revision'] = $matches ? $context['revision'] : null;
		$context['token'] = $token;
		self::$previews[$output] = $context;
		return true;
	}

	public static function active( Parser $parser ): bool {
		if ( !self::$tokens || count( self::$tokens ) === 0 ) {
			return false;
		}
		$options = $parser->getOptions();
		$token = self::token( $options );
		if ( !$token ) {
			return false;
		}
		$output = $parser->getOutput();
		if ( isset( self::$previews[$output] ) ) {
			return self::$previews[$output]['token'] === $token &&
				self::$previews[$output]['title']->equals( $parser->getTitle() );
		}
		// Parsoid expands extension functions in a separate compatibility parser,
		// which receives only fragments and collects metadata into its main output.
		$capture = self::$nativeOutputs[$token] ?? null;
		return $options->getUseParsoid() && method_exists( $parser, 'useParsoidFragments' ) &&
			$parser->useParsoidFragments() &&
			self::associate( $token, $output, $parser->getTitle(),
				$parser->getRevisionId() <= 0 && $capture && $capture['matches'] && !$capture['ambiguous'] );
	}

	public static function revision( Parser $parser ): ?RevisionRecord {
		return self::active( $parser ) ? self::$previews[$parser->getOutput()]['revision'] :
			$parser->getRevisionRecordObject();
	}

	/** Read the saved base independently of Parsoid's unsaved preview revision. */
	public static function nativeRevision( PageConfig $page, ParserOutput $output, Title $owner ): ?RevisionRecord {
		$token = self::token( $page->getParserOptions() );
		if ( !$token ) {
			return null;
		}
		$capture = self::$nativeOutputs[$token] ?? null;
		$content = $page->getRevisionContent();
		$matches = $capture && $capture['matches'] && !$capture['ambiguous'] &&
			$page->getRevisionId() <= 0 && $content && $content->hasRole( SlotRecord::MAIN ) &&
			$content->getContent( SlotRecord::MAIN ) === self::$tokens[$token]['renderedText'];
		if ( $capture && self::$tokens[$token]['title']->equals( $owner ) &&
			( !$matches || ( $capture['native'] !== null && $capture['native']->get() !== $output ) )
		) {
			$capture['ambiguous'] = true;
			self::$nativeOutputs[$token] = $capture;
			$matches = false;
		}
		if ( !self::associate( $token, $output, $owner, $matches ) ) {
			return null;
		}
		if ( $matches ) {
			$context = self::$previews[$output];
			$revision = $context['revision'];
			if ( $revision ) {
				$revision = self::readableCurrent( $owner, (string)$revision->getId() );
				$context['revision'] = $revision;
				self::$previews[$output] = $context;
			}
			$capture['native'] = \WeakReference::create( $output );
			$capture['revision'] = $revision;
			self::$nativeOutputs[$token] = $capture;
			return $revision;
		}
		return null;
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
		$context = self::$previews[$parsed];
		$bindings = BoundSlideHooks::bindings( $parsed );
		if ( $bindings ) {
			// Stop normal article hydration if this preview loses admission after
			// parser markup was generated. A successful preview replaces the sentinel.
			$out->addJsConfigVars( 'wgLayersFormPreview', [ 'unavailable' => true ] );
		}
		if ( $context['request'] !== RequestContext::getMain()->getRequest() ||
			!self::submittedPreview( $context['request'] )
		) {
			return true;
		}
		$revision = $context['revision'];
		if ( $revision && $bindings ) {
			$title = $context['title'];
			if ( !self::readableCurrent( $title, (string)$revision->getId() ) ) {
				return true;
			}
			$text = $context['text'];
			$fields = $parsed->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [];
			try {
				$fields += self::draftRuns( $title, $revision, is_string( $text ) ? $text : '', $bindings, $out );
			} catch ( \DomainException $e ) {
				return true;
			}
			if ( !self::readableCurrent( $title, (string)$revision->getId() ) ||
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
