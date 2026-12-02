<?php
/**
 * Plugin Name: Aapsarha Core Headless Bridge
 * Description: Lightweight WooCommerce REST API bridge for the Aapsarha React storefront (catalog, shipping rules, phone-restricted coupons, orders, events, and Instagram feed).
 * Version: 1.1.0
 * Author: Aapsarha
 */

if (!defined('ABSPATH')) {
    exit;
}

define('AAPSARHA_FREE_SHIPPING_THRESHOLD', 649);
define('AAPSARHA_FLAT_SHIPPING_FEE', 89);

/**
 * Enable CORS for headless frontend requests on /wp-json/aapsarha/v1/*
 */
add_action('rest_api_init', function () {
    add_filter('rest_pre_serve_request', function ($served, $result, $request) {
        $route = $request->get_route();
        if (strpos($route, '/aapsarha/v1/') === 0) {
            $origin = defined('AAPSARHA_FRONTEND_ORIGIN') ? AAPSARHA_FRONTEND_ORIGIN : '*';
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, Authorization');
        }
        return $served;
    }, 10, 3);
}, 15);

add_action('rest_api_init', function () {
    $ns = 'aapsarha/v1';

    register_rest_route($ns, '/health', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => function () {
            $count = 0;
            if (function_exists('wp_count_posts')) {
                $counts = wp_count_posts('product');
                $count = isset($counts->publish) ? (int) $counts->publish : 0;
            }
            return rest_ensure_response([
                'ok'                 => true,
                'service'            => 'aapsarha-wp-core',
                'version'            => '1.1.0',
                'woocommerceActive'  => class_exists('WooCommerce'),
                'productCount'       => $count,
            ]);
        },
    ]);

    register_rest_route($ns, '/categories', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_categories',
    ]);

    register_rest_route($ns, '/products', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_products',
    ]);

    register_rest_route($ns, '/products/(?P<slug>[a-zA-Z0-9\-_]+)', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_product_by_slug',
    ]);

    register_rest_route($ns, '/events', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_events',
    ]);

    register_rest_route($ns, '/events/inquiries', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_submit_event_inquiry',
    ]);

    register_rest_route($ns, '/instagram', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_instagram',
    ]);

    register_rest_route($ns, '/cart/summary', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_cart_summary',
    ]);

    register_rest_route($ns, '/orders/checkout', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_checkout_order',
    ]);

    register_rest_route($ns, '/orders/(?P<order_id>[a-zA-Z0-9\-_]+)', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_order',
    ]);
});

function aapsarha_format_product($product) {
    $cats = wp_get_post_terms($product->get_id(), 'product_cat', ['fields' => 'names']);
    $cats = array_values(array_filter((array) $cats, function ($c) {
        return !in_array($c, ['Uncategorized', 'Hampers', 'Accessories', 'Pendants'], true);
    }));
    if (empty($cats)) {
        $cats = ['Jewelry'];
    }

    $thumb_id = $product->get_image_id();
    $image_url = $thumb_id ? wp_get_attachment_image_url($thumb_id, 'large') : '';

    $gallery = [];
    foreach ($product->get_gallery_image_ids() as $gid) {
        $url = wp_get_attachment_image_url($gid, 'large');
        if ($url) {
            $gallery[] = $url;
        }
    }

    $colors = [];
    $color_attr = $product->get_attribute('color');
    if (!empty($color_attr)) {
        $colors = array_values(array_filter(array_map('trim', explode(',', str_replace('|', ',', $color_attr)))));
    }

    $material = trim((string) $product->get_attribute('material'));
    $price = (float) ($product->get_price() ?: 0);
    $regular_raw = $product->get_regular_price();
    $regular_price = ($regular_raw !== '' && (float) $regular_raw > $price) ? (float) $regular_raw : $price;

    return [
        'id'            => $product->get_id(),
        'slug'          => $product->get_slug(),
        'title'         => $product->get_name(),
        'sku'           => $product->get_sku() ?: ('AAP-' . $product->get_id()),
        'price'         => $price,
        'regularPrice'  => $regular_price,
        'category'      => $cats[0],
        'categories'    => $cats,
        'description'   => wp_strip_all_tags($product->get_description() ?: $product->get_short_description()),
        'material'      => $material ?: 'Stainless Steel',
        'colors'        => !empty($colors) ? $colors : ['Default'],
        'size'          => 'Free Size',
        'stockStatus'   => $product->get_stock_status(),
        'stockQuantity' => $product->managing_stock() ? (int) $product->get_stock_quantity() : 10,
        'featured'      => (bool) $product->is_featured(),
        'image'         => $image_url ?: '',
        'gallery'       => $gallery,
    ];
}

function aapsarha_rest_get_categories() {
    $terms = get_terms([
        'taxonomy'   => 'product_cat',
        'hide_empty' => true,
    ]);
    if (is_wp_error($terms)) {
        return rest_ensure_response(['categories' => []]);
    }
    $categories = [];
    foreach ($terms as $t) {
        if ($t->slug === 'uncategorized') {
            continue;
        }
        $categories[] = [
            'name'  => $t->name,
            'slug'  => $t->slug,
            'count' => (int) $t->count,
        ];
    }
    return rest_ensure_response(['categories' => $categories]);
}

function aapsarha_rest_get_products(WP_REST_Request $request) {
    if (!function_exists('wc_get_products')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }

    $args = [
        'status' => 'publish',
        'limit'  => -1,
    ];

    $category = sanitize_text_field((string) $request->get_param('category'));
    if ($category && strtolower($category) !== 'all') {
        $args['category'] = [sanitize_title($category)];
    }
    if ($request->get_param('featured') === 'true') {
        $args['featured'] = true;
    }

    $products = wc_get_products($args);
    $search = strtolower(trim((string) $request->get_param('search')));
    $in_stock = $request->get_param('inStock') === 'true';
    $sort = sanitize_text_field((string) $request->get_param('sort'));
    $limit = (int) $request->get_param('limit');

    $list = [];
    foreach ($products as $product) {
        if ($product->get_meta('_show_on_website') === 'no') {
            continue;
        }
        $formatted = aapsarha_format_product($product);
        if ($in_stock && $formatted['stockStatus'] !== 'instock') {
            continue;
        }
        if ($search !== '') {
            $haystack = strtolower($formatted['title'] . ' ' . $formatted['sku'] . ' ' . $formatted['description'] . ' ' . $formatted['category']);
            if (strpos($haystack, $search) === false) {
                continue;
            }
        }
        $list[] = $formatted;
    }

    usort($list, function ($a, $b) use ($sort) {
        if ($sort === 'price_asc') {
            return $a['price'] <=> $b['price'];
        }
        if ($sort === 'price_desc') {
            return $b['price'] <=> $a['price'];
        }
        if ($sort === 'name_asc') {
            return strcmp($a['title'], $b['title']);
        }
        $a_stock = $a['stockStatus'] === 'instock' ? 0 : 1;
        $b_stock = $b['stockStatus'] === 'instock' ? 0 : 1;
        return $a_stock <=> $b_stock;
    });

    $total = count($list);
    if ($limit > 0) {
        $list = array_slice($list, 0, $limit);
    }

    return rest_ensure_response([
        'total'    => $total,
        'products' => $list,
    ]);
}

function aapsarha_rest_get_product_by_slug(WP_REST_Request $request) {
    if (!function_exists('wc_get_product')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $slug = sanitize_text_field((string) $request->get_param('slug'));
    $product = is_numeric($slug) ? wc_get_product((int) $slug) : null;
    if (!$product) {
        $post = get_page_by_path($slug, OBJECT, 'product');
        if ($post) {
            $product = wc_get_product($post->ID);
        }
    }
    if (!$product || $product->get_status() !== 'publish') {
        return new WP_Error('not_found', 'Product not found.', ['status' => 404]);
    }

    $formatted = aapsarha_format_product($product);
    $related_ids = wc_get_related_products($product->get_id(), 4);
    $related = [];
    foreach ($related_ids as $rid) {
        $rp = wc_get_product($rid);
        if ($rp && $rp->get_status() === 'publish' && $rp->get_meta('_show_on_website') !== 'no') {
            $related[] = aapsarha_format_product($rp);
        }
    }

    return rest_ensure_response([
        'product' => $formatted,
        'related' => $related,
    ]);
}

function aapsarha_rest_get_events() {
    $events = get_option('aapsarha_pop_up_events', []);
    return rest_ensure_response(['events' => is_array($events) ? $events : []]);
}

function aapsarha_rest_submit_event_inquiry(WP_REST_Request $request) {
    $body = $request->get_json_params() ?: [];
    $name = sanitize_text_field((string) ($body['organizerName'] ?? ''));
    $phone = preg_replace('/\D+/', '', (string) ($body['phone'] ?? ''));
    $phone = strlen($phone) >= 10 ? substr($phone, -10) : $phone;
    $venue = sanitize_text_field((string) ($body['venueCity'] ?? ''));

    if (!$name || strlen($phone) !== 10 || !$venue) {
        return new WP_Error('invalid_inquiry', 'Organizer name, 10-digit phone number, and venue/city are required.', ['status' => 400]);
    }

    $inquiries = get_option('aapsarha_event_inquiries', []);
    $inquiry = [
        'id'            => 'INQ-' . (1000 + count($inquiries) + 1),
        'organizerName' => $name,
        'contactEmail'  => sanitize_email((string) ($body['contactEmail'] ?? '')),
        'phone'         => $phone,
        'organization'  => sanitize_text_field((string) ($body['organization'] ?? '')),
        'venueCity'     => $venue,
        'eventType'     => sanitize_text_field((string) ($body['eventType'] ?? 'Corporate Flea')),
        'preferredDate' => sanitize_text_field((string) ($body['preferredDate'] ?? 'Flexible')),
        'message'       => sanitize_textarea_field((string) ($body['message'] ?? '')),
        'createdAt'     => gmdate('c'),
    ];
    $inquiries[] = $inquiry;
    update_option('aapsarha_event_inquiries', $inquiries, false);

    $admin_email = get_option('admin_email');
    if ($admin_email) {
        wp_mail(
            $admin_email,
            'New Aapsarha Event Inquiry: ' . $venue,
            "Organizer: {$name}\nPhone: {$phone}\nVenue: {$venue}\nType: {$inquiry['eventType']}\nDate: {$inquiry['preferredDate']}\nNotes: {$inquiry['message']}"
        );
    }

    return new WP_REST_Response([
        'inquiry' => $inquiry,
        'message' => 'Event invitation received! Our Pune team will reach out shortly.',
    ], 201);
}

function aapsarha_rest_get_instagram() {
    $profile_url = 'https://www.instagram.com/aapsarha/';
    $reels_url = 'https://www.instagram.com/aapsarha/reels/';
    $token = defined('AAPSARHA_INSTAGRAM_TOKEN') ? AAPSARHA_INSTAGRAM_TOKEN : get_option('aapsarha_instagram_token', '');

    if (!$token) {
        return rest_ensure_response([
            'configured' => false,
            'profileUrl' => $profile_url,
            'reelsUrl'   => $reels_url,
            'items'      => [],
        ]);
    }

    $cached = get_transient('aapsarha_ig_feed_cache');
    if (is_array($cached)) {
        return rest_ensure_response($cached);
    }

    $res = wp_remote_get(
        'https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=' . rawurlencode($token),
        ['timeout' => 8]
    );
    $items = [];
    if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
        $json = json_decode(wp_remote_retrieve_body($res), true);
        if (!empty($json['data']) && is_array($json['data'])) {
            $items = $json['data'];
        }
    }

    $payload = [
        'configured' => true,
        'profileUrl' => $profile_url,
        'reelsUrl'   => $reels_url,
        'items'      => $items,
    ];
    set_transient('aapsarha_ig_feed_cache', $payload, 15 * MINUTE_IN_SECONDS);
    return rest_ensure_response($payload);
}

function aapsarha_validate_coupon($code, $subtotal, $phone = '') {
    $code = strtoupper(trim((string) $code));
    if (!$code) {
        return ['valid' => false, 'discount' => 0, 'message' => 'Enter a coupon code.'];
    }
    if (!class_exists('WC_Coupon')) {
        return ['valid' => false, 'discount' => 0, 'message' => 'Coupons unavailable.'];
    }

    $coupon = new WC_Coupon($code);
    if (!$coupon->get_id()) {
        return ['valid' => false, 'discount' => 0, 'message' => "Coupon \"{$code}\" is not valid."];
    }

    $restricted_code = strtoupper(trim((string) get_option('restricted_coupon_code', 'SPECIAL50')));
    if ($code === $restricted_code) {
        $allowed_raw = (string) get_option('allowed_coupon_phones', '');
        $allowed = array_filter(array_map(function ($n) {
            $d = preg_replace('/\D+/', '', $n);
            return strlen($d) >= 10 ? substr($d, -10) : $d;
        }, explode(',', $allowed_raw)));
        $clean_phone = substr(preg_replace('/\D+/', '', (string) $phone), -10);
        if (!$clean_phone || !in_array($clean_phone, $allowed, true)) {
            return ['valid' => false, 'discount' => 0, 'message' => 'Sorry, this coupon is not valid for your phone number.'];
        }
    }

    $min = (float) $coupon->get_minimum_amount();
    if ($min > 0 && $subtotal < $min) {
        return ['valid' => false, 'discount' => 0, 'message' => "Minimum order of ₹{$min} required for {$code}."];
    }

    $amount = (float) $coupon->get_amount();
    $discount = $coupon->get_discount_type() === 'percent'
        ? round(($subtotal * $amount) / 100)
        : min($subtotal, $amount);

    return [
        'valid'    => true,
        'code'     => $code,
        'discount' => (float) $discount,
        'message'  => "Applied {$code}: -₹{$discount}",
    ];
}

function aapsarha_compute_cart($items, $coupon_code = '', $phone = '') {
    if (!is_array($items) || empty($items)) {
        return [
            'items'                  => [],
            'subtotal'               => 0,
            'discount'               => 0,
            'shipping'               => 0,
            'total'                  => 0,
            'freeShippingThreshold'  => AAPSARHA_FREE_SHIPPING_THRESHOLD,
            'amountToFreeShipping'   => AAPSARHA_FREE_SHIPPING_THRESHOLD,
            'freeShippingUnlocked'   => false,
            'couponResult'           => null,
        ];
    }

    $resolved = [];
    $subtotal = 0;

    foreach ($items as $item) {
        $product = wc_get_product((int) ($item['id'] ?? 0));
        if (!$product || $product->get_status() !== 'publish') {
            return new WP_Error('invalid_product', 'One or more products are unavailable.', ['status' => 400]);
        }
        $qty = max(1, (int) ($item['quantity'] ?? 1));
        $unit = (float) $product->get_price();
        $line = $unit * $qty;
        $subtotal += $line;

        $resolved[] = [
            'id'        => $product->get_id(),
            'slug'      => $product->get_slug(),
            'title'     => $product->get_name(),
            'sku'       => $product->get_sku(),
            'unitPrice' => $unit,
            'quantity'  => $qty,
            'color'     => sanitize_text_field((string) ($item['color'] ?? 'Default')),
            'lineTotal' => $line,
            'product'   => $product,
        ];
    }

    $coupon_result = $coupon_code ? aapsarha_validate_coupon($coupon_code, $subtotal, $phone) : null;
    $discount = (!empty($coupon_result['valid'])) ? (float) $coupon_result['discount'] : 0;
    $free_unlocked = $subtotal >= AAPSARHA_FREE_SHIPPING_THRESHOLD;
    $shipping = $free_unlocked ? 0 : AAPSARHA_FLAT_SHIPPING_FEE;
    $total = max(0, $subtotal - $discount) + $shipping;

    return [
        'items'                  => $resolved,
        'subtotal'               => $subtotal,
        'discount'               => $discount,
        'shipping'               => $shipping,
        'total'                  => $total,
        'freeShippingThreshold'  => AAPSARHA_FREE_SHIPPING_THRESHOLD,
        'amountToFreeShipping'   => max(0, AAPSARHA_FREE_SHIPPING_THRESHOLD - $subtotal),
        'freeShippingUnlocked'   => $free_unlocked,
        'couponResult'           => $coupon_result,
    ];
}

function aapsarha_rest_cart_summary(WP_REST_Request $request) {
    $body = $request->get_json_params() ?: [];
    $summary = aapsarha_compute_cart($body['items'] ?? [], $body['couponCode'] ?? '', $body['phone'] ?? '');
    if (is_wp_error($summary)) {
        return $summary;
    }
    $summary['items'] = array_map(function ($i) {
        unset($i['product']);
        return $i;
    }, $summary['items']);
    return rest_ensure_response($summary);
}

function aapsarha_rest_checkout_order(WP_REST_Request $request) {
    if (!function_exists('wc_create_order')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $body = $request->get_json_params() ?: [];
    $customer = $body['customer'] ?? [];
    $items = $body['items'] ?? [];
    $payment_method = sanitize_text_field((string) ($body['paymentMethod'] ?? 'razorpay'));
    $coupon_code = sanitize_text_field((string) ($body['couponCode'] ?? ''));

    $full_name = sanitize_text_field((string) ($customer['fullName'] ?? ''));
    $phone = substr(preg_replace('/\D+/', '', (string) ($customer['phone'] ?? '')), -10);
    $address = sanitize_text_field((string) ($customer['address'] ?? ''));
    $pincode = sanitize_text_field((string) ($customer['pincode'] ?? ''));

    if (!$full_name || strlen($phone) !== 10 || !$address || !preg_match('/^\d{6}$/', $pincode)) {
        return new WP_Error('invalid_checkout', 'Full name, 10-digit phone, address, and 6-digit pincode are required.', ['status' => 400]);
    }
    if (!in_array($payment_method, ['razorpay', 'phonepe'], true)) {
        return new WP_Error('invalid_payment', 'Select Razorpay or PhonePe.', ['status' => 400]);
    }

    $summary = aapsarha_compute_cart($items, $coupon_code, $phone);
    if (is_wp_error($summary)) {
        return $summary;
    }
    if (empty($summary['items'])) {
        return new WP_Error('empty_bag', 'Your bag is empty.', ['status' => 400]);
    }
    if ($coupon_code && empty($summary['couponResult']['valid'])) {
        return new WP_Error('invalid_coupon', $summary['couponResult']['message'] ?? 'Invalid coupon.', ['status' => 400]);
    }

    $order = wc_create_order();
    foreach ($summary['items'] as $entry) {
        $order->add_product($entry['product'], $entry['quantity']);
    }

    $name_parts = explode(' ', $full_name, 2);
    $billing = [
        'first_name' => $name_parts[0],
        'last_name'  => $name_parts[1] ?? '',
        'email'      => sanitize_email((string) ($customer['email'] ?? '')),
        'phone'      => $phone,
        'address_1'  => $address,
        'city'       => sanitize_text_field((string) ($customer['city'] ?? 'Pune')),
        'state'      => sanitize_text_field((string) ($customer['state'] ?? 'MH')),
        'postcode'   => $pincode,
        'country'    => 'IN',
    ];
    $order->set_address($billing, 'billing');
    $order->set_address($billing, 'shipping');

    $shipping_item = new WC_Order_Item_Shipping();
    $shipping_item->set_method_title($summary['shipping'] === 0 ? 'Free shipping' : 'Delivery Charges');
    $shipping_item->set_total($summary['shipping']);
    $order->add_item($shipping_item);

    if ($coupon_code && !empty($summary['couponResult']['valid'])) {
        $order->apply_coupon($coupon_code);
    }

    $order->set_payment_method($payment_method);
    $order->set_payment_method_title($payment_method === 'razorpay' ? 'UPI/Card/NetBanking - Razorpay' : 'PhonePe Payment Solutions');
    $order->calculate_totals();
    $order->update_status('pending', 'Created via Aapsarha headless storefront.');
    $order->save();

    $clean_items = array_map(function ($i) {
        unset($i['product']);
        return $i;
    }, $summary['items']);

    return new WP_REST_Response([
        'order' => [
            'orderId'        => (string) $order->get_order_number(),
            'wcOrderId'      => $order->get_id(),
            'status'         => $order->get_status(),
            'paymentMethod'  => $payment_method,
            'paymentUrl'     => $order->get_checkout_payment_url(),
            'customer'       => [
                'fullName' => $full_name,
                'email'    => $billing['email'],
                'phone'    => $phone,
                'address'  => $address,
                'city'     => $billing['city'],
                'state'    => $billing['state'],
                'pincode'  => $pincode,
            ],
            'items'          => $clean_items,
            'subtotal'       => $summary['subtotal'],
            'discount'       => $summary['discount'],
            'shipping'       => $summary['shipping'],
            'total'          => (float) $order->get_total(),
            'createdAt'      => gmdate('c'),
        ],
    ], 201);
}

function aapsarha_rest_get_order(WP_REST_Request $request) {
    if (!function_exists('wc_get_order')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $id_param = sanitize_text_field((string) $request->get_param('order_id'));
    $numeric = (int) preg_replace('/\D+/', '', $id_param);
    $order = $numeric ? wc_get_order($numeric) : null;
    if (!$order) {
        return new WP_Error('not_found', 'Order not found.', ['status' => 404]);
    }

    $items = [];
    foreach ($order->get_items() as $item) {
        $items[] = [
            'id'        => $item->get_product_id(),
            'title'     => $item->get_name(),
            'color'     => '',
            'quantity'  => $item->get_quantity(),
            'lineTotal' => (float) $item->get_total(),
        ];
    }

    return rest_ensure_response([
        'order' => [
            'orderId'       => (string) $order->get_order_number(),
            'status'        => $order->get_status(),
            'paymentMethod' => $order->get_payment_method(),
            'customer'      => [
                'fullName' => trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()),
                'city'     => $order->get_billing_city(),
                'pincode'  => $order->get_billing_postcode(),
            ],
            'items'         => $items,
            'total'         => (float) $order->get_total(),
            'createdAt'     => $order->get_date_created() ? $order->get_date_created()->date('c') : '',
        ],
    ]);
}
