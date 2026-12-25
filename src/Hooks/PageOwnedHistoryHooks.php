<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Hook\HistoryToolsHook;
use MediaWiki\Hook\PageHistoryLineEndingHook;
use MediaWiki\Linker\LinkRenderer;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Title\Title;

/** Permission-checked exact-revision links in the native page history. */
class PageOwnedHistoryHooks implements PageHistoryLineEndingHook, HistoryToolsHook {
	private PageOwnedPilot $pilot;
	private LinkRenderer $links;

	public function __construct( PageOwnedPilot $pilot, LinkRenderer $links ) {
		$this->pilot = $pilot;
		$this->links = $links;
	}

	/**
	 * Core's undo link restores page text only. A layer edit gets one link per changed set,
	 * targeting its prior version or the confirmation for undoing its first save.
	 * @inheritDoc
	 */
	public function onHistoryTools( $revRecord, &$links, $prevRevRecord, $userIdentity ) {
		if ( !$prevRevRecord && !$revRecord->hasSlot( PageRevisionWriter::SLOT ) ) {
			return true;
		}
		if ( !$prevRevRecord && $revRecord->getParentId() ) {
			$prevRevRecord = \MediaWiki\MediaWikiServices::getInstance()->getRevisionLookup()
				->getRevisionById( $revRecord->getParentId() );
			if ( !$prevRevRecord ) {
				return true;
			}
		}
		if ( !self::changedDrawings( $revRecord, $prevRevRecord ) ) {
			return true;
		}
		unset( $links['mw-undo'] );
		try {
			$authority = RequestContext::getMain()->getAuthority();
			$owner = Title::newFromLinkTarget( $revRecord->getPageAsLinkTarget() );
			if ( !$authority->getUser()->isRegistered() || !$authority->probablyCan( 'edit', $owner ) ||
				!$authority->isAllowed( 'editlayers' ) ) {
				return true;
			}
			$context = RequestContext::getMain();
			$targets = $this->pilot->getHistoryUndoTargets( $owner, $prevRevRecord, $revRecord, $authority );
			foreach ( $targets as $change ) {
				$query = [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => $change['revid'],
					'surface' => $change['id'] ];
				if ( $change['first'] ) {
					$query['undoFirst'] = 1;
				}
				$links['layers-undo-' . $change['id']] = $this->links->makeKnownLink(
					SpecialPage::getTitleFor( 'ViewLayersPage' ),
					$context->msg( 'layers-page-history-undo', $change['label'] )->text(),
					[ 'class' => 'layers-history-undo-link' ],
					$query ) . self::mediaSuffix( $context, $change );
			}
		} catch ( \DomainException $e ) {
			// Hidden drawings offer nothing to undo.
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned history tools failed.', [ 'exception' => $e ] );
		}
		return true;
	}

	/**
	 * @param \MediaWiki\Revision\RevisionRecord $new
	 * @param \MediaWiki\Revision\RevisionRecord|null $old
	 * @return bool Whether the two revisions hold different drawings documents
	 */
	private static function changedDrawings( $new, $old ): bool {
		$has = $new->hasSlot( PageRevisionWriter::SLOT );
		$had = $old && $old->hasSlot( PageRevisionWriter::SLOT );
		if ( !$has && !$had ) {
			return false;
		}
		return !$has || !$had ||
			$new->getSlot( PageRevisionWriter::SLOT )->getSha1() !==
			$old->getSlot( PageRevisionWriter::SLOT )->getSha1();
	}

	/**
	 * Keep the suffix outside the existing link and escape the translated text once.
	 * @param \MediaWiki\Context\IContextSource $context
	 * @param array $surface Authorized history link data
	 * @return string
	 */
	private static function mediaSuffix( $context, array $surface ): string {
		$kind = $surface['kind'] ?? null;
		if ( !isset( $surface['parent'] ) ) {
			return $kind === 'slide' ? ' ' . $context->msg( 'layers-page-history-slide' )->escaped() : '';
		}
		$key = match ( $kind ) {
			'image' => 'layers-page-history-image',
			'pdf' => 'layers-page-history-pdf',
			'slide' => 'layers-page-history-named-slide'
		};
		return ' ' . $context->msg( $key )->plaintextParams( $surface['parent'] )->escaped();
	}

	/** @inheritDoc */
	public function onPageHistoryLineEnding( $historyAction, &$row, &$s, &$classes, &$attribs ) {
		try {
			$owner = $historyAction->getTitle();
			$revisionId = (int)$row->rev_id;
			$surfaces = $this->pilot->getChangedHistorySurfaces( $owner, $revisionId,
				$historyAction->getAuthority() );
			$extra = '';
			foreach ( $surfaces as $surface ) {
				$label = $historyAction->msg( 'layers-page-history-link', $surface['label'] )->text();
				$extra .= ' ' . $this->links->makeKnownLink( SpecialPage::getTitleFor( 'ViewLayersPage' ),
					$label, [ 'class' => 'layers-history-view-link' ], [
						'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId, 'surface' => $surface['id']
					] ) . self::mediaSuffix( $historyAction, $surface );
			}
			if ( $extra !== '' ) {
				$historyAction->getOutput()->addModuleStyles( 'ext.layers.history.styles' );
			}
			$s .= $extra;
			foreach ( $surfaces as $surface ) {
				if ( preg_match( '/^m[0-9a-f]{24}$/D', $surface['id'] ) ) {
					$history = $this->pilot->newSharedHistory();
					if ( $history->groups( $owner, $revisionId, $historyAction->getAuthority() ) ) {
						$s .= ' ' . $this->links->makeKnownLink( SpecialPage::getTitleFor( 'SharedLayerHistory' ),
							$historyAction->msg( 'layers-shared-history-link' )->text(),
							[ 'class' => 'layers-shared-history-link' ],
							[ 'owner' => $owner->getPrefixedDBkey(), 'revid' => $revisionId ] );
					}
					break;
				}
			}
		} catch ( \DomainException $e ) {
			// Denied/hidden/missing snapshots expose no surface labels or links.
		} catch ( \Throwable $e ) {
			LoggerFactory::getInstance( 'Layers' )->error( 'Page-owned history navigation failed.',
				[ 'exception' => $e ] );
		}
	}
}
