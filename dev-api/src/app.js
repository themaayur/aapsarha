import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateCartSummary, normalizePhone } from './commerce.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productsPath = path.join(__dirname, '..', 'data', 'products.json');
const eventsPath = path.join(__dirname, '..', 'data', 'events.json');

const products = JSON.parse(fs.readFileSync(productsPath, 'utf-8'));
const events = JSON.parse(fs.readFileSync(eventsPath, 'utf-8'));
const productsMap = new Map(products.map((p) => [p.id, p]));

export function createApp() {
  const app = express();
  const inquiries = [];
  const orders = [];
  const reviewsByProductId = new Map();
  const waitlistByProductId = new Map();
  let nextReviewId = 100;

  const seedReviews = (slug, entries) => {
    const product = products.find((p) => p.slug === slug);
    if (product) {
      reviewsByProductId.set(
        product.id,
        entries.map((entry) => ({
          id: ++nextReviewId,
          ...entry
        }))
      );
    }
  };

  seedReviews('bloom-charm-necklace', [
    {
      author: 'Ananya Deshmukh',
      rating: 5,
      comment: 'Wore it every day in humid Pune weather and the gold finish still looks brand new.',
      photoUrl: '',
      verified: true,
      createdAt: '2026-11-18T10:30:00.000Z'
    },
    {
      author: 'Meera Joshi',
      rating: 5,
      comment: 'Delicate, lightweight, and pairs effortlessly with kurtis and western tops.',
      photoUrl: 'https://aapsarha.com/wp-content/uploads/2026/02/bloom-charm-ugc.jpg',
      verified: true,
      createdAt: '2026-11-25T14:15:00.000Z'
    },
    {
      author: 'Kavya Nair',
      rating: 4,
      comment: 'Super cute floral charm and came in lovely gift-ready packaging.',
      photoUrl: '',
      verified: false,
      createdAt: '2026-12-01T09:05:00.000Z'
    }
  ]);

  seedReviews('victorian-bloom-locket', [
    {
      author: 'Rhea Kulkarni',
      rating: 5,
      comment: 'The vintage engraving detail is gorgeous. Looks way more expensive than ₹499!',
      photoUrl: 'https://aapsarha.com/wp-content/uploads/2026/02/victorian-locket-ugc.jpg',
      verified: true,
      createdAt: '2026-11-20T16:40:00.000Z'
    },
    {
      author: 'Sneha Patil',
      rating: 5,
      comment: 'Gifted this to my sister and she has not taken it off since.',
      photoUrl: '',
      verified: true,
      createdAt: '2026-12-03T11:20:00.000Z'
    }
  ]);

  const findProductBySlug = (slug) => products.find((p) => p.slug === slug || String(p.id) === slug);

  const sanitizeText = (value, maxLength = 0) => {
    const cleaned = String(value || '').replace(/<[^>]*>/g, '').trim();
    return maxLength > 0 ? cleaned.slice(0, maxLength) : cleaned;
  };

  const buildReviewStats = (list) => {
    const totalReviews = list.length;
    const averageRating = totalReviews
      ? Math.round((list.reduce((sum, r) => sum + Number(r.rating || 0), 0) / totalReviews) * 10) / 10
      : 0;
    return { reviews: list, averageRating, totalReviews };
  };

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'aapsarha-dev-api', productCount: products.length });
  });

  app.get('/api/categories', (_req, res) => {
    const counts = new Map();
    for (const p of products) {
      for (const cat of p.categories || [p.category]) {
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }
    const categories = Array.from(counts.entries())
      .map(([name, count]) => ({
        name,
        slug: name.toLowerCase().replace(/\s+/g, '-'),
        count
      }))
      .sort((a, b) => b.count - a.count);
    res.json({ categories });
  });

  app.get('/api/products', (req, res) => {
    const { category, search, inStock, featured, sort, limit } = req.query;
    let result = [...products];

    if (category && category.toLowerCase() !== 'all') {
      const target = category.toLowerCase();
      result = result.filter((p) =>
        (p.categories || [p.category]).some((c) => c.toLowerCase() === target)
      );
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
    }

    if (inStock === 'true') {
      result = result.filter((p) => p.stockStatus === 'instock');
    }

    if (featured === 'true') {
      result = result.filter((p) => p.featured);
    }

    if (sort === 'price_asc') {
      result.sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      result.sort((a, b) => b.price - a.price);
    } else if (sort === 'name_asc') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    }

    const total = result.length;
    if (limit && Number(limit) > 0) {
      result = result.slice(0, Number(limit));
    }

    res.json({ total, products: result });
  });

  app.get('/api/products/:slug', (req, res) => {
    const { slug } = req.params;
    const product = findProductBySlug(slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const related = products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4);
    res.json({ product, related });
  });

  app.get('/api/products/:slug/reviews', (req, res) => {
    const product = findProductBySlug(req.params.slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const list = reviewsByProductId.get(product.id) || [];
    res.json(buildReviewStats(list));
  });

  app.post('/api/products/:slug/reviews', (req, res) => {
    const product = findProductBySlug(req.params.slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const { author, rating, comment, photoUrl, email, phone } = req.body || {};
    const cleanAuthor = sanitizeText(author, 80);
    const cleanComment = sanitizeText(comment, 1000);
    const numericRating = Number(rating);

    if (!cleanAuthor || !cleanComment) {
      return res.status(400).json({ error: 'Name and review comment are required.' });
    }
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
    }

    let cleanPhotoUrl = '';
    if (photoUrl !== undefined && String(photoUrl).trim() !== '') {
      try {
        const parsed = new URL(String(photoUrl).trim());
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return res.status(400).json({ error: 'Photo URL must use http or https.' });
        }
        cleanPhotoUrl = parsed.toString();
      } catch {
        return res.status(400).json({ error: 'Please provide a valid photo URL.' });
      }
    }

    const cleanPhone = normalizePhone(phone || '');
    const cleanEmail = sanitizeText(email, 120).toLowerCase();
    const reviewerKey = cleanPhone.length === 10 ? cleanPhone : cleanEmail;
    if (!reviewerKey) {
      return res.status(401).json({ error: 'Please sign in to write a review.' });
    }

    const verified = orders.some(
      (o) =>
        o.status === 'completed' &&
        o.items?.some((item) => item.id === product.id) &&
        ((cleanPhone.length === 10 && o.customer?.phone === cleanPhone) ||
          (cleanEmail && o.customer?.email?.toLowerCase() === cleanEmail))
    );
    if (!verified) {
      return res.status(403).json({
        error: 'Only verified buyers whose order is delivered (completed) can review this product.'
      });
    }

    const existing = reviewsByProductId.get(product.id) || [];
    if (existing.some((r) => r.reviewerKey && r.reviewerKey === reviewerKey)) {
      return res.status(409).json({ error: 'You have already reviewed this product.' });
    }

    const review = {
      id: ++nextReviewId,
      author: cleanAuthor,
      rating: numericRating,
      comment: cleanComment,
      photoUrl: cleanPhotoUrl,
      verified: true,
      reviewerKey,
      createdAt: new Date().toISOString()
    };

    const updated = [review, ...existing];
    reviewsByProductId.set(product.id, updated);
    const stats = buildReviewStats(updated);

    res.status(201).json({
      review,
      averageRating: stats.averageRating,
      totalReviews: stats.totalReviews
    });
  });

  app.post('/api/products/:slug/waitlist', (req, res) => {
    const product = findProductBySlug(req.params.slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const rawContact = String(req.body?.contact || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawContact)) {
      return res.status(400).json({ error: 'Please sign in with a valid account email to get notified.' });
    }
    const normalizedContact = rawContact.toLowerCase();

    const list = waitlistByProductId.get(product.id) || [];
    if (list.some((entry) => entry.contact === normalizedContact)) {
      return res.json({
        ok: true,
        alreadySubscribed: true,
        message: "You're already on the notify list for this piece."
      });
    }

    list.push({
      contact: normalizedContact,
      type: 'email',
      createdAt: new Date().toISOString()
    });
    waitlistByProductId.set(product.id, list);

    res.json({
      ok: true,
      alreadySubscribed: false,
      message: `You're on the list! We'll email ${normalizedContact} as soon as this piece restocks.`
    });
  });

  app.get('/api/events', (_req, res) => {
    res.json({ events });
  });

  app.get('/api/instagram', async (_req, res) => {
    const token = process.env.INSTAGRAM_ACCESS_TOKEN;
    const profileUrl = 'https://www.instagram.com/aapsarha/';
    const reelsUrl = 'https://www.instagram.com/aapsarha/reels/';
    if (!token) {
      return res.json({ configured: false, profileUrl, reelsUrl, items: [] });
    }
    try {
      const apiRes = await fetch(
        `https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=${encodeURIComponent(token)}`
      );
      if (!apiRes.ok) {
        return res.json({ configured: true, profileUrl, reelsUrl, items: [] });
      }
      const data = await apiRes.json();
      return res.json({
        configured: true,
        profileUrl,
        reelsUrl,
        items: Array.isArray(data.data) ? data.data : []
      });
    } catch {
      return res.json({ configured: true, profileUrl, reelsUrl, items: [] });
    }
  });

  app.post('/api/events/inquiries', (req, res) => {
    const { organizerName, contactEmail, phone, organization, venueCity, eventType, preferredDate, message } =
      req.body || {};

    if (!organizerName?.trim() || !phone?.trim() || !venueCity?.trim()) {
      return res.status(400).json({
        error: 'Organizer name, phone number, and venue/city are required.'
      });
    }

    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length !== 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' });
    }

    const inquiry = {
      id: `INQ-${1000 + inquiries.length + 1}`,
      organizerName: organizerName.trim(),
      contactEmail: (contactEmail || '').trim(),
      phone: cleanPhone,
      organization: (organization || '').trim(),
      venueCity: venueCity.trim(),
      eventType: eventType || 'Corporate Flea',
      preferredDate: preferredDate || 'Flexible',
      message: (message || '').trim(),
      createdAt: new Date().toISOString()
    };
    inquiries.push(inquiry);
    res.status(201).json({ inquiry, message: 'Event invitation received! Our Pune team will reach out shortly.' });
  });

  app.post('/api/cart/summary', (req, res) => {
    try {
      const { items, couponCode, phone } = req.body || {};
      const summary = calculateCartSummary(items, productsMap, couponCode, phone);
      res.json(summary);
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.post('/api/orders/checkout', (req, res) => {
    try {
      const { customer, shipping, items, couponCode, paymentMethod, giftNote } = req.body || {};

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Your bag is empty.' });
      }
      if (!customer?.fullName?.trim() || !customer?.phone?.trim() || !customer?.address?.trim() || !customer?.pincode?.trim()) {
        return res.status(400).json({ error: 'Full name, phone, address, and pincode are required.' });
      }
      const cleanPhone = normalizePhone(customer.phone);
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ error: 'Please provide a valid 10-digit mobile number.' });
      }
      if (!/^\d{6}$/.test(String(customer.pincode).trim())) {
        return res.status(400).json({ error: 'Please provide a valid 6-digit Indian pincode.' });
      }
      if (!['razorpay', 'phonepe', 'cod'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'Select a valid payment method (Razorpay, PhonePe, or COD).' });
      }

      const hasShipping = shipping && typeof shipping === 'object' && ['fullName', 'phone', 'address', 'city', 'state', 'pincode']
        .some((k) => String(shipping[k] || '').trim() !== '');
      let shippingAddress;
      if (hasShipping) {
        const shipPhone = normalizePhone(shipping.phone || '');
        if (!shipping.fullName?.trim() || shipPhone.length !== 10 || !shipping.address?.trim() || !/^\d{6}$/.test(String(shipping.pincode || '').trim())) {
          return res.status(400).json({ error: 'Shipping full name, 10-digit phone, address, and 6-digit pincode are required.' });
        }
        shippingAddress = {
          fullName: shipping.fullName.trim(),
          phone: shipPhone,
          address: shipping.address.trim(),
          city: (shipping.city || '').trim(),
          state: (shipping.state || 'Maharashtra').trim(),
          pincode: String(shipping.pincode).trim()
        };
      }

      const summary = calculateCartSummary(items, productsMap, couponCode, cleanPhone);
      if (couponCode && summary.couponResult && !summary.couponResult.valid) {
        return res.status(400).json({ error: summary.couponResult.message });
      }

      const cleanGiftNote = sanitizeText(giftNote, 150);
      const orderId = `AAP-${202600 + orders.length + 1}`;
      const customerPayload = {
        fullName: customer.fullName.trim(),
        email: (customer.email || '').trim(),
        phone: cleanPhone,
        address: customer.address.trim(),
        city: (customer.city || '').trim(),
        state: (customer.state || 'Maharashtra').trim(),
        pincode: String(customer.pincode).trim()
      };
      if (!shippingAddress) {
        shippingAddress = {
          fullName: customerPayload.fullName,
          phone: customerPayload.phone,
          address: customerPayload.address,
          city: customerPayload.city,
          state: customerPayload.state,
          pincode: customerPayload.pincode
        };
      }
      const order = {
        orderId,
        status: paymentMethod === 'cod' ? 'processing' : 'confirmed_test_mode',
        paymentMethod,
        canPayOnline: paymentMethod === 'cod',
        paymentReference: `${paymentMethod.toUpperCase()}_TEST_${Date.now()}`,
        customer: customerPayload,
        shippingAddress,
        giftNote: cleanGiftNote,
        tracking: {
          courierName: '',
          awbNumber: '',
          trackingUrl: ''
        },
        ...summary,
        createdAt: new Date().toISOString()
      };
      orders.push(order);

      res.status(201).json({ order });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.post('/api/orders/:orderId/pay-online', (req, res) => {
    const order = orders.find((o) => o.orderId === req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.paymentMethod !== 'cod') {
      return res.status(400).json({ error: 'Only Cash on Delivery orders can be paid online here.' });
    }
    const status = String(order.status || '').toLowerCase();
    const preDispatchStatuses = ['pending', 'processing', 'on-hold'];
    if (!preDispatchStatuses.includes(status) || (order.tracking && order.tracking.awbNumber)) {
      return res.status(400).json({ error: 'Online payment is only available before dispatch.' });
    }
    res.json({
      razorpay: {
        keyId: 'rzp_test_dev',
        razorpayOrderId: `order_dev_${Date.now()}`,
        amountPaise: Math.round(Number(order.total || 0) * 100),
        currency: 'INR',
        orderId: order.orderId,
        wcOrderId: order.orderId
      }
    });
  });

  app.post('/api/orders/verify-payment', (req, res) => {
    const { orderId, wcOrderId } = req.body || {};
    const targetId = orderId || wcOrderId;
    const order = orders.find((o) => o.orderId === targetId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.paymentMethod === 'cod') {
      order.paymentMethod = 'razorpay';
      order.canPayOnline = false;
    }
    res.json({
      verified: true,
      orderId: order.orderId,
      status: order.status,
      paymentMethod: order.paymentMethod
    });
  });

  app.get('/api/orders/:orderId', (req, res) => {
    const order = orders.find((o) => o.orderId === req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found. Try placing a test order first.' });
    }
    res.json({ order });
  });

  app.patch('/api/orders/:orderId/tracking', (req, res) => {
    const order = orders.find((o) => o.orderId === req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const { courierName, awbNumber, trackingUrl } = req.body || {};
    const cleanUrl = String(trackingUrl || '').trim();
    const safeUrl = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : '';
    order.tracking = {
      courierName: sanitizeText(courierName, 80),
      awbNumber: sanitizeText(awbNumber, 80),
      trackingUrl: safeUrl
    };
    res.json({ order });
  });

  app.get('/api/payment/config', (_req, res) => {
    res.json({
      razorpayEnabled: false,
      razorpayKeyId: '',
      codEnabled: true,
      analytics: {
        ga4Id: process.env.AAPSARHA_GA4_ID || '',
        metaPixelId: process.env.AAPSARHA_META_PIXEL_ID || ''
      }
    });
  });

  return app;
}
