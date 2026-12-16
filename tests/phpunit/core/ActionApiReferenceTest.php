<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Tests\Core;

use MediaWiki\Extension\Layers\Hooks\PageOwnedPilotRegistration;
use MediaWiki\Tests\Api\ApiTestCase;

/**
 * OPS-2: exercise both kinds of registration through core's action dispatcher.
 *
 * @coversNothing
 * @group Database
 * @group API
 */
class ActionApiReferenceTest extends ApiTestCase {
	public function testDocumentedActionsMatchParamInfo(): void {
		$root = dirname( __DIR__, 3 );
		$manifest = json_decode( file_get_contents( "$root/extension.json" ), true, 512, JSON_THROW_ON_ERROR );
		$names = array_keys( $manifest['APIModules'] + PageOwnedPilotRegistration::apiModules() );
		$modules = $this->doApiRequest( [
			'action' => 'paraminfo',
			'modules' => implode( '|', $names ),
			'formatversion' => 2,
		] )[0]['paraminfo']['modules'];

		$rows = [];
		foreach ( file( "$root/docs/ACTION_API_INDEX.md", FILE_IGNORE_NEW_LINES ) as $line ) {
			if ( !preg_match( '/^\| `(\w+)` \| (GET|POST) \| ([^|]+) \| ([^|]+) \|$/D', $line, $matches ) ) {
				continue;
			}
			[ , $name, $method, $required, $optional ] = $matches;
			$this->assertArrayNotHasKey( $name, $rows, "Duplicate action $name" );
			// Only the core adapter has a version-specific argument.
			if ( $name === 'mergehistory' ) {
				$optional = version_compare( MW_VERSION, '1.45', '<' )
					? str_replace( '`starttimestamp` (1.45+), ', '', $optional )
					: str_replace( '`starttimestamp` (1.45+)', '`starttimestamp`', $optional );
			}
			$rows[$name] = [ $method, $required, $optional ];
		}
		$this->assertEqualsCanonicalizing( $names, array_keys( $rows ) );
		$this->assertEqualsCanonicalizing( $names, array_column( $modules, 'name' ) );
		foreach ( $modules as $module ) {
			$name = $module['name'];
			$fields = [ [], [] ];
			foreach ( $module['parameters'] as $param ) {
				$fields[!empty( $param['required'] ) ? 0 : 1][] = '`' . $param['name'] . '`';
			}
			sort( $fields[0] );
			sort( $fields[1] );
			$this->assertSame( [
				!empty( $module['mustbeposted'] ) ? 'POST' : 'GET',
				implode( ', ', $fields[0] ) ?: '—',
				implode( ', ', $fields[1] ) ?: '—',
			], $rows[$name], "Check $name in docs/ACTION_API_INDEX.md" );
		}
	}

	/** Publish the exact documented JSON through the installed modules. */
	public function testDocumentedSlideRoundTrip(): void {
		$guide = file_get_contents( dirname( __DIR__, 3 ) . '/docs/PAGE_OWNED_API_GUIDE.md' );
		$this->assertSame( 1, preg_match( '/### Worked read after Save.*?```json\R(.*?)\R```/s', $guide, $match ) );
		$snapshot = json_decode( $match[1], true, 512, JSON_THROW_ON_ERROR );
		$this->overrideConfigValues( [ 'RateLimits' => [], 'LayersPageDrawingNamespaces' => [ NS_MAIN ] ] );
		$user = $this->getTestUser()->getUser();
		$this->overrideUserPermissions( $user, [ 'read', 'edit', 'editlayers', 'createpage' ] );
		$page = $this->getExistingTestPage( 'Layers API example' );
		$owner = $page->getTitle()->getPrefixedText();
		$text = "{{#Slide:Panel}}\n{{#layers_fields:panel|pressure=12 bar}}";
		$base = $this->editPage( $page, $text )->getNewRevision()->getId();
		$saved = $this->doApiRequestWithToken( [
			'action' => 'layerspublish', 'owner' => $owner, 'pageid' => $page->getId(),
			'baserevid' => $base, 'data' => $match[1],
		], null, $user )[0]['layerspublish'];
		$this->assertSame( 'Success', $saved['result'] );
		$this->assertGreaterThan( $base, $saved['revid'] );
		$read = $this->doApiRequest( [
			'action' => 'layersread', 'owner' => $owner, 'revid' => $saved['revid'],
		], null, false, $user )[0]['layersread'];
		$this->assertSame( $saved['revid'], $read['revisionId'] );
		$this->assertEquals( $snapshot, $read['snapshot'] );
		$this->assertSame( 'Pressure {{pressure}}', $read['snapshot']['surfaces'][0]['layers'][0]['text'] );
	}
}
