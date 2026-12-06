import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';

function loadRazorpayScript() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const location = useLocation();
  const buyNowItem = location.state?.buyNowItem || null;
  const isBuyNow = Boolean(buyNowItem);
  const { items: cartItems, couponCode, discount, applyCouponState, clearCoupon, clearCart } = useCartStore();
  const items = isBuyNow ? [buyNowItem] : cartItems;
  const { user, addOrder } = useAuthStore();
  const { subtotal, shipping, total } = computeTotals(items, discount);

  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    city: user?.city || 'Pune',
    state: user?.state || 'Maharashtra',
    pincode: user?.pincode || ''
  });
  const [couponInput, setCouponInput] = useState(couponCode || '');
  const [couponFeedback, setCouponFeedback] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [paymentConfig, setPaymentConfig] = useState({ razorpayEnabled: true, codEnabled: true });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  useEffect(() => {
    let active = true;
    api.getPaymentConfig?.().then((cfg) => {
      if (!active || !cfg) return;
      setPaymentConfig(cfg);
      if (!cfg.razorpayEnabled && cfg.codEnabled) {
        setPaymentMethod((prev) => (prev === 'razorpay' ? 'cod' : prev));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleApplyCoupon = async () => {
    setCouponFeedback('');
    try {
      const summary = await api.getCartSummary({
        items: items.map((i) => ({ id: i.id, quantity: i.quantity, color: i.color })),
        couponCode: couponInput,
        phone: form.phone
      });
      if (summary.couponResult?.valid) {
        applyCouponState(summary.couponResult.code, summary.couponResult.discount);
        setCouponFeedback(summary.couponResult.message);
      } else {
        clearCoupon();
        setCouponFeedback(summary.couponResult?.message || 'Invalid coupon.');
      }
    } catch (err) {
      setCouponFeedback(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.checkoutOrder({
        customer: form,
        items: items.map((i) => ({ id: i.id, quantity: i.quantity, color: i.color })),
        couponCode: couponCode || '',
        paymentMethod
      });

      if (res.requiresPayment && res.razorpay) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay checkout. Please try again.');
        }
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key: res.razorpay.keyId,
            amount: res.razorpay.amount,
            currency: res.razorpay.currency || 'INR',
            name: res.razorpay.name || 'Aapsarha',
            description: `Order ${res.order.orderId}`,
            order_id: res.razorpay.orderId,
            prefill: {
              name: form.fullName,
              email: form.email,
              contact: form.phone
            },
            theme: { color: '#111111' },
            handler: async (response) => {
              try {
                await api.verifyPayment({
                  wcOrderId: res.order.wcOrderId,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature
                });
                const paidOrder = { ...res.order, status: 'processing', paymentId: response.razorpay_payment_id };
                setConfirmedOrder(paidOrder);
                addOrder(paidOrder);
                if (!isBuyNow) clearCart();
                resolve();
              } catch (verifyErr) {
                reject(verifyErr);
              }
            },
            modal: {
              ondismiss: () => reject(new Error('Payment cancelled. Your order is saved as pending.'))
            }
          });
          rzp.open();
        });
        return;
      }

      setConfirmedOrder(res.order);
      addOrder(res.order);
      if (!isBuyNow) clearCart();
    } catch (err) {
      setError(err.message || 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white p-8 rounded-2xl border border-[#E8E3D8] text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <span className="text-xs font-bold uppercase tracking-widest text-[#C5A87E]">
            Order Confirmed (Test Mode)
          </span>
          <h1 className="font-serif-luxury text-3xl text-[#111111]">
            Thank you, {confirmedOrder.customer.fullName}!
          </h1>
          <p className="text-sm text-[#6B6560]">
            Order ID: <strong className="text-[#111111]">{confirmedOrder.orderId}</strong> · Payment via{' '}
            <strong className="uppercase">{confirmedOrder.paymentMethod}</strong>
          </p>
          <p className="text-sm font-bold text-[#111111]">Total Paid: ₹{confirmedOrder.total}</p>
          {confirmedOrder.paymentUrl && (
            <div className="pt-2">
              <a
                href={confirmedOrder.paymentUrl}
                className="inline-block px-7 py-3.5 bg-[#C5A87E] hover:bg-[#B5986E] text-[#111111] text-xs font-bold uppercase tracking-widest rounded-lg transition-all"
              >
                Complete Payment Now →
              </a>
            </div>
          )}
          <div className="pt-4 flex justify-center gap-3">
            <Link
              to={`/track-order?orderId=${encodeURIComponent(confirmedOrder.orderId)}${confirmedOrder.orderKey ? `&orderKey=${encodeURIComponent(confirmedOrder.orderKey)}` : ''}`}
              className="px-6 py-3 bg-[#111111] text-[#F8F6F0] text-xs font-bold uppercase tracking-wider rounded"
            >
              Track Order
            </Link>
            <Link
              to="/shop"
              className="px-6 py-3 border border-[#111111] text-[#111111] text-xs font-bold uppercase tracking-wider rounded"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif-luxury text-3xl">Your Bag is Empty</h1>
        <p className="text-sm text-[#6B6560]">Add some everyday pieces before checking out.</p>
        <Link
          to="/shop"
          className="inline-block px-7 py-3 bg-[#111111] text-[#F8F6F0] text-xs font-bold uppercase tracking-wider rounded"
        >
          Browse Jewelry
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-serif-luxury text-3xl text-[#111111] mb-8 border-b border-[#E8E3D8] pb-4">
        Checkout
      </h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6 bg-white p-6 rounded-2xl border border-[#E8E3D8]">
          <h2 className="font-bold text-base">Shipping Details</h2>

          {error && (
            <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Full Name *</span>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Mobile Number (10 digits) *</span>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Email (for order updates)</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Street Address *</span>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">City</span>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Pincode (6 digits) *</span>
              <input
                required
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                placeholder="412105"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-[#E8E3D8] space-y-3">
            <h2 className="font-bold text-base">Payment Gateway</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label
                className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-2.5 ${
                  paymentMethod === 'razorpay' ? 'border-2 border-[#111111] bg-[#FAF8F5]' : 'border-[#E8E3D8]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="razorpay"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                  className="accent-[#111111]"
                />
                <div>
                  <p className="font-bold">Razorpay</p>
                  <p className="text-[#6B6560]">
                    {paymentConfig.razorpayEnabled ? 'UPI, Cards, NetBanking' : 'Add keys in WP Admin'}
                  </p>
                </div>
              </label>

              {paymentConfig.codEnabled !== false && (
                <label
                  className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-2.5 ${
                    paymentMethod === 'cod' ? 'border-2 border-[#111111] bg-[#FAF8F5]' : 'border-[#E8E3D8]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="accent-[#111111]"
                  />
                  <div>
                    <p className="font-bold">Cash on Delivery</p>
                    <p className="text-[#6B6560]">Pay on delivery</p>
                  </div>
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white p-6 rounded-2xl border border-[#E8E3D8] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base">Order Summary</h2>
              {isBuyNow && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#C5A87E] text-[#A68758]">
                  Express Buy Now
                </span>
              )}
            </div>

            <div className="space-y-2.5 text-xs border-b border-[#E8E3D8] pb-4">
              {items.map((item) => (
                <div key={`${item.id}-${item.color}`} className="flex justify-between">
                  <span className="text-[#111111]">
                    {item.title} ({item.color}) × {item.quantity}
                  </span>
                  <span className="font-semibold">₹{item.price * item.quantity}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon (e.g. AAPSARHA10)"
                  className="flex-1 px-3 py-2 text-xs border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 bg-[#111111] text-[#F8F6F0] text-xs font-semibold uppercase rounded"
                >
                  Apply
                </button>
              </div>
              {couponFeedback && <p className="text-[11px] text-[#A68758]">{couponFeedback}</p>}
            </div>

            <div className="space-y-1.5 text-xs text-[#6B6560] border-t border-[#E8E3D8] pt-3">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="text-[#111111] font-semibold">₹{subtotal}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({couponCode})</span>
                  <span>-₹{discount}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="text-[#111111] font-semibold">
                  {shipping === 0 ? 'FREE' : `₹${shipping}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#111111] pt-2 border-t border-[#E8E3D8]">
                <span>Total</span>
                <span>₹{total}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50"
            >
              {submitting ? 'Processing...' : `Pay ₹${total} (Test Mode)`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
