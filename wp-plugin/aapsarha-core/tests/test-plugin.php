<?php
/**
 * Lightweight PHP test harness for aapsarha-core.php (runs with `php tests/test-plugin.php`).
 */

define('ABSPATH', __DIR__ . '/../');
define('OBJECT', 'OBJECT');
define('MINUTE_IN_SECONDS', 60);

$GLOBALS['__routes'] = [];
$GLOBALS['__options'] = [
    'admin_email'           => 'owner@aapsarha.com',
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
    public function get_id() { return in_array($this->code, ['AAPSARHA10', 'SPECIAL50'], true) ? 1 : 0; }
    public function get_minimum_amount() { return 0; }
    public function get_amount() { return $this->code === 'AAPSARHA10' ? 10 : 50; }
    public function get_discount_type() { return $this->code === 'AAPSARHA10' ? 'percent' : 'fixed_cart'; }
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
    public $shipping = 0;
    public $discount = 0;
    public $status = 'pending';
    public $payment_method = '';
    public $billing = [];
    public function add_product($p, $q) { $this->items[] = ['p' => $p, 'q' => $q]; }
    public function set_address($addr, $type) { if ($type === 'billing') $this->billing = $addr; }
    public function add_item($item) { if ($item instanceof WC_Order_Item_Shipping) $this->shipping = (float) $item->total; }
    public function apply_coupon($code) { if ($code === 'SPECIAL50' || $code === 'AAPSARHA10') $this->discount = 50; }
    public function set_payment_method($m) { $this->payment_method = $m; }
    public function set_payment_method_title($t) {}
    public function calculate_totals() {}
    public function update_status($s, $note = '') { $this->status = $s; }
    public function save() {}
    public function get_id() { return $this->id; }
    public function get_order_number() { return (string) $this->id; }
    public function get_status() { return $this->status; }
    public function get_payment_method() { return $this->payment_method; }
    public function get_checkout_payment_url() { return 'https://api.aapsarha.com/checkout/order-pay/9001/'; }
    public function get_total() {
        $sub = 0;
        foreach ($this->items as $it) $sub += $it['p']->get_price() * $it['q'];
        return max(0, $sub - $this->discount) + $this->shipping;
    }
    public function get_items() { return []; }
    public function get_billing_first_name() { return $this->billing['first_name'] ?? 'Aditi'; }
    public function get_billing_last_name() { return $this->billing['last_name'] ?? ''; }
    public function get_billing_city() { return $this->billing['city'] ?? 'Pune'; }
    public function get_billing_postcode() { return $this->billing['postcode'] ?? '411045'; }
    public function get_date_created() { return null; }
}

function add_action($hook, $cb, $prio = 10) { if ($hook === 'rest_api_init' && $prio === 10) $cb(); }
function add_filter() {}
function register_rest_route($ns, $route, $args) { $GLOBALS['__routes'][$ns . $route] = $args['callback']; }
function rest_ensure_response($data) { return new WP_REST_Response($data, 200); }
function is_wp_error($v) { return $v instanceof WP_Error; }
function sanitize_text_field($s) { return trim((string) $s); }
function sanitize_textarea_field($s) { return trim((string) $s); }
function sanitize_email($s) { return trim((string) $s); }
function sanitize_title($s) { return strtolower(trim((string) $s)); }
function wp_strip_all_tags($s) { return strip_tags((string) $s); }
function wp_count_posts() { return (object) ['publish' => 2]; }
function get_option($k, $default = false) { return $GLOBALS['__options'][$k] ?? $default; }
function update_option($k, $v) { $GLOBALS['__options'][$k] = $v; return true; }
function get_transient($k) { return $GLOBALS['__transients'][$k] ?? false; }
function set_transient($k, $v) { $GLOBALS['__transients'][$k] = $v; }
function wp_mail($to, $sub, $body) { $GLOBALS['__mails'][] = [$to, $sub, $body]; }
function wp_get_post_terms() { return ['Necklace']; }
function wp_get_attachment_image_url() { return 'https://api.aapsarha.com/img.png'; }
function get_terms() { return [(object) ['name' => 'Necklace', 'slug' => 'necklace', 'count' => 51]]; }
function get_page_by_path($slug) { return $slug === 'bloom-charm-necklace' ? (object) ['ID' => 6322] : null; }
function wc_get_related_products() { return [6304]; }
function wc_create_order() { return new MockOrder(); }
function wc_get_order($id) { return $id === 9001 ? new MockOrder() : null; }

$GLOBALS['__products'] = [
    6322 => new MockProduct(['id' => 6322, 'slug' => 'bloom-charm-necklace', 'title' => 'Bloom Charm Necklace', 'sku' => 'N003', 'price' => 499, 'regularPrice' => 499, 'description' => 'Floral pendant', 'stockStatus' => 'instock', 'stockQuantity' => 1, 'featured' => true, 'meta' => []]),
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
assert_true($evt_res->status === 201 && count($GLOBALS['__mails']) === 1, 'saves event inquiry and notifies admin');

// 7. Instagram fallback
$ig = aapsarha_rest_get_instagram();
assert_true($ig->data['configured'] === false && empty($ig->data['items']), 'instagram unconfigured fallback');

// 8. Website visibility filter hides ₹0 and _show_on_website=no
assert_true(aapsarha_is_product_visible_on_website(new MockProduct(['id' => 1, 'slug' => 'x', 'title' => 'Free', 'sku' => 'X', 'price' => 0, 'regularPrice' => 0, 'description' => '', 'stockStatus' => 'instock'])) === false, 'hides zero-price products');

// 9. Customer orders validation & Razorpay webhook signature check
if (!function_exists('wc_get_orders')) {
    function wc_get_orders($args = []) { return []; }
}
$bad_phone = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '123']));
assert_true(is_wp_error($bad_phone), 'rejects invalid phone on customer orders');
$ok_orders = aapsarha_rest_get_customer_orders(new WP_REST_Request(['phone' => '9876543210']));
assert_true(is_array($ok_orders->data['orders']), 'returns orders array for valid phone');

$GLOBALS['__options']['aapsarha_razorpay_webhook_secret'] = 'whsec_test';
$bad_wh = aapsarha_rest_razorpay_webhook(new WP_REST_Request([], [], '{"event":"payment.captured"}', ['x-razorpay-signature' => 'invalid']));
assert_true(is_wp_error($bad_wh) && $bad_wh->code === 'invalid_signature', 'rejects invalid razorpay webhook signature');

echo "ALL 13 PHP PLUGIN TESTS PASSED\n";
