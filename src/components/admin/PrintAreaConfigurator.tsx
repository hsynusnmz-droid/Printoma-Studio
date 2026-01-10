'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Rnd } from 'react-rnd';
import { Move } from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

export interface PrintAreaValue {
    left: number;   // 0-1 percentage relative to IMAGE (not container)
    top: number;    // 0-1 percentage relative to IMAGE (not container)
    width: number;  // 0-1 percentage relative to IMAGE (not container)
    height: number; // 0-1 percentage relative to IMAGE (not container)
}

interface ImageBounds {
    offsetX: number;      // Left offset of image within container
    offsetY: number;      // Top offset of image within container
    renderedWidth: number;  // Actual rendered width of image
    renderedHeight: number; // Actual rendered height of image
}

interface PrintAreaConfiguratorProps {
    imageUrl: string;
    value: PrintAreaValue;
    onChange: (value: PrintAreaValue) => void;
}

// ============================================================================
// COMPONENT
// ============================================================================

export function PrintAreaConfigurator({
    imageUrl,
    value,
    onChange,
}: PrintAreaConfiguratorProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const imageRef = useRef<HTMLImageElement>(null);
    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
    const [imageBounds, setImageBounds] = useState<ImageBounds>({
        offsetX: 0,
        offsetY: 0,
        renderedWidth: 0,
        renderedHeight: 0,
    });
    const [imageLoaded, setImageLoaded] = useState(false);

    // Calculate the actual image bounds within the container
    // This accounts for object-fit: contain letterboxing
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

        setContainerSize({ width: containerWidth, height: containerHeight });
        setImageBounds({ offsetX, offsetY, renderedWidth, renderedHeight });

        console.log('[PrintAreaConfigurator] Image bounds calculated:', {
            containerSize: { width: containerWidth, height: containerHeight },
            imageBounds: { offsetX, offsetY, renderedWidth, renderedHeight },
            imageNatural: { width: img.naturalWidth, height: img.naturalHeight },
        });
    }, []);

    // Handle image load
    const handleImageLoad = useCallback(() => {
        setImageLoaded(true);
        calculateImageBounds();
    }, [calculateImageBounds]);

    // Track container size changes with ResizeObserver
    useEffect(() => {
        if (!containerRef.current) return;

        const resizeObserver = new ResizeObserver(() => {
            calculateImageBounds();
        });
        resizeObserver.observe(containerRef.current);

        return () => resizeObserver.disconnect();
    }, [calculateImageBounds, imageLoaded]);

    // Convert percentage (relative to image) to pixels (on container)
    const toPixels = (percent: PrintAreaValue) => ({
        x: imageBounds.offsetX + percent.left * imageBounds.renderedWidth,
        y: imageBounds.offsetY + percent.top * imageBounds.renderedHeight,
        width: percent.width * imageBounds.renderedWidth,
        height: percent.height * imageBounds.renderedHeight,
    });

    // Convert pixels (on container) to percentage (relative to image)
    const toPercent = (pixels: { x: number; y: number; width: number; height: number }): PrintAreaValue => {
        // Subtract image offset to get position relative to image
        const relativeX = pixels.x - imageBounds.offsetX;
        const relativeY = pixels.y - imageBounds.offsetY;

        return {
            left: Math.max(0, Math.min(1, relativeX / imageBounds.renderedWidth)),
            top: Math.max(0, Math.min(1, relativeY / imageBounds.renderedHeight)),
            width: Math.max(0.05, Math.min(1, pixels.width / imageBounds.renderedWidth)),
            height: Math.max(0.05, Math.min(1, pixels.height / imageBounds.renderedHeight)),
        };
    };

    const pixelValues = toPixels(value);
    const isReady = imageBounds.renderedWidth > 0 && imageBounds.renderedHeight > 0;

    return (
        <div className="relative w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
            {/* Image Container */}
            <div
                ref={containerRef}
                className="relative w-full"
                style={{ aspectRatio: '1 / 1' }}
            >
                {/* Base Image */}
                <img
                    ref={imageRef}
                    src={imageUrl}
                    alt="Product"
                    className="w-full h-full object-contain"
                    onLoad={handleImageLoad}
                    draggable={false}
                />

                {/* Rnd Zone Box */}
                {isReady && (
                    <Rnd
                        position={{ x: pixelValues.x, y: pixelValues.y }}
                        size={{ width: pixelValues.width, height: pixelValues.height }}
                        bounds="parent"
                        onDragStop={(e, d) => {
                            onChange(toPercent({
                                x: d.x,
                                y: d.y,
                                width: pixelValues.width,
                                height: pixelValues.height,
                            }));
                        }}
                        onResizeStop={(e, direction, ref, delta, position) => {
                            onChange(toPercent({
                                x: position.x,
                                y: position.y,
                                width: ref.offsetWidth,
                                height: ref.offsetHeight,
                            }));
                        }}
                        minWidth={30}
                        minHeight={30}
                        style={{
                            border: '2px dashed #E11D48',
                            backgroundColor: 'rgba(225, 29, 72, 0.1)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                        resizeHandleStyles={{
                            bottomRight: {
                                width: '16px',
                                height: '16px',
                                right: '-8px',
                                bottom: '-8px',
                                backgroundColor: '#E11D48',
                                borderRadius: '50%',
                                cursor: 'se-resize',
                            },
                            topRight: {
                                width: '16px',
                                height: '16px',
                                right: '-8px',
                                top: '-8px',
                                backgroundColor: '#E11D48',
                                borderRadius: '50%',
                                cursor: 'ne-resize',
                            },
                            bottomLeft: {
                                width: '16px',
                                height: '16px',
                                left: '-8px',
                                bottom: '-8px',
                                backgroundColor: '#E11D48',
                                borderRadius: '50%',
                                cursor: 'sw-resize',
                            },
                            topLeft: {
                                width: '16px',
                                height: '16px',
                                left: '-8px',
                                top: '-8px',
                                backgroundColor: '#E11D48',
                                borderRadius: '50%',
                                cursor: 'nw-resize',
                            },
                        }}
                    >
                        <div className="flex flex-col items-center justify-center text-rose-600 pointer-events-none">
                            <Move size={24} />
                            <span className="text-xs font-medium mt-1">Print Area</span>
                        </div>
                    </Rnd>
                )}
            </div>

            {/* Coordinates Display */}
            <div className="p-3 bg-white border-t border-gray-200 grid grid-cols-4 gap-2 text-center">
                <div>
                    <span className="text-[10px] font-medium text-gray-500 block">Left</span>
                    <span className="text-xs font-bold text-gray-900">{(value.left * 100).toFixed(1)}%</span>
                </div>
                <div>
                    <span className="text-[10px] font-medium text-gray-500 block">Top</span>
                    <span className="text-xs font-bold text-gray-900">{(value.top * 100).toFixed(1)}%</span>
                </div>
                <div>
                    <span className="text-[10px] font-medium text-gray-500 block">Width</span>
                    <span className="text-xs font-bold text-gray-900">{(value.width * 100).toFixed(1)}%</span>
                </div>
                <div>
                    <span className="text-[10px] font-medium text-gray-500 block">Height</span>
                    <span className="text-xs font-bold text-gray-900">{(value.height * 100).toFixed(1)}%</span>
                </div>
            </div>

            {/* Debug Info */}
            {process.env.NODE_ENV === 'development' && (
                <div className="p-2 bg-gray-50 border-t text-[10px] text-gray-400">
                    Image: {imageBounds.renderedWidth.toFixed(0)}x{imageBounds.renderedHeight.toFixed(0)} @ ({imageBounds.offsetX.toFixed(0)}, {imageBounds.offsetY.toFixed(0)})
                </div>
            )}
        </div>
    );
}

export default PrintAreaConfigurator;
