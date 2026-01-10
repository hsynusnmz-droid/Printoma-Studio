'use client';

import { useStore } from '@/store/useStore';
import { Package } from 'lucide-react';

export default function ProductSelector() {
    const products = useStore((s) => s.products);
    const currentProduct = useStore((s) => s.currentProduct);
    const setCurrentProduct = useStore((s) => s.setCurrentProduct);

    if (products.length === 0) {
        return null;
    }

    return (
        <div className="p-4 border-b border-slate-200 bg-white">
            <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <Package className="w-4 h-4" />
                Ürün Seç
            </h3>
            <div className="grid grid-cols-2 gap-2">
                {products.map((product) => {
                    const isSelected = currentProduct?.id === product.id;
                    return (
                        <button
                            key={product.id}
                            onClick={() => setCurrentProduct(product.id)}
                            className={`
                                p-3 rounded-lg border-2 transition-all text-left
                                ${isSelected
                                    ? 'border-indigo-600 bg-indigo-50 shadow-md'
                                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'
                                }
                            `}
                        >
                            <div className="font-medium text-sm text-slate-800">
                                {product.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                                {product.category}
                            </div>
                            {product.price && (
                                <div className="text-xs font-semibold text-indigo-600 mt-1">
                                    ₺{product.price}
                                </div>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
