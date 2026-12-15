<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Fields\PageFieldDiscovery;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\FileRepo\RepoGroup;

require_once __DIR__ . '/RealAssetTestCase.php';

/**
 * FEAT-9, HIST-6, TYPES-2/4. One owner, one image and two different pages of one PDF.
 * @covers \MediaWiki\Extension\Layers\Revision\PageOwnedPilot
 * @covers \MediaWiki\Extension\Layers\Fields\PageFieldText
 * @group Database
 */
final class PageFieldMediaTest extends RealAssetTestCase {
	public function testEachPdfPageAndImageRetainTheirOwnStyledFields(): void {
		$image = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-image.png',
			'File:FieldPhoto.png' );
		$pdf = $this->uploadFixtureFile( __DIR__ . '/../../fixtures/assets/test-multipage.pdf',
			'File:FieldManual.pdf' );
		$services = $this->getServiceContainer();
		$repos = $this->createMock( RepoGroup::class );
		$repos->method( 'getLocalRepo' )->willReturn( $this->repo );
		$repos->method( 'findFile' )->willReturnCallback( fn ( $title ) => $this->repo->findFile( $title ) );
		$this->setService( 'RepoGroup', $repos );
		$actor = $this->actor();
		$page = $this->getExistingTestPage();
		$title = $page->getTitle();
		$inlet = '{{Step|StepKey=in|Station=Inlet|Pressure=12 bar}}';
		$outlet = '{{Step|StepKey=out|Station=Outlet|Pressure=8 bar}}';
		$base = $this->editPage( $page, $inlet . $outlet )->getNewRevision()->getId();
		$lookup = $services->getRevisionLookup();
		$discovery = new PageFieldDiscovery( $lookup, $services->getParserFactory() );
		$catalog = $discovery->discover( $title, $page->getId(), $base, $actor )->forEditor();
		$in = array_column( $catalog['sources'][1]['fields'], 'ref', 'name' );
		$out = array_column( $catalog['sources'][2]['fields'], 'ref', 'name' );
		$photo = $this->makeImageSurface( 'photo', 'SOP', 'File:FieldPhoto.png',
			$image->getTimestamp(), $image->getSha1() );
		$surfaces = [ $photo ];
		foreach ( [ 1, 2 ] as $number ) {
			$surface = $this->makePdfSurface( 'manual-' . $number, 'SOP', 'File:FieldManual.pdf',
				$pdf->getTimestamp(), $pdf->getSha1(), $number );
			$surface['canvas']['width'] = $pdf->getWidth( $number );
			$surface['canvas']['height'] = $pdf->getHeight( $number );
			$surfaces[] = $surface;
		}
		$bindings = [];
		foreach ( [ $out['Station'], $in['Pressure'], $out['Pressure'] ] as $i => $ref ) {
			$surfaces[$i]['layers'] = [ [ 'id' => 'value', 'type' => 'textbox', 'x' => 5, 'y' => 10,
				'width' => 100, 'height' => 50, 'text' => "\u{FFFC}",
				'richText' => [ [ 'text' => "\u{FFFC}", 'fieldRef' => $ref, 'style' => [ 'fontStyle' => 'italic' ] ] ]
			] ];
			$bindings[] = 'v1:' . $page->getId() . ':' . $surfaces[$i]['id'];
		}
		$a = $this->publisher->publish( $title, $actor, $base, $this->buildDocument( $surfaces ), 'Save fields' );
		$changed = str_replace( 'Outlet', 'Return', $outlet ) . str_replace( '12 bar', '15 bar', $inlet );
		$edit = $this->editPage( $services->getWikiPageFactory()->newFromID( $page->getId() ), $changed );
		$this->assertStatusGood( $edit );
		$b = $edit->getNewRevision();
		$stored = $lookup->getRevisionById( $a )->getContent( 'layers' )->serialize();
		$this->assertSame( $stored, $b->getContent( 'layers' )->serialize() );
		$pilot = new PageOwnedPilot( $services, [ $title->getPrefixedDBkey() ] );
		foreach ( [ $b->getId() => [ 'Return', '15 bar', '8 bar' ], $a => [ 'Outlet', '12 bar', '8 bar' ] ]
			as $id => $values
		) {
			$inline = $pilot->prepareBoundViewers( $title, $id, $bindings, $actor, true );
			foreach ( $values as $i => $value ) {
				$surface = $inline[$bindings[$i]]['surface'];
				$this->assertSame( $value, $surface['layers'][0]['text'] );
				$this->assertSame( 'italic', $surface['layers'][0]['richText'][0]['style']['fontStyle'] );
				$full = $pilot->prepareFullSizeViewer( $title, $id, $bindings[$i], $actor );
				$this->assertSame( $surface, $full['pages'][max( 0, $i - 1 )]['surface'] );
				if ( $i > 0 ) {
					$this->assertSame( $i, $full['initialPage'] );
					$this->assertSame( $values[1], $full['pages'][0]['surface']['layers'][0]['text'] );
					$this->assertSame( $values[2], $full['pages'][1]['surface']['layers'][0]['text'] );
				}
			}
		}
	}
}
