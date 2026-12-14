import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { Minus, Plus, Heart, ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut, Star, Bell, Check, ShoppingBag } from 'lucide-react';
import { api, assetUrl, getCachedProductsSync } from '../lib/api';
import { trackEvent } from '../lib/analytics';
import { getColorHex, resolveVariantImage } from '../lib/colors';
import { usePageMeta } from '../lib/usePageMeta';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import ProductCard, { CategoryVisual } from '../components/ProductCard';
import SmartImage from '../components/SmartImage';

function getDimensionsCopy(category = '') {
  const c = String(category).toLowerCase();
  if (c.includes('necklace') || c.includes('locket') || c.includes('pendant') || c.includes('chain')) {
    return 'Chain length: ~40 to 45 cm (16 to 18 in) with a 5 cm adjustable extender. Featherlight drape designed for solo wear or effortless layering.';
  }
  if (c.includes('earring') || c.includes('hoop') || c.includes('stud')) {
    return 'Drop / hoop diameter: ~1.5 to 3.0 cm. Ultra-lightweight silhouette with a secure, hypoallergenic post for comfortable all-day wear.';
  }
  if (c.includes('bracelet') || c.includes('bangle') || c.includes('cuff')) {
    return 'Inner circumference: ~16 to 19 cm with an adjustable clasp or flexible open-cuff fit suited to most wrist sizes.';
  }
  if (c.includes('ring')) {
    return 'Standard Indian sizes 12 to 16 (approx. 16.5 to 17.8 mm inner diameter) or gently adjustable open-band fit for everyday comfort.';
  }
  return 'Thoughtfully proportioned for everyday comfort with an adjustable fit where applicable.';
}

function StarRating({ rating, size = 'w-3.5 h-3.5' }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= rounded ? 'fill-[#C5A87E] text-[#C5A87E]' : 'text-[#D8D1C5]'}`}
        />
      ))}
    </span>
  );
}

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const previewProduct = location.state?.product && location.state.product.slug === slug ? location.state.product : null;

  const addItem = useCartStore((s) => s.addItem);
  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.openCart);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const orders = useAuthStore((s) => s.orders || []);
  const wishlist = useAuthStore((s) => s.wishlist || []);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);
  const openLoginModal = useAuthStore((s) => s.openLoginModal);
  const notifiedProductIds = useAuthStore((s) => s.notifiedProductIds || []);
  const markProductNotified = useAuthStore((s) => s.markProductNotified);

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
  const [justAdded, setJustAdded] = useState(false);
  const touchStartRef = useRef({ x: 0, y: 0 });
  const swipedRef = useRef(false);
  const lastViewedIdRef = useRef(null);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistMessage, setWaitlistMessage] = useState('');
  const [waitlistError, setWaitlistError] = useState('');
  const [waitlistLoginPrompt, setWaitlistLoginPrompt] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewAuthor, setReviewAuthor] = useState(user?.fullName || '');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotoUrl, setReviewPhotoUrl] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  usePageMeta(
    product
      ? {
          title: `${product.title} (₹${product.price}) · Aapsarha`,
          description: product.description || undefined,
          image: product.image ? assetUrl(product.image) : undefined
        }
      : {
          title: error ? 'Piece Not Found · Aapsarha' : undefined
        }
  );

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
    setJustAdded(false);
    setLightboxOpen(false);
    setLightboxZoomed(false);
    setWaitlistMessage('');
    setWaitlistError('');
    setWaitlistLoginPrompt(false);
    setShowReviewForm(false);
    setReviewError('');
    setReviewSuccess('');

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

  useEffect(() => {
    let active = true;
    setReviewsLoading(true);
    api
      .fetchProductReviews(slug)
      .then((data) => {
        if (!active) return;
        setReviews(Array.isArray(data?.reviews) ? data.reviews : []);
        setAverageRating(Number(data?.averageRating) || 0);
        setTotalReviews(Number(data?.totalReviews) || 0);
      })
      .catch(() => {
        if (!active) return;
        setReviews([]);
        setAverageRating(0);
        setTotalReviews(0);
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!product?.id || lastViewedIdRef.current === product.id) return;
    lastViewedIdRef.current = product.id;
    trackEvent('ViewContent', {
      id: product.id,
      sku: product.sku,
      title: product.title,
      category: product.category,
      value: Number(product.price) || 0,
      currency: 'INR'
    });
  }, [product?.id]);

  const galleryImages = product
    ? Array.from(new Set((product.image ? [product.image] : []).concat(product.gallery || [])))
    : [];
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

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        showPrevImage();
      } else if (e.key === 'ArrowRight') {
        showNextImage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, activeImgIdx, galleryImages.length]);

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
  const cartQtyForProduct = items
    .filter((i) => i.id === product.id)
    .reduce((sum, i) => sum + i.quantity, 0);

  const handleAddToBag = () => {
    if (!inStock) return;
    addItem(product, quantity, selectedColor, { openDrawer: false });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 2000);
  };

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

  const isNotified = Boolean(product && notifiedProductIds.includes(product.id));
  const canReview = Boolean(
    user &&
      product &&
      orders.some(
        (o) =>
          String(o.status || '').toLowerCase() === 'completed' &&
          Array.isArray(o.items) &&
          o.items.some((item) => Number(item.id) === Number(product.id))
      )
  );

  const handleWaitlistSubmit = async () => {
    if (!user || !user.email) {
      openLoginModal?.('Sign in with your account email to get restock alerts.');
      setWaitlistLoginPrompt(true);
      setWaitlistError('');
      return;
    }
    if (isNotified || waitlistSubmitting) return;
    setWaitlistLoginPrompt(false);
    setWaitlistError('');
    setWaitlistSubmitting(true);
    try {
      const res = await api.subscribeStockWaitlist(product.slug, user.email, token);
      markProductNotified(product.id);
      setWaitlistMessage(
        res?.message || `You're on the list! We'll email ${user.email} as soon as this piece restocks.`
      );
    } catch (err) {
      setWaitlistError(err.message || 'Unable to subscribe right now. Please try again.');
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!canReview) {
      setReviewError('Only verified buyers whose order is delivered (completed) can review this product.');
      return;
    }
    const author = reviewAuthor.trim();
    const comment = reviewComment.trim();
    if (!author) {
      setReviewError('Please enter your name.');
      return;
    }
    if (!comment) {
      setReviewError('Please write a short review comment.');
      return;
    }
    setReviewError('');
    setReviewSubmitting(true);
    try {
      const res = await api.submitProductReview(
        product.slug,
        {
          author,
          rating: reviewRating,
          comment,
          photoUrl: reviewPhotoUrl.trim() || undefined,
          email: user?.email,
          phone: user?.phone
        },
        token
      );
      if (res?.review) {
        setReviews((prev) => [res.review, ...prev]);
      }
      if (res?.averageRating !== undefined) setAverageRating(Number(res.averageRating) || 0);
      if (res?.totalReviews !== undefined) setTotalReviews(Number(res.totalReviews) || 0);
      setReviewComment('');
      setReviewPhotoUrl('');
      setReviewRating(5);
      setShowReviewForm(false);
      setReviewSuccess('Thank you! Your review has been published.');
    } catch (err) {
      setReviewError(err.message || 'Unable to submit review. Please try again.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const reviewPhotos = reviews.filter((r) => Boolean(r.photoUrl));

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
              swipedRef.current = false;
              const t = e.changedTouches?.[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const t = e.changedTouches?.[0];
              if (!t) return;
              const dx = t.clientX - touchStartRef.current.x;
              const dy = t.clientY - touchStartRef.current.y;
              if (Math.abs(dx) >= 10) {
                swipedRef.current = true;
              }
              if (galleryImages.length > 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) showNextImage();
                else showPrevImage();
              }
            }}
            onClick={() => {
              if (swipedRef.current) {
                swipedRef.current = false;
                return;
              }
              if (!activeImage) return;
              setLightboxZoomed(false);
              setLightboxOpen(true);
            }}
            className={`relative bg-gradient-to-b from-[#FAF8F5] to-[#F1EDE4] rounded-2xl border border-[#E8E3D8] aspect-square flex flex-col items-center justify-center overflow-hidden touch-pan-y select-none ${
              activeImage ? 'cursor-zoom-in' : ''
            }`}
          >
            {activeImage ? (
              <>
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
                <span
                  aria-hidden="true"
                  className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/85 text-[#111111] border border-[#E8E3D8] shadow-xs flex items-center justify-center pointer-events-none"
                >
                  <ZoomIn className="w-4 h-4" />
                </span>
              </>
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
                  onClick={(e) => {
                    e.stopPropagation();
                    showPrevImage();
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/85 hover:bg-white active:scale-90 text-[#111111] border border-[#E8E3D8] shadow-md flex items-center justify-center transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next product image"
                  onClick={(e) => {
                    e.stopPropagation();
                    showNextImage();
                  }}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImage(imgUrl);
                      }}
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
              <div className="inline-flex items-center border border-[#D8D1C5] rounded-lg bg-white overflow-hidden h-12 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 sm:w-10 h-full flex items-center justify-center text-[#111111] hover:bg-[#F4F1EA] active:bg-[#E8E3D8] active:scale-90 transition-all"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 sm:w-10 text-center text-sm font-semibold text-[#111111] tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={!inStock || quantity >= maxStock}
                  onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                  className="w-9 sm:w-10 h-full flex items-center justify-center text-[#111111] hover:bg-[#F4F1EA] active:bg-[#E8E3D8] active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={handleAddToBag}
                className="flex-1 min-w-0 h-12 inline-flex items-center justify-center gap-2 whitespace-nowrap bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-[0.98] transition-all px-4 sm:px-6 rounded-lg text-xs font-bold uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>
                  {!inStock
                    ? 'Out of Stock'
                    : justAdded
                      ? 'Added to Bag ✓'
                      : cartQtyForProduct > 0
                        ? `In Bag (${cartQtyForProduct})`
                        : 'Add to Bag'}
                </span>
              </button>

              <button
                type="button"
                aria-label="Save to Wishlist"
                onClick={() => {
                  const wasSaved = wishlist.some((w) => w.id === product.id);
                  toggleWishlist(product);
                  if (!wasSaved && !user) {
                    setWishlistPrompt(true);
                    openLoginModal?.('Sign in to save your wishlist across devices.');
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

            {inStock && cartQtyForProduct > 0 && (
              <div className="px-3 py-2 rounded-lg bg-[#FAF8F5] border border-[#E8E3D8] flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#111111]">
                  <Check className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" />
                  <span>In your bag ({cartQtyForProduct})</span>
                </span>
                <button
                  type="button"
                  onClick={openCart}
                  className="font-bold text-[#111111] underline hover:text-[#A68758] shrink-0"
                >
                  View Bag →
                </button>
              </div>
            )}

            {wishlistPrompt && !user && (
              <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E8E3D8] flex items-center justify-between gap-2 text-xs">
                <span className="text-[#6B6560]">Saved! Sign in to keep your wishlist across devices.</span>
                <button
                  type="button"
                  onClick={() => openLoginModal?.('Sign in to save your wishlist across devices.')}
                  className="font-bold text-[#111111] underline hover:text-[#A68758] shrink-0"
                >
                  Sign In →
                </button>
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

            {!inStock && (
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E8E3D8] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#111111]">
                    <Bell className="w-4 h-4 text-[#C5A87E]" />
                    <span>Restocking Soon · Get notified first</span>
                  </div>
                  {!isNotified && !waitlistMessage && (
                    <button
                      type="button"
                      disabled={waitlistSubmitting}
                      onClick={handleWaitlistSubmit}
                      className="px-4 py-2 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-50 rounded-lg text-xs font-bold uppercase tracking-wider shrink-0 transition-all"
                    >
                      {waitlistSubmitting ? 'Saving...' : 'Notify Me'}
                    </button>
                  )}
                </div>

                {(isNotified || waitlistMessage) && (
                  <div className="flex items-start gap-2 text-xs text-[#2D6A4F] bg-white border border-[#B7E4C7] rounded-lg p-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {waitlistMessage ||
                        `You're on the notify list (${user?.email || 'your account email'}).`}
                    </span>
                  </div>
                )}

                {waitlistLoginPrompt && (!user || !user.email) && (
                  <div className="p-2.5 rounded-lg bg-white border border-[#E8E3D8] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#6B6560]">Sign in with your account email to get restock alerts.</span>
                    <button
                      type="button"
                      onClick={() => openLoginModal?.('Sign in with your account email to get restock alerts.')}
                      className="font-bold text-[#111111] underline hover:text-[#A68758] shrink-0"
                    >
                      Sign In →
                    </button>
                  </div>
                )}

                {waitlistError && <p className="text-[11px] text-[#B91C1C]">{waitlistError}</p>}
              </div>
            )}
          </div>

          <p className="text-xs text-[#6B6560] border-t border-[#E8E3D8] pt-4">
            Anti-tarnish · Waterproof · {product.material}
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
                Dimensions & Fit
              </summary>
              <p className="pt-2 leading-relaxed">{getDimensionsCopy(product.category)}</p>
            </details>
            <details className="border-b border-[#E8E3D8] pb-3">
              <summary className="font-bold text-[#111111] uppercase tracking-wider cursor-pointer">
                Care & Material
              </summary>
              <p className="pt-2 leading-relaxed">
                Crafted in {product.material || '18K PVD gold-plated 316L stainless steel'}, hypoallergenic, nickel-free, waterproof, and sweatproof. Safe for daily wear and showers; gently rinse after saltwater or chlorine, avoid direct perfume spray, and wipe dry with a soft microfiber cloth before storing in your Aapsarha pouch.
              </p>
            </details>
            <details className="border-b border-[#E8E3D8] pb-3">
              <summary className="font-bold text-[#111111] uppercase tracking-wider cursor-pointer">
                Shipping & Returns
              </summary>
              <p className="pt-2 leading-relaxed">
                ₹89 flat delivery across India (free on ₹649+). Processed within 1 to 3 business days; estimated delivery 3 to 7 business days. 48-hour damaged-on-arrival replacement with unboxing video.
              </p>
            </details>
          </div>
        </div>
      </div>

      <section className="border-t border-[#E8E3D8] pt-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-widest">
              Customer Reviews
            </span>
            <h2 className="font-serif-luxury text-2xl text-[#111111]">Verified Customer Love</h2>
            <div className="flex items-center gap-2 text-xs text-[#6B6560]">
              <StarRating rating={averageRating || 0} />
              <span className="font-bold text-[#111111]">
                {totalReviews > 0 ? averageRating.toFixed(1) : '0.0'}
              </span>
              <span>
                ({totalReviews} {totalReviews === 1 ? 'review' : 'reviews'})
              </span>
            </div>
          </div>

          {canReview ? (
            <button
              type="button"
              onClick={() => {
                setShowReviewForm((prev) => !prev);
                setReviewError('');
                setReviewSuccess('');
              }}
              className="self-start sm:self-auto px-4 py-2.5 rounded-lg border border-[#111111] bg-white hover:bg-[#111111] hover:text-[#F8F6F0] text-[#111111] text-xs font-bold uppercase tracking-wider transition-all"
            >
              {showReviewForm ? 'Cancel' : 'Write a Review'}
            </button>
          ) : (
            <div className="self-start sm:self-auto text-xs text-[#6B6560] bg-[#FAF8F5] border border-[#E8E3D8] rounded-lg px-3.5 py-2">
              {user ? (
                <span>Only verified buyers with delivered orders can write a review.</span>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginModal?.('Sign in to review delivered purchases.')}
                  className="font-semibold text-[#111111] underline hover:text-[#A68758]"
                >
                  Sign in to review delivered purchases →
                </button>
              )}
            </div>
          )}
        </div>

        {reviewSuccess && (
          <div className="p-3 rounded-lg bg-white border border-[#B7E4C7] text-xs text-[#2D6A4F] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{reviewSuccess}</span>
          </div>
        )}

        {showReviewForm && (
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white border border-[#E8E3D8] rounded-2xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                  Your Name
                </label>
                <input
                  type="text"
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#D8D1C5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                  Rating
                </span>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                      onClick={() => setReviewRating(star)}
                      className="p-1 rounded hover:bg-[#FAF8F5] transition-colors"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewRating
                            ? 'fill-[#C5A87E] text-[#C5A87E]'
                            : 'text-[#D8D1C5]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                Your Review
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share how it looks, feels, and wears day to day..."
                className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#D8D1C5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                Photo URL <span className="font-normal text-[#6B6560] normal-case">(optional)</span>
              </label>
              <input
                type="url"
                value={reviewPhotoUrl}
                onChange={(e) => setReviewPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#D8D1C5] rounded-lg text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>

            {reviewError && <p className="text-xs text-[#B91C1C]">{reviewError}</p>}

            <button
              type="submit"
              disabled={reviewSubmitting}
              className="px-5 py-2.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-50 rounded-lg text-xs font-bold uppercase tracking-wider transition-all"
            >
              {reviewSubmitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        )}

        {reviewPhotos.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B6560]">
              Customer Photos
            </p>
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {reviewPhotos.map((r) => (
                <div
                  key={`photo-${r.id}`}
                  className="w-20 h-20 rounded-xl overflow-hidden border border-[#E8E3D8] bg-white shrink-0"
                >
                  <SmartImage
                    src={assetUrl(r.photoUrl)}
                    alt={`Customer photo by ${r.author}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {reviewsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((n) => (
              <div key={n} className="h-28 rounded-xl bg-white border border-[#E8E3D8] animate-pulse" />
            ))}
          </div>
        ) : reviews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-white border border-[#E8E3D8] rounded-xl p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#111111]">{rev.author}</span>
                      {rev.verified && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E8E3D8] text-[#A68758]">
                          Verified Buyer
                        </span>
                      )}
                    </div>
                    <StarRating rating={rev.rating} />
                  </div>
                  <p className="text-xs text-[#6B6560] leading-relaxed">{rev.comment}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  {rev.photoUrl && (
                    <img
                      src={assetUrl(rev.photoUrl)}
                      alt={`Review by ${rev.author}`}
                      className="w-12 h-12 rounded-lg object-cover border border-[#E8E3D8]"
                    />
                  )}
                  {rev.createdAt && (
                    <span className="text-[11px] text-[#9A938C] ml-auto">
                      {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6B6560] bg-[#FAF8F5] border border-[#E8E3D8] rounded-xl p-4">
            No reviews yet. Be the first to share how you style this piece!
          </p>
        )}
      </section>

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
          onClick={handleAddToBag}
          className="flex-1 max-w-[200px] h-12 inline-flex items-center justify-center gap-2 whitespace-nowrap bg-[#111111] text-[#F8F6F0] active:scale-95 px-4 rounded-lg text-xs font-bold uppercase tracking-widest transition-all disabled:opacity-40"
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>
            {!inStock
              ? 'Out of Stock'
              : justAdded
                ? 'Added ✓'
                : cartQtyForProduct > 0
                  ? `In Bag (${cartQtyForProduct})`
                  : 'Add to Bag'}
          </span>
        </button>
      </div>

      {lightboxOpen && activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image lightbox"
          onClick={() => {
            setLightboxOpen(false);
            setLightboxZoomed(false);
          }}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 right-4 z-20 flex items-center gap-2"
          >
            <button
              type="button"
              aria-label={lightboxZoomed ? 'Zoom out to 1x' : 'Zoom in to 2x'}
              onClick={() => setLightboxZoomed((z) => !z)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors"
            >
              {lightboxZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              <span>{lightboxZoomed ? '2x' : '1x'}</span>
            </button>
            <button
              type="button"
              aria-label="Close lightbox"
              onClick={() => {
                setLightboxOpen(false);
                setLightboxZoomed(false);
              }}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous lightbox image"
                onClick={(e) => {
                  e.stopPropagation();
                  showPrevImage();
                }}
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Next lightbox image"
                onClick={(e) => {
                  e.stopPropagation();
                  showNextImage();
                }}
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div
            onClick={(e) => {
              e.stopPropagation();
              setLightboxZoomed((z) => !z);
            }}
            className={`max-w-3xl max-h-[85vh] overflow-auto flex items-center justify-center ${
              lightboxZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
          >
            <img
              src={assetUrl(activeImage)}
              alt={product.title}
              style={{ transform: lightboxZoomed ? 'scale(2)' : 'scale(1)' }}
              className="max-h-[80vh] w-auto object-contain rounded-lg transition-transform duration-200 select-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
