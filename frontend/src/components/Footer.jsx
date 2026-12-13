import { Link } from 'react-router-dom';
import { assetUrl } from '../lib/api';

export default function Footer() {
  return (
    <footer className="bg-[#111111] text-[#F8F6F0] py-12 border-t border-[#262422] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
        <div className="space-y-3">
          <img
            src={assetUrl('brand/logo-text-white.png')}
            alt="Aapsarha"
            className="h-8 w-auto object-contain"
          />
          <p className="text-[#AAA] leading-relaxed">
            Everyday premium jewelry. Anti-tarnish, waterproof stainless steel pieces.
          </p>
          <p className="text-[#888] text-[11px]">Pune, Maharashtra · +91 9373207697</p>
          <p className="text-[#888] text-[11px]">support@aapsarha.com</p>
        </div>

        <div className="space-y-2">
          <p className="font-bold uppercase tracking-wider text-white text-[11px]">Shop</p>
          <ul className="space-y-1.5 text-[#AAA]">
            <li><Link to="/shop" className="hover:text-[#C5A87E]">All Products</Link></li>
            <li><Link to="/shop?category=Necklace" className="hover:text-[#C5A87E]">Necklaces</Link></li>
            <li><Link to="/shop?category=Earrings" className="hover:text-[#C5A87E]">Earrings & Hoops</Link></li>
            <li><Link to="/shop?category=Chain" className="hover:text-[#C5A87E]">Chains</Link></li>
            <li><Link to="/events" className="hover:text-[#C5A87E]">Pop-Up Fleas & Invite Us</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="font-bold uppercase tracking-wider text-white text-[11px]">Support & Policies</p>
          <ul className="space-y-1.5 text-[#AAA]">
            <li><Link to="/about" className="hover:text-[#C5A87E]">About Us</Link></li>
            <li><Link to="/track-order" className="hover:text-[#C5A87E]">Track Your Order</Link></li>
            <li><Link to="/policy/shipping" className="hover:text-[#C5A87E]">Shipping Policy</Link></li>
            <li><Link to="/policy/returns" className="hover:text-[#C5A87E]">Refund & Returns</Link></li>
            <li><Link to="/policy/privacy" className="hover:text-[#C5A87E]">Privacy Policy</Link></li>
            <li><Link to="/policy/terms" className="hover:text-[#C5A87E]">Terms & Conditions</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="font-bold uppercase tracking-wider text-white text-[11px]">Stay Connected</p>
          <p className="text-[#AAA]">Follow our Pune pop-ups & new drops:</p>
          <p className="font-bold text-[#C5A87E]">Instagram: @aapsarha</p>
          <p className="text-[#888] text-[11px]">Payments: Razorpay · COD</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-[#262422] text-center text-[11px] text-[#777]">
        © {new Date().getFullYear()} Aapsarha. Everyday Premium Jewelry. All rights reserved.
      </div>
    </footer>
  );
}
