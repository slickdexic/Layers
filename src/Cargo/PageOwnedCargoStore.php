<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Cargo;

use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Revision\PageDrawingSearchText;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\MediaWikiServices;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\PPFrame;
use MediaWiki\Revision\RevisionRecord;
use Wikimedia\Rdbms\IDBAccessObject;

/**
 * {{#layers_cargo_store:_table=Name}} stores one Cargo row per stored surface that the parsed revision owns.
 * Rows go through Cargo's own #cargo_store, so Cargo decides when they are written, replaced and deleted.
 * Without _table, Cargo uses the table declared by the calling template.
 */
final class PageOwnedCargoStore {
	/** Fields a per-surface table may declare; Cargo ignores those it does not declare. */
	public const FIELDS = [
		'surface_id', 'surface_label', 'surface_kind', 'source_file', 'source_page', 'drawing_text'
	];

	/** Fields a table may declare for the opt-in row-per-layer mode. */
	public const LAYER_FIELDS = [ 'page', 'revision', 'layer_set', 'kind', 'layer', 'type', 'text', 'link_target' ];

	/**
	 * @param Parser $parser
	 * @param PPFrame $frame
	 * @param array $args
	 * @return string|array Empty for supported modes, or a localized parser error for an unknown mode
	 */
	public static function parserFunction( Parser $parser, PPFrame $frame, array $args ) {
		$table = '';
		$rowsMode = null;
		foreach ( $args as $arg ) {
			$expanded = trim( $frame->expand( $arg ) );
			$parts = explode( '=', $expanded, 2 );
			if ( count( $parts ) === 2 ) {
				$name = trim( $parts[0] );
				if ( $name === '_table' ) {
					$table = trim( $parts[1] );
				} elseif ( $name === '_rows' ) {
					$rowsMode = trim( $parts[1] );
				}
			} elseif ( $expanded === '_rows' ) {
				$rowsMode = '';
			}
		}
		if ( $rowsMode !== null && $rowsMode !== 'layers' ) {
			return self::error( $parser );
		}
		if ( self::cargoIsStoring() ) {
			$rows = $rowsMode === 'layers' ? self::layerRows( $parser ) : self::rows( $parser );
			$stores = $rowsMode === 'layers' ? self::layerStoreArguments( $table, $rows ) :
				self::storeArguments( $table, $rows );
			foreach ( $stores as $store ) {
				\CargoStore::run( $parser, $frame, $store );
			}
		}
		return '';
	}

	/**
	 * @param Parser $parser
	 * @return array[] One row per stored surface of the revision being parsed; empty outside page-owned scope
	 */
	public static function rows( Parser $parser ): array {
		$revision = self::revision( $parser );
		if ( !$revision ) {
			return [];
		}
		$rows = [];
		foreach ( self::surfaces( $revision ) as [ $surface, $sourceReadable ] ) {
			$source = $sourceReadable ? ( $surface['source'] ?? [] ) : [];
			$rows[] = [
				'surface_id' => $sourceReadable ? $surface['id'] : '',
				'surface_label' => $sourceReadable ? $surface['label'] : '',
				'surface_kind' => $surface['kind'],
				'source_file' => $source['fileTitle'] ?? '',
				'source_page' => (string)( $source['page'] ?? '' ),
				'drawing_text' => PageDrawingSearchText::layerText( $surface )
			];
		}
		return $rows;
	}

	/**
	 * @param Parser $parser
	 * @return array[] One row for each layer with projected visible text or a link target
	 */
	public static function layerRows( Parser $parser ): array {
		$revision = self::revision( $parser );
		if ( !$revision ) {
			return [];
		}
		$page = $parser->getTitle()->getDBkey();
		$rows = [];
		foreach ( self::surfaces( $revision ) as [ $surface, $sourceReadable ] ) {
			foreach ( $surface['layers'] as $layer ) {
				// Reuse the search projection so rich text and hidden text follow the same rule.
				$text = PageDrawingSearchText::layerText( [ 'layers' => [ $layer ] ] );
				$link = is_string( $layer['link'] ?? null ) ? $layer['link'] : '';
				if ( !$sourceReadable && $link !== '' ) {
					$link = self::independentLink( $link, $surface['source'] );
				}
				if ( $text === '' && $link === '' ) {
					continue;
				}
				$rows[] = [
					'page' => $page,
					'revision' => (string)$revision->getId(),
					'layer_set' => $sourceReadable ? $surface['label'] : '',
					'kind' => $surface['kind'],
					'layer' => $sourceReadable ? $layer['id'] : '',
					'type' => is_string( $layer['type'] ?? null ) ? $layer['type'] : '',
					'text' => $text,
					'link_target' => $link,
				];
			}
		}
		return $rows;
	}

	/** Select the exact saved revision again, even when the parser already holds an older record. */
	private static function revision( Parser $parser ): ?RevisionRecord {
		$services = MediaWikiServices::getInstance();
		$title = $parser->getTitle();
		$lookup = $services->getRevisionLookup();
		$id = $parser->getRevisionId();
		if ( $id === null && self::cargoIsStoring() ) {
			// Cargo reparses saved wikitext without an ID on Save and during table population.
			$revision = $lookup->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST );
		} elseif ( $id && $id > 0 ) {
			$revision = $lookup->getRevisionById( $id, IDBAccessObject::READ_LATEST );
		} else {
			return null;
		}
		if ( !$revision || !$revision->getId() ||
			$revision->getPageId() !== $title->getArticleID( IDBAccessObject::READ_LATEST ) ||
			!$revision->getPage()->isSamePageAs( $title ) ||
			!$revision->hasSlot( PageRevisionWriter::SLOT ) || $revision->isDeleted( RevisionRecord::DELETED_TEXT ) ||
			!$services->getService( 'LayersPageOwnedPilot' )->getScope()->includesRevision( $title, $revision )
		) {
			return null;
		}
		return $revision;
	}

	/** @return iterable<array{array, bool}> Stored surfaces and eligibility of their exact source metadata. */
	private static function surfaces( RevisionRecord $revision ): iterable {
		$services = MediaWikiServices::getInstance();
		// A public wiki must at least respect guest read restrictions, regardless of who runs the rebuild.
		// This is a necessary check, not proof of the audience for a shared or cached report.
		$guest = $services->getUserFactory()->newAnonymous();
		$publicWiki = $guest->isAllowed( 'read' );
		if ( $publicWiki && !$guest->authorizeRead( 'read', $revision->getPage() ) ) {
			return;
		}
		$content = $revision->getContent( PageRevisionWriter::SLOT, RevisionRecord::FOR_PUBLIC );
		if ( !$content instanceof LayersDocumentContent || !$content->isReadable() ) {
			return;
		}
		$resolver = null;
		foreach ( PageDrawingSearchText::surfaces( $content ) as $surface ) {
			if ( $surface['kind'] === 'slide' ) {
				yield [ $surface, true ];
				continue;
			}

			$resolver ??= new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
				$services->getTitleFactory() );
			yield [ $surface, $resolver->hasVisiblePin( $surface, $publicWiki ? $guest : null ) ];
		}
	}

	/** Keep unrelated authored links while withholding direct references to the unreadable pin. */
	private static function independentLink( string $link, array $source ): string {
		$filename = self::linkKey( substr( $source['fileTitle'], strlen( 'File:' ) ) );
		// Match a complete file name in a title, path, archive name or query parameter.
		// A different file may have the same suffix. Compare both URL and form encoding.
		$pattern = '~(?:^|[:/=!?&#])' . preg_quote( $filename, '~' ) . '(?:$|[/?&#])~';
		$targets = [ $link, rawurldecode( $link ) ];
		$query = parse_url( $link, PHP_URL_QUERY );
		if ( is_string( $query ) && str_contains( $query, '+' ) ) {
			$targets[] = urldecode( $query );
		}
		foreach ( $targets as $target ) {
			$key = self::linkKey( $target );
			if ( preg_match( $pattern, $key ) || str_contains( $key, $source['timestamp'] ) ||
				str_contains( $key, $source['sha1'] ) ) {
				return '';
			}
		}
		return $link;
	}

	private static function linkKey( string $value ): string {
		return mb_strtolower( str_replace( ' ', '_', $value ) );
	}

	/** @return bool Whether Cargo is currently storing data (page save or "recreate data") */
	private static function cargoIsStoring(): bool {
		return class_exists( \CargoStore::class ) && isset( \CargoStore::$settings['origin'] );
	}

	/**
	 * Every field is passed, empty ones as blank, so Cargo never fills them from template arguments.
	 *
	 * @param string $table Empty to use the calling template's declared table
	 * @param array[] $rows
	 * @return string[][] #cargo_store arguments per row
	 */
	public static function storeArguments( string $table, array $rows ): array {
		$stores = [];
		foreach ( $rows as $row ) {
			$store = $table === '' ? [] : [ '_table=' . $table ];
			foreach ( self::FIELDS as $field ) {
				$store[] = $field . '=' . ( $row[$field] ?? '' );
			}
			$stores[] = $store;
		}
		return $stores;
	}

	/**
	 * @param string $table
	 * @param array[] $rows
	 * @return string[][] #cargo_store arguments for opt-in layer rows
	 */
	public static function layerStoreArguments( string $table, array $rows ): array {
		$stores = [];
		foreach ( $rows as $row ) {
			$store = $table === '' ? [] : [ '_table=' . $table ];
			foreach ( self::LAYER_FIELDS as $field ) {
				$store[] = $field . '=' . ( $row[$field] ?? '' );
			}
			$stores[] = $store;
		}
		return $stores;
	}

	/** @return array Parser error HTML that does not reflect an unsupported mode value */
	private static function error( Parser $parser ): array {
		return [ \MediaWiki\Html\Html::element( 'strong', [ 'class' => 'error' ],
			$parser->msg( 'layers-cargo-invalid-rows' )->text() ), 'noparse' => true, 'isHTML' => true ];
	}
}
