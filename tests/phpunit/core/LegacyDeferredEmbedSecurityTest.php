<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use MediaWiki\Api\ApiUsageException;
use MediaWiki\Extension\Layers\Hooks\Processors\ImageLinkProcessor;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersHtmlInjector;
use MediaWiki\Extension\Layers\Hooks\Processors\LayersParamExtractor;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Request\FauxRequest;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Api\ApiLayersInfo
 * @covers \MediaWiki\Extension\Layers\Utility\LegacyEmbedSelection
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @group Database
 * @group API
 */
class LegacyDeferredEmbedSecurityTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideConfigValue( 'RateLimits', [] );
		$this->nextId = 1700;
	}

	protected function tearDown(): void {
		WikitextHooks::resetPageLayersFlag();
		MigrationState::clear( $this->getDb() );
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	private function readDeferred( File $file, string $witness, ?string $name = null, int $page = 1,
		bool $exactSource = false
	): array {
		$params = [ 'action' => 'layersinfo', 'filename' => $file->getName(), 'page' => $page,
			'sourcewitness' => $witness ];
		if ( $exactSource ) {
			$params['exactsource'] = true;
		}
		if ( $name !== null ) {
			$params['setname'] = $name;
		}
		return $this->doApiRequest( $params, null, false, $this->actor )[0]['layersinfo'];
	}

	private function refuse( File $file, string $witness, ?string $name = null ): void {
		try {
			$this->readDeferred( $file, $witness, $name );
			$this->fail( 'A stale or ambiguous current source was returned' );
		} catch ( ApiUsageException $e ) {
			$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
		}
	}

	public function testParseAndGalleryCarryPublicIdentityThenPrivateApiReturnsExactRows(): void {
		$name = 'Deferred-' . wfRandomString( 8 ) . '.pdf';
		$file = $this->upload( $name, 'test-multipage.pdf' );
		$first = $this->saveSet( $file, 'Public name', 1, 'PrivateFirstPageSentinel', 1 );
		$second = $this->saveSet( $file, 'UnpublishedSelectedName', 1, 'PrivateSecondPageSentinel', 2 );
		$text = "[[File:$name|thumb|120px|page=1|layerset=name:Public name|layerslink=editor]]\n" .
			"<gallery>\nFile:$name|page=2|layerset=on\nFile:$name|page=1|layerset=Missing\n</gallery>";
		$parsed = $this->doApiRequest( [ 'action' => 'parse', 'text' => $text,
			'title' => $this->getExistingTestPage()->getTitle()->getPrefixedText(), 'prop' => 'text|properties' ],
			null, false, $this->actor )[0]['parse'];
		$response = $parsed['text'];
		$html = is_array( $response ) ? $response['*'] : $response;
		foreach ( [ 'PrivateFirstPageSentinel', 'PrivateSecondPageSentinel', 'UnpublishedSelectedName',
			'data-layer-data=', 'data-layer-setname=', 'data-layer-revision=' ] as $private ) {
			$this->assertStringNotContainsString( $private, $html );
			$this->assertStringNotContainsString( $private, json_encode( $parsed['properties'] ?? [] ) );
		}
		$document = new DOMDocument();
		$document->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		$images = $document->getElementsByTagName( 'img' );
		$this->assertCount( 3, $images );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		foreach ( $images as $image ) {
			$this->assertSame( '1', $image->getAttribute( 'data-layers-deferred' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-large' ), 'Public marker reveals no row presence' );
			$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
			$this->assertSame( $name, $image->getAttribute( 'data-file-name' ) );
		}
		$this->assertSame( 'name:Public name', $images[0]->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( 'on', $images[1]->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( '2', $images[1]->getAttribute( 'data-page' ) );
		$this->assertSame( 'name:Missing', $images[2]->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( 'PrivateFirstPageSentinel',
			$this->readDeferred( $file, $witness, 'Public name' )['layerset']['data']['layers'][0]['text'] );
		$current = $this->readDeferred( $file, $witness, null, 2 );
		$this->assertSame( $second, $current['layerset']['id'] );
		$this->assertSame( 'UnpublishedSelectedName', $current['layerset']['name'] );
		$this->assertSame( 'PrivateSecondPageSentinel', $current['layerset']['data']['layers'][0]['text'] );
		$this->assertSame( $witness, $current['sourceWitness'] );
		$this->assertSame( 2, $current['page'] );
		$this->assertSame( (int)$file->getWidth( 2 ), $current['baseWidth'] );
		$this->assertSame( (int)$file->getHeight( 2 ), $current['baseHeight'] );
		$this->assertStringContainsString( '/layers/v0/legacy-source?', $current['sourceAssetUrl'] );
		$this->assertStringNotContainsString( 'sourcewitness=', $current['sourceAssetUrl'] );
		foreach ( [ [ 'Public name', 1, $first ], [ null, 2, $second ] ] as [ $setName, $page, $id ] ) {
			$exact = $this->readDeferred( $file, $witness, $setName, $page, true );
			$this->assertSame( $id, $exact['layerset']['id'] );
			$this->assertSame( $page, $exact['page'] );
			$this->assertSame( $witness, $exact['sourceWitness'] );
			parse_str( parse_url( $exact['sourceAssetUrl'], PHP_URL_QUERY ), $query );
			$this->assertSame( [ 'filename' => $name, 'id' => (string)$id, 'sha1' => $file->getSha1(),
				'sourcewitness' => $witness ], $query );
		}
		$missing = $this->readDeferred( $file, $witness, 'Missing', 1, true );
		$this->assertNull( $missing['layerset'] );
		$this->assertSame( 1, $missing['setMissing'] );
		$this->assertArrayNotHasKey( 'sourceAssetUrl', $missing );
	}

	public function testVerifiedBytesRequestRequiresWitnessedCurrentSelection(): void {
		$file = $this->upload( 'Deferred-source-guard-' . wfRandomString( 8 ) . '.png' );
		$row = $this->saveSet( $file, 'Saved', 1, 'Guarded source' );
		$witness = LegacyRowSelection::sourceWitness( $file );
		foreach ( [
			[],
			[ 'sourcewitness' => $witness, 'includehistory' => true ],
			[ 'sourcewitness' => $witness, 'layersetid' => $row ],
		] as $extra ) {
			try {
				$this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $file->getName(), 'exactsource' => true ]
					+ $extra, null, false, $this->actor );
				$this->fail( 'Verified bytes require a witnessed named or default read' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
			}
		}
	}

	public function testStaleMarkupRefusesReplacementAndUnchangedSourceRespectsDeletion(): void {
		$name = 'Deferred-change-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$row = $this->saveSet( $file, 'Saved', 1, 'DeferredDeleteSentinel' );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertSame( $row, $this->readDeferred( $file, $witness )['layerset']['id'] );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'layer_sets' )
			->where( [ 'ls_id' => $row ] )->caller( __METHOD__ )->execute();
		$this->assertNull( $this->readDeferred( $file, $witness )['layerset'] );
		$replacement = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $name, '20260907120000' );
		$this->saveSet( $replacement, 'Saved', 1, 'NewOnlySentinel' );
		$this->refuse( $replacement, $witness, 'Saved' );
		$newWitness = LegacyRowSelection::sourceWitness( $replacement );
		$this->assertNotSame( $witness, $newWitness );
		$this->assertSame( 'NewOnlySentinel',
			$this->readDeferred( $replacement, $newWitness, 'Saved' )['layerset']['data']['layers'][0]['text'] );
		$this->refuse( $replacement, str_repeat( 'a', 64 ) );
	}

	public function testIdenticalReplacementAndHiddenOriginalCannotReauthorizeOrdinaryMarkup(): void {
		$name = 'Deferred-repeat-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$row = $this->saveSet( $file, 'Saved', 1, 'RepeatedHashSentinel' );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$stamp = $file->getTimestamp();
		$hash = $file->getSha1();
		$replacement = $this->repeatOriginalUpload( $name );
		$this->assertSame( $hash, $replacement->getSha1() );
		$this->refuse( $replacement, $witness );
		$newWitness = LegacyRowSelection::sourceWitness( $replacement );
		$this->assertNotSame( $witness, $newWitness );
		$this->refuse( $replacement, $newWitness );
		$capture = $this->getServiceContainer()->getService( 'LayersLegacySourceCapture' );
		try {
			$capture->capture( $replacement->getTitle(), $row, $hash, $this->actor, $newWitness );
			$this->fail( 'Identical bytes at distinct upload times are ambiguous' );
		} catch ( \DomainException $e ) {
			$this->assertSame( 'layers-revision-unavailable', $e->getMessage() );
		}
		$this->getDb()->newUpdateQueryBuilder()->update( 'oldimage' )->set( [ 'oi_deleted' => File::DELETED_FILE ] )
			->where( [ 'oi_name' => $name, 'oi_timestamp' => $stamp ] )->caller( __METHOD__ )->execute();
		$replacement->purgeCache();
		$this->refuse( $replacement, $newWitness );
	}

	public function testEditorWitnessKeepsRevisionHistoryOnExactCurrentFileOnly(): void {
		$name = 'Deferred-editor-history-' . wfRandomString( 8 ) . '.png';
		$file = $this->upload( $name );
		$oldRow = $this->saveSet( $file, 'Saved', 1, 'Earlier current-file layer' );
		$newRow = $this->saveSet( $file, 'Saved', 2, 'Newer current-file layer' );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$params = [ 'action' => 'layersinfo', 'filename' => $name, 'page' => 1,
			'sourcewitness' => $witness, 'includehistory' => true ];
		$read = fn ( array $selection ) => $this->doApiRequest( $params + $selection, null, false, $this->actor )[0]['layersinfo'];
		$named = $read( [ 'setname' => 'Saved' ] );
		$this->assertSame( $newRow, $named['layerset']['id'] );
		$this->assertSame( $witness, $named['sourceWitness'] );
		$this->assertSame( [ $newRow, $oldRow ], array_column( $named['set_revisions'], 'ls_id' ) );
		$historical = $read( [ 'layersetid' => $oldRow ] );
		$this->assertSame( $oldRow, $historical['layerset']['id'] );
		$this->assertSame( $witness, $historical['sourceWitness'] );
		$this->assertSame( [ $newRow, $oldRow ], array_column( $historical['all_layersets'], 'ls_id' ) );
		$missing = $read( [ 'setname' => 'Missing' ] );
		$this->assertSame( 1, $missing['setMissing'] );
		$this->assertSame( $witness, $missing['sourceWitness'] );
		$this->assertNull( $missing['layerset'] );
		$this->getDb()->newDeleteQueryBuilder()->deleteFrom( 'layer_sets' )->where( [ 'ls_id' => $oldRow ] )
			->caller( __METHOD__ )->execute();
		$this->assertSame( [ $newRow ], array_column( $read( [ 'setname' => 'Saved' ] )['set_revisions'], 'ls_id' ) );
		$this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		foreach ( [ [ 'setname' => 'Saved' ], [ 'layersetid' => $oldRow ] ] as $selection ) {
			try {
				$read( $selection );
				$this->fail( 'Stale editor read returned a replacement or archived row' );
			} catch ( ApiUsageException $e ) {
				$this->assertTrue( self::apiExceptionHasCode( $e, 'setnotfound' ) );
			}
		}
	}

	public function testNativeMediaLinkSubsetCarriesOnlyPublicShortIds(): void {
		$file = $this->upload( 'Deferred-subset-' . wfRandomString( 8 ) . '.png' );
		$this->saveSet( $file, 'Latest', 1, 'NeverInlineSubsetSentinel' );
		$html = '<img src="/fixture.jpg">';
		$attribs = [ 'href' => '/wiki/File:Fixture.jpg?layers=abcd,efgh' ];
		$processor = new ImageLinkProcessor( new LayersHtmlInjector(), new LayersParamExtractor() );
		$this->assertTrue( $processor->processMediaLink( $file, $html, $attribs ) );
		$this->assertStringContainsString( 'data-layers-subset="abcd,efgh"', $html );
		$this->assertStringNotContainsString( 'data-layer-data=', $html );
		$this->assertSame( 'on', $attribs['data-layers-intent'] );
		$this->assertSame( LegacyRowSelection::sourceWitness( $file ), $attribs['data-layers-source'] );
	}

	public function testLegacyShownPropertyExposesOnlyPublicSelectorsForImplicitGalleries(): void {
		$one = $this->upload( 'Deferred-index-present-' . wfRandomString( 8 ) . '.png' );
		$two = $this->upload( 'Deferred-index-missing-' . wfRandomString( 8 ) . '.png' );
		$this->saveSet( $one, 'ResolvedInternalName', 1, 'ResolvedInternalPayload' );
		$parsed = $this->doApiRequest( [ 'action' => 'parse',
			'text' => "<gallery>\nFile:{$one->getName()}\nFile:{$two->getName()}\n</gallery>",
			'title' => $this->getExistingTestPage()->getTitle()->getPrefixedText(), 'prop' => 'text|properties|modules' ],
			null, false, $this->actor )[0]['parse'];
		$html = is_array( $parsed['text'] ) ? $parsed['text']['*'] : $parsed['text'];
		$this->assertSame( 2, substr_count( $html, 'data-layers-deferred=' ) );
		$this->assertSame( 2, substr_count( $html, 'data-layers-large=' ) );
		$this->assertNotContains( 'ext.layers', $parsed['modules'] ?? [] );
		$properties = json_encode( $parsed['properties'] ?? [], JSON_THROW_ON_ERROR );
		// The pre-existing search/migration gallery property retains the generic
		// public selector only for a saved fallback. It contains no stored name/payload.
		$this->assertStringContainsString( $one->getName(), $properties );
		$this->assertStringNotContainsString( $two->getName(), $properties );
		$this->assertStringNotContainsString( 'ResolvedInternalName', $properties );
		$this->assertStringNotContainsString( 'ResolvedInternalPayload', $properties );
	}

	public function testPreRepairCurrentCacheEntriesAreRejectedEvenAtPreviousEpoch(): void {
		foreach ( [ 'data-layer-data="SensitivePayload"', 'data-layers-intent="OldNamedSet"',
			'data-layers-large="1"' ] as $attributes ) {
			$output = new ParserOutput();
			$output->setContentHolderText( '<img ' . $attributes . '>' );
			$output->setExtensionData( 'layers-exact-row-reference-version', 1 );
			$this->assertFalse( WikitextHooks::acceptCachedExactReferences( $output ) );
		}
	}
}
