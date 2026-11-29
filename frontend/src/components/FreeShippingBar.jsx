import { FREE_SHIPPING_THRESHOLD } from '../store/useCartStore';

export default function FreeShippingBar({ subtotal }) {
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  return (
    <div className="bg-white p-4 rounded-xl border border-[#E8E3D8] space-y-2">
      <div className="flex justify-between items-center text-xs gap-2">
        <span className="font-bold text-[#111111]">
          {remaining === 0
            ? 'You’ve unlocked Free Express Delivery!'
            : `Add ₹${remaining} more for Free Express Delivery`}
        </span>
        <span className="font-semibold text-[#C5A87E] shrink-0">
          ₹{subtotal} / ₹{FREE_SHIPPING_THRESHOLD}
        </span>
      </div>
      <div className="w-full bg-[#F4F1EA] h-2 rounded-full overflow-hidden border border-[#E8E3D8]">
        <div
          className="bg-[#111111] h-full rounded-full transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
