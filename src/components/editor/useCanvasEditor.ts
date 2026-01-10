'use client';

import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { Canvas, FabricImage, Rect, type FabricObject } from 'fabric';

// ============================================================================
// TYPES
// ============================================================================

export interface PrintArea {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface CanvasEditorConfig {
    canvasWidth?: number;
    canvasHeight?: number;
    zoom?: number;
    printArea?: PrintArea;
    baseImage?: string; // New: To support Full Canvas logic
}

export interface CanvasEditorAPI {
    // Core
    addImage: (url: string) => Promise<FabricObject | null>;
    addImageFromFile: (file: File) => Promise<FabricObject | null>;
    addText: (text: string, options?: object) => void;
    clearCanvas: () => void;
    exportHighRes: (multiplier?: number) => string | null;
    exportWithGuide: () => string | null;
    getCanvas: () => Canvas | null;
    isReady: boolean;

    // Selection
    getActiveObject: () => FabricObject | null;
    onSelectionChange: (callback: (obj: FabricObject | null) => void) => () => void;
    isTextObject: (obj: FabricObject | null) => boolean;
    isImageObject: (obj: FabricObject | null) => boolean;

    // Object Manipulation
    setObjectOpacity: (opacity: number) => void;
    deleteActiveObject: () => void;
    duplicateActiveObject: () => void;
    flipActiveObject: (direction: 'horizontal' | 'vertical') => void;
    rotateActiveObject: (angle: number) => void;

    // Layer Order
    bringForward: () => void;
    sendBackward: () => void;
    bringToFront: () => void;
    sendToBack: () => void;

    // Position
    centerObject: () => void;
    alignObject: (alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;

    // Text Properties
    setTextProperty: (property: string, value: unknown) => void;
    getTextProperty: (property: string) => unknown;
    toggleUppercase: () => void;

    // Image Tools
    removeBackground: () => void;
    togglePattern: () => void;

    // Cropping
    isCropping: boolean;
    startCropMode: () => void;
    applyCrop: () => void;
    cancelCrop: () => void;

    // Layers (for live sync with LayerPanel)
    layers: FabricObject[];

    // State Persistence (for multi-view)
    saveState: () => string | null;
    loadState: (json: string) => Promise<void>;
    updatePrintArea: () => void;
    loadView: (json: string) => Promise<void>;
    hasObjects: () => boolean;
}

// ============================================================================
// DEFAULT CONFIG
// ============================================================================

const DEFAULT_CONFIG: Required<Omit<CanvasEditorConfig, 'baseImage'>> & { baseImage?: string } = {
    canvasWidth: 400,
    canvasHeight: 400,
    zoom: 100,
    printArea: { left: 0, top: 0, width: 1, height: 1 },
    baseImage: undefined,
};

// ============================================================================
// HOOK IMPLEMENTATION
// ============================================================================

export function useCanvasEditor(
    containerRef: React.RefObject<HTMLDivElement | null>,
    config: CanvasEditorConfig = {}
): CanvasEditorAPI {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const fabricRef = useRef<Canvas | null>(null);
    const [isReady, setIsReady] = useState(false);

    // Track if component is truly mounted (survives HMR re-renders)
    const isMountedRef = useRef(false);
    const initAttemptedRef = useRef(false);

    // Cropping state
    const [isCropping, setIsCropping] = useState(false);
    const cropRectRef = useRef<Rect | null>(null);
    const cropSourceRef = useRef<FabricImage | null>(null);

    // Layers state (for live sync with LayerPanel)
    const [layers, setLayers] = useState<FabricObject[]>([]);

    // Debounce timer ref for syncLayers to prevent React crashes on rapid updates
    const syncDebounceRef = useRef<NodeJS.Timeout | null>(null);

    // RACE CONDITION LOCK: Prevents syncLayers from firing during loadFromJSON
    // When loadFromJSON runs, it triggers 'object:added' for each object which calls syncLayers
    const isStateLoading = useRef(false);


    // Track when container becomes available (for conditional rendering)
    const [containerAvailable, setContainerAvailable] = useState(false);

    const { canvasWidth, canvasHeight, zoom, printArea } = useMemo(() => ({
        ...DEFAULT_CONFIG,
        ...config,
    }), [config]);


    // --------------------------------------------------------------------------
    // NOTE: Background image loading moved to the useEffect at line ~535
    // that also calls updatePrintArea() after loading.
    // --------------------------------------------------------------------------

    // We should triggering it.
    // I'll leave the trigger out for this step to avoid hoisting errors, and check if existing effects handle it.


    // --------------------------------------------------------------------------
    // DETECT CONTAINER AVAILABILITY (for conditionally rendered containers)
    // --------------------------------------------------------------------------
    useEffect(() => {
        // Check immediately
        if (containerRef.current && !containerAvailable) {
            console.log('[CanvasEditor] Container became available!');
            setContainerAvailable(true);
        }

        // Also poll in case of delayed rendering
        const checkInterval = setInterval(() => {
            if (containerRef.current && !containerAvailable) {
                console.log('[CanvasEditor] Container became available (via poll)!');
                setContainerAvailable(true);
                clearInterval(checkInterval);
            }
        }, 100);

        return () => clearInterval(checkInterval);
    }, [containerRef, containerAvailable]);

    // --------------------------------------------------------------------------
    // INITIALIZE CANVAS (HARDENED - waits for containerAvailable)
    // --------------------------------------------------------------------------
    useEffect(() => {
        isMountedRef.current = true;
        console.log('[CanvasEditor] Init effect. containerRef:', !!containerRef.current, 'fabricRef:', !!fabricRef.current, 'containerAvailable:', containerAvailable);

        // Guard: Don't re-init if already initialized or attempted
        if (fabricRef.current) {
            console.log('[CanvasEditor] Canvas already exists, skipping init.');
            setIsReady(true); // Ensure isReady is true if canvas exists
            return;
        }

        // Guard: Can't init without container
        if (!containerRef.current) {
            console.log('[CanvasEditor] Container not ready, will retry on next render.');
            return;
        }

        // Guard: Prevent double init attempts
        if (initAttemptedRef.current) {
            console.log('[CanvasEditor] Init already attempted, skipping.');
            return;
        }

        initAttemptedRef.current = true;
        console.log('[CanvasEditor] Creating new canvas...');

        // SYNCHRONOUS canvas creation
        const canvasEl = document.createElement('canvas');
        canvasEl.id = 'fabric-editor-canvas';
        containerRef.current.appendChild(canvasEl);
        canvasRef.current = canvasEl;

        const canvas = new Canvas(canvasEl, {
            width: canvasWidth,
            height: canvasHeight,
            backgroundColor: 'transparent',
            selection: true,
            preserveObjectStacking: true,
            enableRetinaScaling: true,
        });

        // SYNCHRONOUSLY assign to ref before any async operations
        fabricRef.current = canvas;

        // GLOBAL FALLBACK: Assign to window for debugging and fallback access
        // This survives React closure issues and HMR
        if (typeof window !== 'undefined') {
            (window as unknown as { fabricCanvas: Canvas | null }).fabricCanvas = canvas;
            console.log('[CanvasEditor] Global canvas assigned to window.fabricCanvas');
        }

        setIsReady(true);
        console.log('[CanvasEditor] Canvas created and ready! fabricRef is now:', !!fabricRef.current);

        const container = containerRef.current;
        return () => {
            console.log('[CanvasEditor] Cleanup triggered. isMounted:', isMountedRef.current);
            isMountedRef.current = false;

            // Only dispose if truly unmounting
            if (fabricRef.current) {
                console.log('[CanvasEditor] Disposing canvas...');
                canvas.dispose();
                fabricRef.current = null;

                // Clean up global fallback
                if (typeof window !== 'undefined') {
                    (window as unknown as { fabricCanvas: Canvas | null }).fabricCanvas = null;
                }
            }

            if (canvasRef.current && container) {
                try {
                    container.removeChild(canvasRef.current);
                } catch {
                    console.log('[CanvasEditor] Canvas element already removed.');
                }
            }
            canvasRef.current = null;
            initAttemptedRef.current = false;
            setIsReady(false);
            console.log('[CanvasEditor] Canvas disposed.');
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [containerRef, containerAvailable]); // Re-init when container becomes available

    // --------------------------------------------------------------------------
    // UPDATE PRINT AREA & GUIDES
    // --------------------------------------------------------------------------
    useEffect(() => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        // Update Canvas Dimensions
        canvas.setDimensions({ width: canvasWidth, height: canvasHeight });

        // NOTE: clipPath removed - the canvas element itself clips content naturally.
        // The excessive clipPath was causing quadrant clipping issues.
        // Visual guide (dashed border) is handled by CSS in CanvasEditor.tsx

        canvas.renderAll();

    }, [canvasWidth, canvasHeight, zoom, isReady]);

    // --------------------------------------------------------------------------
    // RESPONSIVE RESIZE
    // --------------------------------------------------------------------------
    useEffect(() => {
        if (!containerRef.current || !fabricRef.current) return;

        const container = containerRef.current;
        const canvas = fabricRef.current;

        const handleResize = () => {
            const containerWidth = container.clientWidth;
            const containerHeight = container.clientHeight;
            const aspectRatio = canvasWidth / canvasHeight;

            let newWidth = containerWidth;
            let newHeight = containerWidth / aspectRatio;

            if (newHeight > containerHeight) {
                newHeight = containerHeight;
                newWidth = containerHeight * aspectRatio;
            }

            canvas.setDimensions({ width: newWidth, height: newHeight }, { cssOnly: true });
            canvas.renderAll();
        };

        handleResize();
        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);

        return () => resizeObserver.disconnect();
    }, [containerRef, canvasWidth, canvasHeight, isReady]);

    // --------------------------------------------------------------------------
    // LAYER SYNC (for LayerPanel live updates) - DEBOUNCED
    // --------------------------------------------------------------------------
    const syncLayers = useCallback(() => {
        // GUARD: Skip if we're currently loading state from JSON
        // This prevents infinite loop: loadFromJSON -> object:added -> syncLayers -> re-render
        if (isStateLoading.current) {
            console.log('[syncLayers] Skipping - isStateLoading lock is active');
            return;
        }

        // Debounce to prevent React crashes on rapid updates (e.g., loadView triggering 50 object:added events)
        if (syncDebounceRef.current) {
            clearTimeout(syncDebounceRef.current);
        }

        syncDebounceRef.current = setTimeout(() => {
            const canvas = fabricRef.current;
            if (!canvas) return;

            // Get all objects, filter out any internal/system objects if needed
            const objects = canvas.getObjects().filter(obj => {
                // Exclude crop rect and visual guide from layer list
                if (obj === cropRectRef.current) return false;

                // Use 'id' check safely
                if ((obj as unknown as { id?: string }).id === 'print-area-guide') return false;

                // Exclude objects explicitly marked to be hidden from layers
                if ((obj as unknown as { excludeFromLayers?: boolean }).excludeFromLayers) return false;

                // Exclude clip paths if they somehow appear in the objects list
                if (obj.type === 'clipPath') return false;

                return true;
            });

            // Fabric stores objects Bottom-to-Top (Paint Order).
            // UI should display Top-to-Bottom (Stack Order).
            setLayers([...objects].reverse());
            console.log('[syncLayers] Synced', objects.length, 'layers');
        }, 100); // 100ms debounce
    }, []);

    // --------------------------------------------------------------------------
    // API: UPDATE PRINT AREA (Uses Canvas Dimensions, NOT Background Image)
    // --------------------------------------------------------------------------
    const updatePrintArea = useCallback(() => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        // 1. Set Physical Dimensions (NO ZOOM - CSS handles container scaling)
        canvas.setDimensions({ width: canvasWidth, height: canvasHeight });
        canvas.setZoom(1); // Always 1 - zoom is handled by CSS container scaling

        // ========================================================================
        // STEP 1: PURGE - Remove old guides (keep user designs)
        // ========================================================================
        canvas.discardActiveObject();
        const objectsToRemove: FabricObject[] = [];

        [...canvas.getObjects()].forEach(obj => {
            const objId = (obj as { id?: string }).id || '';

            // Keep user designs and text
            const isUserDesign =
                objId === 'uploaded-design' ||
                objId.startsWith('user-');
            const isUserText = obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox';

            if (isUserDesign || isUserText) {
                return; // Keep it
            }

            // Remove everything else (guides, rects, etc.)
            objectsToRemove.push(obj);
        });

        console.log('[updatePrintArea] Purging:', objectsToRemove.length, 'objects');
        objectsToRemove.forEach(obj => canvas.remove(obj));

        // ========================================================================
        // STEP 2: CALCULATE GUIDE POSITION (From Canvas Dimensions)
        // ========================================================================
        // The canvas is sized to match the HTML img via CanvasEditor.tsx
        // So we use canvasWidth/canvasHeight directly instead of backgroundImage
        if (!printArea) return;

        // Normalize percentages (0-1 range expected from printArea props)
        const pLeft = printArea.left > 1 ? printArea.left / 100 : printArea.left;
        const pTop = printArea.top > 1 ? printArea.top / 100 : printArea.top;
        const pWidth = printArea.width > 1 ? printArea.width / 100 : printArea.width;
        const pHeight = printArea.height > 1 ? printArea.height / 100 : printArea.height;

        // Canvas dimensions ARE the product image dimensions (via CanvasEditor sizing)
        const guideLeft = canvasWidth * pLeft;
        const guideTop = canvasHeight * pTop;
        const guideW = canvasWidth * pWidth;
        const guideH = canvasHeight * pHeight;

        console.log(`[GUIDE] Canvas: ${canvasWidth}x${canvasHeight}`);
        console.log(`[GUIDE] PrintArea: L=${(pLeft * 100).toFixed(1)}% T=${(pTop * 100).toFixed(1)}% W=${(pWidth * 100).toFixed(1)}% H=${(pHeight * 100).toFixed(1)}%`);
        console.log(`[GUIDE] Position: x=${guideLeft.toFixed(1)} y=${guideTop.toFixed(1)} w=${guideW.toFixed(1)} h=${guideH.toFixed(1)}`);

        // ========================================================================
        // STEP 3: DRAW THE VISUAL GUIDE
        // ========================================================================
        const guide = new Rect({
            left: guideLeft,
            top: guideTop,
            width: guideW,
            height: guideH,
            fill: 'transparent',
            stroke: 'rgba(0, 0, 255, 0.5)',
            strokeWidth: 2,
            strokeDashArray: [5, 5],
            selectable: false,
            evented: false,
            id: 'print-area-guide',
            excludeFromLayers: true,
            originX: 'left',
            originY: 'top',
            absolutePositioned: true,
        });
        canvas.add(guide);
        canvas.sendObjectToBack(guide);

        // Ensure no global clipping
        canvas.clipPath = undefined;
        canvas.requestRenderAll();
    }, [canvasWidth, canvasHeight, printArea]);


    // --------------------------------------------------------------------------
    // TRIGGER PRINT AREA UPDATE (No Background Image - LAYER 1 HTML shows product)
    // --------------------------------------------------------------------------
    // The product is displayed by LAYER 1 HTML img in CanvasEditor.tsx
    // The Fabric canvas is transparent and only shows the guide + user designs
    useEffect(() => {
        if (isReady) {
            console.log('[CanvasEditor] Ready - calling updatePrintArea');
            updatePrintArea();
        }
    }, [isReady, updatePrintArea, zoom, printArea]);



    useEffect(() => {
        const canvas = fabricRef.current;
        if (!canvas || !isReady) return;

        // Sync layers on any object change
        canvas.on('object:added', syncLayers);
        canvas.on('object:removed', syncLayers);
        canvas.on('object:modified', syncLayers);

        // Initial sync
        syncLayers();

        return () => {
            canvas.off('object:added', syncLayers);
            canvas.off('object:removed', syncLayers);
            canvas.off('object:modified', syncLayers);
        };
    }, [isReady, syncLayers]);

    // --------------------------------------------------------------------------
    // API: ADD IMAGE (with heavy debug logging and global fallback)
    // --------------------------------------------------------------------------
    const addImage = useCallback((url: string): Promise<FabricObject | null> => {
        console.log('[addImage] 1. Called with URL:', url ? url.substring(0, 100) + '...' : 'EMPTY');

        // Try ref first, then global fallback
        let canvas = fabricRef.current;
        if (!canvas && typeof window !== 'undefined') {
            canvas = (window as unknown as { fabricCanvas: Canvas | null }).fabricCanvas;
            if (canvas) {
                console.log('[addImage] Using global window.fabricCanvas fallback!');
            }
        }

        if (!canvas) {
            console.error('[addImage] CRITICAL: Canvas is null everywhere (Ref & Window). Init failed entirely.');
            return Promise.resolve(null);
        }
        if (!url) {
            console.error('[addImage] CRITICAL: URL is empty!');
            return Promise.resolve(null);
        }

        console.log('[addImage] 2. Canvas exists, attempting FabricImage.fromURL...');

        // Use the top-level FabricImage import directly (Fabric v6+)
        return FabricImage.fromURL(url, { crossOrigin: 'anonymous' })
            .then((img) => {
                console.log('[addImage] 3. fromURL resolved. Image object:', img);

                if (!img) {
                    console.error('[addImage] CRITICAL: Image object is null after fromURL!');
                    return null;
                }

                // Log dimensions
                console.log('[addImage] 4. Image dimensions:', img.width, 'x', img.height);

                // Calculate print area center for positioning
                const pLeft = printArea ? (printArea.left > 1 ? printArea.left / 100 : printArea.left) : 0.25;
                const pTop = printArea ? (printArea.top > 1 ? printArea.top / 100 : printArea.top) : 0.25;
                const pWidth = printArea ? (printArea.width > 1 ? printArea.width / 100 : printArea.width) : 0.5;
                const pHeight = printArea ? (printArea.height > 1 ? printArea.height / 100 : printArea.height) : 0.5;

                // Print area dimensions in pixels
                const printAreaWidthPx = canvasWidth * pWidth;
                const printAreaHeightPx = canvasHeight * pHeight;
                const printCenterX = canvasWidth * (pLeft + pWidth / 2);
                const printCenterY = canvasHeight * (pTop + pHeight / 2);

                // Scale image to fit inside print area (80% max)
                const maxWidth = printAreaWidthPx * 0.8;
                const maxHeight = printAreaHeightPx * 0.8;
                const effectiveWidth = img.width || 500;
                const effectiveHeight = img.height || 500;
                console.log('[addImage] 5. Print area:', printAreaWidthPx, 'x', printAreaHeightPx, 'Center:', printCenterX, printCenterY);

                // Scale to fit within print area
                const widthScale = maxWidth / effectiveWidth;
                const heightScale = maxHeight / effectiveHeight;
                const fitScale = Math.min(widthScale, heightScale, 1); // Don't upscale

                if (fitScale < 1) {
                    img.scale(fitScale);
                    console.log('[addImage] 5a. Scaled to fit:', fitScale);
                }

                // Position at print area center
                img.set({
                    left: printCenterX,
                    top: printCenterY,
                    originX: 'center',
                    originY: 'center',
                });
                console.log('[addImage] 6. Positioned at print area center:', printCenterX, printCenterY);

                // ClipPath DISABLED - just show the guide, no masking for now
                // if (clipPathRef.current) {
                //     img.clipPath = clipPathRef.current;
                //     console.log('[addImage] 7a. ClipPath applied to image');
                // }

                // Add & Activate
                canvas.add(img);
                console.log('[addImage] 8. Added to canvas. Object count:', canvas.getObjects().length);

                canvas.setActiveObject(img);
                console.log('[addImage] 9. Set as active object');

                // Explicit Render
                canvas.requestRenderAll();
                console.log('[addImage] 10. Requested render all');

                // Manual Sync
                syncLayers();
                console.log('[addImage] 11. syncLayers called. SUCCESS!');

                return img;
            })
            .catch((err) => {
                console.error('[addImage] ERROR in fromURL promise:', err);
                alert('Error loading image: ' + (err instanceof Error ? err.message : String(err)));
                return null;
            });
    }, [syncLayers, canvasWidth, canvasHeight, printArea]);

    // --------------------------------------------------------------------------
    // API: ADD TEXT
    // --------------------------------------------------------------------------
    const addText = useCallback((text: string, options: object = {}) => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        import('fabric').then(({ IText }) => {
            // Calculate print area center for positioning
            const pLeft = printArea ? (printArea.left > 1 ? printArea.left / 100 : printArea.left) : 0.25;
            const pTop = printArea ? (printArea.top > 1 ? printArea.top / 100 : printArea.top) : 0.25;
            const pWidth = printArea ? (printArea.width > 1 ? printArea.width / 100 : printArea.width) : 0.5;
            const pHeight = printArea ? (printArea.height > 1 ? printArea.height / 100 : printArea.height) : 0.5;

            const printCenterX = canvasWidth * (pLeft + pWidth / 2);
            const printCenterY = canvasHeight * (pTop + pHeight / 2);

            const textObj = new IText(text, {
                left: printCenterX,
                top: printCenterY,
                originX: 'center',
                originY: 'center',
                fontSize: 40,
                fill: '#000000',
                fontFamily: 'Arial',
                ...options,
            });

            canvas.add(textObj);
            canvas.setActiveObject(textObj);
            canvas.renderAll();
        });
    }, [canvasWidth, canvasHeight, printArea]);

    // --------------------------------------------------------------------------
    // API: CLEAR CANVAS
    // --------------------------------------------------------------------------
    const clearCanvas = useCallback(() => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        canvas.clear();
        canvas.backgroundColor = 'transparent';

        // Restore print area guide and clip path
        updatePrintArea();

        setLayers([]); // Reset layer state
    }, [updatePrintArea]);

    // --------------------------------------------------------------------------
    // API: EXPORT
    // --------------------------------------------------------------------------
    const exportHighRes = useCallback((multiplier: number = 3): string | null => {
        const canvas = fabricRef.current;
        if (!canvas) return null;

        try {
            return canvas.toDataURL({ format: 'png', multiplier });
        } catch (error) {
            console.error('Export failed:', error);
            return null;
        }
    }, []);

    const exportWithGuide = useCallback((): string | null => {
        const canvas = fabricRef.current;
        if (!canvas) return null;

        try {
            return canvas.toDataURL({ format: 'png', multiplier: 1 });
        } catch (error) {
            console.error('Export failed:', error);
            return null;
        }
    }, []);

    // --------------------------------------------------------------------------
    // API: GET CANVAS
    // --------------------------------------------------------------------------
    const getCanvas = useCallback((): Canvas | null => fabricRef.current, []);

    // --------------------------------------------------------------------------
    // API: ADD IMAGE FROM FILE
    // --------------------------------------------------------------------------
    const addImageFromFile = useCallback(async (file: File): Promise<FabricObject | null> => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                const dataUrl = e.target?.result as string;
                if (dataUrl) {
                    const result = await addImage(dataUrl);
                    resolve(result);
                } else {
                    resolve(null);
                }
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
        });
    }, [addImage]);

    // --------------------------------------------------------------------------
    // API: GET ACTIVE OBJECT
    // --------------------------------------------------------------------------
    const getActiveObject = useCallback((): FabricObject | null => {
        const canvas = fabricRef.current;
        return canvas?.getActiveObject() || null;
    }, []);

    // --------------------------------------------------------------------------
    // API: SET OBJECT OPACITY
    // --------------------------------------------------------------------------
    const setObjectOpacity = useCallback((opacity: number) => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (activeObj) {
            activeObj.set('opacity', opacity);
            canvas?.renderAll();
        }
    }, []);

    // --------------------------------------------------------------------------
    // API: DELETE ACTIVE OBJECT
    // --------------------------------------------------------------------------
    const deleteActiveObject = useCallback(() => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (activeObj) {
            canvas?.remove(activeObj);
            canvas?.discardActiveObject();
            canvas?.renderAll();
        }
    }, []);

    // --------------------------------------------------------------------------
    // API: DUPLICATE ACTIVE OBJECT
    // --------------------------------------------------------------------------
    const duplicateActiveObject = useCallback(() => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj || !canvas) return;

        activeObj.clone().then((cloned: FabricObject) => {
            cloned.set({
                left: (activeObj.left || 0) + 20,
                top: (activeObj.top || 0) + 20,
            });
            canvas.add(cloned);
            canvas.setActiveObject(cloned);
            canvas.renderAll();
        });
    }, []);

    // --------------------------------------------------------------------------
    // API: FLIP ACTIVE OBJECT
    // --------------------------------------------------------------------------
    const flipActiveObject = useCallback((direction: 'horizontal' | 'vertical') => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj) return;

        if (direction === 'horizontal') {
            activeObj.set('flipX', !activeObj.flipX);
        } else {
            activeObj.set('flipY', !activeObj.flipY);
        }
        canvas?.renderAll();
    }, []);

    // --------------------------------------------------------------------------
    // API: ROTATE ACTIVE OBJECT
    // --------------------------------------------------------------------------
    const rotateActiveObject = useCallback((angle: number) => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj) return;

        activeObj.rotate((activeObj.angle || 0) + angle);
        canvas?.renderAll();
    }, []);

    // --------------------------------------------------------------------------
    // API: LAYER ORDER
    // --------------------------------------------------------------------------
    const bringForward = useCallback(() => {
        console.log('[CanvasEditor] bringForward called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        console.log('[CanvasEditor] Active object:', activeObj);
        if (activeObj) {
            canvas?.bringObjectForward(activeObj);
            canvas?.renderAll();
            console.log('[CanvasEditor] bringForward executed');
        }
    }, []);

    const sendBackward = useCallback(() => {
        console.log('[CanvasEditor] sendBackward called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        console.log('[CanvasEditor] Active object:', activeObj);
        if (activeObj) {
            canvas?.sendObjectBackwards(activeObj);
            canvas?.renderAll();
            console.log('[CanvasEditor] sendBackward executed');
        }
    }, []);

    const bringToFront = useCallback(() => {
        console.log('[CanvasEditor] bringToFront called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        console.log('[CanvasEditor] Active object:', activeObj);
        if (activeObj) {
            canvas?.bringObjectToFront(activeObj);
            canvas?.renderAll();
            console.log('[CanvasEditor] bringToFront executed');
        }
    }, []);

    const sendToBack = useCallback(() => {
        console.log('[CanvasEditor] sendToBack called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        console.log('[CanvasEditor] Active object:', activeObj);
        if (activeObj) {
            canvas?.sendObjectToBack(activeObj);
            canvas?.renderAll();
            console.log('[CanvasEditor] sendToBack executed');
        }
    }, []);

    // --------------------------------------------------------------------------
    // API: POSITION / ALIGNMENT
    // --------------------------------------------------------------------------
    const centerObject = useCallback(() => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj) return;

        activeObj.set({
            left: canvasWidth / 2,
            top: canvasHeight / 2,
            originX: 'center',
            originY: 'center',
        });
        canvas?.renderAll();
    }, [canvasWidth, canvasHeight]);

    const alignObject = useCallback((alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj) return;

        const objWidth = (activeObj.width || 0) * (activeObj.scaleX || 1);
        const objHeight = (activeObj.height || 0) * (activeObj.scaleY || 1);

        switch (alignment) {
            case 'left':
                activeObj.set({ left: objWidth / 2, originX: 'center' });
                break;
            case 'center':
                activeObj.set({ left: canvasWidth / 2, originX: 'center' });
                break;
            case 'right':
                activeObj.set({ left: canvasWidth - objWidth / 2, originX: 'center' });
                break;
            case 'top':
                activeObj.set({ top: objHeight / 2, originY: 'center' });
                break;
            case 'middle':
                activeObj.set({ top: canvasHeight / 2, originY: 'center' });
                break;
            case 'bottom':
                activeObj.set({ top: canvasHeight - objHeight / 2, originY: 'center' });
                break;
        }
        canvas?.renderAll();
    }, [canvasWidth, canvasHeight]);

    // --------------------------------------------------------------------------
    // API: ON SELECTION CHANGE
    // --------------------------------------------------------------------------
    // Store callback ref so we can trigger it manually after loadState
    const selectionCallbackRef = useRef<((obj: FabricObject | null) => void) | null>(null);

    const onSelectionChange = useCallback((callback: (obj: FabricObject | null) => void): (() => void) => {
        const canvas = fabricRef.current;
        if (!canvas) return () => { };

        // Store the callback for manual triggering
        selectionCallbackRef.current = callback;

        const handleSelection = () => callback(canvas.getActiveObject() || null);
        const handleClear = () => callback(null);

        canvas.on('selection:created', handleSelection);
        canvas.on('selection:updated', handleSelection);
        canvas.on('selection:cleared', handleClear);

        // IMMEDIATELY trigger with current state to sync UI
        callback(canvas.getActiveObject() || null);

        return () => {
            canvas.off('selection:created', handleSelection);
            canvas.off('selection:updated', handleSelection);
            canvas.off('selection:cleared', handleClear);
            selectionCallbackRef.current = null;
        };
    }, []);

    // --------------------------------------------------------------------------
    // API: TEXT UTILITIES
    // --------------------------------------------------------------------------
    const isTextObject = useCallback((obj: FabricObject | null): boolean => {
        if (!obj) return false;
        const type = obj.type || '';
        return type === 'i-text' || type === 'text' || type === 'textbox';
    }, []);

    const setTextProperty = useCallback((property: string, value: unknown) => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj || !isTextObject(activeObj)) return;

        activeObj.set(property as keyof FabricObject, value);
        canvas?.renderAll();
    }, [isTextObject]);

    const getTextProperty = useCallback((property: string): unknown => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj || !isTextObject(activeObj)) return undefined;

        return activeObj.get(property as keyof FabricObject);
    }, [isTextObject]);

    const toggleUppercase = useCallback(() => {
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();
        if (!activeObj || !isTextObject(activeObj)) return;

        // Get current text
        const currentText = (activeObj as unknown as { text: string }).text || '';
        const isUppercase = currentText === currentText.toUpperCase();
        const newText = isUppercase ? currentText.toLowerCase() : currentText.toUpperCase();

        (activeObj as unknown as { text: string }).text = newText;
        canvas?.renderAll();
    }, [isTextObject]);



    // --------------------------------------------------------------------------
    // API: STATE PERSISTENCE (for multi-view)
    // --------------------------------------------------------------------------
    const saveState = useCallback((): string | null => {
        const canvas = fabricRef.current;
        if (!canvas) return null;

        const propertiesToInclude = [
            'id',
            'selectable',
            'evented',
            'excludeFromExport',
            'excludeFromLayers',
            'lockMovementX',
            'lockMovementY',
            'lockRotation',
            'lockScalingX',
            'lockScalingY',
            'fontFamily',
            'charSpacing',
            'lineHeight',
            'textAlign',
            'fontWeight',
            'fontStyle',
            'underline',
            'fill',
            'fontSize'
        ];

        return JSON.stringify(canvas.toObject(propertiesToInclude));
    }, []);

    const loadState = useCallback(async (json: string): Promise<void> => {
        const canvas = fabricRef.current;
        if (!canvas) return;

        // LOCK: Prevent syncLayers from firing during loadFromJSON
        isStateLoading.current = true;
        console.log('[loadState] Setting isStateLoading = true');

        try {
            console.log('[loadState] Loading state...');
            const data = JSON.parse(json);
            await canvas.loadFromJSON(data);

            // CRITICAL: Ensure all loaded objects are interactive
            // Fabric.js loadFromJSON sometimes doesn't preserve interactivity
            const objects = canvas.getObjects();
            console.log('[loadState] Loaded', objects.length, 'objects, ensuring interactivity...');

            objects.forEach(obj => {
                // Skip guide objects
                if ((obj as unknown as { id?: string }).id === 'print-area-guide') return;

                // Force interactivity on all user objects
                obj.set({
                    selectable: true,
                    evented: true,
                });
            });

            // Force render
            canvas.requestRenderAll();

            // CRITICAL: Trigger selection callback after delays
            // This ensures the subscription in CanvasEditor.tsx has been set up after React render
            const triggerSelectionSync = () => {
                const canvas = fabricRef.current;
                if (selectionCallbackRef.current && canvas) {
                    console.log('[loadState] Triggering selection callback...');
                    selectionCallbackRef.current(canvas.getActiveObject() || null);
                    return true;
                }
                return false;
            };

            // Try at 300ms (after React effects run)
            setTimeout(() => {
                if (!triggerSelectionSync()) {
                    // Retry at 500ms if first attempt failed
                    setTimeout(triggerSelectionSync, 200);
                }
            }, 300);

            console.log('[loadState] State loaded and objects made interactive.');
        } catch (error) {
            console.error('[loadState] Failed to load canvas state:', error);
        } finally {
            // UNLOCK: Release the lock after loading is complete
            isStateLoading.current = false;
            console.log('[loadState] Setting isStateLoading = false');

            // Manual sync now that lock is released
            syncLayers();
        }
    }, [syncLayers]);

    const loadView = useCallback(async (json: string) => {
        console.log('[loadView] Starting view load...');
        const canvas = fabricRef.current;
        if (!canvas) {
            console.error('[loadView] Canvas ref is null!');
            return;
        }

        // Clear canvas properly (removes all objects and resets)
        console.log('[loadView] Clearing canvas...');
        canvas.clear();
        canvas.backgroundColor = 'transparent';

        // Load state
        console.log('[loadView] Loading state...');
        await loadState(json);

        // Re-apply print area settings & guide
        console.log('[loadView] Re-applying print area...');
        updatePrintArea();

        // Force sync layers after load
        syncLayers();
        console.log('[loadView] View load complete.');
    }, [loadState, updatePrintArea, syncLayers]);

    const hasObjects = useCallback((): boolean => {
        const canvas = fabricRef.current;
        return canvas ? canvas.getObjects().length > 0 : false;
    }, []);

    // --------------------------------------------------------------------------
    // API: IMAGE UTILITIES
    // --------------------------------------------------------------------------
    const isImageObject = useCallback((obj: FabricObject | null): boolean => {
        if (!obj) return false;
        const type = obj.type || '';
        return type === 'image';
    }, []);

    // --------------------------------------------------------------------------
    // API: REMOVE BACKGROUND (White Remover)
    // Uses canvas pixel manipulation to remove white/near-white pixels
    // --------------------------------------------------------------------------
    const removeBackground = useCallback(() => {
        console.log('[CanvasEditor] removeBackground called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();

        if (!activeObj || !isImageObject(activeObj)) {
            alert('Please select an image first!');
            return;
        }

        const img = activeObj as FabricImage;
        const imgElement = img.getElement() as HTMLImageElement;

        if (!imgElement) {
            console.error('Could not get image element');
            return;
        }

        // Create a temp canvas to process pixels
        const tempCanvas = document.createElement('canvas');
        const ctx = tempCanvas.getContext('2d');
        if (!ctx) return;

        const width = imgElement.naturalWidth || imgElement.width;
        const height = imgElement.naturalHeight || imgElement.height;

        tempCanvas.width = width;
        tempCanvas.height = height;

        // Draw the original image
        ctx.drawImage(imgElement, 0, 0);

        // Get pixel data
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        // Remove white/near-white pixels (with tolerance)
        const tolerance = 50; // 0-255, higher = more aggressive
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            // Check if pixel is white-ish
            if (r > 255 - tolerance && g > 255 - tolerance && b > 255 - tolerance) {
                data[i + 3] = 0; // Set alpha to 0 (transparent)
            }
        }

        // Put modified data back
        ctx.putImageData(imageData, 0, 0);

        // Create new image from processed canvas
        const newSrc = tempCanvas.toDataURL('image/png');

        // Load new image into fabric
        FabricImage.fromURL(newSrc, { crossOrigin: 'anonymous' }).then((newImg) => {
            if (!newImg || !canvas) return;

            // Copy properties from original
            newImg.set({
                left: img.left,
                top: img.top,
                scaleX: img.scaleX,
                scaleY: img.scaleY,
                angle: img.angle,
                flipX: img.flipX,
                flipY: img.flipY,
            });

            // Remove old, add new
            canvas.remove(img);
            canvas.add(newImg);
            canvas.setActiveObject(newImg);
            canvas.renderAll();

            console.log('[CanvasEditor] Background removed successfully');
            alert('White background removed!');
        });
    }, [isImageObject]);

    // --------------------------------------------------------------------------
    // API: TOGGLE PATTERN (Tile image across canvas)
    // --------------------------------------------------------------------------
    const togglePattern = useCallback(() => {
        console.log('[CanvasEditor] togglePattern called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();

        if (!activeObj || !isImageObject(activeObj)) {
            alert('Please select an image first!');
            return;
        }

        const img = activeObj as FabricImage;
        const imgElement = img.getElement() as HTMLImageElement;

        if (!imgElement) {
            console.error('Could not get image element');
            return;
        }

        // Calculate tile size (smaller for pattern effect)
        const tileSize = 80; // Fixed tile size for pattern
        const scaleRatio = tileSize / Math.max(imgElement.naturalWidth || imgElement.width, imgElement.naturalHeight || imgElement.height);

        // Create a pattern canvas
        const patternCanvas = document.createElement('canvas');
        const patternCtx = patternCanvas.getContext('2d');
        if (!patternCtx) return;

        const scaledWidth = (imgElement.naturalWidth || imgElement.width) * scaleRatio;
        const scaledHeight = (imgElement.naturalHeight || imgElement.height) * scaleRatio;

        patternCanvas.width = scaledWidth;
        patternCanvas.height = scaledHeight;

        // Draw scaled image
        patternCtx.drawImage(imgElement, 0, 0, scaledWidth, scaledHeight);

        // Create pattern image
        const patternImg = new Image();
        patternImg.crossOrigin = 'anonymous';
        patternImg.src = patternCanvas.toDataURL('image/png');

        patternImg.onload = () => {
            // Create HTML5 pattern
            const htmlPattern = patternCtx.createPattern(patternImg, 'repeat');

            // Create a rectangle that covers the canvas (using imported Rect)
            const patternRect = new Rect({
                left: 0,
                top: 0,
                width: canvasWidth,
                height: canvasHeight,
                fill: htmlPattern as unknown as string, // Cast to satisfy Fabric.js types
                selectable: true,
                hasControls: true,
                hasBorders: true,
            });

            // Remove original image
            canvas?.remove(img);

            // Add pattern rect
            canvas?.add(patternRect);
            canvas?.setActiveObject(patternRect);
            canvas?.renderAll();

            console.log('[CanvasEditor] Pattern created successfully');
            alert('Pattern created! You can move and resize it.');
        };
    }, [isImageObject, canvasWidth, canvasHeight]);

    // --------------------------------------------------------------------------
    // API: CROPPING FUNCTIONS
    // --------------------------------------------------------------------------
    const startCropMode = useCallback(() => {
        console.log('[CanvasEditor] startCropMode called');
        const canvas = fabricRef.current;
        const activeObj = canvas?.getActiveObject();

        if (!activeObj || !isImageObject(activeObj)) {
            alert('Please select an image first!');
            return;
        }

        const img = activeObj as FabricImage;

        // Store reference to the source image
        cropSourceRef.current = img;

        // Get image position and dimensions (visual, not original pixels)
        const imgLeft = img.left || 0;
        const imgTop = img.top || 0;
        const imgWidth = (img.width || 0) * (img.scaleX || 1);
        const imgHeight = (img.height || 0) * (img.scaleY || 1);

        // Create crop selection rectangle at EXACT image position and size
        const cropRect = new Rect({
            left: imgLeft,
            top: imgTop,
            width: imgWidth,
            height: imgHeight,
            originX: img.originX || 'left',
            originY: img.originY || 'top',
            fill: 'rgba(0, 0, 0, 0.3)',
            stroke: '#00ff00',
            strokeWidth: 2,
            strokeDashArray: [5, 5],
            cornerColor: '#00ff00',
            cornerStrokeColor: '#000',
            cornerSize: 12,
            transparentCorners: false,
            hasRotatingPoint: false,
            lockRotation: true,
        });

        // Store crop rect reference
        cropRectRef.current = cropRect;

        // Lock the source image
        img.set({
            selectable: false,
            evented: false,
        });

        // Add crop rect and select it
        canvas?.add(cropRect);
        canvas?.setActiveObject(cropRect);
        canvas?.renderAll();

        setIsCropping(true);
        console.log('[CanvasEditor] Crop mode started - rect matches image exactly');
    }, [isImageObject]);

    const applyCrop = useCallback(() => {
        console.log('[CanvasEditor] applyCrop called');
        const canvas = fabricRef.current;
        const cropRect = cropRectRef.current;
        const sourceImg = cropSourceRef.current;

        if (!canvas || !cropRect || !sourceImg) {
            console.error('[CanvasEditor] Missing crop references');
            return;
        }

        const imgElement = sourceImg.getElement() as HTMLImageElement;
        if (!imgElement) {
            console.error('[CanvasEditor] No image element');
            return;
        }

        // Get the original image properties
        const origLeft = sourceImg.left || 0;
        const origTop = sourceImg.top || 0;
        const origScaleX = sourceImg.scaleX || 1;
        const origScaleY = sourceImg.scaleY || 1;
        const origWidth = sourceImg.width || imgElement.naturalWidth;
        const origHeight = sourceImg.height || imgElement.naturalHeight;

        // Get crop rect position (visual coordinates on canvas)
        const cropLeft = cropRect.left || 0;
        const cropTop = cropRect.top || 0;
        const cropVisualWidth = (cropRect.width || 0) * (cropRect.scaleX || 1);
        const cropVisualHeight = (cropRect.height || 0) * (cropRect.scaleY || 1);

        // Calculate the offset from image origin to crop origin (in visual pixels)
        const offsetX = cropLeft - origLeft;
        const offsetY = cropTop - origTop;

        // Convert visual offset to source image pixels
        const srcCropX = offsetX / origScaleX;
        const srcCropY = offsetY / origScaleY;
        const srcCropWidth = cropVisualWidth / origScaleX;
        const srcCropHeight = cropVisualHeight / origScaleY;

        // Clamp to image bounds
        const clampedX = Math.max(0, Math.min(srcCropX, origWidth));
        const clampedY = Math.max(0, Math.min(srcCropY, origHeight));
        const clampedWidth = Math.min(srcCropWidth, origWidth - clampedX);
        const clampedHeight = Math.min(srcCropHeight, origHeight - clampedY);

        if (clampedWidth <= 0 || clampedHeight <= 0) {
            alert('Crop area is outside the image!');
            return;
        }

        console.log('[CanvasEditor] Crop calculation:', {
            srcCropX: clampedX,
            srcCropY: clampedY,
            srcCropWidth: clampedWidth,
            srcCropHeight: clampedHeight,
            origScale: { x: origScaleX, y: origScaleY }
        });

        // Create a temp canvas to extract cropped area at original quality
        const tempCanvas = document.createElement('canvas');
        const ctx = tempCanvas.getContext('2d');
        if (!ctx) return;

        tempCanvas.width = clampedWidth;
        tempCanvas.height = clampedHeight;

        // Draw the cropped portion from source image
        ctx.drawImage(
            imgElement,
            clampedX, clampedY, clampedWidth, clampedHeight,
            0, 0, clampedWidth, clampedHeight
        );

        // Create new cropped image
        const croppedSrc = tempCanvas.toDataURL('image/png');

        FabricImage.fromURL(croppedSrc, { crossOrigin: 'anonymous' }).then((croppedImg) => {
            if (!croppedImg || !canvas) return;

            // CRITICAL: Apply the SAME scale as the original image
            // This makes the cropped area appear at its original visual size
            croppedImg.set({
                left: cropLeft,
                top: cropTop,
                scaleX: origScaleX,
                scaleY: origScaleY,
                originX: 'left',
                originY: 'top',
            });

            // Remove crop rect and old image
            canvas.remove(cropRect);
            canvas.remove(sourceImg);

            // Add cropped image
            canvas.add(croppedImg);
            canvas.setActiveObject(croppedImg);
            canvas.renderAll();

            // Clean up refs
            cropRectRef.current = null;
            cropSourceRef.current = null;
            setIsCropping(false);

            console.log('[CanvasEditor] Crop applied - maintained visual scale');
        });
    }, []);

    const cancelCrop = useCallback(() => {
        console.log('[CanvasEditor] cancelCrop called');
        const canvas = fabricRef.current;
        const cropRect = cropRectRef.current;
        const sourceImg = cropSourceRef.current;

        if (!canvas) return;

        // Remove crop rect
        if (cropRect) {
            canvas.remove(cropRect);
            cropRectRef.current = null;
        }

        // Unlock and reselect source image
        if (sourceImg) {
            sourceImg.set({
                selectable: true,
                evented: true,
            });
            canvas.setActiveObject(sourceImg);
            cropSourceRef.current = null;
        }

        canvas.renderAll();
        setIsCropping(false);

        console.log('[CanvasEditor] Crop cancelled');
    }, []);

    return {
        addImage,
        addImageFromFile,
        addText,
        clearCanvas,
        updatePrintArea,
        loadView,
        exportHighRes,
        exportWithGuide,
        getCanvas,
        isReady,
        getActiveObject,
        onSelectionChange,
        isTextObject,
        isImageObject,
        setObjectOpacity,
        deleteActiveObject,
        duplicateActiveObject,
        flipActiveObject,
        rotateActiveObject,
        bringForward,
        sendBackward,
        bringToFront,
        sendToBack,
        centerObject,
        alignObject,
        setTextProperty,
        getTextProperty,
        toggleUppercase,
        removeBackground,
        togglePattern,
        isCropping,
        startCropMode,
        applyCrop,
        cancelCrop,
        layers,
        saveState,
        loadState,
        hasObjects,
    };
}

export default useCanvasEditor;
