<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Fields\PageFieldCatalog;
use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Permissions\Authority;
use MediaWiki\Revision\RevisionRecord;
use MediaWiki\Title\Title;

/**
 * FEAT-9, HIST-6, CARGO-2/4 and SEC-2. No form, template definition or Layers slot required.
 * @covers \MediaWiki\Extension\Layers\Fields\PageFieldDiscovery
 * @covers \MediaWiki\Extension\Layers\Fields\PageFieldCatalog
 * @covers \MediaWiki\Extension\Layers\Fields\TemplateFieldExtractor
 * @group Database
 */
final class PageFieldDiscoveryTest extends \MediaWikiIntegrationTestCase {
	private const INLET = '{{CC-SOPStepTR|StepKey=in|Station=Inlet|Pressure=12 bar|StepImage=Pump.jpg}}';
	private const OUTLET = '{{CC-SOPStepTR|StepKey=out|Station=Outlet|Pressure=8 bar|StepImage=Pump.jpg}}';

	private function service(): PageFieldDiscovery {
		$services = $this->getServiceContainer();
		return new PageFieldDiscovery( $services->getRevisionLookup(), $services->getParserFactory() );
	}

	private function read( Title $title, int $revision ): PageFieldCatalog {
		$catalog = $this->service()->discover( $title, $title->getArticleID(), $revision,
			$this->getTestUser()->getUser() );
		$this->assertNotNull( $catalog );
		return $catalog;
	}

	private function save( Title $title, string $text ): int {
		return $this->editPage( $title, $text )->getNewRevision()->getId();
	}

	private function steps( string $rows ): string {
		return "{{CC-SOPStepTM|Instances=\n" . $rows . "\n}}";
	}

	private function fields( PageFieldCatalog $catalog, int $index ): array {
		$sources = $catalog->forEditor()['sources'];
		$this->assertArrayHasKey( $index, $sources );
		return array_column( $sources[$index]['fields'], null, 'name' );
	}

	public function testRepeatedStepsFollowKeysAcrossReorderAndHistoricalReads(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$a = $this->save( $title, $this->steps( self::INLET . self::OUTLET ) );
		$catalog = $this->read( $title, $a );
		$this->assertSame( $title->getPrefixedText(), $this->fields( $catalog, 0 )['title']['value'] );
		$this->assertSame( [
			[ 'template' => 'CC-SOPStepTM', 'occurrence' => 1, 'argument' => null ],
			[ 'template' => 'CC-SOPStepTR', 'occurrence' => 1, 'argument' => 'Instances' ],
		], $catalog->forEditor()['sources'][1]['path'] );
		$in = $this->fields( $catalog, 1 )['Pressure']['ref'];
		$out = $this->fields( $catalog, 2 )['Pressure']['ref'];
		$this->assertNotSame( $in, $out );
		$b = $this->save( $title, $this->steps( self::OUTLET . str_replace( '12', '15', self::INLET ) ) );
		$current = $this->read( $title, $b );
		$this->assertSame( $in, $this->fields( $current, 2 )['Pressure']['ref'] );
		$this->assertSame( [ 'status' => 'value', 'value' => '15 bar' ], $current->resolve( $in ) );
		$this->assertSame( '8 bar', $current->resolve( $out )['value'] );
		$old = $this->read( $title, $a );
		$this->assertSame( '12 bar', $old->resolve( $in )['value'] );
		$this->assertSame( 'unavailable', $old->resolve( $this->fields( $catalog, 0 )['title']['ref'] )['status'] );

		$c = $this->save( $title, $this->steps( self::INLET . '{{CC-SOPStepTR|StepKey=in}}' . self::OUTLET ) );
		$duplicate = $this->read( $title, $c );
		$this->assertSame( [ 'status' => 'ambiguous' ], $duplicate->resolve( $in ) );
		$this->assertSame( '8 bar', $duplicate->resolve( $out )['value'] );
		$this->assertStringNotContainsString( 'Inlet', json_encode( $duplicate->forEditor() ) );
		$d = $this->save( $title, $this->steps( str_replace( '=in|', '=new|', self::INLET ) . self::OUTLET ) );
		$this->assertSame( [ 'status' => 'missing' ], $this->read( $title, $d )->resolve( $in ) );
	}

	public function testDuplicateKeyArgumentCannotMaskAConflict(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$first = $this->read( $title, $this->save( $title, self::INLET ) );
		$ref = $this->fields( $first, 1 )['Pressure']['ref'];
		$conflict = self::INLET . '{{CC-SOPStepTR|StepKey=other|StepKey=in|Pressure=8 bar}}';
		$second = $this->read( $title, $this->save( $title, $conflict ) );
		$this->assertSame( [ 'status' => 'ambiguous' ], $second->resolve( $ref ) );
		$this->assertCount( 1, $second->forEditor()['sources'] );
	}

	public function testUnkeyedStepsCannotDriftAfterAnEdit(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$inlet = str_replace( '|StepKey=in', '', self::INLET );
		$outlet = str_replace( '|StepKey=out', '', self::OUTLET );
		$a = $this->save( $title, $this->steps( $inlet . $outlet ) );
		$catalog = $this->read( $title, $a );
		$ref = $this->fields( $catalog, 1 )['Pressure']['ref'];
		$this->assertSame( '12 bar', $catalog->resolve( $ref )['value'] );
		$this->assertNotSame( $ref, $this->fields( $catalog, 2 )['Pressure']['ref'] );
		foreach ( [ $outlet . $inlet, $outlet, $outlet . $outlet ] as $rows ) {
			$id = $this->save( $title, $this->steps( $rows ) );
			$this->assertSame( [ 'status' => 'missing' ], $this->read( $title, $id )->resolve( $ref ) );
		}
	}

	public function testEqualValuesAndRepeatedParentsKeepDistinctSources(): void {
		$page = $this->getNonexistingTestPage()->getTitle();
		$block = static fn ( string $key, string $station, string $pressure ): string =>
			'{{Section|InstanceKey=' . $key . '|Instances={{Step|StepID=1|Station=' .
			$station . '|Pressure=' . $pressure . '}}}}';
		$left = $block( 'a', 'Inlet', '12' );
		$right = $block( 'b', 'Outlet', '12' );
		$first = $this->read( $page, $this->save( $page, $left . $right ) );
		$a = $this->fields( $first, 2 );
		$b = $this->fields( $first, 4 );
		$this->assertNotSame( $a['Pressure']['ref'], $b['Pressure']['ref'] );
		$id = $this->save( $page, $right . $block( 'a', 'Inlet', '15' ) );
		$second = $this->read( $page, $id );
		$this->assertSame( '15', $second->resolve( $a['Pressure']['ref'] )['value'] );
		$this->assertSame( '12', $second->resolve( $b['Pressure']['ref'] )['value'] );
		$this->assertSame( 'Inlet', $second->resolve( $a['Station']['ref'] )['value'] );
		$this->assertSame( 'Outlet', $second->resolve( $b['Station']['ref'] )['value'] );
		$collision = $this->read( $page, $this->save( $page, $left . $left ) );
		$this->assertSame( [ 'status' => 'ambiguous' ], $collision->resolve( $a['Pressure']['ref'] ) );
		$this->assertCount( 1, $collision->forEditor()['sources'] );
	}

	public function testLastUnkeyedInstanceCannotFollowItsReplacement(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$inlet = $this->steps( '{{Step|Station=Inlet|Pressure=12}}' );
		$first = $this->read( $title, $this->save( $title, $inlet ) );
		$ref = $this->fields( $first, 1 )['Pressure']['ref'];
		$second = $this->read( $title, $this->save( $title, str_replace( 'Inlet', 'Outlet', $inlet ) ) );
		$this->assertSame( [ 'status' => 'missing' ], $second->resolve( $ref ) );
	}

	public function testOnlyLiteralNamedFieldsAndNoComputedOrIgnoredValues(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$text = '{{Header| Colour = café Δ |Empty= |Zero=0|Formula=x=y|positional|1=explicit' .
			'|Nested={{#if:1|hidden}}|Link=[[Page|Caption]]|HTML=<i>secret</i>' .
			'|Bad=old|Bad={{CURRENTYEAR}}|Repeat=a|Repeat=b|Raw=<nowiki>hidden</nowiki>}}' .
			'<!-- {{Secret|Secret=comment}} --><nowiki>{{Secret|Secret=nowiki}}</nowiki>' .
			'{{#if:1|{{Secret|Secret=action}}}}{{Outer|{{Computed}}=x|Secret=override}}';
		$catalog = $this->read( $title, $this->save( $title, $text ) );
		$this->assertCount( 2, $catalog->forEditor()['sources'] );
		$fields = $this->fields( $catalog, 1 );
		$this->assertSame( [ 'Colour' => 'café Δ', 'Empty' => '', 'Zero' => '0', 'Formula' => 'x=y' ],
			array_column( $fields, 'value', 'name' ) );
		$this->assertSame( [ 'status' => 'empty', 'value' => '' ], $catalog->resolve( $fields['Empty']['ref'] ) );
		$this->assertSame( 'value', $catalog->resolve( $fields['Zero']['ref'] )['status'] );
	}

	public function testSingleTemplateSurvivesEditAndMoveButNotCopy(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$id = $this->save( $title, '{{Header|Value=one}}' );
		$ref = $this->fields( $this->read( $title, $id ), 1 )['Value']['ref'];
		$new = $this->getNonexistingTestPage()->getTitle();
		$this->assertStatusGood( $this->getServiceContainer()->getMovePageFactory()->newMovePage( $title, $new )
			->moveIfAllowed( $this->getTestSysop()->getUser(), 'Field owner move' ) );
		$text = '{{Header|Value=two}}';
		$second = $this->save( $new, $text );
		$this->assertSame( 'two', $this->read( $new, $second )->resolve( $ref )['value'] );
		$copy = $this->getNonexistingTestPage()->getTitle();
		$copyId = $this->save( $copy, $text );
		$this->assertSame( [ 'status' => 'missing' ], $this->read( $copy, $copyId )->resolve( $ref ) );
		$reader = $this->getTestUser()->getUser();
		$this->assertNull( $this->service()->discover( $copy, $copy->getArticleID(), $second, $reader ) );
		$this->assertNull( $this->service()->discover( $copy, $new->getArticleID(), $second, $reader ) );
	}

	public function testMatchingStepKeysInDistinctTemplateArgumentsStaySeparate(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$row = '{{Reading|StepKey=K|Value=0}}';
		$text = '{{Panel|Top=' . $row . '|Bottom=' . $row . '}}';
		$first = $this->read( $title, $this->save( $title, $text ) );
		$top = $this->fields( $first, 1 )['Value']['ref'];
		$bottom = $this->fields( $first, 2 )['Value']['ref'];
		$this->assertNotSame( $top, $bottom );
		$this->assertSame( 'Top', $first->forEditor()['sources'][1]['path'][1]['argument'] );
		$this->assertSame( 'Bottom', $first->forEditor()['sources'][2]['path'][1]['argument'] );
		$text = '{{Panel|Bottom=' . $row . '|Top=' . str_replace( '=0', '=1', $row ) . '}}';
		$next = $this->read( $title, $this->save( $title, $text ) );
		$this->assertSame( '1', $next->resolve( $top )['value'] );
		$this->assertSame( '0', $next->resolve( $bottom )['value'] );
	}

	public function testDeniedAndHiddenTextReturnNoCatalog(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$id = $this->save( $title, self::INLET );
		$pageId = $title->getArticleID();
		$denied = $this->createMock( Authority::class );
		$denied->method( 'authorizeRead' )->willReturn( false );
		$this->assertNull( $this->service()->discover( $title, $pageId, $id, $denied ) );
		$this->getDb()->newUpdateQueryBuilder()->update( 'revision' )
			->set( [ 'rev_deleted' => RevisionRecord::DELETED_TEXT ] )->where( [ 'rev_id' => $id ] )
			->caller( __METHOD__ )->execute();
		$this->assertNull( $this->service()->discover( $title, $pageId, $id, $this->getTestSysop()->getUser() ) );
	}

	public function testNeverReturnAPartialListOnOverflow(): void {
		$title = $this->getNonexistingTestPage()->getTitle();
		$id = $this->save( $title, str_repeat( self::INLET, 257 ) );
		$this->assertNull( $this->service()->discover( $title, $title->getArticleID(), $id,
			$this->getTestUser()->getUser() ) );
	}
}
