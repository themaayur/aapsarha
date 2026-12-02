import { Link } from 'react-router-dom';
import { Sparkles, Gem, Flower2, Heart } from 'lucide-react';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { assetUrl } from '../lib/api';

export function CategoryVisual({ category, className = 'w-14 h-14' }) {
  if (category === 'Chain') {
    return <Gem className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
  }
  if (category === 'Earrings') {
    return <Sparkles className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
  }
  return <Flower2 className={`${className} text-[#C5A87E]`} strokeWidth={1.25} />;
}

export default function ProductCard({ product }) {
  const addItem = useCartStore((s) => s.addItem);
  const wishlist = useAuthStore((s) => s.wishlist || []);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);
  const isSaved = wishlist.some((w) => w.id === product.id);
  const inStock = product.stockStatus === 'instock';

  return (
    <article className="bg-white rounded-xl border border-[#E8E3D8] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg group relative">
      <button
        type="button"
        aria-label={isSaved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleWishlist(product);
        }}
        className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white active:scale-90 border border-[#E8E3D8] flex items-center justify-center shadow-xs transition-all"
      >
        <Heart
          className={`w-4 h-4 transition-colors ${
            isSaved ? 'fill-[#111111] text-[#111111]' : 'text-[#6B6560]'
          }`}
        />
      </button>

      <Link to={`/product/${product.slug}`} className="block">
        <div className="relative bg-[#F4F1EA] aspect-square flex flex-col items-center justify-center overflow-hidden">
          {product.image ? (
            <img
              src={assetUrl(product.image)}
              alt={product.title}
              className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <>
              <CategoryVisual
                category={product.category}
                className="w-14 h-14 group-hover:scale-110 transition-transform duration-300"
              />
              <span className="mt-2 text-[10px] uppercase tracking-widest text-[#6B6560] font-medium">
                {product.material}
              </span>
            </>
          )}
          <span
            className={`absolute top-2.5 left-2.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
              inStock
                ? 'bg-[#111111] text-[#F8F6F0]'
                : 'bg-white text-[#6B6560] border border-[#E8E3D8]'
            }`}
          >
            {inStock ? 'In Stock' : 'Sold Out'}
          </span>
        </div>

        <div className="p-3 sm:p-4 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#C5A87E] uppercase tracking-wider">
            <span>{product.category}</span>
            <span className="text-[#6B6560] font-normal">{product.sku}</span>
          </div>
          <h3 className="font-bold text-xs sm:text-[15px] text-[#111111] line-clamp-1 tracking-tight group-hover:text-[#A68758] transition-colors">
            {product.title}
          </h3>
          {product.description && (
            <p className="hidden sm:line-clamp-2 text-xs text-[#6B6560]">{product.description}</p>
          )}
        </div>
      </Link>

      <div className="p-3 sm:p-4 pt-1 sm:pt-2 flex items-center justify-between border-t border-[#F8F6F0] gap-1.5">
        <div className="min-w-0">
          <span className="text-sm sm:text-base font-bold text-[#111111]">₹{product.price}</span>
          {product.regularPrice > product.price && (
            <span className="text-[11px] sm:text-xs text-[#6B6560] line-through ml-1">
              ₹{product.regularPrice}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={!inStock}
          onClick={() => addItem(product, 1)}
          className="px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#E8E3D8] bg-[#F8F6F0] text-[#111111] hover:bg-[#111111] hover:text-[#F8F6F0] hover:border-[#111111] active:scale-95 text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          {inStock ? '+ Add' : 'Restocking'}
        </button>
      </div>
    </article>
  );
}
