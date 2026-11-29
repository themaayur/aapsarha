import '@testing-library/jest-dom/vitest';

if (typeof window !== 'undefined' && typeof window.localStorage?.setItem !== 'function') {
  const store = new Map();
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear()
    },
    configurable: true
  });
}
