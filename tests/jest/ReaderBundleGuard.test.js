'use strict';

const fs = require( 'fs' );
const os = require( 'os' );
const path = require( 'path' );
const { spawnSync } = require( 'child_process' );

describe( 'reader bundle budget guard', () => {
	let fixture, extension, budgets;
	beforeEach( () => {
		fixture = fs.mkdtempSync( path.join( os.tmpdir(), 'layers-reader-budget-' ) );
		fs.mkdirSync( path.join( fixture, 'scripts' ) );
		fs.copyFileSync( path.resolve( __dirname, '../../scripts/check-bundle-size.js' ),
			path.join( fixture, 'scripts/check-bundle-size.js' ) );
		extension = { ResourceModules: {
			'ext.layers': { scripts: [ 'viewer.js' ], dependencies: [ 'ext.layers.core', 'jquery' ] },
			'ext.layers.history': { scripts: [ 'history.js' ], dependencies: [ 'ext.layers.core' ] },
			'ext.layers.core': { scripts: [ 'core.js' ], dependencies: [ 'ext.layers.history' ] }
		} };
		budgets = Object.keys( extension.ResourceModules ).map( resourceModule => ( { resourceModule, maxSize: '8 B' } ) );
		for ( const name of [ 'viewer.js', 'history.js', 'core.js' ] ) {
			fs.writeFileSync( path.join( fixture, name ), 'small' );
		}
	} );
	afterEach( () => {
		if ( path.dirname( fixture ) !== path.resolve( os.tmpdir() ) ||
			!path.basename( fixture ).startsWith( 'layers-reader-budget-' ) ) {
			throw new Error( 'Unexpected test directory' );
		}
		fs.rmSync( fixture, { recursive: true, force: true } );
	} );
	function check( args = [] ) {
		fs.writeFileSync( path.join( fixture, 'extension.json' ), JSON.stringify( extension ) );
		fs.writeFileSync( path.join( fixture, 'bundlesize.config.json' ), JSON.stringify( budgets ) );
		return spawnSync( process.execPath, [ path.join( fixture, 'scripts/check-bundle-size.js' ), ...args ],
			{ cwd: fixture, encoding: 'utf8' } );
	}
	it( 'accepts a budgeted shared dependency, including a cycle and external modules', () => {
		expect( check().status ).toBe( 0 );
	} );
	it( 'rejects a new transitive Layers dependency without a budget', () => {
		extension.ResourceModules[ 'ext.layers.core' ].dependencies.push( 'ext.layers.new' );
		extension.ResourceModules[ 'ext.layers.new' ] = { scripts: [] };
		const result = check();
		expect( result.status ).not.toBe( 0 );
		expect( result.stdout ).toContain( 'Reader module has no size budget: ext.layers.new' );
	} );
	it( 'rejects a missing transitive Layers dependency', () => {
		extension.ResourceModules[ 'ext.layers.core' ].dependencies.push( 'ext.layers.missing' );
		const result = check();
		expect( result.status ).not.toBe( 0 );
		expect( result.stdout ).toContain( 'Reader references an unknown Layers module: ext.layers.missing' );
	} );
	it( 'rejects growth beyond an existing module budget', () => {
		fs.writeFileSync( path.join( fixture, 'core.js' ), 'too large' );
		const result = check();
		expect( result.status ).not.toBe( 0 );
		expect( result.stdout ).toContain( 'ext.layers.core is' );
	} );
} );

describe( 'reader module composition', () => {
	const modules = require( '../../extension.json' ).ResourceModules;
	const helpers = [ 'FontConfig.js', 'IdGenerator.js', 'TimeoutTracker.js',
		'DeepClone.js', 'BoundsCalculator.js' ];
	function scriptsFor( root ) {
		const visited = new Set();
		function visit( name ) {
			if ( !modules[ name ] || visited.has( name ) ) {
				return;
			}
			visited.add( name );
			( modules[ name ].dependencies || [] ).forEach( visit );
		}
		visit( root );
		return Array.from( visited ).flatMap( name => modules[ name ].scripts || [] )
			.map( file => path.basename( file ) );
	}
	it.each( [ 'ext.layers', 'ext.layers.history', 'ext.layers.viewer.inline', 'ext.layers.viewer.core' ] )(
		'keeps editor helpers out of %s', name => {
			const scripts = scriptsFor( name );
			expect( scripts ).toContain( 'LayerRenderer.js' );
			expect( scripts.filter( file => file === 'LayerBounds.js' ) )
				.toHaveLength( name === 'ext.layers.history' ? 1 : 0 );
			for ( const file of helpers ) {
				expect( scripts ).not.toContain( file );
			}
		}
	);
	it.each( [ 'ext.layers.editor', 'ext.layers.editor.pageOwned' ] )(
		'preserves shared helpers in %s', name => {
			const scripts = scriptsFor( name );
			for ( const file of helpers.concat( 'LayerRenderer.js', 'LayerBounds.js' ) ) {
				expect( scripts.filter( script => script === file ) ).toHaveLength( 1 );
			}
		}
	);
	it( 'keeps the full-size viewer out of the page-owned article and history closure', () => {
		const inline = [ 'ReaderInk.js', 'LayerText.js', 'ViewerOverlay.js', 'PageOwnedViewerIntent.js' ];
		const fullSize = [ 'LayersViewer.js', 'UrlParser.js', 'PdfRenderer.js', 'PdfBuilder.js',
			'ViewerPanController.js', 'ViewerToolbarController.js', 'LayersLightbox.js' ];
		for ( const name of [ 'ext.layers.history', 'ext.layers.sharedHistory' ] ) {
			const scripts = scriptsFor( name );
			for ( const file of inline ) {
				expect( scripts.filter( script => script === file ) ).toHaveLength( 1 );
			}
			for ( const file of fullSize ) {
				expect( scripts ).not.toContain( file );
			}
		}
		for ( const name of [ 'ext.layers.viewer.core', 'ext.layers' ] ) {
			const scripts = scriptsFor( name );
			for ( const file of inline.concat( fullSize ) ) {
				expect( scripts.filter( script => script === file ) ).toHaveLength( 1 );
			}
		}
	} );
	it( 'loads viewer styles independently of script execution', () => {
		expect( modules[ 'ext.layers.render' ].styles ).toContain( 'fonts.css' );
		for ( const [ name, styles ] of [
			[ 'ext.layers.history', 'ext.layers.history.styles' ],
			[ 'ext.layers.viewer.inline', 'ext.layers.viewer.core.styles' ]
		] ) {
			expect( modules[ name ].dependencies ).toContain( styles );
			expect( modules[ styles ].styles ).toHaveLength( 1 );
			expect( modules[ name ].styles ).toBeUndefined();
		}
	} );
} );
