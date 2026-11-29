import { ShieldCheck, Sparkles, Droplets, PackageCheck } from 'lucide-react';

const TRUST_ITEMS = [
  { icon: ShieldCheck, title: '316L Stainless Steel', sub: 'Surgical-grade durability & hygiene' },
  { icon: Sparkles, title: '18K Gold PVD Plating', sub: '10x thicker real gold bonding' },
  { icon: Droplets, title: 'Water & Sweat Proof', sub: 'Gym, shower & pool friendly' },
  { icon: PackageCheck, title: 'Free Shipping on ₹649+', sub: '₹89 flat delivery across India' }
];

export default function TrustStrip() {
  return (
    <section className="border-b border-[#E8E3D8] bg-white py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
        {TRUST_ITEMS.map(({ icon: Icon, title, sub }) => (
          <div key={title} className="flex flex-col items-center space-y-1.5">
            <div className="w-10 h-10 rounded-full bg-[#F8F6F0] border border-[#E8E3D8] flex items-center justify-center">
              <Icon className="w-5 h-5 text-[#C5A87E]" strokeWidth={1.7} />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">{title}</p>
            <p className="text-[11px] text-[#6B6560]">{sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
