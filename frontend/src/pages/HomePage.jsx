import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, ArrowRight } from 'lucide-react';
import { api, assetUrl } from '../lib/api';
import TrustStrip from '../components/TrustStrip';
import ProductCard from '../components/ProductCard';

export default function HomePage() {
  const [featured, setFeatured] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getProducts({ featured: 'true', limit: 8 }),
      api.getEvents()
    ])
      .then(([prodData, evtData]) => {
        if (!active) return;
        setFeatured(prodData.products || []);
        setEvents((evtData.events || []).slice(0, 2));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <section className="border-b border-[#E8E3D8] bg-[#F4F1EA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C5A87E]/15 border border-[#C5A87E]/30 text-xs font-semibold text-[#A68758] uppercase tracking-wider">
              ✦ Everyday Anti-Tarnish Collection
            </span>

            <h1 className="font-serif-luxury text-4xl sm:text-5xl lg:text-6xl text-[#111111] leading-[1.12] tracking-tight">
              Everyday Elegance,
              <br />
              <span className="italic font-normal">Eternal Shine.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#6B6560] max-w-lg mx-auto lg:mx-0 leading-relaxed">
              Crafted with 316L surgical stainless steel & 18K gold PVD plating. Designed for Monday meetings and weekend celebrations — sweatproof, waterproof, and tarnish-free.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
              <Link
                to="/shop"
                className="px-8 py-3.5 rounded bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] transition-colors text-xs font-bold uppercase tracking-widest w-full sm:w-auto text-center"
              >
                Explore Collection
              </Link>
              <Link
                to="/events"
                className="px-7 py-3.5 rounded border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-[#F8F6F0] transition-colors text-xs font-bold uppercase tracking-widest w-full sm:w-auto text-center"
              >
                Pune Pop-Up Fleas
              </Link>
            </div>

            <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-5 text-xs text-[#6B6560]">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 text-[#C5A87E] fill-[#C5A87E]" />
                <span className="font-bold text-[#111111]">4.9 / 5</span>
                <span>Pune Flea Favorite</span>
              </div>
              <span className="text-[#D0C8B8]">|</span>
              <span>✦ Non-Tarnish Everyday Wear</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-[#E8E3D8] shadow-xl bg-white aspect-[16/10]">
              <img
                src={assetUrl('brand/hero-banner.webp')}
                alt="Aapsarha Everyday Premium Jewelry"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-md py-2.5 px-4 rounded-xl border border-[#E8E3D8] shadow-md flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#111111] text-[#F8F6F0] flex items-center justify-center text-xs">
                  ✦
                </span>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-[#A68758] font-bold">
                    Best Seller
                  </p>
                  <p className="text-xs font-bold text-[#111111]">Victorian Bloom Locket · ₹499</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <TrustStrip />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 border-b border-[#E8E3D8] pb-5 gap-4">
          <div>
            <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
              Handcrafted Everyday Luxury
            </span>
            <h2 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111] mt-1">
              Featured Best Sellers
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#111111] hover:text-[#C5A87E]"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 rounded-xl bg-white border border-[#E8E3D8] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      <section className="bg-[#F4F1EA] border-t border-b border-[#E8E3D8] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center space-y-2 mb-10">
            <span className="text-[11px] font-bold tracking-widest uppercase text-[#C5A87E]">
              Experience Aapsarha Offline
            </span>
            <h2 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">
              Pop-Up Flea Markets & Exhibitions
            </h2>
            <p className="text-sm text-[#6B6560]">
              We regularly pop up at IT parks, corporate campuses, and residential societies across Pune.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {events.map((evt) => (
              <div
                key={evt.id}
                className="bg-white p-6 rounded-xl border border-[#E8E3D8] space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#F8F6F0] border border-[#E8E3D8] text-[#A68758]">
                    Past Event {evt.code}
                  </span>
                  <span className="text-xs text-[#6B6560]">{evt.date}</span>
                </div>
                <h3 className="font-bold text-base text-[#111111]">{evt.venue}</h3>
                <p className="text-xs text-[#6B6560]">{evt.highlights}</p>
              </div>
            ))}

            <div className="bg-[#111111] text-[#F8F6F0] p-6 rounded-xl flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#C5A87E]">
                  Host Aapsarha
                </span>
                <h3 className="font-serif-luxury text-xl font-bold">
                  Invite Us To Your Event
                </h3>
                <p className="text-xs text-[#D0C8B8]">
                  Planning a corporate flea, gated-community bazaar, or college fest? Book an Aapsarha pop-up booth.
                </p>
              </div>
              <Link
                to="/events#invite"
                className="block text-center w-full py-2.5 rounded bg-[#C5A87E] text-[#111111] font-bold text-xs uppercase tracking-wider hover:bg-[#D4AF37] transition-colors"
              >
                Invite Us Now →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
