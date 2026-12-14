#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
echo "Configure Bennie Outreach to start when you next sign in to this Mac. If automation is already active, eligible follow-ups may run. This does not enable a campaign."
read -r -p "Type ENABLE LOGIN STARTUP to confirm: " answer
[ "$answer" = "ENABLE LOGIN STARTUP" ] || exit 1
node scripts/local-outreach-login.mjs enable --confirm
read -r -p "Press Return to close. " _
