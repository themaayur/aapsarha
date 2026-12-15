import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { api, sanitizePhoneInput } from '../lib/api';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import LoginTermsCheckbox from './LoginTermsCheckbox';

export default function LoginModal() {
  const user = useAuthStore((s) => s.user);
  const loginModalOpen = useAuthStore((s) => s.loginModalOpen);
  const loginModalReason = useAuthStore((s) => s.loginModalReason);
  const closeLoginModal = useAuthStore((s) => s.closeLoginModal);
  const login = useAuthStore((s) => s.login);
  const mergeOrders = useAuthStore((s) => s.mergeOrders);
  const mergeWishlist = useAuthStore((s) => s.mergeWishlist);

  const isVisible = Boolean(loginModalOpen && !user);
  useBodyScrollLock(isVisible);

  const [form, setForm] = useState({ fullName: '', phone: '', email: '' });
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  if (!isVisible || typeof document === 'undefined') {
    return null;
  }

  const handleClose = () => {
    setOtpErr('');
    setOtpMsg('');
    closeLoginModal();
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setOtpErr('');
    setOtpMsg('');
    const digits = form.phone.replace(/\D+/g, '').slice(-10);
    const email = form.email.trim().toLowerCase();
    if (!form.fullName.trim() || digits.length !== 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOtpErr('Please enter your full name, a valid 10-digit mobile number, and a valid email address.');
      return;
    }
    if (!acceptedTerms) {
      setOtpErr('Please accept our Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setOtpLoading(true);
    try {
      let notice = `A 6-digit verification code has been sent to ${email}.`;
      if (import.meta.env.MODE !== 'test' && typeof api.sendCustomerOtp === 'function') {
        const res = await api.sendCustomerOtp({
          fullName: form.fullName.trim(),
          phone: digits,
          email
        });
        if (res?.message) notice = res.message;
      }
      setOtpStep(true);
      setOtpMsg(notice);
    } catch (err) {
      setOtpErr(err.message || 'Could not send OTP. Please check your details and try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setOtpErr('');
    const digits = form.phone.replace(/\D+/g, '').slice(-10);
    const email = form.email.trim().toLowerCase();
    const cleanOtp = otpCode.replace(/\D+/g, '');
    if (cleanOtp.length !== 6) {
      setOtpErr('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setOtpLoading(true);
    try {
      let sessionToken = 'local-session';
      let loggedUser = {
        fullName: form.fullName.trim(),
        phone: digits,
        email
      };

      if (import.meta.env.MODE !== 'test' && typeof api.verifyCustomerOtp === 'function') {
        const res = await api.verifyCustomerOtp({
          fullName: form.fullName.trim(),
          phone: digits,
          email,
          otp: cleanOtp
        });
        sessionToken = res?.token || '';
        if (res?.user) {
          loggedUser = { ...loggedUser, ...res.user };
        }
      }

      login({ ...loggedUser, token: sessionToken });

      if (loggedUser.phone && sessionToken && sessionToken !== 'local-session') {
        if (typeof api.getCustomerOrders === 'function') {
          api.getCustomerOrders(loggedUser.phone, sessionToken).then((oRes) => {
            if (Array.isArray(oRes?.orders) && oRes.orders.length > 0) mergeOrders(oRes.orders);
          }).catch(() => {});
        }
        if (typeof api.getCustomerWishlist === 'function') {
          api.getCustomerWishlist(loggedUser.phone, sessionToken).then((wRes) => {
            if (Array.isArray(wRes?.wishlist)) {
              mergeWishlist(wRes.wishlist);
              const merged = useAuthStore.getState().wishlist || [];
              if (merged.length > wRes.wishlist.length && typeof api.saveCustomerWishlist === 'function') {
                api.saveCustomerWishlist(loggedUser.phone, merged, sessionToken).catch(() => {});
              }
            }
          }).catch(() => {});
        }
      }

      setOtpStep(false);
      setOtpCode('');
      setOtpMsg('');
      closeLoginModal();
    } catch (err) {
      setOtpErr(err.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign In or Register"
      onClick={handleClose}
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-2xl border border-[#E8E3D8] p-6 shadow-2xl space-y-4"
      >
        <button
          type="button"
          aria-label="Close Login Modal"
          onClick={handleClose}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-[#F4F1EA] text-[#111111]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1 pr-8">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#C5A87E]">
            Aapsarha Account
          </span>
          <h2 className="font-serif-luxury text-2xl text-[#111111]">Sign In / Register</h2>
          <p className="text-xs text-[#6B6560]">
            {loginModalReason || 'Sign in with email OTP to sync your wishlist, saved address, and orders.'}
          </p>
        </div>

        <form
          onSubmit={otpStep ? handleVerifyOtp : handleSendOtp}
          className="space-y-3 text-xs"
        >
          {otpErr && (
            <p className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
              {otpErr}
            </p>
          )}
          {otpMsg && (
            <p className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium">
              {otpMsg}
            </p>
          )}

          {!otpStep ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-semibold">Full Name *</span>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Full Name"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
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
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                  placeholder="10-digit mobile number"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">Email Address (for OTP) *</span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
                />
              </label>

              <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />

              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg font-bold uppercase tracking-wider disabled:opacity-60 transition-colors"
              >
                {otpLoading ? 'Sending OTP...' : 'Send OTP to Email'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-semibold">Enter 6-Digit Email OTP *</span>
                <input
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E3D8] rounded-lg text-center text-base tracking-[0.35em] font-bold focus:outline-none focus:border-[#111111]"
                />
              </label>

              <LoginTermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} />

              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded-lg font-bold uppercase tracking-wider disabled:opacity-60 transition-colors"
              >
                {otpLoading ? 'Verifying...' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between pt-1 text-[11px] text-[#6B6560]">
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setOtpMsg('');
                    setOtpErr('');
                  }}
                  className="underline hover:text-[#111111]"
                >
                  Change Details
                </button>
                <button
                  type="button"
                  disabled={otpLoading}
                  onClick={handleSendOtp}
                  className="underline hover:text-[#111111] disabled:opacity-50"
                >
                  Resend OTP
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body
  );
}
