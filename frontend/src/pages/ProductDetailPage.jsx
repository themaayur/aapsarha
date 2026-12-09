import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { Minus, Plus, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, assetUrl, getCachedProductsSync } from '../lib/api';
import { getColorHex, resolveVariantImage } from '../lib/colors';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import ProductCard, { CategoryVisual } from '../components/ProductCard';
import SmartImage from '../components/SmartImage';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const previewProduct = location.state?.product && location.state.product.slug === slug ? location.state.product : null;

  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const wishlist = useAuthStore((s) => s.wishlist || []);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);

  const initialSelectedColor = location.state?.selectedColor || previewProduct?.colors?.[0] || '';
  const [product, setProduct] = useState(previewProduct);
  const [related, setRelated] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(true);
  const [selectedColor, setSelectedColor] = useState(initialSelectedColor);
  const [activeImage, setActiveImage] = useState(() => {
    if (!previewProduct) return '';
    const idx = (previewProduct.colors || []).indexOf(initialSelectedColor);
    return resolveVariantImage(previewProduct, initialSelectedColor, idx >= 0 ? idx : 0);
  });
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(!previewProduct);
  const [error, setError] = useState('');
  const [wishlistPrompt, setWishlistPrompt] = useState(false);
  const touchStartRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let active = true;
    const initial = location.state?.product && location.state.product.slug === slug ? location.state.product : null;
    if (initial) {
      const nextColor = location.state?.selectedColor || initial.colors?.[0] || 'Default';
      const colorIdx = (initial.colors || []).indexOf(nextColor);
      setProduct(initial);
      setSelectedColor(nextColor);
      setActiveImage(resolveVariantImage(initial, nextColor, colorIdx >= 0 ? colorIdx : 0));
      setLoading(false);
      const cached = getCachedProductsSync();
      if (cached) {
        const seeded = cached.filter((p) => p.id !== initial.id && p.category === initial.category).slice(0, 4);
        setRelated(seeded);
      } else {
        setRelated([]);
      }
    } else {
      setProduct(null);
      setRelated([]);
      setLoading(true);
    }
    setRelatedLoading(true);
    setError('');
    setQuantity(1);
    setWishlistPrompt(false);

    api
      .getProductBySlug(slug)
      .then((data) => {
        if (!active) return;
        if (!data?.product) {
          setError('Product not found');
          return;
        }
        setProduct(data.product);
        setRelated(data.related || []);
        setSelectedColor((prev) => prev || data.product.colors?.[0] || 'Default');
        setActiveImage((prev) => prev || data.product.image || data.product.gallery?.[0] || '');
      })
      .catch((err) => {
        if (active && !initial) setError(err.message || 'Product not found');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRelatedLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [slug, location.state]);

  if (loading && !product) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16 space-y-6">
        <div className="h-4 w-48 bg-[#EAE4D7] rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-square rounded-2xl bg-gradient-to-r from-[#EFEAE0] via-[#F8F6F0] to-[#EFEAE0] border border-[#E8E3D8] animate-pulse" />
            <div className="grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="aspect-square rounded-xl bg-[#EAE4D7] animate-pulse" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 space-y-5">
            <div className="h-4 w-32 bg-[#EAE4D7] rounded animate-pulse" />
            <div className="h-9 w-3/4 bg-[#EAE4D7] rounded animate-pulse" />
            <div className="h-7 w-28 bg-[#EAE4D7] rounded animate-pulse" />
            <div className="h-24 w-full bg-[#EFEAE0] rounded-xl animate-pulse" />
            <div className="h-12 w-full bg-[#EAE4D7] rounded-lg animate-pulse" />
            <div className="h-12 w-full bg-[#E5D7C0] rounded-lg animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif-luxury text-3xl">Piece Not Found</h1>
        <p className="text-sm text-[#6B6560]">{error || 'This item is no longer available.'}</p>
        <Link
          to="/shop"
          className="inline-block px-6 py-3 bg-[#111111] text-[#F8F6F0] text-xs font-bold uppercase tracking-wider rounded"
        >
          Back to Catalog
        </Link>
      </div>
    );
  }

  const inStock = product.stockStatus === 'instock';
  const maxStock = Number(product.stockQuantity) > 0 ? Number(product.stockQuantity) : 10;

  const handleBuyNow = () => {
    useCartStore.getState().closeCart();
    navigate('/checkout', {
      state: {
        buyNowItem: {
          id: product.id,
          slug: product.slug,
          title: product.title,
          sku: product.sku,
          price: product.price,
          image: product.image,
          category: product.category,
          color: selectedColor || product.colors?.[0] || 'Default',
          quantity
        }
      }
    });
  };

  const galleryImages = Array.from(
    new Set((product.image ? [product.image] : []).concat(product.gallery || []))
  );
  const activeImgIdx = Math.max(0, galleryImages.indexOf(activeImage));
  const showPrevImage = () => {
    if (galleryImages.length <= 1) return;
    const prevIdx = (activeImgIdx - 1 + galleryImages.length) % galleryImages.length;
    setActiveImage(galleryImages[prevIdx]);
  };
  const showNextImage = () => {
    if (galleryImages.length <= 1) return;
    const nextIdx = (activeImgIdx + 1) % galleryImages.length;
    setActiveImage(galleryImages[nextIdx]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-12 space-y-12">
      <div className="text-xs text-[#6B6560] flex items-center gap-2">
        <Link to="/" className="hover:underline">Home</Link>
        <span>/</span>
        <Link to={`/shop?category=${encodeURIComponent(product.category)}`} className="hover:underline">
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-[#111111] font-medium truncate">{product.title}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        <div className="lg:col-span-7 space-y-4">
          <div
            onTouchStart={(e) => {
              const t = e.changedTouches?.[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              if (galleryImages.length <= 1) return;
              const t = e.changedTouches?.[0];
              if (!t) return;
              const dx = t.clientX - touchStartRef.current.x;
              const dy = t.clientY - touchStartRef.current.y;
              if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) showNextImage();
                else showPrevImage();
              }
            }}
            className="relative bg-gradient-to-b from-[#FAF8F5] to-[#F1EDE4] rounded-2xl border border-[#E8E3D8] aspect-square flex flex-col items-center justify-center overflow-hidden touch-pan-y select-none"
          >
            {activeImage ? (
              <SmartImage
                key={activeImage}
                src={assetUrl(activeImage)}
                alt={product.title}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                width={800}
                height={800}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <CategoryVisual category={product.category} className="w-32 h-32" />
                <p className="mt-4 text-xs uppercase tracking-widest text-[#6B6560]">
                  {product.title}
                </p>
              </>
            )}

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous product image"
                  onClick={showPrevImage}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/85 hover:bg-white active:scale-90 text-[#111111] border border-[#E8E3D8] shadow-md flex items-center justify-center transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next product image"
                  onClick={showNextImage}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/85 hover:bg-white active:scale-90 text-[#111111] border border-[#E8E3D8] shadow-md flex items-center justify-center transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-white/85 backdrop-blur-xs px-2.5 py-1 rounded-full border border-[#E8E3D8] shadow-xs">
                  {galleryImages.map((imgUrl, idx) => (
                    <button
                      key={imgUrl}
                      type="button"
                      aria-label={`View image ${idx + 1}`}
                      onClick={() => setActiveImage(imgUrl)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === activeImgIdx ? 'w-4 bg-[#111111]' : 'w-1.5 bg-[#111111]/30'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={imgUrl}
                  type="button"
                  onClick={() => setActiveImage(imgUrl)}
                  className={`bg-white rounded-xl overflow-hidden aspect-square border-2 active:scale-95 transition-all ${
                    activeImage === imgUrl
                      ? 'border-[#111111] opacity-100'
                      : 'border-[#E8E3D8] opacity-70 hover:opacity-100'
                  }`}
                >
                  <SmartImage
                    src={assetUrl(imgUrl)}
                    alt={`${product.title} view ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    width={200}
                    height={200}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2 border-b border-[#E8E3D8] pb-5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C5A87E] font-bold uppercase tracking-wider">{product.category}</span>
              <span className="text-[#6B6560]">SKU: {product.sku}</span>
            </div>
            <h1 className="font-serif-luxury text-2xl sm:text-3xl text-[#111111] tracking-tight">
              {product.title}
            </h1>
            <div className="flex items-baseline gap-3 pt-2">
              <span className="text-3xl font-bold text-[#111111]">₹{product.price}</span>
              {product.regularPrice > product.price && (
                <>
                  <span className="text-base text-[#6B6560] line-through">₹{product.regularPrice}</span>
                  <span className="text-xs font-bold text-[#A68758] px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E8E3D8]">
                    Save ₹{product.regularPrice - product.price}
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-[#6B6560]">
              Inclusive of all taxes · {inStock ? `In Stock (${product.stockQuantity} left)` : 'Currently Out of Stock'}
            </p>
          </div>

          {product.colors && product.colors.length > 0 && (
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                Color: <span className="font-normal text-[#6B6560]">{selectedColor}</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color, idx) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      setSelectedColor(color);
                      const matchedImg = resolveVariantImage(product, color, idx);
                      if (matchedImg) setActiveImage(matchedImg);
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold active:scale-95 transition-all ${
                      selectedColor === color
                        ? 'border-2 border-[#111111] bg-[#EFECE4] text-[#111111]'
                        : 'border border-[#E8E3D8] bg-white text-[#6B6560] hover:bg-[#F8F6F0] hover:border-[#111111]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: getColorHex(color) }}
                    />
                    <span>{color}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 pt-1">
            <div className="flex gap-3">
              <div className="inline-flex items-center border border-[#D8D1C5] rounded-lg bg-white overflow-hidden h-12">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-full flex items-center justify-center text-[#111111] hover:bg-[#F4F1EA] active:bg-[#E8E3D8] active:scale-90 transition-all"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-semibold text-[#111111] tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={!inStock || quantity >= maxStock}
                  onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                  className="w-10 h-full flex items-center justify-center text-[#111111] hover:bg-[#F4F1EA] active:bg-[#E8E3D8] active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={() => addItem(product, quantity, selectedColor)}
                className="flex-1 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-[0.98] transition-all py-3.5 px-6 rounded-lg text-xs font-bold uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {inStock ? 'Add to Bag ✦' : 'Out of Stock'}
              </button>

              <button
                type="button"
                aria-label="Save to Wishlist"
                onClick={() => {
                  const wasSaved = wishlist.some((w) => w.id === product.id);
                  toggleWishlist(product);
                  if (!wasSaved && !user) {
                    setWishlistPrompt(true);
                  }
                }}
                className="w-12 h-12 rounded-lg border border-[#D8D1C5] bg-white hover:bg-[#F4F1EA] active:scale-95 flex items-center justify-center transition-all shrink-0"
              >
                <Heart
                  className={`w-5 h-5 ${
                    wishlist.some((w) => w.id === product.id)
                      ? 'fill-[#111111] text-[#111111]'
                      : 'text-[#111111]'
                  }`}
                />
              </button>
            </div>

            {wishlistPrompt && !user && (
              <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E8E3D8] flex items-center justify-between gap-2 text-xs">
                <span className="text-[#6B6560]">Saved! Sign in to keep your wishlist across devices.</span>
                <Link to="/account?tab=wishlist" className="font-bold text-[#111111] underline hover:text-[#A68758] shrink-0">
                  Sign In →
                </Link>
              </div>
            )}

            <button
              type="button"
              disabled={!inStock}
              onClick={handleBuyNow}
              className="w-full bg-[#C5A87E] hover:bg-[#B5986E] active:scale-[0.99] text-[#111111] transition-all py-3.5 px-6 rounded-lg text-xs font-bold uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Buy It Now (Express Checkout)
            </button>
          </div>

          <p className="text-xs text-[#6B6560] border-t border-[#E8E3D8] pt-4">
            Anti-tarnish · Waterproof · {product.material} · Processed in 1–3 business days
          </p>

          <div className="border-t border-[#E8E3D8] pt-4 space-y-3 text-xs text-[#6B6560]">
            {product.description && (
              <details open className="border-b border-[#E8E3D8] pb-3">
                <summary className="font-bold text-[#111111] uppercase tracking-wider cursor-pointer">
                  Product Description
                </summary>
                <p className="pt-2 leading-relaxed">{product.description}</p>
              </details>
            )}
            <details className="border-b border-[#E8E3D8] pb-3">
              <summary className="font-bold text-[#111111] uppercase tracking-wider cursor-pointer">
                Shipping & Returns
              </summary>
              <p className="pt-2 leading-relaxed">
                ₹89 flat delivery across India (free on ₹649+). Processed within 1–3 business days; estimated delivery 3–7 business days. 48-hour damaged-on-arrival replacement with unboxing video.
              </p>
            </details>
          </div>
        </div>
      </div>

      {(related.length > 0 || relatedLoading) && (
        <section className="border-t border-[#E8E3D8] pt-12 space-y-6">
          <div>
            <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-widest">
              Complete Your Stack
            </span>
            <h2 className="font-serif-luxury text-2xl text-[#111111]">Pair With These Pieces</h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {related.length > 0
              ? related.map((p) => <ProductCard key={p.id} product={p} />)
              : [1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-64 sm:h-80 rounded-xl bg-white border border-[#E8E3D8] animate-pulse"
                  />
                ))}
          </div>
        </section>
      )}

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F8F6F0]/95 backdrop-blur-md border-t border-[#E8E3D8] px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
        <div>
          <p className="text-[11px] text-[#6B6560] truncate max-w-[140px]">{product.title}</p>
          <p className="text-base font-bold text-[#111111]">₹{product.price * quantity}</p>
        </div>
        <button
          type="button"
          disabled={!inStock}
          onClick={() => addItem(product, quantity, selectedColor)}
          className="flex-1 max-w-[200px] bg-[#111111] text-[#F8F6F0] active:scale-95 py-3 px-4 rounded text-xs font-bold uppercase tracking-widest transition-all disabled:opacity-40"
        >
          {inStock ? 'Add to Bag' : 'Out of Stock'}
        </button>
      </div>
    </div>
  );
}
