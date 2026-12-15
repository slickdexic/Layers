<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Fields;

use MediaWiki\Parser\PPFrame;
use MediaWiki\Parser\PPNode;
use MediaWiki\Title\Title;

/**
 * Walk direct template calls and their argument lists. Never expand a template,
 * parameter, parser function or extension tag to manufacture a field.
 */
final class TemplateFieldExtractor {
	private const KEYS = [ 'stepkey', 'stepid', 'instancekey' ];
	private const MAX_CALLS = 256;
	private const MAX_PARTS = 2048;
	private const MAX_DEPTH = 12;

	private PPFrame $frame;
	private int $calls = 0;
	private int $parts = 0;

	public function __construct( PPFrame $frame ) {
		$this->frame = $frame;
	}

	/**
	 * Count siblings before assigning identities, including rows that cannot
	 * supply any values. A partial scan could turn a duplicate into a match.
	 *
	 * @throws \OverflowException
	 */
	public function extract( PPNode $container, int $depth = 0, bool $instances = false ): array {
		$nodes = $container->getChildrenOfType( 'template' );
		$this->calls += $nodes->getLength();
		if ( $this->calls > self::MAX_CALLS || $depth > self::MAX_DEPTH ) {
			throw new \OverflowException();
		}
		$rows = [];
		$counts = [];
		$keys = [];
		for ( $i = 0; $i < $nodes->getLength(); $i++ ) {
			$node = $nodes->item( $i );
			$name = $this->literal( $node->getChildrenOfType( 'title' )->item( 0 ) );
			if ( !$name || strpbrk( $name, '#:' ) !== false ) {
				continue;
			}
			$title = Title::newFromText( $name, NS_TEMPLATE );
			if ( !$title || !$title->inNamespace( NS_TEMPLATE ) || $title->isExternal() ) {
				continue;
			}
			$template = $title->getText();
			$counts[$template] = ( $counts[$template] ?? 0 ) + 1;
			$row = $this->arguments( $node, $depth );
			foreach ( $row['keys'] as $key ) {
				$keys[$template][$key] = ( $keys[$template][$key] ?? 0 ) + 1;
			}
			$row['key'] = $row['keys'][0] ?? null;
			unset( $row['keys'] );
			$rows[] = $row + [ 'template' => $template, 'occurrence' => $counts[$template] ];
		}
		foreach ( $rows as &$row ) {
			$template = $row['template'];
			// A list with one row can still replace that row on the next form Save.
			$row['repeated'] = $instances || $counts[$template] > 1;
			if ( $row['key'] !== null && $keys[$template][$row['key']] > 1 ) {
				$row['ambiguous'] = true;
			}
		}
		return $rows;
	}

	private function arguments( PPNode $node, int $depth ): array {
		$parts = $node->getChildrenOfType( 'part' );
		$this->parts += $parts->getLength();
		if ( $this->parts > self::MAX_PARTS ) {
			throw new \OverflowException();
		}
		$fields = [];
		$children = [];
		$seen = [];
		$keys = [];
		$ambiguous = false;
		for ( $j = 0; $j < $parts->getLength(); $j++ ) {
			$arg = $parts->item( $j )->splitArg();
			if ( isset( $arg['index'] ) && $arg['index'] !== '' ) {
				continue;
			}
			$name = $this->literal( $arg['name'] );
			if ( $name === null ) {
				// A computed name could override any other argument.
				$ambiguous = true;
				continue;
			}
			if ( $name === '' || strlen( $name ) > 128 || ctype_digit( $name ) ) {
				continue;
			}
			$value = $this->literal( $arg['value'] );
			if ( in_array( strtolower( $name ), self::KEYS, true ) ) {
				if ( $value === null || $value === '' || strlen( $value ) > 128 ) {
					$ambiguous = true;
				} else {
					// Count all candidate keys, even on malformed rows with two keys.
					$keys[] = strtolower( $name ) . '=' . $value;
					$ambiguous = $ambiguous || count( $keys ) > 1;
				}
			}
			if ( isset( $seen[$name] ) ) {
				unset( $fields[$name], $children[$name] );
				continue;
			}
			$seen[$name] = true;
			if ( $value !== null && strlen( $value ) <= 2048 ) {
				$fields[$name] = $value;
			} elseif ( $this->isTemplateList( $arg['value'] ) ) {
				$children[$name] = $this->extract( $arg['value'], $depth + 1,
					strcasecmp( $name, 'Instances' ) === 0 );
			}
		}
		return [
			'fields' => $fields,
			'children' => $children,
			'keys' => $keys,
			'ambiguous' => $ambiguous,
		];
	}

	private function isTemplateList( PPNode $node ): bool {
		for ( $child = $node->getFirstChild(); $child; $child = $child->getNextSibling() ) {
			if ( $child->getName() !== 'template' &&
				( $child->getName() !== '#text' || trim( $this->frame->expand( $child ) ) !== '' ) ) {
				return false;
			}
		}
		return true;
	}

	private function literal( PPNode $node ): ?string {
		$text = '';
		for ( $child = $node->getFirstChild(); $child; $child = $child->getNextSibling() ) {
			if ( $child->getName() !== '#text' ) {
				return null;
			}
			$text .= $this->frame->expand( $child );
		}
		$text = trim( $text );
		if ( preg_match( "/[<>{}\[\]\x00-\x1f\x7f]|''|__\w+__|&(?:#\w+|\w+);/", $text ) ) {
			return null;
		}
		return $text;
	}
}
