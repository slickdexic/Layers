<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Hooks\Processors\LayeredFileRenderer;
use MediaWiki\Parser\PPFrame;
use Psr\Log\LoggerInterface;

require_once __DIR__ . '/IsolatedLocalRepoFixture.php';

/**
 * OPS-3. Exercise the renderer directly with a working, empty file repository.
 * @covers \MediaWiki\Extension\Layers\Hooks\Processors\LayeredFileRenderer
 * @group Database
 */
final class MissingFileRenderTest extends \MediaWikiIntegrationTestCase {
	use IsolatedLocalRepoFixture;

	public function testMissingFileProducesTheLocalizedError(): void {
		$this->setUpIsolatedLocalRepoFixture();
		$name = 'Absent' . wfRandomString( 8 ) . '.png';
		$services = $this->getServiceContainer();
		$this->assertFalse( $services->getRepoGroup()->findFile( $name ) );
		$logger = $this->createMock( LoggerInterface::class );
		// A service exception also returns an error span. Reject that fallback here.
		$logger->expects( $this->never() )->method( 'error' );
		$frame = $this->createMock( PPFrame::class );
		$frame->method( 'expand' )->willReturnArgument( 0 );
		$html = ( new LayeredFileRenderer( $logger ) )->render(
			$services->getParserFactory()->create(), $frame, [ $name ] );

		$this->assertSame( '<span class="error">' . wfMessage( 'layers-file-not-found' )->escaped() .
			'</span>', $html );
	}
}
