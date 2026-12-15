<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Hooks\BoundSlideHooks;
use MediaWiki\Extension\Layers\Hooks\PageFormsPreview;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Request\FauxRequest;

require_once __DIR__ . '/TestingAdmissionRegistration.php';

/**
 * Exercise the optional hook boundary with neither Page Forms nor Cargo required.
 * @covers \MediaWiki\Extension\Layers\Hooks\PageFormsPreview
 * @group Database
 */
class PageFormsPreviewTest extends \MediaWikiIntegrationTestCase {
	public function testPreviewRequiresTheVerifiedBaseEvenWhenOnlyLayersChanged(): void {
		$this->overrideConfigValues( [ 'LayersSlidesEnable' => true, 'LayersPageDrawingNamespaces' => null ] );
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$page = $this->getExistingTestPage( 'LayersFormOwner' );
		$title = $page->getTitle();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		$source = '{{#Slide:Welcome Slide|canvas=360x220|background=#f3f8fa}}';
		$slot = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$source .= '{{Step|StepKey=in|Pressure=12 bar}}{{Step|StepKey=out|Pressure=12 bar}}';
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
		$context = RequestContext::getMain();
		$original = $context->getRequest();
		$oldUser = $context->getUser();
		try {
			MigrationState::markComplete( $this->getDb() );
			$context->setUser( $actor );
			$context->setRequest( new FauxRequest() );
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

			$draft = '{{Step|StepKey=out|Pressure=8 bar}}{{Step|StepKey=in|Pressure=19 bar}}';
			$parse = function ( bool $preview ) use ( $title, $source ) {
				$options = ParserOptions::newFromAnon();
				$options->setIsPreview( $preview );
				return $this->getServiceContainer()->getParserFactory()->create()->parse(
					'{{#layers_fields:presentation|Pressure=19 bar}}' . $source, $title, $options );
			};
			$post = static function ( $id ) use ( $context, $form, $title, $draft ) {
				$context->setRequest( new FauxRequest( [ 'wpPreview' => '1', 'editRevId' => '0',
					'wpLayersPreviewBase' => (string)$id ], true ) );
				$form->start( $title->getPrefixedText() );
				$form->prepare( 'SOP', $title, $draft );
			};
			$post( $base );
			$this->assertFalse( PageFormsPreview::output( new OutputPage( $context ), $parse( false ) ) );
			$preview = $parse( true );
			$out = new OutputPage( $context );
			$this->assertTrue( PageFormsPreview::output( $out, $preview ) );
			$config = $out->getJsConfigVars()['wgLayersFormPreview'];
			$this->assertSame( $base, $config['revisionId'] );
			$this->assertSame( $title->getPrefixedDBkey(), $config['owner'] );
			$this->assertArrayHasKey( '["presentation","Pressure","19 bar"]', $config['fields'] );
			$this->assertArrayHasKey( '["presentation","@title:1","19 bar"]', $config['fields'] );
			$this->assertStringNotContainsString( $ref, json_encode( $config ) );
			$this->assertStringNotContainsString( '8 bar', json_encode( $config ) );
			$this->assertStringContainsString( 'data-layers-binding=', $preview->getRawText() );
			$this->assertStringNotContainsString( 'data-layers-creation=', $preview->getRawText() );

			$doc = json_decode( $slot );
			$doc->surfaces[0]->layers[] = (object)[ 'id' => 'newpin', 'type' => 'marker', 'x' => 1, 'y' => 2 ];
			$next = $publisher->publish( $title, $actor, $base, json_encode( $doc ), 'Layer only' );
			$this->assertGreaterThan( $base, $next );
			foreach ( [ $base, '', '0' . $next ] as $invalid ) {
				$post( $invalid );
				$empty = $parse( true );
				$this->assertNull( $empty->getExtensionData( BoundSlideHooks::DATA_KEY ) );
				$this->assertStringContainsString( 'aspect-ratio:360/220', $empty->getRawText() );
				$this->assertStringContainsString( 'background:#f3f8fa', $empty->getRawText() );
			}
		} finally {
			$context->setRequest( $original );
			$context->setUser( $oldUser );
			MigrationState::clear( $this->getDb() );
		}
	}
}
