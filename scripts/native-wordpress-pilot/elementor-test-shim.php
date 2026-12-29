<?php
/**
 * Disposable CI-only compatibility shim.
 *
 * This is deliberately NOT Elementor Core or Elementor Pro and must never be
 * copied into a customer website or packaged into a delivered theme/plugin.
 * It lets the isolated connector pilot exercise the builder dependency gate
 * and Elementor page metadata seeding without redistributing third-party code.
 */
namespace Elementor {
    if (!class_exists(Plugin::class, false)) {
        class Plugin {}
    }
}
namespace {
    if (!defined('ELEMENTOR_VERSION')) {
        define('ELEMENTOR_VERSION', '0.0.0-disposable-test');
    }
    if (!defined('ELEMENTOR_PRO_VERSION')) {
        define('ELEMENTOR_PRO_VERSION', '0.0.0-disposable-test');
    }
}
