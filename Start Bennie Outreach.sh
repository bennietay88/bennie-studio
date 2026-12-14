#!/bin/sh
cd "$(dirname "$0")" || exit 1
if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="$(command -v node || true)"; fi
if [ -z "$NODE" ]; then echo "Install Node.js 26 from https://nodejs.org/ before launching."; exit 1; fi
exec "$NODE" scripts/portable-outreach.mjs
