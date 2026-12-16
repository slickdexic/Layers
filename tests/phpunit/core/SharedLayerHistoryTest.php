<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\LayersConstants;
use MediaWiki\Extension\Layers\Migration\FilePageMigration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\SpecialPages\SpecialSharedLayerHistory;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Permissions\Authority;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;
use RequestContext;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * HIST-2/4/8, DATA-1, SEC-2. Recover the original saves from real migration revisions.
 * @covers \MediaWiki\Extension\Layers\Migration\SharedLayerHistory
 * @group Database
 */
class SharedLayerHistoryTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		// The fixture also uses the row ID as HHMMSS. Keep all saves in the same valid minute.
		$this->nextId = 1100;
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	private function latest( Title $title ): RevisionRecord {
		return $this->getServiceContainer()->getRevisionLookup()
			->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST );
	}

	private function copyToPage( string $text ): Title {
		$title = $this->getNonexistingTestPage()->getTitle();
		$this->assertStatusGood( $this->editPage( $title, $text, '', NS_MAIN, $this->actor ) );
		$before = $this->latest( $title )->getId();
		$migration = $this->pilot->newPageCopyMigration( true );
		$plan = $migration->plan( $title->getArticleID(), $this->actor );
		$this->assertNull( $plan['problem'] );
		$id = $migration->commit( $plan, $this->actor );
		$this->runDeferredUpdates();
		$this->assertNotNull( $id );
		$current = $this->latest( $title );
		$this->assertSame( [ $before, $id ], [ $current->getParentId(), $current->getId() ] );
		return $title;
	}

	private function migrateFile( string $name ): void {
		$migration = $this->pilot->newFilePageMigration();
		$this->assertNotNull( $migration->commit( $migration->plan( $name, $this->actor ), $this->actor ) );
		$this->runDeferredUpdates();
	}

	private function fixture(): array {
		$name = 'History-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$first = $this->saveSet( $file, '001', 1, '{{pressure}}' );
		$second = $this->saveSet( $file, '001', 2, 'Second' );
		$final = $this->saveSet( $file, '001', 3, 'Third' );
		$other = $this->upload( 'Unrelated-' . wfRandomString( 8 ) . '.png' );
		$foreign = $this->saveSet( $other, '001', 1, 'Other file' );
		$slide = $this->saveSlide( 'Panel', 'default', 'Old slide' );
		$newSlide = $this->insertRow( LayersConstants::SLIDE_PREFIX . 'Panel', LayersConstants::TYPE_SLIDE,
			'application', 'x-layers-slide', 'default', 2, 1, [
				'layers' => [ [ 'id' => 'title', 'type' => 'text', 'x' => 40, 'y' => 60, 'text' => 'New slide' ] ],
				'isSlide' => true, 'canvasWidth' => 800, 'canvasHeight' => 600, 'backgroundColor' => '#ffffff'
			] );
		$this->migrateFile( $name );
		$text = "Keep page text\n[[File:$name|layerset=001]]\n{{#Slide:Panel}}";
		$owner = $this->copyToPage( $text );
		$sibling = $this->copyToPage( $text );
		$revision = $this->latest( $owner )->getId();
		MigrationState::markComplete( $this->getDb() );
		return [
			'file' => $file, 'first' => $first, 'second' => $second, 'final' => $final,
			'foreign' => $foreign, 'slide' => $slide, 'newSlide' => $newSlide,
			'owner' => $owner, 'sibling' => $sibling, 'revision' => $revision
		];
	}

	private function legacyRows(): array {
		return iterator_to_array( $this->getDb()->newSelectQueryBuilder()
			->select( '*' )->from( 'layer_sets' )->orderBy( 'ls_id' )->caller( __METHOD__ )->fetchResultSet() );
	}

	private function unavailable( callable $action ): void {
		try {
			$action();
			$this->fail( 'An unrelated or unreadable save was returned' );
		} catch ( \DomainException ) {
			return;
		}
	}

	private function refused( callable $action ): void {
		try {
			$action();
			$this->fail( 'Unexpected publication' );
		} catch ( PublicationException ) {
			return;
		}
	}

	public function testHistoryIsBoundToMigrationAndNotToNameAlone(): void {
		$f = $this->fixture();
		$history = $this->pilot->newSharedHistory();
		// This row even has a timestamp before migration. The copied final row sets the boundary.
		$late = $this->saveSet( $f['file'], '001', 4, 'Later save' );
		$rows = $this->legacyRows();
		foreach ( [ $f['owner'], $f['sibling'] ] as $title ) {
			$revision = $this->latest( $title );
			$id = $revision->getId();
			$groups = array_column( $history->groups( $title, $id, $this->actor ), 'versions', 'label' );
			$this->assertCount( 2, $groups );
			$this->assertSame( [ $f['final'], $f['second'], $f['first'] ], array_column( $groups['001'], 'id' ) );
			$this->assertSame( [ $f['newSlide'], $f['slide'] ], array_column( $groups['Panel'], 'id' ) );
			$image = $history->view( $title, $id, $f['first'], $this->actor )['surface'];
			$this->assertSame( '{{pressure}}', $image['layers'][0]['text'] );
			$this->assertSame( $f['file']->getSha1(), $image['source']['sha1'] );
			$this->assertSame( 'Old slide',
				$history->view( $title, $id, $f['slide'], $this->actor )['surface']['layers'][0]['text'] );
			foreach ( [ $f['foreign'], $late ] as $rejected ) {
				$this->unavailable( fn () => $history->view( $title, $id, $rejected, $this->actor ) );
			}
			$this->unavailable( fn () => $history->view(
				$title, $revision->getParentId(), $f['first'], $this->actor ) );
			$this->assertSame( $id, $this->latest( $title )->getId() );
		}
		$this->unavailable( fn () => $history->view( $f['sibling'], $f['revision'], $f['first'], $this->actor ) );
		MigrationState::clear( $this->getDb() );
		$this->unavailable( fn () => $history->view( $f['owner'], $f['revision'], $f['first'], $this->actor ) );
		$this->assertEquals( $rows, $this->legacyRows() );
	}

	/** @dataProvider provideSets */
	public function testRestoreChangesJustOneOwnerAndOneSet( string $key, string $anchor, string $expected ): void {
		$f = $this->fixture();
		$title = $f['owner'];
		$before = $this->latest( $title );
		$base = $before->getId();
		$rows = $this->legacyRows();
		$fileRevision = $this->latest( $f['file']->getTitle() )->getId();
		$sibling = $this->latest( $f['sibling'] )->getId();
		$history = $this->pilot->newSharedHistory();
		$editor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers' ] );
		$groups = $history->groups( $title, $base, $editor );
		$this->assertEqualsCanonicalizing( [ $f['first'], $f['second'], $f['slide'] ],
			array_keys( $history->offers( $title, $groups, $editor ) ) );
		$offer = $history->prepare( $title, $base, $f[$key], $editor );
		$this->assertSame( $base, $offer['baseRevisionId'] );
		$this->assertSame( $base, $this->latest( $title )->getId(), 'Preview must not save' );
		$save = static fn () => $history->restore( $title, $base, $f[$key], $base, $editor );
		$id = $save();
		$after = $this->latest( $title );
		$this->assertSame( [ $id, $base, $editor->getId() ],
			[ $after->getId(), $after->getParentId(), $after->getUser()->getId() ] );
		$this->assertSame( $before->getContent( 'main' )->serialize(), $after->getContent( 'main' )->serialize() );
		$old = array_column( $this->surfaces( $before ), null, 'id' );
		$new = array_column( $this->surfaces( $after ), null, 'id' );
		$target = FilePageMigration::surfaceId( $f[$anchor], $title->getArticleID() );
		$this->assertSame( $expected, $new[$target]['layers'][0]['text'] );
		unset( $old[$target], $new[$target] );
		$this->assertCount( 1, $old );
		$this->assertSame( $old, $new );
		$targets = $this->pilot->getHistoryUndoTargets( $title, $before, $after, $editor );
		$this->assertCount( 1, $targets );
		$this->assertSame( [ $target, $base, false ],
			[ $targets[0]['id'], $targets[0]['revid'], $targets[0]['first'] ] );
		$this->refused( $save );
		$this->assertNull( $history->prepare( $title, $base, $f[$key], $editor ) );
		$offers = $history->offers( $title, $groups, $editor );
		$this->assertArrayNotHasKey( $f[$key], $offers );
		$this->assertArrayHasKey( $f[$anchor], $offers );
		$this->refused( static fn () => $history->restore( $title, $base, $f[$key], $id, $editor ) );
		$this->assertSame( $id, $this->latest( $title )->getId() );
		$undo = $this->pilot->newSurfaceRestore()->restore( $title->getPrefixedText(), $base, $target, $id,
			$editor, 'Undo shared version restore' );
		$undone = $this->latest( $title );
		$this->assertSame( [ $undo, $id ], [ $undone->getId(), $undone->getParentId() ] );
		$this->assertSame( $this->surfaces( $before ), $this->surfaces( $undone ) );
		$this->assertSame( $fileRevision, $this->latest( $f['file']->getTitle() )->getId() );
		$this->assertSame( $sibling, $this->latest( $f['sibling'] )->getId() );
		$this->assertEquals( $rows, $this->legacyRows() );
	}

	public static function provideSets(): array {
		return [
			'image' => [ 'first', 'final', '{{pressure}}' ],
			'slide' => [ 'slide', 'newSlide', 'Old slide' ]
		];
	}

	private function listing( array $fixture, Authority $reader ): \DOMXPath {
		$context = new RequestContext();
		$context->setAuthority( $reader );
		$context->setTitle( Title::newFromText( 'Special:SharedLayerHistory' ) );
		$context->setRequest( new FauxRequest( [ 'owner' => $fixture['owner']->getPrefixedDBkey(),
			'revid' => (string)$fixture['revision'] ] ) );
		$page = new SpecialSharedLayerHistory( $this->pilot );
		$page->setContext( $context );
		$page->execute( null );
		$doc = new \DOMDocument();
		$doc->loadHTML( $context->getOutput()->getHTML(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$xpath = new \DOMXPath( $doc );
		$this->assertSame( 5, $xpath->query( '//input[@type="checkbox"]' )->length );
		return $xpath;
	}

	public function testReaderCanViewButNeverRestore(): void {
		$f = $this->fixture();
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$history = $this->pilot->newSharedHistory();
		$title = $f['owner'];
		$id = $f['revision'];
		$groups = $history->groups( $title, $id, $reader );
		$this->assertSame( [], $history->offers( $title, $groups, $reader ) );
		$html = $this->listing( $f, $reader );
		$this->assertSame( 0, $html->query( '//a[contains(@href,"restore=")]' )->length );
		$this->assertSame( 5, $html->query( '//a[contains(@href,"view=")]' )->length );
		$this->assertNull( $history->prepare( $title, $id, $f['first'], $reader ) );
		$this->refused( static fn () => $history->restore( $title, $id, $f['first'], $id, $reader ) );
		$this->assertSame( $id, $this->latest( $title )->getId() );
	}

	public function testTiedAndUnknownCreationDatesStayGrouped(): void {
		$f = $this->fixture();
		$history = $this->pilot->newSharedHistory();
		$title = $f['owner'];
		$root = $this->latest( $title )->getParentId();
		$db = $this->getDb();
		$time = $db->newSelectQueryBuilder()->select( 'ls_timestamp' )->from( 'layer_sets' )
			->where( [ 'ls_id' => $f['first'] ] )->caller( __METHOD__ )->fetchField();
		$db->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_timestamp' => $db->timestamp( $time ) ] )
			->where( [ 'rev_id' => $root ] )->caller( __METHOD__ )->execute();
		$this->assertSame( $time, $history->creation( $title ) );
		$listing = $this->listing( $f, $this->actor );
		$this->assertSame( 1, $listing->query( '//details//input[@type="checkbox"]' )->length );
		$this->assertSame( 1, $listing->query( '//details//input[@value="' . $f['first'] . '"]' )->length );
		// Simulate incomplete imported history with no parent-zero revision.
		$db->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_parent_id' => 987654321 ] )
			->where( [ 'rev_id' => $root ] )->caller( __METHOD__ )->execute();
		$this->assertNull( $history->creation( $title ) );
		$listing = $this->listing( $f, $this->actor );
		$this->assertSame( 5, $listing->query( '//details//input[@type="checkbox"]' )->length );
		$this->assertSame( $f['revision'], $this->latest( $title )->getId() );
	}

	public function testAccessAndBaseAreRecheckedAtConfirmation(): void {
		$f = $this->fixture();
		$title = $f['owner'];
		$revision = $f['revision'];
		$history = $this->pilot->newSharedHistory();
		$editor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers' ] );
		$offer = $history->prepare( $title, $revision, $f['first'], $editor );
		$this->assertSame( $revision, $offer['baseRevisionId'] );
		$save = static fn () => $history->restore( $title, $revision, $f['first'], $revision, $editor );
		$this->overrideUserPermissions( $editor, [ 'read', 'edit' ] );
		$this->refused( $save );
		$this->assertNull( $history->prepare( $title, $revision, $f['first'], $editor ) );
		$this->assertSame( $revision, $this->latest( $title )->getId() );
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers' ] );
		$this->assertStatusGood( $this->editPage( $title, 'Intervening main edit', '', NS_MAIN, $this->actor ) );
		$latest = $this->latest( $title )->getId();
		$this->assertNotSame( $revision, $latest );
		// The new revision carries identical surface IDs but has no migration tag.
		$this->unavailable( static fn () => $history->view( $title, $latest, $f['first'], $editor ) );
		$this->assertSame( $latest,
			$history->prepare( $title, $revision, $f['first'], $editor )['baseRevisionId'] );
		$this->refused( $save );
		$this->assertSame( $latest, $this->latest( $title )->getId() );
	}

	public function testHiddenArchivedFileCannotBeViewedOrRestored(): void {
		$f = $this->fixture();
		$file = $f['file'];
		$owner = $f['owner'];
		$base = $f['revision'];
		$history = $this->pilot->newSharedHistory();
		$editor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers' ] );
		$pin = $file->getTimestamp();
		$this->upload( $file->getName(), 'test-image-replacement.png', '20261001000000' );
		$view = static fn () => $history->view( $owner, $base, $f['first'], $editor );
		$this->assertSame( $pin, $view()['surface']['source']['timestamp'] );
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $file->getName(), 'oi_timestamp' => $pin ] )->caller( __METHOD__ )->execute();
		$file->purgeCache();
		$this->unavailable( $view );
		$this->assertSame( [ 'Panel' ], array_column( $history->groups( $owner, $base, $editor ), 'label' ) );
		$this->refused( static fn () => $history->restore( $owner, $base, $f['first'], $base, $editor ) );
		$this->assertSame( $base, $this->latest( $owner )->getId() );
	}

	public function testNamedSlideCanBeTracedDespiteDifferentDisplayLabel(): void {
		$decoy = $this->saveSlide( 'Deck (intro)', 'default', 'Not the copied set' );
		$row = $this->saveSlide( 'Deck', 'intro', 'Named slide text' );
		$other = $this->saveSlide( 'Deck', 'outro', 'Other set' );
		$title = $this->copyToPage( '{{#Slide:Deck|layerset=intro}}{{#Slide:Deck|layerset=outro}}' );
		MigrationState::markComplete( $this->getDb() );
		$history = $this->pilot->newSharedHistory();
		$id = $this->latest( $title )->getId();
		$groups = $history->groups( $title, $id, $this->actor );
		$versions = array_column( $groups, 'versions', 'label' );
		$this->assertCount( 2, $versions );
		$this->assertSame( [ $row ], array_column( $versions['Deck (intro)'], 'id' ) );
		$this->assertSame( [ $other ], array_column( $versions['Deck (outro)'], 'id' ) );
		$this->unavailable( fn () => $history->view( $title, $id, $decoy, $this->actor ) );
		$this->assertSame( 'Named slide text',
			$history->view( $title, $id, $row, $this->actor )['surface']['layers'][0]['text'] );
	}

	/** @dataProvider providePdfHistory */
	public function testPdfRestoreRequiresBothPagesAtSelectedSave( string $mode ): void {
		$name = 'History-' . wfRandomString( 8 ) . '.pdf';
		$pdf = $this->upload( $name, 'test-multipage.pdf' );
		$first = $this->saveSet( $pdf, 'Guide', 1, 'One original', 1 );
		$second = $this->saveSet( $pdf, 'Guide', 1, 'Two original', 2 );
		$anchor = $this->saveSet( $pdf, 'Guide', 2, 'One current', 1 );
		$this->saveSet( $pdf, 'Guide', 2, 'Two current', 2 );
		$this->migrateFile( $name );
		$title = $this->copyToPage( "[[File:$name|page=2|layerset=Guide]]" );
		MigrationState::markComplete( $this->getDb() );
		$history = $this->pilot->newSharedHistory();
		$before = $this->latest( $title );
		$base = $before->getId();
		$this->assertCount( 2, $this->surfaces( $before ) );
		$this->assertNull( $history->prepare( $title, $base, $first, $this->actor ) );
		$this->refused( fn () => $history->restore( $title, $base, $first, $base, $this->actor ) );
		$this->assertSame( $base, $this->latest( $title )->getId() );
		$groups = $history->groups( $title, $base, $this->actor );
		$this->assertCount( 2, $groups );
		$this->assertEqualsCanonicalizing( [ $second, $anchor ],
			array_keys( $history->offers( $title, $groups, $this->actor ) ) );
		if ( $mode !== 'complete' ) {
			$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'layer_sets' )
				->where( [ 'ls_id' => $mode === 'missing' ? $anchor : $first ] )->caller( __METHOD__ )->execute();
			$remaining = $history->groups( $title, $base, $this->actor );
			$this->assertCount( $mode === 'missing' ? 1 : 2, $remaining );
			$this->assertSame( [], $history->offers( $title, $remaining, $this->actor ) );
			$this->assertNull( $history->prepare( $title, $base, $second, $this->actor ) );
			$this->refused( fn () => $history->restore( $title, $base, $second, $base, $this->actor ) );
			$this->assertSame( $base, $this->latest( $title )->getId() );
			return;
		}
		$offer = $history->prepare( $title, $base, $second, $this->actor );
		$this->assertSame( $base, $offer['baseRevisionId'] );
		$rows = $this->legacyRows();
		$id = $history->restore( $title, $base, $second, $base, $this->actor );
		$after = $this->latest( $title );
		$this->assertSame( [ $id, $base ], [ $after->getId(), $after->getParentId() ] );
		$texts = [];
		foreach ( $this->surfaces( $after ) as $member ) {
			$texts[$member['source']['page']] = $member['layers'][0]['text'];
		}
		ksort( $texts );
		$this->assertSame( [ 1 => 'One original', 2 => 'Two original' ], $texts );
		$this->assertEquals( $rows, $this->legacyRows() );
	}

	public static function providePdfHistory(): array {
		return [
			'complete timeline' => [ 'complete' ],
			'page one missing its first save' => [ 'gap' ],
			'page one missing its migrated member' => [ 'missing' ]
		];
	}

	public function testHiddenMigrationRevisionCannotIdentifyASet(): void {
		$f = $this->fixture();
		$history = $this->pilot->newSharedHistory();
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read', 'edit', 'editlayers' ] );
		$title = $f['owner'];
		$id = $f['revision'];
		$view = static fn () => $history->view( $title, $id, $f['first'], $reader );
		$this->assertSame( '{{pressure}}', $view()['surface']['layers'][0]['text'] );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => RevisionRecord::DELETED_TEXT ] )
			->where( [ 'rev_id' => $id ] )->caller( __METHOD__ )->execute();
		$this->unavailable( $view );
		$this->refused( static fn () => $history->restore( $title, $id, $f['first'], $id, $reader ) );
		$this->assertSame( $id, $this->latest( $title )->getId() );
	}
}
