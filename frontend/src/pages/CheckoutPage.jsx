import { useEffect, useRef, useState } from 'react';
import LoginTermsCheckbox from '../components/LoginTermsCheckbox';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, CreditCard, Banknote, UserCheck, X, Gift, MessageCircle, Truck } from 'lucide-react';
import { api, assetUrl, sanitizePhoneInput } from '../lib/api';
import { trackEvent } from '../lib/analytics';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { usePageMeta } from '../lib/usePageMeta';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { CategoryVisual } from '../components/ProductCard';
import { buildShareBagUrl } from '../components/CartDrawer';
import SmartImage from '../components/SmartImage';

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
  usePageMeta({
    title: 'Checkout · Aapsarha',
    description: 'Complete your Aapsarha jewelry order with Razorpay or Cash on Delivery.'
  });
  const location = useLocation();
  const buyNowItem = location.state?.buyNowItem || null;
  const isBuyNow = Boolean(buyNowItem);
  const { items: cartItems, couponCode, discount, applyCouponState, clearCoupon, clearCart, syncCartWithCatalog } = useCartStore();
  const items = isBuyNow ? [buyNowItem] : cartItems;
  const { user, login, updateProfile, addOrder, mergeOrders, mergeWishlist } = useAuthStore();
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
  const [couponValid, setCouponValid] = useState(false);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [paymentConfig, setPaymentConfig] = useState({ razorpayEnabled: true, codEnabled: true });
  const [submitting, setSubmitting] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const isInputFocusedRef = useRef(false);
  isInputFocusedRef.current = isInputFocused;
  const baseViewportHeightRef = useRef(
    typeof window !== 'undefined' ? (window.visualViewport?.height || window.innerHeight) : 0
  );
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [isGift, setIsGift] = useState(false);
  const [giftNote, setGiftNote] = useState('');
  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [shippingForm, setShippingForm] = useState({
    fullName: '',
    phone: '',
    address: '',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: ''
  });

  const [showCheckoutLogin, setShowCheckoutLogin] = useState(false);
  useBodyScrollLock(showCheckoutLogin && !user);
  const [otpForm, setOtpForm] = useState({ fullName: '', phone: '', email: '' });
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      fullName: prev.fullName || user.fullName || '',
      email: user.email || prev.email || '',
      phone: user.phone || prev.phone || '',
      address: prev.address || user.address || '',
      city: prev.city || user.city || 'Pune',
      state: prev.state || user.state || 'Maharashtra',
      pincode: prev.pincode || user.pincode || ''
    }));
  }, [user]);
  const isDemoMode = import.meta.env.VITE_STATIC_MODE === 'true';
  const payLabel = submitting
    ? 'Processing...'
    : `${paymentMethod === 'cod' ? 'Place COD Order' : `Pay ₹${total}`}${isDemoMode ? ' (Demo)' : ''}`;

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

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const isTextField = (el) =>
      Boolean(el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && el.type !== 'radio');

    const onFocusIn = (e) => {
      if (isTextField(e.target)) {
        setIsInputFocused(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        if (!isTextField(document.activeElement)) {
          setIsInputFocused(false);
        }
      }, 80);
    };

    const vv = window.visualViewport;
    if (vv) {
      baseViewportHeightRef.current = Math.max(baseViewportHeightRef.current, vv.height);
    }
    const onViewportResize = () => {
      if (!vv) return;
      if (!isInputFocusedRef.current) {
        baseViewportHeightRef.current = vv.height;
        return;
      }
      if (vv.height > baseViewportHeightRef.current) {
        baseViewportHeightRef.current = vv.height;
      }
      if (baseViewportHeightRef.current > 0 && vv.height >= baseViewportHeightRef.current - 100) {
        setIsInputFocused(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    vv?.addEventListener('resize', onViewportResize);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      vv?.removeEventListener('resize', onViewportResize);
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    api.getProducts?.().then((res) => {
      if (Array.isArray(res?.products)) syncCartWithCatalog(res.products);
    }).catch(() => {});
  }, [syncCartWithCatalog]);

  const trackedCheckoutRef = useRef(false);
  useEffect(() => {
    if (trackedCheckoutRef.current || items.length === 0 || confirmedOrder) return;
    trackedCheckoutRef.current = true;
    trackEvent('InitiateCheckout', {
      value: total,
      currency: 'INR',
      num_items: items.reduce((sum, i) => sum + (Number(i.quantity) || 1), 0),
      items: items.map((i) => ({
        id: i.id,
        sku: i.sku,
        title: i.title,
        price: Number(i.price) || 0,
        quantity: Number(i.quantity) || 1
      }))
    });
  }, [items, total, confirmedOrder]);

  useEffect(() => {
    if (!confirmedOrder?.orderId) return;
    trackEvent('Purchase', {
      orderId: confirmedOrder.orderId,
      value: Number(confirmedOrder.total) || total,
      currency: 'INR',
      paymentMethod: confirmedOrder.paymentMethod,
      items: (confirmedOrder.items || items).map((i) => ({
        id: i.id,
        sku: i.sku,
        title: i.title,
        price: Number(i.price) || 0,
        quantity: Number(i.quantity) || 1
      }))
    });
  }, [confirmedOrder]);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) {
      clearCoupon();
      setCouponValid(false);
      setCouponFeedback('Enter a coupon code.');
      return;
    }
    setApplyingCoupon(true);
    setCouponFeedback('');
    try {
      const summary = await api.getCartSummary({
        items: items.map((i) => ({ id: i.id, quantity: i.quantity, color: i.color })),
        couponCode: couponInput.trim(),
        phone: form.phone
      });
      if (summary.couponResult?.valid) {
        applyCouponState(summary.couponResult.code, summary.couponResult.discount);
        setCouponValid(true);
        setCouponFeedback(summary.couponResult.message);
      } else {
        clearCoupon();
        setCouponValid(false);
        setCouponFeedback(summary.couponResult?.message || 'Invalid coupon.');
      }
    } catch (err) {
      setCouponValid(false);
      setCouponFeedback(err.message);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleCheckoutSendOtp = async (e) => {
    e.preventDefault();
    setOtpErr('');
    setOtpMsg('');
    const digits = otpForm.phone.replace(/\D+/g, '').slice(-10);
    const email = otpForm.email.trim().toLowerCase();
    if (!otpForm.fullName.trim() || digits.length !== 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOtpErr('Enter your name, 10-digit mobile number, and valid email.');
      return;
    }
    if (!acceptedTerms) {
      setOtpErr('Please accept our Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await api.sendCustomerOtp({
        fullName: otpForm.fullName.trim(),
        phone: digits,
        email
      });
      setOtpStep(true);
      setOtpMsg(res?.message || `OTP sent to ${email}.`);
    } catch (err) {
      setOtpErr(err.message || 'Could not send OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleCheckoutVerifyOtp = async (e) => {
    e.preventDefault();
    setOtpErr('');
    const digits = otpForm.phone.replace(/\D+/g, '').slice(-10);
    const email = otpForm.email.trim().toLowerCase();
    const cleanOtp = otpCode.replace(/\D+/g, '');
    if (cleanOtp.length !== 6) {
      setOtpErr('Enter the 6-digit OTP sent to your email.');
      return;
    }
    setOtpLoading(true);
    try {
      const res = await api.verifyCustomerOtp({
        fullName: otpForm.fullName.trim(),
        phone: digits,
        email,
        otp: cleanOtp
      });
      const loggedUser = res?.user || { fullName: otpForm.fullName.trim(), phone: digits, email };
      const sessionToken = res?.token || 'local-session';
      login({ ...loggedUser, token: sessionToken });
      if (loggedUser.phone && sessionToken !== 'local-session') {
        api.getCustomerOrders(loggedUser.phone, sessionToken).then((oRes) => {
          if (Array.isArray(oRes?.orders) && oRes.orders.length > 0) mergeOrders(oRes.orders);
        }).catch(() => {});
        api.getCustomerWishlist(loggedUser.phone, sessionToken).then((wRes) => {
          if (Array.isArray(wRes?.wishlist)) {
            mergeWishlist(wRes.wishlist);
            const merged = useAuthStore.getState().wishlist;
            if (merged.length > wRes.wishlist.length && typeof api.saveCustomerWishlist === 'function') {
              api.saveCustomerWishlist(loggedUser.phone, merged, sessionToken).catch(() => {});
            }
          }
        }).catch(() => {});
      }
      setForm((prev) => ({
        fullName: loggedUser.fullName || prev.fullName || '',
        phone: loggedUser.phone || digits,
        email: loggedUser.email || email,
        address: loggedUser.address || prev.address || '',
        city: loggedUser.city || prev.city || 'Pune',
        state: loggedUser.state || prev.state || 'Maharashtra',
        pincode: loggedUser.pincode || prev.pincode || ''
      }));
      setShowCheckoutLogin(false);
      setOtpStep(false);
      setOtpCode('');
    } catch (err) {
      setOtpErr(err.message || 'Invalid or expired OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const saveAddressToProfileIfNeeded = () => {
    if (!user) return;
    if (!user.address || !user.pincode || user.address !== form.address || user.pincode !== form.pincode) {
      updateProfile({
        fullName: form.fullName,
        email: form.email || user.email,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode
      });
    }
  };

  const hasOutOfStock = items.some((i) => i.stockStatus === 'outofstock');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (hasOutOfStock) {
      setError('One or more items in your bag are out of stock. Please remove them to continue.');
      return;
    }
    let shippingPayload;
    if (!sameAsBilling) {
      const shipPhoneDigits = shippingForm.phone.replace(/\D+/g, '').slice(-10);
      const shipPincode = shippingForm.pincode.trim();
      if (
        !shippingForm.fullName.trim() ||
        shipPhoneDigits.length !== 10 ||
        !shippingForm.address.trim() ||
        !shippingForm.city.trim() ||
        !shippingForm.state.trim() ||
        !/^\d{6}$/.test(shipPincode)
      ) {
        setError('Please enter a complete shipping address, 10-digit mobile number, and 6-digit pincode.');
        return;
      }
      shippingPayload = {
        fullName: shippingForm.fullName.trim(),
        phone: shipPhoneDigits,
        address: shippingForm.address.trim(),
        city: shippingForm.city.trim(),
        state: shippingForm.state.trim(),
        pincode: shipPincode
      };
    }
    setError('');
    setSubmitting(true);
    const trimmedGiftNote = isGift ? giftNote.trim().slice(0, 150) : '';
    try {
      const res = await api.checkoutOrder({
        customer: form,
        ...(shippingPayload ? { shipping: shippingPayload } : {}),
        items: items.map((i) => ({ id: i.id, quantity: i.quantity, color: i.color })),
        couponCode: couponCode || '',
        paymentMethod,
        giftNote: trimmedGiftNote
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
                const paidOrder = {
                  ...res.order,
                  status: 'processing',
                  paymentId: response.razorpay_payment_id,
                  giftNote: res.order?.giftNote ?? trimmedGiftNote
                };
                setConfirmedOrder(paidOrder);
                addOrder(paidOrder);
                saveAddressToProfileIfNeeded();
                if (!isBuyNow) clearCart();
                resolve();
              } catch (verifyErr) {
                if (verifyErr instanceof TypeError || /fetch|network/i.test(verifyErr?.message || '')) {
                  const pendingConfirm = {
                    ...res.order,
                    status: 'payment_received_confirming',
                    paymentId: response.razorpay_payment_id,
                    giftNote: res.order?.giftNote ?? trimmedGiftNote
                  };
                  setConfirmedOrder(pendingConfirm);
                  addOrder(pendingConfirm);
                  saveAddressToProfileIfNeeded();
                  if (!isBuyNow) clearCart();
                  resolve();
                  return;
                }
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

      const finalOrder = {
        ...res.order,
        giftNote: res.order?.giftNote ?? trimmedGiftNote
      };
      setConfirmedOrder(finalOrder);
      addOrder(finalOrder);
      saveAddressToProfileIfNeeded();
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
            {isDemoMode ? 'Order Confirmed (Demo Mode)' : 'Order Confirmed'}
          </span>
          <h1 className="font-serif-luxury text-3xl text-[#111111]">
            Thank you, {confirmedOrder.customer.fullName}!
          </h1>
          <p className="text-sm text-[#6B6560]">
            Order ID: <strong className="text-[#111111]">{confirmedOrder.orderId}</strong> · Payment via{' '}
            <strong className="uppercase">{confirmedOrder.paymentMethod}</strong>
          </p>
          {confirmedOrder.orderKey && (
            <p className="text-xs text-[#6B6560]">
              Order Key (for tracking): <code className="px-2 py-0.5 bg-[#FAF8F5] border border-[#E8E3D8] rounded text-[#111111] font-mono">{confirmedOrder.orderKey}</code>
            </p>
          )}
          <p className="text-sm font-bold text-[#111111]">Total Paid: ₹{confirmedOrder.total}</p>
          {confirmedOrder.giftNote && (
            <div className="max-w-md mx-auto text-left bg-[#FAF8F5] border border-[#E8E3D8] rounded-xl p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A68758] flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" /> Gift Note
              </p>
              <p className="text-xs text-[#111111] whitespace-pre-wrap break-words">
                {confirmedOrder.giftNote}
              </p>
            </div>
          )}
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
          <div className="pt-2">
            <a
              href={`https://wa.me/919373207697?text=${encodeURIComponent(`Hi Aapsarha, I need help with my order ${confirmedOrder.orderId}.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#6B6560] hover:text-[#111111] underline underline-offset-4 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
              Need help with your order? Chat on WhatsApp
            </a>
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-24 md:pb-10">
      <h1 className="font-serif-luxury text-3xl text-[#111111] mb-6 border-b border-[#E8E3D8] pb-4">
        Checkout
      </h1>

      {!user && (
        <div className="mb-6 bg-[#FAF8F5] border border-[#E8E3D8] rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-[#A68758] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-[#111111]">
                  Already a customer?
                </p>
                <p className="text-[11px] text-[#6B6560]">
                  Login to autofill, or register to save details for next time.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCheckoutLogin(true)}
              className="shrink-0 px-4 py-2 rounded-lg border border-[#111111] bg-white hover:bg-[#111111] hover:text-[#F8F6F0] text-xs font-bold uppercase tracking-wider text-[#111111] transition-colors"
            >
              Login / Register
            </button>
          </div>
        </div>
      )}

      {showCheckoutLogin &&
        !user &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Login or Register"
            onClick={() => setShowCheckoutLogin(false)}
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-white rounded-2xl border border-[#E8E3D8] p-6 shadow-2xl space-y-4"
            >
              <button
                type="button"
                aria-label="Close Login Popup"
                onClick={() => setShowCheckoutLogin(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-[#F4F1EA] text-[#111111]"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-1 pr-8">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#C5A87E]">
                  Aapsarha Account
                </span>
                <h2 className="font-serif-luxury text-2xl text-[#111111]">Login / Register</h2>
                <p className="text-xs text-[#6B6560]">
                  Login to autofill your saved address, or register to save details for next time.
                </p>
              </div>

              <form
                onSubmit={otpStep ? handleCheckoutVerifyOtp : handleCheckoutSendOtp}
                className="space-y-3 text-xs"
              >
                {otpErr && <p className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">{otpErr}</p>}
                {otpMsg && <p className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium">{otpMsg}</p>}
                {!otpStep ? (
                  <div className="space-y-3">
                    <input
                      required
                      value={otpForm.fullName}
                      onChange={(e) => setOtpForm({ ...otpForm, fullName: e.target.value })}
                      placeholder="Full Name *"
                      className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                    />
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[0-9]{10}"
                      value={otpForm.phone}
                      onChange={(e) => setOtpForm({ ...otpForm, phone: sanitizePhoneInput(e.target.value) })}
                      placeholder="10-digit Mobile *"
                      className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                    />
                    <input
                      required
                      type="email"
                      value={otpForm.email}
                      onChange={(e) => setOtpForm({ ...otpForm, email: e.target.value })}
                      placeholder="Email for OTP *"
                      className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                    />
                    <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />
                    <button
                      type="submit"
                      disabled={otpLoading}
                      className="w-full py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg font-bold uppercase tracking-wider disabled:opacity-60"
                    >
                      {otpLoading ? 'Sending...' : 'Send OTP'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg text-center text-base tracking-[0.3em] font-bold focus:outline-none focus:border-[#111111]"
                    />
                    <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />
                    <button
                      type="submit"
                      disabled={otpLoading}
                      className="w-full py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg font-bold uppercase tracking-wider disabled:opacity-60"
                    >
                      {otpLoading ? 'Verifying...' : 'Verify & Autofill'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpStep(false)}
                      className="block w-full text-center text-[11px] underline text-[#6B6560]"
                    >
                      Edit details
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>,
          document.body
        )}

      <form
        id="checkout-form"
        onSubmit={handleSubmit}
        onFocusCapture={(e) => {
          if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.target.type !== 'radio') {
            setIsInputFocused(true);
          }
        }}
        onBlurCapture={() => {
          setTimeout(() => {
            const active = document.activeElement;
            const stillTyping =
              active &&
              ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) &&
              active.type !== 'radio';
            if (!stillTyping) setIsInputFocused(false);
          }, 80);
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-8"
      >
        <div className="lg:col-span-7 space-y-6 bg-white p-6 rounded-2xl border border-[#E8E3D8]">
          <h2 className="font-serif-luxury text-xl text-[#111111]">Shipping Details</h2>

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
                placeholder="Full Name"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Mobile Number (10 digits) *</span>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Email *</span>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Street Address *</span>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street address"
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
                placeholder="6-digit pincode"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-[#E8E3D8] space-y-4">
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sameAsBilling}
                onChange={(e) => setSameAsBilling(e.target.checked)}
                className="w-4 h-4 accent-[#111111] rounded"
              />
              <span className="font-semibold text-[#111111]">
                Shipping address is same as billing address
              </span>
            </label>

            {!sameAsBilling && (
              <div className="space-y-3 pt-1">
                <h3 className="font-serif-luxury text-lg text-[#111111]">Shipping Address</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold">Full Name *</span>
                    <input
                      required
                      value={shippingForm.fullName}
                      onChange={(e) => setShippingForm({ ...shippingForm, fullName: e.target.value })}
                      placeholder="Full Name"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Mobile Number (10 digits) *</span>
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[0-9]{10}"
                      value={shippingForm.phone}
                      onChange={(e) => setShippingForm({ ...shippingForm, phone: sanitizePhoneInput(e.target.value) })}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold">Street Address *</span>
                    <input
                      required
                      value={shippingForm.address}
                      onChange={(e) => setShippingForm({ ...shippingForm, address: e.target.value })}
                      placeholder="Street address"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">City *</span>
                    <input
                      required
                      value={shippingForm.city}
                      onChange={(e) => setShippingForm({ ...shippingForm, city: e.target.value })}
                      placeholder="City"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">State *</span>
                    <input
                      required
                      value={shippingForm.state}
                      onChange={(e) => setShippingForm({ ...shippingForm, state: e.target.value })}
                      placeholder="State"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold">Pincode (6 digits) *</span>
                    <input
                      required
                      value={shippingForm.pincode}
                      onChange={(e) => setShippingForm({ ...shippingForm, pincode: e.target.value })}
                      placeholder="6-digit pincode"
                      className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#E8E3D8] space-y-3">
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isGift}
                onChange={(e) => setIsGift(e.target.checked)}
                className="w-4 h-4 accent-[#111111] rounded"
              />
              <Gift className="w-4 h-4 text-[#A68758] shrink-0" />
              <span className="font-semibold text-[#111111]">
                Sending as a gift? Add a free note
              </span>
            </label>
            {isGift && (
              <div className="space-y-1">
                <textarea
                  rows={3}
                  maxLength={150}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value.slice(0, 150))}
                  placeholder="Write your gift message here..."
                  aria-label="Gift note"
                  className="w-full px-3 py-2.5 text-xs border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111] resize-none"
                />
                <div className="flex justify-end text-[11px] text-[#6B6560]">
                  <span>{giftNote.length}/150</span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#E8E3D8] space-y-3">
            <h2 className="font-serif-luxury text-xl text-[#111111]">Payment Methods</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label
                className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-3 ${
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
                <div className="w-8 h-8 rounded-lg bg-[#072654]/10 text-[#072654] flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold">Razorpay</p>
                  <p className="text-[#6B6560]">
                    {paymentConfig.razorpayEnabled ? 'UPI, Cards, NetBanking' : 'Add keys in WP Admin'}
                  </p>
                </div>
              </label>

              {paymentConfig.codEnabled !== false && (
                <label
                  className={`p-3.5 rounded-xl border cursor-pointer flex items-center gap-3 ${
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
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </div>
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
              <h2 className="font-serif-luxury text-xl text-[#111111]">Order Summary</h2>
              {isBuyNow && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#C5A87E] text-[#A68758]">
                  Express Buy Now
                </span>
              )}
            </div>

            <div className="space-y-2.5 border-b border-[#E8E3D8] pb-4">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.color}`}
                  className="bg-[#FAF8F5] p-3 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-lg bg-[#F4F1EA] overflow-hidden flex items-center justify-center shrink-0">
                      {item.image ? (
                        <SmartImage
                          src={assetUrl(item.image)}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          width={96}
                          height={96}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <CategoryVisual category={item.category} className="w-6 h-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-bold text-[#111111] block truncate">
                        {item.title}
                      </span>
                      <p className="text-[11px] text-[#6B6560]">
                        {item.color} · Qty {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[#111111] shrink-0">
                    ₹{item.price * item.quantity}
                  </span>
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
                  disabled={applyingCoupon}
                  className="px-4 py-2 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 disabled:opacity-60 text-xs font-semibold uppercase rounded transition-all"
                >
                  {applyingCoupon ? 'Applying...' : 'Apply'}
                </button>
              </div>
              {couponFeedback && (
                <p
                  className={`text-[11px] font-medium ${
                    couponValid ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {couponFeedback}
                </p>
              )}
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
              <p className="flex items-start gap-1.5 text-[11px] text-[#6B6560] bg-[#FAF8F5] border border-[#E8E3D8] rounded-lg px-2.5 py-1.5">
                <Truck className="w-3.5 h-3.5 text-[#A68758] shrink-0 mt-0.5" />
                <span>Processed in 1 to 2 days · Reaches you within a week based on your location.</span>
              </p>
              <div className="flex justify-between text-base font-bold text-[#111111] pt-2 border-t border-[#E8E3D8]">
                <span>Total</span>
                <span>₹{total}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="hidden md:block w-full py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50"
            >
              {payLabel}
            </button>

            <div className="text-center pt-1">
              <a
                href={`https://wa.me/919373207697?text=${encodeURIComponent(
                  `Hi Aapsarha, I need help with my order at checkout.\n\nMy Bag: ${buildShareBagUrl(items)}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#6B6560] hover:text-[#111111] underline underline-offset-4 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                Need help with your order? Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </form>

      {/* Mobile Fixed Checkout Bar (phones <768px; hides while typing in inputs, unhides on blur) */}
      <div
        data-testid="mobile-checkout-bar"
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E8E3D8] px-4 py-3 shadow-[0_-4px_20px_rgba(17,17,17,0.08)] transition-transform duration-200 ${
          isInputFocused ? 'translate-y-full pointer-events-none' : 'translate-y-0'
        }`}
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="shrink-0 leading-tight">
            <p className="text-[10px] uppercase tracking-wider text-[#6B6560]">Total Payable</p>
            <p className="text-base font-bold text-[#111111]">₹{total}</p>
          </div>
          <button
            type="submit"
            form="checkout-form"
            disabled={submitting}
            className="shrink-0 py-3 px-6 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded text-xs font-bold uppercase tracking-widest whitespace-nowrap transition-colors disabled:opacity-50"
          >
            {payLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
