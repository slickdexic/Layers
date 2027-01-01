<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Search;

use InvalidArgumentException;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOutput;

/**
 * Shared layer sets a page shows ([[File:…|layerset=…]] embeds and {{#Slide:}}), recorded while parsing as
 * a page property, so that search can index their text with the page and find the pages a set change affects.
 */
final class ShownLayerSets {
	public const PROPERTY = 'layers-shown-sets';
	public const FILE = 'file';
	public const SLIDE = 'slide';
	private const FRAGMENT_SELECTORS = 'layers-shown-set-selectors';
	/** More are shown but not indexed. */
	private const MAX_ENTRIES = 50;

	// A migration may see many empty placeholders. Never silently truncate its input.
	private const MAX_MIGRATION_ENTRIES = 1000;
	private static ?\WeakMap $collectors = null;

	/**
	 * Observe one fresh migration parse without enlarging the persisted search property.
	 * @param Parser $parser
	 * @param callable $parse Returns the ParserOutput
	 * @return array[]|null Null means the caller cannot prove discovery was complete.
	 */
	public static function collectForMigration( Parser $parser, callable $parse ): ?array {
		$entries = [];
		$overflow = false;
		self::$collectors ??= new \WeakMap();
		self::$collectors[$parser] = static function ( array $entry ) use ( &$entries, &$overflow ): void {
			if ( !$overflow ) {
				$entries[self::encode( $entry )] = $entry;
				$overflow = count( $entries ) > self::MAX_MIGRATION_ENTRIES;
			}
		};
		try {
			$output = $parse();
			// On 1.44 the warnings are already localized and cannot be classified by key.
			if ( !method_exists( $output, 'getWarningMsgs' ) ) {
				if ( $output->getWarnings() ) {
					return null;
				}
				$warnings = [];
			} else {
				$warnings = $output->getWarningMsgs();
			}
			foreach ( $warnings as $warning ) {
				if ( in_array( $warning->getKey(), [
					'node-count-exceeded-warning', 'expansion-depth-exceeded-warning',
					'post-expand-template-argument-warning', 'post-expand-template-inclusion-warning',
					'expensive-parserfunction-warning'
				], true ) ) {
					return null;
				}
			}
			// A later embed can enable the page-wide viewer. Gallery-only activation
			// scans opted-in cards and leaves unselected cards alone.
			foreach ( $entries as $key => $entry ) {
				if ( array_key_exists( 'galleryFallback', $entry ) ) {
					$entries[$key]['plain'] = $entry['galleryFallback'] === null ||
						empty( $output->getJsConfigVars()['wgLayersViewerSources']['embed'] );
				}
			}
			ksort( $entries, SORT_STRING );
			return $overflow ? null : array_values( $entries );
		} finally {
			unset( self::$collectors[$parser] );
		}
	}

	/**
	 * Observe even a card without data. A copy for another occurrence can activate it.
	 * Never persist this distinction in the search property.
	 * @param Parser $parser
	 * @param string $filename
	 * @param int $page
	 * @param string|null $set Actual payload name, empty if unknown, null if no payload
	 */
	public static function noteGalleryFallback( Parser $parser, string $filename, int $page, ?string $set ): void {
		if ( isset( self::$collectors[$parser] ) ) {
			( self::$collectors[$parser] )( [ self::FILE, $filename, '', $page, 'galleryFallback' => $set ] );
		}
	}

	/**
	 * @param Parser $parser
	 * @param string $kind self::FILE or self::SLIDE
	 * @param string $name File DB key or slide name
	 * @param string $set Set name; '' for whichever set was saved most recently
	 * @param int $page Internal page selector (must be 1 for slide, >= 1 for file)
	 * @param int|null $requestedPage Expanded file option for migration only
	 * @param bool $galleryFallback Already observed separately for migration
	 * @throws InvalidArgumentException If page < 1 or if slide has page != 1
	 */
	public static function note( Parser $parser, string $kind, string $name, string $set, int $page = 1,
		?int $requestedPage = null, bool $galleryFallback = false
	): void {
		$output = $parser->getOutput();
		$selector = self::encodedSelector( $kind, $name, $set, $page );
		self::recordSelector( $output, $selector );
		if ( defined( 'MW_VERSION' ) && version_compare( MW_VERSION, '1.47', '>=' ) &&
			$parser->getOptions()->getUseParsoid() ) {
			// Core merges these keys across separate expansions of the legacy function hook.
			$output->appendExtensionData( self::FRAGMENT_SELECTORS, $selector );
		}

		if ( !$galleryFallback && isset( self::$collectors[$parser] ) ) {
			$entry = [ $kind, $name, $set ];
			if ( $kind === self::FILE ) {
				$entry[] = $requestedPage ?? $page;
			}
			( self::$collectors[$parser] )( $entry );
		}
	}

	/** Record a public selector in native parser metadata. */
	public static function noteOutput( ParserOutput $output, string $kind, string $name, string $set, int $page = 1
	): void {
		self::recordSelector( $output, self::encodedSelector( $kind, $name, $set, $page ) );
	}

	private static function recordSelector( object $output, string $selector ): void {
		$keys = array_map( [ self::class, 'encode' ], self::decode( $output->getPageProperty( self::PROPERTY ) ) );
		$keys[] = $selector;
		self::storeSelectors( $output, $keys );
	}

	/** Finalize one bounded page property after native media and all parser-function expansions. */
	public static function finishParsoidOutput( ParserOutput $output ): void {
		$fragments = $output->getExtensionData( self::FRAGMENT_SELECTORS );
		if ( is_array( $fragments ) && $fragments ) {
			$keys = array_map( [ self::class, 'encode' ], self::decode( $output->getPageProperty( self::PROPERTY ) ) );
			self::storeSelectors( $output, array_merge( $keys, array_keys( $fragments ) ) );
		}
	}

	private static function encodedSelector( string $kind, string $name, string $set, int $page ): string {
		if ( $page < 1 ) {
			throw new InvalidArgumentException( 'Page must be greater than zero' );
		}
		if ( $kind === self::SLIDE && $page !== 1 ) {
			throw new InvalidArgumentException( 'Slide page must be 1' );
		}
		$newEntry = ( $kind === self::FILE && $page > 1 ) ?
			[ $kind, $name, $set, $page ] :
			[ $kind, $name, $set ];
		return self::encode( $newEntry );
	}

	private static function storeSelectors( object $output, array $keys ): void {
		$keys = array_values( array_unique( $keys ) );
		// Sorted, so the value does not depend on the order in which embeds are parsed.
		sort( $keys );
		$output->setUnsortedPageProperty( self::PROPERTY,
			'[' . implode( ',', array_slice( $keys, 0, self::MAX_ENTRIES ) ) . ']' );
	}

	/**
	 * @param mixed $value Page property value
	 * @return array[] [ kind, name, set, ?page ] entries; malformed ones are dropped
	 */
	public static function decode( $value ): array {
		$entries = is_string( $value ) ? json_decode( $value, true ) : null;
		if ( !is_array( $entries ) ) {
			return [];
		}

		$result = [];
		foreach ( $entries as $entry ) {
			if ( !is_array( $entry ) || !array_is_list( $entry ) ) {
				continue;
			}
			$count = count( $entry );
			if ( $count !== 3 && $count !== 4 ) {
				continue;
			}
			$kind = $entry[0] ?? null;
			$name = $entry[1] ?? null;
			$set = $entry[2] ?? null;
			if ( !in_array( $kind, [ self::FILE, self::SLIDE ], true ) ||
				!is_string( $name ) || $name === '' ||
				!is_string( $set )
			) {
				continue;
			}
			if ( $count === 3 ) {
				$result[] = [ $kind, $name, $set ];
			} else {
				$page = $entry[3] ?? null;
				if ( $kind !== self::FILE || !is_int( $page ) || $page < 1 ) {
					continue;
				}
				if ( $page === 1 ) {
					$result[] = [ $kind, $name, $set ];
				} else {
					$result[] = [ $kind, $name, $set, $page ];
				}
			}
		}

		return $result;
	}

	/**
	 * @param array $entry A valid decoded entry [ kind, name, set, ?page ]
	 * @return int The fourth field if present and valid, otherwise 1
	 */
	public static function sourcePage( array $entry ): int {
		return ( isset( $entry[3] ) && is_int( $entry[3] ) && $entry[3] > 0 ) ? $entry[3] : 1;
	}

	/**
	 * @param string $kind
	 * @param string $name
	 * @return string Text that the stored property contains wherever it lists any set of this file or slide
	 */
	public static function fragment( string $kind, string $name ): string {
		return substr( self::encode( [ $kind, $name, '' ] ), 0, -3 );
	}

	/**
	 * @param array $entry
	 * @return string
	 */
	private static function encode( array $entry ): string {
		return json_encode( array_values( $entry ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
	}
}
