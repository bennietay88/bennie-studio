#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if [ ! -f node_modules/playwright/cli.js ]; then echo "Open Start Bennie Outreach.command once to install dependencies, then run this installer."; exit 1; fi
NODE="$(command -v node || true)"
if [ -x "./runtime/node" ]; then NODE="$PWD/runtime/node"; fi
if [ -z "$NODE" ]; then echo "Node 26 is required."; exit 1; fi
"$NODE" node_modules/playwright/cli.js install chromium
echo "Chromium installed. Local PDF and static website capture are available."
