<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/../../../maintenance/migrateLayersToPageHistory.php';

/**
 * @covers \MediaWiki\Extension\Layers\Migration\PageCopyMigration
 * @group Database
 */
class FileNamespaceCheckTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		// These cases exercise the pre-migration dependency check even when a
		// previous case used the migrated parser option in the same PHP process.
		MigrationState::clear( $this->getDb() );
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	private function check( string $text, array $shown ): array {
		$title = $this->getExistingTestPage()->getTitle();
		$this->assertStatusGood( $this->editPage( $title, $text, '', NS_MAIN, $this->actor ) );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] );
		$files = $pilot->newPageCopyMigration( true )->blockedFileSources(
			$title->getArticleID(), $shown, $this->actor
		);
		return array_map( static fn ( $file ) => $file->getDBkey(), $files );
	}

	public function testOnlyCurrentSharedSetsOnExcludedFilesBlock(): void {
		$file = $this->upload( 'Station_diagram.png' );
		$name = $file->getName();
		$this->saveSet( $file, 'Earlier', 1, 'Archived', 1, str_repeat( 'a', 31 ) );
		$this->saveSet( $file, '001', 1, 'First' );
		$this->saveSet( $file, '001', 2, 'Second' );
		$this->assertSame( [], $this->check( "[[File:$name]]", [] ) );
		$this->assertSame( [], $this->check( 'Slide', [ [ ShownLayerSets::SLIDE, $name, '' ] ] ) );
		$this->assertSame( [], $this->check( 'No matching set', [
			[ 'file', $name, 'Earlier' ], [ 'file', $name, 'Missing' ], [ 'file', 'Unused.png', '' ]
		] ) );
		$this->assertSame( [ $name ], $this->check( 'Latest', [ [ 'file', $name, '' ] ] ) );
		$this->assertSame( [ $name ], $this->check( 'Two uses', [
			[ 'file', $name, '001' ], [ 'file', $name, '' ]
		] ) );
		$files = $this->pilot->newFilePageMigration();
		$this->assertNotNull( $files->commit( $files->plan( $name, $this->actor ), $this->actor ) );
		$this->assertSame( [], $this->check( 'Existing owner', [ [ 'file', $name, '001' ] ] ) );
	}

	public function testPdfPagesAndRepeatedUsesAreCheckedBeforeSwitch(): void {
		$file = $this->upload( 'Station_manual.pdf', 'test-multipage.pdf' );
		$name = $file->getName();
		$this->saveSet( $file, 'Notes', 1, 'Second page', 2 );
		// Older page properties omit the page number, even for an explicit page=2.
		$shown = [ [ 'file', $name, 'Notes' ] ];
		$first = "[[File:$name|page=1|layerset=Notes]]";
		$second = "[[File:$name|page=2|layerset=Notes]]";
		$this->assertSame( [], $this->check( $first, $shown ) );
		$this->assertSame( [ $name ], $this->check( $second, $shown ) );
		$this->assertSame( [ $name ], $this->check( $first . $second . $second, $shown ) );
		$this->assertSame( [ $name ], $this->check( 'Indirect', [ [ 'file', $name, 'Notes', 2 ] ] ) );
		$this->assertSame( [], $this->check( 'Indirect', [ [ 'file', $name, 'Notes', 3 ] ] ) );
	}

	/** A fresh native link refresh can omit Layers metadata for a generated occurrence. */
	public function testFullMigrationRefusesUnindexedExcludedConsumer(): void {
		$namespaces = [ NS_MAIN, NS_FILE, NS_TEMPLATE ];
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', $namespaces );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [], $namespaces );
		$this->setService( 'LayersPageOwnedPilot', $pilot );
		$db = $this->getDb();
		$file = $this->upload( 'Excluded_consumer.png' );
		$this->saveSet( $file, 'Steps', 1, 'Shared inspection instruction' );
		$template = Title::makeTitle( NS_TEMPLATE, 'Unindexed_consumer_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage( $template,
			'<includeonly>[[File:Excluded_consumer.png|40px|layerset={{{1|Steps}}}]]</includeonly>',
			'', NS_MAIN, $this->actor ) );
		$title = Title::makeTitle( NS_PROJECT, 'Unindexed_consumer_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage(
			$title, '{{' . $template->getText() . '}}', '', NS_MAIN, $this->actor
		) );
		$unrelated = Title::makeTitle( NS_PROJECT, 'Unrelated_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage( $unrelated,
			'{{PAGENAME}} Ordinary instructions', '', NS_MAIN, $this->actor ) );
		$plain = Title::makeTitle( NS_PROJECT, 'Plain_gallery_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage( $plain,
			"<gallery>\nExcluded_consumer.png|Plain thumbnail\n</gallery>", '', NS_MAIN, $this->actor ) );
		$this->runDeferredUpdates();
		$key = [ 'pp_page' => $title->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ];
		// Model missing search metadata while the actual authored use and shared data remain.
		$db->newDeleteQueryBuilder()->deleteFrom( 'page_props' )->where( $key )->caller( __METHOD__ )->execute();
		$base = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $file->getTitle() )->getId();
		$script = new class extends \MigrateLayersToPageHistory {
			public string $log = '';

			protected function output( $out, $channel = null ) {
				$this->log .= $out;
			}

			protected function fatalError( $msg, $exitCode = 1 ) {
				throw new \RuntimeException( $msg, $exitCode );
			}
		};
		$script->setDB( $db );
		$script->setOption( 'user', $this->actor->getName() );
		$script->setOption( 'commit', true );
		try {
			$script->execute();
			$this->fail( 'A full migration must stop for a shared set in an excluded owner namespace.' );
		} catch ( \RuntimeException $error ) {
			$this->assertGreaterThan( 0, $error->getCode() );
			$this->assertStringStartsWith( 'Migration cannot finish.', $error->getMessage() );
		}
		$this->assertStringContainsString( $title->getPrefixedText() . ' shows shared layers', $script->log );
		$this->assertStringNotContainsString( $unrelated->getPrefixedText() . ' shows shared layers', $script->log );
		$this->assertStringNotContainsString( $plain->getPrefixedText() . ' shows shared layers', $script->log );
		$this->assertStringNotContainsString( 'Step 1:', $script->log );
		$this->assertFalse( MigrationState::isComplete( $db ) );
		$this->assertSame( $base,
			$this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $file->getTitle() )->getId() );
	}

	public function testFullMigrationPlansUnindexedIndividuallyEnrolledOwner(): void {
		$namespaces = [ NS_MAIN, NS_FILE ];
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', $namespaces );
		$title = Title::makeTitle( NS_PROJECT, 'Enrolled_owner_' . wfRandomString() );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [ $title->getPrefixedDBkey() ], $namespaces );
		$this->setService( 'LayersPageOwnedPilot', $pilot );
		$file = $this->upload( 'Enrolled_source.png' );
		$this->saveSet( $file, 'Steps', 1, 'Original shared layer' );
		$this->assertStatusGood( $this->editPage( $title,
			'[[File:Enrolled_source.png|layerset=Steps]]', '', NS_MAIN, $this->actor ) );
		$this->runDeferredUpdates();
		$db = $this->getDb();
		$key = [ 'pp_page' => $title->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ];
		$db->newDeleteQueryBuilder()->deleteFrom( 'page_props' )->where( $key )->caller( __METHOD__ )->execute();
		$base = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $title )->getId();
		$script = new class extends \MigrateLayersToPageHistory {
			public string $log = '';

			protected function output( $out, $channel = null ) {
				$this->log .= $out;
			}

			protected function fatalError( $msg, $exitCode = 1 ) {
				throw new \RuntimeException( $msg, $exitCode );
			}
		};
		$script->setDB( $db );
		$this->assertTrue( $script->execute() );
		$this->assertStringContainsString( $title->getPrefixedText() . ': copy "Steps" from File:Enrolled source.png',
			$script->log );
		$this->assertStringNotContainsString( 'Migration cannot finish.', $script->log );
		$this->assertFalse( MigrationState::isComplete( $db ) );
		$this->assertSame( $base,
			$this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $title )->getId() );
	}

	public function testFullCommitChecksBeforeWritingAndBeforeSwitching(): void {
		$this->overrideConfigValue( 'LayersPageDrawingNamespaces', [ NS_MAIN ] );
		$pilot = new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] );
		$this->setService( 'LayersPageOwnedPilot', $pilot );
		$db = $this->getDb();
		MigrationState::clear( $db );
		$file = $this->upload( 'Dependency.png' );
		$this->saveSet( $file, 'Steps', 1, 'Check the gauge' );
		$title = $this->getExistingTestPage()->getTitle();
		$this->assertStatusGood( $this->editPage(
			$title, '[[File:Dependency.png|layerset=Steps]]', '', NS_MAIN, $this->actor
		) );
		$key = [ 'pp_page' => $title->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ];
		$caller = __METHOD__;
		$record = static function () use ( $db, $key, $caller ) {
			$db->newInsertQueryBuilder()->insertInto( 'page_props' )->row(
				$key + [ 'pp_value' => '[["file","Dependency.png","Steps"]]' ]
			)->caller( $caller )->execute();
		};
		foreach ( [ false, true ] as $late ) {
			$db->newDeleteQueryBuilder()->deleteFrom( 'page_props' )->where( $key )->caller( __METHOD__ )->execute();
			$script = new class extends \MigrateLayersToPageHistory {
				public string $log = '';
				public ?\Closure $onLastStep = null;

				protected function output( $out, $channel = null ) {
					$this->log .= $out;
					if ( $this->onLastStep && str_starts_with( $out, 'Step 3:' ) ) {
						( $this->onLastStep )();
					}
				}

				protected function fatalError( $msg, $exitCode = 1 ) {
					throw new \RuntimeException( $msg, $exitCode );
				}
			};
			if ( $late ) {
				// With a direct reference, preflight now catches the dependency even without
				// the property. Introduce a genuinely new use at the last step instead.
				$this->assertStatusGood( $this->editPage( $title, 'No layers yet', '', NS_MAIN, $this->actor ) );
				$script->onLastStep = function () use ( $title, $record, $key, $db, $caller ) {
					$this->assertStatusGood( $this->editPage(
						$title, '[[File:Dependency.png|layerset=Steps]]', '', NS_MAIN, $this->actor
					) );
					$db->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
						->where( $key )->caller( $caller )->execute();
					$record();
				};
			} else {
				$record();
			}
			$script->setDB( $db );
			$script->setOption( 'user', $this->actor->getName() );
			$script->setOption( 'commit', true );
			try {
				$script->execute();
				$this->fail( 'Full migration must stop on a required excluded File page' );
			} catch ( \RuntimeException $e ) {
				$this->assertGreaterThan( 0, $e->getCode() );
				$this->assertStringStartsWith( 'Migration cannot finish.', $e->getMessage() );
			}
			$this->assertSame( $late, str_contains( $script->log, 'Step 1:' ) );
			$this->assertStringContainsString(
				$title->getPrefixedText() . ' needs shared layers from File:Dependency.png.', $script->log
			);
			$this->assertFalse( MigrationState::isComplete( $db ) );
		}
	}
}
