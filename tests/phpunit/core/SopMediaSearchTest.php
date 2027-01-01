<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use MediaWiki\Deferred\DeferredUpdates;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\JsonSnapshotCodec;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * The SOP gallery shares a set name across files. Only the selected set changes.
 * @covers \MediaWiki\Extension\Layers\Search\DrawingSearchText
 * @covers \MediaWiki\Extension\Layers\Revision\PageSurfaceRestore
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundFileHooks
 * @group Database
 * @group API
 */
class SopMediaSearchTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	private const ORIGINAL = [ 'image' => 'amberwick', 'first' => 'boralight',
		'second' => 'caldoflex', 'slide' => 'deltapine' ];
	private const EDITS = [ 'image' => 'elmbright', 'first' => 'ferravolt', 'second' => 'glowshift' ];

	protected function setUp(): void {
		parent::setUp();
		$this->assertSame( 'unittest_', $this->getDb()->tablePrefix() );
		$this->overrideConfigValues( [ 'DisableSearchUpdate' => false, 'SearchType' => null ] );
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

	private function member( string $id, LocalFile $file, int $page ): array {
		return [
			'id' => $id, 'kind' => $id === 'image' ? 'image' : 'pdf', 'label' => 'Steps',
			'canvas' => [ 'width' => $file->getWidth( $page ), 'height' => $file->getHeight( $page ),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 2, 'text' => self::ORIGINAL[$id] ] ],
			'readingOrder' => [ 'note' ],
			'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $file->getName(),
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => $page ]
		];
	}

	private function publish( Title $title, int $base, array $sets, string $main ): int {
		$params = [ 'action' => 'layerspublish', 'owner' => $title->getPrefixedText(), 'baserevid' => $base,
			'data' => json_encode( [ 'schemaVersion' => 1, 'surfaces' => array_values( $sets ) ] ) ];
		if ( !$base ) {
			$params['maintext'] = $main;
		}
		return $this->doApiRequestWithToken( $params, null, $this->actor )[0]['layerspublish']['revid'];
	}

	private function assertRevision( int $id, int $parent, string $main, array $sets ): void {
		$services = $this->getServiceContainer();
		$rev = $services->getRevisionLookup()->getRevisionById( $id );
		$this->assertSame( $parent, $rev->getParentId() );
		$this->assertSame( $main, $rev->getContent( 'main' )->getText() );
		$expected = [ 'schemaVersion' => 1, 'surfaces' => array_values( $sets ) ];
		$this->assertSame( JsonSnapshotCodec::encode( $expected ),
			JsonSnapshotCodec::encode( json_decode( $rev->getContent( 'layers' )->getText() ) ) );

		$title = Title::newFromPageReference( $rev->getPage() );
		$html = $services->getParserFactory()->create()->parse(
			$main, $title, ParserOptions::newFromAnon(), true, true, $id )->getContentHolderText();
		$dom = new DOMDocument();
		$dom->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$images = $dom->getElementsByTagName( 'img' );
		$this->assertCount( 4, $images );
		$prefix = 'v1:' . $rev->getPageId() . ':';
		// The PDF gallery order is deliberately the reverse of the stored member order.
		foreach ( [ 'image', 'second', 'first' ] as $i => $key ) {
			$image = $images->item( $i );
			$this->assertSame( $prefix . $key, $image->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( (string)$id, $image->getAttribute( 'data-layers-revision' ) );
			if ( $key !== 'image' ) {
				$this->assertStringContainsString( 'page' . $sets[$key]['source']['page'] . '-',
					$image->getAttribute( 'src' ) );
			}
		}
		$backup = $images->item( 3 );
		$this->assertStringContainsString( 'SopBackup', $backup->getAttribute( 'src' ) );
		foreach ( [ 'data-layers-binding', 'data-layers-creation', 'data-layers-pdf-anchor',
			'data-layers-intent', 'data-layer-data', 'data-layers-large', 'data-layers-gallery' ] as $attr ) {
			$this->assertFalse( $backup->hasAttribute( $attr ), $attr );
		}
		$this->assertStringContainsString( 'data-layers-binding="' . $prefix . 'slide"', $html );

		// The first PDF card starts at page 2, but the viewer must supply the entire set in page order.
		$reader = $services->getUserFactory()->newAnonymous();
		$view = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => $prefix . 'second', 'viewer' => 1 ], null, false, $reader )[0]
			['layersread']['viewer'];
		$this->assertSame( $id, $view['revisionId'] );
		$this->assertSame( 2, $view['initialPage'] );
		$this->assertSame( 2, $view['pageCount'] );
		$this->assertSame( [ 1, 2 ], array_column( $view['pages'], 'page' ) );
		$this->assertSame( JsonSnapshotCodec::encode( [ $sets['first'], $sets['second'] ] ),
			JsonSnapshotCodec::encode( array_column( $view['pages'], 'surface' ) ) );

		DeferredUpdates::doUpdates();
		$this->runJobs();
		$words = array_map( static fn ( $set ) => $set['layers'][0]['text'], $sets );
		foreach ( array_merge( array_values( self::ORIGINAL ), array_values( self::EDITS ) ) as $word ) {
			$result = $this->doApiRequest( [ 'action' => 'query', 'list' => 'search', 'srsearch' => $word,
				'srwhat' => 'text', 'srnamespace' => NS_MAIN, 'srinfo' => 'totalhits' ], null, false, $reader )[0];
			$hits = in_array( $word, $words, true ) ? [ $title->getPrefixedText() ] : [];
			$this->assertSame( count( $hits ), $result['query']['searchinfo']['totalhits'], $word );
			$this->assertSame( $hits, array_column( $result['query']['search'], 'title' ), $word );
		}
	}

	public function testImageAndWholePdfFollowEditAndRestore(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$image = $this->upload( 'SopImage' . wfRandomString() . '.png' );
		$pdf = $this->upload( 'SopManual' . wfRandomString() . '.pdf', 'test-multipage.pdf' );
		$backup = $this->upload( 'SopBackup' . wfRandomString() . '.pdf', 'test-multipage.pdf' );
		$main = "<gallery>\nFile:{$image->getName()}|layerset=Steps\n" .
			"File:{$pdf->getName()}|page=2|layerset=Steps\nFile:{$pdf->getName()}|page=1|layerset=Steps\n" .
			"</gallery>\n[[File:{$backup->getName()}|120px]]\n{{#Slide:Checklist}}";
		$fixture = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$slide = json_decode( $fixture, true )['surfaces'][0];
		$slide['id'] = 'slide';
		$slide['label'] = 'Checklist';
		$slide['layers'][0]['text'] = self::ORIGINAL['slide'];
		$original = [ 'image' => $this->member( 'image', $image, 1 ), 'first' => $this->member( 'first', $pdf, 1 ),
			'second' => $this->member( 'second', $pdf, 2 ), 'slide' => $slide ];
		$first = $this->publish( $title, 0, $original, $main );
		$this->assertRevision( $first, 0, $main, $original );

		$imageOnly = $original;
		$imageOnly['image']['layers'][0]['text'] = self::EDITS['image'];
		$second = $this->publish( $title, $first, $imageOnly, $main );
		$this->assertRevision( $second, $first, $main, $imageOnly );
		$both = $imageOnly;
		foreach ( [ 'first', 'second' ] as $key ) {
			$both[$key]['layers'][0]['text'] = self::EDITS[$key];
		}
		$third = $this->publish( $title, $second, $both, $main );
		$this->assertRevision( $third, $second, $main, $both );

		// Selecting page 2 restores both PDF members but keeps the newer image.
		$restore = $this->pilot->newSurfaceRestore();
		$fourth = $restore->restore( $title->getPrefixedText(), $first, 'second', $third, $this->actor,
			'Restore the PDF' );
		$this->assertRevision( $fourth, $third, $main, $imageOnly );
		$last = $restore->restore( $title->getPrefixedText(), $first, 'image', $fourth, $this->actor,
			'Restore the image' );
		$this->assertRevision( $last, $fourth, $main, $original );
	}
}
