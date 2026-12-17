<?php
/**
 * Lightweight PHP test harness for aapsarha-core.php (runs with `php tests/test-plugin.php`).
 */

define('ABSPATH', __DIR__ . '/../');
define('OBJECT', 'OBJECT');
define('MINUTE_IN_SECONDS', 60);

$GLOBALS['__routes'] = [];
$GLOBALS['__options'] = [
    'admin_email'           => 'admin@aapsarha.com',
    'restricted_coupon_code'=> 'SPECIAL50',
    'allowed_coupon_phones' => '9373207697, 9876543210',
    'aapsarha_pop_up_events'=> [['id' => 6, 'venue' => 'Malpani Smartworks, Baner, Pune']],
];
$GLOBALS['__transients'] = [];
$GLOBALS['__mails'] = [];

class WP_Error {
    public $code;
    public $message;
    public $data;
    public function __construct($code, $message, $data = []) {
        $this->code = $code;
        $this->message = $message;
        $this->data = $data;
    }
}

class WP_REST_Response {
    public $data;
    public $status;
    public function __construct($data, $status = 200) {
        $this->data = $data;
        $this->status = $status;
    }
}

class WP_REST_Request {
    private $params = [];
    private $json = [];
    private $raw = '';
    private $headers = [];
    public function __construct($params = [], $json = [], $raw = '', $headers = []) {
        $this->params = $params;
        $this->json = $json;
        $this->raw = $raw;
        $this->headers = array_change_key_case($headers, CASE_LOWER);
    }
    public function get_param($k) { return $this->params[$k] ?? null; }
    public function get_json_params() { return $this->json; }
    public function get_body() { return $this->raw; }
    public function get_header($k) { return $this->headers[strtolower($k)] ?? ''; }
    public function get_route() { return '/aapsarha/v1/products'; }
}

class MockProduct {
    private $d;
    public function __construct($d) { $this->d = $d; }
    public function get_id() { return $this->d['id']; }
    public function get_slug() { return $this->d['slug']; }
    public function get_name() { return $this->d['title']; }
    public function get_sku() { return $this->d['sku']; }
    public function get_price() { return $this->d['price']; }
    public function get_regular_price() { return $this->d['regularPrice']; }
    public function get_description() { return $this->d['description']; }
    public function get_short_description() { return ''; }
    public function get_status() { return 'publish'; }
    public function is_in_stock() { return $this->d['stockStatus'] === 'instock'; }
    public function get_stock_status() { return $this->d['stockStatus']; }
    public function managing_stock() { return true; }
    public function get_stock_quantity() { return $this->d['stockQuantity']; }
    public function is_featured() { return $this->d['featured']; }
    public function get_image_id() { return 1; }
    public function get_gallery_image_ids() { return []; }
    public function get_attribute($k) { return $k === 'material' ? 'Stainless Steel' : ($k === 'color' ? 'Pink | White' : ''); }
    public function get_meta($k) { return $this->d['meta'][$k] ?? ''; }
}

class WC_Coupon {
    private $code;
    public function __construct($code) { $this->code = strtoupper($code); }
    public function get_id() { return in_array($this->code, ['AAPSARHA10', 'SPECIAL50', 'EXPIRED10', 'MAXEDOUT'], true) ? 1 : 0; }
    public function get_minimum_amount() { return 0; }
    public function get_maximum_amount() { return 0; }
    public function get_date_expires() { return $this->code === 'EXPIRED10' ? (time() - 3600) : null; }
    public function get_usage_limit() { return $this->code === 'MAXEDOUT' ? 5 : 0; }
    public function get_usage_count() { return $this->code === 'MAXEDOUT' ? 5 : 0; }
    public function get_amount() { return ($this->code === 'AAPSARHA10' || $this->code === 'EXPIRED10') ? 10 : 50; }
    public function get_discount_type() { return ($this->code === 'AAPSARHA10' || $this->code === 'EXPIRED10') ? 'percent' : 'fixed_cart'; }
}

class WC_Order_Item_Shipping {
    public $title;
    public $total;
    public function set_method_title($t) { $this->title = $t; }
    public function set_total($t) { $this->total = $t; }
}

class MockOrder {
    public $id = 9001;
    public $items = [];
    public $mock_items = [];
    public $shipping = 0;
    public $discount = 0;
    public $status = 'pending';
    public $payment_method = '';
    public $billing = [];
    public $shipping_addr = [];
    public $meta = [];
    public $notes = [];
    public $payment_method_title = '';
    public $paid = false;
    public $transaction_id = '';
    public function add_product($p, $q) { $this->items[] = ['p' => $p, 'q' => $q]; }
    public function set_address($addr, $type) {
        if ($type === 'billing') $this->billing = $addr;
        if ($type === 'shipping') $this->shipping_addr = $addr;
    }
    public function add_item($item) { if ($item instanceof WC_Order_Item_Shipping) $this->shipping = (float) $item->total; }
    public function apply_coupon($code) { if ($code === 'SPECIAL50' || $code === 'AAPSARHA10') $this->discount = 50; }
    public function set_payment_method($m) { $this->payment_method = $m; }
    public function set_payment_method_title($t) { $this->payment_method_title = $t; }
    public function is_paid() { return $this->paid; }
    public function payment_complete($tx_id = '') {
        $this->paid = true;
        $this->transaction_id = $tx_id;
        if ($this->status === 'pending') $this->status = 'processing';
    }
    public function calculate_totals() {}
    public function update_status($s, $note = '') { $this->status = $s; }
    public function update_meta_data($k, $v) { $this->meta[$k] = $v; }
    public function get_meta($k) { return $this->meta[$k] ?? ''; }
    public function add_order_note($note) { $this->notes[] = $note; }
    public function save() { $GLOBALS['__last_saved_order'] = $this; }
    public function get_id() { return $this->id; }
    public function get_order_number() { return (string) $this->id; }
    public function get_order_key() { return 'wc_order_testkey9001'; }
    public function get_status() { return $this->status; }
    public function get_payment_method() { return $this->payment_method; }
    public function get_checkout_payment_url() { return 'https://api.aapsarha.com/checkout/order-pay/9001/'; }
    public function get_total() {
        $sub = 0;
        foreach ($this->items as $it) $sub += $it['p']->get_price() * $it['q'];
        return max(0, $sub - $this->discount) + $this->shipping;
    }
    public function get_items() { return $this->mock_items; }
    public function get_billing_phone() { return $this->billing['phone'] ?? '9876543210'; }
    public function get_billing_first_name() { return $this->billing['first_name'] ?? 'Aditi'; }
    public function get_billing_last_name() { return $this->billing['last_name'] ?? ''; }
    public function get_billing_city() { return $this->billing['city'] ?? 'Pune'; }
    public function get_billing_postcode() { return $this->billing['postcode'] ?? '411045'; }
    public function get_date_created() { return null; }
}

$GLOBALS['__filters'] = [];
$GLOBALS['__actions'] = [];
$GLOBALS['__post_statuses'] = [];
$GLOBALS['__is_logged_in'] = false;
function add_action($hook, $cb, $prio = 10) {
    $GLOBALS['__actions'][$hook][] = $cb;
    if ($hook === 'rest_api_init' && $prio === 10) $cb();
}
function register_post_status($status, $args = []) { $GLOBALS['__post_statuses'][$status] = $args; }
function remove_action($hook, $cb, $prio = 10) {
    $GLOBALS['__removed_actions'][] = [$hook, $cb, $prio];
    return true;
}
function add_filter($hook, $cb, $prio = 10, $accepted_args = 1) { $GLOBALS['__filters'][$hook][] = $cb; }
function is_user_logged_in() { return !empty($GLOBALS['__is_logged_in']); }
function register_rest_route($ns, $route, $args) { $GLOBALS['__routes'][$ns . $route] = $args['callback']; }
function rest_ensure_response($data) { return new WP_REST_Response($data, 200); }
function is_wp_error($v) { return $v instanceof WP_Error; }
function sanitize_text_field($s) { return trim((string) $s); }
function sanitize_textarea_field($s) { return trim((string) $s); }
function sanitize_email($s) { return trim((string) $s); }
function sanitize_title($s) { return strtolower(trim((string) $s)); }
function wp_strip_all_tags($s) { return strip_tags((string) $s); }
function esc_url_raw($url, $protocols = ['http', 'https']) {
    $url = trim((string) $url);
    $scheme = parse_url($url, PHP_URL_SCHEME);
    if (!$scheme || !in_array(strtolower($scheme), $protocols, true)) return '';
    return filter_var($url, FILTER_VALIDATE_URL) ? $url : '';
}
$GLOBALS['__comments'] = [];
$GLOBALS['__comment_meta'] = [];
function wp_insert_comment($data) {
    $id = count($GLOBALS['__comments']) + 1;
    $GLOBALS['__comments'][$id] = (object) array_merge(['comment_ID' => $id], $data);
    return $id;
}
function get_comments($args = []) {
    $post_id = (int) ($args['post_id'] ?? 0);
    return array_values(array_filter($GLOBALS['__comments'], function ($c) use ($post_id) {
        return (int) $c->comment_post_ID === $post_id;
    }));
}
function update_comment_meta($id, $k, $v) { $GLOBALS['__comment_meta'][$id][$k] = $v; return true; }
function get_comment_meta($id, $k, $single = true) { return $GLOBALS['__comment_meta'][$id][$k] ?? ''; }
function wc_customer_bought_product($email, $user_id, $product_id) {
    return strtolower((string) $email) === 'verified@example.com' && (int) $product_id === 6322;
}
function wp_count_posts() { return (object) ['publish' => 2]; }
function get_option($k, $default = false) { return $GLOBALS['__options'][$k] ?? $default; }
function update_option($k, $v) { $GLOBALS['__options'][$k] = $v; return true; }
function delete_option($k) { unset($GLOBALS['__options'][$k]); return true; }
function get_transient($k) { return $GLOBALS['__transients'][$k] ?? false; }
function set_transient($k, $v) { $GLOBALS['__transients'][$k] = $v; }
function delete_transient($k) { unset($GLOBALS['__transients'][$k]); return true; }
function home_url() { return $GLOBALS['__home_url'] ?? 'https://aapsarha.com'; }
$GLOBALS['__wp_mail_return'] = true;
function wp_mail($to, $sub, $body, $headers = []) { $GLOBALS['__mails'][] = [$to, $sub, $body, $headers]; return $GLOBALS['__wp_mail_return']; }
function wp_get_post_terms() { return ['Necklace']; }
function wp_get_attachment_image_url() { return 'https://api.aapsarha.com/img.png'; }
function get_terms() { return [(object) ['name' => 'Necklace', 'slug' => 'necklace', 'count' => 51]]; }
function get_page_by_path($slug) {
    if ($slug === 'bloom-charm-necklace') return (object) ['ID' => 6322];
    if ($slug === 'victorian-bloom-locket') return (object) ['ID' => 6304];
    return null;
}
function wc_get_related_products() { return [6304]; }
function wc_create_order() { return new MockOrder(); }
function wc_get_order($id) { return $GLOBALS['__mock_orders'][$id] ?? ($id === 9001 ? new MockOrder() : null); }
function wp_verify_nonce($nonce, $action = -1) { return $nonce === 'valid-nonce'; }
function check_admin_referer($action = -1, $query_arg = '_wpnonce') { return true; }
function wp_nonce_field($action = -1, $name = '_wpnonce', $referer = true, $display = true) {
    $html = '<input type="hidden" name="' . $name . '" value="valid-nonce" />';
    if ($display) echo $html;
    return $html;
}
function current_user_can($cap) {
    if ($cap === 'list_users') {
        return !empty($GLOBALS['__is_logged_in']);
    }
    return true;
}
function esc_attr($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
function esc_html($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
function esc_url($url) { return htmlspecialchars((string) $url, ENT_QUOTES, 'UTF-8'); }
function wp_json_encode($data) { return json_encode($data); }
$GLOBALS['__mock_remote_post'] = null;
function wp_remote_post($url, $args = []) {
    if (is_callable($GLOBALS['__mock_remote_post'])) {
        return call_user_func($GLOBALS['__mock_remote_post'], $url, $args);
    }
    return ['response' => ['code' => 200], 'body' => json_encode(['id' => 'order_rzp_mock_123'])];
}
$GLOBALS['__mock_remote_get'] = null;
function wp_remote_get($url, $args = []) {
    if (is_callable($GLOBALS['__mock_remote_get'])) {
        return call_user_func($GLOBALS['__mock_remote_get'], $url, $args);
    }
    return ['response' => ['code' => 200], 'body' => json_encode([
        'id'       => 'pay_mock_999',
        'order_id' => 'order_rzp_mock_123',
        'amount'   => 49900,
        'currency' => 'INR',
        'status'   => 'captured',
    ])];
}
function wp_remote_retrieve_response_code($res) { return $res['response']['code'] ?? 200; }
function wp_remote_retrieve_body($res) { return $res['body'] ?? ''; }
function checked($checked, $current = true, $display = true) {
    $res = ((bool) $checked === (bool) $current) ? 'checked="checked"' : '';
    if ($display) echo $res;
    return $res;
}
function rest_url($path = '') { return 'https://aapsarha.com/wp-json/' . ltrim((string) $path, '/'); }
$GLOBALS['__reduced_orders'] = [];
function wc_reduce_stock_levels($order_id) { $GLOBALS['__reduced_orders'][] = $order_id; }

$GLOBALS['__products'] = [
    6322 => new MockProduct(['id' => 6322, 'slug' => 'bloom-charm-necklace', 'title' => 'Bloom Charm Necklace', 'sku' => 'N003', 'price' => 499, 'regularPrice' => 499, 'description' => 'Floral pendant', 'stockStatus' => 'instock', 'stockQuantity' => 5, 'featured' => true, 'meta' => []]),
    6304 => new MockProduct(['id' => 6304, 'slug' => 'victorian-bloom-locket', 'title' => 'Victorian Bloom Locket', 'sku' => 'N001', 'price' => 499, 'regularPrice' => 499, 'description' => 'Oval locket', 'stockStatus' => 'outofstock', 'stockQuantity' => 0, 'featured' => true, 'meta' => []]),
    9999 => new MockProduct(['id' => 9999, 'slug' => 'pos-hidden', 'title' => 'POS Only Item', 'sku' => 'POS1', 'price' => 150, 'regularPrice' => 150, 'description' => '', 'stockStatus' => 'instock', 'stockQuantity' => 5, 'featured' => false, 'meta' => ['_show_on_website' => 'no']]),
];

function wc_get_products() { return array_values($GLOBALS['__products']); }
function wc_get_product($id) { return $GLOBALS['__products'][$id] ?? null; }
if (!class_exists('WooCommerce')) { class WooCommerce {} }

require_once __DIR__ . '/../aapsarha-core.php';

function assert_true($cond, $msg) {
    if (!$cond) {
        fwrite(STDERR, "FAIL: {$msg}\n");
        exit(1);
    }
}

// 1. Health
$health = $GLOBALS['__routes']['aapsarha/v1/health']();
assert_true($health->data['ok'] === true && $health->data['woocommerceActive'] === true, 'health check');

// 2. Products filters hidden POS item & sorts in-stock first
$prods = aapsarha_rest_get_products(new WP_REST_Request());
assert_true($prods->data['total'] === 2, 'hides _show_on_website=no POS item');
assert_true($prods->data['products'][0]['slug'] === 'bloom-charm-necklace', 'sorts in-stock first');

// 3. Single product by slug & 404
$single = aapsarha_rest_get_product_by_slug(new WP_REST_Request(['slug' => 'bloom-charm-necklace']));
assert_true($single->data['product']['sku'] === 'N003', 'single product by slug');
$missing = aapsarha_rest_get_product_by_slug(new WP_REST_Request(['slug' => 'does-not-exist']));
assert_true(is_wp_error($missing), 'missing product returns WP_Error');

// 4. Cart summary shipping & phone-restricted coupon (requires verified token, ignores spoofed body phone)
$cart_unauth = aapsarha_rest_cart_summary(new WP_REST_Request([], ['items' => [['id' => 6322, 'quantity' => 1]], 'couponCode' => 'SPECIAL50', 'phone' => '9876543210']));
assert_true(
    $cart_unauth->data['shipping'] === 89
    && $cart_unauth->data['couponResult']['valid'] === false
    && $cart_unauth->data['couponResult']['message'] === 'Sign in with your verified phone number to use this coupon.',
    'blocks SPECIAL50 when unauthenticated even if approved phone is passed in body'
);

$approved_token = aapsarha_issue_customer_token('9876543210');
$cart_auth = aapsarha_rest_cart_summary(new WP_REST_Request([], ['items' => [['id' => 6322, 'quantity' => 1]], 'couponCode' => 'SPECIAL50'], '', ['Authorization' => 'Bearer ' . $approved_token]));
assert_true($cart_auth->data['discount'] === 50.0 && $cart_auth->data['total'] === 538.0, 'applies SPECIAL50 for verified token phone');

$cart_free = aapsarha_rest_cart_summary(new WP_REST_Request([], ['items' => [['id' => 6322, 'quantity' => 2]]]));
assert_true($cart_free->data['shipping'] === 0 && $cart_free->data['freeShippingUnlocked'] === true, 'unlocks free shipping at 649+');

// 5. Checkout order creation (COD + unconfigured Razorpay guard + payment/config)
$cfg_res = aapsarha_rest_get_payment_config();
assert_true($cfg_res->data['razorpayEnabled'] === false && $cfg_res->data['codEnabled'] === true, 'payment config reflects defaults');

$rzp_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'city' => 'Pune', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'razorpay'
]));
assert_true(is_wp_error($rzp_err), 'blocks razorpay checkout when keys are not configured');

$order_res = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'city' => 'Pune', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod'
]));
assert_true($order_res->status === 201 && $order_res->data['requiresPayment'] === false && $order_res->data['order']['orderId'] === '9001' && strpos($order_res->data['order']['paymentUrl'], 'order-pay/9001') !== false, 'creates WC COD order with paymentUrl');

// 6. Event inquiry + mail
$evt_res = aapsarha_rest_submit_event_inquiry(new WP_REST_Request([], ['organizerName' => 'Riya', 'phone' => '9876543210', 'venueCity' => 'Hinjawadi, Pune']));
assert_true(
    $evt_res->status === 201
    && count($GLOBALS['__mails']) === 1
    && $GLOBALS['__mails'][0][0] === 'events@aapsarha.com'
    && $GLOBALS['__mails'][0][0] !== 'admin@aapsarha.com'
    && in_array('From: Aapsarha <support@aapsarha.com>', (array) $GLOBALS['__mails'][0][3], true),
    'saves event inquiry and notifies events@aapsarha.com with support From header'
);
$evt_reply_res = aapsarha_rest_submit_event_inquiry(new WP_REST_Request([], [
    'organizerName' => 'Riya',
    'contactEmail'  => 'riya@example.com',
    'phone'         => '9876543210',
    'venueCity'     => 'Baner, Pune',
]));
$evt_reply_mail = end($GLOBALS['__mails']);
assert_true(
    $evt_reply_res->status === 201
    && $evt_reply_mail[0] === 'events@aapsarha.com'
    && in_array('From: Aapsarha <support@aapsarha.com>', (array) $evt_reply_mail[3], true)
    && in_array('Reply-To: riya@example.com', (array) $evt_reply_mail[3], true),
    'includes Reply-To header matching valid contactEmail on event inquiry'
);

// 7. Instagram fallback
$ig = aapsarha_rest_get_instagram();
assert_true($ig->data['configured'] === false && empty($ig->data['items']), 'instagram unconfigured fallback');

// 8. Website visibility filter hides ₹0 and _show_on_website=no
assert_true(aapsarha_is_product_visible_on_website(new MockProduct(['id' => 1, 'slug' => 'x', 'title' => 'Free', 'sku' => 'X', 'price' => 0, 'regularPrice' => 0, 'description' => '', 'stockStatus' => 'instock'])) === false, 'hides zero-price products');

// 9. Email OTP auth (send, cooldown, wrong OTP, verify + phone-email lock), profile sync, IDOR protection, orderKey, legacy cleanup & rate limit
if (!function_exists('wc_get_orders')) {
    function wc_get_orders($args = []) { return $GLOBALS['__mock_wc_orders'] ?? []; }
}
$unauth_orders = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9876543210']));
assert_true(is_wp_error($unauth_orders) && $unauth_orders->code === 'unauthorized', 'blocks unauthenticated customer orders');

$otp_send_res = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'fullName' => 'Aditi Kulkarni',
    'phone'    => '9876543210',
    'email'    => 'aditi@example.com',
]));
assert_true($otp_send_res->data['sent'] === true, 'sends 6-digit OTP to email');
$last_mail = end($GLOBALS['__mails']);
preg_match('/(\d{6})/', $last_mail[1], $m);
$otp_code = $m[1] ?? '';
assert_true(strlen($otp_code) === 6, 'emails 6-digit OTP code');
assert_true(in_array('From: Aapsarha <support@aapsarha.com>', (array) $last_mail[3], true), 'sends OTP email with support@aapsarha.com From header');
assert_true(in_array('Reply-To: Aapsarha Support <support@aapsarha.com>', (array) $last_mail[3], true), 'sends OTP email with Reply-To header');
assert_true(in_array('Content-Type: text/html; charset=UTF-8', (array) $last_mail[3], true), 'sends OTP email with UTF-8 HTML Content-Type header');

$cooldown_err = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'fullName' => 'Aditi Kulkarni',
    'phone'    => '9876543210',
    'email'    => 'aditi@example.com',
]));
assert_true(is_wp_error($cooldown_err) && $cooldown_err->code === 'otp_cooldown', 'enforces 60s OTP resend cooldown');

$wrong_otp = aapsarha_rest_customer_otp_verify(new WP_REST_Request([], [
    'phone' => '9876543210',
    'email' => 'aditi@example.com',
    'otp'   => '000000',
]));
assert_true(is_wp_error($wrong_otp) && $wrong_otp->code === 'invalid_otp', 'rejects incorrect OTP');

$verify_res = aapsarha_rest_customer_otp_verify(new WP_REST_Request([], [
    'fullName' => 'Aditi Kulkarni',
    'phone'    => '9876543210',
    'email'    => 'aditi@example.com',
    'otp'      => $otp_code,
]));
assert_true(!empty($verify_res->data['token']) && $verify_res->data['user']['emailVerified'] === true, 'verifies OTP and issues signed session token');
$token = $verify_res->data['token'];

$mismatch_email = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'phone' => '9876543210',
    'email' => 'other@example.com',
]));
assert_true(is_wp_error($mismatch_email) && $mismatch_email->code === 'email_mismatch', 'blocks hijacking phone with a different email');

$prof_unauth = aapsarha_rest_customer_profile(new WP_REST_Request([], ['address' => 'Baner']));
assert_true(is_wp_error($prof_unauth) && $prof_unauth->code === 'unauthorized', 'blocks unauthenticated profile update');
$prof_ok = aapsarha_rest_customer_profile(new WP_REST_Request([], ['address' => 'Baner Road', 'pincode' => '411045'], '', ['Authorization' => 'Bearer ' . $token]));
assert_true($prof_ok->data['user']['address'] === 'Baner Road', 'updates authenticated customer profile');

$cross_user = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9999999999'], [], '', ['Authorization' => 'Bearer ' . $token]));
assert_true(is_wp_error($cross_user) && $cross_user->code === 'forbidden', 'blocks accessing another phone orders');

$bad_phone = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '123'], [], '', ['Authorization' => 'Bearer ' . $token]));
assert_true(is_wp_error($bad_phone), 'rejects invalid phone on customer orders');
$ok_orders = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9876543210'], [], '', ['Authorization' => 'Bearer ' . $token]));
assert_true(is_array($ok_orders->data['orders']), 'returns orders array for authenticated owner');

$no_key_order = aapsarha_rest_get_order(new WP_REST_Request(['order_id' => '9001']));
assert_true(is_wp_error($no_key_order) && $no_key_order->code === 'forbidden', 'blocks unauthenticated order lookup without orderKey');
$key_order = aapsarha_rest_get_order(new WP_REST_Request(['order_id' => '9001', 'orderKey' => 'wc_order_testkey9001']));
assert_true($key_order->data['order']['orderId'] === '9001', 'allows order lookup with valid orderKey');

$phonepe_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi', 'phone' => '9876543210', 'address' => 'Baner', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'phonepe',
]));
assert_true(is_wp_error($phonepe_err) && $phonepe_err->code === 'invalid_payment', 'rejects removed phonepe payment method');

$GLOBALS['__options']['aapsarha_cod_enabled'] = '0';
$cod_off_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi', 'phone' => '9876543210', 'address' => 'Baner', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
]));
assert_true(is_wp_error($cod_off_err) && $cod_off_err->code === 'cod_disabled', 'enforces server-side COD disabled setting');
$GLOBALS['__options']['aapsarha_cod_enabled'] = '1';

for ($i = 0; $i < 10; $i++) {
    aapsarha_check_rate_limit('test_rl_bucket', 10, 300);
}
$rl_blocked = aapsarha_check_rate_limit('test_rl_bucket', 10, 300);
assert_true(is_wp_error($rl_blocked) && $rl_blocked->code === 'rate_limited', 'enforces transient rate limiting');

$GLOBALS['__options']['aapsarha_razorpay_webhook_secret'] = 'whsec_test';
$bad_wh = aapsarha_rest_razorpay_webhook(new WP_REST_Request([], [], '{"event":"payment.captured"}', ['x-razorpay-signature' => 'invalid']));
assert_true(is_wp_error($bad_wh) && $bad_wh->code === 'invalid_signature', 'rejects invalid razorpay webhook signature');

$dummy_prod = aapsarha_rest_customer_otp_verify(new WP_REST_Request([], [
    'phone' => '9876543210',
    'email' => 'test@aapsarha.local',
    'otp'   => '123456',
]));
assert_true(is_wp_error($dummy_prod), 'blocks dummy OTP in production environment');

$GLOBALS['__home_url'] = 'http://aapsarha.local';
unset($GLOBALS['__options']['aapsarha_customer_accounts']);
$dummy_local = aapsarha_rest_customer_otp_verify(new WP_REST_Request([], [
    'fullName' => 'Aditi Kulkarni',
    'phone'    => '9876543210',
    'email'    => 'test@aapsarha.local',
    'otp'      => '123456',
]));
assert_true(!empty($dummy_local->data['token']), 'allows local-only dummy credentials on .local');
$GLOBALS['__home_url'] = 'https://aapsarha.com';

// 10. Stock loopholes, split-color over-stock, hidden POS item, coupon expiry/limit & stock reduction
$oos_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'pincode' => '411045'],
    'items' => [['id' => 6304, 'quantity' => 1]],
    'paymentMethod' => 'cod',
]));
assert_true(is_wp_error($oos_err) && $oos_err->code === 'out_of_stock', 'blocks checkout for out-of-stock product');

$over_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 3], ['id' => 6322, 'color' => 'Pink', 'quantity' => 3]],
    'paymentMethod' => 'cod',
]));
assert_true(is_wp_error($over_err) && $over_err->code === 'insufficient_stock', 'blocks split-color over-stock quantity');

$pos_err = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'pincode' => '411045'],
    'items' => [['id' => 9999, 'quantity' => 1]],
    'paymentMethod' => 'cod',
]));
assert_true(is_wp_error($pos_err) && $pos_err->code === 'invalid_product', 'blocks hidden POS product checkout');

$exp_coupon = aapsarha_validate_coupon('EXPIRED10', 499);
assert_true($exp_coupon['valid'] === false, 'rejects expired coupon');

$max_coupon = aapsarha_validate_coupon('MAXEDOUT', 499);
assert_true($max_coupon['valid'] === false, 'rejects usage-limit-reached coupon');

assert_true(count($GLOBALS['__reduced_orders']) >= 1, 'reduces WC stock levels on COD order');

// 11. Product Reviews (auth required, completed-only verified buyer, photoUrl, duplicate guard)
$rev_missing = aapsarha_rest_get_product_reviews(new WP_REST_Request(['slug' => 'unknown-item']));
assert_true(is_wp_error($rev_missing) && $rev_missing->code === 'not_found', 'returns 404 for unknown product reviews');

$rev_empty = aapsarha_rest_get_product_reviews(new WP_REST_Request(['slug' => 'bloom-charm-necklace']));
assert_true($rev_empty->data['totalReviews'] === 0 && $rev_empty->data['averageRating'] === 0, 'returns empty reviews initially');

$rev_unauth = aapsarha_rest_create_product_review(new WP_REST_Request(['slug' => 'bloom-charm-necklace'], [
    'author' => 'Ananya',
    'rating' => 5,
    'comment' => 'Great!'
]));
assert_true(is_wp_error($rev_unauth) && $rev_unauth->code === 'unauthorized', 'blocks unauthenticated product review');

$auth_hdr = ['authorization' => 'Bearer ' . $verify_res->data['token']];

// Order still processing -> rejected
$processing_order = new MockOrder();
$processing_order->id = 9101;
$processing_order->status = 'processing';
$processing_order->mock_items = [new class {
    public function get_product_id() { return 6322; }
}];
$GLOBALS['__mock_wc_orders'] = [$processing_order];
$rev_processing = aapsarha_rest_create_product_review(new WP_REST_Request(['slug' => 'bloom-charm-necklace'], [
    'author' => 'Aditi',
    'rating' => 5,
    'comment' => 'Still in transit!'
], '', $auth_hdr));
assert_true(is_wp_error($rev_processing) && $rev_processing->code === 'not_verified_buyer', 'rejects review while order is still processing');

// Order completed -> allowed
$completed_order = new MockOrder();
$completed_order->id = 9102;
$completed_order->status = 'completed';
$completed_order->mock_items = [new class {
    public function get_product_id() { return 6322; }
}];
$GLOBALS['__mock_wc_orders'] = [$completed_order];

$rev_bad_rating = aapsarha_rest_create_product_review(new WP_REST_Request(['slug' => 'bloom-charm-necklace'], [
    'author' => 'Aditi',
    'rating' => 6,
    'comment' => 'Great!'
], '', $auth_hdr));
assert_true(is_wp_error($rev_bad_rating) && $rev_bad_rating->code === 'invalid_rating', 'rejects out-of-range rating');

$rev_bad_photo = aapsarha_rest_create_product_review(new WP_REST_Request(['slug' => 'bloom-charm-necklace'], [
    'author' => 'Aditi',
    'rating' => 5,
    'comment' => 'Great!',
    'photoUrl' => 'javascript:alert(1)'
], '', $auth_hdr));
assert_true(is_wp_error($rev_bad_photo) && $rev_bad_photo->code === 'invalid_photo_url', 'rejects non-http photoUrl');

$rev_ok = aapsarha_rest_create_product_review(new WP_REST_Request(['slug' => 'bloom-charm-necklace'], [
    'author' => 'Aditi',
    'rating' => 5,
    'comment' => 'Still shiny after daily wear!',
    'photoUrl' => 'https://aapsarha.com/wp-content/uploads/review.jpg'
], '', $auth_hdr));
assert_true($rev_ok->status === 201 && $rev_ok->data['review']['verified'] === true && $rev_ok->data['review']['photoUrl'] === 'https://aapsarha.com/wp-content/uploads/review.jpg' && $rev_ok->data['totalReviews'] === 1 && $rev_ok->data['averageRating'] == 5, 'creates verified product review with photo after completed order');

$rev_list = aapsarha_rest_get_product_reviews(new WP_REST_Request(['slug' => 'bloom-charm-necklace']));
assert_true($rev_list->data['totalReviews'] === 1 && $rev_list->data['reviews'][0]['author'] === 'Aditi', 'fetches saved product reviews');

// 12. Back-in-Stock Waitlist (auth required, uses account email, once per account, stock notification)
$wl_unauth = aapsarha_rest_subscribe_stock_waitlist(new WP_REST_Request(['slug' => 'victorian-bloom-locket'], ['contact' => 'guest@example.com']));
assert_true(is_wp_error($wl_unauth) && $wl_unauth->code === 'unauthorized', 'blocks unauthenticated waitlist subscription');

$wl_email = aapsarha_rest_subscribe_stock_waitlist(new WP_REST_Request(['slug' => 'victorian-bloom-locket'], [], '', $auth_hdr));
$wl_dup = aapsarha_rest_subscribe_stock_waitlist(new WP_REST_Request(['slug' => 'victorian-bloom-locket'], [], '', $auth_hdr));
assert_true($wl_email->data['ok'] === true && $wl_email->data['alreadySubscribed'] === false, 'subscribes account email to waitlist');
assert_true($wl_dup->data['ok'] === true && $wl_dup->data['alreadySubscribed'] === true, 'prevents duplicate waitlist subscription per account');
assert_true(count($GLOBALS['__options']['aapsarha_stock_waitlist']['6304']) === 1, 'stores one waitlist entry per account per product');

$mails_before = count($GLOBALS['__mails']);
aapsarha_notify_stock_waitlist(6304, 'instock');
$wl_mail = end($GLOBALS['__mails']);
assert_true(
    count($GLOBALS['__mails']) === $mails_before + 1
    && empty($GLOBALS['__options']['aapsarha_stock_waitlist']['6304'])
    && in_array('From: Aapsarha <support@aapsarha.com>', (array) $wl_mail[3], true),
    'emails waitlisted subscribers on restock with support@aapsarha.com From header and clears queue'
);

// 13. Checkout Gift Note (sanitized, max 150 chars, saved to meta + order note + response)
$long_note = '<b>Happy Birthday!</b> ' . str_repeat('A', 170);
$gift_order = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer' => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'city' => 'Pune', 'pincode' => '411045'],
    'items' => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
    'giftNote' => $long_note
]));
$saved_order = $GLOBALS['__last_saved_order'];
assert_true($gift_order->status === 201 && strlen($gift_order->data['order']['giftNote']) === 150 && strpos($gift_order->data['order']['giftNote'], '<b>') === false, 'sanitizes and truncates checkout giftNote to 150 chars');
assert_true($saved_order->get_meta('_aapsarha_gift_note') === $gift_order->data['order']['giftNote'] && count($saved_order->notes) === 1, 'saves _aapsarha_gift_note meta and order note');

// 14. Courier Tracking Meta Box Save & REST Order / Customer Orders Response
$tracked_order = new MockOrder();
$tracked_order->id = 9001;
$tracked_order->billing = ['phone' => '9876543210', 'first_name' => 'Aditi', 'last_name' => 'Kulkarni', 'city' => 'Pune', 'postcode' => '411045'];
$GLOBALS['__mock_orders'][9001] = $tracked_order;
$_POST = [
    'aapsarha_order_tracking_nonce' => 'valid-nonce',
    'aapsarha_courier_name'         => 'Delhivery',
    'aapsarha_awb_number'           => 'DLV123456789',
    'aapsarha_tracking_url'         => 'https://www.delhivery.com/track/package/DLV123456789',
];
$saved_tracking = aapsarha_save_order_tracking_meta(9001);
assert_true($saved_tracking === true && $tracked_order->get_meta('_aapsarha_courier_name') === 'Delhivery' && $tracked_order->get_meta('_aapsarha_awb_number') === 'DLV123456789', 'saves courier tracking meta on order');

$_POST['aapsarha_tracking_url'] = 'javascript:alert(1)';
aapsarha_save_order_tracking_meta(9001);
assert_true($tracked_order->get_meta('_aapsarha_tracking_url') === '', 'sanitizes invalid tracking URL with esc_url_raw');

$_POST['aapsarha_tracking_url'] = 'https://www.delhivery.com/track/package/DLV123456789';
aapsarha_save_order_tracking_meta(9001);
$order_res = aapsarha_rest_get_order(new WP_REST_Request(['order_id' => '9001', 'orderKey' => 'wc_order_testkey9001']));
assert_true(
    !is_wp_error($order_res)
    && $order_res->data['order']['tracking']['courierName'] === 'Delhivery'
    && $order_res->data['order']['tracking']['awbNumber'] === 'DLV123456789'
    && $order_res->data['order']['tracking']['trackingUrl'] === 'https://www.delhivery.com/track/package/DLV123456789',
    'returns tracking object in aapsarha_rest_get_order'
);

$GLOBALS['__mock_wc_orders'] = [$tracked_order];
$cust_orders_res = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9876543210'], [], '', $auth_hdr));
assert_true(
    !is_wp_error($cust_orders_res)
    && $cust_orders_res->data['orders'][0]['tracking']['awbNumber'] === 'DLV123456789',
    'returns tracking object in aapsarha_rest_get_customer_orders'
);

// 15. Event Inquiries & Waitlist CSV Export + WP Admin Settings Page (GA4 / Meta Pixel)
$inq_csv = aapsarha_build_inquiries_csv([
    [
        'id'            => 'INQ-1001',
        'organizerName' => '=Riya',
        'contactEmail'  => 'riya@example.com',
        'phone'         => '9876543210',
        'organization'  => 'Acme Corp',
        'venueCity'     => 'Baner, Pune',
        'eventType'     => 'Corporate Flea',
        'preferredDate' => '2026-12-20',
        'message'       => 'Looking for 2-day stall',
        'createdAt'     => '2026-12-10T10:00:00Z',
    ],
]);
assert_true(strpos($inq_csv, '"ID","Organizer Name"') !== false && strpos($inq_csv, '"\'=Riya"') !== false && strpos($inq_csv, '"Baner, Pune"') !== false, 'builds inquiries CSV with formula escaping');

$wl_csv = aapsarha_build_waitlist_csv([
    '6304' => [
        ['contact' => 'aditi@example.com', 'phone' => '9876543210', 'createdAt' => '2026-12-10T10:00:00Z'],
    ],
]);
assert_true(strpos($wl_csv, '"Victorian Bloom Locket","N001","aditi@example.com"') !== false, 'builds waitlist CSV with product title, SKU, and subscriber email');

$_SERVER['REQUEST_METHOD'] = 'POST';
$_POST = [
    'aapsarha_save_settings_submit' => '1',
    'razorpay_key_id'               => 'rzp_test_123',
    'frontend_origin'               => 'https://aapsarha.com',
    'ga4_id'                        => 'G-ABC123XYZ<script>',
    'meta_pixel_id'                 => '987654321012345!',
];
$GLOBALS['__options']['aapsarha_stock_waitlist'] = [
    '6304' => [['contact' => 'aditi@example.com', 'phone' => '9876543210', 'createdAt' => '2026-12-10T10:00:00Z']],
];
ob_start();
aapsarha_render_settings_page();
$settings_html = ob_get_clean();
$_SERVER['REQUEST_METHOD'] = 'GET';
$_POST = [];

$pay_cfg = aapsarha_rest_get_payment_config();
assert_true(
    $pay_cfg->data['analytics']['ga4Id'] === 'G-ABC123XYZscript'
    && $pay_cfg->data['analytics']['metaPixelId'] === '987654321012345',
    'sanitizes GA4 and Meta Pixel IDs and exposes analytics in payment config'
);
assert_true(
    strpos($settings_html, 'Event Inquiries') !== false
    && strpos($settings_html, 'Back-in-Stock Waitlist') !== false
    && strpos($settings_html, 'Victorian Bloom Locket') !== false
    && strpos($settings_html, 'aditi@example.com') !== false,
    'renders Event Inquiries and Back-in-Stock Waitlist tables in Aapsarha Settings'
);

// 16. Block WP REST User Enumeration (/wp/v2/users) when logged out
$sample_endpoints = [
    '/wp/v2/users'               => ['callback' => 'users'],
    '/wp/v2/users/(?P<id>[\d]+)' => ['callback' => 'user_single'],
    '/aapsarha/v1/products'      => ['callback' => 'products'],
];
$GLOBALS['__is_logged_in'] = false;
$filtered_logged_out = $sample_endpoints;
foreach ($GLOBALS['__filters']['rest_endpoints'] ?? [] as $cb) {
    $filtered_logged_out = $cb($filtered_logged_out);
}
assert_true(
    !isset($filtered_logged_out['/wp/v2/users'])
    && !isset($filtered_logged_out['/wp/v2/users/(?P<id>[\d]+)'])
    && isset($filtered_logged_out['/aapsarha/v1/products']),
    'removes /wp/v2/users endpoints when logged out'
);

$GLOBALS['__is_logged_in'] = true;
$filtered_logged_in = $sample_endpoints;
foreach ($GLOBALS['__filters']['rest_endpoints'] ?? [] as $cb) {
    $filtered_logged_in = $cb($filtered_logged_in);
}
assert_true(
    isset($filtered_logged_in['/wp/v2/users'])
    && isset($filtered_logged_in['/wp/v2/users/(?P<id>[\d]+)']),
    'preserves /wp/v2/users endpoints when logged in'
);
$GLOBALS['__is_logged_in'] = false;

// 17. Failed wp_mail in OTP send returns otp_send_failed (500) and clears cooldown transient
$GLOBALS['__wp_mail_return'] = false;
$failed_otp_res = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'fullName' => 'Failed Mail User',
    'phone'    => '9123456780',
    'email'    => 'failtest@example.com',
]));
assert_true(
    is_wp_error($failed_otp_res)
    && $failed_otp_res->code === 'otp_send_failed'
    && ($failed_otp_res->data['status'] ?? 0) === 500,
    'returns otp_send_failed (500) when wp_mail returns false'
);
$GLOBALS['__wp_mail_return'] = true;
$retry_otp_res = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'fullName' => 'Failed Mail User',
    'phone'    => '9123456780',
    'email'    => 'failtest@example.com',
]));
assert_true(
    !is_wp_error($retry_otp_res) && ($retry_otp_res->data['sent'] ?? false) === true,
    'clears OTP cooldown transient after wp_mail failure so immediate retry succeeds'
);

// 18. Branded HTML emails without unnecessary dashes & WooCommerce email filters
$last_otp_mail = end($GLOBALS['__mails']);
assert_true(
    strpos($last_otp_mail[1], 'is your Aapsarha verification code') !== false
    && strpos($last_otp_mail[2], 'Your Aapsarha verification code is') !== false
    && strpos($last_otp_mail[2], 'Tap and hold the code above to select and copy.') !== false
    && strpos($last_otp_mail[2], 'user-select:all') !== false
    && strpos($last_otp_mail[2], '<button') === false
    && strpos($last_otp_mail[2], 'onclick') === false
    && strpos($last_otp_mail[2], 'logo-email.png') !== false
    && strpos($last_otp_mail[2], 'light only') !== false
    && strpos($last_otp_mail[2], '#F8F6F0') !== false
    && strpos($last_otp_mail[2], '#B8925A') !== false
    && strpos($last_otp_mail[2], '#E6DFD3') !== false
    && strpos($last_otp_mail[2], '—') === false
    && strpos($last_otp_mail[2], '–') === false
    && in_array('Content-Type: text/html; charset=UTF-8', $last_otp_mail[3], true),
    'OTP email uses Option B light-only branded HTML template with tap-to-select code and no dashes'
);

$GLOBALS['__options']['aapsarha_stock_waitlist'] = [
    '6322' => [['type' => 'email', 'contact' => 'waitlist@example.com']],
];
$GLOBALS['__mails'] = [];
aapsarha_notify_stock_waitlist(6322, 'instock');
$waitlist_mail = end($GLOBALS['__mails']);
assert_true(
    strpos($waitlist_mail[1], '—') === false
    && strpos($waitlist_mail[2], 'Bloom Charm Necklace') !== false
    && strpos($waitlist_mail[2], '#F8F6F0') !== false
    && in_array('Content-Type: text/html; charset=UTF-8', $waitlist_mail[3], true),
    'Waitlist restock email uses branded HTML template without em-dashes'
);

$GLOBALS['__mails'] = [];
$inq_res = aapsarha_rest_submit_event_inquiry(new WP_REST_Request([], [
    'organizerName' => 'Meera Joshi',
    'phone'         => '9876501234',
    'venueCity'     => 'Kothrud, Pune',
    'contactEmail'  => 'meera@example.com',
]));
$inq_mail = end($GLOBALS['__mails']);
assert_true(
    !is_wp_error($inq_res)
    && strpos($inq_mail[2], 'Meera Joshi') !== false
    && strpos($inq_mail[2], '#F8F6F0') !== false
    && in_array('Content-Type: text/html; charset=UTF-8', $inq_mail[3], true),
    'Event inquiry email uses branded HTML template'
);

$wc_css = '';
foreach ($GLOBALS['__filters']['woocommerce_email_styles'] ?? [] as $cb) {
    $wc_css = $cb($wc_css, null);
}
assert_true(
    strpos($wc_css, '#F8F6F0') !== false && strpos($wc_css, '#B8925A') !== false && strpos($wc_css, 'light only') !== false,
    'WooCommerce email styles filter applies Option B light-only Aapsarha palette'
);
$wc_from = 'Aapsarha API';
foreach ($GLOBALS['__filters']['woocommerce_email_from_name'] ?? [] as $cb) {
    $wc_from = $cb($wc_from);
}
assert_true($wc_from === 'Aapsarha', 'replaces Aapsarha API fallback with Aapsarha in email filters');

// 19. wc-dispatched status registration
foreach ($GLOBALS['__actions']['init'] ?? [] as $cb) {
    $cb();
}
assert_true(
    isset($GLOBALS['__post_statuses']['wc-dispatched'])
    && $GLOBALS['__post_statuses']['wc-dispatched']['label'] === 'Dispatched',
    'registers wc-dispatched post status on init'
);
$wc_statuses = ['wc-pending' => 'Pending payment', 'wc-processing' => 'Processing', 'wc-completed' => 'Completed'];
foreach ($GLOBALS['__filters']['wc_order_statuses'] ?? [] as $cb) {
    $wc_statuses = $cb($wc_statuses);
}
assert_true(
    ($wc_statuses['wc-dispatched'] ?? '') === 'Dispatched',
    'registers wc-dispatched in wc_order_statuses filter'
);

// 20. Pre-dispatch COD pay-online, verify-payment COD->Razorpay, and canPayOnline
$GLOBALS['__options']['aapsarha_razorpay_key_id'] = 'rzp_test_key';
$GLOBALS['__options']['aapsarha_razorpay_key_secret'] = 'rzp_test_secret';

$cod_order = new MockOrder();
$cod_order->id = 9101;
$cod_order->status = 'processing';
$cod_order->payment_method = 'cod';
$cod_order->billing = ['phone' => '9876543210'];
$cod_order->items = [['p' => $GLOBALS['__products'][6322], 'q' => 1]];
$GLOBALS['__mock_orders'][9101] = $cod_order;

$dispatched_order = new MockOrder();
$dispatched_order->id = 9102;
$dispatched_order->status = 'dispatched';
$dispatched_order->payment_method = 'cod';
$dispatched_order->billing = ['phone' => '9876543210'];
$GLOBALS['__mock_orders'][9102] = $dispatched_order;

$awb_order = new MockOrder();
$awb_order->id = 9103;
$awb_order->status = 'processing';
$awb_order->payment_method = 'cod';
$awb_order->billing = ['phone' => '9876543210'];
$awb_order->meta['_aapsarha_awb_number'] = 'DLV12345';
$GLOBALS['__mock_orders'][9103] = $awb_order;

$auth_headers = ['Authorization' => 'Bearer ' . $token];

$unauth_pay = aapsarha_rest_pay_cod_order_online(new WP_REST_Request(['order_id' => '9101'], []));
assert_true(is_wp_error($unauth_pay) && $unauth_pay->code === 'unauthorized', 'pay-online requires customer auth');

$disp_pay = aapsarha_rest_pay_cod_order_online(new WP_REST_Request(['order_id' => '9102'], [], '', $auth_headers));
assert_true(is_wp_error($disp_pay) && ($disp_pay->data['status'] ?? 0) === 400, 'pay-online rejects dispatched order');

$awb_pay = aapsarha_rest_pay_cod_order_online(new WP_REST_Request(['order_id' => '9103'], [], '', $auth_headers));
assert_true(is_wp_error($awb_pay) && ($awb_pay->data['status'] ?? 0) === 400, 'pay-online rejects order with AWB set');

$ok_pay = aapsarha_rest_pay_cod_order_online(new WP_REST_Request(['order_id' => '9101'], [], '', $auth_headers));
assert_true(
    !is_wp_error($ok_pay)
    && ($ok_pay->data['razorpay']['razorpayOrderId'] ?? '') === 'order_rzp_mock_123'
    && ($ok_pay->data['razorpay']['amountPaise'] ?? 0) === 49900
    && ($ok_pay->data['razorpay']['wcOrderId'] ?? 0) === 9101,
    'pay-online creates Razorpay order for pre-dispatch COD order'
);

$GLOBALS['__mock_wc_orders'] = [$cod_order, $dispatched_order, $awb_order];
$cust_orders = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9876543210'], [], '', $auth_headers));
assert_true(
    $cust_orders->data['orders'][0]['canPayOnline'] === true
    && $cust_orders->data['orders'][1]['canPayOnline'] === false
    && $cust_orders->data['orders'][2]['canPayOnline'] === false,
    'get_customer_orders sets canPayOnline accurately'
);

$rzp_sig = hash_hmac('sha256', 'order_rzp_mock_123|pay_mock_999', 'rzp_test_secret');
$verify_cod = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9101,
    'razorpayOrderId'   => 'order_rzp_mock_123',
    'razorpayPaymentId' => 'pay_mock_999',
    'razorpaySignature' => $rzp_sig,
]));
assert_true(
    !is_wp_error($verify_cod)
    && $verify_cod->data['verified'] === true
    && $cod_order->payment_method === 'razorpay'
    && $cod_order->payment_method_title === 'Razorpay (UPI / Cards / NetBanking)'
    && in_array('Customer completed online Razorpay payment for COD order', $cod_order->notes, true),
    'verify_payment converts COD order to Razorpay and adds order note'
);

// 21. Admin gift note visibility in meta box, after billing, and orders column
$gift_order = new MockOrder();
$gift_order->id = 9104;
$gift_order->meta['_aapsarha_gift_note'] = 'Happy Birthday Diya!';

ob_start();
aapsarha_render_order_tracking_meta_box($gift_order);
$meta_box_with_note = ob_get_clean();

ob_start();
aapsarha_render_order_tracking_meta_box(new MockOrder());
$meta_box_empty = ob_get_clean();

ob_start();
aapsarha_render_admin_gift_note_after_billing($gift_order);
$after_billing_html = ob_get_clean();

$cols = aapsarha_add_gift_note_order_column(['order_number' => 'Order']);
ob_start();
aapsarha_render_gift_note_order_column('aapsarha_gift_note', $gift_order);
$col_html = ob_get_clean();

assert_true(
    strpos($meta_box_with_note, 'Happy Birthday Diya!') !== false
    && strpos($meta_box_empty, 'No gift note') !== false
    && strpos($after_billing_html, 'Happy Birthday Diya!') !== false
    && ($cols['aapsarha_gift_note'] ?? '') === 'Gift Note'
    && strpos($col_html, 'Happy Birthday Diya!') !== false,
    'Admin gift note is visible in meta box, after billing address, and orders column'
);

// 22. Separate shipping address on checkout
$GLOBALS['__transients'] = [];
$GLOBALS['__options']['aapsarha_cod_enabled'] = '1';
$GLOBALS['__last_saved_order'] = null;
$mirror_checkout = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer'      => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'city' => 'Pune', 'state' => 'MH', 'pincode' => '411045'],
    'items'         => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
]));
assert_true(
    !is_wp_error($mirror_checkout)
    && $GLOBALS['__last_saved_order']->shipping_addr['address_1'] === 'Baner Road'
    && $GLOBALS['__last_saved_order']->shipping_addr['postcode'] === '411045',
    'mirrors billing address to shipping when shipping is omitted'
);

$sep_checkout = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer'      => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'city' => 'Pune', 'state' => 'MH', 'pincode' => '411045'],
    'shipping'      => ['fullName' => 'Riya Sharma', 'phone' => '9876509876', 'address' => 'Koregaon Park', 'city' => 'Pune', 'state' => 'MH', 'pincode' => '411001'],
    'items'         => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
]));
assert_true(
    !is_wp_error($sep_checkout)
    && $GLOBALS['__last_saved_order']->billing['address_1'] === 'Baner Road'
    && $GLOBALS['__last_saved_order']->shipping_addr['first_name'] === 'Riya'
    && $GLOBALS['__last_saved_order']->shipping_addr['address_1'] === 'Koregaon Park'
    && $GLOBALS['__last_saved_order']->shipping_addr['postcode'] === '411001',
    'sets separate shipping address when provided'
);

// 23. Option B Light-Locked Email UI across ALL 12 templates + unified WC order details
if (!function_exists('admin_url')) {
    function admin_url($path = '') {
        return 'https://api.aapsarha.com/wp-admin/' . ltrim((string) $path, '/');
    }
}
$GLOBALS['__removed_actions'] = [];
$mock_mailer = new stdClass();
aapsarha_wc_override_email_chrome($mock_mailer);
$removed_hooks = array_map(function ($r) { return $r[0] . ':' . (is_array($r[1]) ? $r[1][1] : $r[1]); }, $GLOBALS['__removed_actions']);
assert_true(
    in_array('woocommerce_email_header:email_header', $removed_hooks, true)
    && in_array('woocommerce_email_footer:email_footer', $removed_hooks, true)
    && in_array('woocommerce_email_order_details:order_details', $removed_hooks, true)
    && in_array('woocommerce_email_customer_details:customer_details', $removed_hooks, true),
    'aapsarha_wc_override_email_chrome removes default WC header, footer, order_details, and customer_details'
);

$wc_from_addr = '';
foreach ($GLOBALS['__filters']['woocommerce_email_from_address'] ?? [] as $cb) {
    $wc_from_addr = $cb($wc_from_addr);
}
$wc_cust_headers = [];
foreach ($GLOBALS['__filters']['woocommerce_email_headers'] ?? [] as $cb) {
    $wc_cust_headers = $cb($wc_cust_headers, 'customer_processing_order', null);
}
assert_true(
    $wc_from_addr === 'support@aapsarha.com'
    && in_array('Reply-To: Aapsarha Support <support@aapsarha.com>', (array) $wc_cust_headers, true),
    'unifies WooCommerce from address and Reply-To on support@aapsarha.com'
);

$render_wc_template = function ($email_id, $order, $heading, $intro_html, $sent_to_admin = false) {
    $email_obj = (object) ['id' => $email_id, 'object' => $order];
    ob_start();
    aapsarha_wc_custom_email_header($heading, $email_obj);
    echo $intro_html;
    aapsarha_wc_custom_order_details($order, $sent_to_admin, false, $email_obj);
    aapsarha_wc_custom_email_footer($email_obj);
    return ob_get_clean();
};

$sample_order = new MockOrder();
$sample_order->id = 9201;
$sample_order->status = 'processing';
$sample_order->payment_method = 'razorpay';
$sample_order->payment_method_title = 'Razorpay (UPI / Cards / NetBanking)';
$sample_order->billing = ['first_name' => 'Riya', 'last_name' => 'Sharma', 'address_1' => 'Baner Road', 'city' => 'Pune', 'state' => 'MH', 'postcode' => '411045', 'phone' => '9876543210'];
$sample_order->shipping_addr = ['first_name' => 'Riya', 'last_name' => 'Sharma', 'address_1' => 'Koregaon Park', 'city' => 'Pune', 'state' => 'MH', 'postcode' => '411001', 'phone' => '9876543210'];
$sample_order->items = [['p' => $GLOBALS['__products'][6322], 'q' => 1]];
$sample_order->mock_items = $sample_order->items;
$sample_order->meta['_aapsarha_gift_note'] = 'Happy Birthday!';

$cod_on_hold_order = clone $sample_order;
$cod_on_hold_order->id = 9202;
$cod_on_hold_order->status = 'on-hold';
$cod_on_hold_order->payment_method = 'cod';
$cod_on_hold_order->payment_method_title = 'Cash on Delivery';

$failed_order = clone $sample_order;
$failed_order->id = 9203;
$failed_order->status = 'failed';

$completed_order = clone $sample_order;
$completed_order->id = 9204;
$completed_order->status = 'completed';

$cancelled_order = clone $sample_order;
$cancelled_order->id = 9205;
$cancelled_order->status = 'cancelled';

$refunded_order = clone $sample_order;
$refunded_order->id = 9206;
$refunded_order->status = 'refunded';

// Render all 12 templates locally
$GLOBALS['__mails'] = [];
$GLOBALS['__transients'] = [];
aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'fullName' => 'Riya Sharma',
    'phone'    => '9876543299',
    'email'    => 'riya.otp@example.com',
]));
$t1_otp = end($GLOBALS['__mails']);

$t2_welcome_html = aapsarha_wrap_branded_email(
    'Welcome to Aapsarha, Riya',
    '<p style="margin:0 0 14px;color:#666666;">Hi Riya, your Aapsarha account is now ready.</p>' . aapsarha_email_btn('https://aapsarha.com/shop', 'Explore Collection', 'primary'),
    'Welcome'
);

$t3_processing_html = $render_wc_template('customer_processing_order', $sample_order, 'Thank you for your order, Riya', '<p>Just to let you know — we have received your order #9201 from Aapsarha API.</p>');
$t4_cod_hold_html = $render_wc_template('customer_on_hold_order', $cod_on_hold_order, 'Order on-hold', '<p>Thanks for your order. It’s on-hold until we confirm that payment has been received.</p>');
$t5_failed_html = $render_wc_template('customer_failed_order', $failed_order, 'Payment did not go through, Riya', '<p>Your payment for order #9203 could not be completed.</p>');

$GLOBALS['__mails'] = [];
$disp_mail_order = clone $sample_order;
$disp_mail_order->id = 9207;
$disp_mail_order->status = 'dispatched';
$disp_mail_order->meta['_aapsarha_courier_name'] = 'Delhivery';
$disp_mail_order->meta['_aapsarha_awb_number'] = 'DLV998877';
$disp_mail_order->billing['email'] = 'riya@example.com';
// Add get_billing_email dynamically via anonymous subclass for dispatch test
$disp_proxy = new class($disp_mail_order) extends MockOrder {
    public function __construct($src) {
        foreach (get_object_vars($src) as $k => $v) $this->$k = $v;
    }
    public function get_billing_email() { return 'riya@example.com'; }
};
aapsarha_send_order_dispatched_email(9207, $disp_proxy);
$t6_dispatched = end($GLOBALS['__mails']);

$t7_completed_html = $render_wc_template('customer_completed_order', $completed_order, 'Your order is delivered, Riya', '<p>We hope you love your Aapsarha pieces.</p>');
$t8_cancelled_html = $render_wc_template('customer_cancelled_order', $cancelled_order, 'Order #9205 cancelled', '<p>Your order #9205 has been cancelled.</p>');
$t9_refunded_html = $render_wc_template('customer_refunded_order', $refunded_order, 'Refund processed for #9206', '<p>Your refund will reflect in 5 to 7 business days.</p>');

$GLOBALS['__options']['aapsarha_stock_waitlist'] = ['6322' => [['type' => 'email', 'contact' => 'riya@example.com']]];
$GLOBALS['__mails'] = [];
aapsarha_notify_stock_waitlist(6322, 'instock');
$t10_restock = end($GLOBALS['__mails']);

$t11_new_order_html = $render_wc_template('new_order', $sample_order, 'New Order #9201', '<p>You have received an order from Riya Sharma.</p>', true);

$GLOBALS['__mails'] = [];
aapsarha_rest_submit_event_inquiry(new WP_REST_Request([], [
    'organizerName' => 'Riya Sharma',
    'phone'         => '9876543210',
    'venueCity'     => 'Baner, Pune',
    'contactEmail'  => 'riya@example.com',
]));
$t12_event = end($GLOBALS['__mails']);

$all_12_htmls = [
    '1_otp'        => $t1_otp[2],
    '2_welcome'    => $t2_welcome_html,
    '3_processing' => $t3_processing_html,
    '4_cod_hold'   => $t4_cod_hold_html,
    '5_failed'     => $t5_failed_html,
    '6_dispatched' => $t6_dispatched[2],
    '7_completed'  => $t7_completed_html,
    '8_cancelled'  => $t8_cancelled_html,
    '9_refunded'   => $t9_refunded_html,
    '10_restock'   => $t10_restock[2],
    '11_new_order' => $t11_new_order_html,
    '12_event'     => $t12_event[2],
];

foreach ($all_12_htmls as $tpl_name => $tpl_html) {
    assert_true(
        strpos($tpl_html, '<meta name="color-scheme" content="light only" />') !== false
        && strpos($tpl_html, '<meta name="supported-color-schemes" content="light only" />') !== false
        && strpos($tpl_html, 'color-scheme: light only') !== false
        && strpos($tpl_html, 'fonts.googleapis.com/css2?family=Playfair+Display') !== false
        && strpos($tpl_html, '#F8F6F0') !== false
        && strpos($tpl_html, '#FFFFFF') !== false
        && strpos($tpl_html, '#111111') !== false
        && strpos($tpl_html, '#B8925A') !== false
        && strpos($tpl_html, '#E6DFD3') !== false
        && strpos($tpl_html, 'logo-email.png') !== false
        && strpos($tpl_html, 'support@aapsarha.com') !== false
        && strpos($tpl_html, 'aapsarha.com') !== false
        && strpos($tpl_html, '—') === false
        && strpos($tpl_html, '–') === false
        && stripos($tpl_html, 'Aapsarha API') === false,
        "Template {$tpl_name} passes Option B light-only, fonts, palette, logo, footer, and zero dashes/API name"
    );
}

assert_true(
    strpos($t3_processing_html, '#9201') !== false
    && strpos($t3_processing_html, 'Bloom Charm Necklace') !== false
    && strpos($t3_processing_html, 'Payment Received') !== false
    && strpos($t3_processing_html, 'Total Paid') !== false
    && strpos($t3_processing_html, 'Happy Birthday!') !== false
    && strpos($t3_processing_html, 'Billing Address') !== false
    && strpos($t3_processing_html, 'Shipping Address') !== false
    && strpos($t3_processing_html, 'Koregaon Park') !== false
    && strpos($t3_processing_html, 'View Order') !== false
    && strpos($t3_processing_html, '<th ') === false
    && strpos($t3_processing_html, '32x32') === false,
    'Unified WC order details renders 1:1 preview summary card, gift note, addresses, View Order CTA, and no table header or 32x32 thumbnail'
);
assert_true(
    stripos($t4_cod_hold_html, 'on-hold until we confirm') === false
    && strpos($t4_cod_hold_html, 'Cash on Delivery order') !== false
    && strpos($t4_cod_hold_html, 'Total Due on Delivery') !== false
    && strpos($t4_cod_hold_html, 'Want to switch to prepaid UPI or card before dispatch?') !== false
    && strpos($t4_cod_hold_html, 'Complete Payment Online') !== false
    && strpos($t4_cod_hold_html, 'View Order') !== false,
    'COD on-hold email matches 1:1 preview with Total Due on Delivery, prepaid note, Complete Payment Online + View Order CTAs'
);
assert_true(strpos($t5_failed_html, 'Payment Pending') !== false && strpos($t5_failed_html, 'Amount Due') !== false && strpos($t5_failed_html, 'Retry Payment') !== false && strpos($t5_failed_html, 'View Order') !== false, 'Failed order email matches 1:1 preview');
assert_true(strpos($t6_dispatched[2], 'Delhivery') !== false && strpos($t6_dispatched[2], 'DLV998877') !== false && strpos($t6_dispatched[2], '#9207') !== false && strpos($t6_dispatched[2], 'Track Shipment') !== false, 'Dispatched email includes courier, AWB, order summary card, and Track Shipment CTA');
assert_true(strpos($t7_completed_html, 'Delivered') !== false && strpos($t7_completed_html, 'Write a Review') !== false && strpos($t7_completed_html, 'View Order') !== false, 'Completed email matches 1:1 preview');
assert_true(strpos($t8_cancelled_html, 'Order Cancelled') !== false && strpos($t8_cancelled_html, 'Shop Collection') !== false && strpos($t8_cancelled_html, 'View Order') !== false, 'Cancelled email matches 1:1 preview');
assert_true(strpos($t9_refunded_html, 'Refund Update') !== false && strpos($t9_refunded_html, '5 to 7 business days') !== false && strpos($t9_refunded_html, 'Refunded Total') !== false && strpos($t9_refunded_html, 'View Order') !== false, 'Refunded email matches 1:1 preview');
assert_true(strpos($t10_restock[2], 'Shop Now') !== false, 'Restock email shows Shop Now CTA');
assert_true(strpos($t11_new_order_html, 'Admin Notification') !== false && strpos($t11_new_order_html, 'New order received') !== false && strpos($t11_new_order_html, 'View Order in Admin') !== false && strpos($t11_new_order_html, 'Happy Birthday!') !== false, 'Admin New Order email matches 1:1 preview');
assert_true(strpos($t12_event[2], 'New event invitation') !== false && strpos($t12_event[2], 'Reply to Organizer') !== false, 'Event inquiry email matches 1:1 preview');
assert_true(strpos($t1_otp[2], 'Tap and hold the code above to select and copy.') !== false, 'OTP email matches 1:1 preview copy');

// 22. Phase A Security & Payment Integrity Tests
// 22a. verify_payment rejects empty Razorpay credentials (503)
$saved_key_id = $GLOBALS['__options']['aapsarha_razorpay_key_id'] ?? '';
$saved_key_secret = $GLOBALS['__options']['aapsarha_razorpay_key_secret'] ?? '';
$GLOBALS['__options']['aapsarha_razorpay_key_id'] = '';
$GLOBALS['__options']['aapsarha_razorpay_key_secret'] = '';
$empty_creds_res = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9101,
    'razorpayOrderId'   => 'order_rzp_mock_123',
    'razorpayPaymentId' => 'pay_mock_999',
    'razorpaySignature' => 'sig',
]));
assert_true(is_wp_error($empty_creds_res) && ($empty_creds_res->data['status'] ?? 0) === 503, 'verify_payment rejects empty Razorpay credentials with 503');
$GLOBALS['__options']['aapsarha_razorpay_key_id'] = $saved_key_id;
$GLOBALS['__options']['aapsarha_razorpay_key_secret'] = $saved_key_secret;

// 22b. verify_payment requires non-empty _aapsarha_razorpay_order_id and exact match
$no_rzp_order = new MockOrder();
$no_rzp_order->id = 9301;
$no_rzp_order->payment_method = 'razorpay';
$GLOBALS['__mock_orders'][9301] = $no_rzp_order;
$missing_meta_sig = hash_hmac('sha256', 'order_any|pay_any', $saved_key_secret);
$missing_meta_res = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9301,
    'razorpayOrderId'   => 'order_any',
    'razorpayPaymentId' => 'pay_any',
    'razorpaySignature' => $missing_meta_sig,
]));
assert_true(is_wp_error($missing_meta_res) && $missing_meta_res->code === 'order_mismatch', 'verify_payment rejects order missing _aapsarha_razorpay_order_id');

// 22c. verify_payment idempotent replay & 409 conflict
$replay_res = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9101,
    'razorpayOrderId'   => 'order_rzp_mock_123',
    'razorpayPaymentId' => 'pay_mock_999',
    'razorpaySignature' => hash_hmac('sha256', 'order_rzp_mock_123|pay_mock_999', $saved_key_secret),
]));
assert_true(!is_wp_error($replay_res) && $replay_res->data['paid'] === true, 'verify_payment idempotently returns paid=true for same payment ID');

$conflict_res = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9101,
    'razorpayOrderId'   => 'order_rzp_mock_123',
    'razorpayPaymentId' => 'pay_different_888',
    'razorpaySignature' => hash_hmac('sha256', 'order_rzp_mock_123|pay_different_888', $saved_key_secret),
]));
assert_true(is_wp_error($conflict_res) && ($conflict_res->data['status'] ?? 0) === 409, 'verify_payment rejects different payment ID with 409');

// 22d. verify_payment rejects non-payable COD order (dispatched)
$disp_verify_order = new MockOrder();
$disp_verify_order->id = 9302;
$disp_verify_order->status = 'dispatched';
$disp_verify_order->payment_method = 'cod';
$disp_verify_order->meta['_aapsarha_razorpay_order_id'] = 'order_rzp_disp';
$GLOBALS['__mock_orders'][9302] = $disp_verify_order;
$disp_verify_res = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9302,
    'razorpayOrderId'   => 'order_rzp_disp',
    'razorpayPaymentId' => 'pay_disp_1',
    'razorpaySignature' => hash_hmac('sha256', 'order_rzp_disp|pay_disp_1', $saved_key_secret),
]));
assert_true(is_wp_error($disp_verify_res) && $disp_verify_res->code === 'order_not_payable', 'verify_payment rejects dispatched COD order');

// 22e. verify_payment wp_remote_get checks amount, currency, and order_id (fail closed)
$rzp_check_order = new MockOrder();
$rzp_check_order->id = 9303;
$rzp_check_order->payment_method = 'razorpay';
$rzp_check_order->add_product($GLOBALS['__products'][6322], 1);
$rzp_check_order->meta['_aapsarha_razorpay_order_id'] = 'order_rzp_9303';
$GLOBALS['__mock_orders'][9303] = $rzp_check_order;
$sig_9303 = hash_hmac('sha256', 'order_rzp_9303|pay_9303', $saved_key_secret);

$GLOBALS['__mock_remote_get'] = function () {
    return ['response' => ['code' => 200], 'body' => json_encode(['id' => 'pay_9303', 'order_id' => 'order_rzp_9303', 'amount' => 100, 'currency' => 'INR', 'status' => 'captured'])];
};
$amt_mismatch = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9303,
    'razorpayOrderId'   => 'order_rzp_9303',
    'razorpayPaymentId' => 'pay_9303',
    'razorpaySignature' => $sig_9303,
]));
assert_true(is_wp_error($amt_mismatch) && $amt_mismatch->code === 'amount_mismatch', 'verify_payment fails closed on Razorpay amount mismatch');

$GLOBALS['__mock_remote_get'] = function () {
    return ['response' => ['code' => 200], 'body' => json_encode(['id' => 'pay_9303', 'order_id' => 'order_rzp_9303', 'amount' => 49900, 'currency' => 'USD', 'status' => 'captured'])];
};
$curr_mismatch = aapsarha_rest_verify_payment(new WP_REST_Request([], [
    'wcOrderId'         => 9303,
    'razorpayOrderId'   => 'order_rzp_9303',
    'razorpayPaymentId' => 'pay_9303',
    'razorpaySignature' => $sig_9303,
]));
assert_true(is_wp_error($curr_mismatch) && $curr_mismatch->code === 'currency_mismatch', 'verify_payment fails closed on Razorpay currency mismatch');
$GLOBALS['__mock_remote_get'] = null;

// 22f. pay_cod_order_online rejects 403 when order billing phone is empty
$empty_phone_order = new class extends MockOrder {
    public function get_billing_phone() { return ''; }
};
$empty_phone_order->id = 9304;
$empty_phone_order->payment_method = 'cod';
$GLOBALS['__mock_orders'][9304] = $empty_phone_order;
$empty_phone_res = aapsarha_rest_pay_cod_order_online(new WP_REST_Request(['order_id' => '9304'], [], '', $auth_headers));
assert_true(is_wp_error($empty_phone_res) && ($empty_phone_res->data['status'] ?? 0) === 403 && $empty_phone_res->code === 'forbidden', 'pay-online rejects 403 when order phone is empty');

// 22g. Checkout rejects SPECIAL50 without verified token, accepts with verified token
$unauth_coupon_checkout = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer'      => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'pincode' => '411045'],
    'items'         => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
    'couponCode'    => 'SPECIAL50',
]));
assert_true(is_wp_error($unauth_coupon_checkout) && $unauth_coupon_checkout->code === 'invalid_coupon', 'checkout blocks SPECIAL50 when unauthenticated');

$auth_coupon_checkout = aapsarha_rest_checkout_order(new WP_REST_Request([], [
    'customer'      => ['fullName' => 'Aditi Kulkarni', 'phone' => '9876543210', 'address' => 'Baner Road', 'pincode' => '411045'],
    'items'         => [['id' => 6322, 'quantity' => 1]],
    'paymentMethod' => 'cod',
    'couponCode'    => 'SPECIAL50',
], '', ['Authorization' => 'Bearer ' . $approved_token]));
assert_true(!is_wp_error($auth_coupon_checkout) && $auth_coupon_checkout->status === 201, 'checkout allows SPECIAL50 with verified token');

// 22h. Razorpay webhook converts COD-to-prepaid order and checks amount/currency
$wh_cod_order = new MockOrder();
$wh_cod_order->id = 9305;
$wh_cod_order->payment_method = 'cod';
$wh_cod_order->add_product($GLOBALS['__products'][6322], 1);
$wh_cod_order->meta['_aapsarha_razorpay_order_id'] = 'order_wh_9305';
$GLOBALS['__mock_wc_orders'] = [$wh_cod_order];
$wh_payload = json_encode([
    'event'   => 'payment.captured',
    'payload' => [
        'payment' => [
            'entity' => [
                'id'       => 'pay_wh_9305',
                'order_id' => 'order_wh_9305',
                'amount'   => 49900,
                'currency' => 'INR',
            ],
        ],
    ],
]);
$wh_sig = hash_hmac('sha256', $wh_payload, 'whsec_test');
$wh_res = aapsarha_rest_razorpay_webhook(new WP_REST_Request([], [], $wh_payload, ['x-razorpay-signature' => $wh_sig]));
assert_true(
    !is_wp_error($wh_res)
    && $wh_res->data['ok'] === true
    && $wh_cod_order->payment_method === 'razorpay'
    && $wh_cod_order->payment_method_title === 'UPI/Card/NetBanking - Razorpay'
    && $wh_cod_order->get_meta('_aapsarha_razorpay_payment_id') === 'pay_wh_9305'
    && $wh_cod_order->is_paid() === true,
    'webhook converts COD-to-prepaid order and marks paid'
);

// 22i. OTP per-phone rate limit, expired sentAt check, and token <= time() check
$GLOBALS['__transients'] = [];
for ($i = 0; $i < 5; $i++) {
    aapsarha_check_rate_limit('otp_send_phone_9111111111', 5, 600);
}
$otp_phone_rl = aapsarha_rest_customer_otp_send(new WP_REST_Request([], [
    'phone' => '9111111111',
    'email' => 'rate@example.com',
]));
assert_true(is_wp_error($otp_phone_rl) && $otp_phone_rl->code === 'rate_limited', 'OTP send enforces per-phone rate limit');

$exp_otp_key = 'aapsarha_otp_' . md5('9222222222|exp@example.com');
$GLOBALS['__transients'][$exp_otp_key] = [
    'hash'     => hash_hmac('sha256', '654321|9222222222|exp@example.com', aapsarha_get_auth_secret()),
    'attempts' => 0,
    'sentAt'   => time() - 601,
];
$exp_otp_res = aapsarha_rest_customer_otp_verify(new WP_REST_Request([], [
    'phone' => '9222222222',
    'email' => 'exp@example.com',
    'otp'   => '654321',
]));
assert_true(is_wp_error($exp_otp_res) && $exp_otp_res->code === 'otp_expired', 'OTP verify rejects expired OTP (> 600s)');

$expired_now_token = aapsarha_issue_customer_token('9876543210', 0);
assert_true(aapsarha_verify_customer_token($expired_now_token) === null, 'verify_customer_token rejects token with exp <= time()');

// 22j. Order enumeration returns 403 for unauthenticated non-existent order ID
$enum_order = aapsarha_rest_get_order(new WP_REST_Request(['order_id' => '999999']));
assert_true(is_wp_error($enum_order) && ($enum_order->data['status'] ?? 0) === 403 && $enum_order->code === 'forbidden', 'get_order returns 403 for unauthenticated non-existent order ID');

// 22k. xmlrpc_enabled filter is registered
assert_true(!empty($GLOBALS['__filters']['xmlrpc_enabled']), 'registers xmlrpc_enabled filter');

echo "ALL PHP PLUGIN TESTS PASSED\n";
