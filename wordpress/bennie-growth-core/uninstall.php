<?php
if (!defined('WP_UNINSTALL_PLUGIN')) { exit; }
global $wpdb;

// Clear short-lived form tokens and abuse counters regardless of the owner's
// decision to retain lead records.
$temporary_prefixes = array(
    '_transient_bgc_form_',
    '_transient_timeout_bgc_form_',
    '_transient_bgc_token_',
    '_transient_timeout_bgc_token_',
    '_transient_bgc_submit_',
    '_transient_timeout_bgc_submit_',
    'bgc_form_used_',
);
foreach ($temporary_prefixes as $prefix) {
    $wpdb->query($wpdb->prepare(
        "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s",
        $wpdb->esc_like($prefix) . '%'
    ));
}
wp_clear_scheduled_hook('bennie_growth_core_daily_cleanup');

$settings = get_option('bennie_growth_core_settings', array());
$delete_data = is_array($settings)
    ? (isset($settings['delete_data_on_uninstall']) ? (string) $settings['delete_data_on_uninstall'] : '0')
    : '0';
if ($delete_data !== '1') {
    return;
}

$table = $wpdb->prefix . 'bennie_growth_leads';
$wpdb->query("DROP TABLE IF EXISTS {$table}");
delete_option('bennie_growth_core_settings');
delete_option('bennie_growth_core_db_version');
