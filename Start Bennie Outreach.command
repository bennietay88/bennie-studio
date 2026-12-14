#!/bin/bash
set -u
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="$(command -v node || true)"; fi
if [ -z "$NODE" ]; then
  echo "Bennie Outreach needs Node.js 26. Install it once from https://nodejs.org/ and reopen this file."
  open "https://nodejs.org/" >/dev/null 2>&1 || true
  read -r -p "Press Return to close. " _
  exit 1
fi
"$NODE" scripts/portable-outreach.mjs
status=$?
if [ "$status" -ne 0 ]; then read -r -p "Press Return to close. " _; fi
exit "$status"
