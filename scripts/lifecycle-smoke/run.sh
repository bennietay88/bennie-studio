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

cd "$REPO_ROOT"
run_psql -c 'create role anon; create role authenticated; create role service_role;' \
 -f scripts/migration-smoke/stripe-claim-fixture.sql \
 -f scripts/lifecycle-smoke/bootstrap.sql \
 -f supabase/migrations/20260914222614_fix_webhook_first_claim.sql \
 -f supabase/migrations/20261223000000_preview_manager.sql \
 -f supabase/migrations/20261224000000_customer_lifecycle.sql \
 -f supabase/migrations/20261225000000_crm_review_and_engagement.sql \
 -c 'begin' -f tests/sql/customer-lifecycle.sql -c 'rollback'
run_psql -c 'begin' -f tests/sql/crm-checkout-isolation.sql -c 'rollback'
