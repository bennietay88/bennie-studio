<?php
// Disposable CI only. Never copy this bootstrap or the fixture plugin to a customer site.
if (getenv('WP_ENVIRONMENT_TYPE') !== 'local') exit(1);
$_SERVER['HTTP_HOST']='127.0.0.1:8080';
$_SERVER['SERVER_PORT']='8080';
$_SERVER['REQUEST_URI']='/';
define('WP_INSTALLING', true);
require '/var/www/html/wp-load.php';
require_once ABSPATH.'wp-admin/includes/upgrade.php';
require_once ABSPATH.'wp-admin/includes/plugin.php';
add_filter('pre_wp_mail', '__return_true');
ob_start();
if (!is_blog_installed()) wp_install('My WordPress','pilotadmin','pilot@example.invalid',true,'',getenv('PILOT_ADMIN_PASSWORD'));
ob_end_clean();
$user=get_user_by('login','pilotadmin');
if (!$user) exit(2);
wp_set_current_user($user->ID);
update_option('siteurl','http://127.0.0.1:8080');
update_option('home','http://127.0.0.1:8080');
update_option('blog_public',1);
global $wp_rewrite;
$wp_rewrite->set_permalink_structure('/%postname%/');
flush_rewrite_rules(true);
foreach(get_posts(['post_type'=>['page','post'],'numberposts'=>-1,'post_status'=>'any']) as $page) wp_delete_post($page->ID,true);
$result=activate_plugin('sitefoundry-connector.php');
if (is_wp_error($result)) {fwrite(STDERR,$result->get_error_message());exit(3);}
require_once ABSPATH.'wp-admin/includes/file.php';
if (!WP_Filesystem(false, WP_PLUGIN_DIR, true)) {fwrite(STDERR,'WordPress plugin-directory filesystem initialization failed.');exit(5);}
$unpacked=unzip_file('/tmp/bennie-growth-core.zip', WP_PLUGIN_DIR);
if (is_wp_error($unpacked)) {fwrite(STDERR,$unpacked->get_error_message());exit(5);}
$main_file = WP_PLUGIN_DIR . '/bennie-growth-core/bennie-growth-core.php';
clearstatcache(true, $main_file);
if (!file_exists($main_file)) {
    $entries = glob(WP_PLUGIN_DIR . '/bennie-growth-core/*');
    fwrite(STDERR, 'Growth Core main file missing after extraction. Plugin entries: ' . implode(',', array_map('basename', $entries ? $entries : array())));
    exit(6);
}
$header = get_file_data($main_file, array('Name' => 'Plugin Name'), 'plugin');
$plugin_path = plugin_basename($main_file);
$plugin_data = get_plugin_data($main_file, false, false);
if (empty($header['Name']) || empty($plugin_data['Name'])) {
    $first = file_get_contents($main_file, false, null, 0, 320);
    fwrite(STDERR, 'Growth Core direct header read failed. Header=' . wp_json_encode($header) . '; pluginData=' . wp_json_encode($plugin_data) . '; firstBytes=' . bin2hex((string) $first));
    exit(7);
}
wp_cache_delete('plugins', 'plugins');
$indexed_plugins = get_plugins();
if (empty($indexed_plugins[$plugin_path]['Name'])) {
    $entries = array_keys($indexed_plugins);
    fwrite(STDERR, 'Growth Core direct header is valid but get_plugins did not index its path. Path=' . $plugin_path . '; indexed=' . implode(',', $entries));
    exit(8);
}
$validation = validate_plugin($plugin_path);
if (is_wp_error($validation)) {
    fwrite(STDERR, 'Growth Core validate_plugin failed: ' . $validation->get_error_code() . ': ' . $validation->get_error_message() . '; directHeader=' . wp_json_encode($header) . '; path=' . $plugin_path);
    exit(9);
}
$result=activate_plugin($plugin_path);
if (is_wp_error($result)) {fwrite(STDERR,'Growth Core activation failed: '.$result->get_error_code().': '.$result->get_error_message().'; path='.$plugin_path);exit(10);}
$result=WP_Application_Passwords::create_new_application_password($user->ID,['name'=>'Disposable delivery pilot']);
if (is_wp_error($result)) {fwrite(STDERR,$result->get_error_message());exit(4);}
echo $result[0];
