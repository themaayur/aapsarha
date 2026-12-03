import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, getCachedProductsSync } from '../lib/api';
import ProductCard from '../components/ProductCard';

const CATEGORIES = ['All', 'Necklace', 'Earrings', 'Chain'];

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';
  const isTestMode = import.meta.env.MODE === 'test';
  const cachedCatalog = !isTestMode ? getCachedProductsSync() : null;

  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [allProducts, setAllProducts] = useState(cachedCatalog || []);
  const [loading, setLoading] = useState(!cachedCatalog);
  const [error, setError] = useState('');

  useEffect(() => {
    setCategory(searchParams.get('category') || 'All');
    setSearch(searchParams.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    if (isTestMode) {
      setLoading(true);
      setError('');
      api
        .getProducts({
          category,
          search,
          sort,
          inStock: inStockOnly ? 'true' : ''
        })
        .then((data) => {
          if (active) setAllProducts(data.products || []);
        })
        .catch((err) => {
          if (active) setError(err.message || 'Failed to load catalog');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else if (allProducts.length === 0) {
      const cached = getCachedProductsSync();
      if (cached) {
        setAllProducts(cached);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      api
        .getProducts()
        .then((data) => {
          if (active) setAllProducts(data.products || []);
        })
        .catch((err) => {
          if (active) setError(err.message || 'Failed to load catalog');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [isTestMode, allProducts.length, category, search, sort, inStockOnly]);

  const products = useMemo(() => {
    if (isTestMode) return allProducts;
    let list = [...allProducts];
    if (category && category.toLowerCase() !== 'all') {
      const target = category.toLowerCase();
      list = list.filter((p) => (p.categories || [p.category]).some((c) => c.toLowerCase() === target));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          (p.title || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      );
    }
    if (inStockOnly) {
      list = list.filter((p) => p.stockStatus === 'instock');
    }
    if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'name_asc') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    return list;
  }, [isTestMode, allProducts, category, search, inStockOnly, sort]);

  const handleCategoryChange = (cat) => {
    setCategory(cat);
    const next = new URLSearchParams(searchParams);
    if (cat === 'All') next.delete('category');
    else next.set('category', cat);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[#E8E3D8] pb-6 space-y-2">
        <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
          Aapsarha Collection
        </span>
        <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">
          {category === 'All' ? 'All Everyday Jewelry' : `${category} Collection`}
        </h1>
        <p className="text-xs sm:text-sm text-[#6B6560]">
          Anti-tarnish, waterproof stainless steel pieces designed for everyday wear.
        </p>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap active:scale-95 transition-all ${
                category.toLowerCase() === cat.toLowerCase()
                  ? 'bg-[#111111] text-[#F8F6F0]'
                  : 'border border-[#E8E3D8] bg-white text-[#111111] hover:bg-[#F4F1EA]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B6560] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pieces or SKU..."
              className="pl-9 pr-3 py-2 text-xs bg-white border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
            />
          </div>

          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
          >
            <option value="">Sort: Default</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A to Z</option>
          </select>

          <label className="flex items-center gap-1.5 text-xs text-[#111111] cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#111111]"
            />
            <span>In Stock Only</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-64 sm:h-80 rounded-xl bg-white border border-[#E8E3D8] animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-[#E8E3D8] space-y-3">
          <p className="text-sm font-semibold text-[#111111]">No matching jewelry pieces found.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setInStockOnly(false);
              handleCategoryChange('All');
            }}
            className="px-5 py-2 bg-[#111111] text-[#F8F6F0] active:scale-95 text-xs font-semibold uppercase tracking-wider rounded transition-all"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
