const trackedOrderIds = new Set();
let initializedGa4Id = '';
let initializedMetaPixelId = '';

function isAnalyticsDisabled() {
  return (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    import.meta.env?.MODE === 'test'
  );
}

function cleanParams(obj) {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value;
    }
  }
  return result;
}

export function initAnalytics({ ga4Id = '', metaPixelId = '' } = {}) {
  if (isAnalyticsDisabled()) return;

  const cleanGa4 = String(ga4Id || '').trim();
  const cleanMeta = String(metaPixelId || '').trim();

  if (cleanGa4 && initializedGa4Id !== cleanGa4) {
    initializedGa4Id = cleanGa4;
    try {
      const existingScript = document.querySelector(
        `script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanGa4)}"]`
      );
      if (!existingScript) {
        const script = document.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanGa4)}`;
        document.head.appendChild(script);
      }
      window.dataLayer = window.dataLayer || [];
      if (typeof window.gtag !== 'function') {
        window.gtag = function gtag() {
          window.dataLayer.push(arguments);
        };
      }
      window.gtag('js', new Date());
      window.gtag('config', cleanGa4);
    } catch {
      // Ignore analytics script injection errors
    }
  }

  if (cleanMeta && initializedMetaPixelId !== cleanMeta) {
    initializedMetaPixelId = cleanMeta;
    try {
      if (typeof window.fbq !== 'function') {
        const fbqStub = function fbq(...args) {
          if (fbqStub.callMethod) {
            fbqStub.callMethod.apply(fbqStub, args);
          } else {
            fbqStub.queue.push(args);
          }
        };
        if (!window._fbq) window._fbq = fbqStub;
        fbqStub.push = fbqStub;
        fbqStub.loaded = true;
        fbqStub.version = '2.0';
        fbqStub.queue = [];
        window.fbq = fbqStub;
      }
      const existingPixel = document.querySelector(
        'script[src*="connect.facebook.net/en_US/fbevents.js"]'
      );
      if (!existingPixel) {
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        document.head.appendChild(script);
      }
      window.fbq('init', cleanMeta);
      window.fbq('track', 'PageView');
    } catch {
      // Ignore pixel script injection errors
    }
  }
}

const GA4_EVENT_MAP = {
  ViewContent: 'view_item',
  AddToCart: 'add_to_cart',
  InitiateCheckout: 'begin_checkout',
  Purchase: 'purchase'
};

export function trackEvent(eventName, params = {}) {
  if (isAnalyticsDisabled() || !eventName) return;

  if (eventName === 'Purchase' && params?.orderId) {
    const key = String(params.orderId);
    if (trackedOrderIds.has(key)) return;
    trackedOrderIds.add(key);
  }

  const currency = params.currency || 'INR';
  const value = params.value !== undefined ? Number(params.value) : undefined;

  try {
    if (typeof window.gtag === 'function') {
      const gaEvent = GA4_EVENT_MAP[eventName] || eventName;
      const items = Array.isArray(params.items)
        ? params.items.map((item) =>
            cleanParams({
              item_id: item.id !== undefined ? String(item.id) : item.sku,
              item_name: item.title,
              item_category: item.category,
              price: item.price !== undefined ? Number(item.price) : undefined,
              quantity: item.quantity !== undefined ? Number(item.quantity) : undefined
            })
          )
        : params.id !== undefined || params.title
          ? [
              cleanParams({
                item_id: params.id !== undefined ? String(params.id) : params.sku,
                item_name: params.title,
                item_category: params.category,
                price: value,
                quantity: params.quantity !== undefined ? Number(params.quantity) : 1
              })
            ]
          : undefined;

      const gaPayload = cleanParams({
        currency,
        value,
        transaction_id: eventName === 'Purchase' ? params.orderId : undefined,
        items
      });
      window.gtag('event', gaEvent, gaPayload);
    }

    if (typeof window.fbq === 'function') {
      const contentIds = Array.isArray(params.items)
        ? params.items.map((item) => String(item.id ?? item.sku)).filter(Boolean)
        : params.id !== undefined
          ? [String(params.id)]
          : undefined;

      const metaPayload = cleanParams({
        currency,
        value,
        content_name: params.title,
        content_category: params.category,
        content_type: contentIds ? 'product' : undefined,
        content_ids: contentIds,
        num_items: params.num_items ?? params.quantity,
        order_id: eventName === 'Purchase' ? params.orderId : undefined
      });
      window.fbq('track', eventName, metaPayload);
    }
  } catch {
    // Never allow analytics errors to disrupt storefront flows
  }
}
