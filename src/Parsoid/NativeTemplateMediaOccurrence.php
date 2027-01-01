<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Parsoid;

use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\DomSourceRange;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Text;
use Wikimedia\Parsoid\Ext\DOMDataUtils;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Ext\WTUtils;
use Wikimedia\Parsoid\NodeData\TemplateInfo;

/** One complete saved root template invocation and all its native media occurrences. */
final class NativeTemplateMediaOccurrence {

	private const MAX_GROUP_BYTES = 65536;
	private const MAX_GROUP_MEMBERS = 1000;
	private const MAX_PANEL_DEPTH = 16;
	private const PANEL_CLASS_PATTERN = '[A-Za-z0-9_-]+(?: [A-Za-z0-9_-]+)*';

	/**
	 * @param string $source
	 * @param Title $template
	 * @param int|null $revisionId
	 * @param Element[] $hosts
	 * @param Element[] $members
	 */
	private function __construct(
		public readonly string $source,
		public readonly Title $template,
		public readonly ?int $revisionId,
		public readonly array $hosts,
		private readonly array $members
	) {
	}

	public static function fromNative( Element $container, string $main, bool $requireResolved = true ): ?self {
		if ( !WTUtils::fromTemplatedContent( $container ) ) {
			return null;
		}
		for ( $node = $container; $node instanceof Element; $node = $node->parentNode ) {
			$about = $node->getAttribute( 'about' ) ?? '';
			if ( !preg_match( '/\A#mwt[0-9]+\z/D', $about ) ) {
				continue;
			}
			$root = $node;
			$previous = self::previousMember( $root );
			while ( $previous && $previous->getAttribute( 'about' ) === $about ) {
				$root = $previous;
				$previous = self::previousMember( $root );
			}
			if ( !DOMUtils::hasTypeOf( $root, 'mw:Transclusion' ) ) {
				continue;
			}
			$range = DOMDataUtils::getDataParsoidIfExists( $root )?->dsr;
			if ( !$range instanceof DomSourceRange || $range->source === null ||
				$range->source->getSrcText() !== $main || !is_int( $range->start ) || !is_int( $range->end ) ||
				$range->start < 0 || $range->end <= $range->start || $range->end > strlen( $main ) ) {
				continue;
			}
			return self::group( $root, $container, $about, $range->substr(), $requireResolved );
		}
		return null;
	}

	private static function group( Element $root, Element $container, string $about, string $source,
		bool $requireResolved
	): ?self {
		$parts = DOMDataUtils::getDataMwIfExists( $root )?->parts ?? [];
		$info = count( $parts ) === 1 ? reset( $parts ) : null;
		if ( !$info instanceof TemplateInfo || $info->func !== null ||
			!in_array( $info->type, [ null, 'template' ], true ) || !is_string( $info->href ) ||
			!str_starts_with( $info->href, './' ) || !str_starts_with( $source, '{{' ) ||
			str_starts_with( $source, '{{{' ) || !str_ends_with( $source, '}}' ) ) {
			return null;
		}
		$template = Title::newFromText( rawurldecode( substr( $info->href, 2 ) ) );
		if ( !$template || !$template->inNamespace( NS_TEMPLATE ) || $template->hasFragment() ||
			$template->isExternal() ) {
			return null;
		}
		$resolved = $info->resolvedTitle;
		$resolvedTitle = is_string( $resolved ) && str_starts_with( $resolved, './' ) ?
			Title::newFromText( rawurldecode( substr( $resolved, 2 ) ) ) : null;
		if ( $requireResolved && ( !$resolvedTitle || !is_int( $info->resolvedRevId ) || $info->resolvedRevId < 1 ) ) {
			return null;
		}
		if ( $resolvedTitle && !$resolvedTitle->equals( $template ) ) {
			return null;
		}
		$tree = $root;
		while ( $tree->parentNode !== null ) {
			$tree = $tree->parentNode;
		}
		$members = DOMCompat::querySelectorAll( $tree, '[about="' . $about . '"]' );
		$members = is_array( $members ) ? $members : iterator_to_array( $members, false );
		if ( !$members || $members[0] !== $root ) {
			return null;
		}
		$hosts = [];
		$previous = null;
		// Account for the entire native about forest, including any whitespace-separated members.
		foreach ( $members as $node ) {
			if ( $node->parentNode !== $root->parentNode ||
				( $previous !== null && self::previousMember( $node ) !== $previous ) ) {
				return null;
			}
			$previous = $node;
			if ( self::isMedia( $node ) ) {
				$hosts[] = $node;
			}
			foreach ( DOMCompat::querySelectorAll( $node, 'figure[typeof], span[typeof]' ) as $child ) {
				if ( self::isMedia( $child ) ) {
					$hosts[] = $child;
				}
			}
			if ( count( $hosts ) > 100 ) {
				return null;
			}
		}
		return in_array( $container, $hosts, true ) ?
			new self( $source, $template, $info->resolvedRevId, $hosts, $members ) : null;
	}

	/**
	 * Prove the native plain-text gaps between top-level media hosts.
	 * The text is only corroborating evidence; hosts and expanded rows still
	 * require their independent reciprocal option/file matching.
	 * @return string[]|null
	 */
	public function plainProseGaps(): ?array {
		if ( count( $this->members ) > self::MAX_GROUP_MEMBERS ) {
			return null;
		}
		$gaps = [ '' ];
		$hostIndex = 0;
		$bytes = 0;
		foreach ( $this->members as $member ) {
			if ( ( $this->hosts[$hostIndex] ?? null ) === $member ) {
				$hostIndex++;
				$gaps[] = '';
				continue;
			}
			if ( !in_array( DOMUtils::nodeName( $member ), [ 'p', 'span' ], true ) ||
				WTUtils::isLiteralHTMLNode( $member ) ||
				!in_array( $member->getAttribute( 'typeof' ) ?? '', [ '', 'mw:Transclusion' ], true ) ||
				array_diff( array_keys( MediaAdornment::attributes( $member ) ),
					// Parsoid's transient object ID is erased when native node data is serialized.
					[ 'about', 'typeof', 'data-mw', 'data-parsoid', 'data-object-id' ] ) ) {
				return null;
			}
			$text = '';
			foreach ( DOMUtils::childNodes( $member ) as $child ) {
				if ( !$child instanceof Text ) {
					return null;
				}
				$bytes += strlen( $child->data );
				if ( $bytes > self::MAX_GROUP_BYTES ) {
					return null;
				}
				$text .= $child->data;
			}
			$gaps[$hostIndex] .= "\n" . $text;
		}
		return $hostIndex === count( $this->hosts ) ? self::normalizeProseGaps( $gaps ) : null;
	}

	/**
	 * The complete independently preprocessed invocation may have literal prose
	 * between its file occurrences. Reject markup, strip markers and partial
	 * or overlapping rows before comparing it to the native group.
	 * @return string[]|null
	 */
	public static function expandedProseGaps( string $text, array $rows ): ?array {
		$gaps = self::expandedGaps( $text, $rows );
		return $gaps === null ? null : self::normalizeProseGaps( $gaps );
	}

	/** @return string[]|null All source gaps, with ordered, complete media row ranges. */
	private static function expandedGaps( string $text, array $rows ): ?array {
		if ( strlen( $text ) > self::MAX_GROUP_BYTES ) {
			return null;
		}
		$gaps = [];
		$position = 0;
		foreach ( $rows as $row ) {
			if ( $row['start'] < $position || $row['length'] <= 0 ||
				$row['start'] + $row['length'] > strlen( $text ) ) {
				return null;
			}
			$gaps[] = substr( $text, $position, $row['start'] - $position );
			$position = $row['start'] + $row['length'];
		}
		$gaps[] = substr( $text, $position );
		return $gaps;
	}

	/**
	 * Prove the entire literal panel structure of a native transclusion.
	 * Only ordinary divs, static class attributes, whitespace and the already
	 * enumerated media hosts are admitted. The structure is corroboration;
	 * individual rows and hosts must still be matched independently.
	 */
	public function literalPanelShape(): ?array {
		$shape = [];
		$hostIndex = $nodes = $bytes = 0;
		foreach ( $this->members as $member ) {
			if ( !$this->appendPanelShape( $member, $shape, $hostIndex, $nodes, $bytes, 0 ) ) {
				return null;
			}
		}
		return $hostIndex === count( $this->hosts ) && count( $shape ) > $hostIndex ? $shape : null;
	}

	private function appendPanelShape( Element $element, array &$shape, int &$hostIndex, int &$nodes,
		int &$bytes, int $depth
	): bool {
		if ( ++$nodes > self::MAX_GROUP_MEMBERS || $depth > self::MAX_PANEL_DEPTH ) {
			return false;
		}
		if ( ( $this->hosts[$hostIndex] ?? null ) === $element ) {
			$shape[] = [ 'media' ];
			$hostIndex++;
			return true;
		}
		if ( DOMUtils::nodeName( $element ) !== 'div' || !WTUtils::isLiteralHTMLNode( $element ) ) {
			return false;
		}
		$attributes = MediaAdornment::attributes( $element );
		$allowed = [ 'class', 'data-parsoid', 'data-object-id' ];
		if ( $depth === 0 ) {
			$allowed = array_merge( $allowed, [ 'about', 'typeof', 'data-mw' ] );
		}
		if ( array_diff( array_keys( $attributes ), $allowed ) ||
			!in_array( $attributes['typeof'] ?? '', [ '', 'mw:Transclusion' ], true ) ) {
			return false;
		}
		$class = $attributes['class'] ?? null;
		if ( $class !== null && !self::validPanelClass( $class ) ) {
			return false;
		}
		$shape[] = [ 'div', $class ];
		foreach ( DOMUtils::childNodes( $element ) as $child ) {
			if ( $child instanceof Text ) {
				$bytes += strlen( $child->data );
				if ( ++$nodes > self::MAX_GROUP_MEMBERS || $bytes > self::MAX_GROUP_BYTES ||
					!preg_match( '/\A[ \t\r\n]*\z/D', $child->data ) ) {
					return false;
				}
			} elseif ( !$child instanceof Element ||
				!$this->appendPanelShape( $child, $shape, $hostIndex, $nodes, $bytes, $depth + 1 )
			) {
				return false;
			}
		}
		$shape[] = [ '/div' ];
		return true;
	}

	/**
	 * Account for every complete media row and literal panel tag in the
	 * independently preprocessed invocation. Do not parse or interpret opaque
	 * fragments, comments, arbitrary attributes, or malformed HTML.
	 */
	public static function expandedPanelShape( string $text, array $rows ): ?array {
		$gaps = self::expandedGaps( $text, $rows );
		if ( $gaps === null ) {
			return null;
		}
		$shape = [];
		$depth = $panels = 0;
		$tag = '<div(?: class="(' . self::PANEL_CLASS_PATTERN . ')")?>';
		foreach ( $gaps as $index => $gap ) {
			if ( $index > 0 ) {
				$shape[] = [ 'media' ];
			}
			// Capture only complete supported tags; any other bytes must be whitespace.
			$tokens = preg_split( '~(<div(?: class="' . self::PANEL_CLASS_PATTERN . '")?>|</div>)~',
				$gap, -1, PREG_SPLIT_DELIM_CAPTURE );
			if ( $tokens === false ) {
				return null;
			}
			foreach ( $tokens as $token ) {
				if ( preg_match( '/\A[ \t\r\n]*\z/D', $token ) ) {
					continue;
				}
				if ( $token === '</div>' ) {
					if ( --$depth < 0 ) {
						return null;
					}
					$shape[] = [ '/div' ];
				} elseif ( preg_match( '~\A' . $tag . '\z~D', $token, $match ) ) {
					$class = $match[1] ?? null;
					if ( ++$depth > self::MAX_PANEL_DEPTH || ++$panels > self::MAX_GROUP_MEMBERS ||
						( $class !== null && !self::validPanelClass( $class ) ) ) {
						return null;
					}
					$shape[] = [ 'div', $class ];
				} else {
					return null;
				}
			}
		}
		return $depth === 0 && $panels > 0 ? $shape : null;
	}

	private static function validPanelClass( string $class ): bool {
		return strlen( $class ) <= 256 && preg_match( '/\A' . self::PANEL_CLASS_PATTERN . '\z/D', $class );
	}

	/** Compare ordinary Unicode text without treating parser syntax as prose. */
	private static function normalizeProseGaps( array $gaps ): ?array {
		$normalized = [];
		foreach ( $gaps as $gap ) {
			if ( !preg_match( '/\A[\p{L}\p{M}\p{N} \t\r\n.,!?()\-–—]*\z/uD', $gap ) ) {
				return null;
			}
			$normalized[] = trim( preg_replace( '/[ \t\r\n]+/', ' ', $gap ) );
		}
		return array_filter( $normalized, static fn ( $gap ) => $gap !== '' ) ? $normalized : null;
	}

	/** Native group members may be separated by insignificant whitespace only. */
	private static function previousMember( Element $node ): ?Element {
		$previous = $node->previousSibling;
		while ( $previous instanceof Text && trim( $previous->data ) === '' ) {
			$previous = $previous->previousSibling;
		}
		return $previous instanceof Element ? $previous : null;
	}

	private static function isMedia( Element $node ): bool {
		return in_array( DOMUtils::nodeName( $node ), [ 'figure', 'span' ], true ) &&
			DOMUtils::matchTypeOf( $node, '#^mw:File(?:/|$)#' ) !== null && !WTUtils::isLiteralHTMLNode( $node );
	}
}
