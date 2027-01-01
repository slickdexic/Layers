<?php
/** Test-only CLI/web identity fence for the disposable hosted provider sites. */
defined( 'MEDIAWIKI' ) || die;

/** @return string[] */
function wfLayersE2eProviderIdentity(): array {
	global $wgDBname, $wgDBtype, $wgScriptPath, $wgSQLiteDataDir, $wgUploadDirectory;
	$name = MediaWiki\WikiMap\WikiMap::getCurrentWikiId();
	$root = '/tmp/' . $name;
	$conf = realpath( MW_CONFIG_FILE );
	$core = realpath( $GLOBALS['IP'] );
	$layers = realpath( $root . '/Layers' );
	$optional = realpath( $root . '/optional.php' );
	$values = [ $name, $wgScriptPath, $wgDBtype, $wgDBname, realpath( $wgSQLiteDataDir ),
		realpath( $wgUploadDirectory ), $conf ];
	$namePattern = '/^layers_(?:m44_(?:native|rate|archive|both|cargoonly)|m4_(?:cargo|search))_[a-z0-9_]+$/D';
	$expected = [
		$name, '/' . $name, 'sqlite', $name, $root . '/db', $root . '/uploads', $root . '/LocalSettings.php'
	];
	if ( !defined( 'LAYERS_E2E_HOSTED_PROVIDER' ) || LAYERS_E2E_HOSTED_PROVIDER !== true ||
		!preg_match( $namePattern, $name ) || $values !== $expected ||
		!$core || !$layers || $layers !== $core . '/extensions/Layers' ||
		realpath( dirname( __DIR__, 3 ) ) !== $layers || realpath( $root ) !== $root ||
		$optional !== $root . '/optional.php'
	) {
		throw new RuntimeException( 'Wrong hosted provider fixture identity' );
	}
	$values[] = $core;
	$values[] = $layers;
	$values[] = hash_file( 'sha256', $conf );
	$values[] = hash_file( 'sha256', $optional );
	return $values;
}

$wgExtensionFunctions[] = static function () {
	$values = wfLayersE2eProviderIdentity();
	if ( PHP_SAPI !== 'cli' ) {
		header( 'X-Layers-E2E-Provider-Identity: ' . hash( 'sha256', implode( '|', $values ) ) );
	}
};
