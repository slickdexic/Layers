<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\SpecialPages\SpecialViewLayersPage;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use MediaWikiIntegrationTestCase;
use ReflectionMethod;
use Wikimedia\Rdbms\IDBAccessObject;

require_once __DIR__ . '/TestingAdmissionRegistration.php';

/**
 * An editor makes an earlier version of one drawing current again from the historical viewer.
 * @covers \MediaWiki\Extension\Layers\Revision\PageSurfaceRestore
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialViewLayersPage
 * @group Database
 */
class PageSurfaceRestoreTest extends MediaWikiIntegrationTestCase {
	private function document( string $version ): string {
		$document = json_decode( file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ) );
		$notes = clone $document->surfaces[0];
		$notes->id = 'notes';
		$notes->label = 'Notes';
		$notes->layers = [ (object)( (array)$document->surfaces[0]->layers[0] + [] ) ];
		$notes->layers[0]->text = "Notes $version";
		$document->surfaces[0]->layers[0]->text = "Drawing $version";
		$document->surfaces[] = $notes;
		return json_encode( $document );
	}

	/**
	 * @return array [ owner title, first revision, second revision, editor, pilot ]
	 */
	private function owner(): array {
		$title = $this->getNonexistingTestPage()->getTitle();
		$this->overrideConfigValues( [ 'LayersPageDrawingNamespaces' => null ] );
		$registered = TestingAdmissionRegistration::install( $this );
		$editor = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $editor, [ 'read', 'edit', 'editlayers', 'createpage' ] );
		$first = $registered['publisher']->publish( $title, $editor, 0, $this->document( 'one' ), 'First',
			new WikitextContent( 'Text one' ) );
		$second = $registered['publisher']->publish( $title, $editor, $first, $this->document( 'two' ), 'Second',
			new WikitextContent( 'Text two' ) );
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		// Restores go through the installed composition's own admission, as on a real wiki.
		$this->setTemporaryHook( 'MultiContentSave', $pilot->newAdmissionHooks(), true );
		return [ $title, $first, $second, $editor, $pilot ];
	}

	private function surfaces( int $revisionId ): array {
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $revisionId );
		$texts = [];
		foreach ( json_decode( $revision->getContent( 'layers' )->getText(), true )['surfaces'] as $surface ) {
			$texts[$surface['id']] = $surface['layers'][0]['text'];
		}
		return [ $revision->getContent( 'main' )->getText(), $texts ];
	}

	public function testEditorRestoresOneDrawingAndKeepsEverythingElse(): void {
		[ $title, $first, $second, $editor, $pilot ] = $this->owner();
		$restore = $pilot->newSurfaceRestore();
		$offer = $restore->prepare( $title->getPrefixedText(), $first, 'presentation', $editor );
		$this->assertSame( [ 'Welcome Slide', $second ], [ $offer['label'], $offer['baseRevisionId'] ] );
		$this->assertTrue( $title->equals( $offer['owner'] ) );
		// Nothing is offered for the current version, a missing drawing, or a reader.
		$this->assertNull( $restore->prepare( $title->getPrefixedText(), $second, 'presentation', $editor ) );
		$this->assertNull( $restore->prepare( $title->getPrefixedText(), $first, 'missing', $editor ) );
		$reader = $this->getTestUser( [ 'reader' ] )->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$this->assertNull( $restore->prepare( $title->getPrefixedText(), $first, 'presentation', $reader ) );

		$restored = $restore->restore( $title->getPrefixedText(), $first, 'presentation', $second, $editor,
			'Restore test' );
		$this->assertGreaterThan( $second, $restored );
		$this->assertSame( [ 'Text two', [ 'presentation' => 'Drawing one', 'notes' => 'Notes two' ] ],
			$this->surfaces( $restored ) );
		$this->assertContains( 'layers-page-drawing', $this->getServiceContainer()->getChangeTagsStore()
			->getTags( $this->getDb(), null, $restored ) );
		$this->assertNull( $restore->prepare( $title->getPrefixedText(), $first, 'presentation', $editor ) );

		// The form the editor saw is now stale; restoring from it changes nothing.
		try {
			$restore->restore( $title->getPrefixedText(), $first, 'notes', $second, $editor, 'Stale' );
			$this->fail( 'A stale restore was saved' );
		} catch ( PublicationException $e ) {
			$this->assertSame( 'layers-edit-conflict', $e->getMessage() );
		}
		$this->assertSame( $restored, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
	}

	private function visit( User $user, Title $title, int $revisionId, bool $posted = false,
		array $extra = [], bool $validToken = true
	): RequestContext {
		$request = new FauxRequest( [ 'owner' => $title->getPrefixedText(), 'revid' => (string)$revisionId,
			'surface' => 'presentation' ] + $extra, $posted );
		$context = new RequestContext();
		$context->setRequest( $request );
		$context->setUser( $user );
		$context->setTitle( SpecialViewLayersPage::getTitleFor( 'ViewLayersPage' ) );
		$context->setLanguage( 'qqx' );
		if ( $posted ) {
			$request->setVal( 'wpEditToken', $validToken ? $context->getCsrfTokenSet()->getToken()->toString() :
				'invalid-token' );
		}
		/** @var PageOwnedPilot $pilot */
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$special = new SpecialViewLayersPage( $pilot );
		$special->setContext( $context );
		$special->execute( null );
		return $context;
	}

	private function assertFreshRestoreReturn( Title $owner, string $url ): string {
		parse_str( parse_url( $url, PHP_URL_QUERY ) ?? '', $query );
		$marker = $query['layerspostsave'] ?? null;
		$this->assertIsString( $marker );
		$this->assertMatchesRegularExpression( '/^[a-f0-9]{32}$/D', $marker );
		$this->assertSame( $owner->getFullURL( [ 'layerspostsave' => $marker ] ), $url );
		return $marker;
	}

	public function testViewerOffersRestoreToEditorsAndSavesOnConfirmation(): void {
		[ $title, $first, $second, $editor ] = $this->owner();
		$html = $this->visit( $editor, $title, $first )->getOutput()->getHTML();
		$this->assertStringContainsString( '(layers-page-restore-intro: Welcome Slide, ', $html );
		$this->assertStringContainsString( '(layers-page-restore-submit)', $html );
		$this->assertStringContainsString( 'name="wpbase" type="hidden" value="' . $second . '"', $html );
		$this->assertStringNotContainsString( 'layers-page-restore-submit',
			$this->visit( $editor, $title, $second )->getOutput()->getHTML() );
		$this->assertSame( $second, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		$invalid = $this->visit( $editor, $title, $first, true, [ 'wpbase' => (string)$second ], false )->getOutput();
		$this->assertSame( '', $invalid->getRedirect() );
		$this->assertSame( $second, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );

		$done = $this->visit( $editor, $title, $first, true, [ 'wpbase' => (string)$second ] )->getOutput();
		$this->assertFreshRestoreReturn( $title, $done->getRedirect() );
		$latest = $title->getLatestRevID( IDBAccessObject::READ_LATEST );
		$this->assertSame( [ 'Text two', [ 'presentation' => 'Drawing one', 'notes' => 'Notes two' ] ],
			$this->surfaces( $latest ) );
		$comment = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $latest )->getComment();
		$this->assertSame( 'Restored the layer set “Welcome Slide” from revision ' . $first, $comment->text );

		// Submitting the same form again saves nothing and says the page has changed since it was opened.
		$again = $this->visit( $editor, $title, $first, true, [ 'wpbase' => (string)$second ] )->getOutput();
		$this->assertStringContainsString( '(layers-page-restore-conflict: ' . $title->getPrefixedText() . ')',
			$again->getHTML() );
		$this->assertSame( '', $again->getRedirect() );
		$this->assertSame( $latest, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		// A form for the current revision whose version is no longer offered cannot be restored.
		$current = $this->visit( $editor, $title, $first, true, [ 'wpbase' => (string)$latest ] )->getOutput();
		$this->assertStringContainsString( '(layers-page-restore-unavailable)', $current->getHTML() );
		$this->assertSame( '', $current->getRedirect() );
	}

	public function testFirstSaveFormPreservesItsIntentAndRefusesChangedSetsAndStaleSubmissions(): void {
		[ $title, $first, $second, $editor ] = $this->owner();
		$undo = [ 'undoFirst' => '1' ];
		$unavailable = $this->visit( $editor, $title, $first, false, $undo )->getOutput()->getHTML();
		$this->assertStringContainsString( '(layers-page-undo-first-unavailable)', $unavailable );
		$this->assertStringNotContainsString( '(layers-page-undo-first-submit)', $unavailable );
		// Return only the selected set to its initial content. The other set retains its later edit.
		$restored = $this->visit( $editor, $title, $first, true, [ 'wpbase' => (string)$second ] );
		$restoreMarker = $this->assertFreshRestoreReturn( $title, $restored->getOutput()->getRedirect() );
		$current = $title->getLatestRevID( IDBAccessObject::READ_LATEST );
		$html = $this->visit( $editor, $title, $first, false, $undo )->getOutput()->getHTML();
		$this->assertStringContainsString( 'undoFirst=1', $html );
		$this->assertStringContainsString( '(layers-page-undo-first-submit)', $html );
		$stale = $this->visit( $editor, $title, $first, true, $undo + [ 'wpbase' => (string)$second ] );
		$this->assertStringContainsString( 'layers-page-restore-conflict', $stale->getOutput()->getHTML() );
		$this->assertSame( '', $stale->getOutput()->getRedirect() );
		$this->assertSame( $current, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
		$done = $this->visit( $editor, $title, $first, true, $undo + [ 'wpbase' => (string)$current ] );
		$this->assertNotSame( $restoreMarker,
			$this->assertFreshRestoreReturn( $title, $done->getOutput()->getRedirect() ) );
		$latest = $title->getLatestRevID( IDBAccessObject::READ_LATEST );
		$this->assertSame( [ 'Text two', [ 'notes' => 'Notes two' ] ], $this->surfaces( $latest ) );
		$this->assertSame( $current, $this->getServiceContainer()->getRevisionLookup()
			->getRevisionById( $latest )->getParentId() );
	}

	public function testRestoreReturnUrlFailureCannotPublish(): void {
		[ $title, $first, $second, $editor ] = $this->owner();
		$owner = $this->createMock( Title::class );
		$owner->expects( $this->once() )->method( 'getFullURL' )
			->with( $this->callback( static fn ( array $query ) =>
				isset( $query['layerspostsave'] ) && preg_match( '/^[a-f0-9]{32}$/D', $query['layerspostsave'] ) ) )
			->willThrowException( new \RuntimeException( 'Synthetic restore return URL failure' ) );
		$pilot = $this->getServiceContainer()->getService( 'LayersPageOwnedPilot' );
		$special = new SpecialViewLayersPage( $pilot );
		$context = new RequestContext();
		$context->setUser( $editor );
		$context->setTitle( SpecialViewLayersPage::getTitleFor( 'ViewLayersPage' ) );
		$context->setRequest( new FauxRequest( [], true ) );
		$special->setContext( $context );
		$returnUrl = null;
		$submit = new ReflectionMethod( $special, 'submitRestore' );
		$status = $submit->invokeArgs( $special, [ $pilot->newSurfaceRestore(), $owner, 'Welcome Slide',
			$title->getPrefixedText(), $first, 'presentation', $second, false, &$returnUrl ] );
		$this->assertFalse( $status->isGood() );
		$this->assertNull( $returnUrl );
		$this->assertSame( $second, $title->getLatestRevID( IDBAccessObject::READ_LATEST ) );
	}
}
