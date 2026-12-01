import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShoppingBag, Menu, X } from 'lucide-react';
import { useCartStore, computeTotals } from '../store/useCartStore';
import { assetUrl } from '../lib/api';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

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
      <header className="sticky top-0 z-40 bg-[#F8F6F0]/95 backdrop-blur-md border-b border-[#E8E3D8]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 grid grid-cols-3 items-center">
          <div className="flex items-center justify-self-start">
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#EFECE4] hover:bg-[#E2DDD2] active:bg-[#D5CFC2] active:scale-95 text-[#111111] transition-all"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav className="hidden lg:flex items-center gap-5 text-[12px] font-medium tracking-wide uppercase">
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
            className="flex items-center justify-center gap-2 justify-self-center active:scale-95 transition-transform"
            aria-label="Aapsarha Home"
          >
            <img
              src={assetUrl('brand/logo-icon-star.png')}
              alt=""
              className="h-7 w-7 sm:h-9 sm:w-9 rounded-full object-contain shrink-0"
            />
            <img
              src={assetUrl('brand/logo-text-black.png')}
              alt="Aapsarha"
              className="h-6 sm:h-8 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 justify-self-end">
            <button
              type="button"
              aria-label="Search Catalog"
              onClick={() => setSearchOpen((v) => !v)}
              className="p-2 rounded-lg hover:bg-[#EFECE4] active:bg-[#E2DDD2] active:scale-95 transition-all"
            >
              <Search className="w-5 h-5" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              aria-label="Open Bag"
              onClick={openCart}
              className="relative p-2 rounded-lg hover:bg-[#EFECE4] active:bg-[#E2DDD2] active:scale-95 transition-all flex items-center"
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
          <div className="border-t border-[#E8E3D8] bg-white px-4 py-3">
            <form onSubmit={handleSearch} className="max-w-2xl mx-auto flex gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search necklaces, hoops, lockets, SKU..."
                className="flex-1 px-3.5 py-2 text-sm border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                className="px-5 py-2 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 text-xs font-semibold uppercase tracking-wider rounded transition-all"
              >
                Search
              </button>
            </form>
          </div>
        )}
      </header>

      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-start lg:hidden"
        >
          <nav
            role="dialog"
            aria-label="Mobile Navigation"
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[82vw] bg-[#F8F6F0] h-full p-5 flex flex-col justify-between shadow-2xl border-r border-[#E8E3D8]"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E8E3D8]">
                <div className="flex items-center gap-2">
                  <img
                    src={assetUrl('brand/logo-icon-star.png')}
                    alt=""
                    className="h-7 w-7 rounded-full object-contain"
                  />
                  <span className="font-bold text-sm uppercase tracking-wider">Menu</span>
                </div>
                <button
                  type="button"
                  aria-label="Close Menu"
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg bg-[#EFECE4] hover:bg-[#E2DDD2] active:scale-95 text-[#111111] transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wider">
                {navLinks.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2.5 rounded-lg hover:bg-[#EFECE4] active:bg-[#E2DDD2] transition-colors flex items-center justify-between"
                  >
                    <span>{link.label}</span>
                    {link.dot && <span className="w-2 h-2 rounded-full bg-[#C5A87E]" />}
                  </Link>
                ))}
                <Link
                  to="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2.5 rounded-lg hover:bg-[#EFECE4] active:bg-[#E2DDD2] transition-colors"
                >
                  Track Your Order
                </Link>
                <Link
                  to="/about"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2.5 rounded-lg hover:bg-[#EFECE4] active:bg-[#E2DDD2] transition-colors"
                >
                  About Us
                </Link>
              </div>
            </div>

            <p className="text-[11px] text-[#6B6560] border-t border-[#E8E3D8] pt-3">
              Everyday Premium Jewelry · Pune
            </p>
          </nav>
        </div>
      )}
    </>
  );
}
