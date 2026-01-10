'use client';

import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

// ============================================================================
// TYPES
// ============================================================================

export interface PrintArea {
    left: number;   // 0-1 percentage
    top: number;    // 0-1 percentage
    width: number;  // 0-1 percentage
    height: number; // 0-1 percentage
}

export interface ProductView {
    id: string;
    name: string;       // "Front", "Back", "Left Sleeve", etc.
    baseImage: string;  // Base product image URL
    overlayImage?: string; // Shadow/texture overlay URL
    printArea: PrintArea;
}

export interface Product {
    id: string;
    name: string;
    views: ProductView[];
    colors: string[];
}

interface ProductStore {
    products: Product[];
    selectedProductId: string | null;
    selectedViewId: string | null;
    isLoading: boolean;
    error: string | null;

    // Actions
    fetchProducts: () => Promise<void>;
    addProduct: (product: Omit<Product, 'id'>) => Promise<void>;
    updateProduct: (id: string, updates: Partial<Omit<Product, 'id'>>) => Promise<void>;
    deleteProduct: (id: string) => Promise<void>;

    selectProduct: (id: string | null) => void;
    selectView: (viewId: string | null) => void;

    getSelectedProduct: () => Product | null;
    getSelectedView: () => ProductView | null;
}

// ============================================================================
// STORE IMPLEMENTATION
// ============================================================================

export const useProductStore = create<ProductStore>((set, get) => ({
    products: [],
    selectedProductId: null,
    selectedViewId: null,
    isLoading: false,
    error: null,

    // --------------------------------------------------------------------------
    // FETCH PRODUCTS
    // --------------------------------------------------------------------------
    fetchProducts: async () => {
        set({ isLoading: true, error: null });
        try {
            // 1. Fetch products
            const { data: productsData, error: productsError } = await supabase
                .from('products')
                .select('*')
                .order('created_at', { ascending: false });

            if (productsError) throw productsError;

            // 2. Fetch views for these products
            const { data: viewsData, error: viewsError } = await supabase
                .from('product_views')
                .select('*');

            if (viewsError) throw viewsError;

            // 3. Map views to products
            const products: Product[] = (productsData || []).map((p) => {
                const pViews = (viewsData || [])
                    .filter((v) => v.product_id === p.id)
                    .map((v) => ({
                        id: v.id,
                        name: v.name,
                        baseImage: v.image_base_url,
                        overlayImage: v.image_shadow_url || undefined,
                        printArea: v.print_area as PrintArea,
                    }));

                return {
                    id: p.id,
                    name: p.name,
                    colors: p.colors || [],
                    views: pViews,
                };
            });

            set({ products, isLoading: false });

            // NOTE: Auto-select removed. Selection is now handled by:
            // 1. User picking from ProductSelector dropdown, OR
            // 2. Smart hydration from designId URL param

        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            console.error('Error fetching products:', error);
            set({ error: errorMessage, isLoading: false });
        }
    },

    // --------------------------------------------------------------------------
    // ADD PRODUCT
    // --------------------------------------------------------------------------
    addProduct: async (product) => {
        set({ isLoading: true, error: null });
        console.log('Payload structure received in Store:', JSON.stringify(product, null, 2));

        let newProductId: string | null = null;

        try {
            // 1. Insert product
            const { data: productData, error: productError } = await supabase
                .from('products')
                .insert({
                    name: product.name,
                    colors: product.colors
                })
                .select()
                .single();

            if (productError) {
                console.error('Product insertion error:', JSON.stringify(productError, null, 2));
                throw productError;
            }
            newProductId = productData.id;

            // 2. Insert views
            if (product.views.length > 0) {
                const viewsToInsert = product.views.map((v) => ({
                    product_id: newProductId,
                    view_id: v.name.toLowerCase().trim().replace(/\s+/g, '-'), // Generate clean view_id
                    name: v.name,
                    image_base_url: v.baseImage,
                    image_shadow_url: v.overlayImage || null, // Explicitly null, not undefined
                    print_area: v.printArea
                }));

                console.log('Inserting views payload into DB:', JSON.stringify(viewsToInsert, null, 2));

                const { error: viewsError } = await supabase
                    .from('product_views')
                    .insert(viewsToInsert);

                if (viewsError) {
                    // ROLLBACK: If views fail, we must delete the created product
                    console.error('Views insertion failed, rolling back product. Error:', JSON.stringify(viewsError, null, 2));
                    await supabase.from('products').delete().eq('id', newProductId);
                    throw viewsError;
                }
            } else {
                console.warn('No views provided in addProduct payload.');
            }

            // Refresh list
            await get().fetchProducts();

        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error, null, 2);
            console.error('Error adding product (Store):', errorMessage);
            set({ error: errorMessage, isLoading: false });
            throw error; // Re-throw so the UI can catch it
        }
    },

    // --------------------------------------------------------------------------
    // UPDATE PRODUCT
    // --------------------------------------------------------------------------
    updateProduct: async (id, updates) => {
        // For now, full update might require deleting/re-inserting views or smarter logic.
        // Simplified: Update product details, basic view update logic would be complex.
        // User didn't strictly request complex update logic for this pass.
        // Let's implement basic product fields update for now.

        try {
            const { error } = await supabase
                .from('products')
                .update({
                    name: updates.name,
                    colors: updates.colors
                })
                .eq('id', id);

            if (error) throw error;
            await get().fetchProducts();

        } catch (error: unknown) {
            console.error('Error updating product:', error);
        }
    },

    // --------------------------------------------------------------------------
    // DELETE PRODUCT
    // --------------------------------------------------------------------------
    deleteProduct: async (id) => {
        set({ isLoading: true });
        try {
            const { error } = await supabase
                .from('products')
                .delete()
                .eq('id', id);

            if (error) throw error;

            // Optimistic update
            const remaining = get().products.filter(p => p.id !== id);
            set({
                products: remaining,
                isLoading: false,
                selectedProductId: get().selectedProductId === id ? (remaining[0]?.id || null) : get().selectedProductId
            });
            await get().fetchProducts();

        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            console.error('Error deleting product:', error);
            set({ error: errorMessage, isLoading: false });
        }
    },

    // --------------------------------------------------------------------------
    // SYNC ACTIONS
    // --------------------------------------------------------------------------
    selectProduct: (id) => {
        const product = get().products.find((p) => p.id === id);
        set({
            selectedProductId: id,
            selectedViewId: product?.views[0]?.id || null,
        });
    },

    selectView: (viewId) => {
        set({ selectedViewId: viewId });
    },

    getSelectedProduct: () => {
        const { products, selectedProductId } = get();
        return products.find((p) => p.id === selectedProductId) || null;
    },

    getSelectedView: () => {
        const product = get().getSelectedProduct();
        if (!product) return null;
        return product.views.find((v) => v.id === get().selectedViewId) || product.views[0] || null;
    },
}));

export default useProductStore;
