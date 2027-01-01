/* eslint-env node */
'use strict';

/** Match a complete module name in ResourceLoader's packed modules parameter. */
module.exports = function containsResourceLoaderModule( packedModules, name ) {
	return packedModules.split( '|' ).some( group => {
		if ( !group.includes( ',' ) ) {
			return group === name;
		}
		// MediaWiki 1.45 ResourceLoader::expandModuleNames uses the last dot
		// to find the common prefix: ext.layers.bounds,history,render.
		const prefixEnd = group.lastIndexOf( '.' ) + 1;
		const prefix = group.slice( 0, prefixEnd );
		return group.slice( prefixEnd ).split( ',' ).some( suffix => prefix + suffix === name );
	} );
};
