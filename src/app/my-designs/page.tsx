'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useDesignStore } from '@/store/useDesignStore';
import {
    Loader2,
    Palette,
    Plus,
    Trash2,
    ExternalLink,
    FolderOpen,
    ArrowLeft,
} from 'lucide-react';

export default function MyDesignsPage() {
    const router = useRouter();
    const {
        user,
        savedDesigns,
        isLoading,
        isAuthLoading,
        initAuth,
        fetchMyDesigns,
        deleteDesign,
    } = useDesignStore();

    // Initialize auth and fetch designs
    useEffect(() => {
        initAuth();
    }, [initAuth]);

    useEffect(() => {
        if (user) {
            fetchMyDesigns();
        }
    }, [user, fetchMyDesigns]);

    // Show loading while checking auth
    if (isAuthLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
            </div>
        );
    }

    // Redirect if not logged in (middleware should handle this, but just in case)
    if (!user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="text-center">
                    <h2 className="text-xl font-bold text-gray-900 mb-2">Please log in</h2>
                    <p className="text-gray-500 mb-4">You need to be logged in to view your designs.</p>
                    <Link
                        href="/login"
                        className="inline-flex items-center gap-2 px-6 py-3 bg-rose-600 text-white font-medium rounded-xl hover:bg-rose-700 transition-colors"
                    >
                        Go to Login
                    </Link>
                </div>
            </div>
        );
    }

    const handleDelete = async (id: string, name: string) => {
        if (confirm(`Are you sure you want to delete "${name}"?`)) {
            await deleteDesign(id);
        }
    };

    const handleOpenDesign = (id: string) => {
        router.push(`/?designId=${id}`);
    };

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <header className="bg-white border-b border-gray-200">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link
                            href="/"
                            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                            <ArrowLeft size={20} />
                        </Link>
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-rose-500 rounded-xl flex items-center justify-center">
                                <Palette className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold text-gray-900">My Designs</h1>
                                <p className="text-sm text-gray-500">{savedDesigns.length} saved designs</p>
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/"
                        className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl transition-colors"
                    >
                        <Plus size={18} />
                        New Design
                    </Link>
                </div>
            </header>

            {/* Content */}
            <main className="max-w-7xl mx-auto px-6 py-8">
                {isLoading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
                    </div>
                ) : savedDesigns.length === 0 ? (
                    <div className="text-center py-20">
                        <FolderOpen className="w-16 h-16 text-gray-200 mx-auto mb-4" />
                        <h2 className="text-xl font-bold text-gray-700 mb-2">No designs yet</h2>
                        <p className="text-gray-500 mb-6">
                            Create your first design in the editor and save it here.
                        </p>
                        <Link
                            href="/"
                            className="inline-flex items-center gap-2 px-6 py-3 bg-rose-600 text-white font-medium rounded-xl hover:bg-rose-700 transition-colors"
                        >
                            <Plus size={18} />
                            Create Design
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {savedDesigns.map((design) => (
                            <div
                                key={design.id}
                                className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-lg transition-shadow group"
                            >
                                {/* Thumbnail */}
                                <div className="relative aspect-square bg-gray-100">
                                    {design.thumbnail_url ? (
                                        <Image
                                            src={design.thumbnail_url}
                                            alt={design.name}
                                            fill
                                            className="object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <Palette className="w-12 h-12 text-gray-300" />
                                        </div>
                                    )}

                                    {/* Hover Overlay */}
                                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                                        <button
                                            onClick={() => handleOpenDesign(design.id)}
                                            className="p-3 bg-white rounded-xl text-gray-700 hover:bg-gray-100 transition-colors"
                                            title="Open Design"
                                        >
                                            <ExternalLink size={20} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(design.id, design.name)}
                                            className="p-3 bg-red-500 rounded-xl text-white hover:bg-red-600 transition-colors"
                                            title="Delete Design"
                                        >
                                            <Trash2 size={20} />
                                        </button>
                                    </div>
                                </div>

                                {/* Info */}
                                <div className="p-4">
                                    <h3 className="font-semibold text-gray-900 truncate">{design.name}</h3>
                                    <p className="text-sm text-gray-500 mt-1">
                                        {new Date(design.created_at).toLocaleDateString('en-US', {
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                        })}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}
