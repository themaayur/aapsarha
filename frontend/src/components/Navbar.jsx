import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShoppingBag, Menu, X, User } from 'lucide-react';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { assetUrl } from '../lib/api';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef(null);
  const navigate = useNavigate();

  useBodyScrollLock(searchOpen || mobileOpen);

  useEffect(() => {
    if (searchOpen) {
      const id = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [searchOpen]);

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      return next;
    });
  };

  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.openCart);
  const { itemCount } = computeTotals(items);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(`/shop${query.trim() ? `?search=${encodeURIComponent(query.trim())}` : ''}`);
  };

  const navLinks = [
    { label: 'Shop All', to: '/shop' },
    { label: 'Necklaces', to: '/shop?category=Necklace' },
    { label: 'Earrings', to: '/shop?category=Earrings' },
    { label: 'Chains', to: '/shop?category=Chain' },
    { label: 'Pop-Up Fleas', to: '/events', dot: true }
  ];

  return (
    <>
      {searchOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs transition-opacity duration-200"
        />
      )}

      <header
        className={`${
          searchOpen ? 'fixed top-0 inset-x-0 z-50' : 'sticky top-0 z-40'
        } bg-[#F8F6F0]/95 backdrop-blur-md border-b border-[#E8E3D8]`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center gap-1 justify-self-start min-w-0">
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileOpen(true)}
              className="xl:hidden p-2 rounded-lg text-[#111111] hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 transition-all"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Search Catalog"
              onClick={toggleSearch}
              className="xl:hidden p-2 rounded-lg text-[#111111] hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 transition-all"
            >
              <Search className="w-5 h-5" strokeWidth={1.6} />
            </button>

            <nav className="hidden xl:flex items-center gap-4 2xl:gap-5 text-[12px] font-medium tracking-wide uppercase">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="hover:text-[#A68758] transition-colors flex items-center gap-1 whitespace-nowrap"
                >
                  <span>{link.label}</span>
                  {link.dot && <span className="w-1.5 h-1.5 rounded-full bg-[#C5A87E] animate-pulse" />}
                </Link>
              ))}
            </nav>
          </div>

          <Link
            to="/"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center justify-center justify-self-center active:scale-95 transition-transform"
            aria-label="Aapsarha Home"
          >
            <img
              src={assetUrl('brand/logo-text-black.png')}
              alt="Aapsarha"
              className="h-7 sm:h-9 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-1 sm:gap-2 justify-self-end">
            <button
              type="button"
              aria-label="Search Catalog"
              onClick={toggleSearch}
              className="hidden xl:inline-flex p-2 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 transition-all"
            >
              <Search className="w-5 h-5" strokeWidth={1.6} />
            </button>

            <Link
              to="/account"
              aria-label="My Account"
              className="p-2 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 transition-all"
            >
              <User className="w-5 h-5" strokeWidth={1.6} />
            </Link>

            <button
              type="button"
              aria-label="Open Bag"
              onClick={openCart}
              className="relative p-2 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 transition-all flex items-center"
            >
              <ShoppingBag className="w-5 h-5" strokeWidth={1.6} />
              <span
                data-testid="cart-badge"
                className="absolute top-0.5 right-0.5 bg-[#111111] text-[#F8F6F0] text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold"
              >
                {itemCount}
              </span>
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-[#E8E3D8] bg-white px-4 py-3 animate-page-enter">
            <form onSubmit={handleSearch} className="max-w-2xl mx-auto flex gap-2">
              <input
                ref={searchInputRef}
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search necklaces, hoops, lockets, SKU..."
                className="flex-1 px-3.5 py-2 text-sm border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                className="px-5 py-2 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 text-xs font-semibold uppercase tracking-wider rounded-lg transition-all"
              >
                Search
              </button>
            </form>
          </div>
        )}
      </header>

      <div
        aria-hidden={!mobileOpen}
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 z-50 flex justify-start xl:hidden transition-all duration-250 ease-out ${
          mobileOpen
            ? 'bg-black/50 backdrop-blur-xs opacity-100 pointer-events-auto visible'
            : 'bg-black/0 opacity-0 pointer-events-none invisible'
        }`}
      >
        <nav
          role="dialog"
          aria-label="Mobile Navigation"
          onClick={(e) => e.stopPropagation()}
          className={`w-72 max-w-[82vw] bg-[#F8F6F0] h-full p-5 flex flex-col justify-between shadow-2xl border-r border-[#E8E3D8] transition-transform duration-250 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8E3D8]">
              <img
                src={assetUrl('brand/logo-text-black.png')}
                alt="Aapsarha"
                className="h-6 w-auto object-contain"
              />
              <button
                type="button"
                aria-label="Close Menu"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] active:scale-95 text-[#111111] transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                handleSearch(e);
                setMobileOpen(false);
              }}
              className="flex gap-1.5"
            >
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search jewelry..."
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-[#E8E3D8] rounded-lg focus:outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                aria-label="Go Search"
                className="px-3 py-2 bg-[#111111] text-[#F8F6F0] rounded-lg flex items-center justify-center"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wider">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] transition-colors flex items-center justify-between"
                >
                  <span>{link.label}</span>
                  {link.dot && <span className="w-2 h-2 rounded-full bg-[#C5A87E]" />}
                </Link>
              ))}
              <Link
                to="/account"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] transition-colors"
              >
                My Account
              </Link>
              <Link
                to="/track-order"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] transition-colors"
              >
                Track Your Order
              </Link>
              <Link
                to="/about"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-lg hover:bg-[#EDE9DF] active:bg-[#E2DDD2] transition-colors"
              >
                About Us
              </Link>
            </div>
          </div>

          <p className="text-[11px] text-[#6B6560] border-t border-[#E8E3D8] pt-3">
            Everyday Premium Jewelry
          </p>
        </nav>
      </div>
    </>
  );
}
