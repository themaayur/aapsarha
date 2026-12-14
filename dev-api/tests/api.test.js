import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Aapsarha Dev API', () => {
  it('returns health status and 81 seeded products', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.productCount).toBe(81);
  });

  it('filters products by category, search, inStock, and sorts by price', async () => {
    const app = createApp();

    const neckRes = await request(app).get('/api/products?category=Necklace&inStock=true');
    expect(neckRes.status).toBe(200);
    expect(neckRes.body.products.length).toBeGreaterThan(0);
    expect(neckRes.body.products.every((p) => p.categories.includes('Necklace'))).toBe(true);
    expect(neckRes.body.products.every((p) => p.stockStatus === 'instock')).toBe(true);

    const searchRes = await request(app).get('/api/products?search=Victorian');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.products.some((p) => p.slug === 'victorian-bloom-locket')).toBe(true);

    const sortRes = await request(app).get('/api/products?sort=price_asc');
    expect(sortRes.status).toBe(200);
    const prices = sortRes.body.products.map((p) => p.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('returns product details by slug and 404 for unknown slug', async () => {
    const app = createApp();
    const res = await request(app).get('/api/products/victorian-bloom-locket');
    expect(res.status).toBe(200);
    expect(res.body.product.sku).toBe('N001');
    expect(Array.isArray(res.body.related)).toBe(true);

    const missing = await request(app).get('/api/products/non-existent-sku');
    expect(missing.status).toBe(404);
  });

  it('computes ₹89 flat shipping below ₹649 and free shipping at ₹649+', async () => {
    const app = createApp();

    const belowRes = await request(app)
      .post('/api/cart/summary')
      .send({ items: [{ id: 6304, quantity: 1 }] }); // ₹499
    expect(belowRes.status).toBe(200);
    expect(belowRes.body.subtotal).toBe(499);
    expect(belowRes.body.shipping).toBe(89);
    expect(belowRes.body.freeShippingUnlocked).toBe(false);
    expect(belowRes.body.amountToFreeShipping).toBe(150);
    expect(belowRes.body.total).toBe(588);

    const aboveRes = await request(app)
      .post('/api/cart/summary')
      .send({ items: [{ id: 6304, quantity: 2 }] }); // ₹998
    expect(aboveRes.status).toBe(200);
    expect(aboveRes.body.shipping).toBe(0);
    expect(aboveRes.body.freeShippingUnlocked).toBe(true);
    expect(aboveRes.body.amountToFreeShipping).toBe(0);
    expect(aboveRes.body.total).toBe(998);
  });

  it('validates general and phone-restricted coupons', async () => {
    const app = createApp();

    const genRes = await request(app)
      .post('/api/cart/summary')
      .send({ items: [{ id: 6304, quantity: 1 }], couponCode: 'aapsarha10' });
    expect(genRes.status).toBe(200);
    expect(genRes.body.discount).toBe(50);

    const blockedPhone = await request(app)
      .post('/api/cart/summary')
      .send({ items: [{ id: 6304, quantity: 1 }], couponCode: 'SPECIAL50', phone: '9999999999' });
    expect(blockedPhone.status).toBe(200);
    expect(blockedPhone.body.couponResult.valid).toBe(false);
    expect(blockedPhone.body.discount).toBe(0);

    const allowedPhone = await request(app)
      .post('/api/cart/summary')
      .send({ items: [{ id: 6304, quantity: 1 }], couponCode: 'SPECIAL50', phone: '+91 9373207697' });
    expect(allowedPhone.status).toBe(200);
    expect(allowedPhone.body.couponResult.valid).toBe(true);
    expect(allowedPhone.body.discount).toBe(50);
  });

  it('validates and submits event invitations', async () => {
    const app = createApp();
    const bad = await request(app).post('/api/events/inquiries').send({ organizerName: 'Test' });
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/events/inquiries').send({
      organizerName: 'Riya Sharma',
      phone: '9876543210',
      venueCity: 'Magarpatta, Pune',
      eventType: 'Corporate Flea'
    });
    expect(ok.status).toBe(201);
    expect(ok.body.inquiry.id).toMatch(/^INQ-/);
  });

  it('validates checkout fields, creates order, and retrieves it by orderId', async () => {
    const app = createApp();
    const badPincode = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi', phone: '9876543210', address: 'Baner', pincode: '411' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'razorpay'
      });
    expect(badPincode.status).toBe(400);

    const ok = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1, color: 'Pink' }],
        paymentMethod: 'phonepe'
      });
    expect(ok.status).toBe(201);
    expect(ok.body.order.orderId).toMatch(/^AAP-/);
    expect(ok.body.order.paymentMethod).toBe('phonepe');
    expect(ok.body.order.total).toBe(588);

    const lookup = await request(app).get(`/api/orders/${ok.body.order.orderId}`);
    expect(lookup.status).toBe(200);
    expect(lookup.body.order.customer.fullName).toBe('Aditi Kulkarni');
  });

  it('returns Instagram feed status cleanly when no token is configured', async () => {
    const app = createApp();
    const res = await request(app).get('/api/instagram');
    expect(res.status).toBe(200);
    expect(res.body.configured).toBe(false);
    expect(res.body.profileUrl).toContain('instagram.com/aapsarha');
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('allows product reviews only for verified buyers with completed orders and prevents duplicates', async () => {
    const app = createApp();

    const missing = await request(app).get('/api/products/unknown-piece/reviews');
    expect(missing.status).toBe(404);

    const initial = await request(app).get('/api/products/bloom-charm-necklace/reviews');
    expect(initial.status).toBe(200);
    expect(initial.body.totalReviews).toBe(3);
    expect(initial.body.averageRating).toBe(4.7);
    expect(initial.body.reviews[0]).toHaveProperty('author');

    // Guest / non-buyer rejected
    const unauth = await request(app)
      .post('/api/products/bloom-charm-necklace/reviews')
      .send({ author: 'Tara', rating: 5, comment: 'Lovely' });
    expect(unauth.status).toBe(401);

    const nonBuyer = await request(app)
      .post('/api/products/bloom-charm-necklace/reviews')
      .set('Authorization', 'Bearer test-token')
      .send({ author: 'Tara', rating: 5, comment: 'Lovely', email: 'tara@example.com', phone: '9999988888' });
    expect(nonBuyer.status).toBe(403);

    // Place a processing/pending COD order -> still not completed, so review rejected
    const productsRes = await request(app).get('/api/products?search=Bloom%20Charm%20Necklace');
    const bloom = productsRes.body.products.find((p) => p.slug === 'bloom-charm-necklace');
    const orderRes = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: {
          fullName: 'Tara',
          phone: '9876500001',
          email: 'tara@example.com',
          address: 'Baner',
          city: 'Pune',
          pincode: '411045'
        },
        items: [{ id: bloom.id, quantity: 1 }],
        paymentMethod: 'razorpay'
      });
    expect(orderRes.status).toBe(201);

    const whileProcessing = await request(app)
      .post('/api/products/bloom-charm-necklace/reviews')
      .send({ author: 'Tara', rating: 5, comment: 'In transit!', email: 'tara@example.com', phone: '9876500001' });
    expect(whileProcessing.status).toBe(403);
  });

  it('requires account email and deduplicates back-in-stock waitlist once per account', async () => {
    const app = createApp();

    const invalid = await request(app)
      .post('/api/products/victorian-bloom-locket/waitlist')
      .send({ contact: '9876543210' });
    expect(invalid.status).toBe(400);

    const firstRes = await request(app)
      .post('/api/products/victorian-bloom-locket/waitlist')
      .send({ contact: 'aditi@example.com' });
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.ok).toBe(true);
    expect(firstRes.body.alreadySubscribed).toBe(false);

    const dupRes = await request(app)
      .post('/api/products/victorian-bloom-locket/waitlist')
      .send({ contact: 'ADITI@example.com' });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.ok).toBe(true);
    expect(dupRes.body.alreadySubscribed).toBe(true);
  });

  it('sanitizes and truncates optional giftNote on checkout', async () => {
    const app = createApp();
    const longNote = '<i>Happy Anniversary!</i> ' + 'X'.repeat(180);

    const res = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'razorpay',
        giftNote: longNote
      });

    expect(res.status).toBe(201);
    expect(res.body.order.giftNote.length).toBe(150);
    expect(res.body.order.giftNote).not.toContain('<i>');
  });

  it('includes tracking object on orders and updates tracking details', async () => {
    const app = createApp();
    const created = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'razorpay'
      });

    expect(created.status).toBe(201);
    expect(created.body.order.tracking).toEqual({
      courierName: '',
      awbNumber: '',
      trackingUrl: ''
    });

    const updated = await request(app)
      .patch(`/api/orders/${created.body.order.orderId}/tracking`)
      .send({
        courierName: 'Delhivery',
        awbNumber: 'DLV987654',
        trackingUrl: 'https://www.delhivery.com/track/package/DLV987654'
      });

    expect(updated.status).toBe(200);
    expect(updated.body.order.tracking).toEqual({
      courierName: 'Delhivery',
      awbNumber: 'DLV987654',
      trackingUrl: 'https://www.delhivery.com/track/package/DLV987654'
    });

    const fetched = await request(app).get(`/api/orders/${created.body.order.orderId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.order.tracking.awbNumber).toBe('DLV987654');
  });

  it('returns payment config with analytics settings', async () => {
    const prevGa4 = process.env.AAPSARHA_GA4_ID;
    const prevPixel = process.env.AAPSARHA_META_PIXEL_ID;
    process.env.AAPSARHA_GA4_ID = 'G-TEST12345';
    process.env.AAPSARHA_META_PIXEL_ID = '1122334455';

    try {
      const app = createApp();
      const res = await request(app).get('/api/payment/config');
      expect(res.status).toBe(200);
      expect(res.body.codEnabled).toBe(true);
      expect(res.body.analytics).toEqual({
        ga4Id: 'G-TEST12345',
        metaPixelId: '1122334455'
      });
    } finally {
      if (prevGa4 === undefined) delete process.env.AAPSARHA_GA4_ID;
      else process.env.AAPSARHA_GA4_ID = prevGa4;
      if (prevPixel === undefined) delete process.env.AAPSARHA_META_PIXEL_ID;
      else process.env.AAPSARHA_META_PIXEL_ID = prevPixel;
    }
  });

  it('supports optional separate shipping address on checkout and mirrors billing when omitted', async () => {
    const app = createApp();
    const mirrored = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'cod'
      });
    expect(mirrored.status).toBe(201);
    expect(mirrored.body.order.shippingAddress.address).toBe('Baner Road');
    expect(mirrored.body.order.shippingAddress.pincode).toBe('411045');

    const separate = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        shipping: { fullName: 'Riya Sharma', phone: '9876509876', address: 'Koregaon Park', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'cod'
      });
    expect(separate.status).toBe(201);
    expect(separate.body.order.customer.address).toBe('Baner Road');
    expect(separate.body.order.shippingAddress.fullName).toBe('Riya Sharma');
    expect(separate.body.order.shippingAddress.address).toBe('Koregaon Park');
    expect(separate.body.order.shippingAddress.pincode).toBe('411001');
  });

  it('allows pre-dispatch COD pay-online and rejects after AWB dispatch', async () => {
    const app = createApp();
    const created = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'cod'
      });
    expect(created.status).toBe(201);
    const orderId = created.body.order.orderId;

    const payRes = await request(app).post(`/api/orders/${orderId}/pay-online`).send({});
    expect(payRes.status).toBe(200);
    expect(payRes.body.razorpay.orderId).toBe(orderId);
    expect(payRes.body.razorpay.amountPaise).toBeGreaterThan(0);

    const verifyRes = await request(app).post('/api/orders/verify-payment').send({ orderId });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.paymentMethod).toBe('razorpay');

    const cod2 = await request(app)
      .post('/api/orders/checkout')
      .send({
        customer: { fullName: 'Aditi Kulkarni', phone: '9876543210', address: 'Baner Road', city: 'Pune', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'cod'
      });
    const orderId2 = cod2.body.order.orderId;
    await request(app)
      .patch(`/api/orders/${orderId2}/tracking`)
      .send({ courierName: 'Delhivery', awbNumber: 'DLV112233' });

    const blockedRes = await request(app).post(`/api/orders/${orderId2}/pay-online`).send({});
    expect(blockedRes.status).toBe(400);
  });
});
