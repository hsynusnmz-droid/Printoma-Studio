'use client';

import React, { useRef, useImperativeHandle, forwardRef, useState, useEffect, useCallback } from 'react';
import { useCanvasEditor, type CanvasEditorAPI } from './useCanvasEditor';

// ============================================================================
// TYPES
// ============================================================================

export interface PrintArea {
    left: number;   // Percentage (0-1) relative to IMAGE
    top: number;    // Percentage (0-1) relative to IMAGE
    width: number;  // Percentage (0-1) relative to IMAGE
    height: number; // Percentage (0-1) relative to IMAGE
}

interface ImageBounds {
    offsetX: number;      // Left offset of image within container (px)
    offsetY: number;      // Top offset of image within container (px)
    renderedWidth: number;  // Actual rendered width of image (px)
    renderedHeight: number; // Actual rendered height of image (px)
    naturalWidth: number;   // Original image width (px)
    naturalHeight: number;  // Original image height (px)
}

// ============================================================================
// PROPS & HANDLES
// ============================================================================

export interface CanvasEditorProps {
    /** Product base image URL */
    baseImage: string;
    /** Shadows/highlights overlay URL */
    overlayImage?: string;
    /** Print area definition as percentages relative to IMAGE */
    printArea?: PrintArea;
    /** Callback when canvas is ready */
    onReady?: (api: CanvasEditorAPI) => void;
    /** Callback when selection changes */
    onSelectionChange?: (obj: import('fabric').FabricObject | null) => void;
    /** Callback when layers change (add/remove/reorder) */
    onLayerChange?: (layers: import('fabric').FabricObject[]) => void;
    /** Product solid color (hex) for multiply blend */
    productColor?: string;
    /** Additional CSS class for container */
    className?: string;
    /** Initial zoom level for the canvas (e.g., 100 for 100%) */
    zoom?: number;
}

export type CanvasEditorHandle = CanvasEditorAPI;

// ============================================================================
// DEFAULT PRINT AREA (Matches typical T-shirt chest zone)
// ============================================================================

const DEFAULT_PRINT_AREA: PrintArea = {
    left: 0.25,
    top: 0.20,
    width: 0.50,
    height: 0.50,
};

// ============================================================================
// COMPONENT IMPLEMENTATION
// ============================================================================

/**
 * CanvasEditor Component - Printful 5-Layer Sandwich Architecture
 * 
 * Layer 1 (Bottom): Color Background (mix-blend-mode: multiply)
 * Layer 2: Base Product Image (white t-shirt)
 * Layer 3: Print Area Container (CSS positioned relative to IMAGE bounds)
 * Layer 4: Fabric Canvas (100% of Layer 3)
 * Layer 5 (Top): Shadow/Texture Overlay (pointer-events: none)
 */
const CanvasEditor = forwardRef<CanvasEditorHandle, CanvasEditorProps>(
    (
        {
            baseImage,
            overlayImage,
            printArea = DEFAULT_PRINT_AREA,
            onReady,
            onSelectionChange,
            onLayerChange,
            productColor = '#ffffff',
            className = '',
            zoom = 100,
        },
        ref
    ) => {
        const containerRef = useRef<HTMLDivElement>(null);
        const canvasContainerRef = useRef<HTMLDivElement>(null);
        const imageRef = useRef<HTMLImageElement>(null);

        // Track image bounds within container (accounts for object-fit: contain)

        const [imageBounds, setImageBounds] = useState<ImageBounds>({
            offsetX: 0,
            offsetY: 0,
            renderedWidth: 0,
            renderedHeight: 0,
            naturalWidth: 0,
            naturalHeight: 0,
        });

        // Calculate the actual image bounds within the container
        const calculateImageBounds = useCallback(() => {
            const container = containerRef.current;
            const img = imageRef.current;
            if (!container || !img || !img.naturalWidth || !img.naturalHeight) return;

            const containerRect = container.getBoundingClientRect();
            const containerWidth = containerRect.width;
            const containerHeight = containerRect.height;

            const imgAspect = img.naturalWidth / img.naturalHeight;
            const containerAspect = containerWidth / containerHeight;

            let renderedWidth: number, renderedHeight: number, offsetX: number, offsetY: number;

            if (imgAspect > containerAspect) {
                // Image is wider than container - letterbox top/bottom
                renderedWidth = containerWidth;
                renderedHeight = containerWidth / imgAspect;
                offsetX = 0;
                offsetY = (containerHeight - renderedHeight) / 2;
            } else {
                // Image is taller than container - letterbox left/right
                renderedHeight = containerHeight;
                renderedWidth = containerHeight * imgAspect;
                offsetX = (containerWidth - renderedWidth) / 2;
                offsetY = 0;
            }

            setImageBounds({
                offsetX,
                offsetY,
                renderedWidth,
                renderedHeight,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight
            });
        }, []);

        // Handle image load
        const handleImageLoad = useCallback(() => {
            calculateImageBounds();
        }, [calculateImageBounds]);

        // Track container size changes with ResizeObserver
        useEffect(() => {
            if (!containerRef.current) return;

            const resizeObserver = new ResizeObserver(() => {
                calculateImageBounds();
            });
            resizeObserver.observe(containerRef.current);

            // Initial calculation
            calculateImageBounds();

            return () => resizeObserver.disconnect();
        }, [calculateImageBounds]);

        // Print area guide is now handled by Fabric canvas internally
        // Initialize canvas editor (Full Canvas Mode)
        // We pass 'printArea' directly (percentages 0-1) to the hook.
        // The hook will interpret these relative to the Background Image.
        const editorAPI = useCanvasEditor(canvasContainerRef, {
            canvasWidth: Math.max(100, Math.round(imageBounds.renderedWidth) || 400),
            canvasHeight: Math.max(100, Math.round(imageBounds.renderedHeight) || 400),
            zoom,
            printArea, // Pass PERCENTAGES (0-1)
            baseImage,
        });

        // Expose API to parent via ref
        console.log('[CanvasEditor] useImperativeHandle updating ref, isReady:', editorAPI.isReady);
        useImperativeHandle(ref, () => editorAPI, [editorAPI]);

        // Notify parent when ready (Guarded to run only on status change)
        const wasReadyRef = useRef(false);

        useEffect(() => {
            if (editorAPI.isReady && !wasReadyRef.current && onReady) {
                console.log('[CanvasEditor] Calling onReady callback (Transition to Ready)');
                onReady(editorAPI);
                wasReadyRef.current = true;
            } else if (!editorAPI.isReady) {
                wasReadyRef.current = false;
            }
        }, [editorAPI.isReady, editorAPI, onReady]);

        // Subscribe to selection changes
        useEffect(() => {
            if (!editorAPI.isReady || !onSelectionChange) return;
            const unsubscribe = editorAPI.onSelectionChange(onSelectionChange);
            return unsubscribe;
        }, [editorAPI.isReady, editorAPI, onSelectionChange]);

        // Sync layers to parent
        useEffect(() => {
            if (onLayerChange) {
                onLayerChange(editorAPI.layers);
            }
        }, [editorAPI.layers, onLayerChange]);

        const isColored = productColor !== '#ffffff' && productColor !== '#FFFFFF';
        const isPrintAreaReady = imageBounds.renderedWidth > 0 && imageBounds.renderedHeight > 0;

        return (
            <div
                ref={containerRef}
                className={className}
                style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                }}
            >
                {/* ===== LAYER 1: Base Product Image (White/Original) ===== */}
                <img
                    ref={imageRef}
                    src={baseImage}
                    alt="Product"
                    onLoad={handleImageLoad}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        zIndex: 1,
                        pointerEvents: 'none',
                    }}
                    draggable={false}
                />

                {/* ===== LAYER 2: Color Overlay (Masked to Shirt Shape) ===== */}
                {isColored && (
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            backgroundColor: productColor,
                            mixBlendMode: 'multiply',
                            zIndex: 2,
                            pointerEvents: 'none',
                            // CSS Masking - Only show color where base image is opaque
                            maskImage: `url(${baseImage})`,
                            WebkitMaskImage: `url(${baseImage})`,
                            maskSize: 'contain',
                            WebkitMaskSize: 'contain',
                            maskPosition: 'center',
                            WebkitMaskPosition: 'center',
                            maskRepeat: 'no-repeat',
                            WebkitMaskRepeat: 'no-repeat',
                        }}
                    />
                )}

                {/* ===== LAYER 3: Print Area Container + Fabric Canvas (FULL CANVAS NOW) ===== */}
                {isPrintAreaReady && (
                    <div
                        ref={canvasContainerRef}
                        style={{
                            position: 'absolute',
                            left: `${imageBounds.offsetX}px`,
                            top: `${imageBounds.offsetY}px`,
                            width: `${imageBounds.renderedWidth}px`,
                            height: `${imageBounds.renderedHeight}px`,
                            zIndex: 3,
                        }}
                    />
                )}

                {/* ===== LAYER 4: Print Area Visual Guide (Dashed Border) - HANDLED BY FABRIC NOW ===== */}


                {/* ===== LAYER 5: Shadow/Texture Overlay ===== */}
                {overlayImage && (
                    <img
                        src={overlayImage}
                        alt="Overlay"
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            mixBlendMode: 'multiply',
                            opacity: 0.8,
                            zIndex: 6,
                            pointerEvents: 'none',
                        }}
                        draggable={false}
                    />
                )}
            </div>
        );
    }
);

CanvasEditor.displayName = 'CanvasEditor';

export default CanvasEditor;
export { CanvasEditor };
export type { CanvasEditorAPI };
