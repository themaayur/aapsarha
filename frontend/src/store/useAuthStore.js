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

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      orders: [],
      wishlist: [],

      login: ({ fullName, phone, email }) => {
        const cleanPhone = String(phone || '').replace(/\D+/g, '').slice(-10);
        const existing = get().user;
        set({
          user: {
            fullName: (fullName || existing?.fullName || 'Aapsarha Guest').trim(),
            phone: cleanPhone || existing?.phone || '',
            email: (email || existing?.email || '').trim(),
            address: existing?.address || '',
            city: existing?.city || 'Pune',
            state: existing?.state || 'Maharashtra',
            pincode: existing?.pincode || ''
          }
        });
      },

      updateProfile: (updates) => {
        const current = get().user;
        if (!current) return;
        set({ user: { ...current, ...updates } });
      },

      addOrder: (order) => {
        if (!order) return;
        set({ orders: [order, ...get().orders] });
      },

      toggleWishlist: (product) => {
        if (!product) return;
        const list = get().wishlist || [];
        const exists = list.some((w) => w.id === product.id);
        if (exists) {
          set({ wishlist: list.filter((w) => w.id !== product.id) });
        } else {
          set({
            wishlist: [
              {
                id: product.id,
                slug: product.slug,
                title: product.title,
                sku: product.sku,
                price: product.price,
                category: product.category,
                image: product.image || '',
                stockStatus: product.stockStatus
              },
              ...list
            ]
          });
        }
      },

      logout: () => set({ user: null })
    }),
    {
      name: 'aapsarha-auth-storage',
      storage: createJSONStorage(getSafeStorage)
    }
  )
);
