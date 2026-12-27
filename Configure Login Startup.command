#!/bin/bash
set -eu
cd "$(dirname "$0")"
echo "This adds Bennie Business OS to your login startup and starts the local server at your next login."
read -r -p "Type INSTALL to enable login startup (or REMOVE to disable): " action
case "$action" in
  INSTALL)
    . scripts/select-local-node.sh
    if ! select_local_node; then
      read -r -p "Press Return to close. " _
      exit 1
    fi
    "$NODE" scripts/macos-login-startup.mjs install
    ;;
  REMOVE)
    NODE=""
    for candidate in "$PWD/runtime/node" "$HOME/Library/Application Support/Bennie Studio/runtime"/node-v26.*/bin/node "$(command -v node 2>/dev/null || true)"; do
      if [ -n "$candidate" ] && [ -x "$candidate" ]; then NODE="$candidate"; break; fi
    done
    if [ -z "$NODE" ]; then echo "A Node.js runtime is needed to remove login startup."; exit 1; fi
    "$NODE" scripts/macos-login-startup.mjs remove
    ;;
  *) echo "No change." ;;
esac
