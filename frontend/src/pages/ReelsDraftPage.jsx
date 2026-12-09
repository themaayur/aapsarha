import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Heart,
  Share2,
  ChevronUp,
  ChevronDown,
  X,
  ShoppingBag,
  Sparkles,
  Check,
  ArrowUp
} from 'lucide-react';
import { api, assetUrl, getCachedProductsSync } from '../lib/api';
import { getColorHex, resolveVariantImage } from '../lib/colors';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import SmartImage from '../components/SmartImage';
import FreeShippingBar from '../components/FreeShippingBar';

const REEL_DEFINITIONS = [
  {
    id: 'r1',
    vibe: 'Daily Office',
    title: '5-Second Office Stack',
    caption: 'Pair waterproof 18K PVD Twisted Gold Hoops with the Bloom Charm Necklace for Monday-to-Friday polish.',
    duration: '0:18',
    likes: 1240,
    slugs: ['bloom-charm-necklace', 'twisted-gold-hoops']
  },
  {
    id: 'r2',
    vibe: 'Waterproof Test',
    title: 'Shower & Sweat Test',
    caption: '316L stainless steel with anti-tarnish PVD finish — wear the Pearl Drop Necklace all day without dulling.',
    duration: '0:24',
    likes: 2890,
    slugs: ['pearl-drop-necklace', 'twisted-gold-hoops']
  },
  {
    id: 'r3',
    vibe: 'Gifting',
    title: 'Under ₹500 Gift Picks',
    caption: 'Thoughtful keepsakes that look timeless — Victorian Bloom Locket in Yellow, Pink, or Ivory White.',
    duration: '0:15',
    likes: 980,
    slugs: ['victorian-bloom-locket', 'bloom-charm-necklace']
  },
  {
    id: 'r4',
    vibe: 'Layering',
    title: 'Festive Pearl & Gold Pairing',
    caption: 'From Pune pop-up favorites: layering Pearl Drop + Bloom Charm for effortless evening shine.',
    duration: '0:21',
    likes: 1650,
    slugs: ['pearl-drop-necklace', 'bloom-charm-necklace', 'twisted-gold-hoops']
  }
];

const VIBES = ['All Reels', 'Daily Office', 'Waterproof Test', 'Layering', 'Gifting'];

export default function ReelsDraftPage() {
  const navigate = useNavigate();
  const cached = getCachedProductsSync();
  const [catalog, setCatalog] = useState(cached || []);
  const [activeVibe, setActiveVibe] = useState('All Reels');
  const [modalOpen, setModalOpen] = useState(false);
  const [activeReelIdx, setActiveReelIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [isHoveringShopPanel, setIsHoveringShopPanel] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const [likedReels, setLikedReels] = useState({});
  const [selectedColors, setSelectedColors] = useState({});
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState('');

  const reelScrollRef = useRef(null);
  const hintTimersRef = useRef([]);
  const hasShownHintRef = useRef(false);

  const items = useCartStore((s) => s.items);
  const discount = useCartStore((s) => s.discount);
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const { subtotal, itemCount } = computeTotals(items, discount);

  const wishlist = useAuthStore((s) => s.wishlist || []);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);

  useBodyScrollLock(modalOpen);

  useEffect(() => {
    if (catalog.length > 0) return;
    api
      .getProducts()
      .then((res) => setCatalog(res.products || []))
      .catch(() => {});
  }, [catalog.length]);

  const reels = useMemo(() => {
    const bySlug = new Map(catalog.map((p) => [p.slug, p]));
    return REEL_DEFINITIONS.map((def) => {
      const tagged = def.slugs.map((s) => bySlug.get(s)).filter(Boolean);
      const fallback = tagged.length > 0 ? tagged : catalog.slice(0, 2);
      return {
        ...def,
        products: fallback,
        cover: fallback[0]?.image || ''
      };
    });
  }, [catalog]);

  const visibleReels = useMemo(
    () => (activeVibe === 'All Reels' ? reels : reels.filter((r) => r.vibe === activeVibe)),
    [activeVibe, reels]
  );

  const activeReel = modalOpen ? reels[activeReelIdx] : null;
  const effectivePaused = isPaused || mobileSheetOpen || isHoveringShopPanel;

  const safeScrollTo = (el, top, behavior = 'smooth') => {
    if (!el) return;
    if (typeof el.scrollTo === 'function') el.scrollTo({ top, behavior });
    else el.scrollTop = top;
  };

  const scrollToReelIndex = useCallback((idx, behavior = 'smooth') => {
    const el = reelScrollRef.current;
    if (!el) return;
    const h = el.clientHeight || 1;
    safeScrollTo(el, idx * h, behavior);
  }, []);

  const clearHintTimers = useCallback(() => {
    hintTimersRef.current.forEach((t) => clearTimeout(t));
    hintTimersRef.current = [];
  }, []);

  const openReelAt = (idx) => {
    setActiveReelIdx(idx);
    setModalOpen(true);
    setIsPaused(false);
    setMobileSheetOpen(false);
    setProgress(0);

    requestAnimationFrame(() => {
      scrollToReelIndex(idx, 'instant');

      if (!hasShownHintRef.current && reels.length > 1) {
        hasShownHintRef.current = true;
        setShowScrollHint(true);
        clearHintTimers();
        const t1 = setTimeout(() => {
          const el = reelScrollRef.current;
          if (!el) return;
          const h = el.clientHeight || 500;
          const baseTop = idx * h;
          const nudgeOffset = idx < reels.length - 1 ? h * 0.3 : -h * 0.3;
          safeScrollTo(el, baseTop + nudgeOffset, 'smooth');

          const t2 = setTimeout(() => {
            safeScrollTo(el, baseTop, 'smooth');
          }, 500);
          const t3 = setTimeout(() => {
            setShowScrollHint(false);
          }, 2200);
          hintTimersRef.current.push(t2, t3);
        }, 350);
        hintTimersRef.current.push(t1);
      }
    });
  };

  const closeModal = useCallback(() => {
    clearHintTimers();
    setShowScrollHint(false);
    setModalOpen(false);
    setMobileSheetOpen(false);
  }, [clearHintTimers]);

  useEffect(() => () => clearHintTimers(), [clearHintTimers]);

  // Auto-advance progress (strictly paused when Shop Tagged Pieces sheet or shop panel is active)
  useEffect(() => {
    if (!modalOpen || effectivePaused) return;
    const id = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          const next = (activeReelIdx + 1) % reels.length;
          setActiveReelIdx(next);
          scrollToReelIndex(next, 'smooth');
          return 0;
        }
        return prev + 2;
      });
    }, 140);
    return () => clearInterval(id);
  }, [modalOpen, effectivePaused, activeReelIdx, reels.length, scrollToReelIndex]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeModal();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        const next = Math.min(reels.length - 1, activeReelIdx + 1);
        setActiveReelIdx(next);
        setProgress(0);
        scrollToReelIndex(next, 'smooth');
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        const prev = Math.max(0, activeReelIdx - 1);
        setActiveReelIdx(prev);
        setProgress(0);
        scrollToReelIndex(prev, 'smooth');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, activeReelIdx, reels.length, scrollToReelIndex, closeModal]);

  const handleReelScroll = () => {
    const el = reelScrollRef.current;
    if (!el || showScrollHint) return;
    const h = el.clientHeight;
    if (!h) return;
    const nextIdx = Math.max(0, Math.min(reels.length - 1, Math.round(el.scrollTop / h)));
    if (nextIdx !== activeReelIdx) {
      setActiveReelIdx(nextIdx);
      setProgress(0);
    }
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const handleShareReel = async (reel) => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
    } catch {
      // Ignore clipboard restriction
    }
    showToast(`Copied link for "${reel.title}"`);
  };

  const handleBuyNow = (product, color) => {
    closeModal();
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
          color: color || product.colors?.[0] || '18K Yellow Gold',
          quantity: 1
        }
      }
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[#E8E3D8] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5" />
            Standalone Preview · Watch &amp; Shop
          </span>
          <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">
            Shop on Reels
          </h1>
          <p className="text-xs sm:text-sm text-[#6B6560] max-w-xl">
            See real-world shine, waterproof durability, and everyday layering — tap any reel to shop tagged pieces directly.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {VIBES.map((vibe) => (
            <button
              key={vibe}
              type="button"
              onClick={() => setActiveVibe(vibe)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap active:scale-95 transition-all ${
                activeVibe === vibe
                  ? 'bg-[#111111] text-[#F8F6F0]'
                  : 'border border-[#E8E3D8] bg-white text-[#111111] hover:bg-[#F4F1EA]'
              }`}
            >
              {vibe}
            </button>
          ))}
        </div>
      </div>

      {/* Uncluttered 9:16 Reels Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
        {visibleReels.map((reel) => {
          const minPrice = reel.products.length
            ? Math.min(...reel.products.map((p) => Number(p.price) || 499))
            : 499;
          const realIdx = reels.findIndex((r) => r.id === reel.id);
          return (
            <article
              key={reel.id}
              onClick={() => openReelAt(realIdx)}
              className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#111111] border border-[#E8E3D8] shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer"
            >
              {reel.cover ? (
                <SmartImage
                  src={assetUrl(reel.cover)}
                  alt={reel.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-90"
                />
              ) : (
                <div className="w-full h-full bg-[#1C1B19]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/25 pointer-events-none" />

              <div className="absolute top-2.5 inset-x-2.5 sm:top-3 sm:inset-x-3 flex items-center justify-between text-[9px] sm:text-[10px] font-bold text-white">
                <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs border border-white/15 uppercase tracking-wider truncate max-w-[70%]">
                  {reel.vibe}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs shrink-0">
                  {reel.duration}
                </span>
              </div>

              <div className="absolute inset-0 flex items-center justify-center">
                <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/90 group-hover:bg-[#C5A87E] text-[#111111] flex items-center justify-center shadow-lg transition-all group-hover:scale-110">
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
                </span>
              </div>

              <div className="absolute bottom-3 inset-x-3 space-y-1">
                <h2 className="font-serif-luxury text-sm sm:text-lg text-white leading-snug line-clamp-1">
                  {reel.title}
                </h2>
                <p className="text-[10px] sm:text-xs text-white/85 font-medium">
                  From ₹{minPrice} · {reel.products.length}{' '}
                  {reel.products.length === 1 ? 'piece' : 'pieces'}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Full-Screen Vertical-Scrollable Shoppable Reel Modal */}
      {activeReel &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeReel.title}
            onClick={closeModal}
            className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full h-full sm:h-[88vh] sm:max-w-5xl bg-[#111111] sm:rounded-3xl overflow-hidden shadow-2xl border border-white/10 grid grid-cols-1 lg:grid-cols-12"
            >
              <button
                type="button"
                aria-label="Close Reel Player"
                onClick={closeModal}
                className="absolute top-4 right-4 z-50 p-2 rounded-lg bg-black/60 hover:bg-black text-white border border-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Left: Vertical Snap-Scrollable Reels Container */}
              <div className="lg:col-span-6 relative bg-[#0A0A0A] h-full overflow-hidden">
                {/* Top Story Progress Bars */}
                <div className="absolute top-3 inset-x-4 z-30 flex gap-1.5 pointer-events-none">
                  {reels.map((r, idx) => (
                    <div key={r.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
                      <div
                        className="h-full bg-white transition-all duration-100"
                        style={{
                          width:
                            idx < activeReelIdx
                              ? '100%'
                              : idx === activeReelIdx
                                ? `${progress}%`
                                : '0%'
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Top Creator Pill + Mute */}
                <div className="absolute top-7 inset-x-4 z-30 flex items-center justify-between pr-12 lg:pr-0 pointer-events-none">
                  <div className="flex items-center gap-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full text-white text-xs border border-white/10 pointer-events-auto">
                    <span className="w-5 h-5 rounded-full bg-[#C5A87E] text-[#111111] font-bold flex items-center justify-center text-[10px]">
                      A
                    </span>
                    <span className="font-semibold">@aapsarha</span>
                    <span className="text-[10px] text-[#C5A87E] uppercase tracking-wider">
                      · {activeReel.vibe}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Unmute reel' : 'Mute reel'}
                    className="p-2 rounded-full bg-black/50 text-white border border-white/15 hover:bg-black/75 pointer-events-auto"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                {/* First-Time Scroll-Up Hint Pill */}
                {showScrollHint && (
                  <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-white/95 text-[#111111] text-xs font-bold shadow-xl flex items-center gap-2 animate-bounce pointer-events-none whitespace-nowrap">
                    <ArrowUp className="w-3.5 h-3.5 text-[#A68758]" />
                    <span>Scroll up to explore more reels</span>
                  </div>
                )}

                {/* Vertical Up/Down Arrows (Desktop convenience) */}
                <div className="hidden sm:flex flex-col gap-2 absolute left-3 top-1/2 -translate-y-1/2 z-30">
                  <button
                    type="button"
                    aria-label="Previous Reel"
                    disabled={activeReelIdx === 0}
                    onClick={() => {
                      const prev = Math.max(0, activeReelIdx - 1);
                      setActiveReelIdx(prev);
                      setProgress(0);
                      scrollToReelIndex(prev, 'smooth');
                    }}
                    className="w-9 h-9 rounded-full bg-black/50 hover:bg-black disabled:opacity-30 text-white flex items-center justify-center border border-white/15"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next Reel"
                    disabled={activeReelIdx === reels.length - 1}
                    onClick={() => {
                      const next = Math.min(reels.length - 1, activeReelIdx + 1);
                      setActiveReelIdx(next);
                      setProgress(0);
                      scrollToReelIndex(next, 'smooth');
                    }}
                    className="w-9 h-9 rounded-full bg-black/50 hover:bg-black disabled:opacity-30 text-white flex items-center justify-center border border-white/15"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>

                {/* Vertical Snap-Scrolling Reel Feed */}
                <div
                  ref={reelScrollRef}
                  data-testid="vertical-reel-scroller"
                  onScroll={handleReelScroll}
                  className="h-full w-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
                >
                  {reels.map((reel, idx) => (
                    <div
                      key={reel.id}
                      className="relative h-full w-full shrink-0 snap-start snap-always flex items-center justify-center overflow-hidden select-none"
                    >
                      {reel.cover && (
                        <img
                          src={assetUrl(reel.cover)}
                          alt={reel.title}
                          className={`w-full h-full object-cover transition-transform duration-700 ${
                            idx === activeReelIdx && !effectivePaused ? 'scale-105' : 'scale-100'
                          }`}
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/40 pointer-events-none" />

                      <button
                        type="button"
                        aria-label={isPaused ? 'Play Reel' : 'Pause Reel'}
                        onClick={() => setIsPaused((p) => !p)}
                        className="absolute inset-0 z-10 flex items-center justify-center cursor-pointer"
                      >
                        {isPaused && idx === activeReelIdx && (
                          <span className="w-14 h-14 rounded-full bg-black/60 text-white flex items-center justify-center border border-white/25 backdrop-blur-xs">
                            <Pause className="w-6 h-6" />
                          </span>
                        )}
                      </button>

                      <div className="absolute right-3 bottom-28 lg:bottom-8 z-30 flex flex-col items-center gap-3 text-white text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setLikedReels((prev) => ({ ...prev, [reel.id]: !prev[reel.id] }))
                          }
                          className="flex flex-col items-center gap-1"
                        >
                          <span
                            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-transform active:scale-90 ${
                              likedReels[reel.id]
                                ? 'bg-white text-[#111111] border-white'
                                : 'bg-black/50 text-white border-white/20'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${likedReels[reel.id] ? 'fill-[#111111]' : ''}`}
                            />
                          </span>
                          <span>
                            {(reel.likes + (likedReels[reel.id] ? 1 : 0)).toLocaleString()}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareReel(reel)}
                          className="flex flex-col items-center gap-1"
                        >
                          <span className="w-10 h-10 rounded-full bg-black/50 border border-white/20 flex items-center justify-center transition-transform active:scale-90">
                            <Share2 className="w-4 h-4" />
                          </span>
                          <span>Share</span>
                        </button>
                      </div>

                      <div className="absolute bottom-4 inset-x-4 z-30 space-y-3 pr-14 lg:pr-12">
                        <div>
                          <h2 className="font-serif-luxury text-xl text-white">{reel.title}</h2>
                          <p className="text-xs text-white/80 line-clamp-2 mt-0.5">{reel.caption}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMobileSheetOpen(true)}
                          className="lg:hidden w-full py-2.5 px-4 rounded-xl bg-[#F8F6F0] text-[#111111] text-xs font-bold uppercase tracking-wider flex items-center justify-between shadow-lg"
                        >
                          <span>Shop Tagged Pieces</span>
                          <span className="text-[#A68758]">
                            {reel.products.length}{' '}
                            {reel.products.length === 1 ? 'Item' : 'Items'} ↑
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right (Desktop) / Slide-Up Sheet (Mobile): Tagged Pieces + Real Cart Store */}
              <div
                onMouseEnter={() => setIsHoveringShopPanel(true)}
                onMouseLeave={() => setIsHoveringShopPanel(false)}
                className={`lg:col-span-6 bg-[#FAF8F5] flex flex-col justify-between h-full absolute lg:static inset-x-0 bottom-0 z-40 max-h-[80vh] lg:max-h-full rounded-t-2xl lg:rounded-none transition-transform duration-250 ease-out ${
                  mobileSheetOpen ? 'translate-y-0' : 'translate-y-full lg:translate-y-0'
                }`}
              >
                <div className="p-5 border-b border-[#E8E3D8] bg-white flex items-center justify-between rounded-t-2xl lg:rounded-none">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#C5A87E]">
                      Shop This Look
                    </p>
                    <h3 className="font-serif-luxury text-xl text-[#111111]">
                      Featured in This Reel
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="lg:hidden px-3 py-1.5 rounded-lg border border-[#E8E3D8] text-xs font-semibold text-[#111111]"
                  >
                    Done
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {activeReel.products.map((product) => {
                    const chosenColor = selectedColors[product.id] || product.colors?.[0] || '18K Yellow Gold';
                    const colorIdx = (product.colors || []).indexOf(chosenColor);
                    const displayImg = resolveVariantImage(product, chosenColor, colorIdx >= 0 ? colorIdx : 0);
                    const inBag = items.find((i) => i.id === product.id && i.color === chosenColor);
                    const totalForProduct = items
                      .filter((i) => i.id === product.id)
                      .reduce((sum, i) => sum + i.quantity, 0);
                    const maxStock = Number(product.stockQuantity) > 0 ? Number(product.stockQuantity) : 10;
                    const atMaxStock = totalForProduct >= maxStock;
                    const isSaved = wishlist.some((w) => w.id === product.id);
                    const inStock = product.stockStatus === 'instock';

                    return (
                      <div
                        key={product.id}
                        className="bg-white p-3.5 rounded-2xl border border-[#E8E3D8] flex gap-3.5 items-center"
                      >
                        <Link
                          to={`/product/${product.slug}`}
                          state={{ product, selectedColor: chosenColor }}
                          onClick={closeModal}
                          className="w-20 h-20 rounded-xl overflow-hidden bg-[#F4F1EA] shrink-0"
                        >
                          <SmartImage
                            src={assetUrl(displayImg || product.image)}
                            alt={product.title}
                            width={160}
                            height={160}
                            className="w-full h-full object-cover"
                          />
                        </Link>

                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#C5A87E]">
                                {product.sku}
                              </p>
                              <Link
                                to={`/product/${product.slug}`}
                                state={{ product, selectedColor: chosenColor }}
                                onClick={closeModal}
                                className="text-sm font-bold text-[#111111] hover:text-[#A68758] block truncate"
                              >
                                {product.title}
                              </Link>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-bold text-[#111111]">₹{product.price}</span>
                              <button
                                type="button"
                                aria-label={`Save ${product.title} to wishlist`}
                                onClick={() => toggleWishlist(product)}
                                className="p-1 rounded-full hover:bg-[#F4F1EA]"
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isSaved ? 'fill-[#111111] text-[#111111]' : 'text-[#6B6560]'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          {product.colors?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {product.colors.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() =>
                                    setSelectedColors((prev) => ({ ...prev, [product.id]: c }))
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] border transition-all ${
                                    chosenColor === c
                                      ? 'border-[#111111] bg-[#EFECE4] font-bold text-[#111111]'
                                      : 'border-[#E8E3D8] bg-white text-[#6B6560]'
                                  }`}
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/20"
                                    style={{ backgroundColor: getColorHex(c) }}
                                  />
                                  <span>{c}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={!inStock || atMaxStock}
                              onClick={() => {
                                addItem(product, 1, chosenColor, { openDrawer: false });
                                showToast(`Added ${product.title} (${chosenColor}) to bag`);
                              }}
                              className="flex-1 py-2 px-3 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-40 text-[11px] font-bold uppercase tracking-wider transition-colors"
                            >
                              {!inStock
                                ? 'Sold Out'
                                : atMaxStock
                                  ? `Max in Bag (${totalForProduct})`
                                  : inBag
                                    ? `In Bag (${inBag.quantity}) · +1`
                                    : '+ Add to Bag'}
                            </button>
                            <button
                              type="button"
                              disabled={!inStock}
                              onClick={() => handleBuyNow(product, chosenColor)}
                              className="py-2 px-3 rounded-lg bg-[#C5A87E] text-[#111111] hover:bg-[#B5986E] disabled:opacity-40 text-[11px] font-bold uppercase tracking-wider transition-colors"
                            >
                              Buy Now
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 border-t border-[#E8E3D8] bg-white space-y-3">
                  <FreeShippingBar subtotal={subtotal} />
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#6B6560]">
                        Your Bag ({itemCount})
                      </p>
                      <p className="text-base font-bold text-[#111111]">₹{subtotal}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        closeModal();
                        openCart();
                      }}
                      className="inline-flex items-center justify-center gap-2 flex-1 py-3 px-4 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] text-xs font-bold uppercase tracking-widest transition-colors"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>View Bag</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] bg-[#111111] text-[#F8F6F0] px-4 py-2.5 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#C5A87E]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
