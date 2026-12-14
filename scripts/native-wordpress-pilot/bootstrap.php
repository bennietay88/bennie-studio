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
$result=WP_Application_Passwords::create_new_application_password($user->ID,['name'=>'Disposable delivery pilot']);
if (is_wp_error($result)) {fwrite(STDERR,$result->get_error_message());exit(4);}
echo $result[0];
