'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Search, Shirt, Loader2 } from 'lucide-react';
import type { Product } from '@/store/useProductStore';

interface ProductSelectorProps {
    products: Product[];
    selectedProductId: string | null;
    onSelect: (product: Product) => void;
    isLoading?: boolean;
}

export function ProductSelector({
    products,
    selectedProductId,
    onSelect,
    isLoading = false,
}: ProductSelectorProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);

    const selectedProduct = products.find((p) => p.id === selectedProductId);

    // Filter products by search query
    const filteredProducts = products.filter((p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (product: Product) => {
        onSelect(product);
        setIsOpen(false);
        setSearchQuery('');
    };

    // Loading state
    if (isLoading && products.length === 0) {
        return (
            <div className="w-full flex items-center gap-3 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl">
                <Loader2 size={20} className="animate-spin text-gray-400" />
                <span className="text-sm text-gray-500">Loading products...</span>
            </div>
        );
    }

    return (
        <div ref={dropdownRef} className="relative w-full">
            {/* Trigger Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                disabled={products.length === 0}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 bg-white border rounded-xl transition-all ${isOpen
                        ? 'border-rose-500 ring-2 ring-rose-100'
                        : 'border-gray-200 hover:border-gray-300'
                    } ${products.length === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
                <div className="flex items-center gap-3">
                    {selectedProduct ? (
                        <>
                            {/* Thumbnail */}
                            <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden">
                                {selectedProduct.views[0]?.baseImage ? (
                                    <img
                                        src={selectedProduct.views[0].baseImage}
                                        alt={selectedProduct.name}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <Shirt size={20} className="text-gray-400" />
                                )}
                            </div>
                            <div className="text-left">
                                <div className="text-sm font-medium text-gray-900">
                                    {selectedProduct.name}
                                </div>
                                <div className="text-xs text-gray-500">
                                    {selectedProduct.views.length} view{selectedProduct.views.length !== 1 ? 's' : ''}
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="w-10 h-10 bg-rose-50 rounded-lg flex items-center justify-center">
                                <Shirt size={20} className="text-rose-400" />
                            </div>
                            <span className="text-sm font-medium text-rose-600">Select a product to start</span>
                        </>
                    )}
                </div>
                <ChevronDown
                    size={18}
                    className={`text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
            </button>

            {/* Dropdown Panel */}
            {isOpen && (
                <div className="absolute z-50 mt-2 w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                    {/* Search Input */}
                    <div className="p-3 border-b border-gray-100">
                        <div className="relative">
                            <Search
                                size={16}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search products..."
                                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-rose-100 focus:border-rose-500 outline-none"
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Product List */}
                    <div className="max-h-64 overflow-y-auto">
                        {filteredProducts.length === 0 ? (
                            <div className="p-6 text-center text-sm text-gray-500">
                                No products found
                            </div>
                        ) : (
                            filteredProducts.map((product) => (
                                <button
                                    key={product.id}
                                    onClick={() => handleSelect(product)}
                                    className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors ${product.id === selectedProductId ? 'bg-rose-50' : ''
                                        }`}
                                >
                                    {/* Thumbnail */}
                                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                                        {product.views[0]?.baseImage ? (
                                            <img
                                                src={product.views[0].baseImage}
                                                alt={product.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <Shirt size={20} className="text-gray-400" />
                                        )}
                                    </div>

                                    {/* Info */}
                                    <div className="flex-1 text-left">
                                        <div className="text-sm font-medium text-gray-900">
                                            {product.name}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            {product.views.length} view{product.views.length !== 1 ? 's' : ''} • {product.colors.length} color{product.colors.length !== 1 ? 's' : ''}
                                        </div>
                                    </div>

                                    {/* Checkmark */}
                                    {product.id === selectedProductId && (
                                        <Check size={18} className="text-rose-500 flex-shrink-0" />
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default ProductSelector;
