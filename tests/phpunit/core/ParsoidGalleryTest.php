<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use DOMElement;
use DOMXPath;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Search\ShownLayerSets;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Parsoid\GalleryOccurrence
 * @covers \MediaWiki\Extension\Layers\Parsoid\GallerySelection
 * @group Database
 * @group API
 */
class ParsoidGalleryTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47', '<' ) ) {
			$this->markTestSkipped( 'The explicit Action API parser selector requires MediaWiki 1.47.' );
		}
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
	}

	protected function tearDown(): void {
		if ( version_compare( MW_VERSION, '1.47', '>=' ) ) {
			MigrationState::clear( $this->getDb() );
		}
		parent::tearDown();
	}

	public function testNativePackedGalleryKeepsDistinctPdfSelectorsAndCaptions(): void {
		$suffix = wfRandomString( 8 );
		$pageTwo = $this->upload( "Layers-Parsoid-page-two-$suffix.pdf", 'test-multipage.pdf' );
		$pageOne = $this->upload( "Layers-Parsoid-page-one-$suffix.pdf", 'test-multipage.pdf' );
		$plain = $this->upload( "Layers-Parsoid-plain-$suffix.png" );
		$this->saveSet( $pageOne, 'Chosen set', 1, 'StoredFirstPageText', 1 );
		$this->saveSet( $pageTwo, 'Hidden latest name', 1, 'StoredSecondPageText', 2 );
		$body = "<gallery mode=packed-overlay showfilename>\n" .
			"File:{$pageTwo->getName()}|page=2|'''Second page caption'''|layerset=on\n" .
			"File:{$pageOne->getName()}|page=1|link=Project:Gallery target|First page caption|layerset=Chosen set\n" .
			"File:{$plain->getName()}|Plain caption|layerset=off\n</gallery>";
		[ $output, $dom ] = $this->parseGallery( $body );
		$xpath = new DOMXPath( $dom );
		$gallery = "//ul[contains(concat(' ',normalize-space(@class),' '),' mw-gallery-packed-overlay ')]";
		$images = $xpath->query( "$gallery/li/div[@class='thumb']//img" );
		$this->assertCount( 3, $images );
		$first = $images->item( 0 );
		$second = $images->item( 1 );
		$off = $images->item( 2 );
		$this->assertInstanceOf( DOMElement::class, $first );
		$this->assertInstanceOf( DOMElement::class, $second );
		$this->assertInstanceOf( DOMElement::class, $off );
		$this->assertSame( '2', $first->getAttribute( 'data-page' ) );
		$this->assertSame( 'on', $first->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( 'name:Chosen set', $second->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( '1', $second->getAttribute( 'data-layers-gallery' ) );
		$this->assertFalse( $off->hasAttribute( 'data-layers-deferred' ) );
		foreach ( [ [ $first, $pageTwo ], [ $second, $pageOne ] ] as [ $image, $file ] ) {
			$witness = LegacyRowSelection::sourceWitness( $file );
			$this->assertNotNull( $witness );
			$this->assertSame( $file->getName(), $image->getAttribute( 'data-file-name' ) );
			$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
			$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
		}
		$captions = $xpath->query( "$gallery//div[@class='gallerytext']" );
		$this->assertCount( 3, $captions );
		$this->assertStringContainsString( 'Second page caption', $captions->item( 0 )->textContent );
		$boldCaption = $xpath->query( "$gallery//div[@class='gallerytext']//b[.='Second page caption']" );
		$this->assertSame( 1, $boldCaption->length );
		$this->assertStringContainsString( 'First page caption', $captions->item( 1 )->textContent );
		$this->assertStringContainsString( 'Plain caption', $captions->item( 2 )->textContent );
		$this->assertStringNotContainsString( 'layerset=', $captions->item( 0 )->textContent );
		$this->assertSame( 3, $xpath->query( "$gallery//a[contains(@class,'galleryfilename')]" )->length );
		$this->assertStringContainsString( 'Gallery_target', $second->parentNode->getAttribute( 'href' ) );
		$publicOutput = json_encode( $output, JSON_THROW_ON_ERROR );
		foreach ( [ 'Hidden latest name', 'StoredFirstPageText', 'StoredSecondPageText' ] as $private ) {
			$this->assertStringNotContainsString( $private, $publicOutput );
		}
	}

	public function testRepeatedFileTitleKeepsGalleryItemsAndRequiresPrivatePixels(): void {
		$file = $this->upload( 'Layers-Parsoid-repeat-' . wfRandomString( 8 ) . '.pdf', 'test-multipage.pdf' );
		$this->saveSet( $file, 'First set', 1, 'RepeatedFilePageOneText', 1 );
		$this->saveSet( $file, 'Second set', 1, 'RepeatedFilePageTwoText', 2 );
		$title = 'File:' . $file->getName();
		[ $output, $dom ] = $this->parseGallery( "<gallery>\n" .
			"$title|page=1|link=Project:First gallery target|First native caption|layerset=First set\n" .
			"$title|page=2|link=Project:Second gallery target|Second native caption|layerset=Second set\n</gallery>" );
		$xpath = new DOMXPath( $dom );
		$images = $xpath->query( "//li[@class='gallerybox']/div[@class='thumb']//img" );
		$this->assertCount( 2, $images );
		$targets = [ 'First_gallery_target', 'Second_gallery_target' ];
		$intents = [ 'name:First set', 'name:Second set' ];
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		foreach ( $images as $index => $image ) {
			$this->assertStringContainsString( $targets[$index], $image->parentNode->getAttribute( 'href' ) );
			$this->assertSame( $intents[$index], $image->getAttribute( 'data-layers-intent' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-deferred' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-gallery' ) );
			$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
			foreach ( [ 'data-layers-binding', 'data-layer-setid', 'data-layer-data' ] as $attribute ) {
				$this->assertFalse( $image->hasAttribute( $attribute ), $attribute );
			}
		}
		$captions = $xpath->query( "//li[@class='gallerybox']//div[@class='gallerytext']" );
		$this->assertCount( 2, $captions );
		$this->assertSame( 'First native caption', trim( $captions->item( 0 )->textContent ) );
		$this->assertSame( 'Second native caption', trim( $captions->item( 1 )->textContent ) );
		$this->assertContains( 'ext.layers', $output['modules'] ?? [] );
		$publicOutput = json_encode( $output, JSON_THROW_ON_ERROR );
		$this->assertStringNotContainsString( 'RepeatedFilePageOneText', $publicOutput );
		$this->assertStringNotContainsString( 'RepeatedFilePageTwoText', $publicOutput );
	}

	public function testImplicitGalleryPublishesGenericSelectorWithoutLoadingViewer(): void {
		$file = $this->upload( 'Layer-Parsoid-present-' . wfRandomString( 8 ) . '.png' );
		$empty = $this->upload( 'Layer-Parsoid-empty-' . wfRandomString( 8 ) . '.png' );
		$this->saveSet( $file, 'Private set alias', 1, 'Private saved content' );
		[ $output, $dom ] = $this->parseGallery(
			"<gallery>\nFile:{$file->getName()}\nFile:{$empty->getName()}\nFile:{$file->getName()}\n</gallery>" );
		$xpath = new DOMXPath( $dom );
		$deferred = $xpath->query( "//img[@data-layers-deferred='1' and @data-layers-intent='on']" );
		$this->assertSame( 3, $deferred->length );
		$this->assertSame( '1', $deferred->item( 0 )->getAttribute( 'data-layers-private-source' ) );
		$this->assertFalse( $deferred->item( 1 )->hasAttribute( 'data-layers-private-source' ) );
		$this->assertSame( '1', $deferred->item( 2 )->getAttribute( 'data-layers-private-source' ) );
		$this->assertNotContains( 'ext.layers', $output['modules'] ?? [] );
		$properties = json_encode( $output['properties'], JSON_THROW_ON_ERROR );
		$this->assertStringContainsString( ShownLayerSets::PROPERTY, $properties );
		$this->assertStringContainsString( $file->getName(), $properties );
		$this->assertStringNotContainsString( $empty->getName(), $properties );
		$this->assertStringNotContainsString( 'Private set alias', $properties );
		$this->assertStringNotContainsString( 'Private saved content', $properties );
	}

	private function parseGallery( string $source ): array {
		$output = $this->doApiRequest( [
			'action' => 'parse',
			'parser' => 'parsoid',
			'title' => $this->getExistingTestPage()->getTitle()->getPrefixedText(),
			'text' => $source,
			'prop' => 'text|modules|properties',
		], null, false, $this->actor )[0]['parse'];
		$html = is_array( $output['text'] ) ? $output['text']['*'] : $output['text'];
		$dom = new DOMDocument();
		$dom->loadHTML( $html, LIBXML_NOERROR | LIBXML_NOWARNING );
		return [ $output, $dom ];
	}
}
