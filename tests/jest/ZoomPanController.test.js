/**
 * @jest-environment jsdom
 */

const ZoomPanController = require('../../resources/ext.layers.editor/canvas/ZoomPanController.js');

// Mock performance.now for animation tests
const originalPerformanceNow = performance.now.bind(performance);
let _mockTime = 0;

describe('ZoomPanController', () => {
    let zoomPanController;
    let mockCanvasManager;
    let mockCanvas;
    let mockEditor;

    beforeEach(() => {
        // Reset mock time
        _mockTime = 0;

        // Create mock canvas element
        mockCanvas = document.createElement('canvas');
        mockCanvas.width = 800;
        mockCanvas.height = 600;
        mockCanvas.style.transform = '';
        mockCanvas.style.transformOrigin = '';

        // Create mock container
        const mockContainer = document.createElement('div');
        mockContainer.style.width = '1000px';
        mockContainer.style.height = '700px';
        mockContainer.style.padding = '20px';
        Object.defineProperty(mockContainer, 'clientWidth', { value: 1000, writable: true });
        Object.defineProperty(mockContainer, 'clientHeight', { value: 700 });
        mockContainer.appendChild(mockCanvas);

        // Create mock toolbar
        const mockToolbar = {
            updateZoomDisplay: jest.fn()
        };

        // Create mock editor
        mockEditor = {
            layers: [],
            toolbar: mockToolbar,
            updateStatus: jest.fn(),
            updateZoomReadout: jest.fn()
        };

        // Create mock background image
        const mockBackgroundImage = {
            width: 1200,
            height: 900
        };

        // Create mock CanvasManager
        mockCanvasManager = {
            canvas: mockCanvas,
            editor: mockEditor,
            backgroundImage: mockBackgroundImage,
            zoom: 1.0,
            panX: 0,
            panY: 0,
            userHasSetZoom: false,
            getLayerBounds: jest.fn((layer) => {
                if (layer.type === 'rectangle') {
                    return {
                        left: layer.x,
                        top: layer.y,
                        right: layer.x + layer.width,
                        bottom: layer.y + layer.height
                    };
                }
                return null;
            })
        };

        // Create ZoomPanController instance
        zoomPanController = new ZoomPanController(mockCanvasManager);
    });

    afterEach(() => {
        // Restore performance.now
        performance.now = originalPerformanceNow;
    });

    describe('initialization', () => {
        test('should create ZoomPanController with correct properties', () => {
            expect(zoomPanController.manager).toBe(mockCanvasManager);
            expect(zoomPanController.minZoom).toBe(0.1);
            expect(zoomPanController.maxZoom).toBe(5.0);
            expect(zoomPanController.isAnimatingZoom).toBe(false);
            expect(zoomPanController.zoomAnimationDuration).toBe(300);
        });
    });

    describe('logical bounds during recovery', () => {
        const StateManager = require('../../resources/ext.layers.editor/StateManager.js');

        test('refits the display without invalidating a pending recovery on window resize', () => {
            zoomPanController.resizeCanvas();
            const bounds = mockCanvasManager.viewportBounds;
            expect(bounds).toEqual({ x: 0, y: 0, width: 800, height: 600 });
            const pending = StateManager.observeWorkingCopyObject(mockCanvasManager, false);
            const original = mockCanvas.style.width;
            const parent = mockCanvas.parentNode;
            parent.clientWidth = 540;
            zoomPanController.resizeCanvas();
            expect(parseFloat(mockCanvas.style.width)).toBeLessThan(parseFloat(original));
            expect(mockCanvasManager.viewportBounds).toBe(bounds);
            parent.clientWidth = 1000;
            zoomPanController.resizeCanvas();
            expect(mockCanvas.style.width).toBe(original);
            expect(() => StateManager.checkWorkingCopyObservation(pending)).not.toThrow();
        });

        test.each(['width', 'height', 'x', 'y'])('a changed %s invalidates the old bounds', field => {
            zoomPanController.resizeCanvas();
            const previous = mockCanvasManager.viewportBounds;
            if (field === 'x' || field === 'y') {
                previous[field] = 1;
            } else {
                mockCanvas[field] += 1;
            }
            const pending = StateManager.observeWorkingCopyObject(mockCanvasManager, false);
            zoomPanController.resizeCanvas();
            expect(mockCanvasManager.viewportBounds).not.toBe(previous);
            expect(mockCanvasManager.viewportBounds).toEqual({
                x: 0, y: 0, width: mockCanvas.width, height: mockCanvas.height
            });
            expect(() => StateManager.checkWorkingCopyObservation(pending)).toThrow();
        });
    });

    describe('getZoom', () => {
        test('should return current zoom level', () => {
            mockCanvasManager.zoom = 1.5;
            expect(zoomPanController.getZoom()).toBe(1.5);
        });
    });

    describe('getPan', () => {
        test('should return current pan offset', () => {
            mockCanvasManager.panX = 100;
            mockCanvasManager.panY = 200;

            const pan = zoomPanController.getPan();

            expect(pan.x).toBe(100);
            expect(pan.y).toBe(200);
        });
    });

    describe('setZoom', () => {
        test('should set zoom level', () => {
            zoomPanController.setZoom(2.0);

            expect(mockCanvasManager.zoom).toBe(2.0);
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });

        test('should clamp zoom to minimum', () => {
            zoomPanController.setZoom(0.01);

            expect(mockCanvasManager.zoom).toBe(0.1);
        });

        test('should clamp zoom to maximum', () => {
            zoomPanController.setZoom(10.0);

            expect(mockCanvasManager.zoom).toBe(5.0);
        });

        test('should update canvas transform', () => {
            zoomPanController.setZoom(1.5);

            expect(mockCanvas.style.transform).toContain('scale(1.5)');
        });

        test('should update status with zoom percent', () => {
            zoomPanController.setZoom(1.5);

            expect(mockEditor.updateStatus).toHaveBeenCalledWith({ zoomPercent: 150 });
        });
    });

    describe('setZoomDirect', () => {
        test('should set zoom without triggering userHasSetZoom', () => {
            mockCanvasManager.userHasSetZoom = false;

            zoomPanController.setZoomDirect(1.5);

            expect(mockCanvasManager.zoom).toBe(1.5);
            // setZoomDirect does NOT set userHasSetZoom
        });
    });

    describe('zoomIn', () => {
        test('should increase zoom by 0.2', () => {
            mockCanvasManager.zoom = 1.0;

            // Mock smoothZoomTo to just set zoom directly
            zoomPanController.smoothZoomTo = jest.fn((target) => {
                mockCanvasManager.zoom = target;
            });

            zoomPanController.zoomIn();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalledWith(1.2);
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });
    });

    describe('zoomOut', () => {
        test('should decrease zoom by 0.2', () => {
            mockCanvasManager.zoom = 1.0;

            zoomPanController.smoothZoomTo = jest.fn((target) => {
                mockCanvasManager.zoom = target;
            });

            zoomPanController.zoomOut();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalledWith(0.8);
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });
    });

    describe('resetZoom', () => {
        test('should reset zoom to 1.0', () => {
            mockCanvasManager.zoom = 2.0;
            mockCanvasManager.panX = 100;
            mockCanvasManager.panY = 200;

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.resetZoom();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalledWith(1.0, undefined, { x: 0, y: 0 });
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });

        test('should update toolbar display when the reset completes', () => {
            const now = jest.spyOn(performance, 'now').mockReturnValue(0);
            zoomPanController.resetZoom();
            now.mockReturnValue(500);
            zoomPanController.animateZoom();
            expect(mockEditor.toolbar.updateZoomDisplay).toHaveBeenCalledWith(100);
            now.mockRestore();
        });
    });

    describe('updateCanvasTransform', () => {
        test('should set correct CSS transform', () => {
            mockCanvasManager.zoom = 1.5;
            mockCanvasManager.panX = 50;
            mockCanvasManager.panY = 75;

            zoomPanController.updateCanvasTransform();

            expect(mockCanvas.style.transform).toBe('translate(50px, 75px) scale(1.5)');
            expect(mockCanvas.style.transformOrigin).toBe('0 0');
        });

        test('should update toolbar zoom display', () => {
            mockCanvasManager.zoom = 1.75;

            zoomPanController.updateCanvasTransform();

            expect(mockEditor.toolbar.updateZoomDisplay).toHaveBeenCalledWith(175);
        });

        test('should re-anchor an active inline text editor', () => {
            // The editor is a DOM overlay positioned from the canvas rect, so a
            // zoom or pan that moves the canvas must move it too.
            const reposition = jest.fn();
            mockCanvasManager.inlineTextEditor = { reposition };

            zoomPanController.updateCanvasTransform();

            expect(reposition).toHaveBeenCalled();
        });

        test('should not throw when no inline text editor exists', () => {
            mockCanvasManager.inlineTextEditor = null;

            expect(() => zoomPanController.updateCanvasTransform()).not.toThrow();
        });

        test('should tolerate an inline editor without reposition()', () => {
            mockCanvasManager.inlineTextEditor = {};

            expect(() => zoomPanController.updateCanvasTransform()).not.toThrow();
        });

        test('should re-anchor on pan as well as zoom', () => {
            const reposition = jest.fn();
            mockCanvasManager.inlineTextEditor = { reposition };

            mockCanvasManager.panX = 200;
            zoomPanController.updateCanvasTransform();
            expect(reposition).toHaveBeenCalledTimes(1);

            zoomPanController.setZoom(2);
            expect(reposition).toHaveBeenCalledTimes(2);
        });
    });

    describe('smoothZoomTo', () => {
        test('should not animate if already at target', () => {
            mockCanvasManager.zoom = 1.0;

            zoomPanController.smoothZoomTo(1.0);

            expect(zoomPanController.isAnimatingZoom).toBe(false);
        });

        test('should not animate if very close to target', () => {
            mockCanvasManager.zoom = 1.005;

            zoomPanController.smoothZoomTo(1.0);

            expect(zoomPanController.isAnimatingZoom).toBe(false);
        });

        test('should start animation for significant zoom change', () => {
            mockCanvasManager.zoom = 1.0;

            // Stop animation immediately for testing
            const _originalAnimateZoom = zoomPanController.animateZoom.bind(zoomPanController);
            zoomPanController.animateZoom = jest.fn();

            zoomPanController.smoothZoomTo(2.0);

            expect(zoomPanController.isAnimatingZoom).toBe(true);
            expect(zoomPanController.zoomAnimationTargetZoom).toBe(2.0);
            expect(zoomPanController.zoomAnimationStartZoom).toBe(1.0);
        });

        test('should clamp target zoom to valid range', () => {
            mockCanvasManager.zoom = 1.0;
            zoomPanController.animateZoom = jest.fn();

            zoomPanController.smoothZoomTo(10.0);

            expect(zoomPanController.zoomAnimationTargetZoom).toBe(5.0);
        });
    });

    describe('fitToWindow', () => {
        test('should calculate fit zoom based on CSS display size', () => {
            // Canvas logical size is 1200x900 (from backgroundImage)
            // resizeCanvas() would have CSS-fitted to container (1000x700):
            //   aspect 1.33 < 1.43 → constrain by height: cssH=700, cssW=933
            // fitToWindow uses CSS size: (1000-40)/933 ≈ 1.029, (700-40)/700 ≈ 0.943
            // targetZoom = min(1.029, 0.943) = 0.943
            mockCanvas.style.width = '933px';
            mockCanvas.style.height = '700px';

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.fitToWindow();

            expect(mockCanvasManager.panX).toBe(0);
            expect(mockCanvasManager.panY).toBe(0);
            expect(zoomPanController.smoothZoomTo).toHaveBeenCalled();
            const targetZoom = zoomPanController.smoothZoomTo.mock.calls[0][0];
            expect(targetZoom).toBeCloseTo(0.943, 2);
        });

        test('should use canvas logical dimensions when no CSS size set', () => {
            // No style.width/height set — falls back to canvas.width/height
            // Canvas is 800x600, container is 1000x700
            mockCanvasManager.backgroundImage = null;
            mockCanvas.style.width = '';
            mockCanvas.style.height = '';

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.fitToWindow();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalled();
            const targetZoom = zoomPanController.smoothZoomTo.mock.calls[0][0];
            // (1000-40)/800 = 1.2, (700-40)/600 = 1.1 => min = 1.1
            expect(targetZoom).toBeCloseTo(1.1, 2);
        });

        test('should work correctly for slides with CSS-fitted canvas', () => {
            // Slide: canvas 600x400, container 1000x700
            // resizeCanvas: aspect 1.5 > 1.43 → constrain by width: cssW=1000, cssH=667
            mockCanvasManager.backgroundImage = null;
            mockCanvas.width = 600;
            mockCanvas.height = 400;
            mockCanvas.style.width = '1000px';
            mockCanvas.style.height = '667px';

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.fitToWindow();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalled();
            const targetZoom = zoomPanController.smoothZoomTo.mock.calls[0][0];
            // (1000-40)/1000 = 0.96, (700-40)/667 = 0.989
            // targetZoom = min(0.96, 0.989) = 0.96
            expect(targetZoom).toBeCloseTo(0.96, 2);
        });

        test('should do nothing if no canvas', () => {
            mockCanvasManager.canvas = null;

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.fitToWindow();

            expect(zoomPanController.smoothZoomTo).not.toHaveBeenCalled();
        });
    });

    describe('zoomToFitLayers', () => {
        test('should fall back to fitToWindow when no layers', () => {
            mockEditor.layers = [];

            const _originalFitToWindow = zoomPanController.fitToWindow.bind(zoomPanController);
            zoomPanController.fitToWindow = jest.fn();

            zoomPanController.zoomToFitLayers();

            expect(zoomPanController.fitToWindow).toHaveBeenCalled();
        });

        test('should fall back when all layers invisible', () => {
            mockEditor.layers = [
                { id: 'layer1', visible: false, type: 'rectangle', x: 0, y: 0, width: 100, height: 100 }
            ];

            zoomPanController.fitToWindow = jest.fn();

            zoomPanController.zoomToFitLayers();

            expect(zoomPanController.fitToWindow).toHaveBeenCalled();
        });

        test('should calculate zoom to fit visible layers', () => {
            mockEditor.layers = [
                { id: 'layer1', visible: true, type: 'rectangle', x: 100, y: 100, width: 200, height: 150 }
            ];

            zoomPanController.smoothZoomTo = jest.fn();

            zoomPanController.zoomToFitLayers();

            expect(zoomPanController.smoothZoomTo).toHaveBeenCalled();
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });
    });

    describe('zoomBy', () => {
        test('should zoom in by delta', () => {
            mockCanvasManager.zoom = 1.0;
            const point = { x: 400, y: 300 };

            zoomPanController.zoomBy(0.5, point);

            expect(mockCanvasManager.zoom).toBe(1.5);
            expect(mockCanvasManager.userHasSetZoom).toBe(true);
        });

        test('should zoom out by negative delta', () => {
            mockCanvasManager.zoom = 1.0;
            const point = { x: 400, y: 300 };

            zoomPanController.zoomBy(-0.3, point);

            expect(mockCanvasManager.zoom).toBe(0.7);
        });

        test('should anchor zoom around point', () => {
            mockCanvasManager.zoom = 1.0;
            mockCanvasManager.panX = 0;
            mockCanvasManager.panY = 0;
            const point = { x: 400, y: 300 };

            zoomPanController.zoomBy(1.0, point); // zoom from 1.0 to 2.0

            // canvas.style.width is unset → rx = 1.0, so buffer pixel == CSS pixel.
            // screenX = panX + zoom * cx == 0 + 1.0 * 400 = 400
            // After: panX + 2.0 * 400 = 400 → panX = -400
            expect(mockCanvasManager.panX).toBe(-400);
            expect(mockCanvasManager.panY).toBe(-300);
        });

        test('should anchor zoom correctly when CSS display size differs from buffer size', () => {
            // Simulate resizeCanvas() scaling a 800×600 canvas to fill a larger container:
            // canvas.width = 800 (buffer pixels), canvas.style.width = '1000px' (CSS display).
            // rx = 1000/800 = 1.25 — the conversion factor between buffer and CSS space.
            mockCanvas.style.width = '1000px';
            mockCanvas.style.height = '750px'; // ry = 750/600 = 1.25

            mockCanvasManager.zoom = 1.0;
            mockCanvasManager.panX = 0;
            mockCanvasManager.panY = 0;

            // Buffer-pixel point from getMousePointFromClient() for a cursor at CSS (250, 187.5):
            // bufX = 250 / 1.25 = 200,  bufY = 187.5 / 1.25 = 150
            const point = { x: 200, y: 150 };

            zoomPanController.zoomBy(1.0, point); // zoom 1.0 → 2.0

            // cx = 200 * 1.25 = 250 (CSS pixels)
            // screenX = 0 + 1.0 * 250 = 250
            // panX_new = 250 - 2.0 * 250 = -250   (anchor stays at CSS x=250)
            expect(mockCanvasManager.panX).toBe(-250);
            expect(mockCanvasManager.panY).toBe(-187.5);

            // Restore default
            mockCanvas.style.width = '';
            mockCanvas.style.height = '';
        });

        test('should not zoom if already at limit', () => {
            mockCanvasManager.zoom = 5.0;
            const originalPanX = mockCanvasManager.panX;
            const point = { x: 400, y: 300 };

            zoomPanController.zoomBy(1.0, point); // Try to exceed max

            expect(mockCanvasManager.zoom).toBe(5.0);
            expect(mockCanvasManager.panX).toBe(originalPanX); // Should not change
        });

        test('should clamp zoom to minimum', () => {
            mockCanvasManager.zoom = 0.2;
            const point = { x: 400, y: 300 };

            zoomPanController.zoomBy(-0.5, point);

            expect(mockCanvasManager.zoom).toBe(0.1);
        });
    });

    describe('setPan', () => {
        test('should set pan position', () => {
            zoomPanController.setPan(100, 200);

            expect(mockCanvasManager.panX).toBe(100);
            expect(mockCanvasManager.panY).toBe(200);
        });

        test('should update canvas transform', () => {
            zoomPanController.setPan(50, 75);

            expect(mockCanvas.style.transform).toContain('translate(50px, 75px)');
        });
    });

    describe('panBy', () => {
        test('should pan by delta', () => {
            mockCanvasManager.panX = 100;
            mockCanvasManager.panY = 200;

            zoomPanController.panBy(50, -30);

            expect(mockCanvasManager.panX).toBe(150);
            expect(mockCanvasManager.panY).toBe(170);
        });
    });

    describe('animateZoom', () => {
        test('should not animate when isAnimatingZoom is false', () => {
            zoomPanController.isAnimatingZoom = false;
            zoomPanController.setZoomDirect = jest.fn();

            zoomPanController.animateZoom();

            expect(zoomPanController.setZoomDirect).not.toHaveBeenCalled();
        });

        test('should complete animation when progress reaches 1', () => {
            mockCanvasManager.zoom = 1.0;

            // Set up animation state
            zoomPanController.isAnimatingZoom = true;
            zoomPanController.zoomAnimationStartTime = 0;
            zoomPanController.zoomAnimationStartZoom = 1.0;
            zoomPanController.zoomAnimationTargetZoom = 2.0;
            zoomPanController.zoomAnimationDuration = 300;

            // Mock performance.now to return time past animation duration
            performance.now = jest.fn().mockReturnValue(500);

            zoomPanController.animateZoom();

            expect(zoomPanController.isAnimatingZoom).toBe(false);
            expect(mockCanvasManager.zoom).toBe(2.0);
        });

        test('should use easing function during animation', () => {
            mockCanvasManager.zoom = 1.0;

            // Set up animation state
            zoomPanController.isAnimatingZoom = true;
            zoomPanController.zoomAnimationStartTime = 0;
            zoomPanController.zoomAnimationStartZoom = 1.0;
            zoomPanController.zoomAnimationTargetZoom = 2.0;
            zoomPanController.zoomAnimationDuration = 300;

            // Mock performance.now to return 50% through animation
            performance.now = jest.fn().mockReturnValue(150);

            // Mock requestAnimationFrame
            global.requestAnimationFrame = jest.fn();

            zoomPanController.animateZoom();

            // With ease-out cubic, 50% progress should result in more than 50% of zoom change
            // easedProgress = 1 - (1 - 0.5)^3 = 1 - 0.125 = 0.875
            // currentZoom = 1.0 + (2.0 - 1.0) * 0.875 = 1.875
            expect(mockCanvasManager.zoom).toBeCloseTo(1.875, 2);
            expect(global.requestAnimationFrame).toHaveBeenCalled();
        });
    });

    describe('edge cases', () => {
        test('should handle missing toolbar gracefully', () => {
            mockEditor.toolbar = null;

            // Should not throw
            expect(() => zoomPanController.updateCanvasTransform()).not.toThrow();
        });

        test('should handle missing updateStatus function', () => {
            mockEditor.updateStatus = undefined;

            // Should not throw
            expect(() => zoomPanController.setZoom(1.5)).not.toThrow();
        });

        test('should handle missing updateZoomReadout function', () => {
            mockEditor.updateZoomReadout = undefined;

            // Should not throw
            expect(() => zoomPanController.updateCanvasTransform()).not.toThrow();
        });

        test('should handle missing updateZoomReadout in resetZoom', () => {
            mockEditor.updateZoomReadout = undefined;
            mockEditor.updateStatus = undefined;

            // Set zoom to something other than 1
            mockCanvasManager.zoom = 1.5;

            // resetZoom should not throw when these functions are missing
            expect(() => zoomPanController.resetZoom()).not.toThrow();
        });
    });

    describe('destroy', () => {
        test('should cancel pending animation frame if present', () => {
            const mockCancelAnimationFrame = jest.spyOn(global, 'cancelAnimationFrame');

            // Set up a pending animation frame
            zoomPanController.animationFrameId = 123;

            zoomPanController.destroy();

            expect(mockCancelAnimationFrame).toHaveBeenCalledWith(123);
            expect(zoomPanController.animationFrameId).toBeNull();
            expect(zoomPanController.manager).toBeNull();
            expect(zoomPanController.isPanning).toBe(false);

            mockCancelAnimationFrame.mockRestore();
        });

        test('should not call cancelAnimationFrame if no pending frame', () => {
            const mockCancelAnimationFrame = jest.spyOn(global, 'cancelAnimationFrame');

            // No pending animation frame
            zoomPanController.animationFrameId = null;

            zoomPanController.destroy();

            expect(mockCancelAnimationFrame).not.toHaveBeenCalled();
            expect(zoomPanController.manager).toBeNull();

            mockCancelAnimationFrame.mockRestore();
        });
    });
});
