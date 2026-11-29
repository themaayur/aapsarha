<?php
/**
 * Plugin Name: Aapsarha Core Headless Bridge
 * Description: Lightweight WooCommerce REST endpoints for the Aapsarha React storefront (catalog, shipping rules, phone-restricted coupons).
 * Version: 1.0.0
 * Author: Aapsarha
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('rest_api_init', function () {
    register_rest_route('aapsarha/v1', '/health', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => function () {
            return rest_ensure_response([
                'ok'      => true,
                'service' => 'aapsarha-wp-core',
                'version' => '1.0.0',
            ]);
        },
    ]);

    register_rest_route('aapsarha/v1', '/products', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'aapsarha_get_products_rest',
    ]);
});

function aapsarha_get_products_rest(WP_REST_Request $request) {
    if (!function_exists('wc_get_products')) {
        return new WP_Error('woocommerce_missing', 'WooCommerce is not active.', ['status' => 500]);
    }

    $args = [
        'status' => 'publish',
        'limit'  => 100,
    ];
    $category = sanitize_text_field((string) $request->get_param('category'));
    if ($category && strtolower($category) !== 'all') {
        $args['category'] = [$category];
    }

    $products = wc_get_products($args);
    $payload = [];

    foreach ($products as $product) {
        $show_on_website = $product->get_meta('_show_on_website');
        if ($show_on_website === 'no') {
            continue;
        }

        $payload[] = [
            'id'           => $product->get_id(),
            'slug'         => $product->get_slug(),
            'title'        => $product->get_name(),
            'sku'          => $product->get_sku(),
            'price'        => (float) $product->get_price(),
            'regularPrice' => (float) $product->get_regular_price(),
            'description'  => wp_strip_all_tags($product->get_description() ?: $product->get_short_description()),
            'stockStatus'  => $product->get_stock_status(),
            'stockQuantity'=> $product->get_stock_quantity(),
        ];
    }

    return rest_ensure_response([
        'total'    => count($payload),
        'products' => $payload,
    ]);
}
