const PROD_API_FALLBACK = 'https://api.aapsarha.com/wp-json/aapsarha/v1';
const rawApiBase = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? PROD_API_FALLBACK : 'http://localhost:5000/api');
const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1|[^/]+\.local)(:|\/|$)/i.test(rawApiBase);
const API_BASE = import.meta.env.PROD && isLocalTarget ? PROD_API_FALLBACK : rawApiBase;

export function sanitizePhoneInput(value) {
  const digits = String(value || '').replace(/\D+/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(2, 12);
  if (digits.length > 10 && digits.startsWith('0')) return digits.slice(1, 11);
  return digits.slice(0, 10);
}
const STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';
const BASE_URL = import.meta.env.BASE_URL || '/';

export function assetUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  const cleanBase = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${cleanBase}${path.replace(/^\/+/, '')}`;
}

let cachedProducts = null;
let cachedEvents = null;
const staticOrders = new Map();
const STATIC_REVIEWS_KEY = 'aapsarha_static_reviews';

function readStaticReviews(slug) {
  try {
    const raw = globalThis.localStorage?.getItem(STATIC_REVIEWS_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return Array.isArray(map?.[slug]) ? map[slug] : [];
  } catch {
    return [];
  }
}

function writeStaticReviews(slug, list) {
  try {
    const raw = globalThis.localStorage?.getItem(STATIC_REVIEWS_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[slug] = list;
    globalThis.localStorage?.setItem(STATIC_REVIEWS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / restricted environment errors
  }
}

function buildStaticReviewStats(list) {
  const totalReviews = list.length;
  const averageRating = totalReviews
    ? Math.round((list.reduce((sum, r) => sum + Number(r.rating || 0), 0) / totalReviews) * 10) / 10
    : 0;
  return { reviews: list, averageRating, totalReviews };
}
const getResponseCache = new Map();
const inflightGets = new Map();
const GET_CACHE_TTL_MS = 60_000;

async function cachedGet(path) {
  const isTest = import.meta.env.MODE === 'test';
  if (!isTest) {
    const hit = getResponseCache.get(path);
    if (hit && Date.now() - hit.ts < GET_CACHE_TTL_MS) {
      return hit.data;
    }
    if (inflightGets.has(path)) {
      return inflightGets.get(path);
    }
  }
  const promise = request(path).then((data) => {
    if (!isTest) {
      getResponseCache.set(path, { ts: Date.now(), data });
    }
    return data;
  }).finally(() => {
    inflightGets.delete(path);
  });
  if (!isTest) {
    inflightGets.set(path, promise);
  }
  return promise;
}

export function getCachedProductsSync() {
  const hit = getResponseCache.get('/products');
  if (hit && Date.now() - hit.ts < GET_CACHE_TTL_MS) {
    return hit.data?.products || null;
  }
  return null;
}

export function prefetchCatalog() {
  if (import.meta.env.MODE === 'test' || STATIC_MODE) return;
  if (getCachedProductsSync()) return;
  api.getProducts().catch(() => {});
}

async function loadStaticProducts() {
  if (cachedProducts) return cachedProducts;
  const res = await fetch(assetUrl('data/products.json'));
  const raw = await res.json();
  cachedProducts = Array.isArray(raw) ? raw.filter((p) => Number(p?.price || 0) > 0) : [];
  return cachedProducts;
}

async function loadStaticEvents() {
  if (cachedEvents) return cachedEvents;
  const res = await fetch(assetUrl('data/events.json'));
  cachedEvents = await res.json();
  return cachedEvents;
}

function validateStaticCoupon(code, subtotal, phone = '') {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { valid: false, discount: 0, message: 'Enter a coupon code.' };
  if (normalized === 'AAPSARHA10') {
    const discount = Math.round(subtotal * 0.1);
    return { valid: true, code: normalized, discount, message: `Applied AAPSARHA10: -₹${discount}` };
  }
  if (normalized === 'WELCOME50') {
    if (subtotal < 400) {
      return { valid: false, discount: 0, message: 'Minimum order of ₹400 required for WELCOME50.' };
    }
    return { valid: true, code: normalized, discount: 50, message: 'Applied WELCOME50: -₹50' };
  }
  if (normalized === 'SPECIAL50') {
    const digits = String(phone).replace(/\D+/g, '').slice(-10);
    if (!['9373207697', '9876543210'].includes(digits)) {
      return { valid: false, discount: 0, message: 'Sorry, this coupon is only valid for eligible phone numbers.' };
    }
    return { valid: true, code: normalized, discount: 50, message: 'Applied SPECIAL50: -₹50' };
  }
  return { valid: false, discount: 0, message: `Coupon "${normalized}" is not valid.` };
}

function getStoredCustomerToken() {
  try {
    const raw = globalThis.localStorage?.getItem('aapsarha-auth-storage');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return String(parsed?.state?.token || parsed?.token || '').trim();
  } catch {
    return '';
  }
}

function buildAuthHeaders(token = '') {
  const resolved = String(token || getStoredCustomerToken()).trim();
  if (!resolved) return {};
  return {
    Authorization: `Bearer ${resolved}`,
    'X-Aapsarha-Token': resolved
  };
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

async function withStaticFallback(apiCall, staticFallback) {
  if (STATIC_MODE) {
    return staticFallback();
  }
  try {
    return await apiCall();
  } catch (err) {
    if (err instanceof TypeError || /fetch|network/i.test(err.message)) {
      return staticFallback();
    }
    throw err;
  }
}

async function strictOnlineOrDemo(apiCall, demoFallback) {
  if (STATIC_MODE) {
    return demoFallback();
  }
  try {
    return await apiCall();
  } catch (err) {
    if (err instanceof TypeError || /fetch|network/i.test(err.message)) {
      throw new Error('Unable to reach Aapsarha servers. Please check your internet connection and try again.');
    }
    throw err;
  }
}

export const api = {
  getHealth: () => request('/health'),
  getCategories: () =>
    withStaticFallback(
      () => cachedGet('/categories'),
      async () => {
        const products = await loadStaticProducts();
        const counts = new Map();
        products.forEach((p) => (p.categories || [p.category]).forEach((c) => counts.set(c, (counts.get(c) || 0) + 1)));
        return {
          categories: Array.from(counts.entries()).map(([name, count]) => ({
            name,
            slug: name.toLowerCase(),
            count
          }))
        };
      }
    ),
  getProducts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    const query = qs.toString();
    const cacheKey = `/products${query ? `?${query}` : ''}`;
    return withStaticFallback(
      () => cachedGet(cacheKey),
      async () => {
        let result = [...(await loadStaticProducts())];
        const { category, search, inStock, featured, sort, limit } = params;
        if (category && category.toLowerCase() !== 'all') {
          const t = category.toLowerCase();
          result = result.filter((p) => (p.categories || [p.category]).some((c) => c.toLowerCase() === t));
        }
        if (search && search.trim()) {
          const q = search.trim().toLowerCase();
          result = result.filter(
            (p) =>
              p.title.toLowerCase().includes(q) ||
              p.sku.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q)
          );
        }
        if (inStock === 'true') result = result.filter((p) => p.stockStatus === 'instock');
        if (featured === 'true') result = result.filter((p) => p.featured);
        if (sort === 'price_asc') result.sort((a, b) => a.price - b.price);
        else if (sort === 'price_desc') result.sort((a, b) => b.price - a.price);
        else if (sort === 'name_asc') result.sort((a, b) => a.title.localeCompare(b.title));
        const total = result.length;
        if (limit && Number(limit) > 0) result = result.slice(0, Number(limit));
        const data = { total, products: result };
        if (import.meta.env.MODE !== 'test') {
          getResponseCache.set(cacheKey, { ts: Date.now(), data });
        }
        return data;
      }
    );
  },
  getProductBySlug: (slug) =>
    withStaticFallback(
      () => cachedGet(`/products/${encodeURIComponent(slug)}`),
      async () => {
        const products = await loadStaticProducts();
        const product = products.find((p) => p.slug === slug || String(p.id) === slug);
        if (!product) throw new Error('Product not found');
        const related = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4);
        return { product, related };
      }
    ),
  fetchProductReviews: (slug) =>
    withStaticFallback(
      () => request(`/products/${encodeURIComponent(slug)}/reviews`),
      async () => {
        const list = readStaticReviews(slug);
        return buildStaticReviewStats(list);
      }
    ),
  submitProductReview: (slug, payload, token = '') =>
    withStaticFallback(
      () =>
        request(`/products/${encodeURIComponent(slug)}/reviews`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify(payload)
        }),
      async () => {
        const nextReview = {
          id: `REV-${Date.now()}`,
          author: payload?.author || 'Guest',
          rating: Math.min(5, Math.max(1, Number(payload?.rating) || 5)),
          comment: payload?.comment || '',
          photoUrl: payload?.photoUrl || '',
          verified: true,
          createdAt: new Date().toISOString()
        };
        const updated = [nextReview, ...readStaticReviews(slug)];
        writeStaticReviews(slug, updated);
        return {
          review: nextReview,
          ...buildStaticReviewStats(updated)
        };
      }
    ),
  subscribeStockWaitlist: (slug, contact, token = '') =>
    withStaticFallback(
      () =>
        request(`/products/${encodeURIComponent(slug)}/waitlist`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify({ contact })
        }),
      async () => ({
        ok: true,
        alreadySubscribed: false,
        message: `You're on the list! We'll email ${contact} as soon as this piece restocks.`
      })
    ),
  getEvents: () =>
    withStaticFallback(
      () => cachedGet('/events'),
      async () => ({ events: await loadStaticEvents() })
    ),
  getInstagramFeed: () =>
    withStaticFallback(
      () => request('/instagram'),
      async () => ({
        configured: false,
        profileUrl: 'https://www.instagram.com/aapsarha/',
        reelsUrl: 'https://www.instagram.com/aapsarha/reels/',
        items: []
      })
    ),
  submitEventInquiry: (payload) =>
    withStaticFallback(
      () => request('/events/inquiries', { method: 'POST', body: JSON.stringify(payload) }),
      async () => ({
        inquiry: { id: `INQ-${Date.now()}`, ...payload },
        message: 'Event invitation received! Our Pune team will reach out shortly.'
      })
    ),
  getCartSummary: (payload, token = '') =>
    withStaticFallback(
      () =>
        request('/cart/summary', {
          method: 'POST',
          headers: buildAuthHeaders(token),
          body: JSON.stringify(payload)
        }),
      async () => {
        const products = await loadStaticProducts();
        const map = new Map(products.map((p) => [p.id, p]));
        const subtotal = (payload.items || []).reduce((s, i) => s + (map.get(Number(i.id))?.price || 0) * i.quantity, 0);
        const couponResult = payload.couponCode ? validateStaticCoupon(payload.couponCode, subtotal, payload.phone) : null;
        const discount = couponResult?.valid ? couponResult.discount : 0;
        const shipping = subtotal >= 649 ? 0 : 89;
        return { subtotal, discount, shipping, total: Math.max(0, subtotal - discount) + shipping, couponResult };
      }
    ),
  checkoutOrder: (payload, token = '') =>
    strictOnlineOrDemo(
      () =>
        request('/orders/checkout', {
          method: 'POST',
          headers: buildAuthHeaders(token),
          body: JSON.stringify(payload)
        }),
      async () => {
        const products = await loadStaticProducts();
        const map = new Map(products.map((p) => [p.id, p]));
        const resolvedItems = (payload.items || []).map((i) => {
          const p = map.get(Number(i.id));
          return {
            ...i,
            title: p?.title || i.title || 'Item',
            image: p?.image || i.image || '',
            lineTotal: (p?.price || i.price || 0) * i.quantity
          };
        });
        const subtotal = resolvedItems.reduce((s, i) => s + i.lineTotal, 0);
        const couponResult = payload.couponCode ? validateStaticCoupon(payload.couponCode, subtotal, payload.customer?.phone) : null;
        const discount = couponResult?.valid ? couponResult.discount : 0;
        const shipping = subtotal >= 649 ? 0 : 89;
        const orderId = `AAP-${Math.floor(202600 + Math.random() * 900)}`;
        const order = {
          orderId,
          status: 'confirmed_demo_mode',
          paymentMethod: payload.paymentMethod,
          customer: payload.customer,
          items: resolvedItems,
          total: Math.max(0, subtotal - discount) + shipping,
          createdAt: new Date().toISOString()
        };
        staticOrders.set(orderId, order);
        return { order };
      }
    ),
  getPaymentConfig: () =>
    strictOnlineOrDemo(
      () => request('/payment/config'),
      async () => ({ razorpayEnabled: false, razorpayKeyId: '', codEnabled: true })
    ),
  verifyPayment: (payload) =>
    request('/orders/verify-payment', { method: 'POST', body: JSON.stringify(payload) }),
  verifyRazorpayPayment: (payload) =>
    request('/orders/verify-payment', { method: 'POST', body: JSON.stringify(payload) }),
  createOrderOnlinePayment: (orderId, token = '') =>
    strictOnlineOrDemo(
      () =>
        request(`/orders/${encodeURIComponent(orderId)}/pay-online`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }),
      async () => {
        throw new Error('Online payment is not available in demo mode.');
      }
    ),
  sendCustomerOtp: (payload) =>
    strictOnlineOrDemo(
      () => request('/customer/otp/send', { method: 'POST', body: JSON.stringify(payload) }),
      async () => ({
        sent: true,
        expiresIn: 600,
        demoMode: true,
        message: `Demo mode: enter any 6-digit OTP (e.g. 123456) for ${payload?.email || 'your email'}.`
      })
    ),
  verifyCustomerOtp: (payload) =>
    strictOnlineOrDemo(
      () => request('/customer/otp/verify', { method: 'POST', body: JSON.stringify(payload) }),
      async () => ({
        token: 'static-demo-token',
        user: {
          fullName: payload?.fullName || 'Aapsarha Guest',
          phone: String(payload?.phone || '').replace(/\D+/g, '').slice(-10),
          email: payload?.email || '',
          emailVerified: true
        }
      })
    ),
  saveCustomerProfile: (payload, token = '') =>
    strictOnlineOrDemo(
      () =>
        request('/customer/profile', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify(payload)
        }),
      async () => ({ user: payload })
    ),
  getCustomerOrders: (phone, token = '') =>
    strictOnlineOrDemo(
      () =>
        request(`/orders/by-customer?phone=${encodeURIComponent(String(phone || '').replace(/\D+/g, '').slice(-10))}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }),
      async () => ({ orders: Array.from(staticOrders.values()).filter((o) => !phone || String(o.customer?.phone || '').endsWith(String(phone).replace(/\D+/g, '').slice(-10))) })
    ),
  getCustomerWishlist: (phone, token = '') =>
    strictOnlineOrDemo(
      () =>
        request(`/customer/wishlist?phone=${encodeURIComponent(String(phone || '').replace(/\D+/g, '').slice(-10))}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }),
      async () => ({ wishlist: [] })
    ),
  saveCustomerWishlist: (phone, wishlist, token = '') =>
    strictOnlineOrDemo(
      () =>
        request('/customer/wishlist', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify({ phone, wishlist })
        }),
      async () => ({ wishlist })
    ),
  getOrder: (orderId, { orderKey = '', token = '' } = {}) =>
    strictOnlineOrDemo(
      () => {
        const qs = orderKey ? `?orderKey=${encodeURIComponent(orderKey)}` : '';
        return request(`/orders/${encodeURIComponent(orderId)}${qs}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
      },
      async () => {
        const order = staticOrders.get(orderId);
        if (!order) throw new Error('Order not found in this browser session.');
        return { order };
      }
    )
};
