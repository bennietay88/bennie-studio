#!/bin/bash
set -eu
cd "$(dirname "$0")"
. scripts/select-local-node.sh
if ! select_local_node; then
  read -r -p "Press Return to close. " _
  exit 1
fi
echo "Compatibility shortcut: configure the single Bennie Business OS login startup item."
read -r -p "Type ENABLE LOGIN STARTUP to confirm: " answer
[ "$answer" = "ENABLE LOGIN STARTUP" ] || exit 1
"$NODE" scripts/macos-login-startup.mjs install
read -r -p "Press Return to close. " _
