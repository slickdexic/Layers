<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\SpecialPages;

use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageSurfaceRestore;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Html\Html;
use MediaWiki\HTMLForm\HTMLForm;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Status\Status;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Exact-revision read-only viewer entry, with a restore action for editors. */
class SpecialViewLayersPage extends SpecialPage {
	private const RESTORE_ERRORS = [
		'layers-edit-conflict' => 'layers-page-restore-conflict',
		'layers-edit-filtered' => 'layers-edit-filtered'
	];

	private PageOwnedPilot $pilot;

	/** @param PageOwnedPilot $pilot Shared native pilot composition */
	public function __construct( PageOwnedPilot $pilot ) {
		parent::__construct( 'ViewLayersPage' );
		$this->pilot = $pilot;
	}

	/** @inheritDoc */
	public function isListed(): bool {
		return false;
	}

	/** @inheritDoc */
	public function getDescription() {
		return $this->msg( 'layers-page-history-title' );
	}

	/** @inheritDoc */
	public function execute( $subPage ) {
		$this->setHeaders();
		$out = $this->getOutput();
		$out->disableClientCache();
		$out->setCdnMaxage( 0 );
		$out->setRobotPolicy( 'noindex,nofollow' );
		$request = $this->getRequest();
		try {
			// Reject coercion/truncation: an explicit positive revision is required.
			$revision = $request->getVal( 'revid' );
			$owner = $request->getVal( 'owner' );
			$surface = $request->getVal( 'surface' );
			if ( !is_string( $revision ) || !preg_match( '/^[1-9][0-9]{0,9}$/D', $revision ) ||
				(float)$revision > 2147483647 || !is_string( $owner ) || !is_string( $surface ) ||
				( $subPage !== null && $subPage !== '' )
			) {
				throw new \DomainException( 'layers-revision-unavailable' );
			}
			if ( !( new RateLimiter() )->checkRateLimit( $this->getUser(), 'info' ) ) {
				$out->setStatusCode( 429 );
				$out->addWikiMsg( 'layers-rate-limited' );
				return;
			}
			$init = $this->pilot->prepareViewer( $owner, (int)$revision, $surface, $this->getAuthority() );
		} catch ( \DomainException $e ) {
			$out->addWikiMsg( 'layers-revision-unavailable' );
			return;
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned historical view initialization failed.',
				[ 'exception' => $e ] );
			$out->addWikiMsg( 'layers-revision-unavailable' );
			return;
		}
		$out->setPageTitle( $this->msg( 'layers-page-history-title' )->text() );
		$out->addJsConfigVars( 'wgLayersRevisionView', $init );
		$out->addModules( 'ext.layers.history' );
		$out->addHTML( '<div id="layers-history-container"></div>' );
		$this->showRestore( $owner, (int)$revision, $surface );
	}

	/**
	 * Offer editors to make this earlier version the drawing's current version.
	 * @param string $owner
	 * @param int $revisionId
	 * @param string $surfaceId
	 */
	private function showRestore( string $owner, int $revisionId, string $surfaceId ): void {
		$out = $this->getOutput();
		$restore = $this->pilot->newSurfaceRestore();
		$request = $this->getRequest();
		$undoFirst = $request->getVal( 'undoFirst' ) === '1';
		$offer = $restore->prepare( $owner, $revisionId, $surfaceId, $this->getAuthority(), $undoFirst );
		if ( !$offer ) {
			if ( $request->wasPosted() ) {
				// A form opened against an older current revision: say so, as the submit callback would have.
				$title = Title::newFromText( $owner );
				$base = $request->getInt( 'wpbase' );
				$stale = $title && $base > 0 && $base !== $title->getLatestRevID( IDBAccessObject::READ_LATEST );
				$out->addModuleStyles( 'mediawiki.codex.messagebox.styles' );
				$out->addHTML( Html::errorBox( $stale ?
					$this->msg( 'layers-page-restore-conflict', $title->getPrefixedText() )->parse() :
					$this->msg( 'layers-page-restore-unavailable' )->parse() ) );
			} elseif ( $undoFirst ) {
				$out->addWikiMsg( 'layers-page-undo-first-unavailable' );
			}
			return;
		}
		$ownerTitle = $offer['owner'];
		$action = [ 'owner' => $owner, 'revid' => $revisionId, 'surface' => $surfaceId ];
		if ( $undoFirst ) {
			$action['undoFirst'] = 1;
		}
		$intro = $undoFirst ? $this->msg( 'layers-page-undo-first-intro' )->plaintextParams( $offer['label'] ) :
			$this->msg( 'layers-page-restore-intro' )->plaintextParams( $offer['label'] )
				->params( $ownerTitle->getPrefixedText() );
		$form = HTMLForm::factory( 'codex', [
			'base' => [ 'type' => 'hidden', 'default' => (string)$offer['baseRevisionId'] ]
		], $this->getContext() );
		$returnUrl = null;
		$form->setMethod( 'post' )
			->setAction( $this->getPageTitle()->getLocalURL( $action ) )
			->setPreHtml( $intro->parseAsBlock() )
			->setSubmitTextMsg( $undoFirst ? 'layers-page-undo-first-submit' : 'layers-page-restore-submit' )
			->setSubmitCallback( function ( array $data ) use (
				$restore, $offer, $owner, $revisionId, $surfaceId, $undoFirst, &$returnUrl
			) {
				return $this->submitRestore( $restore, $offer['owner'], $offer['label'], $owner, $revisionId,
					$surfaceId, (int)$data['base'], $undoFirst, $returnUrl );
			} );
		if ( $form->show() === true && $returnUrl !== null ) {
			$out->redirect( $returnUrl );
		}
	}

	/**
	 * @param PageSurfaceRestore $restore
	 * @param Title $ownerTitle Admitted current owner
	 * @param string $label
	 * @param string $owner
	 * @param int $revisionId
	 * @param string $surfaceId
	 * @param int $baseRevisionId
	 * @param bool $undoFirst
	 * @param string|null &$returnUrl Set only after native publication succeeds
	 * @return Status|true
	 */
	private function submitRestore( PageSurfaceRestore $restore, Title $ownerTitle, string $label, string $owner,
		int $revisionId, string $surfaceId, int $baseRevisionId, bool $undoFirst, ?string &$returnUrl
	) {
		if ( $this->getUser()->pingLimiter( 'editlayers-save' ) ) {
			return Status::newFatal( 'actionthrottledtext' );
		}
		try {
			// Prepare the native returns before publication so URL or entropy failure cannot follow a save.
			$preparedReturn = $ownerTitle->getFullURL( [ 'layerspostsave' => bin2hex( random_bytes( 16 ) ) ] );
			$ordinaryReturn = $ownerTitle->getFullURL();
			// No automatic retry: a stale form fails the base-revision check.
			$summaryKey = $undoFirst ? 'layers-page-undo-first-summary' : 'layers-page-restore-summary';
			$summary = $this->msg( $summaryKey )
				->plaintextParams( $label )->numParams( $revisionId )->inContentLanguage()->text();
			$savedRevision = $restore->restore( $owner, $revisionId, $surfaceId, $baseRevisionId,
				$this->getAuthority(), $summary, $undoFirst );
		} catch ( PublicationException $e ) {
			return Status::newFatal( self::RESTORE_ERRORS[$e->getMessage()] ?? 'layers-page-restore-unavailable',
				$ownerTitle->getPrefixedText() );
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned drawing restore failed.',
				[ 'exception' => $e ] );
			return Status::newFatal( 'layers-page-restore-unavailable' );
		}
		$returnUrl = $savedRevision > $baseRevisionId ? $preparedReturn : $ordinaryReturn;
		return true;
	}
}
