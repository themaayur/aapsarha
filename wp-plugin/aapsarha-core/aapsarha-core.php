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
 * Emit CORS and security headers for headless frontend requests on /wp-json/aapsarha/v1/*
 */
function aapsarha_send_cors_headers() {
    $opt_origin = function_exists('get_option') ? trim((string) get_option('aapsarha_frontend_origin', '*')) : '*';
    $configured = defined('AAPSARHA_FRONTEND_ORIGIN') ? AAPSARHA_FRONTEND_ORIGIN : ($opt_origin ?: '*');
    $req_origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string) $_SERVER['HTTP_ORIGIN']) : '';

    if ($configured === '*') {
        header('Access-Control-Allow-Origin: *');
    } else {
        $allowed = array_filter(array_map('trim', explode(',', $configured)));
        header('Vary: Origin');
        if ($req_origin && in_array($req_origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $req_origin);
        }
    }

    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Aapsarha-Token');
    header('Access-Control-Max-Age: 86400');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    if ((function_exists('is_ssl') && is_ssl()) || (isset($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) === 'on')) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
}

add_action('init', function () {
    if (function_exists('register_post_status')) {
        register_post_status('wc-dispatched', [
            'label'                     => 'Dispatched',
            'public'                    => true,
            'exclude_from_search'       => false,
            'show_in_admin_all_list'    => true,
            'show_in_admin_status_list' => true,
            'label_count'               => function_exists('_n_noop')
                ? _n_noop('Dispatched <span class="count">(%s)</span>', 'Dispatched <span class="count">(%s)</span>')
                : ['Dispatched <span class="count">(%s)</span>', 'Dispatched <span class="count">(%s)</span>'],
        ]);
    }

    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : '';
    $uri = isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '';
    if ($method === 'OPTIONS' && strpos($uri, '/wp-json/aapsarha/v1/') !== false) {
        aapsarha_send_cors_headers();
        if (function_exists('status_header')) {
            status_header(204);
        } else {
            header('HTTP/1.1 204 No Content');
        }
        exit;
    }
}, 1);

add_filter('xmlrpc_enabled', '__return_false');

/**
 * Block WP REST user enumeration (/wp/v2/users) for callers without list_users capability.
 */
add_filter('rest_endpoints', function ($endpoints) {
    if (!function_exists('current_user_can') || !current_user_can('list_users')) {
        unset($endpoints['/wp/v2/users']);
        unset($endpoints['/wp/v2/users/(?P<id>[\d]+)']);
    }
    return $endpoints;
});

/**
 * Enable CORS and security headers for headless frontend requests on /wp-json/aapsarha/v1/*
 */
add_action('rest_api_init', function () {
    add_filter('rest_pre_serve_request', function ($served, $result, $request) {
        $route = $request->get_route();
        if (strpos($route, '/aapsarha/v1/') === 0) {
            aapsarha_send_cors_headers();

            if (
                $request->get_method() === 'GET' &&
                preg_match('#^/aapsarha/v1/(products(/[^/]+)?|categories|events|instagram)$#', $route)
            ) {
                header('Cache-Control: public, max-age=30, stale-while-revalidate=60');
            } else {
                header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
                header('X-LiteSpeed-Cache-Control: no-cache');
            }
        }
        return $served;
    }, 10, 3);
}, 15);

function aapsarha_get_client_ip() {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    return preg_replace('/[^a-fA-F0-9.:]/', '', (string) $ip) ?: '127.0.0.1';
}

function aapsarha_check_rate_limit($bucket, $limit = 10, $window_seconds = 300) {
    if (!function_exists('get_transient') || !function_exists('set_transient')) {
        return true;
    }
    $key = 'aapsarha_rl_' . md5($bucket . '|' . aapsarha_get_client_ip());
    $entry = get_transient($key);
    $now = time();
    if (!is_array($entry) || ($entry['reset'] ?? 0) <= $now) {
        set_transient($key, ['count' => 1, 'reset' => $now + $window_seconds], $window_seconds);
        return true;
    }
    if ((int) ($entry['count'] ?? 0) >= $limit) {
        return new WP_Error(
            'rate_limited',
            'Too many requests. Please wait a moment and try again.',
            ['status' => 429]
        );
    }
    $entry['count'] = (int) $entry['count'] + 1;
    $ttl = max(1, (int) $entry['reset'] - $now);
    set_transient($key, $entry, $ttl);
    return true;
}

function aapsarha_get_auth_secret() {
    if (defined('AAPSARHA_AUTH_SECRET') && AAPSARHA_AUTH_SECRET) {
        return (string) AAPSARHA_AUTH_SECRET;
    }
    if (defined('AAPSARHA_TOKEN_SECRET') && AAPSARHA_TOKEN_SECRET) {
        return (string) AAPSARHA_TOKEN_SECRET;
    }
    $saved = function_exists('get_option') ? (string) get_option('aapsarha_auth_secret', '') : '';
    if ($saved !== '') {
        return $saved;
    }
    $seed = function_exists('wp_salt') ? wp_salt('auth') : bin2hex(random_bytes(32));
    if (function_exists('update_option')) {
        update_option('aapsarha_auth_secret', $seed, false);
    }
    return $seed;
}

function aapsarha_issue_customer_token($phone, $ttl_seconds = 2592000) {
    $clean = substr(preg_replace('/\D+/', '', (string) $phone), -10);
    $payload = base64_encode(json_encode([
        'phone' => $clean,
        'exp'   => time() + $ttl_seconds,
    ]));
    $sig = hash_hmac('sha256', $payload, aapsarha_get_auth_secret());
    return $payload . '.' . $sig;
}

function aapsarha_verify_customer_token($token) {
    $token = trim((string) $token);
    if (!$token || strpos($token, '.') === false) {
        return null;
    }
    list($payload_b64, $sig) = explode('.', $token, 2);
    $expected = hash_hmac('sha256', $payload_b64, aapsarha_get_auth_secret());
    if (!hash_equals($expected, $sig)) {
        return null;
    }
    $decoded = json_decode((string) base64_decode($payload_b64, true), true);
    if (!is_array($decoded) || empty($decoded['phone']) || (int) ($decoded['exp'] ?? 0) <= time()) {
        return null;
    }
    return $decoded;
}

function aapsarha_extract_bearer_token(WP_REST_Request $request) {
    $custom = trim((string) $request->get_header('x-aapsarha-token'));
    if ($custom !== '') {
        return $custom;
    }
    $auth = trim((string) $request->get_header('authorization'));
    if (stripos($auth, 'Bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    return '';
}

function aapsarha_require_customer_auth(WP_REST_Request $request, $expected_phone = '') {
    $token = aapsarha_extract_bearer_token($request);
    $claims = aapsarha_verify_customer_token($token);
    if (!$claims) {
        return new WP_Error('unauthorized', 'Please sign in to access your account data.', ['status' => 401]);
    }
    if ($expected_phone !== '' && $claims['phone'] !== $expected_phone) {
        return new WP_Error('forbidden', 'You can only access your own account data.', ['status' => 403]);
    }
    return $claims;
}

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

    register_rest_route($ns, '/products/(?P<slug>[a-zA-Z0-9\-_]+)/reviews', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_product_reviews',
    ]);

    register_rest_route($ns, '/products/(?P<slug>[a-zA-Z0-9\-_]+)/reviews', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_create_product_review',
    ]);

    register_rest_route($ns, '/products/(?P<slug>[a-zA-Z0-9\-_]+)/waitlist', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_subscribe_stock_waitlist',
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

    register_rest_route($ns, '/payment/config', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_payment_config',
    ]);

    register_rest_route($ns, '/orders/checkout', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_checkout_order',
    ]);

    register_rest_route($ns, '/orders/verify-payment', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_verify_payment',
    ]);

    register_rest_route($ns, '/customer/otp/send', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_customer_otp_send',
    ]);

    register_rest_route($ns, '/customer/otp/verify', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_customer_otp_verify',
    ]);

    register_rest_route($ns, '/customer/profile', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_customer_profile',
    ]);

    register_rest_route($ns, '/orders/by-customer', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_customer_orders',
    ]);

    register_rest_route($ns, '/customer/wishlist', [
        'methods'             => ['GET', 'POST'],
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_customer_wishlist',
    ]);

    register_rest_route($ns, '/webhooks/razorpay', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_razorpay_webhook',
    ]);

    register_rest_route($ns, '/orders/(?P<order_id>[a-zA-Z0-9\-_]+)/pay-online', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_pay_cod_order_online',
    ]);

    register_rest_route($ns, '/orders/(?P<order_id>[a-zA-Z0-9\-_]+)', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_rest_get_order',
    ]);
});

if (function_exists('add_filter')) {
    add_filter('wc_order_statuses', 'aapsarha_register_dispatched_order_status');
    add_filter('woocommerce_email_styles', 'aapsarha_wc_email_styles', 20, 2);
    add_action('woocommerce_email', 'aapsarha_wc_override_email_chrome', 20);
    add_filter('woocommerce_email_from_name', 'aapsarha_wc_email_brand_replace', 20);
    add_filter('woocommerce_email_from_address', 'aapsarha_wc_email_from_address', 20);
    add_filter('woocommerce_email_headers', 'aapsarha_wc_email_reply_to_headers', 20, 3);
    add_filter('woocommerce_email_footer_text', 'aapsarha_wc_email_footer_text', 20);
    add_filter('woocommerce_email_format_string', 'aapsarha_wc_email_brand_replace', 20);
    add_filter('woocommerce_email_subject_customer_on_hold_order', 'aapsarha_wc_subject_order_confirmed', 20, 2);
    add_filter('woocommerce_email_subject_customer_processing_order', 'aapsarha_wc_subject_order_confirmed', 20, 2);
    add_filter('woocommerce_email_subject_customer_failed_order', 'aapsarha_wc_subject_order_failed', 20, 2);
    add_filter('woocommerce_email_subject_customer_completed_order', 'aapsarha_wc_subject_order_completed', 20, 2);
    add_filter('woocommerce_email_subject_customer_cancelled_order', 'aapsarha_wc_subject_order_cancelled', 20, 2);
    add_filter('woocommerce_email_subject_customer_refunded_order', 'aapsarha_wc_subject_order_refunded', 20, 2);
    add_filter('woocommerce_email_subject_new_order', 'aapsarha_wc_subject_admin_new_order', 20, 2);
    add_filter('woocommerce_email_heading_customer_on_hold_order', 'aapsarha_wc_cod_on_hold_heading', 20, 2);
    add_action('woocommerce_order_status_dispatched', 'aapsarha_send_order_dispatched_email', 20, 2);
    add_action('template_redirect', 'aapsarha_redirect_api_frontend_to_storefront', 1);
}

function aapsarha_redirect_api_frontend_to_storefront() {
    if (
        (function_exists('is_admin') && is_admin())
        || (function_exists('wp_doing_ajax') && wp_doing_ajax())
        || (function_exists('wp_doing_cron') && wp_doing_cron())
        || (defined('REST_REQUEST') && REST_REQUEST)
        || (defined('WP_CLI') && WP_CLI)
    ) {
        return;
    }
    $uri = $_SERVER['REQUEST_URI'] ?? '/';
    if (
        strpos($uri, '/wp-json') === 0
        || strpos($uri, '/wp-admin') === 0
        || strpos($uri, '/wp-login.php') === 0
        || strpos($uri, '/wp-content') === 0
        || strpos($uri, '/wp-includes') === 0
    ) {
        return;
    }
    $target = aapsarha_storefront_base_url();
    if ($target && function_exists('wp_redirect')) {
        wp_redirect($target, 302);
        exit;
    }
}

function aapsarha_wc_override_email_chrome($mailer) {
    if ($mailer && function_exists('remove_action') && function_exists('add_action')) {
        remove_action('woocommerce_email_header', [$mailer, 'email_header'], 10);
        remove_action('woocommerce_email_footer', [$mailer, 'email_footer'], 10);
        remove_action('woocommerce_email_order_details', [$mailer, 'order_details'], 10);
        remove_action('woocommerce_email_customer_details', [$mailer, 'customer_details'], 10);
        add_action('woocommerce_email_header', 'aapsarha_wc_custom_email_header', 10, 2);
        add_action('woocommerce_email_footer', 'aapsarha_wc_custom_email_footer', 10, 1);
        add_action('woocommerce_email_order_details', 'aapsarha_wc_custom_order_details', 20, 4);
    }
}

function aapsarha_wc_email_from_address($from_email = '') {
    return 'support@aapsarha.com';
}

function aapsarha_wc_email_reply_to_headers($headers, $email_id = '', $order = null) {
    if (is_array($headers)) {
        $has_reply = false;
        foreach ($headers as $h) {
            if (stripos((string) $h, 'Reply-To:') === 0) {
                $has_reply = true;
                break;
            }
        }
        if (!$has_reply && $email_id !== 'new_order') {
            $headers[] = 'Reply-To: Aapsarha Support <support@aapsarha.com>';
        }
        return $headers;
    }
    $header_str = (string) $headers;
    if (stripos($header_str, 'Reply-To:') === false && $email_id !== 'new_order') {
        $header_str .= "Reply-To: Aapsarha Support <support@aapsarha.com>\r\n";
    }
    return $header_str;
}

function aapsarha_wc_subject_order_confirmed($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    return $num !== '' ? "Your Aapsarha Order #{$num} is Confirmed" : 'Your Aapsarha Order is Confirmed';
}

function aapsarha_wc_subject_order_failed($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    return $num !== '' ? "Action Needed: Payment Pending for Order #{$num}" : 'Action Needed: Payment Pending';
}

function aapsarha_wc_subject_order_completed($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    return $num !== '' ? "Delivered: Aapsarha Order #{$num}" : 'Delivered: Aapsarha Order';
}

function aapsarha_wc_subject_order_cancelled($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    return $num !== '' ? "Cancelled: Aapsarha Order #{$num}" : 'Cancelled: Aapsarha Order';
}

function aapsarha_wc_subject_order_refunded($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    return $num !== '' ? "Refund Processed for Aapsarha Order #{$num}" : 'Refund Processed for Aapsarha Order';
}

function aapsarha_wc_subject_admin_new_order($subject, $order = null) {
    $num = ($order && method_exists($order, 'get_order_number')) ? (string) $order->get_order_number() : '';
    $total = ($order && method_exists($order, 'get_total')) ? (float) $order->get_total() : 0.0;
    $amt = (abs($total - round($total)) < 0.005) ? number_format($total, 0) : number_format($total, 2);
    return $num !== '' ? "New Aapsarha Order #{$num} (₹{$amt})" : 'New Aapsarha Order';
}

function aapsarha_wc_cod_on_hold_subject($subject, $order = null) {
    return aapsarha_wc_subject_order_confirmed($subject, $order);
}

function aapsarha_wc_cod_on_hold_heading($heading, $order = null) {
    if ($order && method_exists($order, 'get_payment_method') && strtolower((string) $order->get_payment_method()) === 'cod') {
        $first = method_exists($order, 'get_billing_first_name') ? trim((string) $order->get_billing_first_name()) : '';
        return $first !== '' ? "Thank you for your order, {$first}" : 'Thank you for your order';
    }
    return aapsarha_wc_email_brand_replace($heading);
}

function aapsarha_register_dispatched_order_status($statuses) {
    if (!is_array($statuses)) {
        $statuses = [];
    }
    $updated = [];
    $inserted = false;
    foreach ($statuses as $key => $label) {
        $updated[$key] = $label;
        if ($key === 'wc-processing') {
            $updated['wc-dispatched'] = 'Dispatched';
            $inserted = true;
        }
    }
    if (!$inserted) {
        $updated['wc-dispatched'] = 'Dispatched';
    }
    return $updated;
}

function aapsarha_wc_email_brand_replace($text) {
    $text = str_ireplace('Aapsarha API', 'Aapsarha', (string) $text);
    return str_replace(['—', '–'], '', $text);
}

function aapsarha_storefront_base_url() {
    $const_origin = defined('AAPSARHA_FRONTEND_ORIGIN') ? trim((string) AAPSARHA_FRONTEND_ORIGIN) : '';
    $opt = function_exists('get_option') ? trim((string) get_option('aapsarha_frontend_origin', '')) : '';
    $raw = $const_origin ?: $opt;
    if ($raw && $raw !== '*' && preg_match('#^https?://#i', $raw)) {
        $parts = array_filter(array_map('trim', explode(',', $raw)));
        if (!empty($parts)) {
            return rtrim($parts[0], '/');
        }
    }
    return 'https://aapsarha.com';
}

function aapsarha_email_btn($url, $label, $variant = 'primary') {
    $safe_url = function_exists('esc_url') ? esc_url($url) : esc_attr($url);
    $safe_label = esc_html($label);
    $style = $variant === 'secondary'
        ? 'display:inline-block;background-color:#FFFFFF;color:#111111;border:1px solid #111111;text-decoration:none;padding:10px 15px;border-radius:8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin:0 6px 6px 0;'
        : 'display:inline-block;background-color:#111111;color:#F8F6F0;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin:0 6px 6px 0;';
    return '<a class="aapsarha-btn aapsarha-btn-' . esc_attr($variant) . '" href="' . $safe_url . '" style="' . $style . '">' . $safe_label . '</a>';
}

function aapsarha_email_head_tags($extra_css = '') {
    return '<meta charset="UTF-8" />'
        . '<meta name="viewport" content="width=device-width,initial-scale=1.0" />'
        . '<meta name="color-scheme" content="light only" />'
        . '<meta name="supported-color-schemes" content="light only" />'
        . '<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />'
        . '<style>'
        . "@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');"
        . ':root { color-scheme: light only; supported-color-schemes: light only; }'
        . "body { margin: 0; padding: 0; background-color: #F8F6F0; color: #111111; font-family: 'Plus Jakarta Sans', Roboto, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; }"
        . '@media only screen and (max-width:480px){.aap-pad{padding:18px 16px !important;}.aap-h1{font-size:20px !important;}.aap-meta-col{display:block !important;width:100% !important;padding:0 0 8px 0 !important;}.aap-addr-col{display:block !important;width:100% !important;padding:0 0 12px 0 !important;}}'
        . $extra_css
        . '</style>';
}

function aapsarha_email_footer_html($front) {
    return '<tr><td style="padding:14px 18px;background-color:#F8F6F0;border-top:1px solid #E6DFD3;text-align:center;font-family:\'Plus Jakarta Sans\',Roboto,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Arial,sans-serif;font-size:11px;color:#666666;">'
        . '<a href="mailto:support@aapsarha.com" style="color:#111111;text-decoration:none;font-weight:600;">support@aapsarha.com</a> &middot; <a href="' . esc_attr($front) . '" style="color:#111111;text-decoration:none;font-weight:600;">aapsarha.com</a>'
        . '</td></tr>';
}

function aapsarha_wrap_branded_email($heading, $body_html, $kicker = '') {
    $safe_heading = esc_html(aapsarha_wc_email_brand_replace((string) $heading));
    $clean_kicker = aapsarha_wc_email_brand_replace((string) $kicker);
    $clean_body = aapsarha_wc_email_brand_replace((string) $body_html);
    $front = aapsarha_storefront_base_url();
    $logo_url = function_exists('esc_url') ? esc_url($front . '/brand/logo-email.png') : esc_attr($front . '/brand/logo-email.png');
    $kicker_html = $clean_kicker !== ''
        ? '<p style="margin:0 0 6px;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#B8925A;">' . esc_html($clean_kicker) . '</p>'
        : '';

    return '<!DOCTYPE html>'
        . '<html lang="en"><head>'
        . aapsarha_email_head_tags()
        . '</head>'
        . '<body style="margin:0;padding:0;background-color:#F8F6F0;color:#111111;font-family:\'Plus Jakarta Sans\',Roboto,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Arial,sans-serif;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F6F0;padding:20px 12px;">'
        . '<tr><td align="center">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #E6DFD3;border-radius:12px;overflow:hidden;">'
        . '<tr><td style="padding:20px 24px 16px;border-bottom:2px solid #B8925A;text-align:center;background-color:#FFFFFF;">'
        . '<img src="' . $logo_url . '" alt="Aapsarha" style="height:30px;width:auto;display:inline-block;border:0;background-color:#FFFFFF;" />'
        . '</td></tr>'
        . '<tr><td class="aap-pad" style="padding:24px 24px 20px;background-color:#FFFFFF;color:#111111;font-family:\'Plus Jakarta Sans\',Roboto,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Arial,sans-serif;font-size:14px;line-height:1.55;">'
        . $kicker_html
        . '<h1 class="aap-h1" style="margin:0 0 12px;font-family:\'Playfair Display\',Georgia,serif;font-size:23px;font-weight:500;line-height:1.25;color:#111111;">' . $safe_heading . '</h1>'
        . $clean_body
        . '</td></tr>'
        . aapsarha_email_footer_html($front)
        . '</table>'
        . '</td></tr></table>'
        . '</body></html>';
}

function aapsarha_wc_email_styles($css, $email = null) {
    $custom = "\n"
        . ":root { color-scheme: light only; supported-color-schemes: light only; }\n"
        . "body, #wrapper { background-color: #F8F6F0 !important; color: #111111 !important; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif !important; padding: 20px 12px !important; }\n"
        . "#template_container { max-width: 540px !important; background-color: #FFFFFF !important; border: 1px solid #E6DFD3 !important; border-radius: 12px !important; box-shadow: none !important; overflow: hidden !important; }\n"
        . "#template_header { border-bottom: 2px solid #B8925A !important; background-color: #FFFFFF !important; }\n"
        . "#body_content { background-color: #FFFFFF !important; color: #111111 !important; }\n"
        . "#body_content_inner { color: #111111 !important; font-size: 14px !important; line-height: 1.55 !important; padding: 0 !important; }\n"
        . "#body_content h2, #body_content h3 { font-family: 'Playfair Display', Georgia, serif !important; color: #111111 !important; font-size: 16px !important; }\n"
        . "#body_content_inner a.aapsarha-btn-primary { background-color: #111111 !important; color: #F8F6F0 !important; }\n"
        . "#body_content_inner a.aapsarha-btn-secondary { background-color: #FFFFFF !important; color: #111111 !important; border: 1px solid #111111 !important; }\n";
    return (string) $css . $custom;
}

function aapsarha_wc_is_managed_order_email($email) {
    if (!$email || !is_object($email) || empty($email->id) || empty($email->object) || !method_exists($email->object, 'get_id')) {
        return false;
    }
    return in_array($email->id, [
        'customer_on_hold_order',
        'customer_processing_order',
        'customer_failed_order',
        'customer_completed_order',
        'customer_cancelled_order',
        'customer_refunded_order',
        'new_order',
    ], true);
}

function aapsarha_wc_custom_email_header($email_heading, $email = null) {
    if (aapsarha_wc_is_managed_order_email($email)) {
        $GLOBALS['__aapsarha_wc_full_replace'] = $email;
        $GLOBALS['__aapsarha_wc_email_context_active'] = true;
        $GLOBALS['__aapsarha_wc_email_context'] = $email;
        ob_start();
        return;
    }
    $GLOBALS['__aapsarha_wc_full_replace'] = null;
    $heading_str = (string) $email_heading;
    if ($email && is_object($email) && isset($email->id) && $email->id === 'customer_on_hold_order' && isset($email->object)) {
        $heading_str = aapsarha_wc_cod_on_hold_heading($heading_str, $email->object);
    }
    $clean_heading = esc_html(aapsarha_wc_email_brand_replace($heading_str));
    $front = aapsarha_storefront_base_url();
    $logo_url = function_exists('esc_url') ? esc_url($front . '/brand/logo-email.png') : esc_attr($front . '/brand/logo-email.png');

    echo '<!DOCTYPE html><html lang="en"><head>'
        . aapsarha_email_head_tags()
        . '</head>'
        . '<body style="margin:0;padding:0;background-color:#F8F6F0;color:#111111;font-family:\'Plus Jakarta Sans\',-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;">'
        . '<div id="wrapper" style="background-color:#F8F6F0;padding:20px 12px;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">'
        . '<table id="template_container" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #E6DFD3;border-radius:12px;overflow:hidden;">'
        . '<tr><td style="padding:20px 24px 16px;border-bottom:2px solid #B8925A;text-align:center;background-color:#FFFFFF;">'
        . '<img src="' . $logo_url . '" alt="Aapsarha" style="height:30px;width:auto;display:inline-block;border:0;background-color:#FFFFFF;" />'
        . '</td></tr>'
        . '<tr><td id="body_content" class="aap-pad" style="padding:24px 24px 20px;background-color:#FFFFFF;color:#111111;">'
        . '<h1 class="aap-h1" style="margin:0 0 12px;font-family:\'Playfair Display\',Georgia,serif;font-size:22px;font-weight:500;line-height:1.25;color:#111111;">' . $clean_heading . '</h1>'
        . '<div id="body_content_inner" style="color:#111111;font-size:14px;line-height:1.55;">';

    $GLOBALS['__aapsarha_wc_email_context_active'] = true;
    $GLOBALS['__aapsarha_wc_email_context'] = $email;
    ob_start();
}

function aapsarha_wc_clean_wc_body_html($html, $email = null) {
    $clean = aapsarha_wc_email_brand_replace((string) $html);
    $is_cod_on_hold = false;
    if ($email && is_object($email) && isset($email->id) && $email->id === 'customer_on_hold_order' && isset($email->object)) {
        $ord = $email->object;
        if (method_exists($ord, 'get_payment_method') && strtolower((string) $ord->get_payment_method()) === 'cod') {
            $is_cod_on_hold = true;
        }
    }
    if ($is_cod_on_hold || stripos($clean, 'on-hold until we confirm') !== false) {
        $clean = preg_replace(
            '/<p[^>]*>[^<]*on-hold until we confirm[^<]*<\/p>/i',
            '<p style="margin:0 0 14px;color:#666666;">Your Cash on Delivery order is confirmed and being prepared.</p>',
            $clean
        );
        $clean = preg_replace(
            '/[^.\n]*on-hold until we confirm[^.\n]*\.?/i',
            'Your Cash on Delivery order is confirmed and being prepared.',
            $clean
        );
    }
    return $clean;
}

function aapsarha_wc_custom_email_footer($email = null) {
    if (!empty($GLOBALS['__aapsarha_wc_full_replace'])) {
        $ctx_email = $GLOBALS['__aapsarha_wc_full_replace'];
        if (!empty($GLOBALS['__aapsarha_wc_email_context_active'])) {
            ob_end_clean();
        }
        $GLOBALS['__aapsarha_wc_full_replace'] = null;
        $GLOBALS['__aapsarha_wc_email_context_active'] = false;
        $GLOBALS['__aapsarha_wc_email_context'] = null;
        echo aapsarha_render_wc_order_email_html($ctx_email->id, $ctx_email->object, $ctx_email);
        return;
    }
    if (!empty($GLOBALS['__aapsarha_wc_email_context_active'])) {
        $inner = ob_get_clean();
        $ctx_email = $email ?: ($GLOBALS['__aapsarha_wc_email_context'] ?? null);
        $GLOBALS['__aapsarha_wc_email_context_active'] = false;
        $GLOBALS['__aapsarha_wc_email_context'] = null;
        echo aapsarha_wc_clean_wc_body_html($inner, $ctx_email);
    }
    $front = aapsarha_storefront_base_url();
    echo '</div></td></tr>'
        . aapsarha_email_footer_html($front)
        . '</table></td></tr></table></div></body></html>';
}

function aapsarha_wc_email_header($email_heading, $email = null) {
    return aapsarha_wc_email_brand_replace((string) $email_heading);
}

function aapsarha_wc_email_footer($email = null) {
    return '';
}

function aapsarha_wc_email_footer_text($footer_text) {
    $clean = trim(aapsarha_wc_email_brand_replace((string) $footer_text));
    return $clean !== '' ? $clean : 'Aapsarha';
}

function aapsarha_format_email_inr($amount) {
    $val = (float) $amount;
    $formatted = (abs($val - round($val)) < 0.005) ? number_format($val, 0) : number_format($val, 2);
    return '&#8377;' . $formatted;
}

function aapsarha_format_order_address_fallback($addr) {
    if (!is_array($addr) || empty($addr)) {
        return '';
    }
    $name = trim(($addr['first_name'] ?? '') . ' ' . ($addr['last_name'] ?? ''));
    $lines = array_filter([
        $name,
        $addr['address_1'] ?? '',
        trim(($addr['city'] ?? '') . (($addr['state'] ?? '') !== '' ? ', ' . $addr['state'] : '') . (($addr['postcode'] ?? '') !== '' ? ' ' . $addr['postcode'] : '')),
        !empty($addr['phone']) ? 'Phone: ' . $addr['phone'] : '',
    ]);
    return implode('<br />', array_map('esc_html', $lines));
}

function aapsarha_render_order_summary_card($order, $opts = []) {
    if (!$order || !method_exists($order, 'get_id')) {
        return '';
    }

    $front = aapsarha_storefront_base_url();
    $order_num = (string) $order->get_order_number();
    $gift_note = method_exists($order, 'get_meta') ? trim((string) $order->get_meta('_aapsarha_gift_note')) : '';

    $date_str = '';
    if (method_exists($order, 'get_date_created')) {
        $dt = $order->get_date_created();
        if ($dt && method_exists($dt, 'date_i18n')) {
            $date_str = $dt->date_i18n('d M Y');
        } elseif ($dt instanceof DateTimeInterface) {
            $date_str = $dt->format('d M Y');
        }
    }
    if ($date_str === '') {
        $date_str = gmdate('d M Y');
    }

    $payment_title = isset($opts['payment']) ? (string) $opts['payment'] : '';
    if ($payment_title === '' && method_exists($order, 'get_payment_method_title')) {
        $payment_title = trim((string) $order->get_payment_method_title());
    }
    if ($payment_title === '' && method_exists($order, 'get_payment_method')) {
        $pm = strtolower((string) $order->get_payment_method());
        $payment_title = $pm === 'cod' ? 'Cash on Delivery' : ($pm !== '' ? ucfirst($pm) : 'Online Payment');
    }

    $items_rows = '';
    $computed_sub = 0.0;
    foreach ((array) $order->get_items() as $item) {
        $name = '';
        $qty = 1;
        $line_total = 0.0;
        $meta_parts = [];

        if (is_object($item) && method_exists($item, 'get_name')) {
            $name = (string) $item->get_name();
            $qty = method_exists($item, 'get_quantity') ? max(1, (int) $item->get_quantity()) : 1;
            $line_total = method_exists($item, 'get_total') ? (float) $item->get_total() : 0.0;
            if (method_exists($item, 'get_product')) {
                $prod = $item->get_product();
                if ($prod && method_exists($prod, 'get_sku') && $prod->get_sku()) {
                    $meta_parts[] = 'SKU ' . $prod->get_sku();
                }
            }
            if (method_exists($item, 'get_formatted_meta_data')) {
                foreach ((array) $item->get_formatted_meta_data('_', true) as $m) {
                    $label = wp_strip_all_tags((string) ($m->display_key ?? ''));
                    $val = wp_strip_all_tags((string) ($m->display_value ?? ''));
                    if ($label !== '' && $val !== '') {
                        $meta_parts[] = $label . ': ' . $val;
                    }
                }
            }
        } elseif (is_array($item) && isset($item['p'])) {
            $p = $item['p'];
            $qty = max(1, (int) ($item['q'] ?? 1));
            $name = method_exists($p, 'get_name') ? (string) $p->get_name() : 'Jewelry Piece';
            $line_total = (method_exists($p, 'get_price') ? (float) $p->get_price() : 0.0) * $qty;
            if (method_exists($p, 'get_sku') && $p->get_sku()) {
                $meta_parts[] = 'SKU ' . $p->get_sku();
            }
        }

        if ($name === '') {
            continue;
        }
        $computed_sub += $line_total;
        $meta_parts[] = 'Qty ' . (int) $qty;
        $meta_html = '<span style="display:block;font-size:12px;color:#666666;margin-top:2px;">' . esc_html(implode(' · ', $meta_parts)) . '</span>';

        $items_rows .= '<tr>'
            . '<td style="padding:8px 12px 8px 0;border-bottom:1px solid #E6DFD3;vertical-align:top;font-size:14px;color:#111111;">'
            . '<strong style="color:#111111;">' . esc_html($name) . '</strong>'
            . $meta_html
            . '</td>'
            . '<td style="padding:8px 0;border-bottom:1px solid #E6DFD3;vertical-align:top;text-align:right;font-size:14px;font-weight:700;color:#111111;white-space:nowrap;">'
            . aapsarha_format_email_inr($line_total)
            . '</td>'
            . '</tr>';
    }

    $subtotal = method_exists($order, 'get_subtotal') ? (float) $order->get_subtotal() : $computed_sub;
    $discount = method_exists($order, 'get_total_discount') ? (float) $order->get_total_discount() : (float) ($order->discount ?? 0);
    $shipping = method_exists($order, 'get_shipping_total') ? (float) $order->get_shipping_total() : (float) ($order->shipping ?? 0);
    $total = method_exists($order, 'get_total') ? (float) $order->get_total() : max(0.0, $subtotal - $discount + $shipping);
    $total_label = !empty($opts['totalLabel']) ? (string) $opts['totalLabel'] : 'Order Total';

    $totals_rows = '<tr>'
        . '<td style="padding:4px 0;color:#666666;font-size:13px;">Subtotal</td>'
        . '<td style="padding:4px 0;text-align:right;color:#666666;font-size:13px;">' . aapsarha_format_email_inr($subtotal) . '</td>'
        . '</tr>'
        . '<tr>'
        . '<td style="padding:4px 0;color:#666666;font-size:13px;">Shipping</td>'
        . '<td style="padding:4px 0;text-align:right;color:#666666;font-size:13px;">' . ($shipping > 0 ? aapsarha_format_email_inr($shipping) : 'FREE') . '</td>'
        . '</tr>';
    if ($discount > 0) {
        $totals_rows .= '<tr>'
            . '<td style="padding:4px 0;color:#666666;font-size:13px;">Discount</td>'
            . '<td style="padding:4px 0;text-align:right;color:#B8925A;font-size:13px;">-' . aapsarha_format_email_inr($discount) . '</td>'
            . '</tr>';
    }
    $totals_rows .= '<tr>'
        . '<td style="padding:8px 0 0;border-top:1px solid #E6DFD3;font-weight:700;color:#111111;font-size:15px;">' . esc_html($total_label) . '</td>'
        . '<td style="padding:8px 0 0;border-top:1px solid #E6DFD3;text-align:right;font-weight:700;color:#111111;font-size:15px;">' . aapsarha_format_email_inr($total) . '</td>'
        . '</tr>';

    $html = '<div style="margin:14px 0;padding:16px;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:8px;">'
        . '<tr>'
        . '<td class="aap-meta-col" width="33%" style="padding:0 8px 12px 0;border-bottom:1px solid #E6DFD3;vertical-align:top;">'
        . '<span style="display:block;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666666;margin-bottom:2px;">Order</span>'
        . '<span style="font-size:13px;font-weight:600;color:#111111;">#' . esc_html($order_num) . '</span>'
        . '</td>'
        . '<td class="aap-meta-col" width="33%" style="padding:0 8px 12px 0;border-bottom:1px solid #E6DFD3;vertical-align:top;">'
        . '<span style="display:block;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666666;margin-bottom:2px;">Date</span>'
        . '<span style="font-size:13px;font-weight:600;color:#111111;">' . esc_html($date_str) . '</span>'
        . '</td>'
        . '<td class="aap-meta-col" width="34%" style="padding:0 0 12px 0;border-bottom:1px solid #E6DFD3;vertical-align:top;">'
        . '<span style="display:block;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666666;margin-bottom:2px;">Payment</span>'
        . '<span style="font-size:13px;font-weight:600;color:#111111;">' . esc_html($payment_title) . '</span>'
        . '</td>'
        . '</tr>'
        . '</table>'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">'
        . '<tbody>' . $items_rows . '</tbody>'
        . '</table>'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;padding-top:10px;margin-top:6px;">'
        . $totals_rows
        . '</table>'
        . '</div>';

    if (!empty($opts['ctaNote'])) {
        $html .= '<p style="margin:12px 0 0;font-size:12px;color:#666666;">' . esc_html((string) $opts['ctaNote']) . '</p>';
    }
    if (!empty($opts['ctaHtml'])) {
        $html .= '<div style="margin:14px 0 18px;">' . $opts['ctaHtml'] . '</div>';
    }

    if ($gift_note !== '') {
        $html .= '<div style="margin:14px 0;padding:12px 14px;background-color:#F8F6F0;border:1px solid #B8925A;border-radius:10px;font-size:13px;color:#111111;">'
            . '<span style="display:block;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#B8925A;margin-bottom:4px;">Gift Note</span>'
            . esc_html($gift_note)
            . '</div>';
    }

    if (!empty($opts['showAddresses'])) {
        $billing_html = method_exists($order, 'get_formatted_billing_address')
            ? (string) $order->get_formatted_billing_address()
            : aapsarha_format_order_address_fallback($order->billing ?? []);
        $shipping_html = method_exists($order, 'get_formatted_shipping_address')
            ? (string) $order->get_formatted_shipping_address()
            : aapsarha_format_order_address_fallback($order->shipping_addr ?? []);
        if ($shipping_html === '') {
            $shipping_html = $billing_html;
        }
        if ($billing_html !== '' || $shipping_html !== '') {
            $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:14px 0 0;"><tr>'
                . '<td class="aap-addr-col" width="50%" style="vertical-align:top;padding-right:6px;">'
                . '<div style="padding:12px 14px;background-color:#FFFFFF;border:1px solid #E6DFD3;border-radius:10px;font-size:12px;line-height:1.5;color:#666666;">'
                . '<strong style="display:block;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:#111111;margin-bottom:4px;">Billing Address</strong>'
                . $billing_html
                . '</div></td>'
                . '<td class="aap-addr-col" width="50%" style="vertical-align:top;padding-left:6px;">'
                . '<div style="padding:12px 14px;background-color:#FFFFFF;border:1px solid #E6DFD3;border-radius:10px;font-size:12px;line-height:1.5;color:#666666;">'
                . '<strong style="display:block;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:#111111;margin-bottom:4px;">Shipping Address</strong>'
                . $shipping_html
                . '</div></td>'
                . '</tr></table>';
        }
    }

    return $html;
}

function aapsarha_render_wc_order_email_html($email_id, $order, $email = null) {
    $front = aapsarha_storefront_base_url();
    $order_num = (string) $order->get_order_number();
    $order_key = method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '';
    $track_url = $front . '/track-order?orderId=' . rawurlencode($order_num) . ($order_key ? '&orderKey=' . rawurlencode($order_key) : '');
    $first = method_exists($order, 'get_billing_first_name') ? trim((string) $order->get_billing_first_name()) : '';
    $greet = $first !== '' ? $first : 'there';

    $kicker = 'Order Update';
    $heading = "Order #{$order_num} update";
    $body_html = '';

    if ($email_id === 'new_order') {
        $full_name = trim(
            (method_exists($order, 'get_billing_first_name') ? (string) $order->get_billing_first_name() : '')
            . ' '
            . (method_exists($order, 'get_billing_last_name') ? (string) $order->get_billing_last_name() : '')
        );
        if ($full_name === '') {
            $full_name = 'Customer';
        }
        $phone = method_exists($order, 'get_billing_phone') ? trim((string) $order->get_billing_phone()) : '';
        $phone_str = $phone !== '' ? ' (' . esc_html($phone) . ')' : '';
        $admin_url = function_exists('admin_url') ? admin_url('post.php?post=' . $order->get_id() . '&action=edit') : ($front . '/wp-admin/edit.php?post_type=shop_order');
        $kicker = 'Admin Notification';
        $heading = 'New order received';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">A new order has been placed by <strong style="color:#111111;">' . esc_html($full_name) . '</strong>' . $phone_str . '.</p>'
            . aapsarha_render_order_summary_card($order, [
                'totalLabel'    => 'Order Total',
                'showAddresses' => true,
                'ctaHtml'       => aapsarha_email_btn($admin_url, 'View Order in Admin', 'primary'),
            ]);
    } elseif ($email_id === 'customer_on_hold_order' || ($email_id === 'customer_processing_order' && aapsarha_can_pay_order_online($order))) {
        $kicker = 'Order Confirmation';
        $heading = $first !== '' ? "Thank you for your order, {$greet}" : 'Thank you for your order';
        $cta_html = aapsarha_can_pay_order_online($order)
            ? aapsarha_email_btn($front . '/account?tab=orders', 'Complete Payment Online', 'primary') . aapsarha_email_btn($track_url, 'View Order', 'secondary')
            : aapsarha_email_btn($track_url, 'View Order', 'primary');
        $cta_note = aapsarha_can_pay_order_online($order)
            ? 'Want to switch to prepaid UPI or card before dispatch? You can pay online anytime before your parcel ships.'
            : '';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', your Cash on Delivery order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> has been received and is being prepared.</p>'
            . aapsarha_render_order_summary_card($order, [
                'payment'       => 'Cash on Delivery',
                'totalLabel'    => 'Total Due on Delivery',
                'showAddresses' => true,
                'ctaNote'       => $cta_note,
                'ctaHtml'       => $cta_html,
            ]);
    } elseif ($email_id === 'customer_processing_order') {
        $kicker = 'Payment Received';
        $heading = $first !== '' ? "Thank you for your order, {$greet}" : 'Thank you for your order';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', we have received your payment for order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong>. Your pieces are being packed.</p>'
            . aapsarha_render_order_summary_card($order, [
                'totalLabel'    => 'Total Paid',
                'showAddresses' => true,
                'ctaHtml'       => aapsarha_email_btn($track_url, 'View Order', 'primary'),
            ]);
    } elseif ($email_id === 'customer_failed_order') {
        $kicker = 'Payment Pending';
        $heading = $first !== '' ? "Payment did not go through, {$greet}" : 'Payment did not go through';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', your online payment for order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> could not be completed. Your pieces are reserved for a limited time while you retry.</p>'
            . aapsarha_render_order_summary_card($order, [
                'payment'       => 'Awaiting Payment',
                'totalLabel'    => 'Amount Due',
                'showAddresses' => true,
                'ctaHtml'       => aapsarha_email_btn($front . '/account?tab=orders', 'Retry Payment', 'primary') . aapsarha_email_btn($track_url, 'View Order', 'secondary'),
            ]);
    } elseif ($email_id === 'customer_completed_order') {
        $kicker = 'Delivered';
        $heading = $first !== '' ? "Hope you love your pieces, {$greet}" : 'Hope you love your pieces';
        $review_url = $front . '/shop';
        foreach ((array) $order->get_items() as $item) {
            if (is_object($item) && method_exists($item, 'get_product_id') && function_exists('wc_get_product')) {
                $p = wc_get_product($item->get_product_id());
                if ($p && $p->get_slug()) {
                    $review_url = $front . '/product/' . $p->get_slug();
                    break;
                }
            }
        }
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', your order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> has been delivered. We would love to hear how your jewelry looks on you.</p>'
            . aapsarha_render_order_summary_card($order, [
                'totalLabel'    => 'Total Paid',
                'showAddresses' => false,
                'ctaHtml'       => aapsarha_email_btn($review_url, 'Write a Review', 'primary') . aapsarha_email_btn($track_url, 'View Order', 'secondary'),
            ]);
    } elseif ($email_id === 'customer_cancelled_order') {
        $kicker = 'Order Cancelled';
        $heading = $first !== '' ? "Your order has been cancelled, {$greet}" : 'Your order has been cancelled';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', your order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> has been cancelled as requested. If any amount was charged, a refund will be initiated automatically.</p>'
            . aapsarha_render_order_summary_card($order, [
                'payment'       => 'Cancelled',
                'totalLabel'    => 'Order Total',
                'showAddresses' => false,
                'ctaHtml'       => aapsarha_email_btn($front . '/shop', 'Shop Collection', 'primary') . aapsarha_email_btn($track_url, 'View Order', 'secondary'),
            ]);
    } elseif ($email_id === 'customer_refunded_order') {
        $kicker = 'Refund Update';
        $heading = $first !== '' ? "Your refund has been processed, {$greet}" : 'Your refund has been processed';
        $total = method_exists($order, 'get_total') ? (float) $order->get_total() : 0.0;
        $info_box = '<div style="margin:14px 0;padding:14px 16px;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">'
            . '<tr><td style="padding:8px 0;border-bottom:1px solid #E6DFD3;font-size:13px;color:#666666;">Refund Amount</td><td style="padding:8px 0;border-bottom:1px solid #E6DFD3;text-align:right;font-size:13px;font-weight:700;color:#111111;">' . aapsarha_format_email_inr($total) . '</td></tr>'
            . '<tr><td style="padding:8px 0 0;font-size:13px;color:#666666;">Timeline</td><td style="padding:8px 0 0;text-align:right;font-size:13px;font-weight:700;color:#111111;">5 to 7 business days</td></tr>'
            . '</table></div>';
        $body_html = '<p style="margin:0 0 14px;color:#666666;">Hi ' . esc_html($greet) . ', we have issued a refund for order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> back to your original payment method.</p>'
            . $info_box
            . aapsarha_render_order_summary_card($order, [
                'payment'       => 'Refunded',
                'totalLabel'    => 'Refunded Total',
                'showAddresses' => false,
                'ctaHtml'       => aapsarha_email_btn($track_url, 'View Order', 'primary'),
            ]);
    }

    return aapsarha_wrap_branded_email($heading, $body_html, $kicker);
}

function aapsarha_wc_custom_order_details($order, $sent_to_admin = false, $plain_text = false, $email = null) {
    if (!$order || !method_exists($order, 'get_id') || $plain_text) {
        return;
    }
    if (!empty($GLOBALS['__aapsarha_wc_full_replace'])) {
        return;
    }
    $front = aapsarha_storefront_base_url();
    $order_num = (string) $order->get_order_number();
    $order_key = method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '';
    $track_url = $front . '/track-order?orderId=' . rawurlencode($order_num) . ($order_key ? '&orderKey=' . rawurlencode($order_key) : '');
    echo aapsarha_render_order_summary_card($order, [
        'totalLabel'    => 'Order Total',
        'showAddresses' => true,
        'ctaHtml'       => aapsarha_email_btn($track_url, 'View Order', 'primary'),
    ]);
}

function aapsarha_wc_email_order_extras($order, $sent_to_admin = false, $plain_text = false, $email = null) {
    return;
}

function aapsarha_send_order_dispatched_email($order_id, $order = null) {
    if (!function_exists('wp_mail')) {
        return;
    }
    if (!$order && function_exists('wc_get_order')) {
        $order = wc_get_order($order_id);
    }
    if (!$order || !method_exists($order, 'get_billing_email')) {
        return;
    }
    $to = sanitize_email((string) $order->get_billing_email());
    if (!$to || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return;
    }
    $first = trim((string) $order->get_billing_first_name());
    $greet_name = $first !== '' ? $first : 'there';
    $order_num = (string) $order->get_order_number();
    $order_key = method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '';
    $front = aapsarha_storefront_base_url();
    $track_url = $front . '/track-order?orderId=' . rawurlencode($order_num) . ($order_key ? '&orderKey=' . rawurlencode($order_key) : '');
    $tracking = aapsarha_get_order_tracking($order);
    $ship_url = !empty($tracking['trackingUrl']) ? $tracking['trackingUrl'] : $track_url;

    $details = '';
    if (!empty($tracking['courierName']) || !empty($tracking['awbNumber'])) {
        $rows = '';
        if (!empty($tracking['courierName'])) {
            $rows .= '<tr><td style="padding:8px 0;' . (!empty($tracking['awbNumber']) ? 'border-bottom:1px solid #E6DFD3;' : '') . 'font-size:13px;color:#666666;">Courier</td><td style="padding:8px 0;' . (!empty($tracking['awbNumber']) ? 'border-bottom:1px solid #E6DFD3;' : '') . 'text-align:right;font-size:13px;font-weight:700;color:#111111;">' . esc_html($tracking['courierName']) . '</td></tr>';
        }
        if (!empty($tracking['awbNumber'])) {
            $rows .= '<tr><td style="padding:8px 0 0;font-size:13px;color:#666666;">AWB Number</td><td style="padding:8px 0 0;text-align:right;font-size:13px;font-weight:700;color:#111111;">' . esc_html($tracking['awbNumber']) . '</td></tr>';
        }
        $details = '<div style="margin:14px 0;padding:14px 16px;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">' . $rows . '</table>'
            . '</div>';
    }

    $heading = $first !== '' ? "Your order is on the way, {$greet_name}" : 'Your order is on the way';
    $body_html = '<p style="margin:0 0 14px;color:#666666;">Good news, ' . esc_html($greet_name) . '. Order <strong style="color:#111111;">#' . esc_html($order_num) . '</strong> has been handed over to our courier partner.</p>'
        . $details
        . aapsarha_render_order_summary_card($order, [
            'totalLabel'    => aapsarha_can_pay_order_online($order) ? 'Total Due on Delivery' : 'Total Paid',
            'showAddresses' => true,
            'ctaHtml'       => aapsarha_email_btn($ship_url, 'Track Shipment', 'primary') . aapsarha_email_btn($track_url, 'View Order', 'secondary'),
        ]);

    wp_mail(
        $to,
        "Your Aapsarha Order #{$order_num} Has Shipped",
        aapsarha_wrap_branded_email($heading, $body_html, 'On The Way'),
        [
            'Content-Type: text/html; charset=UTF-8',
            'From: Aapsarha <support@aapsarha.com>',
            'Reply-To: Aapsarha Support <support@aapsarha.com>',
        ]
    );
}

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

function aapsarha_clear_catalog_cache() {
    if (!function_exists('delete_transient')) {
        return;
    }
    delete_transient('aapsarha_categories_cache_v1');
    $keys = get_option('aapsarha_catalog_cache_keys', []);
    if (is_array($keys)) {
        foreach ($keys as $k) {
            delete_transient($k);
        }
        delete_option('aapsarha_catalog_cache_keys');
    }
}

if (function_exists('add_action')) {
    add_action('save_post_product', 'aapsarha_clear_catalog_cache');
    add_action('woocommerce_update_product', 'aapsarha_clear_catalog_cache');
    add_action('woocommerce_delete_product', 'aapsarha_clear_catalog_cache');
}

function aapsarha_rest_get_categories() {
    $cached = function_exists('get_transient') ? get_transient('aapsarha_categories_cache_v1') : false;
    if (is_array($cached)) {
        return rest_ensure_response($cached);
    }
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
    $payload = ['categories' => $categories];
    if (function_exists('set_transient')) {
        set_transient('aapsarha_categories_cache_v1', $payload, 60);
    }
    return rest_ensure_response($payload);
}

function aapsarha_is_product_visible_on_website($product) {
    if (!$product || $product->get_status() !== 'publish') {
        return false;
    }
    if ($product->get_meta('_show_on_website') === 'no') {
        return false;
    }
    if ((float) ($product->get_price() ?: 0) <= 0) {
        return false;
    }
    return true;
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

    $search = strtolower(trim((string) $request->get_param('search')));
    $in_stock = $request->get_param('inStock') === 'true';
    $sort = sanitize_text_field((string) $request->get_param('sort'));
    $limit = (int) $request->get_param('limit');

    $cache_key = null;
    if ($search === '' && function_exists('get_transient')) {
        $cache_key = 'aapsarha_prods_' . md5(json_encode([$category, $request->get_param('featured'), $in_stock, $sort, $limit]));
        $cached = get_transient($cache_key);
        if (is_array($cached)) {
            return rest_ensure_response($cached);
        }
    }

    $products = wc_get_products($args);

    $list = [];
    foreach ($products as $product) {
        if (!aapsarha_is_product_visible_on_website($product)) {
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

    $payload = [
        'total'    => $total,
        'products' => $list,
    ];
    if ($cache_key && function_exists('set_transient')) {
        set_transient($cache_key, $payload, 60);
        $keys = get_option('aapsarha_catalog_cache_keys', []);
        if (!is_array($keys)) {
            $keys = [];
        }
        if (!in_array($cache_key, $keys, true)) {
            $keys[] = $cache_key;
            update_option('aapsarha_catalog_cache_keys', $keys, false);
        }
    }
    return rest_ensure_response($payload);
}

function aapsarha_find_visible_product($slug) {
    if (!function_exists('wc_get_product')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $clean_slug = sanitize_text_field((string) $slug);
    $product = is_numeric($clean_slug) ? wc_get_product((int) $clean_slug) : null;
    if (!$product) {
        $post = get_page_by_path($clean_slug, OBJECT, 'product');
        if ($post) {
            $product = wc_get_product($post->ID);
        }
    }
    if (!aapsarha_is_product_visible_on_website($product)) {
        return new WP_Error('not_found', 'Product not found.', ['status' => 404]);
    }
    return $product;
}

function aapsarha_rest_get_product_by_slug(WP_REST_Request $request) {
    $product = aapsarha_find_visible_product($request->get_param('slug'));
    if (is_wp_error($product)) {
        return $product;
    }

    $formatted = aapsarha_format_product($product);
    $related_ids = wc_get_related_products($product->get_id(), 4);
    $related = [];
    foreach ($related_ids as $rid) {
        $rp = wc_get_product($rid);
        if (aapsarha_is_product_visible_on_website($rp)) {
            $related[] = aapsarha_format_product($rp);
        }
    }

    return rest_ensure_response([
        'product' => $formatted,
        'related' => $related,
    ]);
}

function aapsarha_get_product_reviews_data($product_id) {
    $comments = function_exists('get_comments')
        ? get_comments([
            'post_id' => $product_id,
            'status'  => 'approve',
            'type'    => 'review',
            'orderby' => 'comment_date_gmt',
            'order'   => 'DESC',
        ])
        : [];

    $reviews = [];
    $rating_sum = 0;
    foreach ((array) $comments as $c) {
        $rating = (int) get_comment_meta($c->comment_ID, 'rating', true);
        $rating = max(1, min(5, $rating > 0 ? $rating : 5));
        $rating_sum += $rating;
        $date_raw = !empty($c->comment_date_gmt) ? $c->comment_date_gmt : ($c->comment_date ?? 'now');
        $reviews[] = [
            'id'        => (int) $c->comment_ID,
            'author'    => (string) $c->comment_author,
            'rating'    => $rating,
            'comment'   => (string) $c->comment_content,
            'photoUrl'  => (string) get_comment_meta($c->comment_ID, '_aapsarha_review_photo', true),
            'verified'  => (bool) get_comment_meta($c->comment_ID, 'verified', true),
            'createdAt' => gmdate('c', strtotime($date_raw) ?: time()),
        ];
    }

    $total_reviews = count($reviews);
    $average_rating = $total_reviews > 0 ? round($rating_sum / $total_reviews, 1) : 0;

    return [
        'reviews'       => $reviews,
        'averageRating' => $average_rating,
        'totalReviews'  => $total_reviews,
    ];
}

function aapsarha_is_verified_buyer($product_id, $email = '', $phone = '') {
    if (!function_exists('wc_get_orders')) {
        return false;
    }
    $queries = [];
    if ($phone && strlen($phone) === 10) {
        $queries[] = ['limit' => 25, 'status' => ['completed'], 'billing_phone' => $phone];
    }
    if ($email && filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $queries[] = ['limit' => 25, 'status' => ['completed'], 'billing_email' => strtolower($email)];
    }
    foreach ($queries as $q) {
        $orders = wc_get_orders($q);
        foreach ((array) $orders as $order) {
            if (method_exists($order, 'get_status') && $order->get_status() !== 'completed') {
                continue;
            }
            foreach ((array) $order->get_items() as $item) {
                if ((int) $item->get_product_id() === (int) $product_id) {
                    return true;
                }
            }
        }
    }
    return false;
}

function aapsarha_rest_get_product_reviews(WP_REST_Request $request) {
    $product = aapsarha_find_visible_product($request->get_param('slug'));
    if (is_wp_error($product)) {
        return $product;
    }
    return rest_ensure_response(aapsarha_get_product_reviews_data($product->get_id()));
}

function aapsarha_rest_create_product_review(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('product_review', 10, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $auth = aapsarha_require_customer_auth($request);
    if (is_wp_error($auth)) {
        return $auth;
    }
    $product = aapsarha_find_visible_product($request->get_param('slug'));
    if (is_wp_error($product)) {
        return $product;
    }

    $body = $request->get_json_params() ?: [];
    $phone = $auth['phone'];
    $accounts = get_option('aapsarha_customer_accounts', []);
    $account = is_array($accounts) && isset($accounts[$phone]) ? $accounts[$phone] : [];
    $email = sanitize_email((string) ($account['email'] ?? $body['email'] ?? ''));

    if (!aapsarha_is_verified_buyer($product->get_id(), $email, $phone)) {
        return new WP_Error(
            'not_verified_buyer',
            'Only verified buyers whose order is delivered (completed) can review this product.',
            ['status' => 403]
        );
    }

    $existing_comments = function_exists('get_comments')
        ? get_comments([
            'post_id'    => $product->get_id(),
            'type'       => 'review',
            'meta_key'   => '_aapsarha_reviewer_phone',
            'meta_value' => $phone,
            'count'      => true,
        ])
        : 0;
    if ((int) $existing_comments > 0) {
        return new WP_Error('duplicate_review', 'You have already reviewed this product.', ['status' => 409]);
    }

    $author = sanitize_text_field(wp_strip_all_tags((string) ($body['author'] ?? $account['fullName'] ?? '')));
    $comment = sanitize_textarea_field(wp_strip_all_tags((string) ($body['comment'] ?? '')));
    $rating = isset($body['rating']) ? (int) $body['rating'] : 0;
    $raw_photo = trim((string) ($body['photoUrl'] ?? ''));

    if (!$author || !$comment) {
        return new WP_Error('invalid_review', 'Name and review comment are required.', ['status' => 400]);
    }
    if ($rating < 1 || $rating > 5) {
        return new WP_Error('invalid_rating', 'Rating must be between 1 and 5.', ['status' => 400]);
    }

    $photo_url = '';
    if ($raw_photo !== '') {
        $photo_url = esc_url_raw($raw_photo, ['http', 'https']);
        if (!$photo_url || !preg_match('#^https?://#i', $photo_url)) {
            return new WP_Error('invalid_photo_url', 'Please provide a valid http or https photo URL.', ['status' => 400]);
        }
    }

    $verified = true;
    $comment_id = wp_insert_comment([
        'comment_post_ID'      => $product->get_id(),
        'comment_author'       => $author,
        'comment_author_email' => $email,
        'comment_content'      => $comment,
        'comment_type'         => 'review',
        'comment_approved'     => 1,
        'comment_date_gmt'     => gmdate('Y-m-d H:i:s'),
    ]);

    if (!$comment_id) {
        return new WP_Error('review_failed', 'Could not save review.', ['status' => 500]);
    }

    update_comment_meta($comment_id, 'rating', $rating);
    update_comment_meta($comment_id, 'verified', 1);
    update_comment_meta($comment_id, '_aapsarha_reviewer_phone', $phone);
    if ($photo_url !== '') {
        update_comment_meta($comment_id, '_aapsarha_review_photo', $photo_url);
    }

    $stats = aapsarha_get_product_reviews_data($product->get_id());
    $created_review = null;
    foreach ($stats['reviews'] as $item) {
        if ((int) $item['id'] === (int) $comment_id) {
            $created_review = $item;
            break;
        }
    }
    if (!$created_review) {
        $created_review = [
            'id'        => (int) $comment_id,
            'author'    => $author,
            'rating'    => $rating,
            'comment'   => $comment,
            'photoUrl'  => $photo_url,
            'verified'  => $verified,
            'createdAt' => gmdate('c'),
        ];
    }

    return new WP_REST_Response([
        'review'        => $created_review,
        'averageRating' => $stats['averageRating'],
        'totalReviews'  => $stats['totalReviews'],
    ], 201);
}

function aapsarha_rest_subscribe_stock_waitlist(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('stock_waitlist', 10, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $auth = aapsarha_require_customer_auth($request);
    if (is_wp_error($auth)) {
        return $auth;
    }
    $product = aapsarha_find_visible_product($request->get_param('slug'));
    if (is_wp_error($product)) {
        return $product;
    }

    $phone = $auth['phone'];
    $accounts = get_option('aapsarha_customer_accounts', []);
    $account = is_array($accounts) && isset($accounts[$phone]) ? $accounts[$phone] : [];
    $body = $request->get_json_params() ?: [];
    $account_email = strtolower(sanitize_email((string) ($account['email'] ?? $body['contact'] ?? '')));

    if (!$account_email || !filter_var($account_email, FILTER_VALIDATE_EMAIL)) {
        return new WP_Error('invalid_contact', 'A valid account email is required to subscribe to restock alerts.', ['status' => 400]);
    }

    $waitlist = get_option('aapsarha_stock_waitlist', []);
    if (!is_array($waitlist)) {
        $waitlist = [];
    }
    $key = (string) $product->get_id();
    $entries = isset($waitlist[$key]) && is_array($waitlist[$key]) ? $waitlist[$key] : [];

    foreach ($entries as $entry) {
        if (($entry['phone'] ?? '') === $phone || ($entry['contact'] ?? '') === $account_email) {
            return rest_ensure_response([
                'ok'                => true,
                'alreadySubscribed' => true,
                'message'           => "You're already on the notify list for this piece.",
            ]);
        }
    }

    $entries[] = [
        'phone'     => $phone,
        'contact'   => $account_email,
        'type'      => 'email',
        'createdAt' => gmdate('c'),
    ];
    $waitlist[$key] = $entries;
    update_option('aapsarha_stock_waitlist', $waitlist);

    return rest_ensure_response([
        'ok'                => true,
        'alreadySubscribed' => false,
        'message'           => "You're on the list! We'll email {$account_email} as soon as this piece restocks.",
    ]);
}

function aapsarha_notify_stock_waitlist($product_id, $stock_status, $product = null) {
    if ($stock_status !== 'instock') {
        return;
    }
    $waitlist = get_option('aapsarha_stock_waitlist', []);
    $key = (string) $product_id;
    if (!is_array($waitlist) || empty($waitlist[$key])) {
        return;
    }

    if (!$product && function_exists('wc_get_product')) {
        $product = wc_get_product($product_id);
    }
    $title = $product ? $product->get_name() : 'Your Aapsarha piece';
    $slug = $product ? $product->get_slug() : '';
    $sku = $product && method_exists($product, 'get_sku') ? (string) $product->get_sku() : '';
    $price = $product && method_exists($product, 'get_price') ? (float) $product->get_price() : 0;
    $front = aapsarha_storefront_base_url();
    $product_url = $front . ($slug ? '/product/' . $slug : '/shop');
    $thumb_id = $product && method_exists($product, 'get_image_id') ? $product->get_image_id() : 0;
    $img_url = ($thumb_id && function_exists('wp_get_attachment_image_url')) ? (string) wp_get_attachment_image_url($thumb_id, 'medium') : '';
    $accounts = get_option('aapsarha_customer_accounts', []);

    foreach ((array) $waitlist[$key] as $entry) {
        $contact = $entry['contact'] ?? '';
        if (($entry['type'] ?? '') === 'email' && filter_var($contact, FILTER_VALIDATE_EMAIL) && function_exists('wp_mail')) {
            $entry_phone = $entry['phone'] ?? '';
            $raw_name = ($entry_phone && is_array($accounts) && !empty($accounts[$entry_phone]['fullName'])) ? (string) $accounts[$entry_phone]['fullName'] : '';
            $first_name = $raw_name ? trim(explode(' ', trim($raw_name))[0]) : '';
            $heading = $first_name ? "Your wait is over, {$first_name}" : 'Your wait is over';
            $greet_line = $first_name ? "Hi {$first_name}, " : '';

            $safe_title = esc_html($title);
            $safe_img = $img_url ? (function_exists('esc_url') ? esc_url($img_url) : esc_attr($img_url)) : '';
            $card_html = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;"><tr>';
            if ($safe_img !== '') {
                $card_html .= '<td style="width:86px;padding:12px 0 12px 14px;vertical-align:middle;"><img src="' . $safe_img . '" alt="' . $safe_title . '" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid #E6DFD3;display:block;background-color:#FFFFFF;" /></td>';
            }
            $card_html .= '<td style="padding:12px 14px;vertical-align:middle;">'
                . ($sku ? '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#B8925A;margin:0 0 2px;">' . esc_html($sku) . '</div>' : '')
                . '<div style="font-size:15px;font-weight:700;color:#111111;margin:0 0 2px;">' . $safe_title . '</div>'
                . ($price > 0 ? '<div style="font-size:14px;font-weight:700;color:#111111;">&#8377;' . esc_html((string) $price) . '</div>' : '')
                . '</td></tr></table>';

            $body_html = '<p style="margin:0 0 14px;color:#666666;">' . esc_html($greet_line) . '<strong style="color:#111111;">' . $safe_title . '</strong> is back in stock in limited quantities.</p>'
                . $card_html
                . '<div style="margin:14px 0 0;">' . aapsarha_email_btn($product_url, 'Shop Now', 'primary') . '</div>';
            wp_mail(
                $contact,
                "Back in Stock: {$title} | Aapsarha",
                aapsarha_wrap_branded_email($heading, $body_html, 'Restock Alert'),
                [
                    'Content-Type: text/html; charset=UTF-8',
                    'From: Aapsarha <support@aapsarha.com>',
                    'Reply-To: Aapsarha Support <support@aapsarha.com>',
                ]
            );
        }
    }

    unset($waitlist[$key]);
    update_option('aapsarha_stock_waitlist', $waitlist);
}
add_action('woocommerce_product_set_stock_status', 'aapsarha_notify_stock_waitlist', 10, 3);

function aapsarha_rest_get_events() {
    $events = get_option('aapsarha_pop_up_events', []);
    return rest_ensure_response(['events' => is_array($events) ? $events : []]);
}

function aapsarha_rest_submit_event_inquiry(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('event_inquiry', 5, 600);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $name = sanitize_text_field((string) ($body['organizerName'] ?? ''));
    $phone = preg_replace('/\D+/', '', (string) ($body['phone'] ?? ''));
    $phone = strlen($phone) >= 10 ? substr($phone, -10) : $phone;
    $venue = sanitize_text_field((string) ($body['venueCity'] ?? ''));

    if (!$name || strlen($phone) !== 10 || !$venue) {
        return new WP_Error('invalid_inquiry', 'Organizer name, 10-digit phone number, and venue/city are required.', ['status' => 400]);
    }

    $inquiries = get_option('aapsarha_event_inquiries', []);
    if (!is_array($inquiries)) {
        $inquiries = [];
    }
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

    $events_email = '';
    if (defined('AAPSARHA_EVENTS_EMAIL')) {
        $events_email = aapsarha_valid_email(AAPSARHA_EVENTS_EMAIL);
    }
    if (!$events_email) {
        $events_email = aapsarha_valid_email(get_option('aapsarha_events_email', ''));
    }
    if (!$events_email) {
        $events_email = 'events@aapsarha.com';
    }

    if (function_exists('wp_mail')) {
        $headers = [
            'Content-Type: text/html; charset=UTF-8',
            'From: Aapsarha <support@aapsarha.com>',
        ];
        $safe_reply_email = aapsarha_valid_email($inquiry['contactEmail'] ?? '');
        if ($safe_reply_email && !preg_match('/[\r\n]/', $safe_reply_email)) {
            $headers[] = 'Reply-To: ' . $safe_reply_email;
        }
        $rows = [
            ['Organizer', $name],
            ['Phone', $phone],
        ];
        if ($inquiry['contactEmail'] !== '') {
            $rows[] = ['Email', $inquiry['contactEmail']];
        }
        if ($inquiry['organization'] !== '') {
            $rows[] = ['Organization', $inquiry['organization']];
        }
        $rows[] = ['Venue', $venue];
        $rows[] = ['Event Type', $inquiry['eventType']];
        $rows[] = ['Preferred Date', $inquiry['preferredDate']];
        if ($inquiry['message'] !== '') {
            $rows[] = ['Notes', $inquiry['message']];
        }
        $table_rows = '';
        $row_count = count($rows);
        foreach ($rows as $idx => $row) {
            $is_last = ($idx === $row_count - 1);
            $border_css = $is_last ? '' : 'border-bottom:1px solid #E6DFD3;';
            $table_rows .= '<tr>'
                . '<td style="padding:8px 10px 8px 0;' . $border_css . 'font-size:13px;color:#666666;vertical-align:top;white-space:nowrap;">' . esc_html($row[0]) . '</td>'
                . '<td style="padding:8px 0;' . $border_css . 'text-align:right;font-size:13px;font-weight:700;color:#111111;">' . esc_html($row[1]) . '</td>'
                . '</tr>';
        }
        $reply_cta_url = $safe_reply_email ? ('mailto:' . $safe_reply_email) : ('tel:+91' . $phone);
        $body_html = '<div style="margin:14px 0;padding:14px 16px;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">'
            . $table_rows
            . '</table></div>'
            . '<div style="margin:14px 0 0;">' . aapsarha_email_btn($reply_cta_url, 'Reply to Organizer', 'primary') . '</div>';

        wp_mail(
            $events_email,
            'New Aapsarha Event Inquiry: ' . $venue,
            aapsarha_wrap_branded_email('New event invitation', $body_html, 'Pop-Up Fleas & Events'),
            $headers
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

    $items = [];
    if (stripos($token, 'EAA') === 0) {
        $ig_user_id = trim((string) get_option('aapsarha_instagram_user_id', ''));
        if ($ig_user_id === '') {
            $acct_res = wp_remote_get(
                'https://graph.facebook.com/v21.0/me/accounts?fields=instagram_business_account&access_token=' . rawurlencode($token),
                ['timeout' => 8]
            );
            if (!is_wp_error($acct_res) && wp_remote_retrieve_response_code($acct_res) === 200) {
                $acct_json = json_decode(wp_remote_retrieve_body($acct_res), true);
                foreach ((array) ($acct_json['data'] ?? []) as $page) {
                    if (!empty($page['instagram_business_account']['id'])) {
                        $ig_user_id = (string) $page['instagram_business_account']['id'];
                        break;
                    }
                }
            }
        }
        if ($ig_user_id !== '') {
            $res = wp_remote_get(
                'https://graph.facebook.com/v21.0/' . rawurlencode($ig_user_id) . '/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=' . rawurlencode($token),
                ['timeout' => 8]
            );
            if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
                $json = json_decode(wp_remote_retrieve_body($res), true);
                if (!empty($json['data']) && is_array($json['data'])) {
                    $items = $json['data'];
                }
            }
        }
    } else {
        $res = wp_remote_get(
            'https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=' . rawurlencode($token),
            ['timeout' => 8]
        );
        if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
            $json = json_decode(wp_remote_retrieve_body($res), true);
            if (!empty($json['data']) && is_array($json['data'])) {
                $items = $json['data'];
            }
        }
    }

    $payload = [
        'configured' => true,
        'profileUrl' => $profile_url,
        'reelsUrl'   => $reels_url,
        'items'      => $items,
    ];
    set_transient('aapsarha_ig_feed_cache', $payload, !empty($items) ? 15 * MINUTE_IN_SECONDS : 60);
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
        if (!$clean_phone) {
            return ['valid' => false, 'discount' => 0, 'message' => 'Sign in with your verified phone number to use this coupon.'];
        }
        if (!in_array($clean_phone, $allowed, true)) {
            return ['valid' => false, 'discount' => 0, 'message' => 'Sorry, this coupon is not valid for your phone number.'];
        }
    }

    $min = (float) $coupon->get_minimum_amount();
    if ($min > 0 && $subtotal < $min) {
        return ['valid' => false, 'discount' => 0, 'message' => "Minimum order of ₹{$min} required for {$code}."];
    }

    if (method_exists($coupon, 'get_maximum_amount')) {
        $max = (float) $coupon->get_maximum_amount();
        if ($max > 0 && $subtotal > $max) {
            return ['valid' => false, 'discount' => 0, 'message' => "Coupon \"{$code}\" is valid on orders up to ₹{$max}."];
        }
    }

    if (method_exists($coupon, 'get_date_expires')) {
        $expires = $coupon->get_date_expires();
        if ($expires) {
            $exp_ts = is_object($expires) && method_exists($expires, 'getTimestamp')
                ? (int) $expires->getTimestamp()
                : (is_numeric($expires) ? (int) $expires : strtotime((string) $expires));
            if ($exp_ts > 0 && $exp_ts < time()) {
                return ['valid' => false, 'discount' => 0, 'message' => "Coupon \"{$code}\" has expired."];
            }
        }
    }

    if (method_exists($coupon, 'get_usage_limit') && method_exists($coupon, 'get_usage_count')) {
        $usage_limit = (int) $coupon->get_usage_limit();
        $usage_count = (int) $coupon->get_usage_count();
        if ($usage_limit > 0 && $usage_count >= $usage_limit) {
            return ['valid' => false, 'discount' => 0, 'message' => "Coupon \"{$code}\" usage limit has been reached."];
        }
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
    $requested_by_product = [];

    foreach ($items as $item) {
        $product = wc_get_product((int) ($item['id'] ?? 0));
        if (!$product || !aapsarha_is_product_visible_on_website($product)) {
            return new WP_Error('invalid_product', 'One or more products are unavailable.', ['status' => 400]);
        }
        $in_stock = method_exists($product, 'is_in_stock')
            ? $product->is_in_stock()
            : ($product->get_stock_status() === 'instock');
        if (!$in_stock) {
            return new WP_Error('out_of_stock', 'Sorry, "' . $product->get_name() . '" is currently out of stock.', ['status' => 400]);
        }

        $qty = max(1, (int) ($item['quantity'] ?? 1));
        $pid = $product->get_id();
        $requested_by_product[$pid] = ($requested_by_product[$pid] ?? 0) + $qty;

        if ($product->managing_stock()) {
            $avail = max(0, (int) $product->get_stock_quantity());
            if ($requested_by_product[$pid] > $avail) {
                return new WP_Error(
                    'insufficient_stock',
                    'Only ' . $avail . ' left in stock for "' . $product->get_name() . '".',
                    ['status' => 400]
                );
            }
        }

        $unit = (float) $product->get_price();
        $line = $unit * $qty;
        $subtotal += $line;

        $resolved[] = [
            'id'        => $pid,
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
    $is_test_item_only = !empty($resolved);
    foreach ($resolved as $r_item) {
        $r_slug = (string) ($r_item['slug'] ?? '');
        $r_sku = (string) ($r_item['sku'] ?? '');
        if ($r_slug !== 'test-payment-1rs' && $r_sku !== 'TEST-1RS') {
            $is_test_item_only = false;
            break;
        }
    }
    $free_unlocked = ($subtotal >= AAPSARHA_FREE_SHIPPING_THRESHOLD) || $is_test_item_only;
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
    $rl = aapsarha_check_rate_limit('cart_summary', 40, 60);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $claims = aapsarha_verify_customer_token(aapsarha_extract_bearer_token($request));
    $verified_phone = is_array($claims) && !empty($claims['phone']) ? (string) $claims['phone'] : '';
    $summary = aapsarha_compute_cart($body['items'] ?? [], $body['couponCode'] ?? '', $verified_phone);
    if (is_wp_error($summary)) {
        return $summary;
    }
    $summary['items'] = array_map(function ($i) {
        unset($i['product']);
        return $i;
    }, $summary['items']);
    return rest_ensure_response($summary);
}

function aapsarha_reduce_order_stock_once($order) {
    if (!$order) {
        return;
    }
    $already = method_exists($order, 'get_meta') ? $order->get_meta('_aapsarha_stock_reduced') : '';
    if ($already === '1') {
        return;
    }
    if (function_exists('wc_reduce_stock_levels')) {
        wc_reduce_stock_levels($order->get_id());
    }
    if (method_exists($order, 'update_meta_data')) {
        $order->update_meta_data('_aapsarha_stock_reduced', '1');
    }
    aapsarha_clear_catalog_cache();
}

function aapsarha_rest_checkout_order(WP_REST_Request $request) {
    if (!function_exists('wc_create_order')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $rl = aapsarha_check_rate_limit('checkout_order', 10, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $customer = $body['customer'] ?? [];
    $items = $body['items'] ?? [];
    $payment_method = sanitize_text_field((string) ($body['paymentMethod'] ?? 'razorpay'));
    $coupon_code = sanitize_text_field((string) ($body['couponCode'] ?? ''));
    $gift_note_raw = sanitize_textarea_field(wp_strip_all_tags((string) ($body['giftNote'] ?? '')));
    $gift_note = function_exists('mb_substr')
        ? mb_substr($gift_note_raw, 0, 150, 'UTF-8')
        : substr($gift_note_raw, 0, 150);

    $full_name = sanitize_text_field((string) ($customer['fullName'] ?? ''));
    $phone = substr(preg_replace('/\D+/', '', (string) ($customer['phone'] ?? '')), -10);
    $address = sanitize_text_field((string) ($customer['address'] ?? ''));
    $pincode = sanitize_text_field((string) ($customer['pincode'] ?? ''));

    if (!$full_name || strlen($phone) !== 10 || !$address || !preg_match('/^\d{6}$/', $pincode)) {
        return new WP_Error('invalid_checkout', 'Full name, 10-digit phone, address, and 6-digit pincode are required.', ['status' => 400]);
    }

    $shipping_input = $body['shipping'] ?? null;
    $has_shipping = false;
    if (is_array($shipping_input)) {
        foreach (['fullName', 'phone', 'address', 'city', 'state', 'pincode'] as $skey) {
            if (trim((string) ($shipping_input[$skey] ?? '')) !== '') {
                $has_shipping = true;
                break;
            }
        }
    }
    $shipping_addr = null;
    if ($has_shipping) {
        $ship_name = sanitize_text_field((string) ($shipping_input['fullName'] ?? ''));
        $ship_phone = substr(preg_replace('/\D+/', '', (string) ($shipping_input['phone'] ?? '')), -10);
        $ship_address = sanitize_text_field((string) ($shipping_input['address'] ?? ''));
        $ship_pincode = sanitize_text_field((string) ($shipping_input['pincode'] ?? ''));
        if (!$ship_name || strlen($ship_phone) !== 10 || !$ship_address || !preg_match('/^\d{6}$/', $ship_pincode)) {
            return new WP_Error('invalid_shipping', 'Shipping full name, 10-digit phone, address, and 6-digit pincode are required.', ['status' => 400]);
        }
        $ship_parts = explode(' ', $ship_name, 2);
        $shipping_addr = [
            'first_name' => $ship_parts[0],
            'last_name'  => $ship_parts[1] ?? '',
            'phone'      => $ship_phone,
            'address_1'  => $ship_address,
            'city'       => sanitize_text_field((string) ($shipping_input['city'] ?? '')),
            'state'      => sanitize_text_field((string) ($shipping_input['state'] ?? 'MH')),
            'postcode'   => $ship_pincode,
            'country'    => 'IN',
        ];
    }
    if (!in_array($payment_method, ['razorpay', 'cod'], true)) {
        return new WP_Error('invalid_payment', 'Select Razorpay or Cash on Delivery.', ['status' => 400]);
    }
    if ($payment_method === 'cod' && get_option('aapsarha_cod_enabled', '1') !== '1') {
        return new WP_Error('cod_disabled', 'Cash on Delivery is currently disabled.', ['status' => 400]);
    }

    $razorpay_creds = aapsarha_get_razorpay_credentials();
    if ($payment_method === 'razorpay' && (!$razorpay_creds['key_id'] || !$razorpay_creds['key_secret'])) {
        return new WP_Error(
            'razorpay_not_configured',
            'Razorpay is not configured yet. Add Key ID & Key Secret in WP Admin -> Aapsarha Settings, or select Cash on Delivery.',
            ['status' => 400]
        );
    }

    $claims = aapsarha_verify_customer_token(aapsarha_extract_bearer_token($request));
    $verified_phone = is_array($claims) && !empty($claims['phone']) ? (string) $claims['phone'] : '';
    $summary = aapsarha_compute_cart($items, $coupon_code, $verified_phone);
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
    $order->set_address($shipping_addr ?: $billing, 'shipping');

    $shipping_item = new WC_Order_Item_Shipping();
    $shipping_item->set_method_title($summary['shipping'] === 0 ? 'Free shipping' : 'Delivery Charges');
    $shipping_item->set_total($summary['shipping']);
    $order->add_item($shipping_item);

    if ($coupon_code && !empty($summary['couponResult']['valid'])) {
        $order->apply_coupon($coupon_code);
    }

    $title_map = [
        'razorpay' => 'UPI/Card/NetBanking - Razorpay',
        'cod'      => 'Cash on Delivery',
    ];
    $order->set_payment_method($payment_method);
    $order->set_payment_method_title($title_map[$payment_method] ?? 'Online Payment');
    if ($gift_note !== '') {
        $order->update_meta_data('_aapsarha_gift_note', $gift_note);
        if (method_exists($order, 'add_order_note')) {
            $order->add_order_note('Gift Note: ' . $gift_note);
        }
    }
    $order->calculate_totals();

    $razorpay_payload = null;
    if ($payment_method === 'razorpay') {
        $amount_paise = (int) round(((float) $order->get_total()) * 100);
        $rzp_res = wp_remote_post('https://api.razorpay.com/v1/orders', [
            'timeout' => 15,
            'headers' => [
                'Authorization' => 'Basic ' . base64_encode($razorpay_creds['key_id'] . ':' . $razorpay_creds['key_secret']),
                'Content-Type'  => 'application/json',
            ],
            'body' => wp_json_encode([
                'amount'   => $amount_paise,
                'currency' => 'INR',
                'receipt'  => 'AAP-' . $order->get_id(),
                'notes'    => [
                    'wc_order_id' => (string) $order->get_id(),
                    'phone'       => $phone,
                ],
            ]),
        ]);

        if (is_wp_error($rzp_res)) {
            $order->delete(true);
            return new WP_Error('razorpay_error', 'Could not reach Razorpay: ' . $rzp_res->get_error_message(), ['status' => 502]);
        }
        $rzp_code = wp_remote_retrieve_response_code($rzp_res);
        $rzp_body = json_decode(wp_remote_retrieve_body($rzp_res), true);
        if ($rzp_code < 200 || $rzp_code >= 300 || empty($rzp_body['id'])) {
            $order->delete(true);
            $msg = $rzp_body['error']['description'] ?? 'Failed to initialize Razorpay payment.';
            return new WP_Error('razorpay_error', $msg, ['status' => 400]);
        }

        $order->update_meta_data('_aapsarha_razorpay_order_id', sanitize_text_field($rzp_body['id']));
        $order->update_status('pending', 'Awaiting Razorpay payment (' . $rzp_body['id'] . ').');
        $razorpay_payload = [
            'keyId'    => $razorpay_creds['key_id'],
            'orderId'  => $rzp_body['id'],
            'amount'   => $amount_paise,
            'currency' => 'INR',
            'name'     => 'Aapsarha',
        ];
    } elseif ($payment_method === 'cod') {
        $order->update_status('processing', 'Cash on Delivery order placed via Aapsarha storefront.');
        aapsarha_reduce_order_stock_once($order);
    } else {
        $order->update_status('pending', 'Created via Aapsarha headless storefront.');
    }
    $order->save();

    $clean_items = array_map(function ($i) {
        unset($i['product']);
        return $i;
    }, $summary['items']);

    return new WP_REST_Response([
        'requiresPayment' => $payment_method === 'razorpay',
        'razorpay'        => $razorpay_payload,
        'order'           => [
            'orderId'        => (string) $order->get_order_number(),
            'wcOrderId'      => $order->get_id(),
            'orderKey'       => method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '',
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
            'giftNote'       => $gift_note,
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
    $rl = aapsarha_check_rate_limit('get_order', 20, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $id_param = sanitize_text_field((string) $request->get_param('order_id'));
    $numeric = (int) preg_replace('/\D+/', '', $id_param);
    $order = $numeric ? wc_get_order($numeric) : null;
    $claims = aapsarha_verify_customer_token(aapsarha_extract_bearer_token($request));
    if (!$order) {
        if (!$claims) {
            return new WP_Error(
                'forbidden',
                'Order verification required. Provide your Order Key or sign in with the phone number used on this order.',
                ['status' => 403]
            );
        }
        return new WP_Error('not_found', 'Order not found.', ['status' => 404]);
    }

    $provided_key = sanitize_text_field((string) $request->get_param('orderKey'));
    $expected_key = method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '';
    $key_valid = $provided_key !== '' && $expected_key !== '' && hash_equals($expected_key, $provided_key);

    $order_phone = method_exists($order, 'get_billing_phone')
        ? substr(preg_replace('/\D+/', '', (string) $order->get_billing_phone()), -10)
        : '';
    $owner_valid = $claims && $order_phone !== '' && $claims['phone'] === $order_phone;

    if (!$key_valid && !$owner_valid) {
        return new WP_Error(
            'forbidden',
            'Order verification required. Provide your Order Key or sign in with the phone number used on this order.',
            ['status' => 403]
        );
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
            'giftNote'      => method_exists($order, 'get_meta') ? (string) $order->get_meta('_aapsarha_gift_note') : '',
            'tracking'      => aapsarha_get_order_tracking($order),
            'total'         => (float) $order->get_total(),
            'createdAt'     => $order->get_date_created() ? $order->get_date_created()->date('c') : '',
        ],
    ]);
}

function aapsarha_get_order_tracking($order) {
    $courier = method_exists($order, 'get_meta') ? (string) $order->get_meta('_aapsarha_courier_name') : '';
    $awb = method_exists($order, 'get_meta') ? (string) $order->get_meta('_aapsarha_awb_number') : '';
    $url = method_exists($order, 'get_meta') ? (string) $order->get_meta('_aapsarha_tracking_url') : '';
    return [
        'courierName' => trim($courier),
        'awbNumber'   => trim($awb),
        'trackingUrl' => $url ? esc_url_raw($url) : '',
    ];
}

function aapsarha_get_razorpay_credentials() {
    $key_id = defined('AAPSARHA_RAZORPAY_KEY_ID') ? AAPSARHA_RAZORPAY_KEY_ID : get_option('aapsarha_razorpay_key_id', '');
    $key_secret = defined('AAPSARHA_RAZORPAY_KEY_SECRET') ? AAPSARHA_RAZORPAY_KEY_SECRET : get_option('aapsarha_razorpay_key_secret', '');
    return [
        'key_id'     => trim((string) $key_id),
        'key_secret' => trim((string) $key_secret),
    ];
}

function aapsarha_rest_get_payment_config() {
    $creds = aapsarha_get_razorpay_credentials();
    $cod_enabled = get_option('aapsarha_cod_enabled', '1') === '1';
    return rest_ensure_response([
        'razorpayEnabled' => (bool) ($creds['key_id'] && $creds['key_secret']),
        'razorpayKeyId'   => $creds['key_id'],
        'codEnabled'      => $cod_enabled,
        'analytics'       => [
            'ga4Id'       => (string) get_option('aapsarha_ga4_id', ''),
            'metaPixelId' => (string) get_option('aapsarha_meta_pixel_id', ''),
        ],
    ]);
}

function aapsarha_can_pay_order_online($order) {
    if (!$order || !method_exists($order, 'get_payment_method')) {
        return false;
    }
    if ($order->get_payment_method() !== 'cod') {
        return false;
    }
    $status = strtolower((string) $order->get_status());
    if (strpos($status, 'wc-') === 0) {
        $status = substr($status, 3);
    }
    if (!in_array($status, ['pending', 'processing', 'on-hold'], true)) {
        return false;
    }
    $awb = method_exists($order, 'get_meta') ? trim((string) $order->get_meta('_aapsarha_awb_number')) : '';
    return $awb === '';
}

function aapsarha_rest_pay_cod_order_online(WP_REST_Request $request) {
    if (!function_exists('wc_get_order')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $rl = aapsarha_check_rate_limit('pay_cod_online', 15, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }

    $id_param = sanitize_text_field((string) $request->get_param('order_id'));
    $numeric = (int) preg_replace('/\D+/', '', $id_param);
    $order = $numeric ? wc_get_order($numeric) : null;
    if (!$order) {
        return new WP_Error('not_found', 'Order not found.', ['status' => 404]);
    }

    $order_phone = method_exists($order, 'get_billing_phone')
        ? substr(preg_replace('/\D+/', '', (string) $order->get_billing_phone()), -10)
        : '';
    if ($order_phone === '') {
        return new WP_Error('forbidden', 'Order phone verification is not available for this order.', ['status' => 403]);
    }
    $auth = aapsarha_require_customer_auth($request, $order_phone);
    if (is_wp_error($auth)) {
        return $auth;
    }

    if ($order->get_payment_method() !== 'cod') {
        return new WP_Error('invalid_payment_method', 'Only Cash on Delivery orders can be paid online here.', ['status' => 400]);
    }

    if (!aapsarha_can_pay_order_online($order)) {
        return new WP_Error('order_already_dispatched', 'Online payment is only available before dispatch.', ['status' => 400]);
    }

    $creds = aapsarha_get_razorpay_credentials();
    if (!$creds['key_id'] || !$creds['key_secret']) {
        return new WP_Error('razorpay_not_configured', 'Razorpay is not configured yet.', ['status' => 400]);
    }

    $amount_paise = (int) round(((float) $order->get_total()) * 100);
    $rzp_res = wp_remote_post('https://api.razorpay.com/v1/orders', [
        'timeout' => 15,
        'headers' => [
            'Authorization' => 'Basic ' . base64_encode($creds['key_id'] . ':' . $creds['key_secret']),
            'Content-Type'  => 'application/json',
        ],
        'body' => wp_json_encode([
            'amount'   => $amount_paise,
            'currency' => 'INR',
            'receipt'  => 'AAP-PAY-' . $order->get_id(),
            'notes'    => [
                'wc_order_id' => (string) $order->get_id(),
                'phone'       => $order_phone,
            ],
        ]),
    ]);

    if (is_wp_error($rzp_res)) {
        return new WP_Error('razorpay_error', 'Could not reach Razorpay: ' . $rzp_res->get_error_message(), ['status' => 502]);
    }
    $rzp_code = wp_remote_retrieve_response_code($rzp_res);
    $rzp_body = json_decode(wp_remote_retrieve_body($rzp_res), true);
    if ($rzp_code < 200 || $rzp_code >= 300 || empty($rzp_body['id'])) {
        $msg = $rzp_body['error']['description'] ?? 'Failed to initialize Razorpay payment.';
        return new WP_Error('razorpay_error', $msg, ['status' => 400]);
    }

    $order->update_meta_data('_aapsarha_razorpay_order_id', sanitize_text_field($rzp_body['id']));
    $order->save();

    return rest_ensure_response([
        'razorpay' => [
            'keyId'           => $creds['key_id'],
            'razorpayOrderId' => $rzp_body['id'],
            'amountPaise'     => $amount_paise,
            'currency'        => 'INR',
            'orderId'         => (string) $order->get_order_number(),
            'wcOrderId'       => $order->get_id(),
        ],
    ]);
}

function aapsarha_rest_verify_payment(WP_REST_Request $request) {
    if (!function_exists('wc_get_order')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $rl = aapsarha_check_rate_limit('verify_payment', 15, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $wc_order_id = (int) ($body['wcOrderId'] ?? $body['orderId'] ?? 0);
    $rzp_order_id = sanitize_text_field((string) ($body['razorpayOrderId'] ?? ''));
    $rzp_payment_id = sanitize_text_field((string) ($body['razorpayPaymentId'] ?? ''));
    $rzp_signature = sanitize_text_field((string) ($body['razorpaySignature'] ?? ''));

    if (!$wc_order_id || !$rzp_order_id || !$rzp_payment_id || !$rzp_signature) {
        return new WP_Error('invalid_verification', 'Missing payment verification fields.', ['status' => 400]);
    }

    $order = wc_get_order($wc_order_id);
    if (!$order) {
        return new WP_Error('not_found', 'Order not found.', ['status' => 404]);
    }

    $creds = aapsarha_get_razorpay_credentials();
    if (!$creds['key_id'] || !$creds['key_secret']) {
        return new WP_Error('razorpay_not_configured', 'Razorpay is not configured.', ['status' => 503]);
    }

    $expected_order_id = trim((string) $order->get_meta('_aapsarha_razorpay_order_id'));
    if ($expected_order_id === '' || !hash_equals($expected_order_id, $rzp_order_id)) {
        return new WP_Error('order_mismatch', 'Razorpay order ID mismatch.', ['status' => 400]);
    }

    $expected_sig = hash_hmac('sha256', $rzp_order_id . '|' . $rzp_payment_id, $creds['key_secret']);
    if (!hash_equals($expected_sig, $rzp_signature)) {
        $order->add_order_note('Razorpay signature verification failed.');
        return new WP_Error('invalid_signature', 'Payment signature verification failed.', ['status' => 400]);
    }

    $existing_payment_id = trim((string) $order->get_meta('_aapsarha_razorpay_payment_id'));
    if ($existing_payment_id !== '') {
        if (hash_equals($existing_payment_id, $rzp_payment_id)) {
            return rest_ensure_response([
                'verified'  => true,
                'paid'      => true,
                'orderId'   => (string) $order->get_order_number(),
                'wcOrderId' => $order->get_id(),
                'status'    => $order->get_status(),
                'paymentId' => $rzp_payment_id,
            ]);
        }
        return new WP_Error('payment_conflict', 'Order is already paid with a different payment ID.', ['status' => 409]);
    }

    $was_cod = ($order->get_payment_method() === 'cod');
    if ($was_cod && !aapsarha_can_pay_order_online($order)) {
        return new WP_Error('order_not_payable', 'Online payment is not available for this order.', ['status' => 400]);
    }
    if (!$was_cod && $order->get_payment_method() !== 'razorpay') {
        return new WP_Error('invalid_payment_method', 'Invalid payment method for online verification.', ['status' => 400]);
    }

    if (function_exists('wp_remote_get')) {
        $rzp_pay_res = wp_remote_get('https://api.razorpay.com/v1/payments/' . rawurlencode($rzp_payment_id), [
            'timeout' => 15,
            'headers' => [
                'Authorization' => 'Basic ' . base64_encode($creds['key_id'] . ':' . $creds['key_secret']),
            ],
        ]);
        if (is_wp_error($rzp_pay_res)) {
            return new WP_Error('razorpay_error', 'Could not verify payment with Razorpay.', ['status' => 502]);
        }
        $rzp_code = wp_remote_retrieve_response_code($rzp_pay_res);
        $rzp_pay = json_decode(wp_remote_retrieve_body($rzp_pay_res), true);
        if ($rzp_code < 200 || $rzp_code >= 300 || !is_array($rzp_pay)) {
            return new WP_Error('razorpay_verification_failed', 'Unable to verify payment with Razorpay.', ['status' => 400]);
        }
        $expected_paise = (int) round(((float) $order->get_total()) * 100);
        $paid_amount = (int) ($rzp_pay['amount'] ?? 0);
        $paid_currency = strtoupper((string) ($rzp_pay['currency'] ?? ''));
        $paid_order_id = (string) ($rzp_pay['order_id'] ?? '');
        $paid_status = strtolower((string) ($rzp_pay['status'] ?? ''));
        if ($paid_order_id === '' || !hash_equals($expected_order_id, $paid_order_id)) {
            return new WP_Error('order_mismatch', 'Razorpay payment order_id mismatch.', ['status' => 400]);
        }
        if ($paid_currency !== 'INR') {
            return new WP_Error('currency_mismatch', 'Razorpay payment currency mismatch.', ['status' => 400]);
        }
        if ($paid_amount < $expected_paise) {
            return new WP_Error('amount_mismatch', 'Razorpay payment amount mismatch.', ['status' => 400]);
        }
        if ($paid_status !== '' && !in_array($paid_status, ['captured', 'authorized'], true)) {
            return new WP_Error('payment_not_captured', 'Razorpay payment is not captured.', ['status' => 400]);
        }
    }

    $already_paid_online = !$was_cod && method_exists($order, 'is_paid') && $order->is_paid();
    if (!$already_paid_online) {
        if ($was_cod) {
            $order->set_payment_method('razorpay');
            $order->set_payment_method_title('Razorpay (UPI / Cards / NetBanking)');
            $order->add_order_note('Customer completed online Razorpay payment for COD order');
        }
        $order->update_meta_data('_aapsarha_razorpay_payment_id', $rzp_payment_id);
        $order->payment_complete($rzp_payment_id);
        aapsarha_reduce_order_stock_once($order);
        $order->add_order_note('Razorpay payment verified (Payment ID: ' . $rzp_payment_id . ').');
        $order->save();
    }

    return rest_ensure_response([
        'verified'  => true,
        'paid'      => true,
        'orderId'   => (string) $order->get_order_number(),
        'wcOrderId' => $order->get_id(),
        'status'    => $order->get_status(),
        'paymentId' => $rzp_payment_id,
    ]);
}

function aapsarha_valid_email($email) {
    $email = strtolower(trim((string) $email));
    if ($email === '' || preg_match('/[\r\n\0]/', $email)) {
        return '';
    }
    if (function_exists('is_email')) {
        return is_email($email) ? $email : '';
    }
    return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : '';
}

function aapsarha_rest_customer_otp_send(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('customer_otp_send', 6, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $phone = substr(preg_replace('/\D+/', '', (string) ($body['phone'] ?? '')), -10);
    $email = aapsarha_valid_email($body['email'] ?? '');
    $full_name = sanitize_text_field((string) ($body['fullName'] ?? ''));

    if (strlen($phone) !== 10 || !$email) {
        return new WP_Error('invalid_input', 'Please enter a valid 10-digit mobile number and email address.', ['status' => 400]);
    }

    $phone_rl = aapsarha_check_rate_limit('otp_send_phone_' . $phone, 5, 600);
    if (is_wp_error($phone_rl)) {
        return $phone_rl;
    }

    // Enforce 1-to-1 phone <-> email binding for existing profiles to prevent account hijacking
    $accounts = get_option('aapsarha_customer_accounts', []);
    if (is_array($accounts)) {
        if (!empty($accounts[$phone]['email']) && strtolower($accounts[$phone]['email']) !== $email) {
            return new WP_Error(
                'email_mismatch',
                'This mobile number is already linked to a different email address. Please use your registered email.',
                ['status' => 403]
            );
        }
        foreach ($accounts as $acc_phone => $acc) {
            if ((string) $acc_phone !== $phone && !empty($acc['email']) && strtolower($acc['email']) === $email) {
                return new WP_Error(
                    'phone_mismatch',
                    'This email address is already linked to a different mobile number.',
                    ['status' => 403]
                );
            }
        }
    }

    $otp_key = 'aapsarha_otp_' . md5($phone . '|' . $email);
    $existing = function_exists('get_transient') ? get_transient($otp_key) : false;
    $now = time();
    if (is_array($existing) && ($existing['sentAt'] ?? 0) + 60 > $now) {
        $wait = (($existing['sentAt'] ?? 0) + 60) - $now;
        return new WP_Error('otp_cooldown', "Please wait {$wait} seconds before requesting another OTP.", ['status' => 429]);
    }

    $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $otp_hash = hash_hmac('sha256', $otp . '|' . $phone . '|' . $email, aapsarha_get_auth_secret());

    if (function_exists('set_transient')) {
        set_transient($otp_key, [
            'hash'     => $otp_hash,
            'attempts' => 0,
            'sentAt'   => $now,
            'fullName' => $full_name,
        ], 600);
    }

    $first_name = $full_name ? trim(explode(' ', trim($full_name))[0]) : '';
    $greet = $first_name ? "Hi {$first_name}," : 'Hi there,';
    $heading = $first_name ? "Verify your email to sign in, {$first_name}" : 'Verify your email to sign in';
    $sent = true;
    $mail_error = '';
    $on_mail_failed = function ($wp_error) use (&$mail_error) {
        if (is_wp_error($wp_error)) {
            $mail_error = method_exists($wp_error, 'get_error_message')
                ? $wp_error->get_error_message()
                : (string) ($wp_error->message ?? '');
        }
    };
    if (function_exists('wp_mail')) {
        if (function_exists('add_action')) {
            add_action('wp_mail_failed', $on_mail_failed);
        }
        $otp_body_html = '<p style="margin:0 0 14px;color:#666666;">Your Aapsarha verification code is <strong style="color:#111111;">' . esc_html($otp) . '</strong>. Enter this code to sign in to your account.</p>'
            . '<div style="margin:14px 0;padding:18px 16px;background-color:#F8F6F0;border:1px solid #B8925A;border-radius:10px;text-align:center;">'
            . '<div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#111111;user-select:all;-webkit-user-select:all;font-family:\'Plus Jakarta Sans\',-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;">' . esc_html($otp) . '</div>'
            . '<div style="margin:8px 0 0;font-size:12px;color:#666666;">Tap and hold the code above to select and copy.</div>'
            . '</div>'
            . '<p style="margin:0;font-size:12px;color:#666666;">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>';
        $sent = wp_mail(
            $email,
            $otp . ' is your Aapsarha verification code',
            aapsarha_wrap_branded_email($heading, $otp_body_html, 'Account Security'),
            [
                'Content-Type: text/html; charset=UTF-8',
                'From: Aapsarha <support@aapsarha.com>',
                'Reply-To: Aapsarha Support <support@aapsarha.com>',
            ]
        );
        if (function_exists('remove_action')) {
            remove_action('wp_mail_failed', $on_mail_failed);
        }
    }

    if ($sent === false) {
        if (function_exists('delete_transient')) {
            delete_transient($otp_key);
        }
        if ($mail_error !== '') {
            error_log('Aapsarha OTP wp_mail_failed: ' . $mail_error);
        }
        return new WP_Error('otp_send_failed', 'Could not send OTP email right now. Please try again shortly.', ['status' => 500]);
    }

    return rest_ensure_response([
        'sent'      => true,
        'expiresIn' => 600,
        'message'   => 'A 6-digit verification code has been sent to ' . $email . '.',
    ]);
}

function aapsarha_is_local_env() {
    if (!function_exists('home_url')) {
        return false;
    }
    $host = strtolower((string) parse_url((string) home_url(), PHP_URL_HOST));
    return $host === 'localhost' || $host === '127.0.0.1' || substr($host, -6) === '.local';
}

function aapsarha_rest_customer_otp_verify(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('customer_otp_verify', 10, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $body = $request->get_json_params() ?: [];
    $phone = substr(preg_replace('/\D+/', '', (string) ($body['phone'] ?? '')), -10);
    $email = aapsarha_valid_email($body['email'] ?? '');
    $otp = preg_replace('/\D+/', '', (string) ($body['otp'] ?? ''));
    $full_name = sanitize_text_field((string) ($body['fullName'] ?? ''));

    if (strlen($phone) !== 10 || !$email || strlen($otp) !== 6) {
        return new WP_Error('invalid_otp_input', 'Mobile number, email, and 6-digit OTP are required.', ['status' => 400]);
    }

    $is_local_dummy = aapsarha_is_local_env()
        && $phone === '9876543210'
        && $email === 'test@aapsarha.local'
        && $otp === '123456';

    $otp_key = 'aapsarha_otp_' . md5($phone . '|' . $email);
    $record = function_exists('get_transient') ? get_transient($otp_key) : false;

    if (!$is_local_dummy) {
        if (!is_array($record) || empty($record['hash']) || (time() - (int) ($record['sentAt'] ?? 0)) > 600) {
            if (is_array($record) && function_exists('delete_transient')) {
                delete_transient($otp_key);
            }
            return new WP_Error('otp_expired', 'OTP expired or not requested. Please request a new code.', ['status' => 400]);
        }

        if ((int) ($record['attempts'] ?? 0) >= 5) {
            if (function_exists('delete_transient')) {
                delete_transient($otp_key);
            }
            return new WP_Error('otp_locked', 'Too many incorrect attempts. Please request a new OTP.', ['status' => 429]);
        }

        $expected_hash = hash_hmac('sha256', $otp . '|' . $phone . '|' . $email, aapsarha_get_auth_secret());
        if (!hash_equals($record['hash'], $expected_hash)) {
            $record['attempts'] = (int) ($record['attempts'] ?? 0) + 1;
            if (function_exists('set_transient')) {
                $remaining_ttl = max(1, 600 - (time() - (int) ($record['sentAt'] ?? time())));
                set_transient($otp_key, $record, $remaining_ttl);
            }
            $left = max(0, 5 - $record['attempts']);
            return new WP_Error('invalid_otp', "Invalid OTP code. {$left} attempt(s) remaining.", ['status' => 401]);
        }
    }

    if (function_exists('delete_transient')) {
        delete_transient($otp_key);
    }

    $accounts = get_option('aapsarha_customer_accounts', []);
    if (!is_array($accounts)) {
        $accounts = [];
    }

    $existing = $accounts[$phone] ?? [];
    $is_new_account = empty($existing);
    $resolved_name = $full_name ?: ($record['fullName'] ?? '') ?: ($existing['fullName'] ?? 'Aapsarha Guest');
    $acc = [
        'phone'         => $phone,
        'email'         => $email,
        'fullName'      => $resolved_name,
        'address'       => $existing['address'] ?? '',
        'city'          => $existing['city'] ?? 'Pune',
        'state'         => $existing['state'] ?? 'Maharashtra',
        'pincode'       => $existing['pincode'] ?? '',
        'emailVerified' => true,
        'createdAt'     => $existing['createdAt'] ?? gmdate('c'),
        'lastLoginAt'   => gmdate('c'),
    ];
    $accounts[$phone] = $acc;
    update_option('aapsarha_customer_accounts', $accounts, false);

    if ($is_new_account && function_exists('wp_mail')) {
        $first_name = trim(explode(' ', trim($resolved_name))[0]);
        $welcome_name = ($first_name && strtolower($resolved_name) !== 'aapsarha guest') ? $first_name : 'there';
        $front = aapsarha_storefront_base_url();
        $welcome_html = '<div style="margin:0 0 16px;">'
            . '<a href="' . esc_url($front . '/shop') . '" style="text-decoration:none;display:block;">'
            . '<img src="' . esc_url($front . '/brand/hero-banner.webp') . '" alt="Aapsarha Everyday Premium Jewelry" style="width:100%;max-height:190px;object-fit:cover;object-position:center top;border-radius:10px;border:1px solid #E6DFD3;display:block;" />'
            . '</a>'
            . '</div>'
            . '<p style="margin:0 0 16px;color:#666666;">Hi ' . esc_html($welcome_name) . ', your Aapsarha account is now ready. Save your favorite everyday pieces, track orders, and check out faster anytime.</p>'
            . '<div style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#B8925A;">Featured Pieces</div>'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;border-collapse:separate;border-spacing:0;">'
            . '<tr>'
            . '<td width="50%" valign="top" style="padding-right:6px;">'
            . '<a href="' . esc_url($front . '/product/bloom-charm-necklace') . '" style="display:block;text-decoration:none;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;padding:10px;">'
            . '<img src="' . esc_url($front . '/products/2025/10/Bloom-Charm-Pendant-02-e1768575536893.png') . '" alt="Bloom Charm Necklace" style="width:100%;height:110px;object-fit:cover;border-radius:7px;display:block;background-color:#FFFFFF;" />'
            . '<div style="margin:8px 0 2px;font-size:13px;font-weight:600;line-height:1.3;color:#111111;">Bloom Charm Necklace</div>'
            . '<div style="font-size:12px;font-weight:600;color:#666666;">&#8377;499</div>'
            . '</a>'
            . '</td>'
            . '<td width="50%" valign="top" style="padding-left:6px;">'
            . '<a href="' . esc_url($front . '/product/twisted-gold-hoops') . '" style="display:block;text-decoration:none;background-color:#F8F6F0;border:1px solid #E6DFD3;border-radius:10px;padding:10px;">'
            . '<img src="' . esc_url($front . '/products/2025/11/Twisted-Gold-Hoops-02-e1768584909111.png') . '" alt="Twisted Gold Hoops" style="width:100%;height:110px;object-fit:cover;border-radius:7px;display:block;background-color:#FFFFFF;" />'
            . '<div style="margin:8px 0 2px;font-size:13px;font-weight:600;line-height:1.3;color:#111111;">Twisted Gold Hoops</div>'
            . '<div style="font-size:12px;font-weight:600;color:#666666;">&#8377;249</div>'
            . '</a>'
            . '</td>'
            . '</tr>'
            . '</table>'
            . '<div style="margin-top:4px;">'
            . aapsarha_email_btn($front . '/shop', 'Explore Collection', 'primary')
            . aapsarha_email_btn($front . '/account', 'View Account', 'secondary')
            . '</div>';
        wp_mail(
            $email,
            ($welcome_name !== 'there' ? "Welcome to Aapsarha, {$welcome_name}" : 'Welcome to Aapsarha'),
            aapsarha_wrap_branded_email(($welcome_name !== 'there' ? "Welcome to Aapsarha, {$welcome_name}" : 'Welcome to Aapsarha'), $welcome_html, 'Welcome'),
            [
                'Content-Type: text/html; charset=UTF-8',
                'From: Aapsarha <support@aapsarha.com>',
                'Reply-To: Aapsarha Support <support@aapsarha.com>',
            ]
        );
    }

    return rest_ensure_response([
        'token' => aapsarha_issue_customer_token($phone),
        'user'  => [
            'phone'         => $acc['phone'],
            'email'         => $acc['email'],
            'fullName'      => $acc['fullName'],
            'address'       => $acc['address'],
            'city'          => $acc['city'],
            'state'         => $acc['state'],
            'pincode'       => $acc['pincode'],
            'emailVerified' => true,
        ],
    ]);
}

function aapsarha_rest_customer_profile(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('customer_profile', 20, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $auth = aapsarha_require_customer_auth($request);
    if (is_wp_error($auth)) {
        return $auth;
    }
    $phone = $auth['phone'];
    $body = $request->get_json_params() ?: [];

    $accounts = get_option('aapsarha_customer_accounts', []);
    if (!is_array($accounts)) {
        $accounts = [];
    }
    $existing = $accounts[$phone] ?? ['phone' => $phone, 'createdAt' => gmdate('c')];

    $acc = array_merge($existing, [
        'phone'    => $phone,
        'fullName' => sanitize_text_field((string) ($body['fullName'] ?? $existing['fullName'] ?? 'Aapsarha Guest')),
        'address'  => sanitize_text_field((string) ($body['address'] ?? $existing['address'] ?? '')),
        'city'     => sanitize_text_field((string) ($body['city'] ?? $existing['city'] ?? 'Pune')),
        'state'    => sanitize_text_field((string) ($body['state'] ?? $existing['state'] ?? 'Maharashtra')),
        'pincode'  => sanitize_text_field((string) ($body['pincode'] ?? $existing['pincode'] ?? '')),
    ]);
    $accounts[$phone] = $acc;
    update_option('aapsarha_customer_accounts', $accounts, false);

    return rest_ensure_response([
        'user' => [
            'phone'    => $acc['phone'],
            'email'    => $acc['email'] ?? '',
            'fullName' => $acc['fullName'],
            'address'  => $acc['address'],
            'city'     => $acc['city'],
            'state'    => $acc['state'],
            'pincode'  => $acc['pincode'],
        ],
    ]);
}

function aapsarha_rest_get_customer_orders(WP_REST_Request $request) {
    if (!function_exists('wc_get_orders')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $rl = aapsarha_check_rate_limit('customer_orders', 30, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $phone = substr(preg_replace('/\D+/', '', (string) $request->get_param('phone')), -10);
    if (strlen($phone) !== 10) {
        return new WP_Error('invalid_phone', 'A valid 10-digit phone number is required.', ['status' => 400]);
    }
    $auth = aapsarha_require_customer_auth($request, $phone);
    if (is_wp_error($auth)) {
        return $auth;
    }

    $all_orders = wc_get_orders([
        'limit'         => 50,
        'orderby'       => 'date',
        'order'         => 'DESC',
        'billing_phone' => $phone,
    ]);

    $matched = [];
    foreach ($all_orders as $order) {
        $order_phone = substr(preg_replace('/\D+/', '', (string) $order->get_billing_phone()), -10);
        if ($order_phone !== $phone) {
            continue;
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
        $matched[] = [
            'orderId'       => (string) $order->get_order_number(),
            'wcOrderId'     => $order->get_id(),
            'orderKey'      => method_exists($order, 'get_order_key') ? (string) $order->get_order_key() : '',
            'paymentUrl'    => method_exists($order, 'get_checkout_payment_url') ? $order->get_checkout_payment_url() : '',
            'status'        => $order->get_status(),
            'paymentMethod' => $order->get_payment_method(),
            'canPayOnline'  => aapsarha_can_pay_order_online($order),
            'items'         => $items,
            'giftNote'      => method_exists($order, 'get_meta') ? (string) $order->get_meta('_aapsarha_gift_note') : '',
            'tracking'      => aapsarha_get_order_tracking($order),
            'total'         => (float) $order->get_total(),
            'createdAt'     => $order->get_date_created() ? $order->get_date_created()->date('c') : '',
        ];
    }

    return rest_ensure_response(['orders' => $matched]);
}

function aapsarha_rest_customer_wishlist(WP_REST_Request $request) {
    $rl = aapsarha_check_rate_limit('customer_wishlist', 30, 300);
    if (is_wp_error($rl)) {
        return $rl;
    }
    $method = $request->get_method();
    $body = $request->get_json_params() ?: [];
    $raw_phone = $method === 'POST' ? ($body['phone'] ?? '') : $request->get_param('phone');
    $phone = substr(preg_replace('/\D+/', '', (string) $raw_phone), -10);

    if (strlen($phone) !== 10) {
        return new WP_Error('invalid_phone', 'A valid 10-digit phone number is required.', ['status' => 400]);
    }
    $auth = aapsarha_require_customer_auth($request, $phone);
    if (is_wp_error($auth)) {
        return $auth;
    }

    $all = get_option('aapsarha_customer_wishlists', []);
    if (!is_array($all)) {
        $all = [];
    }

    if ($method === 'POST') {
        $items = $body['wishlist'] ?? [];
        $clean = [];
        if (is_array($items)) {
            foreach ($items as $w) {
                $id = (int) ($w['id'] ?? 0);
                if (!$id) continue;
                $clean[] = [
                    'id'          => $id,
                    'slug'        => sanitize_text_field((string) ($w['slug'] ?? '')),
                    'title'       => sanitize_text_field((string) ($w['title'] ?? '')),
                    'sku'         => sanitize_text_field((string) ($w['sku'] ?? '')),
                    'price'       => (float) ($w['price'] ?? 0),
                    'category'    => sanitize_text_field((string) ($w['category'] ?? 'Jewelry')),
                    'image'       => esc_url_raw((string) ($w['image'] ?? '')),
                    'stockStatus' => sanitize_text_field((string) ($w['stockStatus'] ?? 'instock')),
                ];
            }
        }
        $all[$phone] = $clean;
        update_option('aapsarha_customer_wishlists', $all, false);
        return rest_ensure_response(['wishlist' => $clean]);
    }

    return rest_ensure_response(['wishlist' => $all[$phone] ?? []]);
}

function aapsarha_rest_razorpay_webhook(WP_REST_Request $request) {
    if (!function_exists('wc_get_orders')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }
    $webhook_secret = defined('AAPSARHA_RAZORPAY_WEBHOOK_SECRET')
        ? AAPSARHA_RAZORPAY_WEBHOOK_SECRET
        : trim((string) get_option('aapsarha_razorpay_webhook_secret', ''));

    if (!$webhook_secret) {
        return new WP_Error('webhook_not_configured', 'Razorpay webhook secret is not configured.', ['status' => 400]);
    }

    $raw_body = $request->get_body();
    $sig = sanitize_text_field((string) $request->get_header('x-razorpay-signature'));
    $expected = hash_hmac('sha256', $raw_body, $webhook_secret);
    if (!$sig || !hash_equals($expected, $sig)) {
        return new WP_Error('invalid_signature', 'Invalid Razorpay webhook signature.', ['status' => 401]);
    }

    $payload = json_decode($raw_body, true);
    $event = $payload['event'] ?? '';
    if (!in_array($event, ['payment.captured', 'order.paid'], true)) {
        return rest_ensure_response(['ok' => true, 'ignored' => $event]);
    }

    $payment_entity = $payload['payload']['payment']['entity'] ?? [];
    $rzp_order_id = sanitize_text_field((string) ($payment_entity['order_id'] ?? ''));
    $rzp_payment_id = sanitize_text_field((string) ($payment_entity['id'] ?? ''));
    if (!$rzp_order_id || !$rzp_payment_id) {
        return rest_ensure_response(['ok' => true, 'ignored' => 'missing_ids']);
    }

    $orders = wc_get_orders([
        'meta_key'   => '_aapsarha_razorpay_order_id',
        'meta_value' => $rzp_order_id,
        'limit'      => 1,
    ]);
    if (!empty($orders)) {
        $order = $orders[0];
        if (!$order->get_meta('_aapsarha_razorpay_payment_id')) {
            $expected_paise = (int) round(((float) $order->get_total()) * 100);
            $paid_amount = (int) ($payment_entity['amount'] ?? 0);
            $paid_currency = strtoupper((string) ($payment_entity['currency'] ?? 'INR'));
            if ($paid_amount < $expected_paise || $paid_currency !== 'INR') {
                $order->add_order_note('Razorpay webhook ignored due to amount/currency mismatch.');
                $order->save();
                return rest_ensure_response(['ok' => false, 'error' => 'amount_or_currency_mismatch']);
            }
            if ($order->get_payment_method() === 'cod') {
                $order->set_payment_method('razorpay');
                $order->set_payment_method_title('UPI/Card/NetBanking - Razorpay');
                $order->add_order_note('Customer completed online Razorpay payment for COD order');
            }
            $order->update_meta_data('_aapsarha_razorpay_payment_id', $rzp_payment_id);
            $order->payment_complete($rzp_payment_id);
            aapsarha_reduce_order_stock_once($order);
            $order->add_order_note('Razorpay webhook captured payment (Payment ID: ' . $rzp_payment_id . ').');
            $order->save();
        }
    }

    return rest_ensure_response(['ok' => true]);
}

if (function_exists('add_action')) {
    add_action('woocommerce_product_options_general_product_data', function () {
        if (!function_exists('woocommerce_wp_checkbox')) {
            return;
        }
        global $post;
        $val = $post ? get_post_meta($post->ID, '_show_on_website', true) : 'yes';
        woocommerce_wp_checkbox([
            'id'          => '_show_on_website',
            'label'       => 'Show on Website',
            'description' => 'Uncheck to hide this product from the headless React storefront.',
            'value'       => $val === 'no' ? 'no' : 'yes',
            'cbvalue'     => 'yes',
        ]);
    });

    add_action('woocommerce_process_product_meta', function ($post_id) {
        $show = !empty($_POST['_show_on_website']) ? 'yes' : 'no';
        update_post_meta($post_id, '_show_on_website', $show);
    });

    add_action('admin_menu', function () {
        add_menu_page(
            'Aapsarha Settings',
            'Aapsarha Settings',
            'manage_options',
            'aapsarha-settings',
            'aapsarha_render_settings_page',
            'dashicons-store',
            58
        );
    });

    add_action('admin_init', 'aapsarha_handle_admin_actions');

    add_action('add_meta_boxes', function () {
        if (!function_exists('add_meta_box')) {
            return;
        }
        $screens = ['shop_order', 'woocommerce_page_wc-orders'];
        foreach ($screens as $screen) {
            add_meta_box(
                'aapsarha_order_tracking',
                'Courier & Shipment Tracking',
                'aapsarha_render_order_tracking_meta_box',
                $screen,
                'side',
                'default'
            );
        }
    });

    add_action('woocommerce_process_shop_order_meta', 'aapsarha_save_order_tracking_meta');
    add_action('woocommerce_admin_order_data_after_billing_address', 'aapsarha_render_admin_gift_note_after_billing');

    if (function_exists('add_filter')) {
        add_filter('manage_edit-shop_order_columns', 'aapsarha_add_gift_note_order_column');
        add_filter('manage_woocommerce_page_wc-orders_columns', 'aapsarha_add_gift_note_order_column');
    }
    add_action('manage_shop_order_posts_custom_column', 'aapsarha_render_gift_note_order_column', 10, 2);
    add_action('manage_woocommerce_page_wc-orders_custom_column', 'aapsarha_render_gift_note_order_column', 10, 2);
}

function aapsarha_render_admin_gift_note_after_billing($order) {
    if (!$order || !method_exists($order, 'get_meta')) {
        return;
    }
    $gift_note = trim((string) $order->get_meta('_aapsarha_gift_note'));
    ?>
    <p class="form-field form-field-wide">
        <strong>Gift Note:</strong>
        <?php if ($gift_note !== '') : ?>
            <span style="display:inline-block;margin-top:4px;padding:6px 10px;background:#F8F6F0;border-left:3px solid #C5A87E;color:#111111;"><?php echo esc_html($gift_note); ?></span>
        <?php else : ?>
            <span style="color:#6E685F;">No gift note</span>
        <?php endif; ?>
    </p>
    <?php
}

function aapsarha_add_gift_note_order_column($columns) {
    if (!is_array($columns)) {
        $columns = [];
    }
    $columns['aapsarha_gift_note'] = 'Gift Note';
    return $columns;
}

function aapsarha_render_gift_note_order_column($column, $post_or_order) {
    if ($column !== 'aapsarha_gift_note') {
        return;
    }
    $order = null;
    if (is_object($post_or_order) && method_exists($post_or_order, 'get_meta')) {
        $order = $post_or_order;
    } elseif (function_exists('wc_get_order')) {
        $order = wc_get_order((int) $post_or_order);
    }
    $gift_note = ($order && method_exists($order, 'get_meta')) ? trim((string) $order->get_meta('_aapsarha_gift_note')) : '';
    if ($gift_note !== '') {
        echo '<span title="' . esc_attr($gift_note) . '" style="display:inline-block;padding:2px 8px;background:#F8F6F0;border:1px solid #C5A87E;border-radius:4px;color:#111111;font-size:12px;">' . esc_html($gift_note) . '</span>';
    } else {
        echo '<span style="color:#6E685F;font-size:12px;">No gift note</span>';
    }
}

function aapsarha_render_order_tracking_meta_box($post_or_order) {
    $order = null;
    if (is_object($post_or_order) && method_exists($post_or_order, 'get_meta')) {
        $order = $post_or_order;
    } elseif (is_object($post_or_order) && isset($post_or_order->ID) && function_exists('wc_get_order')) {
        $order = wc_get_order($post_or_order->ID);
    }

    $tracking = $order ? aapsarha_get_order_tracking($order) : [
        'courierName' => '',
        'awbNumber'   => '',
        'trackingUrl' => '',
    ];
    $gift_note = ($order && method_exists($order, 'get_meta')) ? trim((string) $order->get_meta('_aapsarha_gift_note')) : '';

    wp_nonce_field('aapsarha_save_order_tracking', 'aapsarha_order_tracking_nonce');
    ?>
    <div style="margin-bottom:12px;padding:10px;background:#F8F6F0;border:1px solid #E8E3D8;border-left:3px solid #C5A87E;border-radius:4px;">
        <div style="font-weight:600;color:#111111;margin-bottom:4px;">Gift Note</div>
        <?php if ($gift_note !== '') : ?>
            <div style="color:#111111;white-space:pre-wrap;"><?php echo esc_html($gift_note); ?></div>
        <?php else : ?>
            <div style="color:#6E685F;">No gift note</div>
        <?php endif; ?>
    </div>
    <p>
        <label for="aapsarha_courier_name"><strong>Courier Name</strong></label><br />
        <input type="text" id="aapsarha_courier_name" name="aapsarha_courier_name" class="widefat" value="<?php echo esc_attr($tracking['courierName']); ?>" placeholder="e.g. Delhivery, BlueDart, DTDC" />
    </p>
    <p>
        <label for="aapsarha_awb_number"><strong>AWB / Tracking Number</strong></label><br />
        <input type="text" id="aapsarha_awb_number" name="aapsarha_awb_number" class="widefat" value="<?php echo esc_attr($tracking['awbNumber']); ?>" placeholder="e.g. 123456789012" />
    </p>
    <p>
        <label for="aapsarha_tracking_url"><strong>Tracking URL</strong></label><br />
        <input type="url" id="aapsarha_tracking_url" name="aapsarha_tracking_url" class="widefat" value="<?php echo esc_attr($tracking['trackingUrl']); ?>" placeholder="https://www.delhivery.com/track/..." />
    </p>
    <?php
}

function aapsarha_save_order_tracking_meta($order_id) {
    if (empty($_POST['aapsarha_order_tracking_nonce']) || !wp_verify_nonce($_POST['aapsarha_order_tracking_nonce'], 'aapsarha_save_order_tracking')) {
        return false;
    }
    if (function_exists('current_user_can') && !current_user_can('edit_shop_orders') && !current_user_can('manage_options')) {
        return false;
    }

    $courier_name = sanitize_text_field((string) ($_POST['aapsarha_courier_name'] ?? ''));
    $awb_number   = sanitize_text_field((string) ($_POST['aapsarha_awb_number'] ?? ''));
    $tracking_url = esc_url_raw(trim((string) ($_POST['aapsarha_tracking_url'] ?? '')));

    $order = function_exists('wc_get_order') ? wc_get_order($order_id) : null;
    if ($order && method_exists($order, 'update_meta_data')) {
        $order->update_meta_data('_aapsarha_courier_name', $courier_name);
        $order->update_meta_data('_aapsarha_awb_number', $awb_number);
        $order->update_meta_data('_aapsarha_tracking_url', $tracking_url);
        if (method_exists($order, 'save')) {
            $order->save();
        }
        return true;
    }

    if (function_exists('update_post_meta')) {
        update_post_meta($order_id, '_aapsarha_courier_name', $courier_name);
        update_post_meta($order_id, '_aapsarha_awb_number', $awb_number);
        update_post_meta($order_id, '_aapsarha_tracking_url', $tracking_url);
        return true;
    }

    return false;
}

function aapsarha_csv_row($fields) {
    $escaped = [];
    foreach ($fields as $value) {
        $str = str_replace(["\r\n", "\r", "\n"], ' ', (string) $value);
        if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t"], true)) {
            $str = "'" . $str;
        }
        $escaped[] = '"' . str_replace('"', '""', $str) . '"';
    }
    return implode(',', $escaped) . "\r\n";
}

function aapsarha_build_inquiries_csv($inquiries = null) {
    if ($inquiries === null) {
        $inquiries = get_option('aapsarha_event_inquiries', []);
    }
    if (!is_array($inquiries)) {
        $inquiries = [];
    }
    $csv = aapsarha_csv_row([
        'ID',
        'Organizer Name',
        'Contact Email',
        'Phone',
        'Organization',
        'Venue / City',
        'Event Type',
        'Preferred Date',
        'Message',
        'Created At',
    ]);
    foreach ($inquiries as $inq) {
        if (!is_array($inq)) {
            continue;
        }
        $csv .= aapsarha_csv_row([
            $inq['id'] ?? '',
            $inq['organizerName'] ?? '',
            $inq['contactEmail'] ?? '',
            $inq['phone'] ?? '',
            $inq['organization'] ?? '',
            $inq['venueCity'] ?? '',
            $inq['eventType'] ?? '',
            $inq['preferredDate'] ?? '',
            $inq['message'] ?? '',
            $inq['createdAt'] ?? '',
        ]);
    }
    return $csv;
}

function aapsarha_build_waitlist_csv($waitlist = null) {
    if ($waitlist === null) {
        $waitlist = get_option('aapsarha_stock_waitlist', []);
    }
    if (!is_array($waitlist)) {
        $waitlist = [];
    }
    $csv = aapsarha_csv_row([
        'Product ID',
        'Product Title',
        'SKU',
        'Subscriber Email',
        'Phone',
        'Subscribed At',
    ]);
    foreach ($waitlist as $product_id => $entries) {
        if (!is_array($entries)) {
            continue;
        }
        $product = function_exists('wc_get_product') ? wc_get_product((int) $product_id) : null;
        $title = $product ? $product->get_name() : ('Product #' . $product_id);
        $sku = $product ? $product->get_sku() : '';
        foreach ($entries as $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $csv .= aapsarha_csv_row([
                $product_id,
                $title,
                $sku,
                $entry['contact'] ?? '',
                $entry['phone'] ?? '',
                $entry['createdAt'] ?? '',
            ]);
        }
    }
    return $csv;
}

function aapsarha_handle_admin_actions() {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !isset($_GET['page']) || $_GET['page'] !== 'aapsarha-settings') {
        return;
    }
    if (!current_user_can('manage_options')) {
        return;
    }

    if (isset($_POST['aapsarha_export_inquiries']) && check_admin_referer('aapsarha_export_inquiries')) {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="aapsarha-event-inquiries.csv"');
        echo aapsarha_build_inquiries_csv();
        exit;
    }

    if (isset($_POST['aapsarha_export_waitlist']) && check_admin_referer('aapsarha_export_waitlist')) {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="aapsarha-stock-waitlist.csv"');
        echo aapsarha_build_waitlist_csv();
        exit;
    }
}

function aapsarha_render_settings_page() {
    if (!current_user_can('manage_options')) {
        return;
    }

    $notice = '';
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (isset($_POST['aapsarha_clear_waitlist']) && check_admin_referer('aapsarha_clear_waitlist')) {
            $target_product_id = sanitize_text_field((string) ($_POST['waitlist_product_id'] ?? ''));
            if ($target_product_id !== '') {
                $waitlist = get_option('aapsarha_stock_waitlist', []);
                if (is_array($waitlist) && isset($waitlist[$target_product_id])) {
                    unset($waitlist[$target_product_id]);
                    update_option('aapsarha_stock_waitlist', $waitlist);
                }
                $notice = 'Cleared waitlist entries for product #' . $target_product_id . '.';
            } else {
                update_option('aapsarha_stock_waitlist', []);
                $notice = 'All back-in-stock waitlist entries cleared.';
            }
        } elseif (isset($_POST['aapsarha_save_settings_submit']) || isset($_POST['clear_ig_cache']) || isset($_POST['razorpay_key_id'])) {
            if (check_admin_referer('aapsarha_save_settings')) {
                if (isset($_POST['clear_ig_cache'])) {
                    delete_transient('aapsarha_ig_feed_cache');
                    $notice = 'Instagram feed cache cleared.';
                } else {
                    update_option('aapsarha_razorpay_key_id', sanitize_text_field($_POST['razorpay_key_id'] ?? ''), false);
                    $new_secret = trim((string) ($_POST['razorpay_key_secret'] ?? ''));
                    if ($new_secret !== '') {
                        update_option('aapsarha_razorpay_key_secret', sanitize_text_field($new_secret), false);
                    }
                    $new_wh = trim((string) ($_POST['razorpay_webhook_secret'] ?? ''));
                    if ($new_wh !== '') {
                        update_option('aapsarha_razorpay_webhook_secret', sanitize_text_field($new_wh), false);
                    }
                    update_option('aapsarha_cod_enabled', !empty($_POST['cod_enabled']) ? '1' : '0', false);
                    $origin_input = trim((string) ($_POST['frontend_origin'] ?? '*'));
                    update_option('aapsarha_frontend_origin', sanitize_text_field($origin_input ?: '*'), false);
                    $new_ig = trim((string) ($_POST['instagram_token'] ?? ''));
                    if ($new_ig !== '') {
                        update_option('aapsarha_instagram_token', sanitize_text_field($new_ig), false);
                        delete_transient('aapsarha_ig_feed_cache');
                    }
                    $ga4_id = preg_replace('/[^a-zA-Z0-9_-]/', '', sanitize_text_field((string) ($_POST['ga4_id'] ?? '')));
                    $meta_pixel_id = preg_replace('/[^a-zA-Z0-9_-]/', '', sanitize_text_field((string) ($_POST['meta_pixel_id'] ?? '')));
                    update_option('aapsarha_ga4_id', $ga4_id, false);
                    update_option('aapsarha_meta_pixel_id', $meta_pixel_id, false);
                    $notice = 'Aapsarha settings saved.';
                }
            }
        }
    }

    $rzp_id = get_option('aapsarha_razorpay_key_id', '');
    $has_secret = (bool) get_option('aapsarha_razorpay_key_secret', '');
    $has_wh = (bool) get_option('aapsarha_razorpay_webhook_secret', '');
    $cod_enabled = get_option('aapsarha_cod_enabled', '1') === '1';
    $frontend_origin = get_option('aapsarha_frontend_origin', '*');
    $has_ig = (bool) get_option('aapsarha_instagram_token', '');
    $ga4_id = (string) get_option('aapsarha_ga4_id', '');
    $meta_pixel_id = (string) get_option('aapsarha_meta_pixel_id', '');

    $inquiries = get_option('aapsarha_event_inquiries', []);
    if (!is_array($inquiries)) {
        $inquiries = [];
    }
    $waitlist = get_option('aapsarha_stock_waitlist', []);
    if (!is_array($waitlist)) {
        $waitlist = [];
    }
    ?>
    <div class="wrap">
        <h1>Aapsarha Storefront Settings</h1>
        <p>Manage payment gateway credentials, analytics pixels, event inquiries, and restock waitlists for the headless React storefront.</p>
        <?php if ($notice) : ?>
            <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
        <?php endif; ?>
        <?php if ($frontend_origin === '*') : ?>
            <div class="notice notice-warning"><p><strong>Security Notice:</strong> Allowed Frontend Origin is currently set to <code>*</code>. Set it to your live storefront domain (e.g. <code>https://aapsarha.com</code>) before launching.</p></div>
        <?php endif; ?>
        <?php if (defined('WP_DEBUG') && WP_DEBUG) : ?>
            <div class="notice notice-warning"><p><strong>Security Notice:</strong> <code>WP_DEBUG</code> is enabled. Set <code>WP_DEBUG</code> to <code>false</code> in <code>wp-config.php</code> in production.</p></div>
        <?php endif; ?>
        <form method="post">
            <?php wp_nonce_field('aapsarha_save_settings'); ?>
            <h2>Razorpay Payment Gateway</h2>
            <table class="form-table">
                <tr>
                    <th scope="row"><label for="razorpay_key_id">Razorpay Key ID</label></th>
                    <td><input name="razorpay_key_id" id="razorpay_key_id" type="text" class="regular-text" value="<?php echo esc_attr($rzp_id); ?>" placeholder="rzp_test_... or rzp_live_..." /></td>
                </tr>
                <tr>
                    <th scope="row"><label for="razorpay_key_secret">Razorpay Key Secret</label></th>
                    <td>
                        <input name="razorpay_key_secret" id="razorpay_key_secret" type="password" class="regular-text" value="" placeholder="<?php echo $has_secret ? 'Saved (leave blank to keep existing)' : 'Enter Key Secret'; ?>" />
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="razorpay_webhook_secret">Razorpay Webhook Secret</label></th>
                    <td>
                        <input name="razorpay_webhook_secret" id="razorpay_webhook_secret" type="password" class="regular-text" value="" placeholder="<?php echo $has_wh ? 'Saved (leave blank to keep existing)' : 'Optional webhook secret'; ?>" />
                        <p class="description">Webhook URL: <code><?php echo esc_html(rest_url('aapsarha/v1/webhooks/razorpay')); ?></code></p>
                    </td>
                </tr>
                <tr>
                    <th scope="row">Cash on Delivery (COD)</th>
                    <td><label><input name="cod_enabled" type="checkbox" value="1" <?php checked($cod_enabled); ?> /> Enable Cash on Delivery at checkout</label></td>
                </tr>
            </table>
            <h2>Storefront CORS &amp; Security</h2>
            <table class="form-table">
                <tr>
                    <th scope="row"><label for="frontend_origin">Allowed Frontend Origin</label></th>
                    <td>
                        <input name="frontend_origin" id="frontend_origin" type="text" class="regular-text" value="<?php echo esc_attr($frontend_origin); ?>" placeholder="https://aapsarha.com" />
                        <p class="description">Use <code>*</code> for local testing, or lock to <code>https://aapsarha.com</code> in production.</p>
                    </td>
                </tr>
            </table>
            <h2>Instagram Graph API (@aapsarha)</h2>
            <table class="form-table">
                <tr>
                    <th scope="row"><label for="instagram_token">Long-Lived Access Token</label></th>
                    <td>
                        <input name="instagram_token" id="instagram_token" type="password" class="regular-text" value="" placeholder="<?php echo $has_ig ? 'Saved (leave blank to keep existing)' : 'Paste Instagram Graph API token'; ?>" />
                    </td>
                </tr>
            </table>
            <h2>Analytics &amp; Tracking Pixels</h2>
            <table class="form-table">
                <tr>
                    <th scope="row"><label for="ga4_id">Google Analytics 4 (GA4) Measurement ID</label></th>
                    <td>
                        <input name="ga4_id" id="ga4_id" type="text" class="regular-text" value="<?php echo esc_attr($ga4_id); ?>" placeholder="G-XXXXXXXXXX" />
                        <p class="description">Optional GA4 Measurement ID exposed to the storefront via <code>/payment/config</code>.</p>
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="meta_pixel_id">Meta (Facebook) Pixel ID</label></th>
                    <td>
                        <input name="meta_pixel_id" id="meta_pixel_id" type="text" class="regular-text" value="<?php echo esc_attr($meta_pixel_id); ?>" placeholder="123456789012345" />
                        <p class="description">Optional Meta Pixel ID exposed to the storefront via <code>/payment/config</code>.</p>
                    </td>
                </tr>
            </table>
            <p class="submit">
                <button type="submit" name="aapsarha_save_settings_submit" value="1" class="button button-primary">Save Settings</button>
                <button type="submit" name="clear_ig_cache" value="1" class="button">Clear Instagram Cache</button>
            </p>
        </form>

        <hr />
        <h2>Event Inquiries (<?php echo count($inquiries); ?>)</h2>
        <?php if (!empty($inquiries)) : ?>
            <form method="post" style="margin-bottom: 12px;">
                <?php wp_nonce_field('aapsarha_export_inquiries'); ?>
                <button type="submit" name="aapsarha_export_inquiries" value="1" class="button">Export Inquiries CSV</button>
            </form>
            <table class="widefat striped">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Organizer</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Organization</th>
                        <th>Venue / City</th>
                        <th>Event Type</th>
                        <th>Preferred Date</th>
                        <th>Notes</th>
                        <th>Submitted</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach (array_reverse($inquiries) as $inq) : ?>
                        <tr>
                            <td><?php echo esc_html($inq['id'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['organizerName'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['contactEmail'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['phone'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['organization'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['venueCity'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['eventType'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['preferredDate'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['message'] ?? ''); ?></td>
                            <td><?php echo esc_html($inq['createdAt'] ?? ''); ?></td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php else : ?>
            <p>No event inquiries submitted yet.</p>
        <?php endif; ?>

        <hr />
        <h2>Back-in-Stock Waitlist</h2>
        <?php if (!empty($waitlist)) : ?>
            <div style="display: flex; gap: 8px; margin-bottom: 12px;">
                <form method="post">
                    <?php wp_nonce_field('aapsarha_export_waitlist'); ?>
                    <button type="submit" name="aapsarha_export_waitlist" value="1" class="button">Export Waitlist CSV</button>
                </form>
                <form method="post">
                    <?php wp_nonce_field('aapsarha_clear_waitlist'); ?>
                    <button type="submit" name="aapsarha_clear_waitlist" value="1" class="button" onclick="return confirm('Clear all back-in-stock waitlist entries?');">Clear All Waitlist</button>
                </form>
            </div>
            <table class="widefat striped">
                <thead>
                    <tr>
                        <th>Product</th>
                        <th>SKU</th>
                        <th>Subscribers</th>
                        <th>Emails</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($waitlist as $product_id => $entries) :
                        if (!is_array($entries) || empty($entries)) {
                            continue;
                        }
                        $product = function_exists('wc_get_product') ? wc_get_product((int) $product_id) : null;
                        $title = $product ? $product->get_name() : ('Product #' . $product_id);
                        $sku = $product ? $product->get_sku() : '—';
                        $emails = array_values(array_filter(array_map(function ($e) {
                            return $e['contact'] ?? '';
                        }, $entries)));
                    ?>
                        <tr>
                            <td><?php echo esc_html($title); ?></td>
                            <td><?php echo esc_html($sku ?: '—'); ?></td>
                            <td><?php echo count($entries); ?></td>
                            <td><?php echo esc_html(implode(', ', $emails)); ?></td>
                            <td>
                                <form method="post" style="display:inline;">
                                    <?php wp_nonce_field('aapsarha_clear_waitlist'); ?>
                                    <input type="hidden" name="waitlist_product_id" value="<?php echo esc_attr((string) $product_id); ?>" />
                                    <button type="submit" name="aapsarha_clear_waitlist" value="1" class="button button-small">Clear</button>
                                </form>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php else : ?>
            <p>No active back-in-stock waitlist subscribers.</p>
        <?php endif; ?>
    </div>
    <?php
}
