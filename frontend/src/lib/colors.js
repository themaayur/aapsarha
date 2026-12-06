const COLOR_HEX_MAP = {
  white: '#F8F6F0',
  ivory: '#F5F0E1',
  pearl: '#F3EFE6',
  pink: '#F2B5C4',
  rose: '#E3A7A1',
  'rose gold': '#D4A190',
  yellow: '#E8C547',
  gold: '#D4AF37',
  '18k yellow gold': '#D4AF37',
  silver: '#C9CDD1',
  'light green': '#9CC5A1',
  'dark green': '#2D5A3C',
  green: '#3E7B52',
  blue: '#5B84B1',
  black: '#1A1A1A',
  red: '#B84A4A',
  purple: '#8A6BA8',
  default: '#D4AF37'
};

export function getColorHex(colorName = '') {
  const key = String(colorName).trim().toLowerCase();
  return COLOR_HEX_MAP[key] || '#D4AF37';
}

const COLOR_TOKEN_MAP = {
  'light green': ['l-green', 'light-green', 'lightgreen'],
  'dark green': ['d-green', 'dark-green', 'darkgreen'],
  'rose gold': ['rose-gold', 'rosegold', 'rose'],
  white: ['white'],
  pink: ['pink'],
  yellow: ['yellow'],
  gold: ['gold'],
  silver: ['silver'],
  black: ['black']
};

export function resolveVariantImage(product, color, colorIndex = 0) {
  if (!product) return '';
  if (product.variantImages && product.variantImages[color]) {
    return product.variantImages[color];
  }
  const gallery = Array.from(
    new Set((product.image ? [product.image] : []).concat(product.gallery || []))
  ).filter(Boolean);

  if (gallery.length === 0) return '';
  const normalizedColor = String(color || '').trim().toLowerCase();
  const tokens = COLOR_TOKEN_MAP[normalizedColor] || (normalizedColor ? [normalizedColor.replace(/\s+/g, '-')] : []);

  if (tokens.length > 0) {
    const matched = gallery.find((url) => {
      const lowerUrl = url.toLowerCase();
      return tokens.some((t) => lowerUrl.includes(t));
    });
    if (matched) return matched;
  }

  if (colorIndex >= 0 && colorIndex < gallery.length) {
    return gallery[colorIndex];
  }
  return gallery[0];
}
