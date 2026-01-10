import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

// Extend globalThis type for TypeScript
declare global {
    var __supabaseClient: SupabaseClient | undefined;
}

// Create Supabase client function
const createSupabaseClient = () => {
    return createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
};

// ROBUST SINGLETON: Use globalThis to survive Next.js HMR (Hot Module Replacement)
// This prevents "Multiple GoTrueClient instances" warning
export const supabase = globalThis.__supabaseClient ?? createSupabaseClient();

// Preserve singleton in dev mode across HMR reloads
if (process.env.NODE_ENV !== 'production') {
    globalThis.__supabaseClient = supabase;
}

// Wrapper function for compatibility with existing code
export function createClient() {
    return supabase;
}
