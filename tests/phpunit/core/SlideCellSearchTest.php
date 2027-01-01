<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Deferred\DeferredUpdates;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * Three cells in an SOP share an owner. Search must follow each saved layer set.
 * @covers \MediaWiki\Extension\Layers\Search\DrawingSearchText
 * @covers \MediaWiki\Extension\Layers\Revision\PageSurfaceRestore
 * @covers \MediaWiki\Extension\Layers\Revision\PageDrawingCopy
 * @group Database
 * @group API
 */
class SlideCellSearchTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	private const MAIN = "{|\n| {{#Slide:Setup}}\n| {{#Slide:Pressure}}\n| {{#Slide:Review}}\n|}";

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
		} finally {
			parent::tearDown();
		}
	}

	private function publish( Title $owner, int $base, array $cells ): int {
		$params = [
			'action' => 'layerspublish',
			'owner' => $owner->getPrefixedText(),
			'baserevid' => $base,
			'data' => json_encode( [ 'schemaVersion' => 1, 'surfaces' => $cells ] )
		];
		if ( !$base ) {
			$params['maintext'] = self::MAIN;
		}
		return $this->doApiRequestWithToken( $params, null, $this->actor )[0]['layerspublish']['revid'];
	}

	private function cells( int $id, string $main = self::MAIN ): array {
		$rev = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertSame( $main, $rev->getContent( 'main' )->getText() );
		$cells = json_decode( $rev->getContent( 'layers' )->getText(), true )['surfaces'];
		$output = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$main, Title::newFromPageReference( $rev->getPage() ), ParserOptions::newFromAnon(), true, true, $id );
		$html = $output->getContentHolderText();
		preg_match_all( '/data-layers-binding="([^"]+)"/', $html, $bindings );
		preg_match_all( '/data-layers-revision="(\d+)"/', $html, $revisions );
		$this->assertSame( array_map( static fn ( $cell ) => 'v1:' . $rev->getPageId() . ':' . $cell['id'],
			$cells ), $bindings[1] );
		$this->assertSame( array_fill( 0, count( $cells ), (string)$id ), $revisions[1] );
		return $cells;
	}

	private function assertOwners( array $expected ): void {
		DeferredUpdates::doUpdates();
		$this->runJobs();
		foreach ( $expected as $word => $titles ) {
			$data = $this->doApiRequest( [
				'action' => 'query', 'list' => 'search', 'srsearch' => $word, 'srwhat' => 'text',
				'srnamespace' => NS_MAIN, 'srinfo' => 'totalhits'
			], null, false, $this->getServiceContainer()->getUserFactory()->newAnonymous() )[0];
			$this->assertSame( count( $titles ), $data['query']['searchinfo']['totalhits'], $word );
			$this->assertEqualsCanonicalizing( $titles, array_column( $data['query']['search'], 'title' ), $word );
		}
	}

	public function testSlideCellsFollowEditRestoreAndIndependentCopy(): void {
		$source = $this->getNonexistingTestPage()->getTitle();
		$target = $this->getNonexistingTestPage()->getTitle();
		$owner = $source->getPrefixedText();
		$copy = $target->getPrefixedText();
		$fixture = file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' );
		$slide = json_decode( $fixture, true )['surfaces'][0];
		$cells = [];
		foreach ( [ 'Setup' => 'zellorian', 'Pressure' => 'bravolume', 'Review' => 'thermavex' ] as $label => $word ) {
			$slide['id'] = strtolower( $label );
			$slide['label'] = $label;
			$slide['layers'][0]['text'] = $word;
			$cells[] = $slide;
		}

		$first = $this->publish( $source, 0, $cells );
		$original = $this->cells( $first );
		$expected = [ 'zellorian' => [ $owner ], 'bravolume' => [ $owner ], 'thermavex' => [ $owner ],
			'fluxoria' => [], 'deltarunez' => [] ];
		$this->assertOwners( $expected );

		$changed = $original;
		$changed[1]['layers'][0]['text'] = 'fluxoria';
		$second = $this->publish( $source, $first, $changed );
		$this->assertSame( $changed, $this->cells( $second ) );
		$this->assertOwners( [ 'bravolume' => [], 'fluxoria' => [ $owner ] ] + $expected );
		$restored = $this->pilot->newSurfaceRestore()->restore( $owner, $first, 'pressure', $second,
			$this->actor, 'Restore the middle cell' );
		$this->assertSame( $original, $this->cells( $restored ) );
		$this->assertSame( $changed, $this->cells( $second ) );
		$this->assertOwners( $expected );

		$main = '{{#Slide:Pressure}}';
		$base = $this->editPage( $target, $main )->getNewRevision()->getId();
		$id = $this->pilot->copyListDrawing( $target->getArticleID(), $base, $source->getArticleID(),
			'pressure', $restored, $this->actor, 'Reuse the pressure cell' );
		$local = $this->cells( $id, $main );
		$this->assertCount( 1, $local );
		$this->assertNotSame( 'pressure', $local[0]['id'] );
		$this->assertSame( $original[1]['layers'], $local[0]['layers'] );
		$this->assertOwners( [ 'bravolume' => [ $owner, $copy ] ] + $expected );

		$local[0]['layers'][0]['text'] = 'deltarunez';
		$edited = $this->publish( $target, $id, $local );
		$this->assertSame( $restored, $source->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		$this->assertOwners( [ 'deltarunez' => [ $copy ] ] + $expected );
		$this->publish( $source, $restored, $changed );
		$this->assertSame( $edited, $target->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		$this->assertSame( $local, $this->cells( $edited, $main ) );
		$this->assertOwners( [ 'bravolume' => [], 'fluxoria' => [ $owner ], 'deltarunez' => [ $copy ] ] + $expected );
	}
}
