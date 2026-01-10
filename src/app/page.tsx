'use client';

import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CanvasEditor, type CanvasEditorHandle } from '@/components/editor';
import { useProductStore, type Product, type ProductView } from '@/store/useProductStore';
import { useDesignStore } from '@/store/useDesignStore';
import { TopToolbar } from '@/components/TopToolbar';
import { LeftDrawer } from '@/components/LeftDrawer';
import { TextPropertiesPanel } from '@/components/TextPropertiesPanel';
import type { FabricObject } from 'fabric';
import {
    Shirt,
    Upload,
    Type,
    Layers,
    Undo2,
    Redo2,
    ZoomIn,
    ZoomOut,
    Grid3X3,
    ChevronRight,
    Settings,
    Download,
    X,
    RotateCcw,
    Save,
    User,
    LogOut,
    FolderOpen,
    Loader2,
} from 'lucide-react';
import Link from 'next/link';

// ============================================================================
// TEXT PROPERTIES STATE
// ============================================================================

interface TextProps {
    fontFamily: string;
    fontSize: number;
    fill: string;
    fontWeight: string;
    fontStyle: string;
    underline: boolean;
    textAlign: string;
    charSpacing: number;
    lineHeight: number;
}

const DEFAULT_TEXT_PROPS: TextProps = {
    fontFamily: 'Inter',
    fontSize: 40,
    fill: '#000000',
    fontWeight: 'normal',
    fontStyle: 'normal',
    underline: false,
    textAlign: 'left',
    charSpacing: 0,
    lineHeight: 1.2,
};

// ============================================================================
// VIEW STATE CACHE (per-view canvas state)
// ============================================================================

type ViewStateCache = Map<string, string>; // viewId -> canvas JSON

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function Home() {
    const router = useRouter();
    const editorRef = useRef<CanvasEditorHandle>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const viewStateCacheRef = useRef<ViewStateCache>(new Map());

    // Hydration safety - wait for client mount before reading persisted state
    const [isMounted, setIsMounted] = useState(false);
    useEffect(() => { setIsMounted(true); }, []);

    // Design Store (Auth + Saving)
    const { user, initAuth, signOut, saveDesign, getDesign, isLoading: isSaving } = useDesignStore();

    // URL Search Params for designId
    const searchParams = useSearchParams();
    const designIdParam = searchParams.get('designId');

    // Initialize auth on mount
    useEffect(() => {
        initAuth();
    }, [initAuth]);

    const [isReady, setIsReady] = useState(false);
    const [zoom, setZoom] = useState(100);
    const [activeTab, setActiveTab] = useState<'product' | 'uploads' | 'text' | 'layers'>('product');
    const [selectedObject, setSelectedObject] = useState<FabricObject | null>(null);
    const [productColor, setProductColor] = useState<string>('#ffffff');
    const [showTextPanel, setShowTextPanel] = useState(false);
    const [textProps, setTextProps] = useState<TextProps>(DEFAULT_TEXT_PROPS);
    const [isViewSwitching, setIsViewSwitching] = useState(false);
    const [isCropping, setIsCropping] = useState(false);

    // Layer state for sync
    const [layers, setLayers] = useState<FabricObject[]>([]);

    // Handle Layers Update from Canvas
    const handleLayerChange = useCallback((newLayers: FabricObject[]) => {
        setLayers(newLayers);
    }, []);

    // Save Modal State
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [designName, setDesignName] = useState('');

    // Product Store
    const {
        products,
        selectedProductId,
        selectedViewId,
        selectProduct,
        selectView,
        getSelectedProduct,
        getSelectedView,
        fetchProducts,
    } = useProductStore();

    const selectedProduct = getSelectedProduct();
    const selectedView = getSelectedView();

    // Product colors from selected product
    const productColors = useMemo(() => {
        return selectedProduct?.colors || ['#ffffff', '#1a1a1a'];
    }, [selectedProduct]);

    // --------------------------------------------------------------------------
    // SMART HYDRATION: Fetch products + load design if designId in URL
    // --------------------------------------------------------------------------
    useEffect(() => {
        const hydrateApp = async () => {
            // Step 1: Fetch products
            await fetchProducts();
        };
        hydrateApp();
    }, [fetchProducts]);

    // Handle designId URL param for edit mode
    useEffect(() => {
        if (!designIdParam || products.length === 0) return;

        const loadSavedDesign = async () => {
            console.log('Loading design from URL:', designIdParam);

            const design = await getDesign(designIdParam);
            if (!design) {
                console.error('Design not found:', designIdParam);
                return;
            }

            console.log('Loaded design:', design.name, 'Product ID:', design.product_id);

            // Find matching product
            if (design.product_id) {
                const matchedProduct = products.find(p => p.id === design.product_id);
                if (matchedProduct) {
                    console.log('Auto-selecting product:', matchedProduct.name);

                    // Clear cache and select product
                    viewStateCacheRef.current.clear();
                    selectProduct(matchedProduct.id);

                    if (matchedProduct.views.length > 0) {
                        selectView(matchedProduct.views[0].id);
                    }

                    if (matchedProduct.colors.length > 0) {
                        setProductColor(matchedProduct.colors[0]);
                    }

                    // Load canvas data into cache
                    if (design.canvas_data) {
                        Object.entries(design.canvas_data).forEach(([viewId, json]) => {
                            viewStateCacheRef.current.set(viewId, json as string);
                        });
                        console.log('Canvas data loaded into cache:', Object.keys(design.canvas_data));
                    }
                }
            }
        };

        loadSavedDesign();
    }, [designIdParam, products, getDesign, selectProduct, selectView]);

    // --------------------------------------------------------------------------
    // CORE HANDLERS
    // --------------------------------------------------------------------------
    const handleReady = useCallback(() => {
        console.log('[page.tsx] handleReady called, editorRef.current:', !!editorRef.current);
        setIsReady(true);
        setIsViewSwitching(false);

        // Load cached state for current view after canvas is ready
        if (selectedViewId) {
            const cachedState = viewStateCacheRef.current.get(selectedViewId);
            console.log('[page.tsx] loadState for view:', selectedViewId, 'cachedState:', !!cachedState);
            if (cachedState && editorRef.current) {
                console.log('[page.tsx] Calling editorRef.current.loadState...');
                editorRef.current.loadState(cachedState);
            }
        }
    }, [selectedViewId]);

    const handleSelectionChange = useCallback((obj: FabricObject | null) => {
        setSelectedObject(obj);

        if (obj && editorRef.current?.isTextObject(obj)) {
            setShowTextPanel(true);
            setTextProps({
                fontFamily: (obj.get('fontFamily') as string) || 'Inter',
                fontSize: (obj.get('fontSize') as number) || 40,
                fill: (obj.get('fill') as string) || '#000000',
                fontWeight: (obj.get('fontWeight') as string) || 'normal',
                fontStyle: (obj.get('fontStyle') as string) || 'normal',
                underline: (obj.get('underline') as boolean) || false,
                textAlign: (obj.get('textAlign') as string) || 'left',
                charSpacing: (obj.get('charSpacing') as number) || 0,
                lineHeight: (obj.get('lineHeight') as number) || 1.2,
            });
        } else {
            setShowTextPanel(false);
        }
    }, []);

    // --------------------------------------------------------------------------
    // VIEW SWITCHING HANDLER
    // --------------------------------------------------------------------------
    const handleViewChange = useCallback(async (view: ProductView) => {
        if (!editorRef.current || view.id === selectedViewId) return;

        console.log('[handleViewChange] Switching from', selectedViewId, 'to', view.id);

        try {
            setIsViewSwitching(true);

            // Step 1: Save current canvas state
            const currentState = editorRef.current.saveState();
            if (currentState && selectedViewId) {
                viewStateCacheRef.current.set(selectedViewId, currentState);
                console.log('[handleViewChange] Saved state for', selectedViewId);
            }

            // Step 2: Select new view (updates store)
            selectView(view.id);

            // Step 3: Clear canvas and load new view's state
            // We use setTimeout to allow React to render the new background images first if needed,
            // although logic-wise independent.
            const newViewState = viewStateCacheRef.current.get(view.id);

            if (newViewState && editorRef.current) {
                console.log('[handleViewChange] Loading cached state for', view.id);
                // Await the loading process (which includes the isStateLoading lock)
                await editorRef.current.loadView(newViewState);
            } else if (editorRef.current) {
                // No cached state - just clear the canvas
                console.log('[handleViewChange] No cached state, clearing canvas');
                editorRef.current.clearCanvas();
            }
        } catch (error) {
            console.error('[handleViewChange] Error switching view:', error);
        } finally {
            setIsViewSwitching(false);
        }
    }, [selectedViewId, selectView]);

    // --------------------------------------------------------------------------
    // PRODUCT HANDLERS
    // --------------------------------------------------------------------------
    const handleProductSelect = useCallback((product: Product) => {
        console.log('Selected Product:', product);
        console.log('First View:', product.views[0]);

        // Clear state cache on product switch
        viewStateCacheRef.current.clear();
        selectProduct(product.id);

        // Auto-select first view
        if (product.views.length > 0) {
            selectView(product.views[0].id);
        }

        if (product.colors.length > 0) {
            setProductColor(product.colors[0]);
        }
    }, [selectProduct, selectView]);

    // --------------------------------------------------------------------------
    // FILE UPLOAD HANDLERS
    // --------------------------------------------------------------------------
    const handleUploadClick = useCallback(() => fileInputRef.current?.click(), []);

    const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!editorRef.current) { console.error('Editor ref missing'); return; }

        const url = URL.createObjectURL(file);
        console.log('Uploading file blob:', url);

        await editorRef.current.addImage(url);
        e.target.value = '';
    }, []);

    const handleAddImage = useCallback((url: string) => {
        if (!editorRef.current) { console.error('Editor ref missing'); return; }
        editorRef.current.addImage(url);
    }, []);

    // --------------------------------------------------------------------------
    // TEXT HANDLERS
    // --------------------------------------------------------------------------
    const handleAddHeading = useCallback(() => {
        console.log('[page.tsx] handleAddHeading called, editorRef.current:', !!editorRef.current);
        if (!editorRef.current) { console.error('Editor ref missing'); return; }
        console.log('[page.tsx] Calling editorRef.current.addText...');
        editorRef.current.addText('Heading', {
            fontSize: 56,
            fill: '#1F2937',
            fontWeight: 'bold',
            fontFamily: 'Inter',
        });
    }, []);

    const handleAddSubheading = useCallback(() => {
        if (!editorRef.current) { console.error('Editor ref missing'); return; }
        editorRef.current.addText('Subheading', {
            fontSize: 36,
            fill: '#374151',
            fontWeight: '500',
            fontFamily: 'Inter',
        });
    }, []);

    const handleAddBody = useCallback(() => {
        if (!editorRef.current) { console.error('Editor ref missing'); return; }
        editorRef.current.addText('Body text', {
            fontSize: 24,
            fill: '#4B5563',
            fontFamily: 'Inter',
        });
    }, []);

    // --------------------------------------------------------------------------
    // TEXT PROPERTY HANDLERS
    // --------------------------------------------------------------------------
    const updateTextProp = useCallback((prop: string, value: unknown) => {
        editorRef.current?.setTextProperty(prop, value);
        setTextProps(prev => ({ ...prev, [prop]: value }));
    }, []);

    const handleUppercaseToggle = useCallback(() => {
        editorRef.current?.toggleUppercase();
    }, []);

    // --------------------------------------------------------------------------
    // OBJECT MANIPULATION HANDLERS
    // --------------------------------------------------------------------------
    const handleDelete = useCallback(() => {
        editorRef.current?.deleteActiveObject();
        setSelectedObject(null);
        setShowTextPanel(false);
    }, []);

    const handleDuplicate = useCallback(() => {
        editorRef.current?.duplicateActiveObject();
    }, []);

    const handleFlipH = useCallback(() => {
        editorRef.current?.flipActiveObject('horizontal');
    }, []);

    const handleFlipV = useCallback(() => {
        editorRef.current?.flipActiveObject('vertical');
    }, []);

    const handleRotate = useCallback((angle: number) => {
        editorRef.current?.rotateActiveObject(angle);
    }, []);

    const handleCenter = useCallback(() => {
        editorRef.current?.centerObject();
    }, []);

    const handleBringToFront = useCallback(() => {
        console.log('[page.tsx] handleBringToFront called, editorRef.current:', editorRef.current);
        editorRef.current?.bringToFront();
    }, []);

    const handleSendToBack = useCallback(() => {
        console.log('[page.tsx] handleSendToBack called, editorRef.current:', editorRef.current);
        editorRef.current?.sendToBack();
    }, []);

    const handleBringForward = useCallback(() => {
        console.log('[page.tsx] handleBringForward called, editorRef.current:', editorRef.current);
        editorRef.current?.bringForward();
    }, []);

    const handleSendBackward = useCallback(() => {
        console.log('[page.tsx] handleSendBackward called, editorRef.current:', editorRef.current);
        editorRef.current?.sendBackward();
    }, []);

    // --------------------------------------------------------------------------
    // IMAGE TOOL HANDLERS
    // --------------------------------------------------------------------------
    const handleRemoveBackground = useCallback(() => {
        console.log('[page.tsx] handleRemoveBackground called');
        editorRef.current?.removeBackground();
    }, []);

    const handlePattern = useCallback(() => {
        console.log('[page.tsx] handlePattern called');
        editorRef.current?.togglePattern();
    }, []);

    // --------------------------------------------------------------------------
    // CROP HANDLERS
    // --------------------------------------------------------------------------
    const handleStartCrop = useCallback(() => {
        console.log('[page.tsx] handleStartCrop called');
        editorRef.current?.startCropMode();
        setIsCropping(true);
    }, []);

    const handleApplyCrop = useCallback(() => {
        console.log('[page.tsx] handleApplyCrop called');
        editorRef.current?.applyCrop();
        setIsCropping(false);
    }, []);

    const handleCancelCrop = useCallback(() => {
        console.log('[page.tsx] handleCancelCrop called');
        editorRef.current?.cancelCrop();
        setIsCropping(false);
    }, []);

    // --------------------------------------------------------------------------
    // HIGH-RES EXPORT HANDLER
    // --------------------------------------------------------------------------
    const handleExport = useCallback(() => {
        const dataUrl = editorRef.current?.exportHighRes(4);
        if (dataUrl) {
            const link = document.createElement('a');
            link.download = `printoma-${selectedView?.name || 'design'}-${Date.now()}.png`;
            link.href = dataUrl;
            link.click();
        }
    }, [selectedView?.name]);

    // --------------------------------------------------------------------------
    // ZOOM HANDLERS
    // --------------------------------------------------------------------------
    const handleZoomIn = () => setZoom((z) => Math.min(z + 20, 200));
    const handleZoomOut = () => setZoom((z) => Math.max(z - 20, 50));

    // --------------------------------------------------------------------------
    // SAVE PROJECT HANDLER
    // --------------------------------------------------------------------------
    const handleSaveClick = useCallback(() => {
        if (!user) {
            router.push('/login?redirect=/');
            return;
        }
        setDesignName('');
        setShowSaveModal(true);
    }, [user, router]);

    const handleSaveConfirm = useCallback(async () => {
        if (!editorRef.current || !selectedViewId || !designName.trim()) return;

        // Save current view state to cache first
        const currentState = editorRef.current.saveState();
        if (currentState) {
            viewStateCacheRef.current.set(selectedViewId, currentState);
        }

        // Get thumbnail
        const thumbnailDataUrl = editorRef.current.exportHighRes(1) || '';

        // Save design
        const result = await saveDesign(
            designName.trim(),
            selectedProductId,
            selectedViewId,
            currentState || '',
            viewStateCacheRef.current,
            thumbnailDataUrl
        );

        if (result.success) {
            setShowSaveModal(false);
            alert('Design saved successfully!');
        } else {
            alert(`Failed to save: ${result.error}`);
        }
    }, [selectedViewId, selectedProductId, designName, saveDesign]);

    // --------------------------------------------------------------------------
    // NAV TABS
    // --------------------------------------------------------------------------
    const navTabs = [
        { id: 'product' as const, icon: Shirt, label: 'Product' },
        { id: 'uploads' as const, icon: Upload, label: 'Uploads' },
        { id: 'text' as const, icon: Type, label: 'Text' },
        { id: 'layers' as const, icon: Layers, label: 'Layers' },
    ];

    // --------------------------------------------------------------------------
    // HYDRATION SAFETY: Wait for client mount before rendering persisted state
    // --------------------------------------------------------------------------
    if (!isMounted) {
        return (
            <div className="h-screen w-full flex items-center justify-center bg-gray-50">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-rose-200 border-t-rose-600 rounded-full animate-spin" />
                    <span className="text-sm font-medium text-gray-500">Loading editor...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen w-full flex flex-col overflow-hidden bg-gray-50 font-sans text-gray-900">
            {/* Hidden File Input */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
            />

            {/* ==================== HEADER ==================== */}
            <header className="h-16 min-h-[64px] bg-white border-b border-gray-200 flex items-center justify-between px-4">
                {/* Left: Breadcrumbs */}
                <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">
                        {selectedProduct?.name || 'No Product Selected'}
                    </span>
                    <ChevronRight size={14} className="text-gray-400" />
                    <Link
                        href="/admin/products"
                        className="text-sm text-rose-600 hover:text-rose-700 font-medium"
                    >
                        Manage
                    </Link>
                </div>

                {/* Center: Undo/Redo + Preview */}
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1">
                        <button className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                            <Undo2 size={18} />
                        </button>
                        <button className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                            <Redo2 size={18} />
                        </button>
                    </div>

                    <div className="h-6 w-px bg-gray-200" />

                    <button className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">
                        Preview Mode
                    </button>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-3">
                    {/* User Menu */}
                    {user ? (
                        <>
                            <Link
                                href="/my-designs"
                                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors text-sm font-medium"
                            >
                                <FolderOpen size={16} />
                                My Designs
                            </Link>
                            <button
                                onClick={() => signOut()}
                                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Sign Out"
                            >
                                <LogOut size={18} />
                            </button>
                        </>
                    ) : (
                        <Link
                            href="/login"
                            className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors text-sm font-medium"
                        >
                            <User size={16} />
                            Login
                        </Link>
                    )}

                    <div className="h-6 w-px bg-gray-200" />

                    <Link
                        href="/admin/products"
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                        <Settings size={18} />
                    </Link>

                    {/* Save Button */}
                    <button
                        onClick={handleSaveClick}
                        disabled={!isReady || !selectedProduct || isSaving}
                        className="flex items-center gap-2 px-4 py-2.5 bg-gray-800 hover:bg-gray-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-sm font-semibold text-white transition-colors"
                    >
                        {isSaving ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Save size={16} />
                        )}
                        Save
                    </button>

                    {/* Download Button */}
                    <button
                        onClick={handleExport}
                        disabled={!isReady || !selectedProduct}
                        className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-sm font-semibold text-white transition-colors shadow-sm"
                    >
                        <Download size={16} />
                        Download
                    </button>
                </div>
            </header>

            {/* ==================== MAIN WORKSPACE ==================== */}
            <div className="flex flex-1 overflow-hidden">
                {/* ========== LEFT NAV BAR (Icons) ========== */}
                <nav className="w-20 min-w-[80px] bg-white border-r border-gray-200 flex flex-col items-center py-5 gap-2">
                    {navTabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`w-14 h-14 flex flex-col items-center justify-center gap-1 rounded-xl transition-all ${activeTab === tab.id
                                ? 'bg-rose-50 text-rose-600'
                                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
                                }`}
                        >
                            <tab.icon size={20} strokeWidth={activeTab === tab.id ? 2 : 1.5} />
                            <span className="text-[10px] font-medium">{tab.label}</span>
                        </button>
                    ))}
                </nav>

                {/* ========== LEFT DRAWER ========== */}
                <LeftDrawer
                    activeTab={activeTab}
                    products={products}
                    selectedProductId={selectedProductId}
                    onProductSelect={handleProductSelect}
                    productColors={productColors}
                    selectedColor={productColor}
                    onColorChange={setProductColor}
                    onUploadClick={handleUploadClick}
                    onFileChange={handleFileChange}
                    onAddImage={handleAddImage}
                    onAddHeading={handleAddHeading}
                    onAddSubheading={handleAddSubheading}
                    onAddBody={handleAddBody}
                    isReady={!!selectedProductId}
                    hasSelection={!!selectedObject}
                    layers={layers}
                />

                {/* ==================== CANVAS STAGE ==================== */}
                <main className="flex-1 bg-[#F3F4F6] relative flex flex-col overflow-hidden">
                    {/* Top Toolbar */}
                    <div className="flex-shrink-0 p-3 flex justify-center">
                        <TopToolbar
                            hasSelection={!!selectedObject}
                            onDelete={handleDelete}
                            onDuplicate={handleDuplicate}
                            onFlipH={handleFlipH}
                            onFlipV={handleFlipV}
                            onRotate={handleRotate}
                            onCenter={handleCenter}
                            onBringToFront={handleBringToFront}
                            onSendToBack={handleSendToBack}
                            onBringForward={handleBringForward}
                            onSendBackward={handleSendBackward}
                            onRemoveBackground={handleRemoveBackground}
                            onPattern={handlePattern}
                            isCropping={isCropping}
                            onStartCrop={handleStartCrop}
                            onApplyCrop={handleApplyCrop}
                            onCancelCrop={handleCancelCrop}
                        />
                    </div>

                    {/* Canvas Area */}
                    <div className="flex-1 relative flex items-center justify-center px-8 pb-8">
                        {selectedProduct && selectedView ? (
                            <div className="flex flex-col items-center gap-4">
                                {/* View Switcher */}
                                {selectedProduct.views.length > 1 && (
                                    <div className="flex gap-2 bg-white rounded-xl p-2 shadow-sm border border-gray-200">
                                        {selectedProduct.views.map((view) => (
                                            <button
                                                key={view.id}
                                                onClick={() => handleViewChange(view)}
                                                disabled={isViewSwitching}
                                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${selectedViewId === view.id
                                                    ? 'bg-rose-500 text-white shadow-sm'
                                                    : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                                                    } disabled:opacity-50`}
                                            >
                                                {isViewSwitching && selectedViewId !== view.id && (
                                                    <RotateCcw size={14} className="animate-spin" />
                                                )}
                                                {view.name}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {/* Canvas Container */}
                                <div
                                    className="relative bg-white rounded-xl shadow-lg overflow-hidden transition-all duration-300"
                                    style={{
                                        width: `${460 * (zoom / 100)}px`,
                                        height: `${460 * (zoom / 100)}px`,
                                        maxWidth: '100%',
                                        maxHeight: '100%',
                                    }}
                                >
                                    <CanvasEditor
                                        ref={editorRef}
                                        baseImage={selectedView.baseImage}
                                        overlayImage={selectedView.overlayImage}
                                        printArea={selectedView.printArea}
                                        onReady={handleReady}
                                        onSelectionChange={handleSelectionChange}
                                        onLayerChange={handleLayerChange}
                                        productColor={productColor}
                                        zoom={zoom}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-lg p-12 text-center">
                                <Shirt size={64} className="mx-auto text-gray-200 mb-4" />
                                <h3 className="text-lg font-semibold text-gray-700 mb-2">No Product Selected</h3>
                                <p className="text-sm text-gray-500 mb-4">
                                    Select a product from the sidebar or create one in the Admin panel
                                </p>
                                <Link
                                    href="/admin/products"
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-lg transition-colors"
                                >
                                    <Settings size={16} />
                                    Go to Admin
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Right Floating Controls */}
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2">
                        <div className="bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden">
                            <button
                                onClick={handleZoomIn}
                                className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors"
                            >
                                <ZoomIn size={18} />
                            </button>
                            <div className="text-xs font-medium text-gray-500 text-center py-1 border-y border-gray-100">
                                {zoom}%
                            </div>
                            <button
                                onClick={handleZoomOut}
                                className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors"
                            >
                                <ZoomOut size={18} />
                            </button>
                        </div>

                        <button className="w-10 h-10 bg-white rounded-lg shadow-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors">
                            <Grid3X3 size={18} />
                        </button>
                    </div>

                    {/* Status Badge */}
                    <div className="absolute bottom-4 left-4 flex items-center gap-2 px-3 py-1.5 bg-white rounded-full shadow-sm text-xs border border-gray-200">
                        <span
                            className={`w-2 h-2 rounded-full ${isReady ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'
                                }`}
                        />
                        {isReady ? (selectedView ? `${selectedView.name} Ready` : 'Ready') : 'Loading...'}
                    </div>
                </main>

                {/* ==================== TEXT PROPERTIES PANEL (Right) ==================== */}
                {showTextPanel && (
                    <aside className="w-72 min-w-[288px] bg-white border-l border-gray-200 flex flex-col overflow-hidden">
                        <div className="h-14 px-5 flex items-center justify-between border-b border-gray-100">
                            <h2 className="text-base font-semibold text-gray-900">Edit Text</h2>
                            <button
                                onClick={() => setShowTextPanel(false)}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-5">
                            <TextPropertiesPanel
                                fontFamily={textProps.fontFamily}
                                fontSize={textProps.fontSize}
                                fill={textProps.fill}
                                fontWeight={textProps.fontWeight}
                                fontStyle={textProps.fontStyle}
                                underline={textProps.underline}
                                textAlign={textProps.textAlign}
                                charSpacing={textProps.charSpacing}
                                lineHeight={textProps.lineHeight}
                                onFontFamilyChange={(v) => updateTextProp('fontFamily', v)}
                                onFontSizeChange={(v) => updateTextProp('fontSize', v)}
                                onFillChange={(v) => updateTextProp('fill', v)}
                                onFontWeightChange={(v) => updateTextProp('fontWeight', v)}
                                onFontStyleChange={(v) => updateTextProp('fontStyle', v)}
                                onUnderlineChange={(v) => updateTextProp('underline', v)}
                                onTextAlignChange={(v) => updateTextProp('textAlign', v)}
                                onCharSpacingChange={(v) => updateTextProp('charSpacing', v)}
                                onLineHeightChange={(v) => updateTextProp('lineHeight', v)}
                                onUppercaseToggle={handleUppercaseToggle}
                            />
                        </div>
                    </aside>
                )}
            </div>

            {/* ==================== SAVE MODAL ==================== */}
            {showSaveModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 mx-4">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-xl font-bold text-gray-900">Save Your Design</h2>
                            <button
                                onClick={() => setShowSaveModal(false)}
                                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="mb-6">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Design Name
                            </label>
                            <input
                                type="text"
                                value={designName}
                                onChange={(e) => setDesignName(e.target.value)}
                                placeholder="e.g., Summer Collection Front"
                                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition-all"
                                autoFocus
                            />
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowSaveModal(false)}
                                className="flex-1 py-3 border border-gray-200 text-gray-700 hover:bg-gray-50 font-medium rounded-xl transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSaveConfirm}
                                disabled={!designName.trim() || isSaving}
                                className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save size={18} />
                                        Save Design
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
