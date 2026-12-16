<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Migration\FilePageMigration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/../../../maintenance/migrateLayersToPageHistory.php';

/**
 * @covers \MediaWiki\Extension\Layers\Migration\PageCopyMigration
 * @group Database
 */
class TemplatePageCopyMigrationTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
	}

	private function rowTemplate( string $body ): string {
		$title = Title::makeTitle( NS_TEMPLATE, 'Station_row_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage(
			$title, "<includeonly>$body</includeonly>", '', NS_MAIN, $this->actor
		) );
		return $title->getText();
	}

	private function owner( string $text ): Title {
		$title = $this->getExistingTestPage()->getTitle();
		$this->assertStatusGood( $this->editPage( $title, $text, '', NS_MAIN, $this->actor ) );
		$this->runDeferredUpdates();
		return $title;
	}

	private function migrateFile( LocalFile $file ): void {
		$step = $this->pilot->newFilePageMigration();
		$this->assertNotNull( $step->commit( $step->plan( $file->getName(), $this->actor ), $this->actor ) );
	}

	private function imageRows( string $template, LocalFile $file, int $count ): array {
		$rows = [];
		for ( $i = 1; $i <= $count; $i++ ) {
			$name = sprintf( 'Cell%02d', $i );
			$this->saveSet( $file, $name, 1, "Instruction $name" );
			$rows[$name] = '{{' . $template . '|' . $file->getName() . '|' . $name . '}}';
		}
		return $rows;
	}

	public function testTemplateCopiesAreIndependentOfTheSearchLimit(): void {
		$template = $this->rowTemplate( '[[File:{{{1}}}|40px|layerset={{{2}}}]]' );
		$file = $this->upload( 'Station_' . wfRandomString() . '.png' );
		$rows = $this->imageRows( $template, $file, 51 );
		$this->migrateFile( $file );
		$migration = $this->pilot->newPageCopyMigration( true );
		foreach ( [ 49, 50, 51 ] as $count ) {
			// Put the last sorted reference first and repeat it. Each set needs exactly one copy.
			$used = array_reverse( array_slice( $rows, 0, $count ) );
			$text = implode( "\n", $used ) . "\n" . reset( $used );
			$title = $this->owner( $text );
			$id = $title->getArticleID();
			$indexed = $this->getDb()->newSelectQueryBuilder()->select( 'pp_value' )->from( 'page_props' )
				->where( [ 'pp_page' => $id, 'pp_propname' => ShownLayerSets::PROPERTY ] )
				->caller( __METHOD__ )->fetchField();
			$this->assertCount( min( 50, $count ), ShownLayerSets::decode( $indexed ) );
			$plan = $migration->plan( $id, $this->actor );
			$this->assertNull( $plan['problem'] );
			$this->assertNull( $plan['main'] );
			$this->assertCount( $count, $plan['copies'] );
			$members = json_decode( $plan['document'], true, 64, JSON_THROW_ON_ERROR )['surfaces'];
			$this->assertEqualsCanonicalizing( array_keys( $used ), array_column( $members, 'label' ) );
			foreach ( $members as $member ) {
				$this->assertSame( 'Instruction ' . $member['label'], $member['layers'][0]['text'] );
			}
		}
	}

	public function testRepeatedTemplatePdfPageTwoWithBlankCover(): void {
		$file = $this->upload( 'Station_' . wfRandomString() . '.pdf', 'test-multipage.pdf' );
		$row = $this->saveSet( $file, '001', 1, 'Close the inlet valve', 2 );
		$this->migrateFile( $file );
		$template = $this->rowTemplate( '[[File:' . $file->getName() . '|page={{{1}}}|120px|layerset=001]]' );
		$second = '{{' . $template . '|2}}';
		$cover = '{{' . $template . '|1}}';
		$blank = $this->owner( $cover );
		$migration = $this->pilot->newPageCopyMigration( true );
		$this->assertSame( [], $migration->plan( $blank->getArticleID(), $this->actor )['copies'] );
		$text = "$second\n$cover\n$second";
		$title = $this->owner( $text );
		$id = $title->getArticleID();
		$plan = $migration->plan( $id, $this->actor );
		$this->assertNull( $plan['problem'] );
		$this->assertSame( [ $row ], array_column( $plan['copies'], 'legacyId' ) );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById(
			$migration->commit( $plan, $this->actor ) );
		$this->assertSame( $text, $revision->getContent( 'main' )->getText() );
		$members = $this->surfaces( $revision );
		$this->assertCount( 1, $members );
		$this->assertSame( FilePageMigration::surfaceId( $row, $id ), $members[0]['id'] );
		$this->assertSame( 'Close the inlet valve', $members[0]['layers'][0]['text'] );
		$this->assertSame( '001', $members[0]['label'] );
		$this->assertSame( [ 'fileTitle' => 'File:' . $file->getName(), 'page' => 2, 'repository' => 'local',
			'sha1' => $file->getSha1(), 'timestamp' => $file->getTimestamp() ], $members[0]['source'] );
		$this->assertSame( [], $migration->plan( $id, $this->actor )['copies'] );
	}

	public function testEmptyCoverAndMissingIndexUseExpandedPageSelectors(): void {
		$file = $this->upload( 'Mixed_' . wfRandomString() . '.pdf', 'test-multipage.pdf' );
		$name = $file->getName();
		$row = $this->saveSet( $file, '001', 1, 'Isolate the supply', 2 );
		$template = $this->rowTemplate( '[[File:' . $name . '|page={{{1}}}|120px|layerset=001]]' );
		$cover = $this->owner( '{{' . $template . '|1}}' );
		$second = '{{' . $template . '|2}}';
		$indirect = $this->owner( $second );
		$mixed = $this->owner( "[[File:$name|page=1|layerset=001]]\n$second" );
		$excluded = ( new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] ) )
			->newPageCopyMigration( true );
		$hint = [ [ 'file', $name, '001' ] ];
		$this->assertSame( [], $excluded->blockedFileSources( $cover->getArticleID(), $hint, $this->actor ) );
		$this->assertCount( 1, $excluded->blockedFileSources( $mixed->getArticleID(), $hint, $this->actor ) );

		$this->migrateFile( $file );
		$migration = $this->pilot->newPageCopyMigration( true );
		foreach ( [ $indirect, $mixed ] as $title ) {
			$id = $title->getArticleID();
			$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
				->where( [ 'pp_page' => $id, 'pp_propname' => ShownLayerSets::PROPERTY ] )
				->caller( __METHOD__ )->execute();
			$plan = $migration->plan( $id, $this->actor );
			$this->assertNull( $plan['problem'] );
			$this->assertSame( [ $row ], array_column( $plan['copies'], 'legacyId' ) );
		}
	}

	public function testTooManyTemplateCopiesStopBeforeFileWrites(): void {
		$template = $this->rowTemplate( '[[File:{{{1}}}|40px|layerset={{{2}}}]]' );
		$first = $this->upload( 'First_' . wfRandomString() . '.png' );
		$second = $this->upload( 'Second_' . wfRandomString() . '.png' );
		// Each file fits independently. The SOP would need 101 members in one owner snapshot.
		$text = implode( "\n", array_merge( array_values( $this->imageRows( $template, $first, 51 ) ),
			array_values( $this->imageRows( $template, $second, 50 ) ) ) );
		$title = $this->owner( $text );
		$db = $this->getDb();
		$ids = [ $title->getArticleID(), $first->getTitle()->getArticleID(), $second->getTitle()->getArticleID() ];
		$heads = static fn () => $db->newSelectQueryBuilder()->select( 'page_latest' )->from( 'page' )
			->where( [ 'page_id' => $ids ] )->orderBy( 'page_id' )->caller( __METHOD__ )->fetchFieldValues();
		$before = $heads();
		$this->assertCount( 3, $before );
		$script = new class extends \MigrateLayersToPageHistory {
			public string $log = '';

			protected function output( $out, $channel = null ) {
				$this->log .= $out;
			}

			protected function fatalError( $msg, $exitCode = 1 ) {
				$this->log .= $msg;
				throw new \RuntimeException( $msg, $exitCode );
			}
		};
		$script->setDB( $db );
		$script->setOption( 'user', $this->actor->getName() );
		$script->setOption( 'commit', true );
		try {
			$script->execute();
			$this->fail( 'A full migration must refuse an incomplete owner' );
		} catch ( \RuntimeException $e ) {
			$this->assertGreaterThan( 0, $e->getCode() );
		}
		$this->assertStringContainsString(
			$title->getPrefixedText() . ' cannot be migrated safely.', $script->log
		);
		$this->assertSame( $before, $heads() );
		$this->assertFalse( MigrationState::isComplete( $db ) );
	}
}
