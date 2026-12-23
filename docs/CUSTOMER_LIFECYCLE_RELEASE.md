# Studio customer lifecycle

Apply 20261224000000_customer_lifecycle.sql after the preview manager migration. The application and Mac worker depend on its service-only functions. Preserve the private worker settings. Roll back code before retiring any function. Keep checkout keys, intake timestamps and customer history.

## Boundaries

- Each funnel action reads the current business mode on the server. Off and unreadable modes block the action. Assisted allows internal status, score and tag changes. Full additionally allows email and team notification. A blocked run fails for review. Scheduled website checks and health persistence skip disabled accounts. Owner-initiated transactions, external billing events, inbound replies and platform prospect workflows have separate authorization.
- Conversion replays return the existing business. Checkout binds the first paid session to its source prospect project. Other sessions retain separate keys. Onboarding matches the website or an eligible unassigned intake project. A project intake marker guards repeated notifications. Review pre-existing duplicates manually. Delivery keys do not deduplicate arbitrary external provider calls after a crash.
- The enabled worker checks every five minutes. Only explicitly requested local designs with a stale v2 lease are recovered. Exhausted attempts fail. The final link write requires the current worker and attempt and checks the previous URL. Other jobs retain their existing policy.
- Operations Control reads current onboarding, project, approval, published site, support and matched renewal facts. Each eligible customer has one row. Sales-only draft businesses are excluded. A published site is evidence of publication, not DNS reachability. Open issues, seven-day pending approvals, engagement over 30 days and renewal dates feed the shared health calculation. Existing daily production cron persists scores and reasons. Super admins can see the projection. Restricted staff keep their permission-scoped sources.
- The queue uses existing operational records. Closed support items drop out on refresh. The reconciliation function requires exact provider and message evidence without adverse events. Review unresolved replies through the existing sales inbox. Never release an uncertain send from this process.

## Checks

Run the TypeScript check, production build, node tests including customer-lifecycle.test.ts and browser suite. Execute tests/sql/customer-lifecycle.sql inside an explicit transaction and roll it back. It covers real project writes, intake replay, approval, launch state, local lease recovery and Stripe event claims. It does not charge a card, send an invitation, verify external delivery or exercise a live DNS transition.
