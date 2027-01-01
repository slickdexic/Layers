<?php
/**
 * Require this file only from disposable migration fixture settings.
 * Refuse mismatched web/maintenance installations before any migration.
 */
defined( 'MEDIAWIKI' ) || die;

if ( preg_match( '/_migration[0-9]+_[a-z0-9]+$/D', $wgDBname ) ) {
	$wgExtraNamespaces[3000] = 'CC';
	$wgExtraNamespaces[3001] = 'CC_talk';
	if ( is_file( dirname( MW_CONFIG_FILE ) . '/enable-owner-namespaces' ) ) {
		$wgLayersPageDrawingNamespaces = [ NS_MAIN, NS_PROJECT, NS_FILE, NS_TEMPLATE, 3000 ];
	}
}

/**
 * The test-only identity includes the actual private settings, storage paths,
 * and hosted core/package when this isolated fixture uses the runner PHP CLI.
 *
 * @return string[]
 */
function wfLayersE2eMigrationIdentity(): array {
	global $wgDBname, $wgDBtype, $wgScriptPath, $wgSQLiteDataDir, $wgUploadDirectory;
	$name = MediaWiki\WikiMap\WikiMap::getCurrentWikiId();
	$root = '/tmp/' . $name;
	$conf = realpath( MW_CONFIG_FILE );
	$values = [
		$name, $wgScriptPath, $wgDBtype, $wgDBname,
		realpath( $wgSQLiteDataDir ), realpath( $wgUploadDirectory ), $conf
	];
	if ( !preg_match( '/^layers_m4_mig[a-z0-9]+_(shown|bare|migration)[0-9]+_[a-z0-9]+$/D', $name ) ||
		$values !== [
			$name, '/' . $name, 'sqlite', $name, $root . '/db', $root . '/uploads', $root . '/LocalSettings.php'
		]
	) {
		throw new RuntimeException( 'Wrong Layers migration fixture installation' );
	}
	if ( defined( 'LAYERS_E2E_HOSTED_MIGRATION' ) && LAYERS_E2E_HOSTED_MIGRATION === true ) {
		$core = realpath( $GLOBALS['IP'] );
		$layers = realpath( $root . '/Layers' );
		if ( !$core || !$layers || $layers !== $core . '/extensions/Layers' ||
			realpath( dirname( __DIR__, 3 ) ) !== $layers || realpath( $root ) !== $root
		) {
			throw new RuntimeException( 'Wrong hosted migration core or Layers package' );
		}
		$values[] = $core;
		$values[] = $layers;
		$values[] = hash_file( 'sha256', $conf );
	}
	return $values;
}

$wgExtensionFunctions[] = static function () {
	$values = wfLayersE2eMigrationIdentity();
	if ( PHP_SAPI !== 'cli' ) {
		header( 'X-Layers-E2E-Identity: ' . hash( 'sha256', implode( '|', $values ) ) );
	}
};
