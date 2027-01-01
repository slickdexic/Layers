<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Context\RequestContext;
use MediaWiki\Extension\Layers\Revision\PageOwnedPilot;
use MediaWiki\Extension\Layers\SpecialPages\SpecialEditLayersPage;
use MediaWiki\Extension\Layers\SpecialPages\SpecialViewLayersPage;
use MediaWiki\Output\OutputPage;
use MediaWiki\Request\FauxRequest;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\User\User;
use ReflectionProperty;

/**
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialEditLayersPage
 * @covers \MediaWiki\Extension\Layers\SpecialPages\SpecialViewLayersPage
 * @group Database
 */
class SpecialPageInformationQuotaTest extends \MediaWikiIntegrationTestCase {

	protected function setUp(): void {
		parent::setUp();
		$this->overrideConfigValue( 'RateLimits', [
			'editlayers-info' => [ 'user' => [ 2, 3600 ] ],
			'editlayers-save' => [ 'user' => [ 1, 3600 ] ],
			'editlayers-render' => [ 'user' => [ 1, 3600 ] ],
		] );
	}

	public static function provideEntries(): array {
		$exact = [ 'owner' => 'Quota owner', 'surface' => 'sample', 'revid' => '12' ];
		$bound = [ 'pageid' => '1', 'revid' => '12', 'start' => '0', 'expected' => 'fixture' ];
		return [
			'historical viewer' => [ SpecialViewLayersPage::class, 'prepareViewer', $exact, false ],
			'restore request' => [ SpecialViewLayersPage::class, 'prepareViewer', $exact, true ],
			'current editor' => [ SpecialEditLayersPage::class, 'prepareCurrentEditor',
				[ 'revid' => 'current' ] + $exact, false ],
			'exact PDF editor' => [ SpecialEditLayersPage::class, 'prepareEditor',
				$exact + [ 'pdfpage' => '2' ], false ],
			'bound missing PDF editor' => [ SpecialEditLayersPage::class, 'prepareBoundEditorEntry', $bound, false ],
		];
	}

	/** @dataProvider provideEntries */
	public function testDirectInitializationSharesOneInformationCharge(
		string $class, string $preparation, array $params, bool $posted
	): void {
		$user = $this->getMutableTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers' ] );
		$this->assertFalse( $user->isAllowed( 'noratelimit' ) );
		$pilot = $this->createMock( PageOwnedPilot::class );
		$prepare = $pilot->expects( $this->once() )->method( $preparation );
		if ( $preparation === 'prepareBoundEditorEntry' ) {
			$prepare->willReturn( [ 'pageOwned' => [ 'newSurface' => [ 'kind' => 'pdf',
				'source' => [ 'page' => 2 ] ] ] ] );
			$pilot->expects( $this->once() )->method( 'prepareMissingPdfEditor' )
				->willThrowException( new \DomainException() );
		} else {
			$prepare->willThrowException( new \DomainException() );
		}
		$page = new $class( $pilot );
		$out = $this->executeEntry( $page, $user, $params, $posted );
		$this->assertStringNotContainsString( $page->msg( 'layers-rate-limited' )->text(), $out->getHTML() );
		$this->assertFalse( $user->pingLimiter( 'editlayers-info' ), 'Exactly one information hit remained' );

		$out = $this->executeEntry( $page, $user, $params, $posted );
		$this->assertSame( 429, ( new ReflectionProperty( $out, 'mStatusCode' ) )->getValue( $out ) );
		$this->assertStringContainsString( $page->msg( 'layers-rate-limited' )->text(), $out->getHTML() );
		foreach ( [ 'wgLayersRevisionView', 'wgLayersEditorInit', 'wgLayersPageFields' ] as $key ) {
			$this->assertArrayNotHasKey( $key, $out->getJsConfigVars() );
		}
		foreach ( [ 'ext.layers.history', 'ext.layers.editor', 'ext.layers.editor.pageOwned' ] as $module ) {
			$this->assertNotContains( $module, $out->getModules() );
		}
		$out->sendCacheControl();
		$this->assertStringContainsString( 'no-store',
			(string)$page->getRequest()->response()->getHeader( 'Cache-Control' ) );
		$this->assertFalse( $user->pingLimiter( 'editlayers-save' ) );
		$this->assertFalse( $user->pingLimiter( 'editlayers-render' ) );
	}

	private function executeEntry( SpecialPage $page, User $user, array $params, bool $posted ): OutputPage {
		$context = new RequestContext();
		$context->setUser( $user );
		$context->setRequest( new FauxRequest( $params, $posted ) );
		$context->setTitle( $page->getPageTitle() );
		$page->setContext( $context );
		$page->execute( null );
		return $context->getOutput();
	}
}
