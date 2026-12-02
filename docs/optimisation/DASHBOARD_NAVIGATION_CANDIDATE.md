# Dashboard startup and navigation candidate

Base 2901f08 / CI #333. Prior measured first-view gzip: 336,632 B (250 kB target; 350 kB enforced maximum).

- Reuse matching authenticated business for trial reminder rather than getUser/profile/business chain.
- Coalesce simultaneous feature reads within exact user/business scope, parallelize primary queries, query fallback only when needed, discard stale results on identity changes. No persistent entitlement cache.
- Keep customer layout content mounted across route changes; preserve admin route remount behavior. Remove sidebar and shell motion wrapper, defer notification and internal role-test code briefly. Code-only prefetch on enabled nav intent with slow-network/data-saver and concurrency limits.
- Add deterministic tests for request isolation and navigation. Production authenticated acceptance still requires dedicated test accounts; fixture results are not live performance measurements.
- Compare measured bundle closure before marking the target met; delayed notification/internal tester may load additional bytes after first paint.
