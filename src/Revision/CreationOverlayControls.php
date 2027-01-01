<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Content\LayersDocumentContent;
use MediaWiki\Extension\Layers\Hooks\BoundFileHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\Extension\Layers\Utility\SetNameResolver;
use MediaWiki\Extension\Layers\Validation\SlideCanvasOptions;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Linker\Linker;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Parser\Parser;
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
	private const NATIVE_PENDING_KEY = 'layers-native-creation-pending-v1';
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
		return ( new TemplateCreationCandidates( $parser, $main, $owner, $revisionId ) )->resolve( $expected, $view );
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
		$entry = self::missingEntry( $revision, $named, $kind, $target, $candidate,
			$file instanceof LocalFile ? $file : null, $page );
		if ( !$entry ) {
			return false;
		}
		self::storeEntry( $parser->getOutput(), $entry );
		return self::markers( $entry, $candidate );
	}

	/** Retry previously cached creation placeholders without authored slide geometry. */
	public static function acceptCachedCanvases( ParserOutput $output ): bool {
		$entries = $output->getExtensionData( self::DATA_KEY );
		foreach ( is_array( $entries ) ? $entries : [] as $entry ) {
			if ( ( $entry['kind'] ?? null ) === 'slide' && !is_array( $entry['canvas'] ?? null ) ) {
				return false;
			}
		}
		return true;
	}

	/** Register a witnessed saved occurrence. Repeats and expanded media require private replacement. */
	public static function missingForRevision( Title $owner, RevisionRecord $revision, ParserOutput $output,
		array $named, array $candidate, ?LocalFile $file = null, ?int $sourcePage = null, bool $exactSource = false
	): array|false {
		if ( !self::currentOwner( $owner, $revision ) || !$file || $file->isOld() || !$file->exists() ||
			!$file->isVisible() || $file->isDeleted( File::DELETED_FILE ) ||
			$file->getRepo() !== MediaWikiServices::getInstance()->getRepoGroup()->getLocalRepo() ||
			( $candidate['kind'] ?? null ) !== 'file' || ( $candidate['target'] ?? null ) !== 'File:' . $file->getName()
		) {
			return false;
		}
		$main = $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		$expanded = ( $candidate['expanded'] ?? false ) === true;
		if ( !$main instanceof WikitextContent ||
			!self::matchesNamedCandidate( $candidate, $named, $revision->getPageId() ) ) {
			return false;
		}
		if ( $expanded ) {
			if ( !$exactSource || !is_string( $candidate['templateProof'] ?? null ) ) {
				return false;
			}
		} else {
			$raw = $candidate['raw'] ?? null;
			$start = $candidate['start'] ?? null;
			if ( !is_string( $raw ) || $raw === '' || !is_int( $start ) || $start < 0 ||
				( $candidate['length'] ?? null ) !== strlen( $raw ) ||
				substr( $main->getText(), $start, strlen( $raw ) ) !== $raw ) {
				return false;
			}
		}
		$kind = 'image';
		$page = null;
		if ( $file->getMimeType() === 'application/pdf' ) {
			$count = $file->pageCount();
			$page = $sourcePage ?? 1;
			if ( !is_int( $count ) || $count < 1 || $count > DocumentSchema::MAX_SURFACES ||
				$page < 1 || $page > $count
			) {
				return false;
			}
			$kind = 'pdf';
		}
		if ( $exactSource ) {
			if ( $kind === 'image' && !PinnedImageSource::supportsMime( $file ) ) {
				return false;
			}
			try {
				( new SourceRenderAdmission() )->assertCanRender( $file, $page ?? 1 );
			} catch ( \DomainException $error ) {
				return false;
			}
		}
		$witness = LegacyRowSelection::sourceWitness( $file );
		$entry = self::missingEntry( $revision, $named, $kind, $candidate['target'], $candidate, $file, $page );
		if ( !$entry || $witness === null || ( $expanded && $candidate['templateProof'] !== $entry['templateView'] ) ) {
			return false;
		}
		if ( $exactSource ) {
			$entry['nativeExactSource'] = true;
			$entry['selection'] = [ 'start' => $expanded ? 0 : $candidate['start'],
				'expected' => $expanded ? $entry['templateView'] : $candidate['raw'] ];
		}
		// Server-side opaque identity only; request controls compare it to the newly admitted source.
		$entry['nativeSourceWitness'] = $witness;
		$markers = self::markers( $entry, $candidate );
		$entry['nativeNoEdit'] = $markers['noEdit'];
		self::storeEntry( $output, $entry );
		return $markers;
	}

	/** Native compatibility fragments cannot independently prove the owner's complete main text. */
	public static function isNativeFragment( Parser $parser ): bool {
		return $parser->getOptions()->getUseParsoid() && method_exists( $parser, 'useParsoidFragments' ) &&
			$parser->useParsoidFragments();
	}

	public static function missingNativeSlide( Parser $parser, array $named, string $target, array $options,
		?string $surfaceId = null, array $canvas = []
	): array|false {
		$revision = $parser->getRevisionRecordObject();
		if ( !self::isNativeFragment( $parser ) || $parser->getOptions()->getIsPreview() || !$revision ||
			!self::currentOwner( $parser->getTitle(), $revision ) || $revision->getPageId() !== $named['pageId']
		) {
			return false;
		}
		if ( $surfaceId !== null ) {
			if ( $surfaceId !== LayerSetIdentity::templateSlideId( $target, $named['name'], $revision->getId() ) ) {
				return false;
			}
			$candidate = [ 'kind' => 'slide', 'target' => $target, 'options' => $options,
				'surfaceId' => $surfaceId, 'canvas' => $canvas, 'expanded' => true ];
		} else {
			$candidate = self::directSlideCandidate( $parser, $revision, $target, $options );
			if ( !$candidate || !self::matchesNamedCandidate( $candidate, $named, $revision->getPageId() ) ) {
				return false;
			}
		}
		$entry = self::missingEntry( $revision, $named, 'slide', null, $candidate, null, null );
		if ( !$entry ) {
			return false;
		}
		// Compatibility parser metadata is merged from separate fragments. Do not expose controls
		// until the main Parsoid output has verified the exact full saved revision and title.
		$output = $parser->getOutput();
		$output->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$markers = self::markers( $entry, $candidate );
		$entry['nativeNoEdit'] = $markers['noEdit'];
		$output->appendExtensionData( self::NATIVE_PENDING_KEY, JsonSnapshotCodec::encode( $entry ) );
		return $markers;
	}

	private static function directSlideCandidate( Parser $parser, RevisionRecord $revision, string $target,
		array $options
	): ?array {
		$main = $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
		if ( !$main instanceof WikitextContent ) {
			return null;
		}
		try {
			foreach ( ( new DirectEmbeddingRewriter( $parser->getTags() ) )->scan( $main->getText(),
				static fn ( string $file ): ?string => null ) as $candidate ) {
				if ( $candidate['kind'] === 'slide' && $candidate['target'] === $target &&
					array_map( 'trim', $candidate['options'] ) === $options ) {
					return $candidate;
				}
			}
		} catch ( \InvalidArgumentException $error ) {
			return null;
		}
		return null;
	}

	private static function matchesNamedCandidate( array $candidate, array $named, int $pageId ): bool {
		try {
			if ( PageOwnedBindingOptions::extract( $candidate['options'] ) !== null ) {
				return false;
			}
			$actual = PageOwnedBindingOptions::named( $candidate['options'], $candidate['kind'],
				$candidate['target'], $pageId );
			return $actual !== null && $actual['pageId'] === $pageId && $named['pageId'] === $pageId &&
				DrawingName::key( $actual['name'] ) === DrawingName::key( $named['name'] );
		} catch ( \InvalidArgumentException $error ) {
			return false;
		}
	}

	private static function currentOwner( Title $owner, RevisionRecord $revision ): bool {
		$services = MediaWikiServices::getInstance();
		if ( !MigrationState::isCompleteNow() || $revision->getId() < 1 || $revision->getPageId() < 1 ||
			!$revision->getPage()->isSamePageAs( $owner ) ||
			( $revision->getVisibility() & RevisionRecord::DELETED_TEXT ) ||
			!$services->getService( 'LayersPageOwnedPilot' )->getScope()->includesRevision( $owner, $revision ) ) {
			return false;
		}
		$current = $services->getRevisionLookup()->getRevisionByTitle( $owner, 0, IDBAccessObject::READ_LATEST );
		return $current && $current->getId() === $revision->getId() && $current->getPage()->isSamePageAs( $owner ) &&
			!( $current->getVisibility() & RevisionRecord::DELETED_TEXT );
	}

	public static function hasPendingNativeOutput( ParserOutput $output ): bool {
		return (bool)$output->getExtensionData( self::NATIVE_PENDING_KEY );
	}

	/** @return array{pending:string[],admitted:string[]} */
	public static function qualifyNativeOutput( ParserOutput $output, Title $owner, ?RevisionRecord $revision ): array {
		$pending = $output->getExtensionData( self::NATIVE_PENDING_KEY );
		if ( $pending === null ) {
			return [ 'pending' => [], 'admitted' => [] ];
		}
		$output->setExtensionData( self::NATIVE_PENDING_KEY, null );
		$current = $revision && self::currentOwner( $owner, $revision );
		$identified = $accepted = $conflicts = [];
		foreach ( is_array( $pending ) ? array_keys( $pending ) : [] as $encoded ) {
			$entry = is_string( $encoded ) ? json_decode( $encoded, true ) : null;
			if ( !is_array( $entry ) || !is_string( $entry['identity'] ?? null ) ||
				!is_string( $entry['label'] ?? null ) || ( $entry['kind'] ?? null ) !== 'slide' ||
				( isset( $entry['surfaceId'] ) && !is_string( $entry['surfaceId'] ) )
			) {
				continue;
			}
			$key = $entry['identity'];
			$identified[$key] = true;
			if ( !$current || self::identity( $revision->getPageId(), $revision->getId(), 'slide',
				$entry['surfaceId'] ?? null, $entry['label'] ) !== $key || isset( $conflicts[$key] ) ) {
				continue;
			}
			if ( isset( $accepted[$key] ) && $accepted[$key] !== $entry ) {
				// A repeated noedit occurrence may share a valid template View context. Different
				// geometry or different selection witnesses must never borrow one another's entry.
				$perOccurrence = [ 'templateSelection' => true, 'nativeNoEdit' => true ];
				$fields = array_diff_key( $entry, $perOccurrence );
				$prior = array_diff_key( $accepted[$key], $perOccurrence );
				if ( $fields !== $prior ) {
					unset( $accepted[$key] );
					$conflicts[$key] = true;
					continue;
				}
				$readOnly = ( $entry['nativeNoEdit'] ?? false ) && ( $accepted[$key]['nativeNoEdit'] ?? false );
				$entry += $accepted[$key];
				$entry['nativeNoEdit'] = $readOnly;
			}
			$accepted[$key] = $entry;
		}
		foreach ( $accepted as $entry ) {
			self::storeEntry( $output, $entry );
		}
		return [ 'pending' => array_keys( $identified ), 'admitted' => array_keys( $accepted ) ];
	}

	/** Shared public identity and selection admission for legacy and native occurrences. */
	private static function missingEntry( RevisionRecord $revision, array $named, string $kind, ?string $target,
		array $candidate, ?LocalFile $file, ?int $page
	): array|false {
		$isFile = $kind === 'image' || $kind === 'pdf';
		if ( $revision->hasSlot( PageRevisionWriter::SLOT ) ) {
			$content = $revision->getContent( PageRevisionWriter::SLOT, RevisionRecord::RAW );
			if ( !$content instanceof LayersDocumentContent || !$content->isReadable() ) {
				return false;
			}
			$names = [ $named ];
			if ( isset( $candidate['surfaceId'] ) ) {
				$scope = LayerSetIdentity::templateSlideScope( $candidate['surfaceId'] );
				if ( $scope === null || $isFile ) {
					return false;
				}
				$names = [ $named + [ 'slideScope' => $scope ], [ 'pageId' => $named['pageId'],
					'name' => $candidate['target'] ] ];
			}
			foreach ( json_decode( $content->getText(), true )['surfaces'] as $surface ) {
				foreach ( $names as $name ) {
					// Test each member individually. An ambiguous or unreadable existing set is
					// still occupied, including any other page of a whole-PDF layer set.
					if ( PageOwnedBinding::resolveNamed( $name, [ $surface ], $isFile ? 'file' : 'slide',
						$isFile ? $target : null ) !== null ) {
						return false;
					}
				}
			}
		}
		if ( $isFile && ( !$file || !$file->exists() || ( $kind === 'image' &&
			!str_starts_with( $file->getMimeType(), 'image/' ) ) ) ) {
			return false;
		}
		if ( $kind === 'slide' && !isset( $candidate['canvas'] ) ) {
			$config = MediaWikiServices::getInstance()->getMainConfig();
			$candidate['canvas'] = SlideCanvasOptions::fromLiteralOptions( $candidate['options'],
				(int)$config->get( 'LayersSlideMaxWidth' ), (int)$config->get( 'LayersSlideMaxHeight' ) );
		}
		$identity = self::identity( $revision->getPageId(), $revision->getId(), $kind,
			$isFile ? $target : ( $candidate['surfaceId'] ?? null ), $named['name'], $page );
		$entry = [ 'identity' => $identity, 'label' => $named['name'], 'kind' => $kind,
			'fileTitle' => $isFile ? $target : null ] + array_intersect_key( $candidate,
			[ 'surfaceId' => true, 'canvas' => true ] );
		if ( isset( $candidate['expanded'] ) ) {
			$selection = TemplateCreationCandidates::selection( $identity, $file, $candidate['canvas'] ?? null );
			$entry['templateView'] = $selection;
			if ( !self::hasNoEditOption( $candidate['options'] ) ) {
				$entry['templateSelection'] = $selection;
			}
		}
		if ( $kind === 'pdf' ) {
			$entry['page'] = $page;
			$expected = $candidate['raw'] ?? $selection ?? null;
			if ( !is_string( $expected ) || $expected === '' ) {
				return false;
			}
			$entry['selection'] = [ 'start' => $candidate['start'] ?? 0, 'expected' => $expected ];
		}
		return $entry;
	}

	private static function storeEntry( ParserOutput $output, array $entry ): void {
		$output->setOutputFlag( ParserOutputFlags::VARY_REVISION );
		$entries = $output->getExtensionData( self::DATA_KEY ) ?? [];
		$identity = $entry['identity'];
		$entries[$identity] ??= $entry;
		if ( isset( $entry['nativeSourceWitness'] ) && isset( $entries[$identity]['nativeSourceWitness'] ) &&
			$entry['nativeSourceWitness'] !== $entries[$identity]['nativeSourceWitness'] ) {
			$entries[$identity]['nativeConflict'] = true;
		}
		if ( $entry['nativeExactSource'] ?? false ) {
			if ( !( $entries[$identity]['nativeExactSource'] ?? false ) ) {
				$entries[$identity]['selection'] = $entry['selection'];
			}
			$entries[$identity]['nativeExactSource'] = true;
		}
		if ( array_key_exists( 'nativeNoEdit', $entries[$identity] ) || array_key_exists( 'nativeNoEdit', $entry ) ) {
			// Each host still has its own noedit marker. A shared identity needs an editor
			// route if even one of its occurrences is editable.
			$entries[$identity]['nativeNoEdit'] = ( $entries[$identity]['nativeNoEdit'] ?? false ) &&
				( $entry['nativeNoEdit'] ?? false );
		}
		foreach ( [ 'templateView', 'templateSelection', 'page', 'nativeSourceWitness' ] as $field ) {
			if ( isset( $entry[$field] ) ) {
				$entries[$identity][$field] = $entry[$field];
			}
		}
		$output->setExtensionData( self::DATA_KEY, $entries );
		$output->addModules( [ 'ext.layers.history' ] );
	}

	private static function markers( array $entry, array $candidate ): array {
		return [ 'creation' => $entry['identity'], 'noEdit' => in_array( 'noedit',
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
			$edits[$key] = $entry['params'];
		}
		$config = $services->getMainConfig();
		$titles = $services->getTitleFactory();
		$repo = $services->getRepoGroup()->getLocalRepo();
		$new = new NewPageDrawing( new SourceVersionResolver( $repo, $titles ),
			new SourceRenditions( $services->getUrlUtils() ), $repo, $titles, [
				'width' => $config->get( 'LayersSlideDefaultWidth' ),
				'height' => $config->get( 'LayersSlideDefaultHeight' ),
				'maxWidth' => $config->get( 'LayersSlideMaxWidth' ),
				'maxHeight' => $config->get( 'LayersSlideMaxHeight' ),
				'backgroundColor' => $config->get( 'LayersSlideDefaultBackground' ) ] );
		$controls = [];
		$templates = null;
		$direct = new DirectCreationCandidates( $services );
		$pdfReader = null;
		$imageReader = null;
		foreach ( $entries as $key => $entry ) {
			try {
				if ( !is_array( $entry ) || ( $entry['nativeConflict'] ?? false ) ) {
					continue;
				}
				$nativeExact = ( $entry['nativeExactSource'] ?? false ) === true;
				$nativeFile = null;
				if ( is_array( $entry ) && array_key_exists( 'nativeSourceWitness', $entry ) ) {
					$title = $titles->newFromText( $entry['fileTitle'] ?? '' );
					$file = $title ? $repo->findFile( $title, [ 'latest' => true, 'ignoreRedirect' => true ] ) : null;
					$witness = $file instanceof LocalFile && $file->isVisible() &&
						!$file->isDeleted( File::DELETED_FILE ) ? LegacyRowSelection::sourceWitness( $file ) : null;
					if ( $witness === null || $witness !== $entry['nativeSourceWitness'] ) {
						continue;
					}
					$nativeFile = $file;
				}
				if ( $nativeExact ) {
					if ( !$nativeFile || !is_array( $entry['selection'] ?? null ) ||
						!is_int( $entry['selection']['start'] ?? null ) ||
						!is_string( $entry['selection']['expected'] ?? null ) ) {
						continue;
					}
					( new SourceRenderAdmission() )->assertCanRender( $nativeFile, $entry['page'] ?? 1 );
					if ( isset( $entry['templateView'] ) ) {
						$main = $revision->getContent( SlotRecord::MAIN, RevisionRecord::RAW );
						if ( !$main instanceof WikitextContent ) {
							continue;
						}
						$templates ??= new TemplateCreationCandidates( $services->getParserFactory()->create(),
							$main, $owner, $revisionId );
						if ( !$templates->find( $key, $entry['templateView'], true ) ) {
							continue;
						}
					}
				}
				if ( ( $entry['kind'] ?? null ) === 'pdf' ) {
					$pdfReader ??= new PageMissingPdfViewerReadService( $services, $pilot->getScope() );
					$viewer = $pdfReader->read( $revision->getPageId(), $revisionId, $entry['selection']['start'],
						$entry['selection']['expected'], $authority, $nativeExact ? $templates : null, $direct );
					if ( self::identity( $viewer['pageId'], $viewer['revisionId'], 'pdf',
						$viewer['pages'][0]['surface']['source']['fileTitle'], $viewer['label'],
						$viewer['initialPage'] ) !== $key || ( $nativeFile &&
						!self::matchesNativePin( $nativeFile, $viewer['pages'][0]['surface']['source'] ) ) ) {
						continue;
					}
					$surface = $viewer['pages'][0]['surface'];
					$controls[$key] = [ 'identity' => $key, 'label' => $viewer['label'], 'kind' => 'pdf',
						'preview' => [ 'kind' => 'pdf', 'layers' => [], 'viewer' => $viewer,
							'selection' => [ 'pageId' => $viewer['pageId'], 'revisionId' => $revisionId ] +
								$entry['selection'] ] ];
				} elseif ( $nativeExact && ( $entry['kind'] ?? null ) === 'image' ) {
					$imageReader ??= new PageMissingImageViewerReadService( $services, $pilot->getScope() );
					$viewer = $imageReader->read( $revision->getPageId(), $revisionId, $entry['selection']['start'],
						$entry['selection']['expected'], $authority, $templates, $direct );
					$surface = $viewer['pages'][0]['surface'];
					if ( self::identity( $viewer['pageId'], $viewer['revisionId'], 'image',
						$surface['source']['fileTitle'], $viewer['label'] ) !== $key ||
						!self::matchesNativePin( $nativeFile, $surface['source'] ) ) {
						continue;
					}
					$controls[$key] = [ 'identity' => $key, 'label' => $viewer['label'], 'kind' => 'image',
						'preview' => [ 'kind' => 'image', 'layers' => [],
							'baseWidth' => $surface['canvas']['width'], 'baseHeight' => $surface['canvas']['height'],
							'backgroundColor' => $surface['canvas']['backgroundColor'],
							'imageUrl' => $viewer['source']['url'] ] ];
				} else {
					if ( !in_array( $entry['kind'] ?? null, [ 'image', 'slide' ], true ) ||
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
					if ( $surface['kind'] !== $entry['kind'] || ( $nativeFile &&
						!self::matchesNativePin( $nativeFile, $surface['source'] ?? [] ) ) ) {
						continue;
					}
					$controls[$key] = [ 'identity' => $key, 'label' => $entry['label'], 'kind' => $entry['kind'],
						'preview' => [ 'kind' => $entry['kind'], 'layers' => [],
							'baseWidth' => $surface['canvas']['width'], 'baseHeight' => $surface['canvas']['height'],
							'backgroundColor' => $surface['canvas']['backgroundColor'],
							'imageUrl' => $prepared['rendition']['url'] ?? null ] ];
				}
				if ( $nativeExact ) {
					$controls[$key]['exactSource'] = true;
				}
				if ( $entry['nativeNoEdit'] ?? false ) {
					continue;
				}
				$params = $edits[$key] ?? null;
				if ( $params === null && isset( $entry['templateSelection'] ) &&
					$authority->getUser()->isRegistered() &&
					$authority->definitelyCan( 'edit', $owner ) && $authority->definitelyCan( 'editlayers', $owner ) &&
					( !$nativeExact || $templates?->find( $key, $entry['templateSelection'], false ) ) ) {
					$params = [ 'pageid' => $revision->getPageId(), 'revid' => $revisionId,
						'start' => 0, 'expected' => $entry['templateSelection'] ];
				}
				if ( $params !== null ) {
					if ( $nativeExact ) {
						$params['sourcekey'] = PageMissingMediaViewerReadService::sourceKey( $params['pageid'],
							$params['revid'], $params['start'], $params['expected'], $surface );
					}
					$controls[$key]['editUrl'] = SpecialPage::getTitleFor( 'EditLayersPage' )->getLocalURL( $params );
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

	private static function matchesNativePin( LocalFile $file, array $pin ): bool {
		return ( $pin['repository'] ?? null ) === 'local' &&
			( $pin['fileTitle'] ?? null ) === 'File:' . $file->getName() &&
			( $pin['timestamp'] ?? null ) === $file->getTimestamp() && ( $pin['sha1'] ?? null ) === $file->getSha1();
	}
}
