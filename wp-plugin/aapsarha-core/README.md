# Aapsarha Core WordPress Plugin

Lightweight WooCommerce headless bridge plugin for `api.aapsarha.com` (and LocalWP during local testing).

## Endpoints Exposed (`/wp-json/aapsarha/v1/...`)
- `GET /health` — Server + WooCommerce status & product count
- `GET /categories` — Active product categories with counts
- `GET /products` — Filterable catalog (`category`, `search`, `inStock`, `featured`, `sort`, `limit`), respecting `_show_on_website`
- `GET /products/<slug>` — Single product + related items
- `GET /events` & `POST /events/inquiries` — Pop-up events list + inquiry capture (emails `events@aapsarha.com`)
- `GET /instagram` — Cached Instagram Graph API feed (set `AAPSARHA_INSTAGRAM_TOKEN` in `wp-config.php` or option `aapsarha_instagram_token`)
- `POST /cart/summary` — Live WooCommerce subtotal, coupon (including phone-restricted `SPECIAL50`), and ₹89 / free-at-₹649 shipping
- `POST /orders/checkout` — Creates a real `WC_Order` and returns `paymentUrl` for Razorpay / PhonePe checkout
- `GET /orders/<orderId>` — Order tracking lookup

## Quick Setup (LocalWP or MilesWeb `api.aapsarha.com`)
1. Install WordPress + **WooCommerce** + **1 Razorpay** + **PhonePe**.
2. Copy `wp-plugin/aapsarha-core/` into `wp-content/plugins/aapsarha-core/` and activate **Aapsarha Core Headless Bridge**.
3. Import `products-wc-import.csv` via **WP Admin → Products → Import**.
4. Configure `frontend/.env` with `VITE_API_URL=http://aapsarha-api.local/wp-json/aapsarha/v1` (or `https://api.aapsarha.com/wp-json/aapsarha/v1`).
