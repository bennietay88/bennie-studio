<?php
// Disposable test-only custom theme. Never deploy this as client work.
function sitefoundry_seed_pages() {
  $existing=get_page_by_path('bennie-pilot-home');
  $id=$existing ? $existing->ID : wp_insert_post(['post_type'=>'page','post_status'=>'publish','post_title'=>'Bennie Studio pilot home','post_name'=>'bennie-pilot-home','post_content'=>'<p>Native custom deployment fixture.</p>'],true);
  if (is_wp_error($id) || !$id) return;
  update_option('show_on_front','page');
  update_option('page_on_front',(int)$id);
}
