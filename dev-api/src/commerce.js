export const FREE_SHIPPING_THRESHOLD = 649;
export const FLAT_SHIPPING_FEE = 89;

const COUPONS = {
  AAPSARHA10: { type: 'percent', value: 10, description: '10% off on your order' },
  WELCOME50: { type: 'flat', value: 50, description: '₹50 off on orders ₹400+', minSubtotal: 400 },
  SPECIAL50: {
    type: 'flat',
    value: 50,
    description: 'VIP ₹50 off for registered phone numbers',
    allowedPhones: ['9373207697', '9876543210']
  }
};

export function normalizePhone(phone = '') {
  const digits = String(phone).replace(/\D+/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function validateCoupon(code, subtotal, phone = '') {
  if (!code || !String(code).trim()) {
    return { valid: false, discount: 0, message: 'Enter a coupon code.' };
  }
  const normalizedCode = String(code).trim().toUpperCase();
  const rule = COUPONS[normalizedCode];
  if (!rule) {
    return { valid: false, discount: 0, message: `Coupon "${normalizedCode}" is not valid.` };
  }
  if (rule.minSubtotal && subtotal < rule.minSubtotal) {
    return {
      valid: false,
      discount: 0,
      message: `Minimum order of ₹${rule.minSubtotal} required for ${normalizedCode}.`
    };
  }
  if (rule.allowedPhones) {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone || !rule.allowedPhones.includes(cleanPhone)) {
      return {
        valid: false,
        discount: 0,
        message: 'Sorry, this coupon is only valid for eligible phone numbers.'
      };
    }
  }

  const discount =
    rule.type === 'percent'
      ? Math.round((subtotal * rule.value) / 100)
      : Math.min(subtotal, rule.value);

  return {
    valid: true,
    code: normalizedCode,
    discount,
    description: rule.description,
    message: `Applied ${normalizedCode}: -₹${discount}`
  };
}

export function calculateCartSummary(items, productsMap, couponCode = '', phone = '') {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      items: [],
      subtotal: 0,
      discount: 0,
      shipping: 0,
      total: 0,
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      amountToFreeShipping: FREE_SHIPPING_THRESHOLD,
      freeShippingUnlocked: false,
      couponResult: null
    };
  }

  const resolvedItems = [];
  let subtotal = 0;

  for (const item of items) {
    const product = productsMap.get(Number(item.id));
    if (!product) {
      const err = new Error(`Product ID ${item.id} not found.`);
      err.status = 400;
      throw err;
    }
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      const err = new Error(`Invalid quantity for "${product.title}".`);
      err.status = 400;
      throw err;
    }
    const lineTotal = product.price * quantity;
    subtotal += lineTotal;
    resolvedItems.push({
      id: product.id,
      slug: product.slug,
      title: product.title,
      sku: product.sku,
      unitPrice: product.price,
      quantity,
      color: item.color || product.colors[0] || '18K Yellow Gold',
      lineTotal
    });
  }

  const couponResult = couponCode ? validateCoupon(couponCode, subtotal, phone) : null;
  const discount = couponResult?.valid ? couponResult.discount : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const freeShippingUnlocked = subtotal >= FREE_SHIPPING_THRESHOLD;
  const shipping = freeShippingUnlocked ? 0 : FLAT_SHIPPING_FEE;
  const amountToFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const total = discountedSubtotal + shipping;

  return {
    items: resolvedItems,
    subtotal,
    discount,
    shipping,
    total,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    amountToFreeShipping,
    freeShippingUnlocked,
    couponResult
  };
}
