<?php

// Use only in a CLI MediaWiki test environment. Core supplies test tables.
if ( PHP_SAPI !== 'cli' && PHP_SAPI !== 'phpdbg' ) {
	throw new \RuntimeException( 'The Layers native test bootstrap requires the PHP CLI.' );
}
$installPath = getenv( 'MW_INSTALL_PATH' );
if ( !$installPath ) {
	throw new \RuntimeException( 'Set MW_INSTALL_PATH to a MediaWiki checkout with its test dependencies.' );
}
// An installed wiki can keep the official test bootstrap and generated configuration in a private directory.
$bootstrap = getenv( 'LAYERS_CORE_TEST_BOOTSTRAP' );
if ( !$bootstrap ) {
	$bootstrap = $installPath . '/tests/phpunit/bootstrap.integration.php';
	if ( !is_file( $bootstrap ) ) {
		$bootstrap = $installPath . '/tests/phpunit/bootstrap.php';
	}
}
if ( !is_file( $bootstrap ) ) {
	throw new \RuntimeException( 'Set MW_INSTALL_PATH to a MediaWiki checkout with its test dependencies.' );
}
$testAutoload = getenv( 'LAYERS_CORE_TEST_AUTOLOAD' );
if ( $testAutoload ) {
	require_once $testAutoload;
}

spl_autoload_register( static function ( $class ) {
	$prefix = 'MediaWiki\\Extension\\Layers\\Tests\\Core\\';
	if ( strpos( $class, $prefix ) === 0 ) {
		$file = __DIR__ . '/core/' . str_replace( '\\', '/', substr( $class, strlen( $prefix ) ) ) . '.php';
		if ( is_file( $file ) ) {
			require_once $file;
		}
	}
} );

require_once $bootstrap;

if ( getenv( 'LAYERS_REQUIRE_CARGO_FREE' ) === '1' ) {
	$registry = \MediaWiki\Registration\ExtensionRegistry::getInstance();
	if ( !$registry->isLoaded( 'Layers' ) || $registry->isLoaded( 'Cargo' ) ||
		class_exists( 'CargoStore' ) || class_exists( 'CargoGalleryFormat' )
	) {
		throw new \RuntimeException( 'The Cargo-free suite requires Layers loaded and Cargo absent.' );
	}
}
