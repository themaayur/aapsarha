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
    public $meta = [];
    public $notes = [];
    public function add_product($p, $q) { $this->items[] = ['p' => $p, 'q' => $q]; }
    public function set_address($addr, $type) { if ($type === 'billing') $this->billing = $addr; }
    public function add_item($item) { if ($item instanceof WC_Order_Item_Shipping) $this->shipping = (float) $item->total; }
    public function apply_coupon($code) { if ($code === 'SPECIAL50' || $code === 'AAPSARHA10') $this->discount = 50; }
    public function set_payment_method($m) { $this->payment_method = $m; }
    public function set_payment_method_title($t) {}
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
$GLOBALS['__is_logged_in'] = false;
function add_action($hook, $cb, $prio = 10) { if ($hook === 'rest_api_init' && $prio === 10) $cb(); }
function remove_action($hook, $cb, $prio = 10) { return true; }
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
function current_user_can($cap) { return true; }
function esc_attr($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
function esc_html($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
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

// 4. Cart summary shipping & phone-restricted coupon
$cart_unauth = aapsarha_rest_cart_summary(new WP_REST_Request([], ['items' => [['id' => 6322, 'quantity' => 1]], 'couponCode' => 'SPECIAL50', 'phone' => '9999999999']));
assert_true($cart_unauth->data['shipping'] === 89 && $cart_unauth->data['couponResult']['valid'] === false, 'blocks SPECIAL50 for unapproved phone');

$cart_auth = aapsarha_rest_cart_summary(new WP_REST_Request([], ['items' => [['id' => 6322, 'quantity' => 1]], 'couponCode' => 'SPECIAL50', 'phone' => '9876543210']));
assert_true($cart_auth->data['discount'] === 50.0 && $cart_auth->data['total'] === 538.0, 'applies SPECIAL50 for approved phone');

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
    && in_array('From: Aapsarha <noreply@aapsarha.com>', (array) $GLOBALS['__mails'][0][3], true),
    'saves event inquiry and notifies events@aapsarha.com with noreply From header'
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
    && in_array('From: Aapsarha <noreply@aapsarha.com>', (array) $evt_reply_mail[3], true)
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
preg_match('/Verification Code:\s*(\d{6})/', $last_mail[1], $m);
$otp_code = $m[1] ?? '';
assert_true(strlen($otp_code) === 6, 'emails 6-digit OTP code');
assert_true(in_array('From: Aapsarha <noreply@aapsarha.com>', (array) $last_mail[3], true), 'sends OTP email with noreply From header');
assert_true(in_array('Reply-To: Aapsarha Support <support@aapsarha.com>', (array) $last_mail[3], true), 'sends OTP email with Reply-To header');
assert_true(in_array('Content-Type: text/plain; charset=UTF-8', (array) $last_mail[3], true), 'sends OTP email with UTF-8 Content-Type header');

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
    && in_array('From: Aapsarha <noreply@aapsarha.com>', (array) $wl_mail[3], true),
    'emails waitlisted subscribers on restock with noreply From header and clears queue'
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

echo "ALL 54 PHP PLUGIN TESTS PASSED\n";
