import { ShieldCheck, Sparkles, Droplets, PackageCheck } from 'lucide-react';

const TRUST_ITEMS = [
  { icon: Sparkles, title: 'Anti-Tarnish', sub: 'Lasting everyday shine' },
  { icon: Droplets, title: 'Waterproof', sub: 'Safe for daily wear' },
  { icon: ShieldCheck, title: 'Stainless Steel', sub: 'Built for durability' },
  { icon: PackageCheck, title: 'Free Delivery ₹649+', sub: '₹89 flat across India' }
];

export default function TrustStrip() {
  return (
    <section className="border-b border-[#E8E3D8] bg-white py-5">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 text-center">
        {TRUST_ITEMS.map(({ icon: Icon, title, sub }) => (
          <div key={title} className="flex flex-col items-center space-y-1 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#F8F6F0] border border-[#E8E3D8] flex items-center justify-center">
              <Icon className="w-4 h-4 text-[#C5A87E]" strokeWidth={1.7} />
            </div>
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#111111] whitespace-nowrap">{title}</p>
            <p className="text-[10px] sm:text-[11px] text-[#6B6560] whitespace-nowrap">{sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
