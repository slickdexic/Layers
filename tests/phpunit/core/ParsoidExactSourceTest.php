<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use DOMElement;
use DOMXPath;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Rest\PinnedPdfHandler;
use MediaWiki\Extension\Layers\Revision\SourceRenditions;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\LocalRepo;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Permissions\Authority;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Rest\Module\Module;
use MediaWiki\Rest\RequestData;
use MediaWiki\Rest\Response;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Session\Session;
use MediaWiki\Title\Title;
use Wikimedia\TestingAccessWrapper;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaDecoration
 * @group Database
 * @group API
 */
class ParsoidExactSourceTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	private const REPLACEMENT = '20260907120000';

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47', '<' ) ||
			!ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' )
		) {
			$this->markTestSkipped( 'Exact native PDF rendering requires MediaWiki 1.47 and PDF Handler.' );
		}
		$this->setUpIsolatedLocalRepoFixture();
		$repo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		self::guardIsolatedFixtureRepository( $repo );
		$this->setNativeRepoLookup( $repo );
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideConfigValue( 'RateLimits', [] );
	}

	private function setNativeRepoLookup( LocalRepo $repo, ?LocalRepo $local = null ): void {
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $local ?? $repo );
		$repos->method( 'findFile' )->willReturnCallback(
			static fn ( $title, $options = [] ) => $repo->findFile( $title, $options )
		);
		// Native Parsoid batches distinct PDF page requests, even for the same title.
		$repos->method( 'findFiles' )->willReturnCallback( static function ( array $files, $flags = 0 ) use ( $repo ) {
			$lookups = [];
			foreach ( $files as $file ) {
				$item = is_array( $file ) ? $file : [ 'title' => $file ];
				$title = File::normalizeTitle( $item['title'] );
				if ( $title ) {
					$item['title'] = $title;
					$lookups[$title->getDBkey()] = $item;
				}
			}
			return $repo->findFiles( $lookups, $flags );
		} );
		$this->setService( 'RepoGroup', $repos );
	}

	protected function tearDown(): void {
		if ( version_compare( MW_VERSION, '1.47', '>=' ) &&
			ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' )
		) {
			MigrationState::clear( $this->getDb() );
		}
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	public static function provideEmbeds(): iterable {
		yield 'ordinary thumbnails' => [ false ];
		yield 'packed gallery' => [ true ];
	}

	/** @dataProvider provideEmbeds */
	public function testRepeatedLegacyIdsResolveTheirOwnPrivateSources( bool $gallery ): void {
		$name = 'Layers-native-legacy-source-' . wfRandomString( 8 ) . '.pdf';
		$originalAsset = 'test-multipage-replacement.pdf';
		$old = $this->upload( $name, $originalAsset );
		$oldHash = $old->getSha1();
		$oldTime = $old->getTimestamp();
		$oldWidth = $old->getWidth( 1 );
		$oldHeight = $old->getHeight( 1 );
		$oldId = $this->saveSet( $old, 'Private previous set', 1, 'Previous archived layer sentinel' );
		$current = $this->upload( $name, 'test-multipage.pdf', self::REPLACEMENT );
		$this->assertFixtureReplacement( $name, self::REPLACEMENT );
		$this->assertSame( 2, $current->pageCount() );
		$this->assertNotSame( $oldHash, $current->getSha1() );
		$currentId = $this->saveSet( $current, 'Private latest set', 1, 'Latest current layer sentinel', 2 );
		$archived = $this->archivedFile( $current->getTitle(), $oldTime );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );

		$source = $this->twoOccurrences( $name, $gallery, "id:$oldId", "id:$currentId" );
		[ $html, $images, $captions ] = $this->render( $this->saveSource( $source ), $reader, $gallery );
		[ , $plain, $plainCaptions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery ) ), $reader, $gallery
		);
		$this->assertNativeOccurrences( $images, $captions, $plain, $plainCaptions );
		foreach ( [ $oldId, $currentId ] as $index => $id ) {
			$this->assertSame( '1', $images[$index]->getAttribute( 'data-layers-private-source' ) );
			$this->assertSame( (string)$id, $images[$index]->getAttribute( 'data-layer-setid' ) );
			$this->assertSame( 1, substr_count( $html, 'data-layer-setid="' . $id . '"' ) );
		}
		$this->assertPrivateMarkup( $html, [ $archived->getUrl(), $oldHash, 'Previous archived layer sentinel',
			'Latest current layer sentinel', 'Private previous set', 'Private latest set' ] );

		$oldResult = $this->legacyRead( $name, $oldId, $reader );
		$this->assertSame( 'Previous archived layer sentinel', $oldResult['layerset']['data']['layers'][0]['text'] );
		$this->assertSame( 0, $oldResult['sourceIsCurrent'] );
		$this->assertSame( $archived->getUrl(), $oldResult['sourceUrl'] );
		$this->assertSame( 1, $oldResult['page'] );
		$this->assertSame( $oldWidth, $oldResult['baseWidth'] );
		$this->assertSame( $oldHeight, $oldResult['baseHeight'] );
		$url = $oldResult['sourceAssetUrl'];
		$this->assertStringContainsString( '/layers/v0/legacy-source?', $url );
		$response = $this->privateAsset( $url, $reader, 'GET' );
		$this->assertSame( 200, $response->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$this->assertPdfBytes( $response, $originalAsset );

		$recent = $this->legacyRead( $name, $currentId, $reader );
		$this->assertSame( 'Latest current layer sentinel', $recent['layerset']['data']['layers'][0]['text'] );
		$this->assertSame( 1, $recent['sourceIsCurrent'] );
		$this->assertSame( $current->getUrl(), $recent['sourceUrl'] );
		$this->assertSame( 2, $recent['page'] );

		$this->hideOriginal( $current, $oldTime );
		foreach ( [ 'GET', 'HEAD' ] as $method ) {
			$hidden = $this->privateAsset( $url, $reader, $method );
			$this->assertSame( 404, $hidden->getStatusCode() );
			$this->assertStringContainsString( 'no-store', $hidden->getHeaderLine( 'Cache-Control' ) );
		}
		try {
			$this->legacyRead( $name, $oldId, $reader );
			$this->fail( 'The hidden historical upload was returned.' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( self::apiExceptionHasCode( $error, 'setnotfound' ) );
		}
		$this->assertSame( $recent, $this->legacyRead( $name, $currentId, $reader ) );
	}

	/** @dataProvider provideEmbeds */
	public function testNamedAndDefaultRepeatsRequirePrivatePixelsAndKeepNativeMedia( bool $gallery ): void {
		$name = 'Layers-native-repeat-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->upload( $name, 'test-multipage.pdf' );
		$this->saveSet( $file, 'Private default name', 1, 'Private default layer' );
		$this->saveSet( $file, 'Named current set', 1, 'Private named layer', 2 );
		[ , $plain, $plainCaptions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'off', 'off' ) ), $this->actor, $gallery
		);
		[ $html, $images, $captions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'on', 'name:Named current set' ) ),
			$this->actor, $gallery
		);
		$this->assertNativeOccurrences( $images, $captions, $plain, $plainCaptions );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		foreach ( [ 'on', 'name:Named current set' ] as $index => $intent ) {
			$this->assertSame( $intent, $images[$index]->getAttribute( 'data-layers-intent' ) );
			$this->assertSame( $name, $images[$index]->getAttribute( 'data-file-name' ) );
			$this->assertSame( $witness, $images[$index]->getAttribute( 'data-layers-source' ) );
			$this->assertSame( '1', $images[$index]->getAttribute( 'data-layers-deferred' ) );
			$this->assertSame( '1', $images[$index]->getAttribute( 'data-layers-private-source' ) );
			$this->assertFalse( $plain[$index]->hasAttribute( 'data-layers-deferred' ) );
			$this->assertFalse( $plain[$index]->hasAttribute( 'data-layers-private-source' ) );
		}
		$this->assertSame( '2', $images[1]->getAttribute( 'data-page' ) );
		$this->assertPrivateMarkup( $html, [ 'Private default name', 'Private default layer', 'Private named layer',
			'data-layer-setid=', 'data-layer-setname=', 'data-layers-archive-source=', $file->getSha1() ] );
	}

	/** @dataProvider provideEmbeds */
	public function testRepeatedMediaFromAnotherRepositoryKeepNativeRenditions( bool $gallery ): void {
		$name = 'Layers-native-other-repository-' . wfRandomString( 8 ) . '.pdf';
		$this->upload( $name, 'test-multipage.pdf' );
		$sourceRepo = $this->getServiceContainer()->getRepoGroup()->getLocalRepo();
		// Return the same isolated fixture through the repository group as a non-local result.
		$this->setNativeRepoLookup( $sourceRepo, $this->createMock( LocalRepo::class ) );

		[ , $plain, $plainCaptions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'off', 'off' ) ), $this->actor, $gallery
		);
		[ $html, $images, $captions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'on', 'name:Named current set' ) ),
			$this->actor, $gallery
		);
		$this->assertNativeOccurrences( $images, $captions, $plain, $plainCaptions );
		foreach ( [ 'data-layers-deferred=', 'data-layers-private-source=', 'data-layers-source=' ] as $attribute ) {
			$this->assertStringNotContainsString( $attribute, $html );
		}
	}

	/** @dataProvider provideEmbeds */
	public function testRepeatedOwnerNamedAndDefaultPdfUseTheirOwnExactBindings( bool $gallery ): void {
		$name = 'Layers-native-owned-repeat-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->upload( $name, 'test-multipage.pdf' );
		$owner = $this->getExistingTestPage( 'Layer repeated PDF scope ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$first = $this->pdfSurface( $file );
		$first['id'] = 'default-page';
		$first['label'] = 'Default';
		$first['layers'][0]['text'] = 'Private first owner layer';
		$second = $first;
		$second['id'] = 'reviewed-page';
		$second['label'] = 'Second review';
		$second['canvas']['width'] = $file->getWidth( 2 );
		$second['canvas']['height'] = $file->getHeight( 2 );
		$second['source']['page'] = 2;
		$second['layers'][0]['text'] = 'Private second owner layer';
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$wikitext = $this->twoOccurrences( $name, $gallery, 'on', 'Second review' );
		$id = $publisher->publish( $title, $this->actor, $owner->getLatest(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $first, $second ] ], JSON_THROW_ON_ERROR ),
			'Synthetic repeated owner PDF', new WikitextContent( $wikitext ), $owner->getId() );
		MigrationState::markComplete( $this->getDb() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );

		[ , $plain, $plainCaptions ] = $this->render(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'off', 'off' ) ), $reader, $gallery
		);
		[ $html, $images, $captions ] = $this->render( $revision, $reader, $gallery );
		$this->assertNativeOccurrences( $images, $captions, $plain, $plainCaptions );
		$bindings = [ 'v1:' . $owner->getId() . ':default-page', 'v1:' . $owner->getId() . ':reviewed-page' ];
		foreach ( $images as $index => $image ) {
			$this->assertSame( $bindings[$index], $image->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( (string)$id, $image->getAttribute( 'data-layers-revision' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-exact-binding' ) );
			$this->assertFalse( $image->hasAttribute( 'data-layers-archive-source' ) );
		}
		$this->assertPrivateMarkup( $html, [ $file->getSha1(), 'Private first owner layer',
			'Private second owner layer', '/layers/v0/pdf?' ] );
		$request = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => implode( '|', $bindings ) ];
		$ordinary = $this->doApiRequest( $request, null, false, $reader )[0]['layersread']['bindings'];
		$exact = $this->doApiRequest(
			$request + [ 'exactsource' => true ], null, false, $reader
		)[0]['layersread']['bindings'];
		foreach ( [ $first, $second ] as $index => $surface ) {
			$binding = $bindings[$index];
			$this->assertArrayNotHasKey( 'assetUrl', $ordinary[$binding]['source'] );
			$bundle = $exact[$binding];
			$this->assertSame( $id, $bundle['revisionId'] );
			$this->assertSame( $surface['source']['page'], $bundle['surface']['source']['page'] );
			$this->assertSame( $file->getSha1(), $bundle['surface']['source']['sha1'] );
			$this->assertSame( $surface['layers'][0]['text'], $bundle['surface']['layers'][0]['text'] );
			$this->assertTrue( $bundle['source']['exactVersion'] );
			$this->assertSame( 2, $bundle['source']['pageCount'] );
			$this->assertExactSourceRoute( $bundle['source']['assetUrl'], 'pdf', $title, $id, $binding );
		}
	}

	public function testRepeatedOwnerImageUsesExactSourceForNamedAndOpaqueBindings(): void {
		$name = 'Layers-native-owned-repeat-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$owner = $this->getExistingTestPage( 'Layer repeated image scope ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$binding = 'v1:' . $owner->getId() . ':owned-image';
		$surface = [
			'id' => 'owned-image', 'label' => 'Image review', 'kind' => 'image',
			'canvas' => [ 'width' => $file->getWidth(), 'height' => $file->getHeight(),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [ [ 'id' => 'note', 'type' => 'text', 'x' => 1, 'y' => 1, 'text' => 'Private image layer' ] ],
			'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $name,
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => 1 ],
		];
		$wikitext = "[[File:$name|thumb|link=First native target|First native caption|layerset=Image review]]\n" .
			"[[File:$name|thumb|link=Second native target|Second native caption|layersbinding=$binding]]";
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$id = $publisher->publish( $title, $this->actor, $owner->getLatest(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ], JSON_THROW_ON_ERROR ),
			'Synthetic repeated owner image', new WikitextContent( $wikitext ), $owner->getId() );
		MigrationState::markComplete( $this->getDb() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		[ $html, $images, $captions ] = $this->render( $revision, $reader, false );
		$this->assertCount( 2, $images );
		$this->assertSame( [ 'First native caption', 'Second native caption' ], $captions );
		$this->assertSame( $images[0]->getAttribute( 'src' ), $images[1]->getAttribute( 'src' ) );
		foreach ( [ 'First_native_target', 'Second_native_target' ] as $index => $target ) {
			$this->assertStringContainsString( $target, $images[$index]->parentNode->getAttribute( 'href' ) );
			$this->assertSame( $binding, $images[$index]->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( '1', $images[$index]->getAttribute( 'data-layers-exact-binding' ) );
		}
		$this->assertPrivateMarkup( $html, [ $file->getSha1(), 'Private image layer', '/layers/v0/image?' ] );
		$bundle = $this->doApiRequest( [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(),
			'revid' => $id, 'binding' => $binding, 'exactsource' => true ], null, false, $reader
		)[0]['layersread']['bindings'][$binding];
		$this->assertSame( $file->getSha1(), $bundle['surface']['source']['sha1'] );
		$this->assertTrue( $bundle['source']['exactVersion'] );
		$this->assertExactSourceRoute( $bundle['source']['assetUrl'], 'image', $title, $id, $binding );
	}

	private function assertExactSourceRoute( string $url, string $kind, Title $owner, int $id, string $binding ): void {
		$this->assertStringEndsWith( '/layers/v0/' . $kind, (string)parse_url( $url, PHP_URL_PATH ) );
		parse_str( (string)parse_url( $url, PHP_URL_QUERY ), $query );
		$this->assertSame( [ 'owner' => $owner->getPrefixedDBkey(), 'revid' => (string)$id, 'binding' => $binding ],
			$query );
	}

	public static function provideMissingOwnerPreviews(): iterable {
		yield 'ordinary saved page' => [ false, 2 ];
		yield 'packed saved page' => [ true, 2 ];
		yield 'ordinary empty page' => [ false, 1 ];
		yield 'packed empty page' => [ true, 1 ];
	}

	/** @dataProvider provideMissingOwnerPreviews */
	public function testMissingOwnerPreviewUsesOnlyTheAuthorizedArchive( bool $gallery, int $savedPage ): void {
		$name = 'Layers-native-owner-missing-' . wfRandomString( 8 ) . '.pdf';
		$old = $this->upload( $name, 'test-multipage.pdf' );
		$this->assertSame( 2, $old->pageCount() );
		$surface = $this->pdfSurface( $old, $savedPage );
		$owner = $this->getExistingTestPage( 'Layers missing owner PDF ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$binding = 'v1:' . $owner->getId() . ':' . $surface['id'];
		$source = $this->twoOccurrences( $name, $gallery, 'off', $surface['label'] );
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$id = $publisher->publish( $title, $this->actor, $owner->getLatest(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ], JSON_THROW_ON_ERROR ),
			'Synthetic missing owner PDF', new WikitextContent( $source ), $owner->getId() );
		MigrationState::markComplete( $this->getDb() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		$current = $this->upload( $name, 'test-multipage-replacement.pdf', self::REPLACEMENT );
		$this->assertFixtureReplacement( $name, self::REPLACEMENT );
		$this->assertSame( 1, $current->pageCount() );
		$archive = $this->archivedFile( $current->getTitle(), $surface['source']['timestamp'] );
		$this->assertSame( $surface['source']['sha1'], $archive->getSha1() );
		$this->assertNotSame( $archive->getSha1(), $current->getSha1() );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );

		[ $html, $placeholder ] = $this->renderMissingPreview( $revision, $reader, $gallery, $name );
		[ , $plain ] = $this->renderMissingPreview(
			$this->saveSource( $this->twoOccurrences( $name, $gallery, 'off', 'off' ) ), $reader, $gallery, $name
		);
		$plainLink = $plain->parentNode->getAttribute( 'href' );
		$this->assertSame( $plainLink, $placeholder->parentNode->getAttribute( 'href' ) );
		$this->assertSame( $plain->localName, $placeholder->localName );
		foreach ( [ 'resource', 'src', 'srcset', 'alt', 'width', 'height', 'data-file-width',
			'data-file-height' ] as $attribute ) {
			$this->assertSame( $plain->getAttribute( $attribute ), $placeholder->getAttribute( $attribute ) );
		}
		$this->assertSame( $plain->textContent, $placeholder->textContent );
		$this->assertFalse( $plain->hasAttribute( 'data-layers-pdf-preview' ) );
		$markers = [ 'data-layers-pdf-preview', 'data-layers-archive-source', 'data-layers-exact-binding' ];
		foreach ( $markers as $marker ) {
			$this->assertSame( '1', $placeholder->getAttribute( $marker ), $marker );
		}
		$this->assertPrivateMarkup( $html, [ $archive->getUrl(), $archive->getSha1(), 'Archived owner PDF layer',
			'/layers/v0/pdf?' ] );

		$params = [ 'action' => 'layersread', 'owner' => $title->getPrefixedText(), 'revid' => $id,
			'binding' => $binding, 'exactsource' => true ];
		$viewerParams = $params + [ 'viewer' => true, 'viewpage' => 2, 'archivepreview' => true ];
		$viewer = $this->doApiRequest( $viewerParams, null, false, $reader )[0]['layersread']['viewer'];
		$this->assertSame( 2, $viewer['targetPage'] );
		$this->assertSame( 2, $viewer['pageCount'] );
		$this->assertTrue( $viewer['source']['exactVersion'] );
		$this->assertTrue( $viewer['source']['archived'] );
		$this->assertSame( $surface['source']['sha1'], $viewer['pages'][0]['surface']['source']['sha1'] );
		$this->assertSame( $savedPage, $viewer['pages'][0]['page'] );
		if ( $savedPage === 2 ) {
			$this->assertSame( $binding, $placeholder->getAttribute( 'data-layers-binding' ) );
			$this->assertSame( (string)$id, $placeholder->getAttribute( 'data-layers-revision' ) );
			$bundle = $this->doApiRequest( $params, null, false, $reader )[0]['layersread']['bindings'][$binding];
			$this->assertTrue( $bundle['source']['archived'] );
			$this->assertTrue( $bundle['source']['exactVersion'] );
			$this->assertSame( 2, $bundle['source']['pageCount'] );
			$this->assertStringContainsString( '/layers/v0/pdf?', $bundle['source']['assetUrl'] );
			$this->assertStringContainsString( 'archivepreview=1', $bundle['source']['assetUrl'] );
			$this->assertSame( 'Archived owner PDF layer', $bundle['surface']['layers'][0]['text'] );
			$this->assertArrayNotHasKey( 'display', $viewer );
		} else {
			$this->assertSame( $binding, $placeholder->getAttribute( 'data-layers-pdf-anchor' ) );
			$this->assertSame( (string)$id, $placeholder->getAttribute( 'data-layers-pdf-revision' ) );
			$this->assertSame( '2', $placeholder->getAttribute( 'data-layers-pdf-page' ) );
			$this->assertSame( 2, $viewer['display']['page'] );
			$this->assertSame( $archive->getSha1(), $viewer['display']['source']['sha1'] );
			$this->assertArrayNotHasKey( 'layers', $viewer['display'] );
			$this->assertArrayNotHasKey( 'rendition', $viewer['display'] );
		}
		$url = $viewer['source']['assetUrl'];
		$this->assertStringContainsString( '/layers/v0/pdf?', $url );
		$this->assertStringContainsString( 'archivepreview=1', $url );
		$response = $this->privateAsset( $url, $reader, 'GET', 'pdf' );
		$this->assertSame( 200, $response->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$this->assertPdfBytes( $response, 'test-multipage.pdf' );

		$this->hideOriginal( $current, $surface['source']['timestamp'] );
		[ $hidden, $fallback ] = $this->renderMissingPreview( $revision, $reader, $gallery, $name );
		$this->assertFalse( $fallback->hasAttribute( 'data-layers-pdf-preview' ) );
		$this->assertPrivateMarkup( $hidden, [ $archive->getSha1(), 'Archived owner PDF layer' ] );
		$this->assertSame( [], $this->doApiRequest( $params, null, false, $reader )[0]['layersread']['bindings'] );
		try {
			$this->doApiRequest( $viewerParams, null, false, $reader );
			$this->fail( 'The archived PDF viewer read succeeded after suppression.' );
		} catch ( ApiUsageException $error ) {
			$this->assertTrue( self::apiExceptionHasCode( $error, 'layers-revision-unavailable' ) );
		}
		$refused = $this->privateAsset( $url, $reader, 'HEAD', 'pdf' );
		$this->assertSame( 404, $refused->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $refused->getHeaderLine( 'Cache-Control' ) );
	}

	/** @dataProvider provideEmbeds */
	public function testMissingLegacyPreviewUsesTheAuthoredArchivedId( bool $gallery ): void {
		$name = 'Layers-native-legacy-missing-' . wfRandomString( 8 ) . '.pdf';
		$old = $this->upload( $name, 'test-multipage.pdf' );
		$oldHash = $old->getSha1();
		$oldTime = $old->getTimestamp();
		$oldId = $this->saveSet( $old, 'Private previous set', 1, 'Archived page two layer', 2 );
		$current = $this->upload( $name, 'test-multipage-replacement.pdf', self::REPLACEMENT );
		$this->assertFixtureReplacement( $name, self::REPLACEMENT );
		$this->assertSame( 1, $current->pageCount() );
		$currentId = $this->saveSet( $current, 'Private current set', 1, 'Current page one layer' );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );
		$revision = $this->saveSource( $this->twoOccurrences( $name, $gallery, 'off', "id:$oldId" ) );
		[ $html, $placeholder ] = $this->renderMissingPreview( $revision, $reader, $gallery, $name );
		$this->assertSame( '1', $placeholder->getAttribute( 'data-layers-pdf-preview' ) );
		$this->assertSame( '1', $placeholder->getAttribute( 'data-layers-private-source' ) );
		$this->assertSame( (string)$oldId, $placeholder->getAttribute( 'data-layer-setid' ) );
		$this->assertSame( $name, $placeholder->getAttribute( 'data-file-name' ) );
		$this->assertSame( '2', $placeholder->getAttribute( 'data-page' ) );
		$this->assertPrivateMarkup( $html, [ $oldHash, 'Private previous set', 'Archived page two layer',
			'Current page one layer', 'data-layer-setname=' ] );

		$noncanonical = str_replace( '|page=2|', '|page=02|',
			$this->twoOccurrences( $name, $gallery, 'off', "id:$oldId" ) );
		[ , $nativePage ] = $this->renderMissingPreview( $this->saveSource( $noncanonical ), $reader, $gallery, $name );
		$accepted = $current->getHandler()->validateParam( 'page', '02' );
		$this->assertSame( $accepted, $nativePage->hasAttribute( 'data-layers-pdf-preview' ) );
		if ( $accepted ) {
			$this->assertSame( '2', $nativePage->getAttribute( 'data-page' ) );
			$this->assertSame( (string)$oldId, $nativePage->getAttribute( 'data-layer-setid' ) );
		}
		$missingName = 'Layers-native-no-upload-' . wfRandomString( 8 ) . '.pdf';
		$missingItem = "File:$missingName|page=2|layerset=id:$oldId|Missing PDF caption";
		$missingSource = $gallery ? "<gallery mode=packed>
$missingItem
</gallery>" : "[[$missingItem|thumb]]";
		[ $missing, $images, $captions ] = $this->render( $this->saveSource( $missingSource ), $reader, $gallery );
		$this->assertSame( [], $images );
		$this->assertSame( [ 'Missing PDF caption' ], $captions );
		$this->assertStringContainsString( 'mw-broken-media', $missing );
		$this->assertStringContainsString( 'apierror-filedoesnotexist', $missing );
		$this->assertStringNotContainsString( 'data-layers-pdf-preview=', $missing );

		$params = [ 'action' => 'layersinfo', 'filename' => $name, 'archivepreview' => true ];
		$read = fn ( int $id ) => $this->doApiRequest( $params + [ 'layersetid' => $id ],
			null, false, $reader )[0]['layersinfo'];
		$archive = $read( $oldId );
		$this->assertSame( 2, $archive['page'] );
		$this->assertSame( 2, $archive['pageCount'] );
		$this->assertSame( $oldHash, $archive['sourceSha1'] );
		$this->assertTrue( $archive['sourceArchived'] );
		$this->assertSame( 0, $archive['sourceIsCurrent'] );
		$this->assertSame( '', $archive['imageUrl'] ?? '' );
		$this->assertSame( 'Archived page two layer', $archive['layerset']['data']['layers'][0]['text'] );
		$url = $archive['sourceAssetUrl'];
		$this->assertStringContainsString( 'archivepreview=1', $url );
		$response = $this->privateAsset( $url, $reader, 'GET' );
		$this->assertSame( 200, $response->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
		$this->assertPdfBytes( $response, 'test-multipage.pdf' );

		$this->hideOriginal( $current, $oldTime );
		foreach ( [ $currentId, $oldId ] as $id ) {
			try {
				$read( $id );
				$this->fail( 'The archived preview read accepted a current or suppressed upload.' );
			} catch ( ApiUsageException $error ) {
				$this->assertTrue( self::apiExceptionHasCode( $error, 'setnotfound' ) );
			}
		}
		$refused = $this->privateAsset( $url, $reader, 'HEAD' );
		$this->assertSame( 404, $refused->getStatusCode() );
		$this->assertStringContainsString( 'no-store', $refused->getHeaderLine( 'Cache-Control' ) );
	}

	/** @return array{string,DOMElement} The shared HTML and core's second-page fallback element. */
	private function renderMissingPreview( RevisionRecord $revision, Authority $reader, bool $gallery,
		string $name
	): array {
		[ $html, $images, $captions ] = $this->render( $revision, $reader, $gallery );
		$this->assertSame( [ 'First native caption', 'Second native caption' ], $captions );
		if ( count( $images ) === 2 ) {
			// Core can keep an ordinary local image URL when the requested page is unavailable.
			$fallback = $images[1];
			$this->assertNotSame( '', $fallback->getAttribute( 'src' ) );
		} else {
			$this->assertCount( 1, $images );
			$document = new DOMDocument();
			$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
			$query = new DOMXPath( $document );
			$missing = $query->query( '//span[contains(concat(" ",normalize-space(@class)," ")," mw-broken-media ")]' );
			$this->assertCount( 1, $missing );
			$fallback = $missing->item( 0 );
			$this->assertInstanceOf( DOMElement::class, $fallback );
			$wrapper = $fallback->parentNode->parentNode;
			$this->assertStringContainsString( 'mw:Error', $wrapper->getAttribute( 'typeof' ) );
			$metadata = json_decode( $wrapper->getAttribute( 'data-mw' ), true, 16, JSON_THROW_ON_ERROR );
			$this->assertSame( [ 'apierror-unknownerror' ], array_column( $metadata['errors'], 'key' ) );
		}
		$this->assertFalse( $images[0]->hasAttribute( 'data-layers-pdf-preview' ) );
		$this->assertSame( './File:' . $name, $fallback->getAttribute( 'resource' ) );
		$this->assertSame( 'a', $fallback->parentNode->localName );
		$this->assertStringContainsString( 'Second_native_target', $fallback->parentNode->getAttribute( 'href' ) );
		return [ $html, $fallback ];
	}

	public static function provideHistoricalCaptions(): array {
		return [ 'literal' => [ 'literal' ], 'direct complex' => [ 'direct' ], 'generated complex' => [ 'generated' ] ];
	}

	/** @dataProvider provideHistoricalCaptions */
	public function testArchivedOwnerPdfBindsTheSavedRevisionThroughAuthorizedRead( string $mode ): void {
		$name = 'Layers-native-owned-archive-' . wfRandomString( 8 ) . '.pdf';
		$old = $this->upload( $name, 'test-multipage.pdf' );
		$owner = $this->getExistingTestPage( 'Layer archive scope ' . wfRandomString( 8 ) );
		$title = $owner->getTitle();
		$binding = 'v1:' . $owner->getId() . ':owned-pdf';
		$caption = 'Retained owner PDF caption';
		$expectedCaption = $caption;
		$source = "[[File:$name|thumb|125px|page=1|layersbinding=$binding|$caption]]";
		if ( $mode !== 'literal' ) {
			$captionTemplate = 'Native archived caption ' . wfRandomString( 8 );
			$this->editPage( 'Template:' . $captionTemplate,
				"<b>$caption</b> [[Project:Historical caption target|instruction]]" );
			$expectedCaption .= ' instruction';
			$source = "[[File:$name|thumb|125px|page=1|{{" . $captionTemplate . "}}|layersbinding=$binding]]";
			if ( $mode === 'generated' ) {
				$mediaTemplate = 'Native archived media ' . wfRandomString( 8 );
				$this->editPage( 'Template:' . $mediaTemplate, $source );
				$source = '{{' . $mediaTemplate . '}}';
			}
		}
		$source = "Original historical prose.\n\n" . $source;
		$surface = $this->pdfSurface( $old );
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$id = $publisher->publish( $title, $this->actor, $owner->getLatest(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $surface ] ], JSON_THROW_ON_ERROR ),
			'Synthetic archived owner fixture', new WikitextContent( $source ), $owner->getId() );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		$reader = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $reader, [ 'read' ] );

		[ , $before, $beforeCaptions ] = $this->render( $revision, $reader, false );
		$this->assertCount( 1, $before );
		$this->assertSame( [ $expectedCaption ], $beforeCaptions );
		$this->assertSame( $binding, $before[0]->getAttribute( 'data-layers-binding' ) );
		$this->assertFalse( $before[0]->hasAttribute( 'data-layers-archive-source' ) );
		$changed = $surface;
		$changed['layers'][0]['text'] = 'Newer owner PDF layer';
		$next = $publisher->publish( $title, $this->actor, $id,
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => [ $changed ] ], JSON_THROW_ON_ERROR ),
			'Synthetic owner layer-only revision' );
		$this->assertGreaterThan( $id, $next );

		$current = $this->upload( $name, 'test-multipage-replacement.pdf', self::REPLACEMENT );
		$this->assertFixtureReplacement( $name, self::REPLACEMENT );
		$this->assertSame( 1, $current->pageCount() );
		$archive = $this->archivedFile( $current->getTitle(), $surface['source']['timestamp'] );
		$this->assertSame( $surface['source']['sha1'], $archive->getSha1() );
		$this->assertNotSame( $archive->getSha1(), $current->getSha1() );
		[ $html, $images, $captions ] = $this->render( $revision, $reader, false );
		[ , $plain ] = $this->render(
			$this->saveSource( "[[File:$name|thumb|125px|page=1|Retained owner PDF caption]]" ), $reader, false
		);
		$this->assertCount( 1, $images );
		$this->assertCount( 1, $plain );
		$this->assertSame( $plain[0]->getAttribute( 'src' ), $images[0]->getAttribute( 'src' ) );
		$this->assertSame( [ $expectedCaption ], $captions );
		$this->assertSame( $binding, $images[0]->getAttribute( 'data-layers-binding' ) );
		$this->assertSame( (string)$id, $images[0]->getAttribute( 'data-layers-revision' ) );
		$this->assertSame( '1', $images[0]->getAttribute( 'data-layers-archive-source' ) );
		$this->assertPrivateMarkup( $html, [ $archive->getUrl(), $archive->getSha1(), 'Archived owner PDF layer' ] );

		$request = [ 'action' => 'layersread', 'owner' => $owner->getTitle()->getPrefixedText(),
			'revid' => $id, 'binding' => $binding ];
		$read = fn () => $this->doApiRequest( $request, null, false, $reader )[0]['layersread']['bindings'];
		$bundle = $read()[$binding];
		$this->assertTrue( $bundle['source']['archived'] );
		$savedSource = $surface['source'];
		$readSource = $bundle['surface']['source'];
		ksort( $savedSource, SORT_STRING );
		ksort( $readSource, SORT_STRING );
		$this->assertSame( $savedSource, $readSource );
		$this->assertSame( $surface['canvas']['width'], $bundle['surface']['canvas']['width'] );
		$this->assertSame( $surface['canvas']['height'], $bundle['surface']['canvas']['height'] );
		$this->assertSame( 'Archived owner PDF layer', $bundle['surface']['layers'][0]['text'] );
		$expected = ( new SourceRenditions( $this->getServiceContainer()->getUrlUtils() ) )
			->forSurface( $archive, $surface );
		foreach ( $expected as $key => $value ) {
			$this->assertSame( $value, $bundle['source'][$key] );
		}
		$this->assertStringContainsString( '/archive/', $bundle['source']['url'] );
		if ( $mode !== 'literal' ) {
			$readerBundle = $this->doApiRequest( $request + [ 'controls' => true ], null, false,
				$reader )[0]['layersread']['bindings'][$binding];
			$this->assertNull( $readerBundle['editUrl'] );
			$this->assertSame( $bundle['surface'], $readerBundle['surface'] );
			$viewerParams = $request + [ 'viewer' => true ];
			$viewer = $this->doApiRequest( $viewerParams, null, false, $reader )[0]['layersread']['viewer'];
			$this->assertNull( $viewer['editUrl'] );
			$this->assertSame( 1, $viewer['initialPage'] );
			$this->assertSame( 2, $viewer['pageCount'] );
			$this->assertCount( 1, $viewer['pages'] );
			$this->assertSame( $bundle['surface'], $viewer['pages'][0]['surface'] );
			$this->assertTrue( $viewer['source']['exactVersion'] );
			$url = $viewer['source']['url'];
			$this->assertStringContainsString( '/layers/v0/pdf?', $url );
			$response = $this->privateAsset( $url, $reader, 'GET', 'pdf' );
			$this->assertSame( 200, $response->getStatusCode() );
			$this->assertStringContainsString( 'no-store', $response->getHeaderLine( 'Cache-Control' ) );
			$this->assertPdfBytes( $response, 'test-multipage.pdf' );
			$services = $this->getServiceContainer();
			$options = ParserOptions::newFromAnon();
			$options->setUseParsoid();
			$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
				$options, $revision->getPage(), $revision );
			$parsoid = new \Wikimedia\Parsoid\Parsoid( $services->getParsoidSiteConfig(),
				$services->getParsoidDataAccess() );
			$headers = null;
			$native = $parsoid->wikitext2html( $config, [], $headers, new \MediaWiki\Parser\ParserOutput() );
			$this->assertIsString( $native );
			$document = \Wikimedia\Parsoid\Ext\DOMUtils::parseHTML( $native );
			$captionNode = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'figcaption' );
			$this->assertSame( $expectedCaption, trim( $captionNode->textContent ) );
			$paragraph = \Wikimedia\Parsoid\Core\DOMCompat::querySelector( $document, 'p' );
			$paragraph->textContent = 'Revised historical prose.';
			$edited = \Wikimedia\Parsoid\Utils\ContentUtils::toXML( $document );
			foreach ( [ null, new \Wikimedia\Parsoid\Core\SelectiveUpdateData( $source, $native ) ] as $baseline ) {
				$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
				$this->assertSame( str_replace( 'Original historical prose.', 'Revised historical prose.', $source ),
					trim( $updated ) );
			}
			$witness = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
			if ( $witness ) {
				file_put_contents( dirname( $witness ) . '/parsoid-historical-caption-browser.json', json_encode( [
					'owner' => $title->getPrefixedDBkey(), 'pageId' => $owner->getId(), 'revisionId' => $id,
					'html' => $html, 'bindings' => [ $binding => $readerBundle ], 'surface' => $surface,
					'viewer' => $viewer, 'currentRevisionId' => $next,
					'mode' => $mode, 'assets' => [ $name => 'test-multipage.pdf' ],
				], JSON_THROW_ON_ERROR ) );
			}
		}

		$this->hideOriginal( $current, $surface['source']['timestamp'] );
		$this->assertSame( [], $read() );
		if ( $mode !== 'literal' ) {
			try {
				$this->doApiRequest( $viewerParams, null, false, $reader );
				$this->fail( 'The historical viewer read succeeded after suppression.' );
			} catch ( ApiUsageException $error ) {
				$this->assertTrue( self::apiExceptionHasCode( $error, 'layers-revision-unavailable' ) );
			}
			$refused = $this->privateAsset( $url, $reader, 'HEAD', 'pdf' );
			$this->assertSame( 404, $refused->getStatusCode() );
			$this->assertStringContainsString( 'no-store', $refused->getHeaderLine( 'Cache-Control' ) );
		}
		[ $hidden, $visible ] = $this->render( $revision, $reader, false );
		$this->assertCount( 1, $visible );
		$this->assertSame( $plain[0]->getAttribute( 'src' ), $visible[0]->getAttribute( 'src' ) );
		$this->assertFalse( $visible[0]->hasAttribute( 'data-layers-binding' ) );
		$this->assertPrivateMarkup( $hidden, [ $archive->getSha1(), 'Archived owner PDF layer' ] );
	}

	private function twoOccurrences( string $name, bool $gallery, ?string $first = null, ?string $last = null
	): string {
		$one = "File:$name|page=1|link=First native target|First native caption";
		$two = "File:$name|page=2|link=Second native target|Second native caption";
		if ( $first !== null ) {
			$one .= "|layerset=$first";
		}
		if ( $last !== null ) {
			$two .= "|layerset=$last";
		}
		return $gallery ? "<gallery mode=packed>\n$one\n$two\n</gallery>" :
			"[[$one|thumb|125px]]\n\n[[$two|thumb|125px]]";
	}

	private function saveSource( string $source ): RevisionRecord {
		$page = $this->getExistingTestPage( 'Layers native source ' . wfRandomString( 8 ) );
		$record = $this->editPage( $page, $source, 'Synthetic exact source fixture', NS_MAIN, $this->actor )
			->getNewRevision();
		$this->assertNotNull( $record );
		return $record;
	}

	/** @return array{string,DOMElement[],string[]} */
	private function render( RevisionRecord $revision, Authority $reader, bool $gallery ): array {
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$output = $this->getServiceContainer()->getRevisionRenderer()
			->getRenderedRevision( $revision, $options, $reader )->getRevisionParserOutput();
		$this->assertNotNull( $output->getExtensionData( 'core:parsoid-version' ) );
		$html = $output->getContentHolderText();
		$document = new DOMDocument();
		$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$query = new DOMXPath( $document );
		$captions = $gallery ? '//div[@class="gallerytext"]' : '//figcaption';
		return [ $html, iterator_to_array( $query->query( '//img' ), false ),
			array_map( static fn ( DOMElement $caption ): string => trim( $caption->textContent ),
				iterator_to_array( $query->query( $captions ), false ) ) ];
	}

	private function assertNativeOccurrences( array $images, array $captions, array $plain, array $plainCaptions
	): void {
		$this->assertCount( 2, $plain );
		$this->assertCount( 2, $images );
		$this->assertSame( [ 'First native caption', 'Second native caption' ], $plainCaptions );
		$this->assertSame( $plainCaptions, $captions );
		$this->assertNotSame( $plain[0]->getAttribute( 'src' ), $plain[1]->getAttribute( 'src' ) );
		foreach ( [ 'First_native_target', 'Second_native_target' ] as $index => $target ) {
			$this->assertSame( $plain[$index]->getAttribute( 'src' ), $images[$index]->getAttribute( 'src' ) );
			$this->assertStringContainsString( $target, $images[$index]->parentNode->getAttribute( 'href' ) );
		}
	}

	private function assertPrivateMarkup( string $html, array $private ): void {
		$unavailableInSharedOutput = [ '/archive/', 'data-layer-data=', '/layers/v0/legacy-source?' ];
		foreach ( array_merge( $unavailableInSharedOutput, $private ) as $value ) {
			$this->assertStringNotContainsString( $value, $html );
		}
	}

	private function archivedFile( Title $title, string $time ): File {
		$archive = $this->getServiceContainer()->getRepoGroup()->getLocalRepo()->findFile( $title,
			[ 'time' => $time, 'latest' => true, 'ignoreRedirect' => true ] );
		$this->assertInstanceOf( File::class, $archive );
		$this->assertSame( $time, $archive->getTimestamp() );
		return $archive;
	}

	private function legacyRead( string $name, int $id, Authority $reader ): array {
		$response = $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name, 'layersetid' => $id ],
			null, false, $reader )[0]['layersinfo'];
		$this->assertSame( $id, $response['layerset']['id'] );
		return $response;
	}

	private function privateAsset( string $url, Authority $reader, string $method, string $kind = 'legacy-source'
	): Response {
		$services = $this->getServiceContainer();
		$limiter = $this->createMock( RateLimiter::class );
		$limiter->method( 'checkRateLimit' )->willReturn( true );
		$service = $kind === 'pdf' ? 'LayersPinnedPdfSource' : 'LayersLegacySourceCapture';
		$handler = new PinnedPdfHandler( $services->getService( $service ),
			$services->getTitleFactory(), $services->getUserFactory(), $limiter );
		$handler->initContext( $this->createMock( Module::class ), '/layers/v0/' . $kind, [] );
		$session = $this->createMock( Session::class );
		$session->method( 'isPersistent' )->willReturn( true );
		parse_str( (string)parse_url( $url, PHP_URL_QUERY ), $query );
		RestHandlerTestInitialization::forRequest( $handler, $services, $reader,
			$session, new RequestData( [ 'method' => $method, 'queryParams' => $query ] ) );
		$response = $handler->execute();
		$handler->applyCacheControl( $response );
		return $response;
	}

	private function assertPdfBytes( Response $response, string $originalAsset ): void {
		$this->assertSame( 'application/pdf', $response->getHeaderLine( 'Content-Type' ) );
		$sink = fopen( 'php://temp', 'w+b' );
		try {
			$response->getBody()->copyToStream( $sink );
			rewind( $sink );
			$this->assertSame( file_get_contents( __DIR__ . '/../../fixtures/assets/' . $originalAsset ),
				stream_get_contents( $sink ) );
		} finally {
			fclose( $sink );
			$response->getBody()->close();
		}
	}

	private function hideOriginal( File $file, string $time ): void {
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $file->getName(), 'oi_timestamp' => $time ] )->caller( __METHOD__ )->execute();
		$file->purgeCache();
	}

	private function pdfSurface( File $file, int $page = 1 ): array {
		return [
			'id' => 'owned-pdf', 'label' => 'Archived owner PDF', 'kind' => 'pdf',
			'canvas' => [ 'width' => $file->getWidth( $page ), 'height' => $file->getHeight( $page ),
				'backgroundColor' => '#ffffff', 'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
			'layers' => [
				[ 'id' => 'note', 'type' => 'text', 'x' => 3, 'y' => 5, 'text' => 'Archived owner PDF layer' ]
			],
			'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $file->getName(),
				'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => $page ]
		];
	}
}
