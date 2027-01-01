<?php

declare( strict_types=1 );
/**
 * Maintenance script: move shared layer sets and slides into page history (charter decision D3).
 *
 * @file
 * @ingroup Maintenance
 * @license GPL-2.0-or-later
 */

// @codeCoverageIgnoreStart
$IP = getenv( 'MW_INSTALL_PATH' );
if ( $IP === false ) {
	$IP = __DIR__ . '/../../..';
}
require_once "$IP/maintenance/Maintenance.php";
// @codeCoverageIgnoreEnd

use MediaWiki\Deferred\DeferredUpdates;
use MediaWiki\Extension\Layers\Migration\FilePageMigration;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Migration\MigrationUndo;
use MediaWiki\Extension\Layers\Migration\PageCopyMigration;
use MediaWiki\Extension\Layers\Migration\SlidePageMigration;
use MediaWiki\Extension\Layers\Revision\PageOwnedScope;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Maintenance\Maintenance;
use MediaWiki\Permissions\Authority;
use MediaWiki\Permissions\UltimateAuthority;
use MediaWiki\User\User;
use Wikimedia\Rdbms\IDBAccessObject;

/**
 * Without --commit nothing is written and every planned change is listed. A rerun continues where an
 * interrupted one stopped, because moved layer sets are recognised by their IDs. layer_sets is only read.
 */
class MigrateLayersToPageHistory extends Maintenance {
	/** System account that makes the edits unless --user names another. */
	private const DEFAULT_USER = 'Layers migration';

	private int $failures = 0;
	/** @var (string|null)[] Documents step 1 would write, by file name, for planning step 2 in a dry run */
	private array $pending = [];
	/** @var true[] Shared slides some page showed, by name, as step 2 found them */
	private array $shownSlides = [];

	public function __construct() {
		parent::__construct();
		$this->addDescription( 'Move shared Layers sets and slides into page history. Lists the changes ' .
			'without making them unless --commit is given.' );
		$this->addOption( 'commit', 'Make the edits' );
		$this->addOption( 'user', 'Account that makes the edits; default: the "' . self::DEFAULT_USER .
			'" system user', false, true );
		$this->addOption( 'file', 'Only move this file\'s sets to its File: page (name without "File:")', false, true );
		$this->addOption( 'page', 'Only give this page copies of the sets and slides it shows', false, true );
		$this->addOption( 'slide', 'Only give this shared slide a page, if no page shows it', false, true );
		$this->addOption( 'undo', 'Undo the migration\'s edits on pages nobody has edited since; with --file, ' .
			'--page or --slide, on that page only' );
		$this->setBatchSize( 100 );
		$this->requireExtension( 'Layers' );
	}

	/** @inheritDoc */
	public function execute() {
		$commit = $this->hasOption( 'commit' );
		$this->output( $commit ? "Migrating.\n" : "Dry run: nothing is written. Add --commit to make these edits.\n" );
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$scoped = $this->hasOption( 'file' ) || $this->hasOption( 'page' ) || $this->hasOption( 'slide' );
		if ( !$scoped && !$this->hasOption( 'undo' ) ) {
			$this->checkNamespaces( $pilot->getScope(), $commit );
		}
		$user = $commit ? $this->actor() : $this->planner();
		if ( $this->hasOption( 'undo' ) ) {
			$this->undo( $pilot->newMigrationUndo(), $user, $commit, $scoped );
			return true;
		}
		if ( !$scoped || $this->hasOption( 'file' ) ) {
			$this->output( "Step 1: shared sets onto their File: pages.\n" );
			$migration = $pilot->newFilePageMigration();
			foreach ( $this->files() as $name ) {
				$this->migrateFile( $migration, $name, $user, $commit );
			}
		}
		if ( !$scoped || $this->hasOption( 'page' ) ) {
			$this->output( "Step 2: copies for the pages that show shared sets and slides.\n" );
			$migration = $pilot->newPageCopyMigration( true );
			foreach ( $this->pages() as $pageId ) {
				$this->migratePage( $migration, $pageId, $user, $commit );
			}
		}
		if ( !$scoped || $this->hasOption( 'slide' ) ) {
			$this->output( "Step 3: pages for shared slides that no page shows.\n" );
			$this->migrateUnshownSlides( $pilot->newSlidePageMigration(), $pilot->newPageCopyMigration( true ), $user,
				$commit );
		}
		if ( $commit ) {
			// MediaWiki records migration tags and recent changes after the edit. A late
			// refusal exits immediately, so finish this work before rechecking or failing.
			// Undo needs these tags to find every completed edit on a partial run.
			DeferredUpdates::doUpdates();
		}
		if ( $this->failures > 0 ) {
			$this->fatalError( $this->failures . " edit(s) failed; run the script again to retry them." );
		}
		if ( $commit && !$scoped ) {
			$this->checkNamespaces( $pilot->getScope(), true, true );
			MigrationState::markComplete( $this->getPrimaryDB() );
			$this->output( "Migration recorded as complete: bare set and slide names now mean each page's own " .
				"layer sets and slides.\n" );
			$this->purgePagesShowingSets();
		}
		return true;
	}

	/**
	 * Renders cached before this version of Layers do not vary on the migration, so the pages whose
	 * bare names change meaning are purged.
	 */
	private function purgePagesShowingSets(): void {
		$ids = $this->getReplicaDB()->newSelectQueryBuilder()->select( 'pp_page' )->from( 'page_props' )
			->where( [ 'pp_propname' => ShownLayerSets::PROPERTY ] )->caller( __METHOD__ )->fetchFieldValues();
		$pages = $this->getServiceContainer()->getWikiPageFactory();
		foreach ( $ids as $id ) {
			$page = $pages->newFromID( (int)$id );
			if ( $page ) {
				$page->doPurge();
			}
		}
		$this->output( 'Purged ' . count( $ids ) . " page(s) that showed shared sets.\n" );
	}

	/**
	 * @param MigrationUndo $undo
	 * @param Authority $user
	 * @param bool $commit
	 * @param bool $scoped
	 */
	private function undo( MigrationUndo $undo, Authority $user, bool $commit, bool $scoped ): void {
		$titles = $this->getServiceContainer()->getTitleFactory();
		if ( $scoped ) {
			$title = $this->hasOption( 'file' ) ?
				$titles->makeTitleSafe( NS_FILE, (string)$this->getOption( 'file' ) ) :
				$titles->newFromText( $this->hasOption( 'page' ) ? (string)$this->getOption( 'page' ) :
					'Slide:' . $this->getOption( 'slide' ) );
			$pageIds = $title && $title->exists() ? [ $title->getArticleID() ] : [];
		} else {
			$pageIds = $undo->pages();
		}
		foreach ( $pageIds as $pageId ) {
			$plan = $undo->plan( $pageId );
			$page = $plan['title'] ? $plan['title']->getPrefixedText() : "page $pageId";
			if ( $plan['problem'] !== null ) {
				$this->output( "$page: not undone ({$plan['problem']})\n" );
				continue;
			}
			$revisions = implode( ', ', array_reverse( $plan['revisions'] ) );
			$this->output( $plan['baseRevisionId'] === 0 ?
				"$page: delete; the migration created it (revisions $revisions)\n" :
				"$page: undo revisions $revisions, back to revision {$plan['baseRevisionId']}\n" );
			if ( !$commit ) {
				continue;
			}
			try {
				$revision = $undo->commit( $plan, $user );
				// The native change event writes the Undo tag after the atomic section ends.
				DeferredUpdates::doUpdates();
				$this->output( $revision ? "$page: saved revision $revision\n" : "$page: deleted\n" );
			} catch ( PublicationException $e ) {
				$this->failures++;
				$this->error( "$page: not undone (" . $e->getMessage() . ")" );
			}
		}
		if ( $this->failures > 0 ) {
			$this->fatalError( $this->failures . " page(s) could not be undone; run the script again to retry them." );
		}
		if ( $commit && !$scoped ) {
			MigrationState::clear( $this->getPrimaryDB() );
			$this->output( "Migration record removed: bare set and slide names mean shared sets again.\n" );
			$this->purgePagesShowingSets();
		}
	}

	/**
	 * @param SlidePageMigration $slides
	 * @param PageCopyMigration $copies
	 * @param Authority $user
	 * @param bool $commit
	 */
	private function migrateUnshownSlides( SlidePageMigration $slides, PageCopyMigration $copies, Authority $user,
		bool $commit
	): void {
		$all = $this->hasOption( 'slide' ) ?
			[ str_replace( ' ', '_', trim( (string)$this->getOption( 'slide' ) ) ) ] : $slides->listSlides();
		if ( $this->hasOption( 'slide' ) ) {
			// Step 2 did not run, so read every page to learn which slides are shown; page properties can be stale.
			foreach ( $this->pages() as $pageId ) {
				foreach ( $copies->plan( $pageId, $user )['slides'] as $shown ) {
					$this->shownSlides[$shown] = true;
				}
			}
		}
		$copied = $slides->copiedSlides( $all );
		foreach ( $all as $slide ) {
			if ( isset( $this->shownSlides[$slide] ) || isset( $copied[$slide] ) ||
				( $this->hasOption( 'slide' ) && $slides->shownByPageProperties( $slide ) )
			) {
				if ( $this->hasOption( 'slide' ) ) {
					$this->output( "Slide \"$slide\": a page shows it or has a copy; nothing to create\n" );
				}
				continue;
			}
			$plan = $slides->plan( $slide );
			$page = $plan['title'] ? $plan['title']->getPrefixedText() : "Slide $slide";
			if ( $plan['problem'] !== null ) {
				$this->output( "$page: not created for slide \"$slide\" ({$plan['problem']})\n" );
				if ( $commit && $plan['problem'] === 'invalid-layer-set-name' ) {
					$this->failures++;
				}
				continue;
			}
			$this->output( "$page: create, showing slide \"$slide\" set(s) " . implode( ', ', $plan['sets'] ) . "\n" );
			if ( !$commit ) {
				continue;
			}
			try {
				$pageId = $slides->commit( $plan, $user );
			} catch ( PublicationException $e ) {
				$this->failures++;
				$this->error( "$page: not created (" . $e->getMessage() . ")" );
				continue;
			}
			if ( $pageId ) {
				$this->migratePage( $copies, $pageId, $user, true );
			}
		}
	}

	/**
	 * @param PageCopyMigration $migration
	 * @param int $pageId
	 * @param Authority $user
	 * @param bool $commit
	 */
	private function migratePage( PageCopyMigration $migration, int $pageId, Authority $user, bool $commit ): void {
		$plan = $migration->plan( $pageId, $user,
			$commit ? null : fn ( string $file ): ?string => $this->pendingFor( $file, $user ) );
		foreach ( $plan['slides'] as $slide ) {
			$this->shownSlides[$slide] = true;
		}
		$page = $plan['title'] ? $plan['title']->getPrefixedText() : "page $pageId";
		if ( $plan['problem'] !== null ) {
			$this->output( "$page: not changed ({$plan['problem']})\n" );
			if ( $commit && in_array( $plan['problem'], [ 'embed-not-rewritable', 'incomplete-discovery' ], true ) ) {
				// Unsafe bare output must not be followed by a global switch of name interpretation.
				$this->failures++;
			}
			return;
		}
		foreach ( $plan['done'] as $name ) {
			$this->output( "$page: already has \"$name\"\n" );
		}
		foreach ( $plan['notMoved'] as $skip ) {
			$this->output( "$page: {$skip['what']} not copied ({$skip['reason']})\n" );
			if ( $commit && $skip['reason'] === 'template-latest-set' ) {
				// Do not switch an unchanged template's legacy latest selector to Default.
				$this->failures++;
			}
		}
		foreach ( $plan['copies'] as $copy ) {
			$from = $copy['kind'] === 'slide' ? "slide \"{$copy['source']}\"" : $copy['source'] .
				( $copy['sourceRevision'] ? " (revision {$copy['sourceRevision']})" : ' (after step 1)' );
			$this->output( "$page: copy \"{$copy['name']}\" from $from, " . ( $copy['template'] ?
				'shown through a template' : "named by {$copy['embeds']} embed(s)" ) . "\n" );
		}
		if ( $plan['main'] !== null && !$plan['copies'] ) {
			$this->output( "$page: point embeds at its own layer sets and slides\n" );
		}
		if ( !$commit || $plan['document'] === null ) {
			return;
		}
		try {
			$revision = $migration->commit( $plan, $user );
			$this->output( "$page: saved revision $revision\n" );
		} catch ( PublicationException $e ) {
			$this->failures++;
			$this->error( "$page: not saved (" . $e->getMessage() . ")" );
		}
	}

	/**
	 * What step 1 would write for a file, planned once, so a dry run of step 2 alone is still complete.
	 * @param string $file
	 * @param Authority $user
	 * @return string|null
	 */
	private function pendingFor( string $file, Authority $user ): ?string {
		if ( !array_key_exists( $file, $this->pending ) ) {
			$plan = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' )->newFilePageMigration()
				->plan( $file, $user );
			$this->pending[$file] = $plan['problem'] === null ? $plan['document'] : null;
		}
		return $this->pending[$file];
	}

	/**
	 * Pages in the configured namespaces, then pages elsewhere that showed shared sets when last parsed.
	 * @return iterable<int>
	 */
	private function pages(): iterable {
		if ( $this->hasOption( 'page' ) ) {
			$title = $this->getServiceContainer()->getTitleFactory()->newFromText( (string)$this->getOption( 'page' ) );
			if ( !$title || !$title->exists() ) {
				$this->fatalError( 'No such page: ' . $this->getOption( 'page' ) );
			}
			yield $title->getArticleID();
			return;
		}
		$scope = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' )->getScope();
		foreach ( $this->ownerPageRows( $scope, true ) as $row ) {
			yield (int)$row->page_id;
		}
	}

	/** Include existing owners outside the configured namespaces, even without indexed selectors. */
	private function ownerPageRows( PageOwnedScope $scope, bool $includeRecordedExcluded = false ): iterable {
		yield from $this->pageRows( true );
		$titles = $this->getServiceContainer()->getTitleFactory();
		foreach ( $this->pageRows( false, false, true ) as $row ) {
			$title = $titles->makeTitle( (int)$row->page_namespace, $row->page_title );
			if ( ( $includeRecordedExcluded && $row->pp_value !== null ) ||
				$scope->includes( $title, IDBAccessObject::READ_LATEST )
			) {
				yield $row;
			}
		}
	}

	/**
	 * Check recorded uses before writing and again before the global name switch.
	 * An owner moved to a disabled namespace still owns its existing layer sets.
	 * @param PageOwnedScope $scope
	 * @param bool $commit
	 * @param bool $final Verify actual copies after writing, without pending File plans
	 */
	private function checkNamespaces( PageOwnedScope $scope, bool $commit, bool $final = false ): void {
		if ( MigrationState::isComplete( $this->getPrimaryDB() ) ) {
			return;
		}
		$titles = $this->getServiceContainer()->getTitleFactory();
		$blocked = false;
		$checkFiles = !in_array( NS_FILE, PageOwnedScope::configuredNamespaces( $this->getConfig() ), true );
		$copies = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' )->newPageCopyMigration( true );
		$reader = $this->planner();
		foreach ( $this->pageRows( false, $checkFiles, true ) as $row ) {
			$title = $titles->makeTitle( (int)$row->page_namespace, $row->page_title );
			$shown = ShownLayerSets::decode( $row->pp_value );
			if ( !$scope->includes( $title, IDBAccessObject::READ_LATEST ) ) {
				$hasSharedUses = $copies->hasSharedUses( (int)$row->page_id, $shown, $reader );
				if ( $hasSharedUses === false ) {
					continue;
				}
				$blocked = true;
				$reason = $hasSharedUses === true ? ' shows shared layers in a namespace that cannot own layer sets.' :
					' could not be fully checked for shared layers in a namespace that cannot own layer sets.';
				$this->output( $title->getPrefixedText() . $reason . "\n" );
				continue;
			}
			if ( $checkFiles && $shown ) {
				foreach ( $copies->blockedFileSources( (int)$row->page_id, $shown, $reader ) as $source ) {
					$blocked = true;
					$this->output( $title->getPrefixedText() . ' needs shared layers from ' .
						$source->getPrefixedText() . '. This File page cannot own layer sets in the ' .
						"enabled namespaces.\n" );
				}
			}
		}
		// Include owners with stale or absent search metadata. Resolve the same pending File
		// snapshots as preview, then require real, committed copies at the final check.
		$unsafe = false;
		$pending = $final ? null : fn ( string $name ): ?string => $this->pendingFor( $name, $reader );
		foreach ( $this->ownerPageRows( $scope ) as $row ) {
			// Bound preflight memory to the dependencies of this one owner.
			$this->pending = [];
			$plan = $copies->plan( (int)$row->page_id, $reader, $pending );
			if ( self::verifiedCopies( $plan, $final ) ) {
				continue;
			}
			$unsafe = true;
			$title = $titles->makeTitle( (int)$row->page_namespace, $row->page_title );
			$this->output( $title->getPrefixedText() . ' cannot be migrated safely. Layers could not verify ' .
				"all shared layer sets shown on this page. Review the page and run the preview again.\n" );
		}
		$this->pending = [];
		if ( $blocked || $unsafe ) {
			$message = 'Migration cannot finish. Review the listed pages and enabled owner namespaces, ' .
				'then run the preview again. Shared layer sets are still active.';
			if ( $commit ) {
				$this->fatalError( $message );
			}
			$this->output( $message . "\n" );
		}
	}

	/** A named placeholder with no saved content has nothing to copy. */
	private static function verifiedCopies( array $plan, bool $final ): bool {
		if ( $plan['problem'] === 'not-wikitext' ) {
			return true;
		}
		if ( $plan['problem'] !== null || ( $final && $plan['copies'] ) ) {
			return false;
		}
		foreach ( $plan['notMoved'] as $skip ) {
			if ( !in_array( $skip['reason'], [ 'no-current-set', 'invalid-slide-name', 'pinned-revision' ], true ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * @param bool $inScope All pages in configured namespaces, or recorded/all pages outside them
	 * @param bool $includeFileUses Include all recorded uses and their selectors during File preflight
	 * @param bool $includeUnrecorded Discover excluded pages without relying on indexed selectors
	 * @return iterable<stdClass>
	 */
	private function pageRows( bool $inScope, bool $includeFileUses = false,
		bool $includeUnrecorded = false
	): iterable {
		$namespaces = PageOwnedScope::configuredNamespaces( $this->getConfig() );
		$db = $this->getPrimaryDB();
		$last = 0;
		do {
			$query = $db->newSelectQueryBuilder()->select( [ 'page_id', 'page_namespace', 'page_title' ] )
				->from( 'page' )
				->where( $db->expr( 'page_id', '>', $last ) )->orderBy( 'page_id' )->limit( $this->getBatchSize() );
			if ( $inScope ) {
				$query->where( [ 'page_namespace' => $namespaces ?: [ -1 ] ] );
			} else {
				if ( $includeUnrecorded ) {
					// A native link refresh may omit Layers metadata for an unresolved media option.
					// Inspect excluded pages even when no search property was recorded.
					$query->leftJoin( 'page_props', null,
						[ 'pp_page = page_id', 'pp_propname' => ShownLayerSets::PROPERTY ] );
				} else {
					$query->join( 'page_props', null, 'pp_page = page_id' )
						->where( [ 'pp_propname' => ShownLayerSets::PROPERTY ] );
				}
				$query->select( 'pp_value' );
				if ( !$includeFileUses && $namespaces ) {
					$query->where( $db->expr( 'page_namespace', '!=', $namespaces ) );
				}
			}
			$rows = $query->caller( __METHOD__ )->fetchResultSet();
			foreach ( $rows as $row ) {
				$last = (int)$row->page_id;
				yield $row;
			}
		} while ( count( $rows ) === $this->getBatchSize() );
	}

	/**
	 * @param FilePageMigration $migration
	 * @param string $name
	 * @param Authority $user
	 * @param bool $commit
	 */
	private function migrateFile( FilePageMigration $migration, string $name, Authority $user, bool $commit ): void {
		$plan = $migration->plan( $name, $user );
		$page = $plan['title'] ? $plan['title']->getPrefixedText() : $name;
		if ( $plan['problem'] !== null ) {
			$this->output( "$page: not moved ({$plan['problem']})\n" );
			return;
		}
		foreach ( $plan['done'] as $done ) {
			$this->output( "$page: already has set \"{$done['set']}\" page {$done['page']}\n" );
		}
		foreach ( $plan['notMoved'] as $skip ) {
			$this->output( "$page: set \"{$skip['set']}\" page {$skip['page']} not moved ({$skip['reason']})\n" );
		}
		foreach ( $plan['add'] as $add ) {
			$this->output( "$page: add layer set \"{$add['name']}\" from set \"{$add['set']}\" page {$add['page']} " .
				"(layer_sets row {$add['legacyId']})\n" );
		}
		if ( !$commit || !$plan['add'] ) {
			$this->pending[$name] = $plan['problem'] === null ? $plan['document'] : null;
			return;
		}
		try {
			$revision = $migration->commit( $plan, $user );
			$this->output( "$page: saved revision $revision\n" );
		} catch ( PublicationException $e ) {
			$this->failures++;
			$this->error( "$page: not saved (" . $e->getMessage() . ")" );
		}
	}

	/**
	 * @return iterable<string> Files that have shared sets, in name order
	 */
	private function files(): iterable {
		if ( $this->hasOption( 'file' ) ) {
			yield str_replace( ' ', '_', trim( (string)$this->getOption( 'file' ) ) );
			return;
		}
		$db = $this->getServiceContainer()->getService( 'LayersDatabase' );
		$after = '';
		do {
			$names = $db->listFilesWithSets( $after, $this->getBatchSize() );
			foreach ( $names as $name ) {
				$after = $name;
				yield $name;
			}
		} while ( count( $names ) === $this->getBatchSize() );
	}

	/** @return Authority Reads everything for the dry run, which writes nothing, not even the system user */
	private function planner(): Authority {
		return new UltimateAuthority( User::newSystemUser( self::DEFAULT_USER, [ 'create' => false ] ) ??
			$this->getServiceContainer()->getUserFactory()->newAnonymous() );
	}

	/** @return User */
	private function actor(): User {
		$name = $this->getOption( 'user' );
		if ( $name === null ) {
			$user = User::newSystemUser( self::DEFAULT_USER, [ 'steal' => true ] );
			if ( !$user ) {
				$this->fatalError( 'Cannot create the "' . self::DEFAULT_USER . '" system user.' );
			}
			$groups = $this->getServiceContainer()->getUserGroupManager();
			if ( !in_array( 'bot', $groups->getUserGroups( $user ), true ) ) {
				$groups->addUserToGroup( $user, 'bot' );
			}
			return $user;
		}
		$user = $this->getServiceContainer()->getUserFactory()->newFromName( (string)$name );
		if ( !$user || !$user->isRegistered() ) {
			$this->fatalError( "No such user: $name" );
		}
		return $user;
	}
}

// @codeCoverageIgnoreStart
$maintClass = MigrateLayersToPageHistory::class;
require_once RUN_MAINTENANCE_IF_MAIN;
// @codeCoverageIgnoreEnd
