#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/libpq/bin:/usr/local/bin:/usr/local/opt/libpq/bin:/usr/bin:/bin:$PATH"
umask 077
NODE="$(command -v node || true)"
if [ -x "./runtime/node" ]; then NODE="$PWD/runtime/node"; fi
if [ -z "$NODE" ]; then echo "Node 26 is required."; exit 1; fi
"$NODE" scripts/local-database-backup.mjs
