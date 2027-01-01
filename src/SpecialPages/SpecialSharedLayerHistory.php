<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\SpecialPages;

use MediaWiki\Extension\Layers\Migration\SharedLayerHistory;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PublicationException;
use MediaWiki\Html\Html;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\MediaWikiServices;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Title\Title;

/** Browse shared saves. Only a confirmed POST against a reviewed owner revision may publish. */
final class SpecialSharedLayerHistory extends SpecialPage {
	private SharedLayerHistory $history;
	private ?Title $owner = null;
	private array $route = [];
	private array $views = [];
	private array $authors = [];
	private array $offers = [];

	public function __construct( PageOwnedPilot $pilot ) {
		// MediaWiki 1.44 and 1.45 check the constructor restriction directly.
		if ( defined( 'MW_VERSION' ) && version_compare( MW_VERSION, '1.46', '<' ) ) {
			parent::__construct( 'SharedLayerHistory', 'read', false );
		} else {
			parent::__construct( 'SharedLayerHistory' );
		}
		$this->history = $pilot->newSharedHistory();
	}

	/** @inheritDoc */
	public function isListed(): bool {
		return false;
	}

	/** @inheritDoc */
	public function getRestriction(): string {
		return 'read';
	}

	/** @inheritDoc */
	public function doesWrites() {
		return true;
	}

	/** @inheritDoc */
	public function execute( $subPage ) {
		$this->setHeaders();
		if ( $this->getRequest()->wasPosted() ) {
			$this->checkReadOnly();
		}
		$out = $this->getOutput();
		$out->getMetadata()->setPreventClickjacking( true );
		$out->disableClientCache();
		$out->setCdnMaxage( 0 );
		$out->setRobotPolicy( 'noindex,nofollow' );
		try {
			if ( $subPage || !$this->userCanExecute( $this->getUser() ) ) {
				throw new \DomainException();
			}
			$html = $this->dispatch();
			if ( $html === null ) {
				return;
			}
			// Admit both sides before exposing any data to the browser.
			if ( $this->views ) {
				$out->addJsConfigVars( 'wgLayersSharedHistoryViews', $this->views );
				$out->addModules( 'ext.layers.sharedHistory' );
			}
			$out->addModuleStyles( 'ext.layers.sharedHistory.styles' );
			$out->addHTML( Html::rawElement( 'div', [ 'class' => 'layers-shared-history' ], $html ) );
			return;
		} catch ( PublicationException $e ) {
			if ( $e->getMessage() === 'layers-edit-conflict' ) {
				$out->addWikiMsg( 'layers-shared-history-changed' );
				return;
			}
		} catch ( \DomainException | \InvalidArgumentException | \JsonException $e ) {
			// All missing, malformed and denied versions share the same public response.
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Shared history unavailable.', [ 'exception' => $e ] );
		}
		$out->addWikiMsg( 'layers-shared-history-unavailable' );
	}

	/**
	 * @param mixed $value Untrusted request value
	 * @return int
	 */
	private static function positive( $value ): int {
		if ( !is_string( $value ) || !preg_match( '/^[1-9][0-9]{0,9}$/D', $value ) || (int)$value > 2147483647 ) {
			throw new \DomainException();
		}
		return (int)$value;
	}

	private function dispatch(): ?string {
		$r = $this->getRequest();
		$owner = $r->getVal( 'owner' );
		$file = $r->getVal( 'file' );
		$slide = $r->getVal( 'slide' );
		if ( count( array_filter( [ $owner, $file, $slide ], 'is_string' ) ) !== 1 ) {
			throw new \DomainException();
		}
		$auth = $this->getAuthority();
		if ( $owner !== null ) {
			$this->owner = Title::newFromText( $owner );
			if ( !$this->owner || $this->owner->getPrefixedDBkey() !== $owner ) {
				throw new \DomainException();
			}
			$rev = self::positive( $r->getVal( 'revid' ) );
			$this->route = [ 'owner' => $owner, 'revid' => $rev ];
			$groups = $this->history->groups( $this->owner, $rev, $auth );
		} else {
			$this->route = $file !== null ? [ 'file' => $file ] : [ 'slide' => $slide ];
			$groups = $this->history->standalone( $file ?? $slide, $file === null, $auth );
		}
		if ( !$groups ) {
			throw new \DomainException();
		}
		if ( $r->getVal( 'restore' ) !== null && $this->owner ) {
			$id = self::positive( $r->getVal( 'restore' ) );
			[ $group ] = SharedLayerHistory::selection( $groups, $id );
			return $this->restore( $group, $id );
		}
		if ( $r->wasPosted() || $r->getVal( 'restore' ) !== null ) {
			throw new \DomainException();
		}
		$ids = $r->getArray( 'versions' );
		if ( $r->getVal( 'compare' ) !== null ) {
			if ( !$ids || count( $ids ) !== 2 ) {
				throw new \DomainException();
			}
			$ids = array_map( [ self::class, 'positive' ], $ids );
			sort( $ids, SORT_NUMERIC );
			if ( $ids[0] === $ids[1] ) {
				throw new \DomainException();
			}
			return $this->showVersions( $groups, $ids );
		}
		if ( $r->getVal( 'view' ) !== null ) {
			return $this->showVersions( $groups, [ self::positive( $r->getVal( 'view' ) ) ] );
		}
		$html = '';
		$creation = null;
		if ( $this->owner ) {
			$creation = $this->history->creation( $this->owner );
			$this->offers = $this->history->offers( $this->owner, $groups, $auth );
			$html .= Html::element( 'h2', [], $this->owner->getPrefixedText() ) .
				Html::element( 'p', [], $this->text( 'intro' ) );
		}
		foreach ( $groups as $group ) {
			$html .= $this->listing( $group, $creation );
		}
		return $html;
	}

	/**
	 * @param string $key Message suffix
	 * @param mixed ...$args Plain text parameters
	 * @return string
	 */
	private function text( string $key, ...$args ): string {
		return $this->msg( 'layers-shared-history-' . $key, ...$args )->text();
	}

	private function date( string $stamp ): string {
		return $this->getLanguage()->userTimeAndDate( $stamp, $this->getUser() );
	}

	private function name( array $group ): string {
		$name = $group['parent'] . ' · ' . $group['label'];
		return $group['pdf'] ? $name . ' · ' . $this->text( 'page', $group['page'] ) : $name;
	}

	private function link( string $text, array $params = [] ): string {
		return Html::element( 'a', [ 'href' => $this->getPageTitle()->getLocalURL( $this->route + $params ) ], $text );
	}

	private function listing( array $group, ?string $creation ): string {
		$older = [];
		$later = [];
		foreach ( $group['versions'] as $row ) {
			if ( $this->owner && ( !$creation || $row['timestamp'] <= $creation ) ) {
				$older[] = $row;
			} else {
				$later[] = $row;
			}
		}
		$name = $this->name( $group );
		$html = Html::element( 'h3', [], $later ? $name : $this->text( 'inherited', $name ) );
		if ( $group['stamp'] ) {
			$html .= Html::element( 'p', [], $this->text( 'upload', $this->date( $group['stamp'] ) ) );
		}
		$html .= Html::openElement( 'form', [ 'method' => 'get', 'action' => $this->getPageTitle()->getLocalURL() ] );
		foreach ( [ 'title' => $this->getPageTitle()->getPrefixedDBkey() ] + $this->route as $key => $value ) {
			$html .= Html::hidden( $key, (string)$value );
		}
		$multiple = count( $group['versions'] ) > 1;
		$compare = $multiple ? Html::element( 'button', [
			'type' => 'submit', 'name' => 'compare', 'value' => '1'
		], $this->text( 'compare' ) ) : '';
		if ( $later ) {
			$html .= $this->table( $later, $multiple );
		}
		if ( $older ) {
			if ( $later ) {
				$html .= Html::element( 'h4', [], $this->text( 'inherited', $name ) );
			}
			$html .= Html::rawElement( 'details', [], Html::element( 'summary', [], $this->text( 'expand' ) ) .
				$this->table( $older, $multiple ) . ( $later ? '' : $compare ) );
		}
		if ( $later ) {
			$html .= $compare;
		}
		return Html::rawElement( 'section', [ 'class' => 'layers-shared-group' ], $html . '</form>' );
	}

	private function author( int $id ): string {
		if ( !$id ) {
			return '';
		}
		if ( !isset( $this->authors[$id] ) ) {
			$user = MediaWikiServices::getInstance()->getUserFactory()->newFromId( $id );
			$this->authors[$id] = $user->isRegistered() && !$user->isHidden() ? $user->getName() : '';
		}
		return $this->authors[$id];
	}

	private function table( array $rows, bool $multiple ): string {
		$headers = '';
		foreach ( [ 'version', 'saved', 'author', 'view' ] as $key ) {
			$headers .= Html::element( 'th', [ 'scope' => 'col' ], $this->text( $key ) );
		}
		$html = '<thead><tr>' . $headers . '</tr></thead><tbody>';
		foreach ( $rows as $row ) {
			$id = $row['id'];
			$check = $multiple ? Html::element( 'input', [
				'type' => 'checkbox', 'name' => 'versions[]', 'value' => $id,
				'aria-label' => $this->text( 'number', $row['revision'] )
			] ) : '';
			$actions = $this->link( $this->text( 'view' ), [ 'view' => $id ] );
			if ( isset( $this->offers[$id] ) ) {
				$actions .= ' · ' . $this->link( $this->text( 'restore' ), [ 'restore' => $id ] );
			}
			$html .= '<tr><td><label>' . $check . ' ' . $row['revision'] . '</label></td>' .
				Html::element( 'td', [], $this->date( $row['timestamp'] ) ) .
				Html::element( 'td', [], $this->author( $row['userId'] ) ) . '<td>' . $actions . '</td></tr>';
		}
		return Html::rawElement( 'table', [ 'class' => 'wikitable' ], $html . '</tbody>' );
	}

	private function figure( string $caption, array $view ): string {
		$this->views[] = $view;
		return Html::rawElement( 'figure', [], Html::element( 'figcaption', [], $caption ) .
			Html::element( 'div', [ 'class' => 'layers-shared-canvas' ] ) );
	}

	private function showVersions( array $groups, array $ids ): string {
		[ $group ] = SharedLayerHistory::selection( $groups, $ids[0] );
		$html = Html::element( 'h2', [], $this->name( $group ) );
		if ( $group['stamp'] ) {
			$html .= Html::element( 'p', [], $this->text( 'upload', $this->date( $group['stamp'] ) ) );
		}
		$pair = '';
		foreach ( $ids as $i => $id ) {
			[ , $row ] = SharedLayerHistory::selection( [ $group ], $id );
			$view = $this->owner ?
				$this->history->view( $this->owner, $this->route['revid'], $id, $this->getAuthority() ) :
				$this->history->standaloneView( reset( $this->route ), isset( $this->route['slide'] ), $id,
					$this->getAuthority() );
			$label = count( $ids ) > 1 ? $this->text( $i ? 'later' : 'earlier' ) . ' · ' : '';
			$pair .= $this->figure( $label . $this->text( 'number', $row['revision'] ) . ' · ' .
				$this->date( $row['timestamp'] ), $view );
		}
		return $html . Html::rawElement( 'div', [ 'class' => count( $ids ) > 1 ? 'layers-shared-pair' : '' ],
			$pair ) . $this->link( $this->text( 'back' ) );
	}

	private function restore( array $group, int $id ): ?string {
		$owner = $this->owner;
		$rev = $this->route['revid'];
		$auth = $this->getAuthority();
		$r = $this->getRequest();
		$action = $this->route + [ 'restore' => $id ];
		if ( $r->wasPosted() ) {
			$base = self::positive( $r->getVal( 'base' ) );
			$token = $r->getSession()->getToken( __CLASS__ . ":$rev:$id:$base" );
			if ( !$token->match( $r->getText( 'token' ) ) ) {
				throw new \DomainException();
			}
			if ( $this->getUser()->pingLimiter( 'editlayers-save' ) ) {
				$this->getOutput()->addWikiMsg( 'actionthrottledtext' );
				return null;
			}
			$this->history->restore( $owner, $rev, $id, $base, $auth );
			$this->getOutput()->redirect( $owner->getFullURL( [ 'action' => 'history' ] ) );
			return null;
		}
		$plan = $this->history->prepare( $owner, $rev, $id, $auth );
		if ( !$plan ) {
			throw new \DomainException();
		}
		$html = Html::element( 'h2', [], $this->text( 'question', $plan['version'], $this->name( $group ),
			$owner->getPrefixedText() ) ) . Html::element( 'p', [], $this->text( 'scope' ) );
		if ( $group['pdf'] ) {
			$html .= Html::element( 'p', [], $this->text( 'pdf' ) );
		}
		foreach ( $plan['selected'] as $key => $selected ) {
			if ( $group['pdf'] ) {
				$html .= Html::element( 'h3', [], $this->text( 'page', $selected->source->page ) );
			}
			$left = $this->history->render( $this->route['owner'], $plan['baseRevisionId'],
				$plan['current'][$key], $auth );
			$right = $this->history->render( $this->route['owner'], $rev, $selected, $auth );
			$html .= Html::rawElement( 'div', [ 'class' => 'layers-shared-pair' ],
				$this->figure( $this->text( 'current' ), $left ) . $this->figure( $this->text( 'selected' ), $right ) );
		}
		$base = $plan['baseRevisionId'];
		$token = $r->getSession()->getToken( __CLASS__ . ":$rev:$id:$base" );
		return $html . Html::rawElement( 'form', [ 'method' => 'post', 'class' => 'layers-shared-actions',
			'action' => $this->getPageTitle()->getLocalURL( $action ) ],
			Html::hidden( 'base', (string)$base ) . Html::hidden( 'token', $token->toString() ) .
			Html::element( 'button', [ 'type' => 'submit' ], $this->text( 'confirm' ) ) .
			$this->link( $this->msg( 'cancel' )->text() ) );
	}
}
