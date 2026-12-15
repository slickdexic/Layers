<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Hooks\PageOwnedHistoryHooks;
use MediaWiki\Extension\Layers\Revision\LayerSetIdentity;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * Core's undo restores only the page text, so an edit that changed drawings gets a link per drawing instead.
 * @covers \MediaWiki\Extension\Layers\Hooks\PageOwnedHistoryHooks::onHistoryTools
 * @covers \MediaWiki\Extension\Layers\Hooks\PageOwnedHistoryHooks::onPageHistoryLineEnding
 * @group Database
 * @group API
 */
class HistoryUndoToolsTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		$this->setContentLang( 'en' );
		RequestContext::getMain()->setUser( $this->actor );
		RequestContext::getMain()->setLanguage( 'en' );
	}

	/**
	 * @param Title $title
	 * @param int $base
	 * @param callable $mutate Changes the decoded snapshot
	 * @param string|null $text New page text, or null to keep it
	 * @return int New revision
	 */
	private function publish( Title $title, int $base, callable $mutate, ?string $text = null ): int {
		$fixture = json_decode(
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ),
			true
		);
		$mutate( $fixture );
		$params = [ 'action' => 'layerspublish', 'owner' => $title->getPrefixedText(), 'baserevid' => $base,
			'data' => json_encode( $fixture ) ];
		if ( $text !== null ) {
			$params['maintext'] = $text;
		}
		return $this->doApiRequestWithToken( $params, null, $this->actor )[0]['layerspublish']['revid'];
	}

	/**
	 * @param int $newId
	 * @param int $oldId
	 * @param array $tools Tools core offers for the revision
	 * @return array Tools after the hook
	 */
	private function tools( int $newId, int $oldId, array $tools ): array {
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$hooks = new PageOwnedHistoryHooks( $this->pilot, $this->getServiceContainer()->getLinkRenderer() );
		$parent = $oldId ? $lookup->getRevisionById( $oldId ) : null;
		$hooks->onHistoryTools( $lookup->getRevisionById( $newId ), $tools, $parent, $this->actor );
		return $tools;
	}

	private function views( Title $title, int $revision ): string {
		$context = new RequestContext();
		$context->setTitle( $title );
		$context->setUser( RequestContext::getMain()->getUser() );
		$context->setLanguage( 'en' );
		$hook = new PageOwnedHistoryHooks( $this->pilot, $this->getServiceContainer()->getLinkRenderer() );
		$row = (object)[ 'rev_id' => $revision ];
		$html = '';
		$classes = [];
		$attributes = [];
		$hook->onPageHistoryLineEnding( $context, $row, $html, $classes, $attributes );
		return $html;
	}

	private static function visibleText( string $html ): string {
		return trim( html_entity_decode( strip_tags( $html ), ENT_QUOTES, 'UTF-8' ) );
	}

	public function testAnEditThatChangedADrawingOffersThatDrawingsEarlierVersionInsteadOfCoresUndo(): void {
		$title = Title::newFromText( 'History undo page' );
		$first = $this->publish( $title, 0, static function ( array &$s ) {
		}, 'Text' );
		$second = $this->publish( $title, $first, static function ( array &$s ) {
			$s['surfaces'][0]['layers'][0]['x'] = 222;
		} );

		$tools = $this->tools( $second, $first,
			[ 'mw-undo' => '<span>undo</span>', 'mw-rollback' => '<span>rollback</span>' ] );
		$this->assertArrayNotHasKey( 'mw-undo', $tools );
		$this->assertArrayHasKey( 'mw-rollback', $tools, 'other tools stay' );
		$ids = array_values( array_filter( array_keys( $tools ),
			static fn ( $k ) => str_starts_with( $k, 'layers-undo-' ) ) );
		$this->assertCount( 1, $ids );
		$link = $tools[$ids[0]];
		$this->assertSame( 'undo layer set: Welcome Slide (slide)', self::visibleText( $link ) );
		$this->assertStringContainsString( 'ViewLayersPage', $link );
		$this->assertStringContainsString( 'revid=' . $first, $link, 'the version before the edit' );

		// An edit of the text alone keeps core's undo.
		$this->editPage( $title, 'Different text', '', NS_MAIN, $this->actor );
		$latest = $title->getLatestRevID( \Wikimedia\Rdbms\IDBAccessObject::READ_LATEST );
		$kept = $this->tools( $latest, $second, [ 'mw-undo' => '<span>undo</span>' ] );
		$this->assertSame( [ 'mw-undo' ], array_keys( $kept ) );
	}

	public function testFirstSlideSaveOffersEditorsUndoAndPreservesLaterUnrelatedEdits(): void {
		$title = Title::newFromText( 'History undo added' );
		$first = $this->publish( $title, 0, static function ( array &$s ) {
		}, 'Text' );
		$second = $this->publish( $title, $first, static function ( array &$s ) {
			$copy = $s['surfaces'][0];
			$copy['id'] = 'extra';
			$copy['label'] = 'Extra';
			$s['surfaces'][] = $copy;
		} );
		$tools = $this->tools( $second, $first, [ 'mw-undo' => '<span>undo</span>' ] );
		$this->assertSame( [ 'layers-undo-extra' ], array_keys( $tools ) );
		$this->assertStringContainsString( 'undoFirst=1', $tools['layers-undo-extra'] );
		$this->assertStringContainsString( 'revid=' . $second, $tools['layers-undo-extra'] );
		$this->assertStringContainsString( 'undoFirst=1', $this->tools( $first, 0, [] )['layers-undo-presentation'] );

		$restore = $this->pilot->newSurfaceRestore();
		$owner = $title->getPrefixedText();
		$this->assertNull( $restore->prepare( $owner, $second, 'presentation', $this->actor, true ),
			'A direct request cannot remove an inherited set' );
		$this->assertNotNull( $restore->prepare( $owner, $first, 'presentation', $this->actor, true ) );
		$undone = $restore->restore( $owner, $first, 'presentation', $second, $this->actor, 'Undo', true );
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$snapshot = static fn ( $id ) => json_decode(
			$lookup->getRevisionById( $id )->getContent( 'layers' )->getText() );
		$this->assertEquals( [ $snapshot( $second )->surfaces[1] ], $snapshot( $undone )->surfaces );
		$empty = $restore->restore( $owner, $second, 'extra', $undone, $this->actor, 'Undo', true );
		$this->assertSame( [], $snapshot( $empty )->surfaces );
		$this->assertSame( 'Text', $lookup->getRevisionById( $empty )->getContent( 'main' )->getText() );

		RequestContext::getMain()->setUser( $this->getServiceContainer()->getUserFactory()->newAnonymous() );
		$this->overrideUserPermissions( RequestContext::getMain()->getUser(), [ 'read' ] );
		$this->assertSame( [], $this->tools( $second, $first, [ 'mw-undo' => '<span>undo</span>' ] ) );
		$this->assertSame( 'View Layers: Extra (slide)', self::visibleText( $this->views( $title, $second ) ) );
	}

	public function testHistoryViewLinksShowOnlySetsChangedInThatRevision(): void {
		$title = Title::newFromText( 'History changed sets' );
		$two = static function ( array &$snapshot, bool $change = false ): void {
			$other = $snapshot['surfaces'][0];
			$other['id'] = 'other';
			$other['label'] = 'Other slide';
			$snapshot['surfaces'][] = $other;
			if ( $change ) {
				$snapshot['surfaces'][0]['layers'][0]['x'] = 222;
			}
		};
		$first = $this->publish( $title, 0, static function ( array &$s ) use ( $two ) {
			$two( $s );
		}, 'Text' );
		$second = $this->publish( $title, $first, static function ( array &$s ) use ( $two ) {
			$two( $s, true );
		} );
		$firstViews = $this->pilot->getChangedHistorySurfaces( $title, $first, $this->actor );
		$this->assertSame( [ 'presentation', 'other' ], array_column( $firstViews, 'id' ) );
		$changed = $this->pilot->getChangedHistorySurfaces( $title, $second, $this->actor );
		$this->assertSame( [ 'presentation' ], array_column( $changed, 'id' ) );
		$html = $this->views( $title, $second );
		$this->assertSame( 'View Layers: Welcome Slide (slide)', self::visibleText( $html ) );
		$this->assertStringContainsString( 'View Layers: Welcome Slide', $html );
		$this->assertStringNotContainsString( 'Other slide', $html );
		$third = $this->publish( $title, $second, static function ( array &$s ) use ( $two ) {
			$two( $s, true );
		}, 'Changed text' );
		$this->assertSame( [], $this->pilot->getChangedHistorySurfaces( $title, $third, $this->actor ) );
		$fourth = $this->publish( $title, $third, static function ( array &$s ) {
			$s['surfaces'][0]['layers'][0]['x'] = 222;
		} );
		$this->assertSame( [], $this->pilot->getChangedHistorySurfaces( $title, $fourth, $this->actor ),
			'A removed set has no current version to view' );
	}

	/** HIST-2/4. Only saved text from the selected revision can identify a slide. */
	public function testSameLabelSlidesTakeTheirNamesFromTheExactRevision(): void {
		$title = Title::newFromText( 'History named slides' );
		$slideIds = [];
		foreach ( [ 'Station A', 'Station B', 'Later station' ] as $name ) {
			$slideIds[$name] = LayerSetIdentity::templateSlideId( $name, 'ABC', 1 );
		}
		$first = $this->publish( $title, 0, static function ( array &$s ) use ( $slideIds ) {
			$slide = $s['surfaces'][0];
			$s['surfaces'] = [];
			foreach ( $slideIds as $id ) {
				$s['surfaces'][] = array_replace( $slide, [ 'id' => $id, 'label' => 'ABC' ] );
			}
		}, '{{SOP|Slide=Station A|Set=ABC}} {{#Slide:Station B|layerset=ABC}}' );
		$this->editPage( $title, '{{#Slide:Later station|layerset=ABC}}', '', NS_MAIN, $this->actor );
		$views = $this->views( $title, $first );
		$tools = $this->tools( $first, 0, [] );
		$this->assertCount( 3, $tools );
		$this->assertSame( 3, substr_count( $views, 'layers-history-view-link' ) );
		foreach ( $slideIds as $name => $id ) {
			$parent = $name === 'Later station' ? '(slide)' : '(slide “' . $name . '”)';
			$this->assertStringContainsString( 'View Layers: ABC ' . $parent, self::visibleText( $views ) );
			$this->assertSame( 'undo layer set: ABC ' . $parent, self::visibleText( $tools['layers-undo-' . $id] ) );
		}
		$this->assertStringNotContainsString( 'Later station', $views );
	}

	public function testHistoryViewLinksGroupPdfPagesButNotDifferentFilesWithSameName(): void {
		$file = $this->upload( 'History-group-' . wfRandomString( 8 ) . '.pdf', 'test-multipage.pdf' );
		$other = $this->upload( 'History-other-' . wfRandomString( 8 ) . '.pdf', 'test-multipage.pdf' );
		$fixture = json_decode(
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ), true );
		$make = static function ( $source, int $page, string $id ) use ( $fixture ): array {
			$surface = $fixture['surfaces'][0];
			$surface['id'] = $id;
			$surface['kind'] = 'pdf';
			$surface['label'] = 'ABC';
			$surface['canvas']['width'] = $source->getWidth( $page );
			$surface['canvas']['height'] = $source->getHeight( $page );
			$surface['source'] = [ 'repository' => 'local', 'fileTitle' => $source->getTitle()->getPrefixedDBkey(),
				'timestamp' => $source->getTimestamp(), 'sha1' => $source->getSha1(), 'page' => $page ];
			return $surface;
		};
		$surfaces = [ $make( $file, 1, 'pdf-one' ), $make( $file, 2, 'pdf-two' ),
			$make( $other, 1, 'other-file' ) ];
		$title = Title::newFromText( 'History grouped PDFs' );
		$first = $this->publish( $title, 0, static function ( array &$s ) use ( $surfaces ) {
			$s['surfaces'] = $surfaces;
		}, 'PDFs' );
		$firstTools = $this->tools( $first, 0, [] );
		$this->assertCount( 2, $firstTools, 'One first-save Undo per PDF, even with identical labels' );
		$views = $this->views( $title, $first );
		$this->assertSame( 2, substr_count( $views, 'layers-history-view-link' ) );
		foreach ( [ 'pdf-one' => $file, 'other-file' => $other ] as $id => $source ) {
			$parent = 'ABC (PDF “' . $source->getName() . '”)';
			$this->assertStringContainsString( 'View Layers: ' . $parent, self::visibleText( $views ) );
			$this->assertSame( 'undo layer set: ' . $parent, self::visibleText( $firstTools['layers-undo-' . $id] ) );
		}
		$restore = $this->pilot->newSurfaceRestore();
		$owner = $title->getPrefixedText();
		$oneFile = $restore->restore( $owner, $first, 'pdf-two', $first, $this->actor, 'Undo PDF', true );
		$current = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $oneFile );
		$this->assertSame( [ 'other-file' ], array_column(
			json_decode( $current->getContent( 'layers' )->getText() )->surfaces, 'id' ) );
		$this->assertSame( '', $this->views( $title, $oneFile ) );
		$removed = $this->tools( $oneFile, $first, [] );
		$this->assertSame( 'undo layer set: ABC (PDF “' . $file->getName() . '”)',
			self::visibleText( $removed['layers-undo-pdf-one'] ) );
		$base = $restore->restore( $owner, $first, 'pdf-one', $oneFile, $this->actor, 'Restore PDF' );
		$second = $this->publish( $title, $base, static function ( array &$s ) use ( $surfaces ) {
			$s['surfaces'] = $surfaces;
			foreach ( $s['surfaces'] as &$surface ) {
				$surface['layers'][0]['x'] = 222;
			}
		} );
		$changed = $this->pilot->getChangedHistorySurfaces( $title, $second, $this->actor );
		$this->assertSame( [ 'pdf-one', 'other-file' ], array_column( $changed, 'id' ) );
		$this->assertSame( [ 'ABC', 'ABC' ], array_column( $changed, 'label' ) );
		$this->assertCount( 2, $this->tools( $second, $base, [] ) );
		$this->assertNull( $restore->prepare( $owner, $first, 'pdf-one', $this->actor, true ),
			'Later edits to a member block undoing creation of the whole PDF' );
		$subset = $this->publish( $title, $second, static function ( array &$s ) use ( $surfaces ) {
			$s['surfaces'] = [ $surfaces[0], $surfaces[2] ];
		} );
		$addedPage = $this->publish( $title, $subset, static function ( array &$s ) use ( $surfaces ) {
			$s['surfaces'] = $surfaces;
		} );
		$tools = $this->tools( $addedPage, $subset, [] );
		$this->assertCount( 1, $tools );
		$this->assertStringContainsString( 'revid=' . $subset, $tools['layers-undo-pdf-one'] );
		$this->assertStringNotContainsString( 'undoFirst', $tools['layers-undo-pdf-one'] );

		// SEC-2. A visible replacement does not grant access to the original, pinned PDF.
		$this->upload( $file->getName(), 'test-multipage-replacement.pdf', '20260907120000' );
		$pin = $surfaces[0]['source']['timestamp'];
		$this->assertStringContainsString( $file->getName(), $this->views( $title, $second ) );
		$this->setArchivedVisibility( $file, $pin, File::DELETED_FILE | File::DELETED_RESTRICTED );
		try {
			$tools = $this->tools( $second, $base, [] );
			$this->assertCount( 2, $tools );
			$views = $this->views( $title, $second );
			$this->assertSame( 2, substr_count( $views, 'layers-history-view-link' ) );
			foreach ( [ $views, implode( '', $tools ) ] as $html ) {
				$this->assertStringNotContainsString( $file->getName(), $html );
				$this->assertStringContainsString( $other->getName(), $html );
			}
		} finally {
			$this->setArchivedVisibility( $file, $pin, 0 );
		}
		$this->assertStringContainsString( $file->getName(), $this->views( $title, $second ) );
	}

	private function setArchivedVisibility( File $file, string $timestamp, int $flags ): void {
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => $flags ] )
			->where( [ 'oi_name' => $file->getName(), 'oi_timestamp' => $timestamp ] )
			->caller( __METHOD__ )->execute();
		$this->assertSame( 1, $this->getDb()->affectedRows() );
	}

	public function testFirstImageSaveOnTextOnlyOwnerCanBeUndone(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$this->editPage( $title, 'Existing embed', '', NS_MAIN, $this->actor );
		$base = $title->getLatestRevID( \Wikimedia\Rdbms\IDBAccessObject::READ_LATEST );
		$file = $this->upload( 'First_save_&_' . wfRandomString( 8 ) . '.png' );
		$first = $this->publish( $title, $base, static function ( array &$s ) use ( $file ) {
			$image = &$s['surfaces'][0];
			$image['kind'] = 'image';
			$image['source'] = [ 'repository' => 'local', 'fileTitle' => $file->getTitle()->getPrefixedDBkey(),
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => 1 ];
			$image['canvas']['width'] = $file->getWidth();
			$image['canvas']['height'] = $file->getHeight();
		} );
		$tools = $this->tools( $first, $base, [] );
		$this->assertStringContainsString( 'undoFirst=1', $tools['layers-undo-presentation'] );
		$parent = 'Welcome Slide (image “' . $file->getTitle()->getText() . '”)';
		$views = $this->views( $title, $first );
		$this->assertStringContainsString( 'First save &amp; ', $views );
		$this->assertSame( 'View Layers: ' . $parent, self::visibleText( $views ) );
		$this->assertSame( 'undo layer set: ' . $parent, self::visibleText( $tools['layers-undo-presentation'] ) );
		$this->editPage( $title, 'Later text', '', NS_MAIN, $this->actor );
		$current = $title->getLatestRevID( \Wikimedia\Rdbms\IDBAccessObject::READ_LATEST );
		$id = $this->pilot->newSurfaceRestore()->restore( $title->getPrefixedText(), $first, 'presentation',
			$current, $this->actor, 'Undo image creation', true );
		$undone = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertSame( [], json_decode( $undone->getContent( 'layers' )->getText() )->surfaces );
		$this->assertSame( 'Later text', $undone->getContent( 'main' )->getText() );
	}

	public function testHistoryViewLinksIncludeEachIndependentlyChangedAndRenamedSet(): void {
		$title = Title::newFromText( 'History multiple changed sets' );
		$first = $this->publish( $title, 0, static function ( array &$s ) {
			$other = $s['surfaces'][0];
			$other['id'] = 'other';
			$other['label'] = 'Other slide';
			$s['surfaces'][] = $other;
		}, 'Text' );
		$second = $this->publish( $title, $first, static function ( array &$s ) {
			$other = $s['surfaces'][0];
			$other['id'] = 'other';
			$other['label'] = 'Other slide';
			$other['layers'][0]['x'] = 223;
			$s['surfaces'][0]['label'] = 'Renamed slide';
			$s['surfaces'][] = $other;
		} );
		$changed = $this->pilot->getChangedHistorySurfaces( $title, $second, $this->actor );
		$this->assertSame( [ 'presentation', 'other' ], array_column( $changed, 'id' ) );
		$this->assertSame( [ 'Renamed slide', 'Other slide' ], array_column( $changed, 'label' ) );
	}

	public function testHiddenParentDoesNotExposeChangedLayerSetLinks(): void {
		$title = Title::newFromText( 'History hidden parent' );
		$first = $this->publish( $title, 0, static function ( array &$s ) {
		}, 'Text' );
		$second = $this->publish( $title, $first, static function ( array &$s ) {
			$s['surfaces'][0]['layers'][0]['x'] = 222;
		} );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => \MediaWiki\Revision\RevisionRecord::DELETED_TEXT ] )
			->where( [ 'rev_id' => $first ] )->caller( __METHOD__ )->execute();
		try {
			$reader = $this->getServiceContainer()->getUserFactory()->newAnonymous();
			$this->overrideUserPermissions( $reader, [ 'read' ] );
			$this->assertSame( [], $this->pilot->getChangedHistorySurfaces( $title, $second, $reader ) );
		} finally {
			$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )->set( [ 'rev_deleted' => 0 ] )
				->where( [ 'rev_id' => $first ] )->caller( __METHOD__ )->execute();
		}
	}
}
