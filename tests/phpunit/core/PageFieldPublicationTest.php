<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Fields\PageFieldText;
use MediaWiki\Extension\Layers\Revision\DocumentSchema;
use MediaWiki\Extension\Layers\Revision\PageDrawingDiff;
use MediaWiki\Extension\Layers\Revision\PageDrawingSearchText;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;

require_once __DIR__ . '/TestingAdmissionRegistration.php';

/**
 * FEAT-9, HIST-2/6, DATA-1 and SEC-2. Exercise the real slots and private viewer responses.
 * @covers \MediaWiki\Extension\Layers\Fields\PageFieldText
 * @covers \MediaWiki\Extension\Layers\Revision\DocumentSchema
 * @covers \MediaWiki\Extension\Layers\Validation\ServerSideLayerValidator
 * @covers \MediaWiki\Extension\Layers\Revision\PageDrawingSearchText
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedPilot
 * @group Database
 */
final class PageFieldPublicationTest extends \MediaWikiIntegrationTestCase {
	private const MARK = "\u{FFFC}";

	private function snapshot( string $ref ): array {
		$doc = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		$surface = &$doc['surfaces'][0];
		$surface['layers'] = [];
		$surface['readingOrder'] = [];
		foreach ( [ 'text', 'textbox', 'callout' ] as $type ) {
			$runs = [ [ 'text' => self::MARK, 'fieldRef' => $ref, 'style' => [ 'fontWeight' => 'bold' ] ] ];
			if ( $type !== 'text' ) {
				array_unshift( $runs, [ 'text' => 'Before' ] );
				$runs[] = [ 'text' => 'After' ];
			}
			$surface['layers'][] = [ 'id' => 'id-' . $type, 'type' => $type, 'x' => 12, 'y' => 20,
				'width' => 260, 'height' => 80, 'richText' => $runs,
				'text' => implode( '', array_column( $runs, 'text' ) ) ];
			$surface['readingOrder'][] = 'id-' . $type;
		}
		return $doc;
	}

	public function testBoundRunsSurviveSaveSourceEditAndExactReopen(): void {
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$services = $this->getServiceContainer();
		$lookup = $services->getRevisionLookup();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		$page = $this->getExistingTestPage();
		$title = $page->getTitle();
		$in = '{{Step|StepKey=in|Station=Inlet|Pressure=12 bar}}';
		$out = '{{Step|StepKey=out|Station=Outlet|Pressure=12 bar}}';
		$base = $this->editPage( $page, $in . $out )->getNewRevision()->getId();
		$discovery = new PageFieldDiscovery( $lookup, $services->getParserFactory() );
		$list = $discovery->discover( $title, $page->getId(), $base, $actor )->forEditor()['sources'];
		$ref = array_column( $list[1]['fields'], 'ref', 'name' )['Pressure'];
		$other = array_column( $list[2]['fields'], 'ref', 'name' )['Pressure'];
		$doc = $this->snapshot( $ref );
		$save = static fn ( int $id, array $data ) => $publisher->publish( $title, $actor, $id,
			json_encode( $data ), 'Save styled fields', null, $page->getId() );
		$a = $save( $base, $doc );
		$this->assertMatchesRegularExpression( '/^v1:[a-f0-9]{64}$/D', $ref );
		$old = $lookup->getRevisionById( $a );
		$this->assertSame( $in . $out, $old->getContent( SlotRecord::MAIN )->getText() );
		$content = $old->getContent( 'layers' );
		$this->assertEquals( $doc, json_decode( $content->serialize(), true ) );
		$this->assertStringNotContainsString( '12 bar', $content->serialize() );
		$this->assertSame( "Welcome Slide\nBefore After\nBefore After", PageDrawingSearchText::extract( $content ) );

		$changed = $doc;
		$changed['surfaces'][0]['layers'][0]['richText'][0]['fieldRef'] = $other;
		$second = $lookup->getRevisionById( $save( $a, $changed ) );
		$diff = new PageDrawingDiff( new PageHistoryAccess( $lookup ) );
		$this->assertSame( [ 'presentation' ], array_column( $diff->changes( $title, $old, $second, $actor ), 'id' ) );
		$this->assertSame( $a, $diff->undoTargets( $title, $old, $second, $actor )[0]['revid'] );
		$newText = $out . str_replace( '12 bar', '137 kilopascals', $in );
		$edit = $this->editPage( $services->getWikiPageFactory()->newFromID( $page->getId() ), $newText );
		$this->assertStatusGood( $edit );
		$new = $edit->getNewRevision();
		$this->assertSame( $second->getContent( 'layers' )->serialize(), $new->getContent( 'layers' )->serialize() );
		$pilot = new PageOwnedPilot( $services, [ $title->getPrefixedDBkey() ] );
		$binding = 'v1:' . $page->getId() . ':presentation';
		foreach ( [ $new->getId() => '137 kilopascals', $a => '12 bar' ] as $id => $pressure ) {
			$inline = $pilot->prepareBoundViewer( $title, $id, $binding, $actor )['surface'];
			$full = $pilot->prepareFullSizeViewer( $title, $id, $binding, $actor )['pages'][0]['surface'];
			$this->assertSame( $inline, $full );
			$this->assertSame( $inline, $pilot->prepareViewer( $title->getPrefixedText(), $id,
				'presentation', $actor )['surface'] );
			$this->assertSame( '12 bar', $inline['layers'][0]['text'] );
			foreach ( [ 1, 2 ] as $index ) {
				$layer = $inline['layers'][$index];
				$this->assertSame( 'Before' . $pressure . 'After', $layer['text'] );
				$this->assertSame( [ 'style' => [ 'fontWeight' => 'bold' ], 'text' => $pressure ],
					$layer['richText'][1] );
			}
			$this->assertStringNotContainsString( 'fieldRef', json_encode( $full ) );
		}
		$this->assertSame( $content->serialize(), $lookup->getRevisionById( $a )->getContent( 'layers' )->serialize() );
		$this->setTemporaryHook( 'MultiContentSave', $pilot->newAdmissionHooks(), true );
		$restored = $pilot->newSurfaceRestore()->restore( $title->getPrefixedText(), $a, 'presentation',
			$new->getId(), $actor, 'Restore field references' );
		$revision = $lookup->getRevisionById( $restored );
		$this->assertSame( $newText, $revision->getContent( SlotRecord::MAIN )->getText() );
		$this->assertSame( $content->serialize(), $revision->getContent( 'layers' )->serialize() );
		$now = $pilot->prepareBoundViewer( $title, $restored, $binding, $actor )['surface'];
		$this->assertSame( '137 kilopascals', $now['layers'][0]['text'] );
	}

	public function testHiddenSourceRevisionIsRecheckedAfterSuccessfulFieldReads(): void {
		$publisher = TestingAdmissionRegistration::install( $this )['publisher'];
		$services = $this->getServiceContainer();
		$lookup = $services->getRevisionLookup();
		$actor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $actor, [ 'read', 'edit', 'editlayers' ] );
		$page = $this->getExistingTestPage();
		$title = $page->getTitle();
		$base = $this->editPage( $page, '{{Panel|Pressure=12 bar}}' )->getNewRevision()->getId();
		$fields = new PageFieldDiscovery( $lookup, $services->getParserFactory() );
		$catalog = $fields->discover( $title, $page->getId(), $base, $actor )->forEditor();
		$ref = $catalog['sources'][1]['fields'][0]['ref'];
		$a = $publisher->publish( $title, $actor, $base, json_encode( $this->snapshot( $ref ) ), 'Add fields' );
		$b = $this->editPage( $services->getWikiPageFactory()->newFromID( $page->getId() ),
			'{{Panel|Pressure=137 kilopascals}}' )->getNewRevision()->getId();
		$pilot = new PageOwnedPilot( $services, [ $title->getPrefixedDBkey() ] );
		$binding = 'v1:' . $page->getId() . ':presentation';
		$owner = $title->getPrefixedText();
		$diff = new PageDrawingDiff( new PageHistoryAccess( $lookup ) );
		$left = $lookup->getRevisionById( $a );
		$right = $lookup->getRevisionById( $b );
		$history = static fn () => $pilot->prepareViewer( $owner, $a, 'presentation', $actor );
		$full = static fn () => $pilot->prepareFullSizeViewer( $title, $a, $binding, $actor );
		$compare = static fn () => $diff->changes( $title, $left, $right, $actor );
		$inline = static fn ( int $id ) => $pilot->prepareBoundViewers( $title, $id, [ $binding ], $actor, true );
		$this->assertSame( [], $compare() );
		$this->assertSame( '12 bar', $history()['surface']['layers'][0]['text'] );
		$this->assertSame( '12 bar', $full()['pages'][0]['surface']['layers'][0]['text'] );
		$this->assertSame( '12 bar', $inline( $a )[$binding]['surface']['layers'][0]['text'] );

		// Simulate visibility changes only in PHPUnit's test tables. Reuse the original readers.
		$visibility = function ( int $flags ) use ( $a ): void {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => $flags ] )
				->where( [ 'rev_id' => $a ] )->caller( __METHOD__ )->execute();
		};
		try {
			foreach ( [ RevisionRecord::DELETED_TEXT, RevisionRecord::DELETED_TEXT | RevisionRecord::DELETED_RESTRICTED ]
				as $flags
			) {
				$visibility( $flags );
				$this->assertNull( $fields->discover( $title, $page->getId(), $a, $actor ) );
				$this->assertSame( [], $inline( $a ) );
				foreach ( [ $history, $full, $compare ] as $read ) {
					try {
						$read();
						$this->fail( 'A hidden source revision remained available' );
					} catch ( \DomainException $e ) {
						$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
					}
				}
				$this->assertSame( '137 kilopascals', $inline( $b )[$binding]['surface']['layers'][0]['text'] );
			}
		} finally {
			$visibility( 0 );
		}
		$this->assertSame( '12 bar', $history()['surface']['layers'][0]['text'] );
		$this->assertSame( '12 bar', $inline( $a )[$binding]['surface']['layers'][0]['text'] );
	}

	public function testViewerIsLazyAndNeverReturnsAStaleOrUnresolvedValue(): void {
		$services = $this->getServiceContainer();
		$actor = $this->getTestUser()->getUser();
		$page = $this->getExistingTestPage();
		$id = $this->editPage( $page, '{{Panel|Pressure=|Zero=0}}' )->getNewRevision()->getId();
		$fields = new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
		$catalog = $fields->discover( $page->getTitle(), $page->getId(), $id, $actor );
		$refs = array_column( $catalog->forEditor()['sources'][1]['fields'], 'ref', 'name' );
		$entries = [ [ 'surface' => [ 'layers' => [ [ 'text' => '{{pressure}}' ] ] ] ] ];
		$count = 0;
		$discover = static function () use ( &$count, $catalog ) {
			$count++;
			return $catalog;
		};
		$this->assertSame( $entries, PageFieldText::forViewer( $entries, $discover ) );
		$this->assertSame( 0, $count );
		foreach ( [ $refs['Pressure'], $refs['Zero'], 'v1:' . str_repeat( '0', 64 ), 'bad' ] as $ref ) {
			$entries[] = [ 'surface' => $this->snapshot( $ref )['surfaces'][0] ];
		}
		$entries[2]['surface']['layers'][1]['type'] = 'text';
		$copy = $entries;
		$read = PageFieldText::forViewer( $entries, $discover );
		$this->assertSame( 1, $count );
		$this->assertSame( $copy, $entries );
		$this->assertSame( '', $read[1]['surface']['layers'][0]['text'] );
		$this->assertTrue( $read[2]['surface']['layers'][1]['pageFieldText'] );
		$this->assertSame( 'bold', $read[2]['surface']['layers'][1]['richText'][1]['style']['fontWeight'] );
		$this->assertSame( 'Before0After', $read[2]['surface']['layers'][1]['text'] );
		$this->assertSame( '—', $read[3]['surface']['layers'][0]['text'] );
		$this->assertSame( '—', $read[4]['surface']['layers'][0]['text'] );
		$denied = PageFieldText::forViewer( $entries, static fn () => null );
		$this->assertSame( 'Before—After', $denied[2]['surface']['layers'][1]['text'] );
		$this->assertStringNotContainsString( 'fieldRef', json_encode( $denied ) );
	}

	public function testRejectSubstitutionInvalidRefsAndUnownedFields(): void {
		$ref = 'v1:' . str_repeat( 'a', 64 );
		$good = $this->snapshot( $ref );
		$schema = new DocumentSchema();
		$this->assertEquals( $good, json_decode( $schema->canonicalize( json_encode( $good ) ), true ) );
		$layer = $good['surfaces'][0]['layers'][0];
		$this->assertFalse( ( new ServerSideLayerValidator() )->validateLayer( $layer )->isValid() );
		$invalid = [];
		foreach ( [ null, [], 'bad', $ref . "\n", strtoupper( $ref ), substr( $ref, 3 ) ] as $bad ) {
			$copy = $layer;
			$copy['richText'][0]['fieldRef'] = $bad;
			$invalid[] = $copy;
		}
		$copy = $layer;
		$copy['richText'][0]['text'] = '12 bar';
		$copy['text'] = '12 bar';
		$invalid[] = $copy;
		$invalid[] = [ 'text' => '12 bar' ] + $layer;
		$invalid[] = [ 'type' => 'rectangle' ] + $layer;
		foreach ( $invalid as $badLayer ) {
			$good['surfaces'][0]['layers'][0] = $badLayer;
			try {
				$schema->canonicalize( json_encode( $good ) );
				$this->fail( 'Expected a rejected field run' );
			} catch ( \InvalidArgumentException $e ) {
				$this->assertNotSame( '', $e->getMessage() );
			}
		}
	}
}
