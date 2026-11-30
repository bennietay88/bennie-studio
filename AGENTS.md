# Engineering rules

- Inspect existing modules and call sites before adding a service, route, entitlement rule, or dependency. Reuse the established implementation and integrate changes into its registration path.
- Keep `api/index.ts` as composition and route registration. Place domain behavior in focused `server/` modules and avoid growing another oversized module.
- Resolve identity, role, business, and website scope on the server. Every customer data read/write must constrain the authenticated owner and tenant; never accept a frontend tenant ID as proof of access.
- Use the existing Supabase service boundaries and RLS policies. Do not expose service-role credentials to browser code or bypass tenant checks in RPCs, storage, jobs, or caches.
- Keep billing and feature access in the established commercial/entitlement services. Preserve existing customer allowances; use idempotency and transactional quota updates for financial and credit side effects.
- Bound queries, pagination, retries, request rates, payloads, and concurrency. Avoid `select('*')` where a narrow projection is sufficient and avoid unbounded polling or background work.
- Public cache keys must include tenant/site/content version as appropriate. Recheck live suspension, publication, domain, and subscription eligibility before serving cached private or customer content.
- Add only justified dependencies. Update `package.json` and `package-lock.json` together, and document evidence for removals or retained legacy code in `docs/optimisation/`.
- Keep initial browser bundles and shared modules under review; lazy-load admin/editor features and do not import server-only code into browser entry points.
- Do not claim a requirement is complete because a file or test exists. Record integration points, regression evidence, verification command/result, and remaining blockers in `docs/optimisation/IMPLEMENTATION_STATUS.md`.
- Do not apply destructive production migrations, run live financial transactions, send customer communications, deploy, or push without explicit release authorization.
