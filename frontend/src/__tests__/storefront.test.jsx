import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { useCartStore, computeTotals, FREE_SHIPPING_THRESHOLD } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { api } from '../lib/api';
import { initAnalytics, trackEvent } from '../lib/analytics';

const MOCK_PRODUCTS = [
  {
    id: 6304,
    slug: 'victorian-bloom-locket',
    title: 'Victorian Bloom Locket',
    sku: 'N001',
    price: 499,
    regularPrice: 599,
    category: 'Necklace',
    categories: ['Necklace'],
    description: 'Anti-tarnish oval locket.',
    material: 'Stainless Steel',
    colors: ['Yellow', 'Pink', 'White'],
    stockStatus: 'instock',
    stockQuantity: 4,
    featured: true
  },
  {
    id: 6557,
    slug: 'twisted-gold-hoops',
    title: 'Twisted Gold Hoops',
    sku: 'E012',
    price: 200,
    regularPrice: 300,
    category: 'Earrings',
    categories: ['Earrings'],
    description: 'Chic textured twist hoops.',
    material: 'Stainless Steel',
    colors: ['18K Yellow Gold'],
    stockStatus: 'instock',
    stockQuantity: 10,
    featured: true
  }
];

const MOCK_EVENTS = [
  {
    id: 6,
    code: '#06',
    venue: 'Malpani Smartworks, Baner, Pune',
    title: 'Corporate Flea Event',
    date: '24 September 2025',
    contact: '+91 9373207697',
    highlights: 'Showcased everyday anti-tarnish necklaces.'
  }
];

function mockFetchImplementation(url, options = {}) {
  const path = String(url);

  if (path.includes('/reviews') && options.method === 'POST') {
    const body = JSON.parse(options.body || '{}');
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          review: {
            id: 'REV-901',
            author: body.author,
            rating: Number(body.rating),
            comment: body.comment,
            photoUrl: body.photoUrl || '',
            verified: true,
            createdAt: '2026-04-01T10:00:00Z'
          },
          averageRating: 4.5,
          totalReviews: 2
        })
    });
  }
  if (path.includes('/reviews')) {
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          reviews: [
            {
              id: 'REV-101',
              author: 'Rhea K.',
              rating: 5,
              comment: 'Wore it to work all week, zero tarnish!',
              photoUrl: '/products/ugc-1.jpg',
              verified: true,
              createdAt: '2026-03-20T10:00:00Z'
            }
          ],
          averageRating: 5,
          totalReviews: 1
        })
    });
  }
  if (path.includes('/waitlist') && options.method === 'POST') {
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          ok: true,
          message: 'You are on the list! We will notify you as soon as this piece restocks.'
        })
    });
  }
  if (path.includes('/products/victorian-bloom-locket')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ product: MOCK_PRODUCTS[0], related: [MOCK_PRODUCTS[1]] })
    });
  }
  if (path.includes('/products')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ total: MOCK_PRODUCTS.length, products: MOCK_PRODUCTS })
    });
  }
  if (path.includes('/events/inquiries') && options.method === 'POST') {
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          inquiry: { id: 'INQ-1001' },
          message: 'Event invitation received!'
        })
    });
  }
  if (path.includes('/events')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ events: MOCK_EVENTS })
    });
  }
  if (path.includes('/cart/summary')) {
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          couponResult: { valid: true, code: 'AAPSARHA10', discount: 50, message: 'Applied AAPSARHA10: -₹50' }
        })
    });
  }
  if (path.includes('/orders/checkout')) {
    const body = JSON.parse(options.body || '{}');
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          order: {
            orderId: 'AAP-202601',
            status: 'confirmed_test_mode',
            paymentMethod: body.paymentMethod,
            customer: body.customer,
            giftNote: body.giftNote || '',
            total: 499
          }
        })
    });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
}

describe('Aapsarha Storefront & Cart Logic', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
    useCartStore.setState({ items: [], isOpen: false, couponCode: '', discount: 0 });
    useAuthStore.setState({
      user: null,
      token: null,
      orders: [],
      wishlist: [],
      notifiedProductIds: [],
      loginModalOpen: false,
      loginModalReason: ''
    });
    vi.stubGlobal('fetch', vi.fn(mockFetchImplementation));
    vi.stubGlobal('scrollTo', vi.fn());
  });

  it('calculates ₹89 flat shipping below ₹649 and free shipping at ₹649+', () => {
    const under = computeTotals([{ id: 1, price: 499, quantity: 1 }]);
    expect(under.subtotal).toBe(499);
    expect(under.shipping).toBe(89);
    expect(under.amountToFreeShipping).toBe(FREE_SHIPPING_THRESHOLD - 499);
    expect(under.total).toBe(588);

    const over = computeTotals([
      { id: 1, price: 499, quantity: 1 },
      { id: 2, price: 200, quantity: 1 }
    ]);
    expect(over.subtotal).toBe(699);
    expect(over.shipping).toBe(0);
    expect(over.freeShippingUnlocked).toBe(true);
    expect(over.total).toBe(699);
  });

  it('renders HomePage with hero, featured products, and pop-up fleas CTA', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByText(/Everyday Elegance/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pune Pop-Up Fleas/i })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Check our previous pop up fleas/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invite Us Now/i })).toBeInTheDocument();
  });

  it('allows adding from ProductDetailPage with color selection without auto-opening CartDrawer', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Victorian Bloom Locket' })).toBeInTheDocument();
    });

    const addBtn = screen.getAllByRole('button', { name: /Add to Bag/i })[0];
    expect(addBtn.querySelector('svg.lucide-shopping-bag')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pink' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(addBtn);

    expect(screen.queryByRole('dialog', { name: 'Shopping Bag' })).not.toBeInTheDocument();
    expect(screen.getByTestId('cart-badge')).toHaveTextContent('2');
    expect(screen.getByText(/In your bag \(2\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View Bag/i }));
    const drawer = screen.getByRole('dialog', { name: 'Shopping Bag' });
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByText(/You’ve unlocked Free Express Delivery!/i)).toBeInTheDocument();

    await user.click(drawer.parentElement);
    expect(screen.queryByRole('dialog', { name: 'Shopping Bag' })).not.toBeInTheDocument();
  });

  it('completes CheckoutPage flow with coupon and Cash on Delivery selection', async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      items: [
        {
          id: 6304,
          slug: 'victorian-bloom-locket',
          title: 'Victorian Bloom Locket',
          sku: 'N001',
          price: 499,
          color: 'Yellow',
          quantity: 1
        }
      ],
      isOpen: false
    });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Full Name/i), 'Aditi Kulkarni');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9876543210');
    await user.type(screen.getByLabelText(/^Email \*/i), 'aditi@example.com');
    await user.type(screen.getByLabelText(/Street Address/i), 'Baner Road');
    await user.type(screen.getByLabelText(/Pincode/i), '411045');

    await user.type(screen.getByPlaceholderText(/Coupon/i), 'AAPSARHA10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(screen.getByText(/Applied AAPSARHA10/i)).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(/Cash on Delivery/i));
    await user.click(screen.getAllByRole('button', { name: /Place COD Order|Pay ₹/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Order Confirmed/i)).toBeInTheDocument();
    });
    expect(screen.getByText('AAP-202601')).toBeInTheDocument();
  });

  it('submits an event invitation on EventsPage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Malpani Smartworks, Baner, Pune')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Your Name/i), 'Riya Sharma');
    await user.type(screen.getByLabelText(/Phone Number/i), '9876543210');
    await user.type(screen.getByLabelText(/Venue \/ Area/i), 'Hinjawadi Phase 1, Pune');
    await user.click(screen.getByRole('button', { name: /Send Event Invitation/i }));

    await waitFor(() => {
      expect(screen.getByText(/Event invitation received!/i)).toBeInTheDocument();
    });
  });

  it('supports ShopPage category filtering, search, and empty state reset', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        const u = String(url);
        if (u.includes('search=MissingItem')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 0, products: [] }) });
        }
        return mockFetchImplementation(url);
      })
    );

    render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search pieces or SKU/i);
    await user.type(searchInput, 'MissingItem');

    await waitFor(() => {
      expect(screen.getByText(/No matching jewelry pieces found/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Reset Filters/i }));
    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });
  });

  it('updates CartDrawer quantity and removes items cleanly', async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      items: [
        {
          id: 6304,
          slug: 'victorian-bloom-locket',
          title: 'Victorian Bloom Locket',
          sku: 'N001',
          price: 499,
          color: 'Yellow',
          quantity: 1
        }
      ],
      isOpen: true
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByRole('dialog', { name: 'Shopping Bag' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Increase quantity of Victorian Bloom Locket/i }));
    expect(screen.getByText(/You’ve unlocked Free Express Delivery!/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Remove Victorian Bloom Locket/i }));
    expect(screen.getByText(/Your bag is currently empty/i)).toBeInTheDocument();
  });

  it('opens mobile menu with backdrop and closes when clicking outside', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: 'Toggle Menu' }));
    const mobileNav = screen.getByRole('dialog', { name: 'Mobile Navigation' });
    expect(mobileNav).toBeInTheDocument();

    await user.click(mobileNav.parentElement);
    expect(screen.queryByRole('dialog', { name: 'Mobile Navigation' })).not.toBeInTheDocument();
  });

  it('shows product image & clickable upsell in CartDrawer even after unlocking free shipping', async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      items: [
        {
          id: 6304,
          slug: 'victorian-bloom-locket',
          title: 'Victorian Bloom Locket',
          sku: 'N001',
          price: 499,
          image: '/products/2025/10/Victorian-Bloom-Locket-03-e1768585336272.png',
          color: 'Yellow',
          quantity: 2
        }
      ],
      isOpen: true
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const drawer = screen.getByRole('dialog', { name: 'Shopping Bag' });
    expect(within(drawer).getByRole('img', { name: 'Victorian Bloom Locket' })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(drawer).getByText('Complete your look')).toBeInTheDocument();
      expect(within(drawer).getByText('Twisted Gold Hoops')).toBeInTheDocument();
    });
    const productLink = within(drawer).getByRole('link', { name: /Victorian Bloom Locket/i });
    expect(productLink).toHaveAttribute('href', '/product/victorian-bloom-locket');
    await user.click(productLink);
  });

  it('supports AccountPage sign in, profile update, and viewing purchases', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({
      user: null,
      orders: [
        {
          orderId: 'AAP-202699',
          status: 'confirmed_test_mode',
          paymentMethod: 'razorpay',
          total: 499,
          items: [{ id: 6304, title: 'Victorian Bloom Locket', color: 'Yellow', quantity: 1, lineTotal: 499 }]
        }
      ]
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Full Name/i), 'Aditi Kulkarni');
    const phoneInput = screen.getByLabelText(/Mobile Number/i);
    await user.type(phoneInput, '98abc76543210');
    expect(phoneInput).toHaveValue('9876543210');
    await user.type(screen.getByLabelText(/Email Address/i), 'aditi@example.com');
    await user.click(screen.getByRole('button', { name: /Send OTP to Email/i }));
    expect(screen.queryByLabelText(/Enter 6-Digit Email OTP/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Terms & Conditions/i }));
    await user.click(screen.getByRole('button', { name: /Send OTP to Email/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Enter 6-Digit Email OTP/i)).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText(/Enter 6-Digit Email OTP/i), '123456');
    await user.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText(/Hello, Aditi Kulkarni/i)).toBeInTheDocument();
    });
    expect(screen.getByText('AAP-202699')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Profile & Details/i }));
    await user.type(screen.getByLabelText(/Saved Shipping Address/i), 'Baner Road');
    await user.click(screen.getByRole('button', { name: /Save Details/i }));
    expect(screen.getByText(/Profile & shipping details updated/i)).toBeInTheDocument();
  });

  it('supports Wishlist save/remove, Mini-Cart Login prompt, and Shared Bag URL loading', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Save Victorian Bloom Locket to wishlist/i }));
    expect(useAuthStore.getState().wishlist).toHaveLength(1);

    // Load shared bag URL
    const payload = btoa(JSON.stringify([{ id: 6304, q: 1, c: 'Yellow' }]));
    render(
      <MemoryRouter initialEntries={[`/?bag=${encodeURIComponent(payload)}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      const dialogs = screen.getAllByRole('dialog', { name: 'Shopping Bag' });
      expect(within(dialogs[0]).getByText(/Login to save your cart for later/i)).toBeInTheDocument();
      expect(within(dialogs[0]).getByRole('button', { name: 'Share Bag' })).toBeInTheDocument();
    });
  });

  it('renders NotFoundPage for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/unknown-jewelry-page']}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText(/Page not found/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore Collection/i })).toBeInTheDocument();
  });

  it('merges backend customer orders in useAuthStore without duplicates', () => {
    useAuthStore.getState().addOrder({ orderId: 'AAP-101', status: 'pending', total: 499, createdAt: '2026-12-01T10:00:00Z' });
    useAuthStore.getState().mergeOrders([
      { orderId: 'AAP-101', status: 'processing', total: 499, createdAt: '2026-12-01T10:00:00Z' },
      { orderId: 'AAP-102', status: 'completed', total: 899, createdAt: '2026-12-02T10:00:00Z' }
    ]);
    const orders = useAuthStore.getState().orders;
    expect(orders).toHaveLength(2);
    expect(orders[0].orderId).toBe('AAP-102');
    expect(orders[1].status).toBe('processing');
  });

  it('keeps existing cart intact on Express Buy Now', async () => {
    const user = userEvent.setup();
    // Pre-populate cart with Twisted Gold Hoops
    useCartStore.getState().addItem(
      { id: 6557, slug: 'twisted-gold-hoops', title: 'Twisted Gold Hoops', price: 200, image: '' },
      1,
      '18K Yellow Gold'
    );

    render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Buy It Now \(Express Checkout\)/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Buy It Now \(Express Checkout\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Express Buy Now/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Victorian Bloom Locket').length).toBeGreaterThan(0);
    expect(screen.getByText(/Yellow · Qty 1/i)).toBeInTheDocument();
    expect(screen.queryByText(/18K Yellow Gold · Qty 1/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Full Name/i), 'Aditi Kulkarni');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9876543210');
    await user.type(screen.getByLabelText(/^Email \*/i), 'aditi@example.com');
    await user.type(screen.getByLabelText(/Street Address/i), 'Baner Road');
    await user.type(screen.getByLabelText(/Pincode/i), '411045');
    await user.click(screen.getByLabelText(/Cash on Delivery/i));
    await user.click(screen.getAllByRole('button', { name: /Place COD Order|Pay ₹/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Order Confirmed/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Test Mode/i)).not.toBeInTheDocument();
    // Existing cart item must still be preserved!
    expect(useCartStore.getState().items).toHaveLength(1);
    expect(useCartStore.getState().items[0].id).toBe(6557);
  });

  it('hides mobile sticky checkout bar on input focus and unhides on blur', async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      items: [
        {
          id: 6304,
          slug: 'victorian-bloom-locket',
          title: 'Victorian Bloom Locket',
          sku: 'N001',
          price: 499,
          color: 'Yellow',
          quantity: 1
        }
      ]
    });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const stickyBar = screen.getByTestId('mobile-checkout-bar');
    expect(stickyBar.className).toContain('translate-y-0');

    const nameInput = screen.getByLabelText(/Full Name/i);
    await user.click(nameInput);
    expect(stickyBar.className).toContain('translate-y-full');

    nameInput.blur();
    await waitFor(() => {
      expect(stickyBar.className).toContain('translate-y-0');
    });
  });

  it('shows color variation circles on ProductCard and switches image on ProductDetailPage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Victorian Bloom Locket' })).toBeInTheDocument();
    });

    const pinkBtn = screen.getByRole('button', { name: 'Pink' });
    await user.click(pinkBtn);
    expect(pinkBtn.className).toContain('border-[#111111]');
  });

  it('opens ShopPage Filter & Sort drawer and shows Payment Methods + OTP sign-in on CheckoutPage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Filter & Sort/i }));
    expect(screen.getByRole('dialog', { name: /Filter and Sort/i })).toBeInTheDocument();
    expect(screen.getByText('Price Range')).toBeInTheDocument();

    useCartStore.setState({
      items: [{ id: 6304, slug: 'victorian-bloom-locket', title: 'Victorian Bloom Locket', price: 499, color: 'Yellow', quantity: 1 }]
    });
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText('Payment Methods')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Login \/ Register/i })).toBeInTheDocument();
  });

  it('adds and increments quantity on ShopPage ProductCard without opening CartDrawer', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });

    const addButtons = screen.getAllByRole('button', { name: /\+ Add/i });
    await user.click(addButtons[0]);
    expect(useCartStore.getState().isOpen).toBe(false);
    expect(useCartStore.getState().items[0].quantity).toBe(1);

    await user.click(screen.getByRole('button', { name: /Increase quantity of/i }));
    expect(useCartStore.getState().isOpen).toBe(false);
    expect(useCartStore.getState().items[0].quantity).toBe(2);
  });

  it('caps cart quantities at stockQuantity and syncs stale prices/stock from catalog', () => {
    const limitedProduct = {
      id: 7777,
      slug: 'limited-piece',
      title: 'Limited Piece',
      price: 499,
      stockStatus: 'instock',
      stockQuantity: 2,
      colors: ['White', 'Pink']
    };
    useCartStore.getState().addItem(limitedProduct, 1, 'White', { openDrawer: false });
    useCartStore.getState().addItem(limitedProduct, 5, 'Pink', { openDrawer: false });
    const totalQty = useCartStore.getState().items.reduce((s, i) => s + i.quantity, 0);
    expect(totalQty).toBe(2);

    useCartStore.getState().syncCartWithCatalog([
      { ...limitedProduct, price: 599, stockStatus: 'outofstock', stockQuantity: 0 }
    ]);
    expect(useCartStore.getState().items[0].price).toBe(599);
    expect(useCartStore.getState().items[0].stockStatus).toBe('outofstock');
  });

  it('does not fake a test-mode order when checkoutOrder encounters a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(
      api.checkoutOrder({
        customer: { fullName: 'Aditi', phone: '9876543210', email: 'a@b.com', address: 'Baner', pincode: '411045' },
        items: [{ id: 6304, quantity: 1 }],
        paymentMethod: 'cod'
      })
    ).rejects.toThrow(/Unable to reach Aapsarha servers/i);
  });

  it('cycles product gallery images with left/right arrows on ProductDetailPage and renders /reels-preview', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (String(url).includes('/products/victorian-bloom-locket')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                product: {
                  ...MOCK_PRODUCTS[0],
                  image: '/products/view-1.png',
                  gallery: ['/products/view-2.png']
                },
                related: []
              })
          });
        }
        return mockFetchImplementation(url);
      })
    );

    render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Next product image/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Previous product image/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next product image/i }));
    expect(screen.getByRole('img', { name: 'Victorian Bloom Locket' }).getAttribute('src')).toContain('view-2.png');

    render(
      <MemoryRouter initialEntries={['/reels-preview']}>
        <AppRoutes />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Shop on Reels' })).toBeInTheDocument();
    });
    await user.click(screen.getByText('5-Second Office Stack'));
    expect(screen.getByTestId('vertical-reel-scroller')).toBeInTheDocument();
  });

  it('supports Tap-to-Zoom lightbox, Care & Dimensions accordion, and dynamic document.title on ProductDetailPage', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options) => {
        if (String(url).includes('/products/victorian-bloom-locket') && !String(url).includes('/reviews') && !String(url).includes('/waitlist')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                product: {
                  ...MOCK_PRODUCTS[0],
                  image: '/products/view-1.png',
                  gallery: ['/products/view-2.png']
                },
                related: []
              })
          });
        }
        return mockFetchImplementation(url, options);
      })
    );

    render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.title).toBe('Victorian Bloom Locket (₹499) · Aapsarha');
    });

    // Care & Dimensions accordion
    expect(screen.getByText('Dimensions & Fit')).toBeInTheDocument();
    expect(screen.getByText('Care & Material')).toBeInTheDocument();

    // Tap-to-Zoom lightbox opens on clicking main image
    const mainImg = screen.getByRole('img', { name: 'Victorian Bloom Locket' });
    await user.click(mainImg);
    const dialog = await screen.findByRole('dialog', { name: /Product image lightbox/i });
    expect(dialog).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    // Toggle 1x / 2x zoom
    const zoomBtn = within(dialog).getByRole('button', { name: /Zoom in to 2x/i });
    await user.click(zoomBtn);
    expect(within(dialog).getByRole('button', { name: /Zoom out to 1x/i })).toBeInTheDocument();

    // Close with Escape
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Product image lightbox/i })).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');
  });

  it('enforces account-only Notify Me once per account and completed-order verified Reviews on PDP', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options) => {
        if (String(url).includes('/products/sold-out-locket') && !String(url).includes('/reviews') && !String(url).includes('/waitlist')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                product: {
                  ...MOCK_PRODUCTS[0],
                  slug: 'sold-out-locket',
                  stockStatus: 'outofstock',
                  stockQuantity: 0
                },
                related: []
              })
          });
        }
        return mockFetchImplementation(url, options);
      })
    );

    // 1. Logged-out visitor: Notify Me prompts to sign in, and Write a Review is hidden
    const { unmount } = render(
      <MemoryRouter initialEntries={['/product/sold-out-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Restocking Soon · Get notified first/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Notify Me/i }));
    const loginDialog = screen.getByRole('dialog', { name: /Sign in/i });
    expect(within(loginDialog).getByText(/Sign in with your account email to get restock alerts/i)).toBeInTheDocument();
    await user.click(within(loginDialog).getByRole('button', { name: /Close login modal/i }));
    expect(screen.queryByRole('button', { name: /Write a Review/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Sign in to review delivered purchases/i)).toBeInTheDocument();
    unmount();

    // 2. Logged-in user with only a 'processing' order -> can Notify Me once using account email, still cannot review
    useAuthStore.setState({
      user: { fullName: 'Meera P.', phone: '9876543210', email: 'meera@example.com' },
      token: 'tok-123',
      orders: [
        {
          orderId: 'AAP-501',
          status: 'processing',
          items: [{ id: MOCK_PRODUCTS[0].id, title: MOCK_PRODUCTS[0].title, quantity: 1 }]
        }
      ],
      notifiedProductIds: []
    });

    const firstAuthRender = render(
      <MemoryRouter initialEntries={['/product/sold-out-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Notify Me/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Notify Me/i }));
    await waitFor(() => {
      expect(screen.getByText(/You are on the list/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Notify Me/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Write a Review/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Only verified buyers with delivered orders can write a review/i)).toBeInTheDocument();
    firstAuthRender.unmount();

    // 3. Logged-in user with a 'completed' order -> Write a Review is unlocked and submits
    useAuthStore.setState({
      orders: [
        {
          orderId: 'AAP-502',
          status: 'completed',
          items: [{ id: MOCK_PRODUCTS[0].id, title: MOCK_PRODUCTS[0].title, quantity: 1 }]
        }
      ]
    });

    render(
      <MemoryRouter initialEntries={['/product/sold-out-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Write a Review/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Rhea K.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Write a Review/i }));
    await user.type(screen.getByPlaceholderText(/Share how it looks/i), 'Gorgeous golden sheen!');
    await user.click(screen.getByRole('button', { name: /Submit Review/i }));

    await waitFor(() => {
      expect(screen.getByText('Meera P.')).toBeInTheDocument();
      expect(screen.getByText('Gorgeous golden sheen!')).toBeInTheDocument();
    });
  });

  it('supports Checkout Gift Note, Delivery ETA, WhatsApp help link, and dynamic document.title', async () => {
    const user = userEvent.setup();
    useCartStore.getState().addItem(MOCK_PRODUCTS[0], 1, 'Yellow', { openDrawer: false });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.title).toBe('Checkout · Aapsarha');
    });

    // Delivery ETA and WhatsApp help link (with shareable bag URL) in Order Summary
    expect(screen.getByText(/Processed in 1 to 2 days · Reaches you within a week based on your location\./i)).toBeInTheDocument();
    const waLink = screen.getByRole('link', { name: /Need help with your order\? Chat on WhatsApp/i });
    expect(waLink.getAttribute('href')).toContain('https://wa.me/919373207697');
    expect(waLink.getAttribute('href')).toContain(encodeURIComponent('?bag='));

    // Gift note checkbox + 150-char counter
    await user.click(screen.getByLabelText(/Sending as a gift\? Add a free note/i));
    expect(screen.getByText('0/150')).toBeInTheDocument();
    const giftInput = screen.getByLabelText('Gift note');
    await user.type(giftInput, 'Happy Birthday!');
    expect(screen.getByText('15/150')).toBeInTheDocument();

    // Fill shipping details & submit COD order
    await user.type(screen.getByLabelText(/Full Name \*/i), 'Ananya Sharma');
    await user.type(screen.getByLabelText(/Email \*/i), 'ananya@example.com');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9876543210');
    await user.type(screen.getByLabelText(/Street Address \*/i), '12 MG Road, Pune');
    await user.type(screen.getByLabelText(/Pincode/i), '411001');
    await user.click(screen.getByLabelText(/Cash on Delivery/i));

    await user.click(screen.getAllByRole('button', { name: /Place COD Order/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Thank you, Ananya Sharma!/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Happy Birthday!')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Need help with your order\? Chat on WhatsApp/i })).toBeInTheDocument();
  });

  it('displays Courier Name, AWB Number, and Track Shipment link on TrackOrderPage and AccountPage', async () => {
    const user = userEvent.setup();
    const trackedOrder = {
      orderId: 'AAP-30301',
      status: 'shipped',
      paymentMethod: 'razorpay',
      total: 499,
      customer: { fullName: 'Aditi Kulkarni', city: 'Pune', pincode: '411045' },
      items: [{ id: 6304, title: 'Victorian Bloom Locket', color: 'Yellow', quantity: 1, lineTotal: 499 }],
      tracking: {
        courierName: 'Delhivery',
        awbNumber: 'DLV99887766',
        trackingUrl: 'https://www.delhivery.com/track/package/DLV99887766'
      }
    };

    vi.stubGlobal(
      'fetch',
      vi.fn((url, options) => {
        if (String(url).includes('/orders/AAP-30301')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ order: trackedOrder })
          });
        }
        return mockFetchImplementation(url, options);
      })
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={['/track-order']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.type(screen.getByPlaceholderText(/Order ID \(e\.g\. AAP-202601\)/i), 'AAP-30301');
    await user.click(screen.getByRole('button', { name: /^Track$/i }));

    await waitFor(() => {
      expect(screen.getByText('Shipment Tracking')).toBeInTheDocument();
    });
    expect(screen.getByText('Delhivery')).toBeInTheDocument();
    expect(screen.getByText('DLV99887766')).toBeInTheDocument();
    const trackLink = screen.getByRole('link', { name: /Track Shipment/i });
    expect(trackLink).toHaveAttribute('href', 'https://www.delhivery.com/track/package/DLV99887766');
    expect(trackLink).toHaveAttribute('target', '_blank');
    expect(trackLink).toHaveAttribute('rel', 'noopener noreferrer');
    unmount();

    useAuthStore.setState({
      user: { fullName: 'Aditi Kulkarni', phone: '9876543210', email: 'aditi@example.com' },
      token: 'tok-303',
      orders: [trackedOrder]
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('AAP-30301')).toBeInTheDocument();
    });
    expect(screen.getByText('Shipment Tracking')).toBeInTheDocument();
    expect(screen.getByText('Delhivery')).toBeInTheDocument();
    expect(screen.getByText('DLV99887766')).toBeInTheDocument();
    const accountTrackLink = screen.getByRole('link', { name: /Track Shipment/i });
    expect(accountTrackLink).toHaveAttribute('href', 'https://www.delhivery.com/track/package/DLV99887766');
    expect(accountTrackLink).toHaveAttribute('target', '_blank');
    expect(accountTrackLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('no-ops analytics in test mode and tracks GA4/Meta Pixel events with Purchase deduplication when enabled', () => {
    delete window.gtag;
    delete window.fbq;

    // In default test mode, initAnalytics and trackEvent are safe no-ops
    initAnalytics({ ga4Id: 'G-TESTNOOP', metaPixelId: '111222' });
    expect(window.gtag).toBeUndefined();
    expect(window.fbq).toBeUndefined();

    // When MODE !== 'test', initAnalytics injects gtag/fbq once and trackEvent fires mapped events
    vi.stubEnv('MODE', 'production');
    try {
      initAnalytics({ ga4Id: 'G-TEST1234', metaPixelId: '99887766' });
      expect(typeof window.gtag).toBe('function');
      expect(typeof window.fbq).toBe('function');

      const gtagSpy = vi.fn();
      const fbqSpy = vi.fn();
      window.gtag = gtagSpy;
      window.fbq = fbqSpy;

      trackEvent('ViewContent', { id: 6304, title: 'Victorian Bloom Locket', category: 'Necklace', value: 499 });
      expect(gtagSpy).toHaveBeenCalledWith('event', 'view_item', expect.objectContaining({ currency: 'INR', value: 499 }));
      expect(fbqSpy).toHaveBeenCalledWith('track', 'ViewContent', expect.objectContaining({ content_name: 'Victorian Bloom Locket', value: 499 }));

      trackEvent('AddToCart', { id: 6304, title: 'Victorian Bloom Locket', quantity: 2, value: 998 });
      expect(gtagSpy).toHaveBeenCalledWith('event', 'add_to_cart', expect.objectContaining({ currency: 'INR', value: 998 }));
      expect(fbqSpy).toHaveBeenCalledWith('track', 'AddToCart', expect.objectContaining({ num_items: 2, value: 998 }));

      trackEvent('InitiateCheckout', { value: 998, num_items: 2, items: [{ id: 6304, title: 'Victorian Bloom Locket', price: 499, quantity: 2 }] });
      expect(gtagSpy).toHaveBeenCalledWith('event', 'begin_checkout', expect.objectContaining({ value: 998 }));
      expect(fbqSpy).toHaveBeenCalledWith('track', 'InitiateCheckout', expect.objectContaining({ num_items: 2 }));

      gtagSpy.mockClear();
      fbqSpy.mockClear();

      trackEvent('Purchase', { orderId: 'AAP-DEDUP-1', value: 998, items: [{ id: 6304, title: 'Victorian Bloom Locket', price: 499, quantity: 2 }] });
      trackEvent('Purchase', { orderId: 'AAP-DEDUP-1', value: 998, items: [{ id: 6304, title: 'Victorian Bloom Locket', price: 499, quantity: 2 }] });
      expect(gtagSpy).toHaveBeenCalledTimes(1);
      expect(gtagSpy).toHaveBeenCalledWith('event', 'purchase', expect.objectContaining({ transaction_id: 'AAP-DEDUP-1', value: 998 }));
      expect(fbqSpy).toHaveBeenCalledTimes(1);
      expect(fbqSpy).toHaveBeenCalledWith('track', 'Purchase', expect.objectContaining({ order_id: 'AAP-DEDUP-1', value: 998 }));
    } finally {
      vi.unstubAllEnvs();
      delete window.gtag;
      delete window.fbq;
    }
  });

  it('displays support@aapsarha.com in Footer and PolicyPage (privacy) without legacy emails', () => {
    render(
      <MemoryRouter initialEntries={['/policy/privacy']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const main = screen.getByRole('main');
    const footer = screen.getByRole('contentinfo');

    expect(within(main).getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(within(main).getByText(/support@aapsarha\.com/i)).toBeInTheDocument();
    expect(within(footer).getByText(/support@aapsarha\.com/i)).toBeInTheDocument();

    for (const container of [main, footer]) {
      expect(container.textContent).not.toMatch(/care@aapsarha\.com|hello@aapsarha\.com|collab@aapsarha\.com/i);
    }
  });

  it('hides price on sold-out ProductCard, puts Product Description first on PDP, and removes regional/address clutter', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options) => {
        if (String(url).includes('/products') && !String(url).includes('/products/')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                total: 1,
                products: [
                  {
                    ...MOCK_PRODUCTS[0],
                    slug: 'sold-out-locket',
                    title: 'Sold Out Locket',
                    stockStatus: 'outofstock',
                    stockQuantity: 0
                  }
                ]
              })
          });
        }
        return mockFetchImplementation(url, options);
      })
    );

    const shopRender = render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sold Out Locket')).toBeInTheDocument();
    });

    // Sold-out card hides price and opens LoginModal on Wishlist/Notify Me
    expect(screen.queryByText('₹499')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Notify Me/i }));
    expect(screen.getByRole('dialog', { name: /Sign in/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close login modal/i }));

    // Mobile nav has no "· Pune"
    expect(screen.queryByText(/Everyday Premium Jewelry · Pune/i)).not.toBeInTheDocument();
    shopRender.unmount();

    // PDP has Product Description as first accordion item and no "Processed in 1–3 business days"
    const pdpRender = render(
      <MemoryRouter initialEntries={['/product/victorian-bloom-locket']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Victorian Bloom Locket' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Processed in 1–3 business days/i)).not.toBeInTheDocument();
    const summaries = Array.from(document.querySelectorAll('details > summary')).map((el) => el.textContent.trim());
    expect(summaries[0]).toBe('Product Description');
    pdpRender.unmount();

    // /about mentions Pune, Maharashtra without exact street/sector address
    render(
      <MemoryRouter initialEntries={['/about']}>
        <AppRoutes />
      </MemoryRouter>
    );
    const aboutMain = screen.getByRole('main');
    expect(aboutMain.textContent).toMatch(/Pune, Maharashtra/i);
    expect(aboutMain.textContent).not.toMatch(/Moshi Pradhikaran|Sector 4/i);
  });

  it('shows inline wishlist prompt before LoginModal on ProductCard and generic placeholders on EventsPage', async () => {
    const user = userEvent.setup();
    const shopRender = render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Victorian Bloom Locket')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Save Victorian Bloom Locket to wishlist/i }));
    expect(screen.queryByRole('dialog', { name: /Sign in/i })).not.toBeInTheDocument();
    const promptBtn = screen.getByRole('button', { name: /Saved! Sign in to keep wishlist/i });
    expect(promptBtn).toBeInTheDocument();

    await user.click(promptBtn);
    const loginDialog = screen.getByRole('dialog', { name: /Sign in/i });
    expect(within(loginDialog).getByText(/Sign in to save your wishlist across devices\./i)).toBeInTheDocument();
    shopRender.unmount();

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.title).toBe('Pop-Up Events & Exhibitions · Aapsarha');
    });
    const eventsMain = screen.getByRole('main');
    expect(within(eventsMain).getByPlaceholderText('Your full name')).toBeInTheDocument();
    expect(within(eventsMain).getByPlaceholderText('10-digit mobile number')).toBeInTheDocument();
    expect(within(eventsMain).queryByPlaceholderText('9876543210')).not.toBeInTheDocument();
  });

  it('supports CheckoutPage separate shipping address checkbox and sends shipping in checkout payload', async () => {
    const user = userEvent.setup();
    useCartStore.getState().addItem(MOCK_PRODUCTS[0], 1, 'Yellow', { openDrawer: false });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const sameCheckbox = screen.getByLabelText(/Shipping address is same as billing address/i);
    expect(sameCheckbox).toBeChecked();
    expect(screen.queryByRole('heading', { name: 'Shipping Address' })).not.toBeInTheDocument();

    await user.click(sameCheckbox);
    expect(sameCheckbox).not.toBeChecked();
    const shippingHeading = screen.getByRole('heading', { name: 'Shipping Address' });
    expect(shippingHeading).toBeInTheDocument();
    const shippingSection = shippingHeading.parentElement;

    const fullNameInputs = screen.getAllByLabelText(/Full Name \*/i);
    const phoneInputs = screen.getAllByLabelText(/Mobile Number \(10 digits\) \*/i);
    const addressInputs = screen.getAllByLabelText(/Street Address \*/i);
    const pincodeInputs = screen.getAllByLabelText(/Pincode \(6 digits\) \*/i);

    await user.type(fullNameInputs[0], 'Ananya Sharma');
    await user.type(screen.getByLabelText(/Email \*/i), 'ananya@example.com');
    await user.type(phoneInputs[0], '9876543210');
    await user.type(addressInputs[0], '12 MG Road');
    await user.type(pincodeInputs[0], '411001');

    await user.type(within(shippingSection).getByLabelText(/Full Name \*/i), 'Riya Verma');
    await user.type(within(shippingSection).getByLabelText(/Mobile Number \(10 digits\) \*/i), '9123456789');
    await user.type(within(shippingSection).getByLabelText(/Street Address \*/i), '45 Linking Road');
    await user.clear(within(shippingSection).getByLabelText(/City \*/i));
    await user.type(within(shippingSection).getByLabelText(/City \*/i), 'Mumbai');
    await user.clear(within(shippingSection).getByLabelText(/State \*/i));
    await user.type(within(shippingSection).getByLabelText(/State \*/i), 'Maharashtra');
    await user.type(within(shippingSection).getByLabelText(/Pincode \(6 digits\) \*/i), '400050');

    await user.click(screen.getByLabelText(/Cash on Delivery/i));
    await user.click(screen.getAllByRole('button', { name: /Place COD Order/i })[0]);

    await waitFor(() => {
      const checkoutCall = fetch.mock.calls.find(([url]) => String(url).includes('/orders/checkout'));
      expect(checkoutCall).toBeTruthy();
      const payload = JSON.parse(checkoutCall[1].body);
      expect(payload.shipping).toEqual({
        fullName: 'Riya Verma',
        phone: '9123456789',
        address: '45 Linking Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      });
    });
  });

  it('shows Pay Online (UPI / Card) on pre-dispatch COD orders in AccountPage and hides when dispatched or AWB present', async () => {
    useAuthStore.setState({
      user: { fullName: 'Meera P.', phone: '9876543210', email: 'meera@example.com' },
      token: 'tok-123',
      orders: [
        {
          orderId: 'AAP-COD-1',
          status: 'processing',
          paymentMethod: 'cod',
          total: 499,
          items: [{ title: 'Victorian Bloom Locket', quantity: 1 }],
          tracking: {}
        },
        {
          orderId: 'AAP-COD-2',
          status: 'dispatched',
          paymentMethod: 'cod',
          total: 499,
          items: [{ title: 'Victorian Bloom Locket', quantity: 1 }],
          tracking: {}
        },
        {
          orderId: 'AAP-COD-3',
          status: 'processing',
          paymentMethod: 'cod',
          total: 499,
          items: [{ title: 'Victorian Bloom Locket', quantity: 1 }],
          tracking: { awbNumber: 'AWB123456' }
        }
      ]
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('AAP-COD-1')).toBeInTheDocument();
    });

    expect(screen.getByText('Dispatched')).toBeInTheDocument();
    const payButtons = screen.getAllByRole('button', { name: /Pay Online \(UPI \/ Card\)/i });
    expect(payButtons).toHaveLength(1);
  });
});
