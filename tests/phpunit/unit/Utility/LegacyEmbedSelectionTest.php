<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Unit\Utility;

use MediaWiki\Extension\Layers\Utility\LegacyEmbedSelection;
use PHPUnit\Framework\TestCase;

/**
 * @covers \MediaWiki\Extension\Layers\Utility\LegacyEmbedSelection
 */
class LegacyEmbedSelectionTest extends TestCase {
	/** @dataProvider provideSelectors */
	public function testParse( ?string $selector, ?array $expected ): void {
		$this->assertSame( $expected, LegacyEmbedSelection::parse( $selector ) );
	}

	public static function provideSelectors(): array {
		return [
			[ null, null ],
			[ 'off', null ],
			[ 'none', null ],
			[ 'id:12', null ],
			[ 'ALL', [ 'intent' => 'on', 'name' => null, 'subset' => null ] ],
			[ '1', [ 'intent' => 'on', 'name' => null, 'subset' => null ] ],
			[ 'Saved Case', [ 'intent' => 'name:Saved Case', 'name' => 'Saved Case', 'subset' => null ] ],
			[ 'name:on', [ 'intent' => 'name:on', 'name' => 'on', 'subset' => null ] ],
			[ 'ABC', [ 'intent' => 'name:ABC', 'name' => 'ABC', 'subset' => null ] ],
			[ 'ABcd, efGH', [ 'intent' => 'on', 'name' => null, 'subset' => 'abcd,efgh' ] ],
			[ 'name:bad/path', null ],
			[ 'name:', null ],
		];
	}
}
