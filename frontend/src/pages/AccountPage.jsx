import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { User, Package, LogOut, CheckCircle2, Heart, Trash2, RefreshCw, Truck, CreditCard } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import { api, assetUrl, sanitizePhoneInput } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import SmartImage from '../components/SmartImage';
import LoginTermsCheckbox from '../components/LoginTermsCheckbox';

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

export default function AccountPage() {
  usePageMeta({
    title: 'My Account · Aapsarha',
    description: 'Manage your Aapsarha profile, saved addresses, orders, and wishlist.'
  });
  const { user, token, orders, wishlist = [], login, updateProfile, mergeOrders, mergeWishlist, toggleWishlist, logout } = useAuthStore();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState(
    initialTab === 'wishlist' || initialTab === 'profile' ? initialTab : 'orders'
  );
  const [loginForm, setLoginForm] = useState({ fullName: '', phone: '', email: '' });
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    address: user?.address || '',
    city: user?.city || 'Pune',
    state: user?.state || 'Maharashtra',
    pincode: user?.pincode || ''
  });
  const [savedNotice, setSavedNotice] = useState('');
  const [syncingOrders, setSyncingOrders] = useState(false);
  const [payingOrderId, setPayingOrderId] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState('');

  const syncCustomerOrders = useCallback(async (phone, authToken = token) => {
    const clean = String(phone || '').replace(/\D+/g, '').slice(-10);
    if (clean.length !== 10 || !authToken || typeof api.getCustomerOrders !== 'function') return;
    setSyncingOrders(true);
    try {
      const res = await api.getCustomerOrders(clean, authToken);
      if (Array.isArray(res?.orders)) {
        mergeOrders(res.orders);
      }
    } catch {
      // Keep local orders if backend sync endpoint is unavailable
    } finally {
      setSyncingOrders(false);
    }
  }, [mergeOrders, token]);

  useEffect(() => {
    if (user?.phone && token) {
      syncCustomerOrders(user.phone, token);
      if (import.meta.env.MODE !== 'test' && typeof api.getCustomerWishlist === 'function') {
        api.getCustomerWishlist(user.phone, token).then((res) => {
          if (Array.isArray(res?.wishlist)) {
            mergeWishlist(res.wishlist);
            const merged = useAuthStore.getState().wishlist || [];
            if (merged.length > res.wishlist.length && typeof api.saveCustomerWishlist === 'function') {
              api.saveCustomerWishlist(user.phone, merged, token).catch(() => {});
            }
          }
        }).catch(() => {});
      }
    }
  }, [user?.phone, token, syncCustomerOrders, mergeWishlist]);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setLoginError('');
    setOtpNotice('');
    const digits = loginForm.phone.replace(/\D+/g, '').slice(-10);
    const email = loginForm.email.trim().toLowerCase();
    if (!loginForm.fullName.trim() || digits.length !== 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginError('Please enter your full name, a valid 10-digit mobile number, and a valid email address.');
      return;
    }
    if (!acceptedTerms) {
      setLoginError('Please accept our Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setLoggingIn(true);
    try {
      let notice = `A 6-digit verification code has been sent to ${email}.`;
      if (import.meta.env.MODE !== 'test' && typeof api.sendCustomerOtp === 'function') {
        const res = await api.sendCustomerOtp({
          fullName: loginForm.fullName.trim(),
          phone: digits,
          email
        });
        if (res?.message) notice = res.message;
      }
      setOtpStep(true);
      setOtpNotice(notice);
    } catch (err) {
      setLoginError(err.message || 'Could not send OTP. Please check your details and try again.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLoginError('');
    const digits = loginForm.phone.replace(/\D+/g, '').slice(-10);
    const email = loginForm.email.trim().toLowerCase();
    const cleanOtp = otpCode.replace(/\D+/g, '');
    if (cleanOtp.length !== 6) {
      setLoginError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoggingIn(true);
    try {
      let authToken = 'local-session';
      let authUser = {
        fullName: loginForm.fullName.trim(),
        phone: digits,
        email
      };

      if (import.meta.env.MODE !== 'test' && typeof api.verifyCustomerOtp === 'function') {
        const res = await api.verifyCustomerOtp({
          fullName: loginForm.fullName.trim(),
          phone: digits,
          email,
          otp: cleanOtp
        });
        authToken = res?.token || '';
        if (res?.user) {
          authUser = { ...authUser, ...res.user };
        }
      }

      login({ ...authUser, token: authToken });
      setProfileForm({
        fullName: authUser.fullName || '',
        phone: digits,
        email: authUser.email || email,
        address: authUser.address || '',
        city: authUser.city || 'Pune',
        state: authUser.state || 'Maharashtra',
        pincode: authUser.pincode || ''
      });
      setOtpStep(false);
      setOtpCode('');

      if (searchParams.get('redirect') === 'bag') {
        navigate('/');
        openCart();
      }
    } catch (err) {
      setLoginError(err.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleProfileSave = (e) => {
    e.preventDefault();
    updateProfile(profileForm);
    setSavedNotice('Profile & shipping details updated.');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handlePayCodOnline = async (order) => {
    if (!order?.orderId || payingOrderId) return;
    setPaymentError('');
    setPaymentSuccess('');
    setPayingOrderId(order.orderId);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout. Please try again.');
      }
      const res = await api.createOrderOnlinePayment(order.orderId, token);
      const rzpData = res?.razorpay || res;
      if (!rzpData?.keyId || !(rzpData?.razorpayOrderId || rzpData?.orderId)) {
        throw new Error('Could not initialize online payment for this order.');
      }
      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: rzpData.keyId,
          amount: rzpData.amountPaise || rzpData.amount,
          currency: rzpData.currency || 'INR',
          name: 'Aapsarha',
          description: `Order ${order.orderId}`,
          order_id: rzpData.razorpayOrderId || rzpData.orderId,
          prefill: {
            name: user?.fullName || order.customer?.fullName || '',
            email: user?.email || order.customer?.email || '',
            contact: user?.phone || order.customer?.phone || ''
          },
          theme: { color: '#111111' },
          handler: async (response) => {
            try {
              const verifyFn = api.verifyRazorpayPayment || api.verifyPayment;
              await verifyFn({
                wcOrderId: rzpData.wcOrderId || order.wcOrderId,
                orderId: order.orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature
              });
              mergeOrders([
                {
                  ...order,
                  paymentMethod: 'razorpay',
                  status: String(order.status || '').toLowerCase() === 'pending' ? 'processing' : order.status,
                  paymentId: response.razorpay_payment_id
                }
              ]);
              setPaymentSuccess(`Payment received for order ${order.orderId}.`);
              resolve();
            } catch (verifyErr) {
              reject(verifyErr);
            }
          },
          modal: {
            ondismiss: () => reject(new Error('Payment cancelled.'))
          }
        });
        rzp.open();
      });
    } catch (err) {
      setPaymentError(err?.message || 'Could not complete online payment.');
    } finally {
      setPayingOrderId('');
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 space-y-6">
        <div className="text-center space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5A87E]">
            Aapsarha Account
          </span>
          <h1 className="font-serif-luxury text-3xl text-[#111111]">Sign In / Register</h1>
          <p className="text-xs text-[#6B6560]">
            View your purchases, saved wishlist, and save your shipping address for faster checkout.
          </p>
        </div>

        <form
          onSubmit={otpStep ? handleVerifyOtp : handleSendOtp}
          className="bg-white p-6 rounded-2xl border border-[#E8E3D8] space-y-4 text-xs"
        >
          {loginError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">
              {loginError}
            </div>
          )}

          {otpNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
              {otpNotice}
            </div>
          )}

          {!otpStep ? (
            <>
              <label className="block space-y-1">
                <span className="font-semibold">Full Name *</span>
                <input
                  required
                  value={loginForm.fullName}
                  onChange={(e) => setLoginForm({ ...loginForm, fullName: e.target.value })}
                  placeholder="Full Name"
                  className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">Mobile Number (10 digits) *</span>
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={loginForm.phone}
                  onChange={(e) => setLoginForm({ ...loginForm, phone: sanitizePhoneInput(e.target.value) })}
                  placeholder="10-digit mobile number"
                  className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">Email Address (for OTP) *</span>
                <input
                  required
                  type="email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                />
              </label>

              <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-60 active:scale-[0.99] rounded-lg text-xs font-bold uppercase tracking-widest transition-all"
              >
                {loggingIn ? 'Sending OTP...' : 'Send OTP to Email'}
              </button>
            </>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="font-semibold">Enter 6-Digit Email OTP *</span>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg text-center text-base tracking-[0.35em] font-bold focus:outline-none focus:border-[#111111]"
                />
              </label>

              <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-60 active:scale-[0.99] rounded-lg text-xs font-bold uppercase tracking-widest transition-all"
              >
                {loggingIn ? 'Verifying...' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between pt-1 text-[11px] text-[#6B6560]">
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setOtpNotice('');
                    setLoginError('');
                  }}
                  className="underline hover:text-[#111111]"
                >
                  Change Details
                </button>
                <button
                  type="button"
                  disabled={loggingIn}
                  onClick={handleSendOtp}
                  className="underline hover:text-[#111111] disabled:opacity-50"
                >
                  Resend OTP
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E3D8] pb-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[#111111] text-[#F8F6F0] flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-serif-luxury text-2xl sm:text-3xl text-[#111111]">
              Hello, {user.fullName}
            </h1>
            <p className="text-xs text-[#6B6560]">
              +91 {user.phone} {user.email ? `· ${user.email}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E8E3D8] bg-white hover:bg-[#F4F1EA] active:scale-95 text-xs font-semibold text-[#111111] transition-all self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider active:scale-95 transition-all ${
            tab === 'orders'
              ? 'bg-[#111111] text-[#F8F6F0]'
              : 'bg-white border border-[#E8E3D8] text-[#111111] hover:bg-[#F4F1EA]'
          }`}
        >
          My Purchases ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('wishlist')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider active:scale-95 transition-all ${
            tab === 'wishlist'
              ? 'bg-[#111111] text-[#F8F6F0]'
              : 'bg-white border border-[#E8E3D8] text-[#111111] hover:bg-[#F4F1EA]'
          }`}
        >
          Wishlist ({wishlist.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider active:scale-95 transition-all ${
            tab === 'profile'
              ? 'bg-[#111111] text-[#F8F6F0]'
              : 'bg-white border border-[#E8E3D8] text-[#111111] hover:bg-[#F4F1EA]'
          }`}
        >
          Profile & Details
        </button>
      </div>

      {tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#6B6560]">
              {syncingOrders ? 'Syncing your orders...' : 'Showing orders linked to your mobile number.'}
            </p>
            <button
              type="button"
              onClick={() => syncCustomerOrders(user.phone)}
              disabled={syncingOrders}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111] hover:text-[#A68758] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOrders ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          {paymentError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {paymentError}
            </div>
          )}
          {paymentSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{paymentSuccess}</span>
            </div>
          )}
          {orders.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-[#E8E3D8] text-center space-y-3">
              <Package className="w-8 h-8 text-[#C5A87E] mx-auto" />
              <p className="text-sm font-semibold text-[#111111]">No purchases yet</p>
              <p className="text-xs text-[#6B6560]">
                Orders you place will appear here with tracking and payment details.
              </p>
              <Link
                to="/shop"
                className="inline-block px-6 py-2.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg text-xs font-bold uppercase tracking-wider"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.orderId}
                className="bg-white p-5 rounded-2xl border border-[#E8E3D8] space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E3D8] pb-3">
                  <div>
                    <span className="font-bold text-sm text-[#111111]">{order.orderId}</span>
                    {order.createdAt && (
                      <span className="text-[#6B6560] ml-2">
                        · {new Date(order.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded border font-bold ${
                        String(order.status || '').toLowerCase() === 'dispatched'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-[#FAF8F5] border-[#E8E3D8] text-[#A68758] uppercase'
                      }`}
                    >
                      {String(order.status || '').toLowerCase() === 'dispatched'
                        ? 'Dispatched'
                        : order.status}
                    </span>
                    {String(order.paymentMethod || '').toLowerCase() === 'cod' &&
                      ['pending', 'processing', 'on-hold'].includes(String(order.status || '').toLowerCase()) &&
                      !order.tracking?.awbNumber && (
                        <button
                          type="button"
                          disabled={payingOrderId === order.orderId}
                          onClick={() => handlePayCodOnline(order)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] disabled:opacity-50 font-semibold transition-colors"
                        >
                          <CreditCard className="w-3 h-3" />
                          <span>
                            {payingOrderId === order.orderId ? 'Opening Razorpay...' : 'Pay Online (UPI / Card)'}
                          </span>
                        </button>
                      )}
                    {['pending', 'failed'].includes(String(order.status || '').toLowerCase()) && order.paymentUrl && (
                      <a
                        href={order.paymentUrl}
                        className="px-2.5 py-0.5 rounded bg-[#111111] text-[#F8F6F0] font-semibold hover:bg-[#2A2825]"
                      >
                        Complete Payment →
                      </a>
                    )}
                    <Link
                      to={`/track-order?orderId=${encodeURIComponent(order.orderId)}${order.orderKey ? `&orderKey=${encodeURIComponent(order.orderKey)}` : ''}`}
                      className="text-[#111111] font-semibold underline hover:text-[#A68758]"
                    >
                      Track
                    </Link>
                  </div>
                </div>

                <div className="space-y-1">
                  {(order.items || []).map((item, idx) => (
                    <div key={`${item.id}-${idx}`} className="flex justify-between text-[#6B6560]">
                      <span>
                        {item.title} ({item.color}) × {item.quantity}
                      </span>
                      <span className="font-semibold text-[#111111]">
                        ₹{item.lineTotal ?? item.price * item.quantity}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#E8E3D8] flex justify-between font-bold text-[#111111]">
                  <span className="uppercase">Paid via {order.paymentMethod}</span>
                  <span>Total: ₹{order.total}</span>
                </div>

                {(order.tracking?.awbNumber || order.tracking?.courierName || order.tracking?.trackingUrl) && (
                  <div className="bg-[#FAF8F5] border border-[#E8E3D8] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#A68758] flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" />
                        Shipment Tracking
                      </p>
                      <p className="text-xs text-[#111111]">
                        {order.tracking.courierName && (
                          <span className="font-semibold">{order.tracking.courierName}</span>
                        )}
                        {order.tracking.courierName && order.tracking.awbNumber && ' · '}
                        {order.tracking.awbNumber && (
                          <span className="text-[#6B6560]">
                            AWB: <code className="font-mono text-[#111111]">{order.tracking.awbNumber}</code>
                          </span>
                        )}
                      </p>
                    </div>
                    {order.tracking.trackingUrl && (
                      <a
                        href={order.tracking.trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] text-[11px] font-bold uppercase tracking-wider transition-colors"
                      >
                        Track Shipment →
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'wishlist' ? (
        <div className="space-y-4">
          {wishlist.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-[#E8E3D8] text-center space-y-3">
              <Heart className="w-8 h-8 text-[#C5A87E] mx-auto" />
              <p className="text-sm font-semibold text-[#111111]">Your wishlist is empty</p>
              <p className="text-xs text-[#6B6560]">
                Tap the heart icon on any piece to save it here for later.
              </p>
              <Link
                to="/shop"
                className="inline-block px-6 py-2.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg text-xs font-bold uppercase tracking-wider"
              >
                Browse Jewelry
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {wishlist.map((w) => (
                <div
                  key={w.id}
                  className="bg-white p-3.5 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-3"
                >
                  <Link to={`/product/${w.slug}`} className="flex items-center gap-3 min-w-0 flex-1 group">
                    {w.image && (
                      <SmartImage
                        src={assetUrl(w.image)}
                        alt={w.title}
                        loading="lazy"
                        decoding="async"
                        width={112}
                        height={112}
                        wrapperClassName="w-14 h-14 rounded-lg shrink-0"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111111] group-hover:text-[#A68758] truncate">
                        {w.title}
                      </p>
                      <p className="text-xs text-[#6B6560]">₹{w.price}</p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={w.stockStatus === 'outofstock'}
                      onClick={() => addItem(w, 1)}
                      className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 text-[11px] font-bold uppercase disabled:opacity-40 transition-all"
                    >
                      + Bag
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${w.title} from wishlist`}
                      onClick={() => toggleWishlist(w)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-[#6B6560] hover:text-red-600 active:scale-90 transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleProfileSave}
          className="bg-white p-6 rounded-2xl border border-[#E8E3D8] space-y-4 text-xs"
        >
          {savedNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-semibold">Full Name</span>
              <input
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Mobile Number</span>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: sanitizePhoneInput(e.target.value) })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Email</span>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Saved Shipping Address</span>
              <input
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                placeholder="Flat / Street / Landmark"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">City</span>
              <input
                value={profileForm.city}
                onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Pincode</span>
              <input
                value={profileForm.pincode}
                onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                placeholder="6-digit pincode"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
            </label>
          </div>

          <button
            type="submit"
            className="px-6 py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 rounded-lg text-xs font-bold uppercase tracking-widest transition-all"
          >
            Save Details
          </button>
        </form>
      )}
    </div>
  );
}
