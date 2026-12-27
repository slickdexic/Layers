/**
 * Jest setup file for MediaWiki Layers extension tests
 * This file is run before each test suite
 */

// Import Jest DOM matchers (skip for now to avoid ES6 issues)
// require('@testing-library/jest-dom');

// Suppress jsdom "Not implemented" errors (navigation, prompt, etc.)
// These are expected in a test environment and create noise in test output
const originalConsoleError = console.error;
global.console.error = function ( ...args ) {
    // Filter out jsdom "Not implemented" warnings
    if ( args[ 0 ] && typeof args[ 0 ] === 'string' &&
         args[ 0 ].includes( 'Not implemented' ) ) {
        return;
    }
    // Filter out jsdom navigation errors
    if ( args[ 0 ] && typeof args[ 0 ] === 'object' &&
         args[ 0 ].type === 'not implemented' ) {
        return;
    }
    originalConsoleError.apply( console, args );
};

// Mock console methods in tests to reduce noise while keeping spy
// ability. Using jest.spyOn preserves original behavior and allows
// tests to assert on console output when needed (P3-060).
jest.spyOn( console, 'log' ).mockImplementation( () => {} );
jest.spyOn( console, 'warn' ).mockImplementation( () => {} );
jest.spyOn( console, 'debug' ).mockImplementation( () => {} );
jest.spyOn( console, 'info' ).mockImplementation( () => {} );

// Mock window.alert and confirm
global.alert = jest.fn();
global.confirm = jest.fn(function () {
    return true; });

// Mock CSS.escape for DOM queries with special characters
if ( typeof global.CSS === 'undefined' ) {
    global.CSS = {
        escape: function ( str ) {
            // Basic CSS.escape polyfill for tests
            return String( str ).replace( /([^\w\u0080-\uFFFF-])/g, '\\$1' );
        }
    };
}

// Mock browser APIs that might be used
Object.defineProperty(window, 'localStorage', {
    value: {
        getItem: jest.fn(),
        setItem: jest.fn(),
        removeItem: jest.fn(),
        clear: jest.fn()
    },
    writable: true
});

Object.defineProperty(window, 'sessionStorage', {
    value: {
        getItem: jest.fn(),
        setItem: jest.fn(),
        removeItem: jest.fn(),
        clear: jest.fn()
    },
    writable: true
});

// Mock HTMLCanvasElement and its context
HTMLCanvasElement.prototype.getContext = jest.fn(function () {
    return {
        fillRect: jest.fn(),
        strokeRect: jest.fn(),
        clearRect: jest.fn(),
        getImageData: jest.fn(function () {
            return { data: new Array(4) }; }),
    putImageData: jest.fn(),
    createImageData: jest.fn(function () {
        return { data: new Array(4) }; }),
    setTransform: jest.fn(),
    resetTransform: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    translate: jest.fn(),
    scale: jest.fn(),
    rotate: jest.fn(),
    transform: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    closePath: jest.fn(),
    stroke: jest.fn(),
    fill: jest.fn(),
    arc: jest.fn(),
    rect: jest.fn(),
    drawImage: jest.fn(),
    measureText: jest.fn(function () {
        return { width: 100 }; }),
    fillText: jest.fn(),
    strokeText: jest.fn()
    };
});

// Mock HTMLCanvasElement methods
HTMLCanvasElement.prototype.toDataURL = jest.fn(function () {
    return 'data:image/png;base64,test'; });
HTMLCanvasElement.prototype.toBlob = jest.fn(function ( callback ) {
    callback(new Blob());
});

// Global test utilities
global.createMockLayer = function ( overrides ) {
    overrides = overrides || {};
    return Object.assign({
        id: 'test-layer-' + Math.random().toString(36).slice(2, 11),
        type: 'rectangle',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        fillColor: '#000000',
        strokeColor: '#000000',
        strokeWidth: 1,
        opacity: 1,
        visible: true,
        locked: false,
        name: 'Test Layer'
    }, overrides);
};

// Provide a minimal mw global early to avoid ReferenceError in modules that check typeof mw
if ( typeof global.mw === 'undefined' ) {
    global.mw = {
        config: {
            get: function () {
                return undefined;
            }
        },
        log: Object.assign(
            jest.fn(),
            {
                warn: jest.fn(),
                error: jest.fn(),
                deprecate: jest.fn()
            }
        ),
        hook: function ( _name ) {
            const callbacks = [];
            return {
                add: function ( callback ) {
                    callbacks.push( callback );
                    return this;
                },
                fire: function () {
                    const args = Array.prototype.slice.call( arguments );
                    callbacks.forEach( function ( callback ) {
                        callback.apply( null, args );
                    } );
                    return this;
                }
            };
        },
        // Mock mw.ext.layers namespace for LayerDefaults
        ext: {
            layers: {
                LayerDefaults: {
                    FONT_SIZE: 16,
                    FONT_FAMILY: 'Arial, sans-serif',
                    STROKE_WIDTH: 2,
                    STROKE_COLOR: '#000000',
                    MAX_STROKE_WIDTH: 50,
                    OPACITY: 1,
                    FILL_OPACITY: 1,
                    SHADOW_BLUR: 8,
                    MAX_SHADOW_BLUR: 64,
                    SHADOW_OFFSET_X: 2,
                    SHADOW_OFFSET_Y: 2,
                    SHADOW_COLOR: '#000000',
                    MAX_SHADOW_SPREAD: 50,
                    MAX_TEXT_SHADOW_BLUR: 50,
                    MIN_SLIDE_DIMENSION: 50,
                    MAX_SLIDE_DIMENSION: 4096,
                    MAX_HISTORY_SIZE: 50,
                    MAX_IMAGE_CACHE_SIZE: 50,
                    MAX_TEXT_LENGTH: 1000,
                    MAX_TEXTAREA_LENGTH: 5000,
                    FILL_COLOR: 'transparent',
                    TEXT_STROKE_COLOR: '#000000',
                    FRAME_INTERVAL_60FPS: 16,
                    AUTO_SAVE_DEBOUNCE: 2000
                }
            }
        }
    };
}

// Initialize MessageHelper singleton for tests
// This mimics what happens in the browser when MessageHelper.js loads
( function () {
    function MessageHelper() {
        this.cache = {};
        this.cacheEnabled = true;
    }

    MessageHelper.prototype.get = function ( key, fallback ) {
        if ( typeof key !== 'string' || !key ) {
            return fallback || '';
        }

        // Check cache first
        if ( this.cacheEnabled && Object.prototype.hasOwnProperty.call( this.cache, key ) ) {
            return this.cache[ key ];
        }

        let result = fallback || '';

        try {
            // Try standard mw.message API first
            if ( typeof mw !== 'undefined' && mw.message ) {
                const msg = mw.message( key );
                if ( msg && !msg.exists ) {
                    result = fallback || key;
                } else if ( msg && typeof msg.text === 'function' ) {
                    result = msg.text();
                }
            } else if ( typeof mw !== 'undefined' && mw.msg ) {
                result = mw.msg( key );
            }
        } catch ( e ) {
            result = fallback || key;
        }

        if ( this.cacheEnabled ) {
            this.cache[ key ] = result;
        }

        return result;
    };

    MessageHelper.prototype.getWithParams = function ( key ) {
        const params = Array.prototype.slice.call( arguments, 1 );

        try {
            if ( typeof mw !== 'undefined' && mw.message ) {
                const msg = mw.message.apply( mw, [ key ].concat( params ) );
                if ( msg && typeof msg.text === 'function' ) {
                    return msg.text();
                }
            }
        } catch ( e ) {
            // Fall through
        }

        let result = this.get( key, key );
        for ( let i = 0; i < params.length; i++ ) {
            result = result.replace( '$' + ( i + 1 ), String( params[ i ] ) );
        }
        return result;
    };

    MessageHelper.prototype.exists = function ( key ) {
        try {
            if ( typeof mw !== 'undefined' && mw.message ) {
                const msg = mw.message( key );
                return msg && msg.exists !== false;
            }
        } catch ( e ) {
            // Assume doesn't exist on error
        }
        return false;
    };

    MessageHelper.prototype.clearCache = function () {
        this.cache = {};
    };

    MessageHelper.prototype.setCacheEnabled = function ( enabled ) {
        this.cacheEnabled = !!enabled;
        if ( !enabled ) {
            this.clearCache();
        }
    };

    // Create singleton and export to window/global for tests
    const messageHelper = new MessageHelper();
    global.LayersMessageHelper = MessageHelper;
    global.layersMessages = messageHelper;
    if ( typeof window !== 'undefined' ) {
        window.LayersMessageHelper = MessageHelper;
        window.layersMessages = messageHelper;
    }
} )();

global.createMockEditor = function () {
    return {
        canvas: document.createElement('canvas'),
        context: document.createElement('canvas').getContext('2d'),
        layers: [],
        selectedLayerIds: [],
        currentTool: 'pointer',
        isModified: false,
        scale: 1,
        offsetX: 0,
        offsetY: 0
    };
};

// Initialize PropertyBuilders for PropertiesForm tests
// This must happen after window.Layers is set up
( function () {
    // Ensure Layers namespace exists
    if ( typeof window !== 'undefined' ) {
        window.Layers = window.Layers || {};
        window.Layers.UI = window.Layers.UI || {};

        // Load LayersConstants module for z-index values
        try {
            const LayersConstants = require( '../../resources/ext.layers.editor/LayersConstants.js' );
            window.Layers.Constants = LayersConstants;
        } catch ( e ) {
            // LayersConstants not found, provide default z-index values
            window.Layers.Constants = {
                Z_INDEX: {
                    CANVAS_BACKGROUND: 1,
                    CANVAS_FOREGROUND: 2,
                    SLIDE_CONTROLS: 10,
                    CANVAS_OVERLAY: 1000,
                    TEXT_INPUT: 1001,
                    LIGHTBOX_CONTROLS: 1001,
                    EDITOR_BASE: 10000,
                    CONTEXT_MENU: 10000,
                    LAYER_PANEL: 10001,
                    INLINE_TEXT_EDITOR: 10002,
                    MODAL_OVERLAY: 100000,
                    EDITOR_FULLSCREEN: 999999,
                    COLOR_PICKER: 1000000,
                    COLOR_PICKER_CONTENT: 1000001,
                    TEXT_INPUT_MODAL: 1000002,
                    LIBRARY_PANEL: 1000010,
                    LIBRARY_OVERLAY: 1000011
                }
            };
        }

        // Load PropertyBuilders module
        try {
            const PropertyBuilders = require( '../../resources/ext.layers.editor/ui/PropertyBuilders.js' );
            window.Layers.UI.PropertyBuilders = PropertyBuilders;
        } catch ( e ) {
            // PropertyBuilders not found, tests will use fallback
        }

        // Load LogSanitizer utility for sanitizeLogMessage delegation
        try {
            const LogSanitizer = require( '../../resources/ext.layers.editor/utils/LogSanitizer.js' );
            window.Layers.Utils = window.Layers.Utils || {};
            window.Layers.Utils.sanitizeLogMessage = LogSanitizer.sanitizeLogMessage;
        } catch ( e ) {
            // LogSanitizer not found, tests will use fallback
        }

        // Load ViewerIcons for shared viewer icon delegation
        try {
            const ViewerIcons = require( '../../resources/ext.layers.shared/ViewerIcons.js' );
            window.Layers.ViewerIcons = ViewerIcons;
        } catch ( e ) {
            // ViewerIcons not found, tests will use fallback
        }

        // Load SetNameUtil so the shared layer-set-name rules are available the
        // same way ResourceLoader guarantees them at runtime (ext.layers and
        // ext.layers.editor both depend on ext.layers.shared).
        try {
            const SetNameUtil = require( '../../resources/ext.layers.shared/SetNameUtil.js' );
            window.Layers.SetNameUtil = SetNameUtil;
        } catch ( e ) {
            // SetNameUtil not found, callers will use their inline fallback
        }

        // Same reasoning for the freshness-cache key format, which the viewer and
        // the editor both build and must agree on byte for byte.
        try {
            const FreshnessCacheKey = require( '../../resources/ext.layers.shared/FreshnessCacheKey.js' );
            window.Layers.FreshnessCacheKey = FreshnessCacheKey;
        } catch ( e ) {
            // Not found; callers fall back to their inline format
        }
    }
}() );

// The render module provides shared arrow geometry to editor modules.
if ( typeof window !== 'undefined' ) {
    window.ArrowGeometry = require( '../../resources/ext.layers.shared/ArrowGeometry.js' );
}
