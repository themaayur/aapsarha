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
    const product = products.find((p) => p.slug === slug || String(p.id) === slug);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const related = products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4);
    res.json({ product, related });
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
      const { customer, items, couponCode, paymentMethod } = req.body || {};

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
      if (!['razorpay', 'phonepe'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'Select a valid payment gateway (Razorpay or PhonePe).' });
      }

      const summary = calculateCartSummary(items, productsMap, couponCode, cleanPhone);
      if (couponCode && summary.couponResult && !summary.couponResult.valid) {
        return res.status(400).json({ error: summary.couponResult.message });
      }

      const orderId = `AAP-${202600 + orders.length + 1}`;
      const order = {
        orderId,
        status: 'confirmed_test_mode',
        paymentMethod,
        paymentReference: `${paymentMethod.toUpperCase()}_TEST_${Date.now()}`,
        customer: {
          fullName: customer.fullName.trim(),
          email: (customer.email || '').trim(),
          phone: cleanPhone,
          address: customer.address.trim(),
          city: (customer.city || '').trim(),
          state: (customer.state || 'Maharashtra').trim(),
          pincode: String(customer.pincode).trim()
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

  app.get('/api/orders/:orderId', (req, res) => {
    const order = orders.find((o) => o.orderId === req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found. Try placing a test order first.' });
    }
    res.json({ order });
  });

  return app;
}
