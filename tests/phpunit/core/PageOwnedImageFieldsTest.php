<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Hooks\DrawingFields;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Title\Title;

require_once __DIR__ . '/RealAssetTestCase.php';

/**
 * @covers \MediaWiki\Extension\Layers\Hooks\DrawingFields
 * @group Database
 */
final class PageOwnedImageFieldsTest extends RealAssetTestCase {
	public function testImageFieldsFollowTheFileAndSetInTheSelectedRevision(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', null );
		$this->setGroupPermissions( '*', 'read', true );
		$owner = $this->getNonexistingTestPage()->getTitle();
		$template = Title::makeTitle( NS_TEMPLATE, 'Image field value ' . wfRandomString( 8 ) );
		$this->editPage( $template, 'Live instruction' );
		$fileStem = 'Fields ' . wfRandomString( 8 );
		$surfaces = [];
		foreach ( [ 'inlet' => [ 'Operations notes', 'Escalation 2', 'Spare 2', 'Spare 3' ],
			'outlet' => [ 'Operations notes' ] ] as $port => $sets
		) {
			$file = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
				"File:$fileStem $port.png" );
			foreach ( $sets as $index => $name ) {
				$surfaces[] = $this->makeImageSurface( "$port-$index", $name, $file->getTitle()->getPrefixedDBkey(),
					$file->getTimestamp(), $file->getSha1() );
			}
		}
		$source = "{{#layers_fields:file=Image:$fileStem inlet.png|layerset=operations_notes|step=Original inlet" .
			'|live={{' . $template->getPrefixedText() . '}}}}' .
			"{{#layers_fields:file=File:$fileStem outlet.png|layerset=Operations notes|step=Original outlet}}" .
			"{{#layers_fields:file=File:$fileStem inlet.png|layerset=Escalation|step=Notify|layerset=Field value}}" .
			"{{#layers_fields:file=File:$fileStem inlet.png|layerset=Spare|step=Ambiguous}}" .
			"{{#layers_fields:file=File:$fileStem missing.png|layerset=Operations notes|step=Missing}}";
		$actor = $this->actor();
		$a = $this->publisher->publish( $owner, $actor, 0, $this->buildDocument( $surfaces ), 'Test image fields',
			new WikitextContent( $source ) );
		$stable = $this->fields( [
			[ 'inlet-0', 'step', 'Original inlet' ],
			[ 'outlet-0', 'step', 'Original outlet' ],
			[ 'inlet-1', 'step', 'Notify' ],
			[ 'inlet-1', 'layerset', 'Field value' ],
		] );
		$warm = $this->parseFields( $owner, $source, $a );
		$original = $stable + $this->fields( [ [ 'inlet-0', 'live', 'Live instruction' ] ] );
		ksort( $original );
		$this->assertSame( $original, $warm );
		$this->editPage( $template, 'Current instruction' );
		$edited = str_replace( 'Original outlet', 'New outlet', $source );
		$b = $this->editPage( $owner, $edited )->getNewRevision()->getId();
		$this->assertSame( $this->fields( [
			[ 'inlet-0', 'step', 'Original inlet' ], [ 'inlet-0', 'live', 'Current instruction' ],
			[ 'outlet-0', 'step', 'New outlet' ], [ 'inlet-1', 'step', 'Notify' ],
			[ 'inlet-1', 'layerset', 'Field value' ],
		] ), $this->parseFields( $owner, $edited, $b ) );
		$this->assertSame( $stable, $this->parseFields( $owner, $source, $a ) );

		$context = new RequestContext();
		$context->setUser( $actor );
		$out = new OutputPage( $context );
		$out->setTitle( $owner );
		$out->setRevisionId( $a );
		$out->addJsConfigVars( DrawingFields::CONFIG_VAR, $warm );
		DrawingFields::filterHistoricalOutput( $out, $b );
		$this->assertSame( $stable, $out->getJsConfigVars()[DrawingFields::CONFIG_VAR] );

		$other = $this->getNonexistingTestPage()->getTitle();
		$beforeSave = "{{#layers_fields:file=File:$fileStem inlet.png|layerset=Operations notes|step=First save}}";
		$otherRevision = $this->editPage( $other, $beforeSave )->getNewRevision()->getId();
		$output = $this->parse( $other, $beforeSave, $otherRevision );
		$this->assertArrayNotHasKey( DrawingFields::CONFIG_VAR, $output->getJsConfigVars() );
		$this->assertStringNotContainsString( 'class="error"', $output->getContentHolderText() );

		$firstSave = $this->publisher->publish( $other, $actor, $otherRevision,
			$this->buildDocument( [ $surfaces[0] ] ), 'Save first layer set' );
		$this->assertSame( $this->fields( [ [ 'inlet-0', 'step', 'First save' ] ] ),
			$this->parseFields( $other, $beforeSave, $firstSave ) );
		$repeated = $beforeSave . $beforeSave . str_replace( 'First save', 'Different step', $beforeSave );
		$repeatedRevision = $this->editPage( $other, $repeated )->getNewRevision()->getId();
		$this->assertSame( $this->fields( [ [ 'inlet-0', 'step', 'First save' ], [ 'inlet-0', 'step', 'Different step' ] ] ),
			$this->parseFields( $other, $repeated, $repeatedRevision ) );
	}

	private function fields( array $entries ): array {
		$fields = array_fill_keys( array_map( static fn ( array $entry ): string => json_encode( $entry ), $entries ), true );
		ksort( $fields );
		return $fields;
	}

	private function parseFields( Title $title, string $text, int $revision ): array {
		$fields = $this->parse( $title, $text, $revision )->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [];
		ksort( $fields );
		return $fields;
	}

	private function parse( Title $title, string $text, int $revision ): \MediaWiki\Parser\ParserOutput {
		return $this->getServiceContainer()->getParserFactory()->create()
			->parse( $text, $title, ParserOptions::newFromAnon(), true, true, $revision );
	}
}
