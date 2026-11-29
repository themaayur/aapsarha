# Aapsarha Core WordPress Plugin

Lightweight WooCommerce headless bridge plugin for `api.aapsarha.com`:
- Exposes `/wp-json/aapsarha/v1/health` and `/wp-json/aapsarha/v1/products`
- Respects `_show_on_website` meta toggle so POS-only items stay hidden from the online storefront
- Ready to extend with Razorpay/PhonePe checkout session endpoints once `api.aapsarha.com` is provisioned
