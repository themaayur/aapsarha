import { usePageMeta } from '../lib/usePageMeta';

const POLICIES = {
  about: {
    title: 'About Aapsarha',
    subtitle: 'Everyday Premium Jewelry',
    paragraphs: [
      'At Aapsarha, we believe luxury does not have to wait for special occasions. We create everyday premium jewelry pieces that are stylish, versatile, and crafted to feel just as special on a Monday meeting as they do at a Saturday celebration.',
      'Crafted in stainless steel with anti-tarnish, waterproof everyday wearability, our necklaces, hoops, tops, and chains are made for daily elegance.',
      'Headquartered in Pune, Maharashtra (Moshi Pradhikaran, Sector 4), we also bring our collections directly to customers through curated corporate flea markets and exhibitions.'
    ]
  },
  shipping: {
    title: 'Shipping Policy',
    subtitle: 'Fast Dispatch Across India',
    paragraphs: [
      'Orders are processed within 1–3 business days after payment confirmation. Orders placed on weekends or public holidays are processed the next business day.',
      'Shipping is a flat ₹89 across India, and orders of ₹649 or above qualify for Free Express Delivery.',
      'Estimated delivery time is 3–7 business days through reliable courier partners across India.'
    ]
  },
  returns: {
    title: 'Refund & Returns Policy',
    subtitle: 'Damaged-on-Arrival Protection',
    paragraphs: [
      'Due to the hygiene-sensitive nature of jewelry, we do not accept general returns or exchanges unless a product arrives damaged.',
      'If your order arrives damaged, please notify us within 48 hours of delivery with a clear unboxing video showing the sealed package before opening and the damaged item.',
      'Approved claims are eligible for a prompt replacement or full refund to your original payment method.'
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Your Data & Security',
    paragraphs: [
      'Aapsarha collects only the personal information necessary to process and deliver your orders (name, email, phone number, billing/shipping address). For data or order support, contact support@aapsarha.com or +91 9373207697.',
      'All online payments are processed securely through Razorpay (UPI, Cards & NetBanking), or you may choose Cash on Delivery. We never store your card or UPI credentials on our servers.'
    ]
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Storefront Terms of Use',
    paragraphs: [
      'This electronic record is published in accordance with the Information Technology Act, 2000 and applicable rules.',
      'All prices are listed in INR (₹) inclusive of applicable taxes. Product availability and prices are subject to update without prior notice.'
    ]
  }
};

export default function PolicyPage({ type = 'about' }) {
  const doc = POLICIES[type] || POLICIES.about;
  usePageMeta({
    title: `${doc.title} — Aapsarha`,
    description: doc.paragraphs[0]
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="border-b border-[#E8E3D8] pb-4 space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5A87E]">
          {doc.subtitle}
        </span>
        <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">{doc.title}</h1>
      </div>

      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E8E3D8] space-y-4 text-sm text-[#6B6560] leading-relaxed">
        {doc.paragraphs.map((p, idx) => (
          <p key={idx}>{p}</p>
        ))}
      </div>
    </div>
  );
}
