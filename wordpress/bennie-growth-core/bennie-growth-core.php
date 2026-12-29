<?php
/**
 * Plugin Name: Bennie Growth Core
 * Description: Independent, customer-owned lead capture and enquiry inbox for Bennie WordPress websites.
 * Version: 1.0.1
 * Requires at least: 6.6
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 * Text Domain: bennie-growth-core
 */
if (!defined('ABSPATH')) { exit; }

final class Bennie_Growth_Core {
    const VERSION = '1.0.1';
    const OPTION_KEY = 'bennie_growth_core_settings';
    const DB_VERSION_KEY = 'bennie_growth_core_db_version';
    const CRON_HOOK = 'bennie_growth_core_daily_cleanup';
    const REST_NAMESPACE = 'bennie-growth/v1';
    const TOKEN_TTL = 600;
    const MAX_MESSAGE_LENGTH = 5000;
    private static $instance = null;
    private $assets_enqueued = false;

    public static function instance() {
        if (self::$instance === null) { self::$instance = new self(); }
        return self::$instance;
    }

    private function __construct() {
        add_action('init', array($this, 'register_shortcodes'));
        add_action('plugins_loaded', array($this, 'maybe_upgrade_schema'));
        add_action('wp_enqueue_scripts', array($this, 'enqueue_assets_for_content'));
        add_action('rest_api_init', array($this, 'register_rest_routes'));
        add_action('admin_menu', array($this, 'register_admin_menu'));
        add_action('admin_init', array($this, 'register_settings'));
        add_action(self::CRON_HOOK, array($this, 'purge_expired_leads'));
        add_action('admin_post_bennie_growth_update_lead', array($this, 'handle_lead_action'));
        add_action('admin_post_bennie_growth_export_leads', array($this, 'handle_export'));
        add_filter('wp_privacy_personal_data_exporters', array($this, 'register_privacy_exporter'));
        add_filter('wp_privacy_personal_data_erasers', array($this, 'register_privacy_eraser'));
        add_action('admin_notices', array($this, 'admin_notice'));
    }

    public static function activate() {
        self::instance()->create_table();
        if (!wp_next_scheduled(self::CRON_HOOK)) {
            wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', self::CRON_HOOK);
        }
        if (function_exists('wp_add_privacy_policy_content')) {
            wp_add_privacy_policy_content(
                'Bennie Growth Core',
                '<p>Enquiry details submitted through this website are stored by the site owner to respond to enquiries. Records are automatically deleted according to the retention period configured by the site owner. Hashed network identifiers are used for basic abuse prevention; raw IP addresses are not stored by this plugin.</p>'
            );
        }
    }

    public static function deactivate() {
        wp_clear_scheduled_hook(self::CRON_HOOK);
        // Leads and settings are intentionally preserved when the plugin is deactivated.
    }

    private function table_name() {
        global $wpdb;
        return $wpdb->prefix . 'bennie_growth_leads';
    }

    private function create_table() {
        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $table = $this->table_name();
        $charset = $wpdb->get_charset_collate();
        $sql = "CREATE TABLE {$table} (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            form_id varchar(80) NOT NULL DEFAULT 'contact',
            name varchar(120) NOT NULL,
            email varchar(190) NOT NULL,
            phone varchar(40) NOT NULL DEFAULT '',
            message text NOT NULL,
            consent tinyint(1) NOT NULL DEFAULT 0,
            consent_text text NULL,
            consented_at datetime NULL,
            source_url text NULL,
            ip_hash char(64) NOT NULL DEFAULT '',
            status varchar(20) NOT NULL DEFAULT 'new',
            notification_status varchar(20) NOT NULL DEFAULT 'pending',
            created_at datetime NOT NULL,
            retained_until datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY email (email),
            KEY status_created (status, created_at),
            KEY retained_until (retained_until)
        ) {$charset};";
        dbDelta($sql);
        update_option(self::DB_VERSION_KEY, self::VERSION, false);
    }

    public function maybe_upgrade_schema() {
        if (get_option(self::DB_VERSION_KEY) !== self::VERSION) {
            $this->create_table();
        }
    }

    private function settings() {
        $defaults = array(
            'recipient' => get_option('admin_email'),
            'retention_days' => 180,
            'privacy_text' => __('I agree that this business may use my details to respond to this enquiry.', 'bennie-growth-core'),
            'delete_data_on_uninstall' => '0',
        );
        $saved = get_option(self::OPTION_KEY, array());
        return wp_parse_args(is_array($saved) ? $saved : array(), $defaults);
    }

    private function retention_days() {
        $settings = $this->settings();
        return max(30, min(730, absint($settings['retention_days'])));
    }

    public function register_shortcodes() {
        add_shortcode('bennie_growth_form', array($this, 'render_form'));
    }

    public function render_form($attributes) {
        $attributes = shortcode_atts(
            array(
                'form_id' => 'contact',
                'submit_label' => __('Send enquiry', 'bennie-growth-core'),
                'privacy_text' => '',
                'class' => '',
            ),
            $attributes,
            'bennie_growth_form'
        );
        $form_id = sanitize_key($attributes['form_id']);
        if (!$form_id || strlen($form_id) > 80) { $form_id = 'contact'; }
        $classes = sanitize_html_class($attributes['class']);
        $privacy = $attributes['privacy_text'] !== ''
            ? substr(sanitize_text_field($attributes['privacy_text']), 0, 1000)
            : $this->settings()['privacy_text'];
        $this->enqueue_assets();
        $form_uid = wp_unique_id('bennie-growth-form-');
        ob_start();
        ?>
        <div class="bennie-growth-wrap">
            <form id="<?php echo esc_attr($form_uid); ?>" class="bennie-growth-form <?php echo esc_attr($classes); ?>" data-bgc-form data-form-id="<?php echo esc_attr($form_id); ?>" novalidate>
                <div class="bgc-field">
                    <label for="<?php echo esc_attr($form_uid); ?>-name"><?php esc_html_e('Your name', 'bennie-growth-core'); ?> <span aria-hidden="true">*</span></label>
                    <input id="<?php echo esc_attr($form_uid); ?>-name" name="name" type="text" maxlength="120" autocomplete="name" required>
                </div>
                <div class="bgc-field">
                    <label for="<?php echo esc_attr($form_uid); ?>-email"><?php esc_html_e('Email address', 'bennie-growth-core'); ?> <span aria-hidden="true">*</span></label>
                    <input id="<?php echo esc_attr($form_uid); ?>-email" name="email" type="email" maxlength="190" autocomplete="email" required>
                </div>
                <div class="bgc-field">
                    <label for="<?php echo esc_attr($form_uid); ?>-phone"><?php esc_html_e('Phone number', 'bennie-growth-core'); ?></label>
                    <input id="<?php echo esc_attr($form_uid); ?>-phone" name="phone" type="tel" maxlength="40" autocomplete="tel">
                </div>
                <div class="bgc-field">
                    <label for="<?php echo esc_attr($form_uid); ?>-message"><?php esc_html_e('How can we help?', 'bennie-growth-core'); ?> <span aria-hidden="true">*</span></label>
                    <textarea id="<?php echo esc_attr($form_uid); ?>-message" name="message" rows="5" maxlength="<?php echo esc_attr(self::MAX_MESSAGE_LENGTH); ?>" required></textarea>
                </div>
                <div class="bgc-consent">
                    <label><input type="checkbox" name="consent" value="1" required><span><?php echo esc_html($privacy); ?> <span aria-hidden="true">*</span></span></label>
                    <input type="hidden" name="consent_text" value="<?php echo esc_attr($privacy); ?>">
                </div>
                <div class="bgc-honeypot" aria-hidden="true">
                    <label for="<?php echo esc_attr($form_uid); ?>-website"><?php esc_html_e('Leave this field empty', 'bennie-growth-core'); ?></label>
                    <input id="<?php echo esc_attr($form_uid); ?>-website" name="website" type="text" tabindex="-1" autocomplete="off">
                </div>
                <input type="hidden" name="bgc_token" value="">
                <button type="submit" class="bgc-submit"><?php echo esc_html($attributes['submit_label']); ?></button>
                <p class="bgc-status" data-bgc-status role="status" aria-live="polite"></p>
            </form>
        </div>
        <?php
        return ob_get_clean();
    }

    public function enqueue_assets_for_content() {
        if (!is_singular()) { return; }
        $post = get_post();
        if ($post && has_shortcode((string) $post->post_content, 'bennie_growth_form')) {
            // Enqueue before wp_head so the form stylesheet is actually printed.
            $this->enqueue_assets();
        }
    }

    private function enqueue_assets() {
        if ($this->assets_enqueued) { return; }
        $this->assets_enqueued = true;
        $base = plugin_dir_url(__FILE__);
        wp_enqueue_style('bennie-growth-core', $base . 'assets/form.css', array(), self::VERSION);
        wp_enqueue_script('bennie-growth-core', $base . 'assets/form.js', array(), self::VERSION, true);
        wp_localize_script('bennie-growth-core', 'BennieGrowthCore', array(
            'restUrl' => esc_url_raw(rest_url(self::REST_NAMESPACE . '/')),
            'restNonce' => is_user_logged_in() ? wp_create_nonce('wp_rest') : '',
            'loggedIn' => is_user_logged_in(),
            'messages' => array(
                'loading' => __('Sending your enquiry…', 'bennie-growth-core'),
                'success' => __('Thank you. Your enquiry has been received.', 'bennie-growth-core'),
                'error' => __('We could not send your enquiry. Please try again or contact us directly.', 'bennie-growth-core'),
            ),
        ));
    }

    public function register_rest_routes() {
        register_rest_route(self::REST_NAMESPACE, '/form-token', array(
            'methods' => WP_REST_Server::READABLE,
            'callback' => array($this, 'issue_form_token'),
            'permission_callback' => array($this, 'public_same_origin_permission'),
            'args' => array(
                'form_id' => array(
                    'default' => 'contact',
                    'sanitize_callback' => 'sanitize_key',
                    'validate_callback' => function($value) { return is_string($value) && strlen($value) <= 80; },
                ),
            ),
        ));
        register_rest_route(self::REST_NAMESPACE, '/forms', array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => array($this, 'receive_enquiry'),
            'permission_callback' => array($this, 'public_same_origin_permission'),
        ));
    }

    public function public_same_origin_permission($request) {
        // Logged-in front-end sessions must carry the normal WordPress REST nonce.
        // Anonymous public visitors rely on the same-origin check plus a one-time
        // server-issued token; this avoids stale nonces breaking cached public pages.
        if (is_user_logged_in()) {
            $nonce = $request->get_header('X-WP-Nonce');
            if (!$nonce || !wp_verify_nonce($nonce, 'wp_rest')) {
                return new WP_Error('bgc_invalid_nonce', __('The form session expired. Refresh the page and try again.', 'bennie-growth-core'), array('status' => 403));
            }
        }
        $origin = $request->get_header('origin');
        $referer = $request->get_header('referer');
        $source = $origin ? $origin : $referer;
        if (!$source) {
            return new WP_Error('bgc_origin_required', __('A same-site form request is required.', 'bennie-growth-core'), array('status' => 403));
        }
        $source_parts = wp_parse_url($source);
        $home_parts = wp_parse_url(home_url('/'));
        if (
            !is_array($source_parts) || !is_array($home_parts) ||
            empty($source_parts['host']) || empty($home_parts['host']) ||
            strtolower($source_parts['host']) !== strtolower($home_parts['host']) ||
            strtolower(isset($source_parts['scheme']) ? $source_parts['scheme'] : '') !== strtolower(isset($home_parts['scheme']) ? $home_parts['scheme'] : '') ||
            (isset($source_parts['port']) ? (int) $source_parts['port'] : 0) !== (isset($home_parts['port']) ? (int) $home_parts['port'] : 0)
        ) {
            return new WP_Error('bgc_origin_mismatch', __('The form request origin is not permitted.', 'bennie-growth-core'), array('status' => 403));
        }
        return true;
    }

    private function request_ip_hash() {
        $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
        return hash_hmac('sha256', $ip ? $ip : 'unknown-client', wp_salt('auth'));
    }

    private function transient_rate_check($key, $limit, $window) {
        $count = absint(get_transient($key));
        if ($count >= $limit) { return false; }
        set_transient($key, $count + 1, $window);
        return true;
    }

    public function issue_form_token($request) {
        $form_id = sanitize_key($request->get_param('form_id') ? $request->get_param('form_id') : 'contact');
        if (!$form_id || strlen($form_id) > 80) {
            return new WP_Error('bgc_invalid_form', __('This form is not available.', 'bennie-growth-core'), array('status' => 400));
        }
        $ip_hash = $this->request_ip_hash();
        if (!$this->transient_rate_check('bgc_token_' . substr($ip_hash, 0, 32), 30, 15 * MINUTE_IN_SECONDS)) {
            return new WP_Error('bgc_rate_limited', __('Please wait before requesting another form session.', 'bennie-growth-core'), array('status' => 429));
        }
        try {
            $token = bin2hex(random_bytes(32));
        } catch (Throwable $exception) {
            return new WP_Error('bgc_token_failed', __('The form is temporarily unavailable.', 'bennie-growth-core'), array('status' => 503));
        }
        set_transient('bgc_form_' . hash('sha256', $token), array(
            'form_id' => $form_id,
            'ip_hash' => $ip_hash,
            'issued_at' => time(),
        ), self::TOKEN_TTL);
        return rest_ensure_response(array('token' => $token));
    }

    public function receive_enquiry($request) {
        $input = $request->get_json_params();
        if (!is_array($input)) {
            return new WP_Error('bgc_invalid_payload', __('Please check the form and try again.', 'bennie-growth-core'), array('status' => 400));
        }
        $token = isset($input['token']) ? strtolower(sanitize_text_field($input['token'])) : '';
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            return new WP_Error('bgc_invalid_session', __('The form session expired. Refresh the page and try again.', 'bennie-growth-core'), array('status' => 403));
        }
        $token_key = 'bgc_form_' . hash('sha256', $token);
        $token_data = get_transient($token_key);
        if (
            !is_array($token_data) || empty($token_data['issued_at']) ||
            time() - (int) $token_data['issued_at'] < 2 ||
            !hash_equals((string) $token_data['ip_hash'], $this->request_ip_hash())
        ) {
            return new WP_Error('bgc_invalid_session', __('The form session expired. Refresh the page and try again.', 'bennie-growth-core'), array('status' => 403));
        }
        $form_id = isset($input['form_id']) ? sanitize_key($input['form_id']) : '';
        if (!$form_id || !hash_equals((string) $token_data['form_id'], $form_id)) {
            return new WP_Error('bgc_invalid_form', __('This form is not available.', 'bennie-growth-core'), array('status' => 400));
        }

        // add_option() uses the unique option_name index as an atomic claim.
        // A concurrent replay cannot consume the same token twice.
        $used_key = 'bgc_form_used_' . hash('sha256', $token);
        if (!add_option($used_key, time(), '', false)) {
            return new WP_Error('bgc_invalid_session', __('This form session has already been used. Refresh the page and try again.', 'bennie-growth-core'), array('status' => 403));
        }
        delete_transient($token_key);
        if (!empty($input['website'])) {
            return rest_ensure_response(array('success' => true));
        }
        $ip_hash = $this->request_ip_hash();
        if (!$this->transient_rate_check('bgc_submit_' . substr($ip_hash, 0, 32), 8, 15 * MINUTE_IN_SECONDS)) {
            return new WP_Error('bgc_rate_limited', __('Please wait before sending another enquiry.', 'bennie-growth-core'), array('status' => 429));
        }
        $name = isset($input['name']) ? sanitize_text_field($input['name']) : '';
        $email = isset($input['email']) ? sanitize_email($input['email']) : '';
        $phone = isset($input['phone']) ? sanitize_text_field($input['phone']) : '';
        $message = isset($input['message']) ? sanitize_textarea_field($input['message']) : '';
        $consent = !empty($input['consent']);
        $consent_text = isset($input['consent_text']) ? sanitize_text_field($input['consent_text']) : '';
        if (!$name || strlen($name) > 120 || !$email || !is_email($email) || strlen($email) > 190 ||
            strlen($phone) > 40 || !$message || strlen($message) > self::MAX_MESSAGE_LENGTH ||
            !$consent || !$consent_text || strlen($consent_text) > 1000) {
            return new WP_Error('bgc_validation_failed', __('Please complete the required fields and consent checkbox.', 'bennie-growth-core'), array('status' => 400));
        }
        $source_url = isset($input['source_url']) ? esc_url_raw($input['source_url']) : '';
        if ($source_url) {
            $source_parts = wp_parse_url($source_url);
            $home_parts = wp_parse_url(home_url('/'));
            if (
                !wp_http_validate_url($source_url) ||
                !is_array($source_parts) || !is_array($home_parts) ||
                empty($source_parts['host']) || empty($home_parts['host']) ||
                strtolower($source_parts['host']) !== strtolower($home_parts['host']) ||
                strtolower(isset($source_parts['scheme']) ? $source_parts['scheme'] : '') !== strtolower(isset($home_parts['scheme']) ? $home_parts['scheme'] : '') ||
                (isset($source_parts['port']) ? (int) $source_parts['port'] : 0) !== (isset($home_parts['port']) ? (int) $home_parts['port'] : 0)
            ) {
                $source_url = '';
            }
        }

        global $wpdb;
        $now = current_time('mysql', true);
        $retained_until = gmdate('Y-m-d H:i:s', time() + ($this->retention_days() * DAY_IN_SECONDS));
        $inserted = $wpdb->insert($this->table_name(), array(
            'form_id' => $form_id,
            'name' => $name,
            'email' => $email,
            'phone' => $phone,
            'message' => $message,
            'consent' => 1,
            'consent_text' => $consent_text,
            'consented_at' => $now,
            'source_url' => $source_url,
            'ip_hash' => $ip_hash,
            'status' => 'new',
            'notification_status' => 'pending',
            'created_at' => $now,
            'retained_until' => $retained_until,
        ), array('%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s'));
        if (!$inserted) {
            return new WP_Error('bgc_storage_failed', __('We could not save your enquiry. Please try again later.', 'bennie-growth-core'), array('status' => 503));
        }
        $lead_id = (int) $wpdb->insert_id;
        $notification_sent = $this->send_notification($lead_id, $name, $email, $phone, $message, $source_url);
        $wpdb->update($this->table_name(), array(
            'notification_status' => $notification_sent ? 'sent' : 'failed',
        ), array('id' => $lead_id), array('%s'), array('%d'));
        return rest_ensure_response(array('success' => true));
    }

    private function send_notification($lead_id, $name, $email, $phone, $message, $source_url) {
        $recipient = sanitize_email($this->settings()['recipient']);
        if (!$recipient || !is_email($recipient)) { return false; }
        $subject = sprintf(__('New website enquiry — %s', 'bennie-growth-core'), sanitize_text_field(wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES)));
        $body = array(
            __('A new enquiry was received through your website.', 'bennie-growth-core'),
            '',
            sprintf(__('Lead reference: #%d', 'bennie-growth-core'), $lead_id),
            sprintf(__('Name: %s', 'bennie-growth-core'), $name),
            sprintf(__('Email: %s', 'bennie-growth-core'), $email),
            sprintf(__('Phone: %s', 'bennie-growth-core'), $phone ? $phone : __('Not provided', 'bennie-growth-core')),
            '',
            __('Message:', 'bennie-growth-core'),
            $message,
            '',
            sprintf(__('Source page: %s', 'bennie-growth-core'), $source_url ? $source_url : __('Not recorded', 'bennie-growth-core')),
            '',
            __('Respond through your normal business email workflow. This notification is not a reply to the customer.', 'bennie-growth-core'),
        );
        return wp_mail($recipient, $subject, implode("\n", $body));
    }

    public function register_admin_menu() {
        add_menu_page(__('Bennie Leads', 'bennie-growth-core'), __('Bennie Leads', 'bennie-growth-core'),
            'manage_options', 'bennie-growth-core', array($this, 'render_admin_page'), 'dashicons-email-alt2', 26);
    }

    public function register_settings() {
        register_setting('bennie_growth_core', self::OPTION_KEY, array('sanitize_callback' => array($this, 'sanitize_settings')));
    }

    public function sanitize_settings($input) {
        $input = is_array($input) ? $input : array();
        $recipient = isset($input['recipient']) ? sanitize_email($input['recipient']) : get_option('admin_email');
        if (!$recipient || !is_email($recipient)) {
            add_settings_error(self::OPTION_KEY, 'bgc_recipient', __('Enter a valid notification email address.', 'bennie-growth-core'));
            $recipient = $this->settings()['recipient'];
        }
        $retention = isset($input['retention_days']) ? absint($input['retention_days']) : 180;
        $privacy = isset($input['privacy_text']) ? substr(sanitize_text_field($input['privacy_text']), 0, 1000) : '';
        return array(
            'recipient' => $recipient,
            'retention_days' => max(30, min(730, $retention)),
            'privacy_text' => $privacy ? $privacy : $this->settings()['privacy_text'],
            'delete_data_on_uninstall' => !empty($input['delete_data_on_uninstall']) ? '1' : '0',
        );
    }

    public function render_admin_page() {
        if (!current_user_can('manage_options')) { return; }
        global $wpdb;
        $table = $this->table_name();
        $leads = $wpdb->get_results("SELECT id, name, email, phone, message, consent_text, consented_at, source_url, status, notification_status, created_at FROM {$table} ORDER BY created_at DESC LIMIT 50", ARRAY_A);
        $settings = $this->settings();
        $export_url = wp_nonce_url(admin_url('admin-post.php?action=bennie_growth_export_leads'), 'bennie_growth_export_leads');
        ?>
        <div class="wrap">
            <h1><?php esc_html_e('Bennie Leads', 'bennie-growth-core'); ?></h1>
            <p><?php esc_html_e('Enquiries captured by the independent Bennie Growth Core plugin. Access is limited to WordPress administrators.', 'bennie-growth-core'); ?></p>
            <?php settings_errors(self::OPTION_KEY); ?>
            <h2><?php esc_html_e('Lead notifications and retention', 'bennie-growth-core'); ?></h2>
            <form method="post" action="options.php">
                <?php settings_fields('bennie_growth_core'); ?>
                <table class="form-table" role="presentation">
                    <tr><th scope="row"><label for="bgc-recipient"><?php esc_html_e('Notification email', 'bennie-growth-core'); ?></label></th>
                        <td><input id="bgc-recipient" class="regular-text" type="email" name="<?php echo esc_attr(self::OPTION_KEY); ?>[recipient]" value="<?php echo esc_attr($settings['recipient']); ?>" required></td></tr>
                    <tr><th scope="row"><label for="bgc-retention"><?php esc_html_e('Lead retention (days)', 'bennie-growth-core'); ?></label></th>
                        <td><input id="bgc-retention" type="number" name="<?php echo esc_attr(self::OPTION_KEY); ?>[retention_days]" min="30" max="730" step="1" value="<?php echo esc_attr($settings['retention_days']); ?>"><p class="description"><?php esc_html_e('Leads are automatically deleted after this period. Choose the shortest period that meets your business needs.', 'bennie-growth-core'); ?></p></td></tr>
                    <tr><th scope="row"><label for="bgc-privacy"><?php esc_html_e('Consent statement', 'bennie-growth-core'); ?></label></th>
                        <td><textarea id="bgc-privacy" class="large-text" rows="3" name="<?php echo esc_attr(self::OPTION_KEY); ?>[privacy_text]"><?php echo esc_textarea($settings['privacy_text']); ?></textarea><p class="description"><?php esc_html_e('Adapt this wording to your privacy notice and legal obligations. The exact statement accepted by each enquiry is retained with its timestamp.', 'bennie-growth-core'); ?></p></td></tr>
                    <tr><th scope="row"><?php esc_html_e('Uninstall data handling', 'bennie-growth-core'); ?></th>
                        <td><label><input type="checkbox" name="<?php echo esc_attr(self::OPTION_KEY); ?>[delete_data_on_uninstall]" value="1" <?php checked($settings['delete_data_on_uninstall'], '1'); ?>> <?php esc_html_e('Delete all Bennie Growth Core enquiries and settings when the plugin is deleted.', 'bennie-growth-core'); ?></label><p class="description"><?php esc_html_e('Off by default. Deactivation never deletes enquiry data.', 'bennie-growth-core'); ?></p></td></tr>
                </table>
                <?php submit_button(__('Save settings', 'bennie-growth-core')); ?>
            </form>
            <hr>
            <div class="bgc-lead-heading">
                <h2><?php esc_html_e('Recent enquiries', 'bennie-growth-core'); ?></h2>
                <a class="button button-secondary" href="<?php echo esc_url($export_url); ?>"><?php esc_html_e('Export CSV', 'bennie-growth-core'); ?></a>
            </div>
            <?php if (!$leads) : ?>
                <p><?php esc_html_e('No enquiries have been received yet.', 'bennie-growth-core'); ?></p>
            <?php else : ?>
                <table class="widefat striped">
                    <thead><tr><th><?php esc_html_e('Received', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Contact', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Message', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Consent evidence', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Status', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Notification', 'bennie-growth-core'); ?></th><th><?php esc_html_e('Actions', 'bennie-growth-core'); ?></th></tr></thead>
                    <tbody>
                    <?php foreach ($leads as $lead) : ?>
                        <tr>
                            <td><?php echo esc_html(get_date_from_gmt($lead['created_at'], get_option('date_format') . ' ' . get_option('time_format'))); ?></td>
                            <td><strong><?php echo esc_html($lead['name']); ?></strong><br><a href="<?php echo esc_url('mailto:' . $lead['email']); ?>"><?php echo esc_html($lead['email']); ?></a><?php if ($lead['phone']) : ?><br><?php echo esc_html($lead['phone']); ?><?php endif; ?></td>
                            <td><div class="bgc-message"><?php echo esc_html($lead['message']); ?></div><?php if ($lead['source_url']) : ?><a href="<?php echo esc_url($lead['source_url']); ?>" rel="noreferrer noopener" target="_blank"><?php esc_html_e('Source page', 'bennie-growth-core'); ?></a><?php endif; ?></td>
                            <td><details><summary><?php esc_html_e('View consent', 'bennie-growth-core'); ?></summary><?php if (!empty($lead['consent_text'])) : ?><div class="bgc-message"><?php echo esc_html($lead['consent_text']); ?></div><?php else : ?><p><?php esc_html_e('Consent evidence was not recorded for this older enquiry.', 'bennie-growth-core'); ?></p><?php endif; ?><?php if (!empty($lead['consented_at'])) : ?><small><?php echo esc_html(get_date_from_gmt($lead['consented_at'], get_option('date_format') . ' ' . get_option('time_format'))); ?></small><?php endif; ?></details></td>
                            <td><?php echo esc_html(ucfirst($lead['status'])); ?></td><td><?php echo esc_html(ucfirst($lead['notification_status'])); ?></td>
                            <td><form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                                <?php wp_nonce_field('bennie_growth_update_' . (int) $lead['id']); ?>
                                <input type="hidden" name="action" value="bennie_growth_update_lead"><input type="hidden" name="lead_id" value="<?php echo esc_attr($lead['id']); ?>">
                                <select name="lead_status" aria-label="<?php esc_attr_e('Lead status', 'bennie-growth-core'); ?>">
                                    <?php foreach (array('new', 'contacted', 'qualified', 'closed') as $status) : ?><option value="<?php echo esc_attr($status); ?>" <?php selected($lead['status'], $status); ?>><?php echo esc_html(ucfirst($status)); ?></option><?php endforeach; ?>
                                </select>
                                <button class="button button-small" type="submit"><?php esc_html_e('Update', 'bennie-growth-core'); ?></button>
                            </form></td>
                        </tr>
                    <?php endforeach; ?>
                    </tbody>
                </table>
                <p class="description"><?php esc_html_e('Showing the latest 50 enquiries. Export CSV for a working copy.', 'bennie-growth-core'); ?></p>
            <?php endif; ?>
        </div>
        <?php
    }

    public function handle_lead_action() {
        if (!current_user_can('manage_options')) { wp_die(esc_html__('You are not allowed to update enquiries.', 'bennie-growth-core'), '', array('response' => 403)); }
        $lead_id = isset($_POST['lead_id']) ? absint($_POST['lead_id']) : 0;
        check_admin_referer('bennie_growth_update_' . $lead_id);
        $status = isset($_POST['lead_status']) ? sanitize_key(wp_unslash($_POST['lead_status'])) : '';
        if (!$lead_id || !in_array($status, array('new', 'contacted', 'qualified', 'closed'), true)) {
            wp_die(esc_html__('Invalid enquiry update.', 'bennie-growth-core'), '', array('response' => 400));
        }
        global $wpdb;
        $updated = $wpdb->update($this->table_name(), array('status' => $status), array('id' => $lead_id), array('%s'), array('%d'));
        if ($updated === false) {
            wp_die(esc_html__('The enquiry could not be updated. Please try again.', 'bennie-growth-core'), '', array('response' => 500));
        }
        wp_safe_redirect(admin_url('admin.php?page=bennie-growth-core&updated=1'));
        exit;
    }

    public function handle_export() {
        if (!current_user_can('manage_options')) { wp_die(esc_html__('You are not allowed to export enquiries.', 'bennie-growth-core'), '', array('response' => 403)); }
        check_admin_referer('bennie_growth_export_leads');
        global $wpdb;
        $table = $this->table_name();
        $rows = $wpdb->get_results("SELECT id, form_id, name, email, phone, message, consent, consent_text, consented_at, source_url, status, notification_status, created_at, retained_until FROM {$table} ORDER BY created_at DESC", ARRAY_A);
        nocache_headers();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="bennie-enquiries-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        fputcsv($out, array('ID', 'Form', 'Name', 'Email', 'Phone', 'Message', 'Consent', 'Consent statement', 'Consent timestamp UTC', 'Source URL', 'Status', 'Notification', 'Received UTC', 'Retained until UTC'));
        foreach ($rows as $row) { fputcsv($out, array_map(array($this, 'csv_safe_value'), array_values($row))); }
        fclose($out);
        exit;
    }

    private function csv_safe_value($value) {
        $value = (string) $value;
        if (preg_match('/^[\s]*[=+\-@]/', $value)) { return "'" . $value; }
        return $value;
    }

    public function purge_expired_leads() {
        global $wpdb;
        $table = $this->table_name();
        $wpdb->query($wpdb->prepare("DELETE FROM {$table} WHERE retained_until < %s", current_time('mysql', true)));

        // Atomic one-use claims are kept for one day so a replay cannot race a
        // newly issued token, then pruned independently of enquiry retention.
        $used_prefix = $wpdb->esc_like('bgc_form_used_') . '%';
        $wpdb->query($wpdb->prepare(
            "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND CAST(option_value AS UNSIGNED) < %d",
            $used_prefix,
            time() - DAY_IN_SECONDS
        ));
    }

    public function register_privacy_exporter($exporters) {
        $exporters['bennie-growth-core'] = array(
            'exporter_friendly_name' => __('Bennie Growth Core enquiries', 'bennie-growth-core'),
            'callback' => array($this, 'privacy_export'),
        );
        return $exporters;
    }

    public function privacy_export($email_address, $page = 1) {
        global $wpdb;
        $table = $this->table_name();
        $email = sanitize_email($email_address);
        $page = max(1, absint($page));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, form_id, name, email, phone, message, consent, consent_text, consented_at, source_url, status, created_at FROM {$table} WHERE email = %s ORDER BY created_at DESC LIMIT %d OFFSET %d",
            $email, 50, ($page - 1) * 50
        ), ARRAY_A);
        $data = array();
        foreach ($rows as $row) {
            $item = array();
            foreach ($row as $key => $value) {
                $item[] = array('name' => ucwords(str_replace('_', ' ', $key)), 'value' => (string) $value);
            }
            $data[] = array(
                'group_id' => 'bennie-growth-core',
                'group_label' => __('Website enquiries', 'bennie-growth-core'),
                'item_id' => 'bgc-lead-' . (int) $row['id'],
                'data' => $item,
            );
        }
        return array('data' => $data, 'done' => count($rows) < 50);
    }

    public function register_privacy_eraser($erasers) {
        $erasers['bennie-growth-core'] = array(
            'eraser_friendly_name' => __('Bennie Growth Core enquiries', 'bennie-growth-core'),
            'callback' => array($this, 'privacy_erase'),
        );
        return $erasers;
    }

    public function privacy_erase($email_address, $page = 1) {
        global $wpdb;
        $email = sanitize_email($email_address);
        $deleted = $wpdb->delete($this->table_name(), array('email' => $email), array('%s'));
        return array('items_removed' => (bool) $deleted, 'items_retained' => false, 'messages' => array(), 'done' => true);
    }

    public function admin_notice() {
        if (!current_user_can('manage_options') || empty($_GET['page']) || $_GET['page'] !== 'bennie-growth-core' || empty($_GET['updated'])) { return; }
        echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__('Enquiry status updated.', 'bennie-growth-core') . '</p></div>';
    }
}

register_activation_hook(__FILE__, array('Bennie_Growth_Core', 'activate'));
register_deactivation_hook(__FILE__, array('Bennie_Growth_Core', 'deactivate'));
Bennie_Growth_Core::instance();
