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

      logout: () => set({ user: null })
    }),
    {
      name: 'aapsarha-auth-storage',
      storage: createJSONStorage(getSafeStorage)
    }
  )
);
