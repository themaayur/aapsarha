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
    <header className="sticky top-0 z-40 bg-[#F8F6F0]/95 backdrop-blur-md border-b border-[#E8E3D8]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <button
          type="button"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-1 text-[#111111]"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium tracking-wide uppercase">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="hover:text-[#C5A87E] transition-colors flex items-center gap-1.5"
            >
              <span>{link.label}</span>
              {link.dot && <span className="w-1.5 h-1.5 rounded-full bg-[#C5A87E] animate-pulse" />}
            </Link>
          ))}
        </nav>

        <Link to="/" className="flex items-center">
          <img
            src={assetUrl('brand/logo-text-black.png')}
            alt="Aapsarha"
            className="h-9 sm:h-11 w-auto object-contain"
          />
        </Link>

        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="Search Catalog"
            onClick={() => setSearchOpen((v) => !v)}
            className="hover:text-[#C5A87E] transition-colors p-1"
          >
            <Search className="w-5 h-5" strokeWidth={1.6} />
          </button>

          <button
            type="button"
            aria-label="Open Bag"
            onClick={openCart}
            className="relative hover:text-[#C5A87E] transition-colors p-1 flex items-center"
          >
            <ShoppingBag className="w-5 h-5" strokeWidth={1.6} />
            <span
              data-testid="cart-badge"
              className="absolute -top-1 -right-1.5 bg-[#111111] text-[#F8F6F0] text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold"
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
              className="px-5 py-2 bg-[#111111] text-[#F8F6F0] text-xs font-semibold uppercase tracking-wider rounded"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {mobileOpen && (
        <nav className="md:hidden border-t border-[#E8E3D8] bg-[#F8F6F0] px-4 py-4 flex flex-col gap-3 text-xs font-semibold uppercase tracking-wider">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-[#C5A87E]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
