#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
NODE="$(command -v node || true)"
if [ -x "./runtime/node" ]; then NODE="$PWD/runtime/node"; fi
if [ -z "$NODE" ]; then echo "Node 26 is required."; exit 1; fi
echo "This adds Bennie Studio to your login startup and starts the local server. Close the currently running local app first."
read -r -p "Type INSTALL to enable login startup (or REMOVE to disable): " action
case "$action" in INSTALL) "$NODE" scripts/macos-login-startup.mjs install;; REMOVE) "$NODE" scripts/macos-login-startup.mjs remove;; *) echo "No change.";; esac
