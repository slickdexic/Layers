<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Api\ApiMain;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Api\ApiLayersPublish;
use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\PageMissingImageViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingMediaViewerReadService;
use MediaWiki\Extension\Layers\Revision\PageMissingPdfViewerReadService;
use MediaWiki\Extension\Layers\SpecialPages\SpecialEditLayersPage;
use MediaWiki\Permissions\Authority;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Title\Title;
use Wikimedia\TestingAccessWrapper;

/** Native nested-template media, duplicate, private source and first-Save fixtures. */
trait ParsoidTemplateCreationFixtures {

	public function testNestedTemplateFileCreationUsesExactSavedOccurrenceAndSource(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'nested-image', 'test-image.png' );
		$pdf = $this->file( 'nested-pdf', 'test-multipage.pdf' );
		$readOnly = $this->file( 'nested-read-only', 'test-image.png' );
		$inner = 'Native form media ' . wfRandomString( 8 );
		$outer = 'Native form wrapper ' . wfRandomString( 8 );
		$body = implode( "\n", [
			$this->embed( $image, '|Named instruction|layerset={{{set}}}' ),
			$this->embed( $image, '|Same instruction read only|layerset={{{set}}}|noedit' ),
			$this->embed( $pdf, '|page=2|Guide instruction|layerset=true' ),
			$this->embed( $pdf, '|page=2|Guide read only|layerset=true|noedit' ),
			$this->embed( $readOnly, '|Reference image|layerset=all|noedit' ),
			$this->embed( $image, '|Plain omitted' ),
			$this->embed( $image, '|Plain blank|layerset=' ),
			$this->embed( $image, '|Plain off|layerset=off' ),
		] );
		$this->editPage( 'Template:' . $inner, $body );
		$wrapper = '{{' . $inner . '|set={{{set}}}}}';
		$this->editPage( 'Template:' . $outer, $wrapper );
		$source = '{{' . $outer . '|set=001}}' . "\n" . $this->embed( $image, '|Ordinary duplicate' );
		$revision = $this->saveSource( $source );
		$pageId = $revision->getPageId();
		$revisionId = $revision->getId();
		$before = $this->snapshot( $revision );
		$imageKey = $this->identity( $revision, $image, '001' );
		$pdfKey = $this->identity( $revision, $pdf, 'Default', 2 );
		$readOnlyKey = $this->identity( $revision, $readOnly, 'Default' );
		$expected = [
			$imageKey => [ '001', [ false, true ] ],
			$pdfKey => [ 'Default', [ false, true ] ],
			$readOnlyKey => [ 'Default', [ true ] ],
		];

		$parsed = $this->render( $revision, $reader );
		$html = $parsed->getContentHolderText();
		$xpath = $this->xpath( $parsed );
		$hosts = $xpath->query( '//img[@data-layers-creation]' );
		$this->assertCount( 5, $hosts, $html );
		$this->assertCount( 4, $xpath->query( '//img[not(@data-layers-creation)]' ), $html );
		$occurrences = [];
		foreach ( $hosts as $host ) {
			$key = $host->getAttribute( 'data-layers-creation' );
			$this->assertArrayHasKey( $key, $expected );
			$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
			$occurrences[$key][] = $host->hasAttribute( 'data-layers-noedit' );
		}
		$this->assertSame( array_column( $expected, 1 ), array_values( $occurrences ) );
		$entries = $parsed->getExtensionData( CreationOverlayControls::DATA_KEY );
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $entries ) );
		foreach ( $entries as $key => $entry ) {
			$this->assertSame( $expected[$key][0], $entry['label'] );
			$this->assertStringStartsWith( CreationOverlayControls::TEMPLATE_SELECTION, $entry['templateView'] );
			$this->assertTrue( $entry['nativeExactSource'] );
			$this->assertStringNotContainsString( $entry['templateView'], $html );
			$this->assertStringNotContainsString( $entry['nativeSourceWitness'], $html );
		}
		foreach ( [ $image, $pdf, $readOnly ] as $file ) {
			$this->assertStringNotContainsString( $file->getSha1(), $html );
		}
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$readerControls = $this->output( $revision, $parsed, $reader )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $controls ) );
		$this->assertEqualsCanonicalizing( array_keys( $expected ), array_keys( $readerControls ) );
		foreach ( $controls as $key => $control ) {
			$this->assertTrue( $control['exactSource'] );
			$this->assertSame( $key !== $readOnlyKey, isset( $control['editUrl'] ) );
			$this->assertArrayNotHasKey( 'editUrl', $readerControls[$key] );
		}
		$this->browserFixture( 'parsoid-template-creation-browser.json', $revision, $parsed, $controls,
			$readerControls, [ $image, $pdf, $readOnly ] );

		$services = $this->getServiceContainer();
		$privateImage = new PageMissingImageViewerReadService( $services, $this->pilot->getScope() );
		$privatePdf = new PageMissingPdfViewerReadService( $services, $this->pilot->getScope() );
		$imageAsset = $this->assertTemplateCreationAsset( $privateImage, $controls[$imageKey]['preview']['imageUrl'],
			$reader, 'test-image.png', $pageId, $revisionId );
		$pdfAsset = $this->assertTemplateCreationAsset( $privatePdf,
			$controls[$pdfKey]['preview']['viewer']['source']['url'], $reader, 'test-multipage.pdf',
			$pageId, $revisionId );

		parse_str( parse_url( $controls[$imageKey]['editUrl'], PHP_URL_QUERY ), $imageEdit );
		parse_str( parse_url( $controls[$pdfKey]['editUrl'], PHP_URL_QUERY ), $pdfEdit );
		$this->assertSame( $entries[$imageKey]['templateSelection'], $imageEdit['expected'] );
		$this->assertSame( $entries[$pdfKey]['templateSelection'], $pdfEdit['expected'] );
		$this->assertSame( $imageAsset['sourcekey'], $imageEdit['sourcekey'] );
		$this->assertSame( $pdfAsset['sourcekey'], $pdfEdit['sourcekey'] );
		$openImage = fn () => $this->pilot->prepareBoundEditorEntry( $pageId, $revisionId, 0,
			$imageEdit['expected'], $editor, $imageEdit['sourcekey'] );
		$imageInit = $openImage();
		$this->assertSame( $imageEdit['sourcekey'], $imageInit['pageOwned']['creationSourceKey'] );
		$this->assertSame( [ 'start' => 0, 'expected' => $imageEdit['expected'] ],
			$imageInit['pageOwned']['creationSelection'] );
		$this->assertSame( $controls[$imageKey]['preview']['imageUrl'], $imageInit['imageUrl'] );
		$this->assertSame( $image->getTimestamp(), $imageInit['pageOwned']['newSurface']['source']['timestamp'] );
		$this->assertSame( $image->getSha1(), $imageInit['pageOwned']['newSurface']['source']['sha1'] );
		$pdfInit = $this->pilot->prepareBoundEditorEntry( $pageId, $revisionId, 0,
			$pdfEdit['expected'], $editor, $pdfEdit['sourcekey'] );
		$this->assertSame( $pdfEdit['sourcekey'], $pdfInit['pageOwned']['creationSourceKey'] );
		$this->assertSame( [ 'start' => 0, 'expected' => $pdfEdit['expected'] ],
			$pdfInit['pageOwned']['creationSelection'] );
		$pdfSurface = $pdfInit['pageOwned']['newSurface'];
		$this->assertSame( 2, $pdfSurface['source']['page'] );
		$this->assertSame( $pdf->getSha1(), $pdfSurface['source']['sha1'] );
		$this->assertSame( $before, $this->snapshot( $revision ) );
		$fetchImage = static fn () => $privateImage->capture( $pageId, $revisionId, 0, $imageAsset['selection'],
			$imageAsset['sourcekey'], $reader );

		// A template-only retarget leaves the owner revision unchanged, but invalidates its old selection.
		$this->editPage( 'Template:' . $outer, '{{' . $inner . '|set=Other}}' );
		$retargeted = $this->output( $revision, $parsed, $editor )[self::CONTROLS] ?? [];
		$this->assertArrayNotHasKey( $imageKey, $retargeted );
		$this->assertArrayHasKey( $pdfKey, $retargeted );
		$this->assertTemplateCreationDenied( $openImage, 'layers-editor-unavailable' );
		$this->assertTemplateCreationDenied( $fetchImage, 'layers-revision-unavailable' );
		$this->assertSame( $before, $this->snapshot( $revision ) );

		$this->editPage( 'Template:' . $outer, $wrapper );
		$this->upload( $image->getName(), 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $image->getName(), '20260907120000' );
		$replaced = $this->output( $revision, $parsed, $editor )[self::CONTROLS] ?? [];
		$this->assertArrayNotHasKey( $imageKey, $replaced );
		$this->assertArrayHasKey( $pdfKey, $replaced );
		$this->assertTemplateCreationDenied( $openImage, 'layers-editor-unavailable' );
		$this->assertTemplateCreationDenied( $fetchImage, 'layers-revision-unavailable' );
		$this->assertSame( $before, $this->snapshot( $revision ) );

		// The still-current PDF can publish both selected and additional pages in one native owner revision.
		$initialConfig = $this->exactTemplateEditorConfig( $editor, [
			'pageid' => (string)$pageId, 'revid' => (string)$revisionId, 'start' => '0',
			'expected' => $pdfEdit['expected'], 'sourcekey' => $pdfEdit['sourcekey']
		] );
		$creation = $initialConfig['wgLayersEditorInit']['pageOwned']['pdfCreation'];
		$this->assertSame( $pdfInit['imageUrl'], $creation['context']['exactSource']['url'] );
		$reads = [];
		foreach ( [ 2, 1 ] as $page ) {
			$reads[$page] = $this->exactTemplateEditorApi( $editor, [
				'action' => 'layerspdfcreationread', 'pageid' => $pageId, 'baserevid' => $revisionId,
				'embedstart' => 0, 'embedtext' => $pdfEdit['expected'], 'sourcekey' => $pdfEdit['sourcekey'],
				'pdfpage' => $page, 'exacttext' => 1
			] );
			$prepared = json_decode( $reads[$page]['layerspdfcreationread']['data'],
				true, 64, JSON_THROW_ON_ERROR );
			$this->assertSame( $creation['context']['exactSource'], $prepared['context']['exactSource'] );
			$this->assertSame( $page, $prepared['context']['page'] );
		}
		$firstPage = $this->pilot->prepareMissingPdfEditor( $pageId, $revisionId, 0,
			$pdfEdit['expected'], 1, $editor, $pdfEdit['sourcekey'] )['context']['surface'];
		$this->assertSame( 1, $firstPage['source']['page'] );
		$this->assertSame( $pdfSurface['source']['sha1'], $firstPage['source']['sha1'] );
		$pdfSurface['layers'][] = [ 'id' => 'guide', 'type' => 'text', 'x' => 1, 'y' => 2, 'text' => 'Guide' ];
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$context = new RequestContext();
		$context->setTitle( $title );
		$context->setUser( $editor );
		$context->setRequest( new FauxRequest( [ 'action' => 'layerspublish', 'token' => $editor->getEditToken(),
			'owner' => $title->getPrefixedText(), 'pageid' => $pageId, 'baserevid' => $revisionId,
			'data' => json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $pdfSurface, $firstPage ] ],
				JSON_THROW_ON_ERROR ), 'templateselection' => $pdfEdit['expected'],
			'creationstart' => 0, 'creationexpected' => $pdfEdit['expected'],
			'creationsourcekey' => $pdfEdit['sourcekey'] ], true ) );
		$api = new ApiMain( $context, true );
		( new ApiLayersPublish( $api, 'layerspublish', $publisher,
			$services->getTitleFactory(), $this->pilot->getScope(), null, $this->pilot ) )->execute();
		$savedId = $api->getResult()->getResultData( [ 'layerspublish', 'revid' ] );
		$saved = $services->getRevisionLookup()->getRevisionById( $savedId );
		$this->assertSame( $revisionId, $saved->getParentId() );
		$this->assertSame( $source, $this->snapshot( $saved )[2] );
		$this->assertSame( $before[1] + 1, $this->snapshot( $saved )[1] );
		$this->assertEqualsCanonicalizing( [ 1, 2 ], array_map( static fn ( $surface ) => $surface['source']['page'],
			$this->surfaces( $saved ) ) );
		$this->assertArrayNotHasKey( self::CONTROLS, $this->output( $revision, $parsed, $editor ) );
		$owner = $title->getPrefixedDBkey();
		$savedConfig = $this->exactTemplateEditorConfig( $editor, [
			'owner' => $owner, 'revid' => (string)$savedId, 'surface' => $pdfSurface['id']
		] );
		$savedContext = $savedConfig['wgLayersEditorInit']['pageOwned']['pdfContext'];
		$this->assertStringContainsString( '/layers/v0/pdf?', $savedContext['exactSource']['url'] );
		$savedReads = [];
		$readBase = [ 'action' => 'layersread', 'owner' => $owner, 'revid' => $savedId ];
		foreach ( [ 2, 1 ] as $page ) {
			$savedReads[$page] = $this->exactTemplateEditorApi( $editor, $readBase +
				[ 'binding' => $savedContext['binding'], 'editorpage' => $page, 'exactsource' => 1 ] );
			$this->assertSame( $savedContext['exactSource'],
				$savedReads[$page]['layersread']['editor']['exactSource'] );
		}
		$bundle = $this->exactTemplateEditorApi( $editor, $readBase + [ 'snapshotonly' => 1 ] );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-exact-pdf-template-browser.json', json_encode( [
				'owner' => $owner, 'pageId' => $pageId, 'revisionId' => $revisionId,
				'filePin' => $pdfSurface['source'], 'asset' => 'test-multipage.pdf',
				'initialConfig' => $initialConfig, 'creationReads' => $reads,
				'saved' => [ 'initialConfig' => $savedConfig, 'reads' => $savedReads, 'bundle' => $bundle,
					'publication' => $api->getResult()->getResultData( null, [ 'Strip' => 'all' ] ),
					'submittedSnapshot' => [ 'schemaVersion' => 1, 'surfaces' => [ $pdfSurface, $firstPage ] ] ]
			], JSON_THROW_ON_ERROR ) );
		}
	}

	private function exactTemplateEditorConfig( Authority $editor, array $params ): array {
		$context = new RequestContext();
		$context->setAuthority( $editor );
		$context->setTitle( Title::newFromText( 'Special:EditLayersPage' ) );
		$context->setRequest( new FauxRequest( $params ) );
		$special = new SpecialEditLayersPage( $this->pilot );
		$special->setContext( $context );
		$special->execute( null );
		return $context->getOutput()->getJsConfigVars();
	}

	private function exactTemplateEditorApi( Authority $editor, array $params ): array {
		$context = new RequestContext();
		$context->setAuthority( $editor );
		$context->setRequest( new FauxRequest( $params + [ 'formatversion' => 2 ], true ) );
		$api = new ApiMain( $context, true );
		$module = $params['action'] === 'layerspdfcreationread' ?
			$this->pilot->newPdfCreationReadApi( $api, $params['action'] ) :
			$this->pilot->newReadApi( $api, $params['action'] );
		$module->execute();
		return $api->getResult()->getResultData( null, [ 'Strip' => 'all' ] );
	}

	public function testComplexDisplacedTemplateCaptionsUseVerifiedSavedExpansion(): void {
		$editor = $this->editor();
		$image = $this->file( 'expanded-captions', 'test-image.png' );
		$unsupported = $this->file( 'nested-media-caption', 'test-image.png' );
		$inCaption = $this->file( 'caption-media', 'test-image.png' );
		$captionTemplate = 'Native complex caption ' . wfRandomString( 8 );
		$inner = 'Native complex inner ' . wfRandomString( 8 );
		$outer = 'Native complex outer ' . wfRandomString( 8 );
		$unsupportedTemplate = 'Native complex embedded media ' . wfRandomString( 8 );
		$richInner = 'Native complex rich caption ' . wfRandomString( 8 );
		$richOuter = 'Native complex rich wrapper ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $captionTemplate, "'''{{{text}}}''' [[Project:Caption target|instruction]]" );
		$generatedCaption = '{{' . $captionTemplate . '|text={{{text}}}}}';
		$named = $this->embed( $image, '|link=Native image target|' . $generatedCaption . '|layerset={{{set}}}' );
		$this->editPage( 'Template:' . $inner, $named . "\n" .
			$this->embed( $image, '|link=Native image target|' . $generatedCaption . '|layerset={{{set}}}|noedit' ) );
		$this->editPage( 'Template:' . $outer, '{{' . $inner . '|text={{{text}}}|set={{{set}}}}}' );
		$this->editPage( 'Template:' . $unsupportedTemplate, $this->embed( $unsupported,
			'|Nested media [[File:' . $inCaption->getName() . '|20px]]|layerset=Embedded media caption' ) );
		$this->editPage( 'Template:' . $richInner, $this->embed( $image,
			'|link=Native image target|<span class="caption-tone"><b>{{{caption}}}</b></span> ' .
			'[[Project:Caption target|instruction]]|layerset={{{name}}}|noedit' ) );
		$this->editPage( 'Template:' . $richOuter,
			'{{' . $richInner . '|caption={{{phrase}}}|name={{{set}}}}}' );
		$directCaption = '{{' . $captionTemplate . '|text=Direct instruction}}';
		$source = "Original prose.\n\n" .
			$this->embed( $image, '|link=Native image target|' . $directCaption . '|layerset=Direct review' ) . "\n" .
			'{{' . $outer . '|text=Nested instruction|set=Nested review}}' . "\n" .
			'{{' . $outer . '|text=Other instruction|set=Other review}}' . "\n" .
			'{{' . $richOuter . '|phrase=Rich local instruction|set=Rich review}}' . "\n" .
			$this->embed( $image, '|link=Native image target|{{' . $captionTemplate .
				'|text=Ambiguous first}}|layerset=Ambiguous review' ) . "\n" .
			$this->embed( $image, '|link=Native image target|{{' . $captionTemplate .
				'|text=Ambiguous second}}|layerset=Ambiguous review' ) . "\n" .
			'{{' . $unsupportedTemplate . '}}';
		$revision = $this->saveSource( $source );
		$parsed = $this->render( $revision, $editor );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS] ?? [];

		$services = $this->getServiceContainer();
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$headers = null;
		$native = $parsoid->wikitext2html( $config, [], $headers, new \MediaWiki\Parser\ParserOutput() );
		$this->assertIsString( $native );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			$owner = Title::newFromPageIdentity( $revision->getPage() );
			$legacyOptions = \MediaWiki\Parser\ParserOptions::newFromAnon();
			$legacyOptions->setUseParsoid( false );
			$legacy = $services->getParserFactory()->create()->parse( $source, $owner,
				$legacyOptions, true, true, $revision->getId() );
			file_put_contents( dirname( $witness ) . '/parsoid-complex-template-diagnostic.json', json_encode( [
				'source' => $source, 'native' => $native, 'legacy' => $legacy->getContentHolderText(),
				'controls' => $controls ], JSON_THROW_ON_ERROR ) );
		}
		$xpath = $this->xpath( $parsed );
		$hosts = $xpath->query( '//img[@data-layers-creation]' );
		$this->assertCount( 8, $hosts, $parsed->getContentHolderText() );
		$this->assertEqualsCanonicalizing( [ 'Direct review', 'Nested review', 'Other review', 'Rich review',
			'Ambiguous review' ],
			array_column( $controls, 'label' ) );
		$captions = [];
		foreach ( $xpath->query( '//figure[.//img[@data-layers-creation]]/figcaption' ) as $caption ) {
			$captions[] = trim( $caption->textContent );
			$this->assertStringNotContainsString( 'layerset=', $caption->textContent );
			$this->assertCount( 1, $xpath->query( ".//a[contains(@href,'Caption_target')]", $caption ) );
		}
		$this->assertSame( [ 'Direct instruction instruction', 'Nested instruction instruction',
			'Nested instruction instruction', 'Other instruction instruction', 'Other instruction instruction',
			'Rich local instruction instruction', 'Ambiguous first instruction', 'Ambiguous second instruction' ],
			$captions );
		$this->assertCount( 1, $xpath->query( "//figcaption//span[contains(@class,'caption-tone')]/b" ) );
		$noEdit = [];
		foreach ( $hosts as $host ) {
			$key = $host->getAttribute( 'data-layers-creation' );
			$this->assertArrayHasKey( $key, $controls );
			$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
			$noEdit[] = $host->hasAttribute( 'data-layers-noedit' );
		}
		$this->assertSame( [ false, false, true, false, true, true, false, false ], $noEdit );
		$this->assertArrayHasKey( $this->identity( $revision, $image, 'Ambiguous review' ), $controls );
		$this->assertArrayNotHasKey( $this->identity( $revision, $unsupported, 'Embedded media caption' ), $controls );

		// Adjacent edits must retain authored direct and generated media bytes, including template parameters.
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native );
		$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
		$paragraph->textContent = 'Revised prose.';
		$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
		foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $native ) ] as $baseline ) {
			$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
			$this->assertSame( str_replace( 'Original prose.', 'Revised prose.', $source ), trim( $updated ) );
		}
		$this->browserFixture( 'parsoid-complex-template-browser.json', $revision, $parsed, $controls, [],
			[ $image, $unsupported, $inCaption ] );
	}

	public function testGeneratedTemplateLocalOptionProvenanceInNativeExpansionModes(): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'local-frame', 'test-image.png' );
		$caption = 'Native local caption ' . wfRandomString( 8 );
		$selector = 'Native local selector ' . wfRandomString( 8 );
		$inner = 'Native local inner ' . wfRandomString( 8 );
		$outer = 'Native local outer ' . wfRandomString( 8 );
		$many = 'Native local repeated outer ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $caption, "'''{{{words}}}''' [[Project:Local caption target|read]]" );
		$this->editPage( 'Template:' . $selector, 'layerset={{{name}}}' );
		$this->editPage( 'Template:' . $inner,
			'[[File:{{{file}}}|thumb|100px|link=Native local target|{{{caption}}}|{{{choice}}}]]' );
		$call = '{{' . $inner . '|file=' . $image->getName() .
			'|caption={{' . $caption . '|words={{{words}}}}}|choice={{' . $selector . '|name={{{selection}}}}}}}';
		$this->editPage( 'Template:' . $outer, $call );
		$this->editPage( 'Template:' . $many,
			'{{' . $outer . '|words=Repeated first caption|selection=Same set}}' . "\n" .
			'{{' . $outer . '|words=Repeated second caption|selection=Same set}}' );
		$source = "Original local-frame prose.\n\n" .
			'{{' . $outer . '|words=Alpha local instruction|selection=Alpha set}}' . "\n" .
			'{{' . $outer . '|words=Beta local instruction|selection=Beta set}}' . "\n" .
			'{{' . $many . '}}';
		$revision = $this->saveSource( $source );
		$services = $this->getServiceContainer();
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		$diagnostic = [ 'source' => $source, 'template' => $call ];
		foreach ( [ 'default' => [], 'nativeTemplateExpansion' => [ 'nativeTemplateExpansion' => true ] ] as
			$mode => $parseOptions
		) {
			$headers = null;
			$output = new \MediaWiki\Parser\ParserOutput();
			$html = $parsoid->wikitext2html( $config, $parseOptions, $headers, $output );
			$this->assertIsString( $html );
			$diagnostic[$mode] = [
				'html' => $html,
				'entries' => $output->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [],
				'controls' => $this->output( $revision, $output, $editor )[self::CONTROLS] ?? [],
				'readerControls' => $this->output( $revision, $output, $reader )[self::CONTROLS] ?? [],
				'cacheExpiry' => $output->getCacheExpiry(),
			];
		}
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-local-expansion-diagnostic.json',
				json_encode( $diagnostic, JSON_THROW_ON_ERROR ) );
		}
		$parsed = $this->render( $revision, $editor );
		$this->assertCount( 4, $this->xpath( $parsed )->query( '//img[@data-layers-creation]' ) );
		$controls = $this->output( $revision, $parsed, $editor )[self::CONTROLS];
		$this->assertEqualsCanonicalizing( [ 'Alpha set', 'Beta set', 'Same set' ],
			array_column( $controls, 'label' ) );
		$native = $diagnostic['nativeTemplateExpansion'];
		$this->assertEqualsCanonicalizing( [ 'Alpha set', 'Beta set' ], array_column( $native['entries'], 'label' ) );
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['controls'] ) );
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['readerControls'] ) );
		$this->assertSame( 0, $native['cacheExpiry'] );
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native['html'] );
		$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure img[data-layers-creation]' );
		$this->assertCount( 2, $hosts, $native['html'] );
		$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
		$this->assertSame( [ 'Alpha local instruction read', 'Beta local instruction read',
			'layerset=Same set', 'layerset=Same set' ], array_map( static fn ( $caption ) =>
				trim( $caption->textContent ), $captions ) );
		foreach ( $hosts as $host ) {
			$key = $host->getAttribute( 'data-layers-creation' );
			$this->assertArrayHasKey( $key, $native['controls'] );
			$this->assertArrayNotHasKey( 'editUrl', $native['readerControls'][$key] );
			$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
		}

		// Do not serialize synthetic expanded option strings as directly authored template-local parameters.
		$body = \Wikimedia\Parsoid\Core\DOMCompat::getBody( $document );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-unresolved-template-browser.json', json_encode( [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => \Wikimedia\Parsoid\Core\DOMCompat::getInnerHTML( $body ),
				'controls' => $native['controls'], 'readerControls' => $native['readerControls'],
				'assets' => [ $image->getName() => 'test-image.png' ],
			], JSON_THROW_ON_ERROR ) );
		}
		$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
		$paragraph->textContent = 'Revised local-frame prose.';
		$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
		foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $native['html'] ) ] as $baseline ) {
			$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
			$this->assertSame( str_replace( 'Original local-frame prose.', 'Revised local-frame prose.', $source ),
				trim( $updated ) );
		}
	}

	public function testNativeMultiMediaTemplateGroupRequiresUniqueOccurrenceProof(): void {
		$this->assertNativeMultiMediaTemplateGroupRequiresUniqueOccurrenceProof( true );
	}

	public function testQueryFormNativeMultiMediaTemplateGroupRequiresUniqueOccurrenceProof(): void {
		$this->assertNativeMultiMediaTemplateGroupRequiresUniqueOccurrenceProof( false );
	}

	private function assertNativeMultiMediaTemplateGroupRequiresUniqueOccurrenceProof( bool $capture ): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'multi-local-frame', 'test-image.png' );
		$inner = 'Native multi image ' . wfRandomString( 8 );
		$caption = 'Native multi caption ' . wfRandomString( 8 );
		$selector = 'Native multi selector ' . wfRandomString( 8 );
		$outer = 'Native multi group ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $caption, '<b>{{{words}}}</b> [[Project:Multi caption target|read]]' );
		$this->editPage( 'Template:' . $selector, 'layerset={{{name}}}' );
		$this->editPage( 'Template:' . $inner,
			'[[File:{{{file}}}|thumb|100px|link=Multi native target|{{{caption}}}|{{{choice}}}]]' );
		$invoke = static fn ( $words, $name ) => '{{' . $inner . '|file=' . $image->getName() .
			'|caption={{' . $caption . '|words=' . $words . '}}|choice={{' . $selector . '|name=' . $name . '}}}}';
		$this->editPage( 'Template:' . $outer, implode( "\n", [
			$invoke( 'Alpha independent', 'Alpha review' ), $invoke( 'Beta independent', 'Beta review' ),
			$invoke( 'First ambiguous', 'Same review' ), $invoke( 'Second ambiguous', 'Same review' ),
		] ) );
		$source = "Original group prose.\n\n{{" . $outer . '}}';
		$revision = $this->saveSource( $source );
		$services = $this->getServiceContainer();
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$headers = null;
		$output = new \MediaWiki\Parser\ParserOutput();
		$html = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $output );
		$this->assertIsString( $html );
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $html );
		$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure img' );
		$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
		$entries = $output->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [];
		$controls = $this->output( $revision, $output, $editor )[self::CONTROLS] ?? [];
		$readerControls = $this->output( $revision, $output, $reader )[self::CONTROLS] ?? [];
		$witness = $capture ? getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' ) : false;
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-complex-context-diagnostic.json', json_encode( [
				'source' => $source, 'html' => $html, 'entries' => $entries, 'controls' => $controls,
				'cacheExpiry' => $output->getCacheExpiry(), 'readerControls' => $readerControls,
			], JSON_THROW_ON_ERROR ) );
		}
		$this->assertCount( 4, $hosts );
		$this->assertSame( [ 'Alpha independent read', 'Beta independent read', 'layerset=Same review',
			'layerset=Same review' ], array_map( static fn ( $node ) => trim( $node->textContent ), $captions ) );
		$this->assertEqualsCanonicalizing( [ 'Alpha review', 'Beta review' ], array_column( $entries, 'label' ) );
		$this->assertEqualsCanonicalizing( array_keys( $entries ), array_keys( $controls ) );
		$this->assertEqualsCanonicalizing( array_keys( $entries ), array_keys( $readerControls ) );
		$this->assertSame( 0, $output->getCacheExpiry() );
		foreach ( $hosts as $index => $host ) {
			$this->assertSame( $index < 2, $host->hasAttribute( 'data-layers-creation' ) );
			if ( $index < 2 ) {
				$key = $host->getAttribute( 'data-layers-creation' );
				$this->assertArrayHasKey( $key, $controls );
				$this->assertArrayNotHasKey( 'editUrl', $readerControls[$key] );
				$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
			}
		}
		if ( $witness ) {
			$body = \Wikimedia\Parsoid\Core\DOMCompat::getBody( $document );
			file_put_contents( dirname( $witness ) . '/parsoid-complex-context-browser.json', json_encode( [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => \Wikimedia\Parsoid\Core\DOMCompat::getInnerHTML( $body ),
				'controls' => $controls, 'readerControls' => $readerControls,
				'assets' => [ $image->getName() => 'test-image.png' ],
			], JSON_THROW_ON_ERROR ) );
		}
		$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
		$paragraph->textContent = 'Revised group prose.';
		$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
		foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $html ) ] as $baseline ) {
			$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
			$this->assertSame( str_replace( 'Original group prose.', 'Revised group prose.', $source ),
				trim( $updated ) );
		}
	}

	public function testNativeMultiMediaTemplateGroupProvesPlainProseGaps(): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'prose-local-frame', 'test-image.png' );
		$inner = 'Native prose image ' . wfRandomString( 8 );
		$caption = 'Native prose caption ' . wfRandomString( 8 );
		$selector = 'Native prose selector ' . wfRandomString( 8 );
		$outer = 'Native prose group ' . wfRandomString( 8 );
		$opaque = 'Native opaque group ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $caption, '<b>{{{words}}}</b> [[Project:Prose caption target|read]]' );
		$this->editPage( 'Template:' . $selector, 'layerset={{{name}}}' );
		$this->editPage( 'Template:' . $inner,
			'[[File:{{{file}}}|thumb|100px|link=Prose native target|{{{caption}}}|{{{choice}}}]]' );
		$invoke = static fn ( $words, $name ) => '{{' . $inner . '|file=' . $image->getName() .
			'|caption={{' . $caption . '|words=' . $words . '}}|choice={{' . $selector . '|name=' . $name . '}}}}';
		$this->editPage( 'Template:' . $outer, implode( "\n\n", [
			'Leading native prose.', $invoke( 'First independent', 'First prose review' ),
			'Interposed native prose.', $invoke( 'Second independent', 'Second prose review' ),
			$invoke( 'First ambiguous', 'Same prose review' ),
			$invoke( 'Second ambiguous', 'Same prose review' ), 'Trailing native prose.',
		] ) );
		$this->editPage( 'Template:' . $opaque, '<nowiki>Literal [[File:' . $image->getName() .
			'|layerset=Opaque literal]] content.</nowiki>' . "\n\n" . $invoke( 'Opaque frame', 'Opaque review' ) );
		$source = "Original group prose.\n\n{{" . $outer . "}}\n\n{{" . $opaque . '}}';
		$revision = $this->saveSource( $source );
		$services = $this->getServiceContainer();
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$diagnostic = [
			'source' => $source,
			'expectedProse' => [ 'Leading native prose.', 'Interposed native prose.', 'Trailing native prose.' ],
		];
		foreach ( [ 'default' => [], 'native' => [ 'nativeTemplateExpansion' => true ] ] as $mode => $parseOptions ) {
			$headers = null;
			$output = new \MediaWiki\Parser\ParserOutput();
			$html = $parsoid->wikitext2html( $config, $parseOptions, $headers, $output );
			$this->assertIsString( $html );
			$diagnostic[$mode] = [
				'html' => $html,
				'entries' => $output->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [],
				'controls' => $this->output( $revision, $output, $editor )[self::CONTROLS] ?? [],
				'readerControls' => $this->output( $revision, $output, $reader )[self::CONTROLS] ?? [],
				'cacheExpiry' => $output->getCacheExpiry(),
			];
		}
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-prose-group-diagnostic.json',
				json_encode( $diagnostic, JSON_THROW_ON_ERROR ) );
		}
		$native = $diagnostic['native'];
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native['html'] );
		$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure img' );
		$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
		$this->assertCount( 5, $hosts );
		$this->assertSame( [ 'First independent read', 'Second independent read', 'layerset=Same prose review',
			'layerset=Same prose review' ], array_map( static fn ( $node ) => trim( $node->textContent ),
				array_slice( $captions, 0, 4 ) ) );
		// An unproved opaque group retains the native directive as ordinary caption text.
		$this->assertStringStartsWith( 'layerset=', trim( $captions[4]->textContent ) );
		$this->assertStringContainsString( 'layerset=Opaque literal]] content.', $native['html'] );
		$this->assertEqualsCanonicalizing( [ 'First prose review', 'Second prose review' ],
			array_column( $native['entries'], 'label' ) );
		$this->assertSame( 0, $native['cacheExpiry'] );
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['controls'] ) );
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['readerControls'] ) );
		foreach ( $hosts as $index => $host ) {
			$this->assertSame( $index < 2, $host->hasAttribute( 'data-layers-creation' ) );
			$this->assertSame( './Prose_native_target', $host->parentNode->getAttribute( 'href' ) );
			if ( $index < 2 ) {
				$key = $host->getAttribute( 'data-layers-creation' );
				$this->assertArrayHasKey( $key, $native['controls'] );
				$this->assertArrayNotHasKey( 'editUrl', $native['readerControls'][$key] );
				$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
			}
		}
		$default = $diagnostic['default'];
		$defaultDocument = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $default['html'] );
		$defaultHosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument, 'figure img' );
		$defaultCaptions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument, 'figure figcaption' );
		$this->assertCount( 5, $defaultHosts );
		$this->assertSame( [ 'First independent read', 'Second independent read', 'First ambiguous read',
			'Second ambiguous read', 'Opaque frame read' ],
			array_map( static fn ( $node ) => trim( $node->textContent ), $defaultCaptions ) );
		$this->assertEqualsCanonicalizing( [ 'First prose review', 'Second prose review', 'Same prose review',
			'Opaque review' ],
			array_column( $default['entries'], 'label' ) );
		$this->assertGreaterThan( 0, $default['cacheExpiry'] );
		foreach ( $defaultHosts as $host ) {
			$this->assertTrue( $host->hasAttribute( 'data-layers-creation' ) );
			$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
		}
		if ( $witness ) {
			$body = \Wikimedia\Parsoid\Core\DOMCompat::getBody( $document );
			file_put_contents( dirname( $witness ) . '/parsoid-prose-context-browser.json', json_encode( [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => \Wikimedia\Parsoid\Core\DOMCompat::getInnerHTML( $body ),
				'controls' => $native['controls'], 'readerControls' => $native['readerControls'],
				'assets' => [ $image->getName() => 'test-image.png' ],
				'expectedProse' => $diagnostic['expectedProse'],
			], JSON_THROW_ON_ERROR ) );
		}
		foreach ( $diagnostic['expectedProse'] as $prose ) {
			$this->assertStringContainsString( $prose, $native['html'] );
			$this->assertStringContainsString( $prose, $diagnostic['default']['html'] );
		}
		foreach ( [ 'default', 'native' ] as $mode ) {
			$html = $diagnostic[$mode]['html'];
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $html );
			$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
			$this->assertSame( 'Original group prose.', trim( $paragraph->textContent ) );
			$paragraph->textContent = 'Revised group prose.';
			$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
			foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $html ) ] as $baseline ) {
				$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
				$this->assertSame( str_replace( 'Original group prose.', 'Revised group prose.', $source ),
					trim( $updated ) );
			}
		}
	}

	public function testNativeNestedDefaultedLocalOptionsHaveExactOccurrenceProof(): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'defaulted-local-frame', 'test-image.png' );
		$hiddenImage = $this->file( 'defaulted-hidden-option', 'test-image.png' );
		$inner = 'Native defaulted image ' . wfRandomString( 8 );
		$caption = 'Native defaulted caption ' . wfRandomString( 8 );
		$selector = 'Native defaulted selector ' . wfRandomString( 8 );
		$outer = 'Native defaulted group ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $caption, '<b>{{{words}}}</b> [[Project:Defaulted caption target|read]]' );
		$this->editPage( 'Template:' . $selector, 'layerset={{{name}}}' );
		$this->editPage( 'Template:' . $inner, '[[File:{{{file}}}|thumb|100px|link=Defaulted native target|' .
			'{{{caption|A fallback caption}}}|{{{choice|layerset=Fallback review}}}]]' );
		$invoke = static function ( $words, $name ) use ( $inner, $image, $caption, $selector ) {
			$call = '{{' . $inner . '|file=' . $image->getName() . '|caption={{' . $caption . '|words=' .
				$words . '}}';
			return ( $name === null ? $call : $call . '|choice={{' . $selector . '|name=' . $name . '}}' ) . '}}';
		};
		$this->editPage( 'Template:' . $outer, implode( "\n", [
			$invoke( 'Alpha supplied', 'Alpha review' ),
			$invoke( 'Fallback selector', null ),
			$invoke( 'First unresolved duplicate', 'Same review' ),
			$invoke( 'Second unresolved duplicate', 'Same review' ),
		] ) );
		$hidden = 'Native defaulted link ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $hidden, '[[File:' . $hiddenImage->getName() . '|thumb|100px|' .
			'{{{destination|link=Unproved native target}}}|{{{caption|A fallback caption}}}|' .
			'{{{choice|layerset=Unproved review}}}]]' );
		$source = "Original nested group prose.\n\n{{" . $outer . "}}\n\n{{" . $hidden . '}}';
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		[ $diagnostic, $parsoid, $config ] = $this->captureNestedGroupFixture( $revision, $editor, $reader,
			$source, 'parsoid-defaulted-group-diagnostic.json',
			[ $image->getName() => 'test-image.png', $hiddenImage->getName() => 'test-image.png' ] );
		$native = $diagnostic['native'];
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native['html'] );
		$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure img' );
		$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
		$this->assertCount( 5, $hosts );
		$this->assertSame( [ 'Alpha supplied read', 'Fallback selector read', 'layerset=Same review',
			'layerset=Same review' ], array_map( static fn ( $node ) => trim( $node->textContent ),
				array_slice( $captions, 0, 4 ) ) );
		$this->assertEqualsCanonicalizing( [ 'Alpha review', 'Fallback review' ],
			array_column( $native['entries'], 'label' ) );
		$this->assertExactNestedGroupControls( $native, array_slice( $hosts, 0, 4 ), 2, './Defaulted_native_target' );
		// A defaulted argument in the native link option must not be inferred by caption recovery.
		$hiddenFigure = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure' )[4];
		$hiddenOptions = json_decode( $hiddenFigure->getAttribute( 'data-parsoid' ), true, 16, JSON_THROW_ON_ERROR );
		$this->assertContains( '{{{destination|link=Unproved native target}}}',
			array_column( $hiddenOptions['optList'], 'ak' ) );
		$this->assertSame( './Unproved_native_target', $hosts[4]->parentNode->getAttribute( 'href' ) );
		$this->assertFalse( $hosts[4]->hasAttribute( 'data-layers-creation' ) );
		$this->assertSame( 'layerset=Unproved review', trim( $captions[4]->textContent ) );
		$this->assertSame( 0, $native['cacheExpiry'] );
		$default = $diagnostic['default'];
		$defaultDocument = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $default['html'] );
		$defaultCaptions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument,
			'figure figcaption' );
		$this->assertSame( [ 'Alpha supplied read', 'Fallback selector read', 'First unresolved duplicate read',
			'Second unresolved duplicate read', 'A fallback caption' ],
			array_map( static fn ( $node ) => trim( $node->textContent ), $defaultCaptions ) );
		$this->assertEqualsCanonicalizing( [ 'Alpha review', 'Fallback review', 'Same review', 'Unproved review' ],
			array_column( $default['entries'], 'label' ) );
		$defaultHosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument, 'figure img' );
		$this->assertExactNestedGroupControls( $default, array_slice( $defaultHosts, 0, 4 ), 4,
			'./Defaulted_native_target' );
		$this->assertSame( './Unproved_native_target', $defaultHosts[4]->parentNode->getAttribute( 'href' ) );
		$this->assertSame( '1', $defaultHosts[4]->getAttribute( 'data-layers-exact-creation' ) );
		$this->assertDefaultNestedDependencies( $default, [ $inner, $caption, $selector, $outer, $hidden ] );
		$this->assertGreaterThan( 0, $default['cacheExpiry'] );
		$this->assertNestedGroupSerialization( $parsoid, $config, $diagnostic, $source );
		$this->assertSame( $before, $this->snapshot( $revision ) );
	}

	public function testNativeNestedLiteralPanelGroupsHaveExactOccurrenceProof(): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'panel-local-frame', 'test-image.png' );
		$inner = 'Native panel image ' . wfRandomString( 8 );
		$caption = 'Native panel caption ' . wfRandomString( 8 );
		$selector = 'Native panel selector ' . wfRandomString( 8 );
		$outer = 'Native panel group ' . wfRandomString( 8 );
		$opaque = 'Native panel opaque ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $caption, '<b>{{{words}}}</b> [[Project:Panel caption target|read]]' );
		$this->editPage( 'Template:' . $selector, 'layerset={{{name}}}' );
		$this->editPage( 'Template:' . $inner,
			'[[File:{{{file}}}|thumb|100px|link=Panel native target|{{{caption}}}|{{{choice}}}]]' );
		$invoke = static fn ( $words, $name ) => '{{' . $inner . '|file=' . $image->getName() .
			'|caption={{' . $caption . '|words=' . $words . '}}|choice={{' . $selector . '|name=' . $name . '}}}}';
		$this->editPage( 'Template:' . $outer, implode( "\n", [
			'<div class="layers-native-panel">',
			$invoke( 'First independent panel', 'First panel review' ),
			'<div class="layers-native-card">',
			$invoke( 'Second independent panel', 'Second panel review' ),
			$invoke( 'First ambiguous panel', 'Same panel review' ),
			$invoke( 'Second ambiguous panel', 'Same panel review' ),
			'</div>',
			'</div>',
		] ) );
		$this->editPage( 'Template:' . $opaque, '<div class="layers-native-opaque"><nowiki>Literal [[File:' .
			$image->getName() . '|layerset=Opaque literal]] content.</nowiki>' . "\n" .
			$invoke( 'Opaque panel', 'Opaque panel review' ) . "\n</div>" );
		$source = "Original nested group prose.\n\n{{" . $outer . "}}\n\n{{" . $opaque . '}}';
		$revision = $this->saveSource( $source );
		$before = $this->snapshot( $revision );
		[ $diagnostic, $parsoid, $config ] = $this->captureNestedGroupFixture( $revision, $editor, $reader,
			$source, 'parsoid-panel-group-diagnostic.json', [ $image->getName() => 'test-image.png' ],
			[ '.layers-native-panel', '.layers-native-card', '.layers-native-opaque' ] );
		$native = $diagnostic['native'];
		$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native['html'] );
		$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure img' );
		$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
		$this->assertCount( 5, $hosts );
		$this->assertCount( 1, \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document,
			'div.layers-native-panel > figure' ) );
		$this->assertCount( 3, \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document,
			'div.layers-native-panel > div.layers-native-card > figure' ) );
		$this->assertSame( [ 'First independent panel read', 'Second independent panel read',
			'layerset=Same panel review', 'layerset=Same panel review' ],
			array_map( static fn ( $node ) => trim( $node->textContent ), array_slice( $captions, 0, 4 ) ) );
		$this->assertStringStartsWith( 'layerset=', trim( $captions[4]->textContent ) );
		$this->assertStringContainsString( 'layerset=Opaque literal]] content.', $native['html'] );
		$this->assertEqualsCanonicalizing( [ 'First panel review', 'Second panel review' ],
			array_column( $native['entries'], 'label' ) );
		$this->assertExactNestedGroupControls( $native, $hosts, 2, './Panel_native_target' );
		$this->assertSame( 0, $native['cacheExpiry'] );
		$default = $diagnostic['default'];
		$defaultDocument = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $default['html'] );
		$defaultCaptions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument,
			'figure figcaption' );
		$this->assertSame( [ 'First independent panel read', 'Second independent panel read',
			'First ambiguous panel read', 'Second ambiguous panel read', 'Opaque panel read' ],
			array_map( static fn ( $node ) => trim( $node->textContent ), $defaultCaptions ) );
		$this->assertEqualsCanonicalizing( [ 'First panel review', 'Second panel review', 'Same panel review',
			'Opaque panel review' ], array_column( $default['entries'], 'label' ) );
		$defaultHosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $defaultDocument, 'figure img' );
		$this->assertExactNestedGroupControls( $default, $defaultHosts, 5, './Panel_native_target' );
		$this->assertDefaultNestedDependencies( $default, [ $inner, $caption, $selector, $outer, $opaque ] );
		$this->assertGreaterThan( 0, $default['cacheExpiry'] );
		$this->assertNestedGroupSerialization( $parsoid, $config, $diagnostic, $source );
		$this->assertSame( $before, $this->snapshot( $revision ) );
	}

	private function captureNestedGroupFixture( \MediaWiki\Revision\RevisionRecord $revision, Authority $editor,
		Authority $reader, string $source, string $diagnosticName, array $assets, array $panels = []
	): array {
		$services = $this->getServiceContainer();
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$diagnostic = [ 'source' => $source ];
		foreach ( [ 'default' => [], 'native' => [ 'nativeTemplateExpansion' => true ] ] as $mode => $parseOptions ) {
			$headers = null;
			$output = new \MediaWiki\Parser\ParserOutput();
			$html = $parsoid->wikitext2html( $config, $parseOptions, $headers, $output );
			$this->assertIsString( $html );
			$dependencies = [];
			foreach ( $output->getLinkList( \MediaWiki\Parser\ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
				$dependencies[Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey()] =
					[ $entry['pageid'] ?? null, $entry['revid'] ?? null ];
			}
			$diagnostic[$mode] = [
				'dependencies' => $dependencies,
				'html' => $html,
				'entries' => $output->getExtensionData( CreationOverlayControls::DATA_KEY ) ?? [],
				'controls' => $this->output( $revision, $output, $editor )[self::CONTROLS] ?? [],
				'readerControls' => $this->output( $revision, $output, $reader )[self::CONTROLS] ?? [],
				'cacheExpiry' => $output->getCacheExpiry(),
			];
		}
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/' . $diagnosticName,
				json_encode( $diagnostic, JSON_THROW_ON_ERROR ) );
			$native = $diagnostic['native'];
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native['html'] );
			$body = \Wikimedia\Parsoid\Core\DOMCompat::getBody( $document );
			$browserName = str_replace( '-diagnostic.json', '-browser.json', $diagnosticName );
			file_put_contents( dirname( $witness ) . '/' . $browserName, json_encode( [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => \Wikimedia\Parsoid\Core\DOMCompat::getInnerHTML( $body ),
				'controls' => $native['controls'], 'readerControls' => $native['readerControls'],
				'assets' => $assets, 'expectedProse' => [ 'Original nested group prose.' ],
				'expectedPanels' => $panels,
			], JSON_THROW_ON_ERROR ) );
		}
		return [ $diagnostic, $parsoid, $config ];
	}

	/** Every dependency remains natively tracked for ordinary cached integrated output. */
	private function assertDefaultNestedDependencies( array $default, array $templates ): void {
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		foreach ( $templates as $name ) {
			$title = Title::newFromText( 'Template:' . $name );
			$revision = $lookup->getRevisionByTitle( $title, 0, \Wikimedia\Rdbms\IDBAccessObject::READ_LATEST );
			$this->assertNotNull( $revision );
			$this->assertSame( [ $revision->getPageId(), $revision->getId() ],
				$default['dependencies'][$title->getPrefixedDBkey()] ?? null );
		}
	}

	private function assertExactNestedGroupControls( array $native, array $hosts, int $supported,
		string $nativeLink
	): void {
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['controls'] ) );
		$this->assertEqualsCanonicalizing( array_keys( $native['entries'] ), array_keys( $native['readerControls'] ) );
		foreach ( $hosts as $index => $host ) {
			$this->assertSame( $index < $supported, $host->hasAttribute( 'data-layers-creation' ) );
			$this->assertSame( $nativeLink, $host->parentNode->getAttribute( 'href' ) );
			if ( $index < $supported ) {
				$key = $host->getAttribute( 'data-layers-creation' );
				$this->assertSame( '1', $host->getAttribute( 'data-layers-exact-creation' ) );
				$this->assertArrayHasKey( 'editUrl', $native['controls'][$key] );
				$this->assertArrayNotHasKey( 'editUrl', $native['readerControls'][$key] );
			}
		}
	}

	private function assertNestedGroupSerialization( \Wikimedia\Parsoid\Parsoid $parsoid,
		\Wikimedia\Parsoid\Config\PageConfig $config, array $diagnostic, string $source
	): void {
		foreach ( [ 'default', 'native' ] as $mode ) {
			$html = $diagnostic[$mode]['html'];
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $html );
			$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
			$this->assertSame( 'Original nested group prose.', trim( $paragraph->textContent ) );
			$paragraph->textContent = 'Revised nested group prose.';
			$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
			foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $html ) ] as $baseline ) {
				$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
				$expected = str_replace( 'Original nested group prose.', 'Revised nested group prose.', $source );
				$this->assertSame( $expected, trim( $updated ) );
			}
		}
	}

	public function testStandaloneTemplateDefaultSelectsExactSavedLayerSet(): void {
		$this->requirePdf();
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'root-default-image', 'test-image.png' );
		$caption = $this->file( 'root-default-caption', 'test-image.png' );
		$hiddenLink = $this->file( 'root-default-link', 'test-image.png' );
		$hiddenPage = $this->file( 'root-default-page', 'test-multipage.pdf' );
		$realCaption = $this->file( 'root-real-caption', 'test-image.png' );
		$source = implode( "\n\n", [
			'Original standalone template prose.',
			'[[File:' . $image->getName() . '|170px|layerset={{{set|anatomy}}}]]',
			'[[File:' . $caption->getName() . '|thumb|170px|Read guide|layerset={{{set|guide}}}]]',
			'[[File:' . $hiddenLink->getName() . '|170px|link={{{target|Unproved native link}}}|' .
				'layerset={{{set|link marks}}}]]',
			'[[File:' . $hiddenPage->getName() . '|170px|page={{{page|2}}}|layerset={{{set|page marks}}}]]',
			'[[File:' . $realCaption->getName() . '|thumb|170px|layerset={{{set|caption marks}}}|Literal caption]]',
		] );
		$title = Title::newFromText( 'Template:Native standalone default ' . wfRandomString( 8 ) );
		$base = $this->editPage( $title, $source )->getNewRevision();
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$surfaces = [
			$this->pinnedSurface( $image, 'anatomy', 'anatomy' ),
			$this->pinnedSurface( $caption, 'guide', 'guide' ),
			$this->pinnedSurface( $hiddenLink, 'link-marks', 'link marks' ),
			$this->pinnedSurface( $hiddenPage, 'page-marks', 'page marks', 2 ),
			$this->pinnedSurface( $realCaption, 'caption-marks', 'caption marks' ),
		];
		$id = $publisher->publish( $title, $editor, $base->getId(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => $surfaces ], JSON_THROW_ON_ERROR ),
			'Seed exact saved standalone template sets' );
		$services = $this->getServiceContainer();
		$revision = $services->getRevisionLookup()->getRevisionById( $id );
		$before = $this->snapshot( $revision );
		$options = \MediaWiki\Parser\ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision );
		$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
			$services->getParsoidDataAccess() );
		$diagnostic = [ 'source' => $source ];
		foreach ( [ 'default' => [], 'native' => [ 'nativeTemplateExpansion' => true ] ] as $mode => $parseOptions ) {
			$headers = null;
			$output = new \MediaWiki\Parser\ParserOutput();
			$html = $parsoid->wikitext2html( $config, $parseOptions, $headers, $output );
			$this->assertIsString( $html );
			$diagnostic[$mode] = [
				'html' => $html,
				'bindings' => \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks::bindings( $output ),
				'cacheExpiry' => $output->getCacheExpiry(),
			];
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $html );
			$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
			$paragraph->textContent = 'Revised standalone template prose.';
			$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
			foreach ( [ 'full' => null, 'selective' =>
				new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $html ) ] as $serialization => $baseline ) {
				$diagnostic[$mode]['adjacent'][$serialization] =
					$parsoid->html2wikitext( $config, $edited, [], $baseline );
			}
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $html );
			$nativeImage = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'img' );
			$nativeImage->setAttribute( 'width', '187' );
			$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
			foreach ( [ 'full' => null, 'selective' =>
				new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $html ) ] as $serialization => $baseline ) {
				$diagnostic[$mode]['width'][$serialization] =
					$parsoid->html2wikitext( $config, $edited, [], $baseline );
			}
		}
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-standalone-default-diagnostic.json',
				json_encode( $diagnostic, JSON_THROW_ON_ERROR ) );
		}
		$pageId = $revision->getPageId();
		foreach ( [ 'default', 'native' ] as $mode ) {
			$result = $diagnostic[$mode];
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $result['html'] );
			$hosts = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'img' );
			$captions = \Wikimedia\Parsoid\Core\DOMCompat::querySelectorAll( $document, 'figure figcaption' );
			$this->assertCount( 5, $hosts );
			$this->assertSame( 'v1:' . $pageId . ':anatomy', $hosts[0]->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( 'v1:' . $pageId . ':guide', $hosts[1]->getAttribute( 'data-layers-binding' ) );
			$this->assertNotSame( 'layerset=anatomy', $hosts[0]->getAttribute( 'alt' ) );
			$this->assertNotSame( 'layerset=anatomy', $hosts[0]->parentNode->getAttribute( 'title' ) );
			$this->assertSame( 'Read guide', trim( $captions[0]->textContent ) );
			$this->assertSame( 'Literal caption', trim( $captions[1]->textContent ) );
			$this->assertSame( './Unproved_native_link', $hosts[2]->parentNode->getAttribute( 'href' ) );
			foreach ( array_slice( $hosts, 2 ) as $ordinary ) {
				$this->assertFalse( $ordinary->hasAttribute( 'data-layers-binding' ) );
				$this->assertFalse( $ordinary->hasAttribute( 'data-layers-pdf-anchor' ) );
				$this->assertFalse( $ordinary->hasAttribute( 'data-layers-creation' ) );
			}
			$this->assertEqualsCanonicalizing( [ 'v1:' . $pageId . ':anatomy', 'v1:' . $pageId . ':guide' ],
				array_keys( $result['bindings'] ) );
			foreach ( $result['bindings'] as $context ) {
				$this->assertSame( [ 'revisionId' => $id, 'pageId' => $pageId ], $context );
			}
			foreach ( $result['adjacent'] as $updated ) {
				$expected = str_replace( 'Original standalone template prose.',
					'Revised standalone template prose.', $source );
				$this->assertSame( $expected, trim( $updated ) );
			}
			foreach ( $result['width'] as $updated ) {
				$this->assertSame( str_replace( '|170px|layerset={{{set|anatomy}}}',
					'|187x187px|layerset={{{set|anatomy}}}', $source ), trim( $updated ) );
			}
		}
		$parsed = $this->render( $revision, $reader );
		$this->assertCount( 2, $this->xpath( $parsed )->query( '//img[@data-layers-binding]' ) );
		$this->assertSame( $before, $this->snapshot( $revision ) );
	}

	public function testHistoricalStandaloneTemplateDefaultKeepsItsSavedRevision(): void {
		$editor = $this->editor();
		$reader = $this->getTestUser( [ 'read' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$image = $this->file( 'historical-root-default', 'test-standalone-image.png' );
		$title = Title::newFromText( 'Template:Native historical default ' . wfRandomString( 8 ) );
		$source = '[[File:' . $image->getName() .
			'|thumb|170px|Original instruction|layerset={{{set|Original marks}}}]]';
		$base = $this->editPage( $title, $source )->getNewRevision();
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$original = $publisher->publish( $title, $editor, $base->getId(), json_encode( [
			'schemaVersion' => 1, 'surfaces' => [ $this->pinnedSurface( $image, 'original', 'Original marks' ) ],
		], JSON_THROW_ON_ERROR ), 'Original synthetic historical set' );
		$currentSource = str_replace( [ 'Original instruction', 'Original marks' ],
			[ 'Current instruction', 'Current marks' ], $source );
		$current = $publisher->publish( $title, $editor, $original, json_encode( [
			'schemaVersion' => 1, 'surfaces' => [ $this->pinnedSurface( $image, 'current', 'Current marks' ) ],
		], JSON_THROW_ON_ERROR ), 'Current synthetic set', new \MediaWiki\Content\WikitextContent( $currentSource ),
			$base->getPageId() );
		$services = $this->getServiceContainer();
		$latest = $services->getRevisionLookup()->getRevisionById( $current );
		$historical = $services->getRevisionLookup()->getRevisionById( $original );
		$before = $this->snapshot( $latest );
		$results = [];
		foreach ( [ 'current' => $latest, 'historical' => $historical ] as $kind => $revision ) {
			$output = $this->render( $revision, $reader );
			$results[$kind] = [
				'html' => $output->getContentHolderText(),
				'bindings' => \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks::bindings( $output ),
			];
		}
		$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-historical-root-default-diagnostic.json',
				json_encode( $results, JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ 'current' => $current, 'historical' => $original ] as $kind => $revisionId ) {
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $results[$kind]['html'] );
			$img = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'img' );
			$caption = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'figcaption' );
			$surface = $kind === 'current' ? 'current' : 'original';
			$binding = 'v1:' . $base->getPageId() . ':' . $surface;
			$this->assertSame( $binding, $img->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( (string)$revisionId, $img->getAttribute( 'data-layers-revision' ) );
			$this->assertSame( [ $binding => [ 'revisionId' => $revisionId, 'pageId' => $base->getPageId() ] ],
				$results[$kind]['bindings'] );
			$this->assertSame( $kind === 'current' ? 'Current instruction' : 'Original instruction',
				trim( $caption->textContent ) );
			$this->assertFalse( $img->hasAttribute( 'data-layers-creation' ) );
		}
		$readerService = TestingAccessWrapper::newFromObject( $this->pilot )->reader;
		$binding = 'v1:' . $base->getPageId() . ':original';
		$ordinary = $readerService->readBoundSurfaces( $title, $original, [ $binding ], $reader, true );
		$this->assertArrayHasKey( $binding, $ordinary );
		$bundle = $ordinary[$binding];
		$this->assertSame( $original, $bundle['revisionId'] );
		$this->assertSame( 'Original marks', $bundle['surface']['label'] );
		$this->assertSame( $image->getSha1(), $bundle['surface']['source']['sha1'] );
		$this->assertTrue( $bundle['source']['exactVersion'] );
		parse_str( parse_url( $bundle['source']['assetUrl'], PHP_URL_QUERY ), $query );
		$this->assertSame( (string)$original, $query['revid'] );
		$bound = $this->pilot->prepareBoundViewers( $title, $original, [ $binding ], $reader, true, true );
		$viewer = $this->pilot->prepareFullSizeViewer( $title, $original, $binding, $reader, null, true );
		$this->assertSame( 'Original marks', $viewer['pages'][0]['surface']['label'] );
		$this->assertEmpty( $bound[$binding]['editUrl'] );
		if ( $witness ) {
			file_put_contents( dirname( $witness ) . '/parsoid-historical-root-default-browser.json',
				json_encode( [ 'owner' => $title->getPrefixedDBkey(), 'pageId' => $base->getPageId(),
					'revisionId' => $original, 'currentRevisionId' => $current, 'binding' => $binding,
					'html' => $results['historical']['html'], 'bound' => $bound, 'viewer' => $viewer,
					'fileName' => $image->getName() ], JSON_THROW_ON_ERROR ) );
		}
		$this->assertSame( [], $readerService->readBoundSurfaces( $title, $current, [ $binding ], $reader, true ) );

		$denied = $this->createMock( Authority::class );
		$denied->method( 'authorizeRead' )->willReturn( false );
		$this->assertSame( [], $readerService->readBoundSurfaces( $title, $original, [ $binding ], $denied, true ) );
		// Redacting the original test revision invalidates an already-rendered historical binding.
		try {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
				->set( [ 'rev_deleted' => \MediaWiki\Revision\RevisionRecord::DELETED_TEXT ] )
				->where( [ 'rev_id' => $original ] )->caller( __METHOD__ )->execute();
			$this->assertSame( [],
				$readerService->readBoundSurfaces( $title, $original, [ $binding ], $reader, true ) );
		} finally {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => 0 ] )
				->where( [ 'rev_id' => $original ] )->caller( __METHOD__ )->execute();
		}
		$this->assertSame( $before, $this->snapshot( $latest ) );
	}

	private function assertTemplateCreationAsset( PageMissingMediaViewerReadService $service, string $url,
		Authority $reader, string $fixture, int $pageId, int $revisionId
	): array {
		parse_str( parse_url( $url, PHP_URL_QUERY ), $query );
		$this->assertSame( (string)$pageId, $query['pageid'] );
		$this->assertSame( (string)$revisionId, $query['revid'] );
		$this->assertSame( '0', $query['start'] );
		$this->assertStringStartsWith( CreationOverlayControls::TEMPLATE_SELECTION, $query['selection'] );
		$stream = $service->capture( $pageId, $revisionId, 0, $query['selection'], $query['sourcekey'], $reader );
		$body = $stream->toResponseBody();
		try {
			$body->assertCanDeliver();
			$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/' . $fixture ),
				$body->getContents() );
		} finally {
			$body->close();
		}
		return $query;
	}

	private function assertTemplateCreationDenied( callable $callback, string $message ): void {
		try {
			$callback();
			$this->fail( 'A stale template creation route remained available' );
		} catch ( \DomainException $error ) {
			$this->assertSame( $message, $error->getMessage() );
		}
	}
}
