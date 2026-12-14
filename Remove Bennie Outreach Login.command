#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
node scripts/local-outreach-login.mjs disable
read -r -p "Press Return to close. " _
