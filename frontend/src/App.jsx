import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { api } from './lib/api';
import { initAnalytics } from './lib/analytics';
import { useCartStore } from './store/useCartStore';
import AnnouncementBar from './components/AnnouncementBar';
import Navbar from './components/Navbar';
import CartDrawer from './components/CartDrawer';
import LoginModal from './components/LoginModal';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import EventsPage from './pages/EventsPage';
import PolicyPage from './pages/PolicyPage';
import TrackOrderPage from './pages/TrackOrderPage';
import AccountPage from './pages/AccountPage';
import ReelsDraftPage from './pages/ReelsDraftPage';
import NotFoundPage from './pages/NotFoundPage';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search]);
  return null;
}

function SharedBagLoader() {
  const { search, pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(search);
    const bagParam = params.get('bag');
    if (!bagParam) return;

    let parsed;
    try {
      parsed = JSON.parse(decodeURIComponent(escape(atob(bagParam))));
    } catch {
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) return;

    api
      .getProducts()
      .then((res) => {
        const byId = new Map((res.products || []).map((p) => [p.id, p]));
        const store = useCartStore.getState();
        parsed.forEach((entry) => {
          const prod = byId.get(Number(entry.id));
          if (prod) {
            store.addItem(prod, Number(entry.q) || 1, entry.c);
          }
        });
        params.delete('bag');
        const nextSearch = params.toString();
        navigate(`${pathname}${nextSearch ? `?${nextSearch}` : ''}`, { replace: true });
      })
      .catch(() => {});
  }, [search, pathname, navigate]);

  return null;
}

export function AppRoutes() {
  const location = useLocation();

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    let active = true;
    api
      .getPaymentConfig?.()
      .then((res) => {
        if (!active) return;
        if (res?.analytics) {
          initAnalytics(res.analytics);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F0] text-[#111111]">
      <ScrollToTop />
      <SharedBagLoader />
      <AnnouncementBar />
      <Navbar />
      <CartDrawer />
      <LoginModal />
      <main key={location.pathname} className="flex-1 animate-page-enter">
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/track-order" element={<TrackOrderPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/reels-preview" element={<ReelsDraftPage />} />
          <Route path="/about" element={<PolicyPage type="about" />} />
          <Route path="/policy/shipping" element={<PolicyPage type="shipping" />} />
          <Route path="/policy/returns" element={<PolicyPage type="returns" />} />
          <Route path="/policy/privacy" element={<PolicyPage type="privacy" />} />
          <Route path="/policy/terms" element={<PolicyPage type="terms" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AppRoutes />
    </BrowserRouter>
  );
}
