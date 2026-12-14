import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Trash2, ShoppingBag, Minus, Plus, Share2, Check, User } from 'lucide-react';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { api, assetUrl } from '../lib/api';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import FreeShippingBar from './FreeShippingBar';
import { CategoryVisual } from './ProductCard';
import SmartImage from './SmartImage';

export function buildShareBagUrl(items) {
  const payload = items.map((i) => ({ id: i.id, q: i.quantity, c: i.color }));
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const base = import.meta.env.BASE_URL || '/';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${base}?bag=${encodeURIComponent(encoded)}`;
}

export default function CartDrawer() {
  const { items, isOpen, closeCart, updateQuantity, removeItem, addItem, syncCartWithCatalog, discount } = useCartStore();
  const user = useAuthStore((s) => s.user);
  const openLoginModal = useAuthStore((s) => s.openLoginModal);
  useBodyScrollLock(isOpen);
  const [upsells, setUpsells] = useState([]);
  const [catalogImages, setCatalogImages] = useState({});
  const [copied, setCopied] = useState(false);

  const { subtotal, shipping, total, freeShippingUnlocked } = computeTotals(items, discount);

  const hasItems = items.length > 0;

  useEffect(() => {
    if (!isOpen || !hasItems) return;
    let active = true;
    api
      .getProducts({ inStock: 'true', sort: 'price_asc', limit: 20 })
      .then((res) => {
        if (!active) return;
        const all = res.products || [];
        syncCartWithCatalog(all);
        const imgMap = {};
        all.forEach((p) => {
          if (p.image) imgMap[p.id] = p.image;
        });
        setCatalogImages(imgMap);

        const currentItems = useCartStore.getState().items;
        const inBagIds = new Set(currentItems.map((i) => i.id));
        const suggestions = all.filter((p) => !inBagIds.has(p.id) && p.price > 0).slice(0, 2);
        setUpsells(suggestions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, hasItems, syncCartWithCatalog]);

  const handleShareBag = async () => {
    if (items.length === 0) return;
    const url = buildShareBagUrl(items);
    try {
      await navigator.clipboard?.writeText(url);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      aria-hidden={!isOpen}
      onClick={closeCart}
      className={`fixed inset-0 z-50 flex justify-end transition-all duration-250 ease-out ${
        isOpen
          ? 'bg-black/45 backdrop-blur-xs opacity-100 pointer-events-auto visible'
          : 'bg-black/0 opacity-0 pointer-events-none invisible'
      }`}
    >
      <div
        role="dialog"
        aria-label="Shopping Bag"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md bg-[#F8F6F0] h-full flex flex-col justify-between shadow-2xl border-l border-[#E8E3D8] transition-transform duration-250 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-[#E8E3D8] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#111111]" />
            <h2 className="font-serif-luxury text-xl text-[#111111]">Your Bag</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {items.length > 0 && (
              <button
                type="button"
                aria-label="Share Bag"
                onClick={handleShareBag}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E8E3D8] bg-[#F8F6F0] hover:bg-[#EDE9DF] active:scale-95 text-[11px] font-semibold text-[#111111] transition-all"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Share'}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close Bag"
              onClick={closeCart}
              className="p-1.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 text-[#111111] transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <FreeShippingBar subtotal={subtotal} />

          {items.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-[#6B6560]">Your bag is currently empty.</p>
              <Link
                to="/shop"
                onClick={closeCart}
                className="inline-block px-6 py-2.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 text-xs font-semibold uppercase tracking-wider rounded-lg transition-all"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const imgPath = item.image || catalogImages[item.id] || '';
                return (
                  <div
                    key={`${item.id}-${item.color}`}
                    className="bg-white p-3 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-3 hover:border-[#D8D1C5] transition-colors"
                  >
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={closeCart}
                      className="flex items-center gap-3 min-w-0 flex-1 group"
                    >
                      <div className="w-14 h-14 rounded-lg bg-[#F4F1EA] overflow-hidden flex items-center justify-center shrink-0">
                        {imgPath ? (
                          <SmartImage
                            src={assetUrl(imgPath)}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            width={112}
                            height={112}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <CategoryVisual category={item.category} className="w-7 h-7" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-[#111111] group-hover:text-[#A68758] block truncate transition-colors">
                          {item.title}
                        </span>
                        <p className="text-[11px] text-[#6B6560]">
                          {item.color} · ₹{item.price}
                          {item.stockStatus === 'outofstock' && (
                            <span className="ml-1.5 text-red-600 font-semibold">· Out of Stock</span>
                          )}
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex items-center border border-[#D8D1C5] rounded-lg bg-[#F8F6F0] overflow-hidden">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.title}`}
                          onClick={() => updateQuantity(item.id, item.color, item.quantity - 1)}
                          className="w-7 h-7 flex items-center justify-center text-[#111111] hover:bg-[#E8E3D8] active:bg-[#DCD5C7] active:scale-90 transition-all"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.title}`}
                          disabled={item.stockStatus === 'outofstock' || (Number(item.stockQuantity) > 0 && item.quantity >= Number(item.stockQuantity))}
                          onClick={() => updateQuantity(item.id, item.color, item.quantity + 1)}
                          className="w-7 h-7 flex items-center justify-center text-[#111111] hover:bg-[#E8E3D8] active:bg-[#DCD5C7] active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => removeItem(item.id, item.color)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-[#6B6560] hover:text-red-600 active:scale-90 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!user && items.length > 0 && (
            <div className="bg-white p-3.5 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <User className="w-4 h-4 text-[#A68758] shrink-0" />
                <p className="text-xs text-[#6B6560]">Login to save your cart for later</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeCart();
                  openLoginModal('Sign in to save your bag and sync your wishlist across devices.');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#EFECE4] hover:bg-[#111111] hover:text-[#F8F6F0] active:scale-95 text-[11px] font-bold text-[#111111] transition-all shrink-0"
              >
                Login
              </button>
            </div>
          )}

          {items.length > 0 && upsells.length > 0 && (
            <div className="pt-3 border-t border-[#E8E3D8] space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B6560]">
                {freeShippingUnlocked ? 'Complete your look' : 'Pair to unlock free delivery'}
              </p>
              <div className="space-y-2">
                {upsells.map((u) => (
                  <div
                    key={u.id}
                    className="bg-white p-2.5 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-2.5 hover:border-[#D8D1C5] transition-colors"
                  >
                    <Link
                      to={`/product/${u.slug}`}
                      onClick={closeCart}
                      className="flex items-center gap-2.5 min-w-0 flex-1 group"
                    >
                      {u.image && (
                        <SmartImage
                          src={assetUrl(u.image)}
                          alt={u.title}
                          loading="lazy"
                          decoding="async"
                          width={88}
                          height={88}
                          wrapperClassName="w-11 h-11 rounded-lg shrink-0"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111111] group-hover:text-[#A68758] truncate transition-colors">
                          {u.title}
                        </p>
                        <p className="text-[11px] text-[#6B6560]">₹{u.price}</p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => addItem(u, 1)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8E3D8] bg-[#F8F6F0] hover:bg-[#111111] hover:text-[#F8F6F0] active:scale-95 text-[11px] font-bold text-[#111111] transition-all shrink-0"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 bg-white border-t border-[#E8E3D8] space-y-3">
            <div className="space-y-1 text-xs text-[#6B6560]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold text-[#111111]">₹{subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-semibold text-[#111111]">
                  {shipping === 0 ? 'FREE' : `₹${shipping}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#111111] pt-2 border-t border-[#E8E3D8]">
                <span>Total</span>
                <span>₹{total}</span>
              </div>
            </div>

            <Link
              to="/checkout"
              onClick={closeCart}
              className="block w-full text-center py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-[0.99] rounded-lg text-xs font-bold uppercase tracking-widest transition-all"
            >
              Proceed to Checkout →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
