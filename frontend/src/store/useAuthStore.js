import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { api } from '../lib/api';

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
      token: null,
      orders: [],
      wishlist: [],
      notifiedProductIds: [],
      loginModalOpen: false,
      loginModalReason: '',

      openLoginModal: (reason = '') => set({ loginModalOpen: true, loginModalReason: reason || '' }),
      closeLoginModal: () => set({ loginModalOpen: false, loginModalReason: '' }),

      login: ({ fullName, phone, email, address, city, state, pincode, token }) => {
        const cleanPhone = String(phone || '').replace(/\D+/g, '').slice(-10);
        const existing = get().user;
        const isDifferentUser = Boolean(existing?.phone && cleanPhone && existing.phone !== cleanPhone);
        set({
          token: token || get().token || null,
          orders: isDifferentUser ? [] : get().orders,
          wishlist: isDifferentUser ? [] : get().wishlist,
          notifiedProductIds: isDifferentUser ? [] : get().notifiedProductIds,
          user: {
            fullName: (fullName || existing?.fullName || 'Aapsarha Guest').trim(),
            phone: cleanPhone || existing?.phone || '',
            email: (email || existing?.email || '').trim(),
            address: address ?? existing?.address ?? '',
            city: city ?? existing?.city ?? 'Pune',
            state: state ?? existing?.state ?? 'Maharashtra',
            pincode: pincode ?? existing?.pincode ?? ''
          }
        });
      },

      markProductNotified: (productId) => {
        if (!productId) return;
        const current = get().notifiedProductIds || [];
        if (!current.includes(productId)) {
          set({ notifiedProductIds: [...current, productId] });
        }
      },

      updateProfile: (updates) => {
        const current = get().user;
        if (!current) return;
        const nextUser = { ...current, ...updates };
        set({ user: nextUser });
        const token = get().token;
        if (token && import.meta.env.MODE !== 'test' && typeof api.saveCustomerProfile === 'function') {
          api.saveCustomerProfile(nextUser, token).catch(() => {});
        }
      },

      addOrder: (order) => {
        if (!order) return;
        const rest = get().orders.filter((o) => o.orderId !== order.orderId);
        set({ orders: [order, ...rest] });
      },

      mergeOrders: (incomingOrders = []) => {
        if (!Array.isArray(incomingOrders) || incomingOrders.length === 0) return;
        const byId = new Map();
        for (const o of get().orders) {
          if (o?.orderId) byId.set(o.orderId, o);
        }
        for (const o of incomingOrders) {
          if (o?.orderId) {
            const prev = byId.get(o.orderId) || {};
            byId.set(o.orderId, { ...prev, ...o });
          }
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        set({ orders: merged });
      },

      toggleWishlist: (product) => {
        if (!product) return;
        const list = get().wishlist || [];
        const exists = list.some((w) => w.id === product.id);
        const nextList = exists
          ? list.filter((w) => w.id !== product.id)
          : [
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
            ];
        set({ wishlist: nextList });
        const phone = get().user?.phone;
        const token = get().token;
        if (phone && token && import.meta.env.MODE !== 'test' && typeof api.saveCustomerWishlist === 'function') {
          api.saveCustomerWishlist(phone, nextList, token).catch(() => {});
        }
      },

      mergeWishlist: (incoming = []) => {
        if (!Array.isArray(incoming) || incoming.length === 0) return;
        const current = get().wishlist || [];
        const byId = new Map();
        for (const item of [...current, ...incoming]) {
          if (item?.id && !byId.has(item.id)) {
            byId.set(item.id, item);
          }
        }
        set({ wishlist: Array.from(byId.values()) });
      },

      logout: () => set({ user: null, token: null, orders: [], wishlist: [], notifiedProductIds: [] })
    }),
    {
      name: 'aapsarha-auth-storage',
      storage: createJSONStorage(getSafeStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        orders: state.orders,
        wishlist: state.wishlist,
        notifiedProductIds: state.notifiedProductIds
      })
    }
  )
);
