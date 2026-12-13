<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Hooks\BoundFileHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Linker\Linker;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputFlags;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\Title\Title;
use Wikimedia\Rdbms\IDBAccessObject;

/** Public parse identities and separate, authorized request-time creation controls. */
class CreationOverlayControls {
	public const DATA_KEY = 'layers-creation-occurrences-v1';
	public const TEMPLATE_SELECTION = 'template-image:';
	private static ?\WeakMap $tokens = null;
	private static ?\WeakMap $ownerParses = null;
	private static ?\WeakMap $hookContainers = null;
	private static ?array $renderContext = null;

	/**
	 * @param Parser $parser
	 * @param string &$text Temporary parse text, never stored page source
	 */
	public static function seed( Parser $parser, string &$text ): void {
		if ( !MigrationState::forParser( $parser ) ) {
			return;
		}
		$revision = $parser->getRevisionRecordObject();
		$services = MediaWikiServices::getInstance();
		$pilot = $services->getService( 'LayersPageOwnedPilot' );
		if ( !$revision || $revision->getId() < 1 ||
			$revision->getPageId() !== $parser->getTitle()->getArticleID() ||
			!$pilot->getScope()->includesRevision( $parser->getTitle(), $revision ) ||
			( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ) {
			return;
		}
		$main = $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		$current = $services->getRevisionLookup()->getRevisionByTitle( $parser->getTitle(), 0,
			IDBAccessObject::READ_LATEST );
		if ( !$current || $current->getId() !== $revision->getId() ||
			!$main instanceof WikitextContent || $main->getText() !== $text ) {
			return;
		}
		$titles = $services->getTitleFactory();
		try {
			$candidates = ( new DirectEmbeddingRewriter( $parser->getTags() ) )->scan( $text,
				static function ( string $target ) use ( $titles ): ?string {
					$title = $titles->newFromText( $target );
					return $title && $title->getNamespace() === NS_FILE && !$title->hasFragment() ?
						'File:' . $title->getDBkey() : null;
				} );
		} catch ( \InvalidArgumentException $error ) {
			return;
		}
		self::$tokens ??= new \WeakMap();
		self::$hookContainers ??= new \WeakMap();
		$hooks = $services->getHookContainer();
		if ( !isset( self::$hookContainers[$hooks] ) ) {
			$hooks->register( 'ImageBeforeProduceHTML', [ self::class, 'onImageBeforeProduceHTML' ] );
			self::$hookContainers[$hooks] = true;
		}
		$classOptions = $services->getMagicWordFactory()->newArray( [ 'img_class' ] );
		$tokens = [];
		foreach ( array_reverse( $candidates ) as $candidate ) {
			$token = bin2hex( random_bytes( 16 ) );
			$tokens[$token] = $candidate;
			$at = $candidate['start'] + $candidate['length'] - 2;
			$marker = '|layerscreation=' . $token;
			if ( $candidate['kind'] === 'file' ) {
				$class = '';
				foreach ( $candidate['options'] as $option ) {
					[ $name, $value ] = $classOptions->matchVariableStartToEnd( trim( $option ) );
					if ( $name === 'img_class' ) {
						$class = $value;
					}
				}
				$marker = '|class=' . $class . ' layerscreation-' . $token;
			}
			$text = substr( $text, 0, $at ) . $marker . substr( $text, $at );
		}
		self::$tokens[$parser] = $tokens;
		self::$ownerParses ??= new \WeakMap();
		self::$ownerParses[$parser] = [ $parser->getStripState(), $revision->getId() ];
	}

	/**
	 * Mark a complete file occurrence with an explicit named or affirmative layerset option.
	 */
	public static function expandedImageClass( Parser $parser, array $occurrence,
		?string $scannedReference = null
	): ?string {
		$parse = self::$ownerParses[$parser] ?? null;
		if ( !$parse || $parse !== [ $parser->getStripState(), $parser->getRevisionRecordObject()?->getId() ] ) {
			return null;
		}
		$class = '';
		$name = null;
		$words = MediaWikiServices::getInstance()->getMagicWordFactory()->newArray( [ 'img_class' ] );
		foreach ( $occurrence['options'] as $index => $option ) {
			[ $word, $value ] = $words->matchVariableStartToEnd( trim( $option ) );
			if ( $word === 'img_class' ) {
				if ( str_contains( $value, 'layerscreation-' ) ) {
					return null;
				}
				$class = $value;
			}
			$pair = explode( '=', $option, 2 );
			$key = strtolower( trim( $pair[0] ) );
			if ( in_array( $key, [ 'layers', 'layer', 'layersetid', 'layersbinding' ], true ) ) {
				return null;
			}
			if ( $key === 'layerset' ) {
				if ( $name !== null || !isset( $pair[1] ) ) {
					return null;
				}
				$name = trim( $pair[1] );
				if ( SetNameResolver::isShowIntent( $name ) ) {
					$occurrence['options'][$index] = 'layerset=on';
				}
			}
		}
		if ( !( SetNameResolver::isSpecificName( $name ) || SetNameResolver::isShowIntent( $name ) ) ||
			DrawingName::normalize( $name ) === null ) {
			return null;
		}
		$token = bin2hex( random_bytes( 16 ) );
		self::$tokens[$parser][$token] = [ 'kind' => 'file', 'target' => $occurrence['target'],
			'options' => $occurrence['options'], 'expanded' => true,
			'pdfReference' => SetNameResolver::isSpecificName( $name ) ? $scannedReference : null ];
		return 'class=' . $class . ' layerscreation-' . $token;
	}

	/** Record a slide only while expanding the current saved owner. */
	public static function slideToken( Parser $parser, string $target, string $surfaceId, array $options,
		array $canvas
	): ?string {
		if ( ( self::$ownerParses[$parser] ?? null ) !==
			[ $parser->getStripState(), $parser->getRevisionRecordObject()?->getId() ] ) {
			return null;
		}
		$token = bin2hex( random_bytes( 16 ) );
		self::$tokens[$parser][$token] = [ 'kind' => 'slide', 'target' => $target, 'surfaceId' => $surfaceId,
			'options' => $options, 'canvas' => $canvas, 'expanded' => true ];
		return $token;
	}

	/** Re-evaluate template dependencies for the original reader or editor. */
	public static function templateCandidate( Parser $parser, WikitextContent $main, Title $owner,
		int $revisionId, string $expected, bool $view = false
	): array {
		$output = $parser->parse( $main->getText(), $owner, ParserOptions::newFromAnon(), true, true, $revisionId );
		foreach ( $output->getExtensionData( self::DATA_KEY ) ?? [] as $entry ) {
			if ( ( $entry[$view ? 'templateView' : 'templateSelection'] ?? null ) === $expected ) {
				$options = [ 'layerset=' . $entry['label'] ];
				if ( isset( $entry['page'] ) ) {
					$options[] = 'page=' . $entry['page'];
				}
				return [ 'kind' => $entry['kind'] === 'slide' ? 'slide' : 'file',
					'target' => $entry['fileTitle'] ?? $entry['label'], 'options' => $options,
					'start' => 0, 'raw' => $expected ] + array_intersect_key( $entry,
						[ 'surfaceId' => true, 'canvas' => true ] );
			}
		}
		throw new \DomainException( 'layers-editor-unavailable' );
	}

	/**
	 * @param mixed $skin
	 * @param mixed $title
	 * @param mixed $file
	 * @param array &$frameParams
	 * @param array &$handlerParams
	 * @param mixed $time
	 * @param mixed &$result
	 * @param mixed $parser
	 * @param mixed $query
	 * @param mixed $widthOption
	 * @return bool
	 */
	public static function onImageBeforeProduceHTML( $skin, $title, $file, array &$frameParams,
		array &$handlerParams, $time, &$result, $parser, $query, $widthOption
	): bool {
		if ( !$parser instanceof Parser || !self::$tokens || !isset( self::$tokens[$parser] ) ) {
			return true;
		}
		$tokens = self::$tokens[$parser];
		$class = $frameParams['class'] ?? '';
		preg_match_all( '/(?:^|\s)layerscreation-([a-f0-9]{32})(?=\s|$)/', $class, $matches );
		$token = null;
		foreach ( $matches[1] as $value ) {
			if ( isset( $tokens[$value] ) ) {
				$token = $value;
			}
		}
		if ( $token === null ) {
			return true;
		}
		$frameParams['class'] = trim( preg_replace_callback(
			'/(?:^|\s)layerscreation-([a-f0-9]{32})(?=\s|$)/',
			static fn ( array $match ): string => isset( $tokens[$match[1]] ) ? '' : $match[0], $class ) );
		$candidate = $tokens[$token];
		if ( !$file instanceof LocalFile || $candidate['target'] !== 'File:' . $file->getName() ||
			( !str_starts_with( $file->getMimeType(), 'image/' ) && $file->getMimeType() !== 'application/pdf' ) ) {
			return true;
		}
		try {
			if ( PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
				return true;
			}
			$named = PageOwnedBindingOptions::named( $candidate['options'], 'file', $candidate['target'],
				$parser->getRevisionRecordObject()->getPageId() );
			if ( $named === null ) {
				return true;
			}
			$isPdf = $file->getMimeType() === 'application/pdf';
			$reference = $named['pageId'] . ':' . $named['name'];
			if ( $isPdf && isset( $candidate['pdfReference'] ) ) {
				// The scan resolved this exact template occurrence against the owner's saved PDF.
				// A numbered match must never turn into first Save if the saved source is unavailable.
				$resolved = PageOwnedBinding::parseNamed( $candidate['pdfReference'] );
				if ( $resolved && $resolved['pageId'] === $named['pageId'] &&
					DrawingName::key( $resolved['name'] ) !== DrawingName::key( $named['name'] )
				) {
					$reference = $candidate['pdfReference'];
					$token = null;
				}
			}
			$bound = BoundFileHooks::resolveNamed( $parser, $reference, $file->getName(),
				$isPdf ? max( 1, (int)( $handlerParams['page'] ?? 1 ) ) : 1, $token,
				$isPdf ? ExpandedFileOptions::requestedPage( $candidate['options'] ) : 1 );
			if ( !is_array( $bound ) || ( !isset( $candidate['expanded'] ) &&
				!isset( $bound['creation'] ) && !isset( $bound['pdfPage'] ) ) ) {
				return true;
			}
			if ( !isset( $bound['creation'] ) ) {
				$bound['noEdit'] = self::hasNoEditOption( $candidate['options'] );
			}
		} catch ( \DomainException | \InvalidArgumentException $error ) {
			return true;
		}
		$previous = self::$renderContext;
		self::$renderContext = [ 'file' => $file, 'bound' => $bound ];
		try {
			$result = Linker::makeImageLink( $parser, $title, $file, $frameParams, $handlerParams, $time,
				$query, $widthOption );
		} finally {
			self::$renderContext = $previous;
		}
		return false;
	}

	/** @param string[] $options Complete ordered direct-embed options */
	private static function hasNoEditOption( array $options ): bool {
		foreach ( $options as $option ) {
			if ( is_string( $option ) && strtolower( trim( $option ) ) === 'noedit' ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param mixed $thumbnail Native output from the current core render call
	 * @return array|null
	 */
	public static function renderedImage( $thumbnail ): ?array {
		return self::$renderContext && is_object( $thumbnail ) && method_exists( $thumbnail, 'getFile' ) &&
			$thumbnail->getFile() === self::$renderContext['file'] ? self::$renderContext['bound'] : null;
	}

	/**
	 * @param Parser $parser
	 * @param array $named Canonical owner and admitted name
	 * @param string $kind image or slide
	 * @param string|null $target Canonical file title, or slide name
	 * @param string|null $token Private temporary parse marker
	 * @param int|null $sourcePage Native occurrence page
	 * @return array|false Public occurrence only
	 */
	public static function missing( Parser $parser, array $named, string $kind, ?string $target,
		?string $token, ?int $sourcePage = null
	) {
		$file = null;
		$page = null;
		if ( $kind === 'image' ) {
			$services = MediaWikiServices::getInstance();
			$title = $services->getTitleFactory()->newFromText( $target );
			$file = $title ? $services->getRepoGroup()->getLocalRepo()->findFile( $title ) : false;
			if ( $file && $file->getMimeType() === 'application/pdf' ) {
				$count = $file->pageCount();
				if ( !is_int( $count ) || $count < 1 || $count > DocumentSchema::MAX_SURFACES ) {
					return false;
				}
				$kind = 'pdf';
				$page = min( $count, max( 1, $sourcePage ?? 1 ) );
			}
		}
		$isFile = $kind === 'image' || $kind === 'pdf';
		$tokens = self::$tokens && isset( self::$tokens[$parser] ) ? self::$tokens[$parser] : [];
		$candidate = $token === null ? null : ( $tokens[$token] ?? null );
		$revision = $parser->getRevisionRecordObject();
		if ( !$candidate || !$revision || $revision->getPageId() !== $named['pageId'] ||
			$candidate['kind'] !== ( $isFile ? 'file' : 'slide' ) ||
			( $isFile && $candidate['target'] !== $target ) ||
			!MigrationState::forParser( $parser ) ) {
			return false;
		}
		if ( $revision->hasSlot( PageRevisionWriter::SLOT ) ) {
			$content = $revision->getContent( PageRevisionWriter::SLOT, RevisionRecord::RAW );
			if ( !$content instanceof LayersDocumentContent || !$content->isReadable() ||
				( !isset( $candidate['surfaceId'] ) &&
					PageOwnedBinding::resolveNamed( $named, json_decode( $content->getText(), true )['surfaces'],
						$isFile ? 'file' : 'slide', $isFile ? $target : null ) !== null ) ) {
				return false;
			}
		}
		if ( $kind === 'image' ) {
			if ( !$file || !$file->exists() || !str_starts_with( $file->getMimeType(), 'image/' ) ) {
				return false;
			}
		}
		$identity = self::identity( $revision->getPageId(), $revision->getId(), $kind,
			$isFile ? $target : ( $candidate['surfaceId'] ?? null ), $named['name'], $page );
		$output = $parser->getOutput();
		$output->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$entries = $output->getExtensionData( self::DATA_KEY ) ?? [];
		$entries[$identity] ??= [ 'identity' => $identity, 'label' => $named['name'], 'kind' => $kind,
			'fileTitle' => $isFile ? $target : null ] + array_intersect_key( $candidate,
				[ 'surfaceId' => true, 'canvas' => true ] );
		if ( isset( $candidate['expanded'] ) ) {
			$selection = self::TEMPLATE_SELECTION .
				hash( 'sha256', $identity . ':' . $file?->getTimestamp() . ':' . $file?->getSha1() .
					( isset( $candidate['canvas'] ) ? JsonSnapshotCodec::encode( $candidate['canvas'] ) : '' ) );
			$entries[$identity]['templateView'] = $selection;
			if ( !self::hasNoEditOption( $candidate['options'] ) ) {
				$entries[$identity]['templateSelection'] = $selection;
			}
		}
		if ( $kind === 'pdf' ) {
			$entries[$identity]['page'] = $page;
			$entries[$identity]['selection'] ??= [ 'start' => $candidate['start'] ?? 0,
				'expected' => $candidate['raw'] ?? $selection ];
		}
		$output->setExtensionData( self::DATA_KEY, $entries );
		$output->addModules( [ 'ext.layers.history' ] );
		return [ 'creation' => $identity, 'noEdit' => in_array( 'noedit',
			array_map( static fn ( string $option ): string => strtolower( trim( explode( '=', $option, 2 )[0] ) ),
				$candidate['options'] ), true ) ];
	}

	/**
	 * @param int $pageId
	 * @param int $revisionId
	 * @param string $kind
	 * @param string|null $fileTitle
	 * @param string $name
	 * @param int|null $page Internal PDF page; other media keep their existing identity
	 * @return string
	 */
	public static function identity( int $pageId, int $revisionId, string $kind, ?string $fileTitle,
		string $name, ?int $page = null
	): string {
		return json_encode( array_merge( [ $pageId, $revisionId, $kind, $fileTitle, DrawingName::key( $name ) ],
			$kind === 'pdf' ? [ $page ] : [] ),
			JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR );
	}

	/**
	 * @param OutputPage $out
	 * @param ParserOutput $parsed Shared parser cache object; never mutated
	 * @param PageOwnedPilot $pilot
	 */
	public static function output( OutputPage $out, ParserOutput $parsed, PageOwnedPilot $pilot ): void {
		$entries = $parsed->getExtensionData( self::DATA_KEY );
		$request = $out->getRequest();
		if ( !is_array( $entries ) || !$entries || $request->getVal( 'action', 'view' ) !== 'view' ||
			$request->getCheck( 'oldid' ) || $request->getCheck( 'diff' ) ) {
			return;
		}
		$services = MediaWikiServices::getInstance();
		$owner = $out->getTitle();
		$authority = $out->getAuthority();
		$revisionId = $out->getRevisionId();
		$revision = $owner ? $services->getRevisionLookup()->getRevisionByTitle( $owner, 0,
			IDBAccessObject::READ_LATEST ) : null;
		if ( !$revision || $revision->getId() !== $revisionId ||
			!$pilot->getScope()->includesRevision( $owner, $revision ) ||
			!$authority->definitelyCan( 'read', $owner ) ||
			!RevisionRecord::userCanBitfield( $revision->getVisibility(), RevisionRecord::DELETED_TEXT,
				$authority, $revision->getPage() ) ) {
			return;
		}
		$edits = [];
		$selections = $pilot->listCreationOverlaySelections( $revision->getPageId(), $revisionId, $authority );
		foreach ( $selections as $entry ) {
			$key = self::identity( $revision->getPageId(), $revisionId, $entry['kind'], $entry['fileTitle'],
				$entry['label'], $entry['page'] );
			$edits[$key] = SpecialPage::getTitleFor( 'EditLayersPage' )->getLocalURL( $entry['params'] );
		}
		$config = $services->getMainConfig();
		$titles = $services->getTitleFactory();
		$repo = $services->getRepoGroup()->getLocalRepo();
		$new = new NewPageDrawing( new SourceVersionResolver( $repo, $titles ),
			new SourceRenditions( $services->getUrlUtils() ), $repo, $titles, [
				'width' => $config->get( 'LayersSlideDefaultWidth' ),
				'height' => $config->get( 'LayersSlideDefaultHeight' ),
				'backgroundColor' => $config->get( 'LayersSlideDefaultBackground' ) ] );
		$controls = [];
		foreach ( $entries as $key => $entry ) {
			try {
				if ( is_array( $entry ) && ( $entry['kind'] ?? null ) === 'pdf' ) {
					$viewer = ( new PageMissingPdfViewerReadService( $services, $pilot->getScope() ) )->read(
						$revision->getPageId(), $revisionId, $entry['selection']['start'],
						$entry['selection']['expected'], $authority );
					if ( self::identity( $viewer['pageId'], $viewer['revisionId'], 'pdf',
						$viewer['pages'][0]['surface']['source']['fileTitle'], $viewer['label'],
						$viewer['initialPage'] ) !== $key ) {
						continue;
					}
					$controls[$key] = [ 'identity' => $key, 'label' => $viewer['label'], 'kind' => 'pdf',
						'preview' => [ 'kind' => 'pdf', 'layers' => [], 'viewer' => $viewer,
							'selection' => [ 'pageId' => $viewer['pageId'], 'revisionId' => $revisionId ] +
								$entry['selection'] ] ];
				} else {
					if ( !is_array( $entry ) || !in_array( $entry['kind'] ?? null, [ 'image', 'slide' ], true ) ||
						self::identity( $revision->getPageId(), $revisionId, $entry['kind'],
							$entry['fileTitle'] ?? $entry['surfaceId'] ?? null, $entry['label'] ) !== $key ) {
						continue;
					}
					$prepared = $new->prepare( $revision->getPageId(), $revisionId, [
						'kind' => $entry['kind'] === 'image' ? 'file' : 'slide',
						'target' => $entry['fileTitle'] ?? $entry['label'], 'options' => [] ],
						$entry['label'], $authority );
					$surface = $prepared['surface'];
					$surface['canvas'] = ( $entry['canvas'] ?? [] ) + $surface['canvas'];
					if ( $surface['kind'] !== $entry['kind'] ) {
						continue;
					}
					$controls[$key] = [ 'identity' => $key, 'label' => $entry['label'], 'kind' => $entry['kind'],
						'preview' => [ 'kind' => $entry['kind'], 'layers' => [],
							'baseWidth' => $surface['canvas']['width'], 'baseHeight' => $surface['canvas']['height'],
							'backgroundColor' => $surface['canvas']['backgroundColor'],
							'imageUrl' => $prepared['rendition']['url'] ?? null ] ];
				}
				if ( isset( $edits[$key] ) ) {
					$controls[$key]['editUrl'] = $edits[$key];
				} elseif ( isset( $entry['templateSelection'] ) && $authority->getUser()->isRegistered() &&
					$authority->definitelyCan( 'edit', $owner ) && $authority->definitelyCan( 'editlayers', $owner ) ) {
					$controls[$key]['editUrl'] = SpecialPage::getTitleFor( 'EditLayersPage' )->getLocalURL( [
						'pageid' => $revision->getPageId(), 'revid' => $revisionId,
						'start' => 0, 'expected' => $entry['templateSelection']
					] );
				}
			} catch ( \DomainException | \InvalidArgumentException $error ) {
				continue;
			}
		}
		if ( $controls ) {
			$out->addJsConfigVars( 'wgLayersCreationOverlays', $controls );
			$out->addModules( 'ext.layers.history' );
		}
	}
}
