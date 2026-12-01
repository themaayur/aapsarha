import { ShieldCheck, Sparkles, Droplets, PackageCheck } from 'lucide-react';

const TRUST_ITEMS = [
  { icon: Sparkles, title: 'Anti-Tarnish', sub: 'Designed for lasting shine' },
  { icon: Droplets, title: 'Waterproof', sub: 'Made for everyday wear' },
  { icon: ShieldCheck, title: 'Stainless Steel', sub: 'Crafted for daily durability' },
  { icon: PackageCheck, title: 'Free Shipping on ₹649+', sub: '₹89 flat delivery across India' }
];

export default function TrustStrip() {
  return (
    <section className="border-b border-[#E8E3D8] bg-white py-5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 text-center">
        {TRUST_ITEMS.map(({ icon: Icon, title, sub }) => (
          <div key={title} className="flex flex-col items-center space-y-1">
            <div className="w-9 h-9 rounded-full bg-[#F8F6F0] border border-[#E8E3D8] flex items-center justify-center">
              <Icon className="w-4 h-4 text-[#C5A87E]" strokeWidth={1.7} />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">{title}</p>
            <p className="text-[11px] text-[#6B6560]">{sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
