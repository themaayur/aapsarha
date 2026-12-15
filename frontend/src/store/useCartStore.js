import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { trackEvent } from '../lib/analytics';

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
  const isTestItemOnly =
    items.length > 0 &&
    items.every((item) => item?.slug === 'test-payment-1rs' || item?.sku === 'TEST-1RS');
  const freeShippingUnlocked = subtotal >= FREE_SHIPPING_THRESHOLD || isTestItemOnly;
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
        if (!product || product.stockStatus === 'outofstock') return;
        const { openDrawer = true } = options || {};
        const selectedColor = color || product.colors?.[0] || '18K Yellow Gold';
        const maxStock = Number(product.stockQuantity) > 0 ? Number(product.stockQuantity) : 10;
        const items = [...get().items];
        const totalExistingForProduct = items
          .filter((i) => i.id === product.id)
          .reduce((sum, i) => sum + i.quantity, 0);
        const remaining = Math.max(0, maxStock - totalExistingForProduct);
        if (remaining <= 0) return;

        const addQty = Math.min(quantity, remaining);
        const idx = items.findIndex(
          (i) => i.id === product.id && i.color === selectedColor
        );

        if (idx >= 0) {
          items[idx] = {
            ...items[idx],
            quantity: items[idx].quantity + addQty,
            stockQuantity: maxStock,
            stockStatus: product.stockStatus || 'instock'
          };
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
            stockQuantity: maxStock,
            stockStatus: product.stockStatus || 'instock',
            quantity: addQty
          });
        }
        set({ items, isOpen: openDrawer ? true : get().isOpen });
        trackEvent('AddToCart', {
          id: product.id,
          sku: product.sku,
          title: product.title,
          category: product.category,
          color: selectedColor,
          quantity: addQty,
          value: (Number(product.price) || 0) * addQty,
          currency: 'INR'
        });
      },

      updateQuantity: (id, color, quantity) => {
        if (quantity <= 0) {
          get().removeItem(id, color);
          return;
        }
        const currentItems = get().items;
        const target = currentItems.find((i) => i.id === id && i.color === color);
        const maxStock = Number(target?.stockQuantity) > 0 ? Number(target.stockQuantity) : 10;
        const otherColorQty = currentItems
          .filter((i) => i.id === id && i.color !== color)
          .reduce((sum, i) => sum + i.quantity, 0);
        const capped = Math.min(quantity, Math.max(1, maxStock - otherColorQty));

        set({
          items: currentItems.map((i) =>
            i.id === id && i.color === color ? { ...i, quantity: capped } : i
          )
        });
      },

      syncCartWithCatalog: (products = []) => {
        if (!Array.isArray(products) || products.length === 0) return;
        const byId = new Map(products.map((p) => [p.id, p]));
        let changed = false;
        const nextItems = get().items.map((item) => {
          const live = byId.get(item.id);
          if (!live) return item;
          const maxStock = Number(live.stockQuantity) > 0 ? Number(live.stockQuantity) : 10;
          const nextTitle = live.title || item.title;
          const nextPrice = Number(live.price || item.price);
          const nextImage = live.image || item.image;
          const nextStatus = live.stockStatus || item.stockStatus;
          const nextQty = nextStatus === 'outofstock' ? item.quantity : Math.min(item.quantity, maxStock);
          if (
            nextTitle === item.title &&
            nextPrice === item.price &&
            nextImage === item.image &&
            nextStatus === item.stockStatus &&
            maxStock === item.stockQuantity &&
            nextQty === item.quantity
          ) {
            return item;
          }
          changed = true;
          return {
            ...item,
            title: nextTitle,
            price: nextPrice,
            image: nextImage,
            stockStatus: nextStatus,
            stockQuantity: maxStock,
            quantity: nextQty
          };
        });
        if (changed) {
          set({ items: nextItems });
        }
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
