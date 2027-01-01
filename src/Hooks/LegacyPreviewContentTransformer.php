<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Hooks;

use MediaWiki\Content\Content;
use MediaWiki\Content\Transform\ContentTransformer;
use MediaWiki\Page\PageReference;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\User\UserIdentity;

/** Preserve the actual native transform while attaching only exact submitted preview provenance on older cores. */
final class LegacyPreviewContentTransformer extends ContentTransformer {

	public function __construct( private readonly ContentTransformer $native ) {
	}

	public function preSaveTransform(
		Content $content,
		PageReference $page,
		UserIdentity $user,
		ParserOptions $parserOptions
	): Content {
		PageFormsPreview::bindLegacyTransform( $content, $page, $parserOptions );
		return $this->native->preSaveTransform( $content, $page, $user, $parserOptions );
	}

	public function preloadTransform(
		Content $content,
		PageReference $page,
		ParserOptions $parserOptions,
		array $params = []
	): Content {
		return $this->native->preloadTransform( $content, $page, $parserOptions, $params );
	}
}
