<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Migration\FilePageMigration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/../../../maintenance/migrateLayersToPageHistory.php';

/**
 * @covers \MediaWiki\Extension\Layers\Migration\PageCopyMigration
 * @group Database
 */
class PlainGalleryMigrationTest extends \MediaWikiIntegrationTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
	}

	private function owner( string $text ): Title {
		$title = $this->getNonexistingTestPage()->getTitle();
		$this->assertStatusGood( $this->editPage( $title, $text, '', NS_MAIN, $this->actor ) );
		$this->runDeferredUpdates();
		return $title;
	}

	private function migrateFile( LocalFile $file ): void {
		$step = $this->pilot->newFilePageMigration();
		$this->assertNotNull( $step->commit( $step->plan( $file->getName(), $this->actor ), $this->actor ) );
	}

	private function checkCopies( Title $title, array $expected ): void {
		$step = $this->pilot->newPageCopyMigration( true );
		$plan = $step->plan( $title->getArticleID(), $this->actor );
		$this->assertNull( $plan['problem'] );
		$this->assertSame( [], $plan['notMoved'] );
		$this->assertNull( $plan['main'] );
		$this->assertEqualsCanonicalizing( $expected, array_column( $plan['copies'], 'legacyId' ) );
		if ( !$expected ) {
			$this->assertNull( $plan['document'] );
			$this->assertNull( $step->commit( $plan, $this->actor ) );
		}
	}

	public function testHiddenLatestIsNotAnOwnerCopy(): void {
		foreach ( [ 'Default', 'Labels' ] as $set ) {
			$file = $this->upload( 'Plain_' . wfRandomString() . '.png' );
			$key = $file->getName();
			$this->saveSet( $file, $set, 1, 'Hidden label' );
			$this->migrateFile( $file );
			$title = $this->owner( "<gallery>\nFile:$key|Plain\n</gallery>" );
			$value = $this->getDb()->newSelectQueryBuilder()->select( 'pp_value' )->from( 'page_props' )
				->where( [ 'pp_page' => $title->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
				->caller( __METHOD__ )->fetchField();
			// The legacy search property does not distinguish an omitted selector from explicit on.
			$this->assertSame( [ [ 'file', $key, '' ] ], ShownLayerSets::decode( $value ) );
			$this->checkCopies( $title, [] );
			$this->checkCopies( $this->owner( "<gallery>\nFile:$key|layerset=|Empty\n</gallery>" ), [] );
			$this->checkCopies( $this->owner( "[[File:$key|120px|Plain]]" ), [] );
		}
	}

	public function testFileExclusionDistinguishesPlainFromExplicitOn(): void {
		$file = $this->upload( 'Excluded_' . wfRandomString() . '.png' );
		$key = $file->getName();
		$this->saveSet( $file, 'Default', 1, 'Selected note' );
		$plain = $this->owner( "<gallery>\nFile:$key|Plain\n</gallery>" );
		$explicit = $this->owner( "<gallery>\nFile:$key|layerset=on|Explicit\n</gallery>" );
		$step = ( new PageOwnedPilot( $this->getServiceContainer(), [], [ NS_MAIN ] ) )
			->newPageCopyMigration( true );
		$hints = [ [ 'file', $key, '' ] ];
		$this->assertSame( [], $step->blockedFileSources( $plain->getArticleID(), $hints, $this->actor ) );
		$this->assertCount( 1, $step->blockedFileSources( $explicit->getArticleID(), $hints, $this->actor ) );
	}

	public function testExplicitRequestsAndHintsKeepTheirIdentity(): void {
		$file = $this->upload( 'Named_' . wfRandomString() . '.png' );
		$key = $file->getName();
		$labels = $this->saveSet( $file, 'Labels', 1, 'Chosen label' );
		$default = $this->saveSet( $file, 'Default', 1, 'Latest label' );
		$this->migrateFile( $file );
		$plain = "<gallery>\nFile:$key|Card\n</gallery>";
		$this->checkCopies( $this->owner( "{{#layers_hint:$key|Labels}}$plain" ), [ $labels ] );
		$this->checkCopies( $this->owner( "<gallery>\nFile:$key|layerset=on|Current\n</gallery>" ), [ $default ] );
		$this->checkCopies( $this->owner( "<gallery>\nFile:$key|layerset=off|Off\n</gallery>" ), [] );
		$both = "<gallery>\nFile:$key|layerset=Labels|First\nFile:$key|layerset=Default|Second\n</gallery>";
		// The post-migration fallback only resolves a sole name. Two sets leave the plain card plain.
		foreach ( [ $plain . $both, $both . $plain ] as $text ) {
			$this->checkCopies( $this->owner( $text ), [ $labels, $default ] );
		}
	}

	public function testUnrelatedEmbedActivatesTheActualLatestSetInEitherOrder(): void {
		$file = $this->upload( 'Active_' . wfRandomString() . '.png' );
		$this->saveSet( $file, 'Default', 1, 'Previous label' );
		$labels = $this->saveSet( $file, 'Labels', 1, 'Displayed label' );
		$this->migrateFile( $file );
		$trigger = $this->upload( 'Trigger_' . wfRandomString() . '.png' );
		$other = $this->saveSet( $trigger, 'Activate', 1, 'Independent label' );
		$this->migrateFile( $trigger );
		$direct = "[[File:{$trigger->getName()}|120px|layerset=Activate]]";
		$plain = "<gallery>\nFile:{$file->getName()}|Visible\n</gallery>";
		foreach ( [ $direct . $plain, $plain . $direct ] as $text ) {
			$this->checkCopies( $this->owner( $text ), [ $other, $labels ] );
		}
		$explicit = $this->owner( "<gallery>\nFile:{$file->getName()}|layerset=on|Explicit\n</gallery>" );
		$plan = $this->pilot->newPageCopyMigration( true )->plan( $explicit->getArticleID(), $this->actor );
		$this->assertContains( 'template-latest-set', array_column( $plan['notMoved'], 'reason' ) );
	}

	public function testTemplatedPdfUsesTheRequestedPageOnlyWhenActivated(): void {
		$file = $this->upload( 'Book_' . wfRandomString() . '.pdf', 'test-multipage.pdf' );
		$key = $file->getName();
		$second = $this->saveSet( $file, 'Steps', 1, 'Isolate the source', 2 );
		$this->migrateFile( $file );
		$template = Title::makeTitle( NS_TEMPLATE, 'Cards_' . wfRandomString() );
		$gallery = "<gallery>\nFile:$key|page=2|Second\nFile:$key|page=2|Again\n</gallery>";
		$this->assertStatusGood( $this->editPage(
			$template, "<includeonly>$gallery</includeonly>", '', NS_MAIN, $this->actor
		) );
		$call = '{{' . $template->getText() . '}}';
		$this->checkCopies( $this->owner( $call ), [] );
		$trigger = $this->upload( 'Trigger_' . wfRandomString() . '.png' );
		$other = $this->saveSet( $trigger, 'Activate', 1, 'Independent label' );
		$this->migrateFile( $trigger );
		$text = $call . "[[File:{$trigger->getName()}|120px|layerset=Activate]]";
		$title = $this->owner( $text );
		$id = $title->getArticleID();
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'page_props' )
			->where( [ 'pp_page' => $id, 'pp_propname' => ShownLayerSets::PROPERTY ] )->caller( __METHOD__ )->execute();
		$this->checkCopies( $title, [ $other, $second ] );
		$step = $this->pilot->newPageCopyMigration( true );
		$revision = $step->commit( $step->plan( $id, $this->actor ), $this->actor );
		$options = ParserOptions::newFromAnon();
		$options->setOption( MigrationState::PARSER_OPTION, true );
		$html = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$text, $title, $options, true, true, $revision )->getRawText();
		$binding = 'data-layers-binding="v1:' . $id . ':' . FilePageMigration::surfaceId( $second, $id ) . '"';
		$this->assertSame( 2, substr_count( $html, $binding ) );
		// Copying the only PDF set would also activate a separate, previously blank cover.
		$mixed = $this->owner( $text . "<gallery>\nFile:$key|page=1|Blank\n</gallery>" );
		$this->assertSame( 'incomplete-discovery', $step->plan( $mixed->getArticleID(), $this->actor )['problem'] );
	}

	public function testSingleNamedCopyCannotActivateAPlainCardAtEitherCheck(): void {
		$file = $this->upload( 'Mixed_' . wfRandomString() . '.png' );
		$key = $file->getName();
		$this->saveSet( $file, 'Default', 1, 'Selected label' );
		$named = "<gallery>\nFile:$key|layerset=Default|Selected\n</gallery>";
		$mixed = "<gallery>\nFile:$key|Plain\n</gallery>" . $named;
		$title = $this->owner( $mixed );
		// A second page outside owner scope must not block the migration just for its hidden card.
		$talk = Title::makeTitle( NS_TALK, 'Plain_' . wfRandomString() );
		$this->assertStatusGood( $this->editPage(
			$talk, "<gallery>\nFile:$key|Plain\n</gallery>", '', NS_TALK, $this->actor
		) );
		$this->runDeferredUpdates();
		$db = $this->getDb();
		$value = $db->newSelectQueryBuilder()->select( 'pp_value' )->from( 'page_props' )
			->where( [ 'pp_page' => $talk->getArticleID(), 'pp_propname' => ShownLayerSets::PROPERTY ] )
			->caller( __METHOD__ )->fetchField();
		$this->assertSame( [ [ 'file', $key, '' ] ], ShownLayerSets::decode( $value ) );
		$ids = [ $title->getArticleID(), $file->getTitle()->getArticleID() ];
		$heads = static fn () => $db->newSelectQueryBuilder()->select( 'page_latest' )->from( 'page' )
			->where( [ 'page_id' => $ids ] )->orderBy( 'page_id' )->caller( __METHOD__ )->fetchFieldValues();
		$before = $heads();
		foreach ( [ false, true ] as $late ) {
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
				$this->assertStatusGood( $this->editPage( $title, $named, '', NS_MAIN, $this->actor ) );
				$script->onLastStep = function () use ( $title, $mixed ) {
					$this->assertStatusGood( $this->editPage( $title, $mixed, '', NS_MAIN, $this->actor ) );
				};
			}
			$script->setDB( $db );
			$script->setOption( 'user', $this->actor->getName() );
			$script->setOption( 'commit', true );
			try {
				$script->execute();
				$this->fail( 'A single owner copy would expose the plain card' );
			} catch ( \RuntimeException $e ) {
				$this->assertGreaterThan( 0, $e->getCode(), $e->getMessage() );
				$this->assertStringStartsWith( 'Migration cannot finish.', $e->getMessage() );
			}
			$this->assertSame( $late, str_contains( $script->log, 'Step 1:' ) );
			$this->assertStringNotContainsString(
				$talk->getPrefixedText() . ' shows shared layers', $script->log
			);
			$this->assertStringContainsString(
				$title->getPrefixedText() . ' cannot be migrated safely.', $script->log
			);
			$this->assertFalse( MigrationState::isComplete( $db ) );
			if ( !$late ) {
				$this->assertSame( $before, $heads() );
			}
		}
	}
}
