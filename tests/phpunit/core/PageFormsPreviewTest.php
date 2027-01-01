<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use Article;
use DOMDocument;
use DOMXPath;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\EditPage\EditPage;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\LegacyPreviewContentTransformer;
use MediaWiki\Extension\Layers\Hooks\PageFormsPreview;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Page\WikiPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Permissions\Authority;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use Wikimedia\Rdbms\IDBAccessObject;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * Exercise the optional hook boundary with neither Page Forms nor Cargo required,
 * and the installed Special:FormEdit path when the optional extension is loaded.
 * @covers \MediaWiki\Extension\Layers\Hooks\PageFormsPreview
 * @group Database
 */
class PageFormsPreviewTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	/** Run an actual edit or form preview with its request, user and output in the main context. */
	private function request( Title $title, User $actor, FauxRequest $request, callable $action ): array {
		$globals = array_intersect_key( $GLOBALS, array_flip( [ 'wgTitle', 'wgRequest', 'wgUser', 'wgOut' ] ) );
		// Each simulated HTTP request gets its own core action and output context.
		RequestContext::resetMain();
		$context = RequestContext::getMain();
		$out = new OutputPage( $context );
		$context->setTitle( $title );
		$context->setUser( $actor );
		$context->setRequest( $request );
		$context->setOutput( $out );
		$out->setTitle( $title );
		$GLOBALS['wgTitle'] = $title;
		$GLOBALS['wgUser'] = $actor;
		$GLOBALS['wgRequest'] = $request;
		$GLOBALS['wgOut'] = $out;
		$bufferLevel = ob_get_level();
		ob_start();
		try {
			if ( $request->wasPosted() ) {
				$request->getSession()->setUser( $actor );
				$request->setVal( 'wpEditToken', $actor->getEditToken() );
			}
			$html = $action( $context, $out );
			return [ $html, $out->getJsConfigVars(), $out->getModules() ];
		} finally {
			while ( ob_get_level() > $bufferLevel ) {
				ob_end_clean();
			}
			RequestContext::resetMain();
			foreach ( [ 'wgTitle', 'wgRequest', 'wgUser', 'wgOut' ] as $key ) {
				if ( array_key_exists( $key, $globals ) ) {
					$GLOBALS[$key] = $globals[$key];
				} else {
					unset( $GLOBALS[$key] );
				}
			}
		}
	}

	private function assertPreviewHooks(): void {
		$services = $this->getServiceContainer();
		$hooks = $services->getHookContainer();
		$registered = $hooks->isRegistered( 'PageForms::SetTargetName' );
		// MediaWikiIntegrationTestCase recreates HookContainer when test services are
		// reset. Restore the same callbacks installed by PageOwnedPilotRegistration.
		if ( !$registered ) {
			PageFormsPreview::register( $services );
		}
		if ( !$registered || !$hooks->isRegistered( 'OutputPageParserOutput' ) ) {
			$hooks->register( 'OutputPageParserOutput', static function ( $out, $parsed ) use ( $services ) {
				BoundSlideHooks::output( $out, $parsed, $services->getService( 'LayersPageOwnedPilot' ) );
			} );
		}
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->assertInstanceOf( LegacyPreviewContentTransformer::class, $services->getContentTransformer() );
		}
		foreach ( [ 'PageForms::SetTargetName', 'PageForms::EditFormInitialText', 'PageForms::HTMLBeforeForm',
			'PageForms::WritePageData', 'EditPageGetPreviewContent', 'ArticleParserOptions',
			'ParserPreSaveTransformComplete', 'ParserBeforeInternalParse', 'OutputPageParserOutput' ] as $hook ) {
			$this->assertTrue( $hooks->isRegistered( $hook ), 'Installed preview hook missing: ' . $hook );
		}
	}

	/** Observe the actual edit and parser-options handoff without attaching provenance to the parse. */
	private function watchHandoff( Title $title, array &$sequence ): void {
		$this->setTemporaryHook( 'EditPageGetPreviewContent', static function ( $edit, $content ) use (
			$title, &$sequence
		) {
			if ( $edit->getTitle()->equals( $title ) ) {
				$sequence['edit'] = [ 'outerForm' => RequestContext::getMain()->getTitle()?->isSpecial( 'FormEdit' ),
					'derivativeRequest' => $edit->getContext()->getRequest() !==
						RequestContext::getMain()->getRequest(),
					'targetText' => hash( 'sha256', $content->getText() ) ];
			}
		}, false );
		$this->setTemporaryHook( 'ArticleParserOptions', static function ( $article, $options ) use ( &$sequence ) {
			if ( isset( $sequence['edit'] ) && !isset( $sequence['options'] ) ) {
				$sequence['options'] = is_object( $options->getOption( PageFormsPreview::PARSER_OPTION ) );
			}
		}, false );
		$this->setTemporaryHook( 'ParserPreSaveTransformComplete', static function ( $parser, $text ) use (
			$title, &$sequence
		) {
			$options = $parser->getOptions();
			if ( $parser->getTitle()?->equals( $title ) && $options->getRenderReason() === 'page-preview' ) {
				$sequence['pst'] = [ 'token' => is_object( $options->getOption( PageFormsPreview::PARSER_OPTION ) ),
					'preview' => $options->getIsPreview(), 'text' => hash( 'sha256', $text ) ];
			}
		}, false );
		$this->setTemporaryHook( 'ParserBeforeInternalParse', static function ( $parser, $text ) use (
			$title, &$sequence
		) {
			$options = $parser->getOptions();
			if ( $parser->getTitle()?->equals( $title ) && $options->getRenderReason() === 'page-preview' ) {
				$sequence['parse'] = [ 'token' => is_object( $options->getOption( PageFormsPreview::PARSER_OPTION ) ),
					'preview' => $options->getIsPreview(), 'text' => hash( 'sha256', $text ) ];
			}
		}, false );
	}

	private function editPreview( Title $title, RequestContext $context ): string {
		$article = new Article( $title );
		$article->setContext( $context );
		$editor = class_exists( EditPage::class ) ? new EditPage( $article ) : new \EditPage( $article );
		$editor->setContextTitle( $title );
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			// Older core imports its actual context request by reference.
			$request = $editor->getContext()->getRequest();
			$editor->importFormData( $request );
		} else {
			$editor->importFormData();
		}
		return $editor->getPreviewText();
	}

	public static function providePreviewEngines(): iterable {
		yield 'legacy' => [ false ];
		yield 'native source' => [ true ];
	}

	/** @dataProvider providePreviewEngines */
	public function testPreviewRequiresTheVerifiedBaseEvenWhenOnlyLayersChanged( bool $useParsoid ): void {
		if ( $useParsoid && version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'Native parser previews require MediaWiki 1.47.' );
		}
		$config = [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null ];
		if ( version_compare( MW_VERSION, '1.47', '>=' ) ) {
			$config['UseParsoidParser'] = $useParsoid;
		}
		$this->overrideConfigValues( $config );
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$page = $this->getExistingTestPage( 'LayersFormOwner' );
		$title = $page->getTitle();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		$slide = '{{#Slide:Welcome Slide|canvas=360x220|background=#f3f8fa}}';
		$source = $slide . '{{Step|StepKey=in|Pressure=12 bar}}{{Step|StepKey=out|Pressure=12 bar}}';
		$slot = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$services = $this->getServiceContainer();
		$discovery = new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
		$rows = $discovery->fromText( $title, $page->getId(), $page->getLatest(),
			$title->getPrefixedText(), $source )->forEditor()['sources'];
		$ref = array_column( $rows[1]['fields'], 'ref', 'name' )['Pressure'];
		$linked = json_decode( $slot );
		$layer = $linked->surfaces[0]->layers[0];
		$layer->text = "Pressure \u{FFFC}";
		$layer->richText = [ [ 'text' => 'Pressure ' ], [ 'text' => "\u{FFFC}", 'fieldRef' => $ref ] ];
		$slot = json_encode( $linked );
		$base = $publisher->publish( $title, $actor, $page->getLatest(), $slot, 'Initial',
			new WikitextContent( $source ), $page->getId() );
		$this->assertPreviewHooks();
		$sequence = [];
		$this->watchHandoff( $title, $sequence );
		$legacy = version_compare( MW_VERSION, '1.47', '<' );
		$probeDistinct = $legacy;
		$wrongContext = false;
		if ( $legacy ) {
			$this->setTemporaryHook( 'EditPageGetPreviewContent', function ( $edit, $content ) use (
				$title, $services, &$probeDistinct, &$wrongContext
			) {
				if ( !$edit->getTitle()->equals( $title ) || ( !$probeDistinct && !$wrongContext ) ) {
					return;
				}
				$context = $edit->getContext();
				$page = $services->getWikiPageFactory()->newFromTitle( $title );
				$options = $page->makeParserOptions( $context );
				$options->setRenderReason( 'page-preview' );
				$options->setIsPreview( true );
				$options->setIsSectionPreview( false );
				// An unrelated transform cannot borrow a pending preview using the same text.
				$probe = $wrongContext ? $content : new WikitextContent( $content->getText() );
				$target = $wrongContext ? Title::newFromText( 'Unrelated preview transform' ) : $page;
				$pst = $services->getContentTransformer()->preSaveTransform( $probe, $target,
					$context->getUser(), $options );
				$this->assertNull( $options->getOption( PageFormsPreview::PARSER_OPTION ) );
				if ( !$wrongContext ) {
					$unrelated = $services->getContentRenderer()->getParserOutput( $pst, $target, null, $options );
					$this->assertSame( [], BoundSlideHooks::bindings( $unrelated ) );
					$this->assertFalse( PageFormsPreview::output( new OutputPage( $context ), $unrelated ) );
				}
				$probeDistinct = false;
			}, false );
		}
		$hooks = $services->getHookContainer();
		$special = Title::newFromText( 'Special:FormEdit' );
		$formAvailable = !$useParsoid && $special->isSpecial( 'FormEdit' );
		$requestTitle = $formAvailable ? $special : $title;
		$selector = $title->getPrefixedText();
		try {
			MigrationState::markComplete( $this->getDb() );
			$this->request( $requestTitle, $actor, new FauxRequest(), function () use ( $title, $source, $base ) {
				// Optional form preload verification also works without Page Forms installed.
				$form = new PageFormsPreview();
				$form->start( $title->getPrefixedText() );
				$form->verify( 'different source', $title );
				$html = '';
				$form->hidden( $title, $html );
				$this->assertSame( '', $html );
				$form->verify( $source, $title );
				$form->hidden( $title, $html );
				$this->assertStringContainsString( 'name="wpLayersPreviewBase"', $html );
				$this->assertStringContainsString( 'value="' . $base . '"', $html );
				return $html;
			} );

			$draft = '{{#layers_fields:presentation|Pressure=19 bar}}' . $slide .
				'{{Step|StepKey=out|Pressure=8 bar}}{{Step|StepKey=in|Pressure=19 bar}}' . "\n~~~~";
			$post = function ( $id ) use (
				$requestTitle, $formAvailable, $actor, $title, $selector, $draft, $hooks, $services
			) {
				$params = $this->postedFields( $draft ) + ( $formAvailable ?
					[ 'editRevId' => '0', 'wpLayersPreviewBase' => (string)$id ] :
					[ 'editRevId' => (string)$id, 'action' => 'submit' ] );
				return $this->request( $requestTitle, $actor, new FauxRequest( $params, true ),
					function ( $context ) use ( $selector, $draft, $title, $hooks, $services, $formAvailable ) {
						if ( $formAvailable ) {
							$hooks->run( 'PageForms::SetTargetName', [ &$selector, 'SOP' ] );
							$hooks->run( 'PageForms::WritePageData', [ 'SOP', &$title, &$draft ] );
						}
						// The same title and text do not confer provenance on unrelated parser options.
						$options = ParserOptions::newFromAnon();
						$options->setIsPreview( true );
						$unrelated = $services->getParserFactory()->create()->parse( $draft, $title, $options );
						$this->assertSame( [], BoundSlideHooks::bindings( $unrelated ) );
						$this->assertFalse( PageFormsPreview::output( new OutputPage( $context ), $unrelated ) );
						return $this->editPreview( $title, $context );
					} );
			};
			[ $preview, $vars ] = $post( $base );
			$this->assertArrayHasKey( 'wgLayersFormPreview', $vars, json_encode( $sequence ) );
			if ( $legacy ) {
				$this->assertFalse( $sequence['options'] ?? false );
				$this->assertTrue( $sequence['parse']['token'] );
			} else {
				$this->assertTrue( $sequence['options'] );
			}
			$this->assertTrue( $sequence['pst']['token'] );
			$this->assertNotSame( $sequence['edit']['targetText'], $sequence['pst']['text'] );
			$config = $vars['wgLayersFormPreview'];
			$this->assertSame( $base, $config['revisionId'] );
			$this->assertSame( $title->getPrefixedDBkey(), $config['owner'] );
			$this->assertArrayHasKey( '["presentation","Pressure","19 bar"]', $config['fields'] );
			$this->assertArrayHasKey( '["presentation","@title:1","19 bar"]', $config['fields'] );
			$this->assertStringNotContainsString( $ref, json_encode( $config ) );
			$this->assertStringNotContainsString( '8 bar', json_encode( $config ) );
			$this->assertStringContainsString( 'data-layers-binding=', $preview );
			$this->assertStringNotContainsString( 'data-layers-creation=', $preview );
			if ( $legacy ) {
				// Even the exact object cannot grant provenance to a different target, and is consumed once.
				$wrongContext = true;
				[ $refused, $refusedVars ] = $post( $base );
				$this->assertArrayNotHasKey( 'wgLayersFormPreview', $refusedVars );
				$this->assertStringNotContainsString( 'data-layers-binding=', $refused );
				$this->assertStringNotContainsString( 'data-layers-creation=', $refused );
				$wrongContext = false;
			}

			$doc = json_decode( $slot );
			$doc->surfaces[0]->layers[] = (object)[ 'id' => 'newpin', 'type' => 'marker', 'x' => 1, 'y' => 2 ];
			$next = $publisher->publish( $title, $actor, $base, json_encode( $doc ), 'Layer only' );
			$this->assertGreaterThan( $base, $next );
			foreach ( [ $base, '', '0' . $next ] as $invalid ) {
				[ $empty, $vars ] = $post( $invalid );
				$this->assertArrayNotHasKey( 'wgLayersFormPreview', $vars );
				$this->assertStringNotContainsString( 'data-layers-binding=', $empty );
				$this->assertStringContainsString( 'aspect-ratio:360/220', $empty );
				$this->assertStringContainsString( 'background:#f3f8fa', $empty );
			}
		} finally {
			MigrationState::clear( $this->getDb() );
		}
	}

	private function postedFields( string $text ): array {
		return [ 'wpPreview' => '1', 'wpTextbox1' => $text, 'wpStarttime' => wfTimestampNow(),
			'wpEdittime' => wfTimestampNow(), 'wpUltimateParam' => '1', 'wpUnicodeCheck' => 'ℳ𝒲♥𝓊𝓃𝒾𝒸ℴ𝒹ℯ' ];
	}

	/** Configure a real isolated repository for both single-file and native batched lookup. */
	private function nativeRepository(): void {
		$this->setUpMigration();
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $repo );
		$repos->method( 'findFile' )->willReturnCallback( static function ( $title, $options = [] ) use ( $repo ) {
			return $repo->findFile( $title, $options );
		} );
		$repos->method( 'findFiles' )->willReturnCallback( static function ( array $files, $flags = 0 ) use ( $repo ) {
			$lookups = [];
			foreach ( $files as $file ) {
				$item = is_array( $file ) ? $file : [ 'title' => $file ];
				$title = File::normalizeTitle( $item['title'] );
				if ( $title ) {
					$item['title'] = $title;
					$lookups[$title->getDBkey()] = $item;
				}
			}
			return $repo->findFiles( $lookups, $flags );
		} );
		$this->setService( 'RepoGroup', $repos );
	}

	private function fileSurface( File $file, string $kind, string $id, string $name, int $page ): array {
		return [
			'id' => $id, 'kind' => $kind, 'label' => $name,
			'canvas' => [ 'width' => $file->getWidth( $page ), 'height' => $file->getHeight( $page ),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [ [ 'id' => 'title', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Private fixture' ] ],
			'readingOrder' => [ 'title' ],
			'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $file->getName(),
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => $page ],
		];
	}

	private function slots( WikiPage $owner ): array {
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle(
			$owner->getTitle(), 0, IDBAccessObject::READ_LATEST );
		return [ $revision->getId(), $revision->getContent( 'main', RevisionRecord::RAW )->getText(),
			$revision->getContent( 'layers', RevisionRecord::RAW )->getText() ];
	}

	/** Parse only the actual preview region, excluding Page Forms' own icons and form fields. */
	private function previewXPath( string $html ): DOMXPath {
		$doc = new DOMDocument();
		$doc->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		return new DOMXPath( $doc );
	}

	/** Actual stock Page Forms request on the older native legacy-parser path. */
	public function testLegacyPageFormsUsesExactSavedRevisionForSubmittedPreview(): void {
		if ( version_compare( MW_VERSION, '1.47', '>=' ) ||
			!ExtensionRegistry::getInstance()->isLoaded( 'PageForms' ) ) {
			$this->markTestSkipped( 'Legacy form preview requires older MediaWiki with Page Forms.' );
		}
		$version = (string)ExtensionRegistry::getInstance()->getAllThings()['PageForms']['version'];
		if ( version_compare( $version, '6.2.1', '<' ) ) {
			$this->markTestSkipped( 'This real legacy form qualification uses Page Forms 6.2.1+.' );
		}
		$this->overrideConfigValues( [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null,
			'RateLimits' => [] ] );
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$owner = $this->getExistingTestPage( 'Layers legacy form preview ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$pageId = $owner->getId();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers', 'createpage', 'createtalk' ] );
		$name = 'LayersLegacyPreview' . wfRandomString( 8 );
		$this->editPage( "Template:$name", "Draft field witness {{{Pressure|}}}\n" .
			'{{#layers_fields:presentation|Pressure={{{Pressure|}}}}}' . "\n" .
			'{{#Slide:Welcome Slide|layerset=Welcome Slide|canvas=360x220|background=#f3f8fa}}' );
		$this->editPage( "Form:$name", '{{{for template|' . $name . '}}}' . "\n" .
			'{{{field|Pressure}}}' . "\n" . '{{{end template}}}' . "\n" .
			'{{{standard input|save}}} {{{standard input|preview}}} {{{standard input|cancel}}}' );
		$source = '{{' . $name . "\n|Pressure=12 bar\n}}";
		$services = $this->getServiceContainer();
		$discovery = new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
		$catalog = $discovery->fromText( $title, $pageId, $owner->getLatest(), $title->getPrefixedText(), $source );
		$ref = array_column( $catalog->forEditor()['sources'][1]['fields'], 'ref', 'name' )['Pressure'];
		$document = json_decode(
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		$document['surfaces'][0]['layers'][0]['text'] = "Pressure \u{FFFC}";
		$document['surfaces'][0]['layers'][0]['richText'] = [
			[ 'text' => 'Pressure ' ], [ 'text' => "\u{FFFC}", 'fieldRef' => $ref ]
		];
		$base = $publisher->publish( $title, $actor, $owner->getLatest(), json_encode( $document ), 'Initial',
			new WikitextContent( $source ), $pageId );
		$special = Title::newFromText( 'Special:FormEdit' );
		$query = $name . '/' . $title->getPrefixedText();
		$call = function ( array $params = [], bool $posted = false ) use (
			$special, $actor, $query, $services
		): array {
			return $this->request( $special, $actor, new FauxRequest( $params, $posted ),
				static function ( $context, $out ) use ( $query, $services ) {
					$form = $services->getSpecialPageFactory()->getPage( 'FormEdit' );
					$form->setContext( $context );
					$form->execute( $query );
					return $out->getHTML();
				} );
		};
		$this->assertPreviewHooks();
		$sequence = [];
		$this->watchHandoff( $title, $sequence );
		try {
			MigrationState::markComplete( $this->getDb() );
			$snapshot = $this->slots( $owner );
			[ $initial ] = $call();
			$this->assertSame( (string)$base, $this->previewXPath( $initial )->evaluate(
				'string(//input[@name="wpLayersPreviewBase"]/@value)' ) );
			$params = [ $name => [ 'Pressure' => '19 bar' ], 'wpPreview' => 'Show preview',
				'wpUltimateParam' => '1', 'wpLayersPreviewBase' => (string)$base ];
			[ $html, $vars, $modules ] = $call( $params, true );
			$this->assertStringContainsString( 'Draft field witness 19 bar', $html );
			$this->assertSame( (string)$base, $this->previewXPath( $html )->evaluate(
				'string(//input[@name="wpLayersPreviewBase"]/@value)' ) );
			$this->assertArrayHasKey( 'wgLayersFormPreview', $vars, json_encode( $sequence ) );
			$config = $vars['wgLayersFormPreview'];
			$this->assertSame( $base, $config['revisionId'] );
			$this->assertSame( $title->getPrefixedDBkey(), $config['owner'] );
			$this->assertArrayHasKey( '["presentation","Pressure","19 bar"]', $config['fields'] );
			$this->assertArrayHasKey( '["presentation","@title:1","19 bar"]', $config['fields'] );
			$this->assertStringNotContainsString( $ref, json_encode( $config ) );
			$this->assertStringNotContainsString( '12 bar', json_encode( $config ) );
			$this->assertTrue( $sequence['edit']['outerForm'] );
			$this->assertTrue( $sequence['edit']['derivativeRequest'] );
			$this->assertTrue( $sequence['pst']['token'] );
			$this->assertTrue( $sequence['parse']['token'] );
			$this->assertFalse( $sequence['options'] ?? false );
			$slides = $this->previewXPath( $html )->query(
				'//*[@id="wikiPreview"]//*[@data-layers-binding="v1:' . $pageId . ':presentation"]' );
			$this->assertSame( 1, $slides->length );
			$this->assertSame( '1', $slides->item( 0 )->getAttribute( 'data-layers-noedit' ) );
			$this->assertStringNotContainsString( 'data-layers-creation=', $html );
			$this->assertContains( 'ext.layers.history', $modules );
			$this->assertSame( $snapshot, $this->slots( $owner ) );

			// A layer-only revision invalidates the original submitted base, even with identical main text.
			$document['surfaces'][0]['layers'][] = [ 'id' => 'newpin', 'type' => 'marker', 'x' => 1, 'y' => 2 ];
			$next = $publisher->publish( $title, $actor, $base, json_encode( $document ), 'Layer-only save' );
			$this->assertGreaterThan( $base, $next );
			$snapshot = $this->slots( $owner );
			$this->assertSame( $source, $snapshot[1] );
			[ $html, $vars ] = $call( $params, true );
			$this->assertStringContainsString( 'Draft field witness 19 bar', $html );
			$this->assertArrayNotHasKey( 'wgLayersFormPreview', $vars );
			$this->assertStringNotContainsString( 'data-layers-binding=', $html );
			$this->assertStringNotContainsString( 'data-layers-creation=', $html );
			$this->assertStringContainsString( 'aspect-ratio:360/220', $html );
			$this->assertStringContainsString( 'background:#f3f8fa', $html );
			$this->assertSame( $snapshot, $this->slots( $owner ) );
		} finally {
			MigrationState::clear( $this->getDb() );
		}
	}

	public static function provideNativePreviewCaptions(): array {
		return [ 'literal' => [ false ], 'complex submitted caption' => [ true ] ];
	}

	/**
	 * Actual native Page Forms request path, repeated same-file media, PDF and slide draft fields.
	 * @dataProvider provideNativePreviewCaptions
	 */
	public function testNativePageFormsUsesExactSavedRevisionForSubmittedPreview( bool $complex ): void {
		if ( version_compare( MW_VERSION, '1.47', '<' ) ||
			!ExtensionRegistry::getInstance()->isLoaded( 'PageForms' ) ||
			!ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'Native form preview requires MediaWiki 1.47, Page Forms and PDF Handler.' );
		}
		$version = (string)ExtensionRegistry::getInstance()->getAllThings()['PageForms']['version'];
		if ( version_compare( $version, '6.1', '<' ) ) {
			$this->markTestSkipped( 'Native preview qualification requires Page Forms 6.1+ Parsoid support.' );
		}
		$this->overrideConfigValues( [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null,
			'UseParsoidParser' => true, 'RateLimits' => [] ] );
		// Page Forms 6 still passes its simulated form request into this deprecated core method.
		$this->hideDeprecated( 'MediaWiki\\EditPage\\EditPage::importFormData with non-null $request' );
		$this->nativeRepository();
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$owner = $this->getExistingTestPage( 'Layers native form preview ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers', 'createpage', 'createtalk' ] );
		$name = 'LayersPreview' . wfRandomString( 8 );
		$image = $this->upload( $name . '.png' );
		$pdf = $this->upload( $name . '.pdf', 'test-multipage.pdf' );
		$imageName = $image->getName();
		$pdfName = $pdf->getName();
		$pageId = $owner->getId();
		$foreign = $this->getExistingTestPage( 'Unrelated native preview ' . wfRandomString( 8 ) );
		$firstCaption = 'First caption';
		if ( $complex ) {
			$captionTemplate = 'Native preview caption ' . wfRandomString( 8 );
			$this->editPage( 'Template:' . $captionTemplate,
				"<b>{{{value}}}</b> [[Project:Native preview caption target|instruction]]" );
			$firstCaption = '{{' . $captionTemplate . '|value=First caption {{{Pressure|}}}}}';
		}
		$this->editPage( "Template:$name", "Draft field witness {{{Pressure|}}}\n" .
			'{{#layers_fields:presentation|Pressure={{{Pressure|}}}}}' . "\n" .
			"{{#layers_fields:file=File:$imageName|layerset=First set|Pressure={{{Pressure|}}}}}\n" .
			"[[File:$imageName|thumb|link=First native target|$firstCaption|layerset=First set]]\n" .
			"[[File:$imageName|thumb|link=Second native target|Second caption|layerset=Second set]]\n" .
			"[[File:$pdfName|thumb|page=2|PDF second page|layerset=Checks]]\n" .
			'{{#Slide:Welcome Slide|layerset=Welcome Slide|canvas=360x220|background=#f3f8fa}}' . "\n" .
			"{{#Slide:$pageId:Welcome Slide|canvas=360x220|background=#f3f8fa}}\n" .
			"{{#Slide:Unknown slide|layersbinding=v1:$pageId:missing|canvas=360x220|background=#f3f8fa}}\n" .
			'{{#Slide:Unknown slide|layersbinding=v1:' . $foreign->getId() .
			':missing|canvas=360x220|background=#f3f8fa}}' );
		$this->editPage( "Form:$name", '{{{for template|' . $name . '}}}' . "\n" .
			'{{{field|Pressure}}}' . "\n" . '{{{end template}}}' . "\n" .
			'{{{standard input|save}}} {{{standard input|preview}}} {{{standard input|cancel}}}' );
		$source = '{{' . $name . "\n|Pressure=12 bar\n}}";
		$document = json_decode(
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		$document['surfaces'][] = $this->fileSurface( $image, 'image', 'first-image', 'First set', 1 );
		$document['surfaces'][] = $this->fileSurface( $image, 'image', 'second-image', 'Second set', 1 );
		$document['surfaces'][] = $this->fileSurface( $pdf, 'pdf', 'checks', 'Checks', 2 );
		$services = $this->getServiceContainer();
		$discovery = new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
		$catalog = $discovery->fromText( $title, $pageId, $owner->getLatest(), $title->getPrefixedText(), $source );
		$ref = array_column( $catalog->forEditor()['sources'][1]['fields'], 'ref', 'name' )['Pressure'];
		foreach ( $document['surfaces'] as &$surface ) {
			$surface['layers'][0]['text'] = "Pressure \u{FFFC}";
			$surface['layers'][0]['richText'] = [ [ 'text' => 'Pressure ' ],
				[ 'text' => "\u{FFFC}", 'fieldRef' => $ref ] ];
		}
		unset( $surface );
		$base = $publisher->publish( $title, $actor, $owner->getLatest(), json_encode( $document ), 'Initial',
			new WikitextContent( $source ), $pageId );
		$special = Title::newFromText( 'Special:FormEdit' );
		$query = $name . '/' . $title->getPrefixedText();
		$call = function ( array $params = [], bool $posted = false, ?callable $after = null ) use (
			$special, $actor, $query, $services
		) {
			return $this->request( $special, $actor, new FauxRequest( $params, $posted ),
				static function ( $context, $out ) use ( $query, $services, $after ) {
					$form = $services->getSpecialPageFactory()->getPage( 'FormEdit' );
					$form->setContext( $context );
					$form->execute( $query );
					if ( $after !== null ) {
						$after();
					}
					return $out->getHTML();
				} );
		};
		$nativeOutputs = [];
		$this->setTemporaryHook( 'OutputPageParserOutput', static function ( $out, $parsed ) use ( &$nativeOutputs ) {
			if ( str_contains( $parsed->getContentHolderText(), 'Draft field witness 19 bar' ) ) {
				$nativeOutputs[] = $parsed;
			}
		}, false );
		$this->assertPreviewHooks();
		$sequence = [];
		$this->watchHandoff( $title, $sequence );
		$preload = [];
		$this->setTemporaryHook( 'PageForms::SetTargetName', static function ( $target ) use ( &$preload ) {
			$preload['target'] = Title::newFromText( $target )?->getPrefixedDBkey();
			$preload['special'] = RequestContext::getMain()->getTitle()?->isSpecial( 'FormEdit' );
		}, false );
		$this->setTemporaryHook( 'PageForms::EditFormInitialText', static function ( $text, $target ) use (
			&$preload, $source
		) {
			$preload['exactText'] = $text === $source;
			$preload['title'] = $target?->getPrefixedDBkey();
			$preload['revision'] = $target?->getLatestRevID( IDBAccessObject::READ_LATEST );
			$preload['cachedRevision'] = $target?->getLatestRevID();
			$preload['primaryRevision'] = $target ? MediaWikiServices::getInstance()->getRevisionLookup()
				->getRevisionByTitle( $target, 0, IDBAccessObject::READ_LATEST )?->getId() : null;
		}, false );
		$this->setTemporaryHook( 'PageForms::HTMLBeforeForm', static function ( $target, $html ) use ( &$preload ) {
			$preload['hidden'] = str_contains( $html, 'wpLayersPreviewBase' );
		}, false );
		try {
			MigrationState::markComplete( $this->getDb() );
			$snapshot = $this->slots( $owner );
			[ $initial ] = $call();
			$this->assertSame( [ 'target' => $title->getPrefixedDBkey(), 'special' => true,
				'exactText' => true, 'title' => $title->getPrefixedDBkey(), 'revision' => $base,
				'cachedRevision' => $base, 'primaryRevision' => $base, 'hidden' => true ], $preload );
			$this->assertStringContainsString( 'name="wpLayersPreviewBase"', $initial );
			$this->assertSame( (string)$base, $this->previewXPath( $initial )->evaluate(
				'string(//input[@name="wpLayersPreviewBase"]/@value)' ) );
			$params = [ $name => [ 'Pressure' => '19 bar' ], 'wpPreview' => 'Show preview',
				'wpUltimateParam' => '1', 'wpLayersPreviewBase' => (string)$base ];
			[ $html, $vars, $modules ] = $call( $params, true, function () use (
				&$nativeOutputs, $actor, $title, &$sequence
			) {
				$this->assertNotEmpty( $nativeOutputs, json_encode( $sequence ) );
				$parsed = end( $nativeOutputs );
				$this->assertNotSame( [], BoundSlideHooks::bindings( $parsed ) );
				// A denied output reader must receive the unavailable sentinel when bindings
				// were already rendered. The draft metadata and layer reads stay unavailable.
				$authority = $this->createMock( Authority::class );
				$authority->method( 'getUser' )->willReturn( $actor );
				$authority->method( 'authorizeRead' )->willReturn( false );
				$deniedContext = new RequestContext();
				$deniedContext->setAuthority( $authority );
				$deniedContext->setTitle( $title );
				$deniedOutput = new OutputPage( $deniedContext );
				$this->assertTrue( PageFormsPreview::output( $deniedOutput, $parsed ) );
				$this->assertSame( [ 'unavailable' => true ], $deniedOutput->getJsConfigVars()['wgLayersFormPreview'] );
			} );
			$this->assertStringContainsString( 'Draft field witness 19 bar', $html );
			$this->assertSame( (string)$base, $this->previewXPath( $html )->evaluate(
				'string(//input[@name="wpLayersPreviewBase"]/@value)' ) );
			$expected = [ 'presentation', 'first-image', 'second-image', 'checks' ];
			$this->assertNativePreview( $html, $vars, $modules, $title, $pageId, $base, $expected, $ref );
			if ( $complex ) {
				$this->assertNativeComplexCaption( $html );
			}
			$evidence = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
			if ( $evidence ) {
				$preview = $this->previewXPath( $html )->query( '//*[@id="wikiPreview"]' )->item( 0 );
				file_put_contents( dirname( $evidence ) . ( $complex ? '/parsoid-complex-preview-browser.json' :
					'/page-forms-preview-browser.json' ), json_encode( [
					'html' => $preview->ownerDocument->saveHTML( $preview ), 'preview' => $vars['wgLayersFormPreview'],
					'surfaces' => $document['surfaces'],
				], JSON_THROW_ON_ERROR ) );
			}
			$this->assertSame( $snapshot, $this->slots( $owner ) );

			// Ordinary source preview has a different submitted-base field and entry point.
			$draft = str_replace( '12 bar', '19 bar', $source );
			$previewImages = 3;
			if ( $complex ) {
				$draft .= "\n\n<gallery>\nFile:$imageName|{{" . $captionTemplate .
					'|value=Direct gallery preview 19 bar}}|layerset=First set' . "\n</gallery>";
				$previewImages++;
			}
			$sourceParams = $this->postedFields( $draft ) + [ 'action' => 'submit', 'editRevId' => (string)$base ];
			[ $html, $vars, $modules ] = $this->request( $title, $actor, new FauxRequest( $sourceParams, true ),
				fn ( $context ) => '<div id="wikiPreview">' . $this->editPreview( $title, $context ) . '</div>' );
			$this->assertNativePreview( $html, $vars, $modules, $title, $pageId, $base, $expected, $ref,
				$previewImages );
			if ( $complex ) {
				$this->assertNativeComplexCaption( $html );
				$xpath = $this->previewXPath( $html );
				$caption = $xpath->query( '//*[@id="wikiPreview"]//li[contains(@class,"gallerybox") and .//img[' .
					'contains(@data-layers-binding,":first-image")]]//div[contains(@class,"gallerytext")]' )->item( 0 );
				$this->assertNotNull( $caption );
				$this->assertSame( 'Direct gallery preview 19 bar instruction', trim( $caption->textContent ) );
				$this->assertSame( 'Direct gallery preview 19 bar',
					$caption->getElementsByTagName( 'b' )->item( 0 )->textContent );
				$this->assertStringContainsString( 'Native_preview_caption_target',
					$caption->getElementsByTagName( 'a' )->item( 0 )->getAttribute( 'href' ) );
			}
			$this->assertSame( $snapshot, $this->slots( $owner ) );

			// A new layer-only revision must invalidate the submitted form despite identical main text.
			$document['surfaces'][0]['layers'][] = [ 'id' => 'newpin', 'type' => 'marker', 'x' => 1, 'y' => 2 ];
			$next = $publisher->publish( $title, $actor, $base, json_encode( $document ), 'Layer-only save' );
			$this->assertGreaterThan( $base, $next );
			$snapshot = $this->slots( $owner );
			$this->assertSame( $source, $snapshot[1] );
			foreach ( [ (string)$base, '', '0' . $next, (string)$foreign->getLatest() ] as $invalid ) {
				$params['wpLayersPreviewBase'] = $invalid;
				[ $html, $vars ] = $call( $params, true );
				$this->assertNativeFallback( $html, $vars );
				$this->assertSame( $snapshot, $this->slots( $owner ) );
			}
			unset( $params['wpLayersPreviewBase'] );
			[ $html, $vars ] = $call( $params, true );
			$this->assertNativeFallback( $html, $vars );
			$this->assertSame( $snapshot, $this->slots( $owner ) );
			[ $html, $vars ] = $this->request( $title, $actor, new FauxRequest( $sourceParams, true ),
				fn ( $context ) => '<div id="wikiPreview">' . $this->editPreview( $title, $context ) . '</div>' );
			$this->assertNativeFallback( $html, $vars, $previewImages );
			$this->assertSame( $snapshot, $this->slots( $owner ) );

			// Visibility is verified against the primary even for an inconsistent text-hidden
			// current revision. This synthetic change is confined to the test transaction.
			$params['wpLayersPreviewBase'] = (string)$next;
			try {
				$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
					->set( [ 'rev_deleted' => RevisionRecord::DELETED_TEXT ] )
					->where( [ 'rev_id' => $next ] )->caller( __METHOD__ )->execute();
				[ $html, $vars ] = $call( $params, true );
				$this->assertNativeFallback( $html, $vars );
			} finally {
				$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => 0 ] )
					->where( [ 'rev_id' => $next ] )->caller( __METHOD__ )->execute();
			}
			$this->assertSame( $snapshot, $this->slots( $owner ) );
			$this->assertNotEmpty( $nativeOutputs, 'Actual draft parser output was observed.' );
			foreach ( $nativeOutputs as $parsed ) {
				$this->assertNotNull( $parsed->getExtensionData( 'core:parsoid-version' ) );
				$this->assertSame( 0, $parsed->getCacheExpiry() );
				$this->assertArrayNotHasKey( 'wgLayersFormPreview', $parsed->getJsConfigVars(),
					'The request-local preview config belongs only to OutputPage.' );
			}
		} finally {
			MigrationState::clear( $this->getDb() );
		}
	}

	public function testSubmittedStandaloneTemplateDefaultUsesVerifiedSavedBase(): void {
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'Native standalone preview requires MediaWiki 1.47.' );
		}
		$this->overrideConfigValues( [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null,
			'UseParsoidParser' => true, 'RateLimits' => [] ] );
		$this->nativeRepository();
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$owner = $this->getExistingTestPage( 'Template:Native standalone preview ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers', 'createpage', 'createtalk' ] );
		$image = $this->upload( 'LayersStandalonePreview' . wfRandomString( 8 ) . '.png', 'test-standalone-image.png' );
		$source = '[[File:' . $image->getName() .
			'|thumb|170px|Saved instruction|layerset={{{set|Saved marks}}}]]';
		$draft = str_replace( [ 'Saved instruction', 'Saved marks' ],
			[ 'Submitted instruction', 'Preview marks' ], $source );
		$base = $publisher->publish( $title, $actor, $owner->getLatest(), json_encode( [
			'schemaVersion' => 1, 'surfaces' => [
				$this->fileSurface( $image, 'image', 'saved', 'Saved marks', 1 ),
				$this->fileSurface( $image, 'image', 'preview', 'Preview marks', 1 ),
			],
		], JSON_THROW_ON_ERROR ), 'Initial standalone fixture', new WikitextContent( $source ), $owner->getId() );
		$this->assertPreviewHooks();
		$sequence = [];
		$this->watchHandoff( $title, $sequence );
		try {
			MigrationState::markComplete( $this->getDb() );
			$snapshot = $this->slots( $owner );
			$render = function ( string $text, string $revisionId ) use ( $title, $actor ) {
				$params = $this->postedFields( $text ) + [ 'action' => 'submit', 'editRevId' => $revisionId ];
				return $this->request( $title, $actor, new FauxRequest( $params, true ),
					fn ( $context ) => '<div id="wikiPreview">' . $this->editPreview( $title, $context ) . '</div>' );
			};
			[ $html, $vars, $modules ] = $render( $draft, (string)$base );
			[ $staleHtml, $staleVars ] = $render( $draft, '0' );
			$unresolved = str_replace( '|layerset=', '|link={{{target|Unverified target}}}|layerset=', $draft );
			[ $unresolvedHtml, $unresolvedVars ] = $render( $unresolved, (string)$base );
			$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
			if ( $witness ) {
				file_put_contents( dirname( $witness ) . '/parsoid-standalone-preview-diagnostic.json',
					json_encode( [ 'source' => $source, 'draft' => $draft, 'html' => $html,
						'context' => $vars['wgLayersFormPreview'] ?? null, 'stale' => $staleHtml,
						'unresolved' => $unresolvedHtml, 'sequence' => $sequence ], JSON_THROW_ON_ERROR ) );
			}
			$xpath = $this->previewXPath( $html );
			$binding = 'v1:' . $owner->getId() . ':preview';
			$this->assertSame(
				$binding,
				$xpath->evaluate( 'string(//*[@id="wikiPreview"]//img/@data-layers-binding)' )
			);
			$this->assertSame( (string)$base,
				$xpath->evaluate( 'string(//*[@id="wikiPreview"]//img/@data-layers-revision)' ) );
			$this->assertSame( 'Submitted instruction',
				trim( $xpath->evaluate( 'string(//*[@id="wikiPreview"]//figcaption)' ) ) );
			$this->assertSame( $base, $vars['wgLayersFormPreview']['revisionId'] );
			$this->assertSame( $title->getPrefixedDBkey(), $vars['wgLayersFormPreview']['owner'] );
			$this->assertContains( 'ext.layers.history', $modules );
			$bound = $this->pilot->prepareBoundViewers( $title, $base, [ $binding ], $actor, false, true );
			$viewer = $this->pilot->prepareFullSizeViewer( $title, $base, $binding, $actor, null, true );
			$this->assertSame( 'Preview marks', $viewer['pages'][0]['surface']['label'] );
			$this->assertArrayNotHasKey( 'editUrl', $bound[$binding] );
			if ( $witness ) {
				file_put_contents( dirname( $witness ) . '/parsoid-standalone-submitted-preview-browser.json',
					json_encode( [ 'owner' => $title->getPrefixedDBkey(), 'pageId' => $owner->getId(),
						'revisionId' => $base, 'currentRevisionId' => $base, 'binding' => $binding,
						'html' => $html, 'bound' => $bound, 'viewer' => $viewer,
						'preview' => $vars['wgLayersFormPreview'],
						'fileName' => $image->getName() ], JSON_THROW_ON_ERROR ) );
			}
			foreach ( [ $html, $staleHtml, $unresolvedHtml ] as $markup ) {
				$this->assertCount( 0, $this->previewXPath( $markup )->query( '//*[@data-layers-creation]' ) );
			}
			foreach ( [ [ $staleHtml, $staleVars ], [ $unresolvedHtml, $unresolvedVars ] ] as [ $markup, $config ] ) {
				$this->assertCount( 0, $this->previewXPath( $markup )->query( '//*[@data-layers-binding]' ) );
				$this->assertTrue( !isset( $config['wgLayersFormPreview'] ) ||
					( $config['wgLayersFormPreview']['unavailable'] ?? false ) );
			}
			$this->assertSame( $snapshot, $this->slots( $owner ) );
		} finally {
			MigrationState::clear( $this->getDb() );
		}
	}

	private function assertNativePreview( string $html, array $vars, array $modules, Title $title, int $pageId,
		int $base, array $surfaces, string $ref, int $previewImages = 3
	): void {
		$config = $vars['wgLayersFormPreview'];
		$this->assertSame( $title->getPrefixedDBkey(), $config['owner'] );
		$this->assertSame( $base, $config['revisionId'] );
		$this->assertContains( 'ext.layers.history', $modules );
		$xpath = $this->previewXPath( $html );
		$nodes = $xpath->query( '//*[@id="wikiPreview"]//*[@data-layers-binding]' );
		$bindings = [];
		foreach ( $nodes as $element ) {
			$bindings[] = $element->getAttribute( 'data-layers-binding' );
			$this->assertSame( (string)$base, $element->getAttribute( 'data-layers-revision' ) );
			$this->assertSame( '1', $element->getAttribute( 'data-layers-noedit' ) );
		}
		$this->assertEqualsCanonicalizing( array_map( static fn ( $id ) => "v1:$pageId:$id", $surfaces ),
			array_values( array_unique( $bindings ) ) );
		$this->assertSame( $previewImages,
			$xpath->query( '//*[@id="wikiPreview"]//img[@data-layers-binding]' )->length );
		$this->assertStringContainsString( 'First native target', str_replace( '_', ' ', $html ) );
		$this->assertStringContainsString( 'Second native target', str_replace( '_', ' ', $html ) );
		$this->assertStringNotContainsString( 'data-layers-creation=', $html );
		$this->assertStringContainsString( 'aspect-ratio:360/220', $html );
		$this->assertArrayHasKey( '["presentation","Pressure","19 bar"]', $config['fields'] );
		$this->assertArrayHasKey( '["first-image","Pressure","19 bar"]', $config['fields'] );
		foreach ( $surfaces as $id ) {
			$this->assertArrayHasKey( json_encode( [ $id, '@title:1', '19 bar' ] ), $config['fields'] );
		}
		$this->assertStringNotContainsString( $ref, json_encode( $config ) );
		$this->assertStringNotContainsString( '12 bar', json_encode( $config ) );
	}

	private function assertNativeComplexCaption( string $html ): void {
		$xpath = $this->previewXPath( $html );
		$caption = $xpath->query( '//*[@id="wikiPreview"]//figure[.//img[' .
			'contains(@data-layers-binding,":first-image")]]/figcaption' )->item( 0 );
		$this->assertNotNull( $caption );
		$this->assertSame( 'First caption 19 bar instruction', trim( $caption->textContent ) );
		$this->assertSame( 'First caption 19 bar', $caption->getElementsByTagName( 'b' )->item( 0 )->textContent );
		$this->assertStringContainsString( 'Native_preview_caption_target',
			$caption->getElementsByTagName( 'a' )->item( 0 )->getAttribute( 'href' ) );
	}

	private function assertNativeFallback( string $html, array $vars, int $previewImages = 3 ): void {
		$this->assertStringContainsString( 'Draft field witness 19 bar', $html );
		$this->assertArrayNotHasKey( 'wgLayersFormPreview', $vars );
		$this->assertStringNotContainsString( 'data-layers-binding=', $html );
		$this->assertStringNotContainsString( 'data-layers-creation=', $html );
		$xpath = $this->previewXPath( $html );
		$images = $xpath->query( '//*[@id="wikiPreview"]//img[contains(@class,"mw-file-element")]' );
		$this->assertSame( $previewImages, $images->length );
		$this->assertStringContainsString( 'aspect-ratio:360/220', $html );
		$this->assertStringContainsString( 'background:#f3f8fa', $html );
	}
}
