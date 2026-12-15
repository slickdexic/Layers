<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

/** Identities within one already-authorized owning page. Source titles are canonical DB keys. */
final class LayerSetIdentity {

	/** Scope stays stable across revisions. A new set can reuse a renamed set's former label. */
	public static function templateSlideId( string $slide, string $label, int $revisionId ): string {
		return 'ts-' . self::slideTitleScope( $slide ) . '-' .
			substr( hash( 'sha256', $revisionId . ':' . DrawingName::key( $label ) ), 0, 28 );
	}

	/** Match a literal title against the slide portion of a stored ID. */
	public static function slideTitleScope( string $slide ): string {
		return substr( hash( 'sha256', DrawingName::key( $slide ) ), 0, 28 );
	}

	/** The slide portion of an ID generated for an explicitly named template slide. */
	public static function templateSlideScope( string $id ): ?string {
		return preg_match( '/\Ats-([0-9a-f]{28})-[0-9a-f]{28}\z/', $id, $match ) ? $match[1] : null;
	}

	/** @param \stdClass $surface @return string File or standalone-slide namespace */
	public static function scope( \stdClass $surface ): string {
		$scope = $surface->kind === 'slide' ? self::templateSlideScope( $surface->id ?? '' ) : null;
		if ( $scope !== null ) {
			return JsonSnapshotCodec::encode( [ 'slide', $scope ] );
		}
		return JsonSnapshotCodec::encode( $surface->kind === 'slide' ?
			[ 'slide' ] : [ 'file', $surface->source->fileTitle ] );
	}

	/** @param \stdClass $surface @return string One named set, independent of PDF page and source version */
	public static function key( \stdClass $surface ): string {
		return JsonSnapshotCodec::encode( [ self::scope( $surface ), DrawingName::key( $surface->label ) ] );
	}

	/** @param \stdClass $surface @return string One internal page of a named set */
	public static function surfaceKey( \stdClass $surface ): string {
		return JsonSnapshotCodec::encode( [ self::key( $surface ),
			$surface->kind === 'pdf' ? $surface->source->page : 1 ] );
	}

	/**
	 * @param \stdClass[] $surfaces
	 * @param \stdClass $selected
	 * @return string[] Names allocated within the same file/slide namespace
	 */
	public static function namesInScope( array $surfaces, \stdClass $selected ): array {
		$scope = self::scope( $selected );
		return array_values( array_map( static fn ( $surface ) => (string)$surface->label,
			array_filter( $surfaces, static fn ( $surface ) => self::scope( $surface ) === $scope ) ) );
	}
}
