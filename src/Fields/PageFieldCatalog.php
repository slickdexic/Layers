<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Fields;

/**
 * Source identity belongs to a page, not its title or a particular media file.
 * Only references can cross revisions. Values belong to this one read.
 */
final class PageFieldCatalog {
	private int $pageId;
	private int $revisionId;
	private array $sources = [];
	private array $values = [];
	private array $unresolved = [];

	public function __construct( int $pageId, int $revisionId, ?string $title, string $digest, array $rows ) {
		$this->pageId = $pageId;
		$this->revisionId = $revisionId;
		$root = self::id( [ 'page', $pageId ] );
		if ( $title !== null ) {
			$this->add( $root, [], [ 'title' => $title ] );
		} else {
			$this->unresolved[self::reference( $root, 'title' )] = 'unavailable';
		}
		$this->collect( $rows, $root, [], $digest );
	}

	/** Editor bootstrap only. The path carries display hints, never identifiers for lookup. */
	public function forEditor(): array {
		return [
			'pageId' => $this->pageId,
			'revisionId' => $this->revisionId,
			'sources' => $this->sources,
			'unresolved' => $this->unresolved,
		];
	}

	/** Resolve against this exact authorized read without relying on an earlier preview. */
	public function resolve( string $ref ): array {
		if ( !isset( $this->values[$ref] ) ) {
			return [ 'status' => $this->unresolved[$ref] ?? 'missing' ];
		}
		$value = $this->values[$ref];
		return [ 'status' => $value === '' ? 'empty' : 'value', 'value' => $value ];
	}

	private function collect( array $rows, string $parent, array $path, string $digest,
		bool $ambiguous = false, ?string $argument = null
	): void {
		foreach ( $rows as $row ) {
			$template = $row['template'];
			$instance = $row['occurrence'];
			if ( $row['key'] !== null ) {
				$selector = [ 'key', $row['key'] ];
			} elseif ( $row['repeated'] ) {
				// Ordinals are usable only within byte-identical main content.
				// A layer-only Save can change revision ID without changing that content.
				$selector = [ 'snapshot', $digest, $instance ];
			} else {
				$selector = [ 'single' ];
			}
			$source = self::id( [ $parent, $template, $selector ] );
			$display = $path;
			$display[] = [ 'template' => $template, 'occurrence' => $instance, 'argument' => $argument ];
			$blocked = $ambiguous || $row['ambiguous'];
			$this->add( $source, $display, $row['fields'], $blocked );
			foreach ( $row['children'] as $parameter => $children ) {
				$this->collect( $children, self::id( [ $source, $parameter ] ), $display, $digest,
					$blocked, $parameter );
			}
		}
	}

	private function add( string $source, array $path, array $fields, bool $blocked = false ): void {
		$entries = [];
		foreach ( $fields as $name => $value ) {
			$ref = self::reference( $source, $name );
			if ( $blocked ) {
				$this->unresolved[$ref] = 'ambiguous';
				continue;
			}
			$this->values[$ref] = $value;
			$entries[] = [ 'ref' => $ref, 'name' => $name, 'value' => $value ];
		}
		if ( $entries ) {
			$this->sources[] = [ 'path' => $path, 'fields' => $entries ];
		}
	}

	private static function reference( string $source, string $name ): string {
		return 'v1:' . self::id( [ $source, $name ] );
	}

	private static function id( array $parts ): string {
		return hash( 'sha256', json_encode( $parts, JSON_THROW_ON_ERROR ) );
	}
}
