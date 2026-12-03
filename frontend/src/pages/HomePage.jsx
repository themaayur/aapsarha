import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api, assetUrl, prefetchCatalog } from '../lib/api';
import TrustStrip from '../components/TrustStrip';
import ProductCard from '../components/ProductCard';
import InstagramFeed from '../components/InstagramFeed';
import SmartImage from '../components/SmartImage';

const QUICK_CATEGORIES = ['All', 'Necklace', 'Earrings', 'Chain'];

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
        prefetchCatalog();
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
      <section className="border-b border-[#E8E3D8] bg-[#F4F1EA] py-6 sm:py-10 lg:py-16 lg:min-h-[76vh] flex items-center">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-4 sm:space-y-5 text-center lg:text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#A68758]">
              Everyday Premium Jewelry
            </p>

            <h1 className="font-serif-luxury text-[2.1rem] sm:text-5xl lg:text-[3.5rem] text-[#111111] leading-[1.1] tracking-tight">
              Everyday Elegance,
              <br />
              <span className="italic font-normal">Eternal Shine.</span>
            </h1>

            <p className="text-sm sm:text-base lg:text-[17px] text-[#6B6560] max-w-md mx-auto lg:mx-0 leading-relaxed">
              Premium, anti-tarnish, waterproof pieces designed for effortless beauty and lasting wear.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                to="/shop"
                className="px-7 py-3.5 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-[0.98] transition-all text-xs font-bold uppercase tracking-widest w-full sm:w-auto text-center"
              >
                Explore Collection
              </Link>
              <Link
                to="/events"
                className="px-7 py-3.5 rounded-lg border border-[#111111] bg-white/80 hover:bg-[#111111] hover:text-[#F8F6F0] active:scale-[0.98] text-[#111111] transition-all text-xs font-bold uppercase tracking-widest w-full sm:w-auto text-center"
              >
                Pune Pop-Up Fleas
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative rounded-2xl overflow-hidden border border-[#E8E3D8] shadow-xl bg-[#F4F1EA] aspect-video">
              <SmartImage
                src={assetUrl('brand/hero-banner.webp')}
                alt="Aapsarha Everyday Premium Jewelry"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                width={1280}
                height={720}
                className="w-full h-full object-contain"
              />
              <Link
                to="/product/bloom-charm-necklace"
                className="group absolute bottom-3 left-3 right-3 sm:right-auto bg-white/95 hover:bg-white hover:-translate-y-0.5 hover:shadow-xl hover:border-[#C5A87E] active:scale-[0.98] backdrop-blur-md py-2.5 px-4 rounded-xl border border-[#E8E3D8] shadow-md flex items-center justify-between sm:justify-start gap-3 transition-all duration-300"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#111111] group-hover:bg-[#A68758] text-[#F8F6F0] flex items-center justify-center text-xs shrink-0 transition-colors">
                    ✦
                  </span>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-[#A68758] font-bold">
                      Featured Piece
                    </p>
                    <p className="text-xs font-bold text-[#111111] group-hover:text-[#A68758] transition-colors">Bloom Charm Necklace · ₹499</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#111111] group-hover:translate-x-0.5 shrink-0 transition-transform" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <TrustStrip />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 border-b border-[#E8E3D8] pb-4 gap-4">
          <div>
            <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
              Wear It. Love It. Repeat.
            </span>
            <h2 className="font-serif-luxury text-2xl sm:text-4xl text-[#111111] mt-1">
              Featured Collection
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#111111] hover:text-[#A68758] transition-colors"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-4 mb-4">
          {QUICK_CATEGORIES.map((cat) => (
            <Link
              key={cat}
              to={cat === 'All' ? '/shop' : `/shop?category=${encodeURIComponent(cat)}`}
              className="px-4 py-1.5 rounded-full border border-[#E8E3D8] bg-white hover:bg-[#111111] hover:text-[#F8F6F0] hover:border-[#111111] active:scale-95 text-xs font-semibold text-[#111111] whitespace-nowrap transition-all"
            >
              {cat === 'All' ? 'All Pieces' : cat}
            </Link>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-64 sm:h-80 rounded-xl bg-white border border-[#E8E3D8] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      <section className="bg-[#F4F1EA] border-t border-b border-[#E8E3D8] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center space-y-2 mb-10">
            <span className="text-[11px] font-bold tracking-widest uppercase text-[#C5A87E]">
              Experience Aapsarha Offline
            </span>
            <h2 className="font-serif-luxury text-2xl sm:text-4xl text-[#111111]">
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
                className="block text-center w-full py-2.5 rounded-lg bg-[#C5A87E] text-[#111111] font-bold text-xs uppercase tracking-wider hover:bg-[#D4AF37] active:scale-[0.98] transition-all"
              >
                Invite Us Now →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <InstagramFeed />
    </div>
  );
}
