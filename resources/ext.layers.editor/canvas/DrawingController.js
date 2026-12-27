/**
 * Drawing Controller - Handles shape drawing and tool operations for the Layers extension
 *
 * This module extracts drawing logic from CanvasManager.js to provide a focused,
 * maintainable controller for all shape creation tools.
 *
 * Responsibilities:
 * - Starting/continuing/finishing drawing operations
 * - Tool-specific initialization (rectangle, circle, line, arrow, etc.)
 * - Drawing preview during creation
 * - Creating layer data from completed drawings
 * - Tool cursor management
 *
 * @class DrawingController
 */
( function () {
	'use strict';

	// Tolerances are stored as the strings the user typed; an unset one is absent, not numeric 0.
	function withTolerances( layer, style ) {
		for ( const key of [ 'toleranceValue', 'toleranceUpper', 'toleranceLower' ] ) {
			if ( style[ key ] ) {
				layer[ key ] = String( style[ key ] );
			}
		}
		return layer;
	}

	/**
	 * DrawingController class
	 */
class DrawingController {
	/**
	 * Creates a new DrawingController instance
	 *
	 * @param {Object} canvasManager - Reference to the parent CanvasManager
	 */
	constructor( canvasManager ) {
		this.canvasManager = canvasManager;
		this.tempLayer = null;
		this.isDrawing = false;
		this._angleDimensionPhase = 0;
		this._pathLimitWarned = false;

		// Minimum size thresholds for shape creation
		this.MIN_SHAPE_SIZE = 5;
		this.MIN_LINE_LENGTH = 5;
		this.MIN_PATH_POINTS = 2;
	}

	/**
	 * Start a drawing operation based on the current tool
	 *
	 * @param {Object} point - {x, y} starting point in canvas coordinates
	 * @param {string} tool - Current tool name
	 * @param {Object} style - Current style options
	 */
	startDrawing( point, tool, style ) {
		// Reset any previous temp layer
		this.tempLayer = null;
		this.isDrawing = true;
		this.startPoint = { x: point.x, y: point.y }; // Store start point for tools that need it

		// Prepare for drawing based on current tool
		switch ( tool ) {
			case 'text':
				this.startTextTool( point, style );
				break;
			case 'pen':
				this.startPenTool( point, style );
				break;
			case 'rectangle':
				this.startRectangleTool( point, style );
				break;
			case 'textbox':
				this.startTextBoxTool( point, style );
				break;
			case 'callout':
				this.startCalloutTool( point, style );
				break;
			case 'circle':
				this.startCircleTool( point, style );
				break;
			case 'ellipse':
				this.startEllipseTool( point, style );
				break;
			case 'polygon':
				this.startPolygonTool( point, style );
				break;
			case 'star':
				this.startStarTool( point, style );
				break;
			case 'line':
				this.startLineTool( point, style );
				break;
			case 'arrow':
				this.startArrowTool( point, style );
				break;
			case 'marker':
				this.startMarkerTool( point, style );
				break;
			case 'dimension':
				this.startDimensionTool( point, style );
				break;
			case 'angleDimension':
				this.startAngleDimensionTool( point, style );
				break;
			default:
				// Unknown tool - do nothing
				break;
		}
	}

	/**
	 * Continue drawing operation as mouse moves
	 *
	 * @param {Object} point - Current mouse position {x, y}
	 */
	continueDrawing ( point ) {
		if ( this.tempLayer ) {
			this.updatePreview( point );
		}
	}

	/**
	 * Get the current temporary layer being drawn
	 *
	 * @return {Object|null} Temporary layer or null
	 */
	getTempLayer () {
		return this.tempLayer;
	}

	/**
	 * Check if currently drawing
	 *
	 * @return {boolean} True if drawing in progress
	 */
	getIsDrawing () {
		return this.isDrawing;
	}

	/**
	 * Set drawing state
	 *
	 * @param {boolean} value - New drawing state
	 */
	setIsDrawing ( value ) {
		this.isDrawing = value;
	}

	// ========== Tool-specific start methods ==========

	/**
	 * Start text tool - creates text input modal
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startTextTool ( point, style ) {
		// Text tool delegates to the canvas manager's modal creation
		// as it requires DOM manipulation outside the drawing scope
		this.isDrawing = false;

		if ( this.canvasManager && typeof this.canvasManager.createTextInputModal === 'function' ) {
			const modal = this.canvasManager.createTextInputModal( point, style );
			document.body.appendChild( modal );

			// Focus on text input
			const textInput = modal.querySelector( '.text-input' );
			if ( textInput ) {
				textInput.focus();
			}
		}
	}

	/**
	 * Start pen tool - creates a path for free-hand drawing
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startPenTool ( point, style ) {
		this._pathLimitWarned = false;
		this.tempLayer = {
			type: 'path',
			points: [ point ],
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: 'none'
		};
	}

	/**
	 * Start rectangle tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startRectangleTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'rectangle',
			x: point.x,
			y: point.y,
			width: 0,
			height: 0,
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor
		};
	}

	/**
	 * Start text box tool - creates a rectangle with text content
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startTextBoxTool ( point, style ) {
		this.tempLayer = {
			type: 'textbox',
			x: point.x,
			y: point.y,
			width: 0,
			height: 0,
			text: '',
			fontSize: style.fontSize || 16,
			fontFamily: style.fontFamily || 'Arial, sans-serif',
			color: style.color || '#000000',
			textAlign: 'left',
			verticalAlign: 'top',
			lineHeight: 1.2,
			// Rectangle properties - stroke is transparent by default for cleaner look
			stroke: 'transparent',
			strokeWidth: 0,
			fill: style.fill || '#ffffff',
			cornerRadius: 0,
			padding: 8
		};
	}

	/**
	 * Start callout tool - creates a speech bubble with tail
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startCalloutTool( point, style ) {
		this.tempLayer = {
			type: 'callout',
			x: point.x,
			y: point.y,
			width: 0,
			height: 0,
			text: '',
			fontSize: style.fontSize || 16,
			fontFamily: style.fontFamily || 'Arial, sans-serif',
			color: style.color || '#000000',
			textAlign: 'center',
			verticalAlign: 'middle',
			lineHeight: 1.2,
			// Callout has visible stroke to show the bubble shape and tail
			stroke: style.stroke || '#000000',
			strokeWidth: style.strokeWidth || 1,
			fill: style.fill || '#ffffff',
			cornerRadius: 8,
			padding: 12,
			tailDirection: 'bottom',
			tailPosition: 0.5,
			tailSize: 20
		};
	}

	/**
	 * Start marker tool - places a numbered marker at the click point
	 * Markers are placed immediately on click (not drag-created)
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options (includes markerDefaults)
	 */
	startMarkerTool( point, style ) {
		const editor = this.canvasManager && this.canvasManager.editor;
		const renderer = typeof window !== 'undefined' && window.Layers && window.Layers.MarkerRenderer;
		let nextValue = renderer ? renderer.getNextValue( ( editor && editor.layers ) || [] ) : 1;
		if ( renderer && style.autoNumber && editor && editor.getOtherPageMarkerValue ) {
			nextValue = Math.max( nextValue, editor.getOtherPageMarkerValue() );
		}

		this.tempLayer = {
			type: 'marker',
			x: point.x,
			y: point.y,
			value: nextValue,
			style: style.style || 'circled',
			size: style.size || 24,
			fontSizeAdjust: style.fontSizeAdjust || 0,
			fontFamily: style.fontFamily || 'Arial, sans-serif',
			fontWeight: 'bold',
			fill: style.fill || '#ffffff',
			stroke: style.stroke || style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			color: style.color || '#000000',
			hasArrow: style.hasArrow || false,
			arrowX: point.x,
			arrowY: point.y + 50,
			arrowStyle: style.arrowStyle || 'arrow',
			visible: true,
			locked: false,
			opacity: 1,
			name: ( typeof mw !== 'undefined' && mw.message )
				? mw.message( 'layers-marker-name', nextValue ).text()
				: 'Marker ' + nextValue
		};
	}

	/**
	 * Start dimension tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startDimensionTool( point, style ) {
		this.tempLayer = withTolerances( {
			type: 'dimension',
			x1: point.x,
			y1: point.y,
			x2: point.x,
			y2: point.y,
			stroke: style.stroke || style.color || '#000000',
			strokeWidth: style.strokeWidth || 1,
			fontSize: style.fontSize || 12,
			fontFamily: style.fontFamily || 'Arial, sans-serif',
			color: style.color || '#000000',
			endStyle: style.endStyle || 'arrow',
			textPosition: style.textPosition || 'above',
			extensionLength: style.extensionLength || 10,
			extensionGap: style.extensionGap || 3,
			dimensionOffset: style.dimensionOffset || 15,
			arrowSize: style.arrowSize || 8,
			tickSize: style.tickSize || 6,
			unit: style.unit || 'px',
			scale: style.scale || 1,
			showUnit: style.showUnit !== false,
			showBackground: style.showBackground !== false,
			backgroundColor: style.backgroundColor || '#ffffff',
			precision: style.precision !== undefined ? style.precision : 0,
			toleranceType: style.toleranceType || 'none',
			text: '', // Empty = auto-calculate
			visible: true,
			locked: false,
			opacity: 1,
			name: 'Dimension'
		}, style );
	}

	/**
	 * Start angle dimension tool - phase 1: place arm1 endpoint
	 * Uses 3-click workflow: arm1 → vertex → arm2
	 * Click 1 places arm1 endpoint, mouse follows to show preview line.
	 * Click 2 places vertex, mouse follows to show second arm preview.
	 * Click 3 places arm2 endpoint and finalizes the angle dimension.
	 *
	 * @param {Object} point - Starting point (arm1 endpoint position)
	 * @param {Object} style - Style options
	 */
	startAngleDimensionTool( point, style ) {
		this._angleDimensionPhase = 1;
		this.tempLayer = withTolerances( {
			type: 'angleDimension',
			// Arm1 endpoint placed at first click
			ax: point.x,
			ay: point.y,
			// Vertex and arm2 start at same point; will be set by clicks 2 and 3
			cx: point.x,
			cy: point.y,
			bx: point.x,
			by: point.y,
			stroke: style.stroke || style.color || '#000000',
			strokeWidth: style.strokeWidth || 1,
			fontSize: style.fontSize || 12,
			fontFamily: style.fontFamily || 'Arial, sans-serif',
			color: style.color || '#000000',
			arcRadius: style.arcRadius || 40,
			endStyle: style.endStyle || 'arrow',
			textPosition: style.textPosition || 'center',
			extensionLength: style.extensionLength || 10,
			extensionGap: style.extensionGap || 3,
			arrowSize: style.arrowSize || 8,
			tickSize: style.tickSize || 6,
			showBackground: style.showBackground !== false,
			backgroundColor: style.backgroundColor || '#ffffff',
			precision: style.precision !== undefined ? style.precision : 1,
			reflexAngle: style.reflexAngle || false,
			textOffset: style.textOffset || 0,
			toleranceType: style.toleranceType || 'none',
			textDirection: style.textDirection || 'auto',
			text: '', // Empty = auto-calculate angle
			visible: true,
			locked: false,
			opacity: 1,
			name: 'Angle'
		}, style );
	}

	/**
	 * Finish drawing operation and create layer
	 * Overridden to support multi-phase angle dimension tool
	 *
	 * @param {Object} point - Final mouse position {x, y}
	 * @param {string} currentTool - Current tool name
	 * @return {Object|null} Layer data if valid and complete, null if mid-phase or invalid
	 */
	finishDrawing ( point, currentTool ) {
		// Handle multi-phase angle dimension (3-click: arm1 → vertex → arm2)
		if ( currentTool === 'angleDimension' && this.tempLayer ) {
			if ( this._angleDimensionPhase === 1 ) {
				// Phase 1 complete: vertex placed (click 2)
				this.tempLayer.cx = point.x;
				this.tempLayer.cy = point.y;
				// Set bx/by to vertex so the preview starts from there
				this.tempLayer.bx = point.x;
				this.tempLayer.by = point.y;
				this._angleDimensionPhase = 2;
				this.isDrawing = false;
				// Return null but keep tempLayer alive for phase 2
				return null;
			} else if ( this._angleDimensionPhase === 2 ) {
				// Phase 2 complete: arm2 endpoint set (click 3), finalize
				this.tempLayer.bx = point.x;
				this.tempLayer.by = point.y;
				this._angleDimensionPhase = 0;
				this.isDrawing = false;
				const layerData = this.tempLayer;
				this.tempLayer = null;
				if ( !this.isValidShape( layerData ) ) {
					return null;
				}
				return layerData;
			}
		}

		this.isDrawing = false;

		// Finish drawing and create layer
		const layerData = this.createLayerFromDrawing( point );

		// Clean up
		this.tempLayer = null;

		return layerData;
	}

	/**
	 * Check if the angle dimension tool is in a multi-phase drawing operation
	 *
	 * @return {boolean} True if mid-phase
	 */
	isAngleDimensionInProgress() {
		return this._angleDimensionPhase === 1 || this._angleDimensionPhase === 2;
	}

	/**
	 * Cancel a multi-phase angle dimension drawing
	 */
	cancelAngleDimension() {
		this._angleDimensionPhase = 0;
		this.tempLayer = null;
		this.isDrawing = false;
	}

	/**
	 * Start circle tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startCircleTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'circle',
			x: point.x,
			y: point.y,
			radius: 0,
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor
		};
	}

	/**
	 * Start ellipse tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startEllipseTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'ellipse',
			x: point.x,
			y: point.y,
			radiusX: 0,
			radiusY: 0,
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor
		};
	}

	/**
	 * Start polygon tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startPolygonTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'polygon',
			x: point.x,
			y: point.y,
			radius: 0,
			sides: 6, // Default hexagon
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor
		};
	}

	/**
	 * Start star tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startStarTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'star',
			x: point.x,
			y: point.y,
			radius: 0,
			outerRadius: 0,
			innerRadius: 0,
			points: 5, // Default 5-pointed star
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor
		};
	}

	/**
	 * Start line tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startLineTool ( point, style ) {
		this.tempLayer = {
			type: 'line',
			x1: point.x,
			y1: point.y,
			x2: point.x,
			y2: point.y,
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2
		};
	}

	/**
	 * Start arrow tool
	 *
	 * @param {Object} point - Starting point
	 * @param {Object} style - Style options
	 */
	startArrowTool ( point, style ) {
		const fillColor = ( style && style.fill !== undefined && style.fill !== null ) ?
			style.fill : 'transparent';
		this.tempLayer = {
			type: 'arrow',
			x1: point.x,
			y1: point.y,
			x2: point.x,
			y2: point.y,
			stroke: style.color || '#000000',
			strokeWidth: style.strokeWidth || 2,
			fill: fillColor,
			arrowSize: style.arrowSize !== undefined ? style.arrowSize : 10,
			arrowStyle: style.arrowStyle || 'single',
			arrowhead: style.arrowhead || 'arrow'
		};
		for ( const key of [ 'arrowHeadType', 'headScale', 'tailWidth', 'tailWidthPercent', 'inheritedTailPercent' ] ) {
			if ( style[ key ] !== undefined ) {
				this.tempLayer[ key ] = style[ key ];
			}
		}
		window.ArrowGeometry.convertTail( this.tempLayer );
	}

	// ========== Preview and creation methods ==========

	/**
	 * Update the temp layer preview based on current mouse point
	 *
	 * @param {Object} point - Current mouse position
	 */
	updatePreview ( point ) {
		if ( !this.tempLayer ) {
			return;
		}

		let dx, dy;

		// Update temp layer geometry based on type
		switch ( this.tempLayer.type ) {
			case 'rectangle':
			case 'textbox':
			case 'callout':
				this.tempLayer.width = point.x - this.tempLayer.x;
				this.tempLayer.height = point.y - this.tempLayer.y;
				break;
			case 'circle':
				dx = point.x - this.tempLayer.x;
				dy = point.y - this.tempLayer.y;
				this.tempLayer.radius = Math.sqrt( dx * dx + dy * dy );
				break;
			case 'ellipse':
				// Ellipse center should be midpoint between start and current point
				// radiusX/radiusY are half the width/height
				this.tempLayer.radiusX = Math.abs( point.x - this.startPoint.x ) / 2;
				this.tempLayer.radiusY = Math.abs( point.y - this.startPoint.y ) / 2;
				this.tempLayer.x = ( this.startPoint.x + point.x ) / 2;
				this.tempLayer.y = ( this.startPoint.y + point.y ) / 2;
				break;
			case 'polygon':
				dx = point.x - this.tempLayer.x;
				dy = point.y - this.tempLayer.y;
				this.tempLayer.radius = Math.sqrt( dx * dx + dy * dy );
				break;
			case 'star':
				dx = point.x - this.tempLayer.x;
				dy = point.y - this.tempLayer.y;
				this.tempLayer.outerRadius = Math.sqrt( dx * dx + dy * dy );
				this.tempLayer.radius = this.tempLayer.outerRadius;
				this.tempLayer.innerRadius = this.tempLayer.outerRadius * 0.5;
				break;
			case 'line':
				this.tempLayer.x2 = point.x;
				this.tempLayer.y2 = point.y;
				break;
			case 'arrow':
				this.tempLayer.x2 = point.x;
				this.tempLayer.y2 = point.y;
				break;
			case 'marker':
				// Dragging while placing a marker sets the arrow target position
				this.tempLayer.hasArrow = true;
				this.tempLayer.arrowX = point.x;
				this.tempLayer.arrowY = point.y;
				break;
			case 'dimension':
				// Dragging extends the dimension line endpoint
				this.tempLayer.x2 = point.x;
				this.tempLayer.y2 = point.y;
				break;
			case 'angleDimension':
				// 3-click flow: arm1 → vertex → arm2
				if ( this._angleDimensionPhase === 1 ) {
					// Phase 1: mouse tracks potential vertex position
					// Shows preview line from arm1 endpoint to cursor
					this.tempLayer.cx = point.x;
					this.tempLayer.cy = point.y;
					// Keep bx/by at vertex for cleaner preview
					this.tempLayer.bx = point.x;
					this.tempLayer.by = point.y;
				} else if ( this._angleDimensionPhase === 2 ) {
					// Phase 2: mouse tracks arm2 endpoint
					// Shows preview line from vertex to cursor
					this.tempLayer.bx = point.x;
					this.tempLayer.by = point.y;
					// Update arcRadius to match the distance to the third anchor
					const dx = point.x - this.tempLayer.cx;
					const dy = point.y - this.tempLayer.cy;
					this.tempLayer.arcRadius = Math.max( 10, Math.sqrt( dx * dx + dy * dy ) );
				}
				break;
			case 'path':
				// Add point to path for pen tool
				// Cap at 1000 points to match server-side limit
				if ( this.tempLayer.points.length < 1000 ) {
					this.tempLayer.points.push( point );
				} else if ( !this._pathLimitWarned ) {
					this._pathLimitWarned = true;
					if ( typeof mw !== 'undefined' && mw.notify ) {
						mw.notify(
							mw.message( 'layers-validation-points-too-many', 1000 ).text(),
							{ type: 'warn', autoHideSeconds: 5 }
						);
					}
				}
				break;
		}
	}

	/**
	 * Draw the preview of the current temp layer
	 */
	drawPreview () {
		if ( !this.tempLayer ) {
			return;
		}

		// Delegate rendering to the canvas manager's renderer
		if ( this.canvasManager && this.canvasManager.renderer ) {
			this.canvasManager.renderer.drawLayer( this.tempLayer );

			// Draw angle dimension construction lines during the 3-click flow
			// (the renderer skips degenerate cases where arm2 = vertex)
			if ( this.tempLayer.type === 'angleDimension' && this._angleDimensionPhase > 0 ) {
				this._drawAngleDimensionPreview( this.tempLayer );
			}

			// For textbox with transparent stroke, draw a visible bounding box
			// so users can see what they're creating during the drag operation
			// (Callout has visible stroke so doesn't need this)
			if ( this.tempLayer.type === 'textbox' &&
				( !this.tempLayer.stroke || this.tempLayer.stroke === 'transparent' ||
				this.tempLayer.strokeWidth === 0 ) ) {
				this._drawPreviewBoundingBox( this.tempLayer );
			}
		}
	}

	/**
	 * Draw construction lines during angle dimension 3-click drawing.
	 * Phase 1: dashed line from arm1 endpoint to cursor (potential vertex).
	 * Phase 2: dashed lines from vertex to arm1 and from vertex to cursor (arm2).
	 *
	 * @private
	 * @param {Object} layer - The angle dimension temp layer
	 */
	_drawAngleDimensionPreview ( layer ) {
		const ctx = this.canvasManager.ctx;
		if ( !ctx ) {
			return;
		}

		const stroke = layer.stroke || '#000000';

		ctx.save();
		ctx.strokeStyle = stroke;
		ctx.lineWidth = Math.max( 1, layer.strokeWidth || 1 );
		ctx.setLineDash( [ 6, 4 ] );
		ctx.globalAlpha = 0.7;

		if ( this._angleDimensionPhase === 1 ) {
			// Phase 1: line from arm1 (ax,ay) to cursor position (cx,cy = potential vertex)
			ctx.beginPath();
			ctx.moveTo( layer.ax, layer.ay );
			ctx.lineTo( layer.cx, layer.cy );
			ctx.stroke();

			// Draw a small circle at arm1 (placed point)
			ctx.setLineDash( [] );
			ctx.beginPath();
			ctx.arc( layer.ax, layer.ay, 4, 0, 2 * Math.PI );
			ctx.stroke();
		} else if ( this._angleDimensionPhase === 2 ) {
			// Phase 2: line from vertex (cx,cy) to arm1 (ax,ay)
			ctx.beginPath();
			ctx.moveTo( layer.cx, layer.cy );
			ctx.lineTo( layer.ax, layer.ay );
			ctx.stroke();

			// Line from vertex (cx,cy) to arm2 cursor (bx,by)
			ctx.beginPath();
			ctx.moveTo( layer.cx, layer.cy );
			ctx.lineTo( layer.bx, layer.by );
			ctx.stroke();

			// Small circles at placed points (arm1 and vertex)
			ctx.setLineDash( [] );
			ctx.beginPath();
			ctx.arc( layer.ax, layer.ay, 4, 0, 2 * Math.PI );
			ctx.stroke();
			ctx.beginPath();
			ctx.arc( layer.cx, layer.cy, 4, 0, 2 * Math.PI );
			ctx.stroke();
		}

		ctx.restore();
	}

	/**
	 * Draw a dashed bounding box around a layer during drawing preview
	 *
	 * @private
	 * @param {Object} layer - The layer to draw bounds for
	 */
	_drawPreviewBoundingBox ( layer ) {
		const ctx = this.canvasManager.ctx;
		if ( !ctx ) {
			return;
		}

		const x = layer.x;
		const y = layer.y;
		const width = layer.width || 0;
		const height = layer.height || 0;

		ctx.save();
		ctx.strokeStyle = '#2196F3';
		ctx.lineWidth = 1;
		ctx.setLineDash( [ 4, 4 ] );
		ctx.strokeRect( x, y, width, height );
		ctx.setLineDash( [] );
		ctx.restore();
	}

	/**
	 * Create final layer data from the drawing operation
	 *
	 * @param {Object} point - Final mouse position
	 * @return {Object|null} Layer data or null if invalid
	 */
	createLayerFromDrawing ( point ) {
		if ( !this.tempLayer ) {
			return null;
		}

		const layer = this.tempLayer;
		this.tempLayer = null;

		let dx, dy;

		// Final adjustments based on tool type
		switch ( layer.type ) {
			case 'rectangle':
			case 'textbox':
			case 'callout':
				layer.width = Math.abs( point.x - layer.x );
				layer.height = Math.abs( point.y - layer.y );
				// Adjust origin if drawn right-to-left or bottom-to-top
				if ( point.x < layer.x ) {
					layer.x = point.x;
				}
				if ( point.y < layer.y ) {
					layer.y = point.y;
				}
				break;
			case 'circle':
				dx = point.x - layer.x;
				dy = point.y - layer.y;
				layer.radius = Math.sqrt( dx * dx + dy * dy );
				break;
			case 'ellipse':
				layer.radiusX = Math.abs( point.x - layer.x );
				layer.radiusY = Math.abs( point.y - layer.y );
				break;
			case 'polygon':
				dx = point.x - layer.x;
				dy = point.y - layer.y;
				layer.radius = Math.sqrt( dx * dx + dy * dy );
				break;
			case 'star':
				dx = point.x - layer.x;
				dy = point.y - layer.y;
				layer.outerRadius = Math.sqrt( dx * dx + dy * dy );
				layer.innerRadius = layer.outerRadius * 0.5;
				layer.radius = layer.outerRadius;
				break;
			case 'line':
				layer.x2 = point.x;
				layer.y2 = point.y;
				break;
			case 'arrow':
				layer.x2 = point.x;
				layer.y2 = point.y;
				break;
			case 'marker':
				// Marker position is already set; finalize arrow if dragged
				{
					const markerDx = point.x - layer.x;
					const markerDy = point.y - layer.y;
					const distance = Math.sqrt( markerDx * markerDx + markerDy * markerDy );
					// Only enable arrow if user dragged more than 20px
					if ( distance > 20 ) {
						layer.hasArrow = true;
						layer.arrowX = point.x;
						layer.arrowY = point.y;
					} else {
						layer.hasArrow = false;
					}
				}
				break;
			case 'dimension':
				// Finalize dimension endpoint
				layer.x2 = point.x;
				layer.y2 = point.y;
				break;
			case 'angleDimension':
				// Multi-phase finalization handled in finishDrawing (3-click: arm1 → vertex → arm2)
				if ( this._angleDimensionPhase === 1 ) {
					// Phase 1→2: set vertex position
					layer.cx = point.x;
					layer.cy = point.y;
				} else if ( this._angleDimensionPhase === 2 ) {
					// Phase 2→final: set arm2 endpoint
					layer.bx = point.x;
					layer.by = point.y;
				}
				break;
			case 'path':
				// Path is already complete
				break;
		}

		// Validate minimum size - don't create tiny shapes
		if ( !this.isValidShape( layer ) ) {
			return null;
		}

		return layer;
	}

	/**
	 * Check if a shape meets minimum size requirements
	 *
	 * @param {Object} layer - Layer data to validate
	 * @return {boolean} True if shape is valid size
	 */
	isValidShape ( layer ) {
		switch ( layer.type ) {
			case 'rectangle':
			case 'textbox':
			case 'callout':
				return Math.abs( layer.width ) >= this.MIN_SHAPE_SIZE &&
					Math.abs( layer.height ) >= this.MIN_SHAPE_SIZE;

			case 'circle':
			case 'polygon':
				return layer.radius >= this.MIN_SHAPE_SIZE;

			case 'ellipse':
				return layer.radiusX >= this.MIN_SHAPE_SIZE &&
					layer.radiusY >= this.MIN_SHAPE_SIZE;

			case 'star':
				return layer.outerRadius >= this.MIN_SHAPE_SIZE;

			case 'line':
			case 'arrow': {
				const length = Math.sqrt(
					Math.pow( layer.x2 - layer.x1, 2 ) +
					Math.pow( layer.y2 - layer.y1, 2 )
				);
				return length >= this.MIN_LINE_LENGTH;
			}

			case 'dimension': {
				const dimLength = Math.sqrt(
					Math.pow( layer.x2 - layer.x1, 2 ) +
					Math.pow( layer.y2 - layer.y1, 2 )
				);
				// Dimensions need a minimum length to be useful
				return dimLength >= this.MIN_LINE_LENGTH;
			}

			case 'angleDimension': {
				// Require both arms to have minimum length from vertex
				const arm1Len = Math.sqrt(
					Math.pow( ( layer.ax || 0 ) - ( layer.cx || 0 ), 2 ) +
					Math.pow( ( layer.ay || 0 ) - ( layer.cy || 0 ), 2 )
				);
				const arm2Len = Math.sqrt(
					Math.pow( ( layer.bx || 0 ) - ( layer.cx || 0 ), 2 ) +
					Math.pow( ( layer.by || 0 ) - ( layer.cy || 0 ), 2 )
				);
				return arm1Len >= this.MIN_LINE_LENGTH && arm2Len >= this.MIN_LINE_LENGTH;
			}

			case 'path':
				return layer.points && layer.points.length >= this.MIN_PATH_POINTS;

			case 'marker':
				// Markers are always valid (single click creates them)
				return true;

			default:
				return true;
		}
	}

	// ========== Cursor management ==========

	/**
	 * Get the appropriate cursor for a tool
	 *
	 * @param {string} tool - Tool name
	 * @return {string} CSS cursor value
	 */
	getToolCursor ( tool ) {
		switch ( tool ) {
			case 'pen':
			case 'rectangle':
			case 'textbox':
			case 'callout':
			case 'circle':
			case 'ellipse':
			case 'polygon':
			case 'freeform':
			case 'star':
			case 'line':
			case 'arrow':
			case 'marker':
			case 'dimension':
			case 'angleDimension':
				return 'crosshair';
			case 'text':
				return 'text';
			default:
				return 'default';
		}
	}

	/**
	 * Check if a tool is a drawing tool
	 *
	 * @param {string} tool - Tool name
	 * @return {boolean} True if tool creates shapes
	 */
	isDrawingTool ( tool ) {
		const drawingTools = [
			'text', 'textbox', 'callout', 'pen', 'rectangle', 'circle',
			'ellipse', 'polygon', 'star', 'line', 'arrow', 'marker', 'dimension',
			'angleDimension'
		];
		return drawingTools.includes( tool );
	}

	/**
	 * Clean up resources
	 */
	destroy() {
		this.tempLayer = null;
		this.isDrawing = false;
		this.canvasManager = null;
	}
}

	// Export to window.Layers namespace (preferred)
	if ( typeof window !== 'undefined' ) {
		window.Layers = window.Layers || {};
		window.Layers.Canvas = window.Layers.Canvas || {};
		window.Layers.Canvas.DrawingController = DrawingController;
	}

	// Export for Node.js/Jest testing
	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = DrawingController;
	}
}() );
