# Aapsarha Storefront Revamp

Headless e-commerce revamp for **Aapsarha**:
- **Frontend (`frontend/`):** Custom React (Vite) + Tailwind CSS static storefront (builds to `dist/` for MilesWeb `public_html`)
- **Backend (`wp-plugin/` / WooCommerce):** Stripped-down WooCommerce core + custom REST/Razorpay/PG integration plugin (runs on `api.aapsarha.com` on MilesWeb, or LocalWP during local development)
- **Local Dev Mock API (`dev-api/`):** Optional local Node dev server for rapid frontend/checkout testing before connecting WooCommerce
