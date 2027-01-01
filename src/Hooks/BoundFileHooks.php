<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Extension\Layers\Revision\CreationOverlayControls;
use MediaWiki\Extension\Layers\Revision\PageOwnedBinding;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;

/**
 * `[[File:X|layersbinding=v1:<pageId>:<surfaceId>]]` on a pilot owner page.
 * The image keeps core's rendering; it is only marked with the binding and exact revision, and the
 * history module draws the page-owned surface over it after an authorized layersread request.
 * A binding that cannot be admitted shows the plain image, never a shared or latest drawing.
 */
class BoundFileHooks {
	/**
	 * @param Parser $parser Parse of the page that carries the embed
	 * @param string $value Raw option value
	 * @return array|false [ 'binding' => string, 'revisionId' => int ], or false for a refused binding
	 */
	public static function resolve( Parser $parser, string $value ) {
		try {
			[ $binding, $revisionId ] = BoundSlideHooks::register( $parser, PageOwnedBinding::parse( trim( $value ) ) );
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			return false;
		}
		$parser->getOutput()->addModules( [ 'ext.layers.history' ] );
		return [ 'binding' => $binding, 'revisionId' => $revisionId ];
	}

	/** Admit a native media occurrence against the revision supplied by core. */
	public static function resolveForRevision( Title $title, ?RevisionRecord $revision, ParserOutput $output,
		string $value
	): array|false {
		try {
			[ $binding, $revisionId ] = BoundSlideHooks::registerForRevision(
				$title, $revision, $output, PageOwnedBinding::parse( trim( $value ) )
			);
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			return false;
		}
		$output->addModules( [ 'ext.layers.history' ] );
		return [ 'binding' => $binding, 'revisionId' => $revisionId ];
	}

	/**
	 * `[[File:X|layerset=<pageId>:<name>]]`: this page's drawing of that name on file X.
	 * @param Parser $parser Parse of the page that carries the embed
	 * @param string $value Raw layerset= value
	 * @param string $fileKey DB key of the embedded file
	 * @param int|null $sourcePage Effective rendered page
	 * @param string|null $creationToken Private direct-occurrence marker
	 * @param int|null $requestedPage Native occurrence page before current-upload clamping
	 * @return array|false As resolve()
	 */
	public static function resolveNamed( Parser $parser, string $value, string $fileKey,
		?int $sourcePage = null, ?string $creationToken = null, ?int $requestedPage = null
	) {
		$create = $creationToken === null ? null : static fn ( array $named ): array|false =>
			CreationOverlayControls::missing(
				$parser, $named, 'image', 'File:' . $fileKey, $creationToken, $sourcePage
			);
		$register = static fn ( array $identity ): array => BoundSlideHooks::register( $parser, $identity );
		return self::resolveNamedBinding( PageFormsPreview::revision( $parser ), $parser->getOutput(), $value, $fileKey,
			$sourcePage, $requestedPage, $register, $create );
	}

	/** Resolve a named native media occurrence against the revision supplied by core. */
	public static function resolveNamedForRevision( Title $title, ?RevisionRecord $revision, ParserOutput $output,
		string $value, string $fileKey, ?int $sourcePage = null, ?int $requestedPage = null
	): array|false {
		$register = static fn ( array $identity ): array =>
			BoundSlideHooks::registerForRevision( $title, $revision, $output, $identity );
		return self::resolveNamedBinding( $revision, $output, $value, $fileKey, $sourcePage, $requestedPage,
			$register );
	}

	private static function resolveNamedBinding( ?RevisionRecord $revision, ParserOutput $output, string $value,
		string $fileKey, ?int $sourcePage, ?int $requestedPage, callable $register, ?callable $create = null
	): array|false {
		try {
			$named = PageOwnedBinding::parseNamed( $value );
			if ( $named === null ) {
				return false;
			}
			[ $binding, $revisionId ] = $register( BoundSlideHooks::namedForRevision(
				$revision, $output, $named, 'file', 'File:' . $fileKey, $sourcePage, $requestedPage
			) );
		} catch ( \DomainException | \InvalidArgumentException $e ) {
			if ( isset( $named ) && $named !== null && ( $requestedPage ?? $sourcePage ) !== null ) {
				try {
					$empty = BoundSlideHooks::emptyPdfPageForRevision( $revision, $output, $named, 'File:' . $fileKey,
						$requestedPage ?? $sourcePage );
					if ( $empty !== null ) {
						[ $binding, $revisionId ] = $register( $empty );
						$output->addModules( [ 'ext.layers.history' ] );
						return [ 'binding' => $binding, 'revisionId' => $revisionId, 'pdfPage' => $empty['pdfPage'] ];
					}
				} catch ( \DomainException | \InvalidArgumentException $error ) {
					return false;
				}
			}
			return isset( $named ) && $create !== null ? $create( $named ) : false;
		}
		$output->addModules( [ 'ext.layers.history' ] );
		return [ 'binding' => $binding, 'revisionId' => $revisionId ];
	}

	/**
	 * @param array &$attribs Core image attributes
	 * @param array $bound Result of resolve()
	 */
	public static function markImage( array &$attribs, array $bound ): void {
		if ( $bound['noEdit'] ?? false ) {
			$attribs['data-layers-noedit'] = '1';
		}
		if ( isset( $bound['pdfPage'] ) ) {
			$attribs['class'] = trim( ( $attribs['class'] ?? '' ) . ' layers-bound-pdf-page' );
			$attribs['data-layers-pdf-anchor'] = $bound['binding'];
			$attribs['data-layers-pdf-revision'] = (string)$bound['revisionId'];
			$attribs['data-layers-pdf-page'] = (string)$bound['pdfPage'];
			return;
		}
		if ( isset( $bound['creation'] ) ) {
			$attribs['class'] = trim( ( $attribs['class'] ?? '' ) . ' layers-creation-image' );
			$attribs['data-layers-creation'] = $bound['creation'];
			if ( $bound['noEdit'] ) {
				$attribs['data-layers-noedit'] = '1';
			}
			return;
		}
		$attribs['class'] = trim( ( $attribs['class'] ?? '' ) . ' layers-bound-file' );
		$attribs['data-layers-binding'] = $bound['binding'];
		$attribs['data-layers-revision'] = (string)$bound['revisionId'];
	}
}
