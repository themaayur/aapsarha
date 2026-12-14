import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, Check } from 'lucide-react';
import { api, getCachedProductsSync } from '../lib/api';
import { getColorHex } from '../lib/colors';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { usePageMeta } from '../lib/usePageMeta';
import ProductCard from '../components/ProductCard';

const CATEGORIES = ['All', 'Necklace', 'Earrings', 'Chain', 'Hoops', 'Tops'];

const SORT_OPTIONS = [
  { value: '', label: 'Featured' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Name: A to Z' }
];

const PRICE_RANGES = [
  { value: '', label: 'All Prices' },
  { value: 'under-299', label: 'Under ₹299', min: 0, max: 299 },
  { value: '300-499', label: '₹300 to ₹499', min: 300, max: 499 },
  { value: '500-799', label: '₹500 to ₹799', min: 500, max: 799 },
  { value: '800-plus', label: '₹800+', min: 800, max: Infinity }
];

const FINISH_KEYWORDS = ['gold', 'silver', 'rose gold', 'brass', 'platinum', 'rhodium'];

function isFinishValue(val = '') {
  const lower = String(val).trim().toLowerCase();
  return FINISH_KEYWORDS.some((kw) => lower.includes(kw));
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';
  const isTestMode = import.meta.env.MODE === 'test';
  const cachedCatalog = !isTestMode ? getCachedProductsSync() : null;

  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [selectedFinish, setSelectedFinish] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useBodyScrollLock(drawerOpen);
  usePageMeta({
    title: category && category !== 'All' ? `${category} · Shop Aapsarha` : 'Shop All Jewelry · Aapsarha',
    description:
      'Explore Aapsarha anti-tarnish, waterproof necklaces, earrings, chains, hoops, and tops.'
  });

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

  const { availableFinishes, availableColors, availableMaterials } = useMemo(() => {
    const finishSet = new Set();
    const colorSet = new Set();
    const materialSet = new Set();
    for (const p of allProducts) {
      if (p.finish) finishSet.add(p.finish);
      for (const c of p.colors || []) {
        if (!c || c.toLowerCase() === 'default') continue;
        if (isFinishValue(c)) finishSet.add(c);
        else colorSet.add(c);
      }
      if (p.material) materialSet.add(p.material);
    }
    return {
      availableFinishes: Array.from(finishSet).sort(),
      availableColors: Array.from(colorSet).sort(),
      availableMaterials: Array.from(materialSet).sort()
    };
  }, [allProducts]);

  const products = useMemo(() => {
    let list = [...allProducts];
    if (!isTestMode) {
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
    }

    if (priceRange) {
      const range = PRICE_RANGES.find((r) => r.value === priceRange);
      if (range) {
        list = list.filter((p) => Number(p.price) >= range.min && Number(p.price) <= range.max);
      }
    }
    if (selectedFinish) {
      const targetFinish = selectedFinish.toLowerCase();
      list = list.filter(
        (p) =>
          (p.finish || '').toLowerCase() === targetFinish ||
          (p.colors || []).some((c) => c.toLowerCase() === targetFinish)
      );
    }
    if (selectedColor) {
      const targetColor = selectedColor.toLowerCase();
      list = list.filter((p) => (p.colors || []).some((c) => c.toLowerCase() === targetColor));
    }
    if (selectedMaterial) {
      const targetMat = selectedMaterial.toLowerCase();
      list = list.filter((p) => (p.material || '').toLowerCase() === targetMat);
    }

    if (!isTestMode) {
      if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
      else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
      else if (sort === 'name_asc') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return list;
  }, [isTestMode, allProducts, category, search, inStockOnly, priceRange, selectedFinish, selectedColor, selectedMaterial, sort]);

  const handleCategoryChange = (cat) => {
    setCategory(cat);
    const next = new URLSearchParams(searchParams);
    if (cat === 'All') next.delete('category');
    else next.set('category', cat);
    setSearchParams(next);
  };

  const resetAllFilters = () => {
    setSearch('');
    setSort('');
    setPriceRange('');
    setSelectedFinish('');
    setSelectedColor('');
    setSelectedMaterial('');
    setInStockOnly(false);
    handleCategoryChange('All');
  };

  const activeFilterCount =
    (category !== 'All' ? 1 : 0) +
    (sort ? 1 : 0) +
    (priceRange ? 1 : 0) +
    (selectedFinish ? 1 : 0) +
    (selectedColor ? 1 : 0) +
    (selectedMaterial ? 1 : 0) +
    (inStockOnly ? 1 : 0);

  const activeSortLabel = SORT_OPTIONS.find((s) => s.value === sort)?.label || 'Featured';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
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

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#6B6560] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pieces or SKU..."
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-xs bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
            />
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#111111] bg-white hover:bg-[#111111] hover:text-[#F8F6F0] active:scale-95 text-xs font-bold uppercase tracking-wider text-[#111111] transition-all"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filter &amp; Sort</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#C5A87E] text-[#111111] text-[10px] font-bold leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-[#6B6560] font-medium mr-1">
            {products.length} {products.length === 1 ? 'piece' : 'pieces'}:
          </span>
          {category !== 'All' && (
            <button
              type="button"
              onClick={() => handleCategoryChange('All')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span>Category: {category}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {priceRange && (
            <button
              type="button"
              onClick={() => setPriceRange('')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span>{PRICE_RANGES.find((r) => r.value === priceRange)?.label}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedFinish && (
            <button
              type="button"
              onClick={() => setSelectedFinish('')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: getColorHex(selectedFinish) }}
              />
              <span>Finish: {selectedFinish}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedColor && (
            <button
              type="button"
              onClick={() => setSelectedColor('')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: getColorHex(selectedColor) }}
              />
              <span>{selectedColor}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedMaterial && (
            <button
              type="button"
              onClick={() => setSelectedMaterial('')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span>{selectedMaterial}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {inStockOnly && (
            <button
              type="button"
              onClick={() => setInStockOnly(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span>In Stock</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {sort && (
            <button
              type="button"
              onClick={() => setSort('')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E8E3D8] text-[#111111] hover:border-[#111111]"
            >
              <span>Sort: {activeSortLabel}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={resetAllFilters}
            className="underline text-[#A68758] hover:text-[#111111] font-semibold ml-1"
          >
            Clear All
          </button>
        </div>
      )}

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
            onClick={resetAllFilters}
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

      {/* Filter & Sort Drawer: smooth slide-up on mobile, side slide-over on PC (matching CartDrawer) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden={!drawerOpen}
            onClick={() => setDrawerOpen(false)}
            className={`fixed inset-0 z-[60] flex items-end md:items-stretch md:justify-end transition-all duration-250 ease-out ${
              drawerOpen
                ? 'bg-black/45 backdrop-blur-xs opacity-100 pointer-events-auto visible'
                : 'bg-black/0 opacity-0 pointer-events-none invisible'
            }`}
          >
            <div
              role="dialog"
              aria-label="Filter and Sort"
              onClick={(e) => e.stopPropagation()}
              className={`relative z-10 w-full md:w-96 bg-[#FAF8F5] rounded-t-2xl md:rounded-t-none md:rounded-l-2xl border-t md:border-t-0 md:border-l border-[#E8E3D8] shadow-2xl max-h-[85vh] md:max-h-screen flex flex-col transition-transform duration-250 ease-out ${
                drawerOpen
                  ? 'translate-y-0 md:translate-x-0'
                  : 'translate-y-full md:translate-y-0 md:translate-x-full'
              }`}
            >
              <div className="px-5 py-4 border-b border-[#E8E3D8] flex items-center justify-between bg-white rounded-t-2xl md:rounded-tl-2xl">
              <div>
                <h2 className="font-serif-luxury text-xl text-[#111111]">Filter &amp; Sort</h2>
                <p className="text-[11px] text-[#6B6560]">
                  Showing {products.length} {products.length === 1 ? 'piece' : 'pieces'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Filter & Sort"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 text-[#111111] transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
              {/* Sort By */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                  Sort By
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value || 'default'}
                      type="button"
                      onClick={() => setSort(opt.value)}
                      className={`px-3 py-2.5 rounded-lg border text-left font-medium flex items-center justify-between transition-all ${
                        sort === opt.value
                          ? 'border-[#111111] bg-[#111111] text-[#F8F6F0]'
                          : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {sort === opt.value && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2.5 border-t border-[#E8E3D8] pt-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                  Category
                </p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      className={`px-3.5 py-1.5 rounded-full border font-semibold transition-all ${
                        category.toLowerCase() === cat.toLowerCase()
                          ? 'border-[#111111] bg-[#111111] text-[#F8F6F0]'
                          : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Price Range */}
              <div className="space-y-2.5 border-t border-[#E8E3D8] pt-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                  Price Range
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {PRICE_RANGES.map((r) => (
                    <button
                      key={r.value || 'all'}
                      type="button"
                      onClick={() => setPriceRange(r.value)}
                      className={`px-3 py-2 rounded-lg border text-left font-medium transition-all ${
                        priceRange === r.value
                          ? 'border-[#111111] bg-[#EFECE4] text-[#111111] font-bold'
                          : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Finish */}
              {availableFinishes.length > 0 && (
                <div className="space-y-2.5 border-t border-[#E8E3D8] pt-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                    Finish
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availableFinishes.map((f) => {
                      const active = selectedFinish.toLowerCase() === f.toLowerCase();
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSelectedFinish(active ? '' : f)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all ${
                            active
                              ? 'border-[#111111] bg-[#EFECE4] text-[#111111] font-bold'
                              : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: getColorHex(f) }}
                          />
                          <span>{f}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Color */}
              {availableColors.length > 0 && (
                <div className="space-y-2.5 border-t border-[#E8E3D8] pt-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                    Color
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availableColors.map((c) => {
                      const active = selectedColor.toLowerCase() === c.toLowerCase();
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setSelectedColor(active ? '' : c)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all ${
                            active
                              ? 'border-[#111111] bg-[#EFECE4] text-[#111111] font-bold'
                              : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: getColorHex(c) }}
                          />
                          <span>{c}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Material */}
              {availableMaterials.length > 0 && (
                <div className="space-y-2.5 border-t border-[#E8E3D8] pt-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                    Material
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availableMaterials.map((mat) => {
                      const active = selectedMaterial.toLowerCase() === mat.toLowerCase();
                      return (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => setSelectedMaterial(active ? '' : mat)}
                          className={`px-3 py-1.5 rounded-full border transition-all ${
                            active
                              ? 'border-[#111111] bg-[#EFECE4] text-[#111111] font-bold'
                              : 'border-[#E8E3D8] bg-white text-[#111111] hover:border-[#111111]'
                          }`}
                        >
                          {mat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Availability */}
              <div className="border-t border-[#E8E3D8] pt-5">
                <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#E8E3D8] cursor-pointer">
                  <div>
                    <p className="font-bold text-[#111111]">In Stock Only</p>
                    <p className="text-[11px] text-[#6B6560]">Hide sold-out pieces</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-4 h-4 accent-[#111111]"
                  />
                </label>
              </div>
            </div>

              <div className="p-4 border-t border-[#E8E3D8] bg-white flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-4 py-3 rounded-lg border border-[#E8E3D8] hover:border-[#111111] text-xs font-bold uppercase tracking-wider text-[#111111] transition-colors"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1 py-3 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] text-xs font-bold uppercase tracking-widest transition-colors"
                >
                  Show {products.length} {products.length === 1 ? 'Piece' : 'Pieces'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
