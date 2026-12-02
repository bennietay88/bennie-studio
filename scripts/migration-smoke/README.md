# Isolated PostgreSQL 17 migration smoke

Run `scripts/migration-smoke/run-postgres17.sh` from a shell with PostgreSQL 17 (`initdb`, `pg_ctl`, `psql`) installed. The script creates a temporary cluster under the system temp directory, listens only on a private Unix socket, applies the six late-November migrations to synthetic Supabase-shaped tables, exercises their behavior, and removes the cluster on exit.

The assertions cover dashboard analytics and service-role access, website timestamp invalidation, appointment grants and policy removal, duplicate Stripe top-ups, AI debit/refund idempotency, and the business entitlement trigger's insert/update/admin behavior.

This is real PostgreSQL engine validation against a reduced synthetic schema. It does not restore production structure/data, prove migration-ledger equivalence, or authorize applying SQL to Supabase. Do not point the script at a shared or production database.
