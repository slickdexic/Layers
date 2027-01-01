<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use MediaWiki\Extension\Layers\Hooks\DrawingFields;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Tests\Api\ApiTestCase;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * CARGO-2/4, FEAT-9, HIST-6 and UI-10. One SOP row template needs only the author's existing fields.
 * @covers \MediaWiki\Extension\Layers\Hooks\DrawingFields
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundFileHooks
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedPilot
 * @group Database
 * @group API
 */
final class SopTemplateFieldsTest extends ApiTestCase {
	use LegacyMigrationFixtures;

	private const ROW = '[[File:{{{StepImage}}}|x200px|link=|layerset={{{layerset}}}]]' .
		'{{#layers_fields:file=File:{{{StepImage}}}|layerset={{{layerset}}}|step={{{SOPStep|}}}}}';

	protected function setUp(): void {
		parent::setUp();
		$this->assertSame( 'unittest_', $this->getDb()->tablePrefix() );
		$this->setGroupPermissions( '*', 'read', true );
		$this->setUpMigration();
		MigrationState::markComplete( $this->getDb() );
	}

	protected function tearDown(): void {
		try {
			MigrationState::clear( $this->getDb() );
			WikitextHooks::resetPageLayersFlag();
		} finally {
			parent::tearDown();
		}
	}

	private function assertRows( int $revision, array $files, array $steps, string $slot, bool $current ): void {
		$services = $this->getServiceContainer();
		$record = $services->getRevisionLookup()->getRevisionById( $revision );
		$this->assertSame( $slot, $record->getContent( 'layers' )->getText() );
		$title = Title::newFromPageReference( $record->getPage() );
		$output = $services->getParserFactory()->create()->parse(
			$record->getContent( 'main' )->getText(), $title, ParserOptions::newFromAnon(), true, true, $revision );
		$dom = new DOMDocument();
		$dom->loadHTML( $output->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$images = $dom->getElementsByTagName( 'img' );
		$this->assertCount( 3, $images );
		$backup = $images->item( 2 );
		$this->assertStringContainsString( 'SopLegacy', $backup->getAttribute( 'src' ) );
		foreach ( [ 'data-layers-binding', 'data-layers-creation', 'data-layers-pdf-anchor',
			'data-layers-intent', 'data-layer-data', 'data-layers-large' ] as $attribute ) {
			$this->assertFalse( $backup->hasAttribute( $attribute ), $attribute );
		}

		$bindings = [];
		$fields = [];
		foreach ( array_keys( $steps ) as $index => $id ) {
			$image = $images->item( $index );
			$this->assertStringContainsString( $files[$id], $image->getAttribute( 'src' ) );
			$this->assertSame( (string)$revision, $image->getAttribute( 'data-layers-revision' ) );
			$bindings[$id] = $image->getAttribute( 'data-layers-binding' );
			$this->assertSame( 'v1:' . $record->getPageId() . ':' . $id, $bindings[$id] );
			// A template expansion is dynamic, including when its arguments were literal page text.
			if ( $current ) {
				$fields[json_encode( [ $id, 'step', $steps[$id] ] )] = true;
			}
		}
		$actual = $output->getJsConfigVars()[DrawingFields::CONFIG_VAR] ?? [];
		ksort( $actual );
		ksort( $fields );
		$this->assertSame( $fields, $actual );

		foreach ( [ $services->getUserFactory()->newAnonymous(), $this->actor ] as $user ) {
			$result = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
				'revid' => $revision, 'binding' => implode( '|', $bindings ), 'controls' => true ],
				null, false, $user )[0]['layersread']['bindings'];
			foreach ( $bindings as $id => $binding ) {
				$bundle = $result[$binding];
				$this->assertSame( $revision, $bundle['revisionId'] );
				$this->assertSame( 'File:' . $files[$id], $bundle['surface']['source']['fileTitle'] );
				$this->assertSame( '{{step}}', $bundle['surface']['layers'][0]['text'] );
				if ( !$current || !$user->isRegistered() ) {
					$this->assertNull( $bundle['editUrl'] );
					continue;
				}
				parse_str( parse_url( $bundle['editUrl'], PHP_URL_QUERY ), $query );
				$this->assertSame( $title->getPrefixedDBkey(), $query['owner'] );
				$this->assertSame( (string)$revision, $query['revid'] );
				$this->assertSame( $id, $query['surface'] );
			}
		}
	}

	public function testImageFieldsFollowTemplateRowsAcrossReorderAndEdits(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$template = 'SopStep' . wfRandomString( 8 );
		$this->editPage( Title::makeTitle( NS_TEMPLATE, $template ), self::ROW );
		$backup = $this->upload( 'SopLegacy' . wfRandomString( 8 ) . '.pdf', 'test-multipage.pdf' );
		$files = [];
		$sets = [];
		foreach ( [ 'inlet' => 'test-image.png', 'outlet' => 'test-image-replacement.png' ] as $id => $fixture ) {
			$file = $this->upload( 'SopPanel' . wfRandomString( 8 ) . '.png', $fixture );
			$files[$id] = $file->getName();
			$sets[] = [
				'id' => $id, 'kind' => 'image', 'label' => '001',
				'canvas' => [ 'width' => 800, 'height' => 360, 'backgroundColor' => '#ffffff',
					'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
				'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 20, 'y' => 40, 'text' => '{{step}}' ] ],
				'readingOrder' => [ 'note' ],
				'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $file->getName(),
					'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => 1 ]
			];
		}
		$article = static function ( array $steps ) use ( $template, $files, $backup ): string {
			$text = '';
			foreach ( $steps as $id => $value ) {
				$text .= '{{' . $template . '|StepImage=' . $files[$id] . '|layerset=001|SOPStep=' . $value . "}}\n";
			}
			return $text . '[[File:' . $backup->getName() . '|120px]]';
		};

		$original = [ 'inlet' => 'Check inlet', 'outlet' => 'Inspect outlet' ];
		$base = $this->editPage( $title, $article( $original ) )->getNewRevision()->getId();
		$first = $this->doApiRequestWithToken( [ 'action' => 'layerspublish', 'owner' => $title->getPrefixedText(),
			'baserevid' => $base, 'data' => json_encode( [ 'schemaVersion' => 1, 'surfaces' => $sets ] ) ],
			null, $this->actor )[0]['layerspublish']['revid'];
		$slot = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $first )
			->getContent( 'layers' )->getText();
		$this->assertRows( $first, $files, $original, $slot, true );

		$reordered = array_reverse( $original, true );
		$edited = [ 'outlet' => 'Close outlet' ] + $reordered;
		$empty = $edited;
		$empty['inlet'] = '';
		foreach ( [ $reordered, $edited, $empty ] as $steps ) {
			$id = $this->editPage( $title, $article( $steps ) )->getNewRevision()->getId();
			$this->assertRows( $id, $files, $steps, $slot, true );
		}
		// Page Forms may omit an empty SOPStep altogether. The template defaults it to blank.
		$omitted = str_replace( '|SOPStep=}}', '}}', $article( $empty ) );
		$id = $this->editPage( $title, $omitted )->getNewRevision()->getId();
		$this->assertRows( $id, $files, $empty, $slot, true );
		$this->assertRows( $first, $files, $original, $slot, false );
	}
}
