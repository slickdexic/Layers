<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Exception\PermissionsError;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Content\LayersDocumentContentHandler;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Request\FauxRequest;
use MediaWiki\SpecialPage\SpecialPage;

/**
 * @covers \MediaWiki\Extension\Layers\Content\LayersDocumentContentHandler
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialAdoptLayersDrawing
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialCopyLayersDrawing
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialEditLayersPage
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialSharedLayerHistory
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialSlides
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialViewLayersPage
 * @group Database
 */
class MediaWiki147CompatibilityTest extends \MediaWikiIntegrationTestCase {

	public static function provideSpecialPages(): array {
		return [
			'Adopt' => [ 'AdoptLayersDrawing', false, '' ],
			'Copy' => [ 'CopyLayersDrawing', false, '' ],
			'Editor' => [ 'EditLayersPage', false, '' ],
			'Shared history' => [ 'SharedLayerHistory', false, 'read' ],
			'Slides' => [ 'Slides', true, 'read' ],
			'Viewer' => [ 'ViewLayersPage', false, '' ],
		];
	}

	/** @dataProvider provideSpecialPages */
	public function testRegisteredSpecialPageRetainsListingAndRestriction(
		string $name, bool $listed, string $restriction
	): void {
		$page = $this->getServiceContainer()->getSpecialPageFactory()->getPage( $name );
		$this->assertInstanceOf( SpecialPage::class, $page );
		$this->assertSame( $name, $page->getName() );
		$this->assertSame( $listed, $page->isListed() );
		$this->assertSame( $restriction, $page->getRestriction() );
		if ( $restriction === 'read' ) {
			$user = $this->getMutableTestUser()->getUser();
			$this->overrideUserPermissions( $user, [] );
			$this->assertFalse( $page->userCanExecute( $user ) );
			$this->overrideUserPermissions( $user, [ 'read' ] );
			$this->assertTrue( $page->userCanExecute( $user ) );
		}
	}

	public static function provideSlidesReadRoutes(): array {
		return [
			'list' => [ null, [] ],
			'named slide with edit only' => [ 'Protected_slide_fixture', [ 'editlayers' ] ],
		];
	}

	/** @dataProvider provideSlidesReadRoutes */
	public function testSlidesDirectDispatchRequiresRead( ?string $subPage, array $rights ): void {
		$user = $this->getMutableTestUser()->getUser();
		$this->overrideUserPermissions( $user, $rights );
		$page = $this->getServiceContainer()->getSpecialPageFactory()->getPage( 'Slides' );
		$this->assertInstanceOf( SpecialPage::class, $page );
		$context = new RequestContext();
		$context->setTitle( SpecialPage::getTitleFor( 'Slides', $subPage ?? false ) );
		$context->setUser( $user );
		$context->setRequest( new FauxRequest() );
		$context->setLanguage( 'en' );
		$page->setContext( $context );
		$this->expectException( PermissionsError::class );
		$page->run( $subPage );
	}

	public function testCacheValidationDistinguishesOldMarkupAndMetadataOnlyOutput(): void {
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( new ParserOutput() ) );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( new ParserOutput( '<p>Plain HTML</p>' ) ) );
		$output = new ParserOutput( '<span data-layers-intent="sample"></span>' );
		$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $output ) );
		$output->setExtensionData( 'layers-exact-row-reference-version', 2 );
		$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $output ) );
	}

	public function testMigratedCacheRefreshRetainsExistingLegacyViewerMarkup(): void {
		$db = $this->getDb();
		$wasComplete = MigrationState::isComplete( $db );
		MigrationState::markComplete( $db );
		try {
			$output = new ParserOutput( '<p>Modern HTML</p>' );
			$output->addModules( [ 'ext.layers', 'ext.layers.history' ] );
			$output->setExtensionData( 'layers-exact-row-reference-version', 2 );
			$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $output ) );
			$output->setContentHolderText( '<span data-layers-link="sample"></span>' );
			$this->assertTrue( WikitextHooks::acceptCachedExactReferences( $output ) );
		} finally {
			if ( !$wasComplete ) {
				MigrationState::clear( $db );
			}
		}
	}

	public function testLayersSlotPreservesEmptyHtmlAndMetadataOnlyOutput(): void {
		$services = $this->getServiceContainer();
		$content = new LayersDocumentContent( '{"schemaVersion":1,"surfaces":[]}' );
		$title = $services->getTitleFactory()->newFromText( 'Layer slot HTML fixture' );
		$renderer = $services->getContentRenderer();
		$render = static fn ( bool $generateHtml ) => $renderer->getParserOutput(
			$content, $title, null, ParserOptions::newFromAnon(), [ 'generate-html' => $generateHtml ] );
		$fullOutput = $render( true );
		$this->assertTrue( $fullOutput->hasText() );
		$this->assertSame( '', $fullOutput->getContentHolderText() );
		$this->assertTrue( $fullOutput->getExtensionData( LayersDocumentContentHandler::LINKS_TRACKING_MARKER ) );
		$metadataOutput = $render( false );
		$this->assertFalse( $metadataOutput->hasText() );
		$this->assertTrue( $metadataOutput->getExtensionData( LayersDocumentContentHandler::LINKS_TRACKING_MARKER ) );
	}
}
