'use client';

import React from 'react';
import ProductSceneBaseline from './ProductSceneBaseline';
import ControlPanel from './ControlPanel';
import LeftPanel from './LeftPanel';
import { useStore } from '@/store/useStore';
import { ProductConfig } from '@/config/products';

interface StudioMainProps {
    product: ProductConfig;
}

export default function StudioMain({ product }: StudioMainProps) {
    const { addLayer, uploadImageToStorage } = useStore();

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // ✅ Image validation
        if (!file.type.startsWith('image/')) {
            alert('Lütfen sadece görsel dosyası yükleyin (PNG, JPG, SVG)');
            return;
        }

        try {
            console.log('🔄 Görsel Supabase Storage\'a yükleniyor...');

            // ✅ Upload to Supabase Storage
            const publicUrl = await uploadImageToStorage(file);

            if (publicUrl) {
                // ✅ AUTO-PLACEMENT: Direkt layer ekle (ghost mode yok)
                addLayer({ src: publicUrl, type: 'image' });
                console.log('✅ Katman otomatik eklendi:', publicUrl);
            } else {
                throw new Error('Upload failed - no URL returned');
            }
        } catch (error) {
            console.error('Görsel yükleme hatası:', error);
            alert('Görsel yüklenemedi. Lütfen tekrar deneyin.');
        }

        e.target.value = '';
    };

    return (
        <div className="flex items-stretch h-screen w-full bg-slate-50 overflow-hidden">
            {/* Left Control Panel */}
            <LeftPanel />

            {/* Main Canvas Area */}
            <ProductSceneBaseline
                scale={1}
                position={[0, 0, 0]}
            />

            {/* Right Control Panel */}
            <ControlPanel onUpload={handleUpload} />
        </div>
    );
}