import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { usePageMeta } from '../lib/usePageMeta';

export default function NotFoundPage() {
  usePageMeta({
    title: 'Page Not Found — Aapsarha',
    description: 'The page you are looking for may have moved or is no longer available.'
  });
  return (
    <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
      <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#A68758]">404</span>
      <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">
        Page not found
      </h1>
      <p className="text-sm text-[#6B6560]">
        The page you are looking for may have moved or is no longer available.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#111111] hover:bg-[#2A2825] text-[#F8F6F0] text-xs font-bold uppercase tracking-widest rounded-lg transition-colors"
        >
          Explore Collection <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          to="/"
          className="px-6 py-3 bg-white border border-[#E8E3D8] hover:bg-[#F4F1EA] text-[#111111] text-xs font-bold uppercase tracking-widest rounded-lg transition-colors"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
