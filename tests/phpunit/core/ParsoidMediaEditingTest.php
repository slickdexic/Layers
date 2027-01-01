<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Content\WikitextContent;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\Extension\Layers\Parsoid\MediaSourceLookup;
use MediaWiki\Extension\Layers\Parsoid\NativeLinkTitle;
use MediaWiki\Extension\Layers\Revision\PageRevisionWriter;
use MediaWiki\Extension\Layers\Utility\LegacyRowSelection;
use MediaWiki\FileRepo\File\File;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\FileRepo\RepoGroup;
use MediaWiki\Media\MediaTransformError;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Parser\ParserOutputLinkTypes;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Revision\SlotRecord;
use MediaWiki\Title\Title;
use Wikimedia\Parsoid\Config\PageConfig;
use Wikimedia\Parsoid\Core\DOMCompat;
use Wikimedia\Parsoid\Core\SelectiveUpdateData;
use Wikimedia\Parsoid\DOM\Document;
use Wikimedia\Parsoid\DOM\Element;
use Wikimedia\Parsoid\DOM\Node;
use Wikimedia\Parsoid\Ext\DOMUtils;
use Wikimedia\Parsoid\Parsoid;
use Wikimedia\Parsoid\Utils\ContentUtils;
use Wikimedia\Rdbms\IDBAccessObject;
use Wikimedia\TestingAccessWrapper;
use Wikimedia\Timestamp\ConvertibleTimestamp;

require_once __DIR__ . '/LegacyMigrationFixtures.php';

/**
 * @covers \MediaWiki\Extension\Layers\Parsoid\MediaPostProcessor
 * @group Database
 * @group API
 */
class ParsoidMediaEditingTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;

	protected function setUp(): void {
		parent::setUp();
		if ( version_compare( MW_VERSION, '1.47.0', '<' ) ) {
			$this->markTestSkipped( 'Native media editing requires MediaWiki 1.47.' );
		}
		if ( str_starts_with( $this->getName( false ), 'testQueryForm' ) ) {
			$this->overrideConfigValue( 'ArticlePath', '/layers-query-fixture/index.php?title=$1' );
			$services = $this->getServiceContainer();
			$services->resetServiceForTesting( 'ParsoidSiteConfig' );
			$this->assertSame( './index.php?title=', $services->getParsoidSiteConfig()->relativeLinkPrefix() );
		}
		if ( $this->getName( false ) === 'testVisualEditorSavesExactNewTextAndRetainsThePriorRevisionAndLayersSlot' ) {
			// Core disables the main cache during tests. Enable in-memory storage before installing fixtures.
			$this->setMainCache( CACHE_HASH );
		}
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
		$this->overrideConfigValue( 'RateLimits', [] );
	}

	protected function tearDown(): void {
		if ( version_compare( MW_VERSION, '1.47.0', '>=' ) ) {
			MigrationState::clear( $this->getDb() );
		}
		parent::tearDown();
	}

	protected function buildFauxRequest( $params, $session ) {
		return new FauxRequest( $params, true, $session );
	}

	public static function provideSerializers(): iterable {
		yield 'full' => [ false ];
		yield 'selective' => [ true ];
	}

	public static function provideGallerySerializers(): iterable {
		yield 'full' => [ false, false ];
		yield 'selective' => [ true, false ];
		yield 'full, rebuilt gallery' => [ false, true ];
		yield 'selective, rebuilt gallery' => [ true, true ];
	}

	public function testEditingAdjacentProsePreservesEntireUntouchedFileSource(): void {
		$name = $this->filename( 'adjacent' );
		$this->upload( $name );
		$embed = "[[File:$name|thumb|Superseded native caption|Visible native caption|layerset=on]]";
		$revision = $this->saveSource( "Original adjacent prose.\n\n$embed" );
		$updated = $this->serializeEdit( $revision, true, function ( Document $document ): void {
			$this->element( $document, 'p' )->textContent = 'Edited adjacent prose.';
		} );
		$this->assertSame( "Edited adjacent prose.\n\n$embed", trim( $updated ) );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testEditedCaptionKeepsAuthoredLayersOptions( bool $selective ): void {
		$file = $this->upload( $this->filename( 'caption' ) );
		$this->saveSet( $file, 'Caption selection', 1, 'Private caption layer witness' );
		$revision = $this->saveSource( 'Adjacent paragraph.' . "\n\n" .
			"[[File:{$file->getName()}|thumb|layerset=name:Caption selection|" .
			'layerslink=viewer|noedit|Original caption]]'
		);
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$this->element( $document, 'figcaption' )->textContent = 'Revised native caption';
		} );
		$this->assertStringContainsString( 'Adjacent paragraph.', $updated );
		$this->assertStringContainsString( 'Revised native caption', $updated );
		$this->assertStringNotContainsString( 'Original caption', $updated );
		$this->assertStringContainsString( '|layerset=name:Caption selection', $updated );
		$this->assertStringContainsString( '|layerslink=viewer', $updated );
		$this->assertStringContainsString( '|noedit', $updated );
		$this->assertStringNotContainsString( 'Private caption layer witness', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testEditedNativeAltSizeAndLinkKeepLayersOptions( bool $selective ): void {
		$name = $this->filename( 'presentation' );
		$this->upload( $name );
		$revision = $this->saveSource( "[[File:$name|thumb|125px|alt=Original alternative|" .
			'link=Original target|layerset=on|layerslink=viewer|Native caption]]' );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$image = $this->element( $document, 'figure img' );
			$image->setAttribute( 'alt', 'Revised alternative' );
			$image->setAttribute( 'width', '187' );
			$image->setAttribute( 'height', '187' );
			$figure = $this->element( $document, 'figure' );
			$this->element( $figure, 'a' )->setAttribute( 'href', './Revised_native_target' );
			$data = json_decode( $figure->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$data['attribs'][] = [ 'link', [ 'txt' => 'Revised native target' ] ];
			$figure->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
			// Core consults the native option shadow when the link uses literal data-mw.
			$native = json_decode( $figure->getAttribute( 'data-parsoid' ), true, 512, JSON_THROW_ON_ERROR );
			foreach ( $native['optList'] as $index => $option ) {
				if ( $option['ck'] === 'link' ) {
					$this->assertSame( 'link=Original target', $option['ak'] );
					$native['optList'][$index]['ak'] = 'link=Revised native target';
					$figure->setAttribute( 'data-parsoid', json_encode( $native, JSON_THROW_ON_ERROR ) );
					return;
				}
			}
			$this->fail( 'The original file must have an authored native link option.' );
		} );
		$this->assertStringContainsString( '|alt=Revised alternative', $updated );
		$this->assertMatchesRegularExpression( '/\|187(?:x187)?px(?=[|\]])/', $updated );
		$this->assertMatchesRegularExpression( '/\|link=Revised[ _]native[ _]target(?=[|\]])/', $updated );
		$this->assertStringContainsString( 'Native caption', $updated );
		$this->assertStringContainsString( '|layerset=on', $updated );
		$this->assertStringContainsString( '|layerslink=viewer', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testChangingOnlyWidthKeepsTheDisplacedCaptionAndNoExplicitAlt( bool $selective ): void {
		$name = $this->filename( 'width' );
		$this->upload( $name );
		$revision = $this->saveSource( "[[File:$name|thumb|125px|Visible native caption|layerset=on]]" );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$image = $this->element( $document, 'figure img' );
			$image->setAttribute( 'width', '173' );
			$image->setAttribute( 'height', '173' );
		} );
		$occurrence = $this->fileOccurrence( $name, 'Visible native caption', $updated );
		$this->assertMatchesRegularExpression( '/\|173(?:x173)?px(?=[|\]])/', $occurrence );
		$this->assertSame( 1, substr_count( $occurrence, 'layerset=' ) );
		$this->assertStringContainsString( '|layerset=on', $occurrence );
		$this->assertStringNotContainsString( '|alt=', $occurrence );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testRebuiltInlineFileRetainsLayersOptionsWithoutSavingTheReaderLink( bool $selective ): void {
		$file = $this->upload( $this->filename( 'inline-rebuild' ) );
		$this->saveSet( $file, 'Inline selection', 1, 'Synthetic inline layer witness' );
		$name = $file->getName();
		$revision = $this->saveSource(
			"[[File:$name|thumb|layerset=name:Inline selection|layerslink=viewer|Original thumbnail caption]]"
		);
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$figure = $this->element( $document, 'figure' );
			$anchor = $this->element( $figure, 'a' );
			$this->element( $anchor, 'img' );
			$this->assertSame( 'viewer', $anchor->getAttribute( 'data-layers-link' ) );
			$this->assertStringContainsString( 'sourcewitness=', $anchor->getAttribute( 'href' ) );
			$this->assertNotSame( '', $figure->getAttribute( 'data-mw' ) );
			$inline = $document->createElement( 'span' );
			$inline->setAttribute( 'typeof', 'mw:File' );
			$inline->setAttribute( 'data-mw', $figure->getAttribute( 'data-mw' ) );
			$inline->appendChild( $anchor );
			$figure->parentNode->replaceChild( $inline, $figure );
		} );
		$this->assertStringContainsString( "[[File:$name|", $updated );
		$this->assertSame( 1, substr_count( $updated, '|layerset=name:Inline selection' ) );
		$this->assertSame( 1, substr_count( $updated, '|layerslink=viewer' ) );
		$this->assertStringNotContainsString( '|thumb', $updated );
		$this->assertStringNotContainsString( '|link=', $updated );
		$this->assertStringNotContainsString( 'sourcewitness=', $updated );
		$this->assertStringNotContainsString( 'Special:Layers', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	public function testEditingABrokenPdfCaptionPreservesItsAuthoredLayersOptions(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'A native failed PDF preview requires PDF Handler.' );
		}
		$name = 'Layers-native-edit-broken-' . wfRandomString( 8 ) . '.pdf';
		$original = $this->upload( $name, 'test-multipage.pdf' );
		$id = $this->saveSet( $original, 'Archived PDF scope', 1, 'Synthetic PDF layer', 2 );
		$current = $this->upload( $name, 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertFixtureReplacement( $name, '20260907120000' );
		$repo = $current->getRepo();
		// Keep native Parsoid and real repository metadata, with a deterministic transform failure.
		$broken = new class( $current->getTitle(), $repo ) extends LocalFile {
			/** @inheritDoc */
			public function transform( $params, $flags = 0 ) {
				return new MediaTransformError( 'thumbnail_error', 125, 125, 'Synthetic PDF transform failure' );
			}
		};
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $repo );
		$repos->method( 'findFile' )->willReturnCallback( static function ( $title, $options = [] ) use (
			$repo, $broken, $name
		) {
			return File::normalizeTitle( $title )?->getDBkey() === $name && !isset( $options['time'] ) ?
				$broken : $repo->findFile( $title, $options );
		} );
		$this->setService( 'RepoGroup', $repos );
		$revision = $this->saveSource( "[[File:$name|thumb|page=2|layerset=id:$id|noedit|Original PDF caption]]" );
		$updated = $this->serializeEdit( $revision, true, function ( Document $document ) use ( $id ): void {
			$figure = $this->element( $document, 'figure' );
			$preview = $this->element( $figure, 'span.mw-file-element.mw-broken-media' );
			$this->assertSame( '1', $preview->getAttribute( 'data-layers-pdf-preview' ) );
			$metadata = json_decode( $figure->getAttribute( 'data-mw' ), true, 16, JSON_THROW_ON_ERROR );
			$this->assertSame( [ 'apierror-unknownerror' ], array_column( $metadata['errors'], 'key' ) );
			$this->assertContains( [ 'layerset', "id:$id" ], $metadata['layersMediaOptions'][1] );
			$figure->removeAttribute( 'data-parsoid' );
			$this->element( $figure, 'figcaption' )->textContent = 'Revised PDF caption';
		} );
		$occurrence = $this->fileOccurrence( $name, 'Revised PDF caption', $updated );
		$this->assertSame( 1, substr_count( $occurrence, "|layerset=id:$id" ) );
		$this->assertSame( 1, substr_count( $occurrence, '|noedit' ) );
		$this->assertStringContainsString( '|page=2|', $occurrence );
		$this->assertStringNotContainsString( 'Original PDF caption', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testTwoOccurrencesOfOneFileRetainTheirOwnOptions( bool $selective ): void {
		$name = $this->filename( 'repeat' );
		$this->upload( $name );
		$revision = $this->saveSource( "[[File:$name|thumb|layerset=name:First set|First caption]]\n\n" .
			"[[File:$name|thumb|layerset=name:Second set|Second caption]]" );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$captions = DOMCompat::querySelectorAll( $document, 'figure figcaption' );
			$this->assertCount( 2, $captions );
			$captions[0]->textContent = 'Edited first caption';
			$captions[1]->textContent = 'Edited second caption';
		} );
		$first = $this->fileOccurrence( $name, 'Edited first caption', $updated );
		$second = $this->fileOccurrence( $name, 'Edited second caption', $updated );
		$this->assertStringContainsString( '|layerset=name:First set', $first );
		$this->assertStringNotContainsString( 'Second set', $first );
		$this->assertStringContainsString( '|layerset=name:Second set', $second );
		$this->assertStringNotContainsString( 'First set', $second );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideGallerySerializers */
	public function testEditedAndReorderedGalleryCardsRetainTheirOwnOptions( bool $selective, bool $rebuilt ): void {
		$one = $this->filename( 'gallery-one' );
		$two = $this->filename( 'gallery-two' );
		$this->upload( $one );
		$this->upload( $two );
		$revision = $this->saveSource( "<gallery mode=packed>\n" .
			"File:$one|layerset=name:First card|First gallery caption\n" .
			"File:$two|layerset=name:Second card|Second gallery caption\n</gallery>" );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ) use ( $rebuilt ): void {
			$gallery = $this->element( $document, 'ul.gallery' );
			$cards = DOMCompat::querySelectorAll( $gallery, 'li.gallerybox' );
			$this->assertCount( 2, $cards );
			$this->element( $cards[1], '.gallerytext' )->textContent = 'Edited second gallery caption';
			$gallery->insertBefore( $cards[1], $cards[0] );
			if ( $rebuilt ) {
				$attributes = DOMCompat::querySelectorAll( $gallery, '[data-parsoid]' );
				$this->assertGreaterThan( 0, count( $attributes ) );
				$gallery->removeAttribute( 'data-parsoid' );
				foreach ( $attributes as $element ) {
					$element->removeAttribute( 'data-parsoid' );
				}
			}
		} );
		$this->assertMatchesRegularExpression( '/<gallery\b[^>]*mode=["\']?packed\b/', $updated );
		$first = $this->galleryOccurrence( $one, $updated );
		$second = $this->galleryOccurrence( $two, $updated );
		$this->assertStringContainsString( '|layerset=name:First card', $first );
		$this->assertStringContainsString( 'First gallery caption', $first );
		$this->assertStringNotContainsString( 'Second card', $first );
		$this->assertStringContainsString( '|layerset=name:Second card', $second );
		$this->assertStringContainsString( 'Edited second gallery caption', $second );
		$this->assertStringNotContainsString( 'First card', $second );
		$this->assertLessThan( strpos( $updated, $first ), strpos( $updated, $second ) );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testComplexGalleryCaptionsUseExactNativeRowSource( bool $selective ): void {
		$file = $this->upload( $this->filename( 'complex-gallery' ) );
		$nested = $this->upload( $this->filename( 'complex-gallery-nested' ) );
		$name = $file->getName();
		$set = 'Gallery review';
		$this->saveSet( $file, $set, 1, 'Private complex gallery layers' );
		$template = 'Layers complex gallery caption ' . wfRandomString( 8 );
		$unsafe = 'Layers complex gallery unsupported ' . wfRandomString( 8 );
		$whole = 'Layers complex gallery invocation ' . wfRandomString( 8 );
		$dynamic = 'Layers complex gallery parameterized ' . wfRandomString( 8 );
		$this->editPage( 'Project:Complex gallery caption target', 'Synthetic caption target' );
		$this->editPage( 'Project:Complex gallery media target', 'Synthetic media target' );
		$captionRevision = $this->editPage( 'Template:' . $template,
			"'''{{{label}}}''' [[Project:Complex gallery caption target|instruction]]" )->getNewRevision();
		$this->editPage( 'Template:' . $unsafe, '[[File:' . $nested->getName() . '|20px]]' );
		$caption = static fn ( string $label ): string => '{{' . $template . '|label=' . $label . '}}';
		$rows = [
			"File:$name|link=Project:Complex gallery media target|" . $caption( 'First gallery caption' ) .
				'|layerset=name:' . $set,
			"File:$name|link=Project:Complex gallery media target|" . $caption( 'Second gallery caption' ) .
				'|layerset=name:' . $set . '|noedit',
			"$name|" . $caption( 'Default gallery caption' ) . '|layerset=on',
			"File:$name|" . $caption( 'Plain gallery caption' ) . '|layerset=off',
			"File:$name|{{" . $unsafe . '}}|layerset=name:' . $set,
		];
		$generatedRows = [
			"File:$name|" . $caption( 'Generated first gallery caption' ) . '|layerset=name:' . $set,
			"File:$name|" . $caption( 'Generated second gallery caption' ) . '|layerset=name:' . $set . '|noedit',
		];
		$galleryRevision = $this->editPage( 'Template:' . $whole, "<gallery mode=\"nolines\">\n" .
			implode( "\n", $generatedRows ) . "\n</gallery>" )->getNewRevision();
		$this->editPage( 'Template:' . $dynamic, "<gallery mode=\"traditional\">\nFile:$name|{{" .
			$template . '|label={{{label}}}}}|layerset=name:' . $set . "\n</gallery>" );
		$direct = "<gallery mode=\"packed-overlay\" showfilename>\n" . implode( "\n", $rows ) . "\n</gallery>";
		$source = "Préface π.\n\n$direct\n\n{{" . $whole . '}}' . "\n\n{{" . $dynamic . '|label={{' . $unsafe . '}}}}';
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ],
			$headers, $nativeOutput );
		$dependencyWitness = [];
		foreach ( [ 'default' => $output, 'native' => $nativeOutput ] as $mode => $metadata ) {
			$dependencies = [];
			foreach ( $metadata->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
				$dependencies[Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey()] =
					[ $entry['pageid'], $entry['revid'] ];
			}
			$dependencyWitness[$mode] = [ 'dependencies' => $dependencies,
				'cacheExpiry' => $metadata->getCacheExpiry() ];
		}
		if ( $witnessFile && !$selective ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-complex-gallery-diagnostic.json', json_encode( [
				'source' => $source, 'templateRows' => $generatedRows,
				'defaultHtml' => $html, 'nativeHtml' => $native, 'dependencyWitness' => $dependencyWitness,
			], JSON_THROW_ON_ERROR ) );
		}
		foreach ( $dependencyWitness as $metadata ) {
			foreach ( [ $captionRevision, $galleryRevision ] as $dependency ) {
				$nameKey = Title::newFromPageIdentity( $dependency->getPage() )->getPrefixedDBkey();
				$expected = [ $dependency->getPageId(), $dependency->getId() ];
				if ( $metadata['cacheExpiry'] !== 0 ) {
					$this->assertSame( $expected, $metadata['dependencies'][$nameKey] ?? null );
				} else {
					$this->assertSame( $expected, $metadata['dependencies'][$nameKey] ?? $expected );
				}
			}
		}
		$document = DOMUtils::parseHTML( $html );
		$gallery = $this->element( $document, 'ul.mw-gallery-packed-overlay' );
		$cards = DOMCompat::querySelectorAll( $gallery, '.gallerybox' );
		$this->assertCount( 5, $cards );
		$sourceWitness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $sourceWitness );
		foreach ( [ $document, DOMUtils::parseHTML( $native ) ] as $generatedDocument ) {
			$unprovedGallery = $this->element( $generatedDocument, 'ul.mw-gallery-traditional' );
			$this->assertFalse(
				$this->element( $unprovedGallery, '.thumb img' )->hasAttribute( 'data-layers-intent' ) );
			$this->assertStringContainsString( 'mw:Transclusion', $unprovedGallery->getAttribute( 'typeof' ) );
			$generatedGallery = $this->element( $generatedDocument, 'ul.mw-gallery-nolines' );
			$this->assertStringContainsString( 'mw:Transclusion', $generatedGallery->getAttribute( 'typeof' ) );
			$data = json_decode( $generatedGallery->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$this->assertSame( $whole, $data['parts'][0]['template']['target']['wt'] );
			$this->assertSame( [], $data['parts'][0]['template']['params'] );
			$generatedCards = DOMCompat::querySelectorAll( $generatedGallery, 'li.gallerybox' );
			$this->assertCount( 2, $generatedCards );
			foreach ( [ 'Generated first gallery caption', 'Generated second gallery caption' ] as $i => $label ) {
				$card = $generatedCards[$i];
				$this->assertSame( $label, $this->element( $card, '.gallerytext b' )->textContent );
				$this->assertStringContainsString( 'Complex_gallery_caption_target',
					$this->element( $card, '.gallerytext a' )->getAttribute( 'href' ) );
				$generatedImage = $this->element( $card, '.thumb img' );
				$this->assertSame( 'name:' . $set, $generatedImage->getAttribute( 'data-layers-intent' ) );
				$this->assertSame( $sourceWitness, $generatedImage->getAttribute( 'data-layers-source' ) );
				$this->assertSame( '1', $generatedImage->getAttribute( 'data-layers-private-source' ) );
				$this->assertSame( $i === 1, $generatedImage->hasAttribute( 'data-layers-noedit' ) );
				$this->assertFalse( $generatedImage->hasAttribute( 'data-layer-data' ) );
			}
		}
		foreach ( [ 'First gallery caption', 'Second gallery caption', 'Default gallery caption',
			'Plain gallery caption' ] as $index => $label ) {
			$card = $cards[$index];
			$display = $this->element( $card, '.gallerytext' );
			$this->assertSame( $label, $this->element( $display, 'b' )->textContent, $label );
			$this->assertStringContainsString( 'instruction', $display->textContent );
			$this->assertStringNotContainsString( 'layerset=', $display->textContent );
			$this->assertCount( 1, DOMCompat::querySelectorAll( $display, 'a.galleryfilename' ) );
			$this->assertStringContainsString( 'Complex_gallery_caption_target',
				$this->element( $display, 'a:not(.galleryfilename)' )->getAttribute( 'href' ) );
			$image = $this->element( $card, '.thumb img' );
			if ( $index === 3 ) {
				$this->assertFalse( $image->hasAttribute( 'data-layers-intent' ) );
				continue;
			}
			$this->assertSame( $index === 2 ? 'on' : 'name:' . $set, $image->getAttribute( 'data-layers-intent' ) );
			$this->assertSame( $sourceWitness, $image->getAttribute( 'data-layers-source' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
			$this->assertSame( $index === 1, $image->hasAttribute( 'data-layers-noedit' ) );
			$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
		}
		$this->assertFalse( $this->element( $cards[4], '.thumb img' )->hasAttribute( 'data-layers-intent' ) );
		$this->assertStringNotContainsString( 'Private complex gallery layers', $html );
		if ( $witnessFile && !$selective ) {
			$params = [ 'action' => 'layersinfo', 'filename' => $name, 'page' => 1,
				'sourcewitness' => $sourceWitness, 'exactsource' => true ];
			$namedRead = $this->doApiRequest( $params + [ 'setname' => $set ],
				null, false, $this->actor )[0]['layersinfo'];
			$defaultRead = $this->doApiRequest( $params, null, false, $this->actor )[0]['layersinfo'];
			$this->assertSame( $namedRead['sourceAssetUrl'], $defaultRead['sourceAssetUrl'] );
			file_put_contents( dirname( $witnessFile ) . '/parsoid-complex-gallery-browser.json', json_encode( [
				'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
				'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
				'html' => ContentUtils::toXML( $gallery ),
				'generatedHtml' => ContentUtils::toXML( $this->element( $document, 'ul.mw-gallery-nolines' ) ),
				'generatedCaptions' => [ 'Generated first gallery caption', 'Generated second gallery caption' ],
				'fileName' => $name,
				'asset' => 'test-image.png', 'witness' => $sourceWitness,
				'namedRead' => [ 'layersinfo' => $namedRead ],
				'defaultRead' => [ 'layersinfo' => $defaultRead ],
				'captions' => [ 'First gallery caption', 'Second gallery caption', 'Default gallery caption',
					'Plain gallery caption' ],
			], JSON_THROW_ON_ERROR ) );
		}
		$baseline = $selective ? new SelectiveUpdateData( $source, $html ) : null;
		$edited = $this->editHtml( $html, function ( Document $document ): void {
			$this->element( $document, 'p' )->textContent = 'Updated adjacent prose.';
		} );
		$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
		$this->assertSame( str_replace( 'Préface π.', 'Updated adjacent prose.', $source ), $updated );
		$this->assertNoReaderMarkup( $updated );
		$editedNative = $this->editHtml( $native, function ( Document $document ): void {
			$this->element( $document, 'p' )->textContent = 'Updated adjacent prose.';
		} );
		$nativeBaseline = $selective ? new SelectiveUpdateData( $source, $native ) : null;
		$nativeUpdated = trim( $parsoid->html2wikitext( $config, $editedNative, [], $nativeBaseline ) );
		$this->assertSame( str_replace( 'Préface π.', 'Updated adjacent prose.', $source ), $nativeUpdated );
		$this->assertNoReaderMarkup( $nativeUpdated );
		$edited = $this->editHtml( $html, function ( Document $document ) use ( $template ): void {
			$card = $this->element( $document, 'ul.mw-gallery-packed-overlay li.gallerybox' );
			$transclusion = $this->element( $card, '.gallerytext [typeof~="mw:Transclusion"]' );
			$data = json_decode( $transclusion->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$this->assertSame( $template, $data['parts'][0]['template']['target']['wt'] );
			$this->assertSame( 'First gallery caption', $data['parts'][0]['template']['params']['label']['wt'] );
			$data['parts'][0]['template']['params']['label']['wt'] = 'Edited first gallery caption';
			$transclusion->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
		} );
		$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
		$this->assertStringNotContainsString( $caption( 'First gallery caption' ), $updated );
		$this->assertStringContainsString( $caption( 'Edited first gallery caption' ), $updated );
		$this->assertStringContainsString( $caption( 'Second gallery caption' ), $updated );
		$this->assertMatchesRegularExpression( '/^(?:File:)?' . preg_quote( $name, '/' ) . '(?=[^\n]*' .
			preg_quote( '|layerset=name:' . $set, '/' ) . ')(?=[^\n]*' .
			preg_quote( $caption( 'Edited first gallery caption' ), '/' ) . ')\|[^\n]*$/m', $updated );
		$this->assertMatchesRegularExpression( '/^(?:File:)?' . preg_quote( $name, '/' ) . '(?=[^\n]*' .
			preg_quote( '|layerset=name:' . $set, '/' ) . ')(?=[^\n]*\|noedit)[^\n]*' .
			preg_quote( $caption( 'Second gallery caption' ), '/' ) . '[^\n]*$/m', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testParameterizedGalleryCaptionsUseExactLiteralInvocation( bool $selective ): void {
		$this->overrideConfigValue( 'ParserCacheExpireTime', 86400 );
		$file = $this->upload( $this->filename( 'parameterized-gallery' ) );
		$set = 'Parameterized gallery selection';
		$this->saveSet( $file, $set, 1, 'Private parameterized gallery layer' );
		$name = $file->getName();
		$captionTemplate = 'Layers parameter gallery caption ' . wfRandomString( 8 );
		$galleryTemplate = 'Layers parameter gallery ' . wfRandomString( 8 );
		$argumentTemplate = 'Layers parameter gallery nested argument ' . wfRandomString( 8 );
		$hiddenTemplate = 'Layers parameter gallery hidden option ' . wfRandomString( 8 );
		$this->editPage( 'Project:Parameterized gallery instruction', 'Synthetic target' );
		$captionRevision = $this->editPage( 'Template:' . $captionTemplate,
			"'''{{{value}}}''' [[Project:Parameterized gallery instruction|instruction]]" )->getNewRevision();
		$galleryRevision = $this->editPage( 'Template:' . $galleryTemplate, "<gallery mode=\"nolines\">\n" .
			"File:$name|{{" . $captionTemplate . '|value={{{label}}}}}|layerset=name:' . $set . "\n" .
			"File:$name|{{" . $captionTemplate . '|value={{{1}}}}}|layerset=on|noedit' . "\n</gallery>" )
			->getNewRevision();
		$this->editPage( 'Template:' . $argumentTemplate, "'''Unproved rich argument'''" );
		$this->editPage( 'Template:' . $hiddenTemplate, "<gallery mode=\"nolines\">\n" .
			"File:$name|link={{{link}}}|{{" . $captionTemplate . '|value={{{label}}}}}|layerset=name:' .
			$set . "\n</gallery>" );
		$first = '{{' . $galleryTemplate . '|North α|label=First β}}';
		$second = '{{' . $galleryTemplate . '|South γ|label= Second δ }}';
		$duplicate = '{{' . $galleryTemplate . '|Unproved positional|label=Before|label=After}}';
		$nested = '{{' . $galleryTemplate . '|{{' . $argumentTemplate . '}}|label=Unproved nested}}';
		$hidden = '{{' . $hiddenTemplate . '|link=Project:Parameterized gallery instruction|label=Unproved link}}';
		$source = "Adjacent paragraph.\n\n$first\n\n$second\n\n$duplicate\n\n$nested\n\n$hidden";
		// Core's full serializer canonicalizes an unproved duplicate to the last named value.
		$serialized = $selective ? $source : str_replace( '|label=Before|label=After', '|label=After', $source );
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ],
			$headers, $nativeOutput );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile && !$selective ) {
			$params = [ 'action' => 'layersinfo', 'filename' => $name, 'page' => 1,
				'sourcewitness' => $witness, 'exactsource' => true ];
			$namedRead = $this->doApiRequest( $params + [ 'setname' => $set ],
				null, false, $this->actor )[0]['layersinfo'];
			$defaultRead = $this->doApiRequest( $params, null, false, $this->actor )[0]['layersinfo'];
			$this->assertSame( $namedRead['sourceAssetUrl'], $defaultRead['sourceAssetUrl'] );
			$galleryMarkup = array_map( static fn ( Element $gallery ): string => ContentUtils::toXML( $gallery ),
				DOMCompat::querySelectorAll( DOMUtils::parseHTML( $html ), 'ul.mw-gallery-nolines' ) );
			file_put_contents( dirname( $witnessFile ) . '/parsoid-parameterized-gallery-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'browser' => [ 'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
						'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
						'html' => implode( "\n", $galleryMarkup ), 'fileName' => $name, 'asset' => 'test-image.png',
						'witness' => $witness, 'namedRead' => [ 'layersinfo' => $namedRead ],
						'defaultRead' => [ 'layersinfo' => $defaultRead ] ] ], JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$document = DOMUtils::parseHTML( $markup );
			$galleries = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines' );
			$this->assertCount( 5, $galleries );
			foreach ( [ [ 'First β', 'North α' ], [ 'Second δ', 'South γ' ] ] as $i => $labels ) {
				$gallery = $galleries[$i];
				$this->assertStringContainsString( 'mw:Transclusion', $gallery->getAttribute( 'typeof' ) );
				$cards = DOMCompat::querySelectorAll( $gallery, 'li.gallerybox' );
				$this->assertCount( 2, $cards );
				foreach ( $cards as $j => $card ) {
					$this->assertSame( $labels[$j], $this->element( $card, '.gallerytext b' )->textContent );
					$this->assertStringContainsString( 'Parameterized_gallery_instruction',
						$this->element( $card, '.gallerytext a' )->getAttribute( 'href' ) );
					$image = $this->element( $card, '.thumb img' );
					$this->assertSame( $j ? 'on' : 'name:' . $set, $image->getAttribute( 'data-layers-intent' ) );
					$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
					$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
					$this->assertSame( $j === 1, $image->hasAttribute( 'data-layers-noedit' ) );
					$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
				}
			}
			foreach ( array_slice( $galleries, 2 ) as $gallery ) {
				foreach ( DOMCompat::querySelectorAll( $gallery, '.thumb img' ) as $image ) {
					$this->assertFalse( $image->hasAttribute( 'data-layers-intent' ) );
				}
			}
			$dependencies = [];
			foreach ( $metadata->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
				$dependencies[Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey()] =
					[ $entry['pageid'] ?? null, $entry['revid'] ?? null ];
			}
			foreach ( [ $captionRevision, $galleryRevision ] as $dependency ) {
				$key = Title::newFromPageIdentity( $dependency->getPage() )->getPrefixedDBkey();
				$this->assertSame( [ $dependency->getPageId(), $dependency->getId() ],
					$dependencies[$key] ?? null );
			}
			$this->assertSame( 86400, $metadata->getCacheExpiry() );
			$this->assertStringNotContainsString( 'Private parameterized gallery layer', $markup );
			$baseline = $selective ? new SelectiveUpdateData( $source, $markup ) : null;
			$edited = $this->editHtml( $markup, function ( Document $document ): void {
				$this->element( $document, 'p' )->textContent = 'Changed adjacent paragraph.';
			} );
			$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
			$this->assertSame( str_replace( 'Adjacent paragraph.', 'Changed adjacent paragraph.', $serialized ),
				$updated );
			$this->assertNoReaderMarkup( $updated );
			$edited = $this->editHtml( $markup, function ( Document $document ) use ( $galleryTemplate ): void {
				$gallery = $this->element( $document, 'ul.mw-gallery-nolines' );
				$data = json_decode( $gallery->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
				$template = &$data['parts'][0]['template'];
				$this->assertSame( $galleryTemplate, $template['target']['wt'] );
				$this->assertSame( 'North α', $template['params']['1']['wt'] );
				$this->assertSame( 'First β', $template['params']['label']['wt'] );
				$template['params']['label']['wt'] = 'Revised β';
				$gallery->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
			} );
			$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
			$this->assertSame( str_replace( '|label=First β', '|label=Revised β', $serialized ), $updated );
			$this->assertNoReaderMarkup( $updated );
		}
	}

	/** @dataProvider provideSerializers */
	public function testDynamicGalleryArgumentsRequireExactNativeExpansion( bool $selective ): void {
		$this->overrideConfigValue( 'ParserCacheExpireTime', 86400 );
		$file = $this->upload( $this->filename( 'dynamic-gallery-arguments' ) );
		$other = $this->upload( $this->filename( 'dynamic-gallery-nested-media' ) );
		$name = $file->getName();
		$set = 'Dynamic gallery selection';
		$this->saveSet( $file, $set, 1, 'Private dynamic argument layer' );
		$captionTemplate = 'Layers dynamic argument caption ' . wfRandomString( 8 );
		$galleryTemplate = 'Layers dynamic argument gallery ' . wfRandomString( 8 );
		$valueTemplate = 'Layers dynamic argument value ' . wfRandomString( 8 );
		$innerTemplate = 'Layers dynamic argument nested ' . wfRandomString( 8 );
		$richTemplate = 'Layers dynamic argument rich ' . wfRandomString( 8 );
		$opaqueTemplate = 'Layers dynamic argument opaque ' . wfRandomString( 8 );
		$hiddenTemplate = 'Layers dynamic argument hidden ' . wfRandomString( 8 );
		$this->editPage( 'Project:Dynamic gallery argument instruction', 'Synthetic target' );
		$captionRevision = $this->editPage( 'Template:' . $captionTemplate,
			"'''{{{value}}}''' [[Project:Dynamic gallery argument instruction|instruction]]" )->getNewRevision();
		$galleryRevision = $this->editPage( 'Template:' . $galleryTemplate, "<gallery mode=\"nolines\">\n" .
			"File:$name|{{" . $captionTemplate . '|value={{{label}}}}}|layerset=name:' . $set . "\n" .
			"File:$name|{{" . $captionTemplate . '|value={{{1}}}}}|layerset=on|noedit' . "\n</gallery>" )
			->getNewRevision();
		$valueRevision = $this->editPage( 'Template:' . $valueTemplate, '{{{text}}}' )->getNewRevision();
		$innerRevision = $this->editPage( 'Template:' . $innerTemplate, '{{{term}}}' )->getNewRevision();
		$this->editPage( 'Template:' . $richTemplate, "'''Unproved rich argument'''" );
		$this->editPage( 'Template:' . $opaqueTemplate, '[[File:' . $other->getName() . '|20px]]' );
		$this->editPage( 'Template:' . $hiddenTemplate, "<gallery mode=\"nolines\">\n" .
			"File:$name|link={{{link}}}|{{" . $captionTemplate . '|value={{{label}}}}}|layerset=name:' .
			$set . "\n</gallery>" );
		$value = static fn ( string $text ): string => '{{' . $valueTemplate . '|text=' . $text . '}}';
		$nested = static fn ( string $term ): string => '{{' . $innerTemplate . '|term=' . $term . '}}';
		$first = '{{' . $galleryTemplate . '|' . $value( 'North α' ) . '|label=' . $value( 'First β' ) . '}}';
		$second = '{{' . $galleryTemplate . '|' . $value( $nested( 'South γ' ) ) . '|label= ' .
			$value( $nested( 'Second δ' ) ) . ' }}';
		$rich = '{{' . $galleryTemplate . '|Unproved positional|label={{' . $richTemplate . '}}}}';
		$opaque = '{{' . $galleryTemplate . '|Unproved positional|label={{' . $opaqueTemplate . '}}}}';
		$function = '{{' . $galleryTemplate . '|{{#if:Y|Unproved result}}|label=Unproved function}}';
		$hidden = '{{' . $hiddenTemplate . '|link=' . $value( 'Project:Dynamic gallery argument instruction' ) .
			'|label=' . $value( 'Unproved link' ) . '}}';
		$source = "Adjacent dynamic paragraph.\n\n$first\n\n$second\n\n$rich\n\n$opaque\n\n$function\n\n$hidden";
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ],
			$headers, $nativeOutput );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile && !$selective ) {
			$params = [ 'action' => 'layersinfo', 'filename' => $name, 'page' => 1,
				'sourcewitness' => $witness, 'exactsource' => true ];
			$namedRead = $this->doApiRequest( $params + [ 'setname' => $set ],
				null, false, $this->actor )[0]['layersinfo'];
			$defaultRead = $this->doApiRequest( $params, null, false, $this->actor )[0]['layersinfo'];
			$this->assertSame( $namedRead['sourceAssetUrl'], $defaultRead['sourceAssetUrl'] );
			$galleryMarkup = array_map( static fn ( Element $gallery ): string => ContentUtils::toXML( $gallery ),
				DOMCompat::querySelectorAll( DOMUtils::parseHTML( $html ), 'ul.mw-gallery-nolines' ) );
			file_put_contents( dirname( $witnessFile ) . '/parsoid-dynamic-gallery-arguments-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'browser' => [ 'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
						'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
						'html' => implode( "\n", $galleryMarkup ), 'fileName' => $name, 'asset' => 'test-image.png',
						'witness' => $witness, 'namedRead' => [ 'layersinfo' => $namedRead ],
						'defaultRead' => [ 'layersinfo' => $defaultRead ] ] ], JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$document = DOMUtils::parseHTML( $markup );
			$galleries = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines' );
			$this->assertCount( 6, $galleries );
			foreach ( [ [ 'First β', 'North α' ], [ 'Second δ', 'South γ' ] ] as $i => $labels ) {
				$gallery = $galleries[$i];
				$this->assertStringContainsString( 'mw:Transclusion', $gallery->getAttribute( 'typeof' ) );
				$cards = DOMCompat::querySelectorAll( $gallery, 'li.gallerybox' );
				$this->assertCount( 2, $cards );
				foreach ( $cards as $j => $card ) {
					$this->assertSame( $labels[$j], $this->element( $card, '.gallerytext b' )->textContent );
					$this->assertStringContainsString( 'Dynamic_gallery_argument_instruction',
						$this->element( $card, '.gallerytext a' )->getAttribute( 'href' ) );
					$image = $this->element( $card, '.thumb img' );
					$this->assertSame( $j ? 'on' : 'name:' . $set, $image->getAttribute( 'data-layers-intent' ) );
					$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
					$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
					$this->assertSame( $j === 1, $image->hasAttribute( 'data-layers-noedit' ) );
					$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
				}
			}
			foreach ( array_slice( $galleries, 2 ) as $gallery ) {
				foreach ( DOMCompat::querySelectorAll( $gallery, '.thumb img' ) as $image ) {
					$this->assertFalse( $image->hasAttribute( 'data-layers-intent' ) );
				}
			}
			$dependencies = [];
			foreach ( $metadata->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
				$dependencies[Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey()] =
					[ $entry['pageid'] ?? null, $entry['revid'] ?? null ];
			}
			foreach ( [ $captionRevision, $galleryRevision, $valueRevision, $innerRevision ] as $dependency ) {
				$key = Title::newFromPageIdentity( $dependency->getPage() )->getPrefixedDBkey();
				$this->assertSame( [ $dependency->getPageId(), $dependency->getId() ],
					$dependencies[$key] ?? null );
			}
			$this->assertSame( 86400, $metadata->getCacheExpiry() );
			$this->assertStringNotContainsString( 'Private dynamic argument layer', $markup );
			$baseline = $selective ? new SelectiveUpdateData( $source, $markup ) : null;
			$edited = $this->editHtml( $markup, function ( Document $document ): void {
				$this->element( $document, 'p' )->textContent = 'Changed adjacent dynamic paragraph.';
			} );
			$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
			$this->assertSame( str_replace( 'Adjacent dynamic paragraph.', 'Changed adjacent dynamic paragraph.',
				$source ), $updated );
			$this->assertNoReaderMarkup( $updated );
			$edited = $this->editHtml( $markup, function ( Document $document ) use (
				$galleryTemplate, $value
			): void {
				$gallery = $this->element( $document, 'ul.mw-gallery-nolines' );
				$data = json_decode( $gallery->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
				$template = &$data['parts'][0]['template'];
				$this->assertSame( $galleryTemplate, $template['target']['wt'] );
				$this->assertSame( $value( 'North α' ), $template['params']['1']['wt'] );
				$this->assertSame( $value( 'First β' ), $template['params']['label']['wt'] );
				$template['params']['label']['wt'] = $value( 'Revised β' );
				$gallery->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
			} );
			$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
			$this->assertSame( str_replace( '|label=' . $value( 'First β' ), '|label=' . $value( 'Revised β' ),
				$source ), $updated );
			$this->assertNoReaderMarkup( $updated );
		}
	}

	public function testNativeGalleryLiteralHintsPreserveOccurrenceOrder(): void {
		$file = $this->upload( $this->filename( 'literal-gallery-hint' ) );
		$other = $this->upload( $this->filename( 'literal-gallery-hint-other' ) );
		$name = $file->getName();
		$otherName = $other->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private hinted labels' );
		$this->saveSet( $file, 'Default', 1, 'Private latest default' );
		$this->saveSet( $other, 'Other', 1, 'Private other file' );
		$gallery = static fn ( array $rows ): string => "<gallery mode=\"nolines\">\n" .
			implode( "\n", $rows ) . "\n</gallery>";
		$before = $gallery( [ "File:$name|Before any hint" ] );
		$first = $gallery( [ "File:$name|Named persistent hint", "File:$name|Explicit name|layerset=name:Default",
			"File:$name|Explicit latest|layerset=on", "File:$name|Explicit hidden|layerset=off",
			"File:$otherName|Independent file" ] );
		$second = $gallery( [ "File:$name|Changed persistent hint" ] );
		$off = $gallery( [ "File:$name|Persistent off" ] );
		$literal = $gallery( [ "File:$name|Literal text cannot register a hint" ] );
		$direct = "[[File:$name|120px|Ordinary inline embed]]";
		$source = "Adjacent hint prose.\n\n$before\n\n{{#layers_hint:$name|Labels}}$first\n\n" .
			"{{#layers_hint:File:$name|Default}}\n$second\n\n{{#layers_hint:$name|off}}$off\n\n" .
			"<nowiki>{{#layers_hint:$name|Labels}}</nowiki>\n\n$literal\n\n$direct";
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$legacyOptions = ParserOptions::newFromAnon();
		$legacyOptions->setUseParsoid( false );
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$legacyOutput = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$source, $owner, $legacyOptions, true, true, $revision->getId() );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-literal-gallery-hints-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'legacyHtml' => $legacyOutput->getContentHolderText() ], JSON_THROW_ON_ERROR ) );
		}
		$expected = [
			[ 'Before any hint', 'on', false ],
			[ 'Named persistent hint', 'name:Labels', true ],
			[ 'Explicit name', 'name:Default', true ],
			[ 'Explicit latest', 'on', false ],
			[ 'Explicit hidden', null, false ],
			[ 'Independent file', 'on', false ],
			[ 'Changed persistent hint', 'name:Default', true ],
			[ 'Persistent off', null, false ],
			[ 'Literal text cannot register a hint', null, false ],
		];
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$this->assertStringNotContainsString(
				'Parser function implementation for pf_layers_hint missing in Parsoid.', $markup );
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $i => $card ) {
				[ $caption, $intent, $activates ] = $expected[$i];
				$this->assertSame( $caption, trim( $this->element( $card, '.gallerytext' )->textContent ) );
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $intent, $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null );
				$this->assertSame( $activates, $image->getAttribute( 'data-layers-gallery' ) === '1' );
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
				if ( $intent !== null && $i !== 5 ) {
					$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
					$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
				}
			}
			$this->assertFalse( $this->element( $document, 'p span[typeof="mw:File"] img' )
				->hasAttribute( 'data-layers-intent' ) );
			$this->assertContains( 'ext.layers', $metadata->getModules() );
			$this->assertStringNotContainsString( 'Private hinted labels', $markup );
			$this->assertStringNotContainsString( 'Private latest default', $markup );
			$edited = $this->editHtml( $markup, function ( Document $document ): void {
				$this->element( $document, 'p' )->textContent = 'Revised adjacent hint prose.';
			} );
			foreach ( [ null, new SelectiveUpdateData( $source, $markup ) ] as $baseline ) {
				$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
				$this->assertSame( str_replace( 'Adjacent hint prose.', 'Revised adjacent hint prose.', $source ),
					$updated );
				$this->assertNoReaderMarkup( $updated );
			}
		}
	}

	public function testQueryFormNativeLinkTitleRejectsUnrelatedOrAmbiguousResources(): void {
		$prefix = './index.php?title=';
		$file = MediaSourceLookup::title( $prefix . 'File:Encoded%26Name.png' );
		$this->assertNotNull( $file );
		$this->assertSame( 'Encoded&Name.png', $file->getDBkey() );
		$template = NativeLinkTitle::fromNative( $prefix . 'Template:Exact%20name' );
		$this->assertNotNull( $template );
		$this->assertTrue( $template->inNamespace( NS_TEMPLATE ) );
		$this->assertSame( 'Exact_name', $template->getDBkey() );
		$caption = NativeLinkTitle::fromNative( $prefix . 'Native_target#Section' );
		$this->assertSame( 'Section', $caption?->getFragment() );
		foreach ( [ './File:Exact.png', './other.php?title=File:Exact.png',
			'//example.invalid/index.php?title=File:Exact.png',
			'https://example.invalid/index.php?title=File:Exact.png',
			$prefix, $prefix . 'File:Exact.png&action=edit', $prefix . 'File:Exact.png;action=edit',
			$prefix . 'File:Exact.png?title=File:Other.png', $prefix . 'File:Bad%ZZ.png',
		] as $resource ) {
			$this->assertNull( NativeLinkTitle::fromNative( $resource ), $resource );
		}
		$this->assertNull( MediaSourceLookup::title( $prefix . 'File:Exact.png#Section' ) );
		$this->assertNull( MediaSourceLookup::title( $prefix . 'File:Exact.png%23Section' ) );
		$this->assertNull( MediaSourceLookup::title( $prefix . 'Template:Exact_name' ) );
	}

	public function testNativeGeneratedGalleryHelperPreservesExactOccurrenceOrder(): void {
		$this->assertNativeGeneratedGalleryHelperPreservesExactOccurrenceOrder( true );
	}

	public function testQueryFormNativeGeneratedGalleryHelperPreservesExactOccurrenceOrder(): void {
		$this->assertNativeGeneratedGalleryHelperPreservesExactOccurrenceOrder( false );
	}

	private function assertNativeGeneratedGalleryHelperPreservesExactOccurrenceOrder( bool $capture ): void {
		$file = $this->upload( $this->filename( 'generated-gallery-helper' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private generated labels' );
		$this->saveSet( $file, 'Default', 1, 'Private generated default' );
		$labelsTitle = 'Layers generated helper labels ' . wfRandomString( 8 );
		$offTitle = 'Layers generated helper off ' . wfRandomString( 8 );
		$changedTitle = 'Layers generated helper changed labels ' . wfRandomString( 8 );
		$gallery = static fn ( array $rows ): string => "<gallery mode=\"nolines\">\n" .
			implode( "\n", $rows ) . "\n</gallery>";
		$first = "{{#layers_hint:$name|Labels}}" . $gallery( [
			"File:$name|Generated labels card",
			"File:$name|Generated explicit Default|layerset=Default",
			"File:$name|Generated explicit off|layerset=off",
		] );
		$second = "{{#layers_hint:$name|off}}" . $gallery( [ "File:$name|Generated hidden card" ] );
		$this->assertNotNull( $this->editPage( 'Template:' . $labelsTitle, $first )->getNewRevision() );
		$this->assertNotNull( $this->editPage( 'Template:' . $offTitle, $second )->getNewRevision() );
		$this->assertNotNull( $this->editPage( 'Template:' . $changedTitle, $first )->getNewRevision() );
		$source = "Adjacent generated helper prose.\n\n" . $gallery( [ "File:$name|Before generated helper" ] ) .
			"\n\n{{" . $labelsTitle . "}}\n\n" . $gallery( [ "File:$name|After generated labels" ] ) .
			"\n\n{{" . $offTitle . "}}\n\n" . $gallery( [ "File:$name|After generated off" ] ) .
			"\n\n{{" . $changedTitle . "}}\n\n" . $gallery( [ "File:$name|After changed generated labels" ] );
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$legacyOptions = ParserOptions::newFromAnon();
		$legacyOptions->setUseParsoid( false );
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$legacyOutput = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$source, $owner, $legacyOptions, true, true, $revision->getId() );
		$witnessFile = $capture ? getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' ) : false;
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-generated-gallery-hints-diagnostic.json',
				json_encode( [ 'source' => $source, 'templates' => [ $first, $second ],
					'defaultHtml' => $html, 'nativeHtml' => $native,
					'legacyHtml' => $legacyOutput->getContentHolderText(),
					'legacyConsumed' => $legacyOutput->getExtensionData( 'layers-legacy-gallery-hint-consumed' ),
					'defaultResolved' => $output->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'defaultUnresolved' => $output->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeResolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'nativeUnresolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
				], JSON_THROW_ON_ERROR ) );
		}
		$expected = [
			[ 'Before generated helper', 'on' ],
			[ 'Generated labels card', 'name:Labels' ],
			[ 'Generated explicit Default', 'name:Default' ],
			[ 'Generated explicit off', null ],
			[ 'After generated labels', 'name:Labels' ],
			[ 'Generated hidden card', null ],
			[ 'After generated off', null ],
			[ 'Generated labels card', 'name:Labels' ],
			[ 'Generated explicit Default', 'name:Default' ],
			[ 'Generated explicit off', null ],
			[ 'After changed generated labels', 'name:Labels' ],
		];
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $i => $card ) {
				[ $caption, $intent ] = $expected[$i];
				$this->assertSame( $caption, trim( $this->element( $card, '.gallerytext' )->textContent ) );
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $intent, $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null, $caption );
				if ( $intent !== null ) {
					$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
					$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
				}
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
			}
			$this->assertFalse( (bool)$metadata->getExtensionData( 'layers-native-gallery-hint-unresolved' ) );
			$this->assertStringNotContainsString(
				'Parser function implementation for pf_layers_hint missing in Parsoid.', $markup );
			$this->assertStringNotContainsString( 'Private generated labels', $markup );
			$this->assertStringNotContainsString( 'Private generated default', $markup );
			$edited = $this->editHtml( $markup, function ( Document $document ): void {
				$this->element( $document, 'p' )->textContent = 'Revised generated helper prose.';
			} );
			foreach ( [ null, new SelectiveUpdateData( $source, $markup ) ] as $baseline ) {
				$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
				$this->assertSame( str_replace( 'Adjacent generated helper prose.', 'Revised generated helper prose.',
					$source ), $updated );
				$this->assertNoReaderMarkup( $updated );
			}
		}
	}

	public function testNativeGeneratedHelperOnlyPreservesDirectGalleryOrder(): void {
		$file = $this->upload( $this->filename( 'generated-helper-only' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private helper labels' );
		$this->saveSet( $file, 'Default', 1, 'Private helper default' );
		$labelsTitle = 'Layers helper-only labels ' . wfRandomString( 8 );
		$offTitle = 'Layers helper-only off ' . wfRandomString( 8 );
		$coincidental = 'Layers coincidental helper message ' . wfRandomString( 8 );
		$warning = 'Parser function implementation for pf_layers_hint missing in Parsoid.';
		$this->assertNotNull( $this->editPage( 'Template:' . $labelsTitle,
			"{{#layers_hint:$name|Labels}}" )->getNewRevision() );
		$this->assertNotNull( $this->editPage( 'Template:' . $offTitle,
			"{{#layers_hint:$name|off}}" )->getNewRevision() );
		$this->assertNotNull( $this->editPage( 'Template:' . $coincidental, $warning )->getNewRevision() );
		$gallery = static fn ( array $rows ): string => "<gallery mode=\"nolines\">\n" .
			implode( "\n", $rows ) . "\n</gallery>";
		$source = "Adjacent helper-only prose.\n\n$warning\n\n{{" . $coincidental . "}}\n\n" .
			$gallery( [ "File:$name|Before helper-only template" ] ) .
			"\n\n{{" . $labelsTitle . "}}\n\n" . $gallery( [
				"File:$name|Helper-only labels", "File:$name|Explicit Default|layerset=Default",
			] ) . "\n\n{{" . $offTitle . "}}\n\n" . $gallery( [ "File:$name|Helper-only off" ] );
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$legacyOptions = ParserOptions::newFromAnon();
		$legacyOptions->setUseParsoid( false );
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$legacyOutput = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$source, $owner, $legacyOptions, true, true, $revision->getId() );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-helper-only-gallery-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'legacyHtml' => $legacyOutput->getContentHolderText(),
					'legacyConsumed' => $legacyOutput->getExtensionData( 'layers-legacy-gallery-hint-consumed' ),
					'defaultResolved' => $output->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'defaultUnresolved' => $output->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeResolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'nativeUnresolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
				], JSON_THROW_ON_ERROR ) );
		}
		$expected = [ 'on', 'name:Labels', 'name:Default', null ];
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $index => $card ) {
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $expected[$index], $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null );
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
			}
			$this->assertFalse( (bool)$metadata->getExtensionData( 'layers-native-gallery-hint-unresolved' ) );
			// Authored prose that happens to match the core warning remains intact.
			$this->assertSame( 2, substr_count( $this->element( $document, 'body' )->textContent, $warning ) );
			$edited = $this->editHtml( $markup, function ( Document $document ): void {
				$this->element( $document, 'p' )->textContent = 'Revised helper-only prose.';
			} );
			foreach ( [ null, new SelectiveUpdateData( $source, $markup ) ] as $baseline ) {
				$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
				$this->assertSame( str_replace( 'Adjacent helper-only prose.', 'Revised helper-only prose.',
					$source ), $updated );
				$this->assertNoReaderMarkup( $updated );
			}
		}
	}

	public function testUnprovedNativeHelperWarningRefusesAffectedImplicitRows(): void {
		$file = $this->upload( $this->filename( 'opaque-helper-warning' ) );
		$other = $this->upload( $this->filename( 'independent-warning' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Default', 1, 'Private opaque latest' );
		$this->saveSet( $other, 'Other', 1, 'Private unrelated latest' );
		$inner = 'Layers opaque helper inner ' . wfRandomString( 8 );
		$outer = 'Layers opaque helper outer ' . wfRandomString( 8 );
		$coincidental = 'Layers opaque authored warning ' . wfRandomString( 8 );
		$warning = 'Parser function implementation for pf_layers_hint missing in Parsoid.';
		$innerRevision = $this->editPage( 'Template:' . $inner,
			"{{#layers_hint:$name|off}}" )->getNewRevision();
		$this->assertNotNull( $innerRevision );
		$this->assertNotNull( $this->editPage( 'Template:' . $outer, '{{' . $inner . '}}' )->getNewRevision() );
		$this->assertNotNull( $this->editPage( 'Template:' . $coincidental, $warning )->getNewRevision() );
		$source = "$warning\n\n{{" . $coincidental . "}}\n\n<gallery mode=\"nolines\">\n" .
			"File:$name|Before opaque helper\n</gallery>\n\n{{" . $outer . "}}\n\n<gallery mode=\"nolines\">\n" .
			"File:$name|Unproved helper card\nFile:$name|Explicit Default|layerset=Default\n" .
			"File:{$other->getName()}|Independent card\n</gallery>";
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$nativeDependencies = [];
		foreach ( $nativeOutput->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
			$key = Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey();
			$nativeDependencies[$key] = [ $entry['pageid'] ?? null, $entry['revid'] ?? null ];
		}
		$innerKey = Title::newFromPageIdentity( $innerRevision->getPage() )->getPrefixedDBkey();
		$exactInner = ( $nativeDependencies[$innerKey] ?? null ) ===
			[ $innerRevision->getPageId(), $innerRevision->getId() ];
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-unproved-helper-warning-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'defaultUnresolved' => $output->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeUnresolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeDependencies' => $nativeDependencies, 'exactInnerDependency' => $exactInner,
				], JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ [ $html, $output, false ], [ $native, $nativeOutput, true ] ] as
			[ $markup, $metadata, $explicitNative ]
		) {
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			// Integrated fragment sets do not retain the order of opaque callbacks. Explicit native
			// warning markers with a proved root range can preserve earlier, unaffected cards.
			// Without the exact nested native revision, even the callback's file is uncertain.
			$expected = [ $explicitNative ? 'on' : null, null, 'name:Default',
				!$explicitNative || $exactInner ? 'on' : null ];
			$captions = [ 'Before opaque helper', 'Unproved helper card', 'Explicit Default', 'Independent card' ];
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $index => $card ) {
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $expected[$index], $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null );
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
				$this->assertNotEmpty( $image->getAttribute( 'src' ) );
				$this->assertSame( $captions[$index], trim( $this->element( $card, '.gallerytext' )->textContent ) );
			}
			$this->assertTrue( $metadata->getExtensionData( 'layers-native-gallery-hint-unresolved' ) );
			$this->assertSame( 0, $metadata->getCacheExpiry() );
			$this->assertSame( $explicitNative ? 3 : 2,
				substr_count( $this->element( $document, 'body' )->textContent, $warning ) );
		}
	}

	public function testRepeatedGeneratedGalleryHelperCannotInventPersistentSelection(): void {
		$file = $this->upload( $this->filename( 'cached-gallery-helper' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private cached labels' );
		$this->saveSet( $file, 'Default', 1, 'Private cached default' );
		$title = 'Layers repeated gallery helper ' . wfRandomString( 8 );
		$template = "{{#layers_hint:$name|Labels}}<gallery mode=\"nolines\">\n" .
			"File:$name|Generated implicit card\nFile:$name|Generated explicit Default|layerset=Default\n</gallery>";
		$this->assertNotNull( $this->editPage( 'Template:' . $title, $template )->getNewRevision() );
		$gallery = "<gallery mode=\"nolines\">\nFile:$name|Root implicit card\n</gallery>";
		$source = $gallery . "\n\n{{" . $title . "}}\n\n$gallery\n\n{{#layers_hint:$name|off}}\n\n{{" .
			$title . "}}\n\n$gallery";
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$legacyOptions = ParserOptions::newFromAnon();
		$legacyOptions->setUseParsoid( false );
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$legacy = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$source, $owner, $legacyOptions, true, true, $revision->getId() );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-repeated-gallery-helper-diagnostic.json',
				json_encode( [ 'source' => $source, 'template' => $template, 'defaultHtml' => $html,
					'nativeHtml' => $native, 'legacyHtml' => $legacy->getContentHolderText(),
					'legacyConsumed' => $legacy->getExtensionData( 'layers-legacy-gallery-hint-consumed' ),
					'defaultResolved' => $output->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'defaultUnresolved' => $output->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeResolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'nativeUnresolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
				], JSON_THROW_ON_ERROR ) );
		}
		$expected = [ 'on', 'name:Labels', 'name:Default', 'name:Labels', null, 'name:Default', null ];
		foreach ( [ [ $html, $output ], [ $native, $nativeOutput ] ] as [ $markup, $metadata ] ) {
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $i => $card ) {
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $expected[$i], $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null );
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
			}
			$this->assertTrue( $metadata->getExtensionData( 'layers-native-gallery-hint-unresolved' ) );
			$this->assertSame( 0, $metadata->getCacheExpiry() );
		}
	}

	public function testNativeGalleryHelperHiddenRowOptionWitness(): void {
		$file = $this->upload( $this->filename( 'hidden-gallery-option' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private helper labels' );
		$this->saveSet( $file, 'Default', 1, 'Private row default' );
		$template = 'Layers hidden gallery selector ' . wfRandomString( 8 );
		$caption = 'Layers ordinary gallery caption ' . wfRandomString( 8 );
		$this->assertNotNull( $this->editPage( 'Template:' . $template, '{{{selection|layerset=Default}}}' )
			->getNewRevision() );
		$captionRevision = $this->editPage( 'Template:' . $caption, 'Ordinary template caption' )->getNewRevision();
		$this->assertNotNull( $captionRevision );
		$rows = [
			"File:$name|Literal helper control",
			"File:$name|Literal explicit control|layerset=Default",
			"File:$name|Literal off control|layerset=off",
			"File:$name|{{" . $template . "}}|Dynamic whole option",
			"File:$name|layerset={{" . $caption . "}}|Dynamic selector value",
			"File:$name|{{" . $template . "|selection=layerset=off}}|Dynamic whole hidden option",
			"File:$name|{{" . $caption . "}}",
			"File:$name|{{" . $template . "|layerset=off}}|Nested ambiguous selector",
		];
		$source = "{{#layers_hint:$name|Labels}}<gallery mode=\"nolines\">\n" .
			implode( "\n", $rows ) . "\n</gallery>";
		$revision = $this->saveSource( $source );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$legacyOptions = ParserOptions::newFromAnon();
		$legacyOptions->setUseParsoid( false );
		$owner = Title::newFromPageIdentity( $revision->getPage() );
		$legacyOutput = $this->getServiceContainer()->getParserFactory()->create()->parse(
			$source, $owner, $legacyOptions, true, true, $revision->getId() );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-gallery-hidden-row-options-diagnostic.json',
				json_encode( [ 'source' => $source, 'rows' => $rows, 'defaultHtml' => $html, 'nativeHtml' => $native,
					'legacyHtml' => $legacyOutput->getContentHolderText(),
					'legacyConsumed' => $legacyOutput->getExtensionData( 'layers-legacy-gallery-hint-consumed' ),
					'defaultResolved' => $output->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'defaultUnresolved' => $output->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
					'nativeResolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-resolved' ),
					'nativeUnresolved' => $nativeOutput->getExtensionData( 'layers-native-gallery-hint-unresolved' ),
				], JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ $html, $native ] as $markup ) {
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$this->assertSameSize( $rows, $cards );
			$expected = [ 'name:Labels', 'name:Default', null, 'name:Labels', null, 'name:Labels',
				'name:Labels', null ];
			foreach ( $expected as $i => $intent ) {
				$image = $this->element( $cards[$i], '.thumb img' );
				$this->assertSame( $intent, $image->hasAttribute( 'data-layers-intent' ) ?
					$image->getAttribute( 'data-layers-intent' ) : null );
			}
			foreach ( $cards as $card ) {
				$this->assertFalse( $this->element( $card, '.thumb img' )->hasAttribute( 'data-layer-data' ) );
			}
			$this->assertStringNotContainsString( 'Private helper labels', $markup );
			$this->assertStringNotContainsString( 'Private row default', $markup );
		}
	}

	public function testNativeGalleryLiteralHintSelectsExactOwnedRevision(): void {
		$file = $this->upload( $this->filename( 'owned-literal-gallery-hint' ) );
		$name = $file->getName();
		$this->saveSet( $file, 'Labels', 1, 'Private legacy labels' );
		$this->saveSet( $file, 'Default', 1, 'Private legacy default' );
		$gallery = static fn ( array $rows ): string => "<gallery mode=\"nolines\">\n" .
			implode( "\n", $rows ) . "\n</gallery>";
		$before = $gallery( [ "File:$name|Unhinted owned card" ] );
		$first = $gallery( [ "File:$name|Exact owned labels", "File:$name|Explicit owned default|layerset=Default",
			"File:$name|Explicit owned off|layerset=off" ] );
		$second = $gallery( [ "File:$name|Exact changed owned hint" ] );
		$off = $gallery( [ "File:$name|Persistent owned off" ] );
		$source = "$before\n\n{{#layers_hint:$name|Labels}}$first\n\n" .
			"{{#layers_hint:File:$name|Default}}\n$second\n\n{{#layers_hint:$name|off}}$off";
		$base = $this->saveSource( $source );
		$owner = Title::newFromPageIdentity( $base->getPage() );
		$surfaces = [];
		foreach ( [ 'Labels', 'Default' ] as $set ) {
			$surfaces[] = [ 'id' => strtolower( $set ), 'kind' => 'image', 'label' => $set,
				'canvas' => [ 'width' => 1, 'height' => 1, 'backgroundColor' => '#ffffff',
					'backgroundVisible' => true, 'backgroundOpacity' => 1 ],
				'layers' => [ [ 'id' => 'note', 'type' => 'text', 'text' => 'Private owned ' . $set,
					'x' => 0, 'y' => 0 ] ], 'readingOrder' => [ 'note' ],
				'source' => [ 'repository' => 'local', 'fileTitle' => 'File:' . $name,
					'timestamp' => $file->getTimestamp(), 'sha1' => $file->getSha1(), 'page' => 1 ] ];
		}
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$id = $publisher->publish( $owner, $this->actor, $base->getId(),
			json_encode( [ 'schemaVersion' => 1, 'surfaces' => $surfaces ], JSON_THROW_ON_ERROR ),
			'Seed exact owned gallery hint sets' );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionById( $id );
		$this->assertNotNull( $revision );
		MigrationState::markComplete( $this->getDb() );
		$output = new ParserOutput();
		[ $parsoid, $config, $html ] = $this->render( $revision, $output );
		$headers = null;
		$nativeOutput = new ParserOutput();
		$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ], $headers, $nativeOutput );
		$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
		if ( $witnessFile ) {
			file_put_contents( dirname( $witnessFile ) . '/parsoid-owned-gallery-hints-diagnostic.json',
				json_encode( [ 'source' => $source, 'defaultHtml' => $html, 'nativeHtml' => $native ],
					JSON_THROW_ON_ERROR ) );
		}
		foreach ( [ $html, $native ] as $markup ) {
			$this->assertStringNotContainsString(
				'Parser function implementation for pf_layers_hint missing in Parsoid.', $markup );
			$document = DOMUtils::parseHTML( $markup );
			$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-nolines li.gallerybox' );
			$expected = [ null, 'labels', 'default', null, 'default', null ];
			$this->assertSameSize( $expected, $cards );
			foreach ( $cards as $i => $card ) {
				$image = $this->element( $card, '.thumb img' );
				$this->assertSame( $expected[$i] === null ? null : 'v1:' . $revision->getPageId() . ':' . $expected[$i],
					$image->hasAttribute( 'data-layers-binding' ) ?
						$image->getAttribute( 'data-layers-binding' ) : null );
				if ( $expected[$i] !== null ) {
					$this->assertSame( (string)$id, $image->getAttribute( 'data-layers-revision' ) );
				} else {
					$this->assertFalse( $image->hasAttribute( 'data-layers-intent' ) );
					$this->assertFalse( $image->hasAttribute( 'data-layers-creation' ) );
				}
				$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
			}
			$this->assertStringNotContainsString( 'Private owned Labels', $markup );
			$this->assertStringNotContainsString( 'Private owned Default', $markup );
		}
	}

	public function testStaticGalleryCaptionRetainsDynamicExpiry(): void {
		$this->overrideConfigValue( 'MiserMode', false );
		$this->overrideConfigValue( 'ParserCacheExpireTime', 86400 );
		$file = $this->upload( $this->filename( 'gallery-currenttime' ) );
		$set = 'Dynamic gallery caption';
		$this->saveSet( $file, $set, 1, 'Private dynamic gallery note' );
		$template = 'Layers gallery clock ' . wfRandomString( 8 );
		$whole = 'Layers static gallery clock ' . wfRandomString( 8 );
		$captionRevision = $this->editPage( 'Template:' . $template, "'''Time {{CURRENTTIME}}'''" )->getNewRevision();
		$galleryRevision = $this->editPage( 'Template:' . $whole, "<gallery mode=\"nolines\">\nFile:" .
			$file->getName() . '|{{' . $template . '}}|layerset=name:' . $set . "\n</gallery>" )->getNewRevision();
		$revision = $this->saveSource( '{{' . $whole . '}}' );
		$sourceWitness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $sourceWitness );
		$previous = ConvertibleTimestamp::setFakeTime( '20261231123400' );
		try {
			$output = new ParserOutput();
			[ $parsoid, $config, $html ] = $this->render( $revision, $output );
			$headers = null;
			$nativeOutput = new ParserOutput();
			$native = $parsoid->wikitext2html( $config, [ 'nativeTemplateExpansion' => true ],
				$headers, $nativeOutput );
			$diagnostic = [];
			foreach ( [ 'default' => [ $html, $output ], 'native' => [ $native, $nativeOutput ] ]
				as $mode => [ $markup, $metadata ]
			) {
				$document = DOMUtils::parseHTML( $markup );
				$gallery = $this->element( $document, 'ul.mw-gallery-nolines' );
				$this->assertMatchesRegularExpression( '/^Time [0-9]{2}:[0-9]{2}$/D',
					$this->element( $gallery, '.gallerytext b' )->textContent );
				$image = $this->element( $gallery, '.thumb img' );
				$this->assertSame( 'name:' . $set, $image->getAttribute( 'data-layers-intent' ) );
				$this->assertSame( $sourceWitness, $image->getAttribute( 'data-layers-source' ) );
				// A sole named rendition already has a verified native source.
				$this->assertFalse( $image->hasAttribute( 'data-layers-private-source' ) );
				$this->assertSame( '1', $image->getAttribute( 'data-layers-gallery' ) );
				$this->assertStringNotContainsString( 'Private dynamic gallery note', $markup );
				$dependencies = [];
				foreach ( $metadata->getLinkList( ParserOutputLinkTypes::TEMPLATE ) as $entry ) {
					$dependencies[Title::newFromLinkTarget( $entry['link'] )->getPrefixedDBkey()] =
						[ $entry['pageid'] ?? null, $entry['revid'] ?? null ];
				}
				foreach ( [ $captionRevision, $galleryRevision ] as $dependency ) {
					$key = Title::newFromPageIdentity( $dependency->getPage() )->getPrefixedDBkey();
					$this->assertSame( [ $dependency->getPageId(), $dependency->getId() ],
						$dependencies[$key] ?? null );
				}
				$diagnostic[$mode] = [ 'cacheExpiry' => $metadata->getCacheExpiry(),
					'dependencies' => $dependencies,
					'privateSource' => $image->hasAttribute( 'data-layers-private-source' ),
					'intent' => $image->getAttribute( 'data-layers-intent' ), 'sourceWitness' => $sourceWitness ];
				$witnessFile = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
				if ( $witnessFile ) {
					file_put_contents( dirname( $witnessFile ) . '/parsoid-dynamic-gallery-diagnostic.json',
						json_encode( $diagnostic, JSON_THROW_ON_ERROR ) );
				}
				$this->assertGreaterThan( 0, $metadata->getCacheExpiry(), $mode );
				$this->assertLessThanOrEqual( 3600, $metadata->getCacheExpiry(), $mode );
			}
		} finally {
			ConvertibleTimestamp::setFakeTime( $previous ?? false );
		}
	}

	/** @dataProvider provideSerializers */
	public function testComplexArchivedGalleryCaptionKeepsExactSource( bool $selective ): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'PDF Handler' ) ) {
			$this->markTestSkipped( 'A native PDF archive preview requires PDF Handler.' );
		}
		$name = 'Layers-native-complex-gallery-pdf-' . wfRandomString( 8 ) . '.pdf';
		$original = $this->upload( $name, 'test-multipage.pdf' );
		$id = $this->saveSet( $original, 'Private archived gallery selection', 1, 'Private gallery PDF note', 2 );
		$hash = $original->getSha1();
		$template = 'Layers archive gallery caption ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template, "'''{{{label}}}'''" );
		$current = $this->upload( $name, 'test-multipage-replacement.pdf', '20260907120000' );
		$this->assertFixtureReplacement( $name, '20260907120000' );
		$this->assertSame( 1, $current->pageCount() );
		$this->assertNotSame( $hash, $current->getSha1() );
		$source = "Native PDF gallery.\n\n<gallery mode=\"packed\">\n" .
			"File:$name|page=2|{{" . $template . '|label=Plain archived page}}|layerset=off' . "\n" .
			"File:$name|page=2|{{" . $template . '|label=Retained archived page}}|layerset=id:' .
			$id . "|noedit\n</gallery>";
		$revision = $this->saveSource( $source );
		$later = $this->saveSource( str_replace( 'Retained archived page', 'Later gallery caption', $source ),
			Title::newFromPageIdentity( $revision->getPage() ) );
		$this->assertNotSame( $revision->getId(), $later->getId() );
		[ $parsoid, $config, $html ] = $this->render( $revision );
		$document = DOMUtils::parseHTML( $html );
		$this->assertStringNotContainsString( 'Later gallery caption', $html );
		$cards = DOMCompat::querySelectorAll( $document, 'ul.mw-gallery-packed li.gallerybox' );
		$this->assertCount( 2, $cards );
		foreach ( [ 'Plain archived page', 'Retained archived page' ] as $index => $label ) {
			$this->assertSame( $label, $this->element( $cards[$index], '.gallerytext b' )->textContent );
		}
		$plain = $this->element( $cards[0], '.thumb .mw-file-element' );
		$archived = $this->element( $cards[1], '.thumb .mw-file-element' );
		$this->assertFalse( $plain->hasAttribute( 'data-layers-pdf-preview' ) );
		$this->assertSame( '1', $archived->getAttribute( 'data-layers-pdf-preview' ) );
		$this->assertSame( '1', $archived->getAttribute( 'data-layers-private-source' ) );
		$this->assertSame( '1', $archived->getAttribute( 'data-layers-noedit' ) );
		$this->assertSame( (string)$id, $archived->getAttribute( 'data-layer-setid' ) );
		$this->assertSame( '2', $archived->getAttribute( 'data-page' ) );
		$this->assertSame( $plain->localName, $archived->localName );
		$this->assertSame( $plain->getAttribute( 'resource' ), $archived->getAttribute( 'resource' ) );
		$this->assertStringNotContainsString( $hash, $html );
		$this->assertStringNotContainsString( 'Private gallery PDF note', $html );
		$archive = $this->doApiRequest( [ 'action' => 'layersinfo', 'filename' => $name,
			'layersetid' => $id, 'archivepreview' => true ], null, false, $this->actor )[0]['layersinfo'];
		$this->assertTrue( $archive['sourceArchived'] );
		$this->assertSame( 2, $archive['page'] );
		$this->assertSame( 2, $archive['pageCount'] );
		$this->assertSame( $hash, $archive['sourceSha1'] );
		$this->assertSame( 'Private gallery PDF note', $archive['layerset']['data']['layers'][0]['text'] );
		$edited = $this->editHtml( $html, function ( Document $document ): void {
			$this->element( $document, 'p' )->textContent = 'Updated PDF gallery.';
		} );
		$baseline = $selective ? new SelectiveUpdateData( $source, $html ) : null;
		$updated = trim( $parsoid->html2wikitext( $config, $edited, [], $baseline ) );
		$this->assertSame( str_replace( 'Native PDF gallery.', 'Updated PDF gallery.', $source ), $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testChangingTheFileDoesNotTransferItsSelector( bool $selective ): void {
		$old = $this->filename( 'marked' );
		$new = $this->filename( 'unmarked' );
		$file = $this->upload( $old );
		$this->saveSet( $file, 'Original file only', 1, 'Synthetic original file layer' );
		$this->upload( $new );
		$revision = $this->saveSource(
			"[[File:$old|thumb|125px|layerset=name:Original file only|layerslink=viewer|Marked caption]]"
		);
		$donor = $this->saveSource( "[[File:$new|thumb|125px|Unmarked caption]]" );
		[ , , $donorHtml ] = $this->render( $donor );
		$donorFigure = $this->element( DOMUtils::parseHTML( $donorHtml ), 'figure' );
		$unmarkedImage = DOMCompat::querySelector( $donorFigure, 'img' );
		$this->assertInstanceOf( Element::class, $unmarkedImage, ContentUtils::toXML( $donorFigure ) );
		$this->assertStringContainsString( $new, $unmarkedImage->getAttribute( 'resource' ) );
		$unmarkedHref = $this->element( $donorFigure, 'a' )->getAttribute( 'href' );
		$updated = $this->serializeEdit(
			$revision,
			$selective,
			function ( Document $document ) use ( $old, $unmarkedImage, $unmarkedHref ): void {
				$figure = $this->element( $document, 'figure' );
				$markedImage = DOMCompat::querySelector( $figure, 'img' );
				$this->assertInstanceOf( Element::class, $markedImage, ContentUtils::toXML( $figure ) );
				$this->assertStringContainsString( $old, $markedImage->getAttribute( 'resource' ) );
				$this->assertSame( 'name:Original file only', $markedImage->getAttribute( 'data-layers-intent' ) );
				foreach ( [ 'resource', 'src', 'width', 'height' ] as $attribute ) {
					$markedImage->setAttribute( $attribute, $unmarkedImage->getAttribute( $attribute ) );
				}
				$this->element( $figure, 'a' )->setAttribute( 'href', $unmarkedHref );
				$this->element( $figure, 'figcaption' )->textContent = 'Replacement caption';
			}
		);
		$this->fileOccurrence( $new, 'Replacement caption', $updated );
		$this->assertStringNotContainsString( $old, $updated );
		$this->assertStringNotContainsString( 'layerset=', $updated );
		$this->assertStringNotContainsString( 'layerslink=', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testSourceRemovalIsNotUndoneByLaterNativeEditing( bool $selective ): void {
		$name = $this->filename( 'removed' );
		$this->upload( $name );
		$previous = $this->saveSource( "[[File:$name|thumb|layerset=name:Removed selection|Before source edit]]" );
		$title = Title::newFromPageIdentity( $previous->getPage() );
		$current = $this->saveSource( "[[File:$name|thumb|After source edit]]", $title );
		$this->assertNotSame( $previous->getId(), $current->getId() );
		$updated = $this->serializeEdit( $current, $selective, function ( Document $document ): void {
			$this->element( $document, 'figcaption' )->textContent = 'After native edit';
		} );
		$this->fileOccurrence( $name, 'After native edit', $updated );
		$this->assertStringNotContainsString( 'layerset=', $updated );
		$this->assertStringNotContainsString( 'Removed selection', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testNativeTemplateParameterEditKeepsTheTransclusion( bool $selective ): void {
		$name = $this->filename( 'template' );
		$this->upload( $name );
		$template = 'Layers native editor ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template,
			'[[File:{{{file}}}|thumb|layerset={{{set}}}|{{{caption}}}]]' );
		$revision = $this->saveSource( '{{' . $template . '|file=' . $name .
			'|set=name:Template selection|caption=Original template caption}}' );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$transclusion = $this->element( $document, '[typeof~="mw:Transclusion"]' );
			$data = json_decode( $transclusion->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$this->assertSame( 'Original template caption', $data['parts'][0]['template']['params']['caption']['wt'] );
			$data['parts'][0]['template']['params']['caption']['wt'] = 'Edited template caption';
			$transclusion->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
		} );
		$this->assertStringContainsString( '{{' . $template, $updated );
		$this->assertMatchesRegularExpression( '/\|\s*set\s*=\s*name:Template selection\b/', $updated );
		$this->assertMatchesRegularExpression( '/\|\s*caption\s*=\s*Edited template caption\b/', $updated );
		$this->assertStringNotContainsString( '[[File:', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testFinalGeneratedCaptionRetainsItsTemplateAndLiteralSelector( bool $selective ): void {
		$file = $this->upload( $this->filename( 'generated-final-caption' ) );
		$this->saveSet( $file, 'Caption selection', 1, 'Private generated caption layer witness' );
		$name = $file->getName();
		$template = 'Layers native final caption ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template, 'Native {{{text}}}' );
		$captionSource = '{{' . $template . '|text=Original generated caption}}';
		$embed = "[[File:$name|thumb|125px|alt=Native alternative|link=Native target|" .
			"layerset=name:Caption selection|$captionSource]]";
		$source = "Adjacent paragraph.\n\n$embed";
		$revision = $this->saveSource( $source );
		[ $parsoid, $config, $html ] = $this->render( $revision );
		$this->assertStringNotContainsString( 'Private generated caption layer witness', $html );
		$document = DOMUtils::parseHTML( $html );
		$image = $this->element( $document, 'figure img' );
		$this->assertSame( 'name:Caption selection', $image->getAttribute( 'data-layers-intent' ) );
		$this->assertSame( 'Native alternative', $image->getAttribute( 'alt' ) );
		$this->assertStringContainsString( 'Native_target', $image->parentNode->getAttribute( 'href' ) );
		$this->assertSame( 'Native Original generated caption',
			$this->element( $document, 'figcaption' )->textContent );
		$baseline = $selective ? new SelectiveUpdateData( $source, $html ) : null;
		$this->assertSame( $source, trim( $parsoid->html2wikitext( $config, $html, [], $baseline ) ) );
		// A previously opened editing document can carry the older visible-only fingerprint.
		$older = $this->editHtml( $html, function ( Document $document ): void {
			$figure = $this->element( $document, 'figure' );
			$data = json_decode( $figure->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$data['layersMediaOptions'][2] = str_repeat( '0', 64 );
			$figure->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
		} );
		$olderSource = $parsoid->html2wikitext( $config, $older, [], $baseline );
		$this->assertStringContainsString( $captionSource, $olderSource );
		$this->assertSame( 1, substr_count( $olderSource, '|layerset=name:Caption selection' ) );
		$this->assertNoReaderMarkup( $olderSource );

		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$image = $this->element( $document, 'figure img' );
			$image->setAttribute( 'width', '187' );
			$image->setAttribute( 'height', '187' );
			$image->setAttribute( 'alt', 'Revised alternative' );
		} );
		$this->assertMatchesRegularExpression( '/\\|187(?:x187)?px(?=[|\\]])/', $updated );
		$this->assertStringContainsString( '|alt=Revised alternative', $updated );
		$this->assertStringContainsString( $captionSource, $updated );
		$this->assertSame( 1, substr_count( $updated, '|layerset=name:Caption selection' ) );
		$this->assertNoReaderMarkup( $updated );

		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$transclusion = $this->element( $document, 'figcaption [typeof~="mw:Transclusion"]' );
			$data = json_decode( $transclusion->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$this->assertSame( 'Original generated caption', $data['parts'][0]['template']['params']['text']['wt'] );
			$data['parts'][0]['template']['params']['text']['wt'] = 'Edited generated caption';
			$transclusion->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
		} );
		$this->assertStringContainsString( '{{' . $template . '|text=Edited generated caption}}', $updated );
		$this->assertSame( 1, substr_count( $updated, '|layerset=name:Caption selection' ) );
		$this->assertStringNotContainsString( 'Original generated caption', $updated );
		$this->assertNoReaderMarkup( $updated );
	}

	/** @dataProvider provideSerializers */
	public function testRepeatedDirectDisplacedCaptionsKeepExactOccurrenceAndUpload( bool $selective ): void {
		$name = $this->filename( 'displaced-repeats' );
		$file = $this->upload( $name );
		$nested = $this->upload( $this->filename( 'displaced-nested' ) );
		$set = 'Repeated review';
		$this->saveSet( $file, $set, 1, 'Private old repeat witness' );
		$template = 'Layers repeated caption ' . wfRandomString( 8 );
		$this->editPage( 'Project:Native caption target', 'Synthetic native caption link target' );
		$this->editPage( 'Template:' . $template, "'''{{{label}}}''' [[Project:Native caption target|instruction]]" );
		$unsafe = 'Layers unsafe caption ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $unsafe, '[[File:' . $nested->getName() . '|20px]]' );
		$captions = [
			[ 'First authored caption', false ],
			[ 'Second authored caption', false ],
			[ 'First authored caption', false ],
			[ 'First read only caption', true ],
			[ 'Second read only caption', true ],
		];
		$embeds = [];
		foreach ( $captions as [ $label, $readOnly ] ) {
			$embeds[] = "[[File:$name|thumb|{{" . $template . '|label=' . $label . '}}|layerset=name:' .
				$set . ( $readOnly ? '|noedit' : '' ) . ']]';
		}
		$embeds[] = "[[File:$name|thumb|{{" . $unsafe . '}}|layerset=name:' . $set . ']]';
		$source = "Préface π.\n\n" . implode( "\n\n", $embeds );
		$revision = $this->saveSource( $source );
		$witness = LegacyRowSelection::sourceWitness( $file );
		$this->assertNotNull( $witness );
		[ , , $html ] = $this->render( $revision );
		$this->assertRepeatedDisplacedCaptionMedia( DOMUtils::parseHTML( $html ), $captions, $set, $witness );
		$this->assertStringNotContainsString( 'Private old repeat witness', $html );

		// The saved root still proves its own captions after a reupload, but its former public witness
		// cannot authorize the old named layer set against the new native image.
		$replacement = $this->upload( $name, 'test-image-replacement.png', '20260907120000' );
		$this->assertFixtureReplacement( $name, '20260907120000' );
		$newWitness = LegacyRowSelection::sourceWitness( $replacement );
		$this->assertNotNull( $newWitness );
		$this->assertNotSame( $witness, $newWitness );
		$this->saveSet( $replacement, $set, 1, 'Private current repeat witness' );
		$read = fn ( $sourceWitness ) => $this->doApiRequest( [
			'action' => 'layersinfo', 'filename' => $name, 'page' => 1, 'setname' => $set,
			'sourcewitness' => $sourceWitness, 'exactsource' => true
		], null, false, $this->actor )[0]['layersinfo'];
		try {
			$read( $witness );
			$this->fail( 'A stale exact source witness returned a named layer set after reupload.' );
		} catch ( \MediaWiki\Api\ApiUsageException $error ) {
			$this->assertTrue( self::apiExceptionHasCode( $error, 'setnotfound' ) );
		}
		$currentRead = $read( $newWitness );
		$this->assertSame( 'Private current repeat witness', $currentRead['layerset']['data']['layers'][0]['text'] );

		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ) use (
			$captions, $set, $newWitness, $witness, $revision, $source, $name, $currentRead
		): void {
			$this->assertRepeatedDisplacedCaptionMedia( $document, $captions, $set, $newWitness );
			$html = ContentUtils::toXML( $document );
			$this->assertStringNotContainsString( $witness, $html );
			$fixture = getenv( 'LAYERS_ISOLATED_FIXTURE_WITNESS' );
			if ( $fixture ) {
				file_put_contents( dirname( $fixture ) . '/parsoid-ambiguous-caption-browser.json', json_encode( [
					'owner' => Title::newFromPageIdentity( $revision->getPage() )->getPrefixedDBkey(),
					'pageId' => $revision->getPageId(), 'revisionId' => $revision->getId(),
					'source' => $source, 'html' => $html, 'captions' => array_map(
						static fn ( array $caption ): array => [ 'label' => $caption[0], 'readOnly' => $caption[1] ],
						$captions ),
					'asset' => 'test-image-replacement.png', 'fileName' => $name, 'witness' => $newWitness,
					'legacyRead' => [ 'layersinfo' => $currentRead ]
				], JSON_THROW_ON_ERROR ) );
			}
			$this->element( $document, 'p' )->textContent = 'Updated adjacent prose.';
		} );
		$this->assertSame( "Updated adjacent prose.\n\n" . implode( "\n\n", $embeds ), trim( $updated ) );
		$this->assertNoReaderMarkup( $updated );

		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ): void {
			$first = $this->element( $document, 'figure figcaption [typeof~="mw:Transclusion"]' );
			$data = json_decode( $first->getAttribute( 'data-mw' ), true, 64, JSON_THROW_ON_ERROR );
			$this->assertSame( 'First authored caption', $data['parts'][0]['template']['params']['label']['wt'] );
			$data['parts'][0]['template']['params']['label']['wt'] = 'Edited first authored caption';
			$first->setAttribute( 'data-mw', json_encode( $data, JSON_THROW_ON_ERROR ) );
		} );
		$this->assertSame( 1, substr_count( $updated, '{{' . $template . '|label=Edited first authored caption}}' ) );
		$this->assertSame( 1, substr_count( $updated, '{{' . $template . '|label=First authored caption}}' ) );
		$this->assertSame( count( $embeds ), substr_count( $updated, '|layerset=name:' . $set ) );
		foreach ( array_slice( $embeds, 1 ) as $unchanged ) {
			$this->assertStringContainsString( $unchanged, $updated );
		}
		$this->assertNoReaderMarkup( $updated );
		$this->assertSame( $source, $this->getServiceContainer()->getRevisionLookup()->getRevisionById(
			$revision->getId() )->getContent( SlotRecord::MAIN )->getText() );
	}

	private function assertRepeatedDisplacedCaptionMedia( Document $document, array $captions, string $set,
		string $witness
	): void {
		$figures = DOMCompat::querySelectorAll( $document, 'figure' );
		$this->assertCount( count( $captions ) + 1, $figures );
		foreach ( $captions as $index => [ $label, $readOnly ] ) {
			$figure = $figures[$index];
			$caption = $this->element( $figure, 'figcaption' );
			$this->assertSame( "$label instruction", trim( $caption->textContent ) );
			$this->assertSame( $label, $this->element( $caption, 'b' )->textContent );
			$this->assertSame( './Project:Native_caption_target',
				$this->element( $caption, 'a' )->getAttribute( 'href' ) );
			$transclusion = $this->element( $caption, '[typeof~="mw:Transclusion"]' );
			$data = json_decode( $transclusion->getAttribute( 'data-mw' ), true, 64, JSON_THROW_ON_ERROR );
			$this->assertSame( $label, $data['parts'][0]['template']['params']['label']['wt'] );
			$image = $this->element( $figure, 'img' );
			$this->assertSame( 'name:' . $set, $image->getAttribute( 'data-layers-intent' ) );
			$this->assertSame( $witness, $image->getAttribute( 'data-layers-source' ) );
			$this->assertSame( '1', $image->getAttribute( 'data-layers-private-source' ) );
			$this->assertSame( $readOnly, $image->hasAttribute( 'data-layers-noedit' ) );
			$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
		}
		// A nested native media expansion cannot be proved by the inline caption recovery.
		$unproved = $this->element( $figures[count( $captions )], 'img' );
		$this->assertFalse( $unproved->hasAttribute( 'data-layers-intent' ) );
		$this->assertFalse( $unproved->hasAttribute( 'data-layers-private-source' ) );
	}

	/** @dataProvider provideSerializers */
	public function testAdjacentNativeEditPreservesGeneratedMediaWikitext( bool $selective ): void {
		$name = $this->filename( 'generated' );
		$file = $this->upload( $name );
		$template = 'Layers native generated ' . wfRandomString( 8 );
		$this->editPage( 'Template:' . $template, '{{{text}}}' );
		$generatedOption = '{{' . $template . '|text=layerset=name:Generated option}}';
		$generatedCaption = '{{' . $template . '|text=Native generated caption}}';
		$ordinary = "[[File:$name|thumb|$generatedCaption|layerset=name:Displaced option]]";
		$gallery = "<gallery mode=packed>
File:$name|$generatedOption|Visible native gallery caption
</gallery>";
		$embed = "$ordinary

$gallery";
		$revision = $this->saveSource( "Original adjacent paragraph.

$embed" );
		$updated = $this->serializeEdit( $revision, $selective, function ( Document $document ) use ( $file ): void {
			$figure = $this->element( $document, 'figure' );
			$this->assertSame( 'Native generated caption', $this->element( $figure, 'figcaption' )->textContent );
			$transclusion = $this->element( $figure, 'figcaption [typeof~="mw:Transclusion"]' );
			$data = json_decode( $transclusion->getAttribute( 'data-mw' ), true, 512, JSON_THROW_ON_ERROR );
			$this->assertSame( 'Native generated caption', $data['parts'][0]['template']['params']['text']['wt'] );
			$image = $this->element( $figure, 'img' );
			$this->assertSame( 'name:Displaced option', $image->getAttribute( 'data-layers-intent' ) );
			$this->assertSame( LegacyRowSelection::sourceWitness( $file ),
				$image->getAttribute( 'data-layers-source' ) );
			$this->assertFalse( $image->hasAttribute( 'data-layer-data' ) );
			$gallery = $this->element( $document, 'ul.gallery' );
			$galleryCaption = trim( $this->element( $gallery, '.gallerytext' )->textContent );
			$this->assertSame( 'Visible native gallery caption', $galleryCaption );
			$this->assertFalse( $this->element( $gallery, 'img' )->hasAttribute( 'data-layer-data' ) );
			$this->element( $document, 'p' )->textContent = 'Edited adjacent paragraph.';
		} );
		// Native Gallery serialization quotes the mode while retaining the authored media lines.
		$expected = str_replace( '<gallery mode=packed>', '<gallery mode="packed">', $embed );
		$this->assertSame( "Edited adjacent paragraph.

$expected", trim( $updated ) );
		$this->assertNoReaderMarkup( $updated );
	}

	public function testVisualEditorSerializeKeepsOptionsAfterCaptionEdit(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'VisualEditor' ) ) {
			$this->markTestSkipped( 'VisualEditor is needed for this native endpoint check.' );
		}
		$name = $this->filename( 'visualeditor' );
		$this->upload( $name );
		$revision = $this->saveSource( "[[File:$name|thumb|layerset=on|Original VisualEditor caption]]" );
		[ , , $original ] = $this->render( $revision );
		$edited = $this->editHtml( $original, function ( Document $document ): void {
			$this->element( $document, 'figcaption' )->textContent = 'VisualEditor revised caption';
		} );
		$title = Title::newFromPageIdentity( $revision->getPage() );
		$result = $this->doApiRequestWithToken( [ 'action' => 'visualeditoredit', 'paction' => 'serialize',
			'page' => $title->getPrefixedText(), 'oldid' => $revision->getId(), 'html' => $edited
		], null, $this->actor )[0]['visualeditoredit'];
		$this->assertSame( 'success', $result['result'] );
		$occurrence = $this->fileOccurrence( $name, 'VisualEditor revised caption', $result['content'] );
		$this->assertStringContainsString( '|layerset=on', $occurrence );
		$this->assertNoReaderMarkup( $result['content'] );
	}

	public function testVisualEditorSavesExactNewTextAndRetainsThePriorRevisionAndLayersSlot(): void {
		if ( !ExtensionRegistry::getInstance()->isLoaded( 'VisualEditor' ) ) {
			$this->markTestSkipped( 'VisualEditor is needed for this native save check.' );
		}
		$name = $this->filename( 'visualeditor-save' );
		$this->upload( $name );
		$page = $this->getExistingTestPage( 'Native media save ' . wfRandomString( 8 ) );
		$title = $page->getTitle();
		$source = "[[File:$name|thumb|layerset=on|Original saved caption]]";
		$publisher = TestingAccessWrapper::newFromObject( $this->pilot )->publisher;
		$baseId = $publisher->publish( $title, $this->actor, $page->getLatest(),
			file_get_contents( __DIR__ . '/../../fixtures/revisions/slide-document-v1.json' ),
			'Synthetic VisualEditor base', new WikitextContent( $source ), $page->getId()
		);
		$lookup = $this->getServiceContainer()->getRevisionLookup();
		$base = $lookup->getRevisionById( $baseId );
		$this->assertNotNull( $base );
		$slot = $base->getSlot( PageRevisionWriter::SLOT );

		$session = $this->doApiRequest( [ 'action' => 'visualeditor', 'paction' => 'parse',
			'page' => $title->getPrefixedText() ], null, false, $this->actor )[0]['visualeditor'];
		$this->assertSame( 'success', $session['result'] );
		$this->assertSame( $baseId, $session['oldid'] );
		$this->assertNotEmpty( $session['etag'] );
		$html = $this->editHtml( $session['content'], function ( Document $document ): void {
			$this->element( $document, 'figcaption' )->textContent = 'Revised saved caption';
		} );
		$params = [ 'action' => 'visualeditoredit', 'page' => $title->getPrefixedText(), 'oldid' => $baseId,
			'etag' => $session['etag'], 'basetimestamp' => $session['basetimestamp'],
			'starttimestamp' => $session['starttimestamp'], 'html' => $html
		];
		$serialized = $this->doApiRequestWithToken(
			$params + [ 'paction' => 'serialize' ], null, $this->actor
		)[0]['visualeditoredit'];
		$this->assertSame( 'success', $serialized['result'] );
		$text = $serialized['content'];
		$occurrence = $this->fileOccurrence( $name, 'Revised saved caption', $text );
		$this->assertStringContainsString( '|layerset=on', $occurrence );
		$this->assertStringNotContainsString( 'Original saved caption', $text );
		$this->assertNoReaderMarkup( $text );

		$diff = $this->doApiRequestWithToken(
			$params + [ 'paction' => 'diff' ], null, $this->actor
		)[0]['visualeditoredit'];
		$this->assertSame( 'success', $diff['result'] );
		$this->assertStringContainsString( 'Original', $diff['diff'] );
		$this->assertStringContainsString( 'Revised', $diff['diff'] );

		$prepared = $this->doApiRequestWithToken(
			$params + [ 'paction' => 'serializeforcache' ], null, $this->actor
		)[0]['visualeditoredit'];
		$this->assertSame( 'success', $prepared['result'] );
		$this->assertSame( md5( $text ), $prepared['cachekey'] );
		unset( $params['html'] );
		$result = $this->doApiRequestWithToken( $params + [ 'paction' => 'save',
			'cachekey' => $prepared['cachekey'],
			'md5' => md5( $text ), 'summary' => 'Native caption edit', 'nocontent' => true
		], null, $this->actor )[0]['visualeditoredit'];
		$this->assertSame( 'success', $result['result'], json_encode( $result, JSON_THROW_ON_ERROR ) );
		$saved = $lookup->getRevisionByTitle( $title, 0, IDBAccessObject::READ_LATEST );
		$this->assertNotNull( $saved );
		$this->assertNotSame( $baseId, $saved->getId() );
		$this->assertSame( $baseId, $saved->getParentId() );
		$this->assertSame( $text, $saved->getContent( SlotRecord::MAIN )->getText() );
		$this->assertSame( $slot->getSha1(), $saved->getSlot( PageRevisionWriter::SLOT )->getSha1() );
		$this->assertSame( $baseId, $saved->getSlot( PageRevisionWriter::SLOT )->getOrigin() );
		$this->assertSame( $source, $lookup->getRevisionById( $baseId )->getContent( SlotRecord::MAIN )->getText() );
	}

	private function filename( string $role ): string {
		return 'Layers-native-edit-' . $role . '-' . wfRandomString( 8 ) . '.png';
	}

	private function saveSource( string $text, ?Title $title = null ): RevisionRecord {
		$title ??= $this->getExistingTestPage( 'Native media editing ' . wfRandomString( 8 ) )->getTitle();
		$revision = $this->editPage( $title, $text, 'Synthetic native editor fixture', NS_MAIN, $this->actor )
			->getNewRevision();
		$this->assertNotNull( $revision );
		return $revision;
	}

	/** @return array{Parsoid,PageConfig,string} */
	private function render( RevisionRecord $revision, ?ParserOutput $output = null ): array {
		$services = $this->getServiceContainer();
		$options = ParserOptions::newFromAnon();
		$options->setUseParsoid();
		$config = $services->getParsoidPageConfigFactory()->createFromParserOptions(
			$options, $revision->getPage(), $revision
		);
		$parsoid = new Parsoid( $services->getParsoidSiteConfig(), $services->getParsoidDataAccess() );
		$headers = null;
		$html = $parsoid->wikitext2html( $config, [], $headers, $output ?? new ParserOutput() );
		$this->assertIsString( $html );
		return [ $parsoid, $config, $html ];
	}

	private function serializeEdit( RevisionRecord $revision, bool $selective, callable $edit ): string {
		[ $parsoid, $config, $original ] = $this->render( $revision );
		$edited = $this->editHtml( $original, $edit );
		$source = $revision->getContent( SlotRecord::MAIN )->getText();
		$baseline = $selective ? new SelectiveUpdateData( $source, $original ) : null;
		$updated = $parsoid->html2wikitext( $config, $edited, [], $baseline );
		$this->assertNotSame( trim( $source ), trim( $updated ) );
		return $updated;
	}

	private function editHtml( string $original, callable $edit ): string {
		$document = DOMUtils::parseHTML( $original );
		$edit( $document );
		return ContentUtils::toXML( $document );
	}

	private function element( Node $parent, string $selector ): Element {
		$element = DOMCompat::querySelector( $parent, $selector );
		$this->assertInstanceOf( Element::class, $element, $selector );
		return $element;
	}

	private function fileOccurrence( string $name, string $caption, string $wikitext ): string {
		$pattern = '/\[\[File:' . preg_quote( $name, '/' ) . '\|[^\n]*' .
			preg_quote( $caption, '/' ) . '[^\n]*\]\]/';
		$this->assertSame( 1, preg_match( $pattern, $wikitext, $matches ), $wikitext );
		return $matches[0];
	}

	private function galleryOccurrence( string $name, string $wikitext ): string {
		$pattern = '/^(?:File:)?' . preg_quote( $name, '/' ) . '\|[^\n]+$/m';
		$this->assertSame( 1, preg_match( $pattern, $wikitext, $matches ), $wikitext );
		return $matches[0];
	}

	private function assertNoReaderMarkup( string $wikitext ): void {
		$this->assertStringNotContainsString( 'data-layers-', $wikitext );
		$this->assertStringNotContainsString( 'mw:Placeholder', $wikitext );
	}
}
