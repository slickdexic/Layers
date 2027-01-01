<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use Wikimedia\Parsoid\Parsoid;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor
 * @group Database
 * @group API
 */
class ParsoidMediaIntegrationTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47.0', '<' ) ) {
			$this->markTestSkipped( 'Native Layers media integration requires MediaWiki 1.47' );
		}
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideConfigValue( 'RateLimits', [] );
	}

	protected function tearDown(): void {
		if ( version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
			MigrationState::clear( $this->getDb() );
		}
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	/** @return array{DOMDocument,string,array} */
	private function parse( string $text ): array {
		return $this->requestNativeParse( [
			'text' => $text,
			'title' => $this->getExistingTestPage()->getTitle()->getPrefixedText(),
		] );
	}

	/** @return array{DOMDocument,string,array} */
	private function requestNativeParse( array $source ): array {
		$result = $this->doApiRequest( [
			'action' => 'parse',
			'parser' => 'parsoid',
			'prop' => 'text|modules',
		] + $source, null, false, $this->actor )[0]['parse'];
		$html = is_array( $result['text'] ) ? $result['text']['*'] : $result['text'];
		$document = new DOMDocument();
		$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		return [ $document, $html, $result['modules'] ?? [] ];
	}

	public function testNativeImageKeepsLayoutLinkCaptionAndPublishesOnlyASelector(): void {
		$name = 'Parsoid-media-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$this->saveSet( $file, 'Reviewed name', 1, 'PrivateMediaLayerFixture' );
		$embed = "[[File:$name|thumb|125px|alt=Accessible native alt|link=Native Target|" .
			"Visible [[Caption link|linked caption]]";
		[ $native ] = $this->parse( $embed . ']]' );
		[ $document, $html, $modules ] = $this->parse( $embed . '|layerset=name:Reviewed name]]' );
		$images = $document->getElementsByTagName( 'img' );
		$this->assertCount( 1, $images );
		$image = $images->item( 0 );
		$this->assertSame( '1', $image->getAttribute( 'data-layers-deferred' ) );
		$this->assertSame( 'name:Reviewed name', $image->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( LegacyRowSelection::sourceWitness( $file ), $image->getAttribute( 'data-layers-source' ) );
		$this->assertSame( 'Accessible native alt', $image->getAttribute( 'alt' ) );
		$nativeImage = $native->getElementsByTagName( 'img' )->item( 0 );
		foreach ( [ 'src', 'width', 'height' ] as $attribute ) {
			$this->assertSame( $nativeImage->getAttribute( $attribute ), $image->getAttribute( $attribute ) );
		}
		$this->assertSame( 'a', $image->parentNode->nodeName );
		$this->assertStringContainsString( 'Native_Target', $image->parentNode->getAttribute( 'href' ) );
		$caption = $document->getElementsByTagName( 'figcaption' )->item( 0 );
		$this->assertStringContainsString( 'Visible linked caption', $caption->textContent );
		$this->assertSame( 'linked caption', $caption->getElementsByTagName( 'a' )->item( 0 )->textContent );
		$this->assertStringNotContainsString( 'layerset=', $caption->textContent );
		$this->assertStringNotContainsString( 'PrivateMediaLayerFixture', $html );
		$this->assertStringNotContainsString( 'data-layer-data=', $html );
		$this->assertContains( 'ext.layers', $modules );
	}

	public function testUnmarkedDuplicateKeepsNativeMediaBesideThePrivateDefaultOccurrence(): void {
		$name = 'Parsoid-repeated-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		[ $document, $html, $modules ] = $this->parse(
			"[[File:$name|thumb|First native caption|layerset=on]]\n" .
			"[[File:$name|thumb|Second native caption]]"
		);
		$images = $document->getElementsByTagName( 'img' );
		$this->assertCount( 2, $images );
		$first = $images->item( 0 );
		$second = $images->item( 1 );
		$this->assertSame( $second->getAttribute( 'src' ), $first->getAttribute( 'src' ) );
		$this->assertSame( LegacyRowSelection::sourceWitness( $file ), $first->getAttribute( 'data-layers-source' ) );
		$this->assertSame( '1', $first->getAttribute( 'data-layers-private-source' ) );
		$this->assertFalse( $second->hasAttribute( 'data-layers-deferred' ) );
		$this->assertFalse( $second->hasAttribute( 'data-layers-private-source' ) );
		$this->assertStringContainsString( 'First native caption', $html );
		$this->assertStringContainsString( 'Second native caption', $html );
		$this->assertStringNotContainsString( 'layerset=on', $html );
		$this->assertStringNotContainsString( 'data-layers-binding=', $html );
		$this->assertContains( 'ext.layers', $modules );
	}

	public function testNativeMediaRoundTripKeepsAuthoredOptionsAndLink(): void {
		$name = 'Parsoid-round-trip-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$this->saveSet( $file, 'Reviewed name', 1, 'Round-trip layer' );
		$title = $this->getExistingTestPage( 'Parsoid-round-trip-page-' . wfRandomString( 8 ) )->getTitle();
		$wikitext = "[[File:$name|thumb|125px|alt=Accessible native alt|link=Native Target|" .
			'Visible [[Caption link|linked caption]]|layerslink=viewer|layerset=name:Reviewed name]]';
		$this->editPage( $title, $wikitext, 'Native media round-trip fixture', NS_MAIN, $this->actor );
		$services = $this->getServiceContainer();
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions( $options, $title );
		$parsoid = new Parsoid( $services->getParsoidSiteConfig(), $services->getParsoidDataAccess() );
		$headers = null;
		$html = $parsoid->wikitext2html( $config, [ 'body_only' => true ], $headers, new ParserOutput() );
		$this->assertIsString( $html );
		$this->assertStringContainsString( 'data-layers-link="viewer"', $html );
		$this->assertStringContainsString( 'linked caption</a>', $html );
		$this->assertSame( $wikitext, trim( $parsoid->html2wikitext( $config, $html ) ) );
	}

	public function testDisplacedTemplateCaptionKeepsTheStockNativeRender(): void {
		$name = 'Parsoid-template-caption-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$this->saveSet( $file, 'Options', 1, 'Templated caption fixture' );
		$this->editPage( 'Template:Parsoid optional caption', 'Native {{{1}}}' );
		[ $native, $html, $modules ] = $this->parse(
			"[[File:$name|thumb|{{Parsoid optional caption|caption}}|layerset=name:Options]]"
		);
		$this->assertCount( 1, $native->getElementsByTagName( 'img' ) );
		$this->assertStringNotContainsString( 'data-layers-source=', $html );
		$this->assertNotContains( 'ext.layers', $modules );
	}

	public function testDisplacedInlineCaptionRestoresNativeAltAndTooltip(): void {
		$name = 'Parsoid-inline-caption-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$this->saveSet( $file, 'Options', 1, 'Inline caption fixture' );
		[ $native ] = $this->parse( "[[File:$name|Visible label]]" );
		[ $repaired, $html ] = $this->parse( "[[File:$name|Visible label|layerset=name:Options]]" );
		$stockImage = $native->getElementsByTagName( 'img' )->item( 0 );
		$repairedImage = $repaired->getElementsByTagName( 'img' )->item( 0 );
		$this->assertSame( 'Visible label', $repairedImage->getAttribute( 'alt' ) );
		$this->assertSame( $stockImage->parentNode->getAttribute( 'title' ),
			$repairedImage->parentNode->getAttribute( 'title' ) );
		$this->assertStringNotContainsString( 'title="layerset=', $html );
	}

	/** @dataProvider provideNativePresentationOptions */
	public function testSelectorOnlyMediaKeepsStockAltAndLink( string $nativeOptions ): void {
		$name = 'Parsoid-external-caption-' . wfRandomString( 8 ) . '.png';
		$this->upload( $name );
		$opening = "[[File:$name" . $nativeOptions;
		[ $stock ] = $this->parse( $opening . ']]' );
		[ $repaired, $html ] = $this->parse( $opening . '|layerset=on]]' );
		$stockLink = $stock->getElementsByTagName( 'a' )->item( 0 );
		$repairedLink = $repaired->getElementsByTagName( 'a' )->item( 0 );
		$stockImage = $stockLink->getElementsByTagName( 'img' )->item( 0 );
		$repairedImage = $repairedLink->getElementsByTagName( 'img' )->item( 0 );
		$this->assertSame( $stockImage->hasAttribute( 'alt' ), $repairedImage->hasAttribute( 'alt' ) );
		$this->assertSame( $stockImage->getAttribute( 'alt' ), $repairedImage->getAttribute( 'alt' ) );
		$this->assertSame( $stockLink->getAttribute( 'href' ), $repairedLink->getAttribute( 'href' ) );
		$this->assertSame( $stockLink->getAttribute( 'title' ), $repairedLink->getAttribute( 'title' ) );
		$this->assertStringNotContainsString( 'title="layerset=', $html );
	}

	public static function provideNativePresentationOptions(): array {
		return [
			'outbound link' => [ '|link=https://example.invalid' ],
			'default file link' => [ '' ],
			'authored empty alt' => [ '|alt=' ],
			'default thumbnail' => [ '|thumb' ],
		];
	}

	public function testMissingThumbnailKeepsNativeDiagnosticAndCaption(): void {
		$name = 'Parsoid-missing-caption-' . wfRandomString( 8 ) . '.png';
		[ $stock ] = $this->parse( "[[File:$name|thumb|Visible missing file caption]]" );
		[ $repaired, $html, $modules ] = $this->parse(
			"[[File:$name|thumb|Visible missing file caption|layerset=on]]"
		);
		$this->assertSame( $stock->getElementsByTagName( 'a' )->item( 0 )->getAttribute( 'href' ),
			$repaired->getElementsByTagName( 'a' )->item( 0 )->getAttribute( 'href' ) );
		$this->assertStringContainsString( 'mw-broken-media', $html );
		$this->assertStringContainsString( 'Visible missing file caption', $html );
		$this->assertStringNotContainsString( 'layerset=on', $html );
		$this->assertNotContains( 'ext.layers', $modules );
	}

	public function testSelectorOnlyMissingGalleryKeepsStockFilenameLabel(): void {
		$name = 'Parsoid-missing-gallery-' . wfRandomString( 8 ) . '.png';
		[ $stock ] = $this->parse( "<gallery>\nFile:$name\n</gallery>" );
		[ $repaired, $html, $modules ] = $this->parse( "<gallery>\nFile:$name|layerset=on\n</gallery>" );
		$stockLink = $stock->getElementsByTagName( 'a' )->item( 0 );
		$repairedLink = $repaired->getElementsByTagName( 'a' )->item( 0 );
		$this->assertSame( $stockLink->getAttribute( 'href' ), $repairedLink->getAttribute( 'href' ) );
		$this->assertSame( $stockLink->textContent, $repairedLink->textContent );
		$this->assertStringNotContainsString( 'layerset=on', $html );
		$this->assertNotContains( 'ext.layers', $modules );
	}

	public function testPdfRequiresAgreementWithTheNativePageOption(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'PdfHandler is required for native PDF page verification' );
		}
		$name = 'Parsoid-page-option-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->upload( $name, 'test-multipage.pdf' );
		$this->assertGreaterThanOrEqual( 2, $file->pageCount() );
		$this->saveSet( $file, 'Options', 1, 'First page test layer' );
		$this->saveSet( $file, 'Options', 1, 'Second page test layer', 2 );
		[ $verified ] = $this->parse( "[[File:$name|thumb|page=2|layerset=name:Options]]" );
		$this->assertSame( '2', $verified->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'data-page' ) );

		[ $stock ] = $this->parse( "[[File:$name|thumb|page=02]]" );
		[ $native, $html ] = $this->parse( "[[File:$name|thumb|page=02|layerset=name:Options]]" );
		$this->assertCount( 1, $stock->getElementsByTagName( 'img' ) );
		$this->assertCount( 1, $native->getElementsByTagName( 'img' ) );
		$this->assertSame( $stock->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'src' ),
			$native->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'src' ) );
		if ( $file->getHandler()->validateParam( 'page', '02' ) ) {
			$this->assertSame( '2', $native->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'data-page' ) );
			$this->assertSame( LegacyRowSelection::sourceWitness( $file ),
				$native->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'data-layers-source' ) );
		} else {
			$this->assertStringNotContainsString( 'data-layers-source=', $html );
		}
		$this->assertStringNotContainsString( 'layerset=name:Options', $html );
	}

	/** @dataProvider provideOwnedSelectors */
	public function testReadableArchivedImageUsesItsExactPrivateBinding( string $selector ): void {
		$name = 'Parsoid-owned-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$page = $this->getExistingTestPage( 'Parsoid-owned-page-' . wfRandomString( 8 ) );
		$surface = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/mixed-document-v1.json' ),
			true )['surfaces'][1];
		$surface['source']['fileTitle'] = 'File:' . $file->getName();
		$surface['source']['timestamp'] = $file->getTimestamp();
		$surface['source']['sha1'] = $file->getSha1();
		$surface['canvas']['width'] = $file->getWidth();
		$surface['canvas']['height'] = $file->getHeight();
		$option = sprintf( $selector, $page->getId() );
		$binding = 'v1:' . $page->getId() . ':' . $surface['id'];
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$revision = $publisher->publish( $page->getTitle(), $this->actor, $page->getLatest(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ] ), 'Parsoid media exact-source fixture',
			new WikitextContent( "[[File:$name|thumb|Native caption|$option]]" ), $page->getId() );
		[ $before, , $modules ] = $this->requestNativeParse( [ 'oldid' => $revision ] );
		$this->assertSame( $binding, $before->getElementsByTagName( 'img' )->item( 0 )
			->getAttribute( 'data-layers-binding' ) );
		$this->assertContains( 'ext.layers.history', $modules );

		$replacement = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $name, '20260907120000' );
		$this->assertNotSame( $surface['source']['sha1'], $replacement->getSha1() );
		$services = $this->getServiceContainer();
		$oldFile = $services->getRepoGroup()->getLocalRepo()->findFile( $replacement->getTitle(), [
			'time' => $surface['source']['timestamp'], 'ignoreRedirect' => true, 'latest' => true
		] );
		$this->assertNotNull( $oldFile );
		$this->assertSame( $surface['source']['sha1'], $oldFile->getSha1() );
		$record = $services->getRevisionLookup()->getRevisionById( $revision );
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$output = $services->getRevisionRenderer()->getRenderedRevision( $record, $options, $this->actor )
			->getRevisionParserOutput();
		$html = $output->getContentHolderText();
		$after = new DOMDocument();
		$after->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$this->assertCount( 1, $after->getElementsByTagName( 'img' ) );
		[ $native ] = $this->parse( "[[File:$name|thumb|Native caption]]" );
		$this->assertCount( 1, $native->getElementsByTagName( 'img' ) );
		$image = $after->getElementsByTagName( 'img' )->item( 0 );
		$this->assertSame( $native->getElementsByTagName( 'img' )->item( 0 )->getAttribute( 'src' ),
			$image->getAttribute( 'src' ) );
		$this->assertStringContainsString( 'Native caption', $html );
		$this->assertSame( $binding, $image->getAttribute( 'data-layers-binding' ) );
		$this->assertSame( (string)$revision, $image->getAttribute( 'data-layers-revision' ) );
		$this->assertSame( '1', $image->getAttribute( 'data-layers-archive-source' ) );
		$this->assertContains( 'ext.layers.history', $output->getModules() );
		foreach ( [ $oldFile->getUrl(), $oldFile->getSha1(), $surface['layers'][0]['text'],
			'/archive/', 'data-layers-pdf-anchor=', 'data-layer-data=' ] as $private ) {
			$this->assertStringNotContainsString( $private, $html );
		}

		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $page->getTitle()->getPrefixedText(),
			'revid' => $revision, 'binding' => $binding ], null, false, $reader )[0]['layersread'];
		$bundle = $result['bindings'][$binding];
		$this->assertTrue( $bundle['source']['archived'] );
		$savedSource = $surface['source'];
		$readSource = $bundle['surface']['source'];
		ksort( $savedSource, SORT_STRING );
		ksort( $readSource, SORT_STRING );
		$this->assertSame( $savedSource, $readSource );
		$this->assertStringContainsString( '/archive/', $bundle['source']['url'] );
	}

	public static function provideOwnedSelectors(): array {
		return [
			'opaque ID' => [ 'layersbinding=v1:%d:diagram' ],
			'authored name' => [ 'layerset=%d:Annotated diagram' ],
		];
	}
}
