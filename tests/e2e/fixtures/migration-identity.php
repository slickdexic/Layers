<?php
/**
 * Require this file only from disposable migration fixture settings.
 * Refuse mismatched web/maintenance installations before any migration.
 */
defined( 'MEDIAWIKI' ) || die;

$wgExtensionFunctions[] = static function () {
	global $wgDBname, $wgDBtype, $wgScriptPath, $wgSQLiteDataDir, $wgUploadDirectory;
	$name = MediaWiki\WikiMap\WikiMap::getCurrentWikiId();
	$root = '/tmp/' . $name;
	$values = [
		$name, $wgScriptPath, $wgDBtype, $wgDBname,
		realpath( $wgSQLiteDataDir ), realpath( $wgUploadDirectory ), realpath( MW_CONFIG_FILE )
	];
	if ( !preg_match( '/^layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/D', $name ) ||
		$values !== [
			$name, '/' . $name, 'sqlite', $name, $root . '/db', $root . '/uploads', $root . '/LocalSettings.php'
		]
	) {
		throw new RuntimeException( 'Wrong Layers migration fixture installation' );
	}
	if ( PHP_SAPI !== 'cli' ) {
		header( 'X-Layers-E2E-Identity: ' . hash( 'sha256', implode( '|', $values ) ) );
	}
};
