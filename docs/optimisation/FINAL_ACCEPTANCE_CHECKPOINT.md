# Architecture V2 final acceptance checkpoint

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.


Base: 3a7abe7 (PR #61). This candidate addresses the measured dashboard request-amplification issue, not a claim that all acceptance gates are satisfied.

- Remove diagnostic-only health fetch on dashboard mount; parallelize seven independent supplementary reads; cancel outstanding requests on scope disposal.
- Coalesce bursts from five Realtime listeners into one in-flight refresh and at most one trailing refresh. Published reports are loaded separately on scope entry and remain manually retryable.
- Key dashboard overview by user and business to prevent state reuse on identity/scope changes.
- CI #331 on PR #61: 907/907 unit tests, four browser shards and disposable PostgreSQL passed. Wallet migration and lifecycle migration are installed in production; customer AI and top-ups remain gated.
- Remaining acceptance: original historical workspace parity, authenticated production smoke with dedicated accounts, actual Stripe sandbox renewal/refund/dispute handling, QStash controlled integration, field INP and dashboard bundle improvement, recovery and scale exercise. Do not enable paid features or mark these as passed until evidence exists.
