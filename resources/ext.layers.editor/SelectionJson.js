/** Shared admission for selected-layer and whole-set JSON transfers. */
( function () {
	'use strict';

	const transfer = window.Layers.SelectionTransfer;
	const check = transfer.check;
	const rasterLimits = window.Layers.RasterImageLimits ||
		( typeof module !== 'undefined' && module.exports ? require( '../ext.layers.shared/RasterImageLimits.js' ) : null );
	const extraNumbers = [ 'headScale', 'controlX', 'controlY', 'sides', 'startAngle', 'endAngle', 'originalWidth',
		'originalHeight', 'tailPosition', 'tailSize', 'tailTipX', 'tailTipY', 'extensionLength', 'extensionGap',
		'dimensionOffset', 'tickSize', 'scale', 'precision' ];
	const stringProperties = [ 'type', 'id', 'name', 'text', 'link', 'hoverText', 'fontFamily', 'color', 'stroke', 'fill',
		'blendMode', 'blend', 'textStrokeColor', 'textShadowColor', 'fontWeight', 'fontStyle', 'shadowColor', 'arrowhead',
		'arrowStyle', 'arrowHeadType', 'src', 'textAlign', 'verticalAlign', 'tailDirection', 'tailStyle', '_previousFill',
		'parentGroup', 'shapeId', 'path', 'svg', 'fillRule', 'style', 'endStyle', 'textPosition', 'unit', 'orientation',
		'textDirection', 'toleranceType', 'toleranceValue', 'toleranceUpper', 'toleranceLower', 'backgroundColor' ];
	const arrayProperties = [ 'points', 'children', 'paths', 'viewBox', 'richText' ];
	const objectProperties = [ 'gradient', 'shapeData', 'wikiImage' ];
	const extraBounds = {
		width: [ 0, 10000 ], height: [ 0, 10000 ], radius: [ 0, 5000 ], radiusX: [ 0, 5000 ], radiusY: [ 0, 5000 ],
		headScale: [ 0.1, 5 ], tailWidth: [ 0, 100 ], padding: [ 0, 100 ], textStrokeWidth: [ 0, 50 ],
		textShadowBlur: [ 0, 50 ], textShadowOffsetX: [ -100, 100 ], textShadowOffsetY: [ -100, 100 ],
		lineHeight: [ 0.5, 5 ], cornerRadius: [ 0, 500 ], tailPosition: [ 0, 1 ], tailSize: [ 5, 100 ],
		size: [ 10, 200 ], fontSizeAdjust: [ -10, 20 ], extensionLength: [ 0, 100 ], extensionGap: [ 0, 50 ],
		textOffset: [ -2000, 2000 ], tickSize: [ 2, 50 ], scale: [ 0.001, 1000 ], precision: [ 0, 6 ],
		arcRadius: [ 1, 2000 ], originalWidth: [ 1, 16384 ], originalHeight: [ 1, 16384 ],
		hoverOpacity: [ 0, 1 ], hoverFillOpacity: [ 0, 1 ], hoverStrokeOpacity: [ 0, 1 ]
	};
	const enums = {
		arrowhead: [ 'none', 'arrow', 'circle', 'diamond', 'triangle' ], arrowHeadType: [ 'pointed', 'chevron', 'standard' ],
		textAlign: [ 'left', 'center', 'right' ], verticalAlign: [ 'top', 'middle', 'bottom' ], fontWeight: [ 'normal', 'bold' ],
		fontStyle: [ 'normal', 'italic' ], fillRule: [ 'nonzero', 'evenodd' ],
		tailDirection: [ 'bottom', 'top', 'left', 'right', 'bottom-left', 'bottom-right', 'top-left', 'top-right' ],
		tailStyle: [ 'triangle', 'curved', 'line' ], style: [ 'circled', 'parentheses', 'plain', 'letter', 'letter-circled' ],
		endStyle: [ 'arrow', 'tick', 'dot', 'none' ], textPosition: [ 'above', 'below', 'center' ],
		orientation: [ 'free', 'horizontal', 'vertical' ], textDirection: [ 'auto', 'auto-reversed', 'horizontal' ],
		toleranceType: [ 'none', 'symmetric', 'deviation', 'limits', 'basic' ]
	};

	function target( editor, whole = false ) {
		const { canvasManager, page, stateManager, apiManager, config } = editor;
		const bridge = apiManager?.pageOwnedBridge;
		const version = stateManager.getLayersVersion();
		const name = () => bridge?.getName?.() || stateManager.get( 'currentSetName' ) || config.initialSetName;
		const label = name();
		const revision = whole ? bridge?.session.getStatus().revisionId : null;
		const identity = () => [ editor.filename, config.pageOwned?.owner, editor.pageNavigationGeneration,
			editor.layerSetManager?._switchGeneration,
			...[ 'currentLayerSetId', 'backgroundVisible', 'backgroundOpacity', 'slideCanvasWidth',
				'slideCanvasHeight', 'slideBackgroundColor', 'canvasWidth', 'canvasHeight' ].map( key => stateManager.get( key ) ) ];
		const initial = whole ? identity() : null;
		const content = whole ? JSON.stringify( editor.layers ) : null;
		const destination = [ config.pageOwned?.owner?.replace( /_/g, ' ' ) || editor.filename, label,
			editor.pageCount > 1 ? mw.msg( 'layers-transfer-page', page ) : '' ].filter( Boolean ).join( ' — ' );
		function current( checkContent = true ) {
			const status = bridge?.session.getStatus();
			check( !editor.isDestroyed && editor.canvasManager === canvasManager && !editor.pendingPdfPage &&
				!editor._savePromise && !editor.layerSetManager?._activeSwitch && !config.pageOwned?.readOnly &&
				!canvasManager.interactionController?.shouldBlockInteraction() && editor.page === page &&
				editor.apiManager?.pageOwnedBridge === bridge && editor.stateManager === stateManager &&
				stateManager.getLayersVersion() === version && name() === label &&
				( !status || ( status.phase === 'ready' && !status.readOnly ) ) );
			if ( whole ) {
				check( !apiManager?.pageOwnedDrafts?.checking && !apiManager?.pageOwnedDrafts?.saving && !stateManager.isLocked &&
					!canvasManager.interactionController?.isInteracting?.() && !editor.historyManager?.batchMode &&
					!canvasManager.inlineTextEditor?.isActive?.() && editor.config === config && editor.apiManager === apiManager &&
					status?.revisionId === revision && identity().every( ( value, index ) => value === initial[ index ] ) &&
					( !checkContent || JSON.stringify( editor.layers ) === content ) );
			}
		}
		current();
		return { current, destination };
	}

	function checkPin( editor, layer ) {
		const pin = layer.wikiImage;
		check( layer.type === 'image' && !Object.hasOwn( layer, 'src' ) && editor.config.pageOwned &&
			mw.config.get( 'wgLayersWikiImages' ) === true && pin && Object.keys( pin ).length === 3 &&
			Number.isSafeInteger( pin.pageId ) && pin.pageId > 0 && pin.pageId <= 2147483647 &&
			typeof pin.timestamp === 'string' && /^\d{14}$/.test( pin.timestamp ) &&
			typeof pin.sha1 === 'string' && /^[0-9a-z]{31}$/.test( pin.sha1 ) );
	}

	async function exportSelection( editor ) {
		try {
			const { current } = target( editor );
			const ids = editor.canvasManager.getSelectedLayerIds().slice();
			const layers = transfer.select( editor.layers, ids, 'copy' );
			check( layers.length );
			for ( const layer of layers ) {
				checkFields( layer );
				if ( layer.wikiImage ) {
					checkPin( editor, layer );
				}
			}
			if ( layers.some( l => l.wikiImage ) ) {
				await window.Layers.WikiImages.verify( null, layers );
			}
			current();
			check( JSON.stringify( editor.canvasManager.getSelectedLayerIds() ) === JSON.stringify( ids ) );
			transfer.fit( layers );
			editor.toolbar.importExportManager.triggerDownload( JSON.stringify( layers ),
				'layers-selection.json', 'application/json' );
		} catch ( error ) {
			transfer.refuse();
		}
	}

	// The general validator accepts incomplete shapes while drawing. A file must be complete.
	function complete( layer ) {
		const numbers = ( ...keys ) => keys.every( key => Number.isFinite( layer[ key ] ) );
		const box = numbers( 'width', 'height' );
		switch ( layer.type ) {
			case 'rectangle':
			case 'image':
				return box;
			case 'ellipse':
				return box || numbers( 'radiusX', 'radiusY' );
			case 'circle':
				return numbers( 'radius' );
			case 'line':
			case 'arrow':
			case 'dimension':
				return numbers( 'x1', 'y1', 'x2', 'y2' );
			case 'angleDimension':
				return numbers( 'ax', 'ay', 'bx', 'by', 'cx', 'cy' );
			case 'polygon':
				return ( Array.isArray( layer.points ) && layer.points.length >= 3 ) ||
					numbers( 'radius', 'sides' );
			case 'star':
				return ( layer.outerRadius || layer.radius ) > 0;
			case 'path':
				return Array.isArray( layer.points ) && layer.points.length >= 2;
			case 'group':
				return !Object.hasOwn( layer, 'link' );
			case 'text':
				return typeof layer.text === 'string' && layer.text.trim();
			case 'customShape':
				return layer.shapeId || layer.shapeData || layer.svg || layer.path || layer.paths;
			default:
				return true;
		}
	}

	function checkFields( layer ) {
		check( !layer.pageFieldText );
		if ( layer.richText ) {
			check( Array.isArray( layer.richText ) && layer.richText.every( run =>
				typeof run?.text === 'string' && ( !Object.hasOwn( run, 'fieldRef' ) ||
					( run.text === '\uFFFC' && typeof run.fieldRef === 'string' && /^v1:[a-f0-9]{64}$/.test( run.fieldRef ) ) ) ) );
			if ( layer.richText.some( run => run.fieldRef ) ) {
				check( layer.text === layer.richText.map( run => run.text ).join( '' ) );
			}
		}
	}

	function onlyKeys( value, allowed ) {
		return value && typeof value === 'object' && !Array.isArray( value ) && Object.keys( value ).every( key => allowed.includes( key ) );
	}

	function checkLink( link ) {
		check( typeof link === 'string' && link && link === link.trim() && new Blob( [ link ] ).size <= 2048 );
		check( !Array.from( link ).some( char => char.charCodeAt( 0 ) < 32 || char.charCodeAt( 0 ) === 127 ) &&
			!/^(?:(?:javascript|vbscript|blob):|file:\/|data:(?:[;,]|(?:text|image|application|audio|video|font|model|multipart|message)\/))/i.test( link ) );
		if ( /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test( link ) ) {
			check( !/[\s<>"]/.test( link ) && new URL( link, window.location.href ).hostname );
		} else if ( /^mailto:/i.test( link ) ) { check( link.length > 7 && !/\s/.test( link ) ); }
		else { check( link !== '#' ); }
	}

	function checkViewBox( box ) {
		check( Array.isArray( box ) && box.length === 4 && box.every( Number.isFinite ) && box[ 2 ] > 0 && box[ 3 ] > 0 );
	}

	function checkPath( path, maxCommands = 1000 ) {
		check( typeof path === 'string' && path.length <= 10000 && /^\s*[Mm]/.test( path ) &&
			/^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]+$/.test( path ) && ( path.match( /[MmLlHhVvCcSsQqTtAaZz]/g ) || [] ).length <= maxCommands );
	}

	function checkShape( layer, validator ) {
		if ( layer.viewBox ) { checkViewBox( layer.viewBox ); }
		if ( layer.path !== undefined ) { checkPath( layer.path ); }
		if ( layer.shapeData ) {
			checkPath( layer.shapeData.path, 2000 ); checkViewBox( layer.shapeData.viewBox );
			check( layer.shapeData.fillRule === undefined || layer.shapeData.fillRule === null ||
				[ 'nonzero', 'evenodd' ].includes( layer.shapeData.fillRule ) );
		}
		if ( layer.shapeId !== undefined ) { check( /^[a-zA-Z0-9_./-]{1,255}$/.test( layer.shapeId ) && !/\.\.|\/\/|^\/|\/$/.test( layer.shapeId ) ); }
		if ( layer.paths ) {
			check( layer.paths.length <= 100 );
			layer.paths = layer.paths.map( value => {
				const item = typeof value === 'string' ? { path: value } : value;
				check( onlyKeys( item, [ 'path', 'fill', 'stroke', 'strokeWidth', 'fillRule' ] ) );
				checkPath( item.path );
				for ( const color of [ 'fill', 'stroke' ] ) { check( item[ color ] === undefined || item[ color ] === 'none' || validator.isValidColor( item[ color ] ) ); }
				check( item.strokeWidth === undefined || ( Number.isFinite( item.strokeWidth ) && item.strokeWidth >= 0 && item.strokeWidth <= 100 ) );
				check( item.fillRule === undefined || [ 'nonzero', 'evenodd' ].includes( item.fillRule ) );
				return item;
			} );
		}
		if ( layer.svg !== undefined ) {
			const markup = layer.svg;
			check( /^<svg\b/i.test( markup ) && /<\/svg>/i.test( markup ) && new Blob( [ markup ] ).size <= 102400 && !/<!DOCTYPE|<!ENTITY|<\?/i.test( markup ) );
			const svg = new DOMParser().parseFromString( markup, 'image/svg+xml' );
			check( svg.documentElement.localName === 'svg' && !svg.querySelector( 'parsererror' ) );
			for ( const element of svg.querySelectorAll( '*' ) ) {
				check( !/^(?:script|foreignObject|iframe|object|embed|applet|style)$/i.test( element.localName ) );
				for ( const attr of element.attributes ) {
					const name = attr.localName.toLowerCase(), value = attr.value.trim();
					check( !/^on/i.test( name ) && !( name === 'base' && attr.namespaceURI === 'http://www.w3.org/XML/1998/namespace' ) &&
						!/(?:javascript|vbscript)\s*:|@import\b|expression\s*\(|-moz-binding\s*:|behavior\s*:/i.test( value ) );
					if ( name === 'href' || name === 'src' ) {
						check( !value || value.startsWith( '#' ) || /^data:image\/(?:png|jpeg|gif|webp);base64,[\da-z+/=\r\n]+$/i.test( value ) );
					}
					if ( name === 'attributename' && /^(?:animate|set)$/i.test( element.localName ) ) {
						const property = value.split( ':' ).pop().toLowerCase();
						check( !rasterLimits.svgCssAttributes.has( property ) && ![ 'href', 'src', 'base' ].includes( property ) );
					}
					check( rasterLimits.safeSvgCss( value, rasterLimits.svgCssAttributes.has( name ) ) );
				}
			}
		}
	}

	function checkRichRuns( editor, layer, validator ) {
		const rich = layer.richText;
		const text = rich.map( run => run?.text ).join( '' );
		const styles = { fontWeight: [ 'normal', 'bold', 'lighter', 'bolder' ], fontStyle: [ 'normal', 'italic', 'oblique' ],
			textDecoration: [ 'none', 'underline', 'line-through', 'overline' ] };
		for ( const run of rich ) {
			check( onlyKeys( run, [ 'text', 'style', 'fieldRef' ] ) && typeof run.text === 'string' &&
				[ ...run.text ].length <= 1000 && transfer.safeLiteral( run.text, !!run.fieldRef ) );
			check( !run.fieldRef || editor.config.pageOwned );
			if ( !Object.hasOwn( run, 'style' ) ) { continue; }
			check( run.style && typeof run.style === 'object' && !Array.isArray( run.style ) );
			for ( const [ key, value ] of Object.entries( run.style ) ) {
				if ( key === 'link' ) { checkLink( value ); check( layer.type === 'textbox' && run.text && layer.text === text ); }
				else if ( Object.hasOwn( styles, key ) ) { check( styles[ key ].includes( value ) ); }
				else if ( key === 'fontSize' ) { check( Number.isFinite( value ) && value >= 1 && value <= 1000 ); }
				else if ( key === 'textStrokeWidth' ) { check( Number.isFinite( value ) && value >= 0 && value <= 20 ); }
				else if ( key === 'fontFamily' ) { check( typeof value === 'string' && validator.validationRules.fontFamilyPattern.test( value ) ); }
				else { check( [ 'color', 'backgroundColor', 'textStrokeColor' ].includes( key ) && validator.isValidColor( value ) ); }
			}
		}
		check( rich.length <= 100 && new Blob( [ text ] ).size <= 50000 );
	}

	function checkLayerOptions( layer, pageOwned ) {
		const { type } = layer;
		if ( layer.link !== undefined ) { checkLink( layer.link ); }
		for ( const flag of [ 'freeform', 'hoverOnly', 'revealOnHover' ] ) {
			check( layer[ flag ] === undefined || ( pageOwned && layer[ flag ] === true ) );
		}
		if ( layer.freeform ) {
			const points = layer.points;
			check( type === 'path' && points.length >= 3 );
			const first = points[ 0 ], second = points.find( point => point.x !== first.x || point.y !== first.y );
			check( second && points.some( point => ( point.x - first.x ) * ( second.y - first.y ) !==
				( point.y - first.y ) * ( second.x - first.x ) ) );
		}
		const closed = layer.freeform || [ 'rectangle', 'circle', 'ellipse', 'polygon', 'star' ].includes( type );
		const picture = type === 'image' || type === 'customShape';
		const fillable = closed || type === 'arrow';
		check( !layer.hoverOnly || closed );
		check( !layer.revealOnHover || picture );
		check( layer.hoverFillOpacity === undefined || fillable );
		check( layer.hoverStrokeOpacity === undefined || fillable || type === 'path' || type === 'line' );
		check( layer.hoverOpacity === undefined || picture || [ 'text', 'textbox', 'callout', 'arrow', 'marker', 'dimension', 'angleDimension' ].includes( type ) );
		for ( const key of [ 'hoverText', 'hoverOnly', 'revealOnHover', 'hoverOpacity', 'hoverFillOpacity', 'hoverStrokeOpacity' ] ) {
			check( layer[ key ] === undefined || ( pageOwned && ( layer.link || ( closed && layer.hoverText ) ) ) );
		}
	}

	// Whole-set files can contain historical representations, but never unknown
	// properties or values that the editor cannot render and save safely.
	function checkWholeLayer( editor, layer, validator ) {
		const normalizer = window.Layers.LayerDataNormalizer;
		const numbers = normalizer.getNumericProperties().concat( extraNumbers );
		const booleans = normalizer.getBooleanProperties();
		check( layer.type !== 'blur' );
		for ( const [ prop, value ] of Object.entries( layer ) ) {
			if ( numbers.includes( prop ) ) { check( Number.isFinite( value ) && Math.abs( value ) <= 100000 ); }
			else if ( booleans.includes( prop ) ) {
				check( normalizer.toBoolean( value ) !== undefined );
				layer[ prop ] = normalizer.toBoolean( value );
			} else if ( stringProperties.includes( prop ) ) { check( typeof value === 'string' ); }
			else if ( prop === 'points' && layer.type === 'star' ) { check( Number.isInteger( value ) ); }
			else if ( arrayProperties.includes( prop ) ) { check( Array.isArray( value ) ); }
			else if ( objectProperties.includes( prop ) ) {
				check( ( prop === 'gradient' && value === null ) || ( value && typeof value === 'object' && !Array.isArray( value ) ) );
			} else { check( prop === 'value' && ( typeof value === 'string' || Number.isFinite( value ) ) ); }
		}
		if ( layer.blend !== undefined ) {
			check( layer.blendMode === undefined || layer.blend === layer.blendMode );
			normalizer.normalizeAliases( layer );
		}
		check( !Object.hasOwn( layer, 'parentGroup' ) || !!layer.parentGroup );
		check( layer.blendMode === undefined || validator.validationRules.validBlendModes.includes( layer.blendMode ) );
		if ( layer.type === 'star' ) { check( Number.isInteger( layer.points ) ); }
		if ( layer.value !== undefined ) {
			check( typeof layer.value === 'string' ? layer.value.trim() === layer.value && layer.value &&
				[ ...layer.value ].length <= 16 && transfer.safeLiteral( layer.value ) && !/<[^>]*>/.test( layer.value ) :
				layer.value >= 1 && layer.value <= 999 );
		}
		if ( layer.type === 'polygon' && !Array.isArray( layer.points ) ) {
			check( Number.isFinite( layer.x ) && Number.isFinite( layer.y ) && layer.radius > 0 && Number.isInteger( layer.sides ) );
		}
		for ( const [ key, [ min, max ] ] of Object.entries( extraBounds ) ) {
			check( layer[ key ] === undefined || ( layer[ key ] >= min && layer[ key ] <= max ) );
		}
		for ( const [ key, values ] of Object.entries( enums ) ) { check( layer[ key ] === undefined || values.includes( layer[ key ] ) ); }
		for ( const key of [ 'color', 'backgroundColor', '_previousFill' ] ) {
			check( layer[ key ] === undefined || ( key === '_previousFill' && [ 'none', 'blur' ].includes( layer[ key ] ) ) || validator.isValidColor( layer[ key ] ) );
		}
		if ( Array.isArray( layer.points ) ) { check( layer.points.every( point => onlyKeys( point, [ 'x', 'y' ] ) ) ); }
		if ( layer.gradient ) {
			check( onlyKeys( layer.gradient, [ 'type', 'colors', 'angle', 'centerX', 'centerY', 'radius' ] ) &&
				layer.gradient.colors.every( stop => onlyKeys( stop, [ 'offset', 'color' ] ) ) );
		}
		const fields = layer.richText?.some( run => run?.fieldRef );
		for ( const key of [ 'name', 'text', 'hoverText' ] ) {
			if ( layer[ key ] !== undefined ) {
				check( transfer.safeLiteral( layer[ key ], key === 'text' && fields ) && [ ...layer[ key ] ].length <= 1000 );
			}
		}
		if ( layer.richText ) { checkRichRuns( editor, layer, validator ); }
		if ( layer.name !== undefined ) { check( new Blob( [ layer.name ] ).size <= 1000 ); }
		if ( layer.hoverText !== undefined ) { check( layer.hoverText.trim() && [ ...layer.hoverText ].length <= 500 ); }
		checkShape( layer, validator );
		checkLayerOptions( layer, editor.config.pageOwned );
	}

	// Reject malformed input instead of substituting a rectangle or guessing a parent.
	function parse( editor, text, whole = false ) {
		const data = JSON.parse( text, ( key, value ) => {
			check( ![ '__proto__', 'constructor', 'prototype' ].includes( key ) &&
				( typeof value !== 'number' || Number.isFinite( value ) ) );
			return value;
		} );
		const layers = whole && !Array.isArray( data ) ? data?.layers : data;
		check( Array.isArray( layers ) && ( whole || layers.length ) );
		transfer.fit( layers );
		transfer.index( layers );
		const validator = new window.Layers.Validation.LayersValidator();
		if ( whole ) {
			// The saved schema allows existing paths above the interactive Pen limit.
			validator.validationRules.maxPoints = 1000;
			validator.validationRules.maxCoordinate = 100000;
			validator.validationRules.maxTextLength = 2000; // The saved limit counts Unicode code points, checked below.
			if ( editor.config.pageOwned ) { validator.validationRules.maxIdLength = 64; }
			Object.assign( validator.numericValidator.rules, { shadowSpread: { min: 0, max: 100 },
				shadowOffsetX: { min: -200, max: 200 }, shadowOffsetY: { min: -200, max: 200 } } );
			check( layers.reduce( ( count, layer ) => count + ( Array.isArray( layer.points ) ? layer.points.length : 0 ), 0 ) <= 10000 );
		}
		check( validator.validateLayers( layers, mw.config.get( 'wgLayersMaxLayerCount' ) ).isValid );
		for ( const layer of layers ) {
			check( complete( layer ) && ( layer.type === 'group' || !Object.hasOwn( layer, 'children' ) ) );
			if ( whole ) { checkWholeLayer( editor, layer, validator ); }
			if ( Object.hasOwn( layer, 'wikiImage' ) ) {
				checkPin( editor, layer );
			} else if ( layer.type === 'image' ) {
				check( typeof layer.src === 'string' && layer.src.length <= ( mw.config.get( 'wgLayersMaxImageBytes' ) || 1048576 ) &&
					/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test( layer.src ) );
			} else {
				check( !Object.hasOwn( layer, 'src' ) );
			}
			checkFields( layer );
			// Match ApiLayersSave and LayerLinkTargets before changing a legacy set.
			if ( !editor.config.pageOwned ) {
				check( !Object.hasOwn( layer, 'link' ) &&
					!layer.richText?.some( run => run.style && Object.hasOwn( run.style, 'link' ) ) );
			}
		}
		return layers;
	}

	async function loadImages( layers, current, staged = false ) {
		check( rasterLimits.admitsNewLayers( [], layers ) );
		for ( const layer of layers ) {
			if ( layer.src ) {
				const image = new Image();
				image.src = layer.src;
				await image.decode();
				current( false );
			}
		}
		if ( layers.some( l => l.wikiImage ) ) {
			const images = window.Layers.WikiImages;
			const loaded = await images.prepare( staged ? null : { saved: [] }, { layers }, undefined, !staged );
			current();
			check( loaded );
			return images;
		}
	}

	async function add( editor, file, where ) {
		try {
			const { current, destination } = where || target( editor );
			check( file.size <= ( mw.config.get( 'wgLayersMaxBytes' ) || 2097152 ) );
			const text = await file.text();
			current();
			const layers = parse( editor, text );
			const clipboard = editor.canvasManager.clipboardController;
			const plan = transfer.insert( editor.layers, layers, () => clipboard.generateLayerId( editor ), 'import' );
			const confirmed = await editor.toolbar.importExportManager.showConfirmDialog( {
				title: mw.msg( 'layers-transfer-import' ),
				message: mw.msg( 'layers-transfer-confirm', layers.length, destination ),
				confirmText: mw.msg( 'layers-transfer-add' )
			} );
			if ( !confirmed ) {
				return;
			}
			current();
			const images = await loadImages( plan.copies, current );
			if ( images ) { await images.verify( null, plan.copies ); }
			current();
			clipboard.commit( plan.next, plan.roots );
		} catch ( error ) {
			transfer.refuse( 'layers-transfer-invalid' );
		}
	}

	function choose( editor ) {
		try {
			const where = target( editor );
			const input = document.createElement( 'input' );
			input.type = 'file';
			input.accept = '.json,application/json';
			input.onchange = () => {
				if ( input.files[ 0 ] ) {
					add( editor, input.files[ 0 ], where );
				}
			};
			input.click();
		} catch ( error ) {
			transfer.refuse( 'layers-transfer-invalid' );
		}
	}

	function attach( toolbar, adjacent ) {
		const button = document.createElement( 'button' );
		button.type = 'button';
		button.className = 'toolbar-button layers-transfer-import';
		button.title = mw.msg( 'layers-transfer-import' );
		button.setAttribute( 'aria-label', button.title );
		button.setAttribute( 'aria-haspopup', 'dialog' );
		button.innerHTML = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 19V5h7l2 2h9v12z M12 10v6 M9 13h6"/></svg>';
		adjacent.after( button );
		toolbar.addListener( button, 'click', () => choose( toolbar.editor ) );
	}

	window.Layers.SelectionJson = { attach, choose, add, exportSelection, target, parse, loadImages };
}() );
