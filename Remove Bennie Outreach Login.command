#!/bin/bash
set -eu
cd "$(dirname "$0")"
NODE=""
for candidate in "$PWD/runtime/node" "$HOME/Library/Application Support/Bennie Studio/runtime"/node-v26.*/bin/node "$(command -v node 2>/dev/null || true)"; do
  if [ -n "$candidate" ] && [ -x "$candidate" ]; then NODE="$candidate"; break; fi
done
if [ -z "$NODE" ]; then echo "A Node.js runtime is needed to remove login startup."; exit 1; fi
"$NODE" scripts/macos-login-startup.mjs remove
read -r -p "Press Return to close. " _
