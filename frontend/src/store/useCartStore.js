import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const memoryStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

function getSafeStorage() {
  if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
    return window.localStorage;
  }
  return memoryStorage;
}

export const FREE_SHIPPING_THRESHOLD = 649;
export const FLAT_SHIPPING_FEE = 89;

export function computeTotals(items, discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const freeShippingUnlocked = subtotal >= FREE_SHIPPING_THRESHOLD;
  const shipping = items.length === 0 ? 0 : freeShippingUnlocked ? 0 : FLAT_SHIPPING_FEE;
  const amountToFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progressPercent = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  const total = Math.max(0, subtotal - discount) + shipping;

  return {
    subtotal,
    itemCount,
    shipping,
    total,
    freeShippingUnlocked,
    amountToFreeShipping,
    progressPercent
  };
}

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      couponCode: '',
      discount: 0,

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),

      addItem: (product, quantity = 1, color, options = {}) => {
        const { openDrawer = true } = options || {};
        const selectedColor = color || product.colors?.[0] || '18K Yellow Gold';
        const items = [...get().items];
        const idx = items.findIndex(
          (i) => i.id === product.id && i.color === selectedColor
        );

        if (idx >= 0) {
          items[idx] = { ...items[idx], quantity: items[idx].quantity + quantity };
        } else {
          items.push({
            id: product.id,
            slug: product.slug,
            title: product.title,
            sku: product.sku,
            price: product.price,
            category: product.category,
            image: product.image || '',
            color: selectedColor,
            quantity
          });
        }
        set({ items, isOpen: openDrawer ? true : get().isOpen });
      },

      updateQuantity: (id, color, quantity) => {
        if (quantity <= 0) {
          get().removeItem(id, color);
          return;
        }
        set({
          items: get().items.map((i) =>
            i.id === id && i.color === color ? { ...i, quantity } : i
          )
        });
      },

      removeItem: (id, color) => {
        set({
          items: get().items.filter((i) => !(i.id === id && i.color === color))
        });
      },

      applyCouponState: (couponCode, discount) => set({ couponCode, discount }),
      clearCoupon: () => set({ couponCode: '', discount: 0 }),
      clearCart: () => set({ items: [], couponCode: '', discount: 0 })
    }),
    {
      name: 'aapsarha-cart-storage',
      storage: createJSONStorage(getSafeStorage),
      partialize: (state) => ({
        items: state.items,
        couponCode: state.couponCode,
        discount: state.discount
      })
    }
  )
);
