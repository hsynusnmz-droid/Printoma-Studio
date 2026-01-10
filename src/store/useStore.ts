import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { Product } from '@/types';

// ============================================================================
// TYPES
// ============================================================================

export type LayerType = 'image' | 'text';

export interface Layer {
    id: string;
    type: LayerType;
    src: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: number;
    normal?: [number, number, number];
    locked?: boolean;
    visible?: boolean;
    flipX?: boolean;
    flipY?: boolean;
    rotationZ?: number;
}

/**
 * ✅ NEW: Per-product isolated design state
 * Each product has its own layers, color, side, and rotation
 */
export interface ProductDesignState {
    layers: Layer[];
    garmentColor: string;
    currentSide: string; // 'front', 'back', 'wrap', etc.
    rotation: [number, number, number]; // Last camera/model rotation
}

/**
 * Default state for new products (lazy initialization)
 */
const DEFAULT_DESIGN_STATE: ProductDesignState = {
    layers: [],
    garmentColor: '#ffffff',
    currentSide: 'front',
    rotation: [0, 0, 0],
};

// ============================================================================
// APP STATE INTERFACE
// ============================================================================

interface AppState {
    // Auth State
    user: User | null;

    // Product State
    products: Product[];
    currentProduct: Product | null;
    isLoadingProducts: boolean;
    productError: string | null;

    // ✅ NEW: Product-Isolated Design States (Key = Product UUID)
    productStates: Record<string, ProductDesignState>;

    // UI State (Global - not product-specific)
    activeLayerId: string | null;
    draggingLayerId: string | null;
    pendingLayer: { src: string; type: LayerType } | null;
    screenshotRequested: boolean;

    // Animation State (Global)
    animationType: 'static' | 'walk' | 'waves' | 'knit';
    animationSpeed: number;

    // ============================================================================
    // DERIVED SELECTORS
    // ============================================================================

    /**
     * ✅ SAFE GETTER: Returns current product's design state
     * - If no product selected: returns safe default
     * - If product has no state yet: lazy-initializes it
     */
    getActiveDesign: () => ProductDesignState;

    /**
     * ✅ HELPER: Get current product ID safely
     */
    getCurrentProductId: () => string | null;

    // ============================================================================
    // AUTH ACTIONS
    // ============================================================================
    setUser: (user: User | null) => void;

    // ============================================================================
    // PRODUCT ACTIONS
    // ============================================================================
    loadProducts: () => Promise<void>;
    setCurrentProduct: (productId: string) => void;

    // ============================================================================
    // DESIGN ACTIONS (Product-Isolated)
    // ============================================================================

    /** Set garment color for CURRENT product */
    setGarmentColor: (color: string) => void;

    /** Set current active side for CURRENT product */
    setCurrentSide: (side: string) => void;

    /** Set model rotation for CURRENT product */
    setProductRotation: (rotation: [number, number, number]) => void;

    /** Set layers for CURRENT product (for loading saved designs) */
    setLayers: (layers: Layer[]) => void;

    /** Add layer to CURRENT product */
    addLayer: (payload: { src: string; type?: LayerType }) => void;

    /** Remove layer from CURRENT product */
    removeLayer: (id: string) => void;

    /** Clear all layers from CURRENT product */
    clearAllLayers: () => void;

    /** Upload image to Supabase Storage */
    uploadImageToStorage: (file: File) => Promise<string | null>;

    // Layer Selection & Dragging (Global UI State)
    setActiveLayer: (id: string | null) => void;
    startDraggingLayer: (id: string) => void;
    stopDraggingLayer: () => void;

    // Ghost/Pending Layer
    setPendingLayer: (layer: { src: string; type: LayerType } | null) => void;
    confirmPendingLayer: (position: [number, number, number], normal?: [number, number, number]) => void;

    // Export
    setScreenshotRequested: (requested: boolean) => void;

    // Layer Transform (Product-Isolated)
    updateLayerTransform: (
        id: string,
        transform: Partial<Pick<Layer, 'position' | 'rotation' | 'scale' | 'normal' | 'flipX' | 'flipY' | 'rotationZ'>>
    ) => void;

    // Layer Properties (Product-Isolated)
    toggleLayerVisibility: (id: string) => void;
    toggleLayerLock: (id: string) => void;

    // Animation Actions (Global)
    setAnimationType: (type: 'static' | 'walk' | 'waves' | 'knit') => void;
    setAnimationSpeed: (speed: number) => void;
}

// ============================================================================
// STORE IMPLEMENTATION
// ============================================================================

export const useStore = create<AppState>((set, get) => ({
    // ========================================================================
    // AUTH STATE
    // ========================================================================
    user: null,
    setUser: (user) => set({ user }),

    // ========================================================================
    // PRODUCT STATE
    // ========================================================================
    products: [],
    currentProduct: null,
    isLoadingProducts: false,
    productError: null,

    // ✅ NEW: Product-isolated design states
    productStates: {},

    // ========================================================================
    // UI STATE (Global)
    // ========================================================================
    activeLayerId: null,
    draggingLayerId: null,
    pendingLayer: null,
    screenshotRequested: false,

    // Animation Defaults
    animationType: 'static',
    animationSpeed: 0.5,

    // ========================================================================
    // DERIVED SELECTORS
    // ========================================================================

    getCurrentProductId: () => {
        return get().currentProduct?.id ?? null;
    },

    getActiveDesign: () => {
        const state = get();
        const productId = state.currentProduct?.id;

        // No product selected - return safe default
        if (!productId) {
            return { ...DEFAULT_DESIGN_STATE };
        }

        // Check if state exists for this product
        let productState = state.productStates[productId];

        // ✅ LAZY INIT: If no state exists, create default
        if (!productState) {
            // Get default color from product if available
            const defaultColor = state.currentProduct?.base_color || '#ffffff';

            productState = {
                ...DEFAULT_DESIGN_STATE,
                garmentColor: defaultColor,
            };

            // Persist to store (side effect, but necessary for lazy init)
            set((s) => ({
                productStates: {
                    ...s.productStates,
                    [productId]: productState!,
                },
            }));
        }

        return productState;
    },

    // ========================================================================
    // PRODUCT ACTIONS
    // ========================================================================

    loadProducts: async () => {
        set({ isLoadingProducts: true, productError: null });
        try {
            const supabase = createClient();
            const { data, error } = await supabase
                .from('products')
                .select('*')
                .eq('is_active', true)
                .order('created_at', { ascending: true });

            if (error) {
                console.error('Supabase Query Error:', error);
                throw error;
            }

            if (data && data.length > 0) {
                console.log('✅ Products loaded:', data.length, 'products');

                // ✅ Pre-initialize product states for all products
                const initialStates: Record<string, ProductDesignState> = {};
                data.forEach((product: Product) => {
                    initialStates[product.id] = {
                        ...DEFAULT_DESIGN_STATE,
                        garmentColor: product.base_color || '#ffffff',
                    };
                });

                set({
                    products: data as Product[],
                    currentProduct: get().currentProduct || (data[0] as Product),
                    productStates: { ...get().productStates, ...initialStates },
                });
            } else {
                console.warn('⚠️ No active products found in database');
                set({ productError: 'No active products found' });
            }
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to load products';
            console.error('❌ Product Load Error:', errorMessage);
            set({ productError: errorMessage });
        } finally {
            set({ isLoadingProducts: false });
        }
    },

    setCurrentProduct: (productId) => {
        const product = get().products.find((p) => p.id === productId);
        if (product) {
            // Reset UI state when switching products
            set({
                currentProduct: product,
                activeLayerId: null,
                draggingLayerId: null,
                pendingLayer: null,
            });

            // Ensure product has initialized state (lazy init will handle if not)
            get().getActiveDesign();
        }
    },

    // ========================================================================
    // DESIGN ACTIONS (Product-Isolated)
    // ========================================================================

    setGarmentColor: (color) => {
        const productId = get().currentProduct?.id;
        if (!productId) return;

        set((state) => ({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...state.getActiveDesign(),
                    garmentColor: color,
                },
            },
        }));
    },

    setCurrentSide: (side) => {
        const productId = get().currentProduct?.id;
        if (!productId) return;

        set((state) => ({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...state.getActiveDesign(),
                    currentSide: side,
                },
            },
        }));
    },

    setProductRotation: (rotation) => {
        const productId = get().currentProduct?.id;
        if (!productId) return;

        set((state) => ({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...state.getActiveDesign(),
                    rotation,
                },
            },
        }));
    },

    setLayers: (layers) => {
        const productId = get().currentProduct?.id;
        if (!productId) return;

        set((state) => ({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...state.getActiveDesign(),
                    layers,
                },
            },
            activeLayerId: layers[0]?.id || null,
        }));
    },

    addLayer: (payload) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        // ✅ SMART POSITIONING: Product category-based position
        const product = state.currentProduct;
        let defaultPosition: [number, number, number];
        let defaultScale: number;

        const isTShirt = product?.category === 'tshirt' ||
            product?.category === 't-shirt' ||
            product?.name?.toLowerCase().includes('t-shirt') ||
            product?.name?.toLowerCase().includes('tişört');

        if (product?.category === 'mug' || product?.category === 'kupa') {
            defaultPosition = [0, 0, 0];
            defaultScale = 0.3;
        } else if (isTShirt) {
            // ✅ T-SHIRT FIX: Position daha ileride (Z) ve hafif yukarıda (Y)
            defaultPosition = [0, 0.15, 0.25];
            defaultScale = 0.4; // Daha büyük görünürlük için
        } else {
            defaultPosition = [0, 0.1, 0.15];
            defaultScale = 0.3;
        }

        const newLayer: Layer = {
            id: crypto.randomUUID(),
            type: payload.type || 'image',
            src: payload.src,
            position: defaultPosition,
            rotation: [0, 0, 0],
            scale: defaultScale,
            visible: true,
            locked: false,
            flipX: false,
            flipY: false,
        };

        console.log('🎨 Yeni katman eklendi (Ürün:', product?.name, '):', newLayer);

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: [...currentDesign.layers, newLayer],
                },
            },
            activeLayerId: newLayer.id,
        });
    },

    removeLayer: (id) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        // ✅ Memory Leak Fix: Revoke blob URLs
        const layerToRemove = currentDesign.layers.find((l) => l.id === id);
        if (layerToRemove?.src.startsWith('blob:')) {
            URL.revokeObjectURL(layerToRemove.src);
        }

        const filtered = currentDesign.layers.filter((l) => l.id !== id);
        const wasActive = state.activeLayerId === id;

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: filtered,
                },
            },
            activeLayerId: wasActive ? filtered.at(-1)?.id ?? null : state.activeLayerId,
        });
    },

    clearAllLayers: () => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        // Revoke all blob URLs
        currentDesign.layers.forEach((layer) => {
            if (layer.src.startsWith('blob:')) {
                URL.revokeObjectURL(layer.src);
            }
        });

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: [],
                },
            },
            activeLayerId: null,
        });
    },

    uploadImageToStorage: async (file: File): Promise<string | null> => {
        try {
            const supabase = createClient();

            const timestamp = Date.now();
            const randomStr = Math.random().toString(36).substring(7);
            const fileExt = file.name.split('.').pop() || 'png';
            const fileName = timestamp + '-' + randomStr + '.' + fileExt;
            const filePath = 'layer-uploads/' + fileName;

            console.log('📤 Uploading to Supabase Storage:', filePath);

            const { error } = await supabase.storage
                .from('uploads')
                .upload(filePath, file, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (error) {
                console.error('❌ Supabase Upload Error:', error);
                throw error;
            }

            const { data: urlData } = supabase.storage
                .from('uploads')
                .getPublicUrl(filePath);

            console.log('✅ Upload successful, public URL:', urlData.publicUrl);
            return urlData.publicUrl;

        } catch (error) {
            console.error('❌ Upload failed:', error);
            alert('Görsel yükleme başarısız oldu. Lütfen tekrar deneyin.');
            return null;
        }
    },

    // ========================================================================
    // LAYER SELECTION & DRAGGING (Global UI State)
    // ========================================================================

    setActiveLayer: (id) => set({ activeLayerId: id }),

    startDraggingLayer: (id) => {
        const state = get();
        const currentDesign = state.getActiveDesign();
        const layer = currentDesign.layers.find(l => l.id === id);

        // Don't drag locked layers
        if (layer?.locked) return;

        set({ draggingLayerId: id, activeLayerId: id });
    },

    stopDraggingLayer: () => set({ draggingLayerId: null }),

    // ========================================================================
    // GHOST/PENDING LAYER
    // ========================================================================

    setPendingLayer: (layer) => set({ pendingLayer: layer }),

    confirmPendingLayer: (position, normal) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId || !state.pendingLayer) return;

        const currentDesign = state.getActiveDesign();

        const newLayer: Layer = {
            id: crypto.randomUUID(),
            type: state.pendingLayer.type,
            src: state.pendingLayer.src,
            position,
            rotation: [0, 0, 0],
            scale: 0.2,
            normal,
            visible: true,
            locked: false,
            flipX: false,
            flipY: false,
        };

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: [...currentDesign.layers, newLayer],
                },
            },
            activeLayerId: newLayer.id,
            pendingLayer: null,
        });
    },

    // ========================================================================
    // EXPORT
    // ========================================================================

    setScreenshotRequested: (requested) => set({ screenshotRequested: requested }),

    // ========================================================================
    // LAYER TRANSFORM (Product-Isolated)
    // ========================================================================

    updateLayerTransform: (id, transform) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: currentDesign.layers.map((l) =>
                        l.id === id && !l.locked
                            ? {
                                ...l,
                                position: transform.position ?? l.position,
                                rotation: transform.rotation ?? l.rotation,
                                scale: transform.scale ?? l.scale,
                                normal: transform.normal ?? l.normal,
                                flipX: transform.flipX ?? l.flipX,
                                flipY: transform.flipY ?? l.flipY,
                                rotationZ: transform.rotationZ ?? l.rotationZ,
                            }
                            : l
                    ),
                },
            },
        });
    },

    // ========================================================================
    // LAYER PROPERTIES (Product-Isolated)
    // ========================================================================

    toggleLayerVisibility: (id) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: currentDesign.layers.map((l) =>
                        l.id === id ? { ...l, visible: !l.visible } : l
                    ),
                },
            },
        });
    },

    toggleLayerLock: (id) => {
        const state = get();
        const productId = state.currentProduct?.id;
        if (!productId) return;

        const currentDesign = state.getActiveDesign();

        set({
            productStates: {
                ...state.productStates,
                [productId]: {
                    ...currentDesign,
                    layers: currentDesign.layers.map((l) =>
                        l.id === id ? { ...l, locked: !l.locked } : l
                    ),
                },
            },
        });
    },

    // ========================================================================
    // ANIMATION ACTIONS (Global)
    // ========================================================================

    setAnimationType: (type) => set({ animationType: type }),
    setAnimationSpeed: (speed) => set({ animationSpeed: speed }),
}));