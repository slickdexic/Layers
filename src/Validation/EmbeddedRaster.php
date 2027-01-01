<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Validation;

use Wikimedia\AtEase\AtEase;

/** Header-only admission for embedded rasters. Keep the budgets in step with the browser. */
final class EmbeddedRaster {

	public const MAX_EDGE = 4096;
	public const MAX_PIXELS = 16 * 1024 * 1024;
	public const MAX_LAYER_SET_PIXELS = 64 * 1024 * 1024;

	/**
	 * Charge the logical canvas once for each frame, including any separate default image.
	 * Container inspection skips compressed image data and never invokes a pixel decoder.
	 * @param string $bytes Bytes from an already size-bounded embedded data URL
	 * @param string $mime Declared MIME type
	 * @return int|null Decoded pixel charge, or null for unsupported or unsafe input
	 */
	public static function pixels( string $bytes, string $mime ): ?int {
		$info = AtEase::quietCall( 'getimagesizefromstring', $bytes );
		if ( !$info || ( $info['mime'] ?? '' ) !== $mime ) {
			return null;
		}
		[ $width, $height ] = $info;
		$maxFrames = self::frameCapacity( $width, $height );
		if ( $maxFrames === 0 ) {
			return null;
		}
		$frames = match ( $mime ) {
			'image/jpeg' => 1,
			'image/png' => self::pngFrames( $bytes, $width, $height, $maxFrames ),
			'image/gif' => self::gifFrames( $bytes, $width, $height, $maxFrames ),
			'image/webp' => self::webpFrames( $bytes, $width, $height, $maxFrames ),
			default => null,
		};
		return $frames === null ? null : $width * $height * $frames;
	}

	private static function frameCapacity( int $width, int $height ): int {
		return min( $width, $height ) < 1 || max( $width, $height ) > self::MAX_EDGE ?
			0 : intdiv( self::MAX_PIXELS, $width * $height );
	}

	private static function pngFrames( string $bytes, int $width, int $height, int $maxFrames ): ?int {
		$size = strlen( $bytes );
		$frames = 0;
		$declared = 0;
		$hasImageData = false;
		$separateDefault = 0;
		for ( $offset = 8; $offset <= $size - 12; $offset += 12 + $length ) {
			$length = unpack( 'N', $bytes, $offset )[1];
			if ( $length < 0 || $length > $size - $offset - 12 ) {
				return null;
			}
			$type = substr( $bytes, $offset + 4, 4 );
			$data = $offset + 8;
			switch ( $type ) {
				case 'acTL':
					if ( $length !== 8 || $declared !== 0 || $hasImageData ) {
						return null;
					}
					$declared = unpack( 'N', $bytes, $data )[1];
					if ( $declared < 1 || $declared > $maxFrames ) {
						return null;
					}
					break;
				case 'fcTL':
					if ( $length !== 26 || ++$frames > $declared ) {
						return null;
					}
					[ , $w, $h, $x, $y ] = unpack( 'N4', $bytes, $data + 4 );
					if ( !self::fitsCanvas( $x, $y, $w, $h, $width, $height ) ) {
						return null;
					}
					break;
				case 'IDAT':
					if ( !$hasImageData && $frames === 0 ) {
						$separateDefault = 1;
					}
					$hasImageData = true;
					break;
				case 'IEND':
					$cost = $frames + $separateDefault;
					return $hasImageData && $length === 0 && $frames === $declared && $cost <= $maxFrames ?
						$cost : null;
			}
		}
		return null;
	}

	private static function gifFrames( string $bytes, int $width, int $height, int $maxFrames ): ?int {
		$size = strlen( $bytes );
		if ( $size < 13 ) {
			return null;
		}
		$offset = 13 + self::gifPaletteBytes( ord( $bytes[10] ) );
		$frames = 0;
		while ( $offset < $size ) {
			$block = ord( $bytes[$offset++] );
			if ( $block === 0x3b ) {
				return $frames ?: null;
			}
			if ( $block === 0x2c && $offset < $size - 9 ) {
				[ , $x, $y, $w, $h ] = unpack( 'v4', $bytes, $offset );
				if ( ++$frames > $maxFrames || !self::fitsCanvas( $x, $y, $w, $h, $width, $height ) ) {
					return null;
				}
				// Skip the descriptor, optional local color table and LZW code-size byte.
				$offset += 10 + self::gifPaletteBytes( ord( $bytes[$offset + 8] ) );
			} elseif ( $block === 0x21 ) {
				$offset++;
			} else {
				return null;
			}
			// Both image data and extensions use size-prefixed sub-blocks.
			while ( $offset < $size ) {
				$length = ord( $bytes[$offset++] );
				if ( $length === 0 ) {
					break;
				}
				$offset += $length;
			}
		}
		return null;
	}

	private static function webpFrames( string $bytes, int $width, int $height, int $maxFrames ): ?int {
		$end = unpack( 'V', $bytes, 4 )[1] + 8;
		if ( $end > strlen( $bytes ) || $end < 20 ) {
			return null;
		}
		$animated = false;
		$frames = 0;
		$still = false;
		for ( $offset = 12; $offset <= $end - 8; $offset += 8 + $paddedLength ) {
			$type = substr( $bytes, $offset, 4 );
			$length = unpack( 'V', $bytes, $offset + 4 )[1];
			$paddedLength = $length + ( $length & 1 );
			if ( $length < 0 || $paddedLength > $end - $offset - 8 ) {
				return null;
			}
			$data = $offset + 8;
			if ( $type === 'VP8X' ) {
				if ( $offset !== 12 || $length !== 10 ) {
					return null;
				}
				$animated = ( ord( $bytes[$data] ) & 2 ) !== 0;
			} elseif ( $type === 'ANMF' ) {
				if ( !$animated || $length < 16 || ++$frames > $maxFrames ) {
					return null;
				}
				$x = 2 * self::webpNumber( $bytes, $data );
				$y = 2 * self::webpNumber( $bytes, $data + 3 );
				$w = 1 + self::webpNumber( $bytes, $data + 6 );
				$h = 1 + self::webpNumber( $bytes, $data + 9 );
				if ( !self::fitsCanvas( $x, $y, $w, $h, $width, $height ) ||
					!self::webpFrame( $bytes, $data + 16, $data + $length, $w, $h )
				) {
					return null;
				}
			} elseif ( $type === 'VP8 ' || $type === 'VP8L' ) {
				if ( $still || $animated ||
					self::webpBitstream( $bytes, $type, $data, $length ) !== [ $width, $height ]
				) {
					return null;
				}
				$still = true;
			}
		}
		return $offset !== $end ? null : ( $animated ? ( $frames ?: null ) : ( $still ? 1 : null ) );
	}

	private static function webpFrame( string $bytes, int $offset, int $end, int $width, int $height ): bool {
		$found = false;
		for ( ; $offset <= $end - 8; $offset += 8 + $paddedLength ) {
			$type = substr( $bytes, $offset, 4 );
			$length = unpack( 'V', $bytes, $offset + 4 )[1];
			$paddedLength = $length + ( $length & 1 );
			if ( $length < 0 || $paddedLength > $end - $offset - 8 ) {
				return false;
			}
			if ( $type === 'VP8 ' || $type === 'VP8L' ) {
				if ( $found || self::webpBitstream( $bytes, $type, $offset + 8, $length ) !== [ $width, $height ] ) {
					return false;
				}
				$found = true;
			}
		}
		return $found && $offset === $end;
	}

	/** @return int[]|null Dimensions declared by the actual compressed image frame */
	private static function webpBitstream( string $bytes, string $type, int $offset, int $length ): ?array {
		if ( $type === 'VP8 ' && $length >= 10 && substr( $bytes, $offset + 3, 3 ) === "\x9d\x01\x2a" ) {
			[ , $width, $height ] = unpack( 'v2', $bytes, $offset + 6 );
			return [ $width & 0x3fff, $height & 0x3fff ];
		}
		if ( $type === 'VP8L' && $length >= 5 && ord( $bytes[$offset] ) === 0x2f ) {
			$dimensions = unpack( 'V', $bytes, $offset + 1 )[1];
			return [ 1 + ( $dimensions & 0x3fff ), 1 + ( ( $dimensions >> 14 ) & 0x3fff ) ];
		}
		return null;
	}

	private static function gifPaletteBytes( int $flags ): int {
		return ( $flags & 0x80 ) !== 0 ? 3 * ( 2 << ( $flags & 7 ) ) : 0;
	}

	private static function webpNumber( string $bytes, int $offset ): int {
		return ord( $bytes[$offset] ) | ( ord( $bytes[$offset + 1] ) << 8 ) |
			( ord( $bytes[$offset + 2] ) << 16 );
	}

	private static function fitsCanvas( int $x, int $y, int $w, int $h, int $width, int $height ): bool {
		return $x >= 0 && $y >= 0 && $w > 0 && $h > 0 && $w <= $width - $x && $h <= $height - $y;
	}
}
