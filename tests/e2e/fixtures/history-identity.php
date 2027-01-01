<?php
/**
 * Test-only identity fence for the three disposable hosted history/Copy sites.
 * Kept outside the extension's production registration.
 */
defined( 'MEDIAWIKI' ) || die;

/**
 * @return string[]
 */
function wfLayersE2eHistoryIdentity(): array {
	global $wgDBname, $wgDBtype, $wgScriptPath, $wgSQLiteDataDir, $wgUploadDirectory;
	$name = MediaWiki\WikiMap\WikiMap::getCurrentWikiId();
	$root = '/tmp/' . $name;
	$conf = realpath( MW_CONFIG_FILE );
	$core = realpath( $GLOBALS['IP'] );
	$layers = realpath( $root . '/Layers' );
	$values = [
		$name, $wgScriptPath, $wgDBtype, $wgDBname,
		realpath( $wgSQLiteDataDir ), realpath( $wgUploadDirectory ), $conf
	];
	if ( !defined( 'LAYERS_E2E_HOSTED_HISTORY' ) || LAYERS_E2E_HOSTED_HISTORY !== true ||
		!preg_match( '/^layers_m4_history_(migrated|shared|copy)_[a-z0-9_]+$/D', $name ) ||
		$values !== [
			$name, '/' . $name, 'sqlite', $name, $root . '/db', $root . '/uploads', $root . '/LocalSettings.php'
		] ||
		!$core || !$layers || $layers !== $core . '/extensions/Layers' ||
		realpath( dirname( __DIR__, 3 ) ) !== $layers || realpath( $root ) !== $root
	) {
		throw new RuntimeException( 'Wrong hosted history fixture identity' );
	}
	$values[] = $core;
	$values[] = $layers;
	$values[] = hash_file( 'sha256', $conf );
	return $values;
}

$wgExtensionFunctions[] = static function () {
	$values = wfLayersE2eHistoryIdentity();
	if ( PHP_SAPI !== 'cli' ) {
		header( 'X-Layers-E2E-History-Identity: ' . hash( 'sha256', implode( '|', $values ) ) );
	}
};
