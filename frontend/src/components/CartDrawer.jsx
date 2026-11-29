import { Link } from 'react-router-dom';
import { X, Trash2, ShoppingBag } from 'lucide-react';
import { useCartStore, computeTotals } from '../store/useCartStore';
import FreeShippingBar from './FreeShippingBar';

export default function CartDrawer() {
  const { items, isOpen, closeCart, updateQuantity, removeItem, discount } = useCartStore();
  if (!isOpen) return null;

  const { subtotal, shipping, total } = computeTotals(items, discount);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div
        role="dialog"
        aria-label="Shopping Bag"
        className="w-full max-w-md bg-[#F8F6F0] h-full flex flex-col justify-between shadow-2xl border-l border-[#E8E3D8]"
      >
        <div className="p-5 border-b border-[#E8E3D8] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#111111]" />
            <h2 className="font-bold text-base tracking-tight">Your Bag</h2>
          </div>
          <button
            type="button"
            aria-label="Close Bag"
            onClick={closeCart}
            className="p-1 text-[#6B6560] hover:text-[#111111]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <FreeShippingBar subtotal={subtotal} />

          {items.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-[#6B6560]">Your bag is currently empty.</p>
              <Link
                to="/shop"
                onClick={closeCart}
                className="inline-block px-6 py-2.5 bg-[#111111] text-[#F8F6F0] text-xs font-semibold uppercase tracking-wider rounded"
              >
                Explore Collection
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.color}`}
                  className="bg-white p-3.5 rounded-xl border border-[#E8E3D8] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={closeCart}
                      className="text-sm font-bold text-[#111111] hover:text-[#A68758] block truncate"
                    >
                      {item.title}
                    </Link>
                    <p className="text-[11px] text-[#6B6560]">
                      {item.color} · ₹{item.price}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center border border-[#E8E3D8] rounded text-xs">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.title}`}
                        onClick={() => updateQuantity(item.id, item.color, item.quantity - 1)}
                        className="px-2 py-1 hover:bg-[#F8F6F0]"
                      >
                        −
                      </button>
                      <span className="px-2 font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.title}`}
                        onClick={() => updateQuantity(item.id, item.color, item.quantity + 1)}
                        className="px-2 py-1 hover:bg-[#F8F6F0]"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() => removeItem(item.id, item.color)}
                      className="p-1 text-[#6B6560] hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 bg-white border-t border-[#E8E3D8] space-y-3">
            <div className="space-y-1 text-xs text-[#6B6560]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold text-[#111111]">₹{subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-semibold text-[#111111]">
                  {shipping === 0 ? 'FREE' : `₹${shipping}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#111111] pt-2 border-t border-[#E8E3D8]">
                <span>Total</span>
                <span>₹{total}</span>
              </div>
            </div>

            <Link
              to="/checkout"
              onClick={closeCart}
              className="block w-full text-center py-3.5 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded text-xs font-bold uppercase tracking-widest transition-colors"
            >
              Proceed to Checkout →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
