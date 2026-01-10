'use client';

import React, { useRef } from 'react';
import { Plus, Image as ImageIcon, Type, Package } from 'lucide-react';
import type { Product } from '@/store/useProductStore';

// ============================================================================
// TYPES
// ============================================================================

interface LeftDrawerProps {
    activeTab: 'product' | 'uploads' | 'text' | 'layers';
    // Product Tab
    products: Product[];
    selectedProductId: string | null;
    onProductSelect: (product: Product) => void;
    productColors: string[];
    selectedColor: string;
    onColorChange: (color: string) => void;
    onLoadDemoProducts?: () => void;
    // Uploads Tab
    onUploadClick: () => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onAddImage: (url: string) => void;
    // Text Tab
    onAddHeading: () => void;
    onAddSubheading: () => void;
    onAddBody: () => void;
    // General
    isReady: boolean;
    hasSelection: boolean;
    layers?: import('fabric').FabricObject[];
}

// ============================================================================
// SIZE OPTIONS
// ============================================================================

const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

// ============================================================================
// COMPONENT
// ============================================================================

export function LeftDrawer({
    activeTab,
    products,
    selectedProductId,
    onProductSelect,
    productColors,
    selectedColor,
    onColorChange,
    onLoadDemoProducts,
    onUploadClick,
    onFileChange,
    onAddImage,
    onAddHeading,
    onAddSubheading,
    onAddBody,
    isReady,
    layers = [],
}: LeftDrawerProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);

    return (
        <aside className="w-80 min-w-[320px] bg-white border-r border-gray-200 flex flex-col overflow-hidden">
            {/* Hidden File Input */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={onFileChange}
                className="hidden"
            />

            {/* Header */}
            <div className="h-14 px-5 flex items-center border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-900 capitalize">{activeTab}</h2>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
                {/* ==================== PRODUCT TAB ==================== */}
                {activeTab === 'product' && (
                    <div className="space-y-6">
                        {/* Product Grid */}
                        <div>
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-3">
                                Select Product
                            </label>

                            {products.length === 0 ? (
                                <div className="bg-gray-50 rounded-xl p-6 text-center border border-gray-200">
                                    <Package size={32} className="mx-auto text-gray-300 mb-3" />
                                    <p className="text-sm text-gray-500 mb-3">No products available</p>
                                    {onLoadDemoProducts && (
                                        <button
                                            onClick={onLoadDemoProducts}
                                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-lg transition-colors"
                                        >
                                            Load Demo Products
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-3">
                                    {products.map((product) => (
                                        <button
                                            key={product.id}
                                            onClick={() => onProductSelect(product)}
                                            className={`relative bg-gray-50 rounded-xl p-2 border-2 transition-all hover:shadow-md ${selectedProductId === product.id
                                                ? 'border-rose-500 ring-2 ring-rose-100'
                                                : 'border-transparent hover:border-gray-200'
                                                }`}
                                        >
                                            <div className="aspect-square bg-white rounded-lg overflow-hidden mb-2">
                                                <img
                                                    src={product.views[0]?.baseImage || '/placeholder.png'}
                                                    alt={product.name}
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                            <p className="text-xs font-medium text-gray-700 truncate text-center">
                                                {product.name}
                                            </p>
                                            {selectedProductId === product.id && (
                                                <div className="absolute top-2 right-2 w-5 h-5 bg-rose-500 rounded-full flex items-center justify-center">
                                                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                    </svg>
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Technique Selector */}
                        <div>
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-3">
                                Technique
                            </label>
                            <div className="flex gap-2">
                                <button className="flex-1 py-2.5 px-4 bg-gray-900 text-white rounded-lg text-sm font-medium">
                                    Printing
                                </button>
                                <button className="flex-1 py-2.5 px-4 bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-lg text-sm font-medium transition-colors">
                                    Embroidery
                                </button>
                            </div>
                        </div>

                        {/* Color Swatches */}
                        <div>
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-3">
                                Color
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {productColors.map((color, index) => (
                                    <button
                                        key={index}
                                        onClick={() => onColorChange(color)}
                                        className={`w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center hover:scale-110 ${selectedColor === color
                                            ? 'border-rose-500 ring-2 ring-rose-100'
                                            : 'border-gray-200 hover:border-gray-300'
                                            }`}
                                        style={{ backgroundColor: color }}
                                    >
                                        {selectedColor === color && (
                                            <svg className={`w-4 h-4 ${color === '#ffffff' || color === '#FFFFFF' ? 'text-gray-800' : 'text-white'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                            </svg>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Size Grid */}
                        <div>
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-3">
                                Size
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {SIZES.map((size) => (
                                    <button
                                        key={size}
                                        className="w-12 h-10 bg-white border border-gray-200 hover:border-gray-400 rounded-lg text-sm font-medium text-gray-700 transition-colors"
                                    >
                                        {size}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ==================== UPLOADS TAB ==================== */}
                {activeTab === 'uploads' && (
                    <div className="space-y-5">
                        {/* Upload Button */}
                        <button
                            onClick={() => {
                                if (!isReady) {
                                    alert('Lütfen önce bir ürün seçin ve editörün yüklenmesini bekleyin.');
                                    return;
                                }
                                onUploadClick();
                                fileInputRef.current?.click();
                            }}
                            className={`w-full h-32 border-2 border-dashed rounded-xl flex flex-col items-center justify-center gap-3 transition-all ${isReady
                                ? 'border-gray-300 hover:border-rose-400 hover:bg-rose-50 text-gray-500 hover:text-rose-600'
                                : 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${isReady ? 'bg-gray-100' : 'bg-gray-200'}`}>
                                <Plus size={24} strokeWidth={1.5} />
                            </div>
                            <span className="text-sm font-medium">Upload Image</span>
                        </button>

                        {/* Recent Files */}
                        <div>
                            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                                Sample Designs
                            </h3>
                            <div className="grid grid-cols-3 gap-2">
                                {['⚛️', '🎨', '🚀', '✨', '🎯', '💡'].map((emoji, i) => (
                                    <button
                                        key={i}
                                        onClick={() => {
                                            const url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/React-icon.svg/512px-React-icon.svg.png';
                                            onAddImage(url);
                                        }}
                                        disabled={!isReady}
                                        className="aspect-square bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg flex items-center justify-center text-2xl transition-colors disabled:opacity-50"
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ==================== TEXT TAB ==================== */}
                {activeTab === 'text' && (
                    <div className="space-y-3">
                        {/* Add Heading */}
                        <button
                            onClick={() => {
                                if (!isReady) return alert('Lütfen önce bir ürün seçin.');
                                onAddHeading();
                            }}
                            className={`w-full border rounded-xl text-left p-4 transition-colors group ${isReady
                                ? 'bg-gray-50 hover:bg-gray-100 border-gray-200'
                                : 'bg-white border-gray-100 opacity-60 cursor-not-allowed'
                                }`}
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-8 h-8 bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center">
                                    <Type size={16} strokeWidth={2.5} />
                                </div>
                                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Heading</span>
                            </div>
                            <span className="text-2xl font-bold text-gray-900 block" style={{ fontFamily: 'Inter, sans-serif' }}>
                                Add Heading
                            </span>
                            <span className="text-xs text-gray-500">Bold • 56px</span>
                        </button>

                        {/* Add Subheading */}
                        <button
                            onClick={() => {
                                if (!isReady) return alert('Lütfen önce bir ürün seçin.');
                                onAddSubheading();
                            }}
                            className={`w-full border rounded-xl text-left p-4 transition-colors ${isReady
                                ? 'bg-gray-50 hover:bg-gray-100 border-gray-200'
                                : 'bg-white border-gray-100 opacity-60 cursor-not-allowed'
                                }`}
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center">
                                    <Type size={14} strokeWidth={2} />
                                </div>
                                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Subheading</span>
                            </div>
                            <span className="text-xl font-medium text-gray-800 block" style={{ fontFamily: 'Inter, sans-serif' }}>
                                Add Subheading
                            </span>
                            <span className="text-xs text-gray-500">Medium • 36px</span>
                        </button>

                        {/* Add Body */}
                        <button
                            onClick={() => {
                                if (!isReady) return alert('Lütfen önce bir ürün seçin.');
                                onAddBody();
                            }}
                            className={`w-full border rounded-xl text-left p-4 transition-colors ${isReady
                                ? 'bg-gray-50 hover:bg-gray-100 border-gray-200'
                                : 'bg-white border-gray-100 opacity-60 cursor-not-allowed'
                                }`}
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-8 h-8 bg-gray-200 text-gray-600 rounded-lg flex items-center justify-center">
                                    <Type size={12} strokeWidth={1.5} />
                                </div>
                                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Body</span>
                            </div>
                            <span className="text-base text-gray-700 block" style={{ fontFamily: 'Inter, sans-serif' }}>
                                Add Body Text
                            </span>
                            <span className="text-xs text-gray-500">Regular • 24px</span>
                        </button>
                    </div>
                )}

                {/* ==================== LAYERS TAB ==================== */}
                {activeTab === 'layers' && (
                    <div className="space-y-2">
                        {(!layers || layers.length === 0) ? (
                            <div className="text-center py-12 text-gray-400">
                                <ImageIcon size={48} className="mx-auto mb-3 opacity-30" />
                                <p className="text-sm font-medium">No layers yet</p>
                                <p className="text-xs mt-1">Add elements to manage layers</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {[...layers].reverse().map((layer, index) => {
                                    // Determine icon based on layer type
                                    let Icon = Package;
                                    if (layer.type === 'image') Icon = ImageIcon;
                                    if (layer.type === 'textbox' || layer.type === 'i-text') Icon = Type;

                                    return (
                                        <div
                                            key={index}
                                            className="flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-colors group"
                                        >
                                            <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center text-gray-500">
                                                <Icon size={16} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium text-gray-900 truncate">
                                                    {layer.type === 'textbox' || layer.type === 'i-text'
                                                        ? ((layer as { text?: string }).text || 'Text')
                                                        : `${layer.type} ${layers.length - index}`}
                                                </p>
                                            </div>
                                            {/* Delete button (could be added here) */}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </aside>
    );
}

export default LeftDrawer;
