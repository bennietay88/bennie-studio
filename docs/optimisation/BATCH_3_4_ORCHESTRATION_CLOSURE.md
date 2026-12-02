# Batch 3/4 orchestration closure candidate

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.

- Corrected CI #322's three plan inference errors: preserve the database client's Supabase type and explicitly declare the monthly credit allowance projection in Stripe webhook mapping. No entitlement calculation changed.
- Extracted preview intake, public checkout, sales execution/administration, website audit retrieval and audit job execution. Shared DNS-pinned status checks replace equivalent duplicate implementations in SEO and website auditing. Existing cron/API registrations outside the moved blocks remain in the entry point.
- Architecture graph now reports exact function-body token duplicates (minimum 60 tokens) as candidates, not proof of semantic equivalence. Required declaration files remain intact. Removed 26 entrypoint import bindings after the move; no speculative file deletion.
- Central API lines: 5831 -> 3666. Handler logic moved with explicit dependency contracts; feature switches and deferred callbacks retain current behavior. All changes require CI, including TypeScript and existing security tests.
- No live payment, schema change, manual rerun or deployment. Original CLI workspace remains unavailable; historical source parity cannot be established from current Git history. Full semantic duplicate analysis and production acceptance remain gated on fresh inventory and CI.
