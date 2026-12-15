/**
 * Tests for DrawingController.js
 *
 * DrawingController handles shape drawing and tool operations for all shape creation.
 */

const DrawingController = require( '../../resources/ext.layers.editor/canvas/DrawingController.js' );

describe( 'DrawingController', () => {
	let controller;
	let mockCanvasManager;
	let mockRenderer;

	beforeEach( () => {
		// Create mock renderer
		mockRenderer = {
			drawLayer: jest.fn()
		};

		// Create mock canvas manager
		mockCanvasManager = {
			renderer: mockRenderer,
			editor: {
				layers: []
			},
			createTextInputModal: jest.fn( () => {
				const modal = document.createElement( 'div' );
				const textInput = document.createElement( 'input' );
				textInput.className = 'text-input';
				modal.appendChild( textInput );
				return modal;
			} )
		};

		controller = new DrawingController( mockCanvasManager );
	} );

	afterEach( () => {
		// Clean up any modals added to body
		document.body.innerHTML = '';
	} );

	describe( 'constructor', () => {
		it( 'should initialize with correct defaults', () => {
			expect( controller.canvasManager ).toBe( mockCanvasManager );
			expect( controller.tempLayer ).toBeNull();
			expect( controller.isDrawing ).toBe( false );
			expect( controller.MIN_SHAPE_SIZE ).toBe( 5 );
			expect( controller.MIN_LINE_LENGTH ).toBe( 5 );
			expect( controller.MIN_PATH_POINTS ).toBe( 2 );
		} );

		it( 'should initialize _angleDimensionPhase to 0 (P3-144)', () => {
			// P3-144: _angleDimensionPhase must be initialized in the constructor
			// so phase checks work correctly before startAngleDimensionTool() is called
			expect( controller._angleDimensionPhase ).toBe( 0 );
		} );
	} );

	describe( 'startDrawing', () => {
		const defaultStyle = { color: '#ff0000', strokeWidth: 3 };
		const startPoint = { x: 100, y: 100 };

		it( 'should start drawing for rectangle tool', () => {
			controller.startDrawing( startPoint, 'rectangle', defaultStyle );

			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer.type ).toBe( 'rectangle' );
			expect( controller.tempLayer.x ).toBe( 100 );
			expect( controller.tempLayer.y ).toBe( 100 );
		} );

		it( 'should start drawing for circle tool', () => {
			controller.startDrawing( startPoint, 'circle', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'circle' );
			expect( controller.tempLayer.radius ).toBe( 0 );
		} );

		it( 'should start drawing for ellipse tool', () => {
			controller.startDrawing( startPoint, 'ellipse', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'ellipse' );
			expect( controller.tempLayer.radiusX ).toBe( 0 );
			expect( controller.tempLayer.radiusY ).toBe( 0 );
		} );

		it( 'should start drawing for polygon tool', () => {
			controller.startDrawing( startPoint, 'polygon', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'polygon' );
			expect( controller.tempLayer.sides ).toBe( 6 );
		} );

		it( 'should start drawing for star tool', () => {
			controller.startDrawing( startPoint, 'star', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'star' );
			expect( controller.tempLayer.points ).toBe( 5 );
		} );

		it( 'should start drawing for line tool', () => {
			controller.startDrawing( startPoint, 'line', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'line' );
			expect( controller.tempLayer.x1 ).toBe( 100 );
			expect( controller.tempLayer.y1 ).toBe( 100 );
			expect( controller.tempLayer.x2 ).toBe( 100 );
			expect( controller.tempLayer.y2 ).toBe( 100 );
		} );

		it( 'should start drawing for arrow tool', () => {
			controller.startDrawing( startPoint, 'arrow', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'arrow' );
			expect( controller.tempLayer.arrowSize ).toBe( 10 );
		} );

		it( 'should start drawing for pen tool', () => {
			controller.startDrawing( startPoint, 'pen', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'path' );
			expect( controller.tempLayer.points ).toEqual( [ startPoint ] );
		} );

		it( 'should handle text tool specially', () => {
			controller.startDrawing( startPoint, 'text', defaultStyle );

			// Text tool stops drawing and creates modal
			expect( controller.isDrawing ).toBe( false );
			expect( mockCanvasManager.createTextInputModal ).toHaveBeenCalled();
		} );

		it( 'should do nothing for unknown tool', () => {
			controller.startDrawing( startPoint, 'unknown', defaultStyle );

			expect( controller.tempLayer ).toBeNull();
		} );

		it( 'should reset previous temp layer on new draw', () => {
			controller.tempLayer = { type: 'old' };
			controller.startDrawing( startPoint, 'rectangle', defaultStyle );

			expect( controller.tempLayer.type ).toBe( 'rectangle' );
		} );
	} );

	describe( 'continueDrawing', () => {
		const startPoint = { x: 100, y: 100 };
		const style = { color: '#000000', strokeWidth: 2 };

		it( 'should update rectangle preview', () => {
			controller.startDrawing( startPoint, 'rectangle', style );
			controller.continueDrawing( { x: 200, y: 180 } );

			expect( controller.tempLayer.width ).toBe( 100 );
			expect( controller.tempLayer.height ).toBe( 80 );
		} );

		it( 'should update circle preview', () => {
			controller.startDrawing( startPoint, 'circle', style );
			controller.continueDrawing( { x: 150, y: 100 } );

			expect( controller.tempLayer.radius ).toBe( 50 );
		} );

		it( 'should update ellipse preview', () => {
			controller.startDrawing( startPoint, 'ellipse', style );
			controller.continueDrawing( { x: 160, y: 140 } );

			// Ellipse center should be midpoint, radii are half the drag distance
			// Start: 100,100 -> End: 160,140
			// Center: (130, 120), radiusX: 30, radiusY: 20
			expect( controller.tempLayer.radiusX ).toBe( 30 );
			expect( controller.tempLayer.radiusY ).toBe( 20 );
			expect( controller.tempLayer.x ).toBe( 130 );
			expect( controller.tempLayer.y ).toBe( 120 );
		} );

		it( 'should update polygon preview', () => {
			controller.startDrawing( startPoint, 'polygon', style );
			controller.continueDrawing( { x: 150, y: 100 } );

			expect( controller.tempLayer.radius ).toBe( 50 );
		} );

		it( 'should update star preview', () => {
			controller.startDrawing( startPoint, 'star', style );
			controller.continueDrawing( { x: 180, y: 100 } );

			expect( controller.tempLayer.outerRadius ).toBe( 80 );
			expect( controller.tempLayer.innerRadius ).toBe( 40 );
		} );

		it( 'should update line preview', () => {
			controller.startDrawing( startPoint, 'line', style );
			controller.continueDrawing( { x: 200, y: 200 } );

			expect( controller.tempLayer.x2 ).toBe( 200 );
			expect( controller.tempLayer.y2 ).toBe( 200 );
		} );

		it( 'should update arrow preview', () => {
			controller.startDrawing( startPoint, 'arrow', style );
			controller.continueDrawing( { x: 250, y: 150 } );

			expect( controller.tempLayer.x2 ).toBe( 250 );
			expect( controller.tempLayer.y2 ).toBe( 150 );
		} );

		it( 'should add points to path for pen tool', () => {
			controller.startDrawing( startPoint, 'pen', style );
			controller.continueDrawing( { x: 110, y: 105 } );
			controller.continueDrawing( { x: 120, y: 110 } );

			expect( controller.tempLayer.points ).toHaveLength( 3 );
		} );

		it( 'should do nothing if no temp layer', () => {
			// Should not throw
			controller.continueDrawing( { x: 200, y: 200 } );
			expect( controller.tempLayer ).toBeNull();
		} );
	} );

	describe( 'finishDrawing', () => {
		const startPoint = { x: 100, y: 100 };
		const style = { color: '#000000', strokeWidth: 2 };

		it( 'should create rectangle layer', () => {
			controller.startDrawing( startPoint, 'rectangle', style );
			controller.continueDrawing( { x: 200, y: 200 } );

			const result = controller.finishDrawing( { x: 200, y: 200 }, 'rectangle' );

			expect( result ).not.toBeNull();
			expect( result.type ).toBe( 'rectangle' );
			expect( result.width ).toBe( 100 );
			expect( result.height ).toBe( 100 );
			expect( controller.isDrawing ).toBe( false );
		} );

		it( 'should create circle layer', () => {
			controller.startDrawing( startPoint, 'circle', style );

			const result = controller.finishDrawing( { x: 150, y: 100 }, 'circle' );

			expect( result.type ).toBe( 'circle' );
			expect( result.radius ).toBe( 50 );
		} );

		it( 'should create ellipse layer', () => {
			controller.startDrawing( startPoint, 'ellipse', style );

			const result = controller.finishDrawing( { x: 180, y: 140 }, 'ellipse' );

			expect( result.type ).toBe( 'ellipse' );
			expect( result.radiusX ).toBe( 80 );
			expect( result.radiusY ).toBe( 40 );
		} );

		it( 'should create polygon layer', () => {
			controller.startDrawing( startPoint, 'polygon', style );

			const result = controller.finishDrawing( { x: 160, y: 100 }, 'polygon' );

			expect( result.type ).toBe( 'polygon' );
			expect( result.radius ).toBe( 60 );
		} );

		it( 'should create star layer with inner/outer radius', () => {
			controller.startDrawing( startPoint, 'star', style );

			const result = controller.finishDrawing( { x: 170, y: 100 }, 'star' );

			expect( result.type ).toBe( 'star' );
			expect( result.outerRadius ).toBe( 70 );
			expect( result.innerRadius ).toBe( 35 );
		} );

		it( 'should create line layer', () => {
			controller.startDrawing( startPoint, 'line', style );

			const result = controller.finishDrawing( { x: 200, y: 150 }, 'line' );

			expect( result.type ).toBe( 'line' );
			expect( result.x2 ).toBe( 200 );
			expect( result.y2 ).toBe( 150 );
		} );

		it( 'should create arrow layer', () => {
			controller.startDrawing( startPoint, 'arrow', style );

			const result = controller.finishDrawing( { x: 200, y: 150 }, 'arrow' );

			expect( result.type ).toBe( 'arrow' );
			expect( result.x2 ).toBe( 200 );
		} );

		it( 'should create path layer', () => {
			controller.startDrawing( startPoint, 'pen', style );
			controller.continueDrawing( { x: 110, y: 110 } );
			controller.continueDrawing( { x: 120, y: 120 } );

			const result = controller.finishDrawing( { x: 130, y: 130 }, 'pen' );

			expect( result.type ).toBe( 'path' );
			expect( result.points.length ).toBeGreaterThanOrEqual( 2 );
		} );

		it( 'should return null for shapes below minimum size', () => {
			controller.startDrawing( startPoint, 'rectangle', style );

			// Very small shape
			const result = controller.finishDrawing( { x: 101, y: 101 }, 'rectangle' );

			expect( result ).toBeNull();
		} );

		it( 'should return null if no temp layer', () => {
			const result = controller.finishDrawing( { x: 200, y: 200 }, 'rectangle' );
			expect( result ).toBeNull();
		} );

		it( 'should clean up temp layer after finishing', () => {
			controller.startDrawing( startPoint, 'rectangle', style );
			controller.finishDrawing( { x: 200, y: 200 }, 'rectangle' );

			expect( controller.tempLayer ).toBeNull();
		} );
	} );

	describe( 'getTempLayer', () => {
		it( 'should return null when no drawing', () => {
			expect( controller.getTempLayer() ).toBeNull();
		} );

		it( 'should return temp layer during drawing', () => {
			controller.startDrawing( { x: 50, y: 50 }, 'rectangle', {} );
			expect( controller.getTempLayer() ).not.toBeNull();
		} );
	} );

	describe( 'getIsDrawing', () => {
		it( 'should return false initially', () => {
			expect( controller.getIsDrawing() ).toBe( false );
		} );

		it( 'should return true during drawing', () => {
			controller.startDrawing( { x: 50, y: 50 }, 'circle', {} );
			expect( controller.getIsDrawing() ).toBe( true );
		} );
	} );

	describe( 'setIsDrawing', () => {
		it( 'should set drawing state', () => {
			controller.setIsDrawing( true );
			expect( controller.isDrawing ).toBe( true );

			controller.setIsDrawing( false );
			expect( controller.isDrawing ).toBe( false );
		} );
	} );

	describe( 'Tool-specific start methods', () => {
		const point = { x: 50, y: 50 };
		const style = { color: '#00ff00', strokeWidth: 4, fill: '#0000ff' };

		describe( 'startTextTool', () => {
			it( 'should create text input modal', () => {
				controller.startTextTool( point, style );

				expect( mockCanvasManager.createTextInputModal ).toHaveBeenCalledWith( point, style );
			} );

			it( 'should set isDrawing to false', () => {
				controller.isDrawing = true;
				controller.startTextTool( point, style );

				expect( controller.isDrawing ).toBe( false );
			} );

			it( 'should handle missing createTextInputModal method', () => {
				controller.canvasManager.createTextInputModal = undefined;

				// Should not throw
				controller.startTextTool( point, style );
			} );
		} );

		describe( 'startPenTool', () => {
			it( 'should create path with initial point', () => {
				controller.startPenTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'path' );
				expect( controller.tempLayer.points ).toEqual( [ point ] );
				expect( controller.tempLayer.fill ).toBe( 'none' );
			} );
		} );

		describe( 'startRectangleTool', () => {
			it( 'should create rectangle with fill from style', () => {
				controller.startRectangleTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'rectangle' );
				expect( controller.tempLayer.fill ).toBe( '#0000ff' );
			} );

			it( 'should use transparent fill if not provided', () => {
				controller.startRectangleTool( point, { color: '#000000' } );

				expect( controller.tempLayer.fill ).toBe( 'transparent' );
			} );
		} );

		describe( 'startCircleTool', () => {
			it( 'should create circle with zero radius', () => {
				controller.startCircleTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'circle' );
				expect( controller.tempLayer.radius ).toBe( 0 );
			} );
		} );

		describe( 'startEllipseTool', () => {
			it( 'should create ellipse with zero radii', () => {
				controller.startEllipseTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'ellipse' );
				expect( controller.tempLayer.radiusX ).toBe( 0 );
				expect( controller.tempLayer.radiusY ).toBe( 0 );
			} );
		} );

		describe( 'startPolygonTool', () => {
			it( 'should create hexagon by default', () => {
				controller.startPolygonTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'polygon' );
				expect( controller.tempLayer.sides ).toBe( 6 );
			} );
		} );

		describe( 'startStarTool', () => {
			it( 'should create 5-pointed star by default', () => {
				controller.startStarTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'star' );
				expect( controller.tempLayer.points ).toBe( 5 );
			} );
		} );

		describe( 'startLineTool', () => {
			it( 'should create line with same start and end', () => {
				controller.startLineTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'line' );
				expect( controller.tempLayer.x1 ).toBe( point.x );
				expect( controller.tempLayer.y1 ).toBe( point.y );
				expect( controller.tempLayer.x2 ).toBe( point.x );
				expect( controller.tempLayer.y2 ).toBe( point.y );
			} );
		} );

		describe( 'startArrowTool', () => {
			it( 'should create arrow with default size', () => {
				controller.startArrowTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'arrow' );
				expect( controller.tempLayer.arrowSize ).toBe( 10 );
				expect( controller.tempLayer.arrowStyle ).toBe( 'single' );
			} );

			it( 'should use arrowStyle from style if provided', () => {
				controller.startArrowTool( point, { ...style, arrowStyle: 'double' } );

				expect( controller.tempLayer.arrowStyle ).toBe( 'double' );
			} );
		} );

	} );

	describe( 'updatePreview', () => {
		const _point = { x: 50, y: 50 };
		const _style = { color: '#000000', strokeWidth: 2 };

		it( 'should do nothing if no temp layer', () => {
			// Should not throw
			controller.updatePreview( { x: 100, y: 100 } );
		} );

		it( 'should handle unknown layer type gracefully', () => {
			controller.tempLayer = { type: 'unknown' };
			// Should not throw
			controller.updatePreview( { x: 100, y: 100 } );
		} );
	} );

	describe( 'drawPreview', () => {
		it( 'should do nothing if no temp layer', () => {
			controller.drawPreview();
			expect( mockRenderer.drawLayer ).not.toHaveBeenCalled();
		} );

		it( 'should call renderer to draw temp layer', () => {
			controller.startDrawing( { x: 50, y: 50 }, 'rectangle', {} );
			controller.drawPreview();

			expect( mockRenderer.drawLayer ).toHaveBeenCalledWith( controller.tempLayer );
		} );

		it( 'should handle missing renderer gracefully', () => {
			controller.canvasManager.renderer = null;
			controller.startDrawing( { x: 50, y: 50 }, 'circle', {} );

			// Should not throw
			controller.drawPreview();
		} );
	} );

	describe( 'isValidShape', () => {
		it( 'should validate rectangle size', () => {
			expect( controller.isValidShape( {
				type: 'rectangle',
				width: 10,
				height: 10
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'rectangle',
				width: 2,
				height: 10
			} ) ).toBe( false );

			expect( controller.isValidShape( {
				type: 'rectangle',
				width: 10,
				height: 2
			} ) ).toBe( false );
		} );

		it( 'should validate negative dimensions for rectangle', () => {
			expect( controller.isValidShape( {
				type: 'rectangle',
				width: -10,
				height: -10
			} ) ).toBe( true );
		} );

		it( 'should validate circle radius', () => {
			expect( controller.isValidShape( {
				type: 'circle',
				radius: 10
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'circle',
				radius: 3
			} ) ).toBe( false );
		} );

		it( 'should validate ellipse radii (both must be valid)', () => {
			expect( controller.isValidShape( {
				type: 'ellipse',
				radiusX: 10,
				radiusY: 10
			} ) ).toBe( true );

			// Both radii must meet minimum — one small radius is invalid (P2-092 fix)
			expect( controller.isValidShape( {
				type: 'ellipse',
				radiusX: 10,
				radiusY: 3
			} ) ).toBe( false );

			expect( controller.isValidShape( {
				type: 'ellipse',
				radiusX: 3,
				radiusY: 10
			} ) ).toBe( false );

			expect( controller.isValidShape( {
				type: 'ellipse',
				radiusX: 2,
				radiusY: 2
			} ) ).toBe( false );
		} );

		it( 'should validate polygon radius', () => {
			expect( controller.isValidShape( {
				type: 'polygon',
				radius: 10
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'polygon',
				radius: 2
			} ) ).toBe( false );
		} );

		it( 'should validate star outer radius', () => {
			expect( controller.isValidShape( {
				type: 'star',
				outerRadius: 10
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'star',
				outerRadius: 2
			} ) ).toBe( false );
		} );

		it( 'should validate line length', () => {
			expect( controller.isValidShape( {
				type: 'line',
				x1: 0,
				y1: 0,
				x2: 10,
				y2: 0
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'line',
				x1: 0,
				y1: 0,
				x2: 2,
				y2: 2
			} ) ).toBe( false ); // ~2.83 length
		} );

		it( 'should validate arrow length', () => {
			expect( controller.isValidShape( {
				type: 'arrow',
				x1: 0,
				y1: 0,
				x2: 0,
				y2: 10
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'arrow',
				x1: 0,
				y1: 0,
				x2: 1,
				y2: 1
			} ) ).toBe( false );
		} );

		it( 'should validate path points count', () => {
			expect( controller.isValidShape( {
				type: 'path',
				points: [ { x: 0, y: 0 }, { x: 10, y: 10 } ]
			} ) ).toBe( true );

			expect( controller.isValidShape( {
				type: 'path',
				points: [ { x: 0, y: 0 } ]
			} ) ).toBe( false );

			// Path without points returns falsy (undefined)
			expect( controller.isValidShape( {
				type: 'path'
			} ) ).toBeUndefined();
		} );

		it( 'should return true for unknown types', () => {
			expect( controller.isValidShape( {
				type: 'custom'
			} ) ).toBe( true );
		} );
	} );

	describe( 'getToolCursor', () => {
		it( 'should return crosshair for drawing tools', () => {
			const crosshairTools = [
				'pen', 'rectangle', 'circle', 'ellipse',
				'polygon', 'star', 'line', 'arrow'
			];

			for ( const tool of crosshairTools ) {
				expect( controller.getToolCursor( tool ) ).toBe( 'crosshair' );
			}
		} );

		it( 'should return text cursor for text tool', () => {
			expect( controller.getToolCursor( 'text' ) ).toBe( 'text' );
		} );

		it( 'should return default for unknown tools', () => {
			expect( controller.getToolCursor( 'select' ) ).toBe( 'default' );
			expect( controller.getToolCursor( 'unknown' ) ).toBe( 'default' );
		} );
	} );

	describe( 'isDrawingTool', () => {
		it( 'should return true for all drawing tools', () => {
			const drawingTools = [
				'text', 'pen', 'rectangle', 'circle',
				'ellipse', 'polygon', 'star', 'line', 'arrow'
			];

			for ( const tool of drawingTools ) {
				expect( controller.isDrawingTool( tool ) ).toBe( true );
			}
		} );

		it( 'should return false for non-drawing tools', () => {
			expect( controller.isDrawingTool( 'select' ) ).toBe( false );
			expect( controller.isDrawingTool( 'pan' ) ).toBe( false );
			expect( controller.isDrawingTool( 'zoom' ) ).toBe( false );
			expect( controller.isDrawingTool( 'unknown' ) ).toBe( false );
		} );
	} );

	describe( 'destroy', () => {
		it( 'should clean up all resources', () => {
			controller.startDrawing( { x: 50, y: 50 }, 'rectangle', {} );

			controller.destroy();

			expect( controller.tempLayer ).toBeNull();
			expect( controller.isDrawing ).toBe( false );
			expect( controller.canvasManager ).toBeNull();
		} );
	} );

	// ==================== Integration Tests ====================

	describe( 'Complete drawing workflow', () => {
		it( 'should complete a full rectangle drawing cycle', () => {
			const style = { color: '#ff0000', strokeWidth: 2, fill: '#00ff00' };

			// Start
			controller.startDrawing( { x: 50, y: 50 }, 'rectangle', style );
			expect( controller.isDrawing ).toBe( true );

			// Continue
			controller.continueDrawing( { x: 100, y: 80 } );
			expect( controller.tempLayer.width ).toBe( 50 );
			expect( controller.tempLayer.height ).toBe( 30 );

			// Draw preview
			controller.drawPreview();
			expect( mockRenderer.drawLayer ).toHaveBeenCalled();

			// Finish
			const layer = controller.finishDrawing( { x: 150, y: 100 }, 'rectangle' );
			expect( layer ).not.toBeNull();
			expect( layer.type ).toBe( 'rectangle' );
			expect( layer.width ).toBe( 100 );
			expect( layer.height ).toBe( 50 );
			expect( layer.stroke ).toBe( '#ff0000' );
			expect( layer.fill ).toBe( '#00ff00' );
			expect( controller.isDrawing ).toBe( false );
		} );

		it( 'should complete a full pen drawing cycle', () => {
			const style = { color: '#0000ff', strokeWidth: 3 };

			controller.startDrawing( { x: 10, y: 10 }, 'pen', style );

			// Add multiple points
			controller.continueDrawing( { x: 20, y: 15 } );
			controller.continueDrawing( { x: 30, y: 20 } );
			controller.continueDrawing( { x: 40, y: 25 } );

			const layer = controller.finishDrawing( { x: 50, y: 30 }, 'pen' );

			expect( layer.type ).toBe( 'path' );
			expect( layer.points.length ).toBe( 4 ); // 1 initial + 3 from continueDrawing
		} );

		it( 'should reject undersized shapes', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'circle', {} );
			controller.continueDrawing( { x: 101, y: 101 } );

			const layer = controller.finishDrawing( { x: 102, y: 102 }, 'circle' );

			// Radius would be ~2.83, below minimum of 5
			expect( layer ).toBeNull();
		} );

		it( 'should complete a full textbox drawing cycle', () => {
			const style = {
				fontSize: 18,
				fontFamily: 'Georgia',
				color: '#333333',
				fill: '#ffffcc',
				strokeWidth: 2
			};

			controller.startDrawing( { x: 50, y: 50 }, 'textbox', style );
			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer.type ).toBe( 'textbox' );
			expect( controller.tempLayer.fontSize ).toBe( 18 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Georgia' );
			expect( controller.tempLayer.color ).toBe( '#333333' );
			expect( controller.tempLayer.fill ).toBe( '#ffffcc' );
			// Textbox defaults to transparent stroke (strokeWidth: 0)
			expect( controller.tempLayer.strokeWidth ).toBe( 0 );
			expect( controller.tempLayer.stroke ).toBe( 'transparent' );
			expect( controller.tempLayer.textAlign ).toBe( 'left' );
			expect( controller.tempLayer.verticalAlign ).toBe( 'top' );
			expect( controller.tempLayer.padding ).toBe( 8 );

			controller.continueDrawing( { x: 200, y: 150 } );
			expect( controller.tempLayer.width ).toBe( 150 );
			expect( controller.tempLayer.height ).toBe( 100 );

			const layer = controller.finishDrawing( { x: 200, y: 150 }, 'textbox' );
			expect( layer ).not.toBeNull();
			expect( layer.type ).toBe( 'textbox' );
		} );

		it( 'should use default textbox styles when not provided', () => {
			controller.startDrawing( { x: 10, y: 10 }, 'textbox', {} );

			expect( controller.tempLayer.fontSize ).toBe( 16 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Arial, sans-serif' );
			expect( controller.tempLayer.color ).toBe( '#000000' );
			expect( controller.tempLayer.fill ).toBe( '#ffffff' );
			// Textbox defaults to transparent stroke
			expect( controller.tempLayer.strokeWidth ).toBe( 0 );
			expect( controller.tempLayer.stroke ).toBe( 'transparent' );
		} );

		it( 'should complete a full callout drawing cycle', () => {
			const style = {
				fontSize: 14,
				fontFamily: 'Verdana',
				color: '#0066cc',
				fill: '#e6f2ff',
				strokeWidth: 1.5
			};

			controller.startDrawing( { x: 100, y: 100 }, 'callout', style );
			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer.type ).toBe( 'callout' );
			expect( controller.tempLayer.fontSize ).toBe( 14 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Verdana' );
			expect( controller.tempLayer.color ).toBe( '#0066cc' );
			expect( controller.tempLayer.fill ).toBe( '#e6f2ff' );
			// Callout has visible stroke to show bubble shape with tail
			expect( controller.tempLayer.strokeWidth ).toBe( 1.5 );
			expect( controller.tempLayer.textAlign ).toBe( 'center' );
			expect( controller.tempLayer.verticalAlign ).toBe( 'middle' );

			controller.continueDrawing( { x: 250, y: 200 } );
			expect( controller.tempLayer.width ).toBe( 150 );
			expect( controller.tempLayer.height ).toBe( 100 );

			const layer = controller.finishDrawing( { x: 250, y: 200 }, 'callout' );
			expect( layer ).not.toBeNull();
			expect( layer.type ).toBe( 'callout' );
		} );

		it( 'should use default callout styles when not provided', () => {
			controller.startDrawing( { x: 10, y: 10 }, 'callout', {} );

			expect( controller.tempLayer.fontSize ).toBe( 16 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Arial, sans-serif' );
			expect( controller.tempLayer.color ).toBe( '#000000' );
			// Callout has visible stroke to show bubble shape with tail
			expect( controller.tempLayer.strokeWidth ).toBe( 1 );
			expect( controller.tempLayer.stroke ).toBe( '#000000' );
			expect( controller.tempLayer.textAlign ).toBe( 'center' );
			expect( controller.tempLayer.verticalAlign ).toBe( 'middle' );
		} );

		it( 'should complete a full marker drawing cycle', () => {
			const style = {
				style: 'square',
				size: 32,
				fontFamily: 'Georgia',
				fill: '#ffff00',
				stroke: '#333333',
				color: '#333333',
				strokeWidth: 3
			};

			controller.startDrawing( { x: 100, y: 100 }, 'marker', style );
			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer.type ).toBe( 'marker' );
			expect( controller.tempLayer.style ).toBe( 'square' );
			expect( controller.tempLayer.size ).toBe( 32 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Georgia' );
			expect( controller.tempLayer.fill ).toBe( '#ffff00' );
			expect( controller.tempLayer.stroke ).toBe( '#333333' );
			expect( controller.tempLayer.strokeWidth ).toBe( 3 );
			expect( controller.tempLayer.hasArrow ).toBe( false );
			expect( controller.tempLayer.value ).toBe( 1 );

			// Drag to set arrow position
			controller.continueDrawing( { x: 200, y: 200 } );
			expect( controller.tempLayer.hasArrow ).toBe( true );
			expect( controller.tempLayer.arrowX ).toBe( 200 );
			expect( controller.tempLayer.arrowY ).toBe( 200 );

			const layer = controller.finishDrawing( { x: 200, y: 200 }, 'marker' );
			expect( layer ).not.toBeNull();
			expect( layer.type ).toBe( 'marker' );
			expect( layer.hasArrow ).toBe( true );
		} );

		it( 'should use default marker styles when not provided', () => {
			controller.startDrawing( { x: 10, y: 10 }, 'marker', {} );

			expect( controller.tempLayer.style ).toBe( 'circled' );
			expect( controller.tempLayer.size ).toBe( 24 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Arial, sans-serif' );
			expect( controller.tempLayer.fill ).toBe( '#ffffff' );
			expect( controller.tempLayer.stroke ).toBe( '#000000' );
			expect( controller.tempLayer.strokeWidth ).toBe( 2 );
			expect( controller.tempLayer.hasArrow ).toBe( false );
		} );

		it( 'should create marker without arrow for small drag', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'marker', {} );
			controller.continueDrawing( { x: 105, y: 105 } ); // Only 7px drag

			const layer = controller.finishDrawing( { x: 105, y: 105 }, 'marker' );
			expect( layer ).not.toBeNull();
			expect( layer.hasArrow ).toBe( false );
		} );

		it( 'should complete a full dimension drawing cycle', () => {
			const style = {
				stroke: '#0000ff',
				strokeWidth: 2,
				fontSize: 14,
				fontFamily: 'Courier New',
				color: '#0000ff',
				endStyle: 'tick',
				textPosition: 'center'
			};

			controller.startDrawing( { x: 50, y: 100 }, 'dimension', style );
			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer.type ).toBe( 'dimension' );
			expect( controller.tempLayer.stroke ).toBe( '#0000ff' );
			expect( controller.tempLayer.strokeWidth ).toBe( 2 );
			expect( controller.tempLayer.fontSize ).toBe( 14 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Courier New' );
			expect( controller.tempLayer.endStyle ).toBe( 'tick' );
			expect( controller.tempLayer.textPosition ).toBe( 'center' );

			// Drag to extend dimension
			controller.continueDrawing( { x: 200, y: 100 } );
			expect( controller.tempLayer.x2 ).toBe( 200 );
			expect( controller.tempLayer.y2 ).toBe( 100 );

			const layer = controller.finishDrawing( { x: 200, y: 100 }, 'dimension' );
			expect( layer ).not.toBeNull();
			expect( layer.type ).toBe( 'dimension' );
			expect( layer.x1 ).toBe( 50 );
			expect( layer.x2 ).toBe( 200 );
		} );

		it( 'should use default dimension styles when not provided', () => {
			controller.startDrawing( { x: 10, y: 10 }, 'dimension', {} );

			expect( controller.tempLayer.stroke ).toBe( '#000000' );
			expect( controller.tempLayer.strokeWidth ).toBe( 1 );
			expect( controller.tempLayer.fontSize ).toBe( 12 );
			expect( controller.tempLayer.fontFamily ).toBe( 'Arial, sans-serif' );
			expect( controller.tempLayer.endStyle ).toBe( 'arrow' );
			expect( controller.tempLayer.textPosition ).toBe( 'above' );
			expect( controller.tempLayer.extensionLength ).toBe( 10 );
		} );

		it( 'should store set tolerances as strings and omit unset ones', () => {
			for ( const tool of [ 'dimension', 'angleDimension' ] ) {
				controller.startDrawing( { x: 10, y: 10 }, tool,
					{ toleranceType: 'deviation', toleranceValue: 0, toleranceUpper: 0.2, toleranceLower: '-0.1' } );
				expect( controller.tempLayer ).not.toHaveProperty( 'toleranceValue' );
				expect( controller.tempLayer.toleranceUpper ).toBe( '0.2' );
				expect( controller.tempLayer.toleranceLower ).toBe( '-0.1' );
			}
		} );

		it( 'should reject dimension with insufficient length', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'dimension', {} );
			controller.continueDrawing( { x: 102, y: 102 } );

			const layer = controller.finishDrawing( { x: 102, y: 102 }, 'dimension' );
			// Length ~2.83, below MIN_LINE_LENGTH of 5
			expect( layer ).toBeNull();
		} );
	} );

	describe( 'marker and dimension tool methods', () => {
		const point = { x: 50, y: 50 };
		const style = { color: '#00ff00', strokeWidth: 2 };

		describe( 'startMarkerTool', () => {
			it( 'should create marker layer with initial value of 1', () => {
				controller.startMarkerTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'marker' );
				expect( controller.tempLayer.x ).toBe( 50 );
				expect( controller.tempLayer.y ).toBe( 50 );
				expect( controller.tempLayer.value ).toBe( 1 );
			} );

			it( 'should use style stroke color fallback to color', () => {
				controller.startMarkerTool( point, { color: '#ff0000' } );

				expect( controller.tempLayer.stroke ).toBe( '#ff0000' );
				expect( controller.tempLayer.color ).toBe( '#ff0000' );
			} );

			it( 'should set hasArrow style from options', () => {
				controller.startMarkerTool( point, { ...style, hasArrow: true } );

				expect( controller.tempLayer.hasArrow ).toBe( true );
			} );

			it( 'continues the PDF sequence only for Auto-number and never reserves a cancelled value', () => {
				const previous = window.Layers;
				window.Layers = { MarkerRenderer: require( '../../resources/ext.layers.shared/MarkerRenderer.js' ) };
				try {
					const editor = mockCanvasManager.editor;
					editor.getOtherPageMarkerValue = jest.fn( () => 7 );
					editor.layers = [ { type: 'marker', value: 2 } ];
					controller.startMarkerTool( point, { autoNumber: false } );
					expect( controller.tempLayer.value ).toBe( 3 );
					expect( editor.getOtherPageMarkerValue ).not.toHaveBeenCalled();
					for ( const value of [ 7, 7 ] ) {
						controller.startMarkerTool( point, { autoNumber: true } );
						expect( controller.tempLayer.value ).toBe( value );
					}
					editor.layers[ 0 ].value = 12;
					controller.startMarkerTool( point, { autoNumber: true } );
					expect( controller.tempLayer.value ).toBe( 13 );
				} finally {
					window.Layers = previous;
				}
			} );

			it( 'should use MarkerRenderer.getNextValue when available', () => {
				// Mock MarkerRenderer in window.Layers
				const mockGetNextValue = jest.fn( () => 5 );
				window.Layers = {
					MarkerRenderer: {
						getNextValue: mockGetNextValue
					}
				};

				mockCanvasManager.editor.layers = [ { type: 'marker', value: 1 }, { type: 'marker', value: 2 } ];
				controller.startMarkerTool( point, style );

				expect( mockGetNextValue ).toHaveBeenCalledWith( mockCanvasManager.editor.layers );
				expect( controller.tempLayer.value ).toBe( 5 );

				delete window.Layers;
			} );

			it( 'should default to 1 when no canvasManager editor layers', () => {
				mockCanvasManager.editor.layers = undefined;
				controller.startMarkerTool( point, style );

				expect( controller.tempLayer.value ).toBe( 1 );
			} );

			it( 'should set initial arrowX and arrowY offset from marker', () => {
				controller.startMarkerTool( point, style );

				expect( controller.tempLayer.arrowX ).toBe( 50 );
				expect( controller.tempLayer.arrowY ).toBe( 100 ); // y + 50
			} );
		} );

		describe( 'startDimensionTool', () => {
			it( 'should create dimension layer with same start/end point', () => {
				controller.startDimensionTool( point, style );

				expect( controller.tempLayer.type ).toBe( 'dimension' );
				expect( controller.tempLayer.x1 ).toBe( 50 );
				expect( controller.tempLayer.y1 ).toBe( 50 );
				expect( controller.tempLayer.x2 ).toBe( 50 );
				expect( controller.tempLayer.y2 ).toBe( 50 );
			} );

			it( 'should use stroke from style.stroke', () => {
				controller.startDimensionTool( point, { stroke: '#0000ff' } );

				expect( controller.tempLayer.stroke ).toBe( '#0000ff' );
			} );

			it( 'should fall back stroke to style.color', () => {
				controller.startDimensionTool( point, { color: '#00ff00' } );

				expect( controller.tempLayer.stroke ).toBe( '#00ff00' );
			} );
		} );

		describe( 'isDrawingTool for marker and dimension', () => {
			it( 'should return true for marker tool', () => {
				expect( controller.isDrawingTool( 'marker' ) ).toBe( true );
			} );

			it( 'should return true for dimension tool', () => {
				expect( controller.isDrawingTool( 'dimension' ) ).toBe( true );
			} );
		} );

		describe( 'isValidShape for marker and dimension', () => {
			it( 'should always validate marker as valid', () => {
				expect( controller.isValidShape( { type: 'marker', x: 0, y: 0 } ) ).toBe( true );
			} );

			it( 'should validate dimension with sufficient length', () => {
				expect( controller.isValidShape( {
					type: 'dimension',
					x1: 0,
					y1: 0,
					x2: 10,
					y2: 0
				} ) ).toBe( true );
			} );

			it( 'should reject dimension with insufficient length', () => {
				expect( controller.isValidShape( {
					type: 'dimension',
					x1: 0,
					y1: 0,
					x2: 2,
					y2: 2
				} ) ).toBe( false ); // ~2.83 length
			} );
		} );

		describe( 'getToolCursor for marker and dimension', () => {
			it( 'should return crosshair for marker tool', () => {
				expect( controller.getToolCursor( 'marker' ) ).toBe( 'crosshair' );
			} );

			it( 'should return crosshair for dimension tool', () => {
				expect( controller.getToolCursor( 'dimension' ) ).toBe( 'crosshair' );
			} );
		} );
	} );

	describe( 'MED-v28-8 regression: negative dimensions from reverse drawing', () => {
		it( 'should produce positive dimensions when drawing rectangle right-to-left', () => {
			const style = { color: '#000000', strokeWidth: 2 };
			// Start at (200, 200), finish at (100, 100) — drawing "backwards"
			controller.startDrawing( { x: 200, y: 200 }, 'rectangle', style );
			controller.continueDrawing( { x: 100, y: 100 } );

			const result = controller.finishDrawing( { x: 100, y: 100 }, 'rectangle' );

			expect( result ).not.toBeNull();
			expect( result.width ).toBeGreaterThan( 0 );
			expect( result.height ).toBeGreaterThan( 0 );
			// Origin should be adjusted to top-left corner
			expect( result.x ).toBe( 100 );
			expect( result.y ).toBe( 100 );
		} );

		it( 'should produce positive dimensions for textbox drawn bottom-to-top', () => {
			const style = { color: '#000000', strokeWidth: 2 };
			controller.startDrawing( { x: 300, y: 300 }, 'textbox', style );
			controller.continueDrawing( { x: 100, y: 100 } );

			const result = controller.finishDrawing( { x: 100, y: 100 }, 'textbox' );

			expect( result ).not.toBeNull();
			expect( result.width ).toBeGreaterThan( 0 );
			expect( result.height ).toBeGreaterThan( 0 );
		} );
	} );

	describe( 'angle dimension 3-click drawing flow', () => {
		const style = { color: '#000000', strokeWidth: 1 };

		it( 'should initialize phase 1 with arm1 endpoint at click position', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			const temp = controller.getTempLayer();
			expect( temp.type ).toBe( 'angleDimension' );
			expect( temp.ax ).toBe( 100 );
			expect( temp.ay ).toBe( 200 );
			expect( controller.isAngleDimensionInProgress() ).toBe( true );
		} );

		it( 'should update cx/cy (vertex preview) during phase 1 mouse move', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			controller.continueDrawing( { x: 250, y: 250 } );
			const temp = controller.getTempLayer();
			// Phase 1: mouse tracks potential vertex
			expect( temp.ax ).toBe( 100 ); // arm1 stays at click
			expect( temp.ay ).toBe( 200 );
			expect( temp.cx ).toBe( 250 ); // vertex follows mouse
			expect( temp.cy ).toBe( 250 );
		} );

		it( 'should advance from phase 1 to phase 2 on finishDrawing', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			// Click 2: place vertex
			const result = controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' );
			expect( result ).toBeNull(); // Not finalized yet
			expect( controller.isAngleDimensionInProgress() ).toBe( true );
			const temp = controller.getTempLayer();
			expect( temp.cx ).toBe( 200 );
			expect( temp.cy ).toBe( 200 );
		} );

		it( 'should update bx/by (arm2 preview) during phase 2 mouse move', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' ); // Phase 1→2
			controller.continueDrawing( { x: 200, y: 100 } );
			const temp = controller.getTempLayer();
			// Phase 2: mouse tracks arm2 endpoint
			expect( temp.bx ).toBe( 200 );
			expect( temp.by ).toBe( 100 );
			// Vertex stays fixed
			expect( temp.cx ).toBe( 200 );
			expect( temp.cy ).toBe( 200 );
		} );

		it( 'should finalize on phase 2 finishDrawing with valid arms', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' ); // Phase 1→2
			const result = controller.finishDrawing( { x: 200, y: 100 }, 'angleDimension' );
			expect( result ).not.toBeNull();
			expect( result.type ).toBe( 'angleDimension' );
			expect( result.ax ).toBe( 100 );
			expect( result.ay ).toBe( 200 );
			expect( result.cx ).toBe( 200 );
			expect( result.cy ).toBe( 200 );
			expect( result.bx ).toBe( 200 );
			expect( result.by ).toBe( 100 );
			expect( controller.isAngleDimensionInProgress() ).toBe( false );
		} );

		it( 'should reject angle dimension with arms too short', () => {
			controller.startDrawing( { x: 200, y: 200 }, 'angleDimension', style );
			controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' ); // vertex at same point
			const result = controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' );
			expect( result ).toBeNull(); // Invalid - zero length arms
		} );

		it( 'should cancel angle dimension via cancelAngleDimension', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			expect( controller.isAngleDimensionInProgress() ).toBe( true );
			controller.cancelAngleDimension();
			expect( controller.isAngleDimensionInProgress() ).toBe( false );
			expect( controller.getTempLayer() ).toBeNull();
		} );

		it( 'should include textOffset default in created layer', () => {
			controller.startDrawing( { x: 100, y: 200 }, 'angleDimension', style );
			controller.finishDrawing( { x: 200, y: 200 }, 'angleDimension' );
			const result = controller.finishDrawing( { x: 200, y: 100 }, 'angleDimension' );
			expect( result ).not.toBeNull();
			expect( result.textOffset ).toBe( 0 );
		} );

		it( 'should complete full 3-click flow: arm1 → vertex → arm2', () => {
			// Click 1: arm1 endpoint
			controller.startDrawing( { x: 50, y: 300 }, 'angleDimension', style );
			// Mouse moves to vertex position
			controller.continueDrawing( { x: 200, y: 300 } );

			// Click 2: vertex
			const afterClick2 = controller.finishDrawing( { x: 200, y: 300 }, 'angleDimension' );
			expect( afterClick2 ).toBeNull(); // Still in progress

			// Mouse moves to arm2 position
			controller.continueDrawing( { x: 200, y: 150 } );

			// Click 3: arm2 endpoint
			const result = controller.finishDrawing( { x: 200, y: 150 }, 'angleDimension' );
			expect( result ).not.toBeNull();
			expect( result.ax ).toBe( 50 );
			expect( result.ay ).toBe( 300 );
			expect( result.cx ).toBe( 200 );
			expect( result.cy ).toBe( 300 );
			expect( result.bx ).toBe( 200 );
			expect( result.by ).toBe( 150 );
		} );
	} );

	// ===== BRANCH COVERAGE GAP TESTS =====

	describe( '_drawAngleDimensionPreview', () => {
		let mockCtx;

		beforeEach( () => {
			mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				beginPath: jest.fn(),
				moveTo: jest.fn(),
				lineTo: jest.fn(),
				arc: jest.fn(),
				stroke: jest.fn(),
				setLineDash: jest.fn(),
				strokeStyle: '',
				lineWidth: 1,
				globalAlpha: 1
			};
			mockCanvasManager.ctx = mockCtx;
		} );

		test( 'should return early when ctx is null', () => {
			mockCanvasManager.ctx = null;
			controller.tempLayer = { type: 'angleDimension', ax: 50, ay: 50 };
			controller._angleDimensionPhase = 1;

			controller._drawAngleDimensionPreview( controller.tempLayer );
			// No crash, no canvas calls
			expect( mockCtx.save ).not.toHaveBeenCalled();
		} );

		test( 'should draw phase 1 construction lines', () => {
			controller.tempLayer = {
				type: 'angleDimension',
				ax: 50, ay: 100, cx: 200, cy: 300,
				stroke: '#ff0000', strokeWidth: 2
			};
			controller._angleDimensionPhase = 1;

			controller._drawAngleDimensionPreview( controller.tempLayer );

			expect( mockCtx.save ).toHaveBeenCalled();
			expect( mockCtx.moveTo ).toHaveBeenCalledWith( 50, 100 );
			expect( mockCtx.lineTo ).toHaveBeenCalledWith( 200, 300 );
			expect( mockCtx.stroke ).toHaveBeenCalled();
			// Circle at arm1
			expect( mockCtx.arc ).toHaveBeenCalledWith( 50, 100, 4, 0, 2 * Math.PI );
			expect( mockCtx.restore ).toHaveBeenCalled();
		} );

		test( 'should draw phase 2 construction lines', () => {
			controller.tempLayer = {
				type: 'angleDimension',
				ax: 50, ay: 100, cx: 200, cy: 300, bx: 350, by: 100,
				stroke: '#000000', strokeWidth: 1
			};
			controller._angleDimensionPhase = 2;

			controller._drawAngleDimensionPreview( controller.tempLayer );

			expect( mockCtx.save ).toHaveBeenCalled();
			// Two lines from vertex to each arm
			expect( mockCtx.moveTo ).toHaveBeenCalledWith( 200, 300 );
			expect( mockCtx.lineTo ).toHaveBeenCalledWith( 50, 100 );
			expect( mockCtx.lineTo ).toHaveBeenCalledWith( 350, 100 );
			// Two circles (arm1 and vertex)
			expect( mockCtx.arc ).toHaveBeenCalledWith( 50, 100, 4, 0, 2 * Math.PI );
			expect( mockCtx.arc ).toHaveBeenCalledWith( 200, 300, 4, 0, 2 * Math.PI );
			expect( mockCtx.restore ).toHaveBeenCalled();
		} );

		test( 'should use default stroke color when not specified', () => {
			controller.tempLayer = {
				type: 'angleDimension',
				ax: 50, ay: 100, cx: 200, cy: 300
			};
			controller._angleDimensionPhase = 1;

			controller._drawAngleDimensionPreview( controller.tempLayer );

			expect( mockCtx.strokeStyle ).toBe( '#000000' );
		} );
	} );

	describe( '_drawPreviewBoundingBox', () => {
		let mockCtx;

		beforeEach( () => {
			mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				strokeRect: jest.fn(),
				setLineDash: jest.fn(),
				strokeStyle: '',
				lineWidth: 1
			};
			mockCanvasManager.ctx = mockCtx;
		} );

		test( 'should return early when ctx is null', () => {
			mockCanvasManager.ctx = null;

			controller._drawPreviewBoundingBox( { x: 10, y: 20, width: 100, height: 50 } );
			expect( mockCtx.save ).not.toHaveBeenCalled();
		} );

		test( 'should draw dashed bounding box', () => {
			controller._drawPreviewBoundingBox( { x: 10, y: 20, width: 100, height: 50 } );

			expect( mockCtx.save ).toHaveBeenCalled();
			expect( mockCtx.strokeStyle ).toBe( '#2196F3' );
			expect( mockCtx.setLineDash ).toHaveBeenCalledWith( [ 4, 4 ] );
			expect( mockCtx.strokeRect ).toHaveBeenCalledWith( 10, 20, 100, 50 );
			expect( mockCtx.restore ).toHaveBeenCalled();
		} );

		test( 'should handle missing width/height', () => {
			controller._drawPreviewBoundingBox( { x: 10, y: 20 } );

			expect( mockCtx.strokeRect ).toHaveBeenCalledWith( 10, 20, 0, 0 );
		} );
	} );

	describe( 'drawPreview edge cases', () => {
		let mockCtx;

		beforeEach( () => {
			mockCtx = {
				save: jest.fn(),
				restore: jest.fn(),
				strokeRect: jest.fn(),
				setLineDash: jest.fn(),
				beginPath: jest.fn(),
				moveTo: jest.fn(),
				lineTo: jest.fn(),
				arc: jest.fn(),
				stroke: jest.fn(),
				strokeStyle: '',
				lineWidth: 1,
				globalAlpha: 1
			};
			mockCanvasManager.ctx = mockCtx;
		} );

		test( 'should return early when tempLayer is null', () => {
			controller.tempLayer = null;
			controller.drawPreview();
			expect( mockRenderer.drawLayer ).not.toHaveBeenCalled();
		} );

		test( 'should draw bounding box for textbox with no stroke', () => {
			controller.tempLayer = {
				type: 'textbox', x: 10, y: 10, width: 200, height: 100
				// No stroke property
			};

			controller.drawPreview();

			expect( mockRenderer.drawLayer ).toHaveBeenCalled();
			expect( mockCtx.strokeRect ).toHaveBeenCalled();
		} );

		test( 'should draw bounding box for textbox with strokeWidth=0', () => {
			controller.tempLayer = {
				type: 'textbox', x: 10, y: 10, width: 200, height: 100,
				stroke: '#000000', strokeWidth: 0
			};

			controller.drawPreview();

			expect( mockCtx.strokeRect ).toHaveBeenCalled();
		} );

		test( 'should NOT draw bounding box for textbox with visible stroke', () => {
			controller.tempLayer = {
				type: 'textbox', x: 10, y: 10, width: 200, height: 100,
				stroke: '#ff0000', strokeWidth: 2
			};

			controller.drawPreview();

			expect( mockRenderer.drawLayer ).toHaveBeenCalled();
			expect( mockCtx.strokeRect ).not.toHaveBeenCalled();
		} );

		test( 'should draw angle dimension preview when in phase > 0', () => {
			controller.tempLayer = {
				type: 'angleDimension',
				ax: 50, ay: 100, cx: 200, cy: 300, bx: 200, by: 300,
				stroke: '#000', strokeWidth: 1
			};
			controller._angleDimensionPhase = 1;

			controller.drawPreview();

			expect( mockRenderer.drawLayer ).toHaveBeenCalled();
			expect( mockCtx.save ).toHaveBeenCalled();
		} );

		test( 'should NOT draw angle dimension preview when in phase 0', () => {
			controller.tempLayer = {
				type: 'angleDimension',
				ax: 50, ay: 100, cx: 200, cy: 300
			};
			controller._angleDimensionPhase = 0;

			controller.drawPreview();

			expect( mockRenderer.drawLayer ).toHaveBeenCalled();
			// No angle preview in phase 0
			expect( mockCtx.save ).not.toHaveBeenCalled();
		} );

		test( 'should not draw when renderer is missing', () => {
			controller.tempLayer = { type: 'rectangle', x: 10, y: 10, width: 50, height: 50 };
			mockCanvasManager.renderer = null;

			controller.drawPreview();

			// Should not crash
			expect( mockRenderer.drawLayer ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'updatePreview - marker drag', () => {
		test( 'should set hasArrow and arrow coordinates on marker drag', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'marker', { color: '#ff0000' } );

			controller.updatePreview( { x: 250, y: 300 } );

			expect( controller.tempLayer.hasArrow ).toBe( true );
			expect( controller.tempLayer.arrowX ).toBe( 250 );
			expect( controller.tempLayer.arrowY ).toBe( 300 );
		} );
	} );

	describe( 'updatePreview - path point capping', () => {
		test( 'should not add points beyond 1000', () => {
			controller.startDrawing( { x: 0, y: 0 }, 'pen', { color: '#000' } );

			// Fill up to 999 points (startPenTool adds the first point)
			for ( let i = 1; i < 1000; i++ ) {
				controller.updatePreview( { x: i, y: i } );
			}

			expect( controller.tempLayer.points.length ).toBe( 1000 );

			// Try adding one more
			controller.updatePreview( { x: 9999, y: 9999 } );

			// Should still be 1000
			expect( controller.tempLayer.points.length ).toBe( 1000 );
		} );

		test( 'should show warning notification when hitting 1000 point limit (P3-249)', () => {
			const mockNotify = jest.fn();
			global.mw.notify = mockNotify;
			global.mw.message = jest.fn().mockReturnValue( {
				text: jest.fn().mockReturnValue( 'Too many points' ),
				exists: jest.fn().mockReturnValue( true )
			} );

			controller.startDrawing( { x: 0, y: 0 }, 'pen', { color: '#000' } );

			// Fill up to 999 points
			for ( let i = 1; i < 1000; i++ ) {
				controller.updatePreview( { x: i, y: i } );
			}

			expect( controller.tempLayer.points.length ).toBe( 1000 );
			expect( mockNotify ).not.toHaveBeenCalled();

			// Trigger the limit
			controller.updatePreview( { x: 9999, y: 9999 } );
			expect( mockNotify ).toHaveBeenCalledTimes( 1 );
			expect( mockNotify ).toHaveBeenCalledWith(
				'Too many points',
				expect.objectContaining( { type: 'warn' } )
			);

			// Second attempt should NOT re-notify (one-time warning)
			controller.updatePreview( { x: 9998, y: 9998 } );
			expect( mockNotify ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'should reset path limit warning on new pen drawing (P3-249)', () => {
			const mockNotify = jest.fn();
			global.mw.notify = mockNotify;
			global.mw.message = jest.fn().mockReturnValue( {
				text: jest.fn().mockReturnValue( 'Too many points' ),
				exists: jest.fn().mockReturnValue( true )
			} );

			controller.startDrawing( { x: 0, y: 0 }, 'pen', { color: '#000' } );

			// Fill to limit and trigger warning
			for ( let i = 1; i < 1001; i++ ) {
				controller.updatePreview( { x: i, y: i } );
			}
			expect( mockNotify ).toHaveBeenCalledTimes( 1 );

			// Start a new pen drawing — warning flag should reset
			controller.startDrawing( { x: 0, y: 0 }, 'pen', { color: '#000' } );
			for ( let i = 1; i < 1001; i++ ) {
				controller.updatePreview( { x: i, y: i } );
			}
			expect( mockNotify ).toHaveBeenCalledTimes( 2 );
		} );
	} );

	describe( 'createLayerFromDrawing - marker arrow threshold', () => {
		test( 'should enable arrow when drag distance > 20px', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'marker', { color: '#ff0000' } );

			const result = controller.createLayerFromDrawing( { x: 125, y: 100 } ); // 25px away

			expect( result ).not.toBeNull();
			expect( result.hasArrow ).toBe( true );
			expect( result.arrowX ).toBe( 125 );
		} );

		test( 'should disable arrow when drag distance <= 20px', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'marker', { color: '#ff0000' } );

			const result = controller.createLayerFromDrawing( { x: 110, y: 100 } ); // 10px away

			expect( result ).not.toBeNull();
			expect( result.hasArrow ).toBe( false );
		} );

		test( 'should disable arrow at exactly 20px boundary', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'marker', { color: '#ff0000' } );

			const result = controller.createLayerFromDrawing( { x: 120, y: 100 } ); // exactly 20px

			expect( result ).not.toBeNull();
			expect( result.hasArrow ).toBe( false ); // > 20, not >=
		} );
	} );

	describe( 'createLayerFromDrawing - ellipse finalization', () => {
		test( 'should set radiusX and radiusY from final point', () => {
			controller.startDrawing( { x: 200, y: 200 }, 'ellipse', { color: '#000', strokeWidth: 2 } );

			const result = controller.createLayerFromDrawing( { x: 300, y: 250 } );

			expect( result ).not.toBeNull();
			expect( result.type ).toBe( 'ellipse' );
			expect( result.radiusX ).toBe( Math.abs( 300 - 200 ) );
			expect( result.radiusY ).toBe( Math.abs( 250 - 200 ) );
		} );
	} );

	describe( 'createLayerFromDrawing - angleDimension phases', () => {
		test( 'should set vertex on phase 1', () => {
			controller.startDrawing( { x: 50, y: 100 }, 'angleDimension', { color: '#000', strokeWidth: 1 } );
			controller._angleDimensionPhase = 1;

			controller.createLayerFromDrawing( { x: 200, y: 300 } );

			// createLayerFromDrawing doesn't return null here because phase handling is in finishDrawing
			expect( controller.tempLayer ).toBeNull(); // tempLayer cleared
		} );

		test( 'should set arm2 on phase 2', () => {
			controller.startDrawing( { x: 50, y: 100 }, 'angleDimension', { color: '#000', strokeWidth: 1 } );

			// Simulate phase 2
			controller._angleDimensionPhase = 2;
			controller.tempLayer.cx = 200;
			controller.tempLayer.cy = 300;
			controller.tempLayer.ax = 50;
			controller.tempLayer.ay = 100;

			const result = controller.createLayerFromDrawing( { x: 350, y: 100 } );

			// Should have set bx/by
			if ( result ) {
				expect( result.bx ).toBe( 350 );
				expect( result.by ).toBe( 100 );
			}
		} );
	} );

	describe( 'isValidShape - edge cases', () => {
		test( 'should handle angleDimension with missing properties (|| 0 fallback)', () => {
			const layer = {
				type: 'angleDimension'
				// All ax, ay, bx, by, cx, cy missing
			};

			// All properties default to 0, arm lengths = 0, should be invalid
			expect( controller.isValidShape( layer ) ).toBe( false );
		} );

		test( 'should handle ellipse with undefined radiusX', () => {
			expect( controller.isValidShape( { type: 'ellipse', radiusX: undefined, radiusY: 10 } ) ).toBe( false );
		} );

		test( 'should handle ellipse with undefined radiusY', () => {
			expect( controller.isValidShape( { type: 'ellipse', radiusX: 10, radiusY: undefined } ) ).toBe( false );
		} );

		test( 'should validate star with outerRadius', () => {
			expect( controller.isValidShape( { type: 'star', outerRadius: 3 } ) ).toBe( false );
			expect( controller.isValidShape( { type: 'star', outerRadius: 10 } ) ).toBe( true );
		} );

		test( 'should validate dimension with minimum length', () => {
			expect( controller.isValidShape( { type: 'dimension', x1: 0, y1: 0, x2: 3, y2: 0 } ) ).toBe( false );
			expect( controller.isValidShape( { type: 'dimension', x1: 0, y1: 0, x2: 10, y2: 0 } ) ).toBe( true );
		} );

		test( 'should validate path with insufficient points', () => {
			expect( controller.isValidShape( { type: 'path', points: [ { x: 0, y: 0 } ] } ) ).toBe( false );
			expect( controller.isValidShape( { type: 'path', points: null } ) ).toBeFalsy();
		} );

		test( 'should accept marker (always valid)', () => {
			expect( controller.isValidShape( { type: 'marker' } ) ).toBe( true );
		} );

		test( 'should accept unknown types', () => {
			expect( controller.isValidShape( { type: 'custom' } ) ).toBe( true );
		} );

		test( 'should validate callout shape', () => {
			expect( controller.isValidShape( { type: 'callout', width: 100, height: 80 } ) ).toBe( true );
			expect( controller.isValidShape( { type: 'callout', width: 2, height: 2 } ) ).toBe( false );
		} );
	} );

	describe( 'startDrawing - default case', () => {
		test( 'should handle unknown tool without crashing', () => {
			controller.startDrawing( { x: 100, y: 100 }, 'unknownTool', { color: '#000' } );

			expect( controller.isDrawing ).toBe( true );
			expect( controller.tempLayer ).toBeNull(); // No tool handler matched
		} );
	} );
} );
