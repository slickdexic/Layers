<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\MediaWikiServices;

/** What a publication changed, for the page history when the editor gives no summary. */
final class DrawingAutoSummary {

	/**
	 * @param \stdClass[] $stored The base revision's stored members
	 * @param \stdClass $document Canonical proposed document
	 * @return array[] Message key followed by its parameters, one per change
	 */
	public static function changes( array $stored, \stdClass $document ): array {
		$before = self::sets( $stored );
		$after = self::sets( $document->surfaces );
		$matched = self::matchRetainedSets( $before, $after );
		$changes = [];
		foreach ( $after as $key => $members ) {
			// Fall back to the set key when all old pages were replaced in a single Save.
			$old = $matched[$key] ?? $before[$key] ?? [];
			if ( !isset( $matched[$key] ) ) {
				unset( $before[$key] );
			}
			$surface = reset( $members );
			$label = (string)$surface->label;
			if ( !$old ) {
				$changes[] = [ 'layers-autosummary-added', $label ];
				continue;
			}
			$oldLabel = (string)reset( $old )->label;
			if ( $oldLabel !== $label ) {
				$changes[] = [ 'layers-autosummary-renamed', $oldLabel, $label ];
			}
			if ( $surface->kind === 'pdf' ) {
				$pages = self::changedPages( $old, $members );
				if ( $pages ) {
					$changes[] = [ count( $pages ) === 1 ? 'layers-autosummary-pdf-page' :
						'layers-autosummary-pdf-pages', $label, self::ranges( $pages ) ];
				}
			} elseif ( self::edited( reset( $old ), $surface ) ) {
				$changes[] = [ 'layers-autosummary-edited', $label ];
			}
		}
		foreach ( $before as $members ) {
			$changes[] = [ 'layers-autosummary-removed', (string)reset( $members )->label ];
		}
		return $changes;
	}

	/**
	 * A rename can free the old name for another set in this Save. Pair retained members
	 * before matching on names, leaving only unmatched sets in $before.
	 */
	private static function matchRetainedSets( array &$before, array $after ): array {
		$origins = [];
		foreach ( $before as $key => $members ) {
			foreach ( array_keys( $members ) as $id ) {
				$origins[$id] = $key;
			}
		}
		$matched = [];
		foreach ( $after as $key => $members ) {
			foreach ( $members as $id => $member ) {
				$origin = $origins[$id] ?? null;
				$old = $before[$origin][$id] ?? null;
				if ( $old && ( $origin === $key || ( $member->kind === 'pdf' && $old->kind === 'pdf' &&
					LayerSetIdentity::scope( $old ) === LayerSetIdentity::scope( $member ) ) ) ) {
					$matched[$key] = $before[$origin];
					unset( $before[$origin] );
					break;
				}
			}
		}
		return $matched;
	}

	/** @return array<string,array<string,\stdClass>> Members by set and stable ID. */
	private static function sets( array $surfaces ): array {
		$sets = [];
		foreach ( $surfaces as $surface ) {
			$key = $surface->kind === 'pdf' ? LayerSetIdentity::key( $surface ) : 'id:' . $surface->id;
			$sets[$key][$surface->id] = $surface;
		}
		return $sets;
	}

	private static function edited( \stdClass $old, \stdClass $surface ): bool {
		$unlabelled = clone $surface;
		$unlabelled->label = $old->label;
		return JsonSnapshotCodec::encode( $unlabelled ) !== JsonSnapshotCodec::encode( $old );
	}

	/** @return int[] Include both page numbers if a member moved. */
	private static function changedPages( array $old, array $members ): array {
		$pages = [];
		foreach ( $members as $id => $surface ) {
			if ( isset( $old[$id] ) && !self::edited( $old[$id], $surface ) ) {
				unset( $old[$id] );
				continue;
			}
			$pages[$surface->source->page] = true;
		}
		foreach ( $old as $surface ) {
			$pages[$surface->source->page] = true;
		}
		ksort( $pages, SORT_NUMERIC );
		return array_keys( $pages );
	}

	/** @return string[] Compact sorted page numbers without including unchanged gaps. */
	private static function ranges( array $pages ): array {
		$ranges = [];
		$start = $pages[0];
		foreach ( $pages as $i => $page ) {
			if ( ( $pages[$i + 1] ?? null ) !== $page + 1 ) {
				$ranges[] = $start === $page ? (string)$page : "{$start}–{$page}";
				$start = $pages[$i + 1] ?? null;
			}
		}
		return $ranges;
	}

	/**
	 * @param \stdClass[] $stored
	 * @param \stdClass $document
	 * @return string Summary in the wiki's content language, or '' when no layer set changed
	 */
	public static function text( array $stored, \stdClass $document ): string {
		$parts = [];
		foreach ( self::changes( $stored, $document ) as $change ) {
			$key = array_shift( $change );
			if ( is_array( $change[1] ?? null ) ) {
				$change[1] = MediaWikiServices::getInstance()->getContentLanguage()->listToText( $change[1] );
			}
			$parts[] = wfMessage( $key )->plaintextParams( $change )->inContentLanguage()->text();
		}
		return implode( wfMessage( 'semicolon-separator' )->inContentLanguage()->text(), $parts );
	}
}
