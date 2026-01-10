'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useProductStore, type Product, type ProductView, type PrintArea } from '@/store/useProductStore';
import { PrintAreaConfigurator } from '@/components/admin/PrintAreaConfigurator';
import { supabase } from '@/lib/supabase';
import {
    ArrowLeft,
    Plus,
    Trash2,
    Upload,
    Check,
    Shirt,
    Palette,
    X,
    Loader2,
} from 'lucide-react';
import Link from 'next/link';
import { v4 as uuidv4 } from 'uuid';

// ============================================================================
// TYPES
// ============================================================================

interface EditableProductView extends ProductView {
    baseImageFile?: File;
    overlayImageFile?: File;
}

// ============================================================================
// DEFAULT VALUES
// ============================================================================

const DEFAULT_PRINT_AREA: PrintArea = {
    left: 0.25,
    top: 0.22,
    width: 0.50,
    height: 0.40,
};

const DEFAULT_VIEW: Omit<EditableProductView, 'id'> = {
    name: 'Front',
    baseImage: '',
    overlayImage: '',
    printArea: DEFAULT_PRINT_AREA,
};

// ============================================================================
// VIEW EDITOR COMPONENT
// ============================================================================

interface ViewEditorProps {
    view: EditableProductView;
    onChange: (updates: Partial<Omit<EditableProductView, 'id'>>) => void;
    onDelete?: () => void;
    canDelete: boolean;
}

function ViewEditor({ view, onChange, onDelete, canDelete }: ViewEditorProps) {
    const baseInputRef = useRef<HTMLInputElement>(null);
    const overlayInputRef = useRef<HTMLInputElement>(null);

    // Sync input preview with view state if needed, but view.baseImage should be the source of truth

    const handleBaseUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const previewUrl = URL.createObjectURL(file);
        onChange({
            baseImage: previewUrl,
            baseImageFile: file
        });
    }, [onChange]);

    const handleOverlayUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const previewUrl = URL.createObjectURL(file);
        onChange({
            overlayImage: previewUrl,
            overlayImageFile: file
        });
    }, [onChange]);

    return (
        <div className="space-y-4">
            {/* Hidden Inputs */}
            <input ref={baseInputRef} type="file" accept="image/*" onChange={handleBaseUpload} className="hidden" />
            <input ref={overlayInputRef} type="file" accept="image/*" onChange={handleOverlayUpload} className="hidden" />

            {/* View Name */}
            <div className="flex items-center gap-2">
                <input
                    type="text"
                    value={view.name}
                    onChange={(e) => onChange({ name: e.target.value })}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none"
                    placeholder="View name (e.g., Front, Back)"
                />
                {canDelete && onDelete && (
                    <button
                        onClick={onDelete}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete view"
                    >
                        <X size={16} />
                    </button>
                )}
            </div>

            {/* Base Image Upload */}
            <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                    Base Image
                </label>
                <button
                    onClick={() => baseInputRef.current?.click()}
                    className={`w-full h-20 border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-1 transition-colors ${view.baseImage
                        ? 'border-green-400 bg-green-50 text-green-600'
                        : 'border-gray-200 hover:border-rose-400 text-gray-400 hover:text-rose-500'
                        }`}
                >
                    {view.baseImage ? (
                        <>
                            <Check size={18} />
                            <span className="text-xs font-medium">Image uploaded</span>
                            {view.baseImageFile && <span className="text-[10px] opacity-75">(Pending Upload)</span>}
                        </>
                    ) : (
                        <>
                            <Upload size={18} />
                            <span className="text-xs font-medium">Upload base</span>
                        </>
                    )}
                </button>
            </div>

            {/* Overlay Image Upload */}
            <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                    Shadow/Overlay (Optional)
                </label>
                <button
                    onClick={() => overlayInputRef.current?.click()}
                    className={`w-full h-14 border-2 border-dashed rounded-lg flex items-center justify-center gap-2 transition-colors ${view.overlayImage
                        ? 'border-green-400 bg-green-50 text-green-600'
                        : 'border-gray-200 hover:border-rose-400 text-gray-400 hover:text-rose-500'
                        }`}
                >
                    {view.overlayImage ? (
                        <>
                            <Check size={14} />
                            <span className="text-xs font-medium">Overlay uploaded</span>
                        </>
                    ) : (
                        <>
                            <Upload size={14} />
                            <span className="text-xs font-medium">Add overlay</span>
                        </>
                    )}
                </button>
            </div>

            {/* Print Area Configurator */}
            {view.baseImage && (
                <div>
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                        Print Area
                    </label>
                    <PrintAreaConfigurator
                        imageUrl={view.baseImage}
                        value={view.printArea}
                        onChange={(printArea) => onChange({ printArea })}
                    />
                </div>
            )}
        </div>
    );
}

// ============================================================================
// ADMIN PAGE
// ============================================================================

export default function AdminProductsPage() {
    // Hydration safety
    const [isMounted, setIsMounted] = useState(false);
    useEffect(() => { setIsMounted(true); }, []);

    const { products, addProduct, updateProduct, deleteProduct, isLoading: storeLoading, fetchProducts } = useProductStore();

    // Form State
    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [colorsInput, setColorsInput] = useState('#ffffff, #1a1a1a, #1e3a5f');
    const [views, setViews] = useState<EditableProductView[]>([
        { id: 'temp-front', ...DEFAULT_VIEW },
    ]);
    const [activeViewIndex, setActiveViewIndex] = useState(0);
    const [isUploading, setIsUploading] = useState(false);

    // Initial Fetch
    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    // Load product for editing
    const loadProduct = useCallback((product: Product) => {
        setEditingId(product.id);
        setName(product.name);
        setColorsInput(product.colors.join(', '));
        // Use existing URLs, no files initially
        setViews(product.views.map(v => ({ ...v })));
        setActiveViewIndex(0);
    }, []);

    // Reset form
    const resetForm = useCallback(() => {
        setEditingId(null);
        setName('');
        setColorsInput('#ffffff, #1a1a1a, #1e3a5f');
        setViews([{ id: `temp-${Date.now()}`, ...DEFAULT_VIEW }]);
        setActiveViewIndex(0);
    }, []);

    // Add new view
    const handleAddView = useCallback(() => {
        const newView: EditableProductView = {
            id: `temp-${Date.now()}`,
            name: views.length === 0 ? 'Front' : views.length === 1 ? 'Back' : `View ${views.length + 1}`,
            baseImage: '',
            overlayImage: '',
            printArea: DEFAULT_PRINT_AREA,
        };
        setViews((prev) => [...prev, newView]);
        setActiveViewIndex(views.length);
    }, [views.length]);

    // Update view
    const handleViewChange = useCallback((index: number, updates: Partial<Omit<EditableProductView, 'id'>>) => {
        setViews((prev) =>
            prev.map((v, i) => (i === index ? { ...v, ...updates } : v))
        );
    }, []);

    // Delete view
    const handleDeleteView = useCallback((index: number) => {
        if (views.length <= 1) return;
        setViews((prev) => prev.filter((_, i) => i !== index));
        setActiveViewIndex((prev) => Math.min(prev, views.length - 2));
    }, [views.length]);

    // Parse colors
    const parseColors = (): string[] => {
        return colorsInput
            .split(',')
            .map((c) => c.trim())
            .filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c));
    };

    // Upload Helper
    const uploadImage = async (file: File): Promise<string> => {
        const fileExt = file.name.split('.').pop();
        const fileName = `${uuidv4()}.${fileExt}`;
        const filePath = `${fileName}`;

        const { error: uploadError } = await supabase.storage
            .from('mockups')
            .upload(filePath, file);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
            .from('mockups')
            .getPublicUrl(filePath);

        return data.publicUrl;
    };

    // Save product
    const handleSave = useCallback(async () => {
        if (!name.trim()) {
            alert('Please provide a product name.');
            return;
        }

        const validViews = views.filter((v) => v.baseImage);
        if (validViews.length === 0) {
            alert('Please upload at least one view with a base image.');
            return;
        }

        const colors = parseColors();
        if (colors.length === 0) {
            alert('Please provide at least one valid hex color.');
            return;
        }

        setIsUploading(true);

        try {
            // Process views in parallel
            console.log('Starting parallel uploads for views:', validViews.length);

            const processedViews: ProductView[] = await Promise.all(validViews.map(async (view) => {
                let baseImageUrl = view.baseImage;
                let overlayImageUrl = view.overlayImage;

                try {
                    // Upload base image if it's a new file
                    if (view.baseImageFile) {
                        console.log(`Uploading base image for view: ${view.name}`);
                        baseImageUrl = await uploadImage(view.baseImageFile);
                    }

                    // Upload overlay image if it's a new file
                    if (view.overlayImageFile) {
                        console.log(`Uploading overlay image for view: ${view.name}`);
                        overlayImageUrl = await uploadImage(view.overlayImageFile);
                    }
                } catch (uploadError: unknown) {
                    console.error(`Upload failed for view ${view.name}:`, uploadError);
                    const message = uploadError instanceof Error ? uploadError.message : 'Unknown error';
                    throw new Error(`Failed to upload images for ${view.name}: ${message}`);
                }

                return {
                    id: view.id.startsWith('temp-') ? uuidv4() : view.id,
                    name: view.name,
                    baseImage: baseImageUrl,
                    overlayImage: overlayImageUrl,
                    printArea: view.printArea,
                };
            }));

            console.log('All images uploaded, saving product to database...', processedViews);

            if (editingId) {
                await updateProduct(editingId, {
                    name: name.trim(),
                    views: processedViews,
                    colors,
                });
                alert('Success: Product updated successfully!');
            } else {
                await addProduct({
                    name: name.trim(),
                    views: processedViews,
                    colors,
                });
                alert(`Success: Product and ${processedViews.length} views saved!`);
            }

            resetForm();
        } catch (error: unknown) {
            const errorDetails = error instanceof Error ? error.message : JSON.stringify(error, null, 2);
            console.error('Save operation failed completely:', error);
            alert(`Save Failed State:\n${errorDetails}`);
        } finally {
            setIsUploading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [name, views, editingId, addProduct, updateProduct, resetForm]);

    // Delete product
    const handleDelete = useCallback((id: string) => {
        if (confirm('Are you sure you want to delete this product?')) {
            deleteProduct(id);
            if (editingId === id) resetForm();
        }
    }, [deleteProduct, editingId, resetForm]);

    const parsedColors = parseColors();
    const activeView = views[activeViewIndex];
    const isBusy = isUploading || storeLoading;

    // Hydration safety: Show loading until client mounts
    if (!isMounted) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
                    <span className="text-sm font-medium text-gray-500">Loading admin...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
                <div className="flex items-center gap-4">
                    <Link
                        href="/"
                        className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
                    >
                        <ArrowLeft size={20} />
                        <span className="font-medium">Back to Editor</span>
                    </Link>
                </div>
                <h1 className="text-lg font-semibold text-gray-900">Product Admin (Supabase)</h1>
                <div className="w-40" />
            </header>

            {/* Main Content */}
            <div className="max-w-7xl mx-auto p-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* Column 1: Products List */}
                    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                            <h2 className="font-semibold text-gray-900">Products</h2>
                            <button
                                onClick={resetForm}
                                disabled={isBusy}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 text-white text-sm font-medium rounded-lg transition-colors"
                            >
                                <Plus size={16} />
                                New
                            </button>
                        </div>
                        <div className="divide-y divide-gray-100 max-h-[600px] overflow-y-auto">
                            {products.length === 0 ? (
                                <div className="p-8 text-center text-gray-400">
                                    <Shirt size={40} className="mx-auto mb-2 opacity-30" />
                                    <p className="text-sm">No products yet</p>
                                </div>
                            ) : (
                                products.map((product) => (
                                    <div
                                        key={product.id}
                                        className={`p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50 transition-colors ${editingId === product.id ? 'bg-rose-50' : ''
                                            }`}
                                        onClick={() => !isBusy && loadProduct(product)}
                                    >
                                        <div className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                                            <img
                                                src={product.views[0]?.baseImage}
                                                alt={product.name}
                                                className="w-full h-full object-contain"
                                            />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-gray-900 truncate">{product.name}</p>
                                            <p className="text-xs text-gray-500">{product.views.length} view(s)</p>
                                        </div>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleDelete(product.id);
                                            }}
                                            disabled={isBusy}
                                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Column 2: Form */}
                    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                            <h2 className="font-semibold text-gray-900">
                                {editingId ? 'Edit Product' : 'New Product'}
                            </h2>
                            {isBusy && (
                                <div className="flex items-center gap-2 text-rose-600 text-xs font-medium">
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    {isUploading ? 'Uploading...' : 'Saving...'}
                                </div>
                            )}
                        </div>
                        <div className={`p-4 space-y-5 ${isBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                            {/* Name */}
                            <div>
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                                    Product Name
                                </label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Classic T-Shirt"
                                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none"
                                />
                            </div>

                            {/* Colors */}
                            <div>
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                                    Colors (comma-separated hex)
                                </label>
                                <input
                                    type="text"
                                    value={colorsInput}
                                    onChange={(e) => setColorsInput(e.target.value)}
                                    placeholder="#ffffff, #000000, #1e3a5f"
                                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none font-mono"
                                />
                                <div className="flex items-center gap-1.5 mt-2">
                                    <Palette size={14} className="text-gray-400" />
                                    {parsedColors.map((color, i) => (
                                        <div
                                            key={i}
                                            className="w-6 h-6 rounded-full border border-gray-200"
                                            style={{ backgroundColor: color }}
                                            title={color}
                                        />
                                    ))}
                                    {parsedColors.length === 0 && (
                                        <span className="text-xs text-gray-400">No valid colors</span>
                                    )}
                                </div>
                            </div>

                            {/* View Tabs */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                        Views
                                    </label>
                                    <button
                                        onClick={handleAddView}
                                        className="flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-medium"
                                    >
                                        <Plus size={12} />
                                        Add View
                                    </button>
                                </div>
                                <div className="flex gap-1 mb-3 overflow-x-auto pb-1">
                                    {views.map((view, i) => (
                                        <button
                                            key={view.id}
                                            onClick={() => setActiveViewIndex(i)}
                                            className={`px-3 py-1.5 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${activeViewIndex === i
                                                ? 'bg-rose-500 text-white'
                                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                                }`}
                                        >
                                            {view.name || `View ${i + 1}`}
                                            {!view.baseImage && (
                                                <span className="ml-1 text-xs opacity-60">*</span>
                                            )}
                                        </button>
                                    ))}
                                </div>

                                {/* Active View Editor */}
                                {activeView && (
                                    <ViewEditor
                                        view={activeView}
                                        onChange={(updates) => handleViewChange(activeViewIndex, updates)}
                                        onDelete={() => handleDeleteView(activeViewIndex)}
                                        canDelete={views.length > 1}
                                    />
                                )}
                            </div>

                            {/* Save Button */}
                            <button
                                onClick={handleSave}
                                disabled={!name.trim() || views.every((v) => !v.baseImage)}
                                className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                            >
                                {isBusy ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" />
                                        {isUploading ? 'Uploading...' : 'Saving...'}
                                    </>
                                ) : (
                                    editingId ? 'Update Product' : 'Create Product'
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Column 3: Preview */}
                    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <div className="p-4 border-b border-gray-100">
                            <h2 className="font-semibold text-gray-900">Preview</h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                {views.length} view(s) configured
                            </p>
                        </div>
                        <div className="p-4 space-y-4">
                            {views.map((view, i) => (
                                <div key={view.id} className="relative">
                                    <div className="text-xs font-medium text-gray-500 mb-1.5">
                                        {view.name || `View ${i + 1}`}
                                    </div>
                                    {view.baseImage ? (
                                        <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden relative">
                                            <img
                                                src={view.baseImage}
                                                alt={view.name}
                                                className="w-full h-full object-contain"
                                            />
                                            {/* Print Area Overlay */}
                                            <div
                                                className="absolute border-2 border-dashed border-rose-500 bg-rose-500/10"
                                                style={{
                                                    left: `${view.printArea.left * 100}%`,
                                                    top: `${view.printArea.top * 100}%`,
                                                    width: `${view.printArea.width * 100}%`,
                                                    height: `${view.printArea.height * 100}%`,
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        <div className="aspect-square bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                                            <div className="text-center">
                                                <Shirt size={32} className="mx-auto mb-1 opacity-30" />
                                                <p className="text-xs">No image</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
