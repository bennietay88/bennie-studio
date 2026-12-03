#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)
for command_name in initdb pg_ctl psql createdb mktemp; do
  command -v "$command_name" >/dev/null 2>&1 || {
    printf 'Required command not found: %s\n' "$command_name" >&2
    exit 1
  }
done

TMP_ROOT=$(mktemp -d "${TMPDIR:-/private/tmp}/bennie-migration-smoke.XXXXXX")
DATA_DIR="$TMP_ROOT/data"
SOCKET_DIR="$TMP_ROOT/socket"
PORT=55432
mkdir "$SOCKET_DIR"

cleanup() {
  if pg_ctl -D "$DATA_DIR" status >/dev/null 2>&1; then
    pg_ctl -D "$DATA_DIR" -m fast stop >/dev/null
  fi
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

initdb -D "$DATA_DIR" --no-locale --encoding=UTF8 --auth=trust \
  --set=shared_memory_type=mmap --set=dynamic_shared_memory_type=mmap
pg_ctl -D "$DATA_DIR" -l "$TMP_ROOT/postgres.log" \
  -o "-c listen_addresses='' -c unix_socket_directories='$SOCKET_DIR' -c port=$PORT" start

run_psql() {
  psql -X -v ON_ERROR_STOP=1 -h "$SOCKET_DIR" -p "$PORT" -U "$(id -un)" -d postgres "$@"
}

run_psql \
  -f "$SCRIPT_DIR/bootstrap.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129122500_dashboard_analytics_summary.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129140000_published_website_cache_version.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129140401_server_owned_appointment_inserts.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129144938_idempotent_ai_credit_topups.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129153000_idempotent_ai_credit_refunds.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261129231532_guard_business_entitlement_updates.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261203150000_lead_webhook_idempotency.sql"
run_psql -f "$SCRIPT_DIR/behavior.sql" -f "$SCRIPT_DIR/lead-webhook-idempotency.sql"

createdb -h "$SOCKET_DIR" -p "$PORT" -U "$(id -un)" website_asset_policy_test
psql -X -v ON_ERROR_STOP=1 -h "$SOCKET_DIR" -p "$PORT" -U "$(id -un)" -d website_asset_policy_test \
  -f "$REPO_ROOT/supabase/rollout/tests/website_asset_upload_policy_fixture.sql" \
  -f "$REPO_ROOT/supabase/migrations/20261201224629_secure_tenant_website_asset_uploads.sql" \
  -f "$REPO_ROOT/supabase/rollout/tests/website_asset_upload_policy_assertions.sql"
