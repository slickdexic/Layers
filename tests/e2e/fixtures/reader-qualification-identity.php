<?php
/**
 * UI-3/HIST-4 test-only identity for exact GitHub runner fixture settings.
 */
defined( 'MEDIAWIKI' ) || die;

/**
 * @return string[]
 */
function wfLayersE2eReaderIdentity(): array {
	global $wgDBname, $wgDBtype, $wgScriptPath, $wgSQLiteDataDir, $wgUploadDirectory;
	$name = MediaWiki\WikiMap\WikiMap::getCurrentWikiId();
	$root = '/tmp/' . $name;
	$core = realpath( $GLOBALS['IP'] );
	$layers = realpath( $root . '/Layers' );
	$conf = realpath( MW_CONFIG_FILE );
	$values = [
		$name, $wgScriptPath, $wgDBtype, $wgDBname,
		realpath( $wgSQLiteDataDir ), realpath( $wgUploadDirectory ), $conf
	];
	if ( !defined( 'LAYERS_E2E_HOSTED_READER' ) || LAYERS_E2E_HOSTED_READER !== true ||
		!preg_match( '/^(layers_e2e_(legacy|a11y_(pre|post))|layers_m4_scoped)_\d+_\d+_[a-f0-9]{12}$/D', $name ) ||
		$values !== [
			$name, '/' . $name, 'sqlite', $name, $root . '/db', $root . '/uploads', $root . '/LocalSettings.php'
		] ||
		!$core || !$layers || $layers !== $core . '/extensions/Layers' ||
		realpath( dirname( __DIR__, 3 ) ) !== $layers || realpath( $root ) !== $root
	) {
		throw new RuntimeException( 'Wrong hosted reader qualification fixture' );
	}
	$values[] = $core;
	$values[] = $layers;
	$values[] = hash_file( 'sha256', $conf );
	return $values;
}

$wgExtensionFunctions[] = static function () {
	$values = wfLayersE2eReaderIdentity();
	if ( PHP_SAPI !== 'cli' ) {
		header( 'X-Layers-E2E-Reader-Identity: ' . hash( 'sha256', implode( '|', $values ) ) );
	}
};
