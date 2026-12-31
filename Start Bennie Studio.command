#!/bin/bash
set -u
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if [ -x "./runtime/node" ]; then NODE="./runtime/node"; else NODE="$(command -v node || true)"; fi
if [ -z "$NODE" ]; then
  echo "Bennie Studio & Resources Local Workspace needs Node.js 26 (including npm). Install it once from https://nodejs.org/ and reopen this file."
  open "https://nodejs.org/" >/dev/null 2>&1 || true
  read -r -p "Press Return to close. " _
  exit 1
fi
"$NODE" scripts/portable-outreach.mjs
status=$?
if [ "$status" -ne 0 ]; then
  echo
  echo "Startup checks did not complete. Review the message above; dependencies and config are checked by this launcher."
  read -r -p "Press Return to close. " _
fi
exit "$status"
