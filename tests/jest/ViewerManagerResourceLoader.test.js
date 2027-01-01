'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const vm = require( 'vm' );

const viewerSource = name => fs.readFileSync( path.join( __dirname, '../../resources/ext.layers/viewer', name ), 'utf8' );

/** Classic ResourceLoader provides module.exports and a module-name-only require. */
function classicLoader() {
	const context = vm.createContext( { window: { Layers: { Viewer: {} } } } );
	const requireModule = jest.fn( () => {
		throw new Error( 'Module names cannot start with "./" or "../". Did you mean to use Package files?' );
	} );
	const load = ( names, module ) => vm.compileFunction( names.map( viewerSource ).join( '\n' ),
		[ '$', 'jQuery', 'require', 'module' ], { parsingContext: context } )(
		undefined, undefined, requireModule, module
	);
	return { context, load, requireModule };
}

describe( 'legacy viewer under the installed ResourceLoader script wrapper', () => {
	it( 'uses the registered exact-source reader and never asks ResourceLoader to resolve a relative file', () => {
		const env = classicLoader(), module = { exports: {} };
		env.load( [ 'LegacyDeferredReader.js', 'ViewerManager.js' ], module );
		const viewer = env.context.window.Layers.Viewer;
		const manager = new viewer.Manager( { urlParser: {}, freshnessChecker: {} } );
		expect( manager.deferredReader ).toBeInstanceOf( viewer.LegacyDeferredReader );
		expect( module.exports ).toBe( viewer.Manager );
		expect( env.requireModule ).not.toHaveBeenCalled();
	} );

	it( 'resolves the reader with a genuine CommonJS module.require when loaded by itself', () => {
		const env = classicLoader(), DeferredReader = class {};
		const module = { exports: {}, require: jest.fn( () => DeferredReader ) };
		env.load( [ 'ViewerManager.js' ], module );
		const manager = new module.exports( { urlParser: {}, freshnessChecker: {} } );
		expect( manager.deferredReader ).toBeInstanceOf( DeferredReader );
		expect( module.require ).toHaveBeenCalledWith( './LegacyDeferredReader.js' );
		expect( env.requireModule ).not.toHaveBeenCalled();
	} );
} );
