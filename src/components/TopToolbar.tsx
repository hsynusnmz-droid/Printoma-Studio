'use client';

import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
    Move,
    AlignCenter,
    Crop,
    Grid3X3,
    Eraser,
    FlipHorizontal,
    FlipVertical,
    RotateCcw,
    Copy,
    Trash2,
    ChevronDown,
    ArrowUp,
    ArrowDown,
    AlignHorizontalDistributeCenter,
} from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

interface TopToolbarProps {
    hasSelection: boolean;
    onDelete?: () => void;
    onDuplicate?: () => void;
    onFlipH?: () => void;
    onFlipV?: () => void;
    onRotate?: (angle: number) => void;
    onCenter?: () => void;
    onBringToFront?: () => void;
    onSendToBack?: () => void;
    onBringForward?: () => void;
    onSendBackward?: () => void;
    onRemoveBackground?: () => void;
    onPattern?: () => void;
    // Crop mode
    isCropping?: boolean;
    onStartCrop?: () => void;
    onApplyCrop?: () => void;
    onCancelCrop?: () => void;
}

interface ToolButtonProps {
    icon: LucideIcon;
    label: string;
    onClick?: () => void;
    disabled?: boolean;
    active?: boolean;
}

// ============================================================================
// TOOL BUTTON
// ============================================================================

function ToolButton({ icon: Icon, label, onClick, disabled = false, active = false }: ToolButtonProps) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${disabled
                ? 'text-gray-300 cursor-not-allowed'
                : active
                    ? 'bg-gray-100 text-gray-900'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
        >
            <Icon size={18} />
            <span className="hidden md:inline">{label}</span>
        </button>
    );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function TopToolbar({
    hasSelection,
    onDelete,
    onDuplicate,
    onFlipH,
    onFlipV,
    onRotate,
    onCenter,
    onBringToFront,
    onSendToBack,
    onBringForward,
    onSendBackward,
    onRemoveBackground,
    onPattern,
    isCropping = false,
    onStartCrop,
    onApplyCrop,
    onCancelCrop,
}: TopToolbarProps) {
    const [showPositionMenu, setShowPositionMenu] = useState(false);

    const handleCrop = () => onStartCrop ? onStartCrop() : alert('Crop feature coming soon!');
    const handlePattern = () => onPattern ? onPattern() : alert('Pattern feature coming soon!');
    const handleRemoveBG = () => onRemoveBackground ? onRemoveBackground() : alert('Remove Background feature coming soon!');

    // CROP MODE: Show only Apply and Cancel buttons
    if (isCropping) {
        return (
            <div className="h-12 bg-amber-50 border border-amber-300 rounded-lg shadow-sm flex items-center px-4 gap-3">
                <span className="text-sm font-medium text-amber-700 mr-4">
                    ✂️ Crop Mode: Resize the selection, then Apply or Cancel
                </span>
                <button
                    onClick={onApplyCrop}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Apply Crop
                </button>
                <button
                    onClick={onCancelCrop}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 text-sm font-medium rounded-lg transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Cancel
                </button>
            </div>
        );
    }

    return (
        <div className="h-12 bg-white border border-gray-200 rounded-lg shadow-sm flex items-center px-2 gap-1 relative">
            {/* Transform */}
            <ToolButton icon={Move} label="Transform" disabled={!hasSelection} />

            {/* Position Dropdown */}
            <div className="relative">
                <button
                    onClick={() => setShowPositionMenu(!showPositionMenu)}
                    disabled={!hasSelection}
                    className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-all ${!hasSelection
                        ? 'text-gray-300 cursor-not-allowed'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                        }`}
                >
                    <AlignCenter size={18} strokeWidth={1.5} />
                    <span className="hidden md:inline">Position</span>
                    <ChevronDown size={14} />
                </button>

                {/* Dropdown Menu */}
                {showPositionMenu && hasSelection && (
                    <>
                        <div
                            className="fixed inset-0 z-10"
                            onClick={() => setShowPositionMenu(false)}
                        />
                        <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-1">
                            <button
                                onClick={() => { onCenter?.(); setShowPositionMenu(false); }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                            >
                                <AlignHorizontalDistributeCenter size={16} />
                                Center on Canvas
                            </button>
                            <div className="h-px bg-gray-100 my-1" />
                            <button
                                onClick={() => { onBringToFront?.(); setShowPositionMenu(false); }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                            >
                                <ArrowUp size={16} />
                                Bring to Front
                            </button>
                            <button
                                onClick={() => { onBringForward?.(); setShowPositionMenu(false); }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                            >
                                <ArrowUp size={16} className="opacity-50" />
                                Bring Forward
                            </button>
                            <button
                                onClick={() => { onSendBackward?.(); setShowPositionMenu(false); }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                            >
                                <ArrowDown size={16} className="opacity-50" />
                                Send Backward
                            </button>
                            <button
                                onClick={() => { onSendToBack?.(); setShowPositionMenu(false); }}
                                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                            >
                                <ArrowDown size={16} />
                                Send to Back
                            </button>
                        </div>
                    </>
                )}
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Edit Tools */}
            <ToolButton icon={Crop} label="Crop" disabled={!hasSelection} onClick={handleCrop} />
            <ToolButton icon={Grid3X3} label="Pattern" disabled={!hasSelection} onClick={handlePattern} />
            <ToolButton icon={Eraser} label="Remove BG" disabled={!hasSelection} onClick={handleRemoveBG} />

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Quick Actions */}
            <ToolButton icon={FlipHorizontal} label="Flip H" disabled={!hasSelection} onClick={onFlipH} />
            <ToolButton icon={FlipVertical} label="Flip V" disabled={!hasSelection} onClick={onFlipV} />
            <ToolButton
                icon={RotateCcw}
                label="Rotate"
                disabled={!hasSelection}
                onClick={() => onRotate?.(90)}
            />
            <ToolButton icon={Copy} label="Duplicate" disabled={!hasSelection} onClick={onDuplicate} />

            <div className="flex-1" />

            {/* Delete */}
            <button
                onClick={onDelete}
                disabled={!hasSelection}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${hasSelection
                    ? 'text-red-600 hover:bg-red-50'
                    : 'text-gray-300 cursor-not-allowed'
                    }`}
            >
                <Trash2 size={18} strokeWidth={1.5} />
                <span className="hidden md:inline">Delete</span>
            </button>
        </div>
    );
}

export default TopToolbar;
