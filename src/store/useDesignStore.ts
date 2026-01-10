'use client';

import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';

// ============================================================================
// TYPES
// ============================================================================

export interface SavedDesign {
    id: string;
    name: string;
    product_id: string | null;
    thumbnail_url: string | null;
    canvas_data: Record<string, string>; // viewId -> JSON string
    created_at: string;
}

interface DesignStore {
    // Auth State
    user: User | null;
    session: Session | null;
    isAuthLoading: boolean;

    // Designs State
    savedDesigns: SavedDesign[];
    isLoading: boolean;
    error: string | null;

    // Auth Actions
    initAuth: () => Promise<void>;
    signUp: (email: string, password: string) => Promise<{ error: string | null }>;
    signIn: (email: string, password: string) => Promise<{ error: string | null }>;
    signOut: () => Promise<void>;

    // Design Actions
    fetchMyDesigns: () => Promise<void>;
    saveDesign: (
        name: string,
        productId: string | null,
        currentViewId: string,
        currentCanvasJSON: string,
        viewStateCache: Map<string, string>,
        thumbnailDataUrl: string
    ) => Promise<{ success: boolean; error: string | null }>;
    deleteDesign: (id: string) => Promise<void>;
    getDesign: (id: string) => Promise<SavedDesign | null>;
}

// ============================================================================
// STORE IMPLEMENTATION
// ============================================================================

export const useDesignStore = create<DesignStore>((set, get) => ({
    // Initial State
    user: null,
    session: null,
    isAuthLoading: true,
    savedDesigns: [],
    isLoading: false,
    error: null,

    // --------------------------------------------------------------------------
    // AUTH: Initialize and Listen
    // --------------------------------------------------------------------------
    initAuth: async () => {
        set({ isAuthLoading: true });

        // Get initial session
        const { data: { session } } = await supabase.auth.getSession();
        set({
            session,
            user: session?.user ?? null,
            isAuthLoading: false,
        });

        // Listen for auth changes
        supabase.auth.onAuthStateChange((_event, session) => {
            set({
                session,
                user: session?.user ?? null,
            });
        });
    },

    // --------------------------------------------------------------------------
    // AUTH: Sign Up
    // --------------------------------------------------------------------------
    signUp: async (email, password) => {
        const { error } = await supabase.auth.signUp({
            email,
            password,
        });

        if (error) {
            console.error('Sign up error:', error.message);
            return { error: error.message };
        }

        return { error: null };
    },

    // --------------------------------------------------------------------------
    // AUTH: Sign In
    // --------------------------------------------------------------------------
    signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            console.error('Sign in error:', error.message);
            return { error: error.message };
        }

        return { error: null };
    },

    // --------------------------------------------------------------------------
    // AUTH: Sign Out
    // --------------------------------------------------------------------------
    signOut: async () => {
        await supabase.auth.signOut();
        set({ user: null, session: null, savedDesigns: [] });
    },

    // --------------------------------------------------------------------------
    // DESIGNS: Fetch My Designs
    // --------------------------------------------------------------------------
    fetchMyDesigns: async () => {
        const user = get().user;
        if (!user) {
            set({ savedDesigns: [] });
            return;
        }

        set({ isLoading: true, error: null });

        try {
            const { data, error } = await supabase
                .from('saved_designs')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            if (error) throw error;

            set({ savedDesigns: data || [], isLoading: false });
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Failed to fetch designs';
            console.error('Fetch designs error:', error);
            set({ error: errorMessage, isLoading: false });
        }
    },

    // --------------------------------------------------------------------------
    // DESIGNS: Save Design (Multi-View)
    // --------------------------------------------------------------------------
    saveDesign: async (name, productId, currentViewId, currentCanvasJSON, viewStateCache, thumbnailDataUrl) => {
        const user = get().user;
        if (!user) {
            return { success: false, error: 'Not authenticated' };
        }

        set({ isLoading: true, error: null });

        try {
            // 1. Merge current canvas with cached views
            const canvasData: Record<string, string> = {};

            // Add all cached views
            viewStateCache.forEach((json, viewId) => {
                canvasData[viewId] = json;
            });

            // Override/add current view
            canvasData[currentViewId] = currentCanvasJSON;

            // 2. Upload thumbnail to Storage
            let thumbnailUrl: string | null = null;

            if (thumbnailDataUrl) {
                const base64Data = thumbnailDataUrl.split(',')[1];
                const blob = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
                const fileName = `${user.id}/${Date.now()}.png`;

                const { error: uploadError } = await supabase.storage
                    .from('thumbnails')
                    .upload(fileName, blob, {
                        contentType: 'image/png',
                        upsert: false,
                    });

                if (uploadError) {
                    console.error('Thumbnail upload failed:', uploadError);
                    // Continue without thumbnail
                } else {
                    const { data: urlData } = supabase.storage
                        .from('thumbnails')
                        .getPublicUrl(fileName);
                    thumbnailUrl = urlData.publicUrl;
                }
            }

            // 3. Insert into database
            const { error: insertError } = await supabase
                .from('saved_designs')
                .insert({
                    user_id: user.id,
                    name,
                    product_id: productId,
                    canvas_data: canvasData,
                    thumbnail_url: thumbnailUrl,
                });

            if (insertError) throw insertError;

            // 4. Refresh designs list
            await get().fetchMyDesigns();

            set({ isLoading: false });
            return { success: true, error: null };

        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Failed to save design';
            console.error('Save design error:', error);
            set({ error: errorMessage, isLoading: false });
            return { success: false, error: errorMessage };
        }
    },

    // --------------------------------------------------------------------------
    // DESIGNS: Delete Design
    // --------------------------------------------------------------------------
    deleteDesign: async (id) => {
        const user = get().user;
        if (!user) return;

        set({ isLoading: true });

        try {
            const { error } = await supabase
                .from('saved_designs')
                .delete()
                .eq('id', id)
                .eq('user_id', user.id);

            if (error) throw error;

            // Optimistic update
            set(state => ({
                savedDesigns: state.savedDesigns.filter(d => d.id !== id),
                isLoading: false,
            }));

        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Failed to delete design';
            console.error('Delete design error:', error);
            set({ error: errorMessage, isLoading: false });
        }
    },

    // --------------------------------------------------------------------------
    // DESIGNS: Get Single Design
    // --------------------------------------------------------------------------
    getDesign: async (id) => {
        try {
            const { data, error } = await supabase
                .from('saved_designs')
                .select('*')
                .eq('id', id)
                .single();

            if (error) throw error;

            return data as SavedDesign;

        } catch (error: unknown) {
            console.error('Get design error:', error);
            return null;
        }
    },
}));

export default useDesignStore;
