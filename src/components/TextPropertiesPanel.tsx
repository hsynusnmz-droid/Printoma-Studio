'use client';

import React, { useState, useEffect } from 'react';
import {
    Bold,
    Italic,
    Underline,
    AlignLeft,
    AlignCenter,
    AlignRight,
    CaseSensitive,
    Type,
} from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

interface TextPropertiesPanelProps {
    // Current text properties
    fontFamily: string;
    fontSize: number;
    fill: string;
    fontWeight: string;
    fontStyle: string;
    underline: boolean;
    textAlign: string;
    charSpacing: number;
    lineHeight: number;
    // Handlers
    onFontFamilyChange: (family: string) => void;
    onFontSizeChange: (size: number) => void;
    onFillChange: (color: string) => void;
    onFontWeightChange: (weight: string) => void;
    onFontStyleChange: (style: string) => void;
    onUnderlineChange: (underline: boolean) => void;
    onTextAlignChange: (align: string) => void;
    onCharSpacingChange: (spacing: number) => void;
    onLineHeightChange: (height: number) => void;
    onUppercaseToggle: () => void;
}

// ============================================================================
// GOOGLE FONTS LIST
// ============================================================================

import { GOOGLE_FONTS } from '@/config/fonts';

const PRESET_COLORS = [
    '#000000', '#ffffff', '#EF4444', '#F97316', '#EAB308',
    '#22C55E', '#3B82F6', '#8B5CF6', '#EC4899', '#64748B',
];

// ============================================================================
// COMPONENT
// ============================================================================

export function TextPropertiesPanel({
    fontFamily,
    fontSize,
    fill,
    fontWeight,
    fontStyle,
    underline,
    textAlign,
    charSpacing,
    lineHeight,
    onFontFamilyChange,
    onFontSizeChange,
    onFillChange,
    onFontWeightChange,
    onFontStyleChange,
    onUnderlineChange,
    onTextAlignChange,
    onCharSpacingChange,
    onLineHeightChange,
    onUppercaseToggle,
}: TextPropertiesPanelProps) {
    const [customColor, setCustomColor] = useState(fill);

    useEffect(() => {
        setCustomColor(fill);
    }, [fill]);

    const isBold = fontWeight === 'bold' || fontWeight === '700';
    const isItalic = fontStyle === 'italic';

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex items-center gap-2 text-gray-500">
                <Type size={16} />
                <span className="text-xs font-semibold uppercase tracking-wider">Text Properties</span>
            </div>

            {/* Font Family */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Font Family</label>
                <select
                    value={fontFamily}
                    onChange={(e) => onFontFamilyChange(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none"
                    style={{ fontFamily }}
                >
                    {GOOGLE_FONTS.map((font) => (
                        <option key={font.name} value={font.family} style={{ fontFamily: font.family }}>
                            {font.name}
                        </option>
                    ))}
                </select>
            </div>

            {/* Font Size */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Font Size</label>
                <div className="flex items-center gap-2">
                    <input
                        type="range"
                        min={12}
                        max={120}
                        value={fontSize}
                        onChange={(e) => onFontSizeChange(Number(e.target.value))}
                        className="flex-1 accent-rose-500"
                    />
                    <span className="text-sm font-medium text-gray-700 w-12 text-right">{fontSize}px</span>
                </div>
            </div>

            {/* Color */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Color</label>
                <div className="flex items-center gap-2 flex-wrap">
                    {PRESET_COLORS.map((color) => (
                        <button
                            key={color}
                            onClick={() => onFillChange(color)}
                            className={`w-7 h-7 rounded-full border-2 transition-all hover:scale-110 ${fill === color ? 'border-rose-500 ring-2 ring-rose-100' : 'border-gray-200'
                                }`}
                            style={{ backgroundColor: color }}
                        />
                    ))}
                    <input
                        type="color"
                        value={customColor}
                        onChange={(e) => {
                            setCustomColor(e.target.value);
                            onFillChange(e.target.value);
                        }}
                        className="w-7 h-7 rounded cursor-pointer border border-gray-200"
                    />
                </div>
            </div>

            {/* Style Toggles */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Style</label>
                <div className="flex gap-1">
                    <button
                        onClick={() => onFontWeightChange(isBold ? 'normal' : 'bold')}
                        className={`w-9 h-9 flex items-center justify-center rounded-lg border transition-all ${isBold ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}
                    >
                        <Bold size={16} />
                    </button>
                    <button
                        onClick={() => onFontStyleChange(isItalic ? 'normal' : 'italic')}
                        className={`w-9 h-9 flex items-center justify-center rounded-lg border transition-all ${isItalic ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}
                    >
                        <Italic size={16} />
                    </button>
                    <button
                        onClick={() => onUnderlineChange(!underline)}
                        className={`w-9 h-9 flex items-center justify-center rounded-lg border transition-all ${underline ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}
                    >
                        <Underline size={16} />
                    </button>
                    <div className="w-px bg-gray-200 mx-1" />
                    <button
                        onClick={onUppercaseToggle}
                        className="w-9 h-9 flex items-center justify-center rounded-lg border bg-white text-gray-600 border-gray-200 hover:bg-gray-50 transition-all"
                        title="Toggle Uppercase"
                    >
                        <CaseSensitive size={16} />
                    </button>
                </div>
            </div>

            {/* Text Alignment */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Alignment</label>
                <div className="flex gap-1">
                    {(['left', 'center', 'right'] as const).map((align) => (
                        <button
                            key={align}
                            onClick={() => onTextAlignChange(align)}
                            className={`flex-1 py-2 flex items-center justify-center rounded-lg border transition-all ${textAlign === align
                                ? 'bg-gray-900 text-white border-gray-900'
                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                        >
                            {align === 'left' && <AlignLeft size={16} />}
                            {align === 'center' && <AlignCenter size={16} />}
                            {align === 'right' && <AlignRight size={16} />}
                        </button>
                    ))}
                </div>
            </div>

            {/* Letter Spacing */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Letter Spacing</label>
                <div className="flex items-center gap-2">
                    <input
                        type="range"
                        min={-100}
                        max={500}
                        value={charSpacing}
                        onChange={(e) => onCharSpacingChange(Number(e.target.value))}
                        className="flex-1 accent-rose-500"
                    />
                    <span className="text-sm font-medium text-gray-700 w-12 text-right">{charSpacing}</span>
                </div>
            </div>

            {/* Line Height */}
            <div>
                <label className="text-xs font-medium text-gray-600 block mb-1.5">Line Height</label>
                <div className="flex items-center gap-2">
                    <input
                        type="range"
                        min={0.5}
                        max={3}
                        step={0.1}
                        value={lineHeight}
                        onChange={(e) => onLineHeightChange(Number(e.target.value))}
                        className="flex-1 accent-rose-500"
                    />
                    <span className="text-sm font-medium text-gray-700 w-12 text-right">{lineHeight.toFixed(1)}</span>
                </div>
            </div>
        </div>
    );
}

export default TextPropertiesPanel;
