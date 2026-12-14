import { usePageMeta } from '../lib/usePageMeta';

const POLICIES = {
  about: {
    title: 'About Us',
    subtitle: 'Everyday Premium Jewelry',
    intro:
      'At Aapsarha, we believe luxury does not have to wait for special occasions. That is why we create everyday premium jewelry pieces that are stylish, versatile, and crafted to feel just as special on a Monday meeting as they do at a Saturday celebration.',
    sections: [
      {
        heading: 'Our Story',
        paragraphs: [
          'Our journey began with a simple thought: jewelry should be more than just an accessory. It should be a part of your lifestyle: a touch of elegance you can carry effortlessly, every single day.',
          'From thoughtfully designed collections to a seamless shopping experience, Aapsarha is built on one promise: to bring you jewelry that combines premium quality with everyday wearability.'
        ]
      },
      {
        heading: 'Rooted in Pune',
        paragraphs: [
          'Based in Pune, Maharashtra, we also bring our curated collections directly to customers through pop-ups, corporate flea markets, and exhibitions. Welcome to Aapsarha, where everyday moments deserve a little sparkle.'
        ]
      },
      {
        heading: 'Contact Us',
        list: ['Phone / WhatsApp: +91 9373207697', 'Email: support@aapsarha.com', 'Website: aapsarha.com']
      }
    ]
  },
  shipping: {
    title: 'Shipping Policy',
    subtitle: 'Effective Date: 29/05/2025',
    intro:
      'Welcome to Aapsarha. This Shipping Policy explains how we process, handle, and deliver your orders. By placing an order on aapsarha.com, you agree to the terms outlined below.',
    sections: [
      {
        heading: '1. Processing Time',
        paragraphs: [
          'Orders are processed within 1 to 3 business days after payment confirmation. Processing may take longer during high-demand periods, festivals, or unforeseen circumstances. Orders placed on weekends or public holidays will be processed the next business day.'
        ]
      },
      {
        heading: '2. Shipping Methods & Delivery',
        paragraphs: [
          'We ship through reliable courier partners across India. Estimated delivery time is 3 to 7 business days depending on your location. For remote or rural areas, delivery may take longer.'
        ]
      },
      {
        heading: '3. Shipping Charges',
        paragraphs: [
          'Shipping costs (if applicable) will be displayed at checkout before you confirm payment. Occasionally, we may offer free shipping promotions which will be clearly mentioned on our website and social channels.'
        ]
      },
      {
        heading: '4. Tracking Your Order',
        paragraphs: [
          'Once your order is shipped, you will receive a tracking number via email or WhatsApp. You can track your shipment using the courier partner’s website or app.'
        ]
      },
      {
        heading: '5. Delays & Responsibility',
        paragraphs: [
          'While we strive to ensure timely delivery, delays may occur due to courier issues, natural events, strikes, or other factors beyond our control. Aapsarha is not liable for delays caused once the package is handed over to the courier.'
        ]
      },
      {
        heading: '6. Incorrect Information',
        paragraphs: [
          'Customers are responsible for providing accurate shipping details (name, address, phone number, pin code). Aapsarha will not be responsible for failed deliveries or lost shipments due to incorrect information.'
        ]
      },
      {
        heading: '7. Undeliverable Packages',
        paragraphs: ['The customer will be responsible for reshipping charges if a package is returned to us due to:'],
        list: ['Incorrect address', 'Multiple failed delivery attempts', 'Refusal to accept delivery']
      },
      {
        heading: '8. Damaged Packages',
        paragraphs: [
          'If your package arrives damaged, please follow our Return & Refund Policy guidelines and ensure you record a sealed-package unboxing video as proof.'
        ]
      },
      {
        heading: '9. International Shipping',
        paragraphs: [
          'Currently, we do not ship internationally. Orders are only accepted and delivered within India.'
        ]
      },
      {
        heading: '10. Contact Us',
        paragraphs: ['For any questions regarding shipping, please contact us:'],
        list: ['Email: support@aapsarha.com', 'Website: www.aapsarha.com']
      }
    ]
  },
  returns: {
    title: 'Refund and Returns Policy',
    subtitle: 'Effective Date: 29/05/2025',
    intro:
      'At Aapsarha, we take great care in crafting and delivering your orders. Due to the nature of our products, we do not accept returns, refunds, or exchanges except when the product is received damaged.',
    sections: [
      {
        heading: '1. Returns & Refunds',
        paragraphs: [
          'We only accept returns or refunds if the product arrives damaged. You must notify us within 48 hours of receiving your order and provide clear video proof showing:'
        ],
        list: [
          'The sealed package before opening (unboxing video)',
          'The damaged product and its packaging'
        ]
      },
      {
        heading: '2. Exchanges',
        paragraphs: [
          'We do not offer exchanges. If you wish to purchase a different item, please place a new order.'
        ]
      },
      {
        heading: '3. How to Submit a Damage Claim',
        paragraphs: [
          'To submit a damage claim, please email us at support@aapsarha.com within 48 hours of delivery. Claims without the required videos or submitted after 48 hours will not be eligible.'
        ],
        list: [
          'Attach the unboxing video showing the sealed package and the damage video',
          'Include your order number and a brief description of the damage'
        ]
      },
      {
        heading: '4. Refund Process',
        paragraphs: [
          'If your damage claim is approved, we will issue a refund or arrange a replacement depending on availability and your preference. Refunds will be processed within 5 to 7 business days back to the original payment method.'
        ]
      },
      {
        heading: '5. No Other Returns or Refunds',
        paragraphs: [
          'Please note that we do not accept returns or offer refunds for reasons other than damaged items. This includes change of mind, incorrect size, or product dissatisfaction.'
        ]
      },
      {
        heading: '6. Questions?',
        paragraphs: [
          'If you have any questions about our policy or your order, please reach out to Aapsarha via the contact details on aapsarha.com.'
        ]
      }
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Effective Date: 29/05/2025',
    intro:
      'Welcome to Aapsarha! Your privacy is important to us. This Privacy Policy explains how we collect, use, and protect your information when you visit or make a purchase from our website.',
    sections: [
      {
        heading: '1. Information We Collect',
        paragraphs: ['When you use our website, we may collect the following types of information:'],
        list: [
          'Personal Information: name, email address, phone number, billing and shipping addresses, and payment information (processed securely).',
          'Account & Order Information: login credentials (stored securely), purchase history, wishlist, and product preferences.',
          'Automatically Collected Data: IP address, browser and device details, referring URLs, pages visited, and session duration.',
          'Optional Information: contact form submissions, product reviews, or comments.'
        ]
      },
      {
        heading: '2. How We Use Your Information',
        list: [
          'Process and fulfill your orders',
          'Send order confirmations and updates',
          'Provide customer support',
          'Improve website functionality and user experience',
          'Monitor and prevent fraudulent activity',
          'Analyze performance and user behavior',
          'Send marketing emails (only with your consent)'
        ]
      },
      {
        heading: '3. Sharing Your Information',
        paragraphs: [
          'We do not sell or rent your personal information. However, we may share your data with trusted service providers who support order fulfillment, communication, and analytics, as well as Google for website performance tracking, analytics, and store integration. All third-party providers access only the data required to perform their functions and are contractually obligated to keep it secure.'
        ]
      },
      {
        heading: '4. Cookies & Tracking Technologies',
        paragraphs: [
          'We use cookies to keep you logged in, maintain cart functionality, remember your site preferences, and analyze traffic and user behavior. Cookies may also be used by Google for analytics purposes. You can manage or disable cookies through your browser settings.'
        ]
      },
      {
        heading: '5. Platform & Payment Security',
        paragraphs: [
          'Our storefront and backend services process orders securely, manage customer accounts, and maintain essential usage statistics. All online payments are handled through PCI-compliant payment gateways and we never store your raw card or UPI credentials.'
        ]
      },
      {
        heading: '6. Your Rights',
        paragraphs: [
          'You have the right to access your personal data, request correction or deletion, withdraw consent for marketing, request a copy of your stored data, or close your account. To make a request, please reach out using the contact details below.'
        ]
      },
      {
        heading: '7. Data Protection',
        paragraphs: [
          'We take data protection seriously. Our site is secured with SSL encryption, regular software updates, and limited administrative access. While no system is completely foolproof, we follow best practices to protect your data.'
        ]
      },
      {
        heading: '8. Children’s Privacy',
        paragraphs: [
          'Our services are not directed to children under 13. We do not knowingly collect data from minors. If you believe a child has submitted personal information to us, please contact us immediately.'
        ]
      },
      {
        heading: '9. Policy Updates',
        paragraphs: [
          'We may update this Privacy Policy from time to time. The latest version will always be available on this page. Please check periodically for changes.'
        ]
      },
      {
        heading: '10. Contact Us',
        paragraphs: ['If you have any questions about this Privacy Policy, feel free to reach out to us:'],
        list: ['Aapsarha', 'Email: support@aapsarha.com', 'Website: aapsarha.com']
      }
    ]
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Effective Date: 29/05/2025',
    intro:
      'This document is an electronic record in terms of the Information Technology Act, 2000 and rules thereunder, as applicable, and Rule 3 (1) of the Information Technology (Intermediaries Guidelines) Rules, 2011 for access or usage of aapsarha.com (“Platform”), owned and operated by Mayur Sakharam Berad.',
    sections: [
      {
        heading: 'Agreement to Terms',
        paragraphs: [
          'Your use of the Platform, services, and tools are governed by these Terms of Use including the applicable policies incorporated herein by reference. Accessing, browsing, or otherwise using the Platform indicates your agreement to all the terms and conditions under these Terms of Use.'
        ]
      },
      {
        heading: '1. User Responsibilities',
        paragraphs: [
          'To access and use the Services, you agree to provide true, accurate, and complete information during and after registration, and you shall be responsible for all acts done through the use of your registered account.',
          'Neither we nor any third parties provide any warranty or guarantee as to the accuracy, timeliness, performance, completeness, or suitability of the information and materials offered on this website. Your use of the Platform and Services is solely at your own risk and discretion.'
        ]
      },
      {
        heading: '2. Intellectual Property',
        paragraphs: [
          'The contents of the Platform, including but not limited to design, layout, look, graphics, text, and software, are proprietary to us. You shall not copy, reproduce, or distribute any content without our written consent.'
        ]
      },
      {
        heading: '3. Restrictions',
        list: [
          'Unauthorized use of the Platform and/or the Services may give rise to legal claims.',
          'You shall not use the Platform for any unlawful, illegal, or prohibited purpose under these Terms or applicable laws.',
          'The Platform may contain links to third-party websites. Once redirected, you are governed by the terms of such third-party websites.'
        ]
      },
      {
        heading: '4. Transactions',
        paragraphs: [
          'Upon initiating a transaction on the Platform, you enter into a legally binding and enforceable contract with the Platform Owner. You agree to pay all charges associated with availing the Services.'
        ]
      },
      {
        heading: '5. Indemnity',
        paragraphs: [
          'You shall indemnify and hold harmless the Platform Owner, its affiliates, officers, directors, agents, and employees from any claim or demand, including reasonable attorneys’ fees, arising out of your breach of these Terms, Privacy Policy, or applicable laws, or infringement of rights of a third party.'
        ]
      },
      {
        heading: '6. Limitation of Liability',
        paragraphs: [
          'In no event shall the Platform Owner be liable for indirect, incidental, special, or consequential damages, including but not limited to loss of profits, data, or business opportunities. Our maximum liability shall not exceed the amount paid by you for the specific Service/Product giving rise to the claim or ₹100 (Rupees One Hundred), whichever is less.'
        ]
      },
      {
        heading: '7. Force Majeure',
        paragraphs: [
          'The Platform Owner shall not be liable for any failure or delay in performing obligations due to causes beyond its reasonable control, including but not limited to natural disasters, war, strikes, acts of government, or internet outages.'
        ]
      },
      {
        heading: '8. Governing Law & Jurisdiction',
        paragraphs: [
          'These Terms are governed by the laws of India. All disputes shall be subject to the exclusive jurisdiction of the courts in Pune, Maharashtra.'
        ]
      },
      {
        heading: '9. Contact Us',
        paragraphs: ['For any questions, concerns, or communications relating to these Terms, please contact:'],
        list: ['Aapsarha', 'Email: support@aapsarha.com', 'Website: www.aapsarha.com']
      }
    ]
  }
};

export default function PolicyPage({ type = 'about' }) {
  const doc = POLICIES[type] || POLICIES.about;
  usePageMeta({
    title: `${doc.title} · Aapsarha`,
    description: doc.intro
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="border-b border-[#E8E3D8] pb-4 space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5A87E]">
          {doc.subtitle}
        </span>
        <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">{doc.title}</h1>
      </div>

      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E8E3D8] space-y-6 text-sm text-[#6B6560] leading-relaxed">
        <p className="text-[#111111]/90">{doc.intro}</p>

        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-2 border-t border-[#F2EFE9] pt-4 first:border-t-0 first:pt-0">
            <h2 className="font-serif-luxury text-lg text-[#111111]">{section.heading}</h2>
            {section.paragraphs?.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
            {section.list && (
              <ul className="list-disc pl-5 space-y-1">
                {section.list.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
