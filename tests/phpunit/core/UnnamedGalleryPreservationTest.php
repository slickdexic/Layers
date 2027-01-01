<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use DOMDocument;
use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Hooks\WikitextHooks;
use MediaWiki\Extension\Layers\Migration\MigrationState;
use MediaWiki\FileRepo\File\LocalFile;
use MediaWiki\Parser\Parser;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Parser\ParserOutput;
use MediaWiki\Title\Title;

require_once __DIR__ . '/LegacyMigrationFixtures.php';
require_once __DIR__ . '/IsolatedLocalRepoFixture.php';
require_once __DIR__ . '/DeferredLegacyEmbedFixture.php';

/**
 * @covers \MediaWiki\Extension\Layers\Hooks\WikitextHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundSlideHooks
 * @covers \MediaWiki\Extension\Layers\Hooks\BoundFileHooks
 * @group Database
 * @group API
 */
class UnnamedGalleryPreservationTest extends \MediaWiki\Tests\Api\ApiTestCase {
	use LegacyMigrationFixtures;
	use IsolatedLocalRepoFixture;
	use DeferredLegacyEmbedFixture;

	protected function setUp(): void {
		parent::setUp();
		$this->assertStringContainsString( 'unittest', $this->getDb()->getDomainID() );
		$this->setUpIsolatedLocalRepoFixture();
		$this->setUpMigration();
		MigrationState::clear( $this->getDb() );
	}

	protected function tearDown(): void {
		MigrationState::clear( $this->getDb() );
		WikitextHooks::resetPageLayersFlag();
		parent::tearDown();
	}

	/** @param array $sets @param bool $pdf @return LocalFile */
	private function seedFile( array $sets, bool $pdf = false ): LocalFile {
		$file = $this->upload( 'J115C_' . wfRandomString( 10 ) . ( $pdf ? '.pdf' : '.png' ),
			$pdf ? 'test-multipage.pdf' : 'test-image.png' );
		foreach ( $sets as $name => $pages ) {
			foreach ( $pages as $page ) {
				$this->saveSet( $file, $name, 1, "J115C-Payload-$name-page-$page", $page );
			}
		}
		if ( $sets ) {
			$migration = $this->pilot->newFilePageMigration();
			$migration->commit( $migration->plan( $file->getName(), $this->actor ), $this->actor );
		}
		return $file;
	}

	/** @param string $text @param array $references @return array */
	private function owner( string $text, array $references ): array {
		$title = $this->getNonexistingTestPage()->getTitle();
		// Seed only the intended sets, then save the gallery on that owner. Migration
		// now discovers every expanded use, even if the search property omits it.
		$embeds = [];
		$expected = [];
		foreach ( $references as $reference ) {
			[ , $file, $set ] = $reference;
			$embeds[] = "[[File:$file|layerset=$set]]";
			foreach ( $reference[3] ?? [ 1 ] as $page ) {
				$expected[] = [ 'File:' . $file, $set, $page ];
			}
		}
		if ( $embeds ) {
			$this->assertStatusGood( $this->editPage( $title, implode( "\n", $embeds ), '', NS_MAIN, $this->actor ) );
			$migration = $this->pilot->newPageCopyMigration();
			$migration->commit( $migration->plan( $title->getArticleID(), $this->actor ), $this->actor );
		}
		$this->assertStatusGood( $this->editPage( $title, $text, '', NS_MAIN, $this->actor ) );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $title );
		$this->assertSame( $text, $revision->getContent( 'main' )->getText() );
		$surfaces = $revision->hasSlot( 'layers' ) ? $this->surfaces( $revision ) : [];
		$actual = array_map( static fn ( $surface ) => [
			$surface['source']['fileTitle'], $surface['label'], $surface['source']['page']
		], $surfaces );
		sort( $expected );
		sort( $actual );
		$this->assertSame( $expected, $actual );
		return [ 'title' => $title, 'revision' => $revision->getId(), 'text' => $text, 'surfaces' => $surfaces ];
	}

	/** @return string */
	private function witness(): string {
		$tables = [];
		foreach ( [ 'page', 'revision', 'slots', 'content', 'text', 'image', 'oldimage' ] as $table ) {
			$rows = [];
			foreach ( $this->getDb()->newSelectQueryBuilder()->select( '*' )->from( $table )
				->caller( __METHOD__ )->fetchResultSet() as $row ) {
				$values = (array)$row;
				ksort( $values );
				$rows[] = serialize( $values );
			}
			sort( $rows, SORT_STRING );
			$tables[$table] = $rows;
		}
		return serialize( $tables );
	}

	/** @param string $before */
	private function unchanged( string $before ): void {
		$after = $this->witness();
		$this->assertSame( $before, $after );
		$output = getenv( 'LAYERS_CREATION_WITNESSES' );
		if ( $output ) {
			file_put_contents( $output, json_encode( [ 'case' => $this->getName(),
				'before' => base64_encode( $before ), 'after' => base64_encode( $after ) ] ) . "\n",
				FILE_APPEND | LOCK_EX );
		}
	}

	/** @param array $owner @param string|null $text @param bool $migrated @return ParserOutput */
	private function parseOwner( array $owner, ?string $text = null, bool $migrated = true ): ParserOutput {
		$before = $this->witness();
		$context = RequestContext::getMain();
		$previousTitle = $context->getTitle();
		$context->setTitle( $owner['title'] );
		try {
			$options = ParserOptions::newFromAnon();
			$options->setOption( MigrationState::PARSER_OPTION, $migrated );
			$output = $this->getServiceContainer()->getParserFactory()->create()->parse(
				$text ?? $owner['text'], $owner['title'], $options, true, true, $owner['revision'] );
			if ( $migrated ) {
				$cache = json_encode( $output->toJsonArray() );
				foreach ( [ 'J115C-Payload-', 'data-layer-data', 'layers-m2-', 'UNIQ-' ] as $private ) {
					$this->assertStringNotContainsString( $private, $output->getContentHolderText() );
					$this->assertStringNotContainsString( $private, $cache );
				}
			}
			return $output;
		} finally {
			$context->setTitle( $previousTitle );
			$this->unchanged( $before );
		}
	}

	/** @param ParserOutput $output @return array */
	private function images( ParserOutput $output ): array {
		$document = new DOMDocument();
		$document->loadHTML( $output->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$images = [];
		foreach ( $document->getElementsByTagName( 'img' ) as $image ) {
			$images[] = [ 'binding' => $image->getAttribute( 'data-layers-binding' ),
				'src' => $image->getAttribute( 'src' ), 'alt' => $image->getAttribute( 'alt' ),
				'width' => $image->getAttribute( 'width' ), 'height' => $image->getAttribute( 'height' ),
				'link' => $image->parentNode->nodeName === 'a' ?
					$image->parentNode->getAttribute( 'href' ) : '' ];
		}
		return $images;
	}

	/** @return array */
	private function legacyImageAttributes( ParserOutput $output ): array {
		$document = new DOMDocument();
		$document->loadHTML( $output->getContentHolderText(), LIBXML_NOERROR | LIBXML_NOWARNING );
		$images = [];
		foreach ( $document->getElementsByTagName( 'img' ) as $image ) {
			$attributes = [];
			foreach ( $image->attributes as $attribute ) {
				$attributes[$attribute->name] = $attribute->value;
			}
			$images[] = $attributes;
		}
		return $images;
	}

	/** @param array $owner @param LocalFile $file @param string $name @param int $page @return string */
	private function binding( array $owner, LocalFile $file, string $name, int $page = 1 ): string {
		foreach ( $owner['surfaces'] as $surface ) {
			if ( $surface['source']['fileTitle'] === 'File:' . $file->getName() &&
				strcasecmp( $surface['label'], $name ) === 0 && $surface['source']['page'] === $page
			) {
				return 'v1:' . $owner['title']->getArticleID() . ':' . $surface['id'];
			}
		}
		return '';
	}

	/** @return array */
	public static function provideSelectorCases(): array {
		return [ 'sole non-Default' => [ [ 'Labels' ] ], 'sole normalized Default' => [ [ 'dEfAuLt' ] ],
			'ambiguous with Default' => [ [ 'Labels', 'Default' ] ], 'zero names' => [ [] ] ];
	}

	/**
	 * @dataProvider provideSelectorCases
	 * @param array $names
	 */
	public function testOmittedAndExplicitSelectorsKeepDifferentMeanings( array $names ): void {
		$file = $this->seedFile( array_fill_keys( $names, [ 1 ] ) );
		$key = $file->getName();
		$named = $names[0] ?? 'Missing';
		$text = "<gallery widths=90 heights=70>\nFile:$key|alt=Implicit alt|link=Main Page|Implicit caption\n" .
			"File:$key|layerset=on|Explicit Default\nFile:$key|layerset=$named|Named caption\n" .
			"File:$key|layerset=off|Hidden caption\n</gallery>";
		$owner = $this->owner( $text, array_map( static fn ( $name ) => [ 'file', $key, $name ], $names ) );
		MigrationState::markComplete( $this->getDb() );
		$output = $this->parseOwner( $owner );
		$images = $this->images( $output );
		$this->assertCount( 4, $images );
		$this->assertSame( [ count( $names ) === 1 ? $this->binding( $owner, $file, $names[0] ) : '',
			$this->binding( $owner, $file, 'Default' ), $this->binding( $owner, $file, $named ), '' ],
			array_column( $images, 'binding' ) );
		$this->assertSame( 'Implicit alt', $images[0]['alt'] );
		$this->assertStringContainsString( 'Main_Page', $images[0]['link'] );
		$this->assertStringContainsString( 'Implicit caption', $output->getContentHolderText() );
		$this->assertStringContainsString( 'Named caption', $output->getContentHolderText() );
		$this->assertStringNotContainsString( 'layerset=', $output->getContentHolderText() );
	}

	public function testRegisteredHintsAndBeforeCompletionPathsRemainNamed(): void {
		$file = $this->seedFile( [ 'Alpha' => [ 1 ], 'Beta' => [ 1 ] ] );
		$key = $file->getName();
		$text = "{{#layers_hint:$key|Alpha}}<gallery>\nFile:$key|layerset=Beta|Explicit Beta\n" .
			"File:$key|Implicit hint\nFile:$key|layerset=on|Missing Default\n" .
			"File:$key|layerset=off|Hidden\n</gallery>";
		$owner = $this->owner( $text, [ [ 'file', $key, 'Alpha' ], [ 'file', $key, 'Beta' ] ] );
		$legacy = $this->parseOwner( $owner, null, false );
		$images = $this->legacyImageAttributes( $legacy );
		$this->assertCount( 4, $images );
		foreach ( [ 'J115C-Payload-', 'data-layer-data', 'data-layer-setname' ] as $private ) {
			$this->assertStringNotContainsString( $private, $legacy->getContentHolderText() );
			$this->assertStringNotContainsString( $private, json_encode( $legacy->toJsonArray() ) );
		}
		$this->assertSame( [ 'name:Beta', 'name:Alpha', 'on', null ],
			array_map( static fn ( $image ) => $image['data-layers-intent'] ?? null, $images ) );
		$this->assertSame( [ '1', '1', null, null ],
			array_map( static fn ( $image ) => $image['data-layers-gallery'] ?? null, $images ) );
		$this->assertSame( [ '1', '1', '1', null ],
			array_map( static fn ( $image ) => $image['data-layers-deferred'] ?? null, $images ) );
		$this->assertSame( [ 'gallery' => true ], $legacy->getJsConfigVars()['wgLayersViewerSources'] );
		// Before completion, the legacy 'on' shortcut still selects the latest set. Only
		// the specific named occurrences opt in to the gallery viewer on this page.
		foreach ( [ 'Beta', 'Alpha', 'Beta' ] as $index => $expected ) {
			$data = json_decode( $this->deferredPayload( $images[$index] ), true, 64, JSON_THROW_ON_ERROR );
			$this->assertSame( "J115C-Payload-$expected-page-1", $data['layers'][0]['text'] );
		}
		$this->assertSame( '', $this->deferredPayload( $images[3] ) );
		$missing = $this->parseOwner( $owner,
			str_replace( 'layerset=on|Missing Default', 'layerset=Default|Missing Default', $text ), false );
		$missingImage = $this->legacyImageAttributes( $missing )[2];
		$this->assertSame( 'name:Default', $missingImage['data-layers-intent'] );
		$this->assertSame( '1', $missingImage['data-layers-gallery'] );
		$this->assertSame( '', $this->deferredPayload( $missingImage ) );
		MigrationState::markComplete( $this->getDb() );
		$this->assertSame( [ $this->binding( $owner, $file, 'Beta' ),
			$this->binding( $owner, $file, 'Alpha' ), '', '' ],
			array_column( $this->images( $this->parseOwner( $owner ) ), 'binding' ) );
		$this->assertSame( [ $this->binding( $owner, $file, 'Beta' ), '', '', '' ],
			array_column( $this->images( $this->parseOwner( $owner,
			str_replace( "{{#layers_hint:$key|Alpha}}", "{{#layers_hint:$key|off}}", $text ) ) ), 'binding' ) );
	}

	public function testOtherFilesOwnersFilePageAndMissingRevisionNeverSupplyFallbacks(): void {
		$one = $this->seedFile( [ 'Labels' => [ 1 ] ] );
		$two = $this->seedFile( [ 'Other' => [ 1 ] ] );
		$text = '<gallery>' . "\nFile:{$one->getName()}|One\nFile:{$two->getName()}|Two\n</gallery>";
		$owner = $this->owner( $text, [ [ 'file', $one->getName(), 'Labels' ] ] );
		$other = $this->owner( $text, [ [ 'file', $one->getName(), 'Labels' ],
			[ 'file', $two->getName(), 'Other' ] ] );
		MigrationState::markComplete( $this->getDb() );
		$this->assertSame( [ $this->binding( $owner, $one, 'Labels' ), '' ],
			array_column( $this->images( $this->parseOwner( $owner ) ), 'binding' ) );
		$this->assertSame( [ $this->binding( $other, $one, 'Labels' ), $this->binding( $other, $two, 'Other' ) ],
			array_column( $this->images( $this->parseOwner( $other ) ), 'binding' ) );
		$revision = $this->getServiceContainer()->getRevisionLookup()->getRevisionByTitle( $one->getTitle() );
		$fileOwner = [ 'title' => $one->getTitle(), 'revision' => $revision->getId(), 'text' => $text ];
		$this->assertSame( [ '', '' ], array_column( $this->images( $this->parseOwner( $fileOwner ) ), 'binding' ) );
		$this->assertSame( [ '', '' ], array_column( $this->images( $this->parseOwner(
			[ 'title' => $owner['title'], 'revision' => null, 'text' => $text ] ) ), 'binding' ) );
		$this->assertSame( [ $this->binding( $owner, $one, 'Labels' ), '' ],
			array_column( $this->images( $this->parseOwner( $owner ) ), 'binding' ) );
	}

	public function testPdfMembersKeepOneNameAndExactPagePayloadAndGeometry(): void {
		$file = $this->seedFile( [ 'Notes' => [ 1, 2 ] ], true );
		$key = $file->getName();
		$text = "<gallery>\nFile:$key|page=1|First\nFile:$key|page=2|Second\n" .
			"File:$key|page=1|Repeated\nFile:$key|page=2|layerset=on|Missing Default\n</gallery>";
		$owner = $this->owner( $text, [ [ 'file', $key, 'Notes', [ 1, 2 ] ] ] );
		MigrationState::markComplete( $this->getDb() );
		$images = $this->images( $this->parseOwner( $owner ) );
		$first = $this->binding( $owner, $file, 'Notes', 1 );
		$second = $this->binding( $owner, $file, 'Notes', 2 );
		$this->assertNotSame( '', $first );
		$this->assertNotSame( $first, $second );
		$this->assertSame( [ $first, $second, $first, '' ], array_column( $images, 'binding' ) );
		$before = $this->witness();
		try {
			$bundles = $this->pilot->prepareBoundViewers( $owner['title'], $owner['revision'],
				[ $first, $second ], $this->actor );
			foreach ( [ $first => 1, $second => 2 ] as $binding => $page ) {
				$bundle = $bundles[$binding];
				$this->assertSame( 'Notes', $bundle['surface']['label'] );
				$this->assertSame( $page, $bundle['surface']['source']['page'] );
				$this->assertSame( "J115C-Payload-Notes-page-$page", $bundle['surface']['layers'][0]['text'] );
				$this->assertSame( $page === 1 ? [ 416, 208 ] : [ 208, 416 ],
					[ $bundle['surface']['canvas']['width'], $bundle['surface']['canvas']['height'] ] );
				$this->assertStringContainsString( "page$page-", $bundle['source']['url'] );
			}
		} finally {
			$this->unchanged( $before );
		}
		$missing = $this->seedFile( [ 'Single' => [ 1 ] ], true );
		$missingOwner = $this->owner( "<gallery>\nFile:{$missing->getName()}|page=2|Absent member\n</gallery>",
			[ [ 'file', $missing->getName(), 'Single' ] ] );
		$this->assertSame( [ '' ], array_column( $this->images( $this->parseOwner( $missingOwner ) ), 'binding' ) );
	}

	public function testTemplatesInterleavedDefaultAndNestedCaptionsKeepTheirOccurrences(): void {
		$file = $this->seedFile( [ 'Alpha' => [ 1 ], 'Default' => [ 1 ] ] );
		$key = $file->getName();
		$template = Title::newFromText( 'Template:J115C_' . wfRandomString( 10 ) );
		$this->editPage( $template, "<gallery>\nFile:$key|layerset=Alpha|Template Alpha\n</gallery>",
			'', NS_MAIN, $this->actor );
		$tag = 'j115cnest' . strtolower( wfRandomString( 8 ) );
		$this->setTemporaryHook( 'ParserFirstCallInit', static function ( Parser $parser ) use ( $key, $tag ) {
			$parser->setHook( $tag, static function ( $input, array $args, Parser $captionParser ) use ( $key ) {
				return $captionParser->recursiveTagParse(
					"<gallery>\nFile:$key|layerset=on|Nested Default\n</gallery>" );
			} );
			return true;
		}, false );
		$text = "[[File:$key|80px|layerset=on|Direct Default]]\n{{{$template->getText()}}}\n" .
			"<gallery>\nFile:Missing_J115C.png|Skipped\nFile:$key|layerset=Alpha|<$tag/>\n" .
			"File:$key|Implicit ambiguous\nFile:$key|layerset=on|Final Default\n</gallery>";
		$owner = $this->owner( $text, [ [ 'file', $key, 'Alpha' ], [ 'file', $key, 'Default' ] ] );
		MigrationState::markComplete( $this->getDb() );
		$expected = [ $this->binding( $owner, $file, 'Default' ), $this->binding( $owner, $file, 'Alpha' ),
			$this->binding( $owner, $file, 'Alpha' ), $this->binding( $owner, $file, 'Default' ), '',
			$this->binding( $owner, $file, 'Default' ) ];
		foreach ( [ 1, 2 ] as $parse ) {
			$output = $this->parseOwner( $owner );
			$this->assertSame( $expected, array_column( $this->images( $output ), 'binding' ), "Parse $parse" );
			$this->assertStringContainsString( 'Template Alpha', $output->getContentHolderText() );
			$this->assertStringContainsString( 'Nested Default', $output->getContentHolderText() );
		}
	}

	public function testSuppressedSameFileEntryDoesNotDisplaceLaterGalleryOrDirectDefault(): void {
		$file = $this->seedFile( [ 'Default' => [ 1 ] ] );
		$key = $file->getName();
		$text = "<gallery>\nFile:$key|Suppressed\nFile:$key|Next implicit\n</gallery>\n" .
			"[[File:$key|80px|layerset=on|Direct Default]]";
		$owner = $this->owner( $text, [ [ 'file', $key, 'Default' ] ] );
		MigrationState::markComplete( $this->getDb() );
		$suppressOnce = true;
		$this->setTemporaryHook( 'BadImage', static function ( string $name, bool &$bad ) use (
			&$suppressOnce, $key
		) {
			if ( $name === $key && $suppressOnce ) {
				$suppressOnce = false;
				$bad = true;
				return false;
			}
			return true;
		} );
		$this->assertSame( [ $this->binding( $owner, $file, 'Default' ),
			$this->binding( $owner, $file, 'Default' ) ],
			array_column( $this->images( $this->parseOwner( $owner ) ), 'binding' ) );
	}
}
