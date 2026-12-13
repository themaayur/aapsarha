import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Gem, Flower2, Heart, Minus, Plus, Bell } from 'lucide-react';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { api, assetUrl } from '../lib/api';
import { getColorHex, resolveVariantImage } from '../lib/colors';
import SmartImage from './SmartImage';

export function CategoryVisual({ category, className = 'w-14 h-14' }) {
  if (category === 'Chain') {
    return <Gem className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
  }
  if (category === 'Earrings') {
    return <Sparkles className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
  }
  return <Flower2 className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
}

export default function ProductCard({ product }) {
  const addItem = useCartStore((s) => s.addItem);
  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const wishlist = useAuthStore((s) => s.wishlist || []);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);
  const notifiedProductIds = useAuthStore((s) => s.notifiedProductIds || []);
  const markProductNotified = useAuthStore((s) => s.markProductNotified);
  const [loginHint, setLoginHint] = useState(false);
  const [notifyPrompt, setNotifyPrompt] = useState('');
  const [notifying, setNotifying] = useState(false);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const isNotified = notifiedProductIds.includes(product.id);

  const variationColors = (product.colors || []).filter((c) => c && c.toLowerCase() !== 'default');
  const activeColor = variationColors[selectedColorIdx] || product.colors?.[0] || 'Default';
  const displayImage =
    variationColors.length > 1 && selectedColorIdx > 0
      ? resolveVariantImage(product, activeColor, selectedColorIdx)
      : product.image;

  const isSaved = wishlist.some((w) => w.id === product.id);
  const inStock = product.stockStatus === 'instock';
  const maxStock = Number(product.stockQuantity) > 0 ? Number(product.stockQuantity) : 10;
  const cartItemsForProduct = items.filter((i) => i.id === product.id);
  const cartQty = cartItemsForProduct.reduce((sum, i) => sum + i.quantity, 0);
  const primaryCartColor = cartItemsForProduct[0]?.color || activeColor;

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const wasSaved = isSaved;
    toggleWishlist(product);
    if (!wasSaved && !user) {
      setLoginHint(true);
      setTimeout(() => setLoginHint(false), 4500);
    }
  };

  return (
    <article className="bg-white rounded-xl border border-[#E8E3D8] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg group relative">
      <button
        type="button"
        aria-label={isSaved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
        onClick={handleWishlistClick}
        className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white active:scale-90 border border-[#E8E3D8] flex items-center justify-center shadow-xs transition-all"
      >
        <Heart
          className={`w-4 h-4 transition-colors ${
            isSaved ? 'fill-[#111111] text-[#111111]' : 'text-[#6B6560]'
          }`}
        />
      </button>

      {loginHint && (
        <Link
          to="/account?tab=wishlist"
          className="absolute top-12 right-2.5 z-20 bg-[#111111] text-[#F8F6F0] text-[10px] font-semibold px-2.5 py-1.5 rounded-lg shadow-lg hover:bg-[#2A2825] transition-all"
        >
          Saved! Sign in to keep wishlist →
        </Link>
      )}

      <Link to={`/product/${product.slug}`} state={{ product, selectedColor: activeColor }} className="block">
        <div className="relative bg-[#F4F1EA] aspect-square flex flex-col items-center justify-center overflow-hidden">
          {displayImage ? (
            <SmartImage
              key={displayImage}
              src={assetUrl(displayImage)}
              alt={product.title}
              loading="lazy"
              decoding="async"
              width={800}
              height={800}
              className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <>
              <CategoryVisual
                category={product.category}
                className="w-14 h-14 group-hover:scale-110 transition-transform duration-300"
              />
              <span className="mt-2 text-[10px] uppercase tracking-widest text-[#6B6560] font-medium">
                {product.material}
              </span>
            </>
          )}
          <span
            className={`absolute top-2.5 left-2.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
              inStock
                ? 'bg-[#111111] text-[#F8F6F0]'
                : 'bg-white text-[#6B6560] border border-[#E8E3D8]'
            }`}
          >
            {inStock ? 'In Stock' : 'Sold Out'}
          </span>

          {variationColors.length > 1 && (
            <div
              className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1.5 bg-white/95 backdrop-blur-md px-2 py-1 rounded-full border border-[#E8E3D8]/80 shadow-sm"
              aria-label={`Color variations for ${product.title}`}
            >
              {variationColors.map((c, idx) => (
                <button
                  key={c}
                  type="button"
                  title={c}
                  aria-label={`Select ${c} variation`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSelectedColorIdx(idx);
                  }}
                  className={`w-3.5 h-3.5 rounded-full transition-all ${
                    selectedColorIdx === idx
                      ? 'ring-2 ring-[#111111]/85 ring-offset-1 ring-offset-white'
                      : 'border border-black/20 hover:scale-110'
                  }`}
                  style={{ backgroundColor: getColorHex(c) }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#C5A87E] uppercase tracking-wider">
            <span>{product.category}</span>
            <span className="text-[#6B6560] font-normal">{product.sku}</span>
          </div>
          <h3 className="font-bold text-xs sm:text-[15px] text-[#111111] line-clamp-1 tracking-tight group-hover:text-[#A68758] transition-colors">
            {product.title}
          </h3>
          {product.description && (
            <p className="hidden sm:line-clamp-2 text-xs text-[#6B6560]">{product.description}</p>
          )}
        </div>
      </Link>

      <div className="p-3 sm:p-4 pt-1 sm:pt-2 flex items-center justify-between border-t border-[#F8F6F0] gap-1.5">
        <div className="min-w-0">
          <span className="text-sm sm:text-base font-bold text-[#111111]">₹{product.price}</span>
          {product.regularPrice > product.price && (
            <span className="text-[11px] sm:text-xs text-[#6B6560] line-through ml-1">
              ₹{product.regularPrice}
            </span>
          )}
        </div>
        {inStock && cartQty > 0 ? (
          <div className="inline-flex items-center border border-[#111111] rounded-lg bg-[#111111] text-[#F8F6F0] overflow-hidden h-7 sm:h-8 shrink-0">
            <button
              type="button"
              aria-label={`Decrease quantity of ${product.title}`}
              onClick={() => updateQuantity(product.id, primaryCartColor, cartQty - 1)}
              className="w-6 sm:w-7 h-full flex items-center justify-center hover:bg-[#2A2825] active:scale-90 transition-all"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-5 sm:w-6 text-center text-[11px] sm:text-xs font-bold tabular-nums">
              {cartQty}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity of ${product.title}`}
              disabled={cartQty >= maxStock}
              onClick={() => addItem(product, 1, primaryCartColor, { openDrawer: false })}
              className="w-6 sm:w-7 h-full flex items-center justify-center hover:bg-[#2A2825] active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ) : inStock ? (
          <button
            type="button"
            onClick={() => addItem(product, 1, activeColor, { openDrawer: false })}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#E8E3D8] bg-[#F8F6F0] text-[#111111] hover:bg-[#111111] hover:text-[#F8F6F0] hover:border-[#111111] active:scale-95 text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all shrink-0"
          >
            + Add
          </button>
        ) : (
          <button
            type="button"
            disabled={notifying || isNotified}
            onClick={async () => {
              if (!user || !user.email) {
                setNotifyPrompt('login');
                setTimeout(() => setNotifyPrompt(''), 4000);
                return;
              }
              if (isNotified || notifying) return;
              setNotifying(true);
              try {
                await api.subscribeStockWaitlist(product.slug, user.email, token);
                markProductNotified(product.id);
              } catch {
                // Keep quiet on transient error
              } finally {
                setNotifying(false);
              }
            }}
            className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all shrink-0 ${
              isNotified
                ? 'border-[#C5A87E] bg-[#FAF8F5] text-[#111111] cursor-default'
                : 'border-[#E8E3D8] bg-[#F8F6F0] text-[#111111] hover:bg-[#111111] hover:text-[#F8F6F0] hover:border-[#111111] active:scale-95'
            }`}
          >
            <Bell className="w-3 h-3" />
            <span>{isNotified ? 'Notified ✓' : notifying ? '...' : 'Notify Me'}</span>
          </button>
        )}
      </div>
      {notifyPrompt === 'login' && (
        <div className="px-3 sm:px-4 pb-2.5 flex items-center justify-between gap-2 text-[11px] text-[#6B6560]">
          <span>Sign in to get restock alerts</span>
          <Link to="/account" className="font-bold text-[#111111] underline hover:text-[#A68758] shrink-0">
            Sign In →
          </Link>
        </div>
      )}
    </article>
  );
}
